import { describe, expect, it } from "vitest";
import { LIMITS, NotesStore, StoreError } from "../bundle/notes-store.js";
import { mountWithAps } from "./helpers.js";

async function setup() {
  const env = await mountWithAps();
  return { ...env, store: new NotesStore(env.storage) };
}

describe("NotesStore (anna.storage, app scope)", () => {
  it("creates a note and records a 'create' version", async () => {
    const { store } = await setup();
    const note = await store.createNote({ title: "  Meeting  ", content: "Hello", folder: "Work", tags: ["A", "a", " b "] });
    expect(note.title).toBe("Meeting");
    expect(note.tags).toEqual(["a", "b"]);
    expect(note.status).toBe("active");
    expect(await store.listNotes()).toHaveLength(1);
    const hist = await store.listHistory(note.id);
    expect(hist).toHaveLength(1);
    expect(hist[0].change_type).toBe("create");
  });

  it("writes history only when something changed", async () => {
    const { store } = await setup();
    const note = await store.createNote({ title: "T", content: "v1" });
    await store.updateNote(note.id, { content: "v2" });
    await store.updateNote(note.id, { content: "v2" }); // no-op
    const hist = await store.listHistory(note.id);
    expect(hist.map((h) => h.content_snapshot)).toEqual(["v2", "v1"]);
  });

  it("restores an earlier version without losing the current one", async () => {
    const { store } = await setup();
    const note = await store.createNote({ title: "T", content: "original" });
    await store.updateNote(note.id, { content: "AI rewrite", folder: "Work" }, { changeType: "ai_organize" });
    const first = (await store.listHistory(note.id)).find((h) => h.change_type === "create");
    const restored = await store.restoreVersion(note.id, first.id);
    expect(restored.content).toBe("original");
    expect(restored.folder).toBe("");
    const types = (await store.listHistory(note.id)).map((h) => h.change_type);
    expect(types).toEqual(["restore", "ai_organize", "create"]);
  });

  it("keeps history in write order even within one millisecond", async () => {
    const { store } = await setup();
    const note = await store.createNote({ title: "T", content: "v0" });
    for (let i = 1; i <= 25; i++) await store.updateNote(note.id, { content: `v${i}` });
    const contents = (await store.listHistory(note.id)).map((h) => h.content_snapshot);
    expect(contents).toEqual(Array.from({ length: 26 }, (_, i) => `v${25 - i}`));
  });

  it("moves notes to trash and back", async () => {
    const { store } = await setup();
    const note = await store.createNote({ title: "T", content: "x" });
    await store.trashNote(note.id);
    expect(await store.listNotes("active")).toHaveLength(0);
    expect(await store.listNotes("deleted")).toHaveLength(1);
    await store.restoreFromTrash(note.id);
    expect(await store.listNotes("active")).toHaveLength(1);
  });

  it("lists active notes and trash in one pass", async () => {
    const { store, harness } = await setup();
    await store.createNote({ title: "a", content: "x" });
    const b = await store.createNote({ title: "b", content: "y" });
    await store.trashNote(b.id);
    harness.calls.clear();
    const { active, deleted } = await store.listAll();
    expect(active.map((n) => n.title)).toEqual(["a"]);
    expect(deleted.map((n) => n.title)).toEqual(["b"]);
    expect(harness.calls.byNs("storage.list")).toHaveLength(1);
  });

  it("deletes a note and all its history forever", async () => {
    const { store, data } = await setup();
    const keep = await store.createNote({ title: "keep", content: "k" });
    const gone = await store.createNote({ title: "gone", content: "g" });
    await store.updateNote(gone.id, { content: "g2" });
    await store.deleteForever(gone.id);
    expect([...data.keys()].some((k) => k.includes(gone.id))).toBe(false);
    expect(await store.getNote(keep.id)).not.toBeNull();
    expect(await store.listHistory(keep.id)).toHaveLength(1);
  });

  it("rejects content over the limit and stores nothing", async () => {
    const { store, data } = await setup();
    await expect(store.createNote({ title: "big", content: "x".repeat(LIMITS.contentChars + 1) })).rejects.toMatchObject({ code: "content_too_long" });
    expect(data.size).toBe(0);
  });

  it("refuses to overwrite a note changed elsewhere (if_match)", async () => {
    const env = await setup();
    const note = await env.store.createNote({ title: "T", content: "v1" });
    // Another window writes the note between our read and our write.
    const realGet = env.storage.get;
    const racing = new NotesStore({
      ...env.storage,
      get: async (args) => {
        const res = await realGet(args);
        if (args.key === `note/${note.id}`) await env.storage.set({ key: args.key, value: { ...res.value, content: "other window" } });
        return res;
      },
    });
    const err = await racing.updateNote(note.id, { content: "mine" }).catch((e) => e);
    expect(err).toBeInstanceOf(StoreError);
    expect(err.code).toBe("conflict");
    expect((await env.store.getNote(note.id)).content).toBe("other window");
  });

  it("pages through more than 100 keys", async () => {
    const { store } = await setup();
    for (let i = 0; i < 105; i++) await store.createNote({ title: `n${i}`, content: "c" });
    expect(await store.listNotes()).toHaveLength(105);
  });

  it("never sends a user id, owner or non-app scope (Anna scopes data to the signed-in user)", async () => {
    const { store, harness } = await setup();
    const note = await store.createNote({ title: "T", content: "x" });
    await store.updateNote(note.id, { content: "y" });
    await store.listNotes();
    const storageCalls = harness.calls.byNs("storage");
    expect(storageCalls.length).toBeGreaterThan(0);
    for (const c of storageCalls) {
      expect(c.outcome).toBe("ok");
      expect(c.args).not.toHaveProperty("owner");
      expect(c.args).not.toHaveProperty("user_id");
      expect(c.args.scope ?? "app").toBe("app");
    }
  });

  it("ignores malformed ids", async () => {
    const { store } = await setup();
    expect(await store.getNote("../x")).toBeNull();
    expect(await store.listHistory("NOPE!")).toEqual([]);
    await expect(store.deleteForever("../../etc")).rejects.toMatchObject({ code: "invalid" });
  });
});

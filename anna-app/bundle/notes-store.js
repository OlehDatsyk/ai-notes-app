/**
 * notes-store.js
 * ==============
 * Notes + version history stored in Anna Persistent Storage through the
 * official SDK (`anna.storage.get/set/delete/list`).
 *
 * Who owns the data: Anna scopes `anna.storage` (scope "app") to the
 * signed-in user and this app, using the host-verified window token. This
 * module never sees or sends a user id, so one user can never address
 * another user's notes.
 *
 * Layout (one value per key, because a single value is capped at ~64 KB):
 *   note/<noteId>                    -> Note
 *   hist/<noteId>/<ms>-<rand>        -> History snapshot
 *
 * The model mirrors the web app (models.py): a Note has title, content,
 * folder, tags, status (active | deleted) and timestamps; History is an
 * append-only list of snapshots, written whenever title, content, folder
 * or tags change, so every earlier version can be restored.
 */
import { jsonByteSize, newId, normalizeTags } from "./util.js";

export const LIMITS = Object.freeze({
  titleChars: 200,
  folderChars: 60,
  contentChars: 30000,
  valueBytes: 60000, // stay under the ~64 KB per-value APS cap
});

const NOTE_PREFIX = "note/";
const HIST_PREFIX = "hist/";

export class StoreError extends Error {
  constructor(message, code = "store_error") {
    super(message);
    this.name = "StoreError";
    this.code = code;
  }
}

function nowIso() {
  return new Date().toISOString();
}

function cleanTitle(title) {
  const t = String(title ?? "").trim().slice(0, LIMITS.titleChars);
  return t || "Untitled note";
}

function cleanFolder(folder) {
  return String(folder ?? "").trim().slice(0, LIMITS.folderChars);
}

function cleanContent(content) {
  const c = String(content ?? "");
  if (c.length > LIMITS.contentChars) {
    throw new StoreError(
      `A note can hold up to ${LIMITS.contentChars.toLocaleString()} characters (this one has ${c.length.toLocaleString()}).`,
      "content_too_long",
    );
  }
  return c;
}

function assertFits(value) {
  if (jsonByteSize(value) > LIMITS.valueBytes) {
    throw new StoreError("This note is too large to store in Anna (about 60 KB per note). Shorten it or split it into two notes.", "value_too_large");
  }
}

function isValidId(id) {
  return typeof id === "string" && /^[a-z0-9]{6,40}$/.test(id);
}

export class NotesStore {
  /** @param {{get:Function,set:Function,delete:Function,list:Function}} storage  the SDK's anna.storage */
  constructor(storage) {
    if (!storage) throw new Error("NotesStore needs anna.storage");
    this.storage = storage;
    this._lastSnapMs = 0; // snapshot ids must sort in write order, even within one millisecond
  }

  // ---------------------------------------------------------------- low level
  async _get(key) {
    try {
      const res = await this.storage.get({ key });
      if (!res || res.exists === false || res.value === null || res.value === undefined) return null;
      return { value: res.value, etag: res.etag ?? null };
    } catch (err) {
      if (err && err.code === "not_found") return null;
      throw err;
    }
  }

  async _set(key, value, etag) {
    assertFits(value);
    const args = { key, value };
    if (etag) args.if_match = etag;
    try {
      return await this.storage.set(args);
    } catch (err) {
      if (err && err.code === "precondition_failed") {
        throw new StoreError("This note was changed in another window. Reload and try again.", "conflict");
      }
      if (err && err.code === "state_too_large") {
        throw new StoreError("Local test storage is full (256 KB limit of the dev harness).", "state_too_large");
      }
      throw err;
    }
  }

  async _listKeys(prefix) {
    const keys = [];
    let cursor;
    for (let page = 0; page < 50; page++) {
      const res = await this.storage.list({ prefix, limit: 100, ...(cursor ? { cursor } : {}) });
      for (const item of res?.items ?? []) {
        if (item && typeof item.key === "string") keys.push(item.key);
      }
      cursor = res?.next_cursor;
      if (!cursor) break;
    }
    return keys;
  }

  async _getMany(keys, concurrency = 8) {
    const out = new Array(keys.length);
    let i = 0;
    const worker = async () => {
      while (i < keys.length) {
        const idx = i++;
        const hit = await this._get(keys[idx]);
        out[idx] = hit ? hit.value : null;
      }
    };
    await Promise.all(Array.from({ length: Math.min(concurrency, keys.length) }, worker));
    return out.filter(Boolean);
  }

  /** Strictly increasing millisecond stamp for history ids (newest sorts last). */
  _nextSnapMs() {
    this._lastSnapMs = Math.max(Date.now(), this._lastSnapMs + 1);
    return this._lastSnapMs;
  }

  _snapshot(note, changeType, changeSummary) {
    return {
      id: `${this._nextSnapMs().toString().padStart(13, "0")}-${newId().slice(0, 6)}`,
      note_id: note.id,
      title_snapshot: note.title,
      content_snapshot: note.content,
      folder_snapshot: note.folder,
      tags_snapshot: [...note.tags],
      change_type: changeType,
      change_summary: changeSummary,
      created_at: nowIso(),
    };
  }

  async _writeHistory(note, changeType, changeSummary) {
    const snap = this._snapshot(note, changeType, changeSummary);
    await this._set(`${HIST_PREFIX}${note.id}/${snap.id}`, snap);
    return snap;
  }

  // -------------------------------------------------------------------- notes
  /** All notes with the given status ("active" or "deleted"), newest first. */
  async listNotes(status = "active") {
    return (await this.listAll())[status === "deleted" ? "deleted" : "active"];
  }

  /** Active notes and trash in one pass over storage, each newest first. */
  async listAll() {
    const keys = await this._listKeys(NOTE_PREFIX);
    const notes = (await this._getMany(keys)).sort((a, b) => String(b.updated_at).localeCompare(String(a.updated_at)));
    return {
      active: notes.filter((n) => (n.status || "active") !== "deleted"),
      deleted: notes.filter((n) => n.status === "deleted"),
    };
  }

  async getNote(id) {
    if (!isValidId(id)) return null;
    const hit = await this._get(NOTE_PREFIX + id);
    return hit ? hit.value : null;
  }

  async createNote({ title, content = "", folder = "", tags = [] } = {}, { changeType = "create", changeSummary = "Note created" } = {}) {
    const ts = nowIso();
    const note = {
      id: newId(),
      title: cleanTitle(title),
      content: cleanContent(content),
      folder: cleanFolder(folder),
      tags: normalizeTags(tags),
      status: "active",
      created_at: ts,
      updated_at: ts,
      deleted_at: null,
    };
    await this._set(NOTE_PREFIX + note.id, note);
    await this._writeHistory(note, changeType, changeSummary);
    return note;
  }

  /**
   * Apply a partial update. A history snapshot is written only when title,
   * content, folder or tags actually change.
   */
  async updateNote(id, patch, { changeType = "edit", changeSummary = "Note updated" } = {}) {
    const hit = await this._get(NOTE_PREFIX + id);
    if (!hit || !isValidId(id)) throw new StoreError("That note no longer exists.", "not_found");
    const current = hit.value;
    const next = { ...current };
    if ("title" in patch) next.title = cleanTitle(patch.title);
    if ("content" in patch) next.content = cleanContent(patch.content);
    if ("folder" in patch) next.folder = cleanFolder(patch.folder);
    if ("tags" in patch) next.tags = normalizeTags(patch.tags);

    const changed =
      next.title !== current.title ||
      next.content !== current.content ||
      next.folder !== current.folder ||
      JSON.stringify(next.tags) !== JSON.stringify(current.tags || []);
    if (!changed) return current;

    next.updated_at = nowIso();
    await this._set(NOTE_PREFIX + id, next, hit.etag);
    await this._writeHistory(next, changeType, changeSummary);
    return next;
  }

  /** Move to trash (soft delete) — restorable. */
  async trashNote(id) {
    const hit = await this._get(NOTE_PREFIX + id);
    if (!hit) throw new StoreError("That note no longer exists.", "not_found");
    const next = { ...hit.value, status: "deleted", deleted_at: nowIso() };
    await this._set(NOTE_PREFIX + id, next, hit.etag);
    return next;
  }

  async restoreFromTrash(id) {
    const hit = await this._get(NOTE_PREFIX + id);
    if (!hit) throw new StoreError("That note no longer exists.", "not_found");
    const next = { ...hit.value, status: "active", deleted_at: null, updated_at: nowIso() };
    await this._set(NOTE_PREFIX + id, next, hit.etag);
    return next;
  }

  /** Permanently delete a note and all of its history. Irreversible. */
  async deleteForever(id) {
    if (!isValidId(id)) throw new StoreError("Invalid note id.", "invalid");
    const histKeys = await this._listKeys(`${HIST_PREFIX}${id}/`);
    for (const key of histKeys) await this.storage.delete({ key });
    await this.storage.delete({ key: NOTE_PREFIX + id });
  }

  // ------------------------------------------------------------------ history
  /** Version history of one note, newest first. */
  async listHistory(id) {
    if (!isValidId(id)) return [];
    const keys = await this._listKeys(`${HIST_PREFIX}${id}/`);
    const snaps = await this._getMany(keys);
    return snaps.sort((a, b) => String(b.id).localeCompare(String(a.id)));
  }

  /**
   * Restore a previous version. The current state is kept in history (it
   * was snapshotted when it was written), and the restore itself becomes a
   * new snapshot, so a restore can always be undone.
   */
  async restoreVersion(noteId, snapshotId) {
    const hit = await this._get(`${HIST_PREFIX}${noteId}/${snapshotId}`);
    if (!hit) throw new StoreError("That version no longer exists.", "not_found");
    const snap = hit.value;
    return this.updateNote(
      noteId,
      {
        title: snap.title_snapshot,
        content: snap.content_snapshot,
        folder: snap.folder_snapshot ?? "",
        tags: snap.tags_snapshot ?? [],
      },
      { changeType: "restore", changeSummary: `Restored version from ${new Date(snap.created_at).toLocaleString()}` },
    );
  }
}

/**
 * Test helpers: mount the bundle's host API with the official
 * `@anna-ai/cli/test` harness (`mountBundle`), which applies the same
 * manifest ACL checks as production, and give storage the documented APS
 * response shapes (`get` -> {value, etag, exists}, `set` -> {etag, ...},
 * `if_match` -> precondition_failed). The harness's built-in storage mock
 * returns bare values, so it is replaced here.
 */
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { mountBundle } from "@anna-ai/cli/test";

const root = fileURLToPath(new URL("..", import.meta.url));
export const manifest = JSON.parse(readFileSync(`${root}manifest.json`, "utf8"));
export const prompts = JSON.parse(readFileSync(`${root}bundle/prompts.json`, "utf8"));

export function hostError(code, message = code) {
  const err = new Error(message);
  err.code = code;
  return err;
}

export async function mountWithAps(extraMocks = {}) {
  const data = new Map(); // key -> {value, etag}
  let gen = 0;
  const harness = await mountBundle({
    manifest,
    mocks: {
      "storage.get": ({ key }) => {
        const hit = data.get(key);
        return hit ? { value: structuredClone(hit.value), etag: hit.etag, exists: true } : { value: null, etag: null, exists: false };
      },
      "storage.set": ({ key, value, if_match }) => {
        const cur = data.get(key);
        if (if_match && (!cur || cur.etag !== if_match)) throw hostError("precondition_failed");
        const etag = `e${++gen}`;
        data.set(key, { value: structuredClone(value), etag });
        return { etag, generation: gen, size_bytes: JSON.stringify(value).length };
      },
      "storage.delete": ({ key }) => {
        data.delete(key);
        return null;
      },
      "storage.list": ({ prefix = "", cursor, limit = 100 } = {}) => {
        const keys = [...data.keys()].filter((k) => k.startsWith(prefix)).sort();
        const start = cursor ? keys.findIndex((k) => k > cursor) : 0;
        const slice = start >= 0 ? keys.slice(start, start + limit) : [];
        const more = start >= 0 && start + limit < keys.length;
        return {
          items: slice.map((key) => ({ key, etag: data.get(key).etag, size_bytes: 0, metadata: null, tags: null, updated_at: null })),
          next_cursor: more ? slice[slice.length - 1] : null,
        };
      },
      ...extraMocks,
    },
  });
  // Same call shape as the production SDK: anna.storage.get({key}), anna.llm.complete(req, {timeoutMs}).
  const call = (ns, method) => (args) => harness.runtime.call(ns, method, args);
  const storage = { get: call("storage", "get"), set: call("storage", "set"), delete: call("storage", "delete"), list: call("storage", "list") };
  const llmOptions = [];
  const llm = {
    complete: (req, opts) => {
      llmOptions.push(opts);
      return harness.runtime.call("llm", "complete", req);
    },
  };
  return { harness, data, storage, llm, llmOptions };
}

/** A well-formed `anna.llm.complete` reply. */
export function reply(text, stopReason = "endTurn") {
  return {
    role: "assistant",
    content: { type: "text", text },
    model: "test-model",
    stopReason,
    usage: { inputTokens: 10, outputTokens: 10, totalTokens: 20 },
  };
}

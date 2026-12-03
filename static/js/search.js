/**
 * search.js
 * =========
 * Shared API client, toast notifications, and small utility helpers used
 * by both app.js (dashboard) and editor.js.
 */
const API = {
  base: "/api",

  async request(path, options = {}) {
    const res = await fetch(this.base + path, {
      headers: { "Content-Type": "application/json" },
      ...options,
    });
    if (!res.ok) {
      let detail = `Request failed (${res.status})`;
      try {
        const body = await res.json();
        detail = body.detail || body.message || detail;
        if (Array.isArray(detail)) {
          detail = detail.map((d) => d.msg).join(", ");
        }
      } catch (_) { /* ignore parse errors */ }
      throw new Error(detail);
    }
    if (res.status === 204) return null;
    return res.json();
  },

  get(path) { return this.request(path, { method: "GET" }); },
  post(path, body) { return this.request(path, { method: "POST", body: body ? JSON.stringify(body) : undefined }); },
  put(path, body) { return this.request(path, { method: "PUT", body: JSON.stringify(body) }); },
  del(path) { return this.request(path, { method: "DELETE" }); },

  // ---- Notes ----
  listNotes() { return this.get("/notes"); },
  listFavorites() { return this.get("/notes/favorites"); },
  listArchived() { return this.get("/notes/archived"); },
  listTrash() { return this.get("/notes/trash"); },
  getNote(id) { return this.get(`/notes/${id}`); },
  createNote(payload) { return this.post("/notes", payload); },
  updateNote(id, payload) { return this.put(`/notes/${id}`, payload); },
  deleteNote(id) { return this.del(`/notes/${id}`); },
  deleteNoteForever(id) { return this.del(`/notes/${id}/permanent`); },
  duplicateNote(id) { return this.post(`/notes/${id}/duplicate`); },
  archiveNote(id) { return this.post(`/notes/${id}/archive`); },
  restoreNote(id) { return this.post(`/notes/${id}/restore`); },
  toggleFavorite(id) { return this.post(`/notes/${id}/favorite`); },
  getHistory(id) { return this.get(`/notes/${id}/history`); },

  // ---- Folders ----
  listFolders() { return this.get("/folders"); },
  createFolder(payload) { return this.post("/folders", payload); },
  deleteFolder(id) { return this.del(`/folders/${id}`); },

  // ---- Search ----
  search(params) {
    const qs = new URLSearchParams();
    Object.entries(params).forEach(([k, v]) => {
      if (v === undefined || v === null || v === "") return;
      if (Array.isArray(v)) v.forEach((item) => qs.append(k, item));
      else qs.append(k, v);
    });
    return this.get(`/search?${qs.toString()}`);
  },
  listTags() { return this.get("/search/tags"); },

  // ---- AI ----
  aiGenerate(payload) { return this.post("/ai/generate", payload); },

  async aiStream(payload, onDelta, onDone, onError) {
    try {
      const res = await fetch(this.base + "/ai/stream", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      if (!res.ok || !res.body) {
        let detail = "Streaming request failed";
        try {
          const body = await res.json();
          if (typeof body.detail === "string") detail = body.detail;
        } catch (_) { /* not JSON */ }
        throw new Error(detail);
      }
      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";
      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split("\n\n");
        buffer = lines.pop();
        for (const line of lines) {
          if (!line.startsWith("data: ")) continue;
          const payloadJson = JSON.parse(line.slice(6));
          if (payloadJson.error) { onError(payloadJson.error); return; }
          if (payloadJson.done) { onDone(); return; }
          if (payloadJson.delta) onDelta(payloadJson.delta);
        }
      }
      onDone();
    } catch (err) {
      onError(err.message || "Streaming failed");
    }
  },
};

const Toast = {
  show(message, type = "info") {
    const stack = document.getElementById("toastStack");
    if (!stack) return;
    const el = document.createElement("div");
    el.className = `toast ${type}`;
    el.textContent = message;
    stack.appendChild(el);
    setTimeout(() => el.remove(), 3500);
  },
  success(msg) { this.show(msg, "success"); },
  error(msg) { this.show(msg, "error"); },
};

// Safe for both element text and attribute values (quotes are escaped too,
// so a tag like `x" onmouseover="…` cannot break out of data-* attributes).
function escapeHtml(str) {
  return String(str ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

// Only plain CSS colours (#rgb, #rrggbb, #rrggbbaa) are used in style attributes.
function safeColor(value, fallback = "#6366f1") {
  return /^#[0-9a-fA-F]{3,8}$/.test(value || "") ? value : fallback;
}

// True while the user is typing in a field, so page shortcuts must not
// steal the key.
function isTypingTarget(el) {
  return !!el && (el.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName));
}

function debounce(fn, delay) {
  let timer;
  return (...args) => {
    clearTimeout(timer);
    timer = setTimeout(() => fn(...args), delay);
  };
}

function timeAgo(isoString) {
  const date = new Date(isoString);
  const seconds = Math.floor((Date.now() - date.getTime()) / 1000);
  const ranges = [
    ["year", 31536000], ["month", 2592000], ["day", 86400],
    ["hour", 3600], ["minute", 60],
  ];
  for (const [unit, secondsInUnit] of ranges) {
    const value = Math.floor(seconds / secondsInUnit);
    if (value >= 1) return `${value} ${unit}${value > 1 ? "s" : ""} ago`;
  }
  return "just now";
}

// Minimal, dependency-free Markdown -> HTML renderer covering the common
// subset used in notes (headers, bold/italic, lists, code, blockquotes, links).
function renderMarkdown(src) {
  if (!src) return "";
  let html = escapeHtml(src);

  html = html.replace(/```([\s\S]*?)```/g, (_, code) => `<pre><code>${code}</code></pre>`);
  html = html.replace(/`([^`]+)`/g, "<code>$1</code>");
  html = html.replace(/^### (.*)$/gm, "<h3>$1</h3>");
  html = html.replace(/^## (.*)$/gm, "<h2>$1</h2>");
  html = html.replace(/^# (.*)$/gm, "<h1>$1</h1>");
  html = html.replace(/^> (.*)$/gm, "<blockquote>$1</blockquote>");
  html = html.replace(/\*\*(.*?)\*\*/g, "<strong>$1</strong>");
  html = html.replace(/\*(.*?)\*/g, "<em>$1</em>");
  // Links: only http(s) and mailto become anchors; anything else (for
  // example javascript:) stays as plain text.
  html = html.replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, (match, label, url) =>
    /^(https?:\/\/|mailto:)/i.test(url)
      ? `<a href="${url}" target="_blank" rel="noopener noreferrer">${label}</a>`
      : match);
  html = html.replace(/^\s*[-*] (.*)$/gm, "<li>$1</li>");
  html = html.replace(/(<li>.*<\/li>\n?)+/g, (match) => `<ul>${match}</ul>`);
  html = html.split(/\n{2,}/).map((block) => {
    if (/^<(h1|h2|h3|ul|pre|blockquote)/.test(block.trim())) return block;
    return block.trim() ? `<p>${block.replace(/\n/g, "<br>")}</p>` : "";
  }).join("\n");

  return html;
}

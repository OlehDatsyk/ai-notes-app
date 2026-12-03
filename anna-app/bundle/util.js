/**
 * util.js
 * =======
 * Small, dependency-free helpers shared by the AI Notes Anna App.
 * Ported from the web app's static/js/search.js (escapeHtml, timeAgo,
 * debounce, renderMarkdown) as ES modules, with markdown links hardened so
 * only http(s) URLs become clickable.
 */

export function escapeHtml(str) {
  return String(str ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export function debounce(fn, delay) {
  let timer;
  return (...args) => {
    clearTimeout(timer);
    timer = setTimeout(() => fn(...args), delay);
  };
}

export function timeAgo(isoString) {
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return "";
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

export function countWords(text) {
  const trimmed = String(text ?? "").trim();
  return trimmed ? trimmed.split(/\s+/).length : 0;
}

/** Random id that is safe inside storage keys ([a-z0-9]). */
export function newId() {
  const bytes = new Uint8Array(12);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => b.toString(36).padStart(2, "0")).join("").slice(0, 20);
}

/** Size in bytes of a value once serialised as JSON (UTF-8). */
export function jsonByteSize(value) {
  return new TextEncoder().encode(JSON.stringify(value)).length;
}

/** Short, stable hash of a string (FNV-1a, hex). Used for result caching. */
export function hashString(str) {
  let h = 0x811c9dc5;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h.toString(16).padStart(8, "0");
}

/** Normalise a tag list: trimmed, lowercase, unique, non-empty, max 30 chars each. */
export function normalizeTags(tags, max = 10) {
  const out = [];
  for (const raw of Array.isArray(tags) ? tags : []) {
    const tag = String(raw ?? "").trim().toLowerCase().replace(/^#/, "").slice(0, 30);
    if (tag && !out.includes(tag)) out.push(tag);
    if (out.length >= max) break;
  }
  return out;
}

/** Parse "a, b, #c" into a normalised tag list. */
export function parseTagInput(text) {
  return normalizeTags(String(text ?? "").split(","));
}

// Minimal Markdown -> HTML renderer covering the subset used in notes
// (headers, bold/italic, lists, code, blockquotes, links). Input is escaped
// first, so note text can never inject HTML.
export function renderMarkdown(src) {
  if (!src) return "";
  let html = escapeHtml(src);

  html = html.replace(/```([\s\S]*?)```/g, (_, code) => `<pre><code>${code}</code></pre>`);
  html = html.replace(/`([^`]+)`/g, "<code>$1</code>");
  html = html.replace(/^### (.*)$/gm, "<h3>$1</h3>");
  html = html.replace(/^## (.*)$/gm, "<h2>$1</h2>");
  html = html.replace(/^# (.*)$/gm, "<h1>$1</h1>");
  html = html.replace(/^&gt; (.*)$/gm, "<blockquote>$1</blockquote>");
  html = html.replace(/\*\*(.*?)\*\*/g, "<strong>$1</strong>");
  html = html.replace(/\*(.*?)\*/g, "<em>$1</em>");
  // Only http(s) links become anchors; anything else stays plain text.
  html = html.replace(/\[([^\]]+)\]\((https?:\/\/[^)\s]+)\)/g,
    '<a href="$2" target="_blank" rel="noopener noreferrer">$1</a>');
  html = html.replace(/^\s*[-*] (.*)$/gm, "<li>$1</li>");
  html = html.replace(/(<li>.*<\/li>\n?)+/g, (match) => `<ul>${match}</ul>`);
  html = html.split(/\n{2,}/).map((block) => {
    if (/^<(h1|h2|h3|ul|pre|blockquote)/.test(block.trim())) return block;
    return block.trim() ? `<p>${block.replace(/\n/g, "<br>")}</p>` : "";
  }).join("\n");

  return html;
}

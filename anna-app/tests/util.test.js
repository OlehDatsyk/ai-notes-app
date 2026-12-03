import { describe, expect, it } from "vitest";
import { escapeHtml, renderMarkdown } from "../bundle/util.js";

// Note content and AI output are rendered with innerHTML, so the renderer
// must never let markup or script URLs through.
describe("escapeHtml", () => {
  it("escapes all five HTML special characters", () => {
    expect(escapeHtml(`<a href="x" onclick='y'>&</a>`)).toBe("&lt;a href=&quot;x&quot; onclick=&#39;y&#39;&gt;&amp;&lt;/a&gt;");
  });
});

describe("renderMarkdown is safe against XSS", () => {
  const payloads = [
    "<script>alert(1)</script>",
    '<img src=x onerror="alert(1)">',
    "[click](javascript:alert(1))",
    '[x](https://ok.example/" onmouseover="alert(1))',
    "<iframe src=https://evil.example></iframe>",
    "[x](data:text/html;base64,PHNjcmlwdD4=)",
  ];
  for (const p of payloads) {
    it(`neutralises ${JSON.stringify(p).slice(0, 40)}`, () => {
      const html = renderMarkdown(p);
      expect(html).not.toMatch(/<(script|img|iframe)\b/i);
      expect(html).not.toMatch(/href="(javascript|data):/i);
      expect(html).not.toMatch(/"\s+on\w+=/i);
    });
  }
  it("still turns http(s) links into safe anchors", () => {
    expect(renderMarkdown("[docs](https://example.com/a)")).toContain('<a href="https://example.com/a" target="_blank" rel="noopener noreferrer">docs</a>');
  });
});

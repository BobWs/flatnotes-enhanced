import test from "node:test";
import assert from "node:assert/strict";
import { truncateMarkdown } from "../previewTruncate.js";

test("short content is untouched", () => {
  assert.equal(truncateMarkdown("hello", 100), "hello");
});

test("cuts at the end of the line that crosses the limit", () => {
  const text = Array.from({ length: 10 }, (_, i) => `line ${i}`).join("\n");
  const out = truncateMarkdown(text, 20);
  assert.ok(out.endsWith("\n\n…"));
  assert.ok(out.startsWith("line 0\nline 1\nline 2"));
  assert.ok(!out.includes("line 9"));
});

test("never cuts inside a fenced block", () => {
  const sheet = "```spreadsheet\n" + '{"head":["A"],\n"rows":[["1"],\n["2"]]}' + "\n```";
  const text = "intro\n\n" + sheet + "\n\nafter\n" + "x\n".repeat(50);
  const out = truncateMarkdown(text, 30);
  assert.ok(out.includes(sheet));
  assert.ok(out.endsWith("\n\n…"));
});

test("an unclosed fence returns the rest rather than a broken block", () => {
  const text = "a\n```js\n" + "code\n".repeat(30);
  assert.equal(truncateMarkdown(text, 20), text);
});

test("a single huge line is cut plainly", () => {
  const out = truncateMarkdown("y".repeat(500) + "\nnext", 50);
  assert.equal(out, "y".repeat(50) + "\n\n…");
});

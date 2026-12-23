import test from "node:test";
import assert from "node:assert/strict";
import {
  findMarkdownTables,
  parseMarkdownTable,
  replaceMarkdownTable,
  serializeMarkdownTable,
  splitRow,
} from "../components/toastui/markdownTable.js";

const T = "| a | b |\n| --- | :-: |\n| 1 | 2 |\n| 3 | 4 |";

test("splitRow handles optional pipes and escaped pipes", () => {
  assert.deepEqual(splitRow("| a | b |"), ["a", "b"]);
  assert.deepEqual(splitRow("a | b"), ["a", "b"]);
  assert.deepEqual(splitRow("| x \\| y | z |"), ["x | y", "z"]);
  assert.deepEqual(splitRow("| a | |"), ["a", ""]);
});

test("finds tables, skipping fences and frontmatter", () => {
  const md = `---\ntitle: a | b\n---\n\n${T}\n\ntext\n\n\`\`\`\n${T}\n\`\`\`\n\n~~~md\n${T}\n~~~\n\n${T}\n`;
  const found = findMarkdownTables(md);
  assert.equal(found.length, 2);
  assert.equal(found[0].text, T);
});

test("a spreadsheet block is not a table", () => {
  const md = '```spreadsheet\n{"head":["a|b"],\n"rows":[["|---|"]]}\n```\n\n' + T;
  assert.equal(findMarkdownTables(md).length, 1);
});

test("requires a delimiter row with matching column count", () => {
  assert.equal(findMarkdownTables("| a | b |\n| --- |\n| 1 | 2 |").length, 0);
  assert.equal(findMarkdownTables("a | b\nnot a delimiter\n").length, 0);
  assert.equal(findMarkdownTables("a | b\n--- | ---\n1 | 2").length, 1);
});

test("table ends at a blank line or a line without a pipe", () => {
  const t = findMarkdownTables(`${T}\nplain text\n`);
  assert.equal(t[0].endLine, 4);
});

test("parse: alignment, padding and truncation of ragged rows", () => {
  const p = parseMarkdownTable("| a | b |\n| :-- | --: |\n| 1 |\n| 1 | 2 | 3 |");
  assert.deepEqual(p.align, ["left", "right"]);
  assert.deepEqual(p.rows, [["1", ""], ["1", "2"]]);
  assert.equal(parseMarkdownTable(T).align[1], "center");
});

test("serialize escapes pipes, converts newlines and aligns", () => {
  const out = serializeMarkdownTable({
    head: ["Name", "Qty"],
    rows: [["a|b", "1"], ["x\ny", "22"]],
    align: [null, "right"],
  });
  assert.equal(out[0], "| Name   | Qty |");
  assert.equal(out[1], "| ------ | --: |");
  assert.equal(out[2], "| a\\|b   |   1 |");
  assert.equal(out[3], "| x<br>y |  22 |");
});

test("serialize then parse round-trips", () => {
  const data = { head: ["A", "B|C"], rows: [["1", "x | y"], ["", "z"]], align: ["center", "left"] };
  const back = parseMarkdownTable(serializeMarkdownTable(data).join("\n"));
  assert.deepEqual(back, data);
});

test("replace edits only the chosen table", () => {
  const md = `intro\n\n${T}\n\nmid\n\n${T}\n\nend\n`;
  const data = { head: ["a", "b"], rows: [["9", "9"]], align: [null, null] };
  const out = replaceMarkdownTable(md, 1, data, T);
  const found = findMarkdownTables(out);
  assert.equal(found[0].text, T);
  assert.equal(parseMarkdownTable(found[1].text).rows[0][0], "9");
  assert.ok(out.startsWith("intro\n\n" + T + "\n\nmid"));
  assert.ok(out.endsWith("\n\nend\n"));
});

test("replace refuses a stale table", () => {
  assert.equal(replaceMarkdownTable(T, 0, parseMarkdownTable(T), T.replace("1", "7")), null);
  assert.equal(replaceMarkdownTable(T, 3, parseMarkdownTable(T), T), null);
});

test("replace keeps CRLF line endings and blockquote prefixes", () => {
  const md = `x\r\n\r\n${T.replace(/\n/g, "\r\n")}\r\n\r\ny\r\n`;
  const data = { head: ["a"], rows: [["1"]], align: [null] };
  const out = replaceMarkdownTable(md, 0, data, T);
  assert.ok(!/[^\r]\n/.test(out));
  const q = "> " + T.split("\n").join("\n> ");
  const outQ = replaceMarkdownTable(q, 0, data, T);
  assert.ok(outQ.split("\n").every((l) => l.startsWith("> ")));
});

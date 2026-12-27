import test from "node:test";
import assert from "node:assert/strict";
import {
  defaultSpreadsheetData, parseSpreadsheetJson, serializeSpreadsheetJson, buildSpreadsheetBlock,
  findSpreadsheetBlocks, replaceSpreadsheetBlock, safeColor, safeFontFamily, colorToRgbTriplet,
} from "../components/toastui/markdownSpreadsheet.js";

test("default data is a valid 3x3 sheet", () => {
  const d = defaultSpreadsheetData();
  assert.deepEqual(d.head, ["A", "B", "C"]);
  assert.equal(d.rows.length, 3);
  assert.equal(d.rows[0].length, 3);
});

test("unreadable text gives null, never a replacement sheet", () => {
  assert.equal(parseSpreadsheetJson("{ not json"), null);
  assert.equal(parseSpreadsheetJson("[1,2]"), null);
  assert.equal(parseSpreadsheetJson(""), null);
});

test("missing fields get defaults; rows and per-column arrays are made rectangular", () => {
  const d = parseSpreadsheetJson('{"head":["A","B","C"],"rows":[["1"],["1","2","3","4"]],"types":["number"]}');
  assert.equal(d.head.length, 4);
  assert.ok(d.rows.every((r) => r.length === 4));
  assert.equal(d.types.length, 4);
  assert.equal(d.types[0], "number");
  assert.equal(d.types[1], "text");
  assert.equal(d.locale, "en-US");
});

test("cell values are coerced to strings", () => {
  const d = parseSpreadsheetJson('{"head":["A"],"rows":[[1],[null],[true]]}');
  assert.deepEqual(d.rows, [["1"], [""], ["true"]]);
});

test("untrusted style values are rejected", () => {
  const d = parseSpreadsheetJson(JSON.stringify({
    head: ["A"], rows: [["x"]],
    headerBg: "red;position:fixed", headerText: "#112233",
    tintCells: { "0,0": "#abc", "0,1": "url(x)" , "bad key": "#fff" },
    fontFamilyCols: { 0: "Arial", 1: "x;y" },
    types: ["<script>"], align: ["middle"],
  }));
  assert.equal(d.headerBg, "");
  assert.equal(d.headerText, "#112233");
  assert.deepEqual(d.tintCells, { "0,0": "#abc" });
  assert.deepEqual(d.fontFamilyCols, { 0: "Arial" });
  assert.equal(d.types[0], "text");
  assert.equal(d.align[0], null);
  assert.equal(safeColor("rgb(1, 2, 3)"), "rgb(1, 2, 3)");
  assert.equal(safeColor("expression(1)"), "");
  assert.equal(safeFontFamily("Segoe UI, Arial"), "Segoe UI, Arial");
});

test("serialize → parse round-trips", () => {
  const d = defaultSpreadsheetData(2, 2);
  d.rows[0][0] = 'He said "hi"\nline2';
  d.rows[1][1] = "=A1";
  d.tintCols = { 1: "#fef08a" };
  d.boldRows = { 0: true };
  d.decimals = [2, -1];
  d.locale = "nl-NL";
  const back = parseSpreadsheetJson(serializeSpreadsheetJson(d));
  assert.deepEqual(back, d);
});

test("serialized form is one row per line and omits defaults", () => {
  const text = serializeSpreadsheetJson(defaultSpreadsheetData(2, 2));
  assert.ok(text.split("\n").length <= 9, text);
  assert.ok(!text.includes("tintCells"));
  JSON.parse(text);
});

test("empty rows serialize and parse", () => {
  const d = defaultSpreadsheetData(2, 0);
  assert.deepEqual(parseSpreadsheetJson(serializeSpreadsheetJson(d)).rows, []);
});

const NOTE = [
  "# T", "",
  "```spreadsheet", '{"head":["A"],"rows":[["1"]]}', "```", "",
  "````md", "```spreadsheet", "not a block", "```", "````", "",
  "~~~", "```spreadsheet", "~~~", "",
  "```spreadsheet", '{"head":["A"],"rows":[["1"]]}', "```", "tail",
].join("\n");

test("finder counts only real top-level blocks, in order", () => {
  const blocks = findSpreadsheetBlocks(NOTE);
  assert.equal(blocks.length, 2);
  assert.equal(blocks[0].body, '{"head":["A"],"rows":[["1"]]}');
  assert.equal(blocks[0].start, 2);
});

test("replace targets the block by index even when bodies are identical", () => {
  const next = buildSpreadsheetBlock({ ...defaultSpreadsheetData(1, 1), rows: [["99"]] });
  const out = replaceSpreadsheetBlock(NOTE, 1, next, '{"head":["A"],"rows":[["1"]]}');
  const blocks = findSpreadsheetBlocks(out);
  assert.equal(blocks.length, 2);
  assert.equal(blocks[0].body, '{"head":["A"],"rows":[["1"]]}');
  assert.ok(blocks[1].body.includes('"99"'));
  assert.ok(out.endsWith("tail"));
});

test("replace refuses when the block moved or changed", () => {
  const next = buildSpreadsheetBlock(defaultSpreadsheetData(1, 1));
  assert.equal(replaceSpreadsheetBlock(NOTE, 1, next, "something else"), null);
  assert.equal(replaceSpreadsheetBlock(NOTE, 5, next, "x"), null);
});

test("replace keeps CRLF notes consistent", () => {
  const crlf = "a\r\n```spreadsheet\r\n{}\r\n```\r\nb";
  const out = replaceSpreadsheetBlock(crlf, 0, "```spreadsheet\nX\n```", "{}");
  assert.equal(out, "a\r\n```spreadsheet\r\nX\r\n```\r\nb");
});

test("colorToRgbTriplet reads opaque colours and leaves the rest alone", () => {
  assert.equal(colorToRgbTriplet("#fef08a"), "254 240 138");
  assert.equal(colorToRgbTriplet("#FFF"), "255 255 255");
  assert.equal(colorToRgbTriplet("rgb(10, 20, 30)"), "10 20 30");
  assert.equal(colorToRgbTriplet("rgb(10 20 30)"), "10 20 30");
  assert.equal(colorToRgbTriplet("#fef08a80"), null); // translucent: used as is
  assert.equal(colorToRgbTriplet("rgba(1,2,3,0.5)"), null);
  assert.equal(colorToRgbTriplet("rgb(300, 0, 0)"), null);
  assert.equal(colorToRgbTriplet("red; background:url(x)"), null);
  assert.equal(colorToRgbTriplet(undefined), null);
});

test("wrap flags are kept, cleaned and only written when set", () => {
  const d = parseSpreadsheetJson('{"head":["A","B"],"rows":[["x","y"]],"wrapCells":{"0,1":true,"bad":true,"0,0":false},"wrapCols":{"0":1},"wrapRows":{"row:0":true}}');
  assert.deepEqual(d.wrapCells, { "0,1": true });
  assert.deepEqual(d.wrapCols, { 0: true });
  assert.deepEqual(d.wrapRows, { "row:0": true });
  const out = JSON.parse(serializeSpreadsheetJson(d));
  assert.deepEqual(out.wrapCells, { "0,1": true });
  const plain = JSON.parse(serializeSpreadsheetJson(parseSpreadsheetJson('{"head":["A"],"rows":[["x"]]}')));
  assert.ok(!("wrapCells" in plain) && !("wrapCols" in plain) && !("wrapRows" in plain));
});

import test from "node:test";
import assert from "node:assert/strict";
import {
  fmtNum, parseDateStr, fmtDateParts, detectColType, parseCSV, parseDelimited, parseMarkdownTableImport, isCheckedValue,
} from "../components/toastui/spreadsheetFormat.js";

test("number and currency formatting", () => {
  assert.equal(fmtNum(1234.5, "number", 2, "en-US"), "1,234.50");
  assert.equal(fmtNum(1234.5, "currency_usd", -1, "en-US"), "$1,234.50");
  assert.equal(fmtNum(1234, "currency_jpy", -1, "en-US"), "¥1,234");
  assert.equal(fmtNum(0.1 + 0.2, "text", -1, "en-US"), "0.3");
  assert.equal(fmtNum("#DIV/0!", "number", 2, "en-US"), "#DIV/0!");
});

test("dates parse without locale surprises", () => {
  assert.deepEqual(parseDateStr("07-04-2026"), { y: 2026, mo: 4, d: 7, time: null });
  assert.deepEqual(parseDateStr("04/07/2026"), { y: 2026, mo: 4, d: 7, time: null });
  assert.equal(fmtDateParts(parseDateStr("2026-04-07"), "date_dmy"), "07-04-2026");
  assert.equal(fmtDateParts(parseDateStr("7 April 2026"), "date_textual"), "07 Apr 2026");
  assert.equal(parseDateStr("hello"), null);
});

test("column type detection", () => {
  assert.equal(detectColType(["1", "2.5", ""]), "number");
  assert.equal(detectColType(["$1", "$2.50"]), "currency_usd");
  assert.equal(detectColType(["€1", "2"]), "currency_eur");
  assert.equal(detectColType(["true", "false"]), "checkbox");
  assert.equal(detectColType(["0", "1", "1"]), "number");
  assert.equal(detectColType(["2026-01-02", "2026-02-03"]), "date_iso");
  assert.equal(detectColType(["1999", "2024"]), "date_year");
  assert.equal(detectColType(["1234", "5678"]), "number");
  assert.equal(detectColType(["abc", "1"]), "text");
});

test("checkbox values", () => {
  assert.ok(isCheckedValue("TRUE") && isCheckedValue(" yes ") && isCheckedValue("1"));
  assert.ok(!isCheckedValue("false") && !isCheckedValue(""));
});

test("CSV: quotes, embedded newlines, BOM, CRLF", () => {
  const rows = parseDelimited('\uFEFFa,b\r\n"x, y","line1\nline2"\r\n"q""q",z', ",");
  assert.deepEqual(rows, [["a", "b"], ["x, y", "line1\nline2"], ['q"q', "z"]]);
});

test("CSV: delimiter detection and ragged rows", () => {
  const semi = parseCSV("Name;Qty\nApple;3\nPear");
  assert.deepEqual(semi, { head: ["Name", "Qty"], rows: [["Apple", "3"], ["Pear", ""]] });
  const tsv = parseCSV("a\tb\n1\t2");
  assert.deepEqual(tsv.head, ["a", "b"]);
  assert.equal(parseCSV("\n\n"), null);
});

test("markdown table import with alignment and escaped pipes", () => {
  const t = parseMarkdownTableImport("| Item | Price |\n| :--- | ---: |\n| a\\|b | 1 |\n| c |");
  assert.deepEqual(t.head, ["Item", "Price"]);
  assert.deepEqual(t.align, ["left", "right"]);
  assert.deepEqual(t.rows, [["a|b", "1"], ["c", ""]]);
  assert.equal(parseMarkdownTableImport("no table here"), null);
});

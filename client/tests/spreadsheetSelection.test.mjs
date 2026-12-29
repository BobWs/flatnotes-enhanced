import test from "node:test";
import assert from "node:assert/strict";
import {
  cellRange, colRange, rowRange, inRange, isMulti, clampRange, rangeTargets,
  rangeCols, rangeBodyRows, rangeLabel, rangeToTsv, moveCorner, writeLayeredStyle,
} from "../components/toastui/spreadsheetSelection.js";

const letter = (c) => String.fromCharCode(65 + c);

test("cellRange orders its corners", () => {
  assert.deepEqual(cellRange([3, 2], [1, 4]), { kind: "cells", r1: 1, c1: 2, r2: 3, c2: 4 });
  assert.ok(!isMulti(cellRange([1, 1], [1, 1])));
  assert.ok(isMulti(cellRange([1, 1], [1, 2])));
});

test("colRange spans the header and all rows, rowRange all columns", () => {
  assert.deepEqual(colRange(3, 1, 5), { kind: "cols", r1: -1, r2: 4, c1: 1, c2: 3 });
  assert.deepEqual(rowRange(2, 0, 4), { kind: "rows", r1: 0, r2: 2, c1: 0, c2: 3 });
});

test("inRange is inclusive", () => {
  const rg = cellRange([1, 1], [2, 3]);
  assert.ok(inRange(rg, 1, 1) && inRange(rg, 2, 3));
  assert.ok(!inRange(rg, 0, 1) && !inRange(rg, 1, 4));
  assert.ok(!inRange(null, 0, 0));
});

test("targets: columns and rows are stored as whole columns/rows, cells one by one", () => {
  assert.deepEqual(rangeTargets(colRange(1, 2, 5)), { kind: "cols", cols: [1, 2], rows: [], cells: [] });
  assert.deepEqual(rangeTargets(rowRange(0, 1, 3)), { kind: "rows", cols: [], rows: [0, 1], cells: [] });
  assert.deepEqual(rangeTargets(cellRange([0, 0], [1, 1])).cells, ["0,0", "0,1", "1,0", "1,1"]);
  assert.deepEqual(rangeTargets(cellRange([-1, 2], [-1, 2])).cells, ["-1,2"]);
});

test("rangeCols and rangeBodyRows", () => {
  const rg = cellRange([-1, 1], [2, 3]);
  assert.deepEqual(rangeCols(rg), [1, 2, 3]);
  assert.deepEqual(rangeBodyRows(rg), [0, 1, 2]);
});

test("labels read like a spreadsheet", () => {
  assert.equal(rangeLabel(cellRange([1, 1], [1, 1]), letter, 4), "B2");
  assert.equal(rangeLabel(cellRange([1, 1], [3, 2]), letter, 4), "B2:C4");
  assert.equal(rangeLabel(cellRange([-1, 0], [-1, 0]), letter, 4), "AH");
  assert.equal(rangeLabel(colRange(1, 1, 5), letter, 4), "Column B");
  assert.equal(rangeLabel(colRange(1, 3, 5), letter, 4), "Columns B–D");
  assert.equal(rangeLabel(colRange(0, 3, 5), letter, 4), "All");
  assert.equal(rangeLabel(colRange(0, 0, 5), letter, 1), "Column A");
  assert.equal(rangeLabel(rowRange(2, 2, 4), letter, 4), "Row 3");
  assert.equal(rangeLabel(rowRange(1, 3, 4), letter, 4), "Rows 2–4");
  assert.equal(rangeLabel(null, letter, 4), "");
});

test("clampRange keeps a range inside the sheet", () => {
  assert.deepEqual(clampRange(cellRange([0, 0], [9, 9]), 3, 2), { kind: "cells", r1: 0, c1: 0, r2: 2, c2: 1 });
});

test("TSV quotes tabs, line breaks and quotes", () => {
  const data = [["a", "b\tc"], ['say "hi"', "x\ny"]];
  const tsv = rangeToTsv(cellRange([0, 0], [1, 1]), (r, c) => data[r][c]);
  assert.equal(tsv, 'a\t"b\tc"\n"say ""hi"""\t"x\ny"');
});

test("TSV skips the header row", () => {
  const tsv = rangeToTsv(cellRange([-1, 0], [0, 0]), (r) => (r === 0 ? "body" : "head"));
  assert.equal(tsv, "body");
});

test("moveCorner respects the selection kind and the sheet edges", () => {
  assert.deepEqual(moveCorner(null, [1, 1], "cells", 1, 0, 3, 3), [2, 1]);
  assert.deepEqual(moveCorner(null, [2, 2], "cells", 1, 1, 3, 3), [2, 2]);
  assert.deepEqual(moveCorner(null, [0, 0], "cells", -5, -5, 3, 3), [-1, 0]);
  assert.deepEqual(moveCorner(null, [-1, 1], "cols", 1, 1, 3, 3), [-1, 2]);
  assert.deepEqual(moveCorner(null, [1, 0], "rows", 1, 1, 3, 3), [2, 0]);
});

// ─── writeLayeredStyle ───────────────────────────────────────────────────────
// A 4x3 sheet; styles live in three maps (cells "r,c", columns, rows).
const DIMS = { numRows: 4, numCols: 3 };
function write(state, range, value, cascade = true) {
  const next = { cells: { ...state.cells }, cols: { ...state.cols }, rows: { ...state.rows } };
  writeLayeredStyle(
    { cells: { map: next.cells, key: (k) => k }, cols: { map: next.cols, key: (k) => k }, rows: { map: next.rows, key: (k) => k } },
    rangeTargets(range), value, { ...DIMS, cascade },
  );
  return next;
}
const effective = (st, r, c) => st.cells[`${r},${c}`] ?? st.cols[c] ?? st.rows[r];
const grid = (st) => Array.from({ length: 4 }, (_, r) => Array.from({ length: 3 }, (_, c) => effective(st, r, c)));
const EMPTY = { cells: {}, cols: {}, rows: {} };

test("resetting a column removes the cells' own entries in it", () => {
  const st = write({ cells: { "1,0": "red", "2,1": "blue" }, cols: {}, rows: {} }, colRange(0, 0, 4), undefined);
  assert.deepEqual(st.cells, { "2,1": "blue" });
});

test("resetting a row removes the cells' own entries in it", () => {
  const st = write({ cells: { "1,0": "red", "1,2": "red", "2,1": "blue" }, cols: {}, rows: {} }, rowRange(1, 1, 3), undefined);
  assert.deepEqual(st.cells, { "2,1": "blue" });
});

test("resetting a column also clears a row colour crossing it, and keeps the rest of that row", () => {
  const before = { cells: {}, cols: {}, rows: { 1: "green" } };
  const st = write(before, colRange(0, 0, 4), undefined);
  assert.deepEqual(grid(st)[1], [undefined, "green", "green"]);
  assert.equal(st.rows[1], undefined);
});

test("resetting a row clears a column colour crossing it, and keeps the rest of that column", () => {
  const st = write({ cells: {}, cols: { 1: "green" }, rows: {} }, rowRange(2, 2, 3), undefined);
  assert.deepEqual(grid(st).map((r) => r[1]), ["green", "green", undefined, "green"]);
});

test("resetting a single cell inside a coloured column or row clears only that cell", () => {
  const st = write({ cells: {}, cols: { 0: "red" }, rows: { 3: "blue" } }, cellRange([3, 0], [3, 0]), undefined);
  const g = grid(st);
  assert.equal(g[3][0], undefined);
  assert.deepEqual([g[0][0], g[1][0], g[2][0]], ["red", "red", "red"]);
  assert.deepEqual([g[3][1], g[3][2]], ["blue", "blue"]);
});

test("a reset touches nothing outside the selection", () => {
  const before = { cells: { "0,2": "x" }, cols: { 1: "c" }, rows: { 3: "r" } };
  const ref = grid(before);
  const g = grid(write(before, cellRange([1, 0], [2, 1]), undefined));
  for (let r = 0; r < 4; r++) for (let c = 0; c < 3; c++) {
    const inside = r >= 1 && r <= 2 && c <= 1;
    assert.equal(g[r][c], inside ? undefined : ref[r][c], `${r},${c}`);
  }
});

test("setting a column or row replaces the cells' own values, including across a column colour", () => {
  let st = write({ cells: { "1,0": "red" }, cols: { 2: "blue" }, rows: {} }, colRange(0, 0, 4), "green");
  assert.equal(effective(st, 1, 0), "green");
  st = write({ cells: { "1,0": "red" }, cols: { 2: "blue" }, rows: {} }, rowRange(1, 1, 3), "green");
  assert.deepEqual(grid(st)[1], ["green", "green", "green"]);
  assert.equal(effective(st, 0, 2), "blue");
});

test("without cascade only the targeted layer and cell entries change", () => {
  const st = write({ cells: { "1,0": "x" }, cols: { 1: "c" }, rows: { 2: "r" } }, colRange(0, 0, 4), undefined, false);
  assert.deepEqual(st, { cells: {}, cols: { 1: "c" }, rows: { 2: "r" } });
});

test("setting a cell block writes one entry per cell", () => {
  assert.deepEqual(write(EMPTY, cellRange([0, 0], [1, 1]), "z").cells, { "0,0": "z", "0,1": "z", "1,0": "z", "1,1": "z" });
});

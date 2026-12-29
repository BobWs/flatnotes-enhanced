import test from "node:test";
import assert from "node:assert/strict";
import {
  cellRange, colRange, rowRange, inRange, isMulti, clampRange, rangeTargets,
  rangeCols, rangeBodyRows, rangeLabel, rangeToTsv, moveCorner,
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

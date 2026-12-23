import test from "node:test";
import assert from "node:assert/strict";
import {
  axisDelete,
  axisFollowOwnRow,
  axisInsert,
  axisSwap,
  rewriteFormula,
  rewriteSheetFormulas,
} from "../components/toastui/spreadsheetRefs.js";
import { createSheetEvaluator } from "../components/toastui/spreadsheetFormula.js";

const row = (f, ...maps) => rewriteFormula(f, { row: maps[0], col: maps[1] });

test("insert row: references at or below the new row shift, ranges around it grow", () => {
  const m = axisInsert(2); // new row is row 3
  assert.equal(row("=A2+A3", m), "=A2+A4");
  assert.equal(row("=SUM(B1:B4)", m), "=SUM(B1:B5)");
  assert.equal(row("=SUM(B3:B4)", m), "=SUM(B4:B5)");
  assert.equal(row("=SUM(B1:B2)", m), "=SUM(B1:B2)");
});

test("delete row: shrinks ranges, #REF! for a deleted single cell", () => {
  const m = axisDelete(1); // row 2
  assert.equal(row("=A1+A2+A3", m), "=A1+#REF!+A2");
  assert.equal(row("=SUM(B1:B4)", m), "=SUM(B1:B3)");
  assert.equal(row("=SUM(B2:B2)", m), "=SUM(#REF!)");
  assert.equal(row("=SUM(B2:B3)", m), "=SUM(B2:B2)");
  assert.equal(row("=SUM(B1:B2)", m), "=SUM(B1:B1)");
});

test("insert and delete columns", () => {
  assert.equal(row("=B1+C1", undefined, axisInsert(1)), "=C1+D1");
  assert.equal(row("=SUM(A1:C1)", undefined, axisInsert(1)), "=SUM(A1:D1)");
  assert.equal(row("=A1+B1+C1", undefined, axisDelete(1)), "=A1+#REF!+B1");
  assert.equal(row("=SUM(A:C)", undefined, axisDelete(0)), "=SUM(A:B)");
  assert.equal(row("=SUM(B:B)", undefined, axisDelete(1)), "=SUM(#REF!)");
});

test("whole-column references ignore row operations", () => {
  assert.equal(row("=SUM(B:B)", axisInsert(0)), "=SUM(B:B)");
});

test("swap: references follow the moved cells", () => {
  assert.equal(row("=A1+A2", axisSwap(0, 1)), "=A2+A1");
  assert.equal(row("=SUM(B1:B3)", axisSwap(1, 2)), "=SUM(B1:B3)");
  assert.equal(row("=SUM(B1:B3)", axisSwap(2, 3)), "=SUM(B1:B2)"); // last row moved out
  assert.equal(row("=SUM(B2:B3)", axisSwap(0, 1)), "=SUM(B3:B3)"); // first row moved out
  assert.equal(row("=SUM(B2:B2)", axisSwap(1, 2)), "=SUM(B3:B3)"); // a single cell follows its row
  assert.equal(row("=B1+C1", undefined, axisSwap(1, 2)), "=C1+B1");
});

test("$ markers and spacing are preserved, column letters are upper-cased", () => {
  assert.equal(row("= $a$1 + b2 * 2", axisInsert(0)), "= $A$2 + B3 * 2");
  assert.equal(row("=sum(a1:b2)", axisInsert(0)), "=sum(A2:B3)");
});

test("functions, numbers and shorthands are not mistaken for references", () => {
  assert.equal(row("=ROUND(A1,2)+1E5", axisInsert(0)), "=ROUND(A2,2)+1E5");
  assert.equal(row("=SUM<", axisInsert(0)), "=SUM<");
  assert.equal(row("=SUM^", axisDelete(0)), "=SUM^");
  assert.equal(row("=IF(A1>0,A1,0)", axisInsert(0)), "=IF(A2>0,A2,0)");
  assert.equal(row("plain text", axisInsert(0)), "plain text");
});

test("sorting: only references to the formula's own row follow it", () => {
  const m = axisFollowOwnRow(0, 2);
  assert.equal(row("=B1*C1", m), "=B3*C3");
  assert.equal(row("=SUM(B1:C1)", m), "=SUM(B3:C3)");
  assert.equal(row("=B1+B2", m), "=B3+B2");
  assert.equal(row("=SUM(B1:B4)", m), "=SUM(B1:B4)");
});

test("a rewritten formula keeps its value, and a dead reference shows #REF!", () => {
  const rows = [["2", "3", "=A1*B1"], ["4", "5", "=A2*B2"], ["", "", "=SUM(C1:C2)"]];
  const before = createSheetEvaluator(rows).results;
  assert.equal(before.get("2,2"), 26);
  // insert a blank row at index 1 (between the two data rows)
  rows.splice(1, 0, ["", "", ""]);
  rewriteSheetFormulas(rows, { row: axisInsert(1) });
  assert.equal(rows[3][2], "=SUM(C1:C3)");
  assert.equal(createSheetEvaluator(rows).results.get("3,2"), 26);
  // delete the first data row: the sum shrinks, nothing else breaks
  rows.splice(0, 1);
  rewriteSheetFormulas(rows, { row: axisDelete(0) });
  assert.equal(createSheetEvaluator(rows).results.get("2,2"), 20);
  // delete a column that a formula refers to
  rewriteSheetFormulas(rows, { col: axisDelete(0) });
  assert.equal(rows[1][2], "=#REF!*A2");
  assert.equal(createSheetEvaluator(rows).results.get("1,2"), "#REF!");
});

test("per-row maps via a function", () => {
  const rows = [["=B1", "1"], ["=B2", "2"]];
  rewriteSheetFormulas(rows, (ri) => ({ row: axisFollowOwnRow(ri, 1 - ri) }));
  assert.deepEqual([rows[0][0], rows[1][0]], ["=B2", "=B1"]);
});

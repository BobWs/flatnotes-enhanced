import test from "node:test";
import assert from "node:assert/strict";
import {
  createSheetEvaluator, evaluateFormulaAt, expandShorthands, colLetter, colIndex, isErrorValue,
} from "../components/toastui/spreadsheetFormula.js";

const results = (rows) => createSheetEvaluator(rows).results;

test("column letters round-trip", () => {
  for (const n of [0, 1, 25, 26, 27, 51, 52, 701, 702]) assert.equal(colIndex(colLetter(n)), n);
  assert.equal(colLetter(26), "AA");
});

test("arithmetic, precedence, power, unary minus", () => {
  const r = results([["=1+2*3", "=(1+2)*3", "=2^3^2", "=-2+5", "=10/4"]]);
  assert.equal(r.get("0,0"), 7);
  assert.equal(r.get("0,1"), 9);
  assert.equal(r.get("0,2"), 64);
  assert.equal(r.get("0,3"), 3);
  assert.equal(r.get("0,4"), 2.5);
});

test("references, ranges, whole columns and shorthands", () => {
  const rows = [
    ["1", "2", "=SUM<"],
    ["3", "4", "=A2+B2"],
    ["=SUM^", "=SUM(A1:B2)", "=SUM(A:B)"],
  ];
  const r = results(rows);
  assert.equal(r.get("0,2"), 3);
  assert.equal(r.get("1,2"), 7);
  assert.equal(r.get("2,0"), 4);
  assert.equal(r.get("2,1"), 10);
  assert.equal(r.get("2,2"), 1 + 3 + 4 + 2 + 4 + 10);
});

test("shorthand expansion", () => {
  assert.equal(expandShorthands("=SUM<", 2, 3), "=SUM(A3:C3)");
  assert.equal(expandShorthands("=SUM^", 4, 1), "=SUM(B1:B4)");
  assert.equal(expandShorthands("=SUM<", 0, 0), "=0");
  assert.equal(expandShorthands("=A1+1", 0, 1), "=A1+1");
});

test("functions", () => {
  const rows = [["4", "9", "1", "7"]];
  const f = (s) => evaluateFormulaAt(s, 1, 0, rows);
  assert.equal(f("=SUM(A1:D1)"), 21);
  assert.equal(f("=AVG(A1:D1)"), 5.25);
  assert.equal(f("=MIN(A1:D1)"), 1);
  assert.equal(f("=MAX(A1:D1)"), 9);
  assert.equal(f("=COUNT(A1:D1)"), 4);
  assert.equal(f("=MEDIAN(A1:D1)"), 5.5);
  assert.equal(f("=MUL(A1,B1)"), 36);
  assert.equal(f("=ROUND(10/3,2)"), 3.33);
  assert.equal(f("=ABS(-3)"), 3);
  assert.equal(f("=SQRT(B1)"), 3);
});

test("comparisons and IF; the branch not taken may be an error", () => {
  const rows = [["5", "0"]];
  const f = (s) => evaluateFormulaAt(s, 1, 0, rows);
  assert.equal(f("=A1>3"), 1);
  assert.equal(f("=A1<>5"), 0);
  assert.equal(f("=IF(A1>3,10,20)"), 10);
  assert.equal(f("=IF(B1=0,0,A1/B1)"), 0);
  assert.equal(f("=IF(B1<>0,A1/B1,-1)"), -1);
});

test("errors: division by zero, bad syntax, text, unknown function", () => {
  const rows = [["abc", "0"]];
  const f = (s) => evaluateFormulaAt(s, 1, 0, rows);
  assert.equal(f("=1/B1"), "#DIV/0!");
  assert.equal(f("=1+"), "#ERR");
  assert.equal(f("=A1+1"), "#ERR");
  assert.equal(f("=NOPE(1)"), "#ERR");
  assert.equal(f("=1 @ 2"), "#ERR");
  assert.ok(isErrorValue("#CIRC!"));
  assert.ok(!isErrorValue("hello"));
});

test("blank cells are 0 when referenced and skipped in ranges", () => {
  const rows = [["", "4"]];
  assert.equal(evaluateFormulaAt("=A1+B1", 1, 0, rows), 4);
  assert.equal(evaluateFormulaAt("=AVG(A1:B1)", 1, 0, rows), 4);
});

test("errors propagate through ranges", () => {
  const rows = [["=1/0", "2"]];
  assert.equal(evaluateFormulaAt("=SUM(A1:B1)", 1, 0, rows), "#DIV/0!");
});

test("circular references are detected, not recursed forever", () => {
  const r = results([["=B1", "=A1"], ["=A2", "1"]]);
  assert.equal(r.get("0,0"), "#CIRC!");
  assert.equal(r.get("0,1"), "#CIRC!");
  assert.equal(r.get("1,0"), "#CIRC!");
});

test("absolute markers and lowercase are accepted", () => {
  assert.equal(evaluateFormulaAt("=$A$1+a1", 1, 0, [["2"]]), 4);
});

test("currency symbols in cells are tolerated", () => {
  assert.equal(evaluateFormulaAt("=A1+1", 1, 0, [["$12.50"]]), 13.5);
});

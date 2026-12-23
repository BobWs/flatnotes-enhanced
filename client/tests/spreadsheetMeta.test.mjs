import test from "node:test";
import assert from "node:assert/strict";
import { remapAxis, insertAt, removeAt, swapIndices, permute } from "../components/toastui/spreadsheetMeta.js";

test("deleting a row drops its styles and shifts later ones", () => {
  const rows = { 0: "a", 1: "b", 2: "c" };
  assert.deepEqual(remapAxis(rows, "row", removeAt(1), "row"), { 0: "a", 1: "c" });
});

test("cell and scoped keys follow the row", () => {
  const cells = { "0,1": 1, "2,0": 2, "-1,0": 3 };
  assert.deepEqual(remapAxis(cells, "row", insertAt(1)), { "0,1": 1, "3,0": 2, "-1,0": 3 });
  const colors = { "row:2": "#fff", "col:1": "#000", "2,2": "#111" };
  assert.deepEqual(remapAxis(colors, "row", swapIndices(2, 3)), { "row:3": "#fff", "col:1": "#000", "3,2": "#111" });
});

test("column remap leaves row keys alone", () => {
  const colors = { "row:2": "#fff", "col:1": "#000", "2,1": "#111" };
  assert.deepEqual(remapAxis(colors, "col", swapIndices(1, 0)), { "row:2": "#fff", "col:0": "#000", "2,0": "#111" });
});

test("plain keys only belong to the axis they are declared for", () => {
  const widths = { 0: 100, 2: 200 };
  assert.deepEqual(remapAxis(widths, "row", insertAt(0), "col"), widths);
  assert.deepEqual(remapAxis(widths, "col", insertAt(1), "col"), { 0: 100, 3: 200 });
});

test("permute for sorting", () => {
  assert.deepEqual(remapAxis({ 0: "x", 1: "y" }, "row", permute({ 0: 1, 1: 0 }), "row"), { 1: "x", 0: "y" });
});

/**
 * spreadsheetRefs.js
 *
 * Rewrites the cell references inside formulas when rows or columns are
 * inserted, deleted or moved, so formulas keep pointing at the data they were
 * written for. Pure functions, no DOM, no Vue.
 *
 * Row numbers in formulas are 1-based over the body rows (the header row is
 * not counted), columns are letters: A1 is the first column of the first body
 * row. A reference that points at a deleted row or column becomes #REF!.
 *
 * An "axis map" describes what happens to indexes (0-based) on one axis:
 *   point(i)    -> the new index, or null when that index was deleted
 *   range(s, e) -> the new [start, end], or null when the whole range was deleted
 */

import { colIndex, colLetter } from "./spreadsheetFormula.js";

/** A new row/column is inserted at index `at`; later indexes shift up. Ranges around it grow. */
export function axisInsert(at) {
  const shift = (i) => (i >= at ? i + 1 : i);
  return { point: shift, range: (s, e) => [shift(s), shift(e)] };
}

/** The row/column at index `at` is deleted; ranges shrink, a range of only that index disappears. */
export function axisDelete(at) {
  return {
    point: (i) => (i === at ? null : i > at ? i - 1 : i),
    range: (s, e) => {
      const ns = s > at ? s - 1 : s;
      const ne = e >= at ? e - 1 : e;
      return ne < ns ? null : [ns, ne];
    },
  };
}

/**
 * Two neighbouring rows/columns (a, b) trade places; references follow the
 * cells that moved. A range keeps the cells it contained that stay inside its
 * span, so swapping two rows inside a range changes nothing, and a row moved
 * out of the range's edge is dropped from it.
 */
export function axisSwap(a, b) {
  const swap = (i) => (i === a ? b : i === b ? a : i);
  return {
    point: swap,
    range: (s, e) => {
      const kept = [];
      for (let k = s; k <= e; k++) {
        const n = swap(k);
        if (n >= s && n <= e) kept.push(n);
      }
      if (kept.length === 0) {
        const x = swap(s);
        const y = swap(e);
        return [Math.min(x, y), Math.max(x, y)];
      }
      return [Math.min(...kept), Math.max(...kept)];
    },
  };
}

/**
 * Sorting: only references to the formula's own row follow it to its new
 * position (so =B1*C1 keeps working row by row); every other reference stays
 * where it is, as in Excel.
 */
export function axisFollowOwnRow(oldIndex, newIndex) {
  return {
    point: (i) => (i === oldIndex ? newIndex : i),
    range: (s, e) => (s === e && s === oldIndex ? [newIndex, newIndex] : [s, e]),
  };
}

const REF_PART = /^(\$?)([A-Za-z]{1,3})(\$?)(\d*)$/;

function parsePart(text) {
  const m = REF_PART.exec(text);
  if (!m) return null;
  return {
    colDollar: m[1],
    col: colIndex(m[2].toUpperCase()),
    rowDollar: m[3],
    row: m[4] === "" ? null : parseInt(m[4], 10) - 1,
  };
}

const writePart = (p) =>
  `${p.colDollar}${colLetter(p.col)}${p.row === null ? "" : `${p.rowDollar}${p.row + 1}`}`;

function mapPoint(part, maps) {
  const col = maps.col ? maps.col.point(part.col) : part.col;
  if (col === null) return null;
  if (part.row === null) return { ...part, col };
  const row = maps.row ? maps.row.point(part.row) : part.row;
  if (row === null) return null;
  return { ...part, col, row };
}

function mapRange(a, b, maps) {
  let cols = [Math.min(a.col, b.col), Math.max(a.col, b.col)];
  if (maps.col) {
    cols = maps.col.range(cols[0], cols[1]);
    if (!cols) return null;
  }
  const hasRows = a.row !== null && b.row !== null;
  let rows = hasRows ? [Math.min(a.row, b.row), Math.max(a.row, b.row)] : null;
  if (rows && maps.row) {
    rows = maps.row.range(rows[0], rows[1]);
    if (!rows) return null;
  }
  return [
    { ...a, col: cols[0], row: rows ? rows[0] : null },
    { ...b, col: cols[1], row: rows ? rows[1] : null },
  ];
}

/**
 * @param {string} formula   text starting with "="
 * @param {{row?: object, col?: object}} maps axis maps (see above); a missing axis is unchanged
 * @returns {string} the formula with every cell/range/column reference remapped
 */
export function rewriteFormula(formula, maps) {
  // =SUM< and =SUM^ describe a position, not cells; they need no rewriting.
  if (typeof formula !== "string" || !formula.startsWith("=") || /^=SUM[<^]/i.test(formula)) return formula;
  const src = formula;
  let out = "=";
  let i = 1;
  while (i < src.length) {
    const ch = src[i];
    const num = /^(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?/.exec(src.slice(i));
    if (/[0-9.]/.test(ch) && num) {
      out += num[0];
      i += num[0].length;
      continue;
    }
    if (/[A-Za-z$]/.test(ch)) {
      let ident = "";
      while (i < src.length && /[A-Za-z0-9$]/.test(src[i])) ident += src[i++];
      if (src[i] === ":") {
        let second = "";
        let j = i + 1;
        while (j < src.length && /[A-Za-z0-9$]/.test(src[j])) second += src[j++];
        const a = parsePart(ident);
        const b = parsePart(second);
        if (a && b) {
          const mapped = mapRange(a, b, maps);
          out += mapped ? `${writePart(mapped[0])}:${writePart(mapped[1])}` : "#REF!";
          i = j;
          continue;
        }
        out += ident;
        continue;
      }
      if (src[i] === "(") {
        out += ident; // function name
        continue;
      }
      const part = parsePart(ident);
      if (part) {
        const mapped = mapPoint(part, maps);
        out += mapped ? writePart(mapped) : "#REF!";
      } else {
        out += ident;
      }
      continue;
    }
    out += ch;
    i++;
  }
  return out;
}

/**
 * Rewrites every formula in `rows` in place.
 * @param {string[][]} rows
 * @param {(ri:number)=>object|object} mapsFor axis maps, or a function giving them per row index
 */
export function rewriteSheetFormulas(rows, mapsFor) {
  rows.forEach((row, ri) => {
    const maps = typeof mapsFor === "function" ? mapsFor(ri) : mapsFor;
    row.forEach((cell, ci) => {
      if (typeof cell === "string" && cell.startsWith("=")) row[ci] = rewriteFormula(cell, maps);
    });
  });
}

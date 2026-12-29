// Pure helpers for the spreadsheet selection model.
//
// A selection is a rectangle { kind, r1, c1, r2, c2 } with r1 <= r2, c1 <= c2.
// Row -1 is the header row. `kind` says how it was made, because that decides
// how a style is stored:
//   "cells" - a cell or a block of cells   -> one entry per cell ("r,c")
//   "cols"  - whole columns (column letters) -> one entry per column
//   "rows"  - whole rows (row numbers)       -> one entry per row

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

/** Block of cells between two [row, col] corners (any order). */
export function cellRange(a, b) {
  return {
    kind: "cells",
    r1: Math.min(a[0], b[0]), c1: Math.min(a[1], b[1]),
    r2: Math.max(a[0], b[0]), c2: Math.max(a[1], b[1]),
  };
}

/** Whole columns c1..c2 (header row included). */
export function colRange(c1, c2, numRows) {
  return { kind: "cols", r1: -1, r2: numRows - 1, c1: Math.min(c1, c2), c2: Math.max(c1, c2) };
}

/** Whole rows r1..r2 (body rows only). */
export function rowRange(r1, r2, numCols) {
  return { kind: "rows", r1: Math.min(r1, r2), r2: Math.max(r1, r2), c1: 0, c2: numCols - 1 };
}

export function inRange(range, r, c) {
  return !!range && r >= range.r1 && r <= range.r2 && c >= range.c1 && c <= range.c2;
}

/** True when the range holds more than one cell. */
export function isMulti(range) {
  return !!range && (range.r1 !== range.r2 || range.c1 !== range.c2);
}

/** Keep a range inside the sheet (e.g. after rows or columns were deleted). */
export function clampRange(range, numRows, numCols) {
  if (!range) return range;
  return {
    ...range,
    r1: clamp(range.r1, -1, numRows - 1), r2: clamp(range.r2, -1, numRows - 1),
    c1: clamp(range.c1, 0, numCols - 1),  c2: clamp(range.c2, 0, numCols - 1),
  };
}

/**
 * What a style is written to: whole columns, whole rows, or single cells.
 * Selecting whole columns/rows keeps the file small and makes new rows and
 * columns inherit the style, exactly like the old Column and Row scopes.
 */
export function rangeTargets(range) {
  const out = { kind: range.kind, cols: [], rows: [], cells: [] };
  if (range.kind === "cols") {
    for (let c = range.c1; c <= range.c2; c++) out.cols.push(c);
  } else if (range.kind === "rows") {
    for (let r = range.r1; r <= range.r2; r++) out.rows.push(r);
  } else {
    for (let r = range.r1; r <= range.r2; r++)
      for (let c = range.c1; c <= range.c2; c++) out.cells.push(`${r},${c}`);
  }
  return out;
}

/** Column indexes the range touches. */
export function rangeCols(range) {
  const cols = [];
  for (let c = range.c1; c <= range.c2; c++) cols.push(c);
  return cols;
}

/** Body rows (>= 0) the range touches. */
export function rangeBodyRows(range) {
  const rows = [];
  for (let r = Math.max(range.r1, 0); r <= range.r2; r++) rows.push(r);
  return rows;
}

/** "B2", "B2:C4", "Column B", "Columns B–D", "Row 3", "Rows 2–4", "All". */
export function rangeLabel(range, colLetter, numCols) {
  if (!range) return "";
  const { kind, r1, c1, r2, c2 } = range;
  if (kind === "cols") {
    if (c1 === 0 && c2 === numCols - 1 && numCols > 1) return "All";
    return c1 === c2 ? `Column ${colLetter(c1)}` : `Columns ${colLetter(c1)}–${colLetter(c2)}`;
  }
  if (kind === "rows") return r1 === r2 ? `Row ${r1 + 1}` : `Rows ${r1 + 1}–${r2 + 1}`;
  const name = (r, c) => `${colLetter(c)}${r === -1 ? "H" : r + 1}`;
  return r1 === r2 && c1 === c2 ? name(r1, c1) : `${name(r1, c1)}:${name(r2, c2)}`;
}

/** Tab-separated text for the cells of a range, quoted where needed (as Excel does). */
export function rangeToTsv(range, getRaw) {
  const quote = (v) => (/[\t\n\r"]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v);
  const lines = [];
  for (let r = Math.max(range.r1, 0); r <= range.r2; r++) {
    const cells = [];
    for (let c = range.c1; c <= range.c2; c++) cells.push(quote(String(getRaw(r, c) ?? "")));
    lines.push(cells.join("\t"));
  }
  return lines.join("\n");
}

/**
 * Move a corner of the selection by (dr, dc), staying inside the sheet.
 * Whole-column selections only move sideways, whole-row selections only up
 * and down. Rows go down to -1 (the header) for cell selections.
 */
export function moveCorner(range, corner, kind, dr, dc, numRows, numCols) {
  const [r, c] = corner;
  if (kind === "cols") return [r, clamp(c + dc, 0, numCols - 1)];
  if (kind === "rows") return [clamp(r + dr, 0, numRows - 1), c];
  return [clamp(r + dr, -1, numRows - 1), clamp(c + dc, 0, numCols - 1)];
}

/**
 * Write one style (or remove it, `value === undefined`) for a selection.
 *
 * `layers` holds the three maps a style can live in - { cells, cols, rows },
 * each { map, key } (a mutable copy of the plain object and its key function;
 * the maps may be the same object when their keys cannot clash). A cell takes
 * its style from its own entry, else from its column, else from its row.
 *
 * Writing to whole columns or rows replaces what the cells inside them had of
 * their own, as Excel does, so a leftover cell entry can no longer hide the new
 * value (or survive a reset). With `cascade`, the other axis is dealt with too:
 * a reset that would let a column's (or row's) style show through is written
 * out as entries for the cells that keep it, and a row written over a column
 * that has its own style gets entries for the crossing cells.
 */
export function writeLayeredStyle(layers, targets, value, { numRows, numCols, cascade = false }) {
  const { cells, cols, rows } = layers;
  const get = (l, k) => l.map[l.key(k)];
  const put = (l, k, v) => { if (v === undefined) delete l.map[l.key(k)]; else l.map[l.key(k)] = v; };
  const cellKey = (r, c) => `${r},${c}`;
  const colSet = new Set(targets.cols);
  const rowSet = new Set(targets.rows);
  const cellSet = new Set(targets.cells);
  const hit = (r, c) => targets.kind === "cols" ? colSet.has(c)
    : targets.kind === "rows" ? rowSet.has(r) : cellSet.has(cellKey(r, c));

  const colVals = Array.from({ length: numCols }, (_, c) => get(cols, c));
  const rowVals = Array.from({ length: numRows }, (_, r) => get(rows, r));

  if (cascade && value === undefined) {
    for (let c = 0; c < numCols; c++) {
      if (colVals[c] === undefined) continue;
      let touched = false;
      for (let r = 0; r < numRows && !touched; r++) touched = hit(r, c);
      if (!touched) continue;
      for (let r = 0; r < numRows; r++) {
        if (!hit(r, c) && get(cells, cellKey(r, c)) === undefined) put(cells, cellKey(r, c), colVals[c]);
      }
      put(cols, c, undefined);
    }
    for (let r = 0; r < numRows; r++) {
      if (rowVals[r] === undefined) continue;
      let touched = false;
      for (let c = 0; c < numCols && !touched; c++) touched = hit(r, c);
      if (!touched) continue;
      for (let c = 0; c < numCols; c++) {
        // A column with its own style wins over the row here, so it needs nothing.
        if (!hit(r, c) && colVals[c] === undefined && get(cells, cellKey(r, c)) === undefined) put(cells, cellKey(r, c), rowVals[r]);
      }
      put(rows, r, undefined);
    }
  }

  if (targets.kind === "cols") {
    for (const c of targets.cols) {
      put(cols, c, value);
      for (let r = -1; r < numRows; r++) put(cells, cellKey(r, c), undefined);
    }
  } else if (targets.kind === "rows") {
    for (const r of targets.rows) {
      put(rows, r, value);
      for (let c = 0; c < numCols; c++) {
        put(cells, cellKey(r, c), undefined);
        if (cascade && value !== undefined && colVals[c] !== undefined && colVals[c] !== value) put(cells, cellKey(r, c), value);
      }
    }
  } else {
    for (const k of targets.cells) put(cells, k, value);
  }
}

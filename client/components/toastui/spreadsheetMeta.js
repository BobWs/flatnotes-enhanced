/**
 * spreadsheetMeta.js
 *
 * Index remapping for the per-row / per-column styling a spreadsheet block
 * keeps next to its data. When rows or columns are inserted, deleted, moved or
 * sorted, every style keyed by an index has to follow the data it belongs to.
 *
 * Key formats found in a spreadsheet block:
 *   "n"       plain index (tintRows, boldCols, colWidths, ...)
 *   "r,c"     a single cell (tintCells, boldCells, ...); r is -1 for the header
 *   "row:n"   row scope inside textColors
 *   "col:n"   column scope inside textColors
 */

/**
 * Return a copy of `obj` with the indices on one axis passed through
 * `mapIndex`. A mapping that returns null drops the entry (deleted row/col).
 *
 * @param {object}   obj
 * @param {"row"|"col"} axis      axis being remapped
 * @param {(i:number)=>number|null} mapIndex
 * @param {"row"|"col"|null} plainAxis  which axis the plain "n" keys of this
 *        dictionary belong to (null when it only holds "r,c" / "row:n" keys)
 */
export function remapAxis(obj, axis, mapIndex, plainAxis = null) {
  const out = {};
  for (const [key, value] of Object.entries(obj ?? {})) {
    let next = key;
    let m;
    if (plainAxis === axis && /^\d+$/.test(key)) {
      const idx = mapIndex(Number(key));
      if (idx === null) continue;
      next = String(idx);
    } else if ((m = /^(-?\d+),(\d+)$/.exec(key))) {
      const r = Number(m[1]);
      const c = Number(m[2]);
      if (axis === "row") {
        const idx = mapIndex(r);
        if (idx === null) continue;
        next = `${idx},${c}`;
      } else {
        const idx = mapIndex(c);
        if (idx === null) continue;
        next = `${r},${idx}`;
      }
    } else if (axis === "row" && (m = /^row:(\d+)$/.exec(key))) {
      const idx = mapIndex(Number(m[1]));
      if (idx === null) continue;
      next = `row:${idx}`;
    } else if (axis === "col" && (m = /^col:(\d+)$/.exec(key))) {
      const idx = mapIndex(Number(m[1]));
      if (idx === null) continue;
      next = `col:${idx}`;
    }
    out[next] = value;
  }
  return out;
}

/** Index mapping for inserting a row/col at position `at`. */
export const insertAt = (at) => (i) => (i >= at ? i + 1 : i);

/** Index mapping for removing the row/col at position `at`. */
export const removeAt = (at) => (i) => (i === at ? null : i > at ? i - 1 : i);

/** Index mapping for swapping two rows/cols. */
export const swapIndices = (a, b) => (i) => (i === a ? b : i === b ? a : i);

/** Index mapping from an explicit old→new table (used by sorting). */
export const permute = (oldToNew) => (i) => oldToNew[i] ?? i;

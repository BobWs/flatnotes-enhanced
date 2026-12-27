/**
 * markdownSpreadsheet.js
 *
 * Parser / serializer for the ```spreadsheet … ``` fenced block, plus helpers
 * to find and replace blocks inside a note.
 *
 * Block format in the note:
 *   ```spreadsheet
 *   { ...JSON... }
 *   ```
 *
 * JSON shape (every field except head/rows is optional):
 * {
 *   head:        string[],
 *   rows:        string[][],          // raw cell text, formulas stored as "=…"
 *   align:       ("left"|"center"|"right"|null)[],
 *   types:       string[],            // "text"|"number"|"checkbox"|"emoji"|"currency_*"|"date_*"
 *   decimals:    number[],            // per column, -1 = auto
 *   locale:      string,
 *   tintCells / tintCols / tintRows, textColors,
 *   boldCells / boldCols / boldRows, italicCells|Cols|Rows, strikeCells|Cols|Rows, wrapCells|Cols|Rows,
 *   colWidths, rowHeights, borderColor, borderWidth,
 *   headerBg, headerText, headerAlign, headerBorderColor, headerBorderWidth,
 *   checkboxColors,
 *   fontFamilyCells|Cols|Rows, fontSizeCells|Cols|Rows
 * }
 *
 * Everything read from a note is untrusted text: parseSpreadsheetJson coerces
 * and validates it, so the rest of the code can rely on the shape.
 */

import { colLetter } from "./spreadsheetFormula.js";

const COLUMN_TYPES = new Set([
  "text", "number", "checkbox", "emoji",
  "currency_usd", "currency_eur", "currency_gbp", "currency_jpy",
  "date_iso", "date_dmy", "date_mdy", "date_year", "date_textual",
]);
const ALIGNMENTS = new Set(["left", "center", "right"]);

const FLAG_MAPS = [
  "boldCells", "boldCols", "boldRows",
  "italicCells", "italicCols", "italicRows",
  "strikeCells", "strikeCols", "strikeRows",
  "wrapCells", "wrapCols", "wrapRows",
];
const COLOR_MAPS = ["tintCells", "tintCols", "tintRows", "textColors", "checkboxColors"];
const FONT_MAPS = ["fontFamilyCells", "fontFamilyCols", "fontFamilyRows"];
const SIZE_MAPS = ["fontSizeCells", "fontSizeCols", "fontSizeRows"];
const COLOR_FIELDS = ["borderColor", "headerBg", "headerText", "headerBorderColor"];

const KEY_PATTERN = /^(?:-?\d+(?:,\d+)?|row:\d+|col:\d+)$/;

// ─── Validation helpers ───────────────────────────────────────────────────────

const isObject = (v) => v !== null && typeof v === "object" && !Array.isArray(v);
const cellText = (v) => (v === null || v === undefined ? "" : String(v));

/** A CSS colour we are willing to put into a style attribute: hex or rgb()/rgba(). */
export function safeColor(v) {
  if (typeof v !== "string") return "";
  const s = v.trim();
  if (/^#[0-9a-f]{3,8}$/i.test(s)) return s;
  if (/^rgba?\(\s*[\d.]+%?\s*(?:[,\s]\s*[\d.]+%?\s*){2,3}(?:\/\s*[\d.]+%?\s*)?\)$/i.test(s)) return s;
  return "";
}

/**
 * "r g b" for an opaque #rgb, #rrggbb or rgb(r, g, b) colour, otherwise null
 * (translucent and malformed colours are left to be used as they are).
 */
export function colorToRgbTriplet(v) {
  const s = safeColor(v);
  let m = /^#([0-9a-f])([0-9a-f])([0-9a-f])$/i.exec(s);
  if (m) return m.slice(1).map((h) => parseInt(h + h, 16)).join(" ");
  m = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(s);
  if (m) return m.slice(1).map((h) => parseInt(h, 16)).join(" ");
  m = /^rgb\(\s*(\d{1,3})\s*[,\s]\s*(\d{1,3})\s*[,\s]\s*(\d{1,3})\s*\)$/i.exec(s);
  if (m && m.slice(1).every((n) => Number(n) <= 255)) return m.slice(1).map(Number).join(" ");
  return null;
}

/** A font-family value made of plain names only. */
export function safeFontFamily(v) {
  if (typeof v !== "string") return "";
  const s = v.trim();
  return /^[\p{L}\p{N}\s,\-]{1,100}$/u.test(s) ? s : "";
}

function cleanMap(obj, valueFn) {
  const out = {};
  if (!isObject(obj)) return out;
  for (const [key, value] of Object.entries(obj)) {
    if (!KEY_PATTERN.test(key)) continue;
    const cleaned = valueFn(value);
    if (cleaned) out[key] = cleaned;
  }
  return out;
}

const cleanSize = (v) => (typeof v === "number" && Number.isFinite(v) && v >= 4 && v <= 400 ? v : 0);
const cleanLength = (v) => (typeof v === "number" && Number.isFinite(v) && v >= 20 && v <= 2000 ? v : 0);

// ─── Default data ─────────────────────────────────────────────────────────────

export function defaultSpreadsheetData(cols = 3, rows = 3) {
  return normalizeSpreadsheet({
    head: Array.from({ length: cols }, (_, i) => colLetter(i)),
    rows: Array.from({ length: rows }, () => Array(cols).fill("")),
  });
}

// ─── Parse ────────────────────────────────────────────────────────────────────

/**
 * Parse the JSON body of a fenced spreadsheet block.
 * @param {string} jsonText
 * @returns {object|null} normalised data, or null when the text is not a JSON object.
 *          Callers must not replace an unreadable block with a default one.
 */
export function parseSpreadsheetJson(jsonText) {
  let raw;
  try {
    raw = JSON.parse(String(jsonText).trim());
  } catch {
    return null;
  }
  return isObject(raw) ? normalizeSpreadsheet(raw) : null;
}

/** Coerce an arbitrary object into the full, validated spreadsheet shape. */
export function normalizeSpreadsheet(raw) {
  const rawRows = Array.isArray(raw.rows)
    ? raw.rows.map((r) => (Array.isArray(r) ? r.map(cellText) : []))
    : [];
  const rawHead = Array.isArray(raw.head) ? raw.head.map(cellText) : [];
  const cols = Math.max(rawHead.length, ...rawRows.map((r) => r.length), 1);

  const head = Array.from({ length: cols }, (_, i) => rawHead[i] ?? `Col${i + 1}`);
  const rows = rawRows.map((r) => Array.from({ length: cols }, (_, i) => r[i] ?? ""));

  const perColumn = (arr, fn, fallback) =>
    Array.from({ length: cols }, (_, i) => (Array.isArray(arr) ? fn(arr[i]) : fallback));

  const data = {
    head,
    rows,
    align: perColumn(raw.align, (a) => (ALIGNMENTS.has(a) ? a : null), null),
    types: perColumn(raw.types, (t) => (COLUMN_TYPES.has(t) ? t : "text"), "text"),
    decimals: perColumn(raw.decimals, (d) => (Number.isInteger(d) && d >= -1 && d <= 6 ? d : -1), -1),
    locale: typeof raw.locale === "string" && /^[a-z]{2,3}(-[A-Za-z0-9]{2,8})*$/.test(raw.locale) ? raw.locale : "en-US",
    colWidths: cleanMap(raw.colWidths, cleanLength),
    rowHeights: cleanMap(raw.rowHeights, cleanLength),
    borderWidth: typeof raw.borderWidth === "number" && raw.borderWidth >= 0 && raw.borderWidth <= 10 ? raw.borderWidth : 1,
    headerAlign: ALIGNMENTS.has(raw.headerAlign) ? raw.headerAlign : "",
    headerBorderWidth:
      typeof raw.headerBorderWidth === "number" && raw.headerBorderWidth >= 0 && raw.headerBorderWidth <= 10
        ? raw.headerBorderWidth
        : 0,
  };
  for (const k of FLAG_MAPS) data[k] = cleanMap(raw[k], (v) => (v ? true : false));
  for (const k of COLOR_MAPS) data[k] = cleanMap(raw[k], safeColor);
  for (const k of FONT_MAPS) data[k] = cleanMap(raw[k], safeFontFamily);
  for (const k of SIZE_MAPS) data[k] = cleanMap(raw[k], cleanSize);
  for (const k of COLOR_FIELDS) data[k] = safeColor(raw[k]);
  return data;
}

// ─── Serialize ────────────────────────────────────────────────────────────────

const nonEmpty = (o) => isObject(o) && Object.keys(o).length > 0;

/**
 * Serialize to JSON. Only fields that differ from their defaults are written.
 * The layout is one row per line, so a note stays readable and diffs stay small.
 * @param {object} data
 * @returns {string}
 */
export function serializeSpreadsheetJson(data) {
  const out = {
    head: data.head,
    rows: data.rows,
    align: data.align,
    types: data.types,
  };

  if (Array.isArray(data.decimals) && data.decimals.some((d) => d !== -1)) out.decimals = data.decimals;
  if (data.locale && data.locale !== "en-US") out.locale = data.locale;

  for (const k of [
    "tintCells", "tintCols", "tintRows", "textColors", ...FLAG_MAPS,
    "colWidths", "rowHeights",
  ]) {
    if (nonEmpty(data[k])) out[k] = data[k];
  }
  if (data.borderColor) out.borderColor = data.borderColor;
  if (data.borderWidth && data.borderWidth !== 1) out.borderWidth = data.borderWidth;
  if (data.headerBg) out.headerBg = data.headerBg;
  if (data.headerText) out.headerText = data.headerText;
  if (data.headerAlign) out.headerAlign = data.headerAlign;
  if (data.headerBorderColor) out.headerBorderColor = data.headerBorderColor;
  if (data.headerBorderWidth) out.headerBorderWidth = data.headerBorderWidth;
  for (const k of ["checkboxColors", ...FONT_MAPS, ...SIZE_MAPS]) {
    if (nonEmpty(data[k])) out[k] = data[k];
  }

  return stringifyCompact(out);
}

function stringifyCompact(out) {
  const keys = Object.keys(out);
  const lines = keys.map((key, i) => {
    const comma = i < keys.length - 1 ? "," : "";
    if (key === "rows" && out.rows.length) {
      const body = out.rows.map((r, j) => `    ${JSON.stringify(r)}${j < out.rows.length - 1 ? "," : ""}`);
      return `  "rows": [\n${body.join("\n")}\n  ]${comma}`;
    }
    return `  ${JSON.stringify(key)}: ${JSON.stringify(out[key])}${comma}`;
  });
  return `{\n${lines.join("\n")}\n}`;
}

/** Wrap serialized data in the fenced block syntax. */
export function buildSpreadsheetBlock(data) {
  return "```spreadsheet\n" + serializeSpreadsheetJson(data) + "\n```";
}

// ─── Finding blocks inside a note ─────────────────────────────────────────────

const FENCE_OPEN = /^ {0,3}(`{3,}|~{3,})(.*)$/;
const FENCE_CLOSE = /^ {0,3}(`{3,}|~{3,})\s*$/;

/**
 * Find every top-level ```spreadsheet block in a note, in order. Fences of
 * other languages are tracked so a spreadsheet fence quoted inside another
 * code block is not counted.
 *
 * @param {string} markdown
 * @returns {{start:number, end:number, body:string}[]} line indexes of the
 *          opening and closing fence (0-based, split on "\n") and the JSON text
 */
export function findSpreadsheetBlocks(markdown) {
  const lines = markdown.split("\n");
  const blocks = [];
  let open = null;
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i].replace(/\r$/, "");
    if (!open) {
      const m = FENCE_OPEN.exec(line);
      if (m) {
        open = {
          start: i,
          char: m[1][0],
          len: m[1].length,
          isSheet: m[1] === "```" && m[2].trim().toLowerCase() === "spreadsheet",
          body: [],
        };
      }
      continue;
    }
    const close = FENCE_CLOSE.exec(line);
    if (close && close[1][0] === open.char && close[1].length >= open.len) {
      if (open.isSheet) blocks.push({ start: open.start, end: i, body: open.body.join("\n") });
      open = null;
    } else if (open.isSheet) {
      open.body.push(line);
    }
  }
  return blocks;
}

/**
 * Replace the spreadsheet block at `index` with `newBlock`.
 *
 * @param {string} markdown
 * @param {number} index         position among the note's spreadsheet blocks
 * @param {string} newBlock      replacement, fences included
 * @param {string} expectedBody  JSON text the block is expected to hold; the
 *                               replacement is refused when it differs
 * @returns {string|null} the new note, or null when the block is not there
 */
export function replaceSpreadsheetBlock(markdown, index, newBlock, expectedBody) {
  const block = findSpreadsheetBlocks(markdown)[index];
  if (!block || block.body.trim() !== String(expectedBody).trim()) return null;
  const eol = markdown.includes("\r\n") ? "\r\n" : "\n";
  const lines = markdown.split("\n");
  const replacement = newBlock.split("\n").map((l, i, all) => (eol === "\r\n" && i < all.length - 1 ? l + "\r" : l));
  // The closing fence line keeps whatever line ending it had.
  const tail = lines[block.end].endsWith("\r") && replacement.length ? replacement.length - 1 : -1;
  if (tail >= 0) replacement[tail] += "\r";
  return [...lines.slice(0, block.start), ...replacement, ...lines.slice(block.end + 1)].join("\n");
}

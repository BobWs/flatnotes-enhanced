/**
 * spreadsheetFormat.js
 *
 * Value formatting, type detection and text import helpers for spreadsheet
 * blocks. Pure functions, no DOM, no Vue.
 */

import { isErrorValue } from "./spreadsheetFormula.js";

export const CURRENCY_MAP = {
  currency_usd: "USD",
  currency_eur: "EUR",
  currency_gbp: "GBP",
  currency_jpy: "JPY",
};

// ─── Checkbox values ──────────────────────────────────────────────────────────

export function isCheckedValue(v) {
  return typeof v === "string" && /^(true|1|yes|on)$/i.test(v.trim());
}

// ─── Dates ────────────────────────────────────────────────────────────────────
// Dates are parsed from their text without relying on parseFloat or Date.parse,
// which would read "07-04-2026" as 7 or interpret it by locale.

const MONTHS = {
  jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, oct: 10, nov: 11, dec: 12,
  january: 1, february: 2, march: 3, april: 4, june: 6, july: 7, august: 8, september: 9,
  october: 10, november: 11, december: 12,
};
const MONTH_NAMES = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** @returns {{y:number, mo:number, d:number, time:string|null}|null} */
export function parseDateStr(s) {
  if (!s || typeof s !== "string") return null;
  s = s.trim();
  let m = s.match(/^(\d{4})-(\d{2})-(\d{2})(?:[ T](\d{2}:\d{2}(?::\d{2})?))?/);
  if (m) return { y: +m[1], mo: +m[2], d: +m[3], time: m[4] || null };
  m = s.match(/^(\d{2})-(\d{2})-(\d{4})$/);
  if (m) return { y: +m[3], mo: +m[2], d: +m[1], time: null };
  m = s.match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
  if (m) return { y: +m[3], mo: +m[1], d: +m[2], time: null };
  m = s.match(/^(\d{4})$/);
  if (m) return { y: +m[1], mo: 1, d: 1, time: null };
  m = s.match(/^(\d{1,2})\s+([A-Za-z]+)(?:\s+(\d{4}))?$/);
  if (m) {
    const mo = MONTHS[m[2].toLowerCase()];
    if (mo) return { y: m[3] ? +m[3] : new Date().getFullYear(), mo, d: +m[1], time: null };
  }
  return null;
}

export function fmtDateParts(p, colType) {
  const y = String(p.y).padStart(4, "0");
  const mm = String(p.mo).padStart(2, "0");
  const dd = String(p.d).padStart(2, "0");
  let date;
  if (colType === "date_dmy") date = `${dd}-${mm}-${y}`;
  else if (colType === "date_mdy") date = `${mm}/${dd}/${y}`;
  else if (colType === "date_year") date = y;
  else if (colType === "date_textual") date = `${dd} ${MONTH_NAMES[p.mo - 1]} ${y}`;
  else date = `${y}-${mm}-${dd}`;
  return p.time ? `${date} ${p.time}` : date;
}

// ─── Numbers ──────────────────────────────────────────────────────────────────

/** Format a formula result or numeric cell for display. Error strings pass through. */
export function fmtNum(value, colType, dec, loc) {
  if (isErrorValue(value)) return value;
  if (typeof value !== "number" || Number.isNaN(value)) return String(value ?? "");

  // Numeric date values (spreadsheet serial days or millisecond timestamps)
  if (colType && colType.startsWith("date_")) {
    const d = new Date(value > 1e10 ? value : (value - 25569) * 86400000);
    if (Number.isNaN(d.getTime())) return String(value);
    return fmtDateParts({ y: d.getFullYear(), mo: d.getMonth() + 1, d: d.getDate(), time: null }, colType);
  }

  const currency = CURRENCY_MAP[colType];
  const maxFrac = dec >= 0 ? dec : currency === "JPY" ? 0 : currency ? 2 : 6;
  const minFrac = dec >= 0 ? dec : currency === "JPY" ? 0 : currency ? 2 : 0;
  try {
    if (currency) {
      return new Intl.NumberFormat(loc, {
        style: "currency",
        currency,
        minimumFractionDigits: minFrac,
        maximumFractionDigits: maxFrac,
      }).format(value);
    }
    if (colType === "number" || dec >= 0) {
      return new Intl.NumberFormat(loc, { minimumFractionDigits: minFrac, maximumFractionDigits: maxFrac }).format(value);
    }
    if (!Number.isInteger(value)) return String(Math.round(value * 1e6) / 1e6);
    return String(value);
  } catch {
    return String(value);
  }
}

// ─── Column type detection (used by imports) ──────────────────────────────────

/** Guess the column type of imported text values. */
export function detectColType(values) {
  const nonEmpty = values.filter((v) => v.trim() !== "");
  if (!nonEmpty.length) return "text";

  // Checkbox: only boolean words. A column of 0/1 is numbers, not checkboxes.
  const BOOL = /^(true|false|yes|no|on|off)$/i;
  const BOOL_OR_BIT = /^(true|false|1|0|yes|no|on|off)$/i;
  if (nonEmpty.every((v) => BOOL_OR_BIT.test(v.trim())) && nonEmpty.some((v) => BOOL.test(v.trim()))) {
    return "checkbox";
  }

  const emoji = /[\u{1F000}-\u{1FFFF}\u{2600}-\u{27BF}\u{2B00}-\u{2BFF}\u2500-\u257F\u2580-\u259F]/u;
  if (nonEmpty.every((v) => emoji.test(v.trim()))) return "emoji";

  const ISO = /^\d{4}-\d{2}-\d{2}([ T]\d{2}:\d{2}(:\d{2})?)?$/;
  const DMY = /^\d{2}-\d{2}-\d{4}$/;
  const MDY = /^\d{2}\/\d{2}\/\d{4}$/;
  const TXT = /^\d{1,2}\s+[A-Za-z]{3,9}(\s+\d{4})?$/;
  if (nonEmpty.every((v) => ISO.test(v.trim()))) return "date_iso";
  if (nonEmpty.every((v) => DMY.test(v.trim()))) return "date_dmy";
  if (nonEmpty.every((v) => MDY.test(v.trim()))) return "date_mdy";
  if (nonEmpty.every((v) => /^(19|20)\d{2}$/.test(v.trim()))) return "date_year";
  if (nonEmpty.every((v) => TXT.test(v.trim()))) return "date_textual";

  const numeric = /^-?[\d\s,.']+%?$/;
  if (!nonEmpty.every((v) => numeric.test(v.replace(/[$€£¥,\s]/g, "")))) return "text";
  if (nonEmpty.some((v) => /EUR/i.test(v) || v.includes("€"))) return "currency_eur";
  if (nonEmpty.some((v) => /GBP/i.test(v) || v.includes("£"))) return "currency_gbp";
  if (nonEmpty.some((v) => /JPY/i.test(v) || v.includes("¥"))) return "currency_jpy";
  if (nonEmpty.some((v) => /USD/i.test(v) || v.includes("$"))) return "currency_usd";
  return "number";
}

// ─── Delimited text (CSV / TSV) ───────────────────────────────────────────────

/**
 * Parse delimited text into rows of cells. Handles quoted fields, doubled
 * quotes, delimiters and line breaks inside quotes, and CRLF/CR/LF endings.
 * @returns {string[][]}
 */
export function parseDelimited(text, delimiter) {
  const rows = [];
  let row = [];
  let cell = "";
  let quoted = false;
  const src = text.replace(/^\uFEFF/, "");
  for (let i = 0; i < src.length; i++) {
    const ch = src[i];
    if (quoted) {
      if (ch === '"' && src[i + 1] === '"') { cell += '"'; i++; }
      else if (ch === '"') quoted = false;
      else cell += ch;
    } else if (ch === '"' && cell === "") {
      quoted = true;
    } else if (ch === delimiter) {
      row.push(cell);
      cell = "";
    } else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && src[i + 1] === "\n") i++;
      row.push(cell);
      rows.push(row);
      row = [];
      cell = "";
    } else {
      cell += ch;
    }
  }
  if (cell !== "" || row.length) {
    row.push(cell);
    rows.push(row);
  }
  return rows;
}

/** Pick the most frequent of tab, semicolon, comma in the first line. */
export function detectDelimiter(text) {
  const first = text.replace(/^\uFEFF/, "").split(/\r\n|\r|\n/, 1)[0] ?? "";
  let best = ",";
  let bestCount = 0;
  for (const d of ["\t", ";", ","]) {
    const count = first.split(d).length - 1;
    if (count > bestCount) { best = d; bestCount = count; }
  }
  return best;
}

function rectangular(rows) {
  const cols = rows.reduce((m, r) => Math.max(m, r.length), 0);
  return rows.map((r) => {
    const out = r.map((c) => c.trim());
    while (out.length < cols) out.push("");
    return out;
  });
}

/**
 * Parse a CSV/TSV file: first row is the header. Blank lines are dropped.
 * @returns {{head:string[], rows:string[][]}|null}
 */
export function parseCSV(text) {
  const rows = parseDelimited(text, detectDelimiter(text)).filter((r) => r.some((c) => c.trim() !== ""));
  if (!rows.length) return null;
  const [head, ...body] = rectangular(rows);
  return { head: head.map((h, i) => h || `Col${i + 1}`), rows: body };
}

// ─── Markdown table import ────────────────────────────────────────────────────

/** Split a markdown table row on unescaped pipes. */
function splitMarkdownRow(line) {
  let s = line.trim();
  if (s.startsWith("|")) s = s.slice(1);
  if (s.endsWith("|") && !s.endsWith("\\|")) s = s.slice(0, -1);
  const cells = [];
  let cur = "";
  for (let i = 0; i < s.length; i++) {
    if (s[i] === "\\" && s[i + 1] === "|") { cur += "|"; i++; }
    else if (s[i] === "|") { cells.push(cur.trim()); cur = ""; }
    else cur += s[i];
  }
  cells.push(cur.trim());
  return cells;
}

/**
 * Parse a GitHub-style markdown table.
 * @returns {{head:string[], rows:string[][], align:(string|null)[]}|null}
 */
export function parseMarkdownTableImport(text) {
  const lines = text.split(/\r\n|\r|\n/).map((l) => l.trim()).filter((l) => l.startsWith("|") || /^[\s:-]+\|/.test(l));
  if (lines.length < 2) return null;
  const sepIdx = lines.findIndex((l, i) => i > 0 && /^[\s|:-]+$/.test(l));
  if (sepIdx === -1) return null;
  const head = splitMarkdownRow(lines[0]);
  const align = splitMarkdownRow(lines[sepIdx]).map((c) => {
    if (c.startsWith(":") && c.endsWith(":")) return "center";
    if (c.endsWith(":")) return "right";
    if (c.startsWith(":")) return "left";
    return null;
  });
  const rows = lines.slice(sepIdx + 1).map(splitMarkdownRow);
  const cols = Math.max(head.length, ...rows.map((r) => r.length));
  const pad = (r) => {
    const out = [...r];
    while (out.length < cols) out.push("");
    return out;
  };
  return {
    head: pad(head).map((h, i) => h || `Col${i + 1}`),
    rows: rows.map(pad),
    align: pad(align.map((a) => a ?? "")).map((a) => a || null),
  };
}

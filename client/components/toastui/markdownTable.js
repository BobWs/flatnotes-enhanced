/**
 * markdownTable.js
 *
 * Pure helpers for finding, parsing, serializing and replacing GFM pipe tables
 * inside a note's markdown. Tables inside code fences and the frontmatter are
 * ignored, so the n-th table found here is the n-th table the viewer renders
 * (the viewer double-checks the counts and hides the editor when they differ).
 */

const FENCE_RE = /^ {0,3}(`{3,}|~{3,})(.*)$/;
const PREFIX_RE = /^[ \t]*(?:>[ \t]?)*[ \t]*/;
const DELIM_CELL_RE = /^\s*:?-+:?\s*$/;

/** Splits one table line (prefix already removed) into trimmed, unescaped cells. */
export function splitRow(line) {
  let s = line.trim();
  if (s.startsWith("|")) s = s.slice(1);
  if (s.endsWith("|")) {
    let backslashes = 0;
    for (let i = s.length - 2; i >= 0 && s[i] === "\\"; i--) backslashes++;
    if (backslashes % 2 === 0) s = s.slice(0, -1);
  }
  const cells = [];
  let cur = "";
  for (let i = 0; i < s.length; i++) {
    const ch = s[i];
    if (ch === "\\" && s[i + 1] === "|") {
      cur += "|";
      i++;
    } else if (ch === "|") {
      cells.push(cur.trim());
      cur = "";
    } else {
      cur += ch;
    }
  }
  cells.push(cur.trim());
  return cells;
}

function isDelimiterRow(line) {
  if (!line.includes("|")) return false;
  const cells = splitRow(line);
  return cells.length > 0 && cells.every((c) => DELIM_CELL_RE.test(c));
}

function stripPrefix(line) {
  const prefix = PREFIX_RE.exec(line)[0];
  return { prefix, body: line.slice(prefix.length) };
}

function frontmatterEnd(lines) {
  if (lines.length === 0 || lines[0].replace(/\r$/, "").trim() !== "---") return 0;
  for (let i = 1; i < lines.length; i++) {
    const t = lines[i].replace(/\r$/, "").trim();
    if (t === "---" || t === "...") return i + 1;
  }
  return 0;
}

/**
 * @returns {{startLine:number,endLine:number,prefix:string,text:string}[]}
 *   endLine is exclusive; text is the table without line prefixes joined by \n
 */
export function findMarkdownTables(markdown) {
  const raw = markdown.split("\n");
  const lines = raw.map((l) => l.replace(/\r$/, ""));
  const tables = [];
  let fence = null;
  let i = frontmatterEnd(lines);
  while (i < lines.length) {
    const line = lines[i];
    const fm = FENCE_RE.exec(line);
    if (fm) {
      if (!fence) fence = { char: fm[1][0], len: fm[1].length };
      else if (fm[1][0] === fence.char && fm[1].length >= fence.len && fm[2].trim() === "") fence = null;
      i++;
      continue;
    }
    if (fence) {
      i++;
      continue;
    }
    const head = stripPrefix(line);
    if (head.body.includes("|") && i + 1 < lines.length) {
      const next = stripPrefix(lines[i + 1]);
      if (isDelimiterRow(next.body) && splitRow(next.body).length === splitRow(head.body).length) {
        let end = i + 2;
        while (end < lines.length) {
          const b = stripPrefix(lines[end]).body;
          if (b.trim() === "" || !b.includes("|") || FENCE_RE.test(lines[end])) break;
          end++;
        }
        tables.push({
          startLine: i,
          endLine: end,
          prefix: head.prefix,
          text: lines
            .slice(i, end)
            .map((l) => stripPrefix(l).body.trim())
            .join("\n"),
        });
        i = end;
        continue;
      }
    }
    i++;
  }
  return tables;
}

/** @returns {{head:string[], rows:string[][], align:(string|null)[]}} */
export function parseMarkdownTable(text) {
  const lines = text.split("\n");
  const head = splitRow(lines[0]);
  const cols = head.length;
  const align = splitRow(lines[1]).map((c) => {
    const left = c.startsWith(":");
    const right = c.endsWith(":");
    if (left && right) return "center";
    if (right) return "right";
    if (left) return "left";
    return null;
  });
  while (align.length < cols) align.push(null);
  const rows = lines.slice(2).map((l) => {
    const cells = splitRow(l).slice(0, cols);
    while (cells.length < cols) cells.push("");
    return cells;
  });
  return { head, rows, align: align.slice(0, cols) };
}

function cellText(value) {
  return String(value ?? "")
    .replace(/\r\n|\r|\n/g, "<br>")
    .replace(/\|/g, "\\|")
    .trim();
}

function pad(text, width, align) {
  const gap = width - text.length;
  if (gap <= 0) return text;
  if (align === "right") return " ".repeat(gap) + text;
  if (align === "center") {
    const left = Math.floor(gap / 2);
    return " ".repeat(left) + text + " ".repeat(gap - left);
  }
  return text + " ".repeat(gap);
}

/** @returns {string[]} table lines (no prefix, no trailing newline) */
export function serializeMarkdownTable({ head, rows, align }) {
  const cols = head.length;
  const h = head.map(cellText);
  const body = rows.map((r) => Array.from({ length: cols }, (_, c) => cellText(r[c])));
  const widths = h.map((t, c) => Math.max(3, t.length, ...body.map((r) => r[c].length)));
  const line = (cells) =>
    "| " + cells.map((t, c) => pad(t, widths[c], align[c] || null)).join(" | ") + " |";
  const delim = widths.map((w, c) => {
    const a = align[c] || null;
    if (a === "center") return ":" + "-".repeat(w - 2) + ":";
    if (a === "right") return "-".repeat(w - 1) + ":";
    if (a === "left") return ":" + "-".repeat(w - 1);
    return "-".repeat(w);
  });
  return [line(h), "| " + delim.join(" | ") + " |", ...body.map(line)];
}

/**
 * Replaces the index-th table. Returns null when the table at that index no
 * longer equals expectedText (the note changed), so a stale edit is never
 * written over different content.
 */
export function replaceMarkdownTable(markdown, index, data, expectedText) {
  const tables = findMarkdownTables(markdown);
  const t = tables[index];
  if (!t || t.text !== expectedText) return null;
  const raw = markdown.split("\n");
  const crlf = raw[t.startLine].endsWith("\r");
  const lastHadCr = raw[t.endLine - 1].endsWith("\r");
  const lines = serializeMarkdownTable(data);
  const fresh = lines.map((l, i) => {
    const last = i === lines.length - 1;
    return t.prefix + l + ((last ? lastHadCr : crlf) ? "\r" : "");
  });
  return [...raw.slice(0, t.startLine), ...fresh, ...raw.slice(t.endLine)].join("\n");
}

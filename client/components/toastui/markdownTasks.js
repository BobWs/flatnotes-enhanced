/**
 * markdownTasks.js
 *
 * Pure helpers for parsing, serializing and replacing the body of a dedicated
 * tasks note (a note whose frontmatter says `type: tasks`). Mirrors
 * markdownTable.js: nothing is written back unless the note still equals what
 * the editor opened (expectedText).
 *
 * Line grammar (everything else is kept verbatim as a "raw" item):
 *   ## Heading                              -> { type: "heading" }
 *   - [ ] text !high due:2027-01-15         -> { type: "task" }  (indent = subtask)
 *     more text on the next line            -> kept with the task (task.notes)
 * Status is the character inside the brackets, see STATUSES.
 */

import { findFrontmatter } from "../../frontmatter.js";

const FENCE_RE = /^ {0,3}(`{3,}|~{3,})(.*)$/;
const HEADING_RE = /^( {0,3})(#{1,6})[ \t]+(.*?)[ \t]*$/;
const TASK_RE = /^([ \t]*)([-*+]|\d{1,9}[.)])[ \t]+\[(.)\](?:[ \t]+(.*))?$/;
const TOGGLE_RE = /^([ \t]*(?:[-*+]|\d{1,9}[.)])[ \t]+\[)(.)(\].*)$/;
const PRIORITY_RE = /(^|\s)!(high|med|low)(?=\s|$)/i;
const DUE_RE = /(^|\s)due:(\d{4}-\d{2}-\d{2})(?=\s|$)/;
// Lines that start their own block (quote, table, rule) and so never continue a task.
const BLOCK_START_RE = /^[ \t]{0,3}(?:>|\||(?:-{3,}|\*{3,}|_{3,})[ \t]*$)/;
const TYPE_TASKS_RE = /^type:\s*["']?tasks["']?\s*$/i;

/** The statuses the editor offers. Markers match the custom task icons. */
export const STATUSES = [
  { v: " ", label: "Open" },
  { v: "/", label: "In progress" },
  { v: "x", label: "Done" },
  { v: "-", label: "Cancelled" },
  { v: ">", label: "Deferred" },
];

/** The text a new tasks note starts with. */
export const NEW_TASKS_NOTE = "---\ntype: tasks\n---\n## To do\n- [ ] First task\n";

let uid = 0;
const newId = () => "t" + ++uid;

/** True when the note's frontmatter declares `type: tasks`. */
export function isTasksNote(markdown) {
  const fm = findFrontmatter(markdown);
  return !!fm && fm.fence === "---" && fm.lines.some((l) => TYPE_TASKS_RE.test(l.trim()));
}

/**
 * Marks a note as a tasks note: adds `type: tasks` to its frontmatter, or puts a
 * new frontmatter block at the top. A `type:` line that says something else is
 * replaced. The note's own line endings are kept.
 */
export function makeTasksNote(markdown) {
  const nl = markdown.includes("\r\n") ? "\r\n" : "\n";
  const fm = findFrontmatter(markdown);
  if (!fm || fm.fence !== "---") return "---" + nl + "type: tasks" + nl + "---" + nl + markdown;
  const raw = markdown.split("\n");
  const cr = raw[fm.startLine].endsWith("\r") ? "\r" : "";
  const at = fm.lines.findIndex((l) => /^type:/i.test(l.trim()));
  if (at >= 0) raw[fm.startLine + 1 + at] = "type: tasks" + cr;
  else raw.splice(fm.startLine + 1, 0, "type: tasks" + cr);
  return raw.join("\n");
}

/**
 * Turns a tasks note back into a normal note: removes the `type: tasks` line, and
 * the frontmatter block with it when nothing else is left in it.
 */
export function unmakeTasksNote(markdown) {
  const fm = isTasksNote(markdown) ? findFrontmatter(markdown) : null;
  if (!fm) return markdown;
  const raw = markdown.split("\n");
  const at = fm.lines.findIndex((l) => TYPE_TASKS_RE.test(l.trim()));
  raw.splice(fm.startLine + 1 + at, 1);
  if (fm.lines.length === 1) raw.splice(fm.startLine, 2);
  return raw.join("\n");
}

/** True when some line looks like a task, so a normal note could become a tasks note. */
export const hasTaskLines = (markdown) => /^[ \t]*(?:[-*+]|\d{1,9}[.)])[ \t]+\[.\]/m.test(markdown);

/** @returns {{startLine:number,endLine:number,text:string}} body after the frontmatter */
export function findTasksBody(markdown) {
  const raw = markdown.split("\n");
  const fm = findFrontmatter(markdown);
  const startLine = fm ? fm.endLine : 0;
  const text = raw
    .slice(startLine)
    .map((l) => l.replace(/\r$/, ""))
    .join("\n");
  return { startLine, endLine: raw.length, text };
}

function indentWidth(s) {
  let w = 0;
  for (const ch of s) w += ch === "\t" ? 4 : 1;
  return w;
}

const sigOf = (it) =>
  JSON.stringify([it.type, it.text, it.level, it.status, it.depth, it.priority, it.due, it.bullet]);

function extractTokens(text) {
  let priority = null;
  let due = null;
  let rest = text;
  rest = rest.replace(PRIORITY_RE, (_, lead, p) => {
    priority = p.toLowerCase();
    return lead;
  });
  rest = rest.replace(DUE_RE, (_, lead, d) => {
    due = d;
    return lead;
  });
  return { text: rest.replace(/\s{2,}/g, " ").trim(), priority, due };
}

/**
 * @returns {{items: object[], indent: string}}
 *   item: { id, line, type: "heading"|"task"|"raw", ... }
 *   task: { text, status, depth, bullet, priority, due, notes }
 *   heading: { text, level }   raw: { text, fence? }
 */
export function parseTasks(text) {
  const lines = text.split("\n");
  const items = [];
  const stack = [];
  let fence = null;
  let indent = "  ";
  let indentSeen = false;
  let last = null; // the task that following text lines continue
  lines.forEach((line, i) => {
    const base = { id: newId(), line: i };
    const fm = FENCE_RE.exec(line);
    if (fm) {
      last = null;
      if (!fence) fence = { char: fm[1][0], len: fm[1].length };
      else if (fm[1][0] === fence.char && fm[1].length >= fence.len && fm[2].trim() === "") fence = null;
      items.push({ ...base, type: "raw", text: line, fence: true });
      return;
    }
    if (fence) {
      items.push({ ...base, type: "raw", text: line, fence: true });
      return;
    }
    const h = HEADING_RE.exec(line);
    if (h) {
      stack.length = 0;
      last = null;
      const head = { ...base, type: "heading", level: h[2].length, text: h[3], src: line };
      head.sig = sigOf(head);
      items.push(head);
      return;
    }
    const t = TASK_RE.exec(line);
    if (t) {
      const w = indentWidth(t[1]);
      while (stack.length && stack[stack.length - 1] >= w) stack.pop();
      const depth = stack.length;
      stack.push(w);
      if (!indentSeen && depth > 0) {
        indent = t[1];
        indentSeen = true;
      }
      const tok = extractTokens(t[4] ?? "");
      const task = { ...base, type: "task", depth, bullet: t[2], status: t[3], ...tok, notes: [] };
      task.src = line;
      task.sig = sigOf(task);
      items.push(task);
      last = task;
      return;
    }
    if (line.trim() === "") {
      last = null;
    } else {
      // Text on the lines right under a task continues that task (as Markdown renders it).
      if (last && !BLOCK_START_RE.test(line)) {
        last.notes.push(line);
        return;
      }
      stack.length = 0;
      last = null;
    }
    items.push({ ...base, type: "raw", text: line });
  });
  return { items, indent };
}

export const isDone = (item) => item.status === "x" || item.status === "X";
export const isCancelled = (item) => item.status === "-";

/** The status a click on the checkbox gives: done and cancelled go back to open, anything else is done. */
export const toggledStatus = (status) => (status === "x" || status === "X" || status === "-" ? " " : "x");

/** The next status in the editor's order (open, in progress, done, cancelled, deferred); anything else goes to open. */
export function cycledStatus(status) {
  const order = STATUSES.map((s) => s.v);
  const i = order.indexOf(status === "X" ? "x" : status);
  return order[(i + 1) % order.length];
}

/** @returns {string[]} lines (no trailing newline handling: raw blanks round-trip) */
export function serializeTasks({ items, indent = "  " }) {
  return items.flatMap((it) => {
    if (it.type === "raw") return [it.text];
    if (it.src !== undefined && it.sig === sigOf(it)) return [it.src, ...(it.notes ?? [])]; // untouched: keep verbatim
    if (it.type === "heading") return ["#".repeat(it.level || 2) + " " + String(it.text ?? "").trim()];
    const parts = [String(it.text ?? "").replace(/\r?\n/g, " ").trim()];
    if (it.priority) parts.push("!" + it.priority);
    if (it.due) parts.push("due:" + it.due);
    const body = parts.filter(Boolean).join(" ");
    return [
      indent.repeat(it.depth || 0) + (it.bullet || "-") + " [" + (it.status || " ") + "]" + (body ? " " + body : ""),
      ...(it.notes ?? []),
    ];
  });
}

/** Done / total over tasks. Cancelled tasks are left out of the total. */
export function taskStats(items) {
  const tasks = items.filter((i) => i.type === "task" && !isCancelled(i));
  return { total: tasks.length, done: tasks.filter(isDone).length };
}

/**
 * Replaces the note body. Returns null when the body no longer equals
 * expectedText (the note changed), so a stale edit never overwrites content.
 */
export function replaceTasksBody(markdown, data, expectedText) {
  const body = findTasksBody(markdown);
  if (body.text !== expectedText) return null;
  const raw = markdown.split("\n");
  const crlf = raw.length > body.startLine && raw[body.startLine].endsWith("\r");
  const fresh = serializeTasks(data).map((l, i, a) => (crlf && i < a.length - 1 ? l + "\r" : l));
  return [...raw.slice(0, body.startLine), ...fresh].join("\n");
}

function rewriteTaskStatus(markdown, lineNo, expectedLine, nextStatus) {
  const raw = markdown.split("\n");
  const cr = raw[lineNo]?.endsWith("\r") ? "\r" : "";
  const line = raw[lineNo]?.replace(/\r$/, "");
  if (line == null || line !== expectedLine) return null;
  const m = TOGGLE_RE.exec(line);
  if (!m) return null;
  raw[lineNo] = m[1] + nextStatus(m[2]) + m[3] + cr;
  return raw.join("\n");
}

/**
 * Toggles one task line (open or in progress -> done, done or cancelled -> open)
 * without touching anything else. lineNo is relative to the whole note;
 * expectedLine guards against a note that changed since it was read.
 */
export function toggleTaskLine(markdown, lineNo, expectedLine) {
  return rewriteTaskStatus(markdown, lineNo, expectedLine, toggledStatus);
}

/** Like toggleTaskLine, but moves the task to the next status (see cycledStatus). */
export function cycleTaskLine(markdown, lineNo, expectedLine) {
  return rewriteTaskStatus(markdown, lineNo, expectedLine, cycledStatus);
}

/**
 * Adds "- [ ] text" as the last line of the note. The text may carry "!high"
 * and "due:YYYY-MM-DD" like any task. Returns null for empty text.
 */
export function appendTask(markdown, text) {
  const clean = String(text).replace(/\s+/g, " ").trim();
  if (!clean) return null;
  const eol = markdown.includes("\r\n") ? "\r\n" : "\n";
  return markdown.replace(/(\r?\n)+$/, "") + eol + "- [ ] " + clean + eol;
}

// A heading indented two or more spaces sits inside the list item above it
// (Markdown draws it there), so it is not a group of its own.
const isGroupHeading = (item) => item.type === "heading" && !item.src.startsWith("  ");

/**
 * The groups of a parsed note: one per heading at the start of a line, with
 * every item up to the next such heading of the same or a higher level (so a
 * group includes its sub-groups).
 * ownEndLine is the body line of the next group heading of any level, where
 * the group's own tasks stop and a sub-group starts (null: end of the note).
 * @returns {{heading: object, items: object[], ownEndLine: number|null}[]}
 */
export function taskGroups(items) {
  const groups = [];
  items.forEach((item, i) => {
    if (!isGroupHeading(item)) return;
    let end = i + 1;
    while (end < items.length && !(isGroupHeading(items[end]) && items[end].level <= item.level)) end++;
    const own = items.findIndex((it, j) => j > i && isGroupHeading(it));
    groups.push({ heading: item, items: items.slice(i + 1, end), ownEndLine: own >= 0 ? items[own].line : null });
  });
  return groups;
}

/**
 * Adds "- [ ] text" at the end of the group's own tasks, above its first
 * sub-heading (below it the task would belong to the sub-group). The group is
 * the heading on body line groupLine (its `line` from parseTasks);
 * expectedHeading is that heading's source line. Returns null when the heading
 * no longer matches (the note changed) or the text is empty.
 */
export function appendTaskToGroup(markdown, text, groupLine, expectedHeading) {
  const clean = String(text).replace(/\s+/g, " ").trim();
  if (!clean) return null;
  const body = findTasksBody(markdown);
  const group = taskGroups(parseTasks(body.text).items).find((g) => g.heading.line === groupLine);
  if (!group || group.heading.src !== expectedHeading) return null;
  const raw = markdown.split("\n");
  const headingNo = body.startLine + groupLine;
  let last = group.ownEndLine === null ? raw.length - 1 : body.startLine + group.ownEndLine - 1;
  while (last > headingNo && raw[last].replace(/\r$/, "").trim() === "") last--;
  const cr = raw[headingNo].endsWith("\r") ? "\r" : "";
  raw.splice(last + 1, 0, "- [ ] " + clean + cr);
  return raw.join("\n");
}

const dayOf = (date) =>
  date.getFullYear() + "-" + String(date.getMonth() + 1).padStart(2, "0") + "-" + String(date.getDate()).padStart(2, "0");

/**
 * Whether a task passes a filter { status, priority, due }. An empty field
 * accepts everything. status is a status marker; priority is high, med, low or
 * none; due is overdue (open tasks only), today, week (today and the next six
 * days) or none. today is "YYYY-MM-DD".
 */
export function taskMatches(task, filter, today) {
  const { status = "", priority = "", due = "" } = filter;
  if (status && (task.status === "X" ? "x" : task.status) !== status) return false;
  if (priority && (task.priority || "none") !== priority) return false;
  if (!due) return true;
  if (due === "none") return !task.due;
  if (!task.due) return false;
  if (due === "overdue") return task.due < today && !isDone(task) && !isCancelled(task);
  if (due === "today") return task.due === today;
  const [y, m, d] = today.split("-").map(Number);
  return task.due >= today && task.due <= dayOf(new Date(y, m - 1, d + 6));
}

// Note text that would start a list, quote, table, heading, code block, rule or
// setext underline when it sits on a line of its own gets a backslash first.
const NOTE_BLOCK_RE = /^(?:[-*+](?:\s|$)|\d{1,9}[.)](?:\s|$)|[#>|]|`{3}|~{3}|=+\s*$|([-*_])\1{2,}\s*$)/;

/**
 * Adds one line of text under a task, below the task's own text lines and above
 * its subtasks, indented to the task's text so it stays part of that task.
 * bodyLine is the task's `line` from parseTasks and expectedSrc its source line;
 * null is returned when the task no longer matches (the note changed) or the
 * text is empty.
 */
export function addTaskNote(markdown, bodyLine, expectedSrc, text) {
  const clean = String(text).replace(/\s+/g, " ").trim();
  if (!clean) return null;
  const body = findTasksBody(markdown);
  const task = parseTasks(body.text).items.find((it) => it.type === "task" && it.line === bodyLine && it.src === expectedSrc);
  if (!task) return null;
  const m = /^([ \t]*)([-*+]|\d{1,9}[.)])[ \t]+/.exec(task.src);
  const indent = m[1] + " ".repeat(m[2].length + 1);
  const raw = markdown.split("\n");
  const at = body.startLine + task.line + 1 + task.notes.length;
  const cr = raw[body.startLine + task.line].endsWith("\r") ? "\r" : "";
  raw.splice(at, 0, indent + (NOTE_BLOCK_RE.test(clean) ? "\\" : "") + clean + cr);
  return raw.join("\n");
}

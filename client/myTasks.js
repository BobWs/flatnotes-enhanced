/**
 * myTasks.js
 *
 * Pure helpers for the My tasks page: turn the notes the server sends into
 * parsed tasks notes, apply the status/priority/due filter, and build the two
 * layouts (grouped by note, and one list ordered by due date).
 */
import {
  findTasksBody,
  isCancelled,
  isDone,
  isTasksNote,
  parseTasks,
  taskMatches,
  taskStats,
} from "./components/toastui/markdownTasks.js";

const PRIORITY_RANK = { high: 0, med: 1, low: 2 };

/**
 * Parses one tasks note. content is kept with bodyStart (the note line where the
 * tasks body begins), so a change to a task, whose `line` counts from the body,
 * can be written back to the whole note.
 * @param {{title: string, content: string, lastModified: number}} note
 * @returns {{title: string, lastModified: number, content: string, bodyStart: number, items: object[], stats: {done: number, total: number}}|null}
 *   null when the note is not a tasks note
 */
export function parseTasksNote(note) {
  const content = note.content || "";
  if (!isTasksNote(content)) return null;
  const body = findTasksBody(content);
  const items = parseTasks(body.text).items;
  return { title: note.title, lastModified: note.lastModified, content, bodyStart: body.startLine, items, stats: taskStats(items) };
}

/** Keeps the notes that really are tasks notes and parses them, ordered by title. */
export function loadTasksNotes(notes) {
  return notes.map(parseTasksNote).filter(Boolean).sort((a, b) => a.title.localeCompare(b.title));
}

/** Whether a task passes the filter (status, priority, due) and the Hide done switch. */
export function taskPasses(task, filter, today, hideDone) {
  if (hideDone && (isDone(task) || isCancelled(task))) return false;
  return taskMatches(task, filter, today);
}

/**
 * What to draw for one note: its tasks that pass, plus any task that has a
 * subtask that passes (so a subtask keeps its parent), and the headings of
 * groups that have something to show.
 * @returns {{kind: "heading"|"task", item: object}[]}
 */
export function visibleEntries(note, filter, today, hideDone) {
  const { items } = note;
  const shown = items.map(() => false);
  items.forEach((item, i) => {
    if (item.type !== "task" || !taskPasses(item, filter, today, hideDone)) return;
    shown[i] = true;
    // the parents of this task, found by walking up the depth levels
    let depth = item.depth;
    for (let j = i - 1; j >= 0 && depth > 0; j--) {
      if (items[j].type === "heading") break;
      if (items[j].type === "task" && items[j].depth < depth) {
        shown[j] = true;
        depth = items[j].depth;
      }
    }
  });
  const entries = [];
  items.forEach((item, i) => {
    if (item.type === "task" && shown[i]) entries.push({ kind: "task", item });
    if (item.type !== "heading") return;
    let end = i + 1;
    while (end < items.length && !(items[end].type === "heading" && items[end].level <= item.level)) end++;
    if (shown.slice(i + 1, end).some(Boolean)) entries.push({ kind: "heading", item });
  });
  return entries.sort((a, b) => a.item.line - b.item.line);
}

/**
 * Every task that passes, in one list: by due date (no date last), then
 * priority (high first), then note and position.
 * @returns {{title: string, group: string, task: object}[]}
 */
export function dueList(notes, filter, today, hideDone) {
  const rows = [];
  notes.forEach((note) => {
    let group = "";
    note.items.forEach((item) => {
      if (item.type === "heading") group = item.text;
      if (item.type === "task" && taskPasses(item, filter, today, hideDone)) rows.push({ title: note.title, group, task: item });
    });
  });
  return rows.sort(
    (a, b) =>
      (a.task.due ? 0 : 1) - (b.task.due ? 0 : 1) ||
      (a.task.due || "").localeCompare(b.task.due || "") ||
      (PRIORITY_RANK[a.task.priority] ?? 3) - (PRIORITY_RANK[b.task.priority] ?? 3) ||
      a.title.localeCompare(b.title) ||
      a.task.line - b.task.line,
  );
}

/** Open (not done, not cancelled) tasks past their due date, and all open tasks, over all notes. */
export function openCounts(notes, today) {
  let open = 0;
  let overdue = 0;
  notes.forEach((note) =>
    note.items.forEach((item) => {
      if (item.type !== "task" || isDone(item) || isCancelled(item)) return;
      open++;
      if (item.due && item.due < today) overdue++;
    }),
  );
  return { open, overdue };
}

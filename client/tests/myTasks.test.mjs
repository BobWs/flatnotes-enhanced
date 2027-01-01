import assert from "node:assert/strict";
import { test } from "node:test";

import { toggleTaskLine } from "../components/toastui/markdownTasks.js";
import { dueList, loadTasksNotes, openCounts, parseTasksNote, taskPasses, visibleEntries } from "../myTasks.js";

const TODAY = "2027-01-10";
const PLAN = `---
type: tasks
---
## Home
- [ ] late !low due:2027-01-05
- [x] finished due:2027-01-01
- [ ] parent
  - [ ] child !high
## Work
- [ ] later !high due:2027-02-01
- [-] dropped
- [ ] soon !med due:2027-01-12
`;
const OTHER = "---\ntype: tasks\n---\n- [ ] no group due:2027-01-12 !high\n";
const notes = [
  { title: "plan", content: PLAN, lastModified: 1 },
  { title: "a/other", content: OTHER, lastModified: 2 },
  { title: "plain", content: "# Plain\n- [ ] not a tasks note\n", lastModified: 3 },
  { title: "fake", content: "text\n---\ntype: tasks\n---\n", lastModified: 4 },
];
const loaded = loadTasksNotes(notes);
const none = { status: "", priority: "", due: "" };
const texts = (entries) => entries.map((e) => (e.kind === "heading" ? "#" : "") + e.item.text);

test("only real tasks notes are kept, sorted by title, with progress", () => {
  assert.deepEqual(loaded.map((n) => n.title), ["a/other", "plan"]);
  assert.deepEqual(loaded[1].stats, { done: 1, total: 6 }); // the cancelled task is not counted
});

test("Hide done and the filter decide which tasks pass", () => {
  const done = loaded[1].items.find((i) => i.text === "finished");
  assert.ok(taskPasses(done, none, TODAY, false));
  assert.ok(!taskPasses(done, none, TODAY, true));
  const dropped = loaded[1].items.find((i) => i.text === "dropped");
  assert.ok(!taskPasses(dropped, none, TODAY, true));
  assert.ok(!taskPasses(done, { due: "overdue" }, TODAY, false));
});

test("a note shows its passing tasks, their parents and the headings of groups with something to show", () => {
  const plan = loaded[1];
  assert.deepEqual(texts(visibleEntries(plan, none, TODAY, false)), [
    "#Home", "late", "finished", "parent", "child", "#Work", "later", "dropped", "soon",
  ]);
  assert.deepEqual(texts(visibleEntries(plan, none, TODAY, true)), [
    "#Home", "late", "parent", "child", "#Work", "later", "soon",
  ]);
  // a subtask that passes keeps its parent; a group without a match disappears
  assert.deepEqual(texts(visibleEntries(plan, { priority: "high" }, TODAY, false)), [
    "#Home", "parent", "child", "#Work", "later",
  ]);
  assert.deepEqual(texts(visibleEntries(plan, { due: "overdue" }, TODAY, false)), ["#Home", "late"]);
  assert.deepEqual(texts(visibleEntries(loaded[0], none, TODAY, false)), ["no group"]);
});

test("the due list orders by date, then priority, with undated tasks last", () => {
  const rows = dueList(loaded, none, TODAY, true);
  assert.deepEqual(rows.map((r) => r.task.text), ["late", "no group", "soon", "later", "child", "parent"]);
  assert.deepEqual(rows.map((r) => r.title), ["plan", "a/other", "plan", "plan", "plan", "plan"]);
  assert.equal(rows[0].group, "Home");
  assert.equal(rows[1].group, "");
  assert.deepEqual(dueList(loaded, { due: "week" }, TODAY, true).map((r) => r.task.text), ["no group", "soon"]);
});

test("open and overdue counts leave out done and cancelled tasks", () => {
  assert.deepEqual(openCounts(loaded, TODAY), { open: 6, overdue: 1 });
});

test("a task line from a loaded note can be written back to the whole note", () => {
  const plan = loaded[1];
  const task = plan.items.find((i) => i.text === "soon");
  const changed = toggleTaskLine(plan.content, plan.bodyStart + task.line, task.src);
  assert.equal(changed, PLAN.replace("- [ ] soon", "- [x] soon"));
  assert.equal(parseTasksNote({ title: "plan", content: changed, lastModified: 9 }).stats.done, 2);
  assert.equal(parseTasksNote({ title: "plain", content: "text" }), null);
});

import test from "node:test";
import assert from "node:assert/strict";
import {
  isTasksNote, findTasksBody, parseTasks, serializeTasks, replaceTasksBody, taskStats,
  toggleTaskLine, toggledStatus, isDone, cycledStatus, cycleTaskLine, appendTask, taskGroups, appendTaskToGroup, taskMatches, addTaskNote, STATUSES, makeTasksNote, unmakeTasksNote, hasTaskLines, NEW_TASKS_NOTE,
} from "../components/toastui/markdownTasks.js";

const NOTE = [
  "---",
  "type: tasks",
  "---",
  "# Work",
  "- [ ] Write report !high due:2027-01-15 #work",
  "  - [x] Collect figures",
  "  Some note about the report",
  "  that spans lines",
  "- [>] Review contract due:2026-01-08",
  "",
  "## Personal",
  "* [/] Book flights",
  "1. [x] Ordered done",
  "2) [-] Ordered cancelled",
  "",
  "```",
  "- [ ] not a task in a fence",
  "```",
  "Plain paragraph",
].join("\n");

const roundTrip = (md) => {
  const body = findTasksBody(md);
  return replaceTasksBody(md, parseTasks(body.text), body.text);
};

test("detects tasks notes, also with tags or #pin above the frontmatter", () => {
  assert.ok(isTasksNote(NOTE));
  assert.ok(isTasksNote("#pin\n\n---\ntype: tasks\n---\n- [ ] a"));
  assert.ok(isTasksNote('---\ntitle: x\ntype: "tasks"\n---\n- [ ] a'));
  assert.ok(isTasksNote(NOTE.replace(/\n/g, "\r\n")));
  assert.ok(!isTasksNote("# Work\n- [ ] a"));
  assert.ok(!isTasksNote("---\ntype: notes\n---\n- [ ] a"));
  assert.ok(!isTasksNote("---\ntype: tasks\n- [ ] never closed"));
  assert.ok(!isTasksNote("Some text first\n---\ntype: tasks\n---\n- [ ] a"));
  assert.ok(!isTasksNote(""));
});

test("the body starts after the frontmatter, whatever stands above it", () => {
  assert.equal(findTasksBody(NOTE).startLine, 3);
  const tagged = "#pin\n\n---\ntype: tasks\n---\n- [ ] a";
  assert.equal(findTasksBody(tagged).startLine, 5);
  assert.equal(findTasksBody(tagged).text, "- [ ] a");
  assert.equal(findTasksBody("- [ ] a").startLine, 0);
});

test("a note round-trips byte for byte, LF and CRLF, untouched", () => {
  assert.equal(roundTrip(NOTE), NOTE);
  const crlf = NOTE.replace(/\n/g, "\r\n");
  assert.equal(roundTrip(crlf), crlf);
  const tagged = "#pin\n\n---\ntype: tasks\n---\n- [ ] a !low\n\t- [x] b\n";
  assert.equal(roundTrip(tagged), tagged);
});

test("parses groups, subtasks, tokens, statuses, ordered bullets and notes", () => {
  const { items } = parseTasks(findTasksBody(NOTE).text);
  const tasks = items.filter((i) => i.type === "task");
  assert.deepEqual(tasks.map((t) => t.text), ["Write report #work", "Collect figures", "Review contract", "Book flights", "Ordered done", "Ordered cancelled"]);
  assert.deepEqual(tasks.map((t) => t.status), [" ", "x", ">", "/", "x", "-"]);
  assert.deepEqual(tasks.map((t) => t.depth), [0, 1, 0, 0, 0, 0]);
  assert.deepEqual(tasks.map((t) => t.bullet), ["-", "-", "-", "*", "1.", "2)"]);
  assert.equal(tasks[0].priority, "high");
  assert.equal(tasks[0].due, "2027-01-15");
  assert.equal(tasks[2].due, "2026-01-08");
  assert.deepEqual(tasks[1].notes, ["  Some note about the report", "  that spans lines"]);
  assert.deepEqual(items.filter((i) => i.type === "heading").map((h) => [h.level, h.text]), [[1, "Work"], [2, "Personal"]]);
});

test("fenced code and plain paragraphs stay raw, never tasks or notes", () => {
  const { items } = parseTasks(findTasksBody(NOTE).text);
  const raw = items.filter((i) => i.type === "raw" && i.text !== "");
  assert.deepEqual(raw.map((r) => r.text), ["```", "- [ ] not a task in a fence", "```", "Plain paragraph"]);
  assert.deepEqual(raw.map((r) => !!r.fence), [true, true, true, false]);
  // text straight under a task continues it (as Markdown renders it); a quote or rule does not
  const t = parseTasks("- [ ] a\ntext\n> quote\n- [ ] b\n\ntext after blank").items;
  assert.deepEqual(t.map((i) => i.type), ["task", "raw", "task", "raw", "raw"]);
  assert.deepEqual(t[0].notes, ["text"]);
  assert.equal(t[1].text, "> quote");
});

test("tabs and any indent width make subtasks", () => {
  const t = parseTasks("- [ ] a\n\t- [ ] b\n\t\t- [ ] c\n    - [ ] d").items;
  assert.deepEqual(t.map((i) => i.depth), [0, 1, 2, 1]);
});

test("an edited task is rewritten in canonical form and keeps its notes", () => {
  const body = findTasksBody(NOTE);
  const data = parseTasks(body.text);
  const first = data.items.find((i) => i.type === "task");
  first.status = "x";
  first.due = "2027-02-01";
  const out = replaceTasksBody(NOTE, data, body.text).split("\n");
  assert.equal(out[4], "- [x] Write report #work !high due:2027-02-01");
  assert.equal(out[5], "  - [x] Collect figures");
  assert.equal(out[6], "  Some note about the report");
  assert.equal(out.length, NOTE.split("\n").length);
});

test("a moved task takes its notes along", () => {
  const body = findTasksBody("- [ ] a\n  note a\n- [ ] b");
  const data = parseTasks(body.text);
  data.items.reverse();
  assert.deepEqual(serializeTasks(data), ["- [ ] b", "- [ ] a", "  note a"]);
});

test("replaceTasksBody refuses a note that changed", () => {
  const body = findTasksBody(NOTE);
  assert.equal(replaceTasksBody(NOTE + "\nmore", parseTasks(body.text), body.text), null);
});

test("progress leaves cancelled tasks out of the total", () => {
  const { items } = parseTasks(findTasksBody(NOTE).text);
  assert.deepEqual(taskStats(items), { total: 5, done: 2 });
  assert.deepEqual(taskStats([]), { total: 0, done: 0 });
});

test("toggling flips one line and checks it is still the expected one", () => {
  const md = "---\ntype: tasks\n---\n- [ ] a\r\n- [/] b\n- [x] c\n- [-] d\n1. [ ] e";
  assert.equal(toggleTaskLine(md, 3, "- [ ] a").split("\n")[3], "- [x] a\r");
  assert.equal(toggleTaskLine(md, 4, "- [/] b").split("\n")[4], "- [x] b");
  assert.equal(toggleTaskLine(md, 5, "- [x] c").split("\n")[5], "- [ ] c");
  assert.equal(toggleTaskLine(md, 6, "- [-] d").split("\n")[6], "- [ ] d");
  assert.equal(toggleTaskLine(md, 7, "1. [ ] e").split("\n")[7], "1. [x] e");
  assert.equal(toggleTaskLine(md, 3, "- [ ] other"), null);
  assert.equal(toggleTaskLine(md, 99, "- [ ] a"), null);
  assert.equal(toggleTaskLine(md, 0, "---"), null);
});

test("status helpers", () => {
  assert.deepEqual(STATUSES.map((s) => s.v), [" ", "/", "x", "-", ">"]);
  assert.equal(toggledStatus(" "), "x");
  assert.equal(toggledStatus("/"), "x");
  assert.equal(toggledStatus(">"), "x");
  assert.equal(toggledStatus("X"), " ");
  assert.ok(isDone({ status: "X" }) && !isDone({ status: "-" }));
});

test("making a note a tasks note adds the frontmatter and undoing it restores the note", () => {
  const cases = [
    "# Shopping\n- [ ] milk\n",
    "- [ ] milk",
    "",
    "#pin\n\n# List\n- [ ] a\r\n",
    "# CRLF\r\n- [ ] a\r\n",
  ];
  for (const md of cases) {
    const made = makeTasksNote(md);
    assert.ok(isTasksNote(made), JSON.stringify(md));
    assert.equal(unmakeTasksNote(made), md, JSON.stringify(md));
    assert.equal(makeTasksNote(made), made, "making it twice changes nothing");
  }
  assert.equal(makeTasksNote("a\r\nb"), "---\r\ntype: tasks\r\n---\r\na\r\nb");
});

test("an existing frontmatter block gets the type line, other lines stay", () => {
  const md = "#pin\n---\ntitle: Groceries\n---\n- [ ] a\n";
  const made = makeTasksNote(md);
  assert.equal(made, "#pin\n---\ntype: tasks\ntitle: Groceries\n---\n- [ ] a\n");
  assert.equal(unmakeTasksNote(made), md);
  const other = "---\ntype: notes\nx: 1\n---\nbody";
  assert.equal(makeTasksNote(other), "---\ntype: tasks\nx: 1\n---\nbody");
  const crlf = "---\r\ntitle: a\r\n---\r\nbody";
  assert.equal(makeTasksNote(crlf), "---\r\ntype: tasks\r\ntitle: a\r\n---\r\nbody");
  assert.equal(unmakeTasksNote("plain"), "plain");
});

test("task lines are recognised, and the starter note is a tasks note", () => {
  assert.ok(hasTaskLines("text\n  - [ ] a") && hasTaskLines("1. [x] a") && hasTaskLines("* [/] a"));
  assert.ok(!hasTaskLines("- item\n[ ] not a list\ntext - [ ] mid line"));
  assert.ok(isTasksNote(NEW_TASKS_NOTE));
  assert.equal(taskStats(parseTasks(findTasksBody(NEW_TASKS_NOTE).text).items).total, 1);
});

test("status cycles open, in progress, done, cancelled, deferred, open", () => {
  const seen = [" "];
  for (let i = 0; i < 5; i++) seen.push(cycledStatus(seen[i]));
  assert.deepEqual(seen, [" ", "/", "x", "-", ">", " "]);
  assert.equal(cycledStatus("X"), "-");
  assert.equal(cycledStatus("?"), " ");
});

test("cycleTaskLine changes one line only, keeps CRLF and refuses a changed line", () => {
  const md = "---\r\ntype: tasks\r\n---\r\n- [ ] a !high\r\n- [x] b\r\n";
  assert.equal(cycleTaskLine(md, 3, "- [ ] a !high"), md.replace("- [ ] a", "- [/] a"));
  assert.equal(cycleTaskLine(md, 4, "- [x] b"), md.replace("- [x] b", "- [-] b"));
  assert.equal(cycleTaskLine(md, 3, "- [ ] changed"), null);
  assert.equal(cycleTaskLine("plain", 0, "plain"), null);
});

test("appendTask adds one task line at the end", () => {
  assert.equal(appendTask("a\n- [ ] x\n\n\n", "  new   task !low "), "a\n- [ ] x\n- [ ] new task !low\n");
  assert.equal(appendTask("a\r\n", "b"), "a\r\n- [ ] b\r\n");
  assert.equal(appendTask("a", "b\nc"), "a\n- [ ] b c\n");
  assert.equal(appendTask("a", "   "), null);
  assert.equal(taskStats(parseTasks(findTasksBody(appendTask(NEW_TASKS_NOTE, "two")).text).items).total, 2);
});

const GROUPED = "---\ntype: tasks\n---\n# Home\n- [ ] a\n  note of a\n- [x] b\n\n## Garden\n- [ ] c\n\n# Work\n- [ ] d\n";

test("groups hold their tasks and sub-groups", () => {
  const items = parseTasks(findTasksBody(GROUPED).text).items;
  const groups = taskGroups(items);
  assert.deepEqual(groups.map((g) => g.heading.text), ["Home", "Garden", "Work"]);
  assert.deepEqual(groups.map((g) => taskStats(g.items).total), [3, 1, 1]);
  assert.deepEqual(groups.map((g) => taskStats(g.items).done), [1, 0, 0]);
  assert.equal(groups[0].ownEndLine, groups[1].heading.line);
  assert.equal(groups[1].ownEndLine, groups[2].heading.line);
  assert.equal(groups[2].ownEndLine, null);
});

test("appendTaskToGroup adds at the end of the chosen group", () => {
  const items = parseTasks(findTasksBody(GROUPED).text).items;
  const [home, garden, work] = taskGroups(items).map((g) => g.heading);
  const at = (h, t) => appendTaskToGroup(GROUPED, t, h.line, h.src);
  // Home's own tasks stop at its sub-group Garden; below it the task would be Garden's
  assert.equal(at(home, "x"), GROUPED.replace("- [x] b\n", "- [x] b\n- [ ] x\n"));
  assert.equal(at(garden, "y"), GROUPED.replace("- [ ] c\n", "- [ ] c\n- [ ] y\n"));
  assert.equal(at(work, "z"), GROUPED + "- [ ] z\n");
  assert.equal(at(work, " "), null);
});

test("appendTaskToGroup keeps task notes, CRLF and refuses a changed heading", () => {
  const md = "# A\r\n- [ ] a\r\n  note\r\n\r\n# B\r\n- [ ] b\r\n";
  const [a] = taskGroups(parseTasks(findTasksBody(md).text).items).map((g) => g.heading);
  assert.equal(appendTaskToGroup(md, "n", a.line, a.src), "# A\r\n- [ ] a\r\n  note\r\n- [ ] n\r\n\r\n# B\r\n- [ ] b\r\n");
  assert.equal(appendTaskToGroup(md, "n", a.line, "# Other"), null);
  assert.equal(appendTaskToGroup(md, "n", 99, "# A"), null);
});

test("a heading indented under a task is part of that task, not a group", () => {
  const md = "## A new group\n- [ ] test\n  ### sub group\n     - [ ] in sub\n- [ ] yes\n\n## Next\n- [ ] n\n";
  const groups = taskGroups(parseTasks(findTasksBody(md).text).items);
  assert.deepEqual(groups.map((g) => g.heading.text), ["A new group", "Next"]);
  const [first] = groups;
  assert.equal(appendTaskToGroup(md, "z", first.heading.line, first.heading.src), md.replace("- [ ] yes\n", "- [ ] yes\n- [ ] z\n"));
});

test("a task added to a parent group goes above its sub-group", () => {
  const md = "## A\n- [ ] task\n### sub\n- [ ] in sub\n## Next\n- [ ] n\n";
  const [a, sub] = taskGroups(parseTasks(findTasksBody(md).text).items).map((g) => g.heading);
  assert.equal(appendTaskToGroup(md, "in A", a.line, a.src), "## A\n- [ ] task\n- [ ] in A\n### sub\n- [ ] in sub\n## Next\n- [ ] n\n");
  assert.equal(appendTaskToGroup(md, "in sub 2", sub.line, sub.src), "## A\n- [ ] task\n### sub\n- [ ] in sub\n- [ ] in sub 2\n## Next\n- [ ] n\n");
});

test("taskMatches filters by status, priority and due date", () => {
  const t = (line) => parseTasks(line).items[0];
  const today = "2027-01-10";
  const open = t("- [ ] a !high due:2027-01-09");
  assert.ok(taskMatches(open, {}, today));
  assert.ok(taskMatches(open, { status: " ", priority: "high", due: "overdue" }, today));
  assert.ok(!taskMatches(open, { priority: "low" }, today));
  assert.ok(!taskMatches(open, { status: "x" }, today));
  assert.ok(!taskMatches(t("- [x] a due:2027-01-09"), { due: "overdue" }, today));
  assert.ok(taskMatches(t("- [X] a"), { status: "x" }, today));
  assert.ok(taskMatches(t("- [ ] a"), { priority: "none", due: "none" }, today));
  assert.ok(taskMatches(t("- [ ] a due:2027-01-10"), { due: "today" }, today));
  assert.ok(taskMatches(t("- [ ] a due:2027-01-16"), { due: "week" }, today));
  assert.ok(!taskMatches(t("- [ ] a due:2027-01-17"), { due: "week" }, today));
  assert.ok(!taskMatches(t("- [ ] a due:2027-01-09"), { due: "week" }, today));
  assert.ok(taskMatches(t("- [ ] a due:2027-02-02"), { due: "week" }, "2027-01-28"));
});

test("addTaskNote puts a line under the task, after its notes and before its subtasks", () => {
  const md = "# A\n- [ ] one\n  first note\n  - [ ] child\n- [ ] two\n1. [ ] three\n";
  const body = findTasksBody(md);
  const task = (text) => parseTasks(body.text).items.find((i) => i.type === "task" && i.text === text);
  const one = task("one");
  assert.equal(addTaskNote(md, one.line, one.src, "  more   info "), "# A\n- [ ] one\n  first note\n  more info\n  - [ ] child\n- [ ] two\n1. [ ] three\n");
  const two = task("two");
  assert.equal(addTaskNote(md, two.line, two.src, "n"), md.replace("- [ ] two\n", "- [ ] two\n  n\n"));
  const three = task("three");
  assert.equal(addTaskNote(md, three.line, three.src, "n"), md + "   n\n");
  assert.equal(addTaskNote(md, two.line, "- [ ] changed", "n"), null);
  assert.equal(addTaskNote(md, two.line, two.src, "  "), null);
  // the new line is a note of its task: same tasks, same progress
  const after = addTaskNote(md, one.line, one.src, "more info");
  const reparsed = parseTasks(findTasksBody(after).text).items.find((i) => i.text === "one");
  assert.deepEqual(reparsed.notes, ["  first note", "  more info"]);
  assert.deepEqual(taskStats(parseTasks(findTasksBody(after).text).items), taskStats(parseTasks(body.text).items));
});

test("addTaskNote keeps CRLF and escapes text that would start a block", () => {
  const md = "- [ ] a\r\n- [ ] b\r\n";
  const a = parseTasks(findTasksBody(md).text).items[0];
  assert.equal(addTaskNote(md, a.line, a.src, "x"), "- [ ] a\r\n  x\r\n- [ ] b\r\n");
  for (const text of ["- [ ] sneaky", "# head", "> quote", "1. one", "---", "===", "| a |", "```js"]) {
    const out = addTaskNote("- [ ] a\n", 0, "- [ ] a", text);
    assert.equal(out, "- [ ] a\n  \\" + text + "\n");
    const items = parseTasks(out).items;
    assert.deepEqual(items.map((i) => i.type), ["task", "raw"]); // the raw item is the empty line after the final newline
    assert.equal(items[0].notes.length, 1);
  }
  const plain = addTaskNote("- [ ] a\n", 0, "- [ ] a", "call -x later");
  assert.equal(plain, "- [ ] a\n  call -x later\n");
});

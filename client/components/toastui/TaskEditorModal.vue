<template>
  <Teleport to="body">
    <div
      class="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto"
      style="background: rgba(0, 0, 0, 0.45); backdrop-filter: blur(2px)"
      @keydown.esc.stop="requestClose"
    >
      <div
        class="relative mx-2 my-4 sm:my-[6vh] w-full max-w-3xl rounded-xl border border-theme-border bg-theme-background shadow-2xl"
        role="dialog"
        aria-modal="true"
        aria-label="Edit tasks"
      >
        <!-- Header -->
        <div class="flex items-center justify-between gap-2 px-4 pt-3 pb-2 border-b border-theme-border">
          <div class="min-w-0 flex-1">
            <h2 class="text-base font-semibold text-theme-text">Edit tasks</h2>
            <p class="text-xs text-theme-text-muted">{{ stats.done }} of {{ stats.total }} done</p>
            <div class="tsk-bar"><div class="tsk-bar-fill" :style="{ width: pct + '%' }"></div></div>
          </div>
          <button class="text-theme-text-muted hover:text-theme-text p-1 rounded touch-manipulation" title="Close (Esc)" @click="requestClose">
            <svg viewBox="0 0 24 24" class="w-5 h-5 fill-current">
              <path d="M19,6.41L17.59,5L12,10.59L6.41,5L5,6.41L10.59,12L5,17.59L6.41,19L12,13.41L17.59,19L19,17.59L13.41,12L19,6.41Z" />
            </svg>
          </button>
        </div>

        <!-- Toolbar -->
        <div class="flex flex-wrap items-center gap-1 px-3 py-2 border-b border-theme-border text-xs">
          <button class="tsk-btn" :disabled="!canUndo" title="Undo" @click="undo">↶</button>
          <button class="tsk-btn" :disabled="!canRedo" title="Redo" @click="redo">↷</button>
          <span class="tsk-sep"></span>
          <button class="tsk-btn" title="Add task above" @click="addTask(false)">+ Task ↑</button>
          <button class="tsk-btn" title="Add task below" @click="addTask(true)">+ Task ↓</button>
          <button class="tsk-btn" :disabled="!isTask" title="Delete task (and its subtasks)" @click="deleteTask">− Task</button>
          <span class="tsk-sep"></span>
          <button class="tsk-btn" :disabled="!activeItem" title="Move up (Alt+↑)" @click="moveBlock(-1)">▲</button>
          <button class="tsk-btn" :disabled="!activeItem" title="Move down (Alt+↓)" @click="moveBlock(1)">▼</button>
          <button class="tsk-btn" :disabled="!isTask" title="Outdent (Shift+Tab)" @click="indentBlock(-1)">⇤</button>
          <button class="tsk-btn" :disabled="!isTask" title="Indent (Tab)" @click="indentBlock(1)">⇥</button>
          <span class="tsk-sep"></span>
          <button class="tsk-btn" title="Add group below" @click="addGroup">+ Group</button>
          <button class="tsk-btn" :disabled="!isHeading" title="Ungroup: remove the heading, keep its tasks" @click="ungroup">Ungroup</button>
          <button class="tsk-btn" :disabled="!isHeading" title="Delete the group and all its tasks" @click="deleteGroup">− Group</button>
          <span class="tsk-sep"></span>
          <select class="tsk-btn" :disabled="!isTask" :value="activeItem?.status ?? ' '" title="Status" @change="setStatus($event.target.value)">
            <option v-for="s in STATUSES" :key="s.v" :value="s.v">{{ s.label }}</option>
          </select>
          <select class="tsk-btn" :disabled="!isTask" :value="activeItem?.priority ?? ''" title="Priority" @change="setPriority($event.target.value)">
            <option value="">No priority</option>
            <option value="high">High</option>
            <option value="med">Medium</option>
            <option value="low">Low</option>
          </select>
          <button class="tsk-btn" title="Sort the active group: open first, then due date, then priority" @click="sortGroup">Sort group</button>
          <span class="tsk-sep"></span>
          <button class="tsk-btn" :class="{ 'tsk-btn--on': hideDone }" title="Hide completed tasks" @click="toggleHideDone">Hide done</button>
          <button class="tsk-btn" title="Collapse or expand all groups" @click="toggleAllGroups">Collapse all</button>
        </div>

        <!-- Messages -->
        <div v-if="error" class="px-4 py-2 text-xs bg-rose-500/10 text-theme-danger border-b border-theme-border" role="alert">{{ error }}</div>
        <div v-if="notice" class="px-4 py-2 text-xs bg-theme-brand/10 text-theme-text border-b border-theme-border" role="status">{{ notice }}</div>

        <!-- List -->
        <div ref="listEl" class="overflow-auto max-h-[58vh] px-3 py-3">
          <template v-for="row in visibleRows" :key="row.it.id">
            <!-- Heading -->
            <div
              v-if="row.it.type === 'heading'"
              class="tsk-row tsk-row--head"
              :class="{ 'tsk-row--active': activeId === row.it.id, 'tsk-row--drop': dropId === row.it.id }"
              @dragover.prevent="dropId = row.it.id"
              @dragleave="dropId === row.it.id && (dropId = null)"
              @drop.prevent="onDrop(row.it.id)"
            >
              <span class="tsk-handle" draggable="true" title="Drag to move the group" @dragstart="onDragStart($event, row.it.id)" @dragend="dropId = null">⠿</span>
              <button class="tsk-chev" :title="collapsed.has(row.it.id) ? 'Expand' : 'Collapse'" @click="toggleGroup(row.it.id)">
                {{ collapsed.has(row.it.id) ? "▸" : "▾" }}
              </button>
              <input
                v-model="row.it.text"
                class="tsk-input tsk-input--head"
                placeholder="Group name"
                :data-id="row.it.id"
                aria-label="Group name"
                @focus="activeId = row.it.id"
                @change="commit"
                @keydown="onKey($event, row.it)"
              />
              <span class="tsk-count">{{ groupLabel(row.i) }}</span>
            </div>

            <!-- Kept-as-is text -->
            <div v-else-if="row.it.type === 'raw'" class="tsk-raw" :title="'Kept as is'">{{ row.it.fence ? `Code block kept as is (${row.lines} lines)` : row.it.text }}</div>

            <!-- Task -->
            <div
              v-else
              class="tsk-row"
              :class="{ 'tsk-row--active': activeId === row.it.id, 'tsk-row--done': isDone(row.it), 'tsk-row--drop': dropId === row.it.id }"
              :style="{ paddingLeft: row.it.depth * 1.5 + 0.25 + 'rem' }"
              @dragover.prevent="dropId = row.it.id"
              @dragleave="dropId === row.it.id && (dropId = null)"
              @drop.prevent="onDrop(row.it.id)"
            >
              <span class="tsk-handle" draggable="true" title="Drag to move" @dragstart="onDragStart($event, row.it.id)" @dragend="dropId = null">⠿</span>
              <button
                class="tsk-check"
                :class="'tsk-check--' + statusClass(row.it.status)"
                :title="'Toggle done (Ctrl+Space)'"
                :aria-label="isDone(row.it) ? 'Mark as open' : 'Mark as done'"
                @click="toggle(row.it)"
              >{{ statusGlyph(row.it.status) }}</button>
              <input
                v-model="row.it.text"
                class="tsk-input"
                placeholder="Task"
                :data-id="row.it.id"
                :aria-label="'Task ' + (row.i + 1)"
                @focus="activeId = row.it.id"
                @change="commit"
                @keydown="onKey($event, row.it)"
                @paste="onPaste($event, row.it)"
              />
              <button
                class="tsk-prio"
                :class="row.it.priority ? 'tsk-prio--' + row.it.priority : ''"
                title="Cycle priority"
                @click="cyclePriority(row.it)"
              >{{ row.it.priority ? "!" + row.it.priority : "!" }}</button>
              <input
                v-model="row.it.due"
                type="date"
                class="tsk-date"
                :class="{ 'tsk-date--late': isOverdue(row.it) }"
                title="Due date"
                aria-label="Due date"
                @focus="activeId = row.it.id"
                @change="commit"
              />
            </div>
            <div v-if="row.it.type === 'task' && row.it.notes?.length" class="tsk-notes" :style="{ paddingLeft: row.it.depth * 1.5 + 2.4 + 'rem' }" title="Text under this task, kept as is">
              {{ row.it.notes.map((n) => n.trim()).join(" ") }}
            </div>
          </template>
          <p v-if="visibleRows.length === 0" class="text-xs text-theme-text-muted pt-2">Nothing to show. Use “+ Task ↓” to add a task.</p>
        </div>

        <!-- Footer -->
        <div class="flex flex-wrap items-center justify-between gap-2 px-4 py-3 border-t border-theme-border">
          <p class="text-xs text-theme-text-muted">
            Enter new task · Tab / Shift+Tab indent · Alt+↑↓ move · Ctrl+Space done · paste a list to add many · Ctrl+Enter saves
          </p>
          <div class="flex items-center gap-2">
            <template v-if="confirmingDiscard">
              <span class="text-xs text-theme-text">Discard your changes?</span>
              <button class="tsk-action" @click="confirmingDiscard = false">Keep editing</button>
              <button class="tsk-action tsk-action--danger" @click="emit('close')">Discard</button>
            </template>
            <template v-else>
              <button class="tsk-action" :disabled="saving" @click="requestClose">Cancel</button>
              <button class="tsk-action tsk-action--primary" :disabled="saving || !dirty" @click="save">
                {{ saving ? "Saving…" : "Save" }}
              </button>
            </template>
          </div>
        </div>
      </div>
    </div>
  </Teleport>
</template>

<script setup>
import { computed, nextTick, onMounted, ref } from "vue";

import { STATUSES, isCancelled, isDone, parseTasks, taskStats, toggledStatus } from "./markdownTasks.js";
import { getHideDone, setHideDone } from "./tasksPrefs.js";

const props = defineProps({
  // { items: object[], indent: string } as returned by parseTasks()
  tasks: { type: Object, required: true },
  // Title of the note, to remember "Hide done" for it
  noteKey: { type: String, default: "" },
  saving: { type: Boolean, default: false },
  error: { type: String, default: "" },
});
const emit = defineEmits(["save", "close"]);

const MAX_ITEMS = 5000;
const PRIORITY_RANK = { high: 0, med: 1, low: 2 };

const clone = (v) => JSON.parse(JSON.stringify(v));
let localId = 0;
const newId = () => "n" + ++localId + "_" + Date.now().toString(36);

const indent = props.tasks.indent || "  ";
const initialJson = JSON.stringify(props.tasks.items);
const items = ref(clone(props.tasks.items));
const activeId = ref(null);
const notice = ref("");
const confirmingDiscard = ref(false);
const listEl = ref(null);
const hideDone = ref(getHideDone(props.noteKey));
const collapsed = ref(new Set());
const dropId = ref(null);
let dragId = null;

const dirty = computed(() => JSON.stringify(items.value) !== initialJson);
const stats = computed(() => taskStats(items.value));
const pct = computed(() => (stats.value.total ? Math.round((stats.value.done / stats.value.total) * 100) : 0));
const activeIndex = computed(() => items.value.findIndex((x) => x.id === activeId.value));
const activeItem = computed(() => items.value[activeIndex.value] ?? null);
const isTask = computed(() => activeItem.value?.type === "task");
const isHeading = computed(() => activeItem.value?.type === "heading");

// ── Undo history (committed snapshots) ───────────────────────────────────────
let history = [initialJson];
let pos = 0;
const canUndo = ref(false);
const canRedo = ref(false);
const syncFlags = () => {
  canUndo.value = pos > 0;
  canRedo.value = pos < history.length - 1;
};
function commit() {
  const s = JSON.stringify(items.value);
  if (s === history[pos]) return;
  history = history.slice(0, pos + 1);
  history.push(s);
  if (history.length > 100) history.shift();
  pos = history.length - 1;
  syncFlags();
}
function undo() {
  commit();
  if (pos === 0) return;
  items.value = JSON.parse(history[--pos]);
  syncFlags();
}
function redo() {
  if (pos >= history.length - 1) return;
  items.value = JSON.parse(history[++pos]);
  syncFlags();
}

// ── Structure helpers ────────────────────────────────────────────────────────
const blank = (x) => x.type === "raw" && x.text.trim() === "";
const mkTask = (depth = 0, text = "") => ({ id: newId(), type: "task", text, status: " ", depth, bullet: "-", priority: null, due: null, notes: [] });

/** [start, end) of the block an item owns: a task + subtasks, or a heading + its group. */
function blockRange(i) {
  const list = items.value;
  const it = list[i];
  let e = i + 1;
  if (it.type === "heading") {
    while (e < list.length && !(list[e].type === "heading" && list[e].level <= it.level)) e++;
  } else if (it.type === "task") {
    while (e < list.length && list[e].type === "task" && list[e].depth > it.depth) e++;
  }
  return [i, e];
}
function prevSibling(i) {
  const list = items.value;
  const it = list[i];
  if (it.type === "heading") {
    for (let j = i - 1; j >= 0; j--) {
      const x = list[j];
      if (x.type !== "heading") continue;
      if (x.level < it.level) return null;
      if (x.level === it.level) return j;
    }
    return null;
  }
  if (it.type !== "task") return null;
  let j = i - 1;
  while (j >= 0 && (blank(list[j]) || (list[j].type === "task" && list[j].depth > it.depth))) j--;
  const x = list[j];
  return x && x.type === "task" && x.depth === it.depth ? j : null;
}
function nextSibling(i) {
  const list = items.value;
  const it = list[i];
  let k = blockRange(i)[1];
  while (k < list.length && blank(list[k])) k++;
  const x = list[k];
  if (!x) return null;
  if (it.type === "heading") return x.type === "heading" && x.level === it.level ? k : null;
  return x.type === "task" && x.depth === it.depth ? k : null;
}
function endInsertPos() {
  let k = items.value.length;
  while (k > 0 && blank(items.value[k - 1])) k--;
  return k;
}
function focusRow(id) {
  nextTick(() => listEl.value?.querySelector(`[data-id="${id}"]`)?.focus());
}
function select(id) {
  activeId.value = id;
  focusRow(id);
}
function insertAt(pos, list) {
  if (items.value.length + list.length > MAX_ITEMS) {
    notice.value = "That would make the list too large for the task editor.";
    return false;
  }
  notice.value = "";
  items.value.splice(pos, 0, ...list);
  return true;
}

// ── Task operations ──────────────────────────────────────────────────────────
function addTask(below) {
  const i = activeIndex.value;
  let at = endInsertPos();
  let depth = 0;
  if (i >= 0) {
    const it = items.value[i];
    depth = it.type === "task" ? it.depth : 0;
    at = below ? (it.type === "heading" ? i + 1 : blockRange(i)[1]) : i;
    if (it.type === "heading") collapsed.value.delete(it.id);
  }
  const t = mkTask(depth);
  if (!insertAt(at, [t])) return;
  commit();
  select(t.id);
}
function deleteTask() {
  const i = activeIndex.value;
  if (i < 0) return;
  const it = items.value[i];
  const [s, e] = it.type === "task" ? blockRange(i) : [i, i + 1];
  items.value.splice(s, e - s);
  commit();
  const next = items.value.slice(Math.min(s, items.value.length - 1)).find((x) => x.type !== "raw") ?? null;
  activeId.value = next?.id ?? null;
  if (next) focusRow(next.id);
}
function moveBlock(dir) {
  const i = activeIndex.value;
  if (i < 0) return;
  const other = dir < 0 ? prevSibling(i) : nextSibling(i);
  if (other == null) return;
  const [a0, a1] = dir < 0 ? blockRange(other) : blockRange(i);
  const [b0, b1] = dir < 0 ? blockRange(i) : blockRange(other);
  const list = items.value;
  const A = list.slice(a0, a1);
  const gap = list.slice(a1, b0);
  const B = list.slice(b0, b1);
  list.splice(a0, b1 - a0, ...B, ...gap, ...A);
  commit();
  focusRow(activeId.value);
}
function indentBlock(d) {
  const i = activeIndex.value;
  const it = items.value[i];
  if (!it || it.type !== "task") return;
  let max = 0;
  for (let j = i - 1; j >= 0; j--) {
    const x = items.value[j];
    if (blank(x)) continue;
    if (x.type === "task") max = x.depth + 1;
    break;
  }
  const nd = Math.max(0, Math.min(it.depth + d, max));
  const delta = nd - it.depth;
  if (!delta) return;
  const [s, e] = blockRange(i);
  for (let k = s; k < e; k++) items.value[k].depth += delta;
  commit();
  focusRow(it.id);
}
function toggle(it) {
  it.status = toggledStatus(it.status);
  commit();
}
function setStatus(v) {
  if (!isTask.value) return;
  activeItem.value.status = v;
  commit();
}
function setPriority(v) {
  if (!isTask.value) return;
  activeItem.value.priority = v || null;
  commit();
}
function cyclePriority(it) {
  const order = [null, "high", "med", "low"];
  it.priority = order[(order.indexOf(it.priority ?? null) + 1) % order.length];
  activeId.value = it.id;
  commit();
}

// ── Groups ───────────────────────────────────────────────────────────────────
function addGroup() {
  const i = activeIndex.value;
  let level = 2;
  for (let j = i; j >= 0; j--) {
    if (items.value[j].type === "heading") {
      level = items.value[j].level;
      break;
    }
  }
  const at = i < 0 ? endInsertPos() : blockRange(i)[1];
  const head = { id: newId(), type: "heading", level, text: "" };
  const prev = items.value[at - 1];
  const list = at > 0 && prev && !blank(prev) ? [{ id: newId(), type: "raw", text: "" }, head] : [head];
  if (!insertAt(at, list)) return;
  commit();
  select(head.id);
}
function ungroup() {
  const i = activeIndex.value;
  if (i < 0 || items.value[i].type !== "heading") return;
  items.value.splice(i, 1);
  commit();
  activeId.value = null;
}
function deleteGroup() {
  const i = activeIndex.value;
  if (i < 0 || items.value[i].type !== "heading") return;
  const [s, e] = blockRange(i);
  items.value.splice(s, e - s);
  commit();
  activeId.value = null;
}
function toggleGroup(id) {
  if (collapsed.value.has(id)) collapsed.value.delete(id);
  else collapsed.value.add(id);
}
function toggleHideDone() {
  hideDone.value = !hideDone.value;
  setHideDone(props.noteKey, hideDone.value);
}
function toggleAllGroups() {
  const heads = items.value.filter((x) => x.type === "heading");
  const allCollapsed = heads.length > 0 && heads.every((h) => collapsed.value.has(h.id));
  collapsed.value = new Set(allCollapsed ? [] : heads.map((h) => h.id));
}
function groupLabel(i) {
  const [s, e] = blockRange(i);
  const t = taskStats(items.value.slice(s, e));
  return t.total ? `${t.done}/${t.total}` : "";
}
function sortGroup() {
  const i = activeIndex.value;
  let h = -1;
  for (let j = Math.max(i, 0); j >= 0 && i >= 0; j--) {
    if (items.value[j].type === "heading") {
      h = j;
      break;
    }
  }
  const s = h + 1;
  let e = s;
  while (e < items.value.length && items.value[e].type !== "heading") e++;
  const seg = items.value.slice(s, e);
  if (seg.some((x) => !blank(x) && x.type !== "task")) {
    notice.value = "This group contains plain text lines, so it can't be sorted safely.";
    return;
  }
  const blocks = [];
  const blanks = [];
  for (const x of seg) {
    if (blank(x)) blanks.push(x);
    else if (x.depth === 0 || blocks.length === 0) blocks.push([x]);
    else blocks[blocks.length - 1].push(x);
  }
  const key = (b) => [isDone(b[0]) || isCancelled(b[0]) ? 1 : 0, b[0].due || "9999-99-99", PRIORITY_RANK[b[0].priority] ?? 3];
  blocks.sort((a, b) => {
    const ka = key(a);
    const kb = key(b);
    return ka[0] - kb[0] || (ka[1] < kb[1] ? -1 : ka[1] > kb[1] ? 1 : 0) || ka[2] - kb[2];
  });
  items.value.splice(s, e - s, ...blocks.flat(), ...blanks);
  notice.value = "Sorted: open first, then due date, then priority.";
  commit();
}

// ── Drag and drop ────────────────────────────────────────────────────────────
function onDragStart(e, id) {
  dragId = id;
  activeId.value = id;
  e.dataTransfer.effectAllowed = "move";
  e.dataTransfer.setData("text/plain", id);
}
function onDrop(targetId) {
  dropId.value = null;
  const list = items.value;
  const from = list.findIndex((x) => x.id === dragId);
  const to = list.findIndex((x) => x.id === targetId);
  dragId = null;
  if (from < 0 || to < 0) return;
  const [s, e] = blockRange(from);
  if (to >= s && to < e) return;
  const head = list[from];
  const target = list[to];
  let ins;
  if (head.type === "task" && target.type === "heading") ins = to + 1;
  else ins = to > s ? blockRange(to)[1] : to;
  const block = list.slice(s, e);
  if (head.type === "task") {
    const delta = (target.type === "task" ? target.depth : 0) - head.depth;
    block.forEach((x) => (x.depth += delta));
  }
  if (ins > e) ins -= e - s;
  list.splice(s, e - s);
  list.splice(ins, 0, ...block);
  commit();
}

// ── Keyboard and paste ───────────────────────────────────────────────────────
const focusable = () => visibleRows.value.filter((r) => r.it.type !== "raw").map((r) => r.it.id);
function onKey(e, it) {
  if ((e.ctrlKey || e.metaKey) && e.key === "Enter") {
    e.preventDefault();
    save();
    return;
  }
  if (e.isComposing) return;
  activeId.value = it.id;
  if (e.ctrlKey && e.key === " " && it.type === "task") {
    e.preventDefault();
    toggle(it);
  } else if (e.altKey && (e.key === "ArrowUp" || e.key === "ArrowDown")) {
    e.preventDefault();
    moveBlock(e.key === "ArrowUp" ? -1 : 1);
  } else if (e.key === "Tab" && it.type === "task") {
    e.preventDefault();
    indentBlock(e.shiftKey ? -1 : 1);
  } else if (e.key === "Enter") {
    e.preventDefault();
    if (it.type === "task" && it.text === "" && it.depth > 0) indentBlock(-1);
    else addTask(true);
  } else if (e.key === "ArrowUp" || e.key === "ArrowDown") {
    const ids = focusable();
    const to = ids[ids.indexOf(it.id) + (e.key === "ArrowUp" ? -1 : 1)];
    if (to) {
      e.preventDefault();
      focusRow(to);
    }
  } else if (e.key === "Backspace" && it.text === "" && it.type === "task") {
    e.preventDefault();
    const ids = focusable();
    const prev = ids[ids.indexOf(it.id) - 1];
    deleteTask();
    if (prev) select(prev);
  }
}
function onPaste(e, it) {
  const text = (e.clipboardData?.getData("text/plain") ?? "").replace(/[\r\n]+$/, "");
  if (!/[\r\n]/.test(text)) return;
  e.preventDefault();
  const baseDepth = it.depth;
  const added = parseTasks(text)
    .items.filter((x) => !blank(x) && !x.fence)
    .map((x) => {
      if (x.type === "raw") {
        const clean = x.text.replace(/^\s*(?:[-*+]|\d+[.)])\s+/, "").trim();
        return mkTask(baseDepth, clean);
      }
      const { src, sig, line, ...rest } = x;
      return { ...rest, id: newId(), depth: x.type === "task" ? baseDepth + x.depth : undefined };
    });
  if (!added.length) return;
  const i = activeIndex.value;
  if (!insertAt(i < 0 ? endInsertPos() : blockRange(i)[1], added)) return;
  commit();
  notice.value = `Added ${added.length} item${added.length === 1 ? "" : "s"}. Use Undo to go back.`;
}

// ── Display helpers ──────────────────────────────────────────────────────────
const visibleRows = computed(() => {
  const out = [];
  let hideUntil = -1;
  items.value.forEach((it, i) => {
    if (i < hideUntil) return;
    // A fenced code block (blank lines inside it included) shows as one row.
    if (it.type === "raw" && it.fence) {
      const prev = out[out.length - 1];
      if (prev && prev.it.fence && prev.last === i - 1) {
        prev.lines++;
        prev.last = i;
      } else {
        out.push({ i, it, lines: 1, last: i });
      }
      return;
    }
    if (it.type === "heading") {
      out.push({ i, it });
      if (collapsed.value.has(it.id)) hideUntil = blockRange(i)[1];
      return;
    }
    if (blank(it)) return;
    if (hideDone.value && it.type === "task" && isDone(it)) return;
    out.push({ i, it });
  });
  return out;
});
const GLYPHS = { " ": "", x: "✓", X: "✓", "/": "◐", ">": "→", "-": "–" };
const statusGlyph = (s) => GLYPHS[s] ?? s;
const statusClass = (s) => (s === " " ? "open" : s === "x" || s === "X" ? "done" : s === "-" ? "off" : "other");
function isOverdue(it) {
  if (!it.due || isDone(it) || it.status === "-") return false;
  const d = new Date();
  const today = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  return it.due < today;
}

// ── Save / close ─────────────────────────────────────────────────────────────
function save() {
  if (props.saving || !dirty.value) return;
  commit();
  emit("save", { items: clone(items.value), indent });
}
function requestClose() {
  if (props.saving) return;
  if (dirty.value) {
    confirmingDiscard.value = true;
    return;
  }
  emit("close");
}

onMounted(() => {
  const first = items.value.find((x) => x.type !== "raw");
  if (first) select(first.id);
});
</script>

<style scoped>
.tsk-btn {
  padding: 0.2rem 0.5rem;
  border: 1px solid rgb(var(--theme-border));
  border-radius: 0.375rem;
  background: rgb(var(--theme-background-elevated));
  color: rgb(var(--theme-text));
  line-height: 1.2;
  cursor: pointer;
  touch-action: manipulation;
}
.tsk-btn:hover:not(:disabled) {
  border-color: rgb(var(--theme-brand));
}
.tsk-btn:disabled {
  opacity: 0.4;
  cursor: default;
}
.tsk-btn--on {
  background: rgb(var(--theme-brand) / 0.18);
  border-color: rgb(var(--theme-brand));
}
.tsk-sep {
  width: 1px;
  align-self: stretch;
  margin: 0 0.25rem;
  background: rgb(var(--theme-border));
}
.tsk-action {
  padding: 0.35rem 0.9rem;
  border: 1px solid rgb(var(--theme-border));
  border-radius: 0.5rem;
  font-size: 0.8rem;
  color: rgb(var(--theme-text));
  background: transparent;
  cursor: pointer;
}
.tsk-action:disabled {
  opacity: 0.5;
  cursor: default;
}
.tsk-action--primary {
  background: rgb(var(--theme-brand));
  border-color: rgb(var(--theme-brand));
  color: rgb(var(--theme-background));
  font-weight: 600;
}
.tsk-action--danger {
  border-color: #e11d48;
  color: #e11d48;
}
.tsk-bar {
  height: 4px;
  margin-top: 0.4rem;
  border-radius: 999px;
  background: rgb(var(--theme-border));
  overflow: hidden;
}
.tsk-bar-fill {
  height: 100%;
  background: rgb(var(--theme-brand));
  transition: width 0.2s;
}
.tsk-row {
  display: flex;
  align-items: center;
  gap: 0.35rem;
  padding: 0.15rem 0.25rem;
  border-radius: 0.5rem;
  border: 1px solid transparent;
}
.tsk-row:hover {
  background: rgb(var(--theme-brand) / 0.04);
}
.tsk-row--active {
  background: rgb(var(--theme-brand) / 0.08);
  border-color: rgb(var(--theme-brand) / 0.35);
}
.tsk-row--drop {
  border-top: 2px solid rgb(var(--theme-brand));
}
.tsk-row--head {
  margin-top: 0.6rem;
  border-bottom: 1px solid rgb(var(--theme-border));
  border-radius: 0;
}
.tsk-row--done .tsk-input {
  text-decoration: line-through;
  color: rgb(var(--theme-text-muted));
}
.tsk-handle {
  cursor: grab;
  color: rgb(var(--theme-text-muted));
  user-select: none;
  padding: 0 0.15rem;
  touch-action: none;
}
.tsk-chev {
  width: 1.25rem;
  color: rgb(var(--theme-text-muted));
  cursor: pointer;
}
.tsk-check {
  flex: none;
  width: 1.3rem;
  height: 1.3rem;
  border: 1.5px solid rgb(var(--theme-text-muted));
  border-radius: 0.35rem;
  font-size: 0.75rem;
  line-height: 1;
  color: rgb(var(--theme-background));
  cursor: pointer;
}
.tsk-check--done {
  background: rgb(var(--theme-brand));
  border-color: rgb(var(--theme-brand));
}
.tsk-check--other,
.tsk-check--off {
  color: rgb(var(--theme-text));
  border-color: rgb(var(--theme-brand));
}
.tsk-input {
  flex: 1;
  min-width: 6rem;
  padding: 0.3rem 0.4rem;
  font-size: 0.9rem;
  color: rgb(var(--theme-text));
  background: transparent;
  border: 0;
  outline: none;
  border-radius: 0.35rem;
}
.tsk-input:focus {
  box-shadow: inset 0 0 0 2px rgb(var(--theme-brand));
}
.tsk-input--head {
  font-weight: 700;
}
.tsk-count {
  font-size: 0.7rem;
  color: rgb(var(--theme-text-muted));
}
.tsk-prio {
  flex: none;
  min-width: 1.6rem;
  padding: 0 0.35rem;
  font-size: 0.7rem;
  border-radius: 999px;
  border: 1px solid rgb(var(--theme-border));
  color: rgb(var(--theme-text-muted));
  cursor: pointer;
}
.tsk-prio--high {
  color: #e11d48;
  border-color: #e11d48;
}
.tsk-prio--med {
  color: #d97706;
  border-color: #d97706;
}
.tsk-prio--low {
  color: #0284c7;
  border-color: #0284c7;
}
.tsk-date {
  flex: none;
  width: 8.2rem;
  padding: 0.15rem 0.3rem;
  font-size: 0.75rem;
  color: rgb(var(--theme-text));
  background: transparent;
  border: 1px solid rgb(var(--theme-border));
  border-radius: 0.35rem;
}
.tsk-date--late {
  color: #e11d48;
  border-color: #e11d48;
}
.tsk-notes {
  padding-right: 0.5rem;
  font-size: 0.75rem;
  color: rgb(var(--theme-text-muted));
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.tsk-raw {
  padding: 0.1rem 0.5rem;
  font-size: 0.75rem;
  color: rgb(var(--theme-text-muted));
  font-style: italic;
  white-space: pre-wrap;
}
</style>

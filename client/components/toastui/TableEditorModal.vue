<template>
  <Teleport to="body">
    <div
      class="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto"
      style="background: rgba(0, 0, 0, 0.45); backdrop-filter: blur(2px)"
      @keydown.esc.stop="requestClose"
    >
      <div
        ref="dialogEl"
        class="relative mx-2 my-4 sm:my-[6vh] w-full max-w-5xl rounded-xl border border-theme-border bg-theme-background shadow-2xl"
        role="dialog"
        aria-modal="true"
        aria-label="Edit table"
      >
        <!-- Header -->
        <div class="flex items-center justify-between gap-2 px-4 pt-3 pb-2 border-b border-theme-border">
          <div class="min-w-0">
            <h2 class="text-base font-semibold text-theme-text">Edit table</h2>
            <p class="text-xs text-theme-text-muted">
              {{ rows.length }} {{ rows.length === 1 ? "row" : "rows" }} × {{ head.length }}
              {{ head.length === 1 ? "column" : "columns" }}
            </p>
          </div>
          <button
            class="text-theme-text-muted hover:text-theme-text p-1 rounded touch-manipulation"
            title="Close (Esc)"
            @click="requestClose"
          >
            <svg viewBox="0 0 24 24" class="w-5 h-5 fill-current">
              <path d="M19,6.41L17.59,5L12,10.59L6.41,5L5,6.41L10.59,12L5,17.59L6.41,19L12,13.41L17.59,19L19,17.59L13.41,12L19,6.41Z" />
            </svg>
          </button>
        </div>

        <!-- Toolbar -->
        <div class="flex flex-wrap items-center gap-1 px-3 py-2 border-b border-theme-border text-xs">
          <button class="tbl-btn" :disabled="!canUndo" title="Undo" @click="undo">↶</button>
          <button class="tbl-btn" :disabled="!canRedo" title="Redo" @click="redo">↷</button>
          <span class="tbl-sep"></span>
          <button class="tbl-btn" title="Insert row above" @click="addRow(false)">+ Row ↑</button>
          <button class="tbl-btn" title="Insert row below" @click="addRow(true)">+ Row ↓</button>
          <button class="tbl-btn" :disabled="active.r < 0" title="Delete row" @click="deleteRow">− Row</button>
          <button class="tbl-btn" :disabled="active.r < 0" title="Move row up" @click="moveRow(-1)">▲</button>
          <button class="tbl-btn" :disabled="active.r < 0" title="Move row down" @click="moveRow(1)">▼</button>
          <span class="tbl-sep"></span>
          <button class="tbl-btn" title="Insert column left" @click="addCol(false)">+ Col ←</button>
          <button class="tbl-btn" title="Insert column right" @click="addCol(true)">+ Col →</button>
          <button class="tbl-btn" :disabled="head.length < 2" title="Delete column" @click="deleteCol">− Col</button>
          <button class="tbl-btn" title="Move column left" @click="moveCol(-1)">◀</button>
          <button class="tbl-btn" title="Move column right" @click="moveCol(1)">▶</button>
          <span class="tbl-sep"></span>
          <button
            v-for="a in ALIGNS"
            :key="a.value"
            class="tbl-btn"
            :class="{ 'tbl-btn--on': align[active.c] === a.value }"
            :title="a.title"
            @click="setAlign(a.value)"
          >{{ a.label }}</button>
          <span class="tbl-sep"></span>
          <button class="tbl-btn" title="Sort rows by this column, A to Z" @click="sortRows(1)">A→Z</button>
          <button class="tbl-btn" title="Sort rows by this column, Z to A" @click="sortRows(-1)">Z→A</button>
          <span class="tbl-sep"></span>
          <button class="tbl-btn" title="Replace the table with a CSV / TSV file" @click="csvInput.click()">Import CSV</button>
          <input ref="csvInput" type="file" accept=".csv,.tsv,.txt,text/csv,text/plain" class="hidden" @change="importCsv" />
        </div>

        <!-- Messages -->
        <div v-if="error" class="px-4 py-2 text-xs bg-rose-500/10 text-theme-danger border-b border-theme-border" role="alert">
          {{ error }}
        </div>
        <div v-if="notice" class="px-4 py-2 text-xs bg-theme-brand/10 text-theme-text border-b border-theme-border" role="status">
          {{ notice }}
        </div>

        <!-- Grid -->
        <div ref="gridEl" class="overflow-auto max-h-[58vh] px-3 py-3">
          <table class="tbl-grid">
            <thead>
              <tr>
                <th class="tbl-gutter tbl-gutter--head"></th>
                <th v-for="(_, c) in head" :key="'h' + c" class="tbl-head-cell" :class="{ 'tbl-col--active': active.c === c }">
                  <input
                    v-model="head[c]"
                    class="tbl-input tbl-input--head"
                    :style="{ textAlign: align[c] || 'left' }"
                    :data-r="-1"
                    :data-c="c"
                    :aria-label="'Header, column ' + (c + 1)"
                    @focus="setActive(-1, c)"
                    @change="commit"
                    @keydown="onKey($event, -1, c)"
                    @paste="onPaste($event, -1, c)"
                  />
                </th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="(row, r) in rows" :key="'r' + r">
                <th class="tbl-gutter" :class="{ 'tbl-gutter--active': active.r === r }">{{ r + 1 }}</th>
                <td v-for="(_, c) in row" :key="'c' + c" :class="{ 'tbl-col--active': active.c === c }">
                  <input
                    v-model="rows[r][c]"
                    class="tbl-input"
                    :style="{ textAlign: align[c] || 'left' }"
                    :data-r="r"
                    :data-c="c"
                    :aria-label="'Row ' + (r + 1) + ', column ' + (c + 1)"
                    @focus="setActive(r, c)"
                    @change="commit"
                    @keydown="onKey($event, r, c)"
                    @paste="onPaste($event, r, c)"
                  />
                </td>
              </tr>
            </tbody>
          </table>
          <p v-if="rows.length === 0" class="text-xs text-theme-text-muted pt-2">No rows yet. Use “+ Row ↓” to add one.</p>
        </div>

        <!-- Footer -->
        <div class="flex flex-wrap items-center justify-between gap-2 px-4 py-3 border-t border-theme-border">
          <p class="text-xs text-theme-text-muted">
            Enter / ↑ / ↓ move between rows · Tab between cells · paste from Excel fills the grid · Ctrl+Enter saves
          </p>
          <div class="flex items-center gap-2">
            <template v-if="confirmingDiscard">
              <span class="text-xs text-theme-text">Discard your changes?</span>
              <button class="tbl-action" @click="confirmingDiscard = false">Keep editing</button>
              <button class="tbl-action tbl-action--danger" @click="emit('close')">Discard</button>
            </template>
            <template v-else>
              <button class="tbl-action" :disabled="saving" @click="requestClose">Cancel</button>
              <button class="tbl-action tbl-action--primary" :disabled="saving || !dirty" @click="save">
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

import { detectDelimiter, parseCSV, parseDelimited } from "./spreadsheetFormat.js";

const props = defineProps({
  // { head: string[], rows: string[][], align: (string|null)[] }
  table: { type: Object, required: true },
  saving: { type: Boolean, default: false },
  error: { type: String, default: "" },
});
const emit = defineEmits(["save", "close"]);

const ALIGNS = [
  { value: "left", label: "⇤", title: "Align column left" },
  { value: "center", label: "↔", title: "Align column center" },
  { value: "right", label: "⇥", title: "Align column right" },
];

const MAX_CELLS = 20000;

function clone(t) {
  return {
    head: [...t.head],
    rows: t.rows.map((r) => [...r]),
    align: [...t.align],
  };
}

const initial = clone(props.table);
const head = ref([...initial.head]);
const rows = ref(initial.rows.map((r) => [...r]));
const align = ref([...initial.align]);
const active = ref({ r: -1, c: 0 });
const notice = ref("");
const confirmingDiscard = ref(false);
const csvInput = ref(null);
const gridEl = ref(null);
const dialogEl = ref(null);

const initialJson = JSON.stringify(initial);
const snapshot = () => JSON.stringify({ head: head.value, rows: rows.value, align: align.value });

// Undo history of committed states.
let history = [initialJson];
let pos = 0;
const canUndo = ref(false);
const canRedo = ref(false);
function syncHistoryFlags() {
  canUndo.value = pos > 0;
  canRedo.value = pos < history.length - 1;
}

const dirty = computed(() => snapshot() !== initialJson);

function commit() {
  const s = snapshot();
  if (s === history[pos]) return;
  history = history.slice(0, pos + 1);
  history.push(s);
  if (history.length > 100) history.shift();
  pos = history.length - 1;
  syncHistoryFlags();
}

function restore(json) {
  const t = JSON.parse(json);
  head.value = t.head;
  rows.value = t.rows;
  align.value = t.align;
  active.value = {
    r: Math.min(active.value.r, rows.value.length - 1),
    c: Math.min(active.value.c, head.value.length - 1),
  };
}
function undo() {
  commit();
  if (pos === 0) return;
  pos--;
  restore(history[pos]);
  syncHistoryFlags();
}
function redo() {
  if (pos >= history.length - 1) return;
  pos++;
  restore(history[pos]);
  syncHistoryFlags();
}

function setActive(r, c) {
  active.value = { r, c };
}

function focusCell(r, c) {
  nextTick(() => {
    const el = gridEl.value?.querySelector(`[data-r="${r}"][data-c="${c}"]`);
    if (el) {
      el.focus();
      el.select();
    }
  });
}

const blankRow = () => Array(head.value.length).fill("");

// ── Row operations ───────────────────────────────────────────────────────────
function addRow(below) {
  const at = active.value.r < 0 ? 0 : active.value.r + (below ? 1 : 0);
  rows.value.splice(at, 0, blankRow());
  commit();
  active.value = { r: at, c: active.value.c };
  focusCell(at, active.value.c);
}
function deleteRow() {
  const r = active.value.r;
  if (r < 0) return;
  rows.value.splice(r, 1);
  commit();
  const next = Math.min(r, rows.value.length - 1);
  active.value = { r: next, c: active.value.c };
  focusCell(next, active.value.c);
}
function moveRow(dir) {
  const r = active.value.r;
  const to = r + dir;
  if (r < 0 || to < 0 || to >= rows.value.length) return;
  const [row] = rows.value.splice(r, 1);
  rows.value.splice(to, 0, row);
  commit();
  active.value = { r: to, c: active.value.c };
  focusCell(to, active.value.c);
}

// ── Column operations ────────────────────────────────────────────────────────
function addCol(right) {
  const at = active.value.c + (right ? 1 : 0);
  head.value.splice(at, 0, "");
  align.value.splice(at, 0, null);
  rows.value.forEach((r) => r.splice(at, 0, ""));
  commit();
  active.value = { r: active.value.r, c: at };
  focusCell(active.value.r, at);
}
function deleteCol() {
  if (head.value.length < 2) return;
  const c = active.value.c;
  head.value.splice(c, 1);
  align.value.splice(c, 1);
  rows.value.forEach((r) => r.splice(c, 1));
  commit();
  const next = Math.min(c, head.value.length - 1);
  active.value = { r: active.value.r, c: next };
  focusCell(active.value.r, next);
}
function moveCol(dir) {
  const c = active.value.c;
  const to = c + dir;
  if (to < 0 || to >= head.value.length) return;
  const swap = (arr) => {
    const [v] = arr.splice(c, 1);
    arr.splice(to, 0, v);
  };
  swap(head.value);
  swap(align.value);
  rows.value.forEach(swap);
  commit();
  active.value = { r: active.value.r, c: to };
  focusCell(active.value.r, to);
}
function setAlign(value) {
  const c = active.value.c;
  align.value[c] = align.value[c] === value ? null : value;
  commit();
}

const collator = new Intl.Collator(undefined, { numeric: true, sensitivity: "base" });
function sortRows(dir) {
  const c = active.value.c;
  rows.value = rows.value
    .map((row, i) => ({ row, i }))
    .sort((a, b) => {
      const x = a.row[c];
      const y = b.row[c];
      if (x === "" && y === "") return a.i - b.i;
      if (x === "") return 1; // empty cells stay last in both directions
      if (y === "") return -1;
      return dir * collator.compare(x, y) || a.i - b.i;
    })
    .map((o) => o.row);
  commit();
}

// ── Keyboard and paste ───────────────────────────────────────────────────────
function onKey(e, r, c) {
  if ((e.ctrlKey || e.metaKey) && e.key === "Enter") {
    e.preventDefault();
    save();
    return;
  }
  if (e.isComposing) return;
  const last = rows.value.length - 1;
  if (e.key === "Enter" || e.key === "ArrowDown" || e.key === "ArrowUp") {
    const up = e.key === "ArrowUp" || (e.key === "Enter" && e.shiftKey);
    const to = r + (up ? -1 : 1);
    e.preventDefault();
    if (to >= -1 && to <= last) focusCell(to, c);
    else if (e.key === "Enter" && to > last) {
      rows.value.push(blankRow());
      commit();
      focusCell(to, c);
    }
  }
}

function setCell(r, c, value) {
  while (c >= head.value.length) {
    head.value.push("");
    align.value.push(null);
    rows.value.forEach((row) => row.push(""));
  }
  if (r < 0) {
    head.value[c] = value;
    return;
  }
  while (r >= rows.value.length) rows.value.push(blankRow());
  rows.value[r][c] = value;
}

function onPaste(e, r, c) {
  const text = (e.clipboardData?.getData("text/plain") ?? "").replace(/[\r\n]+$/, "");
  if (!/[\t\n\r]/.test(text)) return; // a single value pastes normally
  e.preventDefault();
  const grid = parseDelimited(text, "\t");
  const width = Math.max(...grid.map((g) => g.length));
  if ((rows.value.length + grid.length) * (head.value.length + width) > MAX_CELLS) {
    notice.value = "That paste is too large for the table editor.";
    return;
  }
  notice.value = "";
  grid.forEach((cells, dr) => cells.forEach((v, dc) => setCell(r + dr, c + dc, v)));
  commit();
}

// ── CSV import ───────────────────────────────────────────────────────────────
async function importCsv(e) {
  const file = e.target.files?.[0];
  e.target.value = "";
  if (!file) return;
  try {
    const parsed = parseCSV(await file.text());
    if (!parsed) {
      notice.value = "That file has no data.";
      return;
    }
    if ((parsed.rows.length + 1) * parsed.head.length > MAX_CELLS) {
      notice.value = "That file is too large for the table editor.";
      return;
    }
    head.value = parsed.head;
    rows.value = parsed.rows;
    align.value = parsed.head.map(() => null);
    active.value = { r: -1, c: 0 };
    notice.value = `Imported ${parsed.rows.length} rows. Use Undo to go back.`;
    commit();
  } catch {
    notice.value = "That file could not be read.";
  }
}

// ── Save / close ─────────────────────────────────────────────────────────────
function save() {
  if (props.saving || !dirty.value) return;
  commit();
  emit("save", clone({ head: head.value, rows: rows.value, align: align.value }));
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
  focusCell(rows.value.length ? 0 : -1, 0);
});
</script>

<style scoped>
.tbl-btn {
  padding: 0.2rem 0.5rem;
  border: 1px solid rgb(var(--theme-border));
  border-radius: 0.375rem;
  background: rgb(var(--theme-background-elevated));
  color: rgb(var(--theme-text));
  line-height: 1.2;
  cursor: pointer;
  touch-action: manipulation;
}
.tbl-btn:hover:not(:disabled) {
  border-color: rgb(var(--theme-brand));
}
.tbl-btn:disabled {
  opacity: 0.4;
  cursor: default;
}
.tbl-btn--on {
  background: rgb(var(--theme-brand) / 0.18);
  border-color: rgb(var(--theme-brand));
}
.tbl-sep {
  width: 1px;
  align-self: stretch;
  margin: 0 0.25rem;
  background: rgb(var(--theme-border));
}
.tbl-action {
  padding: 0.35rem 0.9rem;
  border: 1px solid rgb(var(--theme-border));
  border-radius: 0.5rem;
  font-size: 0.8rem;
  color: rgb(var(--theme-text));
  background: transparent;
  cursor: pointer;
}
.tbl-action:disabled {
  opacity: 0.5;
  cursor: default;
}
.tbl-action--primary {
  background: rgb(var(--theme-brand));
  border-color: rgb(var(--theme-brand));
  color: rgb(var(--theme-background));
  font-weight: 600;
}
.tbl-action--danger {
  border-color: #e11d48;
  color: #e11d48;
}
.tbl-grid {
  border-collapse: separate;
  border-spacing: 0;
  min-width: 100%;
}
.tbl-grid td,
.tbl-grid th {
  padding: 0;
  border-right: 1px solid rgb(var(--theme-border));
  border-bottom: 1px solid rgb(var(--theme-border));
}
.tbl-grid tr > :first-child {
  border-left: 1px solid rgb(var(--theme-border));
}
.tbl-grid thead tr:first-child > * {
  border-top: 1px solid rgb(var(--theme-border));
}
.tbl-head-cell {
  position: sticky;
  top: -0.75rem;
  z-index: 2;
  background: rgb(var(--theme-background-elevated));
}
.tbl-gutter {
  position: sticky;
  left: 0;
  z-index: 1;
  min-width: 2.25rem;
  padding: 0 0.4rem !important;
  text-align: center;
  font-size: 0.7rem;
  font-weight: 500;
  color: rgb(var(--theme-text-muted));
  background: rgb(var(--theme-background-elevated));
}
.tbl-gutter--head {
  top: -0.75rem;
  z-index: 3;
}
.tbl-gutter--active {
  color: rgb(var(--theme-brand));
}
.tbl-col--active {
  background: rgb(var(--theme-brand) / 0.06);
}
.tbl-input {
  display: block;
  width: 100%;
  min-width: 7.5rem;
  padding: 0.35rem 0.5rem;
  font-size: 0.85rem;
  color: rgb(var(--theme-text));
  background: transparent;
  border: 0;
  outline: none;
}
.tbl-input:focus {
  box-shadow: inset 0 0 0 2px rgb(var(--theme-brand));
}
.tbl-input--head {
  font-weight: 700;
}
</style>

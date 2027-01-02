<template>
  <div>
    <div class="flex items-baseline gap-2">
      <button
        type="button"
        class="w-4 shrink-0 cursor-pointer text-center text-theme-text-muted hover:text-theme-brand"
        :disabled="disabled"
        :title="STATUS_HINT"
        :aria-label="STATUS_HINT"
        @pointerdown="startPress"
        @pointerup="endPress"
        @pointercancel="endPress"
        @pointerleave="endPress"
        @contextmenu="suppressContextMenu"
        @click="onStatusClick"
      >
        {{ STATUS_GLYPH[task.status] || "•" }}
      </button>
      <span class="min-w-0 break-words text-sm" :class="finished ? 'text-theme-text-very-muted line-through' : 'text-theme-text'">{{ task.text }}</span>
      <span v-if="task.priority" class="taskrow-chip" :class="'taskrow-chip-' + task.priority">{{ task.priority === "med" ? "medium" : task.priority }}</span>
      <span v-if="task.due" class="taskrow-chip" :class="{ 'taskrow-chip-late': late }" :title="task.due">📅 {{ formatDateYmd(task.due) }}</span>
      <button
        type="button"
        class="taskrow-note-btn"
        :disabled="disabled"
        title="Add a note to this task"
        aria-label="Add a note to this task"
        @click="$emit('open-note')"
      >
        <svg viewBox="0 0 24 24" class="h-4 w-4 fill-current"><path :d="NOTE_ICON_PATH" /></svg>
      </button>
    </div>
    <div v-for="(line, i) in task.notes" :key="i" class="ml-6 text-xs text-theme-text-muted">{{ line.trim() }}</div>
    <input
      v-if="noteOpen"
      ref="noteInput"
      v-model="noteText"
      type="text"
      class="ml-6 mt-1 w-[calc(100%-1.5rem)] rounded-md border border-theme-border bg-theme-background px-2 py-1 text-sm text-theme-text"
      placeholder="Add a note to this task…"
      aria-label="Add a note to this task"
      :disabled="disabled"
      @keydown.enter.prevent="saveNote"
      @keydown.esc.stop="$emit('close-note')"
    />
  </div>
</template>

<script setup>
import { computed, nextTick, ref, watch } from "vue";

import { formatDateYmd } from "../dateFormatter.js";

const STATUS_GLYPH = { " ": "☐", x: "☑", X: "☑", "/": "◐", "-": "✕", ">": "→" };
const STATUS_HINT = "Click to tick or untick, Shift+click (or hold on a touch screen) for the next status";
const NOTE_ICON_PATH =
  "M11,9H13V7H11M12,20C7.59,20 4,16.41 4,12C4,7.59 7.59,4 12,4C16.41,4 20,7.59 20,12C20,16.41 16.41,20 12,20M12,2A10,10 0 0,0 2,12A10,10 0 0,0 12,22A10,10 0 0,0 22,12A10,10 0 0,0 12,2M11,17H13V11H11V17Z";

const props = defineProps({
  task: { type: Object, required: true },
  today: { type: String, required: true },
  noteOpen: Boolean,
  disabled: Boolean,
});
const emit = defineEmits(["toggle", "cycle", "open-note", "save-note", "close-note"]);

const finished = computed(() => ["x", "X", "-"].includes(props.task.status));
const late = computed(() => props.task.due && props.task.due < props.today && !finished.value);

// A click ticks; Shift+click, or a half-second press on a touch screen, moves to the next status.
let pressTimer = null;
let longPressed = false;
function startPress(event) {
  if (event.pointerType !== "touch") return;
  longPressed = false;
  pressTimer = setTimeout(() => {
    longPressed = true;
    emit("cycle");
  }, 500);
}
function endPress() {
  clearTimeout(pressTimer);
  pressTimer = null;
}
function suppressContextMenu(event) {
  if (longPressed || event.pointerType === "touch") event.preventDefault();
}
function onStatusClick(event) {
  if (longPressed) {
    longPressed = false;
    return;
  }
  emit(event.shiftKey ? "cycle" : "toggle");
}

const noteText = ref("");
const noteInput = ref(null);
watch(
  () => props.noteOpen,
  async (open) => {
    if (!open) return;
    noteText.value = "";
    await nextTick();
    noteInput.value?.focus();
  },
);
function saveNote() {
  if (noteText.value.trim()) emit("save-note", noteText.value);
}
</script>

<style scoped>
.taskrow-chip { display: inline-block; padding: 0 0.45rem; font-size: 0.7rem; border-radius: 999px;
  border: 1px solid rgb(var(--theme-border)); color: rgb(var(--theme-text-muted)); white-space: nowrap; }
.taskrow-chip-high { color: #e11d48; border-color: #e11d48; }
.taskrow-chip-med { color: #d97706; border-color: #d97706; }
.taskrow-chip-low { color: #0284c7; border-color: #0284c7; }
.taskrow-chip-late { color: #e11d48; border-color: #e11d48; font-weight: 600; }
.taskrow-note-btn { display: inline-flex; align-self: center; padding: 0; color: rgb(var(--theme-text-muted)); opacity: 0.45; cursor: pointer; }
.taskrow-note-btn:hover, .taskrow-note-btn:focus-visible { opacity: 1; color: rgb(var(--theme-brand)); }
@media (hover: none) { .taskrow-note-btn { padding: 0.4rem; margin: -0.4rem -0.25rem -0.4rem 0.1rem; opacity: 0.6; } }
</style>

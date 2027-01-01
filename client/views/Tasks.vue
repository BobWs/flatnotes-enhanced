<template>
  <div class="mx-auto flex h-full max-w-[999px] flex-col">
    <!-- Header -->
    <div class="mb-4 flex items-center justify-between">
      <div>
        <h1 class="text-2xl font-semibold text-theme-text">My tasks</h1>
        <p class="mt-0.5 text-xs text-theme-text-muted">{{ summary }}</p>
      </div>
      <button
        @click="load"
        class="flex items-center gap-1.5 rounded bg-theme-background-elevated px-3 py-1.5 text-sm text-theme-text-muted transition-colors hover:bg-theme-border"
        title="Refresh"
      >
        <svg viewBox="0 0 24 24" class="h-5 w-5 fill-current" :class="{ 'animate-spin': loading }">
          <path d="M17.65,6.35C16.2,4.9 14.21,4 12,4A8,8 0 0,0 4,12A8,8 0 0,0 12,20C15.73,20 18.84,17.45 19.73,14H17.65C16.83,16.33 14.61,18 12,18A6,6 0 0,1 6,12A6,6 0 0,1 12,6C13.66,6 15.14,6.69 16.22,7.78L13,11H20V4L17.65,6.35Z"/>
        </svg>
        Refresh
      </button>
    </div>

    <!-- Add a task to a note -->
    <form v-if="notes.length" class="mb-3 flex flex-wrap items-center gap-2" @submit.prevent="addTask">
      <select v-model="addTitle" aria-label="Note" class="max-w-[40%] rounded-md border border-theme-border bg-theme-background-elevated px-2 py-1.5 text-sm text-theme-text">
        <option v-for="note in notes" :key="note.title" :value="note.title">{{ note.title }}</option>
      </select>
      <select v-if="addGroups.length" v-model="addGroup" aria-label="Group" class="max-w-[30%] rounded-md border border-theme-border bg-theme-background-elevated px-2 py-1.5 text-sm text-theme-text">
        <option value="">End of note</option>
        <option v-for="(group, i) in addGroups" :key="i" :value="String(i)">{{ "\u2007".repeat(group.heading.level - 1) + group.heading.text }}</option>
      </select>
      <input
        ref="addInput"
        v-model="addText"
        type="text"
        class="min-w-0 flex-1 rounded-md border border-theme-border bg-theme-background-elevated px-2 py-1.5 text-sm text-theme-text"
        placeholder="Add a task… (e.g. Call Sam !high due:2027-01-15)"
        aria-label="Add a task"
        :disabled="saving"
      />
    </form>

    <!-- Layout, filter and Hide done -->
    <div v-if="notes.length" class="mb-4 flex flex-wrap items-center gap-2">
      <div class="flex overflow-hidden rounded-md border border-theme-border" role="group" aria-label="Layout">
        <button
          v-for="option in LAYOUTS"
          :key="option.value"
          type="button"
          class="px-3 py-1 text-xs transition-colors"
          :class="layout === option.value ? 'bg-theme-brand text-white' : 'bg-theme-background-elevated text-theme-text hover:bg-theme-border'"
          :aria-pressed="layout === option.value"
          @click="layout = option.value"
        >
          {{ option.label }}
        </button>
      </div>
      <select
        v-for="field in FILTER_FIELDS"
        :key="field.key"
        v-model="filter[field.key]"
        :aria-label="field.label"
        class="rounded-md border border-theme-border bg-theme-background-elevated px-2 py-1 text-xs text-theme-text"
      >
        <option v-for="[value, text] in field.options" :key="value" :value="value">{{ text }}</option>
      </select>
      <button
        type="button"
        class="rounded-md border border-theme-border px-2 py-1 text-xs transition-colors"
        :class="hideDone ? 'bg-theme-background-elevated text-theme-text' : 'text-theme-text-muted hover:bg-theme-border'"
        :aria-pressed="hideDone"
        @click="hideDone = !hideDone"
      >
        {{ hideDone ? "Show done" : "Hide done" }}
      </button>
      <button
        v-if="filterActive"
        type="button"
        class="rounded-md border border-theme-border bg-theme-background-elevated px-2 py-1 text-xs text-theme-text"
        @click="clearFilter"
      >
        Clear filter
      </button>
    </div>

    <LoadingIndicator ref="loadingIndicator" class="flex-1">
      <!-- Empty states -->
      <div v-if="!loading && !notes.length" class="flex flex-col items-center py-16 text-theme-text-very-muted">
        <p class="text-sm">No tasks notes yet</p>
        <p class="mt-1 text-xs">
          Create one with <b>New Note &gt; Tasks note</b>, or press <b>Tasks</b> on a note that has task lines.
        </p>
      </div>
      <p v-else-if="!loading && !hasVisible" class="py-10 text-center text-sm text-theme-text-very-muted">
        No tasks match. Change the filter or show done tasks.
      </p>

      <!-- Grouped by note -->
      <template v-if="layout === 'note'">
        <section
          v-for="note in visibleNotes"
          :key="note.title"
          class="mb-3 rounded-xl border border-theme-border bg-theme-background-elevated px-4 py-3"
        >
          <div class="mb-2 flex items-center gap-3">
            <router-link :to="{ name: 'note', params: { title: note.title } }" class="min-w-0 flex-1 truncate text-sm font-semibold text-theme-text hover:underline">
              <span v-if="folderOf(note.title)" class="font-normal text-theme-text-very-muted">{{ folderOf(note.title) }} / </span>{{ nameOf(note.title) }}
            </router-link>
            <span class="whitespace-nowrap text-xs text-theme-text-muted">{{ note.stats.done }} of {{ note.stats.total }} done</span>
            <div class="h-1.5 w-24 overflow-hidden rounded-full bg-theme-border">
              <div class="h-full bg-theme-brand" :style="{ width: percent(note.stats) + '%' }"></div>
            </div>
          </div>
          <template v-for="entry in note.entries" :key="entry.item.id">
            <div v-if="entry.kind === 'heading'" class="mb-1 mt-2 text-xs font-semibold uppercase tracking-wide text-theme-text-muted" :style="{ paddingLeft: (entry.item.level - 1) * 0.75 + 'rem' }">
              {{ entry.item.text }}
            </div>
            <div v-else class="py-0.5" :style="{ paddingLeft: entry.item.depth * 1.25 + 'rem' }">
              <TaskRow
                :task="entry.item"
                :today="today"
                :note-open="noteField === taskKey(note.title, entry.item)"
                :disabled="saving"
                @toggle="toggle(note.title, entry.item)"
                @cycle="cycle(note.title, entry.item)"
                @open-note="openNote(taskKey(note.title, entry.item))"
                @close-note="noteField = null"
                @save-note="(text) => saveNote(note.title, entry.item, text)"
              />
            </div>
          </template>
        </section>
      </template>

      <!-- One list, ordered by due date -->
      <template v-else>
        <div
          v-for="row in dueRows"
          :key="row.title + ':' + row.task.id"
          class="mb-1 rounded-lg border border-theme-border bg-theme-background-elevated px-3 py-2"
        >
          <TaskRow
            :task="row.task"
            :today="today"
            :note-open="noteField === taskKey(row.title, row.task)"
            :disabled="saving"
            @toggle="toggle(row.title, row.task)"
            @cycle="cycle(row.title, row.task)"
            @open-note="openNote(taskKey(row.title, row.task))"
            @close-note="noteField = null"
            @save-note="(text) => saveNote(row.title, row.task, text)"
          />
          <div class="ml-6 mt-0.5 text-xs text-theme-text-very-muted">
            <router-link :to="{ name: 'note', params: { title: row.title } }" class="hover:underline">{{ nameOf(row.title) }}</router-link>
            <span v-if="row.group"> › {{ row.group }}</span>
          </div>
        </div>
      </template>
    </LoadingIndicator>
  </div>
</template>

<script setup>
import { useToast } from "primevue/usetoast";
import { computed, nextTick, onMounted, ref, watch } from "vue";

import { apiErrorHandler, getTasksNotes, updateNote } from "../api.js";
import LoadingIndicator from "../components/LoadingIndicator.vue";
import TaskRow from "../components/TaskRow.vue";
import {
  STATUSES,
  addTaskNote,
  appendTask,
  appendTaskToGroup,
  cycleTaskLine,
  taskGroups,
  toggleTaskLine,
} from "../components/toastui/markdownTasks.js";
import { getToastOptions } from "../helpers.js";
import { dueList, loadTasksNotes, openCounts, parseTasksNote, visibleEntries } from "../myTasks.js";

const LAYOUTS = [
  { value: "note", label: "By note" },
  { value: "due", label: "By due date" },
];
const FILTER_FIELDS = [
  { key: "status", label: "Status", options: [["", "Any status"], ...STATUSES.map((s) => [s.v, s.label])] },
  { key: "priority", label: "Priority", options: [["", "Any priority"], ["high", "High"], ["med", "Medium"], ["low", "Low"], ["none", "No priority"]] },
  { key: "due", label: "Due", options: [["", "Any due date"], ["overdue", "Overdue"], ["today", "Today"], ["week", "Next 7 days"], ["none", "No due date"]] },
];
const STORAGE_KEY = "ft.myTasks";

// What was chosen last time on this page, kept in this browser.
function savedView() {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || "{}");
    return {
      layout: saved.layout === "due" ? "due" : "note",
      hideDone: saved.hideDone !== false,
      filter: { status: String(saved.filter?.status || ""), priority: String(saved.filter?.priority || ""), due: String(saved.filter?.due || "") },
    };
  } catch {
    return { layout: "note", hideDone: true, filter: { status: "", priority: "", due: "" } };
  }
}

const toast = useToast();
const loadingIndicator = ref(null);
const loading = ref(false);
const notes = ref([]);
const today = ref(new Date().toLocaleDateString("sv")); // YYYY-MM-DD
const initial = savedView();
const layout = ref(initial.layout);
const hideDone = ref(initial.hideDone);
const filter = ref(initial.filter);

watch([layout, hideDone, filter], () => {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ layout: layout.value, hideDone: hideDone.value, filter: filter.value }));
  } catch {
    // storage unavailable: the choice then lasts until the page is left
  }
}, { deep: true });

const filterActive = computed(() => !!(filter.value.status || filter.value.priority || filter.value.due));

const visibleNotes = computed(() =>
  notes.value
    .map((note) => ({ ...note, entries: visibleEntries(note, filter.value, today.value, hideDone.value) }))
    .filter((note) => note.entries.length),
);
const dueRows = computed(() => dueList(notes.value, filter.value, today.value, hideDone.value));
const hasVisible = computed(() => (layout.value === "note" ? visibleNotes.value.length > 0 : dueRows.value.length > 0));

const summary = computed(() => {
  if (!notes.value.length) return loading.value ? "Loading…" : "";
  const { open, overdue } = openCounts(notes.value, today.value);
  const noteCount = `${notes.value.length} tasks note${notes.value.length === 1 ? "" : "s"}`;
  return `${open} open task${open === 1 ? "" : "s"} in ${noteCount}${overdue ? ` · ${overdue} overdue` : ""}`;
});

function clearFilter() {
  filter.value = { status: "", priority: "", due: "" };
}

const nameOf = (title) => title.slice(title.lastIndexOf("/") + 1);
const folderOf = (title) => (title.includes("/") ? title.slice(0, title.lastIndexOf("/")) : "");
const percent = (stats) => (stats.total ? Math.round((stats.done / stats.total) * 100) : 0);

const taskKey = (title, task) => title + ":" + task.line;

// ── Changing tasks ──────────────────────────────────────────────────────────
// Every change is written to the note the task comes from, checked against the
// version this page loaded. If the note changed elsewhere, or the task is no
// longer where it was, nothing is written and the list is reloaded.
const saving = ref(false);
const noteField = ref(null); // taskKey of the task whose note field is open

async function change(title, build, done) {
  if (saving.value) return false;
  const note = notes.value.find((n) => n.title === title);
  if (!note) return false;
  saving.value = true;
  try {
    const newContent = build(note);
    if (!newContent) {
      toast.add(getToastOptions(`This task no longer matches '${nameOf(title)}'. The list was reloaded.`, "Not saved", "warn"));
      await load();
      return false;
    }
    const saved = await updateNote(title, title, newContent, note.lastModified);
    const updated = parseTasksNote({ title, content: newContent, lastModified: saved.lastModified });
    notes.value = notes.value.map((n) => (n.title === title && updated ? updated : n));
    if (done) toast.add(getToastOptions(done, "Success", "success"));
    return true;
  } catch (error) {
    if (error.response?.status === 412) {
      toast.add(getToastOptions(`'${nameOf(title)}' was changed elsewhere, so nothing was saved. The list was reloaded.`, "Not saved", "warn"));
      await load();
    } else {
      apiErrorHandler(error, toast);
    }
    return false;
  } finally {
    saving.value = false;
  }
}

const toggle = (title, task) => change(title, (n) => toggleTaskLine(n.content, n.bodyStart + task.line, task.src));
const cycle = (title, task) => change(title, (n) => cycleTaskLine(n.content, n.bodyStart + task.line, task.src));
const openNote = (key) => { noteField.value = noteField.value === key ? null : key; };
async function saveNote(title, task, text) {
  if (await change(title, (n) => addTaskNote(n.content, task.line, task.src, text))) noteField.value = null;
}

// ── Add a task to a note ────────────────────────────────────────────────────
const ADD_NOTE_KEY = "ft.myTasks.addNote";
const addTitle = ref("");
const addGroup = ref(""); // "" = end of note, else index into addGroups
const addText = ref("");
const addInput = ref(null);
const addGroups = computed(() => taskGroups(notes.value.find((n) => n.title === addTitle.value)?.items || []));

watch(notes, (list) => {
  if (list.some((n) => n.title === addTitle.value)) return;
  let remembered = "";
  try {
    remembered = localStorage.getItem(ADD_NOTE_KEY) || "";
  } catch {
    // storage unavailable: start with the first note
  }
  addTitle.value = list.some((n) => n.title === remembered) ? remembered : list[0]?.title || "";
});
watch(addTitle, (title) => {
  addGroup.value = "";
  try {
    localStorage.setItem(ADD_NOTE_KEY, title);
  } catch {
    // storage unavailable: the choice then lasts until the page is left
  }
});

async function addTask() {
  const text = addText.value;
  if (!text.trim() || !addTitle.value) return;
  const group = addGroup.value === "" ? null : addGroups.value[Number(addGroup.value)];
  const added = await change(
    addTitle.value,
    (n) => (group ? appendTaskToGroup(n.content, text, group.heading.line, group.heading.src) : appendTask(n.content, text)),
    `Task added to '${nameOf(addTitle.value)}' ✓`,
  );
  if (!added) return;
  addText.value = "";
  await nextTick();
  addInput.value?.focus();
}

async function load() {
  loading.value = true;
  loadingIndicator.value?.setLoading();
  try {
    today.value = new Date().toLocaleDateString("sv");
    notes.value = loadTasksNotes(await getTasksNotes());
    loadingIndicator.value?.setLoaded();
  } catch (error) {
    loadingIndicator.value?.setFailed();
    apiErrorHandler(error, toast);
  } finally {
    loading.value = false;
  }
}

onMounted(load);
</script>

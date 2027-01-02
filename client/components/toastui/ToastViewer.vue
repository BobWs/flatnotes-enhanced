<template>
  <div ref="viewerElement"></div>
</template>

<script setup>
import Viewer from "@toast-ui/editor/dist/toastui-editor-viewer";
import { createApp, defineAsyncComponent, h, onMounted, onUnmounted, reactive, ref, watch } from "vue";

import baseOptions from "./baseOptions.js";
import extendedAutolinks from "./extendedAutolinks.js";
import { loadCallouts, getCalloutIcon, getCalloutColor, hexToRgb } from "../../calloutStore.js";
import { loadHeaderColors, loadHighlightColors, loadQuoteStyle, hasAnyHeaderEnabled, headerColors } from "../../appearanceStore.js";
import { TASK_ICONS } from "../../taskIcons.js";
import { loadTaskIcons, getTaskIconColor, isTaskIconsEnabled } from "../../taskIconStore.js";
import { updateNote } from "../../api.js";
import { formatDateYmd } from "../../dateFormatter.js";
import { stripFrontmatter } from "../../frontmatter.js";
import { stripFrontmatterEnabled, loadFrontmatterPrefs } from "../../frontmatterStore.js";
import { findSpreadsheetBlocks, parseSpreadsheetJson, replaceSpreadsheetBlock } from "./markdownSpreadsheet.js";
import { findMarkdownTables, parseMarkdownTable, replaceMarkdownTable } from "./markdownTable.js";
import { addTaskNote, appendTask, appendTaskToGroup, cycleTaskLine, findTasksBody, isTasksNote, parseTasks, replaceTasksBody, taskGroups, taskMatches, taskStats, toggleTaskLine, STATUSES } from "./markdownTasks.js";
import { getCollapsedGroups, getHideDone, getQuickAddGroup, getTaskFilter, setCollapsedGroups, setHideDone, setQuickAddGroup, setTaskFilter } from "./tasksPrefs.js";

const props = defineProps({
  initialValue: String,
  created: { type: String, default: null },
  updated: { type: String, default: null },
  title: { type: String, default: null },
  folder: { type: String, default: null },
  tags: { type: Array, default: () => [] },
  // lastModified of the note being shown. Checkbox toggles are saved against
  // it so they cannot overwrite a change made elsewhere.
  lastModified: { type: Number, default: null },
  // Spreadsheets and tables are shown but cannot be edited (the preview popup).
  blocksReadonly: { type: Boolean, default: false },
});
const emit = defineEmits(["saved", "conflict"]);

const viewerElement = ref();
let viewerInstance = null;

function formatTagDisplay(tag) {
  if (!tag) return tag;
  return tag.split("/").join(" › ");
}

function formatTitleDisplay(title, folder) {
  if (!title) return title;
  if (!folder) return title;
  const folderPrefix = folder + "/";
  if (title.startsWith(folderPrefix)) {
    return title.substring(folderPrefix.length);
  }
  return title;
}

const variables = {
  title: formatTitleDisplay(props.title || "", props.folder || ""),
  created: props.created || "",
  updated: props.updated || "",
  folder: props.folder || "",
  tags: props.tags ? props.tags.map(formatTagDisplay).join(", ") : "",
};

let currentLastModified = props.lastModified;
watch(() => props.lastModified, (value) => {
  currentLastModified = value;
});

watch([() => props.title, () => props.created, () => props.updated, () => props.folder, () => props.tags], () => {
  variables.title = formatTitleDisplay(props.title || "", props.folder || "");
  variables.created = props.created || "";
  variables.updated = props.updated || "";
  variables.folder = props.folder || "";
  variables.tags = props.tags ? props.tags.map(formatTagDisplay).join(", ") : "";
  
  window.__flatnotes_variables = variables;
  
  if (viewerInstance) {
    const incoming = props.initialValue || '';
    // Skip re-render when the incoming content is exactly what we just saved.
    // This avoids a flash + unnecessary DOM rebuild after a checkbox toggle.
    if (incoming !== currentMarkdown) {
      currentMarkdown = incoming;
      viewerInstance.setMarkdown(displayMarkdown(incoming));
    }
    // Re-run post-processors (also re-binds checkboxes after any re-render)
    setTimeout(runPostProcessors, 50);
  }
});

const SVG_NS = "http://www.w3.org/2000/svg";

// Builds an <svg><path/></svg> icon without parsing markup, so path data and
// fill colours (which can come from settings) are only ever attribute values.
function createSvgIcon(pathData, attrs = {}) {
  const svg = document.createElementNS(SVG_NS, "svg");
  svg.setAttribute("viewBox", "0 0 24 24");
  Object.entries(attrs).forEach(([name, value]) => svg.setAttribute(name, value));
  const path = document.createElementNS(SVG_NS, "path");
  path.setAttribute("d", pathData);
  svg.appendChild(path);
  return svg;
}

// ── Post-processors ──────────────────────────────────────────────────────────
// Runs after every render. Each step must be safe to run again on a DOM it has
// already processed (the watcher re-runs them after a save without re-rendering).
function runPostProcessors() {
  const el = viewerElement.value;
  if (!el) return;
  applyCustomHeadersAttr(el);
  processSpreadsheets(el);
  processTables(el);
  processCallouts(el);
  processDocumentLinks(el);
  processTaskIcons(el);
  processTasksNote(el);
  processCollapsibleGroups(el, props.title || '');
  processCheckboxes(el);
  processCopyButtons(el);
}

// ── Spreadsheet blocks ───────────────────────────────────────────────────────
// A ```spreadsheet fence renders as a plain <pre>. Each <pre> whose text equals
// the body of the next unclaimed spreadsheet block in the note is replaced by a
// live SpreadsheetBlock. Saving rewrites that block (found by its position among
// the note's spreadsheet blocks) and sends the note with expectedLastModified,
// exactly like a checkbox toggle.

const SpreadsheetBlock = defineAsyncComponent({
  loader: () => import("./SpreadsheetBlock.vue"),
  errorComponent: {
    render: () => h("div", { class: "ft-spreadsheet-error" }, "The spreadsheet viewer could not be loaded."),
  },
});

// One entry per mounted sheet: { app, host, state, index, body }
const spreadsheetInstances = [];

function unmountSpreadsheets(onlyDetached) {
  for (let i = spreadsheetInstances.length - 1; i >= 0; i--) {
    const inst = spreadsheetInstances[i];
    if (onlyDetached && inst.host.isConnected) continue;
    try { inst.app.unmount(); } catch { /* already gone */ }
    spreadsheetInstances.splice(i, 1);
  }
}

function processSpreadsheets(el) {
  unmountSpreadsheets(true);

  const markdown = currentMarkdown || props.initialValue || '';
  if (!markdown.includes('spreadsheet')) return;
  const blocks = findSpreadsheetBlocks(markdown);
  if (blocks.length === 0) return;

  const claimed = new Set(spreadsheetInstances.map((inst) => inst.index));
  let cursor = 0;
  for (const pre of el.querySelectorAll('pre')) {
    const text = (pre.querySelector('code') ?? pre).textContent.trim();
    let index = -1;
    for (let i = cursor; i < blocks.length; i++) {
      if (!claimed.has(i) && blocks[i].body.trim() === text) { index = i; break; }
    }
    if (index === -1) continue;
    cursor = index + 1;

    const data = parseSpreadsheetJson(blocks[index].body);
    if (!data) {
      // Never replace a block we cannot read; leave it as text so it can be fixed.
      if (!pre.dataset.ftSheetError) {
        pre.dataset.ftSheetError = '1';
        const warning = document.createElement('div');
        warning.className = 'ft-spreadsheet-error';
        warning.textContent = 'This spreadsheet block is not valid JSON, so it is shown as text. Edit the note to fix it.';
        pre.before(warning);
      }
      continue;
    }
    mountSpreadsheet(pre, index, blocks[index].body, data);
  }
}

function mountSpreadsheet(pre, index, body, data) {
  const host = document.createElement('div');
  host.className = 'ft-spreadsheet-host';
  pre.replaceWith(host);

  const editable = !!props.title && !props.blocksReadonly;
  const state = reactive({ data, onSave: null });
  const inst = { app: null, host, state, index, body };
  if (editable) state.onSave = (payload) => saveSpreadsheet(inst, payload);

  // A reactive state object lets a save push the stored data back in without remounting.
  inst.app = createApp({
    render: () => h(SpreadsheetBlock, { data: state.data, editable, onSave: state.onSave }),
  });
  inst.app.mount(host);
  spreadsheetInstances.push(inst);
}

// Writes the whole note, checked against the version this viewer last saw or
// loaded. Shared by spreadsheet and table saves. On a 412 the viewer emits
// `conflict` with the attempted markdown (see Note.vue) and the thrown error is
// flagged with `conflict: true`.
async function persistMarkdown(newMarkdown, what) {
  if (isSaving) throw new Error('Another save is still in progress. Try again in a moment.');
  isSaving = true;
  viewerElement.value && viewerElement.value.classList.add('fn-saving');
  try {
    const saved = await updateNote(props.title, props.title, newMarkdown, currentLastModified ?? undefined);
    currentMarkdown = newMarkdown;
    currentLastModified = saved.lastModified;
    return saved;
  } catch (error) {
    if (error.response?.status === 412) {
      emit("conflict", newMarkdown);
      const conflict = new Error('The note was changed elsewhere, so nothing was saved. Choose how to resolve it in the dialog.');
      conflict.conflict = true;
      throw conflict;
    }
    throw new Error(`The ${what} could not be saved. Check the connection and try again.`);
  } finally {
    isSaving = false;
    viewerElement.value && viewerElement.value.classList.remove('fn-saving');
  }
}

async function saveSpreadsheet(inst, { data, block }) {
  const markdown = currentMarkdown || props.initialValue || '';
  const newMarkdown = replaceSpreadsheetBlock(markdown, inst.index, block, inst.body);
  if (newMarkdown === null) {
    throw new Error('This spreadsheet no longer matches the note. Reload the note and try again.');
  }
  const saved = await persistMarkdown(newMarkdown, 'spreadsheet');
  inst.body = findSpreadsheetBlocks(newMarkdown)[inst.index].body;
  inst.state.data = data;
  emit("saved", saved);
}

// ── Markdown tables ──────────────────────────────────────────────────────────
// Every rendered <table> (not those inside a spreadsheet block) gets an "Edit
// table" button, provided the number of rendered tables equals the number of
// tables found in the markdown; otherwise the mapping is ambiguous and the
// buttons are left out. The editor opens in a modal and saves through
// persistMarkdown.

const TableEditorModal = defineAsyncComponent({
  loader: () => import("./TableEditorModal.vue"),
  errorComponent: {
    render: () => h("div", { class: "ft-spreadsheet-error" }, "The table editor could not be loaded."),
  },
});

let tableEditor = null; // { app, host }

function closeTableEditor() {
  if (!tableEditor) return;
  tableEditor.app.unmount();
  tableEditor.host.remove();
  tableEditor = null;
}

function processTables(el) {
  if (!props.title || props.blocksReadonly) return;
  const tables = Array.from(el.querySelectorAll('table')).filter(
    (t) => !t.closest('.ft-spreadsheet-host, pre')
  );
  if (tables.length === 0) return;
  const found = findMarkdownTables(currentMarkdown || props.initialValue || '');
  if (found.length !== tables.length) return;

  tables.forEach((table, index) => {
    if (table.parentElement?.classList.contains('ft-table-wrap')) return;
    const wrap = document.createElement('div');
    wrap.className = 'ft-table-wrap';
    table.parentNode.insertBefore(wrap, table);
    wrap.appendChild(table);
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'ft-table-edit';
    button.textContent = '✏️ Edit table';
    button.title = 'Edit this table';
    button.addEventListener('click', () => openTableEditor(index));
    wrap.appendChild(button);
  });
}

function openTableEditor(index) {
  if (tableEditor) return;
  const target = findMarkdownTables(currentMarkdown || props.initialValue || '')[index];
  if (!target) return;
  const state = reactive({ table: parseMarkdownTable(target.text), saving: false, error: '' });
  const host = document.createElement('div');
  document.body.appendChild(host);
  const app = createApp({
    render: () =>
      h(TableEditorModal, {
        table: state.table,
        saving: state.saving,
        error: state.error,
        onSave: (data) => saveTable(index, target.text, state, data),
        onClose: closeTableEditor,
      }),
  });
  app.mount(host);
  tableEditor = { app, host };
}

async function saveTable(index, expectedText, state, data) {
  state.error = '';
  const newMarkdown = replaceMarkdownTable(currentMarkdown || props.initialValue || '', index, data, expectedText);
  if (newMarkdown === null) {
    state.error = 'This table no longer matches the note. Close the editor and reload the note.';
    return;
  }
  state.saving = true;
  try {
    const saved = await persistMarkdown(newMarkdown, 'table');
    closeTableEditor();
    // persistMarkdown already recorded the new content, so the content watcher
    // would skip its re-render: redraw the viewer from the saved markdown here.
    viewerInstance.setMarkdown(displayMarkdown(newMarkdown));
    setTimeout(runPostProcessors, 50);
    emit("saved", saved);
  } catch (error) {
    if (error.conflict) closeTableEditor(); // the conflict dialog carries the attempted content
    else state.error = error.message;
  } finally {
    state.saving = false;
  }
}

function processCallouts(el) {
  const blockquotes = el.querySelectorAll("blockquote");
  blockquotes.forEach((bq) => {
    const firstP = bq.querySelector("p");
    if (!firstP) return;
    const firstText = firstP.textContent || "";
    const match = firstText.match(/^\[!([^\]]+)\]\s*(.*)$/);
    if (!match) return;

    const calloutType = match[1].trim().toLowerCase();
    const titleText = match[2].trim() ||
      (calloutType.charAt(0).toUpperCase() + calloutType.slice(1).replace(/-/g, " "));

    const iconPath = getCalloutIcon(calloutType);
    const color = getCalloutColor(calloutType);
    const rgbVal = hexToRgb(color);

    const calloutDiv = document.createElement("div");
    calloutDiv.className = "callout";
    calloutDiv.dataset.callout = calloutType;
    calloutDiv.style.setProperty("--callout-color", rgbVal);

    const titleDiv = document.createElement("div");
    titleDiv.className = "callout-title";
    const titleInner = document.createElement("span");
    titleInner.className = "callout-title-inner";
    titleInner.textContent = titleText;
    titleDiv.append(createSvgIcon(iconPath, { class: "callout-icon" }), titleInner);
    calloutDiv.appendChild(titleDiv);

    const bodyParagraphs = Array.from(bq.querySelectorAll("p")).slice(1);
    if (bodyParagraphs.length > 0) {
      const bodyDiv = document.createElement("div");
      bodyDiv.className = "callout-content";
      bodyParagraphs.forEach((p) => { bodyDiv.appendChild(p.cloneNode(true)); });
      calloutDiv.appendChild(bodyDiv);
    }

    bq.replaceWith(calloutDiv);
  });
}

function processDocumentLinks(el) {
  const imgs = el.querySelectorAll("img");

  // Image extensions that should stay as <img> — never convert these to cards
  const IMAGE_EXTS = new Set([
    'jpg','jpeg','png','gif','webp','svg','bmp','ico','avif','tiff','tif'
  ]);

  const PREVIEW_ICON_PATH = "M12,9A3,3 0 0,0 9,12A3,3 0 0,0 12,15A3,3 0 0,0 15,12A3,3 0 0,0 12,9M12,17A5,5 0 0,1 7,12A5,5 0 0,1 12,7A5,5 0 0,1 17,12A5,5 0 0,1 12,17M12,4.5C7,4.5 2.73,7.61 1,12C2.73,16.39 7,19.5 12,19.5C17,19.5 21.27,16.39 23,12C21.27,7.61 17,4.5 12,4.5Z";
  const DOWNLOAD_ICON_PATH = "M5,20H19V18H5M19,9H15V3H9V9H5L12,16L19,9Z";

  // Extensions that get a card with a Preview button (browser can open these inline)
  const PREVIEW_EXTS = new Set(['pdf', 'txt', 'rtf', 'json', 'xml', 'html', 'htm']);

  // Colour per file category — used for the icon background
  const colorMap = {
    // Documents
    'pdf': '#EF4444', 'doc': '#2B5797', 'docx': '#2B5797', 'odt': '#2B5797',
    // Spreadsheets
    'xls': '#217346', 'xlsx': '#217346', 'ods': '#217346', 'csv': '#217346',
    // Presentations
    'ppt': '#D04423', 'pptx': '#D04423', 'odp': '#D04423',
    // Apple iWork
    'numbers': '#FFA500', 'pages': '#FFA500', 'key': '#FFA500',
    // Plain text / markup
    'txt': '#6B7280', 'rtf': '#6B7280',
    // Structured web
    'html': '#3B82F6', 'htm': '#3B82F6',
    // Structured data
    'json': '#F59E0B', 'yaml': '#F59E0B', 'yml': '#F59E0B', 'xml': '#F59E0B', 'toml': '#F59E0B',
    // Archives
    'zip': '#8B5CF6', 'gz': '#8B5CF6', 'tar': '#8B5CF6', '7z': '#8B5CF6', 'rar': '#8B5CF6', 'bz2': '#8B5CF6', 'xz': '#8B5CF6',
    // Code
    'js': '#3776AB', 'ts': '#3776AB', 'py': '#3776AB', 'sh': '#3776AB', 'rb': '#3776AB', 'php': '#3776AB', 'vue': '#3776AB',
    // Audio
    'mp3': '#EC4899', 'm3u': '#EC4899', 'm4a': '#EC4899', 'ogg': '#EC4899', 'wav': '#EC4899', 'flac': '#EC4899', 'aac': '#EC4899',
    // Video
    'mp4': '#F97316', 'mkv': '#F97316', 'mov': '#F97316', 'avi': '#F97316', 'webm': '#F97316',
    // Fonts
    'ttf': '#6B7280', 'otf': '#6B7280', 'woff': '#6B7280',
  };

  // SVG icon paths per category — used inside the icon background circle
  const iconPaths = {
    // Generic document / file
    file:  'M14,2H6A2,2 0 0,0 4,4V20A2,2 0 0,0 6,22H18A2,2 0 0,0 20,20V8L14,2M18,20H6V4H13V9H18V20Z',
    
    // Archive / zip
    zip:   'M14,17H12V15H10V13H12V11H10V9H12V7H10V5H12V3H6A2,2 0 0,0 4,5V19A2,2 0 0,0 6,21H18A2,2 0 0,0 20,19V9L14,3V5H16V7H14V9H16V11H14V13H16V15H14V17M14,17',
    
    // Music note
    audio: 'M21,3V15.5A3.5,3.5 0 0,1 17.5,19A3.5,3.5 0 0,1 14,15.5A3.5,3.5 0 0,1 17.5,12C18.04,12 18.55,12.12 19,12.34V6.47L9,8.6V17.5A3.5,3.5 0 0,1 5.5,21A3.5,3.5 0 0,1 2,17.5A3.5,3.5 0 0,1 5.5,14C6.04,14 6.55,14.12 7,14.34V6L21,3Z',
    
    // Video camera
    video: 'M17,10.5V7A1,1 0 0,0 16,6H4A1,1 0 0,0 3,7V17A1,1 0 0,0 4,18H16A1,1 0 0,0 17,17V13.5L21,17.5V6.5L17,10.5Z',
    
    // Code files (angle brackets / braces)
    code:  'M8,3L16,3L20,7L20,21L4,21L4,7L8,3M8,5L6,7L6,19L18,19L18,9L14,9L14,5L8,5M9,11L7,13L9,15M13,11L15,13L13,15',
    
    // Web files (globe)
    web:   'M12,2A10,10 0 0,1 22,12A10,10 0 0,1 12,22A10,10 0 0,1 2,12A10,10 0 0,1 12,2M12,4A8,8 0 0,0 4,12C4,14 4.8,15.8 6.1,17.1C7.1,15.6 8.6,14.5 10.3,14C9.5,13.2 9,12.2 9,11C9,9.6 9.8,8.4 10.8,7.6C10.3,6.9 9.5,6.3 8.6,6C9.6,5.1 10.8,4.5 12,4.3V5C12,6.1 11.1,7 10,7H9V9C9,9.6 8.6,10 8,10H6V12H8C8.6,12 9,12.4 9,13V15H11C11.6,15 12,15.4 12,16V18H14V16.9C14,15.7 14.9,14.8 16.1,14.8C16.8,14.8 17.5,15.2 17.8,15.9C18.7,14.8 19.2,13.5 19.2,12.1C19.2,10.6 18.7,9.2 17.8,8.1L17,9H15V7H13V5.3C14.2,5.5 15.4,6.1 16.4,7Z',
    
    // Data files (database cylinder)
    data:  'M12,2C8.13,2 5,4.69 5,8C5,11.31 8.13,14 12,14C15.87,14 19,11.31 19,8C19,4.69 15.87,2 12,2M12,4C14.21,4 16,5.79 16,8C16,10.21 14.21,12 12,12C9.79,12 8,10.21 8,8C8,5.79 9.79,4 12,4M5,16V19C5,22.31 8.13,25 12,25C15.87,25 19,22.31 19,19V16C17.5,17.6 14.9,18.5 12,18.5C9.1,18.5 6.5,17.6 5,16M7,19.5C7,17.6 9.2,16 12,16C14.8,16 17,17.6 17,19.5C17,21.4 14.8,23 12,23C9.2,23 7,21.4 7,19.5Z',
    
    // Spreadsheet (grid/chart)
    spreadsheet: 'M4,2H20A2,2 0 0,1 22,4V20A2,2 0 0,1 20,22H4A2,2 0 0,1 2,20V4A2,2 0 0,1 4,2M4,4V8H20V4H4M4,20H20V10H4V20M6,12H8V14H6V12M6,16H8V18H6V16M10,12H18V14H10V12M10,16H15V18H10V16Z',
    
    // Presentation (slides/chart)
    presentation: 'M8,4H16V2H8V4M18,8H20V18H18V8M4,8H6V18H4V8M2,20H22V22H2V20M12,4C15.3,4 18,6.7 18,10V18H6V10C6,6.7 8.7,4 12,4M12,6C9.8,6 8,7.8 8,10V16H16V10C16,7.8 14.2,6 12,6Z',
    
    // Text file
    text: 'M4,4H20V20H4V4M6,6V18H18V6H6M8,8H16V10H8V8M8,12H14V14H8V12M8,16H12V18H8V16Z',
    
    // Apple iWork
    iwork: 'M12,2C6.48,2 2,6.48 2,12C2,17.52 6.48,22 12,22C17.52,22 22,17.52 22,12C22,6.48 17.52,2 12,2M12,4C16.41,4 20,7.59 20,12C20,16.41 16.41,20 12,20C7.59,20 4,16.41 4,12C4,7.59 7.59,4 12,4M11,7V9H9V11H11V13H9V15H11V17H13V15H15V13H13V11H15V9H13V7H11Z',
    
    // Font file
    font: 'M9.5,7L8.9,5H6L10,18H12L16,5H13.1L12.5,7H9.5M10.5,9H11.5L13,14H9L10.5,9Z',   
  };

  function getIconPath(ext) {
    const archiveExts      = ['zip', 'gz', 'tar', '7z', 'rar', 'bz2', 'xz'];
    const audioExts        = ['mp3', 'm3u', 'm4a', 'ogg', 'wav', 'flac', 'aac'];
    const videoExts        = ['mp4', 'mkv', 'mov', 'avi', 'webm'];
    const codeExts         = ['js', 'ts', 'py', 'sh', 'rb', 'php', 'vue'];
    const webExts          = ['html', 'htm'];
    const dataExts         = ['json', 'yaml', 'yml', 'xml', 'toml'];
    const presentationExts = ['ppt', 'pptx', 'odp'];
    const spreadsheetExts  = ['xls', 'xlsx', 'ods', 'csv'];
    const iworkExts        = ['numbers', 'pages', 'key'];
    const fontExts         = ['ttf', 'otf', 'woff'];
    const textExts         = ['txt', 'rtf',];
    const docExts          = ['doc', 'docx', 'odt'];

    if (archiveExts.includes(ext))      return iconPaths.zip;
    if (audioExts.includes(ext))        return iconPaths.audio;
    if (videoExts.includes(ext))        return iconPaths.video;
    if (codeExts.includes(ext))         return iconPaths.code;
    if (webExts.includes(ext))          return iconPaths.web;
    if (dataExts.includes(ext))         return iconPaths.data;
    if (spreadsheetExts.includes(ext))  return iconPaths.spreadsheet;
    if (presentationExts.includes(ext)) return iconPaths.presentation;
    if (iworkExts.includes(ext))        return iconPaths.iwork;
    if (fontExts.includes(ext))         return iconPaths.font;
    if (textExts.includes(ext))         return iconPaths.text;
    if (docExts.includes(ext))          return iconPaths.file;  // Document files use generic file icon
    
    return iconPaths.file;  // Default fallback
  }

  imgs.forEach((img) => {
    const src = img.getAttribute("src") || "";
    const srcLower = src.toLowerCase();
    // Match both relative ("attachments/file.ext") and absolute ("/attachments/file.ext") URLs,
    // case-insensitively (some systems or migrations may produce /Attachments/… paths).
    if (!srcLower.includes('attachments/')) return;
    // Exclude actual external URLs that happen to contain the word "attachments"
    if (src.startsWith('http') && !srcLower.includes('/attachments/')) return;
    // Only http(s) targets (relative URLs resolve against the page base) may
    // become links; javascript:, data: and similar schemes are left alone.
    let target;
    try { target = new URL(src, document.baseURI); } catch { return; }
    if (target.protocol !== 'http:' && target.protocol !== 'https:') return;

    // Always lowercase the extension for all subsequent Set/map lookups.
    const rawExt = src.split('.').pop().split('?')[0].toLowerCase();
    // Leave actual images as <img> tags
    if (IMAGE_EXTS.has(rawExt)) return;

    const filename = decodeURIComponent(src.split("/").pop().split('?')[0]);
    const bgColor  = colorMap[rawExt] || '#6B7280';
    const iconPath = getIconPath(rawExt);
    const canPreview = PREVIEW_EXTS.has(rawExt);

    const iconBox = document.createElement("div");
    iconBox.className = "pdf-attachment-icon";
    iconBox.style.background = bgColor;
    iconBox.appendChild(createSvgIcon(iconPath));

    const nameSpan = document.createElement("span");
    nameSpan.className = "pdf-attachment-name";
    nameSpan.title = filename;
    nameSpan.textContent = filename;

    const button = document.createElement("a");
    button.className = "pdf-preview-btn";
    button.setAttribute("href", src);
    if (canPreview) {
      button.target = "_blank";
      button.rel = "noopener";
      button.title = "Preview in new tab";
      button.append(createSvgIcon(PREVIEW_ICON_PATH), "Preview");
    } else {
      button.setAttribute("download", "");
      button.title = `Download ${filename}`;
      button.append(createSvgIcon(DOWNLOAD_ICON_PATH), "Download");
    }

    const card = document.createElement("div");
    card.className = "pdf-attachment-card";
    card.append(iconBox, nameSpan, button);

    img.replaceWith(card);
  });
}

// ── Tasks notes ──────────────────────────────────────────────────────────────
// A note whose frontmatter says `type: tasks` gets a progress bar, an "Edit
// tasks" button (modal, saved like the table editor), priority and due chips,
// and clickable checkboxes. The task lines are found by markdownTasks.js, which
// knows about fenced code, so the n-th task shown is the n-th task parsed (the
// checkboxes are left out when the two counts differ).

const TaskEditorModal = defineAsyncComponent({
  loader: () => import("./TaskEditorModal.vue"),
  errorComponent: {
    render: () => h("div", { class: "ft-spreadsheet-error" }, "The task editor could not be loaded."),
  },
});

let tasksEditor = null; // { app, host }

function closeTasksEditor() {
  if (!tasksEditor) return;
  tasksEditor.app.unmount();
  tasksEditor.host.remove();
  tasksEditor = null;
  // "Hide done" may have been changed in the editor
  if (viewerElement.value) processTasksNote(viewerElement.value);
}

function openTasksEditor() {
  if (tasksEditor) return;
  const body = findTasksBody(currentMarkdown || props.initialValue || '');
  const state = reactive({ tasks: parseTasks(body.text), saving: false, error: '' });
  const host = document.createElement('div');
  document.body.appendChild(host);
  const app = createApp({
    render: () =>
      h(TaskEditorModal, {
        tasks: state.tasks,
        noteKey: props.title,
        saving: state.saving,
        error: state.error,
        onSave: (data) => saveTasks(body.text, state, data),
        onClose: closeTasksEditor,
      }),
  });
  app.mount(host);
  tasksEditor = { app, host };
}

async function saveTasks(expectedText, state, data) {
  state.error = '';
  const newMarkdown = replaceTasksBody(currentMarkdown || props.initialValue || '', data, expectedText);
  if (newMarkdown === null) {
    state.error = 'These tasks no longer match the note. Close the editor and reload the note.';
    return;
  }
  state.saving = true;
  try {
    const saved = await persistMarkdown(newMarkdown, 'tasks');
    closeTasksEditor();
    viewerInstance.setMarkdown(displayMarkdown(newMarkdown));
    setTimeout(runPostProcessors, 50);
    emit("saved", saved);
  } catch (error) {
    if (error.conflict) closeTasksEditor();
    else state.error = error.message;
  } finally {
    state.saving = false;
  }
}

// Statuses the viewer draws as a task (a checkbox or one of the custom icons).
const RENDERED_TASK_STATUS = new Set([' ', 'x', 'X', ...TASK_ICONS.map((i) => i.marker)]);

function renderedTasks(markdown) {
  const body = findTasksBody(markdown);
  const tasks = parseTasks(body.text).items.filter((it) => it.type === 'task' && RENDERED_TASK_STATUS.has(it.status));
  return { body, tasks };
}

function showTasksMessage(text) {
  const bar = viewerElement.value?.querySelector('.ft-tasks-bar');
  if (!bar) return;
  bar.querySelector('.ft-tasks-msg')?.remove();
  const msg = document.createElement('span');
  msg.className = 'ft-tasks-msg';
  msg.setAttribute('role', 'alert');
  msg.textContent = text;
  bar.appendChild(msg);
  setTimeout(() => msg.remove(), 5000);
}

// Saves a changed note from the rendered tasks view, checked against the version
// this viewer last saw (a change made elsewhere shows the conflict dialog).
async function commitTasksMarkdown(newMarkdown, label) {
  try {
    const saved = await persistMarkdown(newMarkdown, label);
    viewerInstance.setMarkdown(displayMarkdown(newMarkdown));
    setTimeout(runPostProcessors, 50);
    emit("saved", saved);
    return true;
  } catch (error) {
    if (!error.conflict) showTasksMessage(error.message);
    return false;
  }
}

// Ticks or unticks the index-th task of the note (or, with cycle, moves it to its
// next status) and saves.
async function changeTaskAt(index, cycle = false) {
  const markdown = currentMarkdown || props.initialValue || '';
  const { body, tasks } = renderedTasks(markdown);
  const task = tasks[index];
  const change = cycle ? cycleTaskLine : toggleTaskLine;
  const newMarkdown = task && change(markdown, body.startLine + task.line, task.src);
  if (!newMarkdown) {
    showTasksMessage('This task no longer matches the note. Reload the note and try again.');
    return;
  }
  await commitTasksMarkdown(newMarkdown, 'task');
}

// Adds a task from the quick-add field at the end of the tasks bar.
async function quickAddTask(input, select, groups) {
  if (!input.value.trim()) return;
  const markdown = currentMarkdown || props.initialValue || '';
  const group = select && select.value !== '' ? groups[Number(select.value)] : null;
  const newMarkdown = group
    ? appendTaskToGroup(markdown, input.value, group.heading.line, group.heading.src)
    : appendTask(markdown, input.value);
  if (!newMarkdown) {
    showTasksMessage('This group no longer matches the note. Reload the note and try again.');
    return;
  }
  input.disabled = true;
  if (await commitTasksMarkdown(newMarkdown, 'task')) {
    // the note is drawn again shortly after saving; keep typing in the new field
    setTimeout(() => viewerElement.value?.querySelector('.ft-tasks-add-input')?.focus(), 200);
  } else {
    input.disabled = false;
  }
}

// The drawn tasks of the note, in note order.
function taskListItems(contents) {
  return Array.from(contents.querySelectorAll('li.task-list-item, li.task-custom'))
    .filter((li) => !li.closest('pre, .ft-spreadsheet-host'));
}

function bindTaskToggles(contents, markdown) {
  const items = taskListItems(contents);
  if (items.length !== renderedTasks(markdown).tasks.length) return;
  items.forEach((li, index) => {
    let target;
    if (li.classList.contains('task-custom')) {
      target = li.querySelector('.task-custom-icon');
      if (!target || target.dataset.ftBound) return;
      target.dataset.ftBound = '1';
      target.classList.add('ft-task-icon-hit');
      target.tabIndex = 0;
    } else {
      li.querySelector(':scope > .ft-task-hit')?.remove();
      target = document.createElement('button');
      target.type = 'button';
      target.className = 'ft-task-hit';
      li.prepend(target);
    }
    target.setAttribute('role', 'checkbox');
    target.setAttribute('aria-checked', String(li.classList.contains('checked')));
    target.setAttribute('aria-label', 'Toggle task');
    // Click or Space/Enter ticks; with Shift (or a long press on a touch screen)
    // the task moves to its next status instead.
    let pressTimer = null;
    let longPressed = false;
    const endPress = () => { clearTimeout(pressTimer); pressTimer = null; };
    target.addEventListener('pointerdown', (e) => {
      if (e.pointerType !== 'touch') return;
      longPressed = false;
      pressTimer = setTimeout(() => { longPressed = true; changeTaskAt(index, true); }, 500);
    });
    ['pointerup', 'pointercancel', 'pointerleave'].forEach((type) => target.addEventListener(type, endPress));
    target.addEventListener('contextmenu', (e) => { if (e.pointerType === 'touch' || longPressed) e.preventDefault(); });
    target.addEventListener('click', (e) => {
      e.preventDefault();
      e.stopPropagation();
      if (longPressed) { longPressed = false; return; }
      changeTaskAt(index, e.shiftKey);
    });
    target.addEventListener('keydown', (e) => {
      if (e.key !== ' ' && e.key !== 'Enter') return;
      e.preventDefault();
      changeTaskAt(index, e.shiftKey);
    });
  });
}

const META_PRIORITY = /(^|\s)!(high|med|low)(?=\s|$)/i;
const META_DUE = /(^|\s)due:(\d{4}-\d{2}-\d{2})(?=\s|$)/;

// Hides finished tasks that have no open subtask left; returns how many were hidden.
function applyHideDone(contents, hide) {
  contents.querySelectorAll('.ft-task-hidden').forEach((li) => li.classList.remove('ft-task-hidden'));
  if (!hide) return 0;
  let hidden = 0;
  contents.querySelectorAll('li.task-list-item.checked').forEach((li) => {
    if (li.querySelector('li.task-list-item:not(.checked), li.task-custom:not([data-task-icon="-"])')) return;
    li.classList.add('ft-task-hidden');
    hidden++;
  });
  return hidden;
}

// Lines typed under a task are drawn after a line break in the task's own
// paragraph. Wrapping them in a span lets them be shown in a softer colour
// than the task line; the wrapper is rebuilt on every pass, never doubled.
function markTaskNoteText(contents) {
  contents.querySelectorAll('.ft-task-note-text').forEach((span) => span.replaceWith(...span.childNodes));
  contents.querySelectorAll('li.task-list-item > p').forEach((p) => {
    const br = p.querySelector(':scope > br');
    if (!br || !br.nextSibling) return;
    const span = document.createElement('span');
    span.className = 'ft-task-note-text';
    while (br.nextSibling) span.appendChild(br.nextSibling);
    p.appendChild(span);
  });
}

function processTasksNote(el) {
  el.querySelectorAll('.ft-tasks-bar, .ft-tasks-add, .ft-tasks-filter, .ft-task-note-btn, .ft-task-note-form').forEach((node) => node.remove());
  const markdown = currentMarkdown || props.initialValue || '';
  const contents = el.querySelector('.toastui-editor-contents');
  if (!contents || !isTasksNote(markdown)) return;
  contents.classList.add('ft-tasks-note');
  markTaskNoteText(contents);

  const { total, done } = taskStats(renderedTasks(markdown).tasks);
  const bar = document.createElement('div');
  bar.className = 'ft-tasks-bar';
  const label = document.createElement('span');
  label.className = 'ft-tasks-label';
  label.textContent = `${done} of ${total} done`;
  const track = document.createElement('div');
  track.className = 'ft-tasks-track';
  const fill = document.createElement('div');
  fill.className = 'ft-tasks-fill';
  fill.style.width = (total ? Math.round((done / total) * 100) : 0) + '%';
  track.appendChild(fill);
  bar.append(label, track);
  if (props.title && !props.blocksReadonly) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'ft-tasks-edit';
    button.textContent = '✏️ Edit tasks';
    button.addEventListener('click', openTasksEditor);
    bar.appendChild(button);
    bindTaskToggles(contents, markdown);
  }
  contents.prepend(bar);
  let noteTargets = null; // drawn task -> parsed task, for the note buttons
  if (props.title && !props.blocksReadonly) {
    const drawn = taskListItems(contents);
    const parsed = renderedTasks(markdown).tasks;
    if (drawn.length === parsed.length) noteTargets = new Map(drawn.map((li, i) => [li, parsed[i]]));
    const form = document.createElement('form');
    form.className = 'ft-tasks-add';
    const input = document.createElement('input');
    input.type = 'text';
    input.className = 'ft-tasks-add-input';
    input.placeholder = 'Add a task… (e.g. Call Sam !high due:2027-01-15)';
    input.setAttribute('aria-label', 'Add a task');
    const groups = taskGroups(parseTasks(findTasksBody(markdown).text).items);
    const keys = groupKeys(groups);
    let select = null;
    if (groups.length) {
      select = document.createElement('select');
      select.className = 'ft-tasks-add-group';
      select.setAttribute('aria-label', 'Add to group');
      select.add(new Option('End of note', ''));
      groups.forEach((g, i) => select.add(new Option('\u2007'.repeat(g.heading.level - 1) + g.heading.text, String(i))));
      const saved = keys.indexOf(getQuickAddGroup(props.title));
      select.value = saved >= 0 ? String(saved) : '';
      select.addEventListener('change', () => setQuickAddGroup(props.title, select.value === '' ? '' : keys[Number(select.value)]));
      form.appendChild(select);
    }
    form.appendChild(input);
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      quickAddTask(input, select, groups);
    });
    bar.after(form);
  }
  decorateTaskMeta(contents, noteTargets);
  decorateGroups(contents, markdown);
  addTaskFilter(contents, markdown, contents.querySelector('.ft-tasks-add') || bar);

  if (done) {
    const toggle = document.createElement('button');
    toggle.type = 'button';
    toggle.className = 'ft-tasks-edit';
    let hide = getHideDone(props.title);
    const refresh = () => {
      const hidden = applyHideDone(contents, hide);
      toggle.textContent = hide ? `Show done${hidden ? ` (${hidden})` : ''}` : 'Hide done';
    };
    toggle.addEventListener('click', () => {
      hide = !hide;
      setHideDone(props.title, hide);
      refresh();
    });
    bar.insertBefore(toggle, bar.querySelector('.ft-tasks-edit'));
    refresh();
  }
}

// Hides the tasks that do not pass the filter (a task stays visible while one of
// its subtasks passes). Returns { shown, total }, or null when no filter is set
// or the drawn tasks do not line up with the parsed ones.
function applyTaskFilter(contents, markdown, filter) {
  contents.querySelectorAll('.ft-task-filtered').forEach((li) => li.classList.remove('ft-task-filtered'));
  if (!filter.status && !filter.priority && !filter.due) return null;
  const items = taskListItems(contents);
  const tasks = renderedTasks(markdown).tasks;
  if (items.length !== tasks.length) return null;
  const today = new Date().toLocaleDateString('sv'); // YYYY-MM-DD
  const passes = tasks.map((task) => taskMatches(task, filter, today));
  items.forEach((li, i) => {
    if (!passes[i] && !items.some((other, j) => passes[j] && li.contains(other))) li.classList.add('ft-task-filtered');
  });
  return { shown: passes.filter(Boolean).length, total: tasks.length };
}

const FILTER_FIELDS = [
  { key: 'status', label: 'Status', options: [['', 'Any status'], ...STATUSES.map((s) => [s.v, s.label])] },
  { key: 'priority', label: 'Priority', options: [['', 'Any priority'], ['high', 'High'], ['med', 'Medium'], ['low', 'Low'], ['none', 'No priority']] },
  { key: 'due', label: 'Due', options: [['', 'Any due date'], ['overdue', 'Overdue'], ['today', 'Today'], ['week', 'Next 7 days'], ['none', 'No due date']] },
];

// The filter row under the tasks bar: status, priority and due date, kept per note in this browser.
function addTaskFilter(contents, markdown, anchor) {
  if (!renderedTasks(markdown).tasks.length) return;
  const filter = getTaskFilter(props.title);
  const row = document.createElement('div');
  row.className = 'ft-tasks-filter';
  const info = document.createElement('span');
  info.className = 'ft-tasks-filter-info';
  const clear = document.createElement('button');
  clear.type = 'button';
  clear.className = 'ft-tasks-edit';
  clear.textContent = 'Clear filter';
  const refresh = () => {
    const result = applyTaskFilter(contents, markdown, filter);
    info.textContent = result ? `Showing ${result.shown} of ${result.total}` : '';
    clear.hidden = !(filter.status || filter.priority || filter.due);
  };
  FILTER_FIELDS.forEach(({ key, label, options }) => {
    const select = document.createElement('select');
    select.className = 'ft-tasks-filter-select';
    select.setAttribute('aria-label', label);
    options.forEach(([value, text]) => select.add(new Option(text, value)));
    select.value = filter[key];
    select.addEventListener('change', () => {
      filter[key] = select.value;
      setTaskFilter(props.title, filter);
      refresh();
    });
    row.appendChild(select);
  });
  clear.addEventListener('click', () => {
    filter.status = filter.priority = filter.due = '';
    row.querySelectorAll('select').forEach((select) => { select.value = ''; });
    setTaskFilter(props.title, filter);
    refresh();
  });
  row.append(clear, info);
  anchor.after(row);
  refresh();
}

// A stable key for each group of a note: level, text and the number of earlier groups that look the same.
function groupKeys(groups) {
  const seen = new Map();
  return groups.map((g) => {
    const base = g.heading.level + ':' + g.heading.text;
    const n = (seen.get(base) || 0) + 1;
    seen.set(base, n);
    return base + '#' + n;
  });
}

// Gives each heading of a tasks note a done/total badge and a button that
// collapses the group (kept per note in this browser). Skipped when the
// rendered headings do not line up with the parsed ones (for example "Title\n===").
function decorateGroups(contents, markdown) {
  contents.querySelectorAll('.ft-hgroup-badge, .ft-hgroup-toggle').forEach((node) => node.remove());
  contents.querySelectorAll('.ft-group-collapsed').forEach((el) => el.classList.remove('ft-group-collapsed'));
  const groups = taskGroups(parseTasks(findTasksBody(markdown).text).items);
  const headings = Array.from(contents.children).filter((el) => /^H[1-6]$/.test(el.tagName));
  if (!groups.length || headings.length !== groups.length) return;
  const keys = groupKeys(groups);
  const collapsed = getCollapsedGroups(props.title);
  const level = (el) => Number(el.tagName[1]);

  const refresh = () => {
    contents.querySelectorAll('.ft-group-collapsed').forEach((el) => el.classList.remove('ft-group-collapsed'));
    headings.forEach((h, i) => {
      const hidden = collapsed.has(keys[i]);
      const toggle = h.querySelector('.ft-hgroup-toggle');
      toggle.textContent = hidden ? '▸' : '▾';
      toggle.setAttribute('aria-expanded', String(!hidden));
      toggle.title = hidden ? 'Show this group' : 'Hide this group';
      if (!hidden) return;
      for (let el = h.nextElementSibling; el && !(/^H[1-6]$/.test(el.tagName) && level(el) <= level(h)); el = el.nextElementSibling) {
        el.classList.add('ft-group-collapsed');
      }
    });
  };

  headings.forEach((h, i) => {
    const { total, done } = taskStats(groups[i].items.filter((it) => RENDERED_TASK_STATUS.has(it.status)));
    const toggle = document.createElement('button');
    toggle.type = 'button';
    toggle.className = 'ft-hgroup-toggle';
    toggle.addEventListener('click', () => {
      if (collapsed.has(keys[i])) collapsed.delete(keys[i]);
      else collapsed.add(keys[i]);
      setCollapsedGroups(props.title, collapsed);
      refresh();
    });
    h.prepend(toggle);
    if (total) {
      const badge = document.createElement('span');
      badge.className = 'ft-hgroup-badge' + (done === total ? ' ft-hgroup-badge--done' : '');
      badge.textContent = `${done}/${total}`;
      badge.title = `${done} of ${total} done`;
      h.appendChild(badge);
    }
  });
  refresh();
}

const NOTE_ICON_PATH = 'M11,9H13V7H11M12,20C7.59,20 4,16.41 4,12C4,7.59 7.59,4 12,4C16.41,4 20,7.59 20,12C20,16.41 16.41,20 12,20M12,2A10,10 0 0,0 2,12A10,10 0 0,0 12,22A10,10 0 0,0 22,12A10,10 0 0,0 12,2M11,17H13V11H11V17Z';

// The "i" button after a task's chips: opens a one-line field under the task;
// Enter adds the text as a note line under the task, Escape closes the field.
function makeNoteButton(li, task) {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'ft-task-note-btn';
  button.title = 'Add a note to this task';
  button.setAttribute('aria-label', 'Add a note to this task');
  button.appendChild(createSvgIcon(NOTE_ICON_PATH, { width: '16', height: '16', fill: 'currentColor' }));
  button.addEventListener('click', (e) => {
    e.preventDefault();
    e.stopPropagation();
    const open = li.querySelector(':scope > .ft-task-note-form');
    if (open) {
      open.remove();
      return;
    }
    const form = document.createElement('form');
    form.className = 'ft-task-note-form';
    const input = document.createElement('input');
    input.type = 'text';
    input.className = 'ft-tasks-add-input';
    input.placeholder = 'Add a note to this task…';
    input.setAttribute('aria-label', 'Add a note to this task');
    form.appendChild(input);
    form.addEventListener('submit', async (ev) => {
      ev.preventDefault();
      if (!input.value.trim()) return;
      input.disabled = true;
      const newMarkdown = addTaskNote(currentMarkdown || props.initialValue || '', task.line, task.src, input.value);
      if (!newMarkdown) {
        showTasksMessage('This task no longer matches the note. Reload the note and try again.');
        form.remove();
        return;
      }
      if (!(await commitTasksMarkdown(newMarkdown, 'task'))) input.disabled = false;
    });
    form.addEventListener('keydown', (ev) => {
      if (ev.key === 'Escape') {
        ev.stopPropagation();
        form.remove();
      }
    });
    li.insertBefore(form, li.querySelector(':scope > ul, :scope > ol'));
    input.focus();
  });
  return button;
}

// Turns "!high" and "due:2027-01-15" in the rendered task text into chips.
function decorateTaskMeta(root, noteTargets) {
  const today = new Date().toLocaleDateString('sv'); // YYYY-MM-DD
  root.querySelectorAll('li').forEach((li) => {
    const hosts = [li, li.querySelector(':scope > p')].filter(Boolean);
    let priority = null;
    let due = null;
    let host = null;
    let lineEnd = null; // where the first line of the task ends: the chips go there, not after text under it
    hosts.forEach((candidate) => {
      const stripped = (node) => {
        const before = node.textContent;
        let after = before
          .replace(META_PRIORITY, (_, lead, p) => { priority = p.toLowerCase(); return lead; })
          .replace(META_DUE, (_, lead, d) => { due = d; return lead; });
        if (after === before) return;
        after = after.replace(/\s{2,}/g, ' ');
        node.textContent = node.nextSibling ? after : after.trimEnd();
        host = candidate;
      };
      for (const node of Array.from(candidate.childNodes)) {
        if (node.nodeName === 'BR') {
          lineEnd = node;
          break;
        }
        if (node.nodeType !== Node.TEXT_NODE) continue;
        const newline = node.textContent.indexOf('\n');
        if (newline < 0) {
          stripped(node);
          continue;
        }
        lineEnd = node.splitText(newline);
        stripped(node);
        break;
      }
    });
    const noteTask = noteTargets?.get(li);
    if (!noteTask && (!host || (!priority && !due))) return;
    const lineHost = host || li.querySelector(':scope > p') || li;
    const lineBreak = lineEnd?.parentNode === lineHost ? lineEnd : lineHost.querySelector(':scope > ul, :scope > ol');
    if (host && (priority || due)) lineHost.insertBefore(makeTaskMeta(li, priority, due, today), lineBreak);
    if (noteTask) lineHost.insertBefore(makeNoteButton(li, noteTask), lineBreak);
  });
}

// The priority and due-date chips of one task.
function makeTaskMeta(li, priority, due, today) {
  const meta = document.createElement('span');
  meta.className = 'ft-task-meta';
  if (priority) {
    const chip = document.createElement('span');
    chip.className = 'ft-chip ft-chip--' + priority;
    chip.textContent = priority === 'med' ? 'medium' : priority;
    meta.appendChild(chip);
  }
  if (due) {
    const open = !li.classList.contains('checked') && li.dataset.taskIcon !== '-';
    const chip = document.createElement('span');
    chip.className = 'ft-chip ft-chip--due' + (open && due < today ? ' ft-chip--late' : '');
    chip.textContent = '📅 ' + formatDateYmd(due);
    chip.title = due;
    meta.appendChild(chip);
  }
  return meta;
}

// ── Collapse state: Map<noteTitle, Set<groupKey>> ────────────────────────────
// Persists which groups are collapsed across re-renders of the same note.
// Keyed by note title so switching notes always starts fresh.
// groupKey = trimmed label text of the parent item (stable within a note).
const collapseState = new Map();

function _getCollapseSet(noteTitle) {
  if (!collapseState.has(noteTitle)) {
    collapseState.set(noteTitle, new Set());
  }
  return collapseState.get(noteTitle);
}

// ── Process custom task icons ─────────────────────────────────────────────────
// Converts [marker] syntax to inline SVG icons.
// IMPORTANT: only inspects direct text content of the <li>, not its nested
// <ul> children. This prevents the TreeWalker from grabbing child item text
// and misidentifying non-parent items as parents.
function processTaskIcons(el) {
  const listItems = el.querySelectorAll('li');
  listItems.forEach(li => {
    if (li.querySelector('input[type="checkbox"]')) return;

    // Only look at direct children — stop before any nested <ul>/<ol>
    let textNode = null;
    for (const child of li.childNodes) {
      if (child.nodeType === Node.ELEMENT_NODE &&
          (child.tagName === 'UL' || child.tagName === 'OL')) break;
      if (child.nodeType === Node.TEXT_NODE && child.textContent.trim()) {
        textNode = child;
        break;
      }
      // Descend one level into inline elements (e.g. <p> wrapping the text)
      if (child.nodeType === Node.ELEMENT_NODE) {
        for (const grandchild of child.childNodes) {
          if (grandchild.nodeType === Node.TEXT_NODE && grandchild.textContent.trim()) {
            textNode = grandchild;
            break;
          }
        }
        if (textNode) break;
      }
    }
    if (!textNode) return;

    const text = textNode.textContent;
    const match = text.match(/^\[([a-zA-Z0-9*?!>"<\/\-])\]\s*(.*)$/);
    if (!match) return;

    const marker = match[1];
    const remainingText = match[2];
    const iconData = TASK_ICONS.find(i => i.marker === marker);
    if (!iconData) return;

    // Resolve color from store (falls back to currentColor if store unavailable)
    let fillColor = 'currentColor';
    try {
      const { getTaskIconColor, isTaskIconsEnabled } = window.__taskIconStore || {};
      if (isTaskIconsEnabled && isTaskIconsEnabled()) {
        fillColor = getTaskIconColor(marker) || '#6B7280';
      }
    } catch {}

    textNode.textContent = remainingText;

    const iconSpan = document.createElement('span');
    iconSpan.className = 'task-custom-icon';
    iconSpan.appendChild(
      createSvgIcon(iconData.iconPath, { width: "18", height: "18", fill: fillColor }),
    );
    textNode.parentNode.insertBefore(iconSpan, textNode);

    li.classList.add('task-custom');
    li.setAttribute('data-task-icon', marker);
  });
}

// ── Process collapsible task groups ──────────────────────────────────────────
// Runs after processTaskIcons(). Finds every .task-custom <li> that contains
// a nested <ul> or <ol> and converts it into a collapsible group.
//
// DOM before:
//   <li class="task-custom" data-task-icon="<">
//     <span class="task-custom-icon">…svg…</span>
//     Vacation
//     <ul>…child items…</ul>
//   </li>
//
// DOM after:
//   <li class="task-custom task-group" data-task-icon="<">
//     <button class="task-group-toggle" aria-expanded="true">…chevron…</button>
//     <span class="task-custom-icon">…svg…</span>
//     <span class="task-group-label">Vacation</span>
//     <ul class="task-group-children">…child items…</ul>
//   </li>
//
function processCollapsibleGroups(el, noteTitle) {
  const collapsed = _getCollapseSet(noteTitle);

  // Only process .task-custom items — plain list items are untouched
  const customItems = el.querySelectorAll('li.task-custom');
  customItems.forEach(li => {
    const childList = li.querySelector(':scope > ul, :scope > ol');
    if (!childList) return;  // no nested list → not a group

    // ── Derive a stable group key from marker + label text ─────────────────
    let labelText = '';
    for (const node of li.childNodes) {
      if (node.nodeType === Node.TEXT_NODE) {
        const t = node.textContent.trim();
        if (t) { labelText = t; break; }
      }
    }
    const groupKey = li.getAttribute('data-task-icon') + ':' + labelText;
    const isCollapsed = collapsed.has(groupKey);

    // ── Mark the li as a collapsible group ─────────────────────────────────
    li.classList.add('task-group');

    // ── Wrap the label text node in a <span> for clean styling ─────────────
    for (const node of [...li.childNodes]) {
      if (node.nodeType === Node.TEXT_NODE && node.textContent.trim()) {
        const labelSpan = document.createElement('span');
        labelSpan.className = 'task-group-label';
        labelSpan.textContent = node.textContent;
        li.replaceChild(labelSpan, node);
        break;
      }
    }

    // ── Wrap the child <ul> in a grid-container div ─────────────────────────
    // The wrapper is the CSS grid container that animates grid-template-rows.
    // The <ul> itself is the single grid item (min-height:0, overflow:hidden).
    // This isolates the collapse clipping from the list's own children,
    // so checkboxes and bullets inside the nested list are never cut off.
    const wrapper = document.createElement('div');
    wrapper.className = 'task-group-children-wrapper' +
      (isCollapsed ? ' task-group-collapsed' : '');
    childList.classList.add('task-group-children');
    childList.parentNode.insertBefore(wrapper, childList);
    wrapper.appendChild(childList);

    // ── Build the chevron toggle button ────────────────────────────────────
    // Colored theme-brand (orange) via CSS; sits in the left gutter.
    const btn = document.createElement('button');
    btn.className = 'task-group-toggle';
    btn.setAttribute('aria-expanded', String(!isCollapsed));
    btn.setAttribute('title', isCollapsed ? 'Expand group' : 'Collapse group');
    btn.innerHTML =
      `<svg viewBox="0 0 24 24" width="14" height="14" fill="currentColor" ` +
      `class="task-group-chevron${isCollapsed ? ' task-group-chevron-collapsed' : ''}">` +
      `<path d="M7.41,8.58L12,13.17L16.59,8.58L18,10L12,16L6,10L7.41,8.58Z"/>` +
      `</svg>`;

    // ── Toggle handler ──────────────────────────────────────────────────────
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      const nowCollapsed = wrapper.classList.toggle('task-group-collapsed');
      const chevron = btn.querySelector('.task-group-chevron');
      chevron.classList.toggle('task-group-chevron-collapsed', nowCollapsed);
      btn.setAttribute('aria-expanded', String(!nowCollapsed));
      btn.setAttribute('title', nowCollapsed ? 'Expand group' : 'Collapse group');
      if (nowCollapsed) {
        collapsed.add(groupKey);
      } else {
        collapsed.delete(groupKey);
      }
    });

    // Prepend the chevron button as the very first child of the li
    li.insertBefore(btn, li.firstChild);
  });
}


// ── Copy code block buttons ───────────────────────────────────────────────────
// Injects a small copy-to-clipboard button into every <pre> block.
// Idempotent: guarded by data-copy-attached so repeated calls (re-renders,
// headerColors watch) never produce duplicate buttons.
//
// Clipboard strategy mirrors ShareModal.vue:
//   1. navigator.clipboard.writeText (HTTPS / modern browsers)
//   2. execCommand('copy') fallback (HTTP / older environments)

const COPY_ICON = `<svg viewBox="0 0 24 24" width="14" height="14" fill="currentColor" aria-hidden="true">
  <path d="M19,21H8V7H19M19,5H8A2,2 0 0,0 6,7V21A2,2 0 0,0 8,23H19A2,2 0 0,0 21,21V7A2,2 0 0,0 19,5M16,1H4A2,2 0 0,0 2,3V17H4V3H16V1Z"/>
</svg>`;

const CHECK_ICON = `<svg viewBox="0 0 24 24" width="14" height="14" fill="currentColor" aria-hidden="true">
  <path d="M21,7L9,19L3.5,13.5L4.91,12.09L9,16.17L19.59,5.59L21,7Z"/>
</svg>`;

function _writeToClipboard(text) {
  if (navigator.clipboard && navigator.clipboard.writeText) {
    return navigator.clipboard.writeText(text);
  }
  return new Promise((resolve, reject) => {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.style.cssText = 'position:fixed;opacity:0;left:-9999px;top:-9999px;';
    document.body.appendChild(ta);
    ta.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(ta);
    ok ? resolve() : reject(new Error('execCommand copy failed'));
  });
}

function processCopyButtons(el) {
  if (!el) return;
  const pres = el.querySelectorAll('.toastui-editor-contents pre');
  pres.forEach((pre) => {
    if (pre.dataset.copyAttached) return;  // idempotency guard
    pre.dataset.copyAttached = '1';

    const btn = document.createElement('button');
    btn.className = 'code-copy-btn';
    btn.setAttribute('title', 'Copy code');
    btn.setAttribute('aria-label', 'Copy code');
    btn.innerHTML = COPY_ICON;

    btn.addEventListener('click', async (e) => {
      e.stopPropagation();
      const code = pre.querySelector('code');
      const text = (code ? code.textContent : pre.textContent).trimEnd();
      try {
        await _writeToClipboard(text);
        btn.innerHTML = CHECK_ICON;
        btn.classList.add('code-copy-btn--copied');
        setTimeout(() => {
          btn.innerHTML = COPY_ICON;
          btn.classList.remove('code-copy-btn--copied');
        }, 1500);
      } catch {
        // Silent failure — clipboard unavailable in this context
      }
    });

    pre.appendChild(btn);
  });
}

// ── Process interactive checkboxes ───────────────────────────────────────────
// Removes the `disabled` attribute ToastUI adds to task-list checkboxes and
// attaches click handlers that toggle the markdown source and persist via API.
//
// Mapping strategy: DOM checkboxes and markdown task lines are always in the
// same sequential order (ToastUI renders them top-to-bottom without reordering).
// So checkbox[i] in the DOM corresponds to task line[i] in the markdown.
// This is simpler and more reliable than text-content matching (which breaks
// when two items have identical labels).
//
// Save strategy: optimistic — flip the checkbox immediately, save in the
// background, revert on failure. A `saving` flag serialises rapid clicks.

// Track the markdown the component currently considers canonical.
// Updated after every successful save so the watch doesn't re-render on
// the content it just wrote.
let currentMarkdown = '';
let isSaving = false;

/**
 * Returns the markdown string to send to the viewer.
 * Strips frontmatter when the user preference is on, and always for a tasks note.
 * currentMarkdown always holds the RAW content so checkbox line-index
 * calculations continue to map correctly to the file on disk.
 *
 * @param {string} raw
 * @returns {string}
 */
function displayMarkdown(raw) {
  return stripFrontmatterEnabled.value || isTasksNote(raw) ? stripFrontmatter(raw) : raw;
}

// Task line regex — matches both unordered and ordered list task items
const TASK_LINE_RE = /^(\s*[-*+]|\s*\d+\.) \[[ xX]\]/;

function processCheckboxes(el) {
  if (!props.title) return;  // no title → no save target, skip

  // Collect all rendered checkboxes in DOM order
  const checkboxEls = Array.from(el.querySelectorAll(
    'li.task-list-item input[type="checkbox"]'
  ));
  if (checkboxEls.length === 0) return;

  // Sanity-check: DOM count must match markdown task-line count.
  // Computed here just for the guard; the handler always re-reads fresh markdown.
  const mdSnapshot = currentMarkdown || props.initialValue || '';
  const snapshotTaskCount = mdSnapshot.split('\n').filter(
    l => TASK_LINE_RE.test(l)
  ).length;
  if (snapshotTaskCount !== checkboxEls.length) return;

  checkboxEls.forEach((input, checkboxIndex) => {
    // Clone to remove any previously attached listeners (re-render safety)
    const fresh = input.cloneNode(true);
    fresh.removeAttribute('disabled');
    fresh.style.cursor = 'pointer';
    input.parentNode.replaceChild(fresh, input);

    fresh.addEventListener('click', async (e) => {
      e.stopPropagation();

      // Serialise — if a save is already in flight, ignore this click.
      // The re-render after the in-flight save re-binds all checkboxes with
      // up-to-date state, so nothing is permanently lost.
      if (isSaving) {
        e.preventDefault();
        return;
      }

      // ── Read the CURRENT markdown at click time (not the closure snapshot) ──
      // This is critical for correctness when two checkboxes are toggled in
      // quick succession: each handler must operate on the latest saved state,
      // not on the markdown that existed when processCheckboxes() ran.
      const liveMd = currentMarkdown || props.initialValue || '';
      const liveLines = liveMd.split('\n');
      const liveTaskIndices = liveLines.reduce((acc, line, idx) => {
        if (TASK_LINE_RE.test(line)) acc.push(idx);
        return acc;
      }, []);

      if (checkboxIndex >= liveTaskIndices.length) return; // safety guard

      const nowChecked = fresh.checked;
      const lineIdx = liveTaskIndices[checkboxIndex];
      const originalLine = liveLines[lineIdx];

      // Flip the marker
      const updatedLine = nowChecked
        ? originalLine.replace(/\[ \]/, '[x]')
        : originalLine.replace(/\[[xX]\]/, '[ ]');

      const updatedLines = [...liveLines];
      updatedLines[lineIdx] = updatedLine;
      const newMarkdown = updatedLines.join('\n');

      // Optimistic update — reflect the new state immediately
      currentMarkdown = newMarkdown;

      isSaving = true;
      viewerElement.value && viewerElement.value.classList.add('fn-saving');
      try {
        const saved = await updateNote(props.title, props.title, newMarkdown, currentLastModified ?? undefined);
        currentLastModified = saved.lastModified;
        emit("saved", saved);
      } catch (error) {
        // Revert on failure
        currentMarkdown = liveMd;
        fresh.checked = !nowChecked;
        if (error.response?.status === 412) emit("conflict", newMarkdown);
      } finally {
        isSaving = false;
        viewerElement.value && viewerElement.value.classList.remove('fn-saving');
      }
    });
  });
}

/**
 * Apply or remove the data-custom-headers attribute on the viewer's
 * .toastui-editor-contents element. This attribute gates the Quicksand font
 * and custom color SCSS rules so they only fire when at least one heading
 * level has a custom color enabled.
 */
function applyCustomHeadersAttr(container) {
  if (!container) return;
  const contentsEl = container.querySelector('.toastui-editor-contents');
  if (!contentsEl) return;
  if (hasAnyHeaderEnabled()) {
    contentsEl.setAttribute('data-custom-headers', '');
  } else {
    contentsEl.removeAttribute('data-custom-headers');
  }
}

onMounted(async () => {
  await Promise.all([
    loadCallouts(),
    loadHeaderColors(),
    loadHighlightColors(),
    loadTaskIcons(),
    loadFrontmatterPrefs(),
  ]);

  // Expose task icon store to processTaskIcons() which runs in a DOM callback
  window.__taskIconStore = { getTaskIconColor, isTaskIconsEnabled };

  window.__flatnotes_variables = variables;

  currentMarkdown = props.initialValue || '';

  viewerInstance = new Viewer({
    ...baseOptions,
    extendedAutolinks,
    el: viewerElement.value,
    initialValue: displayMarkdown(currentMarkdown),
  });

  // Initial post-processing after the viewer has rendered its DOM
  setTimeout(runPostProcessors, 50);

  // Re-apply data-custom-headers + re-render whenever the user saves header
  // color settings. headerColors is a reactive ref exported from appearanceStore.
  watch(headerColors, () => {
    if (viewerInstance) {
      // Re-render so inline color styles on <h1>…<h6> update immediately.
      // setMarkdown recreates the .toastui-editor-contents DOM, so we must
      // re-apply the attribute and all post-processors in the callback.
      viewerInstance.setMarkdown(displayMarkdown(currentMarkdown || props.initialValue || ''));
      setTimeout(runPostProcessors, 50);
    }
  }, { deep: true });
});

onUnmounted(() => {
  unmountSpreadsheets(false);
  closeTableEditor();
  closeTasksEditor();
});
</script>

<style>
@import "@toast-ui/editor/dist/toastui-editor-viewer.css";
@import "prismjs/themes/prism.css";
@import "@toast-ui/editor-plugin-code-syntax-highlight/dist/toastui-editor-plugin-code-syntax-highlight.css";
@import "./toastui-editor-overrides.scss";

.toastui-editor-contents mark {
  background-color: rgb(var(--theme-brand) / 0.25);
  color: inherit;
  border-radius: 2px;
  padding: 0 2px;
}

/* Host for a mounted spreadsheet block */
.ft-table-wrap {
  position: relative;
  width: fit-content;
  max-width: 100%;
}
.ft-table-edit {
  position: absolute;
  top: -1.6rem;
  right: 0;
  padding: 0.1rem 0.5rem;
  font-size: 0.7rem;
  line-height: 1.4;
  color: rgb(var(--theme-text));
  background: rgb(var(--theme-background-elevated));
  border: 1px solid rgb(var(--theme-border));
  border-radius: 0.375rem;
  cursor: pointer;
  opacity: 0;
  transition: opacity 0.15s;
}
.ft-table-wrap:hover > .ft-table-edit,
.ft-table-edit:focus-visible {
  opacity: 1;
}
@media (hover: none) {
  .ft-table-edit {
    opacity: 1;
  }
}
.ft-spreadsheet-host {
  margin: 1rem 0;
}
.ft-spreadsheet-host > * {
  text-indent: 0;
}
.ft-spreadsheet-error {
  margin: 0.5rem 0;
  padding: 0.4rem 0.75rem;
  border-radius: 6px;
  font-size: 0.8rem;
  background: rgba(239, 68, 68, 0.12);
  color: #b91c1c;
}
body.dark .ft-spreadsheet-error {
  color: #fca5a5;
}


/* Tasks notes */
.ft-tasks-bar { display: flex; align-items: center; gap: 0.75rem; margin: 0 0 1rem; }
.ft-tasks-label { font-size: 0.8rem; color: rgb(var(--theme-text-muted)); white-space: nowrap; }
.ft-tasks-track { flex: 1; height: 6px; border-radius: 999px; background: rgb(var(--theme-border)); overflow: hidden; }
.ft-tasks-fill { height: 100%; background: rgb(var(--theme-brand)); transition: width 0.2s; }
.ft-tasks-edit { padding: 0.1rem 0.6rem; font-size: 0.75rem; color: rgb(var(--theme-text));
  background: rgb(var(--theme-background-elevated)); border: 1px solid rgb(var(--theme-border));
  border-radius: 0.375rem; cursor: pointer; }
.ft-tasks-add { display: flex; gap: 0.5rem; margin: 0 0 1rem; }
.ft-tasks-add-input { flex: 1; min-width: 0; padding: 0.3rem 0.6rem; font-size: 0.85rem; color: rgb(var(--theme-text));
  background: rgb(var(--theme-background-elevated)); border: 1px solid rgb(var(--theme-border)); border-radius: 0.375rem; }
.ft-tasks-add-input:focus-visible { outline: 2px solid rgb(var(--theme-brand)); outline-offset: 1px; }
.ft-tasks-add-group { max-width: 40%; padding: 0.3rem 0.4rem; font-size: 0.85rem; color: rgb(var(--theme-text));
  background: rgb(var(--theme-background-elevated)); border: 1px solid rgb(var(--theme-border)); border-radius: 0.375rem; }
.ft-hgroup-toggle { margin-right: 0.35rem; padding: 0 0.2rem; font-size: 0.8em; line-height: 1; color: rgb(var(--theme-brand));
  background: transparent; border: 0; cursor: pointer; }
.ft-hgroup-toggle:focus-visible { outline: 2px solid rgb(var(--theme-brand)); outline-offset: 1px; border-radius: 3px; }
.ft-hgroup-badge { margin-left: 0.6rem; padding: 0 0.45rem; font-size: 0.7rem; font-weight: 400; vertical-align: middle;
  color: rgb(var(--theme-text-muted)); border: 1px solid rgb(var(--theme-border)); border-radius: 999px; }
.ft-hgroup-badge--done { color: rgb(var(--theme-brand)); border-color: rgb(var(--theme-brand)); }
.toastui-editor-contents .ft-group-collapsed { display: none; }
.ft-tasks-filter { display: flex; flex-wrap: wrap; align-items: center; gap: 0.5rem; margin: 0 0 1rem; }
.ft-tasks-filter-select { padding: 0.15rem 0.4rem; font-size: 0.75rem; color: rgb(var(--theme-text));
  background: rgb(var(--theme-background-elevated)); border: 1px solid rgb(var(--theme-border)); border-radius: 0.375rem; }
.ft-tasks-filter-info { font-size: 0.75rem; color: rgb(var(--theme-text-muted)); }
.toastui-editor-contents .ft-task-filtered { display: none; }
.ft-task-note-btn { display: inline-flex; vertical-align: middle; margin-left: 0.35rem; padding: 0; border: 0; background: transparent;
  color: rgb(var(--theme-text-muted)); opacity: 0.45; cursor: pointer; pointer-events: auto; }
.ft-task-note-btn:hover, .ft-task-note-btn:focus-visible { opacity: 1; color: rgb(var(--theme-brand)); }
.ft-task-note-btn:focus-visible { outline: 2px solid rgb(var(--theme-brand)); outline-offset: 1px; border-radius: 3px; }
.ft-task-note-form { margin: 0.3rem 0; pointer-events: auto; }
@media (hover: none) { .ft-task-note-btn { padding: 0.4rem; margin: -0.4rem -0.25rem -0.4rem 0.1rem; opacity: 0.6; } }
.ft-task-hidden { display: none; }
.ft-tasks-msg { font-size: 0.75rem; color: #e11d48; }
.ft-tasks-note li.task-list-item { position: relative; }
/* Note lines under a task: the theme text colour softened towards the background.
   --ft-note-mix is the share of text colour kept; themes whose text is already
   low in contrast keep more of it so the note stays readable (checked for every
   theme in client/tests/taskNoteColor.test.mjs). */
.ft-tasks-note .ft-task-note-text {
  color: rgb(var(--theme-text-muted));
  color: color-mix(in srgb, rgb(var(--theme-text)) var(--ft-note-mix, 75%), rgb(var(--theme-background)));
  font-size: 0.93em;
}
body.theme-catppuccin-latte { --ft-note-mix: 85%; }
body.theme-solarized-light { --ft-note-mix: 98%; }
body.theme-solarized-dark { --ft-note-mix: 90%; }
body.theme-one-dark { --ft-note-mix: 80%; }
.ft-task-hit { position: absolute; left: 0; top: 0; width: 24px; height: 22px; padding: 0; border: 0;
  background: transparent; cursor: pointer; pointer-events: auto; }
.ft-task-hit:focus-visible, .ft-task-icon-hit:focus-visible { outline: 2px solid rgb(var(--theme-brand)); outline-offset: 1px; border-radius: 3px; }
.ft-task-icon-hit { cursor: pointer; pointer-events: auto; }
.ft-task-meta { margin-left: 0.5rem; white-space: nowrap; }
.ft-chip { display: inline-block; margin-right: 0.3rem; padding: 0 0.45rem; font-size: 0.7rem;
  border-radius: 999px; border: 1px solid rgb(var(--theme-border)); color: rgb(var(--theme-text-muted)); }
.ft-chip--high { color: #e11d48; border-color: #e11d48; }
.ft-chip--med  { color: #d97706; border-color: #d97706; }
.ft-chip--low  { color: #0284c7; border-color: #0284c7; }
.ft-chip--late { color: #e11d48; border-color: #e11d48; font-weight: 600; }
</style>
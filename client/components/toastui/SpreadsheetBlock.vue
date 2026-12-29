<template>
  <div class="ssheet-root" :class="{ 'ssheet-root--editing': isEditing }" @keydown="onRootKeydown">

    <!-- ══ Header ════════════════════════════════════════════════════════════ -->
    <div class="ssheet-header">
      <div class="ssheet-header-left">
        <span class="ssheet-icon">📊</span>
        <span class="ssheet-title">Spreadsheet</span>
        <span class="ssheet-badge">{{ locale }}</span>
        <span v-if="isEditing" class="ssheet-badge ssheet-badge--edit">editing</span>
      </div>
      <div class="ssheet-header-right">
        <template v-if="!isEditing && editable">
          <button class="ssheet-hbtn" @click="startEditing" title="Edit this spreadsheet">✏️ Edit</button>
        </template>
        <template v-if="isEditing">
          <button class="ssheet-hbtn ssheet-hbtn--save" :disabled="saving" @click="commitSave" title="Save changes (Ctrl+S)">{{ saving ? 'Saving…' : '💾 Save' }}</button>
          <button class="ssheet-hbtn" :disabled="saving" @click="cancelEditing" title="Discard changes">✕ Cancel</button>
        </template>
      </div>
    </div>

    <!-- ══ Notice (save errors, import problems) ═════════════════════════════ -->
    <div v-if="notice" class="ssheet-notice" :class="{ 'ssheet-notice--err': noticeIsError }" role="alert">
      <span>{{ notice }}</span>
      <button class="ssheet-notice-close" @click="notice = ''" title="Dismiss">✕</button>
    </div>

    <!-- ══ Formula bar (edit mode) ═══════════════════════════════════════════ -->
    <div v-if="isEditing" class="ssheet-fbar">
      <div class="ssheet-fbar-ref">{{ activeCellRef || '—' }}</div>
      <span class="ssheet-fbar-fx">fx</span>
      <textarea
        ref="barEl"
        v-model="formulaBarValue"
        rows="1"
        class="ssheet-fbar-input"
        :class="{ 'ssheet-fbar-input--formula': formulaBarValue.startsWith('=') }"
        placeholder="=formula, or wide: C$=A$+B$ / 3$=1$+2$"
        @keydown.alt.enter.prevent="barLineBreak"
        @keydown.enter.exact.prevent="applyFormulaBar"
        @keydown.tab.prevent="applyFormulaBar"
        @keydown.esc.prevent="cancelFormulaBar"
        @input="updateFormulaPreview"
      ></textarea>
      <span v-if="formulaPreview !== null" class="ssheet-fbar-preview"
        :class="{ 'ssheet-fbar-preview--err': isErrPreview }"
      >= {{ formulaPreview }}</span>
    </div>

    <!-- ══ Toolbar (edit mode) ════════════════════════════════════════════════ -->
    <SpreadsheetToolbar v-if="isEditing" />

    <!-- ══ Markdown import modal ════════════════════════════════════════════════ -->
    <div v-if="showMdImportModal"
      class="ssheet-md-import-overlay"
      @mousedown.self="showMdImportModal=false">
      <div class="ssheet-md-import-card">
        <div class="ssheet-md-import-title">📋 Import Markdown Table</div>
        <textarea
          class="ssheet-md-import-textarea"
          v-model="mdImportText"
          placeholder="Paste your markdown table here, e.g.:
| Product | Qty  | Price |
| ------- | ---- | ----- |
| Apple   | 10   | 1.20  |
| Banana  | 25   | 0.80  |"
          rows="10"
          @keydown.esc.stop="showMdImportModal=false"
        ></textarea>
        <div class="ssheet-md-import-hint">
          The first row becomes the header. The separator row (|---|) determines alignment.
          Column types (Number, Currency) are auto-detected.
        </div>
        <div class="ssheet-md-import-actions">
          <button class="ssheet-tb" @click="showMdImportModal=false">Cancel</button>
          <button class="ssheet-hbtn ssheet-hbtn--save" @click="confirmMarkdownImport()">Import</button>
        </div>
      </div>
    </div>

    <!-- ══ Emoji / Symbol picker modal ═══════════════════════════════════════════ -->
    <div v-if="showEmojiPicker"
      class="ssheet-emoji-overlay"
      @mousedown.self="showEmojiPicker=false">
      <div class="ssheet-emoji-card">
        <div class="ssheet-emoji-header">
          <span class="ssheet-md-import-title">😊 Emoji / Symbol Picker</span>
          <div style="display:flex;gap:0.35rem;align-items:center;">
            <button
              v-if="emojiPickerTarget && eCells[emojiPickerTarget[0]]?.[emojiPickerTarget[1]]"
              class="ssheet-tb ssheet-tb--sm ssheet-emoji-clear-btn"
              @click="clearEmojiFromPicker()"
              title="Remove emoji from cell"
            >✕ Clear</button>
            <button class="ssheet-tb ssheet-tb--sm" @click="showEmojiPicker=false" title="Close">✕</button>
          </div>
        </div>
        <input
          v-model="emojiSearch"
          class="ssheet-emoji-search"
          placeholder="Search emoji or symbol…"
        />
        <div class="ssheet-emoji-cats">
          <button
            v-for="cat in EMOJI_CATEGORIES" :key="cat.id"
            class="ssheet-tb"
            :class="{ 'ssheet-tb--on': emojiCat === cat.id }"
            @click="emojiCat = cat.id; emojiSearch = ''"
          >{{ cat.icon }}</button>
        </div>
        <div class="ssheet-emoji-grid">
          <button
            v-for="e in filteredEmojis" :key="e"
            class="ssheet-emoji-btn"
            :title="e"
            @click="insertEmoji(e)"
          >{{ e }}</button>
        </div>
      </div>
    </div>

    <!-- ══ Size popup ════════════════════════════════════════════════════════════ -->
    <div v-if="showSizePopup" class="ssheet-size-popup" @keydown.esc="showSizePopup=false">
      <span class="ssheet-size-popup-label">
        {{ sizePopupMode === 'col' ? 'Column width' : 'Row height' }} (px):
      </span>
      <input
        type="number" min="20" max="800" step="10"
        class="ssheet-size-popup-input"
        v-model.number="sizePopupVal"
        @keydown.enter.prevent="applySizePopup"
      />
      <button class="ssheet-tb" @click="applySizePopup">OK</button>
      <button class="ssheet-tb" @click="showSizePopup=false">Cancel</button>
    </div>

    <!-- ══ Grid ═══════════════════════════════════════════════════════════════ -->
    <div
      ref="gridEl"
      class="ssheet-grid-wrap"
      :tabindex="isEditing ? 0 : undefined"
      @keydown="onGridKeydown"
      @copy="onGridCopy"
      @cut="onGridCut"
      @paste="onGridPaste"
    >
      <table class="ssheet-table">
        <thead>
          <!-- Column letter row: ONLY shown in edit mode for formula references -->
          <tr v-if="isEditing">
            <th class="ssheet-corner" title="Select all" @mousedown.prevent="selectAll"></th>
            <th
              v-for="(_, ci) in eHead"
              :key="'cl-'+ci"
              class="ssheet-col-letter"
              :class="{ 'ssheet-col-letter--active': colSelected(ci) }"
              :style="colStyle(ci)"
              @mousedown="onColMouseDown($event, ci)"
              @mouseenter="onColMouseEnter(ci)"
            >{{ colLetter(ci) }}<span v-if="colTypeIcon(ci)" class="ssheet-type-icon">{{ colTypeIcon(ci) }}</span></th>
          </tr>

          <!-- Real spreadsheet headers — always visible, styled by headerBg/headerText -->
          <tr>
            <!-- Row-number gutter: only in edit mode -->
            <td v-if="isEditing" class="ssheet-gutter ssheet-gutter-h">H</td>
            <td
              v-for="(_, ci) in eHead" :key="'hc-'+ci"
              class="ssheet-head-cell"
              :class="[{ 'ssheet-head-cell--active': isEditing && activeCell && activeCell[0] === -1 && activeCell[1] === ci }, selClasses(-1, ci)]"
              :style="isEditing ? headStyle(ci) : viewHeadStyle(ci)"
              :data-r="-1" :data-c="ci"
              @mousedown="isEditing && onHeadMouseDown($event, ci)"
              @mouseenter="onCellMouseEnter(-1, ci)"
              @click="isEditing && !$event.shiftKey && selectCell(-1, ci)"
            >
              <!-- Editable input in edit mode -->
              <input
                v-if="isEditing"
                :ref="el => setCellRef(el, -1, ci)"
                v-model="eHead[ci]"
                class="ssheet-input ssheet-input--head"
                :style="{
                  color:      headerTextDisplay || undefined,
                  textAlign:  headerAlign  || undefined,
                  fontFamily: fontFamilyCols[ci] || undefined,
                  fontSize:   fontSizeCols[ci] ? fontSizeCols[ci]+'px' : undefined,
                }"
                @focus="selectCell(-1, ci)"
                @keydown="handleKey($event, -1, ci)"
              />
              <!-- Read-only display -->
              <div v-else class="ssheet-view-head"
                :style="{
                  color:      headerTextDisplay || undefined,
                  textAlign:  headerAlign  || undefined,
                  fontFamily: fontFamilyCols[ci] || undefined,
                  fontSize:   fontSizeCols[ci] ? fontSizeCols[ci]+'px' : undefined,
                }">{{ eHead[ci] }}</div>
            </td>
          </tr>
        </thead>
        <tbody>
          <tr v-for="(row, ri) in eCells" :key="'r-'+ri" :style="rowStyle(ri)">
            <!-- Row number gutter: only visible in edit mode -->
            <td v-if="isEditing"
              class="ssheet-gutter"
              :class="{ 'ssheet-gutter--active': rowSelected(ri) }"
              :style="gutterStyle(ri)"
              @mousedown="onRowMouseDown($event, ri)"
              @mouseenter="onRowMouseEnter(ri)"
            >{{ ri + 1 }}</td>
            <td
              v-for="(_, ci) in row" :key="'c-'+ri+'-'+ci"
              class="ssheet-cell"
              :class="[{
                'ssheet-cell--active': isEditing && activeCell && activeCell[0] === ri && activeCell[1] === ci,
                'ssheet-cell--cross':  isEditing && isCross(ri, ci),
                'ssheet-cell--tint':   !!adaptiveTintRgb(ri, ci),
              }, selClasses(ri, ci)]"
              :style="cellStyle(ri, ci)"
              :data-r="ri" :data-c="ci"
              @mousedown="onCellMouseDown($event, ri, ci)"
              @mouseenter="onCellMouseEnter(ri, ci)"
              @dblclick="isEditing && beginEdit(ri, ci)"
            >
              <!-- Checkbox edit -->
              <div v-if="isEditing && eTypes[ci] === 'checkbox'" class="ssheet-checkbox-cell">
                <span
                  class="ssheet-cb-box"
                  :class="{ 'ssheet-cb-box--checked': isCellChecked(ri, ci) }"
                  :style="cbBoxStyle(ci, isCellChecked(ri, ci))"
                  @click.stop="selectCell(ri, ci); toggleCheckboxDirect(ri, ci)"
                  title="Click to toggle"
                >
                  <svg v-if="isCellChecked(ri, ci)" class="ssheet-cb-check" viewBox="0 0 12 12" fill="none" xmlns="http://www.w3.org/2000/svg">
                    <polyline points="2,6.5 5,9.5 10,3" stroke="white" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
                  </svg>
                </span>
              </div>
              <!-- Emoji edit -->
              <div v-else-if="isEditing && eTypes[ci] === 'emoji'" class="ssheet-emoji-cell"
                @click.stop="selectCell(ri, ci); openEmojiPicker(ri, ci)">
                <span class="ssheet-emoji-display">{{ eCells[ri][ci] || '＋' }}</span>
                <button v-if="eCells[ri][ci]" class="ssheet-emoji-clear" @click.stop="clearEmoji(ri, ci)" title="Remove emoji">✕</button>
              </div>
              <!-- Regular edit input -->
              <textarea
                v-else-if="isEditing && editingCell && editingCell[0] === ri && editingCell[1] === ci"
                :ref="el => setCellRef(el, ri, ci)"
                :value="eCells[ri][ci]"
                rows="1"
                class="ssheet-input ssheet-input--area"
                :class="{ 'ssheet-input--formula': isFormula(ri, ci) }"
                :style="{ textAlign: alignStyle(ci) }"
                @input="onCellInput($event, ri, ci)"
                @paste="onPaste($event, ri, ci)"
                @change="onCellChange($event, ri, ci)"
                @blur="commitCellEdit(ri, ci)"
                @keydown="handleKey($event, ri, ci)"
              ></textarea>
              <!-- Checkbox view (read-only — same styled box as edit mode) -->
              <div v-else-if="eTypes[ci] === 'checkbox'" class="ssheet-checkbox-cell">
                <span
                  class="ssheet-cb-box"
                  :class="{ 'ssheet-cb-box--checked': isCellChecked(ri, ci) }"
                  :style="cbBoxStyle(ci, isCellChecked(ri, ci))"
                >
                  <svg v-if="isCellChecked(ri, ci)" class="ssheet-cb-check" viewBox="0 0 12 12" fill="none" xmlns="http://www.w3.org/2000/svg">
                    <polyline points="2,6.5 5,9.5 10,3" stroke="white" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
                  </svg>
                </span>
              </div>
              <!-- Emoji view -->
              <div v-else-if="eTypes[ci] === 'emoji'" class="ssheet-display" :style="displayStyle(ri, ci)">
                {{ eCells[ri][ci] || '' }}
              </div>
              <!-- Display div -->
              <div
                v-else
                class="ssheet-display"
                :class="{
                  'ssheet-display--formula': isFormula(ri, ci) && !isError(ri, ci),
                  'ssheet-display--error':   isError(ri, ci),
                  'ssheet-display--wrap':    isWrapCell(ri, ci),
                }"
                :style="displayStyle(ri, ci)"
                @mouseenter="titleIfTruncated"
              >{{ displayValue(ri, ci) }}</div>
            </td>
          </tr>
        </tbody>
      </table>
    </div>

    <!-- ══ Footer / formula examples ══════════════════════════════════════════ -->
    <div class="ssheet-footer">
      <template v-if="isEditing">
        <span class="ssheet-footer-lbl">Examples:</span>
        <span
          v-for="ex in FORMULA_EXAMPLES" :key="ex"
          class="ssheet-example"
          :title="exampleTooltip(ex)"
          @click="insertExample(ex)"
        >{{ ex }}</span>
        <span class="ssheet-footer-hint">· Click to select, Shift+click or drag for a range · Type, F2 or double-click to edit · Alt+Enter new line</span>
      </template>
      <template v-else>
        <span class="ssheet-footer-hint">
          {{ eHead.length }} col{{ eHead.length !== 1 ? 's' : '' }} ×
          {{ eCells.length }} row{{ eCells.length !== 1 ? 's' : '' }}
          <template v-if="formulaCount > 0"> · {{ formulaCount }} formula{{ formulaCount !== 1 ? 's' : '' }}</template>
        </span>
      </template>
    </div>

  </div>
</template>

<script setup>
import { ref, computed, nextTick, provide, reactive, watch, onMounted, onBeforeUnmount } from "vue";
import SpreadsheetToolbar from "./SpreadsheetToolbar.vue";
import { buildSpreadsheetBlock, colorToRgbTriplet, normalizeSpreadsheet } from "./markdownSpreadsheet.js";
import {
  colLetter, colIndex, isFormula as isFormulaText, isErrorValue,
  createSheetEvaluator, evaluateFormulaAt,
} from "./spreadsheetFormula.js";
import {
  fmtNum, parseDateStr, fmtDateParts, isCheckedValue, detectColType,
  parseCSV, parseDelimited, parseMarkdownTableImport,
} from "./spreadsheetFormat.js";
import { blend, parseTriplet, readableTextColor, textColorForBackground } from "./colorContrast.js";
import {
  cellRange, colRange, rowRange, inRange, isMulti, rangeTargets, rangeCols, rangeBodyRows,
  rangeLabel, rangeToTsv, moveCorner, writeLayeredStyle,
} from "./spreadsheetSelection.js";
import { remapAxis, insertAt, removeAt, swapIndices, permute } from "./spreadsheetMeta.js";
import { axisDelete, axisFollowOwnRow, axisInsert, axisSwap, rewriteSheetFormulas } from "./spreadsheetRefs.js";

// ─── Props / Emits ────────────────────────────────────────────────────────────
// `onSave({ data, block })` may return a promise. The sheet stays in edit mode,
// with the error shown, until it resolves; if it rejects nothing is lost.
const props = defineProps({
  data:     { type: Object,   required: true },
  editable: { type: Boolean,  default: true  },
  onSave:   { type: Function, default: null  },
});

// ─── Constants ────────────────────────────────────────────────────────────────
const SWATCHES = [
  { c: "#fef08a", l: "Yellow" }, { c: "#bbf7d0", l: "Green"  },
  { c: "#bfdbfe", l: "Blue"   }, { c: "#fecaca", l: "Red"    },
  { c: "#e9d5ff", l: "Purple" }, { c: "#fed7aa", l: "Orange" },
  { c: "#d1d5db", l: "Gray"   }, { c: "#64748b", l: "Slate"  },
];
const TEXT_SWATCHES = [
  { c: "#1e293b", l: "Dark"  }, { c: "#ffffff", l: "White"  },
  { c: "#ef4444", l: "Red"   }, { c: "#3b82f6", l: "Blue"   },
  { c: "#16a34a", l: "Green" }, { c: "#d97706", l: "Amber"  },
];
const FORMULA_EXAMPLES = [
  "=SUM(A:B)", "=SUM(A1:A5)", "=AVG(A)", "=MUL(C2,D2)",
  "=A2+B2", "=(A1+B1)-C1", "=SUM(A1:C1)*D1", "=IF(A1>0,A1,0)", "=MEDIAN(A:A)",
  "=SUM<", "=SUM^", "C$=A$+B$", "3$=1$+2$",
];
const FORMULA_TOOLTIPS = {
  "=SUM<": "Sum all cells to the left in this row",
  "=SUM^": "Sum all cells above in this column",
  "C$=A$+B$": "Column formula — sets every cell in col C = A+B for that row",
  "3$=1$+2$": "Row formula — sets every cell in row 3 = col1+col2 for that col",
};
function exampleTooltip(ex) {
  return FORMULA_TOOLTIPS[ex] ? `${ex} — ${FORMULA_TOOLTIPS[ex]}` : `Insert: ${ex}`;
}

const FONT_LIST = [
  "Arial", "Arial Black", "Comic Sans MS", "Courier New", "Georgia",
  "Impact", "Lucida Console", "Lucida Sans Unicode", "Palatino Linotype",
  "Tahoma", "Times New Roman", "Trebuchet MS", "Verdana",
  "Segoe UI", "Helvetica Neue", "Roboto",
];
const FONT_SIZES = [8, 9, 10, 11, 12, 14, 16, 18, 20, 22, 24, 28, 32, 36, 48, 72];

const CHECKBOX_SWATCHES = [
  { c: "#3b82f6", l: "Blue"   }, { c: "#16a34a", l: "Green"  },
  { c: "#ef4444", l: "Red"    }, { c: "#f59e0b", l: "Amber"  },
  { c: "#8b5cf6", l: "Purple" }, { c: "#ec4899", l: "Pink"   },
  { c: "#6b7280", l: "Gray"   }, { c: "#1e293b", l: "Dark"   },
];

const EMOJI_CATEGORIES = [
  { id: "recent",  icon: "🕐", label: "Recent"   },
  { id: "smileys", icon: "😊", label: "Smileys"  },
  { id: "symbols", icon: "★",  label: "Symbols"  },
  { id: "arrows",  icon: "→",  label: "Arrows"   },
  { id: "custom",  icon: "✔",  label: "Custom"   },
];

const EMOJI_DATA = {
  smileys: ["😊","😀","😁","😂","🤣","😃","😄","😅","😆","😇","😈","😉","😋","😌","😍","🥰","😎","😏","😐","😑","😒","😓","😔","😕","😖","😗","😘","😙","😚","😛","😜","😝","😞","😟","😠","😡","😢","😣","😤","😥","😦","😧","😨","😩","😪","😫","😬","😭","😮","😯","😰","😱","😲","😳","😴","😵","😶","😷","🤐","🤑","🤒","🤓","🤔","🤕","🤗","🤧","🤨","🤩","🤪","🤫","🤬","🤭","🤮","🤯","🥱","🥳","🥴","🥵","🥶","🙁","🙂","🙃","🙄","👍","👎","👏","🙌","🤝","🎉","🔥","💯","✅","❌","⚠️","💡","❓","❗"],
  symbols: ["★","☆","♥","♦","♣","♠","✓","✗","✔","✖","⚡","⭐","🌟","💫","✨","🎯","🏆","🥇","🥈","🥉","📌","📍","🔑","🔒","🔓","💎","🔮","⚙️","🛠️","📊","📈","📉","💰","💵","💴","💶","💷","🏷️","🎁","📦","📋","📄","📝","🗒️","🗓️","📅","⏰","⌚","⏳","⌛"],
  arrows:  ["→","←","↑","↓","↔","↕","↗","↘","↙","↖","⇒","⇐","⇑","⇓","⇔","⇕","➡","⬅","⬆","⬇","↩","↪","🔄","🔃","▶","◀","▲","▼","◆","◇","●","○","■","□","▪","▫","►","◄"],
  custom:  ["✔","✖","✚","✦","✧","✩","✪","✫","✬","✭","✮","✯","✱","✲","✳","✴","✵","✶","✷","✸","✹","✺","✻","✼","✽","✾","✿","❀","❁","❂","❃","❄","❅","❆","❇","❈","❉","❊","❋","❌","❍","❎","❏","❐","❑","❒","❖","❗","❘","❙","❚","❛","❜","❝","❞","❟","❠","❡","❢","❣","❤","❥","❦","❧"],
};

// ─── Working state ────────────────────────────────────────────────────────────
const isEditing   = ref(false);
const activeCell  = ref(null);
const editingCell = ref(null);
const cellRefs    = {};
const gridEl      = ref(null);
// The selection is the active cell (where it started) plus the corner that
// moves with Shift+click / Shift+arrows. `selKind` records how it was made:
// "cells", whole "cols" (column letters) or whole "rows" (row numbers).
const selKind     = ref("cells");
const selFocus    = ref(null);
// Moving the active cell by any other route collapses the selection to it.
watch(activeCell, () => { selKind.value = "cells"; selFocus.value = null; }, { flush: "sync" });

const eHead  = ref([]);
const eCells = ref([]);
const eAlign = ref([]);
const eTypes = ref([]);
const eDecs  = ref([]);
const locale = ref("en-US");
// Column widths (px), row heights (px), border style
const colWidths   = ref({});   // { ci: number }
const rowHeights  = ref({});   // { ri: number }
const borderColor  = ref("");   // "" = default theme border
const borderWidth  = ref(1);    // px
const headerBg     = ref("");   // "" = default surface
const headerText   = ref("");   // "" = default text
const headerAlign  = ref("");   // "" | "left" | "center" | "right"
const headerBorderColor = ref(""); // "" = inherit from borderColor
const headerBorderWidth = ref(0);  // 0 = inherit

// Import dropdown / modal state
const showMdImportModal = ref(false);
const mdImportText      = ref("");

// Size popup state
const showSizePopup = ref(false);
const sizePopupMode = ref("col"); // "col" | "row"
const sizePopupVal  = ref(120);

const tintCells  = ref({});
const tintCols   = ref({});
const tintRows   = ref({});
const textColors = ref({});
const boldCols   = ref({});
const boldCells  = ref({});
const boldRows   = ref({});
const italicCols   = ref({});
const italicCells  = ref({});
const italicRows   = ref({});
const strikeRows   = ref({});
const strikeCols   = ref({});
const strikeCells  = ref({});
const wrapRows     = ref({});
const wrapCols     = ref({});
const wrapCells    = ref({});

const activeSwatch    = ref("");
const activeTextColor = ref("");

// Checkbox colors: { ci: hex }
const checkboxColors    = ref({});
const activeCheckboxColor = ref("");

// Font family: { ci/ri/"ri,ci": string }
const fontFamilyCells = ref({});
const fontFamilyCols  = ref({});
const fontFamilyRows  = ref({});
// Font size (px): { ci/ri/"ri,ci": number }
const fontSizeCells   = ref({});
const fontSizeCols    = ref({});
const fontSizeRows    = ref({});

// Font toolbar UI state
const showFontPanel = ref(false);
const fontSearch    = ref("");
const filteredFonts = computed(() => {
  const q = fontSearch.value.trim().toLowerCase();
  return q ? FONT_LIST.filter(f => f.toLowerCase().includes(q)) : FONT_LIST;
});
// Active font/size for the current selection (drives toolbar display)
const activeFontFamily = computed(() => (activeCell.value ? getFont(...activeCell.value) : ""));
const activeFontSize   = computed(() => (activeCell.value ? getFontSize(...activeCell.value) : ""));

// Style maps by target: [cells, columns, rows]. Each entry is [ref, keyFn]; the
// text colours share one map whose column/row keys carry a prefix.
const plainSlot = (r) => [r, (k) => k];
const STYLE_SLOTS = {
  tint:       [plainSlot(tintCells), plainSlot(tintCols), plainSlot(tintRows)],
  textColor:  [[textColors, (k) => k], [textColors, (k) => `col:${k}`], [textColors, (k) => `row:${k}`]],
  bold:       [plainSlot(boldCells), plainSlot(boldCols), plainSlot(boldRows)],
  italic:     [plainSlot(italicCells), plainSlot(italicCols), plainSlot(italicRows)],
  strike:     [plainSlot(strikeCells), plainSlot(strikeCols), plainSlot(strikeRows)],
  wrap:       [plainSlot(wrapCells), plainSlot(wrapCols), plainSlot(wrapRows)],
  fontFamily: [plainSlot(fontFamilyCells), plainSlot(fontFamilyCols), plainSlot(fontFamilyRows)],
  fontSize:   [plainSlot(fontSizeCells), plainSlot(fontSizeCols), plainSlot(fontSizeRows)],
};
// Colours are the styles whose reset must also reach a column's or row's own entry
// (see writeLayeredStyle).
const CASCADE_SLOTS = new Set([STYLE_SLOTS.tint, STYLE_SLOTS.textColor]);
// Write `value` (undefined = remove) for everything the selection covers.
function writeStyle(slots, value, range = selRange.value) {
  if (!range) return;
  const copies = new Map();
  const layer = ([ref, key]) => {
    if (!copies.has(ref)) copies.set(ref, { ...ref.value });
    return { map: copies.get(ref), key };
  };
  writeLayeredStyle(
    { cells: layer(slots[0]), cols: layer(slots[1]), rows: layer(slots[2]) },
    rangeTargets(range), value,
    { numRows: numRows.value, numCols: numCols.value, cascade: CASCADE_SLOTS.has(slots) },
  );
  for (const [ref, map] of copies) ref.value = map;
}

// Emoji picker state
const showEmojiPicker   = ref(false);
const emojiPickerTarget = ref(null); // [ri, ci]
const emojiSearch       = ref("");
const emojiCat          = ref("smileys");
const emojiRecent       = ref([]);
const filteredEmojis    = computed(() => {
  if (emojiSearch.value.trim()) {
    // Search across all categories
    const q = emojiSearch.value.toLowerCase();
    return Object.values(EMOJI_DATA).flat().filter(e => e.includes(q));
  }
  if (emojiCat.value === "recent") return emojiRecent.value.length ? emojiRecent.value : EMOJI_DATA.smileys.slice(0, 20);
  return EMOJI_DATA[emojiCat.value] ?? EMOJI_DATA.smileys;
});

function applyData(d) {
  eHead.value  = [...(d.head   ?? [])];
  eCells.value = (d.rows  ?? []).map(r => [...r]);
  eAlign.value = [...(d.align  ?? [])];
  eTypes.value = [...(d.types  ?? (d.head ?? []).map(() => "text"))];
  eDecs.value  = [...(d.decimals ?? (d.head ?? []).map(() => -1))];
  locale.value = d.locale ?? "en-US";
  tintCells.value  = { ...(d.tintCells  ?? {}) };
  tintCols.value   = { ...(d.tintCols   ?? {}) };
  tintRows.value   = { ...(d.tintRows   ?? {}) };
  textColors.value = { ...(d.textColors ?? {}) };
  boldCols.value   = { ...(d.boldCols   ?? {}) };
  boldCells.value  = { ...(d.boldCells  ?? {}) };
  boldRows.value   = { ...(d.boldRows   ?? {}) };
  italicCols.value   = { ...(d.italicCols   ?? {}) };
  italicCells.value  = { ...(d.italicCells  ?? {}) };
  italicRows.value   = { ...(d.italicRows   ?? {}) };
  strikeCols.value   = { ...(d.strikeCols   ?? {}) };
  strikeCells.value  = { ...(d.strikeCells  ?? {}) };
  strikeRows.value   = { ...(d.strikeRows   ?? {}) };
  wrapCols.value     = { ...(d.wrapCols     ?? {}) };
  wrapCells.value    = { ...(d.wrapCells    ?? {}) };
  wrapRows.value     = { ...(d.wrapRows     ?? {}) };
  colWidths.value  = { ...(d.colWidths  ?? {}) };
  rowHeights.value = { ...(d.rowHeights ?? {}) };
  borderColor.value  = d.borderColor  ?? "";
  borderWidth.value  = d.borderWidth  ?? 1;
  headerBg.value          = d.headerBg          ?? "";
  headerText.value        = d.headerText        ?? "";
  headerAlign.value       = d.headerAlign       ?? "";
  headerBorderColor.value = d.headerBorderColor ?? "";
  headerBorderWidth.value = d.headerBorderWidth ?? 0;
  checkboxColors.value    = { ...(d.checkboxColors ?? {}) };
  fontFamilyCells.value   = { ...(d.fontFamilyCells ?? {}) };
  fontFamilyCols.value    = { ...(d.fontFamilyCols  ?? {}) };
  fontFamilyRows.value    = { ...(d.fontFamilyRows  ?? {}) };
  fontSizeCells.value     = { ...(d.fontSizeCells   ?? {}) };
  fontSizeCols.value      = { ...(d.fontSizeCols    ?? {}) };
  fontSizeRows.value      = { ...(d.fontSizeRows    ?? {}) };
  activeSwatch.value    = "";
  activeTextColor.value = "";
}
function cloneFromProp() { applyData(props.data); }
cloneFromProp();

// ─── Popups: close on outside click ───────────────────────────────────────────
function closePopups() { showFontPanel.value = false; }
onMounted(() => document.addEventListener("click", closePopups));
onBeforeUnmount(() => document.removeEventListener("click", closePopups));

// ─── Theme colours for the readability guard ──────────────────────────────────
// Colours are stored as picked; only what is drawn is adjusted (see
// guardedTextColor). The guard needs the current theme's colours, which change
// when the user switches theme, so they are re-read when <body> changes.
const themeBg      = ref([255, 255, 255]);
const themeSurface = ref([241, 245, 249]);
const themeText    = ref([15, 23, 42]);
const isDarkTheme  = ref(false);
function readTheme() {
  const dark = document.body.classList.contains("dark");
  const cs = getComputedStyle(document.body);
  const pick = (name, light, darkFallback) => parseTriplet(cs.getPropertyValue(name)) ?? (dark ? darkFallback : light);
  isDarkTheme.value  = dark;
  themeBg.value      = pick("--theme-background", [255, 255, 255], [30, 30, 40]);
  themeSurface.value = pick("--theme-surface", [241, 245, 249], [40, 44, 55]);
  themeText.value    = pick("--theme-text", [15, 23, 42], [230, 236, 245]);
}
let themeObserver = null;
onMounted(() => {
  readTheme();
  themeObserver = new MutationObserver(readTheme);
  themeObserver.observe(document.body, { attributes: true, attributeFilter: ["class", "style"] });
});
onBeforeUnmount(() => themeObserver?.disconnect());

function rgbOf(color) { return parseTriplet(colorToRgbTriplet(color) ?? ""); }
// A text colour chosen on its own is shown as picked unless it cannot be read
// on `bgRgb`; then a nearby readable shade is drawn instead.
function guardedTextColor(color, bgRgb) {
  const rgb = rgbOf(color);
  return (rgb && readableTextColor(rgb, bgRgb)) || color;
}
// Header text as drawn. A background and a text colour chosen together are kept
// as they are; a lone one is checked against the theme colour it meets.
const headerTextDisplay = computed(() => {
  if (headerBg.value && headerText.value) return headerText.value;
  if (headerText.value) {
    const headBg = isDarkTheme.value ? themeSurface.value : blend(themeSurface.value, themeBg.value, 0.6);
    return guardedTextColor(headerText.value, headBg);
  }
  if (headerBg.value) return textColorForBackground(rgbOf(headerBg.value), themeText.value) || "";
  return "";
});

// When the viewer pushes new data in (after a save), show it unless the user is editing.
watch(() => props.data, () => {
  if (!isEditing.value) cloneFromProp();
}, { deep: true });

// ─── Derived counts ───────────────────────────────────────────────────────────
const numCols = computed(() => eHead.value.length);
const numRows = computed(() => eCells.value.length);
const formulaCount = computed(() =>
  eCells.value.reduce((a, r) => a + r.filter(c => typeof c === "string" && c.startsWith("=")).length, 0)
);

// ─── Active-cell derived ──────────────────────────────────────────────────────
const activeCellRef = computed(() => {
  if (!activeCell.value) return "";
  const [ri, ci] = activeCell.value;
  return ri === -1 ? `${colLetter(ci)}H` : `${colLetter(ci)}${ri + 1}`;
});
const selRange = computed(() => {
  if (!activeCell.value) return null;
  const [ar, ac] = activeCell.value;
  const f = selFocus.value;
  if (selKind.value === "cols") return colRange(ac, f ? f[1] : ac, numRows.value);
  if (selKind.value === "rows") return rowRange(ar, f ? f[0] : ar, numCols.value);
  return cellRange([ar, ac], f ?? [ar, ac]);
});
const selectionLabel = computed(() => rangeLabel(selRange.value, colLetter, numCols.value));
const colAlign    = computed(() => activeCell.value ? (eAlign.value[activeCell.value[1]] ?? null) : null);
const colType     = computed(() => activeCell.value ? (eTypes.value[activeCell.value[1]] ?? "text") : "text");
const colDecimals = computed(() => activeCell.value ? (eDecs.value[activeCell.value[1]] ?? -1) : -1);
const activeCellBold = computed(() => {
  if (!activeCell.value) return false;
  const [ri, ci] = activeCell.value;
  return !!(boldCols.value[ci] || boldCells.value[`${ri},${ci}`] || boldRows.value[ri]);
});
const activeCellItalic = computed(() => {
  if (!activeCell.value) return false;
  const [ri, ci] = activeCell.value;
  return !!(italicCols.value[ci] || italicCells.value[`${ri},${ci}`] || italicRows.value[ri]);
});
const activeCellStrike = computed(() => {
  if (!activeCell.value) return false;
  const [ri, ci] = activeCell.value;
  return !!(strikeCols.value[ci] || strikeCells.value[`${ri},${ci}`] || strikeRows.value[ri]);
});

const activeCellWrap = computed(() => {
  if (!activeCell.value) return false;
  const [ri, ci] = activeCell.value;
  return isWrapCell(ri, ci);
});

// ─── Formula bar ──────────────────────────────────────────────────────────────
const formulaBarValue = ref("");
const formulaPreview  = ref(null);
const isErrPreview = computed(() => isErrorValue(formulaPreview.value));

watch(activeCell, () => {
  if (!activeCell.value) { formulaBarValue.value = ""; formulaPreview.value = null; return; }
  const [ri, ci] = activeCell.value;
  // For checkbox/emoji columns, show the raw stored value in the formula bar
  formulaBarValue.value = ri === -1 ? (eHead.value[ci] ?? "") : (eCells.value[ri]?.[ci] ?? "");
  updateFormulaPreview();
});

function updateFormulaPreview() {
  const val = formulaBarValue.value;
  if (!val.startsWith("=") || !activeCell.value || activeCell.value[0] < 0) { formulaPreview.value = null; return; }
  const [ri, ci] = activeCell.value;
  const result = evaluateFormulaAt(val, ri, ci, eCells.value);
  formulaPreview.value = typeof result === "number"
    ? fmtNum(result, eTypes.value[ci] ?? "text", eDecs.value[ci] ?? -1, locale.value)
    : String(result);
}

function applyFormulaBar() {
  if (!activeCell.value) return;
  const [ri, ci] = activeCell.value;
  if (ri === -1) {
    eHead.value[ci] = formulaBarValue.value;
  } else {
    // Detect wide-formula syntax: C$=A$+B$ or 3$=1$+2$
    const val = formulaBarValue.value.trim();
    if (/^[A-Z]+\$\s*=/i.test(val) || /^\d+\$\s*=/.test(val)) {
      applyWideFormula(val);
      commitCellEdit(ri, ci);
      updateFormulaPreview();
      return;
    }
    ensureRow(ri); eCells.value[ri][ci] = formulaBarValue.value;
    if (formulaBarValue.value.includes("\n")) wrapForLineBreaks(ri, ci);
  }
  commitCellEdit(ri, ci);
  updateFormulaPreview();
}
// Alt+Enter in the formula bar adds a line break (body cells only).
function barLineBreak(e) {
  if (!activeCell.value || activeCell.value[0] < 0) return;
  const el = e.target, start = el.selectionStart, end = el.selectionEnd;
  formulaBarValue.value = `${el.value.slice(0, start)}\n${el.value.slice(end)}`;
  nextTick(() => el.setSelectionRange(start + 1, start + 1));
}
watch(formulaBarValue, () => nextTick(() => { if (barEl.value) autosize(barEl.value); }));
const barEl = ref(null);
function cancelFormulaBar() {
  if (!activeCell.value) return;
  const [ri, ci] = activeCell.value;
  formulaBarValue.value = ri === -1 ? (eHead.value[ci] ?? "") : (eCells.value[ri]?.[ci] ?? "");
  formulaPreview.value = null;
}
function insertExample(ex) {
  if (!activeCell.value || activeCell.value[0] === -1) return;
  formulaBarValue.value = ex;
  applyFormulaBar();
}

// ─── Saving state / notices ───────────────────────────────────────────────────
const saving = ref(false);
const notice = ref("");
const noticeIsError = ref(false);
function showNotice(message, isError = false) { notice.value = message; noticeIsError.value = isError; }

/** Current sheet as validated, plain data (never reactive proxies). */
function collectData() {
  return normalizeSpreadsheet({
    head: eHead.value, rows: eCells.value, align: eAlign.value,
    types: eTypes.value, decimals: eDecs.value, locale: locale.value,
    tintCells: tintCells.value, tintCols: tintCols.value, tintRows: tintRows.value,
    textColors: textColors.value,
    boldCols: boldCols.value, boldCells: boldCells.value, boldRows: boldRows.value,
    italicCols: italicCols.value, italicCells: italicCells.value, italicRows: italicRows.value,
    strikeCols: strikeCols.value, strikeCells: strikeCells.value, strikeRows: strikeRows.value,
    wrapCols: wrapCols.value, wrapCells: wrapCells.value, wrapRows: wrapRows.value,
    colWidths: colWidths.value, rowHeights: rowHeights.value,
    borderColor: borderColor.value, borderWidth: borderWidth.value,
    headerBg: headerBg.value, headerText: headerText.value,
    headerAlign: headerAlign.value,
    headerBorderColor: headerBorderColor.value, headerBorderWidth: headerBorderWidth.value,
    checkboxColors: checkboxColors.value,
    fontFamilyCells: fontFamilyCells.value, fontFamilyCols: fontFamilyCols.value, fontFamilyRows: fontFamilyRows.value,
    fontSizeCells: fontSizeCells.value, fontSizeCols: fontSizeCols.value, fontSizeRows: fontSizeRows.value,
  });
}

// ─── Undo / redo (edit mode) ──────────────────────────────────────────────────
// Snapshots of the whole sheet. Changes made within 700 ms of each other (typing)
// count as one step.
const undoCount = ref(0);
const redoCount = ref(0);
let undoSnaps = [];
let redoSnaps = [];
let restoring = false;
let inBurst = false;
let burstTimer = null;
const UNDO_LIMIT = 100;

function syncHistory() { undoCount.value = undoSnaps.length; redoCount.value = redoSnaps.length; }
function resetHistory() { undoSnaps = []; redoSnaps = []; inBurst = false; clearTimeout(burstTimer); syncHistory(); }

watch(() => (isEditing.value ? JSON.stringify(collectData()) : null), (cur, prev) => {
  if (restoring || cur === null || prev === null || cur === prev) return;
  if (!inBurst) {
    undoSnaps.push(prev);
    if (undoSnaps.length > UNDO_LIMIT) undoSnaps.shift();
    inBurst = true;
  }
  clearTimeout(burstTimer);
  burstTimer = setTimeout(() => { inBurst = false; }, 700);
  redoSnaps = [];
  syncHistory();
});

async function restoreSnapshot(json) {
  restoring = true;
  inBurst = false;
  applyData(JSON.parse(json));
  const a = activeCell.value;
  if (a && (a[0] >= numRows.value || a[1] >= numCols.value)) { activeCell.value = null; editingCell.value = null; }
  await nextTick();
  restoring = false;
  syncHistory();
}
function undo() {
  if (!undoSnaps.length) return;
  redoSnaps.push(JSON.stringify(collectData()));
  return restoreSnapshot(undoSnaps.pop());
}
function redo() {
  if (!redoSnaps.length) return;
  undoSnaps.push(JSON.stringify(collectData()));
  return restoreSnapshot(redoSnaps.pop());
}

// Ctrl/Cmd+S saves; Ctrl/Cmd+Z / Y undo and redo unless a text field has focus
// (the browser then undoes the typing itself).
function onRootKeydown(e) {
  if (!isEditing.value || !(e.ctrlKey || e.metaKey)) return;
  const key = e.key.toLowerCase();
  if (key === "s") { e.preventDefault(); e.stopPropagation(); commitSave(); return; }
  if (e.target.closest?.("input, textarea, select")) return;
  if (key === "z" && !e.shiftKey) { e.preventDefault(); undo(); }
  else if (key === "y" || (key === "z" && e.shiftKey)) { e.preventDefault(); redo(); }
}

// ─── Editing lifecycle ────────────────────────────────────────────────────────
function startEditing() { cloneFromProp(); notice.value = ""; resetHistory(); isEditing.value = true; }
function cancelEditing() {
  if (saving.value) return;
  isEditing.value = false; activeCell.value = null; editingCell.value = null;
  formulaBarValue.value = ""; formulaPreview.value = null; notice.value = "";
  cloneFromProp();
}
async function commitSave() {
  if (saving.value) return;
  const data = collectData();
  notice.value = "";
  saving.value = true;
  try {
    if (typeof props.onSave === "function") await props.onSave({ data, block: buildSpreadsheetBlock(data) });
    isEditing.value = false; activeCell.value = null; editingCell.value = null;
    formulaBarValue.value = ""; formulaPreview.value = null;
  } catch (err) {
    showNotice(err?.message || "The spreadsheet could not be saved.", true);
  } finally {
    saving.value = false;
  }
}

// ─── Cell refs / focus ────────────────────────────────────────────────────────
function setCellRef(el, ri, ci) { if (el) cellRefs[`${ri},${ci}`] = el; else delete cellRefs[`${ri},${ci}`]; }
function focusCell(ri, ci) {
  nextTick(() => {
    (cellRefs[`${ri},${ci}`] ?? gridEl.value)?.focus({ preventScroll: true });
    scrollToCell(ri, ci);
  });
}
function focusGrid() { nextTick(() => gridEl.value?.focus({ preventScroll: true })); }
function scrollToCell(ri, ci) {
  gridEl.value?.querySelector(`td[data-r="${ri}"][data-c="${ci}"]`)?.scrollIntoView({ block: "nearest", inline: "nearest" });
}
// Puts the caret at the end of the cell editor and sizes it to its text.
function focusEditor(ri, ci) {
  nextTick(() => {
    const el = cellRefs[`${ri},${ci}`];
    if (!el) return;
    el.focus({ preventScroll: true });
    autosize(el);
    el.setSelectionRange?.(el.value.length, el.value.length);
  });
}
function autosize(el) {
  el.style.height = "auto";
  el.style.height = `${el.scrollHeight}px`;
}

// ─── Cell selection ───────────────────────────────────────────────────────────
function selectCell(ri, ci) { editingCell.value = null; activeCell.value = [ri, ci]; }
// A click only selects; double-click, F2, Enter or typing starts editing.

function selectRow(ri, extend = false) {
  if (extend && selKind.value === "rows" && activeCell.value) { selFocus.value = [ri, 0]; }
  else { selectCell(ri, 0); selKind.value = "rows"; }
  focusGrid();
}
function selectCol(ci, extend = false) {
  if (extend && selKind.value === "cols" && activeCell.value) { selFocus.value = [-1, ci]; }
  else { selectCell(-1, ci); selKind.value = "cols"; }
  focusGrid();
}
function selectAll() {
  selectCell(-1, 0);
  selKind.value = "cols";
  selFocus.value = [-1, numCols.value - 1];
  focusGrid();
}
// Shift+click / Shift+arrows: grow the selection from the active cell to (ri, ci).
function extendTo(ri, ci) {
  if (selKind.value !== "cells") selKind.value = "cells";
  selFocus.value = [ri, ci];
}
function extendSelection(dr, dc) {
  if (!activeCell.value) return;
  const corner = moveCorner(null, selFocus.value ?? activeCell.value, selKind.value, dr, dc, numRows.value, numCols.value);
  selFocus.value = corner;
  scrollToCell(corner[0], corner[1]);
}

// Mouse: press selects, dragging or Shift+click extends; the same for column
// letters and row numbers.
let dragMode = null;
function onCellMouseDown(e, ri, ci) {
  // Inputs keep the caret; checkbox boxes and emoji cells select in their own click handler.
  if (!isEditing.value || e.button !== 0 || e.target.closest?.("input, textarea, .ssheet-cb-box, .ssheet-emoji-cell")) return;
  e.preventDefault();
  if (e.shiftKey && activeCell.value) extendTo(ri, ci); else selectCell(ri, ci);
  dragMode = "cells";
  focusGrid();
  // On touch screens there is no double-click and no keyboard to type with,
  // so a tap on a plain cell opens it for editing (as it always did).
  if (!e.shiftKey && window.matchMedia?.("(pointer: coarse)").matches && isPlainCell(ri, ci)) {
    dragMode = null;
    beginEdit(ri, ci);
  }
}
const isPlainCell = (ri, ci) => !["checkbox", "emoji"].includes(eTypes.value[ci] ?? "text") && !isFormula(ri, ci);
function onCellMouseEnter(ri, ci) {
  if (dragMode === "cells" && activeCell.value) selFocus.value = [ri, ci];
}
// Shift+click on a header cell extends the selection; a plain click lets the
// header's own text field take the caret.
function onHeadMouseDown(e, ci) {
  if (e.button !== 0) return;
  if (e.shiftKey && activeCell.value) { e.preventDefault(); extendTo(-1, ci); focusGrid(); }
  else dragMode = "cells";
}
function onColMouseDown(e, ci) {
  if (e.button !== 0) return;
  e.preventDefault();
  selectCol(ci, e.shiftKey);
  dragMode = "cols";
}
function onColMouseEnter(ci) { if (dragMode === "cols") selFocus.value = [-1, ci]; }
function onRowMouseDown(e, ri) {
  if (e.button !== 0) return;
  e.preventDefault();
  selectRow(ri, e.shiftKey);
  dragMode = "rows";
}
function onRowMouseEnter(ri) { if (dragMode === "rows") selFocus.value = [ri, 0]; }
function endDrag() { dragMode = null; }
onMounted(() => window.addEventListener("mouseup", endDrag));
onBeforeUnmount(() => window.removeEventListener("mouseup", endDrag));

// What the grid draws for the selection.
function selClasses(ri, ci) {
  const rg = selRange.value;
  if (!isEditing.value || !isMulti(rg) || !inRange(rg, ri, ci)) return null;
  return {
    "ssheet-sel": true,
    "ssheet-sel-t": ri === rg.r1, "ssheet-sel-b": ri === rg.r2,
    "ssheet-sel-l": ci === rg.c1, "ssheet-sel-r": ci === rg.c2,
  };
}
const colSelected = (ci) => !!selRange.value && ci >= selRange.value.c1 && ci <= selRange.value.c2;
const rowSelected = (ri) => !!selRange.value && ri >= selRange.value.r1 && ri <= selRange.value.r2;
function isCross(ri, ci) {
  if (!activeCell.value || isMulti(selRange.value)) return false;
  const [ar, ac] = activeCell.value;
  return (ar === ri && ac !== ci) || (ac === ci && ar !== ri);
}
function beginEdit(ri, ci) {
  if (!isEditing.value || ri === -1) { focusCell(ri, ci); return; }
  editingCell.value = [ri, ci];
  focusEditor(ri, ci);
}
function commitCellEdit(ri, ci) {
  if (editingCell.value?.[0] === ri && editingCell.value?.[1] === ci) editingCell.value = null;
}

// ─── Cell input ───────────────────────────────────────────────────────────────
function ensureRow(ri) { if (!eCells.value[ri]) eCells.value[ri] = Array(numCols.value).fill(""); }
function onCellInput(e, ri, ci) {
  ensureRow(ri); eCells.value[ri][ci] = e.target.value;
  formulaBarValue.value = e.target.value; updateFormulaPreview();
  autosize(e.target);
}
function onCellChange(e, ri, ci) { ensureRow(ri); eCells.value[ri][ci] = e.target.value; }

// Pasting several cells (tab/newline separated, as copied from Excel or Sheets)
// fills the grid from the active cell, adding rows as needed. A single value
// is pasted into the cell normally.
function onPaste(e, ri, ci) {
  const text = (e.clipboardData?.getData("text/plain") ?? "").replace(/[\r\n]+$/, "");
  if (!/[\t\n\r]/.test(text)) return;
  e.preventDefault();
  pasteGrid(text, ri, ci);
  editingCell.value = null;
}
// Fills the grid from (ri, ci), adding rows as needed and dropping columns that do not exist.
function pasteGrid(text, ri, ci) {
  parseDelimited(text, "\t").forEach((cells, dr) => {
    const r = ri + dr;
    while (eCells.value.length <= r) eCells.value.push(Array(numCols.value).fill(""));
    cells.forEach((value, dc) => { if (ci + dc < numCols.value) eCells.value[r][ci + dc] = value; });
  });
  formulaBarValue.value = eCells.value[ri]?.[ci] ?? "";
}
// Copy, cut and paste work on the selection while the grid itself has focus.
const gridOwnsEvent = (e) => e.target === gridEl.value && !!selRange.value;
function onGridCopy(e) {
  if (!gridOwnsEvent(e)) return;
  e.preventDefault();
  e.clipboardData.setData("text/plain", rangeToTsv(selRange.value, (r, c) => eCells.value[r]?.[c]));
}
function onGridCut(e) {
  if (!gridOwnsEvent(e)) return;
  onGridCopy(e);
  clearSelection();
}
function onGridPaste(e) {
  if (!gridOwnsEvent(e)) return;
  e.preventDefault();
  const text = (e.clipboardData?.getData("text/plain") ?? "").replace(/[\r\n]+$/, "");
  if (text === "") return;
  const rg = selRange.value;
  const r0 = Math.max(rg.r1, 0);
  const rows = parseDelimited(text, "\t");
  if (rows.length === 1 && rows[0].length === 1 && isMulti(rg)) {
    // One value pasted over a block fills the block, as in Excel.
    for (let r = r0; r <= rg.r2; r++) for (let c = rg.c1; c <= rg.c2; c++) { ensureRow(r); eCells.value[r][c] = rows[0][0]; }
    formulaBarValue.value = rows[0][0];
  } else {
    pasteGrid(text, r0, rg.c1);
  }
}
// Delete / Backspace on a selection empties its cells (a header selection empties the names).
function clearSelection() {
  const rg = selRange.value;
  if (!rg) return;
  for (let c = rg.c1; c <= rg.c2; c++) {
    if (rg.r1 === -1) eHead.value[c] = "";
    for (let r = Math.max(rg.r1, 0); r <= rg.r2; r++) { ensureRow(r); eCells.value[r][c] = ""; }
  }
  if (activeCell.value) {
    const [ar, ac] = activeCell.value;
    formulaBarValue.value = ar === -1 ? (eHead.value[ac] ?? "") : (eCells.value[ar]?.[ac] ?? "");
  }
}

// ─── Line breaks inside a cell (Alt+Enter) ───────────────────────────────────
// A cell holding a line break is switched to wrapped display so the break is
// visible, as Excel does.
function wrapForLineBreaks(ri, ci) {
  if (ri >= 0 && !isWrapCell(ri, ci)) wrapCells.value = { ...wrapCells.value, [`${ri},${ci}`]: true };
}
function insertLineBreak(el, ri, ci) {
  const start = el.selectionStart, end = el.selectionEnd;
  const value = `${el.value.slice(0, start)}\n${el.value.slice(end)}`;
  el.value = value;
  el.setSelectionRange(start + 1, start + 1);
  ensureRow(ri); eCells.value[ri][ci] = value;
  formulaBarValue.value = value; updateFormulaPreview();
  wrapForLineBreaks(ri, ci);
  autosize(el);
}

// ─── Keyboard navigation ──────────────────────────────────────────────────────
function handleKey(e, ri, ci) {
  const onGrid = e.target === gridEl.value;
  const inEdit = editingCell.value?.[0] === ri && editingCell.value?.[1] === ci;
  const mod = e.ctrlKey || e.metaKey;
  const cols = numCols.value, rc = numRows.value;
  const goto = (r, c) => { selectCell(r, c); focusCell(r, c); };

  if (e.key === "F2")     { e.preventDefault(); beginEdit(ri, ci); return; }
  if (e.key === "Escape") { e.preventDefault(); commitCellEdit(ri, ci); goto(ri, ci); return; }
  if (e.key === "Tab") {
    e.preventDefault(); commitCellEdit(ri, ci);
    const nc = ci + (e.shiftKey ? -1 : 1);
    if (nc >= 0 && nc < cols) goto(ri, nc);
    else if (!e.shiftKey && ri < rc - 1) goto(ri + 1, 0);
    else if (e.shiftKey && ri > 0) goto(ri - 1, cols - 1);
    else goto(ri, ci);
    return;
  }
  if (e.key === "Enter") {
    e.preventDefault();
    const t = eTypes.value[ci] ?? "text";
    if (inEdit && e.altKey) { insertLineBreak(e.target, ri, ci); return; }
    if (t === "checkbox" && ri >= 0 && !inEdit) {
      ensureRow(ri);
      eCells.value[ri][ci] = isCellChecked(ri, ci) ? "false" : "true";
      formulaBarValue.value = eCells.value[ri][ci];
    } else if (t === "emoji" && ri >= 0 && !inEdit) {
      openEmojiPicker(ri, ci);
    } else if (inEdit) {
      commitCellEdit(ri, ci);
      const nr = ri + (e.shiftKey ? -1 : 1);
      if (nr >= 0 && nr < rc) goto(nr, ci); else goto(ri, ci);
    } else {
      beginEdit(ri, ci);
    }
    return;
  }
  if (inEdit) return;

  const dir = { ArrowDown: [1, 0], ArrowUp: [-1, 0], ArrowRight: [0, 1], ArrowLeft: [0, -1] }[e.key];
  if (dir) {
    const [dr, dc] = dir;
    if (e.altKey) {
      e.preventDefault();
      if (dr > 0) moveRowDown(); else if (dr < 0) moveRowUp(); else if (dc > 0) moveColRight(); else moveColLeft();
    } else if (e.shiftKey && onGrid) {
      e.preventDefault(); extendSelection(dr, dc);
    } else if (onGrid && selKind.value === "cols" && dc) {
      e.preventDefault(); selectCol(Math.max(0, Math.min(cols - 1, ci + dc)));
    } else if (onGrid && selKind.value === "rows" && dr) {
      e.preventDefault(); selectRow(Math.max(0, Math.min(rc - 1, ri + dr)));
    } else if (dr > 0) {
      e.preventDefault(); if (ri < rc - 1) goto(ri + 1, ci);
    } else if (dr < 0) {
      e.preventDefault(); goto(Math.max(ri - 1, -1), ci);
    } else if (dc > 0 && ci < cols - 1) {
      e.preventDefault(); goto(ri, ci + 1);
    } else if (dc < 0 && ci > 0) {
      e.preventDefault(); goto(ri, ci - 1);
    }
    return;
  }
  if (!onGrid) return;
  if (mod && e.key.toLowerCase() === "a") { e.preventDefault(); selectAll(); return; }
  if (e.key === " " && ri >= 0 && eTypes.value[ci] === "checkbox") {
    // Space bar toggles checkbox
    e.preventDefault();
    ensureRow(ri);
    eCells.value[ri][ci] = isCellChecked(ri, ci) ? "false" : "true";
    formulaBarValue.value = eCells.value[ri][ci];
  } else if (e.key === "Backspace" || e.key === "Delete") {
    e.preventDefault(); clearSelection();
  } else if (e.key.length === 1 && !mod && ri >= 0) {
    // Typing in a selected cell replaces its content (not for checkbox and emoji columns).
    const t = eTypes.value[ci] ?? "text";
    if (t === "checkbox" || t === "emoji") return;
    e.preventDefault();
    ensureRow(ri); eCells.value[ri][ci] = e.key;
    formulaBarValue.value = e.key; updateFormulaPreview();
    editingCell.value = [ri, ci];
    focusEditor(ri, ci);
  }
}
// Keys pressed while the grid itself (not a cell editor) has focus act on the active cell.
function onGridKeydown(e) {
  if (e.target !== e.currentTarget || !activeCell.value) return;
  handleKey(e, activeCell.value[0], activeCell.value[1]);
}

// ─── Row / Col operations ─────────────────────────────────────────────────────
function addRowBelow() {
  const ri = activeCell.value?.[0] ?? numRows.value - 1;
  const at = ri === -1 ? 0 : ri + 1;
  eCells.value.splice(at, 0, Array(numCols.value).fill(""));
  remapRows(insertAt(at));
  rewriteSheetFormulas(eCells.value, { row: axisInsert(at) });
  nextTick(() => { selectCell(at, 0); focusCell(at, 0); });
}
function deleteRowAt(ri) {
  eCells.value.splice(ri, 1);
  remapRows(removeAt(ri));
  rewriteSheetFormulas(eCells.value, { row: axisDelete(ri) });
}
// Deletes every row the selection touches (at least one row always stays).
function deleteRow() {
  if (numRows.value <= 1) return;
  const rg = selRange.value;
  const rows = rg && rg.kind !== "cols" && rg.r2 >= 0 ? rangeBodyRows(rg)
    : [(activeCell.value?.[0] ?? 0) >= 0 ? activeCell.value[0] : numRows.value - 1];
  const ac = activeCell.value?.[1] ?? 0;
  for (const ri of [...rows].reverse()) if (numRows.value > 1) deleteRowAt(ri);
  nextTick(() => selectCell(Math.min(rows[0], numRows.value - 1), ac));
}
function addColRight() {
  const ci = activeCell.value?.[1] ?? numCols.value - 1; const at = ci + 1;
  eHead.value.splice(at, 0, `Col${at + 1}`); eAlign.value.splice(at, 0, null);
  eTypes.value.splice(at, 0, "text"); eDecs.value.splice(at, 0, -1);
  eCells.value.forEach(row => row.splice(at, 0, ""));
  remapCols(insertAt(at));
  rewriteSheetFormulas(eCells.value, { col: axisInsert(at) });
  nextTick(() => { selectCell(-1, at); focusCell(-1, at); });
}
function deleteColAt(ci) {
  eHead.value.splice(ci, 1); eAlign.value.splice(ci, 1);
  eTypes.value.splice(ci, 1); eDecs.value.splice(ci, 1);
  eCells.value.forEach(row => row.splice(ci, 1));
  remapCols(removeAt(ci));
  rewriteSheetFormulas(eCells.value, { col: axisDelete(ci) });
}
// Deletes every column the selection touches (at least one column always stays).
function deleteCol() {
  if (numCols.value <= 1) return;
  const cols = selRange.value ? rangeCols(selRange.value) : [activeCell.value?.[1] ?? numCols.value - 1];
  const ar = activeCell.value?.[0] ?? -1;
  for (const ci of [...cols].reverse()) if (numCols.value > 1) deleteColAt(ci);
  nextTick(() => selectCell(ar, Math.min(cols[0], numCols.value - 1)));
}

// ─── Row / Col move ───────────────────────────────────────────────────────────
// Computed guards: disable buttons when movement would go out of bounds
const canMoveRowUp    = computed(() => activeCell.value !== null && activeCell.value[0] > 0);
const canMoveRowDown  = computed(() => activeCell.value !== null && activeCell.value[0] >= 0 && activeCell.value[0] < numRows.value - 1);
const canMoveColLeft  = computed(() => activeCell.value !== null && activeCell.value[1] > 0);
const canMoveColRight = computed(() => activeCell.value !== null && activeCell.value[1] < numCols.value - 1);

// Every dictionary keyed by row or column index, grouped by key format
// (see spreadsheetMeta.js). Row/column operations remap all of them so styles
// stay with the data they belong to.
const ROW_INDEXED  = [tintRows, boldRows, italicRows, strikeRows, wrapRows, rowHeights, fontFamilyRows, fontSizeRows];
const COL_INDEXED  = [tintCols, boldCols, italicCols, strikeCols, wrapCols, colWidths, checkboxColors, fontFamilyCols, fontSizeCols];
const CELL_INDEXED = [tintCells, boldCells, italicCells, strikeCells, wrapCells, textColors, fontFamilyCells, fontSizeCells];

function remapRows(mapIndex) {
  for (const r of ROW_INDEXED)  r.value = remapAxis(r.value, "row", mapIndex, "row");
  for (const r of CELL_INDEXED) r.value = remapAxis(r.value, "row", mapIndex);
}
function remapCols(mapIndex) {
  for (const r of COL_INDEXED)  r.value = remapAxis(r.value, "col", mapIndex, "col");
  for (const r of CELL_INDEXED) r.value = remapAxis(r.value, "col", mapIndex);
}
// Formulas follow the cells they refer to: after two neighbouring rows/columns
// trade places, references are rewritten along with the styles.
function afterRowSwap(a, b) {
  remapRows(swapIndices(a, b));
  rewriteSheetFormulas(eCells.value, { row: axisSwap(a, b) });
}
function afterColSwap(a, b) {
  remapCols(swapIndices(a, b));
  rewriteSheetFormulas(eCells.value, { col: axisSwap(a, b) });
}

function moveRowUp() {
  if (!canMoveRowUp.value) return;
  const ri = activeCell.value[0];
  const ci = activeCell.value[1];
  // Swap rows in cell data
  const tmp = eCells.value[ri];
  eCells.value[ri] = eCells.value[ri - 1];
  eCells.value[ri - 1] = tmp;
  // Remap all row-keyed metadata
  afterRowSwap(ri, ri - 1);
  // Keep active cell following the moved row
  activeCell.value = [ri - 1, ci];
  nextTick(() => focusCell(ri - 1, ci));
}

function moveRowDown() {
  if (!canMoveRowDown.value) return;
  const ri = activeCell.value[0];
  const ci = activeCell.value[1];
  const tmp = eCells.value[ri];
  eCells.value[ri] = eCells.value[ri + 1];
  eCells.value[ri + 1] = tmp;
  afterRowSwap(ri, ri + 1);
  activeCell.value = [ri + 1, ci];
  nextTick(() => focusCell(ri + 1, ci));
}

function moveColLeft() {
  if (!canMoveColLeft.value) return;
  const ri = activeCell.value[0];
  const ci = activeCell.value[1];
  // Swap header and column-level arrays
  [eHead.value[ci], eHead.value[ci - 1]]   = [eHead.value[ci - 1], eHead.value[ci]];
  [eAlign.value[ci], eAlign.value[ci - 1]] = [eAlign.value[ci - 1], eAlign.value[ci]];
  [eTypes.value[ci], eTypes.value[ci - 1]] = [eTypes.value[ci - 1], eTypes.value[ci]];
  [eDecs.value[ci], eDecs.value[ci - 1]]   = [eDecs.value[ci - 1], eDecs.value[ci]];
  // Swap each row's cell values for the two columns
  eCells.value.forEach(row => { [row[ci], row[ci - 1]] = [row[ci - 1], row[ci]]; });
  // Remap all col-keyed metadata
  afterColSwap(ci, ci - 1);
  activeCell.value = [ri, ci - 1];
  nextTick(() => { if (ri === -1) focusCell(-1, ci - 1); else focusCell(ri, ci - 1); });
}

function moveColRight() {
  if (!canMoveColRight.value) return;
  const ri = activeCell.value[0];
  const ci = activeCell.value[1];
  [eHead.value[ci], eHead.value[ci + 1]]   = [eHead.value[ci + 1], eHead.value[ci]];
  [eAlign.value[ci], eAlign.value[ci + 1]] = [eAlign.value[ci + 1], eAlign.value[ci]];
  [eTypes.value[ci], eTypes.value[ci + 1]] = [eTypes.value[ci + 1], eTypes.value[ci]];
  [eDecs.value[ci], eDecs.value[ci + 1]]   = [eDecs.value[ci + 1], eDecs.value[ci]];
  eCells.value.forEach(row => { [row[ci], row[ci + 1]] = [row[ci + 1], row[ci]]; });
  afterColSwap(ci, ci + 1);
  activeCell.value = [ri, ci + 1];
  nextTick(() => { if (ri === -1) focusCell(-1, ci + 1); else focusCell(ri, ci + 1); });
}

// ─── Toolbar operations ───────────────────────────────────────────────────────
function setAlign(a) {
  if (!activeCell.value) return;
  const next = eAlign.value[activeCell.value[1]] === a ? null : a;
  for (const ci of rangeCols(selRange.value)) eAlign.value[ci] = next;
}
function setColType(t) {
  if (activeCell.value) for (const ci of rangeCols(selRange.value)) eTypes.value[ci] = t;
}
function setColDecimals(d) {
  if (activeCell.value) for (const ci of rangeCols(selRange.value)) eDecs.value[ci] = d;
}

function applyTint(c) {
  if (!activeCell.value) return;
  activeSwatch.value = c;
  writeStyle(STYLE_SLOTS.tint, c);
}
function clearTint() {
  if (!activeCell.value) return;
  activeSwatch.value = "";
  writeStyle(STYLE_SLOTS.tint, undefined);
}
function applyTextColor(c) {
  if (!activeCell.value) return;
  activeTextColor.value = c;
  writeStyle(STYLE_SLOTS.textColor, c);
}
function clearTextColor() {
  if (!activeCell.value) return;
  activeTextColor.value = "";
  writeStyle(STYLE_SLOTS.textColor, undefined);
}
function toggleBold() {
  if (activeCell.value) writeStyle(STYLE_SLOTS.bold, activeCellBold.value ? undefined : true);
}

function toggleItalic() {
  if (activeCell.value) writeStyle(STYLE_SLOTS.italic, activeCellItalic.value ? undefined : true);
}
// Header cells (row -1) are always wrapped by the viewer already, so a wrap
// flag only concerns body cells.
function toggleWrap() {
  const rg = selRange.value;
  if (!rg || rg.r2 < 0) return;
  const body = rg.kind === "cells" ? { ...rg, r1: Math.max(rg.r1, 0) } : rg;
  writeStyle(STYLE_SLOTS.wrap, activeCellWrap.value ? undefined : true, body);
}
function toggleStrike() {
  if (activeCell.value) writeStyle(STYLE_SLOTS.strike, activeCellStrike.value ? undefined : true);
}

// ─── Sort helpers ─────────────────────────────────────────────────────────────
// A sort key is { kind, v }: kind 0 = number, 1 = text, 2 = empty. Numbers sort
// before text and empty cells always come last, in both directions.
function getSortValue(ri, ci) {
  const raw = eCells.value[ri]?.[ci] ?? "";
  const colType = eTypes.value[ci] ?? "text";
  if (colType === "checkbox") return { kind: 0, v: isCheckedValue(raw) ? 1 : 0 };
  if (raw.trim() === "") return { kind: 2, v: "" };
  if (isFormulaText(raw)) {
    const r = formulaResults.value.get(`${ri},${ci}`);
    return typeof r === "number" ? { kind: 0, v: r } : { kind: 1, v: String(r).toLowerCase() };
  }
  if (colType.startsWith("date_")) {
    const p = parseDateStr(raw);
    if (p) return { kind: 0, v: Date.UTC(p.y, p.mo - 1, p.d) };
  }
  if (colType === "number" || colType.startsWith("currency_")) {
    const n = parseFloat(raw.replace(/^[\s$€£¥]+/, ""));
    if (!isNaN(n)) return { kind: 0, v: n };
  }
  return { kind: 1, v: raw.toLowerCase() };
}

function sortByCol(ci, dir) {
  // Sort data rows by column ci. dir = "asc" | "desc". The header row is unchanged.
  const sign = dir === "asc" ? 1 : -1;
  const rows = eCells.value.map((row, ri) => ({ row, ri, key: getSortValue(ri, ci) }));
  rows.sort((a, b) => {
    if (a.key.kind !== b.key.kind) return a.key.kind === 2 ? 1 : b.key.kind === 2 ? -1 : (a.key.kind - b.key.kind) * sign;
    if (a.key.kind === 2) return 0;
    const cmp = a.key.kind === 0
      ? a.key.v - b.key.v
      : a.key.v.localeCompare(b.key.v, undefined, { numeric: true });
    return cmp * sign;
  });
  const oldToNew = {};
  rows.forEach((r, newRi) => { oldToNew[r.ri] = newRi; });
  eCells.value = rows.map(r => r.row);
  remapRows(permute(oldToNew));
  // Only references to a formula's own row follow it (so =B1*C1 stays row-local);
  // references to other rows stay where they are, as in Excel.
  rewriteSheetFormulas(eCells.value, (newRi) => ({ row: axisFollowOwnRow(rows[newRi].ri, newRi) }));
  cancelFormulaBar();
}

// ─── Column/Row formula shorthands: C$ = A$ + B$ syntax ──────────────────────
// Applies a whole-column or whole-row formula template to every cell.
// "C$ = A$ + B$"  → for each row ri, set C[ri] = "=A{ri+1}+B{ri+1}"
// "3$ = 1$ + 2$"  → for each col ci, set cells[2][ci] = "={col}{1}+{col}{2}"
// Recognised operators: + - * /  and function names SUM AVG MUL etc.
function applyWideFormula(template) {
  const tmpl = template.trim();
  // Column formula: e.g.  C$ = A$ + B$   or  E$ = SUM(A$:D$)
  const colFmlMatch = tmpl.match(/^([A-Z]+)\$\s*=\s*(.+)$/i);
  if (colFmlMatch) {
    const destCi = colIndex(colFmlMatch[1].toUpperCase());
    const expr   = colFmlMatch[2].trim();
    if (destCi < 0 || destCi >= numCols.value) return false;
    for (let ri = 0; ri < numRows.value; ri++) {
      // Replace every ColLetter$ with ColLetter{ri+1}
      const cell = "=" + expr.replace(/([A-Z]+)\$/gi, (_, col) => col.toUpperCase() + (ri + 1));
      if (!eCells.value[ri]) eCells.value[ri] = Array(numCols.value).fill("");
      eCells.value[ri][destCi] = cell;
    }
    return true;
  }
  // Row formula: e.g.  3$ = 1$ + 2$   or  5$ = SUM(1$:4$)
  const rowFmlMatch = tmpl.match(/^(\d+)\$\s*=\s*(.+)$/);
  if (rowFmlMatch) {
    const destRi = parseInt(rowFmlMatch[1]) - 1;
    const expr   = rowFmlMatch[2].trim();
    if (destRi < 0 || destRi >= numRows.value) return false;
    for (let ci = 0; ci < numCols.value; ci++) {
      // Replace every RowNumber$ with ColLetter{RowNumber}
      const cell = "=" + expr.replace(/(\d+)\$/g, (_, row) => colLetter(ci) + row);
      if (!eCells.value[destRi]) eCells.value[destRi] = Array(numCols.value).fill("");
      eCells.value[destRi][ci] = cell;
    }
    return true;
  }
  return false;
}

// ─── Column / Row size helpers ───────────────────────────────────────────────
// Width a column needs for its text, measured with the fonts the cells are drawn in
// (bold, italic and per-cell font settings included). Wrapped cells only ask for up
// to FIT_WRAP_MAX, the width a wrapped column is held to anyway.
const FIT_MIN_W    = 60;
const FIT_WRAP_MAX = 320;
const FIT_SLACK    = 4;   // cell borders and rounding
function fitColWidth(ci, ctx, base) {
  const measure = (text, { family, size, weight, italic }) => {
    ctx.font = `${italic ? "italic " : ""}${weight} ${size}px ${family}`;
    return ctx.measureText(text).width;
  };
  let need = measure(eHead.value[ci] ?? "", {
    family: fontFamilyCols.value[ci] || base.family,
    size:   fontSizeCols.value[ci] || base.size,
    weight: 700, italic: false,
  }) + base.pad;
  if (eTypes.value[ci] !== "checkbox") {
    for (let ri = 0; ri < numRows.value; ri++) {
      const text = String(displayValue(ri, ci) ?? "");
      if (!text) continue;
      const wrap = isWrapCell(ri, ci);
      const font = {
        family: getFont(ri, ci) || base.family,
        size:   getFontSize(ri, ci) || base.size,
        weight: isBoldCell(ri, ci) ? 600 : 400,
        italic: isItalicCell(ri, ci),
      };
      // Unwrapped cells show a line break as a space; wrapped ones need their longest line.
      const w = wrap
        ? Math.min(Math.max(...text.split("\n").map(l => measure(l, font))) + base.pad, FIT_WRAP_MAX)
        : measure(text.replace(/\n/g, " "), font) + base.pad;
      if (w > need) need = w;
    }
  }
  return Math.max(FIT_MIN_W, Math.ceil(need + FIT_SLACK));
}
// Fits the selected columns, or every column when no whole column is selected.
const fitColsSelected = computed(() => selRange.value?.kind === "cols");
function autoFitCols() {
  const cols = fitColsSelected.value ? rangeCols(selRange.value) : Array.from({ length: numCols.value }, (_, ci) => ci);
  const root = parseFloat(getComputedStyle(document.documentElement).fontSize) || 16;
  const grid = gridEl.value?.querySelector("table");
  const sample = gridEl.value?.querySelector(".ssheet-display");
  const sampleCs = sample ? getComputedStyle(sample) : null;
  const base = {
    family: (grid ? getComputedStyle(grid).fontFamily : "") || "system-ui, sans-serif",
    size:   root * 0.75, // .ssheet-display font-size
    pad:    sampleCs ? parseFloat(sampleCs.paddingLeft) + parseFloat(sampleCs.paddingRight) : root, // 0.5rem each side
  };
  const ctx = (autoFitCols._canvas || (autoFitCols._canvas = document.createElement("canvas"))).getContext("2d");
  const next = { ...colWidths.value };
  for (const ci of cols) next[ci] = fitColWidth(ci, ctx, base);
  colWidths.value = next;
}
function autoFitAllRows() {
  rowHeights.value = {}; // clear all manual heights → all rows auto-size
}
function openSizePopup(mode) {
  sizePopupMode.value = mode;
  if (!activeCell.value) return;
  const [ri, ci] = activeCell.value;
  sizePopupVal.value = mode === "col"
    ? (colWidths.value[ci]  ?? 110)
    : (rowHeights.value[ri] ?? 28);
  showSizePopup.value = true;
}
function applySizePopup() {
  if (!activeCell.value) { showSizePopup.value = false; return; }
  const [ri, ci] = activeCell.value;
  const v = Math.max(20, parseInt(sizePopupVal.value) || 0);
  if (sizePopupMode.value === "col") {
    colWidths.value  = { ...colWidths.value,  [ci]: v };
  } else {
    rowHeights.value = { ...rowHeights.value, [ri]: v };
  }
  showSizePopup.value = false;
}

// ─── Import helpers ──────────────────────────────────────────────────────────

/** Apply imported data (head, rows, align?) to working state with auto type detection. */
function applyImport({ head, rows, align }) {
  const cols = head.length;
  eHead.value  = head;
  eCells.value = rows;
  eAlign.value = align ? align : Array(cols).fill(null);
  eTypes.value = Array.from({ length: cols }, (_, ci) =>
    detectColType(rows.map(r => r[ci] ?? ""))
  );
  eDecs.value = Array(cols).fill(-1);
  // Imported content replaces the sheet, so styles of the old rows/columns no longer apply.
  for (const r of [...ROW_INDEXED, ...COL_INDEXED, ...CELL_INDEXED]) r.value = {};
  showMdImportModal.value = false;
  mdImportText.value      = "";
}

function importCSV() {
  const input = document.createElement("input");
  input.type = "file"; input.accept = ".csv,.tsv,.txt,text/csv,text/tab-separated-values,text/plain";
  input.onchange = async () => {
    const file = input.files?.[0]; if (!file) return;
    const result = parseCSV(await file.text());
    if (result) applyImport(result);
    else showNotice("Could not read that file as CSV. Check that the first row holds the column names.", true);
  };
  input.click();
}

function importMarkdown() {
  showMdImportModal.value = true;
  nextTick(() => document.querySelector(".ssheet-md-import-textarea")?.focus());
}

function confirmMarkdownImport() {
  const result = parseMarkdownTableImport(mdImportText.value);
  if (result) { applyImport(result); }
  else {
    showMdImportModal.value = false;
    showNotice("Could not read the markdown table. It needs a header row, a separator row (|---|) and data rows.", true);
  }
}

// ─── Column helpers ───────────────────────────────────────────────────────────
function colTypeIcon(ci) { return { number: "#", currency_usd: "$", currency_eur: "€", currency_gbp: "£", currency_jpy: "¥", date_textual: "📅", checkbox: "☑", emoji: "😊" }[eTypes.value[ci]] ?? ""; }
function alignStyle(ci) { const a = eAlign.value[ci]; return a === "center" ? "center" : a === "right" ? "right" : "left"; }

// ─── Style helpers ────────────────────────────────────────────────────────────
function getTint(ri, ci)      { return tintCells.value[`${ri},${ci}`] ?? tintCols.value[ci] ?? tintRows.value[ri] ?? null; }
function getTextColor(ri, ci) { return textColors.value[`${ri},${ci}`] ?? textColors.value[`col:${ci}`] ?? textColors.value[`row:${ri}`] ?? null; }
function isBoldCell(ri, ci)   { return !!(boldCols.value[ci] || boldCells.value[`${ri},${ci}`] || boldRows.value[ri]); }
function isItalicCell(ri, ci) { return !!(italicCols.value[ci] || italicCells.value[`${ri},${ci}`] || italicRows.value[ri]); }
const wrapBoundCols = computed(() => {
  const cols = new Set(Object.keys(wrapCols.value).map(Number));
  if (Object.keys(wrapRows.value).length) for (let ci = 0; ci < numCols.value; ci++) cols.add(ci);
  for (const key of Object.keys(wrapCells.value)) cols.add(Number(key.split(",")[1]));
  return cols;
});
function isWrapCell(ri, ci)   { return !!(wrapCols.value[ci] || wrapCells.value[`${ri},${ci}`] || wrapRows.value[ri]); }
function isStrikeCell(ri, ci) { return !!(strikeCols.value[ci] || strikeCells.value[`${ri},${ci}`] || strikeRows.value[ri]); }

function _headerBaseParts(ci) {
  const parts = [];
  if (headerBg.value)    parts.push(`background:${headerBg.value}`);
  if (headerTextDisplay.value) parts.push(`color:${headerTextDisplay.value}`);
  if (headerAlign.value) parts.push(`text-align:${headerAlign.value}`);
  if (headerBorderColor.value) {
    const bw = headerBorderWidth.value || borderWidth.value || 1;
    parts.push(`border-color:${headerBorderColor.value};border-width:${bw}px`);
  }
  // Per-column font (col scope) also applies to the header cell in that column
  if (ci !== undefined) {
    const ff = fontFamilyCols.value[ci];
    const fs = fontSizeCols.value[ci];
    if (ff) parts.push(`font-family:${ff}`);
    if (fs) parts.push(`font-size:${fs}px`);
  }
  return parts;
}
function headStyle(ci) {
  const isActive = activeCell.value && activeCell.value[0] === -1 && activeCell.value[1] === ci;
  const isCol    = activeCell.value && activeCell.value[1] === ci && activeCell.value[0] !== -1;
  const parts    = _headerBaseParts(ci);
  if (isActive) parts.push("outline:2px solid rgb(var(--theme-brand,248 166 107));outline-offset:-2px;");
  else if (isCol && !headerBg.value) parts.push("background:rgb(var(--theme-brand,248 166 107)/0.07);");
  return parts.join(";");
}
function viewHeadStyle(ci) {
  return _headerBaseParts(ci).join(";");
}
function gutterStyle(ri) {
  return activeCell.value && activeCell.value[0] === ri
    ? "background:rgb(var(--theme-brand,248 166 107)/0.15);color:rgb(var(--theme-brand,248 166 107));"
    : "";
}
function colStyle(ci) {
  const w = colWidths.value[ci];
  return w ? `width:${w}px; min-width:${w}px; max-width:${w}px;` : "min-width:100px;";
}
function rowStyle(ri) {
  const h = rowHeights.value[ri];
  return h ? `height:${h}px;` : "";
}
// A tint is stored as one opaque colour. Unless the cell also has its own text
// colour (the two were chosen as a pair), it is drawn through --ssheet-tint so
// the dark theme can blend it in translucently, like callouts.
function adaptiveTintRgb(ri, ci) {
  const tint = getTint(ri, ci);
  return tint && !getTextColor(ri, ci) ? colorToRgbTriplet(tint) : null;
}
function cellStyle(ri, ci) {
  const tint = getTint(ri, ci);
  const parts = [colStyle(ci)];
  // A column holding wrapped text, without a set width, is held to a readable width.
  if (wrapBoundCols.value.has(ci) && !colWidths.value[ci]) parts.push("max-width:20rem");
  if (tint) {
    const rgb = adaptiveTintRgb(ri, ci);
    parts.push(rgb ? `--ssheet-tint:${rgb}` : `background:${tint}`);
  }
  if (borderColor.value) parts.push(`border-color:${borderColor.value}; border-width:${borderWidth.value}px;`);
  return parts.join(";");
}
// Native tooltip with the full text, only when the cell is actually cut off.
function titleIfTruncated(e) {
  const el = e.currentTarget;
  el.title = el.scrollWidth > el.clientWidth || el.scrollHeight > el.clientHeight ? el.textContent.trim() : "";
}
function displayStyle(ri, ci) {
  const style = { textAlign: alignStyle(ci) };
  const tint      = getTint(ri, ci);
  const textColor = getTextColor(ri, ci);
  if (isBoldCell(ri, ci))   style.fontWeight = "600";
  if (isItalicCell(ri, ci)) style.fontStyle  = "italic";
  if (isStrikeCell(ri, ci)) style.textDecoration = "line-through";
  // With a manual row height the wrapped text is clipped to it instead of growing the row.
  if (isWrapCell(ri, ci) && rowHeights.value[ri]) {
    style.maxHeight = rowHeights.value[ri] + "px";
    style.boxSizing = "border-box"; // the viewer's own styles may set content-box
  }
  if (textColor) {
    // A text colour set together with a fill is a pair and is shown as picked.
    style.color = tint ? textColor : guardedTextColor(textColor, themeBg.value);
  } else if (isFormula(ri, ci) && !isError(ri, ci) && !tint) {
    style.color = "rgb(var(--theme-brand,248 166 107))";
  }
  const ff = getFont(ri, ci);
  const fs = getFontSize(ri, ci);
  if (ff) style.fontFamily = ff;
  if (fs) style.fontSize   = fs + "px";
  return style;
}

// ─── Font family / size helpers ───────────────────────────────────────────────
function getFont(ri, ci) {
  return fontFamilyCells.value[`${ri},${ci}`] ?? fontFamilyCols.value[ci] ?? fontFamilyRows.value[ri] ?? "";
}
function getFontSize(ri, ci) {
  return fontSizeCells.value[`${ri},${ci}`] ?? fontSizeCols.value[ci] ?? fontSizeRows.value[ri] ?? "";
}
function applyFont(f) {
  if (activeCell.value) writeStyle(STYLE_SLOTS.fontFamily, f);
}
function clearFont() {
  if (activeCell.value) writeStyle(STYLE_SLOTS.fontFamily, undefined);
}
function applyFontSize(px) {
  const v = parseInt(px);
  if (!activeCell.value || isNaN(v) || v < 4) return;
  writeStyle(STYLE_SLOTS.fontSize, v);
}
function clearFontSize() {
  if (activeCell.value) writeStyle(STYLE_SLOTS.fontSize, undefined);
}
function onFontSizeSelect(val) {
  const v = parseInt(val);
  if (!isNaN(v) && v >= 4) applyFontSize(v);
  else if (!val || val === "") clearFontSize();
}

// ─── Checkbox helpers ─────────────────────────────────────────────────────────
function isCellChecked(ri, ci) {
  return isCheckedValue(eCells.value[ri]?.[ci] ?? "");
}
function toggleCheckboxDirect(ri, ci) {
  ensureRow(ri);
  eCells.value[ri][ci] = isCellChecked(ri, ci) ? "false" : "true";
  formulaBarValue.value = eCells.value[ri][ci];
}
const CB_DEFAULT_COLOR = "#3b82f6";
function cbBoxStyle(ci, checked) {
  const color = checkboxColors.value[ci] || CB_DEFAULT_COLOR;
  if (checked) {
    return {
      background: color,
      borderColor: color,
    };
  }
  return {
    background: "transparent",
    borderColor: color,
  };
}
function applyCheckboxColor(c) {
  if (!activeCell.value) return;
  activeCheckboxColor.value = c;
  const next = { ...checkboxColors.value };
  for (const ci of rangeCols(selRange.value)) next[ci] = c;
  checkboxColors.value = next;
}
function clearCheckboxColor() {
  if (!activeCell.value) return;
  activeCheckboxColor.value = "";
  const next = { ...checkboxColors.value };
  for (const ci of rangeCols(selRange.value)) delete next[ci];
  checkboxColors.value = next;
}

// ─── Emoji helpers ────────────────────────────────────────────────────────────
function clearEmoji(ri, ci) {
  ensureRow(ri);
  eCells.value[ri][ci] = "";
  if (activeCell.value?.[0] === ri && activeCell.value?.[1] === ci) {
    formulaBarValue.value = "";
  }
}
function clearEmojiFromPicker() {
  if (!emojiPickerTarget.value) return;
  const [ri, ci] = emojiPickerTarget.value;
  clearEmoji(ri, ci);
  showEmojiPicker.value = false;
}
function openEmojiPicker(ri, ci) {
  emojiPickerTarget.value = [ri, ci];
  emojiSearch.value = "";
  emojiCat.value = "smileys";
  showEmojiPicker.value = true;
}
function insertEmoji(e) {
  if (!emojiPickerTarget.value) return;
  const [ri, ci] = emojiPickerTarget.value;
  ensureRow(ri);
  eCells.value[ri][ci] = e;
  // Track recent
  emojiRecent.value = [e, ...emojiRecent.value.filter(x => x !== e)].slice(0, 20);
  showEmojiPicker.value = false;
}
// Computed activeCheckboxColor watcher for toolbar highlight
watch(activeCell, () => {
  if (!activeCell.value) { activeCheckboxColor.value = ""; return; }
  const ci = activeCell.value[1];
  activeCheckboxColor.value = checkboxColors.value[ci] ?? "";
});

// ─── Formulas ─────────────────────────────────────────────────────────────────
// Every formula cell is evaluated once per change, so dependencies are shared
// and circular references are caught (see spreadsheetFormula.js).
const formulaResults = computed(() => createSheetEvaluator(eCells.value).results);

function isFormula(ri, ci) { return isFormulaText(eCells.value[ri]?.[ci]); }
function isError(ri, ci)   { return isErrorValue(formulaResults.value.get(`${ri},${ci}`)); }

function displayValue(ri, ci) {
  const raw = eCells.value[ri]?.[ci] ?? "";
  const colType = eTypes.value[ci] ?? "text";
  const dec = eDecs.value[ci] ?? -1;

  if (colType === "checkbox") return isCheckedValue(raw) ? "☑" : "☐";
  if (colType === "emoji") return raw;

  if (isFormulaText(raw)) {
    return fmtNum(formulaResults.value.get(`${ri},${ci}`), colType, dec, locale.value);
  }
  // Dates are parsed from their text, never with parseFloat ("07-04-2026" would read as 7).
  if (colType.startsWith("date_") && raw.trim() !== "") {
    const p = parseDateStr(raw);
    return p ? fmtDateParts(p, colType) : raw;
  }
  const num = parseFloat(raw);
  if (!isNaN(num) && raw.trim() !== "" && (colType !== "text" || dec >= 0)) return fmtNum(num, colType, dec, locale.value);
  return raw;
}
// ─── Ribbon context ───────────────────────────────────────────────────────────
// SpreadsheetToolbar.vue reads and drives the editing state through this
// object (refs unwrap, so `ctx.locale = "de-DE"` writes the ref). Keep this
// after every declaration it lists.
provide("ssheetToolbar", reactive({
  undo, redo, undoCount, redoCount, addRowBelow, deleteRow, addColRight, deleteCol, moveRowUp,
  moveRowDown, moveColLeft, moveColRight, canMoveRowUp, canMoveRowDown, canMoveColLeft,
  canMoveColRight, activeCell, selectionLabel, colAlign, setAlign, colType, setColType, colDecimals,
  setColDecimals, locale, CHECKBOX_SWATCHES, activeCheckboxColor, applyCheckboxColor,
  clearCheckboxColor, SWATCHES, activeSwatch, applyTint, clearTint, TEXT_SWATCHES,
  activeTextColor, applyTextColor, clearTextColor, activeCellBold, activeCellItalic,
  activeCellStrike, toggleBold, toggleItalic, toggleStrike, showFontPanel, fontSearch,
  filteredFonts, activeFontFamily, applyFont, clearFont, FONT_SIZES, activeFontSize,
  onFontSizeSelect, clearFontSize, sortByCol, autoFitCols, fitColsSelected, autoFitAllRows, openSizePopup,
  borderColor, borderWidth, headerAlign, headerBg, headerText, headerBorderColor,
  headerBorderWidth, importCSV, importMarkdown, activeCellWrap, toggleWrap,
}));
</script>

<style>
.ssheet-root { border:1px solid rgb(var(--theme-border,226 232 240)); border-radius:10px; overflow:hidden; margin:1rem 0; font-family:"Poppins",system-ui,sans-serif; background:rgb(var(--theme-background,255 255 255)); box-shadow:0 1px 4px rgba(0,0,0,0.06); transition:box-shadow 0.15s; display:flex; flex-direction:column; max-height:80vh; }
.ssheet-root--editing { box-shadow:0 0 0 2px rgb(var(--theme-brand,248 166 107)/0.35),0 2px 12px rgba(0,0,0,0.1); max-height:90vh; }
/* Header */
.ssheet-header { display:flex; align-items:center; justify-content:space-between; padding:0.4rem 0.75rem; background:rgb(var(--theme-surface,241 245 249)); border-bottom:1px solid rgb(var(--theme-border,226 232 240)); gap:0.5rem; }
.ssheet-header-left,.ssheet-header-right { display:flex; align-items:center; gap:0.4rem; }
.ssheet-icon  { font-size:0.95rem; line-height:1; }
.ssheet-title { font-size:0.72rem; font-weight:600; color:rgb(var(--theme-text,15 23 42)); letter-spacing:0.03em; }
.ssheet-badge { font-size:0.6rem; font-family:monospace; padding:0.1rem 0.4rem; border-radius:99px; background:rgb(var(--theme-brand,248 166 107)/0.12); color:rgb(var(--theme-brand,248 166 107)); font-weight:600; }
.ssheet-badge--edit { background:rgb(59 130 246/0.12); color:#3b82f6; }
.ssheet-hbtn { font-size:0.68rem; padding:0.2rem 0.6rem; border-radius:0.3rem; cursor:pointer; border:1px solid rgb(var(--theme-border,226 232 240)); background:rgb(var(--theme-background,255 255 255)); color:rgb(var(--theme-text,15 23 42)); transition:border-color 0.12s,background 0.12s; white-space:nowrap; }
.ssheet-hbtn:hover { border-color:rgb(var(--theme-brand,248 166 107)/0.5); background:rgb(var(--theme-brand,248 166 107)/0.06); }
.ssheet-hbtn--save { background:rgb(var(--theme-brand,248 166 107)); color:#fff; border-color:transparent; font-weight:600; }
.ssheet-hbtn--save:hover { opacity:0.88; }
.ssheet-hbtn:disabled { opacity:0.5; cursor:default; pointer-events:none; }
/* Notice banner */
.ssheet-notice { display:flex; align-items:center; justify-content:space-between; gap:0.5rem; padding:0.35rem 0.75rem; font-size:0.7rem; background:rgb(var(--theme-brand,248 166 107)/0.12); color:rgb(var(--theme-text,15 23 42)); border-bottom:1px solid rgb(var(--theme-border,226 232 240)); }
.ssheet-notice--err { background:rgba(239,68,68,0.12); color:#b91c1c; }
body.dark .ssheet-notice--err { color:#fca5a5; }
.ssheet-notice-close { border:none; background:transparent; color:inherit; cursor:pointer; font-size:0.7rem; padding:0 0.2rem; }
/* Formula bar */
.ssheet-fbar { display:flex; align-items:center; gap:0.4rem; padding:0.3rem 0.75rem; background:rgb(var(--theme-surface,241 245 249)/0.6); border-bottom:1px solid rgb(var(--theme-border,226 232 240)); }
.ssheet-fbar-ref { font-family:monospace; font-size:0.65rem; font-weight:700; min-width:2.5rem; text-align:center; padding:0.1rem 0.35rem; border-radius:4px; color:rgb(var(--theme-brand,248 166 107)); border:1px solid rgb(var(--theme-border,226 232 240)); }
.ssheet-fbar-fx { font-size:0.7rem; font-style:italic; font-weight:700; color:rgb(var(--theme-text-muted,100 116 139)); flex-shrink:0; }
.ssheet-fbar-input { flex:1; min-width:0; background:transparent; border:none; outline:none; font-size:0.72rem; font-family:monospace; color:rgb(var(--theme-text,15 23 42)); padding:0.1rem 0.25rem; resize:none; overflow-y:auto; max-height:6rem; line-height:1.4; }
.ssheet-fbar-input--formula { color:rgb(var(--theme-brand,248 166 107)); }
.ssheet-fbar-preview { font-family:monospace; font-size:0.65rem; font-weight:700; flex-shrink:0; padding:0.15rem 0.5rem; border-radius:4px; color:rgb(var(--theme-brand,248 166 107)); border:1px solid rgb(var(--theme-brand,248 166 107)/0.35); }
.ssheet-fbar-preview--err { color:#f87171; border-color:#f87171; }
/* Toolbar */
.ssheet-tb { padding:0.1rem 0.4rem; border-radius:0.25rem; font-size:0.68rem; border:1px solid rgb(var(--theme-border,226 232 240)); background:transparent; color:inherit; cursor:pointer; user-select:none; transition:border-color 0.12s,background 0.12s; white-space:nowrap; }
.ssheet-tb:hover { border-color:rgb(var(--theme-brand,248 166 107)/0.5); background:rgb(var(--theme-brand,248 166 107)/0.07); }
.ssheet-tb--on { border-color:rgb(var(--theme-brand,248 166 107)); background:rgb(var(--theme-brand,248 166 107)/0.13); color:rgb(var(--theme-brand,248 166 107)); }
.ssheet-tb--sm { padding:0.1rem 0.3rem; }
.ssheet-tb:disabled { opacity:0.35; cursor:default; pointer-events:none; }
/* Grid */
.ssheet-grid-wrap { overflow:auto; flex:1; min-height:0; }
.ssheet-table { border-collapse:collapse; min-width:max-content; width:100%; font-size:0.78rem; }
.ssheet-corner { border:1px solid rgb(var(--theme-border,226 232 240)); background:rgb(var(--theme-surface,241 245 249)); width:2rem; min-width:2rem; padding:0; }
.ssheet-col-letter { border:1px solid rgb(var(--theme-border,226 232 240)); background:rgb(var(--theme-surface,241 245 249)); min-width:100px; padding:0.15rem 0.4rem; font-size:0.62rem; font-family:monospace; color:rgb(var(--theme-text-muted,100 116 139)); text-align:center; user-select:none; transition:background 0.1s,color 0.1s; }
.ssheet-col-letter--active { background:rgb(var(--theme-brand,248 166 107)/0.15)!important; color:rgb(var(--theme-brand,248 166 107))!important; }
.ssheet-type-icon { margin-left:2px; opacity:0.5; font-size:0.55rem; }
.ssheet-gutter { border:1px solid rgb(var(--theme-border,226 232 240)); background:rgb(var(--theme-surface,241 245 249)); width:2rem; min-width:2rem; padding:0.15rem 0.25rem; font-size:0.6rem; font-family:monospace; color:rgb(var(--theme-text-muted,100 116 139)); text-align:center; user-select:none; cursor:default; transition:background 0.1s,color 0.1s; }
.ssheet-gutter-h { font-weight:700; }
.ssheet-gutter--active { background:rgb(var(--theme-brand,248 166 107)/0.15); color:rgb(var(--theme-brand,248 166 107)); }
.ssheet-head-cell { border:1px solid rgb(var(--theme-border,226 232 240)); background:rgb(var(--theme-surface,241 245 249)/0.6); padding:0; min-width:100px; }
.ssheet-head-cell--active { outline:2px solid rgb(var(--theme-brand,248 166 107)); outline-offset:-2px; }
.ssheet-cell { border:1px solid rgb(var(--theme-border,226 232 240)); padding:0; min-width:100px; transition:background 0.1s; }
.ssheet-cell--active { outline:2px solid rgb(var(--theme-brand,248 166 107)); outline-offset:-2px; }
/* Selected block: a light wash plus a frame drawn from the edge cells */
.ssheet-sel { box-shadow: inset 0 0 0 100vmax rgb(var(--theme-brand,248 166 107)/0.12), var(--sel-t,inset 0 0 #0000), var(--sel-b,inset 0 0 #0000), var(--sel-l,inset 0 0 #0000), var(--sel-r,inset 0 0 #0000); }
.ssheet-sel-t { --sel-t: inset 0 2px 0 0 rgb(var(--theme-brand,248 166 107)); }
.ssheet-sel-b { --sel-b: inset 0 -2px 0 0 rgb(var(--theme-brand,248 166 107)); }
.ssheet-sel-l { --sel-l: inset 2px 0 0 0 rgb(var(--theme-brand,248 166 107)); }
.ssheet-sel-r { --sel-r: inset -2px 0 0 0 rgb(var(--theme-brand,248 166 107)); }
.ssheet-grid-wrap:focus { outline:none; }
.ssheet-corner { cursor:pointer; }
.ssheet-col-letter, .ssheet-gutter { cursor:pointer; user-select:none; }
.ssheet-cell--cross  { background:rgb(var(--theme-brand,248 166 107)/0.04); }
.ssheet-cell.ssheet-cell--tint { background:rgb(var(--ssheet-tint)); }
.ssheet-input { display:block; width:100%; padding:0.22rem 0.5rem; background:transparent; border:none; outline:none; font-size:0.75rem; line-height:1.4; color:rgb(var(--theme-text,15 23 42)); min-height:1.65rem; min-width:100px; }
.ssheet-input--head    { font-weight:700; }
.ssheet-input--area    { resize:none; overflow:hidden; font-family:inherit; white-space:pre-wrap; overflow-wrap:anywhere; }
.ssheet-input--formula { color:rgb(var(--theme-brand,248 166 107)); }
.ssheet-view-head { padding:0.22rem 0.5rem; font-size:0.75rem; font-weight:700; color:rgb(var(--theme-text,15 23 42)); min-height:1.65rem; min-width:100px; }
.ssheet-display { padding:0.22rem 0.5rem; font-size:0.75rem; line-height:1.4; min-height:1.65rem; min-width:100px; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; user-select:none; }
/* formula cells: no forced italic — color is set via displayStyle() only */
.ssheet-display--formula { /* color set inline */ }
.ssheet-display--error   { color:#f87171!important; font-style:normal; }
.ssheet-display--wrap    { white-space:pre-wrap; overflow-wrap:anywhere; text-overflow:clip; min-width:0; }
/* Footer */
.ssheet-footer { padding:0.25rem 0.75rem; background:rgb(var(--theme-surface,241 245 249)/0.5); border-top:1px solid rgb(var(--theme-border,226 232 240)); display:flex; flex-wrap:wrap; align-items:center; gap:0.3rem 0.6rem; flex-shrink:0; }
.ssheet-footer-lbl  { font-size:0.6rem; font-weight:600; color:rgb(var(--theme-text-muted,100 116 139)); opacity:0.7; user-select:none; }
.ssheet-footer-hint { font-size:0.6rem; color:rgb(var(--theme-text-muted,100 116 139)); user-select:none; }
.ssheet-example { font-family:monospace; font-size:0.62rem; color:rgb(var(--theme-text-muted,100 116 139)); cursor:pointer; padding:0.1rem 0.35rem; border-radius:3px; transition:background 0.1s,color 0.1s; }
.ssheet-example:hover { background:rgb(var(--theme-brand,248 166 107)/0.1); color:rgb(var(--theme-text,15 23 42)); }
/* Markdown import modal */
.ssheet-md-import-overlay { position:fixed; inset:0; z-index:400; display:flex; align-items:center; justify-content:center; background:rgba(0,0,0,0.45); backdrop-filter:blur(3px); }
.ssheet-md-import-card { background:rgb(var(--theme-background,255 255 255)); border:1px solid rgb(var(--theme-border,226 232 240)); border-radius:10px; box-shadow:0 8px 32px rgba(0,0,0,0.18); width:min(540px,94vw); padding:1.25rem; display:flex; flex-direction:column; gap:0.75rem; }
.ssheet-md-import-title { font-size:0.85rem; font-weight:700; color:rgb(var(--theme-text,15 23 42)); }
.ssheet-md-import-textarea { width:100%; padding:0.5rem 0.6rem; border:1px solid rgb(var(--theme-border,226 232 240)); border-radius:6px; font-size:0.72rem; font-family:monospace; background:rgb(var(--theme-background,255 255 255)); color:rgb(var(--theme-text,15 23 42)); resize:vertical; outline:none; min-height:160px; }
.ssheet-md-import-hint { font-size:0.65rem; color:rgb(var(--theme-text-muted,100 116 139)); line-height:1.4; }
.ssheet-md-import-actions { display:flex; justify-content:flex-end; gap:0.5rem; }
/* Dark theme for import UI */
body.dark .ssheet-md-import-card { background:rgb(var(--theme-background,22 27 34)); border-color:rgb(var(--theme-border,48 54 61)); }
body.dark .ssheet-md-import-title { color:rgb(var(--theme-text,201 209 217)); }
body.dark .ssheet-md-import-textarea { background:rgb(var(--theme-surface,30 36 44)); border-color:rgb(var(--theme-border,48 54 61)); color:rgb(var(--theme-text,201 209 217)); }
body.dark .ssheet-md-import-hint { color:rgb(var(--theme-text-muted,110 118 129)); }
/* Size popup */
.ssheet-size-popup { display:flex; align-items:center; gap:0.4rem; padding:0.4rem 0.75rem; border-bottom:1px solid rgb(var(--theme-border,226 232 240)); background:rgb(var(--theme-background,255 255 255)); flex-shrink:0; }
.ssheet-size-popup-label { font-size:0.68rem; color:rgb(var(--theme-text,15 23 42)); white-space:nowrap; }
.ssheet-size-popup-input { width:4.5rem; padding:0.15rem 0.35rem; border:1px solid rgb(var(--theme-border,226 232 240)); border-radius:0.25rem; font-size:0.72rem; background:rgb(var(--theme-background,255 255 255)); color:rgb(var(--theme-text,15 23 42)); outline:none; }
body.dark .ssheet-size-popup { background:rgb(var(--theme-background,22 27 34)); border-color:rgb(var(--theme-border,48 54 61)); }
body.dark .ssheet-size-popup-label { color:rgb(var(--theme-text,201 209 217)); }
body.dark .ssheet-size-popup-input { background:rgb(var(--theme-surface,30 36 44)); border-color:rgb(var(--theme-border,48 54 61)); color:rgb(var(--theme-text,201 209 217)); }
/* Checkbox cells — CSS-drawn styled box, consistent in edit + view modes */
.ssheet-checkbox-cell { display:flex; align-items:center; justify-content:center; min-height:1.65rem; padding:0.15rem; }
.ssheet-cb-box {
  width:1rem; height:1rem; border-radius:3px; border:2px solid #3b82f6;
  display:flex; align-items:center; justify-content:center;
  flex-shrink:0; box-sizing:border-box; transition:background 0.12s, border-color 0.12s;
}
.ssheet-cb-box--checked { /* background + border set inline via cbBoxStyle */ }
.ssheet-cb-check { width:10px; height:10px; display:block; flex-shrink:0; }
/* Edit mode: clickable */
.ssheet-root--editing .ssheet-cb-box { cursor:pointer; }
.ssheet-root--editing .ssheet-cb-box:hover { opacity:0.8; }
/* Emoji cells (edit mode button) */
.ssheet-emoji-cell { display:flex; align-items:center; justify-content:center; gap:0.2rem; min-height:1.65rem; cursor:pointer; transition:background 0.1s; position:relative; }
.ssheet-emoji-cell:hover { background:rgb(var(--theme-brand,248 166 107)/0.08); }
.ssheet-emoji-display { font-size:1rem; line-height:1; }
.ssheet-emoji-clear { display:none; position:absolute; top:1px; right:1px; width:14px; height:14px; border-radius:3px; border:none; background:rgba(0,0,0,0.18); color:#fff; font-size:0.55rem; line-height:1; cursor:pointer; align-items:center; justify-content:center; padding:0; }
.ssheet-emoji-cell:hover .ssheet-emoji-clear { display:flex; }
.ssheet-emoji-clear:hover { background:rgba(239,68,68,0.75); }
.ssheet-emoji-clear-btn { color:#ef4444; border-color:#ef4444; }
.ssheet-emoji-clear-btn:hover { background:rgba(239,68,68,0.1)!important; }
/* Emoji picker modal */
.ssheet-emoji-overlay { position:fixed; inset:0; z-index:450; display:flex; align-items:center; justify-content:center; background:rgba(0,0,0,0.45); backdrop-filter:blur(3px); }
.ssheet-emoji-card { background:rgb(var(--theme-background,255 255 255)); border:1px solid rgb(var(--theme-border,226 232 240)); border-radius:10px; box-shadow:0 8px 32px rgba(0,0,0,0.18); width:min(380px,94vw); padding:1rem; display:flex; flex-direction:column; gap:0.6rem; }
.ssheet-emoji-header { display:flex; align-items:center; justify-content:space-between; }
.ssheet-emoji-search { width:100%; padding:0.35rem 0.6rem; border:1px solid rgb(var(--theme-border,226 232 240)); border-radius:6px; font-size:0.72rem; background:rgb(var(--theme-background,255 255 255)); color:rgb(var(--theme-text,15 23 42)); outline:none; }
.ssheet-emoji-search:focus { border-color:rgb(var(--theme-brand,248 166 107)/0.6); }
.ssheet-emoji-cats { display:flex; flex-wrap:wrap; gap:0.25rem; }
.ssheet-emoji-grid { display:flex; flex-wrap:wrap; gap:0.2rem; max-height:220px; overflow-y:auto; }
.ssheet-emoji-btn { width:2rem; height:2rem; font-size:1.1rem; line-height:1; display:flex; align-items:center; justify-content:center; border:1px solid transparent; border-radius:5px; cursor:pointer; background:transparent; transition:background 0.1s,border-color 0.1s; }
.ssheet-emoji-btn:hover { background:rgb(var(--theme-brand,248 166 107)/0.1); border-color:rgb(var(--theme-brand,248 166 107)/0.3); }
/* Dark theme for emoji picker */
body.dark .ssheet-emoji-card { background:rgb(var(--theme-background,22 27 34)); border-color:rgb(var(--theme-border,48 54 61)); }
body.dark .ssheet-emoji-search { background:rgb(var(--theme-surface,30 36 44)); border-color:rgb(var(--theme-border,48 54 61)); color:rgb(var(--theme-text,201 209 217)); }
/* ── Dark theme overrides ────────────────────────────────────────────────── */
body.dark .ssheet-root {
  background: rgb(var(--theme-background,30 30 40));
  border-color: rgb(var(--theme-border,55 65 81));
}
body.dark .ssheet-header {
  background: rgb(var(--theme-surface,40 44 55));
  border-color: rgb(var(--theme-border,55 65 81));
}
body.dark .ssheet-title { color: rgb(var(--theme-text,230 236 245)); }
body.dark .ssheet-hbtn {
  background: rgb(var(--theme-surface,40 44 55));
  border-color: rgb(var(--theme-border,55 65 81));
  color: rgb(var(--theme-text,230 236 245));
}
body.dark .ssheet-hbtn:hover { background: rgb(var(--theme-brand,248 166 107)/0.12); }
body.dark .ssheet-fbar {
  background: rgb(var(--theme-surface,40 44 55)/0.7);
  border-color: rgb(var(--theme-border,55 65 81));
}
body.dark .ssheet-fbar-ref { border-color: rgb(var(--theme-border,55 65 81)); }
body.dark .ssheet-fbar-input { color: rgb(var(--theme-text,230 236 245)); }
body.dark .ssheet-tb {
  border-color: rgb(var(--theme-border,55 65 81));
  color: rgb(var(--theme-text,230 236 245));
}
body.dark .ssheet-tb:hover { background: rgb(var(--theme-brand,248 166 107)/0.1); }
body.dark .ssheet-corner,
body.dark .ssheet-col-letter,
body.dark .ssheet-gutter,
body.dark .ssheet-head-cell {
  background: rgb(var(--theme-surface,40 44 55));
  border-color: rgb(var(--theme-border,55 65 81));
  color: rgb(var(--theme-text-muted,160 175 195));
}
body.dark .ssheet-cell {
  border-color: rgb(var(--theme-border,55 65 81));
}
/* 0.22 keeps the theme text at >= 4.5:1 (WCAG AA) on the palest swatch (yellow). */
body.dark .ssheet-cell.ssheet-cell--tint { background:rgb(var(--ssheet-tint) / 0.22); }
body.dark .ssheet-input { color: rgb(var(--theme-text,230 236 245)); }
body.dark .ssheet-view-head { color: rgb(var(--theme-text,230 236 245)); }
body.dark .ssheet-display { color: rgb(var(--theme-text,230 236 245)); }
body.dark .ssheet-footer {
  /* Solid surface background so example text is always readable */
  background: rgb(var(--theme-surface,40 44 55));
  border-color: rgb(var(--theme-border,55 65 81));
}
body.dark .ssheet-footer-lbl  { color: rgb(var(--theme-text-muted,160 175 195)); opacity:1; }
body.dark .ssheet-footer-hint { color: rgb(var(--theme-text-muted,160 175 195)); }
body.dark .ssheet-example {
  color: rgb(var(--theme-brand,248 166 107)/0.85);
  background: rgb(var(--theme-brand,248 166 107)/0.06);
}
body.dark .ssheet-example:hover {
  background: rgb(var(--theme-brand,248 166 107)/0.15);
  color: rgb(var(--theme-brand,248 166 107));
}
</style>
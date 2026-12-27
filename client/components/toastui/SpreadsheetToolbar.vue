<template>
  <div class="ssr" role="toolbar" aria-label="Spreadsheet tools">

    <!-- ── Tabs + history ──────────────────────────────────────────────────── -->
    <div class="ssr-tabs" role="tablist">
      <button
        v-for="t in TABS" :key="t.id"
        class="ssr-tab" :class="{ 'ssr-tab--on': tab === t.id }"
        role="tab" :aria-selected="tab === t.id"
        @click="tab = t.id"
      >{{ t.label }}</button>
      <span class="ssr-spacer"></span>
      <button class="ssr-btn ssr-btn--icon" :disabled="ctx.undoCount === 0" @click="ctx.undo()" title="Undo (Ctrl+Z)" aria-label="Undo">
        <Ico :d="mdiUndo" />
      </button>
      <button class="ssr-btn ssr-btn--icon" :disabled="ctx.redoCount === 0" @click="ctx.redo()" title="Redo (Ctrl+Y)" aria-label="Redo">
        <Ico :d="mdiRedo" />
      </button>
    </div>

    <div class="ssr-panel" role="tabpanel">

      <!-- ══ Home ═══════════════════════════════════════════════════════════ -->
      <template v-if="tab === 'home'">

        <div class="ssr-group">
          <div class="ssr-body">
            <div class="ssr-seg" role="group" aria-label="Apply to">
              <button class="ssr-btn" :class="{ 'ssr-btn--on': ctx.tintMode === 'cell' }" @click="ctx.tintMode = 'cell'"
                title="Fill, text colour, bold, italic, strikethrough and font apply to the selected cell">Cell</button>
              <button class="ssr-btn" :class="{ 'ssr-btn--on': ctx.tintMode === 'col' }" @click="ctx.tintMode = 'col'"
                title="… apply to the whole column of the selected cell">Column</button>
              <button class="ssr-btn" :class="{ 'ssr-btn--on': ctx.tintMode === 'row' }" @click="ctx.tintMode = 'row'"
                title="… apply to the whole row of the selected cell">Row</button>
            </div>
          </div>
          <div class="ssr-cap">Apply to</div>
        </div>

        <div class="ssr-group">
          <div class="ssr-body ssr-body--wrap">
            <div class="ssr-font-wrap" @click.stop>
              <button
                class="ssr-btn ssr-font-btn"
                :style="{ fontFamily: ctx.activeFontFamily || 'inherit' }"
                @click="ctx.showFontPanel = !ctx.showFontPanel"
                title="Font family"
              >{{ ctx.activeFontFamily || 'Default font' }} ▾</button>
              <div v-if="ctx.showFontPanel" class="ssr-font-panel">
                <input
                  v-model="ctx.fontSearch"
                  class="ssr-font-search"
                  placeholder="Search font…"
                  @keydown.esc.stop="ctx.showFontPanel = false"
                />
                <div class="ssr-font-list">
                  <button
                    class="ssr-font-item"
                    :class="{ 'ssr-font-item--on': ctx.activeFontFamily === '' }"
                    @click="ctx.applyFont(''); ctx.showFontPanel = false"
                  >Default</button>
                  <button
                    v-for="f in ctx.filteredFonts" :key="f"
                    class="ssr-font-item"
                    :class="{ 'ssr-font-item--on': ctx.activeFontFamily === f }"
                    :style="{ fontFamily: f }"
                    @click="ctx.applyFont(f); ctx.showFontPanel = false"
                  >{{ f }}</button>
                </div>
              </div>
            </div>
            <button class="ssr-btn ssr-btn--icon ssr-btn--x" @click="ctx.clearFont()" title="Reset font" aria-label="Reset font"><Ico :d="mdiClose" /></button>
            <select class="ssr-sel ssr-sel--size" :value="ctx.activeFontSize || ''"
              @change="ctx.onFontSizeSelect($event.target.value)" title="Font size" aria-label="Font size">
              <option value="">Auto size</option>
              <option v-for="s in ctx.FONT_SIZES" :key="s" :value="s">{{ s }}px</option>
            </select>
            <input type="number" min="6" max="96" step="1" class="ssr-num"
              :value="ctx.activeFontSize || ''" placeholder="px"
              title="Custom font size (px)" aria-label="Custom font size in pixels"
              @change="ctx.onFontSizeSelect($event.target.value)"
              @keydown.enter.prevent="ctx.onFontSizeSelect($event.target.value)" />
            <button class="ssr-btn ssr-btn--icon ssr-btn--x" @click="ctx.clearFontSize()" title="Reset font size" aria-label="Reset font size"><Ico :d="mdiClose" /></button>
            <button class="ssr-btn ssr-btn--icon" :class="{ 'ssr-btn--on': ctx.activeCellBold }"
              @click="ctx.toggleBold()" title="Bold" aria-label="Bold"><Ico :d="mdiFormatBold" /></button>
            <button class="ssr-btn ssr-btn--icon" :class="{ 'ssr-btn--on': ctx.activeCellItalic }"
              @click="ctx.toggleItalic()" title="Italic" aria-label="Italic"><Ico :d="mdiFormatItalic" /></button>
            <button class="ssr-btn ssr-btn--icon" :class="{ 'ssr-btn--on': ctx.activeCellStrike }"
              @click="ctx.toggleStrike()" title="Strikethrough" aria-label="Strikethrough"><Ico :d="mdiFormatStrikethroughVariant" /></button>
          </div>
          <div class="ssr-cap">Font</div>
        </div>

        <div class="ssr-group">
          <div class="ssr-body ssr-body--stack">
            <div class="ssr-line">
              <span class="ssr-lbl">Fill</span>
              <button
                v-for="sw in ctx.SWATCHES" :key="sw.c"
                class="ssr-swatch"
                :style="{ background: sw.c, boxShadow: ctx.activeSwatch === sw.c ? '0 0 0 2px #fff,0 0 0 3.5px ' + sw.c : 'none' }"
                :title="sw.l + ' · Shift+click to clear'"
                :aria-label="'Fill ' + sw.l"
                @click.exact="ctx.applyTint(sw.c)"
                @click.shift.prevent="ctx.clearTint()"
              ></button>
              <label class="ssr-chip" title="Custom fill colour">
                <span>+</span>
                <input type="color" class="ssr-chip-input" aria-label="Custom fill colour" @change="ctx.applyTint($event.target.value)" />
              </label>
              <button class="ssr-btn ssr-btn--sm" @click="ctx.clearTint()" title="Remove the fill">None</button>
            </div>
            <div class="ssr-line">
              <span class="ssr-lbl">Text</span>
              <button
                v-for="sw in ctx.TEXT_SWATCHES" :key="'t' + sw.c"
                class="ssr-swatch"
                :style="{ background: sw.c, boxShadow: ctx.activeTextColor === sw.c ? '0 0 0 2px #fff,0 0 0 3.5px ' + sw.c : 'none', border: sw.c === '#ffffff' ? '1px solid #ccc' : 'none' }"
                :title="sw.l + ' text · Shift+click for Auto'"
                :aria-label="'Text ' + sw.l"
                @click.exact="ctx.applyTextColor(sw.c)"
                @click.shift.prevent="ctx.clearTextColor()"
              ></button>
              <label class="ssr-chip" title="Custom text colour">
                <span>+</span>
                <input type="color" class="ssr-chip-input" aria-label="Custom text colour" @change="ctx.applyTextColor($event.target.value)" />
              </label>
              <button class="ssr-btn ssr-btn--sm" @click="ctx.clearTextColor()"
                title="Auto: remove the text colour so the text follows the theme">Auto</button>
            </div>
          </div>
          <div class="ssr-cap">Colour</div>
        </div>

        <div class="ssr-group">
          <div class="ssr-body">
            <button class="ssr-btn ssr-btn--icon" :class="{ 'ssr-btn--on': ctx.colAlign === 'left' }"
              @click="ctx.setAlign('left')" title="Align column left" aria-label="Align column left"><Ico :d="mdiFormatAlignLeft" /></button>
            <button class="ssr-btn ssr-btn--icon" :class="{ 'ssr-btn--on': ctx.colAlign === 'center' }"
              @click="ctx.setAlign('center')" title="Align column centre" aria-label="Align column centre"><Ico :d="mdiFormatAlignCenter" /></button>
            <button class="ssr-btn ssr-btn--icon" :class="{ 'ssr-btn--on': ctx.colAlign === 'right' }"
              @click="ctx.setAlign('right')" title="Align column right" aria-label="Align column right"><Ico :d="mdiFormatAlignRight" /></button>
            <button class="ssr-btn ssr-btn--icon" :class="{ 'ssr-btn--on': ctx.activeCellWrap }"
              @click="ctx.toggleWrap()" title="Wrap text onto several lines (follows Apply to)" aria-label="Wrap text"><Ico :d="mdiFormatTextWrappingWrap" /></button>
          </div>
          <div class="ssr-cap">Alignment</div>
        </div>

        <div class="ssr-group">
          <div class="ssr-body ssr-body--stack ssr-body--num">
            <label class="ssr-field"><span class="ssr-lbl">Format</span>
              <select class="ssr-sel" :value="ctx.colType" @change="ctx.setColType($event.target.value)" title="Format of the selected column">
                <option value="text">Text</option>
                <option value="number">Number</option>
                <option value="checkbox">☑ Checkbox</option>
                <option value="emoji">😊 Emoji/Symbol</option>
                <option value="currency_usd">$ USD</option>
                <option value="currency_eur">€ EUR</option>
                <option value="currency_gbp">£ GBP</option>
                <option value="currency_jpy">¥ JPY</option>
                <option value="date_iso">📅 YYYY-MM-DD</option>
                <option value="date_dmy">📅 DD-MM-YYYY</option>
                <option value="date_mdy">📅 MM/DD/YYYY</option>
                <option value="date_year">📅 YYYY</option>
                <option value="date_textual">📅 Textual (12 Apr, 12 April, 12 Apr 2026)</option>
              </select>
            </label>
            <label class="ssr-field"><span class="ssr-lbl">Decimals</span>
              <select class="ssr-sel" :value="ctx.colDecimals" @change="ctx.setColDecimals(+$event.target.value)" title="Decimal places (display only)">
                <option :value="-1">Auto</option>
                <option :value="0">0</option>
                <option :value="1">0.0</option>
                <option :value="2">0.00</option>
                <option :value="3">0.000</option>
              </select>
            </label>
            <label class="ssr-field"><span class="ssr-lbl">Locale</span>
              <select class="ssr-sel" v-model="ctx.locale" title="Locale for number, currency and date formatting">
                <option value="en-US">en-US</option>
                <option value="en-GB">en-GB</option>
                <option value="de-DE">de-DE</option>
                <option value="fr-FR">fr-FR</option>
                <option value="ja-JP">ja-JP</option>
                <option value="nl-NL">nl-NL</option>
              </select>
            </label>
          </div>
          <div class="ssr-cap">Number</div>
        </div>

        <!-- Only for checkbox columns -->
        <div v-if="ctx.colType === 'checkbox'" class="ssr-group">
          <div class="ssr-body">
            <button
              v-for="sw in ctx.CHECKBOX_SWATCHES" :key="'cb' + sw.c"
              class="ssr-swatch"
              :style="{ background: sw.c, boxShadow: ctx.activeCheckboxColor === sw.c ? '0 0 0 2px #fff,0 0 0 3.5px ' + sw.c : 'none' }"
              :title="sw.l" :aria-label="'Checkbox ' + sw.l"
              @click="ctx.applyCheckboxColor(sw.c)"
            ></button>
            <label class="ssr-chip" title="Custom checkbox colour">
              <span>+</span>
              <input type="color" class="ssr-chip-input" aria-label="Custom checkbox colour" @change="ctx.applyCheckboxColor($event.target.value)" />
            </label>
            <button class="ssr-btn ssr-btn--sm" @click="ctx.clearCheckboxColor()" title="Reset checkbox colour">Reset</button>
          </div>
          <div class="ssr-cap">Checkbox colour</div>
        </div>
      </template>

      <!-- ══ Rows & Columns ═════════════════════════════════════════════════ -->
      <template v-else-if="tab === 'rc'">

        <div class="ssr-group">
          <div class="ssr-body">
            <button class="ssr-btn" @click="ctx.addRowBelow()" title="Add row below"><Ico :d="mdiTableRowPlusAfter" /><span>Add row</span></button>
            <button class="ssr-btn" @click="ctx.deleteRow()" title="Delete row"><Ico :d="mdiTableRowRemove" /><span>Delete row</span></button>
            <button class="ssr-btn" @click="ctx.addColRight()" title="Add column right"><Ico :d="mdiTableColumnPlusAfter" /><span>Add column</span></button>
            <button class="ssr-btn" @click="ctx.deleteCol()" title="Delete column"><Ico :d="mdiTableColumnRemove" /><span>Delete column</span></button>
          </div>
          <div class="ssr-cap">Insert &amp; delete</div>
        </div>

        <div class="ssr-group">
          <div class="ssr-body">
            <button class="ssr-btn" @click="ctx.moveRowUp()" :disabled="!ctx.canMoveRowUp" title="Move row up (Alt+↑)"><Ico :d="mdiArrowUp" /><span>Row up</span></button>
            <button class="ssr-btn" @click="ctx.moveRowDown()" :disabled="!ctx.canMoveRowDown" title="Move row down (Alt+↓)"><Ico :d="mdiArrowDown" /><span>Row down</span></button>
            <button class="ssr-btn" @click="ctx.moveColLeft()" :disabled="!ctx.canMoveColLeft" title="Move column left (Alt+←)"><Ico :d="mdiArrowLeft" /><span>Column left</span></button>
            <button class="ssr-btn" @click="ctx.moveColRight()" :disabled="!ctx.canMoveColRight" title="Move column right (Alt+→)"><Ico :d="mdiArrowRight" /><span>Column right</span></button>
          </div>
          <div class="ssr-cap">Move</div>
        </div>

        <div class="ssr-group">
          <div class="ssr-body">
            <button class="ssr-btn" @click="ctx.autoFitAllCols()" title="Auto-fit all column widths to their content"><Ico :d="mdiArrowExpandHorizontal" /><span>Fit columns</span></button>
            <button class="ssr-btn" @click="ctx.autoFitAllRows()" title="Reset all rows to automatic height"><Ico :d="mdiArrowExpandVertical" /><span>Reset rows</span></button>
            <button class="ssr-btn" @click="ctx.openSizePopup('col')" title="Set the width of the selected column"><Ico :d="mdiTableColumnWidth" /><span>Column width…</span></button>
            <button class="ssr-btn" @click="ctx.openSizePopup('row')" title="Set the height of the selected row"><Ico :d="mdiTableRowHeight" /><span>Row height…</span></button>
          </div>
          <div class="ssr-cap">Size</div>
        </div>
      </template>

      <!-- ══ Style ══════════════════════════════════════════════════════════ -->
      <template v-else-if="tab === 'style'">

        <div class="ssr-group">
          <div class="ssr-body">
            <label class="ssr-colorbtn" title="Grid border colour (leave unset for the theme default)">
              <Ico :d="mdiBorderColor" /><span>Colour</span>
              <input type="color" class="ssr-chip-input" :value="ctx.borderColor || '#94a3b8'" aria-label="Grid border colour"
                @change="ctx.borderColor = $event.target.value" />
            </label>
            <select class="ssr-sel ssr-sel--narrow" :value="ctx.borderWidth" @change="ctx.borderWidth = +$event.target.value"
              title="Grid border thickness" aria-label="Grid border thickness">
              <option :value="0">Auto</option>
              <option :value="0.5">0.5px</option>
              <option :value="1">1px</option>
              <option :value="2">2px</option>
              <option :value="3">3px</option>
            </select>
            <button class="ssr-btn ssr-btn--sm" @click="ctx.borderColor = ''; ctx.borderWidth = 1" title="Reset grid borders to the default">Reset</button>
          </div>
          <div class="ssr-cap">Grid borders</div>
        </div>

        <div class="ssr-group">
          <div class="ssr-body ssr-body--wrap ssr-body--wide">
            <button class="ssr-btn ssr-btn--icon" :class="{ 'ssr-btn--on': ctx.headerAlign === 'left' }"
              @click="ctx.headerAlign = ctx.headerAlign === 'left' ? '' : 'left'" title="Align header text left" aria-label="Align header text left"><Ico :d="mdiFormatAlignLeft" /></button>
            <button class="ssr-btn ssr-btn--icon" :class="{ 'ssr-btn--on': ctx.headerAlign === 'center' }"
              @click="ctx.headerAlign = ctx.headerAlign === 'center' ? '' : 'center'" title="Align header text centre" aria-label="Align header text centre"><Ico :d="mdiFormatAlignCenter" /></button>
            <button class="ssr-btn ssr-btn--icon" :class="{ 'ssr-btn--on': ctx.headerAlign === 'right' }"
              @click="ctx.headerAlign = ctx.headerAlign === 'right' ? '' : 'right'" title="Align header text right" aria-label="Align header text right"><Ico :d="mdiFormatAlignRight" /></button>
            <label class="ssr-colorbtn" title="Header fill colour">
              <Ico :d="mdiFormatColorFill" /><span>Fill</span>
              <input type="color" class="ssr-chip-input" :value="ctx.headerBg || '#f1f5f9'" aria-label="Header fill colour"
                @change="ctx.headerBg = $event.target.value" />
            </label>
            <label class="ssr-colorbtn" title="Header text colour">
              <Ico :d="mdiFormatColorText" /><span>Text</span>
              <input type="color" class="ssr-chip-input" :value="ctx.headerText || '#0f172a'" aria-label="Header text colour"
                @change="ctx.headerText = $event.target.value" />
            </label>
            <button class="ssr-btn ssr-btn--sm" @click="ctx.headerText = ''" title="Auto: header text follows the theme">Auto text</button>
            <label class="ssr-colorbtn" title="Header border colour">
              <Ico :d="mdiBorderColor" /><span>Border</span>
              <input type="color" class="ssr-chip-input" :value="ctx.headerBorderColor || '#94a3b8'" aria-label="Header border colour"
                @change="ctx.headerBorderColor = $event.target.value" />
            </label>
            <select class="ssr-sel ssr-sel--narrow" :value="ctx.headerBorderWidth" @change="ctx.headerBorderWidth = +$event.target.value"
              title="Header border thickness (Auto = same as the grid)" aria-label="Header border thickness">
              <option :value="0">Auto</option>
              <option :value="1">1px</option>
              <option :value="2">2px</option>
              <option :value="3">3px</option>
            </select>
            <button class="ssr-btn ssr-btn--sm"
              @click="ctx.headerBg = ''; ctx.headerText = ''; ctx.headerAlign = ''; ctx.headerBorderColor = ''; ctx.headerBorderWidth = 0"
              title="Reset all header styles">Reset</button>
          </div>
          <div class="ssr-cap">Header row</div>
        </div>
      </template>

      <!-- ══ Data ═══════════════════════════════════════════════════════════ -->
      <template v-else>

        <div class="ssr-group">
          <div class="ssr-body">
            <button class="ssr-btn" @click="ctx.activeCell && ctx.sortByCol(ctx.activeCell[1], 'asc')"
              title="Sort the selected column ascending (A→Z / 0→9)"><Ico :d="mdiSortAlphabeticalAscending" /><span>Sort A→Z</span></button>
            <button class="ssr-btn" @click="ctx.activeCell && ctx.sortByCol(ctx.activeCell[1], 'desc')"
              title="Sort the selected column descending (Z→A / 9→0)"><Ico :d="mdiSortAlphabeticalDescending" /><span>Sort Z→A</span></button>
          </div>
          <div class="ssr-cap">Sort column</div>
        </div>

        <div class="ssr-group">
          <div class="ssr-body">
            <button class="ssr-btn" @click="ctx.importCSV()" title="Replace the sheet with a .csv or .tsv file"><Ico :d="mdiFileDelimited" /><span>CSV file…</span></button>
            <button class="ssr-btn" @click="ctx.importMarkdown()" title="Replace the sheet with a pasted Markdown table"><Ico :d="mdiLanguageMarkdown" /><span>Markdown table…</span></button>
          </div>
          <div class="ssr-cap">Import</div>
        </div>
      </template>
    </div>
  </div>
</template>

<script setup>
// The ribbon is a view over the sheet's editing state: SpreadsheetBlock.vue
// provides one reactive context object (refs unwrap, functions stay callable)
// and every control here reads from it or calls into it.
import { h, inject, ref } from "vue";
import {
  mdiArrowDown, mdiArrowExpandHorizontal, mdiArrowExpandVertical, mdiArrowLeft,
  mdiArrowRight, mdiArrowUp, mdiBorderColor, mdiClose, mdiFileDelimited,
  mdiFormatAlignCenter, mdiFormatAlignLeft, mdiFormatAlignRight, mdiFormatBold,
  mdiFormatColorFill, mdiFormatColorText, mdiFormatItalic,
  mdiFormatStrikethroughVariant, mdiFormatTextWrappingWrap, mdiLanguageMarkdown, mdiRedo,
  mdiSortAlphabeticalAscending, mdiSortAlphabeticalDescending,
  mdiTableColumnPlusAfter, mdiTableColumnRemove, mdiTableColumnWidth,
  mdiTableRowHeight, mdiTableRowPlusAfter, mdiTableRowRemove, mdiUndo,
} from "@mdi/js";

const ctx = inject("ssheetToolbar");

const TABS = [
  { id: "home",  label: "Home" },
  { id: "rc",    label: "Rows & Columns" },
  { id: "style", label: "Style" },
  { id: "data",  label: "Data" },
];
const tab = ref("home");

const Ico = (props) => h("svg", { class: "ssr-ico", viewBox: "0 0 24 24", "aria-hidden": "true" }, [h("path", { d: props.d })]);
Ico.props = ["d"];
</script>

<style>
.ssr { flex-shrink:0; border-bottom:1px solid rgb(var(--theme-border,226 232 240)); background:rgb(var(--theme-background,255 255 255)); }
.ssr-tabs { display:flex; align-items:center; gap:0.15rem; padding:0.2rem 0.5rem 0; border-bottom:1px solid rgb(var(--theme-border,226 232 240)); background:rgb(var(--theme-surface,241 245 249)/0.6); }
.ssr-spacer { flex:1; }
.ssr-tab { padding:0.3rem 0.8rem; font-size:0.72rem; border:1px solid transparent; border-bottom:none; border-radius:6px 6px 0 0; background:transparent; color:rgb(var(--theme-text-muted,100 116 139)); cursor:pointer; white-space:nowrap; margin-bottom:-1px; }
.ssr-tab:hover { color:rgb(var(--theme-text,15 23 42)); }
.ssr-tab--on { background:rgb(var(--theme-background,255 255 255)); color:rgb(var(--theme-brand,248 166 107)); font-weight:600; border-color:rgb(var(--theme-border,226 232 240)); }

.ssr-panel { display:flex; flex-wrap:wrap; align-items:stretch; padding:0.3rem 0.5rem; row-gap:0.3rem; }
.ssr-group { display:flex; flex-direction:column; justify-content:space-between; padding:0 0.25rem; border-right:1px solid rgb(var(--theme-border,226 232 240)); }
.ssr-group:first-child { padding-left:0; }
.ssr-group:last-child { border-right:none; }
.ssr-body { display:flex; align-items:center; gap:0.15rem; flex:1; }
.ssr-body--wrap { flex-wrap:wrap; max-width:236px; }
.ssr-body--wide { max-width:520px; }
.ssr-body--stack { flex-direction:column; align-items:flex-start; justify-content:center; }
.ssr-line { display:flex; align-items:center; gap:0.2rem; }
.ssr-cap { font-size:0.62rem; text-align:center; color:rgb(var(--theme-text-muted,100 116 139)); margin-top:0.15rem; user-select:none; white-space:nowrap; }
.ssr-lbl { font-size:0.65rem; color:rgb(var(--theme-text-muted,100 116 139)); user-select:none; white-space:nowrap; }
.ssr-line > .ssr-lbl:first-child { min-width:1.6rem; }
.ssr-field { display:flex; align-items:center; gap:0.25rem; }
.ssr-body--num { align-items:stretch; gap:0.15rem; }
.ssr-body--num .ssr-field { justify-content:space-between; }
.ssr-body--num .ssr-lbl { min-width:46px; }
.ssr-body--num .ssr-sel { flex:1; max-width:5.4rem; }
.ssr-seg { display:flex; gap:0; }
.ssr-seg .ssr-btn { padding:0.15rem 0.4rem; }
.ssr-seg .ssr-btn { border-radius:0; }
.ssr-seg .ssr-btn:first-child { border-radius:0.3rem 0 0 0.3rem; }
.ssr-seg .ssr-btn:last-child { border-radius:0 0.3rem 0.3rem 0; }
.ssr-seg .ssr-btn + .ssr-btn { margin-left:-1px; }

.ssr-ico { width:16px; height:16px; fill:currentColor; flex-shrink:0; }
.ssr-btn { display:inline-flex; align-items:center; gap:0.3rem; padding:0.15rem 0.5rem; min-height:28px; border-radius:0.3rem; font-size:0.7rem; border:1px solid rgb(var(--theme-border,226 232 240)); background:transparent; color:inherit; cursor:pointer; user-select:none; white-space:nowrap; transition:border-color 0.12s,background 0.12s; }
.ssr-btn:hover { border-color:rgb(var(--theme-brand,248 166 107)/0.5); background:rgb(var(--theme-brand,248 166 107)/0.07); }
.ssr-btn--on { border-color:rgb(var(--theme-brand,248 166 107)); background:rgb(var(--theme-brand,248 166 107)/0.13); color:rgb(var(--theme-brand,248 166 107)); position:relative; z-index:1; }
.ssr-btn--icon { padding:0.15rem; min-width:26px; justify-content:center; }
.ssr-btn--x { border-color:transparent; opacity:0.7; }
.ssr-btn--sm { padding:0.1rem 0.4rem; min-height:24px; font-size:0.65rem; }
.ssr-btn:disabled { opacity:0.35; cursor:default; pointer-events:none; }

.ssr-sel { font-size:0.7rem; border:1px solid rgb(var(--theme-border,226 232 240)); border-radius:0.3rem; padding:0.1rem 0.25rem; min-height:28px; outline:none; cursor:pointer; background:rgb(var(--theme-background,255 255 255)); color:rgb(var(--theme-text,15 23 42)); max-width:9rem; }
.ssr-sel--size { max-width:4.6rem; }
.ssr-sel--narrow { max-width:4.2rem; }
.ssr-num { width:3rem; min-height:28px; padding:0.1rem 0.25rem; border:1px solid rgb(var(--theme-border,226 232 240)); border-radius:0.3rem; font-size:0.7rem; outline:none; background:rgb(var(--theme-background,255 255 255)); color:rgb(var(--theme-text,15 23 42)); }
.ssr-num:focus, .ssr-sel:focus, .ssr-font-search:focus { border-color:rgb(var(--theme-brand,248 166 107)/0.6); }

.ssr-swatch { width:16px; height:16px; border-radius:3px; border:2px solid transparent; cursor:pointer; flex-shrink:0; padding:0; transition:transform 0.1s; }
.ssr-swatch:hover { transform:scale(1.18); }
.ssr-chip { position:relative; width:16px; height:16px; border-radius:3px; border:1px solid rgb(var(--theme-border,226 232 240)); cursor:pointer; display:flex; align-items:center; justify-content:center; font-size:0.7rem; line-height:1; color:rgb(var(--theme-text-muted,100 116 139)); flex-shrink:0; }
.ssr-chip:hover, .ssr-colorbtn:hover { border-color:rgb(var(--theme-brand,248 166 107)/0.5); }
.ssr-chip-input { position:absolute; inset:0; opacity:0; width:100%; height:100%; cursor:pointer; }
.ssr-colorbtn { position:relative; display:inline-flex; align-items:center; gap:0.3rem; padding:0.15rem 0.5rem; min-height:28px; border-radius:0.3rem; font-size:0.7rem; border:1px solid rgb(var(--theme-border,226 232 240)); cursor:pointer; white-space:nowrap; }

.ssr-font-wrap { position:relative; }
.ssr-font-btn { min-width:5rem; max-width:6.5rem; overflow:hidden; text-overflow:ellipsis; justify-content:flex-start; }
.ssr-font-panel { position:absolute; top:calc(100% + 3px); left:0; z-index:350; background:rgb(var(--theme-background,255 255 255)); border:1px solid rgb(var(--theme-border,226 232 240)); border-radius:6px; box-shadow:0 4px 18px rgba(0,0,0,0.13); width:200px; display:flex; flex-direction:column; overflow:hidden; }
.ssr-font-search { margin:0.4rem 0.4rem 0.25rem; padding:0.25rem 0.5rem; border:1px solid rgb(var(--theme-border,226 232 240)); border-radius:4px; font-size:0.7rem; outline:none; background:rgb(var(--theme-background,255 255 255)); color:rgb(var(--theme-text,15 23 42)); }
.ssr-font-list { overflow-y:auto; max-height:220px; padding:0.15rem 0; }
.ssr-font-item { display:block; width:100%; padding:0.28rem 0.75rem; font-size:0.78rem; border:none; background:transparent; color:rgb(var(--theme-text,15 23 42)); text-align:left; cursor:pointer; white-space:nowrap; overflow:hidden; text-overflow:ellipsis; }
.ssr-font-item:hover { background:rgb(var(--theme-brand,248 166 107)/0.08); }
.ssr-font-item--on { background:rgb(var(--theme-brand,248 166 107)/0.13); color:rgb(var(--theme-brand,248 166 107)); }

/* Phone: only the active tab, one scrollable row, larger touch targets */
@media (max-width: 640px) {
  .ssr-tab { padding:0.3rem 0.6rem; font-size:0.75rem; }
  .ssr-tabs .ssr-btn { min-height:30px; }
  .ssr-tabs .ssr-btn--icon { min-width:30px; }
  .ssr-panel { flex-wrap:nowrap; overflow-x:auto; -webkit-overflow-scrolling:touch; scrollbar-width:thin; padding:0.2rem 0.4rem; }
  .ssr-group { flex-shrink:0; padding:0 0.4rem; }
  .ssr-body, .ssr-body--wrap, .ssr-body--wide { flex-wrap:nowrap; max-width:none; }
  .ssr-btn, .ssr-colorbtn, .ssr-sel, .ssr-num { min-height:36px; font-size:0.75rem; }
  .ssr-btn--icon { min-width:36px; }
  .ssr-btn--sm { min-height:28px; }
  .ssr-swatch, .ssr-chip { width:22px; height:22px; }
  .ssr-body--stack { gap:0.2rem; }
  .ssr-body--num { flex-direction:row; align-items:center; gap:0.3rem; }
  .ssr-body--num .ssr-lbl { min-width:0; }
  .ssr-lbl { font-size:0.75rem; }
  .ssr-cap { font-size:0.65rem; margin-top:0; }
  .ssr-sel--size { max-width:5.5rem; }
}

body.dark .ssr { background:rgb(var(--theme-background,30 30 40)); border-color:rgb(var(--theme-border,55 65 81)); }
body.dark .ssr-tabs { background:rgb(var(--theme-surface,40 44 55)/0.7); border-color:rgb(var(--theme-border,55 65 81)); }
body.dark .ssr-tab--on { background:rgb(var(--theme-background,30 30 40)); border-color:rgb(var(--theme-border,55 65 81)); }
body.dark .ssr-group { border-color:rgb(var(--theme-border,55 65 81)); }
body.dark .ssr-btn, body.dark .ssr-colorbtn, body.dark .ssr-chip { border-color:rgb(var(--theme-border,55 65 81)); color:rgb(var(--theme-text,230 236 245)); }
body.dark .ssr-btn--on { border-color:rgb(var(--theme-brand,248 166 107)); color:rgb(var(--theme-brand,248 166 107)); }
body.dark .ssr-btn:hover { background:rgb(var(--theme-brand,248 166 107)/0.1); }
body.dark .ssr-btn--x { border-color:transparent; }
body.dark .ssr-sel, body.dark .ssr-num, body.dark .ssr-font-search { background:rgb(var(--theme-surface,40 44 55)); border-color:rgb(var(--theme-border,55 65 81)); color:rgb(var(--theme-text,230 236 245)); }
body.dark .ssr-font-panel { background:rgb(var(--theme-background,22 27 34)); border-color:rgb(var(--theme-border,48 54 61)); }
body.dark .ssr-font-item { color:rgb(var(--theme-text,201 209 217)); }
body.dark .ssr-font-item:hover { background:rgb(var(--theme-brand,248 166 107)/0.1); }
body.dark .ssr-font-item--on { background:rgb(var(--theme-brand,248 166 107)/0.15); color:rgb(var(--theme-brand,248 166 107)); }
</style>

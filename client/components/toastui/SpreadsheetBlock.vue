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
      <input
        v-model="formulaBarValue"
        class="ssheet-fbar-input"
        :class="{ 'ssheet-fbar-input--formula': formulaBarValue.startsWith('=') }"
        placeholder="=formula, or wide: C$=A$+B$ / 3$=1$+2$"
        @keydown.enter.prevent="applyFormulaBar"
        @keydown.tab.prevent="applyFormulaBar"
        @keydown.esc.prevent="cancelFormulaBar"
        @input="updateFormulaPreview"
      />
      <span v-if="formulaPreview !== null" class="ssheet-fbar-preview"
        :class="{ 'ssheet-fbar-preview--err': isErrPreview }"
      >= {{ formulaPreview }}</span>
    </div>

    <!-- ══ Toolbar (edit mode) ════════════════════════════════════════════════ -->
    <div v-if="isEditing" class="ssheet-toolbar">

      <!-- History -->
      <button class="ssheet-tb" @click="undo" :disabled="undoCount === 0" title="Undo">↶</button>
      <button class="ssheet-tb" @click="redo" :disabled="redoCount === 0" title="Redo">↷</button>

      <div class="ssheet-tb-div"></div>

      <!-- Row/col ops -->
      <button class="ssheet-tb" @click="addRowBelow" title="Add row below">+ Row</button>
      <button class="ssheet-tb" @click="deleteRow"   title="Delete row">− Row</button>
      <button class="ssheet-tb" @click="addColRight"  title="Add column right">+ Col</button>
      <button class="ssheet-tb" @click="deleteCol"    title="Delete column">− Col</button>
      <button class="ssheet-tb" @click="moveRowUp"   title="Move row up (Alt+↑)" :disabled="!canMoveRowUp">↑ Row</button>
      <button class="ssheet-tb" @click="moveRowDown" title="Move row down (Alt+↓)" :disabled="!canMoveRowDown">↓ Row</button>
      <button class="ssheet-tb" @click="moveColLeft"  title="Move column left (Alt+←)" :disabled="!canMoveColLeft">← Col</button>
      <button class="ssheet-tb" @click="moveColRight" title="Move column right (Alt+→)" :disabled="!canMoveColRight">→ Col</button>

      <div class="ssheet-tb-div"></div>

      <!-- Alignment -->
      <button class="ssheet-tb" :class="{ 'ssheet-tb--on': colAlign === 'left' }"   @click="setAlign('left')"   title="Align left">⬅</button>
      <button class="ssheet-tb" :class="{ 'ssheet-tb--on': colAlign === 'center' }" @click="setAlign('center')" title="Align center">↔</button>
      <button class="ssheet-tb" :class="{ 'ssheet-tb--on': colAlign === 'right' }"  @click="setAlign('right')"  title="Align right">➡</button>

      <div class="ssheet-tb-div"></div>

      <!-- Format -->
      <span class="ssheet-tb-lbl">Fmt</span>
      <select class="ssheet-tb-sel" :value="colType" @change="setColType($event.target.value)" title="Column format">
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

      <!-- Decimals -->
      <span class="ssheet-tb-lbl">Dec</span>
      <select class="ssheet-tb-sel" :value="colDecimals" @change="setColDecimals(+$event.target.value)" title="Decimal places (display only)">
        <option :value="-1">Auto</option>
        <option :value="0">0</option>
        <option :value="1">0.0</option>
        <option :value="2">0.00</option>
        <option :value="3">0.000</option>
      </select>

      <!-- Locale -->
      <span class="ssheet-tb-lbl">Loc</span>
      <select class="ssheet-tb-sel" v-model="locale" title="Locale for number/currency formatting">
        <option value="en-US">en-US</option>
        <option value="en-GB">en-GB</option>
        <option value="de-DE">de-DE</option>
        <option value="fr-FR">fr-FR</option>
        <option value="ja-JP">ja-JP</option>
        <option value="nl-NL">nl-NL</option>
      </select>

      <div class="ssheet-tb-div"></div>

      <!-- Checkbox color (only when active column is checkbox type) -->
      <template v-if="colType === 'checkbox'">
        <span class="ssheet-tb-lbl">☑ Color</span>
        <button
          v-for="sw in CHECKBOX_SWATCHES" :key="'cb'+sw.c"
          class="ssheet-swatch"
          :style="{ background: sw.c, boxShadow: activeCheckboxColor === sw.c ? '0 0 0 2px #fff,0 0 0 3.5px '+sw.c : 'none' }"
          :title="sw.l"
          @click="applyCheckboxColor(sw.c)"
        ></button>
        <label class="ssheet-color-btn" title="Custom checkbox color">
          <span>+</span>
          <input type="color" class="ssheet-color-input" @change="applyCheckboxColor($event.target.value)" />
        </label>
        <button class="ssheet-tb ssheet-tb--sm" @click="clearCheckboxColor()" title="Reset checkbox color">✕</button>
        <div class="ssheet-tb-div"></div>
      </template>

      <!-- Scope selector — controls what Cell/Col/Row tint+text+bold targets -->
      <span class="ssheet-tb-lbl">Scope</span>
      <button class="ssheet-tb" :class="{ 'ssheet-tb--on': tintMode === 'cell' }" @click="tintMode = 'cell'" title="Apply to selected cell">Cell</button>
      <button class="ssheet-tb" :class="{ 'ssheet-tb--on': tintMode === 'col' }"  @click="tintMode = 'col'"  title="Apply to entire column">Col</button>
      <button class="ssheet-tb" :class="{ 'ssheet-tb--on': tintMode === 'row' }"  @click="tintMode = 'row'"  title="Apply to entire row">Row</button>

      <div class="ssheet-tb-div"></div>

      <!-- Tint background -->
      <span class="ssheet-tb-lbl">Tint</span>
      <button
        v-for="sw in SWATCHES" :key="sw.c"
        class="ssheet-swatch"
        :style="{ background: sw.c, boxShadow: activeSwatch === sw.c ? '0 0 0 2px #fff,0 0 0 3.5px '+sw.c : 'none' }"
        :title="sw.l + ' · Shift+click to clear'"
        @click.exact="applyTint(sw.c)"
        @click.shift.prevent="clearTint()"
      ></button>
      <label class="ssheet-color-btn" title="Custom tint color">
        <span>+</span>
        <input type="color" class="ssheet-color-input" @change="applyTint($event.target.value)" />
      </label>
      <button class="ssheet-tb ssheet-tb--sm" @click="clearTint()" title="Clear tint">✕</button>

      <div class="ssheet-tb-div"></div>

      <!-- Text color -->
      <span class="ssheet-tb-lbl">Text</span>
      <button
        v-for="sw in TEXT_SWATCHES" :key="'t'+sw.c"
        class="ssheet-swatch"
        :style="{ background: sw.c, boxShadow: activeTextColor === sw.c ? '0 0 0 2px #fff,0 0 0 3.5px '+sw.c : 'none', border: sw.c === '#ffffff' ? '1px solid #ccc' : 'none' }"
        :title="sw.l + ' text · Shift+click to clear'"
        @click.exact="applyTextColor(sw.c)"
        @click.shift.prevent="clearTextColor()"
      ></button>
      <label class="ssheet-color-btn" title="Custom text color">
        <span>+</span>
        <input type="color" class="ssheet-color-input" @change="applyTextColor($event.target.value)" />
      </label>
      <button class="ssheet-tb ssheet-tb--sm" @click="clearTextColor()" title="Clear text color">✕</button>

      <div class="ssheet-tb-div"></div>

      <!-- Bold / Italic / Strikethrough — all respect Scope -->
      <button class="ssheet-tb ssheet-tb--bold"
        :class="{ 'ssheet-tb--on': activeCellBold }"
        @click="toggleBold()" title="Bold (Cell/Col/Row)">B</button>
      <button class="ssheet-tb ssheet-tb--italic"
        :class="{ 'ssheet-tb--on': activeCellItalic }"
        @click="toggleItalic()" title="Italic (Cell/Col/Row)"><em>I</em></button>
      <button class="ssheet-tb ssheet-tb--strike"
        :class="{ 'ssheet-tb--on': activeCellStrike }"
        @click="toggleStrike()" title="Strikethrough (Cell/Col/Row)">S̶</button>

      <div class="ssheet-tb-div"></div>

      <!-- Font family — searchable dropdown, respects Scope -->
      <span class="ssheet-tb-lbl">Font</span>
      <div class="ssheet-font-wrap" @click.stop>
        <button
          class="ssheet-tb ssheet-font-btn"
          :style="{ fontFamily: activeFontFamily || 'inherit' }"
          @click="showFontPanel = !showFontPanel"
          title="Font family"
        >{{ activeFontFamily || 'Default' }} ▾</button>
        <div v-if="showFontPanel" class="ssheet-font-panel">
          <input
            v-model="fontSearch"
            class="ssheet-font-search"
            placeholder="Search font…"
            @keydown.esc.stop="showFontPanel=false"
          />
          <div class="ssheet-font-list">
            <button
              class="ssheet-font-item"
              :class="{ 'ssheet-font-item--active': activeFontFamily === '' }"
              :style="{ fontFamily: 'inherit' }"
              @click="applyFont(''); showFontPanel=false"
            >Default</button>
            <button
              v-for="f in filteredFonts" :key="f"
              class="ssheet-font-item"
              :class="{ 'ssheet-font-item--active': activeFontFamily === f }"
              :style="{ fontFamily: f }"
              @click="applyFont(f); showFontPanel=false"
            >{{ f }}</button>
          </div>
        </div>
      </div>
      <button class="ssheet-tb ssheet-tb--sm" @click="clearFont()" title="Reset font">✕</button>

      <!-- Font size — select + custom input, respects Scope -->
      <span class="ssheet-tb-lbl">Size</span>
      <select class="ssheet-tb-sel" style="max-width:4.2rem"
        :value="activeFontSize || ''"
        @change="onFontSizeSelect($event.target.value)"
        title="Font size">
        <option value="">Default</option>
        <option v-for="s in FONT_SIZES" :key="s" :value="s">{{ s }}px</option>
      </select>
      <input
        type="number" min="6" max="96" step="1"
        class="ssheet-font-size-input"
        :value="activeFontSize || ''"
        placeholder="px"
        title="Custom font size (px)"
        @change="onFontSizeSelect($event.target.value)"
        @keydown.enter.prevent="onFontSizeSelect($event.target.value)"
      />
      <button class="ssheet-tb ssheet-tb--sm" @click="clearFontSize()" title="Reset font size">✕</button>

      <div class="ssheet-tb-div"></div>

      <!-- Sort active column -->
      <span class="ssheet-tb-lbl">Sort</span>
      <button class="ssheet-tb" @click="activeCell && sortByCol(activeCell[1], 'asc')"
        title="Sort active column ascending (A→Z / 0→9)">↑ A-Z</button>
      <button class="ssheet-tb" @click="activeCell && sortByCol(activeCell[1], 'desc')"
        title="Sort active column descending (Z→A / 9→0)">↓ Z-A</button>

      <div class="ssheet-tb-div"></div>

      <!-- Column / Row sizing -->
      <span class="ssheet-tb-lbl">Size</span>
      <button class="ssheet-tb" @click="autoFitAllCols()" title="Auto-fit all column widths to content">⟺ Col Auto</button>
      <button class="ssheet-tb" @click="autoFitAllRows()" title="Reset all rows to auto height">↕ Row Auto</button>
      <button class="ssheet-tb" @click="openSizePopup('col')" title="Set column width for active column">↔ Col…</button>
      <button class="ssheet-tb" @click="openSizePopup('row')" title="Set row height for active row">↕ Row…</button>

      <div class="ssheet-tb-div"></div>

      <!-- Border styling -->
      <span class="ssheet-tb-lbl">Border</span>
      <label class="ssheet-color-btn" title="Border color (leave blank for default)">
        <span>🖊</span>
        <input type="color" class="ssheet-color-input" :value="borderColor || '#94a3b8'"
          @change="borderColor = $event.target.value" />
      </label>
      <select class="ssheet-tb-sel" style="max-width:3.5rem"
        :value="borderWidth" @change="borderWidth = +$event.target.value"
        title="Border thickness">
        <option :value="0">Auto</option>
        <option :value="0.5">0.5px</option>
        <option :value="1">1px</option>
        <option :value="2">2px</option>
        <option :value="3">3px</option>
      </select>
      <button class="ssheet-tb ssheet-tb--sm" @click="borderColor=''; borderWidth=1"
        title="Reset border to default">✕</button>

      <div class="ssheet-tb-div"></div>

      <!-- Header styling: align + colors + border -->
      <span class="ssheet-tb-lbl">Header</span>
      <button class="ssheet-tb" :class="{ 'ssheet-tb--on': headerAlign === 'left' }"
        @click="headerAlign = headerAlign === 'left' ? '' : 'left'" title="Header align left">⬅</button>
      <button class="ssheet-tb" :class="{ 'ssheet-tb--on': headerAlign === 'center' }"
        @click="headerAlign = headerAlign === 'center' ? '' : 'center'" title="Header align center">↔</button>
      <button class="ssheet-tb" :class="{ 'ssheet-tb--on': headerAlign === 'right' }"
        @click="headerAlign = headerAlign === 'right' ? '' : 'right'" title="Header align right">➡</button>
      <label class="ssheet-color-btn" title="Header background color">
        <span style="font-size:0.6rem">BG</span>
        <input type="color" class="ssheet-color-input"
          :value="headerBg || '#f1f5f9'"
          @change="headerBg = $event.target.value" />
      </label>
      <label class="ssheet-color-btn" title="Header text color">
        <span style="font-size:0.6rem">Aa</span>
        <input type="color" class="ssheet-color-input"
          :value="headerText || '#0f172a'"
          @change="headerText = $event.target.value" />
      </label>
      <label class="ssheet-color-btn" title="Header border color">
        <span style="font-size:0.6rem">🖊</span>
        <input type="color" class="ssheet-color-input"
          :value="headerBorderColor || '#94a3b8'"
          @change="headerBorderColor = $event.target.value" />
      </label>
      <select class="ssheet-tb-sel" style="max-width:3.5rem"
        :value="headerBorderWidth" @change="headerBorderWidth = +$event.target.value"
        title="Header border thickness (0 = inherit)">
        <option :value="0">Auto</option>
        <option :value="1">1px</option>
        <option :value="2">2px</option>
        <option :value="3">3px</option>
      </select>
      <button class="ssheet-tb ssheet-tb--sm"
        @click="headerBg=''; headerText=''; headerAlign=''; headerBorderColor=''; headerBorderWidth=0"
        title="Reset all header styles">✕</button>

      <div class="ssheet-tb-div"></div>

      <!-- Import dropdown -->
      <div class="ssheet-import-wrap" @click.stop>
        <button class="ssheet-tb" @click="showImportMenu = !showImportMenu" title="Import data">
          ⬆ Import ▾
        </button>
        <div v-if="showImportMenu" class="ssheet-import-menu">
          <button class="ssheet-import-item" @click="importCSV()">
            📄 CSV file…
            <span class="ssheet-import-hint">Upload a .csv or .tsv file</span>
          </button>
          <button class="ssheet-import-item" @click="importMarkdown()">
            📋 Markdown table…
            <span class="ssheet-import-hint">Paste a | table |</span>
          </button>
        </div>
      </div>
    </div>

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
    <div class="ssheet-grid-wrap">
      <table class="ssheet-table">
        <thead>
          <!-- Column letter row: ONLY shown in edit mode for formula references -->
          <tr v-if="isEditing">
            <th class="ssheet-corner"></th>
            <th
              v-for="(_, ci) in eHead"
              :key="'cl-'+ci"
              class="ssheet-col-letter"
              :class="{ 'ssheet-col-letter--active': activeCell && activeCell[1] === ci }"
              :style="colStyle(ci)"
              @click="selectCol(ci)"
            >{{ colLetter(ci) }}<span v-if="colTypeIcon(ci)" class="ssheet-type-icon">{{ colTypeIcon(ci) }}</span></th>
          </tr>

          <!-- Real spreadsheet headers — always visible, styled by headerBg/headerText -->
          <tr>
            <!-- Row-number gutter: only in edit mode -->
            <td v-if="isEditing" class="ssheet-gutter ssheet-gutter-h">H</td>
            <td
              v-for="(_, ci) in eHead" :key="'hc-'+ci"
              class="ssheet-head-cell"
              :class="{ 'ssheet-head-cell--active': isEditing && activeCell && activeCell[0] === -1 && activeCell[1] === ci }"
              :style="isEditing ? headStyle(ci) : viewHeadStyle(ci)"
              @click="isEditing && selectCell(-1, ci)"
            >
              <!-- Editable input in edit mode -->
              <input
                v-if="isEditing"
                :ref="el => setCellRef(el, -1, ci)"
                v-model="eHead[ci]"
                class="ssheet-input ssheet-input--head"
                :style="{
                  color:      headerText   || undefined,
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
                  color:      headerText   || undefined,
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
              :class="{ 'ssheet-gutter--active': activeCell && activeCell[0] === ri }"
              :style="gutterStyle(ri)"
              @click="selectRow(ri)"
            >{{ ri + 1 }}</td>
            <td
              v-for="(_, ci) in row" :key="'c-'+ri+'-'+ci"
              class="ssheet-cell"
              :class="{
                'ssheet-cell--active': isEditing && activeCell && activeCell[0] === ri && activeCell[1] === ci,
                'ssheet-cell--cross':  isEditing && isCross(ri, ci),
                'ssheet-cell--tint':   !!adaptiveTintRgb(ri, ci),
              }"
              :style="cellStyle(ri, ci)"
              @click="isEditing && clickCell(ri, ci)"
              @dblclick="isEditing && beginEdit(ri, ci)"
            >
              <!-- Checkbox edit -->
              <div v-if="isEditing && eTypes[ci] === 'checkbox'" class="ssheet-checkbox-cell">
                <span
                  class="ssheet-cb-box"
                  :class="{ 'ssheet-cb-box--checked': isCellChecked(ri, ci) }"
                  :style="cbBoxStyle(ci, isCellChecked(ri, ci))"
                  @click.stop="toggleCheckboxDirect(ri, ci)"
                  title="Click to toggle"
                >
                  <svg v-if="isCellChecked(ri, ci)" class="ssheet-cb-check" viewBox="0 0 12 12" fill="none" xmlns="http://www.w3.org/2000/svg">
                    <polyline points="2,6.5 5,9.5 10,3" stroke="white" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
                  </svg>
                </span>
              </div>
              <!-- Emoji edit -->
              <div v-else-if="isEditing && eTypes[ci] === 'emoji'" class="ssheet-emoji-cell"
                @click.stop="openEmojiPicker(ri, ci)">
                <span class="ssheet-emoji-display">{{ eCells[ri][ci] || '＋' }}</span>
                <button v-if="eCells[ri][ci]" class="ssheet-emoji-clear" @click.stop="clearEmoji(ri, ci)" title="Remove emoji">✕</button>
              </div>
              <!-- Regular edit input -->
              <input
                v-else-if="isEditing && editingCell && editingCell[0] === ri && editingCell[1] === ci"
                :ref="el => setCellRef(el, ri, ci)"
                :value="eCells[ri][ci]"
                class="ssheet-input"
                :class="{ 'ssheet-input--formula': isFormula(ri, ci) }"
                :style="{ textAlign: alignStyle(ci) }"
                @input="onCellInput($event, ri, ci)"
                @paste="onPaste($event, ri, ci)"
                @change="onCellChange($event, ri, ci)"
                @blur="commitCellEdit(ri, ci)"
                @keydown="handleKey($event, ri, ci)"
              />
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
                }"
                :style="displayStyle(ri, ci)"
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
        <span class="ssheet-footer-hint">· F2/dblclick edit · Tab navigate · Enter confirm</span>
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
import { ref, computed, nextTick, watch, onMounted, onBeforeUnmount } from "vue";
import { buildSpreadsheetBlock, colorToRgbTriplet, normalizeSpreadsheet } from "./markdownSpreadsheet.js";
import {
  colLetter, colIndex, isFormula as isFormulaText, isErrorValue,
  createSheetEvaluator, evaluateFormulaAt,
} from "./spreadsheetFormula.js";
import {
  fmtNum, parseDateStr, fmtDateParts, isCheckedValue, detectColType,
  parseCSV, parseDelimited, parseMarkdownTableImport,
} from "./spreadsheetFormat.js";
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
const showImportMenu    = ref(false);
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

const activeSwatch    = ref("");
const activeTextColor = ref("");
const tintMode        = ref("col"); // "cell" | "col" | "row"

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
const activeFontFamily = computed(() => {
  if (!activeCell.value) return "";
  const [ri, ci] = activeCell.value;
  if (tintMode.value === "col")  return fontFamilyCols.value[ci]  ?? "";
  if (tintMode.value === "row")  return fontFamilyRows.value[ri]  ?? "";
  return fontFamilyCells.value[`${ri},${ci}`] ?? fontFamilyCols.value[ci] ?? fontFamilyRows.value[ri] ?? "";
});
const activeFontSize = computed(() => {
  if (!activeCell.value) return "";
  const [ri, ci] = activeCell.value;
  if (tintMode.value === "col")  return fontSizeCols.value[ci]  ?? "";
  if (tintMode.value === "row")  return fontSizeRows.value[ri]  ?? "";
  return fontSizeCells.value[`${ri},${ci}`] ?? fontSizeCols.value[ci] ?? fontSizeRows.value[ri] ?? "";
});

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
function closePopups() { showImportMenu.value = false; showFontPanel.value = false; }
onMounted(() => document.addEventListener("click", closePopups));
onBeforeUnmount(() => document.removeEventListener("click", closePopups));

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
  }
  commitCellEdit(ri, ci);
  updateFormulaPreview();
}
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
function focusCell(ri, ci)      { nextTick(() => cellRefs[`${ri},${ci}`]?.focus()); }

// ─── Cell selection ───────────────────────────────────────────────────────────
function selectCell(ri, ci) { editingCell.value = null; activeCell.value = [ri, ci]; }
// Single-click: immediately enter edit mode for plain cells;
// for formula cells just select (dblclick or F2 required to edit).
function clickCell(ri, ci) {
  activeCell.value = [ri, ci];
  const colType = eTypes.value[ci] ?? "text";
  if (colType === "checkbox") {
    // Checkbox toggled via its own <input type="checkbox">; just select cell
    editingCell.value = null;
  } else if (colType === "emoji") {
    // Emoji open picker on single click (handled by cell div click)
    editingCell.value = null;
  } else if (isFormula(ri, ci)) {
    // Formula cell — show result, require dblclick/F2 to edit
    editingCell.value = null;
  } else {
    // Plain cell — enter edit mode immediately on single click
    editingCell.value = [ri, ci];
    nextTick(() => cellRefs[`${ri},${ci}`]?.focus());
  }
}
function selectRow(ri)      { selectCell(ri, 0);  focusCell(ri, 0); }
function selectCol(ci)      { selectCell(-1, ci); focusCell(-1, ci); }
function isCross(ri, ci) {
  if (!activeCell.value) return false;
  const [ar, ac] = activeCell.value;
  return (ar === ri && ac !== ci) || (ac === ci && ar !== ri);
}
function beginEdit(ri, ci) {
  if (!isEditing.value || ri === -1) { focusCell(ri, ci); return; }
  editingCell.value = [ri, ci];
  nextTick(() => cellRefs[`${ri},${ci}`]?.focus());
}
function commitCellEdit(ri, ci) {
  if (editingCell.value?.[0] === ri && editingCell.value?.[1] === ci) editingCell.value = null;
}

// ─── Cell input ───────────────────────────────────────────────────────────────
function ensureRow(ri) { if (!eCells.value[ri]) eCells.value[ri] = Array(numCols.value).fill(""); }
function onCellInput(e, ri, ci) {
  ensureRow(ri); eCells.value[ri][ci] = e.target.value;
  formulaBarValue.value = e.target.value; updateFormulaPreview();
}
function onCellChange(e, ri, ci) { ensureRow(ri); eCells.value[ri][ci] = e.target.value; }

// Pasting several cells (tab/newline separated, as copied from Excel or Sheets)
// fills the grid from the active cell, adding rows as needed. A single value
// is pasted into the cell normally.
function onPaste(e, ri, ci) {
  const text = (e.clipboardData?.getData("text/plain") ?? "").replace(/[\r\n]+$/, "");
  if (!/[\t\n\r]/.test(text)) return;
  e.preventDefault();
  parseDelimited(text, "\t").forEach((cells, dr) => {
    const r = ri + dr;
    while (eCells.value.length <= r) eCells.value.push(Array(numCols.value).fill(""));
    cells.forEach((value, dc) => { if (ci + dc < numCols.value) eCells.value[r][ci + dc] = value; });
  });
  editingCell.value = null;
  formulaBarValue.value = eCells.value[ri]?.[ci] ?? "";
}

// ─── Keyboard navigation ──────────────────────────────────────────────────────
function handleKey(e, ri, ci) {
  if (e.key === "F2")     { e.preventDefault(); beginEdit(ri, ci); return; }
  if (e.key === "Escape") { e.preventDefault(); commitCellEdit(ri, ci); activeCell.value = [ri, ci]; return; }
  const inEdit = editingCell.value?.[0] === ri && editingCell.value?.[1] === ci;
  const cols = numCols.value, rc = numRows.value;
  if (e.key === "Tab") {
    e.preventDefault(); commitCellEdit(ri, ci);
    const nc = ci + (e.shiftKey ? -1 : 1);
    if (nc >= 0 && nc < cols) { selectCell(ri, nc); focusCell(ri, nc); }
    else if (!e.shiftKey && ri < rc - 1) { selectCell(ri + 1, 0); focusCell(ri + 1, 0); }
    return;
  }
  if (e.key === "Enter") {
    e.preventDefault();
    const t = eTypes.value[ci] ?? "text";
    if (t === "checkbox" && ri >= 0 && !inEdit) {
      ensureRow(ri);
      eCells.value[ri][ci] = isCellChecked(ri, ci) ? "false" : "true";
      formulaBarValue.value = eCells.value[ri][ci];
    } else if (t === "emoji" && ri >= 0 && !inEdit) {
      openEmojiPicker(ri, ci);
    } else if (inEdit) {
      commitCellEdit(ri, ci); if (ri < rc - 1) { selectCell(ri + 1, ci); focusCell(ri + 1, ci); }
    } else {
      beginEdit(ri, ci);
    }
    return;
  }
  if (!inEdit) {
    if (e.key === "ArrowDown")  {
      e.preventDefault();
      if (e.altKey) { moveRowDown(); }
      else if (ri < rc - 1) { selectCell(ri + 1, ci); focusCell(ri + 1, ci); }
    }
    else if (e.key === "ArrowUp") {
      e.preventDefault();
      if (e.altKey) { moveRowUp(); }
      else if (ri > 0) { selectCell(ri - 1, ci); focusCell(ri - 1, ci); }
      else { selectCell(-1, ci); focusCell(-1, ci); }
    }
    else if (e.key === "ArrowRight") {
      if (e.altKey) { e.preventDefault(); moveColRight(); }
      else if (ci < cols - 1) { e.preventDefault(); selectCell(ri, ci + 1); focusCell(ri, ci + 1); }
    }
    else if (e.key === "ArrowLeft") {
      if (e.altKey) { e.preventDefault(); moveColLeft(); }
      else if (ci > 0) { e.preventDefault(); selectCell(ri, ci - 1); focusCell(ri, ci - 1); }
    }
    else if (e.key === " " && ri >= 0 && eTypes.value[ci] === "checkbox") {
      // Space bar toggles checkbox
      e.preventDefault();
      ensureRow(ri);
      eCells.value[ri][ci] = isCellChecked(ri, ci) ? "false" : "true";
      formulaBarValue.value = eCells.value[ri][ci];
    }
    else if ((e.key === "Backspace" || e.key === "Delete") && ri >= 0 && eTypes.value[ci] === "emoji") {
      // Backspace/Delete clears an emoji cell
      e.preventDefault();
      clearEmoji(ri, ci);
    }
    else if (e.key.length === 1 && !e.ctrlKey && !e.metaKey && ri >= 0) {
      // Suppress text-edit mode for checkbox and emoji columns
      const t = eTypes.value[ci] ?? "text";
      if (t === "checkbox" || t === "emoji") return;
      editingCell.value = [ri, ci];
      nextTick(() => { const el = cellRefs[`${ri},${ci}`]; if (el) { el.focus(); el.value = ""; eCells.value[ri][ci] = ""; formulaBarValue.value = ""; } });
    }
  }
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
function deleteRow() {
  if (numRows.value <= 1) return;
  const ri = (activeCell.value?.[0] ?? 0) >= 0 ? activeCell.value[0] : numRows.value - 1;
  eCells.value.splice(ri, 1);
  remapRows(removeAt(ri));
  rewriteSheetFormulas(eCells.value, { row: axisDelete(ri) });
  nextTick(() => selectCell(Math.min(ri, numRows.value - 1), activeCell.value?.[1] ?? 0));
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
function deleteCol() {
  if (numCols.value <= 1) return;
  const ci = activeCell.value?.[1] ?? numCols.value - 1;
  eHead.value.splice(ci, 1); eAlign.value.splice(ci, 1);
  eTypes.value.splice(ci, 1); eDecs.value.splice(ci, 1);
  eCells.value.forEach(row => row.splice(ci, 1));
  remapCols(removeAt(ci));
  rewriteSheetFormulas(eCells.value, { col: axisDelete(ci) });
  nextTick(() => { if (activeCell.value) selectCell(activeCell.value[0], Math.min(ci, numCols.value - 1)); });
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
const ROW_INDEXED  = [tintRows, boldRows, italicRows, strikeRows, rowHeights, fontFamilyRows, fontSizeRows];
const COL_INDEXED  = [tintCols, boldCols, italicCols, strikeCols, colWidths, checkboxColors, fontFamilyCols, fontSizeCols];
const CELL_INDEXED = [tintCells, boldCells, italicCells, strikeCells, textColors, fontFamilyCells, fontSizeCells];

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
function setAlign(a)       { if (activeCell.value) { const ci = activeCell.value[1]; eAlign.value[ci] = eAlign.value[ci] === a ? null : a; } }
function setColType(t)     { if (activeCell.value) eTypes.value[activeCell.value[1]] = t; }
function setColDecimals(d) { if (activeCell.value) eDecs.value[activeCell.value[1]] = d; }

function applyTint(c) {
  if (!activeCell.value) return;
  const [ri, ci] = activeCell.value;
  activeSwatch.value = c;
  if (tintMode.value === "cell") {
    tintCells.value = { ...tintCells.value, [`${ri},${ci}`]: c };
  } else if (tintMode.value === "row") {
    tintRows.value = { ...tintRows.value, [ri]: c };
  } else {
    tintCols.value = { ...tintCols.value, [ci]: c };
  }
}
function clearTint() {
  if (!activeCell.value) return;
  const [ri, ci] = activeCell.value;
  activeSwatch.value = "";
  if (tintMode.value === "cell") {
    const n = { ...tintCells.value }; delete n[`${ri},${ci}`]; tintCells.value = n;
  } else if (tintMode.value === "row") {
    const n = { ...tintRows.value }; delete n[ri]; tintRows.value = n;
  } else {
    const n = { ...tintCols.value }; delete n[ci]; tintCols.value = n;
  }
}
function applyTextColor(c) {
  if (!activeCell.value) return;
  const [ri, ci] = activeCell.value;
  activeTextColor.value = c;
  const key = tintMode.value === "row" ? `row:${ri}` : tintMode.value === "col" ? `col:${ci}` : `${ri},${ci}`;
  textColors.value = { ...textColors.value, [key]: c };
}
function clearTextColor() {
  if (!activeCell.value) return;
  const [ri, ci] = activeCell.value;
  activeTextColor.value = "";
  const key = tintMode.value === "row" ? `row:${ri}` : tintMode.value === "col" ? `col:${ci}` : `${ri},${ci}`;
  const n = { ...textColors.value }; delete n[key]; textColors.value = n;
}
function toggleBold() {
  if (!activeCell.value) return;
  const [ri, ci] = activeCell.value;
  if (tintMode.value === "col") {
    const n = { ...boldCols.value }; if (n[ci]) delete n[ci]; else n[ci] = true; boldCols.value = n;
  } else if (tintMode.value === "row") {
    const n = { ...boldRows.value }; if (n[ri]) delete n[ri]; else n[ri] = true; boldRows.value = n;
  } else {
    const key = `${ri},${ci}`;
    const n = { ...boldCells.value }; if (n[key]) delete n[key]; else n[key] = true; boldCells.value = n;
  }
}

function toggleItalic() {
  if (!activeCell.value) return;
  const [ri, ci] = activeCell.value;
  if (tintMode.value === "col") {
    const n = { ...italicCols.value }; if (n[ci]) delete n[ci]; else n[ci] = true; italicCols.value = n;
  } else if (tintMode.value === "row") {
    const n = { ...italicRows.value }; if (n[ri]) delete n[ri]; else n[ri] = true; italicRows.value = n;
  } else {
    const key = `${ri},${ci}`;
    const n = { ...italicCells.value }; if (n[key]) delete n[key]; else n[key] = true; italicCells.value = n;
  }
}
function toggleStrike() {
  if (!activeCell.value) return;
  const [ri, ci] = activeCell.value;
  if (tintMode.value === "col") {
    const n = { ...strikeCols.value }; if (n[ci]) delete n[ci]; else n[ci] = true; strikeCols.value = n;
  } else if (tintMode.value === "row") {
    const n = { ...strikeRows.value }; if (n[ri]) delete n[ri]; else n[ri] = true; strikeRows.value = n;
  } else {
    const key = `${ri},${ci}`;
    const n = { ...strikeCells.value }; if (n[key]) delete n[key]; else n[key] = true; strikeCells.value = n;
  }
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
function autoFitCol(ci) {
  // Measure each cell in this column via a temporary off-screen span
  const PADDING = 24; // px padding inside cell
  const MIN_W   = 60;
  const canvas  = autoFitCol._canvas || (autoFitCol._canvas = document.createElement("canvas"));
  const ctx     = canvas.getContext("2d");
  ctx.font      = "0.75rem/1.4 Poppins, system-ui, sans-serif";
  let maxW = (eHead.value[ci] ?? "").length * 9 + PADDING; // rough header estimate
  for (let ri = 0; ri < numRows.value; ri++) {
    const text = displayValue(ri, ci);
    const w = ctx.measureText(text).width + PADDING;
    if (w > maxW) maxW = w;
  }
  colWidths.value = { ...colWidths.value, [ci]: Math.max(MIN_W, Math.ceil(maxW)) };
}
function autoFitAllCols() {
  for (let ci = 0; ci < numCols.value; ci++) autoFitCol(ci);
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
  showImportMenu.value    = false;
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
  showImportMenu.value = false;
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
function isStrikeCell(ri, ci) { return !!(strikeCols.value[ci] || strikeCells.value[`${ri},${ci}`] || strikeRows.value[ri]); }

function _headerBaseParts(ci) {
  const parts = [];
  if (headerBg.value)    parts.push(`background:${headerBg.value}`);
  if (headerText.value)  parts.push(`color:${headerText.value}`);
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
  if (tint) {
    const rgb = adaptiveTintRgb(ri, ci);
    parts.push(rgb ? `--ssheet-tint:${rgb}` : `background:${tint}`);
  }
  if (borderColor.value) parts.push(`border-color:${borderColor.value}; border-width:${borderWidth.value}px;`);
  return parts.join(";");
}
function displayStyle(ri, ci) {
  const style = { textAlign: alignStyle(ci) };
  const tint      = getTint(ri, ci);
  const textColor = getTextColor(ri, ci);
  if (isBoldCell(ri, ci))   style.fontWeight = "600";
  if (isItalicCell(ri, ci)) style.fontStyle  = "italic";
  if (isStrikeCell(ri, ci)) style.textDecoration = "line-through";
  if (textColor) {
    style.color = textColor;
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
  if (!activeCell.value) return;
  const [ri, ci] = activeCell.value;
  if (tintMode.value === "col") {
    fontFamilyCols.value = { ...fontFamilyCols.value, [ci]: f };
  } else if (tintMode.value === "row") {
    fontFamilyRows.value = { ...fontFamilyRows.value, [ri]: f };
  } else {
    const key = `${ri},${ci}`;
    fontFamilyCells.value = { ...fontFamilyCells.value, [key]: f };
  }
}
function clearFont() {
  if (!activeCell.value) return;
  const [ri, ci] = activeCell.value;
  if (tintMode.value === "col") {
    const n = { ...fontFamilyCols.value }; delete n[ci]; fontFamilyCols.value = n;
  } else if (tintMode.value === "row") {
    const n = { ...fontFamilyRows.value }; delete n[ri]; fontFamilyRows.value = n;
  } else {
    const key = `${ri},${ci}`; const n = { ...fontFamilyCells.value }; delete n[key]; fontFamilyCells.value = n;
  }
}
function applyFontSize(px) {
  const v = parseInt(px);
  if (!activeCell.value || isNaN(v) || v < 4) return;
  const [ri, ci] = activeCell.value;
  if (tintMode.value === "col") {
    fontSizeCols.value = { ...fontSizeCols.value, [ci]: v };
  } else if (tintMode.value === "row") {
    fontSizeRows.value = { ...fontSizeRows.value, [ri]: v };
  } else {
    const key = `${ri},${ci}`;
    fontSizeCells.value = { ...fontSizeCells.value, [key]: v };
  }
}
function clearFontSize() {
  if (!activeCell.value) return;
  const [ri, ci] = activeCell.value;
  if (tintMode.value === "col") {
    const n = { ...fontSizeCols.value }; delete n[ci]; fontSizeCols.value = n;
  } else if (tintMode.value === "row") {
    const n = { ...fontSizeRows.value }; delete n[ri]; fontSizeRows.value = n;
  } else {
    const key = `${ri},${ci}`; const n = { ...fontSizeCells.value }; delete n[key]; fontSizeCells.value = n;
  }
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
  const ci = activeCell.value[1];
  activeCheckboxColor.value = c;
  checkboxColors.value = { ...checkboxColors.value, [ci]: c };
}
function clearCheckboxColor() {
  if (!activeCell.value) return;
  const ci = activeCell.value[1];
  activeCheckboxColor.value = "";
  const n = { ...checkboxColors.value }; delete n[ci]; checkboxColors.value = n;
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
.ssheet-fbar-input { flex:1; min-width:0; background:transparent; border:none; outline:none; font-size:0.72rem; font-family:monospace; color:rgb(var(--theme-text,15 23 42)); padding:0.1rem 0.25rem; }
.ssheet-fbar-input--formula { color:rgb(var(--theme-brand,248 166 107)); }
.ssheet-fbar-preview { font-family:monospace; font-size:0.65rem; font-weight:700; flex-shrink:0; padding:0.15rem 0.5rem; border-radius:4px; color:rgb(var(--theme-brand,248 166 107)); border:1px solid rgb(var(--theme-brand,248 166 107)/0.35); }
.ssheet-fbar-preview--err { color:#f87171; border-color:#f87171; }
/* Toolbar */
.ssheet-toolbar { display:flex; flex-wrap:wrap; align-items:center; gap:0.25rem; padding:0.3rem 0.6rem; border-bottom:1px solid rgb(var(--theme-border,226 232 240)); background:rgb(var(--theme-background,255 255 255)); flex-shrink:0; }
.ssheet-tb { padding:0.1rem 0.4rem; border-radius:0.25rem; font-size:0.68rem; border:1px solid rgb(var(--theme-border,226 232 240)); background:transparent; color:inherit; cursor:pointer; user-select:none; transition:border-color 0.12s,background 0.12s; white-space:nowrap; }
.ssheet-tb:hover { border-color:rgb(var(--theme-brand,248 166 107)/0.5); background:rgb(var(--theme-brand,248 166 107)/0.07); }
.ssheet-tb--on { border-color:rgb(var(--theme-brand,248 166 107)); background:rgb(var(--theme-brand,248 166 107)/0.13); color:rgb(var(--theme-brand,248 166 107)); }
.ssheet-tb--sm { padding:0.1rem 0.3rem; }
.ssheet-tb--bold   { font-weight:700; }
.ssheet-tb--italic { font-style:italic; }
.ssheet-tb--strike { text-decoration:line-through; }
.ssheet-tb:disabled { opacity:0.35; cursor:default; pointer-events:none; }
.ssheet-tb-div { width:1px; height:1rem; background:rgb(var(--theme-border,226 232 240)); flex-shrink:0; align-self:center; margin:0 0.1rem; }
.ssheet-tb-sel { font-size:0.68rem; border:1px solid rgb(var(--theme-border,226 232 240)); border-radius:0.25rem; padding:0.1rem 0.25rem; outline:none; cursor:pointer; background:rgb(var(--theme-background,255 255 255)); color:rgb(var(--theme-text,15 23 42)); max-width:6rem; }
.ssheet-tb-lbl { font-size:0.62rem; color:rgb(var(--theme-text-muted,100 116 139)); user-select:none; white-space:nowrap; }
.ssheet-swatch { width:14px; height:14px; border-radius:3px; border:2px solid transparent; cursor:pointer; flex-shrink:0; transition:transform 0.1s; }
.ssheet-swatch:hover { transform:scale(1.18); }
.ssheet-color-btn { width:14px; height:14px; border-radius:3px; border:1px solid rgb(var(--theme-border,226 232 240)); cursor:pointer; display:flex; align-items:center; justify-content:center; font-size:0.6rem; color:rgb(var(--theme-text-muted,100 116 139)); flex-shrink:0; transition:border-color 0.12s; position:relative; }
.ssheet-color-btn:hover { border-color:rgb(var(--theme-brand,248 166 107)/0.5); }
.ssheet-color-input { position:absolute; opacity:0; width:100%; height:100%; cursor:pointer; }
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
.ssheet-cell--cross  { background:rgb(var(--theme-brand,248 166 107)/0.04); }
.ssheet-cell.ssheet-cell--tint { background:rgb(var(--ssheet-tint)); }
.ssheet-input { display:block; width:100%; padding:0.22rem 0.5rem; background:transparent; border:none; outline:none; font-size:0.75rem; line-height:1.4; color:rgb(var(--theme-text,15 23 42)); min-height:1.65rem; min-width:100px; }
.ssheet-input--head    { font-weight:700; }
.ssheet-input--formula { color:rgb(var(--theme-brand,248 166 107)); }
.ssheet-view-head { padding:0.22rem 0.5rem; font-size:0.75rem; font-weight:700; color:rgb(var(--theme-text,15 23 42)); min-height:1.65rem; min-width:100px; }
.ssheet-display { padding:0.22rem 0.5rem; font-size:0.75rem; line-height:1.4; min-height:1.65rem; min-width:100px; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; user-select:none; }
/* formula cells: no forced italic — color is set via displayStyle() only */
.ssheet-display--formula { /* color set inline */ }
.ssheet-display--error   { color:#f87171!important; font-style:normal; }
/* Footer */
.ssheet-footer { padding:0.25rem 0.75rem; background:rgb(var(--theme-surface,241 245 249)/0.5); border-top:1px solid rgb(var(--theme-border,226 232 240)); display:flex; flex-wrap:wrap; align-items:center; gap:0.3rem 0.6rem; flex-shrink:0; }
.ssheet-footer-lbl  { font-size:0.6rem; font-weight:600; color:rgb(var(--theme-text-muted,100 116 139)); opacity:0.7; user-select:none; }
.ssheet-footer-hint { font-size:0.6rem; color:rgb(var(--theme-text-muted,100 116 139)); user-select:none; }
.ssheet-example { font-family:monospace; font-size:0.62rem; color:rgb(var(--theme-text-muted,100 116 139)); cursor:pointer; padding:0.1rem 0.35rem; border-radius:3px; transition:background 0.1s,color 0.1s; }
.ssheet-example:hover { background:rgb(var(--theme-brand,248 166 107)/0.1); color:rgb(var(--theme-text,15 23 42)); }
/* Import dropdown */
.ssheet-import-wrap { position:relative; }
.ssheet-import-menu { position:absolute; top:calc(100% + 4px); left:0; z-index:300; background:rgb(var(--theme-background,255 255 255)); border:1px solid rgb(var(--theme-border,226 232 240)); border-radius:6px; box-shadow:0 4px 16px rgba(0,0,0,0.12); min-width:180px; overflow:hidden; }
.ssheet-import-item { display:flex; flex-direction:column; align-items:flex-start; width:100%; padding:0.5rem 0.75rem; font-size:0.72rem; cursor:pointer; border:none; background:transparent; color:rgb(var(--theme-text,15 23 42)); text-align:left; transition:background 0.1s; }
.ssheet-import-item:hover { background:rgb(var(--theme-brand,248 166 107)/0.08); }
.ssheet-import-hint { font-size:0.6rem; color:rgb(var(--theme-text-muted,100 116 139)); margin-top:1px; }
/* Markdown import modal */
.ssheet-md-import-overlay { position:fixed; inset:0; z-index:400; display:flex; align-items:center; justify-content:center; background:rgba(0,0,0,0.45); backdrop-filter:blur(3px); }
.ssheet-md-import-card { background:rgb(var(--theme-background,255 255 255)); border:1px solid rgb(var(--theme-border,226 232 240)); border-radius:10px; box-shadow:0 8px 32px rgba(0,0,0,0.18); width:min(540px,94vw); padding:1.25rem; display:flex; flex-direction:column; gap:0.75rem; }
.ssheet-md-import-title { font-size:0.85rem; font-weight:700; color:rgb(var(--theme-text,15 23 42)); }
.ssheet-md-import-textarea { width:100%; padding:0.5rem 0.6rem; border:1px solid rgb(var(--theme-border,226 232 240)); border-radius:6px; font-size:0.72rem; font-family:monospace; background:rgb(var(--theme-background,255 255 255)); color:rgb(var(--theme-text,15 23 42)); resize:vertical; outline:none; min-height:160px; }
.ssheet-md-import-hint { font-size:0.65rem; color:rgb(var(--theme-text-muted,100 116 139)); line-height:1.4; }
.ssheet-md-import-actions { display:flex; justify-content:flex-end; gap:0.5rem; }
/* Dark theme for import UI */
body.dark .ssheet-import-menu { background:rgb(var(--theme-background,22 27 34)); border-color:rgb(var(--theme-border,48 54 61)); }
body.dark .ssheet-import-item { color:rgb(var(--theme-text,201 209 217)); }
body.dark .ssheet-import-item:hover { background:rgb(var(--theme-brand,248 166 107)/0.1); }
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
/* Font family dropdown */
.ssheet-font-wrap { position:relative; }
.ssheet-font-btn {
  max-width:8rem; overflow:hidden; text-overflow:ellipsis; white-space:nowrap;
  font-size:0.68rem; min-width:4.5rem; text-align:left;
}
.ssheet-font-panel {
  position:absolute; top:calc(100% + 3px); left:0; z-index:350;
  background:rgb(var(--theme-background,255 255 255));
  border:1px solid rgb(var(--theme-border,226 232 240));
  border-radius:6px; box-shadow:0 4px 18px rgba(0,0,0,0.13);
  width:200px; display:flex; flex-direction:column; overflow:hidden;
}
.ssheet-font-search {
  margin:0.4rem 0.4rem 0.25rem; padding:0.25rem 0.5rem;
  border:1px solid rgb(var(--theme-border,226 232 240)); border-radius:4px;
  font-size:0.7rem; outline:none;
  background:rgb(var(--theme-background,255 255 255)); color:rgb(var(--theme-text,15 23 42));
}
.ssheet-font-search:focus { border-color:rgb(var(--theme-brand,248 166 107)/0.6); }
.ssheet-font-list {
  overflow-y:auto; max-height:220px;
  padding:0.15rem 0;
}
.ssheet-font-item {
  display:block; width:100%; padding:0.28rem 0.75rem; font-size:0.78rem;
  border:none; background:transparent; color:rgb(var(--theme-text,15 23 42));
  text-align:left; cursor:pointer; transition:background 0.1s;
  white-space:nowrap; overflow:hidden; text-overflow:ellipsis;
}
.ssheet-font-item:hover { background:rgb(var(--theme-brand,248 166 107)/0.08); }
.ssheet-font-item--active {
  background:rgb(var(--theme-brand,248 166 107)/0.13);
  color:rgb(var(--theme-brand,248 166 107));
}
/* Font size custom number input */
.ssheet-font-size-input {
  width:3rem; padding:0.1rem 0.25rem;
  border:1px solid rgb(var(--theme-border,226 232 240)); border-radius:0.25rem;
  font-size:0.68rem; outline:none; background:rgb(var(--theme-background,255 255 255));
  color:rgb(var(--theme-text,15 23 42));
}
.ssheet-font-size-input:focus { border-color:rgb(var(--theme-brand,248 166 107)/0.6); }
/* Dark theme for font panel */
body.dark .ssheet-font-panel {
  background:rgb(var(--theme-background,22 27 34));
  border-color:rgb(var(--theme-border,48 54 61));
}
body.dark .ssheet-font-search {
  background:rgb(var(--theme-surface,30 36 44));
  border-color:rgb(var(--theme-border,48 54 61));
  color:rgb(var(--theme-text,201 209 217));
}
body.dark .ssheet-font-item { color:rgb(var(--theme-text,201 209 217)); }
body.dark .ssheet-font-item:hover { background:rgb(var(--theme-brand,248 166 107)/0.1); }
body.dark .ssheet-font-item--active {
  background:rgb(var(--theme-brand,248 166 107)/0.15);
  color:rgb(var(--theme-brand,248 166 107));
}
body.dark .ssheet-font-size-input {
  background:rgb(var(--theme-surface,30 36 44));
  border-color:rgb(var(--theme-border,48 54 61));
  color:rgb(var(--theme-text,201 209 217));
}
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
body.dark .ssheet-toolbar {
  background: rgb(var(--theme-background,30 30 40));
  border-color: rgb(var(--theme-border,55 65 81));
}
body.dark .ssheet-tb {
  border-color: rgb(var(--theme-border,55 65 81));
  color: rgb(var(--theme-text,230 236 245));
}
body.dark .ssheet-tb:hover { background: rgb(var(--theme-brand,248 166 107)/0.1); }
body.dark .ssheet-tb-sel {
  background: rgb(var(--theme-surface,40 44 55));
  border-color: rgb(var(--theme-border,55 65 81));
  color: rgb(var(--theme-text,230 236 245));
}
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
body.dark .ssheet-color-btn { border-color: rgb(var(--theme-border,55 65 81)); color: rgb(var(--theme-text-muted,160 175 195)); }
body.dark .ssheet-tb-div { background: rgb(var(--theme-border,55 65 81)); }
</style>
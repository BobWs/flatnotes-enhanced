# Spreadsheets and tables in notes

Flatnotes-Enhanced has two ways to work with tabular data. Both work the same
in the Docker and the desktop edition, and both are stored as plain text in the
note, so your notes stay readable and portable.

| | Spreadsheet block | Markdown table |
|---|---|---|
| Stored as | a ```` ```spreadsheet ```` code block with JSON | a standard Markdown pipe table |
| Formulas | yes | no |
| Column types, colours, fonts | yes | no |
| Shows in other Markdown apps | as a code block | as a table |
| Edit from | **Edit** button on the sheet | **Edit table** button on the table |

Use a table when you want a note that looks right everywhere. Use a spreadsheet
when you want to calculate.

## Spreadsheets

### Add one

In the editor press the **▦ Insert Spreadsheet** button. In Markdown mode the
sheet is inserted at the cursor; in WYSIWYG mode it is added at the end of the
note. Save the note, then click **Edit** on the sheet in view mode.

### Edit

- Click a cell and type. Enter a formula with a leading `=`.
- **Save** (or Ctrl+S / Cmd+S) writes the sheet into the note. **Discard** throws
  your changes away.
- Undo and redo are in the toolbar (Ctrl+Z / Ctrl+Y outside a cell that is being typed in).
- Add, delete and move rows and columns with the toolbar. Alt+arrow keys move the
  selected row or column.
- Sort the rows by the selected column, A→Z or Z→A. Empty cells stay last.
- Paste a range copied from Excel or Google Sheets into a cell: it fills the grid
  from that cell.
- Import a `.csv`, `.tsv` or `.txt` file (comma, semicolon or tab separated), or a
  Markdown table. Importing replaces the sheet's content and styles; use Undo to go back.
- Column types: text, number, checkbox, emoji, currency (USD, EUR, GBP, JPY),
  dates (several formats). Columns can be aligned and given a number of decimals.
- **Selecting:** click a cell to select it; click a column letter or a row number to
  select the whole column or row; Shift+click or drag for a block of cells, several
  columns or several rows; the corner square (or Ctrl+A) selects everything. The ribbon's
  *Selection* box shows what is selected (`B2:C4`, `Column B`, `Rows 2–3`, `All`).
  Fill, text colour, bold, italic, strikethrough, font, size, wrap, alignment, format and
  decimals all apply to the selection. A selected column or row is stored as one
  column/row style (new rows and columns inherit it); a block of cells is stored cell by
  cell.
- **Keyboard:** arrows move, Shift+arrows extend the selection, Tab / Shift+Tab move
  sideways, Enter or F2 edits the cell (Enter in the editor moves down), typing
  replaces the cell's content, Delete or Backspace empties the selection, Esc stops
  editing. Ctrl+C / Ctrl+X / Ctrl+V copy, cut and paste the selection as tab-separated
  text (works with Excel and Google Sheets); one value pasted over a block fills the block.
  Alt+arrows move the row or column. **Alt+Enter** adds a line break inside a cell, or in
  the formula bar (the cell is switched to wrapped display so the break shows).
- The toolbar is a ribbon with four tabs: Home (font, colours, alignment, number
  format), Rows & Columns, Style (borders, header row) and Data (sort, import). Delete
  row / Delete column remove every selected row / column.
- Cells, rows and columns can be tinted, bold, italic, struck through, coloured, and
  given a font and size. In dark themes tints are blended into the background so text
  stays readable; a cell that also has its own text colour keeps the solid tint.
- **Auto** (next to the text colours) removes a text colour so the text follows the
  theme. A text colour picked without a fill that cannot be read on the current
  theme (dark text on a dark theme, white on a light one) is shown in a nearby
  readable shade; the saved colour does not change. A text colour and a fill chosen
  together, on a cell or on the header row, are shown exactly as picked.
- **Wrap** (Home → Alignment) shows long text on several lines. Rows grow to fit
  unless a row height is set; then the text is clipped to it. A column with wrapped
  text and no set width is held to 20rem. Text that is cut off shows in full when
  you hover it. Wrap is saved as `wrapCells`, `wrapCols` and `wrapRows` and moves
  with its rows and columns.

### Formulas

Rows are numbered from 1 over the data rows (the header row is not counted);
columns are letters. `A1` is the first column of the first data row.

| Syntax | Meaning |
|---|---|
| `A1`, `$A$1` | one cell (the `$` is accepted and has no effect) |
| `A1:C3` | a block of cells |
| `A:A`, `A:C` | whole columns |
| `+ - * / ^`, `( )`, unary `-` | arithmetic |
| `= <> < <= > >=` | comparisons (give 1 or 0) |
| `SUM AVG AVERAGE MUL PRODUCT MIN MAX COUNT MEDIAN ROUND ABS SQRT IF` | functions, e.g. `=ROUND(SUM(B1:B3)/3,2)`, `=IF(A1>0,A1,0)` |
| `=SUM<` | sum of all cells to the left in this row |
| `=SUM^` | sum of all cells above in this column |

Blank cells count as 0 when named directly and are skipped inside ranges.

Errors: `#ERR` (invalid formula or reference), `#DIV/0!`, `#CIRC!` (a formula
depends on itself) and `#REF!` (the row or column it pointed at was deleted).
An error inside a range is passed on to every formula that uses the range.

**References follow the cells.** Inserting a row or column shifts the references
after it, and a range that spans the new row grows. Deleting a row or column
shrinks ranges and turns a reference to the deleted cell into `#REF!`. Moving a
row or column up, down, left or right keeps formulas pointing at the same data.
Sorting rewrites only references to the formula's own row (so `=B1*C1` keeps
working row by row); references to other rows stay where they are, as in Excel.
Undo restores the formulas as they were.

### Saving and conflicts

A save is checked against the note on the server. If the note was changed in
another tab or on another device, nothing is overwritten: the "Note changed
elsewhere" dialog opens and you can overwrite, save a copy, or discard. The
sheet keeps your edit while you decide.

Two identical sheets in one note are told apart by position, so editing the second
changes only the second.

### What the note contains

````
```spreadsheet
{"head":["Item","Qty","Price"],"rows":[["Apple","2","1.5"],["Total","=SUM(B1:B1)","=SUM(C1:C1)"]]}
```
````

If a block cannot be read as JSON it stays visible as text with a warning and is
never replaced by an empty sheet.

## Tables

Hover a table in view mode and click **Edit table** (on touch screens the button
is always visible). The editor:

- adds, deletes and moves rows and columns, sets column alignment, sorts by a column;
- pastes ranges from Excel or Google Sheets and imports a CSV;
- has undo and redo, Enter / ↑ / ↓ to move between rows and Ctrl+Enter to save;
- asks before it discards changes.

Saving rewrites only that table: columns are padded, `|` inside a cell is written
as `\|`, and line breaks inside a cell as `<br>`. The rest of the note is untouched.

The button is left out for a note when the number of tables on screen differs from the
number found in the Markdown (for example with raw HTML tables), so the wrong table
is never edited. Tables in the note preview popup and in shared notes are read-only.

## Limits

- Formulas are numeric: no text functions, dates or cross-sheet references.
- No CSV export yet; copy a range from the sheet instead.
- Sort does not adjust references to other rows.
- Editing happens in view mode, not in WYSIWYG mode.

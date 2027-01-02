# Changelog

All notable changes to Flatnotes-Enhanced are documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

### Planned
- Multi-user support (stretch goal)
- Automatic database backup (more flexible scheduling)

---

## [1.27.0] - 2027-01-02

### Added
- **My tasks** page (Menu > My tasks, `/tasks`): the tasks of all tasks notes in one place. *By note* shows a card per note with progress, groups, subtasks, notes and chips; *By due date* is one list ordered by due date, then priority. Filter by status, priority and due date; *Hide done* is on by default. Layout and filter are remembered in the browser. Archived and trashed notes are left out
- On the My tasks page you can tick a task, move it to its next status (Shift+click, or hold on a touch screen), add a note to it with the *i* button, and add a task to a chosen note and group. Each change is saved to the note the task comes from and checked against the version the page loaded: if the note changed elsewhere, nothing is written and the list is reloaded
- Server: `GET /api/tasks-notes` returns the notes that declare `type: tasks` (archive and trash excluded), with content. It looks at the first 4 KB of each file and remembers the result until the file changes

### Fixed
- Highlighted text is readable in dark themes: `==text==` and the coloured highlights now draw black or white text, whichever reads better on the highlight colour, instead of the theme's light text on a pastel background. The Settings > Appearance preview does the same.
- Lines typed under a task in a tasks note are shown in a softer colour than the task line (as in the Edit tasks window). The colour is the theme's text colour softened towards its background, and for each theme it keeps a contrast of at least 4.5:1; a test checks every theme.

---

## [1.26.0] - 2027-01-01

### Added
- Tasks notes: an **Add a task** field under the progress bar. Enter adds `- [ ] text` at the end of the note, or at the end of the group chosen in the selector next to it (above that group's sub-groups, so the task does not become part of a sub-group). `!high` and `due:` work in the text. The chosen group is remembered per note
- Tasks notes: **Shift+click** on a checkbox or status icon (or a long press on a touch screen) moves the task to its next status: open, in progress, done, cancelled, deferred
- Tasks notes: every heading shows `done/total` for its group and a button that collapses the group. Collapsed groups are remembered per note and also work in read-only views. A heading indented under a task is part of that task and is not a group
- Tasks notes: a **filter** row (status, priority, due date: overdue, today, next 7 days, no date). A task stays visible while one of its subtasks matches. Remembered per note, with "Showing X of Y"
- Tasks notes: an **i button** after each task's chips opens a one-line field; Enter adds the text as a note line under the task, below its existing notes and above its subtasks, indented so it stays part of the task. Text that would start a list, heading, quote, table, code block or rule is escaped with a backslash, so a note never becomes a task or changes the layout. Read-only views (share links, previews) have no button; on touch screens the button has a larger tap area

### Fixed
- Due dates in the rendered tasks view follow the Date Format preference (Settings > Account Preferences) instead of showing `YYYY-MM-DD`. The date field in the Edit tasks window is the browser's own date picker and follows the browser language

---

## [1.25.0] - 2026-12-31

### Added
- Tasks notes: a note with `type: tasks` in its frontmatter is shown as a task list with a progress bar, priority (`!high`, `!med`, `!low`) and due-date (`due:YYYY-MM-DD`) chips, clickable checkboxes and status icons, and an **Edit tasks** window. Statuses are Open `[ ]`, In progress `[/]`, Done `[x]`, Cancelled `[-]` and Deferred `[>]`; cancelled tasks are left out of the progress count. Headings are groups, indented tasks are subtasks, and text on the lines under a task stays with it. See `docs/tasks.md`
- The Edit tasks window: add, delete, move (buttons, Alt+Up/Down, drag and drop), indent, groups, status, priority, due date, sort group, undo and redo, paste a list to add many tasks, Ctrl+Enter to save. Only tasks you change are rewritten, and a note that changed meanwhile is never overwritten
- Ticking a task in the rendered tasks note saves it at once, with the usual conflict dialog when the note changed elsewhere
- **New Note > Tasks note**, and a **Tasks** button on notes that have task lines (or already are tasks notes) to switch the note on or off
- **Hide done** for tasks notes, remembered per note in the browser and shared by the rendered note and the Edit tasks window

### Changed
- The frontmatter of a tasks note is always hidden in the rendered note, in previews and on shared notes

---

## [1.24.1] - 2026-12-30

### Fixed
- Spreadsheet "Fit columns" measures each cell in the font it is drawn in (bold, italic, per-cell font and size), so text is no longer cut off after fitting. Wrapped cells ask for up to the width a wrapped column is held to. Select whole columns to fit only those; with no column selected it fits all columns (the button reads "Fit selected" while columns are selected)
- Resetting fill or text colour on a selected column or row now clears the cells inside it, including cells with a colour of their own and cells coloured through the crossing row or column. A single cell inside a coloured column or row can be reset too
- Applying a fill or text colour to a column or row now shows on cells that had their own colour, and a row coloured across a coloured column shows the row's colour. Other styles (bold, italic, strikethrough, wrap, font, size) set on a column or row also replace the cells' own settings inside it

---

## [1.24.0] - 2026-12-29

### Added
- Spreadsheet selection like Excel: click a cell to select it, click a column letter or row number to select the whole column or row, Shift+click or drag for a block of cells, several columns or several rows. Ctrl+A and the corner square select everything. The ribbon shows the selection (for example `B2:C4`)
- Fill, text color, bold, italic, strikethrough, font, size, wrap, alignment, number format and decimals apply to the whole selection. Delete row and Delete column remove every selected row or column
- Keyboard: Shift+arrows extend the selection, Delete/Backspace empties it, typing replaces a cell, Ctrl+C / Ctrl+X / Ctrl+V copy, cut and paste a block as tab-separated text (one value pasted over a block fills it)
- Alt+Enter adds a line break inside a cell and in the formula bar. The cell switches to wrapped display so the break shows. Cells now edit in a multi-line field that grows with its text

### Changed
- Desktop: the macOS Apple Silicon (arm64) build is switched off for now. GitHub's Apple Silicon build machines were not available for days, and a desktop release needs every build to finish. Releases contain the Windows, Linux and macOS Intel installers; run the Desktop workflow by hand with "include_macos_arm64" to check whether the machines are back
- The "Apply to: Cell | Column | Row" switch is gone; the selection decides. A click now only selects (double-click, F2, Enter or typing starts editing); before, a click started editing at once
- The grid takes keyboard focus after you pick a cell, so arrow keys, Tab and Enter keep working after you leave a cell editor

---

## [1.23.0] - 2026-12-28

### Added
- Spreadsheet toolbar redesigned as a ribbon with Home, Rows & Columns, Style and Data tabs, captioned groups and icons. The scope switch is now a visible "Apply to: Cell | Column | Row" control and starts on Cell (it used to start on Column). On phones only the active tab is shown, in one scrollable row
- "Auto" button for the text color of cells (and "Auto text" for headers): removes the text color so the text follows the theme
- Wrap text: a "Wrap" button (Home → Alignment) for a cell, column or row, stored as `wrapCells`, `wrapCols` and `wrapRows`. Wrapped rows grow to fit unless a row height is set, in which case the text is clipped to it. A column that holds wrapped text and has no set width is held to 20rem. Sheets without these keys are unchanged
- Cut-off text in a cell shows in full in a tooltip on hover

### Changed
- Toolbar labels spelled out (Format, Decimals, Locale; one "Size" group; "Sort column" next to its buttons). Import is two direct buttons (CSV file, Markdown table) instead of a dropdown. The fill and text-color "✕" buttons are now "None" and "Auto"

### Fixed
- Text colors that cannot be read on the current theme (for example dark text on a dark theme) are drawn in a readable shade. Only the display changes; saved colors stay as picked. A text color set together with a fill color (cell tint, or header background and header text) is never adjusted. A header with only a background color gets dark or light text so it can be read

---

## [1.22.1] - 2026-12-25

### Fixed
- Spreadsheet tint colors in dark themes: they were drawn as solid pale colors, which made the cell text hard to read. They now blend into the dark background like callouts. Light themes and saved notes are unchanged. A cell that has both a tint and its own text color keeps the solid tint, because the two were chosen together
- The "Dark" tint swatch is replaced by "Slate", a mid-tone that is visible in both themes. Existing tints in your notes keep their colors

---

## [1.22.0] - 2026-12-23

### Added
- Spreadsheet blocks: a ```` ```spreadsheet ```` code block in a note shows as an editable sheet in view mode. The Insert Spreadsheet button (▦) in the editor toolbar adds one. Formulas (`=SUM(B1:B3)`, `=IF(...)`, `=MEDIAN(A:A)` and more), column types (number, currency, date, checkbox, emoji), alignment, colours, fonts, undo/redo, paste from Excel or Sheets, and CSV/TSV and Markdown import. See `docs/spreadsheets.md`
- Formulas keep pointing at the right cells when you insert, delete or move rows and columns. A formula whose row or column was deleted shows `#REF!`
- Table editor: every table in a note has an "Edit table" button in view mode. The editor adds, deletes and moves rows and columns, sets column alignment, sorts, pastes from Excel or Sheets, imports a CSV and has undo/redo. It edits plain Markdown tables, so the note stays standard Markdown

### Changed
- Saving a spreadsheet or table checks that the note did not change elsewhere. If it did, the "Note changed elsewhere" dialog opens and nothing is overwritten until you choose. Overwrite and Save as copy now act on the change that was attempted from view mode (checkbox, spreadsheet or table)
- Note preview popups show spreadsheets and tables read-only and no longer cut a code block in half
- `npm test` runs the unit tests with Node's built-in runner and works on Node 18 and later

---

## [1.21.1] - 2026-12-12

### Fixed
- Linux desktop: File > Quit was greyed out and Ctrl+Q did nothing, because the GTK menu cannot run the predefined Quit item. It is now a normal item that quits the app
- Linux desktop: the dialog for choosing a file to upload only offered the types the page asks for (images from the editor's image button). It now also offers "All files", like a browser does

---

## [1.21.0] - 2026-12-10

### Added
- The sidebar remembers which folders and tags are expanded (one `localStorage` entry, `fn_sidebar_expanded`). It survives page refreshes, the reload after moving a note, and desktop app restarts. Entries for folders and tags that no longer exist are removed
- Settings → Maintenance shows a "Templates" row
- Desktop: the Preview and Download buttons of an attachment open the file in the system's default app. Links to web pages and email addresses open in the default browser

### Fixed
- The Settings note count (700) did not match the sidebar's "All Notes" count (694) because templates were counted as notes. Templates are now hidden from "All Notes" and search like archived and trashed notes, and "Notes" in Settings excludes them
- The folder sidebar no longer shows "Loading folders..." and collapses when it reloads
- Desktop: a plain link to a web page replaced the notes app in the window; it now opens in the browser

---

## [1.20.0] - 2026-12-09

### Added
- The folder sidebar lists notes that are not in any folder ("Unfiled notes", or "Notes" when there are no folders at all, opened by default). A note can be dragged onto it to move it out of its folder. New route `GET /api/root-notes`. `_trash`, `_archive` and `_templates` stay hidden

### Fixed
- The "All Notes" count in the sidebar left out notes outside folders and notes in folders that also have subfolders
- Dropping a note onto the folder it is already in no longer reports a conflict
- Parallel requests, such as those a page load makes, waited for each other's index lock and retry. They now share one index refresh and always see changes made before they arrived

---

## [1.19.0] - 2026-12-06

### Added
- **Desktop edition** (Windows, macOS on Apple Silicon and Intel, Linux): a standalone app that opens a folder of markdown notes. It bundles the server, listens on the local machine only and stores its own state outside the notes folder. Installers are unsigned; see `docs/desktop/INSTALL.md`
- A notice at start-up when notes in the folder are left out because their file names are not allowed (for example a `?` in the name), listing the names and the reason. New route `GET /api/unusable-notes`

### Changed
- Saving a note checks that it was not changed elsewhere in the meantime and offers to reload or overwrite instead of silently replacing the other change
- Note, metadata and settings files are written atomically, with a short retry when antivirus or a sync client holds the file
- On Windows, note names that Windows reserves (CON, NUL, COM1 and so on) or folders ending in a space or dot are rejected. Files that cannot be used or read are skipped with a warning instead of stopping the server
- The search index moved to `.flatnotes/index/`. Old index files left in `.flatnotes/` are unused and can be deleted

### Fixed
- Rebuilding the search index deleted `.flatnotes/flatnotes.db`, backups and brand assets stored in `.flatnotes/`; the index now lives in its own folder

---

## [1.18.2] - 2026-10-22

### Security
- **Security release – upgrading is strongly recommended for every installation.** Four issues reported privately by a security researcher are fixed. Technical details are in the published security advisory.
- **Cross-site scripting in the note viewer** – Callout titles, attachment cards and task icons are now built with DOM APIs instead of HTML strings, and attachment links accept only `http:` and `https:` targets
- **Path traversal in note paths** – Note titles and folder paths containing absolute paths or empty, `.` or `..` segments are rejected, and the resolved path is verified to stay inside the notes directory before any read, write, move or delete
- **Read-only mode did not block all write routes** – With `FLATNOTES_AUTH_TYPE=read_only`, settings, backup, restore, trash, archive-delete and sharing routes now return `403` for state-changing requests. View-only share links keep working
- **Uploaded files are no longer able to run script in the app's origin** – Attachments and the custom logo/favicon are served with `X-Content-Type-Options: nosniff`; HTML, SVG and XML files additionally get a sandboxing `Content-Security-Policy`. Images, PDFs, text files and downloads behave as before

### Changed
- HTML, SVG and XML attachments opened directly in the browser now display as static content without running scripts. SVG images embedded in notes or used as the logo/favicon render as before
- Note paths that are absolute or contain `.` / empty segments (e.g. `a//b`, `./a`, `/a`) are now rejected with a validation error instead of being saved

### Technical
- `ToastViewer.vue`: new `createSvgIcon()` helper (`createElementNS` + `setAttribute`); `innerHTML` is now used only for fixed, static markup
- `server/main.py`: `require_writable` dependency and `write_deps`; `harden_user_file_response()` applied to the attachment routes and `/api/brand/*`
- `server/notes/models.py`, `server/notes/file_system/file_system.py`: one shared `is_valid_note_path()` used by the API models and the storage layer; `_path_from_title()` performs a lexical containment check
- No dependency, database or configuration changes

### Contributor
- Thanks to the security researcher who reported these issues responsibly and privately

---

## [1.18.1] - 2026-10-22

### Fixed
- **Code blocks with angle brackets no longer truncate notes** – Content such as `<genre>`, `<author>` or `<title>` inside a fenced or indented code block without a highlighting language is now displayed literally (#53)
  - Previously the angle-bracket placeholders disappeared (`input/<genre>/<author>/` rendered as `input//`) and everything after an unclosed `<title>` was missing in reading mode
  - Affects code blocks with no language or a language without syntax highlighting (e.g. `text`, `plaintext`) as well as indented code blocks
  - Code blocks with a supported language (e.g. `python`, `bash`, `html`) were not affected and render exactly as before
  - The Markdown source in the editor was never modified
  - Fixes the viewer, shared notes, note preview popup and editor preview pane

### Changed
- HTML entities typed inside such code blocks (e.g. `&lt;`) are now displayed literally, as the Markdown specification requires. Notes that used `&lt;` / `&gt;` as a workaround can be changed back to plain `<` / `>`

### Technical
- `baseOptions.js`: The code-syntax-highlight plugin is wrapped in `safeCodeSyntaxHighlight()`, which keeps the plugin's own renderer and Prism highlighting but emits unhighlighted code content as text so it is escaped
- Root cause: `@toast-ui/editor-plugin-code-syntax-highlight` emits the code content as raw HTML when Prism has no grammar for the language; the issue reproduces with Toast UI and this plugin alone, without any Flatnotes-Enhanced code
- Highlighted output for supported languages is unchanged
- No backend, SCSS or dependency changes

### Contributor
- Thanks to **@jpurdue** for reporting the issue with a clear reproduction

---

## [1.18.0] - 2026-09-26

### Added
- **Theme Selector** – Full theme picker with 16 predefined color themes
  - Replaces the simple Light/Dark/System cycle button with a dedicated picker panel
  - Themes grouped by family: Default, Dracula, Catppuccin, Gruvbox, Nord, Solarized, Tokyo Night, One
  - Live color swatch and name for each theme in the picker
  - Applies instantly across the entire app — no page reload
  - Selection persists across sessions via `localStorage` (key: `fn_theme`)
  - Light / Dark / System remain available at the top as the **Default** group
  - Keyboard navigation supported in the picker
  - Complements the Custom Branding feature — a custom accent color still overrides every theme's brand color

### Changed
- **NavBar** – The old Light/Dark/System toggle button now opens the theme picker panel instead of cycling through themes
- **Theme system** – Each theme is applied as a class on `body` (e.g. `body.theme-dracula`), overriding the same eight CSS variables the existing Light/Dark themes already use

### Migration
- Existing users' old `darkTheme` true/false preference is automatically migrated to `dark`/`light` on first load, then removed — no action required
- The `.dark` class is still toggled automatically for every dark-mode theme, so any existing `.dark`-scoped styles keep working unchanged

### Technical
- New `client/themes.js` – Central registry of the 16 predefined themes and the three default modes, plus swatch colors for the picker
- New `client/components/ThemePicker.vue` – Theme picker panel, grouped by family with live swatches, active indicator, and keyboard navigation
- `client/helpers.js` – Replaced the true/false dark-theme toggle with `applyTheme()`, `setTheme()`, `getCurrentTheme()`, `getAvailableThemes()`; extended `loadTheme()` with migration logic
- `client/style.css` – Added a `body.theme-*` CSS variable block for each of the 16 themes, alongside the existing `body` / `body.dark` defaults
- `client/partials/NavBar.vue` – Theme button now opens the picker instead of cycling
- No backend, database, or other component changes required — the existing CSS variable system handled everything automatically

---

## [1.17.0] - 2026-09-22

### Added
- **Custom Branding** – Rebrand your instance without touching code
  - New **Branding** tab in Settings for name, accent color, logo, and favicon
  - Custom **name** replaces the app name in the browser tab title
  - Custom **accent color** drives buttons, links, highlights, and the tinted favicon
  - Custom **logo** (SVG, PNG, JPG, WebP, GIF, ICO) replaces the default mark on the login and home pages
  - Custom **favicon** replaces the browser tab icon
  - All changes apply live without a page reload
  - Branding is visible on the login page too (before authentication)
  - **Reset to defaults** button reverts everything

- **Environment variable overrides** – For configuration-as-code deployments
  - `FLATNOTES_BRAND_NAME` – overrides the name set in the UI
  - `FLATNOTES_BRAND_ACCENT` – overrides the accent color set in the UI
  - When set, the corresponding field in the Settings UI is disabled with an explanatory note
  - Logo and favicon remain UI-only (no env var equivalent)

### Technical
- New `BrandingSettings` model in `global_config.py`, embedded in `/api/config` for single-request branding
- New `get_branding()` / `save_branding()` in `user_settings.py`
- New `brand_name`, `brand_accent` columns in `UserSettings` (schema migration)
- New public endpoints: `GET /api/brand/logo`, `GET /api/brand/favicon` (no auth required so they work on the login page)
- New settings endpoints: `GET` / `PUT /api/settings/branding`
- `App.vue` applies accent color and favicon the moment `/api/config` resolves
- New helpers in `helpers.js`: `applyBranding()`, `hexToRgbTriplet()`, `applyBrandFavicon()`
- New reactive state in `globalStore.js`: `brandName`, `brandAccent`, `brandLogoFilename`, `brandIconFilename`
- `router.js` browser tab title now reflects the custom name
- `Logo.vue` renders custom logo/name on login and home pages
- Logo and favicon stored on disk under `.flatnotes/brand/`, served through public endpoints
- Favicon is auto-tinted to match the accent color when no custom favicon is uploaded
- No breaking changes – existing installations continue to work with default branding

---

## [1.16.1] - 2026-09-19

### Fixed
- **Copy button on code blocks no longer adds a trailing newline**
  - The copied content is now trimmed of trailing whitespace before being placed on the clipboard
  - Leading indentation is preserved – only trailing whitespace is stripped
  - Prevents accidental command execution when pasting into a terminal
  - Safe for documentation and tutorials where users copy-paste commands

### Technical
- `ToastViewer.vue`: `processCopyButtons()` now uses `.trimEnd()` on the extracted code text
- Root cause: Prism (Toast UI's syntax highlighter) always appends a `\n` after the last token inside `<code>`
- No SCSS or backend changes required

---

## [1.16.0] - 2026-09-13

### Added
- **Copy button on code blocks** – Every code block in the note viewer now has a one-click copy button
  - Positioned in the bottom-right corner of each code block
  - Theme-muted grey by default, theme-brand on hover
  - Shows a checkmark for 1.5 seconds after copying
  - Works on HTTPS, HTTP, and localhost (with HTTP clipboard fallback)

### Technical
- `ToastViewer.vue`: Added `processCopyButtons()` post-processing function, called alongside other post-processors
- `toastui-editor-overrides.scss`: Added `.code-copy-btn` styles with theme variables
- Uses `navigator.clipboard.writeText()` with `document.execCommand('copy')` fallback for non-secure origins
- No backend changes required – purely frontend enhancement

---

## [1.15.0] - 2026-09-12

### Added
- **Substring Search by Default** – New opt-in toggle in Settings → Preferences
  - When enabled, search terms automatically become substring searches (e.g., `alph` → `*alph*`)
  - No more typing `*` manually for partial matches
  - Works with tags, folders, saved searches, boolean operators, and quoted phrases
  - Toggle off for exact-match behaviour (default)

### Changed
- `SearchResults.vue`: Added `effectiveSortBy` computed property to handle substring mode
- `SettingsPrefs.vue`: Added "Substring search by default" toggle
- `file_system.py`: Added `substring_mode` parameter to `_pre_process_search_term()` and `search()`
- `main.py`: `/api/search` endpoint now passes `substring_mode` from user preferences

### Technical
- New user preference: `substring_search_default` (boolean, default: false)
- Schema migration: added `substring_search_default` column to `user_settings` table
- Backend transforms query tokens by wrapping with `*` when enabled
- Preserves: quoted phrases, `tags:` prefix, boolean operators (`AND`, `OR`, `NOT`), existing wildcards (`*`, `?`)
- No changes to saved searches – they store the exact query string

### Contributor
- Thanks to @Limerick-gh for the feature suggestion

---

## [1.14.2] - 2026-09-05

### Fixed
- **Clipboard copy on HTTP** – Share links can now be copied when accessing the app over plain HTTP (non-HTTPS)
  - Added `document.execCommand('copy')` fallback when `navigator.clipboard` is unavailable
  - Both "Copy link" and "Copy new link" buttons now use the shared helper
  - Success/error toasts preserved for all scenarios
- **SSO independent configuration** – OIDC and OAuth no longer require both sets of environment variables
  - `AUTH_PROVIDER=oidc` works with only `OIDC_*` variables
  - `AUTH_PROVIDER=github` works with only `OAUTH_*` variables
  - No more `sys.exit(1)` when only one provider is configured

### Changed
- `server/auth/oidc/oidc.py`: Restructured base class to read shared vars only; each subclass reads its own credentials independently
- `client/components/ShareModal.vue`: Added `writeToClipboard()` helper with fallback; wrapped copy functions in try/catch

### Technical
- No new dependencies
- Full backward compatibility with existing SSO configurations
- Clipboard fallback uses deprecated but universally supported `document.execCommand('copy')`

---

## [1.14.1] - 2026-09-02

### Added
- **Docker secrets support** – Sensitive data (passwords, secret keys, TOTP keys) can now be loaded from Docker secrets instead of environment variables
  - `entrypoint.sh` now reads secrets from `/run/secrets/`
  - Supported secrets: `flatnotes_secret_key`, `flatnotes_password`, `flatnotes_totp_key`, `oidc_client_secret`, `oauth_client_secret`
  - Existing environment variable fallback is preserved – users can choose either method
  - Best practice for production deployments

### Changed
- `entrypoint.sh`: Added `load_secret()` function and secret loading logic
- Docker Compose examples now include `secrets:` configuration

### Technical
- No dependencies changed – `uv.lock` and `package-lock.json` unchanged
- Full backward compatibility with environment variables
- Secrets are loaded as environment variables inside the container (files are never exposed)

### Contributor
- Special thanks to **@kimllee** for the Docker secrets implementation

---

## [1.14.0] - 2026-09-01

### Added
- **Single Sign-On (SSO) with OIDC/OAuth2** – Log in using Google, GitHub, PocketID, Authelia, Authentik, Keycloak, and any OIDC-compatible provider
- Login page now shows SSO button when `FLATNOTES_AUTH_TYPE=oidc`
- New environment variables: `AUTH_PROVIDER`, `OIDC_DISCOVERY_URL`, `OIDC_CLIENT_ID`, `OIDC_CLIENT_SECRET`, `OIDC_REDIRECT_URI`, `OAUTH_CLIENT_ID`, `OAUTH_CLIENT_SECRET`, `OAUTH_REDIRECT_URI`

### Fixed
- OIDC login no longer throws `NotImplementedError` (500 error)
- `/api/token` endpoint is now disabled when `auth_type=oidc` (prevents accidental use)
- Login page correctly shows SSO button instead of password form when SSO is enabled

### Changed
- Authentication type `oidc` now supported alongside `none`, `read_only`, `password`, and `totp`

### Technical
- Backend: `main.py` now excludes `oidc` from the `/api/token` route
- Backend: `oidc.py` raises `HTTPException(400)` instead of `NotImplementedError`
- Frontend: `LogIn.vue` now conditionally renders SSO button based on `authType`

### Contributor
- Special thanks to **@kimllee** for the OIDC/OAuth2 implementation and collaborative work

---

## [1.13.1] - 2026-08-16

### Changed
- **Frontend dependencies** – Updated to latest stable versions:
  - `vue` → `3.5.40`
  - `vue-router` → `5.2.0`
  - `pinia` → `4.0.2`
  - `vite` → `8.2.0`
  - `axios` → `1.19.0`
  - `@toast-ui/editor` → `3.2.2`
  - And many more dev dependencies
- **Backend dependencies** – Updated to latest stable versions:
  - `fastapi` → `0.141.1`
  - `uvicorn` → `0.52.1`
  - `sqlalchemy` → `2.0.49`
  - `bcrypt` → `4.2.0`
  - And more
- **Build tooling** – Migrated from `pipenv` to `uv` for Python dependency management
- **Dockerfile** – Updated base images to `node:24-alpine` and `python:3.13-slim-trixie`
- **Python runtime** – Updated from 3.11 to 3.13

### Security
- Updated dependencies to address known vulnerabilities
- Pinned `bcrypt` version to resolve compatibility issues

### Technical
- Added `.python-version` and `uv.lock` for reproducible builds
- Updated `.dockerignore` to include new build files (`pyproject.toml`, `uv.lock`, `.python-version`)
- Docker build now uses `uv sync --locked` for deterministic installations

### Upgrading
- **No action required** – this release is backward compatible with existing configurations and data

---

## [1.13.0] - 2026-08-10

### Added
- **Shared Notes** – Full token-based note sharing feature
  - Share any note via secure link with read-only or edit permissions
  - Optional expiry (7/30/90 days or never)
  - Optional password protection (bcrypt-hashed)
  - Multiple share links per note
  - Activity tracking: view count and last-accessed time per link
  - Share modal shows all active links for the current note
  - Bulk revoke all links for a note
- **Shared Links Admin Page** (`/shares`)
  - Dedicated page accessible from NavBar
  - Lists all active share links across all notes, grouped by note
  - View token preview, permission, password indicator, view count, last accessed, expiry
  - Revoke individual links or revoke all per note
  - Empty state and refresh button
- **Visual indicators in Note view**
  - Share button turns orange with "Shared" label when note has active links
  - "Shared: {date}" timestamp appears in note footer
  - Timestamp uses app's date format and locale settings
- **Security**
  - Share routes excluded from PWA cache (NetworkOnly strategy) – revoked links never work from cache
  - Tokens stored as SHA-256 hashes only – raw tokens never persisted
  - Password protection with bcrypt hashing

### Changed
- `NavBar.vue`: Added "Shared Links" menu item (between Attachements and Archive, hidden in Showcase Mode)
- `router.js`: Added `/shared/:token` and `/shares` routes; `"shares"` added to `SHOWCASE_BLOCKED_ROUTES`

### Technical
- New `SharedNote` ORM model in `database.py`
- New API endpoints: `POST /api/share`, `GET /api/share/note/{title}`, `GET /api/share/{token}`, `DELETE /api/share/{token}`, `GET /api/shared/{token}/note`, `PATCH /api/shared/{token}/note`, `GET /api/shares`, `DELETE /api/shares/{hash}`, `DELETE /api/share/note/{title}/all`
- New client components: `SharedNote.vue`, `ShareModal.vue`, `Shares.vue`
- `api.js`: Full set of share-related API functions

---

## [1.12.1] - 2026-08-02

### Security
- **Critical:** Removed public TOTP QR code from login screen – `/api/totp-setup` endpoint now requires authentication
- TOTP QR code is now accessible only via **Settings → Preferences** after logging in
- This patch is a prerequisite for the upcoming **Shared Notes** feature to prevent external visitors from accessing TOTP setup

### Changed
- Login screen no longer displays "Show QR code for authenticator setup" button
- `/api/totp-setup` endpoint now returns 401 (Unauthorized) to unauthenticated callers
- TOTP setup modal moved to Settings → Preferences (visible only when `FLATNOTES_AUTH_TYPE=totp`)

### Technical
- `server/main.py`: Added `dependencies=auth_deps` to `GET /api/totp-setup`
- `client/views/LogIn.vue`: Removed TOTP QR code button and modal import
- `client/views/SettingsPrefs.vue`: Added TOTP QR code button in the avatar action column

---

## [1.12.0] - 2026-07-31

### Added
- **Hide Frontmatter in View & Preview** – Opt-in toggle to remove YAML/TOML metadata blocks from rendered notes
  - Supports both `---` (YAML) and `+++` (TOML) fence formats
  - Toggle in Settings → Preferences (default: OFF)
  - Strips frontmatter in both note view and preview popup
  - Preserves tags (`#pin`, `#archived`) placed above frontmatter
  - File on disk is never modified – purely a display filter
  - Preference stored in user settings database

### Technical
- New `client/frontmatter.js` – frontmatter detection and stripping utility
- New `client/frontmatterStore.js` – reactive singleton for preference state
- `stripFrontmatter` added to `UserPrefs` and `UserPrefsUpdate` models
- Applied to `ToastViewer.vue`, `NotePreview.vue`, and `ToastEditor.vue`
- JSON fallback path updated for database-less setups

### Known Limitation
- Collapsible frontmatter (Obsidian-style `▶ Frontmatter`) is not included in this release due to Toast UI Editor limitations. The hide toggle covers the primary use case for users syncing from external apps.

---

## [1.11.0] - 2026-07-22

### Added
- **Showcase Mode** – Public read-only presentation layer for sharing curated notes (`FLATNOTES_SEARCH_DISABLED=true`)
  - Disables search API (`/api/search` returns empty results)
  - Hides UI elements: search, new note, edit, delete, archive, trash, tags sidebar, bookmarks, templates, attachments, settings
  - Home page shows read-only banner instead of quick-access notes
  - Folder breadcrumbs render as plain text (no search navigation)
  - All other API endpoints remain functional (note retrieval, folder listing)
  - Direct note URLs (`/note/title`) still work

### Security
- Added warning that Showcase Mode is a UI restriction, not a security control
- Recommended to use with `FLATNOTES_AUTH_TYPE=read_only` for public instances

### Technical
- New environment variable: `FLATNOTES_SEARCH_DISABLED` (default: `false`)
- Backend: gated `/api/search` and `/api/tags` endpoints
- Backend: `search_disabled` field added to `/api/config` response
- Frontend: router `beforeEach` guard redirects blocked routes to home
- Frontend: hidden UI elements across NavBar, App, Note, FolderSidebar, and Home pages

### Known Limitation
- Showcase Mode does not protect API endpoints – use with `read_only` auth for public instances

---

## [1.10.0] - 2026-07-09

### Added
- **Saved Searches** – Save and reuse search queries with one click from the sidebar
  - Settings → Searches tab for managing saved searches (create, edit, delete, reorder)
  - Sidebar collapsible section below folders (opt-in via Preferences toggle)
  - Drag and drop to reorder saved searches
  - Active saved search highlighted in sidebar
- **Title Z–A Sort** – Sort by title in descending order (alphabetical Z to A)
  - Added to search results toolbar (toggle button)
  - Added to default note sort in Preferences
  - Added to saved search sort picker
  - Full round-trip support in FolderSidebar and saved search navigation
- **NavBar spacing reduction** – Bottom margin reduced from `48px` to `8px`, reclaiming `40px` of vertical space

### Changed
- Preferences tab redesigned into a balanced 5-row grid layout for cleaner organisation
- `constants.js` now includes `titleDesc: 3` as a sort option
- All sort dropdowns (search results, preferences, saved searches) include Title Z–A
- `SearchResults.vue` now displays a direction toggle button when Title sort is active

### Fixed
- Saved searches now correctly preserve sort direction when saved and re-run
- Folder sidebar active search highlighting now works with Title Z–A sort
- `SearchResults.vue` sort menu now correctly displays the active sort label for all four options
- **Tag Pollution** – Hex colors, port numbers, and config comments no longer appear as tags in the sidebar
  - Tag regex now requires an alphabetical starting character (`[a-zA-Z]`) – no more `#125d0d`, `#14496`, `#07072026` as tags
  - Code-block stripping now handles single and triple backticks separately (````.*?```|`[^`]*` ``) – code comments stay inside code blocks
  - Frontend `noteTags` computed property now strips code blocks and enforces alphabetical tag starts

### Known Limitation
- Numbered tags (e.g., `#456789`) are no longer supported. A preference option may be added in a future release if there's demand.

### Technical
- New `saved_searches` JSON column in `user_settings` table (schema migration via `_EXPECTED_COLUMNS`)
- Backend: `GET /api/settings/saved-searches` and `PUT /api/settings/saved-searches` endpoints
- Frontend: `SavedSearchModal.vue` and `SettingsSavedSearches.vue` components
- Drag-and-drop reordering uses native HTML5 Drag and Drop API
- `FolderSidebar.vue` now includes collapsible saved searches section with drag-to-reorder

---

## [1.9.0] - 2026-06-25

### Added
- **Customisable Date Formatting** – Users can now select preferred locale (language/region) and date style (Short/Medium/Long) in Settings → Preferences
- Live preview of date format when changing settings
- Date formatting now applies to all date displays across the app (search results, note lists, archive, trash, bookmarks, templates, maintenance tab, etc.)
- Memoised `Intl.DateTimeFormat` formatter with automatic store integration – `formatDate()` and `formatDateIso()` helpers

### Changed
- **Backend** – Added `date_locale` and `date_style` to `UserPrefs` and `UserPrefsUpdate` models; `get_prefs()` and `save_prefs()` now handle the new fields
- **Database** – Schema migration adds `date_locale` and `date_style` columns to `user_settings` table (idempotent via `_migrate_schema()`)
- **Frontend** – All date displays now use the `formatDate()` helper instead of pre-computed strings
- **`classes.js`** – `lastModifiedAsString` and `formatTimestamp()` now delegate to `dateFormatter.js`
- **`SettingsPrefs.vue`** – New "Date Format" section with locale dropdown (16 options), style dropdown, and live preview
- **`Templates.vue`** – Fixed pre-existing bug: sorting now uses raw `lastModified` timestamp instead of parsing formatted string
- **`NotePreview.vue`** – `created`/`updated` variables now formatted via `formatDateIso()` before being passed to `ToastViewer`

### Technical
- New `client/dateFormatter.js` – Memoised formatter with cache invalidation on preference save
- `clearDateFormatterCache()` called on save so new preferences take effect immediately without page reload
- `dateLocale` defaults to `'system'` (browser default); `dateStyle` defaults to `'medium'`
- Default behaviour unchanged until user sets preferences

### Fixed
- Templates page sorting now correctly uses raw timestamps (was parsing formatted date strings, causing incorrect sort order with non-default locales)

---

## [1.8.0] - 2026-06-21

### Added
- **Progressive Web App (PWA) support** – Install Flatnotes-Enhanced as a standalone app
- **Offline read-only caching** – Access previously viewed notes when server is unreachable
- **Server reachability detection** – Active polling every 15 seconds to detect offline state
- **Offline banner** – Subtle amber banner appears when server is unreachable
- **Toggle in Settings → Preferences** – Enable/disable offline caching (opt-in, default off)

### Changed
- Service worker registers unconditionally (required for installability), but API caching only when enabled

### Technical
- Uses `vite-plugin-pwa` with `injectManifest` mode
- Workbox runtime caching: NetworkFirst for API (3s timeout), CacheFirst for static assets
- Cache limits: 200 API responses, 100 assets
- Caches clear immediately when feature is disabled

---

## [1.7.2] - 2026-06-11

### Added
- Non-ASCII character support for usernames and passwords (umlauts, accented characters)

### Fixed
- Login no longer fails when passwords contain characters like `ä`, `ö`, `ü`, `ß`, `é`, `è`, `ç`, `ñ`
- Backend no longer crashes with `TypeError` when non-ASCII characters are used in credentials

--- 

## [1.7.1] - 2026-05-31

### Fixed
- Backup list now shows clearer date timestamps with file size and helpful tooltips
- Version check now uses Docker Hub API (primary) with GitHub fallback – more reliable, no more false "Offline" due to rate limits

---

## [1.7.0] - 2026-05-30

### Added
- **Redesigned Archive Page** – Search, sort, and filter archived notes (matching Attachments page design)
- **New Maintenance Tab** – Trash manager, content summary, and system info in a clean two-column layout
- **Preferences Backup & Restore System** – Automatic daily backups, manual backups, and restore with safety confirmation
- **Live Version Check** – Automatic update detection from Docker Hub (primary) and GitHub (fallback)
- **Three new API endpoints**: `GET /api/maintenance/status`, `POST /api/maintenance/trash/empty`, `GET /api/maintenance/backups`, `POST /api/maintenance/backups`, `POST /api/maintenance/backups/restore`, `DELETE /api/maintenance/backups/{filename}`

### Changed
- **Settings Page Refactor** – Split monolithic `Settings.vue` (~1800 lines) into dedicated components for faster loading and easier maintenance
- `FLATNOTES_TRASH_DAYS` environment variable is now surfaced in the Maintenance tab UI

### Fixed
- Archive page now matches Attachments page design consistency

---

## [1.6.3] - 2026-05-25

### Fixed
- **Sidebar expand/collapse** – Expand All now expands all nested folder and tag levels; individual expand/collapse works before AND after using Expand/Collapse All
- **Header colors/font** – H1–H6 now correctly respect user preferences; disabling headers reverts to default theme color and Poppins font

---

## [1.6.2] - 2026-05-24

### Fixed
- **Consistent default sorting** – All "All Notes" entry points (hamburger menu, home page `...`, search page) now respect saved sort preference from Settings → Preferences → Default note sort
- "App Default" option in Settings now saves and persists correctly

---

## [1.6.1] - 2026-05-21

### Fixed
- **Title truncation in editor header** – Long note titles now properly truncate with ellipsis (`…`); folder breadcrumb no longer competes with action buttons for space

---

## [1.6.0] - 2026-05-18

### Added
- **Note Views** – Three width options: Normal (999px), Wide (1400px), Full Screen, configurable in Settings → Preferences

---

## [1.5.1] - 2026-05-14

### Fixed
- **Case-insensitive attachment linking** – `![image](attachments/Photo.png)` now works even if the actual file is named `photo.png`
- **Archive folder scanning** – Archived notes now correctly mark attachments as "in use" on the Attachments page

---

## [1.5.0] - 2026-05-10

### Added
- **Wikilink Popup Modal** – Insert wikilinks using a searchable modal with real-time filtering and keyboard navigation
- **Wikilink rendering** – `[[Note Title]]` now renders as clickable links in the viewer

---

## [1.4.2] - 2026-05-09

### Fixed
- **Note switching while editing** – Switching to a different note while the editor was open no longer causes title mismatches, duplicate note errors, or broken editor state

---

## [1.4.1] - 2026-05-08

### Added
- **Attachment System Overhaul** – 40+ file types supported with proper icons and colours
- **Attachments Page Redesign** – Search, filter by usage (All/In use/Unused), sort by name/category/size/usage, and category badges

---

## [1.4.0] - 2026-05-04

### Added
- **Custom Home Note** – Set any note as your personal start page (Settings → Preferences). Home button, logo, and `Ctrl+Alt+H` all open your chosen note.
- **Preferences Tab Redesign** – Two-column layout for cleaner organisation

---

## [1.3.0] - 2026-05-03

### Added
- **Multi-Instance Support** – Run two or more Flatnotes-Enhanced instances on the same server without session bleed or cache conflicts. Each domain gets its own isolated authentication token.

---

## [1.2.0] - 2026-05-02

### Added
- **Button Label Toggle** – Show/hide text labels next to navigation buttons (Settings → Preferences). Hover tooltips provide context when labels are off.

### Fixed
- Button label preference now correctly restored on page load
- Dropdown menu items now show hover tooltips

---

## [1.1.0] - 2026-04-29

### Added
- **Duplicate Notes** – Copy one or more notes to any folder; originals remain untouched. Smart naming resolves conflicts automatically.
- **Bulk Delete** – Soft-delete multiple notes at once from the sidebar selection mode

---

## [1.0.2] - 2026-04-26

### Added
- **ARM64 Support** – Multi-arch Docker images now support `linux/amd64` and `linux/arm64` (Raspberry Pi, Apple Silicon)

---

## [1.0.1] - 2026-04-25

### Fixed
- Code block background colour in note popup preview for light theme

---

## [1.0.0] - 2026-04-12

### Added
- Initial release of Flatnotes-Enhanced
- Dual sidebars (folders and tags)
- Folder management with nested folders
- Tag system with nested tags and custom colors
- Note popup preview with eye icon
- Enhanced editor (custom highlights, search/replace, smart autocomplete)
- File attachments with PDF preview
- Trash and archive system
- Bookmarks (pin notes with `#pin`)
- Templates from `_templates` folder
- TOTP 2FA support
- SQLite database for user preferences
- Multi-arch Docker builds
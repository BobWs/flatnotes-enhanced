# Desktop edition: status and contracts

Plan: Tauri 2 shell + this FastAPI server as a sidecar. Linux for
development, then Windows, then macOS. Notes stay plain Markdown files.

## Contracts (stable, the shell depends on them)

Start the server (dev: `python server/desktop_entry.py ...`):

    desktop_entry.py --notes-dir DIR --data-dir DIR [--port N]
                     [--app-root DIR] [--exit-on-stdin-close]

- Binds 127.0.0.1 only. `--port` is a preference; a free port is used if
  it is taken. The shell should store the reported port and pass it next
  time, so the browser origin (and its localStorage) stays the same.
- stdout carries exactly one line once the server accepts connections:
  `{"status":"ready","port":N,"pid":N,"nonce":"..."}`. Everything else
  goes to stderr and `<data-dir>/logs/server.log` (rotating).
- Open `http://127.0.0.1:<port>/api/desktop/session?nonce=<nonce>` once.
  It sets the HttpOnly session cookie and redirects to `/`. The nonce
  works once. Without the cookie every API call returns 401.
- Stop by closing the server's stdin (also happens if the shell dies).
- Exit code != 0 and a message on stderr if the notes folder or frontend
  build is missing.
- `--app-root` holds `client/dist`. Default: repo root, or the bundle
  directory when frozen.

Environment (set by the launcher, not by users): `FLATNOTES_DESKTOP`,
`FLATNOTES_STATE_PATH`, `FLATNOTES_PORT`. Settings DB and search index
live in `<data-dir>/folders/<hash of notes path>/`. A folder's existing
`.flatnotes/flatnotes.db` is imported once on first open.

API additions: `PATCH /api/notes/{title}` accepts `expectedLastModified`
and returns 412 if the note changed; `GET /api/config` returns
`desktop: true` and `authType: "desktop"`. In desktop mode `/api/share*`,
`/docs` and `/openapi.json` return 404 and no update check is made.

## Done

- Session 1 (backend): data-loss fix for index rebuilds, atomic writes,
  conflict detection, state path override, desktop auth + launcher.
  Run the tests with `uv sync` then `pytest`.

- Session 2 (frontend, shell, packaging; Linux): desktop auth type in the
  frontend, no service worker and no sharing UI in desktop mode, conflict
  dialog on 412 (note save and viewer checkboxes), PyInstaller bundle,
  Tauri 2 shell. Build everything with `desktop/scripts/build-linux.sh`.
- Session 3 (CI): `.github/workflows/desktop.yml` builds, tests and packages
  on Linux (deb, AppImage), Windows (NSIS installer) and macOS (dmg).
  Installers are unsigned. Run it from the Actions tab ("Desktop", Run
  workflow) or by opening a pull request that touches the desktop files.
  Artifacts are kept for 14 days.
- Session 4 (Windows): CI installs each platform's package and runs
  `desktop/scripts/smoke-installed.py` against it: the server starts, refuses
  requests without a session, keeps its state out of the notes folder, and
  stops when the app is killed. On Windows, note names that Windows reserves
  (CON, NUL, COM1 ...) or that end in a space or dot are rejected, and note
  writes retry briefly when antivirus or a sync client holds the file.
- Session 5 (macOS without an Apple account): ad-hoc signing, separate
  Apple Silicon (aarch64) and Intel (x64) installers, the macOS app menu
  (About, Hide, Quit, Window), SHA256SUMS.txt on releases, and
  `docs/desktop/INSTALL.md` for users. CI checks the ad-hoc signature of the
  installed app. GitHub stops providing Intel runners in fall 2027.
- Session 6 (release preparation): the window remembers its size, position
  and maximized state (`tauri-plugin-window-state`, saved next to
  `config.json`); the start page shows "Opening <folder>..." while the saved
  folder starts instead of the folder button; notes the app leaves out are
  listed by `GET /api/unusable-notes` and announced once per session in a
  toast; the LICENSE is installed with the app; version 1.19.0.
- Version 1.20.0: the folder sidebar lists notes outside folders (a flat notes
  folder is no longer an empty sidebar) and the "All Notes" count is right;
  requests that arrive together share one index sync (`_sync_index_with_retry`
  skips when a sync started after the request arrived), which removed the
  lock-retry waits behind the slow first page load.
- Version 1.21.0: templates are hidden from "All Notes" and search and have
  their own row in Settings; the sidebar remembers expanded folders and tags
  (`client/sidebarState.js`); the shell creates the main window in code so it
  can handle new-window requests, downloads and navigation (`src/links.rs`):
  attachments open from the notes folder in the default app, web and mail
  links in the browser. The opener plugin's click script is off because it
  swallowed clicks on links that open a new window.

- Version 1.21.1: Linux menu and file dialog: muda's GTK backend shows the predefined Quit
  item greyed out (it only supports copy, cut, paste, select all, About and
  separators), so `menu.rs` adds its own Quit item with Ctrl+Q on Linux
  (Windows keeps the predefined one, macOS has it in the app menu). Undo and
  Redo in the Edit menu are greyed out on Linux for the same reason; the
  editor's own Ctrl+Z still works. `file_dialog.rs` answers WebKitGTK's
  `run-file-chooser` with the system's file chooser (the page's types, then
  "All files"); WebKitGTK's own dialog has no "All files" choice.

- Version 1.27.0: My tasks page. Server: `FileSystemNotes.get_tasks_notes()` (quick check of
  the first 4 KB for `type: tasks`, cached per file by modified time and size; archive and
  trash skipped) behind `GET /api/tasks-notes`. Client: `views/Tasks.vue` (route `/tasks`, menu
  entry), `components/TaskRow.vue`, `myTasks.js` (pure: `parseTasksNote`, `visibleEntries`,
  `dueList`, `openCounts`). Changes go through `updateNote` with `expectedLastModified`
  (412: message and reload). Also `markdownTasks.js`: `addTaskNote` (one note line under a
  task, below its notes and above its subtasks, escaped so it never becomes structure) and
  the *i* button in `ToastViewer.vue` that uses it (shipped in 1.26.0).
  Also in 1.27.0: task note lines are wrapped in `.ft-task-note-text` (`markTaskNoteText` in
  `ToastViewer.vue`) and coloured with `color-mix` from `--theme-text`, `--theme-background` and
  `--ft-note-mix` (per-theme overrides for the low-contrast themes; `tests/taskNoteColor.test.mjs`
  checks every theme in `style.css`). Highlight `<mark>` text colour comes from
  `highlightTextColor()` in `colorContrast.js`, applied in `baseOptions.js`.

- Version 1.26.0: tasks polish, client only. `markdownTasks.js`: `cycledStatus`/`cycleTaskLine`,
  `appendTask`/`appendTaskToGroup` (inserts above the group's first sub-heading),
  `taskGroups` (only headings at the start of a line are groups), `taskMatches` (filter).
  `tasksPrefs.js`: collapsed groups, quick-add group and filter per note (localStorage).
  `ToastViewer.vue`: add field, Shift+click / long press, group badges and collapse, filter
  row. `dateFormatter.js`: `formatDateYmd` for due dates.

- Version 1.25.0: tasks notes, client only (no server or desktop changes). Code in
  `client/components/toastui/`: `markdownTasks.js` (pure parser, lossless serializer,
  stale-content guard, make/unmake `type: tasks`), `TaskEditorModal.vue`, `tasksPrefs.js`
  (Hide done per note, localStorage), and the "Tasks notes" section of `ToastViewer.vue`
  (bar, chips, ticking via the tasks parser, modal mount). `frontmatter.js` exports
  `findFrontmatter()`. Ticking only works on tasks notes; normal notes still toggle in edit
  mode only. User guide: `docs/tasks.md`.
- Version 1.24.1: spreadsheet fixes, client only. `writeStyle` now goes through
  `writeLayeredStyle` (`spreadsheetSelection.js`): a write to whole columns or rows
  also drops the cells' own entries inside them; for fill and text colour (`CASCADE_SLOTS`)
  a reset also writes out the crossing row/column colour as cell entries, so one colour
  can be reset without losing its neighbours. `autoFitCols` (the Fit columns button)
  measures with the cells' real fonts and fits only the selected columns when whole
  columns are selected.
- Version 1.24.0: spreadsheet selection model. Client only. `spreadsheetSelection.js`
  holds the pure range helpers; `SpreadsheetBlock.vue` keeps `activeCell` (the anchor)
  plus `selKind` ("cells" | "cols" | "rows") and `selFocus` (the moving corner);
  `selRange` is derived. Styles are written through `writeStyle(STYLE_SLOTS.x, value)`
  to cell keys, column keys or row keys depending on the kind. The grid wrapper holds
  keyboard focus when no cell editor is open (`onGridKeydown`, copy/cut/paste events).
  Cell editors and the formula bar are textareas so Alt+Enter can add line breaks.
- Version 1.23.0: spreadsheet ribbon, readable text colours and wrap text. Client
  only. `SpreadsheetToolbar.vue` is the ribbon; it gets the sheet's editing state
  through `provide("ssheetToolbar", ...)` at the end of the `SpreadsheetBlock.vue`
  script (every control must be listed there). `colorContrast.js` holds the
  display-time readability guard (stored colours never change). Wrap is stored in
  `wrapCells` / `wrapCols` / `wrapRows` and remapped with rows and columns like
  the other style maps. (The macOS arm64 build was switched off after that
  release, see "Temporary: macOS arm64 is switched off" below.)
- Version 1.22.1: dark-theme spreadsheet tints (`SpreadsheetBlock.vue` and
  `colorToRgbTriplet` in `markdownSpreadsheet.js` only). The tint stays stored as
  one opaque colour; it is written to `--ssheet-tint` and `body.dark` blends it
  at 0.22 opacity. Cells with their own text colour keep the solid tint.
- Version 1.22.0: spreadsheet blocks and the table editor. Client only; no
  server or desktop shell change. `markdownSpreadsheet.js`, `markdownTable.js`
  find, parse and replace blocks and tables in a note's markdown (fence and
  frontmatter aware, replaced by position and checked against the text the
  editor opened with). `spreadsheetFormula.js` evaluates formulas,
  `spreadsheetRefs.js` rewrites references when rows or columns change.
  `ToastViewer.vue` mounts `SpreadsheetBlock.vue` and `TableEditorModal.vue`
  (lazy chunks) and saves through `persistMarkdown()`, which sends
  `expectedLastModified`; a 412 emits `conflict` with the attempted markdown
  and `Note.vue` shows its conflict dialog. Unit tests: `npm test`
  (`client/tests`, Node's built-in runner, no extra dependency). Both features
  work the same in the Docker and desktop editions.

## How the pieces fit

- `desktop/src-tauri` is the Tauri 2 shell (Rust). It spawns the bundled
  server (`resources/flatnotes-server`) with `std::process::Command`, so the
  web page has no way to start programs. The shell's own start page
  (`desktop/ui`) is the only page with Tauri access.
- Shell settings (`config.json`: notes folder, last port) live in the OS
  app-config folder; server data and logs in the OS app-data folder.
- `FLATNOTES_SERVER_DIR` overrides where the shell looks for the server
  (for development runs of `cargo run`).
- Tests: `pytest` (server, also against a bundle with
  `FLATNOTES_DESKTOP_BINARY`), `cargo test` in `desktop/src-tauri`,
  `python desktop/scripts/verify-bundle.py` (bundle only).

## Next

- Windows installer is unsigned, so SmartScreen warns on first run. Signing
  needs a certificate (see Public releases below). Not yet decided.
- Notarization (macOS) needs a paid Apple Developer account, which the
  project does not have. Until then the app is signed ad hoc (`-`), as
  Apple Silicon requires, and users approve it once under System Settings >
  Privacy & Security (see INSTALL.md). With an account, add: a Developer ID
  Application certificate and an App Store Connect API key as GitHub secrets,
  signing of the native files inside the server bundle (PyInstaller
  `codesign_identity` and an entitlements file with hardened runtime),
  Tauri's `APPLE_*` variables for the build, and a `spctl`/`stapler` check.
  Switching from ad hoc to Developer ID does not change the identifier or
  where user data lives.
- Public releases: an updater, code-signing for Windows.

## Releasing

1. Set the same version in `package.json` and `desktop/src-tauri/Cargo.toml`
   (also `desktop/package.json`, `pyproject.toml`, and the lock files that
   record it: `package-lock.json`, `desktop/package-lock.json`, `uv.lock`
   and `desktop/src-tauri/Cargo.lock`). The app version comes from
   `Cargo.toml`; `tauri.conf.json` has no version of its own.
2. Push a tag `desktop-v<version>`. The workflow fails early if the tag and
   the two versions differ, then creates a draft GitHub release with the
   installers once all builds pass (three while macOS arm64 is switched off).
3. Check the installers, then publish the draft by hand.

### Temporary: macOS arm64 is switched off

GitHub's macOS arm64 runners were unavailable for days ("The job was not acquired
by Runner of type hosted ... capacity constraints"): 11 re-runs failed on top of
earlier attempts, a manual run on `macos-15` failed four times, and `macos-14` is
deprecated. Because `release` needs every `build` job, one stuck job blocked the
whole draft release and the Desktop edition fell behind the Docker edition
(desktop 1.22.0 vs 1.23.0). So the `macos-arm64` entry is no longer built by default.

- The `plan` job in `.github/workflows/desktop.yml` builds the matrix. The
  `select` at the end of its jq program drops `macos-arm64` unless the manual
  input `include_macos_arm64` is true. Tags and pull requests therefore run
  linux, windows and macos-intel, and the draft release no longer waits for arm64.
  (A job-level `if:` cannot do this: it cannot read the matrix, and GitHub then
  rejects the whole file.)
- To check whether capacity is back: Actions > Desktop > Run workflow, tick
  `include_macos_arm64` (the runner can be changed to `macos-14`). This builds and
  uploads the arm64 installer as a workflow artifact; it does not create a release.
- To bring it back for good: delete the `select` line in the `plan` job (and the
  `include_macos_arm64` input), then run a tag build. Restore the Apple Silicon row
  in the README download table and the macOS note in `docs/desktop/INSTALL.md`.
- User-facing text about this lives in the README (Desktop Edition note and the
  v1.24.0 What's New bullet), `docs/desktop/INSTALL.md` and the CHANGELOG. The last
  `aarch64` installer is in `desktop-v1.22.0`. Intel installers (`x64`) should run on
  Apple Silicon through Rosetta 2; this has not been tested here.
- Until it is back, CI no longer checks the aarch64 build at all. The Apple Silicon
  ad-hoc signature check (see the code signing section) only runs when the manual input
  is used.

## Known issues to schedule

- Windows cannot open notes named CON, PRN, AUX, NUL, COM1-9, LPT1-9 (also
  with an extension) or inside a folder with such a name or one that ends in
  a space or dot. Such files can exist in a folder shared with Linux or a
  NAS. They are left out of the index and a warning in server.log names each
  one; the user has to rename them. Any other file that cannot be read is
  skipped the same way. Tell Windows users in the release notes.
  Names with `< > : " | ? *` are rejected on every system, as in the Docker
  edition. A note that arrives with such a name (for example created on a
  Mac with a `?`) is hidden; the app shows a notice with its name and the
  reason, and it disappears once the file is renamed.

- Every search, tags and folders request runs a full index sync (one
  stat per note). Slow on SMB/NFS with many notes: throttle it.
- Attachments storage creates `attachments/` in the notes folder on
  start, so a read-only folder fails to open. Needs a read-only mode.
- Attachment writes are not atomic yet (notes and metadata are).
- Docker installs keep unused old index files in `.flatnotes/` after the
  index moved to `.flatnotes/index/`. They can be deleted.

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

## Next: Session 2 (frontend and Tauri shell, Linux)

Frontend:
- Treat `authType: "desktop"` like `none` (no login redirect).
- Do not register the service worker when `config.desktop`.
- Hide Shares navigation when `config.desktop`.
- Send `expectedLastModified` on save, update it from each response, and
  handle 412 with a dialog: reload / overwrite / save as copy / cancel.
- On 401 show "reopen the app" instead of the login page.

Shell: onboarding page and native folder picker (before the server
starts), sidecar spawn and ready-line parsing, stdin-close shutdown,
single instance, menu items (change folder, reveal folder, open log).

Packaging: PyInstaller `--onedir`, not `--onefile`. Data files:
`client/dist` and `package.json`. `main.get_module_version` reads
`package.json` from the folder above `main.py`, which will not exist in a
bundle: pass the version in instead. The launcher forces asyncio/h11, so
no uvloop/httptools hidden imports are needed. Exclude OIDC/local auth.

## Known issues to schedule

- Every search, tags and folders request runs a full index sync (one
  stat per note). Slow on SMB/NFS with many notes: throttle it.
- Attachments storage creates `attachments/` in the notes folder on
  start, so a read-only folder fails to open. Needs a read-only mode.
- Attachment writes are not atomic yet (notes and metadata are).
- Docker installs keep unused old index files in `.flatnotes/` after the
  index moved to `.flatnotes/index/`. They can be deleted.

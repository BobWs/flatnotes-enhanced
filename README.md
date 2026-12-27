# Flatnotes-Enhanced

[![License](https://img.shields.io/github/license/BobWs/flatnotes-enhanced)](LICENSE)
[![GitHub release](https://img.shields.io/github/v/release/BobWs/flatnotes-enhanced)](https://github.com/BobWs/flatnotes-enhanced/releases)
[![Docker Pulls](https://img.shields.io/docker/pulls/dockerbobw/flatnotes-enhanced)](https://hub.docker.com/r/dockerbobw/flatnotes-enhanced)


**A professional-grade, feature-rich fork of [Flatnotes](https://github.com/Dullage/flatnotes).**

Flatnotes-Enhanced elevates the original Flatnotes into a powerful, customizable, and user-friendly note-taking application. Designed for professionals and enthusiasts, it offers advanced organization, visual customization, and a seamless user experience—all while maintaining simplicity and performance.

> [!NOTE]
> **Disclaimer:** This is a community fork with limited support. For basic Flatnotes issues, please refer to the [original Flatnotes documentation](https://github.com/Dullage/flatnotes).

---

## 📖 Table of Contents

**Getting started**
- [Key Features](#-key-features)
- [Pages & Views](#-pages--views)
- [Screenshots](#-screenshots)
- [Getting Started](#-getting-started)
- [Docker](#-docker)
- [Docker Compose](#-docker-compose)
- [Docker Secrets](#-docker-secrets-advanced)
- [Manual Installation](#-manual-installation)
- [Environment Variables](#-environment-variables)

**Desktop edition**
- [Desktop Edition](#desktop-edition)

**Features**
- [Preferences Backup & Restore](#-preferences-backup--restore)
- [Custom Home Note](#custom-home-note)
- [PWA Offline Access](#pwa-offline-access)
- [Date Formatting](#date-formatting)
- [Saved Searches](#saved-searches)
- [Themes](#themes)
- [Branding](#branding)
- [Frontmatter Support](#frontmatter-support)
- [Shared Notes](#shared-notes)
- [Showcase Mode](#showcase-mode-public-read-only)

**Security & auth**
- [SSO Configuration](#-sso-configuration-oidc--oauth2)

**Other**
- [Known Issues & Roadmap](#-known-issues--roadmap)
- [Tags](#tags)
- [Multi-Instance Setup](#multi-instance-setup)
- [License](#-license)
- [Acknowledgments](#-acknowledgments)

---

## 🆕 What's New in v1.23.0

- **Spreadsheet ribbon** – The spreadsheet toolbar is now a ribbon with Home, Rows & Columns, Style and Data tabs, grouped controls with icons and clear labels, and a visible *Apply to: Cell | Column | Row* switch (it starts on Cell). On a phone only the active tab is shown, in one scrollable row.
- **Readable text colors** – *Auto* in the text-color row removes a text color so the text follows the theme. A text color picked on its own that cannot be read on the current theme is shown in a nearby readable shade; the saved color does not change. A text color chosen together with a fill color is never touched.
- **Wrap text** – The *Wrap* button (Home → Alignment) shows long text on several lines for a cell, column or row. Rows grow to fit unless you set a row height. Text that is cut off shows in full when you hover it. Notes without wrap behave as before.

### v1.22.1

- **Spreadsheet tints in dark themes** – Cell, column and row tint colors now blend into dark themes the way callouts do, so text on a tinted cell stays readable. Light themes look the same as before, and your existing notes need no changes.

### v1.22.0

- **Spreadsheets in notes** – Add a spreadsheet to any note with the ▦ button in the editor toolbar. In view mode click **Edit** to type values and formulas (`=SUM(B1:B3)`, `=IF(A1>0,A1,0)`), set column types (number, currency, date, checkbox), colours and fonts, undo and redo, paste a range from Excel or Google Sheets, or import a CSV. Formulas follow their cells when you insert, delete or move rows and columns. The sheet is stored as plain text inside the note. See [docs/spreadsheets.md](docs/spreadsheets.md).
- **Table editor** – Hover a table in a note and click **Edit table** to add, delete, move and sort rows and columns, set alignment, paste from Excel or Sheets and import a CSV. It edits ordinary Markdown tables, so your notes stay portable.
- **Safe saving** – Changes made in view mode (checkboxes, spreadsheets, tables) are checked against the saved note. If the note changed in another tab or device you get the "Note changed elsewhere" dialog instead of losing a change.

### v1.21.1

- **Linux desktop: Quit works** – File → Quit was greyed out and Ctrl+Q did nothing. Both work now.
- **Linux desktop: choose any file to upload** – The file dialog for attachments now has an "All files" choice next to "Image files", like in a browser, so PDFs, documents and other files can be picked from the editor's image button.

### v1.21.0

- **Expanded folders and tags are remembered** – The sidebar keeps the folders and tags you opened across page refreshes, reloads after moving a note, and app restarts, in both the Docker and desktop editions. The state is stored per device; entries for folders and tags that no longer exist are removed.
- **Consistent note counts** – Templates are no longer counted in "All Notes" or found by search. Settings → Maintenance has a separate **Templates** row, so Notes, Templates, Archive and Trash add up to everything.
- **Desktop: attachments and links work** – The Preview and Download buttons open the attachment in your system's default app (PDF viewer, image viewer, Office and so on). Links to web pages and email addresses open in your default browser instead of replacing the notes app in the window.

### v1.20.0

- **Notes outside folders in the sidebar** – The folder sidebar now lists notes that are not in any folder, after the folders. If your notes folder has no subfolders (for example after moving from the original Flatnotes), they are listed right away instead of an empty sidebar. System folders (`_trash`, `_archive`, `_templates`) stay hidden. You can drag a note onto this section to take it out of a folder.
- **Correct "All Notes" count** – The count now includes notes outside folders and notes in folders that also have subfolders, which were left out before.
- **Faster page loads** – Requests that arrive together now share one index refresh instead of waiting for each other (six parallel requests dropped from 1.6 s to 0.5 s with 500 notes). This helps the desktop and Docker editions.

### v1.19.0

- **Desktop edition (pre-release)** – Flatnotes-Enhanced now runs as a standalone app on **Windows, macOS (Apple Silicon and Intel) and Linux**, with no Docker or server required. Pick any notes folder, including a mapped drive or NAS share. Notes stay plain Markdown files; the app works offline and sends nothing anywhere.
  - Download the installers from the [releases page](https://github.com/BobWs/flatnotes-enhanced/releases) — installers are unsigned, so your OS will ask for approval once. See [docs/desktop/INSTALL.md](docs/desktop/INSTALL.md).
  - New: conflict protection (saving a note that changed elsewhere offers reload/overwrite), atomic writes with antivirus-safe retry, window state memory, and a notice when notes are hidden by filename.
- **Docker edition** – Shares the same 1.19.0 code. The search index moved to `.flatnotes/index/`, fixing an issue where rebuilding the index could delete `flatnotes.db`, backups and brand assets. Old index files left in `.flatnotes/` are unused and can be deleted.

- View [full changelog](https://github.com/BobWs/flatnotes-enhanced/releases) latest version
- See the [Changelog](CHANGELOG.md) file for complete version history.

---

## ✨ Key Features

### 📁 Advanced Organization

| Feature | Description |
|---------|-------------|
| Dual Sidebars | Separate sidebars for folders and tags, with smooth toggle functionality. |
| Folder Management | Full nested folder support with auto-creation from note titles. |
| Bulk Operations | Select multiple notes and move them to existing or new folders. |
| Drag & Drop | Intuitive drag-and-drop for moving notes between folders. |
| Smart Counters | Real-time note counts for folders and tags. |
| Duplicate Notes | Copy one or more notes to any folder; originals remain untouched. Smart naming resolves conflicts automatically (Report (copy), Report (copy 2), etc.). |
| Bulk Delete | Soft-delete multiple notes at once from the sidebar. Notes go to _trash and can be restored later. |

### 🏷️ Tag System

| Feature | Description |
|---------|-------------|
| Nested Tags | Hierarchical tag support (e.g., `#projects/ux`). |
| Custom Colors | Assign unique colors to tags with live preview. |
| Tag Sidebar | Searchable tag list with collapse/expand functionality. |
| Visual Chips | Pill-shaped tags with nested path display (e.g., `projects › ux`). |
| Clean Tagging | Tags must start with a letter – no more hex colors, port numbers, or config comments cluttering your sidebar.|

### 📝 Enhanced Editor

| Feature | Description |
|---------|-------------|
| Custom Highlights | Colored text highlighting with picker and default colors. |
| Search & Replace | Full search/replace functionality (`Ctrl+H`). |
| Smart Autocomplete | Real-time suggestions for tags, callouts, variables, and task icons. |
| File Attachments | Support for 40+ file types – documents (`DOCX, ODT, TXT`), spreadsheets (`XLSX, CSV`), presentations (`PPTX`), archives (`ZIP, RAR, 7Z`), audio (`MP3, WAV, FLAC`), video (`MP4, MKV, MOV`), code files (`JS, PY, HTML, JSON`), and more. Proper icons and colours for each category. |
| PDF Preview | In-browser preview for attached PDFs. |
| Wikilink Popup Modal | Insert wikilinks using a searchable popup modal |
| Copy Code Blocks | One-click copy button on every code block in the note viewer, with visual confirmation. |

### 🎨 Visual Customization

| Feature | Description |
|---------|-------------|
| Callout Blocks | Obsidian-style callouts (`> [!note]`) with custom colors and icons. |
| Header Colors | Custom colors for H1-H6, with per-header enable/disable. |
| Table Styling | Custom header colors and zebra striping. |
| Spreadsheets | Editable spreadsheet blocks with formulas, column types and CSV import (`docs/spreadsheets.md`). |
| Table Editor | Edit Markdown tables in a grid: rows, columns, alignment, sort, paste from Excel. |
| Quote Styling | Custom border and background colors (separate for light/dark mode). |
| Task Icons | Obsidian-style task markers (`- [>]`) with custom colors. |
| Nested Tasks | Collapsible nested tasks support with chevron marker. |
| Tag Colors | Per-tag color overrides with global enable/disable. |
| Custom Task Icons | Customize colors for Obsidian-style task markers (see Settings page). |
| Theme Selector | 16 predefined color themes (Dracula, Catppuccin, Gruvbox, Nord, Solarized, Tokyo Night, One), selectable from the navbar. |

### 👁️ Preview System

| Feature | Description |
|---------|-------------|
| Note Popup Preview | Click the eye icon to preview notes without opening. |
| Full Rendering | Previews render callouts, tags, tables, and highlights. |
| Smart Positioning | Popup automatically positions near the clicked button. |
| Toggle Option | Enable/disable preview in settings. |

### 🗑️ Note Management

| Feature | Description |
|---------|-------------|
| Soft Delete | Notes move to `_trash` folder; not permanently deleted. |
| Trash Page | Browse, restore, or permanently delete trashed notes. |
| Archive | Move notes to `_archive` folder with automatic `#archived` tag. |
| Bookmarks | Pin important notes with `#pin` tag. |
| Templates | Save and reuse note templates from `_templates` folder. |

### 🔄 Navigation & UI

| Feature | Description |
|---------|-------------|
| Back/Forward | Navigate through recently viewed notes. |
| Home Button | Always-visible home button for quick access. |
| Mobile Optimized | Responsive design for all screen sizes. |
| Theme Toggle | Light/Dark/System theme with automatic OS detection. |
| Preferences | Display name, avatar, default sort, note preview toggle, button label toggle, custom home note. |
| Shared Links Menu | Access the Shared Links admin page from the navbar. |

### 💾 Data & Storage

| Feature | Description |
|---------|-------------|
| SQLite Database | Persistent storage for user preferences and settings. |
| Metadata Sidecars | Creation/modification dates stored in `.meta.json` files. |
| JSON Migration | Automatic migration from legacy JSON settings. |
| Multi-User Ready | Database schema supports multiple users. |
| Multi-Instance Support | Run **two or more Flatnotes-Enhanced instances** on the same server. |

### 🔐 Authentication

| Feature | Description |
|---------|-------------|
| TOTP Support | Two-factor authentication with QR code setup (available in Settings → Preferences after login). |
| Multiple Auth Types | None, Read-Only, Password, or TOTP. |
| OIDC / OAuth2 (SSO) | Single Sign-On with Google, GitHub, PocketID, Authelia, Authentik, Keycloak, and more |
| Non-ASCII Support | Usernames and passwords support umlauts (ä, ö, ü, ß) and accented characters. |
| Showcase Mode | **For public instances:** Use `FLATNOTES_AUTH_TYPE=read_only` together with `FLATNOTES_SEARCH_DISABLED=true` to create a genuinely read-only showcase instance. |
| Read-Only Enforcement | `FLATNOTES_AUTH_TYPE=read_only` now blocks state-changing requests at the API level, not just in the UI. View-only share links continue to work. |

---

## 📋 Pages & Views

| Page | Purpose |
|------|---------|
| Home | Quick access to recently modified notes. |
| Search | Full-text search with sorting options. |
| Note Editor | WYSIWYG/Markdown editing with all enhancements. |
| Folders | Browse and manage notes by folder structure. |
| Tags | Browse and manage notes by tags. |
| Archive | Browse, search, sort, and restore archived notes. Empty archive with confirmation. |
| Trash | Manage soft-deleted notes. |
| Bookmarks | View all pinned notes. |
| Templates | Manage note templates. |
| Attachments | Browse, search, filter, and sort file attachments. Category badges show file types at a glance. |
| Settings | Full customization interface. |
| Shared Links | View and manage all active share links across all notes. Revoke individual links or bulk revoke per note. |

---

## ⚙️ Settings Configuration

| Tab | Configuration Options |
|-----|----------------------|
| Callouts | Create custom callout types with icons and colors. |
| Appearance | Header colors, highlight colors. |
| Advanced | Table styling, quote styling. |
| Tags | Global tag colors + per-tag overrides. |
| Task Icons | Custom colors for task markers. |
| Searches | Create, edit, delete, and reorder saved searches. Run searches directly from the Settings page. |
| Preferences | Display name, avatar, TOTP QR code setup (if enabled), default sort, note view, note preview toggle, button label toggle, custom home note, offline caching (PWA), show saved searches in sidebar, hide frontmatter in view & preview, substring search by default, date formatting (locale + style). |
| Branding | Custom name, accent color, logo, and favicon for white-labeling. |
| Maintenance | Trash manager, content summary, backups, version check, system info. |

---

## 📸 Screenshots

> [!NOTE]
> Some Screenshots of the Enhanced Features

| Feature | Screenshot |
|---------|------------|
| Flatnotes-Enhanced Home Page | ![Home Page](images/notes_main.png) |
| Folder sidebar with drag & drop | ![Folders Sidebar](images/sidebar_folders.png) |
| Tag sidebar with color chips | ![Tags Sidebar](images/sidebar_tags.png) |
| Note popup preview | ![Note popup preview](images/note_popup_preview.png) |
| Settings page (Callouts tab) | ![Settings - Callouts](images/settings_callouts.png) |
| Settings page (Appearances tab) | ![Settings - Headers](images/settings_headers.png), <br> ![Settings - Highlights](images/settings_highlights.png) |
| Settings page (Advanced tab) | ![Settings - Table](images/settings_table.png), <br> ![Settings - Quote](images/settings_quote.png) |
| Settings page (Tags tab) | ![Settings - Tags](images/settings_tags_1.png), <br> ![Settings - Tags](images/settings_tags_2.png) |
| Settings page (Task Icons tab) | ![Settings - Task Icons](images/settings_task_1.png), <br> ![Settings - Task Icons](images/settings_task_2.png) |
| Settings page (Account tab) | ![Settings - Account](images/settings_account_1.png), <br> ![Settings - Account](images/settings_account_2.png) |
| Settings page (Searches tab) | ![Settings - Searches](images/settings_searches.png) |
| Settings page (Maintenance tab) | ![Settings - Maintenance](images/settings_maintenance_1.png), <br> ![Settings - Maintenance Backup & Restore](images/settings_maintenance_2.png) |
| Note Editor (insert wikilink) | ![ToastEditor - Wikilink button](images/wikilink_editor_button.png), <br>  ![ToastEditor - popup modal](images/wikilink_popup_modal.png) |
---

## 🚀 Getting Started

### Prerequisites

- Python 3.13+
- Node.js 20+ (recommended: 24+)
- `uv` for Python dependency management ([Installation guide](https://docs.astral.sh/uv/getting-started/installation/))
- (Optional) Docker for containerized deployment

---

## 🐳 Building the Docker Image

If you prefer to use Docker, you can build the image yourself:

```bash
# Clone the repository
git clone https://github.com/BobWs/flatnotes-enhanced.git
cd flatnotes-enhanced

# Build the Docker image
docker build -t flatnotes-enhanced:latest .

# Run the container
docker run -d \
  --name flatnotes-enhanced \
  -p 8080:8080 \
  -v "$(pwd)/data:/data" \
  -e "FLATNOTES_AUTH_TYPE=password" \
  -e "FLATNOTES_USERNAME=user" \
  -e "FLATNOTES_PASSWORD=changeMe!" \
  flatnotes-enhanced:latest
```

## 🐳 Docker

**Supports `linux/amd64` and `linux/arm64` (Raspberry Pi, Apple Silicon).**

```bash
docker pull dockerbobw/flatnotes-enhanced:latest
docker run -d \
  --name flatnotes-enhanced \
  -p 8080:8080 \
  -v ./data:/data \
  -e "FLATNOTES_AUTH_TYPE=password" \
  -e "FLATNOTES_USERNAME=user" \
  -e "FLATNOTES_PASSWORD=changeMe!" \
  dockerbobw/flatnotes-enhanced:latest
```

## 🐳 Docker Compose

For a persistent setup, use Docker Compose instead of a long `docker run` command. Create a `compose.yml` file next to a `data/` folder:

```yaml
services:
  flatnotes-enhanced:
    container_name: flatnotes-enhanced
    image: dockerbobw/flatnotes-enhanced:latest
    restart: unless-stopped
    ports:
      - "8080:8080"
    volumes:
      - ./data:/data
    environment:
      TZ: "Europe/Berlin"
      FLATNOTES_AUTH_TYPE: "password"
      FLATNOTES_USERNAME: "user"
      FLATNOTES_PASSWORD: "changeMe!"
      FLATNOTES_SECRET_KEY: "changeMeToo-a-long-random-string"
```

Then start it:

```bash
docker compose up -d
```

Open `http://localhost:8080`.

> [!IMPORTANT]
> `FLATNOTES_SECRET_KEY` should be a long random string — generate one with `openssl rand -hex 32`. It signs login tokens, so changing it later invalidates existing sessions.

**More deployment examples** — Docker secrets, SSO/OIDC, reverse proxy on a shared Docker network, and Synology/NAS bind mounts — are in the wiki: [Docker Compose Examples](https://github.com/BobWs/flatnotes-enhanced/wiki/Docker-Compose-Examples).

### Updating

```bash
docker compose pull
docker compose up -d
```

To pin a version instead of following `latest`, change the image tag (e.g. `:v1.18.1`). See the [Tags](#tags) list for version history.

---

## 📦 Manual Installation

### Step 1: Clone the Repository

```bash
git clone https://github.com/BobWs/flatnotes-enhanced.git
cd flatnotes-enhanced
```

### Step 2: Install Python Dependencies

```bash
# Install uv if you don't have it
curl -LsSf https://astral.sh/uv/install.sh | sh

# Sync dependencies (creates virtual environment and installs packages)
uv sync
```

### Step 3: Install Frontend Dependencies

```bash
# Install frontend dependencies
npm ci
```

### Step 4: Build the Frontend

```bash
npm run build
```

### Step 5: Run the Server

```bash
# Activate the virtual environment
source .venv/bin/activate

# Run the server
uvicorn server.main:app --host 0.0.0.0 --port 8080

# Or with auto-reload for development:
uvicorn server.main:app --reload --host 0.0.0.0 --port 8080
```

### Step 6: Access Flatnotes-Enhanced

Open your browser and navigate to `http://localhost:8080`

---

## Summary

| Change | Why |
|--------|-----|
| Replace `pipenv` with `uv` | `uv` is the new toolchain |
| Add Python 3.13 requirement | The app now runs on 3.13 |
| Add `uv sync` step | Creates venv and installs deps |
| Remove `pipenv run` | `uv` uses a different approach |

---

## 🌍 Environment Variables

| Variable | Description | Default |
|----------|-------------|---------|
| `FLATNOTES_AUTH_TYPE` | Authentication type (`none`, `read_only`, `password`, `totp`, `oidc`) | `password` |
| `FLATNOTES_USERNAME` | Username for password authentication | (required) |
| `FLATNOTES_PASSWORD` | Password for password authentication | (required) |
| `FLATNOTES_SECRET_KEY` | Secret key for JWT tokens | (required) |
| `FLATNOTES_PATH` | Path to notes storage | `/data` |
| `FLATNOTES_HOST` | Host to bind the server to | `0.0.0.0` |
| `FLATNOTES_PORT` | Port to bind the server to | `8080` |
| `FLATNOTES_TRASH_DAYS` | Auto-delete trash older than N days (0 = disabled) | `0` |
| `ENABLE_DATABASE` | Enable SQLite database for settings | `true` |
| `DATABASE_PATH` | Path to SQLite database file | `/data/.flatnotes/flatnotes.db` |
| `DATABASE_ECHO` | Enable database SQL logging | `false` |
| `LOGLEVEL` | Logging level (`DEBUG`, `INFO`, `WARNING`, `ERROR`) | `INFO` |
| `FLATNOTES_SEARCH_DISABLED` | Disable search and hide UI elements (Showcase Mode) | `false` |
| `AUTH_PROVIDER` | OIDC provider type (`oidc` or `github`) | `oidc` |
| `OIDC_DISCOVERY_URL` | OIDC provider discovery URL | (required for OIDC) |
| `OIDC_CLIENT_ID` | OIDC client ID | (required for OIDC) |
| `OIDC_CLIENT_SECRET` | OIDC client secret | (required for OIDC) |
| `OIDC_REDIRECT_URI` | OIDC callback URL | (required for OIDC) |
| `OAUTH_CLIENT_ID` | GitHub OAuth client ID | (required for GitHub) |
| `OAUTH_CLIENT_SECRET` | GitHub OAuth client secret | (required for GitHub) |
| `OAUTH_REDIRECT_URI` | GitHub OAuth callback URL | (required for GitHub) |
| `FLATNOTES_BRAND_NAME` | Custom instance name (overrides the Settings UI value) | (unset) |
| `FLATNOTES_BRAND_ACCENT` | Custom accent color, hex format (overrides the Settings UI value) | (unset) |

---

## 🔐 Docker Secrets (Advanced)

For production deployments, you can use Docker secrets to store sensitive data instead of environment variables. This keeps passwords and keys out of your compose file and out of `docker inspect` output.

> [!TIP]
> **Looking for a complete compose file?** See [Docker Compose Examples → Example 2](https://github.com/BobWs/flatnotes-enhanced/wiki/Docker-Compose-Examples) in the wiki. It shows a full working secrets-based setup including the `/data` volume.

### How it works

1. Create plain-text files containing each secret:
   ```bash
   mkdir -p secrets
   echo "your-password" > secrets/flatnotes_password.txt
   openssl rand -hex 32 > secrets/flatnotes_secret_key.txt
   chmod 600 secrets/*.txt
   ```

2. Reference the secrets in your `compose.yml`. Each secret is mounted into the container at `/run/secrets/<name>`, and the corresponding environment variable points at that path rather than holding the value directly:
   ```yaml
   services:
     flatnotes-enhanced:
       image: dockerbobw/flatnotes-enhanced:latest
       secrets:
         - flatnotes_password
         - flatnotes_secret_key
       environment:
         FLATNOTES_PASSWORD: /run/secrets/flatnotes_password
         FLATNOTES_SECRET_KEY: /run/secrets/flatnotes_secret_key

   secrets:
     flatnotes_password:
       file: ./secrets/flatnotes_password.txt
     flatnotes_secret_key:
       file: ./secrets/flatnotes_secret_key.txt
   ```

3. Start the container as usual:
   ```bash
   docker compose up -d
   ```

### Supported secrets

| Secret | Environment variable |
|--------|---------------------|
| `flatnotes_secret_key` | `FLATNOTES_SECRET_KEY` |
| `flatnotes_password` | `FLATNOTES_PASSWORD` |
| `flatnotes_totp_key` | `FLATNOTES_TOTP_KEY` |
| `oidc_client_secret` | `OIDC_CLIENT_SECRET` |
| `oauth_client_secret` | `OAUTH_CLIENT_SECRET` |

### Environment variable fallback

Environment variables still work as a fallback — you don't need to use secrets if you prefer the simpler approach. You can also mix the two: use secrets for passwords and keys, and plain environment variables for non-sensitive settings like `TZ` or `FLATNOTES_AUTH_TYPE`.

> [!NOTE]
> Secret files are read at container startup. If you rotate a secret, restart the container (`docker compose up -d --force-recreate`) for the new value to take effect.

---

## 💾 Preferences Backup & Restore

Your preferences (colors, callouts, tag settings, appearance, etc.) are automatically backed up daily. Backups are stored in `/data/.flatnotes/backups/`.

| Feature | Description |
|---------|-------------|
| **Automatic backups** | Created once per calendar day on app startup |
| **Retention** | Keep last N backups (default 7) – auto-pruned |
| **Manual backup** | Click "Backup now" in Maintenance tab |
| **Restore** | Select any backup and confirm (requires typing `RESTORE`) |
| **Safety** | Automatic `pre_restore` backup before any restore operation |

> [!NOTE]
> Backups contain **settings only** – your notes are stored as plain markdown files and are never touched by backup/restore.

---

## Desktop Edition

Flatnotes-Enhanced is also available as a **standalone desktop app** for Windows, macOS and Linux. No Docker, no server — just pick a folder and go.

**Download:** Grab the installer for your system from the [releases page](https://github.com/BobWs/flatnotes-enhanced/releases).

| System | File |
|--------|------|
| Windows 10 and 11 | `Flatnotes_1.23.0_x64-setup.exe` |
| macOS, Apple Silicon | `Flatnotes_1.23.0_aarch64.dmg` |
| macOS, Intel | `Flatnotes_1.23.0_x64.dmg` |
| Linux (Debian/Ubuntu) | `Flatnotes_1.23.0_amd64.deb` |
| Linux (any distribution) | `Flatnotes_1.23.0_amd64.AppImage` |

**First run:** the installers are not code-signed, so your OS asks for approval once:
- **Windows:** SmartScreen → More info → Run anyway. No admin rights needed.
- **macOS:** open once, click Done, then System Settings → Privacy & Security → Open Anyway. If macOS says "damaged", run `xattr -dr com.apple.quarantine /Applications/Flatnotes.app`.
- **Linux:** no approval needed.

**What it does:**
- Opens any notes folder — local, mapped drive, UNC path, or NAS share.
- Runs entirely on your machine; the built-in server listens on `127.0.0.1` only and stops when the app closes.
- Settings, search index and logs live in the OS app-data folder, not in your notes folder.
- Detects when a note changed elsewhere (sync client, another editor) and offers to reload or overwrite instead of silently replacing it.
- Remembers window size, position and maximized state.

**Not included:** automatic updates (download and reinstall to update), and SMB/SFTP/NFS protocol support (use your OS's native mount — mapped drive or UNC path — instead).

**Hidden notes:** Windows cannot open files named `CON`, `NUL`, `COM1` and so on, and no system allows `< > : " | ? *` in note names. Such notes are hidden and the app shows a notice naming each one so you can rename it. Details in [docs/desktop/INSTALL.md](docs/desktop/INSTALL.md).

---

## Tags

- `latest` – newest version (multi-arch: `linux/amd64` + `linux/arm64`)
- `v1.23.0` – Spreadsheet ribbon, readable text colors, wrap text
- `v1.22.1` – Dark-theme tint fix for spreadsheets
- `v1.22.0` – Spreadsheets in notes, table editor, formulas that follow row and column changes
- `v1.21.1` – Linux desktop: working Quit menu item and Ctrl+Q, "All files" choice in the file dialog
- `v1.21.0` – Remembered sidebar state, consistent note counts, desktop attachment preview and links
- `v1.20.0` – Root notes in the folder sidebar, correct "All Notes" count, faster page loads
- `v1.19.0` – Desktop edition (pre-release) + index isolation fix for Docker
- `v1.18.2` – Security Release – four privately reported issues fixed; upgrading strongly recommended
- `v1.18.1` – Bug Fix – Code blocks with angle brackets no longer truncate notes
- `v1.18.0` – Theme Selector – 16 predefined color themes (Dracula, Catppuccin, Gruvbox, Nord, Solarized, Tokyo Night, One)
- `v1.17.0` – Custom Branding – rename your instance, set a custom accent color, upload a logo and favicon
- `v1.16.1` – Bug Fix: Copy button no longer adds an extra trailing line to copied code
- `v1.16.0` – Copy Button for Code Blocks – one-click copying from any code block
- `v1.15.0` – Substring Search by Default – opt-in toggle for automatic substring matching (no more typing `*`)
- `v1.14.2` – Bug fixes: Clipboard fallback for HTTP + SSO independent OIDC/OAuth configuration
- `v1.14.1` – Docker secrets support (security enhancement)
- `v1.14.0` – Single Sign-On (SSO) – OIDC/OAuth2 authentication support (Google, GitHub, PocketID, Authelia, Authentik, Keycloak)
- `v1.13.1` – Dependency updates & build tooling modernisation (`uv`, Node.js, Python 3.13)
- `v1.13.0` – Shared Notes – token-based note sharing with read/write permissions, passwords, expiry, admin page, and activity tracking
- `v1.12.1` – Hot Fix: Remove public TOTP QR code from login screen (security patch)
- `v1.12.0` – Hide Frontmatter in View & Preview – clean up notes imported from Obsidian, Markleaf, and other tools
- `v1.11.0` – Showcase Mode (`FLATNOTES_SEARCH_DISABLED`) – public read-only presentation layer for sharing curated notes
- `v1.10.0` – Saved Searches, Title Z–A Sort, NavBar spacing reduction, Tag Pollution Fix
- `v1.9.0` – Customisable Date Formatting – choose locale and style (Short/Medium/Long)
- `v1.8.0` – Progressive Web App (PWA) – offline read-only access, installable as standalone app
- `v1.7.2` – Non-ASCII characters in usernames and passwords (umlauts, accented characters)
- `v1.7.1` – Bug fixes: backup list clarity + more reliable version check (Docker Hub API)
- `v1.7.0` – Redesigned Archive Page, Maintenance Tab, Preferences Backup & Restore, Live Version Check
- `v1.6.3` – Bug fixes: sidebar expand/collapse (deep nesting, individual toggles) + header colors/font now respect user preferences
- `v1.6.2` – Consistent default sorting: all "All Notes" entry points respect your preference
- `v1.6.1` – Bug fix: title truncation in editor header
- `v1.6.0` – Note Views: Normal (999px), Wide (1400px), Full Screen
- `v1.5.1` – Bug fixes: case-insensitive attachments + archive folder scanning
- `v1.5.0` – New: Wikilink Popup Modal – Link notes without typing
- `v1.4.2` – Bug fix: note switching while editing (clean editor close)
- `v1.4.1` – Attachment System Overhaul + Attachments Page redesign (search, filter, sort)
- `v1.4.0` – New: Custom Home Note + Preferences tab redesign
- `v1.3.0` – Multi-Instance Support (run two or more Flatnotes-Enhanced instances on the same server)
- `v1.2.0` – Button Label Toggle & UI Polish
- `v1.1.0` – Duplicate notes + bulk delete
- `v1.0.2` – multi-arch support (ARM64)
- `v1.0.1` – bug fix release (amd64 only)
- `v1.0.0` – first stable release (amd64 only)

## Multi-Instance Setup

Running separate instances for work and personal notes? Flatnotes-Enhanced fully
supports multi-instance deployment on the same server.

- **Unique storage keys** – No session bleed, no cache conflicts
- **Works with TOTP** – Each instance has its own 2FA secret
- **Any reverse proxy** – Nginx, Caddy, Nginx Proxy Manager

📖 **[Full multi-instance guide](MULTI_INSTANCE.md)**


## Custom Home Note

Want to land on your dashboard, weekly planner, or project overview every time you open the app? Set any note as your personal start page.

* **Loads on app start** — no extra click needed
* **Home button always navigates there** — so does `Ctrl+Alt+H`
* **Works with folder paths** — e.g. `Work/Weekly` or `Projects/Dashboard`
* **Opt-in** — users who prefer the default quick-access home page are unaffected

**Setup:** Settings → Preferences → Custom home note → toggle on → enter note title → Save.


## PWA Offline Access

Flatnotes-Enhanced can be installed as a Progressive Web App (PWA) and caches notes for offline access.

**To enable:**
1. Go to **Settings → Preferences**
2. Toggle **"Enable offline caching (PWA)"**
3. Install the app from your browser (Chrome/Edge: address bar install icon)

**What works offline:**
- Reading notes you've opened before
- Browsing folders and tags
- Searching cached content

**What doesn't work offline:**
- Editing or creating notes
- Attachments
- Content you haven't viewed while online

**How it works:**
- The app checks server reachability every 15 seconds
- An amber banner appears when offline
- Cache clears automatically when you disable the feature

> [!NOTE]
> Offline access is read-only. For full functionality, you need a server connection.


## Date Formatting

Flatnotes-Enhanced supports customisable date formatting through **Settings → Preferences**.

- **Locale** – Choose your preferred language/region (Dutch, English GB/US, German, French, Spanish, and more)
- **Style** – Short (24/06/2026), Medium (24 Jun 2026), or Long (24 June 2026)

Dates across the entire app (search results, note lists, archive, trash, etc.) will update to match your preferences.


## Saved Searches

Save your most-used search queries and access them with one click.

**To enable:**

1. Go to **Settings → Searches** to create your saved searches
2. Toggle **"Show saved searches in sidebar"** in Settings → Preferences
3. Your saved searches appear in a collapsible section below your folders in the sidebar

**Each saved search stores:**
- A name (e.g., "Work Notes")
- A search query (e.g., `tags:work`)
- An optional default sort order

**Sidebar features:**
- Click any saved search to run it instantly
- Active saved search is highlighted

**Settings features:**
- Create, edit, delete saved searches
- Run any saved search directly from the Settings page
- Drag and drop to reorder


## Showcase Mode (Public Read-Only)

Transform a Flatnotes-Enhanced instance into a clean, read-only note viewer for public audiences. Perfect for sharing curated notes, documentation, or blog posts.

### How to enable

**Set the following environment variable:**

```env
FLATNOTES_SEARCH_DISABLED=true
```

**Recommended for public instances:**

```env
FLATNOTES_AUTH_TYPE=read_only
FLATNOTES_SEARCH_DISABLED=true
FLATNOTES_QUICK_ACCESS_HIDE=true   # optional: keeps home page minimal
```

### What changes

| Feature | Normal mode | Showcase mode |
|---------|-------------|---------------|
| Search | ✅ Available | ❌ Disabled (returns empty results) |
| Edit/Create/Delete | ✅ Available | ❌ Hidden (UI-level) |
| New Note button | ✅ Available | ❌ Hidden |
| Settings/Trash/Archive | ✅ Available | ❌ Hidden |
| Tags sidebar | ✅ Available | ❌ Hidden |
| Bookmarks | ✅ Available | ❌ Hidden |
| Note viewer | ✅ Full | ✅ Read-only (navigation only) |
| Folder sidebar | ✅ Full | ✅ Navigation only (expand, collapse) |
| Direct note URLs | ✅ Available | ✅ Still work |

### ⚠️ Important Security Note

**Showcase Mode is a UI restriction, not a security control.**

- API endpoints are still accessible to anyone who knows the URL structure
- Notes can be retrieved by guessing their titles
- Attachments are not protected

**Always use with `FLATNOTES_AUTH_TYPE=read_only`** for public instances. For truly sensitive content, use network-level restrictions (reverse proxy authentication, VPN, IP allowlisting).


## Branding

Rebrand your instance without touching code. Set a custom name, accent color, logo, and favicon — all from the UI, applied live across the app including the login page.

### How to set it up

1. Go to **Settings → Branding**
2. Enter a custom **Name** and/or pick an **Accent color**
3. Upload a **Logo** and/or **Favicon** (each has its own upload/replace/remove control)
4. Click **Save Branding** — changes apply instantly, no page reload
5. Click **Reset to defaults** at any point to revert everything back to stock Flatnotes-Enhanced

### Where it shows up

- Login page and home page (logo/name)
- Browser tab (favicon + title)
- Applies before login too — a fresh, logged-out browser session sees your branding immediately

### Name + Logo together

If you set **both** a custom logo and a custom name:
- The name is displayed **beside** the logo, not replacing it
- This is because a logo is usually a mark/icon, not a full wordmark
- If you only set a name (no logo), it replaces the built-in wordmark
- If you only set a logo (no name), it displays alone

### Environment variable overrides

For deployments that prefer configuration-as-code, name and accent color can be locked via environment variables:

```env
FLATNOTES_BRAND_NAME=Acme Notes
FLATNOTES_BRAND_ACCENT=#865e3c
```

When set, the corresponding field in the Branding settings UI is shown as disabled with a note explaining it's controlled by the environment variable. Logo and favicon are always managed through the UI (no env var equivalent, since they're files).

### Technical notes

- Name and accent color are stored in the database (or the env var, if set)
- Logo and favicon are stored on disk under `.flatnotes/brand/`
- Served through public, unauthenticated endpoints (`/api/brand/logo`, `/api/brand/favicon`) — this makes them visible on the login page before any auth token exists
- The favicon is automatically tinted to match your accent color when no custom favicon is uploaded


## Themes

Flatnotes-Enhanced ships with a curated collection of 16 predefined color themes, selectable from the navbar without touching code or settings.

### How to use

1. Open the navbar menu and click **Theme**
2. A picker panel opens showing all themes grouped by family, with a live color swatch and name for each
3. Click any theme to apply it instantly across the whole app
4. Light / Dark / System remain available at the top as the **Default** group — nothing about them changes
5. Your selection is remembered the next time you open the app

### Available themes

| Family | Themes |
|---|---|
| Default | Light, Dark, System |
| Dracula | Dracula, Dracula Alucard |
| Catppuccin | Latte, Frappé, Macchiato, Mocha |
| Gruvbox | Light, Dark |
| Nord | Nord |
| Solarized | Light, Dark |
| Tokyo Night | Tokyo Night, Storm, Light |
| One | One Dark, One Light |

### How it behaves

- **Applies instantly** — no page reload needed
- **Persists across sessions** — stored locally in your browser
- **Works with Branding** — if you've set a custom accent color, it continues to override every theme's brand color, including all 16 new ones
- **Migration is automatic** — existing users' old Light/Dark preference is converted to the new system on first load
- **System theme still works** — selecting a named theme simply ignores the OS preference until you switch back to System


## Frontmatter Support

Flatnotes-Enhanced can now hide YAML and TOML frontmatter blocks (`---...---` or `+++...+++`) from view and preview.

**Why this is useful:**

- Notes imported from **Obsidian**, **Markleaf**, or other apps often have metadata blocks at the top
- These blocks clutter the reading experience
- This feature lets you hide them without modifying the file on disk

**How to enable:**

1. Go to **Settings → Preferences**
2. Scroll to the **"Frontmatter"** section
3. Enable **"Hide frontmatter in view & preview"**
4. Click **Save preferences**

**What happens:**

| Scenario | Result |
|----------|--------|
| Toggle ON, note with frontmatter | Frontmatter block removed from view and preview |
| Toggle OFF (default) | Frontmatter renders as-is – no change |
| Toggle ON, note without frontmatter | Note renders normally – no change |
| Toggle ON, note with tags above frontmatter | Tags are preserved, frontmatter hidden |

**What is never affected:**

- The file on disk – frontmatter is always preserved
- The editor – raw markdown is always visible and editable
- Horizontal rules (`---`) elsewhere in the note – only the top-of-file block is affected
- Any other features (tag pills, callouts, task icons, etc.)

**Supports both YAML (`---`) and TOML (`+++`) fence formats.**


## Shared Notes

Share any note via a secure, token-based link. Recipients do not need a Flatnotes-Enhanced account.

### How to share

1. Open any note and click the **Share** button in the toolbar
2. Choose **Read only** or **Can edit** permission
3. Set an optional expiry (7 / 30 / 90 days, or never)
4. Optionally add a **password** for extra protection
5. Copy the generated link and send it

### What recipients see

| Permission | What they can do |
|------------|------------------|
| **Read only** | View the note content (no edits) |
| **Can edit** | View and edit the note content |

### Manage your shares

- **Share modal** – See all active links for a note with view counts and last-accessed times
- **Shared Links admin page** (`/shares`) – View and manage every active share link across all notes
- **Revoke** – Remove access immediately at any time
- **Bulk revoke** – Revoke all links for a note in one click

### Security features

- **Password protection** – Optional bcrypt-hashed password per link
- **Token storage** – Only SHA-256 hashes are stored; raw tokens are never persisted
- **Expiry dates** – Enforced server-side; expired links are automatically rejected
- **No caching** – Share routes are excluded from the service worker cache

### Visual indicators

| Indicator | What it means |
|-----------|---------------|
| Orange **Shared** button | Note has active share links |
| `Shared: {date}` in note footer | When the first share link was created |

### ⚠️ Security notes

- Share links bypass normal login – anyone with the URL can access the note
- Read-only links can be forwarded – use a password to restrict access
- Write links allow editing – only share with trusted people
- Tokens are shown once at creation – store or send them immediately


## 🔐 SSO Configuration (OIDC / OAuth2)

Flatnotes-Enhanced supports Single Sign-On (SSO) via OIDC and OAuth2 providers.

### Quick Start

**For OIDC (Google, PocketID, Authelia, Authentik, Keycloak, etc.):**

```env
FLATNOTES_AUTH_TYPE=oidc
AUTH_PROVIDER=oidc
OIDC_DISCOVERY_URL=https://your-provider/.well-known/openid-configuration
OIDC_CLIENT_ID=your-client-id
OIDC_CLIENT_SECRET=your-client-secret
OIDC_REDIRECT_URI=http://localhost:8080/api/auth/oidc/callback
```

**For GitHub OAuth:**

```env
FLATNOTES_AUTH_TYPE=oidc
AUTH_PROVIDER=github
OAUTH_CLIENT_ID=your-github-client-id
OAUTH_CLIENT_SECRET=your-github-secret
OAUTH_REDIRECT_URI=http://localhost:8080/api/auth/oauth/callback
```

### Login Page Behaviour

When `FLATNOTES_AUTH_TYPE=oidc` is set, the login page:

- Hides the username/password form
- Shows a **"Continue with OIDC"** or **"Continue with GitHub"** button
- Redirects to your identity provider for authentication

All other auth types (`password`, `totp`, `none`, `read_only`) remain unchanged.

---

## 🐛 Known Issues & Roadmap

### Known Limitations

- **Numbered tags** – Tags must start with a letter (e.g., `#project123` instead of `#123`). If you need numbered tags, please open a discussion and I'll consider adding a preference option.

### Current Status

- ✅ All other features – stable

### Future Features

- Wikilink Popup Modal - done!
- Auto-delete trash after N days - done!
- Automatic database backup - done!
- Modal table editor – done!
- Spreadsheet in notes – done!
- Multi-user support

### Roadmap: Desktop

- Code signing for Windows (SmartScreen warning until then)
- macOS notarization (needs a paid Apple Developer account)
- Auto-updater
- Optional SMB/SFTP support (currently rely on OS-level mounts)
- macOS Intel builds depend on GitHub's Intel runners, which retire in fall 2027

---

## 📄 License

This project is a fork of [Flatnotes](https://github.com/Dullage/flatnotes) and retains its original license.

---

## 🙏 Acknowledgments

- Original [Flatnotes](https://github.com/Dullage/flatnotes) by [Dullage](https://github.com/Dullage)
- [Toast UI Editor](https://ui.toast.com/tui-editor) by NHN Cloud
- All contributors and testers

---

**Built with ❤️ for better note-taking.**

⭐ **Enjoying Flatnotes-Enhanced?** Consider giving it a star on GitHub to help others discover it.
#!/usr/bin/env bash
# Builds the Linux desktop app: frontend, server bundle, then the Tauri shell.
#
#   desktop/scripts/build-linux.sh [tauri bundle formats, default: deb,appimage]
#
# Needs: Node 22, uv, Rust, and Tauri's Linux libraries
# (https://v2.tauri.app/start/prerequisites/#linux).
set -euo pipefail
cd "$(dirname "$0")/../.."

npm ci
npm run build
uv sync --locked --group desktop
uv run python desktop/scripts/build-sidecar.py
uv run python desktop/scripts/verify-bundle.py

cd desktop
npm ci
npx tauri build --bundles "${1:-deb,appimage}"

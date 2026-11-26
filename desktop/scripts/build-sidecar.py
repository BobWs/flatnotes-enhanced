"""Build the desktop app's server bundle.

Run from anywhere, after `npm run build` and `uv sync --group desktop`:

    python desktop/scripts/build-sidecar.py

The bundle is written to desktop/src-tauri/resources/flatnotes-server/. It is
specific to the operating system and CPU it is built on.
"""

import shutil
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
RESOURCES = ROOT / "desktop" / "src-tauri" / "resources"


def main():
    if not (ROOT / "client" / "dist" / "index.html").is_file():
        sys.exit("The frontend is not built. Run: npm run build")
    shutil.rmtree(RESOURCES / "flatnotes-server", ignore_errors=True)
    subprocess.run(
        [
            sys.executable,
            "-m",
            "PyInstaller",
            "--noconfirm",
            "--clean",
            "--distpath",
            str(RESOURCES),
            "--workpath",
            str(ROOT / "desktop" / "build" / "pyinstaller"),
            str(ROOT / "packaging" / "pyinstaller" / "flatnotes-server.spec"),
        ],
        cwd=ROOT,
        check=True,
    )


if __name__ == "__main__":
    main()

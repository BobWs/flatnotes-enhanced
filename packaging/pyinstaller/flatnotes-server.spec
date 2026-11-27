# PyInstaller spec for the desktop app's local server.
#
# The result is a folder (onedir), not a single file: a single file unpacks
# itself to a temporary folder on every start, which is slow and leaves
# folders behind when the process is killed.
#
# Build with: python desktop/scripts/build-sidecar.py
from pathlib import Path

from PyInstaller.utils.hooks import collect_submodules

root = Path(SPECPATH).resolve().parents[1]

a = Analysis(
    [str(root / "server" / "desktop_entry.py")],
    pathex=[str(root / "server")],
    datas=[
        (str(root / "client" / "dist"), "client/dist"),
        (str(root / "package.json"), "."),
    ],
    # uvicorn picks its protocol and lifespan classes by name, and passlib
    # loads its hash handlers by name, at run time.
    hiddenimports=collect_submodules("uvicorn") + ["passlib.handlers.bcrypt"],
    excludes=["tkinter"],
)
pyz = PYZ(a.pure)
exe = EXE(
    pyz,
    a.scripts,
    [],
    exclude_binaries=True,
    name="flatnotes-server",
    console=True,  # The app shell talks to the server through stdin/stdout.
    upx=False,
)
coll = COLLECT(
    exe,
    a.binaries,
    a.datas,
    upx=False,
    name="flatnotes-server",
)

"""Check that a built server bundle works, using only the standard library so
it runs the same on Linux, macOS and Windows.

    python desktop/scripts/verify-bundle.py [path/to/flatnotes-server[.exe]]

It starts the bundle on temporary folders, opens a session the way the app
shell does, serves the bundled frontend, saves and reads a note, and checks
that closing stdin stops the server. Exit code 0 means everything passed.
"""

import http.cookiejar
import json
import subprocess
import sys
import tempfile
import threading
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
BUNDLE = ROOT / "desktop" / "src-tauri" / "resources" / "flatnotes-server"
EXECUTABLE = (
    "flatnotes-server.exe" if sys.platform == "win32" else "flatnotes-server"
)
STARTUP_SECONDS = 90
EXIT_SECONDS = 20

failures = []


def check(name, ok, detail=""):
    print(
        ("PASS  " if ok else "FAIL  ")
        + name
        + (f"  ({detail})" if detail else "")
    )
    if not ok:
        failures.append(name)


def main():
    executable = (
        Path(sys.argv[1]) if len(sys.argv) > 1 else BUNDLE / EXECUTABLE
    )
    if not executable.is_file():
        sys.exit(f"Bundle not found: {executable}")

    with tempfile.TemporaryDirectory() as tmp:
        notes = Path(tmp) / "notes"
        notes.mkdir()
        proc = subprocess.Popen(
            [
                str(executable),
                "--notes-dir",
                str(notes),
                "--data-dir",
                str(Path(tmp) / "data"),
                "--exit-on-stdin-close",
            ],
            stdin=subprocess.PIPE,
            stdout=subprocess.PIPE,
            stderr=subprocess.PIPE,
            text=True,
        )
        stderr_lines = []
        threading.Thread(
            target=lambda: stderr_lines.extend(proc.stderr), daemon=True
        ).start()
        try:
            run_checks(proc, notes, stderr_lines)
        finally:
            if proc.poll() is None:
                proc.kill()

    print()
    print(
        "All checks passed."
        if not failures
        else f"{len(failures)} check(s) failed."
    )
    sys.exit(1 if failures else 0)


def run_checks(proc, notes, stderr_lines):
    ready_line = []
    reader = threading.Thread(
        target=lambda: ready_line.append(proc.stdout.readline()), daemon=True
    )
    reader.start()
    reader.join(STARTUP_SECONDS)
    if not ready_line or not ready_line[0].strip():
        check(
            "server prints its ready message",
            False,
            "".join(stderr_lines)[-600:],
        )
        return
    ready = json.loads(ready_line[0])
    check("server prints its ready message", ready.get("status") == "ready")

    base = f"http://127.0.0.1:{ready['port']}"
    jar = http.cookiejar.CookieJar()
    opener = urllib.request.build_opener(
        urllib.request.HTTPCookieProcessor(jar)
    )

    def call(path, body=None, method=None):
        data = json.dumps(body).encode() if body is not None else None
        request = urllib.request.Request(
            base + path,
            data=data,
            method=method,
            headers={"Content-Type": "application/json"} if data else {},
        )
        with opener.open(request, timeout=30) as response:
            return response.status, response.read()

    try:
        call("/api/tags")
        check("requests without a session are refused", False)
    except urllib.error.HTTPError as error:
        check("requests without a session are refused", error.code == 401)

    status, page = call("/api/desktop/session?nonce=" + ready["nonce"])
    check(
        "session starts and the bundled frontend is served",
        status == 200 and b"<base href" in page,
    )
    check(
        "session cookie is set", any(c.name == "desktop_session" for c in jar)
    )

    config = json.loads(call("/api/config")[1])
    check("config reports desktop mode", config.get("desktop") is True)

    created = json.loads(
        call("/api/notes", {"title": "bundle check", "content": "hello"})[1]
    )
    check(
        "a note can be saved",
        (notes / "bundle check.md").read_text(encoding="utf-8") == "hello",
    )
    fetched = json.loads(call("/api/notes/bundle%20check")[1])
    check("the note can be read back", fetched["content"] == "hello")
    try:
        call(
            "/api/notes/bundle%20check",
            {
                "newContent": "x",
                "expectedLastModified": created["lastModified"] - 10,
            },
            "PATCH",
        )
        check("a stale save is refused", False)
    except urllib.error.HTTPError as error:
        check("a stale save is refused", error.code == 412)

    version = json.loads(call("/api/maintenance/status")[1]).get("version")
    check(
        "the app version is known",
        version not in (None, "unknown"),
        str(version),
    )

    proc.stdin.close()
    try:
        code = proc.wait(timeout=EXIT_SECONDS)
        check(
            "closing stdin stops the server cleanly",
            code == 0,
            f"exit code {code}",
        )
    except subprocess.TimeoutExpired:
        check("closing stdin stops the server cleanly", False, "still running")


if __name__ == "__main__":
    main()

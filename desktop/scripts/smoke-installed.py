"""Smoke test of an installed desktop app.

    python desktop/scripts/smoke-installed.py PATH/TO/INSTALLED/EXECUTABLE

Starts the app with a notes folder it has been told about, checks that the
server is running and requires a session, then kills the app without letting
it clean up and checks that the server goes away with it.

It writes the app's settings file, so it refuses to run if one exists. It is
meant for a fresh machine such as a CI runner, not for your own computer.
"""

import json
import os
import socket
import subprocess
import sys
import tempfile
import time
import urllib.error
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
START_TIMEOUT = 60
STOP_TIMEOUT = 20


def app_dirs(identifier):
    """Where the app keeps its settings and its data and logs."""
    home = Path.home()
    if sys.platform == "win32":
        base = Path(os.environ["APPDATA"]) / identifier
        return base, base
    if sys.platform == "darwin":
        base = home / "Library" / "Application Support" / identifier
        return base, base
    config = Path(os.environ.get("XDG_CONFIG_HOME") or home / ".config")
    data = Path(os.environ.get("XDG_DATA_HOME") or home / ".local" / "share")
    return config / identifier, data / identifier


def port_is_open(port):
    with socket.socket() as sock:
        sock.settimeout(1)
        return sock.connect_ex(("127.0.0.1", port)) == 0


def wait_for(condition, timeout):
    deadline = time.monotonic() + timeout
    while time.monotonic() < deadline:
        value = condition()
        if value:
            return value
        time.sleep(0.25)
    return None


def saved_port(config_file):
    try:
        return json.loads(config_file.read_text(encoding="utf-8")).get("port")
    except (OSError, ValueError):
        return None


def status_without_session(port):
    try:
        urllib.request.urlopen(f"http://127.0.0.1:{port}/api/tags")
    except urllib.error.HTTPError as error:
        return error.code
    return 200


def run(executable, config_dir, data_dir, notes, output):
    config_file = config_dir / "config.json"
    config_dir.mkdir(parents=True, exist_ok=True)
    config_file.write_text(
        json.dumps({"notes_dir": str(notes)}), encoding="utf-8"
    )
    env = dict(os.environ)
    if sys.platform.startswith("linux"):
        env["WEBKIT_DISABLE_DMABUF_RENDERER"] = "1"
    app = subprocess.Popen(
        [executable], stdout=output, stderr=subprocess.STDOUT, env=env
    )
    try:
        port = wait_for(lambda: saved_port(config_file), START_TIMEOUT)
        assert port, f"The app did not start a server within {START_TIMEOUT}s"
        assert wait_for(lambda: port_is_open(port), 10), "Port is not open"
        print(f"PASS  server is listening on port {port}")

        status = status_without_session(port)
        assert status == 401, f"Without a session got {status}, not 401"
        print("PASS  requests without a session are refused")

        assert (data_dir / "logs" / "server.log").is_file(), "No server.log"
        print("PASS  the server writes its log to the app data folder")

        databases = list((data_dir / "folders").glob("*/flatnotes.db"))
        assert databases, "No settings database in the app data folder"
        assert not (notes / ".flatnotes").exists(), "State in notes folder"
        print("PASS  settings and index stay out of the notes folder")

        app.kill()  # No chance to shut the server down properly.
        app.wait()
        assert wait_for(
            lambda: not port_is_open(port), STOP_TIMEOUT
        ), "The server is still running after the app was killed"
        print("PASS  the server stops when the app is killed")
    finally:
        if app.poll() is None:
            app.kill()
            app.wait()
        config_file.unlink(missing_ok=True)


def main():
    if len(sys.argv) != 2:
        sys.exit(__doc__)
    executable = sys.argv[1]
    identifier = json.loads(
        (ROOT / "desktop" / "src-tauri" / "tauri.conf.json").read_text(
            encoding="utf-8"
        )
    )["identifier"]
    config_dir, data_dir = app_dirs(identifier)
    if (config_dir / "config.json").exists():
        sys.exit(f"Refusing to overwrite {config_dir / 'config.json'}")
    notes = Path(tempfile.mkdtemp(prefix="flatnotes-smoke-"))
    (notes / "smoke.md").write_text("hello", encoding="utf-8")
    with tempfile.TemporaryFile("w+", encoding="utf-8") as output:
        try:
            run(executable, config_dir, data_dir, notes, output)
        except AssertionError as error:
            output.seek(0)
            print(f"FAIL  {error}\n\n--- app output\n{output.read()}")
            for folder in (config_dir, data_dir):
                print(f"--- {folder}")
                for path in (
                    sorted(folder.rglob("*")) if folder.is_dir() else []
                ):
                    print(f"  {path.relative_to(folder)}")
            sys.exit(1)


if __name__ == "__main__":
    main()

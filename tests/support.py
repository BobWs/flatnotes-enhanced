"""Helpers that run the real server as a subprocess, the way it runs in
production, so tests exercise startup, configuration and authentication
end to end."""

import json
import os
import queue
import socket
import subprocess
import sys
import threading
import time
from pathlib import Path

import httpx

SERVER_DIR = Path(__file__).resolve().parent.parent / "server"
STARTUP_TIMEOUT_SECONDS = 60


def free_port():
    with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as sock:
        sock.bind(("127.0.0.1", 0))
        return sock.getsockname()[1]


def make_app_root(path, with_frontend=True):
    """A folder laid out like the installed app: client/dist/index.html."""
    if with_frontend:
        dist = path / "client" / "dist"
        dist.mkdir(parents=True)
        (dist / "index.html").write_text(
            '<!doctype html><html><head><base href="/" /></head>'
            "<body>stub</body></html>",
            encoding="utf-8",
        )
    else:
        path.mkdir(parents=True)
    return path


def clean_environment(**extra):
    env = {
        key: value
        for key, value in os.environ.items()
        if not key.startswith(("FLATNOTES_", "DATABASE_"))
    }
    env.update(PYTHONWARNINGS="ignore", PYTHONUNBUFFERED="1", **extra)
    return env


class DesktopServer:
    """The desktop launcher, started with the same arguments the app shell
    uses."""

    def __init__(self, notes_dir, data_dir, app_root, port=0):
        self.notes_dir = Path(notes_dir)
        self.data_dir = Path(data_dir)
        self.app_root = Path(app_root)
        self.preferred_port = port
        self.proc = None
        self.ready = None
        self.stdout_lines = []
        self._lines = queue.Queue()

    def start(self):
        self.data_dir.mkdir(parents=True, exist_ok=True)
        self._stderr_path = self.data_dir / "stderr.txt"
        # Set FLATNOTES_DESKTOP_BINARY to run the packaged server instead of
        # the Python source, so the same tests can check a built bundle.
        packaged = os.environ.get("FLATNOTES_DESKTOP_BINARY")
        launcher = (
            [packaged]
            if packaged
            else [sys.executable, str(SERVER_DIR / "desktop_entry.py")]
        )
        self.proc = subprocess.Popen(
            [
                *launcher,
                "--notes-dir",
                str(self.notes_dir),
                "--data-dir",
                str(self.data_dir),
                "--app-root",
                str(self.app_root),
                "--port",
                str(self.preferred_port),
                "--exit-on-stdin-close",
            ],
            stdin=subprocess.PIPE,
            stdout=subprocess.PIPE,
            stderr=open(self._stderr_path, "wb"),
            text=True,
            env=clean_environment(),
        )
        threading.Thread(target=self._read_stdout, daemon=True).start()
        try:
            line = self._lines.get(timeout=STARTUP_TIMEOUT_SECONDS)
        except queue.Empty:
            self.stop()
            raise AssertionError(f"server did not start:\n{self.stderr}")
        assert line, f"server exited before it was ready:\n{self.stderr}"
        self.ready = json.loads(line)
        return self

    def _read_stdout(self):
        for line in self.proc.stdout:
            self.stdout_lines.append(line)
            self._lines.put(line)
        self._lines.put("")

    @property
    def stderr(self):
        return self._stderr_path.read_text(encoding="utf-8", errors="replace")

    @property
    def port(self):
        return self.ready["port"]

    @property
    def nonce(self):
        return self.ready["nonce"]

    @property
    def base_url(self):
        return f"http://127.0.0.1:{self.port}"

    def client(self):
        return httpx.Client(base_url=self.base_url, follow_redirects=False)

    def signed_in_client(self):
        client = self.client()
        response = client.get(
            "/api/desktop/session", params={"nonce": self.nonce}
        )
        assert response.status_code == 303, response.text
        return client

    def stop(self):
        if self.proc is None or self.proc.poll() is not None:
            return
        self.proc.stdin.close()
        try:
            self.proc.wait(timeout=15)
        except subprocess.TimeoutExpired:
            self.proc.kill()
            self.proc.wait()


class DockerStyleServer:
    """The server started the way the Docker image starts it."""

    def __init__(self, notes_dir, app_root, **env):
        self.notes_dir = Path(notes_dir)
        self.app_root = Path(app_root)
        self.env = env
        self.port = free_port()
        self.proc = None

    def start(self):
        self.proc = subprocess.Popen(
            [
                sys.executable,
                "-m",
                "uvicorn",
                "main:app",
                "--app-dir",
                str(SERVER_DIR),
                "--host",
                "127.0.0.1",
                "--port",
                str(self.port),
            ],
            cwd=self.app_root,
            stdout=subprocess.DEVNULL,
            stderr=subprocess.DEVNULL,
            env=clean_environment(
                FLATNOTES_PATH=str(self.notes_dir), **self.env
            ),
        )
        deadline = time.monotonic() + STARTUP_TIMEOUT_SECONDS
        while time.monotonic() < deadline:
            assert self.proc.poll() is None, "server exited during startup"
            try:
                if httpx.get(f"{self.base_url}/health").status_code == 200:
                    return self
            except httpx.TransportError:
                time.sleep(0.1)
        raise AssertionError("server did not become healthy")

    @property
    def base_url(self):
        return f"http://127.0.0.1:{self.port}"

    def stop(self):
        if self.proc is not None and self.proc.poll() is None:
            self.proc.terminate()
            try:
                self.proc.wait(timeout=15)
            except subprocess.TimeoutExpired:
                self.proc.kill()
                self.proc.wait()

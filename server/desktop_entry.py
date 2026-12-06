"""Entry point of the desktop app's local server.

The desktop shell starts this process with a notes folder and a folder for
its own data. Once the server accepts connections it prints a single JSON
line on stdout:

    {"status": "ready", "port": 43127, "pid": 12345, "nonce": "..."}

The shell opens http://127.0.0.1:<port>/api/desktop/session?nonce=<nonce>
once to start its session (see auth/desktop). Everything else goes to
stderr and to <data-dir>/logs/server.log.

With --exit-on-stdin-close the server stops when the shell closes its end of
the pipe, which also happens if the shell crashes, so the server is never
left running without its app.

    python server/desktop_entry.py --notes-dir DIR --data-dir DIR
        [--port N] [--app-root DIR] [--exit-on-stdin-close]
"""

import argparse
import contextlib
import hashlib
import json
import logging.handlers
import os
import socket
import sqlite3
import sys
import threading
import time
from urllib.request import pathname2url

HOST = "127.0.0.1"
LOG_FILE_BYTES = 1_000_000
LOG_FILE_BACKUPS = 3


def parse_args(argv):
    parser = argparse.ArgumentParser(description=__doc__.split("\n\n")[0])
    parser.add_argument(
        "--notes-dir", required=True, help="Folder that holds the notes."
    )
    parser.add_argument(
        "--data-dir",
        required=True,
        help="Folder for settings, search indexes and logs.",
    )
    parser.add_argument(
        "--port",
        type=int,
        default=0,
        help="Preferred port. A free port is used if it is unavailable.",
    )
    parser.add_argument(
        "--app-root",
        default=None,
        help="Folder that contains client/dist and package.json.",
    )
    parser.add_argument(
        "--exit-on-stdin-close",
        action="store_true",
        help="Stop when the parent process closes stdin.",
    )
    return parser.parse_args(argv)


def default_app_root():
    if getattr(sys, "frozen", False):
        return sys._MEIPASS
    return os.path.dirname(os.path.dirname(os.path.abspath(__file__)))


def state_dir_for(data_dir, notes_dir):
    """The folder holding the settings database and search index for one
    notes folder, so folders never share or overwrite each other's state."""
    key = os.path.normcase(os.path.realpath(notes_dir))
    digest = hashlib.sha256(key.encode("utf-8")).hexdigest()[:16]
    return os.path.join(data_dir, "folders", digest)


def bind_loopback(preferred_port):
    """Bind a loopback socket, preferring the given port so the browser
    origin (and the storage tied to it) stays the same between launches."""
    candidates = [preferred_port, 0] if preferred_port else [0]
    last_error = None
    for port in candidates:
        sock = socket.socket(socket.AF_INET, socket.SOCK_STREAM)
        if os.name != "nt":
            sock.setsockopt(socket.SOL_SOCKET, socket.SO_REUSEADDR, 1)
        try:
            sock.bind((HOST, port))
        except OSError as exc:
            sock.close()
            last_error = exc
            continue
        return sock
    raise last_error


def seed_settings_database(notes_dir, state_dir, logger):
    """On the first open of a folder that the Docker edition has used, start
    from its settings instead of from the defaults.

    The copy uses SQLite's backup API, which is safe while another instance
    is writing to the database.
    """
    target = os.path.join(state_dir, "flatnotes.db")
    source = os.path.join(notes_dir, ".flatnotes", "flatnotes.db")
    if os.path.exists(target) or not os.path.isfile(source):
        return
    os.makedirs(state_dir, exist_ok=True)
    try:
        with (
            contextlib.closing(
                sqlite3.connect(
                    f"file:{pathname2url(source)}?mode=ro", uri=True
                )
            ) as src,
            contextlib.closing(sqlite3.connect(target)) as dst,
        ):
            src.backup(dst)
        logger.info("Imported settings from the notes folder.")
    except sqlite3.Error as exc:
        logger.warning(f"Could not import settings from '{source}': {exc}")
        if os.path.exists(target):
            os.remove(target)


def announce_when_ready(server, port, nonce, stream):
    while not server.started:
        if server.should_exit:
            return
        time.sleep(0.05)
    print(
        json.dumps(
            {
                "status": "ready",
                "port": port,
                "pid": os.getpid(),
                "nonce": nonce,
            }
        ),
        file=stream,
        flush=True,
    )


def stop_when_stdin_closes(server):
    sys.stdin.buffer.read()  # Returns at end of file: the parent is gone.
    server.should_exit = True


def main(argv=None):
    args = parse_args(argv)
    # stdout carries the ready message and nothing else, so whatever the
    # server or its libraries print goes to stderr instead.
    ready_stream, sys.stdout = sys.stdout, sys.stderr
    notes_dir = os.path.abspath(args.notes_dir)
    data_dir = os.path.abspath(args.data_dir)
    app_root = os.path.abspath(args.app_root or default_app_root())
    if not os.path.isdir(notes_dir):
        sys.exit(f"Notes folder not found: {notes_dir}")
    index_html = os.path.join(app_root, "client", "dist", "index.html")
    if not os.path.isfile(index_html):
        sys.exit(f"Frontend build not found: {index_html}")

    sock = bind_loopback(args.port)
    port = sock.getsockname()[1]
    state_dir = state_dir_for(data_dir, notes_dir)

    # The server reads its configuration from the environment when it is
    # imported, and finds the frontend relative to the working directory.
    for unsupported in ("DATABASE_PATH", "FLATNOTES_PATH_PREFIX"):
        os.environ.pop(unsupported, None)
    os.environ.update(
        FLATNOTES_DESKTOP="true",
        FLATNOTES_PATH=notes_dir,
        FLATNOTES_STATE_PATH=state_dir,
        FLATNOTES_PORT=str(port),
    )
    os.chdir(app_root)

    import logger as app_logging

    os.makedirs(os.path.join(data_dir, "logs"), exist_ok=True)
    file_handler = logging.handlers.RotatingFileHandler(
        os.path.join(data_dir, "logs", "server.log"),
        maxBytes=LOG_FILE_BYTES,
        backupCount=LOG_FILE_BACKUPS,
        encoding="utf-8",
    )
    file_handler.setFormatter(app_logging.formatter)
    app_logging.logger.addHandler(file_handler)

    seed_settings_database(notes_dir, state_dir, app_logging.logger)

    import uvicorn

    import main as server_app

    server = uvicorn.Server(
        # Plain asyncio and h11 are plenty for one local user and keep the
        # packaged server free of optional native extensions. Access logs are
        # off because request paths contain note titles.
        uvicorn.Config(
            server_app.app,
            log_config=None,
            access_log=False,
            loop="asyncio",
            http="h11",
            ws="none",
        )
    )
    threading.Thread(
        target=announce_when_ready,
        args=(server, port, server_app.auth.launch_nonce, ready_stream),
        daemon=True,
    ).start()
    if args.exit_on_stdin_close:
        threading.Thread(
            target=stop_when_stdin_closes, args=(server,), daemon=True
        ).start()
    server.run(sockets=[sock])


if __name__ == "__main__":
    main()

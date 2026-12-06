"""The desktop launcher and its local server, run as a real subprocess."""

import hashlib
import os
import sqlite3
import subprocess
import sys

import pytest
from support import (
    SERVER_DIR,
    DesktopServer,
    clean_environment,
    free_port,
    make_app_root,
)

import desktop_entry


@pytest.fixture
def make_server(tmp_path, app_root):
    started = []

    def make(notes_dir=None, port=0):
        notes = notes_dir or tmp_path / "notes"
        notes.mkdir(exist_ok=True)
        server = DesktopServer(notes, tmp_path / "data", app_root, port=port)
        started.append(server)
        return server.start()

    yield make
    for server in started:
        server.stop()


@pytest.fixture
def server(make_server):
    return make_server()


@pytest.fixture
def api(server):
    client = server.signed_in_client()
    yield client
    client.close()


def _snapshot(folder):
    return {
        str(p.relative_to(folder)): hashlib.sha256(p.read_bytes()).hexdigest()
        for p in sorted(folder.rglob("*"))
        if p.is_file()
    }


# --- startup protocol ------------------------------------------------------


def test_ready_message_describes_the_running_server(server):
    assert set(server.ready) == {"status", "port", "pid", "nonce"}
    assert server.ready["status"] == "ready"
    # A virtualenv's python.exe on Windows is a launcher that starts the real
    # interpreter, so only there can a source run report another process id.
    # The packaged server is a single process everywhere.
    if os.environ.get("FLATNOTES_DESKTOP_BINARY") or sys.platform != "win32":
        assert server.ready["pid"] == server.proc.pid
    assert isinstance(server.ready["pid"], int)
    assert server.nonce


def test_stdout_carries_only_the_ready_message(server):
    server.stop()
    assert len(server.stdout_lines) == 1
    assert server.stdout_lines[0].strip() != ""


def test_server_listens_on_loopback_only(server):
    with server.client() as client:
        assert client.get("/health").status_code == 200


def test_preferred_port_is_used_when_free(make_server):
    port = free_port()
    assert make_server(port=port).port == port


def test_a_free_port_is_used_when_the_preferred_one_is_taken(
    make_server, tmp_path
):
    first = make_server()
    second = DesktopServer(
        tmp_path / "other-notes",
        tmp_path / "other-data",
        first.app_root,
        port=first.port,
    )
    (tmp_path / "other-notes").mkdir()
    try:
        second.start()
        assert second.port != first.port
    finally:
        second.stop()


def test_server_stops_when_the_parent_closes_stdin(server):
    server.proc.stdin.close()
    assert server.proc.wait(timeout=15) == 0


@pytest.mark.parametrize(
    "notes_missing, expected",
    [(True, "Notes folder not found"), (False, "Frontend build not found")],
)
def test_startup_errors_are_reported_on_stderr(
    tmp_path, notes_missing, expected
):
    notes = tmp_path / "notes"
    if not notes_missing:
        notes.mkdir()
    result = subprocess.run(
        [
            sys.executable,
            str(SERVER_DIR / "desktop_entry.py"),
            "--notes-dir",
            str(notes),
            "--data-dir",
            str(tmp_path / "data"),
            "--app-root",
            str(make_app_root(tmp_path / "root", False)),
        ],
        capture_output=True,
        text=True,
        env=clean_environment(),
        timeout=60,
    )
    assert result.returncode != 0
    assert expected in result.stderr


# --- authentication --------------------------------------------------------


def test_api_requires_a_session(server):
    with server.client() as client:
        for path in ["/api/search?term=*", "/api/tags", "/api/folders"]:
            assert client.get(path).status_code == 401, path


def test_config_is_public_and_reports_desktop_mode(server):
    with server.client() as client:
        body = client.get("/api/config").json()
    assert body["desktop"] is True
    assert body["authType"] == "desktop"


def test_wrong_nonce_is_rejected(server):
    with server.client() as client:
        response = client.get("/api/desktop/session", params={"nonce": "nope"})
        assert response.status_code == 403
        assert client.get("/api/tags").status_code == 401


def test_nonce_starts_a_session_once(server):
    with server.client() as client:
        response = client.get(
            "/api/desktop/session", params={"nonce": server.nonce}
        )
        assert response.status_code == 303
        assert response.headers["location"] == "/"
        cookie = response.headers["set-cookie"].lower()
        assert "httponly" in cookie and "samesite=strict" in cookie
        assert client.get("/api/tags").status_code == 200
    with server.client() as other:
        replay = other.get(
            "/api/desktop/session", params={"nonce": server.nonce}
        )
        assert replay.status_code == 403
        assert other.get("/api/tags").status_code == 401


def test_requests_for_another_host_are_rejected(server, api):
    response = api.get("/api/tags", headers={"Host": "evil.example"})
    assert response.status_code == 400


def test_requests_from_another_origin_are_rejected(server, api):
    evil = api.get("/api/tags", headers={"Origin": "http://evil.example"})
    assert evil.status_code == 403
    own = api.get("/api/tags", headers={"Origin": server.base_url})
    assert own.status_code == 200


# --- features that do not belong in the desktop app --------------------------


@pytest.mark.parametrize(
    "path",
    [
        "/api/shares",
        "/api/share/note",
        "/api/shared/token",
        "/docs",
        "/openapi.json",
    ],
)
def test_server_features_are_not_available(api, path):
    assert api.get(path).status_code == 404


def test_update_check_never_runs(api):
    status = api.get("/api/maintenance/status").json()
    assert status["latest_version"] is None
    assert status["update_check_error"] is None


# --- notes -------------------------------------------------------------------


def test_note_lifecycle_through_the_api(server, api):
    created = api.post(
        "/api/notes", json={"title": "work/plan", "content": "first #alpha"}
    )
    assert created.status_code == 200
    saved_at = created.json()["lastModified"]

    stale = api.patch(
        "/api/notes/work/plan",
        json={"newContent": "mine", "expectedLastModified": saved_at - 10},
    )
    assert stale.status_code == 412

    ok = api.patch(
        "/api/notes/work/plan",
        json={"newContent": "second", "expectedLastModified": saved_at},
    )
    assert ok.status_code == 200
    assert api.get("/api/notes/work/plan").json()["content"] == "second"
    assert [r["title"] for r in api.get("/api/search?term=second").json()] == [
        "work/plan"
    ]
    assert api.delete("/api/notes/work/plan").status_code == 200

    notes = server.notes_dir
    assert not list(notes.rglob("*.tmp"))


@pytest.mark.skipif(sys.platform == "win32", reason="Windows cannot name a file this way")
def test_notes_the_app_leaves_out_are_listed(make_server, tmp_path):
    notes = tmp_path / "notes"
    notes.mkdir()
    (notes / "fine.md").write_text("# fine", encoding="utf-8")
    (notes / "Who? Me.md").write_text("# hidden", encoding="utf-8")
    server = make_server(notes)
    client = server.signed_in_client()
    try:
        listed = client.get("/api/unusable-notes")
        assert listed.status_code == 200
        assert [n["title"] for n in listed.json()] == ["Who? Me"]
        assert [r["title"] for r in client.get("/api/search?term=*").json()] == [
            "fine"
        ]
    finally:
        client.close()
    with server.client() as anonymous:
        assert anonymous.get("/api/unusable-notes").status_code == 401


def test_root_notes_are_listed_without_folders_or_system_folders(make_server, tmp_path):
    notes = tmp_path / "notes"
    (notes / "work").mkdir(parents=True)
    (notes / "_trash").mkdir()
    (notes / "top.md").write_text("# top", encoding="utf-8")
    (notes / "work" / "inside.md").write_text("# inside", encoding="utf-8")
    (notes / "_trash" / "gone.md").write_text("# gone", encoding="utf-8")
    server = make_server(notes)
    client = server.signed_in_client()
    try:
        assert client.get("/api/root-notes").json() == ["top"]
    finally:
        client.close()
    with server.client() as anonymous:
        assert anonymous.get("/api/root-notes").status_code == 401


def test_state_lives_outside_the_notes_folder(server, api):
    api.post("/api/notes", json={"title": "n", "content": "x"})
    state = server.data_dir / "folders"
    assert (
        server.data_dir
        / "folders"
        / desktop_entry.state_dir_for(
            str(server.data_dir), str(server.notes_dir)
        )
        .rsplit("folders", 1)[1]
        .strip("/\\")
        / "flatnotes.db"
    ).is_file()
    assert state.is_dir()
    assert not (server.notes_dir / ".flatnotes").exists()
    log = (server.data_dir / "logs" / "server.log").read_text(encoding="utf-8")
    assert "Application startup complete" in log
    assert "/api/notes" not in log  # no request paths: they contain titles


# --- compatibility with folders written by the Docker edition ----------------


def _docker_made_folder(notes_dir, monkeypatch):
    import database
    from notes.file_system import FileSystemNotes
    from notes.models import NoteCreate

    monkeypatch.setenv("FLATNOTES_PATH", str(notes_dir))
    monkeypatch.delenv("FLATNOTES_STATE_PATH", raising=False)
    monkeypatch.delenv("DATABASE_PATH", raising=False)
    database.DatabaseManager()
    storage = FileSystemNotes()
    storage.create(NoteCreate(title="inbox", content="hello #alpha/beta"))
    storage.create(NoteCreate(title="work/todo", content="- [ ] one\n#work"))
    storage.create(NoteCreate(title="ünïcode ✓", content="text"))
    return storage


def test_opening_a_docker_folder_reads_everything_and_changes_nothing(
    make_server, tmp_path, monkeypatch
):
    notes = tmp_path / "docker-notes"
    notes.mkdir()
    storage = _docker_made_folder(notes, monkeypatch)
    before = _snapshot(notes)

    server = make_server(notes_dir=notes)
    api = server.signed_in_client()
    try:
        seen = {
            "titles": {
                r["title"] for r in api.get("/api/search?term=*").json()
            },
            "tags": api.get("/api/tags").json(),
            "folders": api.get("/api/folders").json(),
            "todo": api.get("/api/notes/work/todo").json(),
            "unicode": api.get("/api/notes/ünïcode ✓").status_code,
        }
    finally:
        api.close()
    server.stop()

    # Compare the folder before asking the in-process storage anything: it
    # keeps its own search index inside the folder and updates it on each call.
    assert _snapshot(notes) == before

    assert seen["titles"] == {r.title for r in storage.search("*")}
    assert seen["tags"] == storage.get_tags()
    assert seen["folders"] == storage.get_folders()
    assert seen["todo"]["content"] == "- [ ] one\n#work"
    assert seen["todo"]["created"] == storage.get("work/todo").created
    assert seen["unicode"] == 200


def test_settings_of_a_docker_folder_are_imported_once(
    make_server, tmp_path, monkeypatch
):
    notes = tmp_path / "docker-notes"
    notes.mkdir()
    _docker_made_folder(notes, monkeypatch)
    source = notes / ".flatnotes" / "flatnotes.db"
    with sqlite3.connect(source) as db:
        db.execute("CREATE TABLE marker (value TEXT)")
        db.execute("INSERT INTO marker VALUES ('from docker')")
    source_hash = hashlib.sha256(source.read_bytes()).hexdigest()

    server = make_server(notes_dir=notes)
    server.stop()
    state = desktop_entry.state_dir_for(str(server.data_dir), str(notes))
    target = f"{state}/flatnotes.db"
    with sqlite3.connect(target) as db:
        assert db.execute("SELECT value FROM marker").fetchall() == [
            ("from docker",)
        ]
        db.execute("UPDATE marker SET value = 'edited in desktop'")
    assert hashlib.sha256(source.read_bytes()).hexdigest() == source_hash

    make_server(notes_dir=notes).stop()  # second launch must not re-import
    with sqlite3.connect(target) as db:
        assert db.execute("SELECT value FROM marker").fetchall() == [
            ("edited in desktop",)
        ]


def test_unreadable_docker_settings_do_not_block_startup(
    make_server, tmp_path
):
    notes = tmp_path / "docker-notes"
    (notes / ".flatnotes").mkdir(parents=True)
    (notes / ".flatnotes" / "flatnotes.db").write_bytes(b"not a database" * 50)

    server = make_server(notes_dir=notes)
    with server.client() as client:
        assert client.get("/api/config").status_code == 200
    log = (server.data_dir / "logs" / "server.log").read_text(encoding="utf-8")
    assert "Could not import settings" in log

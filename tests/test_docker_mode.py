"""Starting the server the way the Docker image does must behave exactly as
before: desktop mode is opt-in and must not leak into other editions."""

import subprocess
import sys

import httpx
import pytest
from support import SERVER_DIR, DockerStyleServer, clean_environment


@pytest.fixture
def open_server(tmp_path, app_root):
    notes = tmp_path / "notes"
    notes.mkdir()
    server = DockerStyleServer(notes, app_root, FLATNOTES_AUTH_TYPE="none")
    server.start()
    yield server
    server.stop()


def test_server_runs_without_desktop_restrictions(open_server):
    base = open_server.base_url
    config = httpx.get(f"{base}/api/config").json()
    assert config["desktop"] is False
    assert config["authType"] == "none"
    assert httpx.get(f"{base}/api/tags").status_code == 200
    assert httpx.get(f"{base}/docs").status_code == 200
    assert httpx.get(f"{base}/api/shares").status_code != 404
    assert httpx.get(f"{base}/api/desktop/session?nonce=x").status_code == 404


def test_stale_update_is_rejected_with_412(open_server):
    base = open_server.base_url
    created = httpx.post(
        f"{base}/api/notes", json={"title": "plan", "content": "one"}
    ).json()
    stale = httpx.patch(
        f"{base}/api/notes/plan",
        json={
            "newContent": "two",
            "expectedLastModified": created["lastModified"] - 10,
        },
    )
    assert stale.status_code == 412
    plain = httpx.patch(f"{base}/api/notes/plan", json={"newContent": "three"})
    assert plain.status_code == 200


def test_password_login_still_works(tmp_path, app_root):
    notes = tmp_path / "notes"
    notes.mkdir()
    server = DockerStyleServer(
        notes,
        app_root,
        FLATNOTES_AUTH_TYPE="password",
        FLATNOTES_USERNAME="bob",
        FLATNOTES_PASSWORD="correct horse",
        FLATNOTES_SECRET_KEY="test-secret-key",
    ).start()
    try:
        base = server.base_url
        assert httpx.get(f"{base}/api/tags").status_code == 401
        login = httpx.post(
            f"{base}/api/token",
            json={"username": "bob", "password": "correct horse"},
        )
        assert login.status_code == 200
        headers = {"Authorization": f"Bearer {login.json()['access_token']}"}
        assert (
            httpx.get(f"{base}/api/tags", headers=headers).status_code == 200
        )
    finally:
        server.stop()


def test_desktop_auth_type_cannot_be_chosen_through_the_environment(
    tmp_path, app_root
):
    notes = tmp_path / "notes"
    notes.mkdir()
    result = subprocess.run(
        [
            sys.executable,
            "-c",
            f"import sys; sys.path.insert(0, r'{SERVER_DIR}'); import main",
        ],
        cwd=app_root,
        capture_output=True,
        text=True,
        timeout=60,
        env=clean_environment(
            FLATNOTES_PATH=str(notes), FLATNOTES_AUTH_TYPE="desktop"
        ),
    )
    assert result.returncode != 0
    assert "Must be one of" in result.stderr + result.stdout

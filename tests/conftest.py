import os
import tempfile

import pytest

# server modules read their configuration from the environment when they are
# imported, so point them at a throwaway folder before any test module
# imports them.
os.environ.setdefault("FLATNOTES_PATH", tempfile.mkdtemp(prefix="flatnotes-"))


@pytest.fixture
def notes_dir(tmp_path, monkeypatch):
    """An empty notes folder, exposed to the server code via FLATNOTES_PATH."""
    path = tmp_path / "notes"
    path.mkdir()
    monkeypatch.setenv("FLATNOTES_PATH", str(path))
    return path


@pytest.fixture
def storage(notes_dir):
    from notes.file_system import FileSystemNotes

    return FileSystemNotes()


@pytest.fixture(scope="session")
def app_root(tmp_path_factory):
    from support import make_app_root

    return make_app_root(tmp_path_factory.mktemp("app-root"))

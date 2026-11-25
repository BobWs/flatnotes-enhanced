import pytest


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

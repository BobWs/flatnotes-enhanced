import os

import database
from helpers import get_state_path
from notes.file_system import FileSystemNotes


def test_state_defaults_to_a_folder_inside_the_notes(notes_dir, monkeypatch):
    monkeypatch.delenv("FLATNOTES_STATE_PATH", raising=False)
    assert get_state_path() == os.path.join(str(notes_dir), ".flatnotes")


def test_state_path_can_be_moved_elsewhere(notes_dir, tmp_path, monkeypatch):
    state = tmp_path / "state"
    monkeypatch.setenv("FLATNOTES_STATE_PATH", str(state))
    assert get_state_path() == str(state)


def test_database_follows_the_state_path(notes_dir, tmp_path, monkeypatch):
    state = tmp_path / "state"
    monkeypatch.setenv("FLATNOTES_STATE_PATH", str(state))
    monkeypatch.delenv("DATABASE_PATH", raising=False)
    manager = database.DatabaseManager()
    assert manager.db_path == str(state / "flatnotes.db")
    assert (state / "flatnotes.db").is_file()
    assert not (notes_dir / ".flatnotes").exists()


def test_database_path_override_still_wins(notes_dir, tmp_path, monkeypatch):
    explicit = tmp_path / "elsewhere" / "settings.db"
    monkeypatch.setenv("FLATNOTES_STATE_PATH", str(tmp_path / "state"))
    monkeypatch.setenv("DATABASE_PATH", str(explicit))
    assert database.DatabaseManager().db_path == str(explicit)


def test_index_follows_the_state_path(notes_dir, tmp_path, monkeypatch):
    state = tmp_path / "state"
    monkeypatch.setenv("FLATNOTES_STATE_PATH", str(state))
    (notes_dir / "hello.md").write_text("findable", encoding="utf-8")
    storage = FileSystemNotes()
    assert (state / "index").is_dir()
    assert not (notes_dir / ".flatnotes").exists()
    assert [r.title for r in storage.search("findable")] == ["hello"]

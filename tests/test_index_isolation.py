"""The search index must never share a folder with other persistent state.

FileSystemNotes clears its index folder when the index schema version
changes. When the index shared `.flatnotes/` with the settings database,
backups and brand assets, every schema change (and every first start)
deleted them.
"""
import notes.file_system.file_system as fs_module
from notes.file_system import FileSystemNotes

STATE_FILES = {
    "flatnotes.db": b"settings",
    "backups/flatnotes_backup_startup_20260101_000000.db": b"backup",
    "brand/logo.png": b"logo",
}


def _write_state(notes_dir):
    state_dir = notes_dir / ".flatnotes"
    for relative, content in STATE_FILES.items():
        path = state_dir / relative
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_bytes(content)
    return state_dir


def _assert_state_intact(state_dir):
    for relative, content in STATE_FILES.items():
        assert (state_dir / relative).read_bytes() == content, relative


def test_first_start_keeps_existing_state(notes_dir):
    state_dir = _write_state(notes_dir)
    FileSystemNotes()
    _assert_state_intact(state_dir)


def test_schema_change_keeps_existing_state(notes_dir, monkeypatch):
    state_dir = _write_state(notes_dir)
    FileSystemNotes()
    monkeypatch.setattr(fs_module, "INDEX_SCHEMA_VERSION", "schema-bump")
    FileSystemNotes()
    _assert_state_intact(state_dir)


def test_schema_change_rebuilds_the_index(notes_dir, monkeypatch):
    (notes_dir / "hello.md").write_text("findable text", encoding="utf-8")
    FileSystemNotes()
    monkeypatch.setattr(fs_module, "INDEX_SCHEMA_VERSION", "schema-bump")
    rebuilt = FileSystemNotes()
    assert [r.title for r in rebuilt.search("findable")] == ["hello"]


def test_index_is_created_when_state_folder_is_missing(notes_dir):
    assert not (notes_dir / ".flatnotes").exists()
    FileSystemNotes()
    assert (notes_dir / ".flatnotes" / "index").is_dir()

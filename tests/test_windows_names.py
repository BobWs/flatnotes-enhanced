import os
import sys

import pytest

from notes import models
from notes.file_system import FileSystemNotes
from notes.models import NoteCreate


def _on_windows(monkeypatch):
    monkeypatch.setattr(models, "is_windows", lambda: True)


@pytest.mark.parametrize(
    "title",
    [
        "con",
        "CON",
        "Aux",
        "nul",
        "com1",
        "LPT9",
        "work/prn",
        "con.backup",
        "work /note",
        "work./note",
        "aux/note",
    ],
)
def test_windows_rejects_names_it_cannot_store(monkeypatch, title):
    _on_windows(monkeypatch)
    with pytest.raises(ValueError, match="On Windows"):
        NoteCreate(title=title)


@pytest.mark.parametrize(
    "title",
    [
        "console",
        "com10",
        "lpt0",
        "work/auxiliary",
        "con sole",
        "a.b",
        "note",
        # ".md" is added to these, so Windows keeps the whole name.
        "report.",
        "Example setup .",
        "work/note.",
    ],
)
def test_windows_accepts_ordinary_names(monkeypatch, title):
    _on_windows(monkeypatch)
    assert NoteCreate(title=title).title == title


@pytest.mark.parametrize("title", ["con", "work/nul", "work /note"])
def test_other_systems_keep_accepting_them(monkeypatch, title):
    monkeypatch.setattr(models, "is_windows", lambda: False)
    assert NoteCreate(title=title).title == title


UNUSABLE = ["con.md", "work/aux.md", "work /note.md"]
USABLE = ["fine.md", "work/also fine.md", "Example .md", "report..md"]


def _long(path):
    """Windows only lets names such as "con" or a folder ending in a space be
    created or opened with this prefix."""
    return "\\\\?\\" + str(path) if sys.platform == "win32" else str(path)


def _write(path, text="# note"):
    os.makedirs(_long(path.parent), exist_ok=True)
    with open(_long(path), "w", encoding="utf-8") as note:
        note.write(text)


def _populate(notes_dir):
    for relative in UNUSABLE + USABLE:
        _write(notes_dir / relative)
    _write(notes_dir / "con.meta.json", "{}")


def test_windows_skips_existing_notes_it_cannot_open(
    notes_dir, monkeypatch, caplog
):
    _populate(notes_dir)
    _on_windows(monkeypatch)
    storage = FileSystemNotes()
    storage._sync_index()
    titles = sorted(result.title for result in storage.search("*"))
    assert titles == ["Example ", "fine", "report.", "work/also fine"]
    assert "Ignoring 'con'" in caplog.text
    assert os.path.exists(_long(notes_dir / "con.meta.json"))


def test_each_skipped_note_is_reported_once(notes_dir, monkeypatch, caplog):
    _populate(notes_dir)
    _on_windows(monkeypatch)
    storage = FileSystemNotes()
    storage._sync_index()
    storage._sync_index()
    assert caplog.text.count("Ignoring 'con'") == 1


@pytest.mark.skipif(sys.platform == "win32", reason="con.md is a device")
def test_other_systems_still_list_every_note(notes_dir, monkeypatch):
    _populate(notes_dir)
    monkeypatch.setattr(models, "is_windows", lambda: False)
    storage = FileSystemNotes()
    assert len(storage.search("*")) == len(UNUSABLE) + len(USABLE)


@pytest.mark.skipif(sys.platform != "win32", reason="Windows only")
def test_files_with_reserved_names_do_not_break_startup(notes_dir):
    for name in ("con.md", "aux.md", "nul.md"):
        _write(notes_dir / name)
    _write(notes_dir / "fine.md")
    storage = FileSystemNotes()
    assert [result.title for result in storage.search("*")] == ["fine"]


def test_a_file_that_cannot_be_read_does_not_stop_the_app(notes_dir, caplog):
    (notes_dir / "fine.md").write_text("# note", encoding="utf-8")
    (notes_dir / "broken.md").write_bytes(b"\xff\xfe not text \x80")
    storage = FileSystemNotes()
    storage._sync_index()
    storage._sync_index()
    assert [result.title for result in storage.search("*")] == ["fine"]
    assert caplog.text.count("Ignoring 'broken.md'") == 1

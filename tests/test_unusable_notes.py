import sys

import pytest

from notes.file_system import FileSystemNotes

# Windows cannot create files with these characters, so there they never exist.
pytestmark = pytest.mark.skipif(
    sys.platform == "win32", reason="the file names cannot exist on Windows"
)


def test_notes_with_characters_that_are_not_allowed_are_reported(notes_dir):
    (notes_dir / "fine.md").write_text("# note", encoding="utf-8")
    (notes_dir / "Who? Me.md").write_text("# note", encoding="utf-8")
    (notes_dir / "broken.md").write_bytes(b"\xff\xfe not text \x80")
    storage = FileSystemNotes()
    assert storage.get_unusable_notes() == [
        {"title": "Who? Me", "reason": 'The name contains one of <>:"\\|?*'},
        {"title": "broken", "reason": "The file is not valid UTF-8 text."},
    ]
    assert [result.title for result in storage.search("*")] == ["fine"]


def test_a_renamed_note_is_no_longer_reported(notes_dir):
    bad = notes_dir / "Who? Me.md"
    bad.write_text("# note", encoding="utf-8")
    storage = FileSystemNotes()
    assert [n["title"] for n in storage.get_unusable_notes()] == ["Who? Me"]
    bad.rename(notes_dir / "Who Me.md")
    storage._sync_index()
    assert storage.get_unusable_notes() == []
    assert [result.title for result in storage.search("*")] == ["Who Me"]


def test_a_note_in_a_folder_is_reported_with_its_path(notes_dir):
    (notes_dir / "work").mkdir()
    (notes_dir / "work" / "a|b.md").write_text("# note", encoding="utf-8")
    storage = FileSystemNotes()
    assert [n["title"] for n in storage.get_unusable_notes()] == ["work/a|b"]

import os

import pytest

from notes.base import NoteModifiedError
from notes.models import NoteCreate, NoteUpdate


@pytest.fixture
def note(storage):
    return storage.create(NoteCreate(title="plan", content="original"))


def _edit_externally(notes_dir, content):
    path = notes_dir / "plan.md"
    path.write_text(content, encoding="utf-8")
    # Make the change visible even on filesystems with coarse timestamps.
    stat = os.stat(path)
    os.utime(path, (stat.st_atime, stat.st_mtime + 5))


def test_update_with_the_current_version_succeeds(storage, note):
    updated = storage.update(
        "plan",
        NoteUpdate(
            new_content="edited", expected_last_modified=note.last_modified
        ),
    )
    assert updated.content == "edited"


def test_consecutive_saves_with_the_returned_version_succeed(storage, note):
    first = storage.update(
        "plan",
        NoteUpdate(new_content="one", expected_last_modified=note.last_modified),
    )
    second = storage.update(
        "plan",
        NoteUpdate(
            new_content="two", expected_last_modified=first.last_modified
        ),
    )
    assert second.content == "two"


def test_external_change_is_rejected_and_nothing_is_overwritten(
    storage, notes_dir, note
):
    _edit_externally(notes_dir, "changed elsewhere")
    with pytest.raises(NoteModifiedError):
        storage.update(
            "plan",
            NoteUpdate(
                new_content="my edit", expected_last_modified=note.last_modified
            ),
        )
    assert storage.get("plan").content == "changed elsewhere"


def test_rejected_update_does_not_rename_the_note(storage, notes_dir, note):
    _edit_externally(notes_dir, "changed elsewhere")
    with pytest.raises(NoteModifiedError):
        storage.update(
            "plan",
            NoteUpdate(
                new_title="renamed",
                new_content="my edit",
                expected_last_modified=note.last_modified,
            ),
        )
    assert (notes_dir / "plan.md").exists()
    assert not (notes_dir / "renamed.md").exists()


def test_update_without_expected_version_is_unchanged(storage, notes_dir, note):
    _edit_externally(notes_dir, "changed elsewhere")
    updated = storage.update("plan", NoteUpdate(new_content="last write wins"))
    assert updated.content == "last write wins"


def test_sub_millisecond_difference_is_not_a_conflict(storage, note):
    updated = storage.update(
        "plan",
        NoteUpdate(
            new_content="edited",
            expected_last_modified=note.last_modified + 0.0005,
        ),
    )
    assert updated.content == "edited"


def test_expected_version_of_a_missing_note_is_not_found(storage):
    with pytest.raises(FileNotFoundError):
        storage.update(
            "ghost", NoteUpdate(new_content="x", expected_last_modified=1.0)
        )

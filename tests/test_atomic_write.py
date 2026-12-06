import json
import os
import stat
import sys

import pytest

import helpers
from helpers import atomic_write_text

posix_only = pytest.mark.skipif(
    sys.platform == "win32", reason="POSIX permission bits"
)


def _leftovers(directory):
    return [p.name for p in directory.iterdir() if p.name.endswith(".tmp")]


def test_creates_and_overwrites(tmp_path):
    target = tmp_path / "note.md"
    atomic_write_text(str(target), "first", exclusive=True)
    assert target.read_text(encoding="utf-8") == "first"
    atomic_write_text(str(target), "second")
    assert target.read_text(encoding="utf-8") == "second"
    assert _leftovers(tmp_path) == []


def test_unicode_and_newlines_round_trip(tmp_path):
    target = tmp_path / "note.md"
    text = "héllo ✓ 日本語\nline two\n"
    atomic_write_text(str(target), text)
    assert target.read_bytes() == text.encode("utf-8").replace(
        b"\n", os.linesep.encode()
    )


def test_exclusive_refuses_to_replace_an_existing_file(tmp_path):
    target = tmp_path / "note.md"
    target.write_text("keep me", encoding="utf-8")
    with pytest.raises(FileExistsError):
        atomic_write_text(str(target), "new", exclusive=True)
    assert target.read_text(encoding="utf-8") == "keep me"
    assert _leftovers(tmp_path) == []


def test_failed_overwrite_keeps_the_original(tmp_path, monkeypatch):
    target = tmp_path / "note.md"
    target.write_text("original", encoding="utf-8")

    def disk_error(fd):
        raise OSError("disk full")

    monkeypatch.setattr(helpers.os, "fsync", disk_error)
    with pytest.raises(OSError):
        atomic_write_text(str(target), "replacement")
    assert target.read_text(encoding="utf-8") == "original"
    assert _leftovers(tmp_path) == []


def test_failed_rename_keeps_the_original(tmp_path, monkeypatch):
    target = tmp_path / "note.md"
    target.write_text("original", encoding="utf-8")

    def share_dropped(src, dst):
        raise OSError("connection lost")

    monkeypatch.setattr(helpers.os, "replace", share_dropped)
    with pytest.raises(OSError):
        atomic_write_text(str(target), "replacement")
    assert target.read_text(encoding="utf-8") == "original"
    assert _leftovers(tmp_path) == []


def test_failed_exclusive_create_leaves_no_empty_file(tmp_path, monkeypatch):
    target = tmp_path / "note.md"

    def disk_error(fd):
        raise OSError("disk full")

    monkeypatch.setattr(helpers.os, "fsync", disk_error)
    with pytest.raises(OSError):
        atomic_write_text(str(target), "content", exclusive=True)
    assert not target.exists()
    assert _leftovers(tmp_path) == []


@posix_only
def test_overwrite_keeps_the_existing_permissions(tmp_path):
    target = tmp_path / "note.md"
    target.write_text("original", encoding="utf-8")
    os.chmod(target, 0o640)
    atomic_write_text(str(target), "replacement")
    assert stat.S_IMODE(os.stat(target).st_mode) == 0o640


@posix_only
def test_new_files_get_the_same_permissions_as_a_plain_create(tmp_path):
    plain = tmp_path / "plain.md"
    with open(plain, "x", encoding="utf-8") as f:
        f.write("x")
    atomic = tmp_path / "atomic.md"
    atomic_write_text(str(atomic), "x", exclusive=True)
    assert stat.S_IMODE(os.stat(atomic).st_mode) == stat.S_IMODE(
        os.stat(plain).st_mode
    )


def test_note_and_metadata_writes_are_atomic(storage, notes_dir, monkeypatch):
    from notes.models import NoteCreate, NoteUpdate

    storage.create(NoteCreate(title="work/todo", content="one"))
    meta = notes_dir / "work" / ".metadata" / "todo.meta.json"
    assert set(json.loads(meta.read_text(encoding="utf-8"))) == {
        "created",
        "updated",
    }

    def share_dropped(src, dst):
        raise OSError("connection lost")

    monkeypatch.setattr(helpers.os, "replace", share_dropped)
    with pytest.raises(OSError):
        storage.update("work/todo", NoteUpdate(new_content="two"))
    monkeypatch.undo()

    assert storage.get("work/todo").content == "one"
    assert _leftovers(notes_dir / "work") == []


def _deny_replace(monkeypatch, times):
    real_replace = os.replace
    calls = []

    def replace(source, target):
        calls.append(target)
        if len(calls) <= times:
            raise PermissionError("in use by another process")
        real_replace(source, target)

    monkeypatch.setattr(helpers.os, "replace", replace)
    monkeypatch.setattr(helpers.time, "sleep", lambda seconds: None)
    return calls


def test_a_briefly_locked_target_is_retried(tmp_path, monkeypatch):
    target = tmp_path / "note.md"
    target.write_text("original", encoding="utf-8")
    calls = _deny_replace(monkeypatch, times=3)
    atomic_write_text(str(target), "replacement")
    assert target.read_text(encoding="utf-8") == "replacement"
    assert len(calls) == 4
    assert _leftovers(tmp_path) == []


def test_a_target_that_stays_locked_keeps_the_original(tmp_path, monkeypatch):
    target = tmp_path / "note.md"
    target.write_text("original", encoding="utf-8")
    calls = _deny_replace(monkeypatch, times=10**6)
    with pytest.raises(PermissionError):
        atomic_write_text(str(target), "replacement")
    assert len(calls) == helpers.REPLACE_ATTEMPTS
    assert target.read_text(encoding="utf-8") == "original"
    assert _leftovers(tmp_path) == []

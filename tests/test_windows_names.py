import pytest

from notes import models
from notes.models import NoteCreate


def _on_windows(monkeypatch):
    monkeypatch.setattr(models.sys, "platform", "win32")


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
        "work/note.",
        "work /note",
        "note.",
    ],
)
def test_windows_rejects_names_it_cannot_store(monkeypatch, title):
    _on_windows(monkeypatch)
    with pytest.raises(ValueError, match="On Windows"):
        NoteCreate(title=title)


@pytest.mark.parametrize(
    "title",
    ["console", "com10", "lpt0", "work/auxiliary", "con sole", "a.b", "note"],
)
def test_windows_accepts_ordinary_names(monkeypatch, title):
    _on_windows(monkeypatch)
    assert NoteCreate(title=title).title == title


@pytest.mark.parametrize("title", ["con", "work/nul", "note."])
def test_other_systems_keep_accepting_them(monkeypatch, title):
    monkeypatch.setattr(models.sys, "platform", "linux")
    assert NoteCreate(title=title).title == title

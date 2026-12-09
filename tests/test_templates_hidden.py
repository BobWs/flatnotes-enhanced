from notes.file_system import FileSystemNotes


def write(path):
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text("# note", encoding="utf-8")


def titles(results):
    return sorted(result.title for result in results)


def test_templates_are_left_out_of_search_unless_asked_for(notes_dir):
    write(notes_dir / "plain.md")
    write(notes_dir / "work" / "task.md")
    write(notes_dir / "_templates" / "meeting.md")
    write(notes_dir / "_templates" / "deeper" / "weekly.md")
    write(notes_dir / "_archive" / "old.md")
    write(notes_dir / "_trash" / "gone.md")
    storage = FileSystemNotes()
    assert titles(storage.search("*")) == ["plain", "work/task"]
    everything = storage.search(
        "*", include_archived=True, include_trash=True, include_templates=True
    )
    assert titles(everything) == [
        "_archive/old",
        "_templates/deeper/weekly",
        "_templates/meeting",
        "_trash/gone",
        "plain",
        "work/task",
    ]


def test_templates_are_still_listed_for_the_template_picker(notes_dir):
    write(notes_dir / "_templates" / "meeting.md")
    storage = FileSystemNotes()
    assert storage.search("*") == ()
    assert storage.get_notes_in_folder("_templates") == ["_templates/meeting"]


def test_a_folder_that_only_starts_like_templates_is_not_hidden(notes_dir):
    write(notes_dir / "_templates_old" / "keep.md")
    storage = FileSystemNotes()
    assert titles(storage.search("*")) == ["_templates_old/keep"]

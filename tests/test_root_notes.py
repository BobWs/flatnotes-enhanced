from notes.file_system import FileSystemNotes


def write(path, text="# note"):
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(text, encoding="utf-8")


def test_root_notes_are_only_the_notes_outside_folders(notes_dir):
    write(notes_dir / "b root.md")
    write(notes_dir / "a root.md")
    write(notes_dir / "work" / "in folder.md")
    write(notes_dir / "_trash" / "deleted.md")
    write(notes_dir / "_archive" / "old.md")
    write(notes_dir / "_templates" / "template.md")
    storage = FileSystemNotes()
    assert storage.get_notes_in_folder("") == ["a root", "b root"]


def test_a_flat_notes_folder_has_no_folders_but_has_root_notes(notes_dir):
    write(notes_dir / "one.md")
    write(notes_dir / "two.md")
    storage = FileSystemNotes()
    assert storage.get_folders() == {}
    assert storage.get_notes_in_folder("") == ["one", "two"]

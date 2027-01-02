import os

TASKS = "---\ntype: tasks\n---\n## To do\n- [ ] one\n"


def write(path, text):
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(text, encoding="utf-8")


def titles(storage):
    return [note.title for note in storage.get_tasks_notes()]


def test_only_notes_that_declare_type_tasks_are_returned(notes_dir, storage):
    write(notes_dir / "plan.md", TASKS)
    write(notes_dir / "work" / "sprint.md", "#pin\n---\ntype: tasks\n---\n- [ ] a\n")
    write(notes_dir / "crlf.md", "---\r\ntype: tasks\r\n---\r\n- [ ] a\r\n")
    write(notes_dir / "plain.md", "# Plain\n- [ ] not a tasks note\n")
    write(notes_dir / "other.md", "---\ntype: recipe\n---\nbody\n")
    assert titles(storage) == ["crlf", "plan", "work/sprint"]


def test_the_result_carries_the_content_and_modified_time(notes_dir, storage):
    write(notes_dir / "plan.md", TASKS)
    [note] = storage.get_tasks_notes()
    assert note.content == TASKS
    assert note.last_modified == os.path.getmtime(notes_dir / "plan.md")


def test_archived_and_trashed_notes_are_left_out(notes_dir, storage):
    write(notes_dir / "plan.md", TASKS)
    write(notes_dir / "_archive" / "old.md", TASKS)
    write(notes_dir / "_trash" / "gone.md", TASKS)
    assert titles(storage) == ["plan"]


def test_a_note_that_changes_is_picked_up_and_a_removed_one_disappears(notes_dir, storage):
    plan = notes_dir / "plan.md"
    write(plan, "# Plain\n")
    assert titles(storage) == []
    write(plan, TASKS)
    os.utime(plan, (1_900_000_000, 1_900_000_000))
    assert titles(storage) == ["plan"]
    write(plan, "# Plain again, and longer\n")
    assert titles(storage) == []
    write(plan, TASKS)
    os.utime(plan, (1_900_000_100, 1_900_000_100))
    assert titles(storage) == ["plan"]
    plan.unlink()
    assert titles(storage) == []
    assert "plan" not in storage._tasks_head_cache


def test_type_tasks_far_below_the_start_is_not_a_tasks_note(notes_dir, storage):
    write(notes_dir / "long.md", "x" * 5000 + "\n---\ntype: tasks\n---\n")
    assert titles(storage) == []

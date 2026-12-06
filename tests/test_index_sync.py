import threading
import time

from notes.file_system import FileSystemNotes


def write(path, text="# note"):
    path.write_text(text, encoding="utf-8")


def test_requests_that_arrive_together_share_syncs(notes_dir):
    write(notes_dir / "one.md")
    storage = FileSystemNotes()
    calls = []
    real_sync = storage._sync_index

    def slow_sync(*args, **kwargs):
        calls.append(1)
        time.sleep(0.2)
        return real_sync(*args, **kwargs)

    storage._sync_index = slow_sync
    results = []
    threads = [
        threading.Thread(target=lambda: results.append(storage.get_tags()))
        for _ in range(8)
    ]
    for thread in threads:
        thread.start()
    for thread in threads:
        thread.join()
    assert len(results) == 8
    # One sync for the first request, one for the others that came in during it.
    assert len(calls) <= 2


def test_a_change_made_before_a_request_is_always_seen(notes_dir):
    storage = FileSystemNotes()
    for number in range(5):
        write(notes_dir / f"note {number}.md")
        titles = [result.title for result in storage.search("*")]
        assert f"note {number}" in titles


def test_a_removed_file_disappears_from_the_next_request(notes_dir):
    gone = notes_dir / "gone.md"
    write(gone)
    storage = FileSystemNotes()
    assert storage.get_notes_in_folder("") == ["gone"]
    gone.unlink()
    assert storage.get_notes_in_folder("") == []

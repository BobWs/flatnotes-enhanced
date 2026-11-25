import os

from helpers import replace_base_href

PAGE = '<html><head><base href="/" /></head><body></body></html>'


def _write_page(tmp_path):
    page = tmp_path / "index.html"
    page.write_text(PAGE, encoding="utf-8")
    return page


def test_path_prefix_is_written_into_the_page(tmp_path):
    page = _write_page(tmp_path)
    replace_base_href(str(page), "/notes")
    assert '<base href="/notes/" />' in page.read_text(encoding="utf-8")


def test_page_is_not_written_when_the_href_is_already_correct(tmp_path):
    page = _write_page(tmp_path)
    os.utime(page, ns=(1_000_000_000, 1_000_000_000))
    replace_base_href(str(page), "")
    assert page.read_text(encoding="utf-8") == PAGE
    assert page.stat().st_mtime_ns == 1_000_000_000

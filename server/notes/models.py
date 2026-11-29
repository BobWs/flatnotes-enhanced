from typing import List, Optional
import re
import sys

from pydantic import Field, field_validator
from typing_extensions import Annotated

from helpers import CustomBaseModel, strip_whitespace

# Characters that are invalid in note paths.
# Forward-slash is intentionally excluded so folder paths like "work/todo" work.
INVALID_NOTE_PATH_CHARS = re.compile(r'[<>:"\\|?*\x00]')

# Names Windows treats as devices, so a note called "con" would be written to
# the console instead of to a file.
WINDOWS_RESERVED_NAMES = re.compile(
    r"(con|prn|aux|nul|com[1-9]|lpt[1-9])(\..*)?$", re.IGNORECASE
)


def is_windows() -> bool:
    return sys.platform == "win32"


def is_windows_unsafe_path(value: str) -> bool:
    """True on Windows for a note path that Windows cannot store or open.

    The note's own name is not checked for a trailing space or dot, because
    ".md" is added to it. Folder names are, as Windows drops those characters.
    """
    segments = value.split("/")
    return is_windows() and (
        any(WINDOWS_RESERVED_NAMES.match(segment) for segment in segments)
        or any(folder.endswith((" ", ".")) for folder in segments[:-1])
    )


def is_valid_note_path(value: str) -> str:
    """Raise ValueError if value contains characters invalid for note paths."""
    if INVALID_NOTE_PATH_CHARS.search(value):
        raise ValueError(
            'Note path cannot include any of the following characters: <>:"\\|?*'
        )
    # Every "/"-separated segment must be a real name. This rejects absolute
    # paths (leading "/"), "..", "." and empty segments ("a//b", trailing "/").
    if any(segment in ("", ".", "..") for segment in value.split("/")):
        raise ValueError(
            "Note path must be relative and must not contain empty, '.' or "
            "'..' segments"
        )
    if is_windows_unsafe_path(value):
        raise ValueError(
            "On Windows a name cannot be CON, PRN, AUX, NUL, COM1-9 or "
            "LPT1-9, and a folder name cannot end in a space or a dot"
        )
    return value


class NoteBase(CustomBaseModel):
    title: str


class NoteCreate(CustomBaseModel):
    title: str
    content: Optional[str] = Field(None)

    @field_validator("title")
    @classmethod
    def validate_title(cls, v):
        v = strip_whitespace(v)
        return is_valid_note_path(v)


class Note(CustomBaseModel):
    title: str
    content: Optional[str] = Field(None)
    last_modified: float
    # ISO 8601 timestamps from sidecar .meta.json file.
    # None for notes that predate this feature (created before upgrade).
    created: Optional[str] = Field(None)
    updated: Optional[str] = Field(None)


class NoteUpdate(CustomBaseModel):
    new_title: Optional[str] = Field(None)
    new_content: Optional[str] = Field(None)
    # The note's last_modified as the client last saw it. When set, the update
    # is rejected with NoteModifiedError if the note has changed since.
    expected_last_modified: Optional[float] = Field(None)

    @field_validator("new_title")
    @classmethod
    def validate_new_title(cls, v):
        if v is None:
            return v
        v = strip_whitespace(v)
        return is_valid_note_path(v)


class SearchResult(CustomBaseModel):
    title: str
    last_modified: float

    score: Optional[float] = Field(None)
    title_highlights: Optional[str] = Field(None)
    content_highlights: Optional[str] = Field(None)
    tag_matches: Optional[List[str]] = Field(None)

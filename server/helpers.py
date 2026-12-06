import os
import re
import shutil
import sys
import time
import uuid

from pydantic import BaseModel

from logger import logger


def camel_case(snake_case_str: str) -> str:
    """Return the declared snake_case string in camelCase."""
    parts = [part for part in snake_case_str.split("_") if part != ""]
    return parts[0] + "".join(part.title() for part in parts[1:])


def is_valid_filename(value):
    """Raise ValueError if the declared string contains any of the following
    characters: <>:"/\\|?*"""
    invalid_chars = r'<>:"/\|?*'
    if any(invalid_char in value for invalid_char in invalid_chars):
        raise ValueError(
            "title cannot include any of the following characters: "
            + invalid_chars
        )
    return value


def strip_whitespace(value):
    """Return the declared string with leading and trailing whitespace
    removed."""
    return value.strip()


REPLACE_ATTEMPTS = 10
REPLACE_RETRY_SECONDS = 0.05


def _replace(source, target):
    """os.replace, tried again for a moment when it is denied. On Windows the
    target is briefly off limits while antivirus, search indexing or a sync
    client has it open."""
    for attempt in range(REPLACE_ATTEMPTS):
        try:
            os.replace(source, target)
            return
        except PermissionError:
            if attempt == REPLACE_ATTEMPTS - 1:
                raise
            time.sleep(REPLACE_RETRY_SECONDS)


def atomic_write_text(filepath, content, exclusive=False):
    """Write text to a file so that a crash or a dropped network share can
    never leave a partial or empty file behind.

    The text is written to a hidden temporary file in the same folder,
    flushed to disk, then renamed over the target. If anything fails the
    original file is untouched and the temporary file is removed.

    With `exclusive=True` the target must not exist (FileExistsError, like
    open(..., "x")). The name is claimed up front so two creators cannot both
    succeed.
    """
    directory, name = os.path.split(filepath)
    if exclusive:
        open(filepath, "x").close()
    temp_path = os.path.join(directory, f".{name}.{uuid.uuid4().hex}.tmp")
    try:
        with open(temp_path, "x", encoding="utf-8") as f:
            f.write(content)
            f.flush()
            os.fsync(f.fileno())
        if not exclusive and os.path.exists(filepath):
            try:
                shutil.copymode(filepath, temp_path)
            except OSError:
                pass  # Some network filesystems do not support chmod.
        _replace(temp_path, filepath)
    except BaseException:
        if os.path.exists(temp_path):
            os.remove(temp_path)
        if exclusive:
            os.remove(filepath)
        raise


def get_state_path():
    """Folder for state that belongs to the installation rather than to the
    notes: the settings database, its backups, brand assets and the search
    index.

    Defaults to `.flatnotes` inside the notes folder. FLATNOTES_STATE_PATH
    moves it elsewhere, for example off a network share.
    """
    return get_env("FLATNOTES_STATE_PATH") or os.path.join(
        get_env("FLATNOTES_PATH", mandatory=True), ".flatnotes"
    )


def get_env(
    key, mandatory=False, default=None, cast_int=False, cast_bool=False
):
    """Get an environment variable. If `mandatory` is True and environment
    variable isn't set, exit the program"""
    value = os.environ.get(key)
    if mandatory and not value:
        logger.error(f"Environment variable {key} must be set.")
        sys.exit(1)
    if not mandatory and not value:
        return default
    if cast_int:
        try:
            value = int(value)
        except (TypeError, ValueError):
            logger.error(f"Invalid value '{value}' for {key}.")
            sys.exit(1)
    if cast_bool:
        value = value.lower()
        if value == "true":
            value = True
        elif value == "false":
            value = False
        else:
            logger.error(f"Invalid value '{value}' for {key}.")
            sys.exit(1)
    return value


def replace_base_href(html_file, path_prefix):
    """Replace the href value for the base element in an HTML file."""
    base_path = path_prefix + "/"
    with open(html_file, "r", encoding="utf-8") as f:
        html = f.read()
    pattern = r'(<base\s+href=")[^"]*(")'
    replacement = r"\1" + base_path + r"\2"
    updated_html = re.sub(pattern, replacement, html, flags=re.IGNORECASE)
    if updated_html == html:
        # Already correct. Not writing also lets the app run from a folder
        # that is read-only, such as an installed desktop app.
        return
    logger.info(
        f"Replacing href value for base element in '{html_file}' "
        + f"with '{base_path}'."
    )
    with open(html_file, "w", encoding="utf-8") as f:
        f.write(updated_html)


class CustomBaseModel(BaseModel):
    class Config:
        alias_generator = camel_case
        populate_by_name = True
        from_attributes = True

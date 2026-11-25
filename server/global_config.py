import sys
from enum import Enum
from typing import Optional

from helpers import CustomBaseModel, get_env
from logger import logger


class GlobalConfig:
    def __init__(self) -> None:
        logger.debug("Loading global config...")
        self.desktop: bool = self._load_desktop()
        self.auth_type: AuthType = (
            AuthType.DESKTOP if self.desktop else self._load_auth_type()
        )
        self.quick_access_hide: bool = self._quick_access_hide()
        self.quick_access_title: str = self._quick_access_title()
        self.quick_access_term: str = self._quick_access_term()
        self.quick_access_sort: str = self._quick_access_sort()
        self.quick_access_limit: int = self._quick_access_limit()
        self.path_prefix: str = self._load_path_prefix()
        self.trash_auto_delete_days: int = self._load_trash_days()
        self.search_disabled: bool = self._load_search_disabled()
        self.auth_provider: str = self._load_auth_provider()

    def load_auth(self):
        if self.auth_type in (AuthType.NONE, AuthType.READ_ONLY):
            return None
        elif self.auth_type in (AuthType.PASSWORD, AuthType.TOTP):
            from auth.local import LocalAuth
            return LocalAuth()
        elif self.auth_type == AuthType.OIDC:
            from auth.oidc import make_oidc_auth
            return make_oidc_auth()
        elif self.auth_type == AuthType.DESKTOP:
            from auth.desktop import DesktopAuth
            return DesktopAuth()

    def load_note_storage(self):
        from notes.file_system import FileSystemNotes

        return FileSystemNotes()

    def load_attachment_storage(self):
        from attachments.file_system import FileSystemAttachments

        return FileSystemAttachments()

    def _load_auth_type(self):
        key = "FLATNOTES_AUTH_TYPE"
        auth_type = get_env(
            key, mandatory=False, default=AuthType.PASSWORD.value
        )
        # The desktop type is selected by FLATNOTES_DESKTOP, never by this key.
        valid_values = [
            value.value for value in AuthType if value != AuthType.DESKTOP
        ]
        if auth_type.lower() not in valid_values:
            logger.error(
                f"Invalid value '{auth_type}' for {key}. "
                + "Must be one of: "
                + ", ".join(valid_values)
                + "."
            )
            sys.exit(1)
        return AuthType(auth_type.lower())

    def _load_desktop(self):
        """True when running as the local server of the desktop app."""
        key = "FLATNOTES_DESKTOP"
        return get_env(key, mandatory=False, default=False, cast_bool=True)

    def _quick_access_hide(self):
        key = "FLATNOTES_QUICK_ACCESS_HIDE"
        value = get_env(key, mandatory=False, default=False, cast_bool=True)
        if value is False:
            depricated_key = "FLATNOTES_HIDE_RECENTLY_MODIFIED"
            value = get_env(
                depricated_key, mandatory=False, default=False, cast_bool=True
            )
            if value is True:
                logger.warning(
                    f"{depricated_key} is depricated. Please use {key} instead."
                )
        return value

    def _quick_access_title(self):
        key = "FLATNOTES_QUICK_ACCESS_TITLE"
        return get_env(key, mandatory=False, default="RECENTLY MODIFIED")

    def _quick_access_term(self):
        key = "FLATNOTES_QUICK_ACCESS_TERM"
        return get_env(key, mandatory=False, default="*")

    def _quick_access_sort(self):
        key = "FLATNOTES_QUICK_ACCESS_SORT"
        value = get_env(key, mandatory=False, default="lastModified")
        valid_values = ["score", "title", "lastModified"]
        if value not in valid_values:
            logger.error(
                f"Invalid value '{value}' for {key}. "
                + "Must be one of: "
                + ", ".join(valid_values)
            )
            sys.exit(1)
        return value

    def _quick_access_limit(self):
        key = "FLATNOTES_QUICK_ACCESS_LIMIT"
        return get_env(key, mandatory=False, default=4, cast_int=True)

    def _load_trash_days(self):
        """Days after which notes in _trash are auto-purged. 0 = disabled."""
        key = "FLATNOTES_TRASH_DAYS"
        return get_env(key, mandatory=False, default=0, cast_int=True)

    def _load_search_disabled(self):
        """When True, the /api/search and /api/tags endpoints return empty results
        and the frontend hides the search UI entirely."""
        key = "FLATNOTES_SEARCH_DISABLED"
        return get_env(key, mandatory=False, default=False, cast_bool=True)

    def _load_path_prefix(self):
        key = "FLATNOTES_PATH_PREFIX"
        value = get_env(key, mandatory=False, default="")
        if value and (not value.startswith("/") or value.endswith("/")):
            logger.error(
                f"Invalid value '{value}' for {key}. "
                + "Must start with '/' and not end with '/'."
            )
            sys.exit(1)
        return value

    def _load_auth_provider(self):
        if self.auth_type != AuthType.OIDC:
            return ""
        return get_env("AUTH_PROVIDER", mandatory=False, default="github").lower()

class AuthType(str, Enum):
    NONE = "none"
    READ_ONLY = "read_only"
    PASSWORD = "password"
    TOTP = "totp"
    OIDC = "oidc"
    DESKTOP = "desktop"


class BrandingSettings(CustomBaseModel):
    """The effective instance branding — flat fields so the frontend can read
    them straight off /api/config (via GlobalConfigResponseModel, which
    inherits this) without an extra request, or from the dedicated
    /api/settings/branding endpoint used by the settings form.

    `brand_name`/`brand_accent` are the *effective* values (env var, if set,
    takes precedence over the stored one — see user_settings.get_branding).
    `brand_name_from_env`/`brand_accent_from_env` tell the settings UI when a
    field is locked, without it having to guess from whether the value is
    non-empty.
    """

    brand_name: Optional[str] = None
    brand_accent: Optional[str] = None
    brand_logo_filename: Optional[str] = None
    brand_icon_filename: Optional[str] = None
    brand_name_from_env: bool = False
    brand_accent_from_env: bool = False


class GlobalConfigResponseModel(BrandingSettings):
    auth_type: AuthType
    quick_access_hide: bool
    quick_access_title: str
    quick_access_term: str
    quick_access_sort: str
    quick_access_limit: int
    search_disabled: bool
    auth_provider: str = ""
    desktop: bool = False

import hmac
import secrets
from typing import Optional

from fastapi import HTTPException, Request
from fastapi.responses import JSONResponse, Response

import api_messages
from helpers import get_env

from ..base import BaseAuth
from ..models import Login, Token

SESSION_COOKIE = "desktop_session"

# Sharing notes through public links only makes sense for a server that other
# people can reach, so these endpoints do not exist in the desktop app. The
# prefix covers /api/share, /api/shares and /api/shared.
DISABLED_PATH_PREFIX = "/api/share"


class DesktopAuth(BaseAuth):
    """Authentication for the desktop app's local server.

    The server only listens on the loopback interface, so the threat is other
    programs on the same computer. The desktop shell learns a one-time launch
    nonce from the server's startup message on a private pipe (never from a
    command line or a URL) and exchanges it for a session cookie. Every API
    request must carry that cookie. Requests whose Host or Origin header does
    not name this server are rejected, which blocks DNS-rebinding and
    cross-site requests from web pages.
    """

    def __init__(self) -> None:
        port = get_env("FLATNOTES_PORT", mandatory=True)
        self.allowed_hosts = {f"127.0.0.1:{port}", f"localhost:{port}"}
        self.allowed_origins = {
            f"http://{host}" for host in self.allowed_hosts
        }
        self.launch_nonce: Optional[str] = secrets.token_urlsafe(32)
        self._session_secret = secrets.token_urlsafe(32)

    def login(self, data: Login) -> Token:
        raise ValueError("The desktop app has no login.")

    def authenticate(self, request: Request) -> None:
        cookie = request.cookies.get(SESSION_COOKIE)
        if cookie is None or not self._equal(cookie, self._session_secret):
            raise HTTPException(
                status_code=401, detail=api_messages.session_required
            )

    def check_request(self, request: Request) -> Optional[Response]:
        """Return an error response for a request that must not be served,
        or None if it may continue."""
        if request.headers.get("host") not in self.allowed_hosts:
            return self._reject(400, api_messages.host_not_allowed)
        origin = request.headers.get("origin")
        if origin is not None and origin not in self.allowed_origins:
            return self._reject(403, api_messages.origin_not_allowed)
        if request.url.path.startswith(DISABLED_PATH_PREFIX):
            return self._reject(404, api_messages.not_in_desktop_app)
        return None

    def start_session(self, nonce: str) -> bool:
        """Consume the launch nonce. Returns True only the first time it is
        presented correctly."""
        if self.launch_nonce is None or not self._equal(
            nonce, self.launch_nonce
        ):
            return False
        self.launch_nonce = None
        return True

    def set_session_cookie(self, response: Response) -> None:
        response.set_cookie(
            key=SESSION_COOKIE,
            value=self._session_secret,
            httponly=True,
            samesite="strict",
        )

    @staticmethod
    def _equal(a: str, b: str) -> bool:
        return hmac.compare_digest(a.encode("utf-8"), b.encode("utf-8"))

    @staticmethod
    def _reject(status_code: int, detail: str) -> JSONResponse:
        return JSONResponse({"detail": detail}, status_code=status_code)

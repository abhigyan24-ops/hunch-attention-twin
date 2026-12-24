"""Request checks shared by every engine route.

The engine listens on 127.0.0.1, but that alone does not keep other software out:
any web page open in a browser can send requests to a local port. So every request
passes two checks before a route runs, and every route except the health probes
also needs the access token.
"""

import hmac
import ipaddress
import logging
import os
import re
import secrets
from typing import Optional

from fastapi import Header, HTTPException, Request
from starlette.responses import JSONResponse
from starlette.types import ASGIApp, Receive, Scope, Send

log = logging.getLogger("hunch.engine")

# Extension pages may read responses. Web pages may not send requests at all.
ALLOWED_ORIGIN_REGEX = r"^(chrome-extension|vscode-webview)://[A-Za-z0-9.-]+$"
_ORIGIN = re.compile(ALLOWED_ORIGIN_REGEX)

LOOPBACK = {"127.0.0.1", "::1", "localhost", "testclient"}


def _load_token() -> str:
    token = os.getenv("TWIN_TOKEN", "").strip()
    if token:
        return token
    if not _dev_no_auth():
        log.warning("TWIN_TOKEN is not set. Generated one for this run; clients cannot connect without it.")
    return secrets.token_urlsafe(32)


def _dev_no_auth() -> bool:
    return os.getenv("HUNCH_DEV_NO_AUTH") == "1"


TWIN_TOKEN = _load_token()


def verify_token(
    request: Request,
    x_hunch_token: Optional[str] = Header(None, alias="X-Hunch-Token"),
    x_twin_token: Optional[str] = Header(None, alias="X-Twin-Token"),
    authorization: Optional[str] = Header(None, alias="Authorization"),
) -> bool:
    """Requires the access token the laptop app gave the engine at start."""
    supplied = x_hunch_token or x_twin_token
    if not supplied and authorization and authorization.startswith("Bearer "):
        supplied = authorization[7:].strip()
    if supplied and hmac.compare_digest(supplied.encode(), TWIN_TOKEN.encode()):
        return True

    # Opt-in for running the engine by hand. Never set by the laptop app.
    client_host = request.client.host if request.client else ""
    if _dev_no_auth() and client_host in LOOPBACK:
        return True
    raise HTTPException(status_code=401, detail="Unauthorized: invalid or missing token")


def is_allowed_host(host_header: str) -> bool:
    """Accepts localhost and IP addresses.

    A DNS-rebinding page reaches the engine through a domain name it controls, so
    names must be listed in HUNCH_ALLOWED_HOSTS.
    """
    host = host_header.strip().lower()
    if host.startswith("["):
        host = host[1:].split("]")[0]
    elif host.count(":") == 1:
        host = host.split(":")[0]
    if host == "localhost":
        return True
    extra = {h.strip().lower() for h in os.getenv("HUNCH_ALLOWED_HOSTS", "").split(",") if h.strip()}
    if host in extra:
        return True
    try:
        ipaddress.ip_address(host)
        return True
    except ValueError:
        return False


class RequestGuard:
    """Rejects requests sent by web pages and requests addressed to an unknown host name."""

    def __init__(self, app: ASGIApp) -> None:
        self.app = app

    async def __call__(self, scope: Scope, receive: Receive, send: Send) -> None:
        if scope["type"] in ("http", "websocket"):
            headers = {k.decode("latin-1").lower(): v.decode("latin-1") for k, v in scope["headers"]}
            origin = headers.get("origin")
            blocked = not is_allowed_host(headers.get("host", "")) or (
                origin is not None and not _ORIGIN.match(origin)
            )
            if blocked:
                if scope["type"] == "http":
                    await JSONResponse({"detail": "Request origin is not allowed"}, status_code=403)(scope, receive, send)
                else:
                    await send({"type": "websocket.close", "code": 1008})
                return
        await self.app(scope, receive, send)

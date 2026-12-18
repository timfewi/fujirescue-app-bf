"""Exchange a private jury invite for a short-lived, same-origin Grok session."""

import hmac
import re
from time import time

from fastapi import HTTPException, Request, Response

from .runtime import WORKER, setting

COOKIE = "__Host-fuji-jury"
LIFETIME = 8 * 3600


def sign(secret: str, message: str) -> str:
    return hmac.digest(secret.encode(), message.encode(), "sha256").hex()


async def redeem(request: Request):
    secret = setting("JURY_SECRET")
    invite = request.headers.get("x-jury-invite", "")
    if (
        not secret
        or not re.fullmatch("[0-9a-f]{64}", invite)
        or not hmac.compare_digest(invite, sign(secret, "invite"))
    ):
        raise HTTPException(403, "Invalid invite.")
    expires = str(int(time()) + LIFETIME)
    response = Response(status_code=204)
    response.set_cookie(
        COOKIE,
        f"{expires}.{sign(secret, expires)}",
        secure=True,
        httponly=True,
        samesite="strict",
        max_age=LIFETIME,
    )
    return response


def grok_key(request: Request) -> str:
    if WORKER:
        secret = setting("JURY_SECRET")
        session = request.cookies.get(COOKIE, "")
        if not secret or not re.fullmatch(r"[0-9]{10}\.[0-9a-f]{64}", session):
            return ""
        expires, signature = session.split(".")
        if int(expires) <= time() or not hmac.compare_digest(signature, sign(secret, expires)):
            return ""
    return setting("XAI_API_KEY").strip()

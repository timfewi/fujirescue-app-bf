import os
import re
from pathlib import Path

import httpx
from dotenv import load_dotenv
from fastapi import FastAPI, HTTPException, Request
from fastapi.responses import JSONResponse
from fastapi.staticfiles import StaticFiles
from starlette.middleware.trustedhost import TrustedHostMiddleware

from .agent import Planner, investigate
from .contracts import router as contracts_router
from .contracts import sign_data
from .fixture import BOOK, Demo
from .funds import router as funds_router
from .models import Inquiry, PostCheck, Result
from .rpc import ADDRESS, Fuji
from .workshop import router as workshop_router

root = Path(__file__).resolve().parents[1]
load_dotenv(root / ".env.local")
app = FastAPI(title="Fuji Rescue Lab")
app.include_router(funds_router)
app.include_router(contracts_router)
app.include_router(workshop_router)
app.add_middleware(TrustedHostMiddleware, allowed_hosts=["localhost", "127.0.0.1", "test"])


def guestbook():
    value = os.getenv("FUJI_GUESTBOOK_ADDRESS", "").strip()
    if value and not re.fullmatch(ADDRESS, value):
        raise HTTPException(503, "Invalid FUJI_GUESTBOOK_ADDRESS")
    return value or None


@app.middleware("http")
async def local_only(request: Request, call_next):
    if request.method == "POST":
        if request.headers.get("sec-fetch-site", "same-origin") not in {"same-origin", "none"}:
            return JSONResponse({"error": "Local use only"}, status_code=403)
        if request.headers.get("content-type", "").split(";")[0] != "application/json":
            return JSONResponse({"error": "JSON required"}, status_code=415)
    response = await call_next(request)
    if request.url.path.startswith("/api"):
        response.headers["Cache-Control"] = "no-store"
    return response


@app.get("/api/health")
def health() -> dict[str, str]:
    return {"status": "ok"}


@app.get("/api/config")
def config():
    return {
        "grok": bool(os.getenv("XAI_API_KEY", "").strip()),
        "model": os.getenv("XAI_MODEL") or "grok-4.7",
        "guestbook": guestbook(),
    }


@app.post("/api/verify-post")
async def verify_post(post: PostCheck) -> Result:
    # This read also works for a student's deployment. It cannot change a write target.
    query = Inquiry(**post.model_dump())
    async with httpx.AsyncClient() as client:
        return await investigate(query, Fuji(client), None, reviewed_data=sign_data(post.code))


@app.post("/api/investigate", response_model=Result)
async def run(q: Inquiry):
    key = os.getenv("XAI_API_KEY", "").strip()
    demo = q.mode == "demo"
    if demo:
        q.guestbook = BOOK
    else:
        pinned = guestbook()
        if pinned and q.guestbook and q.guestbook.lower() != pinned.lower():
            raise HTTPException(422, "Unexpected workshop address")
        # A workshop pin constrains entry checks, not unrelated Fuji transactions.
        if q.code or re.search(r"\b(guestbook|entry|entries)\b", q.question, re.I):
            q.guestbook = pinned or q.guestbook
    async with httpx.AsyncClient() as client:
        reader = Demo(interrupted=q.code == "GAP-10") if demo else Fuji(client)
        planner = (
            Planner(client, key, os.getenv("XAI_MODEL") or "grok-4.7", q)
            if q.use_grok and key
            else None
        )
        return await investigate(q, reader, planner)


dist = root / "web" / "dist"
if dist.is_dir():
    app.mount("/", StaticFiles(directory=dist, html=True))

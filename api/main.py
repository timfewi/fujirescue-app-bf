import asyncio
import json
import re
from pathlib import Path

from dotenv import load_dotenv
from fastapi import FastAPI, HTTPException, Request
from fastapi.responses import JSONResponse, StreamingResponse
from fastapi.staticfiles import StaticFiles
from starlette.middleware.trustedhost import TrustedHostMiddleware

from .agent import investigate
from .contracts import router as contracts_router
from .contracts import sign_data
from .fixture import BOOK, Demo
from .funds import router as funds_router
from .jury import grok_key, redeem
from .models import Inquiry, PostCheck, Result, Trace
from .planner import Planner
from .refine import router as refine_router
from .rpc import ADDRESS, Fuji
from .runtime import WORKER, http_client, setting
from .workshop import router as workshop_router

root = Path(__file__).resolve().parents[1]
if not WORKER:
    load_dotenv(root / ".env.local")
app = FastAPI(title="Fuji Rescue Lab", openapi_url=None if WORKER else "/openapi.json")
app.include_router(funds_router)
app.include_router(refine_router)
app.include_router(contracts_router)
app.include_router(workshop_router)
if WORKER:
    app.add_api_route("/api/jury", redeem, methods=["POST"])
hosts = ["localhost", "127.0.0.1"]
hosts.extend(["*.workers.dev", "fujirescue.app"] if WORKER else ["test"])
app.add_middleware(TrustedHostMiddleware, allowed_hosts=hosts)


def guestbook():
    value = setting("FUJI_GUESTBOOK_ADDRESS").strip()
    if value and not re.fullmatch(ADDRESS, value):
        raise HTTPException(503, "Invalid FUJI_GUESTBOOK_ADDRESS")
    return value or None


@app.middleware("http")
async def guard_request(request: Request, call_next):
    if request.method == "POST":
        if request.headers.get("sec-fetch-site", "same-origin") not in {"same-origin", "none"}:
            return JSONResponse({"error": "Same-origin requests only"}, status_code=403)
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
def config(request: Request):
    return {
        "grok": bool(grok_key(request)),
        "model": setting("XAI_MODEL") or "grok-4.7",
        "guestbook": guestbook(),
    }


async def stream_check(check):
    """Forward only recorded checks, then one authoritative result."""
    steps: asyncio.Queue[Trace | None] = asyncio.Queue()

    async def produce():
        try:
            return await check(steps.put_nowait)
        finally:
            steps.put_nowait(None)

    task = asyncio.create_task(produce())
    try:
        while (step := await steps.get()) is not None:
            yield json.dumps({"step": step.model_dump()}) + "\n"
        result = await task
        yield json.dumps({"result": result.model_dump()}) + "\n"
    finally:
        task.cancel()
        await asyncio.gather(task, return_exceptions=True)


async def respond(q: Inquiry, stream: bool, reviewed_data: str | None = None, *, key: str = ""):
    async def check(on_step=None):
        async with http_client() as client:
            reader = Demo(interrupted=q.code == "GAP-10") if q.mode == "demo" else Fuji(client)
            planner = (
                Planner(client, key, setting("XAI_MODEL") or "grok-4.7", q)
                if q.use_grok and key
                else None
            )
            return await investigate(
                q, reader, planner, reviewed_data=reviewed_data, on_step=on_step
            )

    if stream:
        return StreamingResponse(stream_check(check), media_type="application/x-ndjson")
    return await check()


@app.post("/api/verify-post", response_model=Result)
async def verify_post(post: PostCheck, stream: bool = False):
    # This read also works for a student's deployment. It cannot change a write target.
    query = Inquiry(**post.model_dump())
    return await respond(query, stream, sign_data(post.code))


@app.post("/api/investigate", response_model=Result)
async def run(q: Inquiry, request: Request, stream: bool = False):
    if q.mode == "demo":
        q.guestbook = BOOK
    else:
        pinned = guestbook()
        if pinned and q.guestbook and q.guestbook.lower() != pinned.lower():
            raise HTTPException(422, "Unexpected workshop address")
        # A workshop pin constrains entry checks, not unrelated Fuji transactions.
        if q.code or re.search(r"\b(guestbook|entry|entries)\b", q.question, re.I):
            q.guestbook = pinned or q.guestbook
    return await respond(q, stream, key=grok_key(request) if q.use_grok else "")


dist = root / "web" / "dist"
if not WORKER and dist.is_dir():
    app.mount("/", StaticFiles(directory=dist, html=True))

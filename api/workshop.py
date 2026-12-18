"""Private, short-lived rooms for local and hosted workshops. No wallet data in room records."""

import asyncio
import secrets
from collections import deque
from time import monotonic, time
from typing import Annotated, Literal

import httpx
from fastapi import APIRouter, HTTPException, Request
from pydantic import BaseModel, ConfigDict, Field

from . import contracts
from .agent import Planner
from .jury import grok_key
from .models import Inquiry
from .runtime import WORKER, http_client, setting

router = APIRouter(prefix="/api/workshop")
Code = Annotated[str, Field(pattern=r"^[0-9a-f]{12}$")]
Setup = Literal[
    "wallet", "network", "unchecked", "checking", "contract", "gas", "unavailable", "ready"
]
Transaction = Literal["idle", "submitted", "pending", "unresolved", "reverted", "confirmed"]


class Progress(BaseModel):
    model_config = ConfigDict(extra="forbid")
    setup: Setup = "unchecked"
    post: Transaction = "idle"
    deploy: Transaction = "idle"


class Invite(BaseModel):
    model_config = ConfigDict(extra="forbid")
    code: Code


class Access(Invite):
    key: str = Field(pattern=r"^[0-9a-f]{48}$")


class Update(Access):
    progress: Progress
    sequence: int = Field(strict=True, ge=1, le=2**53 - 1)


class Seat(BaseModel):
    number: int
    progress: Progress = Field(default_factory=Progress)
    seen: float = Field(default_factory=time)
    sequence: int = 0


class Room(BaseModel):
    host: str = Field(default_factory=lambda: secrets.token_hex(24))
    expires: float = Field(default_factory=lambda: time() + 4 * 3600)
    seats: dict[str, Seat] = Field(default_factory=dict)
    issued: int = 0

    def apply(self, action: str, data: Invite):
        now = time()
        self.seats = {k: v for k, v in self.seats.items() if now - v.seen < 300}
        if action == "join":
            if len(self.seats) >= 64:
                raise HTTPException(409, "Workshop full.")
            self.issued += 1
            key = secrets.token_hex(24)
            self.seats[key] = Seat(number=self.issued)
            return {"code": data.code, "key": key, "number": self.issued}
        if action == "update":
            seat = self.seats.get(data.key)
            if not seat:
                raise HTTPException(403, "Join the workshop again.")
            if data.sequence > seat.sequence:
                seat.progress, seat.sequence, seat.seen = data.progress, data.sequence, now
            return {"number": seat.number}
        host = secrets.compare_digest(self.host, data.key)
        if action == "leave":
            if host:
                self.expires = 0
            else:
                self.seats.pop(data.key, None)
            return {"left": True}
        if action != "board" or not host:
            raise HTTPException(403, "Instructor access required.")
        return [
            {"number": s.number, "age": int(now - s.seen), **s.progress.model_dump()}
            for s in self.seats.values()
        ]


def new_code(active):
    if len(active) >= 64:
        raise HTTPException(429, "Too many active workshops.")
    code = secrets.token_hex(6)
    while code in active:
        code = secrets.token_hex(6)
    return code


rooms: dict[str, Room] = {}


async def dispatch(action: str, data: Invite | None = None):
    if WORKER:
        from workers import env

        service = env.WORKSHOPS.getByName("lab")
        reply = await service.operate(action, data.model_dump() if data else {})
        if "error" in reply:
            raise HTTPException(reply["status"], reply["error"])
        return reply["result"]

    # Local room operations run without awaits on the ASGI event loop.
    if action == "create":
        code = new_code(rooms)
        room = rooms[code] = Room()
        asyncio.get_running_loop().call_later(4 * 3600, rooms.pop, code, None)
        return Access(code=code, key=room.host)
    room = rooms.get(data.code)
    if not room or time() >= room.expires:
        rooms.pop(data.code, None)
        raise HTTPException(404, "Workshop not found or expired.")
    result = room.apply(action, data)
    if not room.expires:
        del rooms[data.code]
    return result


@router.post("/create")
async def create():
    return await dispatch("create")


@router.post("/join")
async def join(invite: Invite):
    return await dispatch("join", invite)


@router.post("/update")
async def update(data: Update):
    return await dispatch("update", data)


@router.post("/board")
async def board(access: Access):
    return await dispatch("board", access)


@router.post("/leave")
async def leave(access: Access):
    return await dispatch("leave", access)


ADVICE = {
    "unresolved": "Check the original hash in MetaMask activity. Never resubmit an unresolved attempt.",
    "reverted": "Execution failed. Review the original inputs and receipt. The cause is unknown.",
    "contract": "Ask the host to check the pinned guestbook address and reviewed build on Fuji.",
    "unavailable": "Fuji could not verify readiness. Wait and repeat the read-only check.",
    "network": "Select Avalanche Fuji C-Chain (43113) in MetaMask.",
    "wallet": "Connect a separate MetaMask test account to check readiness.",
    "gas": "The sample fee exceeds the balance. Get test AVAX from the Fuji faucet.",
    "pending": "Wait for the original receipt. Keep the hash and avoid sending again.",
}


# Bound automatic xAI requests across all open boards in this process.
recent_calls: deque[float] = deque(maxlen=30)


class Diagnosis(BaseModel):
    model_config = ConfigDict(extra="forbid")
    issues: dict[str, Annotated[int, Field(strict=True, ge=1, le=64)]] = Field(
        min_length=1, max_length=8
    )
    use_grok: bool = Field(strict=True)


@router.post("/diagnose")
async def diagnose(data: Diagnosis, request: Request):
    # Only counts for known symptoms can reach the planner. Never display generated text.
    if not data.issues.keys() <= ADVICE.keys():
        raise HTTPException(422, "Unknown workshop issue.")
    options = [name for name in ADVICE if name in data.issues]
    tools = {name: ADVICE[name] for name in options}
    if "contract" in tools or "unavailable" in tools:
        tools["inspect_guestbook"] = (
            "Read the pinned Fuji contract again to diagnose a shared setup failure."
        )
    first = options[0]
    local = {"issue": first, "advice": ADVICE[first], "agent": "local"}
    if not data.use_grok or len(tools) == 1:
        return local
    key = grok_key(request)
    now = monotonic()
    if key and (len(recent_calls) < recent_calls.maxlen or now - recent_calls[0] >= 60):
        recent_calls.append(now)
        question = (
            f"Prioritize one actionable Fuji workshop problem. Affected counts: {data.issues}"
        )
        try:
            async with asyncio.timeout(12), http_client() as client:
                planner = Planner(
                    client, key, setting("XAI_MODEL") or "grok-4.7", Inquiry(question=question)
                )
                name = await planner.choose(list(tools), descriptions=tools)
                if name == "inspect_guestbook":
                    result = await contracts.readiness()
                    issue = "contract" if "contract" in options else "unavailable"
                    return {
                        "issue": issue,
                        "advice": result.detail + " Recheck individual readiness.",
                        "agent": "grok",
                    }
                return {"issue": name, "advice": ADVICE[name], "agent": "grok"}
        except (httpx.HTTPError, TimeoutError, ValueError, TypeError, KeyError, AttributeError):
            pass
    return {**local, "agent": "fallback"}

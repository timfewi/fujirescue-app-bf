"""Private, short-lived rooms for one Lab process. No wallet data in room records."""

import asyncio
import os
import secrets
from collections import deque
from dataclasses import dataclass, field
from time import monotonic
from typing import Annotated, Literal

import httpx
from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, ConfigDict, Field

from . import contracts
from .agent import Planner
from .models import Inquiry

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


@dataclass
class Seat:
    number: int
    progress: Progress = field(default_factory=Progress)
    seen: float = field(default_factory=monotonic)
    sequence: int = 0


@dataclass
class Room:
    host: str
    expires: float
    seats: dict[str, Seat] = field(default_factory=dict)
    issued: int = 0
    timer: asyncio.TimerHandle | None = None


# Room mutations run without awaits on the ASGI event loop.
rooms: dict[str, Room] = {}


def get_room(code: str) -> Room:
    now = monotonic()
    room = rooms.get(code)
    if not room or now >= room.expires:
        if room and room.timer:
            room.timer.cancel()
        rooms.pop(code, None)
        raise HTTPException(404, "Workshop not found or expired.")
    room.seats = {k: v for k, v in room.seats.items() if now - v.seen < 300}
    return room


@router.post("/create")
async def create():
    if len(rooms) >= 64:
        raise HTTPException(429, "Too many active workshops.")
    code = secrets.token_hex(6)
    while code in rooms:
        code = secrets.token_hex(6)
    room = rooms[code] = Room(secrets.token_hex(24), monotonic() + 4 * 3600)

    room.timer = asyncio.get_running_loop().call_later(4 * 3600, rooms.pop, code, None)
    return Access(code=code, key=room.host)


@router.post("/join")
async def join(invite: Invite):
    room = get_room(invite.code)
    if len(room.seats) >= 64:
        raise HTTPException(409, "Workshop full.")
    room.issued += 1
    key = secrets.token_hex(24)
    room.seats[key] = Seat(room.issued)
    return {"code": invite.code, "key": key, "number": room.issued}


@router.post("/update")
async def update(data: Update):
    seat = get_room(data.code).seats.get(data.key)
    if not seat:
        raise HTTPException(403, "Join the workshop again.")
    if data.sequence > seat.sequence:
        seat.progress, seat.sequence, seat.seen = data.progress, data.sequence, monotonic()
    return {"number": seat.number}


@router.post("/board")
async def board(access: Access):
    room = get_room(access.code)
    if not secrets.compare_digest(room.host, access.key):
        raise HTTPException(403, "Instructor access required.")
    now = monotonic()
    return [
        {"number": s.number, "age": int(now - s.seen), **s.progress.model_dump()}
        for s in room.seats.values()
    ]


@router.post("/leave")
async def leave(access: Access):
    room = get_room(access.code)
    if secrets.compare_digest(room.host, access.key):
        if room.timer:
            room.timer.cancel()
        del rooms[access.code]
    else:
        room.seats.pop(access.key, None)
    return {"left": True}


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
async def diagnose(data: Diagnosis):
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
    key = os.getenv("XAI_API_KEY", "").strip()
    now = monotonic()
    if key and (len(recent_calls) < recent_calls.maxlen or now - recent_calls[0] >= 60):
        recent_calls.append(now)
        question = (
            f"Prioritize one actionable Fuji workshop problem. Affected counts: {data.issues}"
        )
        try:
            async with asyncio.timeout(12), httpx.AsyncClient() as client:
                planner = Planner(
                    client, key, os.getenv("XAI_MODEL") or "grok-4.7", Inquiry(question=question)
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

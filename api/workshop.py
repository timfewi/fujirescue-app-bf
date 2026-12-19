"""Private, short-lived rooms for local and hosted workshops. No wallet data in room records."""

import asyncio
from collections import deque
from time import monotonic, time
from typing import Annotated

import httpx
from fastapi import APIRouter, HTTPException
from pydantic import ConfigDict, Field

from . import contracts
from .models import Inquiry, ModelChoice
from .planner import Planner
from .rooms import ROOM_SECONDS, Access, Invite, Room, Update, new_code
from .runtime import WORKER, http_client, openrouter_key

router = APIRouter(prefix="/api/workshop")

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
        asyncio.get_running_loop().call_later(ROOM_SECONDS, rooms.pop, code, None)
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


# Bound automatic AI requests across all open boards in this process.
recent_calls: deque[float] = deque(maxlen=30)


class Diagnosis(ModelChoice):
    model_config = ConfigDict(extra="forbid")
    issues: dict[str, Annotated[int, Field(strict=True, ge=1, le=64)]] = Field(
        min_length=1, max_length=8
    )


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
    if not data.ai_enabled or len(tools) == 1:
        return local
    key = openrouter_key() if data.use_openrouter else ""
    available = bool(key) or data.use_workers_ai
    now = monotonic()
    if available and (len(recent_calls) < recent_calls.maxlen or now - recent_calls[0] >= 60):
        recent_calls.append(now)
        question = (
            f"Prioritize one actionable Fuji workshop problem. Affected counts: {data.issues}"
        )
        try:
            async with asyncio.timeout(12), http_client() as client:
                planner = Planner(client, key, Inquiry(question=question, model=data.model))
                name = await planner.choose(list(tools), descriptions=tools)
                if name == "inspect_guestbook":
                    result = await contracts.readiness()
                    issue = "contract" if "contract" in options else "unavailable"
                    return {
                        "issue": issue,
                        "advice": result.detail + " Recheck individual readiness.",
                        "agent": data.model.agent,
                    }
                return {"issue": name, "advice": ADVICE[name], "agent": data.model.agent}
        except (
            httpx.HTTPError,
            TimeoutError,
            ValueError,
            TypeError,
            KeyError,
            IndexError,
            AttributeError,
        ):
            pass
    return {**local, "agent": "fallback"}

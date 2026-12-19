"""Small bounded tool loop. AI never supplies RPC parameters or verdicts."""

import asyncio
from collections.abc import Callable

import httpx

from .chain import Inspector
from .funds import balances, transfer
from .funds_models import BalanceQuery, TransferQuery
from .models import Inquiry, LessonIntent, Result, Trace
from .planner import Planner
from .routing import GUIDES, routes
from .rpc import Reader

TIPS = {
    "verified": ["save_proof", "open_receipt"],
    "confirmed": ["open_receipt"],
    "pending": ["try_again"],
    "limited": ["try_again"],
    "ambiguous": ["narrow_search", "ask_hash"],
    "not_found": ["ask_hash", "check_workshop"],
    "partial": ["try_again", "ask_hash"],
    "rpc_error": ["try_again", "contact_mentor"],
    "network_mismatch": ["contact_mentor"],
    "needs_code": ["ask_code"],
    "needs_contract": ["ask_contract"],
    "unknown": ["try_again", "check_workshop"],
}
RECOVERABLE = {
    "wrong_signer",
    "wrong_contract",
    "wrong_code",
    "missing_event",
    "unknown",
    "reverted",
}


async def investigate(
    q: Inquiry,
    reader: Reader,
    planner: Planner | None,
    *,
    reviewed_data: str | None = None,
    on_step: Callable[[Trace], None] | None = None,
) -> Result:
    inspector = Inspector(reader, q, reviewed_data=reviewed_data, on_step=on_step)
    if not q.ai_enabled:
        planner = None
    agent = q.model.agent if planner else ("fallback" if q.ai_enabled else "local")
    calls = 0

    async def choose(options: list[str]) -> str:
        nonlocal planner, agent, calls
        if planner and calls < 3:
            try:
                calls += 1
                async with asyncio.timeout(22 if q.model.workers_ai else 12):
                    return await planner.choose(options)
            except (
                httpx.HTTPError,
                TimeoutError,
                ValueError,
                TypeError,
                KeyError,
                IndexError,
                AttributeError,
            ):
                inspector.record("fallback", "warning")
                agent = "fallback"
                planner = None
        return options[0]

    async def receipt(action: str) -> Result:
        inspector.record(action, "info")
        result = await inspector.perform(action)
        if planner:
            planner.observe(result.state)
        options = TIPS.get(
            result.state,
            ["check_workshop", "contact_mentor"] if q.entry_lookup else ["try_again"],
        )
        if not q.entry_lookup and result.state in ("wrong_signer", "reverted", "unknown"):
            options = ["try_again"] if result.state == "unknown" else ["open_receipt"]
        if action == "inspect_receipt" and result.state in RECOVERABLE and q.guestbook and q.code:
            options = [*options, "find_entry"]
        tip = await choose(options)
        if tip == "find_entry":
            inspector.record("retry_code", "info", result.state)
            match = await receipt("find_entry")
            match.original_state = result.state
            match.original_receipt = result.receipt
            return match
        result.next_step = tip
        return result

    action = await choose(routes(q))
    if action == "extract_entry" and planner and planner.extracted:
        inspector.query = q.model_copy(update={"code": planner.extracted})
        inspector.record("extract_entry", "info")
        action = "find_entry"

    if action in ("find_entry", "inspect_receipt"):
        result = await receipt(action)
        result.expected_message = inspector.query.code
        result.expected_contract = q.guestbook
        result.expected_signer = q.signer
        result.requested_hash = q.tx_hash
    elif action in ("check_balances", "trace_transfer"):
        inspector.record(action, "info")
        if action == "check_balances":
            data = await balances(reader, BalanceQuery(address=q.address))
            if data.block is not None:
                inspector.record("balance_block", detail=data.block)
                count = sum(item.state == "ok" for item in data.assets)
                inspector.record(
                    "assets",
                    "ok" if count == len(data.assets) else "warning",
                    f"{count}/{len(data.assets)}",
                )
        else:
            query = TransferQuery(
                address=q.address, tx_hash=q.tx_hash, asset=q.asset, amount=q.amount
            )
            data = await transfer(reader, query)
            if data.success is not None:
                inspector.record("receipt", "ok" if data.success else "error", data.block)
        # Keep RPC output (including untrusted token strings) out of the model history.
        status = "ok" if data.state in ("ok", "matched") else "warning"
        inspector.record("funds_outcome", status, data.state)
        result = Result(state="funds", funds=data)
    elif action in GUIDES:
        guidance = planner.answer if planner else GUIDES[action]
        result = Result(state="guide", guidance=guidance, next_step=action)
    elif action in ("first_post", "first_contract"):
        inspector.record(action, "info")
        result = Result(
            state="lesson",
            intent=LessonIntent(lesson="post" if action == "first_post" else "deploy"),
        )
    else:
        inspector.record("clarify", "info")
        state = {
            "ask_contract": "needs_contract",
            "ask_address": "needs_address",
            "ask_transfer": "needs_transfer",
            "ask_activity": "needs_activity",
            "ask_topic": "needs_topic",
        }.get(action, "needs_input")
        result = Result(state=state, next_step=action)

    if inspector.query.code != q.code:
        result.extracted = inspector.query.code
    result.path = inspector.path
    result.trace = inspector.trace
    result.agent = agent
    return result

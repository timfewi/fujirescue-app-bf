import asyncio
import json

import httpx
import pytest

from api.agent import investigate
from api.fixture import BOOK, CASES, Demo
from api.main import app, stream_check
from api.models import Inquiry, Trace
from api.planner import Planner
from api.rpc import Fuji, RateLimited

TX, WRONG, *_ = CASES


def agent_case(steps, **fields):
    requests = []

    def reply(request):
        body = json.loads(request.content)
        assert str(request.url) == "https://openrouter.ai/api/v1/responses"
        assert body["model"] == "z-ai/glm-5.3:free"
        assert body["provider"]["zdr"] and body["provider"]["data_collection"] == "deny"
        assert body["provider"]["max_price"] == {"prompt": "0", "completion": "0"}
        assert not body["provider"]["allow_fallbacks"]
        assert not body["store"]
        assert not body["parallel_tool_calls"]
        assert body["tool_choice"] == "required"
        assert TX not in str(body) and WRONG not in str(body)
        requests.append(body)
        next_call = steps[len(requests) - 1]
        if isinstance(next_call, int):
            return httpx.Response(next_call)
        return httpx.Response(
            200,
            json={
                "output": [
                    {
                        "type": "function_call",
                        "name": next_call,
                        "call_id": str(len(requests)),
                        "arguments": "{}",
                    }
                ]
            },
        )

    async def run():
        q = Inquiry(use_openrouter=True, guestbook=BOOK, mode="demo", **fields)
        async with httpx.AsyncClient(transport=httpx.MockTransport(reply)) as client:
            return await investigate(q, Demo(), Planner(client, "test-only", q))

    return asyncio.run(run()), requests


def test_followup_tool_and_separate_verdicts():
    result, calls = agent_case(
        ["inspect_receipt", "find_entry", "save_proof"], question=f"{WRONG} for ALP-42"
    )
    assert result.state == "verified" and result.original_state == "wrong_contract"
    assert result.agent == "openrouter"
    assert len(calls) == 3
    assert json.loads(calls[1]["input"][-1]["output"]) == {"state": "wrong_contract"}
    assert calls[2]["input"][-1]["call_id"] == "2"


@pytest.mark.parametrize("invalid", [401, 429, 500, "send_transaction", "save_proof"])
def test_failed_or_unavailable_tool(invalid):
    result, calls = agent_case([invalid], tx_hash=WRONG)
    assert result.state == "wrong_contract" and result.agent == "fallback"
    assert len(calls) == 1


def test_clarify():
    result, _ = agent_case(["ask_code"], question="Missing an entry")
    assert result.state == "needs_input" and result.next_step == "ask_code"


def test_failed_summary_keeps_proof():
    result, _ = agent_case(["inspect_receipt", 500], tx_hash=TX, code="ALP-42")
    assert result.agent == "fallback" and result.receipt.signed


def test_stream_matches_json_and_keeps_mismatch_separate_from_execution():
    async def run():
        async with httpx.AsyncClient(
            transport=httpx.ASGITransport(app=app), base_url="http://test"
        ) as client:
            query = {"mode": "demo", "tx_hash": "0x" + "66" * 32, "code": "ALP-42"}
            expected = (await client.post("/api/investigate", json=query)).json()
            response = await client.post("/api/investigate?stream=true", json=query)
            assert response.headers["content-type"] == "application/x-ndjson"
            assert response.headers["cache-control"] == "no-store"
            events = [json.loads(line) for line in response.text.splitlines()]
            assert events[:-1] == [{"step": item} for item in expected["trace"]]
            assert events[-1] == {"result": expected}
            assert expected["state"] == "wrong_code" and expected["receipt"]["success"]
            invalid = await client.post("/api/investigate?stream=true", json={"tx_hash": "bad"})
            assert invalid.status_code == 422

    asyncio.run(run())


def test_closing_progress_stream_stops_unfinished_lookup():
    async def run():
        stopped = asyncio.Event()

        async def check(record):
            record(Trace(action="network", detail="43113"))
            try:
                await asyncio.Event().wait()
            finally:
                stopped.set()

        stream = stream_check(check)
        first = await asyncio.wait_for(anext(stream), timeout=1)
        assert json.loads(first)["step"]["action"] == "network"
        await stream.aclose()
        assert stopped.is_set()

    asyncio.run(run())


def test_api_is_local_and_no_credentials_in_config(monkeypatch):
    monkeypatch.setenv("OPENROUTER_API_KEY", "test-only")
    monkeypatch.setenv("FUJI_GUESTBOOK_ADDRESS", BOOK)

    async def run():
        async with httpx.AsyncClient(
            transport=httpx.ASGITransport(app=app), base_url="http://test"
        ) as client:
            config = await client.get("/api/config")
            assert not config.json()["openrouter"] and "test-only" not in config.text
            api = "/api/investigate"
            good = await client.post(api, json={"mode": "demo", "code": "ALP-42"})
            assert good.json()["state"] == "verified" and good.json()["agent"] == "local"
            assert (await client.post(api, json={"guestbook": "0x" + "cd" * 20})).status_code == 422
            assert (
                await client.post(api, json={}, headers={"Sec-Fetch-Site": "cross-site"})
            ).status_code == 403
            assert (await client.post(api, content="{}")).status_code == 415

    asyncio.run(run())


def test_retry_after_is_respected(monkeypatch):
    monkeypatch.setattr(Fuji, "blocked_until", 0)
    requests = []

    def limit(request):
        requests.append(request)
        return httpx.Response(429, headers={"Retry-After": "38"})

    async def run():
        async with httpx.AsyncClient(transport=httpx.MockTransport(limit)) as client:
            result = await investigate(Inquiry(tx_hash=TX), Fuji(client), None)
            assert result.state == "limited" and result.retry_after == 38
            with pytest.raises(RateLimited):
                await Fuji(client).call("eth_chainId")
            with pytest.raises(ValueError):
                await Fuji(client).call("eth_sendTransaction")
            assert len(requests) == 1

    asyncio.run(run())


@pytest.mark.parametrize(
    "message, expected", [("Hello Vienna", "verified"), ("invented", "needs_input")]
)
def test_extraction_must_be_grounded(message, expected):
    def reply(request):
        first = len(json.loads(request.content)["input"]) == 1
        return httpx.Response(
            200,
            json={
                "output": [
                    {
                        "type": "function_call",
                        "call_id": "c1" if first else "c2",
                        "name": "extract_entry" if first else "save_proof",
                        "arguments": json.dumps({"message": message}) if first else "{}",
                    }
                ]
            },
        )

    async def run():
        q = Inquiry(
            mode="demo",
            use_openrouter=True,
            guestbook=BOOK,
            question="I wrote Hello Vienna in the guestbook.",
        )
        async with httpx.AsyncClient(transport=httpx.MockTransport(reply)) as client:
            return await investigate(q, Demo(), Planner(client, "test-only", q))

    result = asyncio.run(run())
    assert result.state == expected
    if expected == "verified":
        assert result.extracted == "Hello Vienna"
    else:
        assert result.agent == "fallback"
        assert not result.receipt

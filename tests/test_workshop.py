import asyncio
import json

import httpx
import pytest

from api import workshop
from api.main import app


@pytest.fixture
def post(monkeypatch):
    monkeypatch.setattr(workshop, "rooms", {})
    monkeypatch.setattr(workshop, "recent_calls", workshop.deque(maxlen=30))

    def send(route, **fields):
        async def run():
            async with httpx.AsyncClient(
                transport=httpx.ASGITransport(app=app), base_url="http://test/api/workshop/"
            ) as client:
                response = await client.post(route, json=fields)
                assert response.headers["cache-control"] == "no-store"
                return response

        return asyncio.run(run())

    return send


def test_private_board_discards_stale_reports_and_removes_seats(post):
    host = post("create").json()
    code = host["code"]
    student = post("join", code=code).json()
    number = student.pop("number")
    assert number == 1 and student["key"] != host["key"]
    assert post("board", **student).status_code == 403
    assert post("board", **{**host, "code": post("create").json()["code"]}).status_code == 403
    assert post("update", **host, sequence=1, progress={}).status_code == 403
    assert post("update", **student, sequence=2, progress={"post": "confirmed"}).is_success
    assert post("update", **student, sequence=1, progress={"post": "pending"}).is_success
    for extra in [{"account": "private"}, {"post": "fake"}, {"setup": "confirmed"}]:
        assert post("update", **student, sequence=3, progress=extra).status_code == 422
    (row,) = post("board", **host).json()
    assert row == {
        "number": 1,
        "post": "confirmed",
        "deploy": "idle",
        "setup": "unchecked",
        "age": 0,
    }
    assert post("leave", **student).is_success
    assert post("board", **host).json() == []
    assert post("update", **student, sequence=3, progress={}).status_code == 403
    post("leave", **host)
    assert post("join", code=code).status_code == 404


def test_room_capacity_inactivity_and_expiration(post):
    host = post("create").json()
    code = host["code"]
    for _ in range(64):
        assert post("join", code=code).is_success
    assert post("join", code=code).status_code == 409
    room = workshop.rooms[code]
    for seat in room.seats.values():
        seat.seen -= 301
    assert post("board", **host).json() == []
    room.expires -= 14401
    assert post("join", code=code).status_code == 404
    assert code not in workshop.rooms


def test_diagnosis_restricts_inputs_and_has_local_fallback(monkeypatch, post):
    monkeypatch.setattr(workshop, "openrouter_key", lambda: "test-only")
    calls = []

    async def choose(planner, options, *, descriptions):
        calls.append(planner.history)
        assert set(options) == {"network", "gas"}
        assert "test AVAX" in descriptions["gas"]
        if len(calls) > 1:
            raise TimeoutError()
        return "gas"

    monkeypatch.setattr(workshop.Planner, "choose", choose)
    issues = {"network": 1, "gas": 3}
    for invalid in [{"question": 1}, {"gas": True}, {"gas": 65}, {}, {"gas": 0}]:
        assert post("diagnose", issues=invalid, use_openrouter=True).status_code == 422
    assert post("diagnose", issues=issues, use_openrouter=False).json()["agent"] == "local"
    assert post("diagnose", issues={"gas": 1}, use_openrouter=True).json()["agent"] == "local"
    assert not calls
    result = post("diagnose", issues=issues, use_openrouter=True).json()
    assert result["agent"] == "openrouter" and result["issue"] == "gas"
    assert "test-only" not in json.dumps(calls)
    assert post("diagnose", issues=issues, use_openrouter=True).json()["agent"] == "fallback"


def test_openrouter_can_request_a_readonly_service_check(monkeypatch, post):
    monkeypatch.setattr(workshop, "openrouter_key", lambda: "test-only")

    async def probe(planner, options, *, descriptions):
        assert "inspect_guestbook" in options
        return "inspect_guestbook"

    async def readiness():
        return workshop.contracts.Check(
            status="misconfigured", detail="No contract at this address."
        )

    monkeypatch.setattr(workshop.Planner, "choose", probe)
    monkeypatch.setattr(workshop.contracts, "readiness", readiness)
    result = post("diagnose", issues={"contract": 4}, use_openrouter=True).json()
    assert result["agent"] == "openrouter" and result["advice"].startswith("No contract")
    for _ in range(30):
        workshop.recent_calls.append(workshop.monotonic())
    assert (
        post("diagnose", issues={"contract": 4}, use_openrouter=True).json()["agent"] == "fallback"
    )

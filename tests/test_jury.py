import asyncio

import httpx
from fastapi import FastAPI

from api import jury
from api.main import app


def test_jury_invite_and_paid_routes_require_a_valid_session(monkeypatch):
    secret = "test-seed"
    monkeypatch.setattr(jury, "WORKER", True)
    monkeypatch.setenv("JURY_SECRET", secret)
    monkeypatch.setenv("XAI_API_KEY", "never-send")
    monkeypatch.setattr(jury, "time", lambda: 1800000000)
    invitations = FastAPI()
    invitations.add_api_route("/api/jury", jury.redeem, methods=["POST"])

    async def run():
        url = "https://test"
        async with httpx.AsyncClient(
            transport=httpx.ASGITransport(app=invitations), base_url=url
        ) as client:
            invite = jury.sign(secret, "invite")
            denied = await client.post("/api/jury", headers={"x-jury-invite": "0" * 64})
            assert denied.status_code == 403
            granted = await client.post("/api/jury", headers={"x-jury-invite": invite})
            assert granted.status_code == 204
            cookie = granted.headers["set-cookie"]
            assert all(flag in cookie for flag in ["HttpOnly", "Secure", "SameSite=strict"])
            session = granted.cookies[jury.COOKIE]
            assert session != invite and secret not in cookie

        async with httpx.AsyncClient(
            transport=httpx.ASGITransport(app=app), base_url=url
        ) as client:
            for value in ["", invite, f"1800028800.{invite}"]:
                client.cookies.set(jury.COOKIE, value)
                assert not (await client.get("/api/config")).json()["grok"]
            result = await client.post("/api/investigate", json={"use_grok": True, "mode": "demo"})
            assert result.json()["agent"] == "fallback"
            result = await client.post(
                "/api/workshop/diagnose",
                json={"issues": {"gas": 1, "wallet": 1}, "use_grok": True},
            )
            assert result.json()["agent"] == "fallback"
            client.cookies.set(jury.COOKIE, session)
            config = await client.get("/api/config")
            assert config.json()["grok"] and "never-send" not in config.text
            monkeypatch.setattr(jury, "time", lambda: 1800000000 + jury.LIFETIME)
            assert not (await client.get("/api/config")).json()["grok"]

    asyncio.run(run())

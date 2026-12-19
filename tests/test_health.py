import asyncio

import httpx

from api.main import app


def test_health():
    async def get():
        async with httpx.AsyncClient(
            transport=httpx.ASGITransport(app=app), base_url="http://test"
        ) as client:
            return await client.get("/api/health")

    response = asyncio.run(get())
    assert response.status_code == 200
    assert response.json() == {"status": "ok"}


def test_public_schema_is_limited_to_lookup_operations():
    from api.main import agent_schema

    schema = agent_schema()
    assert set(schema["paths"]) == {
        "/api/health",
        "/api/tokens",
        "/api/balances",
        "/api/transfer",
        "/api/discover",
        "/api/investigate",
    }
    assert (
        schema["components"]["schemas"]["Inquiry"]["properties"]["use_openrouter"]["default"]
        is False
    )


def test_invalid_request_does_not_echo_user_data():
    async def post():
        async with httpx.AsyncClient(
            transport=httpx.ASGITransport(app=app), base_url="http://test"
        ) as client:
            return await client.post("/api/investigate", json={"mode": "private-draft"})

    response = asyncio.run(post())
    assert response.status_code == 422
    assert "private-draft" not in response.text
    assert response.headers["cache-control"] == "no-store"
    assert response.headers["x-content-type-options"] == "nosniff"

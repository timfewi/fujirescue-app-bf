import asyncio
import sys
from types import SimpleNamespace

import httpx
import pytest

from api import runtime


def test_worker_ignores_local_env(monkeypatch):
    monkeypatch.setattr(runtime, "WORKER", True)
    monkeypatch.setenv("FUJI_TOKENS", "local")
    env = SimpleNamespace(FUJI_GUESTBOOK_ADDRESS="pinned")
    monkeypatch.setitem(sys.modules, "workers", SimpleNamespace(env=env))
    assert runtime.setting("FUJI_TOKENS") == ""
    assert runtime.setting("FUJI_GUESTBOOK_ADDRESS") == "pinned"


def test_fetch_transport_uses_json_and_preserves_rate_limit(monkeypatch):
    async def fetch(url, **options):
        assert url == "https://example.org/rpc"
        assert options["method"] == "POST"
        assert options["body"] == '{"id":1}'
        assert options["redirect"] == "manual"
        assert "cookie" not in options["headers"]

        async def body():
            return b'{"error":"limited"}'

        return SimpleNamespace(
            status=429, headers={"Retry-After": "42", "Content-Encoding": "gzip"}, bytes=body
        )

    monkeypatch.setattr(runtime, "WORKER", True)
    monkeypatch.setitem(sys.modules, "workers", SimpleNamespace(fetch=fetch))

    async def run():
        async with runtime.http_client() as client:
            response = await client.post(
                "https://example.org/rpc", json={"id": 1}, headers={"Cookie": "internal"}
            )
            assert response.status_code == 429
            assert response.headers["retry-after"] == "42"
            assert response.json() == {"error": "limited"}

    asyncio.run(run())


@pytest.mark.parametrize("error", [OSError, TimeoutError])
def test_fetch_failures_follow_httpx_fallback_path(monkeypatch, error):
    async def fetch(url, **options):
        raise error()

    monkeypatch.setattr(runtime, "WORKER", True)
    monkeypatch.setitem(sys.modules, "workers", SimpleNamespace(fetch=fetch))

    async def run():
        async with runtime.http_client() as client:
            with pytest.raises(httpx.TransportError):
                await client.get("https://example.org/")

    asyncio.run(run())

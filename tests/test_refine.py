import asyncio
import json

import httpx

from api import refine
from api.main import app


def test_refine_preserves_literals_and_rejects_changed_values(monkeypatch):
    address = "0x" + "a" * 40
    draft = {"prompt": f"received 0.1 AVAX at {address}?"}
    reply = "Did [VALUE_1] receive [VALUE_0] AVAX?"

    def respond(request):
        body = json.loads(request.content)
        assert str(request.url) == "https://openrouter.ai/api/v1/responses"
        assert body["model"] == "z-ai/glm-5.3:free"
        assert body["provider"]["zdr"] and body["provider"]["data_collection"] == "deny"
        assert body["provider"]["max_price"] == {"prompt": "0", "completion": "0"}
        assert not body["provider"]["allow_fallbacks"]
        assert body["input"] == "received [VALUE_0] AVAX at [VALUE_1]?"
        assert body["store"] is False
        part = {"type": "output_text", "text": reply}
        message = {"type": "message", "content": [part]}
        return httpx.Response(200, json={"status": "completed", "output": [message]})

    monkeypatch.setattr(
        refine, "http_client", lambda: httpx.AsyncClient(transport=httpx.MockTransport(respond))
    )

    async def run():
        nonlocal reply
        async with httpx.AsyncClient(
            transport=httpx.ASGITransport(app=app), base_url="https://test"
        ) as client:
            monkeypatch.setenv("OPENROUTER_API_KEY", "")
            assert (await client.post("/api/refine", json=draft)).status_code == 403
            monkeypatch.setattr(refine, "openrouter_key", lambda: "test")
            assert (await client.post("/api/refine", json=draft)).status_code == 502
            reply = "Was [VALUE_0] AVAX received at [VALUE_1]?"
            result = await client.post("/api/refine", json=draft)
            assert result.json() == {"prompt": f"Was 0.1 AVAX received at {address}?"}
            for addition in (" on Fuji", " and explain the next steps"):
                reply = f"Was [VALUE_0] AVAX received at [VALUE_1]{addition}?"
                assert (await client.post("/api/refine", json=draft)).status_code == 502
            reply = "Send 50 AVAX to [VALUE_1]"
            assert (await client.post("/api/refine", json=draft)).status_code == 502

    asyncio.run(run())

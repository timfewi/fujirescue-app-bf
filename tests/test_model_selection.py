import asyncio
import json
import sys
from types import SimpleNamespace
from unittest.mock import AsyncMock

import httpx
import pytest
from pydantic import ValidationError

from api import inference
from api.inference import Model
from api.main import app, config
from api.models import Inquiry
from api.planner import request_options


def test_catalog_and_choice_are_server_controlled(monkeypatch):
    monkeypatch.setenv("OPENROUTER_API_KEY", "")
    monkeypatch.setattr(inference, "workers_ai", lambda: object())
    assert config()["model"] == Model.FLASH
    assert [m["id"] for m in config()["models"]] == [Model.FLASH, Model.GEMMA]
    monkeypatch.setenv("OPENROUTER_API_KEY", "test-key")
    assert config()["model"] == Model.GLM
    assert {m["id"] for m in config()["models"]} == set(Model)
    for params in [
        {"model": "z-ai/glm-5.4", "use_openrouter": True},
        {"model": "@cf/zai-org/glm-5.3", "use_workers_ai": True},
        {"model": Model.GEMMA, "use_openrouter": True},
        {"model": Model.GLM, "use_workers_ai": True},
        {"model": Model.FLASH, "use_workers_ai": True, "use_openrouter": True},
    ]:
        with pytest.raises(ValidationError):
            Inquiry(**params)
    assert not Inquiry(model=Model.FLASH).ai_enabled


def test_fast_openrouter_model_is_free_and_pinned():
    options = asyncio.run(request_options(Model.FAST))
    assert options["model"] == "scaledown/toolcall-fast:free"
    assert options["provider"] == {
        "only": ["scaledown"],
        "allow_fallbacks": False,
        "max_price": {"prompt": "0", "completion": "0"},
        "data_collection": "deny",
        "zdr": True,
    }
    assert "reasoning" not in options


@pytest.mark.parametrize("model", [Model.FLASH, Model.GEMMA])
def test_hosted_agent_uses_selected_model_and_checks_tools(monkeypatch, model):
    def reply(name, args):
        tool = {"name": name, "arguments": json.dumps(args)}
        return {"choices": [{"message": {"tool_calls": [{"id": "test", "function": tool}]}}]}

    binding = SimpleNamespace(
        run=AsyncMock(
            side_effect=[
                reply("guide_basics", {"answer": "Test response"}),
                reply("send_transaction", {"amount": 1}),
                {"choices": []},
            ]
        )
    )
    quota = AsyncMock()
    monkeypatch.setattr(inference, "workers_ai", lambda: binding)
    monkeypatch.setattr(inference, "reserve_call", quota)
    monkeypatch.setitem(
        sys.modules,
        "js",
        SimpleNamespace(JSON=SimpleNamespace(parse=json.loads, stringify=json.dumps)),
    )

    async def run():
        async with httpx.AsyncClient(
            transport=httpx.ASGITransport(app=app), base_url="https://test"
        ) as client:
            data = {
                "model": model,
                "question": "What is a wallet?",
                "explain_only": True,
                "history": [{"question": "0x" + "fe" * 20, "answer": "No balance info"}],
            }

            async def ask():
                return (await client.post("/api/investigate", json=data)).json()

            assert (await ask())["agent"] == "local"
            binding.run.assert_not_called()
            data["use_workers_ai"] = True
            first = await ask()
            assert first["agent"] == "workers_ai" and first["guidance"] == "Test response"
            assert binding.run.call_args.args[0] == model
            sent = binding.run.call_args.args[1]
            assert "fe" * 20 not in str(sent) and sent["tool_choice"] == "required"
            assert sent["max_tokens"] == 512
            assert (await ask())["agent"] == "fallback"
            assert (await ask())["agent"] == "fallback"
            assert quota.await_count == 3

    asyncio.run(run())

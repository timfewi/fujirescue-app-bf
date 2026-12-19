"""Server-owned model list. No client-supplied provider, price or endpoint overrides."""

import json
from enum import StrEnum

from .quota import reserve_call
from .runtime import WORKER


class Model(StrEnum):
    GLM = "z-ai/glm-5.3:free"
    FAST = "scaledown/toolcall-fast:free"
    FLASH = "@cf/zai-org/glm-4.7-flash"
    GEMMA = "@cf/google/gemma-4-26b-a4b-it"

    @property
    def workers_ai(self):
        return self in (Model.FLASH, Model.GEMMA)

    @property
    def agent(self):
        return "workers_ai" if self.workers_ai else "openrouter"


LABELS = {
    Model.GLM: ("GLM 5.3 Free", "OpenRouter · Decart"),
    Model.FAST: ("Toolcall Fast", "OpenRouter · ScaleDown"),
    Model.FLASH: ("GLM 4.7 Flash", "Cloudflare Workers AI"),
    Model.GEMMA: ("Gemma 4 26B", "Cloudflare Workers AI"),
}


def workers_ai():
    if WORKER:
        from workers import env

        return getattr(env, "AI", None)
    return None


def catalog(has_key: bool):
    hosted = workers_ai() is not None
    return [
        {"id": model, "label": label, "provider": provider, "agent": model.agent}
        for model, (label, provider) in LABELS.items()
        if (hosted if model.workers_ai else has_key)
    ]


async def run_worker(model: Model, messages: list[dict], tools: list[dict] | None = None):
    """Use only the deployed Worker binding and strictly bound the size of each call."""
    binding = workers_ai()
    if not model.workers_ai or binding is None:
        raise ValueError("Workers AI unavailable")
    payload = {
        "messages": messages,
        "max_tokens": 512,
        "chat_template_kwargs": {"enable_thinking": False},
    }
    if tools:
        payload.update(tools=tools, tool_choice="required")
    encoded = json.dumps(payload, ensure_ascii=False)
    if len(encoded.encode()) > 14000:
        raise ValueError("Model input too large")
    await reserve_call()
    try:
        # Use plain JS objects, including nested tool schemas, across the Python binding.
        from js import JSON

        result = await binding.run(model.value, JSON.parse(encoded))
        # workers-py wraps responses in JsDict. Serializing that proxy in JS loses its fields.
        return result["choices"][0]["message"]
    except Exception as exc:
        raise ValueError("Workers AI request failed") from exc

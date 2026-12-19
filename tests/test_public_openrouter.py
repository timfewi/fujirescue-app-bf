import sys
from types import SimpleNamespace

from api import runtime
from api.main import config


def test_worker_offers_openrouter_without_an_invite(monkeypatch):
    env = SimpleNamespace()
    monkeypatch.setitem(sys.modules, "workers", SimpleNamespace(env=env))
    monkeypatch.setattr(runtime, "WORKER", True)
    assert config()["openrouter"] is False
    env.OPENROUTER_API_KEY = "server-only"
    public = config()
    assert public["openrouter"] is True
    assert "server-only" not in str(public)
    assert set(public) == {"openrouter", "models", "model", "guestbook"}
    assert public["models"]
    for entry in public["models"]:
        assert set(entry) == {"id", "label", "provider", "agent"}

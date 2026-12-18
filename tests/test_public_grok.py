import sys
from types import SimpleNamespace

from api import runtime
from api.main import config


def test_worker_offers_grok_without_an_invite(monkeypatch):
    env = SimpleNamespace()
    monkeypatch.setitem(sys.modules, "workers", SimpleNamespace(env=env))
    monkeypatch.setattr(runtime, "WORKER", True)
    assert config()["grok"] is False
    env.XAI_API_KEY = "server-only"
    public = config()
    assert public["grok"] is True
    assert "server-only" not in str(public)

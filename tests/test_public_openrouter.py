import sys
from types import SimpleNamespace

from api import runtime
from api.main import config


def test_old_credentials_and_bindings_cannot_enable_hosted_models(monkeypatch):
    env = SimpleNamespace(AI=object(), OPENROUTER_API_KEY="server-only")
    monkeypatch.setitem(sys.modules, "workers", SimpleNamespace(env=env))
    monkeypatch.setattr(runtime, "WORKER", True)
    monkeypatch.setenv("OPENROUTER_API_KEY", "server-only")
    public = config()
    assert public["openrouter"] is False
    assert public["models"] == []
    assert public["model"] == ""
    assert "server-only" not in str(public)

import asyncio
import sqlite3
import sys
from contextlib import closing
from types import SimpleNamespace
from unittest.mock import AsyncMock

import pytest

from api import quota


def test_minute_and_daily_limits_survive_restart(tmp_path):
    path = tmp_path / "workshops.sqlite"
    with closing(sqlite3.connect(path)) as db:
        db.execute(quota.CREATE_CALLS)
        for _ in range(20):
            assert db.execute(quota.RESERVE_CALL, (0, -86400, -60)).rowcount == 1
        assert db.execute(quota.RESERVE_CALL, (59, -86341, -1)).rowcount == 0
        assert db.execute(quota.RESERVE_CALL, (60, -86340, 0)).rowcount == 1
        for n in range(29):
            now = (n + 2) * 60
            assert db.execute(quota.RESERVE_CALL, (now, now - 86400, now - 60)).rowcount == 1
        db.commit()

    with closing(sqlite3.connect(path)) as db:
        db.execute(quota.CREATE_CALLS)
        assert db.execute(quota.RESERVE_CALL, (60000, -26400, 59940)).rowcount == 0
        assert db.execute("SELECT COUNT(*) FROM model_calls").fetchone() == (50,)
        assert db.execute(quota.RESERVE_CALL, (86400, 0, 86340)).rowcount == 1


def test_approval_is_required_per_call_and_fails_closed(monkeypatch):
    reserve = AsyncMock(side_effect=[True, False, RuntimeError("offline"), None])
    service = SimpleNamespace(reserve_call=reserve)
    env = SimpleNamespace(WORKSHOPS=SimpleNamespace(getByName=lambda _: service))
    monkeypatch.setitem(sys.modules, "workers", SimpleNamespace(env=env))
    monkeypatch.setattr(quota, "WORKER", True)
    asyncio.run(quota.reserve_call())
    for _ in range(3):
        with pytest.raises(ValueError, match="OpenRouter quota"):
            asyncio.run(quota.reserve_call())
    assert reserve.await_count == 4

"""Regenerate the browser samples with python -m tests.test_offline_demos."""

import asyncio
import json
from pathlib import Path

from api.agent import investigate
from api.fixture import BOOK, Demo
from api.models import Inquiry

SAMPLES = Path(__file__).resolve().parents[1] / "web/src/demoResults.json"


async def samples():
    results = []
    for code, tx_hash in [
        ("ALP-42", None),
        (None, "0x" + "22" * 32),
        ("ECHO-09", None),
        ("GAP-10", None),
        ("ALP-42", "0x" + "66" * 32),
        (None, "0x" + "55" * 32),
    ]:
        query = Inquiry(mode="demo", guestbook=BOOK, code=code, tx_hash=tx_hash)
        result = await investigate(query, Demo(interrupted=code == "GAP-10"), None)
        results.append(result.model_dump(mode="json"))
    return results


def test_browser_samples_match_the_demo_chain():
    assert json.loads(SAMPLES.read_text(encoding="utf-8")) == asyncio.run(samples())


if __name__ == "__main__":
    SAMPLES.write_text(json.dumps(asyncio.run(samples()), indent=2) + "\n", encoding="utf-8")

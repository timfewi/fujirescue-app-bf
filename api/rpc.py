"""Public, read-only Fuji transport. No client-controlled RPC addresses."""

import math
import time
from itertools import count
from typing import Any, Protocol

import httpx

URL = "https://api.avax-test.network/ext/bc/C/rpc"
CHAIN_ID = 43113
METHODS = frozenset(
    {
        "eth_chainId",
        "eth_blockNumber",
        "eth_getLogs",
        "eth_call",
        "eth_getBlockByNumber",
        "eth_getTransactionReceipt",
        "eth_getTransactionByHash",
    }
)


class Unavailable(Exception):
    pass


class RateLimited(Unavailable):
    def __init__(self, seconds: int):
        self.seconds = seconds


class Reader(Protocol):
    async def call(self, method: str, *params: Any) -> Any: ...


class Fuji:
    blocked_until = 0.0

    def __init__(self, client: httpx.AsyncClient):
        self.client = client
        self.ids = count(1)

    async def call(self, method: str, *params: Any) -> Any:
        if method not in METHODS:
            raise ValueError("Unsupported read")
        remaining = self.blocked_until - time.monotonic()
        if remaining > 0:
            raise RateLimited(math.ceil(remaining))
        request_id = next(self.ids)
        payload = {"jsonrpc": "2.0", "id": request_id, "method": method, "params": params}
        try:
            response = await self.client.post(URL, json=payload, timeout=5)
            if response.status_code == 429:
                retry = response.headers.get("retry-after", "")
                seconds = max(1, int(retry)) if retry.isdecimal() else 60
                Fuji.blocked_until = time.monotonic() + seconds
                raise RateLimited(seconds)
            response.raise_for_status()
            body = response.json()
            if not isinstance(body, dict) or body.get("id") != request_id or "error" in body:
                raise Unavailable()
            return body["result"]
        except (httpx.HTTPError, ValueError, KeyError) as error:
            raise Unavailable() from error

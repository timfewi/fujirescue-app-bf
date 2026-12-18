"""Public, read-only Fuji transport. No client-controlled RPC addresses."""

import math
import re
import time
from itertools import count
from typing import Any, Protocol

import httpx

URL = "https://api.avax-test.network/ext/bc/C/rpc"
CHAIN_ID = 43113
HASH = r"^0x[a-fA-F0-9]{64}$"
ADDRESS = r"^0x[a-fA-F0-9]{40}$"
METHODS = frozenset(
    {
        "eth_chainId",
        "eth_blockNumber",
        "eth_getBalance",
        "eth_getCode",
        "eth_gasPrice",
        "eth_estimateGas",
        "eth_getLogs",
        "eth_call",
        "eth_getBlockByNumber",
        "eth_getTransactionReceipt",
        "eth_getTransactionByHash",
    }
)


class Unavailable(Exception):
    pass


def checked(value, pattern: str) -> str:
    if not isinstance(value, str) or not re.fullmatch(pattern, value):
        raise Unavailable()
    return value.lower()


def quantity(value) -> int:
    return int(checked(value, r"0x(?:0|[1-9a-fA-F][0-9a-fA-F]{0,63})"), 16)


class RpcError(Unavailable):
    """Keep revert data for local decoding. Never relay arbitrary RPC messages."""

    def __init__(self, code: int, message: str, data: Any = None):
        self.code, self.message, self.data = code, message, data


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
                seconds = max(1, int(retry)) if retry.isdecimal() and len(retry) <= 9 else 60
                Fuji.blocked_until = time.monotonic() + seconds
                raise RateLimited(seconds)
            response.raise_for_status()
            body = response.json()
            if not isinstance(body, dict) or body.get("id") != request_id:
                raise Unavailable()
            if "error" in body:
                error = body["error"]
                if (
                    not isinstance(error, dict)
                    or not isinstance(error.get("code"), int)
                    or not isinstance(error.get("message"), str)
                    or "result" in body
                ):
                    raise Unavailable()
                if error["code"] == 429:
                    Fuji.blocked_until = time.monotonic() + 60
                    raise RateLimited(60)
                raise RpcError(error["code"], error["message"], error.get("data"))
            return body["result"]
        except (httpx.HTTPError, ValueError, KeyError) as error:
            raise Unavailable() from error

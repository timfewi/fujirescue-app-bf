import asyncio

import httpx
import pytest

from api import contracts
from api.main import app
from api.rpc import METHODS, RpcError, Unavailable

ACCOUNT = "0x" + "11" * 20
BOOK = "0x" + "22" * 20
TX = "0x" + "33" * 32
BLOCK = "0x" + "44" * 32
RUNTIME = "0x1234"
DEPLOY = {"kind": "deploy", "sender": ACCOUNT}
POST = {"kind": "sign", "sender": ACCOUNT, "message": " ALP-42\n"}


class Reader:
    def __init__(self):
        shared = {"from": ACCOUNT, "to": None, "blockNumber": "0x5", "blockHash": BLOCK}
        self.responses = {
            "eth_chainId": hex(43113),
            "eth_getTransactionByHash": {
                **shared,
                "hash": TX,
                "input": contracts.CREATION,
                "value": "0x0",
                "chainId": hex(43113),
            },
            "eth_getTransactionReceipt": {
                **shared,
                "transactionHash": TX,
                "status": "0x1",
                "contractAddress": BOOK,
            },
            "eth_getBlockByNumber": {"number": "0x5", "hash": BLOCK},
            "eth_blockNumber": "0x6",
            "eth_getCode": RUNTIME,
            "total": "0x" + "0" * 63 + "1",
            "eth_getBalance": hex(10**18),
            "eth_call": "0x",
            "eth_estimateGas": hex(100000),
            "eth_gasPrice": hex(10**9),
        }
        self.calls = []

    async def call(self, method, *params):
        assert method in METHODS
        self.calls.append((method, *params))
        if method == "eth_call" and params[0]["data"] == contracts.TOTAL:
            method = "total"
        result = self.responses[method]
        if isinstance(result, Exception):
            raise result
        return result


@pytest.fixture
def reader(monkeypatch):
    example = Reader()
    monkeypatch.setenv("FUJI_GUESTBOOK_ADDRESS", BOOK)
    monkeypatch.setitem(contracts.ARTIFACT, "runtimeHash", contracts.code_hash(RUNTIME))
    monkeypatch.setattr(contracts, "Fuji", lambda _: example)
    return example


@pytest.fixture
def api():
    def request(endpoint, **fields):
        async def send():
            async with httpx.AsyncClient(
                transport=httpx.ASGITransport(app=app), base_url="http://test/api/contracts/"
            ) as client:
                if fields:
                    return await client.post(endpoint, json=fields)
                return await client.get(endpoint)

        return asyncio.run(send())

    return request


def test_readiness(reader, api):
    data = api("readiness").json()
    assert data["status"] == "ready" and data["address"] == BOOK and data["total"] == "1"
    assert reader.calls == [
        ("eth_chainId",),
        ("eth_blockNumber",),
        ("eth_getCode", BOOK, "0x6"),
        ("eth_call", {"to": BOOK, "data": contracts.TOTAL}, "0x6"),
    ]


@pytest.mark.parametrize(
    ("key", "value", "state"),
    [
        ("eth_chainId", "0x1", "misconfigured"),
        ("eth_chainId", Unavailable(), "unavailable"),
        ("eth_getCode", "0x", "misconfigured"),
        ("eth_getCode", "0xabcd", "misconfigured"),
        ("eth_getCode", None, "unavailable"),
        ("total", "0x0", "unavailable"),
        ("total", Unavailable(), "unavailable"),
    ],
)
def test_readiness_stops_at_first_problem(reader, key, value, state):
    reader.responses[key] = value
    assert asyncio.run(contracts.check(reader)).status == state
    assert reader.calls[-1][0] == ("eth_call" if key == "total" else key)


@pytest.mark.parametrize("address", ["", "invalid", "0x" + "00" * 20])
def test_configured_target_required(reader, monkeypatch, address):
    monkeypatch.setenv("FUJI_GUESTBOOK_ADDRESS", address)
    assert asyncio.run(contracts.check(reader)).status == "misconfigured"
    assert reader.calls == [("eth_chainId",)]


@pytest.mark.parametrize("request_body", [POST, DEPLOY, {**POST, "deployment_hash": TX}])
def test_exact_simulation(reader, api, request_body):
    tx = {"from": ACCOUNT, "value": "0x0"}
    if request_body["kind"] == "deploy":
        reader.responses["eth_call"] = RUNTIME
        tx["data"] = contracts.CREATION
    else:
        tx.update(to=BOOK, data=contracts.sign_data(POST["message"]))
    result = api("simulate", **request_body)
    assert result.status_code == 200
    assert result.json()["data_hash"] == contracts.code_hash(tx["data"])
    if request_body["kind"] == "deploy":
        assert "address" not in result.json()
    assert result.json()["gas_price"] == "1000000000"
    assert result.json()["balance"] == str(10**18)
    assert reader.calls[-4:] == [
        ("eth_getBalance", ACCOUNT, "0x6"),
        ("eth_call", tx, "0x6"),
        ("eth_estimateGas", tx, "0x6"),
        ("eth_gasPrice",),
    ]


@pytest.mark.parametrize(
    ("method", "response", "error"),
    [
        ("eth_call", "0x01", "unavailable"),
        ("eth_call", RpcError(3, "reverted", contracts.INVALID_LENGTH), "InvalidMessageLength"),
        ("eth_call", RpcError(3, "untrusted"), "unknown"),
        ("eth_chainId", "0xa86a", "Network"),
        ("eth_getBalance", "0x0", "Insufficient"),
        ("eth_getBalance", "0x1", "Insufficient"),
        ("eth_gasPrice", "0x0", "unavailable"),
        ("eth_estimateGas", None, "unavailable"),
        ("eth_estimateGas", "0x0", "unavailable"),
    ],
)
def test_no_preview_if_unproven(reader, api, method, response, error):
    reader.responses[method] = response
    result = api("simulate", **POST)
    assert result.status_code in (422, 503)
    assert error in result.json()["detail"]


def test_rejects_altered_creation(reader, api, monkeypatch):
    monkeypatch.setattr(contracts, "CREATION", "0x1234")
    assert api("simulate", **DEPLOY).status_code == 422
    assert reader.calls == [("eth_chainId",)]


@pytest.mark.parametrize(
    "extra",
    [
        {"message": "🎈" * 71},
        {"message": ""},
        {"data": "0x"},
        {"to": BOOK},
        {"value": "0x1"},
        {"kind": "approve"},
    ],
)
def test_input_limits(reader, api, extra):
    assert api("simulate", **{**POST, **extra}).status_code == 422
    assert not reader.calls


@pytest.mark.parametrize(
    ("key", "change", "state"),
    [
        ("eth_getTransactionByHash", {"input": "0x"}, "unresolved"),
        ("eth_getTransactionByHash", {"from": BOOK}, "unresolved"),
        ("eth_getTransactionByHash", {"value": "0x1"}, "unresolved"),
        ("eth_getTransactionByHash", {"chainId": "0x1"}, "unresolved"),
        ("eth_getTransactionByHash", {"to": ACCOUNT}, "unresolved"),
        ("eth_getTransactionReceipt", {"contractAddress": None}, "unresolved"),
        ("eth_getTransactionReceipt", {"status": "0x0"}, "reverted"),
        ("eth_getTransactionReceipt", {"status": "0x1"}, "ready"),
        ("eth_getBlockByNumber", {"hash": TX}, "unresolved"),
    ],
)
def test_verify_creation(reader, api, key, change, state):
    reader.responses[key].update(change)
    result = api("verify", hash=TX, sender=ACCOUNT).json()
    assert result["status"] == state
    if state == "ready":
        assert result["block"] == 5 and result["address"] == BOOK
    else:
        assert "address" not in result


def test_missing_receipt_and_mismatched_runtime(reader, api):
    def verify():
        return api("verify", hash=TX, sender=ACCOUNT).json()["status"]

    reader.responses["eth_getCode"] = "0xdead"
    assert verify() == "unresolved"
    reader.responses["eth_getTransactionReceipt"] = None
    assert verify() == "unresolved"
    reader.responses["eth_getTransactionByHash"].update(blockNumber=None, blockHash=None)
    assert verify() == "pending"


def test_workshop_preflight_runs_a_fixed_sample_without_a_wallet_preview(reader, api):
    data = api("preflight", sender=ACCOUNT).json()
    assert data == {"setup": "ready", "block": 6, "fee": str(100000 * 10**9)}
    assert reader.calls[-2][1]["data"] == contracts.sign_data("Hello Fuji")
    assert api("preflight", sender=ACCOUNT, message="other").status_code == 422


@pytest.mark.parametrize(
    ("method", "response", "expected"),
    [
        ("eth_chainId", "0x1", "unavailable"),
        ("eth_getCode", "0x", "contract"),
        ("eth_getCode", "0xfefe", "contract"),
        ("total", "0x1", "unavailable"),
        ("eth_getBalance", "0x0", "gas"),
        ("eth_getBalance", "0x1", "gas"),
        ("eth_getBalance", Unavailable(), "unavailable"),
        ("eth_estimateGas", RpcError(3, "bad input"), "unavailable"),
    ],
)
def test_workshop_preflight_never_guesses(reader, api, method, response, expected):
    reader.responses[method] = response
    assert api("preflight", sender=ACCOUNT).json() == {"setup": expected}

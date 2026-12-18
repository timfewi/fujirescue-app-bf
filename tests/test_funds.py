"""Offline Fuji RPC and indexed discovery regressions."""

import asyncio
import json
import time

import httpx
import pytest
from pydantic import ValidationError

from api.funds import FUJI_USDC, TRANSFER, balances, transfer
from api.funds_index import INDEX, discover
from api.funds_models import BalanceQuery, TransferQuery
from api.rpc import URL, Fuji, RateLimited, RpcError, Unavailable

ALICE = "0x" + "aa" * 20
BOB = "0x" + "bb" * 20
TOKEN = FUJI_USDC.address.lower()
OTHER = "0x" + "ef" * 20
TX = "0x" + "de" * 32
BLOCK = "0x" + "01" * 32
QUERY = BalanceQuery(address=BOB)


@pytest.fixture(autouse=True)
def config(monkeypatch):
    monkeypatch.delenv("FUJI_TOKENS", raising=False)


def word(number):
    return f"0x{number:064x}"


class Rpc:
    def __init__(self, **changes):
        self.calls = []
        self.answers = {
            "eth_chainId": "0xa869",
            "eth_blockNumber": "0x20",
            "eth_getBalance": "0x0",
            "eth_call": word(3_000_001),
            **changes,
        }

    async def call(self, method, *params):
        self.calls.append((method, *params))
        answer = self.answers[method]
        if isinstance(answer, Exception):
            raise answer
        return answer


def test_same_block_native_and_token():
    reader = Rpc()
    result = asyncio.run(balances(reader, QUERY))
    assert result.address == BOB and result.chain_id == 43113 and result.block == 32
    assert result.state == "ok"
    assert [entry.amount for entry in result.assets] == ["0", "3.000001"]
    assert reader.calls[2:] == [
        ("eth_getBalance", BOB, "0x20"),
        ("eth_call", {"to": TOKEN, "data": "0x70a08231" + BOB[2:].zfill(64)}, "0x20"),
    ]


def test_exact_large_values():
    value = 2**256 - 1
    result = asyncio.run(balances(Rpc(eth_getBalance=hex(value), eth_call=word(value)), QUERY))
    for entry in result.assets:
        assert entry.amount.replace(".", "") == str(value)
        assert len(entry.amount.split(".")[1]) == entry.decimals


@pytest.mark.parametrize(
    ("response", "state"),
    [
        ("0x", "unsupported"),
        ("0x0", "unavailable"),
        (None, "unavailable"),
        (Unavailable(), "unavailable"),
    ],
)
def test_partial_token_failure(response, state):
    result = asyncio.run(balances(Rpc(eth_call=response), QUERY))
    assert result.state == "partial"
    assert result.assets[0].amount == "0"
    assert result.assets[1].amount is None and result.assets[1].state == state


def test_native_failure_token_read_and_rate_limit():
    result = asyncio.run(balances(Rpc(eth_getBalance=Unavailable()), QUERY))
    assert result.assets[0].amount is None and result.assets[1].amount == "3.000001"
    reader = Rpc(eth_getBalance=RateLimited(8))
    result = asyncio.run(balances(reader, QUERY))
    assert result.state == "limited" and result.retry_after == 8
    assert all(item.amount is None for item in result.assets)
    assert reader.calls[-1][0] == "eth_getBalance"


def test_invalid_config_and_nonstandard_decimals(monkeypatch):
    token = {"address": TOKEN, "symbol": "LAB", "decimals": 0}
    monkeypatch.setenv("FUJI_TOKENS", json.dumps([token]))
    assert asyncio.run(balances(Rpc(), QUERY)).assets[1].amount == "3000001"
    monkeypatch.setenv("FUJI_TOKENS", json.dumps([token, token]))
    result = asyncio.run(balances(Rpc(), QUERY))
    assert result.state == "config_error" and len(result.assets) == 1


@pytest.mark.parametrize("address", ["0xabc", TX, "https://example.com", BOB + "?query"])
def test_address_validation(address):
    with pytest.raises(ValidationError):
        BalanceQuery(address=address)


@pytest.mark.parametrize(
    "changes",
    [{"asset": "USDC"}, {"amount": 1.0}, {"amount": "-1"}, {"amount": "1e2"}, {"rpc": "x"}],
)
def test_transfer_validation(changes):
    with pytest.raises(ValidationError):
        TransferQuery(address=BOB, tx_hash=TX, **changes)


def test_wrong_chain_never_sends_input():
    reader = Rpc(eth_chainId="0xa86a")
    assert asyncio.run(balances(reader, QUERY)).state == "network_mismatch"
    assert (
        asyncio.run(transfer(reader, TransferQuery(address=BOB, tx_hash=TX))).state
        == "network_mismatch"
    )
    assert reader.calls == [("eth_chainId",)] * 2


def test_fixed_rpc_allowlist_reverts_and_retry(monkeypatch):
    monkeypatch.setattr(Fuji, "blocked_until", 0.0)
    calls = []

    def respond(request):
        assert str(request.url) == URL
        calls.append(json.loads(request.content)["method"])
        if len(calls) == 1:
            return httpx.Response(
                200, json={"id": 1, "error": {"code": 3, "message": "revert", "data": "0xdead"}}
            )
        return httpx.Response(429, headers={"Retry-After": "30"})

    async def check():
        async with httpx.AsyncClient(transport=httpx.MockTransport(respond)) as client:
            reader = Fuji(client)
            with pytest.raises(ValueError):
                await reader.call("eth_sendTransaction")
            with pytest.raises(RpcError) as error:
                await reader.call("eth_call")
            assert error.value.data == "0xdead"
            with pytest.raises(RateLimited):
                await reader.call("eth_getBalance")
            with pytest.raises(RateLimited):
                await reader.call("eth_chainId")

    asyncio.run(check())
    assert calls == ["eth_call", "eth_getBalance"]


def event(asset=TOKEN, recipient=BOB, amount=3_000_000, **changes):
    return {
        "address": asset,
        "topics": [TRANSFER, word(int(ALICE, 16)), word(int(recipient, 16))],
        "data": word(amount),
        "transactionHash": TX,
        "blockNumber": "0x10",
        "blockHash": BLOCK,
        **changes,
    }


def check(events=(), *, value=0, to=TOKEN, receipt=None, chain="0xa869", **changes):
    common = {"from": ALICE, "to": to, "blockNumber": "0x10", "blockHash": BLOCK}
    reader = Rpc(
        eth_getTransactionByHash={**common, "hash": TX, "value": hex(value), "chainId": chain},
        eth_getTransactionReceipt={
            **common,
            "transactionHash": TX,
            "status": "0x1",
            "logs": list(events),
            **(receipt or {}),
        },
        eth_getBlockByNumber={"number": "0x10", "hash": BLOCK},
    )
    query = TransferQuery(
        **{"address": BOB, "tx_hash": TX, "asset": TOKEN, "amount": "3", **changes}
    )
    return asyncio.run(transfer(reader, query))


def test_transfer_uses_matching_event_instead_of_destination():
    result = check([event(OTHER), event(recipient=OTHER), event()], amount="3.0000000")
    assert result.state == "matched" and result.success
    assert result.block == 16 and result.destination == TOKEN
    assert result.movements[-1].recipient == BOB
    assert result.movements[0].symbol is None and result.movements[0].amount == "3000000"


@pytest.mark.parametrize(
    ("events", "options", "state"),
    [
        ([event(OTHER)], {}, "wrong_asset"),
        ([event(OTHER)], {"asset": OTHER}, "unsupported_asset"),
        ([event(OTHER), event(recipient=OTHER)], {}, "wrong_recipient"),
        ([event(amount=2_000_000), event(amount=1_000_000)], {}, "wrong_amount"),
        ([event()], {"amount": "3.0000001"}, "invalid_amount"),
        ([event()], {"amount": None}, "observed"),
        ([event()], {"receipt": {"status": "0x0"}}, "reverted"),
        ([event()], {"receipt": {"from": OTHER}}, "unknown"),
        ([event()], {"chain": "0xa86a"}, "unknown"),
        ([event()], {"receipt": {"blockHash": TX}}, "unknown"),
        ([event(removed=True)], {}, "rpc_error"),
        ([event(transactionHash=BLOCK)], {}, "rpc_error"),
        ([event(data="0x1")], {}, "rpc_error"),
        ([], {"to": BOB}, "unknown"),
        ([], {"asset": "AVAX"}, "unknown"),  # no internal transfer inference
        ([], {"asset": "AVAX", "value": 3 * 10**18, "to": BOB}, "matched"),
        ([], {"asset": "AVAX", "value": 3 * 10**18}, "wrong_recipient"),
        ([], {"asset": "AVAX", "value": 3 * 10**18 + 1, "to": BOB}, "wrong_amount"),
    ],
)
def test_transfer_verdicts(events, options, state):
    assert check(events, **options).state == state


@pytest.mark.parametrize(
    ("tx", "state"), [(None, "unknown"), ({"hash": TX, "blockNumber": None}, "pending")]
)
def test_missing_receipt(tx, state):
    reader = Rpc(eth_getTransactionByHash=tx, eth_getTransactionReceipt=None)
    result = asyncio.run(transfer(reader, TransferQuery(address=BOB, tx_hash=TX)))
    assert result.state == state and result.success is None


def indexed(responses):
    calls = []

    def respond(request):
        assert str(request.url).startswith(f"{INDEX}/{BOB}/")
        calls.append(request)
        page = responses[len(calls) - 1]
        return httpx.Response(page) if isinstance(page, int) else httpx.Response(200, json=page)

    async def execute():
        async with httpx.AsyncClient(transport=httpx.MockTransport(respond)) as client:
            return await discover(client, QUERY)

    return asyncio.run(execute()), calls


def test_empty_index():
    result, calls = indexed([{"erc20TokenBalances": []}, {"transactions": []}])
    assert result.state == "ok" and not result.activity and not result.tokens
    assert len(calls) == result.pages == 2


def test_receipt_leads_include_reverts_and_zero_value_calls_without_claiming_transfers():
    tx = {
        "chainId": "43113",
        "txHash": TX,
        "blockTimestamp": int(time.time()),
        "blockNumber": "15",
        "txStatus": "1",
        "from": {"address": BOB},
        "to": {"address": ALICE},
        "value": "0",
    }
    rows = [
        tx,
        tx,
        {**tx, "txHash": BLOCK, "txStatus": "0", "value": "123"},
        {**tx, "txHash": "0x" + "ee" * 32, "from": {"address": OTHER}},
    ]
    result, _ = indexed(
        [{"erc20TokenBalances": []}, {"transactions": [{"nativeTransaction": t} for t in rows]}]
    )
    assert result.state == "ok" and not result.activity
    assert [row.tx_hash for row in result.transactions] == [TX, BLOCK]


def test_index_pagination_deduplication_untrusted_text_and_stale_activity():
    token = {"chainId": "43113", "address": TOKEN, "symbol": "<b>claim</b>"}
    tx = {
        "chainId": "43113",
        "txHash": TX,
        "blockTimestamp": int(time.time()) - 90_000,
        "blockNumber": "15",
        "txStatus": "1",
        "from": {"address": ALICE},
        "to": {"address": BOB},
        "value": "1",
    }
    move = {**tx, "logIndex": 0, "erc20Token": {**token, "decimals": 6}}
    row = {"nativeTransaction": tx, "erc20Transfers": [move, move]}
    result, calls = indexed(
        [
            {"erc20TokenBalances": [token], "nextPageToken": "token1"},
            {"erc20TokenBalances": [token], "nextPageToken": "token2"},
            {"transactions": [row], "nextPageToken": "tx1"},
            {"transactions": [row]},
        ]
    )
    assert result.pages == len(calls) == 4 and result.state == "ok"
    assert (
        calls[1].url.params["pageToken"] == "token1" and calls[3].url.params["pageToken"] == "tx1"
    )
    assert result.truncated and result.stale
    assert len(result.tokens) == 1 and result.tokens[0].symbol == token["symbol"]
    assert [row.amount for row in result.activity] == ["0.000000000000000001", "0.000001"]


@pytest.mark.parametrize(
    ("response", "state"),
    [
        (429, "limited"),
        (503, "unavailable"),
        ({}, "unavailable"),
        ({"erc20TokenBalances": [{"chainId": "43114"}]}, "unavailable"),
    ],
)
def test_index_failure_is_distinct_from_empty(response, state):
    result, calls = indexed([response])
    assert len(calls) == 1 and result.state == state
    assert result.pages == 0 and not result.tokens

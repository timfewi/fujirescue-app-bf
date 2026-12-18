import asyncio

import pytest
from pydantic import ValidationError

from api.agent import investigate
from api.chain import Inspector, windows
from api.fixture import BOOK, CASES, HEAD, OTHER, TIME, WALLET, Demo, signed_log
from api.models import Inquiry
from api.rpc import Unavailable

TX, WRONG, DUP1, DUP2, FAILED, *_ = CASES


def check(reader=None, **fields):
    query = Inquiry(mode="demo", **{"guestbook": BOOK, **fields})
    return asyncio.run(investigate(query, reader or Demo(), None))


@pytest.mark.parametrize(
    ("fields", "expected"),
    [
        ({"tx_hash": TX}, "needs_code"),
        ({"tx_hash": TX, "guestbook": None}, "confirmed"),
        ({"tx_hash": TX, "code": "OTHER-01"}, "wrong_code"),
        ({"tx_hash": TX, "signer": OTHER}, "wrong_signer"),
        ({"tx_hash": WRONG}, "wrong_contract"),
        ({"tx_hash": FAILED}, "reverted"),
        ({"tx_hash": "0x" + "0a" * 32}, "unknown"),
        ({"code": "ECHO-09"}, "ambiguous"),
        ({"code": "ALP-42", "signer": OTHER}, "not_found"),
        ({"code": "ALP-42", "guestbook": None}, "needs_contract"),
        ({"question": "Can you help me?"}, "needs_input"),
        ({"question": "Where is my entry ALP-42?"}, "verified"),
        ({"question": "Check " + TX}, "needs_code"),
        ({"code": "Missing"}, "not_found"),
        ({"code": "alp-42"}, "not_found"),
    ],
)
def test_outcomes(fields, expected):
    result = check(**fields)
    assert result.state == expected
    assert result.agent == "local"
    if result.receipt:
        assert result.receipt.signed == (expected == "verified")


def test_time_index():
    result = check(code="ALP-42", signer=WALLET)
    assert result.scan.total == result.scan.completed == 1
    assert result.scan.first == HEAD - 1999
    assert result.receipt.tx_hash == TX
    assert result.receipt.timestamp == TIME + CASES[TX][0]
    assert set(check(code="ECHO-09").candidates) == {DUP1, DUP2}


def test_missing_window_cannot_report_success_or_absence():
    result = check(Demo(interrupted=True), code="ALP-42")
    assert result.state == "partial"
    assert result.receipt is None
    assert result.scan.completed == 0


@pytest.mark.parametrize("head", [0, 1, 98, 99, 100, 101, 1999, 2000, 2001, 62859629])
def test_range_bounds(head):
    ranges = list(windows(head))
    assert 1 <= len(ranges) <= 20
    assert all(1 <= hi - lo + 1 <= 100 for lo, hi in ranges)
    assert [b for lo, hi in reversed(ranges) for b in range(lo, hi + 1)] == list(
        range(max(0, head - 1999), head + 1)
    )


class Modified(Demo):
    def __init__(self, change):
        super().__init__()
        self.change = change

    async def call(self, method, *params):
        return self.change(method, await super().call(method, *params))


@pytest.mark.parametrize(
    ("amend", "state"),
    [
        ({"logs": []}, "missing_event"),
        ({"transactionHash": WRONG}, "rpc_error"),
        ({"status": "0x2"}, "rpc_error"),
        ({"from": OTHER}, "unverified"),
        ({"blockHash": WRONG}, "unverified"),
        ({"logs": [signed_log(WRONG, 7864, "ALP-42")]}, "unverified"),
        ({"logs": [dict(signed_log(TX, 7864, "ALP-42"), removed=True)]}, "missing_event"),
        ({"logs": [dict(signed_log(TX, 7864, "ALP-42"), data="0xdead")]}, "rpc_error"),
    ],
)
def test_untrusted_receipts(amend, state):
    reader = Modified(
        lambda method, r: {**r, **amend} if method == "eth_getTransactionReceipt" else r
    )
    result = check(reader, tx_hash=TX)
    assert result.state == state
    assert not result.receipt or not result.receipt.signed


def test_logs_missing_despite_entry():
    reader = Modified(lambda method, r: [] if method == "eth_getLogs" else r)
    assert check(reader, code="ALP-42").state == "unverified"


def test_pending():
    def reply(method, r):
        if method == "eth_getTransactionReceipt":
            return None
        if method == "eth_getTransactionByHash":
            return {"hash": TX, "blockNumber": None}
        return r

    assert check(Modified(reply), tx_hash=TX).state == "pending"


def test_refuse_mainnet():
    reader = Modified(lambda method, r: "0xa86a" if method == "eth_chainId" else r)
    assert check(reader, tx_hash=TX).state == "network_mismatch"


def test_bad_chain_response():
    class Down:
        async def call(self, *_):
            raise Unavailable()

    assert check(Down(), tx_hash=TX).state == "rpc_error"


def test_short_page_looks_at_right_address():
    result = asyncio.run(
        Inspector(Demo(), Inquiry(guestbook=OTHER, code="ALP-42")).perform("find_entry")
    )
    assert result.state == "unsupported"


@pytest.mark.parametrize(
    "fields",
    [
        {"tx_hash": "0x12"},
        {"guestbook": "https://example.com"},
        {"code": "🔥" * 71},
        {"question": TX + " " + WRONG},
        {"signer": TX},
        {"url": "bad"},
        {"code": ""},
    ],
)
def test_invalid_request(fields):
    with pytest.raises(ValidationError):
        Inquiry(**fields)


def test_visual_steps_are_the_actual_binary_search():
    path = check(code="ALP-42").path
    assert path.ranges[0] == (6001, 6100)
    assert path.ranges[-1] == (7901, 8000)
    assert [s.pivot for s in path.probes] == [9, 14, 17, 18]
    assert [s.right - s.left + 1 for s in path.probes] == [10, 5, 2, 1]
    assert path.selected == path.read == [18]
    assert path.blocks == [7864]
    assert path.gap is None
    assert check(tx_hash=TX).path is None


def test_visual_steps_for_branch_and_failure():
    result = check(code="ECHO-09")
    assert result.path.blocks == [7980, 7179]
    assert result.path.selected == [11, 19]
    assert result.path.read == [19, 11]
    assert result.candidates == [DUP1, DUP2]
    gap = check(Demo(interrupted=True), code="GAP-10").path
    assert gap.gap == 18 and gap.read == [] and gap.blocks == []


def test_green_receipts_do_not_prove_the_same_task():
    other_tx = next(tx for tx, (_, msg, _, _) in CASES.items() if msg == "Hello Vienna")
    correct = check(tx_hash=TX, code="ALP-42", signer=WALLET)
    wrong = check(tx_hash=other_tx, code="ALP-42", signer=WALLET)
    assert correct.receipt.success and wrong.receipt.success
    assert correct.state == "verified"
    assert wrong.state == "wrong_code"
    assert wrong.expected_message == "ALP-42"
    assert wrong.receipt.message == "Hello Vienna"
    assert wrong.expected_contract == correct.receipt.target == wrong.receipt.target
    assert check(tx_hash=TX, code=" ALP-42 ").state == "wrong_code"
    assert check(tx_hash=TX).next_step == "ask_code"


@pytest.mark.parametrize("field", ["status", "logs", "blockHash", "from", "to"])
def test_incomplete_receipt_cannot_confirm(field):
    def remove(method, data):
        if method == "eth_getTransactionReceipt":
            data.pop(field)
        return data

    result = check(Modified(remove), tx_hash=TX, code="ALP-42")
    assert result.state == "rpc_error"
    assert result.next_step != "save_proof"


def test_invalid_block_height_cannot_confirm():
    reader = Modified(
        lambda method, r: {**r, "number": "0x0"} if method == "eth_getBlockByNumber" else r
    )
    assert check(reader, tx_hash=TX, code="ALP-42").state == "unverified"

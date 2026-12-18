"""In-memory chain for reproducible examples. Nothing here is an actual transaction."""

from eth_abi import decode, encode

from .chain import SELECTOR, SIGNED
from .rpc import CHAIN_ID, Unavailable

BOOK = "0x" + "ab" * 20
OTHER = "0x" + "cd" * 20
WALLET = "0x" + "12" * 20
HEAD = 8000
TIME = 1797555600
# Block, code, recipient, success
CASES = {
    "0x" + "11" * 32: (7864, "ALP-42", BOOK, True),
    "0x" + "22" * 32: (7975, None, OTHER, True),
    "0x" + "33" * 32: (7980, "ECHO-09", BOOK, True),
    "0x" + "44" * 32: (7179, "ECHO-09", BOOK, True),
    "0x" + "55" * 32: (7985, None, BOOK, False),
    "0x" + "66" * 32: (7840, "Hello Vienna", BOOK, True),
}


def block_hash(block: int) -> str:
    return f"0x{block:064x}"


def signed_log(tx: str, block: int, code: str) -> dict:
    return {
        "address": BOOK,
        "topics": [SIGNED, "0x" + "00" * 12 + WALLET[2:]],
        "data": "0x" + encode(["string", "uint256"], [code, TIME + block]).hex(),
        "transactionHash": tx,
        "blockNumber": hex(block),
        "blockHash": block_hash(block),
        "removed": False,
    }


class Demo:
    def __init__(self, interrupted: bool = False):
        self.interrupted = interrupted

    async def call(self, method: str, *params):
        match method:
            case "eth_chainId":
                return hex(CHAIN_ID)
            case "eth_blockNumber":
                return hex(HEAD)
            case "eth_call":
                request = bytes.fromhex(params[0]["data"][2:])
                if request[:4] != SELECTOR or params[0]["to"] != BOOK:
                    return "0x"
                offset, size = decode(["uint256", "uint256"], request[4:])
                rows = [
                    (WALLET, code, TIME + block)
                    for block, code, _, _ in sorted(CASES.values(), reverse=True)
                    if code
                ]
                if self.interrupted:
                    rows.append((WALLET, "GAP-10", TIME + HEAD - 110))
                return (
                    "0x"
                    + encode(["(address,string,uint256)[]"], [rows[offset : offset + size]]).hex()
                )
            case "eth_getLogs":
                query = params[0]
                low, high = (int(query[key], 16) for key in ("fromBlock", "toBlock"))
                if high - low >= 100 or (self.interrupted and high == HEAD - 100):
                    raise Unavailable()
                return [
                    signed_log(tx, block, code)
                    for tx, (block, code, target, _) in CASES.items()
                    if low <= block <= high and code and target == query["address"]
                ]
            case "eth_getTransactionReceipt":
                tx = params[0]
                if tx not in CASES:
                    return None
                block, code, target, success = CASES[tx]
                return {
                    "transactionHash": tx,
                    "blockNumber": hex(block),
                    "blockHash": block_hash(block),
                    "status": hex(int(success)),
                    "from": WALLET,
                    "to": target,
                    "logs": [signed_log(tx, block, code)] if code else [],
                }
            case "eth_getBlockByNumber":
                block = int(params[0], 16)
                return {
                    "number": hex(block),
                    "hash": block_hash(block),
                    "timestamp": hex(TIME + block),
                }
            case "eth_getTransactionByHash":
                return None
            case _:
                raise Unavailable()

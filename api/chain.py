"""Decode the Team1 guestbook and verify receipts independently of the model."""

import asyncio
import re
from collections.abc import Callable
from dataclasses import dataclass

from eth_abi import decode, encode
from eth_abi.exceptions import DecodingError
from eth_hash.auto import keccak

from .models import Evidence, Inquiry, Probe, Result, Scan, SearchPath, Trace
from .rpc import ADDRESS, CHAIN_ID, HASH, RateLimited, Reader, Unavailable, checked, quantity

SIGNED = "0x" + keccak(b"Signed(address,string,uint256)").hex()
PAGE_SIZE = 32
PAGES = 4
SELECTOR = keccak(b"getEntries(uint256,uint256)")[:4]
WINDOW = 100
MAX_WINDOWS = 20


def windows(latest: int):
    for high in range(latest, max(-1, latest - WINDOW * MAX_WINDOWS), -WINDOW):
        yield max(0, high - WINDOW + 1), high


@dataclass(frozen=True)
class Entry:
    tx: str
    block: int
    block_hash: str
    signer: str
    message: bytes
    timestamp: int


def entry(log: dict, book: str) -> Entry | None:
    if log.get("removed") or checked(log["address"], ADDRESS) != book:
        return None
    topics = log["topics"]
    if not topics or topics[0].lower() != SIGNED:
        return None
    if len(topics) != 2 or not re.fullmatch(r"0x0{24}[a-fA-F0-9]{40}", topics[1]):
        raise Unavailable()
    # Solidity string is ABI-compatible with bytes, even when it isn't valid UTF-8.
    raw = bytes.fromhex(checked(log["data"], r"0x[0-9a-fA-F]{192,768}")[2:])
    types = ["bytes", "uint256"]
    message, stamp = decode(types, raw)
    if not 1 <= len(message) <= 280 or encode(types, [message, stamp]) != raw:
        raise Unavailable()
    return Entry(
        checked(log["transactionHash"], HASH),
        quantity(log["blockNumber"]),
        checked(log["blockHash"], HASH),
        "0x" + topics[1][-40:].lower(),
        message,
        stamp,
    )


class Inspector:
    def __init__(
        self,
        reader: Reader,
        query: Inquiry,
        *,
        reviewed_data: str | None = None,
        on_step: Callable[[Trace], None] | None = None,
    ):
        self.reader = reader
        self.query = query
        self.reviewed_data = reviewed_data
        self.book = (query.guestbook or "").lower()
        self.signer = (query.signer or "").lower()
        self.trace: list[Trace] = []
        self.on_step = on_step
        self.ready = False
        self.path: SearchPath | None = None

    def record(self, action, status="ok", detail=""):
        step = Trace(action=action, status=status, detail=str(detail))
        self.trace.append(step)
        if self.on_step:
            self.on_step(step)

    async def perform(self, action: str) -> Result:
        try:
            async with asyncio.timeout(18):
                if not self.ready:
                    if quantity(await self.reader.call("eth_chainId")) != CHAIN_ID:
                        self.record("network", "error")
                        return Result(state="network_mismatch")
                    self.record("network", detail=CHAIN_ID)
                    self.ready = True
                if action == "inspect_receipt" and self.query.tx_hash:
                    return await self.receipt(self.query.tx_hash)
                if action == "find_entry" and self.book and self.query.code:
                    return await self.search()
                return Result(state="needs_input")
        except RateLimited as exc:
            self.record("limited", "warning", exc.seconds)
            return Result(state="limited", retry_after=exc.seconds)
        except (
            Unavailable,
            TimeoutError,
            ValueError,
            TypeError,
            KeyError,
            AttributeError,
            DecodingError,
        ):
            self.record("rpc", "error")
            return Result(state="rpc_error")

    async def receipt(self, tx: str, expected: Entry | None = None) -> Result:
        raw = await self.reader.call("eth_getTransactionReceipt", tx)
        if raw is None:
            self.record("receipt", "warning")
            if expected:
                return Result(state="unverified")
            known = await self.reader.call("eth_getTransactionByHash", tx)
            if known and checked(known["hash"], HASH) == tx and known["blockNumber"] is None:
                return Result(state="pending")
            return Result(state="unknown" if known is None else "unverified")
        if checked(raw["transactionHash"], HASH) != tx:
            raise Unavailable()
        block = quantity(raw["blockNumber"])
        header = await self.reader.call("eth_getBlockByNumber", hex(block), False)
        if (
            not header
            or quantity(header["number"]) != block
            or checked(header["hash"], HASH) != checked(raw["blockHash"], HASH)
        ):
            self.record("block", "warning")
            return Result(state="unverified")
        status = quantity(raw["status"])
        if status not in (0, 1):
            raise Unavailable()
        item = Evidence(
            tx_hash=tx,
            block=block,
            sender=checked(raw["from"], ADDRESS),
            target=checked(raw["to"], ADDRESS) if raw["to"] is not None else None,
            timestamp=quantity(header["timestamp"]),
            success=bool(status),
        )
        self.record("receipt", "ok" if status else "error", block)
        if self.reviewed_data is not None:
            actual = await self.reader.call("eth_getTransactionByHash", tx)
            if (
                not actual
                or checked(actual["hash"], HASH) != tx
                or checked(actual["blockHash"], HASH) != raw["blockHash"].lower()
                or quantity(actual["blockNumber"]) != block
                or quantity(actual["chainId"]) != CHAIN_ID
                or checked(actual["from"], ADDRESS) != item.sender
                or checked(actual["to"], ADDRESS) != item.target
                or item.sender != self.signer
                or item.target != self.book
                or quantity(actual["value"]) != 0
                or checked(actual["input"], r"0x[0-9a-fA-F]+") != self.reviewed_data
            ):
                self.record("payload", "warning")
                return Result(state="unverified", receipt=item)
            self.record("payload")
        if not status:
            return Result(state="reverted", receipt=item)
        if self.book and item.target != self.book:
            self.record("contract", "warning")
            return Result(state="wrong_contract", receipt=item)
        if self.signer and self.signer != item.sender:
            self.record("signer", "warning")
            return Result(state="wrong_signer", receipt=item)
        if not self.book:
            return Result(state="needs_contract" if self.query.code else "confirmed", receipt=item)
        self.record("contract")
        if not isinstance(raw["logs"], list):
            raise Unavailable()
        entries = [event for log in raw["logs"] if (event := entry(log, self.book))]
        if len(entries) != 1:
            self.record("event", "warning")
            return Result(state="missing_event", receipt=item)
        event = entries[0]
        if (
            event.tx != tx
            or event.signer != item.sender
            or event.block != block
            or event.block_hash != raw["blockHash"].lower()
            or event.timestamp != item.timestamp
            or (expected is not None and expected != event)
        ):
            self.record("event", "warning")
            return Result(state="unverified", receipt=item)
        item.message = event.message.decode("utf-8", errors="backslashreplace")
        if not self.query.code:
            self.record("event", "info")
            return Result(state="needs_code", receipt=item)
        if event.message != self.query.code.encode():
            self.record("event", "warning")
            return Result(state="wrong_code", receipt=item)
        self.record("event")
        item.signed = True
        return Result(state="verified", receipt=item)

    async def fetch_window(self, low: int, high: int) -> list[Entry]:
        topics = [SIGNED]
        if self.signer:
            topics.append("0x" + "0" * 24 + self.signer[2:])
        logs = await self.reader.call(
            "eth_getLogs",
            {
                "fromBlock": hex(low),
                "toBlock": hex(high),
                "address": self.book,
                "topics": topics,
            },
        )
        if not isinstance(logs, list):
            raise Unavailable()
        hits = []
        for log in logs:
            event = entry(log, self.book)
            if not event:
                continue
            if not low <= event.block <= high:
                raise Unavailable()
            if self.signer and self.signer != event.signer:
                continue
            if event.message == self.query.code.encode():
                hits.append(event)
        return hits

    async def search(self) -> Result:
        # Keep the state and event queries on the same height.
        head = quantity(await self.reader.call("eth_blockNumber"))
        ranges = list(reversed(list(windows(head))))
        path = self.path = SearchPath(ranges=ranges)
        floor = ranges[0][0]
        timestamps = {}

        async def stamp(height: int) -> int:
            if height not in timestamps:
                header = await self.reader.call("eth_getBlockByNumber", hex(height), False)
                if quantity(header["number"]) != height:
                    raise Unavailable()
                timestamps[height] = quantity(header["timestamp"])
            return timestamps[height]

        # A workshop usually has only a handful of entries. Reading this small index
        # lets us rule out duplicate codes without scanning every block with getLogs.
        cutoff = await stamp(floor)
        targets = []
        count = 0
        for page in range(PAGES):
            data = SELECTOR + encode(["uint256", "uint256"], [page * PAGE_SIZE, PAGE_SIZE])
            raw = await self.reader.call(
                "eth_call", {"to": self.book, "data": "0x" + data.hex()}, hex(head)
            )
            if raw == "0x":
                self.record("guestbook", "warning")
                return Result(state="unsupported")
            (entries,) = decode(
                ["(address,bytes,uint256)[]"], bytes.fromhex(checked(raw, r"0x[0-9a-fA-F]+")[2:])
            )
            if len(entries) > PAGE_SIZE:
                raise Unavailable()
            count += len(entries)
            for signer, message, timestamp in entries:
                if timestamp < cutoff or (self.signer and signer.lower() != self.signer):
                    continue
                if message == self.query.code.encode():
                    targets.append((signer.lower(), timestamp))
            if len(entries) < PAGE_SIZE or entries[-1][2] < cutoff:
                break
        else:
            self.record("guestbook", "warning", count)
            return Result(state="partial")
        self.record("guestbook", detail=count)
        self.record("matches", "ok" if len(targets) == 1 else "info", len(targets))
        if not targets:
            return Result(state="not_found")
        if len(targets) > 4:
            return Result(state="ambiguous")

        # Binary-search the end times of non-overlapping 100-block windows.
        # Include both sides when adjacent blocks share a second at the boundary.
        selected = set()
        for target in sorted({t for _, t in targets}, reverse=True):
            left, right = 0, len(ranges) - 1
            while left < right:
                mid = (left + right) // 2
                observed = await stamp(ranges[mid][1])
                if observed < target:
                    left = mid + 1
                else:
                    right = mid
                path.probes.append(
                    Probe(target=target, pivot=mid, left=left, right=right, timestamp=observed)
                )
            selected.add(left)
            while left + 1 < len(ranges) and await stamp(ranges[left][1]) == target:
                left += 1
                selected.add(left)

        path.selected = sorted(selected)
        matches: dict[str, Entry] = {}
        complete = 0
        for index in sorted(selected, reverse=True):
            try:
                events = await self.fetch_window(*ranges[index])
            except RateLimited:
                path.gap = index
                raise
            except Unavailable:
                path.gap = index
                break
            path.read.append(index)
            complete += 1
            for event in events:
                matches[event.tx] = event
        path.blocks = [event.block for event in matches.values()]
        scan = Scan(
            first=floor, last=head, completed=complete, total=len(selected), matches=len(matches)
        )
        self.record(
            "windows",
            "ok" if complete == len(selected) else "warning",
            f"{complete}/{len(selected)}",
        )
        if complete < len(selected):
            return Result(state="partial", scan=scan)
        if sorted((e.signer, e.timestamp) for e in matches.values()) != sorted(targets):
            return Result(state="unverified", scan=scan)
        if len(matches) > 1:
            return Result(state="ambiguous", scan=scan, candidates=list(matches))
        only = next(iter(matches.values()))
        result = await self.receipt(only.tx, only)
        result.scan = scan
        return result

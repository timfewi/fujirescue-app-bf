"""Read-only Fuji snapshots and receipt-backed transfer comparisons."""

import asyncio
import os
from typing import Annotated

import httpx
from eth_hash.auto import keccak
from fastapi import APIRouter, HTTPException
from pydantic import Field, TypeAdapter

from .funds_index import discover
from .funds_models import (
    BalanceQuery,
    BalanceResult,
    DiscoveryResult,
    Holding,
    Movement,
    Token,
    TransferQuery,
    TransferResult,
    units,
)
from .rpc import ADDRESS, CHAIN_ID, HASH, Fuji, RateLimited, Reader, Unavailable, checked, quantity

router = APIRouter(prefix="/api")
TRANSFER = "0x" + keccak(b"Transfer(address,address,uint256)").hex()
FUJI_USDC = Token(address="0x5425890298aed601595a70AB815c96711a31Bc65", symbol="USDC", decimals=6)
TOKENS = TypeAdapter(Annotated[list[Token], Field(max_length=8)])


@router.get("/tokens")
def tokens() -> list[Token]:
    raw = os.getenv("FUJI_TOKENS", "").strip()
    try:
        items = TOKENS.validate_json(raw) if raw else [FUJI_USDC]
        if len({item.address.lower() for item in items}) != len(items):
            raise ValueError("Duplicate contract")
    except ValueError as exc:
        raise HTTPException(503, "Invalid FUJI_TOKENS") from exc
    return items


async def balances(reader: Reader, query: BalanceQuery) -> BalanceResult:
    address = query.address.lower()
    result = BalanceResult(address=address, state="ok")
    assets = [Holding(asset="AVAX", symbol="AVAX", decimals=18)]
    try:
        for token in tokens():
            assets.append(
                Holding(asset=token.address.lower(), symbol=token.symbol, decimals=token.decimals)
            )
    except HTTPException:
        result.state = "config_error"
    try:
        async with asyncio.timeout(18):
            if quantity(await reader.call("eth_chainId")) != CHAIN_ID:
                result.state = "network_mismatch"
                return result
            result.block = quantity(await reader.call("eth_blockNumber"))
            block = hex(result.block)
            result.assets = assets
            for item in assets:
                try:
                    if item.asset == "AVAX":
                        value = quantity(await reader.call("eth_getBalance", address, block))
                    else:
                        data = "0x70a08231" + address[2:].zfill(64)  # balanceOf(address)
                        raw = await reader.call("eth_call", {"to": item.asset, "data": data}, block)
                        if raw == "0x":
                            item.state = "unsupported"
                            continue
                        value = int(checked(raw, HASH), 16)
                    item.amount = units(value, item.decimals)
                    item.state = "ok"
                except RateLimited:
                    raise
                except Unavailable:
                    continue
            if result.state == "ok" and any(item.state != "ok" for item in assets):
                result.state = "partial"
    except RateLimited as exc:
        result.state, result.retry_after = "limited", exc.seconds
    except (Unavailable, TimeoutError):
        result.state = "rpc_error"
    return result


def event(log: dict, result: TransferResult, block_hash: str, known: dict[str, Token]):
    topics = log["topics"]
    if not isinstance(topics, list):
        raise Unavailable()
    # ERC-721 has the same signature but uses four topics.
    if len(topics) != 3 or checked(topics[0], HASH) != TRANSFER:
        return None
    if (
        log.get("removed")
        or checked(log["transactionHash"], HASH) != result.tx_hash
        or checked(log["blockHash"], HASH) != block_hash
        or quantity(log["blockNumber"]) != result.block
    ):
        raise Unavailable()
    asset = checked(log["address"], ADDRESS)
    token = known.get(asset)
    participants = ["0x" + checked(t, r"0x0{24}[0-9a-fA-F]{40}")[-40:] for t in topics[1:]]
    return Movement(
        asset=asset,
        sender=participants[0],
        recipient=participants[1],
        amount=units(int(checked(log["data"], HASH), 16), token.decimals if token else 0),
        symbol=token.symbol if token else None,
    )


def compare(result: TransferResult, known: dict[str, Token]) -> str:
    if result.asset != "AVAX" and result.asset not in known:
        return "unsupported_asset"
    matched_asset = [m for m in result.movements if m.asset == result.asset]
    if not matched_asset:
        return "wrong_asset" if result.movements else "unknown"
    received = [m for m in matched_asset if m.recipient == result.address]
    if not received:
        return "wrong_recipient"
    if result.amount is None:
        return "observed"
    decimals = 18 if result.asset == "AVAX" else known[result.asset].decimals
    integer, _, fraction = result.amount.partition(".")
    fraction = fraction.rstrip("0")
    if len(fraction) > decimals:
        return "invalid_amount"
    raw = int(integer + fraction.ljust(decimals, "0"))
    if raw >= 1 << 256:
        return "invalid_amount"
    expected = units(raw, decimals)
    return "matched" if any(m.amount == expected for m in received) else "wrong_amount"


async def transfer(reader: Reader, query: TransferQuery) -> TransferResult:
    tx_hash = query.tx_hash.lower()
    result = TransferResult(
        state="unknown",
        tx_hash=tx_hash,
        address=query.address.lower(),
        asset="AVAX" if query.asset == "AVAX" else query.asset.lower(),
        amount=query.amount,
    )
    try:
        async with asyncio.timeout(18):
            if quantity(await reader.call("eth_chainId")) != CHAIN_ID:
                result.state = "network_mismatch"
                return result
            tx = await reader.call("eth_getTransactionByHash", tx_hash)
            receipt = await reader.call("eth_getTransactionReceipt", tx_hash)
            if (
                tx is None
                or checked(tx["hash"], HASH) != tx_hash
                or (tx.get("chainId") is not None and quantity(tx["chainId"]) != CHAIN_ID)
            ):
                return result
            if receipt is None:
                if tx["blockNumber"] is None:
                    result.state = "pending"
                return result

            block = quantity(tx["blockNumber"])
            block_hash = checked(tx["blockHash"], HASH)
            sender = checked(tx["from"], ADDRESS)
            destination = checked(tx["to"], ADDRESS) if tx["to"] is not None else None
            value = quantity(tx["value"])
            status = quantity(receipt["status"])
            header = await reader.call("eth_getBlockByNumber", hex(block), False)
            if (
                checked(receipt["transactionHash"], HASH) != tx_hash
                or checked(receipt["from"], ADDRESS) != sender
                or (checked(receipt["to"], ADDRESS) if receipt["to"] is not None else None)
                != destination
                or quantity(receipt["blockNumber"]) != block
                or checked(receipt["blockHash"], HASH) != block_hash
                or quantity(header["number"]) != block
                or checked(header["hash"], HASH) != block_hash
                or status not in (0, 1)
            ):
                return result

            result.block, result.success = block, bool(status)
            result.sender, result.destination, result.value = sender, destination, units(value, 18)
            if not status:
                result.state = "reverted"
                return result
            if not isinstance(receipt["logs"], list):
                raise Unavailable()
            known = {token.address.lower(): token for token in tokens()}
            movements = []
            if value and destination:
                movements.append(
                    Movement(
                        asset="AVAX",
                        sender=sender,
                        recipient=destination,
                        amount=result.value,
                        symbol="AVAX",
                    )
                )
            for log in receipt["logs"]:
                if movement := event(log, result, block_hash, known):
                    movements.append(movement)
            result.movements = movements
            result.state = compare(result, known)
    except HTTPException:
        result.state = "config_error"
    except RateLimited as exc:
        result.state, result.retry_after = "limited", exc.seconds
    except (Unavailable, TimeoutError, ValueError, TypeError, KeyError, AttributeError):
        result.state = "rpc_error"
    return result


@router.post("/balances")
async def lookup(query: BalanceQuery) -> BalanceResult:
    async with httpx.AsyncClient() as client:
        return await balances(Fuji(client), query)


@router.post("/transfer")
async def trace(query: TransferQuery) -> TransferResult:
    async with httpx.AsyncClient() as client:
        return await transfer(Fuji(client), query)


@router.post("/discover")
async def discovery(query: BalanceQuery) -> DiscoveryResult:
    async with httpx.AsyncClient() as client:
        return await discover(client, query)

"""Read-only Fuji checks for the pinned guestbook. No calldata input or wallet access."""

import asyncio
import json
import os
import re
from pathlib import Path
from typing import Annotated, Literal

import httpx
from eth_abi import encode
from eth_hash.auto import keccak
from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, ConfigDict, Field, field_validator

from .rpc import (
    ADDRESS,
    CHAIN_ID,
    HASH,
    Fuji,
    RateLimited,
    Reader,
    RpcError,
    Unavailable,
    checked,
    quantity,
)

router = APIRouter(prefix="/api/contracts")
ARTIFACT = json.loads((Path(__file__).parents[1] / "contracts/Guestbook.json").read_text())
CREATION = ARTIFACT["creationBytecode"]
TOTAL = "0x" + keccak(b"total()")[:4].hex()
INVALID_LENGTH = "0x" + keccak(b"InvalidMessageLength()")[:4].hex()
Address = Annotated[str, Field(pattern=ADDRESS)]
Hash = Annotated[str, Field(pattern=HASH)]
RPC_FAILURE = "Fuji data is unavailable or incomplete. Check again later."
NO_GAS = "Insufficient Fuji AVAX to pay the estimated network fee. Get test AVAX first."


class Request(BaseModel):
    model_config = ConfigDict(extra="forbid")
    sender: Address


class Deployment(Request):
    hash: Hash


class Create(Request):
    kind: Literal["deploy"]


class Sign(Request):
    kind: Literal["sign"]
    message: str = Field(min_length=1, max_length=280)
    deployment_hash: Hash | None = None

    @field_validator("message")
    @classmethod
    def check_bytes(cls, text: str):
        if len(text.encode()) > 280:
            raise ValueError("Use 1–280 UTF-8 bytes.")
        return text


class Check(BaseModel):
    chain: int = CHAIN_ID
    status: Literal["ready", "misconfigured", "unavailable", "pending", "reverted", "unresolved"]
    detail: str
    address: str | None = None
    block: int | None = None
    runtime_hash: str | None = None
    total: str | None = None
    hash: str | None = None
    retry: bool | None = None
    sender: str | None = None


class Estimate(BaseModel):
    chain: int = CHAIN_ID
    block: int
    sender: str
    address: str | None
    data_hash: str
    gas: int
    gas_price: str
    balance: str


class Mismatch(Exception):
    """Only locally defined messages can reach the browser."""


class ContractMismatch(Mismatch):
    """The configured workshop deployment is absent or has the wrong code."""


class LowBalance(Mismatch):
    """The sender cannot cover the sample fee."""


def sign_data(message: str) -> str:
    return "0x" + (keccak(b"sign(string)")[:4] + encode(["string"], [message])).hex()


def code_hash(code: str) -> str:
    data = checked(code, r"0x(?:[a-fA-F0-9]{2})*")
    return "0x" + keccak(bytes.fromhex(data[2:])).hex()


async def fuji(reader: Reader):
    if quantity(await reader.call("eth_chainId")) != CHAIN_ID:
        raise Mismatch("Expected Avalanche Fuji C-Chain (43113). Network check failed.")


def configured_address() -> str:
    address = os.getenv("FUJI_GUESTBOOK_ADDRESS", "").strip()
    if not re.fullmatch(ADDRESS, address) or not int(address, 16):
        raise ContractMismatch(
            "Ask the facilitator to set FUJI_GUESTBOOK_ADDRESS to a valid deployment."
        )
    return address


async def check_runtime(reader: Reader, address: str, block: str) -> Check:
    code = await reader.call("eth_getCode", address, block)
    if code == "0x":
        raise ContractMismatch("No contract at this address on Fuji. Check the deployment address.")
    if code_hash(code) != ARTIFACT["runtimeHash"]:
        raise ContractMismatch(
            "Runtime differs from the reviewed guestbook. Check the build and address."
        )
    raw = await reader.call("eth_call", {"to": address, "data": TOTAL}, block)
    return Check(
        status="ready",
        detail="Guestbook runtime verified and total() read successfully.",
        address=address,
        block=quantity(block),
        runtime_hash=ARTIFACT["runtimeHash"],
        total=str(int(checked(raw, HASH), 16)),
    )


async def created(reader: Reader, expected: Deployment) -> Check:
    tx_hash, sender = expected.hash.lower(), expected.sender.lower()
    tx = await reader.call("eth_getTransactionByHash", tx_hash)
    if tx is None:
        return Check(
            status="unresolved", detail="Fuji has not returned the transaction yet.", retry=True
        )
    if not isinstance(tx, dict):
        raise Unavailable()
    if (
        checked(tx["hash"], HASH) != tx_hash
        or checked(tx["from"], ADDRESS) != sender
        or tx["to"] is not None
        or quantity(tx["value"]) != 0
        or tx["input"].lower() != CREATION
        or quantity(tx["chainId"]) != CHAIN_ID
    ):
        raise Mismatch("Transaction does not match the reviewed deployment and sender.")
    receipt = await reader.call("eth_getTransactionReceipt", tx_hash)
    if receipt is None:
        if tx["blockNumber"] is None and tx["blockHash"] is None:
            return Check(status="pending", detail="Deployment pending. Check this hash later.")
        return Check(
            status="unresolved", detail="Receipt unavailable. Keep the original hash.", retry=True
        )
    block = quantity(receipt["blockNumber"])
    block_hash = checked(receipt["blockHash"], HASH)
    header = await reader.call("eth_getBlockByNumber", hex(block), False)
    if (
        checked(receipt["transactionHash"], HASH) != tx_hash
        or checked(receipt["from"], ADDRESS) != sender
        or receipt["to"] is not None
        or quantity(tx["blockNumber"]) != block
        or checked(tx["blockHash"], HASH) != block_hash
        or quantity(header["number"]) != block
        or checked(header["hash"], HASH) != block_hash
    ):
        raise Mismatch("Conflicting deployment records. Check the transaction hash.")
    status = quantity(receipt["status"])
    if status == 0:
        return Check(status="reverted", detail="Deployment reverted.", block=block)
    if status != 1 or not receipt.get("contractAddress"):
        raise Mismatch("No confirmed contract address. Check the hash later.")
    address = checked(receipt["contractAddress"], ADDRESS)
    if not int(address, 16):
        raise Unavailable()
    return await check_runtime(reader, address, hex(block))


READ_ERRORS = (Unavailable, KeyError, TypeError, AttributeError, TimeoutError)


async def check(reader: Reader, deployment: Deployment | None = None) -> Check:
    try:
        async with asyncio.timeout(18):
            await fuji(reader)
            if deployment:
                result = await created(reader, deployment)
            else:
                address = configured_address()
                block = hex(quantity(await reader.call("eth_blockNumber")))
                result = await check_runtime(reader, address, block)
    except Mismatch as error:
        result = Check(status="unresolved" if deployment else "misconfigured", detail=str(error))
    except READ_ERRORS:
        result = Check(status="unresolved" if deployment else "unavailable", detail=RPC_FAILURE)
    if deployment:
        result.hash = deployment.hash
        result.sender = deployment.sender
    return result


async def estimate(reader: Reader, request: Sign | Create) -> Estimate:
    await fuji(reader)
    tx = {"from": request.sender, "value": "0x0"}
    if isinstance(request, Sign):
        if request.deployment_hash:
            deployment = Deployment(hash=request.deployment_hash, sender=request.sender)
            result = await created(reader, deployment)
            if result.status != "ready" or not result.address:
                raise Mismatch(result.detail)
            address = result.address
        else:
            address = configured_address()
        tx.update(to=address, data=sign_data(request.message))
    else:
        if code_hash(CREATION) != ARTIFACT["creationHash"]:
            raise Mismatch("The creation bytecode does not match the pinned build.")
        tx["data"] = CREATION

    block = hex(quantity(await reader.call("eth_blockNumber")))
    if "to" in tx:
        await check_runtime(reader, tx["to"], block)
    balance = quantity(await reader.call("eth_getBalance", request.sender, block))
    if not balance:
        raise LowBalance(NO_GAS)
    try:
        output = await reader.call("eth_call", tx, block)
        if isinstance(request, Sign):
            if output != "0x":
                raise Unavailable()
        elif code_hash(output) != ARTIFACT["runtimeHash"]:
            raise Mismatch("Simulated deployment produced unexpected code.")
        gas = quantity(await reader.call("eth_estimateGas", tx, block))
    except RpcError as error:
        if isinstance(request, Sign) and error.data == INVALID_LENGTH:
            raise Mismatch("InvalidMessageLength(). Use 1–280 UTF-8 bytes.") from error
        if error.code == 3 or "execution reverted" in error.message.lower():
            raise Mismatch("Simulation reverted. The cause is unknown.") from error
        if "insufficient funds" in error.message.lower():
            raise LowBalance(NO_GAS) from error
        raise
    price = quantity(await reader.call("eth_gasPrice"))
    if not price or not 21_000 <= gas <= 2**53 - 1:
        raise Unavailable()
    if balance < gas * price:
        raise LowBalance(NO_GAS)
    return Estimate(
        block=quantity(block),
        sender=request.sender,
        address=tx.get("to"),
        data_hash=code_hash(tx["data"]),
        gas=gas,
        gas_price=str(price),
        balance=str(balance),
    )


@router.get("/readiness", response_model_exclude_none=True)
async def readiness() -> Check:
    async with httpx.AsyncClient() as client:
        return await check(Fuji(client))


@router.post("/verify", response_model_exclude_none=True)
async def verify(deployment: Deployment) -> Check:
    async with httpx.AsyncClient() as client:
        return await check(Fuji(client), deployment)


@router.post("/preflight")
async def preflight(request: Request):
    """Read-only readiness for a fixed sample post. This cannot produce a wallet preview."""
    try:
        async with asyncio.timeout(18), httpx.AsyncClient() as client:
            sample = Sign(kind="sign", sender=request.sender, message="Hello Fuji")
            result = await estimate(Fuji(client), sample)
            return {
                "setup": "ready",
                "block": result.block,
                "fee": str(result.gas * int(result.gas_price)),
            }
    except ContractMismatch:
        return {"setup": "contract"}
    except LowBalance:
        return {"setup": "gas"}
    except (Mismatch, *READ_ERRORS):
        return {"setup": "unavailable"}


@router.post("/simulate", response_model_exclude_none=True)
async def simulate(request: Sign | Create) -> Estimate:
    try:
        async with asyncio.timeout(18), httpx.AsyncClient() as client:
            return await estimate(Fuji(client), request)
    except Mismatch as error:
        raise HTTPException(422, str(error)) from error
    except RateLimited as error:
        raise HTTPException(429, f"Fuji rate limit. Wait {error.seconds} seconds.") from error
    except READ_ERRORS as error:
        raise HTTPException(503, RPC_FAILURE) from error

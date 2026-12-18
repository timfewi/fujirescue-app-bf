"""Integration check with an ephemeral loopback-only Anvil and compiled Team1 bytecode."""

import asyncio
import re
import sys
from pathlib import Path

import httpx
from eth_abi import encode
from eth_hash.auto import keccak

from api.agent import investigate
from api.models import Inquiry
from api.rpc import Fuji


async def run_cases(url: str, bytecode: str):
    async def local_only(request: httpx.Request):
        request.url = httpx.URL(url)

    async with httpx.AsyncClient(event_hooks={"request": [local_only]}, trust_env=False) as client:

        async def rpc(method: str, *args):
            payload = {"jsonrpc": "2.0", "id": 1, "method": method, "params": args}
            response = (await client.post(url, json=payload)).json()
            if "error" in response:
                raise RuntimeError(response["error"])
            return response["result"]

        async def execute(transaction: dict):
            tx = await rpc("eth_sendTransaction", transaction)
            for _ in range(50):
                result = await rpc("eth_getTransactionReceipt", tx)
                if result:
                    assert result["status"] == "0x1"
                    return result
                await asyncio.sleep(0.05)
            raise TimeoutError("Local receipt was not mined")

        sender, second = await rpc("eth_accounts")
        setup = await execute({"from": sender, "data": "0x" + bytecode})
        book = setup["contractAddress"]
        data = keccak(b"sign(string)")[:4] + encode(["string"], ["ALP-42"])

        async def sign(wallet: str):
            return await execute({"from": wallet, "to": book, "data": "0x" + data.hex()})

        async def check(state: str, **fields):
            inquiry = Inquiry(guestbook=book, **fields)
            result = await investigate(inquiry, Fuji(client), None)
            assert result.state == state, result
            print("✓", result.state, result.scan or "direct")
            return result

        original = await sign(sender)
        await rpc("anvil_mine", hex(1550), "0x1")
        exact = await check("verified", code="ALP-42")
        assert exact.receipt.tx_hash == original["transactionHash"]
        assert exact.scan.total <= 2
        await check("verified", tx_hash=exact.receipt.tx_hash)
        await check("wrong_signer", tx_hash=exact.receipt.tx_hash, signer=second)
        await check("wrong_code", tx_hash=exact.receipt.tx_hash, code="ALP-12")
        await sign(second)
        duplicate = await check("ambiguous", code="ALP-42")
        assert len(duplicate.candidates) == 2
        await check("verified", code="ALP-42", signer=sender)
        await check("not_found", code="ALP-09")
        await rpc("anvil_mine", hex(501), "0x1")
        await check("not_found", code="ALP-42", signer=sender)


async def main():
    bytecode = Path(sys.argv[1]).read_text().strip().removeprefix("0x")
    if not re.fullmatch(r"[a-fA-F0-9]+", bytecode):
        raise ValueError("Provide raw hex creation bytecode")
    process = await asyncio.create_subprocess_exec(
        "anvil",
        "--host",
        "127.0.0.1",
        "--port",
        "0",
        "--chain-id",
        "43113",
        "--accounts",
        "2",
        stdout=asyncio.subprocess.PIPE,
    )
    try:
        async with asyncio.timeout(30):
            async for line in process.stdout:
                found = re.search(rb"Listening on 127\.0\.0\.1:(\d+)", line)
                if found:
                    drain = asyncio.create_task(process.stdout.read())
                    await run_cases("http://127.0.0.1:" + found[1].decode(), bytecode)
                    drain.cancel()
                    return
            raise RuntimeError("Unable to start a local test chain")
    finally:
        if process.returncode is None:
            process.terminate()
        await process.wait()


if __name__ == "__main__":
    asyncio.run(main())

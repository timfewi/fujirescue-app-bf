"""Integration check with an ephemeral loopback-only Anvil and compiled Team1 bytecode."""

import asyncio
import os
import re
import sys
from pathlib import Path
from unittest.mock import patch

import httpx

from api import contracts
from api.agent import investigate
from api.models import Inquiry
from api.rpc import Fuji


async def run_cases(url: str):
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
        reader = Fuji(client)
        creation = await contracts.estimate(reader, contracts.Create(kind="deploy", sender=sender))
        assert creation.data_hash == contracts.ARTIFACT["creationHash"]
        setup = await execute({"from": sender, "data": contracts.CREATION})
        book = setup["contractAddress"]
        deployment = contracts.Deployment(hash=setup["transactionHash"], sender=sender)
        ready = await contracts.check(reader, deployment)
        assert ready.status == "ready" and ready.address == book and ready.total == "0", ready
        print("✓ deployment simulation and receipt, runtime and total() verified")
        for address, expected in [(book, "ready"), (second, "misconfigured")]:
            with patch.dict(os.environ, FUJI_GUESTBOOK_ADDRESS=address):
                result = await contracts.check(reader)
                assert result.status == expected, result
        intent = contracts.Sign(
            kind="sign", sender=sender, message="ALP-42", deployment_hash=deployment.hash
        )
        post = await contracts.estimate(reader, intent)
        data = contracts.sign_data(intent.message)
        assert post.address == book and post.data_hash == contracts.code_hash(data)
        print("✓ preflight for a selected deployment")

        async def sign(wallet: str):
            return await execute({"from": wallet, "to": book, "data": data})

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
        await check("needs_code", tx_hash=exact.receipt.tx_hash)
        review = Inquiry(
            guestbook=book, tx_hash=exact.receipt.tx_hash, signer=sender, code="ALP-42"
        )
        verified = await investigate(review, reader, None, reviewed_data=data)
        assert verified.state == "verified", verified
        print("✓ reviewed transaction and event match")
        await check("wrong_signer", tx_hash=exact.receipt.tx_hash, signer=second)
        await check("wrong_code", tx_hash=exact.receipt.tx_hash, code="ALP-12")
        await sign(second)
        duplicate = await check("ambiguous", code="ALP-42")
        assert len(duplicate.candidates) == 2
        await check("verified", code="ALP-42", signer=sender)
        await check("not_found", code="ALP-09")
        await rpc("anvil_mine", hex(501), "0x1")
        await check("not_found", code="ALP-42", signer=sender)
        await rpc("anvil_setCode", book, "0x60006000f3")
        with patch.dict(os.environ, FUJI_GUESTBOOK_ADDRESS=book):
            unexpected = await contracts.check(reader)
            assert unexpected.status == "misconfigured", unexpected
        print("✓ unexpected runtime blocked")


async def main():
    if len(sys.argv) > 1:
        bytecode = Path(sys.argv[1]).read_text().strip().lower().removeprefix("0x")
        if "0x" + bytecode != contracts.CREATION:
            raise ValueError("Creation bytecode differs from the pinned guestbook")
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
                    await run_cases("http://127.0.0.1:" + found[1].decode())
                    drain.cancel()
                    return
            raise RuntimeError("Unable to start a local test chain")
    finally:
        if process.returncode is None:
            process.terminate()
        await process.wait()


if __name__ == "__main__":
    asyncio.run(main())

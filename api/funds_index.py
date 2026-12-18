"""Small public Avalanche Data API queries. Results are unverified leads only."""

import asyncio
import time

import httpx

from .funds_models import Activity, BalanceQuery, DiscoveryResult, TokenLead, TransactionLead, units
from .rpc import ADDRESS, CHAIN_ID, HASH, Unavailable, checked

INDEX = f"https://data-api.avax.network/v1/chains/{CHAIN_ID}/addresses"
PAGE_SIZE = 10
PAGE_LIMIT = 2


def symbol(value) -> str:
    if not isinstance(value, str):
        return "Unknown"
    return "".join(c for c in value[:24] if c.isprintable()).strip() or "Unknown"


async def pages(client: httpx.AsyncClient, result: DiscoveryResult, route: str, key: str):
    params = {"pageSize": str(PAGE_SIZE)}
    if route == "transactions":
        params["sortOrder"] = "desc"
    else:
        params["filterSpamTokens"] = "true"
    for _ in range(PAGE_LIMIT):
        response = await client.get(f"{INDEX}/{result.address}/{route}", params=params, timeout=5)
        response.raise_for_status()
        data = response.json()
        rows = data[key]
        if not isinstance(rows, list) or len(rows) > PAGE_SIZE:
            raise Unavailable()
        for row in rows:
            yield row
        result.pages += 1
        token = data.get("nextPageToken")
        if not token:
            return
        if not isinstance(token, str) or len(token) > 1024:
            raise Unavailable()
        if token == params.get("pageToken"):
            break
        params["pageToken"] = token
    result.truncated = True


def transaction(row: dict, result: DiscoveryResult) -> TransactionLead:
    tx = row["nativeTransaction"]
    if tx["chainId"] != str(CHAIN_ID):
        raise Unavailable()
    stamp = int(tx["blockTimestamp"])
    block = int(tx["blockNumber"])
    if not 0 < stamp <= result.fetched_at + 60 or not 0 <= block < 2**53:
        raise Unavailable()
    return TransactionLead(
        tx_hash=checked(tx["txHash"], HASH),
        block=block,
        timestamp=stamp,
        sender=checked(tx["from"]["address"], ADDRESS),
        target=checked(tx["to"]["address"], ADDRESS) if tx.get("to") else None,
    )


def transfers(row: dict, result: DiscoveryResult, lead: TransactionLead):
    tx = row["nativeTransaction"]
    if tx["txStatus"] != "1":
        return
    events = row.get("erc20Transfers", [])
    if not isinstance(events, list):
        raise Unavailable()
    if len(events) > PAGE_SIZE:
        result.truncated = True
    for move in [tx, *events[:PAGE_SIZE]]:
        sender = checked(move["from"]["address"], ADDRESS)
        if not move.get("to"):
            continue
        recipient = checked(move["to"]["address"], ADDRESS)
        if result.address not in {sender, recipient}:
            continue
        raw = int(checked(move["value"], r"[0-9]{1,78}"))
        if raw == 0:
            continue
        if move is tx:
            asset, label, decimals, index = "AVAX", "AVAX", 18, -1
        else:
            token = move["erc20Token"]
            asset = checked(token["address"], ADDRESS)
            label = symbol(token.get("symbol"))
            decimals, index = token["decimals"], int(move["logIndex"])
            if not isinstance(decimals, int) or not 0 <= decimals <= 255 or index < 0:
                raise Unavailable()
        yield (
            (lead.tx_hash, index),
            Activity(
                tx_hash=lead.tx_hash,
                block=lead.block,
                timestamp=lead.timestamp,
                asset=asset,
                symbol=label,
                amount=units(raw, decimals),
                sender=sender,
                recipient=recipient,
            ),
        )


async def discover(client: httpx.AsyncClient, query: BalanceQuery) -> DiscoveryResult:
    result = DiscoveryResult(address=query.address.lower(), fetched_at=int(time.time()))
    tokens, activity, transactions = {}, {}, {}
    try:
        async with asyncio.timeout(18):
            async for row in pages(client, result, "balances:listErc20", "erc20TokenBalances"):
                if row["chainId"] != str(CHAIN_ID):
                    raise Unavailable()
                address = checked(row["address"], ADDRESS)
                tokens[address] = TokenLead(address=address, symbol=symbol(row.get("symbol")))
            async for row in pages(client, result, "transactions", "transactions"):
                lead = transaction(row, result)
                if result.address in (lead.sender, lead.target):
                    transactions[lead.tx_hash] = lead
                activity.update(transfers(row, result, lead))
    except httpx.HTTPStatusError as exc:
        result.state = "limited" if exc.response.status_code == 429 else "unavailable"
    except (
        httpx.HTTPError,
        TimeoutError,
        Unavailable,
        ValueError,
        OverflowError,
        KeyError,
        TypeError,
        AttributeError,
    ):
        result.state = "unavailable"
    result.tokens = list(tokens.values())
    result.transactions = sorted(transactions.values(), key=lambda row: row.timestamp, reverse=True)
    result.activity = sorted(activity.values(), key=lambda row: row.timestamp, reverse=True)
    if result.activity:
        result.stale = result.fetched_at - result.activity[0].timestamp > 86400
    return result

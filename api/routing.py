"""Deterministic intent selection and user-facing guides. No external calls."""

import re

from .models import Inquiry

GUIDES = {
    "guide_basics": (
        "Fuji is Avalanche’s practice network. A wallet holds the keys you use to approve "
        "transactions. Start with a test account and test AVAX for fees. You can learn to "
        "send tokens, swap them, or practice a first transaction with the guestbook lesson."
    ),
    "guide_send": (
        "Choose Send tokens or type “Send 1 USDC to” followed by the full recipient address. "
        "You can also open Wallet → Send AVAX or tokens on Fuji. Check the recipient, "
        "asset, amount and fee before approving in MetaMask. Save the hash to track the transfer."
    ),
    "guide_buy": (
        "I can’t buy or sell assets for you. No order was placed. This lab uses Avalanche "
        "Fuji, a practice network with test tokens. I can check your test balances or "
        "explain how a token swap works."
    ),
    "guide_usd": (
        "USD means US dollars, so $1 is already 1 USD. Did you mean USDC, the token? "
        "I can’t spend your money or place an order. On Avalanche Fuji, USDC is a test "
        "token with no cash value."
    ),
    "guide_usdc": (
        "USDC is a token designed to track the US dollar. On Avalanche Fuji, test USDC "
        "has no cash value. You don’t need to spend real dollars to practice. I can’t buy "
        "USDC for you, but I can check your test balance or trace a transfer."
    ),
    "guide_limit_order": (
        "Fuji Rescue doesn’t support limit orders. No order was placed. "
        "A sell limit of 25 USDC per AVAX means you’ll only sell at 25 or higher. "
        "The order can stay open and may never fill. Here, a swap runs once after approval. "
        "Its minimum output can stop a bad trade, but it won’t wait for your target price."
    ),
    "guide_swap": (
        "A decentralized exchange (DEX) swaps one token for another. Try “Swap 0.01 AVAX "
        "to USDC” to compare quotes from LFJ and Pangolin on Fuji. Review the minimum "
        "output and fee before approving in MetaMask. Native AVAX needs no token approval."
    ),
    "guide_bridge": (
        "A bridge moves assets between networks. A swap exchanges one token for another. "
        "I can’t bridge tokens. Check both the source and destination networks and follow "
        "the bridge’s status page. I can check the Fuji side with its transaction hash."
    ),
    "guide_gas": (
        "Gas measures the work a transaction requires. On Fuji, you pay the network fee "
        "in test AVAX, even when sending another token. A failed transaction can still "
        "cost gas. If you’re out, a Fuji faucet can supply test AVAX."
    ),
    "guide_wallet": (
        "A wallet manages the keys you use to approve transactions. Your public 0x address "
        "is for receiving tokens and checking activity. Keep your recovery phrase and "
        "private key secret. You can paste a public address here without connecting a wallet."
    ),
    "guide_receipt": (
        "A transaction hash is a tracking ID. A receipt shows whether the transaction ran "
        "successfully and which block included it. Success alone doesn’t prove the expected "
        "tokens arrived. Paste a hash to check execution or track a transfer to compare details."
    ),
    "guide_token": (
        "AVAX is Avalanche’s native coin. Tokens such as USDC are managed by smart contracts. "
        "ERC-20 is a common set of rules for those tokens. Different tokens can share a "
        "symbol, so check the network and contract address to identify one."
    ),
    "guide_contract": (
        "Choose Interact with a contract to read a Fuji contract or prepare a zero-value "
        "write using its address, function signature and arguments. Writes require simulation "
        "and approval in MetaMask. To check a previous call, paste its transaction hash. "
        "The guestbook is a guided example."
    ),
    "guide_deploy": (
        "Fuji Rescue can only deploy its built-in guestbook contract. For that exercise, "
        "choose Examples → Create a guestbook. To check an existing deployment, paste its "
        "transaction hash."
    ),
}


def guide(question: str) -> str | None:
    if re.search(r"\b(buy(?:ing)?|purchas(?:e|ing)|sell(?:ing)?)\b", question):
        if re.search(r"\busdc\b", question):
            return "guide_usdc"
        if re.search(r"\b(?:buy(?:ing)?|purchas(?:e|ing))\s+(?:me\s+)?(?:\d+\s+)?usd\b", question):
            return "guide_usd"
        return "guide_buy"
    if re.fullmatch(
        r"(?:i meant |what is |what’s |what's )?(?:test )?usdc[?!.]*", question.strip()
    ):
        return "guide_usdc"
    if re.search(r"\b(bridg(e|ing)|cross.chain)\b", question):
        return "guide_bridge"
    if re.search(r"\b(dex(es)?|swap\w*|trad(e|ing)|exchange|slippage|approvals?)\b", question):
        return "guide_swap"
    if re.search(r"\b(send|sending|transfer|transferring|pay)\b", question):
        return "guide_send"
    if re.search(r"\b(gas|fees?|faucet|test avax)\b", question):
        return "guide_gas"
    if re.search(r"\b(wallets?|metamask|private key|recovery phrase|seed phrase)\b", question):
        return "guide_wallet"
    if re.search(r"\b(receipts?|hash|transactions?)\b", question):
        return "guide_receipt"
    if re.search(r"\b(tokens?|erc-20|avax|usdc)\b", question):
        return "guide_token"
    if re.search(r"\b(beginner|new to|basics|crypto|testnet|fuji|avalanche)\b", question):
        return "guide_basics"
    return None


def routes(q: Inquiry) -> list[str]:
    """The first option is also the deterministic local route."""
    question = q.question.lower()
    # Structured evidence takes precedence over interpreting prose.
    if q.asset or q.amount:
        if q.mode == "live" and q.address and q.tx_hash and q.asset:
            return ["trace_transfer", "ask_transfer"]
        return ["ask_transfer"]
    entry = q.entry_lookup
    receipt = re.search(r"\b(receipts?|transactions?|hash|txs?)\b", question)
    movement = re.search(r"\b(transfer\w*|sent|received|arriv\w*)\b", question)
    if q.tx_hash:
        if movement and not (receipt or q.code or entry):
            return ["ask_transfer", "inspect_receipt"]
        return ["inspect_receipt"]
    if q.code:
        return ["find_entry"] if q.guestbook else ["ask_contract"]

    if q.explain_only and q.question and not q.address and q.mode == "live":
        return ["guide_basics"]

    past = re.search(
        r"\b(lost|missing|again|pending|already|failed|reverted|sent|received|stuck|transferred)\b",
        question,
    )
    contract = re.search(r"\b(contract|contarct)s?\b", question)
    if contract and q.mode == "live" and not movement:
        if past or re.search(
            r"\b(errors?|problems?|issues?|troubleshoot|debug|revert|status|went wrong|"
            r"did .*(?:work|succeed|go through))\b",
            question,
        ):
            return ["ask_hash"]
        if not receipt and re.search(
            r"\b(interact(?:ing|ions?)?|calls?|calling|invoke|execute)\b", question
        ):
            if re.search(r"\b(check|verify|track|trace)\b", question):
                return ["ask_hash"]
            return ["guide_contract"]
    if q.mode == "live" and not past and not receipt:
        if entry and re.search(r"\b(deploy|deploying|create|set up)\b", question):
            return ["first_contract", "ask_topic"]
        if entry and re.search(r"\b(first (fuji )?entry|post|publish|write|sign)\b", question):
            return ["first_post", "ask_topic"]
        if contract and re.search(r"\b(deploy|deploying|first contract|create)\b", question):
            return ["guide_deploy"]
    if entry or q.mode == "demo":
        options = (
            ["ask_hash", "ask_code"] if receipt or q.mode == "demo" else ["ask_code", "ask_hash"]
        )
        if q.question and q.guestbook:
            options.append("extract_entry")
        return options

    if (
        not past
        and not receipt
        and re.search(
            r"\blimit[\s-]+(?:orders?|buys?|sells?|swaps?)\b|\b(?:buy|sell) limit\b", question
        )
    ):
        return ["guide_limit_order"]

    lookup = re.search(r"\b(track|trace|find|verify|check|where|status|history)\b", question)
    if lookup and not receipt and re.search(r"\b(entry|entries)\b", question):
        return ["ask_activity"]
    if not past and not lookup and not re.search(r"\bbalances?\b", question):
        if re.search(r"\bfirst (fuji )?transaction\b", question):
            return ["guide_basics", "first_post", "ask_topic"]
        topic = guide(question)
        if topic and (
            topic
            in (
                "guide_send",
                "guide_buy",
                "guide_usd",
                "guide_usdc",
                "guide_swap",
                "guide_bridge",
                "guide_basics",
            )
            or re.search(r"\b(what|explain|learn|how (can|do|to)|teach|faucet)\b", question)
        ):
            return [topic]
    if re.search(r"\b(activity|history|receipts|transactions)\b", question) or (
        q.address and receipt
    ):
        return ["ask_activity"]
    if movement and not receipt:
        return ["ask_transfer"]
    if past or receipt or not (q.question or q.address):
        return ["ask_hash"]
    if q.address:
        return ["check_balances", "ask_address"]
    if re.search(r"\b(balances?|funds|money|how much (gas|avax)|my (tokens?|avax))\b", question):
        return ["ask_address"]
    return ["ask_topic", "ask_address", "ask_transfer", "ask_activity", "ask_hash", *GUIDES]

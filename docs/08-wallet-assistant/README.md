# Fuji Rescue: a MetaMask assistant for first-time builders

[Run and configure the Lab](../../README.md) · [Issue briefs](issues.md) · [Verification and pilot log](pilot.md)

[Figma design brief](figma-design.md) · [Desktop reference SVG](figma-rescue.svg)

**Product goal:** Take a beginner from “Where are my funds?” through a first MetaMask-approved transaction to deploying their own guestbook on Avalanche Fuji. If they get stuck, explain what happened with on-chain evidence before suggesting another action.

Start a chat with **Check a transaction** to check an existing attempt or **Balances & transfers** to diagnose gas or transfer problems. **Guestbook entry** and **Create a guestbook** offer live Fuji lessons. Each send requires its own preview and a deliberate MetaMask approval.

For **Send tokens** and **Interact with a contract**, see the [chat command examples](../wallet-actions.md). These editors use your explicit inputs, independently of the guided guestbook deployment.

You can also leave **All topics** on and ask a question. Try “Check my balance” and reply with a public wallet address, or “My first transaction” to review a suggested tutorial. The assistant works locally without an API key. [Opting in to Grok](../../README.md#optional-grok-integration) enables model routing with a maximum of three tool calls per question. A model outage falls back to local rules. Neither mode can sign for you.

## Quick Lab walkthrough

1. **Try a demo without a wallet → Try a wrong message.** Ask the learner which transaction proves `ALP-42`. Both executed successfully. The **Intent vs. reality** cards show which one recorded the assigned message.
2. Expand **Investigation** to inspect the recorded steps. Ask **“Did it actually work?”** to recheck the same simulated receipt. [More follow-ups](../receipt-lookup.md#follow-up-in-the-same-chat).
3. For a live, read-only exercise, choose **Balances & transfers → Wallet health check**. Explain [which services receive the public address](../funds.md#wallet-health-check). Compare the gas balance with a later simulation and inspect the newest outgoing receipt if available.

## What belongs in the competition?

The [event rules](https://hub.team1.network/events/grok-build-hackathon-vienna-3o0w) accept testnet projects and require a working prototype, meaningful Avalanche integration, an agentic workflow and core development during the event. **Read-only is our [design decision](../04-agent-and-fuji.md)**. Neither competition plan needs a wallet connection, a network switch or a signature.

Disclose the Lab and follow the [eligibility decision](../02-rules.md). Build independently in the event window without reusing Lab code, prompts, tests, assets or services.

- **Plan A, only if Team1 accepts the overlap:** Show two successful Fuji transactions to the same guestbook. Only one contains the expected message. Let the student explain why the other receipt doesn't count.
- **Plan B, if unclear or declined:** Replace receipt search entirely with “Can my class start?” Check Fuji, then contract code, then `total()` only if code exists. Stop on a missing deployment or unavailable RPC. A readable counter doesn't prove writes work.

Plan A makes technical execution (25%) and Avalanche integration (20%) visible in verifiable evidence. Grok's choice of tools demonstrates agent behavior (20%). The misleading second receipt is the creative part (15%). **Market need (20%) is the open question:** the [tutorial documents the missing link](../07-sources.md), but we don't know how often students sign twice.

## How to help someone who's stuck

First establish the expected workshop contract and exact public task text independently of the receipt. Grok can ask a question, search events or inspect a receipt. Limit it to three read-only tool calls per question. Application code decides the result.

| What the student sees | What to check | What to tell them |
|---|---|---|
| “The link disappeared.” | Search [up to 2,000 blocks](../verification.md) in selected 100-block windows for exact `Signed` events. Verify a unique candidate by hash. | Only on a verified match: “Entry found. No need to sign again.” Show the block, hash and [Fuji Explorer](https://explorer-test.avax.network/c-chain) link. |
| “I have a hash.” | Skip the search. Check receipt status, block hash, destination, event source, signer, time and exact message against the [verification rules](../04-agent-and-fuji.md). | Separate execution from task completion. For example: “Succeeded, but recorded `WIEN-71` instead of `WIEN-17`.” |
| “It reverted.” | Confirm `status = 0`. Explain a specific cause only when supported by evidence. | “This attempt failed.” Check the input before considering a new attempt. |
| Two matches, no match in range, missing receipt, inconsistent data or RPC timeout | Ask for a hash or public sender to narrow matches, or recheck later. Show what was searched. | “Unresolved.” Never turn uncertainty into a retry prompt. |

## “Where are my funds?”

Start with a pasted public address or let the student select a MetaMask account. Ask which network, asset and transfer they expected. **No signature is needed to look.**

1. Verify [Avalanche Fuji C-Chain](https://build.avax.network/docs/primary-network) (`43113`) on the public RPC `https://api.avax-test.network/ext/bc/C/rpc`. Show the address, chain and block checked. Fuji test AVAX is separate from mainnet AVAX.
2. Read native AVAX with `eth_getBalance`. For a known token, call `balanceOf(address)` on its trusted contract with `eth_call`. A zero native balance can coexist with a token balance and leave the student without gas.
3. If given a hash, compare the transaction, receipt and relevant token transfer events with the expected recipient, asset contract and amount. A token transaction's `to` can be the token contract rather than the recipient.
4. Choose **Discover** to sample up to 20 transactions and 20 token contracts via the [Avalanche Data API](../funds.md). Open a candidate in the transfer checker. Confirm the recipient, contract and expected amount independently, then choose **Trace transfer**.

Report “zero on this network at this block” separately from “couldn't check.” One address lookup cannot locate every asset, establish ownership, reverse a transfer or recover lost keys. Tell users which providers receive the address. Keep API keys server-side, send only necessary context to Grok with consent, and treat on-chain text as untrusted data.

## Publish one public guestbook entry

Choose **Guestbook entry → How to post a message → Show posting steps**. Only the browser builds the wallet request. Never share a seed phrase or private key.

1. **Prepare.** Use a separate test account on Fuji and get [test AVAX](https://build.avax.network/console/primary-network/faucet) for gas. If this is a previous attempt, resolve it first. Start a new entry only on explicit request.
2. **Check your destination.** Choose **Check workshop guestbook**. If it is unavailable or misconfigured, ask the facilitator to check the [pinned build](../guestbook.md). Choose **Write a public message** and reply with 1–280 UTF-8 bytes, such as `WIEN-17`. It will be stored permanently on Fuji.
3. **Preview message and fee.** Review the amount, message, gas estimate and available test AVAX. The builder sets `from` to the selected account, `to` to the approved deployment, `value` to `0x0` and `data` to the app's ABI encoding of `sign(string)` with the reviewed text. The API simulates the same call. Choose **Cancel preview** to stop. A preview expires after 60 seconds. A higher fee requires a fresh review.
4. **Review in MetaMask.** Compare the sender, network, guestbook, zero value and final fee in MetaMask. You may reject the request. The browser invalidates previews on account, network or input changes and never resubmits automatically.
5. **Verify.** Save the returned hash. Choose **Check status** to verify the mined call, receipt and matching `Signed` event. If the hash is missing, check MetaMask activity. Reloading this tab can restore a saved attempt without reopening the prompt. Which message in the event proves you completed the task?

**Example rescue:** The contract rejects a message with `InvalidMessageLength()`. Show the byte count, explain why an emoji can occupy several bytes, and let the student shorten the text. Rebuild and simulate the edited call before opening MetaMask. For an unfamiliar contract, show the available evidence and stop rather than guessing a fix.

## First contract tutorial

1. Choose **Create a guestbook → How to create a guestbook → Show setup steps**. Use **Already created one?** for an existing deployment. Otherwise connect a dedicated Fuji account and review the [source, compiler and hashes](../guestbook.md).
2. Choose **Preview setup fee**. Creation uses the pinned bytecode, zero value and no recipient. Compare the deployer and fee. You can cancel here or reject in MetaMask.
3. For an intended deployment, choose **Review in MetaMask**. After manual approval, save the hash and choose **Check status**. The Lab checks the actual creation transaction, receipt, `contractAddress`, runtime and `total()`.
4. Copy the verified address and open it in the explorer via the receipt. **Write a message here** uses this deployment with the same account. Posting needs its own simulation and confirmation.

## Workshop validation

Run the [five-student pilot](pilot.md) against the workshop guide plus explorer. Aim for four of five finding the correct receipt unaided within 60 seconds and **zero false confirmations**. Separately observe whether students can identify a missing gas balance, reject a preview, verify their first transaction and locate their deployed contract. Record where they need help and use that to prioritize fixes.

# Fuji Rescue: a MetaMask assistant for first-time builders

**Product goal:** Take a beginner from “Where are my funds?” through a first MetaMask-approved transaction to deploying their own guestbook on Avalanche Fuji. If they get stuck, explain what happened with on-chain evidence before suggesting another action.

The [existing Lab](../../README.md) can already use MetaMask as an optional sender filter, request a switch to Fuji, and check receipts. It never signs or sends. **All features below are in scope for the product.** The backlog describes work to deliver, not current capabilities.

## Split the work

Use the [issue briefs](issues.md) for acceptance criteria and [GitHub Issues](https://github.com/timfewi/avax-workhub-bf/issues) for assignments. Claim one ticket per person to start. The letters are suggested work areas, not assigned people.

| Area | Start independently | Follow-up work |
|---|---|---|
| A · Wallet and browser | [#1 Account and network context](https://github.com/timfewi/avax-workhub-bf/issues/1) | [#10 MetaMask confirmation and tracking](https://github.com/timfewi/avax-workhub-bf/issues/10) |
| B · Chain data | [#3 Balances and gas](https://github.com/timfewi/avax-workhub-bf/issues/3) | [#4 Transfer tracing](https://github.com/timfewi/avax-workhub-bf/issues/4), [#5 indexed discovery](https://github.com/timfewi/avax-workhub-bf/issues/5) |
| C · Rescue and learning | [#2 Evidence-based diagnosis](https://github.com/timfewi/avax-workhub-bf/issues/2) | [#6 Grok routing](https://github.com/timfewi/avax-workhub-bf/issues/6), [#11 first transaction](https://github.com/timfewi/avax-workhub-bf/issues/11), [#13 pilot](https://github.com/timfewi/avax-workhub-bf/issues/13) |
| D · Contracts | [#7 Reviewed template and readiness](https://github.com/timfewi/avax-workhub-bf/issues/7) | [#8 Payload builder](https://github.com/timfewi/avax-workhub-bf/issues/8), [#9 simulation](https://github.com/timfewi/avax-workhub-bf/issues/9), [#12 deployment](https://github.com/timfewi/avax-workhub-bf/issues/12) |

**Integration order:** First ship read-only rescue and funds discovery. Then enable reviewed guestbook calls and the guided first transaction. Finally enable contract creation and run the complete workshop. Develop each area against fixtures while its dependencies are in progress. For two people, pair A with C and B with D.

**Shared boundaries:** Use Fuji C-Chain only. A pasted address is sufficient for reads. The browser owns wallet state and approval. The API reads public data and validates evidence. Grok can suggest a supported intent, never a recipient, arbitrary transaction bytes or a send operation. Only explicit user actions can open MetaMask. A tutorial deployment becomes a target only after verification and user selection.

## What belongs in the competition?

The [event rules](https://hub.team1.network/events/grok-build-hackathon-vienna-3o0w) accept testnet projects and require a working prototype, meaningful Avalanche integration, an agentic workflow and core development during the event. **Read-only is our [design decision](../04-agent-und-fuji.md)**. Neither competition plan needs a wallet connection, a network switch or a signature.

Disclose the Lab and follow the [eligibility decision](../02-regeln.md). Build independently in the event window without reusing Lab code, prompts, tests, assets or services.

- **Plan A, only if Team1 accepts the overlap:** Show two successful Fuji transactions to the same guestbook. Only one contains the expected message. Let the student explain why the other receipt doesn't count.
- **Plan B, if unclear or declined:** Replace receipt search entirely with “Can my class start?” Check Fuji, then contract code, then `total()` only if code exists. Stop on a missing deployment or unavailable RPC. A readable counter doesn't prove writes work.

Plan A makes technical execution (25%) and Avalanche integration (20%) visible in verifiable evidence. Grok's choice of tools demonstrates agent behavior (20%). The misleading second receipt is the creative part (15%). **Market need (20%) is the open question:** the [tutorial documents the missing link](../07-quellen.md), but we don't know how often students sign twice.

## How to help someone who's stuck

First establish the expected workshop contract and exact public task text independently of the receipt. Grok can ask a question, search events or inspect a receipt. Limit it to three read-only tool calls per question. Application code decides the result.

| What the student sees | What to check | What to tell them |
|---|---|---|
| “The link disappeared.” | Search `Signed` events on the configured guestbook in a fixed 100-block window. Verify a unique candidate by hash. | Only on a verified match: “Entry found. No need to sign again.” Show the block, hash and [Fuji Explorer](https://explorer-test.avax.network/c-chain) link. |
| “I have a hash.” | Skip the search. Check receipt status, block hash, destination, event source, signer, time and exact message against the [verification rules](../04-agent-und-fuji.md). | Separate execution from task completion. For example: “Succeeded, but recorded `WIEN-71` instead of `WIEN-17`.” |
| “It reverted.” | Confirm `status = 0`. Explain a specific cause only when supported by evidence. | “This attempt failed.” Check the input before considering a new attempt. |
| Two matches, no match in range, missing receipt, inconsistent data or RPC timeout | Ask for a hash or public sender to narrow matches, or recheck later. Show what was searched. | “Unresolved.” Never turn uncertainty into a retry prompt. |

## “Where are my funds?”

Start with a pasted public address or let the student select a MetaMask account. Ask which network, asset and transfer they expected. **No signature is needed to look.**

1. Verify [Avalanche Fuji C-Chain](https://build.avax.network/docs/primary-network) (`43113`) on the public RPC `https://api.avax-test.network/ext/bc/C/rpc`. Show the address, chain and block checked. Fuji test AVAX is separate from mainnet AVAX.
2. Read native AVAX with `eth_getBalance`. For a known token, call `balanceOf(address)` on its trusted contract with `eth_call`. A zero native balance can coexist with a token balance and leave the student without gas.
3. If given a hash, compare the transaction, receipt and relevant token transfer events with the expected recipient, asset contract and amount. A token transaction's `to` can be the token contract rather than the recipient.
4. For unknown tokens or broader history, evaluate the [Avalanche Data API](https://build.avax.network/docs/api-reference/data-api). Check Fuji coverage, credentials, pagination and quotas first. Treat indexed results as leads and verify important transfers on-chain.

Report “zero on this network at this block” separately from “couldn't check.” One address lookup cannot locate every asset, establish ownership, reverse a transfer or recover lost keys. Tell users which providers receive the address. Keep API keys server-side, send only necessary context to Grok with consent, and treat on-chain text as untrusted data.

## First transaction tutorial: one public guestbook entry

**Grok proposes the action, the app builds the payload, and MetaMask asks the user to approve, signs and broadcasts.** Connecting grants account access, not permission to spend. Never request a seed phrase or private key.

1. **Prepare.** Use a separate test account on Fuji and get [test AVAX](https://build.avax.network/console/primary-network/faucet) for gas. If this is a previous attempt, resolve it first. Start a new entry only on explicit request.
2. **Preview.** For the [reference guestbook](https://github.com/avalancheteam1/workshops/blob/16aca74d4e7f47719af171a20a0eaec2e583badf/workshops/guestbook/assets/Guestbook.sol#L30-L55), accept 1–280 UTF-8 bytes. Show: “Publish `WIEN-17` permanently on Fuji. Send 0 AVAX. Network fee applies.” Display the full account, contract, method and estimated fee.
3. **Build and check.** Set `from` to the selected account, `to` to the approved deployment, `value` to `0x0` and `data` to the app's ABI encoding of `sign(string)` with the reviewed text. Reject model-supplied raw calldata, other methods and token approvals. [Simulate and estimate gas](https://ethereum.org/developers/docs/apis/json-rpc/) with the same fields. Stop on failure; simulation cannot guarantee inclusion or success.
4. **Review in MetaMask.** Invalidate the preview if the account, chain or input changes. Recheck before calling [`eth_sendTransaction`](https://docs.metamask.io/metamask-connect/evm/reference/json-rpc-api/eth_sendTransaction/) from the browser on the student's click. Rejection ends the flow. Never automatically resubmit.
5. **Verify.** Save the returned hash for the student. It means submitted, not completed. Check the receipt and matching `Signed` event. Ask: “Which field proves it was your message?”

**Example rescue:** The contract rejects a message with `InvalidMessageLength()`. Show the byte count, explain why an emoji can occupy several bytes, and let the student shorten the text. Rebuild and simulate the edited call before opening MetaMask. For an unfamiliar contract, show the available evidence and stop rather than guessing a fix.

## First contract tutorial

Let students inspect a fixed, reviewed guestbook template and deploy their own copy on Fuji. Pin the source, compiler settings and creation bytecode. Explain deployment fees and request a separate MetaMask confirmation. Check the successful receipt's `contractAddress`, compare deployed code with the expected runtime and read `total()`. Posting the first message is a separate transaction.

## Workshop validation

Run the [five-student pilot](../06-pilot.md) against the workshop guide plus explorer. Aim for four of five finding the correct receipt unaided within 60 seconds and **zero false confirmations**. Separately observe whether students can identify a missing gas balance, reject a preview, verify their first transaction and locate their deployed contract. Record where they need help and use that to prioritize fixes.

# Fuji Rescue product backlog

[Roadmap](README.md) · [GitHub Issues](https://github.com/timfewi/fujirescue-app-bf/issues)

Each section is one assignable issue. Use the `FR-XX` identifier when coordinating across branches. **Start in parallel:** FR-01, FR-02, FR-03 and FR-07. Dependencies mean required for integration; agree on example inputs and outputs early. All work targets the Lab product on Fuji, outside the competition submission.

## FR-01: Share MetaMask account and network state across the assistant

**Area:** A · Wallet · **Depends on:** none

Extend `web/src/wallet.ts` and `web/src/MetaMask.tsx` so a student can inspect any public address without accidentally using it as a signing account.

- [ ] Keep pasted addresses separate from the connected account. Show both when they differ; connecting alone sends nothing to the API.
- [ ] Support connect, disconnect and explicit switch/add Fuji (43113). Show a useful read-only path if the extension is missing or access is declined.
- [ ] Invalidate outstanding previews on account, network or provider changes, including disconnect. Ignore stale asynchronous results.
- [ ] Test these transitions in `web/src/wallet.test.ts` with a mock provider. No read action requests a signature.

## FR-02: Explain missing, failed and mismatched guestbook transactions

**Area:** C · Rescue · **Depends on:** none

Extend `api/chain.py`, `api/models.py` and `web/src/Report.tsx` so “Did it work?” distinguishes successful execution from completing the intended task.

- [ ] Accept a hash directly or search a bounded range for the exact public message. Present the range, candidates and missing inputs.
- [ ] Compare the receipt, block and `Signed` event with the independently supplied contract, text and optional sender. Show the hash, block and Fuji Explorer link.
- [ ] Explain verified, wrong text/contract/sender, reverted, ambiguous and unresolved cases with an actionable next step. A missing receipt is not a failure; do not suggest resubmission.
- [ ] Add regression cases for two green receipts with different texts, incomplete RPC data and a duplicate code. Keep unproven revert causes unknown.

## FR-03: Show Fuji AVAX, known token balances and gas readiness

**Area:** B · Chain data · **Depends on:** none

Add a read-only balance lookup for a pasted address. Expose the result to the UI and the agent through a typed API. Start in `api/rpc.py`, `api/models.py` and `api/main.py`.

- [ ] Validate the address and RPC chain. Read native AVAX and configured ERC-20 balances at a common block. Display exact amounts using token decimals, address, chain and block.
- [ ] Distinguish zero, unsupported assets and failed reads. Explain why tokens can be present without native gas and link to the Fuji faucet.
- [ ] Show which provider receives the address. Keep the RPC destination fixed and allow only the required read methods.
- [ ] Test zero AVAX with nonzero tokens, large integer amounts, bad addresses, wrong chain, partial failure and throttling.

## FR-04: Trace a missing transfer from its transaction hash

**Area:** B · Chain data · **Depends on:** FR-03

Help a student reconcile a reported transfer with an expected Fuji recipient, asset and amount. Reuse the read transport and balance display.

- [ ] Compare native transfers with the actual sender, recipient and value. For supported ERC-20s, match `Transfer` events from the expected contract, not just the transaction destination.
- [ ] Show the observed and expected values, execution status, block and explorer link. Separate historical movement from the current wallet balance.
- [ ] Explain wrong recipient, wrong token, amount mismatch, revert and unknown outcomes. Do not promise recovery or infer ownership.
- [ ] Test multiple events, a lookalike event from another contract, missing receipts and unsupported internal transfers.

## FR-05: Discover tokens and recent activity by address

**Area:** B · Chain data · **Depends on:** FR-03, FR-04

For users without a hash, integrate indexed discovery behind the read-only API. Evaluate the Avalanche Data API's EVM endpoints for Fuji first.

- [ ] Document verified chain coverage, credentials, quotas and pagination. Keep secrets server-side. If Fuji is unsupported, document the blocker and preserve manual lookups.
- [ ] Show token contracts, recent transfers, source, freshness and coverage. Bound page counts and stop on throttling. Treat metadata as untrusted text.
- [ ] Open a candidate in the transfer checker and verify material claims with Fuji RPC. Never call indexed results a complete portfolio.
- [ ] Test empty, paginated, duplicated, stale and unavailable results. A failed provider must not display a zero balance.

## FR-06: Route support questions through Grok with evidence and consent

**Area:** C · Agent · **Depends on:** FR-02, FR-03, FR-04

Extend `api/agent.py` and the question UI to handle receipt rescue, balances, transfer diagnosis and requests to start a tutorial.

- [ ] Choose the relevant read tool or ask for missing context. Show actual tool results. Stop after three tool calls per question and preserve deterministic verdicts.
- [ ] Return a structured tutorial or guestbook intent for user review. The model cannot choose the target contract, provide raw calldata, switch networks or call a wallet.
- [ ] Obtain consent before using Grok, minimize transmitted data and preserve local mode and visible fallback. Treat on-chain strings as data.
- [ ] Test different tool paths, ambiguous input, model outage, malicious token text and attempted tool calls outside the allowlist.

## FR-07: Pin the guestbook template and check deployment readiness

**Area:** D · Contracts · **Depends on:** none

Prepare the reviewed contract shared by the call builder and deployment tutorial. Use the [Team1 guestbook source](https://github.com/avalancheteam1/workshops/blob/16aca74d4e7f47719af171a20a0eaec2e583badf/workshops/guestbook/assets/Guestbook.sol) and the existing `scripts/verify_guestbook.py` integration check.

- [ ] Record attribution, source revision, compiler version/settings, ABI, creation bytecode and expected runtime hash. Document reproducible generation and comparison.
- [ ] Check Fuji, the configured address, deployed runtime and `total()` in order. Stop before calling an empty or unexpected deployment. A readable counter alone is insufficient.
- [ ] Show the workshop facilitator a ready, misconfigured or unavailable result. A search address never becomes a write target automatically.
- [ ] Verify a correct local deployment, empty address, wrong runtime, failed read and RPC outage. Document how to repeat the checks.

## FR-08: Build and decode a constrained guestbook transaction

**Area:** D · Contracts · **Depends on:** FR-07

Build a deterministic browser-side transaction from the student's reviewed text and selected account. Provide sample inputs and outputs for simulation and wallet integration.

- [ ] Accept only a verified Fuji guestbook, the connected sender, `sign(string)` and zero AVAX value. Validate 1–280 UTF-8 bytes and preserve exact text.
- [ ] Encode the call from the pinned ABI. Decode the generated bytes back to the reviewed method and text before handing off the preview.
- [ ] Reject arbitrary targets, additional methods, token approvals, nonzero value and model-supplied bytes. Never invoke MetaMask from the builder.
- [ ] Test Unicode boundaries, empty text, tampering and an encoding round trip against the reference contract.

## FR-09: Simulate the exact call and explain errors before approval

**Area:** D · Contracts · **Depends on:** FR-03, FR-08

Add a read-only preflight for the reviewed Fuji call and a plain-language preview of its effects. Coordinate the RPC allowlist with the balance owner.

- [ ] Simulate and estimate gas for the same sender, destination, value and data. Bind results to the chain, inputs and block; expire stale previews.
- [ ] Show the full addresses, public message, permanence, amount, estimated network fee and available AVAX. State that simulation does not guarantee success.
- [ ] Block handoff on insufficient gas funds, revert, changed inputs or unavailable checks. Explain supported errors such as `InvalidMessageLength()` without inventing causes.
- [ ] Test failed simulation, malformed responses, fee changes and stale results after editing. No simulation can broadcast.

## FR-10: Request MetaMask approval once and verify the submitted transaction

**Area:** A · Wallet · **Depends on:** FR-01, FR-02, FR-09

Wire the reviewed transaction into the browser wallet. Keep signing and broadcasting out of Grok and the server.

- [ ] Enable **Review in MetaMask** only for a valid current preview. Recheck account, Fuji chain and payload immediately before `eth_sendTransaction`. Require a deliberate click and prevent duplicate prompts.
- [ ] Handle cancellation, wallet errors and uncertain submission without automatic retries. Preserve a returned hash and offer a read-only status check.
- [ ] Distinguish submitted, pending, reverted, confirmed and unresolved. Verify the actual transaction and matching event against the reviewed intent before claiming completion.
- [ ] Mock rejection, double-click, account/network changes, timeout after submission and a mismatched receipt. Disable writes in demo mode.

## FR-11: Guide a beginner through their first Fuji transaction

**Area:** C · Learning · **Depends on:** FR-06, FR-10

Build an English, step-by-step lesson reachable from the home screen and an assistant suggestion. Reuse the wallet, gas, preview and receipt flows.

- [ ] Guide the learner through a test account, Fuji, faucet, short public message, gas review, optional cancellation and wallet confirmation.
- [ ] If an earlier submission is unresolved, offer receipt rescue rather than a repeat. Resume by hash without reopening the wallet prompt.
- [ ] Show the verified `Signed` event and ask which message proves the task. Contrast it with a successful but different entry.
- [ ] Exercise the complete flow with keyboard navigation, missing wallet, zero AVAX, cancellation and success. Clearly label simulated examples.

## FR-12: Guide a beginner through deploying and verifying a first contract

**Area:** D · Contracts · **Depends on:** FR-07, FR-10

Add a dedicated Fuji creation flow for the reviewed guestbook. Keep the normal call builder restricted to `sign(string)`.

- [ ] Display the source, compiler settings, artifact identity, deployer and fee. Build a zero-value creation transaction with no `to` using only the pinned creation bytecode.
- [ ] Simulate and estimate creation, reuse wallet protections, and request a separate explicit MetaMask approval. Reject altered artifacts and wrong chains.
- [ ] Check the actual transaction, successful receipt, `contractAddress`, runtime and `total()`. Provide a copyable address and explorer link.
- [ ] Test rejection, missing address, wrong runtime and successful deployment on a local chain. Allow explicit selection of a verified deployment; a first post always requires its own preview and approval.

## FR-13: Verify the full workshop journey and run the five-student pilot

**Area:** C · Workshop QA · **Depends on:** FR-05, FR-11, FR-12

Update the root README and product walkthrough with implemented behavior, setup, supported contracts and data limits. Keep the competition record separate.

- [ ] Run `bun run check` and the documented Ruff checks. Exercise the local contract integration and record any blocked checks.
- [ ] Rehearse address lookup, missing funds, failed interaction, cancellation, first post and deployment on Fuji with a dedicated test wallet. No mainnet writes or automated wallet approvals.
- [ ] Compare receipt selection against the guide and explorer with five volunteers. Record anonymous time, correctness, help needed and repeat-signing decisions. Target four of five unaided in 60 seconds with zero false confirmations.
- [ ] Record tutorial outcomes separately. Clearly distinguish simulated, internal and observed results. File reproducible defects and treat any false confirmation or unintended send as a release blocker.

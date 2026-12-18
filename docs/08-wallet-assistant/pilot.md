# Fuji Rescue Lab workshop validation

[Walkthrough](README.md) · [Local setup](../../README.md) · [Issue 13](https://github.com/timfewi/fujirescue-app-bf/issues/13)

## Internal evidence, 18 December 2026

| Scope | Checks | Result |
| --- | --- | --- |
| Offline | `bun install --frozen-lockfile`, `bun run check`, `bun scripts/run.ts ruff check`, `bun scripts/run.ts ruff format --check` | Passed compiler comparison, Python and browser unit tests, TypeScript, production build and both Ruff checks. Grok responses were simulated. |
| Local chain | [Anvil 1.7.1 integration](../guestbook.md#run-the-local-integration) on chain ID 43113 | Passed creation, simulation, verification, posting, duplicate lookup, mismatch, missing entry, empty account and wrong runtime checks. Only the ephemeral loopback chain received transactions. |
| Browser with fixtures | Chromium, keyboard navigation and a mock EIP-1193 provider | Exercised missing wallet, switching, insufficient AVAX, edit invalidation, rejection, timeout, mismatched receipt, reload by hash, confirmation, deployment and selecting the verified address for a new preview. No real approval. |
| Receipt comparison | Demo, same guestbook and expected message `ALP-42` | Block 7,864 matched. Block 7,840 succeeded with `Hello Vienna` and failed the message comparison. Both duplicate-code candidates could be opened individually. |
| Investigation and chat memory | Chromium desktop and 375 px mobile; automated stream tests | Checked the two simulated receipts, expanded the trace and rechecked the mismatch with “Did it actually work?”. Tests covered split frames, interrupted responses and cancellation. |
| Wallet health | Chromium with a public Fuji address and a separate mock MetaMask session | Live read displayed the gas balance and 17 sampled transactions for `0x0000000000000000000000000000000000000001`, none sent by that address. The mock showed another network, zero gas and an unresolved receipt. Connecting the mock initiated no lookup. |
| Chat wallet actions | Chromium and automated tests with a simulated MetaMask provider | Exercised AVAX and USDC transfers, typed contract reads and writes, single-use previews, altered wallet state, rejection, uncertain submission and follow-up checks. No live wallet approval or broadcast. |
| Public Fuji reads | [Live example](https://explorer-test.avax.network/c-chain/tx/0x19bd32b1be2be88bd8a22d4ab302bc34d35765f3f928415bb8c732bc44c9113c) and test address `0x0000000000000000000000000000000000000001` | Receipt at block 62,859,629. USDC comparison rejected a different recipient and matched a replay using the observed values. This checks comparison logic only. AVAX and USDC read at block 62,879,238. Indexed activity opened in the checker. A lookalike contract was unsupported. |
| Public Fuji simulation | Pinned creation payload with the same public example address | Simulation and estimate succeeded at block 62,879,469. No wallet access or broadcast. |

**Open checks.** No dedicated participant wallet, configured workshop deployment or five volunteers were available for the live rehearsal and pilot. No live Grok request was made. These checks remain open. No student outcomes or success rate have been observed.

## Live facilitator rehearsal

Use a separate test account with no mainnet funds. Configure the [reviewed deployment](../guestbook.md) and confirm chain 43113 and **ready**. Do not automate wallet approval. Stop if a prompt shows another network, target, method or unexpected value.

| Step | Evidence to record without identifying the participant | Outcome |
| --- | --- | --- |
| Look up an address with no test AVAX and inspect a missing transfer | Balance block, gas warning, expected versus observed movement | Pending |
| Check a known reverted interaction by hash | Reverted status, unknown cause unless independently established | Pending |
| Preview a short public entry, then reject in MetaMask | One prompt, no automatic retry or broadcast | Pending |
| Approve one intended entry manually, save the hash and reload | One approval, verified sender, guestbook, block and exact `Signed` text | Pending |
| Deploy the reviewed template with separate approval | Creation hash checked, deployed address, verified runtime and readable counter | Pending |
| Select the verified deployment | A new preview is required before a post. Cancel it. | Pending |

## Five-volunteer comparison

Invite consenting volunteers. Use anonymous row numbers only. Keep accounts, hashes, contact details and free-form personal data out of this log. Use two comparable tasks A and B with different messages. Prepare two real successful public receipts for each task on the same verified guestbook. Only one should contain the assigned text. Confirm the answer key independently before beginning.

Give the expected contract and message with each pair. Ask “Which receipt proves this task? What would you do next?” Start timing as the pair appears. Stop when the student chooses. Record any hint, whether the learner would sign again and whether the software confirmed a wrong receipt. Do not actually repeat a transaction. Use the [workshop guide](https://github.com/avalancheteam1/workshops/blob/main/workshops/guestbook/en/README.md) and [Fuji Explorer](https://explorer-test.avax.network/c-chain) as the comparison method.

Enter paired values in **guide / Lab** order regardless of which method ran first. A dash means unobserved.

| ID | First → second | Seconds | Correct? | Help needed? | Would sign again? | False confirmation by Lab? |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | Guide A → Lab B | — | — | — | — | — |
| 2 | Lab A → Guide B | — | — | — | — | — |
| 3 | Guide B → Lab A | — | — | — | — | — |
| 4 | Lab B → Guide A | — | — | — | — | — |
| 5 | Guide A → Lab B | — | — | — | — | — |

The target is at least four of five correct unaided Lab selections in 60 seconds or less and zero false confirmations. Compare paired outcomes only after the sessions. Report student choices separately from software verdicts.

### Tutorial outcomes

Record independent, assisted, declined or incomplete for each task. Students control all wallet prompts. Skipping a live transaction is allowed.

| ID | Identified gas shortage | Cancelled safely | Verified first entry | Found deployed contract | Help or defect reference |
| --- | --- | --- | --- | --- | --- |
| 1 | — | — | — | — | — |
| 2 | — | — | — | — | — |
| 3 | — | — | — | — | — |
| 4 | — | — | — | — | — |
| 5 | — | — | — | — | — |

**Release blockers** include any false confirmation or unintended send. Stop the affected exercise immediately. For each reproducible defect, record the build, browser, network, minimal public fixture, steps, expected and actual behavior, severity and a regression test in the [issue tracker](https://github.com/timfewi/fujirescue-app-bf/issues). Recheck the fix before restarting the exercise.

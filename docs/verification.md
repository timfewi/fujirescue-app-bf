# How receipt verification works

A receipt answers whether a transaction succeeded. To verify a guestbook entry, Fuji Rescue Lab also checks which contract received the transaction and what that contract recorded.

## Investigation and intent

Chat displays steps as the server records them. Expand **Investigation** after a lookup to review the trace and whether the Lab used local rules, OpenRouter or local fallback. These are recorded checks, not a count of model calls. **Replay check** uses the saved result.

**Intent vs. reality** displays transaction status separately from the outcome. It compares only supplied expectations and marks missing evidence as unverified. A sender match alone verifies no message. When the agent follows a mismatched receipt with a separate message search, the original receipt and the search result are labeled separately. A later match cannot change the first receipt.

`POST /api/investigate` and `POST /api/verify-post` return JSON by default. Add `?stream=true` for `application/x-ndjson`: one `{"step": ...}` record per trace step followed by `{"result": ...}` containing the complete result. Only the final result supplies a verdict. If the stream ends early, recheck the original hash. Browsers without streaming text support use the JSON response.

## From entry text to a transaction hash

The Lab checks the Fuji chain ID (43113) and records the latest block height. It uses that height for the guestbook query and as the end of the search range.

1. **Find matching entries.** The Lab reads up to four pages of 32 entries from the [guestbook](https://github.com/ahmedali8/avalancheteam1-builders-brunch-workshops/blob/main/packages/guestbook/contracts/src/Guestbook.sol). It compares the message bytes and optional sender, excluding entries older than the first block in the range.
2. **Locate the relevant blocks.** The Lab divides up to 2,000 blocks into windows of 100. A binary search compares each matching timestamp with window end times. If a timestamp falls on a boundary, the Lab also checks the next window because consecutive blocks can share a timestamp.
3. **Compare events with entries.** The Lab requests `Signed` events from the selected windows using `eth_getLogs`. The senders and timestamps must agree with the guestbook records. A single matching transaction proceeds to the receipt check.

A search that reaches the page limit before covering the range is incomplete. More than four matching entries require a narrower query. With two to four matching transactions, the Lab returns candidate hashes for individual inspection.

## From a hash to a result

A hash lookup skips the entry search. The Lab checks that the receipt refers to the requested hash and that its block hash matches the block header. It then checks execution status, the expected destination and any supplied sender.

| Result | Evidence |
| --- | --- |
| Transaction confirmed | Execution succeeded. No guestbook address was supplied for verification. |
| Entry verified | Execution succeeded at the expected guestbook. Exactly one matching `Signed` event agrees with the receipt and block, including the sender, transaction hash, block number, block hash and timestamp. The exact expected UTF-8 bytes match the event. |
| Message needed | The receipt has a consistent event, but no expected message was supplied. Enter the text from the assignment. |
| Pending | The network knows the transaction but has not assigned it to a block. |
| Conflicting evidence | The available records disagree. The Lab cannot verify the entry. |

For a lesson submission, `POST /api/verify-post` also compares the mined transaction hash, chain ID, block number and hash, sender, target, zero value and exact `sign(string)` input with the reviewed intent. This endpoint accepts only a signer, guestbook, message and optional hash. It reconstructs the encoding locally. If MetaMask returned no hash, receipt rescue searches the reviewed deployment for that sender and message. A match proves that an entry exists. Check the original hash in wallet activity to identify a specific submission.

A sender match alone cannot establish who controls a wallet. A missing response or a rate limit leaves the outcome unresolved.

## What OpenRouter can do

With [OpenRouter enabled](../README.md#optional-openrouter-integration), the model can write explanations using up to three recent OpenRouter exchanges from the same chat, extract entry text from a question, ask for more information or select a lookup. The backend validates the requested action and computes the result from the evidence. Local rules handle requests when OpenRouter is disabled or unavailable.

[Try the examples](receipt-lookup.md) · [Run the tests](../README.md#run-the-tests)

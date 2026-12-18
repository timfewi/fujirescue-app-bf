# Find a transaction receipt

Paste a Fuji transaction hash or explorer link to check execution. If you lost the hash, choose **Check a transaction → Recent transactions** and paste a public wallet address. To see only transactions sent by that wallet, type `Find receipts from` followed by the address. Choose **Check receipt** to verify a candidate against Fuji RPC. The [activity index](funds.md#indexed-coverage-and-quotas) is a limited sample.

[Run the Lab locally](../README.md#run-locally), then open [Fuji Rescue Lab](http://127.0.0.1:5174). The examples below use simulated data until you choose **Examples → Real Fuji receipt**.

## Practice with the guestbook

1. Choose **Try a demo**. The Lab looks for the exact entry `ALP-42` in the latest 2,000 simulated blocks.
2. Choose **Replay check** and pause the search to see how the entry timestamp narrows the search to 100 blocks. Switch between **Blocks** and **Graph** to see the same comparisons. Column height is decorative.
3. Jump to **Result**, close the replay and open **View report**. Look for **Entry verified** and block **7,864**. The guestbook emitted a matching `Signed` event in a successful transaction.
4. Close the report and choose **Try a wrong message**. Compare **Expected** and **Actual** in **Intent vs. reality**. The guestbook matches, but the message differs. Expand **Investigation** to see which step raised the warning.

The animation replays the backend’s comparisons. Playback speed does not reflect network latency. Replaying a result reuses the data. Selecting an example again starts a fresh check.

## Compare the other examples

| Example | What to look for | What it means |
| --- | --- | --- |
| Wrong guestbook | Different destination | The transaction succeeded, but it went to another address. |
| Wrong message | Intent mismatch | The transaction succeeded at the expected guestbook but recorded `Hello Vienna` instead of `ALP-42`. |
| Two identical messages | Multiple matches | Two transactions recorded `ECHO-09`. Inspect each hash and compare it with your wallet activity. |
| Network unavailable | Incomplete search | The Lab could not read a block range needed for `GAP-10`. Retry the lookup when the service recovers. |
| Failed transaction | Execution failed | The transaction ran, but its changes were rolled back. |

## Follow up in the same chat

- **“What was my last transaction?”** asks for a public address. You can select your connected account or a previous lookup address when offered. **Check newest sent receipt** is available when the sample identifies one newest outgoing transaction.
- **“Did it work?”** rechecks the most recent unambiguous transaction in context. A transfer keeps its recipient, asset and amount. If the Lab needs a hash, choose a receipt or paste one.
- **“Verify my guestbook entry”** after a receipt check keeps the hash and asks for the expected message. When prompted for the literal message, even a question is treated as message text. Cancel with **×** to ask something else.

The chat remembers lookup targets in the current thread. Switching topics clears follow-up context. A new chat starts empty; reopening an earlier chat restores its context. Chats persist in this browser until deleted or site data is cleared. After a reload, use a fresh lookup to check the latest status.

## Check a real transaction

Choose **Examples → Real Fuji receipt** to inspect a public Fuji transaction. A successful lookup shows **Transaction confirmed**. To verify a guestbook entry, the Lab also needs the contract address and a matching event.

For your own lookup, start a new chat. Live checks run by default.

- **With a transaction link**, type `Check my guestbook entry` followed by the explorer URL or public hash. Choose **Verify guestbook entry** after confirmation if the server has no guestbook configured. Reply with the exact message and public guestbook address when asked.
- **With only the message**, choose **Find an entry** under **Guestbook**. Send the exact text. If asked, paste the guestbook address. A public sender address can narrow the results. Connecting MetaMask is optional. A generic transaction check never assumes the guestbook; choose **Recent transactions** there if you only have a public wallet address.

If the search finds no recent match, try the hash from your wallet activity. A hash lookup can check transactions older than the 2,000-block search window.

[How verification works](verification.md) · [Wallet access and privacy](../README.md#optional-metamask-connection)

## Compare two successful receipts

1. Choose **Try a demo**. In the report, confirm that both the expected message and the recorded `Signed` message are `ALP-42`.
2. Choose **Examples → Wrong message**. The Lab checks a different simulated hash against the same expected text.
3. Choose **View report**. Execution succeeded at the same guestbook, but block 7,840 recorded `Hello Vienna`. That receipt cannot prove `ALP-42`.

For live checks, enter the expected message from your task, independently of the receipt. Whitespace matters. For text that looks like a hash or contains line breaks, choose **Find an entry**. Use Shift + Enter for a new line. Use the original hash for pending or unresolved submissions. Never submit another transaction just to find a receipt.

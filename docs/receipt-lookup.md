# Find a guestbook receipt

If your message appears in the guestbook but you lost the transaction link, you can look for the receipt without signing again.

[Run the Lab locally](../README.md#run-locally), then open [Fuji Rescue Lab](http://127.0.0.1:5174). The examples below use simulated data until you choose **Live example**.

## Follow a missing link

1. Choose **Start demo**. The Lab looks for the exact entry `ALP-42` in the latest 2,000 simulated blocks.
2. Pause the search to see how the entry timestamp narrows the search to 100 blocks. Switch between **Blocks** and **Graph** to see the same comparisons. Column height is decorative.
3. Jump to **Result** and open **View report**. Look for **Entry verified** and block **7,864**. The guestbook emitted a matching `Signed` event in a successful transaction.

The animation replays the backend’s comparisons. Playback speed does not reflect network latency. Replaying a result reuses the data. Selecting an example again starts a fresh check.

## Compare the other examples

| Example | What to look for | What it means |
| --- | --- | --- |
| Wrong contract | Different destination | The transaction succeeded, but it went to another address. |
| Duplicate code | Multiple matches | Two transactions recorded `ECHO-09`. Inspect each hash and compare it with your wallet activity. |
| RPC outage | Incomplete search | The Lab could not read a block range needed for `GAP-10`. Retry the lookup when the service recovers. |
| Reverted | Execution failed | The transaction ran, but its changes were rolled back. |

## Check a real transaction

Choose **Live example** to inspect a public Fuji transaction. With no guestbook configured, a successful lookup shows **Transaction confirmed**. To verify a guestbook entry, the Lab also needs the contract address and a matching event.

For your own lookup, choose **Custom search** and **Live**.

- **With a transaction link**, paste the explorer URL or public hash. Add the expected guestbook address under **Guestbook & wallet** if the server has not already set it.
- **With only the message**, enter its exact text and the guestbook address. A public sender address can narrow the results. Connecting MetaMask is optional.

Choose **Check receipt**. If the search finds no recent match, try the hash from your wallet activity. A hash lookup can check transactions older than the 2,000-block search window.

[How verification works](verification.md) · [Wallet access and privacy](../README.md#optional-metamask-connection)

## Compare two successful receipts

1. Choose **Start demo**. In the report, confirm that both the expected message and the recorded `Signed` message are `ALP-42`.
2. Choose **Custom search → Demo → Compare a successful receipt with the wrong text**. The Lab fills in a different simulated hash and the same expected text.
3. Choose **Check receipt → View report**. Execution succeeded at the same guestbook, but block 7,840 recorded `Hello Vienna`. That receipt cannot prove `ALP-42`.

For live checks, enter the expected message from your task, independently of the receipt. Whitespace matters. For text that looks like a hash or contains line breaks, leave the hash field empty and use **Expected guestbook message**. Use the original hash for pending or unresolved submissions. Never submit another transaction just to find a receipt.

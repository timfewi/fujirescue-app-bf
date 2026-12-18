# Fuji Rescue Lab

Learn crypto basics, check balances, find transaction receipts and track transfers on **Avalanche Fuji C-Chain (43113)**. The [Team1 guestbook](https://github.com/avalancheteam1/workshops/blob/main/workshops/guestbook/en/README.md) is an optional practice exercise for posting a message or deploying a first contract. The Lab is separate from the [competition record](docs/README.md).

Receipt and funds checks are read only and work without a wallet. **The two live lessons can send real testnet transactions through MetaMask.** Use a separate test account. Published guestbook messages are public and permanent. Never enter private keys, recovery phrases or personal information.

[Workshop walkthrough](docs/08-wallet-assistant/README.md) · [Issue briefs](docs/08-wallet-assistant/issues.md) · [Checks and pilot status](docs/08-wallet-assistant/pilot.md)

**Design:** [Figma brief and Avalanche-inspired reference screen](docs/08-wallet-assistant/figma-design.md)

## Run locally

From the repository root, run one command. The first run needs internet access. You can start without installing Just, Bun, uv or Python yourself.

| Platform | Command | Prerequisites |
| --- | --- | --- |
| macOS or Linux (glibc) | `./lab` | `sh`, `curl` and `tar` |
| NixOS | `./lab` | Nix with access to `nixpkgs` |
| Windows 10/11 | `.\lab.cmd` | Built-in `curl.exe` and `tar.exe` |

The launcher supports x86-64 and ARM64. It downloads Bun and uv into the ignored `.tools/` directory as needed. uv can download a compatible Python automatically. NixOS uses a temporary Nix shell instead. The launcher installs project dependencies from the lockfiles into `node_modules/` and `.venv/`.

Open [the Lab](http://127.0.0.1:5174) or [the API docs](http://127.0.0.1:8010/docs). Press Ctrl+C to stop both servers. Keep the app on loopback. It has no authentication or per-user billing limits.

If you have Just, `just dev` runs the same launcher. You can also use `./lab setup` to install dependencies only, `./lab check` to run the CI checks or `./lab start` to build and serve the complete app on port 8010. On Windows, replace `./lab` with `.\lab.cmd`.

Use the sun or moon button to switch between light and dark mode. The Lab remembers your choice in this browser when storage is available. The welcome animation shows 2,000 simulated blocks. Pause it with the button beside the blocks or enable reduced motion on your device.

## Try the demo

A guestbook is a public message board. Posting a note records its text, your public wallet address and the time on Fuji. The guestbook has no edit or delete option. Choose **What’s a guestbook?** for an introduction or try the demo without connecting a wallet.

Choose **Try a demo without a wallet**. The **Intent vs. reality** card verifies `ALP-42` at block 7,864. Choose **Try a wrong message**. The transaction at block 7,840 also succeeded at the same guestbook, but recorded `Hello Vienna`. The card highlights the mismatch. Expand **Investigation** to see the checks, or choose **View report** for the receipt.

Demo data works offline after setup with local rules. **Examples → Real Fuji receipt** reads a real public Fuji transaction. Choose **Replay check** to see how a result was found. Arrow keys step through the trace. Reduced motion skips playback.

## Choose a task

Start with a question or choose a topic from the sidebar. **All topics** routes your message. Ask a new question to change topics. When entering an exact guestbook message, use **×** first because the Lab preserves that text literally. Send with Enter, add a line with Shift + Enter and focus the composer with `/`. **New chat** starts over. Recent chats stay in memory until you delete them or reload the page.

Try **“Did it actually work?”** after checking a transaction. The Lab rechecks the same hash and expectations in that chat. **“Verify my guestbook entry”** keeps the hash and asks for the exact message. After a balance lookup, try **“Activity for that wallet”** to send the same public address to the Avalanche Data API. Demo receipts stay in demo mode.

| Goal | Where to start | Evidence and limits |
| --- | --- | --- |
| Learn the basics | Choose **Crypto basics** or ask “How do I send tokens?” or “What is a DEX?” | Chat explains transfers and swaps but cannot initiate them. |
| [Check wallet health](docs/funds.md#wallet-health-check) | Choose **Balances & transfers → Wallet health check** or use the connected account’s wallet menu. | Read test AVAX, sample recent activity and check the newest outgoing receipt when unambiguous. No signature needed. |
| [Find a receipt](docs/receipt-lookup.md) | Paste a hash or explorer link, or type `Find receipts from` followed by a public wallet address. | A hash checks execution. Select **Check receipt** to verify a recent transaction. |
| Find a guestbook message | Choose **Check a transaction → Find my guestbook entry** and enter the exact message. | [Entry verification](docs/verification.md) requires matching event evidence. A message search covers up to 2,000 blocks and 128 entries. |
| [Find funds](docs/funds.md) | Paste a public address or choose **Balances & transfers** for transfers and recent activity. | AVAX and known tokens use one block. Trace a direct AVAX transfer or supported ERC-20 event by hash. Indexed leads cover up to 20 transactions and 20 token contracts. Verify candidates against RPC. |
| Post an entry | Choose **Guestbook entry → How to post a message → Show posting steps**. Check the workshop guestbook, write 1–280 UTF-8 bytes and simulate. | Compare the full sender, target, public text and estimated gas fee before **Review in MetaMask**. Save the hash and choose **Check status**. |
| [Deploy a contract](docs/guestbook.md) | Choose **Create a guestbook → How to create a guestbook → Show setup steps**. Inspect the source and build, then simulate creation. | Verify the address, bytecode and counter. Selecting a verified deployment for a post requires its deploying account and a separate preview and approval. |

If a submission is uncertain, check MetaMask activity and use the original hash. **Do not send again while the outcome is unresolved.** A missing receipt is inconclusive.

## Configure a workshop

Copy [.env.example](.env.example) to `.env.local` and restart the API after edits. Keep keys on the server. Never prefix them with `VITE_`.

- `FUJI_GUESTBOOK_ADDRESS` pins the workshop contract. Use an existing deployment of the [exact build](docs/guestbook.md) or deploy it through the contract lesson. Confirm **Check workshop guestbook** reports **ready**. With no pin, students can still check receipts, look up funds, deploy and explicitly select their own verified contract. A pasted search address cannot become a write target.
- `FUJI_TOKENS` defaults to Circle’s Fuji USDC. Set a JSON array of up to eight trusted ERC-20 configurations or `[]` for AVAX only. [Provider coverage and quotas](docs/funds.md) apply.
- `XAI_API_KEY` enables the optional consent control. `XAI_MODEL` defaults to `grok-4.7`.

## Optional MetaMask connection

Choose **Wallet → Connect MetaMask** with the [extension](https://metamask.io/download/) enabled. Connecting alone sends no account to the API. Select **Search with this account** for recent transactions from that sender via the Avalanche Data API. **Wallet health check** shares the address with both the Data API and Fuji RPC. A manual address stays independent. **Switch to Fuji** asks MetaMask to switch networks or add Fuji. **Disconnect** requests revocation. If the wallet cannot revoke access, remove the site in MetaMask.

The public Fuji RPC at `api.avax-test.network` receives lookup parameters and public simulation data. **Recent activity** sends the selected address to `data-api.avax.network`. Simulation cannot guarantee success. MetaMask shows the final fee and handles approval, signing and broadcasting. When session storage is available the tab retains the latest lesson attempts, including public message, addresses and hash, across reloads. Keep a separate copy of the hash.

## Optional Grok integration

When configured, choose **Help & safety → Use Grok this session** to opt in. With consent, the [xAI Responses API](https://docs.x.ai/developers/rest-api-reference/inference/responses) receives question text with hexadecimal IDs removed, input availability and check states. Charges may apply. Try “Demo I wrote Hello Vienna in the guestbook. Where is my receipt?”

The model has at most three tool calls. The Lab computes verdicts, rejects arbitrary tool arguments and shows a local fallback on model failure. The model cannot select a destination, supply calldata or operate MetaMask.

## Run the tests

```sh
./lab check
# With uv and Anvil on PATH
uv run --frozen python -m scripts.verify_guestbook
```

The first command reproduces the pinned artifact, runs Python and Bun tests, checks TypeScript and builds the app. Model responses and wallets are mocked. The [Anvil integration](docs/guestbook.md#run-the-local-integration) sends only to its own disposable loopback chain. See the [pilot log](docs/08-wallet-assistant/pilot.md) for what has been exercised with real participants.

The guestbook tutorial and reference contract were written by Ahmed Ali. The Lab is an independent project.

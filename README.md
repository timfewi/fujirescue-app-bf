# Fuji Rescue Lab

Use the Lab to find a missing [Team1 guestbook](https://github.com/avalancheteam1/workshops/blob/main/workshops/guestbook/en/README.md) receipt, check test funds, publish a first entry or deploy the reviewed guestbook on **Avalanche Fuji C-Chain (43113)**. The Lab is separate from the [competition record](docs/README.md).

Receipt and funds checks are read only and work without a wallet. **The two live lessons can send real testnet transactions through MetaMask.** Use a separate test account. Messages are public and permanent. Never enter private keys, recovery phrases or personal information.

[Workshop walkthrough](docs/08-wallet-assistant/README.md) · [Issue briefs](docs/08-wallet-assistant/issues.md) · [Checks and pilot status](docs/08-wallet-assistant/pilot.md)

**Design:** [Figma brief and Avalanche-inspired reference screen](docs/08-wallet-assistant/figma-design.md)

## Run locally

Install [Bun 1.4.5](https://bun.sh/), [uv](https://docs.astral.sh/uv/) and Python 3.11–3.14. On NixOS the launcher resolves uv from nixpkgs if needed and uses the system Python.

```sh
bun install --frozen-lockfile
bun run check
bun run dev
```

Open [the Lab](http://127.0.0.1:5174) or [the API docs](http://127.0.0.1:8010/docs). Press Ctrl+C to stop the processes. After a successful build, `bun run start` serves the complete app on port 8010. Alternatively, use `just setup`, `just dev` and `just check`. Keep the app on loopback. It has no authentication or per-user billing limits.

## Try the demo

Choose **Start demo**, then **View report**. The simulated entry `ALP-42` appears at block 7,864. Now choose **Custom search → Demo → Compare a successful receipt with the wrong text → Check receipt**. Both transactions succeeded at the same guestbook. Only the first recorded the expected message.

Demo data works offline after setup in Local mode. **Live example** reads a real public Fuji transaction. Space pauses playback, arrow keys step through the trace, slash focuses search and Escape exits presentation mode. Reduced motion skips playback.

## Choose a task

| Goal | Where to start | Evidence and limits |
| --- | --- | --- |
| [Rescue a receipt](docs/receipt-lookup.md) | Paste a hash or explorer link. In **Custom search**, enter the expected contract, exact message and optional sender. | A hash checks execution. [Entry verification](docs/verification.md) requires matching event evidence. A message search covers up to 2,000 blocks and 128 entries. |
| [Find funds](docs/funds.md) | Paste an address or open **Funds & transfers**. Choose **Balances**, **Transfer** or **Discover**. | AVAX and known tokens use one block. Trace a direct AVAX transfer or supported ERC-20 event by hash. Indexed leads cover up to 20 transactions and 20 token contracts. Verify candidates against RPC. |
| Post an entry | Choose **First transaction**. Check the workshop guestbook, enter 1–280 UTF-8 bytes and simulate. | Compare the full sender, target, public text and estimated gas fee before **Review in MetaMask**. Save the hash and choose **Check status**. |
| [Deploy a contract](docs/guestbook.md) | Choose **Deploy contract**. Inspect the source and build, then simulate creation. | Verify the address, bytecode and counter. Selecting a verified deployment for a post requires its deploying account and a separate preview and approval. |
| Ask for help | **Ask assistant** offers example questions. For transfers, enter the hash and fill in **Funds details**. | Local rules or opt-in Grok select a read or suggest a tutorial. Opening a lesson sends nothing. |

If a submission is uncertain, check MetaMask activity and use the original hash. **Do not send again while the outcome is unresolved.** A missing receipt is inconclusive.

## Configure a workshop

Copy [.env.example](.env.example) to `.env.local` and restart the API after edits. Keep keys on the server. Never prefix them with `VITE_`.

- `FUJI_GUESTBOOK_ADDRESS` pins the workshop contract. Use an existing deployment of the [exact build](docs/guestbook.md) or deploy it through the contract lesson. Confirm **Check workshop guestbook** reports **ready**. With no pin, students can still check receipts, look up funds, deploy and explicitly select their own verified contract. A pasted search address cannot become a write target.
- `FUJI_TOKENS` defaults to Circle’s Fuji USDC. Set a JSON array of up to eight trusted ERC-20 configurations or `[]` for AVAX only. [Provider coverage and quotas](docs/funds.md) apply.
- `XAI_API_KEY` enables the optional consent control. `XAI_MODEL` defaults to `grok-4.7`.

## Optional MetaMask connection

Choose **Connect MetaMask** with the [extension](https://metamask.io/download/) enabled. Connecting alone sends no account to the API. Select **Search with this account** to use it as a live sender filter. A manual address stays independent. **Switch to Fuji** asks MetaMask to switch networks or add Fuji. **Disconnect** requests revocation. If the wallet cannot revoke access, remove the site in MetaMask.

The public Fuji RPC at `api.avax-test.network` receives lookup parameters and public simulation data. **Discover** sends the selected address to `data-api.avax.network`. Simulation cannot guarantee success. MetaMask shows the final fee and handles approval, signing and broadcasting. When session storage is available the tab retains the latest lesson attempts, including public message, addresses and hash, across reloads. Keep a separate copy of the hash.

## Optional Grok integration

Choose **Local** or **Ask assistant** to opt in for this page session. With consent, the [xAI Responses API](https://docs.x.ai/developers/rest-api-reference/inference/responses) receives question text with hexadecimal IDs removed, input availability and check states. Charges may apply. Try “I wrote Hello Vienna in the guestbook. Where is my receipt?” in Demo mode.

The model has at most three tool calls. The Lab computes verdicts, rejects arbitrary tool arguments and shows a local fallback on model failure. The model cannot select a destination, supply calldata or operate MetaMask.

## Run the tests

```sh
bun run check
bun scripts/run.ts ruff check
bun scripts/run.ts ruff format --check
# With Anvil on PATH
uv run --frozen python -m scripts.verify_guestbook
```

The first command reproduces the pinned artifact, runs Python and Bun tests, checks TypeScript and builds the app. Model responses and wallets are mocked. The [Anvil integration](docs/guestbook.md#run-the-local-integration) sends only to its own disposable loopback chain. See the [pilot log](docs/08-wallet-assistant/pilot.md) for what has been exercised with real participants.

The guestbook tutorial and reference contract were written by Ahmed Ali. The Lab is an independent project.

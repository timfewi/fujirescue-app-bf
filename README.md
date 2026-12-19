# Fuji Rescue Lab

[Website](https://fujirescue.app/) · [Open chat](https://chat.fujirescue.app/) · [Agent guide](https://fujirescue.app/agents/) · [Commercial roadmap](docs/commercial-roadmap.md)

Learn crypto basics, check balances, send test tokens and verify transactions on **Avalanche Fuji C-Chain (43113)**. The [Team1 guestbook](https://github.com/avalancheteam1/workshops/blob/main/workshops/guestbook/en/README.md) is an optional practice exercise for posting a message or deploying a first contract. The Lab is separate from the [competition record](docs/README.md).

## Blockchain features

| Feature | What you can do |
| --- | --- |
| [Transaction monitoring](docs/receipt-lookup.md) | Check a hash or explorer link. Watch pending receipts, transfers and new lesson transactions update automatically. |
| [Receipt search](docs/receipt-lookup.md) | Find an exact guestbook message across up to 2,000 recent blocks and 128 entries. Filter by sender or inspect duplicate matches. |
| [Entry verification](docs/verification.md) | Check the guestbook address, signer and exact text against the `Signed` event. A successful transaction alone doesn't prove the message was posted. |
| [Balances](docs/funds.md) | Read AVAX and up to eight configured ERC-20 tokens at the same block. Fuji USDC is included by default. |
| [Send test tokens](docs/funds.md#send-test-tokens) | Send AVAX or ERC-20 tokens in chat or from the wallet. Preview the fee, approve in MetaMask and check the receipt. Chat also supports [custom token addresses](docs/wallet-actions.md#send-an-asset). |
| [Transfer tracking](docs/funds.md) | Compare recipient, asset and optional amount for direct AVAX and supported ERC-20 transfers. Without a hash, browse up to 20 recent transactions and 20 token contracts. |
| [Swap or stake AVAX](docs/wallet-actions.md#swap-or-stake-avax) | Compare LFJ and Pangolin quotes for native AVAX → Circle test USDC, or preview a GoGoPool liquid staking deposit for stAVAX. |
| [Contract calls](docs/wallet-actions.md#call-a-contract) | Read a function or simulate a zero-value write using the contract address, function signature and arguments. |
| MetaMask & gas | Switch to Fuji, simulate a transaction and compare the estimated fee with available test AVAX before approval. |
| [Guestbook posts](docs/guestbook.md) | Publish 1–280 UTF-8 bytes to a verified guestbook and check the resulting receipt. |
| [Contract deployment](docs/guestbook.md) | Inspect and deploy the reviewed Solidity contract. Verify its address, runtime bytecode and `total()` counter before using it. |
| [Live workshops](#live-workshops) | Check wallet, network, guestbook and gas readiness. Share lesson progress with the instructor and get automatic diagnostics with optional AI prioritization. |

**No wallet required** for receipt and funds checks, offline demos or visual search replays. Chat preselects the first configured [AI model](#optional-openrouter-integration). Choose Local rules to turn off AI.

**Each transfer, swap, staking deposit, contract write, guestbook post and deployment requires a separate MetaMask approval.** Use a dedicated test account. Guestbook messages are public and permanent. Never enter private keys, recovery phrases or personal information.

[Workshop walkthrough](docs/08-wallet-assistant/README.md) · [Issue briefs](docs/08-wallet-assistant/issues.md) · [Checks and pilot status](docs/08-wallet-assistant/pilot.md)

**Design:** [Figma brief and Avalanche-inspired reference screen](docs/08-wallet-assistant/figma-design.md)

[Deploy with Wrangler and configure OpenRouter](docs/cloudflare.md)

## Run locally

From the repository root, run one command. The first run needs internet access. You can start without installing Just, Bun, uv or Python yourself.

| Platform | Command | Prerequisites |
| --- | --- | --- |
| macOS or Linux (glibc) | `./lab` | `sh`, `curl`, `tar`, `unzip` and `shasum` (macOS) or `sha256sum` (Linux) |
| NixOS | `./lab` | Nix with access to `nixpkgs` |
| Windows 10/11 | `.\lab.cmd` | Built-in PowerShell, `curl.exe` and `tar.exe` |

The launcher supports x86-64 and ARM64. It reads the Bun version from `package.json` and checks downloaded Bun releases against the pinned [release checksums](scripts/bun-1.5.0.sha256). Tools live under the ignored `.tools/` directory. On NixOS this directory links to a Nix environment with the pinned Bun, uv, Python and Ruff. Run `./lab setup` to refresh it. Other systems use uv to obtain Python when needed. Project dependencies stay in `node_modules/` and `.venv/`.

Open [the Astro landing page](http://127.0.0.1:5174/), [the React chat](http://127.0.0.1:5174/chat/) or [the API docs](http://127.0.0.1:8010/docs). Press Ctrl+C to stop both servers. Keep the app on loopback. It has no authentication or per-user billing limits.

If you have Just, `just dev` runs the same launcher. Use `just start` or `./lab start` for a built preview. It prints the first free loopback address on ports 8010 through 8019. A running development server keeps its ports. The preview reuses a previous build when its inputs and output still match. Use `./lab build` for a fresh build. On Windows, replace `./lab` with `.\lab.cmd`.

Bun installs the JavaScript dependencies from `bun.lock`. An OSV scanner may call them npm packages because it uses the registry's package names and versions. No npm CLI is required. The launcher reuses a successful install while the Bun runtime, platform, dependency inputs and installed direct package manifests match. `just setup`, `just check` and CI always run a frozen install, including any configured [Bun security scanner](https://bun.com/docs/pm/security-scanner-api). Use `just setup` to repair a damaged installation or recheck dependencies.

Use the sun or moon button to switch between light and dark mode. Enable preferences in **Cookie settings** to remember your theme and tour progress. The welcome animation shows 2,000 simulated blocks. Pause it with the button beside the blocks or enable reduced motion on your device.

## Try the demo

A guestbook is a public message board. Posting a note records its text, your public wallet address and the time on Fuji. The guestbook has no edit or delete option. Choose **What’s a guestbook?** for an introduction or try the demo without connecting a wallet.

After the app loads, the six built-in demos run in the browser without a server or model request. Live receipts and custom searches still require a connection. Choose **Try a demo without a wallet**. The **Intent vs. reality** card verifies `ALP-42` at block 7,864. Choose **Try a wrong message**. The transaction at block 7,840 also succeeded at the same guestbook, but recorded `Hello Vienna`. The card highlights the mismatch. Expand **Investigation** to see the checks, or choose **View report** for the receipt.

Demo data works offline after setup with local rules. **Examples → Real Fuji receipt** reads a real public Fuji transaction. Choose **Replay check** to see how a result was found. Arrow keys step through the trace. Reduced motion skips playback.

## Try your first swap or stake

Open **Examples → Swap or stake AVAX** in the sidebar. Start with **Discover DEXes on Fuji** to learn about exchanges. Choose **Swap 0.01 AVAX to USDC** to compare offers, pick the LFJ or Pangolin example to use one exchange, or choose **Stake 0.01 AVAX** to learn about staking shares.

Expand **See a sample swap without a wallet** or **See a sample stake without a wallet** for a worked example with made-up numbers. For a live preview, connect a Fuji test account, leave some AVAX for fees and simulate. You can stop at **Cancel preview** without spending anything.

## Choose a task

Start with a question or choose a topic from the sidebar. **All topics** routes your message. Ask a new question to change topics. When entering an exact guestbook message, use **×** first because the Lab preserves that text literally. Send with Enter, add a line with Shift + Enter and focus the composer with `/`. **New chat** starts over. With history enabled, chats, including messages, public addresses and receipts, are saved in this browser using IndexedDB. Reloading the tab restores the active conversation. Open **Recent chats** in the sidebar to reopen, rename or delete a conversation. Clearing site data removes local history. On a shared computer, other people using the same browser profile can see these chats.

With contact storage enabled, the **Address book** saves confirmed Fuji recipients and optional names in this browser for each sending account. It can import recipients from earlier confirmed chats. Deleting a chat leaves its contacts in the address book. Remove contacts there or clear site data to erase both chats and contacts.

Try **“Did it actually work?”** after checking a transaction. The Lab rechecks the same hash and expectations in that chat. **“Verify my guestbook entry”** keeps the hash and asks for the exact message. After a balance lookup, try **“Activity for that wallet”** to send the same public address to the Avalanche Data API. Demo receipts stay in demo mode.

- [Send test tokens](docs/funds.md#send-test-tokens) by typing `Send 0.1 AVAX to` or `Send 1 USDC to` followed by the full recipient address. You can also choose **Wallet → Send AVAX or tokens**. Review the amount, address, token contract and fee before approving in MetaMask.
- Choose **Send tokens** to [send by ERC-20 contract address](docs/wallet-actions.md#send-an-asset). Use **Verify transfer** to compare the submitted transaction with your draft.
- **Interact with a contract** or type `read <contract> total() returns (uint256)` to [call a function](docs/wallet-actions.md#call-a-contract). Reads require no signature. Writes attach zero AVAX and require approval.
- [Wallet health check](docs/funds.md#wallet-health-check) under **Balances & transfers** checks test AVAX, recent activity and the latest unambiguous outgoing receipt.
- **Swap or stake AVAX** or type `Discover DEXes`, `Swap 0.01 AVAX to USDC` or `Stake 0.01 AVAX`. [Review quotes, minimum output and fees in chat](docs/wallet-actions.md#swap-or-stake-avax).
- Type `Find receipts from` followed by a public wallet address to browse recent transactions.
- **Check a transaction** accepts a hash, explorer link or exact guestbook message.
- **Balances & transfers** accepts a public address or transfer link.
- **Guestbook → Post a message → Show posting steps** opens the posting lesson.
- **Examples → Create a guestbook → Show setup steps** opens the deployment lesson.

For either lesson, review the details before **Review in MetaMask**. Save the hash. The open lesson checks new submissions automatically. Choose **Check status** to resume after a reload. To post to your own verified deployment, use the deploying account and start a fresh preview.

The active chat monitors pending hashes and transfers. Each monitor performs at most ten read-only checks with increasing delays. **Stop monitoring** cancels the checks. No poll can open MetaMask or call a model.

If a submission is uncertain, check MetaMask activity and use the original hash. **Do not send again while the outcome is unresolved.** A missing receipt is inconclusive.

## Configure a workshop

Copy [.env.example](.env.example) to `.env.local` and restart the API after edits. Keep keys on the server. Never prefix them with `VITE_`.

- `FUJI_GUESTBOOK_ADDRESS` pins the workshop contract. Use an existing deployment of the [exact build](docs/guestbook.md) or deploy it through the contract lesson. Confirm **Check workshop guestbook** reports **ready**. With no pin, students can still check receipts, look up funds, deploy and explicitly select their own verified contract. Search results never populate write targets. The separate contract editor uses the address you enter and is not restricted to the workshop guestbook.
- `FUJI_TOKENS` defaults to Circle’s Fuji USDC. Set a JSON array of up to eight trusted ERC-20 configurations or `[]` for AVAX only in balance checks and the wallet menu. Chat also accepts an explicit ERC-20 contract address. [Provider coverage and quotas](docs/funds.md) apply.
- `OPENROUTER_API_KEY` adds two OpenRouter models. Keep the key on the server.

## Live workshops

1. Set `FUJI_GUESTBOOK_ADDRESS` and start one Lab server. Open the sidebar and choose **Workshop → Start instructor dashboard**. Share the join code with the group and keep the instructor tab open. Reloading loses instructor access.
2. On the same server, participants open the sidebar and choose **Workshop → Join & share**. To test locally, use another browser tab. Only the instructor can read the board. It shows seat numbers, setup, post and deployment statuses, and the age of the last report. These are client reports. Use receipts for independent verification.
3. Connect a test account, switch to Fuji and choose **Check readiness**. The API checks the pinned bytecode and counter, simulates `Hello Fuji` and compares its estimated fee to the balance. A different message needs its own preview. The selected account refreshes once a minute while sharing. Changing account or network requires a fresh check.
4. **Stop sharing** removes one seat. **End workshop** closes the room. The board polls every four seconds. Reports older than 45 seconds are excluded from live counts. Inactive seats expire after five minutes. Rooms hold up to 64 participants in memory for four hours or until server restart.

For separate devices, use a single `./lab start` process behind an authenticated HTTPS reverse proxy. Serve the UI and API on the same origin. Verify the printed loopback address before forwarding to it, set the corresponding upstream Host, restrict access to the class and configure request limits. Keep request bodies out of logs. Room codes control joining only. The rest of the Lab has no public access controls.

## Buying tokens

Swaps use an exact AVAX input. If you ask for “1 USDC” as the output, choose **Swap AVAX to USDC** and enter the AVAX you want to spend. Compare the estimated and minimum amounts before approving.

Try “Could you buy me USD for 1 dollar?” The Lab explains that USD means US dollars. Choose **I meant USDC** for the difference between dollars and test USDC, then **Check my balance** or **Track a transfer**. Fuji test tokens have no cash value. The Lab cannot spend money or place buy or sell orders.

## Optional MetaMask connection

Choose **Wallet → Connect MetaMask** with the [extension](https://metamask.io/download/) enabled. Connecting alone sends no account to the API. Select **Search with this account** for recent transactions from that sender via the Avalanche Data API. **Wallet health check** shares the address with both the Data API and Fuji RPC. A manual address stays independent. **Switch to Fuji** asks MetaMask to switch networks or add Fuji. Enable wallet reconnection in Cookie settings to remember your choice to connect. On return, the Lab silently asks MetaMask for the currently authorized account and network. A locked wallet or revoked permission prevents reconnection. **Disconnect** clears this preference and requests revocation. If the wallet cannot revoke access, remove the site in MetaMask.

The public Fuji RPC at `api.avax-test.network` receives lookup parameters and public simulation data. **Recent activity** sends the selected address to `data-api.avax.network`. Simulation cannot guarantee success. MetaMask shows the final fee and handles approval, signing and broadcasting. When session storage is available the tab retains the latest lesson attempts, including public message, addresses and hash, across reloads. Keep a separate copy of the hash.

## Optional OpenRouter integration

The model menu lists available providers. Chat defaults to GLM 5.3 Free when OpenRouter is configured, then GLM 4.7 Flash on [Workers AI](https://developers.cloudflare.com/workers-ai/configuration/bindings/) when deployed without a key. Gemma 4 26B is also supported on Workers AI. Choose **Local rules** before sending for deterministic checks. Local development without credentials uses these rules. Direct API clients have to request AI explicitly. Wallet commands, automatic polling and bundled demos work independently of model availability.

Try “Send to this address” with a full public Fuji address. Reply with “0.1 AVAX” to complete the draft or enter the fields in the editor. Verify the address and fee, then confirm in MetaMask. A message alone cannot sign or submit a transfer.

The [OpenRouter Responses API](https://openrouter.ai/docs/api/reference/responses/overview) routes to [GLM 5.3 Free](https://openrouter.ai/z-ai/glm-5.3:free) on Decart or [Toolcall Fast](https://openrouter.ai/scaledown/toolcall-fast:free) on ScaleDown. Toolcall Fast uses local prompt editing. The server requires zero data retention, disables provider fallback and sets maximum input and output prices to zero. It sends questions, input availability and check states. General questions may include up to three recent AI exchanges in this chat. The planner masks hexadecimal IDs. Prompt editing sends a masked draft. Avoid personal information in free text.

After you enable AI advice, the open workshop panel can send anonymous issue counts to prioritize a problem or request a fresh check of the configured guestbook. No participant addresses, messages, hashes or room credentials are included. Simple cases stay local. Workshop diagnoses fall back to local advice on model failure or after 30 model requests per minute per server.

The model writes explanations as plain text in the same call that selects a guide. The browser never interprets that text as a wallet command. The chat model has at most three tool calls per investigation. The Lab computes verdicts, rejects arbitrary tool arguments and shows a local fallback on model failure. The model cannot select a destination, supply calldata or operate MetaMask.

## Website and agents

Astro builds the public site and React chat shell into `web/dist`. The chat bundle loads only on `/chat/` or the chat subdomain. Open `/chat/#demo` for a simulated receipt. **Cookie settings** controls optional local persistence. Without it, chats and contacts stay in memory. Tab storage retains public submission details for recovery.

See [the agent guide](web/public/llms.txt) and `GET /api/openapi.json` for the public lookup operations. Use a server client with JSON bodies. Local development serves the same API via the Astro proxy. The legal pages contain placeholders pending operator review.

## Development checks

Run `./lab setup` once after cloning. Bun installs Husky with the project dependencies. On Windows, use `lab.cmd` in place of `./lab`.

- Before a commit, lint-staged runs Ruff on staged Python files, Oxlint and Oxfmt on staged TypeScript and TSX files, and Oxfmt on staged CSS files. Fixes are included in the commit. Unresolved errors stop it.
- Before a push, Husky runs `./lab check`. The same checks run on GitHub on Linux, macOS and Windows. CI sets `HUSKY=0` so checkout and installation do not install hooks.
- Run `./lab lint` to check Python and TypeScript or `./lab fmt` to format Python, TypeScript, TSX and CSS across the project. The formatter can change files outside your current task. Review the diff before committing.
- The [Worker release job](docs/cloudflare.md#automatic-deployment) tests the production bundle in Chromium. Only a successful push to `main` can publish it.

## Run the tests

```sh
./lab check
# With uv and Anvil on PATH
uv run --frozen python -m scripts.verify_guestbook
```

The first command reproduces the pinned artifact, runs Python and Bun tests, checks TypeScript and builds the app. Model responses and wallets are mocked. The [Anvil integration](docs/guestbook.md#run-the-local-integration) sends only to its own disposable loopback chain. See the [pilot log](docs/08-wallet-assistant/pilot.md) for what has been exercised with real participants.

## Authors

Fuji Rescue Lab was created by Tomislav Dolic and Tim Witter.

The guestbook tutorial and reference contract were written by Ahmed Ali. The Lab is an independent project.

## License

Fuji Rescue Lab's original code is available under the [PolyForm Noncommercial License 1.0.0](LICENSE.md). Commercial use requires separate permission from the rights holders unless the license expressly permits your use. The license also permits use by the organizations listed under [Noncommercial Organizations](LICENSE.md#noncommercial-organizations).

The Avalanche Team1 guestbook contract and its compiled artifact remain under the [MIT License](contracts/LICENSE). Other third-party materials retain their own licenses.

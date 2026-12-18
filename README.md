# Fuji Rescue Lab

An English-language, read-only receipt finder for the Avalanche Fuji testnet and [Team1 guestbook](https://github.com/avalancheteam1/workshops/blob/main/workshops/guestbook/en/README.md). This standalone prototype was built before the December 18, 2026 competition and stays outside the submission. An optional MetaMask connection can fill the sender filter. The Lab never requests a signature or sends a transaction.

**Product roadmap:** [MetaMask workshop assistant](docs/08-wallet-assistant/README.md) · [Feature backlog and dependencies](docs/08-wallet-assistant/issues.md) · [GitHub Issues](https://github.com/timfewi/avax-workhub-bf/issues). The team plans to build wallet diagnostics, funds discovery, guided transactions and first-contract deployment on Fuji. The instructions below describe the current read-only Lab.

## Run locally

Install [Bun 1.4.5](https://bun.sh/), [uv](https://docs.astral.sh/uv/) and Python 3.11–3.14. On NixOS the launcher resolves uv from nixpkgs if needed and uses the system Python. Bun manages frontend packages, runs Vite and checks TypeScript. No separate JavaScript runtime is required.

```sh
bun install --frozen-lockfile
bun run check
bun run dev
```

With [just](https://just.systems/) installed, run `just setup` to install both sets of dependencies, then `just dev` to start the app. Run `just check` for the full CI checks including Ruff. On NixOS the launcher uses Ruff from nixpkgs. Run `just` to list all commands.

[Open the Lab](http://127.0.0.1:5174) · [API docs](http://127.0.0.1:8010/docs). The Lab uses different ports from the workshop project. Press Ctrl+C to stop both processes. After a successful build, `bun run start` serves the complete app on port 8010. Fonts and artwork are local.

## Give a one-minute tour

1. Press **Start demo**. Each column represents one block. The height is decorative. The numbers and highlighted windows come from the backend's timestamp comparisons.
2. Watch 2,000 candidate blocks narrow to 100. Pause at a comparison, switch between **Blocks** and **Graph**, or jump to **Result**. Open **View report** to see the evidence.
3. Choose **Duplicate code**. Follow either branch to check a single receipt. Choose **RPC outage** to see why a missing response must remain unresolved.
4. Choose **Live example** to look up a real public testnet receipt. A hash lookup goes straight to the receipt and block check. It requires no simulated search.

The animation replays computed steps. Its timing does not measure RPC latency. Replay and scrubbing reuse the same result. Choosing a case or a recent search starts a fresh check. Searches with a sender filter reopen for review before submission. Recent searches stay in memory until cleared or the page is reloaded.

| One-click case | Source | Expected outcome |
|---|---|---|
| Missing link | Simulation | ALP-42 locates a single verified entry in block 7,864. |
| Duplicate code | Simulation | ECHO-09 yields two candidates. Inspect either hash separately. |
| Wrong contract | Simulation | Execution succeeded at a different address. |
| RPC outage | Simulation | GAP-10 stays unresolved because a required window could not be read. |
| Reverted | Simulation | Execution failed and state changes were reverted. |
| Real Fuji receipt | Public Fuji RPC | Block 62,859,629 contains a successful testnet transaction. A pinned guestbook address adds a separate destination check. |

### Controls

Use Space to pause or resume, arrow keys to step through a trace, slash to focus the search field, and Escape to leave presentation mode. The speed control cycles through 1×, 2× and 0.5×. With reduced motion enabled, the result opens immediately.

Paste a public transaction hash or explorer URL into the search bar. Only the hash is extracted. The server never fetches a pasted URL. Code searches need the exact entry text and the public address of a [compatible guestbook](https://github.com/ahmedali8/avalancheteam1-builders-brunch-workshops/blob/main/packages/guestbook/contracts/src/Guestbook.sol). Use short, unique codes without leading or trailing spaces. Never enter private keys, seed phrases or personal information.

## Optional MetaMask connection

Choose **Connect MetaMask** in a browser with the [MetaMask extension](https://metamask.io/download/). Approve account access, then choose **Search with this account**. Enter a hash or an entry and select **Check receipt**. You can also select **Use MetaMask** under **Guestbook & wallet** in a live custom search.

Connecting alone does not send an address to the server. Submitting a filtered search sends the displayed public address to the local API. A code search can include it in a public Fuji RPC log filter. The filter follows account changes until submission. Demos, quick lookups and live examples never automatically use the connected account.

The wallet panel shows your network. **Switch to Fuji** asks MetaMask to switch to Avalanche Fuji C-Chain (43113) or add it if missing. This is optional: all live checks use Fuji regardless of your wallet network. **Disconnect** asks MetaMask to revoke site access. If unsupported, remove the permission in MetaMask. Reloading clears the Lab’s connection and recent searches, not wallet permissions.

## Optional Grok integration

Create .env.local in the repository root using [.env.example](.env.example). Set XAI_API_KEY and restart. In the top navigation choose **Local** and enable sending questions to Grok. XAI_MODEL defaults to grok-4.7. FUJI_GUESTBOOK_ADDRESS can pin the live workshop contract. Keep these values server-side. Never prefix keys with VITE_.

In **Custom search**, choose **Demo** and try asking “I wrote Hello Vienna in the guestbook. Where is my receipt?” without a hash. Grok can pick a verbatim entry from the question or request clarification. With consent, the [Grok Responses API](https://docs.x.ai/developers/tools/function-calling) receives the question with hexadecimal IDs removed, input availability and check outcomes. Model charges may apply.

The backend accepts only allowed tools and computes the verdict independently. Without Grok it runs explicit local rules. A model failure triggers a visible fallback. The server binds to loopback and has no authentication or per-user billing limits. Keep it local.

## Search algorithm and limits

A public Fuji endpoint rejected a 2,000-block eth_getLogs request because its limit was 100 blocks. A burst of smaller requests later triggered HTTP 429. To reduce log traffic, the Lab first reads up to four pages of 32 entries at a pinned height. It compares block times to narrow the last 2,000 blocks to candidate windows. It checks adjacent windows if a timestamp falls on a boundary.

For each selected window the Lab reads Signed events and compares them with the index. It checks the block hash, timestamp, transaction hash, sender, destination and receipt status. Ambiguous results, incomplete RPC data, page limits and throttling never count as proof. More than four matching entries require a narrower query. A receipt does not establish wallet ownership.

## Verification

- `bun run check` runs offline Python tests, frontend checks and the production build. Grok tests use controlled responses.
- To reproduce the separate contract test, compile the linked Guestbook.sol with Solidity 0.8.36 to hex creation bytecode. With Anvil on PATH, run `uv run --frozen python -m scripts.verify_guestbook /path/to/Guestbook.bin`. It performs eight checks on an ephemeral local chain. The test only sends transactions to its own loopback instance.

The guestbook tutorial and reference contract were written by Ahmed Ali. The Lab is an independent project.

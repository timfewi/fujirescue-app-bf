# Wallet support, network expansion and a new identity

**Planning estimate, 19 December 2026.** The current app supports MetaMask and Avalanche Fuji. The names, illustrations, integrations and delivery ranges below are proposals. The [commercial roadmap](commercial-roadmap.md) covers pilot economics, rights and launch requirements.

## What to build first

Start with a wallet picker on Fuji. Next, let people paste a public address or transaction ID, select a network and get a useful answer without connecting a wallet. Add Solana Devnet early enough to test the design outside Ethereum conventions. Keep existing Fuji lessons available while other networks gain support.

A useful first milestone is **three desktop wallet extensions on Fuji**, including MetaMask. A useful second milestone is **one receipt checker for Fuji, a second EVM testnet and Solana Devnet**. Advertise the exact capabilities of each network. Avoid a promise of universal support.

## Effort and scope

These are engineering estimates for one experienced full-time engineer, five working days a week, including implementation, automated tests, browser checks and documentation. They assume an available test RPC for each network and access to representative wallets. They exclude mainnet approval, paid indexing, external security review, legal work, billing and branding. Re-estimate after the first real-wallet test.

| Phase | Incremental effort | Deliverable and release check |
| --- | ---: | --- |
| 1. Browser wallets on Fuji | 3–7 days | Show installed EVM wallets, let the user choose, test MetaMask and two alternatives such as Rabby and Coinbase Wallet. A second wallet appearing mid-preview cannot change the signer. |
| 2. Shared network model | 5–10 days | Separate wallet, network and action selection. Carry network identity through chat, storage, API, reports and agent metadata. Prior Fuji reports still open and cannot initiate new writes. |
| 3. Second EVM testnet | 4–8 days | Start with Sepolia receipts, native balances and selected ERC-20s. Verify identical addresses on two networks, missing receipts and wrong-network RPC responses. No contract writes in this phase. |
| 4. Solana Devnet reads | 10–20 days | Public signature lookup, SOL and selected SPL balances, and account selection from supported wallets. Evaluate Phantom and Solflare. Test a failed program instruction, pending confirmation and multiple token accounts for one mint. |
| 5. Solana Devnet transfers | 15–30 days | Start with SOL, then standard SPL transfers for supported mints. Preview recipient, token account, amount, fees and account creation. Simulate, review in the selected wallet, then track the signature. Verify rejection and expiry never trigger a second send. |

**Total through phase 4 is 22–45 engineer-days, about 4½–9 weeks. Through phase 5 it is 37–75 days, about 7½–15 weeks.** If the first customers mainly use Solana, run phase 4 before phase 3. A Fuji and Solana read-only pilot then takes 18–37 days including phases 1 and 2. A second engineer can work on network adapters in parallel after the shared interface is stable.

### Why wallets and networks take different amounts of work

- [Wallet discovery](../web/src/wallet.ts) already listens for [EIP-6963 announcements](https://eips.ethereum.org/EIPS/eip-6963) and implements [EIP-1193 events](https://eips.ethereum.org/EIPS/eip-1193). It currently filters by MetaMask and accepts one injected provider. Replace the filter with an explicit picker. Treat reported names and icons as untrusted. Check supported methods, handle declined permissions and invalidate all open previews on wallet, account or chain changes. Remember the choice only with reconnection consent.
- [The backend transport](../api/rpc.py) fixes the RPC, chain ID and hexadecimal formats. [Wallet drafts](../web/src/walletActions.ts) use EVM calldata. [Swap and staking addresses](../web/src/defi.ts) are specific to Fuji. Make the server own a registry of allowed networks and operations. Key an asset by network and contract or mint, a receipt by network and transaction identifier, and saved contacts by network and sending account. Keep the network explicit in every tool result.
- Solana needs its own [wallet integration](https://github.com/anza-xyz/wallet-standard), [signature lookup](https://solana.com/docs/rpc/http/gettransaction) and [token account reads](https://solana.com/docs/rpc/http/gettokenaccountsbyowner). Use [simulation](https://solana.com/docs/rpc/http/simulatetransaction) and [blockhash validity](https://solana.com/docs/rpc/http/getlatestblockhash) for a reviewed transaction. If an approval expires, check the original signature before offering a fresh preview. Require a new approval for any new transaction.
- Preserve the existing separation of model guidance and transaction evidence. The model cannot select a destination or approve a transfer. The public OpenAPI and agent guide should advertise supported read operations per network. Keep the Fuji default for existing API clients and require explicit network selection for new multichain requests.

### What changes the estimate

Budget a separate **1–3 weeks** for mobile pairing, deep links, session recovery and physical device testing if customers need them. Beyond the initial networks, allow **2–5 days** for a similar EVM network with existing read support and reliable data, or **several weeks** for a new transaction family. Validate those estimates with a small integration first.

A history of *all* transactions is a different product from checking a specific transaction. Define which transfers, internal calls, token events, program instructions and historical periods count. Compare indexer coverage, pagination, reorg handling, cost and retention before promising completeness. Missing data must stay visibly inconclusive. Quote swaps, staking, bridges, contract deployment and each mainnet launch separately after choosing specific protocols and reviewing risk. Mainnet is outside the estimates above.

## Brand directions

![Three illustrated brand studies showing Cairnlight with an alpine red panda, Tidepath with a seaside puffin and Glintvale with a lantern-bearing moth](brand-directions.webp)

| Candidate | Logo and mascot | Product voice and landscape | What to test |
| --- | --- | --- | --- |
| **Cairnlight** | Three stacked stones under a sun. **Rowan**, a red panda with an indigo scarf. | “Follow your transaction.” Keep the alpine print, warm paper, vermilion and indigo. Each stone marks a completed check. | Strongest continuity with the current site. Check whether people can pronounce and spell “cairn”. |
| **Tidepath** | A wave that ends in an arrow. **Pip**, a puffin carrying a folded map. | “See where your tokens went.” A teal coastline and lighthouse, with golden highlights for selected routes. | Best fit for tracing activity. Test whether the arrow implies the app will move funds automatically. |
| **Glintvale** | A four-point light inside moth wings. **Luma**, a lantern-carrying moth. | “Read a receipt, step by step.” Violet ridges and a warm lantern in a twilight forest. | Most distinctive at night. Test legibility at favicon size and whether it feels trustworthy for wallet tasks. |

My first prototype would be **Cairnlight**. It preserves the recognizable print style and leaves room for different places as the product expands. Use one mascot throughout. Let the landscape change by network while keeping the written network name and testnet indicator visible in every state. Keep the mascot out of signing prompts and error verdicts.

Allow **5–15 design and implementation days** after selecting a direction. Spend 1–3 days testing the name and message, 2–6 days drawing the final vector mark, app icons and mascot states, and 2–6 days applying them to the website, tour, chat, reports, social previews and agent documentation. This can overlap engineering. The board is concept art. No domain, trademark or commercial rights clearance has been performed.

Before committing to a name, show the concepts in rotating order to five target users. Ask what the product does, whether it can recover money, which actions require approval and which name they recall later. Check domains and trademarks before commissioning final assets. Plan redirects, support addresses and a browser-storage migration separately before changing domains.

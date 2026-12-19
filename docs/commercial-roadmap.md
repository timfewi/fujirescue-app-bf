# From Fuji Rescue to a commercial product

This is a proposal for a pilot. The current product is free, supports Avalanche Fuji only and has no billing or user accounts.

## 1. Validate the first customer

Start with workshop organizers. Ask two organizers to run a five-person session. Give participants a missing receipt, a mismatched transfer and a pending transaction. Record completion, time to evidence, requests for help and attempts to resubmit. Use consented, aggregate notes without wallet addresses or chat transcripts.

Proposed decision criteria are eight of ten participants finding the right evidence unaided, zero duplicate submissions and at least one organizer willing to pay for a second session. If participants mainly need free receipt checks, test an organizer plan for group support before building consumer checkout.

Before public launch, fill the placeholders in the [privacy notice](../web/src/pages/privacy.astro) and [legal notice](../web/src/pages/legal.astro). Validate the controller, purposes, legal bases, consent records, deletion process, processor agreements, international transfers, logging and retention against actual settings. Review the [GDPR](https://eur-lex.europa.eu/legal-content/EN/TXT/?uri=CELEX%3A32016R0679), [TDDDG § 25](https://www.gesetze-im-internet.de/ttdsg/__25.html) and [DDG § 5](https://www.gesetze-im-internet.de/ddg/__5.html) for the operator's jurisdiction.

The repository uses [PolyForm Noncommercial](../LICENSE.md). Confirm ownership, contributor permissions and the commercial rights to code, artwork, dependencies, models and third-party APIs before selling access. Document any necessary commercial license separately. Review the scope of wallet features, taxes, consumer terms and refund obligations with counsel before taking payments.

## 2. Pilot credits without charging money

Keep demos, deterministic checks, transaction monitoring and safety information free. Test five introductory credits per verified account. One completed AI-assisted investigation costs one credit, including its internal tool calls. Show the price and remaining balance before submission. A credit is an internal usage unit with no transfer, withdrawal or blockchain representation. It cannot pay network fees. Leave automatic workshop diagnostics and editing out of paid usage until their value is clear.

1. Authenticate accounts independently of wallets. Grant the introductory balance once per account. Limit requests per account and IP, cap concurrent jobs and keep the service-wide provider limit.
2. Maintain an append-only server ledger with account, unique operation ID, event type, signed units, time and a reference to the original event. Avoid storing prompts or wallet data. Reserve one available unit atomically before a request. Concurrent requests must never overdraw a balance.
3. Settle once on delivery of a validated result. Release reservations on cancellation, timeout, invalid response, rate limit or local fallback. Expire abandoned reservations and reconcile them daily. Duplicate retries must return the original result or status without another debit.
4. Test three simultaneous requests against one credit, a lost response after settlement, repeated signup, provider failure and an expired reservation. Require zero unexplained ledger differences before checkout.
5. For a paid trial, use hosted checkout, verify signed webhooks and deduplicate provider event IDs. Credit confirmed payments only. Reconcile refunds, disputes and delayed events through compensating entries. Publish pricing, refund and expiry terms first.

The current 50-call daily cap supports only 16 complete three-call investigations plus two calls in the worst case, before edits and workshops. A ten-person pilot with five credits each can require 150 calls. Stagger the trial or reduce the grant. Avoid promising paid availability on a free endpoint. Measure actual calls, tokens, RPC cost, hosting and support per completed investigation. Set a pack price only after subtracting tax, payment fees and a reserve for refunds and outages. Any paid inference route needs an explicit product decision, budget, privacy review and new tests.

## 3. Add a second network safely

See the [wallet and network estimates](wallets-and-brand.md#effort-and-scope) for an incremental rollout covering browser wallets, a second EVM testnet and Solana Devnet. Ask pilot customers which network they need first. Keep Fuji available until users can retrieve their earlier reports.

- Extract a network registry from `api/rpc.py`, `api/funds.py`, `web/src/wallet.ts` and `web/src/defi.ts`. Track chain ID, RPC, explorer, native currency, confirmed token metadata and supported actions. Restrict endpoints to the registry.
- Implement read-only receipts and balances first. Include chain ID in requests, results, agent examples, cache keys, chat context and contact records. Migrate legacy records as Fuji. Require an explicit network for ambiguous hashes and addresses.
- Test identical addresses on different networks, a wrong-chain RPC, unavailable indexer, mismatched decimals and wallet changes during review. A failed lookup must stay inconclusive. Keep unsupported swaps, staking and guestbook operations disabled.
- Pilot network selection with the same tasks as phase one. Require correct network attribution on every report. Review wallet simulations and approvals independently before enabling any new writes. Treat mainnet and non-EVM support as separate decisions.

## 4. Decide on a rebrand

Compare the existing name with the [three illustrated brand directions](wallets-and-brand.md#brand-directions) in interviews. Ask users what the product can do and whether they expect asset recovery. Check trademarks and domains before choosing a name. Centralize the name, logo, support contacts, domains and metadata. Preserve Fuji as a network label.

If the name changes, map existing public pages to equivalent URLs with permanent redirects. Update canonical links, social cards, sitemap, agent guide, OpenAPI server URL, trusted hosts and wallet permissions. Browser storage is origin-scoped. Offer a reviewed export and import for local history before retiring an origin. Require fresh opt-in on a new domain. Keep a rollback plan for the previous site and API clients.

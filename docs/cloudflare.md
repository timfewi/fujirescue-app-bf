# Public demo deployment

The [public Worker](../cloudflare/public.js) serves the same browser simulator at the root and `/chat/` on both `fujirescue.app` and `chat.fujirescue.app`. It serves a combined [notice](../cloudflare/notices.html) on both legal and privacy paths. The old agent resources announce the API closure. API routes, non-read requests and unknown assets return 503 without reading the body. The project keeps the existing workshop namespace and alarm handler for previously scheduled room expiry. No public request opens that namespace.

The local Python Lab, contracts, wallet code, Astro output, workshop API and model providers are excluded from this deployment. The production configuration has no static asset fallback, Workers AI binding, development hostname or preview URLs. Do not deploy the local test configuration, a previous full Lab build or `web/dist`.

## Automatic deployment

The [Check workflow](../.github/workflows/check.yml) tests the Lab and the public package separately. Only the current push to main can publish, using the Actions variable `CLOUDFLARE_ACCOUNT_ID` and secret `CLOUDFLARE_API_TOKEN`. The generated production configuration is checked before deployment. Tests of the public Worker cover direct routes, blocked local submissions, offline matching, browser storage and deletion of synthetic legacy records. The post-deploy check makes GET requests only. A failed post-deploy check requires an immediate check of the active version. Use a known safe demo build or suspend access if the public boundary fails.

For local verification use the pinned Bun release, Node 24, uv and Chromium. Run `./lab check`, then `bun run worker:build`. Start `node_modules/.bin/wrangler dev --local --config wrangler.prebuilt.json --ip 127.0.0.1 --port 8793` and run `bun scripts/smoke-worker.ts http://127.0.0.1:8793`. Use `wrangler.local.json` on port 8787 only for the loopback Lab and its simulated wallet tests. Keep private operational evidence outside this public repository.

## Data flows and release gates

| Surface | Data and destination | Limits and checks |
| --- | --- | --- |
| Public site | Cloudflare receives IP, time, URL and request headers to serve and protect the pages. Browsers may send older cookies. | No application logging, body parsing or visitor database in the demo. Check actual provider access, logs, retention, locations, transfers and deletion separately. |
| Example search | A short phrase in the browser selects a fixed example by TF-IDF cosine similarity. | No model downloads, user training, network inference, keys or history. Clear input after matching and on page exit. |
| Previous browser records | A user-initiated control removes the earlier choice cookie, chat database, contacts, display preferences, reconnection setting and tab reminders. | Repeat on each origin and browser profile. Close old tabs. Revoke wallet permissions separately. Blockchain records cannot be erased by the site. |
| Email | Sender, headers, text and attachments pass through Cloudflare Email Routing to Fastmail. | Limit to necessary correspondence. Verify reader access, forwarding, deletion, backups and any historical copies. |
| Previous Lab | Requests could include questions, history, addresses, hashes, amounts, messages, contract inputs and RPC or activity lookups. Workshops used access keys, seat number, readiness and task statuses. Model usage stored call times. | Verify historical logs and residual storage privately. Room expiry was four hours. Five-minute seat cleanup depended on room activity. Model timestamp cleanup depended on later reservations. No inference of physical deletion from expiry alone. |

The browser demo is an interim technical restriction. It does not establish legal clearance.

- Confirm media owner, provider status, publishing location, contact details, controller roles, mailbox access and applicable Austrian disclosures with qualified counsel. Document any joint arrangement and publish its substance where applicable. Check other jurisdictions against the actual audience.
- Record lawful bases and balancing, rights request handling, provider agreements, subprocessors, international safeguards, security settings and exact deletion schedules. Screen for high risk. The limited demo has no account, behavioural profile, live financial activity or consequential automated decisions. Reassess the audience, children’s data, scale and providers before closing that assessment.
- Keep optional storage off publicly. Test fresh, reject, custom, withdrawal, expiry, reconnection and deletion across origins before any return. Require specific consent where applicable. Minimize transaction reminders and expire them on completion or timeout.
- Keep live actions, workshops, guestbook, hosted models and user keys offline. Before adding any, review each data field and recipient, exercise permission and deletion controls, and check model terms, training, retention and AI obligations. For public writes, verify network, action, destination, amount, fee, irreversibility and public visibility before approval. Provide a workshop path without sharing.
- No payments, commercial promotion or credits. Resolve [ownership and license conditions](../LICENSE.md), dependencies, brand clearance, and consumer, tax, payment and crypto regulation before any commercial change. Recheck the exact deployment and notices after each change.

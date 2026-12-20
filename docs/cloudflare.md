# Local Worker checks

The Lab runs locally. Both `/` and `/chat/` open the same chat. The hosted demo is retired. The [Check workflow](../.github/workflows/check.yml) builds and tests the Lab on loopback without publishing to Cloudflare. The [test configuration](../wrangler.lab.jsonc) has no custom domains, development hostname, preview URLs or AI binding.

Use the pinned Bun release, Node 24, uv and Chromium. Run `./lab check`, then `bun run worker:build`. Start `node_modules/.bin/wrangler dev --local --config wrangler.lab.jsonc --ip 127.0.0.1 --port 8787`. In another terminal run `bun scripts/smoke-lab.ts http://127.0.0.1:8787` and `WORKER_E2E=1 bun run e2e`.

## Before any future public release

Keep the Lab on loopback. Live checks contact external services. Previous users can clear browser records using their browser settings for both former hosts. Revoke wallet permissions separately.

- Confirm media owner, provider status, publishing location, contact details, controller roles, mailbox access and applicable Austrian disclosures with qualified counsel. Document any joint arrangement and publish its substance where applicable. Check other jurisdictions against the actual audience.
- Record lawful bases and balancing, rights request handling, provider agreements, subprocessors, international safeguards, security settings and exact deletion schedules. Screen for high risk. Reassess the audience, children’s data, scale and providers before closing that assessment.
- Keep optional storage off publicly. Test fresh, reject, custom, withdrawal, expiry, reconnection and deletion across origins before any return. Require specific consent where applicable. Minimize transaction reminders and expire them on completion or timeout.
- Keep live actions, workshops, guestbook, hosted models and user keys offline. Before adding any, review each data field and recipient, exercise permission and deletion controls, and check model terms, training, retention and AI obligations. For public writes, verify network, action, destination, amount, fee, irreversibility and public visibility before approval. Provide a workshop path without sharing.
- No payments, commercial promotion or credits. Resolve [ownership and license conditions](../LICENSE.md), dependencies, brand clearance, and consumer, tax, payment and crypto regulation before any commercial change. Recheck the exact deployment and notices after each change.

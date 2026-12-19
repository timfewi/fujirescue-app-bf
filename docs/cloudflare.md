# Cloudflare deployment

The [public Lab](https://fujirescue.app/) serves the Astro landing page at the root and the React app at [chat.fujirescue.app](https://chat.fujirescue.app/). Both hosts serve the same-origin FastAPI routes. Wallet approvals stay in MetaMask. The Worker uses Fetch for outbound HTTPS and a SQLite-backed Durable Object for shared workshop state and the model quota. Local development still uses Uvicorn and in-memory rooms.

## Public access

The two hostnames separate the landing page and chat in browsers. They share one deployment and API. Both hosts, the workers.dev address and the Git repository are public. Keep personal notes, production data, credentials and internal reports out of the repository. Treat every client bundle and API response as public. The consent cookie shares only storage choices between the two hosts.

The Worker build checks `web/dist` against the [public asset list](../scripts/public-assets.ts). It rejects unexpected files, source maps and known credential patterns. Review changes to this list when adding pages or assets. [Response headers](../web/public/_headers) limit script sources, outbound connections and embedding. Release tests verify those protections and the public configuration fields on both domains.

Before introducing accounts, billing or private team tools, deploy the marketing site separately with static assets only. Keep the application, model bindings and state in a Worker with its own deployment permissions. Preserve the documented read-only agent API or announce a migration. Require server-side authorization for all private operations.

## Automatic deployment

The [Check workflow](../.github/workflows/check.yml) runs on pushes and pull requests. After all three operating systems pass, it builds the Worker once, checks the package with Wrangler and tests the UI, API and workshop flow against local workerd. Browser tests use simulated wallets. The job starts the local server with no production credentials.

Only a push to `main` can publish. Releases run one at a time. The job checks the current branch tip before publishing so a slower, superseded run cannot overwrite a newer release. The deployment uses the tested code and assets. CI omits the remote AI binding from its generated local configuration to avoid calling production models. It skips custom build hooks. A final public smoke test checks the UI, health endpoint, anonymous model settings and the streamed demo. A failed post-deployment check reports a failure after publication. Inspect the active version before deciding whether to roll back.

To enable automatic publishing, configure the [Actions settings](https://github.com/timfewi/fujirescue-app-bf/settings/secrets/actions) for this repository.

| Name | Location | Value |
| --- | --- | --- |
| `CLOUDFLARE_ACCOUNT_ID` | Actions variable | The account that owns `fuji-rescue-lab` |
| `CLOUDFLARE_API_TOKEN` | Actions secret | A [Worker deployment token](https://developers.cloudflare.com/workers/ci-cd/external-cicd/github-actions/) restricted to that account |

The Worker serves `fujirescue.app` and `chat.fujirescue.app` as custom domains and keeps its workers.dev URL available. Include the `fujirescue.app` zone when scoping the deployment token. Confirm the chat hostname is available before provisioning. The asset binding selects the chat shell for requests to the chat root. The local and workers.dev preview path is `/chat/`. Existing local history on the apex remains accessible there after opting in. Browser records do not move between origins.

Only the deploy step receives the Cloudflare token. If either setting is missing, the workflow still runs all tests, warns in the job summary and skips publication and live verification. After configuring both settings, rerun the workflow for the current push to `main` or push a new commit. A failed deployment or live verification fails the job.

## Code layout

- `api/routing.py` selects valid intents. `api/planner.py` handles optional model calls. `api/agent.py` runs the investigation and computes the result from chain evidence.
- `api/rooms.py` defines room access and progress rules for both local memory and Durable Object storage. `api/quota.py` holds the shared call limits. Keep the existing object namespace, name and migration history when upgrading.
- `web/src/chat.ts` parses questions and renders answer data. `web/src/investigationClient.ts` manages HTTP requests, streamed results and wallet health checks.

## Build and deploy

Use Bun 1.5.0, uv 0.13.13 and Node.js 24. The Bun lockfile pins Wrangler. Run from the repository root with a clean checkout of the code you want to publish.

```sh
bun install --frozen-lockfile
bun run check
bun run wrangler whoami
bun run wrangler deploy --dry-run
bun run wrangler deploy --keep-vars
```

Wrangler runs the build in [wrangler.jsonc](../wrangler.jsonc). It stages the API and the pinned contract in generated directories under `cloudflare/`. Python packages for WebAssembly come from `pylock.toml`. When Python dependencies change, refresh that lock with `uvx --from workers-py pywrangler sync --upgrade` and review the diff. The local Python setup continues to use `uv.lock`.

Run `bun run worker:build` followed by `wrangler dev --local --config wrangler.local.json` for a local Worker preview without the remote AI binding. Keep local secrets out of the preview by setting `CLOUDFLARE_LOAD_DEV_VARS_FROM_DOT_ENV=false` and using dummy values in an ignored `.dev.vars` file. The deployment does not upload `.env.local`. Configure optional public settings such as `FUJI_GUESTBOOK_ADDRESS` and `FUJI_TOKENS` as Worker variables in Wrangler.

## Public model configuration

The deployed AI binding offers GLM 4.7 Flash and Gemma 4 26B through [Workers AI](https://developers.cloudflare.com/workers-ai/configuration/bindings/). These use the account’s [daily free allocation](https://developers.cloudflare.com/workers-ai/platform/pricing/). Monitor account-wide usage. On paid plans other workloads can consume the allowance and cause overages. The app caps these calls at 14,000 UTF-8 bytes of serialized input and 512 output tokens. Removing the AI binding disables these models.

Run `wrangler secret put OPENROUTER_API_KEY` to add GLM 5.3 Free on Decart and Toolcall Fast on ScaleDown. Verify secret names with `wrangler secret list`. Never store keys in client variables or source files. Removing this secret leaves Workers AI available. Check the [model catalog](https://openrouter.ai/api/v1/models) and [zero-retention endpoints](https://openrouter.ai/api/v1/endpoints/zdr) when changing the allowlist. OpenRouter requests pin the provider, require zero retention and zero token prices, and permit at most 1,024 output tokens.

All models share 20 calls per rolling minute and 50 per rolling 24 hours across the deployment. An investigation can make three calls. Failed attempts count. Requests never switch providers automatically. A failed model call falls back to local rules. The read-only API uses no model unless explicitly requested.

## Verify the release

Check both domains, privacy choices, agent documentation and demo. Check that `/api/config` lists exactly the configured models. Send a synthetic question to each model and verify its provider in the reply. Switch to Local rules and repeat. Verify that changing models preserves the draft and excludes earlier AI context. Test wallet approval with a simulated wallet. Complete the [launch review](commercial-roadmap.md) before commercial release.

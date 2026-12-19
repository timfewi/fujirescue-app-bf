# Cloudflare deployment

The [public Lab](https://fujirescue.app/) serves the Astro landing page at the root and the React app at [chat.fujirescue.app](https://chat.fujirescue.app/). Both hosts serve the same-origin FastAPI routes. Wallet approvals stay in MetaMask. The Worker uses Fetch for outbound HTTPS and a SQLite-backed Durable Object for shared workshop state and the OpenRouter quota. Local development still uses Uvicorn and in-memory rooms.

## Automatic deployment

The [Check workflow](../.github/workflows/check.yml) runs on pushes and pull requests. After all three operating systems pass, it builds the Worker once, checks the package with Wrangler and tests the UI, API and workshop flow against local workerd. Browser tests use simulated wallets. The job starts the local server with no production credentials.

Only a push to `main` can publish. Releases run one at a time. The job checks the current branch tip before publishing so a slower, superseded run cannot overwrite a newer release. The deployment uses the same generated `wrangler.prebuilt.json` and files tested locally. It skips custom build hooks. A final public smoke test checks the UI, health endpoint, anonymous model settings and the streamed demo. A failed post-deployment check reports a failure after publication. Inspect the active version before deciding whether to roll back.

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

Use Bun 1.4.5, uv 0.13.13 and Node.js 24. The Bun lockfile pins Wrangler. Run from the repository root with a clean checkout of the code you want to publish.

```sh
bun install --frozen-lockfile
bun run check
bun run wrangler whoami
bun run wrangler deploy --dry-run
bun run wrangler deploy --keep-vars
```

Wrangler runs the build in [wrangler.jsonc](../wrangler.jsonc). It stages the API and the pinned contract in generated directories under `cloudflare/`. Python packages for WebAssembly come from `pylock.toml`. When Python dependencies change, refresh that lock with `uvx --from workers-py pywrangler sync --upgrade` and review the diff. The local Python setup continues to use `uv.lock`.

Run `wrangler dev --local` for a local Worker preview. Keep local secrets out of the preview by setting `CLOUDFLARE_LOAD_DEV_VARS_FROM_DOT_ENV=false` and using dummy values in an ignored `.dev.vars` file. The deployment does not upload `.env.local`. Configure optional public settings such as `FUJI_GUESTBOOK_ADDRESS` and `FUJI_TOKENS` as Worker variables in Wrangler.

## Public OpenRouter access

Run `wrangler secret put OPENROUTER_API_KEY` to offer AI after opt-in. Remove the retired provider secret from the Worker and revoke its key at the provider. A deployment with `--keep-vars` can retain obsolete settings. Verify the secret names with `wrangler secret list`. To disable AI, run `wrangler secret delete OPENROUTER_API_KEY`. Never put keys in Astro public variables or source files.

The shared Durable Object reserves up to 20 calls per rolling minute and 50 per rolling 24 hours, including failures. Each request allows up to 1,024 output tokens. An investigation can make three calls. External callers can use the allowance. Provider limits may be lower. The app falls back to local rules when routing or quota fails. Cloudflare usage is separate.

On 19 December 2026 the [model catalog](https://openrouter.ai/api/v1/models) listed free tool-capable models including GLM 5.3, Google Gemma 4 26B A4B and Gemma 4 31B. The [zero-retention endpoint list](https://openrouter.ai/api/v1/endpoints/zdr) included GLM 5.3 on Decart with required tool selection. Availability changes. Check both lists and [free account limits](https://openrouter.ai/collections/free-models/) before launch. The app pins that model and provider. Do not silently relax the privacy or price filters.

## Verify the release

Complete the [launch review](commercial-roadmap.md) including the legal placeholders before publishing. Exercise both root URLs. Wrangler infers the first route locally. Use `wrangler dev --local --local-upstream chat.fujirescue.app` to preview the chat hostname. Check the privacy controls, /agents/, /api/openapi.json and the simulated receipt. Confirm that AI remains off after reload and local checks work without credentials. With a configured test key, explicitly select the model, ask a synthetic question and check for the OpenRouter attribution. This consumes quota. Join a workshop from another window, check the board and end the workshop.

# Cloudflare deployment

The [public Lab](https://fujirescue.app/) serves the Vite build and the FastAPI routes on one origin. Wallet approvals stay in MetaMask. The Worker uses Fetch for outbound HTTPS and a SQLite-backed Durable Object for shared workshop state and the jury quota. Local development still uses Uvicorn and in-memory rooms.

## Automatic deployment

The [Check workflow](../.github/workflows/check.yml) runs on pushes and pull requests. After all three operating systems pass, it builds the Worker once, checks the package with Wrangler and tests the UI, API and workshop flow against local workerd. Browser tests use simulated wallets. The job starts the local server with no production credentials.

Only a push to `main` can publish. Releases run one at a time. The job checks the current branch tip before publishing so a slower, superseded run cannot overwrite a newer release. The deployment uses the same generated `wrangler.prebuilt.json` and files tested locally. It skips custom build hooks. A final public smoke test checks the UI, health endpoint, anonymous model settings and the streamed demo. A failed post-deployment check reports a failure after publication. Inspect the active version before deciding whether to roll back.

To enable automatic publishing, configure the [Actions settings](https://github.com/timfewi/fujirescue-app-bf/settings/secrets/actions) for this repository.

| Name | Location | Value |
| --- | --- | --- |
| `CLOUDFLARE_ACCOUNT_ID` | Actions variable | The account that owns `fuji-rescue-lab` |
| `CLOUDFLARE_API_TOKEN` | Actions secret | A [Worker deployment token](https://developers.cloudflare.com/workers/ci-cd/external-cicd/github-actions/) restricted to that account |

The Worker serves `fujirescue.app` as its custom domain and keeps its workers.dev URL available. Include the `fujirescue.app` zone when scoping the deployment token. The API checks both hostnames. Sessions are host-specific, so open the private invitation on the hostname you intend to use.

Keep `JURY_SECRET` and `XAI_API_KEY` in the Worker secret store. Only the deploy step receives the Cloudflare token. If either setting is missing, the workflow still runs all tests, warns in the job summary and skips publication and live verification. After configuring both settings, rerun the workflow for the current push to `main` or push a new commit. A failed deployment or live verification fails the job.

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

## Jury access

Without both `XAI_API_KEY` and `JURY_SECRET` as Worker secrets, hosted Grok access stays off. Ordinary redeployments preserve existing secrets. Anyone with the private invite link can activate Grok. Share it directly with reviewers and keep it out of tickets, public submissions and version control.

The invite is exchanged for a signed, secure, HTTP-only cookie valid for eight hours. The browser removes the link fragment before rendering. The composer selects **grok-4.7** by default for authorized sessions unless the server configures another model. Choose **Local rules** to disable Grok until reload. The public page works without the link and uses local rules. Both chat and workshop diagnostics check the session on the server.

To provision a new invite or revoke a shared link and its sessions, run the following from the repository root. This rotates the jury secret. It assumes the xAI secret is already provisioned with `wrangler secret put XAI_API_KEY`.

```sh
uv run --frozen python - <<'PY'
import os
import secrets
import subprocess
from pathlib import Path
from api.jury import sign

os.umask(0o077)
secret = secrets.token_hex(32)
subprocess.run(["wrangler", "secret", "put", "JURY_SECRET"], input=secret, text=True, check=True)
path = Path(".tools/jury-url.txt")
path.parent.mkdir(exist_ok=True)
path.write_text("https://fujirescue.app/#jury=" + sign(secret, "invite") + "\n")
PY
```

The service permits up to 30 model calls in a rolling minute and 500 total across all reviewers, including failed attempts. Redeploying and rotating the invite preserve the counter. Each call requests low reasoning effort and at most 512 output tokens. One investigation may use up to three calls. The Lab falls back to local rules when the quota is exhausted. For immediate shutdown, run `wrangler secret delete XAI_API_KEY`.

The call limit does not guarantee a maximum bill. Check prepaid credits and invoiced spending limits in the [provider billing settings](https://docs.grok.com/developers/faq/billing). Cloudflare usage is billed separately.

## Verify the release

Check `/api/health`, then open a fresh private browser window. Confirm that Grok is unavailable, the demo verifies ALP-42 and the sample Fuji transaction is confirmed. Open a workshop, join in a second window, check the board and end the workshop. With the private invite, verify the model selector separately. Sending a Grok query consumes quota.

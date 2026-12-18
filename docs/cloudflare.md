# Cloudflare deployment

The [public Lab](https://fuji-rescue-lab.timwitter0.workers.dev/) serves the Vite build and the FastAPI routes on one origin. Wallet approvals stay in MetaMask. The Worker uses Fetch for outbound HTTPS and a SQLite-backed Durable Object for shared workshop state and the jury quota. Local development still uses Uvicorn and in-memory rooms.

## Build and deploy

Use Bun 1.4.5, uv 0.13.13 and Wrangler 4.176.0 or compatible versions. Run from the repository root with a clean checkout of the code you want to publish.

```sh
bun install --frozen-lockfile
bun run check
wrangler whoami
wrangler deploy --dry-run
wrangler deploy
```

Wrangler runs the build in [wrangler.jsonc](../wrangler.jsonc). It stages the API and the pinned contract in generated directories under `cloudflare/`. Python packages for WebAssembly come from `pylock.toml`. When Python dependencies change, refresh that lock with `uvx --from workers-py pywrangler sync --upgrade` and review the diff. The local Python setup continues to use `uv.lock`.

Run `wrangler dev --local` for a local Worker preview. Keep local secrets out of the preview by setting `CLOUDFLARE_LOAD_DEV_VARS_FROM_DOT_ENV=false` and using dummy values in an ignored `.dev.vars` file. The deployment does not upload `.env.local`. Configure optional public settings such as `FUJI_GUESTBOOK_ADDRESS` and `FUJI_TOKENS` as Worker variables in Wrangler.

## Jury access

Without both `XAI_API_KEY` and `JURY_SECRET` as Worker secrets, hosted Grok access stays off. Ordinary redeployments preserve existing secrets. Anyone with the private invite link can activate Grok. Share it directly with reviewers and keep it out of tickets, public submissions and version control.

The invite is exchanged for a signed, secure, HTTP-only cookie valid for eight hours. The browser removes the link fragment before rendering. Select **Local** in the composer, then **grok-4.7** to opt in. The public page works without the link and uses local rules. Both chat and workshop diagnostics check the session on the server.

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
path.write_text("https://fuji-rescue-lab.timwitter0.workers.dev/#jury=" + sign(secret, "invite") + "\n")
PY
```

The service permits up to 30 model calls in a rolling minute and 500 total across all reviewers, including failed attempts. Redeploying and rotating the invite preserve the counter. Each call requests low reasoning effort and at most 512 output tokens. One investigation may use up to three calls. The Lab falls back to local rules when the quota is exhausted. For immediate shutdown, run `wrangler secret delete XAI_API_KEY`.

The call limit does not guarantee a maximum bill. Check prepaid credits and invoiced spending limits in the [provider billing settings](https://docs.grok.com/developers/faq/billing). Cloudflare usage is billed separately.

## Verify the release

Check `/api/health`, then open a fresh private browser window. Confirm that Grok is unavailable, the demo verifies ALP-42 and the sample Fuji transaction is confirmed. Open a workshop, join in a second window, check the board and end the workshop. With the private invite, verify the model selector separately. Sending a Grok query consumes quota.

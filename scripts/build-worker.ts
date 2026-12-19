import { copyFileSync, mkdirSync, readdirSync, rmSync } from "node:fs";
import { verifyPublicAssets } from "./public-assets";

verifyPublicAssets("web/dist");

// Stage only the API and the pinned contract. Keep .env files and local virtual
// environments outside Wrangler's Python module root.
for (const name of ["api", "contracts"]) {
  const target = "cloudflare/" + name;
  rmSync(target, { recursive: true, force: true });
  mkdirSync(target);
}
for (const file of readdirSync("api")) {
  if (file.endsWith(".py")) copyFileSync("api/" + file, "cloudflare/api/" + file);
}
copyFileSync("contracts/Guestbook.json", "cloudflare/contracts/Guestbook.json");

// CI tests and publishes the same files without re-running build hooks with credentials.
const config = Bun.JSONC.parse(await Bun.file("wrangler.jsonc").text()) as Record<string, unknown>;
delete config.build;
await Bun.write("wrangler.prebuilt.json", JSON.stringify(config, null, 2));

// Workers AI always uses real infrastructure, even in development. Keep CI offline.
delete config.ai;
await Bun.write("wrangler.local.json", JSON.stringify(config, null, 2));

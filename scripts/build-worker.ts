import "./build-demo";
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

// Production has no application assets, ASGI entry point or model binding.
const config = Bun.JSONC.parse(await Bun.file("wrangler.jsonc").text()) as Record<string, unknown>;
if (
  config.main !== "cloudflare/public.js" ||
  config.assets ||
  config.ai ||
  config.workers_dev ||
  config.preview_urls
) {
  throw new Error(
    "Only the browser demo can be public. Review the release gates before reopening.",
  );
}
delete config.build;
await Bun.write("wrangler.prebuilt.json", JSON.stringify(config, null, 2));
const lab = Bun.JSONC.parse(await Bun.file("wrangler.lab.jsonc").text());
await Bun.write("wrangler.local.json", JSON.stringify(lab, null, 2));

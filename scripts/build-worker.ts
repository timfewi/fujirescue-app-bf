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

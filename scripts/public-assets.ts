import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

// Every file under the asset root may be delivered without running Python.
const allowed = new Set([
  "_headers",
  "index.html",
  "agents/index.html",
  "chat/index.html",
  "legal/index.html",
  "privacy/index.html",
  "fuji-guide.webp",
  "fuji-sunrise.webp",
  "fuji.svg",
  "mark.svg",
  "clear-data.js",
  "robots.txt",
  "sitemap.xml",
  "llms.txt",
]);
const generated = /^_astro\/[\w-][\w.-]*\.[\w-]{8}\.(?:css|js|woff2?)$/;

export function verifyPublicAssets(root: string) {
  const missing = new Set(allowed);
  const secrets = [
    process.env.OPENROUTER_API_KEY,
    process.env.CLOUDFLARE_API_TOKEN,
    process.env.GITHUB_TOKEN,
  ].filter((value): value is string => !!value);
  function visit(prefix: string) {
    for (const entry of readdirSync(join(root, prefix), { withFileTypes: true })) {
      const file = prefix + entry.name;
      if (entry.isDirectory() && ["_astro", "agents", "chat", "legal", "privacy"].includes(file)) {
        visit(file + "/");
        continue;
      }
      if (!entry.isFile() || (!allowed.has(file) && !generated.test(file))) {
        throw new Error("Unapproved public asset. Review the build directory before deploying.");
      }
      missing.delete(file);
      const data = readFileSync(join(root, file));
      if (
        secrets.some((value) => data.includes(value)) ||
        /-----BEGIN [\w ]*PRIVATE KEY-----|sk-or-v1-[a-zA-Z0-9]{32,}/.test(data.toString())
      ) {
        throw new Error("Possible credentials in public assets. Deployment stopped.");
      }
    }
  }
  visit("");
  if (missing.size) throw new Error("Missing required public assets: " + [...missing].join(", "));
}

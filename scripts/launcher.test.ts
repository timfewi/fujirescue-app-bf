import { afterEach, expect, test } from "bun:test";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { localCache } from "./local-cache";
import { host, previewPort } from "./port";
import { verifyPublicAssets } from "./public-assets";

const roots: string[] = [];
function fixture() {
  const root = mkdtempSync(join(tmpdir(), "fuji-"));
  roots.push(root);
  function put(file: string, value = "") {
    const path = join(root, file);
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, value, { mode: 0o755 });
  }
  return { root, put };
}

afterEach(() => {
  for (const root of roots.splice(0)) rmSync(root, { force: true, recursive: true });
});

test("only a successful, unchanged install can be reused", () => {
  const { root, put } = fixture();
  put("package.json", JSON.stringify({ dependencies: { astro: "1" } }));
  put("bun.lock", "first");
  let installs = 0;
  function install() {
    installs++;
    put("node_modules/astro/package.json", "{}");
    for (const tool of ["astro", "tsc"]) {
      put("node_modules/.bin/" + tool + (process.platform === "win32" ? ".exe" : ""));
    }
  }
  localCache(root).install(install);
  localCache(root).install(install);
  expect(installs).toBe(1);
  put("bun.lock", "second");
  localCache(root).install(install);
  expect(installs).toBe(2);
  rmSync(join(root, "node_modules/astro/package.json"));
  localCache(root).install(install);
  expect(installs).toBe(3);
  expect(() =>
    localCache(root).install(() => {
      throw Error("scan failed");
    }, true),
  ).toThrow("scan failed");
  localCache(root).install(install);
  expect(installs).toBe(4);
});

test("preview rebuilds on edited sources, public files or missing output", () => {
  const { root, put } = fixture();
  let builds = 0;
  const build = () => put("web/dist/index.html", String(++builds));
  localCache(root).build(build);
  localCache(root).build(build);
  expect(builds).toBe(1);
  put("web/src/pages/index.astro", "updated");
  localCache(root).build(build);
  put("web/public/_headers", "updated");
  localCache(root).build(build);
  rmSync(join(root, "web/dist/index.html"));
  localCache(root).build(build);
  expect(builds).toBe(4);
});

test("preview skips an occupied loopback port and leaves its owner running", async () => {
  const busy = createServer();
  await new Promise<void>((ready) => busy.listen(0, host, ready));
  try {
    const address = busy.address();
    if (!address || typeof address === "string") throw Error("Missing test port");
    expect(await previewPort(address.port)).toBeGreaterThan(address.port);
    expect(busy.listening).toBe(true);
  } finally {
    busy.close();
  }
});

test("reject unexpected files, source maps and credentials before packaging", () => {
  for (const file of [".env.local", "archive.zip", "_astro/chat.js.map", "api/main.py"]) {
    const { root, put } = fixture();
    put(file);
    expect(() => verifyPublicAssets(root)).toThrow("Unapproved public asset");
  }
  const { root, put } = fixture();
  put("_astro/chat.12345678.js", "-----BEGIN PRIVATE KEY-----");
  expect(() => verifyPublicAssets(root)).toThrow("Possible credentials");
});

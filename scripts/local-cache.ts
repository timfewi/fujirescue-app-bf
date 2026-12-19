import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";

function fingerprint(root: string, patterns: string[], seed = "") {
  const hash = new Bun.CryptoHasher("sha256").update(seed);
  for (const pattern of patterns) {
    const files = new Bun.Glob(pattern).scanSync({ cwd: root, dot: true, onlyFiles: true });
    for (const file of [...files].sort()) {
      const data = readFileSync(join(root, file));
      hash.update(JSON.stringify([file, data.length])).update(data);
    }
  }
  return hash.digest("hex");
}

export function localCache(root = process.cwd()) {
  const cache = join(root, "node_modules/.cache/fuji");
  const installed = join(cache, "installed");
  const built = join(cache, "built");
  const deps = fingerprint(
    root,
    ["package.json", "bun.lock", "bunfig.toml", "patches/**/*"],
    [Bun.revision, process.platform, process.arch].join("/"),
  );
  function matches(path: string, value: string) {
    return existsSync(path) && readFileSync(path, "utf8") === value;
  }
  function installation() {
    const pkg = JSON.parse(readFileSync(join(root, "package.json"), "utf8"));
    const manifests = Object.keys({ ...pkg.dependencies, ...pkg.devDependencies }).map(
      (name) => "node_modules/" + name + "/package.json",
    );
    if (!manifests.every((path) => existsSync(join(root, path)))) return;
    if (
      !["astro", "tsc"].every((name) => Bun.which(name, { PATH: join(root, "node_modules/.bin") }))
    )
      return;
    return fingerprint(root, manifests, deps);
  }
  function sources() {
    return fingerprint(
      root,
      [
        "web/src/**/*",
        "web/public/**/*",
        "web/astro.config.mjs",
        "web/.env*",
        "contracts/Guestbook.*",
        "tsconfig.json",
        "scripts/*.ts",
        "e2e/*.ts",
        "playwright.config.ts",
      ],
      deps,
    );
  }
  const output = () => fingerprint(root, ["web/dist/**/*"]);
  return {
    install(run: () => void, force = false) {
      const current = installation();
      const unchanged = current && matches(installed, current);
      if (!force && unchanged) return;
      rmSync(installed, { force: true });
      if (!unchanged) rmSync(built, { force: true });
      run();
      const result = installation();
      if (result) {
        mkdirSync(cache, { recursive: true });
        writeFileSync(installed, result);
      }
    },
    build(run: () => void) {
      const input = sources();
      if (matches(built, input + output())) return;
      rmSync(built, { force: true });
      run();
      mkdirSync(cache, { recursive: true });
      writeFileSync(built, input + output());
    },
  };
}

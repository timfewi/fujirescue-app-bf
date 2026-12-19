import { localCache } from "./local-cache";

const task = Bun.argv[2] ?? "dev";
const tasks = [
  "dev",
  "setup",
  "api",
  "web",
  "test",
  "build",
  "start",
  "lint",
  "fmt",
  "staged",
  "check",
];
if (!tasks.includes(task) || Bun.argv.length > 3) {
  console.error(`Usage: lab [${tasks.join("|")}]`);
  process.exit(1);
}

function bun(...args: string[]) {
  const result = Bun.spawnSync([process.execPath, ...args], {
    stdin: "inherit",
    stdout: "inherit",
    stderr: "inherit",
  });
  if (!result.success) process.exit(result.exitCode || 1);
}

if (task === "web") {
  const probe = Bun.spawnSync([process.execPath, "scripts/check-web.ts"], { stdout: "inherit" });
  if (probe.success) process.exit(0);
}
if (!["api", "staged"].includes(task)) {
  const cache = localCache();
  const force = Boolean(process.env.CI) || task === "setup" || task === "check";
  cache.install(() => bun("install", "--frozen-lockfile"), force);
  if (task === "start") cache.build(() => bun("run", "build"));
}
if (task === "setup" || task === "dev") bun("scripts/run.ts", "sync");
if (task === "setup") process.exit(0);

// Replace the launcher so the server receives terminal signals directly.
if (process.platform !== "win32" && process.execve) {
  process.execve(process.execPath, [process.execPath, "run", task], process.env);
}
bun("run", task);

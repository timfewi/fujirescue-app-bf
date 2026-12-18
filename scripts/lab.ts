export {};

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

if (!["api", "staged"].includes(task)) bun("install", "--frozen-lockfile");
if (task === "setup" || task === "dev") bun("scripts/run.ts", "sync");
if (task === "setup") process.exit(0);
if (task === "web") {
  const probe = Bun.spawnSync([process.execPath, "scripts/check-web.ts"], { stdout: "inherit" });
  if (probe.success) process.exit(0);
}
if (task === "start") bun("run", "build");

// Replace the launcher so the server receives terminal signals directly.
if (process.platform !== "win32" && process.execve) {
  process.execve(process.execPath, [process.execPath, "run", task], process.env);
}
bun("run", task);

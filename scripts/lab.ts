export {};

const task = Bun.argv[2] ?? "dev";
const tasks = ["dev", "setup", "api", "web", "test", "build", "start", "lint", "fmt", "check"];
if (!tasks.includes(task) || Bun.argv.length > 3) {
  console.error(`Usage: lab [${tasks.join("|")}]`);
  process.exit(1);
}

function bun(...args: string[]) {
  const result = Bun.spawnSync([process.execPath, ...args], {
    stdin: "inherit", stdout: "inherit", stderr: "inherit",
  });
  if (!result.success) process.exit(result.exitCode || 1);
}

if (!["api", "lint", "fmt"].includes(task)) bun("install", "--frozen-lockfile");
if (task === "setup" || task === "dev") bun("scripts/run.ts", "sync");
if (task === "setup") process.exit(0);
if (task === "web") {
  const probe = Bun.spawnSync([process.execPath, "scripts/check-web.ts"], { stdout: "inherit" });
  if (probe.success) process.exit(0);
}
if (task === "start") bun("run", "build");

if (task === "fmt") {
  bun("scripts/run.ts", "ruff", "format");
} else if (task === "lint" || task === "check") {
  if (task === "check") bun("run", "check");
  bun("scripts/run.ts", "ruff", "check");
  bun("scripts/run.ts", "ruff", "format", "--check");
} else {
  // Replace the launcher so the server receives terminal signals directly.
  if (process.platform !== "win32" && process.execve) {
    process.execve(process.execPath, [process.execPath, "run", task], process.env);
  }
  bun("run", task);
}

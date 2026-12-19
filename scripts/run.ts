import { defaultPort, host, previewPort } from "./port";
// Keep the same entry points on Windows, macOS, Linux and NixOS.
const mode = Bun.argv[2];
const nixOS =
  (await Bun.file("/etc/NIXOS").exists()) ||
  (
    await Bun.file("/etc/os-release")
      .text()
      .catch(() => "")
  ).includes("ID=nixos");
const uv = Bun.which("uv") ? ["uv"] : nixOS ? ["nix", "shell", "nixpkgs#uv", "-c", "uv"] : [];
if (!uv.length) {
  console.error("Install uv from https://docs.astral.sh/uv/ and try again.");
  process.exit(1);
}
const pythonOptions = ["--frozen", ...(nixOS ? ["--no-managed-python"] : [])];
const python = [...uv, "run", ...pythonOptions];
const run = (cmd: string[]) =>
  Bun.spawn(cmd, { stdin: "inherit", stdout: "inherit", stderr: "inherit" });

if (mode === "sync") {
  process.exit(await run([...uv, "sync", ...pythonOptions]).exited);
}
if (mode === "ruff") {
  const nixRuff = Bun.which("ruff") ? ["ruff"] : ["nix", "shell", "nixpkgs#ruff", "-c", "ruff"];
  const ruff = nixOS ? nixRuff : [...python, "ruff"];
  process.exit(await run([...ruff, ...Bun.argv.slice(3)]).exited);
}
if (mode === "test") {
  process.exit(await run([...python, "pytest", "-q"]).exited);
}
if (!["api", "dev", "start"].includes(mode)) throw new Error("Unknown command");

// Only the self-contained preview can move. Astro proxies development requests to 8010.
const port = mode === "start" ? await previewPort() : defaultPort;
if (port !== defaultPort) {
  console.log(`Port ${defaultPort} is busy. Opening the preview at http://${host}:${port}/`);
}
const server = run([
  ...python,
  "uvicorn",
  "api.main:app",
  "--host",
  host,
  "--port",
  String(port),
  ...(mode === "start" ? [] : ["--reload", "--reload-dir", "api"]),
]);
const children = [server];
if (mode === "dev") children.push(run([process.execPath, "run", "web"]));
function stop() {
  for (const child of children) if (child.exitCode === null) child.kill();
}
process.on("SIGINT", stop);
process.on("SIGTERM", stop);
const result = await Promise.race(children.map((child) => child.exited));
stop();
await Promise.all(children.map((child) => child.exited));
process.exit(result);

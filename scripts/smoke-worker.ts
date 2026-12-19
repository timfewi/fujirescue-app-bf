import assert from "node:assert/strict";

const base = new URL(Bun.argv[2]);
async function request(path: string, data?: object) {
  const response = await fetch(new URL(path, base), {
    signal: AbortSignal.timeout(15000),
    ...(data && {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(data),
    }),
  });
  assert.equal(response.status, 200, path);
  return response;
}

const landing = await request("/");
const chat = await request(
  base.hostname === "fujirescue.app" ? "https://chat.fujirescue.app/" : "/chat/",
);
for (const page of [landing, chat]) {
  const policy = page.headers.get("content-security-policy") ?? "";
  assert.match(policy, /frame-ancestors 'none'/);
  assert.match(policy, /script-src 'self'(?:;|$)/);
  assert.equal(page.headers.get("referrer-policy"), "no-referrer");
}
assert.match(await landing.text(), /<h1/);
assert.match(await chat.text(), /<div id="root">/);
assert.ok((await (await request("/api/openapi.json")).json()).paths["/api/investigate"]);
assert.deepEqual(await (await request("/api/health")).json(), { status: "ok" });
for (const origin of new Set([new URL(landing.url).origin, new URL(chat.url).origin])) {
  const settings = await request(new URL("/api/config", origin).href);
  assert.equal(settings.headers.get("cache-control"), "no-store");
  const config = await settings.json();
  assert.deepEqual(Object.keys(config).sort(), ["guestbook", "model", "models", "openrouter"]);
  assert.equal(typeof config.openrouter, "boolean");
  for (const model of config.models) {
    assert.deepEqual(Object.keys(model).sort(), ["agent", "id", "label", "provider"]);
  }
}

const response = await request("/api/investigate?stream=true", { mode: "demo", code: "ALP-42" });
const frames = (await response.text())
  .trim()
  .split("\n")
  .map((line) => JSON.parse(line));
assert.ok(frames.some((frame) => frame.step));
assert.equal(frames.at(-1)?.result?.state, "verified");
assert.equal(frames.at(-1)?.result?.agent, "local");

// Only exercise writable Durable Object state on the local simulator.
if (base.hostname === "127.0.0.1") {
  const host = await (await request("/api/workshop/create", {})).json();
  try {
    await request("/api/workshop/join", { code: host.code });
    const board = await (await request("/api/workshop/board", host)).json();
    assert.equal(board.length, 1);
  } finally {
    await request("/api/workshop/leave", host);
  }
}
console.log("Worker checks passed for", base.origin);

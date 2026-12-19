export {};

// Only the standalone recipe can exit early. The dev supervisor tracks Astro's lifetime.
const url = "http://127.0.0.1:5174/chat/";
const html = await fetch(url, { redirect: "error", signal: AbortSignal.timeout(1500) })
  .then((response) => (response.ok ? response.text() : ""))
  .catch(() => "");

if (!html.includes('src="/@vite/client"') || !html.includes("<title>Fuji Rescue · Lab</title>")) {
  process.exit(1);
}
console.log(`Fuji Rescue Lab is already running at ${url}`);

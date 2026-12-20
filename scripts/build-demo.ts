import { copyFile } from "node:fs/promises";

// Bundle only the browser simulator and the shared chat animation, without the Lab or its API.
const build = await Bun.build({
  entrypoints: ["cloudflare/demo.js"],
  target: "browser",
  minify: true,
  env: "disable",
});
if (!build.success || build.outputs.length !== 1)
  throw new AggregateError(build.logs, "Demo build failed");
await Bun.write("cloudflare/demo-client.txt", build.outputs[0]);
await copyFile("node_modules/@fontsource-variable/geist/LICENSE", "cloudflare/geist-license.txt");

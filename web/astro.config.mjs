import { defineConfig } from "astro/config";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

export default defineConfig({
  site: "https://fujirescue.app",
  devToolbar: { enabled: false },
  server: { host: "127.0.0.1", port: 5174 },
  vite: {
    plugins: [react(), tailwindcss()],
    server: { strictPort: true, proxy: { "/api": "http://127.0.0.1:8010" } },
  },
});

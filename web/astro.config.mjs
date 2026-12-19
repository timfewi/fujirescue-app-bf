import { defineConfig } from "astro/config";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

export default defineConfig({
  site: "https://fujirescue.app",
  devToolbar: { enabled: false },
  server: { host: "127.0.0.1", port: 5174 },
  vite: {
    // Keep executable scripts external so both public sites can enforce script-src 'self'.
    build: { assetsInlineLimit: 0 },
    plugins: [react(), tailwindcss()],
    server: { strictPort: true, proxy: { "/api": "http://127.0.0.1:8010" } },
  },
});

import { defineConfig } from "vite";

const proxy = { "/api": process.env.AUDITOR_API_URL ?? "http://127.0.0.1:8002" };

export default defineConfig({
  server: { host: "127.0.0.1", port: 5174, strictPort: true, proxy },
  preview: { host: "127.0.0.1", port: 5174, strictPort: true, proxy },
});

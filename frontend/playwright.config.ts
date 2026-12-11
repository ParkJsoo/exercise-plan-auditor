import { fileURLToPath } from "node:url";
import { defineConfig } from "@playwright/test";

const root = fileURLToPath(new URL("..", import.meta.url));
const chrome = process.env.AUDITOR_CHROME_PATH;

export default defineConfig({
  testDir: "./tests",
  outputDir: "../.cache/playwright",
  workers: 1,
  use: {
    baseURL: "http://127.0.0.1:5174",
    launchOptions: chrome ? { executablePath: chrome } : undefined,
  },
  webServer: [
    {
      command: ".venv/bin/python -m uvicorn backend.app.main:app --host 127.0.0.1 --port 8002",
      url: "http://127.0.0.1:8002/api/v1/health",
      cwd: root,
    },
    { command: "npm run preview", url: "http://127.0.0.1:5174" },
  ],
});

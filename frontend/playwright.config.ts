import { fileURLToPath } from "node:url";
import { defineConfig } from "@playwright/test";

const root = fileURLToPath(new URL("..", import.meta.url));
const chrome = process.env.AUDITOR_CHROME_PATH;
const webPort = process.env.STUDIO_TEST_WEB_PORT ?? '5204';
const apiPort = process.env.STUDIO_TEST_API_PORT ?? '8014';

export default defineConfig({
  testDir: "./tests",
  outputDir: "../.cache/playwright",
  workers: 1,
  use: {
    baseURL: `http://127.0.0.1:${webPort}`,
    launchOptions: chrome ? { executablePath: chrome } : undefined,
  },
  webServer: [
    {
      command: `.venv/bin/python -m uvicorn backend.app.main:app --host 127.0.0.1 --port ${apiPort}`,
      url: `http://127.0.0.1:${apiPort}/api/v1/health`,
      cwd: root,
    },
    { command: `npm run preview -- --port ${webPort}`, url: `http://127.0.0.1:${webPort}`, env: { AUDITOR_API_URL: `http://127.0.0.1:${apiPort}` } },
  ],
});

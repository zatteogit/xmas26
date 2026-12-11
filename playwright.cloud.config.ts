// Prova della copia online (Cloudflare) in locale: Worker vero in `wrangler dev`, GitHub finto. Prima: npm run build:cloud
import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: 'tests/cloud',
  timeout: 120_000,
  workers: 1,
  use: { baseURL: 'http://localhost:8788', viewport: { width: 1600, height: 950 }, trace: 'off' },
  webServer: [
    { command: 'npx tsx tests/helpers/fakeGithubServer.ts', url: 'http://127.0.0.1:8799/__state', reuseExistingServer: false, timeout: 30_000 },
    { command: 'npx wrangler dev --port 8788 --var GITHUB_API:http://127.0.0.1:8799 --var GITHUB_TOKEN:buono --var GITHUB_BRANCH:main --var ACCESS_AUD:', url: 'http://localhost:8788/', reuseExistingServer: false, timeout: 90_000 },
  ],
});

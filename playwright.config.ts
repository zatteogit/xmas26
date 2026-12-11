import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: 'tests/e2e',
  timeout: 240_000,
  workers: 1, // i test dello Studio scrivono in content/: niente parallelismo
  use: { baseURL: 'http://localhost:5173', viewport: { width: 1600, height: 950 }, trace: 'off' },
  webServer: [
    { command: 'npm run dev', url: 'http://localhost:5173', reuseExistingServer: true, timeout: 60_000 },
    // Lo Studio come viene pubblicato online (modalità «demo»), per provare l'archivio condiviso.
    { command: 'npx vite --mode demo --port 5174 --strictPort', url: 'http://localhost:5174/studio.html', reuseExistingServer: true, timeout: 60_000 },
  ],
});

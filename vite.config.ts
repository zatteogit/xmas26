import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';
import { studioApi } from './scripts/studio-api.ts';

export default defineConfig(({ command }) => ({
  base: './', // build statica apribile da qualsiasi percorso, anche offline
  publicDir: 'assets/game',
  plugins: [react(), command === 'serve' ? studioApi() : null],
  build: {
    // Lo Studio non entra nella release: solo il gioco.
    rollupOptions: { input: 'index.html' },
    chunkSizeWarningLimit: 2000,
  },
  server: { port: 5173, strictPort: true },
  preview: { port: 4173, strictPort: true },
  test: { include: ['tests/unit/**/*.test.ts'] },
}));

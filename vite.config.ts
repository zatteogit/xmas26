import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';
import { studioApi } from './scripts/studio-api.ts';

export default defineConfig(({ command, mode }) => ({
  base: './', // build statica apribile da qualsiasi percorso, anche offline
  publicDir: 'assets/game',
  plugins: [
    react(), command === 'serve' ? studioApi() : null,
    mode === 'figma' ? {
      name: 'studio-figma-entry',
      configureServer(server) {
        server.middlewares.use((req, res, next) => {
          const url = new URL(req.url ?? '/', 'http://localhost');
          if (url.pathname.startsWith('/music/outrun/')) {
            res.statusCode = 404; res.end(); return;
          }
          if (url.pathname === '/') req.url = '/studio.html' + url.search;
          next();
        });
      },
    } : null,
  ],
  build: {
    // Lo Studio non entra nella release: solo il gioco. La modalità «demo» costruisce lo Studio di prova per il browser.
    rollupOptions: { input: mode === 'demo' ? 'studio.html' : 'index.html' },
    outDir: mode === 'demo' ? 'dist-studio' : 'dist',
    chunkSizeWarningLimit: 2000,
  },
  server: { port: 5173, strictPort: true },
  preview: { port: 4173, strictPort: true },
  test: { include: ['tests/unit/**/*.test.ts'] },
}));

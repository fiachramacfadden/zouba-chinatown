import { defineConfig } from 'vite';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

// Hero-ground bench: serves the repo root so the page imports the game's own code and public files.
const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');

export default defineConfig({
  root: repo,
  publicDir: path.join(repo, 'public'),
  cacheDir: path.join(repo, 'node_modules', '.vite-heroground'),
  server: { port: Number(process.env.HG_PORT || 5201), strictPort: false, host: '127.0.0.1' },
  optimizeDeps: { entries: ['tools/hero_ground/bench.html'] },
  appType: 'mpa',
});

import { defineConfig } from 'vite';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

// Asset workshop: serves the repo root so the viewer imports the game's own builder code from
// /src/game/... and the game's sky and textures from /public. No React, no server, no world.
const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');

export default defineConfig({
  root: repo,
  publicDir: path.join(repo, 'public'),
  cacheDir: path.join(repo, 'node_modules', '.vite-workshop'),
  server: { port: Number(process.env.WS_PORT || 5199), strictPort: false, host: '127.0.0.1' },
  optimizeDeps: { entries: ['tools/workshop/viewer.html'] },
  appType: 'mpa',
});

import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import crypto from 'node:crypto';

/**
 * SLOWLINK (docs/perf/SLOWLINK.md): content hashes of the files the three.js loaders fetch (models,
 * textures, Draco decoder). The build bakes them in (__ZB_ASSET_VER__); src/game/textureUrls.ts
 * appends ?v=<hash> to those URLs and the server marks a request whose v matches the file's hash
 * as immutable for a year. A changed file gets a new URL, so nothing stale is ever served.
 */
function assetVersions(root: string): Record<string, string> {
  const out: Record<string, string> = {};
  const walk = (dir: string) => {
    if (!fs.existsSync(dir)) return;
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
      const p = path.join(dir, e.name);
      if (e.isDirectory()) walk(p);
      else if (!/\.(br|gz|md)$/.test(e.name))
        out['/' + path.relative(root, p).split(path.sep).join('/')] = crypto.createHash('sha256').update(fs.readFileSync(p)).digest('hex').slice(0, 10);
    }
  };
  for (const d of ['models', 'textures', 'draco']) walk(path.join(root, d));
  return out;
}

/**
 * Writes .br and .gz next to every compressible file in the build output (JS, CSS, HTML, JSON,
 * HDR, GLB, WASM). The Express server serves them as-is, so nothing is compressed per request.
 */
function precompress(): Plugin {
  let outDir = 'dist';
  return {
    name: 'zouba-precompress',
    apply: 'build',
    configResolved(c) {
      outDir = path.resolve(c.root, c.build.outDir);
    },
    closeBundle() {
      const exts = /\.(js|mjs|css|html|json|svg|hdr|glb|wasm|txt)$/;
      const walk = (dir: string): string[] =>
        fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
          const p = path.join(dir, e.name);
          return e.isDirectory() ? walk(p) : exts.test(e.name) ? [p] : [];
        });
      for (const file of walk(outDir)) {
        const buf = fs.readFileSync(file);
        if (buf.length < 1024) continue;
        const br = zlib.brotliCompressSync(buf, {
          params: { [zlib.constants.BROTLI_PARAM_QUALITY]: buf.length > 1e6 ? 7 : 11, [zlib.constants.BROTLI_PARAM_SIZE_HINT]: buf.length },
        });
        // Already-compressed payloads (Draco/JPEG inside GLBs) gain little: only keep real wins.
        if (br.length > buf.length * 0.95) continue;
        fs.writeFileSync(file + '.br', br);
        // Binary payloads are only fetched by browsers that send br (every one with WebGL 2 over
        // HTTPS): no gzip copy for them, which keeps dist/ (and the image) smaller.
        if (/\.(js|mjs|css|html|json|svg|txt)$/.test(file)) fs.writeFileSync(file + '.gz', zlib.gzipSync(buf, { level: 9 }));
      }
    },
  };
}

export default defineConfig(({ command }) => {
  const versions = command === 'build' ? assetVersions(path.resolve(__dirname, 'public')) : {};
  return {
  define: { __ZB_ASSET_VER__: JSON.stringify(versions) },
  plugins: [
    react(),
    tailwindcss(),
    precompress(),
    {
      name: 'zouba-asset-versions',
      apply: 'build',
      generateBundle() {
        // read by the server (immutable caching for matching ?v=)
        this.emitFile({ type: 'asset', fileName: 'asset-versions.json', source: JSON.stringify(versions) });
      },
    } as Plugin,
  ],
  build: {
    chunkSizeWarningLimit: 900,
    rollupOptions: {
      output: {
        // Long-lived vendor chunks: download in parallel and stay cached across app redeploys.
        manualChunks(id) {
          if (!id.includes('node_modules')) return undefined;
          if (id.includes('3d-tiles-renderer')) return 'tiles';
          if (id.includes('/three/')) return 'three';
          if (id.includes('react') || id.includes('scheduler')) return 'react';
          return undefined;
        },
      },
    },
  },
  server: {
    port: 5173,
    proxy: {
      '/api': {
        target: 'http://localhost:8080',
        changeOrigin: true,
      },
    },
  },
};
});

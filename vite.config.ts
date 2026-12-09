import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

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
        if (br.length > buf.length * 0.9) continue;
        fs.writeFileSync(file + '.br', br);
        fs.writeFileSync(file + '.gz', zlib.gzipSync(buf, { level: 9 }));
      }
    },
  };
}

export default defineConfig({
  plugins: [react(), tailwindcss(), precompress()],
  build: {
    chunkSizeWarningLimit: 900,
    rollupOptions: {
      output: {
        // Long-lived vendor chunks: download in parallel and stay cached across app redeploys.
        manualChunks(id) {
          if (!id.includes('node_modules')) return undefined;
          if (id.includes('3d-tiles-renderer')) return 'tiles';
          // the WebGPU renderer and the TSL nodes are loaded only on the WebGPU path (webgpu/choose.ts)
          if (/\/three\/(build\/three\.(webgpu|tsl)|examples\/jsm\/tsl\/|src\/(nodes|renderers\/(webgpu|common)))/.test(id)) return 'three-webgpu';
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
});

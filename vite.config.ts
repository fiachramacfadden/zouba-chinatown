import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
// @ts-expect-error plain JS helper shared with the texture tools
import { bakeKey } from './tools/textures/bakekey.mjs';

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
      const exts = /\.(js|mjs|css|html|json|svg|hdr|glb|wasm|txt|bin)$/;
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

/**
 * three stores uniform values in a per-uniform cache array. Two of its own uniforms (isOrthographic and
 * receiveShadow) and a few post-processing ones are booleans, and a single boolean stored in one cache
 * turns V8's allocation site for every cache into generic elements: from then on each number written to
 * any cache is a separate heap allocation (about 40 MB a second of garbage at the Pagoda view). Scalar
 * setters store booleans as 0 or 1 instead, so the caches stay plain double arrays. Fails the build if
 * three's source no longer matches.
 */
function threeUniformCaches(): Plugin {
  return {
    name: 'zouba-three-uniform-caches',
    transform(code, id) {
      if (!/[\\/]three[\\/]build[\\/]three\.module\.js$/.test(id)) return null;
      let out = code;
      for (const f of ['setValueV1f', 'setValueV1i', 'setValueV1ui']) {
        const head = `function ${f}( gl, v ) {`;
        if (!out.includes(head)) throw new Error(`three uniform patch: ${f} not found`);
        out = out.replace(head, `${head}\n\n\tif ( typeof v === 'boolean' ) v = v ? 1 : 0;\n`);
      }
      return { code: out, map: null };
    },
  };
}

export default defineConfig(({ command }) => ({
  // Baked canvas atlases (src/game/ktx.ts) are used only by the build they were made from; never in dev.
  define: { __ZB_BAKE_KEY__: JSON.stringify(command === 'build' ? bakeKey() : 'dev') },
  plugins: [threeUniformCaches(), react(), tailwindcss(), precompress()],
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
}));

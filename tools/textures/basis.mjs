// Basis Universal encoder (WebAssembly, vendored in ./vendor) wrapped for Node.
//
//   const basis = await loadBasis();
//   const ktx2 = basis.encode(rgba, width, height, { mode: 'uastc', srgb: true, ... });   // Uint8Array
//   const { rgba, width, height, levels } = basis.decode(ktx2);                           // quality checks
import { createRequire } from 'node:module';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const require = createRequire(import.meta.url);

let ready = null;
export function loadBasis() {
  if (ready) return ready;
  ready = (async () => {
    const BASIS = require('./vendor/basis_encoder.cjs');
    const wasmBinary = fs.readFileSync(path.join(HERE, 'vendor/basis_encoder.wasm'));
    const m = await BASIS({ wasmBinary, print: () => {}, printErr: () => {} });
    m.initializeBasis();
    return { encode: (...a) => encode(m, ...a), decode: (b) => decode(m, b), module: m };
  })();
  return ready;
}

/**
 * @param rgba   Uint8Array, width * height * 4, top row first
 * @param opts   mode      'uastc' | 'etc1s'
 *               srgb      colour data (sRGB transfer function); false for normals, roughness, masks
 *               normal    tangent-space normal map (linear, mips renormalised)
 *               wrap      the texture tiles: mip filter wraps at the edges
 *               flipY     store bottom row first (what TextureLoader's flipY does at upload; a
 *                         compressed texture cannot be flipped on the GPU)
 *               uastcLevel 0..4 (2 default, 3 for text and normals), rdo lambda (0 = off)
 *               quality   ETC1S quality 1..255, effort ETC1S compression level 0..5
 */
function encode(m, rgba, width, height, opts) {
  const { mode = 'uastc', srgb = true, normal = false, wrap = false, flipY = false, uastcLevel = 2, rdo = 1, quality = 200, effort = 2, mips = true } = opts;
  const enc = new m.BasisEncoder();
  try {
    enc.setCreateKTX2File(true);
    enc.setKTX2UASTCSupercompression(true);
    enc.setKTX2SRGBTransferFunc(!!srgb && !normal);
    enc.setSliceSourceImage(0, rgba, width, height, false);
    enc.setDebug(false);
    enc.setComputeStats(false);
    enc.setPerceptual(!!srgb && !normal);
    enc.setMipSRGB(!!srgb && !normal);
    enc.setCheckForAlpha(true);
    enc.setYFlip(!!flipY);
    enc.setMipGen(!!mips);
    enc.setMipWrapping(!!wrap);
    enc.setMipSmallestDimension(1);
    if (normal) {
      enc.setNormalMap();
      enc.setMipRenormalize(true);
    }
    if (mode === 'uastc') {
      enc.setUASTC(true);
      enc.setPackUASTCFlags(uastcLevel);
      enc.setRDOUASTC(rdo > 0);
      if (rdo > 0) enc.setRDOUASTCQualityScalar(rdo);
    } else {
      enc.setUASTC(false);
      enc.setQualityLevel(quality);
      enc.setCompressionLevel(effort);
    }
    // worst case: UASTC is 8 bpp, plus mips and container
    const out = new Uint8Array(Math.max(1 << 16, Math.ceil(width * height * 1.4 * 1.5) + 4096));
    const n = enc.encode(out);
    if (!n) throw new Error('basis encode failed');
    return out.slice(0, n);
  } finally {
    enc.delete();
  }
}

/** Transcode level 0 back to RGBA8 (to measure what the GPU will show). */
function decode(m, buf) {
  const f = new m.KTX2File(buf);
  try {
    if (!f.isValid()) throw new Error('not a KTX2/Basis file');
    const width = f.getWidth(), height = f.getHeight(), levels = f.getLevels();
    if (!f.startTranscoding()) throw new Error('startTranscoding failed');
    const RGBA32 = 13;
    const rgba = new Uint8Array(width * height * 4);
    if (!f.transcodeImage(rgba, 0, 0, 0, RGBA32, 0, -1, -1)) throw new Error('transcode failed');
    return { rgba, width, height, levels, hasAlpha: !!f.getHasAlpha(), uastc: !!f.isUASTC(), srgb: f.getDFDTransferFunc() === 2 };
  } finally {
    f.close();
    f.delete();
  }
}

/** PSNR in dB over the channels in `mask` (e.g. [0,1,2] or [0,1,2,3]). */
export function psnr(a, b, channels = [0, 1, 2]) {
  let se = 0;
  const n = a.length / 4;
  for (let i = 0; i < n; i++) for (const c of channels) { const d = a[i * 4 + c] - b[i * 4 + c]; se += d * d; }
  const mse = se / (n * channels.length);
  return mse === 0 ? 99 : 10 * Math.log10(65025 / mse);
}

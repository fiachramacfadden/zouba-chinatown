import { toCanvas, type BakedImage } from '../core';

// Micro-detail tiles for the kiosk's soft stock (256 px, tileable): cloth, 14 mm across, a plain weave
// of twelve threads each way with slubs; fur, 30 mm across, a short plush pile. RG = tangent-space normal, B = roughness offset (0.5 = none), as detail.ts.
export function bake(): BakedImage[] {
  const S = 256, N = 12;
  const h = new Float32Array(S * S);
  const hs = (i: number, j: number) => { let t = (Math.imul(i, 374761393) + Math.imul(j, 668265263)) | 0; t = Math.imul(t ^ (t >>> 13), 1274126177); return ((t ^ (t >>> 16)) >>> 0) / 4294967296; };
  for (let y = 0; y < S; y++)
    for (let x = 0; x < S; x++) {
      const u = (x / S) * N, v = (y / S) * N, iu = Math.floor(u), iv = Math.floor(v);
      const over = (iu + iv) % 2 === 0; // warp over weft, turn about
      const a = Math.sin((u - iu) * Math.PI), b = Math.sin((v - iv) * Math.PI);
      const warp = b * (over ? 1 : 0.45) * (0.85 + 0.3 * hs(iu, 99)), weft = a * (over ? 0.45 : 1) * (0.85 + 0.3 * hs(77, iv));
      h[y * S + x] = Math.max(warp, weft) * 0.00009 + (hs(x, y) - 0.5) * 0.00002;
    }
  const px = new Uint8ClampedArray(S * S * 4), m = 0.014 / S;
  for (let y = 0; y < S; y++)
    for (let x = 0; x < S; x++) {
      const k = y * S + x;
      const l = y * S + ((x + S - 1) % S), r = y * S + ((x + 1) % S), up = ((y + S - 1) % S) * S + x, dn = ((y + 1) % S) * S + x;
      const nx = -(h[r] - h[l]) / (2 * m), ny = -(h[up] - h[dn]) / (2 * m), il = 1 / Math.hypot(nx, ny, 1);
      px[k * 4] = (nx * il * 0.5 + 0.5) * 255; px[k * 4 + 1] = (ny * il * 0.5 + 0.5) * 255; px[k * 4 + 2] = (0.5 + (0.00012 - h[k]) * 900) * 255; px[k * 4 + 3] = 255;
    }
  // short plush pile: thousands of fibres lying mostly one way, each a tapered ridge
  const f = new Float32Array(S * S);
  let sd = 9;
  const r = () => ((sd = (Math.imul(sd, 1664525) + 1013904223) >>> 0) / 4294967296);
  for (let i = 0; i < 2600; i++) {
    const x0 = r() * S, y0 = r() * S, a = Math.PI / 2 + (r() - 0.5) * 1.5, len = 8 + r() * 12, amp = 0.5 + r() * 0.5;
    for (let t = 0; t < len; t += 0.5) {
      const x = x0 + Math.cos(a) * t, y = y0 + Math.sin(a) * t, w = amp * Math.sin((t / len) * Math.PI);
      for (const [dx, dy, k] of [[0, 0, 1], [1, 0, 0.5], [0, 1, 0.5]] as const) { const q = (((Math.round(y) + dy) % S + S) % S) * S + (((Math.round(x) + dx) % S + S) % S); f[q] = Math.max(f[q], w * k); }
    }
  }
  const fx = new Uint8ClampedArray(S * S * 4), mf = 0.03 / S;
  for (let y = 0; y < S; y++)
    for (let x = 0; x < S; x++) {
      const k = y * S + x;
      const l = y * S + ((x + S - 1) % S), rr = y * S + ((x + 1) % S), up = ((y + S - 1) % S) * S + x, dn = ((y + 1) % S) * S + x;
      const nx = -((f[rr] - f[l]) * 0.00012) / (2 * mf), ny = -((f[up] - f[dn]) * 0.00012) / (2 * mf), il = 1 / Math.hypot(nx, ny, 1);
      fx[k * 4] = (nx * il * 0.5 + 0.5) * 255; fx[k * 4 + 1] = (ny * il * 0.5 + 0.5) * 255; fx[k * 4 + 2] = (0.5 + (0.5 - f[k]) * 0.3) * 255; fx[k * 4 + 3] = 255;
    }
  return [{ file: 'detail_cloth.webp', canvas: toCanvas(px, S), quality: 0.95 }, { file: 'detail_fur.webp', canvas: toCanvas(fx, S), quality: 0.95 }];
}

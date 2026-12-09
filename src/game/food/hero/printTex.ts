import * as THREE from 'three';
import { rng } from './noise';

// The under-glaze transfer print of old kopitiam crockery: sprays of peony and leaf in one ink,
// drawn the way the copper-plate transfers were: outlines, with tone built from fine hatching.
// One 1024 x 512 single-ink texture (red = ink density), wrapped round the cup and bent round
// the saucer's rim. Drawn in code; no brand, no lettering.

let _tex: THREE.CanvasTexture | null = null;

function leaf(c: CanvasRenderingContext2D, x: number, y: number, len: number, ang: number, r: () => number) {
  c.save();
  c.translate(x, y);
  c.rotate(ang);
  const w = len * (0.26 + r() * 0.08);
  // serrated outline
  c.beginPath();
  const N = 22;
  for (let s = 0; s < 2; s++)
    for (let i = 0; i <= N; i++) {
      const t = s === 0 ? i / N : 1 - i / N;
      const prof = Math.sin(Math.PI * Math.pow(t, 0.75)) * w * (1 + 0.1 * ((i % 2) * 2 - 1) * (t > 0.1 && t < 0.92 ? 1 : 0));
      const px = t * len, py = (s === 0 ? -1 : 1) * prof;
      if (s === 0 && i === 0) c.moveTo(px, py); else c.lineTo(px, py);
    }
  c.closePath();
  c.globalAlpha = 0.5;
  c.fill();
  c.globalAlpha = 1;
  c.lineWidth = 2.6;
  c.stroke();
  // midrib and veins, then hatching on one half
  c.lineWidth = 2.0;
  c.beginPath(); c.moveTo(0, 0); c.lineTo(len * 0.96, 0); c.stroke();
  c.lineWidth = 1.3;
  for (let i = 1; i < 8; i++) {
    const t = i / 8.5, px = t * len, h = Math.sin(Math.PI * Math.pow(t, 0.75)) * w * 0.85;
    c.beginPath(); c.moveTo(px, 0); c.quadraticCurveTo(px + len * 0.05, -h * 0.5, px + len * 0.1, -h); c.stroke();
    c.beginPath(); c.moveTo(px, 0); c.quadraticCurveTo(px + len * 0.05, h * 0.5, px + len * 0.1, h); c.stroke();
  }
  c.lineWidth = 1.1;
  c.globalAlpha = 0.9;
  for (let i = 0; i < 26; i++) {
    const t = 0.06 + (i / 26) * 0.86, px = t * len, h = Math.sin(Math.PI * Math.pow(t, 0.75)) * w * 0.9;
    c.beginPath(); c.moveTo(px, 1); c.lineTo(px + len * 0.03, h); c.stroke();
  }
  c.restore();
}

function peony(c: CanvasRenderingContext2D, x: number, y: number, R: number, r: () => number) {
  // rings of petals from the outside in; each petal is a scalloped fan, shaded by hatching from its root
  for (let ring = 0; ring < 4; ring++) {
    const rr = R * (1 - ring * 0.22), n = 9 - ring * 2, off = r() * 6.28;
    for (let i = 0; i < n; i++) {
      const a = off + (i / n) * Math.PI * 2 + (r() - 0.5) * 0.25;
      const pw = ((Math.PI * 2) / n) * (0.62 + r() * 0.2), inner = rr * (0.18 + 0.1 * ring);
      c.save();
      c.translate(x, y);
      c.rotate(a);
      c.beginPath();
      c.moveTo(inner, 0);
      const M = 14;
      for (let k = 0; k <= M; k++) {
        const t = k / M, ang = (t - 0.5) * pw;
        const rad = rr * (0.86 + 0.14 * Math.abs(Math.sin(t * Math.PI * 3))) * (0.9 + 0.1 * Math.sin(t * Math.PI));
        c.lineTo(Math.cos(ang) * rad, Math.sin(ang) * rad);
      }
      c.closePath();
      c.globalCompositeOperation = 'destination-out';
      c.globalAlpha = 1;
      c.fill(); // a petal covers what is behind it
      c.globalCompositeOperation = 'source-over';
      c.globalAlpha = 0.16 + 0.08 * ring;
      c.fill();
      c.globalAlpha = 1;
      c.lineWidth = 2.4;
      c.stroke();
      c.lineWidth = 1.1;
      c.globalAlpha = 0.85;
      for (let k = 0; k < 11; k++) {
        const ang = ((k + 0.5) / 11 - 0.5) * pw * 0.9, l = rr * (0.4 + 0.25 * r());
        c.beginPath(); c.moveTo(Math.cos(ang) * inner, Math.sin(ang) * inner); c.lineTo(Math.cos(ang) * (inner + l), Math.sin(ang) * (inner + l)); c.stroke();
      }
      c.restore();
    }
  }
  // the heart: stamens as dots
  c.globalAlpha = 0.9;
  for (let i = 0; i < 26; i++) {
    const a = r() * 6.28, d = R * 0.13 * Math.sqrt(r());
    c.beginPath(); c.arc(x + Math.cos(a) * d, y + Math.sin(a) * d, 1.2 + r(), 0, 6.28); c.fill();
  }
  c.globalAlpha = 1;
}

function spray(c: CanvasRenderingContext2D, x: number, y: number, s: number, seed: number, flip: number) {
  const r = rng(seed);
  c.save();
  c.translate(x, y);
  c.scale(flip * s, s);
  // leaves first, then stems, then the flowers over them
  const leaves: [number, number, number, number][] = [[-70, 40, 95, 2.5], [-40, -70, 90, -2.0], [70, 62, 100, 0.6], [95, -40, 85, -0.5], [10, 100, 80, 1.5], [-105, -20, 70, 3.2], [120, 20, 70, 0.1], [20, -112, 70, -1.5], [-90, 90, 60, 2.2], [130, -80, 55, -0.8]];
  for (const l of leaves) leaf(c, l[0] * 0.55, l[1] * 0.55, l[2], l[3] + (r() - 0.5) * 0.3, r);
  c.lineWidth = 3;
  for (const [x1, y1] of [[150, 110], [-150, 80], [60, -150]] as const) {
    c.beginPath(); c.moveTo(0, 0); c.quadraticCurveTo(x1 * 0.4 + 30, y1 * 0.4 - 30, x1, y1); c.stroke();
    // a bud at the end
    c.beginPath(); c.ellipse(x1, y1, 13, 9, Math.atan2(y1, x1), 0, 6.28); c.globalAlpha = 0.3; c.fill(); c.globalAlpha = 1; c.stroke();
    leaf(c, x1 * 0.6, y1 * 0.6, 55, Math.atan2(y1, x1) + 0.9, r);
  }
  peony(c, 0, 0, 78, r);
  peony(c, 118, -18, 44, r);
  c.restore();
}

/** Ink density of the print (red channel; also in alpha). Tiles horizontally. */
export function floralPrintTexture(): THREE.CanvasTexture {
  if (_tex) return _tex;
  const W = 1024, H = 512;
  const cv = document.createElement('canvas');
  cv.width = W; cv.height = H;
  const c = cv.getContext('2d')!;
  c.clearRect(0, 0, W, H);
  c.fillStyle = '#ff0000';
  c.strokeStyle = '#ff0000';
  c.lineJoin = 'round';
  // two sprays (front and back of the cup), mirrored, drawn again one period away so the seam is clean
  for (const dx of [-W, 0, W]) {
    spray(c, 250 + dx, 262, 1.36, 11, 1);
    spray(c, 770 + dx, 250, 1.3, 23, -1);
  }
  const t = new THREE.CanvasTexture(cv);
  t.wrapS = THREE.RepeatWrapping;
  t.wrapT = THREE.ClampToEdgeWrapping;
  t.colorSpace = THREE.NoColorSpace;
  t.anisotropy = 8;
  t.generateMipmaps = true;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  return (_tex = t);
}

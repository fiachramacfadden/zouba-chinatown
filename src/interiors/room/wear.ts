// The wear map of one room: where this room, and no other, is dirty, polished, scuffed or patched.
// One texture on the second uv set of the floor and walls, painted in metres:
//   dirt   (R) white = clean; grey = grime (traffic lanes, the foot of a wall, hand marks)
//   rough  (G) mid = as the surface is; lighter = duller (scuffed), darker = more polished or wet-mopped
//   tone   (B) mid = as painted; lighter or darker = a patch of newer or older paint, sun-faded boards
// The repeating surface under it supplies the material; this supplies the history.
import * as THREE from 'three';
import { releaseDataAfterUpload } from '../../game/gpuMemory';
import type { Reg } from './bake';
import { fbm } from './noise';

export type WearCh = 'dirt' | 'rough' | 'tone';
type C2 = CanvasRenderingContext2D;

export class WearMap {
  private cv: Record<WearCh, C2>;
  private regs = new Map<string, { r: Reg; w: number; h: number }>();
  private k: number;
  /** regions are given for a 1024 map; a smaller `size` (far levels of detail) scales them */
  constructor(readonly size = 1024) {
    this.k = size / 1024;
    const mk = (fill: string) => {
      const c = document.createElement('canvas');
      c.width = c.height = size;
      const x = c.getContext('2d', { willReadFrequently: true })!;
      x.fillStyle = fill;
      x.fillRect(0, 0, size, size);
      return x;
    };
    this.cv = { dirt: mk('#ffffff'), rough: mk('#808080'), tone: mk('#808080') };
  }
  /** Reserve a rectangle of the map for a surface `w` by `h` metres. */
  region(name: string, r: Reg, w: number, h: number) {
    const k = this.k;
    this.regs.set(name, { r: { x: Math.round(r.x * k), y: Math.round(r.y * k), w: Math.round(r.w * k), h: Math.round(r.h * k) }, w, h });
    return this;
  }
  /** uv of the point (a, b) metres on the surface (a across, b down the region). */
  uv(name: string, a: number, b: number): [number, number] {
    const g = this.regs.get(name)!;
    const fa = Math.min(1, Math.max(0, a / g.w)), fb = Math.min(1, Math.max(0, b / g.h));
    return [(g.r.x + 0.5 + fa * (g.r.w - 1)) / this.size, 1 - (g.r.y + 0.5 + fb * (g.r.h - 1)) / this.size];
  }
  /** Draw on one channel of a surface, in metres. */
  paint(name: string, ch: WearCh, f: (c: C2, w: number, h: number) => void) {
    const g = this.regs.get(name)!;
    const c = this.cv[ch];
    c.save();
    c.beginPath();
    c.rect(g.r.x, g.r.y, g.r.w, g.r.h);
    c.clip();
    c.translate(g.r.x, g.r.y);
    c.scale(g.r.w / g.w, g.r.h / g.h);
    f(c, g.w, g.h);
    c.restore();
    return this;
  }
  finish(): THREE.DataTexture {
    const S = this.size;
    const d = this.cv.dirt.getImageData(0, 0, S, S).data, r = this.cv.rough.getImageData(0, 0, S, S).data, t = this.cv.tone.getImageData(0, 0, S, S).data;
    const out = new Uint8Array(S * S * 4);
    for (let y = 0; y < S; y++) {
      const ty = S - 1 - y;
      for (let x = 0; x < S; x++) {
        const i = (y * S + x) * 4, o = (ty * S + x) * 4;
        // break the brush marks up: grime is never an even film
        const n = fbm(x / S, y / S, 48, 3, 5, 0.55, false), n2 = fbm(x / S, y / S, 160, 2, 9, 0.5, false);
        // and nothing in a used room is quite clean: a thin uneven film everywhere
        const film = fbm(x / S, y / S, 14, 3, 21, 0.5, false);
        const dirt = 255 - (255 - d[i]) * (0.6 + 1.0 * n) - 34 * Math.max(0, film - 0.42);
        out[o] = Math.max(0, Math.min(255, dirt - 12 * (n2 - 0.5)));
        out[o + 1] = Math.max(0, Math.min(255, 128 + (r[i] - 128) * (0.6 + 0.8 * n2) + (n - 0.5) * 22));
        out[o + 2] = Math.max(0, Math.min(255, t[i] + (n - 0.5) * 14));
        out[o + 3] = 255;
      }
    }
    for (const k of Object.values(this.cv)) k.canvas.width = k.canvas.height = 1;
    const tex = new THREE.DataTexture(out, S, S, THREE.RGBAFormat, THREE.UnsignedByteType);
    tex.name = 'roomWear';
    tex.channel = 1;
    tex.generateMipmaps = true;
    tex.minFilter = THREE.LinearMipmapLinearFilter;
    tex.magFilter = THREE.LinearFilter;
    tex.anisotropy = 4;
    tex.needsUpdate = true;
    releaseDataAfterUpload(tex);
    return tex;
  }
}

const g8 = (v: number) => {
  const k = Math.round(Math.max(0, Math.min(1, v)) * 255);
  return `${k},${k},${k}`;
};
/** A soft-edged ellipse of grey `v` (0..1) at strength `a`. */
export function soft(c: C2, x: number, y: number, rx: number, ry: number, v: number, a: number) {
  c.save();
  c.translate(x, y);
  c.scale(rx, ry);
  const g = c.createRadialGradient(0, 0, 0, 0, 0, 1);
  g.addColorStop(0, `rgba(${g8(v)},${a})`);
  g.addColorStop(0.55, `rgba(${g8(v)},${a * 0.55})`);
  g.addColorStop(1, `rgba(${g8(v)},0)`);
  c.fillStyle = g;
  c.fillRect(-1, -1, 2, 2);
  c.restore();
}
/** A soft lane along a polyline (a traffic path), `width` metres wide. */
export function lane(c: C2, pts: [number, number][], width: number, v: number, a: number) {
  c.save();
  c.lineCap = 'round';
  c.lineJoin = 'round';
  for (let k = 0; k < 6; k++) {
    c.strokeStyle = `rgba(${g8(v)},${a / 4})`;
    c.lineWidth = width * (1 - k / 7);
    c.beginPath();
    pts.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y)));
    c.stroke();
  }
  c.restore();
}
/** A band with soft edges between two heights or depths (a scuff line, the foot of a wall). */
export function band(c: C2, x0: number, y0: number, x1: number, y1: number, v: number, a: number, vertical = true) {
  const g = vertical ? c.createLinearGradient(0, y0, 0, y1) : c.createLinearGradient(x0, 0, x1, 0);
  g.addColorStop(0, `rgba(${g8(v)},0)`);
  g.addColorStop(0.35, `rgba(${g8(v)},${a})`);
  g.addColorStop(0.65, `rgba(${g8(v)},${a})`);
  g.addColorStop(1, `rgba(${g8(v)},0)`);
  c.fillStyle = g;
  c.fillRect(x0, y0, x1 - x0, y1 - y0);
}
/** A gradient that is full at one edge and gone at the other (grime rising from a skirting, falling from a vent). */
export function fade(c: C2, x0: number, y0: number, x1: number, y1: number, v: number, a: number, from: 'top' | 'bottom' | 'left' | 'right') {
  const g = from === 'top' ? c.createLinearGradient(0, y0, 0, y1) : from === 'bottom' ? c.createLinearGradient(0, y1, 0, y0) : from === 'left' ? c.createLinearGradient(x0, 0, x1, 0) : c.createLinearGradient(x1, 0, x0, 0);
  g.addColorStop(0, `rgba(${g8(v)},${a})`);
  g.addColorStop(1, `rgba(${g8(v)},0)`);
  c.fillStyle = g;
  c.fillRect(x0, y0, x1 - x0, y1 - y0);
}
/** A flat rectangle (a patch of newer paint). */
export function patch(c: C2, x: number, y: number, w: number, h: number, v: number, a: number) {
  c.fillStyle = `rgba(${g8(v)},${a})`;
  c.fillRect(x, y, w, h);
}

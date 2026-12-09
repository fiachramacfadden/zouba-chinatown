// Baked surfaces for a room, painted in code when the room is built (no files, nothing downloaded):
//   bakeTile()   one repeating surface (plaster, wall tiles, floor planks ...) from a per-texel function
//   AtlasBake    one square atlas of unique regions (furniture, objects, print), drawn with the canvas
//                2D calls and finished per texel
// Both give two textures: `map` (sRGB albedo, roughness in alpha) and `normal` (tangent-space normal
// from the painted height, metalness in alpha). A material that uses them (mat.ts) needs 2 samplers.
import * as THREE from 'three';
import { releaseAfterUpload, releaseDataAfterUpload } from '../../game/gpuMemory';

export interface Px {
  /** albedo, 0..1, as seen (sRGB-encoded) */
  r: number;
  g: number;
  b: number;
  /** height in metres (tiles) or in units of about a texel (atlas) */
  h: number;
  rough: number;
  metal: number;
}
export interface Surf {
  map: THREE.DataTexture;
  normal: THREE.DataTexture;
  size: number;
  /** metres per repeat (tiles only) */
  metres: number;
}

function dataTex(data: Uint8Array, size: number, srgb: boolean, repeat: boolean, name: string): THREE.DataTexture {
  const t = new THREE.DataTexture(data, size, size, THREE.RGBAFormat, THREE.UnsignedByteType);
  t.name = name;
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = repeat ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
  t.generateMipmaps = true;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.magFilter = THREE.LinearFilter;
  t.anisotropy = 8;
  t.needsUpdate = true;
  releaseDataAfterUpload(t);
  return t;
}
const b8 = (x: number) => (x <= 0 ? 0 : x >= 1 ? 255 : Math.round(x * 255));

function normalsFrom(h: Float32Array, metal: Float32Array, size: number, scale: number, wrap: boolean): Uint8Array {
  const out = new Uint8Array(size * size * 4);
  const at = (x: number, y: number) => {
    if (wrap) {
      x = (x + size) % size;
      y = (y + size) % size;
    } else {
      x = x < 0 ? 0 : x >= size ? size - 1 : x;
      y = y < 0 ? 0 : y >= size ? size - 1 : y;
    }
    return h[y * size + x];
  };
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const dx = (at(x + 1, y) - at(x - 1, y)) * 0.5 * scale, dy = (at(x, y + 1) - at(x, y - 1)) * 0.5 * scale;
      const l = 1 / Math.hypot(dx, dy, 1);
      const i = (y * size + x) * 4;
      out[i] = b8(0.5 - dx * l * 0.5);
      out[i + 1] = b8(0.5 - dy * l * 0.5);
      out[i + 2] = b8(0.5 + l * 0.5);
      out[i + 3] = b8(metal[y * size + x]);
    }
  return out;
}

/**
 * One repeating surface. `fn(u, v, px)` is called for every texel with u, v in 0..1 (it must wrap) and
 * fills px; `metres` is the size of one repeat, so heights in metres give true slopes.
 */
export function bakeTile(name: string, size: number, metres: number, fn: (u: number, v: number, px: Px) => void): Surf {
  const col = new Uint8Array(size * size * 4), h = new Float32Array(size * size), metal = new Float32Array(size * size);
  const px: Px = { r: 1, g: 1, b: 1, h: 0, rough: 0.5, metal: 0 };
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      px.r = px.g = px.b = 1;
      px.h = 0;
      px.rough = 0.5;
      px.metal = 0;
      fn((x + 0.5) / size, (y + 0.5) / size, px);
      const i = (y * size + x) * 4;
      col[i] = b8(px.r);
      col[i + 1] = b8(px.g);
      col[i + 2] = b8(px.b);
      col[i + 3] = b8(px.rough);
      h[y * size + x] = px.h;
      metal[y * size + x] = px.metal;
    }
  return { map: dataTex(col, size, true, true, name + '_a'), normal: dataTex(normalsFrom(h, metal, size, size / metres, true), size, false, true, name + '_n'), size, metres };
}

export interface Reg {
  x: number;
  y: number;
  w: number;
  h: number;
}
type Draw = (c: CanvasRenderingContext2D, w: number, h: number) => void;

/**
 * A square atlas of unique regions. Colour, height, roughness and metalness are four canvases drawn
 * with ordinary 2D calls inside a region (origin at its top-left, clipped); height is grey with 128
 * level (white is proud), roughness and metalness are grey 0..255. `texel()` then touches every texel
 * of a region with numbers (noise, grain). finish() packs the two textures.
 */
export class AtlasBake {
  private cv: Record<'col' | 'hgt' | 'rgh' | 'mtl', CanvasRenderingContext2D>;
  private passes: { r: Reg; f: (x: number, y: number, px: Px, u: number, v: number) => void }[] = [];
  /** texels per unit of the region coordinates: regions are laid out for a 1024 atlas whatever its size */
  private k: number;
  constructor(readonly size: number, readonly name: string, readonly base = 1024) {
    this.k = size / base;
    const mk = (fill: string) => {
      const c = document.createElement('canvas');
      c.width = c.height = size;
      const x = c.getContext('2d', { willReadFrequently: true })!;
      x.fillStyle = fill;
      x.fillRect(0, 0, size, size);
      return x;
    };
    this.cv = { col: mk('#808080'), hgt: mk('#808080'), rgh: mk('#999999'), mtl: mk('#000000') };
  }
  private on(ch: 'col' | 'hgt' | 'rgh' | 'mtl', r: Reg, f: Draw) {
    const c = this.cv[ch];
    const k = this.k;
    c.save();
    c.beginPath();
    c.rect(Math.round(r.x * k), Math.round(r.y * k), Math.round(r.w * k), Math.round(r.h * k));
    c.clip();
    c.translate(Math.round(r.x * k), Math.round(r.y * k));
    c.scale(k, k);
    f(c, r.w, r.h);
    c.restore();
    return this;
  }
  col(r: Reg, f: Draw) { return this.on('col', r, f); }
  hgt(r: Reg, f: Draw) { return this.on('hgt', r, f); }
  rgh(r: Reg, f: Draw) { return this.on('rgh', r, f); }
  mtl(r: Reg, f: Draw) { return this.on('mtl', r, f); }
  /** A flat swatch: colour, roughness, metalness. */
  fill(r: Reg, colour: string, rough: number, metal = 0) {
    const g = (v: number) => `rgb(${b8(v)},${b8(v)},${b8(v)})`;
    this.col(r, (c, w, h) => { c.fillStyle = colour; c.fillRect(0, 0, w, h); });
    this.rgh(r, (c, w, h) => { c.fillStyle = g(rough); c.fillRect(0, 0, w, h); });
    this.mtl(r, (c, w, h) => { c.fillStyle = g(metal); c.fillRect(0, 0, w, h); });
    this.hgt(r, (c, w, h) => { c.fillStyle = '#808080'; c.fillRect(0, 0, w, h); });
    return this;
  }
  /** After the drawing: f(x, y, px, u, v) for every texel of the region (x, y in region pixels, u, v 0..1). */
  texel(r: Reg, f: (x: number, y: number, px: Px, u: number, v: number) => void) {
    this.passes.push({ r, f });
    return this;
  }
  finish(normalScale = 2): Surf {
    const S = this.size;
    const get = (k: 'col' | 'hgt' | 'rgh' | 'mtl') => this.cv[k].getImageData(0, 0, S, S).data;
    const C = get('col'), Hc = get('hgt'), Rc = get('rgh'), Mc = get('mtl');
    const h = new Float32Array(S * S), metal = new Float32Array(S * S), col = new Uint8Array(S * S * 4);
    const rgh = new Float32Array(S * S), rgb = new Float32Array(S * S * 3);
    for (let i = 0; i < S * S; i++) {
      h[i] = (Hc[i * 4] - 128) / 127;
      rgh[i] = Rc[i * 4] / 255;
      metal[i] = Mc[i * 4] / 255;
      rgb[i * 3] = C[i * 4] / 255;
      rgb[i * 3 + 1] = C[i * 4 + 1] / 255;
      rgb[i * 3 + 2] = C[i * 4 + 2] / 255;
    }
    const px: Px = { r: 0, g: 0, b: 0, h: 0, rough: 0, metal: 0 };
    const k = this.k;
    for (const { r: r0, f } of this.passes) {
      const r = { x: Math.round(r0.x * k), y: Math.round(r0.y * k), w: Math.round(r0.w * k), h: Math.round(r0.h * k) };
      for (let y = 0; y < r.h; y++)
        for (let x = 0; x < r.w; x++) {
          const i = (r.y + y) * S + r.x + x;
          px.r = rgb[i * 3];
          px.g = rgb[i * 3 + 1];
          px.b = rgb[i * 3 + 2];
          px.h = h[i];
          px.rough = rgh[i];
          px.metal = metal[i];
          f(Math.floor(x / k), Math.floor(y / k), px, (x + 0.5) / r.w, (y + 0.5) / r.h);
          rgb[i * 3] = px.r;
          rgb[i * 3 + 1] = px.g;
          rgb[i * 3 + 2] = px.b;
          h[i] = px.h;
          rgh[i] = px.rough;
          metal[i] = px.metal;
        }
    }
    // canvas rows run down, texture rows up: flip while packing
    const hf = new Float32Array(S * S), mf = new Float32Array(S * S);
    for (let y = 0; y < S; y++) {
      const ty = S - 1 - y;
      for (let x = 0; x < S; x++) {
        const i = y * S + x, o = ty * S + x;
        col[o * 4] = b8(rgb[i * 3]);
        col[o * 4 + 1] = b8(rgb[i * 3 + 1]);
        col[o * 4 + 2] = b8(rgb[i * 3 + 2]);
        col[o * 4 + 3] = b8(rgh[i]);
        hf[o] = h[i];
        mf[o] = metal[i];
      }
    }
    for (const k of Object.values(this.cv)) k.canvas.width = k.canvas.height = 1; // let the canvases go
    return { map: dataTex(col, S, true, false, this.name + '_a'), normal: dataTex(normalsFrom(hf, mf, S, normalScale * Math.min(1, k * 1.5), false), S, false, false, this.name + '_n'), size: S, metres: 0 };
  }
}

/** An albedo-only atlas for print (boards, posters, labels): a canvas, uploaded once. alpha = cut-out. */
export class PrintAtlas {
  readonly canvas: HTMLCanvasElement;
  readonly ctx: CanvasRenderingContext2D;
  private k: number;
  constructor(readonly size: number, readonly name: string, clear = false, readonly base = size) {
    this.k = size / base;
    this.canvas = document.createElement('canvas');
    this.canvas.width = this.canvas.height = size;
    this.ctx = this.canvas.getContext('2d')!;
    if (!clear) {
      this.ctx.fillStyle = '#808080';
      this.ctx.fillRect(0, 0, size, size);
    }
  }
  paint(r: Reg, f: Draw) {
    const c = this.ctx, k = this.k;
    c.save();
    c.beginPath();
    c.rect(Math.round(r.x * k), Math.round(r.y * k), Math.round(r.w * k), Math.round(r.h * k));
    c.clip();
    c.translate(Math.round(r.x * k), Math.round(r.y * k));
    c.scale(k, k);
    f(c, r.w, r.h);
    c.restore();
    return this;
  }
  finish(): THREE.CanvasTexture {
    const t = new THREE.CanvasTexture(this.canvas);
    t.name = this.name;
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 8;
    t.generateMipmaps = true;
    t.minFilter = THREE.LinearMipmapLinearFilter;
    releaseAfterUpload(t);
    return t;
  }
}

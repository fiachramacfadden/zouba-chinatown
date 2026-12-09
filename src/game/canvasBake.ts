import * as THREE from 'three';

/**
 * Content-keyed canvas bakes (docs/perf/MEMORY_RECONCILIATION.md, "canvas bakes").
 *
 * The town paints hundreds of textures on 2D canvases at start-up (facades, liveries, signs, menu
 * boards, room atlases). Once uploaded they sit on the GPU uncompressed: 32 bits a pixel plus mips,
 * most of the GPU's texture memory. `npm run textures:bake` already ships a few named atlases as KTX2
 * (ktx.ts atlasCanvas); this does the same for every other painted-once canvas, without naming them:
 *
 * - From the first module on, every 2D context keeps a running hash of what is drawn on its canvas:
 *   each call and argument, each style set, the size, the hash of any canvas drawn into it and the
 *   URL of any image. Two canvases with the same hash were painted the same way.
 * - When a canvas texture is released after upload (gpuMemory.releaseSource), its hash is kept with
 *   the released source. If the bake has a KTX2 file for that hash, the engine's sweep turns the
 *   texture into a compressed texture of that file in place (same object, same sampling): the
 *   uncompressed copy leaves the GPU, a quarter of the size (an eighth to a sixteenth on low) takes
 *   its place.
 * - With ?bake=1 (tools/textures/bake.mjs) such canvases are kept and listed for the bake instead.
 *
 * A canvas whose drawing the hash cannot follow (an ImageBitmap or video drawn into it, a canvas from
 * elsewhere) gets no key and stays as it is. A different engine laying text out a little differently
 * gets a different hash: it then keeps its own canvas, never someone else's picture.
 */

interface State {
  a: number;
  b: number;
  ops: number;
  bad: boolean;
}

const states = new WeakMap<object, State>();
const gradients = new WeakMap<object, State>();
const BAKING = typeof location !== 'undefined' && /[?&]bake=1\b/.test(location.search);
const OFF = typeof location !== 'undefined' && /[?&]canvasbake=0\b/.test(location.search);

function fresh(w: number, h: number): State {
  const s = { a: 0x811c9dc5, b: 0x9747b28c, ops: 0, bad: false };
  mixNum(s, w);
  mixNum(s, h);
  return s;
}
function mixInt(s: State, v: number) {
  s.a = Math.imul(s.a ^ (v & 0xffff), 0x01000193) >>> 0;
  s.a = Math.imul(s.a ^ (v >>> 16), 0x01000193) >>> 0;
  s.b = Math.imul((s.b ^ v) >>> 0, 0x5bd1e995) >>> 0;
  s.b = (s.b ^ (s.b >>> 13)) >>> 0;
}
function mixNum(s: State, v: number) {
  // rounded to 1/1000: an engine's last-bit difference in Math.sin and friends changes nothing
  if (!Number.isFinite(v)) return mixInt(s, 0x7ff00000 + (v > 0 ? 1 : v < 0 ? 2 : 3));
  const r = Math.round(v * 1000);
  mixInt(s, r | 0);
  mixInt(s, Math.floor(r / 4294967296) | 0);
}
function mixStr(s: State, v: string) {
  mixInt(s, v.length);
  for (let i = 0; i < v.length; i++) mixInt(s, v.charCodeAt(i));
}
function stateOf(canvas: object): State | undefined {
  return states.get(canvas);
}
function mixArg(s: State, v: unknown) {
  if (typeof v === 'number') return mixNum(s, v);
  if (typeof v === 'string') return mixStr(s, v);
  if (typeof v === 'boolean') return mixInt(s, v ? 11 : 10);
  if (v === undefined || v === null) return mixInt(s, 12);
  if (typeof HTMLCanvasElement !== 'undefined' && v instanceof HTMLCanvasElement) {
    const o = states.get(v);
    if (!o || o.bad) return void (s.bad = true);
    mixInt(s, 13);
    mixInt(s, o.a);
    mixInt(s, o.b);
    return;
  }
  if (typeof HTMLImageElement !== 'undefined' && v instanceof HTMLImageElement) {
    mixInt(s, 14);
    mixStr(s, v.currentSrc || v.src);
    mixNum(s, v.naturalWidth);
    mixNum(s, v.naturalHeight);
    return;
  }
  const g = gradients.get(v as object);
  if (g) {
    if (g.bad) s.bad = true;
    mixInt(s, 15);
    mixInt(s, g.a);
    mixInt(s, g.b);
    return;
  }
  if (typeof ImageData !== 'undefined' && v instanceof ImageData) {
    mixInt(s, 16);
    mixNum(s, v.width);
    mixNum(s, v.height);
    const u = new Uint32Array(v.data.buffer, v.data.byteOffset, v.data.byteLength >> 2);
    for (let i = 0; i < u.length; i++) mixInt(s, u[i]);
    return;
  }
  if (typeof DOMMatrix !== 'undefined' && v instanceof DOMMatrix) {
    for (const k of [v.a, v.b, v.c, v.d, v.e, v.f]) mixNum(s, k);
    return;
  }
  if (Array.isArray(v)) {
    mixInt(s, 17);
    for (const x of v) mixArg(s, x);
    return;
  }
  // a Path2D, an ImageBitmap, a video, an OffscreenCanvas...: not followed
  s.bad = true;
}

/** Calls that read and never change the pixels or the drawing state. */
const READERS = new Set(['getImageData', 'measureText', 'isPointInPath', 'isPointInStroke', 'getTransform', 'getLineDash', 'getContextAttributes', 'createImageData', 'isContextLost', 'constructor']);

let installed = false;
/** Start following every 2D canvas. Call once, before anything paints (main.tsx). */
export function installCanvasRecorder() {
  if (installed || OFF || typeof CanvasRenderingContext2D === 'undefined') return;
  installed = true;
  const P = CanvasRenderingContext2D.prototype as unknown as Record<string, unknown>;
  const own = (ctx: CanvasRenderingContext2D) => {
    const c = ctx.canvas as object;
    let s = states.get(c);
    if (!s) {
      const cv = ctx.canvas as HTMLCanvasElement;
      states.set(c, (s = fresh(cv.width, cv.height)));
    }
    return s;
  };
  for (const name of Object.getOwnPropertyNames(P)) {
    if (READERS.has(name)) continue;
    const d = Object.getOwnPropertyDescriptor(P, name)!;
    if (typeof d.value === 'function') {
      const f = d.value as (...a: unknown[]) => unknown;
      const id = name;
      if (name === 'createLinearGradient' || name === 'createRadialGradient' || name === 'createConicGradient' || name === 'createPattern') {
        P[name] = function (this: CanvasRenderingContext2D, ...args: unknown[]) {
          const g = f.apply(this, args) as object | null;
          if (g) {
            const gs = fresh(0, 0);
            mixStr(gs, id);
            for (const x of args) mixArg(gs, x);
            gradients.set(g, gs);
          }
          return g;
        };
        continue;
      }
      P[name] = function (this: CanvasRenderingContext2D, ...args: unknown[]) {
        const s = own(this);
        if (!s.bad) {
          s.ops++;
          mixStr(s, id);
          mixInt(s, args.length);
          for (const x of args) mixArg(s, x);
        }
        return f.apply(this, args);
      };
    } else if (d.set) {
      const set = d.set;
      const id = name;
      Object.defineProperty(P, name, {
        ...d,
        set(this: CanvasRenderingContext2D, v: unknown) {
          const s = own(this);
          if (!s.bad) {
            mixStr(s, id);
            mixArg(s, v);
          }
          set.call(this, v);
        },
      });
    }
  }
  // the gradient's stops are part of what it paints
  if (typeof CanvasGradient !== 'undefined') {
    const G = CanvasGradient.prototype as unknown as { addColorStop: (o: number, c: string) => void };
    const add = G.addColorStop;
    G.addColorStop = function (this: object, o: number, c: string) {
      const gs = gradients.get(this);
      if (gs) {
        mixNum(gs, o);
        mixStr(gs, String(c));
      }
      return add.call(this, o, c);
    };
  }
  // setting a canvas's size clears it: its drawing starts again
  const C = HTMLCanvasElement.prototype;
  for (const dim of ['width', 'height'] as const) {
    const d = Object.getOwnPropertyDescriptor(C, dim)!;
    Object.defineProperty(C, dim, {
      ...d,
      set(this: HTMLCanvasElement, v: number) {
        d.set!.call(this, v);
        if (states.has(this)) states.set(this, fresh(this.width, this.height));
      },
    });
  }
}

/** The bake key of what is on `canvas` now, or null if its drawing could not be followed. */
export function canvasKey(canvas: unknown, t?: THREE.Texture): string | null {
  if (!installed || typeof HTMLCanvasElement === 'undefined' || !(canvas instanceof HTMLCanvasElement)) return null;
  const s = stateOf(canvas);
  if (!s || s.bad || !s.ops || canvas.width < 64 || canvas.height < 64) return null;
  const hex = (n: number) => n.toString(16).padStart(8, '0');
  // the texture's orientation and colour space decide how the file is encoded
  const flip = t ? (t.flipY ? 'f' : 'n') : 'f';
  const cs = t && t.colorSpace === THREE.SRGBColorSpace ? 'c' : 'd';
  return `h${hex(s.a)}${hex(s.b)}-${canvas.width}x${canvas.height}-${flip}${cs}`;
}

/** Big enough to be worth a file of its own (smaller ones stay canvases). */
export function worthBaking(canvas: { width: number; height: number }) {
  return canvas.width * canvas.height >= 256 * 256;
}

/** In a bake run: keep this canvas for tools/textures/bake.mjs instead of releasing it. True if kept. */
export function keepForBake(canvas: HTMLCanvasElement, key: string | null): boolean {
  if (!BAKING || !key || !worthBaking(canvas)) return false;
  const w = window as unknown as { __zbBake?: Record<string, HTMLCanvasElement> };
  (w.__zbBake ??= {})[key] = canvas;
  return true;
}

export function canvasBakeEnabled() {
  return installed;
}

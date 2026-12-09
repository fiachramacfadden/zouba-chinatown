import * as THREE from 'three';
import { canvasKey, keepForBake } from './canvasBake';

/**
 * Once a texture's pixels are on the GPU, the page's own copy of them (a canvas backing store, an
 * ImageBitmap, a decoded image) is dead weight: three keeps `texture.image` alive for a re-upload that
 * static textures never need. In Safari that copy lives in the page's process on top of the GPU copy,
 * so a city of canvas atlases and photogrammetry tiles holds every texture twice.
 *
 * `releaseAfterUpload(t)` drops the copy right after the first upload. The source keeps its width and
 * height (the tile cache's byte accounting reads them) and is marked not ready, so anything that would
 * upload it again allocates the texture without touching the missing pixels instead of throwing.
 *
 * Only for textures nothing re-uploads: drawn once, never `needsUpdate`d, never cloned into a texture
 * with different sampling (wrap / filter / colour space) after the first draw, and not sharing their
 * canvas or image with another texture's source.
 */
export function releaseAfterUpload(t: THREE.Texture | null | undefined) {
  if (!t || (t as any).__zbRelease) return;
  (t as any).__zbRelease = true;
  // three calls onUpdate(texture) after each upload (its typings say no argument)
  const prev = t.onUpdate as ((tex?: THREE.Texture) => void) | null;
  t.onUpdate = () => {
    prev?.(t);
    t.onUpdate = prev as any;
    releaseSource(t.source, t);
  };
}

/**
 * The same for a DataTexture whose array is written once (car body bakes): after its first upload at
 * the current version, keep only the size and a 16 px thumbnail (photo mode averages it).
 */
export function releaseDataAfterUpload(t: THREE.Texture) {
  const prev = t.onUpdate as ((tex?: THREE.Texture) => void) | null;
  t.onUpdate = () => {
    prev?.(t);
    t.onUpdate = prev as any;
    const d: any = t.source.data;
    if (!d || d.zbReleased || !d.data) return;
    const w = d.width, h = d.height, a = d.data as ArrayLike<number>;
    const th = new Uint8ClampedArray(THUMB * THUMB * 4);
    for (let y = 0; y < THUMB; y++)
      for (let x = 0; x < THUMB; x++) {
        const i = ((Math.floor(((y + 0.5) * h) / THUMB) * w + Math.floor(((x + 0.5) * w) / THUMB)) * 4) | 0;
        for (let k = 0; k < 4; k++) th[(y * THUMB + x) * 4 + k] = a[i + k];
      }
    textureBytesReleased += (a as any).byteLength ?? w * h * 4;
    t.source.data = { width: w, height: h, zbReleased: true, zbThumb: { data: th, width: THUMB, height: THUMB } };
    t.source.dataReady = false;
  };
}

/** Bytes of page memory freed so far (debug: window.__zb.textureBytesReleased). */
export let textureBytesReleased = 0;

/**
 * Drop a source's pixels now (its texture must already be on the GPU). A canvas's bake key
 * (canvasBake.ts) is kept with what remains: the engine swaps in the baked KTX2 copy if there is one.
 * `t` (one texture drawing from it) says how that copy is oriented and coloured.
 */
export function releaseSource(src: THREE.Source, t?: THREE.Texture) {
  const d: any = src.data;
  if (!d || d.zbReleased) return;
  // the bake script (tools/textures/bake.mjs) reads these canvases after the game is up
  if (d.zbAtlas && typeof location !== 'undefined' && /[?&]bake=1\b/.test(location.search)) return;
  const key = canvasKey(d, t);
  if (keepForBake(d, key)) return;
  const w = d.width ?? 0, h = d.height ?? 0;
  const thumb = thumbnail(d);
  if (typeof ImageBitmap !== 'undefined' && d instanceof ImageBitmap) d.close();
  else if (typeof HTMLCanvasElement !== 'undefined' && d instanceof HTMLCanvasElement) {
    // a zero-size canvas frees its backing store
    d.width = 0;
    d.height = 0;
  } else if (!(typeof HTMLImageElement !== 'undefined' && d instanceof HTMLImageElement)) return;
  textureBytesReleased += w * h * 4;
  src.data = { width: w, height: h, zbReleased: true, zbThumb: thumb, zbBakeKey: key };
  src.dataReady = false;
}

/**
 * A 16 px copy kept for photo mode, which averages each map's colour and coverage for the path
 * tracer (photoMode.texAverage). 1 KB per texture.
 */
const THUMB = 16;
let thumbCtx: CanvasRenderingContext2D | null = null;
function thumbnail(d: CanvasImageSource): { data: Uint8ClampedArray; width: number; height: number } | null {
  try {
    if (!thumbCtx) {
      const c = document.createElement('canvas');
      c.width = c.height = THUMB;
      thumbCtx = c.getContext('2d', { willReadFrequently: true });
    }
    if (!thumbCtx) return null;
    thumbCtx.clearRect(0, 0, THUMB, THUMB);
    thumbCtx.drawImage(d, 0, 0, THUMB, THUMB);
    return { data: thumbCtx.getImageData(0, 0, THUMB, THUMB).data, width: THUMB, height: THUMB };
  } catch {
    return null;
  }
}

/** Has `t` (at its current version) been uploaded by `renderer`? */
export function isUploaded(renderer: THREE.WebGLRenderer, t: THREE.Texture): boolean {
  const p = renderer.properties.get(t) as { __webglTexture?: unknown; __version?: number };
  return !!p.__webglTexture && p.__version === t.version;
}

/** A texture whose page copy can go: a decoded image of some size, nothing generated per frame. */
export function releasable(t: THREE.Texture): boolean {
  const t2 = t as any;
  // a canvas that is drawn on again while it is in the scene (the class whiteboard) keeps its pixels
  if (t.userData?.live) return false;
  if (t2.isDataTexture || t2.isCompressedTexture || t2.isVideoTexture || t2.isRenderTargetTexture || t2.isCubeTexture || t2.isDataArrayTexture || t2.isData3DTexture || t2.isFramebufferTexture || t2.isDepthTexture) return false;
  const d: any = t.source?.data;
  if (!d || d.zbReleased) return false;
  const isImg = (typeof ImageBitmap !== 'undefined' && d instanceof ImageBitmap) || (typeof HTMLCanvasElement !== 'undefined' && d instanceof HTMLCanvasElement) || (typeof HTMLImageElement !== 'undefined' && d instanceof HTMLImageElement);
  return isImg && (d.width || 0) * (d.height || 0) >= 256 * 256;
}

/*
 * Geometry. A static mesh's vertex arrays are read once, by the upload to the GPU; after that the
 * page's copy only matters to code that walks the vertices on the CPU (a raycast, a clone, a merge,
 * photo mode, an edit). So the copy is dropped after the upload, and the attribute's `array` becomes
 * an accessor that reads the data back from the GPU (getBufferSubData) the first time anything asks
 * for it. Nothing can see missing data; a reader only pays one read-back. Restored arrays are dropped
 * again by the next sweep unless they were edited, or keep being read (then they stay for good).
 */
type Released = { gl: WebGL2RenderingContext; buffer: WebGLBuffer; ctor: new (n: number) => ArrayLike<number> & ArrayBufferView; length: number; empty: unknown; restores: number; versionAtRestore: number; lost?: boolean };
const releasedAttrs = new WeakMap<THREE.BufferAttribute, Released>();
/** Attributes whose arrays are back on the page for now (read-back by a reader, or by photo mode). */
const restoredAttrs = new Set<THREE.BufferAttribute>();
/** Read too often, or edited: these keep their arrays. */
const pinnedAttrs = new WeakSet<THREE.BufferAttribute>();
const MAX_RESTORES = 3;

/** Page memory freed so far by dropped vertex arrays (debug: window.__zb.geometryBytesReleased). */
export let geometryBytesReleased = 0;
/** Read-backs so far, and who asked for the last few (debug and tests: window.__zbGeoRestores). */
export const geometryRestores = { count: 0, bytes: 0, pinned: 0, log: [] as string[] };
const testBuild = typeof navigator !== 'undefined' && typeof location !== 'undefined' && (navigator.webdriver || /^(localhost|127\.)/.test(location.hostname));
if (typeof window !== 'undefined') (window as unknown as { __zbGeoRestores?: unknown }).__zbGeoRestores = geometryRestores;

function readBack(r: Released) {
  const { gl } = r;
  const out = new r.ctor(r.length);
  if (r.lost || gl.isContextLost()) return out;
  const prevRead = gl.getParameter(gl.COPY_READ_BUFFER_BINDING) as WebGLBuffer | null;
  gl.bindBuffer(gl.COPY_READ_BUFFER, r.buffer);
  gl.getBufferSubData(gl.COPY_READ_BUFFER, 0, out);
  gl.bindBuffer(gl.COPY_READ_BUFFER, prevRead);
  return out;
}

/** Put the array back as an ordinary property. */
function restoreAttr(a: THREE.BufferAttribute, r: Released, why: 'read' | 'asked') {
  const out = readBack(r);
  Object.defineProperty(a, 'array', { value: out, writable: true, configurable: true, enumerable: true });
  geometryBytesReleased -= (out as ArrayBufferView).byteLength;
  r.versionAtRestore = a.version;
  restoredAttrs.add(a);
  if (why === 'read') {
    r.restores++;
    geometryRestores.count++;
    geometryRestores.bytes += (out as ArrayBufferView).byteLength;
    if (testBuild && geometryRestores.log.length < 40) {
      const stack = (new Error().stack || '').split('\n').slice(3, 8).map((l) => l.trim().replace(/https?:\/\/[^/]+\//, '')).join(' < ');
      geometryRestores.log.push(`${a.name || '?'} ${(out as ArrayBufferView).byteLength} B: ${stack.slice(0, 300)}`);
    }
  }
  return out;
}

function dropArray(a: THREE.BufferAttribute, r: Released) {
  geometryBytesReleased += (a.array as unknown as ArrayBufferView).byteLength;
  restoredAttrs.delete(a);
  // `count` stays (draw ranges read it). Measuring tools set __zbNoRestore to look without reading back.
  Object.defineProperty(a, 'array', {
    configurable: true,
    enumerable: true,
    get() {
      if ((globalThis as { __zbNoRestore?: boolean }).__zbNoRestore) return r.empty;
      return restoreAttr(a, r, 'read');
    },
    set(v) {
      // somebody supplies a new array: it is theirs from here on
      Object.defineProperty(a, 'array', { value: v, writable: true, configurable: true, enumerable: true });
      releasedAttrs.delete(a);
      pinnedAttrs.add(a);
    },
  });
}

/**
 * three deletes a geometry's GPU buffers when it is disposed (also those of attributes it shares
 * with another geometry). The arrays are brought back first, so a geometry that is disposed and shown
 * again later, or an attribute still used elsewhere, uploads real data. A geometry that is being
 * thrown away for good can say so (`userData.zbDiscard`) and skip the read-back.
 */
let disposeGuarded = false;
function guardDispose() {
  if (disposeGuarded) return;
  disposeGuarded = true;
  const dispose = THREE.BufferGeometry.prototype.dispose;
  THREE.BufferGeometry.prototype.dispose = function (this: THREE.BufferGeometry) {
    const attrs = Object.values(this.attributes) as THREE.BufferAttribute[];
    if (this.index) attrs.push(this.index);
    const discard = !!(this.userData as { zbDiscard?: boolean }).zbDiscard;
    for (const a of attrs) {
      const r = releasedAttrs.get(a);
      (a as Tracked).__zbBuf = null; // three deletes the buffer now
      if (!r) continue;
      if (!restoredAttrs.has(a)) {
        if (discard) r.lost = true;
        else restoreAttr(a, r, 'asked');
      }
      if (!discard) {
        restoredAttrs.delete(a);
        releasedAttrs.delete(a);
      }
    }
    dispose.call(this);
  };
}

/**
 * Which GPU buffer holds each attribute, and at which version. three keeps that to itself, so the
 * renderer's context is watched instead: three binds an attribute's buffer, writes it, and calls the
 * attribute's `onUploadCallback` straight after, so the buffer bound last is that attribute's. Call
 * once, right after the renderer is made. (An attribute with its own onUpload callback is not seen,
 * and so is never released.)
 */
type Tracked = { __zbBuf?: WebGLBuffer | null; __zbUpV?: number };
let trackedGl: WebGL2RenderingContext | null = null;
export function trackGeometryUploads(gl: WebGLRenderingContext | WebGL2RenderingContext) {
  if (trackedGl || typeof (gl as WebGL2RenderingContext).getBufferSubData !== 'function') return;
  trackedGl = gl as WebGL2RenderingContext;
  let last: WebGLBuffer | null = null;
  const bind = gl.bindBuffer;
  gl.bindBuffer = function (this: WebGL2RenderingContext, target: number, buffer: WebGLBuffer | null) {
    if (target === 0x8892 /* ARRAY_BUFFER */ || target === 0x8893 /* ELEMENT_ARRAY_BUFFER */) last = buffer;
    bind.call(this, target, buffer);
  };
  THREE.BufferAttribute.prototype.onUploadCallback = function (this: THREE.BufferAttribute & Tracked) {
    this.__zbBuf = last;
    this.__zbUpV = this.version;
  };
  guardDispose();
}

/**
 * Drop those of `g`'s vertex and index arrays that are on the GPU at their current version (the
 * rest go at a later call, once drawn). Bounds are computed first (culling reads them). `keepIndex`
 * leaves the index alone (three's BatchedMesh reads its index array's element size every frame).
 * Returns the bytes dropped.
 */
export function releaseGeometryAfterUpload(g: THREE.BufferGeometry, keepIndex = false): number {
  const gl = trackedGl;
  if (!gl || gl.isContextLost()) return 0;
  const attrs = Object.values(g.attributes) as (THREE.BufferAttribute & Tracked)[];
  if (g.index && !keepIndex) attrs.push(g.index);
  let bytes = 0;
  for (const a of attrs) {
    if (!(a as any).isBufferAttribute || (a as any).isInterleavedBufferAttribute || releasedAttrs.has(a) || pinnedAttrs.has(a)) continue;
    if (!a.__zbBuf || a.__zbUpV !== a.version) continue; // not uploaded yet, or edited since
    const arr = a.array as any;
    if (!arr || !arr.length || arr.buffer instanceof ArrayBuffer === false) continue;
    if (!bytes) {
      if (!g.boundingBox) g.computeBoundingBox();
      if (!g.boundingSphere) g.computeBoundingSphere();
    }
    const r: Released = { gl, buffer: a.__zbBuf, ctor: arr.constructor, length: arr.length, empty: new arr.constructor(0), restores: 0, versionAtRestore: -1 };
    bytes += arr.byteLength;
    releasedAttrs.set(a, r);
    dropArray(a, r);
  }
  return bytes;
}

/** Dispose a geometry that will never be drawn again (skips the read-back a plain dispose() does). */
export function discardGeometry(g: THREE.BufferGeometry | null | undefined) {
  if (!g) return;
  (g.userData as { zbDiscard?: boolean }).zbDiscard = true;
  g.dispose();
}

/*
 * Parking (worldCells.ts). A geometry that is out of its draw range for a while can leave the GPU and
 * the page altogether: its arrays are copied out (from the page, or from the GPU without stalling:
 * copy to a staging buffer, fence, read once the fence has passed), stored off the page, and the
 * geometry's buffers are deleted. The geometry object itself stays, with empty arrays and its counts,
 * bounds and draw range, so it can be refilled and drawn again exactly as it was.
 */
export type GeometryLayout = { name: string; ctor: string; length: number }[];
const ctors: Record<string, new (n: number | ArrayBuffer, o?: number, l?: number) => ArrayBufferView & ArrayLike<number>> = {
  Float32Array, Uint32Array, Uint16Array, Uint8Array, Int16Array, Int8Array, Int32Array, Uint8ClampedArray,
} as never;
const attrsOf = (g: THREE.BufferGeometry): [string, THREE.BufferAttribute][] => {
  const out = Object.entries(g.attributes) as [string, THREE.BufferAttribute][];
  if (g.index) out.push(['__index', g.index]);
  return out;
};
/** Can `g` be parked? Plain static attributes only (no interleaved, instanced, morph or pinned edits). */
export function parkable(g: THREE.BufferGeometry): boolean {
  if (g.morphAttributes.position || g.morphAttributes.normal) return false;
  const list = attrsOf(g);
  if (!list.length) return false;
  for (const [, a] of list) {
    const x = a as unknown as { isBufferAttribute?: boolean; isInterleavedBufferAttribute?: boolean; isInstancedBufferAttribute?: boolean };
    if (!x.isBufferAttribute || x.isInterleavedBufferAttribute || x.isInstancedBufferAttribute || pinnedAttrs.has(a)) return false;
    if (!ctors[(releasedAttrs.get(a)?.ctor ?? (a.array as object).constructor).name]) return false;
  }
  return true;
}
/** A non-blocking copy of a released attribute's GPU buffer (null if the GPU copy is gone). */
function readBackAsync(r: Released): Promise<ArrayBufferView | null> {
  const { gl } = r;
  if (r.lost || gl.isContextLost()) return Promise.resolve(null);
  const bytes = r.length * (new r.ctor(0) as unknown as { BYTES_PER_ELEMENT: number }).BYTES_PER_ELEMENT;
  const staging = gl.createBuffer();
  const prevRead = gl.getParameter(gl.COPY_READ_BUFFER_BINDING) as WebGLBuffer | null;
  const prevWrite = gl.getParameter(gl.COPY_WRITE_BUFFER_BINDING) as WebGLBuffer | null;
  gl.bindBuffer(gl.COPY_WRITE_BUFFER, staging);
  gl.bufferData(gl.COPY_WRITE_BUFFER, bytes, gl.STREAM_READ);
  gl.bindBuffer(gl.COPY_READ_BUFFER, r.buffer);
  gl.copyBufferSubData(gl.COPY_READ_BUFFER, gl.COPY_WRITE_BUFFER, 0, 0, bytes);
  gl.bindBuffer(gl.COPY_READ_BUFFER, prevRead);
  gl.bindBuffer(gl.COPY_WRITE_BUFFER, prevWrite);
  const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
  gl.flush();
  return new Promise((resolve) => {
    const poll = () => {
      if (gl.isContextLost()) return resolve(null);
      const s = sync ? gl.clientWaitSync(sync, 0, 0) : gl.ALREADY_SIGNALED;
      if (s === gl.TIMEOUT_EXPIRED) return void setTimeout(poll, 4);
      if (sync) gl.deleteSync(sync);
      const out = new r.ctor(r.length);
      const pr = gl.getParameter(gl.COPY_READ_BUFFER_BINDING) as WebGLBuffer | null;
      gl.bindBuffer(gl.COPY_READ_BUFFER, staging);
      gl.getBufferSubData(gl.COPY_READ_BUFFER, 0, out);
      gl.bindBuffer(gl.COPY_READ_BUFFER, pr);
      gl.deleteBuffer(staging);
      resolve(out);
    };
    setTimeout(poll, 0);
  });
}
/**
 * `g`'s arrays and their layout, copied out without a pipeline stall (released arrays come back from
 * the GPU through a fence). Null if any part is unavailable.
 */
export async function copyGeometryOut(g: THREE.BufferGeometry): Promise<{ layout: GeometryLayout; parts: ArrayBufferView[] } | null> {
  const layout: GeometryLayout = [];
  const parts: ArrayBufferView[] = [];
  for (const [name, a] of attrsOf(g)) {
    const r = releasedAttrs.get(a);
    let arr: ArrayBufferView | null;
    if (r && !restoredAttrs.has(a)) arr = await readBackAsync(r);
    else arr = (a.array as unknown as ArrayBufferView) ?? null;
    if (!arr || (arr as unknown as ArrayLike<number>).length === 0) return null;
    layout.push({ name, ctor: arr.constructor.name, length: (arr as unknown as ArrayLike<number>).length });
    parts.push(arr);
  }
  return { layout, parts };
}
/**
 * Free `g`'s GPU buffers and page arrays. Counts, bounds, draw range and the attribute objects stay;
 * `refillGeometry` puts the data back. Nothing may draw `g` in between (the caller swaps it out).
 */
export function evictGeometry(g: THREE.BufferGeometry) {
  if (!g.boundingBox) g.computeBoundingBox();
  if (!g.boundingSphere) g.computeBoundingSphere();
  for (const [, a] of attrsOf(g)) {
    const r = releasedAttrs.get(a);
    const ctor = (r?.ctor ?? (a.array as object).constructor) as new (n: number) => unknown;
    releasedAttrs.delete(a);
    restoredAttrs.delete(a);
    Object.defineProperty(a, 'array', { value: new ctor(0), writable: true, configurable: true, enumerable: true });
  }
  (g.userData as { zbDiscard?: boolean }).zbDiscard = true;
  g.dispose(); // three deletes the buffers and binding states
  delete (g.userData as { zbDiscard?: boolean }).zbDiscard;
  // `count` is a plain field set at construction: it stays, so draw ranges and readers see the real size
  for (const [, a] of attrsOf(g)) (a as Tracked).__zbBuf = null;
}
/** Put the arrays back (from `copyGeometryOut`'s layout and one buffer holding them in order). */
export function refillGeometry(g: THREE.BufferGeometry, layout: GeometryLayout, buf: ArrayBuffer): boolean {
  const list = attrsOf(g);
  if (list.length !== layout.length) return false;
  let off = 0;
  const arrays: ArrayBufferView[] = [];
  for (let i = 0; i < list.length; i++) {
    const L = layout[i];
    const C = ctors[L.ctor];
    if (!C || L.name !== list[i][0]) return false;
    const bpe = (C as unknown as { BYTES_PER_ELEMENT: number }).BYTES_PER_ELEMENT;
    off = Math.ceil(off / bpe) * bpe;
    if (off + L.length * bpe > buf.byteLength) return false;
    arrays.push(new C(buf, off, L.length));
    off += L.length * bpe;
  }
  list.forEach(([, a], i) => {
    Object.defineProperty(a, 'array', { value: arrays[i], writable: true, configurable: true, enumerable: true });
    a.needsUpdate = true;
  });
  return true;
}

/** Is `a`'s array away on the GPU right now (a write to a privately kept copy would be lost)? */
export function arrayDropped(a: object) {
  return releasedAttrs.has(a as THREE.BufferAttribute) && !restoredAttrs.has(a as THREE.BufferAttribute);
}

/** Read `g`'s dropped arrays back from the GPU (photo mode). `dropRestored()` lets them go again. */
export function restoreGeometry(g: THREE.BufferGeometry) {
  const attrs = Object.values(g.attributes) as THREE.BufferAttribute[];
  if (g.index) attrs.push(g.index);
  for (const a of attrs) {
    const r = releasedAttrs.get(a);
    if (!r || restoredAttrs.has(a)) continue;
    restoreAttr(a, r, 'asked');
  }
}

/**
 * Let restored arrays go again. An attribute edited since its read-back (its version moved: three has
 * uploaded, or will upload, the edit from this array) keeps its array, and so does one that has been
 * read back MAX_RESTORES times.
 */
export function dropRestored() {
  for (const a of [...restoredAttrs]) {
    const r = releasedAttrs.get(a);
    if (!r) {
      restoredAttrs.delete(a);
      continue;
    }
    if (a.version !== r.versionAtRestore || r.restores >= MAX_RESTORES) {
      restoredAttrs.delete(a);
      releasedAttrs.delete(a);
      pinnedAttrs.add(a);
      geometryRestores.pinned++;
      continue;
    }
    dropArray(a, r);
  }
}

/*
 * Draco workers. Each decoder worker's WebAssembly heap grows to the largest tile it has decoded and
 * never shrinks: four of them held over a gigabyte in Safari. Once tile decoding has been quiet for a
 * whole interval, end the idle workers; the loader starts fresh ones on the next decode (the decoder
 * binary stays loaded, so that costs one off-thread instantiation).
 */
type DracoPool = { workerPool: (Worker & { _taskLoad: number })[]; workerNextTaskID: number };
const lastTask = new WeakMap<object, number>();
export function recycleIdleDracoWorkers(loader: object): number {
  const l = loader as unknown as DracoPool;
  if (!Array.isArray(l.workerPool)) return 0;
  const id = l.workerNextTaskID;
  const quiet = lastTask.get(loader) === id;
  lastTask.set(loader, id);
  if (!quiet || !l.workerPool.length || l.workerPool.some((w) => w._taskLoad > 0)) return 0;
  const n = l.workerPool.length;
  for (const w of l.workerPool) w.terminate();
  l.workerPool.length = 0;
  return n;
}

/** A half-size copy of an image or canvas (the low tier's textures), or null if it cannot be drawn. */
export function halveImage(img: CanvasImageSource & { width: number; height: number }): HTMLCanvasElement | null {
  try {
    const c = document.createElement('canvas');
    c.width = Math.max(1, img.width >> 1);
    c.height = Math.max(1, img.height >> 1);
    const ctx = c.getContext('2d');
    if (!ctx) return null;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(img, 0, 0, c.width, c.height);
    if (typeof HTMLCanvasElement !== 'undefined' && img instanceof HTMLCanvasElement) {
      img.width = 0; // the full-size canvas's backing store goes now
      img.height = 0;
    } else if (typeof ImageBitmap !== 'undefined' && img instanceof ImageBitmap) img.close();
    return c;
  } catch {
    return null;
  }
}

/**
 * Free everything `root` alone holds on the GPU and in the page, and take it out of the scene: its
 * geometries, materials (their programs, when nothing else uses them) and textures. Anything also used
 * by an object outside `root` in `scene` (a material shared with a building's shell, a texture shared
 * with a sign elsewhere), or a material `owns` says is not the subtree's own (kept in a cache for the
 * next build), is left alone. For parts of the world that are rebuilt from code when
 * needed again (Maxwell's inside, walk-in interiors). Returns what was freed, for the log.
 */
export function freeSubtree(root: THREE.Object3D, scene: THREE.Object3D, owns?: (m: THREE.Material) => boolean): { geometries: number; materials: number; textures: number } {
  const steps = freeSubtreeSteps(root, scene, owns);
  for (;;) {
    const r = steps.next();
    if (r.done) return r.value;
  }
}

/**
 * The same in steps (a few hundred objects or disposals each), for a part of the world large enough
 * that freeing it in one frame shows: `root` leaves the scene at once, the rest follows.
 */
export function* freeSubtreeSteps(root: THREE.Object3D, scene: THREE.Object3D, owns?: (m: THREE.Material) => boolean): Generator<void, { geometries: number; materials: number; textures: number }, void> {
  root.removeFromParent();
  const keepG = new Set<THREE.BufferGeometry>();
  const keepM = new Set<THREE.Material>();
  const keepT = new Set<THREE.Texture>();
  const texOf = (m: THREE.Material, into: Set<THREE.Texture>) => {
    for (const k in m) {
      const v = (m as unknown as Record<string, unknown>)[k] as THREE.Texture | null;
      if (v && (v as { isTexture?: boolean }).isTexture) into.add(v);
    }
  };
  // everything still in the scene keeps what it uses (an explicit stack, so the walk can pause)
  const stack: THREE.Object3D[] = [scene];
  for (let n = 0; stack.length; n++) {
    const o = stack.pop()!;
    if (o === root) continue;
    const m = o as THREE.Mesh;
    if (m.geometry) keepG.add(m.geometry);
    if (m.material) for (const mat of ([] as THREE.Material[]).concat(m.material)) if (mat && !keepM.has(mat)) (keepM.add(mat), texOf(mat, keepT));
    for (const c of o.children) stack.push(c);
    if (n % 4000 === 3999) yield;
  }
  const geos = new Set<THREE.BufferGeometry>();
  const mats = new Set<THREE.Material>();
  const texs = new Set<THREE.Texture>();
  root.traverse((o) => {
    const m = o as THREE.Mesh;
    if (m.geometry && !keepG.has(m.geometry)) geos.add(m.geometry);
    if (m.material)
      for (const mat of ([] as THREE.Material[]).concat(m.material)) {
        if (!mat || keepM.has(mat)) continue;
        if (owns && !owns(mat)) {
          // shared through a cache the caller keeps (`owns`): it and its textures stay
          keepM.add(mat);
          texOf(mat, keepT);
          continue;
        }
        mats.add(mat);
        texOf(mat, texs);
      }
  });
  yield;
  let n = 0;
  for (const g of geos) {
    discardGeometry(g);
    if (++n % 150 === 0) yield;
  }
  const keepSrc = new Set<THREE.Source>();
  for (const t of keepT) keepSrc.add(t.source);
  for (const t of texs) {
    if (keepT.has(t)) continue;
    if (++n % 150 === 0) yield;
    // a canvas not yet uploaded (never drawn) goes too, unless a texture outside shares it
    if (!keepSrc.has(t.source)) releaseSource(t.source);
    (t as { zbForget?: () => void }).zbForget?.(); // a KTX2 texture: no re-fetch on dispose (ktx.ts)
    t.dispose();
  }
  for (const m of mats) {
    m.dispose();
    if (++n % 60 === 0) yield;
  }
  return { geometries: geos.size, materials: mats.size, textures: [...texs].filter((t) => !keepT.has(t)).length };
}

/**
 * Low tier: no image, canvas or bitmap texture goes to the GPU larger than `max` on its long side.
 * three already scales anything over the GPU's own limit down at upload (WebGLTextures.resizeImage);
 * lowering the limit it reads makes it do the same for every big canvas atlas and photo, before the
 * first upload, at a quarter of the memory per halving. Compressed (KTX2) textures come at the tier's
 * own size from their files and are not touched; data textures and render targets neither. three's
 * one-line warning per resized texture is counted instead of printed.
 */
export const textureCap = { max: 0, resized: 0 };
export function capTextureSize(renderer: THREE.WebGLRenderer, max: number) {
  const caps = renderer.capabilities as { maxTextureSize: number };
  if (caps.maxTextureSize <= max) return;
  caps.maxTextureSize = max;
  textureCap.max = max;
  const warn = console.warn.bind(console);
  console.warn = (...args: unknown[]) => {
    if (typeof args[0] === 'string' && args[0].startsWith('THREE.WebGLRenderer: Texture has been resized')) {
      textureCap.resized++;
      return;
    }
    warn(...args);
  };
}

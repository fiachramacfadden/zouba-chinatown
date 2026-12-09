import * as THREE from 'three';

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
/** Off on the WebGPU path: its texture uploads do not follow WebGL's onUpdate contract (webgpu/choose.ts). */
let releaseOff = false;
export function disableRelease() {
  releaseOff = true;
}

export function releaseAfterUpload(t: THREE.Texture | null | undefined) {
  if (releaseOff || !t || (t as any).__zbRelease) return;
  (t as any).__zbRelease = true;
  // three calls onUpdate(texture) after each upload (its typings say no argument)
  const prev = t.onUpdate as ((tex?: THREE.Texture) => void) | null;
  t.onUpdate = () => {
    prev?.(t);
    t.onUpdate = prev as any;
    releaseSource(t.source);
  };
}

/**
 * The same for a DataTexture whose array is written once (car body bakes): after its first upload at
 * the current version, keep only the size and a 16 px thumbnail (photo mode averages it).
 */
export function releaseDataAfterUpload(t: THREE.Texture) {
  if (releaseOff) return;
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

/** Drop a source's pixels now (its texture must already be on the GPU). */
export function releaseSource(src: THREE.TextureSource<unknown>) {
  const d: any = src.data;
  if (releaseOff || !d || d.zbReleased) return;
  const w = d.width ?? 0, h = d.height ?? 0;
  const thumb = thumbnail(d);
  if (typeof ImageBitmap !== 'undefined' && d instanceof ImageBitmap) d.close();
  else if (typeof HTMLCanvasElement !== 'undefined' && d instanceof HTMLCanvasElement) {
    // a zero-size canvas frees its backing store
    d.width = 0;
    d.height = 0;
  } else if (!(typeof HTMLImageElement !== 'undefined' && d instanceof HTMLImageElement)) return;
  textureBytesReleased += w * h * 4;
  src.data = { width: w, height: h, zbReleased: true, zbThumb: thumb };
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
  if (t2.isDataTexture || t2.isCompressedTexture || t2.isVideoTexture || t2.isRenderTargetTexture || t2.isCubeTexture || t2.isDataArrayTexture || t2.isData3DTexture || t2.isFramebufferTexture || t2.isDepthTexture) return false;
  const d: any = t.source?.data;
  if (!d || d.zbReleased) return false;
  const isImg = (typeof ImageBitmap !== 'undefined' && d instanceof ImageBitmap) || (typeof HTMLCanvasElement !== 'undefined' && d instanceof HTMLCanvasElement) || (typeof HTMLImageElement !== 'undefined' && d instanceof HTMLImageElement);
  return isImg && (d.width || 0) * (d.height || 0) >= 256 * 256;
}

/*
 * Geometry. A static mesh's vertex arrays are read once, by the upload to the GPU; after that the
 * page's copy only matters to code that walks the vertices on the CPU. For the shophouse blocks that
 * is photo mode alone, which reads them back from the GPU (restoreGeometry) when it gathers the street.
 */
type Released = { gl: WebGL2RenderingContext; buffer: WebGLBuffer; ctor: new (n: number) => ArrayLike<number> & ArrayBufferView; length: number };
const releasedAttrs = new WeakMap<THREE.BufferAttribute, Released>();
const restoredAttrs = new Set<THREE.BufferAttribute>();

/** Page memory freed so far by dropped vertex arrays (debug: window.__zb.geometryBytesReleased). */
export let geometryBytesReleased = 0;

function dropArray(a: THREE.BufferAttribute) {
  const arr = a.array as unknown as ArrayBufferView & { constructor: new (n: number) => any };
  geometryBytesReleased += arr.byteLength;
  // `count` stays (draw ranges read it); the array is empty, so a stray CPU read sees no data
  a.array = new arr.constructor(0);
}

/**
 * Drop `g`'s vertex and index arrays once each is on the GPU (at its next draw: one more upload if it
 * is already there). Bounds are computed first (culling reads them). Not for geometry that is
 * updated, raycast or merged after its first draw.
 */
export function releaseGeometryAfterUpload(g: THREE.BufferGeometry, gl: WebGL2RenderingContext) {
  if ((g as any).__zbRelease || typeof (gl as any).getBufferSubData !== 'function') return;
  (g as any).__zbRelease = true;
  if (!g.boundingBox) g.computeBoundingBox();
  if (!g.boundingSphere) g.computeBoundingSphere();
  const attrs = Object.values(g.attributes) as THREE.BufferAttribute[];
  if (g.index) attrs.push(g.index);
  for (const a of attrs) {
    if (!(a as any).isBufferAttribute || (a as any).isInterleavedBufferAttribute || releasedAttrs.has(a) || (a as any).__zbRelease) continue;
    (a as any).__zbRelease = true;
    const isIndex = a === g.index;
    const prev = a.onUploadCallback;
    // an attribute already on the GPU is written once more (bufferSubData) so the hook sees its buffer
    a.needsUpdate = true;
    a.onUpload(function (this: THREE.BufferAttribute) {
      prev.call(a);
      // three calls this straight after bindBuffer + bufferData, so the bound buffer is this one
      const buffer = gl.getParameter(isIndex ? gl.ELEMENT_ARRAY_BUFFER_BINDING : gl.ARRAY_BUFFER_BINDING) as WebGLBuffer | null;
      a.onUploadCallback = prev;
      if (!buffer) return;
      const arr = a.array as any;
      releasedAttrs.set(a, { gl, buffer, ctor: arr.constructor, length: arr.length });
      dropArray(a);
    });
  }
}

/** Read `g`'s dropped arrays back from the GPU (photo mode). `dropRestored()` lets them go again. */
export function restoreGeometry(g: THREE.BufferGeometry) {
  const attrs = Object.values(g.attributes) as THREE.BufferAttribute[];
  if (g.index) attrs.push(g.index);
  for (const a of attrs) {
    const r = releasedAttrs.get(a);
    if (!r || restoredAttrs.has(a)) continue;
    const { gl } = r;
    const out = new r.ctor(r.length);
    const prevRead = gl.getParameter(gl.COPY_READ_BUFFER_BINDING) as WebGLBuffer | null;
    gl.bindBuffer(gl.COPY_READ_BUFFER, r.buffer);
    gl.getBufferSubData(gl.COPY_READ_BUFFER, 0, out);
    gl.bindBuffer(gl.COPY_READ_BUFFER, prevRead);
    a.array = out as any;
    geometryBytesReleased -= out.byteLength;
    restoredAttrs.add(a);
  }
}

export function dropRestored() {
  for (const a of restoredAttrs) if (releasedAttrs.has(a)) dropArray(a);
  restoredAttrs.clear();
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

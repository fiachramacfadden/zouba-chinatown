import * as THREE from 'three';
import { KTX2Loader } from 'three/examples/jsm/loaders/KTX2Loader.js';
import { KTX_MANIFEST } from './ktxManifest';

/**
 * GPU-compressed textures (docs/perf/TEXTURES.md).
 *
 * Every shipped texture has KTX2 (Basis Universal) copies under /ktx, one per size a quality tier
 * needs, written by `npm run textures`. On the GPU they stay compressed (ASTC, BC7 or ETC2: 4 to 8
 * bits a pixel instead of 32), with their mip chain from the file.
 *
 * `loadTexture(url)` takes the place of `new THREE.TextureLoader().load(url)`: it returns a texture
 * at once and fills it in when the file arrives. Callers keep naming the original JPG, PNG or WebP;
 * the manifest maps it to the KTX2 file of the current tier. Wrapping, repeat, anisotropy and colour
 * space set by the caller are kept. A texture with no KTX2 copy (added since the last
 * `npm run textures`), or a GPU without compressed formats, loads the original image instead.
 *
 * `?ktx=0` turns it off (before/after comparisons).
 */

export type TexTier = 'low' | 'medium' | 'high';
/** [width, height, url, file bytes, GPU bytes] */
type Variant = [number, number, string, number, number];
interface Entry {
  /** c colour (sRGB), n normal, d data (linear) */
  k: 'c' | 'n' | 'd';
  m: 'u' | 'e';
  a: 0 | 1;
  v: Variant[];
  /** variant index for high, medium, low */
  t: [number, number, number];
  /** 4x4 RGBA thumbnail, base64 (photo mode's colour averages) */
  p?: string;
}
const manifest = KTX_MANIFEST as Record<string, Entry>;
const TIER_INDEX: Record<TexTier, number> = { high: 0, medium: 1, low: 2 };

interface Payload {
  mipmaps: THREE.CompressedTextureMipmap[];
  format: THREE.CompressedPixelFormat;
  width: number;
  height: number;
}

/** What is known about each format family on this GPU (also on `window.__zbKtx.support`). */
export interface KtxSupport {
  astc: boolean;
  bptc: boolean;
  etc2: boolean;
  s3tc: boolean;
  s3tcSrgb: boolean;
  /** the format UASTC files are transcoded to here, or 'none' */
  uastcTarget: string;
  etc1sTarget: string;
}

let loader: KTX2Loader | null = null;
let renderer: THREE.WebGLRenderer | null = null;
let tier: TexTier = 'medium';
let enabled = false;
let inited = false;
let support: KtxSupport = { astc: false, bptc: false, etc2: false, s3tc: false, s3tcSrgb: false, uastcTarget: 'none', etc1sTarget: 'none' };
const records = new Map<string, Rec>();
const waiting: Rec[] = [];
const imageLoader = new THREE.ImageLoader();
let pendingLoads = 0;
const idleWaiters: (() => void)[] = [];
const stats = { files: 0, fileBytes: 0, gpuBytes: 0, pageBytesHeld: 0, released: 0, reloads: 0, fallbacks: 0, failed: 0 };

function settle() {
  if (pendingLoads === 0 && inited) for (const f of idleWaiters.splice(0)) f();
}

/** The sampling state three keys a GL texture on: two textures of one file that agree here share it. */
function samplingKey(t: THREE.Texture) {
  return `${t.wrapS},${t.wrapT},${t.magFilter},${t.minFilter},${t.anisotropy},${t.colorSpace}`;
}

/** One file: its compressed data (until every texture using it is on the GPU) and the textures filled from it. */
class Rec {
  state: 'idle' | 'loading' | 'ready' | 'image' | 'failed' = 'idle';
  payload: Payload | null = null;
  entry: Entry | null;
  variant: Variant | null = null;
  users = new Set<ZbTexture>();
  callbacks: (() => void)[] = [];
  reloading: Promise<void> | null = null;
  /** the first texture handed out: later ones share its source, so one GL texture per sampling state */
  first: ZbTexture | null = null;
  /** never drop the page copy (textures whose source is swapped in and out: the crowd's bodies) */
  keep = false;
  constructor(public url: string, public flipY: boolean) {
    this.entry = manifest[url] ?? null;
  }

  start() {
    if (this.state !== 'idle') return;
    this.state = 'loading';
    pendingLoads++;
    const done = () => {
      pendingLoads--;
      for (const cb of this.callbacks.splice(0)) cb();
      settle();
    };
    this.variant = enabled && this.entry ? this.entry.v[this.entry.t[TIER_INDEX[tier]]] : null;
    if (!this.variant) {
      if (enabled && !this.entry && !/^data:|^blob:/.test(this.url)) {
        stats.fallbacks++;
        console.warn(`[ktx] no KTX2 copy of ${this.url}: loading the original (run "npm run textures")`);
      }
      this.loadImage(done);
      return;
    }
    this.fetchPayload().then(
      () => {
        this.state = 'ready';
        stats.files++;
        stats.fileBytes += this.variant![3];
        stats.gpuBytes += this.variant![4];
        for (const t of this.users) t.zbApply();
        done();
      },
      (err) => {
        console.warn(`[ktx] ${this.variant![2]} failed (${String(err).slice(0, 120)}): loading ${this.url} instead`);
        stats.failed++;
        this.variant = null;
        this.loadImage(done);
      },
    );
  }

  private loadImage(done: () => void) {
    imageLoader.load(
      this.url,
      (image) => {
        this.state = 'image';
        for (const t of this.users) t.zbApplyImage(image);
        done();
      },
      undefined,
      () => {
        this.state = 'failed';
        console.warn(`[ktx] could not load ${this.url}`);
        done();
      },
    );
  }

  private async fetchPayload() {
    const tex = await loader!.loadAsync(this.variant![2]);
    const mipmaps = tex.mipmaps as THREE.CompressedTextureMipmap[];
    this.payload = { mipmaps, format: tex.format as THREE.CompressedPixelFormat, width: tex.image.width, height: tex.image.height };
    let n = 0;
    for (const m of mipmaps) n += (m.data as Uint8Array).byteLength;
    stats.pageBytesHeld += n;
  }

  /** Every texture of this file is on the GPU: the compressed copy in the page can go. */
  releaseIfUploaded(r: THREE.WebGLRenderer) {
    if (this.state !== 'ready' || !this.payload || this.keep || this.reloading || !this.users.size) return false;
    for (const t of this.users) if (!t.zbOnGpu(r)) return false;
    let n = 0;
    for (const m of this.payload.mipmaps) n += (m.data as Uint8Array).byteLength;
    stats.pageBytesHeld -= n;
    stats.released++;
    const stubs = this.payload.mipmaps.map((m) => ({ width: m.width, height: m.height, data: EMPTY }));
    for (const t of this.users) {
      t.mipmaps = stubs as unknown as THREE.CompressedTextureMipmap[];
      t.zbKey = samplingKey(t);
    }
    this.payload = null;
    return true;
  }

  /** A texture needs the data again after the release (new sampling state, or disposed and reused). */
  reacquire() {
    if (this.reloading) return this.reloading;
    stats.reloads++;
    this.reloading = this.fetchPayload().then(
      () => {
        this.reloading = null;
        // every texture of the file uploads again: the source is shared
        for (const t of this.users) {
          t.mipmaps = this.payload!.mipmaps;
          t.zbHold = false;
          t.version++;
        }
        const any = this.first ?? [...this.users][0];
        if (any) any.source.needsUpdate = true;
      },
      (e) => {
        this.reloading = null;
        console.warn('[ktx] reload failed', this.url, e);
      },
    );
    return this.reloading;
  }
}
const EMPTY = new Uint8Array(0);

/**
 * A texture filled from a KTX2 file (or, failing that, from the original image). Clones share the
 * file: each can have its own repeat, wrapping and anisotropy, as with any three texture.
 */
export class ZbTexture extends THREE.Texture {
  zbRec: Rec | null = null;
  /** sampling state at the last upload, once the page copy is released */
  zbKey = '';
  /** waiting for the data to come back: not uploadable */
  zbHold = false;
  private zbDisposeHooked = false;

  zbAdopt(rec: Rec) {
    this.zbRec = rec;
    rec.users.add(this);
    rec.first ??= this;
    if (rec.first !== this) this.source = rec.first.source;
    if (!this.zbDisposeHooked) {
      this.zbDisposeHooked = true;
      // three frees the GL texture on dispose; if the texture is drawn again it uploads again
      this.addEventListener('dispose', () => {
        const r = this.zbRec;
        if (r && r.state === 'ready' && !r.payload) {
          this.zbHold = true;
          this.version = 0;
          void r.reacquire();
        }
      });
    }
    if (rec.state === 'ready') this.zbApply();
    else if (rec.state === 'image' && rec.first !== this) super.needsUpdate = true;
  }

  /** Become a compressed texture of the record's data. Caller-set sampling stays. */
  zbApply() {
    const rec = this.zbRec!;
    const p = rec.payload;
    const self = this as unknown as { isCompressedTexture: boolean };
    self.isCompressedTexture = true;
    this.format = (p ? p.format : this.format) as unknown as THREE.PixelFormat;
    this.type = THREE.UnsignedByteType;
    this.generateMipmaps = false;
    this.flipY = false; // stored flipped where the original was loaded with flipY
    this.premultiplyAlpha = false;
    this.unpackAlignment = 4;
    const v = rec.variant!;
    if (!this.source.data) {
      const data: Record<string, unknown> = { width: v[0], height: v[1], zbKtx: true, zbGpuBytes: v[4] };
      const thumb = rec.entry?.p ? decodeThumb(rec.entry.p) : null;
      if (thumb) data.zbThumb = thumb;
      this.source.data = data;
    }
    this.userData.zbGpuBytes = v[4];
    this.userData.zbKtx = v[2];
    if (p) {
      this.mipmaps = p.mipmaps;
      this.zbHold = false;
      this.version++;
    } else {
      // made (cloned) after the page copy was released: if a sibling with the same sampling is on
      // the GPU, three shares its GL texture and needs no data
      this.mipmaps = [...rec.users].find((u) => u !== this && u.mipmaps?.length)?.mipmaps ?? [];
      const key = samplingKey(this);
      if ([...rec.users].some((u) => u !== this && u.zbKey === key)) {
        this.zbKey = key;
        this.version++;
      } else {
        this.zbHold = true;
        void rec.reacquire();
      }
    }
  }

  /** No KTX2 for this one: an ordinary image texture, exactly what TextureLoader makes. */
  zbApplyImage(image: HTMLImageElement) {
    if (!this.source.data) this.source.data = image;
    super.needsUpdate = true;
  }

  zbOnGpu(r: THREE.WebGLRenderer) {
    if (this.zbHold) return false;
    const p = r.properties.get(this) as { __webglTexture?: unknown; __version?: number };
    return !!p.__webglTexture && p.__version === this.version;
  }

  set needsUpdate(v: boolean) {
    if (v !== true) return;
    const rec = this.zbRec;
    if (!rec || rec.state !== 'ready') {
      // not filled yet (or an image texture): three's own behaviour
      super.needsUpdate = true;
      return;
    }
    if (this.zbHold) return; // uploads when the data is back
    if (rec.payload) {
      // only this texture: the data has not changed, so siblings need no second upload
      this.version++;
      return;
    }
    const key = samplingKey(this);
    if (key === this.zbKey || [...rec.users].some((u) => u !== this && u.zbKey === key)) {
      this.zbKey = key;
      this.version++; // parameters only, or a GL texture a sibling already filled
      return;
    }
    this.zbHold = true;
    void rec.reacquire();
  }

  copy(source: THREE.Texture) {
    super.copy(source);
    const src = source as ZbTexture;
    if (src.zbRec) {
      if ((src as unknown as { isCompressedTexture?: boolean }).isCompressedTexture) (this as unknown as { isCompressedTexture: boolean }).isCompressedTexture = true;
      this.zbAdopt(src.zbRec);
    }
    return this;
  }
}

function decodeThumb(b64: string) {
  try {
    const s = atob(b64);
    const data = new Uint8ClampedArray(s.length);
    for (let i = 0; i < s.length; i++) data[i] = s.charCodeAt(i);
    const n = Math.round(Math.sqrt(s.length / 4));
    return { data, width: n, height: n };
  } catch {
    return null;
  }
}

/**
 * Call once, as soon as the renderer exists and the tier is known. Textures asked for earlier start
 * loading here.
 */
export function initKtx(r: THREE.WebGLRenderer, t: TexTier) {
  if (inited) return;
  inited = true;
  renderer = r;
  tier = t;
  const off = typeof location !== 'undefined' && /[?&]ktx=0\b/.test(location.search);
  const gl = r.getContext();
  const has = (n: string) => !!gl.getExtension(n);
  support = {
    astc: has('WEBGL_compressed_texture_astc'),
    bptc: has('EXT_texture_compression_bptc'),
    etc2: has('WEBGL_compressed_texture_etc'),
    s3tc: has('WEBGL_compressed_texture_s3tc'),
    s3tcSrgb: has('WEBGL_compressed_texture_s3tc_srgb'),
    uastcTarget: 'none',
    etc1sTarget: 'none',
  };
  support.uastcTarget = support.astc ? 'ASTC 4x4' : support.bptc ? 'BC7' : support.etc2 ? 'ETC2' : support.s3tc && support.s3tcSrgb ? 'BC3' : 'none';
  // (three's KTX2Loader picks among these itself; on desktop GPUs with BC7 it uses BC7 for both)
  support.etc1sTarget = support.etc2 || support.bptc ? 'ETC2 or BC7' : support.s3tc && support.s3tcSrgb ? 'BC1/BC3' : 'none';
  // No compressed format at all (or only S3TC without its sRGB half): the originals are smaller to
  // download than KTX2 transcoded to RGBA, and no worse on the GPU.
  enabled = !off && support.uastcTarget !== 'none' && support.etc1sTarget !== 'none';
  if (enabled) {
    loader = new KTX2Loader().setTranscoderPath('/basis/').setWorkerLimit(2).detectSupport(r);
  }
  console.info(`[ktx] ${enabled ? 'on' : off ? 'off (?ktx=0)' : 'off (no compressed texture formats)'}: tier ${tier}, UASTC -> ${support.uastcTarget}, ETC1S -> ${support.etc1sTarget}`);
  for (const rec of waiting.splice(0)) rec.start();
  if (typeof window !== 'undefined') (window as unknown as { __zbKtx: unknown }).__zbKtx = { support, stats, records, enabled, tier };
  settle();
}

export function ktxEnabled() {
  return enabled;
}
export function ktxSupport() {
  return support;
}
export function ktxStats() {
  return stats;
}
/** The KTX2 loader, for loaders that take one (GLTFLoader.setKTX2Loader). Null when off. */
export function ktxLoader() {
  return loader;
}

function record(url: string, flipY: boolean) {
  const key = url + (flipY ? '' : '|noflip');
  let rec = records.get(key);
  if (!rec) {
    rec = new Rec(url, flipY);
    records.set(key, rec);
    if (inited) rec.start();
    else waiting.push(rec);
  }
  return rec;
}

/**
 * Stand-in for `new THREE.TextureLoader().load(url, onLoad)`. The same url always shares one file
 * and one GPU texture per sampling state; set wrapping, repeat, anisotropy and colour space on the
 * result as before.
 */
export function loadTexture(url: string, onLoad?: (t: THREE.Texture) => void): THREE.Texture {
  const rec = record(url, true);
  const t = new ZbTexture();
  if (onLoad) {
    if (rec.state === 'ready' || rec.state === 'image') queueMicrotask(() => onLoad(t));
    else rec.callbacks.push(() => onLoad(t));
  }
  t.zbAdopt(rec);
  return t;
}

/** A drop-in for the `loader` objects the builders keep: `{ load(url, onLoad) }`. */
export const textureLoader = { load: loadTexture };

/**
 * A texture stored in glTF orientation (not flipped): images inside a GLB (`/models/x.glb#3`) and
 * the people's close-up maps. Resolves when filled, or with null if there is no KTX2 copy (the
 * caller then loads the original its own way).
 */
export function loadKtxUnflipped(url: string): Promise<ZbTexture | null> {
  if (!enabled || !manifest[url]) return Promise.resolve(null);
  const rec = record(url, false);
  rec.keep = true;
  const t = new ZbTexture();
  t.flipY = false;
  return new Promise((resolve) => {
    const fin = () => resolve(rec.state === 'ready' ? t : null);
    if (rec.state === 'ready' || rec.state === 'image' || rec.state === 'failed') {
      t.zbAdopt(rec);
      fin();
    } else {
      rec.callbacks.push(fin);
      t.zbAdopt(rec);
    }
  });
}

/** True if `url` has a KTX2 copy that will be used. */
export function hasKtx(url: string) {
  return enabled && !!manifest[url];
}

/** Resolves when no texture file is in flight (or after `ms`). */
export function ktxIdle(ms = 8000): Promise<void> {
  if (pendingLoads === 0 && inited) return Promise.resolve();
  return new Promise((resolve) => {
    const timer = setTimeout(resolve, ms);
    idleWaiters.push(() => {
      clearTimeout(timer);
      resolve();
    });
  });
}

/**
 * Drop the page's compressed copy of every file whose textures are all on the GPU. Called with the
 * engine's other release sweeps. Returns bytes still held.
 */
export function releaseUploadedKtx() {
  if (!renderer) return 0;
  for (const rec of records.values()) rec.releaseIfUploaded(renderer);
  return stats.pageBytesHeld;
}

/** What a texture shows: swapped as a whole when a texture changes resolution in place (peopleHd.ts). */
export interface TexData {
  source: THREE.Source;
  mipmaps: THREE.CompressedTextureMipmap[];
  format: THREE.AnyPixelFormat;
  compressed: boolean;
  generateMipmaps: boolean;
}
export function texData(t: THREE.Texture): TexData {
  return { source: t.source, mipmaps: t.mipmaps as THREE.CompressedTextureMipmap[], format: t.format, compressed: !!(t as unknown as { isCompressedTexture?: boolean }).isCompressedTexture, generateMipmaps: t.generateMipmaps };
}
/** Point `t` at other pixels. Dispose `t` first if their size or format differs (GL storage is immutable). */
export function setTexData(t: THREE.Texture, d: TexData) {
  t.source = d.source;
  t.mipmaps = d.mipmaps as unknown as THREE.Texture['mipmaps'];
  t.format = d.format as THREE.PixelFormat;
  (t as unknown as { isCompressedTexture: boolean }).isCompressedTexture = d.compressed;
  t.generateMipmaps = d.generateMipmaps;
}
/** The KTX2 copy of `url` as raw texture data owned by the caller (not shared, not flipped). Null if there is none. */
export async function loadKtxData(url: string): Promise<TexData | null> {
  const e = enabled ? manifest[url] : null;
  if (!e || !loader) return null;
  const v = e.v[e.t[TIER_INDEX[tier]]];
  const tex = await loader.loadAsync(v[2]);
  stats.files++;
  stats.fileBytes += v[3];
  return { source: new THREE.Source({ width: v[0], height: v[1], zbKtx: true, zbGpuBytes: v[4] }), mipmaps: tex.mipmaps as THREE.CompressedTextureMipmap[], format: tex.format, compressed: true, generateMipmaps: false };
}
/** After `t` is uploaded: let go of the compressed bytes (the caller never uploads this data again). */
export function dropTexData(t: THREE.Texture) {
  t.mipmaps = (t.mipmaps as THREE.CompressedTextureMipmap[]).map((m) => ({ width: m.width, height: m.height, data: EMPTY })) as unknown as THREE.Texture['mipmaps'];
}

const GL_FILTER: Record<number, THREE.TextureFilter> = { 9728: THREE.NearestFilter, 9729: THREE.LinearFilter, 9984: THREE.NearestMipmapNearestFilter, 9985: THREE.LinearMipmapNearestFilter, 9986: THREE.NearestMipmapLinearFilter, 9987: THREE.LinearMipmapLinearFilter };
const GL_WRAP: Record<number, THREE.Wrapping> = { 33071: THREE.ClampToEdgeWrapping, 33648: THREE.MirroredRepeatWrapping, 10497: THREE.RepeatWrapping };

/**
 * GLTFLoader plugin: an image inside `glbUrl` that has a KTX2 copy (`<glbUrl>#<image index>` in the
 * manifest) is loaded from that copy; the embedded JPG, PNG or WebP is never decoded. Put it first:
 * `loader.pluginCallbacks.unshift(ktxGltfPlugin(url))`.
 */
export function ktxGltfPlugin(glbUrl: string) {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  return (parser: any) => ({
    name: 'ZB_ktx_images',
    loadTexture(textureIndex: number) {
      const json = parser.json;
      const def = json.textures[textureIndex];
      const src: number | undefined = def.source ?? def.extensions?.EXT_texture_webp?.source;
      const key = `${glbUrl}#${src}`;
      if (src === undefined || !hasKtx(key)) return null;
      return loadKtxUnflipped(key).then((t) => {
        if (!t) return parser.loadTextureImage(textureIndex, src, parser.textureLoader);
        const s = (json.samplers || [])[def.sampler] || {};
        t.name = def.name || json.images[src].name || '';
        t.magFilter = (GL_FILTER[s.magFilter] || THREE.LinearFilter) as THREE.MagnificationTextureFilter;
        t.minFilter = GL_FILTER[s.minFilter] || THREE.LinearMipmapLinearFilter;
        t.wrapS = GL_WRAP[s.wrapS] || THREE.RepeatWrapping;
        t.wrapT = GL_WRAP[s.wrapT] || THREE.RepeatWrapping;
        parser.associations.set(t, { textures: textureIndex });
        return t;
      });
    },
  });
}

/**
 * Path-traced photo mode.
 *
 * Freezes the current camera view and refines it progressively into a path-traced image (soft sun
 * shadows, sky light, bounce light and AO) with three-gpu-pathtracer. Loaded with import() on first
 * use; nothing is allocated until photo mode is entered, and everything GPU-side is released on exit.
 *
 * The traced scene is a culled, flattened copy of the live scene: static meshes, instances and
 * posed people within reach of the camera, merged per material into world-space geometry. The sky
 * and anything beyond reach come from the frame the game had just rendered: the tracer renders the
 * sky (and the Google tiles, which take part as "matte" occluders) transparent, and the final pass
 * composites the traced image over that frame.
 *
 * Materials whose look comes from world-space shader hooks get stand-ins: the paved ground is baked
 * top-down with the game's own shader, and shop / room interiors (a view-dependent shader) take the
 * frozen frame projected onto their panes. Noise is removed by an albedo-demodulated, normal- and
 * depth-guided a-trous filter that fades out as the image converges.
 */
import * as THREE from 'three';
import { FullScreenQuad } from 'three/examples/jsm/postprocessing/Pass.js';
import { RGBELoader } from 'three/examples/jsm/loaders/RGBELoader.js';
import { WebGLPathTracer } from 'three-gpu-pathtracer';
// @ts-ignore: deep import without type declarations (the worker build of three-mesh-bvh)
import { GenerateMeshBVHWorker } from 'three-mesh-bvh/src/workers/GenerateMeshBVHWorker.js';
import { CENTER } from 'three-mesh-bvh';
import { DAY_HDRI_URL, processDayHdr } from './renderPipeline';
import { dropRestored, restoreGeometry } from './gpuMemory';
// @ts-ignore -- internal module, no type declarations
import { RenderTarget2DArray } from 'three-gpu-pathtracer/src/uniforms/RenderTarget2DArray.js';

// The tracer's texture arrays are render targets whose texture does not point back at them, so
// they could never be released. Record the link the first time each one is filled.
{
  const proto = RenderTarget2DArray.prototype as { setTextures: (...a: unknown[]) => unknown; texture: THREE.Texture };
  const fill = proto.setTextures;
  proto.setTextures = function (this: { texture: THREE.Texture }, ...a: unknown[]) {
    (this.texture as any).renderTarget ??= this;
    return fill.apply(this, a);
  };
}

export interface PhotoHost {
  renderer: THREE.WebGLRenderer;
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  sun: THREE.DirectionalLight;
  /** Google tiles group, if streaming. */
  tiles: () => THREE.Object3D | null;
  /** World-space tile clipping mask (same rules as the tile shader patch). */
  mask: () => { texture: THREE.DataTexture; bounds: { minX: number; minZ: number; size: number } } | null;
  /** Objects never traced (sky domes and the like). */
  exclude: () => THREE.Object3D[];
  /** Draws one normal game frame to the canvas. */
  renderFrame: () => void;
  night: () => boolean;
  /** Light sources the game draws in its shaders rather than as scene lights (walk-in room lamps), day and night. */
  extraLights?: (center: THREE.Vector3, radius: number) => THREE.Object3D[];
  /** The game's camera grade uniforms (contrast, saturation, warmth, vignette, sharpening). */
  grade?: () => Record<string, THREE.IUniform>;
}

/** Everything within this radius is traced (shadow casters and bounce surfaces behind the camera). */
const R_NEAR = 60;
/** Inside the view frustum, geometry is traced out to this distance. */
const R_FAR = 180;
/** Triangle budget: beyond it the far radius shrinks. */
const MAX_TRIS = 1_200_000;
/** Texture layers in the tracer's texture array (each TEX_SIZE square, RGBA8). */
const MAX_TEX = 224;
const TEX_SIZE = 512;
/** Traced pixels per sample; larger canvases trace at reduced scale and are upsampled. */
const MAX_PIXELS = 0.6e6;
/** Sun disc angular radius (deg): sets the penumbra width. The real sun is 0.27 deg. */
const SUN_RADIUS_DEG = 0.55;

type Phase = 'idle' | 'building' | 'tracing';

// ---------------------------------------------------------------------------------------------
// Geometry gathering
// ---------------------------------------------------------------------------------------------

class FBuf {
  a: Float32Array;
  n = 0;
  constructor(cap = 4096) {
    this.a = new Float32Array(cap);
  }
  reserve(k: number) {
    if (this.n + k <= this.a.length) return;
    let cap = this.a.length * 2;
    while (cap < this.n + k) cap *= 2;
    const b = new Float32Array(cap);
    b.set(this.a.subarray(0, this.n));
    this.a = b;
  }
  view() {
    return this.a.slice(0, this.n);
  }
}

interface Bucket {
  mat: THREE.MeshStandardMaterial;
  pos: FBuf;
  nor: FBuf;
  uv: FBuf;
  col: FBuf;
  tris: number;
  /** Screen importance (sum of triangle area / distance^2): decides which textures get a layer. */
  weight: number;
  offset: number; // push decals off the surface they sit on
}

const _m = new THREE.Matrix4();
const _box = new THREE.Box3();
const _tri = new THREE.Triangle();
const _nm = new THREE.Matrix3();
const _v = new THREE.Vector3();
const _c = new THREE.Vector3();
const _sph = new THREE.Sphere();
/** Order-independent hash of a triangle's corners, quantised to 1 mm. */
function triKey(v: Float32Array) {
  let a = 0, b = 0, c = 0;
  for (let t = 0; t < 3; t++) {
    const x = Math.round(v[t * 3] * 1000), y = Math.round(v[t * 3 + 1] * 1000), z = Math.round(v[t * 3 + 2] * 1000);
    const hv = (Math.imul(x, 73856093) ^ Math.imul(y, 19349663) ^ Math.imul(z, 83492791)) >>> 0;
    a += hv; b ^= hv; c += Math.imul(hv, hv) >>> 0;
  }
  return ((a >>> 0) * 4096 + ((b ^ c) & 4095)) + (c >>> 0) / 4294967296;
}
const ORDER = [0, 1, 2];
const ORDER_FLIP = [0, 2, 1];
const LUMA = (c: THREE.Color) => 0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b;

/** Average texel of a texture (linear RGB, alpha), read back once on the CPU; null if unreadable. */
const avgCache = new WeakMap<THREE.Texture, THREE.Vector4 | null>();
/** Alpha-weighted average colour (what a cut-out or decal looks like where it is opaque). */
const coverCache = new WeakMap<THREE.Texture, THREE.Color>();
let avgCanvas: OffscreenCanvas | HTMLCanvasElement | null = null;
/** sRGB transfer to linear (three 0.172 keeps its own helper internal). */
function srgbToLinear(c: number) {
  return c < 0.04045 ? c * 0.0773993808 : Math.pow(c * 0.9478672986 + 0.0521327014, 2.4);
}

function texAverage(t: THREE.Texture | null | undefined): THREE.Vector4 | null {
  if (!t) return null;
  if (avgCache.has(t)) return avgCache.get(t)!;
  let out: THREE.Vector4 | null = null;
  try {
    // a map whose page copy was dropped after upload (gpuMemory.ts) keeps a 16 px thumbnail
    const img = (t.image as any)?.zbThumb ?? (t.image as any);
    const N = 16;
    let px: ArrayLike<number> | null = null;
    let scale = 255;
    if (img && (img instanceof HTMLImageElement || img instanceof HTMLCanvasElement || (typeof ImageBitmap !== 'undefined' && img instanceof ImageBitmap) || (typeof OffscreenCanvas !== 'undefined' && img instanceof OffscreenCanvas))) {
      avgCanvas ??= typeof OffscreenCanvas !== 'undefined' ? new OffscreenCanvas(N, N) : Object.assign(document.createElement('canvas'), { width: N, height: N });
      const ctx = avgCanvas.getContext('2d', { willReadFrequently: true }) as CanvasRenderingContext2D | null;
      if (ctx) {
        ctx.clearRect(0, 0, N, N);
        ctx.drawImage(img, 0, 0, N, N);
        px = ctx.getImageData(0, 0, N, N).data;
      }
    } else if (img?.data && img.width && img.height && (!(t as any).isCompressedTexture || img === (t.image as any)?.zbThumb)) {
      // DataTexture: stride through it
      const d = img.data as ArrayLike<number>;
      const ch = Math.max(1, Math.round(d.length / (img.width * img.height)));
      const tmp = new Float32Array(N * N * 4);
      for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
        const i = (Math.floor(((y + 0.5) / N) * img.height) * img.width + Math.floor(((x + 0.5) / N) * img.width)) * ch;
        for (let c = 0; c < 4; c++) tmp[(y * N + x) * 4 + c] = c < ch ? d[i + c] : c === 3 ? (d instanceof Uint8Array ? 255 : 1) : d[i];
      }
      px = tmp;
      scale = d instanceof Uint8Array || d instanceof Uint8ClampedArray ? 255 : 1;
    }
    if (px) {
      const srgb = t.colorSpace === THREE.SRGBColorSpace;
      const lin = (v: number) => (srgb ? srgbToLinear(v) : v);
      let r = 0, g = 0, b = 0, a = 0, wsum = 0, ra = 0, ga = 0, ba = 0;
      for (let i = 0; i < px.length; i += 4) {
        // colour unweighted by alpha: many opaque maps carry an unused (zero) alpha channel
        const al = px[i + 3] / scale;
        const lr = lin(px[i] / scale), lg = lin(px[i + 1] / scale), lb = lin(px[i + 2] / scale);
        r += lr; g += lg; b += lb;
        ra += lr * al; ga += lg * al; ba += lb * al;
        a += al;
        wsum += 1;
      }
      out = new THREE.Vector4(r / wsum, g / wsum, b / wsum, a / wsum);
      coverCache.set(t, a > 0 ? new THREE.Color(ra / a, ga / a, ba / a) : new THREE.Color(0, 0, 0));
    }
  } catch {
    out = null; // tainted or detached image
  }
  avgCache.set(t, out);
  return out;
}

/** Textures and targets made for the traced scene (released on exit). */
const owned = new Set<{ dispose(): void }>();
let bakeRenderer: THREE.WebGLRenderer | null = null;
const PROBE_VS = '#include <common>\nvoid main() {\n#include <begin_vertex>\n#include <project_vertex>\n}';
const PROBE_FS = '#include <common>\nvoid main() {\n#include <map_fragment>\n#include <color_fragment>\n}';

/** Does a standard material's shader hook work in world space (it passes world positions on)? */
const worldHookCache = new WeakMap<THREE.Material, boolean>();
function hasWorldHook(src: THREE.Material): boolean {
  let r = worldHookCache.get(src);
  if (r !== undefined) return r;
  r = false;
  const ob = src.onBeforeCompile;
  if ((src as any).isMeshStandardMaterial && ob !== THREE.Material.prototype.onBeforeCompile && bakeRenderer) {
    const probe = { uniforms: {} as Record<string, THREE.IUniform>, defines: {}, vertexShader: PROBE_VS, fragmentShader: PROBE_FS };
    try {
      ob.call(src, probe as unknown as THREE.WebGLProgramParametersWithUniforms, bakeRenderer);
      r = /\bvarying\b/.test(probe.vertexShader) && /modelMatrix/.test(probe.vertexShader);
    } catch {
      r = false;
    }
  }
  worldHookCache.set(src, r);
  return r;
}

/** Ground drawn by a world-space shader (paving, carriageway from the road mask): top-down baked. */
const GROUND_NEAR_CELL = 24; // m per 512 px layer at the camera (~5 cm/px)
const GROUND_FAR_CELL = 192; // quadtree root; a cell splits while the camera is within a quarter of its size
const GROUND_MIN_AREA = 150; // m^2 of upward-facing surface in reach before a material is baked
const GROUND_MAX_MATS = 4;
const BAKE_RES = 1024;
/** Self-light of leaf cards, as a fraction of their albedo (light through the leaves). */
const LEAF_FILL = 0.22;
/** Floats per kept-aside ground triangle: 9 position, 9 normal, 9 colour, 6 uv. */
const TRI_STRIDE = 33;
interface GroundSet {
  src: THREE.Material;
  objs: Set<THREE.Mesh>;
  /** per triangle: TRI_STRIDE floats (already wound and offset) */
  tri: FBuf;
  area: number;
  fallback: Bucket;
}

/**
 * Materials whose onBeforeCompile rewrites the albedo from the map in UV space (clothes recoloured
 * per person, car paint showing through its decal layer) are rendered once into a texture with the
 * game's own shader hook, so the tracer sees the colours the game shows. Hooks that work in world
 * space (they add varyings) are left alone: the plain map stands in for them.
 */
function bakeAlbedo(src: THREE.MeshStandardMaterial): THREE.Texture | null {
  const renderer = bakeRenderer;
  const ob = src.onBeforeCompile;
  const map = src.map;
  if (!renderer || !map || ob === THREE.Material.prototype.onBeforeCompile) return null;
  const probe = { uniforms: {} as Record<string, THREE.IUniform>, defines: {}, vertexShader: PROBE_VS, fragmentShader: PROBE_FS };
  try {
    ob.call(src, probe as unknown as THREE.WebGLProgramParametersWithUniforms, renderer);
  } catch {
    return null;
  }
  if (probe.fragmentShader.includes('#include <map_fragment>\n#include <color_fragment>')) return null; // albedo untouched
  if (/\bvarying\b/.test(probe.vertexShader)) return null; // world-space hook
  const img = map.image as { width?: number; height?: number } | undefined;
  const w = Math.min(512, img?.width || 512), h = Math.min(512, img?.height || 512);
  const mat = new THREE.MeshBasicMaterial({ map, color: src.color, side: THREE.DoubleSide, toneMapped: false, blending: THREE.NoBlending, transparent: src.transparent, alphaTest: 0, fog: false });
  mat.onBeforeCompile = (sh, r) => {
    ob.call(src, sh, r);
    sh.vertexShader = sh.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\n\tgl_Position = vec4( uv * 2.0 - 1.0, 0.0, 1.0 );');
  };
  mat.customProgramCacheKey = () => 'zbPhotoBake|' + src.customProgramCacheKey();
  const rt = new THREE.WebGLRenderTarget(w, h, { colorSpace: THREE.SRGBColorSpace, depthBuffer: false });
  rt.texture.wrapS = map.wrapS;
  rt.texture.wrapT = map.wrapT;
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mat);
  quad.frustumCulled = false;
  const scene = new THREE.Scene();
  scene.add(quad);
  const og = renderer.getRenderTarget();
  const ogColor = renderer.getClearColor(new THREE.Color());
  const ogAlpha = renderer.getClearAlpha();
  const ogShadow = renderer.shadowMap.needsUpdate;
  renderer.setRenderTarget(rt);
  renderer.setClearColor(0x000000, 0);
  renderer.clear(true, false, false);
  renderer.render(scene, BAKE_CAM);
  renderer.setRenderTarget(og);
  renderer.setClearColor(ogColor, ogAlpha);
  renderer.shadowMap.needsUpdate = ogShadow;
  quad.geometry.dispose();
  mat.dispose();
  owned.add(rt);
  return rt.texture;
}
const BAKE_CAM = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);

function isFakeShadow(o: THREE.Object3D, m: THREE.Material) {
  const name = (o.name + ' ' + m.name).toLowerCase();
  if (/shadow|shade?blob|contact/.test(name)) return true;
  const mb = m as THREE.MeshBasicMaterial;
  if (!mb.isMeshBasicMaterial || (!m.transparent && m.depthWrite)) return false;
  // Unlit overlays that do not write depth: blob shadows, painted AO, glows, steam puffs.
  if (!m.depthWrite && (!mb.map || m.opacity < 0.6)) return true;
  // Dark see-through unlit quads.
  const c = mb.color.clone();
  if (mb.map && texAverage(mb.map)) c.multiply(coverCache.get(mb.map)!);
  return LUMA(c) < 0.2;
}

/** Map a game material onto a path tracer material (null = not traced). */
function convertMaterial(src: THREE.Material): THREE.MeshStandardMaterial | null {
  const s = src as any;
  if (!src.visible || src.colorWrite === false) return null;
  let m: THREE.MeshStandardMaterial;
  if (s.isMeshStandardMaterial) {
    const p = new THREE.MeshPhysicalMaterial();
    p.color.copy(s.color);
    // Roughness / metalness maps are not given texture layers: their average stands in.
    p.roughness = s.roughness * (texAverage(s.roughnessMap)?.y ?? 1);
    p.metalness = s.metalness * (texAverage(s.metalnessMap)?.z ?? (s.metalnessMap ? 0 : 1));
    p.map = s.map;
    p.emissive.copy(s.emissive);
    p.emissiveIntensity = s.emissiveIntensity;
    p.emissiveMap = s.emissiveMap;
    p.alphaMap = s.alphaMap;
    if (s.isMeshPhysicalMaterial) {
      // The tracer's clearcoat lobe renders black here (three-gpu-pathtracer 0.0.23): a clear-coated
      // surface becomes a glossier base layer instead.
      if (s.clearcoat > 0) p.roughness = Math.min(p.roughness, 0.25 + 0.75 * (s.clearcoatRoughness ?? 0) + (1 - s.clearcoat) * 0.5);
      p.transmission = s.transmission;
      p.ior = s.ior;
      p.thickness = s.thickness;
      p.sheen = s.sheen;
      p.sheenColor.copy(s.sheenColor);
      p.sheenRoughness = s.sheenRoughness;
      p.specularIntensity = s.specularIntensity;
      p.specularColor.copy(s.specularColor);
    }
    m = p;
    // Leaf cards: the tracer has no light through leaves, and a crown of alpha-tested cards shades
    // itself nearly black inside, where the game shows lit, translucent foliage. A little of the
    // leaf colour as self-light stands in for the light passing through.
    const leafy = s.map && texAverage(s.map) ? coverCache.get(s.map) : null; // colour where the card is opaque
    if (leafy && s.alphaTest > 0 && s.side === THREE.DoubleSide && leafy.g > leafy.r && leafy.g > leafy.b && !LUMA(s.emissive)) {
      p.emissive.copy(s.color).multiplyScalar(LEAF_FILL);
      p.emissiveMap = s.map;
      p.emissiveIntensity = 1;
    }
    // Colour patched in by a shader hook (people's clothes, car paint under its decals): bake it.
    const baked = bakeAlbedo(src as THREE.MeshStandardMaterial);
    if (baked) {
      p.map = baked;
      p.color.set(0xffffff);
    }
  } else if (s.isMeshBasicMaterial) {
    // Unlit art (signs, screens): self-lit at the colour it shows in game.
    m = new THREE.MeshStandardMaterial({ color: 0x000000, roughness: 1, metalness: 0 });
    m.emissive.copy(s.color);
    m.emissiveIntensity = 1;
    m.map = s.map; // alpha (cut-outs) comes from the map; albedo stays black
    m.emissiveMap = s.map;
    m.alphaMap = s.alphaMap;
  } else if (s.isMeshLambertMaterial || s.isMeshPhongMaterial || s.isMeshToonMaterial) {
    m = new THREE.MeshStandardMaterial({ color: s.color, roughness: s.isMeshPhongMaterial ? 0.5 : 0.9, metalness: 0 });
    m.map = s.map;
    m.alphaMap = s.alphaMap;
    if (s.emissive) {
      m.emissive.copy(s.emissive);
      m.emissiveMap = s.emissiveMap ?? null;
    }
  } else if (s.isShaderMaterial) {
    // Custom shaders fall back to their base colour.
    const u = s.uniforms ?? {};
    const c = ['uColor', 'color', 'diffuse', 'uBaseColor', 'baseColor'].map((k) => u[k]?.value).find((v) => v?.isColor);
    if (!c && s.side === THREE.BackSide) return null; // sky domes
    m = new THREE.MeshStandardMaterial({ color: c ?? 0x8a8a86, roughness: 0.85, metalness: 0 });
  } else {
    return null;
  }
  m.vertexColors = Boolean(s.vertexColors);
  m.transparent = Boolean(src.transparent && src.opacity < 0.999) || Boolean(src.transparent && (m.map || m.alphaMap));
  m.opacity = src.opacity;
  m.alphaTest = src.alphaTest;
  // Closed shells and single-sided cards alike: rays must never leak through a back face.
  m.side = THREE.DoubleSide;
  m.flatShading = Boolean(s.flatShading);
  m.name = src.name;
  return m;
}

interface GatherResult {
  scene: THREE.Scene;
  tris: number;
  meshes: number;
  textures: number;
  dropped: number;
  ms: number;
}

class Gatherer {
  buckets = new Map<THREE.Material, Bucket>();
  matCache = new Map<THREE.Material, THREE.MeshStandardMaterial | null>();
  tileBucket: Bucket | null = null;
  ground = new Map<THREE.Material, GroundSet>();
  /**
   * Shop and room interiors are drawn by a view-dependent shader over black glass. The frozen game
   * frame, projected from the camera onto those panes, stands in as their (self-lit) look.
   */
  glow: { tex: THREE.Texture; vp: THREE.Matrix4 } | null = null;
  glowBuckets = new Map<THREE.Material, Bucket>();
  extra: Bucket[] = [];
  forced = new Set<THREE.Texture>();
  tris = 0;
  meshes = 0;
  camPos = new THREE.Vector3();
  frustum = new THREE.Frustum();
  rNear = R_NEAR;
  rNear2 = R_NEAR * R_NEAR;
  rFar = R_FAR;
  rFar2 = R_FAR * R_FAR;
  clipH: Float32Array | null = null;
  maskRes = 0;
  maskB = { minX: 0, minZ: 0, size: 1 };

  constructor(camera: THREE.PerspectiveCamera, rFar: number, rNear: number) {
    this.camPos.copy(camera.position);
    this.rNear = rNear;
    this.rNear2 = rNear * rNear;
    this.rFar = rFar;
    this.rFar2 = rFar * rFar;
    // A slightly wider frustum than the view so penumbrae and reflections at the frame edge resolve.
    const wide = camera.clone();
    wide.fov = Math.min(150, camera.fov * 1.35);
    wide.far = rFar + 10;
    wide.updateProjectionMatrix();
    wide.updateMatrixWorld();
    this.frustum.setFromProjectionMatrix(_m.multiplyMatrices(wide.projectionMatrix, wide.matrixWorldInverse));
  }

  bucketFor(src: THREE.Material, obj: THREE.Object3D): Bucket | null {
    let b = this.buckets.get(src);
    if (b) return b;
    if (!this.matCache.has(src)) this.matCache.set(src, isFakeShadow(obj, src) ? null : convertMaterial(src));
    const mat = this.matCache.get(src);
    if (!mat) return null;
    b = {
      mat,
      pos: new FBuf(),
      nor: new FBuf(),
      uv: new FBuf(),
      col: new FBuf(),
      tris: 0,
      weight: 0,
      offset: src.polygonOffset || (src.transparent && !src.depthWrite) ? 0.012 : 0,
    };
    this.buckets.set(src, b);
    return b;
  }

  /** Is the whole sphere inside the near radius, possibly in range, or out of range? */
  classify(s: THREE.Sphere): 0 | 1 | 2 {
    const d = s.center.distanceTo(this.camPos);
    if (d + s.radius < this.rNear) return 2;
    if (d - s.radius > this.rFar) return 0;
    if (d - s.radius > this.rNear && !this.frustum.intersectsSphere(s)) return 0;
    return 1;
  }

  inRange(x: number, y: number, z: number) {
    const dx = x - this.camPos.x, dy = y - this.camPos.y, dz = z - this.camPos.z;
    const d2 = dx * dx + dy * dy + dz * dz;
    if (d2 < this.rNear2) return true;
    if (d2 > this.rFar2) return false;
    return this.frustum.containsPoint(_c.set(x, y, z));
  }

  /** A big triangle (a whole ground plane) counts when any part of it comes within the near radius. */
  bigTriNear(vx: Float32Array) {
    const e = Math.max(Math.abs(vx[0] - vx[3]) + Math.abs(vx[2] - vx[5]), Math.abs(vx[0] - vx[6]) + Math.abs(vx[2] - vx[8]));
    if (e < this.rNear) return false;
    _tri.a.set(vx[0], vx[1], vx[2]);
    _tri.b.set(vx[3], vx[4], vx[5]);
    _tri.c.set(vx[6], vx[7], vx[8]);
    return _tri.closestPointToPoint(this.camPos, _c).distanceToSquared(this.camPos) < this.rNear2;
  }

  tileClipped(x: number, y: number, z: number) {
    if (!this.clipH) return false;
    const u = (x - this.maskB.minX) / this.maskB.size, v = (z - this.maskB.minZ) / this.maskB.size;
    if (u <= 0 || u >= 1 || v <= 0 || v >= 1) return false;
    const R = this.maskRes;
    return y < this.clipH[Math.min(R - 1, Math.floor(v * R)) * R + Math.min(R - 1, Math.floor(u * R))];
  }

  setMask(tex: THREE.DataTexture, b: { minX: number; minZ: number; size: number }) {
    const img = tex.image as unknown as { data: Uint8Array; width: number };
    if (!img?.data || tex.version < 2) return;
    const R = img.width;
    const data = img.data;
    const H = new Float32Array(R * R);
    // Same rules as GameEngine.patchTileMaterial's fragment discard.
    for (let p = 0; p < R * R; p++) {
      const i = p * 4;
      const r = data[i] / 255, g = data[i + 1] / 255, bl = data[i + 2] / 255, a = data[i + 3] / 255;
      let h = 0.25;
      if (a < 0.75) h = a > 0.25 ? Infinity : 52.0;
      if (g > 0.85) h = Math.max(h, 40.0);
      else if (g > 0.5) h = Math.max(h, 16.0);
      else if (g > 0.2) h = Math.max(h, 8.0);
      if (r > 0.75) h = Math.max(h, 3.2);
      else if (r > 0.25) h = Math.max(h, 6.0);
      if (bl > 0.5) h = Math.max(h, 0.7);
      H[p] = h;
    }
    this.clipH = H;
    this.maskRes = R;
    this.maskB = b;
  }

  /**
   * Append one mesh (or one instance of it) in world space. `posFn` overrides the vertex source
   * (skinned meshes); `tint` is an instance colour.
   */
  addGeometry(
    obj: THREE.Mesh,
    g: THREE.BufferGeometry,
    world: THREE.Matrix4,
    whole: boolean,
    tint: THREE.Color | null,
    isTile: boolean,
    posOverride: Float32Array | null = null,
    norOverride: Float32Array | null = null,
    range: { start: number; count: number } | null = null
  ) {
    const pos = g.attributes.position as THREE.BufferAttribute;
    if (!pos) return;
    const nor = g.attributes.normal as THREE.BufferAttribute | undefined;
    const uv = g.attributes.uv as THREE.BufferAttribute | undefined;
    const col = g.attributes.color as THREE.BufferAttribute | undefined;
    const index = g.index;
    const e = world.elements;
    _nm.getNormalMatrix(world);
    const n = _nm.elements;
    // a see-through double-sided mesh drawn as back and front groups (GameEngine.splitTwoPassMaterials)
    // is one surface with its original material here
    const twoPass = obj.userData.zbTwoPass as THREE.Material | undefined;
    const mats = twoPass ? [twoPass] : Array.isArray(obj.material) ? obj.material : [obj.material];
    const groups = !twoPass && Array.isArray(obj.material) && g.groups.length ? g.groups : [{ start: 0, count: Infinity, materialIndex: 0 }];
    const total = index ? index.count : pos.count;
    const dStart = range ? range.start : g.drawRange.start;
    const dEnd = Math.min(total, range ? range.start + range.count : g.drawRange.start + g.drawRange.count);
    const P = posOverride, N = norOverride;
    const vx = new Float32Array(9);
    const nv = new Float32Array(9);
    const vid = [0, 0, 0];
    const seen = new Set<number>();

    for (const grp of groups) {
      const src = mats[grp.materialIndex ?? 0];
      if (!src) continue;
      const b = isTile ? this.tileBucket : this.bucketFor(src, obj);
      if (!b) continue;
      const useCol = Boolean(col && (src as any).vertexColors);
      if (useCol || tint) b.mat.vertexColors = true;
      let gs: GroundSet | undefined;
      let glowB: Bucket | null = null;
      if (this.glow && !isTile && hasWorldHook(src) && LUMA((src as THREE.MeshStandardMaterial).color) < 0.01) {
        glowB = this.glowBuckets.get(src) ?? null;
        if (!glowB) {
          const mat = b.mat.clone();
          mat.color.set(0x000000);
          mat.map = null;
          mat.emissive.set(0xffffff);
          mat.emissiveIntensity = 1;
          mat.emissiveMap = this.glow.tex;
          mat.vertexColors = false;
          glowB = { mat, pos: new FBuf(), nor: new FBuf(), uv: new FBuf(), col: new FBuf(), tris: 0, weight: 0, offset: b.offset };
          this.glowBuckets.set(src, glowB);
          this.extra.push(glowB);
        }
      }
      if (!glowB && !isTile && !tint && hasWorldHook(src)) {
        gs = this.ground.get(src);
        if (!gs) {
          gs = { src, objs: new Set(), tri: new FBuf(1 << 12), area: 0, fallback: b };
          this.ground.set(src, gs);
        }
      }
      const s = Math.max(dStart, grp.start), end = Math.min(dEnd, grp.start + grp.count);
      for (let k = s; k + 2 < end; k += 3) {
        // world positions
        for (let t = 0; t < 3; t++) {
          const vi = index ? index.getX(k + t) : k + t;
          let x: number, y: number, z: number;
          if (P) {
            x = P[vi * 3]; y = P[vi * 3 + 1]; z = P[vi * 3 + 2];
          } else {
            x = pos.getX(vi); y = pos.getY(vi); z = pos.getZ(vi);
          }
          vx[t * 3] = e[0] * x + e[4] * y + e[8] * z + e[12];
          vx[t * 3 + 1] = e[1] * x + e[5] * y + e[9] * z + e[13];
          vx[t * 3 + 2] = e[2] * x + e[6] * y + e[10] * z + e[14];
        }
        const cx = (vx[0] + vx[3] + vx[6]) / 3, cy = (vx[1] + vx[4] + vx[7]) / 3, cz = (vx[2] + vx[5] + vx[8]) / 3;
        if (!whole && !this.inRange(cx, cy, cz) && !this.bigTriNear(vx)) continue;
        if (isTile && this.tileClipped(cx, cy, cz)) continue;
        // Merged box kits repeat faces (shared walls, doubled panels). Coincident triangles make the
        // tracer flip between them pixel by pixel, so each position triple is kept once per mesh.
        const h = triKey(vx);
        if (seen.has(h)) continue;
        seen.add(h);
        b.pos.reserve(9);
        b.nor.reserve(9);
        b.uv.reserve(6);
        b.col.reserve(9);
        // geometric normal from the winding
        const ax = vx[3] - vx[0], ay = vx[4] - vx[1], az = vx[5] - vx[2];
        const bx = vx[6] - vx[0], by = vx[7] - vx[1], bz = vx[8] - vx[2];
        let fx = ay * bz - az * by, fy = az * bx - ax * bz, fz = ax * by - ay * bx;
        const fl = Math.hypot(fx, fy, fz);
        if (fl < 1e-12) continue; // degenerate
        fx /= fl; fy /= fl; fz /= fl;
        let sdot = 0;
        for (let t = 0; t < 3; t++) {
          const vi = index ? index.getX(k + t) : k + t;
          vid[t] = vi;
          let nx = fx, ny = fy, nz = fz;
          if (N) {
            nx = N[vi * 3]; ny = N[vi * 3 + 1]; nz = N[vi * 3 + 2];
          } else if (nor) {
            const ox = nor.getX(vi), oy = nor.getY(vi), oz = nor.getZ(vi);
            nx = n[0] * ox + n[3] * oy + n[6] * oz;
            ny = n[1] * ox + n[4] * oy + n[7] * oz;
            nz = n[2] * ox + n[5] * oy + n[8] * oz;
            const l = Math.hypot(nx, ny, nz) || 1;
            nx /= l; ny /= l; nz /= l;
          }
          nv[t * 3] = nx; nv[t * 3 + 1] = ny; nv[t * 3 + 2] = nz;
          sdot += nx * fx + ny * fy + nz * fz;
        }
        // Mirrored instances (negative scale) and inconsistent source winding leave the geometric
        // normal facing away from the shading normal: the tracer then offsets shadow rays into the
        // surface (stable "maze" self-shadowing). Re-wind so both agree.
        const order = sdot < 0 ? ORDER_FLIP : ORDER;
        if (glowB) {
          // Project into the frozen frame. Projection is not affine in world space, so big panes
          // are cut into ~1 m pieces with their own projected UVs; panes behind the camera keep the
          // plain material.
          const E = this.glow!.vp.elements;
          let ok = true;
          for (let t = 0; t < 3; t++) {
            const w = E[3] * vx[t * 3] + E[7] * vx[t * 3 + 1] + E[11] * vx[t * 3 + 2] + E[15];
            if (w < 0.2) ok = false;
          }
          if (ok) {
            const gb = glowB;
            const o0 = order[0], o1 = order[1], o2 = order[2];
            const A = [vx[o0 * 3], vx[o0 * 3 + 1], vx[o0 * 3 + 2]], B = [vx[o1 * 3], vx[o1 * 3 + 1], vx[o1 * 3 + 2]], C = [vx[o2 * 3], vx[o2 * 3 + 1], vx[o2 * 3 + 2]];
            const NA = [nv[o0 * 3], nv[o0 * 3 + 1], nv[o0 * 3 + 2]], NB = [nv[o1 * 3], nv[o1 * 3 + 1], nv[o1 * 3 + 2]], NC = [nv[o2 * 3], nv[o2 * 3 + 1], nv[o2 * 3 + 2]];
            const edge = Math.max(Math.hypot(B[0] - A[0], B[1] - A[1], B[2] - A[2]), Math.hypot(C[0] - B[0], C[1] - B[1], C[2] - B[2]), Math.hypot(A[0] - C[0], A[1] - C[1], A[2] - C[2]));
            const S = Math.min(8, Math.max(1, Math.ceil(edge / 1.0)));
            const put = (i: number, j: number) => {
              // barycentric grid point (i, j) of S
              const wb = i / S, wc = j / S, wa = 1 - wb - wc;
              const x = wa * A[0] + wb * B[0] + wc * C[0], y = wa * A[1] + wb * B[1] + wc * C[1], z = wa * A[2] + wb * B[2] + wc * C[2];
              let nx = wa * NA[0] + wb * NB[0] + wc * NC[0], ny = wa * NA[1] + wb * NB[1] + wc * NC[1], nz = wa * NA[2] + wb * NB[2] + wc * NC[2];
              const nl = Math.hypot(nx, ny, nz) || 1;
              nx /= nl; ny /= nl; nz /= nl;
              const w = E[3] * x + E[7] * y + E[11] * z + E[15];
              gb.pos.a[gb.pos.n++] = x + nx * gb.offset;
              gb.pos.a[gb.pos.n++] = y + ny * gb.offset;
              gb.pos.a[gb.pos.n++] = z + nz * gb.offset;
              gb.nor.a[gb.nor.n++] = nx; gb.nor.a[gb.nor.n++] = ny; gb.nor.a[gb.nor.n++] = nz;
              gb.uv.a[gb.uv.n++] = ((E[0] * x + E[4] * y + E[8] * z + E[12]) / w) * 0.5 + 0.5;
              gb.uv.a[gb.uv.n++] = ((E[1] * x + E[5] * y + E[9] * z + E[13]) / w) * 0.5 + 0.5;
              gb.col.a[gb.col.n++] = 1; gb.col.a[gb.col.n++] = 1; gb.col.a[gb.col.n++] = 1;
            };
            const tri = (a: [number, number], b2: [number, number], c: [number, number]) => {
              gb.pos.reserve(9); gb.nor.reserve(9); gb.uv.reserve(6); gb.col.reserve(9);
              put(a[0], a[1]); put(b2[0], b2[1]); put(c[0], c[1]);
              gb.tris++;
              this.tris++;
            };
            for (let i = 0; i < S; i++) {
              for (let j = 0; j < S - i; j++) {
                tri([i, j], [i + 1, j], [i, j + 1]);
                if (j < S - i - 1) tri([i + 1, j], [i + 1, j + 1], [i, j + 1]);
              }
            }
            const dx = cx - this.camPos.x, dy = cy - this.camPos.y, dz = cz - this.camPos.z;
            gb.weight += (0.5 * fl) / Math.max(1, dx * dx + dy * dy + dz * dz);
            continue;
          }
        }
        if (gs && Math.abs(fy) > 0.6) {
          // kept aside: baked top-down later (or returned to the plain bucket)
          gs.objs.add(obj);
          gs.area += 0.5 * fl;
          gs.tri.reserve(TRI_STRIDE);
          const T = gs.tri.a;
          let q = gs.tri.n;
          for (const t of order) {
            const nx = nv[t * 3], ny = nv[t * 3 + 1], nz = nv[t * 3 + 2];
            T[q++] = vx[t * 3] + nx * b.offset; T[q++] = vx[t * 3 + 1] + ny * b.offset; T[q++] = vx[t * 3 + 2] + nz * b.offset;
          }
          for (const t of order) {
            T[q++] = nv[t * 3]; T[q++] = nv[t * 3 + 1]; T[q++] = nv[t * 3 + 2];
          }
          for (const t of order) {
            const vi = vid[t];
            T[q++] = useCol ? col!.getX(vi) : 1; T[q++] = useCol ? col!.getY(vi) : 1; T[q++] = useCol ? col!.getZ(vi) : 1;
          }
          for (const t of order) {
            const vi = vid[t];
            T[q++] = uv ? uv.getX(vi) : 0; T[q++] = uv ? uv.getY(vi) : 0;
          }
          gs.tri.n = q;
          this.tris++;
          continue;
        }
        for (const t of order) {
          const vi = vid[t];
          const nx = nv[t * 3], ny = nv[t * 3 + 1], nz = nv[t * 3 + 2];
          const o = b.offset;
          b.pos.a[b.pos.n++] = vx[t * 3] + nx * o;
          b.pos.a[b.pos.n++] = vx[t * 3 + 1] + ny * o;
          b.pos.a[b.pos.n++] = vx[t * 3 + 2] + nz * o;
          b.nor.a[b.nor.n++] = nx;
          b.nor.a[b.nor.n++] = ny;
          b.nor.a[b.nor.n++] = nz;
          b.uv.a[b.uv.n++] = uv ? uv.getX(vi) : 0;
          b.uv.a[b.uv.n++] = uv ? uv.getY(vi) : 0;
          let r = 1, gg = 1, bb = 1;
          if (useCol) {
            r = col!.getX(vi); gg = col!.getY(vi); bb = col!.getZ(vi);
          }
          if (tint) {
            r *= tint.r; gg *= tint.g; bb *= tint.b;
          }
          b.col.a[b.col.n++] = r;
          b.col.a[b.col.n++] = gg;
          b.col.a[b.col.n++] = bb;
        }
        b.tris++;
        const dx = cx - this.camPos.x, dy = cy - this.camPos.y, dz = cz - this.camPos.z;
        b.weight += (0.5 * fl) / Math.max(1, dx * dx + dy * dy + dz * dz);
        this.tris++;
      }
    }
  }

  /**
   * A BatchedMesh draws whatever its onBeforeRender lists for a camera (survey trees pick their
   * near or far form per tree there). Ask it, through four 120-degree cameras at the eye covering
   * every direction, for the draws it would make, and take each listed instance with its matrix,
   * colour and geometry range.
   */
  addBatched(bm: THREE.BatchedMesh, renderer: THREE.WebGLRenderer, scene: THREE.Scene, eye: THREE.Vector3) {
    const b = bm as unknown as {
      _multiDrawStarts: Int32Array; _multiDrawCounts: Int32Array; _multiDrawCount: number;
      _indirectTexture: THREE.DataTexture; _colorsTexture: THREE.DataTexture | null;
    };
    const g = bm.geometry;
    const bpe = g.index ? (g.index.array as Uint16Array | Uint32Array).BYTES_PER_ELEMENT : 1;
    const draws = new Map<number, [number, number]>();
    const cam = new THREE.PerspectiveCamera(120, 1, 0.1, this.rFar + 20);
    for (let k = 0; k < 4; k++) {
      cam.position.copy(eye);
      cam.rotation.set(0, (k * Math.PI) / 2, 0);
      cam.updateMatrixWorld();
      cam.updateProjectionMatrix();
      bm.onBeforeRender(renderer, scene, cam, g, bm.material as THREE.Material, null as unknown as THREE.Group);
      const ids = b._indirectTexture.image.data as unknown as Uint32Array;
      for (let n = 0; n < b._multiDrawCount; n++) draws.set(ids[n], [b._multiDrawStarts[n] / bpe, b._multiDrawCounts[n]]);
    }
    const im = new THREE.Matrix4();
    const w = new THREE.Matrix4();
    const tint = b._colorsTexture ? new THREE.Color() : null;
    const sph = new THREE.Sphere();
    const box = new THREE.Box3();
    for (const [id, [start, count]] of draws) {
      bm.getMatrixAt(id, im);
      w.multiplyMatrices(bm.matrixWorld, im);
      // bounds of this instance's own vertex range
      box.makeEmpty();
      const P = g.attributes.position as THREE.BufferAttribute;
      const step = Math.max(1, Math.floor(count / 64));
      for (let v = start; v < start + count; v += step) box.expandByPoint(_v.fromBufferAttribute(P, g.index ? g.index.getX(v) : v));
      box.getBoundingSphere(sph).applyMatrix4(w);
      sph.radius += 0.5;
      const cls = this.classify(sph);
      if (!cls) continue;
      if (tint) bm.getColorAt(id, tint);
      this.addGeometry(bm as unknown as THREE.Mesh, g, w, cls === 2, tint, false, null, null, { start, count });
    }
    this.meshes++;
  }

  addMesh(o: THREE.Mesh, isTile: boolean) {
    const g = o.geometry;
    if (!g?.attributes?.position) return;
    restoreGeometry(g); // static blocks drop their vertex arrays after upload (gpuMemory.ts)
    if (!g.boundingSphere) g.computeBoundingSphere();
    const inst = o as THREE.InstancedMesh;
    if (inst.isInstancedMesh) {
      const im = new THREE.Matrix4();
      const w = new THREE.Matrix4();
      const tint = inst.instanceColor ? new THREE.Color() : null;
      for (let i = 0; i < inst.count; i++) {
        inst.getMatrixAt(i, im);
        w.multiplyMatrices(o.matrixWorld, im);
        if (w.elements[0] === 0 && w.elements[5] === 0 && w.elements[10] === 0) continue; // hidden (zero-scaled)
        _sph.copy(g.boundingSphere!).applyMatrix4(w);
        const cls = this.classify(_sph);
        if (!cls) continue;
        if (tint) inst.getColorAt(i, tint);
        this.addGeometry(o, g, w, cls === 2, tint, isTile);
      }
      this.meshes++;
      return;
    }
    _sph.copy(g.boundingSphere!).applyMatrix4(o.matrixWorld);
    const sk = o as THREE.SkinnedMesh;
    if (sk.isSkinnedMesh) {
      // the bind-pose sphere says nothing about where a walking rig is now
      // (computed into the mesh's own field, so the game's cached value is put back)
      const prev = sk.boundingSphere ? sk.boundingSphere.clone() : null;
      sk.computeBoundingSphere();
      _sph.copy(sk.boundingSphere!).applyMatrix4(o.matrixWorld);
      if (prev) sk.boundingSphere!.copy(prev);
      else (sk as any).boundingSphere = null;
    }
    const cls = this.classify(_sph);
    if (!cls) return;
    if (sk.isSkinnedMesh || (o.morphTargetInfluences && g.morphAttributes.position)) {
      // Bake the current pose: skinned positions, then smooth normals from the posed shape.
      if (sk.isSkinnedMesh) sk.skeleton?.update();
      const count = g.attributes.position.count;
      const P = new Float32Array(count * 3);
      for (let i = 0; i < count; i++) {
        o.getVertexPosition(i, _v);
        P[i * 3] = _v.x; P[i * 3 + 1] = _v.y; P[i * 3 + 2] = _v.z;
      }
      const tmp = new THREE.BufferGeometry();
      tmp.setAttribute('position', new THREE.BufferAttribute(P, 3));
      if (g.index) tmp.setIndex(g.index);
      tmp.computeVertexNormals();
      const N = tmp.attributes.normal.array as Float32Array;
      // normals are in mesh space: rotate them here so addGeometry can take them as-is
      _nm.getNormalMatrix(o.matrixWorld);
      for (let i = 0; i < count; i++) {
        _v.set(N[i * 3], N[i * 3 + 1], N[i * 3 + 2]).applyMatrix3(_nm).normalize();
        N[i * 3] = _v.x; N[i * 3 + 1] = _v.y; N[i * 3 + 2] = _v.z;
      }
      this.addGeometry(o, g, o.matrixWorld, cls === 2, null, isTile, P, N);
      tmp.dispose();
    } else {
      this.addGeometry(o, g, o.matrixWorld, cls === 2, null, isTile);
    }
    this.meshes++;
  }

  /**
   * Bake world-space-shaded ground (the paving / carriageway shader) from above with the game's own
   * material under a uniform white sky, which leaves its albedo: 24 m cells near the camera, 96 m
   * cells further out, one 512 px layer each. Planar UVs then map each cell's triangles onto it.
   */
  bakeGround(renderer: THREE.WebGLRenderer) {
    const sets = [...this.ground.values()].sort((a, b) => b.area - a.area);
    const baked = sets.filter((g) => g.area >= GROUND_MIN_AREA && g.tri.n > 0).slice(0, GROUND_MAX_MATS);
    for (const g of sets) if (!baked.includes(g)) this.pushTris(g.fallback, g.tri.a, 0, g.tri.n / TRI_STRIDE, null);
    if (!baked.length) return;
    const tmp = new THREE.Scene();
    const cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 1000);
    const og = renderer.getRenderTarget();
    const ogColor = renderer.getClearColor(new THREE.Color());
    const ogAlpha = renderer.getClearAlpha();
    const ogShadow = renderer.shadowMap.needsUpdate;
    const cx = this.camPos.x, cz = this.camPos.z;
    for (const g of baked) {
      const T = g.tri.a;
      const n = g.tri.n / TRI_STRIDE;
      // Cells: a quadtree over the reach, finer near the camera (a cell splits while the camera is
      // closer than a quarter of its size). A triangle joins every leaf its bounds touch (big ground quads
      // span many) and is clipped to each; leaves out of reach are left out, as the gather does
      // with small triangles.
      const cells = new Map<string, { x0: number; z0: number; size: number; idx: number[] }>();
      const dist = (x0: number, z0: number, size: number) => Math.hypot(Math.max(x0 - cx, 0, cx - x0 - size), Math.max(z0 - cz, 0, cz - z0 - size));
      const wantedCache = new Map<string, boolean>();
      const wanted = (key: string, x0: number, z0: number, size: number) => {
        let w = wantedCache.get(key);
        if (w !== undefined) return w;
        const d = dist(x0, z0, size);
        if (d < this.rNear) w = true;
        else if (d > this.rFar) w = false;
        else {
          _box.min.set(x0, -1e4, z0);
          _box.max.set(x0 + size, 1e4, z0 + size);
          w = this.frustum.intersectsBox(_box);
        }
        wantedCache.set(key, w);
        return w;
      };
      let yMax = -Infinity;
      const F = GROUND_FAR_CELL;
      let bx0 = 0, bx1 = 0, bz0 = 0, bz1 = 0;
      const visit = (x0: number, z0: number, size: number, i: number) => {
        if (x0 > bx1 || z0 > bz1 || x0 + size < bx0 || z0 + size < bz0) return;
        const key = `${x0},${z0},${size}`;
        if (!wanted(key, x0, z0, size)) return;
        if (size > GROUND_NEAR_CELL && dist(x0, z0, size) < size / 4) {
          const h = size / 2;
          visit(x0, z0, h, i); visit(x0 + h, z0, h, i); visit(x0, z0 + h, h, i); visit(x0 + h, z0 + h, h, i);
          return;
        }
        let c = cells.get(key);
        if (!c) cells.set(key, (c = { x0, z0, size, idx: [] }));
        c.idx.push(i);
      };
      for (let i = 0; i < n; i++) {
        const o = i * TRI_STRIDE;
        yMax = Math.max(yMax, T[o + 1], T[o + 4], T[o + 7]);
        bx0 = Math.max(Math.min(T[o], T[o + 3], T[o + 6]), cx - this.rFar);
        bx1 = Math.min(Math.max(T[o], T[o + 3], T[o + 6]), cx + this.rFar);
        bz0 = Math.max(Math.min(T[o + 2], T[o + 5], T[o + 8]), cz - this.rFar);
        bz1 = Math.min(Math.max(T[o + 2], T[o + 5], T[o + 8]), cz + this.rFar);
        if (bx0 > bx1 || bz0 > bz1) continue;
        for (let fx = Math.floor(bx0 / F) * F; fx <= bx1; fx += F) for (let fz = Math.floor(bz0 / F) * F; fz <= bz1; fz += F) visit(fx, fz, F, i);
      }
      // The game's material, its hook included, writing out the albedo it computes (no lighting).
      const src = g.src as THREE.MeshStandardMaterial;
      const bakeAA = { value: 1 };
      const albedo = src.clone();
      albedo.onBeforeCompile = (sh, r) => {
        src.onBeforeCompile(sh, r);
        // Screen-space antialiasing in the hook (fwidth-wide crack and sealant lines, as on the
        // weathered asphalt) would smear across a whole bake texel, tens of cm, and darken the
        // road: scale it down to what a viewer a few metres away sees.
        sh.uniforms.zbBakeAA = bakeAA;
        sh.fragmentShader = sh.fragmentShader
          .replace('void main() {', 'uniform float zbBakeAA;\nvoid main() {')
          .replace(/\bfwidth\s*\(/g, 'zbBakeAA * fwidth(')
          .replace('#include <opaque_fragment>', 'outgoingLight = diffuseColor.rgb;\n#include <opaque_fragment>');
      };
      albedo.customProgramCacheKey = () => 'zbPhotoAlbedo|' + src.customProgramCacheKey();
      albedo.side = THREE.DoubleSide;
      albedo.fog = false;
      // proxies sharing the game's geometry
      const proxies: THREE.Mesh[] = [];
      for (const o of g.objs) {
        const p = new THREE.Mesh(o.geometry, albedo);
        p.matrixAutoUpdate = false;
        p.matrix.copy(o.matrixWorld);
        p.matrixWorld.copy(o.matrixWorld);
        p.frustumCulled = false;
        tmp.add(p);
        proxies.push(p);
      }
      const base = this.matCache.get(g.src)!;
      for (const c of cells.values()) {
        // drawn at 2x: the tracer's copy into its 512 px layer then averages 2x2
        const rt = new THREE.WebGLRenderTarget(BAKE_RES, BAKE_RES, { colorSpace: THREE.SRGBColorSpace, depthBuffer: true, generateMipmaps: false, minFilter: THREE.LinearFilter });
        bakeAA.value = Math.min(1, 0.015 / (c.size / BAKE_RES));
        rt.texture.wrapS = rt.texture.wrapT = THREE.ClampToEdgeWrapping;
        // a texel of margin so bilinear lookups at the cell border stay inside the cell
        const m = c.size / BAKE_RES;
        cam.left = -c.size / 2 - m; cam.right = c.size / 2 + m; cam.top = c.size / 2 + m; cam.bottom = -c.size / 2 - m;
        cam.position.set(c.x0 + c.size / 2, yMax + 50, c.z0 + c.size / 2);
        cam.up.set(0, 0, -1);
        cam.lookAt(c.x0 + c.size / 2, 0, c.z0 + c.size / 2);
        cam.updateProjectionMatrix();
        cam.updateMatrixWorld();
        renderer.setRenderTarget(rt);
        renderer.setClearColor(0x000000, 0); // what the shader discards stays see-through
        renderer.clear();
        renderer.render(tmp, cam);
        owned.add(rt);
        const mat = base.clone();
        mat.map = rt.texture;
        mat.color.set(0xffffff);
        mat.vertexColors = false; // vertex colours are already in the bake
        mat.transparent = true;
        mat.alphaTest = 0.5;
        const bk: Bucket = { mat, pos: new FBuf(), nor: new FBuf(), uv: new FBuf(), col: new FBuf(), tris: 0, weight: 0, offset: 0 };
        const span = c.size + 2 * m;
        const u0 = c.x0 - m, v0 = c.z0 + c.size + m;
        this.pushTris(bk, T, 0, 0, { idx: c.idx, u: (x: number) => (x - u0) / span, v: (z: number) => (v0 - z) / span, cell: c });
        this.extra.push(bk);
        this.forced.add(rt.texture);
      }
      for (const p of proxies) tmp.remove(p);
      albedo.dispose();
    }
    renderer.setRenderTarget(og);
    renderer.setClearColor(ogColor, ogAlpha);
    renderer.shadowMap.needsUpdate = ogShadow;
  }

  /**
   * Append stored triangles to a bucket. With a cell, each triangle is clipped to the cell's square
   * (in x/z) and given planar UVs; otherwise triangles [from, to) are copied with their own UVs.
   */
  private pushTris(
    b: Bucket,
    T: Float32Array,
    from: number,
    to: number,
    planar: { idx: number[]; u: (x: number) => number; v: (z: number) => number; cell: { x0: number; z0: number; size: number } } | null
  ) {
    const emit = (P: number[], N: number[], C: number[], U: number[] | null = null) => {
      b.pos.reserve(9); b.nor.reserve(9); b.uv.reserve(6); b.col.reserve(9);
      for (let t = 0; t < 3; t++) {
        b.pos.a[b.pos.n++] = P[t * 3]; b.pos.a[b.pos.n++] = P[t * 3 + 1]; b.pos.a[b.pos.n++] = P[t * 3 + 2];
        b.nor.a[b.nor.n++] = N[t * 3]; b.nor.a[b.nor.n++] = N[t * 3 + 1]; b.nor.a[b.nor.n++] = N[t * 3 + 2];
        b.col.a[b.col.n++] = C[t * 3]; b.col.a[b.col.n++] = C[t * 3 + 1]; b.col.a[b.col.n++] = C[t * 3 + 2];
        b.uv.a[b.uv.n++] = planar ? planar.u(P[t * 3]) : U ? U[t * 2] : 0;
        b.uv.a[b.uv.n++] = planar ? planar.v(P[t * 3 + 2]) : U ? U[t * 2 + 1] : 0;
      }
      const ax = P[3] - P[0], ay = P[4] - P[1], az = P[5] - P[2], bx = P[6] - P[0], by = P[7] - P[1], bz = P[8] - P[2];
      const area = 0.5 * Math.hypot(ay * bz - az * by, az * bx - ax * bz, ax * by - ay * bx);
      const dx = (P[0] + P[3] + P[6]) / 3 - this.camPos.x, dy = (P[1] + P[4] + P[7]) / 3 - this.camPos.y, dz = (P[2] + P[5] + P[8]) / 3 - this.camPos.z;
      b.weight += area / Math.max(1, dx * dx + dy * dy + dz * dz);
      b.tris++;
    };
    const tri = (i: number) => {
      const o = i * TRI_STRIDE;
      return { P: Array.from(T.subarray(o, o + 9)), N: Array.from(T.subarray(o + 9, o + 18)), C: Array.from(T.subarray(o + 18, o + 27)), U: Array.from(T.subarray(o + 27, o + 33)) };
    };
    if (!planar) {
      for (let i = from; i < to; i++) {
        const t = tri(i);
        emit(t.P, t.N, t.C, t.U);
      }
      return;
    }
    const { x0, z0, size } = planar.cell;
    const x1 = x0 + size, z1 = z0 + size;
    for (const i of planar.idx) {
      const t = tri(i);
      const P = t.P;
      // whole triangle inside: no clipping
      const xs = [P[0], P[3], P[6]], zs = [P[2], P[5], P[8]];
      if (Math.min(...xs) >= x0 && Math.max(...xs) <= x1 && Math.min(...zs) >= z0 && Math.max(...zs) <= z1) {
        emit(P, t.N, t.C);
        continue;
      }
      // clip in barycentric space against the cell's four edges (Sutherland-Hodgman)
      let poly: number[][] = [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
      const X = (w: number[]) => w[0] * P[0] + w[1] * P[3] + w[2] * P[6];
      const Z = (w: number[]) => w[0] * P[2] + w[1] * P[5] + w[2] * P[8];
      const planes: ((w: number[]) => number)[] = [(w) => X(w) - x0, (w) => x1 - X(w), (w) => Z(w) - z0, (w) => z1 - Z(w)];
      for (const f of planes) {
        const out: number[][] = [];
        for (let k = 0; k < poly.length; k++) {
          const a = poly[k], c = poly[(k + 1) % poly.length];
          const fa = f(a), fc = f(c);
          if (fa >= 0) out.push(a);
          if (fa >= 0 !== fc >= 0) {
            const s = fa / (fa - fc);
            out.push([a[0] + (c[0] - a[0]) * s, a[1] + (c[1] - a[1]) * s, a[2] + (c[2] - a[2]) * s]);
          }
        }
        poly = out;
        if (poly.length < 3) break;
      }
      if (poly.length < 3) continue;
      const at = (w: number[], A: number[]) => [0, 1, 2].map((k) => w[0] * A[k] + w[1] * A[3 + k] + w[2] * A[6 + k]);
      for (let k = 1; k + 1 < poly.length; k++) {
        const ws = [poly[0], poly[k], poly[k + 1]];
        emit(ws.flatMap((w) => at(w, P)), ws.flatMap((w) => at(w, t.N)), ws.flatMap((w) => at(w, t.C)));
      }
    }
  }

  build(maxTex = MAX_TEX): GatherResult {
    const t0 = performance.now();
    const scene = new THREE.Scene();
    const all = [...this.buckets.values(), ...this.extra];
    if (this.tileBucket) all.push(this.tileBucket);
    // Texture budget: the most used textures win a layer; the rest fall back to material colour.
    const use = new Map<THREE.Texture, number>();
    const SLOTS = ['map', 'alphaMap', 'emissiveMap'] as const;
    for (const b of all) {
      if (!b.tris) continue;
      for (const k of SLOTS) {
        const t = b.mat[k];
        if (!t) continue;
        const img = t.image as any;
        if (!img || (img.width ?? img.videoWidth ?? 0) === 0 || (t as any).isCompressedArrayTexture || (t as any).isDataArrayTexture || (t as any).isData3DTexture) {
          b.mat[k] = null;
          continue;
        }
        use.set(t, (use.get(t) ?? 0) + b.weight * (k === 'map' ? 4 : 1));
      }
    }
    if (this.glow && [...this.glowBuckets.values()].some((b) => b.tris)) this.forced.add(this.glow.tex);
    for (const t of this.forced) use.delete(t);
    const keep = new Set([...this.forced, ...[...use.entries()].sort((a, b) => b[1] - a[1]).slice(0, Math.max(0, maxTex - this.forced.size)).map((e) => e[0])]);
    let dropped = 0;
    const fallbacks: [Bucket, (typeof SLOTS)[number], THREE.Vector4 | null][] = [];
    for (const b of all) {
      for (const k of SLOTS) {
        const t = b.mat[k];
        if (t && !keep.has(t)) {
          b.mat[k] = null;
          fallbacks.push([b, k, texAverage(t)]);
          dropped++;
        }
      }
      if (b.mat.map === null && b.mat.emissiveMap === null && b.mat.alphaMap === null) b.mat.transparent = b.mat.opacity < 0.999;
    }
    for (const [b, k, avg] of fallbacks) {
      // a dropped colour map leaves its average colour behind
      if (!avg) continue;
      const c = new THREE.Color(avg.x, avg.y, avg.z);
      if (k === 'map') b.mat.color.multiply(c);
      else if (k === 'emissiveMap') b.mat.emissive.multiply(c);
    }
    for (const b of all) {
      if (!b.tris) continue;
      const geo = new THREE.BufferGeometry();
      const count = b.pos.n / 3;
      geo.setAttribute('position', new THREE.BufferAttribute(b.pos.view(), 3));
      geo.setAttribute('normal', new THREE.BufferAttribute(b.nor.view(), 3));
      geo.setAttribute('uv', new THREE.BufferAttribute(b.uv.view(), 2));
      geo.setAttribute('color', new THREE.BufferAttribute(b.col.view(), 3));
      // supplied up front so the tracer's generator does not compute them (slow on 1M triangles)
      geo.setAttribute('tangent', new THREE.BufferAttribute(new Float32Array(count * 4), 4));
      geo.setAttribute('uv2', new THREE.BufferAttribute(new Float32Array(count * 2), 2));
      const idx = new Uint32Array(count);
      for (let i = 0; i < count; i++) idx[i] = i;
      geo.setIndex(new THREE.BufferAttribute(idx, 1));
      const mesh = new THREE.Mesh(geo, b.mat);
      mesh.matrixAutoUpdate = false;
      scene.add(mesh);
    }
    return { scene, tris: this.tris, meshes: this.meshes, textures: keep.size, dropped, ms: performance.now() - t0 };
  }
}

// ---------------------------------------------------------------------------------------------
// Environment: the game's processed HDRI plus a real sun disc
// ---------------------------------------------------------------------------------------------

let hdrCache: { data: Float32Array; width: number; height: number } | null = null;

async function loadSkyHdr(): Promise<{ data: Float32Array; width: number; height: number }> {
  if (hdrCache) return hdrCache;
  const loader = new RGBELoader();
  loader.setDataType(THREE.FloatType);
  const hdr = await loader.loadAsync(DAY_HDRI_URL);
  const img = hdr.image as { data: Float32Array; width: number; height: number };
  hdrCache = { data: img.data, width: img.width, height: img.height };
  hdr.dispose();
  return hdrCache;
}

/**
 * Equirect environment (rows top = zenith, flipY) from RenderPipeline's own lighting map
 * (processDayHdr): HDRI turned so its sun sits behind the game's sun, sun clamped, warm sunlit
 * ground below the horizon. Upsampled 2x and given a physically sized sun disc whose
 * irradiance equals the game's directional light, so sun shadows come out soft and correct.
 */
function buildEnvironment(
  src: { data: Float32Array; width: number; height: number },
  sunDir: THREE.Vector3,
  sunIrradiance: THREE.Color,
  envIntensity: number,
  sunRadiusDeg: number,
  hemi: { sky: THREE.Color; ground: THREE.Color } | null = null
): THREE.DataTexture {
  const { width: W0, height: H0, data } = src;
  // the same processed sky the game lights with (rotation, elevation remap, tint, sunlit ground)
  const proc = processDayHdr(data, W0, H0);
  const base = new Float32Array(W0 * H0 * 3);
  for (let y = 0; y < H0; y++) {
    const el = 0.5 - (y + 0.5) / H0;
    for (let x = 0; x < W0; x++) {
      const si = (y * W0 + x) * 4;
      const di = (y * W0 + x) * 3;
      let r = proc[si], g = proc[si + 1], b = proc[si + 2];
      if (hemi) {
        // the game's hemisphere fill light, as sky radiance (already divided by the env intensity)
        const t = Math.min(1, Math.max(0, (el + 0.03) / 0.06));
        r += hemi.ground.r + (hemi.sky.r - hemi.ground.r) * t;
        g += hemi.ground.g + (hemi.sky.g - hemi.ground.g) * t;
        b += hemi.ground.b + (hemi.sky.b - hemi.ground.b) * t;
      }
      base[di] = r; base[di + 1] = g; base[di + 2] = b;
    }
  }
  // 2x bilinear upsample (wrapping in x) so the sun disc is round rather than a few blocks.
  const W = W0 * 2, H = H0 * 2;
  const out = new Float32Array(W * H * 4);
  for (let y = 0; y < H; y++) {
    const fy = Math.min(H0 - 1, Math.max(0, (y + 0.5) / 2 - 0.5));
    const y0 = Math.floor(fy), y1 = Math.min(H0 - 1, y0 + 1), ty = fy - y0;
    for (let x = 0; x < W; x++) {
      const fx = (x + 0.5) / 2 - 0.5;
      const xf = Math.floor(fx), tx = fx - xf;
      const x0 = (xf + W0) % W0, x1 = (xf + 1) % W0;
      const o = (y * W + x) * 4;
      for (let c = 0; c < 3; c++) {
        const a = base[(y0 * W0 + x0) * 3 + c] * (1 - tx) + base[(y0 * W0 + x1) * 3 + c] * tx;
        const b = base[(y1 * W0 + x0) * 3 + c] * (1 - tx) + base[(y1 * W0 + x1) * 3 + c] * tx;
        out[o + c] = a * (1 - ty) + b * ty;
      }
      out[o + 3] = 1;
    }
  }
  // Sun disc, antialiased by 4x4 supersampling around it.
  const rad = (sunRadiusDeg * Math.PI) / 180;
  const cosR = Math.cos(rad);
  const sd = sunDir.clone().normalize();
  const sunEl = Math.asin(sd.y), sunAz = Math.atan2(sd.z, sd.x);
  const cy = (0.5 - sunEl / Math.PI) * H - 0.5;
  const cxp = ((sunAz / (Math.PI * 2) + 0.5) * W) - 0.5;
  const span = Math.ceil((rad / Math.PI) * H) + 2;
  const spanX = Math.ceil(span / Math.max(0.05, Math.cos(sunEl))) + 2;
  const cover: { i: number; w: number }[] = [];
  let omega = 0;
  const SS = 4;
  for (let y = Math.floor(cy - span); y <= Math.ceil(cy + span); y++) {
    if (y < 0 || y >= H) continue;
    for (let xx = Math.floor(cxp - spanX); xx <= Math.ceil(cxp + spanX); xx++) {
      const x = ((xx % W) + W) % W;
      let hit = 0;
      let sa = 0;
      for (let sy = 0; sy < SS; sy++) for (let sx = 0; sx < SS; sx++) {
        const u = (x + (sx + 0.5) / SS) / W, v = (y + (sy + 0.5) / SS) / H;
        const el = Math.PI / 2 - v * Math.PI;
        const az = (u - 0.5) * Math.PI * 2;
        const dx = Math.cos(el) * Math.cos(az), dy = Math.sin(el), dz = Math.cos(el) * Math.sin(az);
        if (dx * sd.x + dy * sd.y + dz * sd.z >= cosR) hit++;
        sa += Math.cos(el);
      }
      if (!hit) continue;
      const pixOmega = ((Math.PI * 2) / W) * (Math.PI / H) * (sa / (SS * SS));
      const w = hit / (SS * SS);
      omega += w * pixOmega;
      cover.push({ i: (y * W + x) * 4, w });
    }
  }
  if (omega > 0) {
    const s = 1 / (omega * Math.max(1e-3, envIntensity));
    for (const { i, w } of cover) {
      out[i] += sunIrradiance.r * s * w;
      out[i + 1] += sunIrradiance.g * s * w;
      out[i + 2] += sunIrradiance.b * s * w;
    }
  }
  const tex = new THREE.DataTexture(out, W, H, THREE.RGBAFormat, THREE.FloatType);
  tex.mapping = THREE.EquirectangularReflectionMapping;
  tex.flipY = true; // rows run zenith -> nadir, like the loaded HDR
  tex.minFilter = THREE.LinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.generateMipmaps = false;
  tex.needsUpdate = true;
  return tex;
}

function nightEnvironment(top: THREE.Color, bottom: THREE.Color): THREE.DataTexture {
  const W = 64, H = 32;
  const out = new Float32Array(W * H * 4);
  for (let y = 0; y < H; y++) {
    const t = Math.min(1, Math.max(0, 1 - y / (H / 2)));
    for (let x = 0; x < W; x++) {
      const o = (y * W + x) * 4;
      out[o] = bottom.r + (top.r - bottom.r) * t;
      out[o + 1] = bottom.g + (top.g - bottom.g) * t;
      out[o + 2] = bottom.b + (top.b - bottom.b) * t;
      out[o + 3] = 1;
    }
  }
  const tex = new THREE.DataTexture(out, W, H, THREE.RGBAFormat, THREE.FloatType);
  tex.mapping = THREE.EquirectangularReflectionMapping;
  tex.flipY = true;
  tex.minFilter = THREE.LinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.needsUpdate = true;
  return tex;
}

// ---------------------------------------------------------------------------------------------
// Display passes
// ---------------------------------------------------------------------------------------------

/** Traced HDR -> display: exposure, the game's tone curve, sRGB. Straight alpha kept. */
function makeToneMaterial() {
  return new THREE.ShaderMaterial({
    toneMapped: false,
    depthTest: false,
    depthWrite: false,
    blending: THREE.NoBlending,
    defines: { TONE_NEUTRAL: 1 },
    uniforms: { map: { value: null as THREE.Texture | null }, tAlbedo: { value: null as THREE.Texture | null }, uExposure: { value: 1 } },
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
    fragmentShader: /* glsl */ `
      uniform sampler2D map, tAlbedo; uniform float uExposure; varying vec2 vUv;
      ${DEMOD_GLSL}
      vec3 neutralTM(vec3 color) {
        const float StartCompression = 0.8 - 0.04;
        const float Desaturation = 0.15;
        float x = min(color.r, min(color.g, color.b));
        float offset = x < 0.08 ? x - 6.25 * x * x : 0.04;
        color -= offset;
        float peak = max(color.r, max(color.g, color.b));
        if (peak < StartCompression) return color;
        float d = 1.0 - StartCompression;
        float newPeak = 1.0 - d * d / (peak + d - StartCompression);
        color *= newPeak / peak;
        float g = 1.0 - 1.0 / (Desaturation * (peak - newPeak) + 1.0);
        return mix(color, vec3(newPeak), g);
      }
      vec3 acesTM(vec3 x) { x *= 0.6; return clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), 0.0, 1.0); }
      vec3 srgb(vec3 c) { c = clamp(c, 0.0, 1.0); return mix(c * 12.92, 1.055 * pow(c, vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c)); }
      void main() {
        vec4 t = texture2D(map, vUv); // filtered irradiance (albedo divided out)
        float a = clamp(t.a, 0.0, 1.0);
        vec3 c = max(t.rgb, 0.0) * demodAlbedo(texture2D(tAlbedo, vUv)) * uExposure;
      #if TONE_NEUTRAL
        c = neutralTM(c);
      #else
        c = acesTM(c);
      #endif
        gl_FragColor = vec4(srgb(c), a);
      }`,
  });
}

/**
 * Denoiser: the traced image is divided by a raster albedo buffer (textures out), the remaining
 * lighting is smoothed by an edge-aware a-trous wavelet filter guided by normals and depth, and the
 * albedo is multiplied back in. Textures and silhouettes stay sharp at a few dozen samples while
 * the sampling noise in the lighting goes.
 */
const DEMOD_GLSL = /* glsl */ `
  // albedo used to (de)modulate: opaque surfaces with some albedo; glass, cut-out edges, emitters keep 1
  vec3 demodAlbedo(vec4 g) {
    return (g.a > 0.9 && max(g.r, max(g.g, g.b)) > 0.02) ? max(g.rgb, vec3(0.02)) : vec3(1.0);
  }`;
const FSQ_VS = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';

function makeDemodMaterial() {
  return new THREE.ShaderMaterial({
    toneMapped: false, depthTest: false, depthWrite: false, blending: THREE.NoBlending,
    uniforms: { tTrace: { value: null as THREE.Texture | null }, tAlbedo: { value: null as THREE.Texture | null }, uFirefly: { value: 1.5 } },
    vertexShader: FSQ_VS,
    fragmentShader: /* glsl */ `
      uniform sampler2D tTrace, tAlbedo; uniform float uFirefly; varying vec2 vUv;
      ${DEMOD_GLSL}
      vec3 radiance(ivec2 p) { vec4 t = texelFetch(tTrace, p, 0); return max(t.rgb, 0.0) / max(t.a, 1e-4); }
      void main() {
        ivec2 p = ivec2(gl_FragCoord.xy);
        vec4 t = texelFetch(tTrace, p, 0);
        vec3 c = radiance(p);
        // firefly clamp: no pixel may outshine its brightest neighbour by more than uFirefly
        float m = 0.0;
        for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
          if (x == 0 && y == 0) continue;
          m = max(m, dot(radiance(p + ivec2(x, y)), vec3(0.2126, 0.7152, 0.0722)));
        }
        float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
        float cap = m * uFirefly + 0.02;
        if (l > cap) c *= cap / l;
        gl_FragColor = vec4(c / demodAlbedo(texture2D(tAlbedo, vUv)), clamp(t.a, 0.0, 1.0));
      }`,
  });
}

function makeAtrousMaterial() {
  return new THREE.ShaderMaterial({
    toneMapped: false, depthTest: false, depthWrite: false, blending: THREE.NoBlending,
    uniforms: {
      tIrr: { value: null as THREE.Texture | null },
      tNormal: { value: null as THREE.Texture | null },
      uTexel: { value: new THREE.Vector2() },
      uStep: { value: 1 },
      uSigL: { value: 1 },
    },
    vertexShader: FSQ_VS,
    fragmentShader: /* glsl */ `
      uniform sampler2D tIrr, tNormal; uniform vec2 uTexel; uniform float uStep, uSigL; varying vec2 vUv;
      float lum(vec3 c) { return dot(c, vec3(0.2126, 0.7152, 0.0722)); }
      void main() {
        vec4 c = texture2D(tIrr, vUv);
        vec4 g = texture2D(tNormal, vUv);
        if (c.a <= 0.0 || g.a <= 0.0) { gl_FragColor = c; return; }
        vec3 n = normalize(g.xyz);
        float lp = lum(c.rgb);
        vec3 sum = vec3(0.0);
        float wsum = 0.0;
        for (int y = -2; y <= 2; y++) {
          for (int x = -2; x <= 2; x++) {
            vec2 uv = vUv + vec2(float(x), float(y)) * uStep * uTexel;
            vec4 cq = texture2D(tIrr, uv);
            vec4 gq = texture2D(tNormal, uv);
            if (cq.a <= 0.0 || gq.a <= 0.0) continue;
            float kx = x == 0 ? 0.375 : (abs(x) == 1 ? 0.25 : 0.0625);
            float ky = y == 0 ? 0.375 : (abs(y) == 1 ? 0.25 : 0.0625);
            float wn = pow(max(0.0, dot(n, normalize(gq.xyz))), 48.0);
            float wz = exp(-abs(g.w - gq.w) / (0.012 * g.w * uStep + 0.01));
            float wl = exp(-abs(lp - lum(cq.rgb)) / (uSigL * (lp + 0.05)));
            float w = kx * ky * wn * wz * wl;
            sum += cq.rgb * w;
            wsum += w;
          }
        }
        gl_FragColor = vec4(wsum > 0.0 ? sum / wsum : c.rgb, c.a);
      }`,
  });
}

/** G-buffer: view-space normal (xyz) and view depth (w); alpha 0 where nothing was drawn. */
function makeNormalDepthMaterial(map: THREE.Texture | null, alphaTest: number) {
  return new THREE.ShaderMaterial({
    side: THREE.DoubleSide,
    toneMapped: false,
    defines: map ? { USE_CUTOUT: 1 } : {},
    uniforms: { map: { value: map }, uAlphaTest: { value: alphaTest } },
    vertexShader: /* glsl */ `
      varying vec3 vN; varying float vZ; varying vec2 vUv;
      void main() {
        vUv = uv;
        vN = normalize(normalMatrix * normal);
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        vZ = -mv.z;
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: /* glsl */ `
      uniform sampler2D map; uniform float uAlphaTest; varying vec3 vN; varying float vZ; varying vec2 vUv;
      void main() {
      #ifdef USE_CUTOUT
        if (texture2D(map, vUv).a < uAlphaTest) discard;
      #endif
        vec3 n = normalize(vN) * (gl_FrontFacing ? 1.0 : -1.0);
        gl_FragColor = vec4(n, vZ);
      }`,
  });
}

/** Denoised traced image over the frozen game frame, with the game's camera grade. */
function makeCompositeMaterial() {
  return new THREE.ShaderMaterial({
    toneMapped: false,
    depthTest: false,
    depthWrite: false,
    blending: THREE.NoBlending,
    uniforms: {
      tTrace: { value: null as THREE.Texture | null },
      tFrame: { value: null as THREE.Texture | null },
      uMix: { value: 0 },
      uContrast: { value: 0.12 },
      uSat: { value: 1.03 },
      uWarm: { value: 1.0 },
      uVignette: { value: 0.08 },
      uSharpen: { value: 0.32 },
      uTexel: { value: new THREE.Vector2(1 / 1280, 1 / 800) },
    },
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
    fragmentShader: /* glsl */ `
      uniform sampler2D tTrace, tFrame; uniform float uMix, uContrast, uSat, uWarm, uVignette, uSharpen; uniform vec2 uTexel; varying vec2 vUv;
      void main() {
        vec3 frame = texture2D(tFrame, vUv).rgb;
        vec4 t = texture2D(tTrace, vUv); // display-referred, straight alpha = traced coverage
        vec3 c = clamp(t.rgb, 0.0, 1.0);
        // the game's in-camera sharpening (the traced image is upscaled and filtered)
        vec3 n = texture2D(tTrace, vUv + vec2(uTexel.x, 0.0)).rgb + texture2D(tTrace, vUv - vec2(uTexel.x, 0.0)).rgb
               + texture2D(tTrace, vUv + vec2(0.0, uTexel.y)).rgb + texture2D(tTrace, vUv - vec2(0.0, uTexel.y)).rgb;
        c = clamp(c + clamp((c - n * 0.25) * uSharpen * 1.5, -0.06, 0.06), 0.0, 1.0);
        float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
        vec3 s = c * c * (3.0 - 2.0 * c);
        c = mix(c, s, uContrast);
        vec3 tone = mix(vec3(1.0), vec3(1.022, 1.0, 0.968), smoothstep(0.35, 0.95, l));
        c *= mix(vec3(1.0), tone, uWarm);
        c = mix(vec3(dot(c, vec3(0.2126, 0.7152, 0.0722))), c, uSat);
        vec2 d = vUv - 0.5;
        c *= 1.0 - uVignette * smoothstep(0.18, 0.62, length(d * vec2(1.0, 0.82)));
        // sky and anything beyond reach come from the game frame
        vec3 outc = mix(frame, c, clamp(t.a, 0.0, 1.0));
        gl_FragColor = vec4(mix(frame, outc, uMix), 1.0);
      }`,
  });
}

// ---------------------------------------------------------------------------------------------
// Photo mode
// ---------------------------------------------------------------------------------------------

export class PhotoMode {
  active = false;
  phase: Phase = 'idle';
  /** Stats of the last build, for the overlay and for testing. */
  stats = { tris: 0, meshes: 0, textures: 0, droppedTex: 0, gatherMs: 0, bvhMs: 0, compileMs: 0, totalMs: 0, samples: 0, sps: 0, scale: 1 };

  private host: PhotoHost;
  private token = 0;
  private ui: HTMLDivElement | null = null;
  private uiText: HTMLSpanElement | null = null;
  private uiBar: HTMLDivElement | null = null;
  private pt: any = null;
  private worker: any = null;
  private ptScene: THREE.Scene | null = null;
  private ptCamera: THREE.PerspectiveCamera | null = null;
  private envTex: THREE.DataTexture | null = null;
  private frameTex: THREE.FramebufferTexture | null = null;
  private glowRT: THREE.WebGLRenderTarget | null = null;
  private ldrRT: THREE.WebGLRenderTarget | null = null;
  private irrRT: [THREE.WebGLRenderTarget, THREE.WebGLRenderTarget] | null = null;
  private gAlbedo: THREE.WebGLRenderTarget | null = null;
  private gNormal: THREE.WebGLRenderTarget | null = null;
  private toneQuad: FullScreenQuad | null = null;
  private demodQuad: FullScreenQuad | null = null;
  private atrousQuad: FullScreenQuad | null = null;
  private compQuad: FullScreenQuad | null = null;
  private canvasStyle = '';
  private tracingSince = 0;
  private callsPerFrame = 1;
  private lastFrameAt = 0;
  private compileStart = 0;
  private get rNear() {
    return this.opts.rNear ?? R_NEAR;
  }
  private opts: { bounces?: number; noTiles?: boolean; tiles?: number; scale?: number; sunRadius?: number; noDenoise?: boolean; maxTex?: number; rNear?: number; rFar?: number; strategy?: number } = {};

  constructor(host: PhotoHost) {
    this.host = host;
  }

  /** Enter photo mode: freeze the view and start building the traced scene. */
  async enter() {
    if (this.active) return;
    this.active = true;
    const token = ++this.token;
    const { renderer, camera } = this.host;
    // Tuning overrides for testing, e.g. window.__photoOpts = { bounces: 3, noTiles: true }.
    this.opts = (window as any).__photoOpts ?? {};
    const t0 = performance.now();
    this.phase = 'building';
    this.showUi();
    this.setStatus('Photo mode · preparing', 0.02);

    // Freeze the game frame exactly as it was drawn: it supplies the sky and the far city.
    const size = renderer.getDrawingBufferSize(new THREE.Vector2());
    this.host.renderFrame();
    this.frameTex = new THREE.FramebufferTexture(size.x, size.y);
    renderer.copyFramebufferToTexture(this.frameTex);
    this.ptCamera = camera.clone();
    this.ptCamera.updateMatrixWorld();
    this.makeGlow(size);
    this.raiseCanvas();
    this.drawComposite(0);

    try {
      await nextFrame();
      if (token !== this.token) return;
      const night = this.host.night();

      // 1. Gather the scene near the camera.
      this.setStatus('Photo mode · gathering the street', 0.06);
      await nextFrame();
      const rFar = this.opts.rFar ?? R_FAR;
      let g = this.gather(rFar);
      if (g.tris > MAX_TRIS) g = this.gather(Math.max(this.rNear + 10, rFar * Math.sqrt(MAX_TRIS / g.tris)));
      g.bakeGround(renderer);
      const res = g.build(this.opts.maxTex ?? MAX_TEX);
      dropRestored(); // the traced scene has its own copies now
      if (token !== this.token) return disposeScene(res.scene);
      this.ptScene = res.scene;
      Object.assign(this.stats, { tris: res.tris, meshes: res.meshes, textures: res.textures, droppedTex: res.dropped, gatherMs: Math.round(performance.now() - t0) });

      // 2. Lighting: the game's sky, sun and exposure.
      this.setStatus('Photo mode · lighting', 0.15);
      const sun = this.host.sun;
      const sunDir = sun.position.clone().sub(sun.target.position).normalize();
      const envIntensity = this.host.scene.environmentIntensity ?? 1;
      if (night) {
        // The game's night fill is a hemisphere light (the tracer has none): as sky radiance it is
        // colour * intensity / pi above and the ground colour below. The moon comes in as a light.
        const h = this.hemisphere(envIntensity) ?? { sky: new THREE.Color(0.02, 0.03, 0.06), ground: new THREE.Color(0.01, 0.01, 0.01) };
        this.envTex = nightEnvironment(h.sky, h.ground);
      } else {
        const hdr = await loadSkyHdr();
        if (token !== this.token) return;
        const irr = sun.color.clone().multiplyScalar(sun.visible ? sun.intensity : 0);
        this.envTex = buildEnvironment(hdr, sunDir, irr, envIntensity, this.opts.sunRadius ?? SUN_RADIUS_DEG, this.hemisphere(envIntensity));
      }
      this.ptScene.environment = this.envTex;
      this.ptScene.environmentIntensity = envIntensity;
      this.ptScene.background = null; // transparent: the game frame shows through
      if (night) this.addLights(this.ptScene);
      const extra = this.host.extraLights?.(this.host.camera.position, R_FAR) ?? [];
      if (extra.length) this.ptScene.add(...extra);

      // 3. Tracer + BVH (in a worker, so the page stays responsive).
      const pt = new WebGLPathTracer(renderer);
      this.pt = pt;
      pt.renderToCanvas = false;
      pt.rasterizeScene = false;
      pt.renderDelay = 0;
      pt.minSamples = 1;
      pt.fadeDuration = 0;
      pt.dynamicLowRes = false;
      pt.bounces = this.opts.bounces ?? 3;
      pt.transmissiveBounces = 4;
      pt.filterGlossyFactor = 1.0; // regularise glossy bounces: far fewer fireflies off metal and glass
      pt.multipleImportanceSampling = true;
      // The default stratified sampler reuses a short list of strata, which on this scene leaves a
      // fixed pixel pattern (a "maze") that stops converging. Plain PCG noise converges cleanly.
      (pt as any)._pathTracer.material.setDefine('RANDOM_TYPE', 0);
      pt.textureSize.set(TEX_SIZE, TEX_SIZE);
      pt.tiles.set(this.opts.tiles ?? 2, this.opts.tiles ?? 2);
      const px = size.x * size.y;
      pt.renderScale = this.opts.scale ?? Math.min(1, Math.sqrt(MAX_PIXELS / px));
      this.stats.scale = pt.renderScale;
      // CENTER splits build ~3x faster than SAH here and trace about as fast.
      (pt as any)._generator.bvhOptions = { strategy: this.opts.strategy ?? CENTER };
      this.worker = new GenerateMeshBVHWorker();
      pt.setBVHWorker(this.worker);
      // The tracer resets texture transforms while copying textures into its array: keep the
      // game's own settings and put them back afterwards.
      const texState = new Map<THREE.Texture, { auto: boolean; m: THREE.Matrix3 }>();
      this.ptScene.traverse((o) => {
        const mat = (o as THREE.Mesh).material as THREE.MeshStandardMaterial | undefined;
        if (!mat) return;
        for (const t of [mat.map, mat.alphaMap, mat.emissiveMap]) if (t && !texState.has(t)) texState.set(t, { auto: t.matrixAutoUpdate, m: t.matrix.clone() });
      });
      const restoreTex = () => texState.forEach((s, t) => {
        t.matrixAutoUpdate = s.auto;
        t.matrix.copy(s.m);
      });
      const tb = performance.now();
      this.setStatus('Photo mode · building BVH', 0.2);
      await pt.setSceneAsync(this.ptScene, this.ptCamera, {
        onProgress: (p: number) => {
          if (token === this.token) this.setStatus(`Photo mode · building BVH ${Math.round(p * 100)}%`, 0.2 + p * 0.7);
        },
      });
      restoreTex();
      if (token !== this.token) return;
      this.stats.bvhMs = Math.round(performance.now() - tb);
      // 4. Display passes and the denoiser's guide buffers (the camera is frozen: drawn once).
      const w = Math.floor(size.x * pt.renderScale), h = Math.floor(size.y * pt.renderScale);
      const rtOpts = { type: THREE.HalfFloatType, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false };
      this.ldrRT = new THREE.WebGLRenderTarget(w, h, rtOpts);
      this.irrRT = [new THREE.WebGLRenderTarget(w, h, rtOpts), new THREE.WebGLRenderTarget(w, h, rtOpts)];
      this.renderGBuffer(w * 2, h * 2);
      // The scene copy has been merged into the tracer's own buffers: drop it.
      disposeScene(this.ptScene, false);
      // The bakes now live in the tracer's texture array and the guide buffers: free the originals.
      owned.forEach((t) => t.dispose());
      owned.clear();
      const tone = makeToneMaterial();
      tone.defines.TONE_NEUTRAL = renderer.toneMapping === THREE.ACESFilmicToneMapping ? 0 : 1;
      tone.uniforms.tAlbedo.value = this.gAlbedo!.texture;
      this.toneQuad = new FullScreenQuad(tone);
      const demod = makeDemodMaterial();
      demod.uniforms.tAlbedo.value = this.gAlbedo!.texture;
      this.demodQuad = new FullScreenQuad(demod);
      const atrous = makeAtrousMaterial();
      atrous.uniforms.tNormal.value = this.gNormal!.texture;
      atrous.uniforms.uTexel.value.set(1 / w, 1 / h);
      this.atrousQuad = new FullScreenQuad(atrous);
      this.compileStart = performance.now();
      this.phase = 'tracing';
      this.tracingSince = performance.now();
      this.callsPerFrame = 1;
      this.setStatus('Photo mode · compiling', 0.95);
      this.stats.totalMs = Math.round(performance.now() - t0);
      console.info('[photo] traced scene', JSON.stringify(this.stats));
    } catch (err) {
      console.warn('photo mode failed', err);
      if (token === this.token) this.exit();
    }
  }

  /** The frozen frame back to scene radiance (sRGB decoded, exposure undone) for projected panes. */
  private makeGlow(size: THREE.Vector2) {
    const renderer = this.host.renderer;
    this.glowRT = new THREE.WebGLRenderTarget(Math.ceil(size.x / 2), Math.ceil(size.y / 2), { type: THREE.HalfFloatType, depthBuffer: false });
    const q = new FullScreenQuad(
      new THREE.ShaderMaterial({
        toneMapped: false, depthTest: false, depthWrite: false, blending: THREE.NoBlending,
        uniforms: { map: { value: this.frameTex }, uInvExposure: { value: 1 / Math.max(1e-3, renderer.toneMappingExposure) } },
        vertexShader: FSQ_VS,
        fragmentShader: /* glsl */ `
          uniform sampler2D map; uniform float uInvExposure; varying vec2 vUv;
          void main() {
            vec3 c = texture2D(map, vUv).rgb;
            c = mix(c / 12.92, pow((c + 0.055) / 1.055, vec3(2.4)), step(0.04045, c));
            gl_FragColor = vec4(c * uInvExposure, 1.0);
          }`,
      })
    );
    const og = renderer.getRenderTarget();
    renderer.setRenderTarget(this.glowRT);
    q.render(renderer);
    renderer.setRenderTarget(og);
    (q.material as THREE.Material).dispose();
    q.dispose();
  }

  /** Raster the traced scene once into albedo and normal/depth buffers (2x supersampled). */
  private renderGBuffer(w: number, h: number) {
    const renderer = this.host.renderer;
    const scene = this.ptScene!;
    const opts = { type: THREE.HalfFloatType, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: true };
    this.gAlbedo = new THREE.WebGLRenderTarget(w, h, opts);
    this.gNormal = new THREE.WebGLRenderTarget(w, h, opts);
    const meshes: THREE.Mesh[] = [];
    scene.traverse((o) => (o as THREE.Mesh).isMesh && meshes.push(o as THREE.Mesh));
    const orig = meshes.map((m) => m.material as THREE.MeshStandardMaterial);
    const made: THREE.Material[] = [];
    const og = renderer.getRenderTarget();
    const ogColor = renderer.getClearColor(new THREE.Color());
    const ogAlpha = renderer.getClearAlpha();
    const ogShadow = renderer.shadowMap.enabled;
    const env = scene.environment;
    scene.environment = null;
    renderer.shadowMap.enabled = false;
    renderer.setClearColor(0x000000, 0);
    const cutout = (m: THREE.MeshStandardMaterial) => (m.alphaTest > 0 || m.transparent ? Math.max(m.alphaTest, 0.5) : 0);
    // Glass and other see-through panes are left out of the guides: the denoiser then follows what
    // is seen through them (seats, people) instead of smearing it across the flat pane.
    const seeThrough = (m: THREE.MeshPhysicalMaterial) => !m.map && !(m as any).matte && ((m.transparent && m.opacity < 0.9) || m.transmission > 0.5);
    // albedo (alpha < 1 where the surface is see-through, so it is not demodulated)
    meshes.forEach((mesh, i) => {
      const m = orig[i];
      const matte = (m as any).matte;
      // self-lit art (signs, screens) is demodulated by its emitted colour, so its print stays sharp
      const emitter = LUMA(m.color) < 1e-3 && LUMA(m.emissive) > 0;
      const b = new THREE.MeshBasicMaterial({
        color: matte ? 0x000000 : emitter ? m.emissive.clone().multiplyScalar(m.emissiveIntensity) : m.color,
        map: emitter ? m.emissiveMap ?? m.map : m.map, alphaMap: m.alphaMap, vertexColors: m.vertexColors, side: THREE.DoubleSide,
        transparent: true, blending: THREE.NoBlending, opacity: matte ? 0 : m.opacity, alphaTest: m.map && cutout(m) ? cutout(m) : 0, toneMapped: false, fog: false,
      });
      made.push(b);
      mesh.material = b;
      if (seeThrough(m as THREE.MeshPhysicalMaterial)) mesh.visible = false;
    });
    renderer.setRenderTarget(this.gAlbedo);
    renderer.clear();
    renderer.render(scene, this.ptCamera!);
    // normal + depth
    const shared = makeNormalDepthMaterial(null, 0);
    made.push(shared);
    const cut = new Map<THREE.Texture, THREE.ShaderMaterial>();
    meshes.forEach((mesh, i) => {
      const m = orig[i];
      if ((m as any).matte || seeThrough(m as THREE.MeshPhysicalMaterial)) {
        mesh.visible = false; // the tiles are matte: the denoiser treats them as background
        return;
      }
      if (m.map && cutout(m)) {
        let c = cut.get(m.map);
        if (!c) {
          c = makeNormalDepthMaterial(m.map, cutout(m));
          cut.set(m.map, c);
          made.push(c);
        }
        mesh.material = c;
      } else mesh.material = shared;
    });
    renderer.setRenderTarget(this.gNormal);
    renderer.clear();
    renderer.render(scene, this.ptCamera!);
    meshes.forEach((mesh, i) => {
      mesh.material = orig[i];
      mesh.visible = true;
    });
    made.forEach((m) => m.dispose());
    scene.environment = env;
    renderer.shadowMap.enabled = ogShadow;
    renderer.setRenderTarget(og);
    renderer.setClearColor(ogColor, ogAlpha);
  }

  private gather(rFar: number) {
    const { scene, camera } = this.host;
    bakeRenderer = this.host.renderer;
    const g = new Gatherer(camera, rFar, this.rNear);
    if (this.glowRT && this.ptCamera) g.glow = { tex: this.glowRT.texture, vp: new THREE.Matrix4().multiplyMatrices(this.ptCamera.projectionMatrix, this.ptCamera.matrixWorldInverse) };
    const tiles = this.opts.noTiles ? null : this.host.tiles();
    const mask = this.host.mask();
    if (mask) g.setMask(mask.texture, mask.bounds);
    const exclude = new Set(this.host.exclude());
    scene.updateMatrixWorld();
    const walk = (o: THREE.Object3D, inTiles: boolean) => {
      if (!o.visible || exclude.has(o) || (this.opts.noTiles && o === this.host.tiles())) return;
      const isTiles = inTiles || o === tiles;
      const m = o as THREE.Mesh;
      if ((o as THREE.BatchedMesh).isBatchedMesh) {
        if (!isTiles) g.addBatched(o as THREE.BatchedMesh, this.host.renderer, scene, camera.position);
      } else if (m.isMesh && !(m as any).isSprite) {
        if (isTiles) {
          g.tileBucket ??= {
            mat: Object.assign(new THREE.MeshStandardMaterial({ color: 0x8b8378, roughness: 1, metalness: 0, side: THREE.DoubleSide }), { matte: true }),
            pos: new FBuf(1 << 16), nor: new FBuf(1 << 16), uv: new FBuf(1 << 16), col: new FBuf(1 << 16), tris: 0, weight: 0, offset: 0,
          };
          g.addMesh(m, true);
        } else {
          g.addMesh(m, false);
        }
      }
      const lod = o as THREE.LOD;
      if (lod.isLOD && lod.levels.length) {
        // only the level the camera would draw; the others overlap it and self-shadow
        const d = _v.setFromMatrixPosition(camera.matrixWorld).distanceTo(_c.setFromMatrixPosition(lod.matrixWorld)) / camera.zoom;
        const level = lod.getObjectForDistance(d);
        const levelSet = new Set(lod.levels.map((l) => l.object));
        for (const c of o.children) if (!levelSet.has(c) || c === level) walk(c, isTiles);
        return;
      }
      for (const c of o.children) walk(c, isTiles);
    };
    walk(scene, false);
    bakeRenderer = null;
    return g;
  }

  /**
   * The game's hemisphere fill light as sky radiance (colour * intensity / pi above, ground colour
   * below), divided by the environment intensity the tracer will apply. The tracer has no
   * hemisphere lights.
   */
  private hemisphere(envIntensity: number) {
    let out: { sky: THREE.Color; ground: THREE.Color } | null = null;
    const k = 1 / Math.max(0.05, envIntensity) / Math.PI;
    this.host.scene.traverseVisible((o) => {
      const h = o as THREE.HemisphereLight;
      if (!h.isHemisphereLight || out) return;
      out = { sky: h.color.clone().multiplyScalar(h.intensity * k), ground: h.groundColor.clone().multiplyScalar(h.intensity * k) };
    });
    return out as { sky: THREE.Color; ground: THREE.Color } | null;
  }

  private addLights(target: THREE.Scene) {
    const cam = this.host.camera.position;
    this.host.scene.traverseVisible((o) => {
      const l = o as THREE.PointLight;
      const dir = (l as any).isDirectionalLight;
      if (!(l.isPointLight || (l as any).isSpotLight || dir) || l.intensity <= 0) return;
      const p = l.getWorldPosition(new THREE.Vector3());
      if (!dir && p.distanceTo(cam) > R_FAR) return;
      const c = l.clone() as THREE.PointLight;
      c.position.copy(p);
      if ((l as any).isSpotLight || dir) {
        const sl = c as unknown as THREE.SpotLight;
        sl.target = new THREE.Object3D();
        sl.target.position.copy((l as any).target.getWorldPosition(new THREE.Vector3()));
        target.add(sl.target);
      }
      target.add(c);
    });
  }

  /** One frame of photo mode (called by the game loop instead of the normal update + render). */
  frame() {
    if (!this.active) return;
    const now = performance.now();
    const renderer = this.host.renderer;
    const pt = this.pt;
    if (this.phase !== 'tracing' || !pt) {
      this.drawComposite(0);
      return;
    }
    // Adapt the work per frame to keep the page at ~20+ fps (exit stays instant).
    const dt = this.lastFrameAt ? now - this.lastFrameAt : 16;
    this.lastFrameAt = now;
    if (!pt.isCompiling && pt.samples > 0) {
      if (dt < 34 && this.callsPerFrame < 16) this.callsPerFrame++;
      else if (dt > 60 && this.callsPerFrame > 1) this.callsPerFrame--;
    }
    const ogTarget = renderer.getRenderTarget();
    const ogAutoClear = renderer.autoClear;
    const calls = pt.isCompiling ? 1 : this.callsPerFrame;
    for (let i = 0; i < calls; i++) pt.renderSample();
    renderer.setRenderTarget(ogTarget);
    renderer.autoClear = ogAutoClear;

    const samples = pt.samples as number;
    if (samples > 0 && !this.stats.compileMs) {
      this.stats.compileMs = Math.round(now - this.compileStart);
      this.tracingSince = now;
      this.stats.samples = 0;
    }
    this.stats.samples = samples;
    if (this.stats.compileMs) this.stats.sps = +(samples / Math.max(0.001, (now - this.tracingSince) / 1000)).toFixed(1);

    // demodulate (+ firefly clamp) -> a-trous iterations -> remodulate + tone map -> composite
    const [ra, rb] = this.irrRT!;
    const demod = this.demodQuad!.material as THREE.ShaderMaterial;
    demod.uniforms.tTrace.value = pt.target.texture;
    // fireflies matter most early; once converged the clamp loosens so true sparkle survives
    demod.uniforms.uFirefly.value = 1.5 + Math.min(2, samples / 150);
    renderer.setRenderTarget(ra);
    this.demodQuad!.render(renderer);
    // Strong filtering while noisy, fading out as the image converges.
    const iters = this.opts.noDenoise ? 0 : samples < 24 ? 5 : samples < 96 ? 4 : samples < 384 ? 3 : samples < 1500 ? 2 : 0;
    const k = 1 / Math.sqrt(Math.max(1, samples / 4));
    const at = this.atrousQuad!.material as THREE.ShaderMaterial;
    at.uniforms.uSigL.value = Math.min(4, Math.max(0.12, 2.5 * k));
    let src = ra, dst = rb;
    for (let i = 0; i < iters; i++) {
      at.uniforms.tIrr.value = src.texture;
      at.uniforms.uStep.value = 1 << i;
      renderer.setRenderTarget(dst);
      this.atrousQuad!.render(renderer);
      [src, dst] = [dst, src];
    }
    const tone = this.toneQuad!.material as THREE.ShaderMaterial;
    tone.uniforms.map.value = src.texture;
    tone.uniforms.uExposure.value = renderer.toneMappingExposure;
    renderer.setRenderTarget(this.ldrRT);
    this.toneQuad!.render(renderer);
    renderer.setRenderTarget(ogTarget);
    const mix = samples < 1 ? 0 : Math.min(1, samples / 2);
    this.drawComposite(mix);

    if (samples < 1) this.setStatus('Photo mode · compiling shaders', 0.97);
    else this.setStatus(`Path traced · ${Math.floor(samples)} samples`, -1);
  }

  private drawComposite(mix: number) {
    const renderer = this.host.renderer;
    if (!this.frameTex) return;
    this.compQuad ??= new FullScreenQuad(makeCompositeMaterial());
    const m = this.compQuad.material as THREE.ShaderMaterial;
    m.uniforms.tFrame.value = this.frameTex;
    m.uniforms.tTrace.value = this.ldrRT?.texture ?? this.frameTex;
    m.uniforms.uMix.value = this.ldrRT ? mix : 0;
    // follow the game's live grade (it changes with time of day and with tuning)
    const gu = this.host.grade?.();
    if (gu) for (const k of ['uContrast', 'uSat', 'uWarm', 'uVignette', 'uSharpen'] as const) if (gu[k]) m.uniforms[k].value = gu[k].value;
    if (this.ldrRT) m.uniforms.uTexel.value.set(1 / this.ldrRT.width, 1 / this.ldrRT.height);
    const og = renderer.getRenderTarget();
    renderer.setRenderTarget(null);
    this.compQuad.render(renderer);
    renderer.setRenderTarget(og);
  }

  /** Leave photo mode immediately and release everything. */
  exit() {
    if (!this.active) return;
    this.active = false;
    this.phase = 'idle';
    this.token++;
    const renderer = this.host.renderer;
    const pt = this.pt;
    if (pt) {
      try {
        // The library's own dispose misses most of its uniforms: free every texture they hold
        // (texture arrays through their render target), one level into uniform structs.
        const seen = new Set<unknown>();
        const free = (v: any, depth: number) => {
          if (!v || typeof v !== 'object' || seen.has(v) || v === this.envTex) return;
          seen.add(v);
          if (v.isTexture) {
            if (v.renderTarget) {
              v.renderTarget.dispose();
              v.renderTarget.fsQuad?.material.dispose();
            } else v.dispose();
            return;
          }
          if (typeof v.dispose === 'function') v.dispose();
          if (depth > 0 && !Array.isArray(v)) for (const k of Object.keys(v)) free(v[k], depth - 1);
        };
        for (const r of [pt._pathTracer, pt._lowResPathTracer]) {
          r.dispose();
          r._blendQuad.material.dispose();
          const mat = r.material;
          for (const k in mat.uniforms) free(mat.uniforms[k].value, 1);
          mat.dispose();
        }
        pt._quad.dispose();
        pt._quad.material.dispose();
        pt._colorBackground?.dispose();
        pt._generator.geometry?.dispose();
        pt._generator.bvh = null;
      } catch (err) {
        console.warn('photo mode dispose', err);
      }
    }
    this.pt = null;
    this.worker?.dispose?.();
    this.worker = null;
    if (this.ptScene) disposeScene(this.ptScene);
    this.ptScene = null;
    dropRestored();
    this.ptCamera = null;
    this.envTex?.dispose();
    this.envTex = null;
    owned.forEach((t) => t.dispose());
    owned.clear();
    this.frameTex?.dispose();
    this.frameTex = null;
    this.glowRT?.dispose();
    this.glowRT = null;
    for (const t of [this.ldrRT, this.gAlbedo, this.gNormal, ...(this.irrRT ?? [])]) t?.dispose();
    this.ldrRT = this.gAlbedo = this.gNormal = this.irrRT = null;
    for (const q of [this.toneQuad, this.demodQuad, this.atrousQuad, this.compQuad]) {
      if (!q) continue;
      (q.material as THREE.Material).dispose();
      q.dispose();
    }
    this.toneQuad = this.demodQuad = this.atrousQuad = this.compQuad = null;
    renderer.setRenderTarget(null);
    this.lowerCanvas();
    this.ui?.remove();
    this.ui = this.uiText = this.uiBar = null;
    this.stats.compileMs = 0;
  }

  // --- overlay ---------------------------------------------------------------------------

  /** The canvas goes above the HUD so the photo is clean; restored on exit. */
  private raiseCanvas() {
    const c = this.host.renderer.domElement;
    this.canvasStyle = c.getAttribute('style') ?? '';
    c.style.position = 'fixed';
    c.style.left = '0';
    c.style.top = '0';
    c.style.zIndex = '2147483000';
  }

  private lowerCanvas() {
    const c = this.host.renderer.domElement;
    c.setAttribute('style', this.canvasStyle);
  }

  private showUi() {
    const ui = document.createElement('div');
    ui.setAttribute('data-photo-mode', '');
    ui.style.cssText =
      'position:fixed;left:50%;bottom:22px;transform:translateX(-50%);z-index:2147483001;pointer-events:none;' +
      'font:500 12px/1.2 ui-sans-serif,system-ui,-apple-system,sans-serif;letter-spacing:0.02em;color:rgba(255,255,255,0.92);' +
      'background:rgba(12,12,14,0.55);backdrop-filter:blur(6px);-webkit-backdrop-filter:blur(6px);border-radius:999px;' +
      'padding:7px 14px;display:flex;align-items:center;gap:10px;font-variant-numeric:tabular-nums;white-space:nowrap';
    const text = document.createElement('span');
    const bar = document.createElement('div');
    bar.style.cssText = 'width:64px;height:3px;border-radius:2px;background:rgba(255,255,255,0.18);overflow:hidden';
    const fill = document.createElement('div');
    fill.style.cssText = 'height:100%;width:0;background:rgba(255,255,255,0.85);transition:width 120ms linear';
    bar.appendChild(fill);
    const hint = document.createElement('span');
    hint.style.cssText = 'opacity:0.6';
    hint.textContent = 'P to exit';
    ui.append(text, bar, hint);
    document.body.appendChild(ui);
    this.ui = ui;
    this.uiText = text;
    this.uiBar = fill;
  }

  /** progress < 0 hides the bar. */
  private setStatus(text: string, progress: number) {
    if (!this.uiText || !this.uiBar) return;
    if (this.uiText.textContent !== text) this.uiText.textContent = text;
    const bar = this.uiBar.parentElement as HTMLDivElement;
    if (progress < 0) {
      if (bar.style.display !== 'none') bar.style.display = 'none';
    } else {
      bar.style.display = '';
      this.uiBar.style.width = `${Math.round(progress * 100)}%`;
    }
  }
}

function nextFrame() {
  return new Promise<void>((r) => requestAnimationFrame(() => r()));
}

function disposeScene(scene: THREE.Scene, materials = true) {
  scene.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh) return;
    m.geometry.dispose();
    if (materials) (m.material as THREE.Material).dispose();
  });
}

// ---------------------------------------------------------------------------------------------
// Reuse by the baked-GI probe tracer (gi/giProbeBake.ts): the same scene conversion, environment
// and lights, gathered round a point instead of a camera view.
// ---------------------------------------------------------------------------------------------

export { buildEnvironment, nightEnvironment, loadSkyHdr };

/**
 * Flatten everything within `radius` of `center` into the tracer's scene (materials converted, ground
 * albedo baked top-down, textures capped at `maxTex` layers), exactly as photo mode does for a view.
 * Call releaseBakeTextures() once the tracer has copied the textures.
 */
export function gatherForBake(opts: {
  renderer: THREE.WebGLRenderer;
  scene: THREE.Scene;
  center: THREE.Vector3;
  radius: number;
  exclude: (o: THREE.Object3D) => boolean;
  maxTex?: number;
}) {
  const cam = new THREE.PerspectiveCamera(90, 1, 0.1, opts.radius + 50);
  cam.position.copy(opts.center);
  cam.updateMatrixWorld();
  cam.updateProjectionMatrix();
  bakeRenderer = opts.renderer;
  const g = new Gatherer(cam, opts.radius + 1, opts.radius);
  opts.scene.updateMatrixWorld();
  const walk = (o: THREE.Object3D) => {
    if (!o.visible || opts.exclude(o)) return;
    const m = o as THREE.Mesh;
    if ((o as THREE.BatchedMesh).isBatchedMesh) g.addBatched(o as THREE.BatchedMesh, opts.renderer, opts.scene, cam.position);
    else if (m.isMesh && !(m as any).isSprite && !(m as any).isSkinnedMesh && !(m.material && !Array.isArray(m.material) && m.material.visible === false)) g.addMesh(m, false);
    const lod = o as THREE.LOD;
    if (lod.isLOD && lod.levels.length) {
      const d = cam.position.distanceTo(_c.setFromMatrixPosition(lod.matrixWorld));
      const level = lod.getObjectForDistance(d);
      const levelSet = new Set(lod.levels.map((l) => l.object));
      for (const c of o.children) if (!levelSet.has(c) || c === level) walk(c);
      return;
    }
    for (const c of o.children) walk(c);
  };
  walk(opts.scene);
  g.bakeGround(opts.renderer);
  const res = g.build(opts.maxTex ?? MAX_TEX);
  bakeRenderer = null;
  dropRestored();
  return res;
}

export function releaseBakeTextures() {
  owned.forEach((t) => t.dispose());
  owned.clear();
}

/** The scene's hemisphere light as sky / ground radiance relative to the environment intensity. */
export function sceneHemisphere(scene: THREE.Scene, envIntensity: number) {
  let out: { sky: THREE.Color; ground: THREE.Color } | null = null;
  const k = 1 / Math.max(0.05, envIntensity) / Math.PI;
  scene.traverseVisible((o) => {
    const h = o as THREE.HemisphereLight;
    if (!h.isHemisphereLight || out) return;
    out = { sky: h.color.clone().multiplyScalar(h.intensity * k), ground: h.groundColor.clone().multiplyScalar(h.intensity * k) };
  });
  return out as { sky: THREE.Color; ground: THREE.Color } | null;
}

/** Copy the scene's point, spot and directional lights within `radius` of `center` into `target`. */
export function copySceneLights(scene: THREE.Scene, target: THREE.Scene, center: THREE.Vector3, radius: number, skipDirectional = false) {
  let n = 0;
  scene.traverseVisible((o) => {
    const l = o as THREE.PointLight;
    const dir = (l as any).isDirectionalLight;
    if (!(l.isPointLight || (l as any).isSpotLight || dir) || l.intensity <= 0 || (dir && skipDirectional)) return;
    const p = l.getWorldPosition(new THREE.Vector3());
    if (!dir && p.distanceTo(center) > radius) return;
    const c = l.clone() as THREE.PointLight;
    c.position.copy(p);
    if ((l as any).isSpotLight || dir) {
      const sl = c as unknown as THREE.SpotLight;
      sl.target = new THREE.Object3D();
      sl.target.position.copy((l as any).target.getWorldPosition(new THREE.Vector3()));
      target.add(sl.target);
    }
    target.add(c);
    n++;
  });
  return n;
}

/** Free a WebGLPathTracer and every texture its uniforms hold (its own dispose() fails in 0.0.23). */
export function disposePathTracer(pt: any, keep: Set<unknown> = new Set()) {
  const seen = new Set<unknown>(keep);
  const free = (v: any, depth: number) => {
    if (!v || typeof v !== 'object' || seen.has(v)) return;
    seen.add(v);
    if (v.isTexture) {
      if (v.renderTarget) {
        v.renderTarget.dispose();
        v.renderTarget.fsQuad?.material.dispose();
      } else v.dispose();
      return;
    }
    if (typeof v.dispose === 'function') v.dispose();
    if (depth > 0 && !Array.isArray(v)) for (const k of Object.keys(v)) free(v[k], depth - 1);
  };
  for (const r of [pt._pathTracer, pt._lowResPathTracer]) {
    r.dispose();
    r._blendQuad.material.dispose();
    const mat = r.material;
    for (const k in mat.uniforms) free(mat.uniforms[k].value, 1);
    mat.dispose();
  }
  pt._quad.dispose();
  pt._quad.material.dispose();
  pt._colorBackground?.dispose();
  pt._generator.geometry?.dispose();
  pt._generator.bvh = null;
}

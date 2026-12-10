import * as THREE from 'three';
import { isUploaded, releaseSource } from './gpuMemory';
import { disposeForSwap, dropTexData, fileData, loadKtxData, setTexData, texData, type TexData } from './ktx';

/**
 * Close-up detail for the Rocketbox crowd.
 *
 * 1. Skin and eyes (every Rocketbox body and head material, see rbSkinShader): wrap lighting with a warm
 *    scattering tint where the texel reads as skin, so the light falls off softly across faces and arms instead
 *    of the hard plastic terminator; a glossier eyeball, so the sun and sky leave a soft wet sheen on it.
 * 2. Texture streaming (RbHd): the crowd GLBs carry 512 px body and 1024 px head maps. The bodies worn by the
 *    people nearest the camera (within HD_NEAR metres, at most `max` bodies at a time) swap in 2048 px colour
 *    maps and normal maps from public/models/rbhd (tools/rocketbox-hd.py); they swap back when everyone wearing that
 *    body has walked away. The swap changes the shared texture objects in place, so every material cloned from
 *    the body (tee recolours, police uniform, 红乐's silk) follows, and no shader recompiles.
 */

const HD_NEAR = 15;
const HD_FAR = 22; // hysteresis: an upgraded body is released only once nobody wearing it is this close
const HD_MAX_DEFAULT = 3; // per body ~51 MB of GPU memory with mips: two 2048 px colour maps, 1024 head and 512 body normals
const HD_HOLD = 4; // seconds a released body keeps its maps, in case someone turns back

/**
 * Patches a MeshStandardMaterial shader for Rocketbox skin and eyes. Head materials carry the ZB_HEAD define
 * (the eyeballs are one UV island of the shared head layout, u 0.207-0.320, v 0.011-0.125).
 * Chain it before any other onBeforeCompile edits (it only appends after the includes it touches).
 */
/** 0 turns the skin and eye shading off everywhere (before/after checks: __zb.rbHd.polish = 0). */
export const rbPolish = { value: 1 };

export function rbSkinShader(sh: { fragmentShader: string; uniforms: Record<string, THREE.IUniform> }) {
  sh.uniforms.zbPolish = rbPolish;
  sh.fragmentShader = sh.fragmentShader
    .replace('#include <common>', '#include <common>\nuniform float zbPolish;\nfloat zbSkin = 0.0;\nfloat zbEye = 0.0;\nfloat zbHair = 0.0;\nvec3 zbHairCol = vec3(0.0);')
    .replace(
      '#include <color_fragment>',
      `#include <color_fragment>
#ifdef USE_MAP
{
  vec3 c = diffuseColor.rgb;
  float gr = c.g / max(c.r, 1e-3);
  // warm, mid-saturated texels: skin of every tone, not red cloth (g/r < 0.3) nor greys and blues
  zbSkin = smoothstep(0.04, 0.10, c.r - c.b) * smoothstep(0.30, 0.45, gr) * (1.0 - smoothstep(0.86, 0.95, gr))
    * smoothstep(0.03, 0.07, c.r);
#ifdef ZB_HEAD
  vec2 euv = vMapUv;
  zbEye = step(0.205, euv.x) * step(euv.x, 0.322) * step(0.009, euv.y) * step(euv.y, 0.127);
  zbSkin *= 1.0 - zbEye;
  // hair: the head maps carry 1 - hair / 2 in alpha (tools/rocketbox-hairfix.py); opaque all the same
  zbHair = clamp(2.0 * (1.0 - diffuseColor.a / max(opacity, 1e-3)), 0.0, 1.0) * zbPolish;
  diffuseColor.a = opacity;
  zbHairCol = diffuseColor.rgb;
  zbSkin *= 1.0 - zbHair;
#endif
  zbSkin *= zbPolish;
  zbEye *= zbPolish;
}
#endif`,
    )
    .replace(
      '#include <roughnessmap_fragment>',
      `#include <roughnessmap_fragment>
// (skin in daylight is a soft sheen, not a gloss: 0.56 read as plastic in the golden-frame judging)
roughnessFactor = mix(roughnessFactor, clamp(roughnessFactor, 0.6, 0.7), zbSkin);
roughnessFactor = mix(roughnessFactor, 0.25, zbEye); // a soft wet sheen; sharper turns brown irises milky in the sky reflection
roughnessFactor = mix(roughnessFactor, 0.85, zbHair); // hair's sheen is the strand highlight below, not a plastic gloss`,
    )
    .replace(
      '#include <lights_fragment_begin>',
      THREE.ShaderChunk.lights_fragment_begin.replace(
        /RE_Direct\( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight \);/g,
        '$&\n\t\tzbHairSpec( directLight, geometryNormal, geometryViewDir, reflectedLight );',
      ),
    )
    .replace(
      '#include <lights_physical_pars_fragment>',
      THREE.ShaderChunk.lights_physical_pars_fragment.replace(
        'vec3 irradiance = dotNL * directLight.color;',
        `vec3 irradiance = dotNL * directLight.color;
	// skin: light wraps past the terminator, reddened where it does (light scattered under the skin)
	float zbNL = dot( geometryNormal, directLight.direction );
	float zbWrap = saturate( ( zbNL + 0.35 ) / 1.35 );
	vec3 zbScatter = mix( vec3( 1.0 ), vec3( 1.0, 0.68, 0.58 ), saturate( ( zbWrap - dotNL ) * 2.2 ) );
	vec3 zbDiffuseIrr = mix( irradiance, zbWrap * zbScatter * directLight.color, zbSkin * 0.6 );`,
      ).replace(
        'reflectedLight.directDiffuse += irradiance * BRDF_Lambert( material.diffuseColor );\n}',
        'reflectedLight.directDiffuse += zbDiffuseIrr * BRDF_Lambert( material.diffuseColor );\n}',
      ) + HAIR_SPEC,
    );
}

/**
 * Hair: a Kajiya-Kay strand highlight (Scheuermann's two shifted lobes): a narrow white one toward the tips and a
 * broader one tinted by the hair's own colour toward the roots. The strands are taken to run down the head (the
 * surface tangent nearest world down), which holds for the short and tied-back hair of the Rocketbox heads. The
 * strand texture modulates it, so it breaks up along the strands instead of reading as a plastic band.
 */
const HAIR_SPEC = `
void zbHairSpec( const in IncidentLight directLight, const in vec3 N, const in vec3 V, inout ReflectedLight rl ) {
	if ( zbHair < 0.01 ) return;
	vec3 up = normalize( ( viewMatrix * vec4( 0.0, 1.0, 0.0, 0.0 ) ).xyz );
	vec3 T = up - N * dot( N, up );
	float tl = length( T );
	if ( tl < 1e-3 ) return;
	T /= tl;
	vec3 H = normalize( directLight.direction + V );
	float nl = smoothstep( -0.1, 0.45, dot( N, directLight.direction ) );
	float d1 = dot( normalize( T + N * 0.12 ), H );
	float d2 = dot( normalize( T - N * 0.10 ), H );
	float s1 = pow( sqrt( max( 0.0, 1.0 - d1 * d1 ) ), 110.0 );
	float s2 = pow( sqrt( max( 0.0, 1.0 - d2 * d2 ) ), 22.0 );
	float lum = dot( zbHairCol, vec3( 0.2126, 0.7152, 0.0722 ) );
	float strand = 0.6 + 0.4 * smoothstep( 0.002, 0.03, lum );
	vec3 tint = normalize( zbHairCol + 1e-4 ) * 1.7320508;
	// fair and grey hair scatter more of the light diffusely: a softer highlight on them
	float k = 1.0 - 0.7 * smoothstep( 0.04, 0.25, lum );
	vec3 spec = ( vec3( 0.085 ) * s1 + 0.055 * tint * s2 ) * k;
	rl.directSpecular += directLight.color * nl * zbHair * strand * spec;
}
`;

/**
 * The Rocketbox colour maps are uploaded as plain RGBA8 and decoded from sRGB here: an SRGB8_ALPHA8 upload of
 * a 2048 px map stalls ANGLE/Metal for 30-45 ms (the same bitmap as RGBA8: ~4 ms). Runs after the recolour
 * edits, which append to the map_fragment include and read diffuseColor, so they still see linear colour.
 */
function rbLinearMap(sh: { fragmentShader: string }) {
  sh.fragmentShader = sh.fragmentShader
    .replace(/texture2D\(\s*map\s*,\s*vMapUv\s*\)/g, 'sRGBTransferEOTF( texture2D( map, vMapUv ) )')
    .replace(
      '#include <map_fragment>',
      THREE.ShaderChunk.map_fragment.replace('texture2D( map, vMapUv )', 'sRGBTransferEOTF( texture2D( map, vMapUv ) )'),
    );
}

/** Wraps a material's own onBeforeCompile so the skin/eye patch runs first; keeps program keys distinct. */
const skinned = new WeakSet<THREE.Material>(); // not userData: clone() copies that
export function withSkin<M extends THREE.MeshStandardMaterial>(m: M): M {
  if (skinned.has(m)) return m;
  const inner = m.onBeforeCompile;
  const key = m.customProgramCacheKey();
  m.onBeforeCompile = (sh, r) => {
    rbSkinShader(sh);
    inner.call(m, sh, r);
    rbLinearMap(sh);
  };
  m.customProgramCacheKey = () => `${key}|zbskin2`;
  skinned.add(m);
  return m;
}

type Part = 'body' | 'head';
interface BodyMaps {
  name: string;
  /** close-up map file stems under /models/rbhd: body and head colour, body and head normal */
  files: { bc: string; bn: string; hc: string; hn: string };
  /** colour and normal texture per part, shared by every material of this body */
  /** cLow: the colour map's own data when it is not from a KTX2 file (fileData() gives it otherwise) */
  tex: Record<Part, { c: THREE.Texture; n: THREE.Texture; cLow: TexData | null; nLow: TexData }>;
  state: 'low' | 'loading' | 'high';
  near: number; // nearest wearer, metres
  lastWanted: number;
  pending: Promise<void> | null;
}

/** A 4x4 flat normal map, so every Rocketbox material has USE_NORMALMAP from the start (no recompile on swap). */
function flatNormalSource() {
  const c = document.createElement('canvas');
  c.width = c.height = 4;
  const g = c.getContext('2d')!;
  g.fillStyle = 'rgb(128,128,255)';
  g.fillRect(0, 0, 4, 4);
  return new THREE.Source(c);
}

/** A close-up map: its KTX2 copy (stays compressed on the GPU), or without one the WebP as a bitmap. */
async function loadImage(url: string): Promise<TexData> {
  const ktx = await loadKtxData(url).catch(() => null);
  if (ktx) return ktx;
  const img = await loadBitmap(url);
  return { source: new THREE.Source(img), mipmaps: [], format: THREE.RGBAFormat, compressed: false, generateMipmaps: true };
}

async function loadBitmap(url: string): Promise<ImageBitmap | HTMLImageElement> {
  if (typeof createImageBitmap === 'function') {
    const r = await fetch(url);
    if (!r.ok) throw new Error(`${url}: ${r.status}`);
    // decoded off the main thread; all maps upload as raw RGBA8 (see rbLinearMap)
    return createImageBitmap(await r.blob(), { premultiplyAlpha: 'none', colorSpaceConversion: 'none' });
  }
  const im = new Image();
  im.src = url;
  await im.decode();
  return im;
}

export class RbHd {
  private bodies = new Map<string, BodyMaps>();
  private models = new Set<THREE.Object3D>();
  private queue: (() => void)[] = []; // GPU uploads, one per frame
  private t = 0;
  private scanAt = 0;
  enabled = true;
  /** Bodies in 2048 px maps at once (the graphics tier's hdPeople). */
  max = HD_MAX_DEFAULT;
  get polish() {
    return rbPolish.value;
  }
  set polish(v: number) {
    rbPolish.value = v;
  }
  /** For tests: bodies currently at 2048 px. */
  get highBodies() {
    return [...this.bodies.values()].filter((b) => b.state === 'high').map((b) => b.name);
  }

  /**
   * Called once per loaded body scene, before any material is cloned from it: gives rb_body and rb_head a
   * normal map (flat until upgraded), the skin patch, and (heads) the ZB_HEAD define.
   */
  registerBody(name: string, scene: THREE.Object3D, files?: BodyMaps['files']) {
    const tex = {} as BodyMaps['tex'];
    const flat = flatNormalSource();
    scene.traverse((o: any) => {
      if (!o.isMesh) return;
      const m = o.material as THREE.MeshStandardMaterial;
      const part: Part | null = m.name === 'rb_body' ? 'body' : m.name === 'rb_head' ? 'head' : null;
      if (!part || !m.map) return;
      if (!tex[part]) {
        const n = new THREE.Texture();
        n.source = flat;
        n.flipY = false;
        n.colorSpace = THREE.NoColorSpace;
        n.wrapS = m.map.wrapS;
        n.wrapT = m.map.wrapT;
        // gltfpack quantised the UVs; the dequantising transform sits on the colour map
        n.offset.copy(m.map.offset);
        n.repeat.copy(m.map.repeat);
        n.rotation = m.map.rotation;
        n.center.copy(m.map.center);
        n.matrixAutoUpdate = m.map.matrixAutoUpdate;
        n.matrix.copy(m.map.matrix);
        n.needsUpdate = true;
        m.map.colorSpace = THREE.NoColorSpace; // decoded in the shader (rbLinearMap)
        m.map.needsUpdate = true;
        // (a KTX2 colour map is not held here: its file's page copy can then go once it is on the GPU, and
        // comes back from the file if the map has to return from a close-up one)
        tex[part] = { c: m.map, n, cLow: (m.map as { zbRec?: unknown }).zbRec ? null : texData(m.map), nLow: texData(n) };
        this.lowSources.add(m.map.source);
        this.lowSources.add(flat);
      }
      m.normalMap = tex[part].n;
      // Rocketbox normal maps are OpenGL style (green up); flipped to the glTF image orientation green points
      // down the image, which with three's derivative tangents means +1 here.
      // (heads at 0.55: at full strength low sun carves the neck tendons and brow lines deeper than the faces read)
      const k = part === 'head' ? 0.55 : 0.8;
      m.normalScale.set(k, k);
      if (part === 'head') m.defines = { ...(m.defines ?? {}), ZB_HEAD: '' };
      withSkin(m);
      m.needsUpdate = true;
    });
    if (tex.body && tex.head) {
      // the wider crowd shares close-up maps between people with the same body or face (rbhd/x)
      const f = files ? { bc: `x/${files.bc}`, bn: `x/${files.bn}`, hc: `x/${files.hc}`, hn: `x/${files.hn}` } : { bc: name, bn: name, hc: name, hn: name };
      this.bodies.set(name, { name, files: f, tex, state: 'low', near: Infinity, lastWanted: -1e9, pending: null });
    }
  }

  track(model: THREE.Object3D) {
    this.models.add(model);
  }

  untrack(model: THREE.Object3D) {
    this.models.delete(model);
  }

  private upgrade(b: BodyMaps) {
    b.state = 'loading';
    const parts: Part[] = ['head', 'body'];
    b.pending = Promise.all(
      parts.flatMap((p) => {
        const [c, n] = p === 'head' ? [b.files.hc, b.files.hn] : [b.files.bc, b.files.bn];
        return [loadImage(`/models/rbhd/${c}_${p}_c.webp`), loadImage(`/models/rbhd/${n}_${p}_n.webp`)];
      }),
    )
      .then((imgs) => {
        if (b.state !== 'loading') {
          for (const im of imgs) (im.source.data as ImageBitmap)?.close?.();
          return;
        }
        parts.forEach((p, i) => {
          const t = b.tex[p];
          // (a high map still in place from a release that was overtaken is closed as it is replaced)
          const put = (tx: THREE.Texture, low: TexData | null, img: TexData) => {
            const old = tx.source;
            this.swap(tx, img);
            const lowSource = low?.source ?? (tx as { zbRec?: { source: THREE.Source } }).zbRec?.source;
            if (old !== lowSource) (old.data as ImageBitmap)?.close?.();
          };
          this.queue.push(() => put(t.c, t.cLow, imgs[i * 2]));
          this.queue.push(() => put(t.n, t.nLow, imgs[i * 2 + 1]));
        });
        this.queue.push(() => (b.state = 'high'));
      })
      .catch((e) => {
        console.warn('rbhd', b.name, e);
        b.state = 'low';
      })
      .finally(() => (b.pending = null));
  }

  private downgrade(b: BodyMaps) {
    // one map a frame through the same queue as the upgrades: four re-uploads in one frame was a hitch
    for (const p of ['body', 'head'] as Part[]) {
      const t = b.tex[p];
      for (const [tx, low] of [[t.c, t.cLow], [t.n, t.nLow]] as const) {
        const back = () => {
          const hi = tx.source;
          if (b.state !== 'low' || (low && hi === low.source)) return;
          // the KTX2 file's data; if its page copy has gone it is fetched again, and the close-up map stays
          // on until it is back (never a blank or lower map in between)
          const d = low ?? fileData(tx, () => this.queue.push(back));
          if (!d || hi === d.source) return;
          this.swap(tx, d);
          (hi.data as ImageBitmap)?.close?.();
        };
        this.queue.push(back);
      }
    }
    b.state = 'low';
  }

  private renderer: THREE.WebGLRenderer | null = null;
  /** The low (glTF) sources the maps fall back to: their pixels must stay for the re-upload. */
  private lowSources = new Set<THREE.Source>();
  private swap(t: THREE.Texture, d: TexData) {
    const src = d.source;
    disposeForSwap(t); // immutable texture storage: a new size needs a new GL texture
    setTexData(t, d);
    t.anisotropy = src.data && (src.data as { width: number }).width > 1024 ? 8 : 1;
    t.needsUpdate = true;
    this.renderer?.initTexture(t);
    // a high map is never uploaded again (going back to low swaps the source): once on the GPU the page's
    // 2048 px bitmap is dead weight (16 MB each, a dozen or more in a crowd)
    if (this.renderer && isUploaded(this.renderer, t) && !this.lowSources.has(src)) {
      if (d.compressed) dropTexData(t);
      else releaseSource(src);
    }
  }

  update(dt: number, camera: THREE.Camera, renderer: THREE.WebGLRenderer) {
    this.renderer = renderer;
    this.t += dt;
    const job = this.queue.shift();
    if (job) job();
    if (this.t < this.scanAt) return;
    this.scanAt = this.t + 0.5;
    for (const b of this.bodies.values()) b.near = Infinity;
    const cam = camera.getWorldPosition(_v);
    for (const m of this.models) {
      if (!m.parent) {
        m.userData.hdOrphan = (m.userData.hdOrphan ?? 0) + 1;
        if (m.userData.hdOrphan > 20) this.models.delete(m); // gone for 10 s
        continue;
      }
      m.userData.hdOrphan = 0;
      const b = this.bodies.get(m.userData.rocketbox);
      if (!b || !visibleInScene(m)) continue;
      b.near = Math.min(b.near, m.getWorldPosition(_w).distanceTo(cam));
    }
    const all = [...this.bodies.values()];
    const wanted = new Set(
      this.enabled && this.max > 0
        ? all.filter((b) => b.near < (b.state === 'low' ? HD_NEAR : HD_FAR)).sort((a, b) => a.near - b.near).slice(0, this.max)
        : [],
    );
    for (const b of all) {
      if (wanted.has(b)) {
        b.lastWanted = this.t;
        if (b.state === 'low' && !b.pending) this.upgrade(b);
      } else if (b.state === 'loading') {
        b.state = 'low'; // the images are dropped when they arrive
      } else if (b.state === 'high' && (this.t - b.lastWanted > HD_HOLD || !this.enabled || this.max <= 0 || this.overBudget(b, wanted))) {
        this.downgrade(b);
      }
    }
  }

  /** A body not wanted while `max` others are: release at once rather than holding. */
  private overBudget(b: BodyMaps, wanted: Set<BodyMaps>) {
    let high = 0;
    for (const o of this.bodies.values()) if (o.state !== 'low' && o !== b) high++;
    return high >= this.max && !wanted.has(b);
  }
}

const _v = new THREE.Vector3();
const _w = new THREE.Vector3();
function visibleInScene(o: THREE.Object3D) {
  let p: THREE.Object3D | null = o;
  while (p) {
    if (!p.visible) return false;
    if (!p.parent) return (p as THREE.Scene).isScene === true;
    p = p.parent;
  }
  return false;
}

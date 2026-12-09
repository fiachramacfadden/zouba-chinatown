import * as THREE from 'three';

// The hero food's materials are three.js physical materials with a few extra lines of shader at
// fixed points. `patch()` is the one place that edits a shader, so every hero material can be
// counted (its samplers) and switched (how it takes ambient light) in the same way.

export interface Hooks {
  /** declarations for both shaders (varyings) */
  shared?: string;
  vertexPars?: string;
  /** after begin_vertex: `transformed` (object space) may be changed */
  vertex?: string;
  fragPars?: string;
  /** more declarations for the fragment shader, placed after three.js's own (lights, environment map), so they may use them */
  fragLate?: string;
  /** after color_fragment: set diffuseColor */
  color?: string;
  /** after roughness and metalness are read: roughnessFactor, metalnessFactor */
  rough?: string;
  /** after the normal is final: `normal` (view space) */
  normal?: string;
  /** after emissive is read: totalEmissiveRadiance */
  emissive?: string;
  /** after lighting: reflectedLight.* may be changed */
  lit?: string;
  /**
   * Light that enters and comes back out near by (crumb, butter, egg white): how far the lit side
   * wraps round the terminator (0..1) and the tint of that light, as GLSL expressions.
   */
  wrap?: { amount: string; tint: string; /** more statements run for every light (directLight, geometryNormal are in scope) */ extra?: string };
  /** before the output is written: outgoingLight, diffuseColor.a */
  final?: string;
  /**
   * A surface that works out its own picture (the traced glass): the contact shade and the table's
   * bounce are not laid over it.
   */
  selfLit?: boolean;
  uniforms?: Record<string, THREE.IUniform>;
  /** samplers this material adds beyond its three.js map slots (for the per-material count) */
  extraSamplers?: THREE.Texture[];
  key: string;
}

/**
 * Switches shared by every hero material.
 *  uIblDiffuse: 1 in the game (ambient light comes from the scene's environment map); the review
 *    renderer sets 0 and supplies that light as sampled, shadowed lights instead.
 */
export const HERO_SHARED = {
  uIblDiffuse: { value: 1 },
  /** 1: contact shadows and occlusion from the set's height map (contact.ts); the review renderer sets 0 (it casts real shadows) */
  uHfOn: { value: 1 },
  /** light the table sends back up: its irradiance times its albedo (linear RGB). Set by the host. */
  uTableBounce: { value: new THREE.Vector3(0, 0, 0) },
  /** world direction towards the strongest lamp, for the soft shadow each thing casts on its neighbours */
  uKeyDir: { value: new THREE.Vector3(0.25, 1, 0.15).normalize() },
};

/** Per-set uniforms of the height map (contact.ts gives every set its own copies of the materials). */
export interface HeightUniforms {
  uHf: { value: THREE.Texture | null };
  uHfM: { value: THREE.Matrix4 };
  /** x: half extent of the map (m); y: 1 once the map is captured; z: strength; w: the map's size in texels */
  uHfP: { value: THREE.Vector4 };
}
const newHeight = (): HeightUniforms => ({ uHf: { value: null }, uHfM: { value: new THREE.Matrix4() }, uHfP: { value: new THREE.Vector4(0.3, 0, 1, 256) } });

/**
 * Shader for the height map (shared with the table decal in contact.ts). The map holds, per point
 * of the table, the height of the highest thing standing there. From a surface point: occlusion
 * is how much of the sky the neighbours' heights cut off, and the shadow is a short march towards
 * the key light.
 */
export const HEIGHT_GLSL = /* glsl */ `
uniform sampler2D uHf; uniform mat4 uHfM; uniform vec4 uHfP; uniform float uHfOn; uniform vec3 uKeyDir;
float hfH(vec2 q, float lod) { return textureLod(uHf, vec2(q.x, -q.y) / (2.0 * uHfP.x) + 0.5, lod).r; }
/** x: sky still seen 0..1, y: lit by the key light 0..1. p, n: position (m) and normal in the set's frame. */
vec2 hfShade(vec3 p, vec3 n) {
  // the map's texel (m): wider looks read blurrier levels of the map, so a shade has no stepped edge
  float texel = 2.0 * uHfP.x / uHfP.w;
  float a = 0.0;
  for (int i = 0; i < 8; i++) {
    float ang = float(i) * 0.7854 + 0.4;
    float r = (i % 2 == 0) ? 0.007 : 0.022;
    vec2 o = n.xz * r * 0.8 + vec2(cos(ang), sin(ang)) * r * (0.35 + 0.65 * max(n.y, 0.0));
    float x = max(hfH(p.xz + o, log2(r * 0.6 / texel)) - p.y - 0.0012, 0.0) / r;
    a += x * x / (x * x + 1.0);
  }
  vec3 L = normalize(mat3(uHfM) * uKeyDir);
  vec2 d = L.xz / max(length(L.xz), 1e-3);
  float tanE = max(L.y, 0.35) / max(length(L.xz), 1e-3), s = 0.0;
  for (int i = 1; i <= 6; i++) {
    float t = 0.0016 * float(i * i) + 0.001;
    float h = hfH(p.xz + d * t, log2(t * 0.5 / texel));
    s = max(s, clamp((h - (p.y + 0.0015 + t * tanE)) / (t * 0.8 + 0.003), 0.0, 1.0) * (1.0 - t / 0.075));
  }
  return vec2(1.0 - a / 8.0, 1.0 - s);
}
`;

const hooksOf = new WeakMap<THREE.Material, Hooks>();
/**
 * A copy of a hero material for one set: the same program, its own height-map uniforms.
 * Everything else (the crumb volume, prints, colours) is shared by reference.
 */
export function cloneHero<T extends THREE.Material>(mat: T, height: HeightUniforms): T {
  const h = hooksOf.get(mat);
  if (!h) return mat;
  const ud = mat.userData;
  mat.userData = {};
  const c = mat.clone() as T;
  mat.userData = ud;
  c.userData = { ...ud };
  const env = (mat as unknown as THREE.MeshStandardMaterial).envMap;
  if (env) (c as unknown as THREE.MeshStandardMaterial).envMap = env;
  return patch(c, h, height);
}

const all = new Set<THREE.Material>();
export function heroMaterials(): ReadonlySet<THREE.Material> {
  return all;
}

export function patch<T extends THREE.Material>(mat: T, h: Hooks, height: HeightUniforms = newHeight()): T {
  const directSpec = { value: 1 };
  hooksOf.set(mat, h);
  mat.userData.height = height;
  mat.userData.uDirectSpec = directSpec;
  // ambient light taken from this material's environment map, scaled (a host whose map also holds the lamps it lights with turns this down)
  const iblK = { value: 1 };
  mat.userData.uIblK = iblK;
  mat.userData.extraSamplers = h.extraSamplers ?? [];
  mat.userData.hero = true;
  mat.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, h.uniforms ?? {}, { uIblDiffuse: HERO_SHARED.uIblDiffuse, uDirectSpec: directSpec, uIblK: iblK, uHfOn: HERO_SHARED.uHfOn, uTableBounce: HERO_SHARED.uTableBounce, uKeyDir: HERO_SHARED.uKeyDir }, height);
    const rep = (src: string, at: string, add: string, before = false) => {
      if (!src.includes(at)) throw new Error(`hero material ${h.key}: shader chunk ${at} not found`);
      return src.replace(at, before ? `${add}\n${at}` : `${at}\n${add}`);
    };
    let v = s.vertexShader, f = s.fragmentShader;
    v = rep(v, '#include <common>', `varying vec3 vHfW;\n${h.shared ?? ''}\n${h.vertexPars ?? ''}`);
    v = rep(v, '#include <project_vertex>', `{\n  vec4 hfw = vec4(transformed, 1.0);\n  #ifdef USE_INSTANCING\n  hfw = instanceMatrix * hfw;\n  #endif\n  vHfW = (modelMatrix * hfw).xyz;\n}`);
    if (h.vertex) v = rep(v, '#include <begin_vertex>', h.vertex);
    f = rep(f, '#include <common>', `uniform float uIblDiffuse;\nuniform float uIblK;\nuniform float uDirectSpec;\nvarying vec3 vHfW;\nuniform vec3 uTableBounce;\n${HEIGHT_GLSL}\n${h.shared ?? ''}\n${h.fragPars ?? ''}`);
    if (h.fragLate) f = rep(f, '#include <shadowmap_pars_fragment>', h.fragLate);
    if (h.color) f = rep(f, '#include <color_fragment>', h.color);
    if (h.rough) f = rep(f, '#include <metalnessmap_fragment>', h.rough);
    if (h.normal) f = rep(f, '#include <normal_fragment_maps>', h.normal);
    if (h.emissive) f = rep(f, '#include <emissivemap_fragment>', h.emissive);
    f = rep(f, '#include <lights_fragment_maps>', 'iblIrradiance *= uIblDiffuse * uIblK;');
    f = rep(
      f,
      '#include <lights_fragment_end>',
      `reflectedLight.directSpecular *= uDirectSpec;
       #ifdef USE_CLEARCOAT
         clearcoatSpecularDirect *= uDirectSpec;
       #endif
       ${h.lit ?? ''}
${h.selfLit ? '' : `       {
         // contact: what stands near by cuts off the sky and the lamp; the table sends light back up
         vec3 hfN = inverseTransformDirection(geometryNormal, viewMatrix);
         vec2 hfS = vec2(1.0);
         if (uHfOn * uHfP.y > 0.5) hfS = mix(vec2(1.0), hfShade((uHfM * vec4(vHfW, 1.0)).xyz, normalize(mat3(uHfM) * hfN)), uHfP.z);
         reflectedLight.directDiffuse *= (0.45 + 0.55 * hfS.x) * mix(1.0, hfS.y, 0.6);
         reflectedLight.directSpecular *= mix(1.0, hfS.y, 0.6);
         reflectedLight.indirectDiffuse *= hfS.x;
         reflectedLight.indirectSpecular *= 0.3 + 0.7 * hfS.x;
         reflectedLight.indirectDiffuse += uTableBounce * (0.5 - 0.5 * hfN.y) * (0.3 + 0.7 * hfS.x) * BRDF_Lambert(material.diffuseColor);
       }`}`,
    );
    if (h.wrap)
      f = rep(
        f,
        '#include <lights_physical_pars_fragment>',
        `void RE_Direct_Hero(const in IncidentLight directLight, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in PhysicalMaterial material, inout ReflectedLight reflectedLight) {
          RE_Direct_Physical(directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight);
          float w = ${h.wrap.amount};
          float nl = dot(geometryNormal, directLight.direction);
          float wrapped = clamp((nl + w) / (1.0 + w), 0.0, 1.0);
          reflectedLight.directDiffuse += directLight.color * (${h.wrap.tint}) * max(0.0, wrapped - clamp(nl, 0.0, 1.0)) * BRDF_Lambert(material.diffuseColor);
          ${h.wrap.extra ?? ''}
        }
        #undef RE_Direct
        #define RE_Direct RE_Direct_Hero`,
      );
    if (h.final) f = rep(f, '#include <opaque_fragment>', h.final, true);
    s.vertexShader = v;
    s.fragmentShader = f;
  };
  mat.customProgramCacheKey = () => 'hero:' + h.key;
  all.add(mat);
  mat.addEventListener('dispose', () => all.delete(mat));
  return mat;
}

/** sRGB bytes -> linear, as a GLSL vec3 literal (colours in this folder are written as seen in the photographs). */
export function lin(r: number, g: number, b: number): string {
  const c = (v: number) => {
    const s = v / 255;
    return (s <= 0.04045 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4)).toFixed(4);
  };
  return `vec3(${c(r)}, ${c(g)}, ${c(b)})`;
}
export function linColor(r: number, g: number, b: number): THREE.Color {
  return new THREE.Color().setRGB(r / 255, g / 255, b / 255, THREE.SRGBColorSpace);
}

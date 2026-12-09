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
};

const all = new Set<THREE.Material>();
export function heroMaterials(): ReadonlySet<THREE.Material> {
  return all;
}

export function patch<T extends THREE.Material>(mat: T, h: Hooks): T {
  const directSpec = { value: 1 };
  mat.userData.uDirectSpec = directSpec;
  mat.userData.extraSamplers = h.extraSamplers ?? [];
  mat.userData.hero = true;
  mat.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, h.uniforms ?? {}, { uIblDiffuse: HERO_SHARED.uIblDiffuse, uDirectSpec: directSpec });
    const rep = (src: string, at: string, add: string, before = false) => {
      if (!src.includes(at)) throw new Error(`hero material ${h.key}: shader chunk ${at} not found`);
      return src.replace(at, before ? `${add}\n${at}` : `${at}\n${add}`);
    };
    let v = s.vertexShader, f = s.fragmentShader;
    v = rep(v, '#include <common>', `${h.shared ?? ''}\n${h.vertexPars ?? ''}`);
    if (h.vertex) v = rep(v, '#include <begin_vertex>', h.vertex);
    f = rep(f, '#include <common>', `uniform float uIblDiffuse;\nuniform float uDirectSpec;\n${h.shared ?? ''}\n${h.fragPars ?? ''}`);
    if (h.fragLate) f = rep(f, '#include <shadowmap_pars_fragment>', h.fragLate);
    if (h.color) f = rep(f, '#include <color_fragment>', h.color);
    if (h.rough) f = rep(f, '#include <metalnessmap_fragment>', h.rough);
    if (h.normal) f = rep(f, '#include <normal_fragment_maps>', h.normal);
    if (h.emissive) f = rep(f, '#include <emissivemap_fragment>', h.emissive);
    f = rep(f, '#include <lights_fragment_maps>', 'iblIrradiance *= uIblDiffuse;');
    f = rep(
      f,
      '#include <lights_fragment_end>',
      `reflectedLight.directSpecular *= uDirectSpec;
       #ifdef USE_CLEARCOAT
         clearcoatSpecularDirect *= uDirectSpec;
       #endif
       ${h.lit ?? ''}`,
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

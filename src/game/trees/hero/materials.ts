import * as THREE from 'three';
import { addWind, windDepth } from './wind';
import { addFade } from './fade';
import type { HeroSpecies } from './types';

// Materials of the hero trees. Textures are shared by every tree of a species (cached by URL).
// Bark: 4 own textures (albedo, normal, ORM = cavity/roughness/height, cover masks). Leaves:
// 2 own textures (leaflet albedo+alpha, leaflet normal). Both stay well under the 5-per-material
// budget and the engine's ~10 of 16 units.

const cache = new Map<string, THREE.Texture>();
/** largest texture side kept on the GPU (the low tier halves the 2048 px bark sets) */
let maxSide = 4096;
export function setHeroTextureLimit(px: number) {
  maxSide = px;
}
export function heroTexture(url: string, srgb: boolean, renderer?: THREE.WebGLRenderer) {
  const k = url + (srgb ? '|s' : '|l');
  let t = cache.get(k);
  if (!t) {
    const limit = maxSide;
    t = new THREE.TextureLoader().load(url, (tex) => {
      const im = tex.image as HTMLImageElement;
      if (im && im.width > limit && typeof document !== 'undefined') {
        // draw it down once on load: a quarter of the memory per halving
        const c = document.createElement('canvas');
        c.width = c.height = limit;
        c.getContext('2d')!.drawImage(im, 0, 0, limit, limit);
        tex.image = c;
        tex.needsUpdate = true;
      }
    });
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    t.anisotropy = Math.min(8, renderer?.capabilities.getMaxAnisotropy() ?? 4);
    cache.set(k, t);
  }
  return t;
}
/** bytes on the GPU of every loaded hero texture (RGBA8 with mips) */
export function heroTextureBytes() {
  let b = 0;
  for (const t of cache.values()) {
    const im = t.image as { width?: number; height?: number } | undefined;
    if (im?.width && im.height) b += im.width * im.height * 4 * 1.33;
  }
  return b;
}
/** resolves when every texture handed out so far has loaded */
export async function heroTexturesReady() {
  await Promise.all([...cache.values()].map((t) => (t.image ? Promise.resolve() : new Promise<void>((res) => { const c = () => (t.image ? res() : setTimeout(c, 50)); c(); }))));
}

const BASE = '/textures/trees/hero/';

/** shared uniforms for every bark material: the direction moss favours (the wet, shaded side) */
export const BARK_ENV = {
  uMossDir: { value: new THREE.Vector3(-0.6, 0, -0.8).normalize() },
};

/** dither cross-fade: 'attr' per instance (levels 1-3), or a uniform per object (the hero) */
export interface FadeOpt {
  fade?: 'attr' | 'uni';
  fadeU?: { value: number };
}

export function barkMaterial(sp: HeroSpecies, treeH: { value: number }, renderer?: THREE.WebGLRenderer, fo: FadeOpt = {}) {
  const map = heroTexture(`${BASE}${sp.id}_bark_a.webp`, true, renderer);
  const normalMap = heroTexture(`${BASE}${sp.id}_bark_n.webp`, false, renderer);
  const orm = heroTexture(`${BASE}${sp.id}_bark_o.webp`, false, renderer);
  const cover = heroTexture(`${BASE}bark_cover.webp`, false, renderer);
  const material = new THREE.MeshStandardMaterial({
    map,
    normalMap,
    normalScale: new THREE.Vector2(1.0, -1.0),
    aoMap: orm,
    aoMapIntensity: 1,
    roughnessMap: orm,
    roughness: 1,
    metalness: 0,
  });
  material.userData.extraSamplers = [cover];
  const u = {
    uCover: { value: cover },
    uCoverScale: { value: sp.bark.tile / 1.6 },
    uLichen: { value: sp.bark.lichen },
    uMoss: { value: sp.bark.moss },
    uAlgae: { value: sp.bark.algae },
    uTwig: { value: new THREE.Color('#6b6450') },
    uMossDir: BARK_ENV.uMossDir,
  };
  material.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, u);
    sh.vertexShader = sh.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
attribute vec4 info;
varying vec4 vInfo;
varying vec3 vHeroW;
varying vec3 vHeroN;`,
      )
      .replace(
        '#include <project_vertex>',
        `#include <project_vertex>
  vInfo = info;
  {
    mat4 mw = modelMatrix;
    #ifdef USE_INSTANCING
      mw = modelMatrix * instanceMatrix;
    #endif
    vHeroW = (mw * vec4(transformed, 1.0)).xyz;
    vHeroN = normalize(mat3(mw) * objectNormal);
  }`,
      );
    sh.fragmentShader = sh.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
uniform sampler2D uCover;
uniform float uCoverScale, uLichen, uMoss, uAlgae;
uniform vec3 uTwig, uMossDir;
varying vec4 vInfo;
varying vec3 vHeroW;
varying vec3 vHeroN;
float hHash(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float hNoise(vec3 x) {
  vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(hHash(i), hHash(i + vec3(1,0,0)), f.x), mix(hHash(i + vec3(0,1,0)), hHash(i + vec3(1,1,0)), f.x), f.y),
             mix(mix(hHash(i + vec3(0,0,1)), hHash(i + vec3(1,0,1)), f.x), mix(hHash(i + vec3(0,1,1)), hHash(i + vec3(1,1,1)), f.x), f.y), f.z);
}
float heroLichen = 0.0, heroMoss = 0.0;`,
      )
      .replace(
        '#include <map_fragment>',
        `#include <map_fragment>
  {
    float r = vInfo.x;
    float y = vHeroW.y;
    vec3 cv = texture2D(uCover, vMapUv * uCoverScale).rgb;
    vec3 cv2 = texture2D(uCover, vMapUv * uCoverScale * 0.37 + 0.31).rgb;
    // young twigs: smooth, grey-olive with pale lenticels instead of fissured bark
    float twig = 1.0 - smoothstep(0.012, 0.035, r);
    diffuseColor.rgb = mix(diffuseColor.rgb, uTwig * (0.85 + 0.3 * cv2.g), twig);
    // broad world-space variation so the tile never repeats visibly
    float big = hNoise(vHeroW * vec3(0.9, 0.25, 0.9)) * 0.6 + hNoise(vHeroW * 3.1) * 0.4;
    diffuseColor.rgb *= 0.86 + 0.28 * big;
    // algal film: a green-grey wash, strongest low on the bole and on the wet side
    float wetSide = clamp(dot(vHeroN, uMossDir) * 0.5 + 0.5, 0.0, 1.0);
    float algae = uAlgae * smoothstep(0.35, 0.75, hNoise(vHeroW * vec3(1.3, 0.4, 1.3))) * (0.5 + 0.5 * wetSide) * (1.0 - twig);
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.16, 0.19, 0.11), algae * 0.55);
    // crustose lichen: pale grey-green thalli with dark script lines, on trunk and big limbs
    float lt = 1.0 - uLichen;
    // thin crusts: the bark's relief and tone show through, edges break up into islands
    float edge = hNoise(vHeroW * 60.0) * 0.12 + hNoise(vHeroW * 17.0) * 0.1;
    float lich = smoothstep(lt, lt + 0.05, max(cv.r, cv2.r * 0.9) - edge) * smoothstep(0.03, 0.09, r) * (0.35 + 0.65 * big);
    float mott = hNoise(vHeroW * 35.0);
    vec3 lcol = mix(vec3(0.42, 0.45, 0.39), vec3(0.58, 0.6, 0.53), mott * 0.7 + cv2.g * 0.3);
    lcol *= 0.75 + 0.35 * texture2D(aoMap, vAoMapUv).r;
    lcol = mix(lcol, vec3(0.09, 0.09, 0.08), cv.b * 0.5);
    diffuseColor.rgb = mix(diffuseColor.rgb, lcol, lich * (0.55 + 0.3 * mott));
    heroLichen = lich;
    // moss: cushions on limb tops, the wet side and the foot of the bole, mostly in the fissures
    float where = max(max(smoothstep(0.35, 0.8, vHeroN.y) * smoothstep(0.06, 0.15, r), wetSide * 0.55), exp(-max(y, 0.0) / 0.5));
    float moss = smoothstep(0.55, 0.85, cv.g * where * (0.6 + 0.6 * uMoss) + (1.0 - texture2D(aoMap, vAoMapUv).r) * 0.25 * where) * (1.0 - lich) * (1.0 - twig);
    diffuseColor.rgb = mix(diffuseColor.rgb, mix(vec3(0.11, 0.15, 0.05), vec3(0.2, 0.24, 0.08), cv2.g), moss);
    heroMoss = moss;
    // soil splash at the foot
    diffuseColor.rgb *= mix(0.72, 1.0, smoothstep(0.0, 0.35, y));
  }`,
      )
      .replace(
        '#include <roughnessmap_fragment>',
        `#include <roughnessmap_fragment>
  roughnessFactor = mix(roughnessFactor, 0.92, heroLichen);
  roughnessFactor = mix(roughnessFactor, 1.0, heroMoss);`,
      )
      .replace(
        '#include <lights_fragment_end>',
        `#include <lights_fragment_end>
  // crown occlusion: limbs inside the crown see little sky
  reflectedLight.indirectDiffuse *= vInfo.w;
  reflectedLight.indirectSpecular *= vInfo.w;`,
      );
  };
  material.customProgramCacheKey = () => 'heroBark';
  addWind(material, treeH);
  const depth = windDepth(treeH, false);
  if (fo.fade) {
    addFade(material, fo.fade, fo.fadeU);
    addFade(depth, fo.fade, fo.fadeU);
  }
  return { material, depth };
}

/** light through the leaf blade for the direct (sun) light; needs `leafAux` (r = thickness) and uTransmit */
export const LEAF_TRANSMIT_GLSL = /* glsl */ `
void RE_Direct_Leaf(const in IncidentLight directLight, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in PhysicalMaterial material, inout ReflectedLight reflectedLight) {
  RE_Direct_Physical(directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight);
  // light through the blade: the side away from the sun glows where the leaf is thin
  float back = max(-dot(geometryNormal, directLight.direction), 0.0);
  float fwd = pow(max(dot(-geometryViewDir, directLight.direction), 0.0), 4.0);
  float thin = 1.0 - leafAux.r;
  vec3 tcol = material.diffuseColor * vec3(1.25, 1.55, 0.55) + vec3(0.02, 0.035, 0.0);
  reflectedLight.directDiffuse += directLight.color * tcol * thin * uTransmit * (0.45 * back + 1.2 * fwd * back);
}
#undef RE_Direct
#define RE_Direct RE_Direct_Leaf`;

/**
 * Brightness of the baked levels against the modelled hero leaves, measured as the mean sunlit crown
 * colour of the same tree at each level from the same camera (tree_lods sheet). Spray cards (levels
 * 1-2) and the impostor (level 3) are scaled to match the hero, so a dissolve changes detail, not tone.
 */
export const LEVEL_GAIN = {
  // 2026-12-09, lodClose at 22 m, mean colour of every crown pixel against the sky, angsana:
  // L0 42.4, L1 35.1, L2 37.7, L3 42.2 (luma, sRGB 0-255; L1 at gain 0.93, L2 toned 0.96). The cards
  // show more of the shaded inner crown than the hero; a gain on their albedo closes part of it.
  spray: { value: 1.1 },
  leafCard: { value: 1.0 },
  impostor: { value: 1.0 },
};

/** shared leaf uniforms: translucency strength (set lower at dusk when the sun is gone) */
export const LEAF_ENV = {
  uTransmit: { value: 1.0 },
};

/**
 * Leaf material: the atlas (albedo, normal, aux = thickness / alpha / gloss), two-sided with a
 * paler matte lower side, a waxy specular upper side, light through the blade when back-lit
 * (thin parts glow yellow-green, veins stay dark), and the crown occlusion per instance.
 */
export function leafMaterial(sp: HeroSpecies, treeH: { value: number }, renderer?: THREE.WebGLRenderer, card?: { albedo: THREE.Texture; normal: THREE.Texture }, fo: FadeOpt & { perLeaf?: boolean } = {}) {
  // perLeaf: one card per leaf (baked leaf atlas), instanced like the modelled leaves
  const perLeaf = !!(card && fo.perLeaf);
  const map = card ? card.albedo : heroTexture(`${BASE}${sp.id}_leaf_a.webp`, true, renderer);
  const normalMap = card ? card.normal : heroTexture(`${BASE}${sp.id}_leaf_n.webp`, false, renderer);
  const aux = card ? null : heroTexture(`${BASE}${sp.id}_leaf_x.webp`, false, renderer);
  if (aux) for (const t of [map, normalMap, aux]) t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
  const material = new THREE.MeshStandardMaterial({
    map,
    normalMap,
    normalScale: card ? new THREE.Vector2(1, 1) : new THREE.Vector2(0.8, -0.8),
    alphaMap: aux,
    alphaTest: card ? 0.4 : 0.45,
    side: THREE.DoubleSide,
    roughness: 0.5,
    metalness: 0,
    vertexColors: !!card && !perLeaf,
  });
  const u = {
    uAux: { value: aux ?? map },
    uLower: { value: new THREE.Color(sp.leaf.lower) },
    uGloss: { value: sp.leaf.gloss },
    uTransmit: LEAF_ENV.uTransmit,
    uCardGain: perLeaf ? LEVEL_GAIN.leafCard : LEVEL_GAIN.spray,
  };
  material.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, u);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float leafAO;\nvarying float vLeafAO;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvLeafAO = leafAO;');
    sh.fragmentShader = sh.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
uniform sampler2D uAux;
uniform vec3 uLower;
uniform float uGloss, uTransmit, uCardGain;
varying float vLeafAO;
vec3 leafAux;`,
      )
      .replace(
        '#include <map_fragment>',
        `#include <map_fragment>
  #ifdef HERO_CARD_MAT
  leafAux = vec3(0.35, 1.0, 0.6);
  diffuseColor.rgb *= uCardGain;
  #else
  leafAux = texture2D(uAux, vMapUv).rgb;
  #endif
  if (!gl_FrontFacing) {
    // lower side: paler, greyer, veins standing out
    float lum = dot(diffuseColor.rgb, vec3(0.3, 0.6, 0.1));
    diffuseColor.rgb = mix(diffuseColor.rgb, uLower * (0.55 + 2.2 * lum), 0.75);
  }`,
      )
      .replace(
        '#include <alphatest_fragment>',
        `{
    // keep the leaves' coverage in the smaller mips: an alpha-tested cut-out thins out with
    // distance as its mips average alpha toward zero (the crown went see-through at 20-30 m);
    // scale alpha up with the mip level actually sampled (after B. Golus, "Anti-aliased alpha test")
    vec2 hSz = vec2(textureSize(map, 0));
    vec2 hDx = dFdx(vMapUv * hSz), hDy = dFdy(vMapUv * hSz);
    float hLod = max(0.0, 0.5 * log2(max(dot(hDx, hDx), dot(hDy, hDy))));
    diffuseColor.a *= 1.0 + hLod * 0.28;
  }
  #include <alphatest_fragment>`,
      )
      .replace(
        '#include <roughnessmap_fragment>',
        `#include <roughnessmap_fragment>
  roughnessFactor = gl_FrontFacing ? mix(0.64, 0.4, uGloss * leafAux.b) : 0.74;`,
      )
      .replace(
        '#include <lights_physical_pars_fragment>',
        `#include <lights_physical_pars_fragment>
${LEAF_TRANSMIT_GLSL}`,
      )
      .replace(
        '#include <lights_fragment_end>',
        `#include <lights_fragment_end>
  reflectedLight.indirectDiffuse *= vLeafAO;
  reflectedLight.indirectSpecular *= vLeafAO * vLeafAO;`,
      );
  };
  if (card) material.defines = { HERO_CARD_MAT: '' };
  material.customProgramCacheKey = () => (perLeaf ? 'heroLeafCard' : card ? 'heroCard' : 'heroLeaf');
  const windKind = card && !perLeaf ? 'card' : true;
  addWind(material, treeH, windKind);
  const depth = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, alphaMap: aux, map: card ? map : null, alphaTest: 0.45, side: THREE.DoubleSide });
  addWind(depth, treeH, windKind);
  if (fo.fade) {
    addFade(material, fo.fade, fo.fadeU);
    addFade(depth, fo.fade, fo.fadeU);
  }
  return { material, depth };
}

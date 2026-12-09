import * as THREE from 'three';

/**
 * Materials of the hero landmarks. Every hero building shares the same few texture sets, authored
 * in code by tools/workshop/bake/recipes/heroTemple.ts (public/textures/objects/hero_*.webp):
 *
 *   glaze  roof-tile atlas: glaze lightness, crazing, pinholes, chipped rims with the biscuit showing
 *   paint  lacquer / paint film: brush drag, hairline crazing, flakes showing the putty ground
 *   gold   gold leaf in 8 cm squares over red bole
 *   stone  bush-hammered light grey granite
 *   weather (shared by all) low and fine noise fields and bird-mark splats
 *
 * Samplers per material: map, normalMap, ORM (roughnessMap slot: R occlusion, G roughness,
 * B metalness for gold, else the "film" mask), weather = 4 (the engine keeps about 10 of 16).
 * Colour comes per vertex (merged meshes) or per instance (tiles, brackets); the film mask keeps
 * chips and flakes their own colour. Weathering is computed in the shader in world space so it
 * runs across every part without extra textures:
 *   dust      on upward faces, heaviest where sheltered (bracket tops), grain from the weather map
 *   algae     a dark green-black band at the foot of stone and walls, ragged top edge
 *   birdMarks white-grey splats on ledges and sills facing up
 *   fade      sun fading of lacquer on faces open to the sky: paler, pinker, rougher
 * Night: up to 24 spot lights (column uplights, eave and lantern light) are summed in the same
 * physical BRDF, only in these materials (the approach of src/game/floodLights.ts), switched by the
 * game's time of day.
 */

export type HeroSet = 'glaze' | 'paint' | 'gold' | 'stone';
export interface HeroMatOpts {
  set: HeroSet;
  /** roughness multiplier (1 = as baked) */
  rough?: number;
  /** 0..1 amounts */
  dust?: number;
  algae?: number;
  bird?: number;
  fade?: number;
  /** rain streaks down vertical faces */
  streaks?: number;
  /** soot and rain runs on walls just below each ledge and eave line (the wash heights), 0..1 */
  drip?: number;
  /** chalking of the lacquer in full sun (a pale bloom over the faded film), 0..1 */
  chalk?: number;
  /** dirt and moss lying in the channels (pan tiles), 0..1 */
  moss?: number;
  /** night eave wash: weight on walls and on faces turned down (soffits, bracket sets) */
  washWall?: number;
  washUnder?: number;
  /** metalness for a non-gold set (gilt bronze on the paint set: smooth, no leaf squares) */
  metal?: number;
  /** emissive colour (sRGB hex) and strength by night, e.g. lit lantern silk */
  glow?: [string, number];
  /** strength by day of the glow (paper lanterns glow faintly through the day) */
  dayGlow?: number;
  side?: THREE.Side;
  /** level: 0 hero (all maps), 1 near (no normal map), 2 far (albedo only) */
  level?: 0 | 1 | 2;
  /** level-of-detail slot (0 hero .. 3 far): each slot has its own cross-fade uniform (heroFade) */
  slot?: number;
  /** override the colour of the film mask's other side (the biscuit / putty), when tinted per vertex */
  name?: string;
}

/** metres per repeat of each tiling set; the glaze is an atlas mapped per tile (repeat 1) */
const TILE: Record<HeroSet, number> = { glaze: 1, paint: 1, gold: 0.24, stone: 1.2 };

export const HERO_TEX_DIR = '/textures/objects/';
const loader = new THREE.TextureLoader();
const texCache = new Map<string, THREE.Texture>();
const tier = (): 'low' | 'medium' | 'high' => ((window as any).__zb?.quality?.tier ?? 'medium');

function tex(file: string, srgb: boolean, repeat: number): THREE.Texture {
  const lo = tier() === 'low' && !file.startsWith('hero_weather') ? '.lo' : '';
  const name = file.replace(/\.webp$/, lo + '.webp');
  const key = name + ':' + repeat;
  let t = texCache.get(key);
  if (t) return t;
  t = loader.load(HERO_TEX_DIR + name);
  t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  t.wrapS = t.wrapT = repeat === 1 && file.startsWith('hero_glaze') ? THREE.ClampToEdgeWrapping : THREE.RepeatWrapping;
  t.repeat.set(1 / repeat, 1 / repeat);
  t.anisotropy = 8;
  texCache.set(key, t);
  return t;
}

/** Night lights shared by the hero materials of one building. */
export interface HeroLight {
  p: THREE.Vector3;
  dir: THREE.Vector3;
  color: THREE.Color;
  /** cos of outer, cos of inner half-angle, reach (m, half fall-off distance) */
  cone: THREE.Vector3;
}
export const MAXL = 24;
const lightU = {
  uHLP: { value: Array.from({ length: MAXL }, () => new THREE.Vector3()) },
  uHLD: { value: Array.from({ length: MAXL }, () => new THREE.Vector3(0, -1, 0)) },
  uHLC: { value: Array.from({ length: MAXL }, () => new THREE.Vector3()) },
  uHLK: { value: Array.from({ length: MAXL }, () => new THREE.Vector3(0, 1, 1)) },
  uHLN: { value: 0 },
  uHGround: { value: 0 },
  // eave and balcony wash: warm light rising from each line (y), within a radius of the building
  uHWy: { value: new Array(8).fill(-1e4) as number[] },
  uHWc: { value: new THREE.Vector3() },
  uHWa: { value: new THREE.Vector4(0, 0, 0, 2) },
};
let nLights = 0;
/**
 * Cross-fade between levels of detail, one uniform per slot (0 hero, 1 near, 2 mid, 3 far):
 * x = how much of the level is drawn (0..1), y = 0 for the incoming level (keeps the dither cells
 * below x), 1 for the outgoing one (keeps the cells at or above 1 - x). With x_out = 1 - x_in the two
 * levels cover each pixel exactly once, so a switch never shows a hole or a double surface.
 */
export const heroFade = [0, 1, 2, 3].map(() => ({ value: new THREE.Vector2(1, 0) }));
/** Sets the building's night lights (world space). Call once after placing the building. */
export interface HeroWash { center: [number, number]; radius: number; heights: number[]; color: THREE.Color; rise: number }
export function setHeroLights(lights: HeroLight[], groundY = 0, wash?: HeroWash) {
  if (wash) {
    for (let i = 0; i < 8; i++) lightU.uHWy.value[i] = wash.heights[i] ?? -1e4;
    lightU.uHWc.value.set(wash.color.r, wash.color.g, wash.color.b);
    lightU.uHWa.value.set(wash.center[0], wash.center[1], wash.radius, wash.rise);
  }
  nLights = Math.min(MAXL, lights.length);
  for (let i = 0; i < MAXL; i++) {
    const l = lights[i];
    lightU.uHLP.value[i].copy(l ? l.p : new THREE.Vector3());
    lightU.uHLD.value[i].copy(l ? l.dir.clone().normalize() : new THREE.Vector3(0, -1, 0));
    lightU.uHLC.value[i].set(l ? l.color.r : 0, l ? l.color.g : 0, l ? l.color.b : 0);
    lightU.uHLK.value[i].copy(l ? l.cone : new THREE.Vector3(0, 1, 1));
  }
  lightU.uHGround.value = groundY;
}
let poll = 0;
const glowMats: { m: THREE.MeshStandardMaterial; night: number; day: number }[] = [];
/** a material outside the hero set that switches its emissive with the hero night (e.g. the name boards) */
export function registerHeroGlow(m: THREE.MeshStandardMaterial, night: number, day = 0) { glowMats.push({ m, night, day }); m.emissiveIntensity = lightU.uHLN.value > 0.5 ? night : day; startPoll(); }
/** night on/off (the game's time of day is polled; the workshop calls this directly) */
export function setHeroNight(on: boolean) {
  lightU.uHLN.value = on ? 1 : 0;
  for (const g of glowMats) g.m.emissiveIntensity = on ? g.night : g.day;
}
function startPoll() {
  if (poll || typeof window === 'undefined') return;
  poll = window.setInterval(() => {
    const tod = (window as any).__zb?.timeOfDay;
    if (tod === undefined) return;
    const on = tod === 'night';
    if ((lightU.uHLN.value > 0.5) !== on) setHeroNight(on);
  }, 400);
}

const mats = new Map<string, THREE.MeshStandardMaterial>();

export function heroMaterial(o: HeroMatOpts): THREE.MeshStandardMaterial {
  const level = o.level ?? 0;
  const key = JSON.stringify({ ...o, level });
  const hit = mats.get(key);
  if (hit) return hit;
  startPoll();
  const set = o.set, rep = TILE[set];
  const m = new THREE.MeshStandardMaterial({ side: o.side ?? THREE.FrontSide, vertexColors: true });
  m.name = o.name ?? `hero:${set}:L${level}`;
  m.map = tex(`hero_${set}_a.webp`, true, rep);
  if (level < 2) m.roughnessMap = tex(`hero_${set}_o.webp`, false, rep);
  if (level < 1) m.normalMap = tex(`hero_${set}_n.webp`, false, rep);
  m.roughness = o.rough ?? 1;
  m.metalness = set === 'gold' ? 1 : o.metal ?? 0;
  if (o.glow) {
    m.emissive = new THREE.Color(o.glow[0]);
    m.emissiveIntensity = o.dayGlow ?? 0;
    glowMats.push({ m, night: o.glow[1], day: o.dayGlow ?? 0 });
  }
  const weather = tex('hero_weather.webp', false, 1);
  m.userData.extraSamplers = [weather];
  const wk = new THREE.Vector4(o.dust ?? 0, o.algae ?? 0, o.bird ?? 0, o.fade ?? 0);
  const wk2 = new THREE.Vector4(o.drip ?? 0, o.chalk ?? 0, o.moss ?? 0, 0);
  const wash = new THREE.Vector2(o.washWall ?? 0.55, o.washUnder ?? 1.5);
  const uni = { uWeather: { value: weather }, uWk: { value: wk }, uWk2: { value: wk2 }, uWash: { value: wash }, uWs: { value: o.streaks ?? 0 }, uHFade: heroFade[o.slot ?? level], ...lightU };
  const tinted = set !== 'gold';
  const nL = MAXL;
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, uni);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vHW;\nvarying vec3 vHN;')
      .replace(
        '#include <project_vertex>',
        `#include <project_vertex>
{
  vec4 hw = vec4(transformed, 1.0);
  vec3 hn = objectNormal;
  #ifdef USE_INSTANCING
  hw = instanceMatrix * hw;
  hn = mat3(instanceMatrix) * hn;
  #endif
  vHW = (modelMatrix * hw).xyz;
  vHN = normalize(mat3(modelMatrix) * hn);
}`
      );
    let f = sh.fragmentShader;
    f = f.replace(
      '#include <common>',
      `#include <common>
varying vec3 vHW; varying vec3 vHN;
uniform sampler2D uWeather; uniform vec4 uWk; uniform vec4 uWk2; uniform vec2 uWash; uniform float uHGround; uniform float uWs;
uniform vec3 uHLP[${nL}]; uniform vec3 uHLD[${nL}]; uniform vec3 uHLC[${nL}]; uniform vec3 uHLK[${nL}]; uniform float uHLN;
uniform float uHWy[8]; uniform vec3 uHWc; uniform vec4 uHWa; uniform vec2 uHFade;
float heroB2(vec2 a) { a = floor(a); return fract(dot(a, vec2(0.5, a.y * 0.75))); }
float heroBayer(vec2 a) { return heroB2(0.5 * a) * 0.25 + heroB2(a) + 0.5 / 16.0; }
vec4 heroW(float s) {
  // weather fields projected along the dominant world axis, at scale s (repeats per metre)
  vec3 an = abs(vHN);
  vec2 p = an.y > max(an.x, an.z) ? vHW.xz : (an.x > an.z ? vHW.zy : vHW.xy);
  return texture2D(uWeather, p * s);
}`
    );
    // level-of-detail cross-fade (heroFade): an ordered dither, complementary between the two levels
    f = f.replace(
      '#include <clipping_planes_fragment>',
      `#include <clipping_planes_fragment>
if (uHFade.x < 0.999) {
  float hb = fract(heroBayer(gl_FragCoord.xy));
  if (uHFade.y < 0.5 ? hb >= uHFade.x : hb < 1.0 - uHFade.x) discard;
}`
    );
    // colour: per-vertex / per-instance tint on the film, the film mask (ORM blue) keeps chips untinted
    f = f.replace(
      '#include <color_fragment>',
      `#if defined( USE_COLOR ) || defined( USE_INSTANCING_COLOR )
  ${tinted ? `{
    #ifdef USE_ROUGHNESSMAP
    float film = texture2D( roughnessMap, vRoughnessMapUv ).b;
    #else
    float film = 1.0;
    #endif
    diffuseColor.rgb *= mix( vec3( 1.0 ), vColor.rgb, film );
  }` : 'diffuseColor.rgb *= vColor.rgb;'}
#endif`
    );
    f = f.replace(
      '#include <roughnessmap_fragment>',
      `#include <roughnessmap_fragment>
{
  vec4 wL = heroW(0.31);
  vec4 wF = heroW(2.3);
  float up = clamp(vHN.y, 0.0, 1.0);
  // sun fade on lacquer open to the sky
  float fade = uWk.w * (0.45 + 0.55 * up) * (0.6 + 0.8 * wL.r);
  vec3 faded = mix(diffuseColor.rgb, vec3(dot(diffuseColor.rgb, vec3(0.3, 0.55, 0.15))) * vec3(1.25, 1.05, 1.0) + 0.04, 0.55);
  diffuseColor.rgb = mix(diffuseColor.rgb, faded, clamp(fade, 0.0, 1.0));
  roughnessFactor = mix(roughnessFactor, min(1.0, roughnessFactor + 0.25), clamp(fade, 0.0, 1.0));
  // dust on faces turned up: a grey-beige film, patchy, thickest in sheltered pockets (fine grain from wF)
  float dust = uWk.x * smoothstep(0.35, 0.85, up) * smoothstep(0.2, 0.7, wF.g * 0.8 + wL.r * 0.5);
  dust *= 0.75 + 0.5 * texture2D(uWeather, vHW.xz * 17.0).g;
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.36, 0.33, 0.28), clamp(dust, 0.0, 0.9));
  roughnessFactor = mix(roughnessFactor, 0.97, clamp(dust * 1.5, 0.0, 1.0));
  // large, soft tone drift of the paint film (touch-ups, uneven weathering)
  diffuseColor.rgb *= 0.94 + 0.12 * wL.r;
  // algae at the foot, ragged top edge, darkest in the lowest few centimetres
  float hgt = vHW.y - uHGround;
  float alg = uWk.y * (1.0 - smoothstep(0.02, 0.18 + 0.55 * wL.r, hgt)) * (0.55 + 0.6 * wF.g) * (1.0 - 0.6 * up);
  diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.32, 0.36, 0.27), clamp(alg, 0.0, 0.9));
  roughnessFactor = mix(roughnessFactor, 1.0, clamp(alg, 0.0, 1.0));
  // rain streaks: thin dark runs down vertical faces, in bands (where water leaves the ledges above)
  if (uWs > 0.0) {
    float vert = 1.0 - smoothstep(0.25, 0.5, abs(vHN.y));
    vec2 sp = (abs(vHN.x) > abs(vHN.z) ? vHW.zy : vHW.xy) * vec2(2.6, 0.09);
    float st = texture2D(uWeather, sp).g * (0.4 + texture2D(uWeather, sp * vec2(0.37, 0.6) + 0.31).r);
    float band = smoothstep(0.45, 0.7, texture2D(uWeather, sp * vec2(0.12, 0.5) + 0.7).r); // only below some ledges
    float streak = uWs * vert * band * smoothstep(0.4, 0.75, st);
    diffuseColor.rgb *= 1.0 - 0.22 * streak;
    roughnessFactor = mix(roughnessFactor, 0.9, streak);
  }
  // chalking: the faded lacquer in full sun blooms pale and dry, mottled at the scale of a hand
  if (uWk2.y > 0.0) {
    float ch = uWk2.y * clamp(fade, 0.0, 1.0) * smoothstep(0.25, 0.75, wF.r * 0.6 + wL.g * 0.6);
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.62, 0.5, 0.48) * (0.9 + 0.2 * wF.g), clamp(ch, 0.0, 0.6));
    roughnessFactor = mix(roughnessFactor, 1.0, clamp(ch * 1.5, 0.0, 1.0));
  }
  // soot and rain runs below each ledge and eave line: water and dirt leave the ledge at the drip
  // points and run down the wall under it, darkest at the top, broken into runs
  if (uWk2.x > 0.0 && abs(vHN.y) < 0.4) {
    float below = 1e4;
    for (int i = 0; i < 8; i++) { float dy = uHWy[i] - vHW.y; if (dy > 0.0) below = min(below, dy); }
    vec2 sp = (abs(vHN.x) > abs(vHN.z) ? vHW.zy : vHW.xy);
    float runs = texture2D(uWeather, vec2(sp.x * 1.7, 0.37)).g * 0.7 + texture2D(uWeather, vec2(sp.x * 5.3, 0.61)).r * 0.5;
    float len = 0.35 + 1.6 * texture2D(uWeather, vec2(sp.x * 0.9, 0.13)).r;
    float dr = uWk2.x * smoothstep(0.45, 0.8, runs) * (1.0 - smoothstep(0.0, len, below)) * (below < 1e3 ? 1.0 : 0.0);
    dr += uWk2.x * 0.35 * (1.0 - smoothstep(0.0, 0.25, below)); // the band right under the ledge
    diffuseColor.rgb *= 1.0 - 0.32 * clamp(dr, 0.0, 1.0);
    diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.9, 0.92, 0.95), clamp(dr, 0.0, 1.0)); // a grey cast of soot
  }
  // dirt and moss in the channels: dark grime with a little green, heavier towards the eave and in patches
  if (uWk2.z > 0.0) {
    float mo = uWk2.z * smoothstep(0.35, 0.75, wL.g * 0.7 + wF.r * 0.5) * (0.6 + 0.4 * up);
    diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.55, 0.62, 0.5), clamp(mo, 0.0, 0.8));
    roughnessFactor = mix(roughnessFactor, 1.0, clamp(mo, 0.0, 1.0));
  }
  // bird marks on ledges facing up: chalky white splats, broken up by the fine field
  vec4 wB = heroW(0.9);
  float bmask = uWk.z * smoothstep(0.82, 0.97, up);
  float splat = smoothstep(0.35, 0.55, wB.b) * smoothstep(0.3, 0.6, texture2D(uWeather, vHW.xz * 11.0).g);
  vec3 birdCol = mix(vec3(0.6, 0.59, 0.55), vec3(0.85, 0.84, 0.8), smoothstep(0.5, 0.8, wB.b));
  diffuseColor.rgb = mix(diffuseColor.rgb, birdCol, clamp(bmask * splat, 0.0, 0.95));
  roughnessFactor = mix(roughnessFactor, 0.9, clamp(bmask * splat, 0.0, 1.0));
}`
    );
    if (set === 'gold') f = f.replace('#include <metalnessmap_fragment>', `float metalnessFactor = metalness;
#ifdef USE_ROUGHNESSMAP
metalnessFactor *= texelRoughness.b;
#endif`);
    f = f.replace(
      '#include <aomap_fragment>',
      `#ifdef USE_ROUGHNESSMAP
{
  float hAo = texelRoughness.r;
  reflectedLight.indirectDiffuse *= hAo;
  #if defined( USE_ENVMAP ) && defined( STANDARD )
  reflectedLight.indirectSpecular *= computeSpecularOcclusion( saturate( dot( geometryNormal, geometryViewDir ) ), hAo, material.roughness );
  #endif
}
#endif
#include <aomap_fragment>`
    );
    f = f.replace(
      '#include <lights_fragment_end>',
      `if (uHLN > 0.5) {
  for (int i = 0; i < ${nL}; i++) {
    if (uHLC[i].r + uHLC[i].g + uHLC[i].b <= 0.0) continue;
    vec3 lv = (viewMatrix * vec4(uHLP[i], 1.0)).xyz - geometryPosition;
    float d = length(lv);
    vec3 L = lv / d;
    vec3 sd = normalize((viewMatrix * vec4(uHLD[i], 0.0)).xyz);
    float cone = smoothstep(uHLK[i].x, uHLK[i].y, dot(-L, sd));
    float att = 1.0 / (1.0 + (d / uHLK[i].z) * (d / uHLK[i].z));
    IncidentLight hli;
    hli.color = uHLC[i] * (cone * att);
    hli.direction = L;
    hli.visible = true;
    RE_Direct( hli, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );
  }
  // eave wash: each line lights the wall, the brackets and the soffit above it, fading over uHWa.w metres
  if (length(vHW.xz - uHWa.xy) < uHWa.z) {
    float wsum = 0.0;
    for (int i = 0; i < 8; i++) {
      float d = vHW.y - uHWy[i];
      if (d > 0.0 && d < uHWa.w) { float k = 1.0 - d / uHWa.w; wsum += k * k; }
    }
    // walls take a softer wash, faces turned down (soffits, bracket sets) take it head-on (the approach and
    // weights of src/game/floodLights.ts on the night photographs)
    float facing = uWash.x * (1.0 - abs(vHN.y)) + uWash.y * max(-vHN.y, 0.0);
    reflectedLight.directDiffuse += BRDF_Lambert( material.diffuseColor ) * uHWc * (wsum * facing);
  }
}
#include <lights_fragment_end>`
    );
    sh.fragmentShader = f;
  };
  m.customProgramCacheKey = () => `hero-${set}-${level}-${nL}`;
  mats.set(key, m);
  return m;
}

/** sRGB hex -> linear colour, for vertex and instance colours */
export const lin = (hex: string) => new THREE.Color(hex);

/** The level-of-detail cross-fade (heroFade) on a material outside the hero set (the name boards). */
export function addHeroFade(m: THREE.Material, slot: number) {
  const prev = m.onBeforeCompile;
  m.onBeforeCompile = (sh, r) => {
    prev.call(m, sh, r);
    sh.uniforms.uHFade = heroFade[slot];
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
uniform vec2 uHFade;
float heroB2(vec2 a) { a = floor(a); return fract(dot(a, vec2(0.5, a.y * 0.75))); }
float heroBayer(vec2 a) { return heroB2(0.5 * a) * 0.25 + heroB2(a) + 0.5 / 16.0; }`)
      .replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>
if (uHFade.x < 0.999) {
  float hb = fract(heroBayer(gl_FragCoord.xy));
  if (uHFade.y < 0.5 ? hb >= uHFade.x : hb < 1.0 - uHFade.x) discard;
}`);
  };
  m.customProgramCacheKey = () => 'heroFadeBoard';
  m.needsUpdate = true;
}

/** Every texture the hero materials have asked for (to upload them ahead of the first view). */
export function heroTextures(): THREE.Texture[] {
  return [...texCache.values()];
}

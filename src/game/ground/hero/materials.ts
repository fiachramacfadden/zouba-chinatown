// Hero ground, pass 3 (surfaces): the materials of the street floor.
//
// Each is a MeshStandardMaterial patched in onBeforeCompile, so the engine's shadows, world AO, GI,
// night light field and fog all apply as on every other surface. The hero shaders replace the
// engine's generic rain pass (worldAO.ts WET) with their own (define ZB_OWN_WET) and add the planar
// reflection of the street (wet.ts) to the specular light.
//
// Samplers of our own, per material (the engine already binds about 10 of the 16):
//   asphalt  asphalt_a, asphalt_n, L1, L2, reflection            5
//   paving   micro, L1, L2, reflection                            4
//   kerb     micro, L2, reflection                                3
import * as THREE from 'three';
import { HG_BUMP, HG_COMMON } from './glsl';
import { heroTextures, type HeroTier } from './textures';
import type { Layout } from './layout';
import { heroWet, REFL_GLSL_PARS, REFL_GLSL_APPLY } from './wet';

export interface HeroMatOpts {
  tier: HeroTier;
  layout: Layout;
}

const VERT_PARS = /* glsl */ `
varying vec3 vHgL;
varying vec3 vHgW;
`;
const VERT_MAIN = /* glsl */ `
vHgL = position;
vHgW = (modelMatrix * vec4(position, 1.0)).xyz;
`;

/** the uniforms every hero material shares (by reference) */
function baseUniforms(o: HeroMatOpts) {
  const L = o.layout;
  const [ux, uz] = L.sec.d.u;
  return {
    hgL1: { value: L.l1 },
    hgL2: { value: L.l2 },
    hgBox: { value: new THREE.Vector4(L.s0, L.c0, 1 / (L.W * L.texel), 1 / (L.H * L.texel)) },
    hgU: { value: new THREE.Vector2(ux, uz) },
    hgWet: heroWet.wet,
    hgRefl: heroWet.tex,
    hgReflMat: heroWet.mat,
    hgReflOn: heroWet.on,
  };
}

const FRAG_PARS = /* glsl */ `
varying vec3 vHgL;
varying vec3 vHgW;
uniform sampler2D hgL1, hgL2;
uniform vec4 hgBox;
uniform vec2 hgU;
uniform float hgWet;
${HG_COMMON}
${HG_BUMP}
${REFL_GLSL_PARS}
float hgRough = 1.0;
vec3 hgNL = vec3(0.0, 1.0, 0.0);
float hgHB = 0.0;     // bump height from layout features (m)
float hgPud = 0.0;    // standing water 0..1
float hgWetF = 0.0;   // wet film 0..1
float hgSpec = 0.5;   // specular level
vec3 hgToW(vec3 n) { return vec3(hgU.x * n.x - hgU.y * n.z, n.y, hgU.y * n.x + hgU.x * n.z); }
vec3 hgCamL() { vec3 d = cameraPosition - vHgW; return vec3(hgU.x * d.x + hgU.y * d.z, d.y, -hgU.y * d.x + hgU.x * d.z); }
`;

/** wet surface model: shared by every hero floor. In: base colour, roughness, porosity (0 sealed..1 open),
 * water depth the spot can hold (0..1 of 12 mm), micro height (0..1), damp. */
const WET_FN = /* glsl */ `
void hgWetten(inout vec3 col, inout float rough, float poro, float depth, float micro, float damp, vec2 p, float filmR) {
  float w = clamp(hgWet, 0.0, 1.0);
  // a porous surface soaks and darkens before it shines; tops of the texture dry first
  float film = clamp(max(w * 1.15 - micro * 0.35 * (1.0 - w), damp * 0.85), 0.0, 1.0);
  // standing water: the low spots fill as it rains; the rim wavers with the texture under it
  float lvl = 0.06 + 0.32 * (1.0 - w);
  float pud = w > 0.02 ? smoothstep(lvl, lvl + 0.05, depth + (micro - 0.5) * 0.06 + (hgN(p * 3.1) - 0.5) * 0.05) : 0.0;
  col *= mix(1.0, mix(0.82, 0.5, poro), film);
  col *= mix(1.0, 0.82, pud);
  // a drying puddle leaves a darker, saturated rim just outside the water
  float x = depth + (micro - 0.5) * 0.06;
  float rim = w > 0.02 ? smoothstep(lvl - 0.1, lvl, x) * (1.0 - pud) : 0.0;
  col *= 1.0 - 0.18 * rim * poro;
  // the film follows the texture: an open asphalt or paver face stays a rough mirror (smeared streaks),
  // only standing water is smooth
  rough = mix(rough, mix(0.5, filmR, w) + micro * 0.25 * (1.0 - pud) + poro * 0.08, film);
  rough = mix(rough, 0.03, pud);
  hgWetF = film;
  hgPud = pud;
}
`;

const NORMAL_APPLY = /* glsl */ `
{
  vec3 nW = normalize(hgToW(hgNL));
  nW = mix(nW, vec3(0.0, 1.0, 0.0), hgPud * 0.92);
  normal = normalize((viewMatrix * vec4(nW, 0.0)).xyz);
  normal = hgBump(-vViewPosition, normal, hgHB * (1.0 - hgPud), faceDirection);
}
`;

function patch(m: THREE.MeshStandardMaterial, key: string, extraUniforms: Record<string, THREE.IUniform>, o: HeroMatOpts, pars: string, body: string) {
  const uniforms = { ...baseUniforms(o), ...extraUniforms };
  m.userData.extraSamplers = Object.values(uniforms).filter((u) => (u.value as THREE.Texture)?.isTexture).map((u) => u.value);
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, uniforms);
    sh.defines = { ...(sh.defines ?? {}), ZB_OWN_WET: '' };
    const dbg = (globalThis as { __hgDebug?: number }).__hgDebug;
    if (dbg) sh.defines.HG_DEBUG = String(dbg);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\n' + VERT_PARS)
      .replace('#include <begin_vertex>', '#include <begin_vertex>\n' + VERT_MAIN);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\n' + FRAG_PARS + WET_FN + pars)
      .replace('#include <map_fragment>', '#include <map_fragment>\n' + body)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n  roughnessFactor = hgRough;')
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n' + NORMAL_APPLY)
      .replace('#include <lights_fragment_maps>', '#include <lights_fragment_maps>\n' + REFL_GLSL_APPLY);
  };
  m.customProgramCacheKey = () => 'hero' + key + o.tier;
}

// ------------------------------------------------------------------------------------------ asphalt
export function makeAsphaltMaterial(o: HeroMatOpts) {
  const tx = heroTextures(o.tier);
  const m = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 1, metalness: 0 });
  m.userData.giAlbedo = new THREE.Color().setRGB(0.1, 0.1, 0.098);
  const POM = o.tier === 'high' ? 10 : o.tier === 'medium' ? 6 : 0;
  patch(m, 'Asph', { hgA: { value: tx.asphA }, hgNm: { value: tx.asphN } }, o, /* glsl */ `
uniform sampler2D hgA, hgNm;
`, /* glsl */ `
{
  vec2 p = vHgL.xz;                     // s, c (m)
  vec2 luv = (p - hgBox.xy) * hgBox.zw;
  vec4 L1 = texture2D(hgL1, luv), L2 = texture2D(hgL2, luv);
  float dCrack = L1.r * 0.08, dSeal = L1.g * 0.15, sdP = (L1.b - 0.5) * 0.5;
  float inP = smoothstep(-0.002, 0.002, sdP);
  // a patch is a different batch: its own placement of the aggregate
  const float TILE = 0.5;
  vec2 uv = p / TILE + inP * vec2(0.413, 0.177) + step(0.0, sdP) * floor(p.x * 0.37) * 0.29;
  vec2 dx = dFdx(uv), dy = dFdy(uv);
  HexCells hc = hexCells(uv);
  // parallax: march the aggregate height along the view ray when close
  vec3 Vl = hgCamL();
  float dist = length(Vl);
  vec3 V = Vl / dist;
#if ${POM} > 0
  if (dist < 7.0) {
    const float RELIEF = 0.006 / TILE;          // 6 mm of relief, in texture units
    float fade = 1.0 - smoothstep(4.0, 7.0, dist);
    vec2 stepUV = -V.xz / max(V.y, 0.12) * RELIEF * fade / float(${POM});
    float layer = 1.0 / float(${POM});
    float cur = 1.0;
    vec2 o = vec2(0.0);
    float hPrev = 1.0, hCur = 1.0;
    for (int i = 0; i < ${POM}; i++) {
      HexCells hq = hc; hq.uv1 += hq.r1 * o; hq.uv2 += hq.r2 * o; hq.uv3 += hq.r3 * o;
      float h = hexSample(hgA, hq, hc.w, dx, dy).g;
      hCur = h;
      if (h >= cur) break;
      hPrev = h;
      cur -= layer;
      o += stepUV;
    }
    // one secant step back between the last two samples
    float a = hCur - cur, b = hPrev - (cur + layer);
    float t = clamp(a / (a - b + 1e-5), 0.0, 1.0);
    o -= stepUV * t;
    hc.uv1 += hc.r1 * o; hc.uv2 += hc.r2 * o; hc.uv3 += hc.r3 * o;
  }
#endif
  // per-cell heights to sharpen the blend (stones win)
  vec4 a1 = textureGrad(hgA, hc.uv1, hc.r1 * dx, hc.r1 * dy), a2 = textureGrad(hgA, hc.uv2, hc.r2 * dx, hc.r2 * dy), a3 = textureGrad(hgA, hc.uv3, hc.r3 * dx, hc.r3 * dy);
  vec3 w = hexWeights(hc.w, vec3(a1.g, a2.g, a3.g), 6.0);
  vec4 A = a1 * w.x + a2 * w.y + a3 * w.z;
  vec4 Nr;
  vec2 nxy = hexNormalXY(hgNm, hc, w, dx, dy, Nr);
  float alb = A.r, ht = A.g, stone = A.b, srand = (A.a - 0.25) / 0.75;
  float cav = Nr.b, grain = (Nr.a - 0.25) / 0.75;

  // ---- tone of this bit of road: age (oxidised grey binder vs fresh black), patches newer
  vec2 wp = vHgW.xz;
  float age = 0.55 + 0.25 * (hgF(wp * 0.06) - 0.5) + 0.12 * (hgN(wp * 0.7) - 0.5);
  // resurfacing comes in lane-wide strips laid at different times: each 3.4 m band across the road and
  // each 20 to 40 m run along it has its own age, with a soft edge at the joint
  float bandC = (p.y + 20.0) / 3.42, bandS = p.x / 31.0 + 0.4 * hgN(vec2(bandC * 0.7, 3.0));
  float bAge = hgH1(vec2(floor(bandC), floor(bandS)) + 7.0);
  float bEdge = smoothstep(0.0, 0.04, min(fract(bandC), 1.0 - fract(bandC)));
  age = mix(age, age * mix(0.55, 1.15, bAge), 0.7 * bEdge + 0.3);
  age = mix(age, 0.1 + 0.15 * hgH1(floor(p * 0.5) + 3.0), inP);
  float wear = L2.g;
  // the binder coats the stones; traffic strips the tops in the wheel paths, sun and age grey it
  float coat = clamp(0.62 - 0.4 * wear * stone - 0.2 * age + 0.25 * inP, 0.0, 1.0);
  vec3 granite = vec3(0.24, 0.24, 0.236) * (0.8 + 0.4 * alb);
  granite *= mix(vec3(1.0), vec3(1.06, 0.99, 0.95), step(0.8, srand)); // warm feldspar-rich stones
  granite *= mix(vec3(1.0), vec3(0.62), step(0.93, srand));             // dark ones
  vec3 binder = mix(vec3(0.065, 0.066, 0.068), vec3(0.145, 0.145, 0.143), age);
  vec3 mortar = binder * (0.75 + 0.6 * grain) + vec3(0.012) * age;
  vec3 col = mix(mortar, mix(granite, binder * 1.2, coat), smoothstep(0.25, 0.7, stone) * 0.85);
  col *= vec3(0.95, 0.98, 1.03); // the scene's light is warm; measured asphalt in the photographs is neutral
  // the voids and pores hold shadow and dust
  col *= 0.78 + 0.4 * smoothstep(0.0, 0.35, ht);
  // dust: fine grey-brown grit settles in the voids and between the stones of an old surface, lifting
  // the low parts (a worn road is lighter in its texture than its stone tops suggest)
  float dust = (1.0 - smoothstep(0.04, 0.3, ht)) * (0.25 + 0.5 * age) * (0.7 + 0.6 * hgN(p * 6.0));
  col = mix(col, vec3(0.17, 0.165, 0.155), clamp(dust, 0.0, 0.6));
  // large-scale: slow tonal drift, and the paving machine's joints show as faint lanes
  col *= 0.9 + 0.2 * hgF(wp * 0.11 + 4.0);
  float rough = mix(0.9, 0.78, stone) - 0.34 * wear * stone * (1.0 - coat);

  // ---- tyre rubber: faint dark streaks along the wheel paths, laid down by braking and turning
  float rub = wear * smoothstep(0.55, 0.9, hgN(vec2(p.x * 0.6, p.y * 38.0)) * 0.7 + hgN(p * vec2(0.15, 3.0)) * 0.3);
  col *= 1.0 - 0.14 * rub;
  // ---- oil: drips spread into the mortar, dark and a little glossy
  float oil = L2.r * (0.75 + 0.5 * hgN(p * 23.0));
  col *= 1.0 - 0.55 * smoothstep(0.1, 0.9, oil);
  rough -= 0.25 * smoothstep(0.3, 1.0, oil);

  // ---- grime and silt in the channel and round things
  float gr = L2.b;
  vec3 silt = vec3(0.115, 0.102, 0.085) * (0.8 + 0.4 * hgN(p * 40.0));
  col = mix(col, silt, clamp(gr * (0.5 + 0.6 * (1.0 - ht)), 0.0, 0.85));
  rough = mix(rough, 0.95, gr * 0.7);

  // ---- sealant: hot-poured bitumen overbanding, 40 to 70 mm wide, a ragged edge where it met the
  // aggregate, tyres polish its middle; patch joints sealed the same way, narrower
  float rag = (ht - 0.4) * 0.008 + (hgN(p * 30.0) - 0.5) * 0.008;
  float ws = 0.012 + 0.012 * hgN(p * 1.3) + rag;
  float aaS = fwidth(dSeal) + 1e-4;
  float seal = 1.0 - smoothstep(ws - aaS, ws + aaS, dSeal);
  float wj = 0.018 + rag;
  float aaP = fwidth(sdP) + 1e-4;
  float joint = (1.0 - smoothstep(wj - aaP, wj + aaP, abs(sdP))) * step(-0.3, sdP);
  float bit = max(seal, joint);
  vec3 bitCol = mix(vec3(0.03, 0.03, 0.032), vec3(0.075, 0.075, 0.074), age * hgN(p * 0.7)) * (0.9 + 0.3 * hgN(p * 9.0)) + silt * 0.15 * gr;
  col = mix(col, bitCol, bit);
  rough = mix(rough, 0.38 + 0.25 * age + 0.2 * gr, bit);
  float hb = 0.0012 * bit;

  // ---- open cracks: a dark line 1 to 6 mm, the edges spalled, fines washed out round it
  float wc = 0.0012 + 0.003 * hgN(p * 2.7 + 5.0) + max(0.0, rag) * 0.25;
  float aaC = fwidth(dCrack) + 1e-4;
  float crack = (1.0 - smoothstep(wc - aaC, wc + aaC, dCrack)) * (1.0 - bit);
  float halo = (1.0 - smoothstep(0.0, 0.03, dCrack)) * (1.0 - bit);
  col *= 1.0 - 0.18 * halo;
  col = mix(col, vec3(0.008), crack);
  hb += -0.0015 * crack - 0.0004 * halo;
  // saw-cut edge of a reinstatement: a crisp step of a millimetre or two
  hb += 0.0015 * smoothstep(-0.004, 0.004, sdP);

  // ---- damp (aircon drips, round gratings) and rain
  float depth = L1.a;
  hgWetten(col, rough, 0.75, depth, ht, L2.a * 0.9, p, 0.2);

  diffuseColor.rgb = col;
#if defined(HG_DEBUG) && HG_DEBUG == 1
  diffuseColor.rgb = vec3(0.16);
#elif defined(HG_DEBUG) && HG_DEBUG == 2
  diffuseColor.rgb = A.rgb * 0.5;
#elif defined(HG_DEBUG) && HG_DEBUG == 3
  diffuseColor.rgb = vec3(age, coat, grain) * 0.3;
#elif defined(HG_DEBUG) && HG_DEBUG == 4
  diffuseColor.rgb = vec3(L2.r, L2.b, bit) * 0.3 + 0.02;
#endif
  hgRough = clamp(rough, 0.03, 1.0);
  // tangent space of the stretch: x = s, y = up, z = c; texture +Y runs along +c
  float nk = 1.0 - smoothstep(6.0, 30.0, dist) * 0.6;
  hgNL = normalize(vec3(nxy.x * nk, 1.0, nxy.y * nk));
  hgHB = hb;
}
`);
  return m;
}

// ------------------------------------------------------------------------------------------ paving
/** paving: 'grey_herringbone45' (concrete, 200 x 100 x 60 mm) or 'clay_herringbone90' (clay, 200 x 100 mm) */
export function makePavingMaterial(o: HeroMatOpts, kind: string) {
  const tx = heroTextures(o.tier);
  const clay = kind.startsWith('clay');
  const m = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 1, metalness: 0 });
  m.userData.giAlbedo = clay ? new THREE.Color().setRGB(0.2, 0.1, 0.07) : new THREE.Color().setRGB(0.27, 0.265, 0.25);
  const POM = o.tier === 'high' ? 12 : o.tier === 'medium' ? 6 : 0;
  patch(m, 'Pave' + kind, { hgMicro: { value: tx.micro } }, o, /* glsl */ `
uniform sampler2D hgMicro;
// the paver field: unit id, position in it, height (m) with bevels, tilt and lifted units
const float PW = 0.1;           // unit width (m); length 2 x
const float JOINT = 0.0018;     // half the sand joint (3 to 4 mm joints)
float pvBevel(vec2 q) {         // q: position in unit (m, long side x)
  vec2 e = min(q, vec2(2.0 * PW, PW) - q);
  float d = min(e.x, e.y) - JOINT;
  return d;
}
vec4 pvField(vec2 p, out vec2 id, out vec2 q) {
  // 45 deg to the street: the zigzag of the herringbone runs along it
  vec2 r = vec2(p.x + p.y, p.y - p.x) * 0.70710678 / PW;
  vec4 hb = herringbone(r, id);
  q = hb.xy * PW;
  return hb;
}
float pvHeight(vec2 p, out vec2 id, out vec2 q, out float dEdge) {
  vec4 hb = pvField(p, id, q);
  dEdge = pvBevel(q);
  float rnd = hgH1(id * 0.731 + 11.3), rnd2 = hgH1(id * 1.37 + 2.1);
  // each unit sits a little proud or low, and rocks a little on its bedding
  // (0.012 rad at most: at 0.03 every unit caught the low sun at its own angle and drew the pattern in light)
  float h = (rnd - 0.5) * 0.002 + ((q.x - PW) * (rnd2 - 0.5) + (q.y - PW * 0.5) * (hgH1(id + 4.4) - 0.5)) * 0.012;
  // lifted units: roots, settlement over the drain lines (a few millimetres, in clusters)
  float lift = smoothstep(0.82, 0.95, hgN(id * 0.11 + 2.0));
  h += lift * (0.004 + 0.006 * rnd);
  // the bevel: a 4 mm chamfer round each unit's top edge
  // (1.2 mm: worn and filled with grit; a crisp 2.5 mm chamfer caught the sun on every unit and drew the herringbone)
  h -= 0.0012 * (1.0 - smoothstep(0.0, 0.003, dEdge)) * (1.0 - smoothstep(0.0, 0.003, dEdge));
  // the joint: sand 5 to 8 mm below the arris, washed out in places
  // sand stands 3 to 6 mm below the arris, sloping up to the faces
  if (dEdge < 0.0) h = -0.0018 + dEdge * 0.3;
  return h;
}
`, /* glsl */ `
{
  vec2 p = vHgL.xz;
  vec2 luv = (p - hgBox.xy) * hgBox.zw;
  vec4 L1 = texture2D(hgL1, luv), L2 = texture2D(hgL2, luv);
  vec3 Vl = hgCamL();
  float dist = length(Vl);
  vec3 V = Vl / dist;
  vec2 id, q; float dE;
#if ${POM} > 0
  if (dist < 6.0) {
    // parallax through the paver relief: 12 mm from arris to joint sand
    float fade = 1.0 - smoothstep(3.5, 6.0, dist);
    vec2 dir = -V.xz / max(V.y, 0.15) * fade;
    const float TOP = 0.006, BOT = -0.010;
    float layer = (TOP - BOT) / float(${POM});
    float cur = TOP;
    vec2 pp = p;
    float hPrev = TOP, hCur = TOP;
    for (int i = 0; i < ${POM}; i++) {
      hCur = pvHeight(pp, id, q, dE);
      if (hCur >= cur) break;
      hPrev = hCur;
      cur -= layer;
      pp += dir * layer;
    }
    // refine between the last miss and the hit
    vec2 lo = pp - dir * layer, hi = pp;
    float zl = cur + layer, zh = cur;
    for (int k = 0; k < 4; k++) {
      vec2 mid = (lo + hi) * 0.5;
      float zm = (zl + zh) * 0.5;
      if (pvHeight(mid, id, q, dE) >= zm) { hi = mid; zh = zm; } else { lo = mid; zl = zm; }
    }
    p = hi;
  }
#endif
  float hP = pvHeight(p, id, q, dE);
  float rnd = hgH1(id * 0.731 + 11.3), rnd2 = hgH1(id * 3.17 + 7.7), rnd3 = hgH1(id * 5.3 + 1.9);
  // the joint as pixel coverage: 3.6 mm of sand is a tenth of a pixel at 10 m, so beyond a few metres it blends
  // into its share of the pixel (about 7% of the paving) instead of aliasing into a hard grid of lines
  float fwP = max(length(fwidth(p)), 1e-5);
  float inJoint = (1.0 - smoothstep(-0.5 * fwP - 0.0006, 0.5 * fwP + 0.0006, dE)) * clamp(0.0045 / fwP, 0.07, 1.0);
  // how far the unit pattern carries: whole at arm's length, the units' own tones merge by 8 m
  float unitVis = clamp(0.004 / fwP, 0.25, 1.0);
  // surface grain from the micro tile (0.32 m), hex tiled
  vec2 muv = p / 0.32;
  vec2 mdx = dFdx(muv), mdy = dFdy(muv);
  HexCells hc = hexCells(muv);
  vec4 mic = hexSample(hgMicro, hc, hc.w, mdx, mdy);
  float face = ${clay ? 'mic.g' : 'mic.r'};
  float sandA = mic.b;
  vec3 col;
${clay ? `
  // fired clay: red-brown, unit to unit from orange-red to purple-brown, a few dark over-fired ones
  // weathered clay reads sRGB 134 122 115 in sun (Trengganu St, Commons 2025-02-24): muted, greyed
  vec3 c0 = vec3(0.24, 0.17, 0.145), c1 = vec3(0.21, 0.165, 0.15), c2 = vec3(0.14, 0.115, 0.105);
  col = mix(c0, c1, rnd) * (0.75 + 0.5 * rnd3);
  col = mix(col, c2, step(0.88, rnd2));
  col = mix(col, vec3(0.20, 0.15, 0.12), step(0.95, rnd3) * 0.7);     // the odd grey-buff unit
  col *= 0.85 + 0.3 * face;
  // weathered: traffic dulls and greys the faces, dirt in the texture
  col = mix(col, vec3(0.22, 0.2, 0.185), 0.38 + 0.2 * L2.g);
` : `
  // grey concrete pavers: unit to unit tone (batches, wear), a faint warm cast, exposed aggregate
  // sunlit Pagoda St paving reads sRGB 186 186 178 at midday (Commons 2025-02-24): albedo about 0.36
  // (unit to unit 0.12: weathered concrete units converge to one grey; 0.22 printed a tiled floor)
  float tone = 0.94 + 0.12 * (rnd - 0.5) * unitVis + 0.14 * (hgF(p * 0.4) - 0.5);
  // (0.34: the game adds its baked bounce light on top of what the bench shows; 0.39 read too bright there)
  // (warmed a little: the 2026 midday photo's sunlit units read sRGB 181 168 166, a pinkish grey, under a
  // neutral white balance; the 2025 ones 186 186 178)
  col = vec3(0.345, 0.333, 0.326) * tone;
  col = mix(col, col * vec3(0.86, 0.87, 0.88), step(0.96, rnd2) * unitVis);       // a darker batch
  col = mix(col, col * vec3(1.06, 1.05, 1.03), step(0.97, rnd3) * unitVis);      // a newer replacement unit
  col *= 0.82 + 0.36 * face;
  // grime ground into the low parts of the face, polished bright where feet go
  col *= mix(0.88, 1.04, L2.g * smoothstep(0.4, 0.7, face));
`}
  // the arris: chipped (bites of 2 to 8 mm along it) and darker with dirt
  float chipN = hgN(p * 160.0 + id * 3.1) * 0.6 + hgN(p * 41.0 + id) * 0.4;
  float bite = smoothstep(0.62, 0.8, chipN) * 0.006;
  float bev = 1.0 - smoothstep(0.0, 0.003 + bite, dE);
  // mottling of the face at 2 to 5 cm (cement paste and sand not evenly mixed), and pores
  col *= 0.95 + 0.1 * hgN(p * 35.0 + id * 1.7);
  col *= 1.0 - (0.06 * bev + 0.08 * step(0.001, bite) * bev) * unitVis;
  // joint sand: grey-buff, darker and greener where it stays damp
  // joint fill: sand with fines and street dirt, only a little darker than the units round it
  // (sand swept in flush with the faces: in the 2026 midday photo the herringbone barely shows at 5-15 m, the
  // joints only a shade darker than the units; dark joints drew a hard grid over the whole street)
  vec3 sandC = mix(vec3(0.2, 0.19, 0.175), col * 0.82, 0.6) * (0.8 + 0.4 * sandA);
  sandC = mix(sandC, vec3(0.08, 0.085, 0.07), smoothstep(0.4, 0.9, hgN(p * 3.0)) * 0.5);
  // sand and grit packed flush: in the photo the joints are barely a shade off the faces even at 3 m
  col = mix(col, mix(sandC, col, 0.55), inJoint);
  // cracked units: a hairline across the unit where it broke over a void
  float brk = step(0.965, rnd3);
  float crackL = abs(q.x - 0.07 - 0.06 * rnd) - (q.y - PW * 0.5) * (rnd2 - 0.5) * 0.6;
  float crack = brk * (1.0 - smoothstep(0.0005, 0.0015, abs(crackL)));
  col = mix(col, vec3(0.03), crack);
  // chewing gum: flattened discs, 8 to 20 mm, grey-black, densest by the stalls
  vec2 gc = floor(p / 0.6);
  vec2 gp = (hgH2(gc + 17.0) - 0.5) * 0.5 + gc * 0.6 + 0.3;
  float gr = 0.004 + 0.007 * hgH1(gc * 1.3);
  float gum = (1.0 - smoothstep(gr - 0.0012, gr, length(p - gp))) * step(0.55 - 0.25 * L2.g, hgH1(gc * 2.7));
  col = mix(col, mix(vec3(0.05, 0.05, 0.052), vec3(0.17, 0.165, 0.16), hgH1(gc * 9.1)), gum * 0.9);
  // stains: spilled drink, food oil, rust from a stall leg
  float st = L2.r;
  col *= 1.0 - 0.35 * st;
  // years of traffic: broad, soft patches a few metres across, darker and browner (cleaned unevenly, oil soaked in)
  float wear = smoothstep(0.45, 0.85, hgF(p * 0.16 + 3.7)) * (0.6 + 0.4 * hgF(p * 0.9 + 1.3));
  col = mix(col, col * vec3(0.8, 0.76, 0.72), wear * 0.55);
${clay ? '' : `
  // the 2026 photo's street reads as mottled concrete more than as units: broad pale and dark clouds a metre or
  // two across (cleaning, re-sanding, sun bleaching), a few dark spill stains, and the old slab seams of the
  // ground beneath printing through as faint dark lines every few metres
  float cloud = hgF(p * 0.45 + 9.1) - 0.5, cloud2 = hgF(p * 1.7 + 2.3) - 0.5;
  col *= 1.0 + 0.24 * cloud + 0.1 * cloud2;
  float spill = smoothstep(0.72, 0.8, hgF(p * 0.9 + 21.7)) * (0.6 + 0.4 * hgN(p * 6.0));
  col = mix(col, col * vec3(0.72, 0.7, 0.68), spill * 0.6);
  vec2 sg = abs(fract(p / vec2(3.1, 1.85) + 0.37) - 0.5) * vec2(3.1, 1.85);
  float seam = (1.0 - smoothstep(0.004, 0.012, min(sg.x, sg.y))) * step(0.35, hgF(floor(p / vec2(3.1, 1.85)) * 1.3 + 4.0));
  col *= 1.0 - 0.22 * seam;
`}
  // grime and sand gathered at the edges and round things
  vec3 dirt = vec3(0.14, 0.125, 0.10) * (0.8 + 0.4 * sandA);
  col = mix(col, dirt, clamp(L2.b * (0.4 + 0.6 * inJoint + 0.3 * bev), 0.0, 0.9));
  float rough = mix(${clay ? '0.8' : '0.74'} - 0.12 * L2.g, 0.95, inJoint) + 0.1 * (1.0 - face) - 0.1 * gum;
  // a paver's face is smoother than asphalt: its film is a better mirror (micro term scaled down)
  hgWetten(col, rough, ${clay ? '0.9' : '0.65'}, L1.a, clamp(0.5 + hP * 60.0, 0.0, 1.0) * 0.4, L2.a, p, 0.06);
  diffuseColor.rgb = col;
  hgRough = clamp(rough, 0.03, 1.0);
  // shading normal: the unit's tilt and bevel from the analytic field by central differences (smooth even
  // where the parallax offset jumps), plus the face grain and cracks by derivatives
  {
    const float E = 0.0006;
    vec2 i2, q2; float d2;
    float hx = pvHeight(p + vec2(E, 0.0), i2, q2, d2) - pvHeight(p - vec2(E, 0.0), i2, q2, d2);
    float hz = pvHeight(p + vec2(0.0, E), i2, q2, d2) - pvHeight(p - vec2(0.0, E), i2, q2, d2);
    hgNL = normalize(vec3(-hx / (2.0 * E), 1.0, -hz / (2.0 * E)));
  }
  hgHB = (face - 0.5) * 0.0008 - 0.0015 * crack;
}
`);
  return m;
}

import * as THREE from 'three';
import { loadTexture } from './ktx';
import { releaseAfterUpload } from './gpuMemory';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { queueStaticCollider } from './busStop';
import { buildStreetFurniture } from './streetFurniture';
import { buildFoodStreetHero, heroFoodStreetEnabled } from './foodStreetHero';
import { buildParkedCars, type ParkingBay } from './parkedCars';
import { makeAsphaltMaterial, weatherKerb, ZB_NOISE } from './roadSurface';
import { buildLtaPaint, type LtaRoadData } from './ltaRoadPaint';
import { inRing, type KerbIsland } from './kerbIslands';

// Singapore street surface: sunken asphalt carriageways, raised paved footpaths with granite
// kerbs, precast drain covers, tactile paving, zebra & signalised crossings.
//
// The footpath is one big ground plane at PAVE_Y. A world-space mask (painted from the real OSM
// road centrelines) cuts the carriageways out of it in the shader and tells it how far each pixel
// is from the kerb, so it can pick drain covers, footpath pavers or plaza tiles at real-world scale.

export const ROAD_Y = 0.0;
export const PAVE_Y = 0.135;
export const KERB_TOP = 0.15;

export interface RoadLike {
  p: [number, number][];
  w: number;
  k: string;
  n?: string;
  ow?: number;
  /** carriageway width at each vertex, where it varies (kerbFit.ts): the kerb follows it, `w` is the mask width */
  wv?: number[];
}

const MASK_N = 3072;
const MASK_MIN = -600;
const MASK_SIZE = 1200;
const RAMP = 4.0; // metres of distance-from-kerb encoded in G

function hash(n: number) {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
}

function canvas(w: number, h: number) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return { c, ctx: c.getContext('2d')! };
}

function repTex(c: HTMLCanvasElement, srgb = true) {
  const t = new THREE.CanvasTexture(c);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 8;
  return t;
}

function speckle(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, seed: number, n: number, a: number) {
  for (let i = 0; i < n; i++) {
    const r = hash(seed + i * 1.37);
    ctx.fillStyle = r < 0.5 ? `rgba(0,0,0,${a * (0.4 + r)})` : `rgba(255,255,255,${a * (r - 0.3)})`;
    const sx = x + hash(seed + i * 2.11) * w;
    const sy = y + hash(seed + i * 3.07) * h;
    ctx.fillRect(sx, sy, 1 + hash(seed + i) * 1.6, 1 + hash(seed + i * 5.3) * 1.6);
  }
}

/** 600 x 300 mm flamed granite slabs in stretcher bond, 2.4 m per repeat. */
function graniteSlabCanvas() {
  const PX = 512;
  const s = PX / 2.4;
  const { c, ctx } = canvas(PX, PX);
  ctx.fillStyle = '#6f6b66';
  ctx.fillRect(0, 0, PX, PX);
  const tones = ['#a39f98', '#aaa69e', '#9c9891', '#a7a196', '#99958e'];
  for (let row = 0; row < 8; row++) {
    const off = row % 2 ? 0.3 : 0;
    for (let col = -1; col < 5; col++) {
      const x0 = (col * 0.6 + off) * s, y0 = row * 0.3 * s;
      const id = row * 13 + (((col % 4) + 4) % 4) * 7;
      ctx.fillStyle = tones[Math.floor(hash(id) * tones.length)];
      ctx.fillRect(x0 + 1.5, y0 + 1.5, 0.6 * s - 3, 0.3 * s - 3);
      speckle(ctx, x0 + 1.5, y0 + 1.5, 0.6 * s - 3, 0.3 * s - 3, id * 11, 260, 0.22);
    }
  }
  // wrap the half slab that hangs off the right edge
  ctx.drawImage(c, PX, 0, PX, PX, 0, 0, PX, PX);
  return c;
}

function kerbCanvas() {
  const { c, ctx } = canvas(256, 64);
  ctx.fillStyle = '#7d7b76';
  ctx.fillRect(0, 0, 256, 64);
  speckle(ctx, 0, 0, 256, 64, 5, 900, 0.25);
  ctx.fillStyle = 'rgba(0,0,0,0.12)';
  ctx.fillRect(0, 56, 256, 8);
  ctx.fillStyle = '#5a5853';
  ctx.fillRect(0, 0, 3, 64); // 1 m block joint
  const gr = ctx.createLinearGradient(0, 40, 0, 64);
  gr.addColorStop(0, 'rgba(40,35,30,0)');
  gr.addColorStop(1, 'rgba(40,35,30,0.25)');
  ctx.fillStyle = gr;
  ctx.fillRect(0, 40, 256, 24);
  return c;
}

function islandKerbCanvas() {
  // LTA black-and-white painted kerb used on traffic islands
  const { c, ctx } = canvas(256, 64);
  ctx.fillStyle = '#e8e6e0';
  ctx.fillRect(0, 0, 128, 64);
  ctx.fillStyle = '#2b2c30';
  ctx.fillRect(128, 0, 128, 64);
  speckle(ctx, 0, 0, 256, 64, 9, 500, 0.18);
  return c;
}

function tactileCanvas() {
  // 300 mm yellow blister tiles, 2 x 2 tiles per repeat
  const { c, ctx } = canvas(256, 256);
  ctx.fillStyle = '#7a6a1c';
  ctx.fillRect(0, 0, 256, 256);
  for (let ty = 0; ty < 2; ty++)
    for (let tx = 0; tx < 2; tx++) {
      ctx.fillStyle = hash(tx * 3 + ty * 7) < 0.5 ? '#e3b622' : '#d9ad1f';
      ctx.fillRect(tx * 128 + 2, ty * 128 + 2, 124, 124);
      for (let j = 0; j < 6; j++)
        for (let i = 0; i < 6; i++) {
          const x = tx * 128 + 14 + i * 20, y = ty * 128 + 14 + j * 20;
          const gr = ctx.createRadialGradient(x - 2, y - 2, 1, x, y, 8);
          gr.addColorStop(0, '#fbe37a');
          gr.addColorStop(0.7, '#d9a91c');
          gr.addColorStop(1, '#9c7a14');
          ctx.fillStyle = gr;
          ctx.beginPath();
          ctx.arc(x, y, 7, 0, Math.PI * 2);
          ctx.fill();
        }
    }
  speckle(ctx, 0, 0, 256, 256, 3, 500, 0.15);
  return c;
}

function grateCanvas() {
  const { c, ctx } = canvas(128, 256);
  ctx.fillStyle = '#3d3b38';
  ctx.fillRect(0, 0, 128, 256);
  ctx.fillStyle = '#0c0b0a';
  for (let y = 14; y < 246; y += 14) ctx.fillRect(14, y, 100, 7);
  ctx.strokeStyle = '#59554f';
  ctx.lineWidth = 6;
  ctx.strokeRect(3, 3, 122, 250);
  speckle(ctx, 0, 0, 128, 256, 21, 300, 0.25);
  return c;
}

/** Cast-iron manhole cover: raised diamond grip pattern inside a plain rim, rust and road dirt. */
function manholeCanvas() {
  const N = 256;
  const { c, ctx } = canvas(N, N);
  ctx.fillStyle = '#2f2d2b';
  ctx.fillRect(0, 0, N, N);
  ctx.save();
  ctx.beginPath();
  ctx.arc(N / 2, N / 2, N * 0.42, 0, Math.PI * 2);
  ctx.clip();
  ctx.fillStyle = '#3a3835';
  ctx.fillRect(0, 0, N, N);
  for (let y = -N; y < N * 2; y += 12)
    for (let x = -N; x < N * 2; x += 12) {
      const o = ((y / 12) & 1) * 6;
      ctx.fillStyle = hash(x * 0.37 + y * 1.91) < 0.12 ? '#4f4a44' : '#57544f';
      ctx.fillRect(x + o, y, 6, 3);
    }
  ctx.restore();
  ctx.strokeStyle = '#1c1b1a';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(N / 2, N / 2, N * 0.43, 0, Math.PI * 2);
  ctx.stroke();
  ctx.strokeStyle = '#4a4743';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(N / 2, N / 2, N * 0.47, 0, Math.PI * 2);
  ctx.stroke();
  // rust bloom and grime from the asphalt
  for (let i = 0; i < 26; i++) {
    const x = hash(i * 3.3) * N, y = hash(i * 7.9) * N, r = 8 + hash(i * 1.7) * 30;
    const gr = ctx.createRadialGradient(x, y, 0, x, y, r);
    gr.addColorStop(0, i % 3 ? 'rgba(25,22,20,0.28)' : 'rgba(92,52,30,0.22)');
    gr.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = gr;
    ctx.fillRect(x - r, y - r, r * 2, r * 2);
  }
  speckle(ctx, 0, 0, N, N, 41, 600, 0.2);
  return c;
}

function treeGrateCanvas() {
  const { c, ctx } = canvas(256, 256);
  ctx.fillStyle = '#2c2a27';
  ctx.fillRect(0, 0, 256, 256);
  ctx.strokeStyle = '#47433d';
  ctx.lineWidth = 7;
  for (let r = 30; r < 128; r += 16) {
    ctx.beginPath();
    ctx.arc(128, 128, r, 0, Math.PI * 2);
    ctx.stroke();
  }
  for (let a = 0; a < 16; a++) {
    ctx.save();
    ctx.translate(128, 128);
    ctx.rotate((a / 16) * Math.PI * 2);
    ctx.fillRect(-3, 26, 6, 102);
    ctx.restore();
  }
  // granite surround
  ctx.lineWidth = 18;
  ctx.strokeStyle = '#9d9a94';
  ctx.strokeRect(9, 9, 238, 238);
  ctx.fillStyle = '#3b2a1c';
  ctx.beginPath();
  ctx.arc(128, 128, 30, 0, Math.PI * 2);
  ctx.fill();
  return c;
}

function belishaPoleCanvas() {
  const { c, ctx } = canvas(16, 128);
  for (let i = 0; i < 8; i++) {
    ctx.fillStyle = i % 2 ? '#f4f4f0' : '#141414';
    ctx.fillRect(0, i * 16, 16, 16);
  }
  return c;
}

// ---------------------------------------------------------------------------------------------

export interface StreetGround {
  mesh: THREE.Mesh;
  setMask: (tex: THREE.Texture) => void;
  /** lay a granite-slab forecourt: centre, half sizes along its local x/z, rotation (rad, same sense as object.rotation.y) */
  setPlaza: (i: number, cx: number, cz: number, hx: number, hz: number, rotY: number) => void;
}

type Seg = [[number, number], [number, number]];
const segs = (p: [number, number][]): Seg[] => p.slice(1).map((q, i) => [p[i], q]);
/** Pagoda St centre line (OSM, chinatown_real.json): grey pavers within 9 m of it. */
const PAGODA_GREY = segs([[-116.2, 190.3], [-109.4, 194.7], [-11.4, 250.8], [12.8, 264.7], [19.2, 268.2], [47.1, 283.6], [70.8, 297.2], [106.2, 318.9]]);
/** Trengganu St centre line: granite medallions every 9 m. */
const TRENGGANU_INLAY = segs([[12.8, 264.7], [17.1, 257.4], [29.5, 236.5], [43.6, 211.2], [69.6, 164.6]]);

/** The paved ground everywhere off the carriageway. Call before the road data loads. */
export function createStreetGround(scene: THREE.Scene): StreetGround {
  // Scanned concrete and clay herringbone pavers (ambientCG PavingStones110 and PavingStones114, CC0; AO baked
  // into the colour, moss taken out of the clay joints). Grey 100 x 200 mm units for Pagoda St and the general
  // footpaths (Commons 2019-11-04 / 2025-02-24); weathered terracotta for Trengganu St (Commons 2025-02-24).
  const scan = (f: string, srgb: boolean) => {
    const t = loadTexture('/textures/pbr/' + f);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    // 16: at grazing angles down the street 8 smeared the far paving into mush (v04 judges, 2026-12)
    t.anisotropy = 16;
    if (srgb) t.colorSpace = THREE.SRGBColorSpace;
    return t;
  };
  // one atlas pair for both sets (2048 x 1024: grey left, 3.5 m square; terracotta right, 1.6 m square), so the
  // ground stays within the sampler budget next to the shadow, AO and GI textures: colour, and normal XY with
  // roughness in blue
  const paveC = scan('pave_atlas_diff.jpg', true), paveNR = scan('pave_atlas_nr.jpg', false);
  // Pagoda St's own worn pavers (Poly Haven herringbone_pavement, CC0: neutral grey, joints lifted, linear mean 0.2;
  // normal XY + roughness) and a macro variation map from scanned stained render and concrete (grime_macro: R Poly
  // Haven plastered_wall_04, G ambientCG Concrete034, B ambientCG PaintedPlaster017, each linear mean 0.5)
  const pagC = scan('pagoda_pave_c.jpg', true), pagNR = scan('pagoda_pave_nr.jpg', false), grime = scan('grime_macro.jpg', false);
  const plaza = repTex(graniteSlabCanvas());
  // placeholder mask: everything is footpath until the roads load
  const blank = new THREE.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1);
  blank.needsUpdate = true;

  const uniforms = {
    uMask: { value: blank as THREE.Texture },
    uMB: { value: new THREE.Vector3(MASK_MIN, MASK_MIN, MASK_SIZE) },
    uPaveC: { value: paveC },
    uPaveNR: { value: paveNR },
    uPagC: { value: pagC },
    uPagNR: { value: pagNR },
    uGrime: { value: grime },
    uGreySeg: { value: PAGODA_GREY.map(([a, b]) => new THREE.Vector4(a[0], a[1], b[0], b[1])) },
    uInlaySeg: { value: TRENGGANU_INLAY.map(([a, b]) => new THREE.Vector4(a[0], a[1], b[0], b[1])) },
    uPlaza: { value: plaza },
    // up to 4 oriented forecourt rectangles laid in granite slabs: (cx, cz, halfX, halfZ) + angle
    uPlazaRect: { value: [0, 1, 2, 3].map(() => new THREE.Vector4(0, 0, 0, 0)) },
    uPlazaAng: { value: [0, 0, 0, 0] },
  };
  const mat = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 1, metalness: 0 });
  // the paving's colour is made in the shader: this is what the GI bake should take as its mean albedo
  mat.userData.giAlbedo = new THREE.Color().setRGB(0.29, 0.28, 0.265);
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, uniforms);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vPaveW;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvPaveW = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    sh.fragmentShader = sh.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
varying vec3 vPaveW;
uniform sampler2D uMask; uniform vec3 uMB;
uniform sampler2D uPlaza;
uniform sampler2D uPaveC; uniform sampler2D uPaveNR;
uniform sampler2D uPagC; uniform sampler2D uPagNR; uniform sampler2D uGrime;
// The scan's grey is a dark, slightly blue concrete (albedo 0.18). Pagoda St's blocks are a light, faintly
// warm grey: in the dated midday photographs (Commons, 2025-02-24) the sunlit paving is brighter than the
// sunlit cream walls beside it, which puts its albedo near 0.3.
const vec3 PAVE_GREY_GAIN = vec3(1.66, 1.6, 1.5);
// ...and its joints and block-to-block variation are stronger than the flat scan shows once lifted
vec3 paveGrey(vec3 c) { return max(vec3(0.185) + (c - vec3(0.185)) * 1.7, vec3(0.02)) * PAVE_GREY_GAIN; }
/** sample one half of a paver atlas with its own wrap (set 0 grey, 1 terracotta); explicit gradients keep the
 * wrap seams out of the mip selection */
vec4 paveAt(sampler2D t, vec2 uv, float set) {
  vec2 g = vec2(0.5, 1.0);
  return textureGrad(t, vec2((fract(uv.x) + set) * 0.5, fract(uv.y)), dFdx(uv) * g, dFdy(uv) * g);
}
/** the same, a few mip levels softer (k times the footprint): Pagoda St's units have worn soft in the v04 photo,
 * whose near paving measured 0.50 in Laplacian energy against our 1.21 with the scan at full sharpness */
vec4 paveAtSoft(sampler2D t, vec2 uv, float set, float k) {
  vec2 g = vec2(0.5, 1.0) * k;
  // kept off the edges of its half of the atlas by the footprint, or the coarser mips bleed the other set's
  // colour along the seams as thin lines
  vec2 dx = dFdx(uv) * g, dy = dFdy(uv) * g;
  float e = clamp(2.0 * max(length(vec2(dx.x, dy.x)), length(vec2(dx.y, dy.y))), 0.0, 0.2);
  return textureGrad(t, vec2((clamp(fract(uv.x), e, 1.0 - e) + set) * 0.5, fract(uv.y)), dx, dy);
}
uniform vec4 uGreySeg[${PAGODA_GREY.length}]; uniform vec4 uInlaySeg[${TRENGGANU_INLAY.length}];
float paveSegD(vec2 p, vec4 s, out float t) {
  vec2 a = s.xy, d = s.zw - s.xy;
  t = clamp(dot(p - a, d) / max(dot(d, d), 1e-4), 0.0, 1.0);
  return length(p - a - d * t);
}
uniform vec4 uPlazaRect[4]; uniform float uPlazaAng[4];
${ZB_NOISE}
vec3 paveBump(vec3 surf_pos, vec3 surf_norm, vec2 dHdxy, float fd) {
  vec3 vSigmaX = normalize(dFdx(surf_pos));
  vec3 vSigmaY = normalize(dFdy(surf_pos));
  vec3 R1 = cross(vSigmaY, surf_norm);
  vec3 R2 = cross(surf_norm, vSigmaX);
  float fDet = dot(vSigmaX, R1) * fd;
  vec3 vGrad = sign(fDet) * (dHdxy.x * R1 + dHdxy.y * R2);
  return normalize(abs(fDet) * surf_norm - vGrad);
}`
      )
      .replace(
        '#include <map_fragment>',
        `vec2 pw = vPaveW.xz;
vec2 muv = (pw - uMB.xy) / uMB.z;
vec4 mk = texture2D(uMask, muv);
if (mk.r > 0.5) discard;
float dd = (1.0 - mk.g) * ${RAMP.toFixed(1)};
// scanned pavers: grey on the general footpaths (axis aligned) and Pagoda St; terracotta on the other pedestrian
// streets, both laid at 45 degrees to the street grid there
const vec2 GREY_SZ = vec2(3.5, 3.5);
vec2 uvSide = pw / GREY_SZ;
vec3 cSide = paveGrey(paveAt(uPaveC, uvSide, 0.0).rgb);
vec2 pr = vec2(pw.x + pw.y, pw.y - pw.x) * 0.70710678;
// (Pagoda St's units read coarser than the scan's 100 x 200 mm in the 2026 photo: about 1.3 times)
vec2 uvPedG = pr / 2.6 + vec2(0.37, 0.21);
vec2 uvPedT = pr / 1.6;
vec3 cPed = paveAt(uPaveC, uvPedT, 1.0).rgb;
// weathered terracotta in the photos is a muted brown-red, not the scan's fresh orange
cPed = mix(vec3(dot(cPed, vec3(0.3, 0.59, 0.11))), cPed, 0.7) * vec3(1.12, 1.04, 1.04);
int pedK = 2;
bool inlay = false;
float zbPagD = 1e3; // distance to Pagoda St's centre line
float zbPagX = 0.0; // signed: + towards the north (odd-numbered) shophouses
{
  // Pagoda St is grey; Trengganu St terracotta with granite medallion inserts on its centre line (Commons,
  // Trengganu Street 2025-02-24): a dark granite border ring, a ring of alternating light and red granite
  // segments, and a grey granite centre, all with sunk joints
  float tq, dmin = 1e3;
  for (int i = 0; i < ${PAGODA_GREY.length}; i++) {
    float d = paveSegD(pw, uGreySeg[i], tq);
    if (d < dmin) {
      dmin = d;
      vec4 sg = uGreySeg[i];
      vec2 dn = normalize(sg.zw - sg.xy), rel = pw - (sg.xy + (sg.zw - sg.xy) * tq);
      zbPagX = dn.x * rel.y - dn.y * rel.x;
    }
  }
  zbPagD = dmin;
  if (dmin < 9.0) {
    // 2026 photo (v04): light grey worn units in the middle; a band of pink-red clay units from a pale strip 4 m
    // off the centre line to the north shophouses (sunlit 170/150/149 against the grey's 182/177/175)
    // (SC1 against the photo's sunlit middle band: 0.72 luma for its 0.63, and the scan's unit-to-unit contrast
    // 0.11 for its 0.17: darker by an eighth, contrast up by 1.4)
    vec3 pg = texture2D(uPagC, uvPedG).rgb;
    // (golden frame, 2026-12-10: per 2 m square the photo's near paving reads luma SD 0.087 at mean 0.69 where ours read
    // 0.124 at 0.64: the joints and unit-to-unit tone were lifted too far; 1.4 -> 1.05 and a touch lighter)
    cPed = max(vec3(0.2) + (pg - vec3(0.2)) * 1.05, vec3(0.01)) * 1.34;
    if (zbPagX > 4.1) cPed *= vec3(1.0, 0.79, 0.76);
    else if (zbPagX > 3.98) cPed = mix(cPed, vec3(0.36), 0.35) * 1.12;
    pedK = 1;
  }
  float acc = 0.0;
  for (int i = 0; i < ${TRENGGANU_INLAY.length}; i++) {
    vec4 sg = uInlaySeg[i];
    float d = paveSegD(pw, sg, tq);
    vec2 dv = sg.zw - sg.xy;
    float L = length(dv);
    vec2 rel = pw - (sg.xy + dv * tq);
    vec2 dn = dv / max(L, 1e-4);
    float across = dn.x * rel.y - dn.y * rel.x;
    float u = tq * L + acc;
    acc += L;
    vec2 lp = vec2(mod(u, 9.0) - 4.5, across);
    float r = length(lp);
    if (r < 0.75 && d < 0.8) {
      inlay = true;
      vec3 g = texture2D(uPlaza, pw / 1.1).rgb;
      float ang = atan(lp.y, lp.x);
      float seg = floor((ang + 3.14159265) / 6.2831853 * 16.0);
      float segF = fract((ang + 3.14159265) / 6.2831853 * 16.0);
      vec3 c;
      if (r > 0.66) c = g * vec3(0.55, 0.55, 0.56);
      else if (r > 0.36) c = mod(seg, 2.0) < 1.0 ? g * vec3(1.05, 1.03, 1.0) : g * vec3(0.78, 0.5, 0.44);
      else if (r > 0.3) c = g * vec3(0.5, 0.5, 0.52);
      else c = g * 0.9;
      // joints: ring borders and the segment edges
      float jw = 0.008;
      float jr = min(min(abs(r - 0.66), abs(r - 0.36)), min(abs(r - 0.3), abs(r - 0.745)));
      float js = r > 0.36 && r < 0.66 ? min(segF, 1.0 - segF) * 6.2831853 / 16.0 * r : 1.0;
      float jc = r < 0.3 ? min(abs(lp.x), abs(lp.y)) : 1.0;
      if (min(min(jr, js), jc) < jw) c = vec3(0.16, 0.155, 0.15);
      cPed = c;
    }
  }
}
vec3 cPlaza = texture2D(uPlaza, pw / 2.4).rgb;
// precast concrete drain covers just behind the kerb, 1 m joints running along the kerb line
float e = 1.2 / uMB.z;
vec2 gr = vec2(texture2D(uMask, muv + vec2(e, 0.0)).g - texture2D(uMask, muv - vec2(e, 0.0)).g,
               texture2D(uMask, muv + vec2(0.0, e)).g - texture2D(uMask, muv - vec2(0.0, e)).g);
vec2 tg = length(gr) > 1e-4 ? normalize(vec2(-gr.y, gr.x)) : vec2(1.0, 0.0);
float along = dot(pw, tg);
float jn = abs(fract(along) - 0.5);
float joint = 1.0 - smoothstep(0.475, 0.49, jn);
vec3 cDrain = mix(vec3(0.24, 0.235, 0.22), vec3(0.47, 0.455, 0.43) * (0.86 + 0.28 * cPlaza.r), joint);
float inPlaza = 0.0;
float plazaEdge = 0.0;
for (int i = 0; i < 4; i++) {
  vec4 R = uPlazaRect[i];
  if (R.z <= 0.0) continue;
  float ca = cos(uPlazaAng[i]), sa = sin(uPlazaAng[i]);
  vec2 q = pw - R.xy;
  vec2 l = vec2(q.x * ca - q.y * sa, q.x * sa + q.y * ca);
  vec2 ex = R.zw - abs(l);
  if (ex.x > 0.0 && ex.y > 0.0) { inPlaza = 1.0; plazaEdge = max(plazaEdge, 1.0 - step(0.25, min(ex.x, ex.y))); }
}
vec3 pc;
int pk = 3; // 0 grey footpath, 1 Pagoda grey, 2 terracotta, 3 not a scanned paver
float onRamp = step(0.001, mk.g);
if (mk.b > 0.5) { pc = cPed; pk = inlay ? 3 : pedK; }
else if (onRamp > 0.5 && dd < 0.8) pc = cDrain;
else if (inPlaza > 0.5) pc = plazaEdge > 0.5 ? vec3(0.36, 0.35, 0.33) * (0.85 + 0.3 * cPlaza.g) : cPlaza;
else { pc = cSide; pk = 0; }
// Upper Cross St / New Bridge Rd junction: dark blue-grey stone tiles (about 600 x 300 mm) in a running bond laid
// diagonally, with the odd light beige tile set in (owner's photo of the Upp Cross St corner, Mid-Autumn 2023).
// Only the corners around the junction; the extent past the photo is not confirmed.
bool slab = false;
float slabR = 1.0, slabH = 1.0;
if (pk == 0 && length(pw - vec2(24.0, 424.0)) < 42.0) {
  slab = true;
  vec2 q = pr / vec2(0.6, 0.3);
  float row = floor(q.y);
  q.x += mod(row, 2.0) * 0.5;
  vec2 id = vec2(floor(q.x), row);
  vec2 f = fract(q);
  float h = fract(sin(dot(id, vec2(127.1, 311.7))) * 43758.5453);
  float h2 = fract(sin(dot(id, vec2(269.5, 183.3))) * 43758.5453);
  float detail = dot(cSide, vec3(0.3, 0.59, 0.11)) / 0.55;
  // per-tile tone (cut from different blocks), a faint mottle within each tile from the scan
  vec3 tile = vec3(0.058, 0.064, 0.078) * (0.8 + 0.4 * h) * mix(1.0, detail, 0.5);
  // the inset tiles are a pale grey-beige only a few shades lighter, and dulled by foot traffic
  if (h2 < 0.03) tile = vec3(0.13, 0.122, 0.105) * (0.92 + 0.1 * h) * mix(1.0, detail, 0.4);
  // 5 mm grout joints with chamfered tile edges
  vec2 jd = min(f, 1.0 - f) * vec2(0.6, 0.3);
  float j = min(jd.x, jd.y);
  float aa = fwidth(j);
  float edge = smoothstep(0.0025, 0.009 + aa, j);
  pc = mix(vec3(0.028, 0.029, 0.031), tile * (0.85 + 0.15 * edge), smoothstep(0.0022 - aa * 0.5, 0.0034 + aa, j));
  // honed stone: smoother than the concrete pavers, varying tile to tile, rougher in the joints; with
  // the shared wet pass this gives the photo's sheen
  slabR = mix(1.0, 0.5 + 0.25 * h, smoothstep(0.002, 0.004 + aa, j));
  slabH = smoothstep(0.0, 0.009, j);
  pk = 3;
}
// Kreta Ayer Square: one uniform field of clay pavers (the pedestrian-way strokes left wavy
// red/grey seams across the plaza)
if (!(onRamp > 0.5 && dd < 0.8) && inPlaza < 0.5 && pw.x > 45.0 && pw.x < 125.0 && pw.y > 45.0 && pw.y < 125.0) { pc = cPed; pk = inlay ? 3 : pedK; }
// Telok Ayer St by Thian Hock Keng: plain grey granite-concrete slabs, not brick (Street View)
if (mk.b < 0.5 && !(onRamp > 0.5 && dd < 0.8) && inPlaza < 0.5 && pw.x > -385.0 && pw.x < -285.0 && pw.y > -60.0 && pw.y < 60.0)
  { pc = vec3(0.30, 0.297, 0.285) * (0.8 + 0.3 * texture2D(uPlaza, pw / 1.2).g); pk = 3; }
// scanned normal and roughness for the paver sets; the rest keeps the colour-derived bump
float zbPaveR = slab ? slabR : 0.86;
vec3 zbPaveN = vec3(0.0, 1.0, 0.0);
if (pk < 3) {
  vec2 puv = pk == 0 ? uvSide : pk == 1 ? uvPedG : uvPedT;
  vec4 nr = pk == 1 ? texture2D(uPagNR, puv) : paveAt(uPaveNR, puv, pk == 2 ? 1.0 : 0.0);
  vec2 nxy = nr.xy * 2.0 - 1.0;
  vec3 nm = vec3(nxy, sqrt(max(1.0 - dot(nxy, nxy), 0.0)));
  float rr = nr.b;
  vec3 T = pk == 0 ? vec3(1.0, 0.0, 0.0) : vec3(0.70710678, 0.0, 0.70710678);
  vec3 Bv = pk == 0 ? vec3(0.0, 0.0, 1.0) : vec3(-0.70710678, 0.0, 0.70710678);
  zbPaveN = normalize(T * nm.x + Bv * nm.y + vec3(0.0, 1.0, 0.0) * max(nm.z, 0.2));
  zbPaveR = clamp(0.45 + 0.6 * rr, 0.45, 1.0);
}
float paveH = slab ? slabH * 0.06 : dot(pc, vec3(0.3, 0.55, 0.15));
// weathering: tonal drift between laying batches, rain-dried water stains, gum and drips,
// and road grit blown up against the kerb
{
  float gm = zbN(pw * 0.31) * 0.6 + zbN(pw * 1.9 + 3.0) * 0.4;
  pc *= 0.88 + 0.2 * gm;
  float stain = smoothstep(0.66, 0.9, zbN(pw * 0.7 + 13.0) * 0.65 + zbN(pw * 4.3) * 0.35);
  pc *= 1.0 - 0.2 * stain;
  float spot = smoothstep(0.86, 0.95, zbN(pw * 9.0 + 7.0));
  pc *= 1.0 - 0.3 * spot;
  float grit = onRamp * (1.0 - smoothstep(0.0, 0.55, dd)) * (0.6 + 0.4 * zbN(pw * 3.0));
  pc = mix(pc, pc * vec3(0.66, 0.63, 0.58), grit);
  // Pagoda St (frame-matched to the 2026-01 midday photo, v04): its sunlit middle band read 0.63 luma and warm
  // (sRGB r-b +0.10) where ours read 0.80 and neutral, with half the photo's tone variation over 1-2 m: years of
  // food oil, drink and footfall have warmed and darkened the grey units, cleaned unevenly in broad clouds
  if (pk == 1) {
    // (a crop judge found 0.77/0.68/0.63 too dark and pink: a light warm grey, darker in discrete stains)
    // (0.86/0.81/0.78 left the sunlit paving at 178 against the photo's 162 and still cool: midway)
    pc *= vec3(0.8, 0.735, 0.69);
    // broad cleaning clouds and stains from the scanned macro map (two scales, rotated against each other and the
    // paver grid so neither repeat lines up), with a little of the old noise to break the scan's own 14 m repeat
    vec3 g1 = texture2D(uGrime, pw / 14.0 + vec2(0.13, 0.71)).rgb, g2 = texture2D(uGrime, vec2(pw.y, -pw.x) / 5.3).rgb;
    float cl = zbN(pw * 0.21 + 9.1) - 0.5;
    pc *= 1.0 + 2.6 * (g1.r - 0.5) + 1.6 * (g2.g - 0.5) + 0.18 * cl;
    float blot = smoothstep(0.6, 0.74, zbN(pw * 1.1 + 21.7)) * (0.55 + 0.45 * zbN(pw * 7.0));
    pc = mix(pc, pc * vec3(0.66, 0.63, 0.6), blot * 0.65);
    float drip = smoothstep(0.8, 0.9, zbN(pw * 3.3 + 5.5));
    pc *= 1.0 - 0.3 * drip;
    // features big enough to read from 5-15 m (v04 judges, 2026-12: 'no stains, patches or drain covers'): units
    // relaid after repairs in a slightly different batch, dark oil spills with crisp edges by the stalls, and a
    // square inspection cover in a steel frame on the centre line every 13 m
    vec2 sa = vec2(dot(pw, vec2(0.866, 0.5)), dot(pw, vec2(-0.5, 0.866)));
    vec2 pc2 = floor(sa / vec2(3.1, 2.3));
    float ph = fract(sin(dot(pc2, vec2(41.3, 289.1))) * 43758.5453);
    if (ph > 0.8) {
      vec2 pl = sa - (pc2 + 0.5) * vec2(3.1, 2.3);
      vec2 ext = vec2(0.5 + 0.8 * fract(ph * 7.3), 0.35 + 0.5 * fract(ph * 13.1));
      if (abs(pl.x) < ext.x && abs(pl.y) < ext.y) pc *= mix(vec3(0.86, 0.87, 0.9), vec3(1.1, 1.06, 1.0), fract(ph * 3.7));
    }
    float oil = smoothstep(0.74, 0.76, zbN(pw * 1.7 + 31.0) * 0.75 + zbN(pw * 6.5) * 0.25);
    pc = mix(pc, pc * vec3(0.55, 0.52, 0.5), oil * 0.75);
    float cu = mod(sa.x, 13.0) - 6.5;
    if (zbPagD < 0.5 && abs(cu) < 0.36) {
      vec2 cq = abs(vec2(cu, zbPagD));
      float ring = step(0.3, max(cq.x, cq.y));
      pc = ring > 0.5 ? vec3(0.09, 0.09, 0.095) : pc * 0.78;
    }
  }
}
diffuseColor.rgb *= pc;`
      )
      .replace(
        '#include <normal_fragment_maps>',
        `#include <normal_fragment_maps>
if (pk < 3) normal = normalize((viewMatrix * vec4(zbPaveN, 0.0)).xyz);
else normal = paveBump(-vViewPosition, normal, vec2(dFdx(paveH), dFdy(paveH)) * 1.1, faceDirection);`
      )
      .replace(
        '#include <roughnessmap_fragment>',
        // the scanned roughness feeds the base value; the shared chunk (and the wet-weather pass appended to it
        // in worldAO.ts) then works from there
        `float zbRoughV = roughness * zbPaveR;
#define roughness zbRoughV
#include <roughnessmap_fragment>
#undef roughness`
      );
  };
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(MASK_SIZE, MASK_SIZE), mat);
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.set(MASK_MIN + MASK_SIZE / 2, PAVE_Y, MASK_MIN + MASK_SIZE / 2);
  mesh.receiveShadow = true;
  scene.add(mesh);
  return {
    mesh,
    setMask: (tex) => {
      uniforms.uMask.value = tex;
    },
    setPlaza: (i, cx, cz, hx, hz, rotY) => {
      uniforms.uPlazaRect.value[i].set(cx, cz, hx, hz);
      uniforms.uPlazaAng.value[i] = rotY;
    },
  };
}

// ---------------------------------------------------------------------------------------------

/** Flat-quad accumulator for road paint, studs and pads (all horizontal). */
class FlatBucket {
  pos: number[] = [];
  uv: number[] = [];
  /** quad centred at (x,z), length `len` along (dx,dz), width `wid` across */
  quad(x: number, z: number, dx: number, dz: number, len: number, wid: number, y: number, uvLen = 1, uvWid = 1) {
    const l = Math.hypot(dx, dz) || 1;
    const ax = dx / l, az = dz / l;
    const nx = -az, nz = ax;
    const hl = len / 2, hw = wid / 2;
    const p = [
      [x - ax * hl - nx * hw, z - az * hl - nz * hw, 0, 0],
      [x + ax * hl - nx * hw, z + az * hl - nz * hw, uvLen, 0],
      [x + ax * hl + nx * hw, z + az * hl + nz * hw, uvLen, uvWid],
      [x - ax * hl + nx * hw, z - az * hl + nz * hw, 0, uvWid],
    ];
    // make it face up regardless of the input orientation
    const cy = (p[1][1] - p[0][1]) * (p[2][0] - p[0][0]) - (p[1][0] - p[0][0]) * (p[2][1] - p[0][1]);
    const order = cy > 0 ? [0, 1, 2, 0, 2, 3] : [0, 2, 1, 0, 3, 2];
    for (const i of order) {
      this.pos.push(p[i][0], y, p[i][1]);
      this.uv.push(p[i][2], p[i][3]);
    }
  }
  seg(x0: number, z0: number, x1: number, z1: number, wid: number, y: number) {
    this.quad((x0 + x1) / 2, (z0 + z1) / 2, x1 - x0, z1 - z0, Math.hypot(x1 - x0, z1 - z0), wid, y);
  }
  build() {
    if (!this.pos.length) return null;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    const n = new Float32Array(this.pos.length);
    for (let i = 1; i < n.length; i += 3) n[i] = 1;
    g.setAttribute('normal', new THREE.BufferAttribute(n, 3));
    // copied into the attributes: the build's number arrays go (closures left on the meshes keep the
    // builder's scope, and so this bucket, alive)
    this.pos = [];
    this.uv = [];
    return g;
  }
}

function densify(pts: [number, number][], step: number): [number, number][] {
  const out: [number, number][] = [pts[0]];
  for (let i = 1; i < pts.length; i++) {
    const [x0, z0] = pts[i - 1];
    const [x1, z1] = pts[i];
    const n = Math.max(1, Math.ceil(Math.hypot(x1 - x0, z1 - z0) / step));
    for (let k = 1; k <= n; k++) out.push([x0 + ((x1 - x0) * k) / n, z0 + ((z1 - z0) * k) / n]);
  }
  // drop duplicates
  return out.filter((p, i) => i === 0 || Math.hypot(p[0] - out[i - 1][0], p[1] - out[i - 1][1]) > 0.02);
}

/** a road with per-vertex widths, cut into runs of near-constant width (each as wide as its middle) */
function widthRuns(r: RoadLike): RoadLike[] {
  if (!r.wv || r.wv.length !== r.p.length) return [r];
  const { pts, hws } = densifyW(r, 2.0);
  const out: RoadLike[] = [];
  let a = 0, lo = hws[0], hi = hws[0];
  const flush = (b: number) => {
    if (b > a) out.push({ p: pts.slice(a, b + 1), w: lo + hi, k: r.k, n: r.n });
  };
  for (let i = 1; i < pts.length; i++) {
    const nlo = Math.min(lo, hws[i]), nhi = Math.max(hi, hws[i]);
    if (nhi - nlo > 0.24 && i > a + 1) {
      flush(i - 1);
      a = i - 1;
      lo = Math.min(hws[i - 1], hws[i]);
      hi = Math.max(hws[i - 1], hws[i]);
      continue;
    }
    lo = nlo;
    hi = nhi;
  }
  flush(pts.length - 1);
  return out;
}

/** densify, carrying the half width (per-vertex `wv` where the road has it) */
function densifyW(r: RoadLike, step: number): { pts: [number, number][]; hws: number[] } {
  if (!r.wv || r.wv.length !== r.p.length) {
    const pts = densify(r.p, step);
    return { pts, hws: pts.map(() => r.w / 2) };
  }
  const pts: [number, number][] = [r.p[0]];
  const hws: number[] = [r.wv[0] / 2];
  for (let i = 1; i < r.p.length; i++) {
    const [x0, z0] = r.p[i - 1], [x1, z1] = r.p[i];
    const n = Math.max(1, Math.ceil(Math.hypot(x1 - x0, z1 - z0) / step));
    for (let k = 1; k <= n; k++) {
      const t = k / n;
      const q: [number, number] = [x0 + (x1 - x0) * t, z0 + (z1 - z0) * t];
      const last = pts[pts.length - 1];
      if (Math.hypot(q[0] - last[0], q[1] - last[1]) <= 0.02) continue;
      pts.push(q);
      hws.push((r.wv[i - 1] + (r.wv[i] - r.wv[i - 1]) * t) / 2);
    }
  }
  return { pts, hws };
}

/** per-vertex unit normals (left of travel), mitred */
function vertexNormals(pts: [number, number][]): [number, number][] {
  return pts.map((_, i) => {
    const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)];
    const dx = b[0] - a[0], dz = b[1] - a[1];
    const l = Math.hypot(dx, dz) || 1;
    return [-dz / l, dx / l];
  });
}

export interface StreetscapeResult {
  onCarriageway: (x: number, z: number) => boolean;
  /** nearest point on a named road: position + unit direction */
  roadPoint: (name: string, hx: number, hz: number) => { x: number; z: number; dx: number; dz: number; w: number } | null;
  treeGrate: (x: number, z: number, size?: number) => void;
  /** Builds the parked cars in the surveyed bays (kept separate so the loader can paint between). */
  buildParked: () => void;
}

// ------------------------------------------------------------------ kerbside parking
// Where official Street View shows kerbside lots (2024 captures, one pair of views every ~30 m along
// each street). `side` is the compass bearing from the centreline out to that kerb; `box` limits the
// stretch [xMin, xMax, zMin, zMax]; `occ` is the share of lots taken.
interface KerbPark { n: string; side: number; box?: [number, number, number, number]; kind?: 'parallel' | 'angled' | 'moto'; occ?: number }
const KERB_PARKING: KerbPark[] = [
  // Telok Ayer St: motorcycle lots then cars on the west kerb south of Cross St; parallel lots on both
  // kerbs of the middle stretch; raked bays on the north-west kerb at the Boon Tat St end
  { n: 'Telok Ayer Street', side: 280, box: [-300, -250, -246, -206], kind: 'moto', occ: 0.8 },
  { n: 'Telok Ayer Street', side: 280, box: [-300, -250, -200, -150] },
  { n: 'Telok Ayer Street', side: 300, box: [-350, -300, -100, -25] },
  { n: 'Telok Ayer Street', side: 120, box: [-350, -300, -100, -25] },
  { n: 'Telok Ayer Street', side: 300, box: [-440, -405, 75, 115], kind: 'angled', occ: 0.9 },
  // Keong Saik Rd: both kerbs on the straight past LouLou, the west kerb further north, the
  // north-west kerb on the leg down to New Bridge Rd
  { n: 'Keong Saik Road', side: 90, box: [318, 348, -200, -100] },
  { n: 'Keong Saik Road', side: 270, box: [318, 348, -200, -100] },
  { n: 'Keong Saik Road', side: 285, box: [295, 335, -100, 0] },
  { n: 'Keong Saik Road', side: 300, box: [205, 280, 60, 160] },
  // Amoy St: both kerbs the whole way, lorries included; the north kerb of the east-west leg
  { n: 'Amoy Street', side: 120, box: [-400, -240, -95, 160] },
  { n: 'Amoy Street', side: 300, box: [-400, -240, -95, 160] },
  { n: 'Amoy Street', side: 15, box: [-300, -255, -140, -118] },
  // Club St: north-west kerb of the slope
  { n: 'Club Street', side: 305, box: [-178, -105, 55, 150] },
  // Temple St: both kerbs, the west end only on the north-east kerb
  { n: 'Temple Street', side: 30, box: [-60, 165, 140, 290] },
  { n: 'Temple Street', side: 210, box: [-25, 165, 140, 290] },
  // Mosque St: north kerb on the west half, both kerbs on the east half
  { n: 'Mosque Street', side: 30, box: [-135, 50, 240, 380] },
  { n: 'Mosque Street', side: 210, box: [-60, 50, 290, 380] },
  // Duxton Rd: both kerbs; the west kerb is double yellow at the north end and by #132
  { n: 'Duxton Road', side: 90, box: [120, 175, -345, -160] },
  { n: 'Duxton Road', side: 270, box: [120, 175, -345, -252] },
  { n: 'Duxton Road', side: 270, box: [120, 175, -234, -168] },
  // Ann Siang Rd: both kerbs
  { n: 'Ann Siang Road', side: 56, box: [-195, -105, -70, 55] },
  { n: 'Ann Siang Road', side: 236, box: [-195, -105, -70, 55] },
  // Stanley St: north-west kerb
  { n: 'Stanley Street', side: 301 },
  // Gemmill Lane: south-west kerb at the Club St end
  { n: 'Gemmill Lane', side: 235, box: [-306, -274, 145, 185] },
  // Teck Lim Rd straight: both kerbs, mostly empty
  { n: 'Teck Lim Road', side: 57, box: [268, 302, -108, -68], occ: 0.2 },
  { n: 'Teck Lim Road', side: 237, box: [268, 302, -108, -68], occ: 0.2 },
  // Tras St: both kerbs south of the works
  { n: 'Tras Street', side: 100, box: [-5, 35, -362, -266] },
  { n: 'Tras Street', side: 280, box: [-5, 35, -362, -266] },
  // McCallum St: both kerbs at the Telok Ayer end
  { n: 'McCallum Street', side: 30, box: [-338, -305, -160, -135] },
  { n: 'McCallum Street', side: 210, box: [-338, -305, -160, -135] },
  // Boon Tat St: south kerb near Amoy St, north kerb west of Telok Ayer St
  { n: 'Boon Tat Street', side: 211, box: [-388, -342, 50, 90] },
  { n: 'Boon Tat Street', side: 31, box: [-432, -394, 20, 55] },
  // Banda St: west kerb by the housing block
  { n: 'Banda Street', side: 303 },
  // Jiak Chuan Rd: both kerbs
  { n: 'Jiak Chuan Road', side: 145 },
  { n: 'Jiak Chuan Road', side: 325 },
  // Neil Rd: south-east kerb of the eastern stretch
  { n: 'Neil Road', side: 133, box: [250, 302, -226, -168] },
];
/** zebra and signalised crossings (kept in step with the crossing() calls below): no lots within 10 m */
const CROSSING_PTS: [number, number][] = [[-13, 18], [-63, 97], [-83, 132], [-111, 182], [22, -87], [53, -46.5], [51.5, -75.5], [-44, 31], [-40, 151], [44, -21], [-125, 259]];

export interface BayStrip {
  /** lot centreline, start to end */
  a: [number, number];
  b: [number, number];
  /** outward normal (towards the kerb) */
  nx: number;
  nz: number;
  depth: number;
  kind: 'parallel' | 'angled' | 'moto';
  occ: number;
  /** asphalt added beyond the OSM carriageway, up to the kerb line */
  ext?: [number, number][];
  extW?: number;
}

function kerbsideStrips(roads: RoadLike[], isInsideBuilding: (x: number, z: number) => boolean, busStops: [number, number][] = []): BayStrip[] {
  const out: BayStrip[] = [];
  const others = roads.filter((r) => r.k !== 'pedestrian' && r.p.length >= 2);
  const nearOther = (x: number, z: number, name: string) => {
    for (const r of others) {
      if (r.n === name && r.n) continue;
      const pad = r.n ? r.w / 2 + 4.5 : r.w / 2 + 1.5; // junction mouths; unnamed service lanes are driveways
      for (let i = 0; i < r.p.length - 1; i++) {
        const [ax, az] = r.p[i], [bx, bz] = r.p[i + 1];
        if (Math.min(ax, bx) - pad > x || Math.max(ax, bx) + pad < x || Math.min(az, bz) - pad > z || Math.max(az, bz) + pad < z) continue;
        const dx = bx - ax, dz = bz - az;
        const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1)));
        if (Math.hypot(ax + dx * t - x, az + dz * t - z) < pad) return true;
      }
    }
    return false;
  };
  for (const r of roads) {
    if (!r.n || r.k === 'pedestrian' || r.p.length < 2) continue;
    const specs = KERB_PARKING.filter((k) => k.n === r.n);
    if (!specs.length) continue;
    const hw = r.w / 2;
    for (let i = 0; i < r.p.length - 1; i++) {
      const [ax, az] = r.p[i], [bx, bz] = r.p[i + 1];
      const L = Math.hypot(bx - ax, bz - az);
      if (L < 6) continue;
      const tx = (bx - ax) / L, tz = (bz - az) / L;
      // both kerbs first: the lots may stand off-centre, as long as one 3 m running lane stays between them
      type Side = { side: number; nx: number; nz: number; spec?: KerbPark; kerb: number; kind: 'parallel' | 'angled' | 'moto'; depth: number; outer: number };
      const sides: Side[] = [-1, 1].map((side) => {
        const nx = -tz * side, nz = tx * side;
        const bearing = ((Math.atan2(-nx, nz) * 180) / Math.PI + 360) % 360;
        const mx = (ax + bx) / 2, mz = (az + bz) / 2;
        const spec = specs.find((k) => {
          const d = Math.abs(((bearing - k.side + 540) % 360) - 180);
          if (d > 55) return false;
          if (!k.box) return true;
          const [x0, x1, z0, z1] = k.box;
          return mx >= x0 && mx <= x1 && mz >= z0 && mz <= z1;
        });
        // kerb line: the shopfront (behind the 1.8 m five-foot way) less a ~1.2 m footpath
        let clear = 20;
        for (const f of [0.2, 0.5, 0.8]) {
          const px = ax + (bx - ax) * f, pz = az + (bz - az) * f;
          let d = 0.5;
          while (d < 20 && !isInsideBuilding(px + nx * d, pz + nz * d)) d += 0.25;
          clear = Math.min(clear, d);
        }
        const kerb = Math.min(clear - 1.8 - 1.2, hw + 6);
        let kind: Side['kind'] = spec?.kind ?? 'parallel';
        let depth = kind === 'angled' ? 4.8 : kind === 'moto' ? 2.4 : 2.2;
        let outer = Math.min(kerb, hw + depth);
        if (kind === 'angled' && outer - depth < 1.6) { kind = 'parallel'; depth = 2.2; outer = Math.min(kerb, hw + depth); }
        return { side, nx, nz, spec, kerb, kind, depth, outer };
      });
      const inner = (q: Side) => (q.spec ? q.outer - q.depth : Math.min(q.kerb, hw));
      for (const q of sides) if (q.spec && (inner(q) < 0.3 || q.outer < hw - 1.0)) q.spec = undefined;
      if (inner(sides[0]) + inner(sides[1]) < 3.0) {
        const parked = sides.filter((q) => q.spec).sort((p, q) => inner(p) - inner(q));
        if (parked.length) parked[0].spec = undefined;
        if (inner(sides[0]) + inner(sides[1]) < 3.0) for (const q of sides) q.spec = undefined;
      }
      for (const { nx, nz, spec, kind, depth, outer } of sides) {
        if (!spec) continue;
        // runs of kerb clear of junction mouths, driveways, crossings and bus bays
        const ok: boolean[] = [];
        for (let d = 0; d <= L; d += 1) {
          const kx = ax + tx * d + nx * (outer - depth / 2), kz = az + tz * d + nz * (outer - depth / 2);
          ok.push(!nearOther(kx, kz, r.n) && !CROSSING_PTS.some(([cx, cz]) => Math.hypot(cx - kx, cz - kz) < 10) && !busStops.some(([cx, cz]) => Math.hypot(cx - kx, cz - kz) < 18));
        }
        let s0 = -1;
        for (let k = 0; k <= ok.length; k++) {
          if (k < ok.length && ok[k]) { if (s0 < 0) s0 = k; continue; }
          if (s0 >= 0) {
            const d0 = s0 + 0.5, d1 = k - 1 - 0.5;
            if (d1 - d0 >= (kind === 'moto' ? 3 : 5.4)) {
              const off = outer - depth / 2;
              const st: BayStrip = {
                a: [ax + tx * d0 + nx * off, az + tz * d0 + nz * off],
                b: [ax + tx * d1 + nx * off, az + tz * d1 + nz * off],
                nx, nz, depth, kind, occ: spec.occ ?? 0.8,
              };
              if (outer > hw + 0.05) {
                const eo = (hw - 0.1 + outer) / 2;
                st.ext = [[ax + tx * d0 + nx * eo, az + tz * d0 + nz * eo], [ax + tx * d1 + nx * eo, az + tz * d1 + nz * eo]];
                st.extW = outer - hw + 0.1;
              }
              out.push(st);
            }
            s0 = -1;
          }
        }
      }
    }
  }
  return out;
}

// Surface car parks (OSM amenity=parking, parking=surface; each checked on official Street View: full of
// cars behind barrier gates): Duxton Hill Car Park (V025 / V038), Spring St / Banda St (V007), Neil Rd,
// the Amoy St and Erskine Rd back car parks, Peck Seah St. Asphalt at road level inside a granite kerb,
// white bay lines, about 80% of lots taken.
export const SURFACE_CAR_PARKS: [number, number][][] = [
  [[197.1, -209.8], [196.3, -226.3], [148.3, -223.2], [150.5, -188.8], [181.5, -208.0]], // way 641798943 Duxton Hill Car Park
  [[79.5, 49.2], [123.1, -21.1], [102.2, -53.3], [59.0, -23.9], [68.2, -15.1], [42.2, 30.4]], // way 876007709 Spring St
  [[302.6, -177.9], [287.2, -191.6], [270.0, -172.5], [279.0, -164.5], [289.7, -176.5], [296.2, -170.7]], // way 171979079 Neil Rd
  [[-286.1, -20.2], [-306.3, -29.7], [-317.4, -6.4], [-297.2, 3.1]], // way 738990963 Amoy St
  [[-56.4, -5.8], [-69.7, -17.9], [-55.8, -33.0], [-42.5, -20.9]], // way 1060427652 Erskine Rd
  [[-46.5, -398.4], [-135.3, -387.7], [-148.2, -378.2], [-126.7, -349.4], [-105.8, -351.0], [-108.0, -380.8], [-77.8, -383.0], [-73.2, -320.0], [-102.4, -317.9], [-66.8, -272.9]], // way 991607406 Peck Seah St
];
function inPoly(r: [number, number][], x: number, z: number) {
  let c = false;
  for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
    const [xi, zi] = r[i], [xj, zj] = r[j];
    if (zi > z !== zj > z && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) c = !c;
  }
  return c;
}
/** Perpendicular lots in double rows across each car park, along its longest side: [bay centre, yaw, line segments]. */
function carParkLayout(poly: [number, number][], isInsideBuilding: (x: number, z: number) => boolean) {
  let best = 0, ux = 1, uz = 0;
  for (let i = 0; i < poly.length; i++) {
    const [ax, az] = poly[i], [bx, bz] = poly[(i + 1) % poly.length];
    const L = Math.hypot(bx - ax, bz - az);
    if (L > best) { best = L; ux = (bx - ax) / L; uz = (bz - az) / L; }
  }
  const vx = -uz, vz = ux;
  let u0 = Infinity, u1 = -Infinity, v0 = Infinity, v1 = -Infinity;
  for (const [x, z] of poly) {
    const u = x * ux + z * uz, v = x * vx + z * vz;
    u0 = Math.min(u0, u); u1 = Math.max(u1, u); v0 = Math.min(v0, v); v1 = Math.max(v1, v);
  }
  const W = (u: number, v: number): [number, number] => [ux * u + vx * v, uz * u + vz * v];
  const ok = (u: number, v: number) => { const [x, z] = W(u, v); return inPoly(poly, x, z) && !isInsideBuilding(x, z); };
  const bays: { x: number; z: number; yaw: number }[] = [];
  const lines: [number, number, number, number][] = [];
  // rows: [lot 5 m][aisle 6 m][lot 5 m][lot 5 m][aisle 6 m]...; each row faces its aisle
  const rows: { v: number; dir: number }[] = [];
  let v = v0 + 0.8;
  rows.push({ v, dir: 1 });
  v += 5 + 6;
  while (v + 5 < v1) {
    rows.push({ v, dir: -1 });
    if (v + 10 < v1) rows.push({ v: v + 5, dir: 1 });
    v += 10 + 6;
  }
  for (const r of rows) {
    for (let u = u0 + 0.6; u + 2.5 < u1 - 0.6; u += 2.5) {
      const corners = [[u, r.v], [u + 2.5, r.v], [u, r.v + 5], [u + 2.5, r.v + 5]];
      if (!corners.every(([a, b]) => ok(a, b))) continue;
      const [cx, cz] = W(u + 1.25, r.v + 2.5);
      // nose into the lot, away from the aisle
      const ny = r.dir > 0 ? -1 : 1;
      bays.push({ x: cx, z: cz, yaw: Math.atan2(vx * ny, vz * ny) });
      for (const uu of [u, u + 2.5]) {
        const [x0, z0] = W(uu, r.v), [x1, z1] = W(uu, r.v + 5);
        lines.push([x0, z0, x1, z1]);
      }
    }
  }
  return { bays, lines };
}

export function buildStreetscape(
  scene: THREE.Scene,
  roads: RoadLike[],
  ground: StreetGround,
  isInsideBuilding: (x: number, z: number) => boolean,
  /** bus stop positions: bins and hydrants keep out of the bus bays */
  busStops: [number, number][] = [],
  /** LTA surveyed road paint and URA parking lots (ltaRoadPaint.ts); procedural paint where absent */
  lta: LtaRoadData | null = null,
  /** surveyed LTA signal posts, beacons and bollards are placed by ltaFurniture.ts instead:
   *  crossings with a surveyed signal or beacon nearby get no guessed poles */
  ltaFurn?: { signalNear: (x: number, z: number) => boolean },
  /** LTA kerb islands the fitted carriageways run over: cut back out of the carriageway and kerbed */
  islands: KerbIsland[] = []
): StreetscapeResult {
  const ppm = MASK_N / MASK_SIZE;
  const toPx = (v: number) => (v - MASK_MIN) * ppm;
  // OSM tags these one-way secondaries at 10.4 m; on Street View each is a two-lane carriageway of
  // about 7.4 m, and the full width turned the Neil Rd / Tanjong Pagar Rd fork round Jinrikisha
  // Station into an asphalt field.
  const REAL_WIDTH: Record<string, number> = { 'Neil Road': 7.4, 'Tanjong Pagar Road': 7.4 };
  // (stretches fitted to the LTA kerbs already have their real width: only the OSM-width ones change)
  roads = roads.map((r) => (r.n && REAL_WIDTH[r.n] && r.w > REAL_WIDTH[r.n] && (!lta || Math.abs(r.w - 10.4) < 0.01) ? { ...r, w: REAL_WIDTH[r.n] } : r));
  // Kerbside parking, surveyed street by street on official Street View:
  // the conservation streets are lined with parallel lots marked by short yellow corner ticks, with
  // double yellow lines on the kerbs that have none; raked bays only at the north end of Telok Ayer St.
  // Where the lots stand beyond the OSM carriageway a strip of asphalt is added up to the kerb line,
  // which leaves a ~1.2 m footpath in front of the five-foot way.
  // (with the LTA survey loaded the lots come from URA's lot polygons instead, and the carriageway
  // already reaches the real kerb: kerbFit.ts)
  const bayStrips = lta ? [] : kerbsideStrips(roads, isInsideBuilding, busStops);
  const inBayStrip = (x: number, z: number) =>
    bayStrips.some((b) => {
      const dx = b.b[0] - b.a[0], dz = b.b[1] - b.a[1];
      const L2 = dx * dx + dz * dz || 1;
      const t = ((x - b.a[0]) * dx + (z - b.a[1]) * dz) / L2;
      if (t < -0.02 || t > 1.02) return false;
      return Math.hypot(b.a[0] + dx * t - x, b.a[1] + dz * t - z) < b.depth / 2 + 0.45;
    });
  roads = [...roads, ...bayStrips.filter((b) => b.ext).map((b) => ({ p: b.ext!, w: b.extW!, k: 'service', n: 'parking bays' }) as RoadLike)];
  const carRoads = roads.filter((r) => r.k !== 'pedestrian' && r.p.length >= 2);
  // car parks keep a ~3.5 m verge wherever they run along a road (Street View: hedge, lawn, trees)
  const roadClear = (x: number, z: number) =>
    !carRoads.some((r) => r.n !== 'parking bays' && r.p.some((q, k) => {
      if (k === r.p.length - 1) return false;
      const pad = r.w / 2 + 3.5;
      const [ax, az] = q, [bx, bz] = r.p[k + 1];
      if (Math.min(ax, bx) - pad > x || Math.max(ax, bx) + pad < x || Math.min(az, bz) - pad > z || Math.max(az, bz) + pad < z) return false;
      const dx = bx - ax, dz = bz - az;
      const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1)));
      return Math.hypot(ax + dx * t - x, az + dz * t - z) < pad;
    }));
  const carParkOk = (poly: [number, number][]) => (x: number, z: number) => inPoly(poly, x, z) && !isInsideBuilding(x, z) && roadClear(x, z);
  const pedRoads = roads.filter((r) => r.k === 'pedestrian' && r.p.length >= 2);

  // ---- 1. Mask: R = carriageway, G = distance-from-kerb ramp, B = pedestrian street ----
  const { c: mc, ctx } = canvas(MASK_N, MASK_N);
  ctx.fillStyle = '#000';
  ctx.fillRect(0, 0, MASK_N, MASK_N);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.globalCompositeOperation = 'lighten';
  const stroke = (r: RoadLike, width: number, style: string) => {
    ctx.strokeStyle = style;
    ctx.lineWidth = Math.max(1, width * ppm);
    ctx.beginPath();
    ctx.moveTo(toPx(r.p[0][0]), toPx(r.p[0][1]));
    for (let i = 1; i < r.p.length; i++) ctx.lineTo(toPx(r.p[i][0]), toPx(r.p[i][1]));
    ctx.stroke();
  };
  for (const r of pedRoads) stroke(r, r.w + 3.0, 'rgb(0,0,255)');
  const STEPS = 20;
  for (const r of carRoads) {
    for (let k = 0; k <= STEPS; k++) {
      const d = RAMP * (1 - k / STEPS);
      stroke(r, r.w + 0.2 + 2 * d, `rgb(0,${Math.round((255 * k) / STEPS)},0)`);
    }
  }
  // the carriageway itself; kerb-fitted roads in runs whose width varies by at most 0.24 m, so the
  // mask edge (half width + 0.1 m) stays under the kerb stone laid along the smooth edge
  for (const r of carRoads) for (const q of widthRuns(r)) stroke(q, q.w + 0.2, 'rgb(255,255,255)');
  if (islands.length) {
    ctx.globalCompositeOperation = 'source-over';
    ctx.fillStyle = '#000';
    for (const { ring } of islands) {
      ctx.beginPath();
      ctx.moveTo(toPx(ring[0][0]), toPx(ring[0][1]));
      for (let i = 1; i < ring.length; i++) ctx.lineTo(toPx(ring[i][0]), toPx(ring[i][1]));
      ctx.closePath();
      ctx.fill();
    }
    ctx.globalCompositeOperation = 'lighten';
  }
  const img = ctx.getImageData(0, 0, MASK_N, MASK_N).data;
  const carr = new Uint8Array(MASK_N * MASK_N);
  for (let i = 0; i < carr.length; i++) carr[i] = img[i * 4];
  const maskTex = new THREE.CanvasTexture(mc);
  maskTex.flipY = false;
  maskTex.generateMipmaps = false;
  maskTex.minFilter = THREE.LinearFilter;
  maskTex.magFilter = THREE.LinearFilter;
  maskTex.wrapS = maskTex.wrapT = THREE.ClampToEdgeWrapping;
  maskTex.needsUpdate = true;
  // 36 MB of canvas in the page and as much again in the GPU process: the shaders sample the GPU copy and
  // the CPU side reads `carr` (above), so the canvas goes after the upload
  releaseAfterUpload(maskTex);
  ground.setMask(maskTex);

  const onCarriageway = (x: number, z: number) => {
    const px = toPx(x), py = toPx(z);
    if (px < 1 || py < 1 || px >= MASK_N - 1 || py >= MASK_N - 1) return false;
    // bilinear, same threshold as the shader
    const x0 = Math.floor(px - 0.5), y0 = Math.floor(py - 0.5);
    const fx = px - 0.5 - x0, fy = py - 0.5 - y0;
    const at = (xx: number, yy: number) => carr[yy * MASK_N + xx];
    const v =
      at(x0, y0) * (1 - fx) * (1 - fy) + at(x0 + 1, y0) * fx * (1 - fy) + at(x0, y0 + 1) * (1 - fx) * fy + at(x0 + 1, y0 + 1) * fx * fy;
    return v > 127;
  };

  // ---- 2. Asphalt: wide world-UV ribbons sitting below the footpath plane ----
  {
    const pos: number[] = [];
    // wear.x = distance across the carriageway from its left edge (m), wear.y = 1 on ribbons
    const wear: number[] = [];
    let wx = 0, wy = 0;
    // the round joints sit 5 mm under the ribbons, so the two never fight for depth (the wheel
    // tracks on the ribbons would flicker through the plain joints)
    let jy = 0;
    const add = (x: number, z: number) => {
      pos.push(x, ROAD_Y - jy, z);
      wear.push(wx, wy);
    };
    for (const r of carRoads) {
      const pts = r.p;
      const hw = r.w / 2 + 1.6;
      const L = -1.6, Rr = r.w + 1.6;
      jy = 0;
      for (let i = 0; i < pts.length - 1; i++) {
        const [x1, z1] = pts[i];
        const [x2, z2] = pts[i + 1];
        const l = Math.hypot(x2 - x1, z2 - z1);
        if (l < 0.05) continue;
        const nx = -(z2 - z1) / l, nz = (x2 - x1) / l;
        const a = [x1 - nx * hw, z1 - nz * hw], b = [x1 + nx * hw, z1 + nz * hw];
        const c2 = [x2 - nx * hw, z2 - nz * hw], d = [x2 + nx * hw, z2 + nz * hw];
        wy = 1;
        wx = L; add(a[0], a[1]); wx = Rr; add(b[0], b[1]); wx = L; add(c2[0], c2[1]);
        wx = Rr; add(b[0], b[1]); add(d[0], d[1]); wx = L; add(c2[0], c2[1]);
        wy = 0;
        wx = 0;
      }
      jy = 0.005;
      for (const [cx, cz] of pts) {
        const S = 14;
        for (let s = 0; s < S; s++) {
          const a0 = (s / S) * Math.PI * 2, a1 = ((s + 1) / S) * Math.PI * 2;
          add(cx, cz);
          add(cx + Math.cos(a1) * hw, cz + Math.sin(a1) * hw);
          add(cx + Math.cos(a0) * hw, cz + Math.sin(a0) * hw);
        }
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('wear', new THREE.Float32BufferAttribute(wear, 2));
    const uv = new Float32Array((pos.length / 3) * 2);
    const nor = new Float32Array(pos.length);
    for (let i = 0; i < pos.length / 3; i++) {
      uv[i * 2] = pos[i * 3] / 6.0;
      uv[i * 2 + 1] = pos[i * 3 + 2] / 6.0;
      nor[i * 3 + 1] = 1;
    }
    g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    g.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
    // weathered asphalt: aggregate, cracks, sealant, patches, wheel tracks, gutter grime (roadSurface.ts)
    const m = new THREE.Mesh(g, makeAsphaltMaterial({ mask: maskTex, maskBox: new THREE.Vector3(MASK_MIN, MASK_MIN, MASK_SIZE) }));
    m.name = 'carriageway';
    m.receiveShadow = true;
    scene.add(m);
  }

  // ---- 3. Granite kerbs (top + chamfer + road face), dropped where another carriageway lies behind ----
  const kerbW = 0.3;
  const kerbB: { pos: number[]; nor: number[]; uv: number[] } = { pos: [], nor: [], uv: [] };
  // main roads: LTA black-and-white painted kerb (Street View on South Bridge / Neil / New Bridge Rd)
  const kerbBW: { pos: number[]; nor: number[]; uv: number[] } = { pos: [], nor: [], uv: [] };
  const pushQuad = (
    B: { pos: number[]; nor: number[]; uv: number[] },
    a: number[], b: number[], c: number[], d: number[], n: number[], u0: number, u1: number, v0: number, v1: number
  ) => {
    // a,b bottom (u0,u1) ; d,c top. Emit both triangles with winding matching n.
    const e1 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
    const e2 = [d[0] - a[0], d[1] - a[1], d[2] - a[2]];
    const cr = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]];
    const ok = cr[0] * n[0] + cr[1] * n[1] + cr[2] * n[2] >= 0;
    const P = ok ? [a, b, c, a, c, d] : [a, c, b, a, d, c];
    const U = ok
      ? [[u0, v0], [u1, v0], [u1, v1], [u0, v0], [u1, v1], [u0, v1]]
      : [[u0, v0], [u1, v1], [u1, v0], [u0, v0], [u0, v1], [u1, v1]];
    for (let i = 0; i < 6; i++) {
      B.pos.push(P[i][0], P[i][1], P[i][2]);
      B.nor.push(n[0], n[1], n[2]);
      B.uv.push(U[i][0], U[i][1]);
    }
  };
  const kerbRuns: { x: number; z: number; nx: number; nz: number; dx: number; dz: number; major: boolean; w: number }[] = [];
  /** kerb face midpoints of the road kerbs, so an island's own kerb is not laid twice */
  const roadKerbAt: [number, number][] = [];
  for (const r of carRoads) {
    // kerb-fitted roads carry their width per vertex: the kerb follows that smooth edge, and the
    // piece's constant mask edge lies under the stone (kerbFit.ts)
    const { pts, hws } = densifyW(r, 1.0);
    if (pts.length < 2) continue;
    const ns = vertexNormals(pts);
    const major = r.k === 'primary' || r.k === 'secondary';
    const own = r.wv ? 0.2 : 0; // the own mask edge may lie up to 0.22 m behind the kerb face
    let cum = 0;
    for (let i = 0; i < pts.length - 1; i++) {
      const seg = Math.hypot(pts[i + 1][0] - pts[i][0], pts[i + 1][1] - pts[i][1]);
      for (const s of [-1, 1]) {
        const off = (j: number, o: number) => [pts[j][0] + ns[j][0] * s * o, pts[j][1] + ns[j][1] * s * o];
        const mx = (pts[i][0] + pts[i + 1][0]) / 2, mz = (pts[i][1] + pts[i + 1][1]) / 2;
        const mnx = (ns[i][0] + ns[i + 1][0]) / 2 * s, mnz = (ns[i][1] + ns[i + 1][1]) / 2 * s;
        const hw = (hws[i] + hws[i + 1]) / 2;
        if (onCarriageway(mx + mnx * (hw + 0.55), mz + mnz * (hw + 0.55))) continue;
        if (onCarriageway(mx + mnx * (hw + 0.15 + own), mz + mnz * (hw + 0.15 + own))) {
          // the kerb itself sits on someone else's carriageway (junction mouth)
          if (onCarriageway(mx + mnx * (hw + 0.3 + own * 0.6), mz + mnz * (hw + 0.3 + own * 0.6))) continue;
        }
        const ha = hws[i], hb = hws[i + 1];
        const i0 = off(i, ha), i1 = off(i + 1, hb);
        const c0 = off(i, ha + 0.03), c1 = off(i + 1, hb + 0.03);
        const o0 = off(i, ha + kerbW), o1 = off(i + 1, hb + kerbW);
        const u0 = cum, u1 = cum + seg;
        const faceN = [-mnx, 0, -mnz];
        // LTA black/white kerbs: main roads, plus traffic islands and medians on any road
        // (the kerb backs onto another carriageway within 12 m with no building between)
        let island = false;
        if (!major)
          for (let d = 1; d <= 12; d += 1) {
            const qx = mx + mnx * (hw + d), qz = mz + mnz * (hw + d);
            if (isInsideBuilding(qx, qz)) break;
            if (onCarriageway(qx, qz)) { island = true; break; }
          }
        const kB = major || island ? kerbBW : kerbB;
        const lo = ROAD_Y - 0.02, hi = KERB_TOP - 0.03;
        pushQuad(kB, [i0[0], lo, i0[1]], [i1[0], lo, i1[1]], [i1[0], hi, i1[1]], [i0[0], hi, i0[1]], faceN, u0, u1, 0.0, 0.45);
        const chN = [-mnx * 0.7, 0.7, -mnz * 0.7];
        pushQuad(kB, [i0[0], hi, i0[1]], [i1[0], hi, i1[1]], [c1[0], KERB_TOP, c1[1]], [c0[0], KERB_TOP, c0[1]], chN, u0, u1, 0.45, 0.55);
        pushQuad(kB, [c0[0], KERB_TOP, c0[1]], [c1[0], KERB_TOP, c1[1]], [o1[0], KERB_TOP, o1[1]], [o0[0], KERB_TOP, o0[1]], [0, 1, 0], u0, u1, 0.55, 1.0);
        // back face down to the footpath (1.5 cm lip)
        pushQuad(kB, [o0[0], PAVE_Y - 0.01, o0[1]], [o1[0], PAVE_Y - 0.01, o1[1]], [o1[0], KERB_TOP, o1[1]], [o0[0], KERB_TOP, o0[1]], [mnx, 0, mnz], u0, u1, 0.95, 1.0);
        roadKerbAt.push([(i0[0] + i1[0]) / 2, (i0[1] + i1[1]) / 2]);
        if (i % 9 === 4) kerbRuns.push({ x: mx, z: mz, nx: mnx, nz: mnz, dx: pts[i + 1][0] - pts[i][0], dz: pts[i + 1][1] - pts[i][1], major, w: hw * 2 });
      }
      cum += seg;
    }
  }
  // the restored kerb islands: LTA black-and-white kerb round the loop wherever no road kerb
  // already runs along it (a median's sides are its carriageways' own kerbs); on the narrow
  // dividers the two kerb tops meet over the island
  if (islands.length) {
    const near = new Map<number, [number, number][]>();
    const cell = (x: number, z: number) => (Math.floor(x / 2) + 8192) * 16384 + Math.floor(z / 2) + 8192;
    for (const p of roadKerbAt) {
      const k = cell(p[0], p[1]);
      const a = near.get(k);
      if (a) a.push(p);
      else near.set(k, [p]);
    }
    const kerbed = (x: number, z: number) => {
      for (let i = -1; i <= 1; i++)
        for (let j = -1; j <= 1; j++)
          for (const [px, pz] of near.get(cell(x + i * 2, z + j * 2)) ?? []) if ((px - x) ** 2 + (pz - z) ** 2 < 0.5 * 0.5) return true;
      return false;
    };
    for (const isl of islands) {
      const ring = isl.ring;
      const kw = Math.max(0.12, Math.min(kerbW, isl.w / 2 - 0.01));
      let cum = 0;
      for (let i = 0; i < ring.length; i++) {
        const a = ring[i], b = ring[(i + 1) % ring.length];
        const seg = Math.hypot(b[0] - a[0], b[1] - a[1]);
        if (seg < 0.02) continue;
        const mx = (a[0] + b[0]) / 2, mz = (a[1] + b[1]) / 2;
        let nx = (b[1] - a[1]) / seg, nz = -(b[0] - a[0]) / seg;
        if (!inRing(ring, mx - nx * 0.05, mz - nz * 0.05)) {
          nx = -nx;
          nz = -nz;
        }
        // (n points out of the island, onto the road)
        const u0 = cum, u1 = cum + seg;
        cum += seg;
        if (kerbed(mx, mz)) continue;
        const lo = ROAD_Y - 0.02, hi = KERB_TOP - 0.03;
        const at = (p: [number, number], d: number) => [p[0] - nx * d, p[1] - nz * d];
        const c0 = at(a, 0.03), c1 = at(b, 0.03), o0 = at(a, kw), o1 = at(b, kw);
        pushQuad(kerbBW, [a[0], lo, a[1]], [b[0], lo, b[1]], [b[0], hi, b[1]], [a[0], hi, a[1]], [nx, 0, nz], u0, u1, 0.0, 0.45);
        pushQuad(kerbBW, [a[0], hi, a[1]], [b[0], hi, b[1]], [c1[0], KERB_TOP, c1[1]], [c0[0], KERB_TOP, c0[1]], [nx * 0.7, 0.7, nz * 0.7], u0, u1, 0.45, 0.55);
        pushQuad(kerbBW, [c0[0], KERB_TOP, c0[1]], [c1[0], KERB_TOP, c1[1]], [o1[0], KERB_TOP, o1[1]], [o0[0], KERB_TOP, o0[1]], [0, 1, 0], u0, u1, 0.55, 1.0);
        pushQuad(kerbBW, [o0[0], PAVE_Y - 0.01, o0[1]], [o1[0], PAVE_Y - 0.01, o1[1]], [o1[0], KERB_TOP, o1[1]], [o0[0], KERB_TOP, o0[1]], [-nx, 0, -nz], u0, u1, 0.95, 1.0);
      }
    }
  }
  const kerbTex = repTex(kerbCanvas());
  const kerbGeo = new THREE.BufferGeometry();
  kerbGeo.setAttribute('position', new THREE.Float32BufferAttribute(kerbB.pos, 3));
  kerbGeo.setAttribute('normal', new THREE.Float32BufferAttribute(kerbB.nor, 3));
  kerbGeo.setAttribute('uv', new THREE.Float32BufferAttribute(kerbB.uv, 2));
  const kerbMat = new THREE.MeshStandardMaterial({ map: kerbTex, roughness: 0.82 });
  weatherKerb(kerbMat, false);
  const kerbMesh = new THREE.Mesh(kerbGeo, kerbMat);
  kerbMesh.receiveShadow = true;
  kerbMesh.castShadow = true;
  scene.add(kerbMesh);
  if (kerbBW.pos.length) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(kerbBW.pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(kerbBW.nor, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(kerbBW.uv, 2));
    const t = repTex(islandKerbCanvas());
    t.repeat.set(0.5, 1); // 1 m painted blocks
    const bwMat = new THREE.MeshStandardMaterial({ map: t, roughness: 0.8 });
    weatherKerb(bwMat, true);
    const m = new THREE.Mesh(g, bwMat);
    m.receiveShadow = m.castShadow = true;
    m.name = 'kerbBlackWhite';
    scene.add(m);
  }
  // copied into the geometries above (this scope outlives the build: see FlatBucket.build)
  kerbB.pos = kerbB.nor = kerbB.uv = kerbBW.pos = kerbBW.nor = kerbBW.uv = [];

  // ---- 4. Steel drain gratings in the drain-cover strip along every major road ----
  const grateB = new FlatBucket();
  for (const k of kerbRuns) {
    if (!k.major) continue;
    const off = k.w / 2 + 0.3 + 0.25;
    const gx = k.x + k.nx * off, gz = k.z + k.nz * off;
    if (isInsideBuilding(gx, gz) || onCarriageway(gx, gz)) continue;
    grateB.quad(gx, gz, k.dx, k.dz, 0.9, 0.42, PAVE_Y + 0.004);
  }
  // road gullies: a steel grating in the gutter against the kerb every ~27 m on every street
  kerbRuns.forEach((k, i) => {
    if (hash(i * 7.31 + k.x * 0.13) > 0.4) return;
    const off = k.w / 2 - 0.14;
    const gx = k.x + k.nx * off, gz = k.z + k.nz * off;
    if (!onCarriageway(gx, gz) || !onCarriageway(gx - k.nx * 0.5, gz - k.nz * 0.5)) return;
    grateB.quad(gx, gz, k.dx, k.dz, 0.9, 0.24, ROAD_Y + 0.004);
  });
  const gg = grateB.build();
  if (gg) {
    const gm = new THREE.Mesh(gg, new THREE.MeshStandardMaterial({ map: repTex(grateCanvas()), metalness: 0.5, roughness: 0.6, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));
    gm.receiveShadow = true;
    scene.add(gm);
  }

  // ---- 5. Road paint from the real centrelines ----
  const white = new FlatBucket();
  const yellow = new FlatBucket();
  const red = new FlatBucket();
  const wordB = new FlatBucket();
  const PY = ROAD_Y + 0.008;
  // surface car parks that URA surveys lot by lot get the real lots instead of the generated layout
  const carParkOks = SURFACE_CAR_PARKS.map((poly) => carParkOk(poly));
  const carParkAt = (x: number, z: number) => (carParkOks.some((ok) => ok(x, z)) ? PAVE_Y : null);
  const t0Lta = performance.now();
  // The LTA survey still carries the markings of streets since pedestrianised (Pagoda St keeps a double
  // yellow and zig-zag lines from when it was a road): a line that runs mostly within a pedestrian street
  // is not painted, wherever the carriageway test would let part of it through
  const onPed = (x: number, z: number) =>
    pedRoads.some((r) => r.p.some((q, k) => {
      if (k === r.p.length - 1) return false;
      const [ax, az] = q, [bx, bz] = r.p[k + 1];
      const dx = bx - ax, dz = bz - az;
      const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1)));
      return Math.hypot(ax + dx * t - x, az + dz * t - z) < r.w / 2 + 1.5;
    }));
  const ltaPed = lta ? { ...lta, lanes: lta.lanes.filter((l) => l.p.filter(([x, z]) => onPed(x, z)).length * 2 <= l.p.length) } : null;
  const ltaPaint = ltaPed ? buildLtaPaint(ltaPed, { onCarriageway, white, yellow, red, words: wordB, y: PY, carParkAt }) : null;
  const ltaMs = performance.now() - t0Lta;
  const roadIndexOf = new Map<RoadLike, number>();
  carRoads.forEach((r, i) => roadIndexOf.set(r, i));
  // is (x,z) inside the carriageway of a higher-priority road than `self`?
  const pri = (q: RoadLike) => (q.k === 'primary' ? 3 : q.k === 'secondary' ? 2 : q.k === 'residential' ? 1 : 0);
  // whole-road bounding boxes, so a far road is skipped without walking its segments
  const roadBox = carRoads.map((r) => {
    let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
    for (const [px, pz] of r.p) {
      if (px < x0) x0 = px;
      if (px > x1) x1 = px;
      if (pz < z0) z0 = pz;
      if (pz > z1) z1 = pz;
    }
    return [x0, x1, z0, z1];
  });
  const roadPri = carRoads.map(pri);
  const coveredByOther = (self: RoadLike, x: number, z: number, margin: number) => {
    const si = roadIndexOf.get(self)!;
    const sp = pri(self);
    for (let ri = 0; ri < carRoads.length; ri++) {
      const r = carRoads[ri];
      if (r === self) continue;
      if (roadPri[ri] < sp || (roadPri[ri] === sp && ri > si)) continue;
      const hw = r.w / 2 + margin;
      const bb = roadBox[ri];
      if (x < bb[0] - hw || x > bb[1] + hw || z < bb[2] - hw || z > bb[3] + hw) continue;
      for (let i = 0; i < r.p.length - 1; i++) {
        const [ax, az] = r.p[i];
        const [bx, bz] = r.p[i + 1];
        if (Math.max(ax, bx) + hw < x || Math.min(ax, bx) - hw > x || Math.max(az, bz) + hw < z || Math.min(az, bz) - hw > z) continue;
        const dx = bx - ax, dz = bz - az;
        const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1)));
        if (Math.hypot(ax + dx * t - x, az + dz * t - z) < hw) return true;
      }
    }
    return false;
  };
  // procedural lanes, edge lines and arrows only where LTA has no survey of the road surface
  let procM = 0;
  const procedural = (x: number, z: number, r: RoadLike) => !ltaPaint || !ltaPaint.surveyed(x, z, r.w / 2 + 2);
  for (const r of carRoads) {
    if (r.k === 'service') continue;
    const pts = densify(r.p, 0.5);
    const ns = vertexNormals(pts);
    const major = r.k === 'primary' || r.k === 'secondary';
    const lanes = major ? Math.max(2, Math.round(r.w / 3.5)) : 2;
    const oneWay = r.ow === 1;
    let cum = 0;
    for (let i = 0; i < pts.length - 1; i++) {
      const [x0, z0] = pts[i];
      const [x1, z1] = pts[i + 1];
      const seg = Math.hypot(x1 - x0, z1 - z0);
      const [nx, nz] = ns[i];
      const mx = (x0 + x1) / 2, mz = (z0 + z1) / 2;
      if (!procedural(mx, mz, r)) {
        cum += seg;
        continue;
      }
      procM += seg;
      // edge lines: double yellow (no parking) 0.3 m off each kerb, only where the kerb is real
      for (const s of [-1, 1]) {
        const eo = r.w / 2 - 0.3;
        const ex = mx + nx * s * eo, ez = mz + nz * s * eo;
        if (onCarriageway(mx + nx * s * (r.w / 2 + 0.55), mz + nz * s * (r.w / 2 + 0.55))) continue;
        if (coveredByOther(r, ex, ez, -0.4)) continue;
        if (inBayStrip(ex, ez)) continue; // kerbside lots: no yellow line under the cars
        // double yellow on every kerb without lots (Street View: main roads and the shophouse streets)
        for (const extra of [0, 0.2]) {
          const o = eo - extra;
          yellow.seg(x0 + nx * s * o, z0 + nz * s * o, x1 + nx * s * o, z1 + nz * s * o, 0.1, PY);
        }
      }
      // lane lines: 2 m dash / 4 m gap (urban), only where this road owns the carriageway
      const phase = cum % 6;
      if (phase < 2 && r.w >= 7) {
        for (let L = 1; L < lanes; L++) {
          const o = -r.w / 2 + (r.w * L) / lanes;
          const lx = mx + nx * o, lz = mz + nz * o;
          if (coveredByOther(r, lx, lz, -0.5)) continue;
          if (!oneWay && L === lanes / 2) continue; // centre line drawn below
          white.seg(x0 + nx * o, z0 + nz * o, x1 + nx * o, z1 + nz * o, 0.12, PY);
        }
      }
      if (!oneWay && r.w >= 7) {
        // two-way: single white centre line, dashed
        if (cum % 4 < 2.5 && !coveredByOther(r, mx, mz, -0.5)) white.seg(x0, z0, x1, z1, 0.12, PY);
      }
      cum += seg;
    }
    // direction arrows on one-way major roads every ~45 m
    if (major && oneWay) {
      let acc = 0;
      for (let i = 0; i < pts.length - 1; i++) {
        const seg = Math.hypot(pts[i + 1][0] - pts[i][0], pts[i + 1][1] - pts[i][1]);
        acc += seg;
        if (acc < 45) continue;
        acc = 0;
        const [x0, z0] = pts[i];
        const dx = pts[i + 1][0] - x0, dz = pts[i + 1][1] - z0;
        const l = Math.hypot(dx, dz) || 1;
        const ax = dx / l, az = dz / l;
        const [nx, nz] = ns[i];
        for (let L = 0; L < lanes; L++) {
          const o = -r.w / 2 + (r.w * (L + 0.5)) / lanes;
          const cx = x0 + nx * o, cz = z0 + nz * o;
          if (coveredByOther(r, cx, cz, -0.5) || !onCarriageway(cx, cz) || !procedural(cx, cz, r)) continue;
          white.quad(cx - ax * 0.6, cz - az * 0.6, ax, az, 2.4, 0.18, PY);
          // arrow head as two angled bars
          for (const sd of [-1, 1]) {
            const hx = cx + ax * 0.95 + nx * sd * 0.22, hz = cz + az * 0.95 + nz * sd * 0.22;
            white.quad(hx, hz, ax - nx * sd * 0.9, az - nz * sd * 0.9, 0.75, 0.16, PY);
          }
        }
      }
    }
  }

  // ---- 6. Crossings ----
  const tactB = new FlatBucket();
  const roadPoint = (name: string, hx: number, hz: number) => {
    let best: { x: number; z: number; dx: number; dz: number; w: number } | null = null;
    let bd = Infinity;
    for (const r of carRoads) {
      if (r.n !== name) continue;
      for (let i = 0; i < r.p.length - 1; i++) {
        const [ax, az] = r.p[i];
        const [bx, bz] = r.p[i + 1];
        const dx = bx - ax, dz = bz - az;
        const t = Math.max(0, Math.min(1, ((hx - ax) * dx + (hz - az) * dz) / (dx * dx + dz * dz || 1)));
        const px = ax + dx * t, pz = az + dz * t;
        const d = Math.hypot(px - hx, pz - hz);
        if (d < bd) {
          bd = d;
          const l = Math.hypot(dx, dz) || 1;
          best = { x: px, z: pz, dx: dx / l, dz: dz / l, w: r.w };
        }
      }
    }
    return best;
  };
  const galv = new THREE.MeshStandardMaterial({ color: '#8f969c', metalness: 0.6, roughness: 0.4 });
  const black = new THREE.MeshStandardMaterial({ color: '#1b1c1e', roughness: 0.5 });
  const redLamp = new THREE.MeshStandardMaterial({ color: '#ff3b2f', emissive: '#ff2a1a', emissiveIntensity: 1.4 });
  const greenLamp = new THREE.MeshStandardMaterial({ color: '#30e07a', emissive: '#18c060', emissiveIntensity: 1.3 });
  const dimLamp = new THREE.MeshStandardMaterial({ color: '#3a3a3a', roughness: 0.4 });
  const amberGlobe = new THREE.MeshStandardMaterial({ color: '#ffb02e', emissive: '#ff9a1a', emissiveIntensity: 1.2, roughness: 0.3 });
  const belishaTex = repTex(belishaPoleCanvas());
  const belishaMat = new THREE.MeshStandardMaterial({ map: belishaTex, roughness: 0.5 });
  const pushBoxMat = new THREE.MeshStandardMaterial({ color: '#d9b51c', roughness: 0.5 });

  // Kerbside lots. Parallel: 5.4 m lots marked by yellow corner ticks (a short bar along the lane edge
  // with a stub towards the kerb, Street View on Amoy / Keong Saik / Temple St). Raked bays (Telok Ayer
  // St north end): white lines at 60 degrees. Motorcycle lots: white boxes 1 m apart.
  const bays: ParkingBay[] = [];
  for (const b of bayStrips) {
    const [ax, az] = b.a, [bx, bz] = b.b;
    const L = Math.hypot(bx - ax, bz - az);
    const tx = (bx - ax) / L, tz = (bz - az) / L;
    const { nx, nz } = b;
    const hw = b.depth / 2;
    // lane-side edge of the lots
    const ex = ax - nx * hw, ez = az - nz * hw;
    if (b.kind === 'parallel') {
      const n = Math.floor(L / 5.4);
      const d0 = (L - n * 5.4) / 2;
      for (let k = 0; k <= n; k++) {
        const d = d0 + k * 5.4;
        const cx = ex + tx * d, cz = ez + tz * d;
        const l0 = Math.max(-d, -0.45), l1 = Math.min(L - d, 0.45);
        yellow.seg(cx + tx * l0, cz + tz * l0, cx + tx * l1, cz + tz * l1, 0.1, PY);
        yellow.seg(cx, cz, cx + nx * 0.75, cz + nz * 0.75, 0.1, PY);
        if (k < n) bays.push({ x: ax + tx * (d + 2.7) - nx * 0.05, z: az + tz * (d + 2.7) - nz * 0.05, yaw: Math.atan2(tx, tz), occ: b.occ, len: 5.4 });
      }
      continue;
    }
    if (b.kind === 'moto') {
      for (let d = 0; d <= L + 0.01; d += 1.0) {
        const cx = ex + tx * d, cz = ez + tz * d;
        white.seg(cx, cz, cx + nx * b.depth, cz + nz * b.depth, 0.08, PY);
        if (d + 1 <= L) bays.push({ x: ax + tx * (d + 0.5), z: az + tz * (d + 0.5), yaw: Math.atan2(nx, nz), occ: b.occ, moto: true });
      }
      white.seg(ex, ez, ex + tx * L, ez + tz * L, 0.08, PY);
      continue;
    }
    const rake = hw * 0.55;
    for (let d = 0.5; d < L - 0.4; d += 2.5) {
      const cx = ax + tx * d, cz = az + tz * d;
      white.seg(cx - nx * hw, cz - nz * hw, cx + nx * hw + tx * rake, cz + nz * hw + tz * rake, 0.1, PY);
    }
    white.seg(ex, ez, bx - nx * hw, bz - nz * hw, 0.1, PY);
    const rx = nx * 2 * hw + tx * rake, rz = nz * 2 * hw + tz * rake;
    const yaw = Math.atan2(rx, rz);
    for (let d = 0.5 + 1.25; d < L - 1.6; d += 2.5) {
      bays.push({ x: ax + tx * (d + rake / 2), z: az + tz * (d + rake / 2), yaw, occ: b.occ });
    }
  }
  // URA's surveyed lots (ltaRoadPaint.ts): kerbside and surface car-park lots, in street order
  const KERB_OCC = new Map(KERB_PARKING.map((k) => [k.n.toLowerCase(), k.occ ?? 0.8]));
  const uraLotsIn = new Set<number>();
  if (ltaPaint) {
    for (const b of ltaPaint.bays) {
      const occ = KERB_OCC.get(b.place.toLowerCase()) ?? (b.street ? 0.75 : 0.8);
      bays.push({ x: b.x, z: b.z, yaw: b.yaw, occ, len: b.len, moto: b.moto, y: b.street ? undefined : PAVE_Y });
      if (!b.street) SURFACE_CAR_PARKS.forEach((poly, i) => { if (inPoly(poly, b.x, b.z)) uraLotsIn.add(i); });
    }
  }
  // surface car parks: asphalt laid on the paving (1 m cells inside the lot, clear of buildings and the
  // road verge), white lot lines, parked cars
  {
    const CY = PAVE_Y + 0.012;
    const pos: number[] = [], uv: number[] = [];
    for (const [pi, poly] of SURFACE_CAR_PARKS.entries()) {
      const ok = carParkOk(poly);
      let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
      for (const [x, z] of poly) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z); }
      for (let x = Math.floor(x0); x < x1; x++) for (let z = Math.floor(z0); z < z1; z++) {
        if (!ok(x + 0.5, z + 0.5)) continue;
        for (const [px, pz] of [[x, z], [x, z + 1], [x + 1, z + 1], [x, z], [x + 1, z + 1], [x + 1, z]]) { pos.push(px, CY, pz); uv.push(px / 6, pz / 6); }
      }
      if (uraLotsIn.has(pi)) continue; // URA lots painted and parked above
      const lay = carParkLayout(poly, (x, z) => !ok(x, z));
      // the Banda St end of the Spring St lot is the tour-coach park (V105: open tarmac, coaches at the far end)
      const coach = (x: number, z: number) => x > 90 && z < 25 && z > -60;
      for (const [ax, az, bx, bz] of lay.lines) if (!coach((ax + bx) / 2, (az + bz) / 2)) white.seg(ax, az, bx, bz, 0.1, CY + 0.006);
      for (const b of lay.bays) if (!coach(b.x, b.z)) bays.push({ ...b, occ: 0.8, y: PAVE_Y });
    }
    if (pos.length) {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
      g.computeVertexNormals();
      const m = new THREE.Mesh(g, makeAsphaltMaterial({ polygonOffset: true }));
      m.receiveShadow = true;
      m.name = 'surfaceCarParks';
      scene.add(m);
    }
  }
  // parked cars are built by the caller after a break (they take ~2 s of car-paint baking)
  const parkedBays = bays;

  // painted road text (LTA): LOOK RIGHT at each kerb of a crossing, SLOW on zebra approaches
  const lookB = new FlatBucket();
  const slowB = new FlatBucket();
  const zig = (tl: number, a0: number, dir: number, at: (t: number, a: number) => number[], n = 9) => {
    let prev = at(tl, a0);
    for (let k = 1; k <= n; k++) {
      const zz = k % 2 ? 0.28 : -0.28;
      const nxt = at(tl + zz, a0 + dir * k);
      white.seg(prev[0], prev[1], nxt[0], nxt[1], 0.1, PY);
      prev = nxt;
    }
  };
  /** across: optional crossing direction for junction crossings that run diagonally to the
   *  OSM centreline (the crossing is then centred on (hx,hz) itself) */
  const crossing = (name: string, hx: number, hz: number, kind: 'signal' | 'zebra', across?: [number, number], part = false): void => {
    const rp = roadPoint(name, hx, hz);
    if (!rp) return;
    let { x, z, dx, dz } = rp;
    if (across) {
      const l = Math.hypot(across[0], across[1]) || 1;
      x = hx;
      z = hz;
      dx = across[1] / l;
      dz = -across[0] / l;
      if (!part) {
        // one crossing per carriageway the line passes over (refuge islands in between)
        let t0: number | null = null;
        for (let t = -14; t <= 14.05; t += 0.1) {
          const on = t < 14 && onCarriageway(x - dz * t, z + dx * t);
          if (on && t0 === null) t0 = t;
          if (!on && t0 !== null) {
            if (t - t0 >= 2.5) crossing(name, x - dz * ((t0 + t) / 2), z + dx * ((t0 + t) / 2), kind, across, true);
            t0 = null;
          }
        }
        return;
      }
    }
    const nx = -dz, nz = dx;
    // find the carriageway extent across the road at this point
    let tmin = 0, tmax = 0;
    while (tmax < 30 && onCarriageway(x + nx * (tmax + 0.1), z + nz * (tmax + 0.1))) tmax += 0.1;
    while (tmin > -30 && onCarriageway(x + nx * (tmin - 0.1), z + nz * (tmin - 0.1))) tmin -= 0.1;
    const span = tmax - tmin;
    if (span < 3) return;
    const at = (t: number, a: number) => [x + nx * t + dx * a, z + nz * t + dz * a];
    const W = kind === 'signal' ? 4.0 : 3.2;
    // with the LTA survey the paint comes from it (buildLtaPaint); these keep their poles and tiles
    if (!lta) {
    if (kind === 'signal') {
      // two lines of white road studs bounding the crossing + stop lines
      for (const a of [-W / 2, W / 2]) {
        for (let t = tmin + 0.35; t < tmax - 0.2; t += 0.5) {
          const [sx, sz] = at(t, a);
          white.quad(sx, sz, dx, dz, 0.2, 0.2, PY + 0.004);
        }
      }
      for (const a of [-W / 2 - 2.2, W / 2 + 2.2]) {
        const [s0x, s0z] = at(tmin + 0.3, a);
        const [s1x, s1z] = at(tmax - 0.3, a);
        white.seg(s0x, s0z, s1x, s1z, 0.3, PY);
      }
      // zig-zag approach lines along both kerbs beyond the stop lines
      if (!across) for (const tl of [tmin + 0.35, tmax - 0.35]) for (const dir of [-1, 1]) zig(tl, dir * (W / 2 + 2.6), dir, at, 8);
    } else {
      // zebra: white bars running with the traffic, 0.6 m bars / 0.6 m gaps
      for (let t = tmin + 0.3; t < tmax - 0.5; t += 1.2) {
        const [sx, sz] = at(t + 0.3, 0);
        white.quad(sx, sz, dx, dz, W, 0.6, PY);
      }
      // zigzag approach lines along both kerbs and the centre, 9 m on each side
      for (const tl of [tmin + 0.35, tmax - 0.35, (tmin + tmax) / 2]) {
        for (const dir of [-1, 1]) {
          let prev = at(tl, dir * (W / 2 + 1.2));
          for (let k = 1; k <= 9; k++) {
            const zz = k % 2 ? 0.28 : -0.28;
            const nxt = at(tl + zz, dir * (W / 2 + 1.2 + k));
            white.seg(prev[0], prev[1], nxt[0], nxt[1], 0.1, PY);
            prev = nxt;
          }
        }
      }
    }
    // LOOK RIGHT painted in the crossing at each kerb, reading for the pedestrian about to step out
    for (const side of [-1, 1]) {
      const tEdge = side > 0 ? tmax : tmin;
      const [lx, lz] = at(tEdge - side * 0.75, 0);
      lookB.quad(lx, lz, side > 0 ? -dx : dx, side > 0 ? -dz : dz, Math.min(2.8, W - 0.4), 0.7, PY + 0.003);
    }
    if (kind === 'zebra' && span > 5) {
      const mid = (tmin + tmax) / 2;
      for (const sgn of [-1, 1]) {
        const [sx, sz] = at(sgn < 0 ? (tmin + mid) / 2 : (mid + tmax) / 2, sgn * (W / 2 + 6.5));
        // text top towards the crossing for traffic approaching from this side
        slowB.quad(sx, sz, sgn < 0 ? -nx : nx, sgn < 0 ? -nz : nz, Math.min(1.9, span / 2 - 0.6), 3.2, PY + 0.003);
      }
    }
    }
    // tactile warning tiles on the footpath at each end, plus poles
    for (const side of [-1, 1]) {
      const tEdge = side > 0 ? tmax : tmin;
      const [px, pz] = at(tEdge + side * (0.3 + 0.35), 0);
      if (onCarriageway(px, pz)) continue;
      tactB.quad(px, pz, dx, dz, W, 0.6, PAVE_Y + 0.006, W / 0.6, 1);
      const [qx, qz] = at(tEdge + side * 0.75, W / 2 + 0.55);
      if (ltaFurn?.signalNear(qx, qz) || isInsideBuilding(qx, qz)) continue;
      const g = new THREE.Group();
      g.position.set(qx, PAVE_Y, qz);
      // face across the road
      g.rotation.y = Math.atan2(-nx * side, -nz * side);
      if (kind === 'signal') {
        const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.075, 3.4, 10), galv);
        pole.position.y = 1.7;
        pole.castShadow = true;
        g.add(pole);
        // pedestrian signal box facing across the crossing (red man lit)
        const box = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.62, 0.22), black);
        box.position.set(0, 2.55, 0.17);
        g.add(box);
        const red = new THREE.Mesh(new THREE.PlaneGeometry(0.22, 0.22), redLamp);
        red.position.set(0, 2.7, 0.285);
        g.add(red);
        const grn = new THREE.Mesh(new THREE.PlaneGeometry(0.22, 0.22), dimLamp);
        grn.position.set(0, 2.42, 0.285);
        g.add(grn);
        // vehicle signal head facing oncoming traffic
        const vh = new THREE.Group();
        vh.position.set(0, 3.05, 0);
        vh.rotation.y = Math.PI / 2 * side;
        const vbox = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.95, 0.25), black);
        vh.add(vbox);
        const lamps = [redLamp, dimLamp, dimLamp];
        lamps.forEach((lm, li) => {
          const l = new THREE.Mesh(new THREE.CircleGeometry(0.095, 14), lm);
          l.position.set(0, 0.3 - li * 0.3, 0.13);
          vh.add(l);
        });
        g.add(vh);
        // push-button box
        const pb = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.26, 0.12), pushBoxMat);
        pb.position.set(0, 1.15, 0.1);
        g.add(pb);
        void greenLamp;
      } else {
        const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 2.7, 10), belishaMat);
        pole.position.y = 1.35;
        pole.castShadow = true;
        g.add(pole);
        const globe = new THREE.Mesh(new THREE.SphereGeometry(0.2, 16, 12), amberGlobe);
        globe.position.y = 2.9;
        g.add(globe);
      }
      scene.add(g);
    }
  };

  // Signalised crossings on South Bridge Rd (Maxwell / Buddha Tooth, Smith St, Temple St, Pagoda St)
  crossing('South Bridge Road', -13, 18, 'signal');
  crossing('South Bridge Road', -63, 97, 'signal');
  crossing('South Bridge Road', -83, 132, 'signal');
  crossing('South Bridge Road', -111, 182, 'signal');
  crossing('Maxwell Road', 22, -87, 'signal');
  // Jinrikisha junction (South Bridge / Neil / Tanjong Pagar / Maxwell), per Street View panos
  // 1ufUHZ3e6lVc_8CxVz0pIw and HGqeusiaZEENrr7D_PYqog (2024): the stud crossing over South Bridge
  // Rd before the fork, and the diagonal one from the Jinrikisha Station tip over Tanjong Pagar Rd
  crossing('South Bridge Road', 53, -46.5, 'signal');
  crossing('Tanjong Pagar Road', 51.1, -75.7, 'signal', [-16, -10.5]);
  // Zebra crossings on the quieter streets
  crossing('Erskine Road', -44, 31, 'zebra');
  crossing('Temple Street', -40, 151, 'zebra');
  crossing('Spring Street', 44, -21, 'zebra');
  crossing('Mosque Street', -125, 259, 'zebra');
  if (ltaPaint) {
    // LTA crossings: LOOK RIGHT (or LEFT, where one-way traffic comes the other way) at each kerb, and
    // tactile tiles on the footpath, except where a crossing above already laid them
    const oneWayDir = (x: number, z: number) => {
      let best: [number, number] | null = null, bd = 6;
      for (const r of carRoads) {
        if (r.k === 'service') continue;
        for (let i = 0; i < r.p.length - 1; i++) {
          const [ax, az] = r.p[i], [bx, bz] = r.p[i + 1];
          const dx = bx - ax, dz = bz - az;
          const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1)));
          const d = Math.hypot(ax + dx * t - x, az + dz * t - z);
          if (d < bd) { bd = d; const l = Math.hypot(dx, dz) || 1; best = r.ow === 1 ? [dx / l, dz / l] : null; }
        }
      }
      return best;
    };
    for (const c of ltaPaint.crossings) {
      const [ax, az] = c.a, [bx, bz] = c.b;
      const L = Math.hypot(bx - ax, bz - az);
      const ux = (bx - ax) / L, uz = (bz - az) / L;
      const flow = oneWayDir((ax + bx) / 2, (az + bz) / 2);
      const hand = CROSSING_PTS.some(([hx, hz]) => Math.hypot(hx - (ax + bx) / 2, hz - (az + bz) / 2) < 8);
      for (const end of [0, 1]) {
        // the pedestrian stands at this end facing across: f; traffic in the near lane comes from the
        // right unless a one-way flow runs the other way
        const fx = end ? -ux : ux, fz = end ? -uz : uz;
        const ex = end ? bx : ax, ez = end ? bz : az;
        const rx = -fz, rz = fx; // pedestrian's right (x points west)
        const fromRight = flow ? flow[0] * rx + flow[1] * rz < 0 : true;
        if (c.kind !== 'unmarked' && L > 4) {
          const px = ex + fx * 0.8, pz = ez + fz * 0.8;
          // text reads for the pedestrian: its 'travel' is the walking direction f
          const bearing = (Math.atan2(-fx, fz) * 180) / Math.PI;
          ltaPaint.word(fromRight ? 'LOOK RIGHT' : 'LOOK LEFT', px, pz, bearing, 0.55, Math.min(2.6, c.w - 0.6));
        }
        if (hand) continue;
        const tx = ex - fx * 0.65, tz = ez - fz * 0.65;
        if (onCarriageway(tx, tz) || isInsideBuilding(tx, tz)) continue;
        tactB.quad(tx, tz, -uz, ux, c.kind === 'unmarked' ? 2.4 : c.w, 0.6, PAVE_Y + 0.006, (c.kind === 'unmarked' ? 2.4 : c.w) / 0.6, 1);
      }
    }
  }

  // thermoplastic paint, 3 mm proud of the asphalt: ragged chipped edges, tyre-worn holes that show
  // the asphalt below (discarded, so the real road surface shows through), a lit bevel on the edges
  const paintMat = (color: string, map?: THREE.Texture) => {
    const m = new THREE.MeshStandardMaterial({
      color,
      map,
      transparent: !!map,
      roughness: 0.55,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    });
    m.onBeforeCompile = (sh) => {
      sh.vertexShader = sh.vertexShader
        .replace('#include <common>', '#include <common>\nvarying vec2 vPW;\nvarying vec2 vPUv;')
        .replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvPW = (modelMatrix * vec4(transformed, 1.0)).xz;\nvPUv = uv;');
      sh.fragmentShader = sh.fragmentShader
        .replace(
          '#include <common>',
          `#include <common>
varying vec2 vPW;
varying vec2 vPUv;
${ZB_NOISE}
float zbPH;`
        )
        .replace(
          '#include <map_fragment>',
          `#include <map_fragment>
  {
    float dist = length(vViewPosition);
    float near = 1.0 - smoothstep(6.0, 16.0, dist);
    float w = zbN(vPW * 1.7) * 0.6 + zbN(vPW * 9.0) * 0.3 + zbN(vPW * 41.0) * 0.25;
    float worn = smoothstep(0.66, 0.92, w);
    // pitted wear: tyres strip the paint in specks and flakes down to the asphalt
    float speck = zbN(vPW * 70.0) * 0.6 + zbN(vPW * 23.0) * 0.4;
    if (speck < worn * 0.4 * near) discard;
    float edge = 1.0;
    ${map ? '' : `{
      // ragged long edges: chips bitten out of the line
      float across = min(vPUv.y, 1.0 - vPUv.y);
      float chip = zbN(vPW * 31.0 + 5.0) * 0.7 + zbN(vPW * 97.0) * 0.3;
      float lim = 0.015 + 0.08 * smoothstep(0.68, 0.95, chip);
      if (across < lim * near) discard;
      edge = smoothstep(0.0, 0.12, across);
    }`}
    diffuseColor.rgb = mix(diffuseColor.rgb * vec3(0.78, 0.77, 0.74), diffuseColor.rgb, smoothstep(0.2, 0.6, speck + 0.25 - worn * 0.4));
    diffuseColor.rgb *= 0.9 + 0.1 * zbN(vPW * 23.0);
    zbPH = edge;
  }`
        )
        .replace(
          '#include <normal_fragment_maps>',
          `#include <normal_fragment_maps>
  normal = zbBump(-vViewPosition, normal, vec2(dFdx(zbPH), dFdy(zbPH)) * 0.6, faceDirection);`
        );
    };
    m.customProgramCacheKey = () => 'zbRoadPaint2' + (map ? 'T' : '');
    return m;
  };
  const wordTex = (word: string, w: number, h: number) => {
    const { c, ctx: g } = canvas(w, h);
    g.clearRect(0, 0, w, h);
    g.fillStyle = '#ffffff';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.font = `bold ${Math.floor(h * 0.86)}px "Arial Narrow","Helvetica Neue",Arial,sans-serif`;
    g.fillText(word, w / 2, h / 2, w * 0.96);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 8;
    return t;
  };
  for (const [bk, word, w, h] of [
    [lookB, 'LOOK RIGHT', 512, 128],
    [slowB, 'SLOW', 256, 256],
  ] as [FlatBucket, string, number, number][]) {
    const gg = bk.build();
    if (!gg) continue;
    const m = new THREE.Mesh(gg, paintMat('#e8e9e6', wordTex(word, w, h)));
    m.receiveShadow = true;
    m.name = 'roadText';
    scene.add(m);
  }
  const wg = white.build();
  if (wg) {
    const m = new THREE.Mesh(wg, paintMat('#e4e5e2'));
    m.receiveShadow = true;
    scene.add(m);
  }
  const yg = yellow.build();
  if (yg) {
    const m = new THREE.Mesh(yg, paintMat('#d9a520'));
    m.receiveShadow = true;
    scene.add(m);
  }
  if (ltaPaint) {
    // full-day bus lane red, and the LTA words (one atlas)
    const rg = red.build();
    if (rg) {
      const m = new THREE.Mesh(rg, paintMat('#a8322a'));
      m.receiveShadow = true;
      m.name = 'roadPaintRed';
      scene.add(m);
    }
    const tex = new THREE.CanvasTexture(ltaPaint.drawAtlas());
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 8;
    const wg2 = wordB.build();
    if (wg2) {
      const m = new THREE.Mesh(wg2, paintMat('#e8e9e6', tex));
      m.receiveShadow = true;
      m.name = 'roadTextLta';
      scene.add(m);
    }
    const st = ltaPaint.stats;
    console.info(
      `[roadpaint] LTA paint ${ltaMs.toFixed(0)} ms: lines on our streets ${st.lineM.toFixed(0)} m (snapped ${st.lineSnappedM.toFixed(0)} m, clipped ${st.lineClippedM.toFixed(0)} m; beyond the modelled streets ${st.lineOutsideM.toFixed(0)} m), ` +
        `arrows ${st.arrows} (${st.arrowsSnapped} snapped, ${st.arrowsDropped} dropped, ${st.arrowsOutside} beyond), words ${st.words} (${st.wordsSnapped} snapped, ${st.wordsDropped} dropped, ${st.wordsOutside} beyond), ` +
        `crossings ${JSON.stringify(st.crossings)}, humps ${st.humps}, strips ${st.strips}, pickup ${st.pickups}, lots ${JSON.stringify(st.lots)}, procedural fallback ${procM.toFixed(0)} m`
    );
    (window as unknown as { __roadpaint?: unknown }).__roadpaint = { ...st, procM };
  }
  const tg = tactB.build();
  if (tg) {
    const tex = repTex(tactileCanvas());
    const m = new THREE.Mesh(
      tg,
      new THREE.MeshStandardMaterial({ map: tex, bumpMap: tex, bumpScale: 2, roughness: 0.7, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 })
    );
    m.receiveShadow = true;
    scene.add(m);
  }

  // ---- 7. Manhole covers & utility patches on the major carriageways ----
  {
    const mh: THREE.BufferGeometry[] = [];
    let n = 0;
    for (const r of carRoads) {
      if (r.k !== 'primary' && r.k !== 'secondary') continue;
      const pts = densify(r.p, 13);
      for (let i = 1; i < pts.length - 1; i++) {
        const h = hash(pts[i][0] * 3.1 + pts[i][1] * 7.7);
        const [nx, nz] = vertexNormals(pts)[i];
        if (h < 0.35) {
          const o = (h - 0.17) * 18;
          const x = pts[i][0] + nx * o, z = pts[i][1] + nz * o;
          if (!onCarriageway(x, z) || coveredByOther(r, x, z, -0.2)) continue;
          const c = new THREE.CircleGeometry(0.36, 24);
          c.rotateX(-Math.PI / 2);
          c.translate(x, ROAD_Y + 0.006, z);
          mh.push(c);
          n++;
        }
      }
    }
    if (mh.length) {
      const m = new THREE.Mesh(
        mergeGeometries(mh, false),
        new THREE.MeshStandardMaterial({ map: repTex(manholeCanvas()), metalness: 0.45, roughness: 0.6, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 })
      );
      m.receiveShadow = true;
      scene.add(m);
    }
    void n;
  }

  // ---- 8. Tree pits: square cast-iron grates with granite surround ----
  const treeGrateMat = new THREE.MeshStandardMaterial({ map: repTex(treeGrateCanvas()), metalness: 0.35, roughness: 0.7, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  const treeGrate = (x: number, z: number, size = 1.5) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(size, size), treeGrateMat);
    m.rotation.x = -Math.PI / 2;
    m.position.set(x, PAVE_Y + 0.005, z);
    m.receiveShadow = true;
    scene.add(m);
  };

  // ---- 9. Chinatown Food Street canopy over Smith Street (South Bridge Rd -> Trengganu St) ----
  // Glass roof on white steel frames, held up by one row of tall white columns down the middle of the
  // street, each branching into four raking struts under a beige inverted-pyramid soffit panel
  // (Commons photos of 2026-02-17). The food street's timber deck, hazard strips, picnic tables and
  // fans have gone since it closed in October 2021: the street is open paving under the canopy.
  {
    const smith = pedRoads.find((r) => r.n === 'Smith Street' && r.p.some(([x, z]) => Math.hypot(x + 47, z - 98) < 4));
    if (smith) {
      let pts = densify(smith.p, 1.0);
      // The mall's centre line runs on to the South Bridge Rd centre line; the deck and canopy stop
      // at the kerb (with the kerb fit the carriageway reaches its real width, and the deck end lay
      // across the road)
      {
        const wet = (i: number) => {
          const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)];
          const L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
          const nx = -(b[1] - a[1]) / L, nz = (b[0] - a[0]) / L;
          return [-4.7, -2.4, 0, 2.4, 4.7].some((d) => onCarriageway(pts[i][0] + nx * d, pts[i][1] + nz * d));
        };
        let i0 = 0, i1 = pts.length - 1;
        while (i0 < i1 - 2 && wet(i0)) i0++;
        while (i1 > i0 + 2 && wet(i1)) i1--;
        pts = pts.slice(i0, i1 + 1).filter((_, i, a) => i % 3 === 0 || i === a.length - 1);
      }
      const frame: THREE.BufferGeometry[] = [];
      const glass: THREE.BufferGeometry[] = [];
      const hw = 4.7;
      const yE = 10.6;
      const yR = 11.6;
      const bar = (ax: number, ay: number, az: number, bx: number, by: number, bz: number, t: number) => {
        const L = Math.hypot(bx - ax, by - ay, bz - az);
        const g = new THREE.BoxGeometry(t, t, L);
        const m = new THREE.Matrix4().lookAt(new THREE.Vector3(ax, ay, az), new THREE.Vector3(bx, by, bz), new THREE.Vector3(0, 1, 0));
        m.setPosition((ax + bx) / 2, (ay + by) / 2, (az + bz) / 2);
        g.applyMatrix4(m);
        frame.push(g);
      };
      let acc = 0;
      let col = 0;
      const soffits: THREE.BufferGeometry[] = [];
      const colsAt: { x: number; z: number }[] = [];
      for (let i = 0; i < pts.length - 1; i++) {
        const [x0, z0] = pts[i];
        const [x1, z1] = pts[i + 1];
        const L = Math.hypot(x1 - x0, z1 - z0);
        const nx = -(z1 - z0) / L, nz = (x1 - x0) / L;
        // two glass slopes per segment
        for (const sd of [-1, 1]) {
          const g = new THREE.BufferGeometry();
          const v = [
            x0, yR, z0, x1, yR, z1, x1 + nx * hw * sd, yE, z1 + nz * hw * sd,
            x0, yR, z0, x1 + nx * hw * sd, yE, z1 + nz * hw * sd, x0 + nx * hw * sd, yE, z0 + nz * hw * sd,
          ];
          g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3));
          g.computeVertexNormals();
          glass.push(g);
          // edge beam
          bar(x0 + nx * hw * sd, yE, z0 + nz * hw * sd, x1 + nx * hw * sd, yE, z1 + nz * hw * sd, 0.22);
        }
        bar(x0, yR, z0, x1, yR, z1, 0.26);
        // rafter at each panel joint
        bar(x0 - nx * hw, yE, z0 - nz * hw, x0, yR, z0, 0.12);
        bar(x0, yR, z0, x0 + nx * hw, yE, z0 + nz * hw, 0.12);
        acc += L;
        // columns every 15 m, the first half a bay in: one at the very first point stood alone at the
        // canopy's open end by the South Bridge Rd kerb (the stray column)
        if (acc >= 15 || (col === 0 && acc >= 7.5)) {
          acc = 0;
          col++;
          const cx = x0, cz = z0;
          colsAt.push({ x: cx, z: cz });
          const cg = new THREE.BoxGeometry(1.0, 8.6, 1.0);
          cg.translate(cx, PAVE_Y + 4.3, cz);
          frame.push(cg);
          queueStaticCollider(cx, cz, 0.62, 'streetscape');
          // tree-like raking struts to the roof
          const top: [number, number, number] = [cx, PAVE_Y + 8.6, cz];
          const tx = (z1 - z0) / L, tz = -(x1 - x0) / L; // along-street unit (rotated normal)
          for (const [a, b] of [[2.6, 0], [-2.6, 0], [0, 1], [0, -1]] as [number, number][]) {
            const ex = x0 + tz * -a + nx * (b > 0 ? hw * 0.9 : b < 0 ? -hw * 0.9 : 0);
            const ez = z0 + tx * a + nz * (b > 0 ? hw * 0.9 : b < 0 ? -hw * 0.9 : 0);
            const ey = b === 0 ? yR - 0.1 : yE + 0.1;
            bar(top[0], top[1], top[2], ex, ey, ez, 0.16);
          }
          // inverted-pyramid soffit panel over the column head
          {
            const ax = -tz, az = tx; // along the street
            const c = (a: number, b: number): number[] => [x0 + ax * a + nx * b, (b === 0 ? yR : yE) - 0.15 - (b === 0 ? 0 : 0), z0 + az * a + nz * b];
            const corners = [c(-2.6, -hw * 0.85), c(2.6, -hw * 0.85), c(2.6, hw * 0.85), c(-2.6, hw * 0.85)];
            for (const k of corners) k[1] = yE - 0.05;
            const apex = [top[0], top[1] + 0.2, top[2]];
            const v: number[] = [];
            const uvs: number[] = [];
            const cuv = [[0, 0], [1, 0], [1, 1], [0, 1]];
            for (let q = 0; q < 4; q++) {
              v.push(...apex, ...corners[q], ...corners[(q + 1) % 4]);
              uvs.push(0.5, 0.5, ...cuv[q], ...cuv[(q + 1) % 4]);
            }
            const pg = new THREE.BufferGeometry();
            pg.setAttribute('position', new THREE.Float32BufferAttribute(v, 3));
            pg.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
            pg.computeVertexNormals();
            soffits.push(pg);
          }
        }
      }
      const fm = new THREE.Mesh(mergeGeometries(frame, false), new THREE.MeshStandardMaterial({ color: '#f1f2f0', roughness: 0.5, metalness: 0.2 }));
      fm.castShadow = true;
      scene.add(fm);
      const gm = new THREE.Mesh(
        mergeGeometries(glass, false),
        new THREE.MeshStandardMaterial({ color: '#dceef2', roughness: 0.1, metalness: 0.1, transparent: true, opacity: 0.36, side: THREE.DoubleSide, depthWrite: false })
      );
      scene.add(gm);
      if (soffits.length) {
        const sm = new THREE.Mesh(mergeGeometries(soffits, false), new THREE.MeshStandardMaterial({ map: soffitTexture(), roughness: 0.55, metalness: 0.35, side: THREE.DoubleSide }));
        sm.castShadow = true;
        scene.add(sm);
      }
      void col;
      // the Food Street as it traded in 2014-2021 (dated state, opt-in: foodStreetHero.ts)
      if (heroFoodStreetEnabled()) buildFoodStreetHero(scene, pts, PAVE_Y, hw, yE, colsAt);
    }
  }

  buildStreetFurniture(scene, roads, onCarriageway, isInsideBuilding, PAVE_Y, 420, busStops, !ltaFurn);

  return { onCarriageway, roadPoint, treeGrate, buildParked: () => buildParkedCars(scene, parkedBays, ROAD_Y) };
}

/** Black/white painted kerb texture for traffic islands (exported for medians). */
export function islandKerbTexture() {
  return repTex(islandKerbCanvas());
}

let graniteTexCache: THREE.Texture | null = null;
/** Flamed-granite slab texture (2.4 m per repeat) for plinths, steps and kerbed islands. */
export function graniteSlabTexture() {
  if (!graniteTexCache) graniteTexCache = repTex(graniteSlabCanvas());
  return graniteTexCache;
}

/** BoxGeometry whose UVs are in real metres (one texture repeat = `repeat` m) on every face. */
export function worldUvBox(w: number, h: number, d: number, repeat = 2.4) {
  const g = new THREE.BoxGeometry(w, h, d);
  const uv = g.attributes.uv as THREE.BufferAttribute;
  // face order: +x, -x, +y, -y, +z, -z ; 4 verts each
  const dims: [number, number][] = [[d, h], [d, h], [w, d], [w, d], [w, h], [w, h]];
  for (let f = 0; f < 6; f++)
    for (let k = 0; k < 4; k++) {
      const i = f * 4 + k;
      uv.setXY(i, (uv.getX(i) * dims[f][0]) / repeat, (uv.getY(i) * dims[f][1]) / repeat);
    }
  return g;
}

/** Smith St canopy soffit (2026-02-17 photos): taupe powder-coated metal panels in concentric square
 *  courses round the column head, with joints, fixings and rain staining towards the edges. */
function soffitTexture(): THREE.Texture {
  const W = 512;
  const c = document.createElement('canvas');
  c.width = c.height = W;
  const g = c.getContext('2d')!;
  g.fillStyle = '#8f7f6d';
  g.fillRect(0, 0, W, W);
  let seed = 7;
  const r = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  for (let k = 0; k < 7; k++) {
    const m = (k * W) / 14;
    const sh = 0.94 + r() * 0.12;
    g.fillStyle = `rgb(${Math.round(143 * sh)},${Math.round(127 * sh)},${Math.round(109 * sh)})`;
    g.fillRect(m, m, W - 2 * m, W - 2 * m);
    g.strokeStyle = 'rgba(40,32,26,0.55)';
    g.lineWidth = 2;
    g.strokeRect(m, m, W - 2 * m, W - 2 * m);
    g.fillStyle = 'rgba(60,50,40,0.5)';
    for (let t = m + 18; t < W - m; t += 36) {
      g.fillRect(t, m + 4, 2, 2);
      g.fillRect(t, W - m - 6, 2, 2);
      g.fillRect(m + 4, t, 2, 2);
      g.fillRect(W - m - 6, t, 2, 2);
    }
  }
  // diagonal hip seams to the corners
  g.strokeStyle = 'rgba(40,32,26,0.6)';
  g.lineWidth = 3;
  g.beginPath();
  g.moveTo(0, 0); g.lineTo(W, W); g.moveTo(W, 0); g.lineTo(0, W);
  g.stroke();
  // rain staining and dust near the outer edge
  const gr = g.createRadialGradient(W / 2, W / 2, W * 0.2, W / 2, W / 2, W * 0.72);
  gr.addColorStop(0, 'rgba(0,0,0,0)');
  gr.addColorStop(1, 'rgba(45,38,30,0.35)');
  g.fillStyle = gr;
  g.fillRect(0, 0, W, W);
  for (let i = 0; i < 160; i++) {
    g.fillStyle = `rgba(${r() < 0.5 ? '40,34,28' : '200,190,175'},${0.04 + r() * 0.06})`;
    const x = r() * W, y = r() * W;
    g.fillRect(x, y, 2 + r() * 20, 1 + r() * 3);
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

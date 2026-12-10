// Hero taxi cabin: light that knows the roof is there, and the wear of a working car.
//
// Image-based light has no occlusion, so a cabin lit by it looks like a showroom cut-away: the footwells are as
// bright as the dash top. Here every cabin vertex gets the share of the sky it can really see through the
// windows, baked at build time into the vertex colour (the attribute the rest of the car already uses for
// occlusion, so it survives the merging and thinning of lod.ts and tints the folded material of the lower
// levels). The cabin's materials read it as an occlusion term: it dims ambient and reflected light, direct
// light a little less, and leaves the colour of the material and anything that glows alone. No texture is used.
//
// How the bake works: the cabin is voxelised (the cabin's own parts and the opaque parts of the body shell;
// glass is open). For each of 98 directions the voxels that see out of the car along it are found in one sweep
// of the grid; the directions are folded per voxel into a constant and a linear term, so a vertex reads its
// occlusion from the eight voxels round it and its own normal.
//
// Wear is added in the same shader hook from the vehicle-space position (dust, smears, scuffs, polished cloth).
import * as THREE from 'three';
import { heroMaterial, heroWear, isTransparent } from './materials';
import type { HeroPart, MatKey } from './types';

/** Workshop switch: `?cabinAo=0` in the address leaves the bake out (for before/after pictures). */
const AO_ON = !(typeof location !== 'undefined' && /[?&]cabinAo=0(&|$)/.test(location.search));

/** How the baked sky share is stored and used: `gain` lifts it (an eye or a camera inside a car opens up) and
 *  `gamma` softens the fall into shade, `floor` is the light that has bounced about the cabin and reaches even the footwells (both go into the
 *  stored value), `direct` is how much of it also shades the sun and lamps (the roof's shadow, where the
 *  engine's shadow map does not reach inside). */
export const CABIN_LIGHT = { gain: 2.1, gamma: 0.8, floor: 0.055, direct: 0.75 };

export type Wear = '' | 'dust' | 'prints' | 'scuff' | 'polish' | 'tread';

const GLSL_NOISE = /* glsl */ `
float zbCabHash(vec3 p){ p = fract(p * 0.1031); p += dot(p, p.yzx + 33.33); return fract((p.x + p.y) * p.z); }
float zbCabNoise(vec3 p){ vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(zbCabHash(i), zbCabHash(i + vec3(1,0,0)), f.x), mix(zbCabHash(i + vec3(0,1,0)), zbCabHash(i + vec3(1,1,0)), f.x), f.y),
             mix(mix(zbCabHash(i + vec3(0,0,1)), zbCabHash(i + vec3(1,0,1)), f.x), mix(zbCabHash(i + vec3(0,1,1)), zbCabHash(i + vec3(1,1,1)), f.x), f.y), f.z); }
`;
// each kind of wear: what it does to the colour (after the base colour is known) and to the roughness
const WEAR_COLOUR: Record<Wear, string> = {
  '': '',
  // dust settles on what faces up, thickest under the screen where no cloth reaches
  dust: /* glsl */ `{
    float up = smoothstep(0.55, 0.95, vZbNrm.y);
    float deep = smoothstep(0.62, 1.15, vZbPos.z) * smoothstep(0.86, 0.93, vZbPos.y);
    float n = 0.55 + 0.45 * zbCabNoise(vZbPos * 34.0) * (0.6 + 0.4 * zbCabNoise(vZbPos * 210.0));
    zbWear = up * (0.1 + 0.55 * deep) * n * zbWearAmt;
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.34, 0.32, 0.29), zbWear * 0.3);
    // single specks and fibres, seen only close to
    vec3 sp = vZbPos * 1300.0;
    float speck = step(0.972, zbCabHash(floor(sp))) * clamp(1.0 - length(fwidth(sp)) * 0.8, 0.0, 1.0) * up * (0.25 + 0.75 * deep) * zbWearAmt;
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.5, 0.48, 0.44), speck * 0.7);
  }`,
  // finger marks on gloss: only the roughness changes, so they show against a reflection and vanish elsewhere
  prints: /* glsl */ `{
    vec3 q = vZbPos * 48.0;
    // blots where fingers land, each a smear of fine ridges; and the long arcs a cloth leaves
    float blot = smoothstep(0.5, 0.78, zbCabNoise(q) * 0.6 + zbCabNoise(q * 2.3 + 4.0) * 0.4);
    float ridge = 0.55 + 0.45 * zbCabNoise(vec3(vZbPos.x * 900.0 + vZbPos.y * 500.0, vZbPos.y * 240.0 - vZbPos.x * 130.0, vZbPos.z * 420.0));
    float wipe = smoothstep(0.5, 0.9, zbCabNoise(vec3(vZbPos.x * 11.0 + vZbPos.y * 7.0, vZbPos.y * 55.0 - vZbPos.x * 38.0, vZbPos.z * 26.0)));
    zbWear = clamp(blot * ridge * 0.8 + wipe * 0.3 + 0.06 * zbCabNoise(vZbPos * 700.0), 0.0, 1.0) * zbWearAmt;
  }`,
  // shoe scuffs low on the doors and across the sills: pale streaks along the car
  scuff: /* glsl */ `{
    float low = smoothstep(0.46, 0.27, vZbPos.y);
    float streak = pow(zbCabNoise(vec3(vZbPos.z * 9.0, vZbPos.y * 160.0, vZbPos.x * 60.0)), 3.0) * (0.4 + 0.6 * zbCabNoise(vZbPos * vec3(5.0, 5.0, 3.0)));
    float nick = step(0.985, zbCabHash(floor(vZbPos * vec3(180.0, 420.0, 90.0))));
    zbWear = clamp(low * (streak * 1.6 + nick * 0.7), 0.0, 1.0) * zbWearAmt;
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.3, 0.29, 0.28), zbWear * 0.5);
  }`,
  // cloth worn smooth where the driver slides in and out: the outer bolsters of the driver's seat
  polish: /* glsl */ `{
    float outer = smoothstep(-0.5, -0.565, vZbPos.x);
    float cush = smoothstep(0.38, 0.47, vZbPos.y) * smoothstep(0.66, 0.56, vZbPos.y) * smoothstep(-0.22, -0.08, vZbPos.z) * smoothstep(0.26, 0.1, vZbPos.z);
    float back = smoothstep(0.52, 0.62, vZbPos.y) * smoothstep(0.98, 0.8, vZbPos.y) * smoothstep(-0.56, -0.44, vZbPos.z) * smoothstep(-0.16, -0.26, vZbPos.z);
    zbWear = outer * clamp(cush + back * 0.7, 0.0, 1.0) * (0.55 + 0.45 * zbCabNoise(vZbPos * 46.0)) * zbWearAmt;
    diffuseColor.rgb *= 1.0 - 0.22 * zbWear;
  }`,
  // rubber and carpet trodden under the driver's heels
  tread: /* glsl */ `{
    vec2 d = (vZbPos.xz - vec2(-0.43, 0.47)) / vec2(0.15, 0.11);
    zbWear = smoothstep(1.0, 0.25, length(d)) * (0.6 + 0.4 * zbCabNoise(vZbPos * 70.0)) * smoothstep(0.32, 0.25, vZbPos.y) * zbWearAmt;
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.22, 0.2, 0.18), zbWear * 0.35);
  }`,
};
const WEAR_ROUGH: Record<Wear, string> = {
  '': '',
  dust: 'roughnessFactor = mix(roughnessFactor, 0.95, zbWear * 0.7);',
  prints: 'roughnessFactor = clamp(roughnessFactor + zbWear * 0.3, 0.0, 1.0);',
  scuff: 'roughnessFactor = mix(roughnessFactor, 0.85, zbWear);',
  polish: 'roughnessFactor = mix(roughnessFactor, 0.5, zbWear);',
  tread: 'roughnessFactor = mix(roughnessFactor, 0.45, zbWear);',
};

/** Make a standard or physical material read the vertex colour as occlusion (and wear, if any). */
export function cabinHooks<T extends THREE.Material>(m: T, wear: Wear = ''): T {
  const std = m as unknown as THREE.MeshStandardMaterial;
  if (!std.isMeshStandardMaterial || m.userData.zbCabin) return m;
  m.userData.zbCabin = true;
  std.vertexColors = true;
  m.onBeforeCompile = (sh) => {
    sh.uniforms.zbWearAmt = heroWear;
    sh.uniforms.zbCabDirect = { value: CABIN_LIGHT.direct };
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vZbPos;\nvarying vec3 vZbNrm;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvZbPos = position;\nvZbNrm = normal;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>\nvarying vec3 vZbPos;\nvarying vec3 vZbNrm;\nuniform float zbWearAmt;\nuniform float zbCabDirect;\n${GLSL_NOISE}\nfloat zbAo; float zbWear;`)
      // the vertex colour is occlusion here, not a tint
      .replace('#include <color_fragment>', /* glsl */ `
        zbAo = 1.0; zbWear = 0.0;
        #ifdef USE_COLOR
          zbAo = clamp(vColor.r, 0.0, 1.0);
        #endif
        ${WEAR_COLOUR[wear]}`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>\n${WEAR_ROUGH[wear]}`)
      .replace('#include <aomap_fragment>', /* glsl */ `#include <aomap_fragment>
        {
          float sky = zbAo, amb = zbAo;
          float dir = mix(1.0, amb, zbCabDirect);
          float nv = saturate(dot(geometryNormal, geometryViewDir));
          // reflections: a mirror-like surface still shows a window it faces, a rough one loses them as it loses the sky
          float spec = saturate(pow(nv + sky, exp2(-16.0 * material.roughness - 1.0)) - 1.0 + sky);
          spec = mix(spec, sky, 0.5) * (0.25 + 0.75 * amb);
          // bright metal is all reflection: somewhere in it there is always a window
          spec = mix(spec, 1.0, 0.4 * metalnessFactor);
          reflectedLight.indirectDiffuse *= amb;
          reflectedLight.directDiffuse *= dir;
          reflectedLight.indirectSpecular *= spec;
          reflectedLight.directSpecular *= dir;
          #ifdef USE_CLEARCOAT
            clearcoatSpecularIndirect *= spec;
            clearcoatSpecularDirect *= dir;
          #endif
          #ifdef USE_SHEEN
            sheenSpecularIndirect *= amb;
            sheenSpecularDirect *= dir;
          #endif
        }`);
  };
  m.customProgramCacheKey = () => 'zbCabin:' + wear;
  return m;
}

const keyed = new Map<string, THREE.Material>();
/** A shared hero material as the cabin uses it: the same look, occluded as a cabin part. Lit and see-through
 *  materials are left as they are (their vertex colour is white or plain grey either way). */
export function cabinMaterial(key: MatKey, wear: Wear = ''): THREE.Material {
  const base = heroMaterial(key) as THREE.MeshPhysicalMaterial;
  if (isTransparent(key) || /^emit/.test(key)) return base;
  const id = key + ':' + wear;
  let m = keyed.get(id);
  if (!m) {
    m = cabinHooks(base.clone(), wear);
    m.name = 'hero_int_' + key + (wear ? '_' + wear : '');
    keyed.set(id, m);
  }
  return m;
}

// ---------------------------------------------------------------- the bake
const X0 = -0.93, X1 = 0.93, Y0 = 0.12, Y1 = 1.53, Z0 = -2.3, Z1 = 1.5;
interface Field { h: number; nx: number; ny: number; nz: number; solid: Uint8Array; c0: Float32Array; c1: Float32Array }

/** Unit directions with whole-number steps of at most 2 cells, and the share of the sphere each stands for. */
function directions() {
  const dirs: { d: [number, number, number]; u: [number, number, number]; w: number }[] = [];
  const gcd = (a: number, b: number): number => (b ? gcd(b, a % b) : Math.abs(a));
  for (let a = -2; a <= 2; a++) for (let b = -2; b <= 2; b++) for (let c = -2; c <= 2; c++) {
    if (!a && !b && !c) continue;
    if (gcd(gcd(a, b), c) !== 1) continue;
    const l = Math.hypot(a, b, c);
    dirs.push({ d: [a, b, c], u: [a / l, b / l, c / l], w: 0 });
  }
  // weights: how many of a fixed spiral of points on the sphere lie nearest each direction
  const N = 6000;
  for (let i = 0; i < N; i++) {
    const y = 1 - (2 * (i + 0.5)) / N, r = Math.sqrt(1 - y * y), t = i * 2.399963229728653, x = Math.cos(t) * r, z = Math.sin(t) * r;
    let best = 0, bd = -2;
    for (let k = 0; k < dirs.length; k++) { const u = dirs[k].u, dot = u[0] * x + u[1] * y + u[2] * z; if (dot > bd) { bd = dot; best = k; } }
    dirs[best].w += 1 / N;
  }
  return dirs;
}
let DIRS: ReturnType<typeof directions> | null = null;

function mark(f: Field, x: number, y: number, z: number) {
  const i = Math.floor((x - X0) / f.h), j = Math.floor((y - Y0) / f.h), k = Math.floor((z - Z0) / f.h);
  if (i < 0 || j < 0 || k < 0 || i >= f.nx || j >= f.ny || k >= f.nz) return;
  f.solid[(k * f.ny + j) * f.nx + i] = 1;
}
/** Voxelise a geometry's triangles. `thick`: also the cell behind each point, away from the cabin's axis (thin
 *  shells must not leak along a diagonal). */
function splat(f: Field, g: THREE.BufferGeometry, M: THREE.Matrix4 | null, thick: boolean) {
  const pos = g.getAttribute('position') as THREE.BufferAttribute, idx = g.index;
  const n = idx ? idx.count : pos.count, e = M ? M.elements : null, step = f.h * 0.7;
  const P = [0, 0, 0, 0, 0, 0, 0, 0, 0];
  const put = (x: number, y: number, z: number) => {
    mark(f, x, y, z);
    if (!thick) return;
    const dx = x, dy = (y - 0.78) * 1.2, l = Math.hypot(dx, dy) || 1;
    mark(f, x + (dx / l) * f.h, y + (dy / l) * f.h, z);
    if (z > 1.1) mark(f, x, y, z + f.h); else if (z < -1.85) mark(f, x, y, z - f.h);
  };
  for (let t = 0; t < n; t += 3) {
    for (let c = 0; c < 3; c++) {
      const v = idx ? idx.getX(t + c) : t + c;
      let x = pos.getX(v), y = pos.getY(v), z = pos.getZ(v);
      if (e) { const a = e[0] * x + e[4] * y + e[8] * z + e[12], b = e[1] * x + e[5] * y + e[9] * z + e[13], d = e[2] * x + e[6] * y + e[10] * z + e[14]; x = a; y = b; z = d; }
      P[c * 3] = x; P[c * 3 + 1] = y; P[c * 3 + 2] = z;
    }
    const L = Math.max(Math.hypot(P[3] - P[0], P[4] - P[1], P[5] - P[2]), Math.hypot(P[6] - P[0], P[7] - P[1], P[8] - P[2]), Math.hypot(P[6] - P[3], P[7] - P[4], P[8] - P[5]));
    const m = Math.min(64, Math.max(1, Math.ceil(L / step)));
    for (let a = 0; a <= m; a++) for (let b = 0; b <= m - a; b++) {
      const u = a / m, v = b / m, w = 1 - u - v;
      put(P[0] * w + P[3] * u + P[6] * v, P[1] * w + P[4] * u + P[7] * v, P[2] * w + P[5] * u + P[8] * v);
    }
  }
}

/** With no body shell to hand (a builder previewed alone): a plain box of a cabin, open in a band all round. */
function standInShell(f: Field) {
  for (let k = 0; k < f.nz; k++) for (let j = 0; j < f.ny; j++) for (let i = 0; i < f.nx; i++) {
    const x = X0 + (i + 0.5) * f.h, y = Y0 + (j + 0.5) * f.h, z = Z0 + (k + 0.5) * f.h, a = Math.abs(x);
    const belt = 0.93 - 0.07 * z, roof = z > 0.25 ? 1.4 - (z - 0.25) * 0.45 : z < -1.2 ? 1.36 + (z + 1.2) * 0.5 : 1.4;
    const pillar = Math.abs(z + 0.16) < 0.07 || z < -1.5;
    if (y < 0.2 || (y > roof && z < 0.3 && z > -1.3) || (a > 0.82 && (y < belt || pillar)) || z > 1.3 || (z > 1.15 && y < 0.95) || z < -2.2) f.solid[(k * f.ny + j) * f.nx + i] = 1;
  }
}

/** The light field, one sweep per direction; yields every few directions (the game bakes it a step per task). */
function* sweepSteps(f: Field): Generator<string, void> {
  const { nx, ny, nz, solid } = f, N = nx * ny * nz;
  const dirs = DIRS ?? (DIRS = directions());
  const V = new Uint8Array(N);
  const at = (i: number, j: number, k: number) => (i < 0 || j < 0 || k < 0 || i >= nx || j >= ny || k >= nz ? 0 : solid[(k * ny + j) * nx + i]);
  let done = 0;
  for (const { d, u, w } of dirs) {
    const [a, b, c] = d;
    // cells between a cell and the next one along the step
    const mids: number[][] = [];
    const two = Math.max(Math.abs(a), Math.abs(b), Math.abs(c)) === 2;
    if (two) {
      // the half-way point lies in up to four cells
      const ha = a / 2, hb = b / 2, hc = c / 2;
      for (const i of new Set([Math.floor(ha), Math.ceil(ha)])) for (const j of new Set([Math.floor(hb), Math.ceil(hb)])) for (const k of new Set([Math.floor(hc), Math.ceil(hc)])) mids.push([i, j, k]);
    }
    const diag = !two && Math.abs(a) + Math.abs(b) + Math.abs(c) > 1;
    for (let kk = 0; kk < nz; kk++) {
      const k = c > 0 ? nz - 1 - kk : kk;
      for (let jj = 0; jj < ny; jj++) {
        const j = b > 0 ? ny - 1 - jj : jj;
        for (let ii = 0; ii < nx; ii++) {
          const i = a > 0 ? nx - 1 - ii : ii, o = (k * ny + j) * nx + i;
          if (solid[o]) { V[o] = 0; continue; }
          const i2 = i + a, j2 = j + b, k2 = k + c;
          if (i2 < 0 || j2 < 0 || k2 < 0 || i2 >= nx || j2 >= ny || k2 >= nz) { V[o] = 1; continue; }
          let open = 1;
          if (two) { for (const m of mids) if (at(i + m[0], j + m[1], k + m[2])) { open = 0; break; } }
          else if (diag) {
            // a diagonal step is shut when the cells it squeezes between are both walls
            let walls = 0, ways = 0;
            if (a) { ways++; walls += at(i + a, j, k); }
            if (b) { ways++; walls += at(i, j + b, k); }
            if (c) { ways++; walls += at(i, j, k + c); }
            if (walls >= ways - (ways === 3 ? 1 : 0)) open = 0;
          }
          V[o] = open ? V[(k2 * ny + j2) * nx + i2] : 0;
        }
      }
    }
    const c0 = f.c0, c1 = f.c1;
    for (let o = 0; o < N; o++) if (V[o]) { c0[o] += w; c1[o * 3] += w * u[0]; c1[o * 3 + 1] += w * u[1]; c1[o * 3 + 2] += w * u[2]; }
    if (++done % 4 === 0) yield 'light:sweep';
  }
}

function sample(f: Field, x: number, y: number, z: number, nx: number, ny: number, nz: number): number {
  const fx = (x - X0) / f.h - 0.5, fy = (y - Y0) / f.h - 0.5, fz = (z - Z0) / f.h - 0.5;
  const i0 = Math.floor(fx), j0 = Math.floor(fy), k0 = Math.floor(fz), tx = fx - i0, ty = fy - j0, tz = fz - k0;
  let sw = 0, s = 0;
  for (let dk = 0; dk < 2; dk++) for (let dj = 0; dj < 2; dj++) for (let di = 0; di < 2; di++) {
    const i = i0 + di, j = j0 + dj, k = k0 + dk;
    const w = (di ? tx : 1 - tx) * (dj ? ty : 1 - ty) * (dk ? tz : 1 - tz);
    if (w <= 0) continue;
    if (i < 0 || j < 0 || k < 0 || i >= f.nx || j >= f.ny || k >= f.nz) { sw += w; s += w; continue; }
    const o = (k * f.ny + j) * f.nx + i;
    if (f.solid[o]) continue;
    sw += w;
    s += w * (f.c0[o] + 2 * (f.c1[o * 3] * nx + f.c1[o * 3 + 1] * ny + f.c1[o * 3 + 2] * nz));
  }
  return sw > 1e-4 ? Math.min(1, Math.max(0, s / sw)) : -1;
}

/**
 * Bake the sky share of every vertex of the cabin's parts into their colour attribute.
 * `shell`: the car's other parts (opaque ones shut the light out; left out, a plain stand-in is used).
 * `steering`: the frame of the parts given in the steering wheel's own space.
 */
export function bakeCabinLight(parts: HeroPart[], shell: HeroPart[] | undefined, steering: THREE.Matrix4, lod: number) {
  const it = cabinLightSteps(parts, shell, steering, lod);
  while (!it.next().done);
}
/** bakeCabinLight in steps (the game builds the taxi a step per task, so no frame waits on the whole bake). */
export function* cabinLightSteps(parts: HeroPart[], shell: HeroPart[] | undefined, steering: THREE.Matrix4, lod: number): Generator<string, void> {
  if (!AO_ON) {
    // the cabin's materials read the colour as occlusion: with the bake off every vertex sees the whole sky
    for (const p of parts) p.geometry.setAttribute('color', new THREE.BufferAttribute(new Float32Array(p.geometry.getAttribute('position').count * 3).fill(1), 3));
    return;
  }
  const h = lod === 0 ? 0.03 : lod === 1 ? 0.045 : 0.06;
  const nx = Math.ceil((X1 - X0) / h), ny = Math.ceil((Y1 - Y0) / h), nz = Math.ceil((Z1 - Z0) / h), N = nx * ny * nz;
  const f: Field = { h, nx, ny, nz, solid: new Uint8Array(N), c0: new Float32Array(N), c1: new Float32Array(N * 3) };
  // what stops light: not glass, and not the stand-ins that only cast a shadow and draw nothing
  const opaque = (p: HeroPart) => {
    const m = typeof p.mat === 'string' ? heroMaterial(p.mat) : p.mat;
    return m.colorWrite !== false && !(p.transparent ?? (typeof p.mat === 'string' ? isTransparent(p.mat) : m.transparent));
  };
  if (shell && shell.length) {
    for (const p of shell) {
      if (!opaque(p) || p.local || /^(wheel|hub)/.test(p.node ?? '') || /^(decal|sign|wiper|mirror_|handle|plate|emblem)/.test(p.name)) continue;
      splat(f, p.geometry, null, true);
    }
  } else standInShell(f);
  yield 'light:shell';
  for (const p of parts) {
    // small loose things (labels, stitches, belts) shade nothing worth the cells they would fill
    if (!opaque(p) || p.node === 'steeringWheel') continue;
    splat(f, p.geometry, null, false);
  }
  yield 'light:cabin';
  yield* sweepSteps(f);
  yield 'light:sweep';
  const v = new THREE.Vector3(), n = new THREE.Vector3(), nm = new THREE.Matrix3().getNormalMatrix(steering);
  for (const p of parts) {
    const g = p.geometry, pos = g.getAttribute('position') as THREE.BufferAttribute, nrm = g.getAttribute('normal') as THREE.BufferAttribute;
    const col = new Float32Array(pos.count * 3);
    for (let i = 0; i < pos.count; i++) {
      v.fromBufferAttribute(pos, i); n.fromBufferAttribute(nrm, i);
      if (p.local) { v.applyMatrix4(steering); n.applyMatrix3(nm).normalize(); }
      let a = -1;
      for (let s = 1; s <= 3 && a < 0; s++) a = sample(f, v.x + n.x * h * s, v.y + n.y * h * s, v.z + n.z * h * s, n.x, n.y, n.z);
      if (a < 0) a = 0;
      // stored ready for use, so the folded material of the lower levels (colour x vertex colour) matches
      a = CABIN_LIGHT.floor + (1 - CABIN_LIGHT.floor) * Math.pow(Math.min(1, a * CABIN_LIGHT.gain), CABIN_LIGHT.gamma);
      col[i * 3] = col[i * 3 + 1] = col[i * 3 + 2] = a;
    }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  }
}

// Crash damage for every vehicle (the player's car, traffic, parked cars, buses, police):
//  - the body crumples where it was hit: the vehicle's own copy of its meshes (made on its first real
//    hit, the shared fleet geometry is never touched) is pushed in around the contact with a crinkled
//    falloff, capped against the undamaged shape so repeated hits fold it in, never through itself;
//  - the paint is scuffed and scraped to primer around each dent, lamps smash (no glow, a dark broken
//    lens), bumper covers fall off (the crash bar shows), bonnets buckle, doors spring and hang;
//  - windows crack (a spider web at the impact) or shatter out in a shower of glass;
//  - engine health falls with every hit: steam, then grey and black smoke, and only after extreme,
//    repeated punishment a fire that ends, a few seconds later, in an explosion (GTA rules, rare);
//  - for the player's car the same damage bends the steering (a pull to one side) and saps power.
// Effects come from the pools in crashFx.ts. Per-frame work is a walk over the few damaged vehicles.
import * as THREE from 'three';
import type { CrashFx } from './crashFx';

export interface DoorLike {
  pivot: THREE.Object3D;
  setOpen(k: number): void;
  readonly open: number;
}

export interface CrashHost {
  fx: CrashFx;
  /** The car's door on side -1 (its right, the driver's) or +1, cut from its body (cached); null if none. */
  doorFor(g: THREE.Object3D, side: -1 | 1): DoorLike | null;
  /** A vehicle blew up at (x, z). */
  onExplode(g: THREE.Object3D, x: number, z: number): void;
  /** Glass broke (n shards' worth) at (x, z); lamps count too. */
  onGlass(n: number, x: number, z: number): void;
}

/** One hit on one vehicle. */
export interface CrashHit {
  /** Contact point (world). */
  px: number;
  pz: number;
  /** Unit normal (world) pointing from the contact into this vehicle: the way the metal is pushed. */
  nx: number;
  nz: number;
  /** This vehicle's change of velocity (m/s): what decides how much it is hurt. */
  dv: number;
  /** The vehicle's velocity after the hit (world, m/s), for flung parts. */
  vx: number;
  vz: number;
  /** What hit it is tall (bus, lorry, wall): the crush reaches higher. */
  tall?: boolean;
  /** Health damage scale: the player's car is tougher (0.5), like a game hero car; others 1. */
  tough?: number;
}

/** What a hit broke, for the sound mix. */
export interface CrashResult {
  dv: number;
  glass: number;
  lamps: number;
  bumper: boolean;
  door: boolean;
  wrecked: boolean;
}

const MAX_DAMAGED = 18;
const DENTS = 6;

interface DentMesh {
  mesh: THREE.Mesh;
  orig: THREE.BufferGeometry;
  own: THREE.BufferGeometry;
  base: Float32Array;
  indexed: boolean;
}

interface Dmg {
  g: THREE.Object3D;
  /** Body half extents (m) and heights, from the meshes (not the collision box). */
  hl: number;
  hw: number;
  top: number;
  glassBox: THREE.Box3 | null;
  big: boolean;
  body: number;
  engine: number;
  meshes: DentMesh[];
  mats: Map<THREE.Material, THREE.Material>;
  swapped: { mesh: THREE.Mesh; mat: THREE.Material }[];
  dents: THREE.Vector4[];
  dentNext: number;
  lamp: THREE.Vector4; // FL, FR, RL, RR out (1)
  state: THREE.Vector4; // front bumper off, rear bumper off, burnt, -
  half: THREE.Vector2;
  cracks: THREE.Vector4[]; // front, rear, left, right: centre + amount
  gone: THREE.Vector4; // front, rear, left, right shattered out
  endF: number;
  endR: number;
  buckle: number;
  wheelL: number;
  wheelR: number;
  doors: { rig: DoorLike; open: number; droop: number }[];
  doorTried: number;
  lastT: number;
  lastDv: number;
  smokeAcc: number;
  fireT: number;
  fire: boolean;
  exploded: boolean;
  burnT: number;
  color: THREE.Color;
  touched: number;
}

const _inv = new THREE.Matrix4();
const _toG = new THREE.Matrix4();
const _toM = new THREE.Matrix4();
const _v = new THREE.Vector3();
const _w = new THREE.Vector3();
const _box = new THREE.Box3();
const _sphere = new THREE.Sphere();
const _a = new THREE.Vector3();
const _b = new THREE.Vector3();
const _c = new THREE.Vector3();

/** Smooth 3D value noise in 0..1 (trilinear over a hashed lattice, smoothstep weights). */
function vnoise(x: number, y: number, z: number) {
  const ix = Math.floor(x), iy = Math.floor(y), iz = Math.floor(z);
  let fx = x - ix, fy = y - iy, fz = z - iz;
  fx = fx * fx * (3 - 2 * fx);
  fy = fy * fy * (3 - 2 * fy);
  fz = fz * fz * (3 - 2 * fz);
  const a000 = hash3(ix, iy, iz), a100 = hash3(ix + 1, iy, iz), a010 = hash3(ix, iy + 1, iz), a110 = hash3(ix + 1, iy + 1, iz);
  const a001 = hash3(ix, iy, iz + 1), a101 = hash3(ix + 1, iy, iz + 1), a011 = hash3(ix, iy + 1, iz + 1), a111 = hash3(ix + 1, iy + 1, iz + 1);
  const x00 = a000 + (a100 - a000) * fx;
  const x10 = a010 + (a110 - a010) * fx;
  const x01 = a001 + (a101 - a001) * fx;
  const x11 = a011 + (a111 - a011) * fx;
  const y0 = x00 + (x10 - x00) * fy;
  const y1 = x01 + (x11 - x01) * fy;
  return y0 + (y1 - y0) * fz;
}

const hash3 = (x: number, y: number, z: number) => {
  const s = Math.sin(x * 12.9898 + y * 78.233 + z * 37.719) * 43758.5453;
  return s - Math.floor(s);
};

const BODY_FRAG_HEAD = /* glsl */ `
uniform vec4 zbDent[${DENTS}];
uniform vec4 zbLamp;
uniform vec4 zbState;
uniform vec2 zbHalf;
varying vec3 vZbObj;
float zbCarHash(vec3 p) { return fract(sin(dot(p, vec3(12.9898, 78.233, 37.719))) * 43758.5453); }
float zbCarNoise(vec3 p) {
  vec3 i = floor(p); vec3 f = fract(p); f = f * f * (3.0 - 2.0 * f);
  float a = zbCarHash(i), b = zbCarHash(i + vec3(1.0, 0.0, 0.0)), c = zbCarHash(i + vec3(0.0, 1.0, 0.0)), d = zbCarHash(i + vec3(1.0, 1.0, 0.0));
  float e = zbCarHash(i + vec3(0.0, 0.0, 1.0)), g = zbCarHash(i + vec3(1.0, 0.0, 1.0)), h = zbCarHash(i + vec3(0.0, 1.0, 1.0)), k = zbCarHash(i + vec3(1.0));
  return mix(mix(mix(a, b, f.x), mix(c, d, f.x), f.y), mix(mix(e, g, f.x), mix(h, k, f.x), f.y), f.z);
}
`;

const BODY_FRAG_MAP = /* glsl */ `
  float zbScuff = 0.0;
  float zbCore = 0.0;
  for (int i = 0; i < ${DENTS}; i++) {
    vec4 dd = zbDent[i];
    if (dd.w <= 0.0) continue;
    float rr = length(vZbObj - dd.xyz) / dd.w;
    zbScuff = max(zbScuff, smoothstep(1.0, 0.45, rr));
    zbCore = max(zbCore, smoothstep(0.8, 0.2, rr));
  }
  // paint chipped off in irregular patches near the middle of each hit, fine scratches along the body
  float zbPatch = smoothstep(0.52, 0.78, zbCarNoise(vZbObj * 7.0) * 0.65 + zbCarNoise(vZbObj * 23.0) * 0.35);
  float zbStreak = smoothstep(0.86, 0.98, sin(vZbObj.y * 110.0 + sin(vZbObj.z * 5.0 + vZbObj.x * 4.0) * 3.0) * 0.5 + 0.5) * step(0.5, zbCarNoise(vZbObj * 4.0 + 7.0));
  float zbBare = zbCore * clamp(zbPatch + zbStreak * 0.5, 0.0, 1.0);
  diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * 0.72, zbScuff * 0.45);
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.34, 0.345, 0.35), zbBare * 0.78);
  // lamps: which corner, and is this texel a lamp (it glows in the emission map)
  float zbFront = step(0.0, vZbObj.z);
  float zbLeft = step(0.0, vZbObj.x);
  float zbOut = zbFront * (zbLeft * zbLamp.x + (1.0 - zbLeft) * zbLamp.y) + (1.0 - zbFront) * (zbLeft * zbLamp.z + (1.0 - zbLeft) * zbLamp.w);
  zbOut *= step(zbHalf.x * 0.5, abs(vZbObj.z));
  float zbLampHere = 0.0;
  #ifdef USE_EMISSIVEMAP
    vec3 zbE = texture2D(emissiveMap, vEmissiveMapUv).rgb;
    zbLampHere = smoothstep(0.07, 0.24, max(zbE.r, max(zbE.g, zbE.b)));
  #endif
  float zbSmash = zbOut * zbLampHere;
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.018) + vec3(0.22) * step(0.9, zbCarHash(floor(vZbObj * 150.0))) + diffuseColor.rgb * 0.08, zbSmash);
  // bumper cover gone: the black crash bar and foam behind it
  float zbEnd = step(zbHalf.x - 0.36, vZbObj.z) * zbState.x + step(zbHalf.x - 0.36, -vZbObj.z) * zbState.y;
  float zbBump = zbEnd * step(vZbObj.y, 0.62) * step(0.14, vZbObj.y);
  // black foam absorber with the steel crash beam across it
  float zbBeam = step(0.3, vZbObj.y) * step(vZbObj.y, 0.44);
  diffuseColor.rgb = mix(diffuseColor.rgb, mix(vec3(0.035, 0.035, 0.04) * (0.7 + 0.6 * zbCarNoise(vZbObj * 18.0)), vec3(0.2, 0.2, 0.21), zbBeam), zbBump);
  // burnt out: sooty black, rust bloom on the panels
  float zbRust = smoothstep(0.4, 0.9, zbCarHash(floor(vZbObj * 6.0)) * 0.6 + zbCarHash(floor(vZbObj * 23.0)) * 0.4);
  diffuseColor.rgb = mix(diffuseColor.rgb, mix(vec3(0.03, 0.028, 0.026), vec3(0.16, 0.07, 0.035), zbRust * 0.6), zbState.z);
`;

const GLASS_FRAG_HEAD = /* glsl */ `
uniform vec4 zbCrack[4];
uniform vec4 zbGone;
varying vec3 vZbObj;
varying vec3 vZbN;
float zbCarHashG(vec3 p) { return fract(sin(dot(p, vec3(12.9898, 78.233, 37.719))) * 43758.5453); }
float zbWeb(vec3 p, vec3 n, vec4 c) {
  if (c.w <= 0.0) return 0.0;
  vec3 d = p - c.xyz;
  float r = length(d);
  float R = 0.18 + 0.62 * c.w;
  if (r > R) return 0.0;
  vec3 t1 = normalize(cross(n, vec3(0.0, 1.0, 0.0)) + vec3(1e-4, 0.0, 1e-4));
  vec3 t2 = cross(n, t1);
  float ang = atan(dot(d, t2), dot(d, t1));
  float seed = zbCarHashG(c.xyz);
  float N = 15.0 + floor(seed * 8.0);
  float u = ang / 6.2832 * N + 0.35 * sin(r * 21.0 + seed * 40.0) + 0.15 * sin(r * 57.0);
  float fu = fract(u);
  float arc = min(fu, 1.0 - fu) / N * 6.2832 * r;
  float wpx = max(0.0018, fwidth(r) * 0.9);
  float radial = smoothstep(wpx, 0.0, arc) * smoothstep(R, R * 0.55, r);
  float rr = r * 19.0 + 0.4 * sin(ang * 4.0 + seed * 9.0);
  float ring = smoothstep(wpx, 0.0, abs(fract(rr) - 0.5) / 19.0) * smoothstep(R * 0.65, R * 0.1, r) * step(0.5, zbCarHashG(vec3(floor(rr), floor(u), seed)));
  float frost = smoothstep(0.07 + 0.05 * c.w, 0.0, r);
  // laminated glass goes milky where it is crazed: a white bloom over the web, thickest at the hit
  float haze = smoothstep(R, 0.0, r);
  haze = haze * haze * 0.42;
  return clamp(max(max(max(radial, ring * 0.9), frost), haze), 0.0, 1.0) * clamp(c.w * 2.0, 0.0, 1.0);
}
`;

const GLASS_FRAG_MAIN = /* glsl */ `
  vec3 zbn = normalize(vZbN);
  float zbZf = step(0.35, zbn.z) * (1.0 - step(0.6, abs(zbn.x)));
  float zbZr = step(0.35, -zbn.z) * (1.0 - step(0.6, abs(zbn.x)));
  float zbZl = step(0.55, zbn.x);
  float zbZt = step(0.55, -zbn.x);
  float zbGoneHere = max(max(zbZf * zbGone.x, zbZr * zbGone.y), max(zbZl * zbGone.z, zbZt * zbGone.w));
  if (zbGoneHere > 0.5) discard;
  float zbCr = max(max(zbZf * zbWeb(vZbObj, zbn, zbCrack[0]), zbZr * zbWeb(vZbObj, zbn, zbCrack[1])), max(zbZl * zbWeb(vZbObj, zbn, zbCrack[2]), zbZt * zbWeb(vZbObj, zbn, zbCrack[3])));
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.9, 0.93, 0.94), zbCr);
  diffuseColor.a = max(diffuseColor.a, zbCr * 0.92);
`;

const isBodyMat = (m: THREE.Material) => {
  const pm = m as THREE.MeshPhysicalMaterial;
  return Boolean(pm.isMeshPhysicalMaterial && pm.emissiveMap && pm.clearcoatMap && !m.transparent);
};
const isGlassMat = (m: THREE.Material) => {
  const pm = m as THREE.MeshPhysicalMaterial;
  return Boolean((pm.isMeshPhysicalMaterial || (pm as unknown as THREE.MeshStandardMaterial).isMeshStandardMaterial) && m.transparent && m.opacity < 0.9 && !pm.map);
};

export class CrashDamage {
  private list: Dmg[] = [];
  private byG = new Map<THREE.Object3D, Dmg>();
  private now = 0;
  /** Seconds since start (the damage clock). */
  constructor(private host: CrashHost) {}

  get count() {
    return this.list.length;
  }

  get(g: THREE.Object3D) {
    return this.byG.get(g) ?? null;
  }

  /** 0..1000 engine health (1000 untouched), for HUD / tests. */
  engine(g: THREE.Object3D) {
    return this.byG.get(g)?.engine ?? 1000;
  }

  /** Engine dead (no drive). */
  wrecked(g: THREE.Object3D) {
    const d = this.byG.get(g);
    return Boolean(d && d.engine <= 0);
  }

  burning(g: THREE.Object3D) {
    const d = this.byG.get(g);
    return Boolean(d && d.fire && !d.exploded);
  }

  exploded(g: THREE.Object3D) {
    return Boolean(this.byG.get(g)?.exploded);
  }

  /** For the player's car: steering bias (rad, + pulls left) and engine power 0..1. */
  handling(g: THREE.Object3D, out: { pull: number; power: number }) {
    const d = this.byG.get(g);
    if (!d) {
      out.pull = 0;
      out.power = 1;
      return out;
    }
    out.pull = Math.max(-0.075, Math.min(0.075, (d.wheelL - d.wheelR) * 0.0042));
    // a dead engine still limps (never a trap the player cannot drive out of); only an exploded car is dead
    out.power = d.exploded ? 0 : d.engine <= 0 ? 0.28 : d.engine < 350 ? 0.5 + (0.5 * d.engine) / 350 : 1;
    return out;
  }

  // ------------------------------------------------------------------ set-up per vehicle

  private ensure(g: THREE.Object3D, big: boolean): Dmg {
    let d = this.byG.get(g);
    if (d) return d;
    if (this.list.length >= MAX_DAMAGED) this.evict();
    g.updateMatrixWorld(true);
    _inv.copy(g.matrixWorld).invert();
    // Body extents from the painted meshes (what the dent and lamp rules work in).
    const box = new THREE.Box3();
    let glassBox: THREE.Box3 | null = null;
    let color: THREE.Color | null = null;
    this.walk(g, (m) => {
      if (!m.geometry.boundingBox) m.geometry.computeBoundingBox();
      _box.copy(m.geometry.boundingBox!).applyMatrix4(_toG.multiplyMatrices(_inv, m.matrixWorld));
      const mat = m.material as THREE.Material;
      if (isGlassMat(mat)) (glassBox ??= new THREE.Box3()).union(_box);
      else box.union(_box);
      if (!color && isBodyMat(mat)) color = (mat as THREE.MeshPhysicalMaterial).color.clone();
    });
    const hl = box.isEmpty() ? ((g.userData.halfLen as number | undefined) ?? 2.3) : Math.max(-box.min.z, box.max.z);
    const hw = box.isEmpty() ? 0.95 : Math.max(-box.min.x, box.max.x);
    d = {
      g, hl, hw, top: box.isEmpty() ? 1.45 : box.max.y, glassBox, big,
      body: 1000, engine: 1000,
      meshes: [], mats: new Map(), swapped: [],
      dents: Array.from({ length: DENTS }, () => new THREE.Vector4(0, 0, 0, 0)), dentNext: 0,
      lamp: new THREE.Vector4(), state: new THREE.Vector4(), half: new THREE.Vector2(hl, hw),
      cracks: Array.from({ length: 4 }, () => new THREE.Vector4(0, 0, 0, 0)), gone: new THREE.Vector4(),
      endF: 0, endR: 0, buckle: 0, wheelL: 0, wheelR: 0, doors: [], doorTried: 0,
      lastT: -1, lastDv: 0, smokeAcc: 0, fireT: 0, fire: false, exploded: false, burnT: 0,
      color: color ?? new THREE.Color(0xb0b4b8), touched: this.now,
    };
    this.byG.set(g, d);
    this.list.push(d);
    this.swapMaterials(d);
    return d;
  }

  /** Every plain mesh of the vehicle body: not wheels, people, shadows, lights or sprites. */
  private walk(g: THREE.Object3D, fn: (m: THREE.Mesh) => void) {
    const visit = (o: THREE.Object3D) => {
      if (o.userData.front !== undefined || o.userData.zbNoDent) return; // wheels, drivers
      if ((o as THREE.Bone).isBone || (o as THREE.SkinnedMesh).isSkinnedMesh) return;
      const m = o as THREE.Mesh;
      if (m.isMesh && !(m as unknown as THREE.InstancedMesh).isInstancedMesh && !Array.isArray(m.material) && m.geometry?.getAttribute('position')) {
        const geo = m.geometry;
        if (geo.type !== 'PlaneGeometry' && geo.type !== 'CircleGeometry' && geo.getAttribute('position').count > 8) fn(m);
      }
      for (const c of o.children) {
        // a person sat in the car: leave the whole rig alone
        if (c.children.length && c.getObjectByProperty('isSkinnedMesh', true)) continue;
        visit(c);
      }
    };
    visit(g);
  }

  private swapMaterials(d: Dmg) {
    this.walk(d.g, (m) => {
      const mat = m.material as THREE.Material & { colorWrite?: boolean };
      if (mat.colorWrite === false) return;
      let c = d.mats.get(mat);
      if (!c) {
        if (isBodyMat(mat)) c = this.bodyVariant(mat as THREE.MeshPhysicalMaterial, d);
        else if (isGlassMat(mat)) c = this.glassVariant(mat as THREE.MeshPhysicalMaterial, d);
        else return;
        d.mats.set(mat, c);
      }
      d.swapped.push({ mesh: m, mat });
      m.material = c;
    });
  }

  private bodyVariant(src: THREE.MeshPhysicalMaterial, d: Dmg) {
    const m = src.clone();
    const prev = src.onBeforeCompile;
    const key = src.customProgramCacheKey();
    m.onBeforeCompile = (sh, r) => {
      prev.call(m, sh, r);
      sh.uniforms.zbDent = { value: d.dents };
      sh.uniforms.zbLamp = { value: d.lamp };
      sh.uniforms.zbState = { value: d.state };
      sh.uniforms.zbHalf = { value: d.half };
      sh.vertexShader = sh.vertexShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vZbObj;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvZbObj = transformed;');
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', '#include <common>\n' + BODY_FRAG_HEAD)
        // after the paint (the base material rewrites map_fragment itself)
        .replace('#include <alphamap_fragment>', BODY_FRAG_MAP + '\n#include <alphamap_fragment>')
        .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n roughnessFactor = mix(roughnessFactor, 0.6, max(zbScuff * 0.75, zbBump)); roughnessFactor = mix(roughnessFactor, 0.95, zbState.z); roughnessFactor = mix(roughnessFactor, 0.25, zbSmash);')
        .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\n metalnessFactor = mix(metalnessFactor, 0.85, zbBare); metalnessFactor = mix(metalnessFactor, 0.1, max(zbBump, zbState.z));')
        .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n totalEmissiveRadiance *= (1.0 - zbSmash) * (1.0 - zbBump) * (1.0 - zbState.z);')
        .replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\n material.clearcoat *= 1.0 - max(zbScuff * 0.85, max(zbBump, zbState.z));');
    };
    m.customProgramCacheKey = () => key + '|zbDmg';
    return m;
  }

  private glassVariant(src: THREE.MeshPhysicalMaterial, d: Dmg) {
    const m = src.clone();
    const prev = src.onBeforeCompile;
    const key = src.customProgramCacheKey();
    m.onBeforeCompile = (sh, r) => {
      prev.call(m, sh, r);
      sh.uniforms.zbCrack = { value: d.cracks };
      sh.uniforms.zbGone = { value: d.gone };
      sh.vertexShader = sh.vertexShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vZbObj;\nvarying vec3 vZbN;')
        .replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\nvZbN = objectNormal;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvZbObj = transformed;');
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', '#include <common>\n' + GLASS_FRAG_HEAD)
        .replace('#include <alphamap_fragment>', '#include <alphamap_fragment>\n' + GLASS_FRAG_MAIN)
        .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n totalEmissiveRadiance += vec3(0.46, 0.48, 0.49) * zbCr;');
    };
    m.customProgramCacheKey = () => key + '|zbDmgGlass';
    return m;
  }

  /** A damage-variant body and glass material on a hidden dummy, so their programs compile behind the title. */
  prewarm(scene: THREE.Object3D, body: THREE.Material, glass: THREE.Material) {
    const g = new THREE.Group();
    g.name = 'zbCrashPrewarm';
    const geo = new THREE.BoxGeometry(0.1, 0.1, 0.1);
    g.add(new THREE.Mesh(geo, body), new THREE.Mesh(geo, glass));
    g.position.set(0, -50, 0);
    scene.add(g);
    const d = this.ensure(g, false);
    g.traverse((o) => {
      if ((o as THREE.Mesh).isMesh) o.visible = false;
    });
    // the dummy keeps its programs compiled; drop it from the damage list
    this.byG.delete(g);
    this.list.splice(this.list.indexOf(d), 1);
    return g;
  }

  /** Too many damaged vehicles: quietly repair the one hit longest ago (never a burning one). */
  private evict() {
    let best: Dmg | null = null;
    for (const d of this.list) if (!d.fire && (!best || d.touched < best.touched)) best = d;
    if (best) this.repair(best.g);
  }

  /** Back to factory condition: shared geometry and materials restored, parts back on. */
  repair(g: THREE.Object3D) {
    const d = this.byG.get(g);
    if (!d) return;
    for (const dm of d.meshes) {
      if (dm.mesh.geometry === dm.own) dm.mesh.geometry = dm.orig;
      dm.own.dispose();
    }
    for (const s of d.swapped) s.mesh.material = s.mat;
    // door panels split off after the swap carry the variants too
    g.traverse((o) => {
      const m = o as THREE.Mesh;
      if (!m.isMesh || Array.isArray(m.material)) return;
      for (const [orig, c] of d.mats) if (m.material === c) m.material = orig;
    });
    for (const c of d.mats.values()) c.dispose();
    for (const dr of d.doors) {
      dr.rig.setOpen(0);
      dr.rig.pivot.rotation.x = 0;
    }
    this.byG.delete(g);
    this.list.splice(this.list.indexOf(d), 1);
  }

  repairAll() {
    for (let i = this.list.length - 1; i >= 0; i--) this.repair(this.list[i].g);
  }

  // ------------------------------------------------------------------ hits

  /**
   * A hit on vehicle `g`. `big` for buses and lorries (stiffer, crumple less). Returns what broke.
   * Repeated contacts within 150 ms count once (the biggest).
   */
  hit(g: THREE.Object3D, h: CrashHit, big = false, out?: CrashResult): CrashResult | null {
    if (h.dv < 1.6) return null;
    const d = this.ensure(g, big);
    if (d.exploded) return null;
    const t = this.now;
    let dv = h.dv;
    if (t - d.lastT < 0.15) {
      if (dv <= d.lastDv) return null;
      dv -= d.lastDv;
      d.lastDv = h.dv;
    } else {
      d.lastT = t;
      d.lastDv = dv;
    }
    d.touched = t;
    const res = out ?? { dv: 0, glass: 0, lamps: 0, bumper: false, door: false, wrecked: false };
    res.dv = dv;
    res.glass = 0;
    res.lamps = 0;
    res.bumper = false;
    res.door = false;
    res.wrecked = false;

    // contact and crush direction in the vehicle's frame
    g.updateMatrixWorld(true);
    _inv.copy(g.matrixWorld).invert();
    const lp = _v.set(h.px, 0, h.pz).applyMatrix4(_inv);
    const ld = _w.set(h.nx, 0, h.nz).transformDirection(_inv);
    ld.y = 0;
    ld.normalize();
    const lx = lp.x, lz = lp.z;
    const dx = ld.x, dz = ld.z;
    const hl = d.hl, hw = d.hw;
    const stiff = big ? 0.35 : 1;
    const front = lz > hl * 0.45 && dz < -0.45;
    const rear = lz < -hl * 0.45 && dz > 0.45;
    const sideHit = !front && !rear && Math.abs(dx) > 0.5;
    const side = lx >= 0 ? 1 : -1;

    // health: GTA-like 0..1000 pools, the engine sits up front
    // bumps under about 11 km/h of velocity change only scuff; above that the damage grows with energy
    const over = Math.max(0, dv - 3);
    const dmg = Math.min(650, 2.6 * over * over) * stiff * (h.tough ?? 1);
    d.body -= dmg;
    d.engine -= front ? dmg * 0.85 : rear ? dmg * 0.2 : dmg * 0.35;

    // crumple
    const depth = Math.min(big ? 0.18 : 0.4, (0.013 * dv + 0.0017 * dv * dv) * stiff);
    const radius = Math.min(1.15, 0.42 + 0.036 * dv);
    const cy = h.tall ? 0.85 : 0.6;
    if (depth > 0.02) this.deform(d, lx, cy, lz, dx, dz, depth, radius, front || rear ? (front ? 1 : -1) * Math.min(0.2, Math.max(0, dv - 5) * 0.028) * stiff : 0);
    // a scuffed, scraped patch around the dent
    const dent = d.dents[d.dentNext];
    d.dentNext = (d.dentNext + 1) % DENTS;
    dent.set(lx + dx * depth * 0.5, cy, lz + dz * depth * 0.5, Math.min(0.85, 0.28 + dv * 0.04));

    // wheels knocked out of line (the player's car pulls)
    if (Math.abs(lz - hl * 0.6) < 1.0 || (front && dv > 6)) {
      if (side > 0) d.wheelL += dv;
      else d.wheelR += dv;
    }

    const fx = this.host.fx;
    const wx = h.px, wz = h.pz;
    // bits of trim and paint, sparks off the metal
    if (dv > 3) {
      fx.bitsBurst(wx, 0.55, wz, h.vx - h.nx * 2, h.vz - h.nz * 2, Math.min(24, Math.round(dv * 1.6)), d.color.getHex());
      fx.sparkBurst(wx, 0.5, wz, -h.nz, h.nx, 3 + dv * 0.6, Math.min(40, Math.round(dv * 2.5)));
    }

    // lamps
    if ((front || rear || Math.abs(lz) > hl * 0.6) && dv > 3) {
      const isF = lz > 0;
      const both = dv > 8 && Math.abs(lx) < hw * 0.45;
      for (const s of both ? [1, -1] : [side]) {
        const k = (isF ? 0 : 2) + (s > 0 ? 0 : 1);
        const comp = k === 0 ? 'x' : k === 1 ? 'y' : k === 2 ? 'z' : 'w';
        if (d.lamp[comp] < 1) {
          d.lamp[comp] = 1;
          res.lamps++;
          _a.set(s * hw * 0.72, 0.72, (isF ? 1 : -1) * hl * 0.96).applyMatrix4(g.matrixWorld);
          fx.glassBurst(_a.x, _a.y, _a.z, h.vx, h.vz, 22, isF ? 0xe8eef2 : 0xa8161a, 0.25, 0.013);
          if (isF) fx.glassBurst(_a.x, _a.y, _a.z, h.vx, h.vz, 6, 0xe08a1c, 0.2, 0.012);
          this.host.onGlass(8, _a.x, _a.z);
        }
      }
    }

    // bumper cover off
    if (front || rear) {
      if (front) d.endF += dv;
      else d.endR += dv;
      const comp = front ? 'x' : 'y';
      if (d.state[comp] < 1 && (front ? d.endF : d.endR) > (big ? 30 : 11) && !big) {
        d.state[comp] = 1;
        res.bumper = true;
        const s = front ? 1 : -1;
        _a.set(0, 0.42, s * (hl + 0.05)).applyMatrix4(g.matrixWorld);
        const yaw = g.rotation.y + (front ? 0 : Math.PI);
        fx.dropPart(_a.x, _a.y, _a.z, yaw, hw * 1.9, h.vx * 0.6 - h.nx * 2.2, h.vz * 0.6 - h.nz * 2.2, d.color);
      }
    }

    // a door springs and hangs off its hinge
    if (sideHit && !big && dv > 5.5 && Math.abs(lz) < hl * 0.45 && d.doorTried < 2) {
      const already = d.doors.some((x) => (x.rig.pivot.position.x >= 0 ? 1 : -1) === side);
      if (!already) {
        d.doorTried++;
        const rig = this.host.doorFor(g, side as -1 | 1);
        if (rig) {
          const open = Math.min(0.42, 0.1 + (dv - 5.5) * 0.04);
          d.doors.push({ rig, open, droop: -Math.min(0.09, 0.03 + dv * 0.004) });
          rig.setOpen(Math.max(rig.open, open));
          rig.pivot.rotation.x = d.doors[d.doors.length - 1].droop;
          res.door = true;
        }
      }
    }

    // windows
    const gb = d.glassBox;
    if (gb && !big) {
      const midY = (gb.min.y + gb.max.y) / 2;
      if (sideHit && dv > 4) {
        const k = side > 0 ? 2 : 3;
        const comp = k === 2 ? 'z' : 'w';
        if (d.gone[comp] < 1) {
          d.gone[comp] = 1;
          const n = Math.min(110, Math.round(40 + dv * 4));
          res.glass += n;
          _a.set(side * hw * 0.9, midY, Math.max(gb.min.z + 0.4, Math.min(gb.max.z - 0.4, lz))).applyMatrix4(g.matrixWorld);
          fx.glassBurst(_a.x, _a.y, _a.z, h.vx + h.nx * 1.5, h.vz + h.nz * 1.5, n, 0xc9d8de, 0.55);
          this.host.onGlass(n, _a.x, _a.z);
        }
      }
      if ((front && dv > 5) || (rear && dv > 6)) {
        const c = d.cracks[front ? 0 : 1];
        const amt = Math.min(1, c.w + (dv - 4) / 9);
        if (c.w <= 0) c.set(Math.max(-hw * 0.5, Math.min(hw * 0.5, lx * 0.6)) * 0.8, gb.max.y - (gb.max.y - midY) * 0.7, front ? gb.max.z - (gb.max.z - gb.min.z) * 0.18 : gb.min.z + (gb.max.z - gb.min.z) * 0.12, amt);
        else c.w = amt;
        res.glass += 6;
        if (rear && dv > 10 && d.gone.y < 1) {
          d.gone.y = 1;
          res.glass += 60;
          _a.set(0, midY + 0.1, gb.min.z + 0.15).applyMatrix4(g.matrixWorld);
          fx.glassBurst(_a.x, _a.y, _a.z, h.vx, h.vz, 70, 0xc9d8de, 0.5);
          this.host.onGlass(60, _a.x, _a.z);
        }
      }
      if (sideHit && dv > 2.5 && dv <= 4) {
        // a glancing side knock: the window cracks but holds
        const c = d.cracks[side > 0 ? 2 : 3];
        if (c.w <= 0) c.set(side * hw * 0.9, midY, Math.max(gb.min.z + 0.3, Math.min(gb.max.z - 0.3, lz)), 0.5);
      }
    }

    if (d.engine <= 0) res.wrecked = true;
    if (d.engine <= -700 && !d.fire) {
      d.fire = true;
      d.fireT = 0;
    }
    return res;
  }

  /** Sliding contact: scuff the paint where it rubs (no dent). */
  scuff(g: THREE.Object3D, px: number, pz: number, amount: number) {
    const d = this.ensure(g, false);
    d.touched = this.now;
    g.updateMatrixWorld(true);
    _inv.copy(g.matrixWorld).invert();
    const lp = _v.set(px, 0, pz).applyMatrix4(_inv);
    // grow the nearest scuff if it is close, else start one
    let near: THREE.Vector4 | null = null;
    for (const dd of d.dents) if (dd.w > 0 && Math.hypot(dd.x - lp.x, dd.z - lp.z) < 0.6) near = dd;
    if (near) {
      near.x += (lp.x - near.x) * 0.3;
      near.z += (lp.z - near.z) * 0.3;
      near.w = Math.min(0.8, near.w + amount * 0.04);
    } else {
      const dent = d.dents[d.dentNext];
      d.dentNext = (d.dentNext + 1) % DENTS;
      dent.set(lp.x, 0.6, lp.z, 0.25 + amount * 0.05);
    }
  }

  /** Push the body in around (lx, ly, lz) along (dx, 0, dz), all in the vehicle's frame. */
  private deform(d: Dmg, lx: number, ly: number, lz: number, dx: number, dz: number, depth: number, radius: number, buckle: number) {
    const g = d.g;
    _inv.copy(g.matrixWorld).invert();
    const maxCrush = d.big ? 0.25 : 0.62;
    const R2 = radius * radius, Ry = radius * 1.15;
    const hl = d.hl;
    d.buckle = Math.min(0.24, d.buckle + Math.abs(buckle));
    const bSign = Math.sign(buckle);
    this.walk(g, (m) => {
      _toG.multiplyMatrices(_inv, m.matrixWorld);
      const geo0 = m.geometry;
      if (!geo0.boundingSphere) geo0.computeBoundingSphere();
      _sphere.copy(geo0.boundingSphere!).applyMatrix4(_toG);
      const bReach = buckle !== 0 ? hl : 0;
      if (Math.hypot(_sphere.center.x - lx, _sphere.center.z - lz) > _sphere.radius + radius + bReach) return;
      let dm = d.meshes.find((x) => x.mesh === m);
      if (!dm || m.geometry !== dm.own) {
        // first touch: the vehicle gets its own copy (the fleet geometry is shared)
        const own = geo0.clone();
        own.userData.zbDent = true;
        const pos = own.getAttribute('position') as THREE.BufferAttribute;
        pos.setUsage(THREE.DynamicDrawUsage);
        (own.getAttribute('normal') as THREE.BufferAttribute | undefined)?.setUsage(THREE.DynamicDrawUsage);
        const base = new Float32Array(pos.array as Float32Array);
        if (dm) {
          dm.own.dispose();
          dm.orig = geo0;
          dm.own = own;
          dm.base = base;
        } else {
          dm = { mesh: m, orig: geo0, own, base, indexed: Boolean(own.index) };
          d.meshes.push(dm);
        }
        dm.indexed = Boolean(own.index);
        m.geometry = own;
      }
      const ident = isIdentity(_toG);
      if (!ident) _toM.copy(_toG).invert();
      const pos = dm.own.getAttribute('position') as THREE.BufferAttribute;
      const arr = pos.array as Float32Array;
      const base = dm.base;
      const n = pos.count;
      let touched = 0;
      for (let i = 0; i < n; i++) {
        const o = i * 3;
        let x = arr[o], y = arr[o + 1], z = arr[o + 2];
        if (!ident) {
          _c.set(x, y, z).applyMatrix4(_toG);
          x = _c.x; y = _c.y; z = _c.z;
        }
        const ex = x - lx, ez = z - lz, ey = (y - ly) / Ry;
        const q = (ex * ex + ez * ez) / R2 + ey * ey;
        let mx = 0, my = 0, mz = 0;
        if (q < 1) {
          const w = (1 - q) * (1 - q);
          // sheet metal folds: smooth lumps (value noise) and accordion ridges across the crush direction
          const bx0 = base[o], by0 = base[o + 1], bz0 = base[o + 2];
          const lump = vnoise(bx0 * 4.2, by0 * 4.2, bz0 * 4.2);
          const along = bx0 * dx + bz0 * dz;
          const ridge = Math.sin(along * 34 + lump * 4);
          const a = depth * w * (0.55 + 0.75 * lump);
          mx = dx * a;
          mz = dz * a;
          my = depth * w * (0.22 * ridge + 0.25 * (vnoise(bz0 * 6.1 + 3.3, bx0 * 6.1, by0 * 6.1) - 0.5));
        }
        if (buckle !== 0 && y > 0.78 && Math.abs(x) < d.hw * 0.9) {
          // bonnet / boot lid folds up into a peak
          const zs = bSign > 0 ? (z - hl * 0.28) / (hl * 0.7) : (-z - hl * 0.45) / (hl * 0.55);
          if (zs > 0 && zs < 1) {
            const across = 1 - (x / d.hw) * (x / d.hw);
            my += Math.abs(buckle) * Math.pow(Math.sin(zs * Math.PI), 2) * across * (0.7 + 0.6 * vnoise(base[o] * 3.1, 1.7, base[o + 2] * 3.7));
          }
        }
        if (mx === 0 && my === 0 && mz === 0) continue;
        let nx = x + mx, ny = y + my, nz = z + mz;
        if (!ident) {
          _c.set(nx, ny, nz).applyMatrix4(_toM);
          nx = _c.x; ny = _c.y; nz = _c.z;
        }
        // never fold further than maxCrush from the factory shape
        const bx = nx - base[o], by = ny - base[o + 1], bz = nz - base[o + 2];
        const L = Math.sqrt(bx * bx + by * by + bz * bz);
        if (L > maxCrush) {
          const k = maxCrush / L;
          nx = base[o] + bx * k; ny = base[o + 1] + by * k; nz = base[o + 2] + bz * k;
        }
        arr[o] = nx; arr[o + 1] = ny; arr[o + 2] = nz;
        touched++;
      }
      if (!touched) return;
      pos.needsUpdate = true;
      if (dm.indexed || !dm.own.getAttribute('normal')) dm.own.computeVertexNormals();
      else flatNormalsNear(dm.own, lx, lz, radius + 0.2, _toG, ident);
      dm.own.computeBoundingSphere();
    });
  }

  // ------------------------------------------------------------------ per frame

  /** Smoke, fire, explosions and hanging doors. `dt` is game time. */
  update(dt: number) {
    this.now += dt;
    const fx = this.host.fx;
    for (let i = this.list.length - 1; i >= 0; i--) {
      const d = this.list[i];
      const g = d.g;
      if (!g.parent) {
        // the vehicle left the scene (despawned, rebuilt)
        this.repair(g);
        continue;
      }
      for (const dr of d.doors) {
        if (dr.rig.open < dr.open * 0.5) continue; // shut by someone getting in / out: leave it
        dr.rig.pivot.rotation.x = dr.droop;
      }
      if (d.exploded) {
        d.burnT += dt;
        // the wreck smoulders: low flames for a while, smoke for longer
        if (d.burnT < 40) {
          d.smokeAcc += dt * (d.burnT < 12 ? 22 : 8);
          while (d.smokeAcc > 1) {
            d.smokeAcc -= 1;
            _a.set((Math.random() - 0.5) * d.hw, 1.1, (Math.random() - 0.5) * d.hl).applyMatrix4(g.matrixWorld);
            if (d.burnT < 12 && Math.random() < 0.6) fx.flame(_a.x, _a.y - 0.2, _a.z, 1.1);
            fx.smokePuff(_a.x, _a.y + 0.4, _a.z, 0, 0, 0.07, 1);
          }
        }
        continue;
      }
      const e = d.engine;
      if (e < 450) {
        // steam, then grey, then black from under the bonnet
        const heavy = e < 0 ? 1 : e < 200 ? 0.55 : 0.2;
        const rate = d.fire ? 26 : e < 0 ? 16 : e < 200 ? 10 : 5;
        d.smokeAcc += dt * rate;
        while (d.smokeAcc > 1) {
          d.smokeAcc -= 1;
          _a.set((Math.random() - 0.5) * d.hw * 0.8, d.top * 0.62, d.hl * 0.62).applyMatrix4(g.matrixWorld);
          const shade = d.fire ? 0.06 : e < 0 ? 0.1 : e < 200 ? 0.35 : 0.8;
          fx.smokePuff(_a.x, _a.y, _a.z, 0, 0, shade, heavy);
          if (d.fire) fx.flame(_a.x, _a.y - 0.15, _a.z, 0.8 + Math.min(1, d.fireT / 4));
        }
      }
      if (d.fire) {
        d.fireT += dt;
        if (d.fireT > 7) this.explode(d);
      }
    }
  }

  /** Set it burning (dev / tests): it blows up a few seconds later unless repaired. */
  ignite(g: THREE.Object3D) {
    const d = this.ensure(g, false);
    d.engine = Math.min(d.engine, -800);
    d.fire = true;
    d.fireT = 0;
  }

  /** Blow it up now (dev / tests use it; normally the fire does). */
  explodeNow(g: THREE.Object3D) {
    const d = this.ensure(g, false);
    d.engine = Math.min(d.engine, -1000);
    this.explode(d);
  }

  private explode(d: Dmg) {
    if (d.exploded) return;
    d.exploded = true;
    d.fire = false;
    d.engine = -1000;
    d.burnT = 0;
    d.state.set(1, 1, 1, 0);
    d.lamp.set(1, 1, 1, 1);
    d.gone.set(1, 1, 1, 1);
    const g = d.g;
    g.updateMatrixWorld(true);
    _a.set(0, 0.6, 0).applyMatrix4(g.matrixWorld);
    const fx = this.host.fx;
    fx.explosion(_a.x, _a.y, _a.z);
    fx.glassBurst(_a.x, 1.1, _a.z, 0, 0, 120, 0xc9d8de, 1.2);
    // the whole shell sags and bulges
    for (const [s, z] of [[1, 1], [-1, 1], [1, -1], [-1, -1]] as const) this.deform(d, s * d.hw, 0.9, z * d.hl * 0.6, -s * 0.7, -z * 0.7, 0.12, 0.9, 0);
    // the bonnet and boot lid blown up
    fx.dropPart(_a.x, 1.2, _a.z, g.rotation.y + 0.4, d.hw * 1.8, (Math.random() - 0.5) * 6, (Math.random() - 0.5) * 6, 0x111111);
    this.host.onExplode(g, _a.x, _a.z);
  }

  /** Dev / tests. */
  stats() {
    return this.list.map((d) => ({
      name: d.g.name || d.g.userData.fleetStyle || d.g.userData.vehicleKind || '?',
      body: Math.round(d.body), engine: Math.round(d.engine), meshes: d.meshes.length,
      lamps: d.lamp.x + d.lamp.y + d.lamp.z + d.lamp.w, bumpers: d.state.x + d.state.y,
      gone: d.gone.x + d.gone.y + d.gone.z + d.gone.w, cracks: d.cracks.filter((c) => c.w > 0).length,
      doors: d.doors.length, buckle: +d.buckle.toFixed(2), fire: d.fire, exploded: d.exploded,
      pull: +((d.wheelL - d.wheelR) * 0.0042).toFixed(3),
    }));
  }
}

function isIdentity(m: THREE.Matrix4) {
  const e = m.elements;
  return Math.abs(e[0] - 1) < 1e-6 && Math.abs(e[5] - 1) < 1e-6 && Math.abs(e[10] - 1) < 1e-6 && Math.abs(e[12]) < 1e-6 && Math.abs(e[13]) < 1e-6 && Math.abs(e[14]) < 1e-6 && Math.abs(e[1]) < 1e-6 && Math.abs(e[2]) < 1e-6 && Math.abs(e[4]) < 1e-6;
}

/** Non-indexed meshes: refresh the face normals of the triangles near the dent only (the rest keep theirs). */
function flatNormalsNear(geo: THREE.BufferGeometry, lx: number, lz: number, r: number, toG: THREE.Matrix4, ident: boolean) {
  const pos = geo.getAttribute('position') as THREE.BufferAttribute;
  const nrm = geo.getAttribute('normal') as THREE.BufferAttribute;
  const p = pos.array as Float32Array, nn = nrm.array as Float32Array;
  const r2 = r * r;
  for (let t = 0; t + 2 < pos.count; t += 3) {
    const o = t * 3;
    let cx = (p[o] + p[o + 3] + p[o + 6]) / 3, cz = (p[o + 2] + p[o + 5] + p[o + 8]) / 3;
    if (!ident) {
      _c.set(cx, (p[o + 1] + p[o + 4] + p[o + 7]) / 3, cz).applyMatrix4(toG);
      cx = _c.x; cz = _c.z;
    }
    if ((cx - lx) * (cx - lx) + (cz - lz) * (cz - lz) > r2) continue;
    _a.set(p[o + 3] - p[o], p[o + 4] - p[o + 1], p[o + 5] - p[o + 2]);
    _b.set(p[o + 6] - p[o], p[o + 7] - p[o + 1], p[o + 8] - p[o + 2]);
    _a.cross(_b);
    const L = _a.length();
    if (L < 1e-9) continue;
    _a.multiplyScalar(1 / L);
    for (let k = 0; k < 3; k++) {
      nn[o + k * 3] = _a.x; nn[o + k * 3 + 1] = _a.y; nn[o + k * 3 + 2] = _a.z;
    }
  }
  nrm.needsUpdate = true;
}

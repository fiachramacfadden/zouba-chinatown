import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

// Shared foliage kit for street trees and median shrubs.
//  - Leaf-cluster atlases (public/textures/foliage/*) are composited from ambientCG CC0 leaf scans:
//    each 512 px tile is one twig spray of ~600 real leaves, alpha-cut.
//  - Cards carry "crown" normals (pointing out from the canopy centre) instead of their own
//    plane normals, so a canopy shades as one soft volume rather than a pile of flat sheets,
//    and a baked vertex colour darkens the inside and underside of every crown (fake AO).

function hash(n: number) {
  const s = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return s - Math.floor(s);
}

let loader: THREE.TextureLoader | null = null;
// The big leaf atlases ship as WebP too (alpha kept, ~5x smaller than the PNG masters).
const WEBP = new Set([
  '/textures/foliage/raintree_atlas.png',
  '/textures/foliage/shrub_atlas.png',
  '/textures/foliage/broadleaf_atlas.png',
  '/textures/foliage/tembusu_atlas.png',
  '/textures/foliage/shrubmix_atlas.png',
  '/textures/foliage/bougainvillea_atlas.png',
  '/textures/foliage/flowerbed_atlas.png',
]);
function tex(url: string) {
  loader ??= new THREE.TextureLoader();
  const t = loader.load(WEBP.has(url) ? url.replace(/\.png$/, '.webp') : url);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  t.generateMipmaps = true;
  return t;
}

/** Leaf-card material: alpha-cut, double sided, crown normals kept on both faces. */
export function leafCardMaterial(url: string, tint = '#ffffff') {
  const m = new THREE.MeshStandardMaterial({
    map: tex(url),
    alphaTest: 0.4,
    side: THREE.DoubleSide,
    vertexColors: true,
    color: tint,
    roughness: 0.72,
    metalness: 0,
  });
  m.onBeforeCompile = (sh) => {
    // keep the crown normal on back faces (no faceDirection flip) and add a little
    // transmitted light so sun-facing leaves glow yellow-green like the real thing
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\n  normal = normalize( vNormal );')
      .replace(
        '#include <opaque_fragment>',
        'outgoingLight += diffuseColor.rgb * vec3(0.05, 0.07, 0.02) * vColor.r;\n#include <opaque_fragment>'
      )
      // leaves are matte: no sun glint or sky-reflection sheen at grazing angles (that bleached
      // whole canopies white when looking toward the sun)
      .replace(
        '#include <lights_fragment_end>',
        '#include <lights_fragment_end>\n  reflectedLight.directSpecular *= 0.0;\n  reflectedLight.indirectSpecular *= 0.15;'
      );
  };
  m.customProgramCacheKey = () => 'zbLeafCard';
  return m;
}

/**
 * A single cluster card. Its base (twig end) sits at `base`, its long axis points along `out`,
 * it spins `spin` radians about that axis. `tile` picks one of the four 2x2 atlas tiles.
 */
export function leafCard(
  base: THREE.Vector3,
  out: THREE.Vector3,
  size: number,
  spin: number,
  tile: number,
  crownCentre: THREE.Vector3,
  crownScale: THREE.Vector3,
  shade: (p: THREE.Vector3) => number
): THREE.BufferGeometry {
  const g = new THREE.PlaneGeometry(size, size);
  g.translate(0, size * 0.42, 0);
  const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), out.clone().normalize());
  const qs = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), spin);
  g.applyQuaternion(qs);
  g.applyQuaternion(q);
  g.translate(base.x, base.y, base.z);
  const uv = g.attributes.uv as THREE.BufferAttribute;
  const ox = (tile % 2) * 0.5, oy = 0.5 - Math.floor(tile / 2) * 0.5;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, ox + uv.getX(i) * 0.5, oy + uv.getY(i) * 0.5);
  const pos = g.attributes.position as THREE.BufferAttribute;
  const nor = g.attributes.normal as THREE.BufferAttribute;
  const col = new Float32Array(pos.count * 3);
  const p = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    p.fromBufferAttribute(pos, i);
    const n = p.clone().sub(crownCentre).divide(crownScale);
    n.y = n.y * 1.4 + 0.35; // crowns are lit mostly from above
    n.normalize();
    nor.setXYZ(i, n.x, n.y, n.z);
    const s = shade(p);
    col[i * 3] = s;
    col[i * 3 + 1] = s;
    col[i * 3 + 2] = s;
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  return g;
}

/** Tapered tube along a curve (bark). */
export function taperedTube(pts: THREE.Vector3[], r0: number, r1: number, segs = 6, radial = 7): THREE.BufferGeometry {
  const curve = new THREE.CatmullRomCurve3(pts);
  const g = new THREE.TubeGeometry(curve, segs, 1, radial, false);
  const pos = g.attributes.position as THREE.BufferAttribute;
  const c = new THREE.Vector3(), v = new THREE.Vector3();
  for (let i = 0; i <= segs; i++) {
    const t = i / segs;
    curve.getPointAt(t, c);
    const r = r0 + (r1 - r0) * t;
    for (let j = 0; j <= radial; j++) {
      const k = i * (radial + 1) + j;
      v.fromBufferAttribute(pos, k).sub(c).multiplyScalar(r).add(c);
      pos.setXYZ(k, v.x, v.y, v.z);
    }
  }
  // stretch bark texture along the limb (≈ 1 repeat per 1.6 m)
  const uv = g.attributes.uv as THREE.BufferAttribute;
  const len = curve.getLength();
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * (len / 1.6), uv.getY(i) * Math.max(1, r0 * 4));
  g.computeVertexNormals();
  return g;
}

export interface TreeGeo {
  bark: THREE.BufferGeometry;
  leaves: THREE.BufferGeometry;
}

/**
 * Procedural street tree in local space (base at origin).
 *  kind 'rain'   : rain tree / Samanea – short trunk, 4–5 heavy limbs raking out, flat umbrella crown
 *  kind 'angsana': Pterocarpus – taller trunk, rounder crown, outer sprays drooping
 */
export function buildStreetTree(seed: number, kind: 'rain' | 'angsana'): TreeGeo {
  const bark: THREE.BufferGeometry[] = [];
  const cards: THREE.BufferGeometry[] = [];
  const R = kind === 'rain' ? 5.6 : 4.4;
  const trunkH = (kind === 'rain' ? 3.9 : 4.6) + hash(seed) * 0.6; // canopies clear ~4 m
  const top = kind === 'rain' ? trunkH + 5.6 : trunkH + 6.2;
  const crownC = new THREE.Vector3(0, top - (kind === 'rain' ? 2.6 : 3.0), 0);
  const crownS = new THREE.Vector3(R, kind === 'rain' ? 2.2 : 3.2, R);
  const shade = (p: THREE.Vector3) => {
    const h = THREE.MathUtils.clamp((p.y - (crownC.y - crownS.y)) / (crownS.y * 2), 0, 1);
    const rr = Math.min(1, Math.hypot(p.x, p.z) / R);
    return 0.42 + 0.5 * h * (0.55 + 0.45 * rr) + 0.12 * rr;
  };
  const lean = new THREE.Vector3((hash(seed + 9) - 0.5) * 0.5, 0, (hash(seed + 10) - 0.5) * 0.5);
  const trunkTop = new THREE.Vector3(lean.x, trunkH, lean.z);
  bark.push(
    taperedTube([new THREE.Vector3(0, -0.1, 0), new THREE.Vector3(lean.x * 0.3, trunkH * 0.5, lean.z * 0.3), trunkTop], kind === 'rain' ? 0.36 : 0.28, 0.24, 6, 9)
  );
  // root flare: a short fat cone at the base
  const flare = new THREE.CylinderGeometry(0.3, 0.52, 0.45, 9, 1, true);
  flare.translate(0, 0.18, 0);
  bark.push(flare);

  const limbs = kind === 'rain' ? 4 + Math.floor(hash(seed + 1) * 2) : 5;
  let tileK = 0;
  for (let i = 0; i < limbs; i++) {
    const a = (i / limbs) * Math.PI * 2 + hash(seed + i) * 0.9;
    const reach = R * (0.5 + hash(seed + i * 3) * 0.2);
    const lift = kind === 'rain' ? 2.2 + hash(seed + i * 5) * 1.0 : 3.0 + hash(seed + i * 5) * 1.2;
    const end = new THREE.Vector3(Math.cos(a) * reach, trunkH + lift, Math.sin(a) * reach);
    const mid = trunkTop.clone().lerp(end, 0.45);
    mid.y += kind === 'rain' ? 0.5 : 0.9;
    bark.push(taperedTube([trunkTop.clone().add(new THREE.Vector3(0, -0.3, 0)), mid, end], 0.2, 0.09, 5, 6));
    // secondary branches fan from the limb end and halfway along it to the crown shell
    const subs = 3 + Math.floor(hash(seed + i * 7) * 2);
    for (let s = 0; s < subs; s++) {
      const from = s === 0 ? mid.clone() : end.clone();
      const sa = a + (s - (subs - 1) / 2) * 0.55 + (hash(seed + i * 11 + s) - 0.5) * 0.3;
      const sr = R * (0.62 + hash(seed + i * 13 + s) * 0.22);
      const sy = crownC.y + crownS.y * (kind === 'rain' ? 0.15 + 0.5 * (1 - sr / R) : 0.1 + 0.6 * (1 - sr / R));
      const tip = new THREE.Vector3(Math.cos(sa) * sr, sy, Math.sin(sa) * sr);
      const smid = from.clone().lerp(tip, 0.5);
      smid.y += 0.35;
      bark.push(taperedTube([from, smid, tip], 0.085, 0.03, 4, 5));
      // leaf sprays along the outer half of each branch and fanning round its tip
      const sprays = kind === 'rain' ? 9 : 8;
      for (let k = 0; k < sprays; k++) {
        const h1 = hash(seed * 31 + i * 17 + s * 5 + k * 1.7), h2 = hash(seed * 7 + i * 3 + s * 11 + k * 2.3);
        const t = 0.4 + 0.6 * h1;
        const base = smid.clone().lerp(tip, t);
        base.x += (h2 - 0.5) * 1.6;
        base.z += (hash(h1 * 77 + k) - 0.5) * 1.6;
        base.y += (hash(h2 * 51 + k) - 0.4) * 0.8;
        const outward = new THREE.Vector3(base.x, 0, base.z).normalize();
        const out = kind === 'rain'
          ? new THREE.Vector3(outward.x * 0.6 + (h1 - 0.5) * 0.6, 0.75 + h2 * 0.5, outward.z * 0.6 + (h2 - 0.5) * 0.6)
          : new THREE.Vector3(outward.x * 0.9, (h2 - 0.65) * 1.4, outward.z * 0.9); // drooping sprays
        const size = (kind === 'rain' ? 2.4 : 2.3) + h2 * 1.0;
        cards.push(leafCard(base, out, size, h1 * Math.PI * 2, tileK++ % 4, crownC, crownS, shade));
      }
    }
  }
  // crown top: a layer of flatter sprays so the umbrella reads closed from below/afar
  const capN = kind === 'rain' ? 34 : 26;
  for (let k = 0; k < capN; k++) {
    const h1 = hash(seed * 3.7 + k * 1.31), h2 = hash(seed * 5.3 + k * 2.71);
    const a = k * 2.39996 + h1;
    const rr = R * 0.85 * Math.sqrt((k + 0.5) / capN);
    const y = top - (kind === 'rain' ? 1.5 : 2.4) * (rr / R) ** 2 - 0.9 - h2 * 0.5;
    const base = new THREE.Vector3(Math.cos(a) * rr, y, Math.sin(a) * rr);
    const out = new THREE.Vector3(Math.cos(a) * 0.5 * (rr / R) + (h2 - 0.5) * 0.4, 1, Math.sin(a) * 0.5 * (rr / R) + (h1 - 0.5) * 0.4);
    cards.push(leafCard(base, out, 2.3 + h2 * 0.8, h2 * 6.28, tileK++ % 4, crownC, crownS, shade));
  }
  const m = (gs: THREE.BufferGeometry[]) => {
    const g = mergeGeometries(gs.map((x) => (x.index ? x.toNonIndexed() : x)), false)!;
    gs.forEach((x) => x.dispose());
    return g;
  };
  // bark gets a vertex colour too (darker at the root, like soil splash and shade)
  const bg = m(bark);
  return { bark: bg, leaves: m(cards) };
}

// ---------------------------------------------------------------- species trees

/**
 * Street-tree species seen along Chinatown's roads (Street View), each with its own silhouette:
 *  rain     : Samanea saman, huge low dome much wider than tall, fine pale foliage, raking limbs
 *  angsana  : Pterocarpus, tall trunk, rounded crown with drooping outer sprays
 *  tembusu  : Fagraea, dark conical / columnar crown on a straight leader, small glossy leaves
 *  flame    : Peltophorum (yellow flame), open flat-topped crown, fine darker foliage
 *  seaapple : Syzygium, dense rounded dark-glossy crown on a short trunk
 *  young    : recently planted roadside tree, slim staked trunk, narrow upright crown
 */
export type TreeSpecies = 'rain' | 'angsana' | 'tembusu' | 'flame' | 'seaapple' | 'young';

interface SpeciesSpec {
  H: number; // total height
  base: number; // crown base height
  R: number; // max crown radius
  env: (v: number) => number; // crown radius fraction at crown height fraction v (0 base, 1 top)
  cards: number;
  size: [number, number];
  up: number; // how much sprays point upward (vs outward)
  droop: number;
  trunkR: number;
  leader: boolean; // straight central leader (excurrent) vs trunk splitting into limbs
  limbs: number;
}

export const SPECIES_ATLAS: Record<TreeSpecies, { url: string; tint: string }> = {
  rain: { url: '/textures/foliage/raintree_atlas.png', tint: '#c4cfa6' },
  angsana: { url: '/textures/foliage/broadleaf_atlas.png', tint: '#b9c6a2' },
  tembusu: { url: '/textures/foliage/tembusu_atlas.png', tint: '#a9b49c' },
  flame: { url: '/textures/foliage/raintree_atlas.png', tint: '#93a77e' },
  seaapple: { url: '/textures/foliage/broadleaf_atlas.png', tint: '#8f9f80' },
  young: { url: '/textures/foliage/broadleaf_atlas.png', tint: '#c2cca4' },
};

const SPECIES: Record<TreeSpecies, SpeciesSpec> = {
  rain: { H: 12.5, base: 4.4, R: 8.2, env: (v) => Math.sqrt(Math.max(0, 1 - v ** 2.2)) * (0.86 + 0.14 * Math.min(1, v * 6)), cards: 230, size: [2.3, 3.3], up: 0.9, droop: 0, trunkR: 0.42, leader: false, limbs: 5 },
  angsana: { H: 13, base: 4.2, R: 6.2, env: (v) => Math.pow(Math.sin(Math.PI * (0.12 + 0.88 * v)), 0.62), cards: 200, size: [2.2, 3.0], up: 0.25, droop: 0.55, trunkR: 0.36, leader: false, limbs: 4 },
  tembusu: { H: 12, base: 2.4, R: 4.3, env: (v) => Math.pow(Math.max(0, 1 - v ** 1.6), 0.6) * Math.min(1, 0.55 + v * 4), cards: 190, size: [1.8, 2.6], up: 0.3, droop: 0.3, trunkR: 0.3, leader: true, limbs: 9 },
  flame: { H: 10.5, base: 3.8, R: 5.8, env: (v) => Math.sqrt(Math.max(0, 1 - v ** 1.5)) * (0.75 + 0.25 * Math.min(1, v * 5)), cards: 160, size: [2.1, 2.9], up: 0.7, droop: 0.1, trunkR: 0.3, leader: false, limbs: 4 },
  seaapple: { H: 8.5, base: 2.1, R: 3.3, env: (v) => Math.pow(Math.sin(Math.PI * Math.min(1, 0.06 + v)), 0.5), cards: 150, size: [1.7, 2.4], up: 0.45, droop: 0.15, trunkR: 0.22, leader: false, limbs: 4 },
  young: { H: 7.2, base: 2.3, R: 1.45, env: (v) => Math.pow(Math.sin(Math.PI * (0.08 + 0.92 * v)), 0.75), cards: 70, size: [1.2, 1.7], up: 0.6, droop: 0.05, trunkR: 0.09, leader: true, limbs: 6 },
};

/** Approximate size of a species tree (for spacing / crown clearance). */
export function speciesSize(s: TreeSpecies) {
  return { H: SPECIES[s].H, R: SPECIES[s].R };
}

/**
 * Procedural tree of a given species, local space (base at origin). Leaf-cluster cards are
 * scattered through a species-shaped crown shell and wired to visible limbs, so every species
 * reads with its own outline from far away.
 */
export interface TreeForm {
  /** overrides of the species spec (metres) */
  H?: number;
  base?: number;
  R?: number;
  trunkR?: number;
  /** multipliers on card count and card size */
  cards?: number;
  size?: number;
  /** distant level of detail: fewer, bigger cards and only the trunk and main limbs in bark */
  far?: boolean;
}

export function buildSpeciesTree(seed: number, species: TreeSpecies, form: TreeForm = {}): TreeGeo {
  const spec = SPECIES[species];
  const sm = form.size ?? 1;
  const sp: SpeciesSpec = {
    ...spec,
    H: form.H ?? spec.H,
    base: form.base ?? spec.base,
    R: form.R ?? spec.R,
    trunkR: form.trunkR ?? spec.trunkR,
    cards: Math.round(spec.cards * (form.cards ?? 1)),
    size: [spec.size[0] * sm, spec.size[1] * sm],
  };
  const far = !!form.far;
  const H = sp.H * (0.92 + hash(seed + 0.5) * 0.16);
  const base = sp.base * (0.92 + hash(seed + 1.5) * 0.16);
  const R = sp.R * (0.9 + hash(seed + 2.5) * 0.2);
  const CH = H - base;
  const bark: THREE.BufferGeometry[] = [];
  const cards: THREE.BufferGeometry[] = [];
  const crownC = new THREE.Vector3(0, base + CH * 0.45, 0);
  const crownS = new THREE.Vector3(R, CH * 0.55, R);
  const shade = (p: THREE.Vector3) => {
    const h = THREE.MathUtils.clamp((p.y - base) / CH, 0, 1);
    const rr = Math.min(1, Math.hypot(p.x, p.z) / R);
    return 0.38 + 0.5 * h * (0.55 + 0.45 * rr) + 0.16 * rr;
  };
  const shell = (theta: number, v: number, d: number) => {
    const r = R * sp.env(v) * d;
    return new THREE.Vector3(Math.cos(theta) * r, base + v * CH, Math.sin(theta) * r);
  };
  const lean = new THREE.Vector3((hash(seed + 9) - 0.5) * 0.4, 0, (hash(seed + 10) - 0.5) * 0.4);
  // trunk: excurrent species keep a leader to near the top, the rest split where the crown starts
  const trunkTopY = sp.leader ? base + CH * 0.86 : base * (species === 'rain' ? 0.72 : 0.88);
  const trunkTop = new THREE.Vector3(lean.x, trunkTopY, lean.z);
  bark.push(taperedTube([new THREE.Vector3(0, -0.1, 0), new THREE.Vector3(lean.x * 0.25, trunkTopY * 0.5, lean.z * 0.25), trunkTop], sp.trunkR, sp.leader ? sp.trunkR * 0.25 : sp.trunkR * 0.7, far ? 3 : 6, far ? 5 : sp.trunkR > 0.2 ? 9 : 6));
  if (sp.trunkR > 0.2 && !far) {
    const flare = new THREE.CylinderGeometry(sp.trunkR * 0.85, sp.trunkR * 1.45, 0.45, 9, 1, true);
    flare.translate(0, 0.18, 0);
    bark.push(flare);
  }
  if (species === 'young') {
    // timber stakes and ties of a recently planted tree
    for (const a of [0.4, 0.4 + Math.PI * 0.66, 0.4 + Math.PI * 1.33]) {
      const st = new THREE.CylinderGeometry(0.03, 0.03, 1.7, 5);
      st.rotateZ(0.12);
      st.rotateY(a);
      st.translate(Math.cos(a) * 0.32, 0.8, Math.sin(a) * 0.32);
      bark.push(st);
    }
  }
  // limbs and branch tips: every leaf card hangs off one of these tips
  const tips: { p: THREE.Vector3; theta: number; v: number }[] = [];
  for (let i = 0; i < sp.limbs; i++) {
    const theta = (i / sp.limbs) * Math.PI * 2 + hash(seed + i * 1.7) * 1.1;
    if (sp.leader) {
      // side branches spiralling up the leader, shorter towards the top
      const v = 0.08 + 0.8 * (i + hash(seed + i * 2.3) * 0.6) / sp.limbs;
      const from = new THREE.Vector3(lean.x * (base + v * CH) / trunkTopY, base + v * CH, lean.z * (base + v * CH) / trunkTopY);
      const end = shell(theta, Math.min(1, v + (species === 'young' ? 0.18 : 0.04)), 0.78);
      const mid = from.clone().lerp(end, 0.5);
      mid.y += species === 'young' ? 0.25 : 0.1;
      if (!far) bark.push(taperedTube([from, mid, end], sp.trunkR * 0.38, 0.025, 3, 4));
      tips.push({ p: end, theta, v });
      tips.push({ p: from.clone().lerp(end, 0.55), theta, v });
    } else {
      const v1 = species === 'rain' ? 0.2 + hash(seed + i * 3.1) * 0.25 : 0.3 + hash(seed + i * 3.1) * 0.25;
      const end = shell(theta, v1, species === 'rain' ? 0.62 : 0.5);
      const mid = trunkTop.clone().lerp(end, 0.45);
      mid.y += species === 'rain' ? 0.3 : 0.7;
      bark.push(taperedTube([trunkTop.clone().add(new THREE.Vector3(0, -0.35, 0)), mid, end], sp.trunkR * 0.55, sp.trunkR * 0.22, far ? 3 : 5, far ? 4 : 6));
      const subs = 3 + Math.floor(hash(seed + i * 7) * 2);
      for (let s = 0; s < subs; s++) {
        const st = theta + (s - (subs - 1) / 2) * (Math.PI * 2 / sp.limbs / subs) * 1.3 + (hash(seed + i * 11 + s) - 0.5) * 0.3;
        const sv = THREE.MathUtils.clamp(v1 + 0.15 + hash(seed + i * 13 + s) * 0.55, 0, 0.95);
        const tip = shell(st, sv, 0.82);
        const from = s === 0 ? mid.clone() : end.clone();
        const smid = from.clone().lerp(tip, 0.5);
        smid.y += 0.3;
        if (!far) bark.push(taperedTube([from, smid, tip], sp.trunkR * 0.22, 0.03, 4, 5));
        tips.push({ p: tip, theta: st, v: sv });
        tips.push({ p: smid, theta: st, v: (sv + v1) / 2 });
      }
    }
  }
  // leaf sprays on the crown shell, each near a branch tip so nothing floats
  let tileK = Math.floor(hash(seed) * 4);
  const N = sp.cards;
  for (let k = 0; k < N; k++) {
    const h1 = hash(seed * 31 + k * 1.71), h2 = hash(seed * 7 + k * 2.37), h3 = hash(seed * 13 + k * 3.13);
    // crown-height fraction, area-weighted by the envelope radius
    let v = 0;
    for (let t = 0; t < 6; t++) {
      v = hash(seed * 3 + k * 5.1 + t * 0.77);
      if (hash(seed * 5 + k * 1.9 + t * 1.3) < sp.env(v) * 0.9 + 0.1) break;
    }
    // azimuth: near a random tip's azimuth so sprays clump round limbs, leaving sky gaps
    const tip = tips[Math.floor(h1 * tips.length)];
    const theta = tip.theta + (h2 - 0.5) * 1.1;
    const d = 0.62 + 0.38 * Math.sqrt(h3);
    const p = shell(theta, v, d);
    p.y += (h2 - 0.5) * CH * 0.08;
    const outward = new THREE.Vector3(Math.cos(theta), 0, Math.sin(theta));
    const out = new THREE.Vector3(outward.x * (1 - sp.up * 0.6), sp.up + (v - 0.5) * 0.6 - sp.droop * (0.5 + h1 * 0.6), outward.z * (1 - sp.up * 0.6));
    out.x += (h3 - 0.5) * 0.5;
    out.z += (h1 - 0.5) * 0.5;
    const size = sp.size[0] + (sp.size[1] - sp.size[0]) * h2;
    // pull the card's base in so the spray grows out of the shell rather than sitting on it
    const b = p.clone().addScaledVector(out.clone().normalize(), -size * 0.3);
    cards.push(leafCard(b, out, size, h1 * Math.PI * 2, tileK++ % 4, crownC, crownS, shade));
  }
  // a closed cap for the dome species so the top reads solid from a distance
  if (species === 'rain' || species === 'flame' || species === 'seaapple') {
    const capN = species === 'rain' ? 30 : 18;
    for (let k = 0; k < capN; k++) {
      const h1 = hash(seed * 3.7 + k * 1.31), h2 = hash(seed * 5.3 + k * 2.71);
      const a = k * 2.39996 + h1;
      const rv = 0.6 + 0.38 * Math.sqrt((k + 0.5) / capN);
      const p = shell(a, rv, 0.55 + 0.4 * h2);
      const out = new THREE.Vector3(Math.cos(a) * 0.35, 1, Math.sin(a) * 0.35);
      cards.push(leafCard(p.addScaledVector(out, -0.5), out, sp.size[1] * (0.85 + h2 * 0.2), h2 * 6.28, tileK++ % 4, crownC, crownS, shade));
    }
  }
  const m = (gs: THREE.BufferGeometry[]) => {
    const g = mergeGeometries(gs.map((x) => (x.index ? x.toNonIndexed() : x)), false)!;
    gs.forEach((x) => x.dispose());
    return g;
  };
  return { bark: m(bark), leaves: m(cards) };
}

/**
 * Median shrubs: dense clumps of cross cards from the shrub atlas (tiles 0-1 carry red ixora
 * heads, 2-3 are plain leaf). Returns one merged geometry, world space.
 */
export function shrubClump(
  x: number,
  y: number,
  z: number,
  r: number,
  h: number,
  seed: number,
  flowers: boolean,
  yaw = 0
): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const centre = new THREE.Vector3(x, y + h * 0.3, z);
  const scale = new THREE.Vector3(r, h, r);
  const shade = (p: THREE.Vector3) => 0.45 + 0.6 * THREE.MathUtils.clamp((p.y - y) / h, 0, 1);
  const n = 5;
  for (let k = 0; k < n; k++) {
    const h1 = hash(seed + k * 3.1), h2 = hash(seed * 1.7 + k * 5.3);
    const a = yaw + (k / n) * Math.PI + h1 * 0.4;
    const base = new THREE.Vector3(x + (h2 - 0.5) * r * 0.6, y - 0.05, z + (h1 - 0.5) * r * 0.6);
    const out = new THREE.Vector3((h1 - 0.5) * 0.5, 1, (h2 - 0.5) * 0.5);
    const tile = flowers && k % 2 === 0 ? (k + Math.floor(seed)) % 2 : 2 + ((k + Math.floor(seed)) % 2);
    parts.push(leafCard(base, out, Math.max(r * 2.1, h * 1.6), a, tile, centre, scale, shade));
  }
  // a flat-ish top card so the clump closes from above
  const topOut = new THREE.Vector3(0.15, 0.25, 1).normalize();
  topOut.applyAxisAngle(new THREE.Vector3(0, 1, 0), yaw + seed);
  const tb = new THREE.Vector3(x, y + h * 0.75, z).addScaledVector(topOut, -r * 0.9);
  parts.push(leafCard(tb, topOut, r * 2.0, 0, flowers ? Math.floor(seed) % 2 : 2, centre, scale, shade));
  const g = mergeGeometries(parts.map((p) => p.toNonIndexed()), false)!;
  parts.forEach((p) => p.dispose());
  return g;
}

/**
 * Low bedding shrub for island / median beds (flowerbed_atlas: 0 pink, 1 white, 2 orange-red
 * ixora, 3 fine clipped green). `tile` 0-2 gives a flowering clump (one green card mixed in),
 * 3 a plain small-leaved green one. Same card layout as shrubClump.
 */
export function bedClump(x: number, y: number, z: number, r: number, h: number, seed: number, tile: number, yaw = 0): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const centre = new THREE.Vector3(x, y + h * 0.3, z);
  const scale = new THREE.Vector3(r, h, r);
  const shade = (p: THREE.Vector3) => 0.5 + 0.55 * THREE.MathUtils.clamp((p.y - y) / h, 0, 1);
  const n = 4;
  for (let k = 0; k < n; k++) {
    const h1 = hash(seed + k * 3.1), h2 = hash(seed * 1.7 + k * 5.3);
    const a = yaw + (k / n) * Math.PI + h1 * 0.4;
    const base = new THREE.Vector3(x + (h2 - 0.5) * r * 0.5, y - 0.04, z + (h1 - 0.5) * r * 0.5);
    const out = new THREE.Vector3((h1 - 0.5) * 0.5, 1, (h2 - 0.5) * 0.5);
    parts.push(leafCard(base, out, Math.max(r * 2.0, h * 1.7), a, tile < 3 && k === 3 ? 3 : tile, centre, scale, shade));
  }
  const topOut = new THREE.Vector3(0.15, 0.3, 1).normalize();
  topOut.applyAxisAngle(new THREE.Vector3(0, 1, 0), yaw + seed);
  const tb = new THREE.Vector3(x, y + h * 0.72, z).addScaledVector(topOut, -r * 0.85);
  parts.push(leafCard(tb, topOut, r * 1.9, 0, tile, centre, scale, shade));
  const g = mergeGeometries(parts.map((p) => p.toNonIndexed()), false)!;
  parts.forEach((p) => p.dispose());
  return g;
}

/**
 * Clipped municipal bed band (NParks style) along one kerb segment a->b: a continuous band from
 * offset o0 to o1 along the normal n, even height h, flat top with softly rounded shoulders and a
 * crisp face. Leaf cards (flowerbed_atlas `tile`) shell a dark core box so the band reads closed.
 */
export function clippedBandSeg(
  ax: number, az: number, bx: number, bz: number, nx: number, nz: number,
  o0: number, o1: number, y0: number, h: number, tile: number, seed: number
): { cards: THREE.BufferGeometry; core: THREE.BufferGeometry } | null {
  const len = Math.hypot(bx - ax, bz - az);
  if (len < 0.1 || o1 - o0 < 0.3) return null; // (shorter than one 0.26 m step: nothing to merge)
  const tx = (bx - ax) / len, tz = (bz - az) / len;
  const at = (s: number, o: number) => [ax + tx * s + nx * o, az + tz * s + nz * o] as const;
  const parts: THREE.BufferGeometry[] = [];
  const ox = (tile % 2) * 0.5, oy = 0.5 - Math.floor(tile / 2) * 0.5;
  // quad from a PlaneGeometry already placed; normal/shade per vertex
  const finish = (g: THREE.BufferGeometry, up: number) => {
    const uv = g.attributes.uv as THREE.BufferAttribute;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, ox + uv.getX(i) * 0.5, oy + uv.getY(i) * 0.5);
    const pos = g.attributes.position as THREE.BufferAttribute;
    const nor = g.attributes.normal as THREE.BufferAttribute;
    const col = new Float32Array(pos.count * 3);
    const n = new THREE.Vector3();
    for (let i = 0; i < pos.count; i++) {
      n.fromBufferAttribute(nor, i);
      n.y = Math.abs(n.y) * 1.0 + up;
      n.normalize();
      nor.setXYZ(i, n.x, n.y, n.z);
      const k = 0.62 + 0.45 * THREE.MathUtils.clamp((pos.getY(i) - y0) / h, 0, 1);
      col[i * 3] = col[i * 3 + 1] = col[i * 3 + 2] = k;
    }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    parts.push(g.index ? g.toNonIndexed() : g);
  };
  const yawN = Math.atan2(nx, nz); // plane +Z faces along n after rotateY(yawN)
  const STEP = 0.26;
  let k = 0;
  for (let s = STEP * 0.5; s < len + 0.05; s += STEP, k++) {
    const j = hash(seed + k * 1.31);
    // faces: kerb side (-n) and inner side (+n), slightly scalloped
    for (const [o, dir] of [[o0, -1], [o0 + 0.09, -1], [o1, 1], [o1 - 0.09, 1]] as const) {
      // the tile's bare stems (bottom ~30%) go below ground so the face is all leaves
      const fh = (h + 0.04) / 0.7;
      const g = new THREE.PlaneGeometry(0.6, fh);
      g.translate(0, fh * 0.2, 0);
      g.rotateY(yawN + (dir < 0 ? Math.PI : 0) + (j - 0.5) * 0.35);
      const [x, z] = at(s + (j - 0.5) * 0.08 + (o === o0 || o === o1 ? 0 : STEP * 0.5), o + dir * (0.02 + j * 0.03));
      g.translate(x, y0, z);
      finish(g, 0.15);
    }
    // top: flat cards, the outer ones tilted down for rounded shoulders
    const across = Math.max(2, Math.round((o1 - o0) / 0.3));
    for (let c = 0; c <= across; c++) {
      const jj = hash(seed * 1.7 + k * 3.3 + c * 7.1);
      const o = o0 + 0.06 + ((o1 - o0 - 0.12) * c) / across;
      const edge = c === 0 ? -1 : c === across ? 1 : 0;
      const g = new THREE.PlaneGeometry(0.72, 0.72);
      g.rotateX(-Math.PI / 2);
      g.rotateY(jj * Math.PI * 2);
      if (edge) {
        // tilt about the band tangent so the shoulder card leans out over its face
        const lean = Math.sign(-tz * nx + tx * nz) || 1;
        g.applyQuaternion(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(tx, 0, tz), edge * lean * 0.55));
      }
      const [x, z] = at(s + (jj - 0.5) * 0.1, o + edge * 0.02);
      g.translate(x, y0 + h - (edge ? 0.05 : 0) + (jj - 0.5) * 0.025, z);
      finish(g, 0.9);
    }
  }
  const cards = mergeGeometries(parts, false)!;
  parts.forEach((p) => p.dispose());
  // core stops short of the segment ends so a band's open end shows leaves, not the box
  const core = new THREE.BoxGeometry(o1 - o0 - 0.2, h - 0.06, Math.max(0.1, len - 0.3)).toNonIndexed();
  core.deleteAttribute('uv');
  core.rotateY(Math.atan2(tx, tz));
  const [cx, cz] = at(len / 2, (o0 + o1) / 2);
  core.translate(cx, y0 + (h - 0.06) / 2, cz);
  return { cards, core };
}

// ---------------------------------------------------------------- palms

let palmMats: { frond: THREE.MeshStandardMaterial; trunk: THREE.MeshStandardMaterial; shaft: THREE.MeshStandardMaterial } | null = null;
/** Shared palm materials: alpha-cut pinnate fronds, ring-scarred grey trunk, green crownshaft. */
export function palmMaterials() {
  if (palmMats) return palmMats;
  const frond = leafCardMaterial('/textures/foliage/palm_frond.png', '#d8e4c4');
  frond.customProgramCacheKey = () => 'zbLeafCard';
  const tt = tex('/textures/foliage/palm_trunk.jpg');
  tt.wrapS = tt.wrapT = THREE.RepeatWrapping;
  const trunk = new THREE.MeshStandardMaterial({ map: tt, bumpMap: tt, bumpScale: 1.5, roughness: 0.92 });
  const shaft = new THREE.MeshStandardMaterial({ color: '#6f8a45', roughness: 0.55 });
  palmMats = { frond, trunk, shaft };
  return palmMats;
}

/** One arching pinnate frond: V-folded ribbon along a drooping rachis. Local, base at origin. */
function frondGeo(len: number, width: number, yaw: number, pitch: number, droop: number, dead: boolean, crown: THREE.Vector3, crownS: THREE.Vector3): THREE.BufferGeometry {
  const N = 10;
  const pos: number[] = [], uv: number[] = [], nor: number[] = [], col: number[] = [];
  const v0 = dead ? 0.0 : 0.5, v1 = dead ? 0.5 : 1.0; // atlas rows: green on top, brown below
  const dir = new THREE.Vector3(Math.cos(yaw), 0, Math.sin(yaw));
  const side = new THREE.Vector3(-dir.z, 0, dir.x);
  const P: THREE.Vector3[] = [];
  for (let i = 0; i <= N; i++) {
    const t = i / N;
    // rachis rises at `pitch`, then gravity bends it down (more for old fronds)
    const a = pitch - droop * t * t * 1.6;
    const prev = P[i - 1] ?? new THREE.Vector3();
    if (i === 0) P.push(new THREE.Vector3());
    else P.push(prev.clone().add(dir.clone().multiplyScalar(Math.cos(a) * len / N)).add(new THREE.Vector3(0, Math.sin(a) * len / N, 0)));
  }
  const fold = dead ? 0.55 : 0.32; // leaflets hang down either side of the rachis
  const n = new THREE.Vector3();
  for (let i = 0; i < N; i++) {
    for (const s of [-1, 1]) {
      const quad: [THREE.Vector3, number, number][] = [];
      for (const k of [i, i + 1]) {
        const t = k / N;
        const w = width * (0.35 + 0.65 * Math.sin(Math.PI * Math.min(1, t * 1.15)));
        const edge = P[k].clone().addScaledVector(side, s * w * Math.cos(fold)).add(new THREE.Vector3(0, -w * Math.sin(fold), 0));
        quad.push([P[k], t, 0.5], [edge, t, s > 0 ? 1 : 0]);
      }
      // two triangles: rachis_i, edge_i, edge_i+1 / rachis_i, edge_i+1, rachis_i+1
      for (const idx of [0, 1, 3, 0, 3, 2]) {
        const [p, u, vv] = quad[idx];
        pos.push(p.x, p.y, p.z);
        uv.push(u, v0 + (v1 - v0) * (1 - vv));
        n.copy(p).sub(crown).divide(crownS);
        n.y = n.y * 1.3 + 0.5;
        n.normalize();
        nor.push(n.x, n.y, n.z);
        const sh = dead ? 0.7 : 0.55 + 0.45 * THREE.MathUtils.clamp(0.5 + p.y / 1.5, 0, 1);
        col.push(sh, sh, sh);
      }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  return g;
}

export interface PalmGeo {
  trunk: THREE.BufferGeometry;
  shaft: THREE.BufferGeometry;
  fronds: THREE.BufferGeometry;
}

/**
 * Manila / foxtail-type palm (as at Maxwell Food Centre and along Chinatown's planters): slim,
 * slightly curved grey trunk with ring scars, smooth green crownshaft, 16–18 arching fronds and a
 * couple of drooping brown old ones. Local space, base at origin, height `h` to the crown.
 */
export function buildPalm(seed: number, h: number, o: { trunk?: number; fronds?: number; frondLen?: number } = {}): PalmGeo {
  const tk = o.trunk ?? 1, fl = o.frondLen ?? 1;
  const lean = new THREE.Vector3((hash(seed) - 0.5) * 0.6, 0, (hash(seed + 1) - 0.5) * 0.6);
  const top = new THREE.Vector3(lean.x, h, lean.z);
  const mid = new THREE.Vector3(lean.x * 0.2, h * 0.5, lean.z * 0.2);
  const trunk = taperedTube([new THREE.Vector3(0, 0, 0), mid, top], 0.23 * tk, 0.16 * tk, o.fronds ? 3 : 8, o.fronds ? 6 : 10);
  // swollen base
  const foot = new THREE.CylinderGeometry(0.23 * tk, 0.31 * tk, 0.35, 10, 1, true);
  foot.translate(0, 0.17, 0);
  const trunkG = mergeGeometries([trunk.index ? trunk.toNonIndexed() : trunk, foot.toNonIndexed()], false)!;
  // royal / cabbage palms (thick trunk) carry a long smooth green crownshaft
  const shaftH = (0.9 + hash(seed + 2) * 0.3) * (tk > 1.2 ? 1.8 : 1);
  const shaft = new THREE.CylinderGeometry(0.15 * tk, 0.2 * tk, shaftH, 10);
  shaft.translate(top.x, h + shaftH / 2, top.z);
  const crown = new THREE.Vector3(top.x, h + shaftH, top.z);
  const crownS = new THREE.Vector3(2.4, 1.2, 2.4);
  const fronds: THREE.BufferGeometry[] = [];
  const nF = o.fronds ?? 19 + Math.floor(hash(seed + 3) * 3);
  for (let i = 0; i < nF; i++) {
    const h1 = hash(seed * 7 + i * 1.3), h2 = hash(seed * 3 + i * 2.7);
    const yaw = i * 2.39996 + h1 * 0.3;
    // younger fronds near the spear point upward, older ones spread and arch over
    const age = i / nF;
    const pitch = 1.25 - age * 1.0 + (h2 - 0.5) * 0.2;
    const g = frondGeo((2.7 + h1 * 0.8) * fl, 0.78 * Math.sqrt(fl) * (o.fronds ? 1.25 : 1), yaw, pitch, 0.6 + age * 0.9, false, crown, crownS);
    g.translate(crown.x, crown.y - age * 0.25, crown.z);
    fronds.push(g);
  }
  for (let i = 0; i < 2; i++) {
    const g = frondGeo(2.0, 0.5, seed + i * 3.1, -0.6, 1.0, true, crown, crownS);
    g.translate(crown.x, crown.y - 0.35, crown.z);
    fronds.push(g);
  }
  // the spear: a tight unopened leaf at the very top
  const spear = new THREE.ConeGeometry(0.05, 0.9, 6);
  spear.translate(crown.x, crown.y + 0.45, crown.z);
  const shaftG = mergeGeometries([shaft.toNonIndexed(), spear.toNonIndexed()], false)!;
  return { trunk: trunkG, shaft: shaftG, fronds: mergeGeometries(fronds, false)! };
}

/** Instanced palms at world positions (x, z, height scale), base at y. */
export function addPalms(scene: THREE.Scene | THREE.Object3D, spots: [number, number, number][], y = 0.12, name = 'palms') {
  if (!spots.length) return;
  const m = palmMaterials();
  const variants = [buildPalm(5, 5.2), buildPalm(11, 6.0), buildPalm(17, 4.6)];
  const mat4 = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  for (let v = 0; v < variants.length; v++) {
    const list = spots.filter((_, i) => i % variants.length === v);
    if (!list.length) continue;
    for (const [g, mm] of [
      [variants[v].trunk, m.trunk],
      [variants[v].shaft, m.shaft],
      [variants[v].fronds, m.frond],
    ] as [THREE.BufferGeometry, THREE.Material][]) {
      const im = new THREE.InstancedMesh(g, mm, list.length);
      list.forEach(([x, z, s], i) => {
        q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), hash(x * 3.1 + z) * 6.28);
        im.setMatrixAt(i, mat4.compose(new THREE.Vector3(x, y, z), q, new THREE.Vector3(s, s, s)));
      });
      im.castShadow = true;
      im.receiveShadow = true;
      im.computeBoundingSphere();
      im.name = name;
      scene.add(im);
    }
  }
}

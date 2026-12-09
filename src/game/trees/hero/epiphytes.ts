import * as THREE from 'three';
import { addFade } from './fade';
import { rng } from './rng';
import { NodeKind, type Skeleton } from './grow';
import type { WindNodes } from './barkMesh';
import { addWind, windDepth } from './wind';
import type { HeroSpecies } from './types';

// Bird's-nest ferns (Asplenium nidus), the commonest epiphyte on Singapore's wayside trees: they
// sit in the forks at the base of big limbs (NParks Biodiversity, NLB Infopedia; REFS.md). Each is
// a rosette of 12-24 undivided strap fronds, 0.4-1.0 m long and 6-12 cm wide, glossy apple green
// with a dark midrib, arching up and out of a nest of trapped humus. Geometry with vertex colours,
// in the tree's frame, swaying with its limb.

export interface EpiphyteData {
  position: Float32Array;
  normal: Float32Array;
  color: Float32Array;
  windA: Float32Array;
  index: Uint32Array;
  count: number;
}

export function epiphyteData(sk: Skeleton, sp: HeroSpecies, seed: number, wind: WindNodes): EpiphyteData {
  const r = rng(seed * 9.1 + 77);
  // candidate forks: woody nodes with two or more woody children, thick enough to hold a nest
  const forks: number[] = [];
  for (let i = 1; i < sk.n; i++) {
    if (sk.kind[i] === NodeKind.Shoot) continue;
    const woody = sk.children[i].filter((c) => sk.kind[c] !== NodeKind.Shoot);
    if (woody.length < 2 || sk.radius[i] < 0.09) continue;
    const y = sk.pos[i * 3 + 1];
    if (y < 2.5 || y > sk.crownBase + (sk.height - sk.crownBase) * 0.45) continue;
    forks.push(i);
  }
  const want = r.int(sp.epiphytes.birdsNest[1] - sp.epiphytes.birdsNest[0] + 1) + sp.epiphytes.birdsNest[0];
  // the biggest crotches first (where humus and water collect), then at random
  forks.sort((a, b) => sk.radius[b] - sk.radius[a]);
  forks.splice(Math.max(6, want * 2));
  const P: number[] = [], N: number[] = [], C: number[] = [], W: number[] = [], I: number[] = [];
  const green = new THREE.Color('#5f9a2c'), pale = new THREE.Color('#8fbf45'), mid = new THREE.Color('#2b2416'), brown = new THREE.Color('#3a2c1c'), tip = new THREE.Color('#8a7a3a');
  const used: number[] = [];
  for (let f = 0; f < want && forks.length; f++) {
    const i = forks.splice(f === 0 ? 0 : r.int(forks.length), 1)[0];
    if (used.some((u) => Math.hypot(sk.pos[u * 3] - sk.pos[i * 3], sk.pos[u * 3 + 1] - sk.pos[i * 3 + 1], sk.pos[u * 3 + 2] - sk.pos[i * 3 + 2]) < 2)) continue;
    used.push(i);
    const c = new THREE.Vector3(sk.pos[i * 3], sk.pos[i * 3 + 1] + sk.radius[i] * 0.6, sk.pos[i * 3 + 2]);
    const wa = [wind.a[i * 4], wind.a[i * 4 + 1], wind.a[i * 4 + 2], wind.a[i * 4 + 3]];
    const size = r.range(0.55, 1.0);
    // the nest: a squat dark dome of humus and old frond bases
    {
      const base = P.length / 3;
      const rr = 0.18 * size + sk.radius[i] * 0.4;
      const seg = 10;
      P.push(c.x, c.y + rr * 0.55, c.z);
      N.push(0, 1, 0);
      C.push(brown.r, brown.g, brown.b);
      W.push(...wa);
      for (let k = 0; k <= seg; k++) {
        const a = (k / seg) * Math.PI * 2;
        P.push(c.x + Math.cos(a) * rr, c.y - rr * 0.25, c.z + Math.sin(a) * rr);
        N.push(Math.cos(a) * 0.7, 0.7, Math.sin(a) * 0.7);
        C.push(brown.r * 0.8, brown.g * 0.8, brown.b * 0.8);
        W.push(...wa);
      }
      for (let k = 1; k <= seg; k++) I.push(base, base + k + 1, base + k);
    }
    const nF = 12 + r.int(13);
    for (let k = 0; k < nF; k++) {
      const az = (k / nF) * Math.PI * 2 + r.gauss() * 0.15;
      const len = r.range(0.45, 1.0) * size;
      const wid = r.range(0.08, 0.15) * size;
      const rise = r.range(1.0, 1.35); // initial angle above horizontal: a basket, not a skirt
      const out = new THREE.Vector3(Math.cos(az), 0, Math.sin(az));
      const side = new THREE.Vector3(-Math.sin(az), 0, Math.cos(az));
      const segs = 8;
      const base = P.length / 3;
      const young = r.next() < 0.15; // a few young fronds still upright and paler
      for (let s = 0; s <= segs; s++) {
        const t = s / segs;
        // the frond arches: rises, then bends out and over
        const ang = (young ? rise + 0.2 : rise) - t * t * (young ? 0.4 : 1.25);
        const d = out.clone().multiplyScalar(Math.cos(ang)).add(new THREE.Vector3(0, Math.sin(ang), 0));
        const p = c.clone().addScaledVector(out, 0.05 + t * len * 0.15).addScaledVector(d, t * len * 0.85).add(new THREE.Vector3(0, 0.02, 0));
        // strap outline: narrow at the base, widest past the middle, a pointed tip
        const w = wid * Math.sin(Math.PI * Math.min(1, 0.08 + t * 0.95)) ** 0.6 * (t > 0.9 ? (1 - t) / 0.1 : 1);
        const n = new THREE.Vector3().crossVectors(side, d).normalize();
        if (n.y < 0) n.negate();
        // a shallow trough along the midrib
        for (const x of [-1, 0, 1]) {
          const q = p.clone().addScaledVector(side, (x * w) / 2).add(new THREE.Vector3(0, Math.abs(x) * w * 0.12, 0));
          P.push(q.x, q.y, q.z);
          const nn = n.clone().addScaledVector(side, -x * 0.35).normalize();
          N.push(nn.x, nn.y, nn.z);
          const col = x === 0 ? mid.clone().lerp(green, 0.35) : (young ? pale : green).clone().lerp(pale, t * 0.4);
          if (x !== 0 && t > 0.85 && r.next() < 0.3) col.lerp(tip, 0.6); // browned tips
          C.push(col.r, col.g, col.b);
          W.push(wa[0], wa[1], wa[2], wa[3] + t * len);
        }
      }
      for (let s = 0; s < segs; s++)
        for (let x = 0; x < 2; x++) {
          const a = base + s * 3 + x;
          I.push(a, a + 3, a + 1, a + 1, a + 3, a + 4);
        }
    }
  }
  return { position: new Float32Array(P), normal: new Float32Array(N), color: new Float32Array(C), windA: new Float32Array(W), index: new Uint32Array(I), count: used.length };
}

export function epiphyteGeometry(d: EpiphyteData) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(d.position, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(d.normal, 3));
  g.setAttribute('color', new THREE.BufferAttribute(d.color, 3));
  g.setAttribute('windA', new THREE.BufferAttribute(d.windA, 4));
  g.setIndex(new THREE.BufferAttribute(d.index, 1));
  g.computeBoundingSphere();
  return g;
}

/** fern material for the instanced levels (dither fade per instance) */
export function epiphyteMaterial(treeH: { value: number }) {
  const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.38, side: THREE.DoubleSide });
  addWind(material, treeH);
  addFade(material, 'attr');
  const depth = windDepth(treeH, false);
  addFade(depth, 'attr');
  return { material, depth };
}

const mats = new Map<string, { material: THREE.Material; depth: THREE.Material }>();
export function epiphyteMesh(d: EpiphyteData, treeH: { value: number }) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(d.position, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(d.normal, 3));
  g.setAttribute('color', new THREE.BufferAttribute(d.color, 3));
  g.setAttribute('windA', new THREE.BufferAttribute(d.windA, 4));
  g.setIndex(new THREE.BufferAttribute(d.index, 1));
  g.computeBoundingSphere();
  let m = mats.get('fern');
  if (!m) {
    // glossy fronds, light through them when back-lit is skipped: they are thick and leathery
    const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.38, side: THREE.DoubleSide });
    addWind(material, treeH);
    m = { material, depth: windDepth(treeH, false) };
    mats.set('fern', m);
  }
  const mesh = new THREE.Mesh(g, m.material);
  mesh.customDepthMaterial = m.depth;
  mesh.castShadow = mesh.receiveShadow = true;
  mesh.name = 'heroEpiphytes';
  return mesh;
}

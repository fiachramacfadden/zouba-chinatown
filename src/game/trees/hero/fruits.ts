import * as THREE from 'three';
import { rng } from './rng';
import { NodeKind, type Skeleton } from './grow';
import type { WindNodes } from './barkMesh';
import { addWind, windDepth } from './wind';
import type { HeroSpecies } from './types';

// Fruit and flowers, from the species' season data, instanced at shoot tips and swinging with
// their shoot (the leaf wind path: windA per instance, a flutter of their own).
//  - angsana: flat round pods with a papery wing all round, 3-5 cm, hanging in loose clusters;
//    flowers small (15 mm), yellow, in panicles through the crown on its one flowering day;
//  - yellow flame: flat winged pods 5-10 x 2.5 cm, red, copper, then dark brown, in hanging
//    clusters that stay on the tree; flowers 25-40 mm in erect panicles above the leaves.
// Geometry only (vertex colours): no textures.

function podGeometry(sp: HeroSpecies) {
  const round = sp.id === 'angsana';
  const f = sp.season.fruit!;
  const L = f.size, W = round ? f.size : f.size * 0.32;
  // a lens with a thicker seed body in the middle: a 12-gon fan, centre raised
  const pos: number[] = [0, 0.0, -L / 2 - 0.012];
  const col: number[] = [0.5, 0.4, 0.3];
  const N = 14;
  const g = new THREE.BufferGeometry();
  const P: number[] = [], C: number[] = [], I: number[] = [], WB: number[] = [];
  // stalk point at z=0, pod hangs along -z (instance rotates it); centre at -L/2 - stalk
  const cz = -L / 2 - 0.015;
  P.push(0, round ? 0.004 : 0.003, cz);
  C.push(0.75, 0.75, 0.75);
  WB.push(0, 0.03, 0, 0);
  for (let i = 0; i <= N; i++) {
    const a = (i / N) * Math.PI * 2;
    P.push(Math.cos(a) * W / 2, 0, cz + Math.sin(a) * L / 2);
    C.push(1, 1, 1);
    WB.push(0, 0.03 + Math.abs(Math.sin(a)) * L * 0.5, 0, 0);
  }
  for (let i = 1; i <= N; i++) I.push(0, i, i + 1);
  // the stalk: a thin sliver
  const s0 = P.length / 3;
  P.push(-0.0012, 0, 0, 0.0012, 0, 0, 0, 0, cz + L / 2 * 0.8);
  C.push(0.6, 0.6, 0.6, 0.6, 0.6, 0.6, 0.6, 0.6, 0.6);
  WB.push(0, 0, 0, 0, 0, 0, 0, 0, 0, 0.02, 0, 0);
  I.push(s0, s0 + 2, s0 + 1);
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3));
  g.setAttribute('windB', new THREE.Float32BufferAttribute(WB, 4));
  g.setIndex(I);
  g.computeVertexNormals();
  void pos;
  void col;
  return g;
}

function flowerGeometry(sp: HeroSpecies) {
  // five spreading petals round a centre (a star of 5 crinkled quads), facing +y
  const s = sp.season.flower!.size / 2;
  const P: number[] = [], C: number[] = [], I: number[] = [], WB: number[] = [];
  P.push(0, 0.002, 0);
  C.push(1.1, 0.75, 0.2);
  WB.push(0, 0.02, 0, 0);
  for (let k = 0; k < 5; k++) {
    const a = (k / 5) * Math.PI * 2;
    const b = s * 0.42;
    const base = P.length / 3;
    for (const [r, da, y] of [[s * 0.25, -0.35, 0.001], [s, -0.28, 0.003], [s * 1.05, 0, 0.004], [s, 0.28, 0.003], [s * 0.25, 0.35, 0.001]] as [number, number, number][]) {
      P.push(Math.cos(a + da) * r, y, Math.sin(a + da) * r);
      C.push(1, 1, 1);
      WB.push(0, 0.03, 0, 0);
    }
    for (let j = 0; j < 4; j++) I.push(0, base + j + 1, base + j);
    void b;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3));
  g.setAttribute('windB', new THREE.Float32BufferAttribute(WB, 4));
  g.setIndex(I);
  g.computeVertexNormals();
  return g;
}

export function buildFruits(sk: Skeleton, sp: HeroSpecies, seed: number, wind: WindNodes, treeH: { value: number }, o: { flowering: boolean; density?: number }) {
  const out = new THREE.Group();
  const r = rng(seed * 5.9 + 41);
  const up = new THREE.Vector3(0, 1, 0);
  const tips: { p: THREE.Vector3; d: THREE.Vector3; n: number }[] = [];
  for (let i = 1; i < sk.n; i++) if (sk.kind[i] === NodeKind.Shoot && !sk.children[i].length) {
    const p = sk.parent[i];
    tips.push({ p: new THREE.Vector3(sk.pos[i * 3], sk.pos[i * 3 + 1], sk.pos[i * 3 + 2]), d: new THREE.Vector3(sk.pos[i * 3] - sk.pos[p * 3], sk.pos[i * 3 + 1] - sk.pos[p * 3 + 1], sk.pos[i * 3 + 2] - sk.pos[p * 3 + 2]).normalize(), n: i });
  }
  const make = (geo: THREE.BufferGeometry, perTip: number, colour: (k: number) => THREE.Color, place: (t: (typeof tips)[number], k: number) => THREE.Matrix4, name: string, rough: number) => {
    const ms: THREE.Matrix4[] = [], cs: THREE.Color[] = [], ws: number[] = [];
    for (const t of tips) {
      let n = Math.floor(perTip * (o.density ?? 1) + r.next());
      if (name === 'heroFruit' && r.next() > 0.6) n = 0; // pod clusters on some tips only
      for (let k = 0; k < n * 3; k++) {
        ms.push(place(t, k));
        cs.push(colour(k));
        ws.push(wind.a[t.n * 4], wind.a[t.n * 4 + 1], wind.a[t.n * 4 + 2], wind.a[t.n * 4 + 3]);
      }
    }
    if (!ms.length) return;
    const g = geo.clone();
    g.setAttribute('windA', new THREE.InstancedBufferAttribute(new Float32Array(ws), 4));
    const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: rough, side: THREE.DoubleSide });
    addWind(mat, treeH, true);
    const im = new THREE.InstancedMesh(g, mat, ms.length);
    ms.forEach((m, i) => { im.setMatrixAt(i, m); im.setColorAt(i, cs[i]); });
    im.customDepthMaterial = windDepth(treeH, true);
    im.castShadow = im.receiveShadow = true;
    im.frustumCulled = false;
    im.name = name;
    out.add(im);
  };
  const F = sp.season.fruit;
  if (F) {
    const base = new THREE.Color(F.colour);
    const ageCols = sp.id === 'yellowFlame' ? [new THREE.Color('#9b3b1c'), new THREE.Color('#a8622e'), new THREE.Color('#5a3524'), new THREE.Color('#3e2a20')] : [new THREE.Color('#a39a7a'), new THREE.Color('#8f866a'), new THREE.Color('#b3ab8e')];
    make(podGeometry(sp), F.perTip ?? F.perShoot / 3, () => r.pick(ageCols).clone().lerp(base, 0.2).multiplyScalar(0.85 + r.next() * 0.3), (t) => {
      // hang from the tip on short stalks, a little spread, the flat side turned at random
      const p = t.p.clone().add(new THREE.Vector3(r.gauss() * 0.05, -r.next() * 0.06, r.gauss() * 0.05));
      const down = new THREE.Vector3(r.gauss() * 0.3, -1, r.gauss() * 0.3).normalize();
      const side = new THREE.Vector3().crossVectors(down, up).normalize();
      side.applyAxisAngle(down, r.next() * 6.28);
      const y = new THREE.Vector3().crossVectors(down.clone().negate(), side).normalize();
      // geometry: pod along -z, face +y -> basis x=side, y=y, z=-down
      return new THREE.Matrix4().makeBasis(side, y, down.clone().negate()).setPosition(p);
    }, 'heroFruit', 0.75);
  }
  const Fl = sp.season.flower;
  if (Fl && o.flowering) {
    // panicles stand at the ends of the outer branches (where the shoots start), on the crown's
    // upper and outer side
    const bases: (typeof tips)[number][] = [];
    for (let i = 1; i < sk.n; i++) {
      if (sk.kind[i] === NodeKind.Shoot || !sk.children[i].some((c) => sk.kind[c] === NodeKind.Shoot)) continue;
      const p = new THREE.Vector3(sk.pos[i * 3], sk.pos[i * 3 + 1], sk.pos[i * 3 + 2]);
      if (p.y < sk.crownBase + (sk.height - sk.crownBase) * 0.3) continue;
      const q = sk.parent[i];
      bases.push({ p, d: p.clone().sub(new THREE.Vector3(sk.pos[q * 3], sk.pos[q * 3 + 1], sk.pos[q * 3 + 2])).normalize(), n: i });
    }
    tips.splice(0, tips.length, ...bases);
    const c0 = new THREE.Color(Fl.colour);
    const erect = sp.id === 'yellowFlame';
    make(flowerGeometry(sp), Fl.perShoot * 2.2, () => c0.clone().multiplyScalar(0.9 + r.next() * 0.2), (t, k) => {
      // panicle: flowers along a stalk from the tip, erect (yellow flame) or arching (angsana)
      const along = erect ? up.clone().add(t.d.clone().multiplyScalar(0.3)).normalize() : t.d.clone().add(new THREE.Vector3(0, -0.4, 0)).normalize();
      const p = t.p.clone().addScaledVector(along, (erect ? 0.16 : 0.05) + (k % 14) * (erect ? 0.024 : 0.02)).add(new THREE.Vector3(r.gauss() * 0.05, r.gauss() * 0.02, r.gauss() * 0.05));
      const face = new THREE.Vector3(r.gauss() * 0.5, 1, r.gauss() * 0.5).normalize();
      const x = new THREE.Vector3(1, 0, 0).cross(face).normalize();
      const z = new THREE.Vector3().crossVectors(x, face).normalize();
      return new THREE.Matrix4().makeBasis(x, face, z).setPosition(p);
    }, 'heroFlowers', 0.6);
  }
  return out;
}

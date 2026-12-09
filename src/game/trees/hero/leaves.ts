import * as THREE from 'three';
import { rng, type Rng } from './rng';
import { NodeKind, type Skeleton } from './grow';
import type { WindNodes } from './barkMesh';
import type { HeroSpecies } from './types';

// Leaves as real compound leaves. A few prototype leaves are modelled per species (rachis, alternate
// leaflets on short stalks, each leaflet a folded and arched blade cut by the atlas outline), then
// instanced along every leafy shoot: spiral phyllotaxis, petioles angled out from the shoot, the
// leaf hanging under its own weight and turned to the light. Each instance carries its shoot's
// wind hierarchy, a colour (young flush at shoot tips, older darker leaves, a few yellowing) and
// the crown occlusion computed from the leaf-area density around it.

export interface LeafProtoOpts {
  /** blade rows along each leaflet: 3 for the hero, 2 near */
  rows: number;
}

/** atlas cell for a leaflet: mostly healthy cells 0-4, some chewed, ageing, dusty */
function pickCell(r: Rng) {
  const x = r.next();
  if (x < 0.06) return 5;
  if (x < 0.1) return 6;
  if (x < 0.2) return 7;
  return r.int(5);
}

/** uv of a point on a leaflet in its atlas cell: t along (0 base..1 tip), x across (-1..1) */
function cellUv(cell: number, t: number, x: number): [number, number] {
  const cx = cell % 4, cy = Math.floor(cell / 4);
  const tt = 0.03 + t * 0.94;
  const u = (cx + 0.5 + x * 0.5) / 4;
  const py = cy * 0.5 + (1 - tt) * 0.5; // image y (0 top)
  return [u, 1 - py];
}

export function buildLeafProto(sp: HeroSpecies, seed: number, o: LeafProtoOpts): THREE.BufferGeometry {
  const r = rng(seed * 13.7 + 5);
  const L = sp.leaf;
  const pos: number[] = [], nor: number[] = [], uv: number[] = [], wb: number[] = [], idx: number[] = [];
  const bi = L.kind === 'bipinnate';
  // pinnate: leaflets, an odd count with a terminal one (imparipinnate); bipinnate: the units are
  // pinnae in opposite pairs, no terminal (paripinnate), each pinna a baked strip of leaflets
  let nLeaflets = bi ? r.int(L.pinnae[1] - L.pinnae[0] + 1) + L.pinnae[0] : r.int(L.leaflets[1] - L.leaflets[0] + 1) + L.leaflets[0];
  if (bi) nLeaflets += nLeaflets % 2;
  else if (nLeaflets % 2 === 0) nLeaflets++;
  nLeaflets = Math.min(bi ? L.pinnae[1] : L.leaflets[1], nLeaflets);
  const rach = r.range(L.rachis[0], L.rachis[1]);
  const sag = L.hang * 0.25;
  // rachis curve: z forward, sagging in y
  const rachisAt = (t: number) => new THREE.Vector3(0, -sag * rach * t * t, rach * t);
  const tanAt = (t: number) => new THREE.Vector3(0, -2 * sag * rach * t, rach).normalize();
  // rachis strip, coloured from the midrib base of cell 0
  {
    const segs = 4;
    const w = 0.0016;
    const base = pos.length / 3;
    for (let i = 0; i <= segs; i++) {
      const t = i / segs;
      const p = rachisAt(t);
      const ww = w * (1.3 - 0.6 * t);
      pos.push(p.x - ww, p.y + 0.0006, p.z, p.x + ww, p.y + 0.0006, p.z);
      nor.push(0, 1, 0, 0, 1, 0);
      const [u, v] = cellUv(0, 0.02, 0);
      uv.push(u, v, u, v);
      wb.push(0, rach * t, 0, 0, 0, rach * t, 0, 0);
    }
    for (let i = 0; i < segs; i++) {
      const a = base + i * 2;
      idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3);
    }
  }
  const nSide = bi ? nLeaflets : nLeaflets - 1;
  const pairs = nSide / 2;
  const leafletList: { t: number; side: number; size: number }[] = [];
  for (let i = 0; i < nSide; i++) {
    // alternate along the rachis (angsana leaflets are mostly alternate), from just above the petiole
    const t = (L.petiole / rach) + (1 - L.petiole / rach) * (L.alternate ? (i + 0.5) / nSide : (Math.floor(i / 2) + 0.5) / pairs) * (bi ? 0.97 : 0.92);
    const side = i % 2 === 0 ? 1 : -1;
    // pinnae are longest mid-leaf; pinnate leaflets grow toward the tip
    const size = bi ? 0.75 + 0.25 * Math.sin(Math.PI * Math.min(1, t * 1.1)) : 0.72 + 0.28 * Math.min(1, t * 1.3);
    leafletList.push({ t, side, size });
  }
  if (!bi) leafletList.push({ t: 1, side: 0, size: 1.0 });
  for (const lf of leafletList) {
    const cell = pickCell(r);
    const len = r.range(L.leafletLength[0], L.leafletLength[1]) * lf.size;
    const wid = len * 0.5; // the atlas cell's aspect: the outline (or the pinna's leaflets) sets the true width
    const p0 = rachisAt(lf.t);
    const tan = tanAt(lf.t);
    // leaflet axis: out from the rachis at 50-75 degrees, forward for the terminal one
    const ang = lf.side === 0 ? r.gauss() * 0.08 : lf.side * (bi ? r.range(1.1, 1.35) : r.range(0.9, 1.25));
    const up = new THREE.Vector3(0, 1, 0);
    const lat = new THREE.Vector3().crossVectors(up, tan).normalize(); // +x side
    let ax = tan.clone().multiplyScalar(Math.cos(ang)).addScaledVector(lat, -Math.sin(ang)).normalize();
    // leaflets droop a little below the rachis plane and their tips recurve
    ax.y -= r.range(0.05, 0.3);
    ax.normalize();
    const nrm = up.clone().addScaledVector(ax, -up.dot(ax)).normalize();
    // twist about the axis so not every blade is flat to the sky
    nrm.applyAxisAngle(ax, r.gauss() * 0.25);
    const bx = new THREE.Vector3().crossVectors(nrm, ax).normalize();
    // petiolule: a short stalk
    const st = 0.004;
    const b0 = p0.clone().addScaledVector(ax, st);
    const fold = r.range(0.08, 0.22); // V-fold of the halves (rad-ish)
    const arch = r.range(0.04, 0.1);
    const rows = o.rows;
    const base = pos.length / 3;
    const dist = rach * lf.t;
    for (let i = 0; i < rows; i++) {
      const t = i / (rows - 1);
      for (let j = 0; j < 3; j++) {
        const x = j - 1;
        // arch: the blade rises then the tip bends down; fold: the halves rise from the midrib
        const y = arch * len * Math.sin(Math.PI * t * 0.9) - arch * len * 0.6 * t * t + Math.abs(x) * fold * wid * 0.5;
        const p = b0.clone().addScaledVector(ax, t * len).addScaledVector(bx, x * wid * 0.5).addScaledVector(nrm, y);
        pos.push(p.x, p.y, p.z);
        // shading normals curve across the blade (and along it toward the tip) so a flat
        // leaflet takes a highlight that falls off, not one sheet of glare
        const sn = nrm.clone().addScaledVector(bx, -x * 0.45).addScaledVector(ax, (t - 0.4) * 0.3).normalize();
        nor.push(sn.x, sn.y, sn.z);
        const [u, v] = cellUv(cell, t, x);
        uv.push(u, v);
        wb.push(r.next() * 6.28, dist + t * len * 0.8, 0, 0);
      }
    }
    for (let i = 0; i < rows - 1; i++)
      for (let j = 0; j < 2; j++) {
        const a = base + i * 3 + j;
        idx.push(a, a + 3, a + 1, a + 1, a + 3, a + 4);
      }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setAttribute('windB', new THREE.Float32BufferAttribute(wb, 4));
  g.setIndex(idx);
  g.computeBoundingSphere();
  g.userData.leaflets = nLeaflets;
  g.userData.area = leafletList.length * ((L.leafletLength[0] + L.leafletLength[1]) / 2) * ((L.leafletWidth[0] + L.leafletWidth[1]) / 2) * 0.65;
  return g;
}

export interface LeafInstances {
  /** per prototype: matrices, wind, colour, occlusion */
  sets: { matrices: Float32Array; wind: Float32Array; color: Float32Array; ao: Float32Array; count: number }[];
  total: number;
  /** leaf centres (tree space) for the occlusion grid */
  centres: Float32Array;
}

/** places leaf instances along every leafy shoot */
export function placeLeaves(sk: Skeleton, sp: HeroSpecies, seed: number, wind: WindNodes, protos: number, density = 1): LeafInstances {
  const r = rng(seed * 31.1 + 2);
  const L = sp.leaf;
  const lists: { m: number[]; w: number[]; c: number[] }[] = [];
  for (let i = 0; i < protos; i++) lists.push({ m: [], w: [], c: [] });
  const centres: number[] = [];
  const m4 = new THREE.Matrix4();
  const P = (i: number) => new THREE.Vector3(sk.pos[i * 3], sk.pos[i * 3 + 1], sk.pos[i * 3 + 2]);
  const flush = new THREE.Color(L.flush), up_ = new THREE.Color(L.upper), up = new THREE.Vector3(0, 1, 0);
  // walk each shoot from its first node
  for (let i = 1; i < sk.n; i++) {
    if (sk.kind[i] !== NodeKind.Shoot || sk.kind[sk.parent[i]] === NodeKind.Shoot) continue;
    const chain: number[] = [sk.parent[i], i];
    let j = i;
    while (sk.children[j].length === 1 && sk.kind[sk.children[j][0]] === NodeKind.Shoot) {
      j = sk.children[j][0];
      chain.push(j);
    }
    const pts = chain.map(P);
    let len = 0;
    const cum = [0];
    for (let k = 1; k < pts.length; k++) cum.push((len += pts[k].distanceTo(pts[k - 1])));
    const nLeaves = Math.max(1, Math.round(len * L.perMetre * density * r.range(0.8, 1.2)));
    let phy = r.next() * 6.28;
    for (let q = 0; q < nLeaves; q++) {
      // leaves on the outer two thirds, crowding toward the tip
      const f = 0.3 + 0.7 * Math.pow((q + r.next() * 0.6) / nLeaves, 0.8);
      const s = f * len;
      let k = 1;
      while (k < cum.length - 1 && cum[k] < s) k++;
      const tseg = (s - cum[k - 1]) / Math.max(1e-6, cum[k] - cum[k - 1]);
      const at = pts[k - 1].clone().lerp(pts[k], tseg);
      const dir = pts[k].clone().sub(pts[k - 1]).normalize();
      // phyllotaxis 2/5: successive leaves 144 degrees round the shoot
      phy += 2.513 + r.gauss() * 0.2;
      const a1 = Math.abs(dir.y) < 0.95 ? new THREE.Vector3().crossVectors(dir, up).normalize() : new THREE.Vector3(1, 0, 0);
      const a2 = new THREE.Vector3().crossVectors(dir, a1).normalize();
      const radial = a1.clone().multiplyScalar(Math.cos(phy)).addScaledVector(a2, Math.sin(phy));
      // petiole out from the shoot at ~55 degrees, then the leaf droops and spreads toward the light
      let d = dir.clone().multiplyScalar(0.55).addScaledVector(radial, 0.85).normalize();
      d.y -= L.hang * r.range(0.5, 1.1);
      // leaves avoid pointing back into the crown: bias outward from the trunk
      const out = new THREE.Vector3(at.x, 0, at.z).normalize().multiplyScalar(0.35);
      d.add(out).normalize();
      // leaf face toward the sky (and a little outward), perpendicular to the rachis
      const face = up.clone().addScaledVector(out, 0.8).addScaledVector(d, -up.clone().addScaledVector(out, 0.8).dot(d)).normalize();
      face.applyAxisAngle(d, r.gauss() * 0.3);
      const xAx = new THREE.Vector3().crossVectors(face, d).normalize();
      const scale = r.range(0.85, 1.15);
      m4.makeBasis(xAx.multiplyScalar(scale), face.clone().multiplyScalar(scale), d.clone().multiplyScalar(scale));
      m4.setPosition(at);
      const pi = r.int(protos);
      const l = lists[pi];
      for (let e = 0; e < 16; e++) l.m.push(m4.elements[e]);
      // wind: the shoot's base node hierarchy (shoot nodes carry their parent branch's values)
      const wn = chain[Math.min(chain.length - 1, k)];
      l.w.push(wind.a[wn * 4], wind.a[wn * 4 + 1], wind.a[wn * 4 + 2], wind.a[wn * 4 + 3]);
      // colour: flush at the tips, older and darker toward the base, some yellowing
      const c = new THREE.Color(1, 1, 1);
      const tip = f > 0.85 && r.next() < 0.2;
      // the flush colour relative to the mature upper side (instance colour multiplies the atlas)
      if (tip) c.setRGB(1 + (flush.r / up_.r - 1) * 0.3, 1 + (flush.g / up_.g - 1) * 0.3, 1 + (flush.b / up_.b - 1) * 0.3);
      else c.multiplyScalar(0.82 + 0.3 * f + r.gauss() * 0.05);
      if (!tip && r.next() < 0.012) c.setRGB(1.5, 1.35, 0.65);
      l.c.push(c.r, c.g, c.b);
      centres.push(at.x + d.x * 0.08, at.y + d.y * 0.08, at.z + d.z * 0.08);
    }
  }
  const sets = lists.map((l) => ({ matrices: new Float32Array(l.m), wind: new Float32Array(l.w), color: new Float32Array(l.c), ao: new Float32Array(l.m.length / 16).fill(1), count: l.m.length / 16 }));
  return { sets, total: sets.reduce((s, x) => s + x.count, 0), centres: new Float32Array(centres) };
}

/**
 * Crown occlusion: leaf area density on a 3D grid, then for each point the sky light that gets
 * through along 10 directions (Beer-Lambert, G = 0.5 projection), averaged cosine-weighted.
 */
export function crownOcclusion(centres: Float32Array, leafArea: number, sk: Skeleton) {
  const cell = 0.7;
  const R = sk.crownR * 1.6 + 2, H = sk.height + 2;
  const nx = Math.ceil((2 * R) / cell), ny = Math.ceil(H / cell), nz = nx;
  const dens = new Float32Array(nx * ny * nz);
  const idx = (x: number, y: number, z: number) => {
    const i = Math.floor((x + R) / cell), j = Math.floor(y / cell), k = Math.floor((z + R) / cell);
    if (i < 0 || j < 0 || k < 0 || i >= nx || j >= ny || k >= nz) return -1;
    return (j * nz + k) * nx + i;
  };
  for (let i = 0; i < centres.length; i += 3) {
    const c = idx(centres[i], centres[i + 1], centres[i + 2]);
    if (c >= 0) dens[c] += leafArea / (cell * cell * cell);
  }
  const dirs: [number, number, number, number][] = [];
  // cosine-weighted hemisphere (8) + two near-horizontal
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 + 0.3, el = i % 2 ? 0.95 : 0.5;
    dirs.push([Math.cos(a) * Math.cos(el), Math.sin(el), Math.sin(a) * Math.cos(el), Math.sin(el)]);
  }
  // near the horizon: what lights a trunk under the crown from the open street round it
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2, el = 0.15;
    dirs.push([Math.cos(a) * Math.cos(el), Math.sin(el), Math.sin(a) * Math.cos(el), 0.35]);
  }
  dirs.push([0, 1, 0, 1.2], [0.2, 0.98, -0.1, 1.2]);
  const wsum = dirs.reduce((s, d) => s + d[3], 0);
  return (x: number, y: number, z: number) => {
    let acc = 0;
    for (const [dx, dy, dz, w] of dirs) {
      let tau = 0;
      for (let s = 0.5; s < 9; s += cell) {
        const c = idx(x + dx * s, y + dy * s, z + dz * s);
        if (c < 0) break;
        tau += dens[c] * 0.5 * cell;
      }
      acc += Math.exp(-tau) * w;
    }
    return acc / wsum;
  };
}

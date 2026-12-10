// Lamps as optical assemblies behind real lenses. Each lamp is the lens (the skin itself, with thickness) and,
// behind it, a relief: a fine sheet of the same skin carved into zones along the lamp's own lines (rim, bezel,
// projector well, reflector cells, light guides ...) and each zone pushed back along the lamp's axis by its own
// depth, with a wall dropping from its edge. Because every zone is cut from the skin inside the lamp's outline
// and only ever moves inward along one axis, nothing can poke through the body or float in front of the lens.
// Turned parts (projector, bulbs, emitters) then stand on the relief. Also the two grille openings of the nose.
import * as THREE from 'three';
import { at, frame, lathe, merge, mirrorX, tube } from './kit';
import { GAP, HEM_R, buildPanels, chartOutlines, type PanelSet } from './panels';
import { cast } from './place';
import { COL, ROW, priusSkin } from './skin';
import { SMesh, boundaryLoops, clamp, clip, cross, dot, len, norm, outline, polySD, sstep, sub, sweepProfile, gridMesh, type Field, type P2, type V3 } from './surf';
import type { HeroPart, MatKey } from './types';

type Pt = P2 | [number, number, number];
/** The lenses are cut this far inside their outlines (panels.ts). */
const CUT = GAP + HEM_R;
const along = (p: V3, d: V3, k: number): V3 => [p[0] + d[0] * k, p[1] + d[1] * k, p[2] + d[2] * k];

/** The region pushed back into a bowl: depth grows from `d0` at the edge to `d1` over `w` metres in from it. */
export function pocket(region: SMesh, d0: number, d1: number, w: number, dir?: V3): SMesh {
  const edge: V3[] = [];
  for (const run of boundaryLoops(region)) for (const i of run) edge.push(region.P(i));
  const m = region.clone();
  for (let i = 0; i < m.nv; i++) {
    const p = m.P(i);
    let d = Infinity;
    for (const e of edge) d = Math.min(d, len(sub(e, p)));
    const k = d0 + (d1 - d0) * sstep(0, w, d);
    for (let a = 0; a < 3; a++) m.pos[i * 3 + a] -= (dir ? dir[a] : m.nrm[i * 3 + a]) * k;
  }
  return m;
}

// ---------------------------------------------------------------- measuring on the skin

/** Distance in metres (capped at `reach`) to a chart polyline as it lies on the skin. Samples with a chart
 *  column below `minJ` are left out (an outline's run along the centre plane is not an edge). */
export function skinLine(poly: P2[], closed: boolean, reach = 0.07, minJ = -Infinity): (p: V3) => number {
  const net = priusSkin();
  const cells = new Map<number, number[]>();
  const pts: number[] = [];
  const key = (x: number, y: number, z: number) => ((x + 512) * 1024 + (y + 512)) * 1024 + (z + 512);
  const add = (I: number, J: number) => {
    if (J < minJ) return;
    const p = net.at(I, J);
    const k = key(Math.floor(p[0] / reach), Math.floor(p[1] / reach), Math.floor(p[2] / reach));
    let c = cells.get(k);
    if (!c) cells.set(k, (c = []));
    c.push(pts.length);
    pts.push(p[0], p[1], p[2]);
  };
  const n = poly.length, segs = closed ? n : n - 1;
  for (let i = 0; i < segs; i++) {
    const a = poly[i], b = poly[(i + 1) % n];
    const pa = net.at(a[0], a[1]), pb = net.at(b[0], b[1]);
    const k = Math.max(1, Math.ceil(len(sub(pa, pb)) / 0.002));
    for (let j = 0; j < k; j++) add(a[0] + ((b[0] - a[0]) * j) / k, a[1] + ((b[1] - a[1]) * j) / k);
  }
  if (!closed) add(poly[n - 1][0], poly[n - 1][1]);
  return (p) => {
    const cx = Math.floor(p[0] / reach), cy = Math.floor(p[1] / reach), cz = Math.floor(p[2] / reach);
    let best = reach * reach;
    for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (let k = -1; k <= 1; k++) {
      const c = cells.get(key(cx + i, cy + j, cz + k));
      if (!c) continue;
      for (const o of c) { const d = (pts[o] - p[0]) ** 2 + (pts[o + 1] - p[1]) ** 2 + (pts[o + 2] - p[2]) ** 2; if (d < best) best = d; }
    }
    return Math.sqrt(best);
  };
}
/** A closed chart outline (as panels.ts cuts it) as a field: metres to the outline, negative inside. */
export function lampField(pts: Pt[], minJ = -Infinity): Field {
  const net = priusSkin();
  const poly = outline(pts, true, 0.012);
  const sd = polySD(poly, true), d = skinLine(poly, true, 0.07, minJ);
  return (p, u, v) => (sd(net.iOf(u), net.jOf(v)) < 0 ? -1 : 1) * d(p);
}
const lt = (f: Field, x: number): Field => (p, u, v) => f(p, u, v) - x;
const gt = (f: Field, x: number): Field => (p, u, v) => x - f(p, u, v);
/** Negative within r of the line through c along d. */
const round = (c: V3, d: V3, r: number): Field => (p) => { const w = sub(p, c), k = dot(w, d); return Math.sqrt(Math.max(0, dot(w, w) - k * k)) - r; };

/** A fine regular sheet of the skin over a region (grid lines no further apart than `step`), kept where `inside` < 0. */
function sheetOver(region: SMesh, step: number, inside: Field, toCentre = false): SMesh {
  const S = priusSkin().surface;
  let u0 = 1, u1 = 0, v0 = 1, v1 = 0;
  for (let i = 0; i < region.nv; i++) { const u = region.uv[i * 2], v = region.uv[i * 2 + 1]; u0 = Math.min(u0, u); u1 = Math.max(u1, u); v0 = Math.min(v0, v); v1 = Math.max(v1, v); }
  u0 = Math.max(0, u0 - 0.004); u1 = Math.min(1, u1 + 0.004); v0 = toCentre ? 0 : Math.max(0, v0 - 0.008); v1 = Math.min(1, v1 + 0.008);
  // parameters at even metric spacing (by the longest of five lines across the other direction)
  const even = (f: (t: number, k: number) => V3, a: number, b: number) => {
    const N = 160, L = [0];
    for (let i = 1; i <= N; i++) { let d = 0; for (let k = 0; k < 5; k++) d = Math.max(d, len(sub(f(a + ((b - a) * i) / N, k / 4), f(a + ((b - a) * (i - 1)) / N, k / 4)))); L.push(L[i - 1] + d); }
    const n = Math.max(2, Math.ceil(L[N] / step)), out: number[] = [];
    for (let j = 0, i = 0; j <= n; j++) { const s = (L[N] * j) / n; while (i < N - 1 && L[i + 1] < s) i++; out.push(a + ((b - a) * (i + clamp((s - L[i]) / Math.max(1e-9, L[i + 1] - L[i])))) / N); }
    return out;
  };
  const us = even((t, k) => S.fn(t, v0 + (v1 - v0) * k), u0, u1), vs = even((t, k) => S.fn(u0 + (u1 - u0) * k, t), v0, v1);
  const g = gridMesh(S, us, vs);
  return clip(g, inside, S).compact();
}
/** Split a sheet: the part where every field is negative, and the rest (cut exactly on the skin, no slivers). */
function carve(m: SMesh, fs: Field[]): [SMesh, SMesh] {
  const S = priusSkin().surface;
  let ins = m;
  const out = new SMesh();
  for (const f of fs) { out.append(clip(ins, (p, u, v) => -f(p, u, v), S)); ins = clip(ins, f, S); }
  return [ins.compact(), out.compact()];
}
/** Area-weighted centre of a sheet (a point near the skin, with its averaged surface parameters) and its area. */
function centre(m: SMesh): { p: V3; u: number; v: number; area: number; r: number } {
  const c: V3 = [0, 0, 0];
  let A = 0, u = 0, v = 0;
  for (let t = 0; t < m.idx.length; t += 3) {
    const i = m.idx[t], j = m.idx[t + 1], k = m.idx[t + 2];
    const a = len(cross(sub(m.P(j), m.P(i)), sub(m.P(k), m.P(i)))) / 2;
    for (const q of [i, j, k]) { const p = m.P(q); c[0] += (p[0] * a) / 3; c[1] += (p[1] * a) / 3; c[2] += (p[2] * a) / 3; u += (m.uv[q * 2] * a) / 3; v += (m.uv[q * 2 + 1] * a) / 3; }
    A += a;
  }
  const p: V3 = A > 0 ? [c[0] / A, c[1] / A, c[2] / A] : [0, 0, 0];
  let r = 0;
  for (let i = 0; i < m.nv; i++) r = Math.max(r, len(sub(m.P(i), p)));
  return { p, u: A > 0 ? u / A : 0, v: A > 0 ? v / A : 0, area: A, r };
}
/** Vertex normals from the triangles (coincident vertices share one), kept on the side they were on. */
function renormal(m: SMesh) {
  const acc = new Map<string, V3>();
  const keyOf = (i: number) => `${Math.round(m.pos[i * 3] * 2e5)},${Math.round(m.pos[i * 3 + 1] * 2e5)},${Math.round(m.pos[i * 3 + 2] * 2e5)}`;
  const keys: string[] = [];
  for (let i = 0; i < m.nv; i++) { keys.push(keyOf(i)); if (!acc.has(keys[i])) acc.set(keys[i], [0, 0, 0]); }
  for (let t = 0; t < m.idx.length; t += 3) {
    const a = m.idx[t], b = m.idx[t + 1], c = m.idx[t + 2];
    const n = cross(sub(m.P(b), m.P(a)), sub(m.P(c), m.P(a)));
    for (const i of [a, b, c]) { const s = acc.get(keys[i])!; s[0] += n[0]; s[1] += n[1]; s[2] += n[2]; }
  }
  for (let i = 0; i < m.nv; i++) {
    const s = acc.get(keys[i])!;
    if (len(s) < 1e-14) continue;
    let n = norm(s);
    if (dot(n, m.Nn(i)) < 0) n = [-n[0], -n[1], -n[2]];
    m.nrm[i * 3] = n[0]; m.nrm[i * 3 + 1] = n[1]; m.nrm[i * 3 + 2] = n[2];
  }
}
/** Push a carved sheet back along `dir` by `depth` (metres, per point) and drop a wall of height `skirt` from its
 *  edge (`vec`, when given, is the whole displacement instead, for a zone that sinks along its own axis).
 *  Returns the floor alone (`sheet`, same vertex order as the input) and floor + wall (`mesh`). */
function sink(m0: SMesh, depth: Field, dir: V3, skirt = 0.03, ao = 1, wall?: (p: V3, u: number, v: number) => boolean, vec?: (p: V3, u: number, v: number) => V3): { mesh: SMesh; sheet: SMesh; loops: number[][] } {
  const sheet = m0.clone();
  const loops = boundaryLoops(sheet);
  const walled = new Uint8Array(sheet.nv).fill(1);
  if (wall) for (const run of loops) for (const i of run) walled[i] = wall(sheet.P(i), sheet.uv[i * 2], sheet.uv[i * 2 + 1]) ? 1 : 0;
  for (let i = 0; i < sheet.nv; i++) {
    const p = sheet.P(i), u = sheet.uv[i * 2], v = sheet.uv[i * 2 + 1];
    const k = vec ? 0 : depth(p, u, v), w = vec ? vec(p, u, v) : dir;
    for (let a = 0; a < 3; a++) sheet.pos[i * 3 + a] -= vec ? w[a] : dir[a] * k;
    sheet.ao[i] = ao;
  }
  renormal(sheet);
  const mesh = sheet.clone();
  if (skirt > 0) for (const run of loops) {
    const closed = run[0] === run[run.length - 1];
    const cnt = closed ? run.length - 1 : run.length;
    const rings: [number, number][] = [];
    for (let i = 0; i < cnt; i++) {
      const p = sheet.P(run[i]);
      const prev = sheet.P(run[closed ? (i - 1 + cnt) % cnt : Math.max(0, i - 1)]), nxt = sheet.P(run[closed ? (i + 1) % cnt : Math.min(cnt - 1, i + 1)]);
      const b = norm(cross(norm(sub(nxt, prev)), dir));
      rings.push([mesh.addV(p, b, 0, 0, ao), mesh.addV(along(p, dir, -skirt), b, 0, 1, ao * 0.4)]);
    }
    const lim = closed ? cnt : cnt - 1;
    for (let i = 0; i < lim; i++) { const A = rings[i], B = rings[(i + 1) % cnt]; if (walled[run[i]] || walled[run[(i + 1) % cnt]]) mesh.quad(A[0], B[0], B[1], A[1]); }
  }
  return { mesh: wall ? mesh.compact() : mesh, sheet, loops };
}
/** The stretches of boundary runs whose vertices pass `ok` (whole loops stay loops). */
function runsWhere(m: SMesh, loops: number[][], ok: (p: V3, u: number, v: number) => boolean): number[][] {
  const out: number[][] = [];
  for (const run of loops) {
    const pass = run.map((i) => ok(m.P(i), m.uv[i * 2], m.uv[i * 2 + 1]));
    if (pass.every(Boolean)) { out.push(run); continue; }
    let cur: number[] = [];
    for (let k = 0; k < run.length; k++) {
      if (pass[k]) cur.push(run[k]);
      else { if (cur.length > 1) out.push(cur); cur = []; }
    }
    if (cur.length > 1) out.push(cur);
  }
  return out;
}
/** Where the line through c along `dir` meets the skin (searched from the nearest vertex of `near`). */
function hit(near: SMesh, c: V3, dir: V3): { p: V3; u: number; v: number } {
  const S = priusSkin().surface;
  const a = norm(cross(dir, Math.abs(dir[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0])), b = cross(dir, a);
  let best = 0, bd = Infinity;
  for (let i = 0; i < near.nv; i++) { const w = sub(near.P(i), c), k = dot(w, dir), d = dot(w, w) - k * k; if (d < bd) { bd = d; best = i; } }
  let u = near.uv[best * 2], v = near.uv[best * 2 + 1];
  const h = 1e-4;
  for (let it = 0; it < 12; it++) {
    const p = S.fn(u, v), pu = sub(S.fn(Math.min(1, u + h), v), p), pv = sub(S.fn(u, Math.min(1, v + h)), p), w = sub(c, p);
    const a11 = dot(pu, a) / h, a12 = dot(pv, a) / h, a21 = dot(pu, b) / h, a22 = dot(pv, b) / h, r1 = dot(w, a), r2 = dot(w, b);
    const det = a11 * a22 - a12 * a21;
    if (Math.abs(det) < 1e-12 || Math.abs(r1) + Math.abs(r2) < 2e-6) break;
    u = clamp(u + clamp((r1 * a22 - r2 * a12) / det, -0.01, 0.01));
    v = clamp(v + clamp((a11 * r2 - a21 * r1) / det, -0.02, 0.02));
  }
  return { p: S.fn(u, v), u, v };
}

// ---------------------------------------------------------------- optical materials and turned parts

/** A tiling tangent-space normal map from a slope function over the unit tile. */
function normalTile(n: number, slope: (x: number, y: number) => P2): THREE.DataTexture {
  const d = new Uint8Array(n * n * 4);
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const [sx, sy] = slope((i + 0.5) / n, (j + 0.5) / n), l = Math.hypot(sx, sy, 1), o = (j * n + i) * 4;
    d[o] = Math.round((-sx / l) * 127.5 + 127.5); d[o + 1] = Math.round((-sy / l) * 127.5 + 127.5); d[o + 2] = Math.round((1 / l) * 127.5 + 127.5); d[o + 3] = 255;
  }
  const t = new THREE.DataTexture(d, n, n, THREE.RGBAFormat);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.magFilter = THREE.LinearFilter;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  t.needsUpdate = true;
  return t;
}
let mats: { fluted: THREE.Material; flutedRed: THREE.Material; silver: THREE.Material; pillow: THREE.Material; reflex: THREE.Material; amberGlass: THREE.Material; redGuide: THREE.Material } | null = null;
function lampMaterials() {
  if (mats) return mats;
  // bright-dipped reflector pressed into round flutes, the corner-cube field of a reflex reflector
  const flutes = normalTile(32, (x) => [Math.cos(x * Math.PI * 2) * 1.1, 0]);
  const cubes = normalTile(32, (x, y) => { const a = x - 0.5, b = y - 0.5; return Math.abs(a) > Math.abs(b) ? [Math.sign(a) * 1.4, 0] : [0, Math.sign(b) * 1.4]; });
  // vacuum-aluminised plastic: bright from every side, not a black mirror when it faces the road
  const fluted = new THREE.MeshPhysicalMaterial({ name: 'hero_lampFluted', color: '#f1f3f5', roughness: 0.16, metalness: 0.72, normalMap: flutes, normalScale: new THREE.Vector2(0.7, 0.7) });
  // the same reflector as it reads through a red lens in daylight: deep red, never pink
  const flutedRed = new THREE.MeshPhysicalMaterial({ name: 'hero_lampFlutedRed', color: '#3c060a', roughness: 0.18, metalness: 0.72, normalMap: flutes, normalScale: new THREE.Vector2(0.7, 0.7) });
  const silver = new THREE.MeshPhysicalMaterial({ name: 'hero_lampSilver', color: '#eef0f2', roughness: 0.2, metalness: 0.6, clearcoat: 0.6, clearcoatRoughness: 0.08 });
  const reflex = new THREE.MeshPhysicalMaterial({ name: 'hero_lampReflex', color: '#b00a12', roughness: 0.16, metalness: 0.75, normalMap: cubes, normalScale: new THREE.Vector2(1, 1), envMapIntensity: 1.4 });
  const amberGlass = new THREE.MeshPhysicalMaterial({ name: 'hero_lampAmber', color: '#f08a12', roughness: 0.12, metalness: 0.35, normalMap: flutes, normalScale: new THREE.Vector2(0.5, 0.5), clearcoat: 1, clearcoatRoughness: 0.05 });
  const redGuide = new THREE.MeshPhysicalMaterial({ name: 'hero_lampGuide', color: '#d40e18', emissive: '#ff1a1a', emissiveIntensity: 0.55, roughness: 0.18, clearcoat: 1, clearcoatRoughness: 0.04 });
  // pillow optics: the field of little cushions that spreads an LED's light
  const pillows = normalTile(32, (x, y) => [(x - 0.5) * 3.2, (y - 0.5) * 3.2]);
  const pillow = new THREE.MeshPhysicalMaterial({ name: 'hero_lampPillow', color: '#eef0f2', roughness: 0.14, metalness: 0.7, normalMap: pillows, normalScale: new THREE.Vector2(0.55, 0.55) });
  mats = { fluted, flutedRed, silver, pillow, reflex, amberGlass, redGuide };
  return mats;
}

// Turned parts stand with local +z out of the lamp. Profiles run so the lathe's faces look at the viewer.
/** Projector: glass condenser, bright shroud ring, the reflector cup seen through the glass. `back`: how far behind the lens plane the ring reaches. */
const projector = (r: number, back: number) => ({
  lens: lathe([[r, -r * 0.1], [r, 0], [r, 0], [r * 0.93, r * 0.2], [r * 0.78, r * 0.38], [r * 0.55, r * 0.52], [r * 0.28, r * 0.6], [0, r * 0.63]], 32),
  ring: lathe([[r * 1.4, -back], [r * 1.4, r * 0.12], [r * 1.4, r * 0.12], [r * 1.34, r * 0.22], [r * 1.22, r * 0.26], [r * 1.1, r * 0.2], [r * 1.03, r * 0.05], [r * 1.03, r * 0.05], [r * 1.03, -r * 0.12]], 28),
  cup: lathe([[r * 1.03, -r * 0.12], [r * 0.9, -r * 0.5], [r * 0.6, -r * 0.95], [r * 0.2, -r * 1.15], [0, -r * 1.18]], 24),
});
/** Filament or LED-retrofit bulb pointing out along +z from its base at the origin. */
const bulb = (r: number, l: number) => lathe([[r * 0.7, 0], [r * 0.7, l * 0.25], [r, l * 0.4], [r, l * 0.8], [r * 0.6, l * 0.96], [0, l]], 12);
/** LED emitter: its square chip and the clear dome moulded over it. */
const chip = (w: number) => new THREE.BoxGeometry(w, w, w * 0.4).translate(0, 0, w * 0.2);
const dome = (r: number, h = r) => lathe([[r, 0], [r * 0.9, h * 0.45], [r * 0.55, h * 0.85], [0, h]], 6);

// ---------------------------------------------------------------- the lamps

export function buildLamps(fine: PanelSet, coarse: PanelSet): HeroPart[] {
  const it = lampSteps(fine, coarse);
  for (;;) { const r = it.next(); if (r.done) return r.value; }
}
/** buildLamps in steps (the game builds the taxi a step per task, so no frame waits on every lamp). */
export function* lampSteps(fine: PanelSet, coarse: PanelSet): Generator<string, HeroPart[]> {
  const net = priusSkin();
  const CO = chartOutlines(), r = ROW, c = COL, M = lampMaterials();
  const parts: HeroPart[] = [];
  type Mat = MatKey | THREE.Material;
  const pushG = (name: string, g: THREE.BufferGeometry, mat: Mat, extra: Partial<HeroPart> = {}) => {
    parts.push({ name: name + '_L', geometry: g, mat, ...extra }, { name: name + '_R', geometry: mirrorX(g), mat, ...extra });
  };
  const pushM = (name: string, m: SMesh, mat: Mat, extra: Partial<HeroPart> = {}, uv?: (p: V3) => P2) => {
    if (m.nt === 0) return;
    const o = uv ? { uv } : {};
    parts.push({ name: name + '_L', geometry: m.toGeometry(o), mat, ...extra }, { name: name + '_R', geometry: m.mirrored().toGeometry(uv ? { uv: (p: V3) => uv([-p[0], p[1], p[2]]) } : {}), mat, ...extra });
  };
  const lensOpt = { transparent: true, castShadow: false, maxLod: 3 as const };
  const inner = { castShadow: false };
  const rowI: Field = (_p, u) => net.iOf(u), colJ: Field = (_p, _u, v) => net.jOf(v);
  /** Flute coordinates: `pitch` metres per flute across `a`. */
  const fluteUV = (a: V3, b: V3, pitch: number) => (p: V3): P2 => [dot(p, a) / pitch, dot(p, b) / pitch];
  /** Place a turned part at p with its axis along n. */
  /** The housing wall: from the lens edge back along the lamp's axis into the body, so a glancing
   *  look through the edge of the lens ends on the housing and not inside the car. */
  const housing = (name: string, region: SMesh, dir: V3, depth: number) => {
    const m = new SMesh();
    for (const run of boundaryLoops(region)) {
      const ring = run.map((i) => { const p = region.P(i), n = region.Nn(i), inw: V3 = [-n[0], -n[1], -n[2]]; return [m.addV(along(p, n, -0.0028), inw, 0, 0, 0.7), m.addV(along(p, dir, -depth), inw, 0, 1, 0.4)]; });
      for (let k = 0; k + 1 < ring.length; k++) { m.quad(ring[k][0], ring[k][1], ring[k + 1][1], ring[k + 1][0]); }
    }
    pushM(name, m, 'blackSatin', inner);
  };
  const stand = (g: THREE.BufferGeometry, p: V3, n: V3, t: V3 = [0, 1, 0]) => at(g, frame(p, n, Math.abs(dot(norm(n), norm(t))) > 0.95 ? [1, 0, 0] : t));

  yield 'lamps';
  // ---------------- headlamp: a long blade over the wing with a fang dropping into the bumper
  {
    const dir = norm([0.3, 0.45, 0.84]); // the lamp's axis: the relief sinks along it
    const F = lampField(CO.headlamp), E: Field = (p, u, v) => -F(p, u, v);
    pushM('headlamp_lens', fine.regions.headlampLens, 'lensClear', lensOpt);
    pushM('headlamp_lens_in', coarse.regions.headlampLens.offset(-0.0025).flipped(), 'lensClear', { transparent: true, castShadow: false });
    let rest = sheetOver(fine.regions.headlampLens, 0.016, lt(F, -CUT));
    const base = rest;
    const RIM = 0.011;
    const dRim: Field = (p, u, v) => 0.0055 + 0.012 * clamp((E(p, u, v) - CUT) / (RIM - CUT));
    const dBezel: Field = (p, u, v) => 0.0175 + 0.022 * sstep(RIM, 0.06, E(p, u, v));
    const inside = (p: V3, u: number, v: number) => E(p, u, v) > RIM + 0.0015; // edges that do not lie on the rim get a wall
    let z: SMesh;
    // gloss-black rim just inside the lens edge
    [z, rest] = carve(rest, [lt(E, RIM)]);
    housing('headlamp_housing', coarse.regions.headlampLens, dir, 0.045);
    pushM('headlamp_rim', sink(z, dRim, dir, 0, 0.8).mesh, 'blackGloss', inner);

    // projector (dipped beam), set well back under the lens where the blade meets the fang. Its well sinks along
    // its own axis (forward and a little up, toward the eye): a flat floor square to the beam, and a bright
    // funnel from the floor's edge out to the bezel.
    const fwd = norm([0.05, -0.02, 1]), wd = norm([0.04, 0.2, 1]);
    const PR = 0.024, WELL = PR * 1.4 + 0.003, LIP = 0.016;
    const s0 = cast('front', 0.662, 0.692).p;
    const c0: V3 = [s0[0], s0[1], s0[2] - 0.122];
    const tWell = (p: V3) => dot(sub(p, c0), fwd) / dot(wd, fwd);
    const rho: Field = (p) => len(sub(along(p, wd, -tWell(p)), c0));
    let funnel: SMesh;
    [funnel, rest] = carve(rest, [(p) => 0.01 - tWell(p), lt(rho, WELL + LIP)]);
    [z, funnel] = carve(funnel, [lt(rho, WELL)]);
    pushM('headlamp_well', sink(z, () => 0, dir, 0, 0.6, undefined, (p) => along([0, 0, 0], wd, tWell(p))).mesh, 'blackSatin', inner);
    pushM('headlamp_well_wall', sink(funnel, () => 0, dir, 0, 1, undefined, (p, u, v) => {
      const k = sstep(0, 1, (rho(p, u, v) - WELL) / LIP), a = tWell(p) * (1 - k), b = dBezel(p, u, v) * k;
      return [wd[0] * a + dir[0] * b, wd[1] * a + dir[1] * b, wd[2] * a + dir[2] * b];
    }).mesh, M.silver, inner);
    const pr = projector(PR, 0.03);
    const lp = along(c0, fwd, 0.03);
    pushG('headlamp_proj_lens', stand(pr.lens, lp, fwd), 'lensClear', { transparent: true, castShadow: false });
    pushG('headlamp_proj_ring', stand(pr.ring, lp, fwd), M.silver);
    pushG('headlamp_proj_cup', stand(pr.cup, lp, fwd), 'reflector', inner);

    // main-beam reflector bowl inboard of the projector, its emitter on a post at the focus
    const h1 = hit(base, cast('front', 0.588, 0.704).p, dir);
    const HB = Math.min(0.024, E(h1.p, h1.u, h1.v) - RIM - 0.003);
    if (HB > 0.012) {
      const inBowl = round(h1.p, dir, HB);
      [z, rest] = carve(rest, [inBowl]);
      const d0 = dBezel(h1.p, h1.u, h1.v);
      const D = HB * 0.85, lip = along(h1.p, dir, -(d0 + 0.004));
      pushM('headlamp_main_floor', sink(z, () => d0 + 0.004 + D, dir, 0, 0.5).mesh, 'blackSatin', inner);
      pushG('headlamp_main_bowl', stand(lathe([1, 0.9, 0.74, 0.52, 0.27, 0].map((k) => [HB * k, -D * (1 - k * k)] as P2), 20), lip, dir), M.silver, inner);
      const foot = along(lip, dir, -D);
      pushG('headlamp_main_led', merge([stand(lathe([[0.004, 0], [0.004, HB * 0.45], [0.004, HB * 0.45], [0, HB * 0.45]], 10), foot, dir), stand(chip(0.005), along(foot, dir, HB * 0.45), dir)]), 'emitWhite', inner);
    }

    // the fang: five reflector steps down to its tip, an emitter under a dome on each (position light)
    const K: V3 = [0.7, 0.664, 2.064], O: V3 = [0.772, 0.664, 1.982]; // kink and outer root of the fang
    let pn = norm(cross(sub(O, K), dir));
    if (pn[1] > 0) pn = [-pn[0], -pn[1], -pn[2]];
    const below: Field = (p) => -dot(sub(p, K), pn); // negative under the plane through the fang's root
    let fang: SMesh;
    [fang, rest] = carve(rest, [below]);
    const top: V3 = [0.736, 0.664, 2.023], tip: V3 = [0.646, 0.556, 2.14];
    const ax = norm(sub(tip, top)), STEP = 0.027;
    const q: Field = (p) => dot(sub(p, top), ax);
    const pillowUV = fluteUV(norm(sub(O, K)), ax, 0.0065);
    const steps: THREE.BufferGeometry[] = [], leds: THREE.BufferGeometry[] = [], domes: THREE.BufferGeometry[] = [];
    for (let k = 0; k < 5 && fang.nt > 0; k++) {
      [z, fang] = k < 4 ? carve(fang, [lt(q, (k + 1) * STEP)]) : [fang, new SMesh()];
      if (z.nt === 0) continue;
      const d: Field = (p) => 0.015 + 0.014 * clamp((q(p, 0, 0) - k * STEP) / STEP);
      steps.push(sink(z, d, dir, 0.022, 1, inside).mesh.toGeometry({ uv: pillowUV }));
      const cz = centre(z);
      if (cz.area < 2e-4) continue;
      const sp = along(cz.p, dir, -(d(cz.p, 0, 0) - 0.0005));
      leds.push(stand(chip(0.0055), sp, dir));
      domes.push(stand(dome(0.0075, 0.006), sp, dir));
    }
    pushG('headlamp_fang_steps', merge(steps), M.pillow, inner);
    pushG('headlamp_fang_leds', merge(leds), 'emitWhite', inner);
    pushG('headlamp_fang_domes', merge(domes), 'lensClear', { transparent: true, castShadow: false });
    // the position light's frosted light pipe down the fang's leading edge
    {
      const tipIn: V3 = [0.652, 0.566, 2.13], e = norm(sub(tipIn, K));
      let w = sub(O, K);
      w = norm(sub(w, [e[0] * dot(w, e), e[1] * dot(w, e), e[2] * dot(w, e)]));
      const pipe: V3[] = [];
      for (let k = 0; k <= 7; k++) {
        const h = hit(base, along(along(K, e, len(sub(tipIn, K)) * (0.1 + 0.68 * (k / 7))), w, 0.02), dir);
        if (E(h.p, h.u, h.v) > RIM + 0.003) pipe.push(along(h.p, dir, -0.0125));
      }
      if (pipe.length > 2) pushG('headlamp_fang_pipe', tube(pipe, 0.0034, 6, false, 2), 'emitWhite', inner);
    }

    // turn signal: a fluted trough along the outer rear of the blade under an amber inner lens, with its bulb
    const outer = skinLine(outline([[r.F10, c.CG], [r.F9, c.CB], [r.F8, c.CB + 0.35], [r.F7, c.CB + 0.5]], false, 0.012), false);
    const dOut: Field = (p) => outer(p);
    [z, rest] = carve(rest, [lt(dOut, 0.042), gt(rowI, r.F8 + 0.3), lt(rowI, r.F10 - 0.32)]);
    if (z.nt > 0) {
      const fl = fluteUV(norm([0.55, -0.35, 0.75]), norm([0.25, 0.9, -0.3]), 0.006);
      pushM('headlamp_turn_trough', sink(z, () => 0.036, dir, 0, 0.9).mesh, M.fluted, inner, fl);
      pushM('headlamp_turn_lens', sink(z, () => 0.0185, dir, 0.012, 1, inside).mesh, M.amberGlass, inner, fl);
    }

    // what is left is the bright bezel, with a chrome bead round every edge of it
    const bz = sink(rest, dBezel, dir, 0.04, 1, inside);
    pushM('headlamp_bezel', bz.mesh, 'satinMetal', inner);
    pushM('headlamp_bezel_bead', sweepProfile(bz.sheet, runsWhere(rest, bz.loops, inside), [[-0.004, 0.0003], [-0.0012, 0.003], [0.0008, -0.0012]]), 'chrome', inner);
  }

  yield 'lamps';
  // ---------------- fog / daytime-running pod: a tall triangle of reflector facets, one emitter each
  {
    const dir = norm([0.84, 0, 0.54]);
    const F = lampField(CO.fogPod), E: Field = (p, u, v) => -F(p, u, v);
    pushM('fog_lens', fine.regions.fogLens, 'lensClear', lensOpt);
    pushM('fog_lens_in', coarse.regions.fogLens.offset(-0.0025).flipped(), 'lensClear', { transparent: true, castShadow: false });
    let rest = sheetOver(fine.regions.fogLens, 0.011, lt(F, -CUT));
    let z: SMesh;
    const RIM = 0.0065;
    [z, rest] = carve(rest, [lt(E, RIM)]);
    housing('fog_housing', fine.regions.fogLens, dir, 0.035);
    pushM('fog_rim', sink(z, (p, u, v) => 0.0055 + 0.008 * clamp((E(p, u, v) - CUT) / (RIM - CUT)), dir, 0, 0.8).mesh, 'blackSatin', inner);
    const edge = skinLine([[r.F4, c.CB - 0.06], [r.F2 + 0.05, c.CB - 0.06]], false);
    const w: Field = (p) => edge(p);
    const Y0 = 0.303, H = 0.0235, W = 0.0235;
    const pillowUV = fluteUV(norm([0.54, 0, -0.84]), [0, 1, 0], 0.0058);
    const cells: THREE.BufferGeometry[] = [], leds: THREE.BufferGeometry[] = [], domes: THREE.BufferGeometry[] = [];
    for (let i = 0; i < 9 && rest.nt > 0; i++) {
      let row: SMesh;
      [row, rest] = carve(rest, [(p) => p[1] - (Y0 + (i + 1) * H)]);
      for (let j = 0; j < 4 && row.nt > 0; j++) {
        [z, row] = carve(row, [lt(w, RIM + (j + 1) * W)]);
        if (z.nt === 0) continue;
        const y0 = Y0 + i * H;
        // each facet is a shallow dished louvre: deepest low and toward the outside of the car
        const d: Field = (p) => 0.0135 + 0.015 * clamp((p[1] - y0) / H) + 0.006 * clamp((w(p, 0, 0) - RIM - j * W) / W);
        cells.push(sink(z, d, dir, 0.02).mesh.toGeometry({ uv: pillowUV }));
        const cz = centre(z);
        if (cz.area < 1.6e-4) continue;
        const sp = along(cz.p, dir, -(d(cz.p, 0, 0) - 0.0005));
        leds.push(stand(chip(0.005), sp, dir));
        domes.push(stand(dome(0.0068, 0.0058), sp, dir));
      }
    }
    pushG('fog_facets', merge(cells), M.pillow, inner);
    pushG('fog_leds', merge(leds), 'emitWhite', inner);
    pushG('fog_domes', merge(domes), 'lensClear', { transparent: true, castShadow: false });
  }

  yield 'lamps';
  // ---------------- tail lamp: an arm along the shoulder, a blade beside the tailgate, a spike into the bumper
  {
    const dir = norm([0.6, 0.3, -0.74]);
    const F = lampField(CO.tailLamp), E: Field = (p, u, v) => -F(p, u, v);
    pushM('tail_lens', fine.regions.tailLampLens, 'lensRed', lensOpt);
    pushM('tail_lens_clear', fine.regions.tailLampClear, 'lensClear', lensOpt);
    pushM('tail_lens_in', coarse.regions.tailLampAll.offset(-0.0025).flipped(), 'lensClear', { transparent: true, castShadow: false });
    let rest = sheetOver(fine.regions.tailLampAll, 0.0125, lt(F, -CUT));
    const base = rest;
    let z: SMesh;
    const RIM = 0.007;
    [z, rest] = carve(rest, [lt(E, RIM)]);
    housing('tail_housing', coarse.regions.tailLampAll, dir, 0.04);
    pushM('tail_rim', sink(z, (p, u, v) => 0.0055 + 0.006 * clamp((E(p, u, v) - CUT) / (RIM - CUT)), dir, 0, 0.8).mesh, 'blackGloss', inner);
    const inside = (p: V3, u: number, v: number) => E(p, u, v) > RIM + 0.0015;
    // the bar where the body lamp ends and the bumper lamp begins
    [z, rest] = carve(rest, [gt(rowI, r.R7 - 0.37), lt(rowI, r.R7 - 0.28)]);
    pushM('tail_divider', sink(z, () => 0.0075, dir, 0.03, 1, inside).mesh, 'blackSatin', inner);
    // red light guide: along the arm and down the outer edge to the spike's tip
    const CT = CO.tailLamp;
    const outerEdge = skinLine(outline([...CT.slice(9), CT[0]], false, 0.012), false);
    [z, rest] = carve(rest, [lt((p) => outerEdge(p), 0.03)]);
    pushM('tail_guide', sink(z, (p) => 0.0115 + 0.003 * sstep(0.016, 0.03, outerEdge(p)), dir, 0.03, 1, inside).mesh, M.redGuide, inner);
    // clear section: two bright reflector bowls, turn signal outboard, reversing lamp inboard
    let clear: SMesh;
    [clear, rest] = carve(rest, [gt(rowI, r.R5 + 0.35), lt(rowI, r.R6 + 0.6), gt(colJ, c.CD - 0.4), lt(colJ, c.CB - 0.1)]);
    const bowls: THREE.BufferGeometry[] = [];
    const split = c.CD + 0.42;
    for (const side of [0, 1]) {
      [z, clear] = side === 0 ? carve(clear, [lt(colJ, split)]) : [clear, new SMesh()];
      if (z.nt === 0) continue;
      const cz = centre(z), R = cz.r * 0.92, axis = round(cz.p, dir, 0);
      const d: Field = (p) => 0.013 + 0.03 * (1 - clamp(axis(p, 0, 0) / R) ** 2);
      bowls.push(sink(z, d, dir, 0.03, 1, inside).mesh.toGeometry({ uv: fluteUV(norm([0.75, 0, -0.66]), [0, 1, 0], 0.007) }));
      const foot = along(cz.p, dir, -0.043);
      pushG(side === 0 ? 'tail_rev_bulb' : 'tail_turn_bulb', stand(bulb(0.0075, 0.026), foot, dir), side === 0 ? 'emitWhite' : 'lensAmber', inner);
    }
    pushG('tail_bowls', merge(bowls), M.fluted, inner);
    // reflex reflector low in the spike
    [z, rest] = carve(rest, [gt(rowI, r.R9 - 0.95)]);
    const hz = norm([0.75, 0, -0.66]);
    pushM('tail_reflex', sink(z, () => 0.0115, dir, 0.03, 1, inside).mesh, M.reflex, inner, fluteUV(hz, [0, 1, 0], 0.0045));
    // the rest of the red lens stands over a fluted reflector, with the stop lamp's emitters above the clear section
    const dField: Field = (p, u, v) => 0.0115 + 0.018 * sstep(RIM, 0.035, E(p, u, v));
    pushM('tail_reflector', sink(rest, dField, dir, 0.03, 1, inside).mesh, M.flutedRed, inner, fluteUV(hz, [0, 1, 0], 0.0055));
    const leds: THREE.BufferGeometry[] = [], domes: THREE.BufferGeometry[] = [];
    for (let i = 0; i < 6; i++) {
      const h = hit(base, cast('rear', 0.652 + i * 0.019, 1.092 - i * 0.002).p, dir);
      if (E(h.p, h.u, h.v) < RIM + 0.006 || outerEdge(h.p) < 0.036) continue;
      const sp = along(h.p, dir, -(dField(h.p, h.u, h.v) - 0.0005));
      leds.push(stand(chip(0.006), sp, dir));
      domes.push(stand(dome(0.0075, 0.006), sp, dir));
    }
    pushG('tail_stop_leds', merge(leds), 'emitRed', inner);
    pushG('tail_stop_domes', merge(domes), 'lensClear', { transparent: true, castShadow: false });
  }

  yield 'lamps';
  // ---------------- nose openings: the lower intake (four slats) and the slot beside the emblem
  {
    const dir: V3 = [0, 0, 1];
    const open = (name: string, pts: Pt[], region: SMesh, deep: number, ys: number[], slatR: number) => {
      const F = lampField(pts, -0.5), E: Field = (p, u, v) => -F(p, u, v);
      const sheet = sheetOver(region, 0.022, lt(F, -CUT), true);
      const d: Field = (p, u, v) => 0.004 + deep * sstep(CUT, 0.03, E(p, u, v));
      pushM(name + '_recess', sink(sheet, d, dir, 0).mesh, 'blackGrain', { castShadow: false, maxLod: 2 });
      const slats: THREE.BufferGeometry[] = [];
      for (const y of ys) {
        const pts3: V3[] = [];
        for (let x = 0; x <= 0.66; x += 0.03) {
          const f = cast('front', x, y);
          const dd = d(f.p, f.u, f.v);
          if (Math.abs(f.p[0] - x) > 0.004 || Math.abs(f.p[1] - y) > 0.004 || F(f.p, f.u, f.v) > 0 || dd < deep * 0.55) continue;
          pts3.push(along(f.p, dir, -deep * 0.5));
        }
        if (pts3.length < 2) continue;
        pts3[0][0] = 0;
        const g = tube(pts3, slatR, 4, false, 1);
        g.translate(0, -y, 0).scale(1, 0.5, 1).translate(0, y, 0);
        g.computeVertexNormals();
        slats.push(g);
      }
      pushG(name + '_slats', merge(slats), 'blackSatin', { maxLod: 1 });
    };
    open('intake', CO.intake, fine.regions.intakeFace, 0.07, [0.292, 0.318, 0.344, 0.37], 0.011);
    open('slot', CO.slot, fine.regions.slotFace, 0.028, [0.572], 0.006);
  }
  return parts;
}

/** The lamps alone on a coarse cut of the body round them (for the workshop viewer: stage=parts&mod=lamps). */
export function preview(): HeroPart[] {
  const set = buildPanels({ tol: 0.0012, maxLen: 0.09 });
  const parts = buildLamps(set, set);
  for (const name of ['bumperF', 'bonnet', 'wingF', 'quarterL', 'bumperR', 'bumperR_lower', 'tailgate_lower', 'tailgate_upper', 'roof']) {
    const p = set.panels.find((q) => q.name === name);
    if (!p) continue;
    parts.push({ name: name + '_L', geometry: p.mesh.toGeometry(), mat: p.mat }, { name: name + '_R', geometry: p.mesh.mirrored().toGeometry(), mat: p.mat });
  }
  return parts;
}

import * as THREE from 'three';
import { Batch, box, place, sweep } from './batch';
import { coverTile, coverTileEnd, dripTile, panTile, ridgeSegment, TILE } from './tiles';

/**
 * A Tang-style roof as real geometry.
 *
 * The roof surface is the lower envelope of its slopes. Each slope rises from its own eave line with
 * a concave section (a quadratic whose pitch steepens from `pitch0` at the eave to `pitch1` at the
 * ridge, the juzhe of the Yingzao Fashi worked as a smooth curve: raise, then each purlin lowered
 * 1/10, 1/20, 1/40 gives the same shape within 2 cm on these spans). Near the corners each eave line
 * sweeps out in plan and rises (shengqi): both slopes carry the same lift into the corner, so the
 * hips curve up out of the envelope on their own. Hips are where two slopes meet; they are traced
 * numerically, so curved, lifted hips come out exact.
 *
 * Tiles are individual rigid pieces laid in rows down each slope: concave pan tiles in the channels,
 * half-round cover tiles over the joints, a drip tile and an end disc tile at the eave of each row,
 * ridge courses as rigid segments along the ridges and hips. All by instancing (tiles.ts).
 *
 * Under the tiles: the eave fascia, two tiers of rafters (square flying rafters over round eave
 * rafters, both with gilded end caps, fanned at the corners) and the boarded soffit.
 */

export type RoofType = 'hip' | 'xieshan' | 'pyramid';

export interface RoofSpec {
  /** centre of the plan */
  x: number;
  z: number;
  /** half-widths of the eave line (tile edge) along x and z, before the corner sweep */
  ex: number;
  ez: number;
  /** top of the tiles at the eave (mid-front) and at the ridge */
  yE: number;
  yR: number;
  type: RoofType;
  /** xieshan: plan distance from the side eave to the gable */
  sideRun?: number;
  /** pitch (rise/run) at the eave and at the ridge */
  pitch0?: number;
  pitch1?: number;
  /** corner lift and plan sweep (m), and the share of each eave over which they grow */
  lift?: number;
  sweep?: number;
  span?: number;
  /** sides left without tiles (abutting a wall): 'front' | 'back' | 'left' | 'right' */
  omit?: Side[];
  /** tile colour (sRGB) and ridge colour */
  tile: string;
  ridge?: string;
  /** main ridge body height (m), ridge ends: 'chiwei' fins, 'none' */
  ridgeH?: number;
  ends?: 'chiwei' | 'none';
  /** rafter tiers under the eave: 2 (eave + flying), 1, 0 */
  rafters?: number;
  /** depth of the eave overhang beyond the wall line, for the soffit (m) */
  overhang?: number;
  /** soffit / rafter colours */
  soffit?: string;
  rafter?: string;
  /** tile scale (1 = Asuka-type temple tiles; small roofs use smaller tiles) */
  tileScale?: number;
  /** skirt roofs (yaoyan): the surface is cut flat at this height, inside the storey above */
  cap?: number;
  /** near level: lay the cover-tile rows as strips (off for the mid level) */
  strips?: boolean;
  /** building side of each slope (a roof built turned names its slopes in its own frame) */
  sideName?: Record<Side, Side>;
  /** 'lite' tiles for high roofs seen only from the street: cover tiles of fewer facets, no pan tiles (the dark deck shows in the channels) */
  tiles?: 'full' | 'lite';
}
export type Side = 'front' | 'back' | 'left' | 'right';

interface Slope {
  side: Side;
  /** inward horizontal direction (from the eave towards the ridge) */
  dir: THREE.Vector2;
  /** run from the eave line to the ridge line */
  run: number;
  s0: number;
  s1: number;
}

export class Roof {
  readonly s: Required<Omit<RoofSpec, 'omit'>> & { omit: Side[] };
  readonly slopes: Slope[];
  readonly rx: number; // half-length of the main ridge
  readonly gx: number; // xieshan: gable plane |x|
  constructor(spec: RoofSpec) {
    this.s = {
      sideRun: 0, pitch0: 0.42, pitch1: 0.78, lift: 0.35, sweep: 0.35, span: 0.35, omit: [], ridge: spec.tile, ridgeH: 0.8, ends: 'none',
      rafters: 2, overhang: 2.2, soffit: '#6e3238', rafter: '#80383f', tileScale: 1, cap: Infinity, tiles: 'full', ...spec,
    } as Roof['s'];
    const s = this.s;
    const H = s.yR - s.yE;
    // the main ridge: along x; for a hip roof slopes meet it at equal pitch, for a pyramid it is a point
    const runF = s.ez;
    this.rx = s.type === 'pyramid' ? 0 : Math.max(0, s.ex - s.ez);
    const runS = s.type === 'xieshan' ? runF : s.ex - this.rx;
    this.gx = s.type === 'xieshan' ? s.ex - (s.sideRun || runF * 0.45) : this.rx;
    const mk = (side: Side, dir: THREE.Vector2, run: number): Slope => {
      // quadratic section: mean pitch H/run, eave/ridge pitches in the spec's ratio
      const mean = H / run, r = s.pitch0 / (s.pitch0 + s.pitch1);
      return { side, dir, run, s0: 2 * mean * r, s1: 2 * mean * (1 - r) };
    };
    this.slopes = [mk('front', new THREE.Vector2(0, -1), runF), mk('back', new THREE.Vector2(0, 1), runF), mk('right', new THREE.Vector2(-1, 0), runS), mk('left', new THREE.Vector2(1, 0), runS)];
  }

  /** corner shape 0..1 along an eave, t = position / half-length (0 centre, 1 corner) */
  private corner(t: number) {
    const u = THREE.MathUtils.clamp((Math.abs(t) - (1 - this.s.span)) / this.s.span, 0, 1.4);
    return u * u * (1.2 - 0.2 * u);
  }
  /** horizontal distance inward from the slope's eave line (local plan coordinates lx, lz) */
  d(sl: Slope, lx: number, lz: number) {
    const s = this.s;
    switch (sl.side) {
      case 'front': return s.ez + s.sweep * this.corner(lx / s.ex) - lz;
      case 'back': return s.ez + s.sweep * this.corner(lx / s.ex) + lz;
      case 'right': return s.ex + s.sweep * this.corner(lz / s.ez) - lx;
      default: return s.ex + s.sweep * this.corner(lz / s.ez) + lx;
    }
  }
  /** along-eave coordinate t (-1..1) of a plan point for a slope */
  private t(sl: Slope, lx: number, lz: number) { return sl.side === 'front' || sl.side === 'back' ? lx / this.s.ex : lz / this.s.ez; }
  /** height of one slope's plane at a plan point */
  y(sl: Slope, lx: number, lz: number) {
    const d = this.d(sl, lx, lz);
    const dd = Math.max(d, 0);
    const prof = sl.s0 * dd + ((sl.s1 - sl.s0) * dd * dd) / (2 * sl.run) + (d < 0 ? sl.s0 * d : 0);
    const w = Math.max(0, 1 - dd / (0.75 * sl.run));
    return this.s.yE + this.s.lift * this.corner(this.t(sl, lx, lz)) * w * w + prof;
  }
  /** slopes that form the surface at a plan point (xieshan: no hip skirts inside the gables) */
  private active(lx: number) {
    if (this.s.type === 'xieshan' && Math.abs(lx) < this.gx) return this.slopes.slice(0, 2);
    return this.slopes;
  }
  /** roof height (top of the deck) at a plan point, and the slope that makes it */
  h(lx: number, lz: number): { y: number; sl: Slope } {
    let best = Infinity, bs = this.slopes[0];
    for (const sl of this.active(lx)) {
      const y = this.y(sl, lx, lz);
      if (y < best) { best = y; bs = sl; }
    }
    return { y: Math.min(best, this.s.cap), sl: bs };
  }
  inside(lx: number, lz: number) { return this.slopes.every((sl) => this.d(sl, lx, lz) >= -1e-6); }
  /** a point on a slope's eave line at along-eave coordinate t (-1..1), in local plan coordinates */
  eavePoint(side: Side, t: number): THREE.Vector2 {
    const s = this.s, c = s.sweep * this.corner(t);
    switch (side) {
      case 'front': return new THREE.Vector2(t * s.ex, s.ez + c);
      case 'back': return new THREE.Vector2(-t * s.ex, -(s.ez + c));
      case 'right': return new THREE.Vector2(s.ex + c, -t * s.ez);
      default: return new THREE.Vector2(-(s.ex + c), t * s.ez);
    }
  }
  /** surface normal (local) by finite differences on the slope `sl` */
  normal(sl: Slope, lx: number, lz: number) {
    const e = 0.05;
    const dx = (this.y(sl, lx + e, lz) - this.y(sl, lx - e, lz)) / (2 * e);
    const dz = (this.y(sl, lx, lz + e) - this.y(sl, lx, lz - e)) / (2 * e);
    return new THREE.Vector3(-dx, 1, -dz).normalize();
  }
  /** trace the hip between two slopes from the corner (t = +-1 on `a`) to where it meets the ridge or the gable */
  hip(a: Slope, b: Slope, cornerT: number, step = 0.12): THREE.Vector3[] {
    const s = this.s;
    const c = this.eavePoint(a.side, cornerT);
    // the corner of the two eave lines: walk along a's eave until b's distance is zero
    let p = c.clone();
    for (let i = 0; i < 40; i++) {
      const db = this.d(b, p.x, p.y);
      const n = b.dir.clone();
      p = p.addScaledVector(n, -db * 0.9);
      if (Math.abs(db) < 1e-4) break;
    }
    const out: THREE.Vector3[] = [];
    // march inward along the bisector of the two inward directions, correcting onto the crease
    const bis = a.dir.clone().add(b.dir).normalize();
    const perp = new THREE.Vector2(-bis.y, bis.x);
    const yTop = s.type === 'xieshan' ? this.y(a.side === 'left' || a.side === 'right' ? a : b, (Math.sign(p.x) || 1) * this.gx, 0) : Infinity;
    for (let k = 0; k < 400; k++) {
      // bisection along perp for y_a = y_b
      let lo = -1.5, hi = 1.5;
      const f = (o: number) => this.y(a, p.x + perp.x * o, p.y + perp.y * o) - this.y(b, p.x + perp.x * o, p.y + perp.y * o);
      const flo = f(lo);
      for (let it = 0; it < 30; it++) {
        const mid = (lo + hi) / 2;
        if (Math.sign(f(mid)) === Math.sign(flo)) lo = mid; else hi = mid;
      }
      const q = new THREE.Vector2(p.x + perp.x * lo, p.y + perp.y * lo);
      const y = this.y(a, q.x, q.y);
      // stop at the ridge (another slope lower), at the gable, or past the centre
      const top = this.h(q.x, q.y).y;
      if (k > 0 && (y > s.cap - 0.05 || top < y - 0.02 || y > yTop || Math.abs(q.x) < this.rx - 1e-3 && Math.abs(q.y) < 0.05)) break;
      if (s.type === 'xieshan' && Math.abs(q.x) < this.gx) break;
      out.push(new THREE.Vector3(q.x, y, q.y));
      p = q.addScaledVector(bis, step);
      if (Math.abs(p.x) > s.ex * 1.5) break;
    }
    return out;
  }
}

/** Builds a roof into the batch (tiles instanced, ridges, eave timbers, soffit, deck). */
const GILT = new THREE.Color('#e8b458');
/** the near level's end disc: an 8-sided plate at the end of each eave row (end disc and tile body in one) */
function nearDisc(scale: number) {
  const { r } = TILE(1);
  const g = new THREE.CylinderGeometry(r * 1.08 * scale, r * 1.08 * scale, 0.03 * scale, 8, 1);
  g.rotateX(Math.PI / 2);
  g.translate(0, 0.032 * scale, 0.003);
  return g;
}
export function buildRoof(B: Batch, spec: RoofSpec, level: 0 | 1 | 2 = 0): Roof {
  const g = buildRoofSteps(B, spec, level);
  for (;;) { const r = g.next(); if (r.done) return r.value; }
}
/** buildRoof as a generator that yields after the deck, each slope's tiles, the ridges and the eave timbers */
export function* buildRoofSteps(B: Batch, spec: RoofSpec, level: 0 | 1 | 2 = 0): Generator<void, Roof> {
  // a roof deeper than wide has its ridge front to back: build it turned and turn it back
  if (spec.ez > spec.ex && spec.type !== 'pyramid') {
    const T = new Batch();
    const omitMap: Record<Side, Side> = { front: 'left', left: 'back', back: 'right', right: 'front' };
    const r = yield* buildRoofSteps(T, { ...spec, x: 0, z: 0, ex: spec.ez, ez: spec.ex, omit: (spec.omit ?? []).map((o) => omitMap[o]), sideName: { left: 'front', back: 'left', right: 'back', front: 'right' } }, level);
    // local (x, z) of the turned roof -> building: x' = -z, z' = x  (its front becomes our right)
    const m = new THREE.Matrix4().makeRotationY(Math.PI / 2).setPosition(spec.x, 0, spec.z);
    B.absorb(T, m);
    return r;
  }
  const R = new Roof(spec);
  const s = R.s;
  const ox = s.x, oz = s.z;
  const T = TILE(s.tileScale);
  const tileCol = new THREE.Color(s.tile);
  const W = (lx: number, y: number, lz: number) => new THREE.Vector3(ox + lx, y, oz + lz);
  const lite = s.tiles === 'lite';
  // tile pieces are instanced per building side (front, back, left, right): with each slope's plane
  // recorded (Batch.cullPlane), the level hides a side's tiles when the camera is below every one of its
  // slopes' planes (the back slopes from the street in front, the far hip ends), which no camera can see
  const placers = new Map<string, (m: THREE.Matrix4, c?: THREE.Color) => void>();
  const geos: Record<string, () => THREE.BufferGeometry> = {
    coverLite: () => coverTile(s.tileScale, 4), cover: () => coverTile(s.tileScale), coverEnd: () => coverTileEnd(s.tileScale, 'body'),
    endDisc: () => coverTileEnd(s.tileScale, 'disc'), endDiscLo: () => nearDisc(s.tileScale), pan: () => panTile(s.tileScale), drip: () => dripTile(s.tileScale),
  };
  const mats: Record<string, string> = { endDisc: 'giltBronze', endDiscLo: 'giltBronze', pan: 'glazePan' };
  let side: Side = 'front';
  const P = (kind: string) => {
    const key = kind + s.tileScale + ':' + side;
    let f = placers.get(key);
    if (!f) placers.set(key, (f = B.proto(key, mats[kind] ?? 'glaze', geos[kind](), false)));
    return f;
  };
  const placeCover = (m: THREE.Matrix4, c: THREE.Color) => P(lite ? 'coverLite' : 'cover')(m, c);
  // eave cover tiles end in gilt discs (photographs 2017-05-03, 2025-03-02: a line of gold discs along every eave)
  const putNearDisc = (m: THREE.Matrix4, c: THREE.Color) => P('endDiscLo')(m, c);
  const placeCoverEnd = (m: THREE.Matrix4, c: THREE.Color) => { P('coverEnd')(m, c); P('endDisc')(m, GILT.clone().multiplyScalar(0.9 + 0.1 * rnd())); };
  const placePan = (m: THREE.Matrix4, c: THREE.Color) => P('pan')(m, c);
  const placeDrip = (m: THREE.Matrix4, c: THREE.Color) => P('drip')(m, c);
  const placeRidge = B.proto('ridgeSeg', 'glaze', ridgeSegment());
  const rnd = mulberry(Math.round(ox * 31 + oz * 17 + s.yE * 7));
  // per-tile glaze variation: lightness +-6 %, a slight warm/cool drift, the odd replaced tile
  const vary = () => {
    const c = tileCol.clone();
    const l = 0.94 + rnd() * 0.12, w = (rnd() - 0.5) * 0.04;
    c.r *= l * (1 + w); c.g *= l; c.b *= l * (1 - w);
    if (rnd() < 0.012) c.multiplyScalar(0.82);
    return c;
  };

  // ---- the deck under the tiles (also the far roof), on a grid that follows the curved outline
  {
    const step = level === 0 ? 0.35 : level === 1 ? 0.8 : 2.2;
    const N = Math.max(4, Math.ceil((s.ex * 2) / step)), M = Math.max(4, Math.ceil((s.ez * 2) / step));
    const pos: number[] = [], idx: number[] = [];
    const sw = (t: number) => { const u = THREE.MathUtils.clamp((Math.abs(t) - (1 - s.span)) / s.span, 0, 1.4); return s.sweep * u * u * (1.2 - 0.2 * u); };
    for (let j = 0; j <= M; j++)
      for (let i = 0; i <= N; i++) {
        const a = -1 + (2 * i) / N, b = -1 + (2 * j) / M;
        const lx = a * (s.ex + Math.abs(a) ** 6 * sw(b)), lz = b * (s.ez + Math.abs(b) ** 6 * sw(a));
        pos.push(ox + lx, R.h(lx, lz).y - 0.03, oz + lz);
      }
    for (let j = 0; j < M; j++)
      for (let i = 0; i < N; i++) {
        const a = j * (N + 1) + i, b = a + 1, c = a + N + 1, d = c + 1;
        idx.push(a, c, b, b, c, d);
      }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setIndex(idx);
    g.computeVertexNormals();
    // deck: dark tile-coloured under the tile pieces (the gaps between tiles); at the near level it is the roof
    B.add('roofDeck', g, level === 0 ? tileCol.clone().multiplyScalar(0.35) : tileCol.clone().multiplyScalar(0.8), 1, 'metric');
  }
  if (level === 2) return R; // far: the roof surface only

  // ---- tile rows down each slope
  const pitch = T.pitch, step = T.step;
  const sides: Side[] = ['front', 'back', 'right', 'left'];
  // near level: each cover-tile row is one low-poly strip (the courses' ridges and shadow lines from afar)
  const strips = new Map<Side, THREE.BufferGeometry[]>(); // per building side, culled like the tile pieces
  yield;
  for (const sl of level === 0 || (level === 1 && s.strips !== false) ? R.slopes : []) {
    yield;
    if (s.omit.includes(sl.side)) continue;
    side = s.sideName ? s.sideName[sl.side] : sl.side;
    // the slope's plane at its steepest (top) tile: the most a camera can see of it
    let topY = -Infinity;
    const topP = new THREE.Vector3(), topN = new THREE.Vector3();
    const along = sl.side === 'front' || sl.side === 'back' ? s.ex : s.ez;
    const n = Math.floor((2 * along * 1.12) / pitch);
    for (let i = -n / 2; i <= n / 2; i++) {
      for (const kind of (level === 0 ? ['pan', 'cover'] : ['cover']) as ('pan' | 'cover')[]) {
        const rowPts: [THREE.Vector3, THREE.Vector3][] = [];
        const off = kind === 'pan' ? (i + 0.5) * pitch : i * pitch;
        const t = off / along;
        if (Math.abs(t) > 1.12) continue;
        const e = R.eavePoint(sl.side, t);
        if (!R.inside(e.x - sl.dir.x * 0.001, e.y - sl.dir.y * 0.001) && Math.abs(t) > 1) continue;
        // walk up the row
        const dir = sl.dir.clone();
        // rows near the corners fan: lean the row towards the corner's bisector
        const tc = THREE.MathUtils.clamp((Math.abs(t) - 0.82) / 0.3, 0, 1);
        if (tc > 0) {
          const other = R.slopes.find((o) => o !== sl && Math.abs(o.dir.dot(sl.dir)) < 0.5 && Math.sign(t) === Math.sign(sideSign(sl.side, o.side)))!;
          if (other) dir.addScaledVector(other.dir, -0.35 * tc * tc).normalize();
        }
        for (let k = 0; k < 400; k++) {
          const dd = k * step + (kind === 'pan' ? 0.0 : 0.0);
          const p = e.clone().addScaledVector(dir, dd);
          const hh = R.h(p.x, p.y);
          if (hh.sl !== sl && k > 0) break; // crossed a hip
          if (!R.inside(p.x, p.y) && k > 0) break;
          if (s.type !== 'pyramid' && R.d(sl, p.x, p.y) > sl.run - 0.2 * s.tileScale - (s.ridgeH > 0 ? 0.12 : 0)) break; // the ridge
          const y = R.y(sl, p.x, p.y);
          if (y > s.cap - 0.06) break;
          // frame: z down-slope, y the surface normal
          const p2 = p.clone().addScaledVector(dir, 0.1);
          const down = new THREE.Vector3(p.x - p2.x, y - R.y(sl, p2.x, p2.y), p.y - p2.y).normalize();
          const N = R.normal(sl, p.x, p.y);
          const X = new THREE.Vector3().crossVectors(N, down).normalize();
          const Y = new THREE.Vector3().crossVectors(down, X).normalize();
          const o = W(p.x, y, p.y);
          const m = new THREE.Matrix4().makeBasis(X, Y, down).setPosition(o);
          if (y > topY) { topY = y; topP.copy(o); topN.copy(Y); }
          if (level === 1) {
            if (k % 3 === 0) rowPts.push([o, Y.clone()]);
            // the gilt end discs stay at the near level: the gold dotted line along each eave reads from across the road
            if (k === 0 && kind === 'cover') putNearDisc(m, GILT);
            continue;
          }
          if (kind === 'pan') { if (k === 0) placeDrip(m, vary()); else if (!lite) placePan(m, vary()); }
          else (k === 0 ? placeCoverEnd : placeCover)(m, vary());
        }
        if (level === 1 && rowPts.length > 1) {
          const r = T.r;
          const prof: [number, number][] = [[-r, 0], [-r * 0.7, r * 0.75], [0, r * 1.05], [r * 0.7, r * 0.75], [r, 0]];
          const path = rowPts.map(([o]) => o.clone());
          const ups = rowPts.map(([, y]) => y);
          if (!strips.has(side)) strips.set(side, []);
          strips.get(side)!.push(sweep(prof, path, { up: (q) => ups[q] }));
        }
      }
    }
    // planes a little below the tiles' top, so a camera grazing the slope still sees it
    if (topY > -Infinity) {
      for (const kind of Object.keys(geos)) B.cullPlane(kind + s.tileScale + ':' + side, topP.clone().addScaledVector(topN, -0.3), topN);
      B.cullPlane('strips:' + side, topP.clone().addScaledVector(topN, -0.3), topN);
    }
  }
  for (const [sd, list] of strips) if (list.length) B.add('roofDeck|strips:' + sd, mergeIndexed(list), tileCol.clone().multiplyScalar(0.9), 1, 'metric');

  yield;
  // ---- ridges: rigid ridge segments along the main ridge, the hips and the gable edges
  const ridgeCol = new THREE.Color(s.ridge);
  const segLen = 0.42;
  const layRidge = (pts: THREE.Vector3[], scale: number) => {
    // resample by arc length and place segments
    if (pts.length < 2) return;
    const L: number[] = [0];
    for (let i = 1; i < pts.length; i++) L.push(L[i - 1] + pts[i].distanceTo(pts[i - 1]));
    const total = L[L.length - 1];
    const at = (d: number) => {
      let i = 1;
      while (i < L.length - 1 && L[i] < d) i++;
      const f = (d - L[i - 1]) / Math.max(1e-6, L[i] - L[i - 1]);
      return pts[i - 1].clone().lerp(pts[i], THREE.MathUtils.clamp(f, 0, 1));
    };
    const n = Math.max(1, Math.round(total / (segLen * scale)));
    for (let k = 0; k < n; k++) {
      const a = at((k * total) / n), b = at(((k + 1) * total) / n);
      const Z = b.clone().sub(a);
      const len = Z.length();
      Z.normalize();
      const X = new THREE.Vector3().crossVectors(new THREE.Vector3(0, 1, 0), Z).normalize();
      const Y = new THREE.Vector3().crossVectors(Z, X).normalize();
      const m = new THREE.Matrix4().makeBasis(X.multiplyScalar(scale), Y.multiplyScalar(scale), Z.multiplyScalar(len / segLen)).setPosition(W(a.x, a.y - 0.04, a.z));
      placeRidge(m, ridgeCol.clone().multiplyScalar(0.96 + rnd() * 0.08));
    }
  };
  const ridgeScale = s.ridgeH / 0.8;
  if (s.type !== 'pyramid' && s.ridgeH > 0 && s.cap === Infinity) {
    const yR = R.h(0, 0).y;
    const ends = s.type === 'xieshan' ? R.gx + 0.15 : R.rx + 0.05;
    layRidge([new THREE.Vector3(-ends, yR, 0), new THREE.Vector3(ends, yR, 0)], ridgeScale);
  }
  const hipScale = Math.max(0.35, ridgeScale * 0.55);
  const hips: THREE.Vector3[][] = [];
  for (const [a, b, t] of [[0, 2, 1], [0, 3, -1], [1, 2, -1], [1, 3, 1]] as [number, number, number][]) {
    const h = R.hip(R.slopes[a], R.slopes[b], t);
    if (h.length > 1) { hips.push(h); layRidge(h, hipScale); }
  }
  // xieshan: the gable-edge ridges run down the front and back slopes at the gable plane
  if (s.type === 'xieshan') {
    for (const sx of [-1, 1]) {
      const sideSl = R.slopes[sx > 0 ? 2 : 3];
      const zEnd = s.ez - R.d(sideSl, sx * R.gx, 0) * 0; // to the gable's foot
      for (const sz of [-1, 1]) {
        const pts: THREE.Vector3[] = [];
        for (let k = 0; k <= 30; k++) {
          const lz = sz * (k / 30) * zEnd * 0.98;
          const yy = R.y(R.slopes[sz > 0 ? 0 : 1], sx * R.gx, lz);
          if (yy < R.y(sideSl, sx * R.gx, lz) - 0.01) break;
          pts.push(new THREE.Vector3(sx * (R.gx + 0.12), yy, lz));
        }
        layRidge(pts, hipScale);
      }
      gable(B, R, sx, ox, oz, s);
    }
  }

  // ---- ridge ends: gilt bronze chiwei fins (main ridge), beast-head ends on the hips
  if (s.ends === 'chiwei' && s.type !== 'pyramid' && s.cap === Infinity) {
    const yR = R.h(0, 0).y + 0.62 * ridgeScale;
    const ends = s.type === 'xieshan' ? R.gx + 0.15 : R.rx + 0.05;
    for (const sx of [-1, 1]) {
      const g = chiwei(1.9 * ridgeScale);
      g.scale(-sx, 1, 1); // local +x points to the ridge's centre: the curl and the fins turn inward at both ends
      if (sx > 0) flipIndex(g);
      g.translate(ox + sx * ends, yR, oz);
      B.add('giltBronze', g, '#f0c060', 1, 'metric');
    }
  }
  const putHipEnd = B.proto('hipEnd', 'glaze', hipEndGeo());
  for (const h of hips) {
    const a = h[0], b = h[Math.min(3, h.length - 1)];
    const yaw = Math.atan2(a.x - b.x, a.z - b.z);
    const pitchA = Math.atan2(b.y - a.y, Math.hypot(b.x - a.x, b.z - a.z));
    placeHipEnd(putHipEnd, W(a.x, a.y - 0.02, a.z), yaw, pitchA, hipScale, ridgeCol);
  }
  if (s.type === 'pyramid') {
    // a gilt finial at the apex (a jewel on a lotus drum)
    const y0 = R.h(0, 0).y - 0.1;
    B.add('giltBronze', finial(s.ex * 0.22).translate(ox, y0, oz), '#f0c060', 1, 'metric');
  }

  // ---- eave timbers: fascia, flying rafters and eave rafters with gilded caps, soffit boards
  yield;
  eaveTimbers(B, R, ox, oz, level);
  return R;
}

function sideSign(a: Side, b: Side) {
  // for a row at the + end of slope a, which neighbour slope lies there
  if (a === 'front') return b === 'right' ? 1 : -1;
  if (a === 'back') return b === 'left' ? 1 : -1;
  if (a === 'right') return b === 'back' ? 1 : -1;
  return b === 'front' ? 1 : -1;
}

function flipIndex(g: THREE.BufferGeometry) {
  const I = g.index!;
  for (let i = 0; i < I.count; i += 3) { const t = I.getX(i + 1); I.setX(i + 1, I.getX(i + 2)); I.setX(i + 2, t); }
  g.computeVertexNormals();
}

/** gable of a xieshan roof: the triangular pediment set in, bargeboards with a hanging-fish ornament */
function gable(B: Batch, R: Roof, sx: number, ox: number, oz: number, s: Roof['s']) {
  const sideSl = R.slopes[sx > 0 ? 2 : 3];
  const gx = R.gx;
  const yFoot = R.y(sideSl, sx * gx, 0);
  const pts: [number, number][] = [];
  for (let k = 0; k <= 24; k++) {
    const lz = -s.ez + (2 * s.ez * k) / 24;
    const y = Math.min(R.y(R.slopes[0], sx * gx, lz), R.y(R.slopes[1], sx * gx, lz));
    if (y >= yFoot - 0.001) pts.push([lz, y]);
  }
  if (pts.length < 3) return;
  // simpler: build the pediment as a fan in the gable plane, set in 0.45 m from the bargeboards
  const pos: number[] = [], idx: number[] = [];
  const inset = sx * (gx - 0.45);
  pos.push(ox + inset, yFoot, oz);
  for (const [lz, y] of pts) pos.push(ox + inset, y - 0.1, oz + lz);
  for (let i = 1; i < pts.length; i++) idx.push(0, sx > 0 ? i : i + 1, sx > 0 ? i + 1 : i);
  const ped = new THREE.BufferGeometry();
  ped.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  ped.setIndex(idx);
  ped.computeVertexNormals();
  B.add('lacquerShade', ped, '#7c3a40', 0.75);
  // bargeboards (bofeng): a plank following each slope just under the gable-edge tiles
  for (const sz of [-1, 1]) {
    const path: THREE.Vector3[] = [];
    for (const [lz, y] of pts) if (Math.sign(lz) === sz || Math.abs(lz) < 1e-6) path.push(new THREE.Vector3(ox + sx * (gx + 0.05), y - 0.16, oz + lz));
    if (path.length > 1) B.add('lacquer', sweep([[-0.04, -0.34], [0.04, -0.34], [0.04, 0.02], [-0.04, 0.02]], sz > 0 ? path : path.reverse(), { closed: true }), '#8a3e46', 0.9, 'metric');
  }
  // hanging fish (xuanyu) at the apex
  const apex = pts.reduce((a, b) => (b[1] > a[1] ? b : a));
  const fish = new THREE.Shape();
  fish.moveTo(-0.3, 0); fish.lineTo(0.3, 0); fish.quadraticCurveTo(0.34, -0.5, 0.12, -0.85); fish.lineTo(0, -1.0); fish.lineTo(-0.12, -0.85); fish.quadraticCurveTo(-0.34, -0.5, -0.3, 0);
  const fg = new THREE.ExtrudeGeometry(fish, { depth: 0.05, bevelEnabled: true, bevelThickness: 0.01, bevelSize: 0.01, bevelSegments: 1, curveSegments: 6 });
  fg.rotateY(Math.PI / 2);
  fg.translate(ox + sx * (gx + 0.11), apex[1] - 0.3, oz + apex[0]);
  B.add('gold', fg, '#ffffff', 1);
}

/**
 * Tang ridge-end fin (chiwei; shibi in Japan, where the temple's gilt bronze pair was cast): a tall fin
 * whose smooth back sweeps up from the ridge end and curls inward at the top; the inner edge, facing the
 * ridge, climbs in stepped fins; the sides carry raised bands following the back. Thick at the foot (the
 * ridge's width), thinner at the top. Local frame: x inward along the ridge, y up, base on the ridge top.
 */
export function chiwei(h: number): THREE.BufferGeometry {
  const w = h * 0.55;
  const back = new THREE.CubicBezierCurve(new THREE.Vector2(-w * 0.6, 0), new THREE.Vector2(-w * 0.72, h * 0.4), new THREE.Vector2(-w * 0.55, h * 0.82), new THREE.Vector2(-w * 0.1, h * 1.0));
  const curl = new THREE.CubicBezierCurve(new THREE.Vector2(-w * 0.1, h * 1.0), new THREE.Vector2(w * 0.12, h * 1.05), new THREE.Vector2(w * 0.32, h * 0.95), new THREE.Vector2(w * 0.36, h * 0.8));
  const sh = new THREE.Shape();
  sh.moveTo(w * 0.42, 0);
  sh.lineTo(-w * 0.6, 0);
  for (const p of back.getPoints(14).slice(1)) sh.lineTo(p.x, p.y);
  for (const p of curl.getPoints(10).slice(1)) sh.lineTo(p.x, p.y);
  // inner edge: down from the curl's lip in stepped fins to the foot
  const steps = 7;
  const topY = h * 0.74, x0 = w * 0.3, x1 = w * 0.42;
  for (let i = 0; i < steps; i++) {
    const ya = topY * (1 - i / steps), yb = topY * (1 - (i + 1) / steps);
    const xa = x0 + (x1 - x0) * (i / steps);
    sh.lineTo(xa - w * 0.12, ya); // the notch
    sh.lineTo(xa + w * 0.02, ya - (ya - yb) * 0.35); // the fin's tip
    sh.lineTo(xa - w * 0.06, yb);
  }
  sh.lineTo(w * 0.42, 0);
  const T = h * 0.2;
  const g = new THREE.ExtrudeGeometry(sh, { depth: T, bevelEnabled: true, bevelThickness: h * 0.03, bevelSize: h * 0.025, bevelSegments: 2, curveSegments: 6 });
  g.translate(0, 0, -T / 2);
  // taper: full ridge width at the foot, about half at the top
  const P = g.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < P.count; i++) P.setZ(i, P.getZ(i) * (1 - 0.45 * Math.min(1, P.getY(i) / h)));
  g.computeVertexNormals();
  const parts: THREE.BufferGeometry[] = [g];
  // raised bands on both faces, following the back at two offsets
  for (const off of [0.16, 0.3]) {
    const pts = back.getPoints(16).map((p) => new THREE.Vector2(p.x + w * off * (1 - p.y / (h * 1.3)), p.y)).filter((p) => p.y < h * 0.9);
    for (const sz of [-1, 1]) {
      const path = pts.map((p) => new THREE.Vector3(p.x, p.y, sz * ((T / 2 + h * 0.03) * (1 - 0.45 * Math.min(1, p.y / h)) + 0.004)));
      parts.push(sweep([[-h * 0.018, 0], [h * 0.018, 0], [h * 0.012, h * 0.02], [-h * 0.012, h * 0.02]], path, { closed: true, up: () => new THREE.Vector3(0, 0, sz) }));
    }
  }
  // a row of bosses down the band nearest the back
  for (let i = 0; i < 8; i++) {
    const p = back.getPoint(0.08 + i * 0.1);
    for (const sz of [-1, 1]) {
      const b = new THREE.SphereGeometry(h * 0.02, 6, 4);
      b.translate(p.x + w * 0.08, p.y, sz * ((T / 2 + h * 0.03) * (1 - 0.45 * Math.min(1, p.y / h)) + 0.006));
      parts.push(b);
    }
  }
  return mergeIndexed(parts);
}

function mergeIndexed(parts: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const pos: number[] = [], nor: number[] = [], uv: number[] = [], idx: number[] = [];
  for (const p of parts) {
    const g = p;
    if (!g.attributes.normal) g.computeVertexNormals();
    const base = pos.length / 3;
    pos.push(...(g.attributes.position.array as Float32Array));
    nor.push(...(g.attributes.normal.array as Float32Array));
    if (g.attributes.uv) uv.push(...(g.attributes.uv.array as Float32Array)); else for (let i = 0; i < g.attributes.position.count; i++) uv.push(0, 0);
    if (g.index) for (let i = 0; i < g.index.count; i++) idx.push(base + g.index.getX(i));
    else for (let i = 0; i < g.attributes.position.count; i++) idx.push(base + i);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  return g;
}
export { mergeIndexed };

/**
 * End plate of a hip ridge (onigawara, the Japanese form of the beast-head tile: the temple's tiles and
 * ornaments come from Nara): a shield-shaped plate standing across the ridge end, a raised rim, a boss
 * and two horn-like flanges, on a short stack of ridge tiles. Local frame: z down the hip, base at y = 0.
 */
function hipEndGeo(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const sh = new THREE.Shape();
  sh.moveTo(-0.26, 0); sh.lineTo(0.26, 0); sh.lineTo(0.3, 0.32); sh.quadraticCurveTo(0.34, 0.5, 0.2, 0.6);
  sh.quadraticCurveTo(0.1, 0.72, 0, 0.66); sh.quadraticCurveTo(-0.1, 0.72, -0.2, 0.6); sh.quadraticCurveTo(-0.34, 0.5, -0.3, 0.32); sh.closePath();
  const plate = new THREE.ExtrudeGeometry(sh, { depth: 0.08, bevelEnabled: true, bevelThickness: 0.02, bevelSize: 0.02, bevelSegments: 2, curveSegments: 6 });
  plate.translate(0, 0, 0.12);
  parts.push(plate);
  // the boss and its ring
  const boss = new THREE.SphereGeometry(0.09, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2);
  boss.rotateX(Math.PI / 2); boss.translate(0, 0.33, 0.22);
  parts.push(boss);
  const ring = new THREE.TorusGeometry(0.14, 0.018, 6, 18);
  ring.translate(0, 0.33, 0.22);
  parts.push(ring);
  // horn flanges at the top corners
  for (const sx of [-1, 1]) {
    const hn = new THREE.ConeGeometry(0.05, 0.22, 6);
    hn.rotateZ(sx * 0.7); hn.translate(sx * 0.24, 0.68, 0.16);
    parts.push(hn);
  }
  // ridge stack behind the plate
  const st = new THREE.BoxGeometry(0.34, 0.36, 0.3);
  st.translate(0, 0.18, -0.04);
  parts.push(st);
  return mergeIndexed(parts);
}
function placeHipEnd(put: (m: THREE.Matrix4, c?: THREE.Color) => void, p: THREE.Vector3, yaw: number, pitch: number, sc: number, c: THREE.Color) {
  put(place(p.x, p.y, p.z, yaw, -pitch, 0, sc * 1.1), c);
}

/** gilt finial for a pyramid roof: lotus drum, jewel, flame */
export function finial(sz: number): THREE.BufferGeometry {
  const s = Math.max(0.5, sz);
  const prof: [number, number][] = [[0.0, 0], [0.42, 0], [0.46, 0.08], [0.34, 0.16], [0.42, 0.3], [0.3, 0.42], [0.16, 0.48], [0.2, 0.6], [0.26, 0.74], [0.24, 0.9], [0.14, 1.02], [0.1, 1.08], [0.14, 1.18], [0.06, 1.36], [0.0, 1.46]];
  const g = new THREE.LatheGeometry(prof.map(([r, y]) => new THREE.Vector2(r * s, y * s)), 16);
  return g;
}

/** fascia, rafters, soffit along all four eaves */
function eaveTimbers(B: Batch, R: Roof, ox: number, oz: number, level: 0 | 1) {
  const s = R.s;
  const putFly = B.proto('flyRafter', 'lacquerShade', flyRafter(), false);
  const putRound = B.proto('roundRafter', 'lacquerShade', roundRafter(), false);
  const putCap = B.proto('rafterCap', 'gold', rafterCap(), false);
  const putCapR = B.proto('rafterCapR', 'gold', rafterCapRound(), false);
  const rCol = new THREE.Color(s.rafter);
  const spacing = 0.32 * s.tileScale;
  for (const sl of R.slopes) {
    if (s.omit.includes(sl.side)) continue;
    const along = sl.side === 'front' || sl.side === 'back' ? s.ex : s.ez;
    // fascia: the eave board under the tile edge, along the whole eave including the corners
    const path: THREE.Vector3[] = [];
    for (let k = 0; k <= 60; k++) {
      const t = -1 + (2 * k) / 60;
      const e = R.eavePoint(sl.side, t);
      const back = e.clone().addScaledVector(sl.dir, 0.06);
      path.push(new THREE.Vector3(ox + back.x, R.y(sl, e.x, e.y) - 0.07, oz + back.y));
    }
    B.add('lacquerShade', sweep([[-0.0, 0], [0.06, 0], [0.06, -0.16], [0.0, -0.16]], path.map((p) => p), { closed: true }), '#76363d', 0.85, 'metric');
    // rafters perpendicular to the eave, fanning near the corners (hero level only)
    const n = level > 0 || s.rafters <= 0 ? -1 : Math.floor((2 * along) / spacing);
    for (let i = 0; i <= n; i++) {
      const t = -1 + (2 * i) / n;
      if (Math.abs(t) > 0.94) continue;
      const e = R.eavePoint(sl.side, t);
      const dir = sl.dir.clone();
      const tc = THREE.MathUtils.clamp((Math.abs(t) - 0.6) / 0.4, 0, 1);
      if (tc > 0) {
        // corner rafters fan: their inner ends converge on the wall corner behind the eave corner
        const ce = R.eavePoint(sl.side, Math.sign(t));
        const other = R.slopes.find((o) => Math.abs(o.dir.dot(sl.dir)) < 0.5 && R.d(o, ce.x, ce.y) < 0.6)!;
        const wc = ce.clone().addScaledVector(sl.dir, s.overhang).addScaledVector(other ? other.dir : sl.dir, s.overhang);
        const toC = wc.sub(e).normalize();
        dir.lerp(toC, tc * tc).normalize();
      }
      // flying rafter: end 0.12 inside the fascia, under the deck, pitched with the roof near the eave
      const env = (q: THREE.Vector2) => Math.min(R.y(sl, q.x, q.y), R.h(q.x, q.y).y);
      const p0 = e.clone().addScaledVector(sl.dir, 0.12);
      const y0 = env(p0) - 0.2;
      const p1 = p0.clone().addScaledVector(dir, 0.35);
      const pitch = Math.atan2(env(p1) - 0.2 - y0, 0.35);
      if (pitch < -0.1 || pitch > 0.9) continue; // off the slope (a hip or gable corner)
      const yaw = Math.atan2(-dir.x, -dir.y);
      // short slopes (a hip-and-gable's side skirt) get shorter rafters and no lower tier
      const short = s.type === 'xieshan' && (sl.side === 'left' || sl.side === 'right');
      const lenF = short ? Math.max(0.4, Math.min(1, (s.ex - R.gx - 0.3) / 1.1)) : 1;
      const m = place(ox + p0.x, y0, oz + p0.y, yaw, pitch, 0, s.tileScale).multiply(new THREE.Matrix4().makeScale(1, 1, lenF));
      putFly(m, rCol);
      putCap(place(ox + p0.x, y0, oz + p0.y, yaw, pitch, 0, s.tileScale));
      if (s.rafters > 1 && !short && tc < 0.7) {
        // round eave rafter: one tier lower, ends 0.42 further in
        const q0 = p0.clone().addScaledVector(dir, 0.42 * s.tileScale);
        const yq = env(q0) - 0.36 * s.tileScale;
        const mq = place(ox + q0.x, yq, oz + q0.y, yaw, pitch * 0.85, 0, s.tileScale);
        putRound(mq, rCol);
        putCapR(mq);
      }
    }
    // soffit boards over the rafters (seen between them from below): a strip from the eave in to the wall line
    const soff: THREE.Vector3[][] = [];
    for (let k = 0; k <= 40; k++) {
      const t = -0.99 + (1.98 * k) / 40;
      const e = R.eavePoint(sl.side, t);
      const row: THREE.Vector3[] = [];
      // on a hip-and-gable roof the side soffits stop short of the gable plane
      const depth = s.type === 'xieshan' && (sl.side === 'left' || sl.side === 'right') ? Math.min(s.overhang, s.ex - R.gx - 0.25) : s.overhang;
      for (let j = 0; j <= 4; j++) {
        const q = e.clone().addScaledVector(sl.dir, 0.05 + (depth * j) / 4);
        row.push(new THREE.Vector3(ox + q.x, Math.min(R.y(sl, q.x, q.y), R.h(q.x, q.y).y) - 0.12, oz + q.y));
      }
      soff.push(row);
    }
    B.add('lacquerShade', grid(soff, true), s.soffit, 0.55, 'metric');
  }
  void box;
}

/** a grid mesh from rows of points; `down` faces the normals downward */
export function grid(rows: THREE.Vector3[][], down = false): THREE.BufferGeometry {
  const pos: number[] = [], idx: number[] = [];
  const nr = rows.length, nc = rows[0].length;
  for (const r of rows) for (const p of r) pos.push(p.x, p.y, p.z);
  for (let i = 0; i < nr - 1; i++)
    for (let j = 0; j < nc - 1; j++) {
      const a = i * nc + j, b = a + 1, c = a + nc, d = c + 1;
      if (down) idx.push(a, b, c, b, d, c); else idx.push(a, c, b, b, c, d);
    }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  // make sure the normals face the intended way
  const N = g.attributes.normal as THREE.BufferAttribute;
  let sy = 0;
  for (let i = 0; i < N.count; i++) sy += N.getY(i);
  if ((sy < 0) !== down) { flipIndex(g); }
  return g;
}

// rafter prototypes: local z = towards the eave (the end face at z = 0), body runs to -z
function flyRafter() { const g = new THREE.BoxGeometry(0.1, 0.1, 1.1); g.translate(0, -0.05, -0.55); return g; }
function roundRafter() { const g = new THREE.CylinderGeometry(0.065, 0.065, 1.4, 7, 1, true); g.rotateX(Math.PI / 2); g.translate(0, -0.065, -0.7); return g; }
function rafterCap() { const g = new THREE.BoxGeometry(0.104, 0.104, 0.012); g.translate(0, -0.05, 0.004); return g; }
function rafterCapRound() { const g = new THREE.CylinderGeometry(0.068, 0.068, 0.012, 8, 1); g.rotateX(Math.PI / 2); g.translate(0, -0.065, 0.004); return g; }

export function mulberry(a: number) {
  return () => {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Sets a roof's eave height so that its deck passes `deckY` above the outer eave purlin, which stands
 * `purlinOut` outside the column line; the eave line is `overhang` outside the column line (hx, hz).
 * `rise` is eave-to-ridge. Returns the full spec.
 */
export function fitRoof(spec: Omit<RoofSpec, 'yE' | 'yR' | 'ex' | 'ez'> & { hx: number; hz: number; overhang: number; purlinOut: number; deckY: number; rise: number }): RoofSpec {
  const ex = spec.hx + spec.overhang, ez = spec.hz + spec.overhang;
  const probe = new Roof({ ...spec, ex, ez, yE: 0, yR: spec.rise, lift: 0, sweep: 0 });
  const d = spec.overhang - spec.purlinOut;
  const y = probe.y(probe.slopes[0], 0, ez - d);
  return { ...spec, ex, ez, yE: spec.deckY - y, yR: spec.deckY - y + spec.rise, overhang: spec.overhang };
}

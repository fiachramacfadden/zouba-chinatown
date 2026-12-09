// Hero ground: the street floor of chosen stretches, built from data in three passes.
//
//   1. section  (tools/hero_ground/derive_streets.py -> public/data/hero_ground/stretches.json, read here)
//   2. layout   (layout.ts: cracks, patches, trench, covers, stains, wear, puddle basins, damp; fixed seed)
//   3. build    (geometry.ts + materials.ts + objects.ts + scatter.ts)
//
// Opt-in: the engine builds it only with ?heroGround=1 (or localStorage zb.heroGround = '1'). It then hides
// the old floor inside each stretch (streetscape.ts reads heroGroundMask). Method and costs:
// docs/ground/HERO_GROUND_METHOD.md.
import * as THREE from 'three';
import { buildSection, stretchMatrix, lineAt, type StretchData, type P2, KERB_TOP, PAVE_Y, type Section } from './stretch';
import { buildLayout, TEXEL_HIGH, TEXEL_LOW, type Layout, type Cover } from './layout';
import { Builder, surfaceGrid, sweepKerb, drainSlabs, grating, coverPlate, ribbon, dashed, tactile, type Hole } from './geometry';
import { makeAsphaltMaterial, makePavingMaterial } from './materials';
import { makeObjectsMaterial } from './objects';
import { buildScatter } from './scatter';
import { SHARED_TEXTURE_MB, heroTexturesReady, type HeroTier } from './textures';
import { HeroReflection, heroWet } from './wet';

export { heroWet, HeroReflection };

export interface HeroStretch {
  data: StretchData;
  sec: Section;
  layout: Layout;
  group: THREE.Group;
  stats: Record<string, number | string>;
}

export { heroGroundEnabled } from './switch';

export async function loadStretches(url = '/data/hero_ground/stretches.json'): Promise<StretchData[]> {
  const j = await (await fetch(url)).json();
  return j.stretches as StretchData[];
}

/** world-space outlines (x, z rings) of the stretches: the old floor is hidden inside them */
export function stretchOutlines(list: HeroStretch[]): P2[][] {
  return list.map(({ data: d, sec }) => {
    const ring: P2[] = [];
    const { s0, s1 } = d;
    for (let s = s0; s <= s1 + 1e-6; s += 1) ring.push([s, sec.edgeR(s)]);
    for (let s = s1; s >= s0 - 1e-6; s -= 1) ring.push([s, sec.edgeL(s)]);
    const [ux, uz] = d.u;
    return ring.map(([s, c]) => [d.O[0] + s * ux - c * uz, d.O[1] + s * uz + c * ux] as P2);
  });
}

const STYLE: Record<string, { c: number; w: number; dash?: [number, number]; dbl?: number }> = {
  // LTA lane-marking codes (as in ltaRoadPaint.ts; widths and dashes, docs/ground/REFS.md)
  A: { c: 0, w: 0.1, dash: [1, 1] },
  B: { c: 0, w: 0.1, dash: [2, 4] },
  C: { c: 0, w: 0.1, dash: [4, 2] },
  F: { c: 0, w: 0.15 },
  G: { c: 1, w: 0.15 },
  I: { c: 1, w: 0.1, dbl: 0.2 },
  J: { c: 0, w: 0.3 },
  L: { c: 1, w: 0.3 },
  M: { c: 0, w: 0.2 },
  N: { c: 1, w: 0.12 },
  S: { c: 1, w: 0.15 },
  T: { c: 0, w: 0.15 },
};

function offsetLine(p: P2[], off: number): P2[] {
  return p.map((q, i) => {
    const a = p[Math.max(0, i - 1)], b = p[Math.min(p.length - 1, i + 1)];
    const dx = b[0] - a[0], dz = b[1] - a[1];
    const l = Math.hypot(dx, dz) || 1;
    return [q[0] - (dz / l) * off, q[1] + (dx / l) * off];
  });
}

export function buildStretch(d: StretchData, tier: HeroTier, seed = 1): HeroStretch {
  const t0 = performance.now();
  const sec = buildSection(d);
  const layout = buildLayout(sec, seed * 7919 + d.id.length * 131, tier === 'low' ? TEXEL_LOW : TEXEL_HIGH);
  const tLayout = performance.now() - t0;
  const group = new THREE.Group();
  group.name = 'heroGround_' + d.id;
  group.matrixAutoUpdate = false;
  group.matrix.copy(stretchMatrix(d));
  group.matrixWorldNeedsUpdate = true;
  const road = d.kind === 'road';
  const opts = { tier, layout };
  const { s0, s1 } = d;
  const H = layout.height;
  const covers = layout.covers;
  const holeOf = (cv: Cover, pad: number): Hole => ({ s0: cv.s - cv.l / 2 - pad, s1: cv.s + cv.l / 2 + pad, c0: cv.c - cv.w / 2 - pad, c1: cv.c + cv.w / 2 + pad });

  // ------------------------------------------------------------------ the kerb lines and the mouths
  const kR = (s: number) => sec.kerbR(s), kL = (s: number) => sec.kerbL(s);
  const lastR = lineAt(d.kerbR, s1, -10), lastL = lineAt(d.kerbL, s1, 3.5);
  const kerbRAt = (s: number) => (isNaN(kR(s)) ? lineAt(d.kerbR, s, lastR) : kR(s));
  const kerbLAt = (s: number) => (isNaN(kL(s)) ? lineAt(d.kerbL, s, lastL) : kL(s));
  const mouthR = (s: number) => road && isNaN(kR(s));
  const mouthL = (s: number) => road && isNaN(kL(s));

  // footway level: 1:80 fall to the kerb; in a mouth the paving ramps down to the dropped kerb (25 mm upstand)
  const foot = (s: number, c: number, side: number) => {
    const k = side > 0 ? kerbLAt(s) : kerbRAt(s);
    const off = (c - k) * side - 0.3;
    let h = PAVE_Y + 0.012 * Math.min(1, Math.max(0, off) / 3);
    if ((side > 0 ? mouthL(s) : mouthR(s)) || (side < 0 && road && s > (d.kerbR[d.kerbR.length - 1]?.[0] ?? 1e9) - 1.2)) {
      const into = side < 0 ? s - ((d.kerbR[d.kerbR.length - 1]?.[0] ?? s1) - 1.2) : 1;
      const ramp = Math.min(1, Math.max(0, off) / 1.4);
      const drop = 0.025 + (PAVE_Y - 0.025) * ramp;
      h = PAVE_Y + (drop - PAVE_Y) * Math.min(1, Math.max(0, into) / 1.2);
    }
    return h;
  };
  const dropAt = (s: number) => {
    // how far the kerb comes down (m) at s: a dropped kerb across a mouth, with 1.2 m transitions
    if (!road) return 0;
    const endR = d.kerbR[d.kerbR.length - 1]?.[0] ?? 1e9;
    return Math.min(1, Math.max(0, (s - (endR - 1.2)) / 1.2)) * (KERB_TOP - 0.04);
  };

  // ------------------------------------------------------------------ surfaces
  const asphB = new Builder(), paveB = new Builder(), objB = new Builder(), mouthB = new Builder();
  const roadHoles: Hole[] = [], paveHoles: Hole[] = [];
  for (const cv of covers) {
    const onR = road && sec.onRoad(cv.s, cv.c);
    if (cv.kind === 'grating') continue; // gratings sit in the slab band, which is not paved
    // the hole stops inside the cover's frame (frame 50 mm + 4 mm gap), so nothing below shows through
    (onR ? roadHoles : paveHoles).push(holeOf(cv, cv.kind === 'tree' ? 0.025 : 0.045));
  }
  let pavingKind = d.surface?.paving ?? 'grey_herringbone45';
  if (road) {
    surfaceGrid(asphB, s0, s1, (s) => kerbRAt(s) - 0.02, (s) => kerbLAt(s) + 0.02, H, roadHoles, 0.2, 0.18);
    for (const fw of d.footways ?? []) {
      const side = fw.side === 'L' ? 1 : -1;
      pavingKind = fw.paving;
      const k = (s: number) => (side > 0 ? kerbLAt(s) : kerbRAt(s));
      // out to the section box's straight edge (under the facades), so the old floor hidden inside the
      // box never shows through
      const e = (_s: number) => (side > 0 ? sec.box.c1 - 0.5 : sec.box.c0 + 0.5);
      const back = (s: number) => {
        const drained = fw.drain && !(side > 0 ? mouthL(s) : mouthR(s));
        return k(s) + side * (drained ? 0.95 : 0.3);
      };
      const lo = (s: number) => (side > 0 ? back(s) - 0.005 : e(s));
      const hi = (s: number) => (side > 0 ? e(s) : back(s) + 0.005);
      // a side street's mouth is paved as that street is (Pagoda St's grey concrete), from where the
      // surveyed kerb turns away
      const kt = side > 0 ? d.kerbL : d.kerbR;
      const mouthS = kt.length && kt[kt.length - 1][0] < s1 ? kt[kt.length - 1][0] + 0.3 : s1;
      // (split by range, not by holes: the seam between the two pavings is a straight laying edge)
      surfaceGrid(paveB, s0, mouthS, lo, hi, (s, c) => foot(s, c, side), paveHoles, 0.2, 0.2);
      if (mouthS < s1) surfaceGrid(mouthB, mouthS, s1, lo, hi, (s, c) => foot(s, c, side), paveHoles, 0.2, 0.2);
    }
  } else {
    // pedestrian street: paved wall to wall, the drain bands are slabs
    const bands = sec.drains;
    const holes = [...paveHoles];
    for (let s = s0; s < s1; s += 0.5) for (const b of bands) { const bd = b.band(s + 0.25); if (bd) holes.push({ s0: s - 0.01, s1: s + 0.51, c0: bd[0] + 0.005, c1: bd[1] - 0.005 }); }
    surfaceGrid(paveB, s0, s1, () => d.surface!.c0, () => d.surface!.c1, H, holes, 0.2, 0.2);
  }

  // ------------------------------------------------------------------ kerbs
  let kerbTris = 0;
  if (road) {
    // keep the parts of each surveyed kerb chain that run with the street (the turn into a side street
    // is left to the mouth's dropped kerb)
    for (const raw of sec.kerbChains) {
      const ch: P2[] = [raw[0]];
      for (let i = 1; i < raw.length; i++) {
        const n = Math.max(1, Math.ceil(Math.hypot(raw[i][0] - raw[i - 1][0], raw[i][1] - raw[i - 1][1]) / 0.5));
        for (let k = 1; k <= n; k++) ch.push([raw[i - 1][0] + ((raw[i][0] - raw[i - 1][0]) * k) / n, raw[i - 1][1] + ((raw[i][1] - raw[i - 1][1]) * k) / n]);
      }
      const keep: P2[][] = [];
      let cur: P2[] = [];
      for (const q of ch) {
        const ok = q[0] >= s0 - 0.5 && q[0] <= s1 + 0.5 && (Math.abs(q[1] - kerbLAt(q[0])) < 0.35 || Math.abs(q[1] - kerbRAt(q[0])) < 0.35) && !mouthR(q[0]) && !mouthL(q[0]);
        if (ok) cur.push(q);
        else { if (cur.length > 1) keep.push(cur); cur = []; }
      }
      if (cur.length > 1) keep.push(cur);
      for (let line of keep) {
        // clip to the stretch
        line = line.filter((q) => q[0] >= s0 - 0.3 && q[0] <= s1 + 0.3);
        if (line.length < 2) continue;
        if (line[0][0] > line[line.length - 1][0]) line = line.reverse();
        const side = line[0][1] > (kerbRAt(line[0][0]) + kerbLAt(line[0][0])) / 2 ? 1 : -1;
        // with the line running +s, the road is to the right of a left kerb (-1) and to the left of a right kerb (+1)
        kerbTris += sweepKerb(objB, line, side > 0 ? -1 : 1, H, d.kerb === 'bw', 17 + kerbTris, (s) => (side < 0 ? dropAt(s) : 0));
      }
    }
    // dropped kerb across a mouth (right side), straight at the last surveyed offset
    const endR = d.kerbR[d.kerbR.length - 1]?.[0];
    if (endR !== undefined && endR < s1) {
      const line: P2[] = [[endR - 0.1, lastR], [s1, lastR]];
      kerbTris += sweepKerb(objB, line, 1, H, d.kerb === 'bw', 991, () => KERB_TOP - 0.04);
      // tactile warning tiles behind it, two tiles deep, the width of the mouth
      tactile(objB, endR + 0.3, lastR - 0.3 - 0.6, Math.floor((s1 - endR - 0.4) / 0.3), 2, foot(endR + 1, lastR - 0.6, -1) + 0.001, 5);
    }
  }

  // ------------------------------------------------------------------ drains, gratings, covers
  let slabs = 0, gratings = 0, plates = 0;
  const gr = covers.filter((c) => c.kind === 'grating');
  for (const dr of sec.drains) {
    const side = dr.side === 'L' ? 1 : -1;
    const top = road ? (s: number, c: number) => foot(s, c, side) - 0.002 : (s: number, c: number) => H(s, c);
    slabs += drainSlabs(objB, dr.band, s0, s1, top, (s) => gr.some((g) => Math.abs(g.s - s) < 0.3 && dr.band(s) && Math.abs(g.c - (dr.band(s)![0] + dr.band(s)![1]) / 2) < 0.2) || (road && (side > 0 ? mouthL(s) : mouthR(s))), 31 + slabs);
  }
  for (const cv of covers) {
    const onR = road && sec.onRoad(cv.s, cv.c);
    const y = onR ? H(cv.s, cv.c) : road ? foot(cv.s, cv.c, cv.c > 0 ? 1 : -1) : H(cv.s, cv.c);
    if (cv.kind === 'gully' || cv.kind === 'grating') {
      if (road && (mouthR(cv.s) || mouthL(cv.s))) continue;
      grating(objB, cv, y, 77 + gratings);
      gratings++;
    } else {
      coverPlate(objB, cv, y, 55 + plates);
      plates++;
    }
  }

  // ------------------------------------------------------------------ markings
  const yM = (s: number, c: number) => H(s, c);
  let markM = 0;
  if (road) {
    for (const mk of d.markings) {
      const st = STYLE[mk.t];
      if (!st) continue;
      const lines = st.dbl ? [offsetLine(mk.p, -st.dbl / 2), offsetLine(mk.p, st.dbl / 2)] : [mk.p];
      for (const ln of lines) {
        if (st.dash) dashed(objB, ln, st.w, st.dash[0], st.dash[1], yM, st.c, (ln[0][0] % (st.dash[0] + st.dash[1])));
        else ribbon(objB, ln, st.w, yM, st.c);
        for (let i = 1; i < ln.length; i++) markM += Math.hypot(ln[i][0] - ln[i - 1][0], ln[i][1] - ln[i - 1][1]);
      }
    }
    // straight-ahead arrows (LTA: 5 m long, 0.25 m shaft, 1 m head): shaft ribbon and a head
    for (const [as, ac, kind, deg] of d.arrows) {
      if (!/Straight/.test(kind) || as < s0 || as > s1) continue;
      const dir = Math.abs(((deg - 30 + 360) % 360) - 180) < 90 ? 1 : -1; // travel along +s or -s
      void deg;
      ribbon(objB, [[as - dir * 2.5, ac], [as + dir * 1.0, ac]], 0.25, yM, 0);
      const hb = objB.pos.length / 3;
      const tipS = as + dir * 2.4, baseS = as + dir * 1.0;
      for (const [s, c] of [[baseS, ac - 0.5], [tipS, ac], [baseS, ac + 0.5]] as P2[]) objB.v(s, H(s, c) + 0.003, c, 0, 1, 0, s, c, s, c, 0, 8);
      if (dir > 0) objB.tri(hb, hb + 2, hb + 1);
      else objB.tri(hb, hb + 1, hb + 2);
    }
  }

  // ------------------------------------------------------------------ meshes
  const add = (b: Builder, mat: THREE.Material, name: string, normals: boolean) => {
    if (!b.tris) return null;
    const mesh = new THREE.Mesh(b.build(normals), mat);
    mesh.name = name;
    mesh.receiveShadow = true;
    mesh.castShadow = name.endsWith('objects');
    group.add(mesh);
    return mesh;
  };
  add(asphB, makeAsphaltMaterial(opts), 'heroAsphalt', true);
  add(paveB, makePavingMaterial(opts, pavingKind), 'heroPaving', true);
  add(mouthB, makePavingMaterial(opts, 'grey_herringbone45'), 'heroPavingMouth', true);
  add(objB, makeObjectsMaterial(opts), 'heroObjects', true);
  const scatter = buildScatter(sec, layout, group, tier, seed, (s, c) => (road && !sec.onRoad(s, c) ? foot(s, c, c > (kerbRAt(s) + kerbLAt(s)) / 2 ? 1 : -1) : H(s, c)));

  const tris = asphB.tris + paveB.tris + mouthB.tris + objB.tris + scatter.tris;
  const stats: Record<string, number | string> = {
    id: d.id,
    lengthM: s1 - s0,
    triangles: tris,
    asphaltTris: asphB.tris,
    pavingTris: paveB.tris,
    objectTris: objB.tris,
    kerbTris,
    scatterTris: scatter.tris,
    drawCalls: group.children.length,
    coverSlabs: slabs,
    gratings,
    covers: plates,
    markingM: Math.round(markM),
    leaves: scatter.leaves,
    litter: scatter.litter,
    layoutMs: Math.round(tLayout),
    buildMs: Math.round(performance.now() - t0),
    ...layout.stats,
  };
  group.userData.stats = stats;
  return { data: d, sec, layout, group, stats };
}

/** build every stretch; returns them and the total GPU texture budget they add */
export async function buildHeroGround(parent: THREE.Object3D, tier: HeroTier, url?: string) {
  const list = (await loadStretches(url)).map((d, i) => buildStretch(d, tier, i + 1));
  for (const st of list) parent.add(st.group);
  await heroTexturesReady();
  const layoutMB = list.reduce((a, s) => a + (s.layout.stats.layoutMB as number), 0);
  const summary = {
    stretches: list.length,
    triangles: list.reduce((a, s) => a + (s.stats.triangles as number), 0),
    drawCalls: list.reduce((a, s) => a + (s.stats.drawCalls as number), 0),
    sharedTextureMB: SHARED_TEXTURE_MB,
    layoutTextureMB: +layoutMB.toFixed(1),
    reflectionMB: 'about 4 MB at 1920 x 1080, only while wet',
  };
  return { list, summary };
}

// Hero taxi: assembles the Toyota Prius (XW50) built from surfaces. See docs/vehicles/HERO_METHOD.md.
import * as THREE from 'three';
import { priusSkin } from './skin';
import { SMesh, tessellate } from './surf';
import { buildPanels } from './panels';
import { heroMaterial, isTransparent } from './materials';
import { shellSteps } from './shell';
import { lampSteps } from './lamps';
import { trimSteps } from './trim';
import { buildDecals } from './decals';
import { buildWheel } from './wheels';
import { interiorSteps, wheelMatrix } from './interior';
import { AXLE_F, AXLE_R, SPEC, WHEEL_Y } from './spec';
import { LOD_SKIN, levelStats, nodeMatrix, planLevel, type HeroStats, type Lod, type LodPlan } from './lod';
import type { HeroPart, NodeKey } from './types';

export type { HeroStats, Lod } from './lod';

export interface HeroOpts {
  /** 'surfaces': the three bare master patches (for the smoothness check). */
  stage?: 'surfaces' | 'full';
  /** Level of detail (lod.ts): 0 hero, 1 near, 2 mid, 3 far. Left out: the workshop's studio build, which is
   *  level 0's parts with the skin at 0.15 mm and the tyres with their full tread (over a million triangles). */
  lod?: Lod;
  /** Chord tolerance and longest edge of the skin's tessellation in metres. Default: the level's own (LOD_SKIN). */
  tol?: number;
  maxLen?: number;
  /** Level 0 only. 'full': tread blocks, sipes and raised sidewall lettering as geometry (39,000 triangles a
   *  tyre; the studio default). 'near': the near level's tyre, grooved but plain (2,640), which is what keeps
   *  level 0 inside its budget (the default when `lod` is 0). */
  tyres?: 'full' | 'near';
  /** Merge the parts by node and material (default: from level 1 down; the game also merges level 0). */
  merge?: boolean;
  /** Which nodes stay movable groups (default: all at level 0; front doors, steering wheel and wheels at 1;
   *  wheels at 2; none at 3). The rest is baked into the body. */
  keep?: LodPlan['keep'];
  /** false: nothing casts a shadow and casters merge with the rest (the game casts the shadow from a stand-in). */
  shadows?: boolean;
  plate?: string;
  sign?: 'TAXI' | 'HIRED' | 'BUSY';
}

export function bareSurfaces(o: HeroOpts = {}): { name: string; mesh: SMesh }[] {
  const t = { tol: o.tol ?? 0.00015, maxLen: o.maxLen ?? 0.03 };
  return [{ name: 'skin', mesh: tessellate(priusSkin().surface, t) }];
}

export function buildHeroSurfaces(mat: THREE.Material, o: HeroOpts = {}) {
  const g = new THREE.Group();
  let tris = 0;
  for (const { name, mesh } of bareSurfaces(o)) {
    const both = mesh.clone().append(mesh.mirrored());
    tris += both.nt;
    const m = new THREE.Mesh(both.toGeometry(), mat);
    m.name = 'hero_' + name;
    m.castShadow = m.receiveShadow = true;
    g.add(m);
  }
  g.userData.tris = tris;
  return g;
}

/** Stage 2: the cut panels (both sides), one mesh per panel. */
export function buildHeroPanels(o: HeroOpts & { mat?: THREE.Material } = {}) {
  const g = new THREE.Group();
  const set = buildPanels({ tol: o.tol, maxLen: o.maxLen });
  let tris = 0;
  for (const p of set.panels) {
    for (const side of ['L', 'R'] as const) {
      if ((side === 'R' && p.leftOnly) || (side === 'L' && p.rightOnly)) continue;
      const mesh = side === 'L' ? p.mesh : p.mesh.mirrored();
      tris += mesh.nt;
      const m = new THREE.Mesh(mesh.toGeometry(), o.mat ?? heroMaterial(p.mat));
      m.name = `${p.name}_${side}`;
      m.castShadow = !isTransparent(p.mat);
      m.receiveShadow = true;
      if (isTransparent(p.mat)) m.renderOrder = 3;
      g.add(m);
    }
  }
  g.userData.tris = tris;
  return g;
}

/** Hinge of each opening node: a point on the axis and the axis direction (vehicle space), and the way it swings. */
export const HINGES: Partial<Record<NodeKey, { p: [number, number, number]; axis: [number, number, number]; max: number }>> = {
  doorFL: { p: [0.845, 0.6, 0.93], axis: [0.03, 1, 0], max: 1.15 },
  doorFR: { p: [-0.845, 0.6, 0.93], axis: [0.03, -1, 0], max: 1.15 },
  doorRL: { p: [0.85, 0.6, -0.13], axis: [0.02, 1, 0], max: 1.15 },
  doorRR: { p: [-0.85, 0.6, -0.13], axis: [0.02, -1, 0], max: 1.15 },
  bonnet: { p: [0, 0.945, 1.1], axis: [-1, 0, 0], max: 0.95 },
  tailgate: { p: [0, 1.375, -1.275], axis: [1, 0, 0], max: 1.25 },
  fuelFlap: { p: [0.855, 0.95, -1.415], axis: [0, 1, 0], max: 1.6 },
};

export interface HeroCar {
  group: THREE.Group;
  nodes: Partial<Record<NodeKey, THREE.Group>>;
  tris: number;
  open(node: NodeKey, amount: number): void;
  /** Triangles, draw calls, geometry and texture memory of what was built (filled in by buildHeroTaxi). */
  stats?: HeroStats;
}

/** Assemble parts into node groups (each opening node pivots on its hinge). */
export function assemble(parts: HeroPart[], override?: THREE.Material): HeroCar {
  const group = new THREE.Group();
  const nodes: Partial<Record<NodeKey, THREE.Group>> = {};
  const nodeOf = (k: NodeKey) => {
    let n = nodes[k];
    if (!n) {
      n = new THREE.Group();
      n.name = 'hero_' + k;
      const h = HINGES[k];
      if (h) n.position.set(...h.p);
      // wheel and hub nodes sit on the wheel centre (right-hand ones are the left-hand build mirrored); the
      // steering wheel on its hub with the column's rake
      if (/^(wheel|hub)[FR][LR]$/.test(k) || k === 'steeringWheel') nodeMatrix(k, wheelMatrix()).decompose(n.position, n.quaternion, n.scale);
      group.add(n);
      nodes[k] = n;
    }
    return n;
  };
  let tris = 0;
  for (const p of parts) {
    const k = p.node ?? 'body';
    const n = nodeOf(k);
    const transparent = p.transparent ?? (typeof p.mat === 'string' ? isTransparent(p.mat) : p.mat.transparent);
    if (!p.geometry.getAttribute('color')) {
      const n = p.geometry.getAttribute('position').count;
      p.geometry.setAttribute('color', new THREE.BufferAttribute(new Float32Array(n * 3).fill(1), 3));
    }
    const m = new THREE.Mesh(p.geometry, override ?? (typeof p.mat === 'string' ? heroMaterial(p.mat) : p.mat));
    m.name = p.name;
    m.castShadow = p.castShadow ?? !transparent;
    m.receiveShadow = true;
    if (transparent) m.renderOrder = 3;
    if (!p.local) m.position.copy(n.position).multiplyScalar(-1);
    n.add(m);
    tris += (p.geometry.index ? p.geometry.index.count : p.geometry.getAttribute('position').count) / 3;
  }
  const open = (k: NodeKey, amount: number) => {
    const h = HINGES[k], n = nodes[k];
    if (!h || !n) return;
    n.quaternion.setFromAxisAngle(new THREE.Vector3(...h.axis).normalize(), -h.max * amount);
  };
  return { group, nodes, tris, open };
}

/** The builders of one level, one step at a time (the game spreads the steps over idle frames; each `yield`
 *  names the step just finished). Returns the level's parts: dropped by `maxLod`, thinned and merged. */
export function* heroLevelSteps(o: HeroOpts = {}): Generator<string, HeroPart[]> {
  const lod = o.lod ?? 0, studio = o.lod === undefined;
  const shell = yield* shellSteps({ tol: o.tol ?? (studio ? undefined : LOD_SKIN[lod].tol), maxLen: o.maxLen ?? (studio ? undefined : LOD_SKIN[lod].maxLen), lod, shadowHull: studio });
  yield 'shell';
  const parts = [...shell.parts, ...(yield* lampSteps(shell.fine, shell.coarse))];
  yield 'lamps';
  parts.push(...(yield* trimSteps(shell.fine, shell.coarse, { plate: o.plate ?? 'SHD 3187M', sign: o.sign ?? 'TAXI', lod })));
  yield 'trim';
  if (lod <= 2) parts.push(...buildDecals(shell.fine));
  for (const front of [true, false]) for (const left of [true, false]) {
    const c: [number, number, number] = [(left ? 1 : -1) * ((front ? SPEC.trackFront : SPEC.trackRear) / 2), WHEEL_Y, front ? AXLE_F : AXLE_R];
    const wheel = buildWheel({ front, left, lod, cover: true, rash: front && left });
    if (lod === 0 && (o.tyres ?? (studio ? 'full' : 'near')) === 'near') {
      const isTyre = (p: HeroPart) => typeof p.mat !== 'string' && p.mat.name === 'hero_tyreRubber';
      const plain = buildWheel({ front, left, lod: 1, cover: true }).find(isTyre), i = wheel.findIndex(isTyre);
      if (plain && i >= 0) wheel[i] = { ...plain, maxLod: 0 };
    }
    parts.push(...wheel);
    yield 'wheel';
  }
  // the cabin is lit through the body built so far: its opaque parts shade the cabin's vertices
  parts.push(...(yield* interiorSteps(lod, parts)));
  yield 'cabin';
  return planLevel(parts, { lod, merge: o.merge, keep: o.keep, shadows: o.shadows }, wheelMatrix(), shell.skin);
}

/** The parts of one level, ready for assemble(). */
export function buildHeroParts(o: HeroOpts = {}): HeroPart[] {
  const it = heroLevelSteps(o);
  for (;;) { const r = it.next(); if (r.done) return r.value; }
}

export function buildHeroTaxi(o: HeroOpts & { override?: THREE.Material } = {}): HeroCar {
  const parts = buildHeroParts(o);
  const car = assemble(parts, o.override);
  car.stats = levelStats(o.lod ?? 0, parts);
  return car;
}

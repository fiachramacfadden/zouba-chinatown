// Hero taxi: assembles the Toyota Prius (XW50) built from surfaces. See docs/vehicles/HERO_METHOD.md.
import * as THREE from 'three';
import { priusSkin } from './skin';
import { SMesh, tessellate } from './surf';
import { buildPanels } from './panels';
import { heroMaterial, isTransparent } from './materials';
import { buildShell } from './shell';
import { buildLamps } from './lamps';
import { buildTrim } from './trim';
import { buildDecals } from './decals';
import { buildWheel } from './wheels';
import { buildInterior, wheelMatrix } from './interior';
import { AXLE_F, AXLE_R, SPEC, WHEEL_Y } from './spec';
import type { HeroPart, NodeKey } from './types';

export interface HeroOpts {
  /** 'surfaces': the three bare master patches (for the smoothness check). */
  stage?: 'surfaces' | 'full';
  /** Chord tolerance of the tessellation in metres (hero 0.00015). */
  tol?: number;
  maxLen?: number;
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

export interface HeroCar { group: THREE.Group; nodes: Partial<Record<NodeKey, THREE.Group>>; tris: number; open(node: NodeKey, amount: number): void }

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
      const w = /^(wheel|hub)([FR])([LR])$/.exec(k);
      if (w) {
        // wheel and hub nodes sit on the wheel centre; right-hand ones are the left-hand build mirrored
        const tr = w[2] === 'F' ? SPEC.trackFront : SPEC.trackRear;
        n.position.set((w[3] === 'L' ? 1 : -1) * (tr / 2), WHEEL_Y, w[2] === 'F' ? AXLE_F : AXLE_R);
        if (w[3] === 'R') n.scale.x = -1;
      }
      if (k === 'steeringWheel') wheelMatrix().decompose(n.position, n.quaternion, n.scale);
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

export function buildHeroTaxi(o: HeroOpts & { override?: THREE.Material } = {}): HeroCar {
  const shell = buildShell({ tol: o.tol, maxLen: o.maxLen });
  const parts = [...shell.parts, ...buildLamps(shell.fine, shell.coarse), ...buildTrim(shell.fine, shell.coarse, { plate: o.plate ?? 'SHD 3187M', sign: o.sign ?? 'TAXI' }), ...buildDecals(shell.fine)];
  for (const front of [true, false]) for (const left of [true, false]) {
    const c: [number, number, number] = [(left ? 1 : -1) * ((front ? SPEC.trackFront : SPEC.trackRear) / 2), WHEEL_Y, front ? AXLE_F : AXLE_R];
    parts.push(...buildWheel({ front, left, lod: 0, cover: true, rash: front && left }, c));
  }
  parts.push(...buildInterior(0));
  return assemble(parts, o.override);
}

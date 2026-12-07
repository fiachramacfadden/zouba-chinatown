// Picks the one learnable thing worth marking: ahead of the camera, close, and not changing every
// tick (hysteresis). Called at 4 Hz by the HUD; costs a few grid cells plus ~40 moving objects.
import * as THREE from 'three';
import type { GameEngine } from '../game/GameEngine';
import { dynamicNear, staticNear, type Candidate } from './worldIndex';
import type { InspectSubject, LearnKind } from './registry';

export interface ScanTarget {
  cand: Candidate;
  subject: InspectSubject;
  d: number;
  /** right next to it: the passive label shows and the word counts as taught */
  isNear: boolean;
}

export interface ScanOpts {
  driving: boolean;
  speedKmh: number;
}

/** How far each kind is worth marking, on foot / in a car. */
const RANGE: Record<LearnKind, [number, number]> = {
  vehicle: [11, 16],
  bus: [16, 22],
  shop: [10, 0],
  stall: [9, 0],
  tree: [9, 0],
  sign: [10, 16],
  signal: [9, 14],
  crossing: [8, 0],
  busstop: [14, 20],
  taxistand: [10, 16],
  landmark: [40, 50],
  mrt: [14, 18],
  person: [3.6, 0],
};
/** Lower = preferred when two things compete. */
const WEIGHT: Partial<Record<LearnKind, number>> = { landmark: 2.2, tree: 1.2, crossing: 1.35, signal: 1.25, person: 1.3, bus: 0.85, stall: 0.6, busstop: 0.7, shop: 0.95 };

const fwd = new THREE.Vector3();
const out: Candidate[] = [];

export class LearnScanner {
  private current: ScanTarget | null = null;
  /** Dev/screenshots: consider only this kind. */
  only: LearnKind | null = null;

  constructor(private engine: GameEngine) {}

  /** The best target now, or null. Driving hides everything. */
  scan(o: ScanOpts): ScanTarget | null {
    const w = this.engine.learnWorld();
    // Never while driving: words come from what you are doing, not from what you drive past.
    if (w.photo || o.driving) return (this.current = null);
    const origin = w.driving ? w.driving.position : w.player;
    const cam = w.camera;
    cam.getWorldDirection(fwd);
    const fx = fwd.x, fz = fwd.z;
    const fl = Math.hypot(fx, fz) || 1;
    const R = o.driving ? 22 : 16;
    out.length = 0;
    staticNear(origin.x, origin.z, Math.max(R, 40), out);
    dynamicNear(this.engine, origin.x, origin.z, R, out, !o.driving);
    let best: ScanTarget | null = null;
    let bestScore = Infinity;
    let keep: ScanTarget | null = null;
    let keepScore = Infinity;
    for (const c of out) {
      if (this.only && c.kind !== this.only) continue;
      const range = RANGE[c.kind][o.driving ? 1 : 0];
      if (!range) continue;
      const p = c.live?.() ?? c;
      const dx = p.x - origin.x, dz = p.z - origin.z;
      const d = Math.hypot(dx, dz);
      if (d > range) continue;
      // in front of the camera (or right beside you)
      const cx = p.x - cam.position.x, cz = p.z - cam.position.z;
      const cl = Math.hypot(cx, cz) || 1;
      const cos = (cx * fx + cz * fz) / (cl * fl);
      if (cos < 0.45 && d > 2.8) continue;
      // Distance matters, but what you are facing matters more.
      const score = (d + 1) * (1.6 - cos) * (1.6 - cos) * (WEIGHT[c.kind] ?? 1);
      if (score < bestScore) {
        const subject = c.make();
        if (!subject) continue;
        bestScore = score;
        best = { cand: c, subject, d, isNear: d <= c.near };
      }
      if (this.current && c.key === this.current.cand.key) {
        const subject = c.make();
        if (subject) {
          keep = { cand: c, subject, d, isNear: d <= c.near };
          keepScore = score;
        }
      }
    }
    // Hysteresis: hold the current target unless something is clearly better.
    if (keep && best && best.cand.key !== keep.cand.key && bestScore > keepScore * 0.7) best = keep;
    this.current = best;
    return best;
  }

  /** Where a candidate is now (moving things move). */
  static pos(c: Candidate) {
    return c.live?.() ?? { x: c.x, y: c.y, z: c.z };
  }
}

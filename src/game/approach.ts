// Where to put the player when a scene starts at a person: in front of them, facing them, with room.
// Fixes NPCs standing inside the player at meeting spots (docs/learn/LEARN_UX.md §8, "Clipping fix").
import type { GameEngine } from './GameEngine';

/** Centre-to-centre distance from the person (m). Two bodies need about 0.7 m; this leaves room to talk. */
export const MEET_CLEARANCE = 1.6;
/** Nobody may stand closer than this to the player's start (m). Tests assert it. */
export const MIN_GAP = 0.9;

/**
 * A free point `clearance` metres in front of the person at `spotOrName` (or a little to either side,
 * or behind, if someone else stands there), and the yaw that faces them. Null if no such person.
 */
export function approachPoint(engine: GameEngine, spotOrName: string, clearance = MEET_CLEARANCE): { x: number; z: number; yaw: number } | null {
  const i = engine.learnPersonIndex(spotOrName);
  if (i < 0) return null;
  const p = engine.learnPersonPos(i);
  if (!p) return null;
  const yaw = engine.learnPersonYaw(i);
  // everyone (the player may be far away before the jump), then only those around the person
  const others = engine.learnPeopleNear(1e6, 10000).filter((o) => Math.hypot(o.x - p.x, o.z - p.z) < 6);
  for (const off of [0, 0.5, -0.5, 1.0, -1.0, Math.PI]) {
    const a = yaw + off;
    const x = p.x + Math.sin(a) * clearance;
    const z = p.z + Math.cos(a) * clearance;
    const crowded = others.some((o) => o.i !== i && Math.hypot(o.x - x, o.z - z) < MIN_GAP + 0.1);
    if (!crowded) return { x, z, yaw: Math.atan2(p.x - x, p.z - z) };
  }
  const x = p.x + Math.sin(yaw) * clearance;
  const z = p.z + Math.cos(yaw) * clearance;
  return { x, z, yaw: Math.atan2(p.x - x, p.z - z) };
}

/** Distance from the player to the nearest person (m), for checks. */
export function nearestPersonGap(engine: GameEngine): number {
  const w = engine.learnWorld();
  const near = engine.learnPeopleNear(5, 20);
  let d = Infinity;
  for (const o of near) d = Math.min(d, Math.hypot(o.x - w.player.x, o.z - w.player.z));
  return d;
}

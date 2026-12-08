// World anchors for the learning UI: what a card or hint is attached to, resolved to a world point
// every frame and projected to the screen with the game camera.
import type { GameEngine } from '../game/GameEngine';

export type Vec3 = { x: number; y: number; z: number };

/**
 * What a card, hint or prompt belongs to.
 * - `person`: an index into the engine's people (e.g. from learnPeopleNear), anchored above the head;
 * - `spot`: a story or side-mission NPC by spot id (or a person's name), above the head;
 * - `at`: a fixed world point (a sign, a stall board), used as is;
 * - `get`: any live point (a prop, a car); return null to hide.
 * `h` is the height above the person's feet (default 2.05 m: just over the head).
 */
export type Anchor =
  | { person: number; h?: number }
  | { spot: string; h?: number }
  | { at: Vec3 }
  | { get: () => Vec3 | null };

const idxCache = new Map<string, number>();

/** The world point for an anchor, or null if it can't be resolved right now. */
export function resolveAnchor(engine: GameEngine | null, a: Anchor): Vec3 | null {
  if (!engine) return null;
  if ('at' in a) return a.at;
  if ('get' in a) return a.get();
  let i: number;
  if ('person' in a) i = a.person;
  else {
    i = idxCache.get(a.spot) ?? -1;
    const p = i >= 0 ? engine.learnPersonPos(i) : null;
    if (!p) {
      i = engine.learnPersonIndex(a.spot);
      idxCache.set(a.spot, i);
    }
  }
  const p = i >= 0 ? engine.learnPersonPos(i) : null;
  return p ? { x: p.x, y: p.y + (a.h ?? 2.05), z: p.z } : null;
}

export type ScreenPt = { x: number; y: number; visible: boolean };

export function project(engine: GameEngine, p: Vec3): ScreenPt {
  return engine.learnProject(p.x, p.y, p.z);
}

/** The player's on-screen box (feet to head, about a shoulder's width), so cards never cover them. */
export function playerBox(engine: GameEngine): { x0: number; y0: number; x1: number; y1: number } | null {
  const w = engine.learnWorld();
  if (w.driving) return null;
  const pl = w.player;
  const head = engine.learnProject(pl.x, pl.y + 1.9, pl.z);
  const feet = engine.learnProject(pl.x, pl.y, pl.z);
  if (!head.visible && !feet.visible) return null;
  const half = Math.max(24, Math.abs(feet.y - head.y) * 0.22);
  return { x0: head.x - half, x1: head.x + half, y0: head.y - 8, y1: feet.y };
}

/** Distance on the ground from the player (or the car) to a world point. */
export function distFromPlayer(engine: GameEngine, p: Vec3): number {
  const w = engine.learnWorld();
  const src = w.driving ? w.driving.position : w.player;
  return Math.hypot(p.x - src.x, p.z - src.z);
}

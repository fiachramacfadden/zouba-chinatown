// World anchors for the learning UI: what a card or hint is attached to, resolved to a world point
// every frame and projected to the screen with the game camera.
import type { GameEngine } from '../game/GameEngine';

export type Vec3 = { x: number; y: number; z: number };

/**
 * What a card, hint or prompt belongs to.
 * - `person`: an index into the engine's people (e.g. from learnPeopleNear), anchored above the head;
 * - `spot`: a story or side-mission NPC by spot id (or a person's name), above the head; any other spot id
 *   (a stall, a vehicle, an interior marker) resolves to that place at head height;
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
  if (i < 0) {
    // not a person: any other spot in the world (a stall, a car, a door, a room marker), at head height
    if ('spot' in a) {
      const q = engine.spotXZ(a.spot);
      if (q) return { x: q.x, y: engine.learnWorld().player.y + (a.h ?? 2.05), z: q.z };
    }
    return null;
  }
  if (a.h === undefined) {
    // above the live head bone (crown plus a margin), so the card clears the face whatever the height
    const hd = engine.learnPersonHead(i);
    if (hd) return { x: hd.crown.x, y: hd.crown.y + HEAD_MARGIN, z: hd.crown.z };
  }
  const p = engine.learnPersonPos(i);
  return p ? { x: p.x, y: p.y + (a.h ?? 2.05), z: p.z } : null;
}

/** World margin between the crown and a person card's pointer. */
export const HEAD_MARGIN = 0.16;

type Box = { x0: number; y0: number; x1: number; y1: number };
const hits = (a: Box, b: Box, pad = 6) => a.x0 < b.x1 + pad && a.x1 > b.x0 - pad && a.y0 < b.y1 + pad && a.y1 > b.y0 - pad;

/**
 * Where a card of size w x h goes for an anchor projected at (ax, ay): centred above it, but never
 * over a face. If above would leave the screen (a close camera) or lands on a face, it goes beside the
 * anchored head instead (the side with room), vertically on the head. `faces` are on-screen face boxes;
 * `own` is the anchored person's face, if any. Returns the top-left and whether it went beside.
 */
export function placeCard(
  ax: number, ay: number, w: number, h: number, W: number, H: number, edge: number,
  faces: Box[], own: Box | null, bottomKeep = 150,
): { left: number; top: number; side: boolean } {
  const clampX = (l: number) => Math.max(edge, Math.min(W - edge - w, l));
  const clampY = (t: number) => Math.max(edge, Math.min(H - edge - h - bottomKeep, t));
  const free = (l: number, t: number) => !faces.some((f) => hits({ x0: l, y0: t, x1: l + w, y1: t + h }, f));
  const above = { left: clampX(ax - w / 2), top: ay - h - 14 };
  if (above.top >= edge && free(above.left, above.top)) return { ...above, side: false };
  // beside the head: on the face's level, right first if there is room
  const ref = own ?? { x0: ax - 20, x1: ax + 20, y0: ay, y1: ay + 40 };
  const midY = (ref.y0 + ref.y1) / 2;
  const tries = [
    { left: ref.x1 + 18, top: clampY(midY - h / 2) },
    { left: ref.x0 - 18 - w, top: clampY(midY - h / 2) },
  ].filter((c) => c.left >= edge && c.left + w <= W - edge);
  for (const c of tries) if (free(c.left, c.top)) return { ...c, side: true };
  if (tries.length) return { ...tries[0], side: true };
  // no room beside either: above, pinned to the top edge, lifted clear of the face if it can be
  return { left: above.left, top: Math.max(edge, Math.min(above.top, (own?.y0 ?? ay) - h - 8)), side: false };
}

/**
 * Where a card of size w x h goes so that it never covers `clear` (a screen rect that must stay
 * readable, such as a whiteboard): beside it on the side with room (vertically centred on it), else
 * above or below it. Candidates that would cover a face or the player in `avoid` lose to ones that
 * don't; if nothing fits at all, the one that covers the least of `clear` wins.
 */
export function placeClear(
  clear: Box, w: number, h: number, W: number, H: number, edge: number, avoid: Box[], bottomKeep = 150, gap = 20,
): { left: number; top: number; side: boolean } {
  const maxTop = H - edge - h - bottomKeep;
  const clampX = (l: number) => Math.max(edge, Math.min(W - edge - w, l));
  const clampY = (t: number) => Math.max(edge, Math.min(maxTop, t));
  const midX = (clear.x0 + clear.x1) / 2, midY = (clear.y0 + clear.y1) / 2;
  const roomR = W - edge - clear.x1, roomL = clear.x0 - edge;
  const sides = [
    { left: clear.x1 + gap, top: clampY(midY - h / 2), side: true, room: roomR },
    { left: clear.x0 - gap - w, top: clampY(midY - h / 2), side: true, room: roomL },
  ].sort((a, b) => b.room - a.room);
  const cands = [
    ...sides,
    { left: clampX(midX - w / 2), top: clear.y0 - gap - h, side: false, room: 0 },
    { left: clampX(midX - w / 2), top: clear.y1 + gap, side: true, room: 0 },
  ];
  const inside = (c: { left: number; top: number }) => c.left >= edge && c.left + w <= W - edge && c.top >= edge && c.top <= maxTop;
  const box = (c: { left: number; top: number }) => ({ x0: c.left, y0: c.top, x1: c.left + w, y1: c.top + h });
  const covers = (c: { left: number; top: number }) => {
    const b = box(c);
    return Math.max(0, Math.min(b.x1, clear.x1) - Math.max(b.x0, clear.x0)) * Math.max(0, Math.min(b.y1, clear.y1) - Math.max(b.y0, clear.y0));
  };
  const fits = cands.filter((c) => inside(c) && !hits(box(c), clear, 4));
  const free = fits.find((c) => !avoid.some((a) => hits(box(c), a)));
  if (free) return free;
  if (fits.length) return fits[0];
  // nothing fits whole: pinned on screen, covering as little of the board as can be
  const pinned = cands.map((c) => ({ ...c, left: clampX(c.left), top: clampY(c.top) }));
  pinned.sort((a, b) => covers(a) - covers(b));
  return pinned[0];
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

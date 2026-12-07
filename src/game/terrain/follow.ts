// Ground followers: dynamic actors whose owners still place them in the flat frame (traffic, parked
// cars, buses, cops, strollers at y = 0.04 / 0.12). Once a frame, after every system has moved its
// actors, updateFollowers() adds the relief under each one and, for vehicles, pitches and rolls it
// to the slope under its wheels.
//
// Owners keep writing flat heights: the follower remembers the height it wrote last, so it can tell
// a fresh flat write (lift it) from its own previous write (re-lift by the change in relief only).
// Actors placed through getWalkableFloorY (the player, pedestrians) already stand on the relief and
// are never registered here.
import type * as THREE from 'three';
import { heightAt, terrainActive } from './heightfield';
import { liftAt } from './drape';

interface FollowState {
  tilt: boolean;
  halfLen: number;
  halfWid: number;
  lastY: number;
  lift: number;
  lastRX: number;
  lastRZ: number;
  pitch: number;
  roll: number;
}

const tracked = new Set<THREE.Object3D>();

/**
 * Keep an object (positioned in world space, flat frame) on the relief. Idempotent: owners may call
 * it every frame. `tilt` pitches/rolls the object to the ground under a halfLen x halfWid footprint
 * (forward = local +z, the vehicle convention used across the engine).
 */
export function followTerrain(o: THREE.Object3D, opts: { tilt?: boolean; halfLen?: number; halfWid?: number } = {}) {
  if (o.userData.zbFollow) return;
  const st: FollowState = {
    tilt: !!opts.tilt,
    halfLen: opts.halfLen ?? 2.2,
    halfWid: opts.halfWid ?? 0.85,
    lastY: NaN,
    lift: 0,
    lastRX: NaN,
    lastRZ: NaN,
    pitch: 0,
    roll: 0,
  };
  o.userData.zbFollow = st;
  tracked.add(o);
}

/** Stop following (the object is gone for good). */
export function unfollowTerrain(o: THREE.Object3D) {
  tracked.delete(o);
  delete o.userData.zbFollow;
}

/**
 * Another system has just placed this object on the relief itself (the drive controller letting go
 * of a car): treat its current height and tilt as already lifted, so the next frame does not lift it twice.
 */
export function markOnTerrain(o: THREE.Object3D) {
  const st = o.userData.zbFollow as FollowState | undefined;
  if (!st) return;
  st.lift = !terrainActive() ? 0 : st.tilt ? heightAt(o.position.x, o.position.z) : liftAt(o.position.x, o.position.z);
  st.lastY = o.position.y;
  st.pitch = 0;
  st.roll = 0;
  st.lastRX = o.rotation.x;
  st.lastRZ = o.rotation.z;
}

/**
 * Ground pitch/roll (radians, YXZ convention) of a footprint at (x, z) heading h. Bare ground only
 * (heightAt): a vehicle is on a carriageway, never on a building's plot floor, even where a
 * footprint's raster cell overlaps the kerb.
 */
export function groundTilt(x: number, z: number, h: number, halfLen: number, halfWid: number, out = { pitch: 0, roll: 0 }) {
  const c = Math.cos(h), s = Math.sin(h);
  const at = (lx: number, lz: number) => heightAt(x + lx * c + lz * s, z - lx * s + lz * c);
  const fl = at(halfWid, halfLen), fr = at(-halfWid, halfLen), rl = at(halfWid, -halfLen), rr = at(-halfWid, -halfLen);
  // same signs as the drive controller: positive pitch = nose down, positive roll = left side up
  out.pitch = Math.atan(-((fl + fr) / 2 - (rl + rr) / 2) / (2 * halfLen));
  out.roll = Math.atan(((fl + rl) / 2 - (fr + rr) / 2) / (2 * halfWid));
  return out;
}

const _t = { pitch: 0, roll: 0 };

/** Once a frame, after every system has placed its actors. */
export function updateFollowers() {
  if (!terrainActive()) return;
  for (const o of tracked) {
    if (!o.parent || o.userData.zbDriven) continue;
    const st = o.userData.zbFollow as FollowState;
    const p = o.position;
    // the owner wrote a new (flat) height since our last write, or it is still ours
    const flatY = p.y === st.lastY ? p.y - st.lift : p.y;
    // vehicles (tilt) stand on the bare ground; people on the floor they walk on (plot floors too)
    const lift = st.tilt ? heightAt(p.x, p.z) : liftAt(p.x, p.z);
    p.y = flatY + lift;
    st.lift = lift;
    st.lastY = p.y;
    if (st.tilt) {
      if (o.rotation.order !== 'YXZ') o.rotation.order = 'YXZ';
      groundTilt(p.x, p.z, o.rotation.y, st.halfLen, st.halfWid, _t);
      const bx = o.rotation.x === st.lastRX ? o.rotation.x - st.pitch : o.rotation.x;
      const bz = o.rotation.z === st.lastRZ ? o.rotation.z - st.roll : o.rotation.z;
      o.rotation.x = bx + _t.pitch;
      o.rotation.z = bz + _t.roll;
      st.pitch = _t.pitch;
      st.roll = _t.roll;
      st.lastRX = o.rotation.x;
      st.lastRZ = o.rotation.z;
    }
  }
}

export function followerCount() {
  return tracked.size;
}

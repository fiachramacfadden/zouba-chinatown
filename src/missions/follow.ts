// A named local walking with the player (the lost tourist). The engine calls updateFollower once a
// frame from updatePeople; everything else about the person (turning, reactions, LOD) stays the
// engine's. They walk a step behind you, run to catch up, and wait when you stop.
import type * as THREE from 'three';

/** The parts of the engine's PersonEntity a follower needs (structural, so the engine type stays private). */
export interface FollowPerson {
  obj: THREE.Object3D;
  mixer: THREE.AnimationMixer;
  base: THREE.AnimationAction;
  clips: { idle: THREE.AnimationClip; talk: THREE.AnimationClip; walk?: THREE.AnimationClip };
  react: THREE.AnimationAction | null;
  reactUntil: number;
  homeX: number;
  homeZ: number;
  homeYaw: number;
  faceYaw: number | null;
  faceUntil: number;
  spot?: { position: THREE.Vector3; marker?: THREE.Object3D };
}

export interface FollowState {
  p: FollowPerson;
  walk: THREE.AnimationAction | null;
  moving: boolean;
}

const GAP = 1.7; // how far behind the player they settle
const WALK = 1.45; // m/s at a stroll (the walk clip's natural pace)
const MAX = 6.2; // m/s when hurrying to catch up
const SNAP = 28; // further than this (you drove or ran off): they catch up off screen

export function startFollower(p: FollowPerson): FollowState {
  // Any reaction ends; the base clip (idle) keeps playing under the walk.
  if (p.react) {
    p.react.fadeOut(0.2);
    p.react = null;
  }
  return { p, walk: p.clips.walk ? p.mixer.clipAction(p.clips.walk) : null, moving: false };
}

function setMoving(f: FollowState, on: boolean) {
  if (f.moving === on || !f.walk) {
    f.moving = on;
    return;
  }
  f.moving = on;
  if (on) {
    f.walk.reset();
    f.walk.setEffectiveWeight(1);
    f.walk.play();
    f.p.base.crossFadeTo(f.walk, 0.25, false);
  } else {
    f.p.base.enabled = true;
    f.p.base.setEffectiveTimeScale(1);
    f.p.base.play();
    f.walk.crossFadeTo(f.p.base, 0.3, false);
  }
}

function moveTo(p: FollowPerson, x: number, z: number) {
  p.obj.position.x = x;
  p.obj.position.z = z;
  if (p.spot) {
    p.spot.position.x = x;
    p.spot.position.z = z;
    p.spot.marker?.position.set(x, p.spot.marker.position.y, z);
  }
}

export function updateFollower(
  f: FollowState,
  dt: number,
  now: number,
  player: { x: number; z: number },
  playerYaw: number,
  driving: boolean,
  blocked: (x: number, z: number) => boolean
) {
  const p = f.p;
  const dx = player.x - p.obj.position.x;
  const dz = player.z - p.obj.position.z;
  const d = Math.hypot(dx, dz);
  if (driving) {
    setMoving(f, false);
    return;
  }
  if (d > SNAP) {
    // Catch up: step in a little behind the player, on a free spot.
    for (let k = 0; k < 8; k++) {
      const a = playerYaw + Math.PI + (k - 3.5) * 0.5;
      const x = player.x + Math.sin(a) * 2.2;
      const z = player.z + Math.cos(a) * 2.2;
      if (!blocked(x, z)) {
        moveTo(p, x, z);
        break;
      }
    }
    return;
  }
  // Face the way they are going (or the player when standing).
  p.faceYaw = Math.atan2(dx, dz);
  p.faceUntil = now + 250;
  if (d <= GAP) {
    setMoving(f, false);
    return;
  }
  const speed = Math.min(MAX, Math.max(WALK, (d - GAP) * 1.6));
  const step = Math.min(d - GAP, speed * dt);
  const nx = p.obj.position.x + (dx / d) * step;
  const nz = p.obj.position.z + (dz / d) * step;
  // Slide along a wall rather than stopping dead; never stand inside a building.
  if (!blocked(nx, nz)) moveTo(p, nx, nz);
  else if (!blocked(nx, p.obj.position.z)) moveTo(p, nx, p.obj.position.z);
  else if (!blocked(p.obj.position.x, nz)) moveTo(p, p.obj.position.x, nz);
  setMoving(f, true);
  if (f.walk) f.walk.setEffectiveTimeScale(Math.min(2.2, Math.max(0.8, speed / WALK)));
}

/** They stay where they are now (home moves with them), back to standing. */
export function releaseFollower(f: FollowState) {
  setMoving(f, false);
  f.p.homeX = f.p.obj.position.x;
  f.p.homeZ = f.p.obj.position.z;
  f.p.homeYaw = f.p.obj.rotation.y;
  f.p.faceYaw = null;
}

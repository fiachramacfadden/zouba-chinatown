// What the people in a shop room do with their arms and where they look, laid over the mocap clip after
// the mixer has run: diners rest their forearms on the table they sit at (the wrist is solved onto the real
// table top, the elbow kept clear of its edge), the auntie pulls kopi between a pot and a mug, a helper
// wipes a table, another carries cups out from the counter and back, and the one behind the counter turns
// to face a customer who walks up. All of it is two-bone reach solving on the bones the crowd already has.
import * as THREE from 'three';

/** World-space description of what one person is doing (the system converts a slot's room-local act). */
export type PoseAct =
  | { kind: 'table'; cx: number; cz: number; top: number; r: number; seatTop: number; style: number }
  | { kind: 'pull' }
  | { kind: 'wipe'; cx: number; cz: number; top: number; r: number }
  | { kind: 'carry'; path: [number, number][]; speed: number; pause: number }
  | { kind: 'serve' };

export interface PoseClips {
  idle: THREE.AnimationClip;
  walk: THREE.AnimationClip;
  /** ground speed of the walk clip at time scale 1 (m/s) */
  walkSpeed: number;
}

interface Arm {
  arm?: THREE.Object3D;
  fore?: THREE.Object3D;
  hand?: THREE.Object3D;
  l1: number;
  l2: number;
}

interface Entry {
  root: THREE.Object3D;
  act: PoseAct;
  baseYaw: number;
  yaw: number;
  R: Arm;
  L: Arm;
  head?: THREE.Object3D;
  phase: number;
  /** things held or used (kopi pot, mug, the stream between them, a cloth, a cup on a saucer) */
  props: THREE.Object3D[];
  mixer?: THREE.AnimationMixer;
  clips?: PoseClips;
  walkAct?: THREE.AnimationAction;
  idleAct?: THREE.AnimationAction;
  /** carry: distance along the path, direction, time left standing at an end */
  s: number;
  dir: 1 | -1;
  wait: number;
  moving: number;
}

const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _c = new THREE.Vector3(), _e = new THREE.Vector3(), _s = new THREE.Vector3();
const _q1 = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _q3 = new THREE.Quaternion();
const _S = new THREE.Vector3(), _T = new THREE.Vector3(), _E = new THREE.Vector3(), _d = new THREE.Vector3(), _p = new THREE.Vector3(), _h = new THREE.Vector3(), _hd = new THREE.Vector3();

/** Turn a bone so that its first child bone lies along `dir` (world). Its own world matrix is refreshed. */
function aim(bone: THREE.Object3D | undefined, dir: THREE.Vector3) {
  if (!bone || !bone.parent) return;
  const child = bone.children.find((c) => (c as THREE.Bone).isBone);
  if (!child) return;
  bone.updateMatrix();
  bone.matrixWorld.multiplyMatrices(bone.parent.matrixWorld, bone.matrix);
  const bp = _a.setFromMatrixPosition(bone.matrixWorld);
  const cur = _b.copy(child.position).applyMatrix4(bone.matrixWorld).sub(bp).normalize();
  const delta = _q1.setFromUnitVectors(cur, dir);
  bone.matrixWorld.decompose(_e, _q2, _s);
  bone.parent.matrixWorld.decompose(_e, _q3, _s);
  _q3.invert();
  bone.quaternion.copy(_q3.multiply(delta.multiply(_q2)));
  bone.updateMatrix();
  bone.matrixWorld.multiplyMatrices(bone.parent.matrixWorld, bone.matrix);
}

/**
 * Put the wrist of an arm at `T` (world), the elbow swung toward `pole`. `hand`: the way the fingers point.
 * Returns the elbow position in _E. The shoulder's parent chain must have current world matrices.
 */
function reach(a: Arm, T: THREE.Vector3, pole: THREE.Vector3, handDir?: THREE.Vector3) {
  if (!a.arm || !a.fore || !a.arm.parent) return;
  a.arm.updateMatrix();
  a.arm.matrixWorld.multiplyMatrices(a.arm.parent.matrixWorld, a.arm.matrix);
  _S.setFromMatrixPosition(a.arm.matrixWorld);
  _d.copy(T).sub(_S);
  let d = _d.length();
  if (d < 1e-4) return;
  _d.multiplyScalar(1 / d);
  d = Math.min(Math.max(d, Math.abs(a.l1 - a.l2) + 0.02), a.l1 + a.l2 - 0.004);
  const along = (a.l1 * a.l1 - a.l2 * a.l2 + d * d) / (2 * d);
  const off = Math.sqrt(Math.max(0, a.l1 * a.l1 - along * along));
  _p.copy(pole).addScaledVector(_d, -pole.dot(_d));
  if (_p.lengthSq() < 1e-6) _p.set(0, -1, 0).addScaledVector(_d, _d.y);
  _p.normalize();
  _E.copy(_S).addScaledVector(_d, along).addScaledVector(_p, off);
  _T.copy(_S).addScaledVector(_d, d);
  aim(a.arm, _h.copy(_E).sub(_S).normalize());
  aim(a.fore, _h.copy(_T).sub(_E).normalize());
  if (a.hand && handDir) aim(a.hand, handDir);
}

const smooth = (x: number) => (x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x));

function armOf(bones: Record<string, THREE.Object3D>, side: 'Right' | 'Left'): Arm {
  const arm = bones[`${side}Arm`], fore = bones[`${side}ForeArm`], hand = bones[`${side}Hand`];
  let l1 = 0.28, l2 = 0.26;
  if (arm && fore && hand) {
    l1 = arm.getWorldPosition(_a).distanceTo(fore.getWorldPosition(_b));
    l2 = fore.getWorldPosition(_a).distanceTo(hand.getWorldPosition(_b));
  }
  return { arm, fore, hand, l1, l2 };
}

/** Poses everyone the shop rooms have given something to do. One instance, owned by the room system. */
export class RoomPoser {
  private list: Entry[] = [];
  private time = 0;

  add(root: THREE.Object3D, act: PoseAct, baseYaw: number, seed: number, props: THREE.Object3D[] = [], mixer?: THREE.AnimationMixer, clips?: PoseClips) {
    root.updateMatrixWorld(true);
    const bones: Record<string, THREE.Object3D> = {};
    root.traverse((o) => {
      if ((o as THREE.Bone).isBone) bones[o.name] = o;
    });
    const e: Entry = {
      root, act, baseYaw, yaw: baseYaw, R: armOf(bones, 'Right'), L: armOf(bones, 'Left'), head: bones['Head'], phase: (Math.abs(seed) * 0.6180339) % 1, props, mixer, clips,
      s: 0, dir: 1, wait: 0, moving: 0,
    };
    if (act.kind === 'carry' && mixer && clips) {
      e.walkAct = mixer.clipAction(clips.walk);
      e.idleAct = mixer.clipAction(clips.idle);
      e.walkAct.play();
      e.idleAct.play();
      e.walkAct.setEffectiveWeight(0);
      e.idleAct.setEffectiveWeight(1);
      e.wait = 1 + e.phase * 4;
    }
    this.list.push(e);
  }

  remove(root: THREE.Object3D) {
    for (const e of this.list) if (e.root === root) for (const p of e.props) p.removeFromParent();
    this.list = this.list.filter((e) => e.root !== root);
  }

  /** Movement that has to happen before the mixer runs (the carrier's walk). */
  step(dt: number) {
    for (const e of this.list) {
      const a = e.act;
      if (a.kind !== 'carry' || a.path.length < 2) continue;
      // length of the path and the point at distance s
      let total = 0;
      for (let i = 1; i < a.path.length; i++) total += Math.hypot(a.path[i][0] - a.path[i - 1][0], a.path[i][1] - a.path[i - 1][1]);
      let want = 0;
      if (e.wait > 0) e.wait -= dt;
      else {
        want = 1;
        e.s += e.dir * a.speed * dt;
        if (e.s >= total || e.s <= 0) {
          e.s = Math.max(0, Math.min(total, e.s));
          e.dir = e.dir === 1 ? -1 : 1;
          e.wait = a.pause * (0.7 + 0.6 * ((e.phase * 7 + this.time) % 1));
        }
      }
      e.moving += (want - e.moving) * Math.min(1, dt * 6);
      let s = e.s, x = a.path[0][0], z = a.path[0][1], hx = 0, hz = 1;
      for (let i = 1; i < a.path.length; i++) {
        const dx = a.path[i][0] - a.path[i - 1][0], dz = a.path[i][1] - a.path[i - 1][1];
        const L = Math.hypot(dx, dz) || 1e-6;
        if (s <= L || i === a.path.length - 1) {
          const t = Math.min(1, s / L);
          x = a.path[i - 1][0] + dx * t;
          z = a.path[i - 1][1] + dz * t;
          hx = (dx / L) * e.dir;
          hz = (dz / L) * e.dir;
          break;
        }
        s -= L;
      }
      e.root.position.x = x;
      e.root.position.z = z;
      const yawWant = Math.atan2(hx, hz);
      let dy = yawWant - e.yaw;
      dy = Math.atan2(Math.sin(dy), Math.cos(dy));
      e.yaw += dy * Math.min(1, dt * 7);
      e.root.rotation.y = e.yaw;
      if (e.walkAct && e.idleAct && e.clips) {
        e.walkAct.setEffectiveWeight(e.moving);
        e.idleAct.setEffectiveWeight(1 - e.moving);
        e.walkAct.timeScale = a.speed / Math.max(0.3, e.clips.walkSpeed);
      }
    }
  }

  /** After the mixers and the crowd's own pose layers: arms onto tables, pots, cloths; the turn to a customer. */
  apply(dt: number, cam: THREE.Vector3, player: THREE.Vector3 | null) {
    this.time += dt;
    const t = this.time;
    for (const e of this.list) {
      const o = e.root;
      if (!o.visible) {
        for (const p of e.props) p.visible = false;
        continue;
      }
      const dxc = o.position.x - cam.x, dzc = o.position.z - cam.z;
      const near = dxc * dxc + dzc * dzc < 30 * 30;
      const a = e.act;
      if (a.kind === 'serve') {
        // turn to whoever walks up to the counter, and back to the room when they leave
        let want = e.baseYaw;
        if (player) {
          const px = player.x - o.position.x, pz = player.z - o.position.z;
          const d = Math.hypot(px, pz);
          if (d < 5.5 && d > 0.3) {
            let off = Math.atan2(px, pz) - e.baseYaw;
            off = Math.atan2(Math.sin(off), Math.cos(off));
            if (Math.abs(off) < 1.9) want = e.baseYaw + Math.max(-1.25, Math.min(1.25, off));
          }
        }
        let dy = want - e.yaw;
        dy = Math.atan2(Math.sin(dy), Math.cos(dy));
        e.yaw += dy * Math.min(1, dt * 3.2);
        o.rotation.y = e.yaw;
        continue;
      }
      if (!near) {
        for (const p of e.props) p.visible = false;
        continue;
      }
      const yaw = o.rotation.y;
      const fx = Math.sin(yaw), fz = Math.cos(yaw);
      const rx = -Math.cos(yaw), rz = Math.sin(yaw); // the character's right
      o.updateMatrixWorld(true);
      if (a.kind === 'table') {
        // the point of the table's edge nearest the sitter, and the wrists a hand's length in from it
        let ex = o.position.x - a.cx, ez = o.position.z - a.cz;
        const el = Math.hypot(ex, ez) || 1;
        ex /= el;
        ez /= el;
        const sway = Math.sin(t * 0.5 + e.phase * 9) * 0.006;
        const style = a.style % 4;
        const onTable = (side: 1 | -1, inset: number, apart: number) => _T.set(a.cx + ex * (a.r - inset) + rx * side * apart + sway * side, a.top + 0.038, a.cz + ez * (a.r - inset) + rz * side * apart);
        const onThigh = (side: 1 | -1) => _T.set(o.position.x + fx * 0.3 + rx * side * 0.13, a.seatTop + 0.15, o.position.z + fz * 0.3 + rz * side * 0.13);
        for (const side of [1, -1] as const) {
          const arm = side === 1 ? e.R : e.L;
          const rest = (style === 1 && side === -1) || (style === 2 && side === 1);
          const T = rest ? onThigh(side) : style === 3 ? onTable(side, 0.2, 0.09) : onTable(side, 0.12 + (side === 1 ? 0.03 : 0), 0.17);
          const Tx = T.x, Ty = T.y, Tz = T.z;
          // elbow down and out; if that would put it through the table's edge, swing it out to the side instead
          for (let k = 0; k < 3; k++) {
            _c.set(rx * side * (0.55 + k * 0.5) - fx * (0.25 + k * 0.15), -1 + k * 0.35, rz * side * (0.55 + k * 0.5) - fz * (0.25 + k * 0.15));
            _T.set(Tx, Ty, Tz);
            reach(arm, _T, _c, rest ? undefined : _hd.set(-ex * 0.9 - rx * side * 0.35, -0.04, -ez * 0.9 - rz * side * 0.35).normalize());
            if (rest) break;
            const inX = _E.x - a.cx, inZ = _E.z - a.cz;
            if (Math.hypot(inX, inZ) > a.r + 0.03 || _E.y > a.top + 0.045) break;
          }
        }
        continue;
      }
      if (a.kind === 'pull') {
        // pulling kopi: the pot rises as it pours into the mug held low, then comes back down
        const cyc = (t * 0.42 + e.phase) % 1;
        const up = cyc < 0.3 ? smooth(cyc / 0.3) : cyc < 0.42 ? 1 : cyc < 0.62 ? 1 - smooth((cyc - 0.42) / 0.2) : 0;
        const pouring = cyc > 0.06 && cyc < 0.5;
        e.R.arm?.parent?.updateWorldMatrix(true, false);
        const sy = e.R.arm ? _a.setFromMatrixPosition(e.R.arm.matrixWorld).y : o.position.y + 1.35;
        const by = sy - 0.36;
        _T.set(o.position.x + fx * 0.3 - rx * 0.12, by, o.position.z + fz * 0.3 - rz * 0.12);
        const mx = _T.x, my = _T.y, mz = _T.z;
        reach(e.L, _T, _c.set(-rx * 0.5 - fx * 0.2, -1, -rz * 0.5 - fz * 0.2), _hd.set(fx, 0.1, fz).normalize());
        _T.set(o.position.x + fx * 0.3 + rx * 0.22, by + 0.16 + up * 0.5, o.position.z + fz * 0.3 + rz * 0.22);
        const px = _T.x, py = _T.y, pz = _T.z;
        reach(e.R, _T, _c.set(rx * 0.9 - fx * 0.2, -0.5, rz * 0.9 - fz * 0.2), _hd.set(fx * 0.8 - rx * 0.5, -0.3, fz * 0.8 - rz * 0.5).normalize());
        const [pot, mug, stream] = e.props;
        if (pot) {
          pot.visible = true;
          // held by its handle, tipped forward to pour
          // the pot's spout runs along its +x: turned to the holder's left, over the mug; the handle is in the right hand
          pot.position.set(px - rx * 0.085, py - 0.11, pz - rz * 0.085);
          pot.rotation.set(0, yaw, pouring ? -0.75 : -0.12, 'YXZ');
        }
        if (mug) {
          mug.visible = true;
          mug.position.set(mx - rx * 0.03 + fx * 0.05, my - 0.04, mz - rz * 0.03 + fz * 0.05);
          mug.rotation.set(0, yaw, 0);
        }
        if (stream) {
          stream.visible = pouring && near;
          if (stream.visible && pot && mug) {
            // from the spout tip down into the mug
            const sx = pot.position.x - rx * 0.3, szz = pot.position.z - rz * 0.3, syy = pot.position.y + 0.012;
            const ty = mug.position.y + 0.07;
            stream.position.set((sx + mug.position.x) / 2, (syy + ty) / 2, (szz + mug.position.z) / 2);
            const len = Math.hypot(sx - mug.position.x, syy - ty, szz - mug.position.z);
            stream.scale.set(1, len, 1);
            _d.set(mug.position.x - sx, ty - syy, mug.position.z - szz).normalize();
            stream.quaternion.setFromUnitVectors(_p.set(0, 1, 0), _d);
          }
        }
        continue;
      }
      if (a.kind === 'wipe') {
        // a cloth worked round the near side of the table top for a while, then a rest
        const cyc = (t * 0.085 + e.phase) % 1;
        const [cloth] = e.props;
        if (cyc > 0.62) {
          if (cloth) {
            cloth.visible = true;
            cloth.rotation.set(0, e.phase * 6, 0);
          }
          continue;
        }
        let ex = o.position.x - a.cx, ez = o.position.z - a.cz;
        const el = Math.hypot(ex, ez) || 1;
        ex /= el;
        ez /= el;
        const w = t * 3.1 + e.phase * 5;
        const ox = Math.cos(w) * 0.13, oz = Math.sin(w * 1.3) * 0.1;
        _T.set(a.cx + ex * (a.r - 0.24) + rx * (0.05 + ox) - ex * oz, a.top + 0.035, a.cz + ez * (a.r - 0.24) + rz * (0.05 + ox) - ez * oz);
        const cx = _T.x, cz = _T.z;
        reach(e.R, _T, _c.set(rx * 0.8 - fx * 0.3, -0.6, rz * 0.8 - fz * 0.3), _hd.set(-ex, -0.05, -ez).normalize());
        if (cloth) {
          cloth.visible = true;
          cloth.position.set(cx - ex * 0.07, a.top + 0.008, cz - ez * 0.07);
          cloth.rotation.set(0, yaw + w * 0.2, 0);
        }
        continue;
      }
      if (a.kind === 'carry') {
        // a cup and saucer carried out in the right hand, forearm level in front
        e.R.arm?.parent?.updateWorldMatrix(true, false);
        const sy = e.R.arm ? _a.setFromMatrixPosition(e.R.arm.matrixWorld).y : o.position.y + 1.35;
        _T.set(o.position.x + fx * 0.3 + rx * 0.14, sy - 0.3, o.position.z + fz * 0.3 + rz * 0.14);
        const hx = _T.x, hy = _T.y, hz = _T.z;
        reach(e.R, _T, _c.set(rx * 0.5 - fx * 0.3, -1, rz * 0.5 - fz * 0.3), _hd.set(fx, 0, fz));
        const [cup] = e.props;
        if (cup) {
          // out with a full cup, back with the empty one: both look the same from here
          cup.visible = true;
          cup.position.set(hx + fx * 0.07, hy + 0.035, hz + fz * 0.07);
          cup.rotation.set(0, yaw, 0);
        }
      }
    }
  }
}

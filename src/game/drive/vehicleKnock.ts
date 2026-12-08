// What happens to the *other* car in a crash. The player's car model hands over the impulse; the hit
// vehicle is shoved and spun by its mass and the contact point, scrubs off the speed on its tyres, sits
// stunned for a moment, then eases back into its lane. Traffic and buses ride their lane polylines, so the
// shove is an offset on top of the lane pose (apply() after the lane update); parked cars move for real.
// A shoved vehicle that runs into another one passes the momentum on (box against box, by mass), so a
// hard hit can set off a pile-up; boxes never slide through each other.
import type * as THREE from 'three';

interface Body {
  vx: number;
  vz: number;
  w: number;
  ox: number;
  oz: number;
  oyaw: number;
  /** Seconds since the last hit. */
  t: number;
  /** Parked / abandoned: no lane to return to, the shove moves the car itself. */
  free: boolean;
  /** Keeps a parked car's own heading record in step (the engine's vehicleState). */
  vs?: { heading: number };
  mass: number;
  halfLen: number;
  halfWid: number;
  /** Stays where it ended up (wrecked, driver out): no easing back into the lane. */
  stay: boolean;
}

/** A vehicle box the knocked ones can run into (filled by the engine, reused). */
export interface KnockBox {
  g: THREE.Object3D | null;
  x: number;
  z: number;
  h: number;
  hl: number;
  hw: number;
  mass: number;
  vx: number;
  vz: number;
  /** Lane vehicle (traffic / bus) or the player's car: how a push reaches it. */
  kind: 'lane' | 'free' | 'player' | 'cop';
}

export interface KnockHost {
  /** World blocked (buildings, walls): a shove stops there. */
  blocked(x: number, z: number): boolean;
  /** Vehicle boxes near (x, z) into `out`; returns the count. */
  boxesNear(x: number, z: number, out: KnockBox[]): number;
  /** Knocked vehicle `a` ran into `b` with impulse j (N s) along n (from b to a) at (px, pz). */
  onContact(a: THREE.Object3D, b: KnockBox, px: number, pz: number, nx: number, nz: number, j: number, closing: number): void;
}

const STUN_S = 1.6;

export class VehicleKnock {
  private bodies = new Map<THREE.Object3D, Body>();
  private list: THREE.Object3D[] = [];
  private boxes: KnockBox[] = Array.from({ length: 24 }, () => ({ g: null, x: 0, z: 0, h: 0, hl: 0, hw: 0, mass: 0, vx: 0, vz: 0, kind: 'lane' as const }));

  /**
   * Impulse (jx, jz) in N·s applied at world point (px, pz) to vehicle `g` of the given mass and
   * half extents. `free` for vehicles that are not on a lane (parked, abandoned).
   */
  hit(g: THREE.Object3D, mass: number, halfLen: number, halfWid: number, px: number, pz: number, jx: number, jz: number, free: boolean, vs?: { heading: number }) {
    let b = this.bodies.get(g);
    if (!b) {
      b = { vx: 0, vz: 0, w: 0, ox: 0, oz: 0, oyaw: 0, t: 0, free, vs, mass, halfLen, halfWid, stay: false };
      this.bodies.set(g, b);
      this.list.push(g);
    }
    b.mass = mass;
    b.halfLen = halfLen;
    b.halfWid = halfWid;
    const I = (mass * ((2 * halfLen) ** 2 + (2 * halfWid) ** 2)) / 12;
    b.vx += jx / mass;
    b.vz += jz / mass;
    // Same convention as the player's car: + yaw rate turns left; perp(r) = (r.z, -r.x).
    const rx = px - g.position.x, rz = pz - g.position.z;
    b.w += Math.max(-2.8, Math.min(2.8, (rz * jx - rx * jz) / I));
    if (Math.abs(b.w) > 3.2) b.w = Math.sign(b.w) * 3.2;
    const sp = Math.hypot(b.vx, b.vz);
    if (sp > 16) { b.vx *= 16 / sp; b.vz *= 16 / sp; }
    b.t = 0;
  }

  /** Keep it where it ended up (wrecked, abandoned): it does not ease back into its lane. */
  stay(g: THREE.Object3D, on = true) {
    const b = this.bodies.get(g);
    if (b) b.stay = on;
  }

  /** Forget a vehicle (respawned, rebuilt): its lane pose is its own again. */
  release(g: THREE.Object3D) {
    if (!this.bodies.delete(g)) return;
    const i = this.list.indexOf(g);
    if (i >= 0) this.list.splice(i, 1);
  }

  /** Stopped by the crash (and still sorting itself out): its driver holds still. */
  stunned(g: THREE.Object3D) {
    const b = this.bodies.get(g);
    return Boolean(b && (b.stay || b.t < STUN_S || Math.hypot(b.vx, b.vz) > 0.3));
  }

  /** Mass (kg) it was given at its last hit (0 = not knocked). */
  mass(g: THREE.Object3D) {
    return this.bodies.get(g)?.mass ?? 0;
  }

  /** Current shove velocity (m/s), for the boxes the others test against. */
  velocity(g: THREE.Object3D): { vx: number; vz: number } | null {
    const b = this.bodies.get(g);
    return b ? b : null;
  }

  /** Advance every knocked vehicle. */
  update(dt: number, host: KnockHost) {
    for (let li = this.list.length - 1; li >= 0; li--) {
      const g = this.list[li];
      const b = this.bodies.get(g);
      if (!b) {
        this.list.splice(li, 1);
        continue;
      }
      b.t += dt;
      // Tyres scrub the shove off: sliding sideways stops fast (about 0.85 g), shunted along its length the
      // car rolls and its startled driver brakes (about 0.45 g). Spin dies away.
      const sp = Math.hypot(b.vx, b.vz);
      if (sp > 0) {
        const hh = g.rotation.y, fx = Math.sin(hh), fz = Math.cos(hh);
        let vl = b.vx * fx + b.vz * fz;
        let vt = b.vx * fz - b.vz * fx;
        vl = Math.sign(vl) * Math.max(0, Math.abs(vl) - 4.4 * dt);
        vt = Math.sign(vt) * Math.max(0, Math.abs(vt) - 8.4 * dt);
        b.vx = fx * vl + fz * vt;
        b.vz = fz * vl - fx * vt;
      }
      b.w *= Math.exp(-dt * 2.6);
      if (Math.abs(b.w) < 0.02) b.w = 0;
      const dx = b.vx * dt, dz = b.vz * dt, dy = b.w * dt;
      const cx = g.position.x, cz = g.position.z;
      if (host.blocked(cx + dx * 6, cz + dz * 6)) {
        // Shoved into a wall: it stops there.
        b.vx = b.vz = 0;
      } else if (b.free) {
        g.position.x += dx;
        g.position.z += dz;
      } else {
        b.ox += dx;
        b.oz += dz;
      }
      if (b.free) {
        g.rotation.y += dy;
        if (b.vs) b.vs.heading = g.rotation.y;
      } else b.oyaw += dy;
      if (sp > 0.4 || Math.abs(b.w) > 0.3) this.collideOthers(g, b, host);
      if (!b.free && !b.stay && b.t > STUN_S && Math.hypot(b.vx, b.vz) < 0.3) {
        // Recover: steer back into the lane.
        const back = Math.min(1, dt * 1.4);
        const L = Math.hypot(b.ox, b.oz);
        const step = Math.min(L, Math.max(L * back, 1.2 * dt));
        if (L > 1e-4) { b.ox -= (b.ox / L) * step; b.oz -= (b.oz / L) * step; }
        b.oyaw -= b.oyaw * back;
      }
      const settled = Math.hypot(b.vx, b.vz) < 0.05 && Math.abs(b.w) < 0.02 && b.t > STUN_S;
      if (!b.stay && settled && (b.free || (Math.hypot(b.ox, b.oz) < 0.02 && Math.abs(b.oyaw) < 0.005))) {
        this.bodies.delete(g);
        this.list.splice(li, 1);
      }
    }
  }

  /** Box against box (separating axes): pass momentum to whatever the shoved vehicle runs into. */
  private collideOthers(g: THREE.Object3D, b: Body, host: KnockHost) {
    const n = host.boxesNear(g.position.x, g.position.z, this.boxes);
    // this frame's pose (lane cars get their offset in apply(), after the lane pose)
    const ax = g.position.x, az = g.position.z, ah = g.rotation.y;
    const afx = Math.sin(ah), afz = Math.cos(ah), alx = afz, alz = -afx;
    for (let i = 0; i < n; i++) {
      const o = this.boxes[i];
      if (o.g === g) continue;
      const ofx = Math.sin(o.h), ofz = Math.cos(o.h), olx = ofz, olz = -ofx;
      const ddx = o.x - ax, ddz = o.z - az;
      if (ddx * ddx + ddz * ddz > (b.halfLen + o.hl + 1) ** 2) continue;
      // four candidate axes; keep the one with the least overlap
      let best = Infinity, bnx = 0, bnz = 0;
      for (let k = 0; k < 4; k++) {
        const nx = k === 0 ? afx : k === 1 ? alx : k === 2 ? ofx : olx;
        const nz = k === 0 ? afz : k === 1 ? alz : k === 2 ? ofz : olz;
        const ra = Math.abs(afx * nx + afz * nz) * b.halfLen + Math.abs(alx * nx + alz * nz) * b.halfWid;
        const rb = Math.abs(ofx * nx + ofz * nz) * o.hl + Math.abs(olx * nx + olz * nz) * o.hw;
        const dist = ddx * nx + ddz * nz;
        const ov = ra + rb - Math.abs(dist);
        if (ov <= 0) { best = -1; break; }
        if (ov < best) {
          best = ov;
          // normal from the other box toward this one
          const sgn = dist > 0 ? -1 : 1;
          bnx = nx * sgn;
          bnz = nz * sgn;
        }
      }
      if (best <= 0) continue;
      // separate: this one backs off along the normal (the other keeps its lane pose)
      const push = Math.min(0.25, best);
      if (b.free) { g.position.x += bnx * push; g.position.z += bnz * push; }
      else { b.ox += bnx * push; b.oz += bnz * push; }
      const ov = this.bodies.get(o.g as THREE.Object3D);
      const ovx = ov ? ov.vx : o.vx, ovz = ov ? ov.vz : o.vz;
      const vrel = (b.vx - ovx) * bnx + (b.vz - ovz) * bnz;
      if (vrel >= 0) continue;
      const e = 0.15;
      const j = (-(1 + e) * vrel) / (1 / b.mass + 1 / o.mass);
      b.vx += (j * bnx) / b.mass;
      b.vz += (j * bnz) / b.mass;
      // contact point: midway, on the line between the centres
      const px = ax + ddx * (b.halfLen / (b.halfLen + o.hl)), pz = az + ddz * (b.halfLen / (b.halfLen + o.hl));
      if (o.g && o.kind !== 'player') {
        if (o.kind === 'cop') {
          // police cars move themselves; the engine passes it on
        } else this.hit(o.g, o.mass, o.hl, o.hw, px, pz, -j * bnx, -j * bnz, o.kind === 'free');
      }
      host.onContact(g, o, px, pz, bnx, bnz, j, -vrel);
    }
  }

  /** Lane vehicles: add the crash offset after the lane pose has been written this frame. */
  apply(g: THREE.Object3D) {
    const b = this.bodies.get(g);
    if (!b || b.free) return;
    g.position.x += b.ox;
    g.position.z += b.oz;
    g.rotation.y += b.oyaw;
  }

  get count() {
    return this.list.length;
  }
}

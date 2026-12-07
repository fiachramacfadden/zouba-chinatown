// What happens to the *other* car in a crash. The player's car model hands over the impulse; the hit
// vehicle is shoved and spun by its mass and the contact point, scrubs off the speed on its tyres, sits
// stunned for a moment, then eases back into its lane. Traffic and buses ride their lane polylines, so the
// shove is an offset on top of the lane pose (apply() after the lane update); parked cars move for real.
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
}

const STUN_S = 1.6;

export class VehicleKnock {
  private bodies = new Map<THREE.Object3D, Body>();

  /**
   * Impulse (jx, jz) in N·s applied at world point (px, pz) to vehicle `g` of the given mass and
   * half extents. `free` for vehicles that are not on a lane (parked, abandoned).
   */
  hit(g: THREE.Object3D, mass: number, halfLen: number, halfWid: number, px: number, pz: number, jx: number, jz: number, free: boolean, vs?: { heading: number }) {
    let b = this.bodies.get(g);
    if (!b) {
      b = { vx: 0, vz: 0, w: 0, ox: 0, oz: 0, oyaw: 0, t: 0, free, vs };
      this.bodies.set(g, b);
    }
    const I = (mass * ((2 * halfLen) ** 2 + (2 * halfWid) ** 2)) / 12;
    b.vx += jx / mass;
    b.vz += jz / mass;
    // Same convention as the player's car: + yaw rate turns left; perp(r) = (r.z, -r.x).
    const rx = px - g.position.x, rz = pz - g.position.z;
    b.w += Math.max(-2.5, Math.min(2.5, (rz * jx - rx * jz) / I));
    const sp = Math.hypot(b.vx, b.vz);
    if (sp > 14) { b.vx *= 14 / sp; b.vz *= 14 / sp; }
    b.t = 0;
  }

  /** Stopped by the crash (and still sorting itself out): its driver holds still. */
  stunned(g: THREE.Object3D) {
    const b = this.bodies.get(g);
    return Boolean(b && (b.t < STUN_S || Math.hypot(b.vx, b.vz) > 0.3));
  }

  /** Advance every knocked vehicle. `blocked` stops a shove at walls. */
  update(dt: number, blocked: (x: number, z: number) => boolean) {
    for (const [g, b] of this.bodies) {
      b.t += dt;
      // Tyres scrub the shove off (sideways skids stop fast), spin dies away.
      const sp = Math.hypot(b.vx, b.vz);
      if (sp > 0) {
        const k = Math.max(0, sp - 8 * dt) / sp;
        b.vx *= k;
        b.vz *= k;
      }
      b.w *= Math.exp(-dt * 2.6);
      if (Math.abs(b.w) < 0.02) b.w = 0;
      const dx = b.vx * dt, dz = b.vz * dt, dy = b.w * dt;
      const cx = g.position.x, cz = g.position.z;
      if (blocked(cx + dx * 6, cz + dz * 6)) {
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
      if (!b.free && b.t > STUN_S && Math.hypot(b.vx, b.vz) < 0.3) {
        // Recover: steer back into the lane.
        const back = Math.min(1, dt * 1.4);
        const L = Math.hypot(b.ox, b.oz);
        const step = Math.min(L, Math.max(L * back, 1.2 * dt));
        if (L > 1e-4) { b.ox -= (b.ox / L) * step; b.oz -= (b.oz / L) * step; }
        b.oyaw -= b.oyaw * back;
      }
      const settled = Math.hypot(b.vx, b.vz) < 0.05 && Math.abs(b.w) < 0.02 && b.t > STUN_S;
      if (settled && (b.free || (Math.hypot(b.ox, b.oz) < 0.02 && Math.abs(b.oyaw) < 0.005))) this.bodies.delete(g);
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
    return this.bodies.size;
  }
}

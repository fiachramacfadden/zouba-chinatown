// What the player's car leaves on the street's hard surfaces: chips and cracks knocked into plaster walls
// and shophouse columns (with dust and flakes), and smashed shopfront glass (a crazed pane with a hole,
// shards on the five-foot way). Marks are pooled instanced quads (oldest reused), so a long rampage
// costs a fixed few draw calls; the shards, flakes and dust go through the crash particle pools (crashFx.ts).
import * as THREE from 'three';
import type { CrashFx } from './crashFx';

const rnd = (a: number, b: number) => a + Math.random() * (b - a);

/** Chipped plaster: a pale broken-off patch with a darker rim, flakes and hairline cracks running off it. */
function chipTexture(): THREE.CanvasTexture {
  const S = 256;
  const cv = document.createElement('canvas');
  cv.width = cv.height = S;
  const g = cv.getContext('2d')!;
  g.clearRect(0, 0, S, S);
  const blob = (cx: number, cy: number, r: number, fill: string) => {
    g.beginPath();
    const n = 22;
    for (let i = 0; i <= n; i++) {
      const a = (i / n) * Math.PI * 2;
      const rr = r * (0.62 + Math.random() * 0.5);
      const x = cx + Math.cos(a) * rr, y = cy + Math.sin(a) * rr;
      if (i === 0) g.moveTo(x, y);
      else g.lineTo(x, y);
    }
    g.closePath();
    g.fillStyle = fill;
    g.fill();
  };
  // scuffed halo, the broken patch (exposed render), its shadowed lip
  blob(S / 2, S / 2, S * 0.4, 'rgba(70,62,52,0.28)');
  blob(S / 2, S / 2, S * 0.27, 'rgba(120,108,92,0.95)');
  blob(S / 2 + 4, S / 2 + 3, S * 0.2, 'rgba(160,148,128,0.95)');
  for (let i = 0; i < 26; i++) blob(S / 2 + rnd(-60, 60), S / 2 + rnd(-60, 60), rnd(3, 9), `rgba(${80 + (Math.random() * 60) | 0},${72 + (Math.random() * 50) | 0},${60 + (Math.random() * 40) | 0},0.85)`);
  // hairline cracks
  g.strokeStyle = 'rgba(40,34,28,0.85)';
  for (let k = 0; k < 7; k++) {
    let x = S / 2 + rnd(-20, 20), y = S / 2 + rnd(-20, 20);
    const a0 = Math.random() * Math.PI * 2;
    g.lineWidth = rnd(1, 2.2);
    g.beginPath();
    g.moveTo(x, y);
    for (let s = 0; s < 9; s++) {
      const a = a0 + rnd(-0.5, 0.5);
      x += Math.cos(a) * rnd(6, 14);
      y += Math.sin(a) * rnd(6, 14);
      g.lineTo(x, y);
    }
    g.stroke();
  }
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

/** Smashed shop glass: crazed radial and ring cracks round a ragged hole. */
function glassTexture(): THREE.CanvasTexture {
  const S = 512;
  const cv = document.createElement('canvas');
  cv.width = cv.height = S;
  const g = cv.getContext('2d')!;
  g.clearRect(0, 0, S, S);
  const cx = S / 2, cy = S * 0.55;
  // the hole: dark ragged opening (the unlit shop behind)
  g.beginPath();
  const n = 26;
  for (let i = 0; i <= n; i++) {
    const a = (i / n) * Math.PI * 2;
    const r = S * (0.2 + Math.random() * 0.12) * (i % 2 ? 0.75 : 1);
    const x = cx + Math.cos(a) * r * 1.15, y = cy + Math.sin(a) * r;
    if (i === 0) g.moveTo(x, y);
    else g.lineTo(x, y);
  }
  g.closePath();
  g.fillStyle = 'rgba(12,14,16,0.88)';
  g.fill();
  // radial cracks
  g.strokeStyle = 'rgba(235,242,246,0.9)';
  const rays: number[] = [];
  for (let k = 0; k < 22; k++) {
    const a0 = (k / 22) * Math.PI * 2 + rnd(-0.1, 0.1);
    rays.push(a0);
    let x = cx + Math.cos(a0) * S * 0.16, y = cy + Math.sin(a0) * S * 0.14;
    g.lineWidth = rnd(1.2, 2.6);
    g.beginPath();
    g.moveTo(x, y);
    const len = rnd(0.28, 0.5) * S;
    for (let s = 0; s < 8; s++) {
      const a = a0 + rnd(-0.12, 0.12);
      x += Math.cos(a) * (len / 8);
      y += Math.sin(a) * (len / 8);
      g.lineTo(x, y);
    }
    g.stroke();
  }
  // concentric rings between the rays
  g.lineWidth = 1.2;
  for (const rr of [0.24, 0.31, 0.4]) {
    g.beginPath();
    for (let k = 0; k <= rays.length; k++) {
      const a = rays[k % rays.length] + (k >= rays.length ? Math.PI * 2 : 0);
      const r = S * rr * rnd(0.9, 1.1);
      const x = cx + Math.cos(a) * r * 1.1, y = cy + Math.sin(a) * r;
      if (k === 0) g.moveTo(x, y);
      else g.lineTo(x, y);
    }
    g.stroke();
  }
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

/** A fixed pool of flat marks stuck on walls (instanced quads; the oldest is reused when full). */
class MarkPool {
  readonly mesh: THREE.InstancedMesh;
  private next = 0;
  private _m = new THREE.Matrix4();
  private _q = new THREE.Quaternion();
  private _e = new THREE.Euler(0, 0, 0, 'YXZ');
  private _p = new THREE.Vector3();
  private _s = new THREE.Vector3();
  constructor(readonly cap: number, mat: THREE.Material, name: string) {
    this.mesh = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), mat, cap);
    this.mesh.name = name;
    this.mesh.count = 0;
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 2;
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  }
  /** A w x h mark centred at (x, y, z) on a wall whose outward normal is (nx, nz), turned by `roll`. */
  put(x: number, y: number, z: number, nx: number, nz: number, w: number, h: number, roll: number) {
    const i = this.next;
    this.next = (this.next + 1) % this.cap;
    if (this.mesh.count < this.cap) this.mesh.count++;
    this._e.set(0, Math.atan2(nx, nz), roll);
    this._q.setFromEuler(this._e);
    this._p.set(x + nx * 0.015, y, z + nz * 0.015);
    this._s.set(w, h, 1);
    this._m.compose(this._p, this._q, this._s);
    this.mesh.setMatrixAt(i, this._m);
    this.mesh.instanceMatrix.needsUpdate = true;
  }
  clear() {
    this.mesh.count = 0;
    this.next = 0;
  }
}

export interface StreetDamageHost {
  fx: CrashFx;
}

export class StreetDamage {
  private chips: MarkPool;
  private panes: MarkPool;
  private lastChip = { x: 0, z: 0, t: -1e9 };

  constructor(scene: THREE.Object3D, private host: StreetDamageHost) {
    const decal = (map: THREE.Texture, rough: number) =>
      new THREE.MeshStandardMaterial({ map, transparent: true, depthWrite: false, roughness: rough, metalness: 0, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 });
    this.chips = new MarkPool(96, decal(chipTexture(), 0.95), 'wallChips');
    this.panes = new MarkPool(24, decal(glassTexture(), 0.15), 'smashedPanes');
    scene.add(this.chips.mesh, this.panes.mesh);
  }

  /**
   * The car hit a wall or a column at (x, z), the surface facing (nx, nz): `strength` closing speed and
   * `slide` speed along it (m/s), `small` for a column or post. Head-on: a chip, flakes and a dust cloud;
   * glancing: a scrape mark and sparks along the slide.
   */
  wallHit(x: number, z: number, nx: number, nz: number, strength: number, slide: number, small: boolean, vx: number, vz: number) {
    const fx = this.host.fx;
    const now = performance.now();
    const near = Math.hypot(x - this.lastChip.x, z - this.lastChip.z) < 0.5 && now - this.lastChip.t < 350;
    const hard = Math.max(strength, slide * 0.4);
    if (hard < 2.2) return;
    if (!near) {
      this.lastChip.x = x; this.lastChip.z = z; this.lastChip.t = now;
      const size = Math.min(1.1, 0.28 + hard * 0.06) * (small ? 0.8 : 1);
      const glance = slide > strength * 1.6;
      // bumper height, and a second higher one on a hard hit (the bonnet and wing)
      this.chips.put(x, rnd(0.35, 0.6), z, nx, nz, glance ? size * 1.7 : size, glance ? size * 0.55 : size, glance ? rnd(-0.12, 0.12) : rnd(0, Math.PI * 2));
      if (strength > 7) this.chips.put(x + rnd(-0.2, 0.2), rnd(0.75, 1.0), z + rnd(-0.2, 0.2), nx, nz, size * 0.7, size * 0.7, rnd(0, Math.PI * 2));
    }
    const back = Math.min(6, hard * 0.4);
    // plaster flakes and a puff of dust thrown off the wall
    fx.bitsBurst(x + nx * 0.1, 0.55, z + nz * 0.1, nx * back + vx * 0.15, nz * back + vz * 0.15, Math.min(22, 4 + Math.round(hard * 1.4)), small ? 0xcfc5b4 : 0xd9cfbd);
    const puffs = Math.min(6, 1 + Math.round(hard / 4));
    for (let i = 0; i < puffs; i++) fx.smokePuff(x + nx * 0.25, rnd(0.3, 0.9), z + nz * 0.25, nx * 2 + vx * 0.1, nz * 2 + vz * 0.1, 0.78, Math.min(0.6, hard * 0.05));
    if (slide > 3) {
      const sl = Math.hypot(vx - nx * (vx * nx + vz * nz), vz - nz * (vx * nx + vz * nz)) || 1;
      fx.sparkBurst(x, 0.45, z, (vx - nx * (vx * nx + vz * nz)) / sl, (vz - nz * (vx * nx + vz * nz)) / sl, slide, Math.min(16, Math.round(slide * 1.5)));
    }
  }

  /** A shopfront smashed at (x, z), its glass facing (nx, nz), by a car doing `speed` along (vx, vz). */
  shopSmash(x: number, z: number, nx: number, nz: number, speed: number, vx: number, vz: number) {
    const fx = this.host.fx;
    this.panes.put(x, 1.35, z, nx, nz, rnd(2.3, 2.8), rnd(2.1, 2.5), rnd(-0.08, 0.08));
    const n = Math.min(160, 50 + Math.round(speed * 8));
    // most of the glass goes in with the car, a spray comes back out onto the five-foot way
    fx.glassBurst(x - nx * 0.3, 1.1, z - nz * 0.3, vx * 0.8, vz * 0.8, Math.round(n * 0.6), 0xc9d8de, 1.1, 0.03);
    fx.glassBurst(x + nx * 0.2, 1.2, z + nz * 0.2, nx * 4, nz * 4, Math.round(n * 0.4), 0xc9d8de, 1.0, 0.025);
    // big sheets and daggers of plate glass falling out of the frame, not just glitter
    fx.glassBurst(x, 1.6, z, vx * 0.5 + nx * 1.5, vz * 0.5 + nz * 1.5, 22, 0xb8ccd4, 1.2, 0.085);
    fx.glassBurst(x + nx * 0.1, 2.2, z + nz * 0.1, nx * 0.8, nz * 0.8, 10, 0xb8ccd4, 1.3, 0.13);
    fx.bitsBurst(x, 1.8, z, nx * 2, nz * 2, 14, 0x3a3f44); // frame and shutter-box bits
    for (let i = 0; i < 4; i++) fx.smokePuff(x, rnd(0.4, 1.4), z, vx * 0.1, vz * 0.1, 0.8, 0.3);
  }

  clear() {
    this.chips.clear();
    this.panes.clear();
  }
}

// What the player's car leaves on the street's hard surfaces: chips and cracks knocked into plaster walls
// and shophouse columns (with dust and flakes), and smashed shopfront glass (the pane broken out round the
// car, daggers left in the frame, the glass on the floor). Marks are pooled instanced quads (oldest reused), so a long rampage
// costs a fixed few draw calls; the shards, flakes and dust go through the crash particle pools (crashFx.ts).
import * as THREE from 'three';
import type { CrashFx } from './crashFx';
import { smashShopGlass, clearShopGlassSmashes, FACADE_NOW } from '../facadeKit';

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

/** Paint rubbed off onto a wall: long horizontal streaks, thick in the middle, dry-brushed at the ends (white; tinted per mark). */
function scrapeTexture(): THREE.CanvasTexture {
  const W = 512, H = 128;
  const cv = document.createElement('canvas');
  cv.width = W;
  cv.height = H;
  const g = cv.getContext('2d')!;
  g.clearRect(0, 0, W, H);
  for (let k = 0; k < 46; k++) {
    const y = H / 2 + (Math.random() + Math.random() - 1) * H * 0.36;
    const x0 = rnd(0, W * 0.35), x1 = rnd(W * 0.6, W);
    const grad = g.createLinearGradient(x0, 0, x1, 0);
    const a = rnd(0.25, 0.85);
    grad.addColorStop(0, 'rgba(255,255,255,0)');
    grad.addColorStop(rnd(0.12, 0.3), `rgba(255,255,255,${a})`);
    grad.addColorStop(rnd(0.6, 0.85), `rgba(255,255,255,${a * 0.8})`);
    grad.addColorStop(1, 'rgba(255,255,255,0)');
    g.strokeStyle = grad;
    g.lineWidth = rnd(0.8, 5);
    g.beginPath();
    g.moveTo(x0, y);
    g.bezierCurveTo(x0 + (x1 - x0) * 0.3, y + rnd(-3, 3), x0 + (x1 - x0) * 0.7, y + rnd(-3, 3), x1, y + rnd(-4, 4));
    g.stroke();
  }
  // skips where the panel bounced off the wall
  g.globalCompositeOperation = 'destination-out';
  for (let k = 0; k < 30; k++) {
    g.fillStyle = `rgba(0,0,0,${rnd(0.3, 0.9)})`;
    g.fillRect(rnd(0, W), rnd(0, H), rnd(2, 14), rnd(1, 5));
  }
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

/**
 * Toughened glass on the floor: thousands of little dice, thick along the line of the pane and thinning
 * out either side, each with a lit top and a dark side so the heap has grain (seen from above).
 */
function granuleTexture(): THREE.CanvasTexture {
  const W = 1024, H = 512;
  const cv = document.createElement('canvas');
  cv.width = W;
  cv.height = H;
  const g = cv.getContext('2d')!;
  g.clearRect(0, 0, W, H);
  const gauss = () => (Math.random() + Math.random() + Math.random() + Math.random() - 2) / 2;
  for (let k = 0; k < 14000; k++) {
    // most within a hand's width of the pane line, a tail flung out to both sides, fewer toward the ends
    const far = Math.random() < 0.22;
    // (the pane line is the top edge of the picture: the heap is thickest against the sill and thins out into the walkway)
    const y = Math.abs(gauss()) * H * (far ? 0.95 : 0.34) + 2;
    const x = W / 2 + gauss() * W * 0.46;
    const s = rnd(2.2, 4.6) * (Math.random() < 0.07 ? 2.2 : 1);
    const a = Math.random() * Math.PI;
    g.save();
    g.translate(x, y);
    g.rotate(a);
    g.fillStyle = 'rgba(20,34,32,0.55)';
    g.fillRect(-s / 2 + 0.8, -s / 2 + 0.9, s, s);
    const l = 170 + ((Math.random() * 80) | 0);
    g.fillStyle = `rgba(${l - 28},${l},${l - 8},${rnd(0.75, 0.98)})`;
    g.fillRect(-s / 2, -s / 2, s, s);
    if (Math.random() < 0.35) {
      g.fillStyle = 'rgba(255,255,255,0.95)';
      g.fillRect(-s / 2, -s / 2, s * 0.45, s * 0.45);
    }
    g.restore();
  }
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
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
  private _c = new THREE.Color();
  constructor(readonly cap: number, mat: THREE.Material, name: string) {
    this.mesh = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), mat, cap);
    this.mesh.name = name;
    this.mesh.count = 0;
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 2;
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  }
  /** A w x h mark centred at (x, y, z) on a wall whose outward normal is (nx, nz), turned by `roll`. */
  put(x: number, y: number, z: number, nx: number, nz: number, w: number, h: number, roll: number, color?: number) {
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
    if (color !== undefined) {
      this.mesh.setColorAt(i, this._c.set(color));
      if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
    }
  }
  /** A w x d mark lying on the ground at (x, y, z), its width along the direction `yaw`. */
  putFlat(x: number, y: number, z: number, yaw: number, w: number, d: number) {
    const i = this.next;
    this.next = (this.next + 1) % this.cap;
    if (this.mesh.count < this.cap) this.mesh.count++;
    this._e.set(-Math.PI / 2, yaw, 0);
    this._q.setFromEuler(this._e);
    this._p.set(x, y, z);
    this._s.set(w, d, 1);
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
  private scrapes: MarkPool;
  private piles: MarkPool;
  private lastChip = { x: 0, z: 0, t: -1e9 };
  /** Things due a little later, in game time (so slow motion keeps the glass in step with the break). */
  private due: { at: number; fn: () => void }[] = [];
  private later(s: number, fn: () => void) {
    this.due.push({ at: FACADE_NOW.value + s, fn });
  }

  /** Where broken glass lies (for the crunch under tyres and feet). */
  private heaps: { x: number; z: number; r: number }[] = [];
  onGlass(x: number, z: number) {
    for (const h of this.heaps) if ((x - h.x) * (x - h.x) + (z - h.z) * (z - h.z) < h.r * h.r) return true;
    return false;
  }

  /** Once a frame. */
  update() {
    if (!this.due.length) return;
    const now = FACADE_NOW.value;
    for (let i = this.due.length - 1; i >= 0; i--) if (this.due[i].at <= now) this.due.splice(i, 1)[0].fn();
  }

  constructor(scene: THREE.Object3D, private host: StreetDamageHost) {
    const decal = (map: THREE.Texture, rough: number) =>
      new THREE.MeshStandardMaterial({ map, transparent: true, depthWrite: false, roughness: rough, metalness: 0, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 });
    this.chips = new MarkPool(96, decal(chipTexture(), 0.95), 'wallChips');
    this.scrapes = new MarkPool(64, decal(scrapeTexture(), 0.5), 'paintScrapes');
    this.scrapes.mesh.setColorAt(0, new THREE.Color(0xffffff));
    // glass dice glint: smooth, a little mirror-like, lit by the sky
    const pileMat = new THREE.MeshStandardMaterial({ map: granuleTexture(), transparent: true, depthWrite: false, roughness: 0.12, metalness: 0.55, envMapIntensity: 2.4, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 });
    this.piles = new MarkPool(12, pileMat, 'glassPiles');
    scene.add(this.chips.mesh, this.scrapes.mesh, this.piles.mesh);
  }

  /**
   * The car hit a wall or a column at (x, z), the surface facing (nx, nz): `strength` closing speed and
   * `slide` speed along it (m/s), `small` for a column or post. Head-on: a chip, flakes and a dust cloud;
   * glancing: a scrape mark and sparks along the slide.
   */
  wallHit(x: number, z: number, nx: number, nz: number, strength: number, slide: number, small: boolean, vx: number, vz: number, paint = 0xd9d9d6) {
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
      // sliding along it leaves the car's paint on the wall at wing and door height
      if (glance && slide > 4) this.scrapes.put(x, rnd(0.5, 0.8), z, nx, nz, Math.min(2.4, 0.7 + slide * 0.12) * (small ? 0.45 : 1), rnd(0.16, 0.3), rnd(-0.05, 0.05), paint);
      if (strength > 7) this.chips.put(x + rnd(-0.2, 0.2), rnd(0.75, 1.0), z + rnd(-0.2, 0.2), nx, nz, size * 0.7, size * 0.7, rnd(0, Math.PI * 2));
    }
    const back = Math.min(6, hard * 0.4);
    // plaster flakes and a puff of dust thrown off the wall
    fx.bitsBurst(x + nx * 0.1, 0.55, z + nz * 0.1, nx * back + vx * 0.15, nz * back + vz * 0.15, Math.min(22, 4 + Math.round(hard * 1.4)), small ? 0xcfc5b4 : 0xd9cfbd);
    fx.dustCloud(x + nx * 0.25, 0.4, z + nz * 0.25, nx, nz, Math.min(1, hard / 14));
    if (slide > 3) {
      const sl = Math.hypot(vx - nx * (vx * nx + vz * nz), vz - nz * (vx * nx + vz * nz)) || 1;
      fx.sparkBurst(x, 0.45, z, (vx - nx * (vx * nx + vz * nz)) / sl, (vz - nz * (vx * nx + vz * nz)) / sl, slide, Math.min(16, Math.round(slide * 1.5)));
    }
  }

  /**
   * A shopfront smashed at (x, z), its glass facing (nx, nz), by a car doing `speed` along (vx, vz):
   * the pane is broken out `halfW` either side of the car (facadeKit.ts draws the opening, the daggers
   * left standing and the cracks), and the glass that was there falls.
   */
  shopSmash(x: number, z: number, nx: number, nz: number, speed: number, vx: number, vz: number, halfW = 1.3, floorY = 0.12) {
    const fx = this.host.fx;
    smashShopGlass(x, z, halfW);
    const n = Math.min(420, 260 + Math.round(speed * 9));
    // the pane crazes first (a tenth of a second), then pours out of the frame from the impact outward
    this.later(0.11, () => fx.paneBurst(x, z, nx, nz, halfW + 0.3, 2.4, vx, vz, Math.round(n * 0.6)));
    this.later(0.3, () => fx.paneBurst(x, z, nx, nz, halfW + 0.45, 2.5, vx * 0.3, vz * 0.3, Math.round(n * 0.4)));
    // and ends as a heap of dice along the sill, spilling into the shop and out onto the five-foot way
    this.later(0.5, () => { this.heaps.push({ x: x + nx * 0.5, z: z + nz * 0.5, r: halfW + 0.9 }); if (this.heaps.length > 12) this.heaps.shift(); });
    this.later(0.5, () => this.piles.putFlat(x + nx * 0.62, floorY + 0.012, z + nz * 0.62, Math.atan2(nz, -nx) + Math.PI * 1.5, (halfW + 0.5) * 2.4, 1.5));
    // crumbs hanging in the frame let go a moment later, top first
    fx.glassBurst(x + nx * 0.05, 2.3, z + nz * 0.05, nx * 0.6, nz * 0.6, 26, 0xdbe8ee, halfW * 0.8, 0.03);
    fx.bitsBurst(x, 1.8, z, nx * 2, nz * 2, 14, 0x3a3f44); // frame and shutter-box bits
    // glass dust hangs in the opening
    for (let i = 0; i < 6; i++) fx.smokePuff(x + rnd(-halfW, halfW) * nz, rnd(0.4, 1.8), z - rnd(-halfW, halfW) * nx, vx * 0.12, vz * 0.12, 0.92, 0.22);
  }

  clear() {
    clearShopGlassSmashes();
    this.chips.clear();
    this.scrapes.clear();
    this.piles.clear();
    this.heaps.length = 0;
  }
}

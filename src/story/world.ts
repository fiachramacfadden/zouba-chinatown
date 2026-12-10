// The 红乐 storyline's footprint in the 3D world: a handful of props on real streets and the bridge the
// mission scripts use to move people, open the fictional rooms and set off the crate burst.
//   - three satay grills with a 沙爹 board on Boon Tat St;
//   - four red lanterns on posts at the kerbs of Amoy St ("老地方 · 左边第二个");
//   - a generic SWEE TOWER lobby front on Cecil St and an unmarked roller shutter (DC1) on Stanley St;
//   - the 空气炸锅 · THIS SIDE UP stencil on the white van, and its crates (GPUs in air-fryer manuals).
// Everything is generic and fictional: no real company names or logos.
import * as THREE from 'three';
import { localXZToGps } from '../game/chinatownGps';
import { mergeSameMaterial } from '../game/hawker/hallMerge';
import { DC1_FACADE, LANTERNS, SATAY, SATAY_OUT, SWEE_FACADE, type LanternId, type P } from './places';

/** The engine calls the storyline needs (GameEngine story* methods, plus teleport). */
export interface StoryEngine {
  storyScene(): THREE.Scene;
  storyGroundY(x: number, z: number): number;
  storyPlaceNpc(spotId: string, x: number, z: number, yaw?: number): boolean;
  storySpotMesh(id: string): THREE.Object3D | null;
  storyWarpVehicle(x: number, z: number, heading?: number): boolean;
  teleportToGps(lat: number, lng: number, targetYaw?: number): void;
}

const CN = '"PingFang SC","Hiragino Sans GB","Noto Sans CJK SC","Noto Sans SC","Microsoft YaHei",sans-serif';
const EN = '"Helvetica Neue",Helvetica,Arial,sans-serif';

function canvasTex(w: number, h: number, f: (c: CanvasRenderingContext2D) => void) {
  const cv = document.createElement('canvas');
  cv.width = w;
  cv.height = h;
  const c = cv.getContext('2d')!;
  f(c);
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

const mat = (color: string, o: Partial<THREE.MeshStandardMaterialParameters> = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.6, ...o });

class StoryWorld {
  private e: StoryEngine | null = null;
  private root = new THREE.Group();
  private built = false;
  private vanDone = false;
  private crates: { m: THREE.Object3D; v: THREE.Vector3; spin: THREE.Vector3; rest: number }[] = [];
  private raf = 0;

  attach(e: StoryEngine) {
    this.e = e;
    if (this.built) return;
    this.built = true;
    this.root.name = 'story-props';
    e.storyScene().add(this.root);
    this.buildSatay();
    this.buildLanterns();
    this.buildFronts();
    const tryVan = () => {
      if (this.vanDone) return;
      if (!this.decorateVan()) setTimeout(tryVan, 1500);
    };
    tryVan();
  }

  get engine() {
    return this.e;
  }

  private y(x: number, z: number) {
    return this.e ? this.e.storyGroundY(x, z) : 0.15;
  }

  // ---------------------------------------------------------------- satay street
  private buildSatay() {
    const board = canvasTex(256, 128, (c) => {
      c.fillStyle = '#b91c1c';
      c.fillRect(0, 0, 256, 128);
      c.fillStyle = '#fde68a';
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      c.font = `800 64px ${CN}`;
      c.fillText('沙爹', 128, 54);
      c.font = `700 22px ${EN}`;
      c.fillText('SATAY · 10 串 $9', 128, 104);
    });
    const steel = mat('#3a3a3a', { metalness: 0.6, roughness: 0.45 });
    const coals = mat('#ff7a2a', { emissive: '#ff5a10', emissiveIntensity: 1.6 });
    const sticks = mat('#c98b4a', { roughness: 0.8 });
    SATAY.forEach((p) => {
      const g = new THREE.Group();
      const x = p.x + SATAY_OUT.x * 1.1, z = p.z + SATAY_OUT.z * 1.1;
      g.position.set(x, this.y(x, z), z);
      g.rotation.y = Math.atan2(SATAY_OUT.x, SATAY_OUT.z) + Math.PI / 2;
      const body = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.75, 0.5), steel);
      body.position.y = 0.38;
      const top = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.04, 0.4), coals);
      top.position.y = 0.77;
      g.add(body, top);
      for (let k = 0; k < 12; k++) {
        const s = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.015, 0.5), sticks);
        s.position.set(-0.66 + k * 0.12, 0.81, 0);
        g.add(s);
      }
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 2.2, 6), steel);
      pole.position.set(0.85, 1.1, 0);
      const sign = new THREE.Mesh(new THREE.PlaneGeometry(0.9, 0.45), new THREE.MeshStandardMaterial({ map: board, roughness: 0.7, side: THREE.DoubleSide }));
      sign.position.set(0.85, 2.0, 0);
      sign.rotation.y = Math.PI / 2;
      g.add(pole, sign);
      mergeSameMaterial(g); // one draw per material: 16 parts become 4
      this.root.add(g);
    });
  }

  // ---------------------------------------------------------------- Amoy St lanterns
  private buildLanterns() {
    const red = mat('#c81e1e', { emissive: '#ff3b1f', emissiveIntensity: 0.55, roughness: 0.5 });
    const gold = mat('#d4a017', { metalness: 0.6, roughness: 0.35 });
    const pole = mat('#2b2b2b', { metalness: 0.4 });
    (Object.keys(LANTERNS) as LanternId[]).forEach((id) => {
      const p = LANTERNS[id];
      const g = new THREE.Group();
      g.position.set(p.x, this.y(p.x, p.z), p.z);
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.05, 3.2, 8), pole);
      post.position.y = 1.6;
      const arm = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.06, 0.6), pole);
      arm.position.set(0, 3.15, 0.28);
      const l = new THREE.Mesh(new THREE.SphereGeometry(0.28, 18, 12), red);
      l.scale.set(1, 0.85, 1);
      l.position.set(0, 2.62, 0.55);
      const capT = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.06, 12), gold);
      capT.position.set(0, 2.88, 0.55);
      const capB = capT.clone();
      capB.position.y = 2.36;
      const tassel = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.05, 0.3, 6), gold);
      tassel.position.set(0, 2.18, 0.55);
      g.add(post, arm, l, capT, capB, tassel);
      g.rotation.y = Math.random() * Math.PI * 2;
      mergeSameMaterial(g);
      this.root.add(g);
    });
  }

  // ---------------------------------------------------------------- Swee Tower lobby and the DC1 shutter
  private buildFronts() {
    const front = (f: { mid: P; n: P }, w: number, h: number, sign: THREE.Texture, panel: THREE.Material, signW: number, signH: number, signY: number) => {
      const g = new THREE.Group();
      const x = f.mid.x + f.n.x * 0.08, z = f.mid.z + f.n.z * 0.08;
      g.position.set(x, this.y(x + f.n.x, z + f.n.z), z);
      g.rotation.y = Math.atan2(f.n.x, f.n.z);
      const door = new THREE.Mesh(new THREE.PlaneGeometry(w, h), panel);
      door.position.y = h / 2;
      const s = new THREE.Mesh(new THREE.PlaneGeometry(signW, signH), new THREE.MeshStandardMaterial({ map: sign, roughness: 0.5, emissive: '#ffffff', emissiveMap: sign, emissiveIntensity: 0.35 }));
      s.position.set(0, signY, 0.02);
      g.add(door, s);
      this.root.add(g);
    };
    const swee = canvasTex(512, 128, (c) => {
      c.fillStyle = '#1f2328';
      c.fillRect(0, 0, 512, 128);
      c.fillStyle = '#f4f4f1';
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      c.font = `300 60px ${EN}`;
      c.fillText('SWEE TOWER', 256, 56);
      c.font = `500 20px ${EN}`;
      c.fillStyle = '#cf4a26';
      c.fillText('LOBBY · LIFTS 1–8', 256, 104);
    });
    const glass = new THREE.MeshStandardMaterial({ color: '#1a2730', roughness: 0.08, metalness: 0.6, emissive: '#2a3640', emissiveIntensity: 0.4 });
    front(SWEE_FACADE, 2.2, 2.9, swee, glass, 2.4, 0.6, 3.35);
    const dc1 = canvasTex(256, 96, (c) => {
      c.fillStyle = '#e5e7eb';
      c.fillRect(0, 0, 256, 96);
      c.fillStyle = '#374151';
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      c.font = `700 44px ${EN}`;
      c.fillText('DC1', 128, 40);
      c.font = `600 12.5px ${EN}`;
      c.fillText('LOADING BAY · NO PARKING · NO DURIANS', 128, 78);
    });
    const shutter = canvasTex(64, 64, (c) => {
      c.fillStyle = '#9ca3af';
      c.fillRect(0, 0, 64, 64);
      c.fillStyle = 'rgba(0,0,0,0.25)';
      for (let y = 0; y < 64; y += 6) c.fillRect(0, y, 64, 2);
    });
    shutter.wrapS = shutter.wrapT = THREE.RepeatWrapping;
    shutter.repeat.set(4, 5);
    front(DC1_FACADE, 4.2, 3.6, dc1, new THREE.MeshStandardMaterial({ map: shutter, roughness: 0.55, metalness: 0.5 }), 1.4, 0.52, 4.0);
  }

  // ---------------------------------------------------------------- the van
  private decorateVan() {
    const m = this.e?.storySpotMesh('car-swee-van');
    if (!m) return false;
    this.vanDone = true;
    const tex = canvasTex(512, 160, (c) => {
      c.clearRect(0, 0, 512, 160);
      c.fillStyle = '#1b1b1b';
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      c.font = `800 70px ${CN}`;
      c.fillText('空气炸锅', 256, 58);
      c.font = `700 30px ${EN}`;
      c.fillText('NOTHING SUSPICIOUS INSIDE', 256, 126);
    });
    const dm = new THREE.MeshStandardMaterial({ map: tex, transparent: true, roughness: 0.6, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 });
    for (const side of [-1, 1]) {
      const d = new THREE.Mesh(new THREE.PlaneGeometry(2.0, 0.62), dm);
      d.position.set(side * 0.97, 1.25, -0.6);
      d.rotation.y = side * Math.PI / 2;
      m.add(d);
    }
    return true;
  }

  // ---------------------------------------------------------------- crates burst out of the van
  /** The back doors fly open: crates tumble out behind (x, z) heading `yaw`; one splits to show a GPU. */
  burstCrates(x: number, z: number, yaw: number) {
    const ply = mat('#c9a46a', { roughness: 0.85 });
    const label = canvasTex(128, 64, (c) => {
      c.fillStyle = '#c9a46a';
      c.fillRect(0, 0, 128, 64);
      c.fillStyle = '#1b1b1b';
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      c.font = `800 26px ${CN}`;
      c.fillText('空气炸锅', 64, 32);
    });
    const lm = new THREE.MeshStandardMaterial({ map: label, roughness: 0.85 });
    const back = { x: -Math.sin(yaw), z: -Math.cos(yaw) };
    for (let k = 0; k < 6; k++) {
      const geo = new THREE.BoxGeometry(0.6, 0.45, 0.45);
      const m = new THREE.Mesh(geo, [ply, ply, ply, ply, lm, lm]);
      if (k === 2) {
        // split open: a green GPU board wrapped in an air-fryer manual
        const gpu = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.05, 0.25), mat('#14532d', { emissive: '#22c55e', emissiveIntensity: 0.25 }));
        gpu.position.y = 0.26;
        const manual = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.02, 0.22), mat('#f4efe4'));
        manual.position.set(0.05, 0.3, 0.02);
        m.add(gpu, manual);
      }
      const y0 = this.y(x, z);
      m.position.set(x + back.x * 2.4, y0 + 1.1, z + back.z * 2.4);
      const side = (Math.random() - 0.5) * 6;
      const v = new THREE.Vector3(back.x * (3 + Math.random() * 4) + back.z * side, 2.5 + Math.random() * 2.5, back.z * (3 + Math.random() * 4) - back.x * side);
      this.crates.push({ m, v, spin: new THREE.Vector3(Math.random() * 6, Math.random() * 6, Math.random() * 6), rest: y0 + 0.225 });
      this.root.add(m);
    }
    if (!this.raf) {
      let last = performance.now();
      const tick = () => {
        const now = performance.now();
        const dt = Math.min(0.05, (now - last) / 1000);
        last = now;
        let moving = false;
        for (const c of this.crates) {
          if (c.v.lengthSq() < 0.01 && c.m.position.y <= c.rest + 0.001) continue;
          moving = true;
          c.v.y -= 9.8 * dt;
          c.m.position.addScaledVector(c.v, dt);
          c.m.rotation.x += c.spin.x * dt;
          c.m.rotation.z += c.spin.z * dt;
          if (c.m.position.y < c.rest) {
            c.m.position.y = c.rest;
            c.v.y = Math.abs(c.v.y) * 0.35;
            c.v.x *= 0.6;
            c.v.z *= 0.6;
            c.spin.multiplyScalar(0.5);
            if (c.v.y < 0.6) {
              c.v.set(0, 0, 0);
              c.m.rotation.x = Math.round(c.m.rotation.x / (Math.PI / 2)) * (Math.PI / 2);
              c.m.rotation.z = Math.round(c.m.rotation.z / (Math.PI / 2)) * (Math.PI / 2);
            }
          }
        }
        this.raf = moving ? requestAnimationFrame(tick) : 0;
      };
      this.raf = requestAnimationFrame(tick);
    }
    return this.crates.length;
  }

  /** Her 名片, held out to you: 红乐 on the front, "Alice Hong" on the back. flip() turns it over. */
  private card: { g: THREE.Group; raf: number } | null = null;
  showCard(p: { x: number; y: number; z: number } | null, yaw = 0) {
    if (this.card) {
      cancelAnimationFrame(this.card.raf);
      this.root.remove(this.card.g);
    }
    this.card = null;
    if (!p) return;
    const face = (f: (c: CanvasRenderingContext2D) => void) =>
      new THREE.MeshStandardMaterial({ map: canvasTex(540, 300, f), roughness: 0.55, emissive: '#ffffff', emissiveIntensity: 0.25, side: THREE.FrontSide });
    const paper = (c: CanvasRenderingContext2D) => {
      c.fillStyle = '#f7f5f0';
      c.fillRect(0, 0, 540, 300);
      c.fillStyle = '#c8102e';
      c.fillRect(0, 282, 540, 18);
    };
    const front = face((c) => {
      paper(c);
      c.textAlign = 'center';
      c.fillStyle = '#1b1b1b';
      c.font = `600 104px ${CN}`;
      c.fillText('红乐', 270, 140);
      c.fillStyle = '#c8102e';
      c.font = `500 34px ${EN}`;
      c.fillText('hóng lè', 270, 196);
      c.fillStyle = '#555';
      c.font = `500 24px ${EN}`;
      c.fillText('Megaswee Pte Ltd', 270, 250);
    });
    const back = face((c) => {
      paper(c);
      c.textAlign = 'left';
      c.fillStyle = '#1b1b1b';
      c.font = `600 52px ${EN}`;
      c.fillText('Alice Hong', 44, 104);
      c.fillStyle = '#555';
      c.font = `500 26px ${EN}`;
      c.fillText('Founder & CEO', 44, 148);
      c.fillText('Megaswee Pte Ltd', 44, 214);
      c.fillText('#08-08 Swee Tower, Cecil Street', 44, 250);
    });
    const geo = new THREE.PlaneGeometry(0.5, 0.28);
    const g = new THREE.Group();
    const a = new THREE.Mesh(geo, front);
    const b = new THREE.Mesh(geo, back);
    b.rotation.y = Math.PI;
    g.add(a, b);
    g.position.set(p.x, p.y, p.z);
    g.rotation.y = yaw;
    this.root.add(g);
    this.card = { g, raf: 0 };
  }
  /** Turn her card over (front to back) in a short spin. */
  flipCard() {
    const c = this.card;
    if (!c) return;
    const y0 = c.g.rotation.y;
    const t0 = performance.now();
    const step = () => {
      const k = Math.min(1, (performance.now() - t0) / 450);
      c.g.rotation.y = y0 + Math.PI * (1 - Math.pow(1 - k, 3));
      if (k < 1) c.raf = requestAnimationFrame(step);
    };
    c.raf = requestAnimationFrame(step);
  }

  /** A parking space choped Singapore-style: a traffic cone with a tissue packet balanced on top (null removes it). */
  private chope: THREE.Group | null = null;
  placeChope(p: P | null, yaw = 0) {
    if (this.chope) this.root.remove(this.chope);
    this.chope = null;
    if (!p) return;
    const g = new THREE.Group();
    const orange = new THREE.MeshStandardMaterial({ color: '#f97316', roughness: 0.6 });
    const white = new THREE.MeshStandardMaterial({ color: '#f4f4f0', roughness: 0.8 });
    const base = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.04, 0.42), orange);
    base.position.y = 0.02;
    const cone = new THREE.Mesh(new THREE.ConeGeometry(0.17, 0.72, 20), orange);
    cone.position.y = 0.4;
    const band = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.11, 0.1, 20), white);
    band.position.y = 0.48;
    // the packet: white, a blue stripe, balanced on the tip
    const pack = new THREE.Mesh(new THREE.BoxGeometry(0.21, 0.06, 0.11), white);
    pack.position.y = 0.79;
    pack.rotation.z = 0.06;
    const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.212, 0.008, 0.04), new THREE.MeshStandardMaterial({ color: '#2563eb', roughness: 0.6 }));
    stripe.position.y = 0.823;
    stripe.rotation.z = 0.06;
    g.add(base, cone, band, pack, stripe);
    g.position.set(p.x, this.y(p.x, p.z), p.z);
    g.rotation.y = yaw;
    this.root.add(g);
    this.chope = g;
  }

  /** Clear the crates (a replay starts clean). */
  clearCrates() {
    for (const c of this.crates) this.root.remove(c.m);
    this.crates = [];
  }

  // ---------------------------------------------------------------- moving people and the player
  placeNpc(id: string, p: P, yaw?: number) {
    return this.e?.storyPlaceNpc(id, p.x, p.z, yaw) ?? false;
  }

  teleport(p: P, yaw?: number) {
    if (!this.e) return false;
    const g = localXZToGps(p.x, p.z);
    this.e.teleportToGps(g.lat, g.lng, yaw);
    return true;
  }
}

export const storyWorld = new StoryWorld();

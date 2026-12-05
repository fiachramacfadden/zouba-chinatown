import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { MAXWELL_ROT_Y, maxwellLocalToWorldXZ } from './chinatownGps';

// Maxwell Food Centre, modelled on reference photos of the real hall:
// orange-painted steel trusses under silver corrugated zinc with ridge skylights,
// cream cylinder pendant lamps and white ceiling fans, narrow ~2.9 m stalls packed
// side by side with rounded lightbox signboards (or grey roller shutters when closed),
// beige floor tiles with terracotta bands, and two columns of orange tables on black
// pedestals with yellow/blue stools down each aisle.

export interface MaxwellStallConfig {
  side: -1 | 1;
  lz: number;
  unit: string;
  cnTitle: string;
  enTitle: string;
  dishes: string[];
  bgHex: string;
  accentHex: string;
  textHex: string;
  showcaseKind: string;
  femaleCook: boolean;
}

interface Spawn {
  x: number;
  y: number;
  z: number;
  heading: number;
  female: boolean;
  outfit: number;
}

export interface MaxwellHallOutputs {
  ceilingFans: THREE.Object3D[];
  nightLights: THREE.PointLight[];
  steamParticles: { mesh: THREE.Mesh; origin: THREE.Vector3; phase: number; speed: number }[];
  hawkerCooks: Spawn[];
  hawkerDiners: Spawn[];
  hawkerStanding: (Spawn & { talk: boolean })[];
  maxwellTables: { lx: number; lz: number }[];
}

// ---- Layout constants (Maxwell-local metres; +lz = front entrance) ----
export const MX_FLOOR = 0.88;
export const MX_OUTER_FRONT = 11.5; // outer stall rows: |lx| 11.5..14.5, facing the aisle
export const MX_OUTER_BACK = 14.5;
export const MX_INNER_FRONT = 3.5; // central back-to-back block: |lx| < 3.5
export const MX_ROW_START = 1.6; // cross aisle |lz| < 1.6
export const MX_ROW_END = 33.0;
const SLOT_W = 2.9;
const HALL_HALF_LEN = 36.6;
const AISLE_CENTER = 7.5;
const EAVE = 5.3; // truss bottom chord height above floor
const RISE = 2.6;

export function maxwellStallSlotCenters(): number[] {
  const out: number[] = [];
  for (let c = MX_ROW_START + SLOT_W / 2; c + SLOT_W / 2 <= MX_ROW_END + 0.01; c += SLOT_W) out.push(c);
  return out;
}

export function snapMaxwellStallLz(lz: number): number {
  const slots = maxwellStallSlotCenters();
  const sgn = lz < 0 ? -1 : 1;
  let best = slots[0];
  for (const s of slots) if (Math.abs(s - Math.abs(lz)) < Math.abs(best - Math.abs(lz))) best = s;
  return sgn * best;
}

export function isBlockedInMaxwellHall(lx: number, lz: number, pad: number, tables: { lx: number; lz: number }[]): boolean {
  const alz = Math.abs(lz);
  const alx = Math.abs(lx);
  const inRow = alz > MX_ROW_START - pad && alz < MX_ROW_END + pad;
  if (inRow && alx > MX_OUTER_FRONT - pad && alx < MX_OUTER_BACK + pad) return true;
  if (inRow && alx < MX_INNER_FRONT + pad) return true;
  for (const t of tables) {
    const dx = lx - t.lx;
    const dz = lz - t.lz;
    if (dx * dx + dz * dz < (0.75 + pad) * (0.75 + pad)) return true;
  }
  return false;
}

// ------------------------------------------------------------------
// Canvas texture helpers
// ------------------------------------------------------------------
function canvasTex(w: number, h: number, draw: (g: CanvasRenderingContext2D) => void, srgb = true): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const g = c.getContext('2d')!;
  draw(g);
  const t = new THREE.CanvasTexture(c);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = THREE.RepeatWrapping;
  t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 8;
  return t;
}

function rand(seed: number): () => number {
  let s = seed >>> 0 || 1;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

const CN_FONT = '"PingFang SC","Hiragino Sans GB","Noto Sans SC","Microsoft YaHei",sans-serif';

function corrugatedTex(): THREE.CanvasTexture {
  return canvasTex(256, 64, (g) => {
    for (let x = 0; x < 256; x++) {
      const k = 0.5 + 0.5 * Math.sin((x / 256) * Math.PI * 2 * 8);
      const v = Math.round(150 + k * 70);
      g.fillStyle = `rgb(${v},${v + 3},${v + 6})`;
      g.fillRect(x, 0, 1, 64);
    }
    const r = rand(7);
    for (let i = 0; i < 120; i++) {
      g.fillStyle = `rgba(90,70,50,${r() * 0.12})`;
      g.fillRect(r() * 256, r() * 64, 2 + r() * 10, 1 + r() * 3);
    }
  });
}

function floorTileTex(base: [number, number, number], grout: string, seed: number): THREE.CanvasTexture {
  return canvasTex(512, 512, (g) => {
    g.fillStyle = grout;
    g.fillRect(0, 0, 512, 512);
    const r = rand(seed);
    const n = 4;
    const s = 512 / n;
    for (let i = 0; i < n; i++)
      for (let j = 0; j < n; j++) {
        const d = (r() - 0.5) * 18;
        g.fillStyle = `rgb(${base[0] + d},${base[1] + d},${base[2] + d})`;
        g.fillRect(i * s + 3, j * s + 3, s - 6, s - 6);
        g.fillStyle = `rgba(0,0,0,${r() * 0.06})`;
        g.fillRect(i * s + 3 + r() * s * 0.5, j * s + 3 + r() * s * 0.5, s * 0.4, s * 0.3);
      }
  });
}

function whiteTileTex(): THREE.CanvasTexture {
  return canvasTex(256, 256, (g) => {
    g.fillStyle = '#c9cdd1';
    g.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 8; i++)
      for (let j = 0; j < 8; j++) {
        g.fillStyle = (i + j) % 5 === 0 ? '#eef1f3' : '#f6f7f8';
        g.fillRect(i * 32 + 1, j * 32 + 1, 30, 30);
      }
    g.fillStyle = 'rgba(120,100,70,0.18)';
    g.fillRect(0, 200, 256, 56);
  });
}

function shutterTex(): THREE.CanvasTexture {
  return canvasTex(128, 256, (g) => {
    for (let y = 0; y < 256; y += 8) {
      const grd = g.createLinearGradient(0, y, 0, y + 8);
      grd.addColorStop(0, '#b9bec4');
      grd.addColorStop(0.5, '#9aa0a7');
      grd.addColorStop(1, '#7c838b');
      g.fillStyle = grd;
      g.fillRect(0, y, 128, 8);
    }
    g.fillStyle = '#5b6168';
    g.fillRect(0, 244, 128, 12);
    g.fillStyle = 'rgba(60,50,40,0.15)';
    g.fillRect(0, 200, 128, 44);
  });
}

const FOOD_COLS = ['#e8b04a', '#c1440e', '#f3d27a', '#8c3b1c', '#e9e2c8', '#4f7a2a', '#d65f2b', '#f0c419', '#7a2e12', '#ffe8a3'];

function menuTex(seed: number, bg: string, prices: string[]): THREE.CanvasTexture {
  return canvasTex(512, 160, (g) => {
    const r = rand(seed);
    g.fillStyle = bg;
    g.fillRect(0, 0, 512, 160);
    const n = 5;
    const w = 512 / n;
    for (let i = 0; i < n; i++) {
      const x = i * w + 6;
      g.fillStyle = '#1b1b1b';
      g.fillRect(x, 8, w - 12, 112);
      // "photo" of a dish
      const pg = g.createRadialGradient(x + w / 2 - 6, 64, 6, x + w / 2 - 6, 64, 50);
      pg.addColorStop(0, FOOD_COLS[Math.floor(r() * FOOD_COLS.length)]);
      pg.addColorStop(0.6, FOOD_COLS[Math.floor(r() * FOOD_COLS.length)]);
      pg.addColorStop(1, '#f4f1ea');
      g.fillStyle = pg;
      g.fillRect(x + 3, 11, w - 18, 106);
      g.fillStyle = '#ffffff';
      g.beginPath();
      g.ellipse(x + w / 2 - 6, 70, 34, 20, 0, 0, Math.PI * 2);
      g.globalAlpha = 0.35;
      g.fill();
      g.globalAlpha = 1;
      g.fillStyle = '#fff';
      g.font = `bold 20px ${CN_FONT}`;
      g.textAlign = 'center';
      g.fillText(prices[i % prices.length], x + w / 2 - 6, 146);
    }
  });
}

function signTex(cn: string, en: string, unit: string, bg: string, fg: string): THREE.CanvasTexture {
  return canvasTex(512, 168, (g) => {
    const grd = g.createLinearGradient(0, 0, 0, 168);
    grd.addColorStop(0, shade(bg, 30));
    grd.addColorStop(0.55, bg);
    grd.addColorStop(1, shade(bg, -25));
    g.fillStyle = grd;
    g.fillRect(0, 0, 512, 168);
    g.fillStyle = 'rgba(255,255,255,0.18)';
    g.fillRect(0, 0, 512, 24);
    g.textAlign = 'center';
    g.fillStyle = fg;
    let size = 70;
    g.font = `900 ${size}px ${CN_FONT}`;
    while (g.measureText(cn).width > 470 && size > 30) {
      size -= 4;
      g.font = `900 ${size}px ${CN_FONT}`;
    }
    g.lineWidth = 5;
    g.strokeStyle = 'rgba(0,0,0,0.35)';
    g.strokeText(cn, 256, 92);
    g.fillText(cn, 256, 92);
    g.font = `bold 24px Arial, sans-serif`;
    g.fillText(en.toUpperCase().slice(0, 34), 256, 130);
    g.font = `bold 18px Arial, sans-serif`;
    g.textAlign = 'left';
    g.fillStyle = 'rgba(255,255,255,0.85)';
    g.fillText(unit, 14, 158);
  });
}

function shade(hex: string, amt: number): string {
  const c = new THREE.Color(hex);
  const f = (v: number) => Math.max(0, Math.min(255, Math.round(v * 255 + amt)));
  return `rgb(${f(c.r)},${f(c.g)},${f(c.b)})`;
}

const GENERIC_STALLS: [string, string, string][] = [
  ['炒粿条', 'Fried Kway Teow', '#c0392b'],
  ['叻沙', 'Laksa', '#e67e22'],
  ['鱼片米粉', 'Fish Soup', '#2471a3'],
  ['沙爹', 'Satay', '#7d3c98'],
  ['卤肉饭', 'Braised Pork Rice', '#1c1c1c'],
  ['煎蕊', 'Nyonya Chendol', '#1e8449'],
  ['印度煎饼', 'Roti Prata', '#d4ac0d'],
  ['椰浆饭', 'Nasi Lemak', '#117864'],
  ['云吞面', 'Wanton Mee', '#b03a2e'],
  ['肉脞面', 'Bak Chor Mee', '#a04000'],
  ['水粿', 'Chwee Kueh', '#f4d03f'],
  ['薄饼', 'Popiah', '#28b463'],
  ['饮料', 'Drinks Stall', '#2e86c1'],
  ['甘蔗水', 'Sugarcane Juice', '#58d68d'],
  ['印度回教餐', 'Indian Muslim Food', '#d35400'],
  ['越南法包', 'Vietnamese Baguette', '#212f3d'],
  ['咖喱鸡饭', 'Curry Chicken Rice', '#f39c12'],
  ['猪肠粉', 'Chee Cheong Fun', '#e74c3c'],
  ['鸭饭', 'Braised Duck Rice', '#6e2c00'],
  ['蚝煎', 'Oyster Omelette', '#ca6f1e'],
  ['杂菜饭', 'Economic Rice', '#239b56'],
  ['小林茶室', 'Xiao Lin Cafe', '#f8c471'],
  ['豆花', 'Beancurd', '#fdfefe'],
  ['红烧鱼头米粉', 'Fish Head Bee Hoon', '#922b21'],
  ['福建面', 'Hokkien Mee', '#d68910'],
  ['烧腊饭', 'Roast Meat Rice', '#78281f'],
  ['马来餐', 'Malay Food', '#196f3d'],
  ['煎包', 'Pan-fried Buns', '#e59866'],
];

// ------------------------------------------------------------------
// Geometry batching
// ------------------------------------------------------------------
class Batch {
  private parts = new Map<THREE.Material, THREE.BufferGeometry[]>();
  add(mat: THREE.Material, geo: THREE.BufferGeometry, m: THREE.Matrix4) {
    const g = geo.index ? geo : geo;
    g.applyMatrix4(m);
    if (!this.parts.has(mat)) this.parts.set(mat, []);
    this.parts.get(mat)!.push(g);
  }
  flush(parent: THREE.Object3D, shadows = true) {
    for (const [mat, geos] of this.parts) {
      const merged = mergeGeometries(geos.map((g) => (g.index ? g.toNonIndexed() : g)), false);
      if (!merged) continue;
      const mesh = new THREE.Mesh(merged, mat);
      mesh.castShadow = shadows;
      mesh.receiveShadow = true;
      parent.add(mesh);
    }
    this.parts.clear();
  }
}

const _m = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _e = new THREE.Euler();
const _p = new THREE.Vector3();
const _s = new THREE.Vector3(1, 1, 1);
function mat4(x: number, y: number, z: number, rx = 0, ry = 0, rz = 0): THREE.Matrix4 {
  _e.set(rx, ry, rz);
  _q.setFromEuler(_e);
  _p.set(x, y, z);
  return new THREE.Matrix4().compose(_p, _q, _s);
}

export function buildMaxwellHall(mg: THREE.Group, stallConfigs: MaxwellStallConfig[], out: MaxwellHallOutputs) {
  const B = new Batch();
  const F = MX_FLOOR;

  // ---------------- Materials ----------------
  const orangeSteel = new THREE.MeshStandardMaterial({ color: '#c4581f', roughness: 0.62, metalness: 0.25 });
  const corrTex = corrugatedTex();
  corrTex.repeat.set(10, 1);
  const zincMat = new THREE.MeshStandardMaterial({ map: corrTex, color: '#c9c6bf', roughness: 0.7, metalness: 0.12, side: THREE.DoubleSide });
  const skylightMat = new THREE.MeshStandardMaterial({ color: '#f4fbff', emissive: '#dff1ff', emissiveIntensity: 0.9, transparent: true, opacity: 0.85, side: THREE.DoubleSide });
  const lampBodyMat = new THREE.MeshStandardMaterial({ color: '#ece4cf', roughness: 0.5 });
  const lampGlowMat = new THREE.MeshBasicMaterial({ color: '#fff6dc' });
  const fanWhite = new THREE.MeshStandardMaterial({ color: '#f2f2f0', roughness: 0.45 });
  const blackIron = new THREE.MeshStandardMaterial({ color: '#1c1c1e', roughness: 0.5, metalness: 0.5 });
  const pilasterMat = new THREE.MeshStandardMaterial({ color: '#9a6a43', roughness: 0.7 });
  const stallCeilMat = new THREE.MeshStandardMaterial({ color: '#d8d6d0', roughness: 0.8 });
  const wTile = whiteTileTex();
  const stallWallMat = new THREE.MeshStandardMaterial({ map: wTile, roughness: 0.4 });
  const stainless = new THREE.MeshStandardMaterial({ color: '#cfd5db', metalness: 0.8, roughness: 0.28 });
  const glassMat = new THREE.MeshPhysicalMaterial({ color: '#dff3ff', transparent: true, opacity: 0.28, roughness: 0.05, metalness: 0, transmission: 0 });
  const fridgeMat = new THREE.MeshStandardMaterial({ color: '#f5f5f5', roughness: 0.35 });
  const fridgeGlass = new THREE.MeshStandardMaterial({ color: '#9fd8ff', emissive: '#bfe7ff', emissiveIntensity: 0.35, roughness: 0.1 });
  const crateCols = ['#d63031', '#0984e3', '#fdcb6e', '#00b894'].map((c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.7 }));
  const signFrameMat = new THREE.MeshStandardMaterial({ color: '#2b2b2e', roughness: 0.4, metalness: 0.4 });
  const shTex = shutterTex();
  const shutterMat = new THREE.MeshStandardMaterial({ map: shTex, roughness: 0.55, metalness: 0.45 });
  const tableMat = new THREE.MeshStandardMaterial({ color: '#e07a2c', roughness: 0.38 });
  const stoolYellow = new THREE.MeshStandardMaterial({ color: '#f2c12e', roughness: 0.42 });
  const stoolBlue = new THREE.MeshStandardMaterial({ color: '#1f73b7', roughness: 0.42 });
  const stoolRed = new THREE.MeshStandardMaterial({ color: '#c0392b', roughness: 0.42 });
  const plateMat = new THREE.MeshStandardMaterial({ color: '#fbfbfb', roughness: 0.25 });
  const trayMat = new THREE.MeshStandardMaterial({ color: '#1f5fa8', roughness: 0.5 });
  const riceMat = new THREE.MeshStandardMaterial({ color: '#f6f0dc', roughness: 0.8 });
  const chickenMat = new THREE.MeshStandardMaterial({ color: '#f1d08a', roughness: 0.5 });
  const duckMat = new THREE.MeshStandardMaterial({ color: '#7e2a12', roughness: 0.35 });
  const wokMat = new THREE.MeshStandardMaterial({ color: '#1a1714', metalness: 0.7, roughness: 0.4 });

  const beige = floorTileTex([222, 205, 172], '#b9a98c', 3);
  beige.repeat.set(39.2 / 1.2, (HALL_HALF_LEN * 2) / 1.2);
  const terra = floorTileTex([168, 74, 52], '#7e3a28', 5);
  terra.repeat.set(5.0 / 1.2, 64 / 1.2);

  // ---------------- Floors ----------------
  {
    const fm = new THREE.MeshStandardMaterial({ map: beige, roughness: 0.45, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
    const f = new THREE.Mesh(new THREE.PlaneGeometry(39.2, HALL_HALF_LEN * 2), fm);
    f.rotation.x = -Math.PI / 2;
    f.position.set(0, F + 0.006, 0);
    f.receiveShadow = true;
    mg.add(f);
    const tm = new THREE.MeshStandardMaterial({ map: terra, roughness: 0.5, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 });
    for (const ac of [-AISLE_CENTER, AISLE_CENTER]) {
      for (const half of [-1, 1]) {
        const t = new THREE.Mesh(new THREE.PlaneGeometry(5.0, 31.0), tm);
        t.rotation.x = -Math.PI / 2;
        t.position.set(ac, F + 0.01, half * (MX_ROW_START + 15.7));
        t.receiveShadow = true;
        mg.add(t);
      }
    }
  }

  // ---------------- Roof structure ----------------
  const seg = (mat: THREE.Material, x1: number, y1: number, x2: number, y2: number, z: number, t = 0.16) => {
    const L = Math.hypot(x2 - x1, y2 - y1);
    const a = Math.atan2(y2 - y1, x2 - x1);
    B.add(mat, new THREE.BoxGeometry(L + t * 0.5, t, t), mat4((x1 + x2) / 2, (y1 + y2) / 2, z, 0, 0, a));
  };
  const bays = [-7.75, 7.75];
  const halfSpan = 7.95;
  const yb = F + EAVE;
  const yr = yb + RISE;
  const rafterY = (dx: number) => yb + RISE * (1 - Math.abs(dx) / halfSpan);
  for (const bx of bays) {
    for (let tz = -HALL_HALF_LEN; tz <= HALL_HALF_LEN + 0.01; tz += 3.05) {
      // bottom chord + rafters
      seg(orangeSteel, bx - halfSpan, yb, bx + halfSpan, yb, tz, 0.2);
      seg(orangeSteel, bx - halfSpan, yb, bx, yr, tz, 0.2);
      seg(orangeSteel, bx, yr, bx + halfSpan, yb, tz, 0.2);
      // king post, verticals, diagonals (Howe pattern) + gusset plates
      seg(orangeSteel, bx, yb, bx, yr, tz, 0.13);
      for (const s of [-1, 1]) {
        for (const d of [2.65, 5.3]) seg(orangeSteel, bx + s * d, yb, bx + s * d, rafterY(d), tz, 0.11);
        seg(orangeSteel, bx + s * 5.3, yb, bx + s * 2.65, rafterY(2.65), tz, 0.1);
        seg(orangeSteel, bx + s * 2.65, yb, bx, yr, tz, 0.1);
        seg(orangeSteel, bx + s * 7.6, yb, bx + s * 5.3, rafterY(5.3), tz, 0.1);
        for (const d of [0, 2.65, 5.3]) B.add(orangeSteel, new THREE.BoxGeometry(0.42, 0.42, 0.03), mat4(bx + s * d, yb, tz + 0.1));
      }
      // columns under each truss end
      if (Math.abs(tz) < HALL_HALF_LEN - 0.5 || true) {
        for (const cx of [bx - halfSpan + 0.1, bx + halfSpan - 0.1]) {
          B.add(orangeSteel, new THREE.BoxGeometry(0.3, EAVE, 0.3), mat4(cx, F + EAVE / 2, tz));
        }
      }
    }
    // purlins + roof sheets + ridge skylight
    for (const s of [-1, 1]) {
      for (const d of [0.9, 2.0, 3.3, 4.6, 5.9, 7.2]) {
        B.add(orangeSteel, new THREE.BoxGeometry(0.1, 0.14, HALL_HALF_LEN * 2), mat4(bx + s * d, rafterY(d) + 0.17, 0));
      }
      const slope = Math.atan2(RISE, halfSpan);
      const len = Math.hypot(halfSpan + 0.6, RISE);
      const sheet = new THREE.Mesh(new THREE.BoxGeometry(len, 0.04, HALL_HALF_LEN * 2 + 1.2), zincMat);
      sheet.position.set(bx + s * (halfSpan + 0.6) * 0.5, yb + RISE * 0.5 + 0.27, 0);
      sheet.rotation.z = -s * slope;
      sheet.castShadow = true;
      sheet.receiveShadow = true;
      mg.add(sheet);
      // skylight strip just below the ridge
      const sky = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.05, HALL_HALF_LEN * 2 - 2), skylightMat);
      sky.position.set(bx + s * 0.8, rafterY(0.8) + 0.3, 0);
      sky.rotation.z = -s * slope;
      mg.add(sky);
    }
    // ridge cap
    B.add(zincMat, new THREE.BoxGeometry(0.5, 0.12, HALL_HALF_LEN * 2 + 1.2), mat4(bx, yr + 0.34, 0));
    // gable-end cladding above the bottom chord
    for (const ez of [-HALL_HALF_LEN - 0.3, HALL_HALF_LEN + 0.3]) {
      const sh = new THREE.Shape();
      sh.moveTo(-halfSpan, 0);
      sh.lineTo(halfSpan, 0);
      sh.lineTo(0, RISE + 0.25);
      sh.closePath();
      const gm = new THREE.Mesh(new THREE.ShapeGeometry(sh), zincMat);
      gm.position.set(bx, yb + 0.1, ez);
      mg.add(gm);
      // fascia board
      B.add(orangeSteel, new THREE.BoxGeometry(halfSpan * 2 + 0.6, 0.4, 0.12), mat4(bx, yb - 0.05, ez + Math.sign(ez) * 0.05));
    }
  }
  // lean-to perimeter walkway roofs
  for (const s of [-1, 1]) {
    const x0 = s * 15.7;
    const x1 = s * 20.4;
    for (let tz = -HALL_HALF_LEN; tz <= HALL_HALF_LEN + 0.01; tz += 6.1) {
      seg(orangeSteel, x0, yb, x1, yb - 0.7, tz, 0.16);
      B.add(orangeSteel, new THREE.BoxGeometry(0.26, EAVE - 0.7, 0.26), mat4(s * 20.1, F + (EAVE - 0.7) / 2, tz));
    }
    const len = Math.hypot(x1 - x0, 0.7) + 0.4;
    const sheet = new THREE.Mesh(new THREE.BoxGeometry(len, 0.04, HALL_HALF_LEN * 2 + 1.2), zincMat);
    sheet.position.set((x0 + x1) / 2, yb - 0.35 + 0.15, 0);
    sheet.rotation.z = s * Math.atan2(0.7, Math.abs(x1 - x0)) * -1 * -1;
    sheet.rotation.z = -s * -Math.atan2(0.7, 4.7);
    sheet.castShadow = true;
    mg.add(sheet);
    B.add(orangeSteel, new THREE.BoxGeometry(0.14, 0.35, HALL_HALF_LEN * 2 + 1.2), mat4(s * 20.5, yb - 0.85, 0));
  }

  // pendant lamps + fans
  for (const bx of bays) {
    for (let lz = -HALL_HALF_LEN + 1.5; lz < HALL_HALF_LEN - 1; lz += 3.05) {
      for (const dx of [-2.0, 2.0]) {
        const y = yb - 0.5;
        B.add(blackIron, new THREE.CylinderGeometry(0.012, 0.012, 0.6, 4), mat4(bx + dx, yb - 0.2, lz));
        B.add(lampBodyMat, new THREE.CylinderGeometry(0.17, 0.19, 0.34, 14, 1, true), mat4(bx + dx, y, lz));
        B.add(lampBodyMat, new THREE.CylinderGeometry(0.05, 0.17, 0.08, 14), mat4(bx + dx, y + 0.21, lz));
        B.add(lampGlowMat, new THREE.CircleGeometry(0.17, 14), mat4(bx + dx, y - 0.16, lz, Math.PI / 2));
      }
    }
    for (let fz = -HALL_HALF_LEN + 3; fz < HALL_HALF_LEN - 2; fz += 6.1) {
      for (const dx of [-4.6, 4.6]) {
        B.add(fanWhite, new THREE.CylinderGeometry(0.025, 0.025, 0.7, 6), mat4(bx + dx, yb - 0.35, fz));
        const hub = new THREE.Group();
        hub.position.set(bx + dx, yb - 0.72, fz);
        hub.add(new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.13, 0.12, 12), fanWhite));
        for (let b = 0; b < 3; b++) {
          const blade = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.015, 0.13), fanWhite);
          const a = (b * Math.PI * 2) / 3;
          blade.position.set(Math.cos(a) * 0.42, 0, -Math.sin(a) * 0.42);
          blade.rotation.y = a;
          blade.rotation.x = 0.12;
          hub.add(blade);
        }
        mg.add(hub);
        out.ceilingFans.push(hub);
      }
    }
    for (const lz of [-24, -8, 8, 24]) {
      const pl = new THREE.PointLight('#fff1d6', 16, 22, 1.5);
      pl.position.set(bx, yb - 0.8, lz);
      mg.add(pl);
      out.nightLights.push(pl);
    }
  }

  // ---------------- Stalls ----------------
  const menuVariants = [
    menuTex(11, '#7b241c', ['$4.50', '$5.00', '$6.00', '$3.50']),
    menuTex(12, '#1b4f72', ['$5.00', '$4.00', '$6.50', '$3.00']),
    menuTex(13, '#145a32', ['$3.50', '$4.50', '$5.50', '$2.50']),
    menuTex(14, '#212121', ['$6.50', '$5.50', '$7.00', '$4.50']),
    menuTex(15, '#b9770e', ['$4.00', '$5.00', '$3.00', '$6.00']),
    menuTex(16, '#4a235a', ['$5.50', '$4.50', '$6.00', '$3.50']),
  ].map((t) => new THREE.MeshBasicMaterial({ map: t }));

  const signShape = (w: number, h: number) => {
    const s = new THREE.Shape();
    s.moveTo(-w / 2, 0);
    s.lineTo(w / 2, 0);
    s.lineTo(w / 2, h * 0.5);
    s.quadraticCurveTo(w / 2, h, 0, h);
    s.quadraticCurveTo(-w / 2, h, -w / 2, h * 0.5);
    s.closePath();
    return s;
  };
  const signFaceGeo = (() => {
    const w = 2.45;
    const h = 0.82;
    const g = new THREE.ShapeGeometry(signShape(w, h), 16);
    const pos = g.attributes.position;
    const uv = g.attributes.uv;
    for (let i = 0; i < pos.count; i++) uv.setXY(i, (pos.getX(i) + w / 2) / w, pos.getY(i) / h);
    return g;
  })();
  const signBodyGeo = (() => {
    const g = new THREE.ExtrudeGeometry(signShape(2.58, 0.92), { depth: 0.26, bevelEnabled: false, curveSegments: 16 });
    g.translate(0, -0.05, -0.27);
    return g;
  })();

  const rnd = rand(2024);
  const slots = maxwellStallSlotCenters();
  const heroAt = new Map<string, MaxwellStallConfig>();
  for (const sc of stallConfigs) heroAt.set(`${sc.side}:${snapMaxwellStallLz(sc.lz).toFixed(2)}`, sc);
  let genericIdx = 0;
  let workerCount = 0;
  let unitNo = 1;

  interface Row {
    frontX: number;
    facing: 1 | -1; // +1 = front faces +lx
    heroSide?: -1 | 1;
  }
  const rows: Row[] = [
    { frontX: -MX_OUTER_FRONT, facing: 1, heroSide: -1 },
    { frontX: MX_OUTER_FRONT, facing: -1, heroSide: 1 },
    { frontX: -MX_INNER_FRONT, facing: -1 },
    { frontX: MX_INNER_FRONT, facing: 1 },
  ];

  for (const row of rows) {
    const theta = row.facing > 0 ? Math.PI / 2 : -Math.PI / 2;
    for (const half of [-1, 1]) {
      for (const c of slots) {
        const lz = half * c;
        const hero = row.heroSide !== undefined ? heroAt.get(`${row.heroSide}:${lz.toFixed(2)}`) : undefined;
        const base = mat4(row.frontX, F, lz, 0, theta, 0);
        const P = (geo: THREE.BufferGeometry, mat: THREE.Material, x: number, y: number, z: number, rx = 0, ry = 0, rz = 0) =>
          B.add(mat, geo, base.clone().multiply(mat4(x, y, z, rx, ry, rz)));
        const local = (x: number, z: number) => {
          // stall-local (x along width, z toward aisle) -> Maxwell-local
          const lx2 = row.frontX + Math.sin(theta) * z + Math.cos(theta) * x;
          const lz2 = lz + Math.cos(theta) * z - Math.sin(theta) * x;
          return { lx: lx2, lz: lz2 };
        };
        const unit = `#01-${String(unitNo++).padStart(2, '0')}`;
        const closed = !hero && rnd() < 0.3;

        // shell: pilasters, side + back walls, ceiling
        P(new THREE.BoxGeometry(0.32, 3.4, 0.36), pilasterMat, -SLOT_W / 2, 1.7, -0.1);
        P(new THREE.BoxGeometry(0.32, 3.4, 0.36), pilasterMat, SLOT_W / 2, 1.7, -0.1);
        P(new THREE.BoxGeometry(0.08, 3.0, 3.0), stallWallMat, -SLOT_W / 2 + 0.05, 1.5, -1.5);
        P(new THREE.BoxGeometry(0.08, 3.0, 3.0), stallWallMat, SLOT_W / 2 - 0.05, 1.5, -1.5);
        P(new THREE.BoxGeometry(SLOT_W, 3.0, 0.08), stallWallMat, 0, 1.5, -2.95);
        P(new THREE.BoxGeometry(SLOT_W, 0.12, 3.0), stallCeilMat, 0, 3.0, -1.5);
        P(new THREE.BoxGeometry(SLOT_W + 0.3, 0.5, 0.2), pilasterMat, 0, 3.25, -0.05);

        // lightbox signboard (rounded top), tilted slightly toward the aisle
        const g = hero ? null : GENERIC_STALLS[genericIdx++ % GENERIC_STALLS.length];
        const tex = hero
          ? signTex(hero.cnTitle, hero.enTitle, hero.unit, hero.bgHex, hero.textHex)
          : signTex(g![0], g![1], unit, g![2], g![2] === '#fdfefe' || g![2] === '#f8c471' || g![2] === '#f4d03f' ? '#7b241c' : '#ffffff');
        const signM = base.clone().multiply(mat4(0, 3.5, 0.28, -0.1, 0, 0));
        const body = new THREE.Mesh(signBodyGeo, signFrameMat);
        body.applyMatrix4(signM);
        mg.add(body);
        const face = new THREE.Mesh(signFaceGeo, new THREE.MeshBasicMaterial({ map: tex }));
        face.applyMatrix4(signM.clone().multiply(mat4(0, 0, 0.005)));
        mg.add(face);

        if (closed) {
          const sh = new THREE.Mesh(new THREE.PlaneGeometry(SLOT_W - 0.3, 3.0), shutterMat);
          sh.applyMatrix4(base.clone().multiply(mat4(0, 1.5, -0.12)));
          sh.receiveShadow = true;
          mg.add(sh);
          continue;
        }

        // counter, glass display, menu board, kitchen
        P(new THREE.BoxGeometry(SLOT_W - 0.4, 0.95, 0.6), stainless, 0, 0.475, -0.45);
        P(new THREE.BoxGeometry(SLOT_W - 0.3, 0.04, 0.7), stainless, 0, 0.97, -0.42);
        P(new THREE.BoxGeometry(1.2, 0.45, 0.45), glassMat, -0.55, 1.21, -0.45);
        const menu = new THREE.Mesh(new THREE.PlaneGeometry(SLOT_W - 0.45, 0.62), menuVariants[Math.floor(rnd() * menuVariants.length)]);
        menu.applyMatrix4(base.clone().multiply(mat4(0, 2.55, -0.25)));
        mg.add(menu);
        P(new THREE.BoxGeometry(2.0, 0.9, 0.7), stainless, 0.2, 0.45, -2.5);
        P(new THREE.CylinderGeometry(0.32, 0.2, 0.18, 14), wokMat, 0.5, 1.0, -2.45);
        P(new THREE.CylinderGeometry(0.22, 0.22, 0.4, 14), stainless, -0.4, 1.1, -2.45);
        if (rnd() < 0.6) {
          P(new THREE.BoxGeometry(0.62, 1.85, 0.6), fridgeMat, SLOT_W / 2 - 0.45, 0.925, -1.4);
          P(new THREE.BoxGeometry(0.5, 1.4, 0.02), fridgeGlass, SLOT_W / 2 - 0.45, 1.05, -1.09);
        }
        for (let k = 0; k < 3; k++) {
          P(new THREE.BoxGeometry(0.4, 0.28, 0.3), crateCols[Math.floor(rnd() * crateCols.length)], -SLOT_W / 2 + 0.4, 0.14 + k * 0.29, -1.9);
        }

        // hero stall showcase: hanging chickens / ducks in the glass case
        if (hero) {
          if (hero.showcaseKind === 'poached_chicken' || hero.showcaseKind === 'roast_duck') {
            const m = hero.showcaseKind === 'roast_duck' ? duckMat : chickenMat;
            for (let k = 0; k < 4; k++) {
              P(new THREE.SphereGeometry(0.11, 10, 8), m, -0.95 + k * 0.27, 1.62, -0.45, 0, 0, 0.2);
              P(new THREE.CylinderGeometry(0.004, 0.004, 0.3, 4), blackIron, -0.95 + k * 0.27, 1.85, -0.45);
            }
            P(new THREE.BoxGeometry(1.25, 0.04, 0.04), stainless, -0.55, 2.0, -0.45);
          }
          // cook behind the counter
          const ck = local(0.1, -1.25);
          const w = maxwellLocalToWorldXZ(ck.lx, ck.lz);
          out.hawkerCooks.push({ x: w.x, y: F, z: w.z, heading: MAXWELL_ROT_Y + theta, female: hero.femaleCook, outfit: out.hawkerCooks.length });
          const as = local(-0.85, -1.4);
          const aw = maxwellLocalToWorldXZ(as.lx, as.lz);
          out.hawkerStanding.push({ x: aw.x, y: F, z: aw.z, heading: MAXWELL_ROT_Y + theta, female: !hero.femaleCook, outfit: 40 + out.hawkerStanding.length, talk: true });
          // steam from the wok/stockpot
          for (let k = 0; k < 3; k++) {
            const sp = local(0.4 - k * 0.3, -2.4);
            const wp = maxwellLocalToWorldXZ(sp.lx, sp.lz);
            const puff = new THREE.Mesh(
              new THREE.SphereGeometry(0.22, 10, 8),
              new THREE.MeshBasicMaterial({ color: '#f5f7fa', transparent: true, opacity: 0.25, depthWrite: false })
            );
            const origin = new THREE.Vector3(wp.x, F + 1.2, wp.z);
            puff.position.copy(origin);
            mg.parent?.add(puff);
            out.steamParticles.push({ mesh: puff, origin, phase: k * 0.33 + rnd(), speed: 0.8 + rnd() * 0.5 });
          }
          // the queue (Tian Tian's is famously long)
          const isTianTian = hero.cnTitle.includes('天天');
          const qLen = isTianTian ? 8 : 2 + Math.floor(rnd() * 2);
          const qDir = lz >= 0 ? 1 : -1;
          for (let q = 0; q < qLen; q++) {
            const qx = row.frontX + row.facing * 0.85;
            const qz = lz + qDir * q * 0.72;
            const qw = maxwellLocalToWorldXZ(qx, qz);
            out.hawkerStanding.push({
              x: qw.x,
              y: F,
              z: qw.z,
              heading: MAXWELL_ROT_Y + theta + Math.PI + (q === 0 ? 0 : (rnd() - 0.5) * 0.6),
              female: rnd() < 0.5,
              outfit: 60 + out.hawkerStanding.length,
              talk: false,
            });
          }
        } else if (workerCount < 26 && rnd() < 0.7) {
          workerCount++;
          const wk = local((rnd() - 0.5) * 1.2, -1.3);
          const ww = maxwellLocalToWorldXZ(wk.lx, wk.lz);
          out.hawkerStanding.push({ x: ww.x, y: F, z: ww.z, heading: MAXWELL_ROT_Y + theta + (rnd() - 0.5) * 0.8, female: rnd() < 0.5, outfit: 100 + workerCount, talk: rnd() < 0.5 });
          if (rnd() < 0.35) {
            const cu = local((rnd() - 0.5) * 1.4, 0.75);
            const cw = maxwellLocalToWorldXZ(cu.lx, cu.lz);
            out.hawkerStanding.push({ x: cw.x, y: F, z: cw.z, heading: MAXWELL_ROT_Y + theta + Math.PI, female: rnd() < 0.5, outfit: 140 + workerCount, talk: false });
          }
        }
      }
    }
  }
  // row-end cladding with framed food posters (faces the cross aisles and entrances)
  {
    const endZ = MX_ROW_START + slots.length * SLOT_W + 0.05;
    const ends: [number, number][] = [
      [-(MX_OUTER_FRONT + MX_OUTER_BACK) / 2, MX_OUTER_BACK - MX_OUTER_FRONT],
      [(MX_OUTER_FRONT + MX_OUTER_BACK) / 2, MX_OUTER_BACK - MX_OUTER_FRONT],
      [0, MX_INNER_FRONT * 2],
    ];
    let pi = 0;
    for (const [cx, w] of ends) {
      for (const zs of [-1, 1]) {
        for (const z of [zs * endZ, zs * (MX_ROW_START - 0.05)]) {
          const facing = Math.sign(z) || 1;
          B.add(pilasterMat, new THREE.BoxGeometry(w + 0.1, 3.4, 0.12), mat4(cx, F + 1.7, z));
          const nPosters = w > 4 ? 2 : 1;
          for (let k = 0; k < nPosters; k++) {
            const px = cx + (nPosters === 2 ? (k === 0 ? -1.6 : 1.6) : 0);
            B.add(blackIron, new THREE.BoxGeometry(2.3, 1.0, 0.05), mat4(px, F + 2.0, z + facing * 0.08));
            const poster = new THREE.Mesh(new THREE.PlaneGeometry(2.2, 0.9), menuVariants[pi++ % menuVariants.length]);
            poster.position.set(px, F + 2.0, z + facing * 0.115);
            poster.rotation.y = facing > 0 ? 0 : Math.PI;
            mg.add(poster);
          }
        }
      }
    }
  }

  // central back-to-back block cap + service wall
  B.add(stallCeilMat, new THREE.BoxGeometry(0.2, 3.0, (MX_ROW_END - MX_ROW_START) * 2 + 3.2), mat4(0, F + 1.5, 0));
  B.add(pilasterMat, new THREE.BoxGeometry(MX_INNER_FRONT * 2, 0.12, 2.0), mat4(0, F + 3.0, 0));

  // ---------------- Tables & stools ----------------
  let dinerCount = 0;
  for (const ac of [-AISLE_CENTER, AISLE_CENTER]) {
    for (const col of [-1.6, 1.6]) {
      for (let k = 0; k < 13; k++) {
        for (const half of [-1, 1]) {
          const tx = ac + col;
          const tz = half * (2.6 + k * 2.5);
          out.maxwellTables.push({ lx: tx, lz: tz });
          B.add(tableMat, new THREE.CylinderGeometry(0.6, 0.6, 0.045, 24), mat4(tx, F + 0.74, tz));
          B.add(blackIron, new THREE.CylinderGeometry(0.05, 0.05, 0.72, 8), mat4(tx, F + 0.37, tz));
          B.add(blackIron, new THREE.BoxGeometry(0.9, 0.04, 0.07), mat4(tx, F + 0.02, tz, 0, Math.PI / 4, 0));
          B.add(blackIron, new THREE.BoxGeometry(0.9, 0.04, 0.07), mat4(tx, F + 0.02, tz, 0, -Math.PI / 4, 0));
          const stoolMat = ac > 0 && Math.abs(tz) < 12 ? stoolBlue : k === 11 && half < 0 ? stoolRed : stoolYellow;
          let occupied = false;
          for (let s = 0; s < 4; s++) {
            const a = Math.PI / 4 + (s * Math.PI) / 2;
            const sx = Math.cos(a) * 0.86;
            const sz = Math.sin(a) * 0.86;
            B.add(stoolMat, new THREE.CylinderGeometry(0.19, 0.19, 0.06, 18), mat4(tx + sx, F + 0.46, tz + sz));
            B.add(blackIron, new THREE.CylinderGeometry(0.035, 0.035, 0.46, 6), mat4(tx + sx, F + 0.23, tz + sz));
            const h = Math.abs(Math.sin(tx * 12.9898 + tz * 78.233 + s * 37.719) * 43758.5453) % 1;
            if (dinerCount < 46 && h < 0.36) {
              const w = maxwellLocalToWorldXZ(tx + sx, tz + sz);
              out.hawkerDiners.push({
                x: w.x,
                y: F,
                z: w.z,
                heading: MAXWELL_ROT_Y + Math.atan2(-sx, -sz),
                female: dinerCount % 2 === 1,
                outfit: dinerCount + 2,
              });
              dinerCount++;
              occupied = true;
              // their food
              const px = tx + sx * 0.45;
              const pz = tz + sz * 0.45;
              B.add(trayMat, new THREE.BoxGeometry(0.36, 0.02, 0.27), mat4(px, F + 0.775, pz, 0, a, 0));
              B.add(plateMat, new THREE.CylinderGeometry(0.12, 0.1, 0.025, 14), mat4(px, F + 0.795, pz));
              B.add(riceMat, new THREE.SphereGeometry(0.07, 8, 6), mat4(px, F + 0.81, pz));
            }
          }
          if (!occupied && (k + (half > 0 ? 1 : 0)) % 3 === 0) {
            B.add(plateMat, new THREE.CylinderGeometry(0.12, 0.1, 0.025, 14), mat4(tx + 0.2, F + 0.775, tz - 0.1));
          }
        }
      }
    }
  }

  // a few people walking/standing in the aisles
  const r2 = rand(99);
  for (let i = 0; i < 12; i++) {
    const ac = i % 2 === 0 ? -AISLE_CENTER : AISLE_CENTER;
    const lz = (r2() * 2 - 1) * 30;
    const lx = ac + (r2() < 0.5 ? 0 : (r2() < 0.5 ? -1 : 1) * 3.25);
    const w = maxwellLocalToWorldXZ(lx, Math.round(lz / 2.5) * 2.5 + 1.35);
    out.hawkerStanding.push({ x: w.x, y: F, z: w.z, heading: MAXWELL_ROT_Y + (r2() < 0.5 ? 0 : Math.PI) + (r2() - 0.5), female: r2() < 0.5, outfit: 200 + i, talk: false });
  }

  // ---------------- Exterior entrance sign ----------------
  {
    const t = canvasTex(1024, 256, (g) => {
      g.fillStyle = '#1d4d3a';
      g.fillRect(0, 0, 1024, 256);
      g.strokeStyle = '#e8d9a8';
      g.lineWidth = 8;
      g.strokeRect(10, 10, 1004, 236);
      g.fillStyle = '#ffffff';
      g.textAlign = 'center';
      g.font = `bold 96px ${CN_FONT}`;
      g.fillText('麦士威熟食中心', 512, 118);
      g.font = 'bold 64px Arial, sans-serif';
      g.fillText('MAXWELL FOOD CENTRE', 512, 210);
    });
    for (const bx of bays) {
      const s = new THREE.Mesh(new THREE.BoxGeometry(6.4, 1.6, 0.14), [
        signFrameMat,
        signFrameMat,
        signFrameMat,
        signFrameMat,
        new THREE.MeshBasicMaterial({ map: t }),
        signFrameMat,
      ]);
      s.position.set(bx, yb - 0.9, HALL_HALF_LEN + 0.45);
      mg.add(s);
    }
  }

  B.flush(mg);
}

// Stainless stair railings and platform-edge guard rails at the Maxwell entrance.
export function buildMaxwellRailings(mg: THREE.Group) {
  const B = new Batch();
  const steel = new THREE.MeshStandardMaterial({ color: '#d7dce1', metalness: 0.85, roughness: 0.25 });
  const up = new THREE.Vector3(0, 1, 0);
  const tube = (a: THREE.Vector3, b: THREE.Vector3, r: number) => {
    const d = new THREE.Vector3().subVectors(b, a);
    const L = d.length();
    const q = new THREE.Quaternion().setFromUnitVectors(up, d.clone().normalize());
    const m = new THREE.Matrix4().compose(a.clone().add(b).multiplyScalar(0.5), q, new THREE.Vector3(1, 1, 1));
    B.add(steel, new THREE.CylinderGeometry(r, r, L, 10), m);
  };
  const F = MX_FLOOR;
  // stair: top nosing z=39.2 (y=F) down to z=43.8 (y~0.07)
  const stairY = (z: number) => (z <= 39.2 ? F : z >= 43.8 ? 0.02 : F - ((z - 39.2) / 4.6) * (F - 0.02));
  const H = 0.95;
  for (const x of [-15.2, -9.0, -3.0, 3.0, 9.0, 15.2]) {
    const pts = [38.5, 39.2, 43.8, 44.6].map((z) => new THREE.Vector3(x, stairY(z) + H, z));
    for (let i = 0; i < pts.length - 1; i++) {
      tube(pts[i], pts[i + 1], 0.024);
      const a = pts[i].clone().setY(pts[i].y - 0.47);
      const b = pts[i + 1].clone().setY(pts[i + 1].y - 0.47);
      tube(a, b, 0.016);
    }
    for (const z of [38.5, 39.2, 40.7, 42.25, 43.8, 44.6]) {
      const base = new THREE.Vector3(x, stairY(z), z);
      tube(base, base.clone().setY(stairY(z) + H), 0.022);
      B.add(steel, new THREE.CylinderGeometry(0.06, 0.06, 0.02, 12), new THREE.Matrix4().makeTranslation(x, stairY(z) + 0.01, z));
    }
  }
  // guard rails along the raised platform's side edges (0.88 m drop)
  for (const s of [-1, 1]) {
    const x = s * 19.45;
    const z0 = -38.6;
    const z1 = 38.2;
    const gaps = s > 0 ? [[-8.4, 8.4]] : [];
    const runs: [number, number][] = [];
    let cur = z0;
    for (const [g0, g1] of gaps) {
      runs.push([cur, g0]);
      cur = g1;
    }
    runs.push([cur, z1]);
    for (const [a, b] of runs) {
      tube(new THREE.Vector3(x, F + 1.0, a), new THREE.Vector3(x, F + 1.0, b), 0.024);
      tube(new THREE.Vector3(x, F + 0.5, a), new THREE.Vector3(x, F + 0.5, b), 0.016);
      for (let z = a; z <= b + 0.01; z += Math.max(1.0, (b - a) / Math.ceil((b - a) / 1.8))) {
        tube(new THREE.Vector3(x, F, z), new THREE.Vector3(x, F + 1.0, z), 0.022);
      }
    }
  }
  B.flush(mg, false);
}

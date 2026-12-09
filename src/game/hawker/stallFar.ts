// The far level of a stall bay's counter and trade kit: plain shapes, one colour each, which the
// hall merges into ONE vertex-coloured mesh per zone. What stands where follows the close-up
// dressing, so a stall keeps its trade when the player walks up. (The always-drawn shell and the
// stand-ins for the extras are in stallBay.ts.)
//
// Triangles per bay: 150 to 600 by trade.
import * as THREE from 'three';
import type { StallDef } from '../hawkerArt';
import { MX_SLOT_W, type MaxwellUnit } from '../maxwellStalls';

export interface FarCol { color: THREE.Color }
const mk = (c: string): FarCol => ({ color: new THREE.Color(c) });
/** panes of a display case: the far level leaves them out */
export const FAR_GLASS: FarCol = mk('#f4fbff');
export type FarPL = (geo: THREE.BufferGeometry, col: FarCol, x: number, y: number, z: number, rx?: number, ry?: number, rz?: number) => void;
export interface FarHooks {
  /** steam or smoke rising from stall-local (x, z) at height y */
  puffs(x: number, z: number, y: number, n: number, color?: string, scale?: number): void;
  /** the lit front of a glass-door chiller (a 0.5 x 1.4 m plane) at a stall-local transform */
  fridgeFront(local: THREE.Matrix4): void;
  /** a halal certificate sticker of the given size at a stall-local transform */
  sticker(local: THREE.Matrix4, size: number): void;
  rnd(): number;
}
const SLOT_W = MX_SLOT_W;
const glassMat = FAR_GLASS;
const M = {
  white: mk('#f7f6f2'),
  alu: mk('#c3c7cc'),
  wood: mk('#a0703f'),
  darkWood: mk('#5a3a20'),
  golden: mk('#d99a3a'),
  brownMeat: mk('#7a3a16'),
  yellowNoodle: mk('#e8c25a'),
  whiteNoodle: mk('#efe8d4'),
  green: mk('#3f8f2d'),
  red: mk('#c0301c'),
  orangeSoup: mk('#c8601e'),
  brownSoup: mk('#8a4a1e'),
  yellowSoup: mk('#d8a83a'),
  paleSoup: mk('#ece4cc'),
  darkSoup: mk('#4a2810'),
  congee: mk('#f2ecdc'),
  dough: mk('#f2e6c8'),
  prataMat: mk('#e0a850'),
  yellowRice: mk('#e8b440'),
  canePale: mk('#b8b86a'),
  caneGreen: mk('#5a7a2a'),
  coconut: mk('#6aa83a'),
  paintGreen: mk('#2e7d4f'),
  paintRed: mk('#b3261e'),
  ice: mk('#eef8ff'),
  copper: mk('#8a4a2a'),
  cloth: mk('#b71c1c'),
  blackPlate: mk('#202020'),
  ember: mk('#ff6a1a'),
  flame: mk('#6aa8ff'),
  oil: mk('#d9a030'),
  bamboo: mk('#c9a46a'),
  plastic: mk('#e8eef2'),
  syrupRed: mk('#c81e3a'),
  syrupGreen: mk('#2aa05a'),
  syrupBrown: mk('#5a2a10'),
};
const stainless = mk('#a9afb5'), blackIron = mk('#1c1c1e'), wokMat = mk('#1a1714'), fridgeMat = mk('#f5f5f5');
const chickenMat = mk('#f1d08a'), duckMat = mk('#7e2a12');
const crateCols = ['#d63031', '#0984e3', '#fdcb6e', '#00b894'].map(mk);
const trayFoodMats = ['#5a2a10', '#d8a83a', '#3f8f2d', '#c0301c', '#e8c46a', '#b8661f', '#f2ead2', '#8a5a24', '#d8502a', '#7a8a2a'].map(mk);
const canCols = ['#d8202a', '#f2c418', '#2a6ad8', '#1a9a4a', '#f07a1a', '#ffffff'].map(mk);

const _q = new THREE.Quaternion(), _e = new THREE.Euler(), _p = new THREE.Vector3(), _s = new THREE.Vector3(1, 1, 1);
function mat4(x: number, y: number, z: number, rx = 0, ry = 0, rz = 0): THREE.Matrix4 {
  _q.setFromEuler(_e.set(rx, ry, rz));
  return new THREE.Matrix4().compose(_p.set(x, y, z), _q, _s);
}

export function emitBayFarKit(PL: FarPL, U: MaxwellUnit, H: FarHooks) {
  const def: StallDef = U.def;
  const seed = U.seed;
  // counter + menu board + back counter
  PL(new THREE.BoxGeometry(SLOT_W - 0.4, 0.95, 0.6), stainless, 0, 0.475, -0.45);
  PL(new THREE.BoxGeometry(SLOT_W - 0.3, 0.04, 0.7), stainless, 0, 0.97, -0.42);
  const pk = def.props;
  if (pk !== 'fridge_drinks') PL(new THREE.BoxGeometry(2.0, 0.9, 0.7), stainless, 0.2, 0.45, -2.5);
  const CT = 0.99; // counter top
  const BT = 0.9; // back counter top
  const wideDisplay = pk === 'padang' || pk === 'trays' || pk === 'rojak' || pk === 'oyster';
  const smallDisplay = !wideDisplay && pk !== 'satay' && pk !== 'prata' && pk !== 'thosai' && pk !== 'shaved_ice' && pk !== 'sugarcane';
  // glass display case: clear panes in a thin stainless frame (corner posts and a rim)
  const glassCase = (w: number, h: number, d: number, x: number, y0: number, z: number) => {
    PL(new THREE.BoxGeometry(w, h, d), glassMat, x, y0 + h / 2, z);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) PL(new THREE.BoxGeometry(0.014, h, 0.014), stainless, x + sx * (w / 2 - 0.007), y0 + h / 2, z + sz * (d / 2 - 0.007));
    for (const sz of [-1, 1]) PL(new THREE.BoxGeometry(w, 0.014, 0.014), stainless, x, y0 + h - 0.007, z + sz * (d / 2 - 0.007));
    for (const sx of [-1, 1]) PL(new THREE.BoxGeometry(0.014, 0.014, d), stainless, x + sx * (w / 2 - 0.007), y0 + h - 0.007, z);
  };
  if (wideDisplay) {
    glassCase(2.3, 0.5, 0.48, 0, CT, -0.45);
    PL(new THREE.BoxGeometry(2.3, 0.03, 0.48), stainless, 0, CT + 0.51, -0.45);
    for (let i = 0; i < 10; i++) {
      const tx = -0.92 + (i % 5) * 0.46;
      const tz = -0.56 + Math.floor(i / 5) * 0.22;
      PL(new THREE.BoxGeometry(0.42, 0.05, 0.2), stainless, tx, CT + 0.03, tz);
      const fm = pk === 'rojak' || pk === 'oyster' ? [M.golden, M.brownMeat, M.golden, M.prataMat, M.green][i % 5] : trayFoodMats[(i * 3 + seed) % trayFoodMats.length];
      PL(new THREE.BoxGeometry(0.38, 0.045, 0.17), fm, tx, CT + 0.06, tz);
    }
  } else if (smallDisplay) {
    glassCase(1.2, 0.45, 0.45, -0.55, CT - 0.005, -0.45);
  }
  const stackBowls = (x: number, z: number, n = 2) => {
    for (let k = 0; k < n; k++) PL(new THREE.CylinderGeometry(0.09, 0.06, 0.2, 6), M.white, x + k * 0.2, CT + 0.1, z);
  };
  const fridge = (x: number, z: number, ry = 0) => {
    PL(new THREE.BoxGeometry(0.62, 1.85, 0.6), fridgeMat, x, 0.925, z, 0, ry);
    H.fridgeFront(mat4(x, 1.05, z, 0, ry).multiply(mat4(0, 0, 0.305)));
    PL(new THREE.BoxGeometry(0.03, 0.6, 0.03), stainless, x + 0.22, 1.05, z + 0.32, 0, ry);
  };

  switch (pk) {
    case 'wok':
    case 'oyster': {
      PL(new THREE.CylinderGeometry(0.34, 0.2, 0.2, 6), wokMat, 0.5, BT + 0.12, -2.45);
      PL(new THREE.TorusGeometry(0.16, 0.025, 3, 8), M.flame, 0.5, BT + 0.01, -2.45, Math.PI / 2);
      if (pk === 'oyster') PL(new THREE.CylinderGeometry(0.3, 0.3, 0.01, 6), M.oil, 0.5, BT + 0.19, -2.45);
      PL(new THREE.CylinderGeometry(0.012, 0.012, 0.6, 5), blackIron, 0.75, BT + 0.35, -2.35, 0.4, 0, -0.6);
      PL(new THREE.CylinderGeometry(0.22, 0.22, 0.4, 6), stainless, -0.4, BT + 0.2, -2.45);
      if (smallDisplay) {
        PL(new THREE.BoxGeometry(0.35, 0.08, 0.3), M.yellowNoodle, -0.85, CT + 0.05, -0.45);
        PL(new THREE.BoxGeometry(0.35, 0.08, 0.3), M.whiteNoodle, -0.45, CT + 0.05, -0.45);
      }
      for (let k = 0; k < 6; k++) PL(new THREE.CylinderGeometry(0.12, 0.1, 0.015, 6), M.white, 0.65, CT + 0.01 + k * 0.016, -0.45);
      H.puffs(0.5, -2.45, 1.25, 2);
      break;
    }
    case 'noodle': {
      PL(new THREE.BoxGeometry(0.85, 0.3, 0.55), stainless, 0.35, BT + 0.15, -2.5);
      for (let k = 0; k < 3; k++) PL(new THREE.CylinderGeometry(0.012, 0.012, 0.5, 5), blackIron, 0.12 + k * 0.22, BT + 0.4, -2.35, 0.6);
      PL(new THREE.CylinderGeometry(0.2, 0.2, 0.36, 6), stainless, -0.5, BT + 0.18, -2.45);
      PL(new THREE.BoxGeometry(0.4, 0.1, 0.3), M.yellowNoodle, -0.85, CT + 0.05, -0.45);
      for (let k = 0; k < 8; k++) PL(new THREE.SphereGeometry(0.035, 6, 4), M.white, -0.45 + (k % 4) * 0.07, CT + 0.04, -0.5 + Math.floor(k / 4) * 0.08);
      stackBowls(0.45, -0.45);
      H.puffs(0.35, -2.45, 1.2, 3);
      break;
    }
    case 'chicken': {
      const duck = /duck|roast|烧|鸭/i.test(def.en + (def.cn ?? ''));
      const m = duck ? duckMat : chickenMat;
      for (let k = 0; k < 4; k++) {
        PL(new THREE.SphereGeometry(0.11, 6, 4), m, -0.95 + k * 0.27, CT + 0.63, -0.45, 0, 0, 0.2);
        PL(new THREE.CylinderGeometry(0.004, 0.004, 0.3, 4), blackIron, -0.95 + k * 0.27, CT + 0.86, -0.45);
      }
      PL(new THREE.BoxGeometry(1.25, 0.04, 0.04), stainless, -0.55, CT + 1.01, -0.45);
      PL(new THREE.CylinderGeometry(0.22, 0.22, 0.08, 6), M.wood, 0.55, CT + 0.04, -0.45);
      PL(new THREE.BoxGeometry(0.2, 0.01, 0.09), stainless, 0.6, CT + 0.09, -0.42);
      PL(new THREE.CylinderGeometry(0.28, 0.28, 0.42, 6), stainless, 0.4, BT + 0.21, -2.45);
      H.puffs(0.4, -2.45, 1.4, 1);
      break;
    }
    case 'porridge':
    case 'soup_pot':
    case 'dessert_pots': {
      const top = pk === 'porridge' ? M.congee : def.dishes[0][0] === 'mee_rebus' ? M.brownSoup : def.dishes[0][0] === 'mee_soto' ? M.yellowSoup : def.dishes[0][0] === 'sup_kambing' || def.dishes[0][0] === 'kway_chap' ? M.darkSoup : def.dishes[0][0] === 'curry_noodle' ? M.orangeSoup : def.dishes[0][0] === 'tau_suan' ? M.yellowSoup : M.paleSoup;
      for (const px of [-0.45, 0.45]) {
        const wooden = pk === 'dessert_pots' && px > 0;
        PL(new THREE.CylinderGeometry(0.3, 0.28, 0.5, 6), wooden ? M.darkWood : stainless, px, BT + 0.25, -2.45);
        PL(new THREE.CylinderGeometry(0.27, 0.27, 0.01, 6), wooden ? M.congee : top, px, BT + 0.47, -2.45);
      }
      if (smallDisplay) PL(new THREE.BoxGeometry(0.4, 0.1, 0.3), pk === 'porridge' ? M.golden : M.yellowNoodle, -0.85, CT + 0.05, -0.45);
      stackBowls(0.4, -0.45);
      H.puffs(0, -2.45, 1.45, 3);
      break;
    }
    case 'popiah': {
      for (let k = 0; k < 2; k++) PL(new THREE.CylinderGeometry(0.17, 0.17, 0.07, 6), M.dough, 0.35 + k * 0.4, CT + 0.035, -0.4);
      [M.brownMeat, M.green, M.yellowNoodle, M.red].forEach((mm, k) => PL(new THREE.BoxGeometry(0.26, 0.06, 0.18), mm, -0.98 + k * 0.29, CT + 0.03, -0.45));
      PL(new THREE.CylinderGeometry(0.2, 0.2, 0.3, 6), stainless, 0.3, BT + 0.15, -2.45);
      break;
    }
    case 'rojak': {
      PL(new THREE.CylinderGeometry(0.3, 0.2, 0.14, 6), M.darkWood, 0.5, BT + 0.07, -2.4);
      PL(new THREE.CylinderGeometry(0.018, 0.018, 0.4, 6), M.wood, 0.45, BT + 0.25, -2.4, 0.3);
      PL(new THREE.BoxGeometry(0.3, 0.3, 0.3), M.darkWood, -0.4, BT + 0.15, -2.5);
      break;
    }
    case 'trays':
    case 'padang': {
      stackBowls(-0.3, -2.4, 3);
      PL(new THREE.CylinderGeometry(0.28, 0.28, 0.4, 6), stainless, 0.5, BT + 0.2, -2.45);
      PL(new THREE.BoxGeometry(0.5, 0.25, 0.35), M.white, -0.6, BT + 0.125, -2.5); // rice warmer
      H.puffs(0.5, -2.45, 1.4, 1);
      break;
    }
    case 'steamer': {
      for (let k = 0; k < 4; k++) PL(new THREE.CylinderGeometry(0.26, 0.26, 0.1, 6), M.bamboo, 0.4, BT + 0.05 + k * 0.105, -2.45);
      PL(new THREE.CylinderGeometry(0.26, 0.2, 0.06, 6), M.bamboo, 0.4, BT + 0.47, -2.45);
      for (let k = 0; k < 8; k++) PL(new THREE.CylinderGeometry(0.045, 0.04, 0.03, 6), M.white, -0.95 + (k % 4) * 0.13, CT + 0.03, -0.52 + Math.floor(k / 4) * 0.13);
      H.puffs(0.4, -2.45, 1.55, 2);
      break;
    }
    case 'satay': {
      // long charcoal trough on the counter, skewers fanned across it, smoke billowing
      PL(new THREE.BoxGeometry(1.7, 0.16, 0.34), blackIron, -0.2, CT + 0.08, -0.45);
      PL(new THREE.BoxGeometry(1.6, 0.02, 0.26), M.ember, -0.2, CT + 0.15, -0.45);
      for (let k = 0; k < 18; k++) {
        const sx = -0.98 + k * 0.092;
        PL(new THREE.BoxGeometry(0.006, 0.006, 0.42), M.bamboo, sx, CT + 0.19, -0.45);
        PL(new THREE.BoxGeometry(0.035, 0.03, 0.16), M.brownMeat, sx, CT + 0.2, -0.47);
      }
      PL(new THREE.BoxGeometry(0.03, 0.25, 0.22), M.wood, 0.85, CT + 0.2, -0.45, 0, 0, 0.5); // hand fan
      PL(new THREE.BoxGeometry(0.5, 0.08, 0.35), M.white, 0.9, CT + 0.04, -2.45);
      PL(new THREE.CylinderGeometry(0.22, 0.22, 0.3, 6), stainless, 0.3, BT + 0.15, -2.45);
      H.puffs(-0.2, -0.45, 1.25, 4, '#b9b4ad', 1.25);
      break;
    }
    case 'prata':
    case 'thosai': {
      const tr = pk === 'thosai' ? 0.42 : 0.36;
      PL(new THREE.CylinderGeometry(0.3, 0.32, 0.08, 6), stainless, 0.35, CT + 0.04, -0.45);
      PL(new THREE.CylinderGeometry(tr, tr, 0.025, 6), blackIron, 0.35, CT + 0.095, -0.45);
      if (pk === 'prata') {
        for (let k = 0; k < 2; k++) PL(new THREE.CylinderGeometry(0.12, 0.12, 0.012, 6), M.prataMat, 0.22 + k * 0.25, CT + 0.114, -0.45 + (k - 0.5) * 0.1);
        PL(new THREE.BoxGeometry(0.5, 0.04, 0.34), stainless, -0.7, CT + 0.02, -0.45);
        for (let k = 0; k < 10; k++) PL(new THREE.SphereGeometry(0.045, 6, 4), M.dough, -0.88 + (k % 5) * 0.09, CT + 0.07, -0.52 + Math.floor(k / 5) * 0.12);
      } else {
        PL(new THREE.CylinderGeometry(0.035, 0.035, 0.5, 6), M.golden, 0.35, CT + 0.14, -0.45, 0, 0, Math.PI / 2);
        [M.white, M.orangeSoup, M.red].forEach((mm, k) => {
          PL(new THREE.CylinderGeometry(0.09, 0.08, 0.14, 6), stainless, -0.95 + k * 0.22, CT + 0.07, -0.45);
          PL(new THREE.CylinderGeometry(0.08, 0.08, 0.01, 6), mm, -0.95 + k * 0.22, CT + 0.14, -0.45);
        });
      }
      // curry pots and teh tarik mugs
      for (const px of [-0.4, 0.3]) {
        PL(new THREE.CylinderGeometry(0.22, 0.2, 0.32, 6), stainless, px, BT + 0.16, -2.45);
        PL(new THREE.CylinderGeometry(0.2, 0.2, 0.01, 6), M.orangeSoup, px, BT + 0.31, -2.45);
      }
      PL(new THREE.CylinderGeometry(0.05, 0.045, 0.13, 6), stainless, 0.95, CT + 0.065, -0.3);
      PL(new THREE.CylinderGeometry(0.05, 0.045, 0.13, 6), stainless, 1.05, CT + 0.065, -0.5);
      H.puffs(0, -2.45, 1.3, 2);
      break;
    }
    case 'biryani': {
      PL(new THREE.CylinderGeometry(0.4, 0.34, 0.45, 6), M.copper, 0.35, BT + 0.225, -2.45);
      PL(new THREE.TorusGeometry(0.38, 0.05, 3, 8), M.cloth, 0.35, BT + 0.45, -2.45, Math.PI / 2);
      PL(new THREE.CylinderGeometry(0.36, 0.36, 0.03, 6), M.copper, 0.35, BT + 0.47, -2.45);
      const heap = new THREE.SphereGeometry(0.2, 6, 4, 0, Math.PI * 2, 0, Math.PI / 2);
      heap.scale(1.4, 0.5, 0.8);
      PL(heap, M.yellowRice, -0.65, CT + 0.02, -0.45);
      for (let k = 0; k < 5; k++) PL(new THREE.SphereGeometry(0.05, 6, 4), M.brownMeat, -0.3 + k * 0.05, CT + 0.04, -0.4 - (k % 2) * 0.08);
      H.puffs(0.35, -2.45, 1.5, 1);
      break;
    }
    case 'kopi':
    case 'toast': {
      for (const px of [-0.5, 0.0]) {
        PL(new THREE.CylinderGeometry(0.2, 0.2, 0.55, 6), stainless, px, BT + 0.275, -2.5);
        PL(new THREE.BoxGeometry(0.04, 0.04, 0.1), blackIron, px, BT + 0.1, -2.28);
      }
      if (pk === 'toast') {
        PL(new THREE.BoxGeometry(0.5, 0.2, 0.3), blackIron, 0.6, BT + 0.1, -2.45);
        PL(new THREE.BoxGeometry(0.44, 0.02, 0.26), M.ember, 0.6, BT + 0.21, -2.45);
        for (let k = 0; k < 4; k++) PL(new THREE.BoxGeometry(0.1, 0.012, 0.1), M.golden, 0.45 + k * 0.1, BT + 0.23, -2.45);
        for (let k = 0; k < 4; k++) PL(new THREE.CylinderGeometry(0.04, 0.04, 0.08, 6), M.caneGreen, -1.0 + k * 0.1, CT + 0.04, -0.6);
      }
      // aluminium kopi pots with long spouts
      for (let k = 0; k < 3; k++) {
        const kx = 0.25 + k * 0.22;
        PL(new THREE.CylinderGeometry(0.06, 0.075, 0.26, 6), M.alu, kx, CT + 0.13, -0.5);
        PL(new THREE.CylinderGeometry(0.008, 0.014, 0.22, 6), M.alu, kx + 0.07, CT + 0.17, -0.5, 0, 0, -0.9);
        PL(new THREE.TorusGeometry(0.05, 0.008, 3, 8, Math.PI), blackIron, kx - 0.07, CT + 0.17, -0.5, 0, Math.PI / 2, Math.PI / 2);
      }
      // upturned cups on saucers, stacked
      for (let k = 0; k < 9; k++) {
        const cx = -1.0 + (k % 3) * 0.12;
        const cz = -0.58 + Math.floor(k / 3) * 0.12;
        PL(new THREE.CylinderGeometry(0.055, 0.055, 0.01, 6), M.white, cx, CT + 0.005, cz);
        PL(new THREE.CylinderGeometry(0.035, 0.045, 0.06, 6), M.white, cx, CT + 0.04, cz);
      }
      for (let k = 0; k < 2; k++) PL(new THREE.CylinderGeometry(0.055, 0.055, 0.12, 6), M.white, -0.55 + k * 0.13, CT + 0.06, -0.4);
      fridge(SLOT_W / 2 - 0.45, -1.4);
      H.puffs(-0.25, -2.5, 1.55, 1);
      break;
    }
    case 'sugarcane':
    case 'coconut': {
      if (pk === 'sugarcane') {
        PL(new THREE.BoxGeometry(0.5, 0.42, 0.38), M.paintGreen, 0.35, CT + 0.21, -0.45);
        for (let k = 0; k < 2; k++) PL(new THREE.CylinderGeometry(0.06, 0.06, 0.4, 6), M.alu, 0.35, CT + 0.34 + k * 0.13, -0.45, 0, 0, Math.PI / 2);
        PL(new THREE.TorusGeometry(0.16, 0.025, 3, 8), M.alu, 0.62, CT + 0.3, -0.45, 0, Math.PI / 2);
        for (let k = 0; k < 9; k++) PL(new THREE.CylinderGeometry(0.022, 0.022, 1.7, 6), k % 2 ? M.canePale : M.caneGreen, -1.18 + (k % 3) * 0.05, 0.85, -0.95 - Math.floor(k / 3) * 0.05, 0.08, 0, -0.12);
        for (let k = 0; k < 2; k++) PL(new THREE.CylinderGeometry(0.045, 0.035, 0.3, 6), M.plastic, -0.4 + k * 0.12, CT + 0.15, -0.4);
      } else {
        for (let k = 0; k < 11; k++) {
          const co = new THREE.SphereGeometry(0.1, 6, 4);
          co.scale(1, 1.15, 1);
          PL(co, M.coconut, -0.9 + (k % 5) * 0.2 + (k > 4 ? 0.1 : 0), CT + 0.1 + (k > 4 ? 0.14 : 0), -0.5 + (k % 2) * 0.08);
        }
        PL(new THREE.BoxGeometry(0.4, 0.06, 0.3), M.wood, 0.55, CT + 0.03, -0.45);
        PL(new THREE.BoxGeometry(0.3, 0.01, 0.06), stainless, 0.55, CT + 0.07, -0.45);
      }
      fridge(SLOT_W / 2 - 0.45, -1.4);
      break;
    }
    case 'fridge_drinks': {
      fridge(-0.7, -2.55);
      fridge(0.0, -2.55);
      fridge(0.7, -2.55);
      for (let k = 0; k < 8; k++) PL(new THREE.CylinderGeometry(0.033, 0.033, 0.12, 6), canCols[k % canCols.length], -0.5 + (k % 4) * 0.1, CT + 0.06, -0.62 + Math.floor(k / 4) * 0.1);
      break;
    }
    case 'shaved_ice': {
      PL(new THREE.BoxGeometry(0.34, 0.32, 0.32), stainless, 0.45, CT + 0.16, -0.45);
      PL(new THREE.BoxGeometry(0.36, 0.14, 0.34), M.paintRed, 0.45, CT + 0.55, -0.45);
      PL(new THREE.CylinderGeometry(0.015, 0.015, 0.1, 6), stainless, 0.45, CT + 0.43, -0.45);
      PL(new THREE.BoxGeometry(0.2, 0.14, 0.2), M.ice, 0.45, CT + 0.4, -0.45);
      PL(new THREE.TorusGeometry(0.12, 0.015, 3, 8), stainless, 0.65, CT + 0.45, -0.45, 0, Math.PI / 2);
      PL(new THREE.CylinderGeometry(0.1, 0.07, 0.08, 6), M.white, 0.45, CT + 0.04, -0.3);
      const heap = new THREE.SphereGeometry(0.09, 6, 4, 0, Math.PI * 2, 0, Math.PI / 2);
      PL(heap, M.ice, 0.45, CT + 0.08, -0.3);
      [M.syrupRed, M.syrupGreen, M.syrupBrown, M.syrupRed].forEach((mm, k) => PL(new THREE.CylinderGeometry(0.035, 0.035, 0.24, 6), mm, -0.1 + k * 0.08, CT + 0.12, -0.62));
      [M.brownMeat, M.yellowNoodle, M.syrupGreen, M.dough, M.syrupRed, M.white].forEach((mm, k) => {
        PL(new THREE.CylinderGeometry(0.08, 0.07, 0.1, 6), M.plastic, -0.95 + (k % 3) * 0.18, CT + 0.05, -0.52 + Math.floor(k / 3) * 0.17);
        PL(new THREE.CylinderGeometry(0.07, 0.07, 0.01, 6), mm, -0.95 + (k % 3) * 0.18, CT + 0.09, -0.52 + Math.floor(k / 3) * 0.17);
      });
      PL(new THREE.BoxGeometry(0.6, 0.5, 0.45), fridgeMat, 0.3, BT + 0.25, -2.45); // ice chest
      fridge(SLOT_W / 2 - 0.45, -1.4);
      break;
    }
    case 'grill': {
      PL(new THREE.BoxGeometry(0.95, 0.05, 0.5), M.blackPlate, 0.35, BT + 0.025, -2.45);
      for (let k = 0; k < 3; k++) PL(new THREE.BoxGeometry(0.2, 0.025, 0.14), M.brownMeat, 0.1 + k * 0.24, BT + 0.06, -2.45 + (k % 2) * 0.1);
      PL(new THREE.BoxGeometry(0.4, 0.3, 0.4), stainless, -0.55, BT + 0.15, -2.45);
      PL(new THREE.BoxGeometry(0.32, 0.01, 0.32), M.oil, -0.55, BT + 0.305, -2.45);
      PL(new THREE.BoxGeometry(0.2, 0.12, 0.15), stainless, -0.55, BT + 0.38, -2.35, -0.5);
      [M.red, M.brownSoup, M.yellowSoup].forEach((mm, k) => PL(new THREE.CylinderGeometry(0.03, 0.035, 0.2, 6), mm, 0.6 + k * 0.08, CT + 0.1, -0.62));
      H.puffs(0.35, -2.45, 1.2, 2, '#d0ccc6');
      break;
    }
  }
  if (def.halal) {
    // green halal certificate sticker on the counter front and the pilaster
    H.sticker(mat4(-0.95, 0.72, -0.145), 0.2);
    H.sticker(mat4(-SLOT_W / 2 + 0.07, 1.82, 0.064), 0.13);
  }
  if (pk !== 'fridge_drinks' && pk !== 'kopi' && pk !== 'toast' && pk !== 'sugarcane' && pk !== 'coconut' && pk !== 'shaved_ice' && (seed % 5) < 3) fridge(SLOT_W / 2 - 0.45, -1.4);
  for (let k = 0; k < 3; k++) {
    PL(new THREE.BoxGeometry(0.4, 0.28, 0.3), crateCols[Math.floor(H.rnd() * crateCols.length)], -SLOT_W / 2 + 0.4, 0.14 + k * 0.29, -1.9);
  }
}

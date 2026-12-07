import * as THREE from 'three';
import { weatherGrass } from './roadSurface';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { MAXWELL_ROT_Y, maxwellLocalToWorldXZ } from './chinatownGps';
import { addPalms, leafCardMaterial, shrubClump } from './foliage';
import { graniteSlabTexture } from './streetscape';
import { queueStaticCollider } from './busStop';
import {
  canvasTex,
  CN_FONT,
  DishKind,
  MENU_H,
  MENU_W,
  paintFoodAtlas,
  paintMenuBoard,
  paintStallSign,
  PropKind,
  rand,
  SignStyle,
  StallDef,
  drawHalalBadge,
} from './hawkerArt';

// Maxwell Food Centre, modelled on reference photos of the real hall:
// orange-painted steel trusses under silver corrugated zinc with ridge skylights,
// cream cylinder pendant lamps and white ceiling fans, narrow ~2.9 m stalls packed
// side by side with rounded lightbox signboards (or grey roller shutters when closed),
// brown quarry floor tiles with darker aisle bands, and two columns of small grey laminate tables on black
// pedestals with blue/teal stools down each aisle.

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

/**
 * Optional clothing hints for the human builder (tints only): a head covering
 * (tudung) for some Malay stall workers, a songkok-style or chef's cap, an apron.
 */
export interface Attire {
  headscarf?: string;
  cap?: string;
  apron?: string;
}

interface Spawn {
  x: number;
  y: number;
  z: number;
  heading: number;
  female: boolean;
  outfit: number;
  cuisine?: StallDef['cuisine'];
  attire?: Attire;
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
function corrugatedTex(): THREE.CanvasTexture {
  return canvasTex(256, 64, (g) => {
    for (let x = 0; x < 256; x++) {
      const k = 0.5 + 0.5 * Math.sin((x / 256) * Math.PI * 2 * 8);
      const v = Math.round(188 + k * 52);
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
  return canvasTex(1024, 1024, (g) => {
    g.fillStyle = grout;
    g.fillRect(0, 0, 1024, 1024);
    const r = rand(seed);
    const n = 4;
    const s = 1024 / n;
    for (let i = 0; i < n; i++)
      for (let j = 0; j < n; j++) {
        const d = (r() - 0.5) * 22;
        const x0 = i * s + 5, y0 = j * s + 5, w = s - 10;
        g.fillStyle = `rgb(${base[0] + d},${base[1] + d},${base[2] + d})`;
        g.fillRect(x0, y0, w, w);
        // homogeneous porcelain: fine mineral speckle
        for (let k = 0; k < 900; k++) {
          const v = (r() - 0.5) * 40;
          g.fillStyle = `rgba(${base[0] + v},${base[1] + v},${base[2] + v},0.55)`;
          g.fillRect(x0 + r() * w, y0 + r() * w, 1 + r() * 2, 1 + r() * 2);
        }
        // decades of foot traffic: soft grey scuffs, dull patches, the odd chip at a corner
        for (let k = 0; k < 4; k++) {
          const cx = x0 + r() * w, cy = y0 + r() * w, rr = 20 + r() * 70;
          const gr = g.createRadialGradient(cx, cy, 0, cx, cy, rr);
          gr.addColorStop(0, `rgba(60,50,40,${0.05 + r() * 0.08})`);
          gr.addColorStop(1, 'rgba(60,50,40,0)');
          g.fillStyle = gr;
          g.fillRect(cx - rr, cy - rr, rr * 2, rr * 2);
        }
        g.strokeStyle = 'rgba(40,30,25,0.18)';
        g.lineWidth = 1;
        for (let k = 0; k < 6; k++) {
          const sx = x0 + r() * w, sy = y0 + r() * w, a = r() * Math.PI;
          g.beginPath();
          g.moveTo(sx, sy);
          g.lineTo(sx + Math.cos(a) * (8 + r() * 30), sy + Math.sin(a) * (8 + r() * 30));
          g.stroke();
        }
        if (r() < 0.25) {
          g.fillStyle = grout;
          const cx = r() < 0.5 ? x0 : x0 + w - 10, cy = r() < 0.5 ? y0 : y0 + w - 10;
          g.beginPath();
          g.moveTo(cx, cy);
          g.lineTo(cx + 6 + r() * 8, cy);
          g.lineTo(cx, cy + 6 + r() * 8);
          g.fill();
        }
        // grime settles in the grout
        g.fillStyle = 'rgba(50,40,30,0.25)';
        g.fillRect(x0 - 5, y0 - 5, w + 10, 3);
        g.fillRect(x0 - 5, y0 - 5, 3, w + 10);
      }
  });
}

/** Brushed stainless sheet: fine horizontal grain, faint fingerprints/smears. */
function brushedSteelTex(): THREE.CanvasTexture {
  return canvasTex(256, 256, (g) => {
    g.fillStyle = '#b9bec3';
    g.fillRect(0, 0, 256, 256);
    const r = rand(23);
    for (let i = 0; i < 1400; i++) {
      const v = 150 + Math.floor(r() * 90);
      g.fillStyle = `rgba(${v},${v + 3},${v + 6},0.35)`;
      g.fillRect(r() * 256, r() * 256, 20 + r() * 120, 1);
    }
    for (let i = 0; i < 14; i++) {
      const cx = r() * 256, cy = r() * 256, rr = 10 + r() * 30;
      const gr = g.createRadialGradient(cx, cy, 0, cx, cy, rr);
      gr.addColorStop(0, 'rgba(90,85,80,0.12)');
      gr.addColorStop(1, 'rgba(90,85,80,0)');
      g.fillStyle = gr;
      g.fillRect(cx - rr, cy - rr, rr * 2, rr * 2);
    }
  });
}

/** 150 mm glazed wall tiles, slightly yellowed, grime in the joints. */
function ceramicWallTex(): THREE.CanvasTexture {
  return canvasTex(256, 256, (g) => {
    g.fillStyle = '#a9a69d';
    g.fillRect(0, 0, 256, 256);
    const r = rand(41);
    for (let i = 0; i < 4; i++)
      for (let j = 0; j < 4; j++) {
        const v = 232 + Math.floor((r() - 0.5) * 14);
        g.fillStyle = `rgb(${v},${v - 2},${v - 9})`;
        g.fillRect(i * 64 + 2, j * 64 + 2, 60, 60);
        const gr = g.createLinearGradient(i * 64, j * 64, i * 64 + 60, j * 64 + 60);
        gr.addColorStop(0, 'rgba(255,255,255,0.25)');
        gr.addColorStop(1, 'rgba(0,0,0,0.05)');
        g.fillStyle = gr;
        g.fillRect(i * 64 + 2, j * 64 + 2, 60, 60);
      }
  });
}

/** Round-table top (Street View, Maxwell interior): white / light-grey laminate, scuffed. */
function tableTopTex(): THREE.CanvasTexture {
  return canvasTex(512, 512, (g) => {
    g.fillStyle = '#dedcd6';
    g.fillRect(0, 0, 512, 512);
    const r = rand(77);
    for (let i = 0; i < 4000; i++) {
      const v = Math.floor(r() * 40);
      g.fillStyle = `rgba(${190 + v},${188 + v},${182 + v},0.35)`;
      g.fillRect(r() * 512, r() * 512, 1 + r() * 2, 1 + r() * 2);
    }
    g.lineCap = 'round';
    for (let k = 0; k < 14; k++) {
      // fine scratches from trays and cutlery
      g.strokeStyle = `rgba(170,200,180,${0.06 + r() * 0.12})`;
      g.lineWidth = 0.8 + r() * 2.2;
      g.beginPath();
      let x = r() * 512, y = r() * 512;
      g.moveTo(x, y);
      for (let s = 0; s < 14; s++) {
        x += (r() - 0.3) * 50;
        y += (r() - 0.5) * 50;
        g.lineTo(x, y);
      }
      g.stroke();
    }
    // polished-dull ring where elbows and trays wear the laminate
    const gr = g.createRadialGradient(256, 256, 120, 256, 256, 256);
    gr.addColorStop(0, 'rgba(0,0,0,0)');
    gr.addColorStop(0.8, 'rgba(110,100,90,0.10)');
    gr.addColorStop(1, 'rgba(60,55,50,0.25)');
    g.fillStyle = gr;
    g.fillRect(0, 0, 512, 512);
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

// ------------------------------------------------------------------
// Stall roster: a realistic Singapore hawker-centre mix. Of the open stalls
// (heroes included) roughly 55% Chinese, 15% Malay/Muslim, 10% Indian and 20%
// drinks / desserts / Western. Every stall gets its own sign layout, palette,
// typography, menu photos and counter props.
// ------------------------------------------------------------------
type D = [DishKind, string, string];
const S = (
  cuisine: StallDef['cuisine'],
  style: SignStyle,
  cn: string | undefined,
  en: string,
  bg: string,
  fg: string,
  accent: string,
  props: PropKind,
  dishes: D[],
  extra: Partial<StallDef> = {}
): StallDef => ({ cuisine, style, cn, en, bg, fg, accent, props, dishes, ...extra });

const HEI = '"Arial Black","Helvetica Neue",Arial,sans-serif';
const COND = '"Avenir Next Condensed","Arial Narrow",Arial,sans-serif';
const FUT = 'Futura,"Avenir Next","Trebuchet MS",sans-serif';
const GEO = 'Georgia,"Times New Roman",serif';
const TRE = '"Trebuchet MS","Avenir Next",Arial,sans-serif';
const IMP = 'Impact,"Arial Black",sans-serif';

const CHINESE_STALLS: StallDef[] = [
  S('chinese', 'white_box', '阿明海南鸡饭', 'Ah Ming Hainanese Chicken Rice', '#c0392b', '#fff', '#f2c12e', 'chicken',
    [['chicken_rice', '白鸡饭', '$4.50'], ['roast_meat_rice', '烧鸡饭', '$4.50'], ['chicken_rice', '鸡肉 半只', '$14'], ['fish_soup', '例汤', '$1.50'], ['chicken_rice', '油饭', '$1.00']]),
  S('chinese', 'cn_classic', '锦记炒粿条', 'Kim Kee Fried Kway Teow', '#1f3a5f', '#ffffff', '#ffd24a', 'wok',
    [['char_kway_teow', '炒粿条', '$4.00'], ['char_kway_teow', '加蚶', '$5.00'], ['fried_rice', '炒饭', '$4.50'], ['carrot_cake_black', '菜头粿', '$4.00'], ['mee_goreng', '炒面', '$4.00']], { font: 'kai' }),
  S('chinese', 'photo_band', '潮州鱼圆面', 'Teochew Fishball Noodle', '#101820', '#ffffff', '#e8b62c', 'noodle',
    [['fishball_mee', '鱼圆面', '$4.00'], ['fish_soup', '鱼圆汤', '$4.00'], ['bak_chor_mee', '肉脞面', '$4.50'], ['fishball_mee', '面薄', '$5.00']], { latin: COND, sub: 'Mee Pok · Mee Kia · Kway Teow · Bee Hoon' }),
  S('chinese', 'side_photo', '香港云吞面', 'Hong Kong Wanton Mee', '#8e1b1b', '#ffe9a8', '#ffffff', 'noodle',
    [['wanton_mee', '叉烧云吞面', '$4.50'], ['ban_mian', '水饺汤', '$5.00'], ['roast_meat_rice', '叉烧饭', '$4.50'], ['wanton_mee', '云吞面(大)', '$6.00']], { font: 'song' }),
  S('chinese', 'cn_red_gold', '老街广东粥', 'Old Street Cantonese Porridge', '#7a1414', '#f6d36a', '#f6d36a', 'porridge',
    [['porridge', '鱼片粥', '$4.00'], ['porridge', '皮蛋瘦肉粥', '$4.00'], ['porridge', '猪杂粥', '$4.50'], ['fritters', '油条', '$1.20']], { font: 'song' }),
  S('chinese', 'white_box', '嘉庚薄饼', 'Kah Keng Popiah', '#1e7a3c', '#fff', '#e3402a', 'popiah',
    [['popiah', '薄饼', '$2.00'], ['popiah', '薄饼(大)', '$3.00'], ['rojak', '罗惹', '$4.00'], ['popiah', '外卖10条', '$20']], { font: 'kai' }),
  S('chinese', 'cn_classic', '和记菜头粿', 'Ho Kee Fried Carrot Cake', '#f2f2ee', '#c0281c', '#1a1a1a', 'wok',
    [['carrot_cake_white', '白菜头粿', '$3.50'], ['carrot_cake_black', '黑菜头粿', '$3.50'], ['orh_luak', '蚝煎', '$6.00'], ['carrot_cake_white', '加蛋', '$4.50']]),
  S('chinese', 'en_modern', '汕头罗惹', 'Swatow Rojak & Cuttlefish', '#1c1c1c', '#ffffff', '#ff8a2a', 'rojak',
    [['rojak', '罗惹', '$4.00'], ['rojak', '罗惹(大)', '$6.00'], ['popiah', '炸豆卜', '$3.00'], ['fritters', '油条', '$1.50']], { latin: FUT }),
  S('chinese', 'cn_classic', '加东叻沙', 'Katong-Style Laksa', '#e8711a', '#ffffff', '#3a1a0a', 'noodle',
    [['laksa', '叻沙', '$4.50'], ['laksa', '叻沙(大)', '$6.00'], ['curry_noodle', '咖喱鸡面', '$5.00'], ['fritters', '鱼饼', '$1.50']], { font: 'hei' }),
  S('chinese', 'side_photo', '大大虾面', 'Big Prawn Noodle', '#b32222', '#ffffff', '#ffe066', 'noodle',
    [['prawn_mee', '虾面汤', '$5.00'], ['prawn_mee', '大虾面', '$8.00'], ['prawn_mee', '排骨虾面', '$7.00'], ['ban_mian', '干捞', '$5.00']]),
  S('chinese', 'photo_band', '大华肉脞面', 'Tai Hwa Style Bak Chor Mee', '#f3e2b8', '#3a1a0a', '#b0281c', 'noodle',
    [['bak_chor_mee', '肉脞面', '$5.00'], ['bak_chor_mee', '肉脞面(大)', '$7.00'], ['fishball_mee', '鱼圆汤', '$4.00'], ['bak_chor_mee', '鲍鱼面', '$10']], { latin: GEO }),
  S('chinese', 'white_box', '鲜鱼片汤', 'Fresh Sliced Fish Soup', '#1d5f8a', '#fff', '#f2c12e', 'soup_pot',
    [['fish_soup', '鱼片汤', '$5.00'], ['fish_soup', '鱼头米粉', '$6.00'], ['fish_soup', '双鱼汤', '$6.50'], ['fish_soup', '鱼片米粉', '$5.50']]),
  S('chinese', 'cn_classic', '经济杂菜饭', 'Economic Mixed Rice', '#2e7d32', '#ffffff', '#ffeb3b', 'trays',
    [['economic_rice', '一肉两菜', '$4.00'], ['economic_rice', '两肉一菜', '$4.80'], ['braised_duck', '卤肉', '$1.50'], ['economic_rice', '咖喱', '$0.50']]),
  S('chinese', 'cn_red_gold', '明记烧腊', 'Ming Kee Roast Meat', '#4a0d0d', '#f4c542', '#f4c542', 'chicken',
    [['roast_meat_rice', '叉烧饭', '$4.50'], ['roast_meat_rice', '烧肉饭', '$5.00'], ['roast_meat_rice', '双拼饭', '$6.00'], ['wanton_mee', '烧腊面', '$5.00']], { font: 'kai' }),
  S('chinese', 'side_photo', '潮州卤鸭', 'Teochew Braised Duck', '#5d3a1a', '#fff3c4', '#ffd166', 'chicken',
    [['braised_duck', '卤鸭饭', '$5.00'], ['kway_chap', '粿汁', '$4.50'], ['braised_duck', '卤蛋豆干', '$2.00'], ['porridge', '白粥', '$1.00']], { font: 'song' }),
  S('chinese', 'photo_band', '客家酿豆腐', 'Hakka Yong Tau Foo', '#0e6b5c', '#ffffff', '#ffd54a', 'trays',
    [['yong_tau_foo', '酿豆腐 6件', '$5.00'], ['yong_tau_foo', '汤', '$5.00'], ['laksa', '叻沙汤', '$5.50'], ['yong_tau_foo', '干捞', '$5.00']], { latin: TRE, sub: 'Choose any 6 pieces · Soup or Dry · Bee Hoon / Mee / Rice' }),
  S('chinese', 'cn_classic', '福建炒虾面', 'Hokkien Fried Prawn Mee', '#f6c90e', '#7a1010', '#1a1a1a', 'wok',
    [['hokkien_mee', '福建虾面', '$5.00'], ['hokkien_mee', '大', '$8.00'], ['carrot_cake_black', '菜头粿', '$4.00'], ['fried_rice', '炒饭', '$4.50']], { font: 'hei' }),
  S('chinese', 'white_box', '传统水粿', 'Traditional Chwee Kueh', '#6d4c41', '#fff', '#ff7043', 'steamer',
    [['chwee_kueh', '水粿 4个', '$2.00'], ['chwee_kueh', '水粿 6个', '$3.00'], ['chee_cheong_fun', '猪肠粉', '$3.00'], ['chwee_kueh', '外卖', '$5.00']], { font: 'kai' }),
  S('chinese', 'en_modern', '煮炒', 'Zi Char · Fried Rice & Hor Fun', '#0b1d33', '#ffffff', '#ffcf3a', 'wok',
    [['fried_rice', '扬州炒饭', '$5.00'], ['char_kway_teow', '滑蛋河粉', '$5.50'], ['fried_rice', '虾仁炒饭', '$6.50'], ['economic_rice', '咕噜肉饭', '$6.00']], { latin: HEI }),
  S('chinese', 'side_photo', '港式猪肠粉', 'HK Chee Cheong Fun', '#fdf6e3', '#b3261e', '#1a1a1a', 'steamer',
    [['chee_cheong_fun', '猪肠粉', '$3.00'], ['chee_cheong_fun', '叉烧肠粉', '$4.00'], ['chee_cheong_fun', '鲜虾肠粉', '$4.50'], ['porridge', '粥', '$3.50']], { font: 'song' }),
  S('chinese', 'cn_classic', '咖喱鸡面', 'Curry Chicken Noodle', '#d68910', '#ffffff', '#3a1a0a', 'soup_pot',
    [['curry_noodle', '咖喱鸡面', '$5.00'], ['curry_noodle', '咖喱鸡米粉', '$5.00'], ['curry_noodle', '咖喱鸡饭', '$5.50'], ['fritters', '面包', '$1.00']]),
  S('chinese', 'photo_band', '手工板面', 'Handmade Ban Mian', '#2b2b2b', '#ffffff', '#e74c3c', 'noodle',
    [['ban_mian', '板面', '$4.50'], ['ban_mian', '面片', '$4.50'], ['bak_chor_mee', '干捞板面', '$5.00'], ['ban_mian', '鱼片板面', '$6.00']], { latin: IMP }),
  S('chinese', 'cn_red_gold', '粿汁', 'Kway Chap · Braised Pork', '#3e2723', '#ffd54f', '#ffd54f', 'soup_pot',
    [['kway_chap', '粿汁', '$4.50'], ['kway_chap', '粿汁(大)', '$6.50'], ['braised_duck', '卤肉', '$4.00'], ['braised_duck', '卤蛋', '$0.80']], { font: 'kai' }),
  S('chinese', 'white_box', '亚发蚝煎', 'Ah Huat Oyster Omelette', '#e67e22', '#fff', '#2c3e50', 'wok',
    [['orh_luak', '蚝煎', '$6.00'], ['orh_luak', '蚝煎(大)', '$8.00'], ['carrot_cake_white', '菜头粿', '$4.00'], ['char_kway_teow', '炒粿条', '$4.00']]),
  S('chinese', 'side_photo', '炸鸡翅', 'Fried Chicken Wings · Ngoh Hiang', '#7b241c', '#ffffff', '#f7dc6f', 'oyster',
    [['fritters', '五香', '$5.00'], ['fritters', '炸鸡翅', '$1.80'], ['fritters', '虾饼', '$2.50'], ['rojak', '综合拼盘', '$8.00']]),
  S('chinese', 'cn_classic', '素食', 'Vegetarian Bee Hoon', '#3d8b37', '#ffffff', '#fff59d', 'trays',
    [['economic_rice', '素杂菜饭', '$3.50'], ['mee_goreng', '素炒米粉', '$2.50'], ['fried_rice', '素炒饭', '$3.50'], ['laksa', '素叻沙', '$4.00']], { font: 'kai' }),
];

const MALAY_STALLS: StallDef[] = [
  S('malay', 'halal_green', undefined, 'Nasi Lemak Ayam Taliwang', '#0b5d32', '#ffffff', '#ffd34d', 'padang',
    [['nasi_lemak', 'Nasi Lemak Ayam', '$5.50'], ['nasi_lemak', 'Nasi Lemak Biasa', '$3.50'], ['ayam_penyet', 'Ayam Taliwang', '$6.50'], ['satay', 'Otak + Telur', '$1.50']], { latin: GEO, sub: 'Sambal Pedas · Ikan Bilis · Telur Mata', halal: true }),
  S('malay', 'malay_banner', undefined, 'Mee Rebus · Mee Soto', '#1a4d2e', '#ffffff', '#f5c542', 'soup_pot',
    [['mee_rebus', 'Mee Rebus', '$4.00'], ['mee_soto', 'Mee Soto', '$4.00'], ['mee_siam', 'Mee Siam', '$4.00'], ['mee_soto', 'Soto Ayam', '$4.50']], { latin: IMP, sub: 'Warung Makcik Siti · Sejak 1987', halal: true }),
  S('malay', 'halal_green', undefined, 'Nasi Padang Minang', '#7b1e1e', '#fff4d6', '#f2b134', 'padang',
    [['nasi_padang', 'Nasi Padang', '$5.00'], ['nasi_padang', 'Rendang Daging', '$3.00'], ['ayam_penyet', 'Ayam Bakar', '$3.00'], ['nasi_lemak', 'Sayur Lodeh', '$1.50']], { latin: GEO, sub: 'Masakan Padang Asli', halal: true }),
  S('malay', 'malay_banner', undefined, 'Satay Ayam · Kambing', '#2a1a0e', '#ffd9a0', '#e8b04a', 'satay',
    [['satay', 'Satay Ayam 10 cucuk', '$8.00'], ['satay', 'Satay Kambing', '$10'], ['satay', 'Ketupat', '$0.80'], ['satay', 'Satay Daging', '$9.00']], { latin: HEI, sub: 'Bakar Arang · Kuah Kacang Istimewa', halal: true }),
  S('malay', 'photo_band', undefined, 'Mee Goreng · Nasi Goreng', '#0f6b3c', '#ffffff', '#ffe082', 'wok',
    [['mee_goreng', 'Mee Goreng', '$4.50'], ['fried_rice', 'Nasi Goreng Kampung', '$5.00'], ['mee_goreng', 'Maggi Goreng', '$4.50'], ['nasi_lemak', 'Telur Dadar', '$1.00']], { latin: COND, sub: 'Kedai Makan Nur · Halal', halal: true }),
  S('malay', 'halal_green', undefined, 'Ayam Penyet Sambal', '#1f6f43', '#fff8e1', '#ff7043', 'grill',
    [['ayam_penyet', 'Ayam Penyet', '$6.00'], ['ayam_penyet', 'Lele Penyet', '$6.50'], ['nasi_padang', 'Tahu Tempe', '$2.00'], ['nasi_lemak', 'Nasi Putih', '$1.00']], { latin: TRE, sub: 'Sambal Terasi Pedas Gila', halal: true }),
  S('malay', 'malay_banner', undefined, 'Roti John · Burger', '#0a3d62', '#ffffff', '#f6b93b', 'grill',
    [['roti_john', 'Roti John Ayam', '$5.00'], ['roti_john', 'Roti John Daging', '$5.50'], ['chicken_chop', 'Burger Ayam', '$4.00'], ['roti_john', 'Roti Bakar', '$2.00']], { latin: IMP, sub: 'Roti Panas · Sos Cili', halal: true }),
  S('malay', 'halal_green', undefined, 'Soto Ayam · Lontong', '#2d6a4f', '#ffffff', '#ffd166', 'soup_pot',
    [['mee_soto', 'Soto Ayam', '$4.50'], ['mee_siam', 'Lontong Sayur', '$4.00'], ['mee_soto', 'Bergedil', '$1.00'], ['mee_rebus', 'Mee Bandung', '$5.00']], { latin: GEO, sub: 'Masakan Jawa · Kuah Panas', halal: true }),
  S('malay', 'photo_band', undefined, 'Nasi Ambeng · Lauk Pauk', '#145a32', '#ffffff', '#f4d03f', 'padang',
    [['nasi_padang', 'Nasi Ambeng', '$6.00'], ['nasi_lemak', 'Sambal Goreng', '$2.00'], ['ayam_penyet', 'Ayam Masak Merah', '$3.00'], ['nasi_padang', 'Begedil', '$1.00']], { latin: FUT, sub: 'Dapur Kampung · Halal', halal: true }),
];

const INDIAN_STALLS: StallDef[] = [
  S('indian', 'indian', undefined, 'Roti Prata · Murtabak', '#c0392b', '#ffffff', '#ffd54f', 'prata',
    [['prata', 'Prata Kosong', '$1.30'], ['prata', 'Prata Telur', '$1.90'], ['murtabak', 'Murtabak Chicken', '$7.00'], ['teh_tarik', 'Teh Tarik', '$1.70']], { latin: FUT, sub: 'பரோட்டா · முர்தபா', subFont: 'tamil', halal: true }),
  S('indian', 'indian_veg', undefined, 'Thosai · Vadai · Idli', '#1e6b3a', '#fffbe6', '#ffcc33', 'thosai',
    [['thosai', 'Masala Thosai', '$3.50'], ['thosai', 'Plain Thosai', '$2.00'], ['chapati', 'Chapati Set', '$3.00'], ['teh_tarik', 'Masala Tea', '$1.80']], { latin: GEO, sub: 'தோசை · வடை · இட்லி', subFont: 'tamil' }),
  S('indian', 'indian', undefined, 'Dum Briyani House', '#5b1a6b', '#fff5d6', '#f5b041', 'biryani',
    [['biryani', 'Chicken Briyani', '$6.50'], ['biryani', 'Mutton Briyani', '$8.00'], ['biryani', 'Fish Briyani', '$7.00'], ['indian_rojak', 'Achar', '$0.50']], { latin: GEO, sub: 'பிரியாணி', subFont: 'tamil', halal: true }),
  S('indian', 'indian', undefined, 'Indian Rojak · Teh Tarik', '#d35400', '#ffffff', '#fff176', 'trays',
    [['indian_rojak', 'Indian Rojak', '$5.00'], ['teh_tarik', 'Teh Tarik', '$1.70'], ['fritters', 'Vadai', '$1.00'], ['kopi', 'Kopi', '$1.50']], { latin: COND, sub: 'இந்திய ரோஜாக் · தேநீர்', subFont: 'tamil', halal: true }),
  S('indian', 'indian', undefined, 'Sup Kambing · Mutton Soup', '#4e342e', '#ffe0b2', '#ffab40', 'soup_pot',
    [['sup_kambing', 'Sup Kambing', '$7.00'], ['sup_kambing', 'Sup Tulang', '$8.00'], ['roti_john', 'French Loaf', '$1.00'], ['teh_tarik', 'Teh Halia', '$1.80']], { latin: HEI, sub: 'ஆட்டு சூப்', subFont: 'tamil', halal: true }),
  S('indian', 'indian_veg', undefined, 'Chapati · Vegetarian Curry', '#8d2a0b', '#fff8e1', '#ffca28', 'prata',
    [['chapati', 'Chapati (2)', '$2.50'], ['thosai', 'Vegetable Curry', '$3.50'], ['chapati', 'Dhal', '$1.00'], ['teh_tarik', 'Teh Tarik', '$1.70']], { latin: GEO, sub: 'சப்பாத்தி · சைவ உணவு', subFont: 'tamil' }),
];

const OTHER_STALLS: StallDef[] = [
  S('drinks', 'drinks', '饮料', 'Kopi · Teh · Drinks', '#1565c0', '#1565c0', '#d84315', 'kopi',
    [['kopi', 'Kopi', '$1.40'], ['teh_tarik', 'Teh', '$1.40'], ['barley', 'Barley', '$1.50'], ['bandung', 'Bandung', '$1.80']], { latin: IMP, sub: 'kopi' }),
  S('drinks', 'drinks', '甘蔗水', 'Sugarcane Juice', '#2e7d32', '#2e7d32', '#827717', 'sugarcane',
    [['sugarcane', 'Sugarcane', '$2.00'], ['lime_juice', 'Lime', '$1.80'], ['coconut', 'Coconut', '$3.50'], ['sugarcane', 'Sugarcane Lemon', '$2.30']], { latin: FUT, sub: 'juice' }),
  S('drinks', 'side_photo', '鲜果汁', 'Fresh Coconut & Fruit Juice', '#00897b', '#ffffff', '#fff176', 'coconut',
    [['coconut', '椰水', '$3.50'], ['lime_juice', '酸柑水', '$1.80'], ['sugarcane', '甘蔗水', '$2.00'], ['bandung', '玫瑰露', '$1.80']], { latin: TRE, sub: 'juice' }),
  S('drinks', 'drinks', '汽水', 'Canned Drinks · Bandung', '#c62828', '#c62828', '#1a237e', 'fridge_drinks',
    [['cans', 'Can Drink', '$1.60'], ['bandung', 'Bandung', '$1.80'], ['lime_juice', 'Lime Juice', '$1.80'], ['barley', 'Barley', '$1.50']], { latin: HEI, sub: 'juice' }),
  S('dessert', 'dessert', '红豆冰 · 煎蕊', 'Ice Kachang · Chendol', '#f8bbd0', '#ad1457', '#6a1b9a', 'shaved_ice',
    [['ice_kachang', 'Ice Kachang', '$2.50'], ['chendol', 'Chendol', '$2.50'], ['ice_kachang', 'Durian Chendol', '$4.00'], ['tau_suan', 'Cheng Tng', '$2.00']], { latin: '"Avenir Next","Trebuchet MS",sans-serif' }),
  S('dessert', 'cn_classic', '豆爽·豆花', 'Tau Suan · Tau Huay', '#fff3e0', '#8d4a00', '#5d4037', 'dessert_pots',
    [['tau_suan', '豆爽', '$1.80'], ['tau_huay', '豆花', '$1.50'], ['tau_suan', '豆爽油条', '$2.30'], ['barley', '豆奶', '$1.50']], { font: 'kai', latin: GEO }),
  S('dessert', 'halal_green', undefined, 'Chendol Melaka', '#33691e', '#ffffff', '#c6a15b', 'shaved_ice',
    [['chendol', 'Chendol Gula Melaka', '$2.80'], ['ice_kachang', 'Ais Batu Campur', '$2.80'], ['chendol', 'Chendol Pulut', '$3.20'], ['tau_suan', 'Bubur Kacang', '$2.00']], { latin: GEO, sub: 'Gula Melaka Asli · Santan Segar', halal: true }),
  S('western', 'western', undefined, 'Chicken Chop', '#111111', '#ffffff', '#ffd54f', 'grill',
    [['chicken_chop', 'Chicken Chop', '$7.50'], ['fish_chips', 'Fish & Chips', '$7.50'], ['spaghetti', 'Spaghetti', '$6.00'], ['chicken_chop', 'Black Pepper Steak', '$11']], { latin: HEI }),
  S('western', 'western', undefined, 'Fish & Chips · Grill', '#111111', '#ffffff', '#ff7043', 'grill',
    [['fish_chips', 'Fish & Chips', '$7.00'], ['chicken_chop', 'Lamb Chop', '$12'], ['spaghetti', 'Carbonara', '$7.00'], ['chicken_chop', 'Mixed Grill', '$13']], { latin: TRE }),
  S('drinks', 'side_photo', '咖椰吐司', 'Kaya Toast · Soft Boiled Eggs', '#5d4037', '#fff8e1', '#ffcc80', 'toast',
    [['kaya_toast', '咖椰吐司', '$2.20'], ['kaya_toast', '半生熟蛋', '$1.80'], ['kopi', '咖啡', '$1.40'], ['teh_tarik', '茶', '$1.40']], { font: 'song', latin: GEO }),
];

/** Closed stalls still show their lightbox signs above the roller shutters. */
const CLOSED_STALLS: StallDef[] = [
  S('chinese', 'cn_classic', '沙爹米粉', 'Satay Bee Hoon', '#6c3483', '#fff', '#f9e79f', 'wok', [['satay', '沙爹米粉', '$5'], ['laksa', '', '']]),
  S('chinese', 'white_box', '炸酱面', 'Zha Jiang Mian', '#283747', '#fff', '#f5b041', 'noodle', [['bak_chor_mee', '炸酱面', '$5'], ['wanton_mee', '', '']]),
  S('malay', 'halal_green', undefined, 'Nasi Briyani Dum', '#1b5e20', '#fff', '#ffd54f', 'biryani', [['biryani', 'Briyani', '$6'], ['nasi_padang', '', '']], { latin: GEO, sub: 'Kambing · Ayam', halal: true }),
  S('chinese', 'cn_red_gold', '海南咖喱饭', 'Hainanese Curry Rice', '#6e2c00', '#f7dc6f', '#f7dc6f', 'trays', [['economic_rice', '', ''], ['braised_duck', '', '']], { font: 'kai' }),
  S('chinese', 'photo_band', '鸭肉粿条', 'Duck Kway Teow', '#1b2631', '#fff', '#e59866', 'noodle', [['braised_duck', '', ''], ['kway_chap', '', ''], ['fish_soup', '', ''], ['wanton_mee', '', '']], { latin: COND }),
  S('indian', 'indian', undefined, 'Nasi Kandar', '#b03a2e', '#fff', '#f9e79f', 'padang', [['nasi_padang', '', ''], ['biryani', '', '']], { latin: FUT, sub: 'நாசி கண்டார்', subFont: 'tamil', halal: true }),
  S('chinese', 'side_photo', '猪杂汤', 'Pig Organ Soup', '#7e5109', '#fff', '#f8c471', 'soup_pot', [['kway_chap', '', ''], ['fish_soup', '', '']], { font: 'song' }),
  S('dessert', 'dessert', '糖水', 'Dessert House', '#d7bde2', '#6c3483', '#1a5276', 'dessert_pots', [['tau_huay', '', ''], ['chendol', '', '']], { latin: TRE }),
  S('chinese', 'cn_classic', '肉骨茶', 'Bak Kut Teh', '#4a235a', '#fff', '#f4d03f', 'soup_pot', [['kway_chap', '', ''], ['porridge', '', '']], { font: 'kai' }),
  S('malay', 'malay_banner', undefined, 'Mee Siam · Lontong', '#145a32', '#fff', '#f7dc6f', 'soup_pot', [['mee_siam', '', ''], ['mee_rebus', '', ''], ['mee_soto', '', '']], { latin: IMP, sub: 'Kuah Asam Manis', halal: true }),
  S('chinese', 'en_modern', '炸鸡饭', 'Hong Kong Roast & Chicken Cutlet', '#17202a', '#fff', '#f39c12', 'chicken', [['roast_meat_rice', '', ''], ['chicken_rice', '', '']], { latin: FUT }),
  S('chinese', 'white_box', '鱼头炉', 'Fish Head Steamboat', '#a93226', '#fff', '#f5cba7', 'soup_pot', [['fish_soup', '', ''], ['fish_soup', '', '']]),
  S('western', 'western', undefined, 'Grill & Pasta', '#111', '#fff', '#5dade2', 'grill', [['spaghetti', '', ''], ['chicken_chop', '', '']], { latin: TRE }),
  S('chinese', 'cn_classic', '云南米线', 'Yunnan Rice Noodle', '#117864', '#fff', '#f9e79f', 'noodle', [['ban_mian', '', ''], ['laksa', '', '']], { font: 'hei' }),
  S('drinks', 'drinks', '饮料', 'Drinks Stall', '#0e6655', '#0e6655', '#b9770e', 'kopi', [['kopi', '', ''], ['barley', '', ''], ['cans', '', '']], { latin: HEI }),
  S('chinese', 'side_photo', '面粉粿', 'Mee Hoon Kueh', '#784212', '#fff', '#f8c471', 'noodle', [['ban_mian', '', ''], ['fish_soup', '', '']], { font: 'kai' }),
  S('chinese', 'cn_red_gold', '烧腊', 'Roast Pork & Char Siew', '#641e16', '#f4d03f', '#f4d03f', 'chicken', [['roast_meat_rice', '', ''], ['wanton_mee', '', '']], { font: 'song' }),
  S('indian', 'indian_veg', undefined, 'Appam · Putu Mayam', '#196f3d', '#fff', '#f7dc6f', 'thosai', [['thosai', '', ''], ['chapati', '', '']], { latin: GEO, sub: 'ஆப்பம் · புட்டு மாயம்', subFont: 'tamil' }),
  S('chinese', 'photo_band', '虾饺烧卖', 'Dim Sum & Pau', '#922b21', '#fff', '#f9e79f', 'steamer', [['chee_cheong_fun', '', ''], ['chwee_kueh', '', ''], ['popiah', '', ''], ['fritters', '', '']], { latin: GEO }),
  S('chinese', 'cn_classic', '炒米粉', 'Economic Bee Hoon', '#a04000', '#fff', '#fdebd0', 'trays', [['mee_goreng', '', ''], ['fritters', '', '']]),
  S('malay', 'halal_green', undefined, 'Ikan Bakar', '#0b5345', '#fff', '#f8c471', 'grill', [['ayam_penyet', '', ''], ['nasi_padang', '', '']], { latin: GEO, sub: 'Sambal Belacan', halal: true }),
];

/** Spread each cuisine evenly through the open-stall sequence so no aisle is single-cuisine. */
function interleaveStalls(groups: StallDef[][]): StallDef[] {
  const keyed: { k: number; d: StallDef }[] = [];
  groups.forEach((grp, gi) => grp.forEach((d, i) => keyed.push({ k: (i + 0.5) / grp.length + gi * 0.0137, d })));
  keyed.sort((a, b) => a.k - b.k);
  return keyed.map((e) => e.d);
}
const OPEN_STALLS = interleaveStalls([CHINESE_STALLS, MALAY_STALLS, INDIAN_STALLS, OTHER_STALLS]);

/** The eight named stalls configured in singaporeWorld keep their names and colours. */
function heroStallDef(h: MaxwellStallConfig): StallDef {
  const parse = (k: DishKind[]): D[] =>
    h.dishes.map((d, i) => {
      const m = d.match(/^(.*?)\s*(\$[\d.]+)\s*$/);
      return [k[i % k.length], (m ? m[1] : d).replace(/\s*[A-Za-z][A-Za-z ]*$/, '') || d, m ? m[2] : ''] as D;
    });
  const base = { bg: h.bgHex, fg: h.textHex, accent: h.accentHex, cn: h.cnTitle, en: h.enTitle };
  switch (h.showcaseKind) {
    case 'poached_chicken':
      return { ...base, cuisine: 'chinese', style: 'cn_classic', props: 'chicken', dishes: parse(['chicken_rice', 'roast_meat_rice', 'economic_rice', 'lime_juice']), accent: '#fff59d' };
    case 'roast_duck':
      return { ...base, cuisine: 'chinese', style: 'cn_red_gold', font: 'kai', props: 'chicken', dishes: parse(['roast_meat_rice', 'wanton_mee', 'roast_meat_rice', 'fish_soup']) };
    case 'kopi_pots':
      return { ...base, cuisine: 'drinks', style: 'side_photo', font: 'song', props: 'kopi', dishes: parse(['kopi', 'teh_tarik', 'kaya_toast', 'kaya_toast']) };
    case 'porridge_pots':
      return { ...base, cuisine: 'chinese', style: 'cn_red_gold', font: 'song', props: 'porridge', dishes: parse(['porridge', 'porridge', 'fritters', 'barley']) };
    case 'wok_noodles':
      return { ...base, cuisine: 'chinese', style: 'photo_band', props: 'wok', dishes: parse(['hokkien_mee', 'laksa', 'carrot_cake_black', 'sugarcane']), latin: COND };
    case 'coconuts':
      return { ...base, cuisine: 'drinks', style: 'drinks', props: 'sugarcane', dishes: parse(['sugarcane', 'coconut', 'lime_juice', 'barley']), latin: FUT, sub: 'juice' };
    default:
      return { ...base, cuisine: 'chinese', style: h.side < 0 ? 'white_box' : 'side_photo', props: 'oyster', dishes: parse(['oyster_cake', 'fritters', 'fritters', 'barley']) };
  }
}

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
  const zincMat = new THREE.MeshStandardMaterial({ map: corrTex, color: '#eceae4', roughness: 0.62, metalness: 0.05, side: THREE.DoubleSide });
  // exterior dressing: cream plaster fascias/gables, dark-grey column plinths
  const creamMat = new THREE.MeshStandardMaterial({ color: '#efe3c6', roughness: 0.78 });
  const plinthMat = new THREE.MeshStandardMaterial({ color: '#4b4a48', roughness: 0.7 });
  const skylightMat = new THREE.MeshStandardMaterial({ color: '#f4fbff', emissive: '#dff1ff', emissiveIntensity: 0.9, transparent: true, opacity: 0.85, side: THREE.DoubleSide });
  const lampBodyMat = new THREE.MeshStandardMaterial({ color: '#ece4cf', roughness: 0.5 });
  const lampGlowMat = new THREE.MeshBasicMaterial({ color: '#fff6dc' });
  const fanWhite = new THREE.MeshStandardMaterial({ color: '#f2f2f0', roughness: 0.45 });
  const blackIron = new THREE.MeshStandardMaterial({ color: '#1c1c1e', roughness: 0.5, metalness: 0.5 });
  // stall fronts: brushed stainless pilasters and fascias (was timber-brown)
  const pilasterMat = new THREE.MeshStandardMaterial({ map: brushedSteelTex(), color: '#e4e7ea', roughness: 0.34, metalness: 0.62 });
  // stall-block end walls: glazed 150 mm tiles at real scale
  const endTile = (w: number) => {
    const t = ceramicWallTex();
    t.repeat.set((w + 0.1) / 0.6, 2.3 / 0.6);
    return new THREE.MeshStandardMaterial({ map: t, color: '#e8d9b8', roughness: 0.3, envMapIntensity: 0.6 });
  };
  const stallCeilMat = new THREE.MeshStandardMaterial({ color: '#c9c6bd', roughness: 0.85, envMapIntensity: 0.5 });
  const wTile = whiteTileTex();
  // decades-old kitchen tiles: slightly yellowed, and the enclosed stall sees little sky
  const stallWallMat = new THREE.MeshStandardMaterial({ map: wTile, color: '#e6e0d3', roughness: 0.45, envMapIntensity: 0.55 });
  const backTileMat = (() => {
    const t = canvasTex(256, 512, (g) => {
      g.fillStyle = '#9c8f78';
      g.fillRect(0, 0, 256, 512);
      const rr = rand(57);
      for (let y = 0; y < 512; y += 32)
        for (let x = 0; x < 256; x += 32) {
          const v = (rr() - 0.5) * 14;
          g.fillStyle = `rgb(${226 + v},${206 + v},${170 + v})`;
          g.fillRect(x + 1.5, y + 1.5, 29, 29);
        }
      const gr = g.createLinearGradient(0, 380, 0, 512);
      gr.addColorStop(0, 'rgba(70,55,40,0)');
      gr.addColorStop(1, 'rgba(70,55,40,0.4)');
      g.fillStyle = gr;
      g.fillRect(0, 380, 256, 132);
      for (let i = 0; i < 25; i++) {
        g.fillStyle = `rgba(80,65,45,${0.05 + rr() * 0.08})`;
        g.fillRect(rr() * 256, 100 + rr() * 300, 2 + rr() * 3, 30 + rr() * 90);
      }
    });
    t.wrapS = THREE.RepeatWrapping;
    t.repeat.set(SLOT_W / 1.2, 1);
    return new THREE.MeshStandardMaterial({ map: t, roughness: 0.35 });
  })();
  const pipeMat = new THREE.MeshStandardMaterial({ color: '#8a8f93', metalness: 0.6, roughness: 0.4 });
  const stainless = new THREE.MeshStandardMaterial({ map: brushedSteelTex(), color: '#eef1f4', metalness: 0.72, roughness: 0.3 });
  const glassMat = new THREE.MeshPhysicalMaterial({ color: '#dff3ff', transparent: true, opacity: 0.16, roughness: 0.05, metalness: 0, transmission: 0 });
  const fridgeMat = new THREE.MeshStandardMaterial({ color: '#f5f5f5', roughness: 0.35 });
  const fridgeGlass = new THREE.MeshStandardMaterial({ color: '#9fd8ff', emissive: '#bfe7ff', emissiveIntensity: 0.35, roughness: 0.1 });
  const crateCols = ['#d63031', '#0984e3', '#fdcb6e', '#00b894'].map((c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.7 }));
  const signFrameMat = new THREE.MeshStandardMaterial({ color: '#2b2b2e', roughness: 0.4, metalness: 0.4 });
  const shTex = shutterTex();
  const shutterMat = new THREE.MeshStandardMaterial({ map: shTex, roughness: 0.55, metalness: 0.45 });
  const tableMat = new THREE.MeshStandardMaterial({ map: tableTopTex(), roughness: 0.42 });
  const tableEdge = new THREE.MeshStandardMaterial({ color: '#6b4426', roughness: 0.5, side: THREE.DoubleSide });
  // Street View interior: the stools are blue / teal plastic throughout
  const stoolYellow = new THREE.MeshStandardMaterial({ color: '#2b93b5', roughness: 0.4 });
  const stoolBlue = new THREE.MeshStandardMaterial({ color: '#2a6fae', roughness: 0.4 });
  const stoolRed = new THREE.MeshStandardMaterial({ color: '#2f9ea0', roughness: 0.4 });
  const plateMat = new THREE.MeshStandardMaterial({ color: '#fbfbfb', roughness: 0.25 });
  const provTable = new THREE.MeshStandardMaterial({ color: '#b9bcc0', roughness: 0.5, metalness: 0.4 });
  const provBlue = new THREE.MeshStandardMaterial({ color: '#2a4fa0', roughness: 0.5 });
  const provBag = new THREE.MeshStandardMaterial({ color: '#e9dcc0', roughness: 0.3, transparent: true, opacity: 0.85 });
  const provCarton = new THREE.MeshStandardMaterial({ color: '#b68a5a', roughness: 0.9 });
  const provCartonW = new THREE.MeshStandardMaterial({ color: '#ece6da', roughness: 0.85 });
  const provJar = new THREE.MeshStandardMaterial({ color: '#d9a35a', roughness: 0.25, transparent: true, opacity: 0.8 });
  const provLidR = new THREE.MeshStandardMaterial({ color: '#c62a22', roughness: 0.4 });
  const provLidG = new THREE.MeshStandardMaterial({ color: '#2e8a3e', roughness: 0.4 });
  const provBack = new THREE.MeshStandardMaterial({ color: '#8a7a62', roughness: 0.8 });
  const trayMat = new THREE.MeshStandardMaterial({ color: '#1f5fa8', roughness: 0.5 });
  const riceMat = new THREE.MeshStandardMaterial({ color: '#f6f0dc', roughness: 0.8 });
  const chickenMat = new THREE.MeshStandardMaterial({ color: '#f1d08a', roughness: 0.5 });
  const duckMat = new THREE.MeshStandardMaterial({ color: '#7e2a12', roughness: 0.35 });
  const wokMat = new THREE.MeshStandardMaterial({ color: '#1a1714', metalness: 0.7, roughness: 0.4 });

  const beige = floorTileTex([186, 150, 112], '#6e5640', 3);
  beige.repeat.set(39.2 / 1.2, (HALL_HALF_LEN * 2) / 1.2);
  const terra = floorTileTex([172, 128, 92], '#634631', 5);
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
      const gm = new THREE.Mesh(new THREE.ShapeGeometry(sh), creamMat);
      (gm.material as THREE.Material).side = THREE.DoubleSide;
      gm.position.set(bx, yb + 0.1, ez);
      mg.add(gm);
      // orange rake trims along both gable edges
      const rake = Math.hypot(halfSpan, RISE + 0.25);
      const ra = Math.atan2(RISE + 0.25, halfSpan);
      for (const sx of [-1, 1]) {
        B.add(orangeSteel, new THREE.BoxGeometry(rake + 0.3, 0.32, 0.16), mat4(bx + (sx * halfSpan) / 2, yb + 0.1 + (RISE + 0.25) / 2 + 0.05, ez + Math.sign(ez) * 0.08, 0, 0, -sx * ra));
      }
      // fascia board
      B.add(creamMat, new THREE.BoxGeometry(halfSpan * 2 + 0.6, 0.85, 0.16), mat4(bx, yb - 0.25, ez + Math.sign(ez) * 0.06));
      B.add(orangeSteel, new THREE.BoxGeometry(halfSpan * 2 + 0.6, 0.12, 0.2), mat4(bx, yb - 0.62, ez + Math.sign(ez) * 0.08));
    }
  }
  // lean-to perimeter walkway roofs
  for (const s of [-1, 1]) {
    const x0 = s * 15.7;
    const x1 = s * 20.4;
    for (let tz = -HALL_HALF_LEN; tz <= HALL_HALF_LEN + 0.01; tz += 6.1) {
      seg(orangeSteel, x0, yb, x1, yb - 0.7, tz, 0.16);
      B.add(orangeSteel, new THREE.BoxGeometry(0.4, EAVE - 0.7, 0.4), mat4(s * 20.1, F + (EAVE - 0.7) / 2, tz));
      B.add(plinthMat, new THREE.BoxGeometry(0.5, 1.05, 0.5), mat4(s * 20.1, F + 0.52, tz));
    }
    const len = Math.hypot(x1 - x0, 0.7) + 0.4;
    const sheet = new THREE.Mesh(new THREE.BoxGeometry(len, 0.04, HALL_HALF_LEN * 2 + 1.2), zincMat);
    sheet.position.set((x0 + x1) / 2, yb - 0.35 + 0.15, 0);
    sheet.rotation.z = s * Math.atan2(0.7, Math.abs(x1 - x0)) * -1 * -1;
    sheet.rotation.z = -s * -Math.atan2(0.7, 4.7);
    sheet.castShadow = true;
    mg.add(sheet);
    B.add(creamMat, new THREE.BoxGeometry(0.2, 0.8, HALL_HALF_LEN * 2 + 1.2), mat4(s * 20.5, yb - 1.0, 0));
    B.add(orangeSteel, new THREE.BoxGeometry(0.24, 0.12, HALL_HALF_LEN * 2 + 1.2), mat4(s * 20.5, yb - 1.36, 0));
  }
  // lean-to ends: cream fascia returns across the walkway ends
  for (const s of [-1, 1]) for (const ez of [-HALL_HALF_LEN - 0.6, HALL_HALF_LEN + 0.6]) {
    B.add(creamMat, new THREE.BoxGeometry(4.9, 0.8, 0.16), mat4(s * 18.05, yb - 1.0, ez));
  }
  buildMaxwellExterior(mg, B, { orangeSteel, creamMat, plinthMat, F, yb, halfLen: HALL_HALF_LEN });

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
      // Street View: the white fans hang over the seating aisles, two abreast
      for (const dx of [-1.4, 1.4]) {
        const fx = Math.sign(bx) * AISLE_CENTER + dx;
        const fzz = fz + (dx > 0 ? 3.05 : 0);
        B.add(fanWhite, new THREE.CylinderGeometry(0.025, 0.025, 1.5, 6), mat4(fx, yb - 0.75, fzz));
        const hub = new THREE.Group();
        hub.position.set(fx, yb - 1.52, fzz);
        hub.add(new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.13, 0.12, 12), fanWhite));
        for (let b = 0; b < 3; b++) {
          const blade = new THREE.Mesh(new THREE.BoxGeometry(0.78, 0.016, 0.16), fanWhite);
          const a = (b * Math.PI * 2) / 3;
          blade.position.set(Math.cos(a) * 0.5, 0, -Math.sin(a) * 0.5);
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
  const menuCache = new Map<StallDef, THREE.MeshBasicMaterial>();
  const menuMat = (d: StallDef, seed: number) => {
    let m = menuCache.get(d);
    if (!m) {
      m = new THREE.MeshBasicMaterial({ map: paintMenuBoard(d, seed), color: '#e8e8e8' });
      menuCache.set(d, m);
    }
    return m;
  };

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
  // flat rectangular lightboxes for the more modern signs
  const rectFaceGeo = new THREE.PlaneGeometry(2.45, 0.82).translate(0, 0.41, 0);
  const rectBodyGeo = new THREE.BoxGeometry(2.58, 0.92, 0.26).translate(0, 0.41, -0.14);
  const ARCH: SignStyle[] = ['cn_classic', 'cn_red_gold', 'side_photo', 'halal_green', 'dessert', 'indian_veg'];

  // ---- prop materials ----
  const pm = (color: string, o: THREE.MeshStandardMaterialParameters = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.55, ...o });
  const M = {
    white: pm('#f7f6f2', { roughness: 0.3 }),
    alu: pm('#c3c7cc', { metalness: 0.85, roughness: 0.3 }),
    wood: pm('#a0703f', { roughness: 0.7 }),
    darkWood: pm('#5a3a20', { roughness: 0.7 }),
    golden: pm('#d99a3a', { roughness: 0.6 }),
    brownMeat: pm('#7a3a16', { roughness: 0.55 }),
    yellowNoodle: pm('#e8c25a', { roughness: 0.7 }),
    whiteNoodle: pm('#efe8d4', { roughness: 0.7 }),
    green: pm('#3f8f2d', { roughness: 0.7 }),
    red: pm('#c0301c', { roughness: 0.5 }),
    orangeSoup: pm('#c8601e', { roughness: 0.25 }),
    brownSoup: pm('#8a4a1e', { roughness: 0.25 }),
    yellowSoup: pm('#d8a83a', { roughness: 0.25 }),
    paleSoup: pm('#ece4cc', { roughness: 0.25 }),
    darkSoup: pm('#4a2810', { roughness: 0.25 }),
    congee: pm('#f2ecdc', { roughness: 0.4 }),
    dough: pm('#f2e6c8', { roughness: 0.6 }),
    prataMat: pm('#e0a850', { roughness: 0.6 }),
    yellowRice: pm('#e8b440', { roughness: 0.7 }),
    canePale: pm('#b8b86a', { roughness: 0.6 }),
    caneGreen: pm('#5a7a2a', { roughness: 0.6 }),
    coconut: pm('#6aa83a', { roughness: 0.6 }),
    paintGreen: pm('#2e7d4f', { roughness: 0.45, metalness: 0.3 }),
    paintRed: pm('#b3261e', { roughness: 0.45, metalness: 0.3 }),
    ice: new THREE.MeshStandardMaterial({ color: '#eef8ff', roughness: 0.1, transparent: true, opacity: 0.8 }),
    copper: pm('#8a4a2a', { metalness: 0.7, roughness: 0.4 }),
    cloth: pm('#b71c1c', { roughness: 0.9 }),
    blackPlate: pm('#202020', { metalness: 0.6, roughness: 0.45 }),
    ember: new THREE.MeshStandardMaterial({ color: '#ff6a1a', emissive: '#ff4a0a', emissiveIntensity: 1.6 }),
    flame: new THREE.MeshStandardMaterial({ color: '#6aa8ff', emissive: '#ff8a2a', emissiveIntensity: 1.2 }),
    oil: pm('#d9a030', { roughness: 0.1, metalness: 0.2 }),
    bamboo: pm('#c9a46a', { roughness: 0.8 }),
    plastic: pm('#e8eef2', { roughness: 0.3, transparent: true, opacity: 0.75 }),
    syrupRed: pm('#c81e3a', { roughness: 0.15 }),
    syrupGreen: pm('#2aa05a', { roughness: 0.15 }),
    syrupBrown: pm('#5a2a10', { roughness: 0.15 }),
  };
  const trayFoodMats = ['#5a2a10', '#d8a83a', '#3f8f2d', '#c0301c', '#e8c46a', '#b8661f', '#f2ead2', '#8a5a24', '#d8502a', '#7a8a2a'].map((c) => pm(c, { roughness: 0.6 }));
  const canCols = ['#d8202a', '#f2c418', '#2a6ad8', '#1a9a4a', '#f07a1a', '#ffffff'].map((c) => pm(c, { metalness: 0.5, roughness: 0.3 }));

  // Glass-front drinks fridge interior (rows of cans and bottles), painted once
  const fridgeInteriorMat = new THREE.MeshBasicMaterial({
    map: canvasTex(128, 256, (g) => {
      g.fillStyle = '#dfefff';
      g.fillRect(0, 0, 128, 256);
      const cols = ['#d8202a', '#f2c418', '#2a6ad8', '#1a9a4a', '#f07a1a', '#ffffff', '#7a2ad8', '#202020'];
      const r = rand(77);
      for (let shelf = 0; shelf < 5; shelf++) {
        const y0 = 34 + shelf * 44;
        for (let i = 0; i < 7; i++) {
          const c = cols[Math.floor(r() * cols.length)];
          const tall = r() < 0.3;
          g.fillStyle = c;
          g.fillRect(6 + i * 17, y0 - (tall ? 34 : 24), 13, tall ? 34 : 24);
          g.fillStyle = 'rgba(255,255,255,0.45)';
          g.fillRect(8 + i * 17, y0 - (tall ? 32 : 22), 3, tall ? 30 : 20);
        }
        g.fillStyle = '#9aa4ad';
        g.fillRect(0, y0, 128, 3);
      }
      g.fillStyle = '#c62828';
      g.fillRect(0, 0, 128, 22);
      g.fillStyle = '#fff';
      g.font = 'bold 15px Arial';
      g.textAlign = 'center';
      g.fillText('ICE COLD', 64, 16);
    }),
  });
  const halalStickerMat = new THREE.MeshBasicMaterial({
    map: canvasTex(128, 128, (g) => drawHalalBadge(g, 64, 64, 60)),
    transparent: true,
    alphaTest: 0.2,
  });

  // ---- steam / smoke puffs (animated by the engine) ----
  const puffGeo = new THREE.SphereGeometry(0.22, 10, 8);
  let puffCount = 0;
  const addPuffs = (at: (x: number, z: number) => { lx: number; lz: number }, x: number, z: number, y: number, n: number, color = '#f5f7fa', scale = 1) => {
    for (let k = 0; k < n; k++) {
      if (puffCount++ > 120) return;
      const sp = at(x + (k - (n - 1) / 2) * 0.28, z);
      const wp = maxwellLocalToWorldXZ(sp.lx, sp.lz);
      const mesh = new THREE.Mesh(puffGeo, new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.25, depthWrite: false }));
      mesh.scale.setScalar(scale);
      const origin = new THREE.Vector3(wp.x, F + y, wp.z);
      mesh.position.copy(origin);
      mg.parent?.add(mesh);
      out.steamParticles.push({ mesh, origin, phase: k * 0.33 + rnd(), speed: 0.8 + rnd() * 0.5 });
    }
  };

  const rnd = rand(2024);
  const slots = maxwellStallSlotCenters();
  const heroAt = new Map<string, MaxwellStallConfig>();
  for (const sc of stallConfigs) heroAt.set(`${sc.side}:${snapMaxwellStallLz(sc.lz).toFixed(2)}`, sc);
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

  // Decide up front which non-hero units are shuttered, so the open stalls get
  // exactly the intended cuisine mix (OPEN_STALLS) and the rest show closed signs.
  const genericKeys: string[] = [];
  for (const row of rows)
    for (const half of [-1, 1])
      for (const c of slots) {
        const lz = half * c;
        const hero = row.heroSide !== undefined ? heroAt.get(`${row.heroSide}:${lz.toFixed(2)}`) : undefined;
        if (!hero) genericKeys.push(`${row.frontX}:${lz.toFixed(2)}`);
      }
  const nClosed = Math.max(0, genericKeys.length - OPEN_STALLS.length);
  const closedKeys = new Set<string>();
  {
    const r = rand(4242);
    const pool = [...genericKeys];
    while (closedKeys.size < nClosed && pool.length) closedKeys.add(pool.splice(Math.floor(r() * pool.length), 1)[0]);
  }
  let openIdx = 0;
  let closedIdx = 0;

  const HEADSCARVES = ['#1f3f6e', '#6a1b4d', '#2e6b45', '#4e342e', '#111111', '#7b5ea7', '#a33b3b'];
  const attireFor = (d: StallDef, female: boolean, r: () => number): Attire => {
    if (d.cuisine === 'malay' || (d.halal && d.cuisine !== 'indian')) {
      return female ? { headscarf: HEADSCARVES[Math.floor(r() * HEADSCARVES.length)], apron: '#f4f1ea' } : r() < 0.5 ? { cap: '#141414' } : { apron: '#2e6b45' };
    }
    if (d.cuisine === 'indian') return female ? { apron: '#7a1f1f' } : r() < 0.5 ? { cap: '#f4f4f4' } : {};
    if (d.cuisine === 'western') return { apron: '#1a1a1a', cap: r() < 0.5 ? '#1a1a1a' : undefined };
    return r() < 0.6 ? { apron: r() < 0.5 ? '#f4f1ea' : '#1f4f8a' } : {};
  };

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
        const unit = hero ? hero.unit : `#01-${String(unitNo).padStart(2, '0')}`;
        unitNo++;
        const key = `${row.frontX}:${lz.toFixed(2)}`;
        const spare = !hero && closedKeys.has(key);
        const def: StallDef = hero ? heroStallDef(hero) : spare ? CLOSED_STALLS[closedIdx++ % CLOSED_STALLS.length] : OPEN_STALLS[openIdx++ % OPEN_STALLS.length];
        // Street View at lunch: nearly every unit trades; of the spare units ~1 in 6 is shuttered
        // and some are provision shops, the rest open with their own menu
        const closed = spare && closedIdx % 6 === 3;
        const provision = spare && (closedIdx % 6 === 1 || closedIdx % 6 === 5);
        const seed = unitNo * 13 + (row.frontX > 0 ? 7 : 0);

        // shell: pilasters, side + back walls, ceiling
        P(new THREE.BoxGeometry(0.32, 3.4, 0.36), pilasterMat, -SLOT_W / 2, 1.7, -0.1);
        P(new THREE.BoxGeometry(0.32, 3.4, 0.36), pilasterMat, SLOT_W / 2, 1.7, -0.1);
        P(new THREE.BoxGeometry(0.08, 3.0, 3.0), stallWallMat, -SLOT_W / 2 + 0.05, 1.5, -1.5);
        P(new THREE.BoxGeometry(0.08, 3.0, 3.0), stallWallMat, SLOT_W / 2 - 0.05, 1.5, -1.5);
        P(new THREE.BoxGeometry(SLOT_W, 3.0, 0.08), stallWallMat, 0, 1.5, -2.95);
        if (Math.abs(row.frontX) > 10) {
          // back of the outer stalls, facing the perimeter corridor (Street View): beige tiles,
          // grime at the base, a water pipe and taps
          const bw = new THREE.PlaneGeometry(SLOT_W, 3.0);
          bw.rotateY(Math.PI);
          P(bw, backTileMat, 0, 1.5, -3.0);
          P(new THREE.CylinderGeometry(0.025, 0.025, SLOT_W, 6).rotateZ(Math.PI / 2), pipeMat, 0, 1.15, -3.05);
          P(new THREE.CylinderGeometry(0.02, 0.02, 0.18, 6), pipeMat, 0.4, 1.05, -3.06);
        }
        P(new THREE.BoxGeometry(SLOT_W, 0.12, 3.0), stallCeilMat, 0, 3.0, -1.5);
        P(new THREE.BoxGeometry(SLOT_W + 0.3, 0.5, 0.2), pilasterMat, 0, 3.25, -0.05);

        // lightbox signboard, tilted slightly toward the aisle
        const arch = def.arch ?? ARCH.includes(def.style);
        const tex = paintStallSign(def, unit, seed);
        const signM = base.clone().multiply(mat4(0, 3.5, 0.28, -0.1, 0, 0));
        const body = new THREE.Mesh(arch ? signBodyGeo : rectBodyGeo, signFrameMat);
        body.applyMatrix4(signM);
        mg.add(body);
        const face = new THREE.Mesh(arch ? signFaceGeo : rectFaceGeo, new THREE.MeshBasicMaterial({ map: tex }));
        face.applyMatrix4(signM.clone().multiply(mat4(0, 0, 0.005)));
        mg.add(face);

        if (provision) {
          // provision / biscuit shop (Street View: Hock Kee Biscuit): the shutter is up and the
          // front is crowded with wire racks of bagged biscuits, plastic jars and cartons
          P(new THREE.BoxGeometry(SLOT_W - 0.4, 0.8, 0.7), provTable, 0, 0.4, 0.05);
          P(new THREE.BoxGeometry(SLOT_W - 0.3, 0.05, 0.78), provBlue, 0, 0.82, 0.05);
          const rr = rand(seed * 7 + 3);
          for (let i = 0; i < 7; i++) {
            const x = -1.1 + i * 0.37;
            P(new THREE.BoxGeometry(0.3, 0.24 + rr() * 0.1, 0.22), provBag, x, 0.97, 0.05 + (rr() - 0.5) * 0.2, 0, (rr() - 0.5) * 0.4, 0);
          }
          for (let i = 0; i < 6; i++) {
            const x = -1.15 + i * 0.46 + rr() * 0.1;
            const h = 0.3 + rr() * 0.3;
            P(new THREE.BoxGeometry(0.42, h, 0.4), rr() < 0.5 ? provCarton : provCartonW, x, h / 2, 0.62 + rr() * 0.15, 0, (rr() - 0.5) * 0.3, 0);
          }
          // tiered wire rack of plastic jars behind the table
          for (let t = 0; t < 4; t++) {
            const y = 1.0 + t * 0.38;
            const z = -0.45 - t * 0.12;
            P(new THREE.BoxGeometry(SLOT_W - 0.6, 0.02, 0.32), stainless, 0, y, z);
            for (let j = 0; j < 7; j++) {
              const x = -1.05 + j * 0.35;
              P(new THREE.CylinderGeometry(0.1, 0.1, 0.24, 10), provJar, x, y + 0.13, z);
              P(new THREE.CylinderGeometry(0.105, 0.105, 0.04, 10), j % 3 === 0 ? provLidG : provLidR, x, y + 0.27, z);
            }
          }
          // bagged goods hanging from a rail under the signboard
          P(new THREE.CylinderGeometry(0.015, 0.015, SLOT_W - 0.4, 6).rotateZ(Math.PI / 2), stainless, 0, 2.75, 0.0);
          for (let j = 0; j < 8; j++) P(new THREE.BoxGeometry(0.22, 0.4 + rr() * 0.15, 0.06), provBag, -1.15 + j * 0.33, 2.45, 0.0, 0, (rr() - 0.5) * 0.5, 0);
          P(new THREE.BoxGeometry(SLOT_W - 0.4, 2.0, 0.05), provBack, 0, 1.4, -2.4);
          for (let t = 0; t < 4; t++) P(new THREE.BoxGeometry(SLOT_W - 0.5, 0.3, 0.4), t % 2 ? provCarton : provBag, 0, 0.6 + t * 0.5, -2.15);
          continue;
        }
        if (closed) {
          const sh = new THREE.Mesh(new THREE.PlaneGeometry(SLOT_W - 0.3, 3.0), shutterMat);
          sh.applyMatrix4(base.clone().multiply(mat4(0, 1.5, -0.12)));
          sh.receiveShadow = true;
          mg.add(sh);
          continue;
        }

        // counter + menu board + back counter
        P(new THREE.BoxGeometry(SLOT_W - 0.4, 0.95, 0.6), stainless, 0, 0.475, -0.45);
        P(new THREE.BoxGeometry(SLOT_W - 0.3, 0.04, 0.7), stainless, 0, 0.97, -0.42);
        const menu = new THREE.Mesh(new THREE.PlaneGeometry(SLOT_W - 0.45, (SLOT_W - 0.45) * (MENU_H / MENU_W)), menuMat(def, seed));
        menu.applyMatrix4(base.clone().multiply(mat4(0, 2.55, -0.25)));
        mg.add(menu);
        const pk = def.props;
        if (pk !== 'fridge_drinks') P(new THREE.BoxGeometry(2.0, 0.9, 0.7), stainless, 0.2, 0.45, -2.5);
        const CT = 0.99; // counter top
        const BT = 0.9; // back counter top
        const wideDisplay = pk === 'padang' || pk === 'trays' || pk === 'rojak' || pk === 'oyster';
        const smallDisplay = !wideDisplay && pk !== 'satay' && pk !== 'prata' && pk !== 'thosai' && pk !== 'shaved_ice' && pk !== 'sugarcane';
        if (wideDisplay) {
          P(new THREE.BoxGeometry(2.3, 0.5, 0.48), glassMat, 0, CT + 0.25, -0.45);
          P(new THREE.BoxGeometry(2.3, 0.03, 0.48), stainless, 0, CT + 0.51, -0.45);
          for (let i = 0; i < 10; i++) {
            const tx = -0.92 + (i % 5) * 0.46;
            const tz = -0.56 + Math.floor(i / 5) * 0.22;
            P(new THREE.BoxGeometry(0.42, 0.05, 0.2), stainless, tx, CT + 0.03, tz);
            const fm = pk === 'rojak' || pk === 'oyster' ? [M.golden, M.brownMeat, M.golden, M.prataMat, M.green][i % 5] : trayFoodMats[(i * 3 + seed) % trayFoodMats.length];
            P(new THREE.BoxGeometry(0.38, 0.045, 0.17), fm, tx, CT + 0.06, tz);
          }
        } else if (smallDisplay) {
          P(new THREE.BoxGeometry(1.2, 0.45, 0.45), glassMat, -0.55, CT + 0.22, -0.45);
        }
        const stackBowls = (x: number, z: number, n = 2) => {
          for (let k = 0; k < n; k++) P(new THREE.CylinderGeometry(0.09, 0.06, 0.2, 12), M.white, x + k * 0.2, CT + 0.1, z);
        };
        const fridge = (x: number, z: number, ry = 0) => {
          P(new THREE.BoxGeometry(0.62, 1.85, 0.6), fridgeMat, x, 0.925, z, 0, ry);
          const fp = new THREE.Mesh(new THREE.PlaneGeometry(0.5, 1.4), fridgeInteriorMat);
          fp.applyMatrix4(base.clone().multiply(mat4(x, 1.05, z, 0, ry)).multiply(mat4(0, 0, 0.305)));
          mg.add(fp);
          P(new THREE.BoxGeometry(0.03, 0.6, 0.03), stainless, x + 0.22, 1.05, z + 0.32, 0, ry);
        };

        switch (pk) {
          case 'wok':
          case 'oyster': {
            P(new THREE.CylinderGeometry(0.34, 0.2, 0.2, 16), wokMat, 0.5, BT + 0.12, -2.45);
            P(new THREE.TorusGeometry(0.16, 0.025, 6, 16), M.flame, 0.5, BT + 0.01, -2.45, Math.PI / 2);
            if (pk === 'oyster') P(new THREE.CylinderGeometry(0.3, 0.3, 0.01, 16), M.oil, 0.5, BT + 0.19, -2.45);
            P(new THREE.CylinderGeometry(0.012, 0.012, 0.6, 5), blackIron, 0.75, BT + 0.35, -2.35, 0.4, 0, -0.6);
            P(new THREE.CylinderGeometry(0.22, 0.22, 0.4, 14), stainless, -0.4, BT + 0.2, -2.45);
            if (smallDisplay) {
              P(new THREE.BoxGeometry(0.35, 0.08, 0.3), M.yellowNoodle, -0.85, CT + 0.05, -0.45);
              P(new THREE.BoxGeometry(0.35, 0.08, 0.3), M.whiteNoodle, -0.45, CT + 0.05, -0.45);
            }
            for (let k = 0; k < 6; k++) P(new THREE.CylinderGeometry(0.12, 0.1, 0.015, 14), M.white, 0.65, CT + 0.01 + k * 0.016, -0.45);
            addPuffs(local, 0.5, -2.45, 1.25, 2);
            break;
          }
          case 'noodle': {
            P(new THREE.BoxGeometry(0.85, 0.3, 0.55), stainless, 0.35, BT + 0.15, -2.5);
            for (let k = 0; k < 3; k++) P(new THREE.CylinderGeometry(0.012, 0.012, 0.5, 5), blackIron, 0.12 + k * 0.22, BT + 0.4, -2.35, 0.6);
            P(new THREE.CylinderGeometry(0.2, 0.2, 0.36, 14), stainless, -0.5, BT + 0.18, -2.45);
            P(new THREE.BoxGeometry(0.4, 0.1, 0.3), M.yellowNoodle, -0.85, CT + 0.05, -0.45);
            for (let k = 0; k < 8; k++) P(new THREE.SphereGeometry(0.035, 8, 6), M.white, -0.45 + (k % 4) * 0.07, CT + 0.04, -0.5 + Math.floor(k / 4) * 0.08);
            stackBowls(0.45, -0.45);
            addPuffs(local, 0.35, -2.45, 1.2, 3);
            break;
          }
          case 'chicken': {
            const duck = /duck|roast|烧|鸭/i.test(def.en + (def.cn ?? ''));
            const m = duck ? duckMat : chickenMat;
            for (let k = 0; k < 4; k++) {
              P(new THREE.SphereGeometry(0.11, 10, 8), m, -0.95 + k * 0.27, CT + 0.63, -0.45, 0, 0, 0.2);
              P(new THREE.CylinderGeometry(0.004, 0.004, 0.3, 4), blackIron, -0.95 + k * 0.27, CT + 0.86, -0.45);
            }
            P(new THREE.BoxGeometry(1.25, 0.04, 0.04), stainless, -0.55, CT + 1.01, -0.45);
            P(new THREE.CylinderGeometry(0.22, 0.22, 0.08, 16), M.wood, 0.55, CT + 0.04, -0.45);
            P(new THREE.BoxGeometry(0.2, 0.01, 0.09), stainless, 0.6, CT + 0.09, -0.42);
            P(new THREE.CylinderGeometry(0.28, 0.28, 0.42, 14), stainless, 0.4, BT + 0.21, -2.45);
            addPuffs(local, 0.4, -2.45, 1.4, 1);
            break;
          }
          case 'porridge':
          case 'soup_pot':
          case 'dessert_pots': {
            const top = pk === 'porridge' ? M.congee : def.dishes[0][0] === 'mee_rebus' ? M.brownSoup : def.dishes[0][0] === 'mee_soto' ? M.yellowSoup : def.dishes[0][0] === 'sup_kambing' || def.dishes[0][0] === 'kway_chap' ? M.darkSoup : def.dishes[0][0] === 'curry_noodle' ? M.orangeSoup : def.dishes[0][0] === 'tau_suan' ? M.yellowSoup : M.paleSoup;
            for (const px of [-0.45, 0.45]) {
              const wooden = pk === 'dessert_pots' && px > 0;
              P(new THREE.CylinderGeometry(0.3, 0.28, 0.5, 16), wooden ? M.darkWood : stainless, px, BT + 0.25, -2.45);
              P(new THREE.CylinderGeometry(0.27, 0.27, 0.01, 16), wooden ? M.congee : top, px, BT + 0.47, -2.45);
            }
            if (smallDisplay) P(new THREE.BoxGeometry(0.4, 0.1, 0.3), pk === 'porridge' ? M.golden : M.yellowNoodle, -0.85, CT + 0.05, -0.45);
            stackBowls(0.4, -0.45);
            addPuffs(local, 0, -2.45, 1.45, 3);
            break;
          }
          case 'popiah': {
            for (let k = 0; k < 2; k++) P(new THREE.CylinderGeometry(0.17, 0.17, 0.07, 16), M.dough, 0.35 + k * 0.4, CT + 0.035, -0.4);
            [M.brownMeat, M.green, M.yellowNoodle, M.red].forEach((mm, k) => P(new THREE.BoxGeometry(0.26, 0.06, 0.18), mm, -0.98 + k * 0.29, CT + 0.03, -0.45));
            P(new THREE.CylinderGeometry(0.2, 0.2, 0.3, 14), stainless, 0.3, BT + 0.15, -2.45);
            break;
          }
          case 'rojak': {
            P(new THREE.CylinderGeometry(0.3, 0.2, 0.14, 18), M.darkWood, 0.5, BT + 0.07, -2.4);
            P(new THREE.CylinderGeometry(0.018, 0.018, 0.4, 6), M.wood, 0.45, BT + 0.25, -2.4, 0.3);
            P(new THREE.BoxGeometry(0.3, 0.3, 0.3), M.darkWood, -0.4, BT + 0.15, -2.5);
            break;
          }
          case 'trays':
          case 'padang': {
            stackBowls(-0.3, -2.4, 3);
            P(new THREE.CylinderGeometry(0.28, 0.28, 0.4, 14), stainless, 0.5, BT + 0.2, -2.45);
            P(new THREE.BoxGeometry(0.5, 0.25, 0.35), M.white, -0.6, BT + 0.125, -2.5); // rice warmer
            addPuffs(local, 0.5, -2.45, 1.4, 1);
            break;
          }
          case 'steamer': {
            for (let k = 0; k < 4; k++) P(new THREE.CylinderGeometry(0.26, 0.26, 0.1, 16), M.bamboo, 0.4, BT + 0.05 + k * 0.105, -2.45);
            P(new THREE.CylinderGeometry(0.26, 0.2, 0.06, 16), M.bamboo, 0.4, BT + 0.47, -2.45);
            for (let k = 0; k < 8; k++) P(new THREE.CylinderGeometry(0.045, 0.04, 0.03, 10), M.white, -0.95 + (k % 4) * 0.13, CT + 0.03, -0.52 + Math.floor(k / 4) * 0.13);
            addPuffs(local, 0.4, -2.45, 1.55, 2);
            break;
          }
          case 'satay': {
            // long charcoal trough on the counter, skewers fanned across it, smoke billowing
            P(new THREE.BoxGeometry(1.7, 0.16, 0.34), blackIron, -0.2, CT + 0.08, -0.45);
            P(new THREE.BoxGeometry(1.6, 0.02, 0.26), M.ember, -0.2, CT + 0.15, -0.45);
            for (let k = 0; k < 18; k++) {
              const sx = -0.98 + k * 0.092;
              P(new THREE.BoxGeometry(0.006, 0.006, 0.42), M.bamboo, sx, CT + 0.19, -0.45);
              P(new THREE.BoxGeometry(0.035, 0.03, 0.16), M.brownMeat, sx, CT + 0.2, -0.47);
            }
            P(new THREE.BoxGeometry(0.03, 0.25, 0.22), M.wood, 0.85, CT + 0.2, -0.45, 0, 0, 0.5); // hand fan
            P(new THREE.BoxGeometry(0.5, 0.08, 0.35), M.white, 0.9, CT + 0.04, -2.45);
            P(new THREE.CylinderGeometry(0.22, 0.22, 0.3, 14), stainless, 0.3, BT + 0.15, -2.45);
            addPuffs(local, -0.2, -0.45, 1.25, 4, '#b9b4ad', 1.25);
            break;
          }
          case 'prata':
          case 'thosai': {
            const tr = pk === 'thosai' ? 0.42 : 0.36;
            P(new THREE.CylinderGeometry(0.3, 0.32, 0.08, 16), stainless, 0.35, CT + 0.04, -0.45);
            P(new THREE.CylinderGeometry(tr, tr, 0.025, 28), blackIron, 0.35, CT + 0.095, -0.45);
            if (pk === 'prata') {
              for (let k = 0; k < 2; k++) P(new THREE.CylinderGeometry(0.12, 0.12, 0.012, 16), M.prataMat, 0.22 + k * 0.25, CT + 0.114, -0.45 + (k - 0.5) * 0.1);
              P(new THREE.BoxGeometry(0.5, 0.04, 0.34), stainless, -0.7, CT + 0.02, -0.45);
              for (let k = 0; k < 10; k++) P(new THREE.SphereGeometry(0.045, 8, 6), M.dough, -0.88 + (k % 5) * 0.09, CT + 0.07, -0.52 + Math.floor(k / 5) * 0.12);
            } else {
              P(new THREE.CylinderGeometry(0.035, 0.035, 0.5, 10), M.golden, 0.35, CT + 0.14, -0.45, 0, 0, Math.PI / 2);
              [M.white, M.orangeSoup, M.red].forEach((mm, k) => {
                P(new THREE.CylinderGeometry(0.09, 0.08, 0.14, 12), stainless, -0.95 + k * 0.22, CT + 0.07, -0.45);
                P(new THREE.CylinderGeometry(0.08, 0.08, 0.01, 12), mm, -0.95 + k * 0.22, CT + 0.14, -0.45);
              });
            }
            // curry pots and teh tarik mugs
            for (const px of [-0.4, 0.3]) {
              P(new THREE.CylinderGeometry(0.22, 0.2, 0.32, 14), stainless, px, BT + 0.16, -2.45);
              P(new THREE.CylinderGeometry(0.2, 0.2, 0.01, 14), M.orangeSoup, px, BT + 0.31, -2.45);
            }
            P(new THREE.CylinderGeometry(0.05, 0.045, 0.13, 10), stainless, 0.95, CT + 0.065, -0.3);
            P(new THREE.CylinderGeometry(0.05, 0.045, 0.13, 10), stainless, 1.05, CT + 0.065, -0.5);
            addPuffs(local, 0, -2.45, 1.3, 2);
            break;
          }
          case 'biryani': {
            P(new THREE.CylinderGeometry(0.4, 0.34, 0.45, 18), M.copper, 0.35, BT + 0.225, -2.45);
            P(new THREE.TorusGeometry(0.38, 0.05, 6, 18), M.cloth, 0.35, BT + 0.45, -2.45, Math.PI / 2);
            P(new THREE.CylinderGeometry(0.36, 0.36, 0.03, 18), M.copper, 0.35, BT + 0.47, -2.45);
            const heap = new THREE.SphereGeometry(0.2, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2);
            heap.scale(1.4, 0.5, 0.8);
            P(heap, M.yellowRice, -0.65, CT + 0.02, -0.45);
            for (let k = 0; k < 5; k++) P(new THREE.SphereGeometry(0.05, 8, 6), M.brownMeat, -0.3 + k * 0.05, CT + 0.04, -0.4 - (k % 2) * 0.08);
            addPuffs(local, 0.35, -2.45, 1.5, 1);
            break;
          }
          case 'kopi':
          case 'toast': {
            for (const px of [-0.5, 0.0]) {
              P(new THREE.CylinderGeometry(0.2, 0.2, 0.55, 16), stainless, px, BT + 0.275, -2.5);
              P(new THREE.BoxGeometry(0.04, 0.04, 0.1), blackIron, px, BT + 0.1, -2.28);
            }
            if (pk === 'toast') {
              P(new THREE.BoxGeometry(0.5, 0.2, 0.3), blackIron, 0.6, BT + 0.1, -2.45);
              P(new THREE.BoxGeometry(0.44, 0.02, 0.26), M.ember, 0.6, BT + 0.21, -2.45);
              for (let k = 0; k < 4; k++) P(new THREE.BoxGeometry(0.1, 0.012, 0.1), M.golden, 0.45 + k * 0.1, BT + 0.23, -2.45);
              for (let k = 0; k < 4; k++) P(new THREE.CylinderGeometry(0.04, 0.04, 0.08, 10), M.caneGreen, -1.0 + k * 0.1, CT + 0.04, -0.6);
            }
            // aluminium kopi pots with long spouts
            for (let k = 0; k < 3; k++) {
              const kx = 0.25 + k * 0.22;
              P(new THREE.CylinderGeometry(0.06, 0.075, 0.26, 12), M.alu, kx, CT + 0.13, -0.5);
              P(new THREE.CylinderGeometry(0.008, 0.014, 0.22, 6), M.alu, kx + 0.07, CT + 0.17, -0.5, 0, 0, -0.9);
              P(new THREE.TorusGeometry(0.05, 0.008, 4, 10, Math.PI), blackIron, kx - 0.07, CT + 0.17, -0.5, 0, Math.PI / 2, Math.PI / 2);
            }
            // upturned cups on saucers, stacked
            for (let k = 0; k < 9; k++) {
              const cx = -1.0 + (k % 3) * 0.12;
              const cz = -0.58 + Math.floor(k / 3) * 0.12;
              P(new THREE.CylinderGeometry(0.055, 0.055, 0.01, 12), M.white, cx, CT + 0.005, cz);
              P(new THREE.CylinderGeometry(0.035, 0.045, 0.06, 10), M.white, cx, CT + 0.04, cz);
            }
            for (let k = 0; k < 2; k++) P(new THREE.CylinderGeometry(0.055, 0.055, 0.12, 12), M.white, -0.55 + k * 0.13, CT + 0.06, -0.4);
            fridge(SLOT_W / 2 - 0.45, -1.4);
            addPuffs(local, -0.25, -2.5, 1.55, 1);
            break;
          }
          case 'sugarcane':
          case 'coconut': {
            if (pk === 'sugarcane') {
              P(new THREE.BoxGeometry(0.5, 0.42, 0.38), M.paintGreen, 0.35, CT + 0.21, -0.45);
              for (let k = 0; k < 2; k++) P(new THREE.CylinderGeometry(0.06, 0.06, 0.4, 12), M.alu, 0.35, CT + 0.34 + k * 0.13, -0.45, 0, 0, Math.PI / 2);
              P(new THREE.TorusGeometry(0.16, 0.025, 6, 16), M.alu, 0.62, CT + 0.3, -0.45, 0, Math.PI / 2);
              for (let k = 0; k < 9; k++) P(new THREE.CylinderGeometry(0.022, 0.022, 1.7, 6), k % 2 ? M.canePale : M.caneGreen, -1.18 + (k % 3) * 0.05, 0.85, -0.95 - Math.floor(k / 3) * 0.05, 0.08, 0, -0.12);
              for (let k = 0; k < 2; k++) P(new THREE.CylinderGeometry(0.045, 0.035, 0.3, 10), M.plastic, -0.4 + k * 0.12, CT + 0.15, -0.4);
            } else {
              for (let k = 0; k < 11; k++) {
                const co = new THREE.SphereGeometry(0.1, 10, 8);
                co.scale(1, 1.15, 1);
                P(co, M.coconut, -0.9 + (k % 5) * 0.2 + (k > 4 ? 0.1 : 0), CT + 0.1 + (k > 4 ? 0.14 : 0), -0.5 + (k % 2) * 0.08);
              }
              P(new THREE.BoxGeometry(0.4, 0.06, 0.3), M.wood, 0.55, CT + 0.03, -0.45);
              P(new THREE.BoxGeometry(0.3, 0.01, 0.06), stainless, 0.55, CT + 0.07, -0.45);
            }
            fridge(SLOT_W / 2 - 0.45, -1.4);
            break;
          }
          case 'fridge_drinks': {
            fridge(-0.7, -2.55);
            fridge(0.0, -2.55);
            fridge(0.7, -2.55);
            for (let k = 0; k < 8; k++) P(new THREE.CylinderGeometry(0.033, 0.033, 0.12, 10), canCols[k % canCols.length], -0.5 + (k % 4) * 0.1, CT + 0.06, -0.62 + Math.floor(k / 4) * 0.1);
            break;
          }
          case 'shaved_ice': {
            P(new THREE.BoxGeometry(0.34, 0.32, 0.32), stainless, 0.45, CT + 0.16, -0.45);
            P(new THREE.BoxGeometry(0.36, 0.14, 0.34), M.paintRed, 0.45, CT + 0.55, -0.45);
            P(new THREE.CylinderGeometry(0.015, 0.015, 0.1, 6), stainless, 0.45, CT + 0.43, -0.45);
            P(new THREE.BoxGeometry(0.2, 0.14, 0.2), M.ice, 0.45, CT + 0.4, -0.45);
            P(new THREE.TorusGeometry(0.12, 0.015, 6, 16), stainless, 0.65, CT + 0.45, -0.45, 0, Math.PI / 2);
            P(new THREE.CylinderGeometry(0.1, 0.07, 0.08, 14), M.white, 0.45, CT + 0.04, -0.3);
            const heap = new THREE.SphereGeometry(0.09, 10, 8, 0, Math.PI * 2, 0, Math.PI / 2);
            P(heap, M.ice, 0.45, CT + 0.08, -0.3);
            [M.syrupRed, M.syrupGreen, M.syrupBrown, M.syrupRed].forEach((mm, k) => P(new THREE.CylinderGeometry(0.035, 0.035, 0.24, 8), mm, -0.1 + k * 0.08, CT + 0.12, -0.62));
            [M.brownMeat, M.yellowNoodle, M.syrupGreen, M.dough, M.syrupRed, M.white].forEach((mm, k) => {
              P(new THREE.CylinderGeometry(0.08, 0.07, 0.1, 12), M.plastic, -0.95 + (k % 3) * 0.18, CT + 0.05, -0.52 + Math.floor(k / 3) * 0.17);
              P(new THREE.CylinderGeometry(0.07, 0.07, 0.01, 12), mm, -0.95 + (k % 3) * 0.18, CT + 0.09, -0.52 + Math.floor(k / 3) * 0.17);
            });
            P(new THREE.BoxGeometry(0.6, 0.5, 0.45), fridgeMat, 0.3, BT + 0.25, -2.45); // ice chest
            fridge(SLOT_W / 2 - 0.45, -1.4);
            break;
          }
          case 'grill': {
            P(new THREE.BoxGeometry(0.95, 0.05, 0.5), M.blackPlate, 0.35, BT + 0.025, -2.45);
            for (let k = 0; k < 3; k++) P(new THREE.BoxGeometry(0.2, 0.025, 0.14), M.brownMeat, 0.1 + k * 0.24, BT + 0.06, -2.45 + (k % 2) * 0.1);
            P(new THREE.BoxGeometry(0.4, 0.3, 0.4), stainless, -0.55, BT + 0.15, -2.45);
            P(new THREE.BoxGeometry(0.32, 0.01, 0.32), M.oil, -0.55, BT + 0.305, -2.45);
            P(new THREE.BoxGeometry(0.2, 0.12, 0.15), stainless, -0.55, BT + 0.38, -2.35, -0.5);
            [M.red, M.brownSoup, M.yellowSoup].forEach((mm, k) => P(new THREE.CylinderGeometry(0.03, 0.035, 0.2, 8), mm, 0.6 + k * 0.08, CT + 0.1, -0.62));
            addPuffs(local, 0.35, -2.45, 1.2, 2, '#d0ccc6');
            break;
          }
        }
        if (def.halal) {
          // green halal certificate sticker on the glass / counter front
          const st = new THREE.Mesh(new THREE.PlaneGeometry(0.2, 0.2), halalStickerMat);
          st.applyMatrix4(base.clone().multiply(mat4(-0.95, 0.72, -0.145)));
          mg.add(st);
          const st2 = new THREE.Mesh(new THREE.PlaneGeometry(0.17, 0.17), halalStickerMat);
          st2.applyMatrix4(base.clone().multiply(mat4(-SLOT_W / 2 + 0.17, 2.0, -0.08)));
          mg.add(st2);
        }
        if (pk !== 'fridge_drinks' && pk !== 'kopi' && pk !== 'toast' && pk !== 'sugarcane' && pk !== 'coconut' && pk !== 'shaved_ice' && (seed % 5) < 3) fridge(SLOT_W / 2 - 0.45, -1.4);
        for (let k = 0; k < 3; k++) {
          P(new THREE.BoxGeometry(0.4, 0.28, 0.3), crateCols[Math.floor(rnd() * crateCols.length)], -SLOT_W / 2 + 0.4, 0.14 + k * 0.29, -1.9);
        }

        if (hero) {
          // cook behind the counter
          const ck = local(0.1, -1.25);
          const w = maxwellLocalToWorldXZ(ck.lx, ck.lz);
          out.hawkerCooks.push({ x: w.x, y: F, z: w.z, heading: MAXWELL_ROT_Y + theta, female: hero.femaleCook, outfit: out.hawkerCooks.length, cuisine: def.cuisine, attire: attireFor(def, hero.femaleCook, rnd) });
          const as = local(-0.85, -1.4);
          const aw = maxwellLocalToWorldXZ(as.lx, as.lz);
          out.hawkerStanding.push({ x: aw.x, y: F, z: aw.z, heading: MAXWELL_ROT_Y + theta, female: !hero.femaleCook, outfit: 40 + out.hawkerStanding.length, talk: true, cuisine: def.cuisine, attire: attireFor(def, !hero.femaleCook, rnd) });
          addPuffs(local, 0.1, -2.4, 1.2, 2);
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
        } else if (workerCount < 30 && rnd() < 0.72) {
          workerCount++;
          const female = rnd() < 0.5;
          const wk = local((rnd() - 0.5) * 1.2, -1.3);
          const ww = maxwellLocalToWorldXZ(wk.lx, wk.lz);
          out.hawkerStanding.push({ x: ww.x, y: F, z: ww.z, heading: MAXWELL_ROT_Y + theta + (rnd() - 0.5) * 0.8, female, outfit: 100 + workerCount, talk: rnd() < 0.5, cuisine: def.cuisine, attire: attireFor(def, female, rnd) });
          if (rnd() < 0.4) {
            const cu = local((rnd() - 0.5) * 1.4, 0.75);
            const cw = maxwellLocalToWorldXZ(cu.lx, cu.lz);
            out.hawkerStanding.push({ x: cw.x, y: F, z: cw.z, heading: MAXWELL_ROT_Y + theta + Math.PI, female: rnd() < 0.5, outfit: 140 + workerCount, talk: false });
          }
        }
      }
    }
  }
  const menuVariants = [...menuCache.values()].filter((_, i) => i % 5 === 0);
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
      const endMat = endTile(w);
      for (const zs of [-1, 1]) {
        for (const z of [zs * endZ, zs * (MX_ROW_START - 0.05)]) {
          const facing = Math.sign(z) || 1;
          // Street View: block ends read as stall fronts, not bare tile: stainless counter with
          // a glass display, warm beige tile above carrying the menu photo panels
          B.add(endMat, new THREE.BoxGeometry(w + 0.1, 2.3, 0.12), mat4(cx, F + 2.25, z));
          B.add(pilasterMat, new THREE.BoxGeometry(w + 0.1, 1.1, 0.5), mat4(cx, F + 0.55, z + facing * 0.2));
          B.add(glassMat, new THREE.BoxGeometry(w - 0.6, 0.42, 0.4), mat4(cx, F + 1.32, z + facing * 0.22));
          B.add(pilasterMat, new THREE.BoxGeometry(w - 0.5, 0.03, 0.44), mat4(cx, F + 1.54, z + facing * 0.22));
          const nPosters = w > 4 ? 3 : 1;
          for (let k = 0; k < nPosters; k++) {
            const px = cx + (nPosters === 3 ? (k - 1) * Math.min(2.4, (w - 0.2) / 3) : 0);
            const pw = nPosters === 3 ? Math.min(2.3, (w - 0.2) / 3 - 0.1) : 2.3;
            B.add(blackIron, new THREE.BoxGeometry(pw, pw * 0.43, 0.05), mat4(px, F + 2.35, z + facing * 0.08));
            const poster = new THREE.Mesh(new THREE.PlaneGeometry(pw - 0.1, pw * 0.43 - 0.1), menuVariants[pi++ % menuVariants.length]);
            poster.position.set(px, F + 2.35, z + facing * 0.115);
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
  // Diners' food: a varied mix of noodle soups, rice plates, nasi lemak on banana
  // leaf, prata with curry, satay, desserts and drinks. Every food surface is a
  // circle textured from one shared atlas, so the lot merges into a few meshes.
  const MEALS: { k: DishKind; v: 'plate' | 'bowl' | 'mound'; w: number; halal?: boolean; chop?: boolean; curry?: boolean }[] = [
    { k: 'chicken_rice', v: 'plate', w: 9 }, { k: 'char_kway_teow', v: 'plate', w: 5, chop: true }, { k: 'wanton_mee', v: 'plate', w: 4, chop: true },
    { k: 'fishball_mee', v: 'plate', w: 3, chop: true }, { k: 'laksa', v: 'bowl', w: 5 }, { k: 'fish_soup', v: 'bowl', w: 4 },
    { k: 'prawn_mee', v: 'bowl', w: 3, chop: true }, { k: 'economic_rice', v: 'plate', w: 5 }, { k: 'hokkien_mee', v: 'plate', w: 3 },
    { k: 'carrot_cake_black', v: 'plate', w: 2 }, { k: 'roast_meat_rice', v: 'plate', w: 3 }, { k: 'porridge', v: 'bowl', w: 3 },
    { k: 'bak_chor_mee', v: 'plate', w: 2, chop: true }, { k: 'popiah', v: 'plate', w: 2 }, { k: 'yong_tau_foo', v: 'bowl', w: 2, chop: true },
    { k: 'nasi_lemak', v: 'plate', w: 6, halal: true }, { k: 'mee_rebus', v: 'bowl', w: 3, halal: true }, { k: 'mee_soto', v: 'bowl', w: 3, halal: true },
    { k: 'nasi_padang', v: 'plate', w: 3, halal: true }, { k: 'satay', v: 'plate', w: 3, halal: true }, { k: 'mee_goreng', v: 'plate', w: 2, halal: true },
    { k: 'prata', v: 'plate', w: 5, halal: true, curry: true }, { k: 'thosai', v: 'plate', w: 2, curry: true }, { k: 'biryani', v: 'plate', w: 3, halal: true },
    { k: 'chicken_chop', v: 'plate', w: 3 }, { k: 'fish_chips', v: 'plate', w: 1 }, { k: 'ice_kachang', v: 'mound', w: 3 },
    { k: 'chendol', v: 'bowl', w: 2 }, { k: 'tau_suan', v: 'bowl', w: 1 }, { k: 'kaya_toast', v: 'plate', w: 1 },
  ];
  const DRINKS: { k: DishKind; w: number }[] = [
    { k: 'kopi', w: 28 }, { k: 'teh_tarik', w: 16 }, { k: 'sugarcane', w: 12 }, { k: 'bandung', w: 8 }, { k: 'lime_juice', w: 8 },
    { k: 'barley', w: 6 }, { k: 'coconut', w: 6 }, { k: 'cans', w: 10 },
  ];
  const atlasKinds = [...new Set<DishKind>(MEALS.map((m) => m.k))];
  const { tex: atlasTex, cols: atlasCols } = paintFoodAtlas(atlasKinds, 128);
  const atlasMat = new THREE.MeshStandardMaterial({ map: atlasTex, roughness: 0.45 });
  const cellOf = new Map(atlasKinds.map((k, i) => [k, i] as const));
  /** Planar top-down UVs into the atlas cell for `kind` (works for discs and mounds). */
  const atlasUV = (geo: THREE.BufferGeometry, kind: DishKind, r: number) => {
    const i = cellOf.get(kind) ?? 0;
    const c = i % atlasCols;
    const rw = Math.floor(i / atlasCols);
    const pos = geo.attributes.position;
    const uv = geo.attributes.uv;
    const k = 0.49;
    for (let j = 0; j < pos.count; j++) {
      uv.setXY(j, (c + 0.5 + (pos.getX(j) / r) * k) / atlasCols, 1 - (rw + 0.5 + (pos.getZ(j) / r) * k) / atlasCols);
    }
    return geo;
  };
  const foodDisc = (kind: DishKind, r: number) => atlasUV(new THREE.CircleGeometry(r, 22).rotateX(-Math.PI / 2), kind, r);
  const pick = <T extends { w: number }>(arr: T[], h: number): T => {
    const tot = arr.reduce((s, a) => s + a.w, 0);
    let x = h * tot;
    for (const a of arr) if ((x -= a.w) <= 0) return a;
    return arr[arr.length - 1];
  };
  const bowlGeo = () =>
    new THREE.LatheGeometry([new THREE.Vector2(0.001, 0), new THREE.Vector2(0.045, 0), new THREE.Vector2(0.05, 0.008), new THREE.Vector2(0.082, 0.035), new THREE.Vector2(0.1, 0.07), new THREE.Vector2(0.097, 0.072)], 18);
  const plateMats = [plateMat, new THREE.MeshStandardMaterial({ color: '#f3efe4', roughness: 0.3 })];
  const bowlMats = [plateMat, new THREE.MeshStandardMaterial({ color: '#f2ead6', roughness: 0.35 }), new THREE.MeshStandardMaterial({ color: '#e9eef2', roughness: 0.3 })];
  const trayMats = {
    halal: new THREE.MeshStandardMaterial({ color: '#2e8b57', roughness: 0.5 }), // green trays: halal crockery return
    other: [trayMat, new THREE.MeshStandardMaterial({ color: '#7a5a3a', roughness: 0.5 }), new THREE.MeshStandardMaterial({ color: '#8a8f96', roughness: 0.5 })],
  };
  const drinkMat: Partial<Record<DishKind, THREE.MeshStandardMaterial>> = {
    kopi: new THREE.MeshStandardMaterial({ color: '#4a2510', roughness: 0.15 }),
    teh_tarik: new THREE.MeshStandardMaterial({ color: '#b98a5a', roughness: 0.4 }),
    sugarcane: new THREE.MeshStandardMaterial({ color: '#c3cf6e', roughness: 0.15, transparent: true, opacity: 0.92 }),
    bandung: new THREE.MeshStandardMaterial({ color: '#f29ab6', roughness: 0.2 }),
    lime_juice: new THREE.MeshStandardMaterial({ color: '#b8dc5a', roughness: 0.15, transparent: true, opacity: 0.9 }),
    barley: new THREE.MeshStandardMaterial({ color: '#e2d6b2', roughness: 0.2, transparent: true, opacity: 0.92 }),
  };
  const glassCup = new THREE.MeshStandardMaterial({ color: '#eaf6ff', roughness: 0.05, transparent: true, opacity: 0.3, depthWrite: false });
  const strawMats = [new THREE.MeshStandardMaterial({ color: '#e8413a' }), new THREE.MeshStandardMaterial({ color: '#2a8ad8' }), new THREE.MeshStandardMaterial({ color: '#f2c12e' })];
  const cutlery = new THREE.MeshStandardMaterial({ color: '#d5d9de', metalness: 0.85, roughness: 0.25 });
  const chopMat = new THREE.MeshStandardMaterial({ color: '#c9a66b', roughness: 0.6 });
  const tissueMats = ['#ffffff', '#f8d7e3', '#d7ecf8', '#fff1c4'].map((c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.8 }));
  const T = F + 0.7625; // table top

  const placeMeal = (x: number, z: number, face: number, hseed: number) => {
    const r = rand(Math.floor(hseed * 1e6) + 11);
    const meal = pick(MEALS, r());
    const spin = r() * Math.PI * 2;
    let y = T;
    if (r() < 0.55) {
      const tm = meal.halal ? trayMats.halal : trayMats.other[Math.floor(r() * 3)];
      B.add(tm, new THREE.BoxGeometry(0.4, 0.018, 0.3), mat4(x, T + 0.009, z, 0, face, 0));
      B.add(tm, new THREE.BoxGeometry(0.4, 0.03, 0.012), mat4(x + Math.sin(face) * 0.0, T + 0.02, z, 0, face, 0).multiply(mat4(0, 0, 0.144)));
      B.add(tm, new THREE.BoxGeometry(0.4, 0.03, 0.012), mat4(x, T + 0.02, z, 0, face, 0).multiply(mat4(0, 0, -0.144)));
      y += 0.018;
    }
    if (meal.v === 'plate') {
      B.add(plateMats[Math.floor(r() * 2)], new THREE.CylinderGeometry(0.125, 0.1, 0.022, 22), mat4(x, y + 0.011, z));
      B.add(atlasMat, foodDisc(meal.k, 0.125), mat4(x, y + 0.0225, z, 0, spin, 0));
      // spoon and fork resting on the rim (chopsticks for noodles)
      const side = mat4(x, y + 0.026, z, 0, face, 0);
      if (meal.chop) {
        for (const o of [-0.012, 0.012]) B.add(chopMat, new THREE.CylinderGeometry(0.004, 0.003, 0.23, 4), side.clone().multiply(mat4(0.15 + o, 0, 0, Math.PI / 2, 0, 0)));
      } else {
        B.add(cutlery, new THREE.BoxGeometry(0.018, 0.004, 0.17), side.clone().multiply(mat4(0.04, 0, 0.02, 0, 0.2, 0)));
        B.add(cutlery, new THREE.BoxGeometry(0.016, 0.004, 0.16), side.clone().multiply(mat4(-0.04, 0, 0.02, 0, -0.2, 0)));
      }
    } else {
      B.add(bowlMats[Math.floor(r() * 3)], bowlGeo(), mat4(x, y, z));
      B.add(atlasMat, foodDisc(meal.k, 0.094), mat4(x, y + 0.066, z, 0, spin, 0));
      if (meal.v === 'mound') {
        const heap = new THREE.SphereGeometry(0.088, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2);
        heap.scale(1, 1.15, 1);
        B.add(atlasMat, atlasUV(heap, meal.k, 0.088), mat4(x, y + 0.066, z, 0, spin, 0));
      }
      // soup spoon
      B.add(meal.halal || meal.k === 'ice_kachang' ? cutlery : plateMat, new THREE.BoxGeometry(0.03, 0.012, 0.12), mat4(x, y + 0.075, z, 0, face + 0.5, 0).multiply(mat4(0.04, 0.0, 0.03, -0.3, 0, 0)));
      if (meal.chop) for (const o of [-0.012, 0.012]) B.add(chopMat, new THREE.CylinderGeometry(0.004, 0.003, 0.23, 4), mat4(x, y + 0.08, z, 0, face, 0).multiply(mat4(o, 0, 0, Math.PI / 2, 0, 0)));
    }
    if (meal.curry) {
      const cx = x + Math.cos(face) * 0.17;
      const cz = z - Math.sin(face) * 0.17;
      const bg = bowlGeo().scale(0.5, 0.6, 0.5);
      B.add(stainless, bg, mat4(cx, y, cz));
      B.add(atlasMat, foodDisc('curry_noodle', 0.047), mat4(cx, y + 0.042, cz));
    }
  };
  const placeDrink = (x: number, z: number, hseed: number) => {
    const r = rand(Math.floor(hseed * 1e6) + 29);
    const d = pick(DRINKS, r());
    const y = T;
    if (d.k === 'kopi' || (d.k === 'teh_tarik' && r() < 0.6)) {
      B.add(plateMat, new THREE.CylinderGeometry(0.065, 0.058, 0.01, 18), mat4(x, y + 0.005, z));
      B.add(plateMat, new THREE.CylinderGeometry(0.043, 0.034, 0.068, 16), mat4(x, y + 0.044, z));
      B.add(drinkMat[d.k]!, new THREE.CircleGeometry(0.039, 16).rotateX(-Math.PI / 2), mat4(x, y + 0.074, z));
      B.add(plateMat, new THREE.TorusGeometry(0.018, 0.005, 5, 10), mat4(x + 0.048, y + 0.048, z));
      B.add(cutlery, new THREE.BoxGeometry(0.009, 0.003, 0.08), mat4(x - 0.02, y + 0.012, z + 0.045, 0, 0.9, 0));
    } else if (d.k === 'coconut') {
      const co = new THREE.SphereGeometry(0.075, 12, 10);
      co.scale(1, 1.1, 1);
      B.add(M.coconut, co, mat4(x, y + 0.08, z));
      B.add(plateMat, new THREE.CircleGeometry(0.03, 12).rotateX(-Math.PI / 2), mat4(x, y + 0.163, z));
      B.add(strawMats[0], new THREE.CylinderGeometry(0.004, 0.004, 0.18, 5), mat4(x + 0.02, y + 0.2, z, 0, 0, -0.3));
    } else if (d.k === 'cans') {
      B.add(canCols[Math.floor(r() * canCols.length)], new THREE.CylinderGeometry(0.033, 0.033, 0.12, 14), mat4(x, y + 0.06, z));
      B.add(M.alu, new THREE.CylinderGeometry(0.03, 0.033, 0.006, 14), mat4(x, y + 0.123, z));
    } else {
      // tall glass: iced teh, sugarcane, bandung (pink), lime, barley
      B.add(drinkMat[d.k]!, new THREE.CylinderGeometry(0.033, 0.028, 0.11, 14), mat4(x, y + 0.057, z));
      B.add(glassCup, new THREE.CylinderGeometry(0.038, 0.032, 0.13, 14, 1, true), mat4(x, y + 0.065, z));
      B.add(strawMats[Math.floor(r() * 3)], new THREE.CylinderGeometry(0.004, 0.004, 0.19, 5), mat4(x + 0.012, y + 0.15, z, 0, 0, -0.18));
    }
  };

  let dinerCount = 0;
  // main aisles (two columns each) plus one row along each perimeter corridor under the eave,
  // where Street View shows green tables and diners right behind the orange columns
  const tableRuns: [number, number[], number, number][] = [
    [-AISLE_CENTER, [-1.6, 1.6], 13, 2.6],
    [AISLE_CENTER, [-1.6, 1.6], 13, 2.6],
    [-17.45, [0], 10, 7.4],
    [17.45, [0], 10, 7.4],
  ];
  for (const [ac, cols, kN, k0] of tableRuns) {
    for (const col of cols) {
      for (let k = 0; k < kN; k++) {
        for (const half of [-1, 1]) {
          const tx = ac + col;
          const tz = half * (k0 + k * 2.5);
          out.maxwellTables.push({ lx: tx, lz: tz });
          B.add(tableMat, new THREE.CylinderGeometry(0.47, 0.47, 0.04, 24), mat4(tx, F + 0.745, tz));
          B.add(tableEdge, new THREE.CylinderGeometry(0.485, 0.485, 0.035, 24, 1, true), mat4(tx, F + 0.745, tz));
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
            // direction from the seat toward the table centre, as a y-rotation
            const face = Math.atan2(-sx, -sz) + Math.PI / 2;
            if (dinerCount < 62 && h < 0.36) {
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
              const px = tx + sx * 0.45;
              const pz = tz + sz * 0.45;
              placeMeal(px, pz, face, h);
              const hd = (h * 7.31) % 1;
              if (hd < 0.75) {
                // drink beside the food, toward the diner's right hand
                const rx = Math.cos(a + Math.PI / 2) * 0.22;
                const rz = Math.sin(a + Math.PI / 2) * 0.22;
                placeDrink(tx + sx * 0.5 + rx, tz + sz * 0.5 + rz, hd);
              }
            } else if (h > 0.36 && h < 0.5) {
              // "chope": a tissue packet reserving the seat, on the table edge or the stool
              const onStool = h < 0.4;
              const cx = onStool ? tx + sx : tx + sx * 0.55;
              const cz = onStool ? tz + sz : tz + sz * 0.55;
              B.add(tissueMats[Math.floor(h * 400) % tissueMats.length], new THREE.BoxGeometry(0.1, 0.028, 0.072), mat4(cx, onStool ? F + 0.504 : T + 0.014, cz, 0, h * 20, 0));
            }
          }
          if (!occupied) {
            const hh = Math.abs(Math.sin(tx * 3.1 + tz * 1.7) * 9973.1) % 1;
            if (hh < 0.3) {
              // left-over crockery waiting for the cleaners
              placeMeal(tx + 0.18, tz - 0.12, hh * 6, hh);
              placeDrink(tx - 0.2, tz + 0.15, hh + 0.5);
            } else if (hh < 0.45) {
              B.add(tissueMats[0], new THREE.BoxGeometry(0.1, 0.028, 0.072), mat4(tx + 0.1, T + 0.014, tz + 0.05, 0, hh * 9, 0));
            }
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
  // (no guard rails along the platform's side edges: Street View shows an open edge with a drain grating)
  B.flush(mg, false);
}

// ------------------------------------------------------------------
// Exterior, from Street View of the real hall: cream square gateways on
// orange columns with dark-grey plinths, globe lamps and the green
// "Maxwell Food Centre" board; striped canvas blinds under the cream eave
// fascia; terracotta walkway tiles; lawn planters with clipped hedges,
// red ixora and Manila palms along the Maxwell Rd side.
// ------------------------------------------------------------------
function buildMaxwellExterior(
  mg: THREE.Group,
  B: Batch,
  m: { orangeSteel: THREE.Material; creamMat: THREE.Material; plinthMat: THREE.Material; F: number; yb: number; halfLen: number }
) {
  const { orangeSteel, creamMat, plinthMat, F, yb, halfLen } = m;
  const r = rand(4242);
  // world-space collider for a square post of half-width h at Maxwell-local (lx, lz)
  const solid = (lx: number, lz: number, h: number) => {
    const w = maxwellLocalToWorldXZ(lx, lz);
    queueStaticCollider(w.x, w.z, h * 1.2, 'maxwellGate');
  };
  // a solid local-axis rectangle, filled with overlapping post colliders
  const solidRect = (x0: number, x1: number, z0: number, z1: number) => {
    for (let x = x0 + 0.4; x <= x1 - 0.4 + 0.01; x += 0.7) for (let z = z0 + 0.4; z <= z1 - 0.4 + 0.01; z += 0.7) solid(x, z, 0.42);
  };

  // ---- striped canvas blinds hanging under the side fascia ----
  {
    const t = canvasTex(256, 64, (g) => {
      for (let x = 0; x < 256; x += 32) {
        g.fillStyle = '#d8c7a0';
        g.fillRect(x, 0, 18, 64);
        g.fillStyle = '#8a6a3e';
        g.fillRect(x + 18, 0, 14, 64);
      }
      g.fillStyle = 'rgba(60,40,20,0.35)';
      g.fillRect(0, 54, 256, 10);
    });
    const awnMat = new THREE.MeshStandardMaterial({ map: t, roughness: 0.9, side: THREE.DoubleSide });
    const top = yb - 1.42;
    const drop = 0.95;
    for (const s of [-1, 1]) {
      // only the odd bay has its blind down (Street View): most of the eave stays open
      const bays: [number, number][] = s < 0 ? [[-halfLen + 3, -halfLen + 7.4], [12.5, 16.9]] : [[-22, -17.6], [24.2, 28.6]];
      for (const [z0, z1] of bays) {
        const L = z1 - z0;
        const g = new THREE.PlaneGeometry(L, drop);
        const uv = g.attributes.uv as THREE.BufferAttribute;
        for (let i = 0; i < uv.count; i++) uv.setX(i, uv.getX(i) * (L / 2.2));
        g.rotateY(Math.PI / 2);
        g.translate(0, -drop / 2, 0);
        g.rotateZ(s * 0.3);
        B.add(awnMat, g, mat4(s * 20.62, top + 0.05, (z0 + z1) / 2));
      }
    }
  }

  // ---- terracotta walkway tiles in the perimeter corridors ----
  {
    const terra = canvasTex(256, 256, (g) => {
      g.fillStyle = '#7a3a28';
      g.fillRect(0, 0, 256, 256);
      const rr = rand(91);
      for (let y = 0; y < 4; y++)
        for (let x = 0; x < 4; x++) {
          const v = rr() * 18 - 9;
          g.fillStyle = `rgb(${172 + v},${82 + v * 0.6},${58 + v * 0.4})`;
          g.fillRect(x * 64 + 2, y * 64 + 2, 60, 60);
        }
    });
    terra.repeat.set(1, 1);
    const tm = new THREE.MeshStandardMaterial({ map: terra, roughness: 0.6, polygonOffset: true, polygonOffsetFactor: -6, polygonOffsetUnits: -6 });
    for (const s of [-1, 1]) {
      const w = 3.7;
      const L = halfLen * 2;
      const g = new THREE.PlaneGeometry(w, L);
      const uv = g.attributes.uv as THREE.BufferAttribute;
      for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * (w / 1.2), uv.getY(i) * (L / 1.2));
      g.rotateX(-Math.PI / 2);
      B.add(tm, g, mat4(s * 17.75, F + 0.012, 0));
    }
  }

  // ---- gateways ----
  // gate board as on Street View: gently arched green board, "Maxwell" in red script over
  // "FOOD CENTRE" in white capitals, no Chinese on the gates
  const signTex = canvasTex(1024, 256, (g) => {
    g.clearRect(0, 0, 1024, 256);
    const board = () => {
      g.beginPath();
      g.moveTo(8, 250);
      g.lineTo(8, 70);
      g.quadraticCurveTo(512, -10, 1016, 70);
      g.lineTo(1016, 250);
      g.closePath();
    };
    board();
    const gr = g.createLinearGradient(0, 0, 0, 256);
    gr.addColorStop(0, '#3f8a4e');
    gr.addColorStop(1, '#2a6a3a');
    g.fillStyle = gr;
    g.fill();
    g.lineWidth = 8;
    g.strokeStyle = '#e9efe4';
    g.stroke();
    // weathering: faint streaks running down from the top edge
    for (let i = 0; i < 40; i++) {
      g.fillStyle = `rgba(20,40,25,${0.04 + Math.random() * 0.05})`;
      g.fillRect(20 + Math.random() * 980, 40, 2 + Math.random() * 4, 80 + Math.random() * 120);
    }
    g.textAlign = 'center';
    g.font = 'italic bold 112px "Snell Roundhand","Brush Script MT","Apple Chancery",cursive';
    g.lineWidth = 6;
    g.strokeStyle = '#f4efe2';
    g.strokeText('Maxwell', 512, 150);
    g.fillStyle = '#d2252b';
    g.fillText('Maxwell', 512, 150);
    g.fillStyle = '#ffffff';
    g.font = 'bold 58px "Helvetica Neue", Arial, sans-serif';
    g.fillText('F O O D   C E N T R E', 512, 228);
  });
  const signMat = new THREE.MeshBasicMaterial({ map: signTex, color: '#e6e6e6', alphaTest: 0.5, side: THREE.DoubleSide });
  const globeMat = new THREE.MeshStandardMaterial({ color: '#fff8e6', emissive: '#ffe6a8', emissiveIntensity: 0.6, roughness: 0.3 });
  const bracketMat = plinthMat;
  // gateway centred at (cx, cz); 'axis' = direction the opening spans (local x or z); 'out' = outward normal sign
  const gateway = (cx: number, cz: number, axis: 'x' | 'z', span: number, y0: number, out: number) => {
    const H = 4.6;
    const at = (u: number, y: number, n: number) => (axis === 'x' ? mat4(cx + u, y, cz + n * out) : mat4(cx + n * out, y, cz + u, 0, Math.PI / 2, 0));
    for (const u of [-span / 2, span / 2]) {
      if (axis === 'x') solid(cx + u, cz, 0.48);
      else solid(cx, cz + u, 0.48);
      B.add(plinthMat, new THREE.BoxGeometry(0.95, 1.35, 0.95), at(u, y0 + 0.675, 0));
      B.add(orangeSteel, new THREE.BoxGeometry(0.78, H - 1.35, 0.78), at(u, y0 + 1.35 + (H - 1.35) / 2, 0));
      B.add(creamMat, new THREE.BoxGeometry(1.02, 0.22, 1.02), at(u, y0 + H - 0.4, 0));
      B.add(creamMat, new THREE.BoxGeometry(0.9, 0.3, 0.9), at(u, y0 + H - 0.15, 0));
      // globe lamp on a short bracket, outward face
      B.add(bracketMat, new THREE.BoxGeometry(0.08, 0.08, 0.45), at(u, y0 + 2.9, 0.62));
      B.add(globeMat, new THREE.SphereGeometry(0.26, 14, 10), at(u, y0 + 2.9, 0.92));
    }
    // lintel with cornice and soffit
    B.add(creamMat, new THREE.BoxGeometry(span + 1.5, 1.15, 1.0), at(0, y0 + H + 0.575, 0));
    B.add(creamMat, new THREE.BoxGeometry(span + 1.8, 0.18, 1.25), at(0, y0 + H + 1.24, 0));
    B.add(orangeSteel, new THREE.BoxGeometry(span + 1.52, 0.1, 1.04), at(0, y0 + H + 0.12, 0));
    // green board standing on the lintel, both faces
    const sw = Math.min(6.2, span + 1.0);
    for (const f of [1, -1]) {
      const pg = new THREE.PlaneGeometry(sw, sw / 4);
      const mm = axis === 'x' ? mat4(cx, y0 + H + 1.33 + sw / 8, cz + out * 0.13 * f, 0, f > 0 === out > 0 ? 0 : Math.PI, 0) : mat4(cx + out * 0.13 * f, y0 + H + 1.33 + sw / 8, cz, 0, f > 0 === out > 0 ? Math.PI / 2 : -Math.PI / 2, 0);
      B.add(signMat, pg, mm);
    }
    B.add(plinthMat, new THREE.BoxGeometry(sw - 0.1, sw / 4 * 0.7, 0.2), at(0, y0 + H + 1.33 + sw / 8 - sw / 4 * 0.14, 0));
  };
  gateway(0, halfLen + 8.6, 'x', 11.6, 0.0, 1); // NW forecourt, at the foot of the main steps
  gateway(24.6, 0, 'z', 5.2, 0.0, 1); // Maxwell Rd side entrance
  // red-brick path from the side gateway out to the Maxwell Rd footpath
  {
    const brick = canvasTex(256, 256, (g) => {
      g.fillStyle = '#6e3b2c';
      g.fillRect(0, 0, 256, 256);
      const rr = rand(17);
      for (let y = 0; y < 8; y++)
        for (let x = 0; x < 4; x++) {
          const v = rr() * 26 - 13;
          g.fillStyle = `rgb(${158 + v},${78 + v * 0.5},${58 + v * 0.4})`;
          g.fillRect(x * 64 + ((y % 2) * 32) + 2, y * 32 + 2, 60, 28);
          g.fillRect(x * 64 + ((y % 2) * 32) - 254, y * 32 + 2, 60, 28);
        }
    });
    const bm = new THREE.MeshStandardMaterial({ map: brick, roughness: 0.85, polygonOffset: true, polygonOffsetFactor: -6, polygonOffsetUnits: -6 });
    const g = new THREE.PlaneGeometry(10.5, 7.0);
    const uv = g.attributes.uv as THREE.BufferAttribute;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * (10.5 / 2.0), uv.getY(i) * (7.0 / 2.0));
    g.rotateX(-Math.PI / 2);
    B.add(bm, g, mat4(28.6, 0.16, 0));
  }
  gateway(0, -halfLen - 1.8, 'x', 6.0, F, -1); // back entrance, on the platform edge

  // ---- lawn planters, hedges, ixora and palms ----
  // lawn: ambientCG Grass004 (CC0) at roughly 1.5 m per repeat, slightly sun-worn
  const grassTex = new THREE.TextureLoader().load('/textures/pbr/civ_grass_diff.jpg');
  grassTex.colorSpace = THREE.SRGBColorSpace;
  grassTex.wrapS = grassTex.wrapT = THREE.RepeatWrapping;
  grassTex.repeat.set(4.5, 20);
  grassTex.anisotropy = 8;
  const grass = new THREE.MeshStandardMaterial({ map: grassTex, color: '#c9d4b0', roughness: 0.95 });
  weatherGrass(grass, 1.6);
  // planter kerbs: granite slab texture, weathered darker than new stone
  const kerbTex = graniteSlabTexture().clone();
  kerbTex.repeat.set(6, 1);
  kerbTex.needsUpdate = true;
  const kerb = new THREE.MeshStandardMaterial({ map: kerbTex, color: '#a7a399', roughness: 0.85 });
  // Manila palms and clipped hedges with red ixora, modelled (foliage.ts): instanced palms with
  // arching pinnate fronds, shrub clumps of real leaf sprays instead of boxes
  const shrubMat = leafCardMaterial('/textures/foliage/shrub_atlas.png');
  const underMat = new THREE.MeshStandardMaterial({ color: '#243a1a', roughness: 1 });
  const palmSpots: [number, number, number][] = [];
  const palm = (x: number, z: number, h: number) => {
    // Manila palms grow in clumps of two or three stems of different heights (Street View)
    solid(x, z, 0.35);
    const n = 2 + Math.floor(r() * 2);
    for (let i = 0; i < n; i++) {
      const a = r() * 6.28, d = i === 0 ? 0 : 0.55 + r() * 0.35;
      palmSpots.push([x + Math.cos(a) * d, z + Math.sin(a) * d, (h / 6.4) * (i === 0 ? 1 : 0.7 + r() * 0.25)]);
    }
  };
  const hedgeRun = (x: number, z0: number, z1: number, wid: number, ixoraSide = 0) => {
    B.add(underMat, new THREE.BoxGeometry(wid * 0.8, 0.35, z1 - z0), mat4(x, 0.5, (z0 + z1) / 2));
    for (let z = z0 + 0.3; z < z1 - 0.2; z += 0.55) {
      for (const o of wid > 0.8 ? [-wid / 4, wid / 4] : [0]) {
        const hh = r();
        B.add(shrubMat, shrubClump(x + o, 0.34, z + (r() - 0.5) * 0.15, 0.4 + hh * 0.08, 0.7 + hh * 0.12, z * 7.1 + o, false), new THREE.Matrix4());
      }
      if (ixoraSide && r() < 0.8) B.add(shrubMat, shrubClump(x + ixoraSide * (wid / 2 + 0.45), 0.34, z, 0.38, 0.55, z * 3.3, true), new THREE.Matrix4());
    }
  };
  const planter = (x0: number, x1: number, z0: number, z1: number, palms: number) => {
    const w = x1 - x0, d = z1 - z0, cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
    B.add(kerb, new THREE.BoxGeometry(w, 0.32, d), mat4(cx, 0.16, cz));
    B.add(grass, new THREE.BoxGeometry(w - 0.3, 0.04, d - 0.3), mat4(cx, 0.33, cz));
    // clipped hedge along the outer edge with red ixora clumps
    const hx = x1 - 0.7;
    hedgeRun(hx, z0 + 0.4, z1 - 0.4, 1.0, -1);
    for (let i = 0; i < palms; i++) palm(x0 + 1.0 + r() * Math.max(0.2, w - 3.2), z0 + ((i + 0.5) / palms) * d + (r() - 0.5) * 1.5, 4.6 + r() * 2.2);
  };
  // Maxwell Rd side (local +x), either side of the side gateway
  planter(23.6, 30.5, -36, -6.5, 4);
  planter(23.6, 30.5, 6.5, 12.5, 1);

  // ---- north-end pavilions (toilet block and kiosk): cream plaster, orange corner
  // pilasters and bargeboards, pale gabled roofs, green "Maxwell" board on the kiosk gable ----
  {
    const roofMat = new THREE.MeshStandardMaterial({ color: '#d9d6cf', roughness: 0.6, side: THREE.DoubleSide });
    const darkMat = new THREE.MeshStandardMaterial({ color: '#3a3430', roughness: 0.8 });
    const pavilion = (x0: number, x1: number, z0: number, z1: number, h: number, sign: boolean) => {
      const w = x1 - x0, d = z1 - z0, cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
      B.add(creamMat, new THREE.BoxGeometry(w, h, d), mat4(cx, h / 2, cz));
      B.add(plinthMat, new THREE.BoxGeometry(w + 0.06, 0.45, d + 0.06), mat4(cx, 0.22, cz));
      for (const px of [x0, x1]) for (const pz of [z0, z1]) B.add(orangeSteel, new THREE.BoxGeometry(0.4, h, 0.4), mat4(px, h / 2, pz));
      // doorways / louvred openings on the long faces
      for (let z = z0 + 1.4; z < z1 - 1.0; z += 2.4) {
        B.add(darkMat, new THREE.BoxGeometry(w + 0.04, 2.2, 1.1), mat4(cx, 1.1 + 0.3, z));
      }
      // gable roof, ridge along local z, wide eaves
      const rise = 1.6, half = w / 2 + 0.7;
      const sl = Math.hypot(half, rise), ang = Math.atan2(rise, half);
      for (const sx of [-1, 1]) {
        B.add(roofMat, new THREE.BoxGeometry(sl, 0.1, d + 1.4), mat4(cx + (sx * half) / 2, h + rise / 2, cz, 0, 0, -sx * ang));
        // orange bargeboards on both gables
        for (const ez of [z0 - 0.7, z1 + 0.7]) B.add(orangeSteel, new THREE.BoxGeometry(sl, 0.28, 0.1), mat4(cx + (sx * half) / 2, h + rise / 2 - 0.1, ez, 0, 0, -sx * ang));
      }
      // cream gable infill
      for (const ez of [z0, z1]) {
        const sh = new THREE.Shape();
        sh.moveTo(-w / 2, 0);
        sh.lineTo(w / 2, 0);
        sh.lineTo(0, rise * (w / 2) / half);
        sh.closePath();
        const g = new THREE.ShapeGeometry(sh);
        B.add(creamMat, g, mat4(cx, h, ez + (ez === z0 ? -0.01 : 0.01), 0, ez === z0 ? Math.PI : 0, 0));
      }
      if (sign) {
        for (const ez of [z0 - 0.05, z1 + 0.05]) {
          const pg = new THREE.PlaneGeometry(2.8, 0.7);
          B.add(signMat, pg, mat4(cx, h + 0.55, ez + (ez < cz ? -0.02 : 0.02), 0, ez < cz ? Math.PI : 0, 0));
        }
      }
      solidRect(x0, x1, z0, z1);
    };
    pavilion(24.2, 29.8, 14.5, 20.5, 3.0, true); // kiosk
    pavilion(24.0, 30.4, 23.0, 33.5, 3.2, false); // toilet block
  }
  // Kadayanallur side (local -x): lawn strip with hedge on the street edge
  {
    const x0 = -27.5, x1 = -20.6;
    B.add(kerb, new THREE.BoxGeometry(x1 - x0, 0.32, 66), mat4((x0 + x1) / 2, 0.16, 0));
    B.add(grass, new THREE.BoxGeometry(x1 - x0 - 0.3, 0.04, 65.7), mat4((x0 + x1) / 2, 0.33, 0));
    hedgeRun(x0 + 0.7, -32.5, 32.5, 1.0);
    for (let z = -30; z <= 30; z += 10) palm(x0 + 3.2 + r(), z + r() * 2, 4.8 + r() * 2);
  }
  addPalms(mg, palmSpots, 0.3, 'maxwellPalms');
}

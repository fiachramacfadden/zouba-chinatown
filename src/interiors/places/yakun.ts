// Ya Kuan Kaya Toast (Maxwell), 297 South Bridge Rd, the corner shophouse at Erskine Rd.
// The name is invented (docs/licensing/NAMES.md). Built from photos of a kaya-toast outlet on this corner
// (REFERENCE.md, Ya Kuan section): an arcaded five-foot way on South Bridge Rd with arches at both ends,
// a white 10 cm tiled shopfront with maroon trim, a picture window onto the kitchen and a glass door by the
// Erskine Rd corner; inside, a long room on wood-look plank tiles, the kitchen and counter at the front
// right with red LED collection-number boards, a tray return, a skylight bay framed in maroon, white tables
// on chrome bases with backless dark timber stools, and exposed white services under maroon beams.
// The Erskine Rd side door is where the game's gable building already had its door.
import { applyWalkinLight, type WalkinLightSpec } from '../walkinLight';
import * as THREE from 'three';
import { YAKUN_RING } from '../../game/cornerFeatures';
import { YK_PORCH, YK_SIDE_DOOR, YK_SIDE_DOOR_H } from './yakunShell';
import type { InteriorFrame, InteriorLayout, Rect } from '../registry';
import type { InteriorDef, InteriorPerson } from '../types';
import { ageSurface, CN_FONT, EN_FONT, fitText, type AtlasRegion, type Builder, type MatSpec, type RoomAtlas } from '../kit';
import {
  ATLAS,
  ATLAS_GLOSS,
  ATLAS_LIT,
  cassetteAC,
  cupSaucer,
  domePendant,
  downlight,
  eggBowl,
  exitSign,
  framedPrint,
  M,
  pedestalTable,
  timberStool,
  toastPlate,
  tray,
} from '../props';

const MAROON = '#7a1f2b';
const W = 4.81; // C-D frontage (OSM outline)
const PORCH = YK_PORCH; // five-foot way
const FT = 0.2; // front wall
const IN0 = PORCH + FT; // inner face of the front wall
const DEPTH = 21;
const H = 4.0;
const WT = 0.12;
const SIDE_DOOR = YK_SIDE_DOOR; // Erskine Rd door (game unit -44.9, 37.2)
const FRONT_DOOR: [number, number] = [0.62, 1.62];
const WELL: [number, number] = [12, 16]; // skylight bay
const WELL_H = 7.0;

/** The frame: origin at the Erskine Rd corner (C), x along the South Bridge Rd front toward D, z inward along Erskine Rd. */
export function yakunFrame(): InteriorFrame {
  const [, B, C] = YAKUN_RING;
  const dx = C[0] - B[0], dz = C[1] - B[1], l = Math.hypot(dx, dz);
  const nx = dx / l, nz = dz / l; // outward normal of the SBR front = along B->C
  return { ox: C[0], oz: C[1], ax: -nz, az: nx, nx, nz, floorY: 0.135 };
}

const TABLE_T = [12.7, 14.5, 16.3, 18.1, 19.9];
const LEFT_TABLE_X = 0.45, LEFT_STOOL_X = 1.06;
const RIGHT_TABLE_X = W - 0.44, RIGHT_STOOL_X = W - 1.05;

function layout(): InteriorLayout {
  const solids: Rect[] = [
    { x0: 1.9, x1: W, z0: IN0, z1: 8.2 }, // kitchen and counter
    { x0: 4.1, x1: W, z0: 8.2, z1: 11.9 }, // tray return and cabinets
    { x0: 1.8, x1: 3.0, z0: 9.4, z1: 10.0, low: true }, // bar table
    // porch: pillars on the street edge and the arch piers
    { x0: 0, x1: 0.55, z0: -0.4, z1: 0.35 },
    { x0: W - 0.55, x1: W, z0: -0.7, z1: 0.35 },
    { x0: 0, x1: 0.22, z0: 0.35, z1: 0.5 },
    { x0: 0, x1: 0.22, z0: 1.86, z1: PORCH },
    // maroon portal posts of the skylight bay
    { x0: 0, x1: 0.42, z0: WELL[0] - 0.25, z1: WELL[0] + 0.2 },
    { x0: W - 0.42, x1: W, z0: WELL[0] - 0.25, z1: WELL[0] + 0.2 },
    { x0: 0, x1: 0.42, z0: WELL[1] - 0.2, z1: WELL[1] + 0.25 },
    { x0: W - 0.42, x1: W, z0: WELL[1] - 0.2, z1: WELL[1] + 0.25 },
  ];
  for (const [x, z] of [[2.1, 9.0], [2.7, 9.0], [2.1, 10.4], [2.7, 10.4]]) solids.push({ x0: x - 0.17, x1: x + 0.17, z0: z - 0.17, z1: z + 0.17, low: true });
  for (const t of TABLE_T) {
    solids.push({ x0: 0, x1: LEFT_TABLE_X + 0.31, z0: t - 0.61, z1: t + 0.61, low: true });
    solids.push({ x0: RIGHT_TABLE_X - 0.31, x1: W, z0: t - 0.61, z1: t + 0.61, low: true });
    for (const dz of [-0.3, 0.3]) {
      solids.push({ x0: LEFT_STOOL_X - 0.16, x1: LEFT_STOOL_X + 0.16, z0: t + dz - 0.16, z1: t + dz + 0.16, low: true });
      solids.push({ x0: RIGHT_STOOL_X - 0.16, x1: RIGHT_STOOL_X + 0.16, z0: t + dz - 0.16, z1: t + dz + 0.16, low: true });
    }
  }
  return {
    width: W,
    depth: DEPTH,
    height: H,
    wallT: WT,
    porch: PORCH,
    frontT: FT,
    doors: [
      { side: 'front', a0: FRONT_DOOR[0], a1: FRONT_DOOR[1], h: 2.35 },
      { side: 'left', a0: SIDE_DOOR[0], a1: SIDE_DOOR[1], h: YK_SIDE_DOOR_H },
    ],
    solids,
  };
}

// ---------------------------------------------------------------- materials

const whiteTile: MatSpec = { pbr: 'tiles', color: '#ffffff', roughness: 0.25, scale: 0.8, envMapIntensity: 0.6 };
const plankFloor: MatSpec = { pbr: 'woodfloor', color: '#fff3e2', bright: 1.45, roughness: 0.4, scale: 1.7, normalScale: 0.4, envMapIntensity: 0.7 };
const kitchenFloor: MatSpec = { pbr: 'tiles', color: '#8e8c86', roughness: 0.7, scale: 1.2 };
const terracotta: MatSpec = { pbr: 'tiles', color: '#b65a3f', roughness: 0.6, scale: 1.6 };
const maroon: MatSpec = { color: MAROON, roughness: 0.55 };
const maroonGloss: MatSpec = { color: MAROON, roughness: 0.3 };
const marbleWall: MatSpec = { color: '#f6f6f3', roughness: 0.32, envMapIntensity: 0.6 };
const ceilingPaint: MatSpec = { color: '#f1f0ec', roughness: 0.85 };
const plasterWhite: MatSpec = { color: '#f4f3ef', roughness: 0.85 };
const pillarWhite: MatSpec = { color: '#efeee8', roughness: 0.88 };
const reeded: MatSpec = { color: '#dfe6e4', roughness: 0.2, transparent: true, opacity: 0.55, noAO: true, castShadow: false };
const skyGlow: MatSpec = { color: '#eef5ff', emissive: '#eaf3ff', emissiveIntensity: 1.6, noAO: true };
const steelTop: MatSpec = { color: '#c9ccce', roughness: 0.3, metalness: 0.8 };
const kitchenWhite: MatSpec = { color: '#f4f4f1', roughness: 0.35 };

// ---------------------------------------------------------------- atlas art

const ROUND = (px: number, w = 700) => `${w} ${px}px "Chalkboard SE","Arial Rounded MT Bold","Trebuchet MS",${EN_FONT}`;

function cloudPath(c: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, bumps: number) {
  // A flat board with scalloped top and bottom edges (Ya Kuan's shopfront sign backing).
  const r = h * 0.18;
  c.beginPath();
  c.moveTo(x + r, y + r);
  for (let i = 0; i < bumps; i++) {
    const x0 = x + r + ((w - 2 * r) * i) / bumps, x1 = x + r + ((w - 2 * r) * (i + 1)) / bumps;
    c.quadraticCurveTo((x0 + x1) / 2, y - r * (0.5 + 0.35 * Math.sin(i * 1.7)), x1, y + r);
  }
  c.quadraticCurveTo(x + w + r * 0.6, y + h / 2, x + w - r, y + h - r);
  for (let i = bumps; i > 0; i--) {
    const x0 = x + r + ((w - 2 * r) * i) / bumps, x1 = x + r + ((w - 2 * r) * (i - 1)) / bumps;
    c.quadraticCurveTo((x0 + x1) / 2, y + h + r * (0.4 + 0.3 * Math.cos(i * 1.3)), x1, y + h - r);
  }
  c.quadraticCurveTo(x - r * 0.6, y + h / 2, x + r, y + r);
  c.closePath();
}

function yakunSign(c: CanvasRenderingContext2D, w: number, h: number) {
  c.clearRect(0, 0, w, h);
  c.fillStyle = '#4a1219';
  cloudPath(c, 26, 30, w - 52, h - 52, 9);
  c.fill();
  c.fillStyle = '#6e1c27';
  cloudPath(c, 20, 20, w - 52, h - 52, 9);
  c.fill();
  c.fillStyle = '#fbf8f2';
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  fitText(c, 'Ya Kuan Kaya Toast', w / 2 - 6, h / 2 - 2, w - 150, (p) => ROUND(p), Math.round(h * 0.5));
}

function sealBox(c: CanvasRenderingContext2D, w: number, h: number) {
  c.fillStyle = '#fbfbf8';
  c.fillRect(0, 0, w, h);
  const s = w * 0.62;
  c.fillStyle = MAROON;
  c.fillRect((w - s) / 2, h * 0.1, s, s);
  c.fillStyle = '#fff';
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.font = `700 ${Math.round(s * 0.4)}px "Kaiti SC","STKaiti","BiauKai",${CN_FONT}`;
  c.fillText('亞', w / 2, h * 0.1 + s * 0.3);
  c.fillText('寬', w / 2, h * 0.1 + s * 0.72);
  c.fillStyle = MAROON;
  fitText(c, 'Ya Kuan Kaya Toast', w / 2, h * 0.1 + s + h * 0.1, w * 0.9, (p) => `600 ${p}px ${EN_FONT}`, Math.round(w * 0.1));
  fitText(c, 'Established Since 1944', w / 2, h * 0.1 + s + h * 0.19, w * 0.9, (p) => `italic 400 ${p}px Georgia,serif`, Math.round(w * 0.07));
}

function menuBoard(c: CanvasRenderingContext2D, w: number, h: number) {
  // The overhead menu lightbox (Far East Square board layout, Maxwell prices from the laminated menu).
  c.fillStyle = '#fbf7ef';
  c.fillRect(0, 0, w, h);
  const colW = w * 0.56;
  c.fillStyle = MAROON;
  c.fillRect(0, 0, w, h * 0.13);
  c.fillStyle = '#fff';
  c.textBaseline = 'middle';
  c.textAlign = 'left';
  c.font = `700 ${Math.round(h * 0.075)}px ${EN_FONT}`;
  c.fillText('Value Set Meals  超值套餐', w * 0.02, h * 0.066);
  c.textAlign = 'right';
  c.fillText('Ya Kuan Beverages  亚宽饮料', w - w * 0.02, h * 0.066);
  c.textAlign = 'left';
  c.fillStyle = '#5a3a2a';
  c.font = `400 ${Math.round(h * 0.038)}px ${EN_FONT}`;
  c.fillText('Set includes 2 Soft-Boiled Eggs & 1 Hot Coffee/Coffee-O/Tea/Tea-O (Reg)', w * 0.02, h * 0.17);
  c.font = `400 ${Math.round(h * 0.036)}px ${CN_FONT}`;
  c.fillText('套餐包括两粒养生鸡蛋和一杯(中杯)热咖啡/咖啡-O/奶茶/奶茶-O', w * 0.02, h * 0.215);
  const sets: [string, string, string, string, string][] = [
    ['A', 'Kaya Toast with Butter Set', '咖椰牛油吐司套餐', '6.3', '3.0'],
    ['B', 'Kaya Toast with Peanut Set', '咖椰花生吐司套餐', '6.3', '3.0'],
    ['C', 'Butter Sugar Toast Set', '牛油糖吐司套餐', '6.3', '3.0'],
    ['D', 'French Toast with Kaya Set', '法式咖椰吐司套餐', '6.3', '3.0'],
    ['E', 'Smoked Cheese French Toast with Kaya Set', '法式咖椰芝士吐司套餐', '6.7', '3.5'],
    ['F', 'Steamed Bread Set (Kaya Butter / Kaya Peanut)', '蒸面包套餐', '6.4', '3.2'],
  ];
  const rowH = (h * 0.74) / sets.length;
  sets.forEach(([k, en, cn, p, alc], i) => {
    const y = h * 0.25 + i * rowH;
    // a toast "photo" swatch
    c.fillStyle = '#e9c48a';
    c.fillRect(w * 0.02, y + rowH * 0.12, rowH * 1.3, rowH * 0.76);
    c.fillStyle = '#c98d48';
    c.fillRect(w * 0.02 + 4, y + rowH * 0.12 + 4, rowH * 1.3 - 8, rowH * 0.2);
    c.fillStyle = '#5b8f3a';
    c.fillRect(w * 0.02 + 4, y + rowH * 0.45, rowH * 1.3 - 8, rowH * 0.06);
    c.fillStyle = MAROON;
    c.beginPath();
    c.arc(w * 0.02 + rowH * 1.55, y + rowH / 2, rowH * 0.22, 0, Math.PI * 2);
    c.fill();
    c.fillStyle = '#fff';
    c.textAlign = 'center';
    c.font = `700 ${Math.round(rowH * 0.3)}px ${EN_FONT}`;
    c.fillText(k, w * 0.02 + rowH * 1.55, y + rowH / 2 + 1);
    c.textAlign = 'left';
    c.fillStyle = '#2b1a14';
    fitText(c, en, w * 0.02 + rowH * 1.9, y + rowH * 0.33, colW - rowH * 3.6, (px) => `600 ${px}px ${EN_FONT}`, Math.round(rowH * 0.27));
    c.fillStyle = '#4a2a1f';
    fitText(c, cn, w * 0.02 + rowH * 1.9, y + rowH * 0.7, colW - rowH * 3.6, (px) => `500 ${px}px ${CN_FONT}`, Math.round(rowH * 0.27));
    c.textAlign = 'right';
    c.fillStyle = MAROON;
    c.font = `700 ${Math.round(rowH * 0.36)}px ${EN_FONT}`;
    c.fillText(`$${p}`, colW - w * 0.01, y + rowH * 0.42);
    c.fillStyle = '#6b5246';
    c.font = `400 ${Math.round(rowH * 0.2)}px ${EN_FONT}`;
    c.fillText(`a la carte $${alc}`, colW - w * 0.01, y + rowH * 0.78);
    c.strokeStyle = 'rgba(122,31,43,0.25)';
    c.beginPath();
    c.moveTo(w * 0.02, y + rowH);
    c.lineTo(colW, y + rowH);
    c.stroke();
  });
  // beverages
  const x0 = colW + w * 0.03;
  const bw = w - x0 - w * 0.02;
  c.fillStyle = '#5a3a2a';
  c.textAlign = 'right';
  c.font = `600 ${Math.round(h * 0.04)}px ${EN_FONT}`;
  c.fillText('Hot / Cold', w - w * 0.02, h * 0.19);
  c.font = `400 ${Math.round(h * 0.035)}px ${CN_FONT}`;
  c.fillText('热饮 / 冷饮 (中杯)', w - w * 0.02, h * 0.235);
  const drinks: [string, string, string, string][] = [
    ['Coffee / Tea', '咖啡 / 奶茶', '2.2', '3.2'],
    ['Coffee-O / Tea-O', '咖啡-O / 茶-O', '2.0', '3.1'],
    ['Coffee-C / Tea-C', '咖啡-C / 奶茶-C', '2.4', '3.4'],
    ['Iced Soya Milk Coffee', '冰豆浆咖啡', '', '4.0'],
    ['Milo', '美禄', '2.6', '3.5'],
    ['Soft-Boiled Eggs (2 eggs)', '养生鸡蛋 (两粒)', '2.2', ''],
  ];
  const dh = (h * 0.72) / drinks.length;
  drinks.forEach(([en, cn, hot, cold], i) => {
    const y = h * 0.27 + i * dh;
    c.textAlign = 'left';
    c.fillStyle = '#2b1a14';
    fitText(c, en, x0, y + dh * 0.32, bw * 0.62, (px) => `600 ${px}px ${EN_FONT}`, Math.round(dh * 0.27));
    c.fillStyle = '#4a2a1f';
    fitText(c, cn, x0, y + dh * 0.7, bw * 0.62, (px) => `500 ${px}px ${CN_FONT}`, Math.round(dh * 0.27));
    c.textAlign = 'right';
    c.fillStyle = MAROON;
    c.font = `700 ${Math.round(dh * 0.33)}px ${EN_FONT}`;
    c.fillText(hot ? `$${hot}` : '-', x0 + bw * 0.8, y + dh * 0.5);
    c.fillText(cold ? `$${cold}` : '-', x0 + bw, y + dh * 0.5);
  });
  ageSurface(c, w, h, 0.05, 3);
}

function ledBoard(c: CanvasRenderingContext2D, w: number, h: number, label: string, big: string, s1: string, s2: string, labelBg: string, labelFg: string) {
  c.fillStyle = '#0d0d0e';
  c.fillRect(0, 0, w, h);
  c.fillStyle = '#1a0605';
  c.fillRect(w * 0.04, h * 0.06, w * 0.92, h * 0.6);
  c.fillStyle = '#ff2b1c';
  c.shadowColor = '#ff3a20';
  c.shadowBlur = 10;
  c.textBaseline = 'middle';
  c.textAlign = 'left';
  c.font = `700 ${Math.round(h * 0.5)}px "DS-Digital","Courier New",monospace`;
  c.fillText(big, w * 0.07, h * 0.37);
  c.font = `700 ${Math.round(h * 0.25)}px "DS-Digital","Courier New",monospace`;
  c.fillText(s1, w * 0.66, h * 0.22);
  c.fillText(s2, w * 0.66, h * 0.51);
  c.shadowBlur = 0;
  c.fillStyle = labelBg;
  c.fillRect(0, h * 0.7, w, h * 0.3);
  c.fillStyle = labelFg;
  c.textAlign = 'center';
  fitText(c, label, w / 2, h * 0.85, w * 0.94, (p) => `700 ${p}px ${CN_FONT}`, Math.round(h * 0.16));
}

function hangingSign(c: CanvasRenderingContext2D, w: number, h: number, en: string, cn: string) {
  c.fillStyle = '#f8f7f3';
  c.fillRect(0, 0, w, h);
  c.fillStyle = MAROON;
  c.fillRect(w * 0.05, h * 0.1, w * 0.9, h * 0.42);
  c.fillStyle = '#fff';
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  fitText(c, en, w / 2, h * 0.31, w * 0.86, (p) => `700 ${p}px ${EN_FONT}`, Math.round(h * 0.26));
  c.fillStyle = '#3a2a24';
  fitText(c, cn, w / 2, h * 0.75, w * 0.86, (p) => `500 ${p}px ${CN_FONT}`, Math.round(h * 0.28));
  c.strokeStyle = '#d9d6cf';
  c.lineWidth = 6;
  c.strokeRect(3, 3, w - 6, h - 6);
}

function exitArt(c: CanvasRenderingContext2D, w: number, h: number) {
  c.fillStyle = '#0c8a4a';
  c.fillRect(0, 0, w, h);
  c.fillStyle = '#ffffff';
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.font = `700 ${Math.round(h * 0.6)}px ${EN_FONT}`;
  c.fillText('◀EXIT', w / 2, h / 2 + 2);
}

function promoPanel(c: CanvasRenderingContext2D, w: number, h: number) {
  c.fillStyle = '#f6efe1';
  c.fillRect(0, 0, w, h);
  c.fillStyle = '#5a3a2a';
  c.textAlign = 'left';
  c.textBaseline = 'middle';
  c.font = `italic 600 ${Math.round(h * 0.09)}px Georgia,serif`;
  c.fillText("Serving you Singapore's", w * 0.04, h * 0.14);
  c.fillText('Traditional Breakfast and Many More.', w * 0.04, h * 0.25);
  c.fillStyle = '#6b5a4c';
  c.font = `400 ${Math.round(h * 0.055)}px ${EN_FONT}`;
  for (let i = 0; i < 5; i++) c.fillRect(w * 0.04, h * (0.36 + i * 0.07), w * (0.25 + (i % 2) * 0.05), h * 0.025);
  // food "photos": toast stack, cup, eggs
  const tx = w * 0.4;
  c.fillStyle = '#e4b778';
  c.fillRect(tx, h * 0.45, w * 0.16, h * 0.18);
  c.fillStyle = '#6d9a42';
  c.fillRect(tx, h * 0.53, w * 0.16, h * 0.03);
  c.fillStyle = '#fff';
  c.beginPath();
  c.ellipse(w * 0.65, h * 0.55, w * 0.05, h * 0.12, 0, 0, Math.PI * 2);
  c.fill();
  c.fillStyle = '#8b5a2b';
  c.fillRect(w * 0.62, h * 0.42, w * 0.06, h * 0.06);
  c.fillStyle = '#e5502e';
  c.fillRect(w * 0.76, h * 0.38, w * 0.08, h * 0.3);
  c.fillStyle = MAROON;
  c.fillRect(w * 0.88, h * 0.1, w * 0.08, w * 0.08);
  ageSurface(c, w, h, 0.05, 7);
}

/** Retro illustrated wall posters (original artwork in the spirit of the shop's vintage posters). */
function poster(c: CanvasRenderingContext2D, w: number, h: number, k: number) {
  const bgs = ['#f3e3c3', '#e9573f', '#2f6b5e', '#f2c14e'];
  const fg = ['#7a1f2b', '#fff4dc', '#fbeed3', '#5a2a1a'];
  c.fillStyle = bgs[k];
  c.fillRect(0, 0, w, h);
  c.fillStyle = fg[k];
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  if (k === 0) {
    c.font = `700 ${Math.round(w * 0.13)}px Georgia,serif`;
    c.fillText('KAYA', w / 2, h * 0.14);
    c.fillText('TOAST', w / 2, h * 0.27);
    c.fillStyle = '#e2b26c';
    c.beginPath();
    c.moveTo(w * 0.2, h * 0.7);
    c.lineTo(w * 0.8, h * 0.7);
    c.lineTo(w * 0.5, h * 0.4);
    c.closePath();
    c.fill();
    c.fillStyle = '#5c8f39';
    c.fillRect(w * 0.27, h * 0.6, w * 0.46, h * 0.03);
    c.fillStyle = '#7a1f2b';
    c.font = `italic 400 ${Math.round(w * 0.07)}px Georgia,serif`;
    c.fillText('since 1944', w / 2, h * 0.86);
  } else if (k === 1) {
    c.font = `700 ${Math.round(w * 0.1)}px ${EN_FONT}`;
    c.fillText('HOW DO YOU', w / 2, h * 0.12);
    c.fillText('LIKE YOUR EGGS?', w / 2, h * 0.22);
    c.fillStyle = '#fff';
    c.beginPath();
    c.ellipse(w * 0.5, h * 0.55, w * 0.3, h * 0.18, 0, 0, Math.PI * 2);
    c.fill();
    c.fillStyle = '#f6b81c';
    c.beginPath();
    c.arc(w * 0.5, h * 0.55, w * 0.12, 0, Math.PI * 2);
    c.fill();
    c.fillStyle = '#fff4dc';
    c.font = `500 ${Math.round(w * 0.07)}px ${EN_FONT}`;
    c.fillText('soy sauce · white pepper', w / 2, h * 0.86);
  } else if (k === 2) {
    c.font = `700 ${Math.round(w * 0.16)}px Georgia,serif`;
    c.fillText('KOPI', w / 2, h * 0.16);
    c.fillStyle = '#fbeed3';
    c.beginPath();
    c.ellipse(w * 0.5, h * 0.68, w * 0.32, h * 0.05, 0, 0, Math.PI * 2);
    c.fill();
    c.fillRect(w * 0.33, h * 0.42, w * 0.34, h * 0.24);
    c.fillStyle = '#6b3d1f';
    c.fillRect(w * 0.35, h * 0.43, w * 0.3, h * 0.03);
    c.fillStyle = '#fbeed3';
    c.font = `500 ${Math.round(w * 0.075)}px ${EN_FONT}`;
    c.fillText('the way you like it', w / 2, h * 0.86);
  } else {
    c.fillStyle = '#7a1f2b';
    c.fillRect(w * 0.3, h * 0.12, w * 0.4, w * 0.4);
    c.fillStyle = '#fff';
    c.font = `700 ${Math.round(w * 0.15)}px "Kaiti SC","STKaiti",${CN_FONT}`;
    c.fillText('亞', w / 2, h * 0.12 + w * 0.12);
    c.fillText('寬', w / 2, h * 0.12 + w * 0.29);
    c.fillStyle = '#5a2a1a';
    c.font = `700 ${Math.round(w * 0.08)}px ${EN_FONT}`;
    c.fillText('Ya Kuan Coffeestall', w / 2, h * 0.62);
    c.font = `400 ${Math.round(w * 0.065)}px ${EN_FONT}`;
    c.fillText('Telok Ayer Basin, 1944', w / 2, h * 0.72);
    c.fillText('Far East Square, 1998', w / 2, h * 0.8);
  }
  ageSurface(c, w, h, 0.12, k + 11);
}

function smallCard(c: CanvasRenderingContext2D, w: number, h: number, l1: string, l2: string, bg: string, fg: string) {
  c.fillStyle = bg;
  c.fillRect(0, 0, w, h);
  c.fillStyle = fg;
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  fitText(c, l1, w / 2, h * 0.35, w * 0.9, (p) => `700 ${p}px ${CN_FONT}`, Math.round(h * 0.28));
  fitText(c, l2, w / 2, h * 0.7, w * 0.9, (p) => `500 ${p}px ${CN_FONT}`, Math.round(h * 0.22));
}

// ---------------------------------------------------------------- build

/** The South Bridge Rd facade line in room space: (0, 0) at the Erskine corner to (W, -0.3) at D. */
const FAC_DZ = -0.3;
const facT = (s: number, off = 0) => (FAC_DZ * s) / W - off;
const FAC_RY = Math.atan2(-FAC_DZ, W); // boxes along the facade
const FAC_OUT = Math.PI + FAC_RY; // panels facing the street

function archWall(b: Builder, mat: MatSpec, x: number, z0: number, z1: number, top: number, open0: number, open1: number, spring: number) {
  // a wall in the (z, y) plane at x, with a round-headed opening
  const shape = new THREE.Shape();
  shape.moveTo(0, 0);
  shape.lineTo(z1 - z0, 0);
  shape.lineTo(z1 - z0, top);
  shape.lineTo(0, top);
  shape.lineTo(0, 0);
  const hole = new THREE.Path();
  const r = (open1 - open0) / 2;
  hole.moveTo(open0 - z0, 0.001);
  hole.lineTo(open1 - z0, 0.001);
  hole.lineTo(open1 - z0, spring);
  hole.absarc(open0 - z0 + r, spring, r, 0, Math.PI, false);
  hole.lineTo(open0 - z0, 0.001);
  shape.holes.push(hole);
  // shape u runs along +z: rotate so local +x of the shape maps to +z
  b.extrude(mat, shape, 0.22, x, 0, z0, -Math.PI / 2);
}

function build(b: Builder, atlas: RoomAtlas) {
  const A = (w: number, h: number, f: (c: CanvasRenderingContext2D, w: number, h: number) => void): AtlasRegion => atlas.paint(w, h, f);
  const R = {
    sign: A(1100, 260, yakunSign),
    seal: A(220, 340, sealBox),
    menu: A(1500, 440, menuBoard),
    ledDrink: A(360, 150, (c, w, h) => ledBoard(c, w, h, 'DRINK COLLECTION 饮料', '525', '526', '528', '#efe6cf', '#3a2a1a')),
    ledFood: A(360, 150, (c, w, h) => ledBoard(c, w, h, 'FOOD COLLECTION 食物', '524', '525', '522', MAROON, '#ffffff')),
    pickup: A(360, 140, (c, w, h) => hangingSign(c, w, h, 'PICK UP HERE', '取餐处')),
    trayRet: A(360, 140, (c, w, h) => hangingSign(c, w, h, 'TRAY RETURN POINT', '回收处')),
    exit: A(200, 72, exitArt),
    promo: A(640, 300, promoPanel),
    posters: [0, 1, 2, 3].map((k) => A(300, 420, (c, w, h) => poster(c, w, h, k))),
    trayCard: A(120, 170, (c, w, h) => smallCard(c, w, h, 'Tray Return', 'Point 回收处', '#f6e7a1', '#7a1f2b')),
    staff: A(260, 80, (c, w, h) => smallCard(c, w, h, 'STAFF ONLY', '员工专用', '#f4f4f1', '#7a1f2b')),
    num: A(140, 60, (c, w, h) => smallCard(c, w, h, '297/297A', '', 'rgba(0,0,0,0)', '#222222')),
  };

  // ---- five-foot way (porch): terracotta tiles, white ceiling with downlights, pillars, arches at both ends
  b.poly(terracotta, [[0, facT(0)], [W, facT(W)], [W, PORCH], [0, PORCH]], 0.015);
  b.poly(ceilingPaint, [[0, facT(0) - 0.02], [W, facT(W) - 0.02], [W, PORCH], [0, PORCH]], 3.7 - 0.13, false);
  for (const x of [1.2, 2.4, 3.6]) downlight(b, x, 3.57, 1.0, null, 0.07);
  b.box(pillarWhite, 0.27, 0, 0.0, 0.54, 3.57, 0.7);
  b.box(pillarWhite, W - 0.27, 0, -0.2, 0.54, 3.57, 0.9);
  archWall(b, pillarWhite, 0.11, 0.35, PORCH, 3.57, 0.5, 1.86, 2.2);
  archWall(b, pillarWhite, W - 0.11, 0.35, PORCH, 3.57, 0.5, 1.86, 2.2);
  // white tile frieze strip where the porch ceiling meets the facade beam
  b.box(pillarWhite, W / 2, 3.3, facT(W / 2, -0.12), W, 0.27, 0.28, FAC_RY);

  // ---- shopfront: white 10 cm tiles, maroon frame, picture window onto the kitchen, glass door
  const z = PORCH; // outer face
  const tileFace = (x0: number, x1: number, y0: number, y1: number) => b.panel(whiteTile, (x0 + x1) / 2, (y0 + y1) / 2, z - 0.001, x1 - x0, y1 - y0, Math.PI);
  tileFace(0.22, FRONT_DOOR[0] - 0.06, 0.12, 3.57);
  tileFace(FRONT_DOOR[1] + 0.06, W - 0.22, 0.12, 1.02);
  tileFace(FRONT_DOOR[1] + 0.06, 2.0, 1.02, 2.62);
  tileFace(4.35, W - 0.22, 1.02, 2.62);
  tileFace(FRONT_DOOR[0] - 0.06, W - 0.22, 2.62, 2.74);
  b.slab(maroon, 0.22, 0, z - 0.04, W - 0.22, 0.12, z); // skirting
  // maroon frame round the window and the door, and the outline of the tiled panel
  const frame = (x0: number, x1: number, y0: number, y1: number, t = 0.06) => {
    b.slab(maroonGloss, x0 - t, y0 - t, z - 0.05, x1 + t, y0, z);
    b.slab(maroonGloss, x0 - t, y1, z - 0.05, x1 + t, y1 + t, z);
    b.slab(maroonGloss, x0 - t, y0, z - 0.05, x0, y1, z);
    b.slab(maroonGloss, x1, y0, z - 0.05, x1 + t, y1, z);
  };
  frame(2.0, 4.35, 1.02, 2.62);
  frame(FRONT_DOOR[0], FRONT_DOOR[1], 0.12, 2.35, 0.07);
  b.slab(maroonGloss, 0.22, 0.12, z - 0.03, 0.28, 3.57, z);
  b.slab(maroonGloss, W - 0.28, 0.12, z - 0.03, W - 0.22, 3.57, z);
  // window: clear above, printed promo panel below; glass in the frame
  b.panel(ATLAS, 3.175, 1.36, z - 0.03, 2.3, 0.62, Math.PI, R.promo);
  b.panel(M.glass, 3.175, 2.0, z - 0.03, 2.35, 1.6, Math.PI);
  b.panel(ATLAS, 2.5, 2.48, z - 0.035, 0.6, 0.18, Math.PI, R.num);
  // reeded glass transom over door and window, behind the sign
  b.panel(reeded, (FRONT_DOOR[0] + W - 0.22) / 2, 3.15, z - 0.02, W - 0.22 - FRONT_DOOR[0] + 0.06, 0.82, Math.PI);
  // door: frameless glass leaf swung open against the inside wall, chrome pull handle
  b.panel({ ...M.glass, side: THREE.DoubleSide }, FRONT_DOOR[0] + 0.03, 1.2, IN0 + 0.5, 0.94, 2.2, Math.PI / 2);
  b.box(M.chrome, FRONT_DOOR[0] + 0.07, 0.75, IN0 + 0.85, 0.02, 0.6, 0.02);
  // threshold strip
  b.slab(M.steel, FRONT_DOOR[0], 0, PORCH - 0.02, FRONT_DOOR[1], 0.012, IN0 + 0.02);
  // door reveals (wall thickness)
  b.slab(whiteTile, FRONT_DOOR[0] - 0.06, 0, PORCH, FRONT_DOOR[0], 2.35, IN0);
  b.slab(whiteTile, FRONT_DOOR[1], 0, PORCH, FRONT_DOOR[1] + 0.06, 2.35, IN0);
  b.slab(whiteTile, FRONT_DOOR[0], 2.35, PORCH, FRONT_DOOR[1], 2.74, IN0);
  b.slab(whiteTile, FRONT_DOOR[1] + 0.06, 0, PORCH, 2.0, 3.57, IN0);
  b.slab(whiteTile, 4.35, 0, PORCH, W - 0.22, 3.57, IN0);
  b.slab(whiteTile, 2.0, 0, PORCH, 4.35, 1.02, IN0);
  b.slab(whiteTile, 2.0, 2.62, PORCH, 4.35, 3.57, IN0);
  // shop sign: scalloped maroon board with white letters, over the transom
  b.panel({ ...ATLAS, alphaTest: 0.5, emissive: '#ffffff', emissiveIntensity: 0.18 }, 2.65, 3.08, z - 0.09, 3.2, 0.76, Math.PI, R.sign);
  // 亞寬 seal lightbox on the corner pier
  b.box(M.whitePaint, 0.42, 2.75, z - 0.08, 0.36, 0.56, 0.12, 0);
  b.panel(ATLAS_LIT, 0.42, 3.03, z - 0.141, 0.33, 0.51, Math.PI, R.seal);
  // red letterbox "297"
  b.box({ color: '#9b1c22', roughness: 0.45 }, 4.62 - 0.2, 1.15, z - 0.1, 0.32, 0.4, 0.14);
  b.box({ color: '#6f1418', roughness: 0.5 }, 4.62 - 0.2, 1.48, z - 0.175, 0.26, 0.02, 0.02);
  // queue stanchion with a red belt on the five-foot way
  b.cyl(M.chrome, 0.85, 0, 0.6, 0.16, 0.16, 0.03, 20);
  b.cyl(M.chrome, 0.85, 0.03, 0.6, 0.03, 0.03, 0.93, 10);
  b.box({ color: '#c4161c', roughness: 0.6 }, 0.85, 0.86, 1.3, 0.012, 0.05, 1.4);

  // ---- upper facade on South Bridge Rd: cornice, the big sign over the awning, two shuttered windows
  b.box(pillarWhite, W / 2, 4.05, facT(W / 2, 0.16), W + 0.1, 0.18, 0.32, FAC_RY);
  b.box(pillarWhite, W / 2, 4.23, facT(W / 2, 0.1), W + 0.05, 0.08, 0.2, FAC_RY);
  {
    const sx = W / 2, sz = facT(sx, 0.07);
    b.panel({ ...ATLAS, alphaTest: 0.5, emissive: '#ffffff', emissiveIntensity: 0.12 }, sx, 4.75, sz, 3.9, 0.92, FAC_OUT, R.sign);
  }
  // maroon fabric awning on the beam, sloping out over the footpath
  {
    const ax = W / 2, aw = W + 0.1;
    const g = new THREE.PlaneGeometry(aw, 1.05, 1, 1);
    g.rotateX(-Math.PI / 2 + 0.62);
    g.rotateY(FAC_OUT);
    g.translate(ax, 3.62, facT(ax, 0.42));
    b.geo({ color: '#7d1d2c', roughness: 0.85, side: THREE.DoubleSide }, g);
    b.box({ color: '#6a1724', roughness: 0.85 }, ax, 3.2, facT(ax, 0.85), aw, 0.22, 0.02, FAC_RY);
    b.box({ color: '#dcdcd8', roughness: 0.5, metalness: 0.4 }, ax, 3.98, facT(ax, 0.03), aw, 0.08, 0.12, FAC_RY);
  }
  for (const wx of [1.25, 3.55]) {
    const wz = facT(wx, 0.04);
    b.box({ color: '#5e6467', roughness: 0.6 }, wx, 5.45, wz + 0.02, 1.3, 2.0, 0.06, FAC_RY);
    for (const dx of [-0.32, 0.32]) {
      b.box({ color: '#f1f0ea', roughness: 0.6 }, wx + dx, 5.5, facT(wx + dx, 0.06), 0.6, 1.9, 0.04, FAC_RY);
      for (let k = 0; k < 9; k++) b.box({ color: '#d9d8d1', roughness: 0.7 }, wx + dx, 5.65 + k * 0.17, facT(wx + dx, 0.085), 0.52, 0.03, 0.02, FAC_RY);
    }
    b.box(pillarWhite, wx, 5.38, facT(wx, 0.08), 1.5, 0.08, 0.14, FAC_RY);
    b.box(pillarWhite, wx, 7.5, facT(wx, 0.08), 1.5, 0.12, 0.16, FAC_RY);
  }

  // ---- room shell
  b.floor(plankFloor, WT, IN0, 1.95, 7.6, 0.015);
  b.floor(plankFloor, WT, 7.6, W - WT, DEPTH - WT, 0.015);
  b.floor(kitchenFloor, 1.95, IN0, W - WT, 7.6, 0.015);
  // ceiling with the skylight well open
  b.floor(ceilingPaint, 0, IN0, W, WELL[0], H, false);
  b.floor(ceilingPaint, 0, WELL[1], W, DEPTH, H, false);
  // left (Erskine Rd) wall: white plaster, door gap
  const leftWall = (z0: number, z1: number, y0: number, y1: number) => b.wall(plasterWhite, WT, z0, WT, z1, y0, y1, [1, 0]);
  leftWall(IN0, SIDE_DOOR[0], 0, H);
  leftWall(SIDE_DOOR[1], DEPTH, 0, H);
  leftWall(SIDE_DOOR[0], SIDE_DOOR[1], 2.45, H);
  b.slab(plasterWhite, 0, 0, SIDE_DOOR[0] - 0.05, WT, 2.5, SIDE_DOOR[0]);
  b.slab(plasterWhite, 0, 0, SIDE_DOOR[1], WT, 2.5, SIDE_DOOR[1] + 0.05);
  b.slab(plasterWhite, 0, 2.45, SIDE_DOOR[0], WT, 2.55, SIDE_DOOR[1]);
  // side door: glass leaf open against the wall, maroon frame
  b.slab(maroonGloss, WT, 0, SIDE_DOOR[0] - 0.05, WT + 0.03, 2.5, SIDE_DOOR[0]);
  b.slab(maroonGloss, WT, 0, SIDE_DOOR[1], WT + 0.03, 2.5, SIDE_DOOR[1] + 0.05);
  b.slab(maroonGloss, WT, 2.45, SIDE_DOOR[0] - 0.05, WT + 0.03, 2.52, SIDE_DOOR[1] + 0.05);
  b.panel({ ...M.glass, side: THREE.DoubleSide }, WT + 0.6, 1.2, SIDE_DOOR[1] + 0.02, 1.2, 2.3, 0);
  b.slab(M.steel, 0, 0, SIDE_DOOR[0], WT + 0.05, 0.012, SIDE_DOOR[1]);
  // right (party) wall: white tiles by the kitchen, marble-look panels in the dining room, maroon pinstripe
  b.wall(whiteTile, W - WT, IN0, W - WT, 8.2, 0, H, [-1, 0]);
  b.wall(marbleWall, W - WT, 8.2, W - WT, DEPTH, 0, H, [-1, 0]);
  b.slab(maroonGloss, W - WT - 0.02, 1.14, 11.9, W - WT, 1.18, DEPTH - WT);
  // back wall with the door to the back of house
  b.wall(plasterWhite, 0, DEPTH - WT, W, DEPTH - WT, 0, H, [0, -1]);
  b.slab({ color: '#ebe9e3', roughness: 0.5 }, 3.3, 0, DEPTH - WT - 0.04, 4.2, 2.15, DEPTH - WT);
  b.box(M.chrome, 3.4, 1.0, DEPTH - WT - 0.07, 0.03, 0.03, 0.25);
  b.panel(ATLAS, 3.75, 1.75, DEPTH - WT - 0.045, 0.5, 0.15, Math.PI, R.staff);
  // inner face of the front wall (seen from the corridor)
  b.wall(whiteTile, 0, IN0, FRONT_DOOR[0], IN0, 0, H, [0, 1]);
  b.wall(whiteTile, FRONT_DOOR[0], IN0, FRONT_DOOR[1], IN0, 2.35, H, [0, 1]);
  b.wall(whiteTile, FRONT_DOOR[1], IN0, 2.0, IN0, 0, H, [0, 1]);
  b.wall(whiteTile, 2.0, IN0, 4.35, IN0, 0, 1.02, [0, 1]);
  b.wall(whiteTile, 2.0, IN0, 4.35, IN0, 2.62, H, [0, 1]);
  b.wall(whiteTile, 4.35, IN0, W, IN0, 0, H, [0, 1]);
  exitSign(b, 1.12, 2.62, IN0 + 0.05, 0, R.exit);
  exitSign(b, WT + 0.05, 2.75, (SIDE_DOOR[0] + SIDE_DOOR[1]) / 2, Math.PI / 2, R.exit);

  // ---- skylight well: white light-well walls, glazed roof behind white louvre fins, maroon portal frame
  for (const x of [WT, W - WT]) b.wall(plasterWhite, x, WELL[0], x, WELL[1], H, WELL_H, [x < 1 ? 1 : -1, 0]);
  b.wall(plasterWhite, 0, WELL[0], W, WELL[0], H, WELL_H, [0, 1]);
  b.wall(plasterWhite, 0, WELL[1], W, WELL[1], H, WELL_H, [0, -1]);
  b.floor(skyGlow, 0, WELL[0], W, WELL[1], WELL_H, false, 1);
  for (let z0 = WELL[0] + 0.25; z0 < WELL[1] - 0.1; z0 += 0.42) b.box(M.whitePaint, W / 2, WELL_H - 0.42, z0, W - 0.3, 0.32, 0.05);
  for (const zf of WELL) {
    for (const x of [0.27, W - 0.27]) b.box(maroon, x, 0, zf, 0.3, WELL_H, 0.45);
    b.box(maroon, W / 2, H - 0.42, zf, W, 0.42, 0.45);
  }
  b.box(maroon, 0.27, WELL_H - 0.4, (WELL[0] + WELL[1]) / 2, 0.3, 0.4, WELL[1] - WELL[0]);
  b.box(maroon, W - 0.27, WELL_H - 0.4, (WELL[0] + WELL[1]) / 2, 0.3, 0.4, WELL[1] - WELL[0]);
  domePendant(b, 1.6, 13.2, WELL_H, 3.9);
  domePendant(b, 3.3, 14.2, WELL_H, 3.6);
  domePendant(b, 2.2, 15.3, WELL_H, 4.0);

  // ---- ceiling services: maroon beams, white duct, cable tray, red sprinkler main, air-con, downlights
  for (const zb of [5.3, 8.4, 19.4]) b.box(maroon, W / 2, H - 0.38, zb, W, 0.38, 0.35);
  b.box(maroon, 1.0, H - 0.3, (IN0 + DEPTH) / 2, 0.25, 0.3, DEPTH - IN0);
  {
    const g = new THREE.CylinderGeometry(0.16, 0.16, DEPTH - IN0 - 0.4, 16, 1, true);
    g.rotateX(Math.PI / 2);
    g.translate(1.75, H - 0.55, (IN0 + DEPTH) / 2);
    b.geo({ color: '#eeeeea', roughness: 0.45, metalness: 0.3 }, g);
  }
  b.box({ color: '#f4f4f1', roughness: 0.5 }, 2.95, H - 0.62, (IN0 + DEPTH) / 2, 0.3, 0.05, DEPTH - IN0 - 0.4);
  for (const x of [2.8, 3.1]) b.box({ color: '#f4f4f1', roughness: 0.5 }, x, H - 0.62, (IN0 + DEPTH) / 2, 0.015, 0.08, DEPTH - IN0 - 0.4);
  for (let zz = IN0 + 0.8; zz < DEPTH - 0.6; zz += 1.6) b.cyl(M.whitePaint, 2.95, H - 0.57, zz, 0.008, 0.008, 0.57, 4);
  {
    const g = new THREE.CylinderGeometry(0.035, 0.035, DEPTH - IN0 - 0.4, 8, 1, true);
    g.rotateX(Math.PI / 2);
    g.translate(0.38, H - 0.15, (IN0 + DEPTH) / 2);
    b.geo({ color: '#b3242a', roughness: 0.5 }, g);
  }
  cassetteAC(b, 2.6, 10.6, H);
  cassetteAC(b, 2.6, 18.0, H);
  for (const zz of [3.4, 5.0, 6.6, 9.5, 11.2, 17.0, 19.0, 20.4]) {
    downlight(b, 1.0, H - 0.3, zz, MAROON);
    if (zz > 8.6) downlight(b, 3.7, H, zz, MAROON);
  }

  // ---- kitchen: back counter with toasters, kopi urns, cups; partition; the order counter and its signs
  b.slab(kitchenWhite, 1.9, 0, IN0, 2.0, H, 5.4); // partition along the corridor
  b.slab(kitchenWhite, 4.05, 0, IN0 + 0.15, W - WT, 0.88, 7.3);
  b.slab(steelTop, 4.02, 0.88, IN0 + 0.12, W - WT, 0.92, 7.33);
  for (const zz of [3.0, 4.1]) {
    // conveyor toaster
    b.box({ color: '#1d1d1f', roughness: 0.4, metalness: 0.5 }, 4.4, 0.92, zz, 0.45, 0.38, 0.55);
    b.box({ color: '#ff6a1c', emissive: '#ff5a10', emissiveIntensity: 1.2, noAO: true }, 4.17, 1.05, zz, 0.01, 0.12, 0.4);
  }
  for (const zz of [5.3, 6.1]) {
    b.cyl(M.steel, 4.4, 0.92, zz, 0.2, 0.2, 0.62, 18);
    b.cyl(M.steel, 4.4, 1.54, zz, 0.12, 0.2, 0.08, 18);
    b.box(M.black, 4.17, 1.05, zz, 0.08, 0.05, 0.05);
  }
  b.box(M.steel, 4.4, 0.92, 6.9, 0.45, 0.25, 0.4); // egg cooker
  b.slab(kitchenWhite, 4.25, 1.55, IN0 + 0.15, W - WT, 1.6, 7.3); // shelf
  for (let k = 0; k < 9; k++) b.cyl({ color: '#c97d1e', roughness: 0.3 }, 4.45, 1.6, IN0 + 0.4 + k * 0.5, 0.06, 0.06, 0.13, 12); // kaya jars
  b.slab(kitchenWhite, 4.25, 2.0, IN0 + 0.15, W - WT, 2.6, 7.3);
  // prep table along the window
  b.slab(steelTop, 2.1, 0, IN0 + 0.05, 3.9, 0.9, IN0 + 0.75);
  for (let k = 0; k < 10; k++) b.cyl({ color: '#e8e2d8', roughness: 0.15 }, 2.2 + k * 0.17, 0.9, IN0 + 0.25, 0.035, 0.035, 0.22, 10); // bottled drinks row (window)
  // the counter: white lacquer, maroon inset band, warm LED under-glow
  const cnt = (x0: number, z0: number, x1: number, z1: number) => {
    b.slab({ color: '#fafaf8', roughness: 0.28 }, x0, 0.1, z0, x1, 1.0, z1);
    b.slab({ color: '#ffffff', roughness: 0.22 }, x0 - 0.03, 1.0, z0 - 0.03, x1 + 0.03, 1.05, z1 + 0.03);
    b.slab({ color: '#2a2a2a', roughness: 0.8 }, x0 + 0.04, 0, z0 + 0.04, x1 - 0.04, 0.1, z1 - 0.04);
  };
  cnt(1.9, 7.6, W - WT, 8.2);
  cnt(1.9, 5.4, 2.5, 7.6);
  b.slab(maroonGloss, 1.9, 0.72, 8.2, W - WT, 0.8, 8.215);
  b.slab(maroonGloss, 1.885, 0.72, 5.4, 1.9, 0.8, 8.2);
  b.slab({ color: '#ffd9a0', emissive: '#ffc070', emissiveIntensity: 1.4, noAO: true }, 1.95, 0.1, 8.2, W - WT, 0.115, 8.24);
  // on the counter: till, cup stacks, tray stack, a ready tray at the pick-up end
  b.box(M.black, 2.25, 1.05, 7.85, 0.32, 0.12, 0.28);
  b.box({ color: '#3a3b40', roughness: 0.42 }, 2.25, 1.17, 7.95, 0.3, 0.2, 0.02); // the customer sees the screen's grey plastic back
  for (let k = 0; k < 4; k++) for (let j = 0; j < 3; j++) cupSaucer(b, 2.7 + k * 0.16, 1.05 + j * 0.085, 7.75, k % 2 ? '#2f7a52' : null);
  for (let k = 0; k < 6; k++) tray(b, 2.2, 1.06 + k * 0.03, 6.6, Math.PI / 2);
  tray(b, 4.1, 1.06, 7.9);
  toastPlate(b, 3.98, 1.075, 7.9);
  eggBowl(b, 4.2, 1.075, 7.85);
  cupSaucer(b, 4.22, 1.075, 7.97);
  // menu lightbox on a bulkhead over the counter
  b.slab(kitchenWhite, 1.9, 3.15, 7.55, W, H, 8.2);
  b.panel(ATLAS_LIT, (1.95 + W - 0.15) / 2, 3.56, 8.205, W - 2.12, 0.74, 0, R.menu);
  // LED collection-number boards hanging under it, and the pick-up sign
  for (const [x, reg] of [[2.75, R.ledDrink], [3.75, R.ledFood]] as [number, AtlasRegion][]) {
    b.box(M.black, x, 2.62, 8.05, 0.78, 0.33, 0.08);
    b.panel(ATLAS_LIT, x, 2.785, 8.093, 0.76, 0.31, 0, reg);
    b.panel(ATLAS_LIT, x, 2.785, 8.007, 0.76, 0.31, Math.PI, reg);
    for (const dx of [-0.3, 0.3]) b.cyl(M.black, x + dx, 2.95, 8.05, 0.004, 0.004, 0.2, 4);
  }
  b.box(M.whitePaint, 4.3, 2.35, 8.35, 0.58, 0.24, 0.02);
  b.panel(ATLAS, 4.3, 2.47, 8.362, 0.56, 0.22, 0, R.pickup);
  for (const dx of [-0.25, 0.25]) b.cyl(M.black, 4.3 + dx, 2.59, 8.35, 0.003, 0.003, 0.56, 4);

  // ---- tray return and tall cabinets along the party wall
  b.slab(kitchenWhite, 4.1, 0, 8.3, W - WT, 2.5, 10.4);
  for (const y of [0.3, 0.75, 1.2]) {
    b.slab({ color: '#2a2622', roughness: 0.6 }, 4.12, y, 8.4, W - WT - 0.02, y + 0.36, 10.3);
    tray(b, 4.35, y + 0.012, 9.0, Math.PI / 2);
  }
  b.slab(kitchenWhite, 4.1, 1.6, 8.3, W - WT, 1.65, 10.4);
  b.panel(ATLAS, 4.095, 1.95, 10.1, 0.18, 0.26, -Math.PI / 2, R.trayCard);
  b.box(M.whitePaint, 3.9, 2.55, 9.35, 0.02, 0.24, 0.58);
  b.panel(ATLAS, 3.888, 2.67, 9.35, 0.56, 0.22, -Math.PI / 2, R.trayRet);
  b.panel(ATLAS, 3.912, 2.67, 9.35, 0.56, 0.22, Math.PI / 2, R.trayRet);
  b.slab(kitchenWhite, 4.1, 0, 10.4, W - WT, 3.0, 11.85);
  for (const zz of [10.88, 11.36]) b.slab({ color: '#dddcd6', roughness: 0.5 }, 4.095, 0.05, zz, 4.1, 2.95, zz + 0.006);

  // ---- seating
  pedestalTable(b, 2.4, 9.7, 1.2, 0.6, 1.05, 0);
  for (const [x, zz] of [[2.1, 9.0], [2.7, 9.0], [2.1, 10.4], [2.7, 10.4]]) timberStool(b, x, zz, 0.76);
  TABLE_T.forEach((t, i) => {
    pedestalTable(b, LEFT_TABLE_X, t, 0.6, 1.2, 0.75, 0);
    pedestalTable(b, RIGHT_TABLE_X, t, 0.6, 1.2, 0.75, 0);
    for (const dz of [-0.3, 0.3]) {
      timberStool(b, LEFT_STOOL_X, t + dz, 0.46, (i + dz) * 0.07);
      timberStool(b, RIGHT_STOOL_X, t + dz, 0.46, -(i + dz) * 0.05);
    }
    // condiments: dark soy and white pepper
    for (const x of [LEFT_TABLE_X - 0.18, RIGHT_TABLE_X + 0.18]) {
      b.cyl({ color: '#2a1408', roughness: 0.15 }, x, 0.75, t - 0.45, 0.025, 0.025, 0.14, 10);
      b.cyl({ color: '#f2f0ea', roughness: 0.3 }, x, 0.75, t - 0.36, 0.02, 0.02, 0.08, 10);
    }
  });
  // a few tables mid-meal (where people sit, see people())
  for (const [x, t] of [[LEFT_TABLE_X + 0.1, TABLE_T[0] - 0.3], [LEFT_TABLE_X + 0.1, TABLE_T[2] + 0.3], [RIGHT_TABLE_X - 0.1, TABLE_T[1] - 0.3], [RIGHT_TABLE_X - 0.1, TABLE_T[3] + 0.3]]) {
    tray(b, x, 0.755, t, Math.PI / 2);
    toastPlate(b, x, 0.768, t - 0.06);
    eggBowl(b, x - 0.08, 0.768, t + 0.08);
    cupSaucer(b, x + 0.08, 0.768, t + 0.09, null);
  }

  // ---- retro posters on the Erskine Rd wall
  [[9.6, 0], [12.9, 1], [16.4, 2], [19.2, 3]].forEach(([zz, k]) => framedPrint(b, WT + 0.02, 2.3, zz, 0.62, 0.86, [1, 0], R.posters[k], '#3b2a20'));
}

// ---------------------------------------------------------------- people, lights, counter

function people(): InteriorPerson[] {
  const apron = { apron: '#6e1c27' };
  const P: InteriorPerson[] = [
    { x: 2.95, z: 7.15, face: 0, role: 'staff', female: true, talk: true, attire: apron },
    { x: 3.9, z: 7.1, face: 0.3, role: 'staff', female: false, attire: apron },
    { x: 3.75, z: 4.2, face: Math.PI / 2, role: 'cook', female: false, attire: apron },
    { x: 3.0, z: IN0 + 1.0, face: Math.PI, role: 'staff', female: true, attire: apron },
    { x: 3.0, z: 8.85, face: Math.PI, role: 'standing', female: false, talk: true },
    { x: 1.3, z: 8.9, face: Math.PI * 0.85, role: 'standing', female: true },
  ];
  const seat = (left: boolean, t: number, female: boolean) => P.push({ x: left ? LEFT_STOOL_X : RIGHT_STOOL_X, z: t, face: left ? -Math.PI / 2 : Math.PI / 2, role: 'diner', female });
  seat(true, TABLE_T[0] - 0.3, true);
  seat(true, TABLE_T[2] + 0.3, false);
  seat(false, TABLE_T[1] - 0.3, false);
  seat(false, TABLE_T[3] + 0.3, true);
  seat(true, TABLE_T[2] - 0.3, true);
  return P;
}

/**
 * The room's real sources, where build() puts their fittings: recessed downlights along the corridor and
 * over the back seating, three dome pendants in the skylight bay, the glazed light well itself, the front
 * door and the Erskine Rd side door. Strengths are judged by eye (no dated photograph of this room's
 * lighting was found): warm 3000 K lamps, daylight from the well carrying the seating by day.
 */
function lightSpec(): WalkinLightSpec {
  const warm: [number, number, number] = [1.0, 0.78, 0.55];
  const lamps: WalkinLightSpec['lamps'] = [];
  for (const zz of [3.4, 5.0, 6.6, 9.5, 11.2, 17.0, 19.0, 20.4]) {
    lamps.push({ x: 1.0, y: H - 0.32, z: zz, power: 9, beam: 3, color: warm });
    if (zz > 8.6) lamps.push({ x: 3.7, y: H - 0.02, z: zz, power: 9, beam: 3, color: warm });
  }
  for (const x of [1.2, 2.4, 3.6]) lamps.push({ x, y: 3.55, z: 1.0, power: 6, beam: 3, color: warm });
  for (const [x, z, drop] of [[1.6, 13.2, 3.9], [3.3, 14.2, 3.6], [2.2, 15.3, 4.0]]) lamps.push({ x, y: WELL_H - drop - 0.02, z, power: 5, beam: 0.6, color: [1.0, 0.8, 0.58] });
  const rects: WalkinLightSpec['tables']['rects'] = [{ x: 2.4, z: 9.7, hx: 0.6, hz: 0.3, y: 1.02 }];
  for (const t of TABLE_T) for (const x of [LEFT_TABLE_X, RIGHT_TABLE_X]) rects.push({ x, z: t, hx: 0.3, hz: 0.6, y: 0.72 });
  // what stands on the floor: stools, table feet, and the people (as placed by people())
  const blobs: WalkinLightSpec['blobs'] = [[2.4, 9.7, 0.5, 0.7]];
  for (const [x, zz] of [[2.1, 9.0], [2.7, 9.0], [2.1, 10.4], [2.7, 10.4]]) blobs.push([x, zz, 0.5, 0.85]);
  for (const t of TABLE_T) {
    for (const x of [LEFT_TABLE_X, RIGHT_TABLE_X]) blobs.push([x, t, 0.6, 0.7]);
    for (const dz of [-0.3, 0.3]) for (const x of [LEFT_STOOL_X, RIGHT_STOOL_X]) blobs.push([x, t + dz, 0.5, 0.92]);
  }
  for (const q of people()) if (q.role !== 'diner') blobs.push([q.x, q.z, 0.6, 0.78]);
  return {
    width: W,
    depth: DEPTH,
    height: H,
    front: IN0,
    lamps,
    openings: [
      { x: W / 2, y: WELL_H - 0.4, z: (WELL[0] + WELL[1]) / 2, dir: [0, -1, 0], gap: { z0: WELL[0], z1: WELL[1], y: H }, day: 60, night: 0.5, dayColor: [0.9, 0.96, 1.05], nightColor: [0.5, 0.6, 0.9] },
      { x: (FRONT_DOOR[0] + FRONT_DOOR[1]) / 2, y: 1.3, z: IN0, dir: [0, 0, 1], day: 14, night: 2, dayColor: [1.0, 0.97, 0.9], nightColor: [1.0, 0.8, 0.6] },
      { x: WT, y: 1.2, z: (SIDE_DOOR[0] + SIDE_DOOR[1]) / 2, dir: [1, 0, 0], day: 10, night: 1.5, dayColor: [1.0, 0.97, 0.9], nightColor: [1.0, 0.8, 0.6] },
    ],
    tables: { rects },
    blobs,
    ambientPeak: [(WELL[0] + WELL[1]) / 2, 3.2, 0.9],
    skyAbove: WELL_H - 0.2,
    ambientDay: [0.75, 0.76, 0.78],
    ambientNight: [0.3, 0.25, 0.2],
    leak: 0.08,
    lampsDay: 0.55,
  };
}

export const YAKUN: InteriorDef = {
  id: 'yakun',
  en: 'Ya Kuan Kaya Toast',
  cn: '亚宽咖椰吐司',
  fixed: () => ({ frame: yakunFrame() }),
  layout,
  build: ({ b, atlas }) => build(b, atlas),
  people,
  // lit from its own fixtures and openings (walkinLight.ts), not from the shared pool lights
  lights: () => [],
  lit: (root, frame) => applyWalkinLight(root, frame, lightSpec()),
  counters: () => [{ spot: 'interior-yakun', menu: 'yakun', x: 3.1, z: 8.75 }],
  ambience: 'cafe',
};

// The operator's livery as a decal layer: vinyl laid on the panels, so it follows their surface and breaks at
// the shut lines exactly where the panels do. The design, wording, colours and placement rules are the game's
// own (carModels.ts sideLayer for the Prius): wordmark on the front door, the booking tile with BOOK NOW and
// the two store badges on the rear door, the licence sticker low on the rear door, PETROL ONLY on the fuel
// flap, HYBRID on the front wings. One 2048 x 1024 atlas at 1.5 px per mm serves both sides.
import * as THREE from 'three';
import { LINES, type PanelSet } from './panels';
import { SMesh, clip, type V3 } from './surf';
import type { HeroPart, NodeKey } from './types';

const PPM = 1500; // atlas pixels per metre
type Ctx = CanvasRenderingContext2D;
/** Text in metres on a canvas scaled to metres with y up (as the game's livery code draws it). */
function text(ctx: Ctx, s: string, a: number, b: number, size: number, font: string, opts: { align?: CanvasTextAlign; base?: CanvasTextBaseline; maxW?: number } = {}) {
  ctx.save();
  ctx.translate(a, b);
  ctx.scale(1 / PPM, -1 / PPM);
  ctx.font = font.replace('$', `${Math.round(size * PPM)}px`);
  ctx.textAlign = opts.align ?? 'left';
  ctx.textBaseline = opts.base ?? 'alphabetic';
  ctx.fillText(s, 0, 0, opts.maxW ? opts.maxW * PPM : undefined);
  const w = ctx.measureText(s).width / PPM;
  ctx.restore();
  return Math.min(w, opts.maxW ?? w);
}
function wordmark(ctx: Ctx, a: number, b: number, h: number) {
  const font = "700 $ 'Trebuchet MS', 'Arial', sans-serif";
  let x = a;
  const big = h, small = h * 0.78;
  const part = (s: string, size: number, col: string) => { ctx.fillStyle = col; x += text(ctx, s, x, b, size, font); };
  part('C', big, '#ffffff'); part('OMFORT', small, '#ffffff');
  const dStart = x;
  part('D', big, '#f15a3a'); part('EL', small, '#f15a3a'); part('G', big, '#f15a3a'); part('RO', small, '#f15a3a');
  const end = x, y0 = b - h * 0.16;
  ctx.fillStyle = '#ef6b23';
  ctx.beginPath();
  ctx.moveTo(dStart - h * 0.4, y0 - h * 0.42);
  ctx.quadraticCurveTo(dStart + (end - dStart) * 0.5, y0 - h * 0.05, end + h * 0.05, y0 + h * 0.02);
  ctx.lineTo(end - h * 0.05, y0 - h * 0.16);
  ctx.quadraticCurveTo(dStart + (end - dStart) * 0.5, y0 - h * 0.24, dStart - h * 0.4, y0 - h * 0.42);
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.moveTo(dStart - h * 0.25, y0 - h * 0.5);
  ctx.quadraticCurveTo(dStart + (end - dStart) * 0.55, y0 - h * 0.28, end - h * 0.1, y0 - h * 0.2);
  ctx.lineTo(end - h * 0.18, y0 - h * 0.3);
  ctx.quadraticCurveTo(dStart + (end - dStart) * 0.5, y0 - h * 0.38, dStart - h * 0.25, y0 - h * 0.5);
  ctx.fill();
  return end - a;
}
function zigTile(ctx: Ctx, a: number, b: number, w: number, h: number) {
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.roundRect(a - 0.006, b - h - 0.006, w + 0.012, h + 0.012, 0.035);
  ctx.fill();
  const g = ctx.createLinearGradient(0, b, 0, b - h);
  g.addColorStop(0, '#2f7cf0');
  g.addColorStop(1, '#1757c9');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.roundRect(a, b - h, w, h, 0.03);
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  text(ctx, 'zig', a + w / 2, b - h * 0.62, w * 0.62, "800 $ 'Arial Rounded MT Bold', 'Arial', sans-serif", { align: 'center', base: 'middle' });
}
function storeBadge(ctx: Ctx, a: number, b: number, w: number, h: number, label: string, sub: string) {
  ctx.fillStyle = '#0c0c0c';
  ctx.beginPath();
  ctx.roundRect(a, b, w, h, h * 0.2);
  ctx.fill();
  ctx.strokeStyle = '#9a9a9a';
  ctx.lineWidth = 0.0015;
  ctx.stroke();
  ctx.fillStyle = '#ffffff';
  text(ctx, sub, a + w * 0.3, b + h * 0.62, h * 0.24, "500 $ 'Arial', sans-serif");
  text(ctx, label, a + w * 0.3, b + h * 0.2, h * 0.42, "600 $ 'Arial', sans-serif", { maxW: w * 0.66 });
  ctx.beginPath();
  if (label.startsWith('Google')) {
    ctx.moveTo(a + w * 0.08, b + h * 0.2);
    ctx.lineTo(a + w * 0.08, b + h * 0.8);
    ctx.lineTo(a + w * 0.24, b + h * 0.5);
    ctx.closePath();
    const g = ctx.createLinearGradient(a, b, a + w * 0.24, b + h);
    g.addColorStop(0, '#2fd36b');
    g.addColorStop(0.5, '#f3c21b');
    g.addColorStop(1, '#ea4335');
    ctx.fillStyle = g;
  } else ctx.arc(a + w * 0.16, b + h * 0.45, h * 0.24, 0, Math.PI * 2);
  ctx.fill();
}

/** A decal: its rectangle in the atlas (metres from the atlas's lower left) and how to draw it there. */
interface Art { x: number; y: number; w: number; h: number; draw(ctx: Ctx): void }
const ART = {
  wordmark: { x: 0.01, y: 0.47, w: 1.08, h: 0.2, draw: (c) => { wordmark(c, 0.03, 0.085, 0.13); } } as Art,
  // the tile block for the left side (badges behind the tile, i.e. to its right) and for the right side (to its left)
  tileL: { x: 0.01, y: 0.005, w: 0.44, h: 0.45, draw: (c) => tileBlock(c, false) } as Art,
  tileR: { x: 0.47, y: 0.005, w: 0.44, h: 0.45, draw: (c) => tileBlock(c, true) } as Art,
  lta: { x: 0.93, y: 0.4, w: 0.07, h: 0.045, draw: (c) => { c.fillStyle = 'rgba(255,255,255,0.92)'; c.fillRect(0, 0, 0.07, 0.045); c.fillStyle = '#1a1a1a'; text(c, 'LTA', 0.035, 0.015, 0.018, "700 $ 'Arial', sans-serif", { align: 'center' }); } } as Art,
  petrol: { x: 0.93, y: 0.3, w: 0.14, h: 0.07, draw: (c) => { c.fillStyle = '#ffffff'; text(c, 'PETROL', 0.07, 0.041, 0.02, "700 $ 'Arial', sans-serif", { align: 'center' }); text(c, 'ONLY', 0.07, 0.015, 0.02, "700 $ 'Arial', sans-serif", { align: 'center' }); } } as Art,
  hybrid: { x: 0.93, y: 0.22, w: 0.13, h: 0.04, draw: (c) => { const g = c.createLinearGradient(0, 0.005, 0, 0.035); g.addColorStop(0, '#7d848c'); g.addColorStop(0.5, '#f3f5f7'); g.addColorStop(1, '#8c939b'); c.fillStyle = g; text(c, 'HYBRID', 0.065, 0.008, 0.026, "600 $ 'Arial', sans-serif", { align: 'center' }); } } as Art,
};
function tileBlock(c: Ctx, badgesLeft: boolean) {
  const tw = 0.25, th = 0.32, ta = badgesLeft ? 0.17 : 0.02;
  zigTile(c, ta, 0.43, tw, th);
  c.fillStyle = '#ffffff';
  text(c, 'BOOK NOW', ta + tw / 2, 0.045, 0.058, "500 $ 'Arial Narrow', 'Arial', sans-serif", { align: 'center', maxW: 0.24 });
  const bw = 0.12, bh = 0.04, ba = badgesLeft ? ta - 0.03 - bw : ta + tw + 0.03;
  storeBadge(c, ba, 0.33, bw, bh, 'Google Play', 'GET IT ON');
  storeBadge(c, ba, 0.278, bw, bh, 'App Store', 'Download on the');
}

const AW = 2048, AH = 1024;
let mat: THREE.Material | null = null;
function decalMaterial() {
  if (mat) return mat;
  const c = document.createElement('canvas');
  c.width = AW; c.height = AH;
  const ctx = c.getContext('2d')!;
  for (const a of Object.values(ART)) {
    ctx.save();
    // metres, y up, origin at the art's lower left
    ctx.setTransform(PPM, 0, 0, -PPM, a.x * PPM, AH - a.y * PPM);
    ctx.beginPath();
    ctx.rect(0, 0, a.w, a.h);
    ctx.clip();
    a.draw(ctx);
    ctx.restore();
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 16;
  mat = new THREE.MeshPhysicalMaterial({ map: t, transparent: true, roughness: 0.38, metalness: 0, clearcoat: 0.8, clearcoatRoughness: 0.12, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, depthWrite: false });
  mat.name = 'hero_decals';
  return mat;
}

/** Where each decal sits on the body side: the art, its front edge z and lower edge y on the left side. */
function placements() {
  const fdF = LINES.doorFront[0][0], fdR = LINES.doorB[1][0];
  const doorMid = (fdF + fdR) / 2 - 0.04;
  const tz = fdR - 0.34; // centre of the tile
  const ff = LINES.fuelFlap;
  return [
    // [art for the left, art for the right, z of the art's centre, y of its lower edge, panels it may lie on, left only]
    { L: ART.wordmark, R: ART.wordmark, zc: doorMid - 0.51 + 0.54 - 0.03, y0: 0.58 - 0.085, on: ['doorF_skin', 'doorR_skin'] },
    { L: ART.tileL, R: ART.tileR, zc: tz, y0: 0.43, on: ['doorR_skin', 'doorF_skin'], tile: true },
    { L: ART.lta, R: ART.lta, zc: -0.62, y0: 0.33, on: ['doorR_skin'] },
    { L: ART.petrol, R: null, zc: (ff.z0 + ff.z1) / 2, y0: (ff.y0 + ff.y1) / 2 - 0.035, on: ['fuelFlap'] },
    { L: ART.hybrid, R: ART.hybrid, zc: fdF + 0.17, y0: 0.705 - 0.012, on: ['wingF'] },
  ];
}

const NODE: Record<string, NodeKey> = { doorF_skin: 'doorFL', doorR_skin: 'doorRL', fuelFlap: 'fuelFlap', wingF: 'body' };

export function buildDecals(fine: PanelSet): HeroPart[] {
  if (typeof document === 'undefined') return [];
  const parts: HeroPart[] = [];
  const m = decalMaterial();
  for (const pl of placements()) {
    for (const side of ['L', 'R'] as const) {
      const art = side === 'L' ? pl.L : pl.R;
      if (!art) continue;
      // art x runs front-to-rear on the left side, rear-to-front on the right, so the words always read
      // z extent of the art on the body: the left side's art starts at its front edge
      let zFront: number;
      if (pl.tile) {
        // tile centred on tz; the block's own layout puts the tile at ta..ta+tw
        const ta = side === 'L' ? 0.02 : 0.17, tileMid = ta + 0.125;
        zFront = side === 'L' ? pl.zc + tileMid : pl.zc + (art.w - tileMid);
      } else zFront = pl.zc + art.w / 2;
      const zRear = zFront - art.w, y0 = pl.y0, y1 = pl.y0 + art.h;
      for (const name of pl.on) {
        const reg = fine.regions[name];
        if (!reg) continue;
        let piece: SMesh = reg;
        for (const f of [(p: V3) => p[2] - zFront, (p: V3) => zRear - p[2], (p: V3) => y0 - p[1], (p: V3) => p[1] - y1]) piece = clip(piece, f);
        piece = piece.compact();
        if (piece.nt === 0) continue;
        const lifted = piece.offset(0.00015);
        const geo = (side === 'L' ? lifted : lifted.mirrored()).toGeometry({
          uv: (p) => {
            const s = side === 'L' ? (zFront - p[2]) / art.w : (p[2] - zRear) / art.w, t = (p[1] - y0) / art.h;
            return [(art.x + s * art.w) * PPM / AW, (art.y + t * art.h) * PPM / AH];
          },
        });
        const node = NODE[name] ?? 'body';
        parts.push({ name: `decal_${name}_${side}`, geometry: geo, mat: m, node: side === 'R' ? (node.replace(/L$/, 'R') as NodeKey) : node, transparent: true, castShadow: false, maxLod: 1 });
      }
    }
  }
  return parts;
}

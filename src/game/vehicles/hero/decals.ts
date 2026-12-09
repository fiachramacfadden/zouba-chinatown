// The operator's livery as a decal layer: vinyl laid on the panels, so it follows their surface and breaks at
// the shut lines exactly where the panels do. The design, wording and colours are the game's own (carModels.ts
// sideLayer for the Prius); each piece sits where the operator puts it on this car: wordmark on the front
// door under the handle, the booking tile with BOOK NOW and the two store badges on the rear door, the
// licence sticker low on the rear door, PETROL ONLY on the fuel flap, HYBRID on the front wings, and on the
// tail the small wordmark and the hotline either side of the emblem and a small booking tile beside the plate.
// One 2048 x 1024 atlas at 1.5 px per mm serves every placement; side pieces are laid in side view, tail
// pieces in rear view, and the words read the right way round on both sides of the car.
import * as THREE from 'three';
import { ENDS, LINES, type PanelSet } from './panels';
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
const WORD_W = 0.74; // drawn length of the big wordmark, swoosh included
const TILE_W = 0.27, TILE_H = 0.3;
const ART = {
  // the wordmark is sized to its measured length (the fallback fonts differ in width), centred in its box
  wordmark: { x: 0.005, y: 0.515, w: WORD_W + 0.02, h: 0.16, draw: (c) => {
    const probe = 0.1;
    c.save(); c.beginPath(); c.rect(0, 0, 0, 0); c.clip();
    const w0 = wordmark(c, 0, 0, probe) + probe * 0.05;
    c.restore();
    const h = (probe * WORD_W) / w0;
    wordmark(c, 0.01, 0.08 - 0.03 * h, h);
  } } as Art,
  tile: { x: 0.005, y: 0.18, w: TILE_W + 0.02, h: TILE_H + 0.02, draw: (c) => zigTile(c, 0.01, TILE_H + 0.01, TILE_W, TILE_H) } as Art,
  bookNow: { x: 0.005, y: 0.1, w: TILE_W, h: 0.07, draw: (c) => { c.fillStyle = '#ffffff'; text(c, 'BOOK NOW', TILE_W / 2, 0.012, 0.058, "500 $ 'Arial Narrow', 'Arial', sans-serif", { align: 'center', maxW: 0.24 }); } } as Art,
  play: { x: 0.31, y: 0.45, w: 0.124, h: 0.044, draw: (c) => storeBadge(c, 0.002, 0.002, 0.12, 0.04, 'Google Play', 'GET IT ON') } as Art,
  store: { x: 0.31, y: 0.4, w: 0.124, h: 0.044, draw: (c) => storeBadge(c, 0.002, 0.002, 0.12, 0.04, 'App Store', 'Download on the') } as Art,
  lta: { x: 0.31, y: 0.34, w: 0.07, h: 0.045, draw: (c) => { c.fillStyle = 'rgba(255,255,255,0.92)'; c.fillRect(0, 0, 0.07, 0.045); c.fillStyle = '#1a1a1a'; text(c, 'LTA', 0.035, 0.015, 0.018, "700 $ 'Arial', sans-serif", { align: 'center' }); } } as Art,
  petrol: { x: 0.31, y: 0.26, w: 0.14, h: 0.07, draw: (c) => { c.fillStyle = '#ffffff'; text(c, 'PETROL', 0.07, 0.041, 0.02, "700 $ 'Arial', sans-serif", { align: 'center' }); text(c, 'ONLY', 0.07, 0.015, 0.02, "700 $ 'Arial', sans-serif", { align: 'center' }); } } as Art,
  hybrid: { x: 0.31, y: 0.21, w: 0.13, h: 0.04, draw: (c) => { const g = c.createLinearGradient(0, 0.005, 0, 0.035); g.addColorStop(0, '#7d848c'); g.addColorStop(0.5, '#f3f5f7'); g.addColorStop(1, '#8c939b'); c.fillStyle = g; text(c, 'HYBRID', 0.065, 0.008, 0.026, "600 $ 'Arial', sans-serif", { align: 'center' }); } } as Art,
  hotline: { x: 0.46, y: 0.43, w: 0.22, h: 0.05, draw: (c) => { c.fillStyle = '#ffffff'; text(c, '6552 1111', 0.11, 0.011, 0.038, "600 $ 'Arial', sans-serif", { align: 'center', maxW: 0.2 }); } } as Art,
};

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

/** One piece of vinyl: the art, the view it is laid in, the centre of the art's box in that view (side: [z, y]
 *  on the left side; rear: [x, y]), the laid width of the box (its height follows the art), and the panels it
 *  may lie on. `slope` leans a side piece with its panel (rise per metre toward the nose). */
interface Place { art: Art; view: 'side' | 'rear'; c: [number, number]; w: number; on: string[]; leftOnly?: boolean; slope?: number }
function placements(): Place[] {
  const fdF = LINES.doorFront[0][0];
  const ff = LINES.fuelFlap;
  const doors = ['doorF_skin', 'doorR_skin'], tail = ['tailgate_lower', 'bumperR', 'quarterR'];
  const box = (a: Art, contentW: number, laidW: number) => (a.w * laidW) / contentW; // laid box width for a laid content width
  // ---- sides (left-side coordinates)
  const tz = -0.465, ty = 0.65; // centre of the booking tile on the rear door
  const bz = tz - TILE_W / 2 - 0.03 - 0.06; // store badges just behind it
  // ---- tail: emblem and plate centres, tile to the left of the plate (the car's left is the viewer's left)
  const [, ey] = ENDS.emblemR, py = ENDS.plateR.y;
  const k = 0.11 / TILE_W, sx = ENDS.plateR.w / 2 + 0.13 + 0.055, sy = py + 0.012;
  return [
    { art: ART.wordmark, view: 'side', c: [0.25, 0.665], w: ART.wordmark.w, on: doors },
    { art: ART.tile, view: 'side', c: [tz, ty], w: ART.tile.w, on: doors },
    { art: ART.bookNow, view: 'side', c: [tz, ty - TILE_H / 2 - 0.065 + 0.023], w: ART.bookNow.w, on: doors },
    { art: ART.play, view: 'side', c: [bz, 0.58], w: ART.play.w, on: doors },
    { art: ART.store, view: 'side', c: [bz, 0.525], w: ART.store.w, on: doors },
    { art: ART.lta, view: 'side', c: [-0.62, 0.3525], w: ART.lta.w, on: ['doorR_skin'] },
    { art: ART.petrol, view: 'side', c: [(ff.z0 + ff.z1) / 2, (ff.y0 + ff.y1) / 2], w: ART.petrol.w, on: ['fuelFlap'], leftOnly: true, slope: -0.14 },
    { art: ART.hybrid, view: 'side', c: [fdF + 0.17, 0.713], w: ART.hybrid.w, on: ['wingF'] },
    { art: ART.wordmark, view: 'rear', c: [0.225, ey - 0.019], w: box(ART.wordmark, WORD_W, 0.27), on: tail },
    { art: ART.hotline, view: 'rear', c: [-0.187, ey], w: ART.hotline.w, on: tail },
    { art: ART.tile, view: 'rear', c: [sx, sy], w: ART.tile.w * k, on: tail },
    { art: ART.bookNow, view: 'rear', c: [sx, sy - (TILE_H / 2 + 0.065 - 0.023) * k], w: ART.bookNow.w * k, on: tail },
  ];
}

const NODE: Record<string, NodeKey> = { doorF_skin: 'doorFL', doorR_skin: 'doorRL', fuelFlap: 'fuelFlap', tailgate_lower: 'tailgate' };
const LIFT = 0.00015;

export function buildDecals(fine: PanelSet): HeroPart[] {
  if (typeof document === 'undefined') return [];
  const parts: HeroPart[] = [];
  const m = decalMaterial();
  const push = (name: string, node: NodeKey, piece: SMesh, uv: (p: V3) => [number, number]) => {
    parts.push({ name, geometry: piece.toGeometry({ uv }), mat: m, node, transparent: true, castShadow: false, maxLod: 1 });
  };
  /** Cut a region to the art's box: `a` runs along the art (0 at its left edge as read), `b` up it. */
  const cut = (reg: SMesh, a: (p: V3) => number, b: (p: V3) => number) => {
    let piece = reg;
    for (const f of [(p: V3) => -a(p), (p: V3) => a(p) - 1, (p: V3) => -b(p), (p: V3) => b(p) - 1]) piece = clip(piece, f);
    return piece.compact();
  };
  placements().forEach((pl, i) => {
    const art = pl.art, w = pl.w, h = (art.h * w) / art.w, [ca, cb] = pl.c;
    const uvOf = (a: (p: V3) => number, b: (p: V3) => number) => (p: V3): [number, number] => [((art.x + a(p) * art.w) * PPM) / AW, ((art.y + b(p) * art.h) * PPM) / AH];
    if (pl.view === 'side') {
      const slope = pl.slope ?? 0;
      // left side: read from the nose toward the tail; right side (mirrored panels): from the tail toward the nose
      const b = (p: V3) => (p[1] - (p[2] - ca) * slope - (cb - h / 2)) / h;
      const aL = (p: V3) => (ca + w / 2 - p[2]) / w, aR = (p: V3) => (p[2] - (ca - w / 2)) / w;
      for (const name of pl.on) {
        const reg = fine.regions[name];
        if (!reg) continue;
        const piece = cut(reg, aL, b);
        if (piece.nt === 0) continue;
        const lifted = piece.offset(LIFT), node = NODE[name] ?? 'body';
        push(`decal${i}_${name}_L`, node, lifted, uvOf(aL, b));
        if (!pl.leftOnly) push(`decal${i}_${name}_R`, node.replace(/L$/, 'R') as NodeKey, lifted.mirrored(), uvOf(aR, b));
      }
    } else {
      // tail, seen from behind: the car's left (+x) is on the reader's left
      const a = (p: V3) => (ca + w / 2 - p[0]) / w, b = (p: V3) => (p[1] - (cb - h / 2)) / h;
      const onTail = (p: V3) => p[2] + 1.6; // only the tail's own faces
      for (const name of pl.on) {
        const reg = fine.regions[name];
        if (!reg) continue;
        for (const side of ['L', 'R'] as const) {
          if (side === 'L' ? ca + w / 2 <= 0 : ca - w / 2 >= 0) continue;
          const piece = clip(cut(side === 'L' ? reg : reg.mirrored(), a, b), onTail).compact();
          if (piece.nt === 0) continue;
          push(`decal${i}_${name}_tail${side}`, NODE[name] ?? 'body', piece.offset(LIFT), uvOf(a, b));
        }
      }
    }
  });
  return parts;
}

// Singapore street cars on the lofted body system (carBody.ts): the ComfortDelGro Toyota Prius
// (XW50) taxi, private saloons and SUVs, and the SPF Fast Response Car. Each style has a body
// spec (side profile, beltline, plan shape), a region map (where the glass, frames and pillars
// are), and drawn layers (shut lines, handles, lamps, grilles, badges and livery).
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import {
  SW, TA, TB, bake, linearT, bodyMaterial, loftGeometry, makeLayer, makeShape, ormStyle, swatchAt, swatchUV, uOfZ,
  type BakeInput, type BakedTextures, type BodyShape, type BodySpec, type Layer, type Orm, type Region,
} from './carBody';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { cockpitStaticGeometry, steeringWheelStatic, type CockpitSpec } from './vehicles/cockpit';
import { panelMesh, panelStations, skinPoint, type SurfPt } from './carPanels';
import { GUIDE, PRIUS_ARCH_R, priusFeatures, priusGlazing, priusInlays, priusOutlines, priusRelief } from './vehicles/priusBody';
import { ALTIS_ARCH_R, ALTIS_GL, ALTIS_GUIDE, ALTIS_PLATE_F, ALTIS_PLATE_R, ALTIS_SLATS, ALTIS_TAIL_GUIDES, altisFeatures, altisGlazing, altisInlays, altisOutlines, altisRelief } from './vehicles/altisBody';

export type ModelStyle = 'prius' | 'altis' | 'sedan' | 'suv' | 'premium' | 'hatch' | 'mpv' | 'van' | 'cab';
export type ModelLivery = 'cdg' | 'cdg_yellow' | 'private' | 'police';

// ---------------------------------------------------------------- shared helpers

const PAINT_ORM: Orm = [1, 0.32, 0.45];
const GLASS_ORM: Orm = [1, 0.03, 0.1];
const BLACK_ORM: Orm = [0.85, 0.22, 0];
const RUBBER_ORM: Orm = [0, 0.85, 0];
const CHROME_ORM: Orm = [1, 0.12, 1];
const LENS_ORM: Orm = [1, 0.05, 0.3];
const VINYL_ORM: Orm = [0.9, 0.3, 0.05];
const GAP_ORM: Orm = [0, 0.7, 0];

const rgb = (hex: string): [number, number, number] => {
  const c = new THREE.Color(hex);
  c.convertLinearToSRGB();
  return [c.r, c.g, c.b];
};
const PAINT: Region = { rgb: [1, 1, 1], a: 0, orm: PAINT_ORM };
const GLASS: Region = { rgb: rgb('#0a0e12'), a: 1, orm: GLASS_ORM };
const BLACK: Region = { rgb: rgb('#0a0b0c'), a: 1, orm: BLACK_ORM };
const UNDER: Region = { rgb: rgb('#070707'), a: 1, orm: RUBBER_ORM };
const GLASS_IN: Region & { glass: boolean } = { ...GLASS, glass: true };

type Ctx = CanvasRenderingContext2D;
type Pass = 'color' | 'orm' | 'emissive';

function poly(ctx: Ctx, pts: [number, number][], close = true) {
  ctx.beginPath();
  pts.forEach(([a, b], i) => (i ? ctx.lineTo(a, b) : ctx.moveTo(a, b)));
  if (close) ctx.closePath();
}

/** Smooth closed outline through points (Catmull-Rom as Bezier segments). */
function smoothPath(ctx: Ctx, pts: [number, number][], close = true) {
  const n = pts.length;
  ctx.beginPath();
  ctx.moveTo(pts[0][0], pts[0][1]);
  const P = (i: number) => pts[close ? (i + n) % n : Math.max(0, Math.min(n - 1, i))];
  for (let i = 0; i < (close ? n : n - 1); i++) {
    const p0 = P(i - 1), p1 = P(i), p2 = P(i + 1), p3 = P(i + 2);
    ctx.bezierCurveTo(p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6, p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6, p2[0], p2[1]);
  }
  if (close) ctx.closePath();
}

/** Text in a metric, y-up layer: (a, b) is the anchor, size is the em height in metres. */
function text(ctx: Ctx, s: string, a: number, b: number, size: number, font: string, opts: { align?: CanvasTextAlign; base?: CanvasTextBaseline; maxW?: number; italic?: boolean } = {}) {
  const m = ctx.getTransform();
  const ppm = Math.abs(m.a);
  ctx.save();
  ctx.translate(a, b);
  ctx.scale(1 / ppm, -1 / ppm);
  if (opts.italic) ctx.transform(1, 0, -0.18, 1, 0, 0);
  ctx.font = font.replace('$', `${Math.round(size * ppm)}px`);
  ctx.textAlign = opts.align ?? 'left';
  ctx.textBaseline = opts.base ?? 'alphabetic';
  ctx.fillText(s, 0, 0, opts.maxW ? opts.maxW * ppm : undefined);
  const w = ctx.measureText(s).width / ppm;
  ctx.restore();
  return Math.min(w, opts.maxW ?? w);
}

/** Thin dark shut line with a faint highlight on its lower/rear lip. */
function gap(ctx: Ctx, pass: Pass, pts: [number, number][], smooth = true, w = 0.005) {
  if (pass === 'emissive') return;
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  if (pass === 'color') {
    ctx.strokeStyle = 'rgba(0,0,0,0.25)';
    ctx.lineWidth = w * 2.2;
    if (smooth) smoothPath(ctx, pts, false); else poly(ctx, pts, false);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(4,5,6,0.95)';
  } else ctx.strokeStyle = ormStyle(GAP_ORM);
  ctx.lineWidth = w;
  if (smooth) smoothPath(ctx, pts, false); else poly(ctx, pts, false);
  ctx.stroke();
}

function fillPass(ctx: Ctx, pass: Pass, color: string | CanvasGradient | CanvasPattern, orm: Orm | null, emissive?: string) {
  if (pass === 'color') ctx.fillStyle = color;
  else if (pass === 'orm') {
    if (!orm) return false;
    ctx.fillStyle = ormStyle(orm);
  } else {
    if (!emissive) {
      ctx.fillStyle = '#000';
    } else ctx.fillStyle = emissive;
  }
  ctx.fill();
  return true;
}

// ---------------------------------------------------------------- body specs

const PRIUS: BodySpec = {
  zMin: -2.27,
  zMax: 2.27,
  // roof peak over the front seats (1.47 m), falling in one line to the high tail
  top: [[2.27, 0.72], [2.2, 0.762], [2.0, 0.808], [1.7, 0.863], [1.3, 0.925], [0.93, 0.978], [0.5, 1.2], [0.08, 1.4], [-0.12, 1.452], [-0.34, 1.47], [-0.62, 1.462], [-1.0, 1.412], [-1.4, 1.305], [-1.8, 1.168], [-2.05, 1.092], [-2.27, 1.07]],
  belt: [[2.27, 0.7], [2.15, 0.725], [2.0, 0.76], [1.6, 0.84], [1.2, 0.9], [0.93, 0.935], [0.5, 0.95], [0.0, 0.965], [-0.5, 0.99], [-1.0, 1.025], [-1.5, 1.065], [-1.8, 1.065], [-2.05, 1.04], [-2.27, 1.035]],
  bot: [[2.27, 0.215], [2.1, 0.19], [1.8, 0.185], [0, 0.18], [-1.9, 0.2], [-2.27, 0.27]],
  hwBelt: [[2.27, 0.72], [1.8, 0.79], [1.0, 0.805], [0, 0.8], [-1.5, 0.8], [-2.27, 0.77]],
  hwMax: [[2.27, 0.84], [1.2, 0.875], [0, 0.88], [-1.5, 0.88], [-2.27, 0.85]],
  yMax: [[2.27, 0.5], [1.5, 0.64], [0, 0.66], [-1.5, 0.74], [-2.27, 0.74]],
  hwBot: [[2.27, 0.78], [1.5, 0.8], [-1.5, 0.81], [-2.27, 0.8]],
  nTop: [[2.27, 4], [1.0, 5], [0.7, 3.2], [-1.0, 3.0], [-1.9, 3.4], [-2.27, 4]],
  planF: { zc: 1.5, n: 2.7 },
  planR: { zc: -1.92, n: 4.6 },
  axles: [1.35, -1.35],
  wheelR: 0.317,
  archR: PRIUS_ARCH_R,
  relief: priusRelief,
  fineBelt: true,
  deform: (z, y) => {
    if (z > 1.5) {
      // the nose leads at the badge: the bonnet rakes back above it, and the bumper is undercut below the beak
      const w = Math.min(1, (z - 1.5) / 0.77) ** 1.6;
      const d = y - 0.55;
      const sm = (x: number) => (x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x));
      return -w * ((d > 0 ? 2.4 : 0.9) * d * d + 0.02 * sm((0.6 - y) / 0.04) * (1 - sm((0.34 - y) / 0.1)));
    }
    if (z < -1.9) {
      const w = Math.min(1, (-1.9 - z) / 0.37) ** 1.4;
      return w * (y > 0.62 ? 0.42 * (y - 0.62) ** 2 : 0.25 * (0.62 - y) ** 2);
    }
    return 0;
  },
};

// Hyundai i40 / Corolla Altis class saloon: longer bonnet, upright screen, separate boot.
const SEDAN: BodySpec = {
  zMin: -2.35,
  zMax: 2.35,
  top: [[2.35, 0.7], [2.25, 0.76], [2.0, 0.81], [1.6, 0.87], [1.2, 0.93], [0.95, 0.96], [0.6, 1.12], [0.25, 1.36], [0.0, 1.42], [-0.5, 1.445], [-0.95, 1.41], [-1.25, 1.3], [-1.6, 1.1], [-1.75, 1.05], [-2.15, 1.04], [-2.35, 1.0]],
  belt: [[2.35, 0.68], [2.2, 0.72], [2.0, 0.765], [1.6, 0.84], [1.2, 0.9], [0.95, 0.94], [0.0, 0.97], [-1.0, 1.0], [-1.6, 1.01], [-2.0, 1.0], [-2.35, 0.97]],
  bot: [[2.35, 0.3], [2.15, 0.22], [1.8, 0.2], [0, 0.2], [-2.0, 0.22], [-2.35, 0.32]],
  hwBelt: [[2.35, 0.74], [1.8, 0.82], [0, 0.83], [-2.0, 0.82], [-2.35, 0.78]],
  hwMax: [[2.35, 0.86], [1.2, 0.9], [0, 0.905], [-1.5, 0.9], [-2.35, 0.87]],
  yMax: [[2.35, 0.48], [1.5, 0.58], [0, 0.6], [-2.35, 0.64]],
  hwBot: [[2.35, 0.83], [0, 0.865], [-2.35, 0.83]],
  nTop: [[2.35, 6], [1.0, 7], [0.7, 3.4], [-1.2, 3.2], [-1.6, 6.5], [-2.35, 6.5]],
  planF: { zc: 1.45, n: 2.15 },
  planR: { zc: -1.95, n: 3.2 },
  axles: [1.4, -1.4],
  wheelR: 0.33,
  archR: 0.4,
  deform: (z, y) => {
    if (z > 1.65) {
      const w = Math.min(1, (z - 1.65) / 0.7) ** 1.6;
      const d = y - 0.48;
      return -w * (d > 0 ? 1.6 : 1.2) * d * d;
    }
    if (z < -1.95) {
      const w = Math.min(1, (-1.95 - z) / 0.4) ** 1.4;
      return w * 0.3 * (y - 0.68) ** 2;
    }
    return 0;
  },
};

// Toyota Corolla Altis (E210) saloon, the police car's body: on the saloon's length, width, wheelbase and wheels,
// with a blunter nose in plan, a low bonnet edge over slim lamps, a fast rear screen and a short high boot.
const ALTIS: BodySpec = {
  zMin: -2.35,
  zMax: 2.35,
  top: [[2.35, 0.705], [2.28, 0.745], [2.1, 0.79], [1.8, 0.84], [1.4, 0.905], [0.95, 0.975], [0.6, 1.165], [0.25, 1.37], [0.0, 1.42], [-0.3, 1.438], [-0.6, 1.432], [-0.95, 1.39], [-1.3, 1.265], [-1.6, 1.13], [-1.74, 1.085], [-2.0, 1.085], [-2.25, 1.095], [-2.35, 1.08]],
  belt: [[2.35, 0.685], [2.2, 0.705], [2.0, 0.73], [1.7, 0.775], [1.4, 0.835], [1.15, 0.89], [0.95, 0.935], [0.0, 0.97], [-1.0, 1.0], [-1.5, 1.03], [-1.8, 1.045], [-2.1, 1.04], [-2.35, 1.03]],
  bot: [[2.35, 0.215], [2.15, 0.19], [1.8, 0.185], [0, 0.19], [-2.0, 0.21], [-2.35, 0.29]],
  hwBelt: [[2.35, 0.74], [1.8, 0.81], [0, 0.82], [-1.4, 0.815], [-2.0, 0.8], [-2.35, 0.76]],
  hwMax: [[2.35, 0.86], [1.2, 0.9], [0, 0.905], [-1.5, 0.9], [-2.35, 0.87]],
  yMax: [[2.35, 0.5], [1.5, 0.6], [0, 0.62], [-2.35, 0.7]],
  hwBot: [[2.35, 0.83], [0, 0.865], [-2.35, 0.83]],
  nTop: [[2.35, 5], [1.0, 6], [0.7, 3.4], [-1.2, 3.2], [-1.6, 5.5], [-2.35, 6]],
  planF: { zc: 1.4, n: 3.0 },
  planR: { zc: -1.9, n: 3.6 },
  axles: [1.4, -1.4],
  wheelR: 0.33,
  archR: ALTIS_ARCH_R,
  relief: altisRelief,
  fineBelt: true,
  deform: (z, y) => {
    const sm = (x: number) => (x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x));
    if (z > 1.6) {
      // the nose leads at the top of the lower grille: the bonnet rakes back above it, the chin tucks under
      const w = Math.min(1, (z - 1.6) / 0.75) ** 1.6;
      const d = y - 0.52;
      return -w * ((d > 0 ? 2.0 : 1.1) * d * d + 0.012 * sm((0.6 - y) / 0.04) * (1 - sm((0.3 - y) / 0.08)));
    }
    if (z < -1.95) {
      // the bumper stands furthest back; the lid leans in above it and the valance tucks under
      const w = Math.min(1, (-1.95 - z) / 0.4) ** 1.4;
      const d = y - 0.6;
      return w * ((d > 0 ? 0.16 : 0.55) * d * d + 0.014 * sm((y - 0.66) / 0.05));
    }
    return 0;
  },
};

// Honda Vezel / Toyota RAV4 class compact SUV: taller, upright tail, chunky arches.
const SUV: BodySpec = {
  zMin: -2.25,
  zMax: 2.25,
  top: [[2.25, 0.86], [2.15, 0.92], [1.9, 0.98], [1.5, 1.04], [1.1, 1.1], [0.9, 1.13], [0.45, 1.42], [0.2, 1.6], [-0.2, 1.66], [-1.2, 1.65], [-1.8, 1.6], [-2.1, 1.5], [-2.25, 1.4]],
  belt: [[2.25, 0.84], [2.1, 0.88], [1.8, 0.95], [1.4, 1.03], [1.0, 1.08], [0.0, 1.11], [-1.0, 1.14], [-1.8, 1.17], [-2.25, 1.15]],
  bot: [[2.25, 0.4], [2.05, 0.3], [1.8, 0.28], [0, 0.28], [-1.9, 0.3], [-2.25, 0.4]],
  hwBelt: [[2.25, 0.76], [1.8, 0.83], [0, 0.84], [-2.25, 0.8]],
  hwMax: [[2.25, 0.86], [1.2, 0.91], [0, 0.915], [-1.5, 0.91], [-2.25, 0.88]],
  yMax: [[2.25, 0.6], [1.5, 0.7], [0, 0.72], [-2.25, 0.76]],
  hwBot: [[2.25, 0.84], [0, 0.875], [-2.25, 0.84]],
  nTop: [[2.25, 7], [1.0, 7], [0.6, 3.8], [-1.6, 3.8], [-2.25, 5]],
  planF: { zc: 1.65, n: 2.8 },
  planR: { zc: -1.85, n: 3.6 },
  axles: [1.32, -1.32],
  wheelR: 0.355,
  archR: 0.43,
  deform: (z, y) => {
    if (z > 1.65) {
      const w = Math.min(1, (z - 1.65) / 0.6) ** 1.6;
      const d = y - 0.6;
      return -w * (d > 0 ? 1.2 : 0.8) * d * d;
    }
    if (z < -1.85) {
      const w = Math.min(1, (-1.85 - z) / 0.4) ** 1.4;
      return w * 0.18 * Math.max(0, y - 0.9);
    }
    return 0;
  },
};

// Mercedes C / E-class style executive saloon: the saloon body, a touch wider with a blunter nose.
const PREMIUM: BodySpec = {
  ...SEDAN,
  hwMax: [[2.35, 0.88], [1.2, 0.915], [0, 0.92], [-1.5, 0.915], [-2.35, 0.885]],
  planF: { zc: 1.55, n: 2.5 },
};

// Honda Vezel / HR-V class crossover hatch: short, tall glasshouse, raked tailgate.
const HATCH: BodySpec = {
  zMin: -2.15,
  zMax: 2.15,
  top: [[2.15, 0.86], [2.05, 0.92], [1.8, 0.98], [1.4, 1.03], [1.0, 1.07], [0.85, 1.09], [0.45, 1.36], [0.15, 1.54], [-0.2, 1.58], [-1.0, 1.56], [-1.6, 1.5], [-1.95, 1.38], [-2.15, 1.22]],
  belt: [[2.15, 0.84], [2.0, 0.88], [1.7, 0.94], [1.3, 1.0], [0.9, 1.04], [0.0, 1.07], [-1.0, 1.11], [-1.6, 1.14], [-1.95, 1.12], [-2.15, 1.08]],
  bot: [[2.15, 0.4], [1.95, 0.3], [1.7, 0.27], [0, 0.27], [-1.8, 0.29], [-2.15, 0.42]],
  hwBelt: [[2.15, 0.74], [1.7, 0.81], [0, 0.82], [-2.15, 0.77]],
  hwMax: [[2.15, 0.84], [1.2, 0.885], [0, 0.89], [-1.5, 0.885], [-2.15, 0.85]],
  yMax: [[2.15, 0.66], [1.5, 0.76], [0, 0.78], [-2.15, 0.82]],
  hwBot: [[2.15, 0.78], [0, 0.82], [-2.15, 0.78]],
  nTop: [[2.15, 5], [1.0, 5], [0.6, 3.4], [-1.5, 3.4], [-2.15, 4]],
  planF: { zc: 1.6, n: 2.6 },
  planR: { zc: -1.8, n: 3.4 },
  axles: [1.3, -1.3],
  wheelR: 0.335,
  archR: 0.41,
  deform: (z, y) => {
    if (z > 1.6) {
      const w = Math.min(1, (z - 1.6) / 0.55) ** 1.6;
      const d = y - 0.6;
      return -w * (d > 0 ? 1.2 : 0.8) * d * d;
    }
    if (z < -1.8) {
      const w = Math.min(1, (-1.8 - z) / 0.35) ** 1.4;
      return w * 0.3 * Math.max(0, y - 0.9);
    }
    return 0;
  },
};

// Toyota Alphard / Vellfire class MPV: tall box, short sloping nose, sliding rear doors.
const MPV: BodySpec = {
  zMin: -2.47,
  zMax: 2.47,
  // Alphard / Vellfire class: tall upright nose, short high bonnet, slab sides, sharp beltline
  top: [[2.47, 1.03], [2.42, 1.07], [2.25, 1.12], [1.95, 1.2], [1.62, 1.27], [1.45, 1.32], [1.2, 1.56], [0.9, 1.8], [0.6, 1.9], [0, 1.94], [-1.5, 1.93], [-2.2, 1.9], [-2.4, 1.84], [-2.47, 1.66]],
  // bonnet edge (shoulder) only a few cm under the bonnet crown: a crisp, nearly flat bonnet
  belt: [[2.47, 0.99], [2.42, 1.03], [2.25, 1.08], [1.95, 1.15], [1.62, 1.2], [1.45, 1.2], [1.2, 1.17], [0, 1.18], [-1.5, 1.2], [-2.2, 1.22], [-2.47, 1.2]],
  bot: [[2.47, 0.36], [2.3, 0.3], [2.0, 0.29], [0, 0.28], [-2.1, 0.3], [-2.47, 0.42]],
  hwBelt: [[2.47, 0.86], [2.0, 0.89], [0, 0.9], [-2.47, 0.88]],
  hwMax: [[2.47, 0.9], [1.5, 0.925], [0, 0.93], [-2.47, 0.91]],
  yMax: [[2.47, 0.6], [1.5, 0.62], [0, 0.62], [-2.47, 0.66]],
  hwBot: [[2.47, 0.88], [0, 0.91], [-2.47, 0.88]],
  nTop: [[2.47, 9], [1.5, 9], [1.2, 5], [-2.47, 5.5]],
  planF: { zc: 2.17, n: 4.2 },
  planR: { zc: -2.25, n: 4.5 },
  axles: [1.5, -1.5],
  wheelR: 0.37,
  archR: 0.43,
  deform: (z, y) => {
    if (z > 2.1) {
      // raked flat face (about 20 degrees), slightly rounded under the bumper
      const w = Math.min(1, (z - 2.1) / 0.37) ** 1.2;
      const d = y - 0.4;
      return -w * (d > 0 ? 0.3 * d + 0.08 * d * d : 0.6 * d * d);
    }
    if (z < -2.25) {
      const w = Math.min(1, (-2.25 - z) / 0.22) ** 1.4;
      return w * 0.1 * Math.max(0, y - 1.0);
    }
    return 0;
  },
};

// Toyota Hiace (H200) panel van: one-box, very short nose, raked screen, flat sides.
const VAN: BodySpec = {
  zMin: -2.35,
  zMax: 2.35,
  top: [[2.35, 0.92], [2.3, 0.99], [2.15, 1.08], [1.95, 1.14], [1.75, 1.22], [1.45, 1.55], [1.15, 1.88], [0.95, 1.97], [0.5, 2.0], [-2.0, 2.0], [-2.3, 1.97], [-2.35, 1.88]],
  belt: [[2.35, 0.9], [2.2, 0.96], [2.0, 1.03], [1.75, 1.09], [1.4, 1.12], [0, 1.14], [-2.35, 1.14]],
  bot: [[2.35, 0.42], [2.2, 0.33], [1.9, 0.31], [0, 0.31], [-2.2, 0.33], [-2.35, 0.42]],
  hwBelt: [[2.35, 0.74], [1.9, 0.8], [0, 0.82], [-2.35, 0.82]],
  hwMax: [[2.35, 0.8], [1.6, 0.84], [0, 0.845], [-2.35, 0.84]],
  yMax: [[2.35, 0.7], [1.5, 0.8], [0, 0.8], [-2.35, 0.8]],
  hwBot: [[2.35, 0.76], [0, 0.8], [-2.35, 0.8]],
  nTop: [[2.35, 5], [1.6, 5], [1.0, 5.5], [-2.35, 6]],
  planF: { zc: 2.0, n: 2.4 },
  planR: { zc: -2.22, n: 5 },
  axles: [1.4, -1.17],
  wheelR: 0.32,
  archR: 0.4,
  deform: (z, y) => {
    if (z > 2.0) {
      const w = Math.min(1, (z - 2.0) / 0.35) ** 1.5;
      const d = y - 0.62;
      return -w * 0.7 * d * d;
    }
    return 0;
  },
};

// Isuzu NPR / ELF-style cab-over lorry cab (the rest of the lorry is built in lorry.ts).
const CAB: BodySpec = {
  zMin: -0.85,
  zMax: 0.95,
  top: [[0.95, 1.16], [0.93, 1.3], [0.9, 1.37], [0.86, 1.44], [0.72, 1.92], [0.62, 2.1], [0.45, 2.17], [-0.7, 2.18], [-0.82, 2.14], [-0.85, 2.06]],
  belt: [[0.95, 1.13], [0.86, 1.3], [0.6, 1.38], [0, 1.4], [-0.85, 1.4]],
  bot: [[0.95, 0.52], [0.85, 0.44], [0, 0.44], [-0.85, 0.46]],
  hwBelt: [[0.95, 0.86], [0.7, 0.93], [-0.85, 0.93]],
  hwMax: [[0.95, 0.9], [0.6, 0.95], [-0.85, 0.95]],
  yMax: [[0.95, 0.9], [0, 0.9], [-0.85, 0.9]],
  hwBot: [[0.95, 0.88], [0, 0.93], [-0.85, 0.93]],
  nTop: [[0.95, 6], [-0.85, 6]],
  planF: { zc: 0.72, n: 3.4 },
  planR: { zc: -0.79, n: 8 },
  axles: [0.02],
  wheelR: 0.39,
  archR: 0.46,
};

export const SPECS: Record<ModelStyle, BodySpec> = { prius: PRIUS, altis: ALTIS, sedan: SEDAN, suv: SUV, premium: PREMIUM, hatch: HATCH, mpv: MPV, van: VAN, cab: CAB };

/** Per-style trim and fascia settings. */
export type WheelDesign = 'twin' | 'five' | 'steel' | 'aero' | 'alloy';
export const STYLE_CFG: Record<ModelStyle, { lift: number; ty: number; tip: number; sill: number; cl: number; rearSeats: boolean; fin: boolean; rails: boolean; wheel: WheelDesign; plateF: number; plateR: number; rim?: number }> = {
  prius: { lift: 0, ty: 0.88, tip: 1.02, sill: 0.27, cl: 0.46, rearSeats: true, fin: true, rails: false, wheel: 'aero', plateF: 0.472, plateR: 0.605, rim: 0.62 },
  altis: { lift: 0, ty: 0.88, tip: 1.02, sill: 0.27, cl: 0.5, rearSeats: true, fin: true, rails: false, wheel: 'alloy', plateF: ALTIS_PLATE_F, plateR: ALTIS_PLATE_R, rim: 0.63 },
  sedan: { lift: 0, ty: 0.88, tip: 1.02, sill: 0.27, cl: 0.5, rearSeats: true, fin: true, rails: false, wheel: 'twin', plateF: 0.37, plateR: 0.63, rim: 0.64 },
  premium: { lift: 0, ty: 0.88, tip: 1.02, sill: 0.27, cl: 0.5, rearSeats: true, fin: true, rails: false, wheel: 'five', plateF: 0.37, plateR: 0.63, rim: 0.68 },
  suv: { lift: 0.14, ty: 1.0, tip: 1.02, sill: 0.36, cl: 0.58, rearSeats: true, fin: true, rails: true, wheel: 'five', plateF: 0.53, plateR: 0.86, rim: 0.66 },
  hatch: { lift: 0.12, ty: 1.0, tip: 0.95, sill: 0.34, cl: 0.56, rearSeats: true, fin: true, rails: false, wheel: 'five', plateF: 0.5, plateR: 0.82, rim: 0.63 },
  mpv: { lift: 0.18, ty: 1.08, tip: 0.85, sill: 0.36, cl: 0.62, rearSeats: true, fin: true, rails: false, wheel: 'twin', plateF: 0.26, plateR: 0.8, rim: 0.7 },
  van: { lift: 0.3, ty: 0.9, tip: 0.4, sill: 0.38, cl: 0.7, rearSeats: false, fin: false, rails: false, wheel: 'steel', plateF: 0.62, plateR: 0.62 },
  cab: { lift: 0.5, ty: 0.9, tip: 0.2, sill: 0.5, cl: 0.95, rearSeats: false, fin: false, rails: false, wheel: 'steel', plateF: 0.6, plateR: 0.6 },
};

/** Glazing layout per style (z boundaries of the screens, the pillar positions). */
interface Glazing {
  tRail: number;
  cowl: number;
  screenTop: number;
  roofRear: number;
  rearGlassEnd: number;
  /** DLO: front limit, B pillar centre, rear-door / quarter divider, quarter rear edge at the belt. */
  dloFront: number;
  bPillar: number;
  bW: number;
  divider: number;
  dloRear: (y: number) => number;
  /** Width of the black pillar between the rear door glass and the quarter light. */
  divW?: number;
  /** Door overrides: front door front edge, rear door (or sliding door) rear edge; no rear door. */
  fdF?: number;
  rdR?: number;
  noRear?: boolean;
  handles?: number[];
}

const GLAZING: Record<ModelStyle, Glazing> = {
  prius: { tRail: 0.225, cowl: 0.93, screenTop: 0.08, roofRear: -1.02, rearGlassEnd: -2.0, dloFront: 0.86, bPillar: -0.44, bW: 0.11, divider: -1.3, divW: 0.07, dloRear: (y) => -1.9 + (y - 1.06) * 2.4 },
  altis: { tRail: ALTIS_GL.tRail, cowl: ALTIS_GL.cowl, screenTop: ALTIS_GL.screenTop, roofRear: ALTIS_GL.roofRear, rearGlassEnd: ALTIS_GL.rearGlassEnd, dloFront: ALTIS_GL.dloFront, bPillar: ALTIS_GL.bPillar, bW: ALTIS_GL.bW, divider: ALTIS_GL.split, divW: ALTIS_GL.splitW, dloRear: ALTIS_GL.dloRear, fdF: 0.94 },
  sedan: { tRail: 0.25, cowl: 0.95, screenTop: 0.02, roofRear: -0.98, rearGlassEnd: -1.62, dloFront: 0.88, bPillar: -0.38, bW: 0.1, divider: -1.12, divW: 0.04, dloRear: (y) => -1.36 + (y - 1.0) * 0.9 },
  suv: { tRail: 0.27, cowl: 0.9, screenTop: 0.18, roofRear: -1.95, rearGlassEnd: -2.22, dloFront: 0.82, bPillar: -0.36, bW: 0.11, divider: -1.18, dloRear: (y) => -1.88 + (y - 1.14) * 0.6 },
  premium: { tRail: 0.25, cowl: 0.95, screenTop: 0.02, roofRear: -0.98, rearGlassEnd: -1.62, dloFront: 0.88, bPillar: -0.38, bW: 0.1, divider: -1.12, divW: 0.04, dloRear: (y) => -1.36 + (y - 1.0) * 0.9 },
  hatch: { tRail: 0.27, cowl: 0.85, screenTop: 0.12, roofRear: -1.55, rearGlassEnd: -2.04, dloFront: 0.78, bPillar: -0.38, bW: 0.1, divider: -1.12, divW: 0.05, dloRear: (y) => -1.62 + (y - 1.1) * 0.9 },
  mpv: { tRail: 0.28, cowl: 1.55, screenTop: 0.55, roofRear: -2.36, rearGlassEnd: -2.47, dloFront: 1.45, bPillar: 0.45, bW: 0.12, divider: -0.95, divW: 0.1, dloRear: () => -2.28, fdF: 1.02, rdR: -0.97 },
  van: { tRail: 0.3, cowl: 1.75, screenTop: 1.0, roofRear: -2.24, rearGlassEnd: -2.35, dloFront: 1.55, bPillar: 0.62, bW: 0.1, divider: -0.55, dloRear: () => 0.66, fdF: 1.64, rdR: -0.55, handles: [0.82, -0.4] },
  cab: { tRail: 0.33, cowl: 0.86, screenTop: 0.6, roofRear: -9, rearGlassEnd: -10, dloFront: 0.56, bPillar: -0.62, bW: 0.06, divider: -5, dloRear: () => -0.58, fdF: 0.64, rdR: -0.66, noRear: true, handles: [-0.45] },
};

// ---------------------------------------------------------------- regions

/** Flat material swatches in the last texture rows (carBody SW): inlaid parts of the body mesh sit on one each. */
const sw = (hex: string, orm: Orm, e?: [number, number, number]): Region => ({ rgb: rgb(hex), a: 1, orm, e });
const SWATCHES: Region[] = [
  PAINT,
  sw('#060708', [1, 0.08, 0]), // gloss black
  sw('#101112', [0, 0.55, 0]), // satin black plastic
  sw('#070707', RUBBER_ORM),
  sw('#e8ecef', CHROME_ORM),
  sw('#f2f4f6', [0.3, 0.1, 1], [0.5, 0.48, 0.42]), // lamp reflector
  sw('#f4f8ff', [0, 0.3, 0], [1, 1, 1]), // white LED
  sw('#16181b', [0.6, 0.3, 0.4]), // lamp tub
  sw('#6e0a10', [0.5, 0.25, 0.3], [0.45, 0, 0]), // red reflector
  sw('#d9861c', [0.6, 0.2, 0.5], [0.35, 0.18, 0]), // amber
  sw('#1c2630', [1, 0.04, 0.2], [1, 0.95, 0.8]), // projector lens
  sw('#b8bcc0', [0.8, 0.3, 0.6]), // silver
  sw('#020202', [0, 0.9, 0]), // floor of a shut line
  sw('#ff5546', [0, 0.3, 0], [1, 0.08, 0.05]), // red LED
  sw('#e9ecee', [0.4, 0.25, 0.2]), // white reflector
  sw('#0b0c0d', [0, 0.7, 0]), // grille mesh
];

/** Body styles whose near level is the skin cut into panels (carPanels.ts): where each one's definition lives. */
const CUT: Partial<Record<ModelStyle, {
  glazing: typeof altisGlazing;
  features: typeof altisFeatures;
  inlays: (shape: BodyShape) => { inlays: { g: THREE.BufferGeometry; sw: number }[] };
  /** The side-view shut lines, for the baked artwork of the lighter levels. */
  lines: (shape: BodyShape) => [number, number][][];
  /** Base grid of the near mesh: station spacing along the sides and round the ends, rows over the top and down the side. */
  grid?: { step: number; endStep: number; rows: [number, number] };
}>> = {
  prius: { glazing: priusGlazing, features: priusFeatures, inlays: priusInlays, lines: (sh) => { const O = priusOutlines(sh); return [O.doorFront, O.doorB, O.doorRear, O.sill, O.frontSeam, O.rearSeam]; } },
  altis: { glazing: altisGlazing, features: altisFeatures, inlays: altisInlays, lines: (sh) => { const O = altisOutlines(sh); return [O.doorFront, O.doorB, O.doorRear, O.sill]; }, grid: { step: 0.074, endStep: 0.044, rows: [13, 12] } },
};

/** Cut bodies: the glazing as distance fields (the same ones the near mesh is cut along). */
function cutRegionFn(style: ModelStyle, shape: BodyShape) {
  const G = CUT[style]!.glazing(shape);
  const GZ = GLAZING[style];
  const spec = shape.spec;
  const sp: SurfPt = { z: 0, t: 0, x: 0, y: 0, zd: 0, a: 0 };
  return (z: number, t: number, x: number, y: number): Region & { glass?: boolean } => {
    const k = swatchAt(spec, z, t);
    if (k >= 0) return SWATCHES[k];
    if (t > TB + 0.004) return UNDER;
    if (t >= TA) {
      const ay = shape.archY(z);
      if (t > TB - 0.004 && ay > 0 && y < ay + 0.001) return UNDER;
      return PAINT;
    }
    sp.z = z; sp.t = t; sp.x = x; sp.y = y; sp.zd = z;
    if (z < GZ.cowl + 0.04 && z > GZ.screenTop - 0.04) {
      const s = G.screen(sp);
      if (s < 0) return GLASS_IN;
      if (s < 0.034) return BLACK;
    }
    if (z < GZ.roofRear + 0.04 && z > GZ.rearGlassEnd - 0.04) {
      const r = G.rear(sp);
      if (r < 0) return GLASS_IN;
      if (r < 0.044) return BLACK;
    }
    if (G.dlo(sp) < 0) {
      for (const pane of G.panes) if (pane(sp) < 0) return GLASS_IN;
      return BLACK;
    }
    return PAINT;
  };
}

export function regionFn(style: ModelStyle, shape: BodyShape) {
  if (CUT[style]) return cutRegionFn(style, shape);
  const G = GLAZING[style];
  const spec = shape.spec;
  const archGap = (z: number, y: number) => {
    // inner lip of the wheel arch: a dark band just inside the arch edge
    const ay = shape.archY(z);
    return ay > 0 && y < ay + 0.001;
  };
  let lastZ = NaN, lastN = 3;
  return (z: number, t: number, _x: number, y: number, r: number): Region & { glass?: boolean } => {
    if (t > TB + 0.004) {
      const k = swatchAt(spec, z, t);
      return k >= 0 ? SWATCHES[k] : UNDER;
    }
    if (t < TA) {
      if (z !== lastZ) {
        lastZ = z;
        lastN = shape.section(z).nT;
      }
      t = linearT(lastN, t);
    }
    if (t >= TA) {
      if (t > TB - 0.004 && archGap(z, y)) return UNDER;
      return PAINT;
    }
    const above = -r;
    const SA = 2.2; // metres of arc per unit t in the top segment (approx.)
    if (t < G.tRail - 0.006) {
      // Screens and roof
      if (z < G.cowl && z > G.screenTop) {
        const edge = Math.min((z - G.screenTop) * 1.05, (G.cowl - z) * 1.1, (G.tRail - 0.006 - t) * SA);
        if (edge < 0.02) return BLACK;
        if (edge < 0.06) {
          // ceramic frit: dots fading out
          return edge < 0.035 ? BLACK : GLASS_IN;
        }
        return GLASS_IN;
      }
      if (z <= G.roofRear && z > G.rearGlassEnd) {
        const edge = Math.min((G.roofRear - z) * 1.3, (z - G.rearGlassEnd) * 1.6, (G.tRail - 0.006 - t) * SA);
        if (edge < 0.045) return BLACK;
        return GLASS_IN;
      }
      return PAINT;
    }
    // Side glass band between the roof rail and the beltline.
    const zr = G.dloRear(y);
    if (z > G.dloFront + 0.04 || z < zr - 0.025) return PAINT;
    if (above < 0.006) return PAINT;
    const fromRail = (t - G.tRail) * SA;
    if (fromRail < 0.008) return PAINT; // roof rail / A pillar in body colour
    if (Math.abs(z - G.bPillar) < G.bW / 2) return BLACK;
    if (Math.abs(z - G.divider) < (G.divW ?? 0.032) / 2) return BLACK;
    const inner = Math.min(fromRail - 0.008, above - 0.006, G.dloFront - z, z - zr);
    if (inner < 0.016) return BLACK;
    return GLASS_IN;
  };
}

// ---------------------------------------------------------------- layers

interface LayerCtx {
  style: ModelStyle;
  livery: ModelLivery;
  shape: BodyShape;
  A: (z: number) => number;
}

/** Ambient occlusion and lower-body shading, wheel-arch shadows, sill (belt chart, all styles). */
function aoLayer(c: LayerCtx): Layer {
  const { shape } = c;
  const len = shape.beltLen;
  return makeLayer('belt', [0, len, 0, 1.8], 90, (ctx, pass) => {
    if (pass !== 'color') return;
    // darker towards the sill
    const g = ctx.createLinearGradient(0, 0.15, 0, 0.42);
    g.addColorStop(0, 'rgba(0,0,0,0.45)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, len, 0.45);
    // soft shadow over each wheel arch
    for (const ax of shape.spec.axles) {
      for (const a of [c.A(ax)]) {
        for (const mir of [1]) {
          void mir;
          const rg = ctx.createRadialGradient(a, shape.spec.wheelR, shape.spec.archR * 0.95, a, shape.spec.wheelR, shape.spec.archR + 0.09);
          rg.addColorStop(0, 'rgba(0,0,0,0.35)');
          rg.addColorStop(1, 'rgba(0,0,0,0)');
          ctx.fillStyle = rg;
          ctx.fillRect(a - 0.6, 0, 1.2, 1.0);
        }
      }
    }
  });
}

/**
 * Road dirt (belt chart, any style): a film low on the body that thickens behind each wheel, speckle, stone chips on
 * the nose, and faint rain streaks down from the waist. It dulls the lacquer where it lies. Laid under the livery.
 */
function dirtLayer(c: LayerCtx): Layer {
  const { shape } = c;
  const len = shape.beltLen, spec = shape.spec;
  let seed = 7;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
  const spots: [number, number, number, number][] = [];
  for (let i = 0; i < 2600; i++) {
    const y = 0.16 + rnd() ** 1.8 * 0.36;
    spots.push([rnd() * len, y, 0.0015 + rnd() * 0.004, 0.08 + rnd() * 0.2]);
  }
  const chips: [number, number, number][] = [];
  for (let i = 0; i < 70; i++) chips.push([rnd() ** 1.5 * 0.8, 0.26 + rnd() * 0.44, 0.0008 + rnd() * 0.0014]);
  const streaks: [number, number, number, number][] = [];
  for (let i = 0; i < 150; i++) streaks.push([c.A(spec.axles[0] + 0.4) + rnd() * (c.A(spec.zMin + 0.4) - c.A(spec.axles[0] + 0.4)), 0.86 - rnd() * 0.12, 0.12 + rnd() * 0.3, 0.03 + rnd() * 0.05]);
  return makeLayer('belt', [0, len, 0, 1.1], 300, (ctx, pass) => {
    if (pass === 'emissive') return;
    const col = (a: number) => (pass === 'color' ? `rgba(104,96,84,${a})` : ormStyle([0.15, 0.8, 0], Math.min(1, a * 1.6)));
    // film: heavier toward the sill
    const g = ctx.createLinearGradient(0, 0.15, 0, 0.5);
    g.addColorStop(0, col(0.42));
    g.addColorStop(0.45, col(0.14));
    g.addColorStop(1, col(0));
    ctx.fillStyle = g;
    ctx.fillRect(0, 0.1, len, 0.4);
    // spray thrown back from each wheel
    for (const ax of spec.axles) {
      const a0 = c.A(ax - spec.archR + 0.04);
      for (let k = 0; k < 5; k++) {
        const rg = ctx.createRadialGradient(a0 + 0.1 + k * 0.1, 0.24, 0.02, a0 + 0.1 + k * 0.1, 0.24, 0.26 - k * 0.025);
        rg.addColorStop(0, col(0.2 - k * 0.03));
        rg.addColorStop(1, col(0));
        ctx.fillStyle = rg;
        ctx.fillRect(a0 - 0.2, 0.1, 1.1, 0.55);
      }
    }
    for (const [a, y, r, al] of spots) {
      ctx.fillStyle = col(al);
      ctx.beginPath();
      ctx.arc(a, y, r, 0, Math.PI * 2);
      ctx.fill();
    }
    // rain streaks: thin runs of washed dust down from the waist
    for (const [a, y, l, al] of streaks) {
      const sg = ctx.createLinearGradient(0, y, 0, y - l);
      sg.addColorStop(0, pass === 'color' ? `rgba(160,160,150,0)` : ormStyle([0.5, 0.5, 0], 0));
      sg.addColorStop(0.3, pass === 'color' ? `rgba(160,160,150,${al})` : ormStyle([0.5, 0.5, 0], al * 2));
      sg.addColorStop(1, pass === 'color' ? `rgba(120,112,100,0)` : ormStyle([0.5, 0.5, 0], 0));
      ctx.fillStyle = sg;
      ctx.fillRect(a, y - l, 0.004, l);
    }
    // stone chips on the nose: primer showing through
    for (const [a, y, r] of chips) {
      ctx.fillStyle = pass === 'color' ? 'rgba(52,56,62,0.9)' : ormStyle([0, 0.7, 0.2]);
      ctx.beginPath();
      ctx.arc(a, y, r, 0, Math.PI * 2);
      ctx.fill();
    }
  }, { defOrm: PAINT_ORM, passes: ['orm'] });
}

/** ComfortDelGro wordmark with its two-tone swoosh, left edge at `a`, baseline `b`. */
function cdgWordmark(ctx: Ctx, a: number, b: number, h: number, yellow: boolean) {
  const font = "700 $ 'Trebuchet MS', 'Arial', sans-serif";
  const comfort = yellow ? '#1f3f99' : '#ffffff';
  const delgro = yellow ? '#1f3f99' : '#f15a3a';
  let x = a;
  const big = h, small = h * 0.78;
  const part = (s: string, size: number, col: string) => {
    ctx.fillStyle = col;
    x += text(ctx, s, x, b, size, font, { italic: false });
  };
  part('C', big, comfort);
  part('OMFORT', small, comfort);
  const dStart = x;
  part('D', big, delgro);
  part('EL', small, delgro);
  part('G', big, delgro);
  part('RO', small, delgro);
  const end = x;
  // swoosh: an orange-red blade under DELGRO, a second (white / blue) blade under it
  const y0 = b - h * 0.16;
  ctx.fillStyle = '#ef6b23';
  ctx.beginPath();
  ctx.moveTo(dStart - h * 0.4, y0 - h * 0.42);
  ctx.quadraticCurveTo(dStart + (end - dStart) * 0.5, y0 - h * 0.05, end + h * 0.05, y0 + h * 0.02);
  ctx.lineTo(end - h * 0.05, y0 - h * 0.16);
  ctx.quadraticCurveTo(dStart + (end - dStart) * 0.5, y0 - h * 0.24, dStart - h * 0.4, y0 - h * 0.42);
  ctx.fill();
  ctx.fillStyle = yellow ? '#1f3f99' : '#ffffff';
  ctx.beginPath();
  ctx.moveTo(dStart - h * 0.25, y0 - h * 0.5);
  ctx.quadraticCurveTo(dStart + (end - dStart) * 0.55, y0 - h * 0.28, end - h * 0.1, y0 - h * 0.2);
  ctx.lineTo(end - h * 0.18, y0 - h * 0.3);
  ctx.quadraticCurveTo(dStart + (end - dStart) * 0.5, y0 - h * 0.38, dStart - h * 0.25, y0 - h * 0.5);
  ctx.fill();
}

function zigTile(ctx: Ctx, a: number, b: number, w: number, h: number, yellow: boolean) {
  // b = top edge
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.roundRect(a - 0.006, b - h - 0.006, w + 0.012, h + 0.012, 0.035);
  if (!yellow) ctx.fill();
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
  // icon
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
  } else {
    ctx.arc(a + w * 0.16, b + h * 0.45, h * 0.24, 0, Math.PI * 2);
  }
  ctx.fill();
}

/** Side layer for one side: shut lines, handle recesses, badges, fuel door and livery. */
function sideLayer(c: LayerCtx, side: 1 | -1): Layer {
  const { style, livery, shape } = c;
  const spec = shape.spec;
  const belt = (z: number) => shape.section(z).yB;
  const G = GLAZING[style];
  const rect: [number, number, number, number] = side > 0 ? [-spec.zMax - 0.2, -spec.zMin + 0.2, 0, 1.8] : [spec.zMin - 0.2, spec.zMax + 0.2, 0, 1.8];
  return makeLayer('side', rect, 420, (ctx, pass) => {
    // Draw in car z: flip a for the +x side so drawing coordinates are always (z, y).
    if (side > 0) ctx.scale(-1, 1);
    const fa = spec.axles[0], ra = spec.axles[spec.axles.length - 1];
    const archR = spec.archR;
    const sill = STYLE_CFG[style].sill;
    // Doors: front door from behind the front arch to the B pillar; rear door to the rear arch.
    // (the Prius keeps the door line its markings were laid out on)
    const fdF = G.fdF ?? (style === 'prius' ? 0.905 : fa - archR - 0.06);
    const fdR = G.bPillar + 0.005;
    const rdR = G.rdR ?? G.divider - 0.02;
    const arch = (z0: number, z1: number, axle: number, y0: number) => {
      // shut line hugging the arch: from (z0, y0) round above the arch to (z1, sill)
      const pts: [number, number][] = [];
      for (let i = 0; i <= 10; i++) {
        const ang = Math.PI * (0.92 - 0.42 * (i / 10));
        pts.push([axle + Math.cos(ang) * (archR + 0.07), spec.wheelR + Math.sin(ang) * (archR + 0.07)]);
      }
      return [[z0, y0] as [number, number], ...pts.filter((p) => p[0] < z0 && p[1] > sill), [z1, sill] as [number, number]];
    };
    void arch;
    const PO = CUT[style]?.lines(shape) ?? null;
    if (PO) {
      // the same lines the near mesh is cut along
      for (const l of PO) gap(ctx, pass, l, false, 0.0045);
    } else {
    // front door front edge (fender seam), slightly curved
    gap(ctx, pass, [[fdF + 0.02, belt(fdF) - 0.01], [fdF - 0.005, 0.62], [fdF + 0.01, sill + 0.02]]);
    // B pillar seam
    gap(ctx, pass, [[fdR, belt(fdR) - 0.005], [fdR - 0.01, 0.6], [fdR, sill + 0.02]]);
    // rear door rear edge: down from the belt, round the top of the rear arch, to the sill
    const rz = G.noRear ? fdR : G.rdR !== undefined ? rdR : ra + archR + 0.08;
    if (G.noRear) {
      // cab-over door: rear edge straight down to the step
    } else if (G.rdR !== undefined) gap(ctx, pass, [[rdR, belt(rdR) - 0.005], [rdR + 0.01, 0.7], [rdR, sill + 0.02]]);
    else gap(ctx, pass, [[rdR, belt(rdR) - 0.005], [rdR + 0.01, spec.wheelR + archR + 0.12], [rz - 0.06, spec.wheelR + archR + 0.06], [rz + 0.01, spec.wheelR + 0.15], [rz + 0.02, sill + 0.02]]);
    // door bottoms
    gap(ctx, pass, [[fdF + 0.01, sill + 0.02], [rz + 0.02, sill + 0.02]], false);
    if (style === 'van' || style === 'mpv') {
      // sliding-door track along the body side behind the rear door
      gap(ctx, pass, [[rdR - 0.02, belt(rdR) - 0.12], [spec.zMin + 0.35, belt(rdR) - 0.12]], false, 0.007);
    }
    }
    // Door handles: recess shadow under each handle (the handles are 3D)
    for (const hz of handleZ(style)) {
      const hy = belt(hz) - 0.1;
      if (pass === 'color') {
        const g = ctx.createRadialGradient(hz, hy - 0.01, 0.005, hz, hy - 0.01, 0.09);
        g.addColorStop(0, 'rgba(0,0,0,0.55)');
        g.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.ellipse(hz, hy - 0.008, 0.095, 0.035, 0, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    // Character line along the lower doors: light above, shade below
    if (pass === 'color' && !PO) {
      const cl0 = STYLE_CFG[style].cl;
      const cl = style === 'prius' ? (z: number) => 0.46 + (fa - z) * 0.05 : (z: number) => cl0 + (fa - z) * 0.01;
      ctx.lineWidth = 0.014;
      ctx.strokeStyle = 'rgba(255,255,255,0.22)';
      poly(ctx, [[fa - archR + 0.02, cl(fa - archR) + 0.009], [ra + archR - 0.02, cl(ra + archR) + 0.009]], false);
      ctx.stroke();
      const cg = ctx.createLinearGradient(0, 0.5, 0, 0.42);
      ctx.strokeStyle = 'rgba(0,0,0,0.26)';
      ctx.lineWidth = 0.035;
      void cg;
      poly(ctx, [[fa - archR + 0.02, cl(fa - archR) - 0.016], [ra + archR - 0.02, cl(ra + archR) - 0.016]], false);
      ctx.stroke();
      // rocker sill: a shadowed return under the doors, darker lower lip
      const rg = ctx.createLinearGradient(0, sill + 0.02, 0, sill - 0.09);
      rg.addColorStop(0, 'rgba(0,0,0,0.35)');
      rg.addColorStop(0.25, 'rgba(255,255,255,0.12)');
      rg.addColorStop(0.6, 'rgba(0,0,0,0.25)');
      rg.addColorStop(1, 'rgba(0,0,0,0.6)');
      ctx.fillStyle = rg;
      ctx.fillRect(fa - archR, sill - 0.09, ra + archR - (fa - archR), 0.11);
    }
    // Fuel door on the left (+x) rear quarter
    if (side > 0) {
      const fz = ra + 0.06, fy = belt(ra) - 0.2;
      gap(ctx, pass, [[fz - 0.075, fy - 0.06], [fz + 0.075, fy - 0.06], [fz + 0.075, fy + 0.06], [fz - 0.075, fy + 0.06], [fz - 0.075, fy - 0.06]], false, 0.0035);
      if (pass === 'color' && (livery === 'cdg' || livery === 'cdg_yellow')) {
        ctx.save();
        if (side > 0) ctx.scale(-1, 1);
        ctx.fillStyle = livery === 'cdg' ? '#ffffff' : '#222222';
        text(ctx, 'PETROL', -fz, fy + 0.006, 0.02, "700 $ 'Arial', sans-serif", { align: 'center' });
        text(ctx, 'ONLY', -fz, fy - 0.02, 0.02, "700 $ 'Arial', sans-serif", { align: 'center' });
        ctx.restore();
      }
    }
    // Everything below is text / livery: drawn un-mirrored at a = (side > 0 ? -z : z).
    ctx.save();
    if (side > 0) ctx.scale(-1, 1);
    const at = (z: number) => (side > 0 ? -z : z);
    if (pass === 'color') {
      // HYBRID badge on the front wing (Prius)
      if (style === 'prius') {
        const g = ctx.createLinearGradient(0, 0.7, 0, 0.73);
        g.addColorStop(0, '#8c939b');
        g.addColorStop(0.5, '#f3f5f7');
        g.addColorStop(1, '#7d848c');
        ctx.fillStyle = g;
        text(ctx, 'HYBRID', at(fdF + 0.17), 0.705, 0.026, "600 $ 'Arial', sans-serif", { align: 'center' });
      }
    }
    if (livery === 'cdg' || livery === 'cdg_yellow') {
      const yellow = livery === 'cdg_yellow';
      if (pass === 'color') {
        // COMFORTDELGRO across the front door (front of the text toward the car's front)
        const doorMid = (fdF + fdR) / 2 - 0.04;
        const wordW = 1.02;
        const front = side > 0 ? at(doorMid) - wordW / 2 : at(doorMid) - wordW / 2;
        cdgWordmark(ctx, front, 0.58, 0.13, yellow);
        // zig tile + BOOK NOW on the rear door, store badges toward the rear
        const tz = fdR - 0.34;
        const tw = 0.25, th = 0.32;
        const ta = at(tz) - tw / 2;
        zigTile(ctx, ta, 0.86, tw, th, yellow);
        ctx.fillStyle = yellow ? '#1f3f99' : '#ffffff';
        text(ctx, 'BOOK NOW', ta + tw / 2, 0.475, 0.058, "500 $ 'Arial Narrow', 'Arial', sans-serif", { align: 'center', maxW: 0.24 });
        const bw = 0.12, bh = 0.04;
        const ba = side > 0 ? ta + tw + 0.03 : ta - 0.03 - bw;
        storeBadge(ctx, ba, 0.76, bw, bh, 'Google Play', 'GET IT ON');
        storeBadge(ctx, ba, 0.708, bw, bh, 'App Store', 'Download on the');
        // operator's licence sticker low on the rear door and the taxi number on the rear wing
        ctx.fillStyle = 'rgba(255,255,255,0.92)';
        ctx.fillRect(at(G.divider + 0.2) - 0.035, 0.33, 0.07, 0.045);
        ctx.fillStyle = '#1a1a1a';
        text(ctx, 'LTA', at(G.divider + 0.2), 0.345, 0.018, "700 $ 'Arial', sans-serif", { align: 'center' });
      }
    }
    if (livery === 'police') policeSide(ctx, pass, at, fdF, fdR, G.divider, belt);
    ctx.restore();
  }, { side, defOrm: VINYL_ORM, passes: ['orm'] });
}

/** Driver's front door along the body (local z, front is +z): hinge at its front edge, length back to the B-pillar. */
export function driverDoorSpan(style: ModelStyle) {
  const G = GLAZING[style];
  const front = G.fdF ?? SPECS[style].axles[0] - 0.45;
  return { hingeZ: front, len: Math.max(0.8, front - G.bPillar) };
}

/** Where the door mirror sits along the body. */
function mirrorZ(style: ModelStyle) {
  return style === 'prius' ? 0.76 : style === 'altis' ? 0.79 : GLAZING[style].dloFront - 0.06;
}

export function handleZ(style: ModelStyle) {
  const G = GLAZING[style];
  return G.handles ?? [G.bPillar + 0.22, G.divider + 0.2];
}

const SPF_NAVY = '#1c2a6b';
const SPF_RED = '#ee4a2c';

/**
 * SPF Fast Response Car (Hyundai Elantra) side livery: chevron stripes (navy above the shoulder,
 * red-orange below) at the front wing and over the rear quarter, POLICE on the front door and the
 * police crest on the rear door.
 */
function policeSide(ctx: Ctx, pass: Pass, at: (z: number) => number, fdF: number, fdR: number, divider: number, belt: (z: number) => number) {
  if (pass === 'emissive') return;
  const chevron = (zA: number, yA: number, kUp: number, kDn: number, wUp: number, wDn: number, yTop: number) => {
    // upper (navy) arm leans back as it rises; lower (red) arm leans back as it falls
    if (yTop > yA) {
      poly(ctx, [[at(zA + wUp / 2), yA], [at(zA - wUp / 2), yA], [at(zA - wUp / 2 - kUp * (yTop - yA)), yTop], [at(zA + wUp / 2 - kUp * (yTop - yA)), yTop]]);
      fillPass(ctx, pass, SPF_NAVY, VINYL_ORM);
    }
    poly(ctx, [[at(zA + wDn / 2), yA], [at(zA - wDn / 2), yA], [at(zA - wDn / 2 - kDn * (yA - 0.15)), 0.15], [at(zA + wDn / 2 - kDn * (yA - 0.15)), 0.15]]);
    fillPass(ctx, pass, SPF_RED, VINYL_ORM);
  };
  // front wing: two red slashes from the lamp line down the bumper corner
  void chevron;
  if (pass !== 'color') return;
  // POLICE across the front door
  ctx.fillStyle = SPF_NAVY;
  text(ctx, 'POLICE', at((fdF + fdR) / 2 - 0.02), 0.5, 0.2, "800 $ 'Verdana', 'Arial', sans-serif", { align: 'center', maxW: Math.abs(fdF - fdR) - 0.2 });
  // Rear door: a plain stylised badge (navy shield, silver edge and star) - deliberately not the SPF crest
  const cz = at((fdR + divider) / 2 - 0.02), cy = 0.7;
  ctx.beginPath();
  ctx.moveTo(cz - 0.06, cy + 0.075);
  ctx.lineTo(cz + 0.06, cy + 0.075);
  ctx.lineTo(cz + 0.06, cy - 0.005);
  ctx.quadraticCurveTo(cz + 0.055, cy - 0.06, cz, cy - 0.085);
  ctx.quadraticCurveTo(cz - 0.055, cy - 0.06, cz - 0.06, cy - 0.005);
  ctx.closePath();
  ctx.fillStyle = SPF_NAVY;
  ctx.fill();
  ctx.strokeStyle = '#aab2bd';
  ctx.lineWidth = 0.008;
  ctx.stroke();
  ctx.fillStyle = '#e6e9ed';
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const ang = -Math.PI / 2 + (i / 10) * Math.PI * 2;
    const r = i % 2 ? 0.014 : 0.034;
    ctx.lineTo(cz + Math.cos(ang) * r, cy + 0.01 - Math.sin(ang) * r);
  }
  ctx.closePath();
  ctx.fill();
}

/**
 * Lamps, grilles and fascias drawn in the belt chart (a = distance round the belt from the nose
 * centre, b = height). Both halves read the same drawing, mirrored.
 */
function priusFascia(c: LayerCtx): Layer {
  const { shape, livery } = c;
  const O = priusOutlines(shape);
  const len = O.len;
  const A = O.A;
  return makeLayer('belt', [0, len, 0, 1.4], 420, (ctx, pass) => {
    // ---------- front
    // Lower intake: a wide black opening with horizontal slats (cut out and built in the near mesh)
    poly(ctx, O.intake);
    if (pass === 'color') {
      ctx.fillStyle = '#0b0c0d';
      ctx.fill();
      ctx.save();
      ctx.clip();
      ctx.fillStyle = '#23262a';
      for (const y of [0.262, 0.298, 0.334, 0.37]) ctx.fillRect(-0.7, y - 0.007, 1.4, 0.014);
      ctx.restore();
    } else fillPass(ctx, pass, '', [0.2, 0.6, 0]);
    // plate recess (the plate itself is a separate part)
    if (pass === 'color') {
      ctx.fillStyle = 'rgba(0,0,0,0.35)';
      ctx.fillRect(-0.28, 0.405, 0.56, 0.135);
    }
    // Upper grille slot under the badge: thin black V
    poly(ctx, O.slot);
    fillPass(ctx, pass, '#0b0c0d', [0.4, 0.4, 0]);
    // Toyota badge: chrome ellipse with blue hybrid backing
    ctx.beginPath();
    ctx.ellipse(0, 0.625, 0.088, 0.06, 0, 0, Math.PI * 2);
    if (pass === 'color') {
      const g = ctx.createLinearGradient(0, 0.58, 0, 0.67);
      g.addColorStop(0, '#5d6670');
      g.addColorStop(0.5, '#f4f7fa');
      g.addColorStop(1, '#8b939c');
      ctx.fillStyle = g;
      ctx.fill();
      ctx.beginPath();
      ctx.ellipse(0, 0.625, 0.076, 0.049, 0, 0, Math.PI * 2);
      const bg = ctx.createRadialGradient(-0.02, 0.64, 0.005, 0, 0.625, 0.06);
      bg.addColorStop(0, '#5ea4ff');
      bg.addColorStop(1, '#123f8c');
      ctx.fillStyle = bg;
      ctx.fill();
      ctx.strokeStyle = '#eef2f6';
      ctx.lineWidth = 0.008;
      ctx.beginPath();
      ctx.ellipse(0, 0.625, 0.056, 0.032, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.ellipse(0, 0.633, 0.018, 0.017, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.ellipse(0, 0.643, 0.045, 0.01, 0, 0, Math.PI * 2);
      ctx.stroke();
    } else fillPass(ctx, pass, '', CHROME_ORM);

    // Headlamp (the near mesh has the real unit behind a clear cover; this is what the lighter levels show)
    const cA = A(1.98), tipA = A(1.4);
    const guide = GUIDE(cA, O.yb) as [number, number][];
    poly(ctx, O.headlamp);
    if (pass === 'color') {
      const g = ctx.createLinearGradient(0, 0.58, 0, 0.86);
      g.addColorStop(0, '#30363d');
      g.addColorStop(0.5, '#8e979f');
      g.addColorStop(1, '#2a3037');
      ctx.fillStyle = g;
      ctx.fill();
      ctx.save();
      ctx.clip();
      const px = cA + 0.045, py = O.yb(px) - 0.058;
      const rg = ctx.createRadialGradient(px - 0.01, py + 0.01, 0.004, px, py, 0.04);
      rg.addColorStop(0, '#ffffff');
      rg.addColorStop(0.5, '#2a333c');
      rg.addColorStop(0.8, '#c9d0d6');
      rg.addColorStop(1, '#3b434b');
      ctx.fillStyle = rg;
      ctx.beginPath();
      ctx.arc(px, py, 0.04, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#c98a2c';
      poly(ctx, [[cA + 0.27, O.yb(cA + 0.27) - 0.02], [tipA - 0.03, O.yb(tipA) - 0.016], [tipA - 0.14, O.yb(tipA - 0.14) - 0.04], [cA + 0.3, O.yb(cA + 0.3) - 0.056]]);
      ctx.fill();
      ctx.restore();
      ctx.strokeStyle = '#f4f8ff';
      ctx.lineWidth = 0.008;
      ctx.lineCap = 'round';
      smoothPath(ctx, guide, false);
      ctx.stroke();
      ctx.lineWidth = 0.004;
      ctx.strokeStyle = '#1b1f23';
      poly(ctx, O.headlamp);
      ctx.stroke();
    } else if (pass === 'orm') {
      ctx.fillStyle = ormStyle(LENS_ORM);
      ctx.fill();
    } else {
      ctx.fillStyle = '#000';
      ctx.fill();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 0.016;
      smoothPath(ctx, guide, false);
      ctx.stroke();
      ctx.fillStyle = '#fff6dc';
      ctx.beginPath();
      ctx.arc(cA + 0.045, O.yb(cA + 0.045) - 0.058, 0.034, 0, Math.PI * 2);
      ctx.fill();
    }
    // Bumper pods: upright triangles of LEDs under the lamps' ticks
    poly(ctx, O.pod);
    if (pass === 'color') {
      ctx.fillStyle = '#dfe4e8';
      ctx.fill();
      ctx.strokeStyle = '#8a9299';
      ctx.lineWidth = 0.006;
      ctx.stroke();
    } else if (pass === 'orm') {
      ctx.fillStyle = ormStyle(LENS_ORM);
      ctx.fill();
    } else {
      ctx.fillStyle = '#cfd6dc';
      ctx.fill();
    }
    // bonnet edge
    gap(ctx, pass, O.bonnetEdge as [number, number][], false);

    // ---------- rear (a measured back from the tail centre)
    const R = (d: number) => len - d;
    const rc = O.rc;
    // the upright glass under the spoiler
    poly(ctx, O.lowerGlass);
    if (pass === 'color') {
      const g = ctx.createLinearGradient(0, 1.02, 0, 0.83);
      g.addColorStop(0, '#20272e');
      g.addColorStop(0.3, '#0b0f13');
      g.addColorStop(1, '#151b21');
      ctx.fillStyle = g;
      ctx.fill();
    } else fillPass(ctx, pass, '', GLASS_ORM);
    // Tail lamps: the arm along the belt and the tall blade down the corner
    const lines: [number, number][][] = [
      [[R(rc - 0.18), 1.0], [R(rc - 0.06), 1.012], [R(rc + 0.05), 1.022], [R(rc + 0.18), 1.036], [R(rc + 0.27), 1.047]],
      [[R(rc - 0.105), 0.965], [R(rc - 0.095), 0.9], [R(rc - 0.082), 0.87]],
      [[R(rc - 0.06), 0.71], [R(rc - 0.04), 0.6], [R(rc - 0.025), 0.5]],
    ];
    poly(ctx, O.tail);
    if (pass === 'color') {
      const g = ctx.createLinearGradient(0, 0.45, 0, 1.06);
      g.addColorStop(0, '#5a050b');
      g.addColorStop(0.4, '#b3121c');
      g.addColorStop(0.75, '#d72a2e');
      g.addColorStop(1, '#6e070d');
      ctx.fillStyle = g;
      ctx.fill();
      ctx.fillStyle = '#d8dde2';
      poly(ctx, O.tailClear);
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,120,120,0.85)';
      ctx.lineWidth = 0.008;
      for (const l of lines) {
        smoothPath(ctx, l, false);
        ctx.stroke();
      }
      ctx.strokeStyle = '#2a0306';
      ctx.lineWidth = 0.004;
      poly(ctx, O.tail);
      ctx.stroke();
    } else if (pass === 'orm') {
      ctx.fillStyle = ormStyle(LENS_ORM);
      ctx.fill();
    } else {
      ctx.fillStyle = '#5a0000';
      ctx.fill();
      ctx.strokeStyle = '#ff2020';
      ctx.lineWidth = 0.02;
      for (const l of lines) {
        smoothPath(ctx, l, false);
        ctx.stroke();
      }
    }
    // hatch shut line round the tailgate
    gap(ctx, pass, O.tailgate as [number, number][], false);
    // Toyota badge on the tailgate
    if (pass === 'color') {
      ctx.beginPath();
      ctx.ellipse(R(0), 0.77, 0.055, 0.038, 0, 0, Math.PI * 2);
      ctx.fillStyle = '#c7ced5';
      ctx.fill();
      ctx.beginPath();
      ctx.ellipse(R(0), 0.77, 0.046, 0.03, 0, 0, Math.PI * 2);
      ctx.fillStyle = '#1b4fa3';
      ctx.fill();
      ctx.fillStyle = 'rgba(0,0,0,0.35)';
      ctx.fillRect(R(0.28), 0.535, 0.56, 0.14); // plate recess
    }
    // Rear bumper: black lower part with reflectors
    poly(ctx, [[R(0), 0.33], [R(rc - 0.15), 0.34], [R(rc + 0.05), 0.3], [R(rc + 0.1), 0.2], [R(0), 0.2]]);
    fillPass(ctx, pass, '#0c0d0e', [0.2, 0.7, 0]);
    poly(ctx, [[R(rc - 0.05), 0.42], [R(rc - 0.02), 0.42], [R(rc + 0.04), 0.34], [R(rc + 0.01), 0.34]]);
    fillPass(ctx, pass, '#8e0b12', LENS_ORM, '#300000');
    void livery;
  }, { defOrm: PAINT_ORM, passes: ['orm', 'emissive'] });
}

/**
 * Corolla Altis (E210) face and tail in the belt chart, for the lighter levels and the uncut skin: the near mesh
 * has the same outlines as real openings with the units built in (vehicles/altisBody.ts).
 */
function altisFascia(c: LayerCtx): Layer {
  const { shape } = c;
  const O = altisOutlines(shape);
  const len = O.len;
  return makeLayer('belt', [0, len, 0, 1.4], 420, (ctx, pass) => {
    // ---------- front
    // lower grille: a wide black opening with slats
    poly(ctx, O.grille);
    if (pass === 'color') {
      ctx.fillStyle = '#0b0c0d';
      ctx.fill();
      ctx.save();
      ctx.clip();
      ctx.fillStyle = '#23262a';
      for (const y of ALTIS_SLATS) ctx.fillRect(-0.7, y - 0.006, 1.4, 0.012);
      ctx.restore();
    } else fillPass(ctx, pass, '', [0.2, 0.6, 0]);
    // corner brackets with the fog lamps
    poly(ctx, O.fogBracket);
    fillPass(ctx, pass, '#101112', [0, 0.55, 0]);
    ctx.beginPath();
    ctx.arc(O.fog[0], O.fog[1], O.fog[2] * 0.8, 0, Math.PI * 2);
    fillPass(ctx, pass, '#c9d1d8', [0.08, 0.2, 0.6]);
    // gloss bar between the lamps, bright strip under it, and the badge (the game's plain ellipse)
    poly(ctx, O.bar);
    fillPass(ctx, pass, '#060708', [1, 0.08, 0]);
    if (pass === 'color') {
      ctx.strokeStyle = '#c9d0d6';
      ctx.lineWidth = 0.007;
      poly(ctx, [[0.37, O.yb(0.37) - 0.04], [0.22, O.yb(0.22) - 0.05], [0.1, O.yb(0.1) - 0.062], [0, O.yb(0) - 0.086], [-0.1, O.yb(0.1) - 0.062], [-0.22, O.yb(0.22) - 0.05], [-0.37, O.yb(0.37) - 0.04]], false);
      ctx.stroke();
      const by = O.yb(0) - 0.046;
      ctx.beginPath();
      ctx.ellipse(0, by, 0.06, 0.03, 0, 0, Math.PI * 2);
      ctx.fillStyle = '#d5dbe0';
      ctx.fill();
      ctx.strokeStyle = '#4a5058';
      ctx.lineWidth = 0.006;
      ctx.beginPath();
      ctx.ellipse(0, by, 0.045, 0.02, 0, 0, Math.PI * 2);
      ctx.stroke();
    }
    // headlamps
    const guide = ALTIS_GUIDE(O) as [number, number][];
    poly(ctx, O.headlamp);
    if (pass === 'color') {
      const g = ctx.createLinearGradient(0, 0.56, 0, 0.86);
      g.addColorStop(0, '#30363d');
      g.addColorStop(0.5, '#8e979f');
      g.addColorStop(1, '#2a3037');
      ctx.fillStyle = g;
      ctx.fill();
      ctx.save();
      ctx.clip();
      for (const [da, r] of [[0.14, 0.03], [0.055, 0.027]]) {
        const px = O.cA + da, py = O.yb(px) - 0.05;
        const rg = ctx.createRadialGradient(px - 0.008, py + 0.008, 0.003, px, py, r);
        rg.addColorStop(0, '#ffffff');
        rg.addColorStop(0.5, '#2a333c');
        rg.addColorStop(0.8, '#c9d0d6');
        rg.addColorStop(1, '#3b434b');
        ctx.fillStyle = rg;
        ctx.beginPath();
        ctx.arc(px, py, r, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
      ctx.strokeStyle = '#f4f8ff';
      ctx.lineWidth = 0.007;
      ctx.lineCap = 'round';
      smoothPath(ctx, guide, false);
      ctx.stroke();
      ctx.lineWidth = 0.004;
      ctx.strokeStyle = '#1b1f23';
      poly(ctx, O.headlamp);
      ctx.stroke();
    } else if (pass === 'orm') {
      ctx.fillStyle = ormStyle(LENS_ORM);
      ctx.fill();
    } else {
      ctx.fillStyle = '#000';
      ctx.fill();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 0.014;
      smoothPath(ctx, guide, false);
      ctx.stroke();
      ctx.fillStyle = '#fff6dc';
      ctx.beginPath();
      ctx.arc(O.cA + 0.14, O.yb(O.cA + 0.14) - 0.05, 0.028, 0, Math.PI * 2);
      ctx.fill();
    }
    gap(ctx, pass, O.bonnetEdge as [number, number][], false);

    // ---------- rear (a measured back from the tail centre)
    const R = (d: number) => len - d;
    const rc = O.rc;
    const lines = ALTIS_TAIL_GUIDES(O) as [number, number][][];
    poly(ctx, O.garnish);
    fillPass(ctx, pass, '#060708', [1, 0.08, 0]);
    poly(ctx, O.tail);
    if (pass === 'color') {
      const g = ctx.createLinearGradient(0, 0.88, 0, 1.04);
      g.addColorStop(0, '#5a050b');
      g.addColorStop(0.5, '#b3121c');
      g.addColorStop(1, '#6e070d');
      ctx.fillStyle = g;
      ctx.fill();
      ctx.fillStyle = '#d8dde2';
      poly(ctx, O.tailClear);
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,120,120,0.85)';
      ctx.lineWidth = 0.008;
      for (const l of lines) {
        smoothPath(ctx, l, false);
        ctx.stroke();
      }
      ctx.strokeStyle = '#2a0306';
      ctx.lineWidth = 0.004;
      poly(ctx, O.tail);
      ctx.stroke();
      ctx.fillStyle = '#c9d0d6';
      ctx.fillRect(R(0.46), 0.897, 0.5, 0.008);
    } else if (pass === 'orm') {
      ctx.fillStyle = ormStyle(LENS_ORM);
      ctx.fill();
    } else {
      ctx.fillStyle = '#5a0000';
      ctx.fill();
      ctx.strokeStyle = '#ff2020';
      ctx.lineWidth = 0.018;
      for (const l of lines) {
        smoothPath(ctx, l, false);
        ctx.stroke();
      }
    }
    gap(ctx, pass, O.bootLid as [number, number][], false);
    if (pass === 'color') {
      // the game's plain badge on the lid, and the plate's recess
      ctx.beginPath();
      ctx.ellipse(R(0), 0.985, 0.05, 0.032, 0, 0, Math.PI * 2);
      ctx.fillStyle = '#c7ced5';
      ctx.fill();
    }
    poly(ctx, O.reflector);
    fillPass(ctx, pass, '#8e0b12', LENS_ORM, '#300000');
    // black valance under the bumper
    poly(ctx, [[R(0), 0.262], [R(rc + 0.1), 0.262], [R(rc + 0.24), 0.24], [R(rc + 0.32), 0.2], [R(0), 0.2]]);
    fillPass(ctx, pass, '#0e0f10', [0.2, 0.7, 0]);
  }, { defOrm: PAINT_ORM, passes: ['orm', 'emissive'] });
}

/** German executive-saloon face: one large chrome-framed grille with twin louvres and a round
 * star badge, and a wide lower intake with a chrome blade. */
function germanGrille(ctx: Ctx, pass: Pass) {
  const g: [number, number][] = [[0, 0.7], [0.36, 0.69], [0.42, 0.6], [0.4, 0.47], [0, 0.46]];
  const outline: [number, number][] = [...g, ...g.slice(1, -1).reverse().map(([a, b]) => [-a, b] as [number, number])];
  smoothPath(ctx, outline);
  if (pass === 'color') {
    ctx.fillStyle = '#0a0b0d';
    ctx.fill();
    ctx.save();
    ctx.clip();
    // fine diamond mesh behind the louvres
    ctx.fillStyle = '#2b2f34';
    for (let y = 0.47; y < 0.7; y += 0.024) for (let x = -0.42 + ((y * 41) % 2) * 0.012; x < 0.42; x += 0.024) ctx.fillRect(x, y, 0.008, 0.008);
    ctx.restore();
    ctx.strokeStyle = '#dfe4e8';
    ctx.lineWidth = 0.014;
    smoothPath(ctx, outline);
    ctx.stroke();
    // twin chrome louvres
    for (const y of [0.565, 0.6]) {
      ctx.fillStyle = '#e3e8ec';
      ctx.fillRect(-0.39, y, 0.78, 0.013);
      ctx.fillStyle = 'rgba(0,0,0,0.5)';
      ctx.fillRect(-0.39, y - 0.006, 0.78, 0.006);
    }
    // star badge
    ctx.beginPath();
    ctx.arc(0, 0.585, 0.06, 0, Math.PI * 2);
    ctx.fillStyle = '#cfd5da';
    ctx.fill();
    ctx.strokeStyle = '#7c848c';
    ctx.lineWidth = 0.006;
    ctx.stroke();
    ctx.strokeStyle = '#3c4249';
    ctx.lineWidth = 0.008;
    ctx.beginPath();
    for (let k = 0; k < 3; k++) {
      const a = Math.PI / 2 + (k * Math.PI * 2) / 3;
      ctx.moveTo(0, 0.585);
      ctx.lineTo(Math.cos(a) * 0.05, 0.585 + Math.sin(a) * 0.05);
    }
    ctx.stroke();
  } else if (pass === 'orm') {
    ctx.fillStyle = ormStyle([0.3, 0.35, 0.6]);
    ctx.fill();
  }
  // wide lower intake with a chrome blade
  poly(ctx, [[-0.55, 0.36], [0.55, 0.36], [0.6, 0.22], [-0.6, 0.22]]);
  fillPass(ctx, pass, '#0c0d0f', [0.3, 0.6, 0]);
  if (pass === 'color') {
    ctx.fillStyle = '#d5dbe0';
    ctx.fillRect(-0.5, 0.29, 1.0, 0.012);
  }
}

/**
 * Van / lorry-cab face: rectangular headlamps at the corners, a full-width black grille band with
 * chrome slats between them, and a grey bumper with the plate recess and fog lamps.
 */
function boxFascia(c: LayerCtx): Layer {
  const { shape, A, style } = c;
  const len = shape.beltLen;
  const cab = style === 'cab';
  const cA = A(shape.spec.zMax - (cab ? 0.12 : 0.3));
  const y0 = cab ? 0.82 : 0.74, y1 = cab ? 1.02 : 0.95;
  return makeLayer('belt', [0, len, 0, 2.3], 360, (ctx, pass) => {
    // grille band
    poly(ctx, [[-cA + 0.32, y1 + (cab ? 0.22 : 0.02)], [cA - 0.32, y1 + (cab ? 0.22 : 0.02)], [cA - 0.3, y0 + 0.02], [-cA + 0.3, y0 + 0.02]]);
    fillPass(ctx, pass, '#121417', [0.35, 0.45, 0.1]);
    if (pass === 'color') {
      for (let y = y0 + 0.06; y < y1 + (cab ? 0.2 : 0.0); y += 0.05) {
        ctx.fillStyle = '#9aa2a9';
        ctx.fillRect(-cA + 0.34, y, 2 * cA - 0.68, 0.012);
      }
      ctx.fillStyle = '#d8dde1';
      ctx.fillRect(-0.22, y1 - 0.06, 0.44, 0.05);
      ctx.fillStyle = '#20252a';
      text(ctx, cab ? 'ISUZU' : 'TOYOTA', 0, y1 - 0.052, 0.04, "800 $ 'Arial', sans-serif", { align: 'center', maxW: 0.4 });
    }
    // headlamps wrapping the corners
    for (const s of [1, -1]) {
      const pts: [number, number][] = [[s * (cA - 0.3), y1], [s * (cA + 0.12), y1], [s * (cA + 0.14), y0], [s * (cA - 0.3), y0]];
      poly(ctx, pts);
      if (pass === 'color') {
        const g = ctx.createLinearGradient(0, y0, 0, y1);
        g.addColorStop(0, '#3a4148');
        g.addColorStop(0.5, '#d5dce3');
        g.addColorStop(1, '#4a525a');
        ctx.fillStyle = g;
        ctx.fill();
        for (const k of [0, 1]) {
          const cx = s * (cA - 0.2 + k * 0.17), cy = (y0 + y1) / 2;
          const rg = ctx.createRadialGradient(cx, cy, 0.004, cx, cy, 0.06);
          rg.addColorStop(0, '#ffffff');
          rg.addColorStop(0.6, '#a9b3bc');
          rg.addColorStop(1, '#3a4148');
          ctx.fillStyle = rg;
          ctx.beginPath();
          ctx.arc(cx, cy, 0.06, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.fillStyle = '#e39a2e';
        ctx.fillRect(s > 0 ? cA + 0.02 : -cA - 0.12, y0 + 0.01, 0.1, y1 - y0 - 0.02);
        ctx.strokeStyle = '#15181b';
        ctx.lineWidth = 0.01;
        poly(ctx, pts);
        ctx.stroke();
      } else if (pass === 'orm') {
        ctx.fillStyle = ormStyle(LENS_ORM);
        ctx.fill();
      } else {
        ctx.fillStyle = '#000';
        ctx.fill();
        ctx.fillStyle = '#fff6dc';
        ctx.fillRect(s * (cA - 0.2) - 0.06, y0 + 0.02, 0.26, y1 - y0 - 0.04);
      }
    }
    // bumper (grey plastic), plate recess, step / fog lamps
    const by1 = y0 - 0.04, by0 = cab ? 0.46 : 0.36;
    poly(ctx, [[-cA - 0.3, by1], [cA + 0.3, by1], [cA + 0.3, by0], [-cA - 0.3, by0]]);
    fillPass(ctx, pass, cab ? '#2d3135' : '#3a3e42', [0.2, 0.7, 0]);
    if (pass === 'color') {
      ctx.fillStyle = 'rgba(0,0,0,0.35)';
      ctx.fillRect(-0.3, by0 + 0.05, 0.6, by1 - by0 - 0.1);
      for (const s of [1, -1]) {
        ctx.fillStyle = '#c9d1d8';
        ctx.beginPath();
        ctx.ellipse(s * (cA - 0.05), (by0 + by1) / 2, 0.05, 0.03, 0, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    // rear: tall tail lamps at the corners (van), rear door shut lines and the handle
    if (!cab) {
      const R = (d: number) => len - d;
      const rc = len - A(shape.spec.zMin + 0.12);
      for (const s of [1, -1]) {
        void s;
        poly(ctx, [[R(rc - 0.02), 1.05], [R(rc + 0.14), 1.05], [R(rc + 0.14), 0.55], [R(rc - 0.02), 0.55]]);
        if (pass === 'color') {
          const g = ctx.createLinearGradient(0, 0.55, 0, 1.05);
          g.addColorStop(0, '#d9822b');
          g.addColorStop(0.3, '#b5121b');
          g.addColorStop(1, '#7a0a10');
          ctx.fillStyle = g;
          ctx.fill();
        } else if (pass === 'orm') {
          ctx.fillStyle = ormStyle(LENS_ORM);
          ctx.fill();
        } else {
          ctx.fillStyle = '#6a0000';
          ctx.fill();
        }
      }
      gap(ctx, pass, [[R(rc - 0.06), 1.85], [R(rc - 0.06), 0.42]], false);
      gap(ctx, pass, [[R(0), 1.85], [R(0), 0.42]], false);
      if (pass === 'color') {
        ctx.fillStyle = 'rgba(0,0,0,0.3)';
        ctx.fillRect(R(0.28), 0.5, 0.56, 0.14);
        ctx.fillStyle = '#26292c';
        ctx.fillRect(R(0.12), 0.9, 0.1, 0.03);
      }
      poly(ctx, [[R(0), 0.42], [R(rc + 0.2), 0.42], [R(rc + 0.2), 0.3], [R(0), 0.3]]);
      fillPass(ctx, pass, '#2b2f33', [0.2, 0.7, 0]);
    }
  }, { defOrm: PAINT_ORM, passes: ['orm', 'emissive'] });
}

/** Generic saloon / SUV / police fascia: slim LED headlamps, trapezoid grille, wide tails. */
/**
 * Alphard-type front decals around the geometry grille: tall swept headlamps from the grille's
 * top corners back into the wings (dark interior, chrome reflector, twin projectors, LED strip,
 * clear lens), bumper-corner recesses with chrome fangs and fog lamps, and a lower intake.
 */
function mpvFront(ctx: Ctx, pass: Pass, c: LayerCtx) {
  const { shape, A } = c;
  const zM = shape.spec.zMax;
  const cA = A(zM - 0.3), tip = A(zM - 0.78);
  const hl: [number, number][] = [
    [0.53, 0.955], [cA - 0.06, 0.975], [cA + 0.12, 1.0], [tip, 1.07], [tip + 0.04, 1.05],
    [tip - 0.1, 0.99], [cA + 0.1, 0.88], [cA - 0.02, 0.8], [0.6, 0.78], [0.54, 0.82],
  ];
  smoothPath(ctx, hl);
  if (pass === 'color') {
    const g = ctx.createLinearGradient(0, 0.78, 0, 1.02);
    g.addColorStop(0, '#0e1114');
    g.addColorStop(0.5, '#2a3037');
    g.addColorStop(1, '#14181c');
    ctx.fillStyle = g;
    ctx.fill();
    ctx.save();
    ctx.clip();
    // chrome reflector band along the upper half
    const cg = ctx.createLinearGradient(0, 0.9, 0, 1.02);
    cg.addColorStop(0, '#9aa3ab');
    cg.addColorStop(0.5, '#f2f5f7');
    cg.addColorStop(1, '#aab2b9');
    ctx.fillStyle = cg;
    smoothPath(ctx, [[0.54, 0.945], [cA + 0.1, 0.985], [tip - 0.02, 1.055], [tip - 0.1, 1.01], [cA + 0.06, 0.93], [0.56, 0.9]]);
    ctx.fill();
    // twin projectors in chrome cups
    for (const [px, py] of [[cA - 0.17, 0.86], [cA - 0.04, 0.875]] as [number, number][]) {
      const rg = ctx.createRadialGradient(px, py, 0.004, px, py, 0.045);
      rg.addColorStop(0, '#f4f8fb');
      rg.addColorStop(0.35, '#3a4249');
      rg.addColorStop(0.7, '#c5ccd2');
      rg.addColorStop(1, '#3d454c');
      ctx.fillStyle = rg;
      ctx.beginPath();
      ctx.arc(px, py, 0.042, 0, Math.PI * 2);
      ctx.fill();
    }
    // LED light guide along the lower edge, amber indicator at the outer end
    ctx.strokeStyle = '#f6f9ff';
    ctx.lineWidth = 0.011;
    smoothPath(ctx, [[0.6, 0.795], [cA - 0.02, 0.812], [cA + 0.1, 0.895], [tip - 0.12, 0.995]], false);
    ctx.stroke();
    ctx.fillStyle = '#c98a2c';
    smoothPath(ctx, [[tip - 0.1, 1.0], [tip - 0.01, 1.045], [tip - 0.05, 1.05], [tip - 0.14, 1.015]]);
    ctx.fill();
    // clear outer lens: a soft highlight along the top
    ctx.fillStyle = 'rgba(255,255,255,0.18)';
    smoothPath(ctx, [[0.55, 0.95], [cA + 0.12, 0.995], [tip, 1.065], [cA + 0.1, 0.98], [0.57, 0.935]]);
    ctx.fill();
    ctx.restore();
    ctx.strokeStyle = '#0a0c0e';
    ctx.lineWidth = 0.008;
    smoothPath(ctx, hl);
    ctx.stroke();
  } else if (pass === 'orm') {
    ctx.fillStyle = ormStyle(LENS_ORM);
    ctx.fill();
  } else {
    ctx.fillStyle = '#000';
    ctx.fill();
    ctx.fillStyle = '#fff6dc';
    for (const [px, py] of [[cA - 0.17, 0.86], [cA - 0.04, 0.875]] as [number, number][]) {
      ctx.beginPath();
      ctx.arc(px, py, 0.03, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 0.011;
    smoothPath(ctx, [[0.6, 0.795], [cA - 0.02, 0.812], [cA + 0.1, 0.895], [tip - 0.12, 0.995]], false);
    ctx.stroke();
  }
  // bumper corners: a slim dark recess with a chrome bar along its inner edge and the fog lamp
  const rec: [number, number][] = [[cA - 0.1, 0.56], [cA + 0.05, 0.6], [cA + 0.08, 0.52], [cA + 0.06, 0.3], [cA - 0.08, 0.28], [cA - 0.12, 0.33]];
  smoothPath(ctx, rec);
  fillPass(ctx, pass, '#0b0c0e', [0.25, 0.6, 0]);
  if (pass === 'color') {
    ctx.strokeStyle = '#d3d9de';
    ctx.lineWidth = 0.02;
    ctx.beginPath();
    ctx.moveTo(cA - 0.115, 0.34);
    ctx.lineTo(cA - 0.1, 0.55);
    ctx.stroke();
  }
  ctx.beginPath();
  ctx.arc(cA - 0.02, 0.4, 0.038, 0, Math.PI * 2);
  fillPass(ctx, pass, '#c9d1d8', [0.08, 0.2, 0.6]);
  // lower intake under the grille and a silver skid strip
  poly(ctx, [[-0.48, 0.28], [0.48, 0.28], [0.44, 0.18], [-0.44, 0.18]]);
  fillPass(ctx, pass, '#0c0d0f', [0.2, 0.7, 0]);
  poly(ctx, [[-0.4, 0.165], [0.4, 0.165], [0.38, 0.145], [-0.38, 0.145]]);
  fillPass(ctx, pass, '#aab2b9', [0.3, 0.35, 0.6]);
}

function genericFascia(c: LayerCtx): Layer {
  const { shape, A, style, livery } = c;
  const len = shape.beltLen;
  const suv = style === 'suv';
  const cfg = STYLE_CFG[style];
  const lift = cfg.lift;
  return makeLayer('belt', [0, len, 0, 1.6], 400, (ctx, pass) => {
    const cA = A(shape.spec.zMax - 0.35);
    if (style === 'premium') germanGrille(ctx, pass);
    else if (style === 'mpv') {
      // the grille itself is geometry (mpvGrille); a dark fill behind its edges
      const gr: [number, number][] = [[0, 0.93], [0.36, 0.93], [0.44, 0.84], [0.45, 0.42], [0.37, 0.33], [0, 0.33]];
      poly(ctx, [...gr, ...gr.slice(1, -1).reverse().map(([a, b]) => [-a, b] as [number, number])]);
      fillPass(ctx, pass, '#0b0c0e', [0.3, 0.6, 0]);
    } else {
      // grille
      // slim upper grille with a chrome bar and the badge
      poly(ctx, [[-0.34, 0.665 + lift], [0.34, 0.665 + lift], [0.39, 0.635 + lift], [-0.39, 0.635 + lift]]);
      fillPass(ctx, pass, '#0c0d0f', [0.4, 0.4, 0]);
      if (pass === 'color') {
        ctx.fillStyle = '#c9d0d6';
        ctx.fillRect(-0.36, 0.644 + lift, 0.72, 0.01);
      }
      // hexagonal lower grille with a chrome surround and horizontal slats (Hyundai "fluidic" face)
      const gr: [number, number][] = [[0, 0.52 + lift], [0.25, 0.52 + lift], [0.38, 0.45 + lift], [0.36, 0.28 + lift * 0.6], [0.26, 0.2 + lift * 0.6], [0, 0.2 + lift * 0.6]];
      const hex: [number, number][] = [...gr, ...gr.slice(1, -1).reverse().map(([a, b]) => [-a, b] as [number, number])];
      poly(ctx, hex);
      if (pass === 'color') {
        ctx.fillStyle = '#0c0d0f';
        ctx.fill();
        ctx.save();
        ctx.clip();
        ctx.strokeStyle = livery === 'police' ? '#353a40' : '#5b636c';
        ctx.lineWidth = 0.01;
        for (let y = 0.23; y < 0.52 + lift; y += 0.04) {
          ctx.beginPath();
          ctx.moveTo(-0.5, y + lift * 0.6);
          ctx.lineTo(0.5, y + lift * 0.6);
          ctx.stroke();
        }
        ctx.restore();
        ctx.strokeStyle = '#d3d9de';
        ctx.lineWidth = 0.016;
        poly(ctx, hex);
        ctx.stroke();
        // badge on the upper slot
        ctx.beginPath();
        ctx.ellipse(0, 0.648 + lift, 0.06, 0.03, 0, 0, Math.PI * 2);
        ctx.fillStyle = '#d5dbe0';
        ctx.fill();
        ctx.strokeStyle = '#4a5058';
        ctx.lineWidth = 0.006;
        ctx.beginPath();
        ctx.ellipse(0, 0.648 + lift, 0.045, 0.02, 0, 0, Math.PI * 2);
        ctx.stroke();
      } else if (pass === 'orm') {
        ctx.fillStyle = ormStyle([0.4, 0.4, 0.2]);
        ctx.fill();
      }
    }
    if (style === 'mpv') mpvFront(ctx, pass, c);
    else {
    // headlamps: long swept units from the grille corner back along the bonnet shut line deep
    // into the fender, narrowing to a point; a small projector and a chrome reflector inside
    const tip = A(shape.spec.zMax - cfg.tip);
    const hl: [number, number][] = [
      [0.46, 0.665 + lift], [cA - 0.1, 0.7 + lift], [cA + 0.12, 0.75 + lift], [tip, 0.84 + lift],
      [tip - 0.09, 0.8 + lift], [cA + 0.14, 0.69 + lift], [cA - 0.02, 0.62 + lift], [0.5, 0.6 + lift],
    ];
    smoothPath(ctx, hl);
    if (pass === 'color') {
      const g = ctx.createLinearGradient(0, 0.6 + lift, 0, 0.84 + lift);
      g.addColorStop(0, '#2a3037');
      g.addColorStop(0.45, '#aab3bc');
      g.addColorStop(1, '#3a4148');
      ctx.fillStyle = g;
      ctx.fill();
      ctx.save();
      ctx.clip();
      // chrome reflector bowl (high beam) and the projector lens (low beam)
      const rb = ctx.createRadialGradient(cA - 0.02, 0.67 + lift, 0.004, cA - 0.02, 0.665 + lift, 0.05);
      rb.addColorStop(0, '#ffffff');
      rb.addColorStop(0.6, '#c4ccd4');
      rb.addColorStop(1, '#59626b');
      ctx.fillStyle = rb;
      ctx.beginPath();
      ctx.ellipse(cA - 0.02, 0.665 + lift, 0.06, 0.04, 0.2, 0, Math.PI * 2);
      ctx.fill();
      const pl = ctx.createRadialGradient(cA - 0.17, 0.645 + lift, 0.002, cA - 0.17, 0.645 + lift, 0.03);
      pl.addColorStop(0, '#f8fbff');
      pl.addColorStop(0.5, '#6c7680');
      pl.addColorStop(1, '#151a1f');
      ctx.fillStyle = pl;
      ctx.beginPath();
      ctx.arc(cA - 0.17, 0.645 + lift, 0.028, 0, Math.PI * 2);
      ctx.fill();
      // dark inner bezel running back along the swept tail
      ctx.strokeStyle = '#3b434b';
      ctx.lineWidth = 0.014;
      smoothPath(ctx, [[cA - 0.2, 0.69 + lift], [cA + 0.13, 0.735 + lift], [tip - 0.05, 0.825 + lift]], false);
      ctx.stroke();
      ctx.restore();
      ctx.strokeStyle = '#1a1e22';
      ctx.lineWidth = 0.008;
      smoothPath(ctx, hl);
      ctx.stroke();
      // LED position strip along the lower edge
      ctx.strokeStyle = '#f4f8ff';
      ctx.lineWidth = 0.008;
      smoothPath(ctx, [[0.52, 0.612 + lift], [cA - 0.03, 0.632 + lift], [cA + 0.13, 0.708 + lift]], false);
      ctx.stroke();
    } else if (pass === 'orm') {
      ctx.fillStyle = ormStyle(LENS_ORM);
      ctx.fill();
    } else {
      ctx.fillStyle = '#000';
      ctx.fill();
      ctx.fillStyle = '#fff6dc';
      ctx.beginPath();
      ctx.arc(cA - 0.17, 0.645 + lift, 0.03, 0, Math.PI * 2);
      ctx.ellipse(cA - 0.02, 0.665 + lift, 0.06, 0.04, 0.2, 0, Math.PI * 2);
      ctx.fill();
    }
    // lower lip and triangular fog-lamp recesses at the bumper corners
    poly(ctx, [[-0.42, 0.19], [0.42, 0.19], [0.46, 0.16], [-0.46, 0.16]]);
    fillPass(ctx, pass, '#0c0d0f', [0.2, 0.7, 0]);
    const fogTri: [number, number][] = [[cA - 0.34, 0.24 + lift * 0.5], [cA + 0.04, 0.26 + lift * 0.5], [cA + 0.02, 0.43 + lift * 0.5]];
    poly(ctx, fogTri);
    fillPass(ctx, pass, '#0d0f11', [0.25, 0.6, 0]);
    ctx.beginPath();
    ctx.ellipse(cA - 0.06, 0.3 + lift * 0.5, 0.05, 0.028, 0.35, 0, Math.PI * 2);
    fillPass(ctx, pass, '#c9d1d8', [0.08, 0.2, 0.6]);
    if (pass === 'color') {
      ctx.strokeStyle = '#aeb6bd';
      ctx.lineWidth = 0.008;
      poly(ctx, fogTri);
      ctx.stroke();
      ctx.fillStyle = 'rgba(0,0,0,0.3)';
      if (suv) ctx.fillRect(-0.28, 0.4 + lift * 0.4, 0.56, 0.135);
    }
    }
    // rear: wide tail lamps wrapping the corners, boot/tailgate shut line
    const R = (d: number) => len - d;
    const rc = len - A(shape.spec.zMin + 0.3);
    const ty = cfg.ty;
    const tl: [number, number][] = [[R(rc - 0.5), ty + 0.07], [R(rc + 0.25), ty + 0.07], [R(rc + 0.28), ty + 0.02], [R(rc), ty - 0.06], [R(rc - 0.5), ty - 0.04]];
    smoothPath(ctx, tl);
    if (pass === 'color') {
      const g = ctx.createLinearGradient(0, ty - 0.06, 0, ty + 0.07);
      g.addColorStop(0, '#5c050b');
      g.addColorStop(0.5, '#c4151f');
      g.addColorStop(1, '#6d070d');
      ctx.fillStyle = g;
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,140,140,0.8)';
      ctx.lineWidth = 0.006;
      smoothPath(ctx, [[R(rc - 0.45), ty + 0.01], [R(rc), ty + 0.02], [R(rc + 0.22), ty + 0.04]], false);
      ctx.stroke();
    } else if (pass === 'orm') {
      ctx.fillStyle = ormStyle(LENS_ORM);
      ctx.fill();
    } else {
      ctx.fillStyle = '#7a0000';
      ctx.fill();
      ctx.strokeStyle = '#ff2a2a';
      ctx.lineWidth = 0.018;
      smoothPath(ctx, [[R(rc - 0.45), ty + 0.01], [R(rc), ty + 0.02], [R(rc + 0.22), ty + 0.04]], false);
      ctx.stroke();
    }
    gap(ctx, pass, [[R(rc - 0.5), ty + 0.1], [R(rc - 0.48), ty - 0.12], [R(0), ty - 0.13]]);
    if (pass === 'color') {
      ctx.fillStyle = 'rgba(0,0,0,0.3)';
      ctx.fillRect(R(0.28), ty - 0.32, 0.56, 0.14);
      ctx.beginPath();
      ctx.ellipse(R(0), ty - 0.05, 0.05, 0.032, 0, 0, Math.PI * 2);
      ctx.fillStyle = '#c7ced5';
      ctx.fill();
    }
    poly(ctx, [[R(0), 0.32 + lift * 0.4], [R(rc + 0.1), 0.32 + lift * 0.4], [R(rc + 0.15), 0.2], [R(0), 0.2]]);
    fillPass(ctx, pass, '#0e0f10', [0.2, 0.7, 0]);
    if (livery === 'police') {
      // red-orange slashes across the front bumper corners and the rear bumper corners

      if (pass === 'color') {
        ctx.fillStyle = SPF_NAVY;
        text(ctx, 'POLICE', R(0), ty - 0.17, 0.07, "800 $ 'Verdana', 'Arial', sans-serif", { align: 'center' });
      }
    }
  }, { defOrm: PAINT_ORM, passes: ['orm', 'emissive'] });
}

/** SPF bands wrapping the body sides and ends (kept off the bonnet and boot lid). */
function policeBands(c: LayerCtx): Layer {
  const { shape, A } = c;
  const spec = shape.spec;
  const len = shape.beltLen;
  // a along the belt, carried on round the tail corner past the last measured station
  const zc = spec.zMin + 0.3;
  const az = (z: number) => (z >= zc ? A(z) : A(zc) + (zc - z));
  const P = (z: number, y: number): [number, number] => [az(z), y];
  const L = makeLayer('belt', [0, len, 0, 1.6], 300, (ctx, pass) => {
    if (pass === 'emissive') return;
    const cA = A(spec.zMax - 0.35);
    // front: two wide red-orange stripes on each corner - one just inside the headlamp down to
    // the bumper's lower edge, one over the corner and fender (the fog lamp sits in the white
    // between); the fascia (lamps, grilles) is drawn over them
    poly(ctx, [[0.3, 0.08], [0.56, 0.08], [cA - 0.02, 0.66], [cA - 0.28, 0.66]]);
    fillPass(ctx, pass, SPF_RED, VINYL_ORM);
    poly(ctx, [[cA - 0.08, 0.08], [cA + 0.2, 0.08], [cA + 0.62, 0.84], [cA + 0.34, 0.84]]);
    fillPass(ctx, pass, SPF_RED, VINYL_ORM);
    // rear quarter: two forward-pointing chevrons side by side, navy above the shoulder line,
    // red-orange below it; the first crosses the C pillar and runs down behind the rear arch,
    // the second crosses the boot lid corner and the rear bumper corner
    const yS = 0.86, w = 0.28;
    for (const z0 of [-0.98, -1.55]) {
      poly(ctx, [P(z0 - 0.45, 1.5), P(z0 - 0.45 - w, 1.5), P(z0 - w, yS), P(z0, yS)]);
      fillPass(ctx, pass, SPF_NAVY, VINYL_ORM);
      poly(ctx, [P(z0, yS), P(z0 - w, yS), P(z0 - w - 0.66, 0.08), P(z0 - 0.66, 0.08)]);
      fillPass(ctx, pass, SPF_RED, VINYL_ORM);
    }
  }, { defOrm: VINYL_ORM, passes: ['orm'] });
  // (the Altis's shoulder is a ledge: let the bands run over it, still short of the bonnet and the boot lid)
  L.maxNy = c.style === 'altis' ? 0.85 : 0.6;
  return L;
}

/** Plan-view layer: bonnet shut lines, scuttle, roof (taxi / police roof markings). */
function topLayer(c: LayerCtx): Layer {
  const { shape, style, livery } = c;
  const spec = shape.spec;
  const G = GLAZING[style];
  return makeLayer('top', [-1, 1, spec.zMin, spec.zMax], 300, (ctx, pass) => {
    // bonnet shut lines along the wings and across behind the lamps
    const bz0 = G.cowl - 0.02, bz1 = spec.zMax - (style === 'prius' ? 0.3 : 0.2);
    if (bz1 - bz0 > 0.25 && !CUT[style]) {
      for (const sx of [-1, 1]) {
        gap(ctx, pass, [[sx * 0.66, bz0], [sx * 0.69, (bz0 + bz1) / 2], [sx * 0.62, bz1 - 0.05], [sx * 0.45, bz1]]);
      }
      gap(ctx, pass, [[-0.45, bz1], [0, bz1 + 0.04], [0.45, bz1]]);
    }
    // black scuttle panel with the wiper spindles at the base of the screen
    poly(ctx, [[-0.7, G.cowl + 0.005], [0.7, G.cowl + 0.005], [0.68, G.cowl - 0.035], [-0.68, G.cowl - 0.035]]);
    fillPass(ctx, pass, '#0d0e10', RUBBER_ORM);
    if (livery === 'police') {
      // navy bands in a V over the bonnet (the car's right is -x): one from the nose just right of
      // the badge straight back along the right edge to the right A-pillar base, one from the
      // nose just left of the badge sweeping diagonally back to the left A-pillar base
      const zf = spec.zMax + 0.05, zc = G.cowl - 0.03;
      poly(ctx, [[-0.36, zf], [-0.03, zf], [-0.5, zc], [-0.82, zc]]);
      fillPass(ctx, pass, SPF_NAVY, VINYL_ORM);
      poly(ctx, [[0.03, zf], [0.38, zf], [0.84, zc + 0.08], [0.82, zc], [0.54, zc]]);
      fillPass(ctx, pass, SPF_NAVY, VINYL_ORM);
      if (pass === 'color') {
        // POLICE between the bands, reading from the front
        ctx.save();
        ctx.translate(-0.04, 1.38);
        ctx.scale(1, -1);
        ctx.fillStyle = SPF_NAVY;
        text(ctx, 'POLICE', 0, 0, 0.15, "800 $ 'Verdana', 'Arial', sans-serif", { align: 'center', base: 'middle', maxW: 0.52 });
        ctx.restore();
      }
    }
  }, { defOrm: PAINT_ORM, passes: ['orm'] });
}

// ---------------------------------------------------------------- styles (geometry + textures)

export interface StyleAssets {
  style: ModelStyle;
  shape: BodyShape;
  near: THREE.BufferGeometry;
  glass: THREE.BufferGeometry;
  far: THREE.BufferGeometry;
  /** Interior shell drawn from the inside (back faces), so the cabin reads through the glass. */
  shell: THREE.BufferGeometry;
  /** Vertex-coloured trim + interior (palette material). */
  trim: THREE.BufferGeometry;
  /** Extra painted parts (mirrors, handles, spoiler) with uv on a plain paint texel. */
  paintParts: THREE.BufferGeometry;
  /** The body again as a few hundred triangles, for cars a long way off. */
  far2: THREE.BufferGeometry;
  /** The steering wheel at rest, in car space (parked, instanced cars; a driven car has it as its own turning node). */
  steer: THREE.BufferGeometry;
  /** Material for `glass` when the style has cut panes with their own tints (else the shared dark glass). */
  glassMat?: THREE.Material;
}

const styleAssets = new Map<ModelStyle, StyleAssets>();
const texSets = new Map<string, BakedTextures>();

export function getStyle(style: ModelStyle): StyleAssets {
  let s = styleAssets.get(style);
  if (s) return s;
  const spec = SPECS[style];
  const shape = makeShape(spec);
  const region = regionFn(style, shape);
  const isGlass = (z: number, t: number) => {
    const sec = shape.section(z);
    const p = { x: 0, y: 0 };
    shape.point(sec, t, p);
    // arc above belt (approx) for the side band
    const pb = { x: 0, y: 0 };
    shape.point(sec, TA, pb);
    const r = -Math.hypot(p.x - pb.x, p.y - pb.y);
    return Boolean((region(z, t, p.x, p.y, r) as { glass?: boolean }).glass);
  };
  const cut = CUT[style] ? cutNear(style, shape) : null;
  const nearG = cut ?? loftGeometry(shape, 100, [24, 15, 2], isGlass);
  const farG = loftGeometry(shape, 36, [9, 6, 1]);
  const shell = farG.body.clone();
  shell.translate(0, -0.7, 0).scale(0.975, 0.985, 0.985).translate(0, 0.7, 0);
  shell.deleteAttribute('uv');
  shell.computeVertexNormals();
  const paintParts = buildPaintParts(style, shape);
  const trim = buildTrim(style, shape);
  // Fewer draw calls: painted parts ride in the body mesh, the cabin shell in the trim mesh.
  const near = mergeGeometries([cut ? sequentialIndex(nearG.body) : nearG.body, sequentialIndex(paintParts)])!;
  const extra = style === 'mpv' ? [mpvGrille(nearG.body)] : [];
  const trimAll = mergeGeometries([trim, cut ? cutLining(style, shape) : part(flipWinding(shell), '#1a1b1d', PAL.fabric), ...extra])!;
  s = { style, shape, near, glass: nearG.glass!, far: farG.body, shell, trim: trimAll, paintParts, far2: loftGeometry(shape, 12, [3, 2, 1]).body, steer: steeringWheelStatic(cockpitSpec(style)), glassMat: cut ? paneMaterial() : undefined };
  styleAssets.set(style, s);
  return s;
}

/** Position, normal and one uv for every vertex: a piece of the body mesh on one swatch (0 = plain paint). */
function inlay(g: THREE.BufferGeometry, k: number, paintU: number) {
  const out = g.index ? g.toNonIndexed() : g;
  for (const key of Object.keys(out.attributes)) if (key !== 'position' && key !== 'normal') out.deleteAttribute(key);
  if (!out.getAttribute('normal')) out.computeVertexNormals();
  const n = out.getAttribute('position').count;
  const uv = new Float32Array(n * 2);
  const [u, v] = k ? swatchUV(k) : [paintU, 0.004];
  for (let i = 0; i < n; i++) uv.set([u, v], i * 2);
  out.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  return out;
}

/**
 * Cabin lining for a cut body: the skin again, coarse, with the window openings left open, turned inside out and
 * set 2 cm in. Pale headlining and pillars above the waist, dark trim below, so the cabin reads through the glass
 * and you can see out from a seat.
 */
function cutLining(style: ModelStyle, shape: BodyShape) {
  const GZ = GLAZING[style];
  const feats = CUT[style]!.features(shape).filter((F) => F.inside.glass?.inner !== undefined || F.name === 'screen' || F.name === 'rearScreen').map((F) => ({ ...F, res: 0.05, tol: 0.006, inside: {} }));
  const g = panelMesh(shape, panelStations(shape, 0.12, 0.1), [8, 5], feats).body;
  const pos = g.getAttribute('position') as THREE.BufferAttribute, nor = g.getAttribute('normal') as THREE.BufferAttribute;
  const n = pos.count;
  const col = new Float32Array(n * 3), uv = new Float32Array(n * 2);
  const head = new THREE.Color('#5e6165'), low = new THREE.Color('#141517');
  for (let i = 0; i < n; i += 3) {
    // inside out: swap two corners of every triangle, turn the normals, step in
    for (const a of [pos, nor]) {
      const x = a.getX(i + 1), y = a.getY(i + 1), z = a.getZ(i + 1);
      a.setXYZ(i + 1, a.getX(i + 2), a.getY(i + 2), a.getZ(i + 2));
      a.setXYZ(i + 2, x, y, z);
    }
  }
  for (let i = 0; i < n; i++) {
    const nx = nor.getX(i), ny = nor.getY(i), nz = nor.getZ(i);
    pos.setXYZ(i, pos.getX(i) - nx * 0.02, pos.getY(i) - ny * 0.02, pos.getZ(i) - nz * 0.02);
    nor.setXYZ(i, -nx, -ny, -nz);
    const z = pos.getZ(i), y = pos.getY(i);
    const c = y > shape.section(z).yB - 0.03 && z < GZ.cowl + 0.07 && z > GZ.rearGlassEnd - 0.05 ? head : low;
    col.set([c.r, c.g, c.b], i * 3);
    uv.set([(PAL.fabric + 0.5) / 8, 0.5], i * 2);
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  return g;
}

/** Near level of a cut body: the skin cut into panels, panes and lamp openings, with the lamp units built in. */
function cutNear(style: ModelStyle, shape: BodyShape) {
  const spec = shape.spec;
  const grid = CUT[style]!.grid ?? { step: 0.064, endStep: 0.042, rows: [14, 13] as [number, number] };
  const pm = panelMesh(shape, panelStations(shape, grid.step, grid.endStep), grid.rows, CUT[style]!.features(shape));
  const paintU = uOfZ(spec, -0.5);
  const { inlays } = CUT[style]!.inlays(shape);
  const parts = [pm.body, ...inlays.map((p) => inlay(p.g, p.sw, paintU))];
  // wheel-arch lips: the skin's edge turned in round each arch
  for (const ax of spec.axles) {
    for (const side of [1, -1] as const) {
      const pos: number[] = [], nor: number[] = [], uv: number[] = [];
      const N = 20;
      let prev: { p: THREE.Vector3; z: number } | null = null;
      for (let i = 0; i <= N; i++) {
        const z = ax + spec.archR * Math.cos((Math.PI * i) / N) * 0.999;
        const p = skinPoint(shape, z, TB, side).pos;
        if (prev) {
          const a = prev.p, b = p;
          const a2 = a.clone().setX(a.x - side * 0.03), b2 = b.clone().setX(b.x - side * 0.03);
          const tri = side > 0 ? [a, b, b2, a, b2, a2] : [a, b2, b, a, a2, b2];
          const zs = side > 0 ? [prev.z, z, z, prev.z, z, prev.z] : [prev.z, z, z, prev.z, prev.z, z];
          tri.forEach((q, k) => {
            pos.push(q.x, q.y, q.z);
            const ny = spec.wheelR - q.y, nz = ax - q.z, l = Math.hypot(ny, nz) || 1;
            nor.push(0, ny / l, nz / l);
            uv.push(uOfZ(spec, zs[k]), (side > 0 ? 0 : 0.5) + (TB - 0.02) * 0.5);
          });
        }
        prev = { p, z };
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
      g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
      parts.push(g);
    }
  }
  return { body: mergeGeometries(parts)!, glass: pm.glass };
}

/**
 * Alphard-type grille as geometry (an upright face gets too few texels in the baked body map):
 * a dark mesh panel and chrome bars, each vertex dropped onto the body surface by ray casts.
 */
function mpvGrille(body: THREE.BufferGeometry) {
  // Only the triangles under the grille outline can be hit by its rays (they run along -z inside
  // |x| < 0.55, 0.25 < y < 1.0), so cast against just those: the full body made this ~1 s.
  const src = body.index ? body.toNonIndexed() : body;
  const sp = src.attributes.position as THREE.BufferAttribute;
  const keep: number[] = [];
  for (let t = 0; t < sp.count; t += 3) {
    let x0 = Infinity, x1 = -Infinity, y0b = Infinity, y1b = -Infinity;
    for (let k = 0; k < 3; k++) {
      const x = sp.getX(t + k), y = sp.getY(t + k);
      x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0b = Math.min(y0b, y); y1b = Math.max(y1b, y);
    }
    if (x1 < -0.55 || x0 > 0.55 || y1b < 0.25 || y0b > 1.0) continue;
    for (let k = 0; k < 3; k++) keep.push(sp.getX(t + k), sp.getY(t + k), sp.getZ(t + k));
  }
  const sub = new THREE.BufferGeometry();
  sub.setAttribute('position', new THREE.Float32BufferAttribute(keep, 3));
  const mesh = new THREE.Mesh(sub, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }));
  mesh.updateMatrixWorld();
  const rc = new THREE.Raycaster();
  const dir = new THREE.Vector3(0, 0, -1);
  const hitCache = new Map<string, number>();
  const surfZ = (x: number, y: number) => {
    const key = `${x.toFixed(5)},${y.toFixed(5)}`;
    const c = hitCache.get(key);
    if (c !== undefined) return c;
    rc.set(new THREE.Vector3(x, y, 5), dir);
    const h = rc.intersectObject(mesh, false)[0];
    const z = h ? h.point.z : 2.3;
    hitCache.set(key, z);
    return z;
  };
  const V = (x: number, y: number, off: number) => [x, y, surfZ(x, y) + off];
  const y0 = 0.3, y1 = 0.95;
  // outline half-width: wide and flared at the bottom, narrowing under the bonnet edge
  const halfW = (y: number) => (y < 0.42 ? 0.5 - (0.42 - y) * 0.35 : y > 0.84 ? 0.475 - (y - 0.84) * 0.85 : 0.5 - (y - 0.42) * 0.06);
  const geo = (pos: number[], both = false) => {
    if (both) {
      const n = pos.length / 9;
      for (let i = 0; i < n; i++) {
        const t = pos.slice(i * 9, i * 9 + 9);
        pos.push(...t.slice(0, 3), ...t.slice(6, 9), ...t.slice(3, 6));
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.computeVertexNormals();
    return g;
  };
  // a strip across the face between heights ya..yb, `off` proud of the paint, inside the outline
  const strip = (ya: number, yb: number, off: number, inset = 0) => {
    const nx = 14, pos: number[] = [];
    const vt = (u: number, y: number) => V(u * (halfW(Math.min(y1, Math.max(y0, y))) - inset), y, off);
    for (let i = 0; i < nx; i++) {
      const u0 = -1 + (2 * i) / nx, u1 = -1 + (2 * (i + 1)) / nx;
      const a = vt(u0, ya), b = vt(u1, ya), c = vt(u1, yb), d = vt(u0, yb);
      pos.push(...a, ...b, ...c, ...a, ...c, ...d);
    }
    return geo(pos);
  };
  const parts: THREE.BufferGeometry[] = [];
  // dark recessed backing
  for (let y = y0; y < y1 - 1e-6; y += 0.065) parts.push(part(strip(y, Math.min(y1, y + 0.065), 0.003), '#08090a', PAL.rubber));
  // horizontal chrome bars set back inside the frame
  for (let y = y0 + 0.035; y < y1 - 0.03; y += 0.036) {
    parts.push(part(strip(y, y + 0.014, 0.016, 0.03), '#c4cbd1', PAL.chrome));
    parts.push(part(strip(y - 0.007, y, 0.011, 0.03), '#4a5158', PAL.chrome));
  }
  // vertical accents
  for (const u of [-0.5, 0, 0.5]) {
    const pos: number[] = [];
    for (let y = y0 + 0.03; y < y1 - 0.04; y += 0.05) {
      const ya = y, yb = Math.min(y1 - 0.03, y + 0.05);
      const xa = u * halfW(ya), xb = u * halfW(yb);
      const a = V(xa - 0.006, ya, 0.017), b = V(xa + 0.006, ya, 0.017), c = V(xb + 0.006, yb, 0.017), d = V(xb - 0.006, yb, 0.017);
      pos.push(...a, ...b, ...c, ...a, ...c, ...d);
    }
    parts.push(part(geo(pos), '#b5bcc3', PAL.chrome));
  }
  // chrome frame: a 4 cm face standing 3 cm proud, with inner walls down to the backing
  const loop: [number, number][] = [];
  for (let y = y0; y <= y1 + 1e-6; y += 0.05) loop.push([halfW(Math.min(y, y1)), Math.min(y, y1)]);
  const right = loop, left = [...loop].reverse().map(([x, y]) => [-x, y] as [number, number]);
  const ring: [number, number][] = [...right, ...left];
  const cx = 0, cy = (y0 + y1) / 2;
  const facePos: number[] = [], wallPos: number[] = [];
  const W = 0.04, OFF = 0.03;
  const outward = (x: number, y: number) => {
    const l = Math.hypot(x - cx, (y - cy) * 1.6) || 1;
    return [(x - cx) / l, ((y - cy) * 1.6) / l];
  };
  for (let i = 0; i < ring.length; i++) {
    const [ax, ay] = ring[i], [bx, by] = ring[(i + 1) % ring.length];
    const [oax, oay] = outward(ax, ay), [obx, oby] = outward(bx, by);
    const a = V(ax, ay, OFF), b = V(bx, by, OFF), c = V(bx + obx * W, by + oby * W, OFF), d = V(ax + oax * W, ay + oay * W, OFF);
    facePos.push(...a, ...b, ...c, ...a, ...c, ...d);
    const a0 = V(ax, ay, 0.003), b0 = V(bx, by, 0.003);
    wallPos.push(...a0, ...b0, ...b, ...a0, ...b, ...a);
    const c0 = V(bx + obx * W, by + oby * W, 0.0), d0 = V(ax + oax * W, ay + oay * W, 0.0);
    wallPos.push(...d0, ...c, ...c0, ...d0, ...d, ...c);
  }
  parts.push(part(geo(facePos, true), '#d3d9de', PAL.chrome));
  parts.push(part(geo(wallPos, true), '#7b838b', PAL.chrome));
  // badge
  const badge = new THREE.CircleGeometry(0.06, 20).scale(1.2, 0.95, 1);
  badge.translate(0, 0.86, surfZ(0, 0.86) + 0.026);
  parts.push(part(badge, '#e2e6ea', PAL.chrome));
  mesh.material.dispose();
  return mergeGeometries(parts.map((g) => (g.index ? g.toNonIndexed() : g)))!;
}

/** Give a non-indexed geometry a 0..n-1 index so it merges with indexed meshes. */
export function sequentialIndex(g: THREE.BufferGeometry) {
  const out = g.index ? g.toNonIndexed() : g.clone();
  const n = out.getAttribute('position').count;
  const idx = new (n > 65535 ? Uint32Array : Uint16Array)(n);
  for (let i = 0; i < n; i++) idx[i] = i;
  out.setIndex(new THREE.BufferAttribute(idx, 1));
  return out;
}

/** Inside-out copy: reversed triangles and normals, so a front-side material shows the inside. */
function flipWinding(g: THREE.BufferGeometry) {
  const out = g.index ? g.toNonIndexed() : g.clone();
  for (const k of ['position', 'normal']) {
    const a = out.getAttribute(k) as THREE.BufferAttribute;
    const arr = a.array as Float32Array;
    for (let i = 0; i < a.count; i += 3) {
      for (let c = 0; c < 3; c++) {
        const t = arr[(i + 1) * 3 + c];
        arr[(i + 1) * 3 + c] = arr[(i + 2) * 3 + c];
        arr[(i + 2) * 3 + c] = t;
      }
    }
    if (k === 'normal') for (let i = 0; i < arr.length; i++) arr[i] = -arr[i];
  }
  return out;
}

export function getTextures(style: ModelStyle, livery: ModelLivery): BakedTextures {
  const key = `${style}-${livery}`;
  let t = texSets.get(key);
  if (t) return t;
  const st = getStyle(style);
  const shape = st.shape;
  const c: LayerCtx = { style, livery, shape, A: shape.beltS };
  const layers = [aoLayer(c), ...(CUT[style] ? [dirtLayer(c)] : []), ...(livery === 'police' ? [policeBands(c)] : []), style === 'prius' ? priusFascia(c) : style === 'altis' ? altisFascia(c) : style === 'van' || style === 'cab' ? boxFascia(c) : genericFascia(c), topLayer(c), sideLayer(c, 1), sideLayer(c, -1)];
  const big = livery === 'cdg' || livery === 'cdg_yellow' || livery === 'police';
  const inp = { shape, width: big ? 2048 : 1536, height: big ? 1024 : 512, region: regionFn(style, shape), layers, paintOrm: PAINT_ORM };
  t = asyncBaker?.(style, inp) ?? bake(inp);
  texSets.set(key, t);
  return t;
}

/** Off-thread baking (carBakePool.ts registers it on the main thread; workers never do). */
let asyncBaker: ((style: ModelStyle, inp: BakeInput) => BakedTextures | null) | null = null;
export function setAsyncBaker(f: typeof asyncBaker) {
  asyncBaker = f;
}

// ---------------------------------------------------------------- trim, interior, parts

/** Palette material: vertex colours, with per-part roughness / metalness from a tiny lookup texture. */
export const PAL = { chrome: 0, gloss: 1, rubber: 2, fabric: 3, satin: 4, lens: 5, disc: 6, alloy: 7 } as const;
const PAL_RM: [number, number][] = [[0.14, 1], [0.12, 0.0], [0.88, 0], [0.92, 0], [0.5, 0.1], [0.05, 0.2], [0.42, 0.85], [0.28, 0.75]];
let palTex: THREE.DataTexture | null = null;
export function paletteTexture() {
  if (palTex) return palTex;
  const d = new Uint8Array(8 * 4);
  PAL_RM.forEach(([r, m], i) => d.set([0, r * 255, m * 255, 255], i * 4));
  palTex = new THREE.DataTexture(d, 8, 1, THREE.RGBAFormat);
  palTex.needsUpdate = true;
  return palTex;
}

/** Non-indexed, vertex colour + palette uv. */
export function part(g: THREE.BufferGeometry, color: string, pal: number) {
  const out = g.index ? g.toNonIndexed() : g;
  for (const k of Object.keys(out.attributes)) if (k !== 'position' && k !== 'normal') out.deleteAttribute(k);
  if (!out.getAttribute('normal')) out.computeVertexNormals();
  const n = out.getAttribute('position').count;
  const c = new THREE.Color(color);
  const col = new Float32Array(n * 3), uv = new Float32Array(n * 2);
  for (let i = 0; i < n; i++) {
    col.set([c.r, c.g, c.b], i * 3);
    uv.set([(pal + 0.5) / 8, 0.5], i * 2);
  }
  out.setAttribute('color', new THREE.BufferAttribute(col, 3));
  out.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  return out;
}

const at = (g: THREE.BufferGeometry, x: number, y: number, z: number, rx = 0, ry = 0, rz = 0) => {
  if (rz) g.rotateZ(rz);
  if (rx) g.rotateX(rx);
  if (ry) g.rotateY(ry);
  return g.translate(x, y, z);
};

/** Surface x at (z, y) on the side (body side or glass), for placing parts. */
export function surfaceX(shape: BodyShape, z: number, y: number) {
  const s = shape.section(z);
  const p = { x: 0, y: 0 };
  let best = 0, bd = 1e9;
  for (let i = 0; i <= 200; i++) {
    const t = (i / 200) * TB;
    shape.point(s, t, p);
    const d = Math.abs(p.y - y);
    if (d < bd && (t > 0.12 || p.y > y)) {
      bd = d;
      best = p.x;
    }
  }
  return best;
}

/** Front seat line: seat centre off the centre line, front-seat cushion z, cushion centre height. */
function seatLine(style: ModelStyle) {
  const G = GLAZING[style];
  const shape = makeShapeCached(style);
  return { seatX: 0.38, fz: G.bPillar + 0.32, hip: shape.section(0).yB - 0.55 };
}
const shapeCache = new Map<ModelStyle, BodyShape>();
function makeShapeCached(style: ModelStyle) {
  let sh = shapeCache.get(style);
  if (!sh) shapeCache.set(style, (sh = makeShape(SPECS[style])));
  return sh;
}

/** The driving position of a body style (right-hand drive: the driver on -x). */
export function cockpitSpec(style: ModelStyle): CockpitSpec {
  const { seatX, fz, hip } = seatLine(style);
  const upright = style === 'van' || style === 'cab';
  const hipY = hip + 0.1;
  return { kind: upright ? 'van' : 'car', hip: new THREE.Vector3(-seatX, hipY, fz - 0.03), floorY: hipY - (upright ? 0.4 : 0.27) };
}

/** Where the engine stands a driver's model (feet origin) so the hips land on the seat. */
export function driverSeatOrigin(style: ModelStyle) {
  const c = cockpitSpec(style);
  return new THREE.Vector3(c.hip.x, c.hip.y - 1.0, c.hip.z);
}

function buildTrim(style: ModelStyle, shape: BodyShape) {
  const spec = shape.spec;
  const G = GLAZING[style];
  const parts: THREE.BufferGeometry[] = [];
  const belt = (z: number) => shape.section(z).yB;
  const top = (z: number) => shape.section(z).yT;
  const fabric = style === 'prius' ? '#2b2e32' : '#26282b', dash = style === 'prius' ? '#0b0c0d' : '#141516';
  // ---- interior
  const seatX = 0.38;
  const fz = G.bPillar + 0.32, rz = G.divider + 0.2;
  const hip = belt(0) - 0.55;
  const leather = '#1d1f22';
  const rb = (w: number, h: number, d: number, r: number, seg = CUT[style] ? 1 : 2) => new RoundedBoxGeometry(w, h, d, seg, r);
  /** A front seat: cushion with side bolsters, a shaped back with wings, a headrest on two stalks, runners. */
  const frontSeat = (x: number, z: number) => {
    parts.push(part(at(rb(0.5, 0.13, 0.5, 0.05), x, hip + 0.01, z, 0.06), fabric, PAL.fabric));
    for (const k of [-1, 1]) parts.push(part(at(rb(0.08, 0.09, 0.46, 0.035), x + k * 0.22, hip + 0.045, z + 0.01, 0.06), leather, PAL.fabric));
    parts.push(part(at(rb(0.48, 0.6, 0.12, 0.05), x, hip + 0.36, z - 0.27, -0.2), fabric, PAL.fabric));
    for (const k of [-1, 1]) parts.push(part(at(rb(0.08, 0.5, 0.14, 0.035), x + k * 0.215, hip + 0.34, z - 0.25, -0.2), leather, PAL.fabric));
    parts.push(part(at(rb(0.25, 0.18, 0.1, 0.04), x, hip + 0.77, z - 0.37, -0.12), fabric, PAL.fabric));
    for (const k of [-1, 1]) parts.push(part(at(new THREE.CylinderGeometry(0.006, 0.006, 0.1, 5), x + k * 0.06, hip + 0.67, z - 0.355, -0.15), '#a9afb5', PAL.chrome));
    for (const k of [-1, 1]) parts.push(part(at(new THREE.BoxGeometry(0.03, 0.03, 0.5), x + k * 0.19, hip - 0.08, z), '#0c0d0e', PAL.satin));
    parts.push(part(at(new THREE.BoxGeometry(0.4, 0.1, 0.44), x, hip - 0.1, z), '#101112', PAL.satin));
  };
  for (const sx of [-1, 1]) frontSeat(sx * seatX, fz);
  if (STYLE_CFG[style].rearSeats) {
    // rear bench: a shaped cushion and back in three places, three headrests, a fold-down armrest line
    parts.push(part(at(rb(1.32, 0.14, 0.5, 0.05), 0, hip, rz + 0.1, 0.05), fabric, PAL.fabric));
    parts.push(part(at(rb(1.32, 0.56, 0.14, 0.05), 0, hip + 0.31, rz - 0.16, -0.22), fabric, PAL.fabric));
    for (const hx of [-0.44, 0, 0.44]) parts.push(part(at(rb(0.24, hx ? 0.17 : 0.1, 0.09, 0.035), hx, hip + (hx ? 0.67 : 0.62), rz - 0.25, -0.15), fabric, PAL.fabric));
    for (const k of [-0.22, 0.22]) parts.push(part(at(new THREE.BoxGeometry(0.008, 0.5, 0.01), k, hip + 0.32, rz - 0.085, -0.22), '#0a0a0b', PAL.rubber));
  }
  // dashboard: a deep top roll to the screen, the fascia with a hooded binnacle ahead of the driver, a centre
  // stack with the screen and vents, glovebox line, centre console with the gear selector and armrest
  const dz = G.cowl - 0.33;
  const dy = belt(dz);
  parts.push(part(at(rb(1.46, 0.1, 0.5, 0.045), 0, dy + 0.0, dz + 0.1, 0.12), dash, PAL.satin));
  parts.push(part(at(rb(1.44, 0.24, 0.2, 0.05), 0, dy - 0.12, dz - 0.1, -0.1), '#191b1d', PAL.satin));
  const prius = style === 'prius';
  if (prius) {
    // Prius: nothing ahead of the wheel; the instruments are one long strip under a hood at the centre of the dash
    // top, with the upright centre screen below it. Taxi fit: the meter and the booking screen on the dash top.
    parts.push(part(at(rb(0.62, 0.075, 0.2, 0.03, 1), 0, dy + 0.075, dz + 0.02, 0.1), dash, PAL.satin));
    parts.push(part(at(new THREE.PlaneGeometry(0.52, 0.045).rotateY(Math.PI), 0, dy + 0.07, dz - 0.083, 0.18), '#0a1a14', PAL.gloss));
    // (lit figures on the strip: speed, the hybrid gauge, the fuel bar)
    for (const [gx, gw, col] of [[-0.17, 0.07, '#bfeedd'], [-0.04, 0.12, '#58c7ff'], [0.13, 0.09, '#9fe89a']] as const) parts.push(part(at(new THREE.PlaneGeometry(gw, 0.016).rotateY(Math.PI), gx, dy + 0.071, dz - 0.0845, 0.18), col, PAL.lens));
    parts.push(part(at(rb(0.2, 0.26, 0.02, 0.008, 1), 0.0, dy - 0.11, dz - 0.215, -0.2), '#07080a', PAL.gloss));
    parts.push(part(at(new THREE.PlaneGeometry(0.17, 0.13).rotateY(Math.PI), 0.0, dy - 0.07, dz - 0.2345, 0.2), '#1d3a55', PAL.lens));
    // taxi meter: a slim black unit on the dash top, passenger side, with its red fare figures
    parts.push(part(at(rb(0.17, 0.05, 0.07, 0.008, 1), 0.34, dy + 0.085, dz - 0.07, -0.1), '#0b0b0c', PAL.gloss));
    parts.push(part(at(new THREE.PlaneGeometry(0.13, 0.03).rotateY(Math.PI), 0.34, dy + 0.087, dz - 0.106, 0.1), '#1a0606', PAL.gloss));
    for (let k = 0; k < 4; k++) parts.push(part(at(new THREE.PlaneGeometry(0.014, 0.02).rotateY(Math.PI), 0.375 - k * 0.022, dy + 0.087, dz - 0.1065, 0.1), '#ff3a2a', PAL.lens));
    // booking screen (driver's side of centre) on a ball mount, turned to the driver
    parts.push(part(at(new THREE.CylinderGeometry(0.008, 0.01, 0.09, 6), -0.15, dy + 0.1, dz - 0.03, 0.3), '#0c0d0e', PAL.satin));
    parts.push(part(at(rb(0.2, 0.125, 0.014, 0.008, 1), -0.15, dy + 0.185, dz - 0.05, -0.12, -0.28), '#0a0b0c', PAL.gloss));
    parts.push(part(at(new THREE.PlaneGeometry(0.178, 0.105).rotateY(Math.PI), -0.152, dy + 0.185, dz - 0.0585, 0.12, -0.28), '#2a5f9e', PAL.lens));
    for (const [bx, by, bw, col] of [[0.045, 0.028, 0.07, '#e9f1f8'], [-0.04, 0.028, 0.07, '#f0b93a'], [0, -0.012, 0.16, '#d7e3ee'], [0, -0.036, 0.16, '#9fc2e6']] as const) parts.push(part(at(new THREE.PlaneGeometry(bw, 0.016).rotateY(Math.PI), -0.152 + bx * 0.96, dy + 0.185 + by, dz - 0.0592 - bx * 0.28, 0.12, -0.28), col, PAL.lens));
    // card reader and receipt printer on the console side
    parts.push(part(at(rb(0.075, 0.11, 0.035, 0.008, 1), 0.16, hip + 0.2, fz + 0.36, -0.5), '#16181a', PAL.satin));
    parts.push(part(at(rb(0.1, 0.07, 0.12, 0.01, 1), 0.02, hip + 0.16, fz + 0.5), '#1c1e20', PAL.satin));
  } else parts.push(part(at(rb(0.4, 0.1, 0.16, 0.04), -seatX, dy + 0.06, dz - 0.09, -0.15), dash, PAL.satin));
  for (const k of prius ? [] : [-1, 1]) {
    parts.push(part(at(new THREE.CylinderGeometry(0.05, 0.05, 0.01, 18).rotateX(Math.PI / 2), -seatX + k * 0.085, dy + 0.035, dz - 0.168, -0.15), '#050607', PAL.gloss));
    parts.push(part(at(new THREE.TorusGeometry(0.05, 0.004, 5, 18), -seatX + k * 0.085, dy + 0.035, dz - 0.172, -0.15), '#8f969d', PAL.chrome));
  }
  if (!prius) parts.push(part(at(rb(0.26, 0.16, 0.02, 0.008, 1), 0.02, dy + 0.0, dz - 0.21, -0.12), '#07080a', PAL.gloss));
  for (const vx of [-0.66, -0.12, 0.16, 0.66]) parts.push(part(at(rb(0.11, 0.05, 0.02, 0.008, 1), vx, dy - 0.04 + (Math.abs(vx) > 0.5 ? 0.03 : -0.1), dz - 0.205, -0.1), '#0a0b0c', PAL.rubber));
  parts.push(part(at(new THREE.BoxGeometry(0.42, 0.004, 0.006), 0.42, dy - 0.15, dz - 0.202), '#050506', PAL.rubber));
  parts.push(part(at(rb(0.24, 0.22, 0.86, 0.04), 0, hip + 0.02, fz + 0.2), '#17191b', PAL.satin));
  parts.push(part(at(rb(0.2, 0.06, 0.3, 0.025), 0, hip + 0.15, fz - 0.08), leather, PAL.fabric));
  parts.push(part(at(new THREE.CylinderGeometry(0.012, 0.014, 0.09, 8), 0, hip + 0.17, fz + 0.3, 0.2), '#2a2d30', PAL.chrome));
  parts.push(part(at(new THREE.SphereGeometry(0.026, 10, 8).scale(1, 0.8, 1.3), 0, hip + 0.22, fz + 0.31), '#101113', PAL.gloss));
  // column, stalks and pedals (the wheel itself is a turning node, or StyleAssets.steer on parked cars)
  parts.push(cockpitStaticGeometry(cockpitSpec(style), 'car-' + style).clone());
  // door cards with an armrest and a pull on each front door
  for (const sx of [-1, 1]) {
    const dx = surfaceX(shape, fz, belt(fz) - 0.2) - 0.09;
    parts.push(part(at(rb(0.05, 0.07, 0.42, 0.02, 1), sx * (dx - 0.01), hip + 0.2, fz + 0.05), '#1b1d20', PAL.fabric));
    parts.push(part(at(new THREE.BoxGeometry(0.012, 0.02, 0.09), sx * (dx - 0.012), hip + 0.31, fz + 0.2), '#9aa1a8', PAL.chrome));
  }
  // taxi meter / phone holder on the dash
  if (!prius && style !== 'altis') parts.push(part(at(new THREE.BoxGeometry(0.16, 0.06, 0.08), 0.3, dy + 0.085, dz - 0.04), '#0b0b0c', PAL.gloss));
  if (style === 'altis') policeFitOut(parts, { hip, fz, rz, dy, dz, shape, screenTop: G.screenTop, roofY: top(G.screenTop + 0.05) });
  // rear-view mirror on its stalk
  parts.push(part(at(rb(0.24, 0.065, 0.025, 0.012, 1), 0, top(G.screenTop + 0.05) - 0.1, G.screenTop - 0.06), '#111214', PAL.satin));
  parts.push(part(at(new THREE.CylinderGeometry(0.008, 0.008, 0.07, 5), 0, top(G.screenTop + 0.05) - 0.06, G.screenTop - 0.045, 0.5), '#111214', PAL.satin));
  // ---- exterior trim
  // wheel-arch liners (black), visible inside the arches
  for (const ax of spec.axles) {
    for (const sx of [-1, 1]) {
      const liner = new THREE.CylinderGeometry(spec.archR - 0.01, spec.archR - 0.01, 0.42, 20, 1, true, Math.PI / 2 - 1.25, 2.5);
      liner.rotateZ(Math.PI / 2);
      liner.scale(-1, 1, 1); // inward-facing
      parts.push(part(at(liner, sx * (surfaceX(shape, ax, spec.wheelR + 0.15) - 0.24), spec.wheelR, ax), '#0b0b0b', PAL.rubber));
    }
  }
  // wipers parked at the base of the screen
  for (const [x0, len] of [[-0.62, 0.62], [0.04, 0.52]] as const) {
    const w = new THREE.BoxGeometry(len, 0.012, 0.018);
    w.translate(len / 2, 0, 0);
    w.rotateZ(0.06);
    parts.push(part(at(w, x0, top(G.cowl - 0.04) + 0.012, G.cowl - 0.04, -0.4), '#0c0d0e', PAL.satin));
  }
  // mirror glass + black mirror base (sail)
  for (const sx of [-1, 1]) {
    const mz = mirrorZ(style);
    const mx = surfaceX(shape, mz, belt(mz));
    if (style === 'prius' || style === 'altis') {
      // mirror glass set into the back of the shell, the repeater along its outer edge
      parts.push(part(at(new RoundedBoxGeometry(0.178, 0.092, 0.004, 2, 0.03), sx * (mx + 0.13), belt(mz) + 0.073, mz - 0.037, 0, sx * -0.1), '#56606b', PAL.chrome));
      parts.push(part(at(new THREE.BoxGeometry(0.06, 0.008, 0.012), sx * (mx + 0.2), belt(mz) + 0.07, mz + 0.01, 0, sx * -0.7), '#e9a23b', PAL.lens));
      continue;
    }
    parts.push(part(at(new THREE.BoxGeometry(0.19, 0.095, 0.006), sx * (mx + 0.16), belt(mz) + 0.085, mz - 0.083, 0, sx * -0.12), '#3a4450', PAL.chrome));
    // indicator repeater strip on the housing's outer front edge
    parts.push(part(at(new THREE.BoxGeometry(0.08, 0.012, 0.03), sx * (mx + 0.225), belt(mz) + 0.06, mz - 0.005, 0, sx * -0.5), '#e9a23b', PAL.lens));
  }
  if (STYLE_CFG[style].rails) {
    // roof rails, sitting on the roof edge
    const sec = shape.section(-0.6);
    const p = { x: 0, y: 0 };
    shape.point(sec, 0.16, p);
    for (const sx of [-1, 1]) parts.push(part(at(new THREE.BoxGeometry(0.035, 0.03, 1.9), sx * p.x, p.y + 0.012, -0.65), '#15171a', PAL.satin));
  }
  // shark-fin antenna
  if (STYLE_CFG[style].fin) {
    const fin = new THREE.ConeGeometry(0.045, 0.07, 4);
    fin.scale(0.6, 1, 2.2);
    parts.push(part(at(fin, 0, top(G.roofRear + 0.1) + 0.03, G.roofRear + 0.1), '#0b0c0e', PAL.gloss));
  }
  // Prius rear spoiler underside / lip (black)
  if (style === 'prius') {
    const lipZ = spec.zMin + 0.02;
    const y = belt(spec.zMin + 0.05) + 0.02;
    parts.push(part(at(new THREE.BoxGeometry(1.3, 0.016, 0.06), 0, y - 0.02, lipZ + 0.1), '#0b0c0d', PAL.gloss));
  }
  // wiper arms from their spindles on the scuttle
  for (const [x0, len] of [[-0.62, 0.62], [0.04, 0.52]] as const) {
    const wy = top(G.cowl - 0.04) + 0.02;
    parts.push(part(at(new THREE.CylinderGeometry(0.012, 0.014, 0.02, 8), x0 - 0.02, wy - 0.012, G.cowl + 0.01), '#0c0d0e', PAL.satin));
    const arm = new THREE.BoxGeometry(len * 0.6, 0.008, 0.01);
    arm.translate(len * 0.3, 0, 0);
    arm.rotateZ(0.09);
    parts.push(part(at(arm, x0 - 0.02, wy + 0.004, G.cowl - 0.02, -0.4), '#111214', PAL.satin));
  }
  // underside: floor pan, sills, the exhaust under the tail with its tailpipe, rear silencer, front undertray
  {
    const yb = (z: number) => shape.section(z).yS;
    const hb = spec.hwBot[Math.floor(spec.hwBot.length / 2)][1] - 0.04;
    parts.push(part(new THREE.PlaneGeometry(hb * 2, spec.zMax - spec.zMin - 0.5).rotateX(Math.PI / 2).translate(0, yb(0) + 0.012, (spec.zMax + spec.zMin) / 2), '#0a0a0b', PAL.rubber));
    const ra = spec.axles[spec.axles.length - 1], fa = spec.axles[0];
    if (style !== 'cab') {
      parts.push(part(at(new THREE.CylinderGeometry(0.022, 0.022, fa - ra + 0.5, 6).rotateX(Math.PI / 2), 0.22, yb(0) - 0.01, (fa + ra) / 2 - 0.1), '#4a4d50', PAL.disc));
      parts.push(part(at(new THREE.CylinderGeometry(0.075, 0.075, 0.42, 10).rotateZ(Math.PI / 2).scale(1, 0.7, 1), 0.2, yb(ra) + 0.0, ra - 0.38), '#3c3f42', PAL.disc));
      parts.push(part(at(new THREE.CylinderGeometry(0.03, 0.03, 0.2, 10, 1, true).rotateX(Math.PI / 2), -0.45, yb(spec.zMin + 0.1) - 0.005, spec.zMin + 0.14), '#b5bbc0', PAL.chrome));
      // rear axle beam / front subframe seen in the arches, a coil spring and damper at each wheel
      for (const ax of spec.axles) {
        parts.push(part(at(new THREE.CylinderGeometry(0.03, 0.03, hb * 2 - 0.2, 6).rotateZ(Math.PI / 2), 0, spec.wheelR, ax), '#111213', PAL.disc));
        for (const sx of [-1, 1]) {
          parts.push(part(at(new THREE.CylinderGeometry(0.05, 0.05, 0.22, 8), sx * (hb - 0.12), spec.wheelR + 0.2, ax + 0.02), '#101112', PAL.disc));
          if (ax < 0) parts.push(part(at(new THREE.BoxGeometry(0.18, 0.1, 0.008), sx * (hb - 0.03), spec.wheelR - 0.14, ax - spec.archR - 0.01), '#0a0a0b', PAL.rubber));
        }
      }
    }
  }
  // bright strip along the foot of the side glass (the belt moulding) and the dark roof-rail moulding
  if (style !== 'cab') {
    for (const sx of [-1, 1]) {
      const zr = G.dloRear(belt(G.divider));
      const pts: THREE.Vector3[] = [];
      for (let i = 0; i <= 10; i++) {
        const z = zr + ((G.dloFront - zr) * i) / 10;
        pts.push(new THREE.Vector3(sx * (surfaceX(shape, z, belt(z) + 0.004) + 0.003), belt(z) + 0.004, z));
      }
      const tube = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 20, 0.007, 4);
      parts.push(part(tube, style === 'van' ? '#0c0d0e' : '#c9ced3', style === 'van' ? PAL.rubber : PAL.chrome));
    }
  }
  return mergeGeometries(parts.map((q) => (q.index ? q.toNonIndexed() : q)))!;
}

/**
 * Patrol-car fit-out (vertex-coloured, in the trim mesh): a mobile data terminal on a pedestal between the front
 * seats, the radio's control head with its fist microphone, the lights-and-siren switch box on the console, a
 * forward camera by the mirror, door cards with armrests, pulls and speaker grilles, front seat belts.
 */
function policeFitOut(parts: THREE.BufferGeometry[], k: { hip: number; fz: number; rz: number; dy: number; dz: number; shape: BodyShape; screenTop: number; roofY: number }) {
  const { hip, fz, rz, dy, dz, shape } = k;
  const rb = (w: number, h: number, d: number, r: number) => new RoundedBoxGeometry(w, h, d, 1, r);
  const belt = (z: number) => shape.section(z).yB;
  // ---- data terminal: a rugged tablet on an arm from the console, tilted back and turned to the driver
  const tx = 0.13, ty = dy - 0.17, tz = dz - 0.3, tilt = 0.36, yaw = -0.5;
  parts.push(part(at(new THREE.CylinderGeometry(0.014, 0.018, 0.3, 8), tx + 0.01, ty - 0.15, tz + 0.06, -0.3), '#101113', PAL.satin));
  parts.push(part(at(new THREE.SphereGeometry(0.022, 8, 6), tx + 0.012, ty - 0.03, tz + 0.02), '#0c0d0e', PAL.satin));
  parts.push(part(at(rb(0.285, 0.2, 0.026, 0.012).scale(0.9, 0.9, 1), tx, ty + 0.07, tz, tilt, yaw), '#141618', PAL.satin));
  // (rubber corner bumpers)
  for (const [cx, cy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) parts.push(part(at(new THREE.BoxGeometry(0.036, 0.036, 0.03).translate(cx * 0.117, cy * 0.079, 0), tx, ty + 0.07, tz, tilt, yaw), '#08090a', PAL.rubber));
  const scr = (g: THREE.BufferGeometry, ox: number, oy: number, col: string, pal: number = PAL.lens, lift = 0.0142) => parts.push(part(at(g.rotateY(Math.PI).translate(ox, oy, -lift).scale(0.9, 0.9, 1), tx, ty + 0.07, tz, tilt, yaw), col, pal));
  scr(new THREE.PlaneGeometry(0.245, 0.158), 0, 0.004, '#0e2238');
  // (what is on it: a map with a route, a list of jobs down one side, a status bar)
  scr(new THREE.PlaneGeometry(0.15, 0.118), 0.042, -0.01, '#284a3c', PAL.lens, 0.0146);
  scr(new THREE.PlaneGeometry(0.11, 0.006).rotateZ(0.5), 0.05, -0.005, '#f4d35e', PAL.lens, 0.015);
  scr(new THREE.PlaneGeometry(0.07, 0.006).rotateZ(-0.7), 0.02, -0.03, '#f4d35e', PAL.lens, 0.015);
  scr(new THREE.CircleGeometry(0.007, 10), 0.075, 0.012, '#ff4a3a', PAL.lens, 0.0153);
  scr(new THREE.PlaneGeometry(0.245, 0.016), 0, 0.075, '#1c4f8a', PAL.lens, 0.0146);
  for (let i = 0; i < 5; i++) scr(new THREE.PlaneGeometry(0.074, 0.016), -0.081, 0.048 - i * 0.024, i === 1 ? '#d9e6f2' : '#5f86ad', PAL.lens, 0.0146);
  // ---- radio control head under the centre screen: display, volume and channel knobs, keypad; microphone on a clip
  const ry = dy - 0.105, rzz = dz - 0.215;
  parts.push(part(at(rb(0.2, 0.062, 0.05, 0.008), 0.02, ry, rzz, -0.1), '#0d0e0f', PAL.satin));
  parts.push(part(at(new THREE.PlaneGeometry(0.085, 0.03).rotateY(Math.PI), 0.01, ry + 0.004, rzz - 0.0262, 0.1), '#7fd87a', PAL.lens));
  for (const kx of [-0.065, 0.1]) parts.push(part(at(new THREE.CylinderGeometry(0.011, 0.012, 0.016, 10).rotateX(Math.PI / 2), kx, ry + 0.006, rzz - 0.03, -0.1), '#1d1f21', PAL.satin));
  for (let i = 0; i < 4; i++) parts.push(part(at(new THREE.BoxGeometry(0.012, 0.008, 0.004), 0.062 + (i % 2) * 0.016, ry - 0.008 + Math.floor(i / 2) * 0.016, rzz - 0.0268, -0.1), '#3a3d40', PAL.rubber));
  parts.push(part(at(rb(0.046, 0.072, 0.03, 0.012), 0.165, ry - 0.02, rzz - 0.02, -0.2, 0.3), '#0b0c0d', PAL.satin));
  {
    // coiled lead from the microphone down to the control head
    const pts: THREE.Vector3[] = [];
    for (let i = 0; i <= 44; i++) {
      const t = i / 44, a = t * Math.PI * 14;
      pts.push(new THREE.Vector3(0.165 - t * 0.07 + Math.cos(a) * 0.006, ry - 0.056 - Math.sin(t * Math.PI) * 0.06 + Math.sin(a) * 0.006, rzz - 0.024 - t * 0.012));
    }
    parts.push(part(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 60, 0.0022, 3, false), '#0a0a0b', PAL.rubber));
  }
  // ---- switch box on the console ahead of the selector: rocker switches for the bar, the siren tones, the takedowns
  const sy = hip + 0.145, sz = fz + 0.46;
  parts.push(part(at(rb(0.17, 0.04, 0.11, 0.008), 0, sy, sz, 0.18), '#111214', PAL.satin));
  const sw = ['#e23a2e', '#2e62e2', '#e9a23b', '#e8ecef', '#e23a2e', '#3ecf6a'];
  sw.forEach((col, i) => parts.push(part(at(new THREE.BoxGeometry(0.018, 0.008, 0.026), -0.062 + i * 0.025, sy + 0.022, sz - 0.012, 0.18), col, PAL.lens)));
  for (let i = 0; i < 3; i++) parts.push(part(at(new THREE.CylinderGeometry(0.008, 0.009, 0.012, 8), -0.05 + i * 0.05, sy + 0.03, sz + 0.03, 0.18), '#26282b', PAL.satin));
  // ---- forward camera beside the mirror
  parts.push(part(at(rb(0.07, 0.04, 0.05, 0.01), 0.17, k.roofY - 0.11, k.screenTop - 0.05), '#0c0d0e', PAL.satin));
  parts.push(part(at(new THREE.CylinderGeometry(0.012, 0.014, 0.02, 10).rotateX(Math.PI / 2), 0.17, k.roofY - 0.115, k.screenTop - 0.018), '#1a2530', PAL.lens));
  // ---- door cards: an upper roll under the glass, the armrest with its pull, a speaker grille, a map pocket
  for (const sx of [-1, 1]) {
    for (const [z0, len] of [[fz + 0.1, 0.92], [rz + 0.12, 0.66]] as const) {
      const dx = surfaceX(shape, z0, belt(z0) - 0.2) - 0.045;
      const ux = Math.min(surfaceX(shape, z0 + len / 2, belt(z0) - 0.04), surfaceX(shape, z0 - len / 2, belt(z0) - 0.04)) - 0.05;
      parts.push(part(at(new THREE.BoxGeometry(0.03, 0.09, len), sx * Math.min(ux, dx - 0.012), belt(z0) - 0.09, z0), '#1c1e21', PAL.fabric));
      parts.push(part(at(new THREE.BoxGeometry(0.02, 0.3, len - 0.04), sx * (dx - 0.002), belt(z0) - 0.27, z0), '#222427', PAL.fabric));
      parts.push(part(at(rb(0.06, 0.05, len * 0.52, 0.016), sx * (dx - 0.04), hip + 0.2, z0 - len * 0.1), '#17181a', PAL.fabric));
      parts.push(part(at(new THREE.BoxGeometry(0.012, 0.016, 0.1), sx * (dx - 0.02), belt(z0) - 0.13, z0 + len * 0.22), '#9aa1a8', PAL.chrome));
      parts.push(part(at(new THREE.CylinderGeometry(0.06, 0.06, 0.006, 14).rotateZ(Math.PI / 2), sx * (dx - 0.014), hip + 0.02, z0 + len * 0.3), '#0c0d0e', PAL.rubber));
      parts.push(part(at(new THREE.BoxGeometry(0.022, 0.09, len * 0.5), sx * (dx - 0.016), hip - 0.02, z0 - len * 0.14), '#141516', PAL.satin));
    }
    // front belts: from the pillar loop down across to the buckle side
    const bx = surfaceX(shape, -0.38, belt(-0.38) + 0.2) - 0.06;
    const strap = new THREE.BoxGeometry(0.004, 0.62, 0.046);
    parts.push(part(at(strap, sx * (bx - 0.02), belt(-0.38) - 0.08, -0.36, 0.1, 0, sx * 0.1), '#2a2c2f', PAL.fabric));
    parts.push(part(at(rb(0.02, 0.05, 0.06, 0.006), sx * (bx - 0.004), belt(-0.38) + 0.24, -0.36), '#101112', PAL.satin));
  }
}

/** Painted parts: door mirrors, door handles, Prius spoiler, all uv'd onto a plain-paint texel. */
function buildPaintParts(style: ModelStyle, shape: BodyShape) {
  const spec = shape.spec;
  const G = GLAZING[style];
  const belt = (z: number) => shape.section(z).yB;
  const parts: THREE.BufferGeometry[] = [];
  // uv of a texel on the roof centre (plain paint)
  const u = uOfZ(spec, (G.screenTop + Math.max(G.roofRear, spec.zMin + 0.2)) / 2);
  const paintPart = (g: THREE.BufferGeometry) => {
    const out = g.index ? g.toNonIndexed() : g;
    for (const k of Object.keys(out.attributes)) if (k !== 'position' && k !== 'normal') out.deleteAttribute(k);
    const n = out.getAttribute('position').count;
    const uv = new Float32Array(n * 2);
    for (let i = 0; i < n; i++) uv.set([u, 0.004], i * 2);
    out.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    return out;
  };
  for (const sx of [-1, 1]) {
    // Door-mounted mirror: a stalk from the front of the door glass, wedge housing (rounded
    // front, flat glass at the back) angled a touch rearward.
    const mz = mirrorZ(style), my = belt(mz) + 0.085;
    const mx = surfaceX(shape, mz, belt(mz));
    if (style === 'prius' || style === 'altis') {
      // door mirror on a short arm from the door skin under the sail: a rounded shell, flat at the back for the glass
      const shell = new THREE.SphereGeometry(1, 18, 12);
      const sp = shell.getAttribute('position') as THREE.BufferAttribute;
      const pw = (v: number, e: number) => Math.sign(v) * Math.pow(Math.abs(v), e);
      for (let i = 0; i < sp.count; i++) {
        // a squarish pod: flat-sided in back view, drawn out to a blunt wedge at the front, cut flat at the back
        const x = pw(sp.getX(i), 0.62), y = pw(sp.getY(i), 0.62), z = sp.getZ(i);
        const f = Math.max(0, z);
        sp.setXYZ(i, x * 0.1 * (1 - 0.3 * f * f) - 0.012 * f, y * 0.055 * (1 - 0.35 * f * f), z > 0 ? pw(z, 0.8) * 0.075 : z * 0.006);
      }
      shell.computeVertexNormals();
      parts.push(paintPart(at(shell, sx * (mx + 0.13), my - 0.012, mz - 0.03, 0, sx * -0.1)));
      // its foot on the door skin
      const foot = new RoundedBoxGeometry(0.075, 0.034, 0.07, 1, 0.012);
      parts.push(paintPart(at(foot, sx * (mx + 0.022), my - 0.04, mz - 0.01, 0, 0, sx * -0.3)));
      for (const hz of handleZ(style)) void hz; // (the Prius's handles are grip bars over scoops, built with the cut body)
      continue;
    }
    parts.push(paintPart(at(new THREE.BoxGeometry(0.13, 0.03, 0.06), sx * (mx + 0.06), my - 0.045, mz - 0.04)));
    const hs = new THREE.Shape();
    hs.moveTo(0, -0.055);
    hs.quadraticCurveTo(0.07, -0.055, 0.075, 0.0);
    hs.quadraticCurveTo(0.07, 0.06, 0, 0.06);
    hs.lineTo(0, -0.055);
    const housing = new THREE.ExtrudeGeometry(hs, { depth: 0.2, bevelEnabled: true, bevelThickness: 0.015, bevelSize: 0.012, bevelSegments: 3, curveSegments: 8 });
    housing.translate(0, 0, -0.1);
    housing.rotateY(-Math.PI / 2); // depth -> x, profile x -> z (rounded front toward +z)
    parts.push(paintPart(at(housing, sx * (mx + 0.16), my, mz - 0.07, 0, sx * -0.12)));
    // door handles
    for (const hz of handleZ(style)) {
      const hy = belt(hz) - 0.1;
      const hx = surfaceX(shape, hz, hy);
      const h = new THREE.CapsuleGeometry(0.014, 0.12, 3, 8);
      h.rotateX(Math.PI / 2);
      parts.push(paintPart(at(h, sx * (hx + 0.012), hy, hz)));
    }
  }
  if (style === 'prius') {
    // spoiler blade across the top of the Kammback glass
    const y = belt(spec.zMin + 0.05) + 0.02;
    const sp = new THREE.CapsuleGeometry(0.018, 1.28, 3, 8);
    sp.rotateZ(Math.PI / 2);
    sp.scale(1, 1, 1.8);
    parts.push(paintPart(at(sp, 0, y - 0.005, spec.zMin + 0.11)));
  }
  const g = mergeGeometries(parts.map((p) => (p.getAttribute('color') ? (p.deleteAttribute('color'), p) : p)))!;
  return g;
}

// ---------------------------------------------------------------- wheels

const wheelGeos = new Map<string, THREE.BufferGeometry>();

/** A wheel for the far level: a dark drum with a pale disc on its face (about 40 triangles). */
export function farWheelGeometry(R: number) {
  const key = `far-${R}`;
  let g = wheelGeos.get(key);
  if (g) return g;
  g = mergeGeometries([
    part(new THREE.CylinderGeometry(R, R, 0.2, 10, 1, true).rotateZ(Math.PI / 2), '#1b1b1c', PAL.rubber),
    part(new THREE.CircleGeometry(R, 10).rotateY(Math.PI / 2).translate(0.1, 0, 0), '#1b1b1c', PAL.rubber),
    part(new THREE.CircleGeometry(R * 0.6, 10).rotateY(Math.PI / 2).translate(0.102, 0, 0), '#a9aeb3', PAL.alloy),
  ])!;
  wheelGeos.set(key, g);
  return g;
}

/** Tyre (lathe profile with tread grooves), 5 twin-spoke alloy, brake disc and caliper. */
export function wheelGeometry(R: number, design: WheelDesign = 'twin', detail = true, rimFrac = 0.6, mirrored = false) {
  // `mirrored`: for a wheel drawn with scale.x = -1 (the car's right side), so its sidewall lettering still reads
  const key = `${R}-${design}-${detail}-${rimFrac}-${mirrored && (design === 'aero' || design === 'alloy') && detail}`;
  let g = wheelGeos.get(key);
  if (g) return g;
  if (design === 'aero' || design === 'alloy') {
    g = design === 'aero' ? aeroWheel(R, detail, rimFrac, mirrored) : alloyWheel(R, detail, rimFrac, mirrored);
    wheelGeos.set(key, g);
    return g;
  }
  const parts: THREE.BufferGeometry[] = [];
  const w = 0.2, rim = R * rimFrac;
  const seg = detail ? 30 : 16;
  // Tyre: profile in (radius, axial) around the axle; lathe spins round y, then lay it on x.
  const prof: [number, number][] = [
    [rim - 0.005, -w / 2 + 0.01], [rim + 0.02, -w / 2 - 0.004], [R - 0.05, -w / 2 - 0.006], [R - 0.012, -w / 2 + 0.006], [R, -w / 2 + 0.03],
    ...(detail ? ([[R, -0.04], [R - 0.008, -0.036], [R - 0.008, -0.026], [R, -0.022], [R, 0.022], [R - 0.008, 0.026], [R - 0.008, 0.036], [R, 0.04]] as [number, number][]) : []),
    [R, w / 2 - 0.03], [R - 0.012, w / 2 - 0.006], [R - 0.05, w / 2 + 0.006], [rim + 0.02, w / 2 + 0.004], [rim - 0.005, w / 2 - 0.01],
  ];
  const tyre = new THREE.LatheGeometry(prof.map(([r, a]) => new THREE.Vector2(r, a)), seg);
  tyre.rotateZ(-Math.PI / 2);
  parts.push(part(tyre, '#1b1b1c', PAL.rubber));
  // Rim barrel (dark, inside) and lip
  const barrel = new THREE.CylinderGeometry(rim, rim, w - 0.02, seg, 1, true);
  barrel.rotateZ(Math.PI / 2);
  parts.push(part(barrel.scale(1, 1, 1), '#2a2d31', PAL.alloy));
  const lip = new THREE.TorusGeometry(rim, 0.008, 4, seg);
  lip.rotateY(Math.PI / 2);
  parts.push(part(lip.translate(w / 2 - 0.02, 0, 0), '#c9ced3', PAL.alloy));
  // Face: disc with spoke windows cut out, extruded with a bevel
  const face = new THREE.Shape();
  face.absarc(0, 0, rim - 0.004, 0, Math.PI * 2, false);
  // Spoke windows: [centre angle, angular span at the rim, inner span factor, r0, r1]
  const wins: [number, number, number, number, number][] = [];
  if (design === 'twin') {
    for (let k = 0; k < 5; k++) {
      const a = (k / 5) * Math.PI * 2;
      wins.push([a, 0.07, 0.5, rim * 0.5, rim * 0.9]); // slot between the twin spokes
      wins.push([a + Math.PI / 5, 0.78, 0.55, rim * 0.36, rim * 0.9]); // big window between pairs
    }
  } else if (design === 'five') {
    for (let k = 0; k < 5; k++) wins.push([(k / 5) * Math.PI * 2 + Math.PI / 5, 0.85, 0.5, rim * 0.36, rim * 0.9]);
  } else {
    for (let k = 0; k < 8; k++) wins.push([(k / 8) * Math.PI * 2, 0.32, 0.8, rim * 0.55, rim * 0.72]);
  }
  for (const [a, span, inner, r0, r1] of wins) {
    const h = new THREE.Path();
    const n = span > 0.3 ? 6 : 1;
    for (let k = 0; k <= n; k++) {
      const t = a - span / 2 + (span * k) / n;
      if (k) h.lineTo(Math.cos(t) * r1, Math.sin(t) * r1);
      else h.moveTo(Math.cos(t) * r1, Math.sin(t) * r1);
    }
    for (let k = n; k >= 0; k--) {
      const t = a - (span * inner) / 2 + (span * inner * k) / n;
      h.lineTo(Math.cos(t) * r0, Math.sin(t) * r0);
    }
    h.closePath();
    face.holes.push(h);
  }
  // spokes with real depth: a thick face, bevelled, set back from the rim lip
  const fg = new THREE.ExtrudeGeometry(face, { depth: detail ? 0.03 : 0.012, bevelEnabled: true, bevelThickness: 0.007, bevelSize: 0.006, bevelSegments: detail ? 2 : 1, curveSegments: detail ? 14 : 8 });
  fg.rotateY(Math.PI / 2);
  parts.push(part(fg.translate(w / 2 - (detail ? 0.068 : 0.05), 0, 0), design === 'steel' ? '#2b2e31' : '#c3c8cd', PAL.alloy));
  // hub cap + lug nuts
  const cap = new THREE.CylinderGeometry(rim * 0.24, rim * 0.28, 0.03, 16);
  cap.rotateZ(Math.PI / 2);
  parts.push(part(cap.translate(w / 2 - 0.035, 0, 0), design === 'steel' ? '#c3c8cd' : '#aeb4ba', PAL.alloy));
  if (detail) {
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2;
      const nut = new THREE.CylinderGeometry(0.011, 0.011, 0.02, 6);
      nut.rotateZ(Math.PI / 2);
      parts.push(part(nut.translate(w / 2 - 0.035, Math.cos(a) * rim * 0.33, Math.sin(a) * rim * 0.33), '#8d949b', PAL.chrome));
    }
    // brake disc and caliper behind the spokes (the caliper is on the wheel, not the knuckle,
    // so it turns with it: unnoticeable at speed, and it keeps the wheel one mesh)
    const disc = new THREE.CylinderGeometry(rim * 0.82, rim * 0.82, 0.022, 28);
    disc.rotateZ(Math.PI / 2);
    parts.push(part(disc.translate(-0.01, 0, 0), '#6f7377', PAL.disc));
    // caliper gripping the top of the disc, tyre shoulder blocks, raised sidewall band, valve
    parts.push(part(new RoundedBoxGeometry(0.06, rim * 0.3, rim * 0.62, 1, 0.012).translate(-0.004, rim * 0.66, 0), design === 'five' ? '#a3161b' : '#55595e', PAL.satin));
    const nb = 32;
    for (let k = 0; k < nb; k++) {
      const blk = new THREE.BoxGeometry(0.03, 0.012, (Math.PI * 2 * R) / nb * 0.62).translate(w / 2 - 0.03, R - 0.006, 0);
      parts.push(part(blk.rotateX((k / nb) * Math.PI * 2), '#171718', PAL.rubber));
    }
    parts.push(part(new THREE.TorusGeometry(R - 0.035, 0.003, 3, seg).rotateY(Math.PI / 2).translate(w / 2 + 0.004, 0, 0), '#202021', PAL.rubber));
    parts.push(part(new THREE.CylinderGeometry(0.004, 0.004, 0.03, 5).rotateZ(Math.PI / 2 + 0.4).translate(w / 2 - 0.03, rim * 0.93, 0), '#0c0c0c', PAL.rubber));
    const hat = new THREE.CylinderGeometry(rim * 0.4, rim * 0.4, 0.05, 16);
    hat.rotateZ(Math.PI / 2);
    parts.push(part(hat.translate(0.02, 0, 0), '#3b3e42', PAL.disc));
  }
  // inner fill so the wheel isn't see-through from behind
  const back = new THREE.CircleGeometry(rim, 16);
  back.rotateY(-Math.PI / 2);
  parts.push(part(back.translate(-w / 2 + 0.01, 0, 0), '#0d0d0d', PAL.rubber));
  g = mergeGeometries(parts.map((q) => (q.index ? q.toNonIndexed() : q)))!;
  wheelGeos.set(key, g);
  return g;
}

/** Capital letters, digits and a slash as strokes on a 4 x 6 grid (for lettering moulded into rubber or stamped in metal). */
const STROKES: Record<string, number[][]> = {
  '0': [[0, 0, 4, 0, 4, 6, 0, 6, 0, 0]], '1': [[1, 5, 2, 6, 2, 0]], '2': [[0, 6, 4, 6, 4, 3, 0, 3, 0, 0, 4, 0]], '3': [[0, 6, 4, 6, 4, 0, 0, 0], [1, 3, 4, 3]],
  '4': [[0, 6, 0, 3, 4, 3], [4, 6, 4, 0]], '5': [[4, 6, 0, 6, 0, 3, 4, 3, 4, 0, 0, 0]], '6': [[4, 6, 0, 6, 0, 0, 4, 0, 4, 3, 0, 3]], '7': [[0, 6, 4, 6, 2, 0]],
  '8': [[0, 0, 4, 0, 4, 6, 0, 6, 0, 0], [0, 3, 4, 3]], '9': [[4, 3, 0, 3, 0, 6, 4, 6, 4, 0, 0, 0]], '/': [[0, 0, 4, 6]],
  A: [[0, 0, 0, 4, 2, 6, 4, 4, 4, 0], [0, 3, 4, 3]], B: [[0, 0, 0, 6, 3, 6, 4, 5, 3, 3, 4, 1, 3, 0, 0, 0], [0, 3, 3, 3]], D: [[0, 0, 0, 6, 3, 6, 4, 4, 4, 2, 3, 0, 0, 0]],
  E: [[4, 6, 0, 6, 0, 0, 4, 0], [0, 3, 3, 3]], H: [[0, 0, 0, 6], [4, 0, 4, 6], [0, 3, 4, 3]], I: [[2, 0, 2, 6]], L: [[0, 6, 0, 0, 4, 0]],
  R: [[0, 0, 0, 6, 4, 6, 4, 3, 0, 3], [2, 3, 4, 0]], S: [[4, 6, 0, 6, 0, 3, 4, 3, 4, 0, 0, 0]], T: [[0, 6, 4, 6], [2, 6, 2, 0]], U: [[0, 6, 0, 0, 4, 0, 4, 6]],
  P: [[0, 0, 0, 6, 4, 6, 4, 3, 0, 3]], Y: [[0, 6, 2, 3, 4, 6], [2, 3, 2, 0]], V: [[0, 6, 2, 0, 4, 6]],
};

/**
 * Lettering round a ring facing +x (a tyre sidewall): each stroke a flat strip standing `raise` proud at radius r.
 * `h` is the letter height; the text is centred on angle `mid` and reads clockwise from outside.
 */
export function ringLettering(textStr: string, r: number, x: number, h: number, mid: number, raise = 0.0008) {
  const pos: number[] = [];
  const cw = (h * 4) / 6, adv = cw * 1.45, sw = h * 0.13;
  const total = textStr.length * adv;
  let a0 = mid + total / 2 / r;
  for (const ch of textStr) {
    const st = STROKES[ch];
    if (st) {
      for (const line of st) {
        for (let i = 0; i + 3 < line.length; i += 2) {
          // glyph space (gx along the text, gy toward the tread) to the ring
          const P = (gx: number, gy: number) => {
            const ang = a0 - ((gx / 4) * cw) / r, rr = r - h / 2 + (gy / 6) * h;
            return [Math.cos(ang) * rr, Math.sin(ang) * rr];
          };
          const A = P(line[i], line[i + 1]), B = P(line[i + 2], line[i + 3]);
          const dx = B[0] - A[0], dy = B[1] - A[1], l = Math.hypot(dx, dy) || 1;
          const nx = (-dy / l) * sw * 0.5, ny = (dx / l) * sw * 0.5;
          const ex = (dx / l) * sw * 0.5, ey = (dy / l) * sw * 0.5;
          const q = [[A[0] - ex + nx, A[1] - ey + ny], [A[0] - ex - nx, A[1] - ey - ny], [B[0] + ex - nx, B[1] + ey - ny], [B[0] + ex + nx, B[1] + ey + ny]];
          // ring plane: y = q[0], z = q[1]
          // wound to face +x whichever way the stroke runs
          const ccw = (q[1][0] - q[0][0]) * (q[2][1] - q[0][1]) - (q[1][1] - q[0][1]) * (q[2][0] - q[0][0]) > 0;
          for (const k of ccw ? [0, 1, 2, 0, 2, 3] : [0, 2, 1, 0, 3, 2]) pos.push(x + raise, q[k][0], q[k][1]);
        }
      }
    }
    a0 -= adv / r;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  const n = new Float32Array(pos.length);
  for (let i = 0; i < n.length; i += 3) n[i] = 1;
  g.setAttribute('normal', new THREE.BufferAttribute(n, 3));
  return g;
}

/**
 * A tyre as a lathe: rounded shoulders, a bulged sidewall with a rim-protector rib, circumferential grooves, lateral
 * blocks cut across both shoulders and the size moulded into the outer wall. `w` section width, `rim` bead radius.
 */
export function tyreGeometry(R: number, w: number, rim: number, detail: boolean, size = '195/65R15 91H', mirrored = false) {
  const parts: THREE.BufferGeometry[] = [];
  const seg = detail ? 28 : 14;
  const hw = w / 2;
  const sh = 0.022; // shoulder radius
  const prof: [number, number][] = [[rim - 0.004, -hw + 0.018], [rim + 0.012, -hw + 0.004], [rim + 0.03, -hw - 0.004], [(rim + R) / 2, -hw - 0.009], [R - sh - 0.012, -hw - 0.004]];
  for (let k = 0; k <= 2; k++) {
    const a = (k / 2) * (Math.PI / 2);
    prof.push([R - sh + Math.sin(a) * sh, -hw + sh - Math.cos(a) * sh]);
  }
  if (detail) for (const gx of [-0.05, 0, 0.05]) prof.push([R, gx - 0.006], [R - 0.007, gx - 0.004], [R - 0.007, gx + 0.004], [R, gx + 0.006]);
  for (let k = 2; k >= 0; k--) {
    const a = (k / 2) * (Math.PI / 2);
    prof.push([R - sh + Math.sin(a) * sh, hw - sh + Math.cos(a) * sh]);
  }
  prof.push([R - sh - 0.012, hw + 0.004], [(rim + R) / 2, hw + 0.009], [rim + 0.03, hw + 0.004], [rim + 0.012, hw - 0.004], [rim - 0.004, hw - 0.018]);
  const tyre = new THREE.LatheGeometry(prof.map(([r, a]) => new THREE.Vector2(r, a)), seg);
  tyre.rotateZ(-Math.PI / 2);
  parts.push(part(tyre, '#1a1a1b', PAL.rubber));
  if (detail) {
    // shoulder blocks: the gaps between them are the lateral grooves
    const nb = 40;
    for (let k = 0; k < nb; k++) {
      // (four faces each: the ends are buried in the shoulder)
      const blk = new THREE.CylinderGeometry(0.004, 0.0065, 0.03, 4, 1, true).rotateZ(Math.PI / 2).rotateX(Math.PI / 4).scale(1, 1, 3.4).translate(hw - 0.02, R - 0.003, 0);
      parts.push(part(blk.rotateX((k / nb) * Math.PI * 2), '#151516', PAL.rubber));
    }
    const wallR = (rim + R) / 2 + 0.006;
    for (const [txt, h, mid] of [[size, 0.017, Math.PI / 2], ['RADIAL TUBELESS', 0.012, -Math.PI / 2]] as const) {
      const lg = ringLettering(txt, wallR, hw + 0.0085, h, mid);
      if (mirrored) {
        // mirror in the wall's plane and turn the triangles back to face out
        lg.scale(1, 1, -1);
        const lp = lg.getAttribute('position') as THREE.BufferAttribute;
        for (let i = 0; i < lp.count; i += 3) {
          const y = lp.getY(i + 1), z = lp.getZ(i + 1);
          lp.setXYZ(i + 1, lp.getX(i + 1), lp.getY(i + 2), lp.getZ(i + 2));
          lp.setXYZ(i + 2, lp.getX(i + 2), y, z);
        }
      }
      parts.push(part(lg, '#2e2e30', PAL.rubber));
    }
    // rim-protector rib and the wear ring near the shoulder
    parts.push(part(new THREE.TorusGeometry(rim + 0.034, 0.0035, 4, seg).rotateY(Math.PI / 2).translate(hw + 0.0035, 0, 0), '#1f1f20', PAL.rubber));
    parts.push(part(new THREE.TorusGeometry(R - sh - 0.016, 0.002, 3, seg).rotateY(Math.PI / 2).translate(hw + 0.004, 0, 0), '#202021', PAL.rubber));
  }
  return mergeGeometries(parts.map((q) => (q.index ? q.toNonIndexed() : q)))!;
}

/**
 * Steel wheel under a flush silver aero cover (the Prius taxi's): a shallow dished disc with five pairs of slim
 * vents, a centre cap, the rim's lip showing round it, the brake disc behind the vents.
 */
function aeroWheel(R: number, detail: boolean, rimFrac: number, mirrored: boolean) {
  const parts: THREE.BufferGeometry[] = [];
  const w = 0.2, rim = R * rimFrac;
  const seg = detail ? 32 : 14;
  parts.push(tyreGeometry(R, w, rim, detail, '195/65R15 91H', mirrored));
  // rim: lip, outer flange and the dark barrel
  parts.push(part(new THREE.CylinderGeometry(rim, rim, w - 0.03, seg, 1, true).rotateZ(Math.PI / 2), '#1c1d1f', PAL.alloy));
  parts.push(part(new THREE.TorusGeometry(rim - 0.002, 0.007, detail ? 5 : 3, seg).rotateY(Math.PI / 2).translate(w / 2 - 0.012, 0, 0), '#9da2a7', PAL.alloy));
  // the cover: a disc with the vents cut through, set just inside the lip
  const rc = rim - 0.011;
  const face = new THREE.Shape();
  face.absarc(0, 0, rc, 0, Math.PI * 2, false);
  if (detail) {
    for (let k = 0; k < 5; k++) {
      for (const s of [-1, 1]) {
        const a = (k / 5) * Math.PI * 2 + s * 0.2;
        const lean = s * 0.16;
        const r0 = rc * 0.5, r1 = rc * 0.9, hw0 = 0.0045, hw1 = 0.0075;
        const h = new THREE.Path();
        const pt = (r: number, off: number) => {
          const ang = a + lean * ((r - r0) / (r1 - r0));
          return [Math.cos(ang) * r - Math.sin(ang) * off, Math.sin(ang) * r + Math.cos(ang) * off];
        };
        const ring = [pt(r0, -hw0), pt((r0 + r1) / 2, -hw1), pt(r1, -hw1), pt(r1 + 0.004, 0), pt(r1, hw1), pt((r0 + r1) / 2, hw1), pt(r0, hw0)];
        ring.forEach(([x, y], i) => (i ? h.lineTo(x, y) : h.moveTo(x, y)));
        h.closePath();
        face.holes.push(h);
      }
    }
  }
  const cover = new THREE.ExtrudeGeometry(face, { depth: 0.009, bevelEnabled: false, curveSegments: detail ? 14 : 7 });
  cover.rotateY(Math.PI / 2);
  parts.push(part(cover.translate(w / 2 - 0.03, 0, 0), '#b9bdc1', PAL.alloy));
  // centre cap: a raised boss with a ring round it
  parts.push(part(new THREE.CylinderGeometry(rim * 0.17, rim * 0.2, 0.012, detail ? 20 : 8).rotateZ(Math.PI / 2).translate(w / 2 - 0.009, 0, 0), '#aeb3b8', PAL.alloy));
  if (detail) {
    parts.push(part(new THREE.TorusGeometry(rim * 0.2, 0.003, 4, 20).rotateY(Math.PI / 2).translate(w / 2 - 0.012, 0, 0), '#3a3d41', PAL.satin));
    parts.push(part(new THREE.CircleGeometry(rim * 0.11, 16).rotateY(Math.PI / 2).translate(w / 2 - 0.0025, 0, 0), '#2a2d31', PAL.gloss));
    // behind the vents: brake disc, hub and the five wheel nuts on the steel wheel's centre
    parts.push(part(new THREE.CylinderGeometry(rim * 0.8, rim * 0.8, 0.02, 24).rotateZ(Math.PI / 2).translate(-0.01, 0, 0), '#6a6e72', PAL.disc));
    parts.push(part(new THREE.CylinderGeometry(rim * 0.96, rim * 0.96, 0.004, 24).rotateZ(Math.PI / 2).translate(w / 2 - 0.05, 0, 0), '#111213', PAL.satin));
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2 + Math.PI / 5;
      parts.push(part(new THREE.CylinderGeometry(0.0095, 0.0095, 0.016, 6).rotateZ(Math.PI / 2).translate(w / 2 - 0.04, Math.cos(a) * rim * 0.27, Math.sin(a) * rim * 0.27), '#8d949b', PAL.chrome));
    }
    parts.push(part(new THREE.CylinderGeometry(0.004, 0.004, 0.028, 5).rotateZ(Math.PI / 2 + 0.5).translate(w / 2 - 0.022, rim * 0.95, 0), '#0c0c0c', PAL.rubber));
  }
  const back = new THREE.CircleGeometry(rim, 14);
  back.rotateY(-Math.PI / 2);
  parts.push(part(back.translate(-w / 2 + 0.02, 0, 0), '#0d0d0d', PAL.rubber));
  return mergeGeometries(parts.map((q) => (q.index ? q.toNonIndexed() : q)))!;
}

/**
 * Sixteen-inch alloy with five split spokes (the police saloon's): a dished face with real windows, the nuts in
 * the open round the centre cap, the rim's lip, the vented disc and its caliper behind, a film of brake dust in
 * the barrel, on a lettered tyre.
 */
function alloyWheel(R: number, detail: boolean, rimFrac: number, mirrored: boolean) {
  const parts: THREE.BufferGeometry[] = [];
  const w = 0.205, rim = R * rimFrac;
  const seg = detail ? 32 : 14;
  parts.push(tyreGeometry(R, w, rim, detail, '205/55R16 91V', mirrored));
  // barrel (dusty), outer flange and lip
  parts.push(part(new THREE.CylinderGeometry(rim, rim, w - 0.03, seg, 1, true).rotateZ(Math.PI / 2), '#2a2622', PAL.alloy));
  parts.push(part(new THREE.TorusGeometry(rim - 0.002, 0.007, detail ? 4 : 3, detail ? 28 : seg).rotateY(Math.PI / 2).translate(w / 2 - 0.012, 0, 0), '#b4b8bc', PAL.alloy));
  // the face: five pairs of spokes left between a slot and a big window
  const rf = rim - 0.008;
  const face = new THREE.Shape();
  face.absarc(0, 0, rf, 0, Math.PI * 2, false);
  const wins: [number, number, number, number, number][] = [];
  for (let k = 0; k < 5; k++) {
    const a = (k / 5) * Math.PI * 2 + Math.PI / 2;
    wins.push([a, 0.085, 0.3, rf * 0.52, rf * 0.9]); // slot between the two halves of a spoke
    wins.push([a + Math.PI / 5, 0.7, 0.5, rf * 0.5, rf * 0.9]); // window between spokes
  }
  {
    // the hub's opening: the nuts sit on a plate set back inside it
    const bore = new THREE.Path();
    bore.absarc(0, 0, rf * 0.36, 0, Math.PI * 2, true);
    face.holes.push(bore);
  }
  for (const [a, span, inner, r0, r1] of wins) {
    const h = new THREE.Path();
    const n = detail ? (span > 0.3 ? 6 : 2) : span > 0.3 ? 3 : 1;
    for (let k = 0; k <= n; k++) {
      const t = a - span / 2 + (span * k) / n;
      if (k) h.lineTo(Math.cos(t) * r1, Math.sin(t) * r1);
      else h.moveTo(Math.cos(t) * r1, Math.sin(t) * r1);
    }
    for (let k = n; k >= 0; k--) {
      const t = a - (span * inner) / 2 + (span * inner * k) / n;
      h.lineTo(Math.cos(t) * r0, Math.sin(t) * r0);
    }
    h.closePath();
    face.holes.push(h);
  }
  const fg = new THREE.ExtrudeGeometry(face, { depth: detail ? 0.022 : 0.012, bevelEnabled: detail, bevelThickness: 0.006, bevelSize: 0.005, bevelSegments: 1, curveSegments: detail ? 8 : 5 });
  {
    // dish it: the spokes fall away toward the hub
    const fp = fg.getAttribute('position') as THREE.BufferAttribute;
    for (let i = 0; i < fp.count; i++) {
      const r = Math.hypot(fp.getX(i), fp.getY(i)) / rf;
      fp.setZ(i, fp.getZ(i) - 0.03 * (1 - Math.min(1, r)) ** 1.2);
      // lean the face's normals with the dish (the window walls keep theirs)
      const fn = fg.getAttribute('normal') as THREE.BufferAttribute;
      if (Math.abs(fn.getZ(i)) > 0.7 && r > 1e-3) {
        const sl = ((0.03 * 1.2 * (1 - Math.min(1, r)) ** 0.2) / rf) * Math.sign(fn.getZ(i));
        const nx = (-sl * fp.getX(i)) / (r * rf), ny = (-sl * fp.getY(i)) / (r * rf), nz = fn.getZ(i);
        const l = Math.hypot(nx, ny, nz);
        fn.setXYZ(i, nx / l, ny / l, nz / l);
      }
    }
  }
  fg.rotateY(Math.PI / 2);
  parts.push(part(fg.translate(w / 2 - 0.05, 0, 0), '#a9adb1', PAL.alloy));
  // centre cap and the five nuts round it
  parts.push(part(new THREE.CylinderGeometry(rf * 0.37, rf * 0.37, 0.01, detail ? 20 : 8).rotateZ(Math.PI / 2).translate(w / 2 - 0.072, 0, 0), '#8f9499', PAL.alloy));
  parts.push(part(new THREE.CylinderGeometry(rim * 0.12, rim * 0.15, 0.03, detail ? 20 : 8).rotateZ(Math.PI / 2).translate(w / 2 - 0.054, 0, 0), '#9fa4a9', PAL.alloy));
  if (detail) {
    parts.push(part(new THREE.CircleGeometry(rim * 0.085, 16).rotateY(Math.PI / 2).translate(w / 2 - 0.0385, 0, 0), '#30343a', PAL.gloss));
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2 + Math.PI / 2;
      const y = Math.cos(a) * rim * 0.25, z = Math.sin(a) * rim * 0.25;
      parts.push(part(new THREE.CylinderGeometry(0.0105, 0.0105, 0.02, 6).rotateZ(Math.PI / 2).translate(w / 2 - 0.058, y, z), '#8d949b', PAL.chrome));
    }
    // vented disc with its hat, the caliper over the top of it, a ring of dust on the disc's edge
    parts.push(part(new THREE.CylinderGeometry(rim * 0.8, rim * 0.8, 0.024, 22).rotateZ(Math.PI / 2).translate(-0.006, 0, 0), '#74787c', PAL.disc));
    parts.push(part(new THREE.CylinderGeometry(rim * 0.36, rim * 0.4, 0.05, 12, 1, true).rotateZ(Math.PI / 2).translate(0.026, 0, 0), '#3b3e42', PAL.disc));
    parts.push(part(new RoundedBoxGeometry(0.07, rim * 0.3, rim * 0.6, 1, 0.012).translate(-0.002, rim * 0.64, 0), '#4b4f54', PAL.satin));
    parts.push(part(new THREE.CylinderGeometry(0.004, 0.004, 0.028, 5).rotateZ(Math.PI / 2 + 0.5).translate(w / 2 - 0.022, rim * 0.95, 0), '#0c0c0c', PAL.rubber));
  }
  const back = new THREE.CircleGeometry(rim, 14);
  back.rotateY(-Math.PI / 2);
  parts.push(part(back.translate(-w / 2 + 0.02, 0, 0), '#0d0d0d', PAL.rubber));
  return mergeGeometries(parts.map((q) => (q.index ? q.toNonIndexed() : q)))!;
}

let palMat: THREE.MeshStandardMaterial | null = null;
export function paletteMaterial() {
  return (palMat ??= new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 1, roughnessMap: paletteTexture(), metalnessMap: paletteTexture() }));
}

let shellMat: THREE.MeshStandardMaterial | null = null;
export function shellMaterial() {
  return (shellMat ??= new THREE.MeshStandardMaterial({ color: '#1a1b1d', roughness: 0.9, side: THREE.BackSide }));
}

let glassMat: THREE.MeshPhysicalMaterial | null = null;
export function glassMaterial() {
  return (glassMat ??= new THREE.MeshPhysicalMaterial({
    color: '#1a2026',
    roughness: 0.02,
    metalness: 0,
    transparent: true,
    opacity: 0.62,
    depthWrite: false,
    envMapIntensity: 1.6,
    specularIntensity: 1,
    ior: 1.52,
  }));
}

let paneMat: THREE.MeshPhysicalMaterial | null = null;
/**
 * Glass with its tint and opacity per vertex (rgba colour), so windows, clear lamp covers and red lenses share
 * one mesh. Reflections are added at full strength over the tinted see-through part instead of fading with it.
 */
export function paneMaterial() {
  if (paneMat) return paneMat;
  const m = new THREE.MeshPhysicalMaterial({
    color: '#ffffff', vertexColors: true, roughness: 0.02, metalness: 0, transparent: true, depthWrite: false,
    envMapIntensity: 1.0, specularIntensity: 0.8, ior: 1.52,
    blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
  });
  m.onBeforeCompile = (sh) => {
    sh.fragmentShader = sh.fragmentShader.replace(
      '#include <opaque_fragment>',
      `float zbA = diffuseColor.a;
      vec3 zbS = totalSpecular;
      outgoingLight = ( outgoingLight - zbS ) * zbA + zbS;
      diffuseColor.a = clamp( zbA + max( zbS.r, max( zbS.g, zbS.b ) ) * ( 1.0 - zbA ), 0.0, 1.0 );
      #include <opaque_fragment>`,
    );
  };
  m.customProgramCacheKey = () => 'zbCarPane';
  return (paneMat = m);
}

const bodyMats = new Map<string, THREE.MeshPhysicalMaterial>();
/** Lamp glow for every car body (night). */
export function setBodyLamps(intensity: number) {
  for (const m of bodyMats.values()) m.emissiveIntensity = intensity;
}

export function getBodyMaterial(style: ModelStyle, livery: ModelLivery, color: string) {
  const key = `${style}-${livery}-${color}`;
  let m = bodyMats.get(key);
  if (!m) {
    m = bodyMaterial(color, getTextures(style, livery), { roughness: 0.35, metalness: 0.4 });
    m.emissiveIntensity = 0.06;
    bodyMats.set(key, m);
  }
  return m;
}

/**
 * Body material for instanced parked cars: one per style, the paint taken from each instance's
 * colour. `hideAttr`: the geometry carries a per-instance `zbHide` flag (1 = skip in the colour
 * pass, keep casting the shadow).
 */
export function getFleetBodyMaterial(style: ModelStyle, hideAttr: boolean) {
  const key = `${style}-fleet-${hideAttr ? 'h' : 'n'}`;
  let m = bodyMats.get(key);
  if (!m) {
    m = bodyMaterial('#ffffff', getTextures(style, 'private'), { roughness: 0.35, metalness: 0.4 }, { hideAttr });
    m.emissiveIntensity = 0.06;
    bodyMats.set(key, m);
  }
  return m;
}

let shadowProxyMat: THREE.MeshBasicMaterial | null = null;
/**
 * Invisible stand-in that casts the car's shadow from the coarse body, so the detailed meshes
 * never enter the shadow pass.
 */
export function shadowProxy(st: StyleAssets) {
  shadowProxyMat ??= new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false });
  const m = new THREE.Mesh(st.far, shadowProxyMat);
  m.castShadow = true;
  m.receiveShadow = false;
  m.renderOrder = -1;
  return m;
}

/**
 * The coarse far body, which also casts the car's shadow when the detailed meshes are shown.
 * The engine's LOD toggles its `visible`; instead of hiding, it swaps to an invisible (no colour,
 * no depth) material so it keeps casting the shadow - one object where a separate shadow proxy
 * would cost another draw call per car.
 */
export function lodShadowBody(geo: THREE.BufferGeometry, mat: THREE.Material) {
  shadowProxyMat ??= new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false });
  const m = new THREE.Mesh(geo, shadowProxyMat as THREE.Material);
  m.castShadow = true;
  m.receiveShadow = true;
  const proxy = shadowProxyMat;
  Object.defineProperty(m, 'visible', {
    get: () => true,
    set: (v: boolean) => {
      m.material = v ? mat : proxy;
      m.renderOrder = v ? 0 : -1;
    },
  });
  m.renderOrder = -1;
  return m;
}

/** Side-glass outline for the door splitter (vehicles/doorRig.ts): window front at the belt, windscreen top. */
export function doorGlazing(style: ModelStyle) {
  const G = GLAZING[style];
  return { dloFront: G.dloFront, screenTop: G.screenTop, bPillar: G.bPillar, fdF: G.fdF };
}

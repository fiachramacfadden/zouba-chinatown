// Singapore tour coach (12 m high-deck, two axles, twin rear wheels): the kind parked in the Banda St
// end of the Spring St coach park (official Street View, Banda St: a row of them nose-out, white with a
// red / orange or grey skirt swoosh, all-yellow, plain white, black). One body geometry (shell with
// real wheel arches, roof AC pod, wheels) and one atlas material for every coach: each instance gives
// its paint (instance colour) and skirt-band colour (zbBand), so a whole coach park is one draw call.
// Near the camera a second instanced mesh adds mirrors and wipers, a third the plates.
import { releaseAfterUpload } from './gpuMemory';
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { PAL, part } from './carModels';

export const COACH_HALF_LEN = 6.0;
export const COACH_HALF_WID = 1.25;

/** Liveries seen in the coach park: [paint, skirt band]. */
export const COACH_LIVERIES: Record<string, [string, string]> = {
  'white-red': ['#f1f2f0', '#b8262b'],
  'white-grey': ['#f1f2f0', '#6d737a'],
  yellow: ['#e8b923', '#e8b923'],
  white: ['#f1f2f0', '#f1f2f0'],
  black: ['#141517', '#141517'],
};

const L = 6.0; // half length
const HW = 1.25;
const BEV = 0.17;
// across-the-width rounding of the roof and side edges (deeper than the profile bevel: the visible roof curve)
const BEV_T = 0.3;
const ROOF = 3.62;
const AXLES = [3.45, -2.65];
const WHEEL_R = 0.52;
const ARCH_R = 0.62;
const AXLE_Y = WHEEL_R;

// ---------------------------------------------------------------- atlas (2048 x 2048)
// side R: rows 0..640, side L: rows 640..1280 (z 6.1..-6.1 across 2048 px, y 3.8..0 down 640 px)
// front: x 10..490, rows 1300..2048; rear: x 520..1000; roof: x 1040..1300; wheel disc: 1320..1700
const TS = 2048;
const SS = TS / 12.2; // side px per metre
const FS = 192; // end px per metre (x)
const FY = 748 / 3.8; // end px per metre (y)
const BLACK_UV: [number, number] = [2040 / TS, 1 - 2040 / TS];
const ROOF_UV: [number, number] = [1170 / TS, 1 - 1700 / TS];
const WHEEL = { x0: 1320, y0: 1320, s: 380 };

const sideUV = (right: boolean, z: number, y: number): [number, number] => {
  const px = right ? (6.1 - z) * SS : (z + 6.1) * SS;
  const py = (right ? 0 : 640) + (3.8 - y) * SS;
  return [px / TS, 1 - py / TS];
};
const endUV = (front: boolean, x: number, y: number): [number, number] => {
  const px = front ? 10 + (x + HW) * FS : 520 + (HW - x) * FS;
  const py = 1300 + (3.8 - y) * FY;
  return [px / TS, 1 - py / TS];
};

type C2 = CanvasRenderingContext2D;
/** Draw on the map (colour) and the ORM canvas (r = skirt band, g = roughness, b = metalness). */
interface Pen {
  m: C2;
  o: C2;
}
const ORM_PAINT = 'rgb(0,72,10)';
const ORM_GLASS = 'rgb(0,14,0)';
const ORM_BLACK = 'rgb(0,150,0)';
const ORM_RUBBER = 'rgb(0,225,0)';
const ORM_CHROME = 'rgb(0,40,255)';
const ORM_LENS = 'rgb(0,20,40)';

function rrect(c: C2, x0: number, y0: number, x1: number, y1: number, r: number) {
  const xa = Math.min(x0, x1), xb = Math.max(x0, x1), ya = Math.min(y0, y1), yb = Math.max(y0, y1);
  r = Math.min(r, (xb - xa) / 2, (yb - ya) / 2);
  c.beginPath();
  c.moveTo(xa + r, ya);
  c.lineTo(xb - r, ya);
  c.quadraticCurveTo(xb, ya, xb, ya + r);
  c.lineTo(xb, yb - r);
  c.quadraticCurveTo(xb, yb, xb - r, yb);
  c.lineTo(xa + r, yb);
  c.quadraticCurveTo(xa, yb, xa, yb - r);
  c.lineTo(xa, ya + r);
  c.quadraticCurveTo(xa, ya, xa + r, ya);
  c.closePath();
}
/** Fill the current path built by `path` on both canvases. */
function fill(p: Pen, path: (c: C2) => void, col: string | ((c: C2) => string | CanvasGradient), orm: string) {
  path(p.m);
  p.m.fillStyle = typeof col === 'string' ? col : col(p.m);
  p.m.fill();
  path(p.o);
  p.o.fillStyle = orm;
  p.o.fill();
}
function line(p: Pen, pts: [number, number][], w: number, col: string, orm: string | null) {
  for (const [c, s] of [[p.m, col], [p.o, orm]] as [C2, string | null][]) {
    if (!s) continue;
    c.beginPath();
    pts.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y)));
    c.strokeStyle = s;
    c.lineWidth = w;
    c.stroke();
  }
}

/** Tinted coach glass with gathered curtains and a sky sheen, inside rect (z0..z1, y0..y1). */
function pane(p: Pen, z0: number, z1: number, y0: number, y1: number, curtains = true) {
  fill(p, (c) => rrect(c, z0, y0, z1, y1, 0.04), (c) => {
    const g = c.createLinearGradient(0, y1, 0, y0);
    g.addColorStop(0, '#4d5b68');
    g.addColorStop(0.4, '#27313b');
    g.addColorStop(1, '#151a20');
    return g;
  }, ORM_GLASS);
  if (!curtains) return;
  const m = p.m;
  const zl = Math.min(z0, z1), zh = Math.max(z0, z1), w = zh - zl;
  m.save();
  rrect(m, z0, y0, z1, y1, 0.04);
  m.clip();
  // pale beige curtains seen through the tint: gathered at both pillars in soft folds, a valance on top
  for (const [e, dir] of [[zl, 1], [zh, -1]] as [number, number][]) {
    const cw = Math.min(0.3, w * 0.2), n = 18;
    for (let k = 0; k < n; k++) {
      const x = e + (dir * (k * cw)) / n;
      const a = (0.42 + 0.14 * Math.sin(k * 1.7 + e * 3)) * (1 - (k / n) * 0.5);
      m.fillStyle = `rgba(166,150,128,${a.toFixed(3)})`;
      m.fillRect(Math.min(x, x + (dir * cw) / n), y0, cw / n + 0.002, y1 - y0);
    }
  }
  m.fillStyle = 'rgba(170,154,130,0.55)';
  m.fillRect(zl, y1 - 0.12, w, 0.12);
  // sky sheen on the outer surface
  const g = m.createLinearGradient(zl, y1, zh, y0);
  g.addColorStop(0, 'rgba(200,215,230,0.10)');
  g.addColorStop(0.5, 'rgba(200,215,230,0.03)');
  g.addColorStop(1, 'rgba(200,215,230,0)');
  m.fillStyle = g;
  m.fillRect(zl, y0, w, y1 - y0);
  m.restore();
}

function sideArt(p: Pen, right: boolean) {
  // skirt swoosh (band colour comes per instance; ORM r channel)
  p.o.beginPath();
  p.o.moveTo(6.2, 0.3);
  p.o.lineTo(6.2, 1.02);
  p.o.bezierCurveTo(3.0, 1.0, 0.5, 1.05, -1.5, 1.35);
  p.o.bezierCurveTo(-3.5, 1.65, -5.0, 1.95, -6.2, 2.25);
  p.o.lineTo(-6.2, 0.3);
  p.o.closePath();
  p.o.fillStyle = 'rgb(255,72,10)';
  p.o.fill();
  // window band: black frame with thin pillars
  const front = right ? 4.95 : 5.05;
  fill(p, (c) => rrect(c, -5.78, 1.95, front - 0.04, 3.42, 0.08), '#0b0d10', ORM_BLACK);
  const zs: number[] = [];
  for (let z = front - 0.1; z > -5.7; z -= 1.62) zs.push(z);
  zs.push(-5.7);
  for (let i = 0; i < zs.length - 1; i++) pane(p, zs[i] - 0.035, zs[i + 1] + 0.035, 2.02, 3.36);
  // front quarter: big low glass by the driver / the entrance door on the kerb (left) side
  fill(p, (c) => rrect(c, 5.95, 1.22, front + 0.02, 3.42, 0.08), '#0b0d10', ORM_BLACK);
  pane(p, 5.9, front + 0.07, 1.28, 3.36, false);
  if (!right) {
    // two-leaf glazed entrance door with a grey frame and a step light
    fill(p, (c) => rrect(c, 5.02, 0.48, 4.12, 3.36, 0.05), '#24282c', ORM_BLACK);
    for (const [a, b] of [[4.99, 4.585], [4.555, 4.15]]) pane(p, a, b, 0.6, 3.28, false);
    line(p, [[4.57, 0.5], [4.57, 3.34]], 0.025, '#3a3f44', ORM_BLACK);
    fill(p, (c) => rrect(c, 4.95, 0.52, 4.2, 0.56, 0.01), '#c8ccd0', ORM_CHROME);
  } else {
    // driver's sliding window divider, locker hatch below
    line(p, [[5.42, 1.3], [5.42, 3.34]], 0.03, '#0b0d10', ORM_BLACK);
    rrectLine(p, 5.6, 0.62, 4.35, 1.18);
  }
  // bright metal sill strip under the window line
  fill(p, (c) => rrect(c, 5.95, 1.885, -5.85, 1.915, 0.01), '#dfe3e7', ORM_CHROME);
  // luggage bays between the axles: three hinged doors with recessed handles
  for (const [a, b] of [[2.72, 1.18], [1.13, -0.41], [-0.46, -1.98]]) {
    rrectLine(p, a, 0.56, b, 1.62);
    const m = (a + b) / 2;
    fill(p, (c) => rrect(c, m - 0.13, 0.66, m + 0.13, 0.72, 0.015), '#111315', ORM_BLACK);
    fill(p, (c) => rrect(c, m - 0.1, 0.675, m + 0.1, 0.705, 0.01), '#c9ced3', ORM_CHROME);
  }
  // behind the rear axle: service hatch, engine-bay louvres
  rrectLine(p, -3.35, 0.62, -4.55, 1.5);
  fill(p, (c) => rrect(c, -4.72, 0.72, -5.82, 1.58, 0.05), '#16181b', ORM_BLACK);
  for (let y = 0.78; y < 1.54; y += 0.07) line(p, [[-4.76, y], [-5.78, y]], 0.03, '#3b4046', null);
  // rubbing strip along the skirt, amber side markers, roof gutter line
  fill(p, (c) => rrect(c, 6.1, 0.42, -6.1, 0.49, 0.01), '#1b1d20', ORM_BLACK);
  for (let z = 4.6; z > -5.5; z -= 2.35) if (AXLES.every((a) => Math.abs(z - a) > 1.0)) fill(p, (c) => rrect(c, z - 0.05, 0.53, z + 0.05, 0.57, 0.01), '#e08a1c', ORM_LENS);
  line(p, [[5.6, 3.52], [-5.9, 3.52]], 0.012, 'rgba(0,0,0,0.35)', null);
}

/** A panel shut line (rounded rect outline) on the map, with a slightly rougher gap. */
function rrectLine(p: Pen, z0: number, y0: number, z1: number, y1: number) {
  for (const [c, s, w] of [[p.m, 'rgba(0,0,0,0.6)', 0.014], [p.o, 'rgb(0,130,0)', 0.014]] as [C2, string, number][]) {
    rrect(c, z0, y0, z1, y1, 0.05);
    c.strokeStyle = s;
    c.lineWidth = w;
    c.stroke();
  }
}

function frontArt(p: Pen) {
  // windscreen: black surround, tinted glass with a sun band, dashboard, wheel, upper-deck seats
  // skirt colour wrapping across the lower front as a 'smile' (ORM r)
  p.o.beginPath();
  p.o.moveTo(-1.4, 0.3);
  p.o.lineTo(-1.4, 1.0);
  p.o.quadraticCurveTo(0, 0.5, 1.4, 1.0);
  p.o.lineTo(1.4, 0.3);
  p.o.closePath();
  p.o.fillStyle = 'rgb(255,72,10)';
  p.o.fill();
  fill(p, (c) => rrect(c, -1.2, 1.06, 1.2, 3.28, 0.12), '#0a0c0e', ORM_BLACK);
  fill(p, (c) => rrect(c, -1.13, 1.12, 1.13, 3.22, 0.1), (c) => {
    const g = c.createLinearGradient(0, 3.22, 0, 1.12);
    g.addColorStop(0, '#11161b');
    g.addColorStop(0.18, '#1a222a');
    g.addColorStop(0.55, '#2b3540');
    g.addColorStop(1, '#1a1f25');
    return g;
  }, ORM_GLASS);
  const m = p.m;
  m.save();
  rrect(m, -1.13, 1.12, 1.13, 3.22, 0.1);
  m.clip();
  // seat backs of the raised passenger deck, rows receding
  for (let r = 0; r < 3; r++) for (const s of [-1, 1]) for (const k of [0, 1]) {
    const x = s * (0.32 + k * 0.42) * (1 - r * 0.12), y = 2.2 + r * 0.09, w = 0.34 * (1 - r * 0.15);
    m.fillStyle = `rgba(52,62,78,${0.55 - r * 0.12})`;
    rrect(m, x - w / 2, y, x + w / 2, y + 0.32 * (1 - r * 0.15), 0.05);
    m.fill();
  }
  // dashboard and the driver's wheel (right-hand drive: on the viewer's left)
  m.fillStyle = '#181a1d';
  m.fillRect(-1.2, 1.12, 2.4, 0.26);
  m.strokeStyle = '#0c0d0f';
  m.lineWidth = 0.035;
  m.beginPath();
  m.ellipse(-0.6, 1.48, 0.21, 0.08, 0, 0, Math.PI * 2);
  m.stroke();
  // reflection: a soft diagonal sheen
  const g = m.createLinearGradient(-1.1, 1.4, 0.4, 3.2);
  g.addColorStop(0, 'rgba(255,255,255,0)');
  g.addColorStop(0.45, 'rgba(210,225,240,0.13)');
  g.addColorStop(0.55, 'rgba(210,225,240,0.05)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  m.fillStyle = g;
  m.fillRect(-1.2, 1.12, 2.4, 2.15);
  // tinted sun band
  m.fillStyle = 'rgba(8,10,14,0.55)';
  m.fillRect(-1.2, 2.95, 2.4, 0.3);
  m.restore();
  // destination display
  fill(p, (c) => rrect(c, -0.9, 3.3, 0.9, 3.5, 0.03), '#060708', ORM_BLACK);
  // amber dot-matrix text, drawn in pixel space (the end transform flips y)
  m.save();
  m.setTransform(1, 0, 0, 1, 0, 0);
  m.fillStyle = '#f2a019';
  m.font = `700 ${Math.round(0.13 * FY)}px 'Arial Narrow', Arial, sans-serif`;
  m.textAlign = 'center';
  m.textBaseline = 'middle';
  m.fillText('PRIVATE HIRE', 10 + HW * FS, 1300 + (3.8 - 3.4) * FY, 1.5 * FS);
  m.restore();
  // lower front: slim grille slot, badge, swept headlamps, fog lamps, bumper with the plate recess
  fill(p, (c) => rrect(c, -0.46, 0.72, 0.46, 0.84, 0.03), '#0c0d0f', ORM_BLACK);
  line(p, [[-0.44, 0.78], [0.44, 0.78]], 0.02, '#c4cad0', ORM_CHROME);
  fill(p, (c) => { c.beginPath(); c.ellipse(0, 0.95, 0.08, 0.045, 0, 0, Math.PI * 2); }, '#d4d9dd', ORM_CHROME);
  for (const s of [-1, 1]) {
    const lamp = (c: C2) => {
      c.beginPath();
      c.moveTo(s * 1.23, 1.0);
      c.lineTo(s * 1.23, 0.82);
      c.lineTo(s * 0.66, 0.68);
      c.quadraticCurveTo(s * 0.5, 0.68, s * 0.5, 0.76);
      c.lineTo(s * 0.62, 0.86);
      c.closePath();
    };
    fill(p, lamp, '#0f1114', ORM_LENS);
    const m2 = p.m;
    m2.save();
    lamp(m2);
    m2.clip();
    // chrome reflector band, two projectors, LED guide along the lower edge
    m2.fillStyle = '#9aa3ab';
    m2.beginPath();
    m2.moveTo(s * 1.23, 0.97);
    m2.lineTo(s * 0.64, 0.84);
    m2.lineTo(s * 0.62, 0.8);
    m2.lineTo(s * 1.23, 0.92);
    m2.closePath();
    m2.fill();
    for (const cx of [0.82, 1.02]) {
      const g2 = m2.createRadialGradient(s * cx, 0.83 + (cx - 0.8) * 0.2, 0.004, s * cx, 0.83 + (cx - 0.8) * 0.2, 0.06);
      g2.addColorStop(0, '#ffffff');
      g2.addColorStop(0.45, '#4a535b');
      g2.addColorStop(0.8, '#c9d0d6');
      g2.addColorStop(1, '#2a3036');
      m2.fillStyle = g2;
      m2.beginPath();
      m2.arc(s * cx, 0.83 + (cx - 0.8) * 0.2, 0.06, 0, Math.PI * 2);
      m2.fill();
    }
    m2.strokeStyle = '#f4f8ff';
    m2.lineWidth = 0.015;
    m2.beginPath();
    m2.moveTo(s * 0.58, 0.72);
    m2.lineTo(s * 1.2, 0.86);
    m2.stroke();
    m2.fillStyle = '#d98a22';
    m2.fillRect(Math.min(s * 1.14, s * 1.23), 0.84, 0.09, 0.14);
    m2.restore();
    fill(p, (c) => { c.beginPath(); c.arc(s * 1.0, 0.51, 0.045, 0, Math.PI * 2); }, '#cfd5da', ORM_CHROME);
  }
  fill(p, (c) => rrect(c, -1.26, 0.4, 1.26, 0.6, 0.04), '#26292d', ORM_BLACK);
  fill(p, (c) => rrect(c, -0.32, 0.44, 0.32, 0.6, 0.02), '#0b0c0d', ORM_BLACK);
}

function rearArt(p: Pen) {
  fill(p, (c) => rrect(c, -1.02, 2.82, 1.02, 3.38, 0.08), '#0b0d10', ORM_BLACK);
  pane(p, -0.97, 0.97, 2.87, 3.33);
  fill(p, (c) => rrect(c, -0.3, 3.44, 0.3, 3.5, 0.02), '#a3141b', ORM_LENS);
  // engine-bay door with a louvre band and a handle
  rrectLine(p, -0.86, 0.64, 0.86, 1.68);
  fill(p, (c) => rrect(c, -0.8, 1.36, 0.8, 1.6, 0.03), '#16181b', ORM_BLACK);
  for (let y = 1.39; y < 1.58; y += 0.05) line(p, [[-0.76, y], [0.76, y]], 0.02, '#3b4046', null);
  fill(p, (c) => rrect(c, -0.1, 0.8, 0.1, 0.84, 0.01), '#c9ced3', ORM_CHROME);
  // tail-lamp towers at the corners: red, amber, white, red
  for (const s of [-1, 1]) {
    fill(p, (c) => rrect(c, s * 0.98, 0.62, s * 1.2, 1.72, 0.05), '#121315', ORM_BLACK);
    ([[1.56, '#b0141c'], [1.32, '#d9831d'], [1.08, '#e9edf0'], [0.84, '#b0141c']] as [number, string][]).forEach(([y, col]) => {
      fill(p, (c) => { c.beginPath(); c.arc(s * 1.09, y, 0.085, 0, Math.PI * 2); }, (c) => {
        const g = c.createRadialGradient(s * 1.09, y + 0.02, 0.01, s * 1.09, y, 0.085);
        g.addColorStop(0, '#ffffff');
        g.addColorStop(0.35, col);
        g.addColorStop(1, col);
        return g;
      }, ORM_LENS);
    });
  }
  fill(p, (c) => rrect(c, -1.26, 0.4, 1.26, 0.6, 0.04), '#26292d', ORM_BLACK);
  fill(p, (c) => rrect(c, -0.32, 0.64, 0.32, 0.8, 0.02), '#0b0c0d', ORM_BLACK);
}

function wheelArt(p: Pen) {
  const { x0, y0, s } = WHEEL;
  const cx = x0 + s / 2, cy = y0 + s / 2, R = s / 2;
  const m = p.m, o = p.o;
  for (const c of [m, o]) c.setTransform(1, 0, 0, 1, 0, 0);
  // tyre sidewall
  const g = m.createRadialGradient(cx, cy, R * 0.56, cx, cy, R);
  g.addColorStop(0, '#141516');
  g.addColorStop(0.5, '#222325');
  g.addColorStop(0.9, '#18191a');
  g.addColorStop(1, '#0c0c0d');
  m.fillStyle = g;
  m.beginPath();
  m.arc(cx, cy, R, 0, Math.PI * 2);
  m.fill();
  o.fillStyle = ORM_RUBBER;
  o.beginPath();
  o.arc(cx, cy, R, 0, Math.PI * 2);
  o.fill();
  // polished aluminium disc (10 hand holes, raised hub, 10 nuts)
  const rr = R * 0.56;
  const dg = m.createRadialGradient(cx - rr * 0.3, cy - rr * 0.3, rr * 0.1, cx, cy, rr);
  dg.addColorStop(0, '#f3f5f7');
  dg.addColorStop(0.6, '#bfc5cb');
  dg.addColorStop(1, '#8b9299');
  m.fillStyle = dg;
  m.beginPath();
  m.arc(cx, cy, rr, 0, Math.PI * 2);
  m.fill();
  o.fillStyle = ORM_CHROME;
  o.beginPath();
  o.arc(cx, cy, rr, 0, Math.PI * 2);
  o.fill();
  m.fillStyle = '#1a1c1f';
  for (let k = 0; k < 10; k++) {
    const a = (k / 10) * Math.PI * 2;
    m.beginPath();
    m.ellipse(cx + Math.cos(a) * rr * 0.68, cy + Math.sin(a) * rr * 0.68, rr * 0.13, rr * 0.08, a, 0, Math.PI * 2);
    m.fill();
  }
  m.fillStyle = '#9aa1a8';
  m.beginPath();
  m.arc(cx, cy, rr * 0.36, 0, Math.PI * 2);
  m.fill();
  m.fillStyle = '#4c5258';
  for (let k = 0; k < 10; k++) {
    const a = (k / 10) * Math.PI * 2 + 0.31;
    m.beginPath();
    m.arc(cx + Math.cos(a) * rr * 0.27, cy + Math.sin(a) * rr * 0.27, rr * 0.035, 0, Math.PI * 2);
    m.fill();
  }
  m.fillStyle = '#d9dde1';
  m.beginPath();
  m.arc(cx, cy, rr * 0.14, 0, Math.PI * 2);
  m.fill();
}

let atlas: { map: THREE.Texture; orm: THREE.Texture } | null = null;
function coachAtlas() {
  if (atlas) return atlas;
  const mk = () => {
    const c = document.createElement('canvas');
    c.width = c.height = TS;
    return c;
  };
  const mc = mk(), oc = mk();
  const p: Pen = { m: mc.getContext('2d')!, o: oc.getContext('2d')! };
  p.o.fillStyle = ORM_PAINT;
  p.o.fillRect(0, 0, TS, TS);
  // black texel corner (tyre tread, wheel wells, underside)
  p.m.fillStyle = '#0d0e0f';
  p.m.fillRect(TS - 24, TS - 24, 24, 24);
  p.o.fillStyle = ORM_RUBBER;
  p.o.fillRect(TS - 24, TS - 24, 24, 24);
  const at = (a: number, d: number, e: number, f: number) => {
    p.m.setTransform(a, 0, 0, d, e, f);
    p.o.setTransform(a, 0, 0, d, e, f);
  };
  at(-SS, -SS, 6.1 * SS, 3.8 * SS);
  sideArt(p, true);
  at(SS, -SS, 6.1 * SS, 640 + 3.8 * SS);
  sideArt(p, false);
  at(FS, -FY, 10 + HW * FS, 1300 + 3.8 * FY);
  frontArt(p);
  at(-FS, -FY, 520 + HW * FS, 1300 + 3.8 * FY);
  rearArt(p);
  wheelArt(p);
  const tex = (c: HTMLCanvasElement, srgb: boolean) => {
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    t.anisotropy = 8;
    t.premultiplyAlpha = srgb;
    releaseAfterUpload(t); // painted once: the 2048 px canvas goes after the upload
    return t;
  };
  atlas = { map: tex(mc, true), orm: tex(oc, false) };
  return atlas;
}

let coachMat: THREE.MeshPhysicalMaterial | null = null;
/**
 * The coach material: paint from the instance colour, the skirt band (ORM r) from the per-instance
 * `zbBand` colour, decals from the premultiplied atlas on top; roughness / metalness from ORM g / b.
 */
export function coachMaterial() {
  if (coachMat) return coachMat;
  const a = coachAtlas();
  const m = new THREE.MeshPhysicalMaterial({ color: '#ffffff', map: a.map, roughness: 1, metalness: 1, roughnessMap: a.orm, metalnessMap: a.orm, envMapIntensity: 1.2, clearcoat: 1, clearcoatRoughness: 0.04 });
  m.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader
      .replace('void main() {', 'attribute vec3 zbBand;\nvarying vec3 vZbBand;\nvoid main() {\n vZbBand = zbBand;')
    sh.fragmentShader = sh.fragmentShader
      .replace('void main() {', 'varying vec3 vZbBand;\nvoid main() {')
      .replace(
        '#include <map_fragment>',
        `vec4 zbTex = texture2D( map, vMapUv );
        float zbB = texture2D( roughnessMap, vRoughnessMapUv ).r;
        vec3 zbPaint = diffuseColor.rgb;
        #ifdef USE_COLOR
          zbPaint *= mix( vColor.rgb, vZbBand, zbB );
        #endif
        diffuseColor.rgb = zbPaint * ( 1.0 - zbTex.a ) + zbTex.rgb;
        // clearcoat on bare paint and on glass (very smooth texels), not on rubber / trim
        float zbCoat = max( 1.0 - zbTex.a, 1.0 - step( 0.09, texture2D( roughnessMap, vRoughnessMapUv ).g ) );`,
      )
      .replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\n material.clearcoat *= zbCoat;')
      // the long flat flanks mirror the sky above the horizon and the dark ground below it; the soft
      // scene environment alone averages that to a flat mid-tone, so weight the coat by the reflected elevation
      .replace(
        '#include <lights_fragment_maps>',
        `#include <lights_fragment_maps>
        #ifdef USE_CLEARCOAT
        {
          vec3 zbR = inverseTransformDirection( reflect( - geometryViewDir, geometryClearcoatNormal ), viewMatrix );
          clearcoatRadiance *= mix( 0.45, 2.6, smoothstep( -0.04, 0.08, zbR.y ) );
        }
        #endif`,
      )
      .replace('#include <color_fragment>', '');
  };
  m.customProgramCacheKey = () => 'zbCoach3';
  return (coachMat = m);
}

// ---------------------------------------------------------------- geometry

function setUV(g: THREE.BufferGeometry, fn: (x: number, y: number, z: number, n: THREE.Vector3, c: THREE.Vector3) => [number, number]) {
  const out = g.index ? g.toNonIndexed() : g;
  const pos = out.getAttribute('position') as THREE.BufferAttribute;
  const uv = new Float32Array(pos.count * 2);
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), n = new THREE.Vector3(), ctr = new THREE.Vector3();
  for (let i = 0; i < pos.count; i += 3) {
    a.fromBufferAttribute(pos, i);
    b.fromBufferAttribute(pos, i + 1);
    c.fromBufferAttribute(pos, i + 2);
    n.subVectors(c, b).cross(new THREE.Vector3().subVectors(a, b)).normalize();
    ctr.copy(a).add(b).add(c).multiplyScalar(1 / 3);
    for (let k = 0; k < 3; k++) {
      const v = k === 0 ? a : k === 1 ? b : c;
      uv.set(fn(v.x, v.y, v.z, n, ctr), (i + k) * 2);
    }
  }
  out.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  return out;
}
const keepPNU = (g: THREE.BufferGeometry) => {
  for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(k)) g.deleteAttribute(k);
  if (!g.getAttribute('normal')) g.computeVertexNormals();
  return g;
};

let bodyGeo: THREE.BufferGeometry | null = null;
/** Shell (arches cut through), AC pod, wheel-well liners and wheels: one geometry, atlas uvs. */
export function coachGeometry() {
  if (bodyGeo) return bodyGeo;
  // side profile (z forward, y up), inset by the bevel that rounds every edge
  const s = new THREE.Shape();
  const yb = 0.42 + BEV, zf = L - BEV, zr = -L + BEV, top = ROOF - BEV, ar = ARCH_R + BEV;
  s.moveTo(zr + 0.16, yb);
  const a0 = Math.asin((yb - AXLE_Y) / ar);
  for (const az of [AXLES[1], AXLES[0]]) {
    s.lineTo(az - ar * Math.cos(a0), yb);
    s.absarc(az, AXLE_Y, ar, Math.PI - a0, a0, true);
  }
  s.lineTo(zf - 0.1, yb);
  s.quadraticCurveTo(zf, yb, zf, yb + 0.1);
  s.lineTo(zf, 1.28);
  // raked, very slightly curved windscreen up to a rounded roof cap
  s.quadraticCurveTo(zf - 0.1, 2.3, zf - 0.38, 3.15);
  s.quadraticCurveTo(zf - 0.5, top, zf - 0.85, top);
  s.lineTo(zr + 0.32, top);
  s.quadraticCurveTo(zr, top, zr, top - 0.32);
  s.lineTo(zr, yb + 0.16);
  s.quadraticCurveTo(zr, yb, zr + 0.16, yb);
  const depth = 2 * HW - 2 * BEV_T;
  const shell = new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: true, bevelThickness: BEV_T, bevelSize: BEV, bevelSegments: 5, curveSegments: 14 });
  shell.rotateY(-Math.PI / 2); // extrusion (local z) -> world -x; profile u -> world z
  shell.translate(depth / 2, 0, 0);
  // anything inside the arch opening (tunnel walls, the inner half of the bevel) is dark
  // (faces near an arch whose normal faces the axle are the tunnel and the inner half of the bevel)
  const inArch = (c: THREE.Vector3, n: THREE.Vector3) =>
    AXLES.some((az) => {
      const dz = az - c.z, dy = AXLE_Y - c.y, r = Math.hypot(dz, dy);
      return r < ARCH_R + 0.3 && (r < ARCH_R + 0.03 || (n.z * dz + n.y * dy) / r > 0.35);
    });
  const body = setUV(keepPNU(shell), (x, y, z, n, c) => {
    if (inArch(c, n)) return BLACK_UV;
    if (Math.abs(n.x) >= 0.7) return sideUV(n.x > 0, z, y);
    if (n.y > 0.7) return ROOF_UV;
    if (n.y < -0.5) return BLACK_UV;
    return endUV(n.z > 0, Math.max(-HW, Math.min(HW, x)), y);
  });
  const parts: THREE.BufferGeometry[] = [body];
  // roof air-conditioning pod and two escape hatches (body colour)
  const pod = new THREE.BoxGeometry(1.7, 0.2, 3.2, 1, 1, 1);
  pod.translate(0, ROOF + 0.1, -1.4);
  parts.push(setUV(keepPNU(pod), () => ROOF_UV));
  for (const z of [2.2, -4.2]) {
    const h = new THREE.BoxGeometry(0.8, 0.05, 0.8);
    h.translate(0, ROOF + 0.025, z);
    parts.push(setUV(keepPNU(h), () => ROOF_UV));
  }
  // wheel-well liners (so you cannot see through the arches to the far side)
  for (const az of AXLES) {
    for (const sx of [-1, 1]) {
      const pl = new THREE.PlaneGeometry(2 * ARCH_R + 0.1, ARCH_R + 0.25);
      pl.rotateY(sx * Math.PI / 2);
      pl.translate(sx * 0.42, AXLE_Y + (ARCH_R + 0.25) / 2 - 0.12, az);
      parts.push(setUV(keepPNU(pl), () => BLACK_UV));
    }
  }
  // wheels: tread / sidewall cylinder and an outer face with the atlas disc
  const wheel = (x: number, z: number, w: number, face: boolean) => {
    const tyre = new THREE.CylinderGeometry(WHEEL_R, WHEEL_R, w, 26, 1, true);
    tyre.rotateZ(Math.PI / 2);
    tyre.translate(x, AXLE_Y, z);
    parts.push(setUV(keepPNU(tyre), () => BLACK_UV));
    if (!face) return;
    const disc = new THREE.CircleGeometry(WHEEL_R, 32);
    const uv = disc.getAttribute('uv') as THREE.BufferAttribute;
    for (let i = 0; i < uv.count; i++) {
      uv.setXY(i, (WHEEL.x0 + uv.getX(i) * WHEEL.s) / TS, 1 - (WHEEL.y0 + (1 - uv.getY(i)) * WHEEL.s) / TS);
    }
    disc.rotateY(x > 0 ? Math.PI / 2 : -Math.PI / 2);
    disc.translate(x + Math.sign(x) * (w / 2 + 0.002), AXLE_Y, z);
    parts.push(keepPNU(disc));
  };
  for (const sx of [-1, 1]) {
    wheel(sx * 1.03, AXLES[0], 0.3, true);
    wheel(sx * 1.03, AXLES[1], 0.3, true);
    wheel(sx * 0.71, AXLES[1], 0.28, false);
  }
  bodyGeo = mergeGeometries(parts.map((g) => (g.index ? g.toNonIndexed() : g)))!;
  bodyGeo.computeBoundingSphere();
  return bodyGeo;
}

let detailGeo: THREE.BufferGeometry | null = null;
/** Near-only palette parts: rabbit-ear mirrors on arms over the screen, wipers. */
export function coachDetailGeometry() {
  if (detailGeo) return detailGeo;
  const parts: THREE.BufferGeometry[] = [];
  for (const sx of [-1, 1]) {
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(sx * 1.1, 3.34, 5.3),
      new THREE.Vector3(sx * 1.24, 3.36, 5.75),
      new THREE.Vector3(sx * 1.32, 3.12, 6.08),
      new THREE.Vector3(sx * 1.34, 2.82, 6.12),
    ]);
    parts.push(part(new THREE.TubeGeometry(curve, 16, 0.022, 6, false), '#16171a', PAL.satin));
    const head = new THREE.BoxGeometry(0.2, 0.4, 0.07);
    head.translate(sx * 1.34, 2.62, 6.12);
    parts.push(part(head, '#141517', PAL.satin));
    const glass = new THREE.PlaneGeometry(0.17, 0.36);
    glass.rotateY(Math.PI);
    glass.translate(sx * 1.34, 2.62, 6.084);
    parts.push(part(glass, '#8c969f', PAL.chrome));
  }
  // wipers lying along the bottom of the screen
  for (const [x0, x1] of [[-1.0, -0.08], [0.08, 1.0]]) {
    const w = new THREE.BoxGeometry(Math.abs(x1 - x0), 0.025, 0.02);
    w.rotateZ(0.06);
    w.translate((x0 + x1) / 2, 1.2, L + 0.015);
    parts.push(part(w, '#0f1012', PAL.satin));
  }
  detailGeo = mergeGeometries(parts)!;
  return detailGeo;
}

let plateGeo: THREE.BufferGeometry | null = null;
/** Front and rear plates, each mapped to a whole plate-atlas row (0..1). */
export function coachPlateGeometry() {
  if (plateGeo) return plateGeo;
  const f = new THREE.PlaneGeometry(0.52, 0.12);
  f.translate(0, 0.52, L + 0.012);
  const r = new THREE.PlaneGeometry(0.52, 0.12);
  r.rotateY(Math.PI);
  r.translate(0, 0.72, -L - 0.012);
  plateGeo = mergeGeometries([f, r])!;
  return plateGeo;
}

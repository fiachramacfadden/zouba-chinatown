// Hero taxi cabin: dashboard with the centre instrument strip, centre stack, console, steering column and
// wheel, pedals. Maker's emblems are left as plain blanks.
import * as THREE from 'three';
import type { MatKey } from './types';
import { DRIVE } from './types';
import { G, Kit, ax, bezel, box, bump, cabinX, clamp, cmat, cyl, decal, ellipse, grid, inset, lathe, lerp, normalTex, path, prism, rbox, ribbon, rng, rpoly, rrect, screenFoot, sstep, tex, tnoise, tube, worn } from './seats';
import type { P2, V3 } from './seats';

type Mat = MatKey | THREE.Material;

// ---------------------------------------------------------------- materials and atlases
const grainN = () => { const a = tnoise(96, 5), b = tnoise(200, 6), c = tnoise(31, 7); return normalTex('grainN', 512, (x, y) => a(x, y) * 0.5 + b(x, y) * 0.35 + c(x, y) * 0.3, 2.4, 1 / 0.045); };
/** Soft-touch dash skin with a fine leather-like grain. */
export const mDash = () => cmat('dashSkin', () => new THREE.MeshPhysicalMaterial({ color: '#18191b', roughness: 0.74, normalMap: grainN(), normalScale: new THREE.Vector2(0.55, 0.55) }), 'dust');
/** The scooped face under the brow: the same skin, a shade smoother. */
export const mFace = () => cmat('dashFace', () => new THREE.MeshPhysicalMaterial({ color: '#17181a', roughness: 0.68, normalMap: grainN(), normalScale: new THREE.Vector2(0.4, 0.4) }));
/** Harder lower plastics, slightly greyer. */
export const mDashLow = () => cmat('dashLow', () => new THREE.MeshPhysicalMaterial({ color: '#3b3d41', roughness: 0.7, normalMap: grainN(), normalScale: new THREE.Vector2(0.35, 0.35) }));
/** The same hard plastic where shoes reach it: kick panels, sills, the foot of the centre pillar. */
export const mDashLowScuffed = () => cmat('dashLowScuffed', () => new THREE.MeshPhysicalMaterial({ color: '#3b3d41', roughness: 0.7, normalMap: grainN(), normalScale: new THREE.Vector2(0.35, 0.35) }), 'scuff');
export const mTrim = () => cmat('dashTrim', () => new THREE.MeshPhysicalMaterial({ color: '#34363a', roughness: 0.5, normalMap: grainN(), normalScale: new THREE.Vector2(0.15, 0.15) }));
const leatherN = () => {
  const r = rng(21), pts: number[] = [];
  for (let i = 0; i < 520; i++) pts.push(r(), r());
  return normalTex('leatherN', 512, (x, y) => {
    let d1 = 9, d2 = 9;
    for (let i = 0; i < pts.length; i += 2) { let dx = Math.abs(x - pts[i]), dy = Math.abs(y - pts[i + 1]); if (dx > 0.5) dx = 1 - dx; if (dy > 0.5) dy = 1 - dy; const d = dx * dx + dy * dy; if (d < d1) { d2 = d1; d1 = d; } else if (d < d2) d2 = d; }
    return Math.min(1, (Math.sqrt(d2) - Math.sqrt(d1)) * 26);
  }, 1.6, 1 / 0.028);
};
export const mLeather = () => cmat('wheelLeather', () => new THREE.MeshPhysicalMaterial({ color: '#141518', roughness: 0.56, normalMap: leatherN(), normalScale: new THREE.Vector2(0.7, 0.7) }));
export const mLeatherWorn = () => cmat('wheelLeatherWorn', () => new THREE.MeshPhysicalMaterial({ color: '#101114', roughness: 0.3, normalMap: leatherN(), normalScale: new THREE.Vector2(0.28, 0.28), clearcoat: 0.25, clearcoatRoughness: 0.35 }));
const mCross = () => cmat('stitchCross', () => new THREE.MeshStandardMaterial({
  color: '#7d8085', roughness: 0.85, alphaTest: 0.4, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
  map: tex('stitchX', 64, 64, (c, w) => { c.clearRect(0, 0, w, w); c.strokeStyle = '#fff'; c.lineWidth = 9; c.lineCap = 'round'; c.beginPath(); c.moveTo(8, 10); c.lineTo(56, 54); c.moveTo(56, 10); c.lineTo(8, 54); c.stroke(); }, {}),
}));
export const mGrille = () => cmat('grille', () => new THREE.MeshPhysicalMaterial({
  color: '#ffffff', roughness: 0.6,
  map: tex('grilleC', 64, 64, (c, w) => { c.fillStyle = '#1b1c1e'; c.fillRect(0, 0, w, w); c.fillStyle = '#020202'; for (const [x, y] of [[16, 16], [48, 48]]) { c.beginPath(); c.arc(x, y, 9, 0, 7); c.fill(); } for (const [x, y] of [[48, 16], [16, 48]]) { c.beginPath(); c.arc(x, y, 9, 0, 7); c.fill(); } }, { repeat: 1 / 0.0052 }),
  normalMap: normalTex('grilleN', 64, (x, y) => { let h = 1; for (const [cx, cy] of [[0.25, 0.25], [0.75, 0.75], [0.75, 0.25], [0.25, 0.75]]) h = Math.min(h, sstep(0.1, 0.17, Math.hypot(x - cx, y - cy))); return h; }, 3, 1 / 0.0052),
}));
const mRibbed = () => cmat('ribRubber', () => new THREE.MeshPhysicalMaterial({ color: '#0d0d0e', roughness: 0.8, normalMap: normalTex('ribN', 64, (x) => Math.min(1, Math.abs(Math.sin(x * Math.PI * 4)) * 2.2), 3.5, 1 / 0.02) }));
const mRubberWorn = () => cmat('rubberWorn', () => new THREE.MeshPhysicalMaterial({ color: '#151516', roughness: 0.42 }));

const AT = 1024;
/** Atlas rectangle in pixels (top-left origin) -> uv rectangle. */
export const px = (x: number, y: number, w: number, h: number): number[] => [x / AT, 1 - (y + h) / AT, (x + w) / AT, 1 - y / AT];
export const SCR = {
  inst: [0, 0, 1024, 128], touch: [0, 128, 512, 288], mdt: [512, 128, 512, 288], clim: [0, 416, 512, 80], fare: [512, 416, 256, 96],
  phone: [0, 512, 256, 512], reader: [256, 512, 256, 128], term: [256, 640, 256, 192], clock: [768, 416, 256, 96], card2: [512, 512, 256, 160],
} as const;
type Ctx = CanvasRenderingContext2D;
const font = (c: Ctx, size: number, weight = 600) => { c.font = `${weight} ${size}px "Helvetica Neue", Arial, sans-serif`; };
let speedShown = 0;
function drawInst(c: Ctx) {
  const [X, Y, W, H] = SCR.inst;
  c.save(); c.translate(X, Y);
  c.fillStyle = '#010203'; c.fillRect(0, 0, W, H);
  c.textBaseline = 'middle';
  // left display: clock, outside temperature, trip data, energy flow
  c.fillStyle = '#9fd4ff'; font(c, 34, 500); c.textAlign = 'left'; c.fillText('10:42', 40, 34);
  c.fillStyle = '#cfd6dc'; font(c, 20, 500); c.fillText('31°C', 160, 36);
  c.fillStyle = '#7d8a94'; font(c, 17, 500); c.fillText('ODO  86412 km', 40, 74); c.fillText('TRIP A  214.6 km', 40, 100);
  c.fillStyle = '#7d8a94'; c.fillText('AVG', 252, 74); c.fillStyle = '#e8eef2'; font(c, 26, 600); c.fillText('4.1', 292, 72); c.fillStyle = '#7d8a94'; font(c, 14, 500); c.fillText('L/100km', 336, 76);
  // battery and energy bars
  c.strokeStyle = '#4c5a66'; c.lineWidth = 2; c.strokeRect(252, 92, 70, 20); c.fillStyle = '#4c5a66'; c.fillRect(322, 98, 4, 8);
  c.fillStyle = '#39b0ff'; for (let i = 0; i < 5; i++) c.fillRect(256 + i * 13, 96, 10, 12);
  c.fillStyle = '#2bd15a'; font(c, 20, 700); c.fillText('EV', 350, 102);
  // warning strip
  c.fillStyle = '#1e2a33'; for (let i = 0; i < 5; i++) { c.beginPath(); c.arc(420 + i * 22, 28, 7, 0, 7); c.fill(); }
  c.fillStyle = '#d43a2a'; c.beginPath(); c.arc(420, 28, 7, 0, 7); c.fill();
  c.fillStyle = '#19a049'; c.beginPath(); c.arc(464, 28, 7, 0, 7); c.fill();
  // divider between the two screens
  c.fillStyle = '#0b1218'; c.fillRect(508, 6, 8, H - 12);
  // right display: hybrid indicator, speed, fuel, range, gear
  const gx = 560, gy = 96;
  c.lineCap = 'butt'; c.lineWidth = 14;
  const seg = (a0: number, a1: number, col: string) => { c.strokeStyle = col; c.beginPath(); c.arc(gx + 80, gy + 60, 120, Math.PI * (1 + a0), Math.PI * (1 + a1)); c.stroke(); };
  seg(0.16, 0.3, '#1a6fd6'); seg(0.31, 0.58, '#1fae52'); seg(0.59, 0.68, '#8a949c'); seg(0.69, 0.84, '#c7ccd1');
  c.strokeStyle = '#ffffff'; c.lineWidth = 4; const na = Math.PI * (1 + 0.34 + clamp(speedShown / 140) * 0.3); c.beginPath(); c.moveTo(gx + 80 + Math.cos(na) * 96, gy + 60 + Math.sin(na) * 96); c.lineTo(gx + 80 + Math.cos(na) * 130, gy + 60 + Math.sin(na) * 130); c.stroke();
  c.fillStyle = '#6f7b85'; font(c, 13, 600); c.textAlign = 'center'; c.fillText('CHG', 560, 112); c.fillText('ECO', 640, 62); c.fillText('PWR', 722, 112);
  c.fillStyle = '#f4f7f9'; font(c, 92, 500); c.textAlign = 'right'; c.fillText(String(Math.round(speedShown)), 890, 62);
  c.fillStyle = '#93a0aa'; font(c, 20, 500); c.textAlign = 'left'; c.fillText('km/h', 898, 86);
  c.fillStyle = '#2bd15a'; font(c, 19, 700); c.fillText('READY', 898, 30);
  c.fillStyle = '#2bd15a'; font(c, 15, 700); c.fillText('ECO', 968, 56);
  // gear row
  font(c, 20, 700); c.textAlign = 'center';
  const gear = speedShown > 0.5 ? 'D' : 'P';
  ['P', 'R', 'N', 'D', 'B'].forEach((g, i) => { c.fillStyle = g === gear ? '#ffffff' : '#44505a'; c.fillText(g, 760 + i * 22, 112); if (g === gear) { c.strokeStyle = '#39b0ff'; c.lineWidth = 2; c.strokeRect(749 + i * 22, 99, 22, 24); } });
  // fuel
  c.fillStyle = '#93a0aa'; font(c, 13, 600); c.textAlign = 'left'; c.fillText('E', 898, 112); c.fillText('F', 1004, 112);
  for (let i = 0; i < 8; i++) { c.fillStyle = i < 5 ? '#e8eef2' : '#2a333b'; c.fillRect(912 + i * 11, 105, 8, 13); }
  c.restore();
}
function drawScreens(c: Ctx) {
  c.fillStyle = '#000'; c.fillRect(0, 0, AT, AT);
  drawInst(c);
  c.textBaseline = 'middle';
  { // head unit: audio screen
    const [X, Y, W, H] = SCR.touch; c.save(); c.translate(X, Y);
    const g = c.createLinearGradient(0, 0, 0, H); g.addColorStop(0, '#0d1c2b'); g.addColorStop(1, '#06101a'); c.fillStyle = g; c.fillRect(0, 0, W, H);
    c.fillStyle = '#12283c'; c.fillRect(0, 0, W, 40); c.fillStyle = '#cfe2f2'; font(c, 20, 600); c.textAlign = 'left'; c.fillText('FM 1', 18, 21); c.textAlign = 'right'; c.fillText('10:42', W - 18, 21);
    c.textAlign = 'center'; c.fillStyle = '#ffffff'; font(c, 64, 300); c.fillText('93.3', W / 2 - 20, 110); c.fillStyle = '#8fb3d1'; font(c, 22, 500); c.fillText('MHz', W / 2 + 90, 124);
    c.fillStyle = '#6d8aa3'; font(c, 18, 500); c.fillText('CITY RADIO  •  STEREO', W / 2, 160);
    for (let i = 0; i < 6; i++) { c.fillStyle = i === 2 ? '#1d6fc0' : '#13283a'; c.beginPath(); c.roundRect(14 + i * 82, 196, 74, 44, 6); c.fill(); c.fillStyle = '#d7e6f3'; font(c, 17, 600); c.fillText(['88.3', '90.5', '93.3', '95.8', '98.7', '100.3'][i], 51 + i * 82, 219); }
    c.fillStyle = '#0b1722'; c.fillRect(0, 252, W, 36); c.fillStyle = '#7f9bb3'; font(c, 15, 600); ['Source', 'Presets', 'Seek', 'Sound', 'Options'].forEach((t, i) => c.fillText(t, 52 + i * 102, 271));
    c.restore();
  }
  { // mobile data terminal: job and fare
    const [X, Y, W, H] = SCR.mdt; c.save(); c.translate(X, Y);
    c.fillStyle = '#eef1f4'; c.fillRect(0, 0, W, H);
    c.fillStyle = '#0f3d8c'; c.fillRect(0, 0, W, 38); c.fillStyle = '#fff'; font(c, 19, 700); c.textAlign = 'left'; c.fillText('FAREPOINT  MDT', 12, 20); c.textAlign = 'right'; font(c, 16, 600); c.fillText('HIRED  10:42', W - 12, 20);
    c.fillStyle = '#ffffff'; c.beginPath(); c.roundRect(10, 48, 300, 150, 8); c.fill();
    c.fillStyle = '#6b7480'; font(c, 14, 700); c.textAlign = 'left'; c.fillText('FARE', 22, 66); c.fillText('DIST', 22, 136); c.fillText('EXTRAS', 160, 136);
    c.fillStyle = '#10151c'; font(c, 54, 700); c.fillText('$ 12.80', 20, 102); font(c, 26, 700); c.fillText('6.4 km', 22, 166); c.fillText('$ 0.00', 160, 166);
    c.fillStyle = '#ffffff'; c.beginPath(); c.roundRect(320, 48, 182, 150, 8); c.fill();
    c.fillStyle = '#6b7480'; font(c, 14, 700); c.fillText('JOB 4471', 332, 66); c.fillStyle = '#10151c'; font(c, 15, 600); c.fillText('Pickup: Temple St', 332, 94); c.fillText('Drop: Keong Saik Rd', 332, 118);
    c.fillStyle = '#6b7480'; font(c, 13, 600); c.fillText('牌子 车资 距离', 332, 146); c.fillStyle = '#1f8f3f'; font(c, 15, 700); c.fillText('● ON TRIP', 332, 176);
    const b = (x: number, t: string, col: string) => { c.fillStyle = col; c.beginPath(); c.roundRect(x, 210, 116, 64, 8); c.fill(); c.fillStyle = '#fff'; font(c, 18, 700); c.textAlign = 'center'; c.fillText(t, x + 58, 243); };
    b(10, 'PAUSE', '#52606f'); b(134, 'EXTRAS', '#1b63c6'); b(258, 'PRINT', '#1b63c6'); b(382, 'END TRIP', '#c23a2a');
    c.restore();
  }
  { // climate strip
    const [X, Y, W, H] = SCR.clim; c.save(); c.translate(X, Y);
    c.fillStyle = '#020507'; c.fillRect(0, 0, W, H); c.fillStyle = '#bfe3ff'; c.textAlign = 'center';
    font(c, 46, 500); c.fillText('23.5', 86, 42); c.fillText('23.5', W - 86, 42); font(c, 17, 600); c.fillText('°C', 152, 28); c.fillText('°C', W - 20, 28);
    font(c, 18, 700); c.fillText('AUTO', 216, 24); c.fillText('A/C', 296, 24);
    for (let i = 0; i < 7; i++) { c.fillStyle = i < 3 ? '#bfe3ff' : '#1c2b36'; c.fillRect(196 + i * 18, 62 - i * 3, 13, 8 + i * 3); }
    c.restore();
  }
  { // taximeter: red seven-segment fare
    const [X, Y, W, H] = SCR.fare; c.save(); c.translate(X, Y);
    c.fillStyle = '#0a0000'; c.fillRect(0, 0, W, H);
    const segs: Record<string, string> = { '0': 'abcdef', '1': 'bc', '2': 'abged', '3': 'abgcd', '4': 'fgbc', '5': 'afgcd', '6': 'afgedc', '7': 'abc', '8': 'abcdefg', '9': 'abfgcd' };
    const digit = (x: number, ch: string, on: boolean) => {
      const w = 30, h = 56, t = 7, y = 20;
      const S: Record<string, number[]> = { a: [x + t, y, w - 2 * t, t], g: [x + t, y + h / 2 - t / 2, w - 2 * t, t], d: [x + t, y + h - t, w - 2 * t, t], f: [x, y + t / 2, t, h / 2 - t / 2], b: [x + w - t, y + t / 2, t, h / 2 - t / 2], e: [x, y + h / 2, t, h / 2 - t / 2], c: [x + w - t, y + h / 2, t, h / 2 - t / 2] };
      for (const s of 'abcdefg') { c.fillStyle = on && segs[ch]?.includes(s) ? '#ff2a1c' : '#2a0403'; const r = S[s]; c.fillRect(r[0], r[1], r[2], r[3]); }
    };
    c.fillStyle = '#ff2a1c'; font(c, 34, 700); c.textAlign = 'left'; c.fillText('$', 14, 50);
    digit(52, '8', false); digit(92, '4', true); c.fillStyle = '#ff2a1c'; c.fillRect(128, 70, 7, 7); digit(142, '1', true); digit(182, '0', true);
    c.fillStyle = '#ff6a50'; font(c, 11, 700); c.fillText('FARE', 222, 26); c.fillStyle = '#5a0e08'; c.fillText('EXTRA', 216, 46); c.fillText('KM', 228, 66);
    c.restore();
  }
  { // clock / passenger airbag strip
    const [X, Y, W, H] = SCR.clock; c.save(); c.translate(X, Y);
    c.fillStyle = '#020304'; c.fillRect(0, 0, W, H); c.fillStyle = '#e7a21a'; font(c, 22, 700); c.textAlign = 'center'; c.fillText('PASSENGER AIR BAG', W / 2, 30); c.fillStyle = '#e7a21a'; font(c, 26, 700); c.fillText('ON', W / 2 - 40, 66); c.fillStyle = '#3a2a08'; c.fillText('OFF', W / 2 + 40, 66);
    c.restore();
  }
  { // driver's phone: navigation
    const [X, Y, W, H] = SCR.phone; c.save(); c.translate(X, Y);
    c.fillStyle = '#dfe6df'; c.fillRect(0, 0, W, H);
    c.strokeStyle = '#ffffff'; c.lineWidth = 16; for (const [a, b, d, e] of [[-20, 120, 280, 180], [-20, 330, 280, 300], [60, -10, 90, 530], [190, -10, 170, 530]]) { c.beginPath(); c.moveTo(a, b); c.lineTo(d, e); c.stroke(); }
    c.fillStyle = '#c4d9bd'; c.fillRect(110, 190, 50, 90); c.fillStyle = '#bcd3ea'; c.fillRect(0, 400, 50, 112);
    c.strokeStyle = '#2a6df0'; c.lineWidth = 9; c.lineJoin = 'round'; c.beginPath(); c.moveTo(178, 470); c.lineTo(183, 310); c.lineTo(72, 322); c.lineTo(66, 150); c.stroke();
    c.fillStyle = '#2a6df0'; c.beginPath(); c.arc(178, 440, 12, 0, 7); c.fill(); c.strokeStyle = '#fff'; c.lineWidth = 3; c.stroke();
    c.fillStyle = '#156b3a'; c.fillRect(0, 0, W, 96); c.fillStyle = '#fff'; font(c, 30, 700); c.textAlign = 'left'; c.fillText('↰ 250 m', 16, 40); font(c, 17, 500); c.fillText('Keong Saik Rd', 18, 74);
    c.fillStyle = '#fff'; c.fillRect(0, H - 60, W, 60); c.fillStyle = '#10151c'; font(c, 22, 700); c.fillText('4 min', 16, H - 30); c.fillStyle = '#6b7480'; font(c, 16, 500); c.fillText('1.2 km · 10:46', 104, H - 29);
    c.restore();
  }
  { // contactless reader
    const [X, Y, W, H] = SCR.reader; c.save(); c.translate(X, Y);
    c.fillStyle = '#0a2a5a'; c.fillRect(0, 0, W, H); c.fillStyle = '#fff'; font(c, 26, 700); c.textAlign = 'center'; c.fillText('TAPGO', W / 2, 30); font(c, 34, 700); c.fillText('$12.80', W / 2, 72); c.fillStyle = '#a9c6ee'; font(c, 15, 600); c.fillText('TAP CARD OR PHONE  拍卡', W / 2, 108);
    c.restore();
  }
  { // handheld terminal
    const [X, Y, W, H] = SCR.term; c.save(); c.translate(X, Y);
    c.fillStyle = '#f4f6f8'; c.fillRect(0, 0, W, H); c.fillStyle = '#143a7a'; c.fillRect(0, 0, W, 34); c.fillStyle = '#fff'; font(c, 18, 700); c.textAlign = 'left'; c.fillText('FAREPOINT PAY', 10, 18);
    c.fillStyle = '#10151c'; font(c, 20, 600); c.fillText('AMOUNT', 14, 66); font(c, 44, 700); c.fillText('$12.80', 14, 110); c.fillStyle = '#1f8f3f'; font(c, 17, 700); c.fillText('INSERT / TAP / SWIPE', 14, 160);
    c.restore();
  }
  { // card reader second display (status LEDs)
    const [X, Y, W, H] = SCR.card2; c.save(); c.translate(X, Y);
    c.fillStyle = '#000'; c.fillRect(0, 0, W, H); for (let i = 0; i < 4; i++) { c.fillStyle = i === 0 ? '#39ff6a' : '#06240e'; c.beginPath(); c.arc(40 + i * 58, 80, 16, 0, 7); c.fill(); }
    c.restore();
  }
}
let screenTex: THREE.CanvasTexture | null = null;
export const mScreen = () => cmat('screens', () => {
  screenTex = tex('screens', AT, AT, drawScreens, { clampEdge: true });
  return new THREE.MeshPhysicalMaterial({ color: '#000000', roughness: 0.08, emissive: '#ffffff', emissiveMap: screenTex, emissiveIntensity: 0.9, clearcoat: 0.5, clearcoatRoughness: 0.04 });
}, 'prints');
/** Redraw the speed read-out of the instrument strip (km/h). Cheap; call when the shown value changes. */
export function setSpeedDisplay(kmh: number) {
  const v = Math.max(0, Math.round(kmh));
  if (v === speedShown || !screenTex) { speedShown = v; return; }
  speedShown = v;
  const cv = screenTex.image as HTMLCanvasElement;
  drawInst(cv.getContext('2d')!);
  screenTex.needsUpdate = true;
}

// white legends and pictograms, one 128 px cell each
const ICONS = ['P', 'gate', 'POWER', 'hazard', 'AUTO', 'OFF', 'fdef', 'rdef', 'recirc', 'A/C', 'up', 'down', 'HOME', 'MENU', 'AUDIO', 'MAP', 'PHONE', 'APPS', 'SETUP', 'INFO', 'EV\nMODE', 'ECO\nMODE', 'PWR\nMODE', 'dpad', 'MODE', 'vol+', 'vol-', 'cruise', 'lane', 'TRIP', 'back', 'turn', 'lights', 'wiper', 'USB', '12V\n120W', 'SRS\nAIRBAG', 'talk', 'hang', 'fan', 'lock', 'win', 'mirror', 'oval', 'SYNC', 'MIST', 'heat', 'dot', 'ring', 'OPEN', 'PUSH', 'bars'] as const;
type Icon = (typeof ICONS)[number];
function drawIcon(c: Ctx, name: string) {
  c.strokeStyle = c.fillStyle = '#ffffff'; c.lineWidth = 7; c.lineCap = 'round'; c.lineJoin = 'round'; c.textAlign = 'center'; c.textBaseline = 'middle';
  const text = (t: string, size: number) => { const ls = t.split('\n'); font(c, size, 700); ls.forEach((l, i) => c.fillText(l, 64, 66 + (i - (ls.length - 1) / 2) * size * 1.08)); };
  const arrow = (x0: number, y0: number, x1: number, y1: number) => { c.beginPath(); c.moveTo(x0, y0); c.lineTo(x1, y1); c.stroke(); const a = Math.atan2(y1 - y0, x1 - x0); c.beginPath(); c.moveTo(x1, y1); c.lineTo(x1 - 16 * Math.cos(a - 0.6), y1 - 16 * Math.sin(a - 0.6)); c.moveTo(x1, y1); c.lineTo(x1 - 16 * Math.cos(a + 0.6), y1 - 16 * Math.sin(a + 0.6)); c.stroke(); };
  const wavy = (x: number) => { c.beginPath(); c.moveTo(x, 96); c.bezierCurveTo(x - 14, 78, x + 14, 62, x, 44); c.stroke(); };
  switch (name) {
    case 'P': text('P', 92); c.lineWidth = 6; c.strokeRect(20, 14, 88, 100); break;
    case 'gate': font(c, 30, 700); c.fillText('R', 40, 22); c.fillText('N', 40, 64); c.fillText('D', 40, 106); c.fillText('B', 100, 106); c.lineWidth = 3; c.beginPath(); c.moveTo(64, 24); c.lineTo(84, 24); c.lineTo(84, 104); c.lineTo(64, 104); c.moveTo(84, 64); c.lineTo(104, 64); c.stroke(); break;
    case 'POWER': font(c, 26, 700); c.fillText('POWER', 64, 36); c.lineWidth = 6; c.beginPath(); c.arc(64, 84, 20, -1.0, Math.PI + 1.0); c.stroke(); c.beginPath(); c.moveTo(64, 58); c.lineTo(64, 84); c.stroke(); break;
    case 'hazard': c.strokeStyle = '#ff3a2a'; c.lineWidth = 9; c.beginPath(); c.moveTo(64, 18); c.lineTo(114, 106); c.lineTo(14, 106); c.closePath(); c.stroke(); c.lineWidth = 6; c.beginPath(); c.moveTo(64, 48); c.lineTo(88, 92); c.lineTo(40, 92); c.closePath(); c.stroke(); break;
    case 'fdef': c.lineWidth = 6; c.beginPath(); c.moveTo(18, 100); c.quadraticCurveTo(64, 84, 110, 100); c.lineTo(96, 34); c.quadraticCurveTo(64, 22, 32, 34); c.closePath(); c.stroke(); wavy(44); wavy(64); wavy(84); break;
    case 'rdef': c.lineWidth = 6; c.strokeRect(20, 30, 88, 68); wavy(44); wavy(64); wavy(84); break;
    case 'recirc': c.lineWidth = 6; c.beginPath(); c.moveTo(14, 84); c.lineTo(28, 84); c.quadraticCurveTo(34, 52, 62, 48); c.lineTo(92, 48); c.quadraticCurveTo(110, 62, 114, 84); c.lineTo(114, 92); c.lineTo(14, 92); c.closePath(); c.stroke(); arrow(86, 72, 50, 72); c.beginPath(); c.arc(86, 66, 6, -1.57, 1.57); c.stroke(); break;
    case 'up': c.beginPath(); c.moveTo(34, 82); c.lineTo(64, 46); c.lineTo(94, 82); c.closePath(); c.fill(); break;
    case 'down': c.beginPath(); c.moveTo(34, 46); c.lineTo(64, 82); c.lineTo(94, 46); c.closePath(); c.fill(); break;
    case 'dpad': for (let i = 0; i < 4; i++) { c.save(); c.translate(64, 64); c.rotate(i * Math.PI / 2); c.beginPath(); c.moveTo(-10, -42); c.lineTo(0, -54); c.lineTo(10, -42); c.closePath(); c.fill(); c.restore(); } break;
    case 'vol+': case 'vol-': c.beginPath(); c.moveTo(22, 52); c.lineTo(40, 52); c.lineTo(60, 34); c.lineTo(60, 94); c.lineTo(40, 76); c.lineTo(22, 76); c.closePath(); c.fill(); c.lineWidth = 7; c.beginPath(); c.moveTo(76, 64); c.lineTo(108, 64); if (name === 'vol+') { c.moveTo(92, 48); c.lineTo(92, 80); } c.stroke(); break;
    case 'cruise': c.lineWidth = 6; c.beginPath(); c.arc(64, 76, 36, Math.PI, 0); c.stroke(); c.beginPath(); c.moveTo(64, 76); c.lineTo(84, 52); c.stroke(); arrow(64, 18, 64, 36); break;
    case 'lane': c.lineWidth = 6; c.beginPath(); c.moveTo(34, 108); c.lineTo(48, 20); c.moveTo(94, 108); c.lineTo(80, 20); c.stroke(); c.strokeRect(52, 56, 24, 40); break;
    case 'back': arrow(100, 84, 30, 84); c.beginPath(); c.moveTo(100, 84); c.lineTo(100, 44); c.lineTo(60, 44); c.stroke(); break;
    case 'turn': arrow(56, 64, 16, 64); arrow(72, 64, 112, 64); break;
    case 'lights': c.lineWidth = 6; c.beginPath(); c.arc(54, 64, 26, -Math.PI / 2, Math.PI / 2); c.closePath(); c.stroke(); for (let i = -1; i <= 1; i++) { c.beginPath(); c.moveTo(22, 64 + i * 18); c.lineTo(-4 + 12, 64 + i * 18 + 6); c.stroke(); } c.beginPath(); for (let i = -1; i <= 1; i++) { c.moveTo(90, 64 + i * 18); c.lineTo(116, 64 + i * 18); } c.stroke(); break;
    case 'wiper': c.lineWidth = 6; c.beginPath(); c.moveTo(14, 44); c.quadraticCurveTo(64, 18, 114, 44); c.lineTo(100, 100); c.lineTo(28, 100); c.closePath(); c.stroke(); c.beginPath(); c.moveTo(64, 98); c.lineTo(92, 46); c.stroke(); break;
    case 'talk': case 'hang': c.lineWidth = 12; c.beginPath(); if (name === 'talk') { c.moveTo(34, 34); c.quadraticCurveTo(36, 92, 94, 94); } else { c.moveTo(22, 76); c.quadraticCurveTo(64, 36, 106, 76); } c.stroke(); break;
    case 'fan': c.lineWidth = 6; for (let i = 0; i < 4; i++) { c.save(); c.translate(64, 64); c.rotate(i * Math.PI / 2); c.beginPath(); c.ellipse(0, -26, 12, 22, 0.4, 0, 7); c.stroke(); c.restore(); } break;
    case 'lock': c.lineWidth = 7; c.strokeRect(34, 58, 60, 48); c.beginPath(); c.arc(64, 58, 20, Math.PI, 0); c.stroke(); break;
    case 'win': c.lineWidth = 6; c.beginPath(); c.moveTo(22, 100); c.lineTo(22, 60); c.lineTo(58, 26); c.lineTo(106, 26); c.lineTo(106, 100); c.closePath(); c.stroke(); arrow(64, 50, 64, 86); break;
    case 'mirror': c.lineWidth = 6; c.beginPath(); c.roundRect(24, 36, 80, 56, 12); c.stroke(); arrow(64, 64, 64, 46); arrow(64, 64, 84, 64); break;
    case 'oval': c.beginPath(); c.ellipse(64, 64, 56, 36, 0, 0, 7); c.fill(); break;
    case 'heat': c.lineWidth = 6; c.beginPath(); c.moveTo(40, 104); c.lineTo(36, 60); c.moveTo(40, 104); c.lineTo(92, 104); c.stroke(); wavy(58); wavy(80); break;
    case 'dot': c.beginPath(); c.arc(64, 64, 30, 0, 7); c.fill(); break;
    case 'ring': c.lineWidth = 8; c.beginPath(); c.arc(64, 64, 46, 0, 7); c.stroke(); break;
    case 'bars': for (let i = 0; i < 5; i++) c.fillRect(14 + i * 21, 96 - i * 16, 15, 12 + i * 16); break;
    default: text(name, name.includes('\n') ? 30 : name.length > 4 ? 30 : name.length > 2 ? 40 : 56);
  }
}
export function icon(name: Icon): number[] { const i = ICONS.indexOf(name); return px((i % 8) * 128, Math.floor(i / 8) * 128, 128, 128); }
const labelTex = () => tex('labels', AT, AT, (c) => { c.clearRect(0, 0, AT, AT); ICONS.forEach((n, i) => { c.save(); c.translate((i % 8) * 128, Math.floor(i / 8) * 128); c.beginPath(); c.rect(2, 2, 124, 124); c.clip(); drawIcon(c, n); c.restore(); }); }, { clampEdge: true });
/** Printed legends: white, lightly back-lit. */
export const mLabel = () => cmat('labels', () => new THREE.MeshStandardMaterial({ color: '#e9ecef', map: labelTex(), emissive: '#ffffff', emissiveMap: labelTex(), emissiveIntensity: 0.22, roughness: 0.6, transparent: true, alphaTest: 0.08, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 }));

/** Dark legends for pale keys. */
export const mLabelDark = () => cmat('labelsDark', () => new THREE.MeshStandardMaterial({ color: '#15171a', alphaMap: labelTex(), roughness: 0.6, transparent: true, alphaTest: 0.08, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 }));

const T4 = (...m: THREE.Matrix4[]) => m.reduce((a, b) => a.clone().multiply(b));
const tr = (x: number, y: number, z: number) => new THREE.Matrix4().makeTranslation(x, y, z);
const rotX = (a: number) => new THREE.Matrix4().makeRotationX(a);
const rotY = (a: number) => new THREE.Matrix4().makeRotationY(a);
const rotZ = (a: number) => new THREE.Matrix4().makeRotationZ(a);
export const M4 = { T4, tr, rotX, rotY, rotZ };
/** A frame whose +z looks along dir from p (x to the viewer's right, y up). */
export function frame(p: V3, dir: V3, roll = 0) {
  const z = new THREE.Vector3(dir[0], dir[1], dir[2]).normalize();
  const up = Math.abs(z.y) > 0.98 ? new THREE.Vector3(0, 0, -Math.sign(z.y)) : new THREE.Vector3(0, 1, 0);
  const x = up.clone().cross(z).normalize(), y = z.clone().cross(x);
  const m = new THREE.Matrix4().makeBasis(x, y, z);
  if (roll) m.multiply(rotZ(roll));
  return m.setPosition(p[0], p[1], p[2]);
}

/** Push-button: a low rounded key with an optional legend. Modelled facing +z. */
export function key(k: Kit, M: THREE.Matrix4, w: number, h: number, ic: Icon | null, mat: Mat = 'blackSatin', depth = 0.0022, r = 0.0025, icScale = 0.78) {
  k.put(mat, prism(rrect(w, h, r, k.hero ? 3 : 1), -0.002, depth, 0.0008).xf(M));
  if (ic && k.lod <= 1) { const s = Math.min(w, h) * icScale; k.put(mLabel(), decal(s, s, icon(ic)).at(0, 0, depth + 0.00015).xf(M), undefined, true); }
}
export function label(k: Kit, M: THREE.Matrix4, x: number, y: number, s: number, ic: Icon, z = 0.0002) { if (k.lod <= 1) k.put(mLabel(), decal(s, s, icon(ic)).at(x, y, z).xf(M), undefined, true); }
export function knob(k: Kit, M: THREE.Matrix4, r: number, h: number, mat: Mat = 'blackSatin') {
  const g = lathe([[r * 1.05, 0], [r, h * 0.2], [r * 0.94, h - 0.0012], [r * 0.86, h], [0, h]], k.hero ? 28 : 10).cr(35).rx(Math.PI / 2);
  k.put(mat, g.xf(M));
  if (k.hero) { k.put('satinMetal', lathe([[r * 1.1, 0], [r * 1.1, 0.0015], [r * 1.0, 0.002]], 28).rx(Math.PI / 2).xf(M)); k.put('whitePlastic', rbox(0.0012, r * 0.5, 0.0006, 0.0002, 1, 1).at(0, r * 0.55, h).xf(M)); }
}

function spanAt(o: P2[], y: number): [number, number] {
  let a = Infinity, b = -Infinity;
  for (let i = 0; i < o.length; i++) { const p = o[i], q = o[(i + 1) % o.length]; if ((p[1] - y) * (q[1] - y) <= 0 && p[1] !== q[1]) { const x = lerp(p[0], q[0], (y - p[1]) / (q[1] - p[1])); a = Math.min(a, x); b = Math.max(b, x); } }
  return [a, b];
}
/** Air vent: bezel, deep dark throat, tilting slats with a thumb tab, vertical vanes behind. Faces +z. */
export function vent(k: Kit, M: THREE.Matrix4, o: P2[], slats: number, tilt = 0.25, frameMat: Mat = 'blackSatin', vertical = false) {
  k.put(frameMat, bezel(o, [[-0.0045, -0.006], [-0.0045, 0.0012], [-0.003, 0.003], [0.0, 0.003], [0.0015, 0.0018], [0.0025, -0.03]]).xf(M));
  k.put('primerBlack', prism(inset(o, 0.002), -0.0305, -0.03, 0, true).xf(M));
  if (k.lod > 0) { k.put('blackGrain', prism(inset(o, 0.002), -0.007, -0.006, 0, true).xf(M)); return; }
  let y0 = Infinity, y1 = -Infinity, x0 = Infinity, x1 = -Infinity;
  for (const p of o) { y0 = Math.min(y0, p[1]); y1 = Math.max(y1, p[1]); x0 = Math.min(x0, p[0]); x1 = Math.max(x1, p[0]); }
  if (!vertical) {
    for (let i = 0; i < slats; i++) {
      const y = lerp(y0, y1, (i + 0.5) / slats), [a, b] = spanAt(o, y);
      k.put('blackSatin', rbox(b - a - 0.005, 0.0036, 0.016, 0.0016, 1, 1).rx(tilt + 0.12).at((a + b) / 2, y, -0.0075).xf(M));
      if (i === Math.floor(slats / 2)) { k.put('blackSatin', rbox(0.02, 0.0056, 0.009, 0.002, 1, 2).rx(tilt).at((a + b) / 2, y, 0.0005).xf(M)); k.put('chrome', rbox(0.018, 0.0062, 0.002, 0.0008, 1, 1).rx(tilt).at((a + b) / 2, y + 0.0003, 0.0045).xf(M)); }
    }
    for (let i = 0; i < 5; i++) { const x = lerp(x0, x1, (i + 0.5) / 5); k.put('blackGrain', rbox(0.002, y1 - y0 - 0.006, 0.012, 0, 1, 1).ry(0.15).at(x, (y0 + y1) / 2, -0.023).xf(M)); }
  } else {
    for (let i = 0; i < slats; i++) {
      const x = lerp(x0, x1, (i + 0.5) / slats);
      k.put('blackGrain', rbox(0.0022, y1 - y0 - 0.005, 0.017, 0.001, 1, 1).ry(tilt).at(x, (y0 + y1) / 2, -0.009).xf(M));
      if (i === Math.floor(slats / 2)) k.put('blackSatin', rbox(0.0056, 0.02, 0.009, 0.002, 1, 2).ry(tilt).at(x, (y0 + y1) / 2, 0.0005).xf(M));
    }
    for (let i = 0; i < 6; i++) { const y = lerp(y0, y1, (i + 0.5) / 6); k.put('blackGrain', rbox(x1 - x0 - 0.006, 0.002, 0.012, 0, 1, 1).at((x0 + x1) / 2, y, -0.023).xf(M)); }
  }
}

// ---------------------------------------------------------------- dashboard body
// Proportions read off the dated photographs of the XW50 cabin (look-only set, see docs/vehicles/REFS.md): a deep
// top pad from the foot of the screen back to a brow; under the brow a scooped face that slides out toward the
// cabin to a bright-edged blade at steering-hub height; under the blade a gloss ledge that draws back to the
// lower panels. A long low instrument hood sits on the pad on the car's centreline. The centre stack is a
// separate upright tablet standing off the face.
const DW = 0.8, GC = 0.72;
/** Foot of the screen glass over the dash: z, and the height of the dash top where it tucks under it. */
const screenBaseZ = (x: number) => { const a = Math.abs(x); return screenFoot(Math.min(a, GC))[0] - 0.004 + 0.5 * Math.max(0, a - GC); };
const screenBaseY = (x: number) => { const a = Math.abs(x); return screenFoot(Math.min(a, GC))[1] - 0.012 - 1.6 * Math.max(0, a - GC); };
/** Rear edge of the top pad. */
const browZ = (x: number) => 0.672 - 0.058 * Math.min(1.1, (x / 0.74) * (x / 0.74)) - 0.012 * bump(x, DRIVE.hub[0], 0.2);
/** Nose of the blade under the face: it stands out toward the cabin past the brow. */
const bladeZ = (x: number) => browZ(x) - 0.058 + 0.02 * sstep(0.2, 0.1, Math.abs(x));
const padY = (x: number) => 0.951 + 0.004 * bump(x, DRIVE.hub[0], 0.21) - 0.052 * sstep(0.48, 0.8, Math.abs(x));
const bladeY = (x: number) => 0.798 - 0.014 * sstep(0.3, 0.78, Math.abs(x));
/** Instrument hood: half-width, and how far under it the pad is sunk into a tray (0..1). */
const HOOD_HW = 0.288;
const hoodIn = (x: number) => sstep(HOOD_HW - 0.03, HOOD_HW - 0.12, Math.abs(x));
/** Trim a dash vertex to the cabin's side wall. */
const fitX = (x: number, y: number, z: number) => { const lim = cabinX(z, y) - 0.004; return x > lim ? lim : x < -lim ? -lim : x; };
export const SEG = 20;
/** Dash section at x: [z, y] key points from the screen base, over the brow, down the face to the underside. */
function section(x: number): P2[] {
  const sb = screenBaseZ(x), bz = browZ(x), lz = bladeZ(x), yb = screenBaseY(x), deck = padY(x), by = bladeY(x);
  const knee = 0.09 * sstep(0.26, 0.12, Math.abs(x - DRIVE.hub[0])), bot = 0.468 + knee;
  // the tray under the hood: the pad falls away toward the displays
  const tray = hoodIn(x), t1 = 0.042 * tray, t2 = 0.02 * tray;
  return [
    [sb + 0.03, yb - 0.012], [sb - 0.07, yb + 0.006], [lerp(sb, bz, 0.5), lerp(yb, deck, 0.62) + 0.003 - t1], [bz + 0.11, deck + 0.001 - t2], [bz + 0.04, deck],
    [bz + 0.009, deck - 0.011], [bz + 0.002, deck - 0.03], [bz + 0.013, deck - 0.054], [lerp(bz, lz, 0.2) + 0.022, lerp(deck - 0.054, by, 0.5)],
    [lz + 0.03, by + 0.036], [lz + 0.008, by + 0.013], [lz, by + 0.002], [lz + 0.003, by - 0.009], [lz + 0.03, by - 0.019], [lz + 0.062, by - 0.031],
    [lz + 0.071, by - 0.052], [lz + 0.066, by - 0.14], [lz + 0.075, bot + 0.085], [lz + 0.1, bot + 0.02], [lz + 0.17, bot], [lz + 0.36, bot],
  ];
}
function cr(p: P2[], t: number): P2 {
  const n = p.length - 1, s = clamp(t, 0, 1) * n, i = Math.min(n - 1, Math.floor(s)), f = s - i;
  const a = p[Math.max(0, i - 1)], b = p[i], c = p[i + 1], d = p[Math.min(n, i + 2)];
  const h = (k: 0 | 1) => 0.5 * (2 * b[k] + (-a[k] + c[k]) * f + (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * f * f + (-a[k] + 3 * b[k] - 3 * c[k] + d[k]) * f * f * f);
  return [h(0), h(1)];
}
/** Point on the dash skin: x across the car, v down the section (key point number / SEG). */
export function dashPoint(x: number, v: number): V3 { const q = cr(section(x), v); return [x, q[1], q[0]]; }
/** Point and outward normal of the dash skin at (x, key point number). */
export function dashFrame(x: number, kp: number): { p: V3; n: V3 } {
  const p = dashPoint(x, kp / SEG), a = dashPoint(x, (kp - 0.05) / SEG), b = dashPoint(x, (kp + 0.05) / SEG);
  const ny = -(b[2] - a[2]), nz = b[1] - a[1], l = Math.hypot(ny, nz) || 1;
  return { p, n: [0, ny / l, nz / l] };
}
/** Height of the dash top at (x, z). */
export function deckY(x: number, z: number) {
  const s = section(x);
  let lo = 0, hi = 4.4 / SEG;
  for (let i = 0; i < 24; i++) { const m = (lo + hi) / 2; if (cr(s, m)[0] > z) lo = m; else hi = m; }
  return cr(s, lo)[1];
}

function dashBody(k: Kit) {
  const nu = k.n(76, 14), per = k.hero ? 3 : 2, nv = SEG * per;
  const g = new G();
  for (let i = 0; i <= nu; i++) {
    const x = lerp(-DW, DW, i / nu), s = section(x);
    let L = 0, prev: P2 | null = null;
    for (let j = 0; j <= nv; j++) { const q = cr(s, j / nv); if (prev) L += Math.hypot(q[0] - prev[0], q[1] - prev[1]); prev = q; g.v(fitX(x, q[1], q[0]), q[1], q[0], x, L); }
  }
  g.grp = [];
  const w = nv + 1;
  for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) {
    const a = i * w + j;
    g.quad(a, a + w, a + w + 1, a + 1);
    const kk = j / per, id = kk < 6 ? 0 : kk < 11 ? 1 : kk < 15 ? 2 : 3;
    g.grp.push(id, id);
  }
  g.crease = 60;
  k.put(mDash(), g.part(0));
  k.put(mFace(), g.part(1));
  k.put(worn('blackGloss', 'prints'), g.part(2));
  k.put(mDashLow(), g.part(3));
  // square-cut ends
  for (const s of [-1, 1]) {
    const sec = section(s * DW), ring: P2[] = [];
    for (let j = 0; j <= nv; j += k.hero ? 1 : 2) ring.push(cr(sec, j / nv));
    const cap = new G(), base = 0;
    for (const p of ring) cap.v(fitX(s * DW, p[1], p[0]), p[1], p[0], p[0], p[1]);
    const tris = THREE.ShapeUtils.triangulateShape(ring.map((p) => new THREE.Vector2(p[0], p[1])), []);
    for (const t of tris) {
      const A = ring[t[0]], B = ring[t[1]], C = ring[t[2]];
      const ccw = (B[0] - A[0]) * (C[1] - A[1]) - (B[1] - A[1]) * (C[0] - A[0]) > 0;
      // (z, y) anticlockwise faces -x
      if (ccw === (s < 0)) cap.tri(base + t[0], base + t[1], base + t[2]); else cap.tri(base + t[0], base + t[2], base + t[1]);
    }
    k.put('blackGrain', cap);
  }
}

/** A thin dark line laid on the dash skin (panel gaps): points given as [x, key point number]. */
function gapLine(k: Kit, pts: P2[], closed: boolean, r = 0.0011, mat: Mat = 'primerBlack') {
  if (!k.hero) return;
  const P: V3[] = [];
  const all = closed ? [...pts, pts[0]] : pts;
  for (let i = 0; i < all.length - 1; i++) { const n = 10; for (let j = 0; j < n + (i === all.length - 2 ? 1 : 0); j++) { const f = dashFrame(lerp(all[i][0], all[i + 1][0], j / n), lerp(all[i][1], all[i + 1][1], j / n)); P.push([fitX(f.p[0], f.p[1], f.p[2]), f.p[1] - f.n[1] * 0.0004, f.p[2] - f.n[2] * 0.0004]); } }
  k.put(mat, tube(P, r, 5, false));
}

/** The instrument hood: a long low visor over a slot, the two colour displays deep inside behind one dark lens. */
function binnacle(k: Kit) {
  const HW = HOOD_HW, zd = 0.985;
  // seen from the cabin the visor is a flat-topped arch; its top falls away forward to the pad under the screen
  const hgt = (x: number) => 0.074 * Math.pow(Math.max(0, 1 - Math.pow(Math.abs(x) / HW, 3)), 0.62);
  const lipZ = (x: number) => 0.765 + 0.075 * Math.pow(Math.abs(x) / HW, 2.6);
  // outer skin: from its foot near the screen, up the top to the lip, round the lip, back along the ceiling of the slot and down behind the displays
  const prof = (x: number): P2[] => {
    const h = hgt(x), lip = lipZ(x), y0 = padY(x) - 0.002, zf = screenBaseZ(x) - 0.055, yf = deckY(x, zf);
    const th = 0.013 * Math.min(1, h / 0.02);
    const top = (z: number) => { const t = clamp((z - lip) / (zf - lip)); return lerp(y0, yf, t) + h * (1 - Math.pow(t, 1.6)); };
    const zb = zd + 0.05;
    return [[zf, yf - 0.004], [lerp(zf, lip, 0.3), top(lerp(zf, lip, 0.3))], [lerp(zf, lip, 0.62), top(lerp(zf, lip, 0.62))], [lip + 0.03, top(lip + 0.03)], [lip + 0.006, y0 + h - 0.002], [lip - 0.001, y0 + h - th * 0.5], [lip + 0.005, y0 + h - th],
      [lip + 0.03, top(lip + 0.03) - th - 0.001], [lerp(lip, zb, 0.5), top(lerp(lip, zb, 0.5)) - th - 0.002], [zb - 0.02, top(zb - 0.02) - th - 0.002], [zb, top(zb) - th - 0.012], [zb, Math.min(top(zb) - th - 0.012, deckY(x, zb) - 0.004)]];
  };
  const nu = k.n(48, 10), nv = k.hero ? 33 : 12;
  const g = grid((u, v) => { const x = lerp(-HW, HW, u), q = cr(prof(x), v); return [x, q[1], q[0]]; }, nu, nv, false, (u, v) => [u * 0.55, v * 0.4]);
  k.put(mDash(), g);
  // display wall: a gloss lens the width of the slot, the lit strip behind it nearer the driver
  const yF = deckY(0, zd), tilt = 0.42;
  const M = T4(tr(0, yF + 0.016, zd), rotY(Math.PI), rotX(-tilt));
  k.put(worn('blackGloss', 'prints'), rbox(0.5, 0.048, 0.006, 0.003, 1, 2).xf(M));
  k.put(mScreen(), decal(0.32, 0.04, px(SCR.inst[0], SCR.inst[1], SCR.inst[2], SCR.inst[3])).at(0.04, 0.0, 0.0033).xf(M));
}

function dashDetails(k: Kit) {
  const hero = k.hero;
  // oval side vents with a bright ring, set in the face at each end
  for (const s of [-1, 1]) {
    const f = dashFrame(s * 0.612, 8.1);
    const o = rpoly(s > 0 ? [[-0.064, -0.026], [0.06, -0.031], [0.064, 0.031], [-0.064, 0.027]] : [[-0.06, -0.031], [0.064, -0.026], [0.064, 0.027], [-0.064, 0.031]], 0.024, 6);
    // viewer's right is -x, so the outline is drawn mirrored for the left-hand end
    vent(k, frame([f.p[0], f.p[1], f.p[2] - 0.006], [-s * 0.3, 0.12, -1]), o, 4, 0.2, 'satinMetal');
  }
  // defroster outlets along the screen base
  if (k.lod <= 1) for (const s of [-1, 1]) for (let i = 0; i < 3; i++) {
    const x = s * (0.14 + i * 0.2), z = screenBaseZ(x) - 0.06, y = deckY(x, z), x2 = x + s * 0.01, a = Math.atan2(screenBaseZ(x2) - screenBaseZ(x), x2 - x), sl = Math.atan2(deckY(x, z + 0.01) - y, 0.01);
    if (Math.abs(x) < HOOD_HW + 0.02) continue;
    const M = T4(tr(x, y + 0.0005, z), rotY(-a), rotX(-Math.PI / 2 - sl));
    k.put('blackGrain', bezel(rrect(0.17, 0.016, 0.006, 3), [[-0.003, -0.003], [-0.003, 0.0006], [-0.0015, 0.0016], [0.0005, 0.0016], [0.0015, 0.0006], [0.002, -0.012]]).xf(M));
    k.put('primerBlack', decal(0.165, 0.012).at(0, 0, -0.011).xf(M));
    if (hero) for (let j = 0; j < 9; j++) k.put('blackGrain', rbox(0.0016, 0.012, 0.006, 0, 1, 1).at(-0.072 + j * 0.018, 0, -0.004).xf(M));
  }
  // side demist grilles at the corners of the pad
  if (k.lod <= 1) for (const s of [-1, 1]) {
    const x = s * 0.6, z = screenBaseZ(x) - 0.16, y = deckY(x, z), sl = Math.atan2(deckY(x, z + 0.02) - deckY(x, z - 0.02), 0.04);
    const M = T4(tr(x, y, z), rotY(s * 0.42), rotX(-Math.PI / 2 - sl));
    const o = rrect(0.11, 0.03, 0.01, 4);
    k.put(mGrille(), prism(o, -0.002, 0.0012, 0.001).xf(M));
    k.put('blackGrain', bezel(o, [[-0.003, -0.002], [-0.003, 0.0008], [-0.002, 0.0016], [-0.0005, 0.0016], [0.0004, 0.001]]).xf(M));
  }
  // the bright edge of the blade: from the stack out to the passenger's door; on the driver's side it dies away behind the wheel
  if (k.lod <= 1) for (const s of [-1, 1]) {
    const x1 = s > 0 ? 0.735 : -0.33, P: V3[] = [];
    const n = k.n(44, 10);
    for (let i = 0; i <= n; i++) { const x = lerp(s * 0.14, x1, i / n), f = dashFrame(x, 11.2); P.push([fitX(x, f.p[1], f.p[2]), f.p[1] + f.n[1] * 0.0012, f.p[2] + f.n[2] * 0.0012]); }
    k.put('chrome', tube(P, (t) => 0.0026 * (s < 0 ? 1 - 0.7 * sstep(0.75, 1, t) : 1), hero ? 8 : 5, true, 0.5));
  }
  // glovebox door and its pull, the passenger airbag seam, the driver's lower panel and fuse door
  gapLine(k, [[0.2, 15.25], [0.68, 15.25], [0.68, 17.9], [0.2, 17.9]], true, 0.0013);
  gapLine(k, [[0.24, 4.6], [0.26, 2.4], [0.6, 2.4], [0.62, 4.6]], false, 0.0006, 'blackSatin');
  gapLine(k, [[-0.7, 15.3], [-0.2, 15.3]], false, 0.001);
  gapLine(k, [[-0.7, 16.2], [-0.62, 16.2], [-0.62, 17.2], [-0.7, 17.2]], true, 0.0009);
  // seam between the pad and the face, all the way across
  gapLine(k, [[-0.74, 6.6], [-0.4, 6.6], [0, 6.6], [0.4, 6.6], [0.74, 6.6]], false, 0.0008);
  if (k.lod <= 1) {
    const f = dashFrame(0.44, 15.6);
    const M = frame(f.p, [0, f.n[1], f.n[2]]);
    k.put('blackSatin', bezel(rrect(0.09, 0.026, 0.008, 3), [[-0.002, -0.002], [-0.002, 0.0008], [-0.001, 0.0016], [0.001, 0.0016], [0.002, 0.0006], [0.003, -0.008]]).xf(M));
    k.put('blackGrain', rbox(0.082, 0.02, 0.006, 0.003, 1, 2).rx(0.25).at(0, 0.001, -0.005).xf(M));
    const a = dashFrame(0.43, 3.4);
    label(k, frame(a.p, [0, a.n[1], a.n[2]]), 0, 0, 0.016, 'SRS\nAIRBAG', 0.0004);
  }
  // switch bank low on the driver's side (mirror fold, lamp level, boot release, blank)
  if (k.lod <= 1) {
    const f = dashFrame(-0.655, 15.9);
    const M = frame([f.p[0], f.p[1], f.p[2] - 0.001], [0, f.n[1], f.n[2]]);
    k.put('blackSatin', prism(rrect(0.072, 0.052, 0.006, 3), -0.004, 0.0015, 0.001).xf(M));
    const icons: Icon[] = ['mirror', 'lock', 'OFF', 'win'];
    for (let i = 0; i < 4; i++) key(k, T4(M, tr(-0.016 + (i % 2) * 0.032, 0.011 - Math.floor(i / 2) * 0.022, 0.0015)), 0.027, 0.018, icons[i], 'blackGrain', 0.0018, 0.002, 0.7);
  }
  // power button: a round blue-lit key on the face beside the stack, on the wheel's side
  if (k.lod <= 1) {
    const f = dashFrame(-0.2, 9.9);
    const M = frame([f.p[0], f.p[1], f.p[2]], [0.12, f.n[1], f.n[2]]);
    k.put('chrome', lathe([[0.0205, -0.006], [0.0205, 0.002], [0.019, 0.0036], [0.0172, 0.002]], hero ? 28 : 12).rx(Math.PI / 2).xf(M));
    k.put(cmat('powerBlue', () => new THREE.MeshPhysicalMaterial({ color: '#0b2a63', roughness: 0.16, clearcoat: 1, clearcoatRoughness: 0.05, emissive: '#1d5fd6', emissiveIntensity: 0.3 })), lathe([[0.0172, -0.004], [0.0172, 0.0026], [0.016, 0.0038], [0, 0.0044]], hero ? 28 : 12).cr(50).rx(Math.PI / 2).xf(M));
    label(k, M, 0, 0, 0.025, 'POWER', 0.0046);
  }
}

// ---------------------------------------------------------------- centre stack, shift panel and console
/** Frame and outline of the stack's face (x to the viewer's right, y up the face, z out toward the cabin). */
const STACK_N: V3 = [0, 0.37, -0.93], STACK_C: V3 = [0, 0.817, 0.612], STACK_H = 0.125;
const stackHalf = (y: number) => lerp(0.104, 0.126, (y + STACK_H) / (2 * STACK_H));
const stackOutline = (n = 6) => rpoly([[-0.104, -STACK_H], [0.104, -STACK_H], [0.126, STACK_H], [-0.126, STACK_H]], [0.03, 0.03, 0.016, 0.016], n);
/** White gloss of the shift panel and the wheel's lower spoke (the S grade's trim colour). */
export const mWhite = () => cmat('trimWhite', () => new THREE.MeshPhysicalMaterial({ color: '#d4d6d1', roughness: 0.22, clearcoat: 0.7, clearcoatRoughness: 0.08 }), 'prints');

function centreStack(k: Kit) {
  const hero = k.hero;
  const S = frame(STACK_C, STACK_N);
  const put = (m: Mat, g: G) => k.put(m, g.xf(S));
  const gloss = worn('blackGloss', 'prints');
  const o = stackOutline(hero ? 6 : 3);
  // the tablet: gloss face and sides on a grained back that reaches forward into the dash
  put(gloss, prism(o, -0.034, 0, 0.004));
  put('blackGrain', prism(inset(o, 0.012), -0.11, -0.03, 0, false));
  // bright edge: across the top and down both sides, where it turns out along the blade (dashDetails carries it on)
  if (k.lod <= 1) {
    const P: V3[] = [], n = o.length;
    // the outline starts at the top right corner's foot and runs anticlockwise: collect it from the lower right, over the top, to the lower left
    const pts: P2[] = [];
    for (let i = 0; i < n; i++) if (o[i][1] > -0.035) pts.push(o[i]);
    pts.sort((a, b) => Math.atan2(a[1] + 0.2, a[0]) - Math.atan2(b[1] + 0.2, b[0]));
    for (const q of pts) P.push([q[0], q[1], 0.0008]);
    const v = new THREE.Vector3();
    const W = P.map((q) => { v.set(q[0], q[1], q[2]).applyMatrix4(S); return [v.x, v.y, v.z] as V3; });
    // turn out to the blade at each end
    for (const [end, s] of [[0, -1], [W.length - 1, 1]] as const) {
      const f = dashFrame(s * 0.14, 11.2), b: V3 = [s * 0.14, f.p[1] + f.n[1] * 0.0012, f.p[2] + f.n[2] * 0.0012], e = W[end];
      const mid: V3 = [lerp(e[0], b[0], 0.35), lerp(e[1], b[1], 0.75), lerp(e[2], b[2], 0.6)];
      if (end === 0) W.unshift(b, mid); else W.push(mid, b);
    }
    k.put('chrome', tube(path(W, k.n(90, 24)), 0.0024, hero ? 8 : 5, true, 0.6));
  }
  // ---- two vents with the hazard switch between them
  if (k.lod <= 1) {
    for (const s of [-1, 1]) vent(k, T4(S, tr(s * 0.061, 0.09, 0.0005)), rrect(0.09, 0.04, 0.009, 4), 3, 0.2, 'blackSatin');
    put('blackSatin', prism(rrect(0.022, 0.05, 0.003, 3), -0.004, 0.0075, 0.0015).at(0, 0.09, 0));
    label(k, S, 0, 0.094, 0.017, 'hazard', 0.0078);
  }
  // ---- the head unit: one sheet of dark glass with the 7-inch screen and a column of touch keys each side
  put(gloss, prism(rrect(0.222, 0.118, 0.006, 4), 0, 0.0016, 0.0008).at(0, -0.002, 0));
  put(mScreen(), decal(0.154, 0.0868, px(SCR.touch[0], SCR.touch[1], SCR.touch[2], SCR.touch[3])).at(0, -0.008, 0.0018));
  if (k.lod <= 1) {
    const L: Icon[] = ['HOME', 'MENU', 'AUDIO', 'MAP'], R: Icon[] = ['PHONE', 'APPS', 'SETUP', 'INFO'];
    for (let i = 0; i < 4; i++) { label(k, S, -0.095, 0.03 - i * 0.022, 0.017, L[i], 0.0019); label(k, S, 0.095, 0.03 - i * 0.022, 0.017, R[i], 0.0019); }
    // disc slot above the screen
    put('primerBlack', rbox(0.12, 0.0035, 0.001, 0.001, 1, 1).at(0, 0.047, 0.0016));
    if (hero) put('blackSatin', bezel(rrect(0.222, 0.118, 0.006, 4), [[-0.0012, 0], [-0.0012, 0.0018], [0, 0.0022], [0.0008, 0.0016]]).at(0, -0.002, 0));
  }
  // ---- climate strip: four keys each side of a small display, a row of bright toggles under it
  put(mScreen(), decal(0.074, 0.02, px(SCR.clim[0] + 60, SCR.clim[1], SCR.clim[2] - 120, SCR.clim[3])).at(0, -0.079, 0.0006));
  if (k.lod <= 1) {
    const LK: Icon[] = ['AUTO', 'OFF', 'fdef', 'rdef'], RK: Icon[] = ['recirc', 'A/C', 'fan', 'SYNC'];
    for (let i = 0; i < 4; i++) {
      const cx = 0.058 + (i % 2) * 0.03, cy = -0.079 - Math.floor(i / 2) * 0.021;
      key(k, T4(S, tr(-cx - 0.002, cy, 0)), 0.028, 0.019, LK[i ^ 1], 'blackSatin', 0.0018, 0.0025, 0.72);
      key(k, T4(S, tr(cx + 0.002, cy, 0)), 0.028, 0.019, RK[i], 'blackSatin', 0.0018, 0.0025, 0.72);
    }
    for (let i = 0; i < 4; i++) {
      const g = box(ax(-0.0085, 0.0085, 1, 0.002, 2), ax(-0.0045, 0.0045, 1, 0.002, 2), ax(0, 0.006, 1, 0.002, 2), 0.002).warp((p) => [p[0], p[1], p[2] > 0.003 ? p[2] + 0.002 * (p[1] / 0.0045) : p[2]]);
      put('satinMetal', g.at(-0.027 + i * 0.018, -0.1, 0));
    }
    if (hero) put('emitGreen', rbox(0.004, 0.0012, 0.0006, 0.0003, 1, 1).at(-0.092, -0.0715, 0.002));
  }

  // ---- shift panel: a separate wing of white gloss under the stack, tipped further back
  const WN: V3 = [0, 0.64, -0.77], WC: V3 = [0, 0.652, 0.538];
  const Wf = frame(WC, WN);
  const wput = (m: Mat, g: G) => k.put(m, g.xf(Wf));
  const wo = rpoly([[-0.073, -0.044], [0.073, -0.044], [0.112, 0.04], [-0.112, 0.04]], [0.032, 0.032, 0.014, 0.014], hero ? 6 : 3);
  const wing = prism(wo, -0.022, 0, 0.007).warp((p) => [p[0], p[1], p[2] > -0.008 ? p[2] + 0.005 * (1 - (p[0] / 0.115) ** 2) * (1 - (p[1] / 0.05) ** 2) : p[2]]);
  wput(mWhite(), wing);
  wput('blackGrain', prism(inset(wo, 0.006), -0.075, -0.02, 0, false));
  const GX = -0.004, GY = -0.004, GZ = 0.0045;
  if (k.lod <= 1) {
    // the gate: a white collar round a dark dish with the lever's slot
    wput(mWhite(), lathe([[0.036, -0.002], [0.036, 0.003], [0.034, 0.0048], [0.0315, 0.0042], [0.0305, 0.001]], hero ? 36 : 14).cr(50).rx(Math.PI / 2).at(GX, GY, GZ));
    wput('blackSatin', prism(ellipse(0.0308, 0.0308, hero ? 36 : 14), -0.003, 0.0016, 0.0004).at(GX, GY, GZ));
    wput('primerBlack', prism(rrect(0.011, 0.036, 0.005, 4), 0, 0.002, 0).at(GX - 0.006, GY, GZ));
    wput('primerBlack', prism(rrect(0.02, 0.011, 0.005, 4), 0, 0.002, 0).at(GX + 0.004, GY + 0.004, GZ));
    // short lever, leaning out of the gate, with the blue translucent knob
    const stalk = path([[GX - 0.006, GY, GZ - 0.008], [GX - 0.008, GY - 0.002, GZ + 0.012], [GX - 0.013, GY - 0.004, GZ + 0.026]], 8);
    wput('blackSatin', tube(stalk, 0.0052, hero ? 10 : 6));
    const KM = T4(tr(GX - 0.014, GY - 0.005, GZ + 0.028), rotX(Math.PI / 2 - 0.3), rotZ(0.3));
    const sq = (p: V3): V3 => [p[0] * 0.8, p[1], p[2] * 1.22];
    const kn = lathe([[0.0, 0.0], [0.006, 0.0], [0.008, 0.003], [0.0118, 0.009], [0.0132, 0.015], [0.0134, 0.02]], hero ? 24 : 10).cr(50).warp(sq);
    wput('blackSatin', kn.xf(KM));
    const cap = lathe([[0.0134, 0.02], [0.0133, 0.027], [0.012, 0.0315], [0.008, 0.0338], [0, 0.0345]], hero ? 24 : 10).cr(50).warp(sq);
    wput(cmat('shiftBlue', () => new THREE.MeshPhysicalMaterial({ color: '#0c2f7c', roughness: 0.1, clearcoat: 1, clearcoatRoughness: 0.04, emissive: '#0a2f8a', emissiveIntensity: 0.12 })), cap.xf(KM));
    if (hero) label(k, T4(Wf, KM, tr(0, 0.0348, 0), rotX(-Math.PI / 2)), 0, 0, 0.02, 'gate', 0.0002);
    // P on the driver's side of the gate; drive mode and EV keys on the other
    key(k, T4(Wf, tr(0.066, GY + 0.004, 0.0035)), 0.036, 0.03, 'P', 'blackSatin', 0.003, 0.005, 0.6);
    (['EV\nMODE', 'ECO\nMODE'] as Icon[]).forEach((ic, i) => key(k, T4(Wf, tr(-0.053 - i * 0.03, GY + 0.004, 0.0035)), 0.028, 0.026, ic, 'blackSatin', 0.003, 0.004, 0.74));
  }
  // ---- what carries it: a dark pedestal drawing back under the panel to the tunnel, with the socket panel on its face
  const ped = box(ax(-0.082, 0.082, 2, 0.02, 2), ax(0.3, 0.63, 4, 0.02, 2), ax(0.555, 0.72, 2, 0.02, 2), 0.02).warp((p) => [p[0] * (1 - 0.12 * sstep(0.5, 0.3, p[1])), p[1], p[2] + 0.05 * sstep(0.6, 0.34, p[1]) * (p[2] < 0.6 ? 1 : 0.3)]);
  k.put(mDashLow(), ped);
  if (k.lod <= 1) {
    const so = T4(tr(0.03, 0.5, 0.578), rotY(Math.PI), rotX(0.2));
    k.put('blackSatin', lathe([[0.0125, 0], [0.0125, 0.003], [0.0115, 0.004], [0.0105, 0.003], [0.0105, -0.012], [0, -0.012]], 20).cr(40).rx(Math.PI / 2).xf(so));
    label(k, so, 0.03, 0, 0.014, '12V\n120W', 0.002);
    k.put('blackSatin', prism(rrect(0.016, 0.009, 0.0015, 2), 0, 0.003, 0.0006).xf(T4(so, tr(-0.035, 0, 0))));
    label(k, so, -0.035, 0.012, 0.01, 'USB', 0.002);
  }
}

function console_(k: Kit) {
  const hero = k.hero, HW = 0.088;
  // low console between the seats: an open tray forward under the shift panel, two cup holders in line, the armrest box behind
  const body = box(ax(-HW, HW, 3, 0.016, 2), ax(0.29, 0.5, 3, 0.016, 2), ax(-0.5, 0.52, k.n(20, 4), 0.016, 2), 0.016).warp((p) => {
    const top = p[1] > 0.4 ? 1 : 0;
    // the top steps up to the armrest behind and falls away to a low tray in front
    return [p[0] * (1 - 0.1 * sstep(0.2, 0.5, p[2])), p[1] + top * (0.055 * sstep(-0.1, -0.16, p[2]) - 0.075 * sstep(0.13, 0.24, p[2]) - 0.03 * sstep(0.38, 0.52, p[2])), p[2]];
  });
  k.put(mDashLow(), body);
  // padded sliding armrest lid
  const lid = box(ax(-HW + 0.004, HW - 0.004, 4, 0.018, hero ? 3 : 2), ax(0.553, 0.592, 2, 0.016, hero ? 3 : 2), ax(-0.49, -0.17, k.n(10, 2), 0.018, hero ? 3 : 2), 0.018).warp((p) => [p[0], p[1] + (p[1] > 0.57 ? 0.006 * (1 - (p[0] / HW) ** 2) : 0), p[2]]);
  k.put(mLeather(), lid);
  if (k.lod > 1) return;
  if (hero) {
    const loop: V3[] = [];
    for (const q of rrect(2 * HW - 0.036, 0.285, 0.012, 4)) loop.push([q[0], 0.5935 + 0.006 * (1 - (q[0] / HW) ** 2), -0.33 + q[1]]);
    loop.push(loop[0]);
    k.put(cmat('stitchPlain', () => new THREE.MeshStandardMaterial({ color: '#707378', roughness: 0.9 })), tube(loop, 0.0006, 4, false));
    k.put('blackSatin', rbox(0.05, 0.012, 0.008, 0.003, 1, 2).at(0, 0.565, -0.166));
  }
  // cup holders: two wells with rims, spring tabs and rubber floor mats
  for (const z of [0.062, -0.03]) {
    const R = 0.039;
    k.put('blackSatin', lathe([[R + 0.006, 0.4995], [R + 0.006, 0.5015], [R + 0.004, 0.503], [R + 0.001, 0.503], [R, 0.5015], [R - 0.0015, 0.44], [R - 0.004, 0.437], [0, 0.437]], hero ? 32 : 12).cr(50).at(0, 0, z));
    k.put(mRibbed(), lathe([[0, 0.438], [R - 0.004, 0.438]], hero ? 24 : 10).flip().at(0, 0, z));
    if (hero) for (let i = 0; i < 3; i++) { const a = i * 2.094 + 0.5; k.put('blackGrain', rbox(0.012, 0.03, 0.007, 0.003, 1, 2).ry(-a + Math.PI / 2).at(Math.cos(a) * (R - 0.003), 0.476, z + Math.sin(a) * (R - 0.003))); }
  }
  // seat-heater blanks behind the cup holders
  const M = T4(tr(0, 0.5005, -0.115), rotX(-Math.PI / 2));
  for (const s of [-1, 1]) key(k, T4(M, tr(s * 0.03, 0, 0)), 0.03, 0.02, null, 'blackGrain', 0.002, 0.003);
  k.put('blackSatin', bezel(rrect(0.15, 0.03, 0.006, 3), [[-0.002, -0.002], [-0.002, 0.0008], [-0.001, 0.0016], [0.0005, 0.0016], [0.0012, 0.0008]]).xf(M));
  // the low tray forward of the cup holders: rubber liner, coins, a folded cloth (taxiKit)
  const ct = T4(tr(0, 0.4275, 0.33), rotX(-Math.PI / 2));
  const to = rrect(0.136, 0.17, 0.016, 4);
  k.put('blackSatin', bezel(to, [[-0.004, -0.004], [-0.004, 0.003], [-0.002, 0.005], [0.0005, 0.005], [0.002, 0.003], [0.003, -0.001]]).xf(ct));
  k.put(mRibbed(), prism(inset(to, 0.003), -0.002, 0.0008, 0).xf(ct));
  if (hero) {
    const r = rng(8);
    for (let i = 0; i < 6; i++) { const big = r() > 0.5; k.put(big ? 'satinMetal' : cmat('coinBrass', () => new THREE.MeshStandardMaterial({ color: '#b08d3c', metalness: 1, roughness: 0.38 })), cyl(big ? 0.0115 : 0.0095, 0.0018, 16, 0.0003).rx(Math.PI / 2).rx((r() - 0.5) * 0.2).at(-0.04 + (i % 3) * 0.022 + r() * 0.006, -0.062 + Math.floor(i / 3) * 0.02 + r() * 0.006, 0.001 + (i % 2) * 0.0018).xf(ct)); }
  }
}

// ---------------------------------------------------------------- steering wheel and column
/** Wheel frame in vehicle space: +x to the driver's right, +y up the wheel face, +z along the column to the driver. */
export function wheelMatrix() {
  const r = DRIVE.rake;
  return new THREE.Matrix4().makeBasis(new THREE.Vector3(-1, 0, 0), new THREE.Vector3(0, Math.cos(r), Math.sin(r)), new THREE.Vector3(0, Math.sin(r), -Math.cos(r))).setPosition(DRIVE.hub[0], DRIVE.hub[1], DRIVE.hub[2]);
}
/** Three spokes: a rounded-trapezoid pad, a switch pod on each side spoke, a white wishbone below. */
export function steeringWheel(k: Kit) {
  const hero = k.hero, R = DRIVE.rimR, r0 = DRIVE.tubeR, NODE = 'steeringWheel' as const;
  const put = (m: Mat, g: G, transparent = false) => k.put(m, g, NODE, transparent);
  const na = k.n(128, 20), nb = hero ? 16 : 8;
  // a slim round rim, swelling a little where the side spokes run into it
  const rimP = (a: number, b: number, lift = 0): V3 => {
    const aa = Math.abs(Math.atan2(Math.sin(a), Math.cos(a)));
    const spoke = (bump(aa, Math.PI / 2 + 0.06, 0.2) + bump(aa, Math.PI, 0.18)) * Math.max(0, -Math.cos(b)) * 0.0035;
    const rr = r0 + spoke + lift, rz = r0 + 0.0008 + lift;
    const rad = R + rr * Math.cos(b);
    return [rad * Math.sin(a), rad * Math.cos(a), rz * Math.sin(b)];
  };
  const rim = grid((u, v) => rimP(u * Math.PI * 2, v * Math.PI * 2), na, nb, true, (u, v) => [u * Math.PI * 2 * R, v * Math.PI * 2 * r0]);
  // worn smooth where the hands rest, at ten and two
  rim.grp = [];
  for (let j = 0; j < nb; j++) for (let i = 0; i < na; i++) { const a = (i + 0.5) / na * 360, id = (a > 38 && a < 78) || (a > 282 && a < 322) ? 1 : 0; rim.grp.push(id, id); }
  rim.crease = 80;
  put(mLeather(), rim.part(0));
  put(mLeatherWorn(), rim.part(1));
  if (hero) {
    // cross-stitched seam round the inside of the rim, and the leather joins at the spokes
    const P: V3[] = [], S: V3[] = [];
    for (let i = 0; i <= 240; i++) { const a = (i / 240) * Math.PI * 2, b = Math.PI * 0.92; const p = rimP(a, b, 0.0005), q = rimP(a, b + 0.1, 0.0005), o = rimP(a, b - 0.1, 0.0005); P.push(p); S.push([q[0] - o[0], q[1] - o[1], q[2] - o[2]]); }
    put(mCross(), ribbon(P, S, 0.0052, 1 / 0.0048));
    for (const a of [1.1, -1.1, 2.2, -2.2]) { const ring: V3[] = []; for (let j = 0; j <= 18; j++) ring.push(rimP(a, (j / 18) * Math.PI * 2, 0.0002)); put('primerBlack', tube(ring, 0.0005, 4, false)); }
  }
  // ---- hub pad: wider at the top, domed, grained like the dash
  const PT = 0.076, PB = -0.112, wAt = (y: number) => lerp(0.068, 0.096, sstep(PB, PT, y));
  const pad = box(ax(-1, 1, k.n(8, 2), 0.36, hero ? 4 : 2), ax(PB, PT, k.n(7, 2), 0.03, hero ? 4 : 2), ax(-0.062, 0.004, 1, 0.02, 2), 0.03).warp((p) => {
    const w = wAt(p[1]), fy = (p[1] - (PT + PB) / 2) / ((PT - PB) / 2), f = sstep(-0.03, 0.0, p[2]);
    return [p[0] * w, p[1], p[2] + f * 0.011 * (1 - p[0] * p[0]) * (1 - fy * fy)];
  });
  put(mDash(), pad);
  if (hero) {
    const e = tr(0, 0.014, 0.0142);
    put('satinMetal', bezel(ellipse(0.0235, 0.0155, hero ? 32 : 14), [[-0.0012, -0.003], [-0.0012, 0.0006], [-0.0004, 0.0014], [0.0006, 0.0014], [0.0016, 0.0005]]).xf(e));
    put('satinMetal', prism(ellipse(0.0222, 0.0143, hero ? 32 : 14), -0.002, 0.0006, 0.0005).xf(e));
    put(mLabel(), decal(0.02, 0.02, icon('SRS\nAIRBAG')).at(0, -0.062, 0.0112), true);
  }
  // ---- side spokes: a dark arm behind, a pale-framed gloss pod on its face with the round four-way pad
  for (const s of [-1, 1]) {
    const arm = box(ax(0.05, 0.176, k.n(8, 2), 0.012, 2), ax(-0.04, 0.03, k.n(4, 1), 0.012, 2), ax(-0.04, -0.006, 1, 0.01, 2), 0.012).warp((p) => {
      const t = sstep(0.06, 0.17, p[0]);
      return [p[0], p[1] * (1 - 0.3 * t) - 0.004 * t, p[2] + 0.005 * t * t + (p[2] < -0.02 ? 0.014 * t : 0)];
    });
    put(mDash(), s > 0 ? arm : arm.mirror());
    const mir = (o: P2[]): P2[] => (s > 0 ? o : o.map((q) => [-q[0], q[1]] as P2).reverse());
    // the pale frame stands proud of the arm; the gloss field with the controls sits in its upper part
    const frameO = rpoly(mir([[0.07, -0.05], [0.152, -0.04], [0.169, -0.014], [0.16, 0.018], [0.07, 0.036]]), 0.009, hero ? 4 : 2);
    put(mWhite(), prism(frameO, -0.016, 0.003, 0.0025));
    if (k.lod > 1) continue;
    const fieldO = rpoly(mir([[0.076, -0.02], [0.155, -0.017], [0.155, 0.013], [0.076, 0.03]]), 0.007, hero ? 4 : 2);
    put(worn('blackGloss', 'prints'), prism(fieldO, 0, 0.0042, 0.0008));
    // four-way pad with its centre key, and a small round key outboard
    const dp = tr(s * 0.107, 0.005, 0.0042);
    put('blackSatin', lathe([[0.0075, 0], [0.0075, 0.0024], [0.0085, 0.0028], [0.0178, 0.002], [0.0188, 0.0008], [0.0188, 0]], hero ? 28 : 12).cr(40).rx(Math.PI / 2).xf(dp));
    if (hero) put('blackGloss', lathe([[0.007, 0], [0.007, 0.003], [0.006, 0.0036], [0, 0.0038]], 20).cr(50).rx(Math.PI / 2).xf(dp));
    put(mLabel(), decal(0.036, 0.036, icon('dpad')).at(0, 0, 0.003).xf(dp), true);
    const rb = tr(s * 0.142, -0.004, 0.0042);
    put('blackSatin', lathe([[0.0074, 0], [0.0074, 0.002], [0.0064, 0.0028], [0, 0.003]], hero ? 16 : 8).cr(50).rx(Math.PI / 2).xf(rb));
    put(mLabel(), decal(0.0095, 0.0095, icon(s < 0 ? 'MODE' : 'back')).at(0, 0, 0.0031).xf(rb), true);
    // a row of three pale keys along the lower edge
    const ics: Icon[] = s < 0 ? ['vol+', 'vol-', 'talk'] : ['cruise', 'lane', 'TRIP'];
    for (let i = 0; i < 3; i++) {
      const kb = tr(s * (0.088 + i * 0.026), -0.0345 + i * 0.0028, 0.003);
      put(mWhite(), prism(rrect(0.023, 0.012, 0.003, 2), -0.001, 0.0014, 0.0006).xf(kb));
      put('primerBlack', bezel(rrect(0.023, 0.012, 0.003, 2), [[-0.0006, -0.0002], [-0.0006, 0.0004], [0, 0.0004], [0, -0.0002]]).xf(kb));
      put(mLabelDark(), decal(0.0095, 0.0095, icon(ics[i])).at(0, 0, 0.0016).xf(kb), true);
    }
  }
  // ---- lower spoke: one wide white wishbone, cupping the pad's lower half and running down to the rim
  {
    const wHalf = (y: number) => 0.1 - 0.056 * sstep(-0.045, -0.14, y) + 0.008 * sstep(-0.145, -0.172, y);
    const wish = box(ax(-1, 1, k.n(8, 2), 0.3, 2), ax(-0.172, -0.03, k.n(12, 3), 0.01, 2), ax(-0.03, -0.002, 1, 0.006, 2), 0.01).warp((p) => {
      const t = sstep(-0.09, -0.172, p[1]);
      return [p[0] * wHalf(p[1]), p[1], p[2] + 0.004 * t + (p[2] > -0.01 ? -0.005 * (1 - p[0] * p[0]) * (1 - t) : 0)];
    });
    put(mWhite(), wish);
    put(mDash(), box(ax(-0.05, 0.05, 2, 0.01, 2), ax(-0.165, -0.05, 3, 0.01, 2), ax(-0.05, -0.026, 1, 0.008, 2), 0.01));
  }
  // hub shroud behind the pad (turns with the wheel)
  put('blackGrain', lathe([[0.05, -0.1], [0.058, -0.095], [0.074, -0.06], [0.072, -0.04]], hero ? 32 : 12).rx(Math.PI / 2));
}

function column(k: Kit) {
  const W = wheelMatrix(), hero = k.hero;
  const put = (m: Mat, g: G, tp = false) => k.put(m, g.xf(W), undefined, tp);
  const sh = box(ax(-0.06, 0.06, k.n(4, 2), 0.022, hero ? 3 : 2), ax(-0.062, 0.048, k.n(4, 2), 0.022, hero ? 3 : 2), ax(-0.36, -0.098, k.n(10, 2), 0.02, 2), 0.022).warp((p) => { const t = sstep(-0.1, -0.36, p[2]); return [p[0] * (1 + 0.35 * t), p[1] * (1 + 0.25 * t) - 0.01 * t, p[2]]; });
  put(mDashLow(), sh);
  if (k.lod > 1) return;
  if (hero) { const P: V3[] = []; for (let i = 0; i <= 20; i++) { const z = lerp(-0.1, -0.33, i / 20), t = sstep(-0.1, -0.36, z); P.push([0.0605 * (1 + 0.35 * t), -0.008 - 0.01 * t, z]); } put('primerBlack', tube(P, 0.0008, 4, false)); put('primerBlack', tube(P.map((p) => [-p[0], p[1], p[2]] as V3), 0.0008, 4, false)); }
  // stalks: indicators and lights on the driver's right, wipers on the left
  for (const s of [-1, 1]) {
    const pts = path([[s * 0.05, 0.004, -0.15], [s * 0.1, 0.008, -0.138], [s * 0.15, 0.013, -0.118], [s * 0.178, 0.016, -0.106]], 30);
    const rad = (t: number) => 0.0072 + 0.0045 * sstep(0.5, 0.58, t) - 0.001 * sstep(0.93, 1, t) + 0.0012 * (bump(t, 0.66, 0.012) + bump(t, 0.82, 0.012));
    put('blackGrain', tube(pts, rad, hero ? 14 : 8, true));
    if (hero) {
      put('satinMetal', tube(pts.slice(21, 24), 0.0126, 14, false));
      put('blackSatin', tube([pts[30], [pts[30][0] + s * 0.004, pts[30][1] + 0.0004, pts[30][2] + 0.0015]], 0.0085, 12, true));
    }
    put(mLabel(), decal(0.012, 0.012, icon(s > 0 ? 'lights' : 'wiper')).at(0, 0, 0.0128).xf(T4(tr(pts[22][0], pts[22][1], pts[22][2]), rotY(s * 0.4))), true);
    put(mLabel(), decal(0.011, 0.011, icon(s > 0 ? 'turn' : 'MIST')).at(0, 0, 0.0122).xf(T4(tr(pts[27][0], pts[27][1], pts[27][2]), rotY(s * 0.4))), true);
    put(mLabel(), decal(0.01, 0.01, icon(s > 0 ? 'AUTO' : 'OFF')).at(0, 0.0, 0.0122).xf(T4(tr(pts[18][0], pts[18][1], pts[18][2]), rotY(s * 0.4))), true);
  }
  // tilt/telescope lever under the column, and the gaiter where the shroud meets the dash
  put('blackGrain', box(ax(-0.012, 0.012, 1, 0.005, 2), ax(-0.092, -0.07, 1, 0.005, 2), ax(-0.3, -0.2, 3, 0.006, 2), 0.005));
}

// ---------------------------------------------------------------- pedals
function pedals(k: Kit) {
  if (k.lod > 1) return;
  const hero = k.hero, fl = DRIVE.floorY;
  const ribs = (M: THREE.Matrix4, w: number, h: number, n: number, worn: boolean) => {
    if (!hero) return;
    for (let i = 0; i < n; i++) { const y = lerp(-h / 2, h / 2, (i + 0.5) / n), wear = worn ? bump(i, (n - 1) / 2, n / 3.2) : 0; k.put(wear > 0.6 ? mRubberWorn() : 'rubber', rbox(w - 0.008, (h / n) * 0.55, 0.0032 * (1 - 0.75 * wear), 0.001, 1, 1).at(0, y, 0.0016 * (1 - 0.75 * wear)).xf(M)); }
  };
  // accelerator: floor-hinged organ pedal under the right foot
  {
    const M = T4(tr(DRIVE.footR[0], fl + 0.098, DRIVE.footR[2] + 0.088), rotX(Math.PI / 2 - 0.92), rotY(Math.PI));
    k.put('blackGrain', box(ax(-0.03, 0.03, 2, 0.008, 2), ax(-0.105, 0.1, 6, 0.008, 2), ax(-0.014, 0, 1, 0.006, 2), 0.008).warp((p) => [p[0] * (1 - 0.2 * sstep(0.0, -0.1, p[1])), p[1], p[2] - 0.006 * (p[1] / 0.1) ** 2]).xf(M));
    ribs(T4(M, tr(0, 0.02, 0)), 0.058, 0.13, 9, false);
    k.put('blackGrain', rbox(0.07, 0.022, 0.05, 0.006, 1, 2).at(DRIVE.footR[0], fl + 0.012, DRIVE.footR[2] + 0.02));
    k.put('steelDark', tube([[DRIVE.footR[0], fl + 0.15, DRIVE.footR[2] + 0.135], [DRIVE.footR[0] + 0.01, fl + 0.3, DRIVE.footR[2] + 0.2]], 0.006, 8));
  }
  // brake: hanging pedal, ribbed pad worn smooth in the middle
  {
    const c: V3 = [-0.365, fl + 0.165, 0.69];
    const M = T4(tr(c[0], c[1], c[2]), rotX(Math.PI / 2 - 1.0), rotY(Math.PI));
    k.put('steelDark', rbox(0.105, 0.05, 0.004, 0.0015, 1, 1).at(0, 0, -0.004).xf(M));
    k.put('rubber', box(ax(-0.056, 0.056, 2, 0.006, 2), ax(-0.03, 0.03, 2, 0.006, 2), ax(-0.003, 0.004, 1, 0.003, 2), 0.006).xf(M));
    ribs(T4(M, tr(0, 0, 0.004)), 0.11, 0.052, 6, true);
    const arm = path([[c[0], c[1] + 0.004, c[2] + 0.012], [c[0] - 0.004, c[1] + 0.1, c[2] + 0.05], [c[0] - 0.006, c[1] + 0.25, c[2] + 0.07], [c[0] - 0.006, c[1] + 0.33, c[2] + 0.06]], 14);
    k.put('steelDark', tube(arm, 0.0075, 8, true, 0.45));
  }
  // parking-brake pedal, high on the left of the driver's footwell
  {
    const c: V3 = [-0.135, fl + 0.24, 0.72];
    const M = T4(tr(c[0], c[1], c[2]), rotX(Math.PI / 2 - 1.05), rotY(Math.PI));
    k.put('rubber', box(ax(-0.027, 0.027, 2, 0.005, 2), ax(-0.022, 0.022, 2, 0.005, 2), ax(-0.004, 0.004, 1, 0.003, 2), 0.005).xf(M));
    ribs(T4(M, tr(0, 0, 0.004)), 0.052, 0.04, 4, false);
    k.put('steelDark', tube(path([[c[0], c[1], c[2] + 0.008], [c[0] + 0.004, c[1] + 0.12, c[2] + 0.05], [c[0] + 0.006, c[1] + 0.22, c[2] + 0.05]], 10), 0.006, 8, true, 0.5));
  }
  // foot rest under the left ankle
  {
    const M = T4(tr(DRIVE.footL[0], fl + 0.082, DRIVE.footL[2] + 0.07), rotX(Math.PI / 2 - 0.95), rotY(Math.PI));
    k.put('blackGrain', box(ax(-0.042, 0.042, 2, 0.01, 2), ax(-0.1, 0.1, 4, 0.01, 2), ax(-0.05, 0, 1, 0.008, 2), 0.01).xf(M));
    k.put(mRibbed(), prism(rrect(0.07, 0.17, 0.008, 3), 0, 0.0025, 0.0012).xf(M));
  }
}

export function buildDash(k: Kit) {
  if (k.lod === 2) {
    k.put('plasticDash', rbox(1.46, 0.3, 0.55, 0.06, 1, 1).at(0, 0.82, 0.86));
    k.put('plasticDash', rbox(0.3, 0.4, 0.14, 0.03, 1, 1).rx(0.43).at(0, 0.74, 0.55));
    k.put('plasticDash', rbox(0.18, 0.26, 0.9, 0.03, 1, 1).at(0, 0.42, -0.05));
    k.put('plasticDash', rbox(0.54, 0.07, 0.24, 0.03, 1, 1).at(0, 0.97, 0.93));
    k.put('leather', lathe([[DRIVE.rimR - 0.016, 0], [DRIVE.rimR, 0.016], [DRIVE.rimR + 0.016, 0], [DRIVE.rimR, -0.016], [DRIVE.rimR - 0.016, 0]], 16).rx(Math.PI / 2), 'steeringWheel');
    k.put('plasticDash', rbox(0.3, 0.07, 0.04, 0.015, 1, 1).at(0, 0, -0.02), 'steeringWheel');
    return;
  }
  const it = dashSteps(k);
  while (!it.next().done);
}
/** The full dash (levels 0 and 1) in steps (the game builds the taxi a step per task). */
export function* dashSteps(k: Kit): Generator<string, void> {
  if (k.lod === 2) return buildDash(k);
  dashBody(k);
  yield 'dash';
  binnacle(k);
  dashDetails(k);
  yield 'dash';
  centreStack(k);
  console_(k);
  yield 'dash';
  steeringWheel(k);
  column(k);
  pedals(k);
}

// The standard part of a room's object atlas (the top 384 rows of a 1024 atlas): the plain materials
// every shop room needs (plastic, brushed steel, enamel paint, timber, rubber, chrome ...) and the faces
// of its standard fittings (switch plates, socket, clock, fuse box, air-con, door mat, exit sign,
// extinguisher label). A room paints its own regions below row 384. Artwork is invented; no brands.
import type { AtlasBake, Px, Reg } from './bake';
import { fbm, hash2, vnoise2 } from './noise';

export const SET_SIZE = 1024;
const R = (x: number, y: number, w: number, h: number): Reg => ({ x, y, w, h });
export const KIT = {
  plastic: R(0, 0, 128, 128),
  steel: R(128, 0, 128, 128),
  maroon: R(256, 0, 128, 128),
  darkWood: R(384, 0, 256, 128),
  lightWood: R(640, 0, 128, 128),
  laminate: R(768, 0, 128, 128),
  cardboard: R(896, 0, 128, 128),
  rubber: R(0, 128, 64, 64),
  chrome: R(64, 128, 64, 64),
  alu: R(128, 128, 64, 64),
  greyPaint: R(192, 128, 64, 64),
  brass: R(256, 128, 64, 64),
  ceramic: R(320, 128, 64, 64),
  blackGloss: R(384, 128, 64, 64),
  paper: R(448, 128, 64, 64),
  cloth: R(512, 128, 64, 64),
  terracotta: R(576, 128, 64, 64),
  leaf: R(640, 128, 64, 64),
  soil: R(704, 128, 64, 64),
  redPaint: R(768, 128, 64, 64),
  whitePaint: R(832, 128, 64, 64),
  galv: R(896, 128, 64, 64),
  coir: R(960, 128, 64, 64),
  switch2: R(0, 192, 96, 96),
  switch1: R(96, 192, 96, 96),
  socket: R(192, 192, 96, 96),
  clock: R(288, 192, 128, 128),
  fuse: R(416, 192, 128, 128),
  acFront: R(544, 192, 288, 96),
  mat: R(832, 192, 192, 128),
  exit: R(0, 320, 192, 64),
  extLabel: R(192, 320, 96, 64),
  blankPlate: R(288, 320, 64, 64),
  grille: R(352, 320, 64, 64),
} as const;

type Kind = 'plain' | 'brushed' | 'paint' | 'wood' | 'speck' | 'fibre' | 'weave' | 'leaf';
/** A material swatch: base colour, roughness, metalness, and the grain of its kind (grain runs along x). */
export function swatch(bk: AtlasBake, r: Reg, colour: string, rough: number, metal: number, kind: Kind, seed = 1, amount = 1) {
  bk.fill(r, colour, rough, metal);
  bk.texel(r, (x, y, p: Px, u, v) => {
    const big = fbm(u, v, 3, 3, seed, 0.5, false);
    let k = 1, dr = 0, dh = 0;
    if (kind === 'brushed') {
      const s = vnoise2(u * 3 + seed, y * 0.9, 4096, 4096, seed) * 0.7 + vnoise2(u * 9, y * 2.3, 4096, 4096, seed + 1) * 0.3;
      k = 1 + 0.1 * (s - 0.5) * amount;
      dr = 0.22 * (s - 0.5) + 0.08 * (big - 0.5);
      dh = 0.1 * (s - 0.5);
    } else if (kind === 'paint') {
      const s = vnoise2(u * 2 + seed, y * 0.35, 4096, 4096, seed);
      const chip = fbm(u, v, 14, 2, seed + 5, 0.5, false);
      k = 1 + 0.07 * (big - 0.5) + 0.04 * (s - 0.5);
      dr = 0.1 * (s - 0.5) + 0.1 * (big - 0.5);
      dh = 0.12 * (s - 0.5);
      if (amount > 0 && chip > 0.9) {
        // a chip through to the primer
        const t = Math.min(1, (chip - 0.9) * 40);
        p.r += (0.72 - p.r) * t * 0.8;
        p.g += (0.66 - p.g) * t * 0.8;
        p.b += (0.56 - p.b) * t * 0.8;
        dr += 0.3 * t;
        dh -= 0.5 * t;
      }
    } else if (kind === 'wood') {
      const s = vnoise2(u * 2.5 + seed, y * 0.42, 4096, 4096, seed) * 0.6 + vnoise2(u * 7, y * 1.1, 4096, 4096, seed + 2) * 0.4;
      const pore = vnoise2(u * 30, y * 1.7, 4096, 4096, seed + 3);
      k = 1 - 0.28 * Math.max(0, s - 0.45) * amount + 0.1 * (big - 0.5) - 0.08 * Math.max(0, pore - 0.7);
      dr = 0.16 * (s - 0.5) + 0.12 * Math.max(0, pore - 0.7);
      dh = 0.1 * (s - 0.5) - 0.25 * Math.max(0, pore - 0.72);
    } else if (kind === 'speck') {
      const s = hash2(x, y, seed), s2 = fbm(u, v, 40, 2, seed, 0.5, false);
      k = 1 + 0.05 * (s - 0.5) * amount + 0.05 * (s2 - 0.5) + 0.04 * (big - 0.5);
      dr = 0.12 * (s2 - 0.5) + 0.06 * (big - 0.5);
      dh = 0.12 * (s2 - 0.5) * amount;
    } else if (kind === 'fibre') {
      const s = vnoise2(u * 6, y * 0.8, 4096, 4096, seed), s2 = hash2(x, y, seed);
      const flute = 0.5 + 0.5 * Math.sin(y * 0.9);
      k = 1 + 0.1 * (s - 0.5) + 0.06 * (s2 - 0.5) - 0.035 * flute * amount;
      dr = 0.08 * (s - 0.5);
      dh = 0.1 * (s - 0.5) + 0.1 * flute * amount;
    } else if (kind === 'weave') {
      const a = Math.sin(x * 1.57) * Math.sin(y * 1.57);
      k = 1 + 0.08 * a + 0.05 * (big - 0.5);
      dh = 0.35 * a;
      dr = 0.05 * a;
    } else if (kind === 'leaf') {
      const rib = Math.abs(v - 0.5);
      const vein = Math.abs(Math.sin((u * 14 + rib * 9) * Math.PI));
      k = 1 + 0.25 * (0.5 - rib) + 0.08 * (vein - 0.5) + 0.12 * (big - 0.5);
      dh = 0.2 * (vein - 0.5) - 0.5 * Math.max(0, 0.04 - rib) * 10;
      dr = 0.1 * (big - 0.5);
    } else {
      k = 1 + 0.03 * (big - 0.5);
      dr = 0.06 * (big - 0.5);
    }
    p.r *= k;
    p.g *= k;
    p.b *= k;
    p.rough = Math.min(1, Math.max(0.03, p.rough + dr));
    p.h += dh;
  });
}

const grey = (v: number) => `rgb(${v},${v},${v})`;
type C2 = CanvasRenderingContext2D;
function rr(c: C2, x: number, y: number, w: number, h: number, r: number) {
  c.beginPath();
  c.moveTo(x + r, y);
  c.arcTo(x + w, y, x + w, y + h, r);
  c.arcTo(x + w, y + h, x, y + h, r);
  c.arcTo(x, y + h, x, y, r);
  c.arcTo(x, y, x + w, y, r);
  c.closePath();
}
export { rr as roundRect };
const SANS = '"Helvetica Neue",Helvetica,Arial,sans-serif';

/** The face of a white accessory plate (86 mm square): the rocker or pin openings are drawn, proud parts are geometry. */
function plateFace(bk: AtlasBake, r: Reg, kind: 'switch1' | 'switch2' | 'socket' | 'blank') {
  bk.fill(r, '#eeede6', 0.42, 0);
  const S = r.w;
  bk.col(r, (c) => {
    // moulding line round the edge and the two screw caps
    c.strokeStyle = 'rgba(120,118,108,0.35)';
    c.lineWidth = 1;
    rr(c, 4.5, 4.5, S - 9, S - 9, 5);
    c.stroke();
    c.fillStyle = 'rgba(150,148,138,0.5)';
    if (kind !== 'socket') for (const x of [10, S - 10]) { c.beginPath(); c.arc(x, S / 2, 2.6, 0, 7); c.fill(); }
    if (kind === 'switch1' || kind === 'switch2') {
      const n = kind === 'switch1' ? 1 : 2;
      for (let k = 0; k < n; k++) {
        const x = S / 2 + (k - (n - 1) / 2) * 30;
        c.fillStyle = 'rgba(60,58,52,0.55)';
        rr(c, x - 11, S / 2 - 20, 22, 40, 2);
        c.fill();
      }
    } else if (kind === 'socket') {
      // 13 A three-pin: earth above, live and neutral below, a rocker and a neon at the top right
      c.fillStyle = '#2a2927';
      c.fillRect(S / 2 - 4 - 8, 34, 8, 14);
      c.fillRect(S / 2 - 24 - 8, 58, 13, 7);
      c.fillRect(S / 2 + 3 - 8, 58, 13, 7);
      c.fillStyle = 'rgba(60,58,52,0.55)';
      rr(c, S - 30, 12, 16, 24, 2);
      c.fill();
      c.fillStyle = '#c8402e';
      c.fillRect(S - 26, 40, 8, 3);
      c.fillStyle = 'rgba(120,118,108,0.8)';
      c.font = `600 6px ${SANS}`;
      c.fillText('13A', 10, 20);
    }
    // finger grime round the rocker
    const g = c.createRadialGradient(S / 2, S / 2, 8, S / 2, S / 2, S * 0.55);
    g.addColorStop(0, 'rgba(96,84,66,0.16)');
    g.addColorStop(1, 'rgba(96,84,66,0)');
    c.fillStyle = g;
    c.fillRect(0, 0, S, S);
  });
  bk.hgt(r, (c) => {
    c.strokeStyle = grey(100);
    c.lineWidth = 1.5;
    rr(c, 4.5, 4.5, S - 9, S - 9, 5);
    c.stroke();
    c.fillStyle = grey(70);
    if (kind === 'socket') {
      c.fillRect(S / 2 - 12, 34, 8, 14);
      c.fillRect(S / 2 - 32, 58, 13, 7);
      c.fillRect(S / 2 - 5, 58, 13, 7);
    } else for (const x of [10, S - 10]) { c.beginPath(); c.arc(x, S / 2, 2.6, 0, 7); c.fill(); }
  });
  bk.texel(r, (x, y, p, u, v) => {
    const n = fbm(u, v, 10, 3, 77, 0.5, false);
    p.rough += 0.12 * (n - 0.5);
    const k = 1 + 0.03 * (n - 0.5);
    p.r *= k; p.g *= k * 0.997; p.b *= k * 0.985;
  });
}

export function paintKit(bk: AtlasBake) {
  swatch(bk, KIT.plastic, '#ecebe3', 0.42, 0, 'speck', 1, 0.4);
  swatch(bk, KIT.steel, '#b9bcbe', 0.34, 1, 'brushed', 2);
  swatch(bk, KIT.maroon, '#5a1620', 0.3, 0, 'paint', 3, 1);
  swatch(bk, KIT.darkWood, '#3e2a21', 0.46, 0, 'wood', 4, 1);
  swatch(bk, KIT.lightWood, '#c29763', 0.5, 0, 'wood', 5, 0.7);
  swatch(bk, KIT.laminate, '#f1f0ea', 0.3, 0, 'speck', 6, 0.5);
  swatch(bk, KIT.cardboard, '#b38d5e', 0.9, 0, 'fibre', 7, 1);
  swatch(bk, KIT.rubber, '#1f1f20', 0.85, 0, 'speck', 8, 1.2);
  swatch(bk, KIT.chrome, '#dfe2e4', 0.1, 1, 'plain', 9);
  swatch(bk, KIT.alu, '#c4c6c7', 0.38, 1, 'brushed', 10, 0.6);
  swatch(bk, KIT.greyPaint, '#9c9f9d', 0.5, 0, 'paint', 11, 0);
  swatch(bk, KIT.brass, '#b9933f', 0.3, 1, 'brushed', 12, 0.5);
  swatch(bk, KIT.ceramic, '#fafaf5', 0.09, 0, 'plain', 13);
  swatch(bk, KIT.blackGloss, '#151517', 0.14, 0, 'plain', 14);
  swatch(bk, KIT.paper, '#f3efe3', 0.9, 0, 'speck', 15, 0.6);
  swatch(bk, KIT.cloth, '#f2f0ea', 0.95, 0, 'weave', 16);
  swatch(bk, KIT.terracotta, '#b5633f', 0.85, 0, 'speck', 17, 1.5);
  swatch(bk, KIT.leaf, '#3f7a3a', 0.4, 0, 'leaf', 18);
  swatch(bk, KIT.soil, '#3a2a1e', 0.98, 0, 'speck', 19, 3);
  swatch(bk, KIT.redPaint, '#c1151b', 0.28, 0, 'paint', 20, 0);
  swatch(bk, KIT.whitePaint, '#f1f0ea', 0.5, 0, 'paint', 21, 0);
  swatch(bk, KIT.galv, '#a9adad', 0.5, 1, 'speck', 22, 2);
  swatch(bk, KIT.coir, '#8b6a42', 1, 0, 'fibre', 23, 2);
  plateFace(bk, KIT.switch2, 'switch2');
  plateFace(bk, KIT.switch1, 'switch1');
  plateFace(bk, KIT.socket, 'socket');
  plateFace(bk, KIT.blankPlate, 'blank');

  // ---- wall clock: cream dial, black numerals (the hands are geometry)
  bk.fill(KIT.clock, '#f4f1e6', 0.55, 0);
  bk.col(KIT.clock, (c, w) => {
    const R0 = w / 2;
    c.translate(R0, R0);
    c.fillStyle = '#1d1c1a';
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.font = `700 ${Math.round(w * 0.14)}px ${SANS}`;
    for (let k = 1; k <= 12; k++) {
      const a = (k / 12) * Math.PI * 2;
      c.fillText(String(k), Math.sin(a) * R0 * 0.72, -Math.cos(a) * R0 * 0.72 + 1);
    }
    for (let k = 0; k < 60; k++) {
      const a = (k / 60) * Math.PI * 2;
      c.save();
      c.rotate(a);
      c.fillRect(-(k % 5 ? 0.4 : 1), -R0 * 0.95, k % 5 ? 0.8 : 2, k % 5 ? R0 * 0.04 : R0 * 0.08);
      c.restore();
    }
    c.font = `500 ${Math.round(w * 0.05)}px ${SANS}`;
    c.fillStyle = '#6b665a';
    c.fillText('QUARTZ', 0, R0 * 0.36);
    // yellowing toward the rim
    const g = c.createRadialGradient(0, 0, R0 * 0.5, 0, 0, R0);
    g.addColorStop(0, 'rgba(150,120,60,0)');
    g.addColorStop(1, 'rgba(150,120,60,0.16)');
    c.fillStyle = g;
    c.fillRect(-R0, -R0, w, w);
  });

  // ---- distribution board door: grey enamel, a door line, a latch, a danger label and a circuit card
  bk.fill(KIT.fuse, '#a2a5a3', 0.48, 0);
  bk.col(KIT.fuse, (c, w, h) => {
    c.strokeStyle = 'rgba(40,42,44,0.7)';
    c.lineWidth = 1.2;
    c.strokeRect(6.5, 6.5, w - 13, h - 13);
    c.fillStyle = '#f2cf1d';
    c.fillRect(w * 0.3, h * 0.16, w * 0.4, h * 0.2);
    c.fillStyle = '#17171a';
    c.beginPath();
    c.moveTo(w * 0.5, h * 0.18); c.lineTo(w * 0.57, h * 0.3); c.lineTo(w * 0.43, h * 0.3);
    c.closePath();
    c.fill();
    c.font = `700 ${Math.round(h * 0.045)}px ${SANS}`;
    c.textAlign = 'center';
    c.fillText('DANGER 危险  400V', w / 2, h * 0.345);
    c.fillStyle = '#f3f1ea';
    c.fillRect(w * 0.16, h * 0.5, w * 0.68, h * 0.34);
    c.fillStyle = '#2a2a2c';
    c.font = `700 ${Math.round(h * 0.05)}px ${SANS}`;
    c.fillText('DB-1  L1 L2 L3', w / 2, h * 0.565);
    c.font = `400 ${Math.round(h * 0.038)}px ${SANS}`;
    c.textAlign = 'left';
    ['1 LIGHTING FRONT', '2 LIGHTING REAR', '3 A/C 1  4 A/C 2', '5 KITCHEN 13A', '6 TOASTER  7 BOILER', '8 SIGNAGE  9 SPARE'].forEach((t, i) => c.fillText(t, w * 0.19, h * (0.62 + i * 0.04)));
    c.fillStyle = '#1b1b1d';
    c.fillRect(w * 0.86, h * 0.46, w * 0.045, h * 0.1);
    // rust weeping from the lower hinge
    const g = c.createLinearGradient(0, h * 0.8, 0, h);
    g.addColorStop(0, 'rgba(120,70,30,0)');
    g.addColorStop(1, 'rgba(120,70,30,0.3)');
    c.fillStyle = g;
    c.fillRect(8, h * 0.8, 10, h * 0.2);
  });
  bk.hgt(KIT.fuse, (c, w, h) => {
    c.strokeStyle = grey(60);
    c.lineWidth = 2;
    c.strokeRect(6.5, 6.5, w - 13, h - 13);
    c.fillStyle = grey(175);
    c.fillRect(w * 0.86, h * 0.46, w * 0.045, h * 0.1);
  });
  bk.texel(KIT.fuse, (x, y, p, u, v) => {
    const n = fbm(u, v, 12, 3, 31, 0.5, false);
    p.rough += 0.15 * (n - 0.5);
    p.h += 0.06 * (fbm(u, v, 60, 2, 32, 0.5, false) - 0.5);
  });

  // ---- wall-mounted air-conditioner, front: a smooth panel, intake slots on top edge, a flap line, a lamp
  bk.fill(KIT.acFront, '#f0efe9', 0.32, 0);
  bk.col(KIT.acFront, (c, w, h) => {
    c.strokeStyle = 'rgba(110,108,100,0.5)';
    c.lineWidth = 1;
    c.beginPath(); c.moveTo(4, h * 0.72); c.lineTo(w - 4, h * 0.72); c.stroke();
    for (let k = 0; k < 9; k++) { c.fillStyle = 'rgba(70,70,68,0.55)'; c.fillRect(8, 4 + k * 3, w - 16, 1.2); }
    c.fillStyle = '#3bd36b';
    c.fillRect(w * 0.9, h * 0.6, 4, 2);
    c.fillStyle = 'rgba(120,118,110,0.7)';
    c.font = `600 7px ${SANS}`;
    c.fillText('INVERTER', w * 0.06, h * 0.63);
    // dust on the top slots, a yellow cast to old plastic
    const g = c.createLinearGradient(0, 0, 0, h * 0.4);
    g.addColorStop(0, 'rgba(110,100,84,0.3)');
    g.addColorStop(1, 'rgba(110,100,84,0)');
    c.fillStyle = g;
    c.fillRect(0, 0, w, h * 0.4);
  });
  bk.hgt(KIT.acFront, (c, w, h) => {
    c.fillStyle = grey(70);
    for (let k = 0; k < 9; k++) c.fillRect(8, 4 + k * 3, w - 16, 1.2);
    c.fillRect(4, h * 0.72 - 1, w - 8, 2);
  });

  // ---- entrance mat: ribbed black rubber border round a grey loop-pile field, trodden pale down the middle
  bk.fill(KIT.mat, '#2a2a2b', 0.9, 0);
  bk.col(KIT.mat, (c, w, h) => {
    c.fillStyle = '#4a4a48';
    c.fillRect(12, 12, w - 24, h - 24);
    const g = c.createRadialGradient(w / 2, h / 2, 4, w / 2, h / 2, w * 0.45);
    g.addColorStop(0, 'rgba(150,132,104,0.5)');
    g.addColorStop(1, 'rgba(150,132,104,0)');
    c.fillStyle = g;
    c.fillRect(12, 12, w - 24, h - 24);
  });
  bk.hgt(KIT.mat, (c, w, h) => {
    c.fillStyle = grey(150);
    c.fillRect(12, 12, w - 24, h - 24);
    c.strokeStyle = grey(95);
    c.lineWidth = 1;
    for (let k = 2; k < 12; k += 3) c.strokeRect(k + 0.5, k + 0.5, w - 2 * k - 1, h - 2 * k - 1);
  });
  bk.texel(KIT.mat, (x, y, p, u, v) => {
    const inField = x > 12 && y > 12 && x < KIT.mat.w - 12 && y < KIT.mat.h - 12;
    if (!inField) return;
    const rib = Math.sin(y * 1.9) * 0.5 + 0.5, s = hash2(x, y, 3);
    const k = 0.8 + 0.25 * rib * s + 0.15 * (fbm(u, v, 9, 3, 5, 0.5, false) - 0.5);
    p.r *= k; p.g *= k; p.b *= k;
    p.h += 0.5 * rib * (0.5 + s * 0.5);
    p.rough = 0.97;
  });

  // ---- exit sign face (lit): white running-figure pictogram and EXIT on green
  bk.fill(KIT.exit, '#0a8f4b', 0.4, 0);
  bk.col(KIT.exit, (c, w, h) => {
    c.fillStyle = '#ffffff';
    c.textBaseline = 'middle';
    c.textAlign = 'left';
    c.font = `700 ${Math.round(h * 0.62)}px ${SANS}`;
    c.fillText('EXIT', w * 0.44, h * 0.54);
    // arrow
    c.beginPath();
    c.moveTo(w * 0.06, h * 0.5); c.lineTo(w * 0.16, h * 0.24); c.lineTo(w * 0.16, h * 0.4); c.lineTo(w * 0.26, h * 0.4); c.lineTo(w * 0.26, h * 0.6); c.lineTo(w * 0.16, h * 0.6); c.lineTo(w * 0.16, h * 0.76);
    c.closePath();
    c.fill();
    // figure: head, body, limbs
    c.beginPath(); c.arc(w * 0.355, h * 0.25, h * 0.08, 0, 7); c.fill();
    c.lineWidth = h * 0.09;
    c.lineCap = 'round';
    c.strokeStyle = '#ffffff';
    const seg = (a: number, b: number, d: number, e: number) => { c.beginPath(); c.moveTo(w * a, h * b); c.lineTo(w * d, h * e); c.stroke(); };
    seg(0.35, 0.38, 0.335, 0.6); seg(0.335, 0.6, 0.37, 0.8); seg(0.335, 0.6, 0.3, 0.82); seg(0.35, 0.42, 0.385, 0.52); seg(0.35, 0.42, 0.31, 0.5);
  });

  // ---- fire extinguisher label (dry powder): white panel, instructions, class marks
  bk.fill(KIT.extLabel, '#f4f2ea', 0.5, 0);
  bk.col(KIT.extLabel, (c, w, h) => {
    c.fillStyle = '#1e3f8f';
    c.fillRect(0, 0, w, h * 0.22);
    c.fillStyle = '#ffffff';
    c.font = `700 ${Math.round(h * 0.14)}px ${SANS}`;
    c.textBaseline = 'middle';
    c.fillText('DRY POWDER 干粉', 4, h * 0.12);
    c.fillStyle = '#1b1b1d';
    c.font = `400 ${Math.round(h * 0.09)}px ${SANS}`;
    ['1 PULL PIN 拔销', '2 AIM AT BASE 对准', '3 SQUEEZE 压把', '4 SWEEP 扫射'].forEach((t, i) => c.fillText(t, 4, h * (0.33 + i * 0.12)));
    for (const [k, col] of ['A', 'B', 'C'].map((s, i) => [s, ['#2f8f4a', '#c4161c', '#1e3f8f'][i]] as const).entries()) {
      c.fillStyle = col[1];
      c.fillRect(w * (0.64 + k * 0.12), h * 0.3, w * 0.1, w * 0.1);
      c.fillStyle = '#fff';
      c.font = `700 ${Math.round(h * 0.12)}px ${SANS}`;
      c.fillText(col[0], w * (0.665 + k * 0.12), h * 0.3 + w * 0.055);
    }
    c.fillStyle = '#1b1b1d';
    c.font = `400 ${Math.round(h * 0.075)}px ${SANS}`;
    c.fillText('2 kg  ABC  SERVICED 12/26', 4, h * 0.88);
  });

  // ---- vent grille: slots
  bk.fill(KIT.grille, '#e9e8e2', 0.45, 0);
  bk.col(KIT.grille, (c, w, h) => { c.fillStyle = 'rgba(40,40,40,0.75)'; for (let k = 0; k < 9; k++) c.fillRect(6, 7 + k * 6, w - 12, 2.4); });
  bk.hgt(KIT.grille, (c, w, h) => { c.fillStyle = grey(50); for (let k = 0; k < 9; k++) c.fillRect(6, 7 + k * 6, w - 12, 2.4); });
}

// The working kit of a kopi and toast station, as real objects: kettles on a gas burner, long-spout
// kopi pots with their cloth socks, thick cups and saucers on a rack, tins of condensed and evaporated
// milk, a sugar tub, a toast grill with bread on it, loaves, kaya and butter, an egg boiler and trays
// of eggs, a sink and tap, cloths, a fridge, a bin, steel benches and shelves.
// Each stands at `m`, origin on the surface it sits on, front toward +z. Brand names and labels are
// invented. Regions of the room's object atlas are passed in as `KopiRegs` (paintKopi() fills them).
// Triangles at level 0: kettle 760, burner 520, kopi pot with sock 900, cup 1 050 and saucer 500
// (instanced), tin 240 (instanced), grill 1 100, loaf 320, egg 96 (instanced), tray of eggs 420,
// boiler 520, sink and tap 620, bin 380, kaya jar 300 (instanced). Level 1 keeps the big shapes as
// boxes and cylinders; level 2 nothing but the benches.
import * as THREE from 'three';
import * as TG from '../../game/hawker/tableGeo';
import type { AtlasBake, Reg } from './bake';
import { fl, sw } from './fixtures';
import { bar, box, boxUp, cyl, lathe, M, merge, quad, rbox, rboxUp, slab, sphere, tint, torus, tube, uvBySide, uvFlat, uvReg, uvSwatch, uvTop, type Geo, type P2, type RoomKit } from './geo';
import { KIT, roundRect, SET_SIZE } from './kitAtlas';
import { fbm, hash2, lcg, vnoise2 } from './noise';

const S = SET_SIZE;
const SANS = '"Helvetica Neue",Helvetica,Arial,sans-serif';
const CN = '"PingFang SC","Hiragino Sans GB","Noto Sans CJK SC","Noto Sans SC","Microsoft YaHei",sans-serif';
const at = (m: THREE.Matrix4, x: number, y: number, z: number, ry = 0, rx = 0, rz = 0) => m.clone().multiply(M(x, y, z, ry, rx, rz));
const ni = (g: Geo) => (g.index ? g.toNonIndexed() : g);

export interface KopiRegs {
  tinCondensed: Reg;
  tinEvap: Reg;
  kayaLabel: Reg;
  toast: Reg;
  crumb: Reg;
  crust: Reg;
  kaya: Reg;
  butter: Reg;
  egg: Reg;
  pulp: Reg;
  sock: Reg;
  towel: Reg;
  breadBag: Reg;
  flame: Reg;
  glow: Reg;
  cupBand: Reg;
  kopi: Reg;
  softEgg: Reg;
}

// ------------------------------------------------------------------ painting
function tinLabel(bk: AtlasBake, r: Reg, bg: string, fg: string, name: string, cn: string, sub: string, motif: 'bird' | 'bell') {
  bk.fill(r, bg, 0.35, 0);
  bk.col(r, (c, w, h) => {
    // the label repeats twice round the tin: a front panel and a back panel
    for (const x0 of [0, w / 2]) {
      c.fillStyle = fg;
      c.fillRect(x0, 0, w / 2, h * 0.1);
      c.fillRect(x0, h * 0.9, w / 2, h * 0.1);
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      c.beginPath();
      c.ellipse(x0 + w / 4, h * 0.42, w * 0.19, h * 0.27, 0, 0, 7);
      c.fill();
      c.fillStyle = bg;
      if (motif === 'bird') {
        // two swallows: a pair of curved wings each
        for (const [dx, dy, s] of [[-0.05, -0.04, 1], [0.05, 0.05, 0.8]]) {
          c.beginPath();
          c.ellipse(x0 + w * (0.25 + dx), h * (0.4 + dy), w * 0.06 * s, h * 0.035 * s, -0.5, 0, 7);
          c.ellipse(x0 + w * (0.25 + dx) + w * 0.03 * s, h * (0.4 + dy) - h * 0.03 * s, w * 0.05 * s, h * 0.025 * s, 0.7, 0, 7);
          c.fill();
        }
      } else {
        c.beginPath();
        c.moveTo(x0 + w * 0.2, h * 0.52);
        c.quadraticCurveTo(x0 + w * 0.2, h * 0.24, x0 + w * 0.25, h * 0.24);
        c.quadraticCurveTo(x0 + w * 0.3, h * 0.24, x0 + w * 0.3, h * 0.52);
        c.lineTo(x0 + w * 0.32, h * 0.56);
        c.lineTo(x0 + w * 0.18, h * 0.56);
        c.closePath();
        c.fill();
        c.beginPath();
        c.arc(x0 + w * 0.25, h * 0.6, h * 0.035, 0, 7);
        c.fill();
      }
      c.fillStyle = fg;
      c.font = `700 ${h * 0.12}px ${SANS}`;
      c.fillText(name, x0 + w / 4, h * 0.775);
      c.font = `600 ${h * 0.085}px ${CN}`;
      c.fillText(cn, x0 + w / 4, h * 0.855);
      c.fillStyle = bg;
      c.font = `600 ${h * 0.06}px ${SANS}`;
      c.fillText(sub, x0 + w / 4, h * 0.052);
    }
  });
  bk.texel(r, (x, y, p, u, v) => {
    const n = fbm(u, v, 9, 3, name.length, 0.5, false);
    p.rough += 0.1 * (n - 0.5);
    // a dribble down from the punched hole
    const d = Math.abs(u - 0.22);
    if (d < 0.012 && v < 0.75) { p.r *= 0.9; p.g *= 0.86; p.b *= 0.78; p.rough += 0.2; }
  });
}

export function paintKopi(bk: AtlasBake, R: KopiRegs) {
  tinLabel(bk, R.tinCondensed, '#f3ead2', '#b3261e', 'TWIN SWALLOW', '双燕牌 炼奶', 'SWEETENED CREAMER', 'bird');
  tinLabel(bk, R.tinEvap, '#1f4e8c', '#f4e9c8', 'GOLDEN BELL', '金钟牌 淡奶', 'EVAPORATED CREAMER', 'bell');
  // kaya jar label
  bk.fill(R.kayaLabel, '#f6efdc', 0.5, 0);
  bk.col(R.kayaLabel, (c, w, h) => {
    c.fillStyle = '#7a1f2b';
    c.fillRect(0, 0, w, h * 0.16);
    c.fillRect(0, h * 0.84, w, h * 0.16);
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.font = `700 ${h * 0.3}px Georgia,serif`;
    c.fillText('KAYA 咖椰', w / 2, h * 0.4);
    c.font = `500 ${h * 0.15}px ${SANS}`;
    c.fillStyle = '#5a3a2a';
    c.fillText('Ya Kuan · coconut egg jam · 280 g', w / 2, h * 0.68);
  });
  // toasted bread face: an even brown, darker where the grill bars were, pale where the slice bowed away
  bk.fill(R.toast, '#b97a3c', 0.85, 0);
  bk.texel(R.toast, (x, y, p, u, v) => {
    const cell = fbm(u, v, 22, 3, 3, 0.6, false), big = fbm(u, v, 3, 3, 5, 0.5, false), pore = hash2(x, y, 7);
    const edge = Math.min(u, 1 - u, v, 1 - v);
    const barM = Math.pow(Math.max(0, Math.sin(v * Math.PI * 7)), 6);
    let k = 0.78 + 0.5 * (big - 0.5) + 0.3 * (cell - 0.5) - 0.24 * barM;
    if (edge < 0.07) k *= 0.62 + 5 * edge; // the crust line
    p.r *= k * 1.02; p.g *= k * 0.98; p.b *= k * 0.9;
    p.h += 0.5 * (cell - 0.5) + (pore > 0.86 ? -0.5 : 0);
    p.rough = 0.8 + 0.2 * (cell - 0.5);
  });
  bk.fill(R.crumb, '#f1e4c6', 0.9, 0);
  bk.texel(R.crumb, (x, y, p, u, v) => {
    const cell = fbm(u, v, 18, 3, 11, 0.6, false), pore = hash2(x >> 1, y >> 1, 9);
    const k = 0.92 + 0.16 * (cell - 0.5) - (pore > 0.8 ? 0.12 : 0);
    p.r *= k; p.g *= k; p.b *= k * 0.97;
    p.h += 0.6 * (cell - 0.5) - (pore > 0.8 ? 0.7 : 0);
  });
  bk.fill(R.crust, '#8a5524', 0.7, 0);
  bk.texel(R.crust, (x, y, p, u, v) => {
    const n = fbm(u, v, 8, 3, 13, 0.5, false);
    const k = 0.85 + 0.4 * (n - 0.5);
    p.r *= k; p.g *= k; p.b *= k;
    p.h += 0.3 * (n - 0.5);
  });
  // kaya: a thick green-brown jam with a sheen; butter: pale, with knife drag
  bk.fill(R.kaya, '#6e6426', 0.28, 0);
  bk.texel(R.kaya, (x, y, p, u, v) => {
    const n = fbm(u, v, 6, 3, 17, 0.5, false), s = vnoise2(u * 4, v * 22, 4096, 4096, 3);
    const k = 0.85 + 0.35 * (n - 0.5) + 0.12 * (s - 0.5);
    p.r *= k * 1.03; p.g *= k; p.b *= k * 0.9;
    p.h += 0.5 * (s - 0.5) + 0.4 * (n - 0.5);
    p.rough = 0.22 + 0.2 * (n - 0.5);
  });
  bk.fill(R.butter, '#f3e08a', 0.4, 0);
  bk.texel(R.butter, (x, y, p, u, v) => {
    const s = vnoise2(u * 3, v * 26, 4096, 4096, 5), n = fbm(u, v, 5, 2, 19, 0.5, false);
    const k = 0.96 + 0.07 * (s - 0.5) + 0.05 * (n - 0.5);
    p.r *= k; p.g *= k; p.b *= k;
    p.h += 0.3 * (s - 0.5);
    p.rough = 0.36 + 0.14 * (n - 0.5);
  });
  // brown egg shell: speckled, a matte bloom
  bk.fill(R.egg, '#c9976a', 0.55, 0);
  bk.texel(R.egg, (x, y, p, u, v) => {
    const sp = hash2(x, y, 23), n = fbm(u, v, 6, 3, 23, 0.5, false);
    const k = 0.94 + 0.12 * (n - 0.5) - (sp > 0.93 ? 0.14 : 0);
    p.r *= k; p.g *= k; p.b *= k * 0.97;
    p.h += 0.08 * (sp - 0.5);
  });
  bk.fill(R.pulp, '#a9a498', 0.97, 0);
  bk.texel(R.pulp, (x, y, p, u, v) => {
    const s = hash2(x, y, 29), n = fbm(u, v, 30, 2, 29, 0.6, false);
    const k = 0.9 + 0.2 * (n - 0.5) + 0.08 * (s - 0.5);
    p.r *= k; p.g *= k; p.b *= k;
    p.h += 0.7 * (n - 0.5);
  });
  // the sock: white cotton long since dyed brown, darkest at the toe
  bk.fill(R.sock, '#5c3a22', 0.95, 0);
  bk.texel(R.sock, (x, y, p, u, v) => {
    const a = Math.sin(x * 1.57) * Math.sin(y * 1.57), n = fbm(u, v, 5, 3, 31, 0.5, false);
    const k = (0.75 + 0.9 * v) * (0.9 + 0.3 * (n - 0.5)) + 0.06 * a;
    p.r *= k; p.g *= k * 0.97; p.b *= k * 0.9;
    p.h += 0.5 * a;
  });
  // a counter cloth: white cotton terry with two blue stripes near each end, grey from use
  bk.fill(R.towel, '#eeece4', 0.97, 0);
  bk.col(R.towel, (c, w, h) => {
    c.fillStyle = '#3f6fb0';
    for (const x of [0.08, 0.13, 0.84, 0.89]) c.fillRect(w * x, 0, w * 0.025, h);
    const g = c.createRadialGradient(w * 0.5, h * 0.5, 2, w * 0.5, h * 0.5, w * 0.5);
    g.addColorStop(0, 'rgba(120,96,60,0.3)');
    g.addColorStop(1, 'rgba(120,96,60,0)');
    c.fillStyle = g;
    c.fillRect(0, 0, w, h);
  });
  bk.texel(R.towel, (x, y, p) => {
    const a = hash2(x, y, 37), b = Math.sin(x * 2.4) * Math.sin(y * 2.4);
    const k = 0.93 + 0.1 * (a - 0.5) + 0.05 * b;
    p.r *= k; p.g *= k; p.b *= k;
    p.h += 0.6 * (a - 0.5) + 0.3 * b;
  });
  // bread bag: clear film over a white loaf, a printed band
  bk.fill(R.breadBag, '#ead9b4', 0.25, 0);
  bk.col(R.breadBag, (c, w, h) => {
    const g = c.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, '#b98548');
    g.addColorStop(0.22, '#e9d6ae');
    g.addColorStop(1, '#efe1c0');
    c.fillStyle = g;
    c.fillRect(0, 0, w, h);
    c.strokeStyle = 'rgba(160,120,70,0.35)';
    for (let x = 6; x < w; x += 6.4) { c.beginPath(); c.moveTo(x, h * 0.16); c.lineTo(x, h); c.lineWidth = 0.7; c.stroke(); }
    c.fillStyle = 'rgba(200,40,40,0.9)';
    c.fillRect(0, h * 0.42, w, h * 0.3);
    c.fillStyle = '#fff';
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.font = `700 ${h * 0.13}px ${SANS}`;
    c.fillText('SUNRISE 朝阳', w / 2, h * 0.52);
    c.font = `500 ${h * 0.08}px ${SANS}`;
    c.fillText('Traditional White Loaf 传统白面包 400 g', w / 2, h * 0.65);
  });
  bk.rgh(R.breadBag, (c, w, h) => {
    // film creases catch the light
    const rnd = lcg(71);
    for (let k = 0; k < 30; k++) { c.beginPath(); const x = rnd() * w; c.moveTo(x, rnd() * h); c.lineTo(x + (rnd() - 0.5) * 30, rnd() * h); c.lineWidth = 1 + rnd() * 2; c.strokeStyle = `rgba(0,0,0,${0.2 + rnd() * 0.4})`; c.stroke(); }
  });
  // gas flame (lit): blue teeth; grill element (lit): orange bars
  bk.fill(R.flame, '#2f6dff', 0.5, 0);
  bk.col(R.flame, (c, w, h) => { const g = c.createLinearGradient(0, 0, 0, h); g.addColorStop(0, '#0b1d66'); g.addColorStop(0.6, '#3f8bff'); g.addColorStop(1, '#bfe0ff'); c.fillStyle = g; c.fillRect(0, 0, w, h); });
  bk.fill(R.glow, '#ff6a1c', 0.5, 0);
  bk.col(R.glow, (c, w, h) => { for (let y = 0; y < h; y += 6) { c.fillStyle = '#ffb040'; c.fillRect(0, y, w, 2.5); c.fillStyle = '#c93a08'; c.fillRect(0, y + 2.5, w, 3.5); } });
  // cup band: a green transfer of leaves between two lines, a little worn
  bk.fill(R.cupBand, '#f8f8f3', 0.1, 0);
  bk.col(R.cupBand, (c, w, h) => {
    c.fillStyle = '#2f7a52';
    c.fillRect(0, h * 0.2, w, h * 0.07);
    c.fillRect(0, h * 0.74, w, h * 0.07);
    for (let x = 4; x < w; x += 10) { c.beginPath(); c.ellipse(x, h * 0.5, 4, 2, x % 20 ? 0.6 : -0.6, 0, 7); c.fill(); }
  });
  // kopi with milk: tan, a ring of fine bubbles at the wall, a darker eye
  bk.fill(R.kopi, '#a8703e', 0.08, 0);
  bk.col(R.kopi, (c, w, h) => {
    const g = c.createRadialGradient(w / 2, h / 2, 2, w / 2, h / 2, w / 2);
    g.addColorStop(0, '#9a6434');
    g.addColorStop(0.8, '#ad7642');
    g.addColorStop(1, '#c79a66');
    c.fillStyle = g;
    c.fillRect(0, 0, w, h);
    const rnd = lcg(81);
    for (let k = 0; k < 90; k++) { const a = rnd() * 6.3, rr = w * (0.4 + rnd() * 0.08); c.beginPath(); c.arc(w / 2 + Math.cos(a) * rr, h / 2 + Math.sin(a) * rr, 0.5 + rnd() * 1.1, 0, 7); c.strokeStyle = 'rgba(240,220,190,0.8)'; c.lineWidth = 0.5; c.stroke(); }
  });
  // two soft-boiled eggs broken into a saucer: clouded white, loose orange yolks, dark soy, white pepper
  bk.fill(R.softEgg, '#efe8d6', 0.1, 0);
  bk.col(R.softEgg, (c, w, h) => {
    const rnd = lcg(91);
    const blob = (x: number, y: number, rx: number, ry: number, col: string, soft: number) => {
      const g = c.createRadialGradient(x, y, 0, x, y, Math.max(rx, ry));
      g.addColorStop(0, col);
      g.addColorStop(soft, col);
      g.addColorStop(1, col.replace(/[\d.]+\)$/, '0)'));
      c.fillStyle = g;
      c.save(); c.translate(x, y); c.scale(rx / Math.max(rx, ry), ry / Math.max(rx, ry)); c.translate(-x, -y);
      c.fillRect(x - 80, y - 80, 160, 160);
      c.restore();
    };
    blob(w * 0.5, h * 0.5, w * 0.46, h * 0.44, 'rgba(244,240,226,0.95)', 0.75);
    for (let k = 0; k < 9; k++) blob(w * (0.25 + rnd() * 0.5), h * (0.25 + rnd() * 0.5), w * 0.16, h * 0.12, 'rgba(255,253,246,0.8)', 0.5);
    blob(w * 0.38, h * 0.46, w * 0.15, h * 0.14, 'rgba(240,138,28,0.98)', 0.7);
    blob(w * 0.63, h * 0.57, w * 0.15, h * 0.135, 'rgba(244,150,34,0.98)', 0.7);
    blob(w * 0.36, h * 0.44, w * 0.05, h * 0.04, 'rgba(255,214,120,0.8)', 0.3);
    // soy poured across, pooling at the low side
    c.strokeStyle = 'rgba(46,22,8,0.82)';
    c.lineCap = 'round';
    c.lineWidth = 5;
    c.beginPath(); c.moveTo(w * 0.22, h * 0.36); c.bezierCurveTo(w * 0.4, h * 0.2, w * 0.6, h * 0.36, w * 0.78, h * 0.3); c.stroke();
    blob(w * 0.66, h * 0.76, w * 0.2, h * 0.1, 'rgba(46,22,8,0.75)', 0.5);
    for (let k = 0; k < 120; k++) { c.fillStyle = `rgba(${40 + rnd() * 40},${30 + rnd() * 30},${20 + rnd() * 20},${0.4 + rnd() * 0.5})`; c.fillRect(w * (0.2 + rnd() * 0.6), h * (0.2 + rnd() * 0.6), 0.8 + rnd(), 0.8 + rnd()); }
  });
  void roundRect;
}

// ------------------------------------------------------------------ crockery (the hawker table's own shapes)
const plain = (g: THREE.BufferGeometry, r: Reg) => uvFlat(ni(g.clone()), r, S);
/** Thick kopitiam cup with its ear, the band printed green. Instanced. `rz` PI turns it mouth down (on a rack). */
export function cup(kit: RoomKit, m: THREE.Matrix4, R: KopiRegs, band = true) {
  if (kit.lod > 1) return;
  const lod = kit.lod ? 1 : 0;
  kit.inst('kcup' + (band ? 'b' : ''), 'set', () => {
    const c = TG.kopiCupGeo(lod);
    const b = ni(c.band.clone());
    if (band) {
      const uv = b.getAttribute('uv') as THREE.BufferAttribute;
      // the band geometry's own uv runs once round and bottom to top: lay the print round it three times
      for (let i = 0; i < uv.count; i++) {
        const u = (uv.getX(i) * 1024) % 1, v = uv.getY(i) * 1024;
        void u; void v;
      }
      const pos = b.getAttribute('position');
      for (let i = 0; i < pos.count; i++) {
        let a = Math.atan2(pos.getX(i), pos.getZ(i)) / (Math.PI * 2) + 0.5;
        a = (a * 3) % 1;
        const t = Math.min(1, Math.max(0, (pos.getY(i) - 0.004) / 0.055));
        uv.setXY(i, (R.cupBand.x + 2 + a * (R.cupBand.w - 4)) / S, 1 - (R.cupBand.y + 2 + (1 - t) * (R.cupBand.h - 4)) / S);
      }
    } else uvFlat(b, KIT.ceramic, S);
    return merge([plain(c.cup, KIT.ceramic), b]);
  }, m);
}
export function saucer(kit: RoomKit, m: THREE.Matrix4) {
  if (kit.lod > 1) return;
  kit.inst('ksaucer', 'set', () => plain(TG.kopiSaucerGeo(kit.lod ? 1 : 0), KIT.ceramic), m);
}
export function teaspoon(kit: RoomKit, m: THREE.Matrix4) {
  if (kit.lod) return;
  kit.inst('tsp', 'set', () => plain(TG.teaspoonGeo(0), KIT.chrome), m);
}
/** The drink in a cup (kopi, teh): a disc with its meniscus, tinted. */
export function cupDrink(kit: RoomKit, m: THREE.Matrix4, R: KopiRegs, colour = '#ffffff') {
  if (kit.lod) return;
  kit.inst('kliq', 'set', () => uvTop(ni(TG.kopiLiquidGeo(0).clone()), R.kopi, S, -0.037, 0.037, -0.037, 0.037), m, colour);
}

// ------------------------------------------------------------------ station
/** Stainless work bench: a top with an upstand at the back (-z), square legs, an undershelf. x across, z deep, centred, on the floor. */
export function bench(kit: RoomKit, m: THREE.Matrix4, w: number, d: number, h: number, top: Reg, o: { doors?: number; shelf?: boolean } = {}) {
  if (kit.lod > 1) {
    kit.add('set', fl(boxUp(w, h, d), KIT.steel), m);
    return;
  }
  const near = kit.lod === 0;
  const parts: Geo[] = [];
  const t = near ? slab(w, d, 0.04, 0.006, 0.004, 2) : boxUp(w, 0.04, d);
  parts.push(uvBySide(t, (g) => uvSwatch(g, top, S, 520, 'x'), (g) => sw(g, KIT.steel, 'x')).translate(0, h - 0.04, 0));
  parts.push(sw(box(w, 0.1, 0.012).translate(0, h + 0.05, -d / 2 + 0.006), KIT.steel, 'x'));
  if (o.doors) {
    // a cabinet under the top: doors with pulls
    parts.push(sw(boxUp(w - 0.02, h - 0.14, d - 0.04).translate(0, 0.1, 0), KIT.steel, 'y'));
    parts.push(fl(boxUp(w - 0.06, 0.1, d - 0.1), KIT.rubber));
    if (near) for (let k = 0; k < o.doors; k++) {
      const dw = (w - 0.02) / o.doors, x = -w / 2 + 0.01 + (k + 0.5) * dw;
      parts.push(sw(rbox(dw - 0.008, h - 0.17, 0.016, 0.003, 1).translate(x, 0.1 + (h - 0.14) / 2, d / 2 - 0.016), KIT.steel, 'y'));
      parts.push(fl(bar([x + dw * 0.34, h * 0.5, d / 2 + 0.014], [x + dw * 0.34, h * 0.75, d / 2 + 0.014], 0.006, 6), KIT.chrome));
    }
  } else {
    for (const [sx, sz] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) parts.push(sw(boxUp(0.04, h - 0.04, 0.04).translate(sx * (w / 2 - 0.04), 0, sz * (d / 2 - 0.04)), KIT.steel, 'y'));
    if (o.shelf !== false) parts.push(sw(boxUp(w - 0.06, 0.02, d - 0.06).translate(0, 0.22, 0), KIT.steel, 'x'));
  }
  kit.add('set', merge(parts), m);
}
/** A wall shelf: a steel board on two brackets. x across, origin on the wall under the board's back edge. */
export function shelf(kit: RoomKit, m: THREE.Matrix4, w: number, d: number) {
  if (kit.lod > 1) return;
  const parts: Geo[] = [sw(box(w, 0.018, d).translate(0, 0.009, d / 2), KIT.steel, 'x')];
  if (!kit.lod) for (const x of [-w / 2 + 0.12, 0, w / 2 - 0.12]) parts.push(fl(ni(new THREE.ExtrudeGeometry(new THREE.Shape([new THREE.Vector2(0, 0), new THREE.Vector2(d * 0.9, 0), new THREE.Vector2(0, -d * 0.7)]), { depth: 0.004, bevelEnabled: false })).rotateY(-Math.PI / 2).translate(x, 0, 0), KIT.steel));
  kit.add('set', merge(parts), m);
}
/** Whistling kettle of the big kind, 5 litres, brushed steel, black handle. */
export function kettle(kit: RoomKit, m: THREE.Matrix4, s = 1) {
  if (kit.lod > 1) return;
  if (kit.lod) {
    kit.add('set', fl(cyl(0.13 * s, 0.2 * s, 8, 0.09 * s), KIT.steel), m);
    return;
  }
  const body = sw(lathe([[0.0005, 0], [0.12, 0], [0.132, 0.01], [0.135, 0.06], [0.125, 0.13], [0.1, 0.18], [0.07, 0.2], [0.066, 0.205]], 28, [1]), KIT.steel, 'x', 600);
  const lid = sw(lathe([[0.066, 0.205], [0.066, 0.21], [0.05, 0.222], [0.02, 0.228], [0.0005, 0.229]], 20, [1]), KIT.steel, 'x', 600);
  const knob = fl(lathe([[0.008, 0.228], [0.016, 0.24], [0.016, 0.25], [0.0005, 0.254]], 10), KIT.blackGloss);
  const spout = sw(ni(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([new THREE.Vector3(0.1, 0.07, 0), new THREE.Vector3(0.17, 0.1, 0), new THREE.Vector3(0.2, 0.17, 0), new THREE.Vector3(0.225, 0.2, 0)]), 10, 0.02, 10, false)), KIT.steel, 'x', 600);
  const handle = fl(tube([[-0.07, 0.19, 0], [-0.06, 0.3, 0], [0.0, 0.33, 0], [0.06, 0.3, 0], [0.07, 0.19, 0]], 0.009, 16, 6), KIT.blackGloss);
  kit.add('set', merge([body, lid, knob, spout, handle]).scale(s, s, s), m);
}
/** Two-ring gas table stove with its hose; `lit` rings show blue flame. */
export function burner(kit: RoomKit, m: THREE.Matrix4, R: KopiRegs, lit: boolean[] = [true, false]) {
  if (kit.lod > 1) return;
  const w = 0.7, d = 0.38, h = 0.1;
  if (kit.lod) {
    kit.add('set', fl(boxUp(w, h, d), KIT.steel), m);
    return;
  }
  const parts: Geo[] = [sw(rboxUp(w, h, d, 0.01, 2), KIT.steel, 'x')];
  [-0.17, 0.17].forEach((x, k) => {
    parts.push(fl(cyl(0.05, 0.02, 16).translate(x, h, 0), KIT.rubber));
    parts.push(fl(torus(0.045, 0.006, 5, 18).rotateX(Math.PI / 2).translate(x, h + 0.022, 0), KIT.brass));
    for (let q = 0; q < 4; q++) parts.push(fl(box(0.11, 0.012, 0.01).translate(0.09, h + 0.035, 0).rotateY((q * Math.PI) / 2 + 0.78).translate(x, 0, 0), KIT.rubber));
    parts.push(fl(cyl(0.018, 0.02, 12).rotateX(Math.PI / 2).translate(x, h * 0.5, d / 2 + 0.01), KIT.blackGloss));
    if (lit[k]) {
      const f = ni(new THREE.CylinderGeometry(0.055, 0.046, 0.018, 18, 1, true));
      kit.add('setLit', uvReg(f, R.flame, S).translate(x, h + 0.035, 0), m);
    }
  });
  parts.push(fl(tube([[w / 2, h * 0.5, -0.1], [w / 2 + 0.08, 0.02, -0.15], [w / 2 + 0.1, 0.012, -0.3]], 0.008, 12, 6), KIT.redPaint));
  kit.add('set', merge(parts), m, '#b9b9b9');
}
/** Long-spout kopi pot (aluminium, blackened at the base) with its sock: `sock` 'in' hangs in the pot, 'out' lies beside it, 'none'. */
export function kopiPot(kit: RoomKit, m: THREE.Matrix4, R: KopiRegs, sock: 'in' | 'out' | 'none' = 'in') {
  if (kit.lod > 1) return;
  if (kit.lod) {
    kit.add('set', fl(cyl(0.07, 0.24, 8, 0.055), KIT.alu), m);
    return;
  }
  const soot = (_x: number, y: number) => 0.45 + 0.55 * Math.min(1, y / 0.07);
  const body = tint(sw(lathe([[0.0005, 0], [0.072, 0], [0.076, 0.006], [0.07, 0.12], [0.058, 0.2], [0.056, 0.236], [0.06, 0.242], [0.057, 0.244], [0.052, 0.236], [0.054, 0.2], [0.066, 0.12], [0.07, 0.012], [0.0005, 0.01]], 24, [1, 6]), KIT.alu, 'x', 700), '#ffffff', soot);
  // the spout leaves low on the body and rises past the rim, narrowing
  const c = new THREE.CatmullRomCurve3([new THREE.Vector3(0.066, 0.05, 0), new THREE.Vector3(0.12, 0.075, 0), new THREE.Vector3(0.17, 0.17, 0), new THREE.Vector3(0.22, 0.27, 0), new THREE.Vector3(0.25, 0.3, 0)]);
  const sp = ni(new THREE.TubeGeometry(c, 16, 0.014, 8, false));
  const pos = sp.getAttribute('position');
  for (let i = 0; i < pos.count; i++) {
    // taper toward the lip: pull each ring toward the curve by its height
    const t = Math.min(1, Math.max(0, (pos.getY(i) - 0.05) / 0.25));
    const p = c.getPoint(t);
    pos.setXYZ(i, p.x + (pos.getX(i) - p.x) * (1 - 0.55 * t), p.y + (pos.getY(i) - p.y) * (1 - 0.55 * t), pos.getZ(i) * (1 - 0.55 * t));
  }
  sp.computeVertexNormals();
  const spout = tint(sw(sp, KIT.alu, 'x', 700), '#ffffff', soot);
  const handle = tint(sw(tube([[-0.058, 0.215, 0], [-0.11, 0.21, 0], [-0.125, 0.15, 0], [-0.105, 0.085, 0], [-0.07, 0.075, 0]], 0.008, 14, 6).scale(1, 1, 1.8), KIT.alu, 'x', 700), '#ffffff');
  kit.add('set', merge([body, spout, handle]), m, '#e6e4de');
  if (sock !== 'none') {
    // the sock: a wire ring with a long handle, a cotton cone stained to the colour of what it strains
    const ring = fl(torus(0.05, 0.0025, 5, 20).rotateX(Math.PI / 2), KIT.galv);
    const hdl = fl(bar([0.05, 0, 0], [0.2, 0.03, 0], 0.0025, 5), KIT.galv);
    const cone = uvReg(lathe([[0.004, -0.2], [0.02, -0.16], [0.038, -0.08], [0.05, 0]], 14), R.sock, S);
    const inner = uvReg(lathe([[0.049, 0], [0.037, -0.08], [0.019, -0.16], [0.004, -0.199]], 14), R.sock, S);
    const s = merge([ring, hdl, cone, inner]);
    if (sock === 'in') kit.add('set', s, at(m, 0, 0.246, 0, 2.2));
    else kit.add('set', s.rotateZ(Math.PI / 2 + 0.25), at(m, 0.02, 0.055, 0.17, 0.6));
  }
}
/** A tin of milk, 75 mm across: `kind` 'condensed' (80 mm tall) or 'evap' (105 mm); `open` shows the punched lid. Instanced. */
export function milkTin(kit: RoomKit, m: THREE.Matrix4, R: KopiRegs, kind: 'condensed' | 'evap') {
  if (kit.lod > 1) return;
  const h = kind === 'condensed' ? 0.08 : 0.105, r = 0.0375, reg = kind === 'condensed' ? R.tinCondensed : R.tinEvap;
  kit.inst('tin' + kind, 'set', () => {
    const seg = kit.lod ? 8 : 20;
    const wall = uvReg(ni(new THREE.CylinderGeometry(r, r, h - 0.008, seg, 1, true)).translate(0, h / 2, 0), reg, S);
    const ends = fl(lathe([[0.0005, 0.003], [r - 0.004, 0.003], [r - 0.002, 0], [r + 0.001, 0], [r + 0.001, 0.004], [r, 0.004]], seg), KIT.galv);
    const top = fl(lathe([[r, h - 0.004], [r + 0.001, h - 0.004], [r + 0.001, h], [r - 0.002, h], [r - 0.004, h - 0.003], [0.0005, h - 0.003]], seg), KIT.galv);
    return merge([wall, ends, top]);
  }, m);
}
/** Sugar tub: a lidded plastic tub half full, lid off beside it, a scoop standing in the sugar. */
export function sugarTub(kit: RoomKit, m: THREE.Matrix4) {
  if (kit.lod) return;
  const tub = fl(lathe([[0.0005, 0], [0.07, 0], [0.085, 0.13], [0.088, 0.135], [0.084, 0.137], [0.08, 0.13], [0.066, 0.006], [0.0005, 0.005]], 20), KIT.plastic);
  const sugar = fl(lathe([[0.079, 0.085], [0.05, 0.092], [0.0005, 0.1]], 16), KIT.paper);
  const lid = fl(lathe([[0.0005, 0.008], [0.088, 0.008], [0.09, 0], [0.092, 0], [0.092, 0.012], [0.0005, 0.013]], 20).translate(0.2, 0, 0.03), KIT.redPaint);
  const scoop = merge([fl(cyl(0.02, 0.05, 8).rotateZ(0.9).translate(0.02, 0.1, 0), KIT.steel), fl(bar([0.03, 0.12, 0], [0.09, 0.18, 0], 0.005, 5), KIT.steel)]);
  kit.add('set', merge([tub, sugar, lid, scoop]), m);
}
/** A slice of bread, 10 cm square, 12 mm thick, lying flat: `toasted` browns the faces. Instanced. */
export function breadSlice(kit: RoomKit, m: THREE.Matrix4, R: KopiRegs, toasted: boolean, colour?: THREE.ColorRepresentation) {
  if (kit.lod) return;
  kit.inst('slice' + (toasted ? 't' : 'w'), 'set', () => {
    const g = slab(0.1, 0.1, 0.012, 0.012, 0.002, 3);
    // the crown of the loaf: one edge bowed
    const pos = g.getAttribute('position');
    for (let i = 0; i < pos.count; i++) if (pos.getZ(i) < -0.03) pos.setZ(i, pos.getZ(i) - 0.006 * (1 - (pos.getX(i) / 0.05) ** 2));
    g.computeVertexNormals();
    return uvBySide(g, (q) => uvTop(q, toasted ? R.toast : R.crumb, S, -0.05, 0.05, -0.056, 0.05), (q) => uvFlat(q, R.crust, S), (q) => uvTop(q, toasted ? R.toast : R.crumb, S, 0.05, -0.05, -0.056, 0.05));
  }, m, colour);
}
/** Toast grill: an open stainless box with a wire grid over glowing elements, bread on it, tongs on the rim. */
export function toastGrill(kit: RoomKit, m: THREE.Matrix4, R: KopiRegs) {
  if (kit.lod > 1) return;
  const w = 0.62, d = 0.4, h = 0.2;
  if (kit.lod) {
    kit.add('set', fl(boxUp(w, h, d), KIT.steel), m);
    return;
  }
  const parts: Geo[] = [];
  // four walls and a floor, so the glow sits inside
  for (const z of [-d / 2 + 0.006, d / 2 - 0.006]) parts.push(sw(box(w, h, 0.012).translate(0, h / 2, z), KIT.steel, 'x'));
  for (const x of [-w / 2 + 0.006, w / 2 - 0.006]) parts.push(sw(box(0.012, h, d).translate(x, h / 2, 0), KIT.steel, 'z'));
  parts.push(fl(box(w - 0.02, 0.01, d - 0.02).translate(0, 0.03, 0), KIT.rubber));
  for (const [sx, sz] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) parts.push(fl(cyl(0.012, 0.02, 8).translate(sx * (w / 2 - 0.04), -0.0, sz * (d / 2 - 0.04)), KIT.rubber));
  // grid: bars front to back on two side rails
  for (let x = -w / 2 + 0.03; x < w / 2 - 0.02; x += 0.022) parts.push(fl(bar([x, h - 0.012, -d / 2 + 0.014], [x, h - 0.012, d / 2 - 0.014], 0.0022, 4), KIT.galv));
  for (const z of [-d / 2 + 0.03, d / 2 - 0.03]) parts.push(fl(bar([-w / 2 + 0.014, h - 0.016, z], [w / 2 - 0.014, h - 0.016, z], 0.003, 4), KIT.galv));
  // control knob and a pilot lamp
  parts.push(fl(cyl(0.02, 0.018, 12).rotateX(Math.PI / 2).translate(w / 2 - 0.08, h * 0.45, d / 2 + 0.009), KIT.blackGloss));
  // tongs laid on the rim
  parts.push(fl(merge([box(0.24, 0.003, 0.014).rotateZ(0.04), box(0.24, 0.003, 0.014).rotateZ(-0.04).translate(0, 0.012, 0)]).rotateY(0.5).translate(-0.12, h + 0.012, d / 2 - 0.03), KIT.steel));
  kit.add('set', merge(parts), m, '#c4c4c0');
  kit.add('setLit', uvReg(quad(w - 0.04, d - 0.04), R.glow, S).rotateX(-Math.PI / 2).translate(0, 0.045, 0), m);
  // bread in three states: fresh on, turning, done
  const rnd = lcg(17);
  const tones = ['#ffffff', '#f0e2c8', '#e2c8a0', '#d2b088', '#fff6e8'];
  for (let k = 0; k < 8; k++) breadSlice(kit, at(m, -w / 2 + 0.085 + (k % 4) * 0.125 + (rnd() - 0.5) * 0.01, h - 0.009, -0.085 + Math.floor(k / 4) * 0.165 + (rnd() - 0.5) * 0.015, (rnd() - 0.5) * 0.3), R, k !== 2 && k !== 5, tones[k % tones.length]);
}
/** A loaf in its bag, 26 cm long, the neck twisted and tied. */
export function breadLoaf(kit: RoomKit, m: THREE.Matrix4, R: KopiRegs) {
  if (kit.lod > 1) return;
  if (kit.lod) {
    kit.add('set', uvFlat(boxUp(0.26, 0.11, 0.11), R.crumb, S), m);
    return;
  }
  const g = rbox(0.26, 0.11, 0.105, 0.03, 4).translate(0, 0.055, 0);
  const pos = g.getAttribute('position');
  for (let i = 0; i < pos.count; i++) if (pos.getY(i) > 0.06) pos.setY(i, pos.getY(i) + 0.012 * (1 - (pos.getZ(i) / 0.053) ** 2));
  g.computeVertexNormals();
  const uv = g.getAttribute('uv') as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    const u = pos.getX(i) / 0.26 + 0.5, v = Math.min(1, Math.max(0, 1 - pos.getY(i) / 0.125));
    uv.setXY(i, (R.breadBag.x + 2 + u * (R.breadBag.w - 4)) / S, 1 - (R.breadBag.y + 2 + v * (R.breadBag.h - 4)) / S);
  }
  const neck = uvFlat(lathe([[0.04, 0], [0.012, 0.03], [0.008, 0.04], [0.022, 0.07]], 8).rotateZ(-Math.PI / 2).translate(0.13, 0.06, 0), R.crumb, S);
  kit.add('set', merge([g, neck, fl(torus(0.011, 0.003, 4, 8).rotateY(Math.PI / 2).translate(0.165, 0.06, 0), KIT.redPaint)]), m);
}
/** Kaya for spreading: a steel tub of it with the knife resting on the rim. */
export function kayaTub(kit: RoomKit, m: THREE.Matrix4, R: KopiRegs) {
  if (kit.lod) return;
  const tub = sw(lathe([[0.0005, 0], [0.075, 0], [0.085, 0.07], [0.09, 0.072], [0.086, 0.076], [0.08, 0.068], [0.071, 0.005], [0.0005, 0.004]], 22), KIT.steel, 'x', 700);
  const jam = uvTop(lathe([[0.081, 0.05], [0.05, 0.056], [0.0005, 0.052]], 18), R.kaya, S, -0.08, 0.08, -0.08, 0.08);
  const knife = merge([fl(box(0.11, 0.0015, 0.022).translate(0.055, 0, 0), KIT.steel), sw(rbox(0.09, 0.014, 0.02, 0.005, 2).translate(-0.045, 0, 0), KIT.darkWood, 'x')]).rotateZ(0.35).rotateY(0.5).translate(0.03, 0.085, 0.01);
  kit.add('set', merge([tub, jam, knife]), m);
}
/** Butter kept cold: a steel tray of ice with a block on a board, slabs cut from it. */
export function butterTray(kit: RoomKit, m: THREE.Matrix4, R: KopiRegs) {
  if (kit.lod) return;
  const parts: Geo[] = [sw(rboxUp(0.3, 0.03, 0.2, 0.006, 2), KIT.steel, 'x')];
  parts.push(uvSwatch(rboxUp(0.14, 0.035, 0.07, 0.004, 2).translate(-0.05, 0.03, 0), R.butter, S, 900, 'x'));
  for (let k = 0; k < 6; k++) parts.push(uvSwatch(rboxUp(0.045, 0.006, 0.07, 0.001, 1).rotateZ(0.5).translate(0.06 + k * 0.012, 0.045, 0.01), R.butter, S, 900, 'z'));
  parts.push(fl(boxUp(0.28, 0.006, 0.18).translate(0, 0.024, 0), KIT.ceramic));
  kit.add('set', merge(parts), m);
}
/** An egg, 58 mm, standing point up. Instanced. */
export function egg(kit: RoomKit, m: THREE.Matrix4, R: KopiRegs, colour?: THREE.ColorRepresentation) {
  if (kit.lod) return;
  kit.inst('egg', 'set', () => {
    const g = sphere(0.022, 10);
    const pos = g.getAttribute('position');
    for (let i = 0; i < pos.count; i++) { const y = pos.getY(i); pos.setXYZ(i, pos.getX(i) * (1 - 0.12 * (y / 0.022)), y * 1.3 + 0.028, pos.getZ(i) * (1 - 0.12 * (y / 0.022))); }
    g.computeVertexNormals();
    return uvSwatch(g, R.egg, S, 1500, 'y');
  }, m, colour);
}
/** A 30-egg pulp tray (6 by 5), `stack` empty trays under it, with `n` eggs in it. */
export function eggTray(kit: RoomKit, m: THREE.Matrix4, R: KopiRegs, n = 30, stack = 0) {
  if (kit.lod > 1) return;
  const w = 0.3, d = 0.25;
  const y0 = stack * 0.012;
  if (kit.lod) {
    kit.add('set', uvFlat(boxUp(w, 0.05 + y0, d), R.egg, S), m);
    return;
  }
  // a dimpled sheet: cups on a 5 cm pitch
  const g = quad(w, d, 24, 20).rotateX(-Math.PI / 2);
  const pos = g.getAttribute('position');
  for (let i = 0; i < pos.count; i++) {
    const cx = Math.cos((pos.getX(i) / 0.05) * Math.PI * 2 + Math.PI), cz = Math.cos((pos.getZ(i) / 0.05) * Math.PI * 2 + Math.PI);
    pos.setY(i, 0.022 + 0.011 * (cx + cz));
  }
  g.computeVertexNormals();
  const parts: Geo[] = [uvSwatch(g, R.pulp, S, 700, 'x').translate(0, y0, 0)];
  if (stack) parts.push(uvSwatch(boxUp(w, y0 + 0.012, d), R.pulp, S, 700, 'x'));
  kit.add('set', merge(parts), m);
  const rnd = lcg(n + stack * 3);
  const shades = ['#ffffff', '#f2e0d0', '#e6cdb6', '#fff0e2', '#dcc0a8'];
  for (let k = 0; k < Math.min(30, n); k++) {
    const i = k % 6, j = Math.floor(k / 6);
    egg(kit, at(m, -0.125 + i * 0.05, y0 + 0.004, -0.1 + j * 0.05, rnd() * 6, (rnd() - 0.5) * 0.25), R, shades[Math.floor(rnd() * shades.length)]);
  }
}
/** Egg boiler: a lidded stainless water bath on a hot plate, a timer beside it, a ladle basket of eggs hooked on the rim. */
export function eggBoiler(kit: RoomKit, m: THREE.Matrix4, R: KopiRegs) {
  if (kit.lod > 1) return;
  if (kit.lod) {
    kit.add('set', fl(cyl(0.14, 0.26, 8), KIT.steel), m);
    return;
  }
  const pot = sw(lathe([[0.0005, 0.03], [0.13, 0.03], [0.14, 0.04], [0.14, 0.25], [0.146, 0.256], [0.14, 0.26], [0.134, 0.25], [0.134, 0.06], [0.0005, 0.055]], 28, [1, 2]), KIT.steel, 'x', 600);
  const plate = fl(cyl(0.15, 0.03, 20), KIT.blackGloss);
  const lid = sw(lathe([[0.142, 0.262], [0.1, 0.29], [0.03, 0.3], [0.0005, 0.3]], 24), KIT.steel, 'x', 600).rotateZ(0.5).translate(0.13, -0.02, 0);
  const knob = fl(sphere(0.016, 8).translate(0.0, 0.31, 0).rotateZ(0.5).translate(0.13, -0.02, 0), KIT.blackGloss);
  const timer = merge([fl(rboxUp(0.07, 0.07, 0.03, 0.006, 2), KIT.plastic), fl(cyl(0.022, 0.008, 12).rotateX(Math.PI / 2).translate(0, 0.036, 0.018), KIT.redPaint)]).translate(0.24, 0, 0.1);
  const basket = merge([fl(torus(0.045, 0.002, 4, 14).rotateX(Math.PI / 2).translate(-0.06, 0.2, 0.02), KIT.galv), fl(bar([-0.105, 0.2, 0.02], [-0.16, 0.3, 0.02], 0.002, 4), KIT.galv)]);
  kit.add('set', merge([pot, plate, lid, knob, timer, basket]), m);
  for (const [x, z] of [[-0.075, 0.03], [-0.045, 0.01], [-0.06, 0.045]]) egg(kit, at(m, x, 0.16, z, 0, 0.3), R, '#f0dcc8');
  kit.add('glass', quad(0.26, 0.26).rotateX(-Math.PI / 2).translate(0, 0.215, 0).applyMatrix4(m)); // the water
}
/** Sit-on sink with a gooseneck tap, a soap bottle and a sponge. Bowl 40 x 34 cm. */
export function sink(kit: RoomKit, m: THREE.Matrix4) {
  if (kit.lod > 1) return;
  const w = 0.46, d = 0.4;
  if (kit.lod) {
    kit.add('set', fl(boxUp(w, 0.02, d), KIT.steel), m);
    return;
  }
  const parts: Geo[] = [];
  // rim frame and a dark basin dropped inside it (walls face in)
  for (const z of [-d / 2 + 0.015, d / 2 - 0.015]) parts.push(sw(box(w, 0.012, 0.03).translate(0, 0.006, z), KIT.steel, 'x'));
  for (const x of [-w / 2 + 0.015, w / 2 - 0.015]) parts.push(sw(box(0.03, 0.012, d - 0.06).translate(x, 0.006, 0), KIT.steel, 'z'));
  const basin = box(w - 0.06, 0.16, d - 0.06).translate(0, -0.075, 0);
  const idx = basin.getAttribute('position');
  // turn the box inside out so its inner faces show
  for (let i = 0; i < idx.count; i += 3) { const a = [idx.getX(i + 1), idx.getY(i + 1), idx.getZ(i + 1)]; idx.setXYZ(i + 1, idx.getX(i + 2), idx.getY(i + 2), idx.getZ(i + 2)); idx.setXYZ(i + 2, a[0], a[1], a[2]); }
  basin.computeVertexNormals();
  parts.push(tint(sw(basin, KIT.steel, 'x'), '#ffffff', (_x, y) => 0.35 + 0.65 * Math.min(1, (y + 0.155) / 0.16)));
  parts.push(fl(cyl(0.022, 0.004, 12).translate(0, -0.152, 0), KIT.blackGloss));
  // tap
  parts.push(fl(cyl(0.022, 0.03, 12).translate(0, 0.012, -d / 2 + 0.03), KIT.chrome));
  parts.push(fl(tube([[0, 0.04, -d / 2 + 0.03], [0, 0.26, -d / 2 + 0.03], [0, 0.31, -d / 2 + 0.09], [0, 0.27, -d / 2 + 0.15], [0, 0.22, -d / 2 + 0.15]], 0.011, 22, 8), KIT.chrome));
  parts.push(fl(bar([0.02, 0.05, -d / 2 + 0.03], [0.09, 0.075, -d / 2 + 0.03], 0.007, 6), KIT.chrome));
  // soap and sponge
  parts.push(fl(lathe([[0.0005, 0], [0.028, 0], [0.03, 0.1], [0.012, 0.13], [0.012, 0.15], [0.0005, 0.15]], 12).translate(w / 2 - 0.05, 0.012, -d / 2 + 0.04), KIT.leaf));
  parts.push(fl(rboxUp(0.09, 0.025, 0.06, 0.006, 2).translate(-w / 2 + 0.08, 0.012, -d / 2 + 0.05), KIT.terracotta));
  kit.add('set', merge(parts), m);
}
/** A cloth: 'folded' in a square stack, or 'draped' over an edge that runs along x at the origin (half on top, half hanging toward +z). */
export function cloth(kit: RoomKit, m: THREE.Matrix4, R: KopiRegs, how: 'folded' | 'draped' = 'folded', colour?: THREE.ColorRepresentation) {
  if (kit.lod) return;
  if (how === 'folded') {
    kit.add('set', merge([0, 1, 2].map((k) => uvBySide(slab(0.2 - k * 0.004, 0.14 - k * 0.003, 0.009, 0.01, 0.003, 2).translate(0, k * 0.009, 0), (g) => uvTop(g, R.towel, S, -0.1, 0.1, -0.07, 0.07), (g) => uvFlat(g, KIT.cloth, S)))), m, colour);
    return;
  }
  const g = quad(0.3, 0.44, 10, 14);
  const pos = g.getAttribute('position');
  uvReg(g, R.towel, S);
  for (let i = 0; i < pos.count; i++) {
    const v = pos.getY(i) / 0.44 + 0.5, x = pos.getX(i);
    // top half lies flat, then it turns over the edge and hangs with soft folds
    const s = v * 0.44;
    if (s < 0.18) pos.setXYZ(i, x, 0.004 + 0.002 * Math.sin(x * 40), -0.18 + s);
    else pos.setXYZ(i, x * (1 - 0.1 * (s - 0.18) / 0.26), 0.004 - (s - 0.18), 0.004 + 0.012 * Math.sin(x * 34) * ((s - 0.18) / 0.26));
  }
  g.computeVertexNormals();
  const back = g.clone();
  const bp = back.getAttribute('position');
  for (let i = 0; i < bp.count; i += 3) { const a = [bp.getX(i + 1), bp.getY(i + 1), bp.getZ(i + 1)], u = back.getAttribute('uv') as THREE.BufferAttribute, ua = [u.getX(i + 1), u.getY(i + 1)]; bp.setXYZ(i + 1, bp.getX(i + 2), bp.getY(i + 2), bp.getZ(i + 2)); bp.setXYZ(i + 2, a[0], a[1], a[2]); u.setXY(i + 1, u.getX(i + 2), u.getY(i + 2)); u.setXY(i + 2, ua[0], ua[1]); }
  back.computeVertexNormals();
  kit.add('set', merge([g, back]), m, colour);
}
/** Under-counter chiller front: two doors with gaskets and handles, a vent, a lit thermostat. Faces +z, origin at the floor middle of its front. */
export function chillerFront(kit: RoomKit, m: THREE.Matrix4, w = 1.2, h = 0.8) {
  if (kit.lod > 1) return;
  const parts: Geo[] = [sw(boxUp(w, h, 0.02), KIT.steel, 'y')];
  if (!kit.lod) {
    for (const s of [-1, 1]) {
      parts.push(sw(rbox(w / 2 - 0.02, h - 0.18, 0.03, 0.006, 2).translate(s * w / 4, 0.14 + (h - 0.18) / 2, 0.02), KIT.steel, 'y'));
      parts.push(fl(rbox(0.02, 0.3, 0.03, 0.006, 2).translate(s * 0.05, h * 0.62, 0.05), KIT.blackGloss));
    }
    parts.push(uvReg(quad(w - 0.1, 0.09), KIT.grille, S).translate(0, 0.065, 0.0105));
  }
  kit.add('set', merge(parts), m, '#c9c9c6');
  if (!kit.lod) kit.add('lamp', box(0.05, 0.018, 0.002).translate(w / 2 - 0.09, h - 0.03, 0.012).applyMatrix4(m));
}
/** Pedal bin, 50 litres, with a black liner turned over the rim. Floor origin. */
export function pedalBin(kit: RoomKit, m: THREE.Matrix4, colour = '#d9d7d0') {
  if (kit.lod > 1) return;
  if (kit.lod) {
    kit.add('set', fl(cyl(0.19, 0.62, 8, 0.2), KIT.plastic), m, colour);
    return;
  }
  const body = fl(lathe([[0.0005, 0], [0.17, 0], [0.18, 0.01], [0.2, 0.58], [0.205, 0.6]], 24, [1]), KIT.plastic);
  const liner = fl(lathe([[0.207, 0.6], [0.21, 0.54], [0.213, 0.6], [0.2, 0.615], [0.17, 0.56]], 24), KIT.rubber);
  const lid = fl(lathe([[0.21, 0.615], [0.2, 0.64], [0.1, 0.655], [0.0005, 0.657]], 24).rotateX(-0.5).translate(0, 0.1, -0.29), KIT.plastic);
  const pedal = fl(box(0.12, 0.012, 0.07).translate(0, 0.02, 0.21), KIT.blackGloss);
  kit.add('set', merge([body, lid, pedal]), m, colour);
  kit.add('set', liner, m);
}
/** A jar of kaya for sale: glass shoulder, gold lid, paper label. Instanced. */
export function kayaJar(kit: RoomKit, m: THREE.Matrix4, R: KopiRegs) {
  if (kit.lod > 1) return;
  kit.inst('kayajar', 'set', () => {
    const seg = kit.lod ? 8 : 18;
    const body = uvFlat(lathe([[0.0005, 0], [0.03, 0], [0.034, 0.004], [0.034, 0.07], [0.028, 0.082], [0.028, 0.088]], seg, [1]), R.kaya, S);
    const label = uvReg(ni(new THREE.CylinderGeometry(0.0345, 0.0345, 0.045, seg, 1, true, -1.2, 2.4)).translate(0, 0.038, 0), R.kayaLabel, S);
    const lid = fl(lathe([[0.03, 0.086], [0.031, 0.1], [0.028, 0.102], [0.0005, 0.102]], seg, [1]), KIT.brass);
    return merge([body, label, lid]);
  }, m);
}
/** Wire cup rack: two tiers, cups mouth down in rows, a column of saucers at one end. w across. */
export function cupRack(kit: RoomKit, m: THREE.Matrix4, R: KopiRegs, w = 0.7, rows = 2) {
  if (kit.lod > 1) return;
  const d = 0.26, tiers = [0.02, 0.15];
  const parts: Geo[] = [];
  for (const y of tiers) {
    for (const z of [-d / 2, d / 2]) parts.push(fl(bar([-w / 2, y, z], [w / 2, y, z], 0.004, 5), KIT.chrome));
    if (!kit.lod) for (let x = -w / 2; x <= w / 2 + 1e-6; x += w / 16) parts.push(fl(bar([x, y, -d / 2], [x, y, d / 2], 0.002, 4), KIT.chrome));
  }
  for (const [sx, sz] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) parts.push(fl(bar([sx * w / 2, 0, sz * d / 2], [sx * w / 2, 0.19, sz * d / 2], 0.004, 5), KIT.chrome));
  kit.add('set', merge(parts), m);
  const rnd = lcg(7);
  const per = Math.floor((w - 0.16) / 0.095);
  tiers.forEach((y, t) => {
    for (let r = 0; r < rows; r++)
      for (let k = 0; k < per; k++) {
        if (rnd() < 0.12) continue; // a gap where one is in use
        cup(kit, at(m, -w / 2 + 0.06 + k * 0.095, y + 0.064, -d / 2 + 0.07 + r * 0.12, rnd() * 6.3, Math.PI), R, t === 0 || k % 3 !== 0);
      }
    for (let k = 0; k < 9 - t * 3; k++) saucer(kit, at(m, w / 2 - 0.075, y + 0.004 + k * 0.0075, 0, rnd() * 6));
  });
}
export type { P2 };

/** A glass display case on a counter: a steel base, chrome corner posts, glass all round, one glass shelf. w across, d deep, h tall. */
export function displayCase(kit: RoomKit, m: THREE.Matrix4, w: number, d: number, h: number) {
  if (kit.lod > 1) return;
  const parts: Geo[] = [sw(rboxUp(w, 0.03, d, 0.004, 1), KIT.steel, 'x'), sw(rboxUp(w, 0.02, d, 0.004, 1).translate(0, h - 0.02, 0), KIT.steel, 'x')];
  if (!kit.lod) for (const [sx, sz] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) parts.push(fl(boxUp(0.012, h - 0.05, 0.012).translate(sx * (w / 2 - 0.006), 0.03, sz * (d / 2 - 0.006)), KIT.chrome));
  kit.add('set', merge(parts), m);
  const g: Geo[] = [quad(w, h - 0.05).translate(0, h / 2, d / 2 - 0.003), quad(w, h - 0.05).rotateY(Math.PI).translate(0, h / 2, -d / 2 + 0.003), quad(d, h - 0.05).rotateY(Math.PI / 2).translate(w / 2 - 0.003, h / 2, 0), quad(d, h - 0.05).rotateY(-Math.PI / 2).translate(-w / 2 + 0.003, h / 2, 0), quad(w - 0.02, d - 0.02).rotateX(-Math.PI / 2).translate(0, h * 0.52, 0)];
  kit.add('glass', merge(g), m);
}

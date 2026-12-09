// What stands on and by a shop counter: a till with its screen, drawer and receipt printer, a card
// reader on a stand, a QR payment stand, a queue rail, napkin and straw dispensers, a stack of trays.
// Each stands at `m` with its origin on the counter top (or the floor), its front toward +z.
// Faces with print (screen, keys, QR) are regions of the room's object atlas passed in by the room.
// Triangles at level 0: till 640, card reader 260, QR stand 60, rail post 420, napkin box 180,
// straw box 420, tray 650 (140 at level 1).
import * as THREE from 'three';
import * as TG from '../../game/hawker/tableGeo';
import type { AtlasBake, Reg } from './bake';
import { fl, sw } from './fixtures';
import { bar, box, boxUp, cyl, lathe, M, merge, quad, rbox, rboxUp, tube, uvReg, uvSwatch, type Geo, type RoomKit } from './geo';
import { KIT, roundRect, SET_SIZE } from './kitAtlas';
import { hash2, lcg } from './noise';

const S = SET_SIZE;
const SANS = '"Helvetica Neue",Helvetica,Arial,sans-serif';
const at = (m: THREE.Matrix4, x: number, y: number, z: number, ry = 0, rx = 0, rz = 0) => m.clone().multiply(M(x, y, z, ry, rx, rz));

// ------------------------------------------------------------------ painted faces
/** The till's screen: an order being rung up (item rows, a total, a grid of product keys). */
export function paintTillScreen(bk: AtlasBake, r: Reg, lines: [string, string][], total: string) {
  bk.fill(r, '#10141a', 0.12, 0);
  bk.col(r, (c, w, h) => {
    c.fillStyle = '#1b2430';
    c.fillRect(0, 0, w, h);
    c.fillStyle = '#7a1f2b';
    c.fillRect(0, 0, w, h * 0.1);
    c.fillStyle = '#f2f2f2';
    c.font = `600 ${h * 0.065}px ${SANS}`;
    c.textBaseline = 'middle';
    c.fillText('ORDER 0527   点单', 4, h * 0.052);
    c.font = `400 ${h * 0.06}px ${SANS}`;
    lines.forEach(([a, b], i) => {
      c.fillStyle = i % 2 ? '#222d3a' : '#1b2430';
      c.fillRect(0, h * (0.12 + i * 0.085), w * 0.5, h * 0.085);
      c.fillStyle = '#e6e9ee';
      c.textAlign = 'left';
      c.fillText(a, 4, h * (0.165 + i * 0.085));
      c.textAlign = 'right';
      c.fillText(b, w * 0.49, h * (0.165 + i * 0.085));
    });
    c.fillStyle = '#f6c544';
    c.font = `700 ${h * 0.085}px ${SANS}`;
    c.fillText(total, w * 0.49, h * 0.9);
    c.textAlign = 'left';
    c.fillText('TOTAL 合计', 4, h * 0.9);
    const cols = ['#3d7a5a', '#8a5a2b', '#a5402e', '#3a5f8a', '#6a4a8a', '#8a7a2e'];
    for (let j = 0; j < 5; j++)
      for (let i = 0; i < 4; i++) {
        c.fillStyle = cols[(i + j * 3) % cols.length];
        roundRect(c, w * (0.53 + i * 0.117), h * (0.13 + j * 0.17), w * 0.105, h * 0.15, 2);
        c.fill();
      }
  });
}
/** A card terminal's face: a small colour screen over a keypad. */
export function paintReader(bk: AtlasBake, r: Reg) {
  bk.fill(r, '#1c1d20', 0.35, 0);
  bk.col(r, (c, w, h) => {
    c.fillStyle = '#e9eef2';
    c.fillRect(w * 0.1, h * 0.06, w * 0.8, h * 0.36);
    c.fillStyle = '#1b2430';
    c.font = `700 ${h * 0.075}px ${SANS}`;
    c.textAlign = 'center';
    c.fillText('S$ 6.30', w / 2, h * 0.2);
    c.font = `400 ${h * 0.05}px ${SANS}`;
    c.fillText('TAP / INSERT 请刷卡', w / 2, h * 0.32);
    for (let j = 0; j < 4; j++)
      for (let i = 0; i < 3; i++) {
        c.fillStyle = j === 3 ? ['#b3352b', '#c9a227', '#2f8a4a'][i] : '#3a3c40';
        roundRect(c, w * (0.12 + i * 0.27), h * (0.48 + j * 0.125), w * 0.22, h * 0.095, 2);
        c.fill();
        if (j < 3) {
          c.fillStyle = '#e8e8e8';
          c.font = `600 ${h * 0.06}px ${SANS}`;
          c.fillText(String(j * 3 + i + 1), w * (0.23 + i * 0.27), h * (0.55 + j * 0.125));
        }
      }
  });
  bk.hgt(r, (c, w, h) => {
    c.fillStyle = 'rgb(175,175,175)';
    for (let j = 0; j < 4; j++) for (let i = 0; i < 3; i++) { roundRect(c, w * (0.12 + i * 0.27), h * (0.48 + j * 0.125), w * 0.22, h * 0.095, 2); c.fill(); }
  });
}
/** A payment stand's card: an invented square code (it encodes nothing) under plain wording. */
export function paintQr(bk: AtlasBake, r: Reg, seed = 297) {
  bk.fill(r, '#fbfaf5', 0.4, 0);
  bk.col(r, (c, w, h) => {
    c.fillStyle = '#7a1f2b';
    c.fillRect(0, 0, w, h * 0.17);
    c.fillStyle = '#ffffff';
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.font = `700 ${h * 0.085}px ${SANS}`;
    c.fillText('SCAN TO PAY 扫码付款', w / 2, h * 0.09);
    const N = 25, q = Math.min(w * 0.78, h * 0.62), x0 = (w - q) / 2, y0 = h * 0.23, cell = q / N;
    c.fillStyle = '#111';
    const finder = (i: number, j: number) => (i < 7 && j < 7) || (i >= N - 7 && j < 7) || (i < 7 && j >= N - 7);
    for (let j = 0; j < N; j++)
      for (let i = 0; i < N; i++) {
        let on = hash2(i, j, seed) > 0.52;
        if (finder(i, j)) {
          const a = i < 7 ? i : i - (N - 7), b = j < 7 ? j : j - (N - 7);
          on = a === 0 || a === 6 || b === 0 || b === 6 || (a >= 2 && a <= 4 && b >= 2 && b <= 4);
        }
        if (on) c.fillRect(x0 + i * cell, y0 + j * cell, cell + 0.3, cell + 0.3);
      }
    c.fillStyle = '#333';
    c.font = `500 ${h * 0.055}px ${SANS}`;
    c.fillText('Any bank app · 任何银行应用', w / 2, h * 0.93);
  });
}
/** A cafeteria tray: a fine anti-slip grain, pale scrapes where crockery is slid, a dull patch in the middle. */
export function paintTray(bk: AtlasBake, r: Reg, colour = '#4a332a') {
  bk.fill(r, colour, 0.55, 0);
  const rnd = lcg(13);
  bk.col(r, (c, w, h) => {
    for (let k = 0; k < 60; k++) {
      const x = rnd() * w, y = rnd() * h;
      c.beginPath();
      c.moveTo(x, y);
      c.lineTo(x + (rnd() - 0.5) * 50, y + (rnd() - 0.5) * 30);
      c.lineWidth = 0.6;
      c.strokeStyle = `rgba(205,190,170,${0.06 + rnd() * 0.16})`;
      c.stroke();
    }
  });
  bk.texel(r, (x, y, p) => {
    const a = Math.sin(x * 2.1) * Math.sin(y * 2.1), s = hash2(x, y, 4);
    const k = 1 + 0.08 * a + 0.05 * (s - 0.5);
    p.r *= k; p.g *= k; p.b *= k;
    p.h += 0.3 * a;
    p.rough = Math.min(1, p.rough + 0.1 * a);
  });
}

// ------------------------------------------------------------------ objects
/** Till: a screen on a neck facing the staff (-z), a customer display facing +z, the cash drawer under it, a receipt printer beside it. */
export function till(kit: RoomKit, m: THREE.Matrix4, screen: Reg) {
  if (kit.lod > 1) return;
  if (kit.lod) {
    kit.add('set', merge([fl(boxUp(0.4, 0.1, 0.42), KIT.blackGloss), fl(box(0.34, 0.24, 0.03).translate(0, 0.3, -0.02), KIT.blackGloss)]), m);
    return;
  }
  const parts: Geo[] = [];
  // cash drawer: a steel box with a drawer front, a lock and a slot
  parts.push(sw(rboxUp(0.41, 0.1, 0.42, 0.004, 1), KIT.blackGloss, 'x'));
  parts.push(fl(box(0.39, 0.075, 0.004).translate(0, 0.05, -0.211), KIT.rubber));
  parts.push(fl(cyl(0.008, 0.004, 10).rotateX(Math.PI / 2).translate(0, 0.05, -0.214), KIT.chrome));
  // base and neck
  parts.push(fl(rboxUp(0.2, 0.02, 0.2, 0.005, 1).translate(0, 0.1, 0), KIT.blackGloss));
  parts.push(fl(rbox(0.05, 0.2, 0.025, 0.006, 2).rotateY(Math.PI / 2).rotateZ(Math.PI / 2).rotateX(-0.25).translate(0, 0.21, 0.02), KIT.blackGloss));
  // screen housing, leaning back from the staff
  const housing = fl(rbox(0.36, 0.25, 0.028, 0.008, 2), KIT.blackGloss).rotateX(0.3).translate(0, 0.33, -0.02);
  parts.push(housing);
  // customer display on a short pole
  parts.push(fl(cyl(0.008, 0.12, 8).translate(0.14, 0.12, 0.12), KIT.blackGloss));
  parts.push(fl(rbox(0.16, 0.05, 0.03, 0.005, 2).translate(0.14, 0.26, 0.12), KIT.blackGloss));
  // receipt printer with a tongue of paper
  parts.push(fl(rboxUp(0.13, 0.11, 0.17, 0.01, 2).translate(-0.3, 0, 0.02), KIT.blackGloss));
  parts.push(fl(tube([[-0.3, 0.108, -0.03], [-0.3, 0.14, -0.05], [-0.3, 0.15, -0.09], [-0.3, 0.13, -0.12]], 0.0005, 8, 3).scale(1, 1, 1), KIT.paper));
  const paper = quad(0.078, 0.09, 1, 6);
  const pp = paper.getAttribute('position');
  for (let i = 0; i < pp.count; i++) { const t = pp.getY(i) / 0.09 + 0.5; pp.setZ(i, -0.035 * t * t); }
  paper.computeVertexNormals();
  parts.push(fl(paper.rotateX(-0.5).translate(-0.3, 0.15, -0.045), KIT.paper));
  kit.add('set', merge(parts), m);
  kit.add('setLit', uvReg(quad(0.325, 0.215), screen, S).rotateY(Math.PI).rotateX(0.3).translate(0, 0.33, -0.02).applyMatrix4(M(0, 0, -0.0155 * Math.cos(0.3))), m);
  kit.add('setLit', uvReg(quad(0.14, 0.035), { x: screen.x, y: screen.y + screen.h * 0.84, w: screen.w * 0.5, h: screen.h * 0.12 }, S).translate(0.14, 0.26, 0.1355), m);
}
/** Card terminal on a tilting stand with its lead. */
export function cardReader(kit: RoomKit, m: THREE.Matrix4, face: Reg) {
  if (kit.lod) return;
  const body = fl(rbox(0.078, 0.022, 0.165, 0.006, 2), KIT.blackGloss);
  const f = uvReg(quad(0.07, 0.155), face, S).rotateX(-Math.PI / 2).translate(0, 0.0115, 0);
  const head = merge([body, f]).rotateX(0.75).translate(0, 0.12, 0);
  const parts = [head, fl(rboxUp(0.09, 0.012, 0.09, 0.004, 1), KIT.blackGloss), fl(bar([0, 0.012, 0], [0, 0.1, -0.02], 0.01, 8), KIT.blackGloss), fl(tube([[0, 0.07, -0.05], [0.02, 0.01, -0.1], [0.08, 0.004, -0.16], [0.2, 0.004, -0.2]], 0.0025, 14, 5), KIT.rubber)];
  kit.add('set', merge(parts), m);
}
/** A-shaped acrylic stand holding a printed card (the QR card), about 15 cm tall. */
export function cardStand(kit: RoomKit, m: THREE.Matrix4, card: Reg, w = 0.105, h = 0.148) {
  if (kit.lod) return;
  const lean = -0.2;
  kit.add('set', merge([uvReg(quad(w, h), card, S).translate(0, h / 2 + 0.004, 0.0012).rotateX(lean), fl(quad(w, h).rotateY(Math.PI).translate(0, h / 2 + 0.004, -0.001).rotateX(lean), KIT.paper), fl(boxUp(w + 0.01, 0.004, 0.06).translate(0, 0, -0.012), KIT.plastic)]), m);
  kit.add('glass', quad(w + 0.008, h + 0.006).translate(0, h / 2 + 0.004, 0.0035).rotateX(lean).applyMatrix4(m));
}
/** One post of a queue rail (floor origin): weighted base, chrome post, a head with the belt slot. */
export function railPost(kit: RoomKit, m: THREE.Matrix4) {
  if (kit.lod > 1) return;
  if (kit.lod) {
    kit.add('set', fl(cyl(0.03, 0.95, 6), KIT.chrome), m);
    return;
  }
  const g = merge([
    fl(lathe([[0.0005, 0.03], [0.1, 0.028], [0.17, 0.016], [0.175, 0.006], [0.17, 0]].reverse() as [number, number][], 28), KIT.chrome),
    fl(cyl(0.025, 0.86, 14).translate(0, 0.03, 0), KIT.chrome),
    fl(lathe([[0.033, 0.88], [0.035, 0.89], [0.035, 0.96], [0.03, 0.972], [0.0005, 0.974]], 16, [1, 2]), KIT.blackGloss),
  ]);
  kit.add('set', g, m);
}
/** The belt between two posts (floor coordinates of the posts), sagging a little. */
export function railBelt(kit: RoomKit, a: [number, number], b: [number, number], y = 0.925, colour = '#8c1f27') {
  if (kit.lod > 1) return;
  const L = Math.hypot(b[0] - a[0], b[1] - a[1]);
  const g = quad(L - 0.06, 0.048, 8, 1);
  const pos = g.getAttribute('position');
  for (let i = 0; i < pos.count; i++) { const t = pos.getX(i) / (L - 0.06); pos.setY(i, pos.getY(i) - 0.02 * (1 - 4 * t * t)); }
  g.computeVertexNormals();
  const both = merge([sw(g.clone(), KIT.cloth, 'x', 2048), sw(g.rotateY(Math.PI), KIT.cloth, 'x', 2048)]);
  kit.add('set', both, M((a[0] + b[0]) / 2, y, (a[1] + b[1]) / 2, Math.atan2(-(b[1] - a[1]), b[0] - a[0])), colour);
}
/** Stainless napkin dispenser with paper napkins showing in its slot. */
export function napkinBox(kit: RoomKit, m: THREE.Matrix4) {
  if (kit.lod) return;
  kit.add('set', merge([sw(rboxUp(0.13, 0.12, 0.1, 0.008, 2), KIT.steel, 'x'), fl(box(0.1, 0.05, 0.002).translate(0, 0.065, 0.0505), KIT.blackGloss), fl(box(0.09, 0.035, 0.012).translate(0, 0.062, 0.052).rotateX(0.0), KIT.paper), fl(box(0.085, 0.02, 0.02).translate(0, 0.075, 0.058), KIT.paper)]), m);
}
/** Clear straw dispenser with a lifting lid, half full. */
export function strawBox(kit: RoomKit, m: THREE.Matrix4) {
  if (kit.lod) return;
  const rnd = lcg(5);
  const straws: Geo[] = [];
  const cols = ['#f4f4f0', '#f4f4f0', '#e0443a', '#f4f4f0', '#3a7ac0'];
  for (let k = 0; k < 22; k++) {
    const y = 0.012 + Math.floor(k / 8) * 0.0065 + rnd() * 0.002, z = -0.03 + (k % 8) * 0.0085 + rnd() * 0.002;
    const g = fl(cyl(0.003, 0.2, 5).rotateZ(Math.PI / 2 + (rnd() - 0.5) * 0.03).translate(0.1, y, z), KIT.paper);
    straws.push(g);
    const c = new THREE.Color(cols[k % cols.length]);
    const n = g.getAttribute('position').count, col = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) col.set([c.r, c.g, c.b], i * 3);
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  }
  kit.add('set', merge(straws).translate(-0.1, 0, 0), m);
  kit.add('set', merge([fl(boxUp(0.24, 0.008, 0.1), KIT.blackGloss), fl(rbox(0.24, 0.012, 0.03, 0.004, 1).translate(0, 0.08, -0.035), KIT.blackGloss)]), m);
  kit.add('glass', merge([box(0.235, 0.07, 0.095).translate(0, 0.043, 0)]), m);
}
/** A tray (the hawker table's own tray shape) lying at `m`; `reg` is the room's tray surface. Instanced. */
export function tray(kit: RoomKit, m: THREE.Matrix4, reg: Reg, colour?: THREE.ColorRepresentation, w = 0.4, d = 0.3) {
  if (kit.lod > 1) return;
  kit.inst(`tray:${w}:${d}`, 'set', () => {
    const g = TG.trayGeo(kit.lod ? 1 : 0, w, d, 0.03).clone();
    const out = g.index ? g.toNonIndexed() : g;
    return uvSwatch(out, reg, S, 600, 'x');
  }, m, colour);
}
/** A stack of `n` trays, each a shade off square. */
export function trayStack(kit: RoomKit, m: THREE.Matrix4, reg: Reg, n: number, colour?: THREE.ColorRepresentation) {
  const rnd = lcg(n * 7 + 1);
  for (let k = 0; k < (kit.lod ? Math.min(n, 2) : n); k++) tray(kit, at(m, (rnd() - 0.5) * 0.012, k * (kit.lod ? 0.007 * n / 2 : 0.007), (rnd() - 0.5) * 0.012, (rnd() - 0.5) * 0.06), reg, colour);
}
export { boxUp as _boxUp };

// Hero taxi cabin: the working taxi's equipment. Device and operator names here are invented.
import * as THREE from 'three';
import type { MatKey } from './types';
import { DRIVE } from './types';
import { G, Kit, ax, bezel, box, cmat, cyl, decal, lathe, path, prism, rbox, ribbon, rng, rrect, screenIn, shelfTop, sstep, tex, tube } from './seats';
import type { V3 } from './seats';
import { M4, SCR, dashFrame, deckY, frame, key, label, mScreen, px } from './dash';

type Mat = MatKey | THREE.Material;
const { T4, tr, rotX, rotY } = M4;
type Ctx = CanvasRenderingContext2D;
const font = (c: Ctx, size: number, weight = 600) => { c.font = `${weight} ${size}px "Helvetica Neue", Arial, sans-serif`; };

export const PRN = {
  licence: [0, 0, 512, 330], tap: [512, 0, 256, 256], fresh: [768, 0, 256, 256], tissueTop: [0, 330, 512, 190], tissueSide: [0, 520, 512, 180],
  receipt: [512, 256, 200, 500], ticket: [712, 256, 312, 160], tissueEnd: [712, 416, 312, 180], notice: [0, 700, 512, 324], cloth: [712, 600, 312, 200], matTag: [512, 760, 200, 80],
} as const;
function drawPrints(c: Ctx) {
  c.clearRect(0, 0, 1024, 1024);
  c.textBaseline = 'middle';
  { // vocational licence display card: invented name and number, grey silhouette placeholder
    const [X, Y, W, H] = PRN.licence; c.save(); c.translate(X, Y);
    c.fillStyle = '#f6f4ee'; c.fillRect(0, 0, W, H);
    c.fillStyle = '#1e4fa3'; c.fillRect(0, 0, W, 62); c.fillStyle = '#fff'; font(c, 24, 700); c.textAlign = 'left'; c.fillText("TAXI DRIVER'S VOCATIONAL LICENCE", 16, 24); font(c, 17, 500); c.fillText('德士司机职业执照', 16, 48);
    c.fillStyle = '#c9cdd3'; c.fillRect(22, 82, 150, 190); c.fillStyle = '#9aa0a8'; c.beginPath(); c.arc(97, 150, 36, 0, 7); c.fill(); c.beginPath(); c.ellipse(97, 262, 62, 66, 0, Math.PI, 0); c.fill();
    c.fillStyle = '#69707a'; font(c, 15, 600); c.fillText('NAME 姓名', 196, 92); c.fillText('LICENCE NO. 执照号码', 196, 164); c.fillText('VALID UNTIL 有效期至', 196, 232);
    c.fillStyle = '#14181d'; font(c, 30, 700); c.fillText('LIM WEI JIE', 196, 124); font(c, 28, 700); c.fillText('TDVL 4471-082-K', 196, 196); font(c, 24, 600); c.fillText('31 / 08 / 2028', 196, 262);
    c.fillStyle = '#1e4fa3'; c.fillRect(0, H - 34, W, 34); c.fillStyle = '#fff'; font(c, 15, 600); c.fillText('Feedback hotline 6555 0142  ·  请系好安全带', 16, H - 16);
    c.restore();
  }
  { // tap-to-pay sticker
    const [X, Y, W, H] = PRN.tap; c.save(); c.translate(X, Y);
    c.fillStyle = '#ffffff'; c.beginPath(); c.roundRect(4, 4, W - 8, H - 8, 26); c.fill(); c.fillStyle = '#0f3d8c'; c.beginPath(); c.roundRect(14, 14, W - 28, H - 28, 18); c.fill();
    c.strokeStyle = '#fff'; c.lineWidth = 10; c.lineCap = 'round'; for (let i = 0; i < 4; i++) { c.beginPath(); c.arc(84, 104, 22 + i * 22, -0.75, 0.75); c.stroke(); }
    c.fillStyle = '#fff'; font(c, 30, 700); c.textAlign = 'center'; c.fillText('TAP TO PAY', W / 2, 192); font(c, 20, 600); c.fillText('TAPGO · 拍卡付款', W / 2, 222);
    c.restore();
  }
  { // hanging air freshener card (leaf shape)
    const [X, Y, W, H] = PRN.fresh; c.save(); c.translate(X, Y);
    c.fillStyle = '#3f9a4b'; c.beginPath(); c.moveTo(W / 2, 8); c.bezierCurveTo(W - 6, 60, W - 6, 190, W / 2, H - 8); c.bezierCurveTo(6, 190, 6, 60, W / 2, 8); c.fill();
    c.strokeStyle = '#2c7a37'; c.lineWidth = 5; c.beginPath(); c.moveTo(W / 2, 40); c.lineTo(W / 2, H - 20); for (let i = 0; i < 4; i++) { c.moveTo(W / 2, 80 + i * 36); c.lineTo(W / 2 + 46, 56 + i * 36); c.moveTo(W / 2, 80 + i * 36); c.lineTo(W / 2 - 46, 56 + i * 36); } c.stroke();
    c.fillStyle = '#eaf6e6'; font(c, 22, 700); c.textAlign = 'center'; c.fillText('PANDAN', W / 2, 128); font(c, 14, 600); c.fillText('FRESH', W / 2, 150);
    c.globalCompositeOperation = 'destination-out'; c.beginPath(); c.arc(W / 2, 30, 7, 0, 7); c.fill();
    c.restore();
  }
  const tissue = (r: readonly number[], top: boolean) => {
    const [X, Y, W, H] = r; c.save(); c.translate(X, Y); c.beginPath(); c.rect(0, 0, W, H); c.clip();
    const g = c.createLinearGradient(0, 0, W, H); g.addColorStop(0, '#f3c7d3'); g.addColorStop(1, '#e79ab0'); c.fillStyle = g; c.fillRect(0, 0, W, H);
    const rr = rng(top ? 3 : 4); c.fillStyle = 'rgba(255,255,255,0.55)';
    for (let i = 0; i < 16; i++) { const x = rr() * W, y = rr() * H, s = 10 + rr() * 16; for (let p = 0; p < 5; p++) { c.beginPath(); c.ellipse(x + Math.cos(p * 1.257) * s * 0.6, y + Math.sin(p * 1.257) * s * 0.6, s * 0.45, s * 0.3, p * 1.257, 0, 7); c.fill(); } }
    if (top) { c.fillStyle = '#b8607a'; c.beginPath(); c.ellipse(W / 2, H / 2, 150, 44, 0, 0, 7); c.fill(); }
    else { c.fillStyle = '#ffffff'; c.beginPath(); c.roundRect(W / 2 - 120, H / 2 - 34, 240, 68, 12); c.fill(); c.fillStyle = '#b8607a'; font(c, 34, 700); c.textAlign = 'center'; c.fillText('SOFTLY', W / 2, H / 2 - 6); font(c, 14, 600); c.fillText('2-PLY FACIAL TISSUE · 面巾纸 · 200', W / 2, H / 2 + 20); }
    c.restore();
  };
  tissue(PRN.tissueTop, true); tissue(PRN.tissueSide, false); tissue(PRN.tissueEnd, false);
  { // receipt tail
    const [X, Y, W, H] = PRN.receipt; c.save(); c.translate(X, Y);
    c.fillStyle = '#f7f6f1'; c.fillRect(0, 0, W, H); c.fillStyle = '#2b2d33'; c.textAlign = 'center'; font(c, 19, 700); c.fillText('FAREPOINT TAXI', W / 2, 26); font(c, 12, 500); c.fillText('TAXI NO. SHD 4471 K', W / 2, 48); c.fillText('--------------------------', W / 2, 64);
    c.textAlign = 'left'; const rows = ['START   10:21', 'END     10:42', 'DIST    6.4 KM', 'FLAG    $4.10', 'METER   $8.70', 'EXTRAS  $0.00', 'TOTAL  $12.80', 'PAID    TAPGO', '', 'THANK YOU', '谢谢惠顾'];
    rows.forEach((t, i) => { font(c, t.startsWith('TOTAL') ? 17 : 13, t.startsWith('TOTAL') ? 700 : 500); c.fillText(t, 26, 88 + i * 24); });
    for (let i = 0; i < 40; i++) c.fillRect(30 + i * 3.5, 380, i % 3 === 0 ? 2 : 1, 40);
    c.restore();
  }
  { // parking coupon under the visor clip
    const [X, Y, W, H] = PRN.ticket; c.save(); c.translate(X, Y);
    c.fillStyle = '#fbf3d0'; c.fillRect(0, 0, W, H); c.fillStyle = '#b3541e'; c.fillRect(0, 0, W, 30); c.fillStyle = '#fff'; font(c, 16, 700); c.textAlign = 'left'; c.fillText('CAR PARK RECEIPT 停车收据', 10, 16);
    c.fillStyle = '#3b3020'; font(c, 14, 500); ['Entry 09:02  Exit 09:47', 'Lot B2 · Fee $1.20', 'No. 0038 8841 2207'].forEach((t, i) => c.fillText(t, 12, 56 + i * 28));
    c.restore();
  }
  { // notice card on the seat back: fares and no-smoking
    const [X, Y, W, H] = PRN.notice; c.save(); c.translate(X, Y);
    c.fillStyle = '#fdfdfb'; c.fillRect(0, 0, W, H); c.fillStyle = '#1e4fa3'; c.fillRect(0, 0, W, 54); c.fillStyle = '#fff'; font(c, 25, 700); c.textAlign = 'left'; c.fillText('FARES & PAYMENT 车资与付款', 16, 28);
    c.fillStyle = '#1b1f25'; font(c, 19, 600); ['Flag-down (first 1 km)   $4.10', 'Every 400 m thereafter   $0.25', 'Waiting, every 45 s      $0.25', 'Peak / late-night extras apply', 'Cash · cards · TAPGO accepted'].forEach((t, i) => c.fillText(t, 20, 90 + i * 34));
    c.strokeStyle = '#c2261c'; c.lineWidth = 8; c.beginPath(); c.arc(450, 270, 34, 0, 7); c.moveTo(426, 246); c.lineTo(474, 294); c.stroke(); c.fillStyle = '#1b1f25'; c.fillRect(430, 264, 36, 9);
    c.fillStyle = '#69707a'; font(c, 15, 600); c.fillText('Please belt up · 请系好安全带 · No smoking', 20, 286);
    c.restore();
  }
  { // microfibre cloth
    const [X, Y, W, H] = PRN.cloth; c.save(); c.translate(X, Y);
    c.fillStyle = '#d7b532'; c.fillRect(0, 0, W, H); const rr = rng(9);
    for (let i = 0; i < 5000; i++) { c.fillStyle = rr() > 0.5 ? 'rgba(255,240,150,0.25)' : 'rgba(120,90,10,0.22)'; c.fillRect(rr() * W, rr() * H, 2, 2); }
    c.restore();
  }
  { const [X, Y, W, H] = PRN.matTag; c.save(); c.translate(X, Y); c.fillStyle = '#17181a'; c.fillRect(0, 0, W, H); c.strokeStyle = '#8d9096'; c.lineWidth = 3; c.strokeRect(6, 6, W - 12, H - 12); c.fillStyle = '#b9bcc2'; font(c, 30, 700); c.textAlign = 'center'; c.fillText('HYBRID', W / 2, H / 2 + 2); c.restore(); }
}
/** Printed paper, card and stickers (alpha-tested so shaped cards cut out). */
export const mPrint = () => cmat('prints', () => new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.62, alphaTest: 0.5, side: THREE.DoubleSide, map: tex('prints', 1024, 1024, drawPrints, { clampEdge: true }) }));
export const prn = (n: keyof typeof PRN) => px(PRN[n][0], PRN[n][1], PRN[n][2], PRN[n][3]);
const mAcrylic = () => cmat('acrylic', () => new THREE.MeshPhysicalMaterial({ color: '#eef4f6', roughness: 0.03, transparent: true, opacity: 0.2, depthWrite: false, envMapIntensity: 1.2 }));
const mRugged = () => cmat('rugged', () => new THREE.MeshPhysicalMaterial({ color: '#202225', roughness: 0.82 }));
const mTissue = () => cmat('tissue', () => new THREE.MeshPhysicalMaterial({ color: '#fbfbf8', roughness: 0.95, sheen: 0.5, sheenColor: new THREE.Color('#ffffff'), side: THREE.DoubleSide }));

/** Ball-jointed arm: tubes between the points with a knuckle at each joint. */
function arm(k: Kit, pts: V3[], r = 0.006, mat: Mat = 'blackSatin') {
  for (let i = 0; i < pts.length - 1; i++) k.put(mat, tube([pts[i], pts[i + 1]], r, k.hero ? 10 : 6));
  for (let i = 1; i < pts.length - 1; i++) {
    k.put('blackGrain', lathe([[0, -r * 1.9], [r * 1.5, -r * 1.5], [r * 2.1, 0], [r * 1.5, r * 1.5], [0, r * 1.9]], k.hero ? 14 : 8).cr(60).at(pts[i][0], pts[i][1], pts[i][2]));
    if (k.hero) k.put('zinc', cyl(r * 0.8, r * 4.6, 6).rz(Math.PI / 2).at(pts[i][0] + r * 2.3, pts[i][1], pts[i][2]));
  }
}

export function buildTaxiKit(k: Kit) {
  if (k.lod >= 2) return;
  const hero = k.hero;
  const eye: V3 = [DRIVE.hip[0], 1.17, DRIVE.hip[2] - 0.08];
  const toward = (p: V3, q: V3): V3 => [q[0] - p[0], q[1] - p[1], q[2] - p[2]];

  // ---- mobile data terminal (also the meter's main screen) on an arm from the passenger side of the stack
  {
    const c: V3 = [0.262, 0.9, 0.515];
    const M = frame(c, toward(c, eye));
    const body = box(ax(-0.103, 0.103, 3, 0.014, hero ? 3 : 2), ax(-0.07, 0.07, 3, 0.014, hero ? 3 : 2), ax(-0.022, 0, 1, 0.006, 2), 0.014).warp((p) => {
      const cx = sstep(0.07, 0.103, Math.abs(p[0])) * sstep(0.04, 0.07, Math.abs(p[1]));
      return [p[0] + Math.sign(p[0]) * 0.004 * cx, p[1] + Math.sign(p[1]) * 0.004 * cx, p[2] + (p[2] > -0.01 ? 0.003 * cx : 0)];
    });
    k.put(mRugged(), body.xf(M));
    k.put('blackGloss', prism(rrect(0.176, 0.112, 0.005, 3), -0.002, 0.0008, 0.0005).xf(M));
    k.put(mScreen(), decal(0.158, 0.089, px(SCR.mdt[0], SCR.mdt[1], SCR.mdt[2], SCR.mdt[3])).at(0, 0.003, 0.001).xf(M));
    if (hero) {
      for (let i = 0; i < 4; i++) key(k, T4(M, tr(-0.054 + i * 0.036, -0.0635, 0)), 0.026, 0.008, null, 'blackGrain', 0.0012, 0.002);
      k.put('emitGreen', rbox(0.004, 0.004, 0.001, 0.001, 1, 1).at(0.09, 0.062, 0.0006).xf(M));
      k.put('emitRed', rbox(0.004, 0.004, 0.001, 0.001, 1, 1).at(0.082, 0.062, 0.0006).xf(M));
      // side keys, rear mounting plate and cable
      for (let i = 0; i < 3; i++) k.put('blackGrain', rbox(0.004, 0.014, 0.008, 0.0015, 1, 1).at(0.1055, 0.03 - i * 0.02, -0.011).xf(M));
      k.put('steelDark', rbox(0.075, 0.075, 0.006, 0.002, 1, 1).at(0, 0, -0.025).xf(M));
      for (const [x, y] of [[-0.028, -0.028], [0.028, -0.028], [-0.028, 0.028], [0.028, 0.028]]) k.put('zinc', cyl(0.003, 0.002, 6).rx(-Math.PI / 2).at(x, y, -0.028).xf(M));
    }
    const back = new THREE.Vector3(0, -0.01, -0.034).applyMatrix4(M);
    // the arm stands on a plate screwed to the ledge under the blade
    const foot = dashFrame(0.24, 13.2).p;
    arm(k, [[foot[0], foot[1] - 0.004, foot[2] - 0.004], [0.25, 0.8, 0.575], [0.262, 0.85, 0.57], [back.x, back.y, back.z]], 0.0065);
    k.put('blackGrain', rbox(0.05, 0.012, 0.04, 0.004, 1, 2).rx(0.35).at(foot[0], foot[1] - 0.003, foot[2] - 0.002));
    if (hero) k.put('rubber', tube(path([[back.x + 0.03, back.y - 0.02, back.z], [0.3, 0.8, 0.62], [0.27, 0.74, 0.67], [0.24, 0.7, 0.7]], 24), 0.0025, 6));
  }
  // ---- fare display with red seven-segment digits, on the dash top (passenger side of the binnacle)
  {
    const x = 0.4, z = 0.725, y = deckY(x, z);
    const M = T4(tr(x, y + 0.026, z), rotY(Math.PI - 0.22), rotX(-0.12));
    k.put('blackGrain', box(ax(-0.062, 0.062, 2, 0.006, 2), ax(-0.024, 0.024, 1, 0.006, 2), ax(-0.05, 0, 1, 0.006, 2), 0.006).warp((p) => [p[0], p[1] * (1 - 0.25 * sstep(-0.01, -0.05, p[2])), p[2]]).xf(M));
    k.put('blackGloss', prism(rrect(0.112, 0.04, 0.003, 3), -0.001, 0.0008, 0.0004).xf(M));
    k.put(mScreen(), decal(0.1, 0.0375, px(SCR.fare[0], SCR.fare[1], SCR.fare[2], SCR.fare[3])).at(0, 0, 0.001).xf(M));
    k.put('blackGrain', rbox(0.07, 0.006, 0.05, 0.002, 1, 1).at(x, y + 0.002, z + 0.02));
    if (hero) k.put('rubber', tube(path([[x + 0.03, y + 0.02, z + 0.05], [x + 0.06, y + 0.006, z + 0.1], [x + 0.2, y - 0.002, z + 0.2], [x + 0.3, deckY(0.66, 0.9), 0.9]], 24), 0.002, 5));
  }
  // ---- licence display card in a clear holder on the dash top, facing the cabin
  {
    const x = 0.57, z = 0.7, y = deckY(x, z);
    const M = T4(tr(x, y + 0.045, z), rotY(Math.PI - 0.1), rotX(-0.3));
    k.put(mPrint(), decal(0.118, 0.076, prn('licence')).xf(M));
    k.put(mAcrylic(), rbox(0.126, 0.084, 0.004, 0.001, 1, 1).xf(M), undefined, true);
    k.put(mAcrylic(), rbox(0.126, 0.003, 0.05, 0.001, 1, 1).at(0, -0.043, -0.02).xf(M), undefined, true);
    k.put('whitePlastic', decal(0.118, 0.076).ry(Math.PI).at(0, 0, -0.0006).xf(M));
  }
  // ---- contactless reader on a pole behind the console, facing the rear seat, with a pay sticker
  {
    const c: V3 = [0.0, 0.7, -0.535];
    const M = frame(c, [0, 0.45, -1]);
    const body = box(ax(-0.045, 0.045, 2, 0.01, 2), ax(-0.06, 0.06, 2, 0.01, 2), ax(-0.024, 0, 1, 0.008, 2), 0.01);
    k.put(mRugged(), body.xf(M));
    k.put('blackGloss', prism(rrect(0.078, 0.048, 0.004, 3), -0.001, 0.0008, 0.0004).at(0, 0.03, 0).xf(M));
    k.put(mScreen(), decal(0.07, 0.035, px(SCR.reader[0], SCR.reader[1], SCR.reader[2], SCR.reader[3])).at(0, 0.03, 0.001).xf(M));
    k.put(mScreen(), decal(0.05, 0.012, px(SCR.card2[0] + 10, SCR.card2[1] + 54, 236, 52)).at(0, -0.004, 0.0003).xf(M));
    label(k, M, 0, -0.032, 0.036, 'ring', 0.0004); label(k, M, 0, -0.032, 0.018, 'bars', 0.0005);
    arm(k, [[0, 0.5, -0.497], [0, 0.6, -0.53], [0, 0.69, -0.512]], 0.006);
    k.put('blackGrain', rbox(0.05, 0.04, 0.012, 0.004, 1, 1).at(0, 0.5, -0.502));
    k.put(mPrint(), decal(0.06, 0.06, prn('tap')).ry(Math.PI).at(0, 0.415, -0.5012));
  }
  // ---- handheld payment terminal in a cradle on the passenger side of the console bridge
  {
    const c: V3 = [0.122, 0.56, 0.3];
    const M = T4(tr(c[0], c[1], c[2]), rotY(Math.PI + 0.5), rotX(-0.75));
    const body = box(ax(-0.038, 0.038, 2, 0.009, 2), ax(-0.085, 0.085, 4, 0.009, 2), ax(-0.03, 0, 1, 0.008, 2), 0.009).warp((p) => [p[0] * (1 + 0.12 * sstep(0.0, 0.085, p[1])), p[1], p[2] + (p[2] > -0.01 ? 0.012 * sstep(0.02, 0.085, p[1]) : 0)]);
    k.put(mRugged(), body.xf(M));
    const SM = T4(M, tr(0, 0.048, 0.0095), rotX(-0.14));
    k.put('blackGloss', prism(rrect(0.066, 0.052, 0.003, 3), -0.002, 0.0006, 0.0004).xf(SM));
    k.put(mScreen(), decal(0.06, 0.045, px(SCR.term[0], SCR.term[1], SCR.term[2], SCR.term[3])).at(0, 0, 0.0008).xf(SM));
    if (hero) {
      const cols = ['#e7e8ea', '#e7e8ea', '#e7e8ea'];
      for (let r = 0; r < 5; r++) for (let q = 0; q < 3; q++) {
        const last = r === 4;
        const m = last ? cmat('key' + q, () => new THREE.MeshPhysicalMaterial({ color: ['#c63a2c', '#d8b02a', '#2f9a4a'][q], roughness: 0.5 })) : cmat('keyGrey', () => new THREE.MeshPhysicalMaterial({ color: cols[q], roughness: 0.5 }));
        k.put(m, prism(rrect(0.016, 0.0095, 0.002, 2), -0.001, 0.0016, 0.0006).at(-0.02 + q * 0.02, 0.005 - r * 0.0135, 0).xf(M));
      }
      k.put('primerBlack', rbox(0.05, 0.003, 0.004, 0, 1, 1).at(0, -0.0835, -0.012).xf(M));
    }
    // cradle and bracket
    k.put('blackGrain', box(ax(-0.044, 0.044, 1, 0.008, 2), ax(-0.092, -0.03, 1, 0.008, 2), ax(-0.04, 0.004, 1, 0.006, 2), 0.008, 'xXyz').xf(M));
    arm(k, [[0.095, 0.43, 0.33], [0.112, 0.47, 0.335], [0.118, 0.515, 0.335]], 0.006);
  }
  // ---- thermal receipt printer under the terminal arm, with a paper tail
  {
    const c: V3 = [0.2, 0.585, 0.62];
    const M = frame(c, [-0.15, 0.3, -1]);
    k.put(mRugged(), box(ax(-0.05, 0.05, 2, 0.008, 2), ax(-0.036, 0.036, 2, 0.008, 2), ax(-0.09, 0, 2, 0.008, 2), 0.008).xf(M));
    k.put('blackSatin', prism(rrect(0.086, 0.03, 0.004, 3), -0.001, 0.0012, 0.0006).at(0, 0.016, 0).xf(M));
    k.put('primerBlack', rbox(0.064, 0.0022, 0.003, 0, 1, 1).at(0, 0.0, 0.0002).xf(M));
    if (hero) {
      k.put('emitGreen', rbox(0.004, 0.004, 0.001, 0.001, 1, 1).at(0.036, -0.02, 0.0004).xf(M));
      key(k, T4(M, tr(-0.03, -0.02, 0)), 0.016, 0.01, null, 'blackGrain', 0.0012, 0.002);
      k.put('satinMetal', rbox(0.066, 0.0012, 0.004, 0, 1, 1).at(0, 0.0022, 0.002).xf(M));
    }
    const P: V3[] = [];
    const n = k.n(22, 6);
    for (let i = 0; i <= n; i++) { const t = i / n; P.push([0.004 * Math.sin(t * 5), -0.004 * t - 0.11 * t * t, 0.001 + 0.03 * Math.sin(t * 1.8) - 0.012 * t * t]); }
    const rb = ribbon(P, P.map(() => [1, 0, 0] as V3), 0.058, 1).uvFit(prn('receipt'));
    // run the print down the strip: u along the path -> v of the atlas rectangle
    const r = prn('receipt');
    for (let i = 0; i < rb.uv.length; i += 2) { const along = (rb.uv[i] - r[0]) / (r[2] - r[0]), across = (rb.uv[i + 1] - r[1]) / (r[3] - r[1]); rb.uv[i] = r[0] + across * (r[2] - r[0]); rb.uv[i + 1] = r[3] - along * (r[3] - r[1]); }
    k.put(mPrint(), rb.xf(M));
  }
  // ---- driver's phone in a vent-clip mount to the right of the wheel
  {
    const c: V3 = [-0.6, 0.915, 0.49];
    const M = frame(c, toward(c, eye), -0.04);
    k.put('blackGloss', box(ax(-0.037, 0.037, 2, 0.008, hero ? 3 : 2), ax(-0.078, 0.078, 2, 0.008, hero ? 3 : 2), ax(-0.0085, 0, 1, 0.003, 2), 0.008).xf(M));
    k.put(mScreen(), decal(0.068, 0.148, px(SCR.phone[0], SCR.phone[1], SCR.phone[2], SCR.phone[3])).at(0, 0, 0.0003).xf(M));
    if (hero) {
      k.put('satinMetal', bezel(rrect(0.074, 0.156, 0.008, 4), [[-0.0004, -0.008], [-0.0004, -0.001], [0.0004, 0], [0.001, -0.0006]]).xf(M));
      for (const s of [-1, 1]) k.put('blackGrain', box(ax(-0.005, 0.005, 1, 0.003, 1), ax(-0.02, 0.02, 1, 0.003, 1), ax(-0.014, 0.004, 1, 0.003, 1), 0.003).at(s * 0.04, -0.01, 0).xf(M));
      k.put('blackGrain', rbox(0.05, 0.008, 0.02, 0.003, 1, 1).at(0, -0.082, -0.004).xf(M));
      k.put('rubber', tube(path([[0, -0.08, -0.004], [0.004, -0.13, -0.01], [0.03, -0.2, -0.03], [0.05, -0.3, -0.06]], 20).map((p) => { const v = new THREE.Vector3(p[0], p[1], p[2]).applyMatrix4(M); return [v.x, v.y, v.z] as V3; }), 0.0018, 5));
    }
    k.put('blackGrain', rbox(0.06, 0.05, 0.012, 0.004, 1, 1).at(0, 0, -0.015).xf(M));
    const b = new THREE.Vector3(0, 0, -0.022).applyMatrix4(M), v = dashFrame(-0.612, 8.1).p;
    arm(k, [[b.x, b.y, b.z], [-0.61, 0.89, 0.55], [v[0], v[1] + 0.004, v[2] - 0.008]], 0.005);
  }
  // ---- in-car camera pod by the mirror
  {
    const cy = screenIn(0.1, 0.37) + 0.003 - 1.335;
    const M = frame([0.1, 1.318 + cy, 0.345], [0.1, -0.5, -1]);
    k.put('blackSatin', box(ax(-0.03, 0.03, 2, 0.012, 2), ax(-0.018, 0.018, 1, 0.012, 2), ax(-0.03, 0, 1, 0.01, 2), 0.012).xf(M));
    k.put('blackGloss', lathe([[0.0105, 0], [0.0105, 0.002], [0.0085, 0.0034], [0.0, 0.0044]], hero ? 20 : 8).cr(50).rx(Math.PI / 2).at(-0.008, 0, 0).xf(M));
    if (hero) { k.put('satinMetal', lathe([[0.0118, 0], [0.0118, 0.0018], [0.0106, 0.0024]], 20).rx(Math.PI / 2).at(-0.008, 0, 0).xf(M)); k.put('emitRed', cyl(0.0016, 0.0008, 8).rx(Math.PI / 2).at(0.014, 0.006, 0).xf(M)); k.put('primerBlack', rbox(0.006, 0.0014, 0.0006, 0, 1, 1).at(0.014, -0.006, 0.0002).xf(M)); }
    k.put('blackGrain', tube([[0.1, 1.335 + cy, 0.37], [0.1, 1.322 + cy, 0.36]], 0.007, 8));
  }
  // ---- air freshener card hanging from the mirror stalk
  {
    const dy = screenIn(0, 0.342) - 1.338;
    const P = path([[0.004, 1.318 + dy, 0.325], [0.008, 1.27 + dy, 0.318], [0.006, 1.215 + dy, 0.322]], 10);
    k.put('whitePlastic', tube(P, 0.0006, 4, false));
    k.put(mPrint(), decal(0.07, 0.095, prn('fresh')).ry(Math.PI + 0.5).at(0.006, 1.176 + dy, 0.322));
  }
  // ---- tissue box on the parcel shelf
  {
    const M = T4(tr(-0.2, shelfTop(-1.68) + 0.043, -1.68), rotX(Math.atan((shelfTop(-1.73) - shelfTop(-1.63)) / 0.1)), rotY(0.18));
    const w = 0.23, h = 0.075, d = 0.118;
    const side = (g: G, m: THREE.Matrix4, n: keyof typeof PRN) => k.put(mPrint(), g.uvFit(prn(n)).xf(T4(M, m)));
    side(decal(w, d), T4(tr(0, h / 2, 0), rotX(-Math.PI / 2)), 'tissueTop');
    side(decal(w, h), tr(0, 0, d / 2), 'tissueSide'); side(decal(w, h), T4(rotY(Math.PI), tr(0, 0, d / 2)), 'tissueSide');
    side(decal(d, h), T4(rotY(Math.PI / 2), tr(0, 0, w / 2)), 'tissueEnd'); side(decal(d, h), T4(rotY(-Math.PI / 2), tr(0, 0, w / 2)), 'tissueEnd');
    k.put('paper', rbox(w - 0.001, h - 0.001, d - 0.001, 0.0015, 1, 1).xf(M));
    // the tuft
    const tuft = box(ax(-0.05, 0.05, k.n(8, 3), 0.01, 2), ax(0, 0.06, k.n(6, 2), 0.004, 1), ax(-0.004, 0.004, 1, 0.003, 1), 0.004).warp((p) => {
      const t = p[1] / 0.06;
      return [p[0] * (0.55 + 0.6 * t) + 0.008 * Math.sin(p[1] * 90), p[1] * (1 + 0.25 * Math.sin(p[0] * 60)), p[2] + 0.014 * Math.sin(p[0] * 55 + t * 3) * t + 0.01 * t * Math.sin(p[0] * 21)];
    });
    k.put(mTissue(), tuft.at(0, h / 2 - 0.004, 0).xf(M));
  }
  // ---- fare notice card on the back of the front passenger headrest posts
  {
    const M = T4(tr(0.38, 0.86, -0.468), rotX(0.4), rotY(Math.PI));
    k.put(mPrint(), decal(0.19, 0.12, prn('notice')).xf(M));
    k.put(mAcrylic(), rbox(0.196, 0.126, 0.003, 0.001, 1, 1).at(0, 0, 0.001).xf(M), undefined, true);
  }
  // ---- folded microfibre cloth in the console tray
  {
    const cloth = box(ax(-0.05, 0.05, k.n(6, 2), 0.006, 2), ax(0, 0.014, 2, 0.005, 2), ax(-0.035, 0.035, k.n(5, 2), 0.006, 2), 0.006).warp((p) => [p[0], p[1] + 0.002 * Math.sin(p[0] * 70) * Math.sin(p[2] * 60) + (p[1] > 0.006 ? 0.002 * Math.sin(p[0] * 31 + 1) : 0), p[2]]);
    for (let i = 0; i < cloth.uv.length; i += 2) { cloth.uv[i] = cloth.uv[i] * 4 + 0.5; cloth.uv[i + 1] = cloth.uv[i + 1] * 4 + 0.5; }
    k.put(mPrint(), cloth.uvFit(prn('cloth')).ry(0.2).at(0.0, 0.431, 0.375));
  }
}

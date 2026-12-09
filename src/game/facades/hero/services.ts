import * as THREE from 'three';
import type { Bufs, HeroExtra, HeroLight } from './build';
import { Buf, M, type V3, hash, mulc, paint } from './geo';
import { type DecalName, decalUV } from './materials';
import type { Fixture, HeroLod, HeroUnit } from './types';
import { entablatureProfile, bayX } from './upper';

// Services and street life: what is fixed to the building and what stands in its walkway. Each kind of
// fixture is one small builder; a unit lists where its fixtures are. Stains that belong to a fixture
// (rust under a bracket, the drip fan under a condenser) are placed with it as decals.

/** a stain decal on a wall facing +z (or turned by `yaw`), hanging down from (x, yTop) */
export function decal(B: Bufs, name: DecalName, x: number, yTop: number, z: number, w: number, h: number, yaw = 0, alpha = 1) {
  const [u0, v0, u1, v1] = decalUV(name);
  const d = B.decal;
  d.c = [1, 1, 1];
  d.w = [alpha, 0, 0, 0];
  d.push(M.T(x, yTop, z).multiply(M.RY(yaw)));
  d.quad([-w / 2, -h, 0.003], [w / 2, -h, 0.003], [w / 2, 0, 0.003], [-w / 2, 0, 0.003], [[u0, v0], [u1, v0], [u1, v1], [u0, v1]]);
  d.pop();
}

function floodlight(B: Bufs, f: Fixture, lod: HeroLod, lights: HeroLight[]) {
  const m = B.metal, [x, y, z] = f.at, arm = f.a ?? 0.9;
  m.c = paint('#2b2d2f');
  m.w = [0.1, 0.25, 0, 0.5];
  // wall plate, arm, knuckle
  m.box(x - 0.06, y - 0.07, z - 0.2, x + 0.06, y + 0.07, z - 0.19 + 0.012, 'z-');
  m.tube([[x, y, z - 0.19], [x, y, z + arm * 0.55], [x, y + 0.12, z + arm]], 0.017, lod === 0 ? 8 : 5);
  // head (photograph): a cast trough that tapers to the back, a gear box behind it, a flat visor over the
  // glass, held in a U-shaped yoke on the end of the arm; tilted back to wash the front
  m.push(M.T(x, y + 0.2, z + arm).multiply(M.RX(-2.2)));
  {
    const fw = 0.23, fh = 0.1, bw = 0.15, bh = 0.06, zf = 0.06, zb = -0.11;
    const F: V3[] = [[-fw, -fh, zf], [fw, -fh, zf], [fw, fh, zf], [-fw, fh, zf]], K: V3[] = [[-bw, -bh, zb], [bw, -bh, zb], [bw, bh, zb], [-bw, bh, zb]];
    for (let k = 0; k < 4; k++) m.quad(F[k], K[k], K[(k + 1) % 4], F[(k + 1) % 4]); // tapered sides
    m.quad(K[1], K[0], K[3], K[2]); // back
    // gear box and cable gland behind
    m.box(-0.09, -0.045, zb - 0.07, 0.09, 0.045, zb, 'z+');
    if (lod === 0) {
      // cooling fins across the back taper
      for (let k = -3; k <= 3; k++) m.box(k * 0.05 - 0.003, bh - 0.004, zb, k * 0.05 + 0.003, fh + 0.012, zf - 0.02, 'y-');
      // yoke: two cheeks and the bar between them under the body
      for (const sx of [-1, 1]) m.box(sx * (fw + 0.012) - 0.004, -fh - 0.03, -0.02, sx * (fw + 0.012) + 0.004, 0.02, 0.02);
      m.box(-fw - 0.016, -fh - 0.036, -0.02, fw + 0.016, -fh - 0.028, 0.02);
    }
    // bezel round the glass and the visor over it
    m.box(-fw - 0.008, -fh - 0.008, zf, fw + 0.008, fh + 0.008, zf + 0.014, 'z-z+');
    m.box(-fw - 0.008, fh + 0.004, zf, fw + 0.008, fh + 0.01, zf + 0.13);
  }
  m.pop();
  B.glow.c = [1, 0.93, 0.78];
  B.glow.w = [7, 0.03, 0, 0];
  B.glow.push(M.T(x, y + 0.2, z + arm).multiply(M.RX(-2.2)));
  B.glow.quad([-0.225, -0.095, 0.066], [0.225, -0.095, 0.066], [0.225, 0.095, 0.066], [-0.225, 0.095, 0.066]);
  B.glow.pop();
  B.glow.w = [0, 0, 0, 0];
  m.w = [0, 0, 0, 0];
  decal(B, 'rust', x, y - 0.02, z - 0.19, 0.16, 0.6);
  lights.push({ x, y: y + 1.2, z: z + arm * 0.8, color: '#ffe2b0', power: 2.2, range: 9 });
}

function junctionBox(B: Bufs, f: Fixture, lod: HeroLod) {
  const m = B.metal, [x, y, z] = f.at, w = f.a ?? 0.35, h = f.b ?? 0.33;
  m.c = paint('#aeb4b6');
  m.w = [0.15, 0.15, 0, 0.5];
  m.box(x - w / 2, y, z, x + w / 2, y + h, z + 0.14);
  m.c = paint('#9ea4a6');
  m.box(x - w / 2 - 0.008, y - 0.008, z + 0.14, x + w / 2 + 0.008, y + h + 0.008, z + 0.152);
  if (lod === 0) {
    m.c = paint('#3a3a3a');
    m.box(x + w / 2 - 0.07, y + h / 2 - 0.02, z + 0.152, x + w / 2 - 0.04, y + h / 2 + 0.02, z + 0.162);
    m.c = paint('#d8d43a');
    m.box(x - 0.05, y + h - 0.09, z + 0.152, x + 0.05, y + h - 0.04, z + 0.1535, 'z-');
  }
  m.c = paint('#8d9092');
  m.tube([[x - 0.08, y, z + 0.07], [x - 0.08, y - 0.5, z + 0.07]], 0.012, 6);
  m.tube([[x + 0.08, y, z + 0.07], [x + 0.08, y - 0.2, z + 0.07], [x + 0.4, y - 0.22, z + 0.05]], 0.01, 6);
  m.w = [0, 0, 0, 0];
  decal(B, 'rust', x - 0.1, y + 0.02, z - 0.001, 0.2, 0.55, 0, 0.8);
}

function antenna(B: Bufs, f: Fixture, lod: HeroLod) {
  const m = B.metal, [x, y, z] = f.at;
  m.c = paint('#c9ccce');
  m.tube([[x, y - 0.5, z - 0.18], [x, y - 0.5, z], [x, y, z]], 0.02, 6);
  m.c = paint('#d9dbdc');
  m.box(x - 0.17, y, z - 0.09, x + 0.17, y + 0.09, z + 0.14);
  m.c = paint('#8f9496');
  m.box(x - 0.15, y - 0.012, z - 0.07, x + 0.15, y, z + 0.12);
  m.c = paint('#e6e6e4');
  for (const dx of [-0.12, 0.12]) m.tube([[x + dx, y + 0.09, z + 0.1], [x + dx, y + 0.45, z + 0.1]], 0.007, lod === 0 ? 6 : 4, true);
}

function condenser(B: Bufs, f: Fixture, lod: HeroLod) {
  const m = B.metal, [x, y, z] = f.at;
  const w = 0.78, h = 0.54, d = 0.29;
  // angle-iron shelf brackets
  m.c = paint('#77797a');
  m.w = [0.2, 0.2, 0, 0.8];
  for (const dx of [-0.28, 0.28]) {
    m.box(x + dx - 0.02, y - 0.03, z - 0.04, x + dx + 0.02, y, z + d + 0.08);
    m.box(x + dx - 0.02, y - 0.32, z - 0.04, x + dx + 0.02, y, z - 0.01);
    m.tube([[x + dx, y - 0.3, z - 0.02], [x + dx, y - 0.02, z + d + 0.04]], 0.012, 4);
  }
  // casing
  m.c = paint('#d9d8d0');
  m.w = [0.25, 0.2, 0, 0.55];
  m.box(x - w / 2, y + 0.02, z, x + w / 2, y + 0.02 + h, z + d);
  // feet
  m.c = paint('#5c5c5a');
  for (const dx of [-0.3, 0.3]) m.box(x + dx - 0.04, y, z + 0.02, x + dx + 0.04, y + 0.02, z + d - 0.02);
  // fan grille: a dark recess, a ring and radial wires, the hub
  const fx = x - 0.1, fy = y + 0.02 + h / 2, fz = z + d;
  B.interior.c = [0.02, 0.02, 0.022];
  B.interior.ring(fx, fy, fz + 0.001, 0, 0.21, 0, Math.PI * 2, 20);
  m.c = paint('#c9c8c0');
  if (lod <= 1) {
    for (const r of [0.21, 0.15, 0.09]) m.arcMould([[-0.004, 0], [-0.004, 0.008], [0.004, 0.008], [0.004, 0]], fx, fy, r, 0, Math.PI * 2, fz + 0.002, lod === 0 ? 24 : 12);
    for (let k = 0; k < (lod === 0 ? 16 : 8); k++) {
      m.push(M.T(fx, fy, fz + 0.002).multiply(M.RZ((k / (lod === 0 ? 16 : 8)) * Math.PI * 2)));
      m.box(0.03, -0.0025, 0, 0.21, 0.0025, 0.006, 'z-');
      m.pop();
    }
    m.ring(fx, fy, fz + 0.012, 0, 0.035, 0, Math.PI * 2, 10);
    // side louvres and the service cover
    for (let k = 0; k < 8; k++) m.box(x + w / 2 - 0.2, y + 0.1 + k * 0.05, fz, x + w / 2 - 0.04, y + 0.12 + k * 0.05, fz + 0.006, 'z-');
  }
  // refrigerant pipes in grey lagging and the drain hose, back through the wall
  m.c = paint('#b8b5aa');
  m.w = [0.1, 0.3, 0, 0.7];
  m.tube([[x + w / 2, y + 0.22, z + 0.1], [x + w / 2 + 0.1, y + 0.22, z + 0.1], [x + w / 2 + 0.14, y + 0.3, z + 0.02], [x + w / 2 + 0.14, y + 0.42, z - 0.03]], 0.022, 6);
  m.c = paint('#d9d6cc');
  m.tube([[x + w / 2 - 0.05, y + 0.06, z + 0.03], [x + w / 2 + 0.05, y, z + 0.03], [x + w / 2 + 0.08, y - 0.45, z + 0.0], [x + w / 2 + 0.08, y - 0.62, z - 0.02]], 0.009, 5);
  m.w = [0, 0, 0, 0];
  decal(B, 'acDrip', x + w / 2 + 0.08, y - 0.55, z - 0.045, 0.4, 1.3, 0, 0.6);
  decal(B, 'rust', x - 0.28, y - 0.28, z - 0.045, 0.14, 0.5, 0, 0.9);
  decal(B, 'rust', x + 0.28, y - 0.28, z - 0.045, 0.14, 0.5, 0, 0.9);
}

function conduit(B: Bufs, f: Fixture, lod: HeroLod) {
  const m = B.metal, a = f.at, b = f.to ?? [a[0] + 1, a[1], a[2]];
  m.c = paint('#e8e6de');
  m.w = [0, 0.3, 0, 0.5];
  for (const dy of [0, 0.035, 0.07]) m.tube([[a[0], a[1] + dy, a[2] + 0.012], [b[0], b[1] + dy, b[2] + 0.012]], 0.0105, lod === 0 ? 6 : 4);
  if (lod <= 1) {
    m.c = paint('#c9c7bf');
    const L = Math.hypot(b[0] - a[0], b[1] - a[1]);
    for (let s = 0.2; s < L; s += 0.55) m.box(a[0] + ((b[0] - a[0]) * s) / L - 0.012, a[1] - 0.016, a[2], a[0] + ((b[0] - a[0]) * s) / L + 0.012, a[1] + 0.086, a[2] + 0.026, 'z-');
  }
  m.w = [0, 0, 0, 0];
}

function dbBox(B: Bufs, f: Fixture, lod: HeroLod) {
  const m = B.metal, [x, y, z] = f.at;
  m.c = paint('#b9bcb8');
  m.w = [0.1, 0.2, 0, 0.6];
  m.box(x - 0.2, y - 0.28, z, x + 0.2, y + 0.28, z + 0.11);
  m.c = paint('#a9aca8');
  m.box(x - 0.19, y - 0.27, z + 0.11, x + 0.19, y + 0.27, z + 0.118, 'z-');
  if (lod === 0) {
    m.c = paint('#2a2a2a');
    m.box(x + 0.14, y - 0.02, z + 0.118, x + 0.165, y + 0.02, z + 0.128);
    m.c = paint('#e2c21f');
    m.prism([[x - 0.05, y + 0.1], [x + 0.05, y + 0.1], [x, y + 0.19]], z + 0.118, z + 0.1195);
  }
  m.c = paint('#e8e6de');
  m.tube([[x, y + 0.28, z + 0.05], [x, y + 1.36, z + 0.05]], 0.0125, 6);
  m.w = [0, 0, 0, 0];
}

function meter(B: Bufs, f: Fixture) {
  const m = B.metal, [x, y, z] = f.at;
  m.c = paint('#55585a');
  m.box(x - 0.09, y - 0.12, z, x + 0.09, y + 0.12, z + 0.1);
  B.glass.quad([x - 0.065, y - 0.02, z + 0.101], [x + 0.065, y - 0.02, z + 0.101], [x + 0.065, y + 0.09, z + 0.101], [x - 0.065, y + 0.09, z + 0.101]);
  m.c = paint('#d8d6cc');
  m.box(x - 0.06, y - 0.015, z + 0.085, x + 0.06, y + 0.085, z + 0.1, 'z-');
}

function cctv(B: Bufs, f: Fixture, lod: HeroLod) {
  const m = B.metal, [x, y, z] = f.at;
  m.c = paint('#e9e9e6');
  m.push(M.T(x, y, z).multiply(M.RX(Math.PI)));
  m.lathe([[0.06, 0], [0.06, 0.03], [0.055, 0.035]], lod === 0 ? 14 : 8, Math.PI * 2, 0, false, true);
  m.c = paint('#1b1c1e');
  m.lathe([[0.052, 0.035], [0.05, 0.055], [0.04, 0.075], [0.024, 0.088], [0, 0.092]], lod === 0 ? 14 : 8);
  m.pop();
}

function mailSlot(B: Bufs, f: Fixture) {
  const m = B.metal, [x, y, z] = f.at;
  m.c = paint('#8a6f33');
  m.box(x - 0.14, y - 0.045, z, x + 0.14, y + 0.045, z + 0.006, 'z-');
  m.c = paint('#6d5626');
  m.box(x - 0.115, y - 0.018, z + 0.006, x + 0.115, y + 0.022, z + 0.011, 'z-');
  B.interior.c = [0.02, 0.02, 0.02];
  B.interior.quad([x - 0.11, y - 0.022, z + 0.0065], [x + 0.11, y - 0.022, z + 0.0065], [x + 0.11, y - 0.018, z + 0.0065], [x - 0.11, y - 0.018, z + 0.0065]);
  decal(B, 'runShort', x, y - 0.04, z - 0.001, 0.2, 0.3, 0, 0.6);
}

function tubeLight(B: Bufs, f: Fixture, lights: HeroLight[]) {
  const m = B.metal, [x, y, z] = f.at, L = f.a ?? 1.2;
  m.c = paint('#deddd6');
  m.box(x - L / 2 - 0.02, y + 0.03, z - 0.03, x + L / 2 + 0.02, y + 0.07, z + 0.03);
  m.box(x - L / 2 - 0.02, y, z - 0.015, x - L / 2, y + 0.03, z + 0.015);
  m.box(x + L / 2, y, z - 0.015, x + L / 2 + 0.02, y + 0.03, z + 0.015);
  B.glow.c = [0.95, 0.98, 1];
  B.glow.w = [6, 1.4, 0, 0];
  B.glow.tube([[x - L / 2, y + 0.012, z], [x + L / 2, y + 0.012, z]], 0.013, 8, true);
  B.glow.w = [0, 0, 0, 0];
  lights.push({ x, y: y - 0.1, z, color: '#f1f5ff', power: 0.7, range: 6 });
}

/** a small shrine to the earth god at the foot of the shopfront: red box, gold tablet, joss pot, two lamps, oranges */
function altar(B: Bufs, f: Fixture, lod: HeroLod, lights: HeroLight[]) {
  const t = B.timber, [x, y, z] = f.at;
  const red = paint('#a81d16'), gold = paint('#c9a23a');
  t.c = red;
  t.w = [0, 0.1, 0, 0.35];
  t.box(x - 0.21, y, z, x + 0.21, y + 0.04, z + 0.3);
  t.box(x - 0.21, y + 0.04, z, x - 0.19, y + 0.44, z + 0.26);
  t.box(x + 0.19, y + 0.04, z, x + 0.21, y + 0.44, z + 0.26);
  t.box(x - 0.21, y + 0.04, z, x + 0.21, y + 0.44, z + 0.02);
  t.box(x - 0.24, y + 0.44, z - 0.01, x + 0.24, y + 0.47, z + 0.3);
  t.c = gold;
  t.box(x - 0.24, y + 0.47, z + 0.27, x + 0.24, y + 0.5, z + 0.3);
  // tablet
  t.box(x - 0.09, y + 0.07, z + 0.02, x + 0.09, y + 0.4, z + 0.032, 'z-');
  t.c = mulc(red, 0.8);
  t.box(x - 0.07, y + 0.09, z + 0.032, x + 0.07, y + 0.38, z + 0.036, 'z-');
  if (lod <= 1) {
    // joss pot with ash and three sticks
    const m = B.metal;
    m.c = paint('#9a7b34');
    m.push(M.T(x, y + 0.04, z + 0.17));
    m.lathe([[0.03, 0], [0.05, 0.02], [0.055, 0.06], [0.05, 0.075], [0.045, 0.07], [0, 0.068]], 10);
    m.pop();
    t.c = paint('#7a2a20');
    for (const [dx, dz, lean] of [[-0.012, 0, -0.08], [0.012, 0.004, 0.07], [0, -0.01, 0.01]]) t.tube([[x + dx, y + 0.11, z + 0.17 + dz], [x + dx + lean * 0.25, y + 0.3, z + 0.17 + dz]], 0.0018, 3);
    // oranges on a saucer, a cup of tea
    m.c = paint('#e9e6dc');
    m.push(M.T(x - 0.12, y + 0.04, z + 0.2)); m.lathe([[0, 0], [0.05, 0.004], [0.055, 0.012]], 10); m.pop();
    t.c = paint('#e07a18');
    for (const [dx, dz, dy] of [[-0.14, 0.19, 0], [-0.1, 0.19, 0], [-0.12, 0.225, 0], [-0.12, 0.2, 0.04]]) {
      t.push(M.T(x + dx, y + 0.045 + dy, z + dz)); t.lathe([[0, 0], [0.017, 0.006], [0.024, 0.022], [0.018, 0.04], [0, 0.045]], 7); t.pop();
    }
    m.c = paint('#f1efe6');
    m.push(M.T(x + 0.12, y + 0.04, z + 0.2)); m.lathe([[0.012, 0], [0.02, 0.03], [0.021, 0.035]], 8); m.pop();
  }
  // two red electric candle lamps
  for (const dx of [-0.15, 0.15]) {
    t.c = red;
    t.push(M.T(x + dx, y + 0.04, z + 0.08)); t.lathe([[0.018, 0], [0.012, 0.01], [0.008, 0.1]], 6); t.pop();
    B.glow.c = [1, 0.25, 0.08];
    B.glow.w = [5, 2.5, 0, 0];
    B.glow.push(M.T(x + dx, y + 0.14, z + 0.08)); B.glow.lathe([[0.006, 0], [0.011, 0.012], [0.008, 0.03], [0, 0.04]], 6); B.glow.pop();
    B.glow.w = [0, 0, 0, 0];
  }
  t.w = [0, 0, 0, 0];
  lights.push({ x, y: y + 0.3, z: z + 0.25, color: '#ff4a1c', power: 0.06, range: 1.6 });
}

/** a plastic stool, the kind every walkway has */
function stool(B: Bufs, f: Fixture, lod: HeroLod) {
  const m = B.metal, [x, y, z] = f.at;
  m.c = paint('#b3261e');
  m.w = [0, 0.15, 0, 0.3];
  m.push(M.T(x, y, z).multiply(M.RY(f.a ?? 0)));
  m.lathe([[0.15, 0], [0.146, 0.02], [0.118, 0.4], [0.135, 0.425], [0.135, 0.445], [0.05, 0.45], [0.04, 0.436], [0, 0.436]], lod === 0 ? 14 : 8);
  m.pop();
  m.w = [0, 0, 0, 0];
}

/** an old roadster bicycle on its stand: frame, forks, bars, saddle, mudguards, carrier, chain case */
function bicycle(B: Bufs, f: Fixture, lod: HeroLod) {
  const m = B.metal, [x, y, z] = f.at;
  m.push(M.T(x, y, z).multiply(M.RY(f.a ?? 0)).multiply(M.RZ(-0.1)));
  const R = 0.34, wb = 1.1, S = lod === 0 ? 8 : 5;
  const wheel = (cx: number) => {
    const N = lod === 0 ? 28 : 14;
    const circ = (r: number): V3[] => Array.from({ length: N + 1 }, (_, k) => [cx + Math.cos((k / N) * Math.PI * 2) * r, R + Math.sin((k / N) * Math.PI * 2) * r, 0] as V3);
    m.c = paint('#1a1a1b');
    m.tube(circ(R - 0.017), 0.019, lod === 0 ? 6 : 4);
    m.c = paint('#9a9c9c');
    m.tube(circ(R - 0.04), 0.008, 4);
    if (lod <= 1) {
      const ns = lod === 0 ? 20 : 8;
      for (let k = 0; k < ns; k++) {
        const a = (k / ns) * Math.PI * 2, o = k % 2 ? 0.025 : -0.025;
        m.tube([[cx + Math.cos(a + 0.5) * 0.02, R + Math.sin(a + 0.5) * 0.02, o], [cx + Math.cos(a) * (R - 0.045), R + Math.sin(a) * (R - 0.045), 0]], 0.0012, 3);
      }
    }
    m.push(M.T(cx, R, -0.04).multiply(M.RX(Math.PI / 2)));
    m.lathe([[0.016, 0], [0.016, 0.08]], 6, Math.PI * 2, 0, true, true);
    m.pop();
    // mudguard over the top half
    m.c = paint('#1d2a22');
    const g: V3[] = Array.from({ length: 9 }, (_, k) => { const a = 0.15 + (k / 8) * (Math.PI * 0.95); return [cx + Math.cos(a) * (R + 0.02) * (cx > 0.5 ? 1 : -1) * -1, R + Math.sin(a) * (R + 0.02), 0] as V3; });
    m.tube(g, 0.022, 4);
  };
  wheel(0);
  wheel(wb);
  // frame (seat tube, top tube, down tube, stays, fork, head)
  const bb: V3 = [0.42, 0.29, 0], seat: V3 = [0.3, 0.84, 0], head: V3 = [0.86, 0.86, 0], headLo: V3 = [0.9, 0.7, 0];
  m.c = paint('#1d2a22');
  m.w = [0.1, 0.15, 0, 0.7];
  m.tube([bb, seat], 0.014, S);
  m.tube([seat, head], 0.013, S);
  m.tube([bb, headLo], 0.015, S);
  m.tube([head, headLo, [0.94, 0.6, 0]], 0.017, S);
  for (const o of [-0.045, 0.045]) {
    m.tube([bb, [0, R, o]], 0.009, 4);
    m.tube([seat, [0, R, o]], 0.008, 4);
    m.tube([[0.94, 0.62, o * 0.8], [1.02, 0.5, o], [wb, R, o]], 0.01, 4);
  }
  // bars, stem, grips
  m.c = paint('#a9abab');
  m.tube([head, [0.84, 0.98, 0]], 0.011, S);
  m.tube([[0.72, 1.0, -0.26], [0.82, 0.99, -0.2], [0.84, 0.98, 0], [0.82, 0.99, 0.2], [0.72, 1.0, 0.26]], 0.0105, S);
  m.c = paint('#1b1b1b');
  for (const s of [-1, 1]) m.tube([[0.72, 1.0, s * 0.26], [0.63, 1.0, s * 0.27]], 0.015, S, true);
  // saddle on its post, springs
  m.c = paint('#a9abab');
  m.tube([seat, [0.28, 0.93, 0]], 0.011, S);
  m.c = paint('#3a2a1f');
  m.push(M.T(0.26, 0.95, 0));
  m.prism([[-0.12, 0], [0.14, 0.01], [0.15, 0.03], [-0.1, 0.06], [-0.13, 0.04]], -0.075, 0.075, true);
  m.pop();
  // carrier over the rear wheel with a basket crate
  m.c = paint('#2a2c2c');
  for (const o of [-0.07, 0.07]) m.tube([[0.22, 0.74, o], [-0.2, 0.74, o], [-0.02, R, o * 0.7]], 0.006, 4);
  m.box(-0.2, 0.735, -0.07, 0.22, 0.745, 0.07);
  // chain case, crank and pedals, stand
  m.c = paint('#1d2a22');
  m.push(M.T(0, 0, 0.055));
  m.prism([[0.0, 0.3], [0.42, 0.2], [0.5, 0.26], [0.5, 0.33], [0.42, 0.39], [0.0, 0.38]], 0, 0.012, true);
  m.pop();
  m.c = paint('#8e9090');
  m.tube([[0.42, 0.29, -0.08], [0.42, 0.29, 0.08]], 0.012, 6);
  m.tube([[0.42, 0.29, 0.08], [0.5, 0.14, 0.09]], 0.007, 4);
  m.tube([[0.42, 0.29, -0.08], [0.34, 0.44, -0.09]], 0.007, 4);
  m.c = paint('#1b1b1b');
  m.box(0.46, 0.125, 0.09, 0.54, 0.145, 0.18);
  m.box(0.3, 0.43, -0.18, 0.38, 0.45, -0.09);
  m.c = paint('#3b3d3d');
  m.tube([[0.02, R - 0.02, 0.05], [0.12, 0.0, 0.16]], 0.008, 4);
  m.tube([[0.02, R - 0.02, -0.05], [0.12, 0.0, -0.16]], 0.008, 4);
  // lamp and bell
  m.c = paint('#b9bbbb');
  m.push(M.T(0.95, 0.76, 0).multiply(M.RZ(-Math.PI / 2)));
  m.lathe([[0.012, 0], [0.035, 0.04], [0.038, 0.06]], 8, Math.PI * 2, 0, true);
  m.pop();
  m.w = [0, 0, 0, 0];
  m.pop();
}

/** a sagging cable strung between two points (festoon lights, a telecom drop) */
function cable(B: Bufs, f: Fixture, lod: HeroLod) {
  const a = f.at, b = f.to!;
  const n = lod === 0 ? 16 : 6, pts: V3[] = [];
  const L = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    const sag = Math.sin(t * Math.PI) * L * 0.035, flat = Math.hypot(b[0] - a[0], b[2] - a[2]) / L; // a hanging run bellies sideways, not down
    pts.push([a[0] + (b[0] - a[0]) * t + sag * (1 - flat) * 0.25, a[1] + (b[1] - a[1]) * t - sag * flat, a[2] + (b[2] - a[2]) * t]);
  }
  B.metal.c = paint(f.text ?? '#4a4a4c');
  B.metal.tube(pts, f.a ?? 0.0028, 4);
}

/** a bundle of cables clipped along a wall from `at` to `to` (same height): each cable sags between the saddles in its own way, some leave the run early */
function cableBundle(B: Bufs, f: Fixture, lod: HeroLod, seed: number) {
  const a = f.at, b = f.to!, n = Math.round(f.a ?? 5), m = B.metal;
  const L = Math.hypot(b[0] - a[0], b[2] - a[2]), dx = (b[0] - a[0]) / L, dz = (b[2] - a[2]) / L;
  const clips = Math.max(2, Math.round(L / 0.55));
  const cols = ['#d9d7d2', '#cfcdc8', '#e4e2dc', '#2c2c2d', '#bdbbb6', '#8d8f92', '#d6d1c4'];
  for (let c = 0; c < n; c++) {
    const r = 0.0035 + hash(seed + c * 3.1) * 0.003;
    const y0 = a[1] - c * 0.0085 + (hash(seed + c * 7.7) - 0.5) * 0.004;
    const end = c > 2 && hash(seed + c * 5.3) < 0.4 ? 0.45 + hash(seed + c) * 0.4 : 1; // a later cable that stops at its fitting
    const pts: V3[] = [];
    const steps = lod === 0 ? 5 : 2;
    for (let k = 0; k < clips; k++) {
      const sag = 0.006 + hash(seed + c * 11.3 + k * 2.9) * 0.022;
      for (let i = 0; i < steps; i++) {
        const t = (k + i / steps) / clips;
        if (t > end) break;
        const s = Math.sin((i / steps) * Math.PI);
        pts.push([a[0] + dx * L * t, y0 - sag * s, a[2] + dz * L * t + r + 0.002 + s * 0.004 * (c % 2)]);
      }
    }
    if (end === 1) pts.push([b[0], y0, b[2] + r + 0.002]);
    else { const q = pts[pts.length - 1]; pts.push([q[0] + dx * 0.02, q[1] - 0.05, q[2]], [q[0] + dx * 0.02, q[1] - 0.12 - hash(seed + c * 2.2) * 0.2, q[2]]); }
    m.c = paint(cols[Math.floor(hash(seed + c * 9.1) * cols.length)]);
    m.w = [0.05, 0.35, 0, 0.4];
    if (pts.length > 1) m.tube(pts, r, lod === 0 ? 5 : 3);
  }
  // saddles
  if (lod <= 1) {
    m.c = paint('#8f9194');
    const hgt = n * 0.0085 + 0.012;
    for (let k = 0; k <= clips; k++) {
      const t = k / clips, x = a[0] + dx * L * t, z = a[2] + dz * L * t;
      m.box(x - 0.006, a[1] - hgt + 0.008, z, x + 0.006, a[1] + 0.008, z + 0.016, 'z-');
    }
  }
  m.w = [0, 0, 0, 0];
  // the dust line that gathers on top of the run and washes down under it
  for (let k = 0; k < clips; k += 2) decal(B, 'runShort', a[0] + dx * L * ((k + 0.5) / clips), a[1] - n * 0.0085, a[2] + 0.001, 0.3, 0.16 + hash(seed + k) * 0.14, 0, 0.35);
}

export function buildServices(B: Bufs, u: HeroUnit, lod: HeroLod, lights: HeroLight[], extra: HeroExtra[]) {
  if (lod >= 3) return;
  for (const f of u.fixtures) {
    if (lod === 2 && !['floodlight', 'ac-condenser', 'junction-box', 'bicycle', 'altar', 'tube-light'].includes(f.kind)) continue;
    switch (f.kind) {
      case 'floodlight': floodlight(B, f, lod, lights); break;
      case 'junction-box': junctionBox(B, f, lod); break;
      case 'antenna': antenna(B, f, lod); break;
      case 'ac-condenser': condenser(B, f, lod); break;
      case 'conduit': conduit(B, f, lod); break;
      case 'db-box': dbBox(B, f, lod); break;
      case 'meter': meter(B, f); break;
      case 'cctv': cctv(B, f, lod); break;
      case 'mail-slot': mailSlot(B, f); break;
      case 'tube-light': tubeLight(B, f, lights); break;
      case 'altar': altar(B, f, lod, lights); break;
      case 'stool': stool(B, f, lod); break;
      case 'bicycle': bicycle(B, f, lod); break;
      case 'cable': cable(B, f, lod); break;
      case 'cable-bundle': if (lod <= 1) cableBundle(B, f, lod, u.seed * 3.7 + f.at[0] * 5.1); break;
      default: break; // lantern, plant and the signs are separate objects (dress.ts)
    }
  }
  if (lod <= 1) placeStains(B, u);
  void extra; void THREE; void Buf;
}

/** stains that belong to the building itself: where water leaves ledges, where damp rises, where paint has let go */
function placeStains(B: Bufs, u: HeroUnit) {
  const hw = u.width / 2, E = entablatureProfile(u), e = u.entablature;
  const s2 = u.storeys[1];
  let k = 0;
  const r = () => hash(u.seed * 13.7 + k++ * 3.31);
  // under the ends of the corona and wherever its drip is broken: long dark runs down the first storey
  for (const x of [-hw + 0.45, -0.6, 0.62, hw - 0.5]) decal(B, 'runLong', x + (r() - 0.5) * 0.2, e.y - 0.02, 0, 0.3 + r() * 0.2, 1.3 + r() * 0.9, 0, 0.55 + r() * 0.3);
  // under each second-storey opening's threshold, at both ends
  for (let i = 0; i < u.bays; i++)
    for (const sx of [-1, 1]) decal(B, r() < 0.5 ? 'runShort' : 'runLong', bayX(u, i) + sx * (s2.openW / 2 + 0.02), e.y + E.top - 0.04, E.prof[E.prof.length - 3][0] * 0 + 0.001, 0.16 + r() * 0.1, 0.25 + r() * 0.2, 0, 0.5);
  // under the top cornice
  for (let x = -hw + 0.5; x < hw - 0.3; x += 0.9 + r() * 0.5) decal(B, 'runLong', x, u.roof.eave - 0.52, 0, 0.22 + r() * 0.2, 0.9 + r() * 1.2, 0, 0.35 + r() * 0.3);
  // rising damp on the piers and the shopfront wall: salts, then paint letting go above them
  const pz = u.ffw.pierOut, zs = -u.ffw.depth;
  for (const sx of [-1, 1]) {
    decal(B, 'salt', sx * hw, u.ffw.floor + 0.75, pz, 0.42, 0.5, 0, 0.8);
    decal(B, 'splash', sx * hw, u.ffw.floor + 0.42, pz, 0.44, 0.42, 0, 0.9);
    decal(B, 'salt', sx * (u.shopfront.openW / 2 + 0.3), u.ffw.floor + 0.7, zs, 0.4, 0.55, 0, 0.7);
    decal(B, 'splash', sx * (u.shopfront.openW / 2 + 0.3), u.ffw.floor + 0.4, zs, 0.5, 0.4, 0, 0.8);
  }
  decal(B, 'patch', hw - 0.9, u.storeys[0].y0 + 2.75, 0, 0.3, 0.22, 0, 0.8);
  // rust from the downpipe's stand-off brackets (iron straps under white paint), each a thin run down the pilaster
  if ((u.party ?? [true, true])[0]) {
    const px = -hw + 0.2;
    for (const y of [u.roof.eave - 1.3, e.y + 1.6, e.y - 1.0, e.y - 2.2, 2.4, 1.2]) {
      decal(B, 'rust', px - 0.07, y + 0.08, 0.001, 0.07 + r() * 0.03, 0.3 + r() * 0.35, 0, 0.5 + r() * 0.4);
      decal(B, 'rust', px + 0.07, y + 0.08, 0.001, 0.06 + r() * 0.03, 0.22 + r() * 0.3, 0, 0.4 + r() * 0.4);
    }
  }
  // rust weeping from the shutter pintles in each reveal: on the wall face just outside the opening, at hinge height
  for (let si = 0; si < u.storeys.length; si++) {
    const s = u.storeys[si];
    for (let i = 0; i < u.bays; i++)
      for (const sx of [-1, 1]) {
        if (r() < 0.45) continue;
        const hy = s.y0 + s.sill + s.openH * (r() < 0.5 ? 0.2 : 0.82);
        decal(B, 'rust', bayX(u, i) + sx * (s.openW / 2 + 0.035), hy, 0.001, 0.05, 0.16 + r() * 0.2, 0, 0.35 + r() * 0.3);
      }
  }
  // soot and grime in the lee of the string course where no rain washes: short dark runs between the modillions
  for (let x = -hw + 0.7; x < hw - 0.6; x += 0.5 + r() * 0.7) decal(B, 'runShort', x, e.y + 0.01, 0.001, 0.2 + r() * 0.25, 0.35 + r() * 0.5, 0, 0.3 + r() * 0.3);
  // repairs: squared patches of new render, not yet painted in, where a fixing was moved or a crack was cut out
  decal(B, 'patch', -hw + 0.95, u.storeys[1].y0 + 1.3, 0.001, 0.26, 0.34, 0, 0.7);
  decal(B, 'patch', 0.6, e.y - 0.25, 0.001, 0.22, 0.16, 0, 0.6);
  decal(B, 'flake', bayX(u, 0) + 0.52, u.storeys[0].y0 + 0.5, 0.001, 0.16, 0.2, 0, 0.75);
  decal(B, 'salt', hw - 0.75, u.storeys[0].y0 + 0.75, 0.001, 0.4, 0.45, 0, 0.5);
}

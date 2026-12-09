// The services and fittings on the walls and ceiling of a shop room, as real objects: accessory plates,
// conduit with saddles, trunking, a distribution board, a wall-mounted air-conditioner with its pipe run,
// a clock, a wall fan, picture frames, an entrance mat, an extinguisher, an exit sign, a camera dome.
// Each takes the room kit and a matrix: the fitting's own frame has the wall behind it at z = 0, +z out
// into the room, y up, origin at its centre unless said otherwise. Materials: 'set' (the object atlas),
// 'setLit' (the same atlas, emissive), 'glass', 'decal'. Triangles are at level 0; level 1 keeps only the
// bulk of the big ones (a box where the object was), level 2 nothing.
import * as THREE from 'three';
import type { Reg } from './bake';
import { DECAL, decal } from './decals';
import { bar, box, boxUp, cyl, lathe, M, merge, prism, quad, rbox, sphere, tint, torus, tube, uvFlat, uvFront, uvReg, uvSwatch, type Geo, type P2, type RoomKit } from './geo';
import { KIT, SET_SIZE } from './kitAtlas';

const S = SET_SIZE;
/** swatch-mapped at 1024 texels per metre */
export const sw = (g: Geo, r: Reg, axis: 'x' | 'y' | 'z' = 'x', ppm = 1024) => uvSwatch(g, r, S, ppm, axis);
export const fl = (g: Geo, r: Reg) => uvFlat(g, r, S);
export const onWall = (x: number, y: number, z: number, n: P2, roll = 0) => M(x, y, z, Math.atan2(n[0], n[1]), 0, roll);
const at = (m: THREE.Matrix4, x: number, y: number, z: number, ry = 0, rx = 0, rz = 0) => m.clone().multiply(M(x, y, z, ry, rx, rz));
/** shade where the object meets the wall: a soft dark halo, heavier below */
function wallShade(kit: RoomKit, m: THREE.Matrix4, w: number, h: number, a = 0.34) {
  decal(kit, DECAL.blob, at(m, 0, -h * 0.12, 0.0012), w * 1.7, h * 1.75, '#1a1410', a);
}

/** Accessory plate, 86 mm: `kind` 'switch1' | 'switch2' | 'socket' | 'blank'. ~250 triangles. */
export function plate(kit: RoomKit, m: THREE.Matrix4, kind: 'switch1' | 'switch2' | 'socket' | 'blank' = 'switch1') {
  if (kit.lod) return;
  const reg = kind === 'blank' ? KIT.blankPlate : KIT[kind];
  const parts: Geo[] = [fl(rbox(0.086, 0.086, 0.009, 0.0025, 2).rotateY(Math.PI / 2).rotateZ(Math.PI / 2).translate(0, 0, 0.0045), KIT.plastic)];
  parts.push(uvReg(quad(0.084, 0.084), reg, S).translate(0, 0, 0.0092));
  const rocker = (x: number, y: number, w: number, h: number, on: boolean) => parts.push(fl(rbox(w, h, 0.006, 0.0015, 2), KIT.plastic).rotateX(on ? 0.11 : -0.11).translate(x, y, 0.011));
  if (kind === 'switch1') rocker(0, 0, 0.018, 0.034, true);
  if (kind === 'switch2') { rocker(-0.0135, 0, 0.018, 0.034, true); rocker(0.0135, 0, 0.018, 0.034, false); }
  if (kind === 'socket') rocker(0.0235, 0.0215, 0.012, 0.019, true);
  kit.add('set', merge(parts), m);
  wallShade(kit, m, 0.086, 0.086, 0.3);
}

/** A run of 20 mm round conduit through wall-frame points [x, y] (z out is fixed), with a saddle every 0.5 m. */
export function conduit(kit: RoomKit, m: THREE.Matrix4, pts: P2[], r = 0.01, out = 0.012) {
  if (kit.lod) return;
  const parts: Geo[] = [];
  // round the corners: stop short of each bend and let the curve take it
  const path: [number, number, number][] = [];
  pts.forEach((p, i) => {
    const prev = pts[i - 1], next = pts[i + 1];
    const cut = (q: P2) => { const d = Math.hypot(q[0] - p[0], q[1] - p[1]); const k = Math.min(0.035, d / 2) / d; return [p[0] + (q[0] - p[0]) * k, p[1] + (q[1] - p[1]) * k, out] as [number, number, number]; };
    if (prev && next) path.push(cut(prev), cut(next));
    else path.push([p[0], p[1], out]);
  });
  let len = 0;
  for (let i = 1; i < pts.length; i++) len += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
  parts.push(fl(tube(path, r, Math.max(8, Math.round(len * 14)), 8, 0.0), KIT.plastic));
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1], b = pts[i], L = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const n = Math.max(1, Math.round(L / 0.5));
    const ang = Math.atan2(b[1] - a[1], b[0] - a[0]);
    for (let k = 0; k < n; k++) {
      const t = (k + 0.5) / n;
      // saddle: a strap over the tube with a foot and a screw each side
      const sdl = merge([fl(rbox(0.016, 0.05, 0.004, 0.001, 1).translate(0, 0, 0.002), KIT.plastic), fl(torus(r + 0.0015, 0.002, 4, 10, Math.PI).rotateY(Math.PI / 2).rotateX(Math.PI / 2).scale(8, 1, 1).translate(0, 0, out), KIT.plastic)]);
      sdl.applyMatrix4(M(a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, 0, 0, 0, ang));
      parts.push(sdl);
    }
  }
  kit.add('set', merge(parts), m);
}

/** 25 x 16 mm trunking from [x0, y0] to [x1, y1] in the wall frame (straight), with end caps. */
export function trunking(kit: RoomKit, m: THREE.Matrix4, a: P2, b: P2, w = 0.025, t = 0.016) {
  if (kit.lod > 1) return;
  const L = Math.hypot(b[0] - a[0], b[1] - a[1]);
  const prof: P2[] = [[0, -w / 2], [t - 0.002, -w / 2], [t, -w / 2 + 0.002], [t, w / 2 - 0.002], [t - 0.002, w / 2], [0, w / 2]];
  const g = fl(prism(prof, L), KIT.plastic);
  // lid joints every 2 m: a hair of shadow
  kit.add('set', g, at(m, a[0], a[1], 0, 0, 0, Math.atan2(b[1] - a[1], b[0] - a[0])));
  if (!kit.lod) decal(kit, DECAL.strip, at(m, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2 - w / 2 - 0.02, 0.001, 0, 0, Math.atan2(b[1] - a[1], b[0] - a[0])), L, 0.045, '#1a1410', 0.3);
}

/** Round junction box, 65 mm, with its lid screws. */
export function junctionBox(kit: RoomKit, m: THREE.Matrix4) {
  if (kit.lod) return;
  const g = merge([fl(lathe([[0.0325, 0], [0.0325, 0.022], [0.031, 0.025], [0.0005, 0.026]], 20, [1]), KIT.plastic), ...[-1, 1].map((k) => fl(cyl(0.003, 0.0015, 6).translate(k * 0.022, 0.026, 0), KIT.galv))]);
  kit.add('set', g.rotateX(Math.PI / 2), m);
  wallShade(kit, m, 0.07, 0.07, 0.3);
}

/** Distribution board, 0.38 x 0.5 x 0.11 m, grey enamel, with three conduits rising from it to `top` metres above its centre. */
export function fuseBox(kit: RoomKit, m: THREE.Matrix4, top = 1.2) {
  if (kit.lod > 1) return;
  const w = 0.38, h = 0.5, d = 0.11;
  const parts: Geo[] = [sw(rbox(d, h, w, 0.006, 2).rotateY(Math.PI / 2).translate(0, 0, d / 2), KIT.greyPaint, 'y')];
  if (!kit.lod) {
    parts.push(uvReg(quad(w - 0.03, h - 0.03), KIT.fuse, S).translate(0, 0, d + 0.0025));
    parts.push(fl(rbox(w - 0.026, h - 0.026, 0.004, 0.002, 1).rotateY(Math.PI / 2).rotateZ(Math.PI / 2).translate(0, 0, d + 0.0002), KIT.greyPaint));
    for (const y of [-0.17, 0.17]) parts.push(fl(cyl(0.006, 0.05, 8).translate(-w / 2 + 0.014, y - 0.025, d + 0.004), KIT.galv)); // hinges
  }
  kit.add('set', merge(parts), m);
  if (!kit.lod) {
    for (const x of [-0.1, 0, 0.1]) conduit(kit, m, [[x, h / 2], [x, top]]);
    wallShade(kit, m, w, h, 0.42);
  }
}

/**
 * Wall-mounted split air-conditioner head, 0.86 x 0.29 x 0.2 m, with its pipe trunking running `run` metres
 * along the wall to the right (negative: left) and then up to the ceiling `rise` metres above, a drain hose
 * and an isolator switch. ~900 triangles.
 */
export function splitAC(kit: RoomKit, m: THREE.Matrix4, run = 0.5, rise = 0.6) {
  if (kit.lod > 1) return;
  const w = 0.86, h = 0.29, d = 0.2;
  if (kit.lod) {
    kit.add('set', fl(box(w, h, d).translate(0, 0, d / 2), KIT.plastic), m);
    return;
  }
  // section (out, up): flat back, curved front falling to the outlet
  const prof: P2[] = [[0, -h / 2], [d * 0.55, -h / 2], [d * 0.8, -h / 2 + 0.03], [d * 0.95, -h * 0.18], [d, 0.02], [d * 0.97, h / 2 - 0.03], [d * 0.88, h / 2], [0, h / 2]];
  const body = prism(prof, w).translate(-w / 2, 0, 0);
  // front faces take the drawn panel, the rest plain plastic
  const pos = body.getAttribute('position'), nor = body.getAttribute('normal');
  uvFlat(body, KIT.plastic, S);
  const uv = body.getAttribute('uv') as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++)
    if (nor.getZ(i) > 0.35 || (nor.getY(i) > 0.5 && pos.getZ(i) > d * 0.3)) {
      const u = pos.getX(i) / w + 0.5, v = (pos.getY(i) + h / 2) / h;
      uv.setXY(i, (KIT.acFront.x + 2 + u * (KIT.acFront.w - 4)) / S, 1 - (KIT.acFront.y + 2 + (1 - v) * (KIT.acFront.h - 4)) / S);
    }
  const parts: Geo[] = [body];
  parts.push(fl(rbox(w - 0.08, 0.05, 0.004, 0.001, 1).rotateX(-0.9).translate(0, -h / 2 + 0.022, d * 0.72), KIT.plastic)); // louvre
  parts.push(fl(box(w - 0.1, 0.012, 0.05).translate(0, -h / 2 + 0.004, d * 0.6), KIT.blackGloss)); // the dark of the outlet
  kit.add('set', merge(parts), m);
  // pipe trunking 70 x 55 along and up, the drain hose looping out below, the isolator
  const sgn = Math.sign(run) || 1, tx = sgn * (w / 2 + Math.abs(run));
  const tp: P2[] = [[0, -0.035], [0.053, -0.035], [0.055, -0.033], [0.055, 0.033], [0.053, 0.035], [0, 0.035]];
  kit.add('set', fl(prism(tp, Math.abs(run) + 0.035), KIT.plastic), at(m, sgn > 0 ? w / 2 : -w / 2 - Math.abs(run) - 0.035, -0.06, 0));
  kit.add('set', fl(prism(tp, rise + 0.06 + 0.035), KIT.plastic), at(m, tx, -0.095, 0, 0, 0, Math.PI / 2));
  kit.add('set', fl(tube([[sgn * (w / 2 - 0.04), -h / 2, 0.03], [sgn * (w / 2 - 0.03), -h / 2 - 0.06, 0.02], [sgn * (w / 2 + 0.05), -h / 2 - 0.1, 0.012], [tx - sgn * 0.02, -h / 2 - 0.09, 0.012]], 0.008, 14, 6), KIT.greyPaint), m);
  plate(kit, at(m, tx + sgn * 0.12, -0.02, 0), 'switch1');
  decal(kit, DECAL.strip, at(m, 0, -h / 2 - 0.16, 0.0015), w * 1.1, 0.34, '#17120e', 0.5);
  decal(kit, DECAL.drip, at(m, sgn * (w / 2 - 0.05), -h / 2 - 0.3, 0.0016), 0.16, 0.6, '#4a3a22', 0.4);
}

/** Round wall clock, 30 cm, black rim, domed glass; hands set to `hour` and `minute`. ~700 triangles. */
export function wallClock(kit: RoomKit, m: THREE.Matrix4, hour = 10, minute = 9) {
  if (kit.lod > 1) return;
  const R = 0.15;
  if (kit.lod) {
    kit.add('set', fl(cyl(R, 0.04, 12).rotateX(Math.PI / 2), KIT.blackGloss), m);
    return;
  }
  const rim = fl(lathe([[R - 0.02, 0], [R, 0.002], [R, 0.03], [R - 0.006, 0.04], [R - 0.016, 0.038], [R - 0.02, 0.028]], 40, [1]), KIT.blackGloss).rotateX(Math.PI / 2);
  const face = uvReg(ni(new THREE.CircleGeometry(R - 0.018, 40)), KIT.clock, S).translate(0, 0, 0.012);
  const hand = (len: number, wd: number, ang: number, z: number, reg: Reg) => fl(box(wd, len, 0.0012).translate(0, len / 2 - 0.012, z), reg).rotateZ(-ang);
  const parts = [rim, face, hand(0.068, 0.008, ((hour % 12) + minute / 60) / 12 * Math.PI * 2, 0.018, KIT.blackGloss), hand(0.1, 0.005, (minute / 60) * Math.PI * 2, 0.021, KIT.blackGloss), hand(0.11, 0.0016, 4.1, 0.024, KIT.redPaint), fl(cyl(0.006, 0.006, 10).rotateX(Math.PI / 2).translate(0, 0, 0.022), KIT.blackGloss)];
  kit.add('set', merge(parts), m);
  kit.add('glass', lathe([[0.0005, 0.036], [R * 0.5, 0.034], [R - 0.03, 0.03], [R - 0.017, 0.026]], 32).rotateX(Math.PI / 2), m);
  wallShade(kit, m, 0.3, 0.3, 0.45);
}
const ni = (g: Geo) => (g.index ? g.toNonIndexed() : g);

/** Oscillating wall fan, 40 cm guard, on a bracket, turned `yaw` and tipped down. ~2 600 triangles. */
export function wallFan(kit: RoomKit, m: THREE.Matrix4, yaw = 0.3, colour = '#e9e7df') {
  if (kit.lod > 1) return;
  if (kit.lod) {
    kit.add('set', fl(cyl(0.2, 0.12, 10).rotateX(Math.PI / 2).translate(0, 0, 0.22), KIT.plastic), m, colour);
    return;
  }
  const parts: Geo[] = [];
  // wall bracket and control box with a pull cord
  parts.push(fl(rbox(0.09, 0.16, 0.035, 0.006, 2).rotateY(Math.PI / 2).rotateZ(Math.PI / 2).translate(0, -0.05, 0.0175), KIT.plastic));
  parts.push(fl(bar([0, -0.02, 0.03], [0, 0.02, 0.14], 0.016, 8), KIT.plastic));
  parts.push(fl(bar([0.02, -0.13, 0.03], [0.02, -0.5, 0.03], 0.0012, 4), KIT.paper));
  parts.push(fl(sphere(0.006, 6).translate(0.02, -0.5, 0.03), KIT.plastic));
  const head: Geo[] = [];
  // motor housing behind the guard
  head.push(fl(lathe([[0.0005, -0.13], [0.04, -0.125], [0.062, -0.1], [0.068, -0.05], [0.06, 0], [0.03, 0.01]], 18), KIT.plastic).rotateX(Math.PI / 2));
  // guard: two shallow cages of rings and radial wires
  for (const side of [-1, 1]) {
    for (const [r, z] of [[0.2, 0.0], [0.19, 0.022], [0.15, 0.045], [0.1, 0.058], [0.05, 0.064]]) head.push(fl(torus(r, 0.0016, 4, 36).translate(0, 0, 0.035 + side * z), KIT.chrome));
    for (let k = 0; k < 28; k++) {
      const a = (k / 28) * Math.PI * 2, c = Math.cos(a), s = Math.sin(a);
      head.push(fl(tube([[c * 0.2, s * 0.2, 0.035], [c * 0.19, s * 0.19, 0.035 + side * 0.022], [c * 0.15, s * 0.15, 0.035 + side * 0.045], [c * 0.05, s * 0.05, 0.035 + side * 0.064]], 0.0011, 5, 3), KIT.chrome));
    }
  }
  head.push(fl(cyl(0.045, 0.004, 16).rotateX(Math.PI / 2).translate(0, 0, 0.1), KIT.blackGloss)); // badge
  // three blades, pitched
  for (let k = 0; k < 3; k++) {
    const b = ni(new THREE.CircleGeometry(0.085, 14)).scale(0.62, 1, 1).translate(0, 0.1, 0);
    b.rotateY(0.5).rotateZ((k / 3) * Math.PI * 2 + 0.4).translate(0, 0, 0.035);
    head.push(fl(b, KIT.plastic));
  }
  head.push(fl(cyl(0.028, 0.035, 12).rotateX(Math.PI / 2).translate(0, 0, 0.03), KIT.plastic));
  const hg = merge(head).applyMatrix4(M(0, 0.03, 0.2, yaw, 0.28));
  parts.push(hg);
  const g = merge(parts);
  g.getAttribute('normal'); // double-sided blades are lit from the front only: acceptable behind a guard
  kit.add('set', g, m, colour);
  wallShade(kit, at(m, 0, -0.05, 0), 0.3, 0.4, 0.4);
}

/**
 * A frame on the wall: w x h is the sight size of what is in it (a region of the print atlas); `frame`
 * picks the moulding's swatch. Glazed; hung a degree off level. ~90 triangles.
 */
export function frame(kit: RoomKit, m: THREE.Matrix4, w: number, h: number, print: Reg, printSize: number, o: { reg?: Reg; bar?: number; depth?: number; tilt?: number; colour?: string; mount?: number; glass?: boolean; lit?: boolean } = {}) {
  if (kit.lod > 1) return;
  const b = o.bar ?? 0.022, d = o.depth ?? 0.018, reg = o.reg ?? KIT.darkWood, mt = o.mount ?? 0;
  const mm = at(m, 0, 0, 0, 0, 0, o.tilt ?? 0.012);
  const W = w + 2 * mt, H = h + 2 * mt;
  if (!kit.lod) {
    const parts: Geo[] = [];
    const prof: P2[] = [[0, 0], [d, 0], [d, b * 0.55], [d - 0.005, b], [0, b]];
    for (const [len, x, y, rz] of [[W + 2 * b, -W / 2 - b, -H / 2 - b, 0], [H + 2 * b, W / 2 + b, -H / 2 - b, Math.PI / 2], [W + 2 * b, W / 2 + b, H / 2 + b, Math.PI], [H + 2 * b, -W / 2 - b, H / 2 + b, -Math.PI / 2]] as const)
      parts.push(sw(prism(prof, len), reg, 'x').applyMatrix4(M(x, y, 0, 0, 0, rz)));
    if (mt) parts.push(fl(quad(W, H).translate(0, 0, d * 0.45), KIT.paper));
    kit.add('set', merge(parts), mm, o.colour);
    if (o.glass !== false) kit.add('glass', quad(W, H).translate(0, 0, d * 0.75), mm);
    decal(kit, DECAL.box, at(mm, 0.004, -0.012, 0.0012), W + 2 * b + 0.05, H + 2 * b + 0.06, '#15100c', 0.36);
  }
  kit.add(o.lit ? 'printLit' : 'print', uvReg(quad(w, h), print, printSize, 1).translate(0, 0, d * 0.5), mm);
}

/** Entrance mat lying on the floor at the origin of `m` (x across, z deep). */
export function doorMat(kit: RoomKit, m: THREE.Matrix4, w = 0.9, d = 0.6) {
  if (kit.lod > 1) return;
  const g = rbox(w, 0.008, d, 0.003, 1).translate(0, 0.004, 0);
  const pos = g.getAttribute('position');
  uvFlat(g, KIT.rubber, S);
  const uv = g.getAttribute('uv') as THREE.BufferAttribute;
  const nor = g.getAttribute('normal');
  for (let i = 0; i < pos.count; i++) if (nor.getY(i) > 0.7) uv.setXY(i, (KIT.mat.x + 2 + (pos.getX(i) / w + 0.5) * (KIT.mat.w - 4)) / S, 1 - (KIT.mat.y + 2 + (pos.getZ(i) / d + 0.5) * (KIT.mat.h - 4)) / S);
  kit.add('set', g, m);
  decal(kit, DECAL.box, m.clone().multiply(M(0, 0.0015, 0, 0, -Math.PI / 2)), w + 0.07, d + 0.07, '#120e0a', 0.4);
}

/** Aluminium threshold strip along x, `len` long, centred, with countersunk screws. */
export function threshold(kit: RoomKit, m: THREE.Matrix4, len: number, w = 0.06) {
  if (kit.lod > 1) return;
  const prof: P2[] = [[-w / 2, 0], [w / 2, 0], [w / 2 - 0.012, 0.007], [w / 2 - 0.018, 0.008], [-w / 2 + 0.018, 0.008], [-w / 2 + 0.012, 0.007]];
  const parts: Geo[] = [sw(prism(prof, len).translate(-len / 2, 0, 0), KIT.alu, 'x')];
  if (!kit.lod) for (let x = -len / 2 + 0.08; x < len / 2; x += 0.22) parts.push(fl(cyl(0.004, 0.0006, 8).translate(x, 0.008, 0), KIT.galv));
  kit.add('set', merge(parts), m);
}

/** 2 kg dry-powder extinguisher on its wall bracket, with the sign above it. Origin: on the wall at the cylinder's mid height. ~900 triangles. */
export function extinguisher(kit: RoomKit, m: THREE.Matrix4) {
  if (kit.lod > 1) return;
  if (kit.lod) {
    kit.add('set', fl(cyl(0.055, 0.36, 8).translate(0, -0.18, 0.075), KIT.redPaint), m);
    return;
  }
  const r = 0.055, parts: Geo[] = [];
  const bodyP: P2[] = [[0.0005, -0.18], [r - 0.012, -0.18], [r, -0.168], [r, 0.11], [r - 0.006, 0.14], [0.03, 0.165], [0.018, 0.172], [0.018, 0.185]];
  parts.push(fl(lathe(bodyP, 20, [2, 3]), KIT.redPaint));
  // label wrapped round the front
  const lab = ni(new THREE.CylinderGeometry(r + 0.0008, r + 0.0008, 0.15, 14, 1, true, -1.0, 2.0));
  parts.push(uvReg(lab, KIT.extLabel, S).translate(0, -0.02, 0));
  parts.push(fl(cyl(0.02, 0.03, 10).translate(0, 0.185, 0), KIT.brass)); // valve
  parts.push(fl(box(0.012, 0.012, 0.1).translate(0, 0.228, 0.03), KIT.blackGloss)); // lever
  parts.push(fl(box(0.012, 0.01, 0.085).translate(0, 0.205, 0.035), KIT.blackGloss)); // handle
  parts.push(fl(cyl(0.014, 0.008, 12).rotateZ(Math.PI / 2).translate(-0.024, 0.2, 0), KIT.chrome)); // gauge
  parts.push(fl(torus(0.012, 0.0015, 4, 12).translate(0.02, 0.215, 0.0), KIT.galv)); // pin ring
  parts.push(fl(tube([[0.018, 0.2, 0], [0.06, 0.19, 0.01], [0.072, 0.1, 0.012], [0.068, -0.02, 0.01]], 0.007, 14, 6), KIT.rubber)); // hose
  parts.push(fl(cyl(0.009, 0.05, 8).translate(0.068, -0.07, 0.01), KIT.rubber)); // nozzle
  const g = merge(parts).translate(0, 0, r + 0.02);
  // bracket strap and back plate
  const br = merge([fl(box(0.03, 0.3, 0.004).translate(0, 0.02, 0.002), KIT.redPaint), fl(torus(r + 0.004, 0.003, 4, 16, Math.PI).rotateX(Math.PI / 2).scale(1, 5, 1).translate(0, 0.06, r + 0.02), KIT.galv)]);
  kit.add('set', merge([g, br]), m);
  wallShade(kit, at(m, 0, -0.02, 0), 0.16, 0.42, 0.5);
}

/** Box exit sign, lit, hanging off the wall on its back (single face) or from the ceiling by two rods (double face, `drop` > 0). */
export function exitBox(kit: RoomKit, m: THREE.Matrix4, drop = 0) {
  if (kit.lod > 1) return;
  const w = 0.38, h = 0.15, d = 0.05;
  const z = drop ? 0 : d / 2;
  kit.add('set', fl(rbox(w, h, d, 0.004, 2).translate(0, 0, z), KIT.plastic), m);
  kit.add('setLit', uvReg(quad(w - 0.03, h - 0.03), KIT.exit, S).translate(0, 0, z + d / 2 + 0.0006), m);
  if (drop) {
    kit.add('setLit', uvReg(quad(w - 0.03, h - 0.03), KIT.exit, S).rotateY(Math.PI).translate(0, 0, -d / 2 - 0.0006), m);
    if (!kit.lod) for (const x of [-0.13, 0.13]) kit.add('set', fl(bar([x, h / 2, 0], [x, h / 2 + drop, 0], 0.004, 5), KIT.galv), m);
  } else wallShade(kit, m, w, h, 0.3);
}

/** Camera dome on a ceiling: origin on the ceiling, hanging down -y. */
export function cctvDome(kit: RoomKit, m: THREE.Matrix4) {
  if (kit.lod) return;
  const base = fl(lathe([[0.0005, 0], [0.06, 0], [0.06, -0.012], [0.052, -0.022], [0.045, -0.022]].map(([r, y]) => [r, y] as P2).reverse(), 24), KIT.plastic);
  const dome = fl(ni(new THREE.SphereGeometry(0.045, 20, 8, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2)).translate(0, -0.022, 0), KIT.blackGloss);
  kit.add('set', merge([base, dome]), m);
}

/** A nail or screw standing out of the wall, bare (something hung here once), with its rust tear. */
export function nail(kit: RoomKit, m: THREE.Matrix4, len = 0.016) {
  if (kit.lod) return;
  kit.add('set', merge([fl(cyl(0.0012, len, 5).rotateX(Math.PI / 2 - 0.25).translate(0, 0, len / 2), KIT.galv), fl(cyl(0.003, 0.0008, 6).rotateX(Math.PI / 2 - 0.25).translate(0, 0.004, len), KIT.galv)]), m);
  decal(kit, DECAL.drip, at(m, 0, -0.045, 0.001), 0.02, 0.09, '#5a3a1e', 0.35);
}

/** A hook plate with a double coat hook. */
export function hook(kit: RoomKit, m: THREE.Matrix4) {
  if (kit.lod) return;
  kit.add('set', merge([fl(rbox(0.03, 0.07, 0.004, 0.001, 1).rotateY(Math.PI / 2).rotateZ(Math.PI / 2).translate(0, 0, 0.002), KIT.chrome), fl(tube([[0, 0.01, 0.004], [0, -0.005, 0.03], [0, -0.03, 0.04], [0, -0.035, 0.028]], 0.003, 10, 5), KIT.chrome)]), m);
}
export { boxUp, tint };

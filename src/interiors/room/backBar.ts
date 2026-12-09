// The working back counter of a kopitiam drinks stall, the parts that were grey boxes before:
//   steelBench    a stainless bench as it is made (a top with a rolled front edge and a back upstand,
//                 hinged doors in a carcass, pressed pulls, bullet feet) in 'steel', dented and grubby
//   kettle        a big aluminium kettle, sooted from the flame, knocked about
//   gasRing       a cast-iron ring burner on its frame, a flame when lit
//   kopiPot       the long-spout pot of the photographs: a cone with a rolled foot, a straight spout
//                 braced to the rim, a strap handle (stainless or old aluminium), coffee run down it
//   kopiSock      the cotton sock on its wire ring and handle, stained from cream to black, wet
//   milkTin       a tin of milk with an invented label, sealed, punched, or opened with a spoon in it
//   antMoat       open tins stood in a basin of water so the ants cannot reach them
//   rag           a wet cloth wrung and dropped
//   hangRail      a rail on the wall with S-hooks and what hangs from them
//   bagBundle     takeaway bags hung in a bunch on a nail
// Origins on the surface each stands on, front toward +z. Triangles are listed in docs/interiors/ROOM_STANDARD.md.
import * as THREE from 'three';
import type { Reg } from './bake';
import { bar, box, cyl, lathe, M, merge, quad, tint, tube, uvReg, uvSwatch, uvTop, type Geo, type P2, type RoomKit } from './geo';
import { FOOD, FOOD_SIZE as S } from './larder';
import { fbm, hash2, lcg, smooth, vnoise } from './noise';
import { COFFEE, MILK, spill, WATER } from './spills';
import { dent, floorGrime, panel, steel, type SteelOpts } from './stainless';
import { softBox } from './toastKit';

const at = (m: THREE.Matrix4, x: number, y: number, z: number, ry = 0, rx = 0, rz = 0) => m.clone().multiply(M(x, y, z, ry, rx, rz));
const food = (kit: RoomKit, g: Geo, m: THREE.Matrix4 | null, colour?: THREE.ColorRepresentation) => kit.add('food', g, m, colour);
const swF = (g: Geo, r: Reg, ppm = 900, axis: 'x' | 'y' | 'z' = 'x') => uvSwatch(g, r, S, ppm, axis);
/** Back faces of a thin sheet, so both sides render. */
function twoSided(g: Geo, off = 0.0004): Geo {
  const b = g.clone();
  const p = b.getAttribute('position'), n = b.getAttribute('normal'), u = b.getAttribute('uv') as THREE.BufferAttribute;
  for (let i = 0; i < p.count; i += 3) {
    for (const [a, c] of [[i + 1, i + 2]]) {
      const t = [p.getX(a), p.getY(a), p.getZ(a)], tn = [n.getX(a), n.getY(a), n.getZ(a)], tu = [u.getX(a), u.getY(a)];
      p.setXYZ(a, p.getX(c), p.getY(c), p.getZ(c));
      n.setXYZ(a, n.getX(c), n.getY(c), n.getZ(c));
      u.setXY(a, u.getX(c), u.getY(c));
      p.setXYZ(c, t[0], t[1], t[2]);
      n.setXYZ(c, tn[0], tn[1], tn[2]);
      u.setXY(c, tu[0], tu[1]);
    }
  }
  for (let i = 0; i < p.count; i++) {
    n.setXYZ(i, -n.getX(i), -n.getY(i), -n.getZ(i));
    p.setXYZ(i, p.getX(i) + n.getX(i) * off, p.getY(i) + n.getY(i) * off, p.getZ(i) + n.getZ(i) * off);
  }
  return merge([g, b]);
}

// ------------------------------------------------------------------ the bench
export interface BenchOpts {
  /** hinged doors in a carcass under the top (else legs and an undershelf) */
  doors?: number;
  /** grain on the top runs along room 'x' or 'z' */
  top?: 'x' | 'z';
  /** height of the upstand at the back (0 for none) */
  upstand?: number;
  seed?: number;
  /** which doors stand ajar (by index) */
  ajar?: number[];
  /** door bays left open for something built in (a chiller front) */
  skip?: number[];
}
/**
 * A stainless bench w x d, top at h, on the floor, upstand along -z. Doors face +z. The top is 1.2 mm
 * sheet over a board, its front edge rolled down 40 mm (a marine edge would turn up; a bench to work at
 * turns down); doors are pressed panels that have taken knocks at shin height.
 */
export function steelBench(kit: RoomKit, m: THREE.Matrix4, w: number, d: number, h: number, o: BenchOpts = {}) {
  const near = kit.lod === 0, seed = o.seed ?? 1;
  const so = (extra: Partial<SteelOpts> = {}): SteelOpts => ({ seed, top: o.top ?? 'x', ...extra });
  if (kit.lod > 1) {
    steel(kit, panel(w, h, d, 9).translate(0, h / 2, 0), m, so());
    return;
  }
  const up = o.upstand ?? 0.1;
  // top: the flat, the drop at the front with its returned edge, the upstand with a rolled top
  steel(kit, panel(w, 0.0015, d, 0.05).translate(0, h - 0.00075, 0), m, so({ dent: [0.0008, 0.18, 1.5] }));
  steel(kit, panel(w, 0.04, 0.0015, 0.05).translate(0, h - 0.02, d / 2), m, so({ dent: [0.0006, 0.1, 4], shade: floorGrime(0) }));
  if (near) {
    steel(kit, tube([[-w / 2, h - 0.0004, d / 2 - 0.004], [-w / 2 + 0.001, h - 0.003, d / 2 + 0.0008]], 0.004, 2, 6).scale(1, 1, 1), m, so());
    steel(kit, bar([-w / 2, h - 0.002, d / 2 - 0.0005], [w / 2, h - 0.002, d / 2 - 0.0005], 0.0028, 8), m, so());
    steel(kit, bar([-w / 2, h - 0.04, d / 2 - 0.006], [w / 2, h - 0.04, d / 2 - 0.006], 0.0012, 4), m, so());
  }
  if (up > 0) {
    steel(kit, panel(w, up, 0.0015, 0.05).translate(0, h + up / 2, -d / 2 + 0.001), m, so({ dent: [0.0005, 0.12, 2] }));
    if (near) steel(kit, bar([-w / 2, h + up, -d / 2 + 0.006], [w / 2, h + up, -d / 2 + 0.006], 0.006, 8), m, so());
  }
  const kick = 0.12;
  if (o.doors) {
    // carcass: sides, back, base, a recessed kick panel, bullet feet showing under it
    for (const sx of [-1, 1]) steel(kit, panel(0.0015, h - 0.04 - kick, d - 0.02, 0.06).translate(sx * (w / 2 - 0.001), kick + (h - 0.04 - kick) / 2, 0), m, so({ dent: [0.0007, 0.15, 3], shade: floorGrime(kick) }));
    // inside the doors is dark
    kit.add('food', uvTop(box(w - 0.006, h - 0.05 - kick, d - 0.05).translate(0, kick + (h - 0.05 - kick) / 2, -0.01), FOOD.rubberBlack, S, -1, 1, -1, 1), m, '#2a2a2a');
    steel(kit, panel(w - 0.06, kick - 0.03, 0.0015, 0.06).translate(0, 0.03 + (kick - 0.03) / 2, d / 2 - 0.06), m, so({ dent: [0.0012, 0.08, 10], shade: () => 0.55 }));
    if (near) for (const x of [-w / 2 + 0.05, -w / 6, w / 6, w / 2 - 0.05]) for (const z of [-d / 2 + 0.06, d / 2 - 0.09]) steel(kit, lathe([[0.0005, 0], [0.012, 0], [0.016, 0.02], [0.016, 0.06], [0.02, 0.07], [0.02, 0.09]], 10, [1, 3]).translate(x, 0, z), m, so({ shade: () => 0.6 }));
    // doors: pressed panels with a folded edge, gaps between them, a pressed-in pull under the top
    const nD = o.doors, dw = (w - 0.006) / nD, dh = h - 0.05 - kick - 0.006;
    const rnd = lcg(seed * 13 + 1);
    for (let k = 0; k < nD; k++) {
      if (o.skip?.includes(k)) continue;
      const x = -w / 2 + 0.003 + (k + 0.5) * dw;
      const hingeLeft = k % 2 === 0;
      const ajar = o.ajar?.includes(k) ? 0.12 + rnd() * 0.25 : 0;
      const hx = hingeLeft ? -dw / 2 + 0.003 : dw / 2 - 0.003;
      const dm = at(m, x + hx, kick + 0.003, d / 2 - 0.004, hingeLeft ? -ajar : ajar).multiply(M(-hx, 0, 0));
      // the face with its pull a hand's width under the top, opposite the hinge
      const pullX = hingeLeft ? dw / 2 - 0.06 : -dw / 2 + 0.06;
      const face = panel(dw - 0.004, dh, 0.0015, near ? 0.025 : 0.5).translate(0, dh / 2, 0);
      const grime = (gx: number, gy: number, gz: number) => {
        // world position back to door-local: the grime is darkest round the pull and low down where shoes and mops reach
        void gz;
        const l = new THREE.Vector3(gx, gy, gz).applyMatrix4(dm.clone().invert());
        const dp = Math.hypot(l.x - pullX, (l.y - (dh - 0.07)) * 0.8);
        return (0.78 + 0.22 * smooth(0, 0.18, l.y)) * (1 - 0.22 * Math.exp(-((dp / 0.07) ** 2))) * (0.95 + 0.1 * hash2(k, seed, 3));
      };
      steel(kit, face, dm, so({ dent: [0.0006, 0.2, 4], seed: seed * 7 + k, shade: grime }));
      if (near) {
        // folded edges, 20 mm returns, show as a lip all round
        for (const [a, b] of [[[-dw / 2 + 0.002, 0, -0.01], [dw / 2 - 0.002, 0, -0.01]], [[-dw / 2 + 0.002, dh, -0.01], [dw / 2 - 0.002, dh, -0.01]]] as [[number, number, number], [number, number, number]][]) steel(kit, panel(Math.abs(b[0] - a[0]), 0.0015, 0.02, 0.05).translate((a[0] + b[0]) / 2, a[1], -0.01), dm, so());
        for (const sx of [-1, 1]) steel(kit, panel(0.0015, dh, 0.02, 0.05).translate(sx * (dw / 2 - 0.002), dh / 2, -0.01), dm, so());
        // the pull: a pressed recess (a dark slot and a rolled lip over it)
        kit.add('food', uvTop(box(0.11, 0.022, 0.002).translate(pullX, dh - 0.07, 0.0002), FOOD.rubberBlack, S, -1, 1, -1, 1), dm, '#151515');
        steel(kit, bar([pullX - 0.058, dh - 0.058, 0.004], [pullX + 0.058, dh - 0.058, 0.004], 0.005, 8).scale(1, 1, 0.6), dm, so({ shade: () => 0.85 }));
        // two hinges
        for (const y of [0.08, dh - 0.08]) steel(kit, cyl(0.005, 0.05, 8).translate(hx * 0 + (hingeLeft ? -dw / 2 + 0.003 : dw / 2 - 0.003), y - 0.025, 0.004), dm, so({ shade: () => 0.8 }));
      }
    }
  } else {
    // legs: 40 mm tube, bullet feet; an undershelf
    for (const [sx, sz] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
      steel(kit, cyl(0.02, h - 0.08, near ? 14 : 6).translate(sx * (w / 2 - 0.04), 0.06, sz * (d / 2 - 0.04)), m, so({ shade: floorGrime(0) }));
      if (near) steel(kit, lathe([[0.0005, 0], [0.014, 0], [0.018, 0.02], [0.018, 0.06], [0.02, 0.065]], 10).translate(sx * (w / 2 - 0.04), 0, sz * (d / 2 - 0.04)), m, so({ shade: () => 0.6 }));
    }
    steel(kit, panel(w - 0.05, 0.0015, d - 0.05, 0.08).translate(0, 0.22, 0), m, so({ dent: [0.001, 0.15, 2], shade: () => 0.85 }));
    if (near) for (const sz of [-1, 1]) steel(kit, panel(w - 0.05, 0.03, 0.0015, 0.08).translate(0, 0.205, sz * ((d - 0.05) / 2)), m, so());
  }
}

// ------------------------------------------------------------------ kettle, burner
/** A uv round a lathe: u round it, v down from the top (into a region painted with v = 0 at the top). */
function uvRound(g: Geo, r: Reg, y0: number, y1: number, rep = 1): Geo {
  const p = g.getAttribute('position');
  const uv = new Float32Array(p.count * 2);
  for (let i = 0; i < p.count; i += 3) {
    // one seam-safe angle per triangle
    const as = [0, 1, 2].map((k) => Math.atan2(p.getZ(i + k), p.getX(i + k)) / (Math.PI * 2) + 0.5);
    const mx = Math.max(...as);
    for (let k = 0; k < 3; k++) {
      let a = as[k];
      if (mx - a > 0.5) a += 1;
      // u runs clockwise seen from above, so print reads left to right from outside
      const u = 1 - Math.min(1, (a * rep) % 1 + (a * rep >= 1 && (a * rep) % 1 < 0.02 ? 1 : 0));
      const v = 1 - Math.min(1, Math.max(0, (p.getY(i + k) - y0) / (y1 - y0)));
      uv[(i + k) * 2] = (r.x + 1.5 + Math.min(1, u) * (r.w - 3)) / S;
      uv[(i + k) * 2 + 1] = 1 - (r.y + 1.5 + v * (r.h - 3)) / S;
    }
  }
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  return g;
}
const ni = (g: Geo) => (g.index ? g.toNonIndexed() : g);

/** A 6-litre aluminium kettle, wide and low, a bakelite grip on a wire bail, the bottom black from the fire. */
export function kettle(kit: RoomKit, m: THREE.Matrix4, s = 1, seed = 1) {
  if (kit.lod > 1) return;
  const near = kit.lod === 0;
  const prof: P2[] = [[0.0005, 0], [0.13, 0], [0.142, 0.008], [0.148, 0.04], [0.145, 0.1], [0.128, 0.15], [0.09, 0.185], [0.072, 0.19], [0.072, 0.198]];
  const body = uvRound(ni(lathe(prof, near ? 40 : 12, [1])), FOOD.aluOld, 0, 0.2);
  if (near) dent(body, 0.0016, 0.06, seed, 14);
  const lid = uvRound(ni(lathe([[0.075, 0.196], [0.076, 0.203], [0.06, 0.212], [0.02, 0.217], [0.0005, 0.218]], near ? 28 : 10)), FOOD.aluOld, 0.15, 0.7);
  const knob = uvTop(ni(lathe([[0.008, 0.216], [0.015, 0.226], [0.016, 0.236], [0.0005, 0.24]], 10)), FOOD.rubberBlack, S, -1, 1, -1, 1);
  const sp = new THREE.CatmullRomCurve3([new THREE.Vector3(0.12, 0.06, 0), new THREE.Vector3(0.18, 0.1, 0), new THREE.Vector3(0.215, 0.16, 0), new THREE.Vector3(0.235, 0.19, 0)]);
  const spout = uvRound(ni(new THREE.TubeGeometry(sp, near ? 12 : 4, 0.017, near ? 10 : 5, false)), FOOD.aluOld, 0, 0.3);
  // the spout is wider at the root
  const spp = spout.getAttribute('position');
  for (let i = 0; i < spp.count; i++) {
    const t = Math.min(1, Math.max(0, (spp.getX(i) - 0.12) / 0.12));
    const c = sp.getPoint(t);
    const k = 1.6 - 0.75 * t;
    spp.setXYZ(i, c.x + (spp.getX(i) - c.x) * k, c.y + (spp.getY(i) - c.y) * k, spp.getZ(i) * k);
  }
  spout.computeVertexNormals();
  const bail = uvTop(tube([[-0.07, 0.19, 0], [-0.075, 0.3, 0], [0, 0.34, 0], [0.075, 0.3, 0], [0.07, 0.19, 0]], 0.004, 14, 5), FOOD.sootMetal, S, -1, 1, -1, 1);
  const grip = uvTop(cyl(0.013, 0.11, near ? 12 : 6).rotateZ(Math.PI / 2).translate(0.055, 0.337, 0), FOOD.rubberBlack, S, -1, 1, -1, 1).rotateY(0);
  const g = merge([body, lid, knob, spout, bail, grip]).scale(s, s, s);
  food(kit, g, m);
}
/** A low-pressure ring burner on a cast-iron frame (three pot supports), the valve to the front, `lit` shows the flame. */
export function gasRing(kit: RoomKit, m: THREE.Matrix4, lit = true) {
  if (kit.lod > 1) return;
  const near = kit.lod === 0;
  const parts: Geo[] = [];
  const iron = (g: Geo) => swF(g, FOOD.castIron, 900);
  // the frame: a ring on three legs, three supports reaching in
  parts.push(iron(new THREE.TorusGeometry(0.15, 0.009, 6, near ? 40 : 12).toNonIndexed().rotateX(Math.PI / 2).translate(0, 0.1, 0)));
  for (let k = 0; k < 3; k++) {
    const a = (k / 3) * Math.PI * 2 + 0.5, c = Math.cos(a), s = Math.sin(a);
    parts.push(iron(bar([c * 0.15, 0.1, s * 0.15], [c * 0.17, 0, s * 0.17], 0.008, 6)));
    parts.push(iron(box(0.1, 0.02, 0.012).translate(0.1, 0.112, 0).rotateY(-a)));
  }
  // the burner head: a cast ring of jets, black with brass showing at the ports
  parts.push(iron(ni(lathe([[0.0005, 0.06], [0.055, 0.06], [0.06, 0.075], [0.06, 0.09], [0.045, 0.095], [0.03, 0.09], [0.0005, 0.088]], near ? 28 : 10, [1, 3]))));
  parts.push(iron(cyl(0.018, 0.06, 8)));
  // valve and hose to the front
  parts.push(iron(bar([0, 0.05, 0], [0, 0.05, 0.18], 0.011, 8)));
  parts.push(swF(cyl(0.018, 0.022, 10).rotateX(Math.PI / 2).translate(0, 0.05, 0.19), FOOD.rubberBlack));
  food(kit, merge(parts), m);
  if (near) food(kit, swF(tube([[0.02, 0.05, -0.02], [0.08, 0.02, -0.12], [0.2, 0.008, -0.2], [0.35, 0.008, -0.18]], 0.008, 16, 6), FOOD.plasticRed, 900), m);
  if (lit) {
    // blue teeth round the head
    const f = ni(new THREE.CylinderGeometry(0.068, 0.058, 0.022, 24, 1, true)).translate(0, 0.1, 0);
    kit.add('setLit', f, m, '#3a6cff');
  }
}

// ------------------------------------------------------------------ the pots
/**
 * The long-spout pot of the photographs: a cone 18 cm high on a rolled foot, a straight spout from low
 * on the body to above the rim, braced to the rim by a rod, a flat strap handle. `alu` makes it old
 * aluminium (sooted, dull); `fill` 0..1 of coffee in it; `stain` coffee run down the spout and side.
 */
export function kopiPot(kit: RoomKit, m: THREE.Matrix4, o: { alu?: boolean; seed?: number; stain?: number } = {}) {
  if (kit.lod > 1) return;
  const near = kit.lod === 0, seed = o.seed ?? 1, stain = o.stain ?? 0.6;
  const seg = near ? 40 : 10;
  const rb = 0.068, rt = 0.046, H = 0.185;
  const outline: P2[] = [[0.0005, 0.003], [rb - 0.004, 0.003], [rb + 0.003, 0.0], [rb + 0.004, 0.006], [rb + 0.003, 0.014], [rb, 0.016], [rt + 0.001, H], [rt + 0.003, H + 0.004], [rt, H + 0.007], [rt - 0.003, H + 0.002], [rb - 0.005, 0.02], [0.0005, 0.018]];
  const body = ni(lathe(outline, seg, [2, 5, 6, 8, 10]));
  // spout: a straight tapering tube from 3 cm up the body to 28 cm out and 23 cm up
  const A = new THREE.Vector3(rb - 0.006, 0.035, 0), B = new THREE.Vector3(0.27, 0.235, 0);
  const sp = ni(new THREE.CylinderGeometry(0.0085, 0.013, A.distanceTo(B), near ? 12 : 6, 1, true));
  sp.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), B.clone().sub(A).normalize()));
  sp.translate((A.x + B.x) / 2, (A.y + B.y) / 2, 0);
  const lip = ni(new THREE.TorusGeometry(0.0088, 0.0012, 4, 12)).rotateX(Math.PI / 2).rotateZ(-0.64).translate(B.x, B.y, 0);
  const brace = bar([B.x - 0.008, B.y - 0.004, 0], [rt + 0.002, H + 0.002, 0], 0.0022, 6);
  // strap handle: a flat band in a D at the back
  const st = new THREE.CatmullRomCurve3([new THREE.Vector3(-rt - 0.002, H - 0.005, 0), new THREE.Vector3(-0.1, H - 0.01, 0), new THREE.Vector3(-0.112, H - 0.06, 0), new THREE.Vector3(-0.095, 0.08, 0), new THREE.Vector3(-0.072, 0.06, 0)]);
  const strap = ni(new THREE.TubeGeometry(st, near ? 18 : 6, 0.006, 4, false)).scale(1, 1, 2.2);
  const parts = [body, sp, lip, brace, strap];
  for (const g of parts) if (!g.getAttribute('normal')) g.computeVertexNormals();
  const g = merge(parts);
  if (near) dent(g, 0.0009, 0.04, seed, 18);
  // coffee: a dark run from the spout tip down its underside and a tide line round the body under the rim
  const shade = (x: number, y: number, z: number) => {
    const runS = x > 0.06 ? smooth(0.006, 0.0, Math.abs(z)) * smooth(0.12, 0.25, x) * 0.6 : 0;
    const tide = Math.exp(-(((y - (H - 0.03 - 0.01 * Math.sin(Math.atan2(z, x) * 3 + seed))) / 0.01) ** 2)) * 0.25;
    const foot = smooth(0.03, 0.0, y) * 0.3;
    return 1 - stain * Math.min(0.8, runS + tide + foot);
  };
  if (o.alu) {
    uvRound(g, FOOD.aluOld, -0.25, 0.25);
    tint(g, '#ffffff', shade);
    food(kit, g, m);
  } else {
    const p = new THREE.Vector3();
    steel(kit, g, m, {
      seed,
      colour: '#fbf6ee',
      shade: (x, y, z) => {
        // back to pot space to place the stains
        p.set(x, y, z).applyMatrix4(m.clone().invert());
        const s = shade(p.x, p.y, p.z);
        return s;
      },
    });
  }
  if (near) {
    // coffee inside, seen past the rim: a dark disc
    food(kit, uvReg(new THREE.CircleGeometry(rt - 0.004, 24).toNonIndexed().rotateX(-Math.PI / 2).translate(0, H - 0.035, 0), FOOD.coffee, S), m);
    // a ring of coffee under the foot
    const q = new THREE.Vector3().setFromMatrixPosition(m);
    spill(kit, hash2(seed, 1, 2) > 0.5 ? 'ring' : 'ring2', M(q.x, q.y + 0.0012, q.z, seed, -Math.PI / 2), 0.17, 0.17, COFFEE, 0.75);
  }
}

/**
 * The kopi sock: flannel sewn to a wire ring 10 cm across with a long wire handle. `hang` 'pot' sits it
 * in a pot's mouth (origin at the ring), 'hook' hangs it from the end of its handle (origin at the hook).
 */
export function kopiSock(kit: RoomKit, m: THREE.Matrix4, hang: 'pot' | 'hook' = 'pot', seed = 1, len0 = 0.24) {
  const len = hang === 'hook' ? len0 * 1.2 : len0;
  const limp = hang === 'hook' ? 1 : 0;
  if (kit.lod > 1) return;
  const near = kit.lod === 0;
  const NA = near ? 30 : 8, NV = near ? 14 : 4;
  // a cone that hangs: the cloth gathers in folds, the toe rounds off heavy with grounds
  const p: number[] = [], n: number[] = [], uv: number[] = [];
  const R0 = 0.05;
  const P = (j: number, k: number): [number, number, number] => {
    const a = (j / NA) * Math.PI * 2, t = k / NV;
    const fold = 1 + (0.1 + 0.15 * limp) * Math.sin(a * (7 - 2 * limp) + seed + t * 3 * limp) * smooth(0.0, 0.3, t) + 0.05 * (vnoise(a * 2, t * 4, 0, seed) - 0.5);
    // a wet sock hangs limp: it pinches in under the ring and stays narrow
    const prof = limp ? 0.62 - 0.22 * smooth(0, 0.25, t) - 0.3 * Math.pow(t, 1.6) + 0.38 * smooth(0.06, 0, t) : 1 - 0.82 * Math.pow(t, 1.25);
    const r = R0 * prof * fold + 0.004 * Math.sin(Math.PI * Math.min(1, t * 1.05));
    const sway = 0.012 * t * t * Math.sin(seed);
    return [Math.cos(a) * r + sway, -t * len, Math.sin(a) * r];
  };
  const reg = (j: number, k: number): [number, number] => [(FOOD.sock.x + 1.5 + ((j / NA) * 2 % 1) * (FOOD.sock.w - 3)) / S, 1 - (FOOD.sock.y + 1.5 + (k / NV) * (FOOD.sock.h - 3)) / S];
  for (let j = 0; j < NA; j++)
    for (let k = 0; k < NV; k++) {
      const q = [P(j, k), P(j + 1, k), P(j + 1, k + 1), P(j, k + 1)], u = [reg(j, k), reg(j + 1, k), reg(j + 1, k + 1), reg(j, k + 1)];
      for (const [a, b, c] of [[0, 2, 1], [0, 3, 2]]) {
        // outside faces
        for (const i of [a, b, c]) {
          p.push(...q[i]);
          uv.push(...u[i]);
        }
      }
    }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.computeVertexNormals();
  void n;
  const cloth = twoSided(g, 0.0006);
  // the ring, a twist of wire for the handle, the cloth folded over the ring
  const ring = uvTop(ni(new THREE.TorusGeometry(R0 + 0.001, 0.0024, 5, near ? 32 : 10)).rotateX(Math.PI / 2), FOOD.sootMetal, S, -1, 1, -1, 1);
  const hem = uvReg(ni(new THREE.TorusGeometry(R0 + 0.001, 0.005, 5, near ? 32 : 10)).rotateX(Math.PI / 2).scale(1, 1.6, 1).translate(0, -0.006, 0), FOOD.sock, S);
  const handle = uvTop(tube([[R0, 0, 0], [R0 + 0.05, 0.015, 0], [R0 + 0.16, 0.05, 0], [R0 + 0.175, 0.07, 0], [R0 + 0.165, 0.085, 0]], 0.0022, 16, 5), FOOD.sootMetal, S, -1, 1, -1, 1);
  if (hang === 'pot') {
    // the ring rests on the pot's rim; the cloth goes down inside the mouth
    food(kit, merge([cloth.scale(0.78, 1, 0.78).translate(0, -0.004, 0), ring, handle]), m);
    return;
  }
  // hung by the hook at the handle's end: wire and ring swing down under it, the ring tilted; the
  // cloth hangs plumb from the ring's low side
  const swing = new THREE.Matrix4().makeRotationZ(1.19).multiply(new THREE.Matrix4().makeTranslation(-(R0 + 0.165), -0.085, 0));
  const c = new THREE.Vector3(0, 0, 0).applyMatrix4(swing);
  food(kit, merge([ring, hem, handle]).applyMatrix4(swing), m);
  food(kit, cloth.translate(c.x, c.y - 0.012, c.z), m);
}

// ------------------------------------------------------------------ tins
type Brand = 'condensed' | 'evap' | 'creamer';
const LABEL: Record<Brand, Reg> = { condensed: FOOD.tinCondensed, evap: FOOD.tinEvap, creamer: FOOD.tinCreamer };
/**
 * A tin of milk 75 mm across (`brand` sets the label and the height): 'sealed', 'punched' (two holes in
 * the lid, milk dried round them) or 'open' (the lid cut round and bent back, milk to the brim, a spoon
 * in it). Sealed and punched tins are instanced.
 */
export function milkTin(kit: RoomKit, m: THREE.Matrix4, brand: Brand, state: 'sealed' | 'punched' | 'open' = 'sealed', seed = 1) {
  if (kit.lod > 1) return;
  const near = kit.lod === 0;
  const h = brand === 'evap' ? 0.1 : brand === 'creamer' ? 0.09 : 0.08, r = 0.0375;
  const make = () => {
    const seg = near ? 28 : 8;
    const wall = ni(new THREE.CylinderGeometry(r, r, h, seg, near ? 6 : 1, true)).translate(0, h / 2, 0);
    uvRound(wall, LABEL[brand], 0, h, 1);
    // the label's own uv runs 0..1 round: print panels twice
    const ends = uvTop(ni(lathe([[0.0005, 0.002], [r - 0.004, 0.002], [r - 0.002, 0], [r + 0.0012, 0], [r + 0.0012, 0.004], [r, 0.004]], seg)), FOOD.tinLid, S, -0.04, 0.04, -0.04, 0.04);
    const top = uvTop(ni(lathe([[r, h - 0.004], [r + 0.0012, h - 0.004], [r + 0.0012, h], [r - 0.002, h], [r - 0.004, h - 0.003], [0.0005, h - 0.003]], seg)), state === 'punched' ? FOOD.tinLid : FOOD.tinLid, S, -0.04, 0.04, -0.04, 0.04);
    if (state === 'sealed') {
      // a plain lid: no holes; use the outer ring of the lid painting
      const tp = top.getAttribute('uv') as THREE.BufferAttribute;
      for (let i = 0; i < tp.count; i++) tp.setXY(i, (FOOD.tinLid.x + 10) / S, 1 - (FOOD.tinLid.y + 64) / S);
    }
    return merge([wall, ends, top]);
  };
  if (state !== 'open') {
    kit.inst('tin' + brand + state + (near ? 0 : 1), 'food', make, m);
    return;
  }
  // open: the walls and floor, milk inside, the lid hinged up and back with a jagged edge, a spoon
  const seg = near ? 28 : 8;
  const wall = ni(new THREE.CylinderGeometry(r, r, h, seg, near ? 6 : 1, true)).translate(0, h / 2, 0);
  uvRound(wall, LABEL[brand], 0, h, 1);
  const inner = uvTop(ni(new THREE.CylinderGeometry(r - 0.0008, r - 0.0008, h - 0.004, seg, 1, true)).scale(-1, 1, 1).translate(0, h / 2, 0), FOOD.steelDark, S, -1, 1, -1, 1);
  const rim = uvTop(ni(new THREE.TorusGeometry(r, 0.0013, 4, seg)).rotateX(Math.PI / 2).translate(0, h, 0), FOOD.steelDark, S, -1, 1, -1, 1);
  const milkTop = uvReg(ni(new THREE.CircleGeometry(r - 0.001, seg)).rotateX(-Math.PI / 2).translate(0, h - 0.008, 0), FOOD.milk, S);
  const lid = new THREE.CircleGeometry(r - 0.003, seg).toNonIndexed().rotateX(-Math.PI / 2);
  const lp = lid.getAttribute('position');
  for (let i = 0; i < lp.count; i++) {
    const a = Math.atan2(lp.getZ(i), lp.getX(i)), d = Math.hypot(lp.getX(i), lp.getZ(i));
    const k = d > r - 0.005 ? 1 + 0.06 * (hash2(Math.round(a * 30), 1, seed) - 0.5) : 1;
    lp.setXYZ(i, lp.getX(i) * k, 0, lp.getZ(i) * k);
  }
  const lidG = twoSided(uvTop(lid, FOOD.tinLid, S, -0.04, 0.04, -0.04, 0.04)).translate(0, 0, r - 0.003).rotateX(-1.9).translate(0, h, -r + 0.003);
  food(kit, merge([wall, inner, rim, milkTop, lidG]), m);
  if (near) {
    // the spoon standing in it, milk run down the side under the spoon's lip
    steel(kit, merge([bar([0, h - 0.04, 0.005], [0.012, h + 0.08, 0.025], 0.0025, 6), ni(new THREE.SphereGeometry(0.012, 10, 6)).scale(1, 0.25, 1.4).translate(0, h - 0.045, 0.004)]), m);
    spill(kit, seed % 2 ? 'run' : 'run2', at(m, 0, h * 0.52, r + 0.0011, 0), 0.03, h * 0.98, MILK, 0.95);
  }
}

/** A shallow plastic basin with water in it and open tins stood in it, the old guard against ants. */
export function antMoat(kit: RoomKit, m: THREE.Matrix4, tins: [Brand, 'punched' | 'open', number, number][]) {
  if (kit.lod > 1) return;
  const near = kit.lod === 0;
  const basin = ni(lathe([[0.0005, 0], [0.11, 0], [0.13, 0.045], [0.136, 0.047], [0.137, 0.05], [0.128, 0.048], [0.108, 0.004], [0.0005, 0.004]], near ? 32 : 10, [1, 4]));
  food(kit, swF(basin, FOOD.plasticBlue, 900, 'x'), m);
  if (near) kit.add('glass', ni(new THREE.CircleGeometry(0.122, 32)).rotateX(-Math.PI / 2).translate(0, 0.028, 0).applyMatrix4(m));
  tins.forEach(([b, s, x, z], i) => milkTin(kit, at(m, x, 0.004, z, i * 1.7), b, s, i + 3));
}

// ------------------------------------------------------------------ cloths, bags, rail
/** A wet cloth wrung and dropped in a heap, about 18 x 12 cm, 4 cm high. */
export function rag(kit: RoomKit, m: THREE.Matrix4, r: Reg = FOOD.terry, seed = 1, wet = true) {
  if (kit.lod > 1) return;
  const near = kit.lod === 0;
  const N = near ? 22 : 5;
  const g = quad(0.34, 0.3, N, N).rotateX(-Math.PI / 2);
  uvReg(g, r, S);
  const p = g.getAttribute('position');
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), z = p.getZ(i);
    // bunch toward the middle, ridge it in folds along a twist
    const a = Math.atan2(z, x), d = Math.hypot(x, z);
    const pull = 0.55 + 0.2 * vnoise(Math.cos(a) * 2 + seed, Math.sin(a) * 2, 0, seed);
    const nx = Math.cos(a) * d * pull, nz = Math.sin(a) * d * pull * 0.75;
    const fold = Math.sin((nx * 0.8 + nz) * 60 + 2 * vnoise(nx * 20, nz * 20, 0, seed + 1)) * 0.008;
    const y = 0.032 * Math.max(0, 1 - d / 0.2) ** 0.8 + fold * smooth(0.22, 0.05, d) + 0.004 * (fbm(x * 3 + 1, z * 3 + 1, 3, 2, seed, 0.5, false) - 0.5);
    p.setXYZ(i, nx, Math.max(0.0015, y), nz);
  }
  g.computeVertexNormals();
  food(kit, twoSided(g, 0.0012), m, wet ? '#e8e8e8' : '#ffffff');
  if (near && wet) {
    const q = new THREE.Vector3().setFromMatrixPosition(m);
    spill(kit, 'pool', M(q.x, q.y + 0.0011, q.z, seed, -Math.PI / 2), 0.26, 0.2, WATER, 0.65);
  }
}
/** A cloth hung over a bar that runs along x at the origin: half each side. */
export function hungCloth(kit: RoomKit, m: THREE.Matrix4, r: Reg = FOOD.rag, drop = 0.2, seed = 2) {
  if (kit.lod > 1) return;
  const near = kit.lod === 0;
  const g = quad(0.26, drop * 2, near ? 12 : 3, near ? 20 : 4);
  uvReg(g, r, S);
  const p = g.getAttribute('position');
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), s = p.getY(i) + drop; // 0..2 drop along the cloth
    const side = s < drop ? -1 : 1, t = Math.abs(s - drop) * (side > 0 ? 1 : 0.8 + 0.1 * Math.sin(x * 9));
    const wob = (0.02 * Math.sin(x * 34 + seed + t * 5) + 0.01 * Math.sin(x * 67 + seed * 3)) * smooth(0, 0.08, t) + 0.012 * (vnoise(x * 12, t * 12, 0, seed) - 0.5);
    p.setXYZ(i, x * (1 - 0.08 * t / drop), -t + 0.003 * Math.cos((t / 0.006) * 0), side * (0.008 + wob + 0.01 * t));
  }
  g.computeVertexNormals();
  food(kit, twoSided(g, 0.0008), m);
}
/** Plastic takeaway bags hung by their handles from a nail: a bunch of `n`, red and pink. */
export function bagBundle(kit: RoomKit, m: THREE.Matrix4, n = 14) {
  if (kit.lod > 1) return;
  const near = kit.lod === 0;
  const parts: Geo[] = [];
  const rnd = lcg(n);
  for (let k = 0; k < n; k++) {
    const g = quad(0.13, 0.24, near ? 4 : 1, near ? 8 : 2);
    const p = g.getAttribute('position');
    const tw = (rnd() - 0.5) * 0.5, off = (rnd() - 0.5) * 0.02;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), y = p.getY(i) - 0.12, t = -y / 0.24;
      // gathered at the handles, opening out below, wrinkled
      const wx = x * (0.25 + 0.75 * smooth(0, 0.5, t)), z = 0.01 * Math.sin(x * 50 + k) * t + off;
      p.setXYZ(i, wx * Math.cos(tw) - z * Math.sin(tw), y, wx * Math.sin(tw) + z * Math.cos(tw) + 0.0015 * k);
    }
    g.computeVertexNormals();
    parts.push(tint(twoSided(uvReg(g, FOOD.plasticClear, S), 0.0003), k % 4 === 0 ? '#ffc8d2' : k % 4 === 1 ? '#fff0f2' : k % 4 === 2 ? '#ffffff' : '#ffdbe2'));
  }
  food(kit, merge(parts), m);
}
export interface Hung {
  /** x along the rail */
  x: number;
  what: 'sock' | 'ladle' | 'tongs' | 'strainer' | 'cloth' | 'mug';
}
/** A round steel rail on two stand-offs from the wall (wall at -z), S-hooks, and things on them. Along x, w long. */
export function hangRail(kit: RoomKit, m: THREE.Matrix4, w: number, items: Hung[]) {
  if (kit.lod > 1) return;
  const near = kit.lod === 0;
  steel(kit, bar([-w / 2, 0, 0.05], [w / 2, 0, 0.05], 0.008, near ? 12 : 6), m);
  for (const x of [-w / 2 + 0.04, w / 2 - 0.04]) {
    steel(kit, bar([x, 0, 0], [x, 0, 0.05], 0.006, 8), m);
    if (near) steel(kit, cyl(0.025, 0.004, 14).rotateX(Math.PI / 2).translate(x, 0, 0.002), m);
  }
  if (!near) return;
  items.forEach((it, i) => {
    const hk = at(m, it.x, 0, 0.05);
    steel(kit, tube([[0, 0.012, -0.004], [0, 0.017, 0.006], [0, 0.0, 0.012], [0, -0.03, 0.004], [0, -0.045, -0.006], [0, -0.04, -0.014]], 0.0018, 14, 4), hk);
    const h0 = at(hk, 0, -0.045, -0.004);
    if (it.what === 'sock') kopiSock(kit, at(h0, 0, 0, 0, Math.PI / 2), 'hook', 11 + i);
    else if (it.what === 'ladle') steel(kit, merge([bar([0, 0, 0], [0, -0.3, 0.01], 0.004, 6), ni(lathe([[0.0005, -0.045], [0.04, -0.035], [0.045, 0.0], [0.043, 0.001], [0.038, -0.03], [0.0005, -0.04]], 18)).translate(0, -0.3, 0.05)]), h0, { dent: [0.0008, 0.03] });
    else if (it.what === 'tongs') steel(kit, merge([tube([[0, 0, 0], [-0.012, -0.03, 0.004], [-0.018, -0.25, 0.006]], 0.0035, 8, 4).scale(1, 1, 2), tube([[0, 0, 0], [0.012, -0.03, 0.004], [0.016, -0.25, 0.006]], 0.0035, 8, 4).scale(1, 1, 2)]), h0);
    else if (it.what === 'strainer') steel(kit, merge([bar([0, 0, 0], [0, -0.16, 0.01], 0.003, 6), ni(lathe([[0.0005, -0.05], [0.035, -0.04], [0.045, 0], [0.0005, 0]], 16)).translate(0, -0.2, 0.05)]), h0);
    else if (it.what === 'cloth') hungCloth(kit, at(h0, 0, -0.005, 0), FOOD.rag, 0.18, 5 + i);
    else if (it.what === 'mug') food(kit, uvRound(ni(lathe([[0.0005, 0], [0.04, 0], [0.042, 0.09], [0.038, 0.09], [0.036, 0.004], [0.0005, 0.004]], 18)), FOOD.enamel, -0.01, 0.1).rotateX(Math.PI).translate(0, -0.02, 0.04), h0);
  });
}
export { softBox };

/**
 * A sit-on sink bowl 40 x 34 cm in the bench top, a gooseneck tap on the upstand, a drain, scale round
 * the waste and a film of water. Origin at the top's surface over the bowl's middle.
 */
export function sinkBowl(kit: RoomKit, m: THREE.Matrix4, seed = 3) {
  if (kit.lod > 1) return;
  const near = kit.lod === 0;
  const w = 0.46, d = 0.4, dep = 0.17;
  // the rim frame, then the bowl turned inside out so its inner faces show
  for (const z of [-d / 2 + 0.015, d / 2 - 0.015]) steel(kit, panel(w, 0.004, 0.03, 0.05).translate(0, 0.002, z), m, { seed });
  for (const x of [-w / 2 + 0.015, w / 2 - 0.015]) steel(kit, panel(0.03, 0.004, d - 0.06, 0.05).translate(x, 0.002, 0), m, { seed });
  const basin = panel(w - 0.06, dep, d - 0.06, near ? 0.04 : 0.5).translate(0, -dep / 2 + 0.001, 0);
  const bp = basin.getAttribute('position'), bn = basin.getAttribute('normal');
  for (let i = 0; i < bp.count; i += 3) {
    for (const k of [0, 1, 2]) bn.setXYZ(i + k, -bn.getX(i + k), -bn.getY(i + k), -bn.getZ(i + k));
    const t = [bp.getX(i + 1), bp.getY(i + 1), bp.getZ(i + 1)];
    bp.setXYZ(i + 1, bp.getX(i + 2), bp.getY(i + 2), bp.getZ(i + 2));
    bp.setXYZ(i + 2, t[0], t[1], t[2]);
  }
  steel(kit, basin, m, { seed, dent: [0.0008, 0.1], shade: (_x, y) => 0.45 + 0.55 * smooth(-0.17, 0.0, y - new THREE.Vector3().setFromMatrixPosition(m).y) });
  if (!near) return;
  // waste: a dark ring and a scale stain round it
  food(kit, uvTop(ni(new THREE.RingGeometry(0.012, 0.03, 20)).rotateX(-Math.PI / 2).translate(0, -dep + 0.003, 0), FOOD.steelDark, S, -1, 1, -1, 1), m);
  food(kit, uvTop(ni(new THREE.CircleGeometry(0.012, 12)).rotateX(-Math.PI / 2).translate(0, -dep + 0.0031, 0), FOOD.rubberBlack, S, -1, 1, -1, 1), m);
  spill(kit, 'pool2', at(m, 0.02, -dep + 0.0035, 0.01, 0.4, -Math.PI / 2), 0.3, 0.26, WATER, 0.5);
  spill(kit, 'ring', at(m, 0, -dep + 0.0036, 0, 0, -Math.PI / 2), 0.09, 0.09, '#d8d2c0', 0.5);
  // the tap: a pillar on the upstand line, a swan neck, a lever
  const tz = -d / 2 - 0.03;
  steel(kit, merge([cyl(0.022, 0.03, 14).translate(0, 0, tz), tube([[0, 0.03, tz], [0, 0.25, tz], [0, 0.3, tz + 0.06], [0, 0.26, tz + 0.13], [0, 0.21, tz + 0.13]], 0.011, 24, 10), bar([0.02, 0.05, tz], [0.09, 0.075, tz], 0.007, 6)]), m, { seed, colour: '#ffffff' });
  // a sponge and a bottle of dish soap on the rim
  food(kit, swF(softBox(0.09, 0.028, 0.06, 0.008, 3).translate(w / 2 - 0.07, 0.016, -d / 2 + 0.05), FOOD.plasticBlue, 1200, 'x'), m, '#7fbf5a');
  food(kit, swF(ni(lathe([[0.0005, 0], [0.03, 0], [0.032, 0.14], [0.014, 0.17], [0.012, 0.19], [0.0005, 0.19]], 14)).translate(-w / 2 + 0.05, 0.004, -d / 2 + 0.045), FOOD.plasticClear, 900, 'y'), m, '#b8e070');
}

/** The egg boiler: a dented stainless pot on a hot plate, lid off and leant on it, a wire basket of eggs hooked on the rim, a kitchen timer. */
export function eggPot(kit: RoomKit, m: THREE.Matrix4, seed = 6) {
  if (kit.lod > 1) return;
  const near = kit.lod === 0;
  const seg = near ? 40 : 10;
  food(kit, swF(ni(lathe([[0.0005, 0], [0.12, 0], [0.125, 0.005], [0.125, 0.035], [0.12, 0.04], [0.0005, 0.04]], seg, [1, 3])), FOOD.castIron, 900), m);
  const pot = ni(lathe([[0.0005, 0.04], [0.1, 0.04], [0.108, 0.048], [0.11, 0.21], [0.116, 0.216], [0.112, 0.22], [0.105, 0.212], [0.103, 0.052], [0.0005, 0.05]], seg, [1, 2, 4, 6]));
  steel(kit, pot, m, { seed, dent: [0.0015, 0.05, 16], shade: (_x, y) => 0.6 + 0.4 * smooth(0.0, 0.1, y - new THREE.Vector3().setFromMatrixPosition(m).y) });
  // lid leant against the pot's side
  steel(kit, ni(lathe([[0.114, 0], [0.1, 0.012], [0.05, 0.026], [0.0005, 0.028]], seg)).rotateX(-1.35).translate(0.0, 0.13, -0.15), m, { seed: seed + 1, dent: [0.001, 0.05, 10] });
  if (!near) return;
  food(kit, uvTop(cyl(0.012, 0.018, 10).translate(0, 0.028, 0).rotateX(-1.35).translate(0.0, 0.13, -0.15), FOOD.rubberBlack, S, -1, 1, -1, 1), m);
  // water, steam-fogged
  kit.add('glass', ni(new THREE.CircleGeometry(0.103, 32)).rotateX(-Math.PI / 2).translate(0, 0.18, 0).applyMatrix4(m));
  // the basket: a wire ring and mesh with three eggs, hooked over the rim
  const wires: Geo[] = [ni(new THREE.TorusGeometry(0.045, 0.002, 4, 18)).rotateX(Math.PI / 2).translate(0.05, 0.19, 0.0), bar([0.095, 0.19, 0.0], [0.12, 0.23, 0.0], 0.002, 4), bar([0.12, 0.23, 0.0], [0.12, 0.2, 0.0], 0.002, 4)];
  for (let k = 0; k < 6; k++) wires.push(tube([[0.07 + 0.05 * Math.cos(k), 0.21, 0.02 + 0.05 * Math.sin(k)], [0.07 + 0.03 * Math.cos(k), 0.17, 0.02 + 0.03 * Math.sin(k)], [0.07, 0.165, 0.02]], 0.0012, 6, 3));
  food(kit, uvTop(merge(wires), FOOD.sootMetal, S, -1, 1, -1, 1), m);
  for (const [x, z] of [[0.055, 0.01], [0.085, 0.03], [0.065, 0.045]]) food(kit, swF(ni(new THREE.SphereGeometry(0.022, 14, 10)).scale(1, 1.28, 1).translate(x, 0.195, z), FOOD.egg, 1500, 'y'), m);
  // a wind-up timer
  food(kit, swF(merge([softBox(0.07, 0.07, 0.035, 0.012, 3).translate(0, 0.035, 0), cyl(0.024, 0.01, 14).rotateX(Math.PI / 2).translate(0, 0.04, 0.02)]).translate(0.22, 0, 0.12), FOOD.plasticRed, 1200, 'x'), m, '#ffffff');
}
/** Sugar in a lidded plastic tub, lid off and beside it, a steel scoop in the sugar, grains spilt. */
export function sugarTub(kit: RoomKit, m: THREE.Matrix4) {
  if (kit.lod > 1) return;
  const near = kit.lod === 0;
  const seg = near ? 30 : 10;
  food(kit, swF(ni(lathe([[0.0005, 0], [0.075, 0], [0.09, 0.14], [0.093, 0.143], [0.09, 0.146], [0.086, 0.14], [0.071, 0.006], [0.0005, 0.005]], seg, [1, 3])), FOOD.plasticClear, 900, 'y'), m, '#f2efe6');
  if (!near) return;
  const top = ni(new THREE.CircleGeometry(0.083, 24)).rotateX(-Math.PI / 2);
  const tp = top.getAttribute('position');
  for (let i = 0; i < tp.count; i++) tp.setY(i, 0.1 + 0.012 * (1 - Math.hypot(tp.getX(i), tp.getZ(i)) / 0.083) + 0.004 * (vnoise(tp.getX(i) * 60, tp.getZ(i) * 60, 0, 3) - 0.5));
  top.computeVertexNormals();
  food(kit, uvTop(top, FOOD.sugar, S, -0.09, 0.09, -0.09, 0.09), m);
  food(kit, swF(ni(lathe([[0.0005, 0.008], [0.092, 0.008], [0.095, 0], [0.097, 0], [0.097, 0.014], [0.0005, 0.015]], seg)).translate(0.2, 0, 0.04), FOOD.plasticRed, 900, 'x'), m);
  steel(kit, merge([ni(new THREE.CylinderGeometry(0.024, 0.02, 0.06, 14, 1, true)).rotateZ(1.0).translate(0.02, 0.11, 0), bar([0.045, 0.125, 0], [0.11, 0.17, 0], 0.005, 6)]), m);
  crumbsOf(kit, m, FOOD.sugar, 0.25, 0.2, 60, 7);
}
/** Small grains (sugar, salt) strewn round the origin. */
export function crumbsOf(kit: RoomKit, m: THREE.Matrix4, r: Reg, w: number, d: number, n: number, seed: number) {
  if (kit.lod) return;
  const rnd = lcg(seed);
  for (let k = 0; k < n; k++) {
    const x = (rnd() - 0.5) * w, z = (rnd() - 0.5) * d;
    kit.inst('grain', 'food', () => uvTop(new THREE.BoxGeometry(0.0012, 0.0008, 0.0012).toNonIndexed().translate(0, 0.0004, 0), r, S, -1, 1, -1, 1), at(m, x, 0, z, rnd() * 3));
  }
}
/** Under-counter chiller front in stainless: two doors with gaskets and long pulls, a louvred vent, a lit thermostat. Faces +z, floor origin. */
export function chillerDoors(kit: RoomKit, m: THREE.Matrix4, w = 1.2, h = 0.8, seed = 9) {
  if (kit.lod > 1) return;
  const near = kit.lod === 0;
  for (const sx of [-1, 1]) {
    const dm = at(m, (sx * w) / 4, 0.14, 0.02);
    steel(kit, panel(w / 2 - 0.012, h - 0.18, 0.004, near ? 0.03 : 0.5).translate(0, (h - 0.18) / 2, 0.01), dm, { seed: seed + sx, dent: [0.0009, 0.1, 4], shade: (_x, y) => 0.8 + 0.2 * smooth(0, 0.3, y - new THREE.Vector3().setFromMatrixPosition(m).y) });
    if (near) {
      food(kit, uvTop(box(w / 2 - 0.004, h - 0.172, 0.008).translate(0, (h - 0.18) / 2, 0.003), FOOD.rubberBlack, S, -1, 1, -1, 1), dm);
      steel(kit, merge([box(0.018, 0.42, 0.012).translate(-sx * 0.2, (h - 0.18) * 0.55, 0.03), box(0.018, 0.02, 0.022).translate(-sx * 0.2, (h - 0.18) * 0.55 + 0.2, 0.02), box(0.018, 0.02, 0.022).translate(-sx * 0.2, (h - 0.18) * 0.55 - 0.2, 0.02)]), dm, { seed });
    }
  }
  steel(kit, panel(w, 0.12, 0.003, 0.04).translate(0, 0.07, 0.01), m, { seed, shade: () => 0.7 });
  if (near) {
    for (let k = 0; k < 7; k++) food(kit, uvTop(box(w - 0.2, 0.006, 0.006).translate(0, 0.035 + k * 0.012, 0.015), FOOD.rubberBlack, S, -1, 1, -1, 1), m);
    kit.add('lamp', box(0.05, 0.018, 0.002).translate(w / 2 - 0.09, h - 0.03, 0.014).applyMatrix4(m));
  }
}
/**
 * A wall shelf of folded stainless: the board with its front edge turned down 30 mm and its back turned
 * up against the wall, on pressed brackets. x across, origin on the wall under the board's back edge, front +z.
 */
export function steelShelf(kit: RoomKit, m: THREE.Matrix4, w: number, d: number, seed = 12) {
  if (kit.lod > 1) return;
  const near = kit.lod === 0;
  steel(kit, panel(w, 0.0015, d, 0.06).translate(0, 0.0008, d / 2), m, { seed, dent: [0.001, 0.2, 1.5] });
  steel(kit, panel(w, 0.032, 0.0015, 0.06).translate(0, -0.015, d), m, { seed, dent: [0.0006, 0.1, 3] });
  if (near) {
    steel(kit, bar([-w / 2, -0.031, d - 0.002], [w / 2, -0.031, d - 0.002], 0.0016, 4), m, { seed });
    steel(kit, panel(w, 0.03, 0.0015, 0.06).translate(0, 0.015, 0.001), m, { seed });
  }
  for (const x of [-w / 2 + 0.12, 0, w / 2 - 0.12]) {
    // a bracket: a folded angle, the gusset filling the corner
    const sh = new THREE.Shape([new THREE.Vector2(0, 0), new THREE.Vector2(d * 0.85, 0), new THREE.Vector2(d * 0.85, -0.02), new THREE.Vector2(0.02, -d * 0.65), new THREE.Vector2(0, -d * 0.65)]);
    const g = new THREE.ExtrudeGeometry(sh, { depth: 0.003, bevelEnabled: false }).toNonIndexed().rotateY(-Math.PI / 2).translate(x + 0.0015, 0, 0);
    steel(kit, g, m, { seed: seed + 1 });
    if (near) steel(kit, panel(0.03, 0.0015, d * 0.85, 0.05).translate(x, -0.001, d * 0.425), m, { seed });
  }
}

// ------------------------------------------------------------------ clutter
/** A plastic tub of teaspoons standing bowl up. */
export function spoonTub(kit: RoomKit, m: THREE.Matrix4, n = 16, seed = 3) {
  if (kit.lod > 1) return;
  food(kit, swF(ni(lathe([[0.0005, 0], [0.04, 0], [0.046, 0.1], [0.048, 0.102], [0.044, 0.1], [0.038, 0.004], [0.0005, 0.004]], 18)), FOOD.plasticBlue, 900, 'y'), m, '#d8e8ff');
  if (kit.lod) return;
  const rnd = lcg(seed);
  const sp: Geo[] = [];
  for (let k = 0; k < n; k++) {
    const a = rnd() * 6.3, r = rnd() * 0.025, tilt = 0.12 + rnd() * 0.25;
    const g = merge([box(0.005, 0.12, 0.0015).translate(0, 0.06, 0), ni(new THREE.SphereGeometry(0.011, 8, 5)).scale(0.9, 1.5, 0.3).translate(0, 0.13, 0)]);
    sp.push(g.rotateX(tilt).rotateY(a).translate(Math.cos(a) * r, 0.005, Math.sin(a) * r));
  }
  steel(kit, merge(sp), m, { seed });
}
/** A stack of clear plastic takeaway cups, mouth down. */
export function cupStack(kit: RoomKit, m: THREE.Matrix4, n = 20) {
  if (kit.lod > 1) return;
  const h = 0.12 + n * 0.006;
  food(kit, swF(ni(lathe([[0.0005, h], [0.03, h], [0.032, h - 0.004], [0.045, 0.006], [0.047, 0], [0.043, 0]], 20)), FOOD.plasticClear, 900, 'y'), m, '#f4f6f4');
  if (kit.lod) return;
  const rings: Geo[] = [];
  for (let k = 0; k < n; k++) rings.push(ni(new THREE.TorusGeometry(0.046 - k * 0.0002, 0.0012, 3, 20)).rotateX(Math.PI / 2).translate(0, 0.004 + k * 0.006, 0));
  food(kit, swF(merge(rings), FOOD.plasticClear, 900, 'y'), m, '#dfe4e0');
}
/** A square kopi-powder tin (24 cm, 34 cm tall), lid pressed on, label pasted round. */
export function powderTin(kit: RoomKit, m: THREE.Matrix4, seed = 5) {
  if (kit.lod > 1) return;
  const near = kit.lod === 0;
  const w = 0.24, h = 0.34;
  const body = panel(w, h, w, near ? 0.04 : 1).translate(0, h / 2, 0);
  const p = body.getAttribute('position'), nn = body.getAttribute('normal');
  const uv = new Float32Array(p.count * 2);
  for (let i = 0; i < p.count; i++) {
    const side = Math.abs(nn.getY(i)) < 0.5;
    const u = Math.abs(nn.getX(i)) > 0.5 ? p.getZ(i) / w + 0.5 : p.getX(i) / w + 0.5, v = 1 - p.getY(i) / h;
    const [a, b] = side && v > 0.25 && v < 0.85 ? [(FOOD.powderLabel.x + 2 + u * (FOOD.powderLabel.w - 4)) / S, 1 - (FOOD.powderLabel.y + 2 + ((v - 0.25) / 0.6) * (FOOD.powderLabel.h - 4)) / S] : [(FOOD.tinLid.x + 10) / S, 1 - (FOOD.tinLid.y + 64) / S];
    uv[i * 2] = a;
    uv[i * 2 + 1] = b;
  }
  body.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  if (near) dent(body, 0.0012, 0.08, seed, 6);
  food(kit, body, m);
  if (near) food(kit, uvTop(panel(w + 0.006, 0.02, w + 0.006, 0.06).translate(0, h + 0.008, 0), FOOD.tinLid, S, -0.4, 0.4, -0.4, 0.4), m);
}
/** A round tin of malted drink powder, 1.5 kg. Instanced. */
export function maltTin(kit: RoomKit, m: THREE.Matrix4) {
  if (kit.lod > 1) return;
  kit.inst('malt' + kit.lod, 'food', () => {
    const wall = uvRound(ni(new THREE.CylinderGeometry(0.065, 0.065, 0.2, kit.lod ? 10 : 30, 1, true)).translate(0, 0.1, 0), FOOD.maltLabel, 0, 0.2);
    const lid = uvTop(ni(lathe([[0.066, 0.2], [0.068, 0.2], [0.068, 0.215], [0.0005, 0.216]], kit.lod ? 10 : 30)), FOOD.plasticRed, S, -1, 1, -1, 1);
    return merge([wall, lid]);
  }, m, '#ffffff');
}

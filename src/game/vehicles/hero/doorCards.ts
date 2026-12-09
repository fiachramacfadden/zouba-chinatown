// Hero taxi cabin: the door trim panels, modelled over the plain offset skins the shell gives the doors.
// Each is one moulded sheet whose rows follow its own lines (armrest edge, pocket lip), with the fittings set on
// it: pull pocket and grip, inner release in its bezel, window switches, speaker grille, map pocket with a bottle
// recess, cloth insert, courtesy reflector. They belong to the door nodes and swing with the doors. Layout read
// off the dated photographs of the XW50 cabin (look-only set).
import * as THREE from 'three';
import type { MatKey, NodeKey } from './types';
import { G, Kit, ax, bezel, box, bump, cardDepth, clamp, cmat, decal, doorBZ, doorFrontZ, doorRearZ, ellipse, grid, lathe, lerp, mFabricBolster, normalTex, prism, rbox, rpoly, rrect, skinX, sstep, tnoise, worn } from './seats';
import type { P2, V3 } from './seats';
import { M4, frame, icon, key, mGrille, mLabel } from './dash';
import { BELT } from './skin';

type Mat = MatKey | THREE.Material;
const { T4, tr, rotX } = M4;

/** Moulded skin of the cards: soft-touch grain, scuffed low down where shoes catch it. */
const mCard = () => cmat('doorCard', () => { const a = tnoise(96, 93), b = tnoise(200, 94); return new THREE.MeshPhysicalMaterial({ color: '#1b1c1f', roughness: 0.8, normalMap: normalTex('doorCardN', 256, (x, y) => a(x, y) * 0.5 + b(x, y) * 0.5, 2, 1 / 0.045), normalScale: new THREE.Vector2(0.4, 0.4) }); }, 'scuff');

/** Height of the belt line (foot of the side glass) at z. */
function beltY(z: number) {
  const t = BELT;
  for (let i = 0; i < t.length - 1; i++) if (z >= t[i + 1][0]) { const f = clamp((z - t[i + 1][0]) / (t[i][0] - t[i + 1][0])); return lerp(t[i + 1][2], t[i][2], f); }
  return t[t.length - 1][2];
}
/** A point `d` inside the body side, measured as the shell measures its own door cards: along the skin's normal
 *  from the skin point at side-view position (z, y). Returns the point and the unit normal (outward). */
function onSide(z: number, y: number, d: number): { p: V3; n: V3 } {
  const h = 0.03, dy = (skinX(z, y + h) - skinX(z, y - h)) / (2 * h), dz = (skinX(z + h, y) - skinX(z - h, y)) / (2 * h);
  const l = Math.hypot(1, dy, dz), n: V3 = [1 / l, -dy / l, -dz / l];
  return { p: [skinX(z, y) - n[0] * d, y - n[1] * d, z - n[2] * d], n };
}

interface Door {
  node: NodeKey; right: NodeKey;
  /** front and rear edges of the trim panel at height y, its foot */
  zF: (y: number) => number; zR: (y: number) => number; yB: number;
  /** top of the armrest along the door */
  armY: (z: number) => number;
  /** pull pocket in the armrest, map pocket, speaker centre and radius, inner release centre, switch pack centre z */
  scoop: [number, number]; pocket: [number, number]; spk: [number, number, number]; rel: [number, number]; sw: number;
}

function card(k: Kit, d: Door, driverSwitches: boolean) {
  const hero = k.hero;
  const top = (z: number) => beltY(z) - 0.052;
  const arm = (z: number) => Math.min(d.armY(z), top(z) - 0.05);
  const inScoop = (z: number) => sstep(d.scoop[0] - 0.012, d.scoop[0] + 0.012, z) * sstep(d.scoop[1] + 0.012, d.scoop[1] - 0.012, z);
  const inPocket = (z: number) => sstep(d.pocket[0] - 0.03, d.pocket[0] + 0.01, z) * sstep(d.pocket[1] + 0.03, d.pocket[1] - 0.01, z);
  // rows: [height, depth beyond the shell's own card] down the panel at z; the rows follow the armrest and the pocket lip
  const D_UP = 0.007, D_ARM = 0.022, D_LOW = 0.012, D_PK = 0.042;
  const rows = (z: number): P2[] => {
    const yT = top(z), a = arm(z), sc = inScoop(z), pk = inPocket(z), yB = d.yB;
    // the shell's card bulges 55 mm between 0.6 and 0.75: this panel's armrest stands outside that everywhere
    const out: P2[] = [];
    const n1 = k.n(9, 3);
    for (let i = 0; i <= n1; i++) out.push([lerp(yT, a + 0.02, i / n1), D_UP + 0.003 * Math.sin((i / n1) * Math.PI)]);
    // the roll over the armrest's inboard edge; in the pull pocket the top is bitten away down to a floor
    const bite = 0.05 * sc;
    out.push([a + 0.012, D_UP + 0.006 * (1 - sc)], [a + 0.004, D_UP + (D_ARM + 0.05) * 0.5 * (1 - sc)], [a - 0.002, D_UP + (D_ARM + 0.05) * 0.86 * (1 - sc) + 0.002 * sc], [a - 0.012, lerp(D_ARM + 0.056, D_UP + 0.004, sc)]);
    out.push([a - 0.03, lerp(D_ARM + 0.058, D_UP + 0.004, sc)], [a - 0.03 - bite * 0.6, lerp(D_ARM + 0.058, D_UP + 0.012, sc)], [a - 0.034 - bite, D_ARM + 0.058], [a - 0.075, D_ARM + 0.056]);
    // underside of the armrest back to the lower panel
    out.push([a - 0.092, D_ARM + 0.046], [a - 0.108, D_ARM + 0.022], [a - 0.125, D_LOW + 0.006], [a - 0.15, D_LOW]);
    const p1 = Math.min(0.452, a - 0.19), n2 = k.n(5, 2);
    for (let i = 1; i <= n2; i++) out.push([lerp(a - 0.15, p1, i / n2), D_LOW]);
    // pocket lip, face, and the roll under the foot of the panel
    out.push([p1 - 0.006, D_LOW + (D_PK - D_LOW) * 0.55 * pk], [p1 - 0.014, D_LOW + (D_PK - D_LOW) * 0.92 * pk], [p1 - 0.026, lerp(D_LOW, D_PK, pk)]);
    const n3 = k.n(4, 2);
    for (let i = 1; i <= n3; i++) out.push([lerp(p1 - 0.026, yB + 0.035, i / n3), lerp(D_LOW, D_PK - 0.004 * (i / n3), pk)]);
    out.push([yB + 0.018, lerp(D_LOW, D_PK * 0.75, pk)], [yB + 0.006, D_LOW * 0.5], [yB, -0.02]);
    return out;
  };
  const NV = rows(0).length - 1, NU = k.n(54, 14);
  const pt = (u: number, j: number): V3 => {
    // find the row's own z: the panel's edges lean with the door's cut lines
    let y = d.yB + 0.3, z = 0, r: P2[] = [];
    for (let it = 0; it < 3; it++) { z = lerp(d.zR(y), d.zF(y), u); r = rows(z); y = r[j][0]; }
    // the edges roll back to the shell's card so no gap shows at the door's ends
    const e = 1 - Math.sqrt(Math.max(0, 1 - clamp(1 - Math.min(u, 1 - u) / 0.035) ** 2));
    return onSide(z, y, cardDepth(y) + lerp(r[j][1], -0.02, e)).p;
  };
  const g = grid((u, v) => pt(u, Math.round(v * NV)), NU, NV, true, (u, v) => [u * 1.1, v * 0.62]);
  // cloth insert at elbow height, between the armrest and the waist; the rest is the moulded skin
  g.grp = [];
  const n1 = k.n(9, 3);
  for (let j = 0; j < NV; j++) for (let i = 0; i < NU; i++) { const u = (i + 0.5) / NU, id = j >= 1 && j < n1 - 0 && u > 0.1 && u < 0.72 ? 1 : 0; g.grp.push(id, id); }
  g.crease = 55;
  const both = (m: Mat, q: G, tp = false) => { k.put(m, q.mirror(), d.right, tp); k.put(m, q, d.node, tp); };
  both(mCard(), g.part(0));
  both(mFabricBolster(), g.part(1));
  if (k.lod > 1) return;
  /** A frame on the panel at side-view (z, y), `lift` further into the cabin: x toward the car's nose, y up, z into the cabin. */
  const at = (z: number, y: number, lift: number, tilt = 0) => { const s = onSide(z, y, lift); return T4(frame(s.p, [-s.n[0], -s.n[1], -s.n[2]]), rotX(tilt)); };
  const lowAt = (z: number, y: number, extra = 0) => at(z, y, cardDepth(y) + D_LOW + extra);

  // ---- pull pocket: dark lining, and the grip bar that the hand closes on
  {
    const zc = (d.scoop[0] + d.scoop[1]) / 2, len = d.scoop[1] - d.scoop[0], a = arm(zc);
    const bar = box(ax(-len / 2 - 0.012, len / 2 + 0.012, k.n(6, 2), 0.008, 2), ax(-0.05, 0.004, 2, 0.008, 2), ax(-0.011, 0, 1, 0.006, 2), 0.008);
    both(mCard(), bar.xf(at(zc, a - 0.004, cardDepth(a) + D_ARM + 0.058)));
    if (hero) both('primerBlack', decal(len - 0.01, 0.03).xf(T4(at(zc, a - 0.052, cardDepth(a) + D_UP + 0.03), rotX(-Math.PI / 2))));
  }
  // ---- inner release: a bright lever lying in a dark recessed bezel
  {
    const M = at(d.rel[0], d.rel[1], cardDepth(d.rel[1]) + D_UP + 0.001, 0);
    const o = rpoly([[-0.07, -0.024], [0.062, -0.03], [0.07, 0.024], [-0.062, 0.03]], 0.016, hero ? 5 : 2);
    both('blackSatin', bezel(o, [[-0.006, -0.004], [-0.006, 0.005], [-0.004, 0.008], [-0.001, 0.008], [0.002, 0.006], [0.005, -0.001]]).xf(M));
    both('primerBlack', prism(inset5(o), -0.002, 0.0002, 0).xf(M));
    const lever = box(ax(-0.05, 0.042, k.n(5, 2), 0.006, 2), ax(-0.011, 0.011, 1, 0.005, 2), ax(0, 0.009, 1, 0.004, 2), 0.006).warp((p) => [p[0], p[1] + 0.004 * (p[0] / 0.05), p[2] + 0.01 * sstep(0.0, 0.042, p[0]) * (p[2] > 0.004 ? 1 : 0.4)]);
    both('chrome', lever.xf(M));
    if (hero) both('blackGrain', rbox(0.014, 0.012, 0.006, 0.003, 1, 1).at(-0.052, -0.004, 0.004).xf(M));
  }
  // ---- window switches on the armrest, on a gloss plate tipped toward the hand
  {
    const a = arm(d.sw);
    const M = T4(at(d.sw, a + 0.002, cardDepth(a) + D_ARM + 0.03), rotX(-Math.PI / 2 + 0.22));
    const n = driverSwitches ? 2 : 1, L = driverSwitches ? 0.15 : 0.085;
    const plate = (mir: boolean) => {
      const out: [Mat, G, boolean][] = [];
      const add = (m: Mat, q: G, tp = false) => out.push([m, q.xf(M), tp]);
      add(worn('blackGloss', 'prints'), prism(rrect(L, 0.056, 0.01, 4), -0.004, 0.003, 0.0012));
      for (let i = 0; i < n * (driverSwitches ? 2 : 1); i++) {
        const x = driverSwitches ? 0.036 - Math.floor(i / 2) * 0.036 : 0.012, y = driverSwitches ? (i % 2 ? -0.012 : 0.012) : 0;
        const sw = box(ax(-0.013, 0.013, 1, 0.003, 2), ax(-0.009, 0.009, 1, 0.003, 2), ax(0, 0.007, 1, 0.003, 2), 0.003).warp((p) => [p[0], p[1], p[2] > 0.003 ? p[2] + 0.004 * (p[0] / 0.013) : p[2]]);
        add('blackSatin', sw.at(x, y, 0.003));
        if (hero) add('satinMetal', rbox(0.004, 0.014, 0.001, 0.0004, 1, 1).at(x + 0.008, y, 0.0125));
      }
      if (driverSwitches) {
        // door lock, window lock and the mirror pad
        for (const [x, ic] of [[-0.036, 'lock'], [-0.06, 'win']] as [number, 'lock' | 'win'][]) {
          add('blackSatin', prism(rrect(0.018, 0.018, 0.003, 3), 0.002, 0.0055, 0.0008).at(x, 0.012, 0));
          if (hero) add(mLabel(), decal(0.012, 0.012, icon(ic)).at(x, 0.012, 0.0058), true);
        }
        add('blackSatin', lathe([[0, 0], [0.0095, 0], [0.0095, 0.004], [0.008, 0.0052], [0, 0.0055]], hero ? 20 : 8).cr(50).rx(Math.PI / 2).at(-0.048, -0.012, 0.003));
        if (hero) add(mLabel(), decal(0.013, 0.013, icon('dpad')).at(-0.048, -0.012, 0.0087), true);
      }
      void mir;
      return out;
    };
    if (driverSwitches) { for (const [m, q, tp] of plate(true)) k.put(m, q.mirror(), d.right, tp); for (const [m, q, tp] of key1(M)) k.put(m, q, d.node, tp); }
    else for (const [m, q, tp] of plate(false)) both(m, q, tp);
  }
  // ---- speaker: a perforated grille, slightly domed, in a moulded ring
  {
    const [z, y, r] = d.spk, M = lowAt(z, y, 0.001);
    const o = ellipse(r, r * 0.94, hero ? 36 : 14);
    const dome = prism(o, -0.004, 0.004, 0.003).warp((p) => [p[0], p[1], p[2] > 0 ? p[2] + 0.006 * (1 - (p[0] * p[0] + p[1] * p[1]) / (r * r)) : p[2]]);
    both(mGrille(), dome.xf(M));
    both(mCard(), bezel(o, [[-0.012, -0.004], [-0.011, 0.003], [-0.007, 0.006], [-0.002, 0.006], [0.001, 0.004]]).xf(M));
  }
  // ---- map pocket: the dark mouth along its lip, and the round bottle recess at its forward end
  {
    const [z0, z1] = d.pocket, zc = (z0 + z1) / 2, p1 = Math.min(0.452, arm(zc) - 0.19);
    const M = T4(at(zc, p1 - 0.008, cardDepth(p1) + D_LOW + 0.014), rotX(-Math.PI / 2 + 0.1));
    both('primerBlack', prism(rrect(z1 - z0 - 0.03, 0.024, 0.01, 4), 0, 0.0012, 0).xf(M));
    if (hero) both(mCard(), bezel(rrect(z1 - z0 - 0.03, 0.024, 0.01, 4), [[-0.004, -0.002], [-0.004, 0.002], [-0.002, 0.0035], [0.0005, 0.0025]]).xf(M));
    const B = lowAt(z1 - 0.07, p1 - 0.075, D_PK - D_LOW - 0.006);
    both(mCard(), lathe([[0.046, -0.002], [0.046, 0.004], [0.042, 0.008], [0.036, 0.004], [0.034, -0.004]], hero ? 28 : 12).cr(60).rx(Math.PI / 2).xf(B));
  }
  // ---- courtesy reflector at the foot of the trailing edge
  {
    const z = d.zR(d.yB + 0.09) + 0.075, M = lowAt(z, d.yB + 0.085, 0.0005);
    both('blackGrain', prism(rrect(0.058, 0.026, 0.006, 3), -0.002, 0.002, 0.001).xf(M));
    both(cmat('doorReflex', () => new THREE.MeshPhysicalMaterial({ color: '#a80f14', roughness: 0.12, clearcoat: 1, clearcoatRoughness: 0.05, normalMap: normalTex('reflexN', 64, (x, y) => Math.max(Math.abs(((x * 8) % 1) - 0.5), Math.abs(((y * 8) % 1) - 0.5)), 3, 1 / 0.02) })), prism(rrect(0.05, 0.019, 0.004, 3), 0, 0.0035, 0.001).xf(M));
  }
  void bump;
}
/** The single window switch of a passenger door, as [material, mesh, see-through] triples in the plate's frame. */
function key1(M: THREE.Matrix4): [Mat, G, boolean][] {
  const out: [Mat, G, boolean][] = [];
  out.push([worn('blackGloss', 'prints'), prism(rrect(0.085, 0.056, 0.01, 4), -0.004, 0.003, 0.0012).xf(M), false]);
  const sw = box(ax(-0.013, 0.013, 1, 0.003, 2), ax(-0.009, 0.009, 1, 0.003, 2), ax(0, 0.007, 1, 0.003, 2), 0.003).warp((p) => [p[0], p[1], p[2] > 0.003 ? p[2] + 0.004 * (p[0] / 0.013) : p[2]]);
  out.push(['blackSatin', sw.at(0.012, 0, 0.003).xf(M), false]);
  out.push(['satinMetal', rbox(0.004, 0.014, 0.001, 0.0004, 1, 1).at(0.02, 0, 0.0125).xf(M), false]);
  return out;
}
const inset5 = (o: P2[]): P2[] => o.map((q) => [q[0] * 0.9, q[1] * 0.82] as P2);

export function buildDoorCards(k: Kit) {
  if (k.lod > 1) return;
  // front doors: the driver's (right-hand) carries the four window switches, the locks and the mirror pad
  card(k, {
    node: 'doorFL', right: 'doorFR', yB: 0.292,
    zF: (y) => doorFrontZ(Math.min(y, 0.83)) - 0.035 - 0.25 * Math.max(0, y - 0.8), zR: (y) => doorBZ(y) + 0.034,
    armY: (z) => 0.74 + 0.055 * sstep(0.0, 0.5, z),
    scoop: [0.02, 0.2], pocket: [-0.1, 0.42], spk: [0.66, 0.47, 0.082], rel: [0.4, 0.846], sw: 0.36,
  }, true);
  card(k, {
    node: 'doorRL', right: 'doorRR', yB: 0.292,
    zF: (y) => doorBZ(y) - 0.034, zR: (y) => doorRearZ(Math.max(0.36, Math.min(y, 0.96))) + 0.04 + 0.45 * Math.max(0, 0.42 - y),
    armY: (z) => 0.762 + 0.05 * sstep(-0.95, -0.4, z),
    scoop: [-0.82, -0.66], pocket: [-0.84, -0.42], spk: [-0.56, 0.52, 0.062], rel: [-0.5, 0.905], sw: -0.56,
  }, false);
  void key; void T4; void tr;
}

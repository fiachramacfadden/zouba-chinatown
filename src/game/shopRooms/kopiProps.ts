// Furniture and equipment of a Singapore coffee shop (kopitiam), modelled in code: marble-top tables on
// turned timber pedestals, dark wooden chairs with curved backs, the stainless drinks counter and what
// stands on it (juice dispensers, glass case, cup stacks, bottled water), the kopi station behind it
// (hot-water urn, long-spout kopi pots, cloth socks, condensed-milk tins, mug racks, toast grill), the
// glass-door drinks fridge, crates, fans, clock, calendar and altar shelf.
// Reference for the drinks stall (study only): Wikimedia Commons, "Drinks stall in a coffee shop in
// Singapore - 20131030.jpg", 2013-10-30, CC0. See public/data/open/SOURCES.md.
import * as THREE from 'three';
import type { AtlasRegion, MatSpec } from '../../interiors/kit';
import { jarGeo, jarLidGeo, cached, kopiCupGeo, cupHandleGeo, saucerGeo, plateGeo, discGeo, lathe, mergeAll, roundBoxGeo, tissuePackGeo, plasticCupGeo, bottleGeo, bottleCapGeo, bottleLabelGeo, canBodyGeo, canEndsGeo, gasCylinderGeo, squeezeBottleGeo } from '../hawker/propGeo';
import type { AddOpts, RoomBuilder } from './rb';
import { brushedSteelMaterial, type RoomDecals } from './roomTex';

type M4 = THREE.Matrix4;
const D: AddOpts = { detail: true };

// ------------------------------------------------------------------ materials
// Metals are kept mostly dielectric: under a roof there is no sky to mirror, and a true metal goes black.

export const KM = {
  marble: { pbr: 'marble', scale: 0.9, color: '#ffffff', bright: 1.55, roughness: 0.3, envMapIntensity: 0.8 } as MatSpec,
  wood: { pbr: 'wood_dark', scale: 0.45, color: '#ffffff', bright: 1.15, roughness: 0.6 } as MatSpec,
  woodMid: { pbr: 'wood', scale: 0.5, roughness: 0.6 } as MatSpec,
  steel: { pbr: 'metal', scale: 0.5, color: '#ffffff', bright: 1.65, roughness: 0.4, metalness: 0, envMapIntensity: 1.2, normalScale: 0.5 } as MatSpec, // brushed grain from the scan
  steelDull: { color: '#a9aeb2', roughness: 0.5, metalness: 0.1, envMapIntensity: 0.8 } as MatSpec,
  alu: { color: '#c9ccce', roughness: 0.3, metalness: 0.2, envMapIntensity: 1 } as MatSpec,
  chrome: { color: '#e4e6e8', roughness: 0.2, metalness: 0.2, envMapIntensity: 1.2 } as MatSpec,
  blackSteel: { color: '#1c1c1d', roughness: 0.5, metalness: 0.4 } as MatSpec,
  whitePlastic: { color: '#f1f0ea', roughness: 0.45 } as MatSpec,
  cream: { color: '#e9e2cf', roughness: 0.5 } as MatSpec,
  ceramic: { color: '#f6f4ec', roughness: 0.18, envMapIntensity: 0.9 } as MatSpec,
  rubber: { color: '#161616', roughness: 0.9 } as MatSpec,
  glass: { color: '#e4f1ee', transparent: true, opacity: 0.2, roughness: 0.04, noAO: true, envMapIntensity: 1.5 } as MatSpec,
  glassDoor: { color: '#d9ecf2', transparent: true, opacity: 0.16, roughness: 0.03, noAO: true, envMapIntensity: 1.8 } as MatSpec,
  tube: { color: '#ffffff', emissive: '#f3f8ff', emissiveIntensity: 2.4, noAO: true } as MatSpec,
  warmLamp: { color: '#ffffff', emissive: '#ffd9a0', emissiveIntensity: 1.6, noAO: true } as MatSpec,
  redLamp: { color: '#ff4030', emissive: '#ff2a18', emissiveIntensity: 2.2, noAO: true } as MatSpec,
  atlas: { atlas: true, color: '#ffffff', roughness: 0.6, noAO: true } as MatSpec,
  atlasGloss: { atlas: true, color: '#ffffff', roughness: 0.22, noAO: true } as MatSpec,
  atlasLit: { atlas: true, color: '#ffffff', roughness: 0.4, emissive: '#ffffff', emissiveIntensity: 1.0, noAO: true } as MatSpec,
  atlasCut: { atlas: true, color: '#ffffff', roughness: 0.5, noAO: true, alphaTest: 0.5, side: THREE.DoubleSide } as MatSpec,
  blob: { atlas: true, color: '#000000', roughness: 1, transparent: true, opacity: 1, noAO: true } as MatSpec,
  kopi: { color: '#2a160b', roughness: 0.08 } as MatSpec,
  teh: { color: '#9a5a2c', roughness: 0.1 } as MatSpec,
  cloth: { color: '#3b2415', roughness: 0.95 } as MatSpec,
  red: { color: '#b3141d', roughness: 0.4 } as MatSpec,
  gold: { color: '#c9a24a', roughness: 0.32, metalness: 0.2 } as MatSpec,
};

const mul = (m: M4, b: RoomBuilder, x: number, y: number, z: number, ry = 0, rx = 0, rz = 0, s = 1) => m.clone().multiply(b.at(x, y, z, ry, rx, rz, s));

/** A w x h plane (facing +z) whose UVs cover an atlas region. */
function regionPlane(w: number, h: number, r: AtlasRegion): THREE.BufferGeometry {
  return regionUv(new THREE.PlaneGeometry(w, h), r);
}
/** Remap a geometry's 0..1 UVs into an atlas region. */
function regionUv<G extends THREE.BufferGeometry>(g: G, r: AtlasRegion): G {
  const uv = g.getAttribute('uv') as THREE.BufferAttribute;
  for (let q = 0; q < uv.count; q++) uv.setXY(q, r.u0 + (r.u1 - r.u0) * uv.getX(q), r.v0 + (r.v1 - r.v0) * uv.getY(q));
  return g;
}

/** Soft contact shadow on the floor (w x d metres, centred). */
export function shadowBlob(b: RoomBuilder, dc: RoomDecals, x: number, z: number, w: number, d = w, ry = 0, y = 0.006) {
  b.panel(KM.blob, x, y, z, w, d, ry, dc.blob, -Math.PI / 2, { noFlat: true });
}

// ------------------------------------------------------------------ tables and chairs

function chairGeo(): THREE.BufferGeometry {
  return cached('kopichair', () => {
    const parts: THREE.BufferGeometry[] = [];
    const bar = (a: [number, number, number], c: [number, number, number], w: number, t = w) => {
      const d = new THREE.Vector3(c[0] - a[0], c[1] - a[1], c[2] - a[2]);
      const L = d.length();
      const g = new THREE.BoxGeometry(w, L, t);
      const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize());
      g.applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3((a[0] + c[0]) / 2, (a[1] + c[1]) / 2, (a[2] + c[2]) / 2), q, new THREE.Vector3(1, 1, 1)));
      parts.push(g);
    };
    const SH = 0.46; // seat top
    // seat: a rounded slab, front edge eased
    parts.push(roundBoxGeo(0.41, 0.034, 0.4, 0.012).clone().translate(0, SH - 0.017, 0.005));
    // seat rails under it
    for (const z of [-0.165, 0.175]) bar([-0.17, SH - 0.06, z], [0.17, SH - 0.06, z], 0.05, 0.02);
    for (const x of [-0.175, 0.175]) bar([x, SH - 0.085, -0.165], [x, SH - 0.035, 0.175], 0.02, 0.34);
    // front legs: turned, tapering to the foot
    for (const x of [-0.17, 0.17]) {
      const g = lathe([[0.014, 0], [0.016, 0.02], [0.019, 0.2], [0.022, 0.36], [0.02, 0.4], [0.023, SH - 0.035]], 10).clone();
      g.translate(x, 0, 0.17);
      parts.push(g);
    }
    // back legs run up into the back stiles, raked
    for (const x of [-0.17, 0.17]) {
      bar([x, 0, -0.2], [x, SH - 0.02, -0.165], 0.034, 0.034);
      bar([x, SH - 0.02, -0.165], [x * 0.98, 0.9, -0.265], 0.032, 0.03);
    }
    // curved top rail and mid rail: arcs bowing back between the stiles
    const arc = (y: number, zEnd: number, bow: number, hgt: number, th: number) => {
      const n = 5;
      for (let i = 0; i < n; i++) {
        const t0 = i / n, t1 = (i + 1) / n;
        const p = (t: number): [number, number, number] => [-0.17 + 0.34 * t, y, zEnd - bow * Math.sin(Math.PI * t)];
        const a = p(t0), c = p(t1);
        const d = new THREE.Vector3(c[0] - a[0], 0, c[2] - a[2]);
        const L = d.length() + 0.004;
        const g = new THREE.BoxGeometry(L, hgt, th);
        g.rotateY(Math.atan2(-d.z, d.x));
        g.translate((a[0] + c[0]) / 2, y, (a[2] + c[2]) / 2);
        parts.push(g);
      }
    };
    arc(0.875, -0.262, 0.035, 0.07, 0.022);
    arc(0.68, -0.235, 0.03, 0.04, 0.018);
    // spindles between the rails
    for (const x of [-0.085, 0, 0.085]) {
      const zb = -0.235 - 0.03 * Math.sin(Math.PI * ((x + 0.17) / 0.34)), zt = -0.262 - 0.035 * Math.sin(Math.PI * ((x + 0.17) / 0.34));
      bar([x, 0.69, zb], [x, 0.85, zt], 0.022, 0.014);
    }
    // stretchers: sides, front and a cross bar
    for (const x of [-0.17, 0.17]) bar([x, 0.15, -0.19], [x, 0.15, 0.17], 0.02, 0.02);
    bar([-0.17, 0.24, 0.17], [0.17, 0.24, 0.17], 0.02, 0.02);
    bar([-0.17, 0.15, -0.01], [0.17, 0.15, -0.01], 0.02, 0.02);
    return mergeAll(parts);
  });
}
/** Seat top of the kopitiam chair above the floor. */
export const CHAIR_SEAT = 0.46;

/** Dark wooden coffee-shop chair facing `ry` (0 = the sitter looks toward +z). */
export function kopiChair(b: RoomBuilder, dc: RoomDecals, x: number, z: number, ry: number, mat: MatSpec = KM.wood) {
  b.add(mat, chairGeo(), b.at(x, 0, z, ry));
  shadowBlob(b, dc, x, z, 0.62, 0.62, ry);
}

function tableBaseGeo(): THREE.BufferGeometry {
  return cached('kopitablebase', () => {
    const parts: THREE.BufferGeometry[] = [];
    // turned pedestal
    parts.push(lathe([[0.05, 0.13], [0.062, 0.16], [0.058, 0.2], [0.04, 0.26], [0.034, 0.34], [0.04, 0.44], [0.056, 0.52], [0.06, 0.56], [0.045, 0.61], [0.04, 0.66], [0.075, 0.7], [0.09, 0.705]], 16, [1, 9, 10]).clone());
    // four splayed feet on the diagonals (between the chairs), each two straight runs with a pad
    for (let k = 0; k < 4; k++) {
      const a = (k / 4) * Math.PI * 2 + Math.PI / 4;
      const pts: [number, number][] = [[0.03, 0.17], [0.2, 0.1], [0.36, 0.02]];
      for (let i = 0; i < 2; i++) {
        const [r0, y0] = pts[i], [r1, y1] = pts[i + 1];
        const L = Math.hypot(r1 - r0, y1 - y0);
        const g = new THREE.BoxGeometry(L + 0.01, 0.055 - i * 0.012, 0.045);
        g.rotateZ(Math.atan2(y1 - y0, r1 - r0));
        g.translate((r0 + r1) / 2, (y0 + y1) / 2 + 0.01, 0);
        g.rotateY(-a);
        parts.push(g);
      }
      const pad = new THREE.CylinderGeometry(0.026, 0.03, 0.02, 8).translate(0.36, 0.01, 0).rotateY(-a);
      parts.push(pad);
    }
    // sub-top the marble sits on
    parts.push(new THREE.CylinderGeometry(0.3, 0.28, 0.024, 24).translate(0, 0.716, 0));
    return mergeAll(parts);
  });
}
function marbleTopGeo(r: number): THREE.BufferGeometry {
  return cached(`marbletop${r}`, () => lathe([[0.0005, 0.728], [r - 0.02, 0.728], [r - 0.006, 0.731], [r, 0.739], [r, 0.747], [r - 0.006, 0.755], [r - 0.02, 0.758], [0.0005, 0.758]], 36, [1, 6]));
}
export const TABLE_TOP = 0.758;

/** Round marble-top table on a turned timber pedestal. */
export function marbleTable(b: RoomBuilder, dc: RoomDecals, x: number, z: number, r = 0.42, ry = 0) {
  b.add(KM.wood, tableBaseGeo(), b.at(x, 0, z, ry));
  b.add(KM.marble, marbleTopGeo(r), b.at(x, 0, z, ry), { boxMap: 0.9 });
  shadowBlob(b, dc, x, z, r * 2.5);
}

// ------------------------------------------------------------------ what is on a table

/** Kopi in a thick cup on its saucer, with a teaspoon. */
export function kopiCup(b: RoomBuilder, m: M4, tea = false, full = true) {
  b.add(KM.ceramic, saucerGeo(), m, D);
  const c = mul(m, b, 0, 0.012, 0);
  b.add(KM.ceramic, kopiCupGeo(), c, D);
  b.add(KM.ceramic, cupHandleGeo(), c, D);
  if (full) b.add(tea ? KM.teh : KM.kopi, discGeo(0.036, 14), mul(c, b, 0, 0.062, 0), D);
  // teaspoon across the saucer
  b.add(KM.chrome, cached('teaspoon', () => mergeAll([new THREE.BoxGeometry(0.004, 0.002, 0.075).translate(0, 0, 0.02), new THREE.SphereGeometry(0.011, 8, 5).scale(1, 0.25, 1.5).translate(0, 0, -0.03)])), mul(m, b, 0.052, 0.014, 0, 0.5), D);
}

/** A plate of kaya toast: two halves, cut side up, butter showing. */
export function toastPlate(b: RoomBuilder, dc: RoomDecals, m: M4) {
  b.add(KM.ceramic, plateGeo(0.095), m, D);
  for (const [dx, dz, ry] of [[-0.03, 0.005, 0.25], [0.032, -0.008, -0.2]] as [number, number, number][]) {
    const t = mul(m, b, dx, 0.022, dz, ry);
    b.add({ color: '#a36f33', roughness: 0.85 }, new THREE.BoxGeometry(0.05, 0.026, 0.09), t, D);
    // the toasted face on top
    b.add(KM.atlas, regionPlane(0.048, 0.088, dc.toast[1]).rotateX(-Math.PI / 2), mul(t, b, 0, 0.0135, 0), { detail: true, boxMap: 0 });
  }
}

/** Two soft-boiled eggs cracked into a saucer, with the soy and pepper beside it. */
export function eggSaucer(b: RoomBuilder, m: M4) {
  b.add(KM.ceramic, saucerGeo(), mul(m, b, 0, 0, 0, 0, 0, 0, 1.25), D);
  b.add({ color: '#f3ecd6', roughness: 0.15 }, discGeo(0.05, 14), mul(m, b, 0, 0.012, 0), D);
  for (const dx of [-0.018, 0.02]) b.add({ color: '#e8a21c', roughness: 0.2 }, new THREE.SphereGeometry(0.016, 10, 6).scale(1, 0.45, 1), mul(m, b, dx, 0.016, dx * 0.4), D);
}

/** Dark soy bottle and white pepper shaker. */
export function condiments(b: RoomBuilder, m: M4) {
  b.add({ color: '#1a0d08', roughness: 0.12 }, squeezeBottleGeo(), mul(m, b, 0, 0, 0, 0, 0, 0, 0.85), D);
  b.add(KM.whitePlastic, lathe([[0.0005, 0], [0.02, 0], [0.022, 0.005], [0.02, 0.06], [0.016, 0.072], [0.0005, 0.076]], 10, [1]), mul(m, b, 0.06, 0, 0.01), D);
}

/** A newspaper lying on a table, folded in half. */
export function newspaper(b: RoomBuilder, dc: RoomDecals, m: M4) {
  b.add({ color: '#dedbd0', roughness: 0.9 }, new THREE.BoxGeometry(0.3, 0.006, 0.21), mul(m, b, 0, 0.003, 0), D);
  b.add(KM.atlas, regionPlane(0.3, 0.21, dc.news).rotateX(-Math.PI / 2), mul(m, b, 0, 0.0065, 0), { detail: true, boxMap: 0 });
}

export function tissuePack(b: RoomBuilder, m: M4, color = '#e9eef5') {
  b.add({ color, roughness: 0.5 }, tissuePackGeo(), m, D);
}

// ------------------------------------------------------------------ drinks stall

/** Straight stainless counter run from (x0, z0) to (x1, z1) corners, top at h: body, kick recess, bullnose top. */
export function steelCounter(b: RoomBuilder, dc: RoomDecals, x0: number, z0: number, x1: number, z1: number, h: number, vents: 'x-' | 'z-' | 'x+' | null = null) {
  const w = x1 - x0, d = z1 - z0, cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
  b.box(KM.blackSteel, cx, 0, cz, w - 0.06, 0.1, d - 0.06); // recessed plinth
  b.box(KM.steel, cx, 0.1, cz, w, h - 0.14, d);
  // top: a slab proud of the body with a rounded front edge
  b.add(brushedSteelMaterial(), roundBoxGeo(w + 0.03, 0.04, d + 0.03, 0.012), b.at(cx, h - 0.02, cz), { boxMap: 0.6, ao: true, flat: '#b4b9bd' });
  shadowBlob(b, dc, cx, cz, w + 0.5, d + 0.5);
  if (vents === 'z-') {
    // the street face is tiled, as coffee-shop stall fronts are: pale green 10 cm tiles under the steel top, one service grille
    b.wall({ pbr: 'tiles', scale: 0.8, color: '#cfe6d6', roughness: 0.3, envMapIntensity: 0.8 }, x0, z0 - 0.006, x1, z0 - 0.006, 0.1, h - 0.045, [0, -1]);
    b.box({ color: '#2f7a55', roughness: 0.2 }, cx, h - 0.075, z0 - 0.009, w, 0.03, 0.008);
    b.panel(KM.atlas, x1 - 0.42, 0.36, z0 - 0.009, 0.44, 0.36, Math.PI, dc.vent, 0, { flat: '#70767b' });
  }
}

/** Three-tank cold-drink dispenser on its chiller base, facing ry (labels on the front). */
export function juiceDispenser(b: RoomBuilder, dc: RoomDecals, m: M4, kinds = [0, 1, 2]) {
  const n = kinds.length, tw = 0.25, gap = 0.015, W = n * tw + (n - 1) * gap + 0.04;
  b.add(KM.steel, roundBoxGeo(W, 0.2, 0.36, 0.01), mul(m, b, 0, 0.1, 0));
  const liquids = ['#9a3a1e', '#3a1f10', '#d6d23a', '#e6dcb4'];
  kinds.forEach((k, i) => {
    const x = -W / 2 + 0.02 + tw / 2 + i * (tw + gap);
    const t = mul(m, b, x, 0.2, 0);
    // the drink (filled to 80%), the clear tank round it, the lid and the tap
    b.add({ color: liquids[k % liquids.length], roughness: 0.1 }, new THREE.BoxGeometry(tw - 0.024, 0.3, 0.3 - 0.024), mul(t, b, 0, 0.155, 0));
    b.add(KM.glass, new THREE.BoxGeometry(tw, 0.38, 0.3), mul(t, b, 0, 0.19, 0), { noFlat: true });
    b.add(KM.whitePlastic, roundBoxGeo(tw + 0.012, 0.05, 0.312, 0.012), mul(t, b, 0, 0.405, 0));
    b.add(KM.blackSteel, new THREE.CylinderGeometry(0.012, 0.012, 0.05, 8).rotateX(Math.PI / 2), mul(t, b, 0, 0.03, 0.17), D);
    b.add(KM.whitePlastic, new THREE.BoxGeometry(0.02, 0.05, 0.012), mul(t, b, 0, 0.06, 0.19), D);
    b.add(KM.atlasGloss, regionPlane(tw * 0.8, 0.25, dc.juice[k % dc.juice.length]), mul(t, b, 0, 0.2, 0.1512), { boxMap: 0, flat: '#c9c27a' });
  });
  // drip tray
  b.add(KM.steelDull, new THREE.BoxGeometry(W - 0.04, 0.012, 0.08), mul(m, b, 0, 0.012, 0.21), D);
}

/** Long-spout aluminium kopi pot. */
export function kopiPotGeo(): THREE.BufferGeometry {
  return cached('kopipot', () => {
    const body = lathe([[0.0005, 0], [0.066, 0], [0.072, 0.008], [0.074, 0.05], [0.07, 0.15], [0.058, 0.19], [0.05, 0.2], [0.052, 0.206]], 18, [1, 6]).clone();
    const spoutPts = [new THREE.Vector3(0.06, 0.05, 0), new THREE.Vector3(0.11, 0.09, 0), new THREE.Vector3(0.16, 0.17, 0), new THREE.Vector3(0.215, 0.215, 0)];
    const spout = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(spoutPts), 10, 0.011, 6, false);
    const handle = new THREE.TorusGeometry(0.05, 0.007, 5, 12, Math.PI * 1.1).rotateZ(Math.PI * 0.95).translate(-0.085, 0.11, 0);
    const lid = lathe([[0.053, 0.205], [0.05, 0.215], [0.03, 0.228], [0.012, 0.232], [0.012, 0.25], [0.0005, 0.252]], 14, [3, 4]).clone();
    return mergeAll([body, spout, handle, lid]);
  });
}
export function kopiPot(b: RoomBuilder, m: M4) {
  b.add(KM.alu, kopiPotGeo(), m, D);
}

/** The cloth "sock" strainer on its wire ring and handle, standing in a pot or hung on a hook. */
export function kopiSock(b: RoomBuilder, m: M4) {
  b.add(KM.cloth, new THREE.ConeGeometry(0.048, 0.2, 10, 1, true).rotateX(Math.PI).translate(0, -0.1, 0), m, D);
  b.add(KM.alu, new THREE.TorusGeometry(0.05, 0.004, 4, 14).rotateX(Math.PI / 2), m, D);
  b.add(KM.alu, new THREE.CylinderGeometry(0.004, 0.004, 0.2, 5).rotateZ(Math.PI / 2).translate(0.15, 0, 0), m, D);
}

/** A bunch of cloth socks hung by their handles on a wall hook, as they dry between brews. Origin at the hook. */
export function sockBunch(b: RoomBuilder, m: M4, n = 5) {
  b.add(KM.chrome, new THREE.CylinderGeometry(0.004, 0.004, 0.07, 5).rotateX(Math.PI / 2).translate(0, 0, 0.035), m, D);
  for (let i = 0; i < n; i++) {
    const sw = (i - (n - 1) / 2) * 0.035;
    const t = mul(m, b, sw, -0.02 - (i % 2) * 0.015, 0.05 + (i % 3) * 0.012, 0, 0, sw * 2.2);
    // handle down from the hook, ring, and the stained sock hanging limp below it
    b.add(KM.alu, new THREE.CylinderGeometry(0.0035, 0.0035, 0.2, 5).translate(0, -0.1, 0), t, D);
    b.add(KM.alu, new THREE.TorusGeometry(0.045, 0.0035, 4, 12).translate(0, -0.245, 0), t, D);
    b.add(KM.cloth, new THREE.ConeGeometry(0.043, 0.24, 8, 2, true).rotateX(Math.PI).scale(1, 1, 0.45).translate(0, -0.41, 0), t, D);
  }
}

/** A condensed-milk tin in use: lid cut and bent up, a spoon standing in it. */
export function openTin(b: RoomBuilder, dc: RoomDecals, m: M4, kind = 0) {
  labelTin(b, dc, m, kind);
  b.add(KM.alu, new THREE.CircleGeometry(0.034, 12).rotateX(-Math.PI / 2 + 1.0).translate(0, 0.1, -0.028), m, D);
  b.add({ color: '#f1e8cf', roughness: 0.3 }, new THREE.CylinderGeometry(0.034, 0.034, 0.004, 12).translate(0, 0.066, 0), m, D);
  b.add(KM.chrome, new THREE.CylinderGeometry(0.003, 0.003, 0.13, 5).rotateZ(0.35).translate(0.012, 0.115, 0.005), m, D);
}

/** Hot-water urn: the big steel boiler every kopi station keeps simmering. */
export function waterUrn(b: RoomBuilder, m: M4) {
  b.add(KM.steel, lathe([[0.0005, 0], [0.15, 0], [0.16, 0.01], [0.16, 0.44], [0.155, 0.46], [0.13, 0.47], [0.05, 0.49], [0.02, 0.49], [0.02, 0.52], [0.0005, 0.522]], 24, [1, 3, 4, 7, 8]), m);
  b.add(KM.blackSteel, new THREE.BoxGeometry(0.34, 0.03, 0.3), mul(m, b, 0, -0.015, 0));
  // sight glass, tap and side handles
  b.add(KM.glass, new THREE.CylinderGeometry(0.008, 0.008, 0.3, 6), mul(m, b, 0.05, 0.24, 0.158), { detail: true });
  b.add(KM.chrome, new THREE.CylinderGeometry(0.011, 0.011, 0.07, 8).rotateX(Math.PI / 2), mul(m, b, -0.03, 0.07, 0.185), D);
  b.add(KM.blackSteel, new THREE.BoxGeometry(0.012, 0.05, 0.03), mul(m, b, -0.03, 0.105, 0.21), D);
  for (const s of [-1, 1]) b.add(KM.blackSteel, new THREE.TorusGeometry(0.035, 0.007, 5, 10, Math.PI).rotateY(Math.PI / 2).rotateZ(-s * Math.PI / 2), mul(m, b, s * 0.16, 0.36, 0), D);
}

/** A tin with a printed label round it (condensed milk, evaporated milk, malt drink, tea dust). */
export function labelTin(b: RoomBuilder, dc: RoomDecals, m: M4, kind: number, r = 0.037, h = 0.082) {
  const body = regionUv(new THREE.CylinderGeometry(r, r, h, 14, 1, true).translate(0, h / 2, 0), dc.tins[kind % dc.tins.length]);
  b.add(KM.atlasGloss, body, m, { detail: true, boxMap: 0 });
  b.add(KM.alu, new THREE.CylinderGeometry(r * 1.02, r * 1.02, 0.004, 14).translate(0, h, 0), m, D);
}

/** Glass mug with a handle (teh / kopi peng). */
function mugGeo(): THREE.BufferGeometry {
  return cached('glassmug', () => {
    const body = lathe([[0.0005, 0.006], [0.032, 0], [0.038, 0.01], [0.04, 0.104], [0.037, 0.104], [0.035, 0.012], [0.0005, 0.012]], 8, [1, 3, 4]).clone();
    const h = new THREE.TorusGeometry(0.026, 0.006, 5, 10, Math.PI * 1.1).rotateZ(-Math.PI * 0.55).translate(0.046, 0.055, 0);
    return mergeAll([body, h]);
  });
}
export function glassMug(b: RoomBuilder, m: M4) {
  b.add(KM.glass, mugGeo(), m, { detail: true, noFlat: true });
}

/** Stack of upturned plastic takeaway cups. */
export function cupStack(b: RoomBuilder, m: M4, n = 9) {
  for (let i = 0; i < n; i++) b.add(KM.glass, plasticCupGeo(), mul(m, b, 0, 0.128 + i * 0.012, 0, 0, Math.PI), { detail: true, noFlat: true });
}

/** A row of bottled water at the counter front. */
export function waterRow(b: RoomBuilder, m: M4, n: number, pitch = 0.072) {
  for (let i = 0; i < n; i++) {
    const t = mul(m, b, (i - (n - 1) / 2) * pitch, 0, 0, i * 1.7);
    b.add(KM.glass, bottleGeo(), t, { detail: true, noFlat: true });
    b.add({ color: '#2f7fd0', roughness: 0.4 }, bottleLabelGeo(), t, D);
    b.add({ color: '#2f6fd0', roughness: 0.5 }, bottleCapGeo(), t, D);
  }
}

/** A jar of kaya: glass, the jam showing through, screw lid, paper label. kind 0 pandan (green), 1 Hainanese (brown). */
export function kayaJar(b: RoomBuilder, dc: RoomDecals, m: M4, kind = 0, s = 1.05) {
  const t = mul(m, b, 0, 0, 0, 0, 0, 0, s);
  b.add({ color: kind ? '#8a4f1e' : '#7c8a2a', roughness: 0.25 }, new THREE.CylinderGeometry(0.033, 0.033, 0.078, 14).translate(0, 0.042, 0), t, D);
  b.add(KM.glass, jarGeo(), t, { detail: true, noFlat: true });
  b.add(kind ? KM.gold : { color: '#d9d9d6', roughness: 0.3, metalness: 0.2 }, jarLidGeo(), t, D);
  b.add(KM.atlas, regionUv(new THREE.CylinderGeometry(0.0367, 0.0367, 0.046, 14, 1, true).translate(0, 0.044, 0), dc.kaya[kind % dc.kaya.length]), t, { detail: true, boxMap: 0 });
}

/** A block of butter in its foil, and one unwrapped on a dish with the knife beside it. */
export function butterBlock(b: RoomBuilder, m: M4, open = false) {
  if (!open) {
    b.add({ color: '#d9c48a', roughness: 0.3, metalness: 0.3 }, roundBoxGeo(0.115, 0.036, 0.062, 0.006), mul(m, b, 0, 0.018, 0), D);
    b.add({ color: '#b3141d', roughness: 0.4 }, new THREE.BoxGeometry(0.117, 0.0365, 0.022), mul(m, b, 0, 0.018, 0), D);
    return;
  }
  b.add(KM.ceramic, plateGeo(0.075), m, D);
  b.add({ color: '#f1d87a', roughness: 0.35 }, roundBoxGeo(0.1, 0.032, 0.055, 0.005), mul(m, b, 0, 0.026, 0, 0.2), D);
  b.add(KM.chrome, new THREE.BoxGeometry(0.014, 0.002, 0.15), mul(m, b, 0.045, 0.016, 0.02, -0.5), D);
}

/** A steel bowl of eggs. */
export function eggBowl(b: RoomBuilder, m: M4, rnd: () => number) {
  b.add(KM.alu, lathe([[0.0005, 0.004], [0.05, 0], [0.085, 0.02], [0.1, 0.06], [0.102, 0.064], [0.097, 0.06], [0.082, 0.024], [0.05, 0.008], [0.0005, 0.008]], 18, [4]), m, D);
  const egg = cached('egg', () => new THREE.SphereGeometry(0.022, 10, 8).scale(1, 1.3, 1));
  const spots: [number, number, number][] = [[0, 0.036, 0], [0.046, 0.04, 0.01], [-0.044, 0.04, -0.012], [0.01, 0.04, 0.048], [-0.012, 0.04, -0.05], [0.03, 0.068, -0.024], [-0.026, 0.068, 0.026], [0.004, 0.09, 0.002]];
  for (const [x, y, z] of spots) b.add({ color: rnd() < 0.3 ? '#e6c9a6' : rnd() < 0.5 ? '#c98f5e' : '#b87d4c', roughness: 0.5 }, egg, mul(m, b, x, y, z, rnd() * 6, 1.2 + rnd() * 0.8, rnd() * 0.6), D);
}

/** A steel tray of soft buns, baked golden on top. */
export function bunTray(b: RoomBuilder, m: M4, rnd: () => number, nx = 3, nz = 2) {
  const w = nx * 0.088 + 0.02, d = nz * 0.088 + 0.02;
  b.add(KM.alu, roundBoxGeo(w, 0.012, d, 0.004), mul(m, b, 0, 0.006, 0), D);
  const bun = cached('softbun', () => {
    const g = new THREE.SphereGeometry(0.043, 12, 8);
    const pos = g.getAttribute('position');
    for (let i = 0; i < pos.count; i++) {
      const y = pos.getY(i);
      pos.setY(i, y > 0 ? y * 0.82 : y * 0.35); // domed top, flat-ish base
    }
    g.computeVertexNormals();
    return g.translate(0, 0.016, 0);
  });
  for (let i = 0; i < nx; i++)
    for (let j = 0; j < nz; j++) {
      if (rnd() < 0.12) continue; // one sold
      const k = 0.92 + rnd() * 0.16;
      b.add({ color: ['#c98a3e', '#b9762e', '#d39a4c'][Math.floor(rnd() * 3)], roughness: 0.45 }, bun, mul(m, b, -w / 2 + 0.054 + i * 0.088 + (rnd() - 0.5) * 0.008, 0.012, -d / 2 + 0.054 + j * 0.088 + (rnd() - 0.5) * 0.008, rnd() * 6, 0, 0, k), D);
    }
}

/** A sliced loaf in its clear bag, the end tucked under. */
export function baggedLoaf(b: RoomBuilder, m: M4) {
  b.add({ color: '#e8d2a2', roughness: 0.8 }, roundBoxGeo(0.25, 0.1, 0.105, 0.028), mul(m, b, 0, 0.052, 0), D);
  b.add({ color: '#b98448', roughness: 0.8 }, roundBoxGeo(0.252, 0.03, 0.107, 0.012), mul(m, b, 0, 0.092, 0), D);
  b.add(KM.glass, roundBoxGeo(0.275, 0.112, 0.115, 0.03), mul(m, b, 0.008, 0.057, 0), { detail: true, noFlat: true });
  b.add({ color: '#c8141e', roughness: 0.5 }, new THREE.BoxGeometry(0.012, 0.03, 0.05), mul(m, b, 0.142, 0.06, 0), D);
}

/**
 * Two-tier glass case on the counter, as coffee shops keep by the till: jars of kaya, butter, a bowl of eggs,
 * a tray of buns and loaves for the toast behind glass.
 */
export function glassRiser(b: RoomBuilder, dc: RoomDecals, m: M4, w: number, rnd: () => number) {
  const dpt = 0.3;
  for (const s of [-1, 1]) for (const z of [-dpt / 2 + 0.01, dpt / 2 - 0.01]) b.add(KM.chrome, new THREE.CylinderGeometry(0.007, 0.007, 0.36, 6).translate(0, 0.18, 0), mul(m, b, (s * (w - 0.03)) / 2, 0, z), D);
  for (const y of [0.17, 0.36]) b.add(KM.glass, new THREE.BoxGeometry(w, 0.008, dpt), mul(m, b, 0, y, 0), { noFlat: true });
  b.add(KM.glass, new THREE.BoxGeometry(w, 0.36, 0.006), mul(m, b, 0, 0.18, dpt / 2), { noFlat: true });
  for (const s of [-1, 1]) b.add(KM.glass, new THREE.BoxGeometry(0.006, 0.36, dpt), mul(m, b, (s * w) / 2, 0.18, 0), { noFlat: true });
  // lower tier: kaya jars two deep, the butter, the eggs
  const x0 = -w / 2 + 0.07;
  const jars = Math.max(2, Math.floor((w - 0.34) / 0.085));
  for (let i = 0; i < jars; i++) {
    const kind = (i + (rnd() < 0.5 ? 1 : 0)) % 2;
    kayaJar(b, dc, mul(m, b, x0 + i * 0.085, 0.004, 0.06, rnd() * 6), kind);
    if (rnd() < 0.75) kayaJar(b, dc, mul(m, b, x0 + i * 0.085 + 0.01, 0.004, -0.04, rnd() * 6), kind);
  }
  const bx = x0 + jars * 0.085 + 0.04;
  butterBlock(b, mul(m, b, bx, 0.004, 0.07, 0.1));
  butterBlock(b, mul(m, b, bx + 0.005, 0.04, 0.068, -0.08));
  butterBlock(b, mul(m, b, bx, 0.004, -0.04, 0.3), true);
  if (w / 2 - bx > 0.2) eggBowl(b, mul(m, b, w / 2 - 0.12, 0.004, 0.01), rnd);
  // upper tier: buns on a tray, loaves for the grill
  bunTray(b, mul(m, b, -w / 2 + 0.17, 0.178, 0, 0.04), rnd, 3, 2);
  if (w > 0.56) baggedLoaf(b, mul(m, b, w / 2 - 0.17, 0.178, 0.02, 0.15));
  // the case's flat stand-in: what shows through the glass from across the street
  b.add({ color: '#9a8a4a', roughness: 0.6 }, new THREE.BoxGeometry(w - 0.06, 0.1, 0.16), mul(m, b, 0, 0.06, 0), { flatOnly: true });
  b.add({ color: '#c08a44', roughness: 0.6 }, new THREE.BoxGeometry(w - 0.1, 0.06, 0.16), mul(m, b, 0, 0.21, 0), { flatOnly: true });
}

/** What stands for sale at the front of a drinks counter: bottled water, canned and packet drinks, each its own label. */
export function drinkRow(b: RoomBuilder, dc: RoomDecals, m: M4, n: number, rnd: () => number, pitch = 0.072) {
  let kind = Math.floor(rnd() * 3), left = 1 + Math.floor(rnd() * 3), label = Math.floor(rnd() * dc.drinks.length);
  for (let i = 0; i < n; i++) {
    if (left-- <= 0) {
      kind = (kind + 1 + Math.floor(rnd() * 2)) % 3;
      left = 1 + Math.floor(rnd() * 3);
      label = (label + 1 + Math.floor(rnd() * 3)) % dc.drinks.length;
    }
    const t = mul(m, b, (i - (n - 1) / 2) * pitch + (rnd() - 0.5) * 0.008, 0, (rnd() - 0.5) * 0.014, rnd() * 6);
    if (kind === 0) {
      // bottled water: clear, blue label and cap
      b.add(KM.glass, bottleGeo(), t, { detail: true, noFlat: true });
      b.add({ color: ['#2f7fd0', '#1f9a8a', '#3a5fc0'][label % 3], roughness: 0.4 }, bottleLabelGeo(), t, D);
      b.add({ color: ['#2f6fd0', '#f1f0ea', '#2f6fd0'][label % 3], roughness: 0.5 }, bottleCapGeo(), t, D);
    } else if (kind === 1) {
      // a can with a printed wrap
      b.add(KM.atlasGloss, regionUv(new THREE.CylinderGeometry(0.0335, 0.0335, 0.1, 14, 1, true).translate(0, 0.06, 0), dc.drinks[label]), t, { detail: true, boxMap: 0 });
      b.add(KM.alu, canEndsGeo(), t, D);
    } else {
      // a packet drink: printed carton with its straw glued to the back
      const g = new THREE.BoxGeometry(0.062, 0.105, 0.04);
      const uv = g.getAttribute('uv') as THREE.BufferAttribute;
      const r = dc.drinks[label];
      // every face shows half the label (one panel)
      for (let q = 0; q < uv.count; q++) uv.setXY(q, r.u0 + (r.u1 - r.u0) * 0.5 * uv.getX(q), r.v0 + (r.v1 - r.v0) * uv.getY(q));
      b.add(KM.atlas, g, mul(t, b, 0, 0.0525, 0), { detail: true, boxMap: 0 });
      b.add({ color: '#f4f1e6', roughness: 0.5 }, new THREE.CylinderGeometry(0.0025, 0.0025, 0.09, 5).rotateZ(0.5), mul(t, b, 0, 0.055, -0.0215), D);
    }
  }
}

/** Cash register: drawer base, sloped keyboard, customer display on a stalk. Front (keys) toward local +z. */
export function cashTill(b: RoomBuilder, dc: RoomDecals, m: M4) {
  const body: MatSpec = { color: '#2b2d30', roughness: 0.5 };
  b.add(body, roundBoxGeo(0.4, 0.1, 0.42, 0.008), mul(m, b, 0, 0.05, 0));
  b.add({ color: '#1b1c1e', roughness: 0.6 }, new THREE.BoxGeometry(0.36, 0.07, 0.004), mul(m, b, 0, 0.05, 0.212), D);
  b.add(KM.chrome, new THREE.BoxGeometry(0.03, 0.02, 0.006), mul(m, b, 0, 0.05, 0.216), D);
  // keyboard block, sloped toward the cashier
  const kb = mul(m, b, 0, 0.1, 0.02, 0, -0.32);
  b.add(body, roundBoxGeo(0.38, 0.07, 0.34, 0.008), mul(kb, b, 0, 0.03, 0));
  b.add(KM.atlas, regionPlane(0.34, 0.3, dc.till).rotateX(-Math.PI / 2), mul(kb, b, 0, 0.0655, 0), { detail: true, boxMap: 0 });
  // receipt printer slot with a curl of paper
  b.add({ color: '#f4f2ea', roughness: 0.8 }, new THREE.CylinderGeometry(0.02, 0.02, 0.058, 8, 1, true, 0, Math.PI * 1.2).rotateZ(Math.PI / 2), mul(m, b, -0.12, 0.215, -0.15), D);
  // customer display
  b.add(body, new THREE.CylinderGeometry(0.01, 0.01, 0.14, 6).translate(0, 0.07, 0), mul(m, b, 0.13, 0.17, -0.17), D);
  b.add(body, new THREE.BoxGeometry(0.16, 0.05, 0.03), mul(m, b, 0.13, 0.33, -0.17));
  b.add({ color: '#0c1a12', emissive: '#5dff9a', emissiveIntensity: 0.25, roughness: 0.3, noAO: true }, new THREE.PlaneGeometry(0.14, 0.035).rotateY(Math.PI), mul(m, b, 0.13, 0.33, -0.1855), { detail: true, noFlat: true });
}

/** A box of tissues with one pulled up. */
export function tissueBox(b: RoomBuilder, dc: RoomDecals, m: M4) {
  const g = new THREE.BoxGeometry(0.23, 0.075, 0.118);
  regionUv(g, dc.tissueBox);
  b.add(KM.atlas, g, mul(m, b, 0, 0.0375, 0), { detail: true, boxMap: 0 });
  b.add({ color: '#fbfbf8', roughness: 0.9, side: THREE.DoubleSide }, new THREE.ConeGeometry(0.035, 0.07, 5, 1, true).scale(1, 1, 0.35), mul(m, b, 0.01, 0.105, 0, 0.3, 0, 0.12), D);
}

/** Aluminium kettle: squat body, curved spout, fixed arch handle, lid with a black knob. Spout along local +x. */
export function kettle(b: RoomBuilder, m: M4) {
  const g = cached('alukettle', () => {
    const body = lathe([[0.0005, 0], [0.085, 0], [0.098, 0.012], [0.105, 0.06], [0.098, 0.12], [0.07, 0.158], [0.052, 0.166], [0.052, 0.172], [0.03, 0.182], [0.0005, 0.184]], 20, [1, 6, 7]).clone();
    const spout = new THREE.TubeGeometry(new THREE.CatmullRomCurve3([new THREE.Vector3(0.09, 0.05, 0), new THREE.Vector3(0.135, 0.075, 0), new THREE.Vector3(0.16, 0.125, 0), new THREE.Vector3(0.19, 0.155, 0)]), 8, 0.013, 6, false);
    const handle = new THREE.TorusGeometry(0.075, 0.006, 5, 14, Math.PI).translate(0, 0.165, 0);
    return mergeAll([body, spout, handle]);
  });
  b.add(KM.alu, g, m, D);
  b.add(KM.rubber, new THREE.SphereGeometry(0.014, 8, 6).translate(0, 0.196, 0), m, D);
}

/** A stack of saucers, and beside it cups stacked mouth-down two by two. */
export function saucerStack(b: RoomBuilder, m: M4, n = 12) {
  for (let i = 0; i < n; i++) b.add(KM.ceramic, saucerGeo(), mul(m, b, (i % 3) * 0.002, i * 0.0085, 0), D);
}
export function cupTower(b: RoomBuilder, m: M4, n = 3) {
  for (let i = 0; i < n; i++) {
    const c = mul(m, b, 0, 0.066 + i * 0.05, 0, i * 1.3, Math.PI);
    b.add(KM.ceramic, kopiCupGeo(), c, D);
    b.add(KM.ceramic, cupHandleGeo(), c, D);
  }
}

/** Charcoal-style toast grill: steel box, wire rack, bread toasting, a loaf beside it. */
export function toastGrill(b: RoomBuilder, dc: RoomDecals, m: M4) {
  b.add(KM.steelDull, new THREE.BoxGeometry(0.42, 0.16, 0.3), mul(m, b, 0, 0.08, 0));
  b.add({ color: '#1a1614', roughness: 0.9 }, new THREE.BoxGeometry(0.38, 0.01, 0.26), mul(m, b, 0, 0.158, 0), D);
  for (let i = 0; i < 9; i++) b.add(KM.chrome, new THREE.CylinderGeometry(0.003, 0.003, 0.4, 4).rotateZ(Math.PI / 2), mul(m, b, 0, 0.172, -0.12 + i * 0.03), D);
  const slice = () => regionUv(new THREE.BoxGeometry(0.1, 0.014, 0.1), dc.toast[1]);
  for (const [x, z, ry] of [[-0.11, 0.03, 0.1], [0.01, -0.04, -0.2], [0.12, 0.05, 0.3]] as [number, number, number][]) b.add(KM.atlas, slice(), mul(m, b, x, 0.183, z, ry), { detail: true, boxMap: 0 });
}

/** A loaf of white bread, and a plate of slices ready for the grill. */
export function breadLoaf(b: RoomBuilder, m: M4) {
  b.add({ color: '#b98448', roughness: 0.8 }, roundBoxGeo(0.26, 0.11, 0.11, 0.03), mul(m, b, 0, 0.055, 0), D);
}
export function slicePlate(b: RoomBuilder, dc: RoomDecals, m: M4, n = 4) {
  b.add(KM.ceramic, plateGeo(0.095), m, D);
  for (let i = 0; i < n; i++) b.add(KM.atlas, regionUv(new THREE.BoxGeometry(0.1, 0.014, 0.1), dc.toast[1]), mul(m, b, 0, 0.03 + i * 0.015, 0, i * 0.2), { detail: true, boxMap: 0 });
}

/** A tray of eggs. */
export function eggTray(b: RoomBuilder, m: M4) {
  b.add({ color: '#b9a88a', roughness: 0.95 }, new THREE.BoxGeometry(0.3, 0.03, 0.3), mul(m, b, 0, 0.015, 0), D);
  const egg = cached('egg', () => new THREE.SphereGeometry(0.022, 10, 8).scale(1, 1.3, 1));
  for (let i = 0; i < 5; i++) for (let j = 0; j < 5; j++) b.add({ color: (i * 3 + j) % 4 ? '#c98f5e' : '#e6c9a6', roughness: 0.5 }, egg, mul(m, b, -0.12 + i * 0.06, 0.045, -0.12 + j * 0.06), D);
}

/**
 * The steel cup cabinet on the wall behind a kopi station: open shelf of glass mugs below, cups and
 * saucers behind sliding glass above (after the cabinet in "Coffeemakers; Storytellers", Commons, 2023).
 * Origin at the wall, bottom shelf; local +z comes out of the wall.
 */
export function mugRack(b: RoomBuilder, m: M4, w: number) {
  const hgt = 0.64, dpt = 0.28;
  b.add(KM.steelDull, new THREE.BoxGeometry(w, hgt, 0.01), mul(m, b, 0, hgt / 2, 0.005));
  for (const s of [-1, 1]) b.add(KM.steel, new THREE.BoxGeometry(0.014, hgt, dpt), mul(m, b, (s * (w - 0.014)) / 2, hgt / 2, dpt / 2));
  b.add(KM.steel, roundBoxGeo(w + 0.02, 0.03, dpt + 0.02, 0.01), mul(m, b, 0, hgt, dpt / 2));
  for (const y of [0, 0.3]) {
    b.add(KM.steel, new THREE.BoxGeometry(w, 0.012, dpt), mul(m, b, 0, y, dpt / 2));
    b.add(KM.steel, new THREE.BoxGeometry(w, 0.03, 0.008), mul(m, b, 0, y + 0.02, dpt - 0.004), D);
  }
  // sliding glass over the upper shelf: two panes on their tracks, one slid half open
  b.add(KM.glass, new THREE.BoxGeometry(w * 0.52, 0.3, 0.005), mul(m, b, -w * 0.24, 0.47, dpt - 0.012), { noFlat: true });
  b.add(KM.glass, new THREE.BoxGeometry(w * 0.52, 0.3, 0.005), mul(m, b, w * 0.1, 0.47, dpt - 0.024), { noFlat: true });
  for (const [x, z] of [[-w * 0.24 + w * 0.2, dpt - 0.008], [w * 0.1 - w * 0.2, dpt - 0.02]]) b.add(KM.blackSteel, new THREE.BoxGeometry(0.02, 0.06, 0.008), mul(m, b, x, 0.47, z), D);
  const n = Math.floor((w - 0.1) / 0.1);
  for (let i = 0; i < n; i++) {
    const x = -w / 2 + 0.1 + i * 0.1;
    glassMug(b, mul(m, b, x, 0.012, 0.09, 1.2));
    glassMug(b, mul(m, b, x, 0.012, 0.19, 1.2));
    // kopi cups stacked two high on their saucers, upper shelf
    for (let k = 0; k < 2; k++) {
      b.add(KM.ceramic, kopiCupGeo(), mul(m, b, x, 0.312 + k * 0.05, 0.1), D);
      b.add(KM.ceramic, cupHandleGeo(), mul(m, b, x, 0.312 + k * 0.05, 0.1, 0.9), D);
    }
    if (i % 2 === 0) for (let k = 0; k < 6; k++) b.add(KM.ceramic, saucerGeo(), mul(m, b, x + 0.05, 0.312 + k * 0.008, 0.2), D);
  }
}

/** Upright glass-door drinks chiller, door facing local +z. */
export function drinksFridge(b: RoomBuilder, dc: RoomDecals, m: M4, rnd: () => number, w = 0.66, h = 1.95, dpt = 0.62) {
  const t = 0.035;
  const white: MatSpec = { color: '#eceff0', roughness: 0.4 };
  b.add(white, new THREE.BoxGeometry(w, h, t), mul(m, b, 0, h / 2, -dpt / 2 + t / 2));
  for (const s of [-1, 1]) b.add(white, new THREE.BoxGeometry(t, h, dpt), mul(m, b, (s * (w - t)) / 2, h / 2, 0));
  b.add(white, new THREE.BoxGeometry(w, t, dpt), mul(m, b, 0, h - t / 2, 0));
  b.add(KM.blackSteel, new THREE.BoxGeometry(w, 0.16, dpt), mul(m, b, 0, 0.08, 0));
  // lit header and the light strip inside the door frame
  b.add(KM.atlasLit, regionPlane(w - 0.04, 0.2, dc.fridge), mul(m, b, 0, h - 0.13, dpt / 2 + 0.002), { boxMap: 0 });
  b.add(KM.tube, new THREE.BoxGeometry(0.02, h - 0.5, 0.02), mul(m, b, -w / 2 + t + 0.015, 0.16 + (h - 0.5) / 2 + 0.03, dpt / 2 - 0.05), { noFlat: true });
  // inner liner, bright from its own lamp
  b.add({ color: '#ffffff', emissive: '#dfeeff', emissiveIntensity: 0.45, roughness: 0.6, noAO: true }, new THREE.PlaneGeometry(w - 2 * t, h - 0.45), mul(m, b, 0, 0.16 + (h - 0.45) / 2, -dpt / 2 + t + 0.002), { noFlat: true });
  // shelves and stock
  const cols = ['#c8141e', '#1f7a3d', '#f2c230', '#1f5fae', '#e36a1c', '#101010', '#7a1fa0', '#d9d9d9', '#2aa1a1', '#8a4b1c'];
  const sh = 5, y0 = 0.19, pitch = (h - 0.5) / sh;
  for (let s = 0; s < sh; s++) {
    const y = y0 + s * pitch;
    b.add(KM.steelDull, new THREE.BoxGeometry(w - 2 * t - 0.01, 0.008, dpt - 0.1), mul(m, b, 0, y, 0));
    const bottles = s >= 3;
    const n = Math.floor((w - 2 * t - 0.04) / (bottles ? 0.07 : 0.072));
    const c0 = Math.floor(rnd() * cols.length);
    for (let i = 0; i < n; i++) {
      const x = -(n - 1) * 0.036 + i * 0.072;
      const col = cols[(c0 + Math.floor(i / 2)) % cols.length];
      for (const z of [dpt / 2 - 0.1]) { // the front row only: the band behind stands for the rest
        const tm = mul(m, b, x, y + 0.006, z, i * 2.1);
        if (bottles) {
          b.add({ color: col, roughness: 0.25 }, bottleGeo(), tm, D);
          b.add({ color: '#f4f1e6', roughness: 0.5 }, bottleLabelGeo(), tm, D);
          b.add({ color: '#e9e9e9', roughness: 0.5 }, bottleCapGeo(), tm, D);
        } else {
          b.add({ color: col, roughness: 0.35, metalness: 0.5 }, canBodyGeo(), tm, D);
          b.add(KM.alu, canEndsGeo(), tm, D);
        }
      }
    }
    // the same stock as one coloured band, for the simplified room
    b.add({ color: cols[c0], roughness: 0.5 }, new THREE.BoxGeometry(w - 2 * t - 0.06, bottles ? 0.2 : 0.11, 0.02), mul(m, b, 0, y + (bottles ? 0.11 : 0.062), dpt / 2 - 0.2));
  }
  // door: glass in a frame, with the handle
  b.add(KM.glassDoor, new THREE.BoxGeometry(w - 0.08, h - 0.5, 0.012), mul(m, b, 0, 0.16 + (h - 0.5) / 2 + 0.03, dpt / 2 + 0.008), { noFlat: true });
  for (const s of [-1, 1]) b.add(KM.blackSteel, new THREE.BoxGeometry(0.04, h - 0.42, 0.03), mul(m, b, (s * (w - 0.04)) / 2, 0.16 + (h - 0.42) / 2, dpt / 2 + 0.012));
  b.add(KM.blackSteel, new THREE.BoxGeometry(w, 0.04, 0.03), mul(m, b, 0, 0.18, dpt / 2 + 0.012));
  b.add(KM.blackSteel, new THREE.BoxGeometry(w, 0.04, 0.03), mul(m, b, 0, h - 0.26, dpt / 2 + 0.012));
  b.add(KM.chrome, new THREE.BoxGeometry(0.02, 0.4, 0.03), mul(m, b, w / 2 - 0.07, 1.05, dpt / 2 + 0.04), D);
}

/** Bottle crate with hand holes; `n` stacked. */
export function crateStack(b: RoomBuilder, dc: RoomDecals, x: number, z: number, ry: number, n: number, cols: string[]) {
  for (let i = 0; i < n; i++) {
    const m = b.at(x + (i % 2) * 0.012, i * 0.3, z, ry + (i % 2 ? 0.04 : -0.03));
    const col: MatSpec = { color: cols[i % cols.length], roughness: 0.55 };
    b.add(col, new THREE.BoxGeometry(0.4, 0.29, 0.3), mul(m, b, 0, 0.145, 0));
    for (const s of [-1, 1]) {
      b.add({ color: '#0d0d0d', roughness: 0.9 }, new THREE.BoxGeometry(0.12, 0.04, 0.004), mul(m, b, 0, 0.23, s * 0.151), D);
      b.add({ color: '#0d0d0d', roughness: 0.9 }, new THREE.BoxGeometry(0.004, 0.04, 0.1), mul(m, b, s * 0.201, 0.23, 0), D);
      for (let k = 0; k < 3; k++) b.add({ color: '#0d0d0d', roughness: 0.9 }, new THREE.BoxGeometry(0.3, 0.02, 0.003), mul(m, b, 0, 0.06 + k * 0.05, s * 0.1512), D);
    }
  }
  shadowBlob(b, dc, x, z, 0.75, 0.62, ry);
}

// ------------------------------------------------------------------ walls and ceiling

/** Surface-mounted fluorescent batten along x (ry turns it): white steel body, bare tube, end caps. */
export function tubeLight(b: RoomBuilder, x: number, y: number, z: number, len = 1.22, ry = 0) {
  b.box({ color: '#eceee9', roughness: 0.5 }, x, y - 0.045, z, len + 0.05, 0.045, 0.07, ry);
  b.add(KM.tube, new THREE.CylinderGeometry(0.014, 0.014, len, 8).rotateZ(Math.PI / 2), b.at(x, y - 0.062, z, ry), { noFlat: false });
}

/** Ceiling fan hub on its down-rod (the blades are hung by the system so they can turn). */
export function fanHub(b: RoomBuilder, x: number, ceil: number, z: number): { x: number; y: number; z: number } {
  const drop = 0.5;
  b.cyl(KM.cream, x, ceil - 0.05, z, 0.05, 0.03, 0.05, 12);
  b.cyl(KM.cream, x, ceil - drop, z, 0.011, 0.011, drop - 0.04, 6);
  b.lathe(KM.cream, x, ceil - drop - 0.13, z, [[0.0005, 0], [0.05, 0.005], [0.1, 0.03], [0.11, 0.07], [0.1, 0.11], [0.04, 0.13], [0.012, 0.135]], 16, [3]);
  return { x, y: ceil - drop - 0.075, z };
}

/** Wall-mounted oscillating fan at (x, y, z), facing `ry`. */
export function wallFan(b: RoomBuilder, dc: RoomDecals, x: number, y: number, z: number, ry: number, tilt = 0.3) {
  const m = b.at(x, y, z, ry);
  b.add(KM.cream, new THREE.BoxGeometry(0.1, 0.14, 0.03), mul(m, b, 0, 0, 0.015));
  b.add(KM.cream, new THREE.CylinderGeometry(0.014, 0.014, 0.16, 6).rotateX(Math.PI / 2 - 0.6), mul(m, b, 0, 0.04, 0.09));
  const h = mul(m, b, 0, 0.1, 0.2, 0, tilt);
  b.add(KM.cream, lathe([[0.0005, 0], [0.05, 0.004], [0.065, 0.04], [0.06, 0.1], [0.03, 0.13], [0.0005, 0.135]], 12).clone().rotateX(Math.PI / 2).translate(0, 0, -0.1), h);
  // guard: wire rings front and back with the spokes as an alpha-tested decal, and the three blades inside
  const R = 0.2;
  for (const zz of [0.035, 0.11]) {
    b.add(KM.atlasCut, regionPlane(R * 2, R * 2, dc.fanGuard), mul(h, b, 0, 0, zz), { boxMap: 0, noFlat: true });
  }
  b.add(KM.chrome, new THREE.TorusGeometry(R, 0.006, 5, 24), mul(h, b, 0, 0, 0.072), D);
  for (let k = 0; k < 3; k++) b.add({ color: '#9fb4c9', roughness: 0.4, transparent: true, opacity: 0.55, noAO: true }, new THREE.CircleGeometry(R * 0.9, 6, 0, 1.0).translate(0, 0, 0), mul(h, b, 0, 0, 0.07, 0, 0, (k / 3) * Math.PI * 2), { noFlat: true });
}

export function wallClock(b: RoomBuilder, dc: RoomDecals, x: number, y: number, z: number, ry: number) {
  const m = b.at(x, y, z, ry);
  b.add(KM.blackSteel, lathe([[0.0005, 0], [0.165, 0], [0.17, 0.006], [0.17, 0.03], [0.158, 0.034], [0.155, 0.012], [0.0005, 0.012]], 28, [1, 3, 4, 5]).clone().rotateX(Math.PI / 2), m);
  b.add(KM.atlas, regionUv(new THREE.CircleGeometry(0.155, 28), dc.clock), mul(m, b, 0, 0, 0.014), { boxMap: 0, flat: '#f1f0ea' });
  b.add(KM.glass, new THREE.CircleGeometry(0.156, 20), mul(m, b, 0, 0, 0.031), { noFlat: true, detail: true });
}

/** A printed sheet on the wall (calendar, licence, card), optionally in a thin frame. */
export function wallPrint(b: RoomBuilder, region: AtlasRegion, x: number, y: number, z: number, w: number, h: number, ry: number, frame: string | null = null, flat = '#e8e4d8', lit = false) {
  const m = b.at(x, y, z, ry);
  if (frame) b.add({ color: frame, roughness: 0.5 }, new THREE.BoxGeometry(w + 0.03, h + 0.03, 0.014), mul(m, b, 0, 0, 0.007));
  b.add(lit ? KM.atlasLit : KM.atlas, regionPlane(w, h, region), mul(m, b, 0, 0, frame ? 0.0155 : 0.004), { boxMap: 0, flat });
}

/** Lightbox menu hung from the ceiling on two rods: lit face toward `ry`, steel case. */
export function menuLightbox(b: RoomBuilder, region: AtlasRegion, x: number, y: number, z: number, w: number, h: number, ry: number, ceil: number) {
  const m = b.at(x, y, z, ry);
  b.add({ color: '#2a2b2d', roughness: 0.5, metalness: 0.3 }, new THREE.BoxGeometry(w + 0.05, h + 0.05, 0.11), m);
  b.add(KM.atlasLit, regionPlane(w, h, region), mul(m, b, 0, 0, 0.0565), { boxMap: 0 });
  for (const s of [-1, 1]) b.add(KM.blackSteel, new THREE.CylinderGeometry(0.008, 0.008, ceil - y - h / 2, 6).translate(0, (ceil - y - h / 2) / 2 + h / 2, 0), mul(m, b, s * (w / 2 - 0.15), 0, 0));
}

/** Red altar shelf high on a wall: lacquer box, brass urn, electric candles, a plate of oranges. */
export function altarShelf(b: RoomBuilder, dc: RoomDecals, x: number, y: number, z: number, ry: number) {
  const m = b.at(x, y, z, ry);
  const red: MatSpec = { color: '#a5121a', roughness: 0.35 };
  b.add(red, new THREE.BoxGeometry(0.56, 0.03, 0.3), mul(m, b, 0, 0, 0.15));
  b.add(red, new THREE.BoxGeometry(0.56, 0.5, 0.02), mul(m, b, 0, 0.26, 0.01));
  for (const s of [-1, 1]) b.add(red, new THREE.BoxGeometry(0.02, 0.5, 0.28), mul(m, b, s * 0.27, 0.26, 0.14));
  b.add(red, new THREE.BoxGeometry(0.6, 0.03, 0.32), mul(m, b, 0, 0.52, 0.16));
  for (const s of [-1, 1]) b.add(red, new THREE.BoxGeometry(0.025, 0.2, 0.2).translate(0, -0.1, 0.1), mul(m, b, s * 0.2, 0, 0, 0, 0.5));
  b.add(KM.atlas, regionPlane(0.26, 0.26, dc.redPaper[0]), mul(m, b, 0, 0.3, 0.022), { boxMap: 0, flat: '#b3141d' });
  // incense urn, two red electric candles, oranges
  b.add(KM.gold, lathe([[0.0005, 0], [0.03, 0], [0.035, 0.01], [0.05, 0.05], [0.055, 0.07], [0.05, 0.075], [0.0005, 0.075]], 12, [1, 5]), mul(m, b, 0, 0.015, 0.2), D);
  for (const s of [-1, 1]) {
    b.add(KM.red, new THREE.CylinderGeometry(0.012, 0.014, 0.11, 8).translate(0, 0.055, 0), mul(m, b, s * 0.18, 0.015, 0.2), D);
    b.add(KM.redLamp, new THREE.SphereGeometry(0.014, 8, 6).scale(1, 1.6, 1), mul(m, b, s * 0.18, 0.145, 0.2), { noFlat: true });
  }
  b.add(KM.ceramic, saucerGeo(), mul(m, b, 0.1, 0.015, 0.11, 0, 0, 0, 1.2), D);
  for (const [dx, dz, dy] of [[0.08, 0.1, 0], [0.125, 0.105, 0], [0.1, 0.135, 0], [0.1, 0.112, 0.04]] as [number, number, number][]) b.add({ color: '#e8851a', roughness: 0.6 }, new THREE.SphereGeometry(0.026, 10, 8), mul(m, b, dx, 0.055 + dy, dz), D);
}

/** Television on a wall bracket, tilted down. */
export function wallTv(b: RoomBuilder, dc: RoomDecals, x: number, y: number, z: number, ry: number) {
  const m = b.at(x, y, z, ry);
  b.add(KM.blackSteel, new THREE.BoxGeometry(0.06, 0.06, 0.2), mul(m, b, 0, 0, 0.1));
  const t = mul(m, b, 0, 0, 0.22, 0, 0.22);
  b.add({ color: '#101113', roughness: 0.4 }, new THREE.BoxGeometry(0.92, 0.54, 0.05), t);
  b.add(KM.atlasLit, regionPlane(0.88, 0.5, dc.tv), mul(t, b, 0, 0, 0.0265), { boxMap: 0 });
}

/** Wall-hung hand basin with a pillar tap and the waste pipe below. */
export function handBasin(b: RoomBuilder, dc: RoomDecals, x: number, z: number, ry: number) {
  const m = b.at(x, 0, z, ry);
  b.add(KM.ceramic, lathe([[0.0005, 0.74], [0.1, 0.745], [0.17, 0.78], [0.2, 0.84], [0.21, 0.86], [0.2, 0.865], [0.17, 0.8], [0.1, 0.765], [0.0005, 0.76]], 18, [4, 5]).clone().scale(1.15, 1, 0.9), mul(m, b, 0, 0, 0.2));
  b.add(KM.ceramic, new THREE.BoxGeometry(0.48, 0.1, 0.06), mul(m, b, 0, 0.82, 0.03));
  b.add(KM.chrome, new THREE.CylinderGeometry(0.012, 0.014, 0.12, 8).translate(0, 0.06, 0), mul(m, b, 0, 0.865, 0.05), D);
  b.add(KM.chrome, new THREE.CylinderGeometry(0.008, 0.008, 0.11, 6).rotateX(Math.PI / 2).translate(0, 0.11, 0.05), mul(m, b, 0, 0.865, 0.05), D);
  b.add(KM.chrome, new THREE.CylinderGeometry(0.018, 0.018, 0.5, 8).translate(0, 0.49, 0), mul(m, b, 0, 0, 0.16), D);
  shadowBlob(b, dc, x, z, 0.5, 0.4, ry);
}

/** LPG cylinder standing on the floor. */
export function gasCylinder(b: RoomBuilder, dc: RoomDecals, x: number, z: number, color = '#b0261c') {
  b.add({ color, roughness: 0.5 }, gasCylinderGeo(), b.at(x, 0, z));
  shadowBlob(b, dc, x, z, 0.5);
}

/** Stacked red plastic stools (the spare seats every coffee shop keeps). */
function stoolGeo(): THREE.BufferGeometry {
  return cached('plasticstool', () => {
    // the round moulded stool: flared skirt with four leg cut-outs suggested by ribs, rolled seat rim, dished top with a finger hole
    const body = lathe([[0.168, 0], [0.172, 0.006], [0.16, 0.02], [0.132, 0.4], [0.136, 0.43], [0.145, 0.445], [0.142, 0.456], [0.12, 0.46], [0.03, 0.452], [0.022, 0.44], [0.0005, 0.44]], 22, [1, 2, 4, 6]).clone();
    const parts = [body];
    for (let k = 0; k < 4; k++) {
      const a = (k / 4) * Math.PI * 2 + Math.PI / 4;
      const rib = new THREE.BoxGeometry(0.03, 0.36, 0.012).rotateX(-0.073).translate(0, 0.21, 0.148).rotateY(a);
      parts.push(rib);
    }
    return mergeAll(parts);
  });
}
export function stoolStack(b: RoomBuilder, dc: RoomDecals, x: number, z: number, n: number, color = '#c8141e') {
  for (let i = 0; i < n; i++) b.add({ color, roughness: 0.4, side: THREE.DoubleSide }, stoolGeo(), b.at(x, i * 0.075, z, i * 0.06));
  shadowBlob(b, dc, x, z, 0.55);
}

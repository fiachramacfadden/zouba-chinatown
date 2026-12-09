// Furniture and fittings for interiors, built into a Builder in room-local metres (x along the front,
// z inward, y up from the room floor). Proportions are taken from the reference photos (REFERENCE.md):
// Ya Kuan's backless timber stools and white chrome-based tables, kopitiam round tables and plastic
// chairs, medical-hall drawer walls, convenience-store fridges and gondolas.
import * as THREE from 'three';
import type { AtlasRegion, Builder, MatSpec } from './kit';

export const M = {
  chrome: { color: '#d7dadd', roughness: 0.22, metalness: 0.95, envMapIntensity: 0.9 } as MatSpec,
  steel: { color: '#b9bcbf', roughness: 0.35, metalness: 0.85, envMapIntensity: 0.8 } as MatSpec,
  blackSteel: { color: '#1f2022', roughness: 0.55, metalness: 0.5 } as MatSpec,
  whiteTop: { color: '#f6f6f3', roughness: 0.35 } as MatSpec,
  whitePaint: { color: '#f2f1ec', roughness: 0.75 } as MatSpec,
  whiteGloss: { color: '#f7f7f4', roughness: 0.25 } as MatSpec,
  stoolWood: { pbr: 'wood_dark', color: '#8a5a48', roughness: 0.55, scale: 0.6 } as MatSpec,
  warmWood: { pbr: 'wood', color: '#ffffff', roughness: 0.5, scale: 0.9 } as MatSpec,
  marble: { pbr: 'marble', color: '#ffffff', roughness: 0.18, scale: 0.8, envMapIntensity: 0.7 } as MatSpec,
  glass: { color: '#cfe3e6', roughness: 0.04, metalness: 0.1, transparent: true, opacity: 0.16, noAO: true, castShadow: false, envMapIntensity: 1.2 } as MatSpec,
  ceramicWhite: { color: '#fbfbf8', roughness: 0.18 } as MatSpec,
  lamp: { color: '#ffffff', emissive: '#fff3dc', emissiveIntensity: 2.2, noAO: true } as MatSpec,
  lampCool: { color: '#ffffff', emissive: '#f2f7ff', emissiveIntensity: 2.4, noAO: true } as MatSpec,
  black: { color: '#2b2b2e', roughness: 0.45 } as MatSpec,
  rubber: { color: '#2a2a2a', roughness: 0.9 } as MatSpec,
  paper: { color: '#f4efe4', roughness: 0.9 } as MatSpec,
};

export const ATLAS: MatSpec = { atlas: true, color: '#ffffff', roughness: 0.6, noAO: true };
export const ATLAS_GLOSS: MatSpec = { atlas: true, color: '#ffffff', roughness: 0.25, noAO: true };
export const ATLAS_LIT: MatSpec = { atlas: true, color: '#ffffff', roughness: 0.4, emissive: '#ffffff', emissiveIntensity: 1.05, noAO: true };

/** Backless square timber stool with splayed legs and two rings of stretchers (Ya Kuan). */
export function timberStool(b: Builder, x: number, z: number, seatH = 0.46, ry = 0, mat: MatSpec = M.stoolWood) {
  const top = 0.32, leg = 0.035;
  b.box(mat, x, seatH - 0.035, z, top, 0.035, top, ry);
  b.box(mat, x, seatH - 0.09, z, top - 0.04, 0.055, top - 0.04, ry);
  const c = Math.cos(ry), s = Math.sin(ry);
  const at = (lx: number, lz: number): [number, number] => [x + lx * c + lz * s, z - lx * s + lz * c];
  const spread = 0.025;
  for (const [lx, lz] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
    const [px, pz] = at(lx * (top / 2 - 0.035 + spread / 2), lz * (top / 2 - 0.035 + spread / 2));
    b.box(mat, px, 0, pz, leg, seatH - 0.09, leg, ry);
  }
  for (const y of seatH > 0.6 ? [0.18, 0.42] : [0.14]) {
    const w = top - 0.03;
    for (const [lx, lz, rot] of [[0, -1, 0], [0, 1, 0], [-1, 0, Math.PI / 2], [1, 0, Math.PI / 2]]) {
      const [px, pz] = at((lx * w) / 2 - lx * 0.03, (lz * w) / 2 - lz * 0.03);
      b.box(mat, px, y, pz, w - 0.03, 0.025, 0.02, ry + rot);
    }
    if (seatH > 0.6) {
      // a foot ring is where people rest their feet on a bar stool
    }
  }
}

/** Rectangular table: white top, chrome cross-pedestal base (Ya Kuan Maxwell). */
export function pedestalTable(b: Builder, x: number, z: number, w: number, d: number, h: number, ry = 0, top: MatSpec = M.whiteTop) {
  b.box(top, x, h - 0.03, z, w, 0.03, d, ry);
  b.box(M.chrome, x, h - 0.06, z, w - 0.1, 0.03, d - 0.1, ry);
  b.cyl(M.chrome, x, 0.03, z, 0.035, 0.035, h - 0.09, 12);
  // four-star foot
  for (const a of [0, Math.PI / 2]) b.box(M.chrome, x, 0, z, 0.62, 0.035, 0.06, ry + Math.PI / 4 + a);
  for (const [dx, dz] of [[0.21, 0.21], [-0.21, 0.21], [0.21, -0.21], [-0.21, -0.21]]) {
    const c = Math.cos(ry), s = Math.sin(ry);
    b.cyl(M.rubber, x + dx * c + dz * s, 0, z - dx * s + dz * c, 0.03, 0.03, 0.012, 8);
  }
}

/** Round pedestal table (kopitiam / marble-top). */
export function roundTable(b: Builder, x: number, z: number, r: number, h: number, top: MatSpec, base: MatSpec = M.blackSteel) {
  b.cyl(top, x, h - 0.035, z, r, r, 0.035, 32);
  b.cyl(M.blackSteel, x, h - 0.07, z, r * 0.35, r * 0.35, 0.035, 16);
  b.cyl(base, x, 0.02, z, 0.04, 0.04, h - 0.09, 12);
  b.cyl(base, x, 0, z, 0.26, 0.3, 0.025, 20);
}

/** Moulded plastic armless chair (kopitiam), facing +z rotated by ry. */
export function plasticChair(b: Builder, x: number, z: number, ry: number, color = '#1b1b1c') {
  const mat: MatSpec = { color, roughness: 0.45 };
  const c = Math.cos(ry), s = Math.sin(ry);
  const at = (lx: number, lz: number): [number, number] => [x + lx * c + lz * s, z - lx * s + lz * c];
  b.box(mat, x, 0.43, z, 0.42, 0.035, 0.4, ry);
  const [bx, bz] = at(0, -0.2);
  b.geo(mat, tilted(b, 0.4, 0.38, 0.03, bx, 0.62, bz, ry, -0.12));
  for (const [lx, lz] of [[-0.18, -0.17], [0.18, -0.17], [0.18, 0.17], [-0.18, 0.17]]) {
    const [px, pz] = at(lx, lz);
    b.box(mat, px, 0, pz, 0.035, 0.43, 0.035, ry);
  }
}

function tilted(_b: Builder, w: number, h: number, d: number, x: number, y: number, z: number, ry: number, rx: number) {
  const g = new THREE.BoxGeometry(w, h, d);
  g.applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(rx, ry, 0, 'YXZ')).setPosition(x, y, z));
  return g;
}

/** Ceiling fan: down-rod, motor, three blades (static: a blur reads as motion at kopitiam speeds). */
export function ceilingFan(b: Builder, x: number, z: number, ceil: number, color = '#1d1d1d') {
  const mat: MatSpec = { color, roughness: 0.5, metalness: 0.3 };
  b.cyl(mat, x, ceil - 0.55, z, 0.012, 0.012, 0.55, 6);
  b.cyl(mat, x, ceil - 0.68, z, 0.11, 0.13, 0.13, 16);
  for (let k = 0; k < 3; k++) {
    const a = (k * Math.PI * 2) / 3 + x * 0.7;
    b.box(mat, x + Math.sin(a) * 0.45, ceil - 0.63, z + Math.cos(a) * 0.45, 0.13, 0.012, 0.72, a);
  }
}

/** Surface-mounted fluorescent batten with an emissive tube. */
export function tubeBatten(b: Builder, x: number, y: number, z: number, len = 1.2, ry = 0, cool = true) {
  b.box(M.whitePaint, x, y, z, len + 0.04, 0.04, 0.08, ry);
  b.box(cool ? M.lampCool : M.lamp, x, y - 0.03, z, len, 0.03, 0.03, ry);
}

/** Recessed round downlight (optionally with a coloured trim ring). */
export function downlight(b: Builder, x: number, ceil: number, z: number, ring: string | null = null, r = 0.09) {
  if (ring) b.cyl({ color: ring, roughness: 0.4 }, x, ceil - 0.012, z, r + 0.035, r + 0.035, 0.012, 20);
  b.cyl(M.lamp, x, ceil - 0.018, z, r, r, 0.008, 20);
}

/** White enamel dome pendant on a cord, bulb glowing inside. */
export function domePendant(b: Builder, x: number, z: number, ceil: number, drop: number) {
  const y = ceil - drop;
  b.cyl(M.black, x, y + 0.18, z, 0.004, 0.004, drop - 0.18, 4);
  b.lathe({ color: '#f4f4f1', roughness: 0.3, side: THREE.DoubleSide }, x, y, z, [[0.2, 0], [0.19, 0.05], [0.14, 0.12], [0.06, 0.16], [0.03, 0.2]], 24);
  b.sphere(M.lamp, x, y + 0.06, z, 0.055);
}

/** Cassette air-con unit flush with the ceiling. */
export function cassetteAC(b: Builder, x: number, z: number, ceil: number) {
  b.box({ color: '#f3f3f1', roughness: 0.5 }, x, ceil - 0.06, z, 0.84, 0.06, 0.84);
  b.box({ color: '#d8d9d6', roughness: 0.7 }, x, ceil - 0.065, z, 0.5, 0.01, 0.5);
  for (const [dx, dz, w, d] of [[0, 0.33, 0.6, 0.06], [0, -0.33, 0.6, 0.06], [0.33, 0, 0.06, 0.6], [-0.33, 0, 0.06, 0.6]]) b.box({ color: '#2b2c2e', roughness: 0.8 }, x + dx, ceil - 0.068, z + dz, w, 0.006, d);
}

/** Green running-man EXIT sign (Singapore style: "EXIT" with an arrow), double sided, lit. */
export function exitSign(b: Builder, x: number, y: number, z: number, ry: number, region: AtlasRegion) {
  b.box(M.whitePaint, x, y - 0.11, z, 0.4, 0.22, 0.05, ry);
  b.panel(ATLAS_LIT, x + Math.sin(ry) * 0.027, y, z + Math.cos(ry) * 0.027, 0.36, 0.13, ry, region);
  b.panel(ATLAS_LIT, x - Math.sin(ry) * 0.027, y, z - Math.cos(ry) * 0.027, 0.36, 0.13, ry + Math.PI, region);
}

/** Kopi cup on a saucer (white porcelain, optional print colour). */
export function cupSaucer(b: Builder, x: number, y: number, z: number, print: string | null = null) {
  // round to the eye at arm's length: 32 sides, a foot, a rolled rim (the old one showed its 16 facets)
  b.lathe(M.ceramicWhite, x, y, z, [[0.0, 0.002], [0.03, 0.002], [0.036, 0], [0.05, 0.004], [0.066, 0.011], [0.075, 0.0125], [0.074, 0.014], [0.06, 0.0115], [0.04, 0.0065], [0.0, 0.006]], 32);
  b.lathe(M.ceramicWhite, x, y + 0.006, z, [[0.0, 0.002], [0.024, 0.002], [0.027, 0], [0.029, 0.004], [0.034, 0.02], [0.0385, 0.045], [0.041, 0.064], [0.0405, 0.0655], [0.039, 0.0655], [0.0365, 0.055], [0.03, 0.022], [0.022, 0.01], [0.0, 0.009]], 32);
  if (print) b.cyl({ color: print, roughness: 0.3 }, x, y + 0.036, z, 0.0388, 0.0368, 0.012, 32, true);
  b.cyl({ color: '#4a2a17', roughness: 0.1 }, x, y + 0.06, z, 0.0368, 0.0368, 0.002, 28);
}

/** Two soft-boiled eggs in a small saucer-bowl, with soy. */
export function eggBowl(b: Builder, x: number, y: number, z: number) {
  b.lathe(M.ceramicWhite, x, y, z, [[0, 0], [0.04, 0], [0.06, 0.025], [0.065, 0.04]], 16);
  b.cyl({ color: '#7a4a1a', roughness: 0.15 }, x, y + 0.02, z, 0.052, 0.052, 0.012, 16);
  b.sphere({ color: '#f3c432', roughness: 0.2 }, x + 0.012, y + 0.033, z, 0.018, 1, 0.5, 1, 10);
}

/** Two triangles of kaya toast on a plate. */
export function toastPlate(b: Builder, x: number, y: number, z: number, plate = '#e05a32') {
  b.cyl({ color: plate, roughness: 0.4 }, x, y, z, 0.1, 0.085, 0.012, 20);
  for (const [dx, a] of [[-0.025, 0.4], [0.035, -0.3]]) {
    b.box({ color: '#c88a46', roughness: 0.85 }, x + dx, y + 0.012, z, 0.075, 0.022, 0.09, a);
    b.box({ color: '#4f7a2a', roughness: 0.6 }, x + dx, y + 0.034 - 0.011, z, 0.068, 0.005, 0.082, a);
  }
}

/** Maroon plastic tray. */
export function tray(b: Builder, x: number, y: number, z: number, ry = 0, color = '#7b2530') {
  const mat: MatSpec = { color, roughness: 0.55 };
  b.box(mat, x, y, z, 0.42, 0.012, 0.3, ry);
  const c = Math.cos(ry), s = Math.sin(ry);
  for (const [lx, lz, w, d] of [[0, 0.145, 0.42, 0.012], [0, -0.145, 0.42, 0.012], [0.205, 0, 0.012, 0.3], [-0.205, 0, 0.012, 0.3]]) b.box(mat, x + lx * c + lz * s, y, z - lx * s + lz * c, w, 0.025, d, ry);
}

/** Generic merchandise: rows of small boxes / packets in seeded colours on a shelf front edge. */
export function goodsRow(b: Builder, x0: number, x1: number, y: number, z: number, depth: number, hMax: number, palette: string[], seed: number, alongZ = false) {
  let s = seed * 9301 + 49297;
  const rnd = () => ((s = (s * 9301 + 49297) % 233280) / 233280);
  let p = x0 + 0.01;
  while (p < x1 - 0.05) {
    const w = 0.05 + rnd() * 0.1;
    const h = hMax * (0.55 + rnd() * 0.45);
    if (p + w > x1) break;
    const col = palette[Math.floor(rnd() * palette.length)];
    const mat: MatSpec = { color: col, roughness: 0.55 };
    if (alongZ) b.box(mat, z, y, p + w / 2, depth * (0.7 + rnd() * 0.3), h, w - 0.008);
    else b.box(mat, p + w / 2, y, z, w - 0.008, h, depth * (0.7 + rnd() * 0.3));
    p += w;
  }
}

/** Open shelving bay against a wall: uprights, shelves, goods. Wall at z = zWall, shelves stick out toward -z by depth (or +z if facing > 0). */
export function shelfBay(
  b: Builder,
  x0: number,
  x1: number,
  zWall: number,
  depth: number,
  facing: 1 | -1,
  levels: number[],
  frame: MatSpec,
  palette: string[],
  seed: number
) {
  const zc = zWall + (facing * depth) / 2;
  b.box(frame, x0 + 0.02, 0, zc, 0.04, levels[levels.length - 1] + 0.3, depth);
  b.box(frame, x1 - 0.02, 0, zc, 0.04, levels[levels.length - 1] + 0.3, depth);
  b.box(frame, (x0 + x1) / 2, 0, zWall + facing * 0.01, x1 - x0, levels[levels.length - 1] + 0.3, 0.02);
  levels.forEach((y, i) => {
    b.box(frame, (x0 + x1) / 2, y - 0.02, zc, x1 - x0 - 0.08, 0.02, depth);
    const next = levels[i + 1] ?? y + 0.32;
    goodsRow(b, x0 + 0.05, x1 - 0.05, y, zc + facing * 0.02, depth * 0.85, Math.min(0.3, next - y - 0.05), palette, seed + i * 7.3);
  });
}

/** Rotate a set of goods along a side wall: same as shelfBay but along z. Wall at x = xWall, facing +x or -x. */
export function shelfBayZ(
  b: Builder,
  z0: number,
  z1: number,
  xWall: number,
  depth: number,
  facing: 1 | -1,
  levels: number[],
  frame: MatSpec,
  palette: string[],
  seed: number
) {
  const xc = xWall + (facing * depth) / 2;
  const top = levels[levels.length - 1] + 0.3;
  b.box(frame, xc, 0, z0 + 0.02, depth, top, 0.04);
  b.box(frame, xc, 0, z1 - 0.02, depth, top, 0.04);
  b.box(frame, xWall + facing * 0.01, 0, (z0 + z1) / 2, 0.02, top, z1 - z0);
  let s = seed * 9301 + 49297;
  const rnd = () => ((s = (s * 9301 + 49297) % 233280) / 233280);
  levels.forEach((y, i) => {
    b.box(frame, xc, y - 0.02, (z0 + z1) / 2, depth, 0.02, z1 - z0 - 0.08);
    const next = levels[i + 1] ?? y + 0.32;
    const hMax = Math.min(0.3, next - y - 0.05);
    let p = z0 + 0.06;
    while (palette.length && p < z1 - 0.1) {
      const w = 0.05 + rnd() * 0.1;
      if (p + w > z1 - 0.05) break;
      const h = hMax * (0.55 + rnd() * 0.45);
      b.box({ color: palette[Math.floor(rnd() * palette.length)], roughness: 0.55 }, xc + facing * 0.02, y, p + w / 2, depth * (0.7 + rnd() * 0.3), h, w - 0.008);
      p += w;
    }
  });
}

/** Reach-in glass-door fridge bank along a side wall (x = xWall, facing +x/-x), lit inside. */
export function fridgeBankZ(b: Builder, z0: number, z1: number, xWall: number, facing: 1 | -1, h = 2.05, seed = 3, stock = true) {
  const depth = 0.72;
  const xc = xWall + (facing * depth) / 2;
  const body: MatSpec = { color: '#1d1f22', roughness: 0.5, metalness: 0.4 };
  b.box(body, xc, 0, (z0 + z1) / 2, depth, 0.12, z1 - z0);
  b.box(body, xc, h - 0.2, (z0 + z1) / 2, depth, 0.2, z1 - z0);
  b.box({ color: '#e9eef2', roughness: 0.4, emissive: '#cfe0ff', emissiveIntensity: 0.25 }, xWall + facing * 0.03, 0.12, (z0 + z1) / 2, 0.04, h - 0.32, z1 - z0);
  // solid end panels: without them the half-empty depth of the shelves shows through the bank's open ends
  for (const ze of [z0 + 0.02, z1 - 0.02]) b.box(body, xc, 0, ze, depth, h, 0.04);
  const doors = Math.max(1, Math.round((z1 - z0) / 0.75));
  const dw = (z1 - z0) / doors;
  const pal = ['#d62828', '#1d4ed8', '#16a34a', '#f59e0b', '#f4f4f4', '#0e7490', '#be185d', '#65a30d', '#facc15', '#7c3aed'];
  for (let k = 0; k < doors; k++) {
    const za = z0 + k * dw, zb = za + dw;
    b.box(body, xWall + facing * (depth - 0.02), 0.12, za + 0.025, 0.05, h - 0.32, 0.05);
    for (const y of [0.18, 0.6, 1.0, 1.4]) {
      b.box({ color: '#cfd3d6', roughness: 0.4, metalness: 0.6 }, xc - facing * 0.03, y - 0.01, (za + zb) / 2, depth - 0.12, 0.01, dw - 0.06);
      // bottles and cans in rows
      let s = (seed + k * 13 + y * 7) * 9301 + 49297;
      const rnd = () => ((s = (s * 9301 + 49297) % 233280) / 233280);
      for (let p = za + 0.06; stock && p < zb - 0.06; p += 0.075) {
        const col = pal[Math.floor(rnd() * pal.length)];
        const tall = rnd() < 0.6;
        b.cyl({ color: col, roughness: 0.3 }, xWall + facing * (depth - 0.14), y, p, 0.032, 0.032, tall ? 0.24 : 0.12, 8);
      }
    }
    b.lathe({ color: '#bfc3c6', roughness: 0.3, metalness: 0.9 }, xWall + facing * (depth + 0.02), 0.9, zb - 0.08, [[0.012, 0], [0.012, 0.35]], 6);
  }
  b.panel({ ...M.glass, side: THREE.DoubleSide }, xWall + facing * (depth - 0.005), 0.12 + (h - 0.32) / 2, (z0 + z1) / 2, z1 - z0, h - 0.32, facing > 0 ? Math.PI / 2 : -Math.PI / 2);
}

/** Glass-topped display counter with a lit case and trays inside (bak kwa, herbs), running along x. */
export function displayCounterX(b: Builder, x0: number, x1: number, z: number, d: number, h: number, fill: (b: Builder, x0: number, x1: number, y: number, z0: number, z1: number) => void) {
  const steel = M.steel;
  b.box(steel, (x0 + x1) / 2, 0, z, x1 - x0, 0.5, d);
  b.box({ color: '#f4f4f2', roughness: 0.3, emissive: '#fff4e0', emissiveIntensity: 0.15 }, (x0 + x1) / 2, 0.5, z, x1 - x0 - 0.04, 0.02, d - 0.04);
  fill(b, x0 + 0.05, x1 - 0.05, 0.52, z - d / 2 + 0.05, z + d / 2 - 0.05);
  // glass front, top and ends
  b.panel({ ...M.glass, side: THREE.DoubleSide }, (x0 + x1) / 2, 0.5 + (h - 0.5) / 2, z - d / 2, x1 - x0, h - 0.5, 0);
  b.panel({ ...M.glass, side: THREE.DoubleSide }, (x0 + x1) / 2, h, z, x1 - x0, d, 0, undefined, -Math.PI / 2);
  b.box(steel, (x0 + x1) / 2, h - 0.005, z - d / 2, x1 - x0, 0.02, 0.025);
  b.box(steel, x0 + 0.01, 0.5, z, 0.02, h - 0.5, d);
  b.box(steel, x1 - 0.01, 0.5, z, 0.02, h - 0.5, d);
}

/** Wooden drawer wall (百子柜): a grid of drawers with brass bail pulls, in a dark frame. Faces -z (toward the room) at zWall. */
export function drawerWall(b: Builder, x0: number, x1: number, zWall: number, y0: number, y1: number, cols: number, rows: number) {
  const frame: MatSpec = { color: '#151515', roughness: 0.5 };
  const drawer: MatSpec = { pbr: 'wood', color: '#c88a56', roughness: 0.45, scale: 0.7 };
  const brass: MatSpec = { color: '#b8913f', roughness: 0.3, metalness: 0.9 };
  b.box(frame, (x0 + x1) / 2, y0, zWall - 0.3, x1 - x0 + 0.08, y1 - y0 + 0.06, 0.6);
  const w = (x1 - x0) / cols, h = (y1 - y0) / rows;
  for (let i = 0; i < cols; i++)
    for (let j = 0; j < rows; j++) {
      const cx = x0 + (i + 0.5) * w, cy = y0 + 0.03 + j * h;
      b.box(drawer, cx, cy + 0.012, zWall - 0.61, w - 0.024, h - 0.024, 0.03);
      b.box(brass, cx, cy + h / 2 - 0.01, zWall - 0.635, 0.07, 0.012, 0.018);
      b.box(brass, cx, cy + h / 2 + 0.035, zWall - 0.628, 0.022, 0.022, 0.012);
    }
}

/** Big glass apothecary jar with a gold lid and contents colour. */
export function herbJar(b: Builder, x: number, y: number, z: number, contents: string, r = 0.11, h = 0.3) {
  b.cyl({ color: contents, roughness: 0.85 }, x, y + 0.01, z, r * 0.9, r * 0.9, h * 0.75, 14);
  b.cyl({ ...M.glass, opacity: 0.22 }, x, y, z, r, r, h, 16, true);
  b.cyl({ color: '#c9a24a', roughness: 0.3, metalness: 0.8 }, x, y + h, z, r * 1.02, r * 1.02, 0.05, 16);
  b.sphere({ color: '#c9a24a', roughness: 0.3, metalness: 0.8 }, x, y + h + 0.06, z, 0.025);
}

/** Digital weighing scale with a red display. */
export function scale(b: Builder, x: number, y: number, z: number, ry = 0) {
  b.box({ color: '#e8e8e6', roughness: 0.4 }, x, y, z, 0.3, 0.08, 0.32, ry);
  b.box(M.steel, x, y + 0.08, z, 0.26, 0.012, 0.26, ry);
  b.box({ color: '#141414', roughness: 0.3 }, x + Math.sin(ry) * -0.17, y + 0.05, z + Math.cos(ry) * -0.17, 0.2, 0.12, 0.04, ry);
  b.box({ color: '#ff2a1a', emissive: '#ff2a1a', emissiveIntensity: 1.5, noAO: true }, x + Math.sin(ry) * -0.192, y + 0.1, z + Math.cos(ry) * -0.192, 0.12, 0.03, 0.004, ry);
}

/** A poster or print in a thin frame on a wall, facing (fx, fz). */
export function framedPrint(b: Builder, x: number, y: number, z: number, w: number, h: number, facing: [number, number], region: AtlasRegion, frame = '#2b211b') {
  const ry = Math.atan2(facing[0], facing[1]);
  b.box({ color: frame, roughness: 0.5 }, x, y - h / 2 - 0.03, z, w + 0.06, h + 0.06, 0.03, ry);
  b.panel(ATLAS, x + facing[0] * 0.017, y, z + facing[1] * 0.017, w, h, ry, region);
}

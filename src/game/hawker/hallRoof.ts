// What hangs under the roof of Maxwell Food Centre, from the 2024 photographs
// (docs/objects/notes/maxwellHall.md): two rows of round red lanterns down each aisle and a small
// one at every stall front, cream cylinder pendants, white three-blade ceiling fans on long rods,
// twin-tube battens in the side corridors, a conduit run with junction boxes, the blue hexagonal
// tray-return signs, direction boards, exit signs and long printed banners.
//
// `roofPlan()` is where everything hangs (pure data, hall-local metres); the hall draws the far
// shapes from it (plain colours, merged per zone) and the close-up dressing the detailed ones.
//
// Triangles: aisle lantern 580 near / 70 far; stall lantern 330 / 38; pendant 78 (one level);
// fan 168 (one level, one draw call each because it turns); signs 2 to 24.
// Textures: lantern paper 128 x 256; hall signs 512 x 512.
import * as THREE from 'three';
import { CN_FONT, rand } from '../hawkerArt';
import * as G from './propGeo';

export interface RoofPlanIn {
  floor: number;
  /** underside of the trusses' bottom chords above the floor */
  eave: number;
  halfLen: number;
  aisle: number;
  trussStep: number;
  rowStart: number;
  rowEnd: number;
  stalls: { x: number; z: number; facing: number; slotW: number }[];
}
export interface Hang { x: number; y: number; z: number; drop: number; ry?: number; kind?: number }
export interface RoofPlan {
  lanterns: Hang[];
  stallLanterns: Hang[];
  pendants: Hang[];
  fans: Hang[];
  battens: Hang[];
  /** kind: 0 tray-return hexagon, 1 and 2 direction boards, 3 exit, 4 and 5 banners */
  signs: Hang[];
  conduit: { x: number; y: number; z0: number; z1: number }[];
  boxes: Hang[];
  /** oscillating wall fans on brackets under the chords near the stall fronts; ry = where they point */
  wallFans: Hang[];
  /** a galvanised supply duct along part of one aisle (2024 (10)): runs and its diffusers */
  ducts: { x: number; y: number; z0: number; z1: number }[];
  diffusers: Hang[];
  /** horn and box speakers, dome and bullet cameras on the chords and columns; kind 0 horn, 1 box / 0 dome, 1 bullet */
  speakers: Hang[];
  cameras: Hang[];
  /** perforated cable trays under the chords along the stall fronts, and the cables dropping to the fascias */
  trays: { x: number; y: number; z0: number; z1: number }[];
  drops: Hang[];
  /** galvanised strut channels from one truss's bottom chord to the next: what the pendants and the hanging
   *  signs between the trusses are rodded to (a rod never ends in the air) */
  struts: { x: number; y: number; z0: number; z1: number }[];
}

export function roofPlan(P: RoofPlanIn): RoofPlan {
  const r = rand(808);
  const yb = P.floor + P.eave;
  const out: RoofPlan = { lanterns: [], stallLanterns: [], pendants: [], fans: [], battens: [], signs: [], conduit: [], boxes: [], wallFans: [], ducts: [], diffusers: [], speakers: [], cameras: [], trays: [], drops: [], struts: [] };
  // a second stream for what was added later, so the lanterns keep their places
  const q = rand(909);
  const trusses: number[] = [];
  for (let z = -P.halfLen; z <= P.halfLen + 0.01; z += P.trussStep) trusses.push(z);
  const nearestTruss = (z: number) => trusses.reduce((a, t) => (Math.abs(t - z) < Math.abs(a - z) ? t : a), trusses[0]);
  /** a strut channel at x from the truss at or before z0 to the one at or after z1 (nothing if both are one truss) */
  const strut = (x: number, z0: number, z1: number) => {
    const a = trusses.filter((t) => t <= z0 + 0.09).pop() ?? trusses[0];
    const b = trusses.find((t) => t >= z1 - 0.09) ?? trusses[trusses.length - 1];
    if (b - a > 0.2) out.struts.push({ x, y: yb, z0: a, z1: b });
  };
  for (const sx of [-1, 1]) {
    const ax = sx * P.aisle;
    trusses.forEach((tz, i) => {
      if (Math.abs(tz) > P.halfLen - 1) return;
      // lanterns: one in each of two rows at every truss, hung on a cord from the bottom chord
      for (const dx of [-1.15, 1.15]) {
        const drop = 1.5 + (r() - 0.5) * 0.12;
        out.lanterns.push({ x: ax + dx, y: yb - drop, z: tz + (r() - 0.5) * 0.06, drop, ry: r() * 6.28 });
      }
      // pendants: two rows between the trusses, outside the lantern rows. Not a grid: they were hung and
      // re-hung over the years, so positions wander, drops differ, one in twelve is gone, and the
      // newer ones are flat LED discs (kind 1) among the older cream drums (kind 0)
      if (i < trusses.length - 1)
        for (const dx of [-2.35, 2.35]) {
          if (q() < 0.08) continue;
          const kind = q() < 0.38 ? 1 : 0;
          const drop = kind ? 0.9 + q() * 0.5 : 0.5 + q() * 0.3;
          const pz = tz + P.trussStep / 2 + (q() - 0.5) * 0.9;
          out.pendants.push({ x: ax + dx + (q() - 0.5) * 0.5, y: yb - drop, z: pz, drop, kind });
          strut(out.pendants[out.pendants.length - 1].x, pz, pz);
        }
      // fans: two staggered rows, on every other truss, some swapped for an older model (kind 1, cream,
      // bigger motor, shorter rod), positions off the line by a hand's width or more
      if (i % 2 === 1 || i > 0) {
        const outer = i % 2 === 1;
        const kind = q() < 0.35 ? 1 : 0;
        const drop = kind ? 1.2 + q() * 0.15 : 1.45 + q() * 0.25;
        const x = outer ? ax + (i % 4 === 1 ? -1 : 1) * (2.85 + q() * 0.35) : ax + (i % 4 === 0 ? 1 : -1) * (0.02 + q() * 0.25);
        if (q() > 0.06) out.fans.push({ x, y: yb - drop, z: tz + (q() - 0.5) * 0.12, drop, ry: r() * 6.28, kind });
      }
      out.boxes.push({ x: ax + 0.32, y: yb - 0.13, z: tz + 0.18, drop: 0 });
      // wall fans on brackets under the chord by the stall fronts, every third truss, alternating sides
      if (i % 3 === 1 && q() < 0.8) {
        const s2 = (i % 2 ? 1 : -1);
        const fx = ax + s2 * 3.6;
        out.wallFans.push({ x: fx, y: yb - 0.75 - q() * 0.25, z: tz + 0.15, drop: 0.6, ry: s2 > 0 ? -Math.PI / 2 - 0.3 + q() * 0.6 : Math.PI / 2 - 0.3 + q() * 0.6, kind: q() < 0.5 ? 0 : 1 });
      }
      // speakers and cameras on some chords
      if (i % 5 === 2) out.speakers.push({ x: ax + (q() - 0.5) * 3, y: yb - 0.25, z: tz + 0.12, drop: 0.2, ry: q() * 6.28, kind: q() < 0.5 ? 0 : 1 });
      if (i % 7 === 3) out.cameras.push({ x: ax + sx * (q() < 0.5 ? -3.7 : 3.7), y: yb - 0.12, z: tz + 0.14, drop: 0.1, ry: q() * 6.28, kind: q() < 0.6 ? 0 : 1 });
    });
    out.conduit.push({ x: ax + 0.32, y: yb - 0.12, z0: -P.halfLen + 1, z1: P.halfLen - 1 });
    // an older conduit run, painted over, on the other side and only part of the way
    out.conduit.push({ x: ax - 0.55, y: yb - 0.11, z0: -P.halfLen + 4 + q() * 6, z1: P.halfLen - 10 - q() * 8 });
    // cable trays under the chords over both lines of stall fronts, with each stall's cables dropping to its fascia
    for (const fx of [3.85, 11.15]) out.trays.push({ x: sx * fx, y: yb - 0.08, z0: -P.rowEnd, z1: P.rowEnd });
    // twin-tube battens down the side corridor, under the lean-to: rodded up to the underside of its sheeting
    // (maxwellHall.ts: the sheet's underside is 0.29 m under the eave line at x = 17.6)
    for (let z = -P.halfLen + 3; z < P.halfLen - 2; z += P.trussStep * 2) out.battens.push({ x: sx * 17.6, y: yb - 0.95, z, drop: 0.66 });
    // signs over the aisle: the tray-return hexagon in each half, direction boards at the cross
    // aisle and the ends, exit signs, a pair of long banners
    for (const sz of [-1, 1]) {
      out.signs.push({ x: ax, y: yb - 1.75, z: sz * 16.6, drop: 1.15, kind: 0 });
      out.signs.push({ x: ax, y: yb - 1.2, z: sz * (P.rowStart + 0.9), drop: 0.85, kind: 1 });
      out.signs.push({ x: ax, y: yb - 1.2, z: sz * (P.rowEnd - 0.4), drop: 0.85, kind: 2 });
      out.signs.push({ x: ax + sx * 1.9, y: yb - 0.75, z: sz * (P.rowEnd + 1.4), drop: 0.5, kind: 3 });
      out.signs.push({ x: ax - 3.3, y: yb - 1.35, z: sz * 9.15, drop: 0.25, kind: 4, ry: Math.PI / 2 });
      out.signs.push({ x: ax + 3.3, y: yb - 1.35, z: sz * 24.4, drop: 0.25, kind: 5, ry: Math.PI / 2 });
    }
    // their rods go all the way up to strut channels between the trusses' bottom chords (maxwellHall.ts draws
    // the rods at 0.38 of the width): a rod never stops short in the air
    for (const h of out.signs.slice(-12)) {
      h.drop = yb - h.y;
      const w = SIGN_SIZE[h.kind ?? 0][0];
      if (h.ry) strut(h.x, h.z - w * 0.38, h.z + w * 0.38);
      else for (const d of [-w * 0.38, w * 0.38]) strut(h.x + d, h.z, h.z);
    }
  }
  // the supply duct along part of the -x aisle (2024 (10)), on hangers from the chords, a diffuser every second truss
  {
    const x = -P.aisle + 3.1, z0 = -P.halfLen + 3.2, z1 = -3.2;
    out.ducts.push({ x, y: yb - 0.42, z0, z1 });
    for (let z = z0 + 1.5; z < z1 - 0.5; z += P.trussStep * 2) out.diffusers.push({ x, y: yb - 0.62, z, drop: 0.2 });
  }
  // cameras at the ends of each aisle, looking in
  // (on the last truss but one, like the other cameras just off its chord)
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) out.cameras.push({ x: sx * (P.aisle + 2.6), y: yb - 0.12, z: nearestTruss(sz * (P.halfLen - 1.6)) + 0.14, drop: 0.1, ry: sz > 0 ? Math.PI : 0, kind: 1 });
  // a small lantern at every pilaster head, under the corner of the fascia
  for (const s of P.stalls) {
    // cables down from the tray to the top of this stall's fascia
    out.drops.push({ x: s.x + s.facing * 0.32, y: P.floor + 3.25, z: s.z + (q() - 0.5) * s.slotW * 0.6, drop: yb - (P.floor + 3.25) - 0.08, kind: q() < 0.5 ? 0 : 1 });
    const along = s.slotW / 2 - 0.02;
    // stall-local (along the front, toward the aisle) -> hall
    const ox = s.facing * 0.36, oz = -s.facing * along;
    // at a pilaster between two stalls only: past the last stall of a row there is no fascia to hang it from
    const corner = s.z + oz;
    if (!P.stalls.some((o) => o !== s && Math.abs(o.x - s.x) < 0.5 && Math.abs(Math.abs(o.z - corner) - o.slotW / 2) < 0.1)) continue;
    out.stallLanterns.push({ x: s.x + ox, y: P.floor + 2.02 + (r() - 0.5) * 0.06, z: s.z + oz, drop: 0.3, ry: r() * 6.28 });
  }
  return out;
}

// ------------------------------------------------------------------ geometry
const LANTERN_R = 0.225; // 45 cm across
/** round paper lantern: pleated ball, gold collar top and bottom, a tassel, the cord it hangs by */
export function lanternGeo(scale: number, near: boolean, drop: number): { paper: THREE.BufferGeometry; trim: THREE.BufferGeometry; tassel: THREE.BufferGeometry } {
  const R = LANTERN_R * scale;
  const small = scale < 0.8;
  const seg = near ? (small ? 14 : 18) : small ? 4 : 6, rings = near ? (small ? 7 : 9) : 2;
  const prof: [number, number][] = [];
  for (let i = 0; i <= rings; i++) {
    const a = (i / rings) * Math.PI;
    // a ball a little flattened, cut off at the collars
    const y = -Math.cos(a) * R * 0.9, rr = Math.max(Math.sin(a) * R, R * 0.36);
    prof.push([rr, y]);
  }
  const paper = G.lathe(prof, seg, []);
  // v runs bottom to top over the paper for the pleat texture
  const uv = paper.getAttribute('uv') as THREE.BufferAttribute, p = paper.getAttribute('position');
  for (let i = 0; i < p.count; i++) uv.setXY(i, (Math.atan2(p.getZ(i), p.getX(i)) / (Math.PI * 2) + 0.5) * 6, 0.5 + p.getY(i) / (R * 1.8));
  const tl = R * 0.95;
  let trim: THREE.BufferGeometry, tassel: THREE.BufferGeometry;
  if (near) {
    const cap = (y0: number, y1: number) => G.lathe([[0.0005, y0], [R * 0.37, y0], [R * 0.37, y1], [0.0005, y1]], small ? 8 : 12, [1, 2]);
    trim = G.mergeAll([cap(R * 0.86, R * 0.99), cap(-R * 0.99, -R * 0.86), new THREE.CylinderGeometry(0.004, 0.004, drop, 4).translate(0, R * 0.99 + drop / 2, 0)]);
    tassel = G.lathe([[0.0005, -R], [R * 0.09, -R], [R * 0.1, -R - tl * 0.12], [R * 0.07, -R - tl * 0.16], [R * 0.11, -R - tl * 0.2], [R * 0.15, -R - tl], [0.0005, -R - tl]], 8, [1, 3, 4, 5]);
  } else {
    // far: two open collars and the cord as a single upright card
    const col = (y: number) => new THREE.CylinderGeometry(R * 0.37, R * 0.37, R * 0.13, 4, 1, true).translate(0, y, 0);
    const parts: THREE.BufferGeometry[] = [col(R * 0.925), col(-R * 0.925)];
    if (!small) parts.push(new THREE.PlaneGeometry(0.012, drop).translate(0, R + drop / 2, 0));
    trim = G.mergeAll(parts.map((g) => g.toNonIndexed()));
    tassel = new THREE.CylinderGeometry(R * 0.08, R * 0.14, tl, 3, 1, true).translate(0, -R - tl / 2, 0);
  }
  return { paper, trim, tassel };
}
/** cream cylinder pendant on a rod: a straight drum with a small domed cap, open below */
export function pendantGeo(drop: number): { shade: THREE.BufferGeometry; glow: THREE.BufferGeometry } {
  const shade = G.mergeAll([
    G.lathe([[0.135, -0.3], [0.135, 0], [0.11, 0.04], [0.03, 0.08], [0.0005, 0.1]], 8, [1, 2]),
    new THREE.CylinderGeometry(0.008, 0.008, drop, 3, 1, true).translate(0, 0.1 + drop / 2, 0),
  ]);
  const glow = new THREE.CircleGeometry(0.128, 8).rotateX(Math.PI / 2).translate(0, -0.27, 0);
  return { shade, glow };
}
/** ceiling fan about 1.4 m across: canopy, down-rod, motor housing, three pitched blades on irons */
export function fanGeo(drop: number): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [
    G.lathe([[0.06, drop], [0.014, drop - 0.1], [0.014, 0.1], [0.115, 0.06], [0.125, 0.0], [0.09, -0.06], [0.0005, -0.07]], 8, [1, 2, 3, 4]),
  ];
  for (let b = 0; b < 3; b++) {
    const a = (b * Math.PI * 2) / 3;
    const blade = new THREE.BoxGeometry(0.56, 0.008, 0.13);
    const p = blade.getAttribute('position');
    // tapered toward the tip with a rounded end, pitched 12 degrees
    for (let i = 0; i < p.count; i++) {
      const t = p.getX(i) / 0.56 + 0.5;
      p.setZ(i, p.getZ(i) * (1.05 - t * 0.28));
    }
    blade.rotateX(0.21).translate(0.42, -0.02, 0);
    const iron = new THREE.BoxGeometry(0.14, 0.006, 0.035).translate(0.15, -0.015, 0);
    parts.push(blade.rotateY(a), iron.rotateY(a));
  }
  return G.mergeAll(parts.map((g) => (g.index ? g.toNonIndexed() : g)));
}

/** the newer pendant: a flat LED disc on a wire, white */
export function ledDiscGeo(drop: number): THREE.BufferGeometry {
  return G.mergeAll([
    G.lathe([[0.0005, -0.03], [0.18, -0.03], [0.18, 0.0], [0.0005, 0.03]], 10, [1, 2]),
    new THREE.CylinderGeometry(0.003, 0.003, drop, 3, 1, true).translate(0, 0.035 + drop / 2, 0),
  ]);
}
/** the older fan: bigger motor, shorter rod, broader blades (a different maker) */
export function oldFanGeo(drop: number): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [G.lathe([[0.07, drop], [0.018, drop - 0.08], [0.018, 0.13], [0.15, 0.09], [0.16, 0.0], [0.13, -0.08], [0.04, -0.1], [0.0005, -0.1]], 10, [1, 2, 3, 4, 5])];
  for (let b = 0; b < 3; b++) {
    const a = (b * Math.PI * 2) / 3 + 0.4;
    const blade = new THREE.BoxGeometry(0.6, 0.008, 0.16).rotateX(0.16).translate(0.44, -0.03, 0);
    parts.push(blade.rotateY(a), new THREE.BoxGeometry(0.16, 0.01, 0.04).translate(0.16, -0.02, 0).rotateY(a));
  }
  return G.mergeAll(parts.map((g) => (g.index ? g.toNonIndexed() : g)));
}
/** an oscillating wall fan on a bracket: guard rings and spokes, motor, the bracket arm; faces +z */
export function wallFanGeo(arm: number): { body: THREE.BufferGeometry; guard: THREE.BufferGeometry; blur: THREE.BufferGeometry } {
  // seen from the floor 4 m off: a guard rim front and back, a few spokes, motor pod and bracket
  // (about 130 triangles; it is drawn at every level)
  const R = 0.23;
  const guard: THREE.BufferGeometry[] = [];
  for (const [z, r] of [[0.06, R], [-0.04, R * 0.98]] as [number, number][]) guard.push(new THREE.TorusGeometry(r, 0.005, 2, 12).translate(0, 0, z));
  for (let k = 0; k < 4; k++) guard.push(new THREE.BoxGeometry(R * 2, 0.004, 0.004).translate(0, 0, 0.07).rotateZ((k / 4) * Math.PI));
  const body = G.mergeAll([
    G.lathe([[0.0005, -0.2], [0.08, -0.18], [0.075, -0.05], [0.0005, -0.04]], 6, [1]).rotateX(Math.PI / 2).scale(1, 1, -1),
    new THREE.BoxGeometry(0.04, 0.12, 0.05).translate(0, -0.08, -0.17),
    new THREE.BoxGeometry(0.03, arm, 0.03).translate(0, arm / 2 - 0.14, -0.17),
    new THREE.BoxGeometry(0.16, 0.02, 0.12).translate(0, arm - 0.14 + 0.01, -0.17),
  ].map((g) => (g.index ? g.toNonIndexed() : g)));
  const blur = new THREE.CircleGeometry(R * 0.95, 10).translate(0, 0, 0.02);
  return { body, guard: G.mergeAll(guard.map((g) => (g.index ? g.toNonIndexed() : g))), blur };
}

// ------------------------------------------------------------------ textures
export function lanternPaperTex(): THREE.CanvasTexture {
  // one pleat pair across u (repeated round the lantern), bottom to top along v
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 256;
  const g = c.getContext('2d')!;
  const gr = g.createLinearGradient(0, 0, 128, 0);
  gr.addColorStop(0, '#8f0d10');
  gr.addColorStop(0.25, '#d51a16');
  gr.addColorStop(0.5, '#a51012');
  gr.addColorStop(0.75, '#cf1915');
  gr.addColorStop(1, '#8f0d10');
  g.fillStyle = gr;
  g.fillRect(0, 0, 128, 256);
  // the wire hoops showing through the paper, dust on the upper half, fading toward the top
  g.strokeStyle = 'rgba(70,6,8,0.5)';
  for (let y = 14; y < 256; y += 21) {
    g.lineWidth = 1.5;
    g.beginPath();
    g.moveTo(0, y);
    g.lineTo(128, y);
    g.stroke();
  }
  const d = g.createLinearGradient(0, 0, 0, 256);
  d.addColorStop(0, 'rgba(200,170,150,0.3)');
  d.addColorStop(0.4, 'rgba(200,170,150,0.05)');
  d.addColorStop(1, 'rgba(40,0,0,0.25)');
  g.fillStyle = d;
  g.fillRect(0, 0, 128, 256);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = THREE.RepeatWrapping;
  t.anisotropy = 4;
  return t;
}

/** uv rectangles of the hall-sign atlas (x, y, w, h in 512 px), by Hang.kind */
export const SIGN_RECT: [number, number, number, number][] = [
  [0, 0, 256, 256], // tray-return hexagon
  [256, 0, 256, 96], // direction board A
  [256, 96, 256, 96], // direction board B
  [256, 192, 128, 64], // exit
  [0, 256, 128, 256], // banner A
  [128, 256, 128, 256], // banner B
  [256, 256, 256, 128], // tray-return station header
  [384, 192, 128, 64], // dish washing room
  [256, 384, 128, 128], // hand-wash plate
  [384, 384, 128, 128], // bin label
];
/** size in metres of each hanging sign, by kind */
export const SIGN_SIZE: [number, number][] = [[0.95, 0.95], [1.5, 0.56], [1.5, 0.56], [0.6, 0.3], [0.6, 1.2], [0.6, 1.2]];
export function hallSignTex(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = c.height = 512;
  const g = c.getContext('2d')!;
  g.clearRect(0, 0, 512, 512);
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  const text = (s: string, x: number, y: number, font: string, col: string) => {
    g.font = font;
    g.fillStyle = col;
    g.fillText(s, x, y);
  };
  // tray-return hexagon: blue, white border, a tray pictogram with a bowl, an arrow down
  {
    g.beginPath();
    for (let k = 0; k < 6; k++) {
      const a = (k / 6) * Math.PI * 2;
      const x = 128 + Math.cos(a) * 124, y = 128 + Math.sin(a) * 124;
      if (k === 0) g.moveTo(x, y);
      else g.lineTo(x, y);
    }
    g.closePath();
    g.fillStyle = '#1565c0';
    g.fill();
    g.lineWidth = 7;
    g.strokeStyle = '#ffffff';
    g.stroke();
    g.fillStyle = '#ffffff';
    g.beginPath();
    g.roundRect(76, 62, 104, 62, 8);
    g.fill();
    g.fillStyle = '#1565c0';
    g.beginPath();
    g.arc(112, 96, 17, 0, Math.PI);
    g.fill();
    g.fillRect(140, 80, 26, 5);
    g.fillRect(140, 92, 26, 5);
    text('Tray Return', 128, 150, 'bold 26px Arial', '#fff');
    text('Point', 128, 178, 'bold 24px Arial', '#fff');
    text('托盘归还处', 128, 208, `bold 19px ${CN_FONT}`, '#fff');
  }
  const board = (y: number, rows: [string, string, string][]) => {
    g.fillStyle = '#12356b';
    g.fillRect(256, y, 256, 96);
    g.strokeStyle = '#e8eef6';
    g.lineWidth = 3;
    g.strokeRect(259, y + 3, 250, 90);
    rows.forEach(([arrow, en, zh], i) => {
      const cy = y + 26 + i * 44;
      text(arrow, 282, cy, 'bold 26px Arial', '#ffd54f');
      g.textAlign = 'left';
      text(en, 304, cy - 8, 'bold 15px Arial', '#fff');
      text(zh, 304, cy + 11, `13px ${CN_FONT}`, '#dbe6f5');
      g.textAlign = 'center';
    });
  };
  board(0, [['←', 'Toilets · Hand wash', '厕所 · 洗手处'], ['→', 'Stalls 01 – 52', '摊位 01 – 52']]);
  board(96, [['↑', 'Exit · Maxwell Road', '出口 · 麦士威路'], ['←', 'Tray return · Stalls 53 – 104', '托盘归还处 · 摊位 53 – 104']]);
  // exit: green, running figure
  g.fillStyle = '#128a3e';
  g.fillRect(256, 192, 128, 64);
  text('EXIT', 304, 226, 'bold 30px Arial', '#fff');
  g.fillStyle = '#fff';
  g.beginPath();
  g.arc(352, 210, 6, 0, 6.3);
  g.fill();
  g.fillRect(346, 218, 12, 18);
  g.fillRect(340, 236, 8, 12);
  g.fillRect(356, 236, 8, 12);
  // dish washing room
  g.fillStyle = '#c62828';
  g.fillRect(384, 192, 128, 64);
  text('DISH WASHING', 448, 214, 'bold 14px Arial', '#fff');
  text('ROOM 洗碗间', 448, 236, `bold 14px ${CN_FONT}`, '#fff');
  // long banners: a tray-return campaign and a festive banner
  {
    const gr = g.createLinearGradient(0, 256, 0, 512);
    gr.addColorStop(0, '#0f7a5a');
    gr.addColorStop(1, '#0a5a44');
    g.fillStyle = gr;
    g.fillRect(0, 256, 128, 256);
    g.fillStyle = '#ffffff';
    g.beginPath();
    g.arc(64, 318, 34, 0, 6.3);
    g.fill();
    g.fillStyle = '#0f7a5a';
    g.fillRect(44, 310, 40, 6);
    g.beginPath();
    g.arc(64, 322, 15, 0, Math.PI);
    g.fill();
    text('Clear your', 64, 376, 'bold 19px Arial', '#fff');
    text('table for', 64, 398, 'bold 19px Arial', '#fff');
    text('the next', 64, 420, 'bold 19px Arial', '#fff');
    text('diner', 64, 442, 'bold 19px Arial', '#fff');
    text('用餐后请清理桌面', 64, 474, `bold 13px ${CN_FONT}`, '#d6f5e8');
    text('Terima kasih', 64, 494, '11px Arial', '#d6f5e8');
    g.fillStyle = '#b3171a';
    g.fillRect(128, 256, 128, 256);
    g.strokeStyle = '#f2c94c';
    g.lineWidth = 4;
    g.strokeRect(134, 262, 116, 244);
    ['传', '统', '美', '食'].forEach((ch, i) => text(ch, 192, 300 + i * 44, `bold 38px ${CN_FONT}`, '#f8d75a'));
    text('HERITAGE', 192, 468, 'bold 15px Arial', '#f8d75a');
    text('HAWKER FARE', 192, 488, 'bold 13px Arial', '#f8d75a');
  }
  // tray-return station header
  g.fillStyle = '#1565c0';
  g.fillRect(256, 256, 256, 128);
  text('TRAY RETURN', 384, 292, 'bold 30px Arial', '#fff');
  text('托盘归还处 · Pemulangan Dulang', 384, 326, `bold 14px ${CN_FONT}`, '#fff');
  text('Trays below · Crockery on top · No food waste in the rack', 384, 356, '9px Arial', '#dbe9fb');
  // hand-wash plate, bin label
  g.fillStyle = '#0277bd';
  g.fillRect(256, 384, 128, 128);
  g.fillStyle = '#fff';
  g.beginPath();
  g.moveTo(320, 404);
  g.quadraticCurveTo(350, 444, 320, 458);
  g.quadraticCurveTo(290, 444, 320, 404);
  g.fill();
  text('HAND WASH', 320, 478, 'bold 15px Arial', '#fff');
  text('洗手处', 320, 498, `bold 13px ${CN_FONT}`, '#fff');
  g.fillStyle = '#2e7d32';
  g.fillRect(384, 384, 128, 128);
  text('GENERAL', 448, 424, 'bold 20px Arial', '#fff');
  text('WASTE', 448, 450, 'bold 20px Arial', '#fff');
  text('一般垃圾 · Sampah', 448, 484, `12px ${CN_FONT}`, '#e8f5e9');
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}
/** a flat board for sign `kind`, both faces, uv into the hall-sign atlas; origin at its top centre */
export function signGeo(kind: number, w = SIGN_SIZE[kind]?.[0] ?? 1, h = SIGN_SIZE[kind]?.[1] ?? 0.5): THREE.BufferGeometry {
  const [x, y, rw, rh] = SIGN_RECT[kind];
  const face = (flip: boolean) => {
    const g = new THREE.PlaneGeometry(w, h);
    const uv = g.getAttribute('uv') as THREE.BufferAttribute;
    for (let i = 0; i < 4; i++) uv.setXY(i, (x + 1 + uv.getX(i) * (rw - 2)) / 512, 1 - (y + rh - 1 - uv.getY(i) * (rh - 2)) / 512);
    if (flip) g.rotateY(Math.PI);
    return g.translate(0, -h / 2, flip ? -0.006 : 0.006);
  };
  return G.mergeAll([face(false), face(true)]);
}

import * as THREE from 'three';
import { barSection, hexBolt, lathe, Mesher, ObjectLod, rbox, roundSection, RT, sweepYZ, type DetailObject, type Part, type ProfPt, type Rect } from './kit';
import { objectMaterial } from './materials';

/**
 * Chinatown heritage lamp post (Pagoda St, Trengganu St and the other conservation side streets):
 * a black cast base and fluted column, scrolled arms and a hexagonal carriage lantern hanging
 * from each arm tip. Overall proportions are those of the earlier model, which was built from
 * dated Commons photographs (docs/objects/REFS.md); this adds the construction: plinth, mouldings,
 * fluted drum with a service door and its two triangular-key locks, neck grub screws, astragal
 * collars, clamp collar with bolts under the arms, flat-bar scrolls with clips, a framed lantern
 * (hipped roof, vent cap, frieze, mullions, glazing bars, tray, bowl and drop finial) and the
 * lamp-post number plate on its banding strap.
 *
 * Local frame: base centre at the origin, y up, arms along +z (and -z when twin).
 *
 * Triangles (twin head; a single head is about two thirds): LOD 0 49,934; LOD 1 9,698; LOD 2 400.
 * Textures: two baked 1024 sets (hlamp_base for the bottom metre, hlamp_top for the
 * rest: albedo, normal, ORM each), a 256 lantern-glow map and the shared 256 micro-detail tile.
 */
export const HERITAGE_LAMP = { H: 6.6, reach: 1.0, lanternY: 6.05 };

const H = HERITAGE_LAMP.H;

// ---- atlas layout (pixels of 1024), shared with tools/workshop/bake/recipes/heritageLamp.ts ----
export const HLAMP_BASE_RECTS = {
  body: [0, 0, 1024, 760],
  door: [8, 776, 280, 240],
  lock: [304, 776, 96, 96],
  lockSocket: [304, 880, 96, 96],
  bolt: [416, 776, 96, 96],
  boltSocket: [416, 880, 96, 96],
} satisfies Record<string, Rect>;

export const HLAMP_TOP_RECTS = {
  shaftLo: [0, 0, 232, 640],
  shaftHi: [232, 0, 88, 1024],
  shaftTop: [0, 644, 232, 88],
  collar: [0, 736, 232, 48],
  capital: [0, 788, 232, 108],
  finial: [0, 900, 232, 124],
  arm: [328, 0, 696, 48],
  brace: [328, 52, 500, 36],
  vol1: [328, 92, 500, 36],
  vol2: [328, 132, 500, 36],
  clip: [836, 52, 188, 116],
  roof: [328, 176, 696, 172],
  vent: [328, 352, 152, 92],
  frieze: [484, 352, 540, 44],
  hip: [484, 400, 540, 20],
  rail: [484, 424, 540, 20],
  mullion: [328, 448, 696, 32],
  bar: [328, 484, 696, 20],
  glass: [328, 512, 696, 252],
  tray: [328, 768, 344, 124],
  drop: [676, 768, 172, 124],
  stem: [852, 768, 172, 124],
  plate: [328, 896, 176, 128],
  strap: [508, 896, 256, 28],
  bolt: [768, 896, 64, 64],
  plateBack: [508, 928, 96, 64],
} satisfies Record<string, Rect>;

/** Fluted drum of the base: 12 flutes, none on the door panel (centred on +x). */
const DRUM = { y0: 0.345, y1: 0.615, r: 0.139, flutes: 12, depth: 0.0085, doorA: Math.PI / 2, doorHalf: 0.5236 };
export const HLAMP_DOOR = { a: DRUM.doorA, half: 0.3, y0: 0.385, y1: 0.578, r: DRUM.r };

function drumRadial(a: number, y: number, r: number) {
  if (y < DRUM.y0 + 0.012 || y > DRUM.y1 - 0.012) return r;
  let da = Math.abs(((a - DRUM.doorA + Math.PI * 3) % (Math.PI * 2)) - Math.PI);
  if (da < DRUM.doorHalf - 0.01) return r; // plain door panel
  const t = (((a / (Math.PI * 2)) * DRUM.flutes) % 1 + 1) % 1;
  const x = (t - 0.5) * 3;
  if (Math.abs(x) >= 1) return r;
  // flutes run out in a round end 22 mm from each ring
  const e = Math.min(1, (y - DRUM.y0 - 0.012) / 0.022, (DRUM.y1 - 0.012 - y) / 0.022);
  const run = Math.sin((Math.max(0, e) * Math.PI) / 2) ** 2;
  return r - DRUM.depth * Math.pow(1 - x * x, 0.7) * run;
}

const SHAFT = { y0: 0.99, y1: 6.56, r0: 0.076, r1: 0.05, flutes: 16, depth: 0.0045 };
const shaftR = (y: number) => THREE.MathUtils.lerp(SHAFT.r0, SHAFT.r1, THREE.MathUtils.clamp((y - SHAFT.y0) / (SHAFT.y1 - SHAFT.y0), 0, 1));
/** flutes between the plain bands at the collars, capital and plate */
function shaftRadial(lo: number, hi: number) {
  return (a: number, y: number, r: number) => {
    const e = Math.min(1, (y - lo) / 0.03, (hi - y) / 0.03);
    if (e <= 0) return r;
    const t = (((a / (Math.PI * 2)) * SHAFT.flutes) % 1 + 1) % 1;
    const x = (t - 0.5) * 3;
    if (Math.abs(x) >= 1) return r;
    return r - SHAFT.depth * Math.pow(1 - x * x, 0.7) * Math.sin((e * Math.PI) / 2) ** 2;
  };
}

/** straight profile with rows every `step` so flutes and their run-outs have vertices */
function rows(r: (y: number) => number, y0: number, y1: number, step: number, ends: number[] = []): ProfPt[] {
  const ys = new Set<number>([y0, y1]);
  for (let y = y0; y < y1; y += step) ys.add(+y.toFixed(4));
  for (const e of ends) for (const d of [0, 0.006, 0.014, 0.024, 0.036]) { ys.add(+(e + d).toFixed(4)); ys.add(+(e - d).toFixed(4)); }
  return [...ys].filter((y) => y >= y0 && y <= y1).sort((a, b) => a - b).map((y) => [r(y), y] as const);
}

function buildBase(q: 0 | 1 | 2): THREE.BufferGeometry {
  const m = new Mesher();
  const R = HLAMP_BASE_RECTS;
  const seg = q === 0 ? 72 : q === 1 ? 24 : 8;
  const drumRows: ProfPt[] = q === 0 ? rows(() => DRUM.r, DRUM.y0, DRUM.y1, 0.05, [DRUM.y0 + 0.012, DRUM.y1 - 0.012]) : [[DRUM.r, DRUM.y0], [DRUM.r, DRUM.y1]];
  const prof: ProfPt[] = q === 2
    ? [[0.205, 0], [0.205, 0.07, 's'], [0.19, 0.12, 's'], [0.153, 0.3, 's'], [0.14, 0.345, 's'], [0.14, 0.615, 's'], [0.153, 0.66, 's'], [0.1, 0.8, 's'], [0.082, 0.99]]
    : [
        [0.205, 0], [0.205, 0.062, 's'], [0.2, 0.068, 's'], [0.193, 0.068, 's'],
        // torus
        [0.196, 0.073], [0.2015, 0.086], [0.2015, 0.1], [0.195, 0.114], [0.188, 0.119, 's'],
        // scotia
        [0.178, 0.126], [0.163, 0.152], [0.158, 0.19], [0.158, 0.2, 's'],
        // fillet and ogee
        [0.164, 0.2, 's'], [0.164, 0.214, 's'], [0.16, 0.222], [0.152, 0.255], [0.149, 0.295], [0.149, 0.305, 's'],
        // lower ring of the drum
        [0.155, 0.305, 's'], [0.1555, 0.318], [0.155, 0.332, 's'], [0.1405, 0.3445, 's'],
        ...drumRows.slice(0, -1).map((p) => [p[0], p[1], 's'] as const),
        [DRUM.r, DRUM.y1, 's'],
        // upper band with a bead
        [0.151, 0.6255, 's'], [0.151, 0.64, 's'], [0.1545, 0.6435], [0.1575, 0.655], [0.1545, 0.6665], [0.151, 0.67, 's'], [0.151, 0.694, 's'], [0.143, 0.703, 's'],
        // bell
        [0.138, 0.712], [0.121, 0.745], [0.107, 0.8], [0.0985, 0.86], [0.091, 0.915], [0.0875, 0.94, 's'],
        // neck with the grub-screw band
        [0.0895, 0.943, 's'], [0.0895, 0.981, 's'], [0.0855, 0.986, 's'], [0.079, 0.99],
      ];
  lathe(m, prof, R.body, { seg, sub: q === 0 ? 3 : 1, radial: q === 0 ? drumRadial : undefined });
  if (q < 2) {
    // service door: a cast cover curved to the drum, standing 3.5 mm proud with a soft arris
    const D = HLAMP_DOOR;
    const w = D.half * 2 * D.r, h = D.y1 - D.y0;
    const proud = (u: number, v: number) => {
      const e = Math.min(u * w, (1 - u) * w, v * h, (1 - v) * h);
      const t = Math.min(1, e / 0.004);
      return 0.0035 * Math.sin((t * Math.PI) / 2);
    };
    const n = q === 0 ? 14 : 2;
    m.grid(n, n, (u, v, out) => {
      // finer rows near the rim so the arris is round
      const wu = q === 0 ? 0.5 - 0.5 * Math.cos(Math.PI * Math.min(1, Math.max(0, u))) : u, wv = q === 0 ? 0.5 - 0.5 * Math.cos(Math.PI * Math.min(1, Math.max(0, v))) : v;
      const a = D.a - D.half + wu * D.half * 2;
      const r = D.r + (q === 0 ? proud(wu, wv) : 0.003);
      out.set(Math.sin(a) * r, D.y0 + wv * h, Math.cos(a) * r);
    }, R.door, w, h);
    if (q === 0) {
      // two triangular-key locks: a round boss with a recessed triangular socket
      for (const y of [D.y0 + 0.032, D.y1 - 0.032]) {
        const from = m.vertexCount;
        lathe(m, [[0.0105, 0], [0.0105, 0.0035, 's'], [0.0095, 0.0045, 's'], [0.0062, 0.0045, 's']], R.lock, { seg: 18, sub: 1 });
        lathe(m, [[0.0062, 0.0045], [0.0055, 0.001, 's'], [0.0001, 0.001]], R.lockSocket, { seg: 3, sub: 1, facets: true });
        m.transform(from, RT(D.r + 0.003, y, 0, 0, 0, -Math.PI / 2));
      }
      // three grub screws clamping the base casting to the steel column
      for (let k = 0; k < 3; k++) {
        const a = Math.PI / 3 + (k * Math.PI * 2) / 3;
        const from = m.vertexCount;
        lathe(m, [[0.0062, -0.002], [0.0062, 0.0012, 's'], [0.0054, 0.002, 's'], [0.0034, 0.002, 's']], R.bolt, { seg: 12, sub: 1 });
        lathe(m, [[0.0034, 0.002], [0.003, -0.002, 's'], [0.0001, -0.002]], R.boltSocket, { seg: 6, sub: 1, facets: true });
        m.transform(from, new THREE.Matrix4().makeRotationY(a).multiply(RT(0, 0.962, 0.0895, Math.PI / 2, 0, 0)));
      }
    }
  }
  return m.build();
}

/** Archimedean volute in the yz plane around (cy, cz) */
function volute(cy: number, cz: number, r0: number, turns: number, flip: number, a0: number, n: number): THREE.Vector3[] {
  const pts: THREE.Vector3[] = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n, a = a0 + t * turns * Math.PI * 2, r = r0 * (1 - 0.8 * t);
    pts.push(new THREE.Vector3(0, cy + Math.sin(a) * r, cz + Math.cos(a) * r * flip));
  }
  return new THREE.CatmullRomCurve3(pts).getSpacedPoints(n);
}

function buildTop(q: 0 | 1 | 2, twin: boolean): THREE.BufferGeometry {
  const m = new Mesher();
  const R = HLAMP_TOP_RECTS;
  const seg = q === 0 ? 64 : q === 1 ? 16 : 6;
  // ---- column --------------------------------------------------------------------------------
  const fl = q === 0;
  lathe(m, fl ? rows(shaftR, 0.99, 2.56, 0.26, [1.1, 2.47]) : [[shaftR(0.99), 0.99], [shaftR(2.56), 2.56]], R.shaftLo, { seg, sub: 1, radial: fl ? shaftRadial(1.1, 2.47) : undefined });
  lathe(m, fl ? rows(shaftR, 2.56, 5.99, 0.42, [2.73, 5.86]) : [[shaftR(2.56), 2.56], [shaftR(5.99), 5.99]], R.shaftHi, { seg: q === 0 ? 32 : seg, sub: 1, radial: fl ? shaftRadial(2.73, 5.86) : undefined });
  if (q < 2) {
    lathe(m, [[shaftR(6.2), 6.2], [shaftR(6.56), 6.56]], R.shaftTop, { seg: q === 0 ? 32 : 12, sub: 1 });
    // astragal collars at the base junction and at 2.6 m
    for (const y of [1.0, 2.6]) {
      const r = shaftR(y);
      lathe(m, [[r - 0.002, -0.045, 's'], [r + 0.006, -0.04], [r + 0.012, -0.03], [r + 0.012, -0.022, 's'], [r + 0.02, -0.016], [r + 0.026, 0], [r + 0.02, 0.016], [r + 0.012, 0.022, 's'], [r + 0.012, 0.03], [r + 0.006, 0.04], [r - 0.002, 0.045]], R.collar, { seg: q === 0 ? 32 : 12, sub: q === 0 ? 2 : 1, at: [0, y, 0] });
    }
  }
  // capital under the arms: necking, bell and abacus; the arms are clamped to the plain band above
  const cy = H - 0.62;
  lathe(m, q === 2
    ? [[0.058, cy], [0.09, cy + 0.1, 's'], [0.06, cy + 0.24]]
    : [[0.058, cy, 's'], [0.066, cy + 0.004], [0.07, cy + 0.014], [0.066, cy + 0.024], [0.062, cy + 0.028, 's'], [0.064, cy + 0.04], [0.078, cy + 0.07], [0.09, cy + 0.088], [0.094, cy + 0.1, 's'],
       [0.097, cy + 0.1, 's'], [0.097, cy + 0.122, 's'], [0.088, cy + 0.128, 's'], [0.078, cy + 0.14], [0.066, cy + 0.15], [0.062, cy + 0.16, 's'], [0.066, cy + 0.165], [0.069, cy + 0.175], [0.066, cy + 0.185], [0.054, cy + 0.2]],
    R.capital, { seg: q === 0 ? 32 : 12, sub: q === 0 ? 2 : 1 });
  // finial: ball and spike
  if (q < 2)
    lathe(m, [[0.0535, 0, 's'], [0.062, 0.006], [0.064, 0.016], [0.058, 0.026], [0.04, 0.036, 's'], [0.044, 0.05], [0.07, 0.09], [0.076, 0.13], [0.062, 0.176], [0.034, 0.21], [0.02, 0.228, 's'], [0.024, 0.236], [0.022, 0.25], [0.012, 0.3], [0.005, 0.42], [0.0008, 0.47]], R.finial, { seg: q === 0 ? 24 : 10, sub: q === 0 ? 2 : 1, at: [0, H - 0.045, 0] });
  else lathe(m, [[0.05, 0], [0.075, 0.12, 's'], [0.001, 0.45]], R.finial, { seg: 6, sub: 1, at: [0, H - 0.045, 0] });

  // ---- arm and lantern, built once along +z and turned for the second head -----------------------
  const armFrom = m.vertexCount;
  const reach = HERITAGE_LAMP.reach, ly = HERITAGE_LAMP.lanternY;
  const nArm = q === 0 ? 40 : q === 1 ? 12 : 5;
  const arm = new THREE.CubicBezierCurve3(new THREE.Vector3(0, H - 0.5, 0.045), new THREE.Vector3(0, H - 0.02, 0.3), new THREE.Vector3(0, H + 0.06, 0.75), new THREE.Vector3(0, H - 0.1, reach)).getSpacedPoints(nArm);
  // main arm: a 42 mm tube (the supply cable runs inside it to the lantern)
  sweepYZ(m, arm, roundSection(0.021, q === 0 ? 14 : q === 1 ? 8 : 4), R.arm, { caps: false });
  if (q < 2) {
    const bar = q === 0 ? barSection(0.026, 0.007) : ([[0.013, -0.0035, 's'], [0.013, 0.0035, 's'], [-0.013, 0.0035, 's'], [-0.013, -0.0035, 's']] as const);
    const nb = q === 0 ? 1 : 0.3;
    // knee brace from the column up under the arm, and two scrolls: flat bar, 26 x 7 mm, tapering into the volutes
    const brace = new THREE.CubicBezierCurve3(new THREE.Vector3(0, H - 1.05, 0.058), new THREE.Vector3(0, H - 0.95, 0.35), new THREE.Vector3(0, H - 0.62, 0.5), new THREE.Vector3(0, H - 0.3, 0.5)).getSpacedPoints(Math.round(26 * nb));
    sweepYZ(m, brace, bar, R.brace, { capRect: R.clip });
    const taper = (t: number) => 1 - 0.45 * Math.max(0, (t - 0.55) / 0.45);
    sweepYZ(m, volute(H - 0.34, 0.38, 0.12, 1.25, -1, 0, Math.round(56 * nb)), bar, R.vol1, { capRect: R.clip, scale: taper });
    sweepYZ(m, volute(H - 0.85, 0.12, 0.08, 1.1, 1, 0, Math.round(44 * nb)), bar, R.vol2, { capRect: R.clip, scale: taper });
    if (q === 0) {
      // forged clips binding the scrolls to the arm, the brace and the column
      const clip = (y: number, z: number, w: number, h: number, rot: number) => rbox(m, 0.034, h, w, 0.0025, R.clip, RT(0, y, z, rot, 0, 0), { seg: 1 });
      clip(H - 0.3, 0.5, 0.03, 0.016, 0);
      clip(H - 0.222, 0.38, 0.016, 0.05, 0.25);
      clip(H - 0.85, 0.2, 0.016, 0.03, 0.2);
      clip(H - 0.93, 0.072, 0.03, 0.022, 0);
      // arm socket: a cast boss on the column with two set bolts
      const from = m.vertexCount;
      lathe(m, [[0.03, 0, 's'], [0.034, 0.004], [0.034, 0.05], [0.03, 0.058, 's'], [0.0225, 0.058]], R.clip, { seg: 20, sub: 2 });
      m.transform(from, RT(0, H - 0.5, 0.03, 0.6, 0, 0));
      for (const s of [-1, 1]) hexBolt(m, 0.013, 0.006, R.bolt, RT(s * 0.034, H - 0.475, 0.05, 0.6, 0, (-s * Math.PI) / 2));
    }
  }
  // lantern ---------------------------------------------------------------------------------------
  const at: [number, number, number] = [0, ly, reach];
  const hexSeam = Math.PI / 6 + Math.PI; // a flat face looks down the arm
  const rTop = 0.18, rBot = 0.125, gTop = 0.16, gBot = -0.17;
  const rAt = (y: number) => THREE.MathUtils.lerp(rBot, rTop, (y - gBot) / (gTop - gBot));
  // stem and ball joint under the arm tip, cable gland nut
  if (q < 2) lathe(m, [[0.012, 0.445, 's'], [0.016, 0.45], [0.016, 0.462], [0.012, 0.466, 's'], [0.011, 0.47], [0.011, 0.5, 's'], [0.019, 0.506], [0.027, 0.525], [0.027, 0.54], [0.02, 0.558], [0.012, 0.565]], R.stem, { seg: q === 0 ? 16 : 6, sub: q === 0 ? 2 : 1, at });
  // vent cap and its finial over the roof apex
  if (q < 2) lathe(m, [[0.05, 0.352, 's'], [0.05, 0.366, 's'], [0.058, 0.37, 's'], [0.062, 0.376], [0.058, 0.384], [0.04, 0.398], [0.022, 0.41, 's'], [0.018, 0.418], [0.024, 0.43], [0.02, 0.442], [0.012, 0.446]], R.vent, { seg: q === 0 ? 20 : 8, sub: q === 0 ? 2 : 1, at });
  // hipped roof: six swept facets with an overhanging eave and a turned-down drip edge
  const roof: ProfPt[] = q === 2
    ? [[0.2, 0.18, 's'], [0.245, 0.2, 's'], [0.03, 0.37]]
    : [[0.232, 0.183, 's'], [0.246, 0.183, 's'], [0.246, 0.193, 's'], [0.2, 0.218], [0.14, 0.26], [0.085, 0.31], [0.052, 0.352]];
  lathe(m, roof, R.roof, { seg: 6, sub: q === 0 ? 4 : 2, at, seam: hexSeam, facets: true });
  if (q < 2) {
    // underside of the eave (soffit) and the frieze band it sits on
    lathe(m, [[0.19, 0.183], [0.232, 0.183]], R.rail, { seg: 6, sub: 1, at, seam: hexSeam, facets: true });
    lathe(m, [[0.186, 0.133, 's'], [0.192, 0.136, 's'], [0.192, 0.176, 's'], [0.186, 0.183]], R.frieze, { seg: 6, sub: 1, at, seam: hexSeam, facets: true });
  }
  if (q === 0) {
    // hip rolls along the six roof ridges
    for (let k = 0; k < 6; k++) {
      const from = m.vertexCount;
      const hip: THREE.Vector3[] = new THREE.CatmullRomCurve3([
        new THREE.Vector3(0, 0.356, 0.05), new THREE.Vector3(0, 0.313, 0.086), new THREE.Vector3(0, 0.263, 0.141), new THREE.Vector3(0, 0.221, 0.201), new THREE.Vector3(0, 0.1985, 0.243),
      ]).getSpacedPoints(14);
      sweepYZ(m, hip, roundSection(0.0055, 6), R.hip, { capRect: R.clip });
      m.transform(from, new THREE.Matrix4().makeTranslation(at[0], at[1], at[2]).multiply(new THREE.Matrix4().makeRotationY(hexSeam + (k / 6) * Math.PI * 2)));
    }
  }
  // glazing frame: six mullions, top and bottom rails, a glazing bar a third of the way down
  const corner = (k: number, r: number, y: number) => new THREE.Vector3(at[0] + Math.sin(hexSeam + (k / 6) * Math.PI * 2) * r, at[1] + y, at[2] + Math.cos(hexSeam + (k / 6) * Math.PI * 2) * r);
  if (q < 2) {
    for (let k = 0; k < 6; k++) {
      const b = corner(k, rBot + 0.004, gBot), t = corner(k, rTop + 0.004, gTop - 0.02);
      const mid = b.clone().add(t).multiplyScalar(0.5), dir = t.clone().sub(b);
      const len = dir.length();
      const mm = new THREE.Matrix4().lookAt(new THREE.Vector3(), dir.clone().normalize(), new THREE.Vector3(Math.sin(hexSeam + (k / 6) * Math.PI * 2), 0, Math.cos(hexSeam + (k / 6) * Math.PI * 2)));
      mm.setPosition(mid);
      // box z along the mullion, y pointing out of the lantern
      rbox(m, 0.016, 0.013, len, 0.002, R.mullion, mm, { seg: 1 });
    }
    for (const [y, r, hgt, dep, rect] of [[gTop - 0.012, rTop, 0.03, 0.012, R.rail], [gBot + 0.004, rBot, 0.022, 0.012, R.rail], [0.05, rAt(0.05), 0.009, 0.008, R.bar]] as const) {
      if (q === 1 && rect === R.bar) continue;
      for (let k = 0; k < 6; k++) {
        const a = corner(k, r + 0.002, y), b = corner(k + 1, r + 0.002, y);
        const mid = a.clone().add(b).multiplyScalar(0.5);
        const yaw = Math.atan2(b.x - a.x, b.z - a.z);
        rbox(m, dep, hgt, a.distanceTo(b) + 0.004, 0.0018, rect, RT(mid.x, mid.y, mid.z, 0, yaw, 0), { seg: 1 });
      }
    }
  }
  // tray under the glass, turned bowl and drop finial
  lathe(m, q === 2 ? [[0.001, gBot - 0.1], [0.13, gBot]] : [[0.118, gBot - 0.022, 's'], [0.134, gBot - 0.018, 's'], [0.134, gBot - 0.004, 's'], [0.128, gBot]], R.tray, { seg: 6, sub: 1, at, seam: hexSeam, facets: true });
  if (q < 2) {
    lathe(m, [[0.012, gBot - 0.118, 's'], [0.03, gBot - 0.1], [0.07, gBot - 0.062], [0.108, gBot - 0.034], [0.118, gBot - 0.022]], R.tray, { seg: q === 0 ? 24 : 8, sub: q === 0 ? 3 : 1, at });
    lathe(m, [[0.0008, gBot - 0.215], [0.006, gBot - 0.205], [0.012, gBot - 0.19], [0.022, gBot - 0.165], [0.026, gBot - 0.148], [0.02, gBot - 0.132], [0.01, gBot - 0.124, 's'], [0.016, gBot - 0.12], [0.016, gBot - 0.114], [0.012, gBot - 0.11]], R.drop, { seg: q === 0 ? 16 : 6, sub: q === 0 ? 3 : 1, at });
  }
  if (twin) {
    // second head: the same arm and lantern turned half a turn (same atlas texels)
    const n0 = armFrom, n1 = m.vertexCount, i0 = armIdx(m, armFrom);
    const rot = new THREE.Matrix4().makeRotationY(Math.PI);
    const p = new THREE.Vector3();
    for (let i = n0; i < n1; i++) {
      p.set(m.pos[i * 3], m.pos[i * 3 + 1], m.pos[i * 3 + 2]).applyMatrix4(rot);
      m.pos.push(p.x, p.y, p.z);
      p.set(m.nor[i * 3], m.nor[i * 3 + 1], m.nor[i * 3 + 2]).applyMatrix4(rot);
      m.nor.push(p.x, p.y, p.z);
      m.uv.push(m.uv[i * 2], m.uv[i * 2 + 1]);
      m.duv.push(m.duv[i * 2], m.duv[i * 2 + 1]);
    }
    const iN = m.idx.length;
    for (let i = i0; i < iN; i++) m.idx.push(m.idx[i] - n0 + n1);
  }
  // ---- lamp-post number plate on a stainless banding strap (LOD 0 and 1), facing +x -----------------
  if (q < 2) {
    const py = 2.2, pr = shaftR(py);
    rbox(m, 0.004, 0.075, 0.105, 0.0012, R.plateBack, RT(pr + 0.007, py, 0, 0, 0, 0), { seg: 1 });
    // printed face
    m.quad(new THREE.Vector3(pr + 0.0092, py - 0.0365, 0.0515), new THREE.Vector3(pr + 0.0092, py - 0.0365, -0.0515), new THREE.Vector3(pr + 0.0092, py + 0.0365, -0.0515), new THREE.Vector3(pr + 0.0092, py + 0.0365, 0.0515), R.plate);
    if (q === 0) {
      for (const dy of [-0.022, 0.022]) lathe(m, [[pr + 0.0012, -0.0065, 's'], [pr + 0.002, -0.0058, 's'], [pr + 0.002, 0.0058, 's'], [pr + 0.0012, 0.0065]], R.strap, { seg: 32, sub: 1, at: [0, py + dy, 0] });
      // strap buckles at the back
      for (const dy of [-0.022, 0.022]) rbox(m, 0.006, 0.016, 0.02, 0.001, R.plateBack, RT(-pr - 0.004, py + dy, 0), { seg: 1 });
    }
  }
  return m.build();
}

/** index offset where the triangles of vertices >= `from` start (parts are appended in order) */
function armIdx(m: Mesher, from: number) {
  let i = 0;
  while (i < m.idx.length && m.idx[i] < from) i++;
  return i - (i % 3);
}

function buildGlass(q: 0 | 1 | 2, twin: boolean): THREE.BufferGeometry {
  const m = new Mesher();
  const at: [number, number, number] = [0, HERITAGE_LAMP.lanternY, HERITAGE_LAMP.reach];
  // six opal panes set 3 mm behind the frame, tapering in towards the tray
  lathe(m, [[0.1225, -0.17], [0.1765, 0.15]], HLAMP_TOP_RECTS.glass, { seg: 6, sub: 1, at, seam: Math.PI / 6 + Math.PI, facets: true });
  const g = m.build();
  if (!twin) return g;
  const g2 = g.clone().rotateY(Math.PI);
  const merged = new Mesher();
  for (const x of [g, g2]) {
    const base = merged.vertexCount;
    merged.pos.push(...(x.attributes.position.array as Float32Array));
    merged.nor.push(...(x.attributes.normal.array as Float32Array));
    merged.uv.push(...(x.attributes.uv.array as Float32Array));
    merged.duv.push(...(x.attributes.duv.array as Float32Array));
    merged.idx.push(...Array.from(x.index!.array as Uint16Array, (i) => i + base));
  }
  void q;
  return merged.build();
}

export interface HeritageLampObject extends DetailObject {
  /** geometry only, for the texture baker (LOD 0) */
  glassMaterial: THREE.MeshStandardMaterial;
}

let glassMat: THREE.MeshStandardMaterial | null = null;
const geoCache = new Map<string, THREE.BufferGeometry>();
const cached = (k: string, f: () => THREE.BufferGeometry) => geoCache.get(k) ?? (geoCache.set(k, f()), geoCache.get(k)!);

/** Geometry of one part at one level (the texture baker reads LOD 0). */
export function heritageLampGeometry(part: 'base' | 'top' | 'glass', q: 0 | 1 | 2, twin: boolean): THREE.BufferGeometry {
  return cached(`${part}${q}${twin}`, () => (part === 'base' ? buildBase(q) : part === 'top' ? buildTop(q, twin) : buildGlass(q, twin)));
}

export function buildHeritageLamp(o: { twin: boolean }): HeritageLampObject {
  if (!glassMat) {
    const tl = new THREE.TextureLoader();
    const map = tl.load('/textures/objects/hlamp_top_a.webp');
    map.colorSpace = THREE.SRGBColorSpace;
    map.anisotropy = 4;
    const glow = tl.load('/textures/objects/hlamp_glass_e.webp');
    glow.colorSpace = THREE.SRGBColorSpace;
    // opal acrylic panes: pale by day, lit from inside at night
    glassMat = new THREE.MeshStandardMaterial({ map, emissiveMap: glow, emissive: '#ffd89a', emissiveIntensity: 0.04, roughness: 0.32, metalness: 0 });
    glassMat.name = 'obj:hlamp:glass';
  }
  const lod = (q: 0 | 1 | 2) => {
    const parts: Part[] = [
      { name: 'hlampBase', geometry: heritageLampGeometry('base', q, o.twin), material: objectMaterial({ set: 'hlamp_base', finish: 'castpaint', level: q, farRoughness: 0.45, farMetalness: 0.1 }) },
      { name: 'hlampTop', geometry: heritageLampGeometry('top', q, o.twin), material: objectMaterial({ set: 'hlamp_top', finish: 'castpaint', level: q, farRoughness: 0.45, farMetalness: 0.1 }) },
      { name: 'hlampGlass', geometry: heritageLampGeometry('glass', q, o.twin), material: glassMat!, castShadow: false },
    ];
    return new ObjectLod(parts);
  };
  return {
    lods: [lod(0), lod(1), lod(2)],
    lodDistances: [14, 45],
    glassMaterial: glassMat,
    setNight(night: boolean) {
      glassMat!.emissiveIntensity = night ? 1.9 : 0.04;
    },
  };
}

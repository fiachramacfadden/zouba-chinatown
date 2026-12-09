import * as THREE from 'three';
import { hexBolt, lathe, Mesher, ObjectLod, rbox, roundSection, RT, sweepYZ, T, type DetailObject, type Part, type ProfPt, type Rect } from './kit';
import { objectMaterial } from './materials';

/**
 * Chinatown heritage lamp post (Pagoda St, Trengganu St and the other conservation side streets),
 * rebuilt from the 2025 Pagoda St photographs (docs/objects/REFS.md): a plain round tapering column
 * in olive-bronze paint about 4.2 m to the head casting, one bent tube through the casting forming
 * a high and a low swan-neck, and a four-sided clear-glazed lantern hanging from each crook (hipped
 * roof, bar frame, a small lower tier, tray and knob; inside, a white reflector, the holder and an
 * opal lamp). Under the head a short ladder-rest bar; at 2.7 m a thin outrigger rod for the festive
 * light strings; the post number is stencilled on the column at 2.05 m (one decal per figure).
 * The cast base below 1 m is NOT visible in any photograph (kiosks hide it) and stays as modelled
 * before: plinth, mouldings, fluted drum with a service door and its two locks, neck grub screws.
 *
 * Local frame: base centre at the origin, y up, high arm along +z, low arm along -z (twin only),
 * number facing +x.
 *
 * Triangles (twin head): see docs/objects/REFS.md (stated per level there and on the sheet).
 * Textures: two baked 1024 sets (hlamp_base for the bottom metre, hlamp_top for the rest: albedo,
 * normal, ORM each), 256 pane map (colour + opacity), 512 stencil figures, shared 256 detail.
 */
export const HERITAGE_LAMP = { H: 4.85, reach: 0.52, lanternY: 3.9 };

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
  shaftHi: [236, 0, 120, 640],
  joint: [0, 644, 232, 44],
  socket: [0, 692, 232, 90],
  sleeve: [0, 786, 232, 60],
  ladder: [0, 850, 232, 30],
  rod: [0, 884, 232, 24],
  stem: [0, 912, 112, 112],
  cap: [116, 912, 116, 112],
  armHi: [360, 0, 664, 44],
  armLo: [360, 48, 664, 44],
  roof: [360, 96, 664, 168],
  hip: [360, 268, 664, 24],
  soffit: [360, 296, 664, 36],
  frame: [360, 336, 400, 48],
  rail: [764, 336, 260, 48],
  tray: [360, 388, 300, 80],
  knob: [664, 388, 120, 80],
  refl: [788, 388, 236, 80],
  holder: [360, 472, 80, 80],
  bolt: [444, 472, 64, 64],
  band: [512, 472, 512, 24],
} satisfies Record<string, Rect>;

/** pane atlas (pixels of 256): the four upper panes side by side, the four lower ones under them */
export const HLAMP_GLASS_RECTS = { pane: [0, 0, 256, 176], low: [0, 180, 256, 72] } satisfies Record<string, Rect>;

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

/** the base casting is drawn at this fraction of its modelled girth (the real column is slim) */
const BASE_GIRTH = 0.85;
const SHAFT = { y0: 0.99, y1: 4.05, r0: 0.0665, r1: 0.0505 };
const shaftR = (y: number) => THREE.MathUtils.lerp(SHAFT.r0, SHAFT.r1, THREE.MathUtils.clamp((y - SHAFT.y0) / (SHAFT.y1 - SHAFT.y0), 0, 1));

/** straight profile with rows every `step` so flutes and their run-outs have vertices */
function rows(r: (y: number) => number, y0: number, y1: number, step: number, ends: number[] = []): ProfPt[] {
  const ys = new Set<number>([y0, y1]);
  for (let y = y0; y < y1; y += step) ys.add(+y.toFixed(4));
  for (const e of ends) for (let d = 0; d <= 0.0281; d += 0.004) { ys.add(+(e + d).toFixed(4)); ys.add(+(e - d).toFixed(4)); }
  return [...ys].filter((y) => y >= y0 && y <= y1).sort((a, b) => a - b).map((y) => [r(y), y] as const);
}

function buildBase(q: 0 | 1 | 2): THREE.BufferGeometry {
  const m = new Mesher();
  const R = HLAMP_BASE_RECTS;
  const seg = q === 0 ? 72 : q === 1 ? 24 : 8;
  const drumRows: ProfPt[] = q === 0 ? rows(() => DRUM.r, DRUM.y0, DRUM.y1, 0.05, [DRUM.y0 + 0.012, DRUM.y1 - 0.012]).filter((p) => p[1] >= DRUM.y0 && p[1] <= DRUM.y1) : [[DRUM.r, DRUM.y0], [DRUM.r, DRUM.y1]];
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
        // one smooth run (a run per row left texel-thin strips in the atlas: the old pale line)
        ...drumRows.slice(0, -1).map((p, i) => (i === 0 ? ([p[0], p[1], 's'] as const) : ([p[0], p[1]] as const))),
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


/** Box-section bar from a to b (w across, t deep), with its `out` side facing the given direction. */
function bar(m: Mesher, a: THREE.Vector3, b: THREE.Vector3, w: number, t: number, rect: Rect, out: THREE.Vector3, r = 0.0018) {
  const dir = b.clone().sub(a);
  const mm = new THREE.Matrix4().lookAt(new THREE.Vector3(), dir.clone().normalize(), out);
  mm.setPosition(a.clone().add(b).multiplyScalar(0.5));
  rbox(m, w, t, dir.length(), r, rect, mm, { seg: 1 });
}

const SQ = Math.SQRT2;
/** corner k of a square of half-width hw at height y (faces look along +-x and +-z) */
const corner4 = (k: number, hw: number, y: number, at: readonly number[]) => new THREE.Vector3(at[0] + Math.sin(Math.PI / 4 + (k * Math.PI) / 2) * hw * SQ, at[1] + y, at[2] + Math.cos(Math.PI / 4 + (k * Math.PI) / 2) * hw * SQ);

/**
 * One lantern hanging from an arm tip at `at`: coupling, roof cap, four-sided hipped roof with a
 * turned-down lip, a tapering glazed body in a bar frame, a small lower tier, tray and knob;
 * inside, a white reflector under the roof and the lamp holder.
 */
function lantern(m: Mesher, q: 0 | 1 | 2, at: [number, number, number]) {
  const R = HLAMP_TOP_RECTS;
  const L = LANTERN;
  const f4 = { seg: 4, sub: 1, at, seam: Math.PI / 4, facets: true } as const;
  if (q === 2) {
    lathe(m, [[L.eave * SQ, -0.288, 's'], [L.eave * SQ, -0.275, 's'], [0.05 * SQ, -0.105]], R.roof, f4);
    lathe(m, [[0.02, -0.72], [L.bot * SQ, -0.6, 's'], [L.top * SQ, -0.288]], R.tray, f4);
    return;
  }
  // coupling under the arm tip: lock nut, swivel knuckle and the threaded nipple into the roof cap
  lathe(m, [[0.03, -0.078, 's'], [0.036, -0.074], [0.037, -0.06], [0.031, -0.05], [0.018, -0.046, 's'], [0.018, -0.03, 's'], [0.021, -0.027, 's'], [0.027, -0.022], [0.027, -0.007], [0.022, -0.002], [0.0165, 0]], R.stem, { seg: q === 0 ? 20 : 8, sub: q === 0 ? 2 : 1, at });
  if (q === 0) for (let k = 0; k < 2; k++) hexBolt(m, 0.008, 0.004, R.bolt, new THREE.Matrix4().makeTranslation(at[0], at[1], at[2]).multiply(new THREE.Matrix4().makeRotationY(k * Math.PI)).multiply(RT(0.036, -0.066, 0, 0, 0, -Math.PI / 2)));
  // roof cap (the old chimney of a gas lantern)
  lathe(m, [[0.074, -0.118, 's'], [0.074, -0.108, 's'], [0.066, -0.102], [0.052, -0.09], [0.04, -0.078]], R.cap, { seg: q === 0 ? 24 : 8, sub: q === 0 ? 2 : 1, at });
  // hipped roof, gently bell-cast, with a 13 mm turned-down lip and the soffit behind it
  lathe(m, [[L.eave * SQ, -0.288, 's'], [L.eave * SQ, -0.275, 's'], [0.2 * SQ, -0.241], [0.12 * SQ, -0.166], [0.058 * SQ, -0.112]], R.roof, { ...f4, sub: q === 0 ? 3 : 1 });
  lathe(m, [[(L.top + 0.004) * SQ, -0.286], [L.eave * SQ, -0.288]], R.soffit, f4);
  if (q === 0) {
    // rolled hips
    for (let k = 0; k < 4; k++) {
      const a = corner4(k, 0.058, -0.11, at), b = corner4(k, L.eave, -0.2735, at);
      bar(m, a, b, 0.009, 0.007, R.hip, new THREE.Vector3(0, 1, 0), 0.003);
    }
  }
  // frame: top rail, four corner bars, bottom rail, the lower tier's bars and rail
  const railRing = (hw: number, y: number, h: number, d: number) => {
    for (let k = 0; k < 4; k++) {
      const a = corner4(k, hw, y, at), b = corner4(k + 1, hw, y, at);
      const mid = a.clone().add(b).multiplyScalar(0.5);
      rbox(m, d, h, a.distanceTo(b) + d, 0.0015, R.rail, RT(mid.x, mid.y, mid.z, 0, Math.atan2(b.x - a.x, b.z - a.z), 0), { seg: 1 });
    }
  };
  railRing(L.top, -0.299, 0.024, 0.014);
  railRing(L.bot, -0.6, 0.018, 0.014);
  railRing(0.058, -0.688, 0.014, 0.012);
  for (let k = 0; k < 4; k++) {
    const out = new THREE.Vector3(Math.sin(Math.PI / 4 + (k * Math.PI) / 2), 0, Math.cos(Math.PI / 4 + (k * Math.PI) / 2));
    bar(m, corner4(k, L.top, -0.3, at), corner4(k, L.bot, -0.6, at), 0.015, 0.015, R.frame, out);
    bar(m, corner4(k, L.bot, -0.6, at), corner4(k, 0.058, -0.688, at), 0.012, 0.012, R.frame, out);
  }
  // tray and knob
  lathe(m, [[0.03, -0.718, 's'], [0.07, -0.703, 's'], [0.07, -0.695]], R.tray, f4);
  lathe(m, [[0.0006, -0.77], [0.009, -0.766], [0.018, -0.752], [0.018, -0.742], [0.01, -0.732, 's'], [0.014, -0.728], [0.03, -0.718]], R.knob, { seg: q === 0 ? 16 : 6, sub: q === 0 ? 2 : 1, at });
  // inside: white reflector under the roof (seen from below), lamp holder
  lathe(m, [[0.05 * SQ, -0.235], [(L.top - 0.004) * SQ, -0.292]], R.refl, f4);
  lathe(m, [[0.023, -0.31, 's'], [0.026, -0.306], [0.026, -0.262], [0.019, -0.255, 's'], [0.019, -0.235]], R.holder, { seg: q === 0 ? 16 : 6, sub: 1, at });
}

const LANTERN = { eave: 0.26, top: 0.2, bot: 0.105 };
/** junction of column and arms */
const JY = 4.15;
/** arm centre lines as (height above the junction, distance out); the lantern hangs from the last point */
const ARM_HI: [number, number][] = [[0, 0.05], [-0.006, 0.12], [0.05, 0.2], [0.21, 0.27], [0.45, 0.37], [0.63, 0.47], [0.672, 0.545], [0.6, 0.6], [0.47, 0.612], [0.36, 0.612]];
const ARM_LO: [number, number][] = [[0, -0.05], [-0.018, -0.12], [-0.012, -0.2], [0.055, -0.28], [0.086, -0.335], [0.05, -0.4], [-0.06, -0.431], [-0.2, -0.436], [-0.34, -0.436]];
const tip = (a: [number, number][]): [number, number, number] => [0, JY + a[a.length - 1][0], a[a.length - 1][1]];
/** where the lanterns hang (arm tips) */
export const HLAMP_TIPS = { hi: tip(ARM_HI), lo: tip(ARM_LO) };
/** the stencilled number: height of its centre, and the column radius there */
export const HLAMP_NUMBER = { y: 2.05, h: 0.078, w: 0.046 };

function buildTop(q: 0 | 1 | 2, twin: boolean): THREE.BufferGeometry {
  const m = new Mesher();
  const R = HLAMP_TOP_RECTS;
  const seg = q === 0 ? 48 : q === 1 ? 16 : 6;
  // ---- column: plain round tapering steel tube in two lengths, sleeved at 2.62 m -----------------
  lathe(m, [[shaftR(0.99), 0.99], [shaftR(2.62), 2.62]], R.shaftLo, { seg, sub: 1 });
  lathe(m, [[shaftR(2.62) - 0.003, 2.62], [shaftR(JY - 0.1) - 0.003, JY - 0.1]], R.shaftHi, { seg: q === 0 ? 32 : seg, sub: 1 });
  if (q < 2) {
    // swaged joint: the lower tube is necked in over the upper one, with a weld bead
    const r = shaftR(2.62);
    lathe(m, [[r, 2.6, 's'], [r - 0.0005, 2.612], [r - 0.002, 2.622], [r - 0.0022, 2.626, 's'], [r - 0.0012, 2.628], [r - 0.0004, 2.6315], [r - 0.0016, 2.635], [r - 0.003, 2.6365]], R.joint, { seg: q === 0 ? 32 : 12, sub: q === 0 ? 2 : 1 });
  }
  // ---- head casting: socket on the column, a cross sleeve the arm tube passes through -------------
  const rt = shaftR(JY - 0.1) - 0.003;
  lathe(m, q === 2
    ? [[rt, JY - 0.12], [0.04, JY - 0.04, 's'], [0.0006, JY + 0.05]]
    : [[rt + 0.001, JY - 0.135, 's'], [rt + 0.0075, JY - 0.131], [rt + 0.0085, JY - 0.12], [rt + 0.0085, JY - 0.07, 's'], [rt + 0.011, JY - 0.064], [0.04, JY - 0.035], [0.042, JY], [0.039, JY + 0.03], [0.024, JY + 0.045], [0.0006, JY + 0.05]],
    R.socket, { seg: q === 0 ? 32 : 12, sub: q === 0 ? 3 : 1 });
  if (q < 2) {
    const from = m.vertexCount;
    lathe(m, [[0.0305, -0.105, 's'], [0.036, -0.102], [0.037, -0.09], [0.0345, -0.084, 's'], [0.0345, 0.084, 's'], [0.037, 0.09], [0.036, 0.102], [0.0305, 0.105]], R.sleeve, { seg: q === 0 ? 24 : 10, sub: q === 0 ? 2 : 1 });
    m.transform(from, RT(0, JY, 0, Math.PI / 2, 0, 0));
    if (q === 0) {
      // set screws through the sleeve, and the two that pin the casting to the column
      for (const z of [-0.094, 0.094]) hexBolt(m, 0.011, 0.005, R.bolt, RT(0, JY + 0.0355, z), { washer: 0 });
      for (const a of [0, Math.PI]) hexBolt(m, 0.011, 0.005, R.bolt, new THREE.Matrix4().makeRotationY(a).multiply(RT(rt + 0.008, JY - 0.095, 0, 0, 0, -Math.PI / 2)));
    }
  }
  // ---- swan-neck arms: one tube, thicker at the casting, with a lantern hanging from each crook ---
  const arms = twin ? [ARM_HI, ARM_LO] : [ARM_HI];
  arms.forEach((pts, ai) => {
    const n = q === 0 ? 44 : q === 1 ? 14 : 6;
    const path = new THREE.CatmullRomCurve3(pts.map(([dy, dz]) => new THREE.Vector3(0, JY + dy, dz)), false, 'centripetal').getSpacedPoints(n);
    sweepYZ(m, path, roundSection(0.024, q === 0 ? 14 : q === 1 ? 8 : 4), ai ? R.armLo : R.armHi, { caps: false, scale: (t) => 1.22 - 0.5 * sstep01(t / 0.75) });
    lantern(m, q, tip(pts));
  });
  if (q < 2) {
    // ladder rest: a short cross bar through a clamp band, 0.7 m under the head
    const ly = JY - 0.7, lr = shaftR(ly) - 0.003;
    lathe(m, [[lr, ly - 0.022, 's'], [lr + 0.005, ly - 0.02, 's'], [lr + 0.005, ly + 0.02, 's'], [lr, ly + 0.022]], R.band, { seg: q === 0 ? 32 : 12, sub: 1 });
    let from = m.vertexCount;
    const rodPath = (half: number, y: number) => Array.from({ length: 9 }, (_, i) => new THREE.Vector3(0, y, -half + (i / 8) * half * 2));
    sweepYZ(m, rodPath(0.27, ly), roundSection(0.0075, q === 0 ? 10 : 5), R.ladder, { capRect: R.bolt });
    m.transform(from, new THREE.Matrix4().makeRotationY(Math.PI / 2));
    if (q === 0) for (const s of [-1, 1]) { from = m.vertexCount; lathe(m, [[0.0005, -0.012], [0.008, -0.009], [0.0115, 0], [0.008, 0.009], [0.0005, 0.012]], R.bolt, { seg: 10, sub: 2 }); m.transform(from, RT(s * 0.27, ly, 0, 0, 0, Math.PI / 2)); }
    // outrigger for the festive light strings: a thin rod across a banded clamp at 2.7 m
    const oy = 2.7, or = shaftR(oy) - 0.003;
    lathe(m, [[or, oy - 0.012, 's'], [or + 0.0022, oy - 0.011, 's'], [or + 0.0022, oy + 0.011, 's'], [or, oy + 0.012]], R.band, { seg: q === 0 ? 32 : 12, sub: 1 });
    from = m.vertexCount;
    sweepYZ(m, rodPath(0.37, oy), roundSection(0.005, q === 0 ? 8 : 4), R.rod, { capRect: R.bolt });
    m.transform(from, T(or + 0.007, 0, 0));
    if (q === 0) {
      // the band's worm-drive screw housing and two saddle clips on the rod
      rbox(m, 0.012, 0.013, 0.026, 0.002, R.bolt, RT(-(or + 0.007), oy, 0));
      for (const z of [-0.022, 0.022]) rbox(m, 0.016, 0.016, 0.01, 0.002, R.bolt, RT(or + 0.007, oy, z));
    }
  }
  return m.build();
}
const sstep01 = (t: number) => { t = Math.min(1, Math.max(0, t)); return t * t * (3 - 2 * t); };

function mergeGeos(list: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const merged = new Mesher();
  for (const x of list) {
    const base = merged.vertexCount;
    for (const [k, arr] of [['position', merged.pos], ['normal', merged.nor], ['uv', merged.uv], ['duv', merged.duv]] as const) arr.push(...(x.attributes[k].array as Float32Array));
    merged.idx.push(...Array.from(x.index!.array as Uint16Array, (i) => i + base));
  }
  return merged.build();
}

/** Clear panes: four tapering upper panes and four small lower ones per lantern (atlas 256). */
function buildGlass(_q: 0 | 1 | 2, twin: boolean): THREE.BufferGeometry {
  const one = (at: [number, number, number]) => {
    const m = new Mesher(256);
    const f4 = { seg: 4, sub: 1, at, seam: Math.PI / 4, facets: true } as const;
    lathe(m, [[(LANTERN.bot - 0.003) * SQ, -0.6], [(LANTERN.top - 0.003) * SQ, -0.31]], HLAMP_GLASS_RECTS.pane, f4);
    lathe(m, [[0.055 * SQ, -0.688], [(LANTERN.bot - 0.003) * SQ, -0.607]], HLAMP_GLASS_RECTS.low, f4);
    return m.build();
  };
  return mergeGeos(twin ? [one(HLAMP_TIPS.hi), one(HLAMP_TIPS.lo)] : [one(HLAMP_TIPS.hi)]);
}

/** The lamp itself: an opal elliptical bulb hanging from the holder. */
function buildBulb(q: 0 | 1 | 2, twin: boolean): THREE.BufferGeometry {
  const one = (at: [number, number, number]) => {
    const m = new Mesher(256);
    lathe(m, [[0.0006, -0.432], [0.016, -0.427], [0.029, -0.41], [0.0325, -0.39], [0.028, -0.358], [0.017, -0.328], [0.0135, -0.308]], [0, 0, 8, 8], { seg: q === 0 ? 20 : q === 1 ? 10 : 5, sub: q === 0 ? 3 : 1, at });
    return m.build();
  };
  return mergeGeos(twin ? [one(HLAMP_TIPS.hi), one(HLAMP_TIPS.lo)] : [one(HLAMP_TIPS.hi)]);
}

/** One stencilled figure wrapped on the column, facing +x. Figures share hlamp_digits (cells of 128 x 170 in a 512 map). */
function buildDigit(d: number): THREE.BufferGeometry {
  const m = new Mesher(512);
  const N = HLAMP_NUMBER, r = shaftR(N.y) + 0.0006, half = N.w / 2 / r;
  m.grid(6, 1, (u, v, out) => {
    const a = Math.PI / 2 - half + u * half * 2;
    out.set(Math.sin(a) * r, N.y - N.h / 2 + v * N.h, Math.cos(a) * r);
  }, [(d % 4) * 128 + 14, Math.floor(d / 4) * 170, 100, 170], N.w, N.h);
  return m.build();
}

export interface HeritageLampObject extends DetailObject {
  glassMaterial: THREE.MeshStandardMaterial;
}

let glassMat: THREE.MeshStandardMaterial | null = null;
let bulbMat: THREE.MeshStandardMaterial | null = null;
let digitMat: THREE.MeshStandardMaterial | null = null;
const geoCache = new Map<string, THREE.BufferGeometry>();
const cached = (k: string, f: () => THREE.BufferGeometry) => geoCache.get(k) ?? (geoCache.set(k, f()), geoCache.get(k)!);

/** Geometry of one part at one level (the texture baker reads LOD 0). */
export function heritageLampGeometry(part: 'base' | 'top' | 'glass' | 'bulb', q: 0 | 1 | 2, twin: boolean): THREE.BufferGeometry {
  return cached(`${part}${q}${twin}`, () => (part === 'base' ? buildBase(q) : part === 'top' ? buildTop(q, twin) : part === 'glass' ? buildGlass(q, twin) : buildBulb(q, twin)));
}

const PAINT = { farRoughness: 0.5, farMetalness: 0.05 };

export function buildHeritageLamp(o: { twin: boolean }): HeritageLampObject {
  if (!glassMat) {
    const map = new THREE.TextureLoader().load('/textures/objects/hlamp_glass_a.webp');
    map.colorSpace = THREE.SRGBColorSpace;
    map.anisotropy = 4;
    // clear panes: the map's alpha is the film of dust and the dirt along the beads
    glassMat = new THREE.MeshStandardMaterial({ map, transparent: true, depthWrite: false, side: THREE.DoubleSide, roughness: 0.06, metalness: 0, emissive: '#ffd89a', emissiveIntensity: 0, envMapIntensity: 1.6 });
    glassMat.name = 'obj:hlamp:glass';
    bulbMat = new THREE.MeshStandardMaterial({ color: '#e9e6dc', emissive: '#ffd08a', emissiveIntensity: 0, roughness: 0.28, metalness: 0 });
    bulbMat.name = 'obj:hlamp:bulb';
  }
  const lod = (q: 0 | 1 | 2) => {
    const parts: Part[] = [
      { name: 'hlampBase', geometry: heritageLampGeometry('base', q, o.twin), material: objectMaterial({ set: 'hlamp_base', finish: 'castpaint', level: q, ...PAINT }) },
      { name: 'hlampTop', geometry: heritageLampGeometry('top', q, o.twin), material: objectMaterial({ set: 'hlamp_top', finish: 'castpaint', level: q, ...PAINT }) },
      { name: 'hlampBulb', geometry: heritageLampGeometry('bulb', q, o.twin), material: bulbMat!, castShadow: false },
      { name: 'hlampGlass', geometry: heritageLampGeometry('glass', q, o.twin), material: glassMat!, castShadow: false },
    ];
    return new ObjectLod(parts);
  };
  return {
    lods: [lod(0), lod(1), lod(2)],
    lodDistances: [14, 45],
    glassMaterial: glassMat!,
    setNight(night: boolean) {
      glassMat!.emissiveIntensity = night ? 0.25 : 0;
      bulbMat!.emissiveIntensity = night ? 6 : 0;
    },
  };
}

/**
 * The stencilled post number: one object per figure 0-9, placed once per figure of each post's
 * number (turn the instance about y to set figures side by side: HLAMP_NUMBER.w apart on the
 * column of radius lampNumberRadius). Shown at the close and street levels only.
 */
export function buildLampDigit(d: number): DetailObject {
  if (!digitMat) {
    const map = new THREE.TextureLoader().load('/textures/objects/hlamp_digits_a.webp');
    map.colorSpace = THREE.SRGBColorSpace;
    map.anisotropy = 8;
    digitMat = new THREE.MeshStandardMaterial({ map, transparent: true, depthWrite: false, roughness: 0.62, metalness: 0, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
    digitMat.name = 'obj:hlamp:digits';
  }
  const part = (): Part[] => [{ name: 'hlampNo' + d, geometry: cached('digit' + d, () => buildDigit(d)), material: digitMat!, castShadow: false }];
  return { lods: [new ObjectLod(part()), new ObjectLod(part()), new ObjectLod([])], lodDistances: [14, 45], setNight() {} };
}
export const lampNumberRadius = () => shaftR(HLAMP_NUMBER.y);

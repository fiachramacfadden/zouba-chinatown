import * as THREE from 'three';
import { barSection, hexBolt, lathe, Mesher, ObjectLod, rbox, roundSection, RT, sweepYZ, T, type DetailObject, type Part, type ProfPt, type Rect } from './kit';
import { objectMaterial } from './materials';

/**
 * Chinatown heritage lamp post (Pagoda St, Trengganu St and the other conservation side streets),
 * built from the 2025 Pagoda St photographs (docs/objects/notes/heritageLamp.md): a plain round
 * tapering column in dark olive paint about 4.2 m to the head casting, one bent tube through the
 * casting forming a high and a low swan-neck, and a four-sided clear-glazed lantern hanging from each
 * crook (glossy hipped roof, bar frame, four scrolled brackets down to a finial; inside, a white
 * lining under the roof and a flat LED module). Under the head a short ladder-rest bar; the post
 * number is stencilled on the column at 2.05 m (one decal per figure).
 * The festive-light fixings (outrigger rod on a clamp at 2.7 m, eye bolts, a curtain of fairy-light
 * drops, the supply box) are a separate, optional part: buildHeritageLamp({ festive: true }) or
 * buildLampFestive() placed on the posts that carry them.
 * The cast base below 1 m is NOT visible in any photograph (kiosks hide it) and stays as modelled
 * before: plinth, mouldings, fluted drum with a service door and its two locks, neck grub screws.
 *
 * Local frame: base centre at the origin, y up, high arm along +z, low arm along -z (twin only),
 * number facing +x.
 *
 * Triangles (twin head): LOD 0 40,700; LOD 1 7,190; LOD 2 380 (single head 34,884 / 4,982 / 290).
 * Festive part: 8,086 / 868 / 104 (44 emitters).
 * Textures: two baked 1024 sets (hlamp_base for the bottom metre, hlamp_top for the rest: albedo,
 * normal, ORM each), 256 pane map (colour + opacity), 512 stencil figures, shared 256 detail.
 * At most 4 samplers of its own on any material (the panes reflect the scene's environment map).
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
  // festive-light fixings
  wire: [360, 500, 664, 14],
  cable: [360, 518, 664, 14],
  jbox: [360, 536, 260, 110],
  collar: [624, 536, 64, 64],
  eye: [692, 536, 332, 20],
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
    // far: the roof and the brackets' cone; the glazed body is the panes with the lit core ('bulb') inside
    lathe(m, [[0.02, -0.74], [L.bot * SQ, -0.6]], R.frame, f4);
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
  for (let k = 0; k < 4; k++) {
    const ang = Math.PI / 4 + (k * Math.PI) / 2;
    const out = new THREE.Vector3(Math.sin(ang), 0, Math.cos(ang));
    bar(m, corner4(k, L.top, -0.3, at), corner4(k, L.bot, -0.6, at), 0.015, 0.015, R.frame, out);
    // scrolled bracket from each bottom corner down to the finial boss (open: no lower panes)
    const from = m.vertexCount;
    const r0 = L.bot * SQ;
    const pts: [number, number][] = [[-0.604, r0 - 0.002], [-0.626, r0 - 0.014], [-0.65, r0 - 0.052], [-0.663, r0 - 0.1], [-0.672, 0.074], [-0.69, 0.042], [-0.713, 0.02]];
    const path = new THREE.CatmullRomCurve3(pts.map(([y, r]) => new THREE.Vector3(0, y, r)), false, 'centripetal').getSpacedPoints(q === 0 ? 14 : 5);
    sweepYZ(m, path, q === 0 ? barSection(0.011, 0.008, 0.0012) : roundSection(0.006, 4), R.frame, { caps: false });
    m.transform(from, T(at[0], at[1], at[2]).multiply(new THREE.Matrix4().makeRotationY(ang)));
  }
  // boss and finial
  lathe(m, [[0.0006, -0.777], [0.009, -0.773], [0.017, -0.759], [0.017, -0.749], [0.009, -0.739, 's'], [0.012, -0.734], [0.025, -0.724], [0.025, -0.71, 's'], [0.013, -0.702], [0.0006, -0.7]], R.knob, { seg: q === 0 ? 16 : 6, sub: q === 0 ? 2 : 1, at });
  // inside: white lining under the roof (seen from below), and the LED gear tray on its stem; the
  // lit face of the module is the part 'bulb'
  lathe(m, [[0.0006, -0.232], [0.05 * SQ, -0.235], [(L.top - 0.004) * SQ, -0.292]], R.refl, f4);
  lathe(m, [[0.013, -0.292, 's'], [0.013, -0.24]], R.holder, { seg: q === 0 ? 12 : 6, sub: 1, at });
  rbox(m, LED.half * 2 + 0.022, 0.026, LED.half * 2 + 0.022, 0.004, R.tray, T(at[0], at[1] + LED.y + 0.0145, at[2]), { seg: 1 });
}

const LANTERN = { eave: 0.26, top: 0.215, bot: 0.145 };
/** the lit face of the LED module: half-width, and its height below the arm tip */
const LED = { half: 0.058, y: -0.3195 };
/** junction of column and arms */
const JY = 4.15;
/** arm centre lines as (height above the junction, distance out); the lantern hangs from the last point */
const ARM_HI: [number, number][] = [[0, 0.05], [-0.006, 0.12], [0.05, 0.2], [0.21, 0.27], [0.45, 0.37], [0.63, 0.47], [0.672, 0.545], [0.6, 0.6], [0.47, 0.612], [0.36, 0.612]];
const ARM_LO: [number, number][] = [[0, -0.05], [-0.018, -0.12], [-0.012, -0.2], [0.055, -0.28], [0.086, -0.335], [0.05, -0.4], [-0.06, -0.431], [-0.2, -0.436], [-0.34, -0.436]];
const tip = (a: [number, number][]): [number, number, number] => [0, JY + a[a.length - 1][0], a[a.length - 1][1]];
/** where the lanterns hang (arm tips) */
export const HLAMP_TIPS = { hi: tip(ARM_HI), lo: tip(ARM_LO) };
const below = (t: [number, number, number], dy: number): [number, number, number] => [t[0], t[1] + dy, t[2]];
/**
 * Where the light comes from: the centre of each lantern's LED module (local frame, metres), its
 * colour, and the reach of the pool the game should draw under it. `lo` exists on twin posts only.
 */
export const HLAMP_LIGHTS = { hi: below(tip(ARM_HI), LED.y), lo: below(tip(ARM_LO), LED.y), color: '#ffd9a6', kelvin: 3000, poolRadius: 5.5 };
/** festive-light fixings: height of the outrigger rod, its half length, and the eye at each end (local frame) */
export const HLAMP_FESTIVE = { y: 2.7, half: 0.4, eyes: [[0.0616, 2.7, 0.411], [0.0616, 2.7, -0.411]] as [number, number, number][] };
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
    const from0 = m.vertexCount;
    sweepYZ(m, rodPath(0.27, ly), roundSection(0.0075, q === 0 ? 10 : 5), R.ladder, { capRect: R.bolt });
    m.transform(from0, new THREE.Matrix4().makeRotationY(Math.PI / 2));
    if (q === 0) for (const s of [-1, 1]) { const from = m.vertexCount; lathe(m, [[0.0005, -0.012], [0.008, -0.009], [0.0115, 0], [0.008, 0.009], [0.0005, 0.012]], R.bolt, { seg: 10, sub: 2 }); m.transform(from, RT(s * 0.27, ly, 0, 0, 0, Math.PI / 2)); }
  }
  return m.build();
}
const rodPath = (half: number, y: number, n = 8) => Array.from({ length: n + 1 }, (_, i) => new THREE.Vector3(0, y, -half + (i / n) * half * 2));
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

/** Clear panes: four tapering panes and the flat bottom pane per lantern (atlas 256). */
function buildGlass(q: 0 | 1 | 2, twin: boolean): THREE.BufferGeometry {
  const one = (at: [number, number, number]) => {
    const m = new Mesher(256);
    const f4 = { seg: 4, sub: 1, at, seam: Math.PI / 4, facets: true } as const;
    lathe(m, [[(LANTERN.bot - 0.003) * SQ, -0.6], [(LANTERN.top - 0.003) * SQ, -0.31]], HLAMP_GLASS_RECTS.pane, f4);
    if (q < 2) {
      const h = LANTERN.bot - 0.006, y = at[1] - 0.603;
      m.quad(new THREE.Vector3(at[0] - h, y, at[2] - h), new THREE.Vector3(at[0] + h, y, at[2] - h), new THREE.Vector3(at[0] + h, y, at[2] + h), new THREE.Vector3(at[0] - h, y, at[2] + h), HLAMP_GLASS_RECTS.low);
    }
    return m.build();
  };
  return mergeGeos(twin ? [one(HLAMP_TIPS.hi), one(HLAMP_TIPS.lo)] : [one(HLAMP_TIPS.hi)]);
}

/**
 * The lamp itself: the lit face of the LED module under the roof (a square diffuser with its rows
 * of emitters showing through) and the 6 mm edge of the diffuser. uv 0..1 is the face (the shader
 * draws the emitters from it); the edge has u > 1.
 */
function buildBulb(q: 0 | 1 | 2, twin: boolean): THREE.BufferGeometry {
  const one = (at: [number, number, number]) => {
    const m = new Mesher(256);
    const h = LED.half, y = at[1] + LED.y;
    const P = (x: number, yy: number, z: number) => new THREE.Vector3(at[0] + x, yy, at[2] + z);
    if (q === 2) {
      // far: a core the height of the glazing stands for the lit interior (pale by day, glowing at night)
      const w = 0.085, yb = at[1] - 0.58;
      m.quad(P(-w, yb, -w), P(w, yb, -w), P(w, yb, w), P(-w, yb, w), [300, 100, 8, 8]);
      for (let k = 0; k < 4; k++) {
        const a = corner4(k, w, 0, [0, 0, 0]), b = corner4(k + 1, w, 0, [0, 0, 0]);
        m.quad(P(a.x, yb, a.z), P(b.x, yb, b.z), P(b.x, y + 0.02, b.z), P(a.x, y + 0.02, a.z), [300, 100, 8, 8]);
      }
      return m.build();
    }
    m.quad(P(-h, y, -h), P(h, y, -h), P(h, y, h), P(-h, y, h), [0, 0, 256, 256]);
    if (q < 2)
      for (let k = 0; k < 4; k++) {
        const a = corner4(k, h, 0, [0, 0, 0]), b = corner4(k + 1, h, 0, [0, 0, 0]);
        m.quad(P(a.x, y, a.z), P(b.x, y, b.z), P(b.x, y + 0.006, b.z), P(a.x, y + 0.006, a.z), [300, 100, 8, 8]);
      }
    return m.build();
  };
  return mergeGeos(twin ? [one(HLAMP_TIPS.hi), one(HLAMP_TIPS.lo)] : [one(HLAMP_TIPS.hi)]);
}

// ---- festive-light fixings (optional part) -------------------------------------------------------
/** the fairy-light drops hanging from the outrigger: position along the rod and length (m) */
const DROPS: [number, number, number][] = [[-0.31, 0.3, 0.4], [-0.225, 0.46, 1.9], [-0.13, 0.24, 3.1], [-0.045, 0.38, 0.9], [0.05, 0.5, 2.4], [0.14, 0.28, 4.0], [0.235, 0.42, 5.2], [0.315, 0.22, 1.3]];
const DROP_STEP = 0.06;
const dropPoint = (d: [number, number, number], t: number, oy: number) => {
  // hangs nearly plumb; the wire keeps a little of the kinks it was coiled with
  const [z, len, ph] = d;
  return new THREE.Vector3(0, oy - 0.016 - t * len, z + 0.011 * Math.sin(t * 3.1 + ph) * t + 0.0016 * Math.sin(t * 13 + ph * 3));
};

/**
 * Outrigger for the festive lights as photographed on Pagoda St (a thin rod across a banded clamp
 * at 2.7 m), with what the rod is there to carry: an eye at each end for the cables that span the
 * street, a feed cable tied along the rod, a curtain of fairy-light drops and the supply box strapped
 * to the column. The emitters themselves are the part 'festiveLeds'.
 */
function buildFestive(q: 0 | 1 | 2): THREE.BufferGeometry {
  const m = new Mesher();
  const R = HLAMP_TOP_RECTS;
  const oy = HLAMP_FESTIVE.y, or = shaftR(oy) - 0.003, rx = or + 0.007;
  let from = m.vertexCount;
  sweepYZ(m, rodPath(HLAMP_FESTIVE.half, oy, q === 0 ? 8 : 1), roundSection(0.005, q === 0 ? 8 : 4), R.rod, { capRect: R.bolt });
  m.transform(from, T(rx, 0, 0));
  if (q === 2) return m.build();
  lathe(m, [[or, oy - 0.012, 's'], [or + 0.0022, oy - 0.011, 's'], [or + 0.0022, oy + 0.011, 's'], [or, oy + 0.012]], R.band, { seg: q === 0 ? 32 : 12, sub: 1 });
  // supply box strapped to the column under the rod, its lead up to the feed cable
  const bx = or + 0.021;
  rbox(m, 0.04, 0.11, 0.07, 0.006, R.jbox, T(bx, 2.45, 0), { seg: q === 0 ? 2 : 1 });
  // drops
  for (const d of DROPS) {
    from = m.vertexCount;
    const n = q === 0 ? Math.max(4, Math.round(d[1] / 0.04)) : 3;
    sweepYZ(m, Array.from({ length: n + 1 }, (_, i) => dropPoint(d, i / n, oy)), roundSection(q === 0 ? 0.0012 : 0.0018, q === 0 ? 5 : 3), R.wire, { caps: false });
    m.transform(from, T(rx, 0, 0));
  }
  if (q === 0) {
    // the band's worm-drive screw housing and two saddle clips on the rod
    rbox(m, 0.012, 0.013, 0.026, 0.002, R.bolt, RT(-(or + 0.007), oy, 0));
    for (const z of [-0.022, 0.022]) rbox(m, 0.016, 0.016, 0.01, 0.002, R.bolt, RT(rx, oy, z));
    // an eye at each end of the rod (the span cables shackle on here)
    for (const s of [-1, 1]) {
      from = m.vertexCount;
      const c = s * (HLAMP_FESTIVE.half + 0.011);
      sweepYZ(m, Array.from({ length: 15 }, (_, i) => new THREE.Vector3(0, oy + Math.sin((i / 14) * Math.PI * 2) * 0.011, c - s * Math.cos((i / 14) * Math.PI * 2) * 0.011)), roundSection(0.0028, 6), R.eye, { caps: false });
      m.transform(from, T(rx, 0, 0));
      // lock nut behind the eye
      hexBolt(m, 0.013, 0.006, R.bolt, RT(rx, oy, s * (HLAMP_FESTIVE.half - 0.012), (s * Math.PI) / 2, 0, 0), { washer: 0 });
    }
    // the tail of a span cable turned back through the +z eye and held by two rope grips
    from = m.vertexCount;
    sweepYZ(m, [[0.416, -0.004], [0.422, -0.014], [0.41, -0.021], [0.37, -0.022], [0.32, -0.022], [0.28, -0.021]].map(([z, dy]) => new THREE.Vector3(0, oy + dy, z)), roundSection(0.002, 5), R.eye, { capRect: R.bolt });
    m.transform(from, T(rx, 0, 0));
    for (const z of [0.36, 0.315]) rbox(m, 0.011, 0.012, 0.016, 0.002, R.bolt, RT(rx, oy - 0.021, z));
    // feed cable tied under the rod, the lead from the supply box, and the nylon ties
    from = m.vertexCount;
    sweepYZ(m, Array.from({ length: 23 }, (_, i) => new THREE.Vector3(0, oy - 0.0085 - 0.002 * Math.abs(Math.sin((i / 22) * Math.PI * 4.5)), -0.345 + (i / 22) * 0.69)), roundSection(0.0032, 6), R.cable, { capRect: R.bolt });
    m.transform(from, T(rx, 0, 0));
    from = m.vertexCount;
    sweepYZ(m, [[2.505, 0.012], [2.54, 0.016], [2.59, 0.03], [2.64, 0.036], [2.675, 0.03], [2.6915, 0.012]].map(([y, z]) => new THREE.Vector3(0, y, z)), roundSection(0.0032, 6), R.cable, { caps: false });
    m.transform(from, T(or + 0.012, 0, 0));
    for (const z of [-0.3, -0.17, -0.02, 0.1, 0.2, 0.265]) rbox(m, 0.014, 0.02, 0.0042, 0.0012, R.cable, RT(rx, oy - 0.004, z), { seg: 1 });
    for (const y of [2.415, 2.487]) lathe(m, [[or + 0.0003, y - 0.0025, 's'], [or + 0.0016, y - 0.0025, 's'], [or + 0.0016, y + 0.0025, 's'], [or + 0.0003, y + 0.0025]], R.cable, { seg: 24, sub: 1 });
    // cable gland on top of the box
    lathe(m, [[0.008, 2.505, 's'], [0.008, 2.512, 's'], [0.0055, 2.514, 's'], [0.0055, 2.52]], R.bolt, { seg: 8, sub: 1, at: [or + 0.012, 0, 0.012] });
    // moulded holder above each emitter
    for (const d of DROPS)
      for (let i = 1; i * DROP_STEP <= d[1] + 1e-6; i++) {
        const p = dropPoint(d, (i * DROP_STEP) / d[1], oy);
        lathe(m, [[0.0026, 0.004, 's'], [0.003, 0.006], [0.003, 0.012], [0.0018, 0.014]], R.collar, { seg: 5, sub: 1, at: [rx, p.y, p.z] });
      }
  }
  return m.build();
}

/** The emitters of the fairy-light drops (one small capsule each; lit at night). */
function buildFestiveLeds(q: 0 | 1 | 2): THREE.BufferGeometry {
  const m = new Mesher(256);
  const oy = HLAMP_FESTIVE.y, rx = shaftR(oy) - 0.003 + 0.007;
  for (const d of DROPS)
    for (let i = 1; i * DROP_STEP <= d[1] + 1e-6; i++) {
      const p = dropPoint(d, (i * DROP_STEP) / d[1], oy);
      if (q === 2) {
        const s = 0.006;
        m.quad(new THREE.Vector3(rx, p.y - s, p.z - s), new THREE.Vector3(rx, p.y - s, p.z + s), new THREE.Vector3(rx, p.y + s, p.z + s), new THREE.Vector3(rx, p.y + s, p.z - s), [0, 0, 8, 8]);
      } else lathe(m, q === 0 ? [[0.0004, -0.0075], [0.0024, -0.006], [0.0031, -0.001], [0.0029, 0.004, 's'], [0.0004, 0.004]] : [[0.0004, -0.0075], [0.0031, -0.001], [0.0004, 0.004]], [0, 0, 8, 8], { seg: q === 0 ? 6 : 3, sub: 1, at: [rx, p.y, p.z] });
    }
  return m.build();
}
export const HLAMP_FESTIVE_LEDS = DROPS.reduce((a, d) => a + Math.floor(d[1] / DROP_STEP + 1e-6), 0);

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
export interface HeritageLampOpts {
  twin: boolean;
  /** include the festive-light fixings (parts hlampFestive, hlampFestiveLeds); off by default */
  festive?: boolean;
}
export type HeritageLampPart = 'base' | 'top' | 'glass' | 'bulb' | 'festive' | 'festiveLeds';

let glassMat: THREE.MeshStandardMaterial | null = null;
let bulbMat: THREE.MeshStandardMaterial | null = null;
let ledMat: THREE.MeshStandardMaterial | null = null;
let digitMat: THREE.MeshStandardMaterial | null = null;
const geoCache = new Map<string, THREE.BufferGeometry>();
const cached = (k: string, f: () => THREE.BufferGeometry) => geoCache.get(k) ?? (geoCache.set(k, f()), geoCache.get(k)!);

/** Geometry of one part at one level (the texture baker reads LOD 0). */
export function heritageLampGeometry(part: HeritageLampPart, q: 0 | 1 | 2, twin: boolean): THREE.BufferGeometry {
  return cached(`${part}${q}${twin}`, () =>
    part === 'base' ? buildBase(q) : part === 'top' ? buildTop(q, twin) : part === 'glass' ? buildGlass(q, twin) : part === 'bulb' ? buildBulb(q, twin) : part === 'festive' ? buildFestive(q) : buildFestiveLeds(q)
  );
}

const PAINT = { farRoughness: 0.5, farMetalness: 0.05 };

// ---- night state -----------------------------------------------------------------------------------
// One switch for every post (the materials are shared). At night:
//   the LED module's face is a hot emissive source (its emitters far above the bloom threshold);
//   the lantern's own surfaces near a module are lit by it in the shader: a local point-light term
//     added to the emissive of hlamp_top (inverse-square falloff from HLAMP_LIGHTS, cut off at
//     0.4 m, no shadowing), so the lining, frame, glazing bars and brackets glow without a real
//     light per lantern;
//   the dust film on the panes scatters the lamp's light (emissive weighted by the film's opacity).
// The pool on the ground and on the walls is the game's light field, placed at HLAMP_LIGHTS.
const NIGHT = {
  glow: { value: new THREE.Vector4(0, 0, 0, 0) },
  lamps: { value: [new THREE.Vector3(...HLAMP_LIGHTS.hi), new THREE.Vector3(...HLAMP_LIGHTS.lo)] },
};
const WARM = new THREE.Color(HLAMP_LIGHTS.color);

/** adds the lamp's light on the lantern's own surfaces to a material of the hlamp_top set */
function addLampGlow(mat: THREE.MeshStandardMaterial) {
  if (mat.userData.hlampGlow) return mat;
  mat.userData.hlampGlow = true;
  const prev = mat.onBeforeCompile, prevKey = mat.customProgramCacheKey;
  mat.onBeforeCompile = (sh, r) => {
    prev.call(mat, sh, r);
    sh.uniforms.uHlGlow = NIGHT.glow;
    sh.uniforms.uHlLamp = NIGHT.lamps;
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vHlPos;\nvarying vec3 vHlNor;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvHlPos = position;\nvHlNor = normal;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform vec4 uHlGlow;\nuniform vec3 uHlLamp[2];\nvarying vec3 vHlPos;\nvarying vec3 vHlNor;')
      .replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
         if ( uHlGlow.a > 0.0 ) {
           vec3 hlN = normalize( vHlNor );
           for ( int i = 0; i < 2; i ++ ) {
             vec3 hlD = uHlLamp[ i ] - vHlPos;
             float hlR = length( hlD );
             float hlNdl = clamp( dot( hlN, hlD / max( hlR, 0.001 ) ) * 0.8 + 0.2, 0.0, 1.0 );
             float hlBelow = mix( 1.0, 0.45, smoothstep( -0.04, 0.03, vHlPos.y - uHlLamp[ i ].y ) );
             float hlFall = ( 1.0 - smoothstep( 0.2, 0.4, hlR ) ) / ( 1.0 + hlR * hlR * 90.0 );
             totalEmissiveRadiance += ( diffuseColor.rgb + 0.012 ) * uHlGlow.rgb * ( hlNdl * hlBelow * hlFall );
           }
         }`
      );
  };
  mat.customProgramCacheKey = () => prevKey.call(mat) + '-hlglow';
  return mat;
}

function makeGlass(): THREE.MeshStandardMaterial {
  const map = new THREE.TextureLoader().load('/textures/objects/hlamp_glass_a.webp');
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 4;
  // Clear panes. The map's alpha is the film of dust and the dirt along the beads; on top of that
  // the pane mirrors the scene's environment (the engine's map: no texture of our own) with a
  // Fresnel term, and that reflection is NOT thinned by the pane's transparency: the shader turns
  // "film + reflection over what is behind" into one blended colour and alpha.
  const m = new THREE.MeshStandardMaterial({ map, color: '#dfe9e4', transparent: true, depthWrite: false, side: THREE.DoubleSide, roughness: 0.045, metalness: 0, emissive: WARM, emissiveIntensity: 0, envMapIntensity: 1.25 });
  m.name = 'obj:hlamp:glass';
  m.onBeforeCompile = (sh) => {
    sh.fragmentShader = sh.fragmentShader.replace(
      '#include <opaque_fragment>',
      `{
         // (a lamp or the sun mirrored in a pane this smooth would overflow the frame buffer: cap it)
         vec3 gSpec = min( reflectedLight.directSpecular + reflectedLight.indirectSpecular, vec3( 24.0 ) );
         vec3 gBody = outgoingLight - gSpec;
         float gNv = saturate( dot( normal, normalize( vViewPosition ) ) );
         float gFres = 0.04 + 0.96 * pow( 1.0 - gNv, 5.0 );
         float gFilm = diffuseColor.a;
         float gA = 1.0 - ( 1.0 - gFilm ) * ( 1.0 - gFres );
         outgoingLight = ( gBody * gFilm + gSpec ) / max( gA, 0.001 );
         diffuseColor.a = gA;
       }
       #include <opaque_fragment>`
    );
  };
  m.customProgramCacheKey = () => 'hlamp-glass';
  return m;
}

function makeBulb(): THREE.MeshStandardMaterial {
  // off: a milky diffuser with the yellow emitters faintly showing; on: each emitter a hot spot
  const m = new THREE.MeshStandardMaterial({ color: '#e4e2d8', emissive: WARM, emissiveIntensity: 0, roughness: 0.32, metalness: 0 });
  m.name = 'obj:hlamp:bulb';
  m.defines = { USE_UV: '' };
  m.onBeforeCompile = (sh) => {
    sh.fragmentShader = sh.fragmentShader
      .replace(
        '#include <map_fragment>',
        `#include <map_fragment>
         vec2 ledC = fract( vUv * 6.0 ) - 0.5;
         float ledDot = exp( - dot( ledC, ledC ) * 34.0 ) * step( vUv.x, 1.0 );
         float ledEdge = step( 1.0, vUv.x );
         diffuseColor.rgb *= mix( vec3( 1.0 ), vec3( 0.98, 0.86, 0.42 ), ledDot * 0.55 ) * mix( 1.0, 0.5, ledEdge );`
      )
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance *= mix( 0.32 + 2.6 * ledDot, 0.55, ledEdge );');
  };
  m.customProgramCacheKey = () => 'hlamp-led';
  return m;
}

function materials() {
  if (!glassMat) {
    glassMat = makeGlass();
    bulbMat = makeBulb();
    ledMat = new THREE.MeshStandardMaterial({ color: '#d9d6c8', emissive: '#ffe2b0', emissiveIntensity: 0, roughness: 0.3, metalness: 0 });
    ledMat.name = 'obj:hlamp:festiveLeds';
  }
  return { glass: glassMat!, bulb: bulbMat!, led: ledMat! };
}
const topMat = (q: 0 | 1 | 2) => {
  const m = objectMaterial({ set: 'hlamp_top', finish: 'castpaint', level: q, ...PAINT });
  return q < 2 ? addLampGlow(m) : m;
};

function setLampNight(night: boolean) {
  const M = materials();
  NIGHT.glow.value.set(WARM.r * 2.4, WARM.g * 2.4, WARM.b * 2.4, night ? 1 : 0);
  M.glass.emissiveIntensity = night ? 0.3 : 0;
  M.bulb.emissiveIntensity = night ? 3.2 : 0;
  M.led.emissiveIntensity = night ? 2.6 : 0;
}

const festiveParts = (q: 0 | 1 | 2): Part[] => [
  { name: 'hlampFestive', geometry: heritageLampGeometry('festive', q, false), material: topMat(q) },
  { name: 'hlampFestiveLeds', geometry: heritageLampGeometry('festiveLeds', q, false), material: materials().led, castShadow: false },
];

export function buildHeritageLamp(o: HeritageLampOpts): HeritageLampObject {
  const M = materials();
  const lod = (q: 0 | 1 | 2) => {
    const parts: Part[] = [
      { name: 'hlampBase', geometry: heritageLampGeometry('base', q, o.twin), material: objectMaterial({ set: 'hlamp_base', finish: 'castpaint', level: q, ...PAINT }) },
      { name: 'hlampTop', geometry: heritageLampGeometry('top', q, o.twin), material: topMat(q) },
      { name: 'hlampBulb', geometry: heritageLampGeometry('bulb', q, o.twin), material: M.bulb, castShadow: false },
      { name: 'hlampGlass', geometry: heritageLampGeometry('glass', q, o.twin), material: M.glass, castShadow: false },
    ];
    if (o.festive) parts.push(...festiveParts(q));
    return new ObjectLod(parts);
  };
  return { lods: [lod(0), lod(1), lod(2)], lodDistances: [14, 45], glassMaterial: M.glass, setNight: setLampNight };
}

/**
 * The festive-light fixings on their own (same local frame as the post), for the posts that carry
 * them: place with the post's matrix. Parts: hlampFestive (rod, clamp, eyes, cables, drops, supply
 * box; hlamp_top textures) and hlampFestiveLeds (the emitters, lit by setNight).
 */
export function buildLampFestive(): DetailObject {
  const lod = (q: 0 | 1 | 2) => new ObjectLod(festiveParts(q));
  return { lods: [lod(0), lod(1), lod(2)], lodDistances: [14, 45], setNight: setLampNight };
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

// Exterior trim of the hero Prius: door handles in their scoops, door mirrors, cowl and wipers, antenna, the
// operator's roof sign, number plates, blank emblems, belt mouldings, sensors, reflectors, washer jets.
// The car maker's emblems are plain oval blanks and its model lettering is left off (see the sheets).
import * as THREE from 'three';
import { at, ellipse, frame, lathe, merge, mirrorX, move, rbox, rrect, slab, tube } from './kit';
import { ENDS, HANDLES, buildPanels, type PanelSet } from './panels';
import { cast, skinFrame, type Frame } from './place';
import { COL, ROW, priusSkin } from './skin';
import { ARCH_R, AXLE_F, AXLE_R, WHEEL_Y } from './spec';
import { SMesh, boundaryLoops, clamp, sstep, sweepProfile, type P2, type V3 } from './surf';
import type { HeroPart, MatKey, NodeKey } from './types';

export interface TrimOpts { plate: string; sign: 'TAXI' | 'HIRED' | 'BUSY'; lod?: number }

const tex = (w: number, h: number, draw: (c: CanvasRenderingContext2D) => void, srgb = true) => {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  draw(c.getContext('2d')!);
  const t = new THREE.CanvasTexture(c);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
};

/** Number plate face: white characters pressed out of a black plate (colour map and height map). */
function plateMaterial(text: string) {
  const W = 1040, H = 220;
  const draw = (c: CanvasRenderingContext2D, height: boolean) => {
    c.fillStyle = height ? '#000' : '#0c0c0d';
    c.fillRect(0, 0, W, H);
    c.lineWidth = 8;
    c.strokeStyle = height ? '#fff' : '#e9e9e6';
    c.beginPath();
    c.roundRect(12, 12, W - 24, H - 24, 14);
    c.stroke();
    c.fillStyle = height ? '#fff' : '#f4f4f1';
    // Singapore format: characters 70 mm high, 50 wide, 10 stroke (2 px per mm here)
    c.font = "700 172px 'Arial Narrow', 'Liberation Sans Narrow', 'Arial', sans-serif";
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillText(text, W / 2, H / 2 + 8, W - 90);
  };
  const map = tex(W, H, (c) => draw(c, false));
  const bump = tex(W, H, (c) => { c.filter = 'blur(2px)'; draw(c, true); }, false);
  return new THREE.MeshPhysicalMaterial({ map, bumpMap: bump, bumpScale: 1.6, roughness: 0.32, metalness: 0, clearcoat: 0.4, clearcoatRoughness: 0.2 });
}

/** The roof sign's faces, as the game draws them: LED word above, the fleet name below (two bands of 1024 x 96). */
function signMaterial(sign: string) {
  const W = 1024, H = 96;
  const map = tex(W, H * 2, (ctx) => {
    ctx.fillStyle = '#1f6ee8';
    ctx.fillRect(0, H, W, H);
    ctx.font = "700 62px 'Trebuchet MS', 'Arial', sans-serif";
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#ffffff';
    ctx.fillText('ComfortDelGro', W / 2, H + H / 2 + 3, 900);
    ctx.fillStyle = '#060708';
    ctx.fillRect(0, 0, W, H);
    // dot-matrix word: draw, then keep only a grid of dots
    const g = document.createElement('canvas');
    g.width = W; g.height = H;
    const gc = g.getContext('2d')!;
    gc.fillStyle = '#fff';
    gc.font = "900 84px 'Arial Narrow', 'Arial', sans-serif";
    gc.textAlign = 'center';
    gc.textBaseline = 'middle';
    gc.fillText(sign, W / 2, H / 2 + 5);
    const d = gc.getImageData(0, 0, W, H).data;
    const on = sign === 'TAXI' ? '#35ff62' : '#ff3a2e', off = sign === 'TAXI' ? '#06210c' : '#250806';
    for (let y = 4; y < H; y += 8) for (let x = 4; x < W; x += 8) {
      const lit = d[(y * W + x) * 4 + 3] > 120;
      ctx.fillStyle = lit ? on : off;
      ctx.beginPath();
      ctx.arc(x, y, lit ? 3.1 : 2.2, 0, Math.PI * 2);
      ctx.fill();
    }
  });
  return new THREE.MeshStandardMaterial({ map, emissiveMap: map, emissive: '#ffffff', emissiveIntensity: 0.55, roughness: 0.25 });
}

/** A turned part given from its centre outward and down (kit's lathe wants the profile the other way round to face out). */
const turned = (profile: P2[], seg = 32) => lathe(profile.slice().reverse(), seg);

/** The trim alone, on coarse panels (workshop preview). */
export function preview(): HeroPart[] {
  const set = buildPanels({ tol: 0.0008 });
  return buildTrim(set, set, { plate: 'SHD 3187M', sign: 'TAXI' });
}

export function buildTrim(fine: PanelSet, coarse: PanelSet, o: TrimOpts): HeroPart[] {
  const it = trimSteps(fine, coarse, o);
  for (;;) { const r = it.next(); if (r.done) return r.value; }
}
/** buildTrim in steps (the game builds the taxi a step per task, so no frame waits on all the trim). */
export function* trimSteps(fine: PanelSet, coarse: PanelSet, o: TrimOpts): Generator<string, HeroPart[]> {
  const net = priusSkin();
  const r = ROW, c = COL;
  const parts: HeroPart[] = [];
  const LR = (name: string, g: THREE.BufferGeometry, mat: MatKey | THREE.Material, node: NodeKey = 'body', extra: Partial<HeroPart> = {}) => {
    const nR = node.replace(/L$/, 'R') as NodeKey;
    parts.push({ name: name + '_L', geometry: g, mat, node, ...extra }, { name: name + '_R', geometry: mirrorX(g), mat, node: nR, ...extra });
  };
  const one = (name: string, g: THREE.BufferGeometry, mat: MatKey | THREE.Material, node: NodeKey = 'body', extra: Partial<HeroPart> = {}) => parts.push({ name, geometry: g, mat, node, ...extra });
  /** A point `d` off the skin at a frame (positive outward). */
  const lift = (f: { p: V3; n: V3 }, d: number): V3 => [f.p[0] + f.n[0] * d, f.p[1] + f.n[1] * d, f.p[2] + f.n[2] * d];
  const mix = (a: V3, b: V3, t: number): V3 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
  const xf = (m: THREE.Matrix4, p: V3): V3 => { const v = new THREE.Vector3(p[0], p[1], p[2]).applyMatrix4(m); return [v.x, v.y, v.z]; };
  const smooth = (g: THREE.BufferGeometry) => { g.computeVertexNormals(); return g; };
  /** The skin on (fractional) key row I at a given x, either side of the car (rows ahead of the screen and on the tail). */
  const rowAtX = (I: number, x: number): Frame => {
    const ax = Math.abs(x);
    let a = 0, b: number = c.CD;
    for (let i = 0; i < 24; i++) { const m = (a + b) / 2; if (net.at(I, m)[0] < ax) a = m; else b = m; }
    const f = skinFrame(I, (a + b) / 2);
    return x < 0 ? { ...f, p: [-f.p[0], f.p[1], f.p[2]], n: [-f.n[0], f.n[1], f.n[2]], t: [-f.t[0], f.t[1], f.t[2]], b: [-f.b[0], f.b[1], f.b[2]] } : f;
  };
  /** The belt (foot of the side glass) as the skin has it: [x, y] at a given z. */
  const beltPts: V3[] = [];
  for (let I = r.FK; I <= r.R3 + 1e-6; I += 0.02) beltPts.push(net.at(I, c.CB - 0.017));
  const beltAt = (z: number): P2 => {
    let k = 0;
    while (k < beltPts.length - 2 && beltPts[k + 1][2] > z) k++;
    const a = beltPts[k], b = beltPts[k + 1], t = clamp((z - a[2]) / (b[2] - a[2] || 1e-9));
    return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
  };

  yield 'trim';
  // ---------------- door handles: a dished scoop in the skin, a pull grip across it
  const rise = -HANDLES.slope; // the handles climb toward the tail
  for (const [key, node, hc] of [['handleF', 'doorFL', HANDLES.front], ['handleR', 'doorRL', HANDLES.rear]] as [string, NodeKey, P2][]) {
    {
      // the scoop fills panels.ts' lozenge hole in the door skin (108 x 36 mm half-axes, tilted with the handle
      // line): a dish drawn on the skin and pressed in, 22 mm deep behind the grip, its rim tucked under the skin
      const NA = 56, NR = 16, pos: number[] = [], idx: number[] = [];
      const c0 = cast('side', hc[0], hc[1]);
      pos.push(...lift(c0, -0.022));
      for (let j = 1; j <= NR; j++) {
        const rho = j === NR ? 1.014 : j / (NR - 1), d = j === NR ? 0.0005 : 0.022 * (1 - sstep(0.42, 1, rho));
        for (let i = 0; i < NA; i++) {
          const a = (i / NA) * Math.PI * 2, cs = Math.cos(a), sn = Math.sin(a);
          const sx = Math.sign(cs) * Math.abs(cs) ** 0.55 * 0.108 * rho, sy = Math.sign(sn) * Math.abs(sn) ** 0.7 * 0.036 * rho;
          pos.push(...lift(cast('side', hc[0] + sx, hc[1] + sy - sx * HANDLES.slope), -d));
        }
      }
      // angle runs from the nose side up over the top (seen from outside): wind the faces to look outward
      for (let i = 0; i < NA; i++) idx.push(0, 1 + ((i + 1) % NA), 1 + i);
      for (let j = 1; j < NR; j++) for (let i = 0; i < NA; i++) { const q = 1 + (j - 1) * NA + i, w = 1 + (j - 1) * NA + ((i + 1) % NA); idx.push(q, w, w + NA, q, w + NA, q + NA); }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      g.setIndex(idx);
      LR(key + '_scoop', smooth(g), 'paint', node);
    }
    const f = cast('side', hc[0], hc[1]);
    // local x toward the tail (along the handle line), y up, z out of the door
    const m = frame(f.p, f.n, [0, rise, -1]);
    // grip: a blade with a fat rounded section, thinner toward its front end, bowed out over the scoop
    const bar = rbox(0.196, 0.026, 0.017, 0.0075, 4);
    const pa = bar.getAttribute('position') as THREE.BufferAttribute;
    for (let i = 0; i < pa.count; i++) {
      const x = pa.getX(i) / 0.098; // -1 front .. 1 rear
      pa.setY(i, pa.getY(i) * (1 - 0.1 * x * x));
      pa.setZ(i, pa.getZ(i) * (1 - 0.16 * (x < 0 ? x * x : 0)) + 0.0035 - 0.004 * x * x);
    }
    bar.computeVertexNormals();
    LR(key + '_bar', at(bar, m), 'paint', node);
    // black pads where the grip meets the door, the lock sensor ridges and the request button on the front doors
    const pads = [at(move(rbox(0.02, 0.022, 0.012, 0.004, 2), -0.093, 0, -0.004), m.clone()), at(move(rbox(0.026, 0.024, 0.014, 0.004, 2), 0.094, 0, -0.004), m.clone())];
    LR(key + '_pads', merge(pads), 'blackSatin', node);
    if (key === 'handleF') {
      LR(key + '_button', at(move(rbox(0.011, 0.008, 0.003, 0.0012, 2), 0.07, 0.002, 0.0122), m.clone()), 'rubber', node, { maxLod: 0 });
      const ridges = [0.02, 0.028].map((x) => at(move(rbox(0.0012, 0.016, 0.0012, 0.0005, 1), x, 0, 0.0122), m.clone()));
      LR(key + '_sensor', merge(ridges), 'blackSatin', node, { maxLod: 0 });
    }
  }
  // key cylinder: driver's door only (right-hand side), in the door skin just behind the grip
  {
    const f = cast('side', HANDLES.front[0] - 0.122, HANDLES.front[1] + 0.122 * rise);
    const m = frame(f.p, f.n, [0, rise, -1]);
    const cap = at(turned([[0, 0.0022], [0.0052, 0.0022], [0.0066, 0.0012], [0.007, 0], [0.007, 0], [0.007, -0.004]], 20), m.clone());
    const slot = at(move(rbox(0.0012, 0.0062, 0.001, 0.0003, 1), 0, 0, 0.0024), m.clone());
    one('key_cylinder', mirrorX(cap), 'chrome', 'doorFR', { maxLod: 0 });
    one('key_slot', mirrorX(slot), 'steelDark', 'doorFR', { maxLod: 0 });
  }

  yield 'trim';
  // ---------------- door mirrors: a black sail panel in the front corner of the door glass, a stalk, the housing
  {
    const head: V3 = [0.97, 1.035, 0.78], yaw = 0.1;
    // sail panel on the door frame, from the door's front edge back along the belt
    {
      const zA = 1.03, zB = 0.765, A: P2 = [zA, beltAt(zA)[1] + 0.004], Bp: P2 = [zB, beltAt(zB)[1] + 0.004], Cp: P2 = [0.997, 1.0];
      const m = new SMesh(), n = 8, id: number[][] = [];
      for (let i = 0; i <= n; i++) {
        id.push([]);
        for (let j = 0; j <= n - i; j++) {
          const z = A[0] + ((Bp[0] - A[0]) * i + (Cp[0] - A[0]) * j) / n, y = A[1] + ((Bp[1] - A[1]) * i + (Cp[1] - A[1]) * j) / n;
          const f = cast('side', z, y);
          id[i].push(m.addV(lift(f, 0.0014), f.n, i / n, j / n));
        }
      }
      for (let i = 0; i < n; i++) for (let j = 0; j < n - i; j++) {
        m.tri(id[i][j], id[i + 1][j], id[i][j + 1]);
        if (j < n - i - 1) m.tri(id[i + 1][j], id[i + 1][j + 1], id[i][j + 1]);
      }
      LR('mirror_sail', m.toGeometry(), 'blackGloss', 'doorFL');
    }
    // housing: a rounded pod (local x outboard, y up, z forward), flat at the back for the glass, thinner toward the tip
    const sq = (v: number, e: number) => Math.sign(v) * Math.abs(v) ** e;
    const pod = (u: V3, grow = 1): V3 => {
      const tap = 1 - 0.16 * Math.max(0, u[0]);
      const z = u[2] >= 0 ? sq(u[2], 0.8) * 0.07 * (1 - 0.3 * Math.max(0, u[0])) : -Math.min(Math.abs(u[2]) ** 0.8 * 0.07, 0.034);
      return [sq(u[0], 0.62) * 0.11 * grow, (sq(u[1], 0.7) * 0.065 * tap + 0.004 * u[0]) * grow, (z - 0.018) * grow];
    };
    const M = new THREE.Matrix4().makeRotationY(yaw).setPosition(head[0], head[1], head[2]);
    const shell = (grow: number, keep: (u: V3) => boolean) => {
      const g = new THREE.SphereGeometry(1, 56, 36);
      const p = g.getAttribute('position') as THREE.BufferAttribute;
      const unit: V3[] = [];
      for (let i = 0; i < p.count; i++) { const u: V3 = [p.getX(i), p.getY(i), p.getZ(i)]; unit.push(u); const q = pod(u, grow); p.setXYZ(i, q[0], q[1], q[2]); }
      const src = g.index!.array, idx: number[] = [];
      for (let t = 0; t < src.length; t += 3) if (keep(unit[src[t]]) && keep(unit[src[t + 1]]) && keep(unit[src[t + 2]])) idx.push(src[t], src[t + 1], src[t + 2]);
      g.setIndex(idx);
      g.computeVertexNormals();
      return at(g, M.clone());
    };
    LR('mirror_cap', shell(1, () => true), 'paint', 'doorFL');
    LR('mirror_skirt', shell(1.014, (u) => u[1] < -0.4), 'blackSatin', 'doorFL');
    // stalk from the sail panel out to the underside of the housing, and its foot on the door
    const ff = cast('side', 0.835, 0.912);
    const foot = at(rbox(0.105, 0.046, 0.014, 0.006, 3), frame(lift(ff, 0.005), ff.n, [0, 0.12, -1]));
    const armPts: V3[] = [lift(ff, -0.004), lift(ff, 0.016), [0.86, 0.953, 0.822], [0.892, 0.972, 0.806], [0.925, 0.984, 0.792]];
    const arm = tube(armPts, 0.019, 14, false, 5);
    const ay = 0.945;
    arm.scale(1, 0.7, 1).translate(0, ay * 0.3, 0);
    LR('mirror_arm', merge([arm, foot]), 'blackSatin', 'doorFL');
    // glass: a plate set on the flat back in a black surround
    const back = (k: number): P2[] => {
      const pts: P2[] = [];
      for (let i = 0; i < 44; i++) { const a = (i / 44) * Math.PI * 2, q = pod([0.914 * k * Math.cos(a), 0.914 * k * Math.sin(a), -0.5]); pts.push([-q[0], q[1]]); }
      return pts.reverse();
    };
    const plate = (k: number, z0: number, depth: number) => at(slab(back(k), depth, 0.0006).rotateY(Math.PI).translate(0, 0, z0), M.clone());
    LR('mirror_surround', plate(0.95, -0.0505, 0.0026), 'blackSatin', 'doorFL');
    LR('mirror_glass', plate(0.86, -0.0525, 0.002), 'chrome', 'doorFL');
    // turn repeater: a slim light bar along the front of the black lower edge
    const rep: V3[] = [];
    for (let i = 0; i <= 14; i++) { const a = 2.15 - (1.95 * i) / 14, q = 0.866; rep.push(xf(M, pod([q * Math.cos(a), -0.5, q * Math.sin(a)], 1.02))); }
    LR('mirror_repeater', tube(rep, 0.0034, 8, false, 3), 'reflector', 'doorFL');
  }

  yield 'trim';
  // ---------------- belt mouldings along the door tops (black; the bright strip is left off on the taxi trim)
  for (const [name, node] of [['doorF_skin', 'doorFL'], ['doorR_skin', 'doorRL']] as [string, NodeKey][]) {
    const reg = fine.regions[name];
    if (!reg || reg.nt === 0) continue;
    const nearBelt = (p: V3) => { const w = beltAt(p[2]); return Math.abs(w[1] - p[1]) < 0.006 && Math.abs(w[0] - p[0]) < 0.006; };
    const loops = boundaryLoops(reg, (a, b) => nearBelt(a) && nearBelt(b));
    const prof: P2[] = [[-0.0015, 0.0002], [-0.0005, 0.0032], [0.003, 0.0048], [0.0075, 0.0044], [0.0105, 0.002], [0.0115, -0.002]];
    LR(name + '_belt', sweepProfile(reg, loops, prof).toGeometry(), 'blackSatin', node);
  }

  yield 'trim';
  // ---------------- cowl panel between the bonnet's rear edge and the foot of the screen, wipers parked on it
  const glassFoot = (J: number) => r.FK + 0.62 + 0.16 * sstep(c.CR, c.CD - 0.38, J);
  {
    const m = new SMesh();
    const N = 64, K = 28, JM = c.CD - 0.12;
    const rows: number[][] = [];
    for (let i = 0; i <= N; i++) {
      const J = (JM * i) / N, end = sstep(c.CD - 0.45, JM, J);
      const I0 = r.FK + 0.012 + 0.2 * end, I1 = glassFoot(J) + 0.012 - 0.24 * end;
      const row: number[] = [];
      for (let k = 0; k <= K; k++) {
        const s = k / K, I = I0 + (I1 - I0) * s, f = skinFrame(I, J);
        // a plate standing just proud of the skin, tucked under at the bonnet edge, with the air-intake ribs
        let h = -0.0015 + 0.0045 * sstep(0, 0.07, s) - 0.0024 * sstep(0.9, 1, s);
        const rib = sstep(0.22, 0.3, s) * (1 - sstep(0.62, 0.7, s)) * sstep(0.25, 0.5, J) * (1 - sstep(c.CR - 0.3, c.CR, J));
        h += 0.0011 * rib * (0.5 - 0.5 * Math.cos(((s - 0.26) / 0.4) * Math.PI * 2 * 5));
        h *= 1 - 0.8 * end;
        row.push(m.addV(lift(f, h), f.n, i / N, s));
      }
      rows.push(row);
    }
    for (let i = 0; i < N; i++) for (let k = 0; k < K; k++) m.quad(rows[i][k], rows[i + 1][k], rows[i + 1][k + 1], rows[i][k + 1]);
    const g = smooth(m.toGeometry());
    one('cowl', merge([g, mirrorX(g)]), 'blackGrain');
  }
  {
    // tandem wipers of a right-hand-drive car: the driver's long blade pivots near the centre and parks pointing
    // to the driver's side; the passenger's pivots at the far left and parks pointing to the centre
    const wiper = (name: string, pivotX: number, tipX: number, node: NodeKey) => {
      // the blade lies on the glass just above its foot
      const base = (x: number) => rowAtX(r.FK + 0.7 + 0.1 * sstep(0.5, 0.72, Math.abs(x)), x);
      const pf = rowAtX(r.FK + 0.3, pivotX), pivot = lift(pf, 0.003);
      const n = 14, endX = pivotX + (tipX - pivotX) * 0.06;
      const xs = Array.from({ length: n + 1 }, (_, i) => tipX + ((endX - tipX) * i) / n);
      // blade: rubber edge on the glass, a flat spoilered carrier above it
      const rubber = tube(xs.map((x) => lift(base(x), 0.004)), 0.0032, 5, false, 2);
      const carrier = tube(xs.map((x) => lift(base(x), 0.0125)), 0.0068, 8, false, 2);
      const ends = [xs[0], xs[n]].map((x) => { const f = base(x); return at(rbox(0.012, 0.012, 0.014, 0.003, 2), frame(lift(f, 0.01), f.n, [1, 0, 0])); });
      const mid = (tipX + endX) / 2, mf = base(mid), mp = lift(mf, 0.021);
      const adaptor = at(rbox(0.042, 0.018, 0.016, 0.004, 2), frame(lift(mf, 0.017), mf.n, [1, 0, 0]));
      // arm from the pivot to the blade's middle: pressed steel strap, the spring under it, the pivot cap
      const a0 = lift(pf, 0.02), a1 = lift({ p: mix(pivot, mp, 0.36), n: pf.n }, 0.022), a2 = lift({ p: mix(pivot, mp, 0.75), n: mf.n }, 0.01);
      const armPts: V3[] = [a0, a1, a2, mp];
      const arm = tube(armPts, 0.0056, 8, false, 8);
      const spring = tube(Array.from({ length: 60 }, (_, i) => { const t = i / 59, a = t * Math.PI * 2 * 9, q = mix(a0, a1, 0.14 + 0.6 * t); return [q[0] + Math.cos(a) * 0.0034 * pf.n[0], q[1] - 0.008 + Math.sin(a) * 0.0034, q[2] + Math.cos(a) * 0.0034] as V3; }), 0.0008, 4, false, 2);
      const cap = at(turned([[0, 0.024], [0.009, 0.023], [0.0135, 0.018], [0.0145, 0.004], [0.0145, 0.004], [0.017, 0], [0.017, 0], [0.017, -0.006]], 18), frame(pivot, pf.n, [1, 0, 0]));
      one(name + '_blade', rubber, 'rubber', node);
      one(name + '_arm', merge([carrier, ...ends, adaptor, arm, cap]), 'blackSatin', node);
      one(name + '_spring', spring, 'zinc', node, { maxLod: 0 });
    };
    wiper('wiperR', 0.05, -0.57, 'wiperR');
    wiper('wiperL', 0.66, 0.1, 'wiperL');
    // washer jets on the bonnet near its rear edge
    const jets = [-0.3, 0.3].map((x) => { const f = cast('top', Math.abs(x), 1.405); const p = lift(f, 0.002); return at(rbox(0.022, 0.014, 0.006, 0.0025, 2), frame([Math.sign(x) * p[0], p[1], p[2]], [Math.sign(x) * f.n[0], f.n[1], f.n[2]], [1, 0, 0])); });
    one('washer_jets', merge(jets), 'blackSatin', 'bonnet', { maxLod: 1 });
  }

  yield 'trim';
  // ---------------- roof: shark-fin antenna, taxi sign with its lit faces, feet and cable grommet
  {
    const zF = -0.98, zR = -1.16, H = 0.07;
    const z0 = -0.94, dz = 0.02, roof = Array.from({ length: 14 }, (_, i) => cast('top', 0, z0 - i * dz).p[1]);
    const roofY = (z: number) => { const k = clamp((z0 - z) / dz, 0, 12.999), i = Math.floor(k); return roof[i] + (roof[i + 1] - roof[i]) * (k - i); };
    const pos: number[] = [], idx: number[] = [];
    const ring = 28, lv = 14;
    for (let k = 0; k <= lv; k++) {
      const h = k / lv;
      // leading edge raked back, trailing edge nearly upright; a fat foot thinning to a blade
      const zf = zF - 0.118 * h ** 1.25, zr = zR + 0.014 * h, zc = (zf + zr) / 2, L = (zf - zr) / 2;
      const w = 0.031 * (0.07 + 0.93 * (1 - h) ** 2.1);
      for (let i = 0; i < ring; i++) {
        const a = (i / ring) * Math.PI * 2, cz = Math.cos(a), z = zc + L * cz;
        pos.push(w * Math.sin(a) * (1 - 0.4 * Math.max(0, cz)), roofY(z) - 0.003 + H * (1 - (1 - h) ** 1.25), z);
      }
    }
    for (let k = 0; k < lv; k++) for (let i = 0; i < ring; i++) { const a = k * ring + i, b = k * ring + ((i + 1) % ring); idx.push(a, b, b + ring, a, b + ring, a + ring); }
    const top = lv * ring, cv = pos.length / 3;
    pos.push(0, roofY(zR - 0.04) + H - 0.003, (zF - 0.118 + zR + 0.014) / 2);
    for (let i = 0; i < ring; i++) idx.push(cv, top + i, top + ((i + 1) % ring));
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setIndex(idx);
    one('sharkfin', smooth(g), 'paint');
  }
  {
    // the sign stands square on the roof: local x across the car, y along the roof's normal, z forward along the roof
    const f0 = cast('top', 0, 0.22);
    const X = new THREE.Vector3(1, 0, 0), Y = new THREE.Vector3(0, f0.n[1], f0.n[2]).normalize(), Z = new THREE.Vector3().crossVectors(X, Y);
    const M = new THREE.Matrix4().makeBasis(X, Y, Z).setPosition(f0.p[0], f0.p[1], f0.p[2]);
    const BW = 0.5, BH = 0.095, BD = 0.19, yb = 0.026, yc = yb + BH / 2, narrow = 0.28;
    const body = rbox(BW, BH, BD, 0.016, 5);
    const p = body.getAttribute('position') as THREE.BufferAttribute;
    for (let i = 0; i < p.count; i++) {
      const k = (p.getY(i) / (BH / 2) + 1) / 2; // 0 bottom .. 1 top: narrower toward the top
      p.setX(i, p.getX(i) * (1 - 0.08 * k));
      p.setZ(i, p.getZ(i) * (1 - narrow * k));
    }
    body.computeVertexNormals();
    one('sign_body', at(body.translate(0, yc, 0), M.clone()), 'paint', 'body');
    one('sign_base', at(rbox(BW - 0.03, 0.018, BD - 0.02, 0.006, 2).translate(0, 0.019, 0), M.clone()), 'blackSatin', 'body');
    const signMat = signMaterial(o.sign);
    const tilt = Math.atan((narrow * BD) / 2 / BH), fh = 0.0347, fw = 0.37;
    const band = (top: boolean) => {
      const g = new THREE.PlaneGeometry(fw, fh);
      const uv = g.getAttribute('uv') as THREE.BufferAttribute;
      for (let i = 0; i < 4; i++) uv.setY(i, (top ? 0.5 : 0) + uv.getY(i) * 0.5);
      const y = (top ? 0.5 : -0.5) * fh, k = (y / (BH / 2) + 1) / 2;
      return g.rotateX(-tilt).translate(0, yc + y, (BD / 2) * (1 - narrow * k) + 0.0012);
    };
    const front = merge([band(true), band(false)]);
    one('sign_faces', at(merge([front, front.clone().rotateY(Math.PI)]), M.clone()), signMat, 'body');
    // four rubber feet standing on the roof, and the cable through its grommet behind the sign
    const onRoof = (lx: number, lz: number) => { const q = xf(M, [Math.abs(lx), 0, lz]); const f = cast('top', q[0], q[2]); const s = Math.sign(lx) || 1; return { p: [s * f.p[0], f.p[1], f.p[2]] as V3, n: [s * f.n[0], f.n[1], f.n[2]] as V3 }; };
    const feet = [-0.19, 0.19].flatMap((x) => [-0.062, 0.062].map((z) => { const f = onRoof(x, z); return at(rbox(0.06, 0.034, 0.016, 0.005, 2), frame(lift(f, 0.007), f.n, [1, 0, 0])); }));
    one('sign_feet', merge(feet), 'rubber');
    const gf = onRoof(0.06, -0.135);
    const grommet = at(turned([[0.004, 0.006], [0.009, 0.005], [0.012, 0.0015], [0.0125, 0], [0.0125, 0], [0.0125, -0.002]], 16), frame(gf.p, gf.n, [1, 0, 0]));
    const cable = tube([lift(gf, 0.002), lift(gf, 0.018), xf(M, [0.06, 0.024, -0.112]), xf(M, [0.06, 0.02, -0.08])], 0.003, 6);
    one('sign_cable', merge([grommet, cable]), 'rubber', 'body', { maxLod: 0 });
  }

  yield 'trim';
  // ---------------- number plates in their frames, each on a plinth that takes up the curve of the bumper
  {
    const pm = plateMaterial(o.plate);
    const plate = (name: string, y: number, zSurf: number, dir: 1 | -1, node: NodeKey, plinth: number, w: number, h: number) => {
      const face = new THREE.PlaneGeometry(w, h);
      const back = rbox(w + 0.006, h + 0.006, 0.004, 0.0015, 1);
      const frameG = slab(rrect(w + 0.02, h + 0.02, 0.008), 0.009, 0.002, [rrect(w - 0.008, h - 0.008, 0.004).reverse()]);
      const M = new THREE.Matrix4();
      if (dir < 0) M.makeRotationY(Math.PI);
      M.setPosition(0, y, zSurf);
      one(name + '_face', at(move(face, 0, 0, 0.0052), M.clone()), pm, node);
      one(name + '_back', at(merge([move(back, 0, 0, 0.003), move(rbox(w - 0.02, h - 0.012, plinth, 0.003, 1), 0, 0, 0.002 - plinth / 2)]), M.clone()), 'blackSatin', node);
      one(name + '_frame', at(frameG, M.clone()), 'blackSatin', node);
      const screws = [-0.2, 0.2].map((x) => at(turned([[0, 0.0016], [0.004, 0.0012], [0.0052, 0]], 10).translate(x, 0.0, 0.0054), M.clone()));
      one(name + '_screws', merge(screws), 'zinc', node, { maxLod: 0 });
    };
    const pf = ENDS.plateF, pr = ENDS.plateR;
    plate('plateF', pf.y, cast('front', 0, pf.y).p[2] + 0.006, 1, 'body', 0.03, pf.w, pf.h);
    plate('plateR', pr.y, cast('rear', 0, pr.y).p[2] - 0.003, -1, 'tailgate', 0.016, pr.w, pr.h);
  }

  yield 'trim';
  // ---------------- blank oval emblems (the maker's mark is not reproduced), nose and tailgate
  for (const [name, view, pos, w, h, node] of [['emblemF', 'front', ENDS.emblemF, 0.118, 0.078, 'body'], ['emblemR', 'rear', ENDS.emblemR, 0.104, 0.07, 'tailgate']] as [string, 'front' | 'rear', P2, number, number, NodeKey][]) {
    const f = cast(view, pos[0], pos[1]);
    const m = frame(lift(f, -0.0008), [0, f.n[1], f.n[2]], view === 'front' ? [1, 0, 0] : [-1, 0, 0]);
    const ring = slab(ellipse(w / 2, h / 2, 48), 0.006, 0.0022, [ellipse(w / 2 - 0.007, h / 2 - 0.007, 48).reverse()]);
    const faceG = slab(ellipse(w / 2 - 0.0065, h / 2 - 0.0065, 48), 0.0035, 0.001);
    one(name + '_ring', at(ring, m.clone()), 'chrome', node);
    one(name + '_face', at(faceG, m.clone()), 'satinMetal', node);
  }

  yield 'trim';
  // ---------------- tail: garnish strip, spoiler lip, high-mount stop lamp, rear wiper, sensors, reflectors
  {
    // chrome garnish across the tailgate under the plate
    const gp: V3[] = [];
    for (let i = 0; i <= 14; i++) gp.push(lift(cast('rear', 0.506 * (1 - i / 14), 0.655), 0.0025));
    const strip = tube(gp, 0.014, 12, false, 3);
    const zs = gp[14][2];
    strip.scale(1, 1, 0.32).translate(0, 0, zs * 0.68);
    LR('tailgate_strip', strip, 'chrome', 'tailgate');
    // the spoiler's edge: a fine bead along the crease of row R4
    const lp: V3[] = [];
    for (let i = 0; i <= 20; i++) { const J = (c.CR + 0.5) * (1 - i / 20), a = skinFrame(r.R4 - 0.03, J), b = skinFrame(r.R4 + 0.03, J); lp.push(lift({ p: net.at(r.R4, J), n: [(a.n[0] + b.n[0]) / 2, (a.n[1] + b.n[1]) / 2, (a.n[2] + b.n[2]) / 2] }, -0.0022)); }
    LR('spoiler_lip', tube(lp, 0.003, 8, false, 3), 'paint', 'tailgate');
    // high-mount stop lamp: a red bar in the undercut below the spoiler edge, at the centre
    const hp: V3[] = [];
    for (let i = 0; i <= 8; i++) hp.push(lift(skinFrame(r.R4 + 0.42, 0.62 * (1 - i / 8)), 0.0008));
    LR('hmsl', tube(hp, 0.0052, 8, false, 2), 'emitRed', 'tailgate');
    // rear wiper: pivot at the centre under the foot of the backlight, the blade parked along the foot
    {
      const pf = skinFrame(r.R3 - 0.05, 0), pivot = lift(pf, 0.001);
      const base = (x: number) => rowAtX(r.R3 - 0.2, x);
      const xs = Array.from({ length: 9 }, (_, i) => 0.05 + (0.29 * i) / 8);
      const rubber = tube(xs.map((x) => lift(base(x), 0.004)), 0.003, 5, false, 2);
      const carrier = tube(xs.map((x) => lift(base(x), 0.011)), 0.006, 8, false, 2);
      const mf = base(0.195), mp = lift(mf, 0.018);
      const adaptor = at(rbox(0.036, 0.016, 0.014, 0.004, 2), frame(lift(mf, 0.015), mf.n, [1, 0, 0]));
      const arm = tube([lift(pf, 0.02), lift({ p: mix(pivot, mp, 0.4), n: pf.n }, 0.02), lift({ p: mix(pivot, mp, 0.8), n: mf.n }, 0.006), mp], 0.0055, 8, false, 8);
      const cap = at(turned([[0, 0.024], [0.01, 0.023], [0.015, 0.018], [0.0165, 0.004], [0.0165, 0.004], [0.02, 0], [0.02, 0], [0.02, -0.006]], 18), frame(pivot, pf.n, [1, 0, 0]));
      one('wiperRear_blade', rubber, 'rubber', 'tailgate');
      one('wiperRear_arm', merge([carrier, adaptor, arm, cap]), 'blackSatin', 'tailgate');
    }
    // parking sensors in the rear bumper (four), reflex reflectors low at its corners
    const sensors = [0.3, 0.66].map((x) => { const f = cast('rear', x, 0.535); return at(turned([[0, 0.0012], [0.0075, 0.0012], [0.0092, 0.0004], [0.0096, 0], [0.0096, 0], [0.011, -0.0012]], 20), frame(lift(f, 0.0004), f.n, [-1, 0, 0])); });
    LR('park_sensors', merge(sensors), 'paint', 'body', { maxLod: 1 });
    const seams = [0.3, 0.66].map((x) => { const f = cast('rear', x, 0.535); return at(turned([[0.0092, 0.0005], [0.0114, 0.0005]], 24), frame(f.p, f.n, [-1, 0, 0])); });
    LR('park_sensor_seams', merge(seams), 'rubber', 'body', { maxLod: 0 });
    const rf = cast('rear', 0.6, 0.456);
    LR('reflex', at(rbox(0.1, 0.022, 0.004, 0.0015, 1), frame(lift(rf, 0.0008), rf.n, [-1, 0, 0])), 'lensRed', 'body', { transparent: false });
  }

  yield 'trim';
  // ---------------- tow-eye covers: front bumper (right of the plate), rear bumper (left)
  {
    const cover = (f: Frame, tx: V3) => at(turned([[0, 0.0012], [0.019, 0.0012], [0.0205, 0.0006], [0.021, 0], [0.021, 0], [0.0222, -0.0012]], 28), frame(lift(f, 0.0003), f.n, tx));
    const seam = (f: Frame, tx: V3) => at(turned([[0.0208, 0.0004], [0.0226, 0.0004]], 28), frame(f.p, f.n, tx));
    const tf = cast('front', 0.4, 0.45), tr = cast('rear', 0.43, 0.47);
    one('towCover_F', mirrorX(cover(tf, [1, 0, 0])), 'paint', 'body', { maxLod: 1 });
    one('towCover_R', cover(tr, [-1, 0, 0]), 'paint', 'body', { maxLod: 1 });
    one('towCover_seams', merge([mirrorX(seam(tf, [1, 0, 0])), seam(tr, [-1, 0, 0])]), 'rubber', 'body', { maxLod: 0 });
  }

  yield 'trim';
  // ---------------- mud flaps hanging from the rear edge of each wheel arch
  for (const front of [true, false]) {
    const zc = front ? AXLE_F : AXLE_R, s = front ? 1 : -1, R = ARCH_R - 0.007;
    // arch angle from the horizontal pointing away from the middle of the car
    const [a0, a1, yEnd] = front ? [188, 196, 0.16] : [3, -6, 0.236];
    const mid: P2[] = [];
    for (let i = 0; i <= 8; i++) { const a = ((a0 + ((a1 - a0) * i) / 8) * Math.PI) / 180; mid.push([zc + s * R * Math.cos(a), WHEEL_Y + R * Math.sin(a)]); }
    const e = mid[mid.length - 1];
    mid.push([e[0] - 0.002, (e[1] + yEnd) / 2], [e[0] - 0.005, yEnd]);
    // outline in (-z, y): the centre line thickened to 5 mm
    const side = (d: number) => mid.map((q, i) => { const a = mid[Math.max(0, i - 1)], b = mid[Math.min(mid.length - 1, i + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [-(q[0] - ((b[1] - a[1]) / l) * d), q[1] + ((b[0] - a[0]) / l) * d] as P2; });
    let pts = [...side(0.0025), ...side(-0.0025).reverse()];
    let area = 0;
    for (let i = 0; i < pts.length; i++) { const a = pts[i], b = pts[(i + 1) % pts.length]; area += a[0] * b[1] - b[0] * a[1]; }
    if (area < 0) pts = pts.reverse();
    LR(front ? 'mudflap_F' : 'mudflap_R', slab(pts, 0.115, 0.0008).rotateY(Math.PI / 2).translate(0.75, 0, 0), 'rubber', 'body', { maxLod: 1 });
  }
  void coarse;
  return parts;
}

// Exterior trim of the hero Prius: door handles in their scoops, door mirrors, cowl and wipers, antenna, the
// operator's roof sign, number plates, blank emblems, belt mouldings, sensors, reflectors, washer jets.
// The car maker's emblems are plain oval blanks and its model lettering is left off (see the sheets).
import * as THREE from 'three';
import { priusBody } from './bodyOld';
import { at, ellipse, frame, lathe, merge, mirrorX, move, rbox, rrect, slab, tube, v3 } from './kit';
import { pocket } from './lamps';
import { GAP, HANDLES, HEM_R, type PanelSet } from './panels';
import { SMesh, boundaryLoops, len, sub, sweepProfile, type P2, type V3 } from './surf';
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

/** The roof sign's faces, as the game draws them: LED word above, the fleet name below. */
function signMaterial(sign: string) {
  const map = tex(1024, 288, (ctx) => {
    ctx.fillStyle = '#1f6ee8';
    ctx.fillRect(0, 144, 1024, 144);
    ctx.font = "700 80px 'Trebuchet MS', 'Arial', sans-serif";
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#ffffff';
    ctx.fillText('ComfortDelGro', 512, 220, 940);
    ctx.fillStyle = '#060708';
    ctx.fillRect(0, 0, 1024, 144);
    // dot-matrix word: draw, then keep only a grid of dots
    const g = document.createElement('canvas');
    g.width = 1024; g.height = 144;
    const gc = g.getContext('2d')!;
    gc.fillStyle = '#fff';
    gc.font = "900 112px 'Arial Narrow', 'Arial', sans-serif";
    gc.textAlign = 'center';
    gc.textBaseline = 'middle';
    gc.fillText(sign, 512, 76);
    const d = gc.getImageData(0, 0, 1024, 144).data;
    const on = sign === 'TAXI' ? '#35ff62' : '#ff3a2e', off = sign === 'TAXI' ? '#06210c' : '#250806';
    for (let y = 6; y < 144; y += 8) for (let x = 4; x < 1024; x += 8) {
      const lit = d[(y * 1024 + x) * 4 + 3] > 120;
      ctx.fillStyle = lit ? on : off;
      ctx.beginPath();
      ctx.arc(x, y, lit ? 3.1 : 2.2, 0, Math.PI * 2);
      ctx.fill();
    }
  });
  return new THREE.MeshStandardMaterial({ map, emissiveMap: map, emissive: '#ffffff', emissiveIntensity: 0.55, roughness: 0.25 });
}

export function buildTrim(fine: PanelSet, coarse: PanelSet, o: TrimOpts): HeroPart[] {
  const B = priusBody();
  const S = (z: number) => B.plan.aZ(z), F = (x: number) => B.plan.aXF(x), R = (x: number) => B.plan.aXR(x);
  const parts: HeroPart[] = [];
  const LR = (name: string, g: THREE.BufferGeometry, mat: MatKey | THREE.Material, node: NodeKey = 'body', extra: Partial<HeroPart> = {}) => {
    const nR = node.replace(/L$/, 'R') as NodeKey;
    parts.push({ name: name + '_L', geometry: g, mat, node, ...extra }, { name: name + '_R', geometry: mirrorX(g), mat, node: nR, ...extra });
  };
  const one = (name: string, g: THREE.BufferGeometry, mat: MatKey | THREE.Material, node: NodeKey = 'body', extra: Partial<HeroPart> = {}) => parts.push({ name, geometry: g, mat, node, ...extra });
  const onTub = (a: number, y: number, lift = 0) => { const f = B.tubAt(a, y); return { ...f, p: [f.p[0] + f.n[0] * lift, f.p[1] + f.n[1] * lift, f.p[2] + f.n[2] * lift] as V3 }; };

  // ---------------- door handles: a dished scoop in the skin, a pull bar across it
  for (const [key, node, c] of [['handleF', 'doorFL', HANDLES.front], ['handleR', 'doorRL', HANDLES.rear]] as [string, NodeKey, P2][]) {
    const sc = fine.regions[key + '_scoop'];
    const dish = pocket(sc, 0, 0.019, 0.03);
    LR(key + '_scoop', dish.toGeometry(), 'paint', node);
    const f = onTub(S(c[0]), c[1]);
    // local x toward the tail (tilted with the handle line), y up, z out of the door
    const t: V3 = [f.t[0], f.t[1] - HANDLES.slope, f.t[2]];
    const m = frame(f.p, f.n, t);
    // bar: a blade with a fat rounded section, thinner toward its front end
    const bar = rbox(0.196, 0.026, 0.017, 0.0075, 4);
    const pa = bar.getAttribute('position') as THREE.BufferAttribute;
    for (let i = 0; i < pa.count; i++) {
      const x = pa.getX(i) / 0.098; // -1 front .. 1 rear
      pa.setY(i, pa.getY(i) * (1 - 0.1 * x * x));
      pa.setZ(i, pa.getZ(i) * (1 - 0.16 * (x < 0 ? x * x : 0)) + 0.0035 - 0.004 * x * x);
    }
    bar.computeVertexNormals();
    LR(key + '_bar', at(bar, m), 'paint', node);
    // black pads where the bar meets the door, the lock sensor ridges and the request button on the front doors
    const pads = [at(move(rbox(0.02, 0.022, 0.012, 0.004, 2), -0.093, 0, -0.004), m.clone()), at(move(rbox(0.026, 0.024, 0.014, 0.004, 2), 0.094, 0, -0.004), m.clone())];
    LR(key + '_pads', merge(pads), 'blackSatin', node);
    if (key === 'handleF') {
      LR(key + '_button', at(move(rbox(0.011, 0.008, 0.003, 0.0012, 2), 0.07, 0.002, 0.0122), m.clone()), 'rubber', node, { maxLod: 0 });
      const ridges = [0.02, 0.028].map((x) => at(move(rbox(0.0012, 0.016, 0.0012, 0.0005, 1), x, 0, 0.0122), m.clone()));
      LR(key + '_sensor', merge(ridges), 'blackSatin', node, { maxLod: 0 });
    }
  }
  // key cylinder: driver's door only (right-hand side), in the fixed cap behind the bar
  {
    const f = onTub(S(HANDLES.front[0] - 0.118), HANDLES.front[1] + 0.118 * HANDLES.slope);
    const m = frame(f.p, f.n, f.t);
    const cap = at(lathe([[0, 0.0022], [0.0052, 0.0022], [0.0066, 0.0012], [0.007, 0], [0.007, 0], [0.007, -0.004]], 20), m.clone());
    const slot = at(move(rbox(0.0012, 0.0062, 0.001, 0.0003, 1), 0, 0, 0.0024), m.clone());
    one('key_cylinder', mirrorX(cap), 'chrome', 'doorFR', { maxLod: 0 });
    one('key_slot', mirrorX(slot), 'steelDark', 'doorFR', { maxLod: 0 });
  }

  // ---------------- door mirrors (on the doors, just behind the A-pillar foot)
  {
    const foot: V3 = [0.832, 0.94, 0.835], head: V3 = [0.985, 1.005, 0.8];
    // housing: a rounded pod, flat at the back for the glass, thinning toward the tip
    const g = new THREE.SphereGeometry(1, 48, 32);
    const p = g.getAttribute('position') as THREE.BufferAttribute;
    for (let i = 0; i < p.count; i++) {
      let x = p.getX(i), y = p.getY(i), z = p.getZ(i);
      const sq = (v: number, e: number) => Math.sign(v) * Math.abs(v) ** e;
      x = sq(x, 0.62); y = sq(y, 0.7); z = sq(z, 0.8);
      // z < 0 is the back (glass side): flatten it
      if (z < -0.42) z = -0.42 - (z + 0.42) * 0.12;
      const taper = 1 - 0.18 * Math.max(0, x);
      p.setXYZ(i, x * 0.108, y * 0.064 * taper + 0.006 * x, z * 0.062 * taper + 0.012);
    }
    g.computeVertexNormals();
    g.rotateY(-0.12);
    g.translate(head[0], head[1], head[2]);
    LR('mirror_cap', g, 'paint', 'doorFL');
    // black lower shell and the arm down to the door
    const arm = tube([[foot[0] - 0.01, foot[1] - 0.01, foot[2]], [foot[0] + 0.03, foot[1] + 0.012, foot[2] - 0.004], [head[0] - 0.07, head[1] - 0.045, head[2] + 0.004], [head[0] - 0.02, head[1] - 0.05, head[2] + 0.006]], 0.021, 12);
    arm.scale(1, 0.72, 1).translate(0, foot[1] * 0.28, 0);
    const base = move(rbox(0.05, 0.03, 0.12, 0.012, 3), foot[0] - 0.004, foot[1] - 0.004, foot[2] - 0.01);
    LR('mirror_arm', merge([arm, base]), 'blackSatin', 'doorFL');
    // glass: a slightly convex plate set into the back, with a black surround
    const glass = slab(ellipse(0.088, 0.05, 40).map(([x, y]) => [Math.sign(x) * Math.abs(x / 0.088) ** 0.75 * 0.088, Math.sign(y) * Math.abs(y / 0.05) ** 0.8 * 0.05] as P2), 0.002, 0.0006);
    glass.rotateY(Math.PI).rotateY(-0.12).translate(head[0] - 0.004, head[1] + 0.001, head[2] - 0.0135);
    LR('mirror_glass', glass, 'chrome', 'doorFL');
    const surround = slab(ellipse(0.096, 0.057, 40).map(([x, y]) => [Math.sign(x) * Math.abs(x / 0.096) ** 0.75 * 0.096, Math.sign(y) * Math.abs(y / 0.057) ** 0.8 * 0.057] as P2), 0.004, 0.001);
    surround.rotateY(Math.PI).rotateY(-0.12).translate(head[0] - 0.004, head[1] + 0.001, head[2] - 0.0105);
    LR('mirror_surround', surround, 'blackSatin', 'doorFL');
    // turn repeater: an amber light bar across the front edge of the cap
    const rep = tube([[head[0] - 0.02, head[1] - 0.008, head[2] + 0.07], [head[0] + 0.045, head[1] - 0.006, head[2] + 0.062], [head[0] + 0.092, head[1] - 0.004, head[2] + 0.03]], 0.0042, 8);
    LR('mirror_repeater', rep, 'lensAmber', 'doorFL', { transparent: true });
  }

  // ---------------- belt mouldings along the door tops, and the bright strip is left off (taxi trim)
  for (const [name, node] of [['doorF_skin', 'doorFL'], ['doorR_skin', 'doorRL']] as [string, NodeKey][]) {
    const r = fine.regions[name];
    const nearBelt = (p: V3) => { const w = B.wAtZ(p[2]); return Math.abs(w[1] - p[1]) < 0.006 && Math.abs(w[0] - p[0]) < 0.006; };
    const loops = boundaryLoops(r, (a, b) => nearBelt(a) && nearBelt(b));
    const prof: P2[] = [[-0.0015, 0.0002], [-0.0005, 0.0032], [0.003, 0.0048], [0.0075, 0.0044], [0.0105, 0.002], [0.0115, -0.002]];
    LR(name + '_belt', sweepProfile(r, loops, prof).toGeometry(), 'blackSatin', node);
  }

  // ---------------- cowl panel between the bonnet's rear edge and the screen, wipers parked on it
  {
    const m = new SMesh();
    const N = 40;
    const rows: number[][] = [];
    for (let i = 0; i <= N; i++) {
      const t = i / N;
      const a = B.bonnet.fn(1, t), c = B.canopy.fn(0.004, Math.min(0.5, t * 0.5));
      const sec: V3[] = [[a[0], a[1] - 0.012, a[2] + 0.02], [a[0], a[1] - 0.026, a[2] - 0.004], [(a[0] + c[0]) / 2, Math.min(a[1], c[1]) - 0.03, (a[2] + c[2]) / 2 + 0.01], [c[0], c[1] - 0.012, c[2] + 0.012], [c[0], c[1] + 0.001, c[2] - 0.004]];
      rows.push(sec.map((p, k) => m.addV(p, [0, 1, 0], t, k / 4)));
    }
    for (let i = 0; i < N; i++) for (let k = 0; k < 4; k++) m.quad(rows[i][k], rows[i][k + 1], rows[i + 1][k + 1], rows[i + 1][k]);
    const g = merge([m.toGeometry(), mirrorX(m.toGeometry())]);
    g.computeVertexNormals();
    one('cowl', g, 'blackGrain');
  }
  {
    // tandem wipers of a right-hand-drive car: the driver's long blade pivots near the centre and parks pointing
    // to the driver's side; the passenger's pivots at the far left and parks pointing to the centre
    const wiper = (name: string, pivotX: number, tipX: number, node: NodeKey) => {
      const base = (x: number): V3 => { const t = Math.abs(x) / 0.78; const p = B.canopy.fn(0.022 + 0.006 * (1 - t), Math.min(0.5, t * 0.5)); return [Math.sign(x) * p[0], p[1], p[2]]; };
      const nrmAt = (x: number): V3 => { const t = Math.abs(x) / 0.78; const n = B.canopy.normal(0.022, Math.min(0.5, t * 0.5)); return [Math.sign(x) * n[0], n[1], n[2]]; };
      const pb = B.bonnet.fn(1, Math.abs(pivotX) / 0.765);
      const pivot: V3 = [pivotX, pb[1] - 0.012, pb[2] - 0.012];
      const L = Math.abs(tipX - pivotX), bladeLen = L * 0.92, n = 14;
      const lift = (p: V3, nn: V3, d: number): V3 => [p[0] + nn[0] * d, p[1] + nn[1] * d, p[2] + nn[2] * d];
      // blade: rubber edge on the glass, a flat spoilered carrier above it
      const xs = Array.from({ length: n + 1 }, (_, i) => tipX + ((pivotX + (tipX - pivotX) * 0.08 - tipX) * i) / n);
      void bladeLen;
      const rubber = tube(xs.map((x) => lift(base(x), nrmAt(x), 0.004)), 0.0032, 5, false, 2);
      const carrier = tube(xs.map((x) => lift(base(x), nrmAt(x), 0.012)), 0.0072, 8, false, 2);
      const mid = xs[Math.floor(n * 0.5)];
      const adaptor = move(rbox(0.04, 0.016, 0.018, 0.004, 2), 0, 0, 0);
      const mp = lift(base(mid), nrmAt(mid), 0.018);
      adaptor.translate(mp[0], mp[1], mp[2]);
      // arm from the pivot to the blade's middle: pressed steel strap, the spring under it, the pivot cap and nut cover
      const armPts: V3[] = [lift(pivot, [0, 1, 0], 0.016), lift([(pivot[0] * 2 + mp[0]) / 3, (pivot[1] * 2 + mp[1]) / 3, (pivot[2] * 2 + mp[2]) / 3], [0, 1, 0], 0.02), lift(mp, [0, 1, 0], 0.006)];
      const arm = tube(armPts, 0.0058, 8, false, 8);
      const spring = tube(Array.from({ length: 60 }, (_, i) => { const t = i / 59, a = t * Math.PI * 2 * 9; const c0 = armPts[0], c1 = armPts[1]; return [c0[0] + (c1[0] - c0[0]) * (0.12 + 0.5 * t) + Math.cos(a) * 0.0036, c0[1] + (c1[1] - c0[1]) * (0.12 + 0.5 * t) - 0.008 + Math.sin(a) * 0.0036, c0[2] + (c1[2] - c0[2]) * (0.12 + 0.5 * t)] as V3; }), 0.0008, 4, false, 2);
      const cap = lathe([[0, 0.022], [0.009, 0.021], [0.0135, 0.016], [0.0145, 0.004], [0.0145, 0.004], [0.017, 0], [0.017, 0], [0.017, -0.008]], 18).rotateX(-Math.PI / 2).translate(pivot[0], pivot[1], pivot[2]);
      one(name + '_blade', merge([rubber]), 'rubber', node);
      one(name + '_arm', merge([carrier, adaptor, arm, cap]), 'blackSatin', node);
      one(name + '_spring', spring, 'zinc', node, { maxLod: 0 });
    };
    wiper('wiperR', 0.06, -0.62, 'wiperR');
    wiper('wiperL', 0.66, 0.1, 'wiperL');
    // washer jets on the bonnet
    const jets = [-0.3, 0.3].map((x) => { const p = B.bonnet.fn(0.86, Math.abs(x) / 0.72); return move(rbox(0.022, 0.006, 0.014, 0.0025, 2), x, p[1] + 0.002, p[2]); });
    one('washer_jets', merge(jets), 'blackSatin', 'bonnet', { maxLod: 1 });
  }

  // ---------------- roof: shark-fin antenna, taxi sign with its lit panel and cable grommet
  {
    const z0 = -1.13, y0 = B.centreY(z0);
    const prof: P2[] = [[-0.075, 0], [-0.07, 0.014], [-0.045, 0.04], [-0.02, 0.054], [0.0, 0.056], [0.03, 0.04], [0.065, 0.012], [0.078, 0]];
    const fin = slab(prof, 0.001, 0);
    // loft the fin: thick at the base, a blade at the top
    const g = new THREE.BufferGeometry();
    const pos: number[] = [], idx: number[] = [];
    const ring = 20, lv = 10;
    for (let k = 0; k <= lv; k++) {
      const h = k / lv, sc = 1 - h;
      for (let i = 0; i < ring; i++) {
        const a = (i / ring) * Math.PI * 2;
        const lx = Math.cos(a), lz = Math.sin(a);
        // footprint: teardrop 150 x 62 mm, shrinking and sliding back with height
        const fx = (lx > 0 ? 0.078 : 0.075) * lx, fw = 0.031 * lz * (1 - 0.35 * Math.max(0, lx));
        pos.push(fw * (0.12 + 0.88 * sc ** 1.3), y0 - 0.004 + 0.058 * h ** 0.8, z0 - (fx * (0.25 + 0.75 * sc) + 0.012 * h));
      }
    }
    for (let k = 0; k < lv; k++) for (let i = 0; i < ring; i++) { const a = k * ring + i, b = k * ring + ((i + 1) % ring); idx.push(a, b, b + ring, a, b + ring, a + ring); }
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setIndex(idx);
    g.computeVertexNormals();
    void fin;
    one('sharkfin', g, 'paint');
  }
  {
    const zc = -0.1, yr = B.centreY(zc);
    const body = rbox(0.4, 0.118, 0.27, 0.032, 5);
    const p = body.getAttribute('position') as THREE.BufferAttribute;
    for (let i = 0; i < p.count; i++) {
      const y = p.getY(i) / 0.059; // -1..1
      const k = 1 - 0.13 * (y + 1) / 2; // narrower at the top
      p.setX(i, p.getX(i) * k);
      p.setZ(i, p.getZ(i) * (1 - 0.3 * (y + 1) / 2));
    }
    body.computeVertexNormals();
    body.translate(0, yr + 0.082, zc);
    one('sign_body', body, 'paint', 'body');
    const signMat = signMaterial(o.sign);
    const face = (dir: 1 | -1) => {
      const led = new THREE.PlaneGeometry(0.33, 0.046);
      const fleet = new THREE.PlaneGeometry(0.33, 0.04);
      const uvA = led.getAttribute('uv') as THREE.BufferAttribute, uvB = fleet.getAttribute('uv') as THREE.BufferAttribute;
      for (let i = 0; i < 4; i++) { uvA.setY(i, 0.5 + uvA.getY(i) * 0.5); uvB.setY(i, uvB.getY(i) * 0.5); }
      const tilt = -0.33 * dir;
      led.rotateX(tilt).translate(0, yr + 0.105, 0.104 * dir);
      fleet.rotateX(tilt).translate(0, yr + 0.06, 0.119 * dir);
      const g = merge([led, fleet]);
      if (dir < 0) g.rotateY(Math.PI);
      else g.translate(0, 0, 0);
      g.translate(0, 0, zc);
      return g;
    };
    const ff = face(1), fr = face(-1);
    one('sign_faces', merge([ff, fr]), signMat, 'body');
    // feet and the cable grommet into the roof
    const feet = [-0.13, 0.13].flatMap((x) => [-0.09, 0.09].map((dz) => move(rbox(0.06, 0.02, 0.035, 0.006, 2), x, B.centreY(zc + dz) + 0.012 - 0.0045 * (x * x) / 0.0169, zc + dz)));
    one('sign_feet', merge(feet), 'rubber');
    const gy = B.centreY(zc - 0.19);
    const grommet = lathe([[0.004, 0.006], [0.009, 0.005], [0.012, 0.0015], [0.0125, 0], [0.0125, 0], [0.0125, -0.002]], 16).rotateX(-Math.PI / 2).translate(0.05, gy + 0.001, zc - 0.19);
    const cable = tube([[0.05, gy + 0.004, zc - 0.19], [0.05, gy + 0.022, zc - 0.185], [0.05, gy + 0.03, zc - 0.16], [0.05, gy + 0.03, zc - 0.13]], 0.003, 6);
    one('sign_cable', merge([grommet, cable]), 'rubber', 'body', { maxLod: 0 });
  }

  // ---------------- number plates in their frames
  {
    const pm = plateMaterial(o.plate);
    const plate = (name: string, y: number, zSurf: number, dir: 1 | -1, node: NodeKey, tilt: number) => {
      const face = new THREE.PlaneGeometry(0.52, 0.11);
      const back = rbox(0.526, 0.116, 0.004, 0.0015, 1);
      const frameG = slab(rrect(0.54, 0.13, 0.008), 0.009, 0.002, [rrect(0.512, 0.102, 0.004).reverse()]);
      const M = new THREE.Matrix4().makeRotationX(tilt * -dir);
      if (dir < 0) M.premultiply(new THREE.Matrix4().makeRotationY(Math.PI));
      M.setPosition(0, y, zSurf);
      one(name + '_face', at(move(face, 0, 0, 0.0052), M.clone()), pm, node);
      one(name + '_back', at(move(back, 0, 0, 0.003), M.clone()), 'blackSatin', node);
      one(name + '_frame', at(frameG, M.clone()), 'blackSatin', node);
      const screws = [-0.2, 0.2].map((x) => at(lathe([[0, 0.0016], [0.004, 0.0012], [0.0052, 0]], 10).translate(x, 0.0, 0.0054), M.clone()));
      one(name + '_screws', merge(screws), 'zinc', node, { maxLod: 0 });
    };
    const fp = onTub(0, 0.5175), rp = onTub(B.plan.A, 0.848);
    plate('plateF', 0.5175, fp.p[2] + 0.003, 1, 'body', 0.04);
    plate('plateR', 0.848, rp.p[2] - 0.003, -1, 'tailgate', 0.06);
  }

  // ---------------- blank oval emblems (the maker's mark is not reproduced), nose and tailgate
  for (const [name, a, y, w, h, node] of [['emblemF', 0, 0.648, 0.118, 0.078, 'body'], ['emblemR', B.plan.A, 0.978, 0.104, 0.07, 'tailgate']] as [string, number, number, number, number, NodeKey][]) {
    const f = onTub(a, y);
    const up: V3 = [1, 0, 0];
    const m = frame(f.p, f.n, a === 0 ? up : [-1, 0, 0]);
    const ring = slab(ellipse(w / 2, h / 2, 48), 0.006, 0.0022, [ellipse(w / 2 - 0.007, h / 2 - 0.007, 48).reverse()]);
    const faceG = slab(ellipse(w / 2 - 0.0065, h / 2 - 0.0065, 48), 0.0035, 0.001);
    one(name + '_ring', at(ring, m.clone()), 'chrome', node);
    one(name + '_face', at(faceG, m.clone()), 'satinMetal', node);
  }

  // ---------------- tailgate garnish strip, parking sensors, reflex reflectors, high-mount stop lamp
  {
    const pts: V3[] = [];
    for (let i = 0; i <= 12; i++) pts.push(onTub(R(0.46 * (1 - i / 12)), 0.755, 0.003).p);
    const g = tube(pts, 0.0065, 8, false, 3);
    g.scale(1, 0.8, 1).translate(0, 0.755 * 0.2, 0);
    LR('tailgate_strip', g, 'chrome', 'tailgate');
    const sensors = [0.3, 0.64].map((x) => { const f = onTub(R(x), 0.605, 0.0004); return at(lathe([[0, 0.0012], [0.0075, 0.0012], [0.0092, 0.0004], [0.0096, 0], [0.0096, 0], [0.011, -0.0012]], 20), frame(f.p, f.n, f.t)); });
    LR('park_sensors', merge(sensors), 'paint', 'body', { maxLod: 1 });
    const rf = onTub(R(0.62), 0.468, 0.0008);
    LR('reflex', at(rbox(0.1, 0.022, 0.004, 0.0015, 1), frame(rf.p, rf.n, rf.t)), 'lensRed', 'body', { transparent: false });
    const hp: V3[] = [];
    for (let i = 0; i <= 8; i++) hp.push(onTub(R(0.17 * (1 - i / 8)), 1.168, -0.014).p);
    LR('hmsl', tube(hp, 0.005, 6, false, 2), 'emitRed', 'tailgate');
  }
  void coarse; void GAP; void HEM_R; void len; void sub; void v3; void F;
  return parts;
}

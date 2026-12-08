import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { TierLOD } from './landmarkSculpt';
import {
  Kit, roof, bracketRing, bracketRow, stoneLion, templeMaterials, signboardTexture, buddhistFlagTexture, latticeTexture,
} from './templeKit';

/**
 * Buddha Tooth Relic Temple (South Bridge Rd / Sago St), modelled on Street View:
 * Tang-style five-storey hall in red lacquer with cream stringcourses and balustrades, a
 * silver-grey glazed entrance porch with gilt signboard and five-colour Buddhist bunting,
 * stacked maroon-brown glazed roofs on dougong brackets, twin corner towers with double eaves,
 * and the rooftop pagoda pavilion with its gilt finial. Granite forecourt with red-railed
 * planters and a pair of granite guardian lions.
 *
 * PBR materials (CC0, ambientCG) with metre UVs and baked AO via vertex colours. Close up the
 * roofs are real half-round tile courses; past LOD_DIST they switch to flat low-poly roofs and
 * the small ornament (brackets, rafters, eave tiles, lions) drops out.
 */
const LOD_DIST = 140;

// palette (sRGB): measured off Street View
const RED = '#a8321f'; // lacquered walls and columns
const RED_DK = '#86261a';
const CREAM = '#e9e0cc'; // stringcourses, balustrade bases
const ROOF = '#3e3c3a'; // dark charcoal glazed tiles of the main roofs (accuracy AUDIT; Commons, Buddha Tooth Relic Temple 2024-02-09)
const ROOF_GREY = '#8d8c88'; // silver-grey glazed tiles of the entrance porch
const GOLD = '#d3a24a';
const PANEL = '#efe7d6'; // cream infill between the red posts and rails (Commons 2024-01-22, 2025-02-18)
const SLAT = '#2f7a4a', SLAT_DK = '#173d27'; // green vertical-bar windows
const BRK = { red: '#8e2a1c', gold: '#efe7d6', green: '#a8321f' }; // bracket arms red, block faces cream

export function buildBuddhaToothTemple(scene: THREE.Scene, ring: [number, number][]): THREE.Group {
  // Oriented frame: long axis u runs back from South Bridge Rd, front faces -u
  let ux = 0.879, uz = 0.477;
  {
    let best = 0;
    for (let i = 0; i < ring.length; i++) {
      const a = ring[i], b = ring[(i + 1) % ring.length];
      const L = Math.hypot(b[0] - a[0], b[1] - a[1]);
      if (L > best) { best = L; ux = (b[0] - a[0]) / L; uz = (b[1] - a[1]) / L; }
    }
  }
  const vx = -uz, vz = ux;
  let umin = Infinity, umax = -Infinity, vmin = Infinity, vmax = -Infinity;
  for (const [x, z] of ring) {
    const u = x * ux + z * uz, v = x * vx + z * vz;
    umin = Math.min(umin, u); umax = Math.max(umax, u);
    vmin = Math.min(vmin, v); vmax = Math.max(vmax, v);
  }
  const midU = (umin + umax) / 2, midV = (vmin + vmax) / 2;
  const cx = midU * ux + midV * vx, cz = midU * uz + midV * vz;
  const D = umax - umin - 2; // depth
  const W = Math.min(30, vmax - vmin - 2); // facade width
  const frontSign = midU > 0 ? -1 : 1;
  const fx = ux * frontSign, fz = uz * frontSign;

  const group = new THREE.Group();
  group.name = 'buddhaToothTemple';
  group.position.set(cx, 0, cz);
  group.rotation.y = Math.atan2(fx, fz); // local +z -> front

  const both = new Kit(), hi = new Kit(), lo = new Kit();
  const mats = templeMaterials();

  // AO helper for a storey: dark under the eave / balcony above, slight darkening at the foot
  const storeyAo = (y0: number, y1: number) => (p: THREE.Vector3) => {
    const top = THREE.MathUtils.smoothstep(p.y, y1 - 2.2, y1);
    const foot = 1 - THREE.MathUtils.smoothstep(p.y, y0, y0 + 0.8);
    return 1 - 0.5 * top - 0.18 * foot;
  };

  /** Core walls stop this far inside the cream plinth band and the red architrave boxes that wrap them. */
  const CORE_INSET = 0.02;

  // ---- Granite podium, forecourt, steps --------------------------------------------------
  const P = 0.75;
  const zF = D / 2 + 0.5; // main facade line
  const Dm = D - 4; // main body depth
  const zC = zF - Dm / 2; // main body centre (z)
  both.box('granite', W + 2, P, Dm + 2, 0, 0, zC, { tint: '#d8d4cc', ao: (p) => (p.y < 0.3 ? 0.8 : 1) });
  // forecourt slab in front of the porch
  both.box('granite', W + 4, 0.12, 9, 0, 0, zF + 4.5, { tint: '#c9c6c0' });
  for (let s = 0; s < 3; s++) both.box('granite', 9, P - s * 0.25, 0.42, 0, 0, zF + 6.4 + s * 0.42, { tint: '#d6d2ca' });

  // ---- Modelled joinery ---------------------------------------------------------------------
  /** Window of upright green bars in a red frame, centred (cx, cy, cz) on a wall facing (nx, nz); real bars with depth near, one panel far. */
  const slatWindow = (cx: number, cy: number, cz: number, nx: number, nz: number, bw: number, bh: number, door = false) => {
    const yaw = Math.atan2(nx, nz);
    const put = (kit: Kit, key: string, w: number, h: number, d: number, u: number, v: number, n: number, o: Parameters<Kit['add']>[2]) => {
      const g = new THREE.BoxGeometry(w, h, d);
      g.translate(u, v, n); g.rotateY(yaw); g.translate(cx, cy, cz);
      kit.add(key, g, o);
    };
    put(both, 'painted', bw, bh, 0.04, 0, 0, -0.1, { tint: door ? '#3a1410' : SLAT_DK, ao: 0.7 });
    // frame: head, sill, jambs and a mid rail
    for (const v of [-bh / 2 - 0.05, bh / 2 + 0.05]) put(both, 'redLacquer', bw + 0.24, 0.12, 0.16, 0, v, 0, { tint: RED });
    for (const u of [-bw / 2 - 0.06, bw / 2 + 0.06]) put(both, 'redLacquer', 0.12, bh + 0.2, 0.16, u, 0, 0, { tint: RED });
    put(hi, 'redLacquer', bw, 0.07, 0.1, 0, bh * 0.28, 0, { tint: RED });
    const n = Math.max(6, Math.round(bw / 0.095));
    for (let i = 0; i < n; i++) put(hi, 'painted', 0.042, bh, 0.05, -bw / 2 + ((i + 0.5) * bw) / n, 0, -0.03, { tint: door ? RED : SLAT, ao: 0.9 });
    put(lo, 'painted', bw, bh, 0.03, 0, 0, -0.04, { tint: door ? '#6a2016' : '#256a3e' });
  };
  /** Tang-style bracket cluster: cap block, two tiers of projecting arms, cross arms carrying small blocks, cream block faces. */
  let tangProto: { red: THREE.BufferGeometry; cream: THREE.BufferGeometry } | null = null;
  const tangSet = () => {
    if (tangProto) return tangProto;
    const red: THREE.BufferGeometry[] = [], cream: THREE.BufferGeometry[] = [];
    const b = (arr: THREE.BufferGeometry[], w: number, h: number, d: number, x: number, y: number, z: number) => { const g = new THREE.BoxGeometry(w, h, d); g.translate(x, y + h / 2, z); arr.push(g); };
    const dou = (x: number, y: number, z: number, s = 1) => { // bearing block: square top, tapered foot
      const g = new THREE.BoxGeometry(0.3 * s, 0.2 * s, 0.3 * s); const p = g.attributes.position as THREE.BufferAttribute;
      for (let i = 0; i < p.count; i++) if (p.getY(i) < 0) { p.setX(i, p.getX(i) * 0.68); p.setZ(i, p.getZ(i) * 0.68); }
      g.computeVertexNormals(); g.translate(x, y + 0.1 * s, z); red.push(g);
      b(cream, 0.305 * s, 0.07 * s, 0.305 * s, x, y + 0.11 * s, z);
    };
    dou(0, 0, 0, 1.25);
    b(red, 0.17, 0.2, 1.15, 0, 0.25, 0.2); // first projecting arm
    b(red, 1.25, 0.2, 0.17, 0, 0.25, 0); // first cross arm
    for (const x of [-0.55, 0, 0.55]) dou(x, 0.45, 0);
    dou(0, 0.45, 0.68);
    b(red, 0.17, 0.2, 1.75, 0, 0.65, 0.42); // second projecting arm
    b(red, 1.85, 0.2, 0.17, 0, 0.65, 0); // second cross arm
    b(red, 1.25, 0.2, 0.17, 0, 0.65, 0.68);
    for (const x of [-0.85, 0, 0.85]) dou(x, 0.85, 0);
    for (const x of [-0.55, 0, 0.55]) dou(x, 0.85, 0.68);
    dou(0, 0.85, 1.2);
    b(red, 1.6, 0.18, 0.17, 0, 1.05, 1.2); // eave purlin bearer
    b(cream, 0.172, 0.202, 0.03, 0, 0.25, 0.775); b(cream, 0.172, 0.202, 0.03, 0, 0.65, 1.295);
    tangProto = { red: mergeGeometries(red)!, cream: mergeGeometries(cream)! };
    return tangProto;
  };
  const tangRow = (x0: number, z0: number, x1: number, z1: number, y: number, spacing: number, scale: number) => {
    const L = Math.hypot(x1 - x0, z1 - z0), n = Math.max(1, Math.round(L / spacing));
    const yaw = Math.atan2((z1 - z0) / L, -(x1 - x0) / L) - Math.PI / 2;
    const proto = tangSet(), m = new THREE.Matrix4(), q = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), yaw), sc = new THREE.Vector3(scale, scale, scale);
    for (let i = 0; i <= n; i++) {
      m.compose(new THREE.Vector3(x0 + ((x1 - x0) * i) / n, y, z0 + ((z1 - z0) * i) / n), q, sc);
      hi.add('redLacquer', proto.red.clone().applyMatrix4(m), { tint: BRK.red, ao: (p) => 0.62 + 0.3 * Math.min(1, Math.max(0, (y + 1.2 * scale - p.y) / (1.2 * scale))) });
      hi.add('render', proto.cream.clone().applyMatrix4(m), { tint: PANEL, ao: 0.9 });
    }
  };
  const tangRing = (w: number, d: number, y: number, spacing: number, scale: number, cx0 = 0, cz0 = 0) => {
    const hw = w / 2, hd = d / 2;
    tangRow(cx0 - hw, cz0 + hd, cx0 + hw, cz0 + hd, y, spacing, scale); tangRow(cx0 + hw, cz0 + hd, cx0 + hw, cz0 - hd, y, spacing, scale);
    tangRow(cx0 + hw, cz0 - hd, cx0 - hw, cz0 - hd, y, spacing, scale); tangRow(cx0 - hw, cz0 - hd, cx0 - hw, cz0 + hd, y, spacing, scale);
  };

  // ---- Storey builder: red columns, recessed lattice bays, cream stringcourse, frieze ----
  const storey = (w: number, d: number, z0: number, y0: number, h: number, bay = 3.2, colR = 0.32, frontOnly = false) => {
    const ao = storeyAo(y0, y0 + h);
    // core wall, set back from the column line so the bays read as recesses
    // (2 cm inside the plinth band and the architrave: flush bottoms/tops in two colours z-fought)
    both.box('render', w - 0.9, h - CORE_INSET * 2, d - 0.9, 0, y0 + CORE_INSET, z0, { tint: PANEL, ao });
    // red rails tying the posts: sill rail, head rail
    both.box('redLacquer', w - 0.8, 0.16, d - 0.8, 0, y0 + 0.78, z0, { tint: RED, ao: 0.9 });
    both.box('redLacquer', w - 0.8, 0.16, d - 0.8, 0, y0 + Math.min(2.6, h - 2.2) + 1.28, z0, { tint: RED, ao: 0.85 });
    // cream plinth band and stringcourse
    both.box('render', w + 0.2, 0.45, d + 0.2, 0, y0, z0, { tint: CREAM, ao: 0.92 });
    // architrave + painted frieze (green-blue with gold beads) under the brackets
    both.box('redLacquer', w + 0.3, 0.55, d + 0.3, 0, y0 + h - 0.55, z0, { tint: RED, ao: 0.75 });
    both.box('painted', w + 0.36, 0.22, d + 0.36, 0, y0 + h - 0.9, z0, { tint: PANEL, ao: 0.8 });
    const sides: [number, number, number, number][] = [
      [-w / 2, d / 2 + z0, w / 2, d / 2 + z0], // front
      [w / 2, z0 - d / 2, -w / 2, z0 - d / 2],
      [w / 2, d / 2 + z0, w / 2, z0 - d / 2],
      [-w / 2, z0 - d / 2, -w / 2, d / 2 + z0],
    ];
    sides.forEach(([x0, zz0, x1, zz1], si) => {
      if (frontOnly && si > 0) return;
      const L = Math.hypot(x1 - x0, zz1 - zz0), n = Math.max(2, Math.round(L / bay));
      const dx = (x1 - x0) / L, dz = (zz1 - zz0) / L;
      // outward normal
      const nx = si === 0 ? 0 : si === 1 ? 0 : si === 2 ? 1 : -1, nz = si === 0 ? 1 : si === 1 ? -1 : 0;
      for (let i = 0; i <= n; i++) {
        const t = i / n;
        const px = x0 + (x1 - x0) * t, pz = zz0 + (zz1 - zz0) * t;
        both.cyl('redLacquer', colR, colR * 0.92, h - 0.5, px, y0 + 0.45, pz, 10, { tint: RED, ao: storeyAo(y0, y0 + h) });
        both.cyl('granite', colR * 1.45, colR * 1.3, 0.32, px, y0, pz, 10, { tint: '#d9d5cc' });
        if (i < n) {
          // lattice window in each bay, recessed between the columns
          const cxB = px + dx * (L / n) / 2, czB = pz + dz * (L / n) / 2;
          const bw = L / n - colR * 2 - 0.5, bh = Math.min(2.6, h - 2.2);
          // a modest barred window in a cream panel, as in the 2024-01-22 and 2025-02-18 photographs (not bars across the whole bay)
          slatWindow(cxB - nx * 0.4, y0 + 1.15 + (bh * 0.8) / 2, czB - nz * 0.4, nx, nz, Math.min(bw * 0.62, 1.7), bh * 0.8);
        }
      }
    });
    tangRing(w + 0.3, d + 0.3, y0 + h - 0.55, bay, 0.78, 0, z0);
  };
  /** balcony balustrade: cream base, red posts and rails, gold post caps */
  const balustrade = (x0: number, z0: number, x1: number, z1: number, y: number) => {
    const L = Math.hypot(x1 - x0, z1 - z0);
    const ang = Math.atan2(z1 - z0, x1 - x0);
    const mx = (x0 + x1) / 2, mz = (z0 + z1) / 2;
    both.box('render', L, 0.35, 0.32, mx, y, mz, { tint: CREAM, ry: -ang });
    both.box('render', L + 0.3, 0.7, 0.3, mx, y - 0.7, mz, { tint: '#f3efe4', ry: -ang, ao: 0.95 });
    both.box('redLacquer', L, 0.1, 0.14, mx, y + 1.0, mz, { tint: RED, ry: -ang });
    both.box('redLacquer', L, 0.06, 0.08, mx, y + 0.62, mz, { tint: RED, ry: -ang });
    const n = Math.max(2, Math.round(L / 1.4));
    for (let i = 0; i <= n; i++) {
      const t = i / n;
      const px = x0 + (x1 - x0) * t, pz = z0 + (z1 - z0) * t;
      both.box('redLacquer', 0.16, 0.85, 0.16, px, y + 0.3, pz, { tint: RED });
      hi.box('gold', 0.2, 0.1, 0.2, px, y + 1.12, pz, { tint: GOLD });
      if (i < n) for (let k = 1; k < 4; k++) {
        const bx = px + ((x1 - x0) / n) * (k / 4), bz = pz + ((z1 - z0) / n) * (k / 4);
        hi.box('redLacquer', 0.05, 0.62, 0.05, bx, y + 0.36, bz, { tint: RED });
      }
    }
  };
  const balconyRing = (w: number, d: number, z0: number, y: number, x0 = 0) => {
    balustrade(x0 - w / 2, z0 + d / 2, x0 + w / 2, z0 + d / 2, y);
    balustrade(x0 + w / 2, z0 + d / 2, x0 + w / 2, z0 - d / 2, y);
    balustrade(x0 + w / 2, z0 - d / 2, x0 - w / 2, z0 - d / 2, y);
    balustrade(x0 - w / 2, z0 - d / 2, x0 - w / 2, z0 + d / 2, y);
  };

  // ---- L1: tall ground hall ---------------------------------------------------------------
  let y = P;
  storey(W, Dm, zC, y, 7.4, 3.4, 0.36);
  // South (Sago Lane) side, rear half: on Street View the ground storey here is a cream rendered base
  // with red trim, opening onto the basement car-park ramp (black/white chevron kerbs either side)
  {
    const xs = -(W + 2) / 2 - 0.03, zr0 = zC - Dm / 2 + 1, zr1 = zC - 2;
    const zm = zC - Dm / 2 + 5.2, mw = 6.5;
    // cream base cladding on the podium face and up to the first stringcourse, red trim band on top
    for (const [z0, z1] of [[zr0, zm - mw / 2], [zm + mw / 2, zr1]]) {
      both.box('render', 0.25, 3.4, z1 - z0, xs, 0, (z0 + z1) / 2, { tint: CREAM, ao: (q) => (q.y < 0.4 ? 0.85 : 1) });
    }
    both.box('redLacquer', 0.35, 0.35, zr1 - zr0, xs - 0.05, 3.4, (zr0 + zr1) / 2, { tint: RED, ao: 0.85 });
    // ramp mouth: dark void, cream lintel, red-trimmed jambs, sloping ramp deck
    both.box('darkLacquer', 0.1, 2.9, mw, xs + 0.6, 0, zm, { tint: '#141414', ao: 0.4 });
    for (const sz of [-1, 1]) both.box('render', 0.6, 2.9, 0.15, xs + 0.3, 0, zm + sz * (mw / 2 - 0.05), { tint: '#8c8678', ao: 0.5 });
    both.box('render', 0.6, 0.1, mw, xs + 0.3, 2.8, zm, { tint: '#6e695f', ao: 0.4 });
    both.box('render', 0.4, 0.5, mw + 0.6, xs, 2.9, zm, { tint: CREAM });
    for (const sz of [-1, 1]) both.box('redLacquer', 0.45, 2.9, 0.3, xs, 0, zm + sz * (mw / 2 + 0.15), { tint: RED });
    const ramp = new THREE.BoxGeometry(3.2, 0.12, mw - 0.4);
    ramp.rotateZ(-0.16);
    ramp.translate(xs + 1.4, -0.12, zm);
    both.add('granite', ramp, { tint: '#6d6a66', ao: 0.6 });
    // chevron hump across the mouth: alternating black and white blocks laid on the ground
    for (let k = 0; k < 13; k++)
      both.box(k % 2 ? 'darkLacquer' : 'render', 0.9, 0.22, mw / 13, xs - 0.45, 0, zm - mw / 2 + (k + 0.5) * (mw / 13), { tint: k % 2 ? '#1c1c1c' : '#f2f0ea' });
  }
  // T1 skirt roof
  roof(hi, lo, both, { z: zC, ow: W + 4.6, od: Dm + 4.6, run: 3.0, y: y + 8.0, rise: 1.9, upturn: 0.34, tint: ROOF, figures: false, ridgeEnds: 'none', rafters: true, flatFaces: [2] });
  // ---- L2 ---------------------------------------------------------------------------------
  y = P + 9.6;
  const w2 = W - 2.2, d2 = Dm - 2.2;
  storey(w2, d2, zC, y, 4.6, 3.0, 0.3);
  balconyRing(w2 + 1.6, d2 + 1.6, zC, y);
  roof(hi, lo, both, { z: zC, ow: w2 + 4.2, od: d2 + 4.2, run: 2.8, y: y + 5.1, rise: 1.6, upturn: 0.34, tint: ROOF, figures: false, ridgeEnds: 'none', flatFaces: [2], pitch: 0.6 });
  // front corner wing pavilions: a full storey of their own (balcony, columns, lattice) standing
  // proud of the facade on both sides, crowned by hip-and-gable roofs with strongly upswept corners
  for (const sx of [-1, 1]) {
    const wx = sx * (W / 2 - 2.6), wz = zF - 4.6, ww = 8.6, wd = 8.2;
    const ao = storeyAo(y, y + 4.6);
    both.box('render', ww - 0.8, 4.6 - CORE_INSET * 2, wd - 0.8, wx, y + CORE_INSET, wz, { tint: PANEL, ao });
    both.box('render', ww + 0.2, 0.4, wd + 0.2, wx, y, wz, { tint: CREAM });
    both.box('redLacquer', ww + 0.3, 0.5, wd + 0.3, wx, y + 4.1, wz, { tint: RED, ao: 0.75 });
    both.box('painted', ww + 0.36, 0.2, wd + 0.36, wx, y + 3.85, wz, { tint: PANEL, ao: 0.8 });
    for (const ax of [-1, -1 / 3, 1 / 3, 1]) for (const az of [-1, 1]) both.cyl('redLacquer', 0.26, 0.24, 4.1, wx + ax * ww / 2, y, wz + az * wd / 2, 10, { tint: RED, ao });
    for (const off of [-ww / 3, 0, ww / 3]) {
      slatWindow(wx + off, y + 1.0 + 1.15, wz + wd / 2 - 0.36, 0, 1, 2.0, 2.3);
      slatWindow(wx + sx * (ww / 2 - 0.36), y + 1.0 + 1.15, wz + off * 0.9, sx, 0, 2.0, 2.3);
    }
    balconyRing(ww + 1.2, wd + 1.2, wz, y, wx);
    tangRing(ww + 0.3, wd + 0.3, y + 4.2, ww / 3, 0.72, wx, wz);
    roof(hi, lo, both, { x: wx, z: wz, ow: ww + 4.0, od: wd + 4.0, run: 2.4, y: y + 5.3, rise: 1.2, gable: 2.0, upturn: 0.55, horn: 0.5, tint: ROOF, ridgeEnds: 'curl', ridgeH: 0.45, rafters: true });
  }
  // ---- L3 ---------------------------------------------------------------------------------
  y = P + 9.6 + 6.6;
  const w3 = W - 6.6, d3 = Dm - 6.6;
  storey(w3, d3, zC, y, 4.2, 2.8, 0.28);
  balconyRing(w3 + 1.4, d3 + 1.4, zC, y);
  roof(hi, lo, both, { z: zC, ow: w3 + 4.0, od: d3 + 4.0, run: 2.6, y: y + 4.7, rise: 1.5, upturn: 0.38, tint: ROOF, figures: false, ridgeEnds: 'none', flatFaces: [2], pitch: 0.6 });
  // ---- L4: twin towers front and back with double eaves; recessed centre with low xieshan --
  y = P + 9.6 + 6.6 + 6.0;
  const w4 = W - 10.4, d4 = Dm - 10.4;
  // centre body between the towers
  storey(w4, d4, zC, y, 3.8, 3.0, 0.26);
  roof(hi, lo, both, { z: zC, ow: w4 + 3.2, od: d4 + 3.2, run: 1.6 + Math.min(w4, d4) / 2 - 1.6, y: y + 4.2, rise: 2.4, upturn: 0.25, tint: ROOF, gable: 0, ridgeEnds: 'curl', figures: false, flatFaces: [2], pitch: 0.6 });
  const towerW = 7.2;
  const towers: [number, number][] = [];
  for (const sx of [-1, 1]) for (const zz of [zF - 6.8, zF - Dm + 6.8]) towers.push([sx * (w4 / 2 - towerW / 2 + 1.2), zz]);
  for (const [tx, tz] of towers) {
    const ao = storeyAo(y, y + 4.6);
    both.box('render', towerW - 0.8, 4.6 - CORE_INSET * 2, towerW - 0.8, tx, y + CORE_INSET, tz, { tint: PANEL, ao });
    both.box('render', towerW + 0.2, 0.4, towerW + 0.2, tx, y, tz, { tint: CREAM });
    both.box('redLacquer', towerW + 0.3, 0.5, towerW + 0.3, tx, y + 4.1, tz, { tint: RED, ao: 0.75 });
    for (const [ax, az] of [[-1, -1], [1, -1], [1, 1], [-1, 1], [0, 1], [0, -1], [1, 0], [-1, 0]])
      both.cyl('redLacquer', 0.26, 0.24, 4.1, tx + ax * towerW / 2, y, tz + az * towerW / 2, 10, { tint: RED, ao });
    for (const [nx2, nz2] of [[0, 1], [0, -1], [1, 0], [-1, 0]]) {
      for (const off of [-1.8, 1.8]) {
        slatWindow(tx + nx2 * (towerW / 2 - 0.36) + nz2 * off, y + 1.0 + 1.2, tz + nz2 * (towerW / 2 - 0.36) + nx2 * off, nx2, nz2, 2.2, 2.4);
      }
    }
    balconyRing(towerW + 1.2, towerW + 1.2, tz, y, tx);
    // tower x offset handled with a translated balcony
    tangRing(towerW + 0.3, towerW + 0.3, y + 4.2, towerW / 2, 0.72, tx, tz);
    roof(hi, lo, both, { x: tx, z: tz, ow: towerW + 4.0, od: towerW + 4.0, run: 2.4, y: y + 5.2, rise: 1.3, upturn: 0.46, tint: ROOF, figures: true, pitch: 0.55 });
    // upper tower storey + crowning hip roof
    const yu = y + 6.4;
    both.box('render', towerW - 2.4, 2.6, towerW - 2.4, tx, yu, tz, { tint: PANEL, ao: storeyAo(yu, yu + 2.6) });
    for (const [nx2, nz2] of [[0, 1], [0, -1], [1, 0], [-1, 0]]) slatWindow(tx + nx2 * (towerW / 2 - 1.18), yu + 1.25, tz + nz2 * (towerW / 2 - 1.18), nx2, nz2, 2.4, 1.3);
    for (const [ax, az] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) both.cyl('redLacquer', 0.22, 0.2, 2.6, tx + ax * (towerW / 2 - 0.9), yu, tz + az * (towerW / 2 - 0.9), 10, { tint: RED });
    tangRing(towerW - 1.6, towerW - 1.6, yu + 2.0, (towerW - 1.6) / 2, 0.62, tx, tz);
    roof(hi, lo, both, { x: tx, z: tz, ow: towerW + 3.2, od: towerW + 3.2, run: (towerW + 3.2) / 2 - 0.5, y: yu + 3.1, rise: 3.6, upturn: 0.50, tint: ROOF, figures: false, ridgeEnds: 'curl', pitch: 0.6 });
    hi.cyl('gold', 0.18, 0.06, 1.4, tx, yu + 3.1 + 3.6 + 0.4, tz, 8, { tint: GOLD });
  }
  // ---- Rooftop pagoda pavilion (5th storey, centre) with gilt finial ----------------------
  {
    const py = y + 5.2;
    const pw = 7.5;
    both.box('granite', pw + 2, 0.4, pw + 2, 0, py, zC, { tint: '#d8d4cc' });
    both.box('render', pw - 0.8, 3.4, pw - 0.8, 0, py + 0.4, zC, { tint: PANEL, ao: storeyAo(py + 0.4, py + 3.8) });
    for (const [nx2, nz2] of [[0, 1], [0, -1], [1, 0], [-1, 0]]) for (const off of [-1.8, 1.8]) slatWindow(nx2 * (pw / 2 - 0.36) + nz2 * off, py + 2.0, zC + nz2 * (pw / 2 - 0.36) + nx2 * off, nx2, nz2, 2.2, 2.0);
    for (const [ax, az] of [[-1, -1], [1, -1], [1, 1], [-1, 1], [0, 1], [0, -1], [1, 0], [-1, 0]]) both.cyl('redLacquer', 0.24, 0.22, 3.4, ax * pw / 2, py + 0.4, zC + az * pw / 2, 10, { tint: RED });
    tangRing(pw + 0.2, pw + 0.2, py + 3.3, pw / 2, 0.7, 0, zC);
    roof(hi, lo, both, { z: zC, ow: pw + 4, od: pw + 4, run: 2.2, y: py + 4.3, rise: 1.2, upturn: 0.46, tint: ROOF });
    const y2 = py + 5.3;
    both.box('render', pw - 3, 2.2, pw - 3, 0, y2, zC, { tint: PANEL, ao: storeyAo(y2, y2 + 2.2) });
    roof(hi, lo, both, { z: zC, ow: pw + 1.6, od: pw + 1.6, run: (pw + 1.6) / 2 - 0.15, y: y2 + 2.5, rise: 3.6, upturn: 0.42, tint: ROOF, ridgeEnds: 'none' });
    // finial: lotus base, stacked dharma wheels, pearl
    const fy = y2 + 2.5 + 3.6;
    both.add('gold', new THREE.LatheGeometry([[0, 0], [0.7, 0], [0.75, 0.2], [0.5, 0.45], [0.35, 0.6], [0, 0.62]].map(([r, h]) => new THREE.Vector2(r, h)), 14).translate(0, fy, zC), { tint: GOLD });
    for (let r = 0; r < 7; r++) {
      const ringG = new THREE.TorusGeometry(0.42 - r * 0.04, 0.08, 6, 16);
      ringG.rotateX(Math.PI / 2);
      ringG.translate(0, fy + 0.8 + r * 0.32, zC);
      both.add('gold', ringG, { tint: GOLD });
    }
    both.cyl('gold', 0.1, 0.06, 2.8, 0, fy + 0.6, zC, 8, { tint: GOLD });
    both.add('gold', new THREE.SphereGeometry(0.45, 14, 10).translate(0, fy + 3.6, zC), { tint: GOLD });
    both.add('gold', new THREE.ConeGeometry(0.14, 1.0, 10).translate(0, fy + 4.4, zC), { tint: GOLD });
  }

  // ---- Entrance porch: grey glazed xieshan roof, red columns, gilt signboard, bunting ------
  const pw0 = 15, pd0 = 6.2, pz = zF + pd0 / 2 - 0.3;
  {
    both.box('granite', pw0 + 1, 0.5, pd0 + 0.6, 0, P - 0.5, pz, { tint: '#d6d2ca' });
    const ph = 5.0;
    for (const sx of [-pw0 / 2 + 0.5, -pw0 / 6, pw0 / 6, pw0 / 2 - 0.5]) for (const zz of [pz + pd0 / 2 - 0.4, pz - pd0 / 2 + 0.6]) {
      both.cyl('redLacquer', 0.36, 0.33, ph, sx, P, zz, 14, { tint: RED, ao: storeyAo(P, P + ph) });
      both.cyl('granite', 0.55, 0.5, 0.36, sx, P, zz, 12, { tint: '#d9d5cc' });
    }
    // beams + frieze
    both.box('redLacquer', pw0 + 0.4, 0.6, 0.5, 0, P + ph, pz + pd0 / 2 - 0.4, { tint: RED, ao: 0.8 });
    both.box('painted', pw0 + 0.44, 0.24, 0.54, 0, P + ph - 0.3, pz + pd0 / 2 - 0.4, { tint: PANEL, ao: 0.85 });
    both.box('redLacquer', 0.5, 0.6, pd0, -pw0 / 2 + 0.5, P + ph, pz, { tint: RED });
    both.box('redLacquer', 0.5, 0.6, pd0, pw0 / 2 - 0.5, P + ph, pz, { tint: RED });
    // porch ceiling (coffered, dark) so the verandah reads as a deep, shaded space
    both.box('darkLacquer', pw0, 0.2, pd0, 0, P + ph + 0.5, pz, { tint: '#3a1a12', ao: 0.5 });
    tangRow(-pw0 / 2 + 0.5, pz + pd0 / 2 - 0.4, pw0 / 2 - 0.5, pz + pd0 / 2 - 0.4, P + ph + 0.55, 2.35, 0.8);
    tangRow(pw0 / 2 - 0.5, pz + pd0 / 2 - 0.4, pw0 / 2 - 0.5, pz - pd0 / 2 + 0.6, P + ph + 0.55, 2.6, 0.8);
    tangRow(-pw0 / 2 + 0.5, pz - pd0 / 2 + 0.6, -pw0 / 2 + 0.5, pz + pd0 / 2 - 0.4, P + ph + 0.55, 2.6, 0.8);
    roof(hi, lo, both, { z: pz, ow: pw0 + 4.4, od: pd0 + 4.0, run: 2.6, y: P + ph + 1.5, rise: 1.6, gable: 1.9, upturn: 0.42, tint: ROOF_GREY, ridgeTint: '#7d7c78', soffitTint: '#6a1e14', ridgeEnds: 'curl', ridgeH: 0.5, rafters: true });
    // gilt signboard on the front beam
    const sg = new THREE.PlaneGeometry(4.8, 1.25);
    sg.translate(0, P + ph + 0.25, pz + pd0 / 2 + 0.2);
    const sign = new THREE.Mesh(sg, new THREE.MeshStandardMaterial({ map: signboardTexture('寺牙佛', 768, 256, '#2a5a9a', '#f2d070'), roughness: 0.35, metalness: 0.3, emissive: '#2a1a04', emissiveIntensity: 0.25 }));
    group.add(sign);
    hi.box('gold', 5.1, 1.5, 0.08, 0, P + ph - 0.5, pz + pd0 / 2 + 0.14, { tint: '#b88a3a' });
    // five-colour Buddhist flag bunting across the front between the columns
    const flagTex = buddhistFlagTexture();
    flagTex.repeat.set(3, 1);
    const fl = new THREE.PlaneGeometry(pw0 - 1.4, 0.75, 24, 1);
    const fp = fl.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < fp.count; i++) { const xx = fp.getX(i); fp.setY(i, fp.getY(i) - 0.25 * Math.cos((xx / (pw0 - 1.4)) * Math.PI * 3) ** 2); }
    fl.computeVertexNormals();
    fl.translate(0, P + ph - 0.85, pz + pd0 / 2 - 0.15);
    group.add(new THREE.Mesh(fl, new THREE.MeshStandardMaterial({ map: flagTex, roughness: 0.9, side: THREE.DoubleSide })));
    // main doors: deep reveal with warm interior glow, red leaves folded back, lattice transoms
    const dz = zF + 0.05;
    both.room('darkLacquer', 5.2, 4.2, 1.4, 0, P, dz - 0.7, { tint: '#5a2a18', ao: 0.55 });
    const glow = new THREE.PlaneGeometry(4.6, 3.6);
    glow.translate(0, P + 1.8, dz - 1.15);
    both.add('lamp', glow, { tint: '#ffffff', uv: 'keep' });
    // altar silhouette inside
    both.box('darkLacquer', 2.6, 1.0, 0.4, 0, P, dz - 1.0, { tint: '#3a1a10', ao: 0.5 });
    hi.box('gold', 0.9, 1.6, 0.2, 0, P + 1.0, dz - 1.05, { tint: '#e0b050' });
    for (const sx of [-3.6, 3.6]) {
      slatWindow(sx, P + 1.9, dz + 0.04, 0, 1, 2.0, 3.4, true);
    }
    // no lanterns on the porch: Street View of the South Bridge Rd frontage shows none hanging
    // from the eaves or porch beam
    // granite guardian lions on carved plinths either side of the steps
    for (const sx of [-1, 1]) {
      const lx = sx * 5.6, lz = zF + 6.8;
      both.box('granite', 1.5, 1.1, 1.8, lx, 0, lz, { tint: '#cfcac0', ao: (p) => 0.75 + 0.25 * Math.min(1, p.y / 1.1) });
      both.box('granite', 1.7, 0.16, 2.0, lx, 1.1, lz, { tint: '#d8d4cc' });
      stoneLion(hi, 'granite', lx, 1.26, lz, 0, 1.45, sx > 0, '#e4e0d8');
      lo.box('granite', 0.9, 1.6, 1.2, lx, 1.26, lz, { tint: '#bdb8ae' });
    }
  }

  // ---- Forecourt planters: red posts, green lattice panels, trees -------------------------
  {
    const planter = (x: number, z: number, w: number, d: number) => {
      both.box('render', w, 0.5, d, x, 0, z, { tint: '#d4cfc4', ao: 0.85 });
      both.box('render', w - 0.3, 0.06, d - 0.3, x, 0.5, z, { tint: '#3f3324' });
      const rails: [number, number, number, number][] = [[x - w / 2, z + d / 2, x + w / 2, z + d / 2], [x + w / 2, z + d / 2, x + w / 2, z - d / 2], [x + w / 2, z - d / 2, x - w / 2, z - d / 2], [x - w / 2, z - d / 2, x - w / 2, z + d / 2]];
      for (const [x0, z0, x1, z1] of rails) {
        const L = Math.hypot(x1 - x0, z1 - z0), ang = Math.atan2(z1 - z0, x1 - x0);
        both.box('painted', L, 0.55, 0.06, (x0 + x1) / 2, 0.5, (z0 + z1) / 2, { tint: '#3d7a5a', ry: -ang, ao: 0.8 });
        both.box('redLacquer', L, 0.1, 0.16, (x0 + x1) / 2, 1.05, (z0 + z1) / 2, { tint: RED, ry: -ang });
        const n = Math.max(1, Math.round(L / 1.6));
        for (let i = 0; i <= n; i++) both.box('redLacquer', 0.2, 1.2, 0.2, x0 + ((x1 - x0) * i) / n, 0, z0 + ((z1 - z0) * i) / n, { tint: RED });
      }
    };
    planter(-W / 2 + 2.2, zF + 6.5, 3.6, 3.6);
    planter(W / 2 - 2.2, zF + 6.5, 3.6, 3.6);
  }

  // ---- Assemble with LOD ----------------------------------------------------------------
  const baseGrp = both.build(mats);
  group.add(baseGrp);
  const lod = new TierLOD(undefined, false, { low: [0, LOD_DIST * 0.4], medium: [0, LOD_DIST * 0.85], high: [0, LOD_DIST] });
  lod.addLevel(hi.build(mats), 0);
  lod.addLevel(lo.build(mats, false), LOD_DIST);
  group.add(lod);
  // Collision as built (world XZ rings): the podium, the porch plinth, the steps, the lion plinths and
  // the forecourt planters. The OSM outline is wider than the 30 m hall on the Sago St side, and
  // colliding on it left a ~4 m invisible wall along the walkway.
  {
    const th = group.rotation.y, c = Math.cos(th), sn = Math.sin(th);
    const rect = (x0: number, x1: number, z0: number, z1: number): [number, number][] =>
      ([[x0, z0], [x1, z0], [x1, z1], [x0, z1]] as [number, number][]).map(([lx, lz]) => [cx + lx * c + lz * sn, cz - lx * sn + lz * c]);
    const rc = (x: number, z: number, w: number, d: number) => rect(x - w / 2, x + w / 2, z - d / 2, z + d / 2);
    group.userData.collide = [
      rc(0, zC, W + 2, Dm + 2),
      rc(0, pz, pw0 + 1, pd0 + 0.6),
      rect(-4.5, 4.5, zF + 6.4 - 0.21, zF + 6.4 + 2 * 0.42 + 0.21),
      rc(-5.6, zF + 6.8, 1.7, 2.0),
      rc(5.6, zF + 6.8, 1.7, 2.0),
      rc(-W / 2 + 2.2, zF + 6.5, 3.6, 3.6),
      rc(W / 2 - 2.2, zF + 6.5, 3.6, 3.6),
    ];
  }
  const tris = both.tris + hi.tris;
  (window as any).__templeTris = { ...((window as any).__templeTris || {}), buddhaTooth: { near: Math.round(tris), far: Math.round(both.tris + lo.tris), hi: hi.byKey, both: both.byKey } };
  scene.add(group);
  return group;
}

function mergeSimple(geos: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const pos: number[] = [], nor: number[] = [], uv: number[] = [];
  for (const g0 of geos) {
    const g = g0.index ? g0.toNonIndexed() : g0;
    pos.push(...(g.attributes.position.array as Float32Array));
    nor.push(...(g.attributes.normal.array as Float32Array));
    uv.push(...(g.attributes.uv.array as Float32Array));
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  out.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  out.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  return out;
}

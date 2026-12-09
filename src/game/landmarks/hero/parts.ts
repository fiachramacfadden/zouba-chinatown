import * as THREE from 'three';
import { Batch, box, lathe, metricUV, place } from './batch';
import { mergeIndexed } from './roof';

/**
 * Building parts of a Tang-style hall, in metres, building frame (+z front, y up). Repeated parts
 * go through Batch.proto (instanced); one-offs are merged per material.
 */

export const C = {
  // column and frame lacquer: a crimson-maroon, not an orange red. Red-pixel medians of the set5 photographs
  // (refs-lookonly): 2017-05-03 overcast close-up (117, 54, 70), 2025-03-02 front (123, 65, 67), 2017 side
  // view (101, 53, 69): green/red 0.46-0.53, blue/red 0.54-0.68. A first pass at #8a3040 rendered as a
  // saturated orange-red beside the 2025 photograph under the game's tone curve; this keeps the photographs'
  // ratios (green/red 0.45, blue/red 0.51)
  red: '#8e4049',
  redDk: '#70333b',
  cream: '#ebe7dc', // wall panels: near white in every set5 photograph (medians 233-246 grey, barely warm)
  white: '#f0eee8', // balcony fascias
  green: '#2f6b48', // window bars
  greenDk: '#1d3f2c',
  granite: '#d6d3cc',
  graniteDk: '#bdb9b0',
  bronze: '#463f33',
  blue: '#24467e', // name-board ground
};

// ------------------------------------------------------------------ columns

/** Tang column: entasis in the top third (suozhu), rounded top; base with an inverted-lotus moulding on a square plinth. */
export function column(B: Batch, x: number, y0: number, z: number, h: number, d: number, o: { base?: boolean; baseLite?: boolean; mat?: string; tint?: string; seg?: number } = {}) {
  const r = d / 2;
  const prof: [number, number][] = [];
  for (const t of [0, 0.66, 0.76, 0.85, 0.93, 1]) {
    // rings only where the shaft tapers (it is straight below two thirds)
    // straight lower two thirds, then a gentle taper to 0.86 at the top, rounded over the last 3 %
    const taper = t < 0.66 ? 1 : 1 - 0.14 * ((t - 0.66) / 0.34) ** 1.6;
    prof.push([r * taper, t * h]);
  }
  prof.push([r * 0.8, h + 0.01], [0.001, h + 0.012]);
  B.add(o.mat ?? 'lacquer', lathe(o.seg && o.seg < 12 ? [prof[0], prof[1], prof[5]] : prof, o.seg ?? 20, x, y0, z), o.tint ?? C.red, (p) => 0.72 + 0.28 * THREE.MathUtils.smoothstep(p.y - y0, 0, 0.8) * (1 - 0.35 * THREE.MathUtils.smoothstep(p.y - y0, h - 1.2, h)), 'keep');
  if (o.base !== false) columnBase(B, x, y0, z, d, o.baseLite);
}

const baseCache = new Map<string, THREE.BufferGeometry>();
/** stone base: square plinth, an inverted lotus basin (16 petals) and a thin collar; one proto per size */
export function columnBase(B: Batch, x: number, y0: number, z: number, d: number, lite = false) {
  const k = d.toFixed(2) + (lite ? 'l' : '');
  let g = baseCache.get(k);
  if (!g) {
    const R = d * 0.5;
    const plinth = new THREE.BoxGeometry(d * 1.9, d * 0.22, d * 1.9);
    plinth.translate(0, d * 0.11, 0);
    // basin: a lathe whose radius swells into 16 petals
    const prof: [number, number][] = [[R * 1.62, d * 0.22], [R * 1.62, d * 0.25], [R * 1.55, d * 0.3], [R * 1.42, d * 0.36], [R * 1.25, d * 0.4], [R * 1.1, d * 0.43], [R * 1.08, d * 0.47], [R * 1.04, d * 0.5]];
    // lite (upper storeys, near level): the same outline on 16 sides, petals still on (every other vertex)
    const lg = new THREE.LatheGeometry((lite ? [prof[0], prof[2], prof[4], prof[6], prof[7]] : prof).map(([r, y]) => new THREE.Vector2(r, y)), lite ? 16 : 32);
    const P = lg.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < P.count; i++) {
      const px = P.getX(i), pz = P.getZ(i), py = P.getY(i);
      const a = Math.atan2(pz, px);
      const petal = Math.abs(Math.cos(a * 8)); // 16 petals
      const band = THREE.MathUtils.smoothstep(py, d * 0.25, d * 0.3) * (1 - THREE.MathUtils.smoothstep(py, d * 0.4, d * 0.44));
      const s = 1 + band * (0.05 * Math.sqrt(petal) - 0.03);
      P.setXYZ(i, px * s, py, pz * s);
    }
    lg.computeVertexNormals();
    g = metricUV(mergeIndexed([plinth, lg]));
    g.userData.keep = true;
    baseCache.set(k, g);
  }
  B.proto('cbase' + k, 'stone', g)(place(x, y0, z), new THREE.Color(C.granite));
}

// ------------------------------------------------------------------ walls, windows, doors

/** A bay of wall between two columns: cream panel in a red frame (sill and head rails, posts), optional barred window or door. */
export function bayWall(B: Batch, a: THREE.Vector2, b: THREE.Vector2, y0: number, h: number, colD: number, fill: 'window' | 'panel' | 'door' | 'open', o: { sill?: number; winH?: number; winW?: number; out?: number } = {}) {
  const L = a.distanceTo(b);
  const dir = b.clone().sub(a).divideScalar(L);
  const out = new THREE.Vector2(-dir.y, dir.x); // outward for walls listed clockwise from above (front left to right)
  const yaw = Math.atan2(out.x, out.y);
  const mid = a.clone().add(b).multiplyScalar(0.5);
  const inner = L - colD * 0.9;
  const T = (g: THREE.BufferGeometry, dz = 0) => g.applyMatrix4(new THREE.Matrix4().makeRotationY(yaw).setPosition(mid.x + out.x * dz, 0, mid.y + out.y * dz));
  const aoWall = (p: THREE.Vector3) => 0.68 + 0.32 * THREE.MathUtils.smoothstep(p.y - y0, 0, 0.6) * (1 - 0.45 * THREE.MathUtils.smoothstep(p.y - y0, h - 1.4, h));
  if (fill === 'open') return;
  const sill = o.sill ?? 0.9;
  // wall panel set back 6 cm from the frame face (a door bay has the dark hall behind it instead)
  // a door bay opens into the hall: a dark interior (floor, side reveals, back wall in shadow, warm lamps far inside)
  if (fill === 'door') {
    B.add('interior', T(box(inner, h, 0.1, 0, y0, -4.5)), '#2a1c14', 0.35);
    B.add('lacquerShade', T(box(inner, 0.05, 4.4, 0, y0, -2.3)), '#3a3430', 0.4);
    for (const sx of [-1, 1]) B.add('lacquerShade', T(box(0.1, h, 4.4, sx * inner / 2, y0, -2.3)), '#3a1a16', 0.35);
    B.add('lacquerShade', T(box(inner, 0.1, 4.4, 0, y0 + h - 0.1, -2.3)), '#24140f', 0.3);
  }
  else B.add('matte', T(box(inner, h, 0.2, 0, y0, -0.16)), C.cream, aoWall);
  // frame: ground rail (dichu), sill rail, head rail, the two posts (lizheng) against the columns
  B.add('lacquer', T(box(inner, 0.3, 0.18, 0, y0, -0.02)), C.redDk, 0.85);
  B.add('lacquer', T(box(inner, 0.16, 0.16, 0, y0 + sill, -0.02)), C.red, aoWall);
  B.add('lacquer', T(box(inner, 0.2, 0.16, 0, y0 + h - 0.6, -0.02)), C.red, 0.7);
  for (const s of [-1, 1]) B.add('lacquer', T(box(0.16, h, 0.16, s * (inner / 2 - 0.08), y0, -0.02)), C.red, aoWall);
  if (fill === 'window') {
    const ww = Math.min(o.winW ?? inner * 0.62, inner - 0.5), wh = o.winH ?? Math.min(2.0, h - sill - 1.0);
    window_(B, yaw, mid.x + out.x * 0.07, y0 + sill + 0.16 + 0.15, mid.y + out.y * 0.07, ww, wh);
  } else if (fill === 'door') {
    door(B, yaw, mid.x + out.x * -0.1, y0, mid.y + out.y * -0.1, Math.min(inner - 0.3, 2.6), Math.min(h - 0.9, 4.0));
  }
}

/** Tang barred window (zhiling chuang): a red frame and upright green bars of triangular section */
export function window_(B: Batch, yaw: number, x: number, y: number, z: number, w: number, h: number) {
  const T = (g: THREE.BufferGeometry) => g.applyMatrix4(new THREE.Matrix4().makeRotationY(yaw).setPosition(x, 0, z));
  // frame
  B.add('lacquer', T(box(w + 0.28, 0.14, 0.14, 0, y - 0.14, 0.02)), C.red, 0.85);
  B.add('lacquer', T(box(w + 0.28, 0.14, 0.14, 0, y + h, 0.02)), C.red, 0.7);
  for (const s of [-1, 1]) B.add('lacquer', T(box(0.14, h, 0.14, s * (w / 2 + 0.07), y, 0.02)), C.red, 0.8);
  // dark glazing behind, then the bars (instanced): 9 cm pitch, as in Tang barred windows
  B.add('windowGlow', T(box(w, h, 0.02, 0, y, -0.08)), '#2a2420', 0.6); // paper / glass behind the bars, lit from inside at night
  const putBar = B.proto('winBar', 'bars', winBar(), false);
  const n = Math.max(5, Math.round(w / 0.09));
  const m0 = new THREE.Matrix4().makeRotationY(yaw);
  const col = new THREE.Color(C.green);
  for (let i = 0; i < n; i++) {
    const lx = -w / 2 + ((i + 0.5) * w) / n;
    const m = new THREE.Matrix4().makeTranslation(lx, 0, 0).premultiply(m0).premultiply(new THREE.Matrix4().makeTranslation(x, y, z));
    m.multiply(new THREE.Matrix4().makeScale(1, h, 1));
    putBar(m, col);
  }
  // a cross rail at a third
  B.add('lacquer', T(box(w, 0.06, 0.07, 0, y + h * 0.62, 0.0)), C.green, 0.85);
}
function winBar() {
  // triangular-section bar (pozi ling), 1 m tall (scaled), point facing out
  const s = new THREE.Shape();
  s.moveTo(-0.022, 0); s.lineTo(0.022, 0); s.lineTo(0, 0.035); s.closePath();
  const g = new THREE.ExtrudeGeometry(s, { depth: 1, bevelEnabled: false });
  g.rotateX(-Math.PI / 2); // extrude along +y
  g.translate(0, 0, -0.03);
  return g;
}

/** Plank double door: red leaves, nine rows of gilt bronze studs, lion-mask knockers with rings */
export function door(B: Batch, yaw: number, x: number, y: number, z: number, w: number, h: number, open = true) {
  const T = (g: THREE.BufferGeometry) => g.applyMatrix4(new THREE.Matrix4().makeRotationY(yaw).setPosition(x, 0, z));
  // frame: posts, lintel with two door-hairpins (menzan), threshold
  for (const s of [-1, 1]) B.add('lacquer', T(box(0.2, h + 0.3, 0.26, s * (w / 2 + 0.1), y, 0.02)), C.red, 0.8);
  B.add('lacquer', T(box(w + 0.6, 0.32, 0.3, 0, y + h, 0.02)), C.red, 0.7);
  B.add('stoneClean', T(box(w + 0.4, 0.2, 0.4, 0, y, 0.05)), C.granite, 0.85);
  for (const s of [-1, 1]) {
    const hp = new THREE.CylinderGeometry(0.1, 0.1, 0.1, 6);
    hp.rotateX(Math.PI / 2);
    hp.translate(s * w * 0.22, y + h + 0.16, 0.2);
    B.add('gold', T(hp), '#ffffff', 1, 'metric');
  }
  // leaves: open by day and into the evening (2025-03-02 and 2024-05-14 photographs: the three openings
  // show the dark hall), swung in 80 degrees on their hinges at the posts; planks with faint joints
  const leaf = w / 2 - 0.01;
  const ang = open ? (80 * Math.PI) / 180 : 0;
  for (const s of [-1, 1]) {
    // hinge at the post, the leaf swung into the hall
    const hx = s * (w / 2), hz = -0.065;
    const H = new THREE.Matrix4().makeTranslation(hx, 0, hz).multiply(new THREE.Matrix4().makeRotationY(-s * ang)).multiply(new THREE.Matrix4().makeTranslation(-hx, 0, -hz));
    const T = (g: THREE.BufferGeometry) => g.applyMatrix4(H).applyMatrix4(new THREE.Matrix4().makeRotationY(yaw).setPosition(x, 0, z));
    B.add('lacquer', T(box(leaf, h - 0.2, 0.09, s * (leaf / 2 + 0.01), y + 0.2, -0.02)), C.red, (p) => 0.6 + 0.4 * THREE.MathUtils.smoothstep(p.y - y, 0, 1.2));
    // studs: 9 rows x 5, hemispheres on short necks
    const putStud = B.proto('doorStud', 'gold', stud(), false);
    for (let r = 0; r < 9; r++)
      for (let c = 0; c < 5; c++) {
        const lx = s * (0.01 + leaf * (0.14 + (0.72 * c) / 4)), ly = y + 0.2 + (h - 0.2) * (0.1 + (0.8 * r) / 8);
        const m = new THREE.Matrix4().makeTranslation(lx, ly, 0.025).premultiply(H).premultiply(new THREE.Matrix4().makeRotationY(yaw)).premultiply(new THREE.Matrix4().makeTranslation(x, 0, z));
        putStud(m, new THREE.Color('#fff4dc'));
      }
    // lion-mask knocker (pushou) with its ring
    const mask = new THREE.SphereGeometry(0.13, 12, 8);
    mask.scale(1, 1.1, 0.4);
    mask.translate(s * 0.22, y + h * 0.48, 0.05);
    B.add('gold', T(mask), '#e8c98a', 1, 'metric');
    const ring = new THREE.TorusGeometry(0.1, 0.014, 6, 20);
    ring.translate(s * 0.22, y + h * 0.48 - 0.16, 0.09);
    B.add('gold', T(ring), '#e8c98a', 1, 'metric');
  }
}
function stud() {
  const g = new THREE.SphereGeometry(0.032, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2);
  g.rotateX(Math.PI / 2);
  return g;
}

// ------------------------------------------------------------------ balustrades and steps

/**
 * Tang balustrade (goulan) along a to b: posts with jewel finials at `post` spacing, a handrail on
 * small bottle-necked struts, a carved panel band and a base rail. `mat` 'stone' or 'lacquer'.
 */
export function balustrade(B: Batch, a: THREE.Vector2, b: THREE.Vector2, y: number, o: { mat?: 'stone' | 'lacquer'; h?: number; post?: number; tint?: string; lite?: boolean } = {}) {
  const mat = o.mat ?? 'stone', h = o.h ?? 1.05, L = a.distanceTo(b);
  const dir = b.clone().sub(a).divideScalar(L);
  const yaw = Math.atan2(-dir.y, dir.x); // local x along the rail
  const tint = o.tint ?? (mat === 'stone' ? C.granite : C.red);
  const n = Math.max(1, Math.round(L / (o.post ?? 1.6)));
  const toW = (lx: number, ly: number, lz: number) => new THREE.Matrix4().makeRotationY(yaw).setPosition(a.x, 0, a.y).multiply(new THREE.Matrix4().makeTranslation(lx, ly, lz));
  const sx = mat === 'stone' ? 1 : 0.75;
  const rail = (hh: number, ww: number, ly: number, col = tint, m = mat) => { const g = new THREE.BoxGeometry(L, hh, ww); g.translate(L / 2, ly + hh / 2, 0); g.applyMatrix4(toW(0, 0, 0)); B.add(m, g, col, 0.9); };
  rail(0.16 * sx, 0.24 * sx, y); // base (difu)
  rail(0.08 * sx, 0.1 * sx, y + h * 0.42); // panel top rail (pentuo)
  rail(0.08 * sx, 0.12 * sx, y + h - 0.08 * sx); // handrail (xunzhang)
  // panel band: solid with a sunk panel per bay
  {
    const g = new THREE.BoxGeometry(L, h * 0.42 - 0.16 * sx, 0.07 * sx);
    g.translate(L / 2, y + 0.16 * sx + (h * 0.42 - 0.16 * sx) / 2, 0);
    g.applyMatrix4(toW(0, 0, 0));
    B.add(mat, g, tint, (p) => 0.75 + 0.25 * THREE.MathUtils.clamp((p.y - y) / 0.4, 0, 1));
  }
  if (o.lite) return; // mid level: rails and panel band only
  const putPost = B.proto('balPost' + mat + sx, mat, balPost(h * 1.18, 0.2 * sx));
  const putStrut = B.proto('balStrut' + mat + sx, mat, balStrut(h * 0.58 - 0.1 * sx, 0.06 * sx));
  const col = new THREE.Color(tint);
  for (let i = 0; i <= n; i++) {
    putPost(toW((L * i) / n, y, 0), col);
    if (i < n) for (const f of [0.33, 0.67]) putStrut(toW((L * (i + f)) / n, y + h * 0.42 + 0.08 * sx, 0), col);
  }
}
function balPost(h: number, w: number) {
  const parts: THREE.BufferGeometry[] = [new THREE.BoxGeometry(w, h * 0.82, w).translate(0, h * 0.41, 0)];
  // lotus-bud jewel finial
  const prof: [number, number][] = [[w * 0.55, 0], [w * 0.62, w * 0.12], [w * 0.4, w * 0.25], [w * 0.5, w * 0.45], [w * 0.42, w * 0.7], [w * 0.2, w * 0.95], [0.001, w * 1.1]];
  parts.push(new THREE.LatheGeometry(prof.map(([r, yy]) => new THREE.Vector2(r, yy)), 10).translate(0, h * 0.82, 0));
  return mergeIndexed(parts);
}
function balStrut(h: number, w: number) {
  // bottle-necked strut (yingxiang): a swelling under the handrail
  const prof: [number, number][] = [[w * 0.5, 0], [w * 0.5, h * 0.55], [w * 0.8, h * 0.72], [w * 0.95, h * 0.85], [w * 0.6, h], [0.001, h]];
  return new THREE.LatheGeometry(prof.map(([r, yy]) => new THREE.Vector2(r, yy)), 8);
}

/** A flight of granite steps rising towards -z (towards the building) from its front edge at z0 */
export function steps(B: Batch, x: number, z0: number, w: number, y0: number, rise: number, n: number, tread = 0.34) {
  const r = rise / n;
  for (let i = 0; i < n; i++) {
    const zf = z0 - i * tread;
    const depth = (n - i) * tread + 0.2;
    // each step a separate stone with a slight nosing and an arris
    B.add('stone', box(w, r * (i + 1) - 0.005, depth, x, y0, zf - depth / 2), C.granite, (p) => (p.y < y0 + 0.05 ? 0.75 : 0.97));
    B.add('stone', box(w + 0.01, 0.012, 0.03, x, y0 + r * (i + 1) - 0.017, zf + 0.005), C.graniteDk, 0.9);
  }
}

// ------------------------------------------------------------------ lanterns, urn

/** Big red palace lantern (CNY), hung from a cord: silk drum on ribs, gilt caps, red tassel */
export function lantern(B: Batch, x: number, y: number, z: number, d: number) {
  const putBody = B.proto('lanternBody', 'lantern', lanternBody());
  const putCaps = B.proto('lanternCaps', 'lanternGold', lanternCaps());
  const m = place(x, y, z, 0, 0, 0, d);
  putBody(m, new THREE.Color('#d0261c'));
  putCaps(m, new THREE.Color('#ffffff'));
}
function lanternBody() {
  // unit lantern 1 m across: an oblate silk drum with 16 ribs pressed in, tassel below
  const prof: [number, number][] = [];
  for (let i = 0; i <= 16; i++) { const t = i / 16, a = -Math.PI / 2 + Math.PI * t; prof.push([0.13 + 0.37 * Math.cos(a), 0.4 * Math.sin(a)]); }
  const g = new THREE.LatheGeometry(prof.map(([r, yy]) => new THREE.Vector2(r, yy)), 48);
  const P = g.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < P.count; i++) {
    const px = P.getX(i), pz = P.getZ(i), a = Math.atan2(pz, px);
    const s = 1 - 0.025 * Math.abs(Math.sin(a * 8)) ** 0.3;
    P.setXYZ(i, px * s, P.getY(i), pz * s);
  }
  g.computeVertexNormals();
  // tassel: a bundle of threads as a fluted cone
  const t = new THREE.CylinderGeometry(0.05, 0.11, 0.55, 16, 1, true);
  t.translate(0, -0.75, 0);
  return mergeIndexed([g, t]);
}
function lanternCaps() {
  const cap = (y: number, s: number) => new THREE.CylinderGeometry(0.15, 0.16, 0.08, 20).scale(1, s, 1).translate(0, y, 0);
  const knot = new THREE.SphereGeometry(0.06, 10, 6).translate(0, -0.47, 0);
  const cord = new THREE.CylinderGeometry(0.008, 0.008, 1.2, 4).translate(0, 1.0, 0);
  return mergeIndexed([cap(0.42, 1), cap(-0.42, 1), knot, cord]);
}

/** Bronze incense urn (ding) on a granite plinth: round belly, two upright handles, three legs, a pierced lid */
export function incenseUrn(B: Batch, x: number, z: number, y0: number, s = 1) {
  B.add('stone', box(1.6 * s, 0.45 * s, 1.6 * s, x, y0, z), C.granite, (p) => (p.y < y0 + 0.08 ? 0.75 : 0.95));
  const yb = y0 + 0.45 * s;
  const prof: [number, number][] = [[0.0, 0.32], [0.42, 0.32], [0.58, 0.45], [0.64, 0.62], [0.6, 0.8], [0.52, 0.88], [0.56, 0.92], [0.56, 0.96], [0.48, 0.96], [0.46, 0.9]];
  B.add('bronze', lathe(prof.map(([r, yy]) => [r * s, yy * s] as [number, number]), 32, x, yb, z), C.bronze, (p) => 0.7 + 0.3 * THREE.MathUtils.clamp((p.y - yb) / s, 0, 1), 'keep');
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2 + 0.5;
    const leg = new THREE.CylinderGeometry(0.06 * s, 0.09 * s, 0.4 * s, 10);
    leg.translate(x + Math.cos(a) * 0.38 * s, yb + 0.2 * s, z + Math.sin(a) * 0.38 * s);
    B.add('bronze', leg, C.bronze, 0.8);
  }
  for (const sx of [-1, 1]) {
    const h = new THREE.TorusGeometry(0.16 * s, 0.035 * s, 8, 16, Math.PI);
    h.translate(x + sx * 0.42 * s, yb + 0.98 * s, z);
    B.add('bronze', h, C.bronze, 0.9);
  }
  // sand and the stubs of joss sticks
  B.add('matte', box(0.9 * s, 0.02, 0.9 * s, x, yb + 0.9 * s, z), '#8f8170', 0.8);
  const putStick = B.proto('joss', 'matte', new THREE.CylinderGeometry(0.004, 0.004, 0.2, 4).translate(0, 0.1, 0), false);
  let seed = 7;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < 60; i++) {
    const a = rnd() * Math.PI * 2, r = Math.sqrt(rnd()) * 0.38 * s;
    putStick(place(x + Math.cos(a) * r, yb + 0.91 * s, z + Math.sin(a) * r, 0, (rnd() - 0.5) * 0.3, (rnd() - 0.5) * 0.3, 0.6 + rnd() * 0.8), new THREE.Color(rnd() < 0.7 ? '#b8322a' : '#c9a35e'));
  }
}

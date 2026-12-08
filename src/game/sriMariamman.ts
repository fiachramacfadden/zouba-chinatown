import * as THREE from 'three';
import { Kit, templeMaterials, registerNightGlow, type AddOpts } from './templeKit';
import { SculptBatch, TierLOD, sculptLib, sculptMaterial, gfxTier, weatheredPlaster, type SculptLib } from './landmarkSculpt';
import { releaseAfterUpload } from './gpuMemory';

/**
 * Sri Mariamman Temple, 244 South Bridge Rd: the six-tier gopuram (1925; last repainted for the 2023
 * consecration), its slate-grey rusticated gateway storey with the bell-hung timber doors, and the
 * cream compound wall with the maroon cornice, lean-to tiled roofs, lions and bulls.
 *
 * Built to dated photographs (docs/realism/LANDMARK_REFS.md): front elevation 2026-01-10, gateway
 * 2023-11-09 and 2026-11-23, street views 2024-10-25. The statuary is sculpted offline
 * (tools/landmarks) and merged here into one mesh per level of detail.
 */
type Ring = [number, number][];
const SLATE = '#98a5b6', SLATE_DK = '#8792a2', CREAM = '#ece4d0', MAROON = '#7d2a27', TIMBER = '#8c4a27';
const DEEP = ['#7a1f24', '#23408e', '#0f6e58', '#6a2a7c', '#8c3a16', '#1f5f8a'];
const TRIM = { lattice: [0, 128, 8], kapota: [128, 192, 16], petal: [192, 256, 16], bead: [256, 288, 32], flower: [288, 352, 16], bands: [352, 384, 1], rosette: [384, 512, 4] } as const;

function mulberry(a: number) {
  return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

let mats: Record<string, THREE.Material> | null = null;
function materials() {
  if (mats) return mats;
  const tm = templeMaterials();
  const lo = gfxTier() === 'low' ? '_lo' : '';
  const L = new THREE.TextureLoader();
  const map = L.load(`/textures/landmarks/smtrim_color${lo}.jpg`);
  map.colorSpace = THREE.SRGBColorSpace; map.wrapS = THREE.RepeatWrapping; map.anisotropy = 8;
  const normalMap = L.load(`/textures/landmarks/smtrim_normal${lo}.jpg`);
  normalMap.wrapS = THREE.RepeatWrapping; normalMap.anisotropy = 4;
  releaseAfterUpload(map); releaseAfterUpload(normalMap);
  const trim = new THREE.MeshStandardMaterial({ vertexColors: true, map, normalMap, normalScale: new THREE.Vector2(1.2, 1.2), roughness: 0.5, emissive: '#ffffff', emissiveMap: map, emissiveIntensity: 0 });
  registerNightGlow(trim, 0, 0.4);
  // gloss enamel over stucco (tower mouldings), satin masonry paint (gateway), varnished teak (doors), polished brass
  const enamel = (tm.painted as THREE.MeshStandardMaterial).clone(); enamel.roughness = 0.5; enamel.emissive = new THREE.Color('#ffffff'); enamel.emissiveIntensity = 0;
  const masonry = weatheredPlaster(tm.painted as THREE.MeshStandardMaterial, 0.45); masonry.roughness = 0.78; // painted render: fine joints, rain streaks
  const teak = (tm.timber as THREE.MeshStandardMaterial).clone(); teak.roughness = 0.38; teak.envMapIntensity = 1.1;
  const brass = (tm.gold as THREE.MeshStandardMaterial).clone(); brass.roughness = 0.32; brass.normalScale = new THREE.Vector2(0.15, 0.15);
  teak.emissive = new THREE.Color('#ffd9a8'); teak.emissiveMap = teak.map; registerNightGlow(teak, 0.03, 0.12);
  brass.emissive = new THREE.Color('#8a6420'); registerNightGlow(brass, 0.04, 0.25);
  mats = { ...tm, smTrim: trim, enamel, masonry, teak, brass, plaster: weatheredPlaster(tm.render as THREE.MeshStandardMaterial, 0.8) };
  return mats;
}

interface Face { ax: THREE.Vector3; an: THREE.Vector3; yaw: number }
const FACES: Face[] = [
  { ax: new THREE.Vector3(1, 0, 0), an: new THREE.Vector3(0, 0, 1), yaw: 0 },
  { ax: new THREE.Vector3(0, 0, -1), an: new THREE.Vector3(1, 0, 0), yaw: Math.PI / 2 },
  { ax: new THREE.Vector3(-1, 0, 0), an: new THREE.Vector3(0, 0, -1), yaw: Math.PI },
  { ax: new THREE.Vector3(0, 0, 1), an: new THREE.Vector3(-1, 0, 0), yaw: -Math.PI / 2 },
];
/** box in a face frame: centre (u along the face, y base, n outward) */
function fbox(kit: Kit, key: string, f: Face, u: number, y: number, n: number, su: number, sy: number, sn: number, o: AddOpts = {}) {
  const g = new THREE.BoxGeometry(su, sy, sn);
  g.rotateY(f.yaw);
  g.translate(f.ax.x * u + f.an.x * n, y + sy / 2, f.ax.z * u + f.an.z * n);
  return kit.add(key, g, o);
}
/** quad p0-p1 (bottom edge, left to right seen from outside) raised to q1-q0, mapped to a trim row; motif = metres per motif */
function trimQuad(kit: Kit, p0: THREE.Vector3, p1: THREE.Vector3, q1: THREE.Vector3, q0: THREE.Vector3, row: keyof typeof TRIM, motif: number, vertical = false, cell = -1) {
  const [y0, y1, n] = TRIM[row];
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute([p0.x, p0.y, p0.z, p1.x, p1.y, p1.z, q1.x, q1.y, q1.z, q0.x, q0.y, q0.z], 3));
  const vt = 1 - (y0 + 0.75) / 512, vb = 1 - (y1 - 0.75) / 512;
  const per = 0.5 / n; // u per motif
  let uv: number[];
  if (cell >= 0) { const u0 = cell * per + 0.0015, u1 = (cell + 1) * per - 0.0015; uv = [u0, vb, u1, vb, u1, vt, u0, vt]; }
  else if (vertical) { // band runs up the quad: u follows the height
    const len = p0.distanceTo(q0); const u1 = (len / motif) * per;
    uv = [0, vb, 0, vt, u1, vt, u1, vb];
  } else {
    const off = Math.round(((p0.x + p0.z) / motif)) * per;
    const ub = (p0.distanceTo(p1) / motif) * per, utl = (q0.distanceTo(p0) > 1e-6 ? ((q0.clone().sub(p0).dot(p1.clone().sub(p0).normalize())) / motif) * per : 0), ut = (q0.distanceTo(q1) / motif) * per;
    uv = [off, vb, off + ub, vb, off + utl + ut, vt, off + utl, vt];
  }
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex([0, 1, 2, 0, 2, 3]);
  g.computeVertexNormals();
  return kit.add('smTrim', g, { uv: 'keep', tint: '#ffffff' });
}
/** four trapezoids joining rectangle (w0 x d0 at y0) to (w1 x d1 at y1), centred on the axis */
function band(kit: Kit, key: string, w0: number, d0: number, y0: number, w1: number, d1: number, y1: number, o: AddOpts & { row?: keyof typeof TRIM; motif?: number } = {}) {
  for (const f of FACES) {
    const along0 = f.yaw % Math.PI === 0 ? w0 / 2 : d0 / 2, out0 = f.yaw % Math.PI === 0 ? d0 / 2 : w0 / 2;
    const along1 = f.yaw % Math.PI === 0 ? w1 / 2 : d1 / 2, out1 = f.yaw % Math.PI === 0 ? d1 / 2 : w1 / 2;
    const P = (u: number, y: number, n: number) => new THREE.Vector3(f.ax.x * u + f.an.x * n, y, f.ax.z * u + f.an.z * n);
    const p0 = P(-along0, y0, out0), p1 = P(along0, y0, out0), q1 = P(along1, y1, out1), q0 = P(-along1, y1, out1);
    if (o.row) trimQuad(kit, p0, p1, q1, q0, o.row, o.motif ?? 0.2);
    else {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute([p0.x, p0.y, p0.z, p1.x, p1.y, p1.z, q1.x, q1.y, q1.z, q0.x, q0.y, q0.z], 3));
      g.setIndex([0, 1, 2, 0, 2, 3]);
      g.computeVertexNormals();
      kit.add(key, g, o);
    }
  }
}
/** stepped moulding round a rectangle: profile = [extra half-width, height] pairs from the bottom up */
function mould(kit: Kit, key: string, w: number, d: number, y: number, profile: [number, number][], o: AddOpts = {}) {
  let yy = y;
  for (let i = 0; i < profile.length; i++) {
    const [e, h] = profile[i];
    const prev = i ? profile[i - 1][0] : e, next = i < profile.length - 1 ? profile[i + 1][0] : e;
    band(kit, key, w + 2 * e, d + 2 * e, yy, w + 2 * e, d + 2 * e, yy + h, o);
    if (prev < e) band(kit, key, w + 2 * e, d + 2 * e, yy, w + 2 * prev, d + 2 * prev, yy, o); // soffit (faces down)
    if (next < e) band(kit, key, w + 2 * e, d + 2 * e, yy + h, w + 2 * next, d + 2 * next, yy + h, o); // top
    yy += h;
  }
  return yy;
}
const lathe = (pts: [number, number][], seg = 12) => new THREE.LatheGeometry(pts.map(([r, h]) => new THREE.Vector2(r, h)), seg);

interface Placement { id: string; m: THREE.Matrix4; mirror: boolean }
const place = (list: Placement[], id: string, x: number, y: number, z: number, yaw: number, s: number, mirror = false) => {
  list.push({ id, m: new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), yaw), new THREE.Vector3(s, s, s)), mirror });
};
/** one TierLOD of merged statuary; placements are in the parent's frame, the LOD sits at `centre` */
function statuary(lib: SculptLib, list: Placement[], centre: THREE.Vector3, near = 40, far = 115, tris?: Record<string, number>): THREE.Object3D {
  // full sculpts only near and never on the low tier; the far level takes over early there (docs/perf/BUDGETS.md)
  const lod = new TierLOD(undefined, true, { low: [0, 0, 12], medium: [0, near * 0.7, far * 0.85], high: [0, near, far] });
  lod.position.copy(centre);
  const shift = new THREE.Matrix4().makeTranslation(-centre.x, -centre.y, -centre.z);
  const mat = sculptMaterial('mariamman');
  const dist = [0, near, far];
  for (const L of [0, 1, 2] as const) {
    const b = new SculptBatch(lib, L);
    for (const p of list) b.add(p.id, shift.clone().multiply(p.m), p.mirror);
    if (tris) tris['lod' + L] = (tris['lod' + L] ?? 0) + Math.round(b.tris);
    lod.addLevel(b.build(mat, L === 0), dist[L]);
  }
  return lod;
}

const W = 7.4, D = 5.0, BASE = 6.3;
const TIERS = 6;

/** The gopuram in its own frame: x along the frontage, +z out to South Bridge Rd, ground at y = 0. */
function buildGopuram(lib: SculptLib | null, tris: Record<string, number>): THREE.Group {
  const grp = new THREE.Group();
  const M = materials();
  const hi = new Kit(), lo = new Kit(), both = new Kit();
  const rnd = mulberry(7);
  const figs: Placement[] = [];

  // ---- gateway storey: slate-grey painted ashlar, stepped plinth, corner piers, moulded cornice ----
  const ao = (y0: number, h: number, a = 0.78): AddOpts['ao'] => (p) => a + (1 - a) * Math.min(1, Math.max(0, (p.y - y0) / h));
  // solid core either side of the passage and over it (the passage itself stays open)
  for (const sx of [-1, 1]) both.box('masonry', (W - 0.3 - 3.0) / 2, BASE - 0.3, D - 0.3, sx * ((W - 0.3 + 3.0) / 4), 0, 0, { tint: SLATE_DK, ao: 0.8 });
  both.box('masonry', 3.0, BASE - 0.3 - 5.25, D - 0.3, 0, 5.25, 0, { tint: SLATE_DK, ao: 0.8 });
  mould(both, 'masonry', W, D, 0, [[0.34, 0.26], [0.26, 0.2], [0.34, 0.1], [0.2, 0.22], [0.12, 0.14]], { tint: SLATE, ao: ao(0, 0.9, 0.7) });
  const DOOR_W = 3.0, DOOR_H = 5.25, PIER = 1.05;
  const courses = Math.round((BASE - 0.92 - 0.75) / 0.44), ch = (BASE - 0.92 - 0.75) / courses;
  for (const f of FACES) {
    const half = (f.yaw % Math.PI === 0 ? W : D) / 2, out = (f.yaw % Math.PI === 0 ? D : W) / 2;
    const portal = f.yaw % Math.PI === 0;
    // rusticated courses: every block is its own stone, V-jointed, staggered bond
    for (let c = 0; c < courses; c++) {
      const y = 0.92 + c * ch;
      const nb = Math.max(2, Math.round((2 * half) / 0.92)), bl = (2 * half) / nb;
      for (let i = -1; i < nb; i++) {
        let u0 = -half + (i + (c % 2 ? 0.5 : 0)) * bl, u1 = u0 + bl;
        u0 = Math.max(u0, -half); u1 = Math.min(u1, half);
        if (u1 - u0 < 0.05) continue;
        const segs: [number, number][] = portal && y < DOOR_H ? [[u0, Math.min(u1, -DOOR_W / 2)], [Math.max(u0, DOOR_W / 2), u1]] : [[u0, u1]];
        for (const [a, b] of segs) {
          if (b - a < 0.05) continue;
          const pier = (a + b) / 2 < -half + PIER || (a + b) / 2 > half - PIER;
          const g = fbox(hi, 'masonry', f, (a + b) / 2, y + 0.006, out + (pier ? 0.115 : 0.045), b - a - 0.012, ch - 0.012, 0.05, { tint: SLATE, jitter: 0.03, ao: ao(0, BASE, 0.86) });
          void g;
        }
      }
    }
    // far / mid: plain faces in the block plane
    for (const [a, b] of (portal ? [[-half, -DOOR_W / 2], [DOOR_W / 2, half]] : [[-half, half]]) as [number, number][]) fbox(lo, 'masonry', f, (a + b) / 2, 0.92, out + 0.03, b - a, BASE - 0.92 - 0.75, 0.08, { tint: SLATE, ao: ao(0, BASE, 0.86) });
    if (portal) {
      fbox(lo, 'masonry', f, 0, DOOR_H, out + 0.03, DOOR_W, BASE - 0.75 - DOOR_H, 0.08, { tint: SLATE });
      // portal: plain lintel block over a deep reveal, the porch ceiling and floor
      fbox(both, 'masonry', f, 0, DOOR_H, out - 0.5, DOOR_W + 0.1, 0.3, 1.1, { tint: SLATE_DK, ao: 0.75 });
      for (const sx of [-1, 1]) fbox(both, 'masonry', f, sx * (DOOR_W / 2 + 0.02), 0, out - 0.6, 0.06, DOOR_H, 1.3, { tint: SLATE, ao: ao(0, DOOR_H, 0.6) });
      fbox(both, 'granite', f, 0, 0, out - 0.2, DOOR_W + 0.5, 0.16, 1.9, { tint: '#8d8a84' });
      fbox(both, 'granite', f, 0, 0, out + 0.75, DOOR_W + 1.0, 0.08, 0.5, { tint: '#8d8a84' });
    }
  }
  // entablature: frieze, then a three-step cornice
  let y = mould(both, 'masonry', W, D, BASE - 0.75, [[0.1, 0.16], [0.05, 0.2], [0.16, 0.08], [0.28, 0.1], [0.4, 0.13], [0.46, 0.08]], { tint: SLATE, ao: ao(BASE - 0.75, 0.75, 0.72) });
  both.box('masonry', W + 0.92, 0.02, D + 0.92, 0, y - 0.01, 0, { tint: SLATE_DK });

  // ---- timber doors (front): two leaves of coffered teak, a brass bell hanging from the boss of every panel ----
  {
    const f = FACES[0], zf = D / 2 - 0.62;
    const LW = 1.42, LH = 5.05, COLS = 3, ROWS = 13;
    fbox(both, 'void', f, 0, 0.16, zf - 0.7, DOOR_W, DOOR_H - 0.16, 0.1, { tint: '#120d0a' });
    both.room('void', DOOR_W, DOOR_H - 0.16, D - 2.3, 0, 0.16, 0, { tint: '#2a231c', ao: (p) => 0.25 + 0.5 * Math.max(0, 1 - p.y / 4) });
    // timber frame
    fbox(both, 'teak', f, 0, DOOR_H - 0.18, zf, DOOR_W, 0.18, 0.2, { tint: TIMBER });
    for (const sx of [-1, 1]) fbox(both, 'teak', f, sx * (DOOR_W / 2 - 0.06), 0.16, zf, 0.12, DOOR_H - 0.34, 0.2, { tint: TIMBER });
    const bell = lathe([[0.004, 0], [0.012, -0.004], [0.014, -0.03], [0.03, -0.05], [0.04, -0.085], [0.047, -0.1], [0.04, -0.103], [0.0, -0.09]], 10);
    const boss = lathe([[0.085, 0], [0.085, 0.012], [0.07, 0.02], [0.06, 0.018], [0.05, 0.03], [0.035, 0.03], [0.028, 0.045], [0.0, 0.05]], 14).rotateX(Math.PI / 2);
    const stud = new THREE.SphereGeometry(0.03, 8, 6);
    const leaf = (sx: number, open: number) => {
      // each leaf is built flat (hinge at x = 0, leaf toward +x, face +z), then swung on its hinge
      const hk = new Kit(), bk = new Kit(), lk = new Kit();
      bk.box('teak', LW, LH, 0.07, LW / 2, 0, 0, { tint: TIMBER, ao: (p) => 0.8 + 0.2 * Math.min(1, p.y / 2) });
      lk.box('teak', LW, LH, 0.07, LW / 2, 0, 0.012, { tint: '#8a4f28' });
      const cw = (LW - 0.16) / COLS, chh = (LH - 0.16) / ROWS;
      for (const zs of [1, -1]) {
        for (let r = 0; r <= ROWS; r++) hk.box('teak', LW, 0.07, 0.035, LW / 2, 0.045 + r * chh, zs * 0.05, { tint: TIMBER });
        for (let c = 0; c <= COLS; c++) hk.box('teak', 0.07, LH, 0.035, 0.08 + c * cw, 0, zs * 0.05, { tint: TIMBER });
        for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) {
          const cx = 0.08 + (c + 0.5) * cw, cy = 0.08 + (r + 0.5) * chh;
          // raised field, turned boss and bell
          hk.box('teak', cw - 0.13, chh - 0.13, 0.02, cx, cy - (chh - 0.13) / 2, zs * 0.042, { tint: '#96522a' });
          if (zs > 0) {
            hk.add('teak', boss.clone().translate(cx, cy + 0.02, 0.05), { tint: '#8a4c22' });
            hk.add('brass', bell.clone().translate(cx, cy + 0.012, 0.115), { tint: '#e0b04a' });
            hk.add('brass', new THREE.CylinderGeometry(0.006, 0.006, 0.07, 5).rotateX(Math.PI / 2).translate(cx, cy + 0.02, 0.085), { tint: '#e0b04a' });
          }
        }
      }
      // brass studs down the meeting stile
      for (let r = 0; r < ROWS; r++) hk.add('brass', stud.clone().translate(LW - 0.035, 0.08 + (r + 0.5) * chh, 0.07), { tint: '#e0b04a' });
      const xf = new THREE.Matrix4().makeTranslation(sx * (DOOR_W / 2 - 0.08), 0.18, zf).multiply(new THREE.Matrix4().makeRotationY(open)).multiply(new THREE.Matrix4().makeScale(sx > 0 ? -1 : 1, 1, 1));
      const move = (src: Kit, dst: Kit) => { for (const [k, geos] of src.parts) for (const g of geos) { g.applyMatrix4(xf); if (sx > 0) { const ix = g.index!.array as Uint32Array; for (let i = 0; i < ix.length; i += 3) { const t = ix[i + 1]; ix[i + 1] = ix[i + 2]; ix[i + 2] = t; } g.computeVertexNormals(); } dst.add(k, g, { uv: 'keep' }); } };
      move(hk, hi); move(bk, both); move(lk, lo);
    };
    leaf(-1, 0); // left leaf closed
    leaf(1, -1.42); // right leaf folded back into the passage: the temple is open
    // notice plaque on the right pier, heritage panel on the left
    const sign = new THREE.Mesh(new THREE.PlaneGeometry(1.25, 0.86), new THREE.MeshStandardMaterial({ map: noticeTexture(), roughness: 0.6 }));
    sign.position.set(W / 2 - PIER / 2 - 0.35, 2.25, D / 2 + 0.145); grp.add(sign);
    hi.box('brass', 1.29, 0.9, 0.015, W / 2 - PIER / 2 - 0.35, 1.8, D / 2 + 0.135, { tint: '#d8d8d4' });
    hi.box('teak', 0.46, 1.25, 0.03, -DOOR_W / 2 - 0.52, 1.0, D / 2 + 0.15, { tint: '#5a3a22' });
    hi.box('masonry', 0.38, 1.13, 0.012, -DOOR_W / 2 - 0.52, 1.06, D / 2 + 0.168, { tint: '#b3a888' });
  }
  // back portal: closed plain timber
  fbox(both, 'teak', FACES[2], 0, 0.16, D / 2 - 0.9, DOOR_W, DOOR_H - 0.16, 0.1, { tint: TIMBER });

  // ---- floodlights on the cornice (the tower is lit from its own ledge) ----
  for (const [fx, fz] of [[-W / 2 - 0.3, D / 2 + 0.3], [W / 2 + 0.3, D / 2 + 0.3], [-1.6, D / 2 + 0.36], [1.6, D / 2 + 0.36]] as [number, number][]) {
    hi.box('void', 0.42, 0.3, 0.1, fx, BASE + 0.28, fz, { tint: '#15171a', ry: fx < -2 ? 0.5 : fx > 2 ? -0.5 : 0 });
    hi.box('void', 0.04, 0.28, 0.04, fx, BASE, fz, { tint: '#15171a' });
  }

  // ---- six diminishing tiers ----
  y = BASE;
  both.box('masonry', W + 0.3, 0.12, D + 0.3, 0, y, 0, { tint: SLATE_DK });
  y += 0.12;
  let w = W - 0.1, d = D - 0.1;
  const pick = <T,>(a: T[]) => a[Math.floor(rnd() * a.length)];
  const DVARA = ['dvaraA', 'dvaraB', 'dvaraC', 'dvaraD', 'dvaraE', 'dvaraF'], DEITY = ['deityA', 'deityB', 'deityC', 'deityD', 'deityE', 'ganeshaA', 'ganeshaB'];
  const CORNER = ['fseatA', 'fseatB', 'fseatC', 'fseatD', 'warA', 'warB', 'warC'], ATT = ['attA', 'attB', 'attC', 'attD'];
  const KIRTI = ['kirtiA', 'kirtiB', 'kirtiC'];
  let dv = 0, de = 0, co = 0;
  for (let k = 0; k < TIERS; k++) {
    const h = 1.62 - k * 0.1, s = h / 1.62;
    const wallH = h - 0.4;
    const ww = w - 0.95 * s, wd = d - 0.9 * s;
    const deep = DEEP[k % DEEP.length];
    // ledge: painted fillets on the edge, slate top
    band(both, 'smTrim', w + 0.36, d + 0.36, y, w + 0.36, d + 0.36, y + 0.1, { row: 'bands', motif: 1 });
    band(both, 'enamel', w + 0.36, d + 0.36, y + 0.1, ww, wd, y + 0.1, { tint: k === 0 ? SLATE : '#2f7f78', ao: 0.8 });
    const y0 = y + 0.1;
    // recessed wall
    band(both, 'enamel', ww, wd, y0, ww, wd, y0 + wallH, { tint: deep, ao: (p) => 0.55 + 0.4 * ((p.y - y0) / wallH) });
    for (const f of FACES) {
      const front = f.yaw % Math.PI === 0;
      const half = (front ? ww : wd) / 2, out = (front ? wd : ww) / 2;
      const P = (u: number, yy: number, n: number) => new THREE.Vector3(f.ax.x * u + f.an.x * n, yy, f.ax.z * u + f.an.z * n);
      const FP = (id: string, u: number, n: number, sc: number, yawOff = 0, mirror = false, yy = y0) => { const p = P(u, yy, n); place(figs, id, p.x, p.y, p.z, f.yaw + yawOff, sc, mirror); };
      const stand = (wallH * 0.98) / 1.55, sit = (wallH * 0.98) / 1.45;
      // corner pilasters with capitals
      for (const sx of [-1, 1]) {
        fbox(both, 'enamel', f, sx * (half - 0.1 * s), y0, out + 0.03, 0.2 * s, wallH, 0.1, { tint: pick(['#e8607a', '#12a69a', '#f2c230', '#3f86cc']), ao: 0.9 });
        fbox(hi, 'enamel', f, sx * (half - 0.1 * s), y0 + wallH - 0.14 * s, out + 0.05, 0.28 * s, 0.14 * s, 0.14, { tint: '#eab62a' });
        fbox(hi, 'enamel', f, sx * (half - 0.1 * s), y0, out + 0.05, 0.28 * s, 0.1 * s, 0.14, { tint: '#eab62a' });
      }
      if (front) {
        // projecting bay with the dark doorway, flower-painted jambs and a beaded lintel
        const bw = 1.7 * s, dw = 0.92 * s, dh = wallH - 0.16 * s;
        fbox(both, 'enamel', f, -(bw + dw) / 4, y0, out + 0.11, (bw - dw) / 2, wallH, 0.22, { tint: deep, ao: 0.85 });
        fbox(both, 'enamel', f, (bw + dw) / 4, y0, out + 0.11, (bw - dw) / 2, wallH, 0.22, { tint: deep, ao: 0.85 });
        fbox(both, 'enamel', f, 0, y0 + dh, out + 0.11, dw, wallH - dh, 0.22, { tint: '#eab62a' });
        fbox(both, 'void', f, 0, y0, out - 0.25, dw, dh, 0.1, { tint: '#0e1218' });
        for (const sx of [-1, 1]) {
          const a = P(sx * (dw / 2 + 0.2 * s) - 0.1 * s, y0, out + 0.225), b = P(sx * (dw / 2 + 0.2 * s) + 0.1 * s, y0, out + 0.225);
          trimQuad(both, a, b, b.clone().setY(y0 + dh), a.clone().setY(y0 + dh), 'flower', 0.2 * s, true);
          fbox(both, 'enamel', f, sx * (dw / 2 + 0.02), y0, out + 0.06, 0.04, dh, 0.3, { tint: '#12a69a' });
        }
        { const a = P(-bw / 2, y0 + dh, out + 0.226), b = P(bw / 2, y0 + dh, out + 0.226); trimQuad(hi, a, b, b.clone().setY(y0 + dh + 0.09 * s), a.clone().setY(y0 + dh + 0.09 * s), 'bead', 0.06 * s); }
        // wall roundels between the bay and the corners (largest on the lowest tiers)
        const rr = Math.min(0.42 * s, (half - bw / 2) * 0.42) * (k < 2 ? 1 : 0.8);
        for (const sx of [-1, 1]) {
          const cu = sx * (bw / 2 + (half - bw / 2) * 0.5), cy = y0 + wallH * 0.52;
          const a = P(cu - rr, cy - rr, out + 0.012), b = P(cu + rr, cy - rr, out + 0.012);
          trimQuad(both, a, b, b.clone().setY(cy + rr), a.clone().setY(cy + rr), 'rosette', 1, false, (k + (sx > 0 ? 1 : 0) + (f.yaw ? 2 : 0)) % 4);
        }
        // door guardians either side of the bay, deities enthroned in the side bays, attendants between
        const gu = bw / 2 + 0.26 * s;
        FP(DVARA[dv % 6], -gu, out + 0.34 * s, stand, 0, false); FP(DVARA[(dv + 1) % 6], gu, out + 0.34 * s, stand, 0, true); dv += 2;
        const nu = bw / 2 + (half - bw / 2) * 0.56;
        FP(DEITY[de % 7], -nu, out + 0.3 * s, sit, 0.12, false); FP(DEITY[(de + 3) % 7], nu, out + 0.3 * s, sit, -0.12, true); de += 2;
        if (half - bw / 2 > 1.5 * s) { FP(pick(ATT), -(gu + nu) / 2 - 0.05, out + 0.16 * s, stand * 0.78, 0, false); FP(pick(ATT), (gu + nu) / 2 + 0.05, out + 0.16 * s, stand * 0.78, 0, true); }
        // seated figures turned out at the corners
        FP(CORNER[co % 7], -half - 0.08 * s, out + 0.2 * s, sit * 0.98, -0.75, false); FP(CORNER[(co + 4) % 7], half + 0.08 * s, out + 0.2 * s, sit * 0.98, 0.75, true); co += 2;
        if (k === 0) {
          // the crowded lowest tier: uniformed attendants, kneeling mace-bearers, a king under his parasol,
          // Krishna, children, and Gajalakshmi between her elephants on the doorstep
          FP(f.yaw ? 'guardC' : 'guardA', -gu - 0.52, out + 0.5, stand * 1.02, 0.05); FP(f.yaw ? 'guardA' : 'guardB', gu + 0.5, out + 0.52, stand * 1.02, -0.05, true);
          FP('kneelA', gu + 0.25, out + 0.82, stand * 0.95, -0.2); FP('kneelB', -gu - 0.2, out + 0.84, stand * 0.95, 0.2, true);
          FP('king', nu + 0.55, out + 0.62, sit * 0.92, -0.25); FP('krishna', -nu - 0.5, out + 0.66, stand * 0.9, 0.2);
          FP('child', nu - 0.3, out + 0.8, stand * 0.62, -0.1); FP('child', -nu + 0.35, out + 0.8, stand * 0.6, 0.15, true);
          FP('attA', -nu - 0.05, out + 0.72, stand * 0.8, 0.1); FP('attC', nu + 0.05, out + 0.74, stand * 0.8, -0.1, true);
          FP('ascetic', -half - 0.15, out + 0.7, stand * 0.92, -0.5); FP('elder', half + 0.2, out + 0.72, stand * 0.92, 0.5);
          FP('lakshmi', 0, out + 0.62, 0.55, 0); FP('elephant', -0.55, out + 0.62, 0.62, Math.PI / 2 + Math.PI); FP('elephant', 0.55, out + 0.62, 0.62, Math.PI / 2, true);
        }
      } else {
        // side faces: a deity between two standing attendants, seated figures toward the corners
        FP(DEITY[(de + 5) % 7], 0, out + 0.3 * s, sit, 0, k % 2 === 1); de++;
        FP(pick(ATT), -0.62 * s - 0.1, out + 0.22 * s, stand * 0.85, 0.1); FP(pick(DVARA), 0.62 * s + 0.1, out + 0.22 * s, stand * 0.9, -0.1, true);
        if (half > 1.5 * s) { FP(pick(CORNER), -half + 0.4 * s, out + 0.25 * s, sit * 0.9, -0.2); FP(pick(CORNER), half - 0.4 * s, out + 0.25 * s, sit * 0.9, 0.2, true); }
        if (k === 0) { FP('guardB', -half + 0.1, out + 0.72, stand, 0.1); FP('warB', half - 0.3, out + 0.7, sit, -0.1); FP('attD', 0.3, out + 0.8, stand * 0.75, 0); }
        const a = P(-0.36 * s, y0 + wallH * 0.2, out + 0.012), b = P(0.36 * s, y0 + wallH * 0.2, out + 0.012);
        trimQuad(both, a, b, b.clone().setY(y0 + wallH * 0.2 + 0.72 * s), a.clone().setY(y0 + wallH * 0.2 + 0.72 * s), 'rosette', 1, false, (k + 1) % 4);
      }
    }
    // entablature: bead course, lotus cyma swelling out, lattice eave rolling back to the next ledge
    const y1 = y0 + wallH;
    band(both, 'smTrim', ww + 0.04, wd + 0.04, y1 - 0.07 * s, ww + 0.04, wd + 0.04, y1, { row: 'bead', motif: 0.055 * s });
    const wn = w - 0.5, dn = d - 0.34; // the next tier's ledge sits on this eave
    band(both, 'smTrim', ww + 0.04, wd + 0.04, y1, wn + 0.26, dn + 0.26, y1 + 0.13, { row: 'petal', motif: 0.13 * s });
    band(both, 'smTrim', wn + 0.26, dn + 0.26, y1 + 0.13, wn + 0.36, dn + 0.36, y1 + 0.3, { row: 'kapota', motif: 0.17 * s });
    lo.box('enamel', ww, wallH, wd, 0, y0, 0, { tint: deep });
    // crests on the eave: the large one over the doorway, smaller ones over the side bays and at the corners
    const ky = y1 + 0.1;
    for (const f of FACES) {
      const front = f.yaw % Math.PI === 0;
      const halfO = (front ? ww : wd) / 2, outO = (front ? dn : wn) / 2 + 0.2;
      const KP = (u: number, sc: number, yawOff = 0, n = outO) => { const p = new THREE.Vector3(f.ax.x * u + f.an.x * n, ky, f.ax.z * u + f.an.z * n); place(figs, KIRTI[(k + Math.round(Math.abs(u) * 3)) % 3], p.x, p.y, p.z, f.yaw + yawOff, sc); };
      if (front) { KP(0, 1.25 * s); KP(-halfO * 0.62, 0.72 * s); KP(halfO * 0.62, 0.72 * s); }
      else KP(0, 0.95 * s);
      KP(halfO + 0.12 * s, 0.62 * s, Math.PI / 4, outO - 0.06);
    }
    y = y1 + 0.3;
    w -= 0.5; d -= 0.34;
  }

  // ---- barrel-vaulted crown: lattice-tiled vault, crested gables, five gilt kalasams ----
  {
    mould(both, 'enamel', w - 0.1, d - 0.1, y, [[0.18, 0.08], [0.1, 0.1], [0.2, 0.07]], { tint: '#eab62a', ao: 0.85 });
    band(both, 'smTrim', w + 0.3, d + 0.3, y + 0.25, w + 0.02, d + 0.02, y + 0.42, { row: 'petal', motif: 0.14 });
    const y0 = y + 0.42, RL = w, RR = d / 2, RH = 1.25;
    const SEG = 14, pos: number[] = [], uv: number[] = [], idx: number[] = [];
    const [ty0, ty1] = TRIM.lattice;
    for (let i = 0; i <= SEG; i++) {
      const a = (i / SEG) * Math.PI, zz = Math.cos(a) * RR, yy = y0 + Math.sin(a) * RH;
      const arc = (i / SEG) * 2.9;
      for (const [x, u] of [[-RL / 2, 0], [RL / 2, RL]] as [number, number][]) { pos.push(x, yy, zz); uv.push((u / 0.21) * (0.5 / 8), 1 - (ty0 + 1 + ((arc / 0.42) % 2 > 1 ? 2 - ((arc / 0.42) % 2) : (arc / 0.42) % 2) * (ty1 - ty0 - 2)) / 512); }
    }
    for (let i = 0; i < SEG; i++) { const a = i * 2; idx.push(a, a + 1, a + 3, a, a + 3, a + 2); }
    const vg = new THREE.BufferGeometry();
    vg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); vg.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); vg.setIndex(idx); vg.computeVertexNormals();
    both.add('smTrim', vg, { uv: 'keep', tint: '#ffffff' });
    for (const sx of [-1, 1]) {
      // gable: painted tympanum, a broad feathered horseshoe rising clear of the ridge, the kirtimukha at its crown
      const end = new THREE.CircleGeometry(1, 16, 0, Math.PI).scale(RR, RH, 1).rotateY((sx * Math.PI) / 2).translate(sx * RL / 2, y0, 0);
      both.add('enamel', end, { tint: '#2f7f78' });
      const arch = new THREE.TorusGeometry(1, 0.15, 7, 22, Math.PI * 1.08).rotateZ(-Math.PI * 0.04).scale(RR + 0.14, RH + 0.75, 1.5).rotateY((sx * Math.PI) / 2).translate(sx * (RL / 2 + 0.1), y0 - 0.05, 0);
      { const ap = arch.attributes.position as THREE.BufferAttribute; for (let i = 0; i < ap.count; i++) { const t = Math.max(0, (ap.getY(i) - y0) / (RH + 0.75)); ap.setX(i, ap.getX(i) + sx * 0.55 * t * t); } arch.computeVertexNormals(); }
      both.add('enamel', arch, { tint: '#5c7f96', ao: (p) => 0.75 + 0.25 * Math.min(1, (p.y - y0) / RH) });
      const inner = new THREE.TorusGeometry(1, 0.1, 6, 18, Math.PI).scale(RR - 0.22, RH - 0.1, 1.5).rotateY((sx * Math.PI) / 2).translate(sx * (RL / 2 + 0.16), y0, 0);
      hi.add('enamel', inner, { tint: '#e8607a' });
      place(figs, 'kirtiA', sx * (RL / 2 + 0.62), y0 + RH + 0.15, 0, (sx * Math.PI) / 2, 1.5);
      // scrolled tails sweeping out along the eaves
      for (const sz of [-1, 1]) both.add('enamel', new THREE.TorusGeometry(0.28, 0.1, 6, 10, Math.PI * 1.4).rotateY((sx * Math.PI) / 2).translate(sx * (RL / 2 + 0.2), y0 + 0.12, sz * (RR + 0.28)), { tint: '#5c7f96' });
    }
    // central dormer front and back: the largest crest, standing above the ridge line
    for (const sz of [-1, 1]) { place(figs, 'kirtiB', 0, y0 - 0.05, sz * (RR + 0.02), sz > 0 ? 0 : Math.PI, 2.1); both.box('enamel', 1.3, 0.9, 0.5, 0, y0, sz * (RR - 0.28), { tint: '#8a1f24' }); }
    const kal = lathe([[0, 0], [0.2, 0], [0.22, 0.06], [0.12, 0.12], [0.24, 0.24], [0.26, 0.34], [0.14, 0.46], [0.09, 0.5], [0.17, 0.58], [0.1, 0.68], [0.06, 0.74], [0.11, 0.8], [0.05, 0.9], [0.02, 1.1], [0, 1.16]], 14);
    for (let i = 0; i < 5; i++) both.add('brass', kal.clone().scale(0.82, 0.82, 0.82).translate(-RL / 2 + 0.45 + (i * (RL - 0.9)) / 4, y0 + RH - 0.06, 0), { tint: '#f0c040' });
    lo.box('enamel', RL, RH * 0.8, d * 0.8, 0, y0, 0, { tint: '#a8343a' });
    grp.userData.height = y0 + RH + 0.95;
  }

  grp.add(both.build(M));
  const lod = new TierLOD({ low: 0.3, medium: 0.85, high: 1 }, false);
  lod.addLevel(hi.build(M), 0);
  lod.addLevel(lo.build(M, false), 70);
  grp.add(lod);
  tris.gopuramNear = Math.round(both.tris + hi.tris); tris.gopuramFar = Math.round(both.tris + lo.tris);
  if (lib) { const t: Record<string, number> = {}; grp.add(statuary(lib, figs, new THREE.Vector3(0, 9, 0), 42, 120, t)); tris.figures = figs.length; Object.assign(tris, { figLod0: t.lod0, figLod1: t.lod1, figLod2: t.lod2 }); }
  return grp;
}

/** The printed notice on the right-hand pier (wording as on the board, 2023). */
function noticeTexture(): THREE.CanvasTexture {
  const cv = document.createElement('canvas');
  cv.width = 640; cv.height = 440;
  const c = cv.getContext('2d')!;
  c.fillStyle = '#f4f3ee'; c.fillRect(0, 0, 640, 440);
  c.strokeStyle = '#2a2a2a'; c.lineWidth = 3; c.strokeRect(8, 8, 624, 424);
  c.fillStyle = '#1a1a1a'; c.textAlign = 'center';
  c.font = 'bold 30px Arial, sans-serif'; c.fillText('NOTICE', 320, 48);
  c.font = '15px Arial, sans-serif'; c.textAlign = 'left';
  const wrap = (t: string, y: number, lh = 19) => { let line = ''; for (const wd of t.split(' ')) { if (c.measureText(line + wd).width > 584) { c.fillText(line, 28, y); y += lh; line = ''; } line += wd + ' '; } c.fillText(line, 28, y); return y + lh; };
  let y = wrap('Whoever may be the visitor, of whatever creed or religion, this temple has been worshipped for many years.', 82);
  y = wrap('Please feel free to enter by removing your foot wear, before walking freely into the temple surroundings and, if you wish, worshipping at the sanctum with reverence.', y + 4);
  c.font = 'bold 13px Arial, sans-serif'; c.textAlign = 'right'; c.fillText('Sri Mariamman Temple', 612, y + 6); c.fillText('Management Committee', 612, y + 22);
  c.textAlign = 'center'; c.font = 'bold 26px "PingFang SC", "Noto Sans SC", sans-serif'; c.fillText('布告', 320, y + 62);
  c.textAlign = 'left'; c.font = '15px "PingFang SC", "Noto Sans SC", sans-serif';
  c.fillText('长久以来，这座庙宇一直受到各族人士的敬仰。', 28, y + 92); c.fillText('欢迎各位入内参观，进入前请先脱鞋，并请保持肃静。', 28, y + 114);
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  releaseAfterUpload(t);
  return t;
}

export interface MariammanOpts { ring: Ring; offsetRing: (r: Ring, d: number) => Ring; ground: number }

/** vertical / sloped strip between two polylines (same vertex count), for walls and mouldings that follow the outline */
function ringBand(kit: Kit, key: string, ra: Ring, ya: number, rb: Ring, yb: number, skip: (i: number) => boolean, o: AddOpts = {}) {
  const n = ra.length;
  for (let i = 0; i < n; i++) {
    if (skip(i)) continue;
    const j = (i + 1) % n;
    const g = new THREE.BufferGeometry();
    // outline runs clockwise seen from above (outward normal on the left of travel is handled by the winding below)
    g.setAttribute('position', new THREE.Float32BufferAttribute([ra[i][0], ya, ra[i][1], ra[j][0], ya, ra[j][1], rb[j][0], yb, rb[j][1], rb[i][0], yb, rb[i][1]], 3));
    g.setIndex(ORIENT > 0 ? [0, 1, 2, 0, 2, 3] : [0, 2, 1, 0, 3, 2]);
    g.computeVertexNormals();
    kit.add(key, g, o);
  }
}
let ORIENT = 1;
const WALL_PROFILE: [number, number, string][] = [
  // [outward offset, height, colour] from the ground up: plinth, cream wall, maroon cornice in five mouldings, cream blocking course, coping
  [0.06, 0.32, '#d8cfb8'], [0, 2.58, CREAM], [0.05, 0.1, MAROON], [0.12, 0.09, MAROON], [0.17, 0.3, MAROON], [0.1, 0.1, MAROON], [0.22, 0.12, MAROON], [0.26, 0.07, MAROON],
  [0.02, 0.42, CREAM], [0.08, 0.1, CREAM],
];
const WALL_TOP = WALL_PROFILE.reduce((a, p) => a + p[1], 0);

/** Whole temple in world space. Returns the group to add to the scene. */
export function buildSriMariamman(o: MariammanOpts): THREE.Group {
  const root = new THREE.Group();
  root.name = 'sriMariamman';
  const lib = sculptLib('mariamman');
  const M = materials();
  const tris: Record<string, number> = {};
  const r = o.ring, N = r.length;
  const both = new Kit(), hi = new Kit(), lo = new Kit();
  const G = o.ground;
  // the tower stands where the outline steps forward on South Bridge Rd (its two front corners)
  const c0: [number, number] = [-97.94, 177.92], c1: [number, number] = [-99.27, 185.65];
  const fl = Math.hypot(c1[0] - c0[0], c1[1] - c0[1]);
  const ux = (c1[0] - c0[0]) / fl, uz = (c1[1] - c0[1]) / fl;
  let nx = uz, nz = -ux;
  if (nx > 0) { nx = -nx; nz = -nz; }
  const gx = (c0[0] + c1[0]) / 2 - nx * (D / 2 + 0.35), gz = (c0[1] + c1[1]) / 2 - nz * (D / 2 + 0.35);
  let ax = new THREE.Vector3(ux, 0, uz);
  const outN = new THREE.Vector3(nx, 0, nz);
  if (new THREE.Vector3().crossVectors(ax, new THREE.Vector3(0, 1, 0)).dot(outN) < 0) ax = ax.negate();
  const towerM = new THREE.Matrix4().makeBasis(ax, new THREE.Vector3(0, 1, 0), outN).setPosition(gx, G, gz);
  {
    const g = buildGopuram(lib, tris);
    g.name = 'sriMariammanGopuram';
    g.matrixAutoUpdate = false;
    g.matrix.copy(towerM);
    g.updateMatrixWorld(true);
    root.add(g);
  }
  // ---- compound wall: cream render, a deep maroon moulded cornice, blocking course and coping ----
  const at = (p: [number, number]) => r.findIndex((q) => Math.hypot(q[0] - p[0], q[1] - p[1]) < 0.05);
  const i0 = at([-96.87, 186.07]), i1 = at([-95.41, 178.13]); // the tower replaces the outline between these two vertices
  const skip = (i: number) => (i0 >= 0 && i1 >= 0 ? i >= i0 && i < i1 : false);
  let area = 0;
  for (let i = 0; i < N; i++) { const a = r[i], b = r[(i + 1) % N]; area += a[0] * b[1] - b[0] * a[1]; }
  // probe which winding puts faces outward: offsetRing(+d) moves outward by construction
  const outer = (dd: number) => o.offsetRing(r, dd);
  {
    const a = r[0], b = r[1], q = outer(1)[0];
    const cr = (b[0] - a[0]) * (q[1] - a[1]) - (b[1] - a[1]) * (q[0] - a[0]);
    ORIENT = cr > 0 ? 1 : -1;
  }
  void area;
  let y = G, prev = outer(WALL_PROFILE[0][0]);
  for (let k = 0; k < WALL_PROFILE.length; k++) {
    const [e, h, tint] = WALL_PROFILE[k];
    const ring = outer(e);
    if (k > 0) ringBand(both, 'plaster', prev, y, ring, y, skip, { tint: WALL_PROFILE[e > WALL_PROFILE[k - 1][0] ? k : k - 1][2], ao: 0.82 }); // soffit or ledge
    const y0 = y;
    ringBand(both, 'plaster', ring, y, ring, y + h, skip, { tint, ao: k === 1 ? (p) => 0.84 + 0.16 * Math.min(1, (p.y - y0) / 1.2) : tint === MAROON ? 0.92 : 1 });
    y += h; prev = ring;
  }
  ringBand(both, 'plaster', prev, y, outer(-0.3), y, skip, { tint: CREAM });
  ringBand(both, 'plaster', outer(-0.3), y, outer(-0.3), G, skip, { tint: CREAM, ao: 0.8 });
  // slots in the blocking course (short pointed openings, as on the parapet over the halls)
  const statues: Placement[] = [];
  const edgeFrame = (i: number) => { const a = r[i], b = r[(i + 1) % N]; const L = Math.hypot(b[0] - a[0], b[1] - a[1]); const tx = (b[0] - a[0]) / L, tz = (b[1] - a[1]) / L; const q = outer(1); const mx = (q[i][0] + q[(i + 1) % N][0]) / 2 - (a[0] + b[0]) / 2, mz = (q[i][1] + q[(i + 1) % N][1]) / 2 - (a[1] + b[1]) / 2; const ml = Math.hypot(mx, mz) || 1; return { a, b, L, tx, tz, ox: mx / ml, oz: mz / ml }; };
  for (let i = 0; i < N; i++) {
    if (skip(i)) continue;
    const e = edgeFrame(i);
    if (e.L < 3) continue;
    const yaw = Math.atan2(e.ox, e.oz);
    const nS = Math.floor((e.L - 0.8) / 0.62);
    for (let s = 0; s < nS; s++) {
      const t = (e.L - (nS - 1) * 0.62) / 2 + s * 0.62;
      const px = e.a[0] + e.tx * t + e.ox * 0.03, pz = e.a[1] + e.tz * t + e.oz * 0.03;
      hi.box('void', 0.1, 0.24, 0.06, px, G + 3.78, pz, { tint: '#3a3028', ry: yaw });
    }
    // bulls in pairs, side by side, toward each end of the long street walls; lions over the walls by the tower
    if (e.L > 12) {
      for (const t of [2.2, e.L - 2.2]) for (const dz of [-0.55, 0.55]) {
        const px = e.a[0] + e.tx * (t + dz) - e.ox * 0.05, pz = e.a[1] + e.tz * (t + dz) - e.oz * 0.05;
        place(statues, 'nandi', px, G + WALL_TOP + 0.1, pz, yaw, 0.62, dz > 0);
      }
    }
  }
  // ---- flanking front walls: lean-to clay-tile roofs on maroon brackets, round red lattice windows, a lion each side ----
  for (const i of [i0 - 1, i1]) {
    if (i < 0) continue;
    const e = edgeFrame((i + N) % N);
    const yaw = Math.atan2(e.ox, e.oz);
    const mid = (t: number, out: number): [number, number] => [e.a[0] + e.tx * t + e.ox * out, e.a[1] + e.tz * t + e.oz * out];
    const span = Math.min(e.L - 0.6, 5.2), t0 = i === i1 ? e.L * 0 + 0.3 : e.L - span - 0.3;
    // tiled lean-to above the cornice
    const yb = G + WALL_TOP + 0.02;
    const slab = new THREE.BoxGeometry(span, 0.07, 1.15).rotateX(0.42).rotateY(yaw);
    const [sx, sz] = mid(t0 + span / 2, 0.5);
    slab.translate(sx, yb + 0.32, sz);
    both.add('terracotta', slab, { tint: '#b4553a' });
    for (let c = 0; c < Math.round(span / 0.24); c++) { const [cx, cz] = mid(t0 + 0.12 + c * 0.24, 0.5); hi.add('terracotta', new THREE.CylinderGeometry(0.06, 0.06, 1.17, 6, 1, false, 0, Math.PI).rotateZ(Math.PI / 2).rotateY(Math.PI / 2).rotateX(0.42).rotateY(yaw).translate(cx, yb + 0.36, cz), { tint: '#a84c34' }); }
    const [bx, bz] = mid(t0 + span / 2, -0.08);
    both.box('plaster', span, 0.62, 0.3, bx, yb, bz, { tint: CREAM, ry: yaw });
    for (const t of [t0 + 0.25, t0 + span - 0.25]) { const [kx, kz] = mid(t, 0.42); hi.box('plaster', 0.22, 0.5, 0.5, kx, G + 2.5, kz, { tint: MAROON, ry: yaw }); hi.box('plaster', 0.3, 0.14, 0.62, kx, G + 2.9, kz, { tint: MAROON, ry: yaw }); }
    // round window: red lattice in a moulded ring
    const [wx, wz] = mid(t0 + span / 2, 0.075);
    const ringG = new THREE.TorusGeometry(0.5, 0.06, 8, 24).rotateY(yaw).translate(wx, G + 1.55, wz);
    both.add('plaster', ringG, { tint: MAROON });
    hi.add('void', new THREE.CircleGeometry(0.48, 20).rotateY(yaw).translate(wx + e.ox * 0.005, G + 1.55, wz + e.oz * 0.005), { tint: '#1d1512' });
    for (let b = -3; b <= 3; b++) for (const rot of [Math.PI / 4, -Math.PI / 4]) {
      const len = 2 * Math.sqrt(Math.max(0, 0.48 * 0.48 - (b * 0.14) ** 2));
      if (len < 0.1) continue;
      const bar = new THREE.BoxGeometry(len, 0.035, 0.03).translate(0, b * 0.14, 0).rotateZ(rot).rotateY(yaw).translate(wx + e.ox * 0.02, G + 1.55, wz + e.oz * 0.02);
      hi.add('plaster', bar, { tint: '#8f2f2a' });
    }
    const [lx, lz] = mid(t0 + span / 2, 0.0);
    place(statues, 'lion', lx, yb + 0.66, lz, yaw, 0.85, i === i1);
    // roof-top shrine behind the wall: a deity under a crested arch between two attendants
    const [hx, hz] = mid(t0 + span / 2, -2.6);
    both.box('plaster', 4.2, 4.9, 3.2, hx, G, hz, { tint: CREAM, ry: yaw, ao: (p) => 0.8 + 0.2 * Math.min(1, p.y / 3) });
    both.box('plaster', 4.5, 0.3, 3.5, hx, G + 4.6, hz, { tint: MAROON, ry: yaw });
    const [qx, qz] = mid(t0 + span / 2, -1.5);
    place(statues, 'kirtiA', qx, G + 4.95, qz - 0, yaw, 2.3);
    place(statues, i === i1 ? 'deityC' : 'deityB', qx + e.ox * 0.25, G + 4.9, qz + e.oz * 0.25, yaw, 0.92, i === i1);
    place(statues, 'attB', qx + e.tx * 1.25 + e.ox * 0.2, G + 4.9, qz + e.tz * 1.25 + e.oz * 0.2, yaw - 0.2, 0.95);
    place(statues, 'attD', qx - e.tx * 1.25 + e.ox * 0.2, G + 4.9, qz - e.tz * 1.25 + e.oz * 0.2, yaw + 0.2, 0.95, true);
  }
  // ---- halls behind: the mandapam roof and the three domed vimanams over the sanctums ----
  {
    const rot = -Math.atan2(uz, ux) + Math.PI / 2;
    const hx = -73, hz = 188.5;
    both.box('plaster', 24, 5.6, 13, hx, G, hz, { tint: CREAM, ry: rot, ao: (p) => 0.8 + 0.2 * Math.min(1, p.y / 3) });
    both.box('plaster', 24.5, 0.45, 13.5, hx, G + 5.6, hz, { tint: MAROON, ry: rot });
    both.box('plaster', 24.1, 0.5, 13.1, hx, G + 6.05, hz, { tint: CREAM, ry: rot });
    const vim = (vx: number, vz: number, base: number) => {
      let yy = G + 6.55, s = base;
      const yawV = rot;
      const xf = new THREE.Matrix4().makeRotationY(yawV).setPosition(vx, 0, vz);
      const add = (kit: Kit, key: string, g: THREE.BufferGeometry, opts: AddOpts) => { g.applyMatrix4(xf); kit.add(key, g, opts); };
      for (let k = 0; k < 2; k++) {
        const h = 1.25 * (s / base) + 0.2;
        add(both, 'enamel', new THREE.BoxGeometry(s, h, s).translate(0, yy + h / 2, 0), { tint: DEEP[(k + 1) % DEEP.length], ao: 0.85 });
        add(both, 'enamel', new THREE.BoxGeometry(s + 0.36, 0.14, s + 0.36).translate(0, yy + h + 0.07, 0), { tint: '#eab62a' });
        add(both, 'enamel', new THREE.BoxGeometry(s + 0.2, 0.1, s + 0.2).translate(0, yy + h + 0.19, 0), { tint: '#c2322c' });
        for (let f = 0; f < 4; f++) {
          const a = yawV + (f * Math.PI) / 2, ox2 = Math.sin(a), oz2 = Math.cos(a);
          place(statues, ['deityA', 'deityC', 'ganeshaA', 'deityD', 'deityE', 'deityB'][(f + k * 2 + Math.round(vx)) % 6 < 0 ? 0 : (f + k * 2 + Math.abs(Math.round(vx))) % 6], vx + ox2 * (s / 2 + 0.22), yy + 0.02, vz + oz2 * (s / 2 + 0.22), a, (h * 0.95) / 1.45);
          place(statues, KIRTI_ALL[(f + k) % 3], vx + ox2 * (s / 2 + 0.16), yy + h + 0.1, vz + oz2 * (s / 2 + 0.16), a, 0.8 * (s / base));
          for (const sd of [-1, 1]) place(statues, ['attA', 'attB', 'attC', 'attD'][(f + k + (sd > 0 ? 1 : 0)) % 4], vx + ox2 * (s / 2 + 0.2) + Math.cos(a) * sd * s * 0.34, yy + 0.02, vz + oz2 * (s / 2 + 0.2) - Math.sin(a) * sd * s * 0.34, a, (h * 0.8) / 1.55, sd > 0);
        }
        yy += h + 0.24; s *= 0.74;
      }
      // octagonal neck and ribbed dome, gilt kalasam
      add(both, 'enamel', new THREE.CylinderGeometry(s * 0.56, s * 0.6, 0.5, 8).translate(0, yy + 0.25, 0), { tint: '#2f7f78' });
      const dome = lathe([[s * 0.6, 0], [s * 0.74, 0.18 * s], [s * 0.76, 0.4 * s], [s * 0.62, 0.68 * s], [s * 0.36, 0.88 * s], [s * 0.12, 0.98 * s], [0, s]], 16);
      const dp = dome.attributes.position as THREE.BufferAttribute;
      for (let i = 0; i < dp.count; i++) { const a = Math.atan2(dp.getZ(i), dp.getX(i)); const k = 1 + 0.05 * Math.cos(a * 8); dp.setX(i, dp.getX(i) * k); dp.setZ(i, dp.getZ(i) * k); }
      dome.computeVertexNormals();
      const cols = ['#c2322c', '#eab62a', '#2f7f78', '#e8607a'];
      const colr = new Float32Array(dp.count * 3);
      for (let i = 0; i < dp.count; i++) { const a = Math.atan2(dp.getZ(i), dp.getX(i)); const c = new THREE.Color(cols[(((Math.round((a / Math.PI) * 4) % 4) + 4) % 4)]); colr.set([c.r, c.g, c.b], i * 3); }
      dome.setAttribute('color', new THREE.BufferAttribute(colr, 3));
      add(both, 'enamel', dome.translate(0, yy + 0.5, 0), {});
      add(both, 'brass', lathe([[0, 0], [0.2, 0], [0.24, 0.14], [0.12, 0.26], [0.2, 0.4], [0.08, 0.56], [0.02, 0.9], [0, 0.95]], 10).translate(0, yy + 0.5 + s * 0.98, 0), { tint: '#f0c040' });
    };
    vim(-66.5, 189.0, 4.6);
    vim(-77.5, 194.0, 3.2);
    vim(-77.5, 183.0, 3.2);
  }
  root.add(both.build(M));
  const lod = new TierLOD({ low: 0.5, medium: 0.85, high: 1 }, false);
  lod.position.set(gx, 0, gz);
  const hiG = hi.build(M), loG = lo.build(M, false);
  hiG.position.set(-gx, 0, -gz); loG.position.set(-gx, 0, -gz);
  lod.addLevel(hiG, 0); lod.addLevel(loG, 75);
  root.add(lod);
  if (lib && statues.length) {
    // statuary away from the tower: clustered so each group switches detail by its own distance
    const groups = new Map<string, Placement[]>();
    const v = new THREE.Vector3();
    for (const p of statues) { v.setFromMatrixPosition(p.m); const key = Math.round(v.x / 14) + ':' + Math.round(v.z / 14); let a = groups.get(key); if (!a) groups.set(key, (a = [])); a.push(p); }
    const t: Record<string, number> = {};
    for (const list of groups.values()) { const c = new THREE.Vector3(); for (const p of list) c.add(v.setFromMatrixPosition(p.m)); c.multiplyScalar(1 / list.length); root.add(statuary(lib, list, c, 36, 100, t)); }
    Object.assign(tris, { wallStatues: statues.length, wallLod0: t.lod0, wallLod1: t.lod1, wallLod2: t.lod2 });
  }
  tris.compound = Math.round(both.tris + hi.tris);
  (window as any).__templeTris = { ...((window as any).__templeTris || {}), sriMariamman: tris };
  return root;
}
const KIRTI_ALL = ['kirtiA', 'kirtiB', 'kirtiC'];

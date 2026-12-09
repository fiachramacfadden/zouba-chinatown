import * as THREE from 'three';
import { textureLoader } from './ktx';
import { Kit, templeMaterials, registerNightGlow, type AddOpts } from './templeKit';
import { applyFloodlights, SRI_MARIAMMAN_FLOODS } from './floodLights';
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
const SLATE = '#b2bece', SLATE_DK = '#a1adbe', CREAM = '#ece4d0', MAROON = '#7d2a27', TIMBER = '#8c4a27';
const DEEP = ['#7a1f24', '#23408e', '#0f6e58', '#6a2a7c', '#8c3a16', '#1f5f8a'];
const TRIM_H = 1024;
const TRIM = { lattice: [0, 128, 8], kapota: [128, 192, 16], petal: [192, 256, 16], bead: [256, 288, 32], flower: [288, 352, 16], bands: [352, 384, 1], rosette: [384, 512, 4],
  kapotaGold: [512, 576, 16], kapotaRed: [576, 640, 16], kapotaBlue: [640, 704, 16], jambY: [704, 768, 16], jambP: [768, 832, 16], scroll: [832, 960, 4], dentil: [960, 1024, 32] } as const;

function mulberry(a: number) {
  return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

let mats: Record<string, THREE.Material> | null = null;
function materials() {
  if (mats) return mats;
  const tm = templeMaterials();
  const lo = gfxTier() === 'low' ? '_lo' : '';
  const L = textureLoader;
  const map = L.load(`/textures/landmarks/smtrim_color${lo}.jpg`);
  map.colorSpace = THREE.SRGBColorSpace; map.wrapS = THREE.RepeatWrapping; map.anisotropy = 8;
  const normalMap = L.load(`/textures/landmarks/smtrim_normal${lo}.jpg`);
  normalMap.wrapS = THREE.RepeatWrapping; normalMap.anisotropy = 4;
  releaseAfterUpload(map); releaseAfterUpload(normalMap);
  const trim = new THREE.MeshStandardMaterial({ vertexColors: true, map, normalMap, normalScale: new THREE.Vector2(1.2, 1.2), roughness: 0.5, emissive: '#ffffff', emissiveMap: map, emissiveIntensity: 0 });
  registerNightGlow(trim, 0.14, 0.2); // the day value stands in for sky light bounced between the ledges
  // gloss enamel over stucco (tower mouldings), satin masonry paint (gateway), varnished teak (doors), polished brass
  const enamel = (tm.painted as THREE.MeshStandardMaterial).clone(); enamel.roughness = 0.5; enamel.emissive = new THREE.Color('#ffffff'); enamel.emissiveIntensity = 0;
  const masonry = weatheredPlaster(tm.painted as THREE.MeshStandardMaterial, 0.28); masonry.roughness = 0.78; masonry.emissive = new THREE.Color('#8fa6c4'); registerNightGlow(masonry, 0, 0); // cool spill of the porch and cornice lights at night // painted render: fine joints, rain streaks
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
function trimQuad(kit: Kit, p0: THREE.Vector3, p1: THREE.Vector3, q1: THREE.Vector3, q0: THREE.Vector3, row: keyof typeof TRIM, motif: number, vertical = false, cell = -1, tint = '#ffffff') {
  const [y0, y1, n] = TRIM[row];
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute([p0.x, p0.y, p0.z, p1.x, p1.y, p1.z, q1.x, q1.y, q1.z, q0.x, q0.y, q0.z], 3));
  const vt = 1 - (y0 + 0.75) / TRIM_H, vb = 1 - (y1 - 0.75) / TRIM_H;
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
  return kit.add('smTrim', g, { uv: 'keep', tint });
}
/** four trapezoids joining rectangle (w0 x d0 at y0) to (w1 x d1 at y1), centred on the axis */
function band(kit: Kit, key: string, w0: number, d0: number, y0: number, w1: number, d1: number, y1: number, o: AddOpts & { row?: keyof typeof TRIM; motif?: number } = {}) {
  for (const f of FACES) {
    const along0 = f.yaw % Math.PI === 0 ? w0 / 2 : d0 / 2, out0 = f.yaw % Math.PI === 0 ? d0 / 2 : w0 / 2;
    const along1 = f.yaw % Math.PI === 0 ? w1 / 2 : d1 / 2, out1 = f.yaw % Math.PI === 0 ? d1 / 2 : w1 / 2;
    const P = (u: number, y: number, n: number) => new THREE.Vector3(f.ax.x * u + f.an.x * n, y, f.ax.z * u + f.an.z * n);
    const p0 = P(-along0, y0, out0), p1 = P(along0, y0, out0), q1 = P(along1, y1, out1), q0 = P(-along1, y1, out1);
    if (o.row) trimQuad(kit, p0, p1, q1, q0, o.row, o.motif ?? 0.2, false, -1, (o.tint as string) ?? '#ffffff');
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
const place = (list: Placement[], id: string, x: number, y: number, z: number, yaw: number, s: number, mirror = false, stocky = 1) => {
  list.push({ id, m: new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), yaw), new THREE.Vector3(s * (stocky > 1 ? 0.9 : 1), s * stocky, s * (stocky > 1 ? 0.92 : 1))), mirror });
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

// gateway storey measured as 6.6 m wide by 6.3 m to the cornice (height / width 0.96 on the rectified elevation)
const W = 6.6, D = 4.6, BASE = 6.3;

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
  for (const sx of [-1, 1]) both.box('masonry', (W - 0.3 - 3.4) / 2, BASE - 0.3, D - 0.3, sx * ((W - 0.3 + 3.4) / 4), 0, 0, { tint: SLATE_DK, ao: 0.8 });
  both.box('masonry', 3.4, BASE - 0.3 - 5.25, D - 0.3, 0, 5.25, 0, { tint: SLATE_DK, ao: 0.8 });
  mould(both, 'masonry', W, D, 0, [[0.6, 0.52], [0.5, 0.2], [0.58, 0.09], [0.36, 0.2], [0.22, 0.14], [0.12, 0.12]], { tint: SLATE, ao: ao(0, 1.27, 0.7) });
  const DOOR_W = 3.4, DOOR_H = 5.25, PIER = 1.05, PL = 1.27;
  const courses = Math.round((BASE - PL - 0.75) / 0.43), ch = (BASE - PL - 0.75) / courses;
  for (const f of FACES) {
    const half = (f.yaw % Math.PI === 0 ? W : D) / 2, out = (f.yaw % Math.PI === 0 ? D : W) / 2;
    const portal = f.yaw % Math.PI === 0;
    // rusticated courses: every block is its own stone, V-jointed, staggered bond
    for (let c = 0; c < courses; c++) {
      const y = PL + c * ch;
      const nb = Math.max(2, Math.round((2 * half) / 0.92)), bl = (2 * half) / nb;
      for (let i = -1; i < nb; i++) {
        let u0 = -half + (i + (c % 2 ? 0.5 : 0)) * bl, u1 = u0 + bl;
        u0 = Math.max(u0, -half); u1 = Math.min(u1, half);
        if (u1 - u0 < 0.05) continue;
        const segs: [number, number][] = portal && y < DOOR_H ? [[u0, Math.min(u1, -DOOR_W / 2)], [Math.max(u0, DOOR_W / 2), u1]] : [[u0, u1]];
        for (const [a, b] of segs) {
          if (b - a < 0.05) continue;
          const pier = (a + b) / 2 < -half + PIER || (a + b) / 2 > half - PIER;
          const g = fbox(hi, 'masonry', f, (a + b) / 2, y + 0.006, out + (pier ? 0.115 : 0.045), b - a - 0.012, ch - 0.012, 0.05, { tint: SLATE, jitter: 0.012, ao: ao(0, BASE, 0.86) });
          void g;
        }
      }
    }
    // far / mid: plain faces in the block plane
    for (const [a, b] of (portal ? [[-half, -DOOR_W / 2], [DOOR_W / 2, half]] : [[-half, half]]) as [number, number][]) fbox(lo, 'masonry', f, (a + b) / 2, PL, out + 0.03, b - a, BASE - PL - 0.75, 0.08, { tint: SLATE, ao: ao(0, BASE, 0.86) });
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
  let y = mould(both, 'masonry', W, D, BASE - 0.75, [[0.1, 0.16], [0.05, 0.2], [0.16, 0.08], [0.3, 0.1], [0.48, 0.13], [0.6, 0.08]], { tint: SLATE, ao: ao(BASE - 0.75, 0.75, 0.72) });
  both.box('masonry', W + 1.2, 0.02, D + 1.2, 0, y - 0.01, 0, { tint: SLATE_DK });

  // ---- timber doors (front): two leaves of coffered teak, a brass bell hanging from the boss of every panel ----
  {
    const f = FACES[0], zf = D / 2 - 0.62;
    const LW = 1.62, LH = 5.05, COLS = 3, ROWS = 13;
    for (const sx of [-1, 1]) both.box('plaster', 0.1, DOOR_H - 0.16, D - 1.3, sx * (DOOR_W / 2 + 0.05), 0.16, -0.5, { tint: '#cfc4aa', ao: (p) => 0.5 + 0.35 * Math.max(0, 1 - p.y / 5) });
    both.box('plaster', DOOR_W, 0.1, D - 1.3, 0, DOOR_H, -0.5, { tint: '#b9ad94', ao: 0.6 });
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
    { const hp = new THREE.Mesh(new THREE.PlaneGeometry(0.4, 1.15), new THREE.MeshStandardMaterial({ map: heritageTexture(), roughness: 0.55 })); hp.position.set(-DOOR_W / 2 - 0.52, 1.05 + 0.575, D / 2 + 0.168); grp.add(hp); }
  }
  // ---- the way in: the passage runs through the tower into a pillared hall (cream columns with maroon capitals, beamed
  // ceiling, marigold garlands, hanging brass lamps) that ends at the gilt doorway of the main hall ----
  {
    const z0 = -D / 2, HL = 9.0, HW = 5.6, HH = 4.7;
    both.box('granite', HW, 0.14, HL, 0, 0, z0 - HL / 2, { tint: '#9a958c', ao: 0.9 });
    both.box('plaster', HW + 0.5, 0.3, HL, 0, HH, z0 - HL / 2, { tint: '#e6dcc4', ao: 0.72 });
    both.box('plaster', HW + 0.8, 0.34, HL + 0.2, 0, HH + 0.3, z0 - HL / 2, { tint: MAROON });
    for (let i = 0; i < 4; i++) {
      const cz = z0 - 1.1 - i * 2.25;
      for (const sx of [-1, 1]) {
        both.add('plaster', new THREE.CylinderGeometry(0.2, 0.22, HH - 1.0, 12).translate(sx * 2.3, 0.3 + (HH - 1.0) / 2, cz), { tint: '#efe6cf', ao: (p) => 0.7 + 0.25 * Math.min(1, p.y / 2) });
        both.box('plaster', 0.6, 0.3, 0.6, sx * 2.3, 0, cz, { tint: MAROON });
        // turned capital: three swelling rings under a square abacus
        for (const [rr, yy, hh] of [[0.26, HH - 0.7, 0.14], [0.36, HH - 0.56, 0.2], [0.28, HH - 0.36, 0.12]] as [number, number, number][]) both.add('plaster', new THREE.CylinderGeometry(rr, rr * 0.86, hh, 12).translate(sx * 2.3, yy + hh / 2, cz), { tint: MAROON });
        both.box('plaster', 0.74, 0.14, 0.74, sx * 2.3, HH - 0.14, cz, { tint: MAROON });
      }
      // cross beam with a painted soffit band, a marigold garland swagged under it, a brass lamp on a chain
      both.box('plaster', HW, 0.26, 0.3, 0, HH - 0.26, cz, { tint: '#d9cdb2', ao: 0.8 });
      hi.box('enamel', HW - 1.0, 0.03, 0.24, 0, HH - 0.29, cz, { tint: '#2f7f78' });
      const pts: THREE.Vector3[] = []; for (let k = 0; k <= 10; k++) { const t = k / 10; pts.push(new THREE.Vector3(-2.05 + 4.1 * t, HH - 0.4 - Math.sin(t * Math.PI) * 0.55, cz + 0.2)); }
      const gar = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 20, 0.055, 6);
      { const gp = gar.attributes.position as THREE.BufferAttribute, cc = new Float32Array(gp.count * 3), ca = new THREE.Color('#f0a020'), cb = new THREE.Color('#d8452a'); for (let k = 0; k < gp.count; k++) { const c = Math.floor((gp.getX(k) + 3) * 9) % 3 ? ca : cb; cc.set([c.r, c.g, c.b], k * 3); } gar.setAttribute('color', new THREE.BufferAttribute(cc, 3)); }
      hi.add('enamel', gar, {});
      if (i % 2 === 1) { hi.add('brass', new THREE.CylinderGeometry(0.008, 0.008, 1.0, 4).translate(0, HH - 0.76, cz - 1.1), { tint: '#c9a040' }); hi.add('brass', lathe([[0, 0], [0.16, 0.02], [0.2, 0.1], [0.1, 0.16], [0.14, 0.24], [0.04, 0.3], [0, 0.32]], 10).translate(0, HH - 1.58, cz - 1.1), { tint: '#e0b04a' }); hi.add('lamp', new THREE.SphereGeometry(0.07, 8, 6).translate(0, HH - 1.26, cz - 1.1), {}); }
    }
    // end wall: the main hall's front, its gilt-framed timber doorway under a crest, oil lamps either side
    const ze = z0 - HL;
    both.box('plaster', HW + 0.5, HH, 0.3, 0, 0, ze - 0.15, { tint: '#eee4cc', ao: (p) => 0.75 + 0.2 * Math.min(1, p.y / 3) });
    both.box('brass', 2.5, 3.3, 0.12, 0, 0.14, ze + 0.07, { tint: '#d8aa3c' });
    both.box('teak', 2.1, 3.0, 0.1, 0, 0.14, ze + 0.14, { tint: '#7a3f20' });
    both.box('void', 1.0, 2.6, 0.06, 0, 0.24, ze + 0.2, { tint: '#2a1a10' });
    hi.box('lamp', 0.7, 1.0, 0.02, 0, 0.5, ze + 0.235, {});
    place(figs, 'kirtiB', 0, 3.4, ze + 0.12, 0, 1.6);
    place(figs, 'dvaraC', -1.75, 0.14, ze + 0.3, 0, 1.25); place(figs, 'dvaraB', 1.75, 0.14, ze + 0.3, 0, 1.25, true);
    for (const sx of [-1, 1]) { hi.add('brass', lathe([[0.12, 0], [0.04, 0.06], [0.03, 0.9], [0.1, 0.96], [0.12, 1.02], [0, 1.04]], 8).translate(sx * 0.95, 0.14, ze + 0.6), { tint: '#d8aa3c' }); hi.add('lamp', new THREE.SphereGeometry(0.05, 6, 5).translate(sx * 0.95, 1.24, ze + 0.6), {}); }
    // low side walls so the street beyond does not show between the columns
    for (const sx of [-1, 1]) both.box('plaster', 0.2, HH, HL, sx * (HW / 2 + 0.25), 0, z0 - HL / 2, { tint: '#ece2ca', ao: (p) => 0.7 + 0.25 * Math.min(1, p.y / 3) });
  }

  // ---- floodlights on the cornice (the tower is lit from its own ledge) ----
  for (const [fx, fz] of [[-W / 2 - 0.3, D / 2 + 0.3], [W / 2 + 0.3, D / 2 + 0.3], [-1.6, D / 2 + 0.36], [1.6, D / 2 + 0.36]] as [number, number][]) {
    hi.box('void', 0.42, 0.3, 0.1, fx, BASE + 0.28, fz, { tint: '#15171a', ry: fx < -2 ? 0.5 : fx > 2 ? -0.5 : 0 });
    hi.box('void', 0.04, 0.28, 0.04, fx, BASE, fz, { tint: '#15171a' });
  }

  // ---- five figure tiers under the barrel-vaulted crown ----
  // Levels and widths measured off the rectified elevation of 2023-08-17 and checked against the 2024-10-25
  // street view (docs/realism/LANDMARK_REFS.md): floor height, ledge width, wall width, wall height, figure scale.
  const DD = W - D; // every plan dimension is this much shorter front to back
  const TIER = [
    { y: 6.72, L: 7.8, ww: 6.2, hw: 1.62, s: 1.23 },
    { y: 9.2, L: 7.1, ww: 5.4, hw: 1.25, s: 0.93 },
    { y: 11.2, L: 6.3, ww: 4.75, hw: 1.08, s: 0.77 },
    { y: 13.0, L: 5.55, ww: 4.1, hw: 0.95, s: 0.61 },
    { y: 14.6, L: 4.9, ww: 3.65, hw: 0.8, s: 0.56 },
  ];
  const ROOF_Y = 15.75, ROOF_L = 4.45;
  const WALLC = ['#f0a8b8', '#7fd2cc', '#f2e4be', '#f0a8b8', '#7fd2cc'];
  const KAP: (keyof typeof TRIM)[] = ['kapota', 'kapotaGold', 'kapotaRed', 'kapotaBlue', 'kapota'];
  const JAMB: (keyof typeof TRIM)[] = ['flower', 'jambY', 'jambP', 'flower', 'jambY'];
  const PASTEL = ['#f08fb0', '#35b8b0', '#f3cf45', '#7fb4e6', '#b48fd8', '#f2a06a'];
  type Fig = [id: string, u: number, nf: number, sc?: number, yaw?: number, mirror?: boolean, dy?: number];
  // front and back faces, left to right as seen from the street (u in metres from the axis at tier scale 1 is NOT used:
  // positions are the measured ones). nf = 0 at the wall, 1 at the ledge edge.
  const FRONT: Fig[][] = [
    [ // tier 1: the crowded court scene
      ['lakshmi', 0, 0.86, 0.5], ['elephant', -0.52, 0.86, 0.52, 0], ['elephant', 0.52, 0.86, 0.52, 0, true],
      ['dvaraE', -0.92, 0.56], ['dvaraA', 0.92, 0.56, 1, 0, true], ['guardB', -1.5, 0.6, 1.03], ['guardA', 1.5, 0.6, 1.03, 0, true],
      ['archer', -1.95, 0.9, 0.95, 0.25], ['kneelA', 1.98, 0.9, 0.95, -0.2, true],
      ['deityA', -2.7, 0.55, 0.92, 0.1], ['attD', -2.15, 0.42, 0.95, 0.05], ['chatri', -3.05, 0.4, 0.95, 0.1], ['hanuman', -3.2, 0.92, 0.7, 0.3],
      ['krishna', 2.5, 0.6, 0.98, -0.1, true], ['attB', 2.95, 0.5, 0.95, -0.1, true], ['dvaraC', 2.1, 0.36, 0.95, 0, true], ['bala', 3.1, 0.92, 0.72, -0.3, true],
      ['attA', -1.85, 0.2, 0.74, 0, false, 0.26], ['manA', -2.3, 0.16, 0.74, 0, false, 0.26], ['attC', -2.72, 0.16, 0.72, 0, false, 0.26], ['elder', -3.25, 0.2, 0.74, 0.2, false, 0.26],
      ['attC', 1.85, 0.2, 0.74, 0, true, 0.26], ['manB', 2.3, 0.16, 0.72, 0, true, 0.26], ['attA', 2.75, 0.16, 0.74, 0, true, 0.26], ['attD', 3.3, 0.22, 0.74, -0.2, true, 0.26],
      ['rishi', -3.62, 0.8, 1.02, -0.75], ['potter', -3.7, 0.3, 0.9, -0.5], ['warB', 3.62, 0.8, 1.02, 0.75, true], ['manB', 3.72, 0.3, 0.92, 0.5, true],
    ],
    [
      ['dvaraB', -0.74, 0.5], ['dvaraD', 0.74, 0.5, 1, 0, true], ['ascetic', -1.3, 0.55, 1, 0.1], ['elder', 1.32, 0.55, 1, -0.1, true],
      ['deityB', -2.15, 0.5, 1.28, 0.1], ['consortA', -1.68, 0.3, 1.0, 0.15], ['child', -2.68, 0.6, 0.62, 0.2],
      ['vishnuS', 2.15, 0.5, 1.28, -0.1, true], ['consortB', 2.66, 0.3, 1.0, -0.2, true], ['child', 1.74, 0.62, 0.6, -0.1, true],
      ['warA', -3.15, 0.75, 1.25, -0.7], ['attC', -3.2, 0.22, 0.8, -0.3], ['warC', 3.15, 0.75, 1.25, 0.7, true], ['manA', 3.25, 0.22, 0.85, 0.4, true],
    ],
    [
      ['dvaraB', -0.66, 0.5], ['dvaraC', 0.66, 0.5, 1, 0, true], ['manA', -1.12, 0.55, 0.95, 0.1], ['manB', 1.2, 0.55, 0.95, -0.1, true],
      ['ganeshaA', -1.5, 0.62, 0.62, 0.1], ['deityC', -2.0, 0.5, 1.28, 0.1], ['vishnuS', 1.82, 0.5, 1.28, -0.1, true], ['consortA', 2.3, 0.3, 1.0, -0.2, true],
      ['lordA', -2.75, 0.75, 1.25, -0.7], ['lordB', 2.75, 0.75, 1.25, 0.7, true],
    ],
    [
      ['dvaraD', -0.56, 0.5], ['dvaraA', 0.56, 0.5, 1, 0, true], ['dvaraF', -0.96, 0.5, 0.98, 0.05], ['dvaraC', 1.0, 0.5, 0.98, -0.05, true],
      ['ganeshaA', -1.48, 0.5, 1.28, 0.1], ['deityB', 1.6, 0.5, 1.28, -0.1, true],
      ['fseatA', -2.32, 0.75, 1.25, -0.7], ['fseatD', 2.32, 0.75, 1.25, 0.7, true],
    ],
    [
      ['dvaraA', -0.7, 0.5, 0.98], ['dvaraF', -0.42, 0.5], ['dvaraE', 0.42, 0.5, 1, 0, true], ['dvaraB', 0.72, 0.5, 0.98, 0, true],
      ['bala', -1.2, 0.5, 1.35, 0.1], ['bala', 1.2, 0.5, 1.35, -0.1, true],
      ['fseatB', -2.0, 0.75, 1.25, -0.7], ['fseatC', 2.0, 0.75, 1.25, 0.7, true],
    ],
  ];
  // side faces: an enthroned deity between attendants (plus a second rank on the lowest tier)
  const SIDE: Fig[][] = [
    [['deityE', 0, 0.5, 0.95], ['dvaraF', -0.75, 0.55], ['dvaraB', 0.75, 0.55, 1, 0, true], ['guardC', -1.4, 0.6, 1.02, 0.1], ['manA', 1.4, 0.6, 1.0, -0.1, true], ['kneelB', -1.0, 0.92, 0.92, 0.2], ['child', 0.95, 0.9, 0.62, -0.1],
      ['attB', -0.4, 0.18, 0.74, 0, false, 0.26], ['attD', 0.4, 0.18, 0.74, 0, true, 0.26], ['fseatC', -1.95, 0.7, 0.95, -0.3], ['warA', 1.95, 0.7, 0.95, 0.3, true]],
    [['deityD', 0, 0.5, 0.95], ['attA', -0.7, 0.5, 0.95, 0.1], ['dvaraE', 0.7, 0.5, 0.95, -0.1, true], ['fseatB', -1.4, 0.65, 0.95, -0.3], ['lordA', 1.4, 0.65, 0.95, 0.3, true]],
    [['ganeshaB', 0, 0.5, 0.95], ['attB', -0.62, 0.5, 0.95, 0.1], ['dvaraA', 0.62, 0.5, 0.95, -0.1, true], ['fseatD', -1.15, 0.65, 0.9, -0.3], ['warC', 1.15, 0.65, 0.9, 0.3, true]],
    [['deityA', 0, 0.5, 0.95], ['attC', -0.55, 0.5, 0.95, 0.1], ['dvaraE', 0.55, 0.5, 0.95, -0.1, true]],
    [['bala', 0, 0.5, 1], ['attD', -0.48, 0.5, 0.95, 0.1], ['dvaraB', 0.48, 0.5, 0.95, -0.1, true]],
  ];
  // slate block the lowest figures stand on
  mould(both, 'masonry', TIER[0].L - 0.3, TIER[0].L - DD - 0.3, BASE, [[0.1, 0.14], [0.03, 0.14], [0, 0.14]], { tint: SLATE_DK });
  for (let k = 0; k < TIER.length; k++) {
    const T = TIER[k], s = T.s, y0 = T.y, y1 = y0 + T.hw;
    const nY = TIER[k + 1]?.y ?? ROOF_Y, nL = TIER[k + 1]?.L ?? ROOF_L, he = nY - y1;
    const L = T.L, ww = T.ww, wd = ww - DD, ld = (L - ww) / 2;
    // floor of the ledge and the painted wall behind the figures (vine scrolls on the tier's ground colour)
    band(both, 'enamel', L, L - DD, y0, ww - 0.2, wd - 0.2, y0, { tint: k === 0 ? SLATE_DK : '#35b8b0', ao: 0.8 });
    band(both, 'smTrim', ww, wd, y0, ww, wd, y1, { row: 'scroll', motif: 0.85 * s, tint: WALLC[k] });
    for (const f of FACES) {
      const front = f.yaw % Math.PI === 0;
      const half = (front ? ww : wd) / 2, out = (front ? wd : ww) / 2;
      const P = (u: number, yy: number, n: number) => new THREE.Vector3(f.ax.x * u + f.an.x * n, yy, f.ax.z * u + f.an.z * n);
      const stand = s / 1.0;
      const put = (list: Fig[], flip: boolean) => { for (const [id, u00, nf0, sc0 = 1, yaw = 0, mir = false, dy = 0] of list) { const corner = front && Math.abs(yaw) >= 0.7 && Math.abs(yaw) < 1; const u0 = corner ? Math.sign(u00) * (L / 2 - 0.34 * s) : u00, nf = corner ? 0.9 : nf0, sc = corner ? sc0 * 1.18 : sc0; const u = flip ? -u0 : u0; const p = P(u, y0 + dy * s, out + nf * ld); place(figs, id, p.x, p.y, p.z, f.yaw + (flip ? -yaw : yaw), stand * sc, flip ? !mir : mir, /elephant|lakshmi/.test(id) ? 1 : 1.1); } };
      // corner pilasters with gilt capitals and bases
      for (const sx of [-1, 1]) {
        fbox(both, 'enamel', f, sx * (half - 0.11 * s), y0, out + 0.03, 0.22 * s, T.hw, 0.1, { tint: PASTEL[(k + (sx > 0 ? 1 : 0)) % 6], ao: 0.9 });
        fbox(hi, 'enamel', f, sx * (half - 0.11 * s), y1 - 0.12 * s, out + 0.05, 0.3 * s, 0.12 * s, 0.14, { tint: '#eab62a' });
        fbox(hi, 'enamel', f, sx * (half - 0.11 * s), y0, out + 0.05, 0.3 * s, 0.09 * s, 0.14, { tint: '#eab62a' });
      }
      if (front) {
        // doorway bay: dark opening, flower-painted jambs, beaded lintel with a lotus roundel over it
        const dw = 0.64 * s, jw = 0.15 * s, dh = T.hw - 0.3 * s;
        fbox(both, 'void', f, 0, y0, out + 0.012, dw, dh, 0.02, { tint: '#10141c' });
        for (const sx of [-1, 1]) {
          fbox(both, 'enamel', f, sx * (dw / 2 + jw / 2), y0, out + 0.06, jw, dh, 0.14, { tint: '#35b8b0', ao: 0.9 });
          const a = P(sx * (dw / 2 + jw / 2) - jw / 2 + 0.012, y0, out + 0.132), b = P(sx * (dw / 2 + jw / 2) + jw / 2 - 0.012, y0, out + 0.132);
          trimQuad(both, a, b, b.clone().setY(y0 + dh), a.clone().setY(y0 + dh), JAMB[k], jw * 1.02, true);
          fbox(both, 'enamel', f, sx * (dw / 2 + 0.015), y0, out - 0.12, 0.03, dh, 0.36, { tint: '#2f6fb8', ao: 0.7 });
        }
        fbox(both, 'enamel', f, 0, y0 + dh, out + 0.06, dw + 2 * jw + 0.08 * s, T.hw - dh, 0.16, { tint: PASTEL[(k + 2) % 6], ao: 0.92 });
        { const a = P(-dw / 2 - jw, y0 + dh, out + 0.142), b = P(dw / 2 + jw, y0 + dh, out + 0.142); trimQuad(hi, a, b, b.clone().setY(y0 + dh + 0.08 * s), a.clone().setY(y0 + dh + 0.08 * s), 'bead', 0.05 * s); }
        { const rr = 0.1 * s, cy = y0 + dh + 0.19 * s; const a = P(-rr * 2.2, cy - rr, out + 0.143), b = P(rr * 2.2, cy - rr, out + 0.143); trimQuad(hi, a, b, b.clone().setY(cy + rr), a.clone().setY(cy + rr), 'rosette', 1, false, k % 4); }
        // pedestals under the door guardians, throne daises in the side bays
        const side = FRONT[k];
        for (const sx of [-1, 1]) {
          fbox(hi, 'enamel', f, sx * Math.abs(side[k === 0 ? 3 : 0][1]), y0, out + 0.5 * ld, 0.46 * s, 0.05 * s, 0.4 * s, { tint: '#2f7f78' });
          const pu = k < 3 ? [2.65, 2.15, 1.92][k] : 0;
          if (pu) { fbox(both, 'enamel', f, sx * pu, y0, out + 0.42 * ld, 1.25 * s, 0.1 * s, 0.84 * ld, { tint: PASTEL[(k + 3) % 6], ao: 0.9 }); const a = P(sx * pu - 0.625 * s, y0, out + 0.84 * ld + 0.002), b = P(sx * pu + 0.625 * s, y0, out + 0.84 * ld + 0.002); trimQuad(hi, a, b, b.clone().setY(y0 + 0.1 * s), a.clone().setY(y0 + 0.1 * s), 'bead', 0.05 * s); }
        }
        // engaged columns between the bays, and a cusped arch over each throne
        const colAt = (u: number, tint: string) => { const p = P(u, y0, out + 0.09); const c = new THREE.CylinderGeometry(0.055 * s, 0.065 * s, T.hw - 0.16 * s, 8).translate(p.x, y0 + (T.hw - 0.16 * s) / 2, p.z); both.add('enamel', c, { tint, ao: 0.92 }); fbox(hi, 'enamel', f, u, y1 - 0.16 * s, out + 0.09, 0.2 * s, 0.07 * s, 0.2 * s, { tint: '#eab62a' }); fbox(hi, 'enamel', f, u, y0, out + 0.09, 0.2 * s, 0.06 * s, 0.2 * s, { tint: '#eab62a' }); };
        const pu2 = k < 3 ? [2.65, 2.15, 1.92][k] : (dw / 2 + jw + half) / 2 + 0.1 * s, bw2 = k < 3 ? 0.68 * s : Math.max(0.3, (half - dw / 2 - jw) / 2 - 0.12 * s);
        for (const sx of [-1, 1]) {
          colAt(sx * (dw / 2 + jw + 0.1 * s), PASTEL[(k + 1) % 6]);
          colAt(sx * (pu2 - bw2), PASTEL[(k + 4) % 6]); colAt(sx * Math.min(half - 0.3 * s, pu2 + bw2), PASTEL[(k + 5) % 6]);
          const span = (Math.min(half - 0.3 * s, pu2 + bw2) - (pu2 - bw2)) / 2, cu = sx * (pu2 - bw2 + span);
          const arch = new THREE.TorusGeometry(span, 0.05 * s, 5, 14, Math.PI).scale(1, Math.min(1, (0.34 * s) / span), 1).rotateY(f.yaw); const ap = P(cu, y1 - 0.4 * s, out + 0.08); arch.translate(ap.x, ap.y, ap.z);
          hi.add('enamel', arch, { tint: PASTEL[(k + 2) % 6] });
        }
        put(side, f.yaw !== 0);
        { const X = ['fseatA', 'fseatC', 'warA', 'lordB', 'fseatD', 'rishi', 'fseatB', 'warC']; const B = ['attA', 'manA', 'attC', 'potter', 'attD', 'manB'];
          put([[B[(k * 2) % 6], -(L / 2 - 0.2 * s), 0.3, 0.9, -0.5], [B[(k * 2 + 3) % 6], L / 2 - 0.2 * s, 0.3, 0.9, 0.5, true]], f.yaw !== 0);
          if (k > 0) put([[X[(k * 2) % 8], -(L / 2 - 0.95 * s), 0.92, 0.82, -0.25], [X[(k * 2 + 5) % 8], L / 2 - 0.95 * s, 0.92, 0.82, 0.25, true]], f.yaw !== 0); }
      } else {
        // side faces: a shallow niche behind the central deity
        fbox(both, 'enamel', f, 0, y0, out + 0.03, 0.9 * s, T.hw - 0.12 * s, 0.06, { tint: '#6fb4e0', ao: 0.85 });
        for (const sx of [-1, 1]) fbox(both, 'enamel', f, sx * 0.5 * s, y0, out + 0.05, 0.1 * s, T.hw - 0.12 * s, 0.1, { tint: PASTEL[(k + 4) % 6] });
        put(SIDE[k], f.yaw < 0);
      }
    }
    // entablature: gilt dentils, lotus cyma swelling out, lattice eave and painted fillets up to the next ledge
    // the ledge above is a thick painted slab: flat soffit out from the wall, then a near-vertical stack of gilt dentils,
    // a small lotus cyma, the swelling lattice eave and the painted fillets
    const fo = nL - 0.36, e0 = y1 + he * 0.1, e1 = e0 + he * 0.12, ea = e1 + he * 0.14, eb = ea + he * 0.15, ec = eb + he * 0.06, ed = ec + he * 0.1, ee = ed + he * 0.12;
    band(both, 'enamel', ww - 0.02, wd - 0.02, y1, fo, fo - DD, y1, { tint: '#2a8a8a' });
    band(both, 'smTrim', fo, fo - DD, y1, fo, fo - DD, e0, { row: 'dentil', motif: 0.07 * s });
    band(both, 'smTrim', fo, fo - DD, e0, nL - 0.16, nL - DD - 0.16, e1, { row: 'petal', motif: 0.12 * s });
    band(both, 'smTrim', nL - 0.16, nL - DD - 0.16, e1, nL + 0.06, nL - DD + 0.06, ea, { row: KAP[k], motif: 0.11 * s });
    band(both, 'smTrim', nL + 0.06, nL - DD + 0.06, ea, nL + 0.02, nL - DD + 0.02, eb, { row: KAP[k], motif: 0.11 * s });
    band(both, 'smTrim', nL + 0.02, nL - DD + 0.02, eb, nL + 0.02, nL - DD + 0.02, ec, { row: 'bead', motif: 0.045 * s });
    band(both, 'smTrim', nL + 0.02, nL - DD + 0.02, ec, nL - 0.02, nL - DD - 0.02, ed, { row: 'bands', motif: 1 });
    band(both, 'enamel', nL - 0.02, nL - DD - 0.02, ed, nL - 0.12, nL - DD - 0.12, ed, { tint: '#2a8a8a' });
    band(both, 'enamel', nL - 0.12, nL - DD - 0.12, ed, nL - 0.12, nL - DD - 0.12, ee, { tint: '#35b8b0', ao: 0.75 });
    band(both, 'enamel', nL - 0.12, nL - DD - 0.12, ee, nL, nL - DD, ee, { tint: '#f08fb0', ao: 0.8 });
    band(both, 'smTrim', nL, nL - DD, ee, nL, nL - DD, nY, { row: 'dentil', motif: 0.06 * s });
    // kudus: little horseshoe arches standing on the lattice eave, a lotus bud in each
    for (const f of FACES) {
      const front = f.yaw % Math.PI === 0, eo = (front ? nL - DD : nL) / 2 + 0.03, eh = (front ? nL : nL - DD) / 2;
      const nk = Math.max(2, Math.round((2 * eh) / (0.62 * s))), r = 0.115 * s;
      for (let i = 0; i < nk; i++) {
        const u = -eh + ((i + 0.5) * 2 * eh) / nk; if (front && Math.abs(u) < 0.75 * s) continue;
        const px = f.ax.x * u + f.an.x * eo, pz = f.ax.z * u + f.an.z * eo;
        hi.add('enamel', new THREE.TorusGeometry(r, r * 0.3, 5, 9, Math.PI * 1.25).rotateZ(-Math.PI * 0.125).rotateY(f.yaw).translate(px, e1 + r * 0.55, pz), { tint: PASTEL[(i + k) % 6] });
        hi.add('enamel', new THREE.SphereGeometry(r * 0.5, 6, 5).scale(1, 1.3, 0.6).rotateY(f.yaw).translate(px, e1 + r * 0.6, pz), { tint: i % 2 ? '#f3cf45' : '#f08fb0' });
      }
    }
    // crests standing on the eave: the great one over the doorway, smaller ones before the throne bays and round the sides
    const ky = e0 + 0.02;
    for (const f of FACES) {
      const front = f.yaw % Math.PI === 0;
      const eo = (front ? nL - DD : nL) / 2, eh = (front ? nL : nL - DD) / 2;
      const KP = (u: number, sc: number, n = eo + 0.03) => { const p = new THREE.Vector3(f.ax.x * u + f.an.x * n, ky, f.ax.z * u + f.an.z * n); place(figs, KIRTI_ALL[(k + Math.round(Math.abs(u) * 3)) % 3], p.x, p.y, p.z, f.yaw, sc); };
      const big = Math.min(1.12 * s, (he + 0.42 * s) / 0.95);
      if (front) { KP(0, big); if (k < 4) { KP(-(eh - 0.62 * s), 0.6 * s); KP(eh - 0.62 * s, 0.6 * s); } }
      else { KP(0, big * 0.8); if (k < 2) { KP(-(eh - 0.6 * s), 0.55 * s); KP(eh - 0.6 * s, 0.55 * s); } }
    }
  }

  // ---- barrel-vaulted crown: lattice-tiled vault, crested gables, the little shrine front, five gilt kalasams ----
  {
    const y = ROOF_Y, w = ROOF_L - 0.75, d = ROOF_L - DD - 0.3;
    band(both, 'enamel', ROOF_L, ROOF_L - DD, y, w - 0.3, d - 0.3, y, { tint: '#35b8b0' });
    band(both, 'smTrim', w, d, y, w, d, y + 0.14, { row: 'dentil', motif: 0.06 });
    band(both, 'smTrim', w - 0.1, d - 0.1, y + 0.14, w + 0.04, d + 0.04, y + 0.26, { row: 'petal', motif: 0.12 });
    const y0 = y + 0.26, RL = w - 0.1, RR = d / 2, RH = 0.78;
    const SEG = 14, pos: number[] = [], uv: number[] = [], idx: number[] = [];
    const [ty0, ty1] = TRIM.lattice;
    for (let i = 0; i <= SEG; i++) {
      const a = (i / SEG) * Math.PI, zz = Math.cos(a) * RR, yy = y0 + Math.sin(a) * RH;
      const arc = (i / SEG) * 2.9;
      for (const [x, u] of [[-RL / 2, 0], [RL / 2, RL]] as [number, number][]) { pos.push(x, yy, zz); uv.push((u / 0.21) * (0.5 / 8), 1 - (ty0 + 1 + ((arc / 0.42) % 2 > 1 ? 2 - ((arc / 0.42) % 2) : (arc / 0.42) % 2) * (ty1 - ty0 - 2)) / TRIM_H); }
    }
    for (let i = 0; i < SEG; i++) { const a = i * 2; idx.push(a, a + 1, a + 3, a, a + 3, a + 2); }
    const vg = new THREE.BufferGeometry();
    vg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); vg.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); vg.setIndex(idx); vg.computeVertexNormals();
    both.add('smTrim', vg, { uv: 'keep', tint: '#ffffff' });
    for (const sx of [-1, 1]) {
      // gable: painted tympanum, a broad feathered horseshoe rising clear of the ridge, the kirtimukha at its crown
      const end = new THREE.CircleGeometry(1, 16, 0, Math.PI).scale(RR, RH, 1).rotateY((sx * Math.PI) / 2).translate(sx * RL / 2, y0, 0);
      both.add('enamel', end, { tint: '#35b8b0' });
      const arch = new THREE.TorusGeometry(1, 0.15, 7, 22, Math.PI * 1.08).rotateZ(-Math.PI * 0.04).scale(RR * 0.82, RH + 0.12, 0.9).rotateY((sx * Math.PI) / 2).translate(sx * (RL / 2 + 0.08), y0 - 0.05, 0);
      { const ap = arch.attributes.position as THREE.BufferAttribute; for (let i = 0; i < ap.count; i++) { const t = Math.max(0, (ap.getY(i) - y0) / (RH + 0.12)); ap.setX(i, ap.getX(i) + sx * 0.26 * t * t); } arch.computeVertexNormals(); }
      { const ap = arch.attributes.position as THREE.BufferAttribute, cc = new Float32Array(ap.count * 3), c0 = new THREE.Color('#3fae7c'), c1 = new THREE.Color('#f08fb0'), c2 = new THREE.Color('#5c9fc6'); for (let i = 0; i < ap.count; i++) { const band = Math.floor((ap.getY(i) - y0) / 0.13 + Math.abs(ap.getZ(i)) / 0.2); const c = [c0, c1, c2][((band % 3) + 3) % 3]; cc.set([c.r, c.g, c.b], i * 3); } arch.setAttribute('color', new THREE.BufferAttribute(cc, 3)); }
      both.add('enamel', arch, {});
      const inner = new THREE.TorusGeometry(1, 0.1, 6, 18, Math.PI).scale(RR - 0.2, RH - 0.1, 1.5).rotateY((sx * Math.PI) / 2).translate(sx * (RL / 2 + 0.14), y0, 0);
      hi.add('enamel', inner, { tint: '#f08fb0' });
      place(figs, 'kirtiA', sx * (RL / 2 + 0.34), y0 + RH - 0.32, 0, (sx * Math.PI) / 2, 0.85);
      for (const sz of [-1, 1]) both.add('enamel', new THREE.TorusGeometry(0.24, 0.085, 6, 10, Math.PI * 1.4).rotateY((sx * Math.PI) / 2).translate(sx * (RL / 2 + 0.16), y0 + 0.1, sz * (RR + 0.22)), { tint: '#5c8fa6' });
    }
    // the little shrine front on the vault, front and back, under the largest crest
    for (const sz of [-1, 1]) {
      place(figs, 'kirtiB', 0, y0 + 0.2, sz * (RR + 0.06), sz > 0 ? 0 : Math.PI, 1.75);
      both.box('enamel', 1.05, 0.62, 0.5, 0, y0 - 0.12, sz * (RR - 0.2), { tint: '#f08fb0', ao: 0.9 });
      both.box('enamel', 1.2, 0.07, 0.6, 0, y0 + 0.5, sz * (RR - 0.2), { tint: '#eab62a' });
      both.box('void', 0.42, 0.4, 0.06, 0, y0 - 0.05, sz * (RR + 0.03), { tint: '#141820' });
    }
    const kal = lathe([[0, 0], [0.2, 0], [0.22, 0.06], [0.12, 0.12], [0.24, 0.24], [0.26, 0.34], [0.14, 0.46], [0.09, 0.5], [0.17, 0.58], [0.1, 0.68], [0.06, 0.74], [0.11, 0.8], [0.05, 0.9], [0.02, 1.1], [0, 1.16]], 14);
    for (let i = 0; i < 5; i++) { const kx = -RL / 2 + 0.5 + (i * (RL - 1.0)) / 4; both.add('enamel', lathe([[0.26, 0], [0.28, 0.05], [0.2, 0.1], [0.24, 0.16], [0.16, 0.2]], 10).translate(kx, y0 + RH - 0.2, 0), { tint: i % 2 ? '#35b8b0' : '#f08fb0' }); }
    for (let i = 0; i < 5; i++) both.add('brass', kal.clone().scale(0.8, 0.8, 0.8).translate(-RL / 2 + 0.5 + (i * (RL - 1.0)) / 4, y0 + RH - 0.06, 0), { tint: '#d9a83a' });
    grp.userData.height = y0 + RH + 0.9;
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

/** Offline preview hook (tools only): the tower alone in its own frame. */
export function buildGopuramForPreview(): THREE.Group { const t: Record<string, number> = {}; const g = buildGopuram(sculptLib('mariamman'), t); g.userData.tris = t; return g; }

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

/** The heritage board on the left pier: dark bronze panel, title in four languages over the history text. */
function heritageTexture(): THREE.CanvasTexture {
  const cv = document.createElement('canvas');
  cv.width = 320; cv.height = 920;
  const c = cv.getContext('2d')!;
  c.fillStyle = '#4a3323'; c.fillRect(0, 0, 320, 920);
  c.strokeStyle = '#b89a5a'; c.lineWidth = 4; c.strokeRect(8, 8, 304, 904);
  c.fillStyle = '#e9dcb8'; c.textAlign = 'center';
  c.font = 'bold 24px Georgia, serif'; c.fillText('Sri Mariamman Temple', 160, 52);
  c.font = '19px "PingFang SC", "Noto Sans SC", sans-serif'; c.fillText('马里安曼兴都庙', 160, 82);
  c.font = '17px "Tamil Sangam MN", "Noto Sans Tamil", sans-serif'; c.fillText('ஸ்ரீ மாரியம்மன் கோயில்', 160, 108);
  c.font = '16px Georgia, serif'; c.fillText('Kuil Sri Mariamman', 160, 132);
  c.fillStyle = '#b89a5a'; c.fillRect(40, 146, 240, 2);
  c.fillStyle = '#e4d8b6'; c.textAlign = 'left'; c.font = '13px Georgia, serif';
  const text = 'Founded in 1827 by Naraina Pillai, this is the oldest Hindu temple in Singapore. The present brick building dates from 1843; the entrance tower was rebuilt in 1925 and richly decorated with plaster figures in the 1960s. The temple is dedicated to the goddess Mariamman. The fire-walking festival of Theemithi is held here every year. It was gazetted a national monument in 1973.';
  let y = 176, line = '';
  for (let pass = 0; pass < 2; pass++) { for (const wd of text.split(' ')) { if (c.measureText(line + wd).width > 262) { c.fillText(line, 30, y); y += 19; line = ''; } line += wd + ' '; } c.fillText(line, 30, y); y += 34; line = ''; }
  c.fillStyle = '#b89a5a'; c.fillRect(40, y - 8, 240, 2);
  c.fillStyle = '#d9cca8'; c.font = 'bold 13px Georgia, serif'; c.textAlign = 'center'; c.fillText('NATIONAL MONUMENT', 160, 880);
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
      for (const [t, turn] of [[2.6, -1], [e.L - 2.6, 1]] as [number, number][]) for (const dz of [-0.5, 0.5]) {
        const px = e.a[0] + e.tx * (t + dz) - e.ox * 0.12, pz = e.a[1] + e.tz * (t + dz) - e.oz * 0.12;
        place(statues, 'nandi', px, G + WALL_TOP + 0.02, pz, yaw + turn * 0.25 * ORIENT, 0.66, dz * turn > 0);
      }
    }
  }
  // the pair on the Pagoda St corner: two large white bulls lying side by side on a maroon block, looking out over the
  // junction (night view 2023-08-21)
  {
    const ci = at([-95.19, 175.28]);
    if (ci >= 0) {
      const e0 = edgeFrame((ci - 1 + N) % N), e1 = edgeFrame(ci);
      let bx = e0.ox + e1.ox, bz = e0.oz + e1.oz; const bl = Math.hypot(bx, bz) || 1; bx /= bl; bz /= bl;
      const cyaw = Math.atan2(bx, bz), cx = r[ci][0] - bx * 0.8, cz = r[ci][1] - bz * 0.8;
      both.box('plaster', 2.1, 0.3, 1.9, cx, G + WALL_TOP, cz, { tint: MAROON, ry: cyaw, ao: 0.9 });
      both.box('plaster', 2.3, 0.08, 2.1, cx, G + WALL_TOP + 0.3, cz, { tint: MAROON, ry: cyaw });
      for (const sd of [-1, 1]) place(statues, 'nandi', cx + bz * sd * 0.55 + bx * 0.1, G + WALL_TOP + 0.38, cz - bx * sd * 0.55 + bz * 0.1, cyaw + sd * 0.12, 0.92, sd > 0);
    }
  }
  // ---- flanking front walls: lean-to clay-tile roofs on maroon brackets, round red lattice windows, a lion each side ----
  for (const i of [i0 - 1, i1]) {
    if (i < 0) continue;
    const e = edgeFrame((i + N) % N);
    const yaw = Math.atan2(e.ox, e.oz);
    const mid = (t: number, out: number): [number, number] => [e.a[0] + e.tx * t + e.ox * out, e.a[1] + e.tz * t + e.oz * out];
    const span = Math.min(e.L - (i === i1 ? 1.7 : 0.6), 5.2), t0 = i === i1 ? e.L * 0 + 0.2 : e.L - span - 0.3; // the Pagoda St end of the south wall carries the bull pair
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
    if (i !== i1) place(statues, 'lion', lx, yb + 0.66, lz, yaw, 0.85, false);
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
  // real gateway floodlights at night (floodLights.ts); the emissive night glows above are reduced to match
  applyFloodlights(root, SRI_MARIAMMAN_FLOODS, 'mariamman');
  return root;
}
const KIRTI_ALL = ['kirtiA', 'kirtiB', 'kirtiC'];

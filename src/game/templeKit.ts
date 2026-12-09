import * as THREE from 'three';
import { textureLoader } from './ktx';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

/**
 * Shared kit for the procedural temples: CC0 PBR materials (ambientCG, see CREDITS.md) with
 * UVs in real-world metres, per-vertex tint + baked ambient occlusion, curved Chinese roofs
 * built from real half-round tile courses, roll ridges, dougong brackets, rafters, sculpted
 * stone lions, swept scaly dragons, painted door gods and gopuram deity figures.
 *
 * Everything is collected per material in a Kit and merged into one mesh per material.
 */

// ---------------------------------------------------------------------------------------------
// Materials
// ---------------------------------------------------------------------------------------------
const texCache = new Map<string, THREE.Texture>();
const loader = typeof document !== 'undefined' ? textureLoader : null;
/** Texture with UVs in metres: one repeat covers `metres`. Clones share the image Source. */
function tex(file: string, srgb: boolean, metres: number): THREE.Texture {
  const key = file + '|' + metres;
  let t = texCache.get(key);
  if (t) return t;
  let base = texCache.get(file);
  if (!base) { base = loader!.load('/textures/pbr/' + file); texCache.set(file, base); }
  t = base.clone();
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(1 / metres, 1 / metres);
  t.anisotropy = 8;
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  texCache.set(key, t);
  return t;
}
function pbrSet(name: string, metres: number) {
  const map = tex(`tpl_${name}_diff.jpg`, true, metres);
  const normalMap = tex(`tpl_${name}_nor.jpg`, false, metres);
  const roughnessMap = tex(`tpl_${name}_rough.jpg`, false, metres);
  return { map, normalMap, roughnessMap };
}

let matCache: Record<string, THREE.Material> | null = null;
const comp = (meanLinear: number) => new THREE.Color(1 / meanLinear, 1 / meanLinear, 1 / meanLinear);
/** Temple material library. All use vertex colours (tint x baked AO) on top of the PBR maps. */
export function templeMaterials(): Record<string, THREE.Material> {
  if (matCache) return matCache;
  const std = (o: THREE.MeshStandardMaterialParameters) => new THREE.MeshStandardMaterial({ vertexColors: true, ...o });
  const lap = lapTexture();
  const glazeNormal = tex('tpl_tile_glaze_nor.jpg', false, 1.2);
  matCache = {
    // glazed half-round roof tiles: lap shading texture in tile units, glaze ripple normal
    tile: std({ map: lap, color: comp(0.78), normalMap: glazeNormal, normalScale: new THREE.Vector2(0.35, 0.35), roughness: 0.32, metalness: 0.05, envMapIntensity: 1.2 }),
    // material.color compensates the diffuse map's mean albedo, so vertex tints read as the final
    // (lit) albedo: e.g. tint '#a8321f' gives that red, with the map adding only local variation
    granite: std({ ...pbrSet('granite', 1.6), color: comp(0.48), roughness: 1, envMapIntensity: 0.6 }),
    redLacquer: std({ ...pbrSet('paint', 2.2), color: comp(0.576), roughness: 0.9, normalScale: new THREE.Vector2(0.6, 0.6), envMapIntensity: 0.9 }),
    darkLacquer: std({ ...pbrSet('lacquer_dark', 2.0), color: comp(0.576), roughness: 0.8 }),
    timber: std({ ...pbrSet('timber', 1.6), color: comp(0.576), roughness: 1 }),
    gold: std({ ...pbrSet('goldleaf', 0.8), color: comp(0.572), metalness: 1, roughness: 0.75, normalScale: new THREE.Vector2(0.45, 0.45), envMapIntensity: 1.4 }),
    render: std({ ...pbrSet('render', 3.0), color: comp(0.574), roughness: 1, normalScale: new THREE.Vector2(0.7, 0.7) }),
    terracotta: std({ ...pbrSet('terracotta', 1.2), color: comp(0.576), roughness: 1 }),
    painted: std({ ...pbrSet('paint', 1.0), color: comp(0.576), roughness: 0.85, normalScale: new THREE.Vector2(0.5, 0.5) }),
    glass: std({ color: '#1a1512', roughness: 0.15, metalness: 0.3, envMapIntensity: 1.5 }),
    void: std({ color: '#ffffff', roughness: 1, metalness: 0 }),
    // silk lantern: ribbed red silk (u = around, v = up), lit from inside so the emissive map
    // glows warm through the cloth and darker along the bamboo ribs
    lantern: (() => {
      const t = lanternTexture();
      return new THREE.MeshStandardMaterial({ map: t, emissiveMap: t, color: '#ffffff', emissive: '#ff8a3a', emissiveIntensity: 0.55, roughness: 0.7, side: THREE.DoubleSide });
    })(),
    lamp: new THREE.MeshStandardMaterial({ color: '#ffd9a0', emissive: '#ffb860', emissiveIntensity: 0.9, roughness: 0.6 }),
  };
  registerNightGlow(matCache.lantern as THREE.MeshStandardMaterial, 0.55, 2.4);
  registerNightGlow(matCache.lamp as THREE.MeshStandardMaterial, 0.9, 2.2);
  return matCache;
}

/** Emissive materials (lanterns, lamp-lit interiors) that glow brighter at night. */
const nightGlow: { m: THREE.MeshStandardMaterial; day: number; night: number }[] = [];
let nightTimer = 0;
export function registerNightGlow(m: THREE.MeshStandardMaterial, day: number, night: number) {
  nightGlow.push({ m, day, night });
  m.emissiveIntensity = day;
  if (nightTimer || typeof window === 'undefined') return;
  let last = '';
  nightTimer = window.setInterval(() => {
    const tod = (window as unknown as { __zb?: { timeOfDay?: string } }).__zb?.timeOfDay ?? 'day';
    if (tod === last) return;
    last = tod;
    for (const g of nightGlow) g.m.emissiveIntensity = tod === 'night' ? g.night : g.day;
  }, 500);
}

/** Red silk lantern skin: 16 bamboo ribs and a gold band near each end (plain, no lettering). */
function lanternTexture() {
  const cv = document.createElement('canvas');
  cv.width = 512; cv.height = 256;
  const c = cv.getContext('2d')!;
  const g = c.createLinearGradient(0, 0, 0, 256);
  g.addColorStop(0, '#b0140c');
  g.addColorStop(0.5, '#ef3a1c');
  g.addColorStop(1, '#b0140c');
  c.fillStyle = g;
  c.fillRect(0, 0, 512, 256);
  for (let i = 0; i < 16; i++) {
    const x = (i / 16) * 512;
    const rg = c.createLinearGradient(x - 8, 0, x + 8, 0);
    rg.addColorStop(0, 'rgba(70,0,0,0)');
    rg.addColorStop(0.5, 'rgba(70,0,0,0.55)');
    rg.addColorStop(1, 'rgba(70,0,0,0)');
    c.fillStyle = rg;
    c.fillRect(x - 8, 0, 16, 256);
  }
  c.fillStyle = '#d9a63c';
  c.fillRect(0, 18, 512, 9);
  c.fillRect(0, 229, 512, 9);
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

/** One tile pitch (u) x one course (v): lap shadow at the lower edge of each tile, slight glaze sheen. */
function lapTexture() {
  const cv = document.createElement('canvas');
  cv.width = 64; cv.height = 128;
  const c = cv.getContext('2d')!;
  const g = c.createLinearGradient(0, 0, 0, 128);
  g.addColorStop(0, '#ffffff');
  g.addColorStop(0.72, '#e8e8e8');
  g.addColorStop(0.86, '#c9c9c9');
  g.addColorStop(0.9, '#5e5e5e'); // lap shadow under the course above
  g.addColorStop(0.97, '#a0a0a0');
  g.addColorStop(1, '#ffffff');
  c.fillStyle = g;
  c.fillRect(0, 0, 64, 128);
  // faint crazing / wear speckle
  for (let i = 0; i < 260; i++) {
    c.fillStyle = `rgba(${Math.random() < 0.5 ? '0,0,0' : '255,255,255'},${0.03 + Math.random() * 0.05})`;
    c.fillRect(Math.random() * 64, Math.random() * 128, 1 + Math.random() * 2, 1 + Math.random() * 2);
  }
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 8;
  return t;
}

// ---------------------------------------------------------------------------------------------
// Kit: geometry buckets per material with tint + AO vertex colours and metre UVs
// ---------------------------------------------------------------------------------------------
export type AoFn = (p: THREE.Vector3, n: THREE.Vector3) => number;
export interface AddOpts { tint?: THREE.ColorRepresentation; ao?: AoFn | number; uv?: 'world' | 'keep'; jitter?: number }

const _c = new THREE.Color(), _p = new THREE.Vector3(), _n = new THREE.Vector3();
export class Kit {
  parts = new Map<string, THREE.BufferGeometry[]>();
  tris = 0;
  byKey: Record<string, number> = {};
  /** global AO applied to everything (e.g. darken under eaves) on top of per-add AO */
  globalAo: AoFn | null = null;
  add(key: string, g: THREE.BufferGeometry, o: AddOpts = {}) {
    for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal' && k !== 'uv' && k !== 'color') g.deleteAttribute(k);
    if (!g.attributes.normal) g.computeVertexNormals();
    const pos = g.attributes.position as THREE.BufferAttribute, nor = g.attributes.normal as THREE.BufferAttribute;
    const n = pos.count;
    if (o.uv !== 'keep' || !g.attributes.uv) {
      const uv = new Float32Array(n * 2);
      for (let i = 0; i < n; i++) {
        const ax = Math.abs(nor.getX(i)), ay = Math.abs(nor.getY(i)), az = Math.abs(nor.getZ(i));
        const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
        if (ay > ax && ay > az) { uv[i * 2] = x; uv[i * 2 + 1] = z; }
        else if (ax > az) { uv[i * 2] = z; uv[i * 2 + 1] = y; }
        else { uv[i * 2] = x; uv[i * 2 + 1] = y; }
      }
      g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    }
    if (!g.attributes.color) {
      _c.set(o.tint ?? '#ffffff');
      const jit = o.jitter ?? 0;
      const jr = jit ? 1 + (Math.random() - 0.5) * 2 * jit : 1;
      const col = new Float32Array(n * 3);
      for (let i = 0; i < n; i++) {
        _p.fromBufferAttribute(pos, i); _n.fromBufferAttribute(nor, i);
        let a = typeof o.ao === 'function' ? o.ao(_p, _n) : (o.ao ?? 1);
        if (this.globalAo) a *= this.globalAo(_p, _n);
        a *= jr;
        col[i * 3] = _c.r * a; col[i * 3 + 1] = _c.g * a; col[i * 3 + 2] = _c.b * a;
      }
      g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    } else if (this.globalAo) {
      const col = g.attributes.color as THREE.BufferAttribute;
      for (let i = 0; i < n; i++) {
        _p.fromBufferAttribute(pos, i); _n.fromBufferAttribute(nor, i);
        const a = this.globalAo(_p, _n);
        col.setXYZ(i, col.getX(i) * a, col.getY(i) * a, col.getZ(i) * a);
      }
    }
    if (!g.index) {
      const idx = new Uint32Array(n);
      for (let i = 0; i < n; i++) idx[i] = i;
      g.setIndex(new THREE.BufferAttribute(idx, 1));
    }
    this.tris += g.index!.count / 3;
    this.byKey[key] = (this.byKey[key] || 0) + g.index!.count / 3;
    let arr = this.parts.get(key);
    if (!arr) this.parts.set(key, (arr = []));
    arr.push(g);
    return g;
  }
  box(key: string, w: number, h: number, d: number, x: number, y: number, z: number, o: AddOpts & { ry?: number } = {}) {
    const g = new THREE.BoxGeometry(w, h, d);
    if (o.ry) g.rotateY(o.ry);
    g.translate(x, y + h / 2, z);
    return this.add(key, g, o);
  }
  /** a room seen from outside through an opening: box with faces turned inward (front face culled) */
  room(key: string, w: number, h: number, d: number, x: number, y: number, z: number, o: AddOpts = {}) {
    const g = new THREE.BoxGeometry(w, h, d);
    const idx = g.index!.array as Uint16Array;
    for (let i = 0; i < idx.length; i += 3) { const t = idx[i + 1]; idx[i + 1] = idx[i + 2]; idx[i + 2] = t; }
    const n = g.attributes.normal as THREE.BufferAttribute;
    for (let i = 0; i < n.count; i++) n.setXYZ(i, -n.getX(i), -n.getY(i), -n.getZ(i));
    g.translate(x, y + h / 2, z);
    return this.add(key, g, o);
  }
  cyl(key: string, r0: number, r1: number, h: number, x: number, y: number, z: number, seg = 12, o: AddOpts = {}) {
    const g = new THREE.CylinderGeometry(r1, r0, h, seg);
    g.translate(x, y + h / 2, z);
    return this.add(key, g, o);
  }
  build(mats: Record<string, THREE.Material>, shadows = true): THREE.Group {
    const grp = new THREE.Group();
    for (const [k, geos] of this.parts) {
      if (!geos.length) continue;
      // merge in chunks so huge buckets keep 32-bit index friendly sizes
      const merged = mergeGeometries(geos, false);
      if (!merged) { console.warn('templeKit: merge failed', k); continue; }
      const m = new THREE.Mesh(merged, mats[k] ?? mats.void);
      m.castShadow = shadows;
      m.receiveShadow = true;
      m.name = 'temple_' + k;
      grp.add(m);
    }
    return grp;
  }
}

// ---------------------------------------------------------------------------------------------
// Sweeps (roll ridges, horns, dragons)
// ---------------------------------------------------------------------------------------------
export interface SweepOpts {
  radial?: number;
  segs?: number;
  scales?: number; // relative bump amplitude for a scaly surface
  flatY?: number; // squash cross-section vertically
  colorFn?: (s: number, ang: number, up: number) => THREE.Color | null; // per-vertex colour
  capEnds?: boolean;
}
const UP = new THREE.Vector3(0, 1, 0);
export function sweep(pts: THREE.Vector3[], radius: (s: number) => number, o: SweepOpts = {}): THREE.BufferGeometry {
  const radial = o.radial ?? 8;
  const curve = new THREE.CatmullRomCurve3(pts, false, 'centripetal');
  const segs = o.segs ?? Math.max(6, Math.round(curve.getLength() / 0.12));
  const pos: number[] = [], col: number[] = [], idx: number[] = [];
  const T = new THREE.Vector3(), N = new THREE.Vector3(), B = new THREE.Vector3(), P = new THREE.Vector3();
  let prevN = new THREE.Vector3();
  for (let j = 0; j <= segs; j++) {
    const s = j / segs;
    curve.getPointAt(s, P);
    curve.getTangentAt(s, T);
    // parallel transport-ish: keep "up" side up where possible
    B.crossVectors(T, UP);
    if (B.lengthSq() < 1e-4) B.crossVectors(T, prevN.lengthSq() ? prevN : new THREE.Vector3(1, 0, 0));
    B.normalize();
    N.crossVectors(B, T).normalize(); // points roughly up
    prevN.copy(N);
    const r = radius(s);
    for (let i = 0; i <= radial; i++) {
      const a = (i / radial) * Math.PI * 2;
      let rr = r;
      if (o.scales) {
        const ph = (i + (j % 2) * 0.5) % 1;
        rr *= 1 + o.scales * (((i + j) % 2) ? 1 : -0.4) * (ph < 2 ? 1 : 1);
      }
      const cy = Math.cos(a) * (o.flatY ?? 1), cx = Math.sin(a);
      pos.push(P.x + (N.x * cy + B.x * cx) * rr, P.y + (N.y * cy + B.y * cx) * rr, P.z + (N.z * cy + B.z * cx) * rr);
      if (o.colorFn) {
        const c = o.colorFn(s, a, Math.cos(a)) ?? new THREE.Color(1, 1, 1);
        col.push(c.r, c.g, c.b);
      }
    }
  }
  for (let j = 0; j < segs; j++)
    for (let i = 0; i < radial; i++) {
      const a = j * (radial + 1) + i, b = a + radial + 1;
      idx.push(a, b, a + 1, b, b + 1, a + 1);
    }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  if (o.colorFn) g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

// ---------------------------------------------------------------------------------------------
// Curved Chinese roof with real tile courses
// ---------------------------------------------------------------------------------------------
export interface RoofOpts {
  x?: number; z?: number;
  ow: number; od: number; // outer eave rectangle
  run: number; // horizontal run from eave to the inner rectangle (same on all sides)
  y: number; // eave height (top of tiles at the eave)
  rise: number; // height gain from eave to inner rectangle
  upturn?: number; // corner lift (m)
  tint: THREE.ColorRepresentation;
  edgeTint?: THREE.ColorRepresentation; // glazed band along the eave (Hokkien green edge tiles)
  pitch?: number; // tile pitch along the eave
  rows?: number;
  gable?: number; // xieshan: rise of a gable roof sitting on the inner rectangle (0 = none)
  ridgeTint?: THREE.ColorRepresentation;
  soffitTint?: THREE.ColorRepresentation;
  fasciaKey?: string; fasciaTint?: THREE.ColorRepresentation;
  rafters?: boolean;
  figures?: boolean;
  ridgeEnds?: 'curl' | 'swallow' | 'none';
  ridgeAlongX?: boolean; // force the gable ridge to run along x
  horn?: number; // scale of the upswept corner horns
  ridgeH?: number;
  flatFaces?: number[]; // faces built without tile corrugation (rarely seen)
  skipFaces?: number[]; // faces (0 front +z, 1 +x, 2 back -z, 3 -x) to omit (walls behind)
}
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));

/**
 * Adds a roof to `hi` (corrugated tile geometry, eave caps, rafters, figures) and `lo` (flat
 * low-poly version for distance) and `both` (ridges, soffit, fascia: visible at every LOD).
 */
export function roof(hi: Kit, lo: Kit, both: Kit, o: RoofOpts) {
  const ox = o.x ?? 0, oz = o.z ?? 0;
  const pitch = o.pitch ?? 0.5;
  const rows = o.rows ?? 4;
  const up = o.upturn ?? 0.9;
  const tint = new THREE.Color(o.tint);
  const edge = o.edgeTint !== undefined ? new THREE.Color(o.edgeTint) : null;
  const run = Math.min(o.run, Math.min(o.ow, o.od) / 2 - 0.05);
  const F = Math.max(1.6, Math.min(o.ow, o.od) * 0.3);
  const faces = [
    { n: [0, 1], e: [1, 0], Lo: o.ow / 2, ho: o.od / 2 },
    { n: [1, 0], e: [0, -1], Lo: o.od / 2, ho: o.ow / 2 },
    { n: [0, -1], e: [-1, 0], Lo: o.ow / 2, ho: o.od / 2 },
    { n: [-1, 0], e: [0, 1], Lo: o.od / 2, ho: o.ow / 2 },
  ];
  const prof = (t: number) => o.rise * Math.pow(t, 1.65);
  const P = (f: typeof faces[0], a: number, t: number, out = new THREE.Vector3()) => {
    const half = f.Lo - run * t;
    const ac = clamp(a, -half, half);
    const c = f.Lo - Math.abs(ac);
    const lift = up * Math.pow(Math.max(0, 1 - c / F), 2.4) * Math.pow(1 - t, 1.4);
    const d = f.ho - run * t;
    const sg = Math.sign(ac) || 1;
    // plan sweep: corners push out along the diagonal
    const k = 0.32 * lift;
    const ex = f.e[0] * sg + f.n[0], ez = f.e[1] * sg + f.n[1];
    out.set(ox + f.e[0] * ac + f.n[0] * d + ex * k, o.y + prof(t) + lift, oz + f.e[1] * ac + f.n[1] * d + ez * k);
    return out;
  };
    const tileH = 0.1;
  const v = new THREE.Vector3();
  faces.forEach((f, fi) => {
    if (o.skipFaces?.includes(fi)) return;
    // --- hi: corrugated tile surface
    const flat = !!o.flatFaces?.includes(fi);
    const nTiles = Math.ceil((2 * f.Lo) / pitch);
    const cols = nTiles * 3;
    const a0 = -nTiles * pitch / 2;
    const pos: number[] = [], uv: number[] = [], col: number[] = [], idx: number[] = [];
    const tileVar: number[] = [];
    for (let i = 0; i < nTiles; i++) tileVar.push(0.9 + Math.random() * 0.14);
    for (let j = 0; j <= rows; j++) {
      const t = j / rows;
      let slope = 0;
      for (let q = 0; q < j; q++) {
        const t0 = q / rows, t1 = (q + 1) / rows;
        slope += Math.hypot(run * (t1 - t0), prof(t1) - prof(t0));
      }
      for (let i = 0; i <= cols; i++) {
        const FR = [0, 0.36, 0.64];
        const a = a0 + (Math.floor(i / 3) + FR[i % 3]) * pitch;
        P(f, a, t, v);
        const b = (i % 3) === 0 ? 0 : 0.92;
        pos.push(v.x, v.y + b * tileH + 0.02, v.z);
        uv.push(a / pitch, slope / 0.36);
        const ti = Math.min(nTiles - 1, Math.floor(i / 3));
        // channels darker (cavity AO) and grimier towards the eave where rain runs off
        const ao = (0.55 + 0.45 * b) * tileVar[ti] * (1 - 0.12 * (1 - b) * (1 - t));
        const tc = edge && t < 0.2 ? edge : tint;
        col.push(tc.r * ao, tc.g * ao, tc.b * ao);
      }
    }
    for (let j = 0; j < rows; j++)
      for (let i = 0; i < cols; i++) {
        const A = j * (cols + 1) + i, B = A + cols + 1;
        idx.push(A, A + 1, B + 1, A, B + 1, B);
      }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    g.setIndex(idx);
    g.computeVertexNormals();
    fixUp(g, idx);
    if (!flat) hi.add('tile', g, { uv: 'keep' });

    // --- lo: same surface, 4 tiles per column, no corrugation
    {
      const lc = Math.max(4, Math.ceil(nTiles / 4)), lr = Math.min(5, rows);
      const lp: number[] = [], lu: number[] = [], lcl: number[] = [], li: number[] = [];
      for (let j = 0; j <= lr; j++) {
        const t = j / lr;
        for (let i = 0; i <= lc; i++) {
          const a = a0 + (i / lc) * nTiles * pitch;
          P(f, a, t, v);
          lp.push(v.x, v.y + 0.07, v.z);
          lu.push(a / pitch, t * 20);
          lcl.push(tint.r * 0.62, tint.g * 0.62, tint.b * 0.62);
        }
      }
      for (let j = 0; j < lr; j++)
        for (let i = 0; i < lc; i++) {
          const A = j * (lc + 1) + i, B = A + lc + 1;
          li.push(A, A + 1, B + 1, A, B + 1, B);
        }
      const gl = new THREE.BufferGeometry();
      gl.setAttribute('position', new THREE.Float32BufferAttribute(lp, 3));
      gl.setAttribute('uv', new THREE.Float32BufferAttribute(lu, 2));
      gl.setAttribute('color', new THREE.Float32BufferAttribute(lcl, 3));
      gl.setIndex(li);
      gl.computeVertexNormals();
      fixUp(gl, li);
      lo.add('tile', gl, { uv: 'keep' });
      if (flat) hi.add('tile', gl.clone(), { uv: 'keep' });
    }

    // --- soffit (underside), coarse; dark lacquer, darkest deep under the eave (AO)
    {
      const sc = Math.max(4, Math.ceil(nTiles / 3)), sr = 4;
      const sp: number[] = [], si: number[] = [], scol: number[] = [];
      const st = new THREE.Color(o.soffitTint ?? '#5a1c14');
      for (let j = 0; j <= sr; j++) {
        const t = (j / sr) * 0.75;
        for (let i = 0; i <= sc; i++) {
          const a = a0 + (i / sc) * nTiles * pitch;
          P(f, a, t, v);
          sp.push(v.x, v.y - 0.32 - 0.25 * t, v.z);
          const ao = 0.75 - 0.45 * (t / 0.75);
          scol.push(st.r * ao, st.g * ao, st.b * ao);
        }
      }
      for (let j = 0; j < sr; j++)
        for (let i = 0; i < sc; i++) {
          const A = j * (sc + 1) + i, B = A + sc + 1;
          si.push(A, B + 1, A + 1, A, B, B + 1);
        }
      const gs = new THREE.BufferGeometry();
      gs.setAttribute('position', new THREE.Float32BufferAttribute(sp, 3));
      gs.setAttribute('color', new THREE.Float32BufferAttribute(scol, 3));
      gs.setIndex(si);
      gs.computeVertexNormals();
      fixUp(gs, si, true);
      both.add('redLacquer', gs);
      // fascia board along the eave edge
      const fp: number[] = [], fidx: number[] = [];
      const fc = Math.max(8, Math.ceil(nTiles / 2));
      for (let i = 0; i <= fc; i++) {
        P(f, a0 + (i / fc) * nTiles * pitch, 0, v);
        fp.push(v.x + f.n[0] * 0.04, v.y + 0.04, v.z + f.n[1] * 0.04, v.x + f.n[0] * 0.04, v.y - 0.34, v.z + f.n[1] * 0.04);
        if (i < fc) { const q = i * 2; fidx.push(q, q + 1, q + 3, q, q + 3, q + 2); }
      }
      const gf = new THREE.BufferGeometry();
      gf.setAttribute('position', new THREE.Float32BufferAttribute(fp, 3));
      gf.setIndex(fidx);
      gf.computeVertexNormals();
      const nn = gf.attributes.normal;
      if (nn.getX(0) * f.n[0] + nn.getZ(0) * f.n[1] < 0) { for (let q = 0; q < fidx.length; q += 3) { const tt = fidx[q + 1]; fidx[q + 1] = fidx[q + 2]; fidx[q + 2] = tt; } gf.setIndex(fidx); gf.computeVertexNormals(); }
      both.add(o.fasciaKey ?? 'redLacquer', gf, { tint: o.fasciaTint ?? '#7a2216' });
    }

    // --- hi detail: round eave-end tiles (wadang), rafters
    {
      const capG = new THREE.CircleGeometry(0.08, 7);
      const m = new THREE.Matrix4(), q = new THREE.Quaternion();
      const yaw = Math.atan2(f.n[0], f.n[1]);
      q.setFromAxisAngle(UP, yaw);
      for (let i = 0; i < nTiles && !flat; i++) {
        const a = a0 + (i + 0.5) * pitch;
        if (Math.abs(a) > f.Lo - 0.15) continue;
        P(f, a, 0, v);
        const c = capG.clone();
        m.compose(new THREE.Vector3(v.x + f.n[0] * 0.03, v.y + tileH * 0.55, v.z + f.n[1] * 0.03), q, new THREE.Vector3(1, 1, 1));
        c.applyMatrix4(m);
        hi.add('tile', c, { tint: (edge ?? tint).clone().multiplyScalar(0.8), uv: 'world' });
      }
      if (o.rafters) {
        for (let a = -f.Lo + 0.5; a <= f.Lo - 0.5; a += 0.6) {
          P(f, a, 0, v);
          const top = v.clone().setY(v.y - 0.36);
          P(f, a, 0.35, v);
          const inner = v.clone().setY(v.y - 0.5);
          const r = sweep([top.clone().add(new THREE.Vector3(f.n[0] * 0.08, 0, f.n[1] * 0.08)), inner], () => 0.06, { radial: 4, segs: 1 });
          hi.add('redLacquer', r, { tint: o.soffitTint ?? '#6a1f15', ao: 0.8 });
          const endCap = new THREE.PlaneGeometry(0.12, 0.12);
          m.compose(top.clone().add(new THREE.Vector3(f.n[0] * 0.09, 0, f.n[1] * 0.09)), q, new THREE.Vector3(1, 1, 1));
          endCap.applyMatrix4(m);
          hi.add('gold', endCap);
        }
      }
    }

    // --- hip ridge from the outer corner (a = -Lo side of this face's start) up to the inner corner
    {
      const pts: THREE.Vector3[] = [];
      for (let j = 0; j <= 8; j++) { P(f, -f.Lo, j / 8, v); pts.push(v.clone().setY(v.y + 0.16)); }
      // upswept horn at the eave corner, curling up and out
      const c0 = pts[0], c1 = pts[1];
      const outv = c0.clone().sub(c1).setY(0).normalize();
      const hs = o.horn ?? 1;
      const horn = [c0.clone().addScaledVector(outv, 0.55 * hs).setY(c0.y + 0.22 * hs), c0.clone().addScaledVector(outv, 0.95 * hs).setY(c0.y + 0.6 * hs), c0.clone().addScaledVector(outv, 1.05 * hs).setY(c0.y + 0.95 * hs)];
      const all = [...horn.reverse(), ...pts];
      const rt = new THREE.Color(o.ridgeTint ?? o.tint).multiplyScalar(0.85);
      const nH = 3;
      const g2 = sweep(all, (s) => {
        const u = s * (all.length - 1);
        return u < nH ? 0.05 + 0.11 * (u / nH) : 0.16;
      }, { radial: 6, flatY: 1.25, segs: 14 });
      both.add('tile', g2, { tint: rt, ao: (p, n) => 0.75 + 0.25 * Math.max(0, n.y), uv: 'world' });
      if (o.figures && run > 2) {
        // a short procession of glazed guardian figures on the lower hip
        for (let k = 0; k < 2; k++) {
          P(f, -f.Lo, 0.1 + k * 0.08, v);
          const body = new THREE.CylinderGeometry(0.07, 0.11, 0.3, 6);
          body.translate(v.x, v.y + 0.44, v.z);
          hi.add('tile', body, { tint: k === 0 ? '#c79a3a' : rt });
          const head = new THREE.SphereGeometry(0.085, 6, 5);
          head.translate(v.x, v.y + 0.66, v.z);
          hi.add('tile', head, { tint: k === 0 ? '#c79a3a' : rt });
        }
      }
    }
  });

  // --- top: ridge along the inner rectangle (hip) or gable on top (xieshan)
  const iw = o.ow - 2 * run, id = o.od - 2 * run;
  const yTop = o.y + o.rise;
  const rt = new THREE.Color(o.ridgeTint ?? o.tint).multiplyScalar(0.85);
  const rh = o.ridgeH ?? 0.55;
  if (o.gable && o.gable > 0) {
    // gable roof sitting on the inner rectangle; ridge runs along the longer side
    const alongX = o.ridgeAlongX ?? iw >= id;
    const L = (alongX ? iw : id) / 2 + 0.35, H = (alongX ? id : iw) / 2;
    for (const sg of [1, -1]) {
      const f = alongX ? { n: [0, sg], e: [sg, 0] } : { n: [sg, 0], e: [0, -sg] };
      const nT = Math.ceil((2 * L) / pitch), cols = nT * 3, gr = 5;
      const pos: number[] = [], uv: number[] = [], col: number[] = [], idx: number[] = [];
      for (let j = 0; j <= gr; j++) {
        const t = j / gr;
        for (let i = 0; i <= cols; i++) {
          const a = -L + ((Math.floor(i / 3) + [0, 0.36, 0.64][i % 3]) / nT) * 2 * L;
          const b = (i % 3) === 0 ? 0 : 0.92;
          const d = H * (1 - t) + 0.25 * (1 - t);
          const y = yTop + o.gable * Math.pow(t, 1.3) + b * tileH + 0.02;
          pos.push(ox + f.e[0] * a + f.n[0] * d, y, oz + f.e[1] * a + f.n[1] * d);
          uv.push(a / pitch, (t * Math.hypot(H, o.gable)) / 0.36);
          const ao = 0.55 + 0.45 * b;
          col.push(tint.r * ao, tint.g * ao, tint.b * ao);
        }
      }
      for (let j = 0; j < gr; j++) for (let i = 0; i < cols; i++) { const A = j * (cols + 1) + i, B = A + cols + 1; idx.push(A, A + 1, B + 1, A, B + 1, B); }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
      g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
      g.setIndex(idx); g.computeVertexNormals(); fixUp(g, idx);
      hi.add('tile', g, { uv: 'keep' });
      const gl = g.clone();
      lo.add('tile', gl, { uv: 'keep' });
    }
    // gable triangles (red with gold suspended fish ornament)
    for (const sg of [1, -1]) {
      const sh = new THREE.Shape();
      sh.moveTo(-H - 0.1, 0); sh.lineTo(H + 0.1, 0); sh.lineTo(0, o.gable + 0.05); sh.closePath();
      const tri = new THREE.ShapeGeometry(sh);
      if (alongX) { tri.rotateY(sg > 0 ? Math.PI / 2 : -Math.PI / 2); tri.translate(ox + sg * (L - 0.25), yTop, oz); }
      else { if (sg < 0) tri.rotateY(Math.PI); tri.translate(ox, yTop, oz + sg * (L - 0.25)); }
      both.add('redLacquer', tri, { tint: '#8a2a1c', ao: 0.85 });
      const fish = new THREE.ConeGeometry(0.2, 0.9, 6);
      fish.rotateX(Math.PI);
      if (alongX) fish.translate(ox + sg * (L - 0.2), yTop + o.gable * 0.55, oz);
      else fish.translate(ox, yTop + o.gable * 0.55, oz + sg * (L - 0.2));
      both.add('gold', fish);
    }
    const ridgeY = yTop + o.gable + 0.1;
    mainRidge(both, hi, alongX, L + 0.2, ox, oz, ridgeY, rh, rt, o.ridgeEnds ?? 'curl');
  } else {
    const alongX = iw >= id;
    const L = (alongX ? iw : id) / 2;
    if (L > 0.3) mainRidge(both, hi, alongX, L + 0.1, ox, oz, yTop + 0.05, rh, rt, o.ridgeEnds ?? 'curl');
  }
}

function mainRidge(both: Kit, hi: Kit, alongX: boolean, L: number, ox: number, oz: number, y: number, h: number, tint: THREE.Color, ends: 'curl' | 'swallow' | 'none') {
  const at = (a: number, yy: number) => (alongX ? new THREE.Vector3(ox + a, yy, oz) : new THREE.Vector3(ox, yy, oz + a));
  // stacked ridge: base course, tile band, roll on top
  const g = new THREE.BoxGeometry(alongX ? 2 * L : 0.5, h, alongX ? 0.5 : 2 * L);
  g.translate(ox, y + h / 2, oz);
  both.add('tile', g, { tint: tint.clone().multiplyScalar(0.9), ao: (p, n) => (n.y > 0.5 ? 1 : 0.8) });
  const band = new THREE.BoxGeometry(alongX ? 2 * L - 0.2 : 0.56, 0.12, alongX ? 0.56 : 2 * L - 0.2);
  band.translate(ox, y + h * 0.55, oz);
  both.add('tile', band, { tint: tint.clone().multiplyScalar(0.7) });
  const roll: THREE.Vector3[] = [];
  const sw = ends === 'swallow';
  for (let k = 0; k <= 10; k++) {
    const a = -L + (2 * L * k) / 10;
    const f = Math.abs(a) / L;
    roll.push(at(a, y + h + (sw ? Math.pow(f, 4) * 0.55 : 0)));
  }
  both.add('tile', sweep(roll, () => 0.18, { radial: 8, segs: 24 }), { tint });
  if (ends === 'none') return;
  for (const sg of [-1, 1]) {
    // ridge-end ornament: a sculpted curl (chiwen / swallowtail) sweeping up and back in
    const e = at(sg * L, y + h + (sw ? 0.55 : 0));
    const pts = sw
      ? [e, at(sg * (L + 0.45), e.y + 0.3), at(sg * (L + 0.75), e.y + 0.75), at(sg * (L + 0.65), e.y + 1.05)]
      : [e.clone().setY(y), at(sg * (L + 0.1), y + h + 0.6), at(sg * (L - 0.15), y + h + 1.3), at(sg * (L - 0.55), y + h + 1.45), at(sg * (L - 0.7), y + h + 1.1), at(sg * (L - 0.5), y + h + 0.95)];
    both.add('tile', sweep(pts, (s) => (sw ? 0.2 - 0.14 * s : 0.26 - 0.13 * s), { radial: 8, flatY: sw ? 1 : 0.55, segs: 20 }), { tint: tint.clone().multiplyScalar(1.05) });
    if (!sw) {
      // fin plate on the curl
      const fin = new THREE.BoxGeometry(alongX ? 0.5 : 0.08, 0.9, alongX ? 0.08 : 0.5);
      const pp = at(sg * (L - 0.1), y + h + 0.5);
      fin.translate(pp.x, pp.y, pp.z);
      hi.add('tile', fin, { tint: tint.clone().multiplyScalar(0.8) });
    }
  }
}

/** make a grid surface face up (or down when `down`) */
function fixUp(g: THREE.BufferGeometry, idx: number[], down = false) {
  const nrm = g.getAttribute('normal') as THREE.BufferAttribute;
  let sy = 0;
  for (let i = 0; i < nrm.count; i += 7) sy += nrm.getY(i);
  if ((sy < 0) !== down) {
    for (let q = 0; q < idx.length; q += 3) { const t = idx[q + 1]; idx[q + 1] = idx[q + 2]; idx[q + 2] = t; }
    g.setIndex(idx);
    g.computeVertexNormals();
  }
}

// ---------------------------------------------------------------------------------------------
// Dougong bracket sets
// ---------------------------------------------------------------------------------------------
let bracketProto: { red: THREE.BufferGeometry; gold: THREE.BufferGeometry; green: THREE.BufferGeometry } | null = null;
function bracketSet() {
  if (bracketProto) return bracketProto;
  const red: THREE.BufferGeometry[] = [], gold: THREE.BufferGeometry[] = [], green: THREE.BufferGeometry[] = [];
  const b = (arr: THREE.BufferGeometry[], w: number, h: number, d: number, x: number, y: number, z: number) => {
    const g = new THREE.BoxGeometry(w, h, d); g.translate(x, y + h / 2, z); arr.push(g);
  };
  // dou (block) on the beam, gong (arm) along the wall, ang (cantilever) projecting out, then a
  // second, wider tier of arms carrying the purlin; small blocks merged into the arms' gold caps
  b(red, 0.34, 0.2, 0.34, 0, 0, 0);
  b(green, 1.0, 0.16, 0.16, 0, 0.2, 0);
  b(red, 0.16, 0.16, 0.9, 0, 0.2, 0.18);
  b(gold, 1.1, 0.12, 0.22, 0, 0.36, 0);
  b(green, 1.5, 0.15, 0.16, 0, 0.48, 0.05);
  b(red, 0.16, 0.15, 1.3, 0, 0.48, 0.3);
  b(gold, 1.6, 0.12, 0.22, 0, 0.63, 0.05);
  bracketProto = { red: mergeGeometries(red)!, gold: mergeGeometries(gold)!, green: mergeGeometries(green)! };
  return bracketProto;
}
/** a row of bracket sets along a wall from (x0,z0) to (x1,z1), projecting along the outward normal */
export function bracketRow(kit: Kit, x0: number, z0: number, x1: number, z1: number, y: number, spacing = 1.3, scale = 1, colours = { red: '#7c2418', gold: '#b8903c', green: '#2f5e4c' }) {
  const L = Math.hypot(x1 - x0, z1 - z0);
  const n = Math.max(2, Math.round(L / (spacing * 1.8)));
  const dx = (x1 - x0) / L, dz = (z1 - z0) / L;
  const yaw = Math.atan2(dz, -dx) - Math.PI / 2; // local +z -> outward (right-hand normal of the run)
  const proto = bracketSet();
  const m = new THREE.Matrix4(), q = new THREE.Quaternion().setFromAxisAngle(UP, yaw);
  const s = new THREE.Vector3(scale, scale, scale);
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    m.compose(new THREE.Vector3(x0 + (x1 - x0) * t, y, z0 + (z1 - z0) * t), q, s);
    kit.add('redLacquer', proto.red.clone().applyMatrix4(m), { tint: colours.red, ao: 0.85 });
    kit.add('gold', proto.gold.clone().applyMatrix4(m), { tint: colours.gold });
    kit.add('painted', proto.green.clone().applyMatrix4(m), { tint: colours.green });
  }
}
/** brackets on all four sides of a rectangle (outward facing) */
export function bracketRing(kit: Kit, w: number, d: number, y: number, spacing = 1.3, scale = 1, cx = 0, cz = 0, colours?: { red: string; gold: string; green: string }) {
  const hw = w / 2, hd = d / 2;
  bracketRow(kit, cx - hw, cz + hd, cx + hw, cz + hd, y, spacing, scale, colours);
  bracketRow(kit, cx + hw, cz + hd, cx + hw, cz - hd, y, spacing, scale, colours);
  bracketRow(kit, cx + hw, cz - hd, cx - hw, cz - hd, y, spacing, scale, colours);
  bracketRow(kit, cx - hw, cz - hd, cx - hw, cz + hd, y, spacing, scale, colours);
}

// ---------------------------------------------------------------------------------------------
// Sculpture: guardian lion (shishi) in granite
// ---------------------------------------------------------------------------------------------
/** Seated guardian lion facing local +z; `female` rests a paw on a cub, male on a ball. */
export function stoneLion(kit: Kit, key: string, x: number, y: number, z: number, yaw: number, scale = 1, female = false, tint: THREE.ColorRepresentation = '#c9c4ba') {
  const parts: THREE.BufferGeometry[] = [];
  const sph = (r: number, sx: number, sy: number, sz: number, px: number, py: number, pz: number, ws = 12, hs = 9) => {
    const g = new THREE.SphereGeometry(r, ws, hs); g.scale(sx, sy, sz); g.translate(px, py, pz); parts.push(g); return g;
  };
  const lathe = (profile: [number, number][], px: number, py: number, pz: number, rx = 0, seg = 12) => {
    const g = new THREE.LatheGeometry(profile.map(([r, h]) => new THREE.Vector2(r, h)), seg);
    if (rx) g.rotateX(rx);
    g.translate(px, py, pz); parts.push(g); return g;
  };
  // plinth with moulded top and a carved panel band
  const pl = new THREE.BoxGeometry(1.0, 0.18, 1.3); pl.translate(0, 0.09, 0); parts.push(pl);
  const pl2 = new THREE.BoxGeometry(0.9, 0.1, 1.2); pl2.translate(0, 0.23, 0); parts.push(pl2);
  // haunches + back
  sph(0.34, 1.15, 0.85, 1.25, 0, 0.55, -0.22);
  // torso: upright tapered chest
  lathe([[0.0, 0], [0.3, 0.02], [0.33, 0.25], [0.3, 0.55], [0.24, 0.72], [0, 0.76]], 0, 0.38, 0.02, -0.25);
  // forelegs: straight columns with paws and toes
  for (const sx of [-0.15, 0.15]) {
    lathe([[0.0, 0], [0.1, 0.0], [0.085, 0.25], [0.095, 0.5], [0.07, 0.62], [0, 0.64]], sx, 0.28, 0.3, 0, 8);
    sph(0.1, 1.0, 0.6, 1.3, sx, 0.32, 0.38, 8, 6);
    for (const tx of [-0.05, 0, 0.05]) sph(0.035, 1, 1, 1, sx + tx, 0.3, 0.5, 6, 4);
  }
  // hind paws
  for (const sx of [-0.3, 0.3]) sph(0.1, 1.0, 0.55, 1.4, sx, 0.31, 0.08, 8, 6);
  // head: big round head with prominent brow, flat broad muzzle, open mouth, bulging eyes
  const hy = 1.12, hz = 0.18;
  sph(0.27, 1.12, 0.95, 0.95, 0, hy, hz);
  sph(0.15, 1.5, 0.75, 0.9, 0, hy - 0.06, hz + 0.2); // muzzle
  sph(0.07, 1.6, 0.6, 1, 0, hy + 0.03, hz + 0.31, 8, 6); // nose
  sph(0.12, 1.5, 0.45, 0.9, 0, hy - 0.18, hz + 0.18, 10, 6); // lower jaw
  for (const sx of [-0.1, 0.1]) {
    sph(0.06, 1, 0.9, 0.8, sx, hy + 0.11, hz + 0.21, 8, 6); // eyes
    sph(0.075, 1.4, 0.5, 0.8, sx, hy + 0.18, hz + 0.18, 8, 5); // brow
    sph(0.06, 0.7, 1.2, 0.6, sx * 2.5, hy + 0.12, hz - 0.02, 6, 5); // ears
  }
  // curly mane: rows of snail-shell curls over the head and down the back of the neck
  for (let ring = 0; ring < 4; ring++) {
    const rr = 0.3 + ring * 0.035;
    const n = 7 + ring * 2;
    for (let k = 0; k < n; k++) {
      const a = (-0.9 + (1.8 * k) / (n - 1)) * Math.PI * 0.55;
      const elev = 0.9 - ring * 0.45;
      const px = Math.sin(a) * rr * Math.cos(elev * 0.5);
      const py = hy + Math.cos(a) * rr * 0.75 * Math.sin(elev + 0.8) - ring * 0.08;
      const pz = hz - 0.06 - ring * 0.06 - Math.abs(Math.sin(a)) * 0.05;
      sph(0.065 - ring * 0.004, 1, 1, 0.8, px, py, pz, 7, 5);
    }
  }
  // chest bell on a ribbon collar
  lathe([[0.0, 0], [0.18, 0.0], [0.2, 0.05], [0.18, 0.08], [0, 0.08]], 0, 0.86, 0.13, -0.35, 12);
  sph(0.06, 1, 1, 1, 0, 0.82, 0.3, 8, 6);
  // tail: a flame-like curl against the back
  sph(0.09, 1, 1.6, 0.8, 0, 0.78, -0.48, 8, 6);
  sph(0.07, 1, 1, 1, 0, 0.98, -0.44, 8, 6);
  // ball (male) or cub (female) under one forepaw
  if (female) { sph(0.11, 1, 0.9, 1.2, 0.27, 0.36, 0.42, 8, 6); sph(0.08, 1, 1, 1, 0.27, 0.48, 0.52, 8, 6); }
  else sph(0.14, 1, 1, 1, 0.28, 0.4, 0.42, 12, 9);
  const g = mergeGeometries(parts.map((p) => (p.index ? p : p)), false)!;
  g.scale(scale, scale, scale);
  g.rotateY(yaw);
  g.translate(x, y, z);
  g.computeVertexNormals();
  // AO: crevices are lower & recessed; darker near the plinth and under the chin
  kit.add(key, g, {
    tint,
    ao: (p, n) => {
      const ly = (p.y - y) / scale;
      return 0.62 + 0.3 * Math.max(0, n.y * 0.5 + 0.5) + 0.08 * Math.min(1, ly);
    },
  });
}

// ---------------------------------------------------------------------------------------------
// Sculpture: swept dragon with scales, dorsal fins, horns, whiskers, claws
// ---------------------------------------------------------------------------------------------
export interface DragonOpts { r?: number; body?: THREE.ColorRepresentation; belly?: THREE.ColorRepresentation; fin?: THREE.ColorRepresentation; head?: THREE.ColorRepresentation; key?: string; legs?: boolean }
/** Body follows `pts` from the head (pts[0]) to the tail. */
export function dragon(kit: Kit, pts: THREE.Vector3[], o: DragonOpts = {}) {
  const r = o.r ?? 0.16;
  const key = o.key ?? 'tile';
  const body = new THREE.Color(o.body ?? '#3f8a5a'), belly = new THREE.Color(o.belly ?? '#d9b24a');
  const finC = new THREE.Color(o.fin ?? '#c2452a'), headC = new THREE.Color(o.head ?? o.body ?? '#3f8a5a');
  const rad = (s: number) => r * (s < 0.08 ? 0.75 + 3 * s : s < 0.25 ? 1 : Math.max(0.12, 1 - (s - 0.25) * 1.15));
  const curve = new THREE.CatmullRomCurve3(pts, false, 'centripetal');
  const len = curve.getLength();
  const segs = Math.max(18, Math.round(len / (r * 0.9)));
  const g = sweep(pts, rad, {
    radial: 8, segs, scales: 0.1,
    colorFn: (s, _a, upc) => {
      const c = upc < -0.35 ? belly.clone() : body.clone().lerp(belly, Math.max(0, -upc) * 0.4);
      const ao = 0.75 + 0.25 * Math.max(0, upc);
      return c.multiplyScalar(ao);
    },
  });
  kit.add(key, g);
  // dorsal fins (flame-shaped spikes) along the back
  const T = new THREE.Vector3(), P = new THREE.Vector3();
  const nf = Math.floor(len / (r * 1.6));
  for (let k = 2; k < nf - 1; k++) {
    const s = k / nf;
    curve.getPointAt(s, P); curve.getTangentAt(s, T);
    const B = new THREE.Vector3().crossVectors(T, UP).normalize();
    const N = new THREE.Vector3().crossVectors(B, T).normalize();
    const cone = new THREE.ConeGeometry(rad(s) * 0.45, rad(s) * 1.5, 4);
    cone.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(UP, N.clone().addScaledVector(T, -0.6).normalize()));
    cone.translate(P.x + N.x * rad(s) * 1.4, P.y + N.y * rad(s) * 1.4, P.z + N.z * rad(s) * 1.4);
    kit.add(key, cone, { tint: finC });
  }
  // legs with three-clawed feet
  if (o.legs !== false) {
    for (const s of [0.2, 0.55]) {
      curve.getPointAt(s, P); curve.getTangentAt(s, T);
      const B = new THREE.Vector3().crossVectors(T, UP).normalize();
      for (const sg of [-1, 1]) {
        const hip = P.clone().addScaledVector(B, sg * rad(s) * 0.8);
        const knee = hip.clone().addScaledVector(B, sg * r * 1.6).add(new THREE.Vector3(0, -r * 0.6, 0)).addScaledVector(T, -r);
        const foot = knee.clone().addScaledVector(T, r * 1.4).add(new THREE.Vector3(0, -r * 1.1, 0));
        kit.add(key, sweep([hip, knee, foot], (u) => r * (0.45 - 0.2 * u), { radial: 6, segs: 6 }), { tint: body });
        for (let c = -1; c <= 1; c++) {
          const claw = new THREE.ConeGeometry(r * 0.12, r * 0.6, 4);
          claw.rotateX(Math.PI / 2);
          claw.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), T.clone().addScaledVector(B, c * 0.5).normalize()));
          claw.translate(foot.x + T.x * r * 0.3, foot.y, foot.z + T.z * r * 0.3);
          kit.add(key, claw, { tint: '#e8dfc8' });
        }
      }
    }
  }
  // head at pts[0], looking away from the body
  curve.getPointAt(0, P); curve.getTangentAt(0, T);
  const fwd = T.clone().negate();
  const B = new THREE.Vector3().crossVectors(fwd, UP).normalize();
  const hs = r * 2.2;
  const q = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(B, new THREE.Vector3().crossVectors(B.clone().negate(), fwd).normalize().negate().multiplyScalar(-1), fwd));
  const head: THREE.BufferGeometry[] = [], horns: THREE.BufferGeometry[] = [], eyes: THREE.BufferGeometry[] = [], teeth: THREE.BufferGeometry[] = [];
  const s3 = (arr: THREE.BufferGeometry[], g2: THREE.BufferGeometry, x: number, y: number, z: number) => { g2.translate(x * hs, y * hs, z * hs); arr.push(g2); };
  const skull = new THREE.SphereGeometry(hs * 0.42, 10, 8); skull.scale(1, 0.85, 1.1); s3(head, skull, 0, 0.05, 0.1);
  const snout = new THREE.CylinderGeometry(hs * 0.22, hs * 0.32, hs * 0.75, 8); snout.rotateX(Math.PI / 2); s3(head, snout, 0, 0.02, 0.6);
  const nose = new THREE.SphereGeometry(hs * 0.2, 8, 6); nose.scale(1.4, 0.8, 0.8); s3(head, nose, 0, 0.1, 0.95);
  const jaw = new THREE.BoxGeometry(hs * 0.4, hs * 0.1, hs * 0.75); jaw.rotateX(0.45); s3(head, jaw, 0, -0.32, 0.5);
  for (const sx of [-1, 1]) {
    const eye = new THREE.SphereGeometry(hs * 0.11, 8, 6); s3(eyes, eye, sx * 0.22, 0.28, 0.42);
    const brow = new THREE.SphereGeometry(hs * 0.13, 6, 4); brow.scale(1.3, 0.6, 1); s3(head, brow, sx * 0.24, 0.38, 0.36);
    // antler horns sweeping back
    const hp = [new THREE.Vector3(sx * 0.18, 0.38, 0.05), new THREE.Vector3(sx * 0.3, 0.75, -0.3), new THREE.Vector3(sx * 0.42, 0.95, -0.8)].map((v2) => v2.multiplyScalar(hs));
    const hg = sweep(hp, (u) => hs * (0.07 - 0.05 * u), { radial: 5, segs: 6 }); horns.push(hg);
    const tine = sweep([hp[1], hp[1].clone().add(new THREE.Vector3(sx * 0.15 * hs, 0.25 * hs, 0.05 * hs))], () => hs * 0.03, { radial: 4, segs: 2 }); horns.push(tine);
    // whiskers
    const wp = [new THREE.Vector3(sx * 0.2, 0.05, 0.9), new THREE.Vector3(sx * 0.6, 0.0, 0.85), new THREE.Vector3(sx * 0.95, 0.2, 0.55), new THREE.Vector3(sx * 1.1, 0.45, 0.6)].map((v2) => v2.multiplyScalar(hs));
    horns.push(sweep(wp, () => hs * 0.022, { radial: 4, segs: 10 }));
    // mane flames behind the cheeks
    for (let k = 0; k < 3; k++) {
      const c = new THREE.ConeGeometry(hs * 0.1, hs * 0.5, 4); c.rotateX(-1.1 - k * 0.3); c.rotateZ(sx * 0.6);
      s3(head, c, sx * 0.35, -0.05 + k * 0.15, -0.25);
    }
    for (let k = 0; k < 3; k++) { const tt = new THREE.ConeGeometry(hs * 0.03, hs * 0.12, 3); tt.rotateX(Math.PI); s3(teeth, tt, sx * (0.06 + k * 0.06), -0.1, 0.85 - k * 0.12); }
  }
  const place = (arr: THREE.BufferGeometry[], tint: THREE.ColorRepresentation, k2 = key) => {
    if (!arr.length) return;
    const m = mergeGeometries(arr.map((a) => { for (const n of Object.keys(a.attributes)) if (n !== 'position' && n !== 'normal') a.deleteAttribute(n); return a.index ? a.toNonIndexed() : a; }), false)!;
    m.applyQuaternion(q);
    m.translate(P.x + fwd.x * r * 0.3, P.y + fwd.y * r * 0.3, P.z + fwd.z * r * 0.3);
    kit.add(k2, m, { tint, ao: (_p, n) => 0.75 + 0.25 * Math.max(0, n.y) });
  };
  place(head, headC);
  place(horns, '#d8c79a');
  place(eyes, '#f0e6c8');
  place(teeth, '#f4f0e2');
}

// ---------------------------------------------------------------------------------------------
// Painted door gods (canvas)
// ---------------------------------------------------------------------------------------------
/**
 * One leaf of a temple door with a painted door god in the traditional Fujian style: a full-length
 * armoured general (Qin Shubao pale-faced, Yuchi Gong dark-faced) on red lacquer, gold studs,
 * gilt border. 512 x 1024 canvas; `side` 0 = left leaf (pale), 1 = right leaf (dark).
 */
export function doorGodTexture(side: 0 | 1): THREE.CanvasTexture {
  const W = 512, H = 1024;
  const cv = document.createElement('canvas'); cv.width = W; cv.height = H;
  const c = cv.getContext('2d')!;
  const rnd = mulberry(side ? 77 : 33);
  // aged red lacquer ground with crackle and dust
  const bg = c.createLinearGradient(0, 0, 0, H);
  bg.addColorStop(0, '#7c1a12'); bg.addColorStop(0.5, '#8e2116'); bg.addColorStop(1, '#5c130d');
  c.fillStyle = bg; c.fillRect(0, 0, W, H);
  for (let i = 0; i < 1600; i++) { c.fillStyle = `rgba(${rnd() < 0.5 ? '30,5,2' : '180,70,40'},${0.04 + rnd() * 0.06})`; c.fillRect(rnd() * W, rnd() * H, 1 + rnd() * 3, 1 + rnd() * 8); }
  // gilt frame and inner black border line
  c.strokeStyle = '#c9a046'; c.lineWidth = 16; c.strokeRect(8, 8, W - 16, H - 16);
  c.strokeStyle = '#2a0a06'; c.lineWidth = 3; c.strokeRect(24, 24, W - 48, H - 48);
  // gold door studs top & bottom bands
  for (let r = 0; r < 2; r++) for (let k = 0; k < 7; k++) {
    const x = 60 + k * 65, y = r ? H - 60 : 60;
    const g = c.createRadialGradient(x - 4, y - 4, 1, x, y, 14);
    g.addColorStop(0, '#fff0b0'); g.addColorStop(0.5, '#d0a040'); g.addColorStop(1, '#6a4a10');
    c.fillStyle = g; c.beginPath(); c.arc(x, y, 13, 0, Math.PI * 2); c.fill();
  }
  const cx = W / 2 + (side ? -10 : 10);
  const face = side ? '#4a2e22' : '#efcfb0', faceSh = side ? '#2c1a12' : '#c9997a';
  const armour = '#c8963a', armourDk = '#7a5418', robe = side ? '#2c5e4c' : '#3a4f8a', robe2 = side ? '#1d3e32' : '#25345e', sash = '#b8241a';
  const path = (pts: number[][], fill: string | CanvasGradient, stroke = '#1a0c06', lw = 3) => {
    c.beginPath(); c.moveTo(pts[0][0], pts[0][1]);
    for (let i = 1; i < pts.length; i++) { const p = pts[i]; if (p.length === 4) c.quadraticCurveTo(p[0], p[1], p[2], p[3]); else c.lineTo(p[0], p[1]); }
    c.closePath(); c.fillStyle = fill; c.fill(); c.strokeStyle = stroke; c.lineWidth = lw; c.stroke();
  };
  const grad = (y0: number, y1: number, a: string, b: string) => { const g = c.createLinearGradient(0, y0, 0, y1); g.addColorStop(0, a); g.addColorStop(1, b); return g; };
  // flowing ribbons behind the figure
  c.strokeStyle = '#e8c860'; c.lineWidth = 14; c.lineCap = 'round';
  c.beginPath(); c.moveTo(cx - 90, 260); c.bezierCurveTo(cx - 220, 330, cx - 120, 470, cx - 200, 560); c.stroke();
  c.beginPath(); c.moveTo(cx + 90, 260); c.bezierCurveTo(cx + 220, 300, cx + 150, 470, cx + 210, 520); c.stroke();
  c.strokeStyle = '#1a0c06'; c.lineWidth = 2; c.stroke();
  // boots
  path([[cx - 95, 900], [cx - 30, 900], [cx - 28, 960], [cx - 120, 962], [cx - 110, 940]], '#1c1c1c');
  path([[cx + 30, 900], [cx + 95, 900], [cx + 110, 940], [cx + 120, 962], [cx + 28, 960]], '#1c1c1c');
  // robe skirt with folds
  path([[cx - 130, 560], [cx + 130, 560], [cx + 150, 900], [cx - 150, 900]], grad(560, 900, robe, robe2));
  c.strokeStyle = 'rgba(0,0,0,0.35)'; c.lineWidth = 3;
  for (let k = -3; k <= 3; k++) { c.beginPath(); c.moveTo(cx + k * 30, 600); c.quadraticCurveTo(cx + k * 38 + 8, 760, cx + k * 44, 895); c.stroke(); }
  // armour skirt plates (scale pattern)
  path([[cx - 120, 470], [cx + 120, 470], [cx + 135, 640], [cx - 135, 640]], grad(470, 640, armour, armourDk));
  for (let y = 485; y < 630; y += 18) for (let x = cx - 120; x < cx + 125; x += 20) {
    c.strokeStyle = 'rgba(60,30,0,0.6)'; c.lineWidth = 1.5; c.beginPath(); c.arc(x + ((y / 18) % 2) * 10, y, 9, 0, Math.PI); c.stroke();
  }
  // belt with jade plaques
  path([[cx - 125, 455], [cx + 125, 455], [cx + 125, 488], [cx - 125, 488]], '#2a1a0a');
  for (let k = -2; k <= 2; k++) { c.fillStyle = '#6fae8a'; c.fillRect(cx + k * 45 - 12, 461, 24, 20); }
  // tiger-head belt buckle
  c.fillStyle = armour; c.beginPath(); c.arc(cx, 470, 26, 0, Math.PI * 2); c.fill(); c.strokeStyle = '#1a0c06'; c.lineWidth = 3; c.stroke();
  c.fillStyle = '#1a0c06'; c.beginPath(); c.arc(cx - 9, 465, 4, 0, 7); c.arc(cx + 9, 465, 4, 0, 7); c.fill(); c.fillRect(cx - 10, 478, 20, 4);
  // breastplate (mirror discs) and shoulder guards (beast heads)
  path([[cx - 115, 260], [cx + 115, 260], [cx + 125, 455], [cx - 125, 455]], grad(260, 455, '#d6a848', armourDk));
  for (const sx of [-1, 1]) {
    const g = c.createRadialGradient(cx + sx * 50 - 6, 340, 4, cx + sx * 50, 345, 40);
    g.addColorStop(0, '#fff4c8'); g.addColorStop(0.6, '#c8963a'); g.addColorStop(1, '#5e3c0c');
    c.fillStyle = g; c.beginPath(); c.arc(cx + sx * 50, 345, 38, 0, 7); c.fill(); c.strokeStyle = '#1a0c06'; c.lineWidth = 3; c.stroke();
    path([[cx + sx * 100, 250], [cx + sx * 175, 270], [cx + sx * 180, 330], [cx + sx * 120, 335]], grad(250, 335, '#3b7a5e', '#1d4a36'));
    c.fillStyle = '#e8c860'; c.beginPath(); c.arc(cx + sx * 145, 295, 12, 0, 7); c.fill();
  }
  for (let y = 390; y < 450; y += 12) { c.strokeStyle = 'rgba(70,40,0,0.5)'; c.lineWidth = 1.5; c.beginPath(); c.moveTo(cx - 110, y); c.lineTo(cx + 110, y); c.stroke(); }
  // arms: sleeves billowing, one hand raised holding the weapon
  const wx = side ? cx - 150 : cx + 150;
  path([[cx + (side ? -110 : 110), 280], [wx + (side ? -30 : 30), 330], [wx + (side ? -20 : 20), 420], [wx + (side ? 30 : -30), 420], [cx + (side ? -100 : 100), 360]], grad(280, 420, sash, '#6a1410'));
  path([[cx + (side ? 110 : -110), 280], [cx + (side ? 175 : -175), 380], [cx + (side ? 120 : -120), 450], [cx + (side ? 80 : -80), 430]], grad(280, 450, sash, '#6a1410'));
  // weapon: iron mace (Yuchi) or gilded jian (Qin)
  c.lineCap = 'round';
  c.strokeStyle = side ? '#3a3a3e' : '#d8b860'; c.lineWidth = side ? 16 : 10;
  c.beginPath(); c.moveTo(wx, 900); c.lineTo(wx, 150); c.stroke();
  c.strokeStyle = '#111'; c.lineWidth = 2; c.stroke();
  if (side) for (let y = 170; y < 520; y += 34) { c.fillStyle = '#55565a'; c.fillRect(wx - 13, y, 26, 14); }
  c.fillStyle = face; c.beginPath(); c.arc(wx, 410, 20, 0, 7); c.fill(); c.strokeStyle = '#1a0c06'; c.lineWidth = 2; c.stroke();
  // head: helmet with pheasant feathers, face with fierce brows, beard
  const hy = 190;
  c.fillStyle = face; c.beginPath(); c.ellipse(cx, hy, 58, 70, 0, 0, Math.PI * 2); c.fill();
  const sh = c.createRadialGradient(cx, hy + 10, 20, cx, hy, 75); sh.addColorStop(0, 'rgba(0,0,0,0)'); sh.addColorStop(1, faceSh); c.fillStyle = sh; c.fill();
  c.strokeStyle = '#1a0c06'; c.lineWidth = 3; c.stroke();
  // brows, eyes, nose, mouth
  c.fillStyle = '#111'; c.lineWidth = 7; c.strokeStyle = '#111';
  for (const sx of [-1, 1]) {
    c.beginPath(); c.moveTo(cx + sx * 8, hy - 20); c.quadraticCurveTo(cx + sx * 30, hy - 42, cx + sx * 52, hy - 30); c.stroke();
    c.fillStyle = '#fff'; c.beginPath(); c.ellipse(cx + sx * 26, hy - 8, 12, 7, sx * 0.25, 0, 7); c.fill();
    c.fillStyle = '#111'; c.beginPath(); c.arc(cx + sx * 25, hy - 8, 5, 0, 7); c.fill();
  }
  c.lineWidth = 3; c.beginPath(); c.moveTo(cx - 10, hy + 18); c.quadraticCurveTo(cx, hy + 28, cx + 10, hy + 18); c.stroke();
  c.fillStyle = '#8a1a10'; c.beginPath(); c.ellipse(cx, hy + 36, 12, 5, 0, 0, 7); c.fill();
  // flowing beard (five strands)
  c.strokeStyle = '#141414'; c.lineCap = 'round';
  for (let k = -2; k <= 2; k++) { c.lineWidth = 8 - Math.abs(k); c.beginPath(); c.moveTo(cx + k * 10, hy + 42); c.bezierCurveTo(cx + k * 14, hy + 90, cx + k * 22 + 8, hy + 120, cx + k * 18 + (side ? -10 : 10), hy + 160); c.stroke(); }
  for (const sx of [-1, 1]) { c.lineWidth = 5; c.beginPath(); c.moveTo(cx + sx * 15, hy + 32); c.quadraticCurveTo(cx + sx * 45, hy + 40, cx + sx * 60, hy + 70); c.stroke(); }
  // helmet: gold dome, red pompom, upswept wings and two long pheasant tail feathers
  path([[cx - 66, hy - 40], [cx - 60, hy - 95], [cx, hy - 122], [cx + 60, hy - 95], [cx + 66, hy - 40], [cx, hy - 55]], grad(hy - 122, hy - 40, '#f0cc66', armourDk));
  c.fillStyle = '#c8241a'; c.beginPath(); c.arc(cx, hy - 130, 18, 0, 7); c.fill();
  for (const sx of [-1, 1]) {
    path([[cx + sx * 60, hy - 60], [cx + sx * 110, hy - 110], [cx + sx * 95, hy - 60]], '#d6a848');
    c.strokeStyle = '#3a2a18'; c.lineWidth = 7; c.beginPath(); c.moveTo(cx + sx * 20, hy - 120); c.bezierCurveTo(cx + sx * 80, hy - 240, cx + sx * 160, hy - 200, cx + sx * 200, hy - 120); c.stroke();
    c.strokeStyle = '#c8a878'; c.lineWidth = 2;
    for (let k = 0; k < 10; k++) { const tt = k / 10; const px = cx + sx * (20 + 180 * tt), py = hy - 120 - Math.sin(tt * Math.PI) * 95; c.beginPath(); c.moveTo(px - 5, py - 3); c.lineTo(px + 5, py + 3); c.stroke(); }
  }
  // aged varnish & soot darkening toward the bottom, worn edges
  const age = c.createLinearGradient(0, 0, 0, H);
  age.addColorStop(0, 'rgba(40,20,0,0.12)'); age.addColorStop(0.7, 'rgba(0,0,0,0.0)'); age.addColorStop(1, 'rgba(10,5,0,0.3)');
  c.fillStyle = age; c.fillRect(0, 0, W, H);
  for (let i = 0; i < 500; i++) { c.fillStyle = `rgba(230,200,160,${0.04 + rnd() * 0.06})`; c.fillRect(rnd() * W, rnd() * H, 1, 1 + rnd() * 3); }
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

/** Gilded signboard with carved characters (canvas). */
export function signboardTexture(text: string, w = 768, h = 256, bg = '#1a1008', fg = '#e8c25a'): THREE.CanvasTexture {
  const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
  const c = cv.getContext('2d')!;
  const g = c.createLinearGradient(0, 0, 0, h); g.addColorStop(0, bg); g.addColorStop(1, '#0c0804');
  c.fillStyle = g; c.fillRect(0, 0, w, h);
  // carved gilt frame with cloud scrolls
  c.strokeStyle = '#b8902e'; c.lineWidth = 18; c.strokeRect(9, 9, w - 18, h - 18);
  c.strokeStyle = '#f0d27a'; c.lineWidth = 3; c.strokeRect(22, 22, w - 44, h - 44);
  for (let x = 40; x < w - 30; x += 46) { c.strokeStyle = '#7a5a14'; c.lineWidth = 2; c.beginPath(); c.arc(x, 14, 7, 0, Math.PI); c.stroke(); c.beginPath(); c.arc(x, h - 14, 7, Math.PI, 0); c.stroke(); }
  c.font = `bold ${Math.round(h * 0.6)}px "Kaiti SC","STKaiti","KaiTi","PingFang SC","Heiti SC","Noto Serif CJK SC",serif`;
  c.textAlign = 'center'; c.textBaseline = 'middle';
  c.fillStyle = '#3a2808'; c.fillText(text, w / 2 + 3, h / 2 + 5);
  const tg = c.createLinearGradient(0, h * 0.2, 0, h * 0.8); tg.addColorStop(0, '#fff0b0'); tg.addColorStop(0.5, fg); tg.addColorStop(1, '#9a7020');
  c.fillStyle = tg; c.fillText(text, w / 2, h / 2);
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  return t;
}

/** Five-colour Buddhist flag bunting strip (canvas). */
export function buddhistFlagTexture(): THREE.CanvasTexture {
  const cv = document.createElement('canvas'); cv.width = 512; cv.height = 64;
  const c = cv.getContext('2d')!;
  const cols = ['#2a52be', '#f4c430', '#c41e3a', '#f8f8f0', '#ff8c1a'];
  for (let i = 0; i < 20; i++) { c.fillStyle = cols[i % 5]; c.fillRect(i * 25.6, 0, 25.6, 64); }
  const g = c.createLinearGradient(0, 0, 0, 64); g.addColorStop(0, 'rgba(0,0,0,0.25)'); g.addColorStop(0.3, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(0,0,0,0.2)');
  c.fillStyle = g; c.fillRect(0, 0, 512, 64);
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = THREE.RepeatWrapping; return t;
}

/** Lattice window / door screen: dark timber grille with gold, recessed glow behind (canvas). */
export function latticeTexture(kind: 'window' | 'door' = 'window'): THREE.CanvasTexture {
  const cv = document.createElement('canvas'); cv.width = 256; cv.height = 256;
  const c = cv.getContext('2d')!;
  c.fillStyle = '#1a0805'; c.fillRect(0, 0, 256, 256);
  const g = c.createRadialGradient(128, 140, 10, 128, 128, 160);
  g.addColorStop(0, '#5a2a12'); g.addColorStop(1, '#140604');
  c.fillStyle = g; c.fillRect(16, 16, 224, 224);
  c.strokeStyle = '#8a2a1a'; c.lineWidth = 6;
  const step = kind === 'door' ? 22 : 18;
  for (let x = 16; x <= 240; x += step) { c.beginPath(); c.moveTo(x, 16); c.lineTo(x, 240); c.stroke(); }
  for (let y = 16; y <= 240; y += step) { c.beginPath(); c.moveTo(16, y); c.lineTo(240, y); c.stroke(); }
  c.strokeStyle = '#c8a040'; c.lineWidth = 2;
  for (let x = 16 + step / 2; x < 240; x += step) for (let y = 16 + step / 2; y < 240; y += step) { c.beginPath(); c.arc(x, y, 3, 0, 7); c.stroke(); }
  c.strokeStyle = '#6a1a10'; c.lineWidth = 16; c.strokeRect(8, 8, 240, 240);
  c.strokeStyle = '#c8a040'; c.lineWidth = 3; c.strokeRect(16, 16, 224, 224);
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}

// ---------------------------------------------------------------------------------------------
// Gopuram deity figure (high relief): a seated or standing figure built from lathe parts
// ---------------------------------------------------------------------------------------------
let figProto: THREE.BufferGeometry[] | null = null;
/** Returns 3 figure variants (standing, seated, multi-armed), each ~1 m tall, facing +z. */
export function deityFigures(): THREE.BufferGeometry[] {
  if (figProto) return figProto;
  const mk = (kind: number) => {
    const parts: THREE.BufferGeometry[] = [];
    const L = (prof: [number, number][], y: number, x = 0, z = 0, seg = 6) => { const g = new THREE.LatheGeometry(prof.map(([r, h]) => new THREE.Vector2(r, h)), seg); g.translate(x, y, z); parts.push(g); };
    const S = (r: number, x: number, y: number, z: number, sx = 1, sy = 1, sz = 1) => { const g = new THREE.SphereGeometry(r, 6, 4); g.scale(sx, sy, sz); g.translate(x, y, z); parts.push(g); };
    if (kind === 1) {
      // seated cross-legged
      S(0.24, 0, 0.12, 0.05, 1.3, 0.45, 0.9);
      L([[0, 0], [0.15, 0], [0.17, 0.15], [0.13, 0.32], [0.08, 0.38], [0, 0.4]], 0.15);
      S(0.1, 0, 0.62, 0.02);
      L([[0, 0], [0.07, 0], [0.05, 0.12], [0.015, 0.22], [0, 0.24]], 0.68);
      for (const sx of [-1, 1]) S(0.045, sx * 0.17, 0.32, 0.08, 1, 2.4, 1);
    } else {
      // standing, crown, hip-shot pose
      for (const sx of [-1, 1]) L([[0, 0], [0.05, 0], [0.06, 0.2], [0.07, 0.4], [0, 0.42]], 0, sx * 0.07);
      L([[0, 0], [0.12, 0], [0.15, 0.08], [0.11, 0.22], [0.14, 0.38], [0.08, 0.44], [0, 0.46]], 0.4);
      S(0.085, 0, 0.93, 0.01);
      L([[0, 0], [0.07, 0], [0.06, 0.1], [0.02, 0.2], [0, 0.22]], 0.98);
      const arms = kind === 2 ? [[-0.2, 0.75, 0.6], [0.2, 0.75, -0.6], [-0.24, 0.6, 1.1], [0.24, 0.6, -1.1]] : [[-0.17, 0.65, 0.2], [0.17, 0.7, -0.5]];
      for (const [x, y, r] of arms) { const g = new THREE.CylinderGeometry(0.03, 0.035, 0.32, 5); g.rotateZ(r); g.translate(x, y, 0.03); parts.push(g); }
      // halo plate behind the head
      const h = new THREE.CylinderGeometry(0.17, 0.17, 0.03, 12); h.rotateX(Math.PI / 2); h.translate(0, 0.98, -0.07); parts.push(h);
    }
    return mergeGeometries(parts.map((p) => p), false)!;
  };
  figProto = [mk(0), mk(1), mk(2)];
  return figProto;
}

function mulberry(a: number) {
  return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

// ---------------------------------------------------------------------------------------------
// Dravidian gopuram (Sri Mariamman): stepped tiers crowded with painted deity sculptures
// ---------------------------------------------------------------------------------------------
// densely packed, saturated figures: emerald, royal blue, scarlet, gold, flesh tones (Commons, Sri Mariamman
// panoramio 2013; reconsecrated and repainted 2023), not a pastel cake
const PASTELS = ['#1f8a4c', '#2a4fa8', '#c42a22', '#d9a432', '#d79a72', '#b8754e', '#c8467a', '#e07a26', '#1f9aa8', '#efe9dc', '#5e3a92', '#6f9e3a', '#3f86cc', '#8e2430'];
/** Gopuram in local coords: front +z, frontage along x, ground at y=0. */
export function gopuram(hi: Kit, lo: Kit, both: Kit, o: { w: number; d: number; baseH: number; tiers: number; tierH: number; text?: string }) {
  const rnd = mulberry(42);
  const pick = () => PASTELS[Math.floor(rnd() * PASTELS.length)];
  const { baseH, tierH } = o;
  /** box whose top is inset by (ix, iz): the sloped outline of a gopuram storey */
  const frustum = (key: string, w: number, h: number, d: number, y: number, ix: number, iz: number, opts: AddOpts) => {
    const g = new THREE.BoxGeometry(w, h, d);
    const p = g.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < p.count; i++) if (p.getY(i) > 0) { p.setX(i, p.getX(i) - Math.sign(p.getX(i)) * ix); p.setZ(i, p.getZ(i) - Math.sign(p.getZ(i)) * iz); }
    g.computeVertexNormals();
    g.translate(0, y + h / 2, 0);
    return both.add(key, g, opts);
  };
  // gateway storey: cream plaster with pilasters, a moulded plinth and a carved timber door (the base is
  // cream/white render, not granite: Commons, Sri Mariamman 2013 and Pagoda St 2019-11-04)
  both.box('render', o.w, baseH, o.d, 0, 0, 0, { tint: '#e6dcc4', ao: (p) => 0.72 + 0.28 * Math.min(1, p.y / baseH) });
  for (const z of [o.d / 2, -o.d / 2]) {
    const sz = Math.sign(z);
    for (const x of [-o.w / 2 + 0.45, -3.1, -1.9, 1.9, 3.1, o.w / 2 - 0.45]) both.box('render', 0.5, baseH - 0.5, 0.22, x, 0.45, z + sz * 0.1, { tint: '#ece4d0' });
    both.box('granite', o.w + 0.3, 0.45, 0.35, 0, 0, z + sz * 0.12, { tint: '#8a8780' });
    both.box('render', o.w + 0.3, 0.3, 0.35, 0, baseH - 0.3, z + sz * 0.12, { tint: '#d8ccb0' });
    // door reveal and the two closed leaves: dark red-brown timber, carved raised panels, brass studs
    both.box('void', 3.0, 4.4, 0.5, 0, 0, z - sz * 0.2, { tint: '#1a120c' });
    for (const sx of [-1, 1]) {
      const lx = sx * 0.7;
      both.box('timber', 1.36, 4.1, 0.14, lx, 0.1, z + sz * 0.02, { tint: '#6a2c1a', ao: (p) => 0.7 + 0.3 * Math.min(1, p.y / 3) });
      for (let r = 0; r < 4; r++) hi.box('timber', 1.0, 0.75, 0.06, lx, 0.35 + r * 0.95, z + sz * 0.1, { tint: '#7a3420', ao: 0.9 });
      for (let r = 0; r < 8; r++) for (let c = 0; c < 4; c++) hi.add('gold', new THREE.SphereGeometry(0.055, 6, 4).translate(lx - 0.48 + c * 0.32, 0.3 + r * 0.5, z + sz * 0.11), { tint: '#d8a840' });
    }
    // gilt lintel and the red name board
    both.box('gold', 3.4, 0.28, 0.25, 0, 4.4, z + sz * 0.1, { tint: '#c89a40' });
  }
  if (o.text) {
    const nb = new THREE.Mesh(new THREE.PlaneGeometry(4.2, 0.75), new THREE.MeshStandardMaterial({ map: signboardTexture(o.text, 1024, 180, '#7e1a10', '#f2d070'), roughness: 0.5 }));
    nb.position.set(0, 5.05, o.d / 2 + 0.26);
    nb.userData.templeExtra = true;
    gopuramExtras.push(nb);
  }
  // tiers: sloped storeys crowded with painted figures; every storey has corner and centre pavilions
  let y = baseH, w = o.w, d = o.d;
  const figs = deityFigures();
  for (let k = 0; k < o.tiers; k++) {
    both.box('painted', w + 0.5, 0.16, d + 0.5, 0, y, 0, { tint: '#d9a441', ao: 0.85 });
    both.box('painted', w + 0.3, 0.12, d + 0.3, 0, y + 0.16, 0, { tint: '#c2402e', ao: 0.8 });
    both.box('painted', w + 0.12, 0.1, d + 0.12, 0, y + 0.28, 0, { tint: '#3f9a90', ao: 0.8 });
    const tw = w - 0.7, td = d - 0.35;
    const y0 = y + 0.38;
    const inset = 0.45;
    frustum('render', tw - 0.3, tierH, td - 0.3, y0, inset, inset * 0.5, { tint: '#d8c49a', ao: (p) => 0.55 + 0.35 * ((p.y - y0) / tierH) });
    for (const sx of [-1, 1]) frustum('render', 1.0, tierH, td, y0, 0.15, inset * 0.5, { tint: pick(), ao: (p) => 0.75 + 0.25 * ((p.y - y0) / tierH) }).translate(sx * (tw / 2 - 0.5 - inset * 0.5), 0, 0);
    // projecting central bay (shala) on front and back
    both.box('render', 1.6, tierH + 0.15, td + 0.7, 0, y0, 0, { tint: pick(), ao: (p) => 0.75 + 0.25 * ((p.y - y0) / tierH) });
    // two staggered rows of figures, front row larger, so the face is densely packed
    const fs = tierH * 0.8;
    const place = (x: number, z: number, yaw: number, sc: number, yy: number) => {
      const g = figs[Math.floor(rnd() * figs.length)].clone();
      g.scale(sc, sc * (0.9 + rnd() * 0.2), sc);
      g.rotateY(yaw + (rnd() - 0.5) * 0.3);
      g.translate(x, yy, z);
      hi.add('painted', g, { tint: pick(), ao: (p, n) => 0.72 + 0.28 * Math.max(0, n.y * 0.5 + 0.5) });
    };
    const faceRow = (len: number, out: number, along: 'x' | 'z', sgn: number, step: number, sc: number, yy: number, off: number, depthIn: number) => {
      const n = Math.max(2, Math.floor(len / step));
      for (let i = 0; i < n; i++) {
        const t = -len / 2 + ((i + 0.5 + off) * len) / n;
        if (along === 'x') place(t, sgn * (out - depthIn), sgn > 0 ? 0 : Math.PI, sc, yy);
        else place(sgn * (out - depthIn), t, sgn > 0 ? Math.PI / 2 : -Math.PI / 2, sc, yy);
      }
    };
    for (const sg of [1, -1]) {
      faceRow(tw - 0.4, td / 2, 'x', sg, 0.85, fs * 0.66, y0 + tierH * 0.42, 0.5, 0.25); // back row, higher, smaller
      faceRow(tw - 0.2, td / 2, 'x', sg, 0.62, fs * 0.95, y0 + 0.02, 0, -0.02); // front row on the ledge
      faceRow(td - 0.6, tw / 2, 'z', sg, 0.85, fs * 0.72, y0 + 0.02, 0, 0.05);
    }
    hi.add('gold', new THREE.TorusGeometry(0.62, 0.07, 5, 12, Math.PI).translate(0, y0 + tierH * 0.6, td / 2 + 0.37), { tint: '#d8a840' });
    hi.add('gold', new THREE.TorusGeometry(0.62, 0.07, 5, 12, Math.PI).rotateY(Math.PI).translate(0, y0 + tierH * 0.6, -td / 2 - 0.37), { tint: '#d8a840' });
    // presiding deity on the projecting bay, larger, under its gilt arch
    place(0, td / 2 + 0.36, 0, fs * 1.05, y0 + 0.05);
    place(0, -td / 2 - 0.36, Math.PI, fs * 1.05, y0 + 0.05);
    // kudu (horseshoe) arches framing the figures along the tier
    for (const sg of [1, -1]) for (let x = -tw / 2 + 0.9; x < tw / 2 - 0.6; x += 1.24) {
      if (Math.abs(x) < 1.0) continue;
      const k = new THREE.TorusGeometry(0.3, 0.045, 4, 8, Math.PI * 1.3);
      k.rotateZ(-Math.PI * 0.15);
      if (sg < 0) k.rotateY(Math.PI);
      k.translate(x, y0 + tierH * 0.62, sg * (td / 2 - 0.12));
      hi.add('painted', k, { tint: pick() });
    }
    lo.box('painted', tw - 0.1, tierH * 0.85, td - 0.1, 0, y0, 0, { tint: '#c89a7a' });
    y = y0 + tierH;
    w -= 1.15; d -= 0.42;
  }
  both.box('painted', w + 0.5, 0.2, d + 0.5, 0, y, 0, { tint: '#d9a441' });
  both.box('painted', w + 0.2, 0.15, d + 0.2, 0, y + 0.2, 0, { tint: '#c2402e' });
  const cy = y + 0.35;
  const vault = new THREE.CylinderGeometry(d * 0.45, d * 0.45, w - 0.2, 18, 1, false, -Math.PI / 2, Math.PI);
  vault.rotateZ(Math.PI / 2);
  vault.translate(0, cy, 0);
  both.add('painted', vault, { tint: '#e2884e', ao: (p, n) => 0.7 + 0.3 * Math.max(0, n.y) });
  for (const sx of [-1, 1]) {
    const end = new THREE.CircleGeometry(d * 0.45, 18, 0, Math.PI);
    end.rotateY(sx * Math.PI / 2);
    end.translate(sx * (w / 2 - 0.1), cy, 0);
    both.add('painted', end, { tint: '#3f9a90' });
    hi.add('gold', new THREE.TorusGeometry(d * 0.47, 0.1, 5, 14, Math.PI).rotateY(sx * Math.PI / 2).translate(sx * (w / 2 - 0.05), cy, 0), { tint: '#d8a840' });
    hi.add('gold', new THREE.SphereGeometry(0.32, 10, 8).scale(1, 1, 0.4).rotateY(sx * Math.PI / 2).translate(sx * (w / 2), cy + 0.6, 0), { tint: '#d8a840' });
  }
  // figures along the vault's front and back faces
  for (const sg of [1, -1]) for (let i = 0; i < 5; i++) {
    const g = figs[i % 3].clone(); const sc = 0.7; g.scale(sc, sc, sc); g.rotateY(sg > 0 ? 0 : Math.PI);
    g.translate(-w / 2 + 0.8 + (i * (w - 1.6)) / 4, cy - 0.1, sg * (d * 0.45 - 0.05));
    hi.add('painted', g, { tint: pick() });
  }
  const nK = Math.max(5, Math.round(w / 0.9));
  const kal = new THREE.LatheGeometry([[0, 0], [0.18, 0], [0.24, 0.12], [0.26, 0.28], [0.16, 0.42], [0.1, 0.5], [0.16, 0.58], [0.08, 0.75], [0.03, 1.0], [0, 1.05]].map(([r, h]) => new THREE.Vector2(r, h)), 10);
  for (let i = 0; i < nK; i++) {
    const x = -w / 2 + 0.5 + (i * (w - 1)) / (nK - 1);
    both.add('gold', kal.clone().translate(x, cy + d * 0.45 - 0.05, 0), { tint: '#e2b040' });
  }
  return cy + d * 0.45 + 1.05;
}
/** meshes with their own materials (name boards) created by gopuram(); caller adds them */
export const gopuramExtras: THREE.Object3D[] = [];

/** Reclining Nandi bull (cream lime plaster with a gilt bell collar), facing local +z. */
export function nandi(kit: Kit, x: number, y: number, z: number, yaw: number, s = 1, key = 'render') {
  const parts: THREE.BufferGeometry[] = [];
  const S = (r: number, sx: number, sy: number, sz: number, px: number, py: number, pz: number, rx = 0) => { const g = new THREE.SphereGeometry(r, 8, 5); g.scale(sx, sy, sz); if (rx) g.rotateX(rx); g.translate(px, py, pz); parts.push(g); };
  // plinth
  const pl = new THREE.BoxGeometry(0.8, 0.12, 1.55); pl.translate(0, 0.06, -0.05); parts.push(pl);
  S(0.36, 1.0, 0.75, 1.65, 0, 0.36, -0.1); // barrel body
  S(0.22, 1.1, 0.9, 1.0, 0, 0.62, 0.22); // hump
  S(0.2, 1, 1.1, 1, 0, 0.52, 0.48); // chest + dewlap
  // head raised, muzzle forward
  S(0.15, 0.95, 1.0, 1.3, 0, 0.82, 0.62, -0.35);
  S(0.1, 1.1, 0.85, 1.0, 0, 0.74, 0.8);
  for (const sx of [-1, 1]) {
    const h = new THREE.ConeGeometry(0.04, 0.22, 6); h.rotateZ(-sx * 0.6); h.translate(sx * 0.13, 1.0, 0.56); parts.push(h);
    S(0.06, 1.6, 0.6, 0.6, sx * 0.17, 0.88, 0.54); // ears
    // folded forelegs and haunches
    const leg = new THREE.CylinderGeometry(0.07, 0.06, 0.45, 6); leg.rotateX(Math.PI / 2); leg.translate(sx * 0.16, 0.16, 0.52); parts.push(leg);
    S(0.18, 0.8, 0.9, 1.3, sx * 0.26, 0.28, -0.42);
  }
  const tail = new THREE.CylinderGeometry(0.03, 0.03, 0.5, 5); tail.rotateZ(Math.PI / 2.4); tail.translate(0.25, 0.2, -0.68); parts.push(tail);
  const g = mergeGeometries(parts.map((p) => p.index ? p.toNonIndexed() : p), false)!;
  g.scale(s, s, s); g.rotateY(yaw); g.translate(x, y, z); g.computeVertexNormals();
  kit.add(key, g, { tint: '#efe9dc', ao: (p, n) => 0.68 + 0.32 * Math.max(0, n.y * 0.5 + 0.5) });
  // gilt bell collar
  const col = new THREE.TorusGeometry(0.17 * s, 0.03 * s, 5, 12); col.rotateX(Math.PI / 2.6); col.rotateY(yaw); col.translate(x + Math.sin(yaw) * 0.5 * s, y + 0.6 * s, z + Math.cos(yaw) * 0.5 * s);
  kit.add('gold', col, { tint: '#d8a840' });
}

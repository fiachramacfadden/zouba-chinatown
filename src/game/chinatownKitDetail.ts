// Chinatown street-dressing kit, part two: the small hardware a shophouse street is covered in, as real geometry.
// CCTV cameras, horn speakers, floodlights, canopy downlights, wall fans, roof aerials, roof-ledge weeds, drain
// grates, stacked sign boxes, luggage, shop shelving with goods, a gable wall with a painted mural, timber decks.
// Counted from the dated Pagoda St photograph (v04, 2026-01-10) and the 2025 Pagoda St set on Commons: the street
// read at about half the photo's element count before these (golden-frame notes, detail_counts.md).
//
// Every builder writes into a KitBatch: parts are merged per material (vertex colours carry the paint), so a whole
// street of them is a handful of draw calls. Call batch.flush(parent) once at the end.
// World space: x metres west, z north, y up. yaw turns local +z to face that way (local +z = out from the wall,
// towards the street; local +x along the wall).
//
//   const b = new KitBatch('pagoda');
//   addCctv(b, { x, y: 3.4, z, yaw, kind: 'dome' });
//   addFloodlight(b, { x, y: 6.5, z, yaw, tilt: 0.5 });
//   b.flush(root);
// A generic pass, dressStreetDetail(), runs these along every heritage mall (Pagoda, Trengganu, Smith, Temple, Sago).
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { makeCanvas, tex } from './procTex';
import { propScan } from './propScan';
import { cjkFont } from './signs/cjk';
import { addLanternString, kitHash, muralTexture } from './chinatownKit';

type MatKey = 'paint' | 'steel' | 'white' | 'glass' | 'dark' | 'leaf' | 'tile' | 'timber' | 'plastic' | 'emit';

const MATS = new Map<MatKey, THREE.Material>();
function mat(k: MatKey): THREE.Material {
  let m = MATS.get(k);
  if (m) return m;
  const base = (o: THREE.MeshStandardMaterialParameters) => new THREE.MeshStandardMaterial({ vertexColors: true, ...o });
  switch (k) {
    case 'paint': m = propScan(base({ roughness: 0.62 }), 'paint', { scale: 0.6, detail: 0.6, dirt: 0.7, wear: 0.4 }); break;
    case 'steel': m = propScan(base({ roughness: 0.48, metalness: 0.55 }), 'steel', { detail: 0.8, dirt: 0.6 }); break;
    case 'white': m = propScan(base({ roughness: 0.4 }), 'panel', { detail: 0.4, dirt: 0.5 }); break;
    case 'glass': m = base({ roughness: 0.08, metalness: 0.2 }); break;
    case 'dark': m = base({ roughness: 0.7 }); break;
    case 'leaf': m = base({ roughness: 0.85, side: THREE.DoubleSide }); break;
    case 'tile': m = propScan(base({ roughness: 0.75 }), 'concrete', { detail: 0.7, dirt: 0.8 }); break;
    case 'timber': m = propScan(base({ roughness: 0.68 }), 'paint', { scale: 0.4, detail: 0.8, dirt: 0.6, wear: 0.6 }); break;
    case 'plastic': m = base({ roughness: 0.35 }); break;
    case 'emit': m = base({ roughness: 0.4, emissive: '#ffffff', emissiveIntensity: 0.25 }); break;
  }
  m!.name = 'kitd:' + k;
  MATS.set(k, m!);
  return m!;
}

const _c = new THREE.Color();
/** a local-frame part: non-indexed, position/normal/uv/color, tinted */
function part(g: THREE.BufferGeometry, hex: string, jitter = 0, seed = 0): THREE.BufferGeometry {
  const n = g.index ? g.toNonIndexed() : g;
  if (n !== g) g.dispose();
  for (const k of Object.keys(n.attributes)) if (k !== 'position' && k !== 'normal' && k !== 'uv') n.deleteAttribute(k);
  if (!n.getAttribute('uv')) n.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(n.attributes.position.count * 2), 2));
  _c.set(hex);
  if (jitter) _c.offsetHSL(0, 0, (kitHash(seed) - 0.5) * jitter);
  const cnt = n.attributes.position.count, col = new Float32Array(cnt * 3);
  for (let i = 0; i < cnt; i++) { col[i * 3] = _c.r; col[i * 3 + 1] = _c.g; col[i * 3 + 2] = _c.b; }
  n.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  return n;
}
const box = (w: number, h: number, d: number, x: number, y: number, z: number) => new THREE.BoxGeometry(w, h, d).translate(x, y, z);
/** cylinder along local axis: 'y' up, 'z' out from the wall, 'x' along it */
function cyl(r0: number, r1: number, l: number, axis: 'x' | 'y' | 'z', x: number, y: number, z: number, seg = 10, open = false) {
  const g = new THREE.CylinderGeometry(r1, r0, l, seg, 1, open);
  if (axis === 'z') g.rotateX(Math.PI / 2);
  if (axis === 'x') g.rotateZ(-Math.PI / 2);
  return g.translate(x, y, z);
}

export class KitBatch {
  private parts = new Map<MatKey, THREE.BufferGeometry[]>();
  count = 0;
  constructor(public name: string) {}
  /** add local parts placed at (x, y, z) turned by yaw (and tilted by pitch about local x first) */
  put(list: [MatKey, THREE.BufferGeometry][], x: number, y: number, z: number, yaw: number, pitch = 0) {
    const m = new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(pitch, yaw, 0, 'YXZ')), new THREE.Vector3(1, 1, 1));
    for (const [k, g] of list) {
      g.applyMatrix4(m);
      let a = this.parts.get(k);
      if (!a) this.parts.set(k, (a = []));
      a.push(g);
    }
    this.count++;
  }
  flush(parent: THREE.Object3D, shadows = true): THREE.Group {
    const grp = new THREE.Group();
    grp.name = 'kitd:' + this.name;
    for (const [k, list] of this.parts) {
      if (!list.length) continue;
      const g = mergeGeometries(list, false);
      list.forEach((p) => p.dispose());
      if (!g) continue;
      g.computeBoundingSphere();
      const mesh = new THREE.Mesh(g, mat(k));
      mesh.name = `kitd:${this.name}:${k}`;
      mesh.castShadow = shadows && k !== 'glass' && k !== 'emit';
      mesh.receiveShadow = true;
      grp.add(mesh);
    }
    this.parts.clear();
    parent.add(grp);
    return grp;
  }
}

// ------------------------------------------------------------------ security and services

/** CCTV on a wall or pole: 'dome' (white cap, smoked bubble) or 'bullet' (box housing with a sun hood) on an arm. */
export function addCctv(b: KitBatch, o: { x: number; y: number; z: number; yaw: number; kind?: 'dome' | 'bullet'; pole?: number; seed?: number }) {
  const r0 = o.pole ?? 0; // pole radius: the clamp wraps it and the arm starts at its face
  const L: [MatKey, THREE.BufferGeometry][] = [];
  const wh = '#e9e8e2';
  if (r0) L.push(['steel', part(cyl(r0 + 0.012, r0 + 0.012, 0.09, 'y', 0, 0, 0, 14), '#3a3c3d')]);
  else L.push(['white', part(box(0.13, 0.13, 0.025, 0, 0, 0.012), wh)]);
  if ((o.kind ?? 'dome') === 'dome') {
    L.push(['white', part(cyl(0.022, 0.022, 0.2, 'z', 0, 0, r0 + 0.1), wh)]);
    L.push(['white', part(cyl(0.085, 0.07, 0.06, 'y', 0, -0.01, r0 + 0.24, 16), wh)]);
    const dome = new THREE.SphereGeometry(0.066, 14, 8, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2).translate(0, -0.04, r0 + 0.24);
    L.push(['glass', part(dome, '#141618')]);
  } else {
    L.push(['white', part(cyl(0.018, 0.018, 0.16, 'z', 0, 0.02, r0 + 0.08), wh)]);
    const tilt = new THREE.Group();
    void tilt;
    L.push(['white', part(box(0.09, 0.085, 0.27, 0, -0.02, r0 + 0.27).rotateX(0.25), wh)]);
    L.push(['white', part(box(0.115, 0.012, 0.3, 0, 0.035, r0 + 0.3).rotateX(0.25), '#f1f0ea')]);
    L.push(['glass', part(cyl(0.032, 0.032, 0.012, 'z', 0, -0.055, r0 + 0.41).rotateX(0.0), '#0d0f12')]);
  }
  b.put(L, o.x, o.y, o.z, o.yaw);
}

/** A public-address horn speaker on a short bracket (grey, slightly rusted rim). */
export function addHornSpeaker(b: KitBatch, o: { x: number; y: number; z: number; yaw: number; pole?: number }) {
  const r0 = o.pole ?? 0;
  const L: [MatKey, THREE.BufferGeometry][] = [];
  if (r0) L.push(['steel', part(cyl(r0 + 0.012, r0 + 0.012, 0.08, 'y', 0, 0, 0, 14), '#4a4c4c')]);
  L.push(['steel', part(box(0.03, 0.03, 0.18, 0, 0, r0 + 0.09), '#55585a')]);
  L.push(['paint', part(cyl(0.07, 0.07, 0.12, 'z', 0, -0.02, r0 + 0.2, 12), '#8c8f8e')]);
  L.push(['paint', part(cyl(0.05, 0.17, 0.3, 'z', 0, -0.06, r0 + 0.4, 16, true).rotateX(0.0), '#c9cbc7')]);
  b.put(L, o.x, o.y, o.z, o.yaw, 0.3);
}

/** A flat LED floodlight on a yoke and wall arm, tilted down onto the street. */
export function addFloodlight(b: KitBatch, o: { x: number; y: number; z: number; yaw: number; tilt?: number; size?: number }) {
  const s = o.size ?? 1;
  const L: [MatKey, THREE.BufferGeometry][] = [];
  L.push(['steel', part(box(0.06 * s, 0.1 * s, 0.02, 0, 0, 0.01), '#2b2c2d')]);
  L.push(['steel', part(box(0.03, 0.03, 0.32 * s, 0, 0, 0.16 * s), '#2b2c2d')]);
  b.put(L, o.x, o.y, o.z, o.yaw);
  const H: [MatKey, THREE.BufferGeometry][] = [];
  H.push(['steel', part(box(0.34 * s, 0.26 * s, 0.07 * s, 0, 0, 0), '#26282a')]);
  for (let i = -3; i <= 3; i++) H.push(['steel', part(box(0.008, 0.2 * s, 0.03 * s, i * 0.045 * s, 0, -0.045 * s), '#1d1e20')]);
  H.push(['emit', part(box(0.3 * s, 0.22 * s, 0.01, 0, 0, 0.037 * s), '#d9dcd8')]);
  const sx = Math.sin(o.yaw), sz = Math.cos(o.yaw), r = 0.36 * s;
  b.put(H, o.x + sx * r, o.y - 0.02, o.z + sz * r, o.yaw, o.tilt ?? 0.6);
}

/** A round downlight can under a canopy soffit (y is the soffit). */
export function addCeilingSpot(b: KitBatch, o: { x: number; y: number; z: number; black?: boolean }) {
  const c = o.black ? '#1f1f20' : '#ecebe6';
  b.put([['white', part(cyl(0.07, 0.07, 0.012, 'y', 0, -0.006, 0, 16), c)], ['white', part(cyl(0.05, 0.05, 0.11, 'y', 0, -0.065, 0, 14), c)], ['emit', part(cyl(0.036, 0.036, 0.004, 'y', 0, -0.122, 0, 12), '#fff6e0')]], o.x, o.y, o.z, 0);
}

/** A wall fan (caged, three blades) on a swivel bracket. */
export function addWallFan(b: KitBatch, o: { x: number; y: number; z: number; yaw: number; colour?: string }) {
  const c = o.colour ?? '#e8e6df';
  const L: [MatKey, THREE.BufferGeometry][] = [];
  L.push(['plastic', part(box(0.12, 0.16, 0.03, 0, 0, 0.015), c)]);
  L.push(['plastic', part(cyl(0.02, 0.02, 0.14, 'z', 0, 0, 0.1), c)]);
  L.push(['plastic', part(cyl(0.07, 0.06, 0.13, 'z', 0, 0, 0.22, 14), c)]);
  for (const zz of [0.3, 0.38]) L.push(['plastic', part(new THREE.TorusGeometry(0.21, 0.006, 4, 32).translate(0, 0, zz), c)]);
  for (let k = 0; k < 16; k++) {
    const a = (k / 16) * Math.PI * 2;
    L.push(['plastic', part(box(0.005, 0.2, 0.005, 0, 0.105, 0.38).rotateZ(a), c)]);
  }
  for (let k = 0; k < 3; k++) L.push(['plastic', part(box(0.09, 0.17, 0.006, 0, 0.1, 0.34).rotateZ((k / 3) * Math.PI * 2 + 0.3), '#cfd8de')]);
  b.put(L, o.x, o.y, o.z, o.yaw, 0.25);
}

/** A rooftop TV aerial: guyed mast with a yagi boom, sometimes a small dish. */
export function addRoofAerial(b: KitBatch, o: { x: number; y: number; z: number; yaw: number; h?: number; seed?: number; dish?: boolean }) {
  const h = o.h ?? 2.6, sd = o.seed ?? 1;
  const L: [MatKey, THREE.BufferGeometry][] = [];
  const steel = '#7c7f80';
  L.push(['steel', part(cyl(0.025, 0.02, h, 'y', 0, h / 2, 0, 6), steel)]);
  for (const [yy, len] of [[h - 0.1, 1.3], [h * 0.68, 0.9]] as const) {
    L.push(['steel', part(cyl(0.01, 0.01, len, 'x', 0, yy, 0, 4), steel)]);
    for (let i = 0; i < 7; i++) L.push(['steel', part(cyl(0.005, 0.005, 0.5 - i * 0.04, 'z', -len / 2 + (i + 0.5) * (len / 7), yy, 0, 3), steel)]);
  }
  // guy wires to the roof (thin, visible against the sky as hairlines)
  for (const a of [0.4, 2.5, 4.5]) {
    const dx = Math.cos(a + sd) * 1.2, dz = Math.sin(a + sd) * 1.2;
    const g = cyl(0.004, 0.004, Math.hypot(1.2, h * 0.7), 'y', 0, 0, 0, 3);
    g.rotateZ(Math.atan2(1.2, h * 0.7));
    g.rotateY(-(a + sd));
    g.translate(dx / 2, h * 0.35, dz / 2);
    L.push(['steel', part(g, '#5d6061')]);
  }
  if (o.dish ?? kitHash(sd) > 0.5) {
    const d = new THREE.SphereGeometry(0.32, 14, 6, 0, Math.PI * 2, 0, 0.6).rotateX(-Math.PI / 2 + 0.6).translate(0, h * 0.45, 0.12);
    L.push(['white', part(d, '#dfe0dc')]);
  }
  b.put(L, o.x, o.y, o.z, o.yaw);
}

/** Weeds and small shrubs rooted in a roof ledge or cornice: a -> b along it (fig and fern clumps, a few per run). */
export function addLedgePlants(b: KitBatch, o: { a: [number, number]; b: [number, number]; y: number; out?: number; seed?: number; n?: number; size?: number }) {
  const dx = o.b[0] - o.a[0], dz = o.b[1] - o.a[1], len = Math.hypot(dx, dz);
  const nx = dz / len, nz = -dx / len; // right of a -> b
  const out = o.out ?? 0.15, sd = o.seed ?? 1, n = o.n ?? Math.max(1, Math.round(len / 4));
  const greens = ['#4d6b2e', '#5f7d36', '#3f5a27', '#6f8a3e', '#55722f'];
  for (let i = 0; i < n; i++) {
    const u = (i + 0.2 + 0.6 * kitHash(sd * 31 + i)) / n, sz = (o.size ?? 1) * (0.45 + 0.7 * kitHash(sd * 7 + i));
    const L: [MatKey, THREE.BufferGeometry][] = [];
    const k = 5 + Math.floor(kitHash(sd * 3 + i) * 6);
    for (let j = 0; j < k; j++) {
      const r = sz * (0.16 + 0.14 * kitHash(sd * 11 + i * 13 + j));
      const g = new THREE.IcosahedronGeometry(r, 1);
      const p = g.attributes.position as THREE.BufferAttribute;
      for (let v = 0; v < p.count; v++) {
        const w = 0.75 + 0.5 * kitHash(v * 1.7 + j * 9.1 + i);
        p.setXYZ(v, p.getX(v) * w, p.getY(v) * w * 0.8, p.getZ(v) * w);
      }
      g.computeVertexNormals();
      const a = kitHash(sd + j * 5.3 + i) * Math.PI * 2, rr = sz * 0.25 * kitHash(j * 2.9 + i);
      g.translate(Math.cos(a) * rr, r * 0.7 + j * sz * 0.05, Math.sin(a) * rr);
      L.push(['leaf', part(g, greens[(i + j) % greens.length], 0.12, sd * 5 + i * 3 + j)]);
    }
    // a few stems hanging over the edge
    for (let j = 0; j < 3; j++) L.push(['leaf', part(cyl(0.008, 0.004, sz * 0.5, 'y', (j - 1) * 0.08, -sz * 0.2, 0.05, 3), '#4a5a2c')]);
    b.put(L, o.a[0] + dx * u + nx * out, o.y, o.a[1] + dz * u + nz * out, Math.atan2(nx, nz));
  }
}

/** A cast-iron drain grate in a steel frame, flush with the paving (w across, l along yaw). */
export function addDrainGrate(b: KitBatch, o: { x: number; y: number; z: number; yaw: number; w?: number; l?: number }) {
  const w = o.w ?? 0.5, l = o.l ?? 1.0;
  const L: [MatKey, THREE.BufferGeometry][] = [];
  L.push(['dark', part(box(w, 0.012, l, 0, 0.001, 0), '#0e0d0c')]);
  for (const s of [-1, 1]) {
    L.push(['steel', part(box(0.04, 0.02, l + 0.08, s * (w / 2 + 0.02), 0.006, 0), '#4b4843')]);
    L.push(['steel', part(box(w + 0.08, 0.02, 0.04, 0, 0.006, s * (l / 2 + 0.02)), '#4b4843')]);
  }
  const n = Math.round(l / 0.05);
  for (let i = 0; i < n; i++) L.push(['steel', part(box(w, 0.018, 0.022, 0, 0.006, -l / 2 + (i + 0.5) * (l / n)), '#2f2c29', 0.1, i)]);
  L.push(['steel', part(box(0.03, 0.02, l, 0, 0.008, 0), '#3a3733')]);
  b.put(L, o.x, o.y, o.z, o.yaw);
}

// ------------------------------------------------------------------ signs, goods, luggage

// real words a Chinatown sign box carries (never characters strung together at random)
const SIGN_WORDS = ['凉茶', '药材', '金饰', '面家', '找换', '旅店', '肉干', '福', '吉祥', '茶行', '特价', '饭店'];
const signTexCache = new Map<string, THREE.Texture>();
function signFace(bg: string, ink: string, txt: string, vertical: boolean): THREE.Texture {
  const key = bg + ink + txt + vertical;
  const hit = signTexCache.get(key);
  if (hit) return hit;
  const W = vertical ? 96 : 256, H = vertical ? 256 : 96;
  const { c, g } = makeCanvas(W, H);
  g.fillStyle = bg;
  g.fillRect(0, 0, W, H);
  g.strokeStyle = ink;
  g.lineWidth = 4;
  g.strokeRect(6, 6, W - 12, H - 12);
  g.fillStyle = ink;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  const chars = [...txt];
  if (vertical) {
    const fs = Math.min(70, (H - 24) / chars.length);
    g.font = cjkFont(fs, 'sans');
    chars.forEach((ch, i) => g.fillText(ch, W / 2, 12 + fs * (i + 0.5)));
  } else {
    const fs = Math.min(64, (W - 24) / chars.length);
    g.font = cjkFont(fs, 'sans');
    chars.forEach((ch, i) => g.fillText(ch, 12 + fs * (i + 0.5) + (W - 24 - fs * chars.length) / 2, H / 2 + 2));
  }
  // sun and grime
  for (let i = 0; i < 120; i++) {
    g.fillStyle = `rgba(${kitHash(i) < 0.5 ? '0,0,0' : '255,255,255'},${0.03 + 0.05 * kitHash(i * 3.1)})`;
    g.fillRect(kitHash(i * 7.3) * W, kitHash(i * 1.3) * H, 2 + kitHash(i * 5.7) * 20, 1 + kitHash(i * 2.7) * 4);
  }
  const t = tex(c, true, false);
  signTexCache.set(key, t);
  return t;
}

/** A sign box (lightbox) with a printed face on each side, as its own small mesh (the faces are textures). */
export function addSignBox(parent: THREE.Object3D, o: { x: number; y: number; z: number; yaw: number; w: number; h: number; d?: number; bg?: string; ink?: string; text?: string; seed?: number; glow?: number }) {
  const sd = o.seed ?? 1;
  const txt = o.text ?? SIGN_WORDS[Math.floor(kitHash(sd * 13) * SIGN_WORDS.length)];
  // the face lights itself (a lightbox): its own picture as the emissive map, so a bright glow keeps the lettering
  const faceTex = signFace(o.bg ?? '#b3161b', o.ink ?? '#f6d36b', txt, o.h > o.w);
  const face = new THREE.MeshStandardMaterial({ map: faceTex, emissiveMap: faceTex, roughness: 0.4, emissive: '#ffffff', emissiveIntensity: o.glow ?? 0.12 });
  face.emissiveMap = face.map;
  const side = new THREE.MeshStandardMaterial({ color: '#2a2524', roughness: 0.5, metalness: 0.3 });
  const m = new THREE.Mesh(new THREE.BoxGeometry(o.w, o.h, o.d ?? 0.12), [side, side, side, side, face, face]);
  m.position.set(o.x, o.y, o.z);
  m.rotation.y = o.yaw;
  m.castShadow = m.receiveShadow = true;
  m.name = 'kitd:signBox';
  parent.add(m);
  return m;
}

/** A stack of sign boxes on a steel stand (menus and offers by a shop door), with its feet. */
export function addSignStack(parent: THREE.Object3D, b: KitBatch, o: { x: number; z: number; y?: number; yaw: number; n?: number; w?: number; h?: number; seed?: number; colours?: string[] }) {
  const n = o.n ?? 3, w = o.w ?? 0.42, h = o.h ?? 0.34, y0 = o.y ?? 0.1, sd = o.seed ?? 1;
  const cols = o.colours ?? ['#b3161b', '#c21f1f', '#9e1416'];
  const sx = Math.cos(o.yaw), sz = -Math.sin(o.yaw);
  b.put([
    ['steel', part(box(0.03, 0.9 + n * (h + 0.04), 0.03, -w / 2 + 0.02, (0.9 + n * (h + 0.04)) / 2, 0), '#2a2b2c')],
    ['steel', part(box(0.03, 0.9 + n * (h + 0.04), 0.03, w / 2 - 0.02, (0.9 + n * (h + 0.04)) / 2, 0), '#2a2b2c')],
    ['steel', part(box(w + 0.1, 0.03, 0.4, 0, 0.015, 0), '#2a2b2c')],
  ], o.x, y0, o.z, o.yaw);
  for (let i = 0; i < n; i++) {
    const yy = y0 + 0.9 + i * (h + 0.04) + h / 2;
    addSignBox(parent, { x: o.x + sx * 0, y: yy, z: o.z + sz * 0, yaw: o.yaw, w, h, d: 0.1, bg: cols[i % cols.length], seed: sd * 7 + i });
  }
}

/** A hard-shell suitcase on its wheels, handle up or down. */
export function addSuitcase(b: KitBatch, o: { x: number; y?: number; z: number; yaw: number; colour?: string; h?: number; handle?: boolean }) {
  const h = o.h ?? 0.68, c = o.colour ?? '#1f4f7a';
  const L: [MatKey, THREE.BufferGeometry][] = [];
  L.push(['plastic', part(new RoundedBoxGeometry(0.44, h, 0.27, 3, 0.04).translate(0, 0.05 + h / 2, 0), c)]);
  for (let i = -2; i <= 2; i++) L.push(['plastic', part(box(0.012, h * 0.9, 0.275, i * 0.08, 0.05 + h / 2, 0), c, 0.12, i)]);
  for (const sx of [-0.17, 0.17]) for (const sz of [-0.1, 0.1]) L.push(['dark', part(cyl(0.028, 0.028, 0.02, 'x', sx, 0.028, sz, 10), '#151515')]);
  const up = o.handle ? 0.35 : 0.02;
  for (const sx of [-0.1, 0.1]) L.push(['steel', part(box(0.015, up + 0.04, 0.02, sx, 0.05 + h + (up + 0.04) / 2 - 0.02, -0.1), '#2c2d2e')]);
  L.push(['dark', part(box(0.23, 0.025, 0.03, 0, 0.05 + h + up, -0.1), '#1a1a1a')]);
  b.put(L, o.x, o.y ?? 0.1, o.z, o.yaw);
}

/** Shop shelving with goods along a back wall: a -> b, faced the way of yaw. Boxes, tins, bags and jars in many colours. */
export function addGoodsShelves(b: KitBatch, o: { a: [number, number]; b: [number, number]; y?: number; h?: number; depth?: number; seed?: number; shelves?: number }) {
  const dx = o.b[0] - o.a[0], dz = o.b[1] - o.a[1], len = Math.hypot(dx, dz);
  const yaw = Math.atan2(dz / len, -dx / len); // face to the right of a -> b
  const y0 = o.y ?? 0.1, H = o.h ?? 2.0, D = o.depth ?? 0.45, sd = o.seed ?? 1, n = o.shelves ?? 5;
  const L: [MatKey, THREE.BufferGeometry][] = [];
  const goods = ['#c9302c', '#f2c230', '#2f6db3', '#f4f1e8', '#2e8b57', '#e0742c', '#8b2d6e', '#d8c7a0', '#1d1d1d', '#e9a3b8', '#6fb6d9'];
  for (let k = 0; k <= n; k++) L.push(['steel', part(box(len, 0.025, D, 0, (k * H) / n + 0.02, 0), '#9a9b98')]);
  for (let u = -len / 2; u <= len / 2 + 1e-3; u += Math.max(0.9, len / Math.ceil(len / 1.2))) L.push(['steel', part(box(0.035, H, 0.035, u, H / 2, -D / 2 + 0.02), '#7d7e7c')]);
  for (let k = 0; k < n; k++) {
    let u = -len / 2 + 0.04;
    let i = 0;
    while (u < len / 2 - 0.12) {
      const r = kitHash(sd * 97 + k * 31 + i);
      const w = 0.08 + 0.2 * r, h = Math.min(H / n - 0.06, 0.1 + 0.26 * kitHash(sd + k * 7 + i * 3)), d = D * (0.5 + 0.4 * kitHash(i * 9 + k));
      const c = goods[Math.floor(kitHash(sd * 5 + k * 17 + i * 3) * goods.length)];
      if (r < 0.15) L.push(['plastic', part(cyl(w * 0.4, w * 0.4, h, 'y', u + w / 2, (k * H) / n + 0.035 + h / 2, 0.02, 10), c, 0.2, i + k)]);
      else L.push(['plastic', part(box(w - 0.01, h, d, u + w / 2, (k * H) / n + 0.035 + h / 2, (D - d) / 2 - 0.02), c, 0.25, i * 3 + k)]);
      u += w + (kitHash(i * 1.3 + k) < 0.15 ? 0.1 : 0.005);
      i++;
    }
  }
  b.put(L, (o.a[0] + o.b[0]) / 2, y0, (o.a[1] + o.b[1]) / 2, yaw);
}

/** A low timber deck of boards on bearers (a promotion plinth, a shop's step-out deck). */
export function addTimberDeck(b: KitBatch, o: { x: number; y?: number; z: number; yaw: number; w: number; l: number; h?: number; seed?: number }) {
  const h = o.h ?? 0.12, sd = o.seed ?? 1;
  const L: [MatKey, THREE.BufferGeometry][] = [];
  L.push(['timber', part(box(o.w - 0.04, h - 0.03, o.l - 0.04, 0, (h - 0.03) / 2, 0), '#241a14')]);
  const n = Math.round(o.w / 0.14);
  for (let i = 0; i < n; i++) L.push(['dark', part(box(o.w / n - 0.012, 0.028, o.l, -o.w / 2 + (i + 0.5) * (o.w / n), h - 0.014, 0), '#3d3129', 0.05, sd * 11 + i)]);
  for (const s of [-1, 1]) L.push(['dark', part(box(o.w, h, 0.03, 0, h / 2, s * (o.l / 2 - 0.015)), '#2e241d')]);
  b.put(L, o.x, o.y ?? 0.1, o.z, o.yaw);
}

/** A banner on a pole: two arms and a cloth hung between them (festive or event). */
export function addPoleBanner(b: KitBatch, o: { x: number; z: number; yaw: number; y0: number; y1: number; pole: number; colour?: string; w?: number }) {
  const w = o.w ?? 0.6, c = o.colour ?? '#c8161d';
  const L: [MatKey, THREE.BufferGeometry][] = [];
  for (const yy of [o.y0, o.y1]) {
    L.push(['steel', part(cyl(o.pole + 0.01, o.pole + 0.01, 0.05, 'y', 0, yy, 0, 12), '#2a2b2c')]);
    L.push(['steel', part(cyl(0.012, 0.012, w + 0.1, 'x', o.pole + (w + 0.1) / 2, yy, 0, 6), '#2a2b2c')]);
  }
  const cloth = new THREE.PlaneGeometry(w, o.y1 - o.y0 - 0.04, 6, 8);
  const p = cloth.attributes.position as THREE.BufferAttribute;
  for (let v = 0; v < p.count; v++) p.setZ(v, Math.sin(p.getY(v) * 3 + p.getX(v) * 5) * 0.015);
  cloth.computeVertexNormals();
  L.push(['leaf', part(cloth.translate(o.pole + 0.06 + w / 2, (o.y0 + o.y1) / 2, 0), c)]);
  b.put(L, o.x, 0, o.z, o.yaw);
}

// ------------------------------------------------------------------ the gable mural

/** two triangles p0 p1 p2 p3 (counter-clockwise seen from the side the normal n points to) */
function quad(p: THREE.Vector3[], n: THREE.Vector3, uv?: number[][]): THREE.BufferGeometry {
  const e1 = p[1].clone().sub(p[0]), e2 = p[2].clone().sub(p[0]);
  const flip = e1.cross(e2).dot(n) < 0;
  const ord = flip ? [0, 2, 1, 0, 3, 2] : [0, 1, 2, 0, 2, 3];
  const pos: number[] = [], nor: number[] = [], uvs: number[] = [];
  for (const k of ord) {
    pos.push(p[k].x, p[k].y, p[k].z);
    nor.push(n.x, n.y, n.z);
    uvs.push(...(uv ? uv[k] : [0, 0]));
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  return g;
}

/**
 * A party wall standing clear of its neighbours, with a mural painted over it: a -> b runs along the wall from its
 * street corner to the back; `toward` is any point on the side the paint faces. The outline rises from yFront at the
 * corner to yRidge at ridgeAt metres in, a coping and a tiled roof verge follow the top, and the paint takes a grimy
 * plaster finish. yBottom is where the wall becomes visible (a lower roof or canopy covers it below).
 */
export function addMuralGable(parent: THREE.Object3D, b: KitBatch, o: { a: [number, number]; b: [number, number]; toward: [number, number]; yBottom: number; yFront: number; yRidge: number; ridgeAt: number; seed?: number; thick?: number }) {
  const A = new THREE.Vector3(o.a[0], 0, o.a[1]);
  const U = new THREE.Vector3(o.b[0] - o.a[0], 0, o.b[1] - o.a[1]);
  const len = U.length();
  U.normalize();
  const N = new THREE.Vector3(U.z, 0, -U.x);
  if (N.dot(new THREE.Vector3(o.toward[0] - o.a[0], 0, o.toward[1] - o.a[1])) < 0) N.negate();
  const T = o.thick ?? 0.3;
  const P = (u: number, y: number, off = 0) => A.clone().addScaledVector(U, u).setY(y).addScaledVector(N, off);
  const H = o.yRidge - o.yBottom, r = Math.min(len, o.ridgeAt);
  // the painted face: a fan of quads over the outline (front edge sloping up to the ridge, flat behind it)
  const topY = (u: number) => (u <= r ? o.yFront + ((o.yRidge - o.yFront) * u) / Math.max(r, 0.01) : o.yRidge);
  const geos: THREE.BufferGeometry[] = [];
  const cols = 12;
  for (let i = 0; i < cols; i++) {
    const u0 = (len * i) / cols, u1 = (len * (i + 1)) / cols;
    const pts = [P(u0, o.yBottom), P(u1, o.yBottom), P(u1, topY(u1)), P(u0, topY(u0))];
    const uv = pts.map((p, k) => [(k === 0 || k === 3 ? u0 : u1) / len, (p.y - o.yBottom) / H]);
    geos.push(quad(pts, N, uv));
  }
  const g = mergeGeometries(geos, false)!;
  geos.forEach((x) => x.dispose());
  const tx = muralTexture(o.seed ?? 4, len / H);
  const m = propScan(new THREE.MeshStandardMaterial({ map: tx, roughness: 0.88 }), 'paint', { scale: 1.6, detail: 0.5, bump: 0.4, dirt: 0.9, wear: 0.3 });
  const face = new THREE.Mesh(g, m);
  face.name = 'kitd:muralGable';
  face.receiveShadow = face.castShadow = true;
  parent.add(face);
  // its body (the far face and the corner), the coping over the top, a corner pilaster and the neighbour's roof verge
  const L: [MatKey, THREE.BufferGeometry][] = [];
  const back = N.clone().negate();
  for (let i = 0; i < cols; i++) {
    const u0 = (len * i) / cols, u1 = (len * (i + 1)) / cols;
    L.push(['paint', part(quad([P(u0, o.yBottom, -T), P(u1, o.yBottom, -T), P(u1, topY(u1), -T), P(u0, topY(u0), -T)], back), '#cfc5ae')]);
    // coping: a top and a drip edge either side, 0.06 proud
    const t0 = topY(u0), t1 = topY(u1);
    L.push(['tile', part(quad([P(u0, t0 + 0.13, 0.18), P(u1, t1 + 0.13, 0.18), P(u1, t1 + 0.13, -T - 0.2), P(u0, t0 + 0.13, -T - 0.2)], new THREE.Vector3(0, 1, 0)), '#8e3f2b')]);
    L.push(['paint', part(quad([P(u0, t0 - 0.02, 0.06), P(u1, t1 - 0.02, 0.06), P(u1, t1 + 0.12, 0.06), P(u0, t0 + 0.12, 0.06)], N), '#e4ddcc')]);
    L.push(['paint', part(quad([P(u0, t0, 0.0), P(u1, t1, 0.0), P(u1, t1 - 0.02, 0.06), P(u0, t0 - 0.02, 0.06)], new THREE.Vector3(0, -1, 0)), '#7d776a')]);
  }
  // the street end of the wall
  L.push(['paint', part(quad([P(0, o.yBottom, 0), P(0, o.yBottom, -T), P(0, o.yFront, -T), P(0, o.yFront, 0)], U.clone().negate()), '#ddd3bd')]);
  // a corner pilaster and a moulded string course at the eave line
  const pil = new THREE.BoxGeometry(0.34, o.yFront - o.yBottom, 0.12);
  pil.lookAt(N);
  const pc = P(0.17, (o.yFront + o.yBottom) / 2, 0.06);
  L.push(['paint', part(pil.translate(pc.x, pc.y, pc.z), '#e6dcc6')]);
  // roof tiles of the neighbour seen past the sloping top: ribbed courses behind the coping
  const sl = Math.hypot(r, o.yRidge - o.yFront);
  const n = Math.round(sl / 0.19);
  for (let i = 0; i < n; i++) {
    const u = ((i + 0.5) / n) * r;
    const c = P(u, topY(u) + 0.17, -T / 2 + 0.05);
    const tile = new THREE.CylinderGeometry(0.1, 0.11, T + 0.4, 8, 1, false, 0, Math.PI);
    tile.rotateX(Math.PI / 2);
    tile.lookAt(N);
    L.push(['tile', part(tile.translate(c.x, c.y, c.z), '#9b4630', 0.16, i)]);
  }
  b.put(L, 0, 0, 0, 0);
  return face;
}

// ------------------------------------------------------------------ market furniture

/** A market umbrella: a steel pole on a weighted base, an eight-panel canvas canopy with a scalloped valance. */
export function addUmbrella(b: KitBatch, o: { x: number; y?: number; z: number; yaw?: number; r?: number; h?: number; colour?: string; seed?: number }) {
  const r = o.r ?? 1.1, h = o.h ?? 2.35, sd = o.seed ?? 1;
  const L: [MatKey, THREE.BufferGeometry][] = [];
  L.push(['dark', part(cyl(0.22, 0.2, 0.12, 'y', 0, 0.06, 0, 14), '#2a2b2c')]);
  L.push(['steel', part(cyl(0.022, 0.022, h, 'y', 0, h / 2, 0, 8), '#c9c9c4')]);
  const col = o.colour ?? ['#c62a2a', '#f1efe6', '#1f5f9e', '#e7b425', '#2f7d4a'][Math.floor(kitHash(sd * 7.1) * 5)];
  const cone = new THREE.ConeGeometry(r, r * 0.42, 8, 1, true).translate(0, h + r * 0.21 - 0.05, 0);
  L.push(['paint', part(cone, col, 0.06, sd)]);
  const val = new THREE.CylinderGeometry(r, r, 0.16, 8, 1, true).translate(0, h - 0.13, 0);
  L.push(['paint', part(val, col, 0.1, sd + 1)]);
  L.push(['steel', part(cyl(0.03, 0.03, 0.08, 'y', 0, h + r * 0.42, 0, 8), '#d8d8d2')]);
  b.put(L, o.x, o.y ?? 0, o.z, o.yaw ?? 0);
}

/** A goods rack on castors: a frame of chrome tube hung with coloured garments, bags or souvenir strings, facing yaw. */
export function addGoodsRack(b: KitBatch, o: { x: number; y?: number; z: number; yaw: number; w?: number; h?: number; seed?: number }) {
  const w = o.w ?? 1.3, h = o.h ?? 1.7, sd = o.seed ?? 1;
  const L: [MatKey, THREE.BufferGeometry][] = [];
  for (const sx of [-w / 2, w / 2]) {
    L.push(['steel', part(cyl(0.015, 0.015, h, 'y', sx, h / 2 + 0.06, 0, 6), '#cfd2d4')]);
    L.push(['steel', part(box(0.04, 0.03, 0.5, sx, 0.07, 0), '#bfc2c4')]);
  }
  L.push(['steel', part(cyl(0.014, 0.014, w, 'x', 0, h + 0.04, 0, 6), '#cfd2d4')]);
  const cols = ['#c8322a', '#1f5fa8', '#f2c230', '#2f7d3a', '#e8e3d6', '#7a3fa0', '#e46c2c', '#151515'];
  const n = Math.round(w / 0.09);
  for (let i = 0; i < n; i++) {
    const k = kitHash(sd * 13 + i * 3.1);
    const iw = 0.06 + 0.05 * kitHash(sd + i), ih = 0.55 + 0.6 * k, x = -w / 2 + 0.08 + (i + 0.5) * ((w - 0.16) / n);
    L.push(['plastic', part(box(iw * 0.6, ih, 0.34 + 0.12 * k, x, h - ih / 2 - 0.02, 0), cols[Math.floor(kitHash(sd * 5 + i * 1.7) * cols.length)], 0.12, sd + i)]);
  }
  b.put(L, o.x, o.y ?? 0, o.z, o.yaw);
}

/**
 * A run of market stalls along a street side at middle distance: for each 2.6-3.6 m bay, a canvas awning or an
 * umbrella, a goods rack or two, a crate stack and a sign box with a real word, standing on the line a -> b and
 * facing the street (the side right of a -> b). The 15-40 m band of a pedestrian mall, where the photographs show
 * awnings and goods overlapping one another.
 */
export function addStallRun(parent: THREE.Object3D, b: KitBatch, o: { a: [number, number]; b: [number, number]; y?: number; seed?: number; awningY?: number }) {
  const [ax, az] = o.a, [bx, bz] = o.b;
  const len = Math.hypot(bx - ax, bz - az), ux = (bx - ax) / len, uz = (bz - az) / len;
  const nx = uz, nz = -ux; // right of a -> b: the street
  const yaw = Math.atan2(nx, nz);
  const y = o.y ?? 0, sd = o.seed ?? 1;
  let d = 0.4, k = 0;
  while (d < len - 1) {
    const bay = 2.6 + kitHash(sd * 3.3 + k) * 1.0;
    const m = d + bay / 2, px = ax + ux * m, pz = az + uz * m;
    const pick = kitHash(sd * 9.1 + k * 2.3);
    if (pick < 0.55) {
      addCanvasAwningLite(parent, { a: [ax + ux * d, az + uz * d], b: [ax + ux * (d + bay - 0.2), az + uz * (d + bay - 0.2)], y: y + (o.awningY ?? 2.5), depth: 1.6 + 0.6 * kitHash(k + sd), seed: sd * 10 + k });
    } else {
      addUmbrella(b, { x: px + nx * 1.2, y, z: pz + nz * 1.2, r: 1.0 + 0.25 * kitHash(k * 1.3 + sd), seed: sd * 10 + k });
    }
    addGoodsRack(b, { x: px - ux * 0.6 + nx * 0.6, y, z: pz - uz * 0.6 + nz * 0.6, yaw, w: 1.0 + 0.5 * kitHash(k * 4.1), seed: sd * 20 + k });
    if (kitHash(k * 7.7 + sd) < 0.6) addGoodsRack(b, { x: px + ux * 0.7 + nx * 0.9, y, z: pz + uz * 0.7 + nz * 0.9, yaw: yaw + 0.3, w: 0.9, h: 1.5, seed: sd * 30 + k });
    // crates and cartons under the front
    const L: [MatKey, THREE.BufferGeometry][] = [];
    const nc = 1 + Math.floor(kitHash(k * 2.9 + sd) * 3);
    for (let c = 0; c < nc; c++) L.push(['plastic', part(box(0.5, 0.3, 0.38, 0, 0.15 + c * 0.3, 0), ['#1f5fa8', '#c8322a', '#2f7d3a', '#b8915e'][Math.floor(kitHash(k * 5 + c) * 4)], 0.08, k + c)]);
    b.put(L, px + ux * 1.1 + nx * 0.3, y, pz + uz * 1.1 + nz * 0.3, yaw);
    if (kitHash(k * 11.3 + sd) < 0.5) addSignBox(parent, { x: px + nx * 0.25, y: y + 2.2, z: pz + nz * 0.25, yaw, w: 0.5, h: 0.8, d: 0.08, seed: sd * 40 + k });
    d += bay;
    k++;
  }
}

/**
 * A glazed retail kiosk of the kind that stands down the middle of Pagoda St (2026-01-10 photo, centre right): a
 * champagne-gold aluminium frame, full-height glazing on the long front and the ends, a dark fascia band with the
 * shop's name in light letters, a thin flat roof with a drip edge, shelves of goods behind the glass, a stand of goods
 * out front. Centre (x, z) on the ground, front (local +z) facing yaw, length w along the front, depth d.
 */
export function addGlazedKiosk(parent: THREE.Object3D, b: KitBatch, o: { x: number; z: number; y?: number; yaw: number; w?: number; d?: number; h?: number; name?: string; seed?: number; frame?: string }) {
  const w = o.w ?? 4.4, d = o.d ?? 2.3, h = o.h ?? 2.85, sd = o.seed ?? 1, y = o.y ?? 0;
  const frame = o.frame ?? '#a39368';
  const L: [MatKey, THREE.BufferGeometry][] = [];
  const fasH = 0.5, glazeTop = h - fasH - 0.06;
  // plinth kerb, floor, back wall
  L.push(['dark', part(box(w, 0.12, d, 0, 0.06, 0), '#4a4744')]);
  L.push(['paint', part(box(w - 0.1, glazeTop, 0.06, 0, glazeTop / 2 + 0.12, -d / 2 + 0.05), '#d9d3c4', 0.05, sd)]);
  // posts at the corners and every ~1.2 m along the front; mullions on the ends
  const nb = Math.max(2, Math.round(w / 1.2));
  for (let i = 0; i <= nb; i++) {
    const px = -w / 2 + (i * w) / nb;
    L.push(['steel', part(box(0.07, h - 0.12, 0.07, px, (h - 0.12) / 2 + 0.12, d / 2 - 0.04), frame)]);
  }
  for (const ex of [-w / 2, w / 2]) {
    L.push(['steel', part(box(0.07, h - 0.12, 0.07, ex, (h - 0.12) / 2 + 0.12, -d / 2 + 0.04), frame)]);
    L.push(['steel', part(box(0.05, 0.05, d, ex, glazeTop + 0.12, 0), frame)]);
    L.push(['steel', part(box(0.05, 0.05, d, ex, 0.95, 0), frame)]);
    L.push(['glass', part(box(0.012, glazeTop - 0.1, d - 0.12, ex, glazeTop / 2 + 0.17, 0), '#2e3a3f')]);
  }
  // transom and sill rails, the glazing
  L.push(['steel', part(box(w, 0.06, 0.06, 0, glazeTop + 0.12, d / 2 - 0.04), frame)]);
  L.push(['steel', part(box(w, 0.06, 0.06, 0, 0.95, d / 2 - 0.04), frame)]);
  L.push(['glass', part(box(w - 0.08, glazeTop - 0.12, 0.012, 0, glazeTop / 2 + 0.17, d / 2 - 0.05), '#2a3438')]);
  // the fascia carcass and roof slab with a drip edge
  L.push(['dark', part(box(w + 0.12, fasH, d + 0.12, 0, h - fasH / 2, 0), '#2b2a28')]);
  L.push(['white', part(box(w + 0.4, 0.07, d + 0.4, 0, h + 0.035, 0), '#cfcbc2')]);
  L.push(['steel', part(box(w + 0.42, 0.1, 0.03, 0, h - 0.01, d / 2 + 0.2), frame)]);
  // a counter inside, lit shelves of goods along the back wall and the ends
  L.push(['paint', part(box(w * 0.7, 0.9, 0.5, 0, 0.57, d / 2 - 0.45), '#6b5440', 0.1, sd + 1)]);
  const GOODS = ['#c8322a', '#e8c23a', '#2f6db5', '#f2efe6', '#3f8a4a', '#d0742c', '#8a3f8f', '#1c1c1c', '#e48aa0'];
  for (let sh = 0; sh < 5; sh++) {
    const sy = 0.35 + sh * 0.42;
    L.push(['white', part(box(w - 0.3, 0.025, 0.36, 0, sy, -d / 2 + 0.26), '#e7e3da')]);
    let gx = -w / 2 + 0.2;
    let k = 0;
    while (gx < w / 2 - 0.25) {
      const gw = 0.08 + 0.16 * kitHash(sd * 31 + sh * 7.7 + k), gh = 0.12 + 0.22 * kitHash(sd * 17 + sh * 3.1 + k * 1.3);
      L.push(['plastic', part(box(gw, gh, 0.22, gx + gw / 2, sy + 0.015 + gh / 2, -d / 2 + 0.25), GOODS[Math.floor(kitHash(sd * 5 + sh * 11 + k * 2.9) * GOODS.length)], 0.12, k + sh)]);
      gx += gw + 0.015;
      k++;
    }
  }
  L.push(['emit', part(box(w - 0.4, 0.03, 0.1, 0, glazeTop + 0.05, -d / 2 + 0.3), '#fff4dc')]);
  b.put(L, o.x, y, o.z, o.yaw);
  // the name on the fascia (light letters on the dark band), and a menu or offer board leaning by the door
  const ca = Math.cos(o.yaw), sa = Math.sin(o.yaw);
  const fx = o.x + sa * (d / 2 + 0.075), fz = o.z + ca * (d / 2 + 0.075);
  addSignBox(parent, { x: fx, y: y + h - fasH / 2, z: fz, yaw: o.yaw, w: Math.min(2.6, w * 0.6), h: fasH * 0.8, d: 0.02, bg: '#232220', ink: '#ece6d6', text: o.name ?? 'SOUVENIRS', seed: sd });
  // goods out front: a rack and a crate stand
  const lx = (u: number, v: number): [number, number] => [o.x + ca * u + sa * v, o.z - sa * u + ca * v];
  const [rx, rz] = lx(-w * 0.3, d / 2 + 0.5);
  addGoodsRack(b, { x: rx, y, z: rz, yaw: o.yaw, w: 1.1, h: 1.6, seed: sd * 7 });
}

/** a pitched canvas awning out from a front (the kit's full awning is in chinatownKit; this one is batched-free) */
function addCanvasAwningLite(parent: THREE.Object3D, o: { a: [number, number]; b: [number, number]; y: number; depth: number; seed: number }) {
  const [ax, az] = o.a, [bx, bz] = o.b;
  const len = Math.hypot(bx - ax, bz - az), ux = (bx - ax) / len, uz = (bz - az) / len, nx = uz, nz = -ux;
  const drop = 0.45;
  const cols = ['#e8e3d6', '#c62a2a', '#2f6e9e', '#2f7d4a', '#e7b425', '#8a8f94'];
  const col = cols[Math.floor(kitHash(o.seed * 3.7) * cols.length)];
  const p = [ax, o.y, az, bx, o.y, bz, bx + nx * o.depth, o.y - drop, bz + nz * o.depth, ax + nx * o.depth, o.y - drop, az + nz * o.depth];
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 1, 0, 1, 1, 0, 1], 2));
  g.setIndex([0, 2, 1, 0, 3, 2]);
  g.computeVertexNormals();
  const m = awningMat(col);
  const mesh = new THREE.Mesh(g, m);
  mesh.castShadow = mesh.receiveShadow = true;
  mesh.name = 'kitd:awning';
  parent.add(mesh);
  // valance along the front edge
  const v = new THREE.Mesh(new THREE.PlaneGeometry(len, 0.22), m);
  v.position.set((ax + bx) / 2 + nx * o.depth, o.y - drop - 0.11, (az + bz) / 2 + nz * o.depth);
  v.rotation.y = Math.atan2(nx, nz);
  v.castShadow = true;
  parent.add(v);
}
const AWN = new Map<string, THREE.Material>();
function awningMat(col: string) {
  let m = AWN.get(col);
  if (!m) {
    m = propScan(new THREE.MeshStandardMaterial({ color: col, roughness: 0.85, side: THREE.DoubleSide }), 'paint', { scale: 0.5, detail: 0.5, dirt: 0.9, wear: 0.3 });
    AWN.set(col, m);
  }
  return m;
}

// ------------------------------------------------------------------ the paving's wear

/**
 * Grime over a stretch of paving: oil and food spills, flattened gum, wet-dark joints and the darker lanes feet wear
 * into it, and a few relaid patches, as one transparent layer a hair over the paving. a -> b along the street, `width`
 * across it (centred on the a -> b line).
 */
export function addGroundGrime(parent: THREE.Object3D, o: { a: [number, number]; b: [number, number]; width: number; y: number; seed?: number }) {
  const dx = o.b[0] - o.a[0], dz = o.b[1] - o.a[1], len = Math.hypot(dx, dz);
  const sd = o.seed ?? 1, r = (k: number) => kitHash(sd * 77.7 + k);
  const PX = 96; // texels a metre
  const Wc = Math.min(4096, Math.round(o.width * PX)), Hc = Math.min(4096, Math.round(len * PX / 2));
  const { c, g } = makeCanvas(Wc, Hc);
  const blot = (x: number, y: number, rx: number, ry: number, col: string, a: number) => {
    const gr = g.createRadialGradient(x, y, 0, x, y, Math.max(rx, ry));
    gr.addColorStop(0, col.replace('A', String(a)));
    gr.addColorStop(0.7, col.replace('A', String(a * 0.6)));
    gr.addColorStop(1, col.replace('A', '0'));
    g.fillStyle = gr;
    g.beginPath(); g.ellipse(x, y, rx, ry, r(x + y) * 3, 0, Math.PI * 2); g.fill();
  };
  // worn lanes: a broad soft darkening down the walking lines
  for (let k = 0; k < 3; k++) {
    const x = Wc * (0.2 + 0.3 * k + (r(k) - 0.5) * 0.1);
    const gr = g.createLinearGradient(x - Wc * 0.12, 0, x + Wc * 0.12, 0);
    gr.addColorStop(0, 'rgba(40,34,28,0)'); gr.addColorStop(0.5, 'rgba(40,34,28,0.2)'); gr.addColorStop(1, 'rgba(40,34,28,0)');
    g.fillStyle = gr; g.fillRect(x - Wc * 0.12, 0, Wc * 0.24, Hc);
  }
  // spills and oil
  for (let i = 0; i < Hc / 10; i++) blot(r(i) * Wc, r(i + 500) * Hc, 14 + r(i + 900) * 70, 10 + r(i + 1300) * 40, 'rgba(28,22,16,A)', 0.3 + 0.35 * r(i + 1700));
  // broad damp-dark and sun-bleached patches, metres across, so the paving is not one even grey
  for (let i = 0; i < Hc / 60; i++) {
    const pale = r(i + 2100) < 0.4;
    blot(r(i + 2200) * Wc, r(i + 2300) * Hc, 80 + r(i + 2400) * 200, 80 + r(i + 2500) * 260, pale ? 'rgba(235,228,214,A)' : 'rgba(40,34,28,A)', pale ? 0.12 : 0.2);
  }
  // gum: small pale-grey and dark discs
  for (let i = 0; i < Hc * 1.2; i++) {
    const x = r(i + 3000) * Wc, y = r(i + 5000) * Hc, rr = 1.5 + r(i + 7000) * 2.5;
    g.fillStyle = r(i + 8000) < 0.6 ? 'rgba(70,66,62,0.55)' : 'rgba(205,200,190,0.5)';
    g.beginPath(); g.arc(x, y, rr, 0, Math.PI * 2); g.fill();
  }
  // relaid patches: rectangles of fresher, paler pavers with a dark mortar edge
  for (let i = 0; i < Math.max(2, Hc / 300); i++) {
    const x = r(i + 9000) * Wc * 0.8, y = r(i + 9500) * Hc * 0.9, w = 60 + r(i + 9900) * 120, h = 40 + r(i + 9990) * 140;
    g.fillStyle = 'rgba(215,205,190,0.12)'; g.fillRect(x, y, w, h);
    g.strokeStyle = 'rgba(30,26,22,0.35)'; g.lineWidth = 2; g.strokeRect(x, y, w, h);
  }
  const t = tex(c, true, false);
  t.anisotropy = 8;
  const m = new THREE.MeshStandardMaterial({ map: t, transparent: true, depthWrite: false, roughness: 0.9, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  const geo = new THREE.PlaneGeometry(o.width, len);
  geo.rotateX(-Math.PI / 2);
  const mesh = new THREE.Mesh(geo, m);
  mesh.position.set((o.a[0] + o.b[0]) / 2, o.y + 0.003, (o.a[1] + o.b[1]) / 2);
  mesh.rotation.y = Math.atan2(dx, dz);
  mesh.receiveShadow = true;
  mesh.name = 'kitd:groundGrime';
  mesh.renderOrder = 1;
  parent.add(mesh);
  return mesh;
}

/** one ground mark: centre (x, z), size w (across) by l (along yaw), and what it is */
export interface GroundMark {
  x: number;
  z: number;
  w: number;
  l: number;
  yaw: number;
  /** 'stain' oil and food under a stall or bin; 'patch' a relaid concrete repair with a crisp edge; 'drain' a slotted
   *  channel cover; 'kerb' dirt banked against a step or front (dark edge at the -w side); 'cloud' the broad, metres-wide
   *  darkening and bleaching left by years of cleaning in different places */
  kind: 'stain' | 'patch' | 'drain' | 'kerb' | 'cloud';
  /** cloud only: pale (bleached) instead of dark */
  pale?: boolean;
  /** opacity scale (default 1) */
  a?: number;
}

const MARK_CELLS: GroundMark['kind'][] = ['stain', 'patch', 'drain', 'kerb', 'cloud'];
let markAtlas: THREE.Texture | null = null;
/** the marks' atlas: five 256 x 256 cells in a row (colour is white-ish detail; the vertex colour tints it) */
function groundMarkAtlas(): THREE.Texture {
  if (markAtlas) return markAtlas;
  const N = 256, { c, g } = makeCanvas(N * MARK_CELLS.length, N);
  const r = (k: number) => kitHash(k * 1.731 + 0.37);
  g.clearRect(0, 0, c.width, c.height);
  // stain: a cluster of overlapping irregular blots, a darker crisp-edged core where oil soaked in, drip trails
  {
    const x0 = 0;
    for (let i = 0; i < 26; i++) {
      const cx = x0 + N * (0.25 + 0.5 * r(i)), cy = N * (0.22 + 0.56 * r(i + 40)), rr = N * (0.05 + 0.16 * r(i + 80));
      const gr = g.createRadialGradient(cx, cy, 0, cx, cy, rr);
      const a = 0.4 + 0.4 * r(i + 120);
      gr.addColorStop(0, `rgba(255,255,255,${a})`);
      gr.addColorStop(0.75, `rgba(255,255,255,${a * 0.8})`);
      gr.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = gr;
      g.beginPath();
      g.ellipse(cx, cy, rr, rr * (0.5 + 0.5 * r(i + 160)), r(i + 200) * 3, 0, Math.PI * 2);
      g.fill();
    }
    g.fillStyle = 'rgba(255,255,255,0.8)';
    for (let i = 0; i < 7; i++) {
      g.beginPath();
      g.ellipse(x0 + N * (0.35 + 0.3 * r(i + 300)), N * (0.35 + 0.3 * r(i + 330)), N * (0.02 + 0.06 * r(i + 360)), N * (0.015 + 0.04 * r(i + 390)), r(i + 420) * 3, 0, Math.PI * 2);
      g.fill();
    }
    for (let i = 0; i < 1400; i++) {
      g.fillStyle = `rgba(255,255,255,${0.15 * r(i + 500)})`;
      g.fillRect(x0 + N * (0.15 + 0.7 * r(i + 600)), N * (0.15 + 0.7 * r(i + 700)), 1 + 2 * r(i + 800), 1 + 2 * r(i + 900));
    }
  }
  // patch: an opaque field of smoother cast concrete with exposed aggregate speckle and a dark sawn joint around it
  {
    const x0 = N;
    g.fillStyle = 'rgba(236,233,226,0.92)';
    g.fillRect(x0 + 6, 6, N - 12, N - 12);
    for (let i = 0; i < 2600; i++) {
      const v = 150 + Math.floor(105 * r(i + 1000));
      g.fillStyle = `rgba(${v},${v - 3},${v - 8},${0.35 + 0.4 * r(i + 1100)})`;
      g.fillRect(x0 + 8 + (N - 16) * r(i + 1200), 8 + (N - 16) * r(i + 1300), 1 + 2.5 * r(i + 1400), 1 + 2 * r(i + 1500));
    }
    // trowel marks and a few hairline cracks
    g.strokeStyle = 'rgba(120,115,108,0.35)';
    g.lineWidth = 1;
    for (let i = 0; i < 4; i++) {
      g.beginPath();
      let px = x0 + N * r(i + 1600), py = N * r(i + 1700);
      g.moveTo(px, py);
      for (let k = 0; k < 6; k++) { px += (r(i * 9 + k) - 0.5) * 40; py += (r(i * 7 + k + 50) - 0.5) * 40; g.lineTo(Math.max(x0 + 8, Math.min(x0 + N - 8, px)), Math.max(8, Math.min(N - 8, py))); }
      g.stroke();
    }
    g.strokeStyle = 'rgba(40,36,32,0.95)';
    g.lineWidth = 5;
    g.strokeRect(x0 + 6, 6, N - 12, N - 12);
  }
  // drain: a galvanised channel cover, transverse slots between two longitudinal frame bars
  {
    const x0 = N * 2;
    g.fillStyle = 'rgba(150,150,146,0.97)';
    g.fillRect(x0 + 20, 0, N - 40, N);
    g.fillStyle = 'rgba(20,20,20,0.97)';
    for (let y = 6; y < N; y += 16) g.fillRect(x0 + 38, y, N - 76, 8);
    g.fillStyle = 'rgba(95,92,88,0.97)';
    g.fillRect(x0 + 20, 0, 14, N);
    g.fillRect(x0 + N - 34, 0, 14, N);
    g.fillStyle = 'rgba(30,28,26,0.6)';
    g.fillRect(x0 + 14, 0, 6, N);
    g.fillRect(x0 + N - 20, 0, 6, N);
  }
  // kerb: grit and dirt banked against an edge (left side of the cell), fading out over the cell, with streaks
  {
    const x0 = N * 3;
    const gr = g.createLinearGradient(x0, 0, x0 + N, 0);
    gr.addColorStop(0, 'rgba(255,255,255,0.85)');
    gr.addColorStop(0.12, 'rgba(255,255,255,0.55)');
    gr.addColorStop(0.5, 'rgba(255,255,255,0.15)');
    gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr;
    g.fillRect(x0, 0, N, N);
    for (let i = 0; i < 900; i++) {
      const u = Math.pow(r(i + 2000), 2.2);
      g.fillStyle = `rgba(255,255,255,${0.25 * (1 - u)})`;
      g.fillRect(x0 + u * N, N * r(i + 2100), 1 + 3 * r(i + 2200), 1 + 6 * r(i + 2300));
    }
  }
  // cloud: a soft, irregular, metres-wide patch (summed blobs, no hard edge anywhere)
  {
    const x0 = N * 4;
    for (let i = 0; i < 18; i++) {
      const cx = x0 + N * (0.3 + 0.4 * r(i + 3000)), cy = N * (0.3 + 0.4 * r(i + 3100)), rr = N * (0.12 + 0.2 * r(i + 3200));
      const gr = g.createRadialGradient(cx, cy, 0, cx, cy, rr);
      gr.addColorStop(0, 'rgba(255,255,255,0.4)');
      gr.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = gr;
      g.fillRect(x0, 0, N, N);
    }
  }
  markAtlas = tex(c, true, false);
  markAtlas.wrapS = markAtlas.wrapT = THREE.ClampToEdgeWrapping;
  markAtlas.anisotropy = 8;
  return markAtlas;
}

/**
 * Marks on the paving as one transparent mesh a few millimetres over it: stains under the stalls and bins, relaid
 * concrete patches, slotted drain channels, dirt along kerbs and fronts, and broad clouds of darker and bleached
 * paving 10-30 m across (the 2026-01-10 Pagoda St photo varies over 20-40 m where the scanned pavers repeat evenly).
 */
export function addGroundMarks(parent: THREE.Object3D, marks: GroundMark[], y: number): THREE.Mesh | null {
  if (!marks.length) return null;
  const pos: number[] = [], uv: number[] = [], col: number[] = [], idx: number[] = [];
  const nc = MARK_CELLS.length;
  // draw order: clouds first, then kerbs, stains, patches, drains on top
  const order: GroundMark['kind'][] = ['cloud', 'kerb', 'stain', 'patch', 'drain'];
  const sorted = [...marks].sort((a, b) => order.indexOf(a.kind) - order.indexOf(b.kind));
  sorted.forEach((m, i) => {
    const ci = MARK_CELLS.indexOf(m.kind), u0 = (ci + 0.01) / nc, u1 = (ci + 0.99) / nc;
    const ca = Math.cos(m.yaw), sa = Math.sin(m.yaw);
    // local x across (w), local z along (l), turned by yaw about y
    const corner = (lx: number, lz: number) => [m.x + lx * ca + lz * sa, m.z - lx * sa + lz * ca];
    const base = pos.length / 3;
    const lift = 0.004 + 0.0004 * order.indexOf(m.kind);
    for (const [lx, lz, uu, vv] of [[-m.w / 2, -m.l / 2, u0, 0], [m.w / 2, -m.l / 2, u1, 0], [m.w / 2, m.l / 2, u1, 1], [-m.w / 2, m.l / 2, u0, 1]] as const) {
      const [x, z] = corner(lx, lz);
      pos.push(x, y + lift, z);
      uv.push(uu, m.kind === 'drain' ? vv * Math.max(1, Math.round(m.l / 0.5)) : vv);
    }
    const a = m.a ?? 1;
    const k = kitHash(i * 3.7 + m.x);
    let c: [number, number, number, number];
    switch (m.kind) {
      case 'stain': c = [0.11 + 0.05 * k, 0.09 + 0.04 * k, 0.07 + 0.03 * k, 0.9]; break;
      case 'patch': c = k < 0.5 ? [0.2 + 0.05 * k, 0.195 + 0.05 * k, 0.185 + 0.045 * k, 0.9] : [0.36 + 0.06 * k, 0.35 + 0.06 * k, 0.335 + 0.055 * k, 0.85]; break; // older darker or fresher paler than the pavers
      case 'drain': c = [1, 1, 1, 1]; break;
      case 'kerb': c = [0.16, 0.14, 0.12, 0.9]; break;
      default: c = m.pale ? [0.95, 0.93, 0.89, 0.5] : [0.12, 0.1, 0.085, 0.8];
    }
    for (let q = 0; q < 4; q++) col.push(c[0], c[1], c[2], c[3] * a);
    idx.push(base, base + 2, base + 1, base, base + 3, base + 2);
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 4));
  g.setIndex(idx);
  g.computeVertexNormals();
  // the slotted drain cell repeats along its length: wrap v only for it (the atlas is one row, so v can repeat)
  const t = groundMarkAtlas();
  t.wrapT = THREE.RepeatWrapping;
  const m = new THREE.MeshStandardMaterial({ map: t, vertexColors: true, transparent: true, depthWrite: false, roughness: 0.92, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 });
  const mesh = new THREE.Mesh(g, m);
  mesh.name = 'kitd:groundMarks';
  mesh.receiveShadow = true;
  mesh.renderOrder = 2;
  parent.add(mesh);
  return mesh;
}

// ------------------------------------------------------------------ a street-wide pass

type Road = { p: [number, number][]; w: number; k: string; n?: string };
/**
 * The overhead and wall clutter along every heritage mall (Pagoda, Trengganu, Smith, Temple, Sago): service cables
 * strung across from facade to facade, aircon units and CCTV at first-floor level, aerials on the roofs and drain
 * grates down the paving. Facades are found from the building footprints (inside(x, z) = in a building).
 * skip(x, z): stretches a street's own photo dressing already covers.
 */
export function dressStreetDetail(scene: THREE.Scene, roads: Road[], inside: (x: number, z: number, m: number) => boolean, skip: (x: number, z: number) => boolean, opts: { low?: boolean } = {}) {
  const root = new THREE.Group();
  root.name = 'kitd:streets';
  const b = new KitBatch('streets');
  let i = 0;
  for (const r of roads) {
    if (r.k !== 'pedestrian' || !r.n || !/Pagoda|Trengganu|Smith|Temple|Sago/.test(r.n)) continue;
    for (let si = 0; si + 1 < r.p.length; si++) {
      const [ax, az] = r.p[si], [bx, bz] = r.p[si + 1];
      const len = Math.hypot(bx - ax, bz - az);
      if (len < 4) continue;
      const fx = (bx - ax) / len, fz = (bz - az) / len, lx = -fz, lz = fx;
      for (let s = 3; s < len - 2; s += 3) {
        i++;
        const cx = ax + fx * s, cz = az + fz * s;
        if (skip(cx, cz)) continue;
        // the facade either side: first footprint hit outwards from the centreline
        const edge = (sgn: number) => {
          for (let d = 2; d < 16; d += 0.25) if (inside(cx + lx * d * sgn, cz + lz * d * sgn, 0)) return d;
          return 0;
        };
        const dl = edge(1), dr = edge(-1);
        const h = kitHash(i * 1.37);
        // a cable across every 9 m or so, at first- or second-floor level
        if (dl && dr && i % 3 === 0 && !opts.low) {
          const y = 6.2 + 2.6 * kitHash(i * 3.3);
          addLanternString(root, { a: [cx + lx * (dl - 0.05), y, cz + lz * (dl - 0.05)], b: [cx - lx * (dr - 0.05) + fx * (h - 0.5) * 2, y - 0.4 + 0.8 * h, cz - lz * (dr - 0.05) + fz * (h - 0.5) * 2], sag: 0.25 + 0.5 * h, kind: 'bare' });
        }
        for (const [d, sg] of [[dl, 1], [dr, -1]] as const) {
          if (!d) continue;
          const wx = cx + lx * d * sg, wz = cz + lz * d * sg, yaw = Math.atan2(-lx * sg, -lz * sg);
          const k = kitHash(i * 7.1 + sg);
          if (k < 0.22) addCctvLike(b, wx, wz, yaw, k, i);
          else if (k < 0.5) addAirconOnWall(b, wx, wz, yaw, k, i);
          if (kitHash(i * 2.3 + sg) < 0.12 && !opts.low) addRoofAerial(b, { x: wx - lx * sg * 4, y: 9.6 + 1.5 * kitHash(i), z: wz - lz * sg * 4, yaw: kitHash(i) * 6, seed: i });
        }
        if (i % 5 === 0) addDrainGrate(b, { x: cx, y: 0.1, z: cz, yaw: Math.atan2(fx, fz), w: 0.45, l: 0.9 });
      }
    }
  }
  b.flush(root);
  scene.add(root);
  return root;
}
function addCctvLike(b: KitBatch, x: number, z: number, yaw: number, k: number, i: number) {
  addCctv(b, { x: x + Math.sin(yaw) * 0.02, y: 3.0 + 0.6 * kitHash(i * 9.9), z: z + Math.cos(yaw) * 0.02, yaw, kind: k < 0.1 ? 'bullet' : 'dome' });
}
/** a compact split-unit condenser on two brackets (batch version of chinatownKit's addAirconUnit, for streets) */
function addAirconOnWall(b: KitBatch, x: number, z: number, yaw: number, k: number, i: number) {
  const L: [MatKey, THREE.BufferGeometry][] = [];
  L.push(['white', part(box(0.8, 0.55, 0.28, 0, 0, 0.2), '#dedbd2', 0.08, i)]);
  L.push(['dark', part(cyl(0.2, 0.2, 0.01, 'z', 0.12, 0, 0.345, 18), '#3b3b39')]);
  for (let g = -3; g <= 3; g++) L.push(['white', part(box(0.012, 0.4, 0.012, 0.12 + g * 0.05, 0, 0.35), '#bcb9b1')]);
  for (const sx of [-0.3, 0.3]) L.push(['steel', part(box(0.035, 0.035, 0.36, sx, -0.29, 0.18), '#5a5550')]);
  L.push(['steel', part(cyl(0.012, 0.012, 1.4, 'y', -0.42, -0.6, 0.06, 5), '#d8d6cf')]);
  b.put(L, x + Math.sin(yaw) * 0.02, 5.2 + 2.8 * kitHash(i * 4.4 + k), z + Math.cos(yaw) * 0.02, yaw);
}

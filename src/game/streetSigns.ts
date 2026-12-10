import { drawCjkFit } from './signs/cjk';
import { CJK_SANS } from './signs/cjk';
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

/**
 * Street-level signage in the Chinatown conservation streets, matched to dated photos (accuracy AUDIT #13, #15):
 *
 * - Vertical blade signboards on the upper floors of Pagoda St and Smith St, about one per 2-3 units: white or
 *   blue boards with red or gold characters, some lit (Commons, Pagoda Street 2019 4505 / 4515).
 * - Round signs hung under the five-foot-way beam, facing along the street (same photos).
 * - A-frame menu boards at the edge of the five-foot way (same photos).
 * - White wall-mounted street name plates at the street corners of Pagoda, Temple, Trengganu, Smith and Sago St
 *   (black "PAGODA ST" over the Chinese name, a lattice panel and a Chinatown logo tile), with a gold NHB
 *   interpretive plaque under one plate per street (Commons, Pagoda Street name board 2023-11-09).
 *
 * The Chinese names come from public/data/open/street_names_zh.json (OSM name:zh), never hardcoded here, so data
 * fixes flow through. Shop texts are generic trade names, not real businesses.
 */

export interface StreetSignOpts {
  scene: THREE.Scene;
  roads: { p: [number, number][]; n?: string }[];
  /** true inside a building footprint (the facade / colonnade line) */
  insideSolid: (x: number, z: number) => boolean;
  /** English street name -> Chinese name */
  zh: Map<string, string>;
}

const BLADE_STREETS = ['Pagoda Street', 'Smith Street'];
const PLATE_STREETS = ['Pagoda Street', 'Temple Street', 'Trengganu Street', 'Smith Street', 'Sago Street'];
/** "PAGODA ST": the plates abbreviate Street */
const plateEn = (n: string) => n.replace(/ Street$/, ' St').replace(/ Road$/, ' Rd').toUpperCase();

/** generic trades seen on the vertical boards: massage, tea, medical hall, goldsmith, hotel, restaurant, tailor */
const BLADE_TEXT = ['中华指压推拿', '茶艺馆', '药材行', '金饰店', '旅店', '海鲜饭店', '裁缝店', '土产公司', '钟表行', '书画'];
const ROUND_TEXT = ['茶', '药', '当', '酒', '金', '饭', '面', '画'];

let seed = 11;
const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;

const signMats: THREE.MeshStandardMaterial[] = [];
/** Lit signboards glow softly at night (lightboxes); unlit by day. */
export function setStreetSignsNight(night: boolean) {
  for (const m of signMats) m.emissiveIntensity = night ? m.userData.nightE ?? 0 : 0;
}

function canvasTex(w: number, h: number, draw: (g: CanvasRenderingContext2D) => void) {
  const cv = document.createElement('canvas');
  cv.width = w;
  cv.height = h;
  draw(cv.getContext('2d')!);
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  t.generateMipmaps = true;
  return t;
}

const CJK = `${CJK_SANS}`;

/** one atlas column per distinct blade (board look and text), however many blades share it: a column per blade made
 *  the strip wider than the GPU's largest texture, so it was scaled down and the characters broke up */
function bladeAtlas(n: number) {
  const CW = 128, CH = 512;
  const looks: { bg: string; ink: string; rim: string; lit: boolean }[] = [];
  const texts: string[] = [];
  const cellOf: number[] = [];
  const keys = new Map<string, number>();
  for (let i = 0; i < n; i++) {
    const r = rnd();
    const L = r < 0.45 ? { bg: '#f3f1ea', ink: '#b3121b', rim: '#b3121b', lit: rnd() < 0.5 } : r < 0.75 ? { bg: '#1f3f8a', ink: '#f2f0e8', rim: '#c9a43a', lit: rnd() < 0.5 } : r < 0.9 ? { bg: '#a3161c', ink: '#e8c25a', rim: '#e8c25a', lit: false } : { bg: '#f3f1ea', ink: '#14223f', rim: '#14223f', lit: true };
    const t = BLADE_TEXT[Math.floor(rnd() * BLADE_TEXT.length)];
    const k = L.bg + L.ink + L.lit + t;
    let c = keys.get(k);
    if (c === undefined) {
      keys.set(k, (c = looks.length));
      looks.push(L);
      texts.push(t);
    }
    cellOf.push(c);
  }
  const m = looks.length;
  const tex = canvasTex(CW * m, CH, (g) => {
    for (let i = 0; i < m; i++) {
      const x0 = i * CW, L = looks[i], t = texts[i];
      g.fillStyle = L.bg;
      g.fillRect(x0, 0, CW, CH);
      g.strokeStyle = L.rim;
      g.lineWidth = 6;
      g.strokeRect(x0 + 8, 8, CW - 16, CH - 16);
      // the characters top to bottom in Noto Sans SC Black (signs/cjk.ts), as large as the board allows
      drawCjkFit(g, t, x0 + 14, 22, CW - 28, CH - 90, { vertical: true, fill: L.ink, maxPx: 92, gap: 0.1 });
      // unit number at the foot, as on the real boards ("71A")
      g.fillStyle = L.ink;
      g.font = `bold 26px Helvetica, Arial, sans-serif`;
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.fillText(`${20 + ((i * 37) % 60)}${i % 3 === 0 ? 'A' : ''}`, x0 + CW / 2, CH - 34);
    }
  });
  return { tex, looks, CW, CH, n: m, cellOf };
}

function roundAtlas() {
  const N = 128;
  const tex = canvasTex(N * ROUND_TEXT.length, N, (g) => {
    ROUND_TEXT.forEach((c, i) => {
      const cx = i * N + N / 2;
      g.fillStyle = '#7a1414';
      g.beginPath();
      g.arc(cx, N / 2, N / 2 - 1, 0, Math.PI * 2);
      g.fill();
      g.fillStyle = i % 3 === 0 ? '#14223f' : '#f1ead8';
      g.beginPath();
      g.arc(cx, N / 2, N * 0.4, 0, Math.PI * 2);
      g.fill();
      g.fillStyle = i % 3 === 0 ? '#e8c25a' : '#a3161c';
      g.font = `bold ${N * 0.5}px ${CJK}`;
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.fillText(c, cx, N / 2 + 3);
    });
  });
  return tex;
}

/** chalkboard / printed menu A-frames */
function aframeAtlas() {
  const W = 128, H = 192, K = 4;
  return canvasTex(W * K, H, (g) => {
    for (let i = 0; i < K; i++) {
      const x0 = i * W;
      g.fillStyle = '#3a2a1c';
      g.fillRect(x0, 0, W, H);
      const board = i % 2 === 0 ? '#1d2320' : '#f2efe6';
      g.fillStyle = board;
      g.fillRect(x0 + 8, 8, W - 16, H - 16);
      const ink = i % 2 === 0 ? '#e9e6dc' : '#b3121b';
      g.fillStyle = ink;
      g.font = `bold 22px ${CJK}`;
      g.textAlign = 'center';
      g.fillText(['今日特价', 'MENU', '推荐', 'SET $8'][i], x0 + W / 2, 40);
      // menu lines (printed, not legible at street distance)
      g.globalAlpha = 0.75;
      for (let r = 0; r < 6; r++) g.fillRect(x0 + 20, 62 + r * 18, 50 + ((r * 37 + i * 13) % 40), 5);
      g.globalAlpha = 1;
      if (i % 2 === 1) {
        g.fillStyle = '#d9a43a';
        g.fillRect(x0 + 20, H - 46, W - 40, 26);
      }
    }
  });
}

function plateTexture(en: string, cn: string | null) {
  const W = 512, H = 200;
  return canvasTex(W, H, (g) => {
    g.fillStyle = '#f4f3ee';
    g.fillRect(0, 0, W, H);
    g.strokeStyle = '#1a1a1a';
    g.lineWidth = 4;
    g.strokeRect(4, 4, W - 8, H - 8);
    // lattice panel and the red/black Chinatown logo tile on the left
    g.fillStyle = '#2a1d18';
    g.fillRect(14, 14, 92, H - 28);
    g.strokeStyle = '#8a6a3a';
    g.lineWidth = 3;
    for (let k = 1; k < 6; k++) {
      g.beginPath(); g.moveTo(14 + (92 * k) / 6, 14); g.lineTo(14 + (92 * k) / 6, H - 14); g.stroke();
      g.beginPath(); g.moveTo(14, 14 + ((H - 28) * k) / 6); g.lineTo(106, 14 + ((H - 28) * k) / 6); g.stroke();
    }
    g.fillStyle = '#b3121b';
    g.fillRect(36, H / 2 - 24, 48, 48);
    g.fillStyle = '#111';
    g.fillRect(48, H / 2 - 12, 24, 24);
    g.fillStyle = '#111';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    const cx = 106 + (W - 106) / 2;
    g.font = `bold ${en.length > 12 ? 40 : 48}px Helvetica, Arial, sans-serif`;
    g.fillText(en, cx, cn ? 66 : H / 2);
    if (cn) {
      g.font = `bold 56px ${CJK}`;
      g.fillText(cn, cx, 140);
    }
  });
}

function plaqueTexture(en: string, cn: string | null) {
  const W = 256, H = 340;
  return canvasTex(W, H, (g) => {
    const gr = g.createLinearGradient(0, 0, W, H);
    gr.addColorStop(0, '#c9a24a');
    gr.addColorStop(0.5, '#e2c272');
    gr.addColorStop(1, '#a9822f');
    g.fillStyle = gr;
    g.fillRect(0, 0, W, H);
    g.strokeStyle = '#6e5320';
    g.lineWidth = 6;
    g.strokeRect(8, 8, W - 16, H - 16);
    g.fillStyle = '#3b2a10';
    g.textAlign = 'center';
    g.font = `bold 22px Georgia, serif`;
    g.fillText(en.toUpperCase(), W / 2, 44);
    if (cn) {
      g.font = `bold 24px ${CJK}`;
      g.fillText(cn, W / 2, 76);
    }
    // body text lines: an interpretive panel, read up close in real life; not legible here
    g.globalAlpha = 0.7;
    for (let r = 0; r < 12; r++) g.fillRect(24, 100 + r * 17, W - 48 - ((r * 29) % 50), 4);
    g.globalAlpha = 1;
  });
}

const stdMat = (o: THREE.MeshStandardMaterialParameters, nightE = 0) => {
  const m = new THREE.MeshStandardMaterial(o);
  m.userData.nightE = nightE;
  signMats.push(m);
  return m;
};

/**
 * The drawn street walls at sign height, for fitting the signs' brackets onto them: the footprint outlines
 * (insideSolid) are where a building collides at ground level (behind the five-foot way, or a column), not where
 * its upper front stands, so a bracket set out from the outline could end in the air. Gathers the triangles of
 * the solid building meshes already in the scene that lie inside [x0,z0]-[x1,z1] between heights y0 and y1, in
 * 1 m columns, and returns a horizontal ray cast: the distance from (x,y,z) along (dx,dz) to the first wall
 * within `far`, or null.
 */
function wallCaster(scene: THREE.Scene, x0: number, z0: number, x1: number, z1: number, y0: number, y1: number) {
  const cells = new Map<number, number[]>();
  const tris: number[] = [];
  const triMesh: number[] = [];
  const key = (i: number, k: number) => (i + 32768) * 65536 + (k + 32768);
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
  // (the skyline massing only stands in for the map tiles when they are off; the sky is not a wall; the
  // kiosks down the middle of Pagoda St are not the street's walls)
  const skip = /^streetSigns$|^streetLanterns$|lantern|wire|people|crowd|npc|(?<!s)tree|leaves|foliage|vehicle|taxi|^bus|skyline|sky|kiosk/i;
  scene.updateMatrixWorld(true);
  // pieces of drawn geometry: a whole mesh, one instance of an instanced mesh, one instance of a batched mesh
  // (the hero fronts are batched) with its own index or vertex range
  const meshes: THREE.Mesh[] = [];
  const pieces: { mi: number; M: THREE.Matrix4; start: number; count: number }[] = [];
  const inBox = (bb: THREE.Box3) => !(bb.max.x < x0 || bb.min.x > x1 || bb.max.z < z0 || bb.min.z > z1 || bb.max.y < y0 || bb.min.y > y1);
  const tmp = new THREE.Matrix4(), box = new THREE.Box3();
  scene.traverse((m) => {
    const me = m as THREE.Mesh;
    if (!me.isMesh || (me as THREE.SkinnedMesh).isSkinnedMesh || !me.geometry?.attributes?.position) return;
    for (let q: THREE.Object3D | null = me; q; q = q.parent) if (!q.visible || skip.test(q.name)) return;
    const mt = me.material as THREE.Material | THREE.Material[];
    if ((Array.isArray(mt) ? mt : [mt]).every((x) => x.transparent)) return;
    const g = me.geometry;
    // (the hero street's fine levels keep no page copy of their vertices once drawn: nothing to read; its far
    // level, in the batches below, stands on the same wall lines and is read in their place)
    const pa = g.attributes.position;
    if (pa.array.length < pa.count * pa.itemSize) return;
    if (!g.boundingBox) g.computeBoundingBox();
    const mi = meshes.length;
    const whole = g.index ? g.index.count : g.attributes.position.count;
    const im = me as unknown as THREE.InstancedMesh, bm = me as unknown as THREE.BatchedMesh;
    if (im.isInstancedMesh) {
      for (let i = 0; i < im.count; i++) {
        im.getMatrixAt(i, tmp);
        const M = tmp.clone().premultiply(me.matrixWorld);
        if (inBox(box.copy(g.boundingBox!).applyMatrix4(M))) pieces.push({ mi, M, start: 0, count: whole });
      }
    } else if (bm.isBatchedMesh) {
      const n = (bm as unknown as { _instanceInfo?: unknown[] })._instanceInfo?.length ?? bm.instanceCount ?? 0;
      let heroStreet = false;
      for (let q: THREE.Object3D | null = me; q; q = q.parent) if (q.name === 'hero:street') heroStreet = true;
      for (let i = 0; i < n; i++) {
        try {
          // (a hero front's instance, hidden or not: it is hidden while a finer level of the same front stands in
          // its place, on the same wall lines)
          if (!heroStreet && !bm.getVisibleAt(i)) continue;
          const gid = bm.getGeometryIdAt(i);
          const rg = bm.getGeometryRangeAt(gid) as unknown as { indexStart: number; indexCount: number; vertexStart: number; vertexCount: number; start?: number; count?: number };
          bm.getMatrixAt(i, tmp);
          const M = tmp.clone().premultiply(me.matrixWorld);
          const bb = bm.getBoundingBoxAt(gid, box);
          if (bb && !inBox(bb.applyMatrix4(M))) continue;
          pieces.push({ mi, M, start: g.index ? rg.indexStart ?? rg.start ?? 0 : rg.vertexStart ?? rg.start ?? 0, count: g.index ? rg.indexCount ?? rg.count ?? 0 : rg.vertexCount ?? rg.count ?? 0 });
        } catch {
          continue;
        }
      }
    } else {
      if (!inBox(box.copy(g.boundingBox!).applyMatrix4(me.matrixWorld))) return;
      pieces.push({ mi, M: me.matrixWorld, start: 0, count: whole });
    }
    meshes.push(me);
  });
  for (const { mi, M, start, count } of pieces) {
    const me = meshes[mi];
    const pos = me.geometry.attributes.position, idx = me.geometry.index;
    for (let t = start; t + 2 < start + count; t += 3) {
      a.fromBufferAttribute(pos, idx ? idx.getX(t) : t).applyMatrix4(M);
      b.fromBufferAttribute(pos, idx ? idx.getX(t + 1) : t + 1).applyMatrix4(M);
      c.fromBufferAttribute(pos, idx ? idx.getX(t + 2) : t + 2).applyMatrix4(M);
      if (Math.max(a.y, b.y, c.y) < y0 || Math.min(a.y, b.y, c.y) > y1) continue;
      const lx = Math.min(a.x, b.x, c.x), hx = Math.max(a.x, b.x, c.x), lz = Math.min(a.z, b.z, c.z), hz = Math.max(a.z, b.z, c.z);
      if (hx < x0 || lx > x1 || hz < z0 || lz > z1) continue;
      const id = tris.length;
      tris.push(a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z);
      triMesh.push(mi);
      for (let i = Math.floor(lx); i <= Math.floor(hx); i++) for (let k = Math.floor(lz); k <= Math.floor(hz); k++) {
        const kk = key(i, k);
        let l = cells.get(kk);
        if (!l) cells.set(kk, (l = []));
        l.push(id);
      }
    }
  }
  let last: THREE.Mesh | null = null;
  const fn = (x: number, y: number, z: number, dx: number, dz: number, far: number): number | null => {
    let best = Infinity;
    last = null;
    const seen = new Set<number>();
    for (let s = 0; s <= far + 1; s += 0.5) {
      const l = cells.get(key(Math.floor(x + dx * s), Math.floor(z + dz * s)));
      if (!l) continue;
      for (const id of l) {
        if (seen.has(id)) continue;
        seen.add(id);
        // Moller-Trumbore, the ray (dx, 0, dz)
        const ax = tris[id], ay = tris[id + 1], az = tris[id + 2];
        const e1x = tris[id + 3] - ax, e1y = tris[id + 4] - ay, e1z = tris[id + 5] - az;
        const e2x = tris[id + 6] - ax, e2y = tris[id + 7] - ay, e2z = tris[id + 8] - az;
        const px = -e2y * dz, py = dz * e2x - dx * e2z, pz = dx * e2y;
        const det = e1x * px + e1y * py + e1z * pz;
        if (Math.abs(det) < 1e-9) continue;
        const tx = x - ax, ty = y - ay, tz = z - az;
        const u = (tx * px + ty * py + tz * pz) / det;
        if (u < 0 || u > 1) continue;
        const qx = ty * e1z - tz * e1y, qy = tz * e1x - tx * e1z, qz = tx * e1y - ty * e1x;
        const v = (dx * qx + dz * qz) / det;
        if (v < 0 || u + v > 1) continue;
        const d = (e2x * qx + e2y * qy + e2z * qz) / det;
        if (d > 0 && d < best) { best = d; last = meshes[triMesh[id / 9]]; }
      }
    }
    return best <= far ? best : null;
  };
  /** the mesh the last cast met (for the gate's report) */
  const hitName = () => { const n: string[] = []; for (let q: THREE.Object3D | null = last; q && n.length < 3; q = q.parent) n.push(q.name || q.type); return n.join(' < '); };
  return Object.assign(fn, { tris: tris.length / 9, hitName });
}

export function buildStreetSigns(o: StreetSignOpts) {
  seed = 11;
  signMats.length = 0;
  const group = new THREE.Group();
  group.name = 'streetSigns';
  const up = new THREE.Vector3(0, 1, 0);

  /** distance from the centre line to the facade on one side, or null. Only a building counts: solid for 6 m
   *  and more behind the face. insideSolid also holds the street's own furniture (the Pagoda St kiosks, planter
   *  beds), and a sign "fixed" to the face of a 2.4 m kiosk hung in mid-air over the street once the kiosk was
   *  gone or shorter than the sign (owner, v04 camera). */
  const reach = (cx: number, cz: number, nx: number, nz: number, max = 18) => {
    const solid = (d: number) => o.insideSolid(cx + nx * d, cz + nz * d);
    for (let d = 1.5; d <= max; d += 0.2) if (solid(d) && solid(d + 3.5) && solid(d + 6)) return d - 0.1;
    return null;
  };

  // ---- blade signs, round signs, A-frames ------------------------------------------------------
  interface Spot { x: number; z: number; nx: number; nz: number; ux: number; uz: number }
  const spots: Spot[] = [];
  for (const road of o.roads) {
    if (!road.n || !BLADE_STREETS.includes(road.n)) continue;
    const p = road.p;
    let carry = 2.5;
    for (let i = 0; i + 1 < p.length; i++) {
      const [ax, az] = p[i], [bx, bz] = p[i + 1];
      const L = Math.hypot(bx - ax, bz - az);
      if (L < 0.5) continue;
      const ux = (bx - ax) / L, uz = (bz - az) / L;
      let s = carry;
      for (; s < L; s += 5.2) {
        const cx = ax + ux * s, cz = az + uz * s;
        if (o.insideSolid(cx, cz)) continue;
        for (const sg of [-1, 1]) {
          const nx = -uz * sg, nz = ux * sg;
          const d = reach(cx, cz, nx, nz);
          if (d === null) continue;
          // facade point; the normal points back out to the street
          spots.push({ x: cx + nx * d, z: cz + nz * d, nx: -nx, nz: -nz, ux, uz });
        }
      }
      carry = s - L;
    }
  }

  // the drawn walls at sign height, to fit each blade's brackets onto (see wallCaster). Some fronts (the hero
  // units, the rebuilt blocks) are put up after this layer, so the fit is redone a few times while they arrive.
  let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity;
  for (const s of spots) { x0 = Math.min(x0, s.x); x1 = Math.max(x1, s.x); z0 = Math.min(z0, s.z); z1 = Math.max(z1, s.z); }
  const caster = () => wallCaster(o.scene, x0 - 8, z0 - 8, x1 + 8, z1 + 8, 2.9, 7.6);
  const fit = { fitted: 0, tries: 0, wallTris: 0, log: [] as { at: number[]; top: number | null; bot: number | null; hit: string }[] };

  interface Blade { m: THREE.Matrix4; cell: number; s: Spot; y: number; h: number; q: THREE.Quaternion; qb: THREE.Quaternion; off?: boolean }
  const blades: Blade[] = [];
  const rounds: { m: THREE.Matrix4; cell: number; s: Spot; q: THREE.Quaternion; qr: THREE.Quaternion; off?: boolean }[] = [];
  const frames: { m: THREE.Matrix4; cell: number }[] = [];
  for (const s0 of spots) {
    const s = s0;
    const yaw = Math.atan2(s.nx, s.nz); // +z faces out from the facade
    const q = new THREE.Quaternion().setFromAxisAngle(up, yaw);
    // blade sign: board perpendicular to the wall, on the upper floors, one per 2-3 units
    if (rnd() < 0.4) {
      const h = 2.2 + rnd() * 1.2;
      const y = 4.3 + h / 2 + rnd() * 0.8;
      // the board plane contains the facade normal: rotate 90 degrees so its face looks along the street
      const qb = q.clone().multiply(new THREE.Quaternion().setFromAxisAngle(up, Math.PI / 2));
      blades.push({ m: new THREE.Matrix4(), cell: blades.length, s: s0, y, h, q, qb });
    }
    // round sign hung from a bracket under the five-foot-way beam (its bracket and place on the drawn wall are
    // set by placeSigns, below, like the blades')
    if (rnd() < 0.22) {
      const qr = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), new THREE.Vector3(s.ux, 0, s.uz));
      rounds.push({ m: new THREE.Matrix4(), cell: Math.floor(rnd() * ROUND_TEXT.length), s: s0, q, qr });
    }
    // A-frame menu board at the edge of the five-foot way
    if (rnd() < 0.3) {
      const pos = new THREE.Vector3(s.x + s.nx * (0.55 + rnd() * 0.3), 0, s.z + s.nz * (0.55 + rnd() * 0.3));
      // boards face along the street, to people walking past (Commons, Pagoda St 2019 4505), give or take
      const qa = new THREE.Quaternion().setFromAxisAngle(up, Math.atan2(s.ux, s.uz) + (rnd() - 0.5) * 0.35);
      frames.push({ m: new THREE.Matrix4().compose(pos, qa, new THREE.Vector3(1, 1, 1)), cell: Math.floor(rnd() * 4) });
    }
  }

  const placed: { im: THREE.InstancedMesh; list: { m: THREE.Matrix4 }[] }[] = [];
  const cellMesh = (name: string, geo: THREE.BufferGeometry, mat: THREE.Material, list: { m: THREE.Matrix4; cell: number }[], cells: number) => {
    if (!list.length) return null;
    const g = geo.clone();
    const off = new Float32Array(list.length);
    list.forEach((l, i) => (off[i] = l.cell / cells));
    g.setAttribute('aCell', new THREE.InstancedBufferAttribute(off, 1));
    const im = new THREE.InstancedMesh(g, mat, list.length);
    list.forEach((l, i) => im.setMatrixAt(i, l.m));
    im.name = name;
    // solid boards and boxes: they throw the short, hard midday shadows the photographs show under every sign
    im.castShadow = true;
    im.receiveShadow = true;
    group.add(im);
    return im;
  };
  /** shift a material's map uv into its atlas cell (horizontal strip atlases) */
  const cellUv = (m: THREE.MeshStandardMaterial, cells: number) => {
    m.onBeforeCompile = (sh) => {
      sh.vertexShader = sh.vertexShader
        .replace('#include <common>', '#include <common>\nattribute float aCell;')
        .replace(
          '#include <uv_vertex>',
          `#include <uv_vertex>\n#ifdef USE_MAP\nvMapUv.x = vMapUv.x / ${cells.toFixed(1)} + aCell;\n#endif\n#ifdef USE_EMISSIVEMAP\nvEmissiveMapUv.x = vEmissiveMapUv.x / ${cells.toFixed(1)} + aCell;\n#endif`
        );
    };
    m.customProgramCacheKey = () => 'zbCell' + cells;
  };

  if (blades.length) {
    const at = bladeAtlas(blades.length);
    for (const b of blades) b.cell = at.cellOf[b.cell];
    // board: a dark 7 cm core with the art on both faces (the back face turned round so its text reads right)
    const core = new THREE.BoxGeometry(1, 1, 0.07);
    const front = new THREE.PlaneGeometry(1, 1);
    front.translate(0, 0, 0.036);
    const back = new THREE.PlaneGeometry(1, 1);
    back.translate(0, 0, 0.036);
    back.rotateY(Math.PI);
    const faces = mergeGeometries([front, back])!;
    const edge = new THREE.MeshStandardMaterial({ color: '#2b2b2b', roughness: 0.6, metalness: 0.4 });
    const track = (im: THREE.InstancedMesh | null, list: Blade[]) => { if (im) placed.push({ im, list }); };
    // (placed on the walls by placeSigns, below, before the first frame and again as the fronts arrive)
    track(cellMesh('bladeSignCores', core, edge, blades, at.n), blades);
    // lightbox boards glow at night; painted boards stay dark
    const lit = blades.filter((b) => at.looks[b.cell].lit), dark = blades.filter((b) => !at.looks[b.cell].lit);
    const face = stdMat({ map: at.tex, emissiveMap: at.tex, emissive: '#ffffff', emissiveIntensity: 0, roughness: 0.5 }, 0.32);
    cellUv(face, at.n);
    track(cellMesh('bladeSignsLit', faces, face, lit, at.n), lit);
    const faceDark = stdMat({ map: at.tex, roughness: 0.55 }, 0);
    cellUv(faceDark, at.n);
    track(cellMesh('bladeSigns', faces, faceDark, dark, at.n), dark);
  }
  if (rounds.length) {
    const tex = roundAtlas();
    const m = stdMat({ map: tex, emissiveMap: tex, emissive: '#ffffff', emissiveIntensity: 0, roughness: 0.5 }, 0.18);
    cellUv(m, ROUND_TEXT.length);
    // a 6 cm deep round box: rolled steel rim, art on both faces (the back turned so it reads right)
    const rim = new THREE.CylinderGeometry(0.5, 0.5, 0.06, 32, 1, true);
    rim.rotateX(Math.PI / 2);
    const fr = new THREE.CircleGeometry(0.5, 32);
    fr.translate(0, 0, 0.03);
    const bk = new THREE.CircleGeometry(0.5, 32);
    bk.translate(0, 0, 0.03);
    bk.rotateY(Math.PI);
    const fm = cellMesh('roundSigns', mergeGeometries([fr, bk])!, m, rounds, ROUND_TEXT.length);
    const rm = cellMesh('roundSignRims', rim, new THREE.MeshStandardMaterial({ color: '#5a1010', roughness: 0.45, metalness: 0.5 }), rounds, ROUND_TEXT.length);
    for (const im of [fm, rm]) if (im) placed.push({ im, list: rounds });
  }
  if (frames.length) {
    const tex = aframeAtlas();
    const m = stdMat({ map: tex, roughness: 0.8 }, 0);
    cellUv(m, 4);
    // sandwich board: two 64 x 100 cm timber-framed boards hinged at the top, splayed 0.2 rad, on legs.
    // Art panels sit 1 cm proud of each board's outer face.
    const art: THREE.BufferGeometry[] = [];
    const wood: THREE.BufferGeometry[] = [];
    for (const sg of [1, -1]) {
      const tilt = (g: THREE.BufferGeometry) => {
        g.translate(0, 0.52, 0);
        g.rotateX(-0.2 * sg);
        g.translate(0, 0.0, 0.11 * sg);
        if (sg < 0) g.rotateY(Math.PI);
        return g;
      };
      const pnl = new THREE.PlaneGeometry(0.54, 0.82);
      pnl.translate(0, 0.02, 0.016);
      art.push(sg > 0 ? tilt(pnl) : tilt(pnl).rotateY(0));
      // frame: stiles, rails and a backing board
      const parts = [
        new THREE.BoxGeometry(0.04, 1.04, 0.03).translate(-0.3, 0, 0),
        new THREE.BoxGeometry(0.04, 1.04, 0.03).translate(0.3, 0, 0),
        new THREE.BoxGeometry(0.56, 0.05, 0.03).translate(0, 0.46, 0),
        new THREE.BoxGeometry(0.56, 0.06, 0.03).translate(0, -0.42, 0),
        new THREE.BoxGeometry(0.56, 0.86, 0.012).translate(0, 0.02, -0.004),
      ];
      for (const q of parts) wood.push(tilt(q.index ? q.toNonIndexed() : q));
    }
    const sideFix = (gs: THREE.BufferGeometry[]) => mergeGeometries(gs.map((g) => (g.index ? g.toNonIndexed() : g)))!;
    cellMesh('aFrames', sideFix(art), m, frames, 4);
    cellMesh('aFrameWood', sideFix(wood), new THREE.MeshStandardMaterial({ color: '#4a3424', roughness: 0.75 }), frames, 4);
  }
  // ---- blade signs onto the drawn walls -------------------------------------------------------------
  const bladeBrackets = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshStandardMaterial({ color: '#1e1e1e', roughness: 0.6, metalness: 0.5 }));
  bladeBrackets.name = 'bladeBrackets';
  bladeBrackets.castShadow = true;
  if (blades.length || rounds.length) group.add(bladeBrackets);
  /** a round sign's wall bracket at the drawn wall `w` m out of the outline's facade point: a 4 cm square bar out
   * from the wall with a diagonal strut and a wall plate, and two short drop rods to the sign's rim */
  const roundBracket = (r: (typeof rounds)[number], w: number, out: THREE.BufferGeometry[]) => {
    const s = r.s, sx = s.x + s.nx * w, sz = s.z + s.nz * w;
    const bar = (len: number, at: number, y: number, rx = 0) => {
      const g = new THREE.BoxGeometry(0.04, 0.04, len);
      g.rotateX(rx);
      g.applyQuaternion(r.q);
      g.translate(sx + s.nx * at, y, sz + s.nz * at);
      out.push(g.toNonIndexed());
    };
    bar(0.85, 0.42, 3.42);
    bar(0.5, 0.2, 3.24, Math.atan2(0.36, 0.38));
    const plate = new THREE.BoxGeometry(0.16, 0.5, 0.02);
    plate.applyQuaternion(r.q);
    plate.translate(sx + s.nx * 0.01, 3.2, sz + s.nz * 0.01);
    out.push(plate.toNonIndexed());
    const pos = new THREE.Vector3(sx + s.nx * 0.55, 3.0, sz + s.nz * 0.55);
    r.m.compose(pos, r.qr, new THREE.Vector3(0.55, 0.55, 1));
    for (const k of [-0.18, 0.18]) {
      const top = pos.y + Math.sqrt(0.275 * 0.275 - k * k); // the rim of the 0.55 m sign under this rod
      const rod = new THREE.CylinderGeometry(0.008, 0.008, 3.42 - top, 4);
      rod.translate(pos.x + s.ux * k, (3.42 + top) / 2, pos.z + s.uz * k);
      out.push(rod.toNonIndexed());
    }
  };
  /** each board stands 0.57 m off the outermost wall its two brackets meet; each bracket runs from its own wall
   * (a cornice, a set-back pier) into the board's edge. `last`: a board with no wall found is taken down. */
  const placeSigns = (last: boolean) => {
    const cast = caster();
    fit.tries++;
    fit.wallTris = cast.tris;
    fit.fitted = 0;
    const bars: THREE.BufferGeometry[] = [];
    const zero = new THREE.Matrix4().makeScale(0, 0, 0);
    for (const bl of blades) {
      const s0 = bl.s;
      const ox = s0.x + s0.nx * 2, oz = s0.z + s0.nz * 2;
      // how far out of the outline's facade point the wall is at height y (a ray from 2 m out in the street)
      // (up to 6 m behind the outline: on Pagoda St the first outline met from the middle is often a stall or kiosk)
      const wallOut = (y: number) => { const d = cast(ox, y, oz, -s0.nx, -s0.nz, 8); return d === null ? null : 2 - d; };
      const top = wallOut(bl.y + bl.h / 2 - 0.15);
      const topHit = cast.hitName();
      const bot = wallOut(bl.y - bl.h / 2 + 0.15);
      fit.log[bl.cell] = { at: [+s0.x.toFixed(2), +s0.z.toFixed(2), +s0.nx.toFixed(3), +s0.nz.toFixed(3), +bl.y.toFixed(2)], top, bot, hit: topHit + ' | ' + cast.hitName() };
      const wall = top === null ? bot : bot === null ? top : Math.max(top, bot);
      if (wall !== null) fit.fitted++;
      bl.off = wall === null && last;
      if (bl.off) { bl.m.copy(zero); continue; }
      const w = wall ?? 0;
      const sx = s0.x + s0.nx * w, sz = s0.z + s0.nz * w;
      const out = 0.25 + 0.32;
      bl.m.compose(new THREE.Vector3(sx + s0.nx * out, bl.y, sz + s0.nz * out), bl.qb, new THREE.Vector3(0.55, bl.h, 1));
      for (const [dy, own] of [[bl.h / 2 - 0.15, top], [-bl.h / 2 + 0.15, bot]] as const) {
        const len = 0.3 + (own === null ? 0 : w - own);
        const g = new THREE.BoxGeometry(0.03, 0.03, len);
        g.applyQuaternion(bl.q);
        const c = 0.3 - len / 2;
        g.translate(sx + s0.nx * c, bl.y + dy, sz + s0.nz * c);
        bars.push(g.toNonIndexed());
      }
    }
    // round signs: the bracket runs from the wall met at its own height (the five-foot-way beam, a pier)
    for (const r of rounds) {
      const s0 = r.s, d = cast(s0.x + s0.nx * 2, 3.42, s0.z + s0.nz * 2, -s0.nx, -s0.nz, 8);
      r.off = d === null && last;
      if (r.off) { r.m.copy(zero); continue; }
      roundBracket(r, d === null ? 0 : 2 - d, bars);
    }
    for (const { im, list } of placed) {
      list.forEach((l, i) => im.setMatrixAt(i, l.m));
      im.instanceMatrix.needsUpdate = true;
      im.computeBoundingSphere();
      im.computeBoundingBox();
    }
    const old = bladeBrackets.geometry;
    bladeBrackets.geometry = bars.length ? mergeGeometries(bars)! : new THREE.BufferGeometry();
    old.dispose();
  };
  if (blades.length || rounds.length) {
    placeSigns(false);
    // again while the later fronts go up; the last pass takes down any sign still without a wall
    [4000, 12000, 30000, 60000].forEach((t, i, all) => setTimeout(() => placeSigns(i === all.length - 1), t));
  }

  // ---- wall name plates and NHB plaques at the street corners ----------------------------------
  let plates = 0;
  for (const name of PLATE_STREETS) {
    const cn = o.zh.get(name) ?? null;
    const plateMat = new THREE.MeshStandardMaterial({ map: plateTexture(plateEn(name), cn), roughness: 0.45 });
    const plaqueMat = new THREE.MeshStandardMaterial({ map: plaqueTexture(name, cn), roughness: 0.4, metalness: 0.6 });
    const roads = o.roads.filter((r) => r.n === name && r.p.length > 1);
    if (!roads.length) continue;
    // the two extreme ends of the street (its longest polyline's ends)
    const ends: { x: number; z: number; ux: number; uz: number }[] = [];
    for (const r of roads) {
      const p = r.p, n = p.length;
      for (const [a, b] of [[0, 1], [n - 1, n - 2]] as const) {
        const L = Math.hypot(p[b][0] - p[a][0], p[b][1] - p[a][1]) || 1;
        ends.push({ x: p[a][0], z: p[a][1], ux: (p[b][0] - p[a][0]) / L, uz: (p[b][1] - p[a][1]) / L });
      }
    }
    // keep ends that are not joined to another piece of the same street
    const free = ends.filter((e, i) => !ends.some((f, j) => j !== i && Math.hypot(f.x - e.x, f.z - e.z) < 3));
    let plaque = false;
    for (const e of free) {
      // a few metres into the street, find the corner building's wall on either side
      let placed = false;
      for (const into of [4, 6, 8]) {
        const cx = e.x + e.ux * into, cz = e.z + e.uz * into;
        for (const sg of [1, -1]) {
          const nx = -e.uz * sg, nz = e.ux * sg;
          const d = reach(cx, cz, nx, nz, 12);
          if (d === null) continue;
          const wx = cx + nx * (d + 0.06), wz = cz + nz * (d + 0.06);
          const yaw = Math.atan2(-nx, -nz);
          // enamelled plate, 2 cm thick on a dark backing tray standing 3 cm off the wall
          const tray = new THREE.Mesh(new THREE.BoxGeometry(1.29, 0.53, 0.03), new THREE.MeshStandardMaterial({ color: '#2b2b2b', roughness: 0.5, metalness: 0.5 }));
          tray.position.set(wx - nx * 0.015, 2.75, wz - nz * 0.015);
          tray.rotation.y = yaw;
          group.add(tray);
          const pm = new THREE.Mesh(new THREE.PlaneGeometry(1.25, 0.49), plateMat);
          pm.position.set(wx - nx * 0.032, 2.75, wz - nz * 0.032);
          pm.rotation.y = yaw;
          pm.name = 'streetNamePlate';
          group.add(pm);
          plates++;
          if (!plaque) {
            const qm = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.8, 0.03), [plaqueMat, plaqueMat, plaqueMat, plaqueMat, plaqueMat, plaqueMat]);
            qm.position.set(wx - nx * 0.03, 1.6, wz - nz * 0.03);
            qm.rotation.y = yaw;
            qm.name = 'nhbPlaque';
            group.add(qm);
            plaque = true;
          }
          placed = true;
          break;
        }
        if (placed) break;
      }
    }
  }

  o.scene.add(group);
  return { blades: blades.length, rounds: rounds.length, aframes: frames.length, plates, fit };
}

/** English street name -> Chinese, from public/data/open/street_names_zh.json (OSM name:zh; LTA rows). */
export function loadStreetNamesZh(): Promise<Map<string, string>> {
  return fetch('/data/open/street_names_zh.json')
    .then((r) => (r.ok ? r.json() : null))
    .then((j: { items?: [string, string, ...unknown[]][] } | null) => new Map((j?.items ?? []).filter((r) => r[0] && r[1]).map((r) => [r[0], r[1]] as [string, string])))
    .catch(() => new Map<string, string>());
}

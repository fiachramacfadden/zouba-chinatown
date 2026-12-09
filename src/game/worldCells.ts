import * as THREE from 'three';
import { copyGeometryOut, evictGeometry, parkable, refillGeometry, type GeometryLayout } from './gpuMemory';

/**
 * World cells: street detail that is out of its draw range leaves the GPU and the page.
 *
 * Much of the town is drawn only near the camera (shophouse street props, trims, tiles, louvres and
 * facade parts past 60-110 m; the detailed level of every landmark and temple past its LOD switch). Out
 * of range those meshes are hidden, but their buffers stayed on the GPU for the whole session: about a
 * quarter of the city's geometry at any one spot. Here every such mesh belongs to a 64 m ground cell.
 * Once a cell's mesh has been hidden for a while and the camera is well past its range, its arrays are
 * stored off the page (Cache Storage: on disk, outside the page and GPU processes) and its buffers
 * deleted. When the camera comes back within its range plus a margin, the arrays are read back and
 * put in place before the mesh can be shown again, so the picture never changes: a parked mesh is one
 * that would not be drawn anyway, and nothing is drawn in its place.
 *
 * Every step is small and spread over frames: one geometry at a time, copy-out through a GPU fence
 * (no pipeline stall), storage and retrieval asynchronous, at most `BUDGET_MS` of main-thread work a
 * frame. `?nopark=1` turns it off (before/after on one build).
 */

const CELL = 64;
/** park once the camera is this far beyond the mesh's range, and the mesh has been hidden this long */
const PARK_PAD = 50;
const PARK_AFTER_MS = 4000;
/** bring back once the camera is within the range plus this (a car at 14 m/s has 2 s; a restore takes ~20 ms) */
const RESTORE_PAD = 30;
const BUDGET_MS = 3;
const STORE = 'zb-cells-v1';

type Range = () => { d: number; within: number };
type Item = {
  geo: THREE.BufferGeometry;
  users: THREE.Mesh[];
  range: Range;
  cell: number;
  state: 'live' | 'out' | 'parked' | 'in';
  hiddenSince: number;
  key: string;
  layout: GeometryLayout | null;
  stored: boolean;
  bytes: number;
};

const DENY = /vehicle|bus|fleet|car|taxi|lorry|police|people|person|player|coach|transit|shopRooms|interior|tiles/i;
const EMPTY = new THREE.BufferGeometry();
EMPTY.setAttribute('position', new THREE.Float32BufferAttribute([], 3));
EMPTY.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, -1e7, 0), 0);
EMPTY.boundingBox = new THREE.Box3(new THREE.Vector3(0, -1e7, 0), new THREE.Vector3(0, -1e7, 0));

export const cellStats = { items: 0, parked: 0, parkedBytes: 0, parks: 0, restores: 0, lateRestores: 0, failed: 0, maxStepMs: 0, lastRestoreMs: 0, enabled: false };

let items: Item[] = [];
const byGeo = new Map<THREE.BufferGeometry, Item>();
let cache: Cache | null = null;
let busy = 0;
let restoring = 0;
let scanAt = 0;
const queue: Item[] = [];

const effVisible = (o: THREE.Object3D | null) => {
  for (; o; o = o.parent) if (!o.visible) return false;
  return true;
};

/** Off unless Cache Storage works (disk-backed): parking into page memory would gain nothing. */
export async function initWorldCells(): Promise<boolean> {
  if (typeof location !== 'undefined' && /[?&]nopark=1/.test(location.search)) return false;
  try {
    if (typeof caches === 'undefined') return false;
    await caches.delete(STORE); // nothing survives a reload: the next session builds its own
    cache = await caches.open(STORE);
    cellStats.enabled = true;
    return true;
  } catch {
    return false;
  }
}

/**
 * Register the range-hidden meshes under `scene`: shophouse chunks with a draw range
 * (`userData.zbRange = { minX, maxX, minZ, maxZ, far, scale }`) and every level but the last of a
 * THREE.LOD. A geometry also used by anything else (drawn regardless of range) is left alone.
 */
export function registerRangeHidden(scene: THREE.Object3D) {
  if (!cache) return;
  const cands = new Map<THREE.BufferGeometry, { users: THREE.Mesh[]; range: Range; x: number; z: number }>();
  const other = new Set<THREE.BufferGeometry>();
  const cam = new THREE.Vector3();
  const tmp = new THREE.Vector3();
  const visit = (o: THREE.Object3D, range: Range | null, at: { x: number; z: number } | null) => {
    const ud = o.userData as { zbRange?: { minX: number; maxX: number; minZ: number; maxZ: number; far: number; scale?: () => number } };
    if (ud.zbRange) {
      const r = ud.zbRange;
      range = () => {
        const dx = Math.max(r.minX - cam.x, 0, cam.x - r.maxX), dz = Math.max(r.minZ - cam.z, 0, cam.z - r.maxZ);
        return { d: Math.hypot(dx, dz), within: r.far * (r.scale ? r.scale() : 1) };
      };
      at = { x: (r.minX + r.maxX) / 2, z: (r.minZ + r.maxZ) / 2 };
    }
    if (o.name === 'maxwellInside' || o.userData.zbOwnResidency) {
      o.traverse((x) => {
        const g = (x as THREE.Mesh).geometry;
        if (g) other.add(g);
      });
      return;
    }
    const m = o as THREE.Mesh;
    if (m.geometry && (m.isMesh || (m as unknown as THREE.Points).isPoints || (m as unknown as THREE.Line).isLine)) {
      const g = m.geometry;
      const ok = range && m.isMesh && !(m as unknown as THREE.SkinnedMesh).isSkinnedMesh && !(m as unknown as THREE.InstancedMesh).isInstancedMesh && m.frustumCulled && !m.morphTargetInfluences;
      if (!ok) other.add(g);
      else {
        const c = cands.get(g);
        if (c) c.users.push(m);
        else cands.set(g, { users: [m], range: range!, x: at!.x, z: at!.z });
      }
    }
    if ((o as THREE.LOD).isLOD) {
      const lod = o as THREE.LOD;
      const n = lod.levels.length;
      for (const c of o.children) {
        const i = lod.levels.findIndex((l) => l.object === c);
        if (i < 0 || i === n - 1) {
          visit(c, range, at);
          continue;
        }
        lod.getWorldPosition(tmp);
        const e = lod.matrixWorld.elements;
        // level i is drawn while the distance is below the next level's switch (three's LOD.update;
        // the ground distance is never more than three's, so this errs on the near side)
        const lr: Range = () => ({ d: Math.hypot(cam.x - e[12], cam.z - e[14]), within: lod.levels[i + 1]?.distance ?? 1e9 });
        visit(c, lr, { x: tmp.x, z: tmp.z });
      }
      return;
    }
    for (const c of o.children) visit(c, range, at);
  };
  // the camera position is shared by every range function: set by tick()
  camRef = cam;
  for (const top of scene.children) {
    // things that move, are pooled, or keep their own residency (Maxwell's inside, rooms) stay out
    let skinned = false;
    top.traverse((o) => {
      if ((o as THREE.SkinnedMesh).isSkinnedMesh) skinned = true;
    });
    if (skinned || DENY.test(top.name || '')) {
      top.traverse((o) => {
        const g = (o as THREE.Mesh).geometry;
        if (g) other.add(g);
      });
      continue;
    }
    visit(top, null, null);
  }
  for (const [g, c] of cands) {
    if (other.has(g) || byGeo.has(g) || !parkable(g)) continue;
    const it: Item = {
      geo: g, users: c.users, range: c.range,
      cell: Math.floor(c.x / CELL) * 4096 + Math.floor(c.z / CELL),
      state: 'live', hiddenSince: 0, key: `/__zbcells/${g.uuid}`, layout: null, stored: false, bytes: 0,
    };
    items.push(it);
    byGeo.set(g, it);
  }
  cellStats.items = items.length;
}
let camRef: THREE.Vector3 | null = null;
let uploader: ((meshes: THREE.Object3D[]) => void) | null = null;
/** How restored meshes get their buffers onto the GPU ahead of being shown (GameEngine.uploadGeometryNow). */
export function setCellUploader(fn: (meshes: THREE.Object3D[]) => void) {
  uploader = fn;
}

/** Every frame, after the LOD updates: decide (every 20th frame) and run at most BUDGET_MS of steps. */
export function tickWorldCells(camera: THREE.Camera, frame: number) {
  if (!cache || !camRef || !items.length) return;
  camRef.copy(camera.position);
  const now = performance.now();
  if (frame >= scanAt) {
    scanAt = frame + 20;
    for (const it of items) {
      if (it.state === 'out' || it.state === 'in') continue;
      const { d, within } = it.range();
      if (it.state === 'parked') {
        if (d < within + RESTORE_PAD && !queue.includes(it)) queue.unshift(it);
        continue;
      }
      const hidden = !it.users.some((u) => u.geometry === it.geo && effVisible(u));
      if (!hidden) {
        it.hiddenSince = 0;
        continue;
      }
      if (!it.hiddenSince) it.hiddenSince = now;
      if (now - it.hiddenSince > PARK_AFTER_MS && d > within + PARK_PAD && !queue.includes(it)) queue.push(it);
    }
  }
  // a parked mesh that is drawn again before its data is back (a teleport): nothing is drawn in its
  // place, and its data comes first
  const t0 = performance.now();
  // restores first and never held up by parks in flight (a park waits on a GPU fence and storage)
  for (let i = 0; i < queue.length && restoring < 4 && performance.now() - t0 < BUDGET_MS; ) {
    const it = queue[i];
    if (it.state !== 'parked') {
      i++;
      continue;
    }
    queue.splice(i, 1);
    void restore(it);
  }
  for (let i = 0; i < queue.length && busy < 2 && performance.now() - t0 < BUDGET_MS; ) {
    const it = queue[i];
    if (it.state !== 'live') {
      if (it.state !== 'parked') queue.splice(i, 1);
      else i++;
      continue;
    }
    queue.splice(i, 1);
    void park(it);
  }
  const dt = performance.now() - t0;
  if (dt > cellStats.maxStepMs) cellStats.maxStepMs = Math.round(dt * 10) / 10;
}

async function park(it: Item) {
  busy++;
  it.state = 'out';
  try {
    if (!it.stored) {
      const out = await copyGeometryOut(it.geo);
      if (!out) throw new Error('no data');
      const parts: BlobPart[] = [];
      let off = 0;
      for (const p of out.parts) {
        const bpe = (p as unknown as { BYTES_PER_ELEMENT: number }).BYTES_PER_ELEMENT;
        const pad = Math.ceil(off / bpe) * bpe - off;
        if (pad) parts.push(new Uint8Array(pad));
        parts.push(new Uint8Array(p.buffer as ArrayBuffer, p.byteOffset, p.byteLength));
        off += pad + p.byteLength;
      }
      await cache!.put(it.key, new Response(new Blob(parts)));
      it.layout = out.layout;
      it.bytes = off;
      it.stored = true;
    }
    // still hidden and still far? (the camera may have turned back meanwhile)
    const { d, within } = it.range();
    if (it.users.some((u) => u.geometry === it.geo && effVisible(u)) || d < within + RESTORE_PAD) {
      it.state = 'live';
      it.hiddenSince = 0;
      return;
    }
    for (const u of it.users) if (u.geometry === it.geo) u.geometry = EMPTY;
    evictGeometry(it.geo);
    it.state = 'parked';
    cellStats.parked++;
    cellStats.parks++;
    cellStats.parkedBytes += it.bytes;
  } catch (e) {
    it.state = 'live';
    it.hiddenSince = 0;
    cellStats.failed++;
    // a mesh that cannot be stored stays as it is
    byGeo.delete(it.geo);
    items = items.filter((x) => x !== it);
    console.warn('[cells] park failed', String(e).slice(0, 120));
  } finally {
    busy--;
  }
}

async function restore(it: Item) {
  restoring++;
  it.state = 'in';
  const t0 = performance.now();
  const shown = it.users.some((u) => effVisible(u));
  try {
    const res = await cache!.match(it.key);
    if (!res) throw new Error('missing');
    const buf = await res.arrayBuffer();
    if (!refillGeometry(it.geo, it.layout!, buf)) throw new Error('layout');
    for (const u of it.users) if (u.geometry === EMPTY) u.geometry = it.geo;
    // on the GPU now, not in whichever frame first shows it
    uploader?.(it.users);
    it.state = 'live';
    it.hiddenSince = 0;
    cellStats.parked--;
    cellStats.restores++;
    cellStats.parkedBytes -= it.bytes;
    if (shown) cellStats.lateRestores++;
    cellStats.lastRestoreMs = Math.round(performance.now() - t0);
  } catch (e) {
    // the stored copy is gone (storage cleared under us): the mesh stays empty and is dropped from
    // the registry rather than drawn with missing data
    it.state = 'parked';
    cellStats.failed++;
    items = items.filter((x) => x !== it);
    console.warn('[cells] restore failed', String(e).slice(0, 120));
  } finally {
    restoring--;
  }
}

/** Debug and tests: window.__zbCells(). */
export function cellsDebug() {
  const cells = new Map<number, { n: number; parked: number }>();
  for (const it of items) {
    const c = cells.get(it.cell) ?? { n: 0, parked: 0 };
    c.n++;
    if (it.state === 'parked') c.parked++;
    cells.set(it.cell, c);
  }
  return { ...cellStats, parkedMB: Math.round(cellStats.parkedBytes / 1048576), cells: cells.size, cellsParked: [...cells.values()].filter((c) => c.parked).length, queue: queue.length };
}

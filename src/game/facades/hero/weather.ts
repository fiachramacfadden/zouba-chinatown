import * as THREE from 'three';
import { MeshBVH } from 'three-mesh-bvh';
import type { Buf } from './geo';

// Weathering and ambient occlusion, worked out from the unit's own geometry and stored per vertex.
// For every vertex a handful of rays are cast against everything the unit is made of:
//   ao        how much of the sky and street the point sees (dims sky and bounce light in the shader)
//   aw.x      water stain: the point is on an upright face under a ledge, sill or cornice
//   aw.y      dust and contact dirt: deep recesses, and flat tops nobody cleans
//   aw.z      algae: flat tops open to the rain, the splash zone at the pavement, under dripping edges
//   aw.w      age: cracks and flaking, strongest where sun and rain reach
// The same pass serves every level of detail: coarser levels cast fewer rays.

export interface WeatherOpts {
  age: number;
  seed: number;
  /** rays per vertex for occlusion */
  rays: number;
  /** nothing is rained on behind this plane (the five-foot way) unless it sees the sky */
  maxDist?: number;
}

function occluder(pos: Float32Array): MeshBVH {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  return new MeshBVH(g, { maxLeafTris: 8 });
}

// cosine-weighted directions on the hemisphere round +z
function hemi(n: number): [number, number, number][] {
  const out: [number, number, number][] = [];
  for (let i = 0; i < n; i++) {
    const u = (i + 0.5) / n, v = (i * 0.61803398875) % 1;
    const r = Math.sqrt(u), a = v * Math.PI * 2;
    out.push([r * Math.cos(a), r * Math.sin(a), Math.sqrt(1 - u)]);
  }
  return out;
}

/** one surface to weather, as plain arrays (so the pass can run in a worker) */
export interface WeatherTarget { name: string; pos: Float32Array; nor: Float32Array; aoOnly: boolean }
/** per target: occlusion per vertex, and (unless aoOnly) what to add to aw, four per vertex */
export interface WeatherResult { ao: Float32Array[]; aw: Float32Array[]; ms: number; unique: number }

/** The ray-cast pass itself, on plain arrays: no Buf, no scene, safe to run off the main thread. */
export function weatherCore(targets: WeatherTarget[], occPos: Float32Array, o: WeatherOpts): WeatherResult {
  const t0 = performance.now();
  const bvh = occluder(occPos);
  const dirs = hemi(o.rays);
  const maxD = o.maxDist ?? 1.8;
  const ray = new THREE.Ray();
  const N = new THREE.Vector3(), T = new THREE.Vector3(), B = new THREE.Vector3(), D = new THREE.Vector3();
  const cacheMap = new Map<string, [number, number, number, number, number]>();
  let unique = 0;
  const cast = (far: number): number => {
    const h = bvh.raycastFirst(ray, THREE.DoubleSide, 0.004, far);
    return h ? h.distance : Infinity;
  };
  const outAo: Float32Array[] = [], outAw: Float32Array[] = [];
  for (const b of targets) {
    const only = b.aoOnly;
    // painted joinery and metal are wiped by rain and hands: they hold far less dirt than plaster
    const dirtK = b.name === 'plaster' ? 1 : b.name === 'clay' ? 0.8 : 0.3;
    const nv = b.pos.length / 3;
    const aoA = new Float32Array(nv), awA = new Float32Array(only ? 0 : nv * 4);
    outAo.push(aoA); outAw.push(awA);
    for (let i = 0; i < nv; i++) {
      const px = b.pos[i * 3], py = b.pos[i * 3 + 1], pz = b.pos[i * 3 + 2];
      const nx = b.nor[i * 3], ny = b.nor[i * 3 + 1], nz = b.nor[i * 3 + 2];
      const key = `${Math.round(px * 500)},${Math.round(py * 500)},${Math.round(pz * 500)},${Math.round(nx * 4)},${Math.round(ny * 4)},${Math.round(nz * 4)}`;
      let w = cacheMap.get(key);
      if (!w) {
        unique++;
        N.set(nx, ny, nz);
        if (Math.abs(ny) < 0.9) T.set(0, 1, 0).cross(N).normalize();
        else T.set(1, 0, 0).cross(N).normalize();
        B.crossVectors(N, T);
        ray.origin.set(px + nx * 0.006, py + ny * 0.006, pz + nz * 0.006);
        let occ = 0, sky = 0;
        for (const d of dirs) {
          D.set(0, 0, 0).addScaledVector(T, d[0]).addScaledVector(B, d[1]).addScaledVector(N, d[2]);
          ray.direction.copy(D);
          const dist = cast(maxD);
          if (dist < maxD) { const k = 1 - dist / maxD; occ += k * k; }
          else if (D.y > 0.15) sky++;
        }
        const ao = 1 - occ / dirs.length;
        const skyF = sky / dirs.length;
        // what is overhead: the drip line of a ledge leaves its mark on the face below
        ray.origin.set(px + nx * 0.03, py + 0.01, pz + nz * 0.03);
        ray.direction.set(0, 1, 0);
        const up = cast(30);
        const upright = Math.abs(ny) < 0.5;
        const flatTop = ny > 0.6;
        let stain = 0, dirt = 0, algae = 0;
        // the wet band right under a ledge, and the long runs that carry on down from its drip
        if (upright && up < 3.2) stain = 0.6 * Math.exp(-up / 0.22) + 0.4 * Math.exp(-up / 1.05);
        if (upright && up === Infinity) stain = Math.max(stain, 0.03 + 0.06 * skyF); // open wall: faint streaks from the top
        dirt = Math.min(1, Math.max(0, 0.6 - ao) * 1.7);
        if (flatTop) dirt = Math.max(dirt, up < 30 ? 0.4 : 0.2);
        if (flatTop && up === Infinity) algae = py > 2.5 ? 0.42 : 0.1;
        if (upright && up < 0.12) algae = Math.max(algae, 0.25);
        // splash-back: rain hitting a ledge spatters the face just above it, where growth takes hold
        if (upright && up === Infinity && py > 2.5) {
          ray.origin.set(px + nx * 0.05, py, pz + nz * 0.05);
          ray.direction.set(0, -1, 0);
          const down = cast(0.4);
          if (down < 0.3) { algae = Math.max(algae, 0.34 * (1 - down / 0.3)); dirt = Math.max(dirt, 0.3 * (1 - down / 0.3)); }
        }
        if (upright && py < 0.6 && pz > -0.4) algae = Math.max(algae, 0.32 * (1 - py / 0.6)); // splash zone at the pavement
        const age = o.age * (0.55 + 0.45 * Math.min(1, skyF * 2.2 + (up === Infinity ? 0.3 : 0)));
        w = [stain, dirt, algae, age, ao];
        cacheMap.set(key, w);
      }
      // the builder's own bias (b.aw as written) is added on top
      // thin joinery shades itself heavily at ray scale; keep some sky on it so blades do not go black
      aoA[i] = b.name === 'timber' ? 0.4 + 0.6 * w[4] : w[4];
      if (only) continue;
      awA[i * 4] = w[0];
      awA[i * 4 + 1] = w[1] * dirtK;
      awA[i * 4 + 2] = w[2];
      awA[i * 4 + 3] = w[3];
    }
  }
  return { ao: outAo, aw: outAw, ms: Math.round(performance.now() - t0), unique };
}

function pack(targets: Buf[], occluders: Buf[], aoOnly: Buf[]) {
  let n = 0;
  for (const b of occluders) n += b.pos.length;
  const occ = new Float32Array(n);
  let k = 0;
  for (const b of occluders) { occ.set(b.pos, k); k += b.pos.length; }
  const all = [...targets, ...aoOnly];
  const t: WeatherTarget[] = all.map((b) => ({ name: b.name, pos: new Float32Array(b.pos), nor: new Float32Array(b.nor), aoOnly: aoOnly.includes(b) && !targets.includes(b) }));
  return { all, t, occ };
}

// the builder's own bias (b.aw as written) stays, the pass adds on top
function apply(all: Buf[], r: WeatherResult) {
  all.forEach((b, j) => {
    b.ao = Array.from(r.ao[j]);
    const add = r.aw[j];
    for (let i = 0; i < add.length; i++) b.aw[i] = Math.min(1, Math.max(0, b.aw[i] + add[i]));
  });
}

/** weathers the bufs in place, here and now (tools and tests; the game uses weatherBufsAsync) */
export function weatherBufs(targets: Buf[], occluders: Buf[], o: WeatherOpts, aoOnly: Buf[] = []): { ms: number; unique: number } {
  const { all, t, occ } = pack(targets, occluders, aoOnly);
  const r = weatherCore(t, occ, o);
  apply(all, r);
  return { ms: r.ms, unique: r.unique };
}

// One worker for the game: the pass casts tens of thousands of rays per unit and level, seconds of work
// that must never sit on the main thread while the street is being played.
let worker: Worker | null = null;
let workerBroken = false;
let nextId = 1;
const waiting = new Map<number, { res: (r: WeatherResult) => void; rej: (e: unknown) => void }>();
function getWorker(): Worker | null {
  if (workerBroken || typeof Worker === 'undefined') return null;
  if (worker) return worker;
  try {
    worker = new Worker(new URL('./weatherWorker.ts', import.meta.url), { type: 'module' });
    worker.onmessage = (e: MessageEvent<{ id: number; r?: WeatherResult; err?: string }>) => {
      const w = waiting.get(e.data.id);
      if (!w) return;
      waiting.delete(e.data.id);
      if (e.data.r) w.res(e.data.r);
      else w.rej(new Error(e.data.err ?? 'weather worker failed'));
    };
    worker.onerror = (e) => {
      // a worker that cannot start fails every job: from now on the pass runs here
      workerBroken = true;
      worker = null;
      for (const w of waiting.values()) w.rej(e);
      waiting.clear();
    };
  } catch {
    workerBroken = true;
    worker = null;
  }
  return worker;
}

/** the same pass in the worker; falls back to running here if workers are not available */
export async function weatherBufsAsync(targets: Buf[], occluders: Buf[], o: WeatherOpts, aoOnly: Buf[] = []): Promise<{ ms: number; unique: number }> {
  const { all, t, occ } = pack(targets, occluders, aoOnly);
  const w = getWorker();
  let r: WeatherResult | null = null;
  if (w) {
    const id = nextId++;
    r = await new Promise<WeatherResult>((res, rej) => {
      waiting.set(id, { res, rej });
      w.postMessage({ id, t, occ, o }, [occ.buffer, ...t.flatMap((x) => [x.pos.buffer, x.nor.buffer])]);
    }).catch(() => null);
    if (!r) {
      // the arrays went to the worker: pack again for the fallback
      const again = pack(targets, occluders, aoOnly);
      r = weatherCore(again.t, again.occ, o);
    }
  } else r = weatherCore(t, occ, o);
  apply(all, r);
  return { ms: r.ms, unique: r.unique };
}

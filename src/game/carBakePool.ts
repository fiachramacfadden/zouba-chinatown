// Bakes car body textures in workers instead of on the main thread (about 0.2-0.5 s each, a dozen
// of them during loading). getTextures() gets textures straight away, blank (bare paint) until the
// worker's texels arrive; the loader waits for carBakesSettled() before calling the cars ready, so
// nothing is ever seen half-baked. Without workers (or if one fails) the bake runs here as before.
import * as THREE from 'three';
import { bakeArrays, bakedTextures, bakeKeys, type BakeInput, type BakedArrays, type BakedTextures } from './carBody';
import { setAsyncBaker, type ModelStyle } from './carModels';
import { releaseDataAfterUpload } from './gpuMemory';
import { hasBaked, isBaking, swapToBaked } from './ktx';

type Pending = { inp: BakeInput; tex: BakedTextures; resolve: () => void };

const workers: Worker[] = [];
const load: number[] = [];
const jobs = new Map<number, Pending & { worker: number }>();
const inFlight = new Set<Promise<void>>();
let nextId = 1;
let broken = typeof Worker === 'undefined';
let idleTimer: ReturnType<typeof setTimeout> | null = null;

/**
 * Each worker keeps its own JS heap and the buffers of its last bake (about 85 MB apiece in Safari).
 * Bakes come in bursts (loading, the first police car), so once the queue has been empty for a few
 * seconds the workers are ended; the next bake starts fresh ones.
 */
const IDLE_MS = 4000;
function endWorkersWhenIdle() {
  if (idleTimer) clearTimeout(idleTimer);
  idleTimer = setTimeout(() => {
    idleTimer = null;
    if (jobs.size) return;
    for (const w of workers) w.terminate();
    workers.length = 0;
    load.length = 0;
  }, IDLE_MS);
}

/**
 * The bake's compressed copies (`npm run textures:bake`, keyed by the texels: carBody.bakeKeys), if
 * this build has all three: the textures become compressed textures of them in place, a quarter of
 * the GPU memory of the raw texels (which are never uploaded), and `done` runs once they are in. A
 * missing or failed file falls back to the texels (`fallback`). In a bake run the texels are kept for
 * the bake script instead. Returns false if the texels are to be used now.
 */
function useBakedCopies(tex: BakedTextures, a: BakedArrays, done: () => void, fallback: () => void): boolean {
  const keys = a.keys ?? bakeKeys(a);
  if (isBaking()) {
    const w = globalThis as { __zbBakeData?: Record<string, { w: number; h: number; data: Uint8ClampedArray }> };
    const bag = (w.__zbBakeData ??= {});
    bag[keys[0]] = { w: a.W, h: a.H, data: a.col };
    bag[keys[1]] = { w: a.W, h: a.H, data: a.orm };
    bag[keys[2]] = { w: a.W / 2, h: a.H / 2, data: a.emi };
    return false;
  }
  const urls = keys.map((k) => `/baked/${k}.png`);
  if (!urls.every(hasBaked)) return false;
  let left = 3, bad = false;
  const one = () => {
    if (--left === 0) bad ? fallback() : done();
  };
  const list = [tex.map, tex.orm, tex.emissive];
  list.forEach((t, i) => {
    // (the placeholder's zeros are never needed again)
    swapToBaked([t], urls[i], one, () => {
      bad = true;
      one();
    });
  });
  return true;
}

function fill(tex: BakedTextures, a: BakedArrays, resolve: () => void) {
  if (useBakedCopies(tex, a, resolve, () => {
    // a compressed copy failed to load: those of the three that did convert keep their copy, the rest take the texels
    console.warn('[cars] a baked car texture failed to load: using the bake itself');
    fillTexels(tex, a, true);
    resolve();
  })) return;
  fillTexels(tex, a, false);
  resolve();
}

function fillTexels(tex: BakedTextures, a: BakedArrays, onlyRaw: boolean) {
  const raw = (t: THREE.Texture) => !onlyRaw || !(t as { isCompressedTexture?: boolean }).isCompressedTexture;
  if (!raw(tex.map) || !raw(tex.orm) || !raw(tex.emissive)) {
    if (raw(tex.map)) setTexels(tex.map, a.col);
    if (raw(tex.orm)) setTexels(tex.orm, a.orm);
    if (raw(tex.emissive)) setTexels(tex.emissive, a.emi);
    (globalThis as { __zbBakeMs?: number[] }).__zbBakeMs?.push(a.ms);
    return;
  }
  (tex.map.image.data as Uint8ClampedArray).set(a.col);
  (tex.orm.image.data as Uint8ClampedArray).set(a.orm);
  (tex.emissive.image.data as Uint8ClampedArray).set(a.emi);
  tex.map.needsUpdate = tex.orm.needsUpdate = tex.emissive.needsUpdate = true;
  // written once: the arrays go after this upload (~24 MB a car model)
  releaseDataAfterUpload(tex.map);
  releaseDataAfterUpload(tex.orm);
  releaseDataAfterUpload(tex.emissive);
  (globalThis as { __zbBakeMs?: number[] }).__zbBakeMs?.push(a.ms);
}

function setTexels(t: THREE.Texture, data: Uint8ClampedArray) {
  (t.image.data as Uint8ClampedArray).set(data);
  t.needsUpdate = true;
  releaseDataAfterUpload(t);
}

function bakeHere(p: Pending) {
  fill(p.tex, bakeArrays(p.inp), p.resolve);
}

function failAll(err: unknown) {
  if (!broken) console.warn('car bake worker failed, baking on the main thread', err);
  broken = true;
  for (const [id, j] of jobs) {
    jobs.delete(id);
    bakeHere(j);
  }
}

function worker(): number {
  if (!workers.length) {
    const n = Math.max(1, Math.min(4, (navigator.hardwareConcurrency || 4) - 1));
    for (let i = 0; i < n; i++) {
      const w = new Worker(new URL('./carBakeWorker.ts', import.meta.url), { type: 'module' });
      w.onmessage = (e: MessageEvent<{ id: number; out?: BakedArrays; error?: string }>) => {
        const j = jobs.get(e.data.id);
        if (!j) return;
        jobs.delete(e.data.id);
        load[j.worker]--;
        if (!jobs.size) endWorkersWhenIdle();
        if (e.data.out) {
          fill(j.tex, e.data.out, j.resolve);
        } else {
          console.warn('car bake failed in worker, baking here', e.data.error);
          bakeHere(j);
        }
      };
      w.onerror = (e) => failAll(e.message || e);
      workers.push(w);
      load.push(0);
    }
  }
  let best = 0;
  for (let i = 1; i < workers.length; i++) if (load[i] < load[best]) best = i;
  return best;
}

function bakeAsync(style: ModelStyle, inp: BakeInput): BakedTextures | null {
  if (broken) return null;
  const W = inp.width, H = inp.height;
  const zero = (n: number) => new Uint8ClampedArray(n);
  const tex = bakedTextures({ col: zero(W * H * 4), orm: zero(W * H * 4), emi: zero((W / 2) * (H / 2) * 4), W, H, ms: 0 });
  (globalThis as { __zbBakeMs?: number[] }).__zbBakeMs?.pop(); // the placeholder is not a bake
  let resolve!: () => void;
  const done = new Promise<void>((r) => (resolve = r));
  inFlight.add(done);
  done.then(() => inFlight.delete(done));
  try {
    if (idleTimer) {
      clearTimeout(idleTimer);
      idleTimer = null;
    }
    const wi = worker();
    const id = nextId++;
    jobs.set(id, { inp, tex, resolve, worker: wi });
    load[wi]++;
    workers[wi].postMessage({ id, style, width: W, height: H, layers: inp.layers, paintOrm: inp.paintOrm });
  } catch (err) {
    failAll(err);
    bakeHere({ inp, tex, resolve });
  }
  return tex;
}

let placed!: () => void;
const carsPlacedP = new Promise<void>((r) => (placed = r));
/** The loader calls this once every car of the opening fleet is made (and has asked for its paint). */
export function markCarsPlaced() {
  placed();
}
/**
 * Resolves once the opening fleet is placed and its paint is baked: for work that can wait behind the paint
 * (the hero taxi's finer levels), so it does not hold the paint, and the title's Start behind it, up.
 */
export async function carsPainted(): Promise<void> {
  await carsPlacedP;
  await carBakesSettled();
}

/** Resolves once every car texture requested so far (and any requested meanwhile) is baked. */
export async function carBakesSettled(): Promise<void> {
  while (inFlight.size) await Promise.all([...inFlight]);
}

setAsyncBaker(bakeAsync);

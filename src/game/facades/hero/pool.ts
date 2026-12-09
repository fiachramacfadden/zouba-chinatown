import type { HeroData } from './build';
import type { HeroLod, HeroUnit } from './types';

// A small pool of workers that build unit geometry. Occlusion rays are four fifths of a build, and on
// the main thread they held the loading screen and would stall play; here they cost the player nothing.
// Jobs are taken nearest first: `prio` is asked again each time a worker frees up, so the queue follows
// the camera. Where workers cannot start, the build falls back to the main thread, one job per frame.

interface Job { id: number; u: HeroUnit; lod: HeroLod; prio: () => number; done: (d: HeroData) => void; fail: (e: unknown) => void }
let workers: Worker[] | null = null;
const idle: Worker[] = [];
const queue: Job[] = [];
const running = new Map<number, Job>();
let seq = 1;
let fallback = false;

function start() {
  if (workers) return;
  workers = [];
  const n = Math.max(1, Math.min(3, (navigator.hardwareConcurrency || 4) - 1));
  try {
    for (let i = 0; i < n; i++) {
      const w = new Worker(new URL('./heroWorker.ts', import.meta.url), { type: 'module' });
      w.onmessage = (e: MessageEvent) => {
        const { job, d, error } = e.data as { job: number; d?: HeroData; error?: string };
        const j = running.get(job);
        running.delete(job);
        idle.push(w);
        if (j) { if (d) j.done(d); else j.fail(new Error(error)); }
        pump();
      };
      w.onerror = (e) => { console.warn('[hero] worker failed, building on the main thread', e.message); fallback = true; pump(); };
      workers.push(w);
      idle.push(w);
    }
  } catch (e) {
    console.warn('[hero] no workers, building on the main thread', e);
    fallback = true;
  }
}

function next(): Job | undefined {
  if (!queue.length) return undefined;
  let bi = 0, bp = Infinity;
  for (let i = 0; i < queue.length; i++) { const p = queue[i].prio(); if (p < bp) { bp = p; bi = i; } }
  return queue.splice(bi, 1)[0];
}

let mainBusy = false;
function pump() {
  if (fallback) {
    if (mainBusy) return;
    const j = next();
    if (!j) return;
    mainBusy = true;
    setTimeout(async () => {
      try { j.done((await import('./build')).buildHeroData(j.u, j.lod)); } catch (e) { j.fail(e); }
      mainBusy = false;
      pump();
    }, 30);
    return;
  }
  while (idle.length) {
    const j = next();
    if (!j) return;
    const w = idle.pop()!;
    running.set(j.id, j);
    w.postMessage({ job: j.id, u: j.u, lod: j.lod });
  }
}

/** build one level of one unit; `prio` (smaller first) is read whenever a worker is free */
export function buildHeroDataAsync(u: HeroUnit, lod: HeroLod, prio: () => number = () => 0): Promise<HeroData> {
  start();
  return new Promise((done, fail) => { queue.push({ id: seq++, u, lod, prio, done, fail }); pump(); });
}
export const heroJobsPending = () => queue.length + running.size;

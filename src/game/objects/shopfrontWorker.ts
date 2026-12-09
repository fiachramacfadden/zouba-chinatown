/// <reference lib="webworker" />
// Shop-front geometry off the main thread (shopfrontHero.ts): one unit at one level, or the far level of
// every unit merged. The same code as the main-thread build, so the result is identical; the arrays are
// transferred, not copied.
import { mergeFar, packUnit } from './shopfrontBuild';
import type { Q, ShopfrontSpec } from './shopfront';

type Job = { id: number; kind: 'unit'; spec: ShopfrontSpec; q: Q } | { id: number; kind: 'far'; list: { spec: ShopfrontSpec; m: number[] }[] };
const post = (msg: unknown, transfer: ArrayBuffer[] = []) => (self as unknown as DedicatedWorkerGlobalScope).postMessage(msg, transfer);

self.onmessage = (e: MessageEvent<Job>) => {
  const j = e.data, t0 = performance.now();
  try {
    if (j.kind === 'unit') { const { unit, transfer } = packUnit(j.spec, j.q); post({ id: j.id, unit, ms: performance.now() - t0 }, transfer); }
    else { const { bins, transfer } = mergeFar(j.list); post({ id: j.id, bins, ms: performance.now() - t0 }, transfer); }
  } catch (err) {
    post({ id: j.id, error: String(err) });
  }
};

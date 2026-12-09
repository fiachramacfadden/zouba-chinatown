import { buildHeroData, heroDataTransfer } from './build';
import type { HeroLod, HeroUnit } from './types';

// Builds a unit's geometry, occlusion and weathering off the main thread (see pool.ts).
const ctx = self as unknown as { onmessage: ((e: MessageEvent) => void) | null; postMessage: (m: unknown, t?: Transferable[]) => void };
ctx.onmessage = (e: MessageEvent) => {
  const { job, u, lod } = e.data as { job: number; u: HeroUnit; lod: HeroLod };
  try {
    const d = buildHeroData(u, lod);
    ctx.postMessage({ job, d }, heroDataTransfer(d));
  } catch (err) {
    ctx.postMessage({ job, error: String(err) });
  }
};

/**
 * Slow-link mode (docs/perf/SLOWLINK.md).
 *
 * Decided once, at the first import (before any model or texture request), from:
 *  - ?slow / ?fast in the URL (tests and A/B), or localStorage zbNet = 'slow' | 'fast';
 *  - navigator.connection (Chromium): Save-Data, effectiveType 2g / 3g, or downlink under 3 Mbps;
 *  - otherwise the measured throughput of the entry script and stylesheet (Resource Timing, every
 *    browser): under 400 KB/s on a transfer of at least 100 KB.
 *
 * In slow mode the loaders fetch half-size textures and low-texture avatars first, the title waits
 * only for the near world (not the crowd or the cars), car.glb follows the people, the police rigs
 * and the web fonts wait, and the Google tiles start coarser. `whenNetIdle()` fires once the start
 * street, people and cars are in and the title is down (or 90 s at the latest); the full-size
 * textures and the deferred downloads then stream in, nearest first.
 */

type Conn = { saveData?: boolean; effectiveType?: string; downlink?: number };

function decide(): { slow: boolean; why: string } {
  try {
    const q = new URLSearchParams(location.search);
    if (q.has('slow')) return { slow: true, why: 'url' };
    if (q.has('fast')) return { slow: false, why: 'url' };
    let pinned: string | null = null;
    try {
      pinned = localStorage.getItem('zbNet');
    } catch {
      /* storage blocked */
    }
    if (pinned === 'slow' || pinned === 'fast') return { slow: pinned === 'slow', why: 'pinned' };
    const c = (navigator as any).connection as Conn | undefined;
    if (c) {
      if (c.saveData) return { slow: true, why: 'save-data' };
      if (c.effectiveType && /^(slow-2g|2g|3g)$/.test(c.effectiveType)) return { slow: true, why: 'ect ' + c.effectiveType };
      if (typeof c.downlink === 'number' && c.downlink > 0 && c.downlink < 3) return { slow: true, why: `downlink ${c.downlink}` };
    }
    const kbps = measuredKBps();
    if (kbps !== null) {
      const slow = kbps < 400;
      try {
        localStorage.setItem('zbNetLast', slow ? 'slow' : 'fast');
      } catch {
        /* storage blocked */
      }
      return { slow, why: `measured ${Math.round(kbps)} KB/s` };
    }
    // Scripts came from the cache: the last measured verdict, if any.
    let last: string | null = null;
    try {
      last = localStorage.getItem('zbNetLast');
    } catch {
      /* storage blocked */
    }
    if (last === 'slow') return { slow: true, why: 'last visit' };
  } catch {
    /* no window: fast */
  }
  return { slow: false, why: 'default' };
}

/** Throughput of the largest network-fetched script/stylesheet so far (KB/s), or null if cached. */
export function measuredKBps(): number | null {
  if (typeof performance === 'undefined' || !performance.getEntriesByType) return null;
  let best: PerformanceResourceTiming | null = null;
  for (const e of performance.getEntriesByType('resource') as PerformanceResourceTiming[]) {
    if (!/\/assets\/.*\.(js|css)(\?|$)/.test(e.name)) continue;
    if (!(e.transferSize > 100_000) || !(e.responseEnd > e.responseStart)) continue;
    if (!best || e.transferSize > best.transferSize) best = e;
  }
  if (!best) return null;
  return best.transferSize / 1024 / ((best.responseEnd - best.responseStart) / 1000);
}

const d = decide();
/** True on a slow connection: stage the downloads (see the file comment). */
export const slowLink = d.slow;
export const slowLinkReason = d.why;

let idle = false;
const idleWaiters: (() => void)[] = [];
/** The start street, people and cars are in: deferred downloads may start. Idempotent. */
export function markNetIdle() {
  if (idle) return;
  idle = true;
  (window as any).__zbBoot?.push?.(['net idle', Math.round(performance.now())]);
  for (const f of idleWaiters.splice(0)) {
    try {
      f();
    } catch (err) {
      console.warn(err);
    }
  }
}
/** Runs `f` once the network is idle (at once on a fast link, or if it already is). */
export function whenNetIdle(f: () => void) {
  if (idle || !slowLink) queueMicrotask(f);
  else idleWaiters.push(f);
}
export const netIdle = () => idle || !slowLink;

if (typeof window !== 'undefined') {
  Object.assign(((window as any).__zbNet ||= {}), { slow: slowLink, why: slowLinkReason, idle: netIdle });
  // Never hold the upgrades back for long, whatever happens to the load marks.
  if (slowLink) setTimeout(markNetIdle, 90_000);
}

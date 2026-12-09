/**
 * Whether the server's AI (Gemini) features are usable right now. Starts optimistic, asks
 * /api/status once, and flips to unavailable the moment any AI route answers { unavailable: true }
 * (out of credit, rate-limited, no key). After the server's cool-down it asks again. Features read
 * this to hide their entry points or soften to a friendly line: never a spinner that never ends.
 */
import { useSyncExternalStore } from 'react';

let available = true;
let recheck: ReturnType<typeof setTimeout> | null = null;
const subs = new Set<() => void>();
const emit = () => subs.forEach((f) => f());

function set(v: boolean, retryInSec?: number) {
  if (recheck) clearTimeout(recheck);
  recheck = null;
  if (!v) recheck = setTimeout(() => void aiStatus.refresh(), Math.max(60, Math.min(600, retryInSec ?? 300)) * 1000);
  if (v === available) return;
  available = v;
  emit();
}

export const aiStatus = {
  get available() {
    return available;
  },
  /** Called by any client that got { unavailable: true } back. */
  markUnavailable(retryInSec?: number) {
    set(false, retryInSec);
  },
  async refresh() {
    try {
      const r = await fetch('/api/status');
      if (!r.ok) return;
      const j = await r.json();
      if (typeof j.aiAvailable === 'boolean') set(j.aiAvailable, j.aiRetryInSec);
    } catch {
      /* offline: keep the last answer */
    }
  },
  subscribe(f: () => void) {
    subs.add(f);
    return () => {
      subs.delete(f);
    };
  },
};

/** React: true while AI features may be shown. */
export function useAiAvailable() {
  return useSyncExternalStore(aiStatus.subscribe, () => available, () => true);
}

if (typeof window !== 'undefined') {
  void aiStatus.refresh();
  (window as unknown as { __ai?: unknown }).__ai = { state: () => ({ available }), refresh: () => aiStatus.refresh() };
}

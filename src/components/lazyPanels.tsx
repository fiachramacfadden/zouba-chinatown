// SLOWLINK (docs/perf/SLOWLINK.md): the play-time panels (learn layer, missions, food orders, the
// phone, badges) and the content only they use (character tables, scanner, phrasebook app, badge
// art) live in their own chunk instead of the entry bundle. Same component names and props as the
// originals, so App.tsx only changes its import paths.
//
// On a fast link the chunk is requested at once. On a slow link it waits until the title's world is
// ready (or 20 s), so it never competes with the start street; the panels mount when it arrives.
// Automation (?skipTitle, webdriver) loads it at once.
import React, { Suspense, lazy, useEffect, useState } from 'react';
import { slowLink } from '../game/netProfile';
import type { LearnLayer as LearnLayerT } from './learn/LearnLayer';
import type { MissionLayer as MissionLayerT } from './missions/MissionLayer';
import type { OrderLayer as OrderLayerT } from './food/OrderLayer';
import type { GtaPhone as GtaPhoneT } from './GtaPhone';
import type { BadgesPanel as BadgesPanelT } from './BadgesPanel';

const loadPanels = () => import('./panels');
let started: Promise<unknown> | null = null;
let go = false;
const listeners = new Set<() => void>();

function start() {
  if (started) return;
  started = loadPanels();
  go = true;
  // The web fonts held back on a slow link (index.html) come in with the panels.
  (window as any).__zbFonts?.();
  listeners.forEach((f) => f());
}

function autoSkip() {
  const q = new URLSearchParams(location.search);
  return q.has('skipTitle') || (!q.has('title') && Boolean(navigator.webdriver));
}

if (typeof window !== 'undefined') {
  if (!slowLink || autoSkip()) start();
  else {
    const t0 = performance.now();
    const id = setInterval(() => {
      const zb = (window as any).__zb;
      if ((zb?.isReady?.() ?? false) || performance.now() - t0 > 20000) {
        clearInterval(id);
        start();
      }
    }, 300);
  }
}

function useGo() {
  const [ok, setOk] = useState(go);
  useEffect(() => {
    if (go) return setOk(true);
    const f = () => setOk(true);
    listeners.add(f);
    return () => {
      listeners.delete(f);
    };
  }, []);
  return ok;
}

function wrap<P extends object>(name: 'LearnLayer' | 'MissionLayer' | 'OrderLayer' | 'GtaPhone' | 'BadgesPanel') {
  const Lazy = lazy(() => loadPanels().then((m) => ({ default: m[name] as unknown as React.ComponentType<P> })));
  const W: React.FC<P> = (props) => {
    const ok = useGo();
    if (!ok) return null;
    return (
      <Suspense fallback={null}>
        <Lazy {...props} />
      </Suspense>
    );
  };
  W.displayName = name;
  return W;
}

export const LearnLayer = wrap<React.ComponentProps<typeof LearnLayerT>>('LearnLayer');
export const MissionLayer = wrap<React.ComponentProps<typeof MissionLayerT>>('MissionLayer');
export const OrderLayer = wrap<React.ComponentProps<typeof OrderLayerT>>('OrderLayer');
export const GtaPhone = wrap<React.ComponentProps<typeof GtaPhoneT>>('GtaPhone');
export const BadgesPanel = wrap<React.ComponentProps<typeof BadgesPanelT>>('BadgesPanel');

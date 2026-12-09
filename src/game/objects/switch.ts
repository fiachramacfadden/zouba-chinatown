// Hero street objects switch (src/game/objects: the souvenir kiosks with their dressing, barrel
// lanterns, A-frames, kumquats at New Year, steel bollards, the bus-stop kit). Kept tiny so the world
// builder can ask it without loading anything: off by default, on with ?heroObjects=1 or
// localStorage zb.heroObjects = '1' (?heroObjects=0 turns it off again). Same form as the other hero
// switches (heroGround, herotrees, hero). The old builders stay untouched behind it until the owner
// accepts the sheets; then the default flips in a separate commit.
export function heroObjectsEnabled(): boolean {
  try {
    if (/[?&]heroObjects=1/.test(location.search)) return true;
    if (/[?&]heroObjects=0/.test(location.search)) return false;
    return localStorage.getItem('zb.heroObjects') !== '0'; // on by default
  } catch {
    return false;
  }
}

/** The graphics tier asked for (?tier= / ?gfx= / saved setting), as shophouses.ts reads it: true on low. */
export function lowTierNow(): boolean {
  try {
    const q = new URLSearchParams(location.search);
    const t = q.get('tier') ?? q.get('gfx') ?? (localStorage.getItem('zb.gfx') !== 'auto' ? localStorage.getItem('zb.gfx') : null);
    if (t && t !== 'auto') return t === 'low';
    return (localStorage.getItem('zb.gfx.auto') ?? '').startsWith('low');
  } catch {
    return false;
  }
}

/** Hero objects with a night state, placed by the world builders; GameEngine.toggleTimeOfDay flips them all. */
const nightObjects = new Set<{ setNight(night: boolean): void }>();
export function registerNightObject(o: { setNight(night: boolean): void }) {
  nightObjects.add(o);
}
export function setHeroObjectsNight(night: boolean) {
  for (const o of nightObjects) o.setNight(night);
}

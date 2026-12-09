// Atmosphere switch (rain, wet surfaces, air, night light sources), kept tiny so the shader patches can ask
// it at import time: off by default, on with ?atmo=1 or localStorage zb.atmo = '1' (?atmo=0 turns it off).
// With the switch off nothing in src/game/atmosphere runs and every shader is the one am-realism ships.
export function atmoEnabled(): boolean {
  try {
    if (typeof location === 'undefined') return false;
    if (/[?&]atmo=1/.test(location.search)) return true;
    if (/[?&]atmo=0/.test(location.search)) return false;
    return localStorage.getItem('zb.atmo') === '1';
  } catch {
    return false;
  }
}

/** Tier of the effects: read once from ?gfx= / the stored setting by the engine and passed in. */
export type AtmoTier = 'low' | 'medium' | 'high';

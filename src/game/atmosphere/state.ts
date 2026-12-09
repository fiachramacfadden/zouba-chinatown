// Weather state of the atmosphere: how hard it is raining now, and what the rain has left behind.
//
// Surfaces do not switch between dry and wet: they follow the rain with their own time constants, as a
// real street does after a tropical shower (NEA: most showers last 30 to 90 min, then the sun is out):
//   film     the water film on smooth, sealed surfaces (gloss): builds in about a minute of rain, runs off and
//            evaporates in 10 to 20 min of sun after the rain stops, about twice as long at night
//   soak     water held in porous surfaces (plaster, concrete, pavers, timber; the darkening): builds over a few
//            minutes, dries more slowly than the film, in patches (the darker blotches on a drying street)
//   puddle   standing water in the low spots: fills over about 10 min of moderate rain, lasts longest
// All three are shared uniforms read by every lit material (shading.ts). `?atmoDry=k` speeds drying up k
// times (look-dev); `__atmo.setRain(r)` / `__atmo.setWet(w)` pin them for fixed-camera sheets.
import * as THREE from 'three';

class SharedVec4 extends THREE.Vector4 {
  clone(): this {
    return this;
  }
}

/** x: rain rate now (0..1, 1 = about 40 mm/h), y: puddle fill 0..1, z: time (s, wraps), w: soak (porous darkening) 0..1 */
export const atmoP = new SharedVec4(0, 0, 0, 0);
/** x: film (gloss) 0..1, y: overcast 0..1, z: night 0..1, w: wind drift (m/s, along x) */
export const atmoQ = new SharedVec4(0, 0, 0, 0.6);
/** x: effects tier (0 low, 1 medium, 2 high), y..w: spare */
export const atmoR = new SharedVec4(1, 0, 0, 0);

export interface WeatherInput {
  /** 0..1 rain rate from live NEA weather or an override */
  rain: number;
  night: boolean;
}

let pinRain: number | null = null;
let overcast = 0;
let pinWet: number | null = null;
const dryK = (() => {
  try {
    const m = /[?&]atmoDry=([\d.]+)/.exec(location.search);
    return m ? Math.max(0.05, Number(m[1])) : 1;
  } catch {
    return 1;
  }
})();

/** pins the rain rate; a pinned rate is reached at once, with the sky already closed in (fixed-camera sheets) */
export function pinRainRate(r: number | null) {
  pinRain = r;
  if (r !== null) {
    atmoP.x = r;
    overcast = Math.min(1, r * 2.2);
    atmoQ.y = overcast;
  }
}
/** pins film, soak and puddles to w (a fixed wet street for sheets); null lets them follow the rain again */
export function pinWetness(w: number | null) {
  pinWet = w;
  if (w !== null) {
    atmoQ.x = w;
    atmoP.w = w;
    atmoP.y = w;
  }
}

/** sets film, soak and puddle level and lets them dry from there (sheets of a street drying) */
export function setWetState(film: number, soak: number, puddle: number) {
  pinWet = null;
  atmoQ.x = film;
  atmoP.w = soak;
  atmoP.y = puddle;
}

/** exponential approach of `v` to `target` with time constant `tau` (s) */
const toward = (v: number, target: number, dt: number, tau: number) => target + (v - target) * Math.exp(-dt / Math.max(1e-3, tau));

/** per frame */
export function stepWeather(dt: number, w: WeatherInput) {
  const rain = pinRain ?? w.rain;
  atmoP.x = toward(atmoP.x, rain, dt, 4); // showers start and stop over a few seconds
  atmoP.z = (atmoP.z + dt) % 3600;
  atmoQ.z = w.night ? 1 : 0;
  // the sky closes in before the rain and opens slowly after it
  overcast = toward(overcast, Math.min(1, rain * 2.2), dt, rain > overcast ? 20 : 240);
  atmoQ.y = overcast;
  if (pinWet !== null) return;
  const raining = atmoP.x > 0.03;
  const dry = (w.night ? 0.5 : 1) * dryK;
  if (raining) {
    const r = atmoP.x;
    atmoQ.x = toward(atmoQ.x, 1, dt, 45 / (0.3 + r));
    atmoP.w = toward(atmoP.w, 1, dt, 150 / (0.3 + r));
    atmoP.y = toward(atmoP.y, Math.min(1, 0.35 + r), dt, 600 / (0.3 + r));
  } else {
    atmoQ.x = toward(atmoQ.x, 0, dt, 420 / dry);
    atmoP.w = toward(atmoP.w, 0, dt, 900 / dry);
    atmoP.y = toward(atmoP.y, 0, dt, 1800 / dry);
  }
}

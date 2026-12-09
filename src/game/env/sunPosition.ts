// Solar ephemeris for Chinatown, Singapore: where the sun really is at a given instant.
//
// The NOAA Solar Calculator equations (Meeus, "Astronomical Algorithms", ch. 25 low-accuracy
// series, as used in https://gml.noaa.gov/grad/solcalc/). Accurate to about 0.01 degrees in
// position and under a minute in sunrise/sunset between 1900 and 2100, which is far finer
// than a shadow map can show. A computation, not data: nothing here is fetched.
//
// Game frame (src/game/chinatownGps.ts): x = metres WEST, z = metres NORTH, y up. That is a
// right-handed frame, so `direction` can be used as-is for a three.js DirectionalLight:
//   light.position.copy(target).addScaledVector(dir, distance)
//
// No dependency on three.js, so it can run in workers and tests.

/** Maxwell MRT / Chinatown play-area centre (the open-data layers' disc centre). */
export const CHINATOWN_LAT = 1.2805;
export const CHINATOWN_LNG = 103.8445;
/** Singapore Standard Time is UTC+8 all year (no daylight saving). */
export const SGT_OFFSET_MIN = 480;

export interface SunPosition {
  /** Degrees clockwise from true north (0 = N, 90 = E, 180 = S, 270 = W). */
  azimuthDeg: number;
  /** Degrees above the horizon, corrected for atmospheric refraction. Negative = below. */
  elevationDeg: number;
  /** Geometric elevation without refraction (for physically based sky models). */
  elevationTrueDeg: number;
  /** Unit vector from the ground TOWARDS the sun in the game frame (x west, y up, z north). */
  direction: { x: number; y: number; z: number };
  /** Solar declination, degrees. */
  declinationDeg: number;
  /** Equation of time, minutes (sundial minus clock). */
  equationOfTimeMin: number;
  /** Sun-earth distance in AU (for irradiance scaling, about +/-1.7 %). */
  distanceAU: number;
  /** True when the sun's upper limb is above the horizon (elevation > -0.833 deg). */
  isDay: boolean;
  /** Civil twilight: sun between -6 and -0.833 deg. */
  isTwilight: boolean;
}

export interface SunTimes {
  /** Date objects (absolute instants). null if the event does not happen (never at 1.3 deg N). */
  sunrise: Date | null;
  solarNoon: Date;
  sunset: Date | null;
  civilDawn: Date | null;
  civilDusk: Date | null;
  /** Elevation at solar noon, degrees (about 66 to 89 in Singapore). */
  noonElevationDeg: number;
}

const D2R = Math.PI / 180;
const R2D = 180 / Math.PI;

function julianCentury(date: Date): number {
  const jd = date.getTime() / 86400000 + 2440587.5;
  return (jd - 2451545) / 36525;
}

interface SolarCore {
  declRad: number;
  eqTimeMin: number;
  distAU: number;
}

function solarCore(t: number): SolarCore {
  const L0 = (280.46646 + t * (36000.76983 + t * 0.0003032)) % 360; // geometric mean longitude
  const M = 357.52911 + t * (35999.05029 - 0.0001537 * t); // mean anomaly
  const e = 0.016708634 - t * (0.000042037 + 0.0000001267 * t); // orbit eccentricity
  const Mr = M * D2R;
  const C = Math.sin(Mr) * (1.914602 - t * (0.004817 + 0.000014 * t))
    + Math.sin(2 * Mr) * (0.019993 - 0.000101 * t)
    + Math.sin(3 * Mr) * 0.000289; // equation of centre
  const trueLong = L0 + C;
  const trueAnom = M + C;
  const distAU = (1.000001018 * (1 - e * e)) / (1 + e * Math.cos(trueAnom * D2R));
  const omega = 125.04 - 1934.136 * t;
  const appLong = trueLong - 0.00569 - 0.00478 * Math.sin(omega * D2R);
  const eps0 = 23 + (26 + (21.448 - t * (46.815 + t * (0.00059 - t * 0.001813))) / 60) / 60;
  const eps = eps0 + 0.00256 * Math.cos(omega * D2R); // corrected obliquity
  const declRad = Math.asin(Math.sin(eps * D2R) * Math.sin(appLong * D2R));
  const y = Math.tan((eps / 2) * D2R) ** 2;
  const L0r = L0 * D2R;
  const eqTimeMin = 4 * R2D * (
    y * Math.sin(2 * L0r)
    - 2 * e * Math.sin(Mr)
    + 4 * e * y * Math.sin(Mr) * Math.cos(2 * L0r)
    - 0.5 * y * y * Math.sin(4 * L0r)
    - 1.25 * e * e * Math.sin(2 * Mr)
  );
  return { declRad, eqTimeMin, distAU };
}

/** Standard atmospheric refraction (NOAA), degrees to add to the geometric elevation. */
function refractionDeg(elevDeg: number): number {
  if (elevDeg > 85) return 0;
  const te = Math.tan(elevDeg * D2R);
  let arcsec: number;
  if (elevDeg > 5) arcsec = 58.1 / te - 0.07 / te ** 3 + 0.000086 / te ** 5;
  else if (elevDeg > -0.575) arcsec = 1735 + elevDeg * (-518.2 + elevDeg * (103.4 + elevDeg * (-12.79 + elevDeg * 0.711)));
  else arcsec = -20.774 / te;
  return arcsec / 3600;
}

/** Where the sun is at `date` (an absolute instant; defaults to now) seen from lat/lng. */
export function sunPosition(date: Date = new Date(), lat = CHINATOWN_LAT, lng = CHINATOWN_LNG): SunPosition {
  const t = julianCentury(date);
  const { declRad, eqTimeMin, distAU } = solarCore(t);
  const utcMin = (date.getTime() / 60000) % 1440;
  const trueSolarMin = (((utcMin + eqTimeMin + 4 * lng) % 1440) + 1440) % 1440;
  const hourAngle = trueSolarMin / 4 < 0 ? trueSolarMin / 4 + 180 : trueSolarMin / 4 - 180;
  const latR = lat * D2R;
  const haR = hourAngle * D2R;
  const cosZen = Math.min(1, Math.max(-1,
    Math.sin(latR) * Math.sin(declRad) + Math.cos(latR) * Math.cos(declRad) * Math.cos(haR)));
  const zenRad = Math.acos(cosZen);
  const elevTrue = 90 - zenRad * R2D;
  // Azimuth from north, clockwise.
  const az = (Math.atan2(Math.sin(haR), Math.cos(haR) * Math.sin(latR) - Math.tan(declRad) * Math.cos(latR)) * R2D + 180 + 360) % 360;
  const elev = elevTrue + refractionDeg(elevTrue);
  const elR = elev * D2R;
  const azR = az * D2R;
  const east = Math.sin(azR) * Math.cos(elR);
  const north = Math.cos(azR) * Math.cos(elR);
  return {
    azimuthDeg: az,
    elevationDeg: elev,
    elevationTrueDeg: elevTrue,
    direction: { x: -east, y: Math.sin(elR), z: north },
    declinationDeg: declRad * R2D,
    equationOfTimeMin: eqTimeMin,
    distanceAU: distAU,
    isDay: elev > -0.833,
    isTwilight: elev <= -0.833 && elev > -6,
  };
}

/** Sunrise, solar noon, sunset and civil twilight for the local (SGT) calendar day containing `date`. */
export function sunTimes(date: Date = new Date(), lat = CHINATOWN_LAT, lng = CHINATOWN_LNG): SunTimes {
  // The NOAA event times are minutes from 00:00 UTC of the same calendar date as the SGT day.
  const localMs = date.getTime() + SGT_OFFSET_MIN * 60000;
  const midnightUtcMs = Math.floor(localMs / 86400000) * 86400000;
  const at = (minutesUtcFromMidnight: number) => new Date(midnightUtcMs + minutesUtcFromMidnight * 60000);

  // Iterate twice so declination/equation of time are evaluated at the event, not at midnight.
  const noonUtcMin = (guess: number) => 720 - 4 * lng - solarCore(julianCentury(at(guess))).eqTimeMin;
  let noon = noonUtcMin(720);
  noon = noonUtcMin(noon);

  const eventMin = (zenithDeg: number, rising: boolean): number | null => {
    let m = noon;
    for (let i = 0; i < 3; i++) {
      const { declRad, eqTimeMin } = solarCore(julianCentury(at(m)));
      const latR = lat * D2R;
      const cosH = Math.cos(zenithDeg * D2R) / (Math.cos(latR) * Math.cos(declRad)) - Math.tan(latR) * Math.tan(declRad);
      if (cosH < -1 || cosH > 1) return null;
      const H = Math.acos(cosH) * R2D;
      m = 720 - 4 * (lng + (rising ? H : -H)) - eqTimeMin;
    }
    return m;
  };
  const toDate = (m: number | null) => (m == null ? null : at(m));
  const decl = solarCore(julianCentury(at(noon))).declRad * R2D;
  return {
    sunrise: toDate(eventMin(90.833, true)),
    solarNoon: at(noon),
    sunset: toDate(eventMin(90.833, false)),
    civilDawn: toDate(eventMin(96, true)),
    civilDusk: toDate(eventMin(96, false)),
    noonElevationDeg: 90 - Math.abs(lat - decl),
  };
}

/**
 * Build an absolute instant from a Singapore wall-clock time, e.g. sgtDate(2026, 12, 8, 15, 30).
 * Useful for photo mode or a "time of day" slider that should match the real sky.
 */
export function sgtDate(year: number, month: number, day: number, hour = 12, minute = 0): Date {
  return new Date(Date.UTC(year, month - 1, day, hour, minute) - SGT_OFFSET_MIN * 60000);
}

/** Current Singapore wall-clock hour as a fraction (0..24), whatever the player's own time zone. */
export function sgtHourNow(now: Date = new Date()): number {
  const m = (now.getTime() / 60000 + SGT_OFFSET_MIN) % 1440;
  return (m < 0 ? m + 1440 : m) / 60;
}

import { pagoda2026Covers } from './pagoda2026';
import { CJK_SANS } from './signs/cjk';
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

/**
 * Overhead street decorations in Chinatown, by season, following the accuracy spec (dated photos
 * 2023-2026; see SOURCES.md, "Chinatown overhead decorations"):
 *
 * - baseline (all year): on Pagoda, Trengganu, Temple and Sago St a sagging wire every 10-12 m at
 *   6-6.5 m, carrying a warm-white LED icicle curtain (about 60% of wires) or a multicolour LED garland
 *   (40%), a round lit medallion sign on every third wire, and now and then one or two red lanterns
 *   5-8 m apart. Some shops hang a red lantern or two at their own five-foot way. The night cast is warm
 *   white with coloured specks, never a red wash.
 * - Chinese New Year (CNY - 20 d to CNY + 28 d, SGT): the light-up is on the main roads (South Bridge
 *   Rd, New Bridge Rd, Eu Tong Sen St, Upper Cross St): spans every ~18 m with the year's zodiac
 *   medallion, gold coins and red cylinder lanterns. From CNY - 21 d to CNY eve the Festive Fair's
 *   striped tents fill the middle of Pagoda, Trengganu, Sago, Smith and Temple St (baseline overhead).
 * - Mid-Autumn (festival - 18 d to + 14 d): large themed pieces (moon, rabbit, lotus) and pastel lanterns on the main roads.
 *
 * ?season=baseline|cny|midautumn overrides the date (screenshots; &fair=0 hides the fair). Everything
 * is instanced or merged: a handful of draw calls per season.
 */

export type SeasonName = 'baseline' | 'cny' | 'midautumn';

/** CNY day 1 and Mid-Autumn, SGT (standard lunar tables; check before shipping). */
const CNY: Record<number, string> = { 2026: '2026-02-17', 2027: '2027-02-06', 2028: '2028-01-26', 2029: '2029-02-13', 2030: '2030-02-03' };
const MID_AUTUMN: Record<number, string> = { 2026: '2026-09-25', 2027: '2027-09-15', 2028: '2028-10-03' };
/** Zodiac of the lunar year that starts on CNY day 1 of the given Gregorian year. */
const ZODIAC: Record<number, string> = { 2026: '马', 2027: '羊', 2028: '猴', 2029: '鸡', 2030: '狗' };

export const SEASON_CONFIG = {
  baseline: {
    streets: ['Pagoda Street', 'Trengganu Street', 'Temple Street', 'Sago Street'],
    wireStep: [10, 12] as [number, number],
    wireY: [6.0, 6.5] as [number, number],
    sag: 0.4,
    icicleShare: 0.6,
    medallionEvery: 3,
    /** red lanterns per wire: probabilities of exactly 1 and of 2 (else none); 5-8 m apart */
    lantern1: 0.3,
    lantern2: 0.12,
    /** share of open shops in these streets with their own lantern(s) */
    shopLanterns: 0.22,
  },
  cny: {
    mainRoads: ['South Bridge Road', 'New Bridge Road', 'Eu Tong Sen Street', 'Upper Cross Street'],
    spanStep: 18,
    fairStreets: ['Pagoda Street', 'Trengganu Street', 'Sago Street', 'Smith Street', 'Temple Street'],
  },
  midautumn: { mainRoads: ['South Bridge Road', 'New Bridge Road', 'Eu Tong Sen Street', 'Upper Cross Street'], spanStep: 18 },
};

const DAY = 86400e3;
const sgtDay = (d: Date) => new Date(d.getTime() + 8 * 3600e3).toISOString().slice(0, 10);
const addDays = (iso: string, n: number) => new Date(Date.parse(iso + 'T00:00:00Z') + n * DAY).toISOString().slice(0, 10);

export interface SeasonState {
  season: SeasonName;
  /** Festive Fair tents up on the side streets */
  fair: boolean;
  /** zodiac character for the CNY light-up */
  zodiac: string;
}

/** The decorations for a date on the Singapore calendar (?season= overrides). */
export function seasonFor(now = new Date()): SeasonState {
  const search = typeof location !== 'undefined' ? location.search : '';
  const force = /[?&]season=(baseline|cny|midautumn)/.exec(search)?.[1] as SeasonName | undefined;
  const day = sgtDay(now);
  const y = Number(day.slice(0, 4));
  const inCny = [y, y + 1].find((yy) => CNY[yy] && day >= addDays(CNY[yy], -20) && day <= addDays(CNY[yy], 28));
  if (force === 'cny' || (!force && inCny)) {
    const yy = inCny ?? [y, y + 1].find((v) => CNY[v] && day <= addDays(CNY[v], 28)) ?? y + 1;
    const c = CNY[yy] ?? `${yy}-02-01`;
    const fair = force ? !/[?&]fair=0/.test(search) : day >= addDays(c, -21) && day < c;
    return { season: 'cny', fair, zodiac: ZODIAC[yy] ?? '春' };
  }
  const m = MID_AUTUMN[y];
  if (force === 'midautumn' || (!force && m && day >= addDays(m, -18) && day <= addDays(m, 14))) return { season: 'midautumn', fair: false, zodiac: '' };
  return { season: 'baseline', fair: false, zodiac: '' };
}

// ---------------------------------------------------------------------------------------------------
// Outputs for the lighting (GameEngine bakes them into the night field and the reflection glow map)

export interface DecorLight {
  x: number;
  z: number;
  h: number;
  color: THREE.Color;
  power: number;
}
/** Night-field sources: warm-white curtain light and faint coloured specks (filled by buildStreetLanterns). */
export const decorLights: DecorLight[] = [];
/** Overhead points that wet ground reflects, with their colour. */
export const glowPoints: DecorLight[] = [];

// ---------------------------------------------------------------------------------------------------
// Materials

const nightU = { value: 0 };
/** Lanterns: base and glow both take the instance colour. */
export const streetLanternMaterial = new THREE.MeshStandardMaterial({ color: '#ffffff', emissive: '#ffffff', emissiveIntensity: 0.18, roughness: 0.55 });
streetLanternMaterial.onBeforeCompile = (sh) => {
  sh.vertexShader = sh.vertexShader
    .replace('#include <common>', '#include <common>\nvarying vec3 slP;')
    .replace('#include <begin_vertex>', '#include <begin_vertex>\nslP = position;');
  sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 slP;').replace(
    '#include <emissivemap_fragment>',
    `#include <emissivemap_fragment>
    #if defined( USE_COLOR ) || defined( USE_INSTANCING_COLOR )
    totalEmissiveRadiance *= vColor.rgb;
    #endif
    float slA = atan(slP.z, slP.x);
    float slRib = 0.72 + 0.28 * smoothstep(0.0, 0.35, abs(sin(slA * 6.0)));
    float slEnd = 1.0 - smoothstep(0.12, 0.2, abs(slP.y));
    totalEmissiveRadiance *= slRib * (0.55 + 0.45 * slEnd);
    diffuseColor.rgb *= 0.85 + 0.15 * slRib;`
  );
};
streetLanternMaterial.customProgramCacheKey = () => 'streetLantern2';
const trimMaterial = new THREE.MeshStandardMaterial({ color: '#b8892b', roughness: 0.4, metalness: 0.6 });
// silk tassel: matte red, a touch darker than the lantern cloth
const tasselMaterial = new THREE.MeshStandardMaterial({ color: '#8e1010', roughness: 0.75 });
const wireMaterial = new THREE.MeshStandardMaterial({ color: '#1b1b1b', roughness: 0.7 });

/**
 * LED strings (icicle drops and garlands): unlit, a row of LEDs every 7 cm along `ledS`, each string's
 * colour in `ledC`. By day they read as thin pale cables; far away the dots blend to their average and
 * the strings thin out, so they never crawl or shimmer.
 */
const ledMaterial = new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, depthWrite: false, side: THREE.DoubleSide });
ledMaterial.onBeforeCompile = (sh) => {
  sh.uniforms.uLedNight = nightU;
  sh.vertexShader = sh.vertexShader
    .replace('#include <common>', '#include <common>\nattribute vec3 ledC;\nattribute float ledS;\nvarying vec3 vLedC;\nvarying float vLedS;\nvarying float vLedD;')
    .replace('#include <begin_vertex>', '#include <begin_vertex>\nvLedC = ledC; vLedS = ledS;')
    .replace('#include <project_vertex>', '#include <project_vertex>\nvLedD = -mvPosition.z;');
  sh.fragmentShader = sh.fragmentShader
    .replace('#include <common>', '#include <common>\nuniform float uLedNight;\nvarying vec3 vLedC;\nvarying float vLedS;\nvarying float vLedD;')
    .replace(
      '#include <color_fragment>',
      `#include <color_fragment>
      float ldot = 1.0 - smoothstep(0.12, 0.32, abs(fract(vLedS / 0.07) - 0.5));
      ldot = mix(ldot, 0.42, clamp((vLedD - 6.0) / 20.0, 0.0, 1.0));
      diffuseColor.rgb = mix(vec3(0.42, 0.42, 0.41), vLedC * 2.6 * ldot, uLedNight);
      // by day an unlit drop is a faint thread: at 9/d it drew as rain streaks across the towers (owner, 2026-12-10)
      diffuseColor.a = mix(clamp(4.0 / vLedD, 0.04, 0.45), clamp(30.0 / vLedD, 0.35, 1.0), uLedNight);`
    );
};
ledMaterial.customProgramCacheKey = () => 'zbLed1';

/** Lit sign faces (medallions, coins, the moon): emissive by night. */
const signMats: THREE.MeshStandardMaterial[] = [];

/** Day or night glow. */
export function setStreetLanternsNight(night: boolean) {
  nightU.value = night ? 1 : 0;
  streetLanternMaterial.emissiveIntensity = night ? 1.7 : 0.18;
  // lit from within, but well below the lamp lanterns: brighter and the bloom swells the disc
  for (const m of signMats) m.emissiveIntensity = night ? 0.55 : 0;
}

// ---------------------------------------------------------------------------------------------------
// Pieces

const R = 0.24;
const HH = 0.24;
/**
 * Red silk lantern on 12 bamboo/wire ribs: the cloth sags a little between ribs and carries faint
 * horizontal pleats; turned gilt caps top and bottom, a hanging ring, and a silk tassel (knot, cord and a
 * spray of strands). The shader in streetLanternMaterial darkens the ribs (12 = sin(a * 6) zeros).
 */
function lanternBody() {
  const pts: THREE.Vector2[] = [];
  const NR = 18;
  for (let i = 0; i <= NR; i++) {
    const t = i / NR;
    pts.push(new THREE.Vector2(R * (0.42 + 0.58 * Math.sin(Math.PI * t)), -HH + t * 2 * HH));
  }
  const g = new THREE.LatheGeometry(pts, 48);
  const p = g.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    const a = Math.atan2(z, x);
    const t = (y + HH) / (2 * HH);
    const sag = 1 - 0.045 * Math.sin(a * 6) ** 2 * Math.sin(Math.PI * t);
    const pleat = 1 + 0.006 * Math.sin(t * Math.PI * 16);
    p.setXYZ(i, x * sag * pleat, y, z * sag * pleat);
  }
  g.computeVertexNormals();
  return g;
}
function lanternTrim() {
  const turn = (prof: [number, number][], seg = 16) => new THREE.LatheGeometry(prof.map(([r, y]) => new THREE.Vector2(r, y)), seg);
  const rc = R * 0.42;
  // gilt caps: a flared collar over the cloth, a bead moulding and a flat top
  const capT = turn([[rc + 0.008, -0.012], [rc + 0.014, 0.0], [rc + 0.012, 0.02], [rc - 0.004, 0.03], [rc * 0.6, 0.042], [0.001, 0.045]]).translate(0, HH, 0);
  const capB = turn([[0.001, -0.045], [rc * 0.6, -0.042], [rc - 0.004, -0.03], [rc + 0.012, -0.02], [rc + 0.014, 0.0], [rc + 0.008, 0.012]]).translate(0, -HH, 0);
  const ring = new THREE.TorusGeometry(0.022, 0.004, 6, 14).translate(0, HH + 0.07, 0);
  const hook = new THREE.CylinderGeometry(0.005, 0.005, 0.3, 4).translate(0, HH + 0.24, 0);
  return mergeGeometries([capT, capB, ring, hook].map((x) => x.toNonIndexed()));
}
function lanternTassel() {
  const parts: THREE.BufferGeometry[] = [];
  const y0 = -HH - 0.045;
  parts.push(new THREE.CylinderGeometry(0.004, 0.004, 0.05, 4).translate(0, y0 - 0.025, 0));
  parts.push(new THREE.SphereGeometry(0.016, 8, 6).translate(0, y0 - 0.06, 0)); // knot
  parts.push(new THREE.CylinderGeometry(0.014, 0.017, 0.04, 8).translate(0, y0 - 0.09, 0)); // binding
  // strands fanning slightly out from the binding
  for (let k = 0; k < 10; k++) {
    const a = (k / 10) * Math.PI * 2;
    const L = 0.2 + 0.02 * Math.sin(k * 2.3);
    const st = new THREE.CylinderGeometry(0.0035, 0.0045, L, 3);
    st.translate(0, -L / 2, 0);
    st.rotateZ(0.06 * Math.cos(a));
    st.rotateX(0.06 * Math.sin(a));
    st.translate(0.009 * Math.cos(a), y0 - 0.11, 0.009 * Math.sin(a));
    parts.push(st);
  }
  return mergeGeometries(parts.map((x) => (x.index ? x.toNonIndexed() : x)));
}

/** A round sign face: rim, field and one character, or a coin's square hole (canvas, generated). */
function faceTexture(ch: string, field: string, rim: string, ink: string, coin = false, motif?: (g: CanvasRenderingContext2D, N: number) => void) {
  const N = 256;
  const cv = document.createElement('canvas');
  cv.width = cv.height = N;
  const g = cv.getContext('2d')!;
  g.fillStyle = rim;
  g.beginPath();
  g.arc(N / 2, N / 2, N / 2, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = field;
  g.beginPath();
  g.arc(N / 2, N / 2, N * 0.42, 0, Math.PI * 2);
  g.fill();
  if (coin) {
    g.fillStyle = ink;
    g.fillRect(N * 0.4, N * 0.4, N * 0.2, N * 0.2);
    g.strokeStyle = ink;
    g.lineWidth = 6;
    g.beginPath();
    g.arc(N / 2, N / 2, N * 0.36, 0, Math.PI * 2);
    g.stroke();
  } else if (motif) {
    g.fillStyle = ink;
    g.strokeStyle = ink;
    motif(g, N);
  } else if (ch) {
    g.fillStyle = ink;
    g.font = `bold ${Math.round(N * 0.5)}px ${CJK_SANS}`;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText(ch, N / 2, N / 2 + N * 0.02);
  }
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}
function signMaterial(tex: THREE.Texture) {
  const m = new THREE.MeshStandardMaterial({ map: tex, emissiveMap: tex, emissive: '#ffffff', emissiveIntensity: nightU.value ? 1.1 : 0, roughness: 0.5 });
  signMats.push(m);
  return m;
}

// ---------------------------------------------------------------------------------------------------

export interface StreetLanternOpts {
  scene: THREE.Scene;
  roads: { p: [number, number][]; n?: string }[];
  insideSolid: (x: number, z: number) => boolean;
  /** five-foot-way shop lights (shophouses.ts ffwLights): where shops may hang their own lantern */
  shopLights?: { x: number; z: number; h: number; power: number }[];
  colliders?: { minX: number; maxX: number; minZ: number; maxZ: number; src?: string }[];
  now?: Date;
}

interface Span {
  x0: number;
  z0: number;
  x1: number;
  z1: number;
  y: number;
  sag: number;
  ux: number;
  uz: number;
}
const wy = (s: Span, t: number) => s.y - s.sag * 4 * t * (1 - t);
const at = (s: Span, t: number) => new THREE.Vector3(s.x0 + (s.x1 - s.x0) * t, wy(s, t), s.z0 + (s.z1 - s.z0) * t);

export function buildStreetLanterns(o: StreetLanternOpts) {
  decorLights.length = 0;
  glowPoints.length = 0;
  const st = seasonFor(o.now);
  let seed = 7;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const up = new THREE.Vector3(0, 1, 0);
  const group = new THREE.Group();
  group.name = 'streetLanterns';

  const wires: THREE.BufferGeometry[] = [];
  const leds: THREE.BufferGeometry[] = [];
  const lanterns: { m: THREE.Matrix4; c: THREE.Color }[] = [];
  const signs = new Map<string, { mat: THREE.MeshStandardMaterial; r: number; ms: THREE.Matrix4[] }>();
  const addSign = (key: string, mk: () => THREE.MeshStandardMaterial, r: number, p: THREE.Vector3, ux: number, uz: number, hang = 0) => {
    // a drop rod from the wire to the top of the sign, so nothing floats
    if (hang > r + 0.02) {
      const rod = new THREE.CylinderGeometry(0.008, 0.008, hang - r, 4);
      rod.translate(p.x, p.y + r + (hang - r) / 2, p.z);
      wires.push(rod.index ? rod.toNonIndexed() : rod);
    }
    let e = signs.get(key);
    if (!e) signs.set(key, (e = { mat: mk(), r, ms: [] }));
    // the face looks along the street, to people walking down it
    const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), new THREE.Vector3(ux, 0, uz));
    e.ms.push(new THREE.Matrix4().compose(p, q, new THREE.Vector3(1, 1, 1)));
  };

  /** Walk out from the street centre to the facades (or give up past `max`). */
  const span = (cx: number, cz: number, ux: number, uz: number, max: number, y: number, sag: number): Span | null => {
    const nx = -uz, nz = ux;
    const reach = (sg: number) => {
      for (let d = 2; d <= max; d += 0.25) if (o.insideSolid(cx + nx * d * sg, cz + nz * d * sg)) return d - 0.15;
      return null;
    };
    const dl = reach(-1), dr = reach(1);
    if (dl == null || dr == null || dl + dr < 6) return null;
    return { x0: cx - nx * dl, z0: cz - nz * dl, x1: cx + nx * dr, z1: cz + nz * dr, y, sag, ux, uz };
  };
  const wireGeo = (s: Span) => {
    const SEG = 10;
    for (let k = 0; k < SEG; k++) {
      const a = at(s, k / SEG), b = at(s, (k + 1) / SEG);
      const g = new THREE.CylinderGeometry(0.007, 0.007, a.distanceTo(b), 3, 1, true);
      g.applyMatrix4(new THREE.Matrix4().compose(a.clone().add(b).multiplyScalar(0.5), new THREE.Quaternion().setFromUnitVectors(up, b.clone().sub(a).normalize()), new THREE.Vector3(1, 1, 1)));
      wires.push(g.toNonIndexed());
    }
  };
  /** Calls back every step[0]..step[1] metres along the named streets, where the centre is open. */
  const along = (names: string[], step: [number, number], cb: (cx: number, cz: number, ux: number, uz: number) => void) => {
    for (const road of o.roads) {
      if (!road.n || !names.includes(road.n)) continue;
      const p = road.p;
      let carry = step[0] / 2;
      for (let i = 0; i + 1 < p.length; i++) {
        const [ax, az] = p[i], [bx, bz] = p[i + 1];
        const L = Math.hypot(bx - ax, bz - az);
        if (L < 0.5) continue;
        const ux = (bx - ax) / L, uz = (bz - az) / L;
        let s = carry;
        for (; s < L; s += step[0] + rnd() * (step[1] - step[0])) {
          const cx = ax + ux * s, cz = az + uz * s;
          if (!o.insideSolid(cx, cz)) cb(cx, cz, ux, uz);
        }
        carry = s - L;
      }
    }
  };

  // ---- baseline overhead (the side streets, every season) --------------------------------------
  const B = SEASON_CONFIG.baseline;
  const warmLed = new THREE.Color(1.0, 0.74, 0.46);
  const garlandCols = [new THREE.Color(0.2, 1.0, 0.4), new THREE.Color(1.0, 0.3, 0.7), new THREE.Color(0.3, 0.5, 1.0), new THREE.Color(0.72, 0.32, 1.0)];
  const medChars = ['福', '吉', '春', '喜'];
  let wireN = 0;
  along(B.streets, B.wireStep, (cx, cz, ux, uz) => {
    const s = span(cx, cz, ux, uz, 12, B.wireY[0] + rnd() * (B.wireY[1] - B.wireY[0]), B.sag);
    if (!s) return;
    // the dated 2026 dressing (pagoda2026.ts) strings its own wires, curtains and medallions on its stretch
    if (pagoda2026Covers(cx, cz)) return;
    wireN++;
    wireGeo(s);
    const len = Math.hypot(s.x1 - s.x0, s.z1 - s.z0);
    if (rnd() < B.icicleShare) {
      // warm-white icicle curtain: drops every 12 cm, 0.3-0.8 m long
      const n = Math.floor(len / 0.12);
      for (let k = 1; k < n; k++) {
        const L = 0.3 + 0.5 * (0.5 + 0.5 * Math.sin(k * 2.1 + rnd() * 2));
        leds.push(drop(at(s, k / n), L, warmLed, s.ux, s.uz));
      }
      for (const t of [0.25, 0.5, 0.75]) {
        const p = at(s, t);
        decorLights.push({ x: p.x, z: p.z, h: p.y, color: warmLed, power: 0.05 });
        glowPoints.push({ x: p.x, z: p.z, h: p.y, color: warmLed, power: 0.5 });
      }
    } else {
      // multicolour garland along the wire
      leds.push(garland(s, garlandCols));
      for (const [i, t] of [0.3, 0.7].entries()) {
        const p = at(s, t);
        const c = garlandCols[(wireN + i) % 4];
        decorLights.push({ x: p.x, z: p.z, h: p.y, color: c, power: 0.025 });
        glowPoints.push({ x: p.x, z: p.z, h: p.y, color: c, power: 0.4 });
      }
    }
    if (wireN % B.medallionEvery === 0) {
      const ch = medChars[(wireN / B.medallionEvery) % medChars.length];
      const p = at(s, 0.5).add(new THREE.Vector3(0, -0.5, 0));
      addSign('med' + ch, () => signMaterial(faceTexture(ch, '#f4efe2', '#b3121b', '#b8862a')), 0.27, p, s.ux, s.uz, 0.5);
      glowPoints.push({ x: p.x, z: p.z, h: p.y, color: new THREE.Color(1, 0.85, 0.65), power: 0.35 });
    }
    // now and then a red lantern or two, 5-8 m apart
    const r = rnd();
    const nl = r < B.lantern2 ? 2 : r < B.lantern2 + B.lantern1 ? 1 : 0;
    const gap = 5 + rnd() * 3;
    for (let k = 0; k < nl && len > gap + 2; k++) {
      const t = nl === 1 ? 0.3 + rnd() * 0.4 : 0.5 + (k - 0.5) * (gap / len);
      // about 0.36 m across, the common hanging street lantern (it read oversized beside the 0.45 m lamp lanterns)
      const p = at(s, t).add(new THREE.Vector3(0, -0.4 - HH * 0.75, 0));
      lanterns.push({ m: new THREE.Matrix4().compose(p, new THREE.Quaternion().setFromAxisAngle(up, rnd() * 3), new THREE.Vector3(0.75, 0.75, 0.75)), c: new THREE.Color(0.75, 0.05, 0.04) });
      glowPoints.push({ x: p.x, z: p.z, h: p.y, color: new THREE.Color(1, 0.12, 0.05), power: 0.5 });
    }
  });
  // shops' own lanterns at their five-foot way, in the decorated streets only
  if (o.shopLights) {
    const near = (x: number, z: number) => o.roads.some((rd) => rd.n && B.streets.includes(rd.n) && rd.p.some((q, i) => i > 0 && segDist(x, z, rd.p[i - 1], q) < 14));
    for (const l of o.shopLights) {
      if (l.power < 0.85 || rnd() > B.shopLanterns || !near(l.x, l.z)) continue;
      const two = rnd() < 0.35;
      for (const dx of two ? [-0.45, 0.45] : [0]) {
        const p = new THREE.Vector3(l.x + dx, l.h - 0.35 - HH, l.z);
        lanterns.push({ m: new THREE.Matrix4().compose(p, new THREE.Quaternion().setFromAxisAngle(up, rnd() * 3), new THREE.Vector3(0.8, 0.8, 0.8)), c: new THREE.Color(0.72, 0.04, 0.035) });
        decorLights.push({ x: p.x, z: p.z, h: 2.4, color: new THREE.Color(1, 0.3, 0.15), power: 0.012 });
      }
    }
  }

  // ---- Chinese New Year: main-road light-up and the Festive Fair -------------------------------
  if (st.season === 'cny') {
    const C = SEASON_CONFIG.cny;
    const zodiac = st.zodiac;
    along(C.mainRoads, [C.spanStep, C.spanStep + 2], (cx, cz, ux, uz) => {
      const s = span(cx, cz, ux, uz, 20, 7.2, 0.6);
      if (!s) return;
      wireGeo(s);
      const mid = at(s, 0.5).add(new THREE.Vector3(0, -1.0, 0));
      addSign('zodiac' + zodiac, () => signMaterial(faceTexture(zodiac, '#b3121b', '#d4a32c', '#f2c94c')), 0.8, mid, s.ux, s.uz, 1.0);
      glowPoints.push({ x: mid.x, z: mid.z, h: mid.y, color: new THREE.Color(1, 0.5, 0.15), power: 0.8 });
      for (const t of [0.3, 0.7]) {
        const p = at(s, t).add(new THREE.Vector3(0, -0.8, 0));
        addSign('coin', () => signMaterial(faceTexture('', '#d9a93a', '#b8862a', '#5a1a10', true)), 0.55, p, s.ux, s.uz, 0.8);
      }
      for (const t of [0.15, 0.4, 0.6, 0.85]) {
        const p = at(s, t).add(new THREE.Vector3(0, -0.7, 0));
        lanterns.push({ m: new THREE.Matrix4().compose(p, new THREE.Quaternion(), new THREE.Vector3(1.0, 1.7, 1.0)), c: new THREE.Color(0.78, 0.06, 0.04) });
        glowPoints.push({ x: p.x, z: p.z, h: p.y, color: new THREE.Color(1, 0.15, 0.05), power: 0.6 });
      }
      decorLights.push({ x: mid.x, z: mid.z, h: 6, color: new THREE.Color(1, 0.55, 0.3), power: 0.05 });
    });
    if (st.fair) buildFair(o, group, rnd);
  }

  // ---- Mid-Autumn: themed pieces on the main roads -----------------------------------------------
  // After the 2025 light-up (Little Day Out / TTR Weekly 2025-09): a few large themed pieces per span (full moon,
  // rabbit, lotus) with big pastel lanterns, not a dense lantern canopy. Side streets keep the baseline.
  if (st.season === 'midautumn') {
    const M = SEASON_CONFIG.midautumn;
    const pastel = ['#f4a259', '#f6d55c', '#c8a2e0', '#f4a6c1', '#f2efe6', '#e8875f'].map((h) => new THREE.Color(h));
    const rabbit = (g: CanvasRenderingContext2D, N: number) => {
      g.beginPath(); g.ellipse(N * 0.52, N * 0.62, N * 0.2, N * 0.14, 0, 0, Math.PI * 2); g.fill();
      g.beginPath(); g.arc(N * 0.36, N * 0.48, N * 0.09, 0, Math.PI * 2); g.fill();
      for (const a of [-0.35, -0.1]) { g.beginPath(); g.ellipse(N * 0.33 + a * N * 0.1, N * 0.32, N * 0.03, N * 0.11, a, 0, Math.PI * 2); g.fill(); }
      g.beginPath(); g.arc(N * 0.71, N * 0.6, N * 0.04, 0, Math.PI * 2); g.fill();
    };
    const lotus = (g: CanvasRenderingContext2D, N: number) => {
      for (const a of [-0.9, -0.45, 0, 0.45, 0.9]) {
        g.save(); g.translate(N * 0.5, N * 0.66); g.rotate(a);
        g.beginPath(); g.ellipse(0, -N * 0.16, N * 0.07, N * 0.17, 0, 0, Math.PI * 2); g.fill();
        g.restore();
      }
    };
    const pieces: [string, () => THREE.MeshStandardMaterial][] = [
      ['maMoon', () => signMaterial(faceTexture('', '#d9c99c', '#c2a96e', '#d9c99c'))],
      ['maRabbit', () => signMaterial(faceTexture('', '#f3e6c4', '#d9a93a', '#fbfaf5', false, rabbit))],
      ['maLotus', () => signMaterial(faceTexture('', '#f6eccb', '#c8a2e0', '#e98fb0', false, lotus))],
    ];
    let k = 0;
    along(M.mainRoads, [M.spanStep, M.spanStep + 2], (cx, cz, ux, uz) => {
      const s = span(cx, cz, ux, uz, 20, 7.0, 0.5);
      if (!s) return;
      wireGeo(s);
      const [key, mk] = pieces[k % pieces.length];
      const mid = at(s, 0.5).add(new THREE.Vector3(0, -1.1, 0));
      addSign(key, mk, 0.85, mid, s.ux, s.uz, 1.1);
      glowPoints.push({ x: mid.x, z: mid.z, h: mid.y, color: new THREE.Color(1, 0.92, 0.72), power: 0.6 });
      for (const [j, t] of [0.25, 0.75].entries()) {
        const p = at(s, t).add(new THREE.Vector3(0, -0.6 - HH * 1.3, 0));
        const c = pastel[(k * 2 + j) % pastel.length].clone().multiplyScalar(0.8);
        lanterns.push({ m: new THREE.Matrix4().compose(p, new THREE.Quaternion(), new THREE.Vector3(1.4, 1.4, 1.4)), c });
        glowPoints.push({ x: p.x, z: p.z, h: p.y, color: c, power: 0.45 });
      }
      decorLights.push({ x: mid.x, z: mid.z, h: 6, color: new THREE.Color(1, 0.85, 0.65), power: 0.035 });
      k++;
    });
  }

  // ---- assemble ---------------------------------------------------------------------------------
  if (wires.length) {
    const wg = mergeGeometries(wires);
    for (const w of wires) w.dispose();
    const m = new THREE.Mesh(wg, wireMaterial);
    m.name = 'streetLanternWires';
    group.add(m);
  }
  if (leds.length) {
    const lg = mergeGeometries(leds);
    for (const l of leds) l.dispose();
    const m = new THREE.Mesh(lg, ledMaterial);
    m.name = 'streetLanternLeds';
    m.renderOrder = 2;
    group.add(m);
  }
  if (lanterns.length) {
    const body = new THREE.InstancedMesh(lanternBody(), streetLanternMaterial, lanterns.length);
    const trim = new THREE.InstancedMesh(lanternTrim(), trimMaterial, lanterns.length);
    const tas = new THREE.InstancedMesh(lanternTassel(), tasselMaterial, lanterns.length);
    lanterns.forEach((l, i) => {
      body.setMatrixAt(i, l.m);
      trim.setMatrixAt(i, l.m);
      tas.setMatrixAt(i, l.m);
      body.setColorAt(i, l.c);
    });
    body.castShadow = trim.castShadow = true;
    body.name = 'streetLanternBodies';
    trim.name = 'streetLanternTrim';
    tas.name = 'streetLanternTassels';
    body.computeBoundingSphere();
    trim.computeBoundingSphere();
    tas.computeBoundingSphere();
    group.add(body, trim, tas);
  }
  const rim = new THREE.MeshStandardMaterial({ color: '#b8862a', roughness: 0.45, metalness: 0.5 });
  for (const [key, e] of signs) {
    const g = new THREE.CylinderGeometry(e.r, e.r, 0.05, 28).rotateX(Math.PI / 2);
    const im = new THREE.InstancedMesh(g, [rim, e.mat, e.mat], e.ms.length);
    e.ms.forEach((m, i) => im.setMatrixAt(i, m));
    im.name = 'streetLanternSign_' + key;
    im.computeBoundingSphere();
    group.add(im);
  }
  o.scene.add(group);
  return { group, lanterns: lanterns.length, wires: wireN, season: st.season, fair: st.fair, zodiac: st.zodiac };
}

function segDist(x: number, z: number, a: [number, number], b: [number, number]) {
  const dx = b[0] - a[0], dz = b[1] - a[1];
  const L2 = dx * dx + dz * dz || 1;
  const t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / L2));
  return Math.hypot(x - a[0] - dx * t, z - a[1] - dz * t);
}

/** One icicle drop: two crossed thin quads from `top` down L metres. */
function drop(top: THREE.Vector3, L: number, c: THREE.Color, ux: number, uz: number) {
  // (8 mm half-width read as bright 2 px bars across the towers at the v04 photo's 62 mm lens; real drops are a 2 mm
  // wire with 5 mm bulbs, a faint dark hairline against the sky in the photo)
  const w = 0.004;
  const pos: number[] = [], col: number[] = [], s: number[] = [];
  for (const [ax, az] of [[ux, uz], [-uz, ux]]) {
    for (const [d, y] of [[-w, 0], [w, 0], [w, -L], [-w, 0], [w, -L], [-w, -L]]) {
      pos.push(top.x + ax * d, top.y + y, top.z + az * d);
      col.push(c.r, c.g, c.b);
      s.push(-y);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('ledC', new THREE.Float32BufferAttribute(col, 3));
  g.setAttribute('ledS', new THREE.Float32BufferAttribute(s, 1));
  return g;
}

/** A multicolour LED rope along a span: colour changes every 35 cm. */
function garland(s: Span, cols: THREE.Color[]) {
  const len = Math.hypot(s.x1 - s.x0, s.z1 - s.z0);
  const n = Math.max(4, Math.round(len / 0.35));
  const pos: number[] = [], col: number[] = [], sv: number[] = [];
  const w = 0.012;
  for (let k = 0; k < n; k++) {
    const a = at(s, k / n), b = at(s, (k + 1) / n);
    const c = cols[k % cols.length];
    const s0 = (k / n) * len, s1 = ((k + 1) / n) * len;
    // a flat ribbon, doubled (vertical and horizontal) so it never goes edge-on
    for (const [ox, oy, oz] of [[0, w, 0], [-s.uz * w, 0, s.ux * w]]) {
      const v: [THREE.Vector3, number, number][] = [[a, -1, s0], [b, -1, s1], [b, 1, s1], [a, -1, s0], [b, 1, s1], [a, 1, s0]];
      for (const [p, sg, ss] of v) {
        pos.push(p.x + ox * sg, p.y - 0.03 + oy * sg, p.z + oz * sg);
        col.push(c.r, c.g, c.b);
        sv.push(ss);
      }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('ledC', new THREE.Float32BufferAttribute(col, 3));
  g.setAttribute('ledS', new THREE.Float32BufferAttribute(sv, 1));
  return g;
}

/** Festive Fair: two back-to-back rows of striped tents down the middle of each fair street. */
function buildFair(o: StreetLanternOpts, group: THREE.Group, rnd: () => number) {
  const C = SEASON_CONFIG.cny;
  const stripes = (a: string, b: string) => {
    const cv = document.createElement('canvas');
    cv.width = 64;
    cv.height = 8;
    const g = cv.getContext('2d')!;
    for (let i = 0; i < 8; i++) {
      g.fillStyle = i % 2 ? b : a;
      g.fillRect(i * 8, 0, 8, 8);
    }
    const t = new THREE.CanvasTexture(cv);
    t.colorSpace = THREE.SRGBColorSpace;
    t.wrapS = THREE.RepeatWrapping;
    t.anisotropy = 8;
    return t;
  };
  // pitched roof 3 x 2.6 m, ridge along local x at 2.8 m, eaves at 2.3 m, with valances
  const roofGeo = mergeGeometries(
    [
      new THREE.PlaneGeometry(3, 1.42).rotateX(-Math.PI / 2 + 0.36).translate(0, 2.55, 0.62),
      new THREE.PlaneGeometry(3, 1.42).rotateX(-Math.PI / 2 - 0.36).translate(0, 2.55, -0.62),
      new THREE.PlaneGeometry(3, 0.22).translate(0, 2.2, 1.3),
      new THREE.PlaneGeometry(3, 0.22).rotateY(Math.PI).translate(0, 2.2, -1.3),
    ].map((g) => g.toNonIndexed())
  );
  const poleGeo = mergeGeometries(
    [[-1.45, -1.25], [1.45, -1.25], [-1.45, 1.25], [1.45, 1.25]].map(([x, z]) => new THREE.BoxGeometry(0.05, 2.3, 0.05).translate(x, 1.15, z).toNonIndexed())
  );
  const sets: { m: THREE.Matrix4[]; mat: THREE.MeshStandardMaterial }[] = [
    { m: [], mat: new THREE.MeshStandardMaterial({ map: stripes('#c8202a', '#f3efe6'), side: THREE.DoubleSide, roughness: 0.8 }) },
    { m: [], mat: new THREE.MeshStandardMaterial({ map: stripes('#2559a8', '#f3efe6'), side: THREE.DoubleSide, roughness: 0.8 }) },
  ];
  const poles: THREE.Matrix4[] = [];
  for (const road of o.roads) {
    if (!road.n || !C.fairStreets.includes(road.n)) continue;
    const p = road.p;
    for (let i = 0; i + 1 < p.length; i++) {
      const [ax, az] = p[i], [bx, bz] = p[i + 1];
      const L = Math.hypot(bx - ax, bz - az);
      if (L < 10) continue;
      const ux = (bx - ax) / L, uz = (bz - az) / L;
      const yaw = Math.atan2(-uz, ux);
      for (let s = 5; s < L - 5; s += 3.1) {
        if (rnd() < 0.12) continue; // a gap now and then
        for (const side of [-1, 1]) {
          const x = ax + ux * s - uz * side * 1.35, z = az + uz * s + ux * side * 1.35;
          if (o.insideSolid(x, z)) continue;
          const m = new THREE.Matrix4().compose(new THREE.Vector3(x, 0.02, z), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), yaw), new THREE.Vector3(1, 1, 1));
          sets[rnd() < 0.6 ? 0 : 1].m.push(m);
          poles.push(m);
          o.colliders?.push({ minX: x - 1.3, maxX: x + 1.3, minZ: z - 1.3, maxZ: z + 1.3, src: 'fairTent' });
        }
      }
    }
  }
  for (const s of sets) {
    if (!s.m.length) continue;
    const im = new THREE.InstancedMesh(roofGeo, s.mat, s.m.length);
    s.m.forEach((m, i) => im.setMatrixAt(i, m));
    im.castShadow = im.receiveShadow = true;
    im.name = 'fairTents'; // (not 'streetLantern...': the tents are cover in the AO and GI bakes)
    im.computeBoundingSphere();
    group.add(im);
  }
  if (poles.length) {
    const im = new THREE.InstancedMesh(poleGeo, new THREE.MeshStandardMaterial({ color: '#9aa0a6', roughness: 0.5, metalness: 0.6 }), poles.length);
    poles.forEach((m, i) => im.setMatrixAt(i, m));
    im.name = 'fairTentPoles';
    im.computeBoundingSphere();
    group.add(im);
  }
}

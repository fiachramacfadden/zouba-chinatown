import * as THREE from 'three';
import { loadTexture } from '../ktx';
import { lathe, Mesher, ObjectLod, rbox, roundSection, RT, sweepYZ, type DetailObject, type Part, type Rect } from './kit';
import { objectMaterial } from './materials';

/**
 * Standard galvanised street-lighting column (arterial roads), rebuilt from the columns that stand
 * in the background of the look-only vehicle photographs (docs/objects/notes/stdLamp.md): an
 * octagonal hot-dip galvanised shaft in three lengths (a short stout base length, a lower length to
 * 2.8 m, a tapering upper length; each sleeved into the one below with a visible shoulder), the
 * foot painted black, a maroon number label at 1.57 m, and at the top a round tube let into the
 * shaft's top that bends through a quarter circle of 0.9 m radius into a slightly rising outreach arm with
 * a slim flat LED lantern at its tip (photocell on top, flat glass underneath). No flange or
 * holding-down bolts show in the photographs: the column goes straight into the ground.
 * Not in any photograph, and kept generic: the service door (on the footway side) and its lock.
 *
 * The lantern keeps the place of the earlier model (so the game's lens mesh still sits under it):
 * shell from z = 1.4 to 2.18 m at 9.84 m. With `led: true` the object brings its own LED board and
 * flat glass (parts slampLed, slampGlass) and a night state; the game's lens mesh is then not needed.
 *
 * Local frame: base centre at the origin, arm along +z (and -z when twin), door facing -z, number
 * label facing +x.
 * Triangles (single arm, with led): LOD 0 3,920; LOD 1 852; LOD 2 98 (twin arm 6,484 / 1,358 / 164).
 * Textures: one 1024 set `slamp` (albedo, normal, ORM), the shared galvanised detail tile, and a
 * 256 map of label figures for the per-column number decals.
 */
export const SLAMP_RECTS = {
  shaftLo: [0, 0, 400, 700],
  shaftHi: [404, 0, 100, 1024],
  flange: [0, 704, 400, 160],
  collar: [0, 868, 400, 60],
  weld: [0, 932, 400, 28],
  door: [508, 0, 200, 420],
  bolt: [508, 424, 96, 96],
  lock: [608, 424, 96, 96],
  arm: [508, 524, 516, 48],
  lanTop: [508, 576, 516, 220],
  lanBot: [508, 800, 516, 220],
  spigot: [712, 0, 312, 100],
  cell: [712, 104, 150, 150],
  label: [866, 104, 60, 316],
} satisfies Record<string, Rect>;

const H = 9.6;
type Q = 0 | 1 | 2;
const OCT = Math.cos(Math.PI / 8);
/**
 * The shaft: across-flats width at a height. Base length 185 mm to 0.40 m; lower length 170 mm
 * tapering to 165 at 2.80 m; upper length 145 mm tapering to 120 where the arm tube goes in.
 */
export const SLAMP_SHAFT = { base: 0.4, joint: 2.8, top: H - 1.0, armStart: H - 0.75, bend: 0.9 };
const afAt = (y: number) => (y < SLAMP_SHAFT.base ? 0.185 : y < SLAMP_SHAFT.joint ? 0.17 - 0.005 * ((y - SLAMP_SHAFT.base) / 2.4) : 0.145 - 0.025 * Math.min(1, (y - SLAMP_SHAFT.joint) / (SLAMP_SHAFT.top - SLAMP_SHAFT.joint)));
/** corner radius of the octagon at a height */
const rc = (y: number) => afAt(y) / 2 / OCT;
export const SLAMP_DOOR = { y0: 0.62, y1: 1.08, half: 0.03 };
/** number label on the +x flat: centre height, size; one figure per `pitch` from the top */
export const SLAMP_NUMBER = { y: 1.57, w: 0.068, h: 0.33, top: 1.665, pitch: 0.095, figW: 0.05, figH: 0.082 };
/** the lantern: where its shell starts (local to the column), its length and its tilt */
const LAN = { y: H + 0.24, z: 1.4, L: 0.78, tilt: -0.09, bottom: -0.055 };
const lanM = (s: number) => new THREE.Matrix4().makeTranslation(0, LAN.y, s * LAN.z).multiply(new THREE.Matrix4().makeRotationY(s < 0 ? Math.PI : 0)).multiply(new THREE.Matrix4().makeRotationX(LAN.tilt));
/** the LED window in the lantern's underside (lantern frame: x across, z along) */
const WIN = { z0: 0.23, z1: 0.7, half: 0.098 };
const winCentre = (s: number): [number, number, number] => { const v = new THREE.Vector3(0, LAN.bottom, (WIN.z0 + WIN.z1) / 2).applyMatrix4(lanM(s)); return [v.x, v.y, v.z]; };
/**
 * Where the light comes from: the centre of each lantern's LED window (local frame, metres; `b`
 * exists on twin-arm columns only), its colour and the reach of its pool at full height.
 */
export const SLAMP_LIGHTS = { a: winCentre(1), b: winCentre(-1), color: '#fff1dc', kelvin: 4000, poolRadius: 14 };

/** centre line of the arm tube: up the spigot, a quarter bend, then the outreach rising 5 degrees */
function armPath(s: number, n: number): THREE.Vector3[] {
  const pts: THREE.Vector3[] = [];
  const y0 = SLAMP_SHAFT.armStart, R = SLAMP_SHAFT.bend, a1 = (85 * Math.PI) / 180;
  const straight = SLAMP_SHAFT.armStart - SLAMP_SHAFT.top + 0.12, arc = R * a1, out = (1.45 - R * (1 - Math.cos(a1))) / Math.cos(Math.PI / 2 - a1);
  const total = straight + arc + out;
  for (let i = 0; i <= n; i++) {
    const d = (i / n) * total;
    if (d < straight) pts.push(new THREE.Vector3(0, SLAMP_SHAFT.top - 0.12 + d, 0));
    else if (d < straight + arc) { const a = (d - straight) / R; pts.push(new THREE.Vector3(0, y0 + R * Math.sin(a), s * R * (1 - Math.cos(a)))); }
    else { const e = d - straight - arc; pts.push(new THREE.Vector3(0, y0 + R * Math.sin(a1) + e * Math.cos(a1), s * (R * (1 - Math.cos(a1)) + e * Math.sin(a1)))); }
  }
  return pts;
}

function build(q: Q, twin: boolean): THREE.BufferGeometry {
  const m = new Mesher();
  const R = SLAMP_RECTS;
  // flats face +-x, +-z and the diagonals
  const oct = { seg: 8, sub: 1, facets: true, seam: Math.PI / 8 } as const;
  const S = SLAMP_SHAFT;
  if (q === 2) {
    lathe(m, [[rc(0.1), 0], [rc(0.1), S.base]], R.flange, { ...oct, seg: 4, seam: Math.PI / 4 });
    lathe(m, [[rc(1), S.base], [rc(2), S.joint]], R.shaftLo, oct);
    lathe(m, [[rc(S.joint), S.joint], [rc(S.top), S.top]], R.shaftHi, { ...oct, seg: 4, seam: Math.PI / 4 });
  } else {
    // base length, with the shoulder where the lower length sits in it
    lathe(m, [[rc(0.1), 0], [rc(0.1), S.base - 0.012, 's'], [rc(1) + 0.0035, S.base, 's'], [rc(1) + 0.0005, S.base + 0.004]], R.flange, oct);
    lathe(m, [[rc(S.base), S.base], [rc(S.joint - 0.01), S.joint]], R.shaftLo, oct);
    // the upper length is sleeved into the lower one: a swaged shoulder and a seal bead
    lathe(m, [[rc(S.joint - 0.01), S.joint, 's'], [rc(S.joint - 0.01) - 0.002, S.joint + 0.006, 's'], [rc(S.joint + 0.01) + 0.004, S.joint + 0.02, 's'], [rc(S.joint + 0.01), S.joint + 0.026]], R.collar, oct);
    lathe(m, [[rc(S.joint + 0.01), S.joint + 0.026], [rc(S.top), S.top]], R.shaftHi, oct);
    // mortar haunch round the foot where it goes through the paving
    lathe(m, [[rc(0) + 0.028, 0, 's'], [rc(0) + 0.018, 0.008], [rc(0) + 0.004, 0.014], [rc(0) - 0.002, 0.015]], R.weld, { seg: q === 0 ? 24 : 10, sub: q === 0 ? 2 : 1, radial: q === 0 ? (a, _y, r) => r + 0.003 * Math.sin(a * 5 + 1) + 0.0015 * Math.sin(a * 13) : undefined });
    // service door on the footway side (-z): a flush plate on the flat, 2.5 mm proud
    const D = SLAMP_DOOR, n = q === 0 ? 6 : 1;
    m.grid(n, n, (u, v, out) => {
      const y = D.y0 + v * (D.y1 - D.y0);
      const e = Math.min(u, 1 - u) * D.half * 2, e2 = Math.min(v, 1 - v) * (D.y1 - D.y0);
      const proud = q === 0 ? 0.0025 * Math.min(1, Math.min(e, e2) / 0.004) : 0.002;
      out.set(D.half - u * D.half * 2, y, -(afAt(y) / 2 + proud));
    }, R.door, D.half * 2, D.y1 - D.y0);
    // number label on the +x flat
    const N = SLAMP_NUMBER;
    rbox(m, 0.0016, N.h, N.w, 0.0006, R.label, RT(afAt(N.y) / 2 + 0.0008, N.y, 0), { seg: 1 });
  }
  if (q === 0) {
    // door lock (triangular key) and hinge pins
    let f = m.vertexCount;
    lathe(m, [[0.009, 0], [0.009, 0.003, 's'], [0.0078, 0.004, 's'], [0.0052, 0.004, 's'], [0.0046, 0.001, 's'], [0.0005, 0.001]], R.lock, { seg: 14, sub: 1 });
    m.transform(f, RT(0, SLAMP_DOOR.y1 - 0.05, -afAt(1.03) / 2 - 0.0025, -Math.PI / 2, 0, 0));
    f = m.vertexCount;
    lathe(m, [[0.009, 0], [0.009, 0.003, 's'], [0.0078, 0.004, 's'], [0.0052, 0.004, 's'], [0.0046, 0.001, 's'], [0.0005, 0.001]], R.lock, { seg: 14, sub: 1 });
    m.transform(f, RT(0, SLAMP_DOOR.y0 + 0.05, -afAt(0.67) / 2 - 0.0025, -Math.PI / 2, 0, 0));
  }
  // cap: the octagon closes onto the round spigot the arm tube slips over
  const rTop = rc(S.top);
  if (q < 2) lathe(m, [[rTop, S.top, 's'], [rTop - 0.004, S.top + 0.01], [0.044, S.top + 0.03], [0.04, S.top + 0.034]], R.spigot, { seg: q === 0 ? 24 : 8, sub: 1 });
  for (const s of twin ? [1, -1] : [1]) {
    // arm tube, 76 mm where it enters the shaft, 60 mm at the lantern
    const path = armPath(s, q === 0 ? 40 : q === 1 ? 12 : 5);
    sweepYZ(m, path, roundSection(0.038, q === 0 ? 14 : q === 1 ? 8 : 4), R.arm, { caps: false, scale: (t) => 1 - 0.21 * Math.min(1, t / 0.9) });
    if (q === 0 && s === 1) {
      // the socket's rolled end and its two rows of set screws
      lathe(m, [[0.038, S.top + 0.03, 's'], [0.044, S.top + 0.034], [0.044, S.top + 0.052], [0.038, S.top + 0.056]], R.bolt, { seg: 20, sub: 1 });
      for (const y of [S.top + 0.07, S.top + 0.16]) for (let k = 0; k < 3; k++) {
        const f = m.vertexCount;
        lathe(m, [[0.007, 0], [0.007, 0.004, 's'], [0.004, 0.005, 's'], [0.0005, 0.005]], R.lock, { seg: 6, sub: 1 });
        m.transform(f, new THREE.Matrix4().makeRotationY(0.5 + (k * Math.PI * 2) / 3).multiply(RT(0, y, 0.0375, Math.PI / 2, 0, 0)));
      }
    }
    // lantern: 0.78 m shell, wide at the front, narrowing into the spigot entry; a low crowned top
    // with cooling fins over the driver, flat underneath
    const L = LAN.L, nu = q === 0 ? 24 : q === 1 ? 8 : 3, nv = q === 0 ? 12 : q === 1 ? 6 : 2;
    const half = (u: number) => 0.062 + (0.17 - 0.062) * Math.sin(Math.min(1, u * 1.25) * Math.PI / 2) * (u > 0.86 ? Math.sqrt(Math.max(0, 1 - ((u - 0.86) / 0.14) ** 2)) * 0.5 + 0.5 : 1);
    const from = m.vertexCount;
    const shell = (top: boolean) =>
      m.grid(nu, nv, (u, v, out) => {
        u = Math.min(1, Math.max(0, u)); v = Math.min(1, Math.max(0, v));
        const x = (v * 2 - 1) * half(u);
        const c = Math.sqrt(Math.max(0, 1 - (v * 2 - 1) ** 2));
        const nose = u > 0.9 ? Math.sqrt(Math.max(0, 1 - ((u - 0.9) / 0.1) ** 2)) : 1;
        const fin = top && q === 0 && u > 0.1 && u < 0.46 ? 0.006 * Math.max(0, Math.sin(u * 140)) * c : 0;
        const y = top ? (0.02 + 0.045 * c * (0.6 + 0.4 * Math.sin(Math.min(1, u * 1.6) * Math.PI / 2))) * nose + fin : LAN.bottom * Math.pow(c, 0.2) * nose;
        out.set(top ? x : -x, y, u * L);
      }, top ? R.lanTop : R.lanBot, L, 0.36);
    shell(true);
    shell(false);
    if (q < 2) {
      // photocell on its socket, on top over the driver
      lathe(m, [[0.03, 0.06, 's'], [0.034, 0.064, 's'], [0.034, 0.072, 's'], [0.031, 0.076], [0.031, 0.108], [0.026, 0.118], [0.0006, 0.121]], R.cell, { seg: q === 0 ? 16 : 6, sub: 1, at: [0, 0, 0.17] });
      // the arm enters through a clamp collar
      const f = m.vertexCount;
      lathe(m, [[0.034, -0.06, 's'], [0.04, -0.055], [0.04, 0.03, 's'], [0.06, 0.05]], R.spigot, { seg: q === 0 ? 16 : 8, sub: 1 });
      m.transform(f, RT(0, 0, 0, Math.PI / 2, 0, 0));
    }
    m.transform(from, lanM(s));
  }
  return m.build();
}

/** The LED board behind the glass: uv 0..1 over the window (the shader draws the emitters). */
function buildLed(_q: Q, twin: boolean): THREE.BufferGeometry {
  const m = new Mesher(256);
  for (const s of twin ? [1, -1] : [1]) {
    const from = m.vertexCount, y = LAN.bottom - 0.002;
    m.quad(new THREE.Vector3(-WIN.half, y, WIN.z0), new THREE.Vector3(WIN.half, y, WIN.z0), new THREE.Vector3(WIN.half, y, WIN.z1), new THREE.Vector3(-WIN.half, y, WIN.z1), [0, 0, 256, 256]);
    m.transform(from, lanM(s));
  }
  return m.build();
}
/** The flat glass over the LED board, in its gasket (close-up level only). */
function buildGlass(twin: boolean): THREE.BufferGeometry {
  const m = new Mesher(256);
  for (const s of twin ? [1, -1] : [1]) {
    const from = m.vertexCount, y = LAN.bottom - 0.0055, e = 0.008;
    m.quad(new THREE.Vector3(-WIN.half - e, y, WIN.z0 - e), new THREE.Vector3(WIN.half + e, y, WIN.z0 - e), new THREE.Vector3(WIN.half + e, y, WIN.z1 + e), new THREE.Vector3(-WIN.half - e, y, WIN.z1 + e), [0, 0, 256, 256]);
    m.transform(from, lanM(s));
  }
  return m.build();
}

/** One figure of the column's number on the label, at the top place (move down by SLAMP_NUMBER.pitch per place). */
function buildDigit(d: number): THREE.BufferGeometry {
  const m = new Mesher(256);
  const N = SLAMP_NUMBER, x = afAt(N.y) / 2 + 0.002;
  m.quad(new THREE.Vector3(x, N.top - N.figH / 2, N.figW / 2), new THREE.Vector3(x, N.top - N.figH / 2, -N.figW / 2), new THREE.Vector3(x, N.top + N.figH / 2, -N.figW / 2), new THREE.Vector3(x, N.top + N.figH / 2, N.figW / 2), [(d % 5) * 51, Math.floor(d / 5) * 128, 51, 128]);
  return m.build();
}

const cache = new Map<string, THREE.BufferGeometry>();
const cached = (k: string, f: () => THREE.BufferGeometry) => cache.get(k) ?? (cache.set(k, f()), cache.get(k)!);
export function stdLampGeometry(q: Q, twin: boolean) {
  return cached(`b${q}${twin}`, () => build(q, twin));
}
export const stdLampLedGeometry = (q: Q, twin: boolean) => cached(`l${q}${twin}`, () => buildLed(q, twin));

let ledMat: THREE.MeshStandardMaterial | null = null;
let glassMat: THREE.MeshStandardMaterial | null = null;
let digitMat: THREE.MeshStandardMaterial | null = null;
const LED_COLOR = new THREE.Color(SLAMP_LIGHTS.color);

function ledMaterials() {
  if (!ledMat) {
    // the board: white solder mask with rows of emitters under small lenses; on, each lens is a hot spot
    ledMat = new THREE.MeshStandardMaterial({ color: '#d9dad6', emissive: LED_COLOR, emissiveIntensity: 0, roughness: 0.4, metalness: 0 });
    ledMat.name = 'obj:slamp:led';
    ledMat.defines = { USE_UV: '' };
    ledMat.onBeforeCompile = (sh) => {
      sh.fragmentShader = sh.fragmentShader
        .replace(
          '#include <map_fragment>',
          `#include <map_fragment>
           vec2 ledG = vUv * vec2( 4.0, 9.0 );
           vec2 ledC = fract( ledG ) - 0.5;
           float ledR = dot( ledC, ledC );
           float ledLens = 1.0 - smoothstep( 0.1, 0.13, ledR );
           float ledDot = exp( - ledR * 60.0 );
           diffuseColor.rgb *= mix( vec3( 1.0 ), vec3( 0.62, 0.64, 0.6 ), ledLens * 0.6 ) * mix( vec3( 1.0 ), vec3( 1.0, 0.85, 0.3 ), ledDot );`
        )
        .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance *= 0.1 + 0.5 * ledLens + 3.4 * ledDot;');
    };
    ledMat.customProgramCacheKey = () => 'slamp-led';
    // flat glass: mirrors the scene's environment with a Fresnel term that the pane's transparency
    // does not thin (see the heritage lantern's panes); alpha = a film of dust, thicker at the gasket
    glassMat = new THREE.MeshStandardMaterial({ color: '#cfdcd8', transparent: true, opacity: 1, depthWrite: false, roughness: 0.05, metalness: 0, emissive: LED_COLOR, emissiveIntensity: 0, envMapIntensity: 1.2 });
    glassMat.name = 'obj:slamp:glass';
    glassMat.defines = { USE_UV: '' };
    glassMat.onBeforeCompile = (sh) => {
      sh.fragmentShader = sh.fragmentShader.replace(
        '#include <opaque_fragment>',
        `{
           vec2 gE = min( vUv, 1.0 - vUv ) * vec2( 0.212, 0.486 );
           float gEdge = min( gE.x, gE.y );
           float gGasket = 1.0 - step( 0.007, gEdge );
           float gFilm = max( gGasket, 0.07 + 0.3 * ( 1.0 - smoothstep( 0.007, 0.05, gEdge ) ) );
           vec3 gSpec = min( reflectedLight.directSpecular + reflectedLight.indirectSpecular, vec3( 24.0 ) );
           vec3 gBody = mix( outgoingLight - gSpec, vec3( 0.012 ), gGasket );
           float gNv = saturate( dot( normal, normalize( vViewPosition ) ) );
           float gFres = 0.04 + 0.96 * pow( 1.0 - gNv, 5.0 );
           float gA = 1.0 - ( 1.0 - gFilm ) * ( 1.0 - gFres );
           outgoingLight = ( gBody * gFilm + gSpec * ( 1.0 - gGasket ) ) / max( gA, 0.001 );
           diffuseColor.a = gA;
         }
         #include <opaque_fragment>`
      );
    };
    glassMat.customProgramCacheKey = () => 'slamp-glass';
  }
  return { led: ledMat!, glass: glassMat! };
}

export interface StdLampOpts {
  twin: boolean;
  /**
   * include the lantern's own LED board and flat glass (parts slampLed, slampGlass) and their
   * night state; off by default, where the game's lens mesh does that job
   */
  led?: boolean;
}

export function buildStdLamp(o: StdLampOpts): DetailObject {
  const lod = (q: Q) => {
    const parts: Part[] = [{ name: 'slamp', geometry: stdLampGeometry(q, o.twin), material: objectMaterial({ set: 'slamp', finish: 'galv', level: q, farRoughness: 0.6, farMetalness: 0.35 }) }];
    if (o.led) {
      const M = ledMaterials();
      parts.push({ name: 'slampLed', geometry: stdLampLedGeometry(q, o.twin), material: M.led, castShadow: false });
      if (q === 0) parts.push({ name: 'slampGlass', geometry: cached(`g${o.twin}`, () => buildGlass(o.twin)), material: M.glass, castShadow: false });
    }
    return new ObjectLod(parts);
  };
  return {
    lods: [lod(0), lod(1), lod(2)],
    lodDistances: [16, 55],
    setNight(night: boolean) {
      if (!o.led) return;
      const M = ledMaterials();
      M.led.emissiveIntensity = night ? 3.4 : 0;
      M.glass.emissiveIntensity = night ? 0.25 : 0;
    },
  };
}

/**
 * One figure of the column number on the maroon label (white, as on the LTA label): place once per
 * figure with the column's matrix, moved down SLAMP_NUMBER.pitch for each further figure (up to
 * three fit). Shown at the close and street levels.
 */
export function buildStdLampDigit(d: number): DetailObject {
  if (!digitMat) {
    const map = loadTexture('/textures/objects/slamp_digits_a.webp');
    map.colorSpace = THREE.SRGBColorSpace;
    map.anisotropy = 8;
    digitMat = new THREE.MeshStandardMaterial({ map, transparent: true, depthWrite: false, roughness: 0.5, metalness: 0, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
    digitMat.name = 'obj:slamp:digits';
  }
  const part = (): Part[] => [{ name: 'slampNo' + d, geometry: cached('d' + d, () => buildDigit(d)), material: digitMat!, castShadow: false }];
  return { lods: [new ObjectLod(part()), new ObjectLod(part()), new ObjectLod([])], lodDistances: [16, 55], setNight() {} };
}

import * as THREE from 'three';
import { lathe, Mesher, ObjectLod, rbox, type DetailObject, type ProfPt, type Rect } from './kit';
import { strip, tube } from './kitExtra';
import { objectMaterial } from './materials';

/**
 * Red hanging lantern of the barrel ("winter melon") kind that restaurants hang in strings down a
 * shophouse front, from "Pagoda Street entrance, Chinatown MRT Station, 2025 (01)" and "(02)"
 * (docs/objects/notes/redLantern.md): a red skin stretched over upright wire ribs between two
 * rings, square shoulders, a stepped dull-bronze collar under the foot and a low cap on top,
 * lanterns hooked one under the other at a pitch of about 1.25 body heights; a short red knot and tassel hangs in one of the gaps.
 * Measured against the first-storey shutters: about 0.44 m across and 0.74 m tall.
 *
 * Local frame: bottom ring of the skin at y = 0, top ring at y = RLANTERN.h; hang the next lantern
 * RLANTERN.pitch lower (RLANTERN.tasselGap more where the knot and tassel hangs between two). The
 * tassel hangs down from its own origin.
 * Triangles (measured): lantern LOD 0 6,612; LOD 1 496; LOD 2 144. Tassel LOD 0 1,158; LOD 1 144; not drawn at LOD 2.
 * Textures: one 1024 set `rlantern` (albedo, normal, ORM) and the shared plastic detail tile.
 */
export const RLANTERN_RECTS = {
  skin: [0, 0, 1024, 480],
  cap: [0, 484, 640, 120],
  inside: [644, 484, 180, 120],
  wire: [828, 484, 196, 40],
  cord: [828, 528, 196, 30],
  knot: [0, 608, 200, 200],
  skirt: [204, 608, 400, 300],
  bead: [608, 608, 100, 100],
} satisfies Record<string, Rect>;

export const RLANTERN = { h: 0.74, r: 0.222, ribs: 16, ringR: 0.112, pitch: 0.9, tasselGap: 0.18 };
type Q = 0 | 1 | 2;

const SKIN: ProfPt[] = [[0.112, 0], [0.168, 0.02], [0.206, 0.066], [0.219, 0.15], [0.222, 0.37], [0.219, 0.59], [0.206, 0.674], [0.168, 0.72], [0.112, 0.74]];

function skin(q: Q): THREE.BufferGeometry {
  const m = new Mesher();
  const N = RLANTERN.ribs, s = (Math.PI * 2) / N;
  lathe(m, q === 2 ? [SKIN[0], SKIN[2], SKIN[4], SKIN[6], SKIN[8]] : SKIN, RLANTERN_RECTS.skin, {
    seg: q === 0 ? N * 4 : q === 1 ? N : 8,
    sub: q === 0 ? 3 : q === 1 ? 1 : 1,
    // the skin runs straight from rib to rib (a 16-sided section), with the wire standing a little proud
    radial: q === 2 ? undefined : (a, y, r) => {
      const d = (((a - Math.PI) % s) + s) % s - s / 2; // 0 midway between two ribs
      const flat = Math.cos(Math.PI / N) / Math.cos(d);
      const full = Math.sin(Math.PI * Math.min(1, Math.max(0, y / RLANTERN.h)));
      const onRib = Math.abs(Math.abs(d) - s / 2) < 1e-3 ? 0.0016 : 0;
      return r * (1 - 0.85 * (1 - flat) * Math.pow(full, 0.3)) + onRib;
    },
  });
  return m.build();
}

/**
 * Bottom collar as photographed (lamp_post/lamp_post_4.jpg): a stepped, tapering stack of three
 * pressed tiers under the foot of the skin, 0.71 of the body's width at the top tier and 0.40 at
 * the lowest, 0.14 of the body's height in all; closed underneath. The top carries only a low
 * cap over the ring (nothing of it shows from the street).
 */
const TIER_R = [0.156, 0.122, 0.089] as const;
const COLLAR_Y = [0.006, -0.02, -0.058, -0.094] as const;

function trim(q: Q): THREE.BufferGeometry {
  const m = new Mesher();
  const R = RLANTERN_RECTS, H = RLANTERN.h, rr = RLANTERN.ringR;
  if (q === 2) {
    lathe(m, [[0.0005, COLLAR_Y[3]], [TIER_R[2], COLLAR_Y[3], 's'], [TIER_R[1], COLLAR_Y[2]], [TIER_R[0], COLLAR_Y[0]]], R.cap, { seg: 8, sub: 1 });
    lathe(m, [[rr + 0.008, H - 0.006], [rr + 0.006, H + 0.012, 's'], [0.0005, H + 0.016]], R.cap, { seg: 8, sub: 1 });
    return m.build();
  }
  const seg = q === 0 ? 36 : 12;
  const collar: ProfPt[] = q === 0
    ? [
        [0.006, -0.094], [0.008, -0.0925, 's'], [0.083, -0.0925, 's'], [0.0865, -0.094], [0.0895, -0.091], [0.091, -0.064, 's'],
        [0.0935, -0.0605, 's'], [0.117, -0.0585, 's'], [0.1205, -0.06], [0.1225, -0.056], [0.1245, -0.026, 's'],
        [0.127, -0.0225, 's'], [0.151, -0.0205, 's'], [0.1545, -0.022], [0.1565, -0.018], [0.158, 0.004, 's'], [0.155, 0.0105], [0.149, 0.0125],
      ]
    : [[0.0005, -0.094], [0.089, -0.094, 's'], [0.091, -0.062, 's'], [0.122, -0.058, 's'], [0.1245, -0.024, 's'], [0.156, -0.02, 's'], [0.158, 0.006, 's'], [0.149, 0.0125]];
  lathe(m, collar, R.cap, { seg, sub: q === 0 ? 2 : 1 });
  // low cap over the top ring, a small boss where the hook goes in
  const cap: ProfPt[] = q === 0
    ? [[rr + 0.012, H - 0.008], [rr + 0.0085, H - 0.003], [rr + 0.008, H + 0.009, 's'], [rr + 0.0065, H + 0.0125], [rr + 0.002, H + 0.014, 's'], [0.024, H + 0.016, 's'], [0.017, H + 0.019], [0.012, H + 0.027], [0.009, H + 0.03, 's'], [0.0005, H + 0.03]]
    : [[rr + 0.012, H - 0.008], [rr + 0.008, H + 0.01, 's'], [0.02, H + 0.016, 's'], [0.0005, H + 0.03]];
  lathe(m, cap, R.cap, { seg, sub: q === 0 ? 2 : 1 });
  if (q === 1) return m.build();
  const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
  // an open hook above (in the y-z plane), a closed eye below (in the x-y plane, so the two link)
  const hook: THREE.Vector3[] = [V(0, H + 0.028, 0)];
  for (let i = 0; i <= 12; i++) { const a = -Math.PI / 2 + (i / 12) * Math.PI * 1.45; hook.push(V(0, H + 0.056 + Math.sin(a) * 0.014, 0.014 * Math.cos(a))); }
  tube(m, hook, 0.0016, 6, R.wire, { cap: true });
  const eye: THREE.Vector3[] = [V(0, -0.09, 0), V(0, -0.1, 0)];
  for (let i = 0; i <= 14; i++) { const a = Math.PI / 2 + (i / 14) * Math.PI * 2; eye.push(V(Math.cos(a) * 0.014, -0.114 + Math.sin(a) * 0.014, 0)); }
  tube(m, eye, 0.0016, 6, R.wire, { cap: true });
  return m.build();
}

/** Knot and tassel on a cord, 0.17 m long, hanging from the origin. */
function tassel(q: Q): THREE.BufferGeometry {
  const m = new Mesher();
  const R = RLANTERN_RECTS;
  const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
  if (q === 1) {
    rbox(m, 0.034, 0.034, 0.008, 0.002, R.knot, new THREE.Matrix4().makeTranslation(0, -0.034, 0).multiply(new THREE.Matrix4().makeRotationZ(Math.PI / 4)), { seg: 1 });
    lathe(m, [[0.0005, -0.17], [0.017, -0.168, 's'], [0.008, -0.07, 's'], [0.0005, -0.062]], R.skirt, { seg: 6, sub: 1 });
    return m.build();
  }
  tube(m, [V(0, 0, 0), V(0.001, -0.006, 0), V(0, -0.012, 0)], 0.0014, 5, R.cord);
  // flat square knot set on its point, with a small ear on three corners
  rbox(m, 0.034, 0.034, 0.009, 0.003, R.knot, new THREE.Matrix4().makeTranslation(0, -0.034, 0).multiply(new THREE.Matrix4().makeRotationZ(Math.PI / 4)), { seg: 2 });
  for (const [ex, ey] of [[-0.027, -0.034], [0.027, -0.034], [0, -0.007]] as const) {
    const ear: THREE.Vector3[] = [];
    for (let i = 0; i <= 10; i++) { const a = (i / 10) * Math.PI * 2; ear.push(V(ex + Math.cos(a) * 0.005, ey + Math.sin(a) * 0.005, 0)); }
    if (ey < -0.01) tube(m, ear, 0.0013, 4, R.cord);
  }
  tube(m, [V(0, -0.058, 0), V(0, -0.066, 0)], 0.0014, 5, R.cord);
  // bead, bound head of the tassel, and the skirt of threads
  lathe(m, [[0.0005, -0.006], [0.0045, -0.005], [0.006, 0], [0.0045, 0.005], [0.0005, 0.006]], R.bead, { seg: 10, sub: 2, at: [0, -0.066, 0] });
  lathe(m, [[0.0075, -0.092, 's'], [0.0082, -0.088], [0.0075, -0.076], [0.004, -0.072], [0.0005, -0.071]], R.bead, { seg: 12, sub: 2 });
  lathe(m, [[0.0005, -0.158], [0.0125, -0.157, 's'], [0.0118, -0.13], [0.0085, -0.092]], R.skirt, { seg: 16, sub: 2 });
  // loose outer threads: they hang a little apart and end unevenly
  for (let i = 0; i < 26; i++) {
    const a = (i / 26) * Math.PI * 2 + (i % 3) * 0.07;
    const L = 0.07 + ((i * 7) % 5) * 0.003, sw = 0.004 + ((i * 5) % 7) * 0.0012;
    const o = V(Math.sin(a), 0, Math.cos(a));
    const path = [0, 0.35, 0.7, 1].map((t) => V(o.x * (0.0082 + sw * t * t + 0.0035 * t), -0.09 - L * t, o.z * (0.0082 + sw * t * t + 0.0035 * t)));
    strip(m, path, () => V(o.z, 0, -o.x), 0.0022, [R.skirt[0] + ((i % 13) / 13) * R.skirt[2], R.skirt[1], R.skirt[2] / 13, R.skirt[3]]);
  }
  return m.build();
}

const cache = new Map<string, THREE.BufferGeometry>();
export function redLanternGeometry(part: 'skin' | 'trim' | 'tassel', q: Q): THREE.BufferGeometry {
  const k = part + q;
  let g = cache.get(k);
  if (!g) cache.set(k, (g = part === 'skin' ? skin(q) : part === 'trim' ? trim(q) : tassel(q)));
  return g;
}

// ---- the skin's material: thin red cloth that light passes through -------------------------------

/** Shared by every skin material: 0 by day, 1 when the lamp inside is on. */
const lanternNight = { value: 0 };

const SKIN_VERT = /* glsl */ `
  vLanP = position;
  {
    mat4 lanMV = modelViewMatrix;
    #ifdef USE_INSTANCING
      lanMV = modelViewMatrix * instanceMatrix;
    #endif
    vLanX = normalize( lanMV[0].xyz ); vLanY = normalize( lanMV[1].xyz ); vLanZ = normalize( lanMV[2].xyz );
  }`;

// By day: sunlight that entered through the far wall lights the back of the near wall (twice
// through the cloth, so deeper and more saturated), less where a rib of the near wall, a rib of
// the far wall or the lamp holder on the axis stands in its way; the sky does the same more
// weakly. By night: the lamp at the centre lights the inside by the inverse-square and cosine
// laws (bright belt at mid height, deep red towards both rings), the ribs block it, and where
// the eye looks through the cloth straight at the lamp the forward-scattered light makes a
// yellow hot spot.
const SKIN_FRAG = /* glsl */ `
  {
    vec3 lx = normalize( vLanX ), ly = normalize( vLanY ), lz = normalize( vLanZ );
    vec3 P = vLanP;
    float rr = max( length( P.xz ), 1e-4 );
    const float LAN_H = ${RLANTERN.h.toFixed(3)};
    const float LAN_R = ${RLANTERN.r.toFixed(3)};
    const float LAN_S = ${((Math.PI * 2) / RLANTERN.ribs).toFixed(6)};
    float dRib = abs( fract( atan( P.x, P.z ) / LAN_S + 0.5 ) - 0.5 ) * LAN_S * rr;
    float rib = 1.0 - smoothstep( 0.0012, 0.0045, dRib );
    float ends = smoothstep( 0.0, 0.05, P.y ) * smoothstep( LAN_H, LAN_H - 0.05, P.y );
    vec3 dc = material.diffuseColor;
    vec3 through = dc * dc / max( max( dc.r, max( dc.g, dc.b ) ), 1e-3 );
    #if NUM_DIR_LIGHTS > 0
    {
      vec3 Lv = directionalLights[ 0 ].direction;
      vec3 Lo = normalize( vec3( dot( Lv, lx ), dot( Lv, ly ), dot( Lv, lz ) ) );
      float back = saturate( dot( - geometryNormal, Lv ) );
      float a2 = max( dot( Lo.xz, Lo.xz ), 1e-4 );
      float t = max( 0.0, - 2.0 * dot( P.xz, Lo.xz ) / a2 );
      vec3 Q = P + Lo * t; // where that ray of sun came in through the far wall
      float open = smoothstep( -0.03, 0.05, Q.y ) * smoothstep( LAN_H + 0.03, LAN_H - 0.05, Q.y );
      float dFar = abs( fract( atan( Q.x, Q.z ) / LAN_S + 0.5 ) - 0.5 ) * LAN_S * LAN_R;
      float farRib = 1.0 - smoothstep( 0.002, 0.011, dFar );
      float axis = abs( P.x * Lo.z - P.z * Lo.x ) / sqrt( a2 );
      float core = 1.0 - smoothstep( 0.012, 0.034, axis );
      float pass = back * open * ( 1.0 - 0.6 * rib ) * ( 1.0 - 0.3 * farRib ) * ( 1.0 - 0.38 * core );
      reflectedLight.directDiffuse += directionalLights[ 0 ].color * ( 1.0 - lanNight ) * ( 1.9 * pass ) * RECIPROCAL_PI * through;
    }
    #endif
    #if defined( USE_ENVMAP ) && defined( STANDARD ) && defined( ENVMAP_TYPE_CUBE_UV )
      reflectedLight.indirectDiffuse += getIBLIrradiance( - geometryNormal ) * ( 0.55 * ( 1.0 - 0.5 * rib ) * ends ) * RECIPROCAL_PI * through;
    #endif
    if ( lanNight > 0.0 ) {
      vec3 toC = vec3( 0.0, LAN_H * 0.5, 0.0 ) - P;
      float d = length( toC );
      vec3 dir = toC / d;
      vec3 No = vec3( dot( geometryNormal, lx ), dot( geometryNormal, ly ), dot( geometryNormal, lz ) );
      vec3 Vo = vec3( dot( geometryViewDir, lx ), dot( geometryViewDir, ly ), dot( geometryViewDir, lz ) );
      float cosI = saturate( dot( - No, dir ) );
      float E = cosI * LAN_R * LAN_R / ( d * d );          // 1 on the belt beside the lamp
      float lit = 0.07 + 0.93 * E;                         // a little from the red cavity itself
      // the lamp is a short upright tube: the hot spot is a streak, tallest straight in front of it
      vec3 fromLamp = normalize( P - vec3( 0.0, clamp( P.y, LAN_H * 0.5 - 0.09, LAN_H * 0.5 + 0.09 ), 0.0 ) );
      float seen = saturate( dot( fromLamp, Vo ) );
      float hot = ( pow( seen, 90.0 ) + 0.22 * pow( seen, 16.0 ) ) * ( 0.3 + 0.7 * E );
      float lum = dot( dc, vec3( 0.5, 0.3, 0.2 ) ) / 0.19;  // stains, pleats and the lap stay darker
      float shade = ( 1.0 - 0.72 * rib ) * mix( 0.55, 1.0, ends ) * clamp( lum, 0.1, 1.25 );
      vec3 glow = mix( vec3( 0.34, 0.006, 0.004 ), vec3( 1.15, 0.15, 0.02 ), smoothstep( 0.05, 1.0, lit ) ) * lit;
      glow += vec3( 2.6, 1.35, 0.3 ) * hot;
      totalEmissiveRadiance += lanNight * shade * glow;
    }
  }`;

function skinMat(q: Q): THREE.MeshStandardMaterial {
  const m = objectMaterial({ set: 'rlantern', finish: 'plastic', level: q, detailStrength: 0.5, detailRough: 0.3, farRoughness: 0.62 });
  if (m.userData.lanternSkin) return m;
  m.userData.lanternSkin = true;
  const before = m.onBeforeCompile, key = m.customProgramCacheKey();
  m.onBeforeCompile = (sh, r) => {
    before.call(m, sh, r);
    sh.uniforms.lanNight = lanternNight;
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vLanP;\nvarying vec3 vLanX;\nvarying vec3 vLanY;\nvarying vec3 vLanZ;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>' + SKIN_VERT);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform float lanNight;\nvarying vec3 vLanP;\nvarying vec3 vLanX;\nvarying vec3 vLanY;\nvarying vec3 vLanZ;')
      .replace('#include <lights_fragment_end>', '#include <lights_fragment_end>' + SKIN_FRAG);
  };
  m.customProgramCacheKey = () => `${key}-lanternSkin${q}`;
  return m;
}
const trimMat = (q: Q, side: THREE.Side = THREE.FrontSide) => objectMaterial({ set: 'rlantern', finish: 'plastic', level: q, detailStrength: 0.3, farRoughness: 0.6, farMetalness: 0.25, side });

/**
 * One lantern. The skin lets daylight through; setNight(true) lights the lamp inside (a hot spot
 * where the lamp is seen through the cloth, deep red towards the rings, the ribs as dark lines).
 * The night state is shared by every lantern built from this module (one uniform).
 */
export function buildRedLantern(): DetailObject {
  const lod = (q: Q) => new ObjectLod([
    { name: 'redLanternSkin', geometry: redLanternGeometry('skin', q), material: skinMat(q) },
    { name: 'redLanternTrim', geometry: redLanternGeometry('trim', q), material: trimMat(q) },
  ]);
  return {
    lods: [lod(0), lod(1), lod(2)],
    lodDistances: [10, 34],
    setNight(night: boolean) {
      lanternNight.value = night ? 1 : 0;
    },
  };
}

/** The game's day/night toggle calls this (beside setStreetLanternsNight): lights or puts out every barrel lantern. */
export function setRedLanternsNight(night: boolean) {
  lanternNight.value = night ? 1 : 0;
}

/** The knot and tassel that hangs under a lantern (not drawn at the far level). */
export function buildLanternTassel(): DetailObject {
  const part = (q: Q) => [{ name: 'redLanternTassel', geometry: redLanternGeometry('tassel', q), material: trimMat(q, THREE.DoubleSide) }];
  return { lods: [new ObjectLod(part(0)), new ObjectLod(part(1)), new ObjectLod([])], lodDistances: [10, 34], setNight() {} };
}

import * as THREE from 'three';
import { GI_FRAG, GI_PARS, giParams, giUniforms } from './giVolume';
import { BAKED_GI_ON, PG_APPLY, PG_PARS, pgUniforms } from './gi/giProbes';
import { SUN_DIR } from './renderPipeline';

/**
 * World ambient occlusion: sky visibility baked from a top-down height field of the static city.
 *
 * Once the city is built, everything static is drawn once from above into a depth map. A short GPU
 * pass turns it into one RGBA8 texture covering the whole map:
 *   R  the height of the topmost surface at that spot (roofs, the first floor over a five-foot way)
 *   G  the mean height within ~3 m, B within ~9 m, A within ~24 m
 * Every MeshStandard/Physical material reads it in the AO chunk: a point under a roof (a five-foot
 * way, an arcade, under an eave) only sees the sky sideways and goes into deep shade; walls and
 * pavements low in a narrow street see less sky than roofs; open squares stay bright. It darkens
 * only indirect light (sky, hemisphere, reflections), never the sun, which the shadow map owns,
 * and adds a little warm bounce where the sky is hidden. People and cars get it too, so someone
 * stepping into a five-foot way falls into the same shade as the walls around them.
 *
 * Cost: one RGBA8 texture (2048 px: 16 MB on the GPU, 1024 px on low: 4 MB), no page copy, two or
 * three texture reads per lit pixel, and a one-off bake of a few milliseconds after load.
 */

/** World box covered by the bake (local metres): x0, z0, size. The OSM city spans x -543..399, z -515..648. */
const BOX_X0 = -672;
const BOX_Z0 = -533;
const BOX_SIZE = 1200;
/** Heights are stored as y / HMAX in 8 bits (0.25 m steps up to 64 m; towers clamp, which is harmless). */
const HMAX = 64;

/** A uniform value that every material shares by reference (UniformsUtils.clone would otherwise copy it). */
class SharedFBTexture extends THREE.FramebufferTexture {
  clone(): this {
    return this;
  }
}
class SharedVec4 extends THREE.Vector4 {
  clone(): this {
    return this;
  }
}

/** The baked field (empty until bake()). */
export const waoTexture = new SharedFBTexture(4, 4);
waoTexture.name = 'worldAO';
waoTexture.minFilter = THREE.LinearFilter;
waoTexture.magFilter = THREE.LinearFilter;
waoTexture.wrapS = waoTexture.wrapT = THREE.ClampToEdgeWrapping;
/** x: strength (0 = off, until the bake is done), y: warm bounce, z: bounce floor (light that reaches covered spots), w: ground contact shade (set with x). */
export const waoParams = new SharedVec4(0, 0.5, 0.18, 0);

/** Night light field: street lamp pools (and other night spill) seen from above, RGB irradiance / NIGHT_SCALE. */
export const nightTexture = new SharedFBTexture(4, 4);
/** Top-down map of the lantern glow at their hanging height (nightParams.w): wet ground reflects it. */
export const glowTexture = new SharedFBTexture(4, 4);
glowTexture.name = 'lanternGlow';
glowTexture.minFilter = THREE.LinearFilter;
glowTexture.magFilter = THREE.LinearFilter;
glowTexture.wrapS = glowTexture.wrapT = THREE.ClampToEdgeWrapping;
nightTexture.name = 'nightLight';
nightTexture.minFilter = THREE.LinearFilter;
nightTexture.magFilter = THREE.LinearFilter;
nightTexture.wrapS = nightTexture.wrapT = THREE.ClampToEdgeWrapping;
/** x: night light strength (0 by day), y: how far up walls the pools reach (m), z: wetness 0..1 (rain), w: lantern plane height (m). */
export { giParams };
export const nightParams = new SharedVec4(0, 7, 0, 5.6);
/**
 * Screen-space reflections (renderPipeline.ts SsrPass, high tier): x = 1 while the frame that feeds the pass is
 * drawn. Then every opaque standard material writes its mirror reflectance into the colour buffer's alpha
 * (alpha = 1 - k, SSR_ALPHA below); transparent layers drawn over it raise the alpha back towards 1.
 */
export const ssrParams = new SharedVec4(0, 0, 0, 0);
const NIGHT_SCALE = 4;

/**
 * The sun's shadow map only covers a box round the camera (TIER_SETTINGS.shadowHalf). Past it the engine
 * used to draw everything sunlit, so the far half of a street lost its building shadows. There the
 * height field stands in: a short march toward the sun through the roof heights. x, z: the box centre
 * (the shadow camera's target), y: its height, w: the box's half size (0 = off).
 */
export const sunBox = new SharedVec4(0, 0, 0, 0);
const _sh = Math.hypot(SUN_DIR.x, SUN_DIR.z);
const _lx = new THREE.Vector3(0, 1, 0).cross(SUN_DIR).normalize();
const _ly = SUN_DIR.clone().cross(_lx).normalize();
const v3 = (v: THREE.Vector3) => `vec3( ${v.x.toFixed(5)}, ${v.y.toFixed(5)}, ${v.z.toFixed(5)} )`;
const FAR_SUN = /* glsl */ `
#if defined( STANDARD )
if ( zbSunBox.w > 0.0 && zbNightP.x < 0.5 ) {
  mat3 zbFi = transpose( mat3( viewMatrix ) );
  vec3 zbFp = cameraPosition + zbFi * ( - vViewPosition );
  vec3 zbFd = zbFp - zbSunBox.xyz;
  float zbFe = max( abs( dot( zbFd, ${v3(_lx)} ) ), abs( dot( zbFd, ${v3(_ly)} ) ) ) / zbSunBox.w;
  float zbFk = smoothstep( 0.86, 0.98, zbFe );
  if ( zbFk > 0.0 ) {
    const vec2 zbFs = vec2( ${(SUN_DIR.x / _sh).toFixed(5)}, ${(SUN_DIR.z / _sh).toFixed(5)} );
    const float zbFt = ${(SUN_DIR.y / _sh).toFixed(5)};
    float zbFl = 1.0;
    float zbFa = 0.9;
    for ( int i = 0; i < 10; i++ ) {
      float zbFh = texture2D( zbWao, ( zbFp.xz + zbFs * zbFa - vec2( ${BOX_X0.toFixed(1)}, ${BOX_Z0.toFixed(1)} ) ) / ${BOX_SIZE.toFixed(1)} ).r * ${HMAX.toFixed(1)};
      zbFl *= 1.0 - smoothstep( 0.3, 1.0, zbFh - ( zbFp.y + zbFa * zbFt ) );
      zbFa = zbFa * 1.4 + 0.6;
    }
    zbFl = mix( 1.0, zbFl, zbFk );
    reflectedLight.directDiffuse *= zbFl;
    reflectedLight.directSpecular *= zbFl;
  }
}
#endif
`;

/**
 * The walk-in room the player is in or beside (interiors/walkinLight.ts): inside its box the sky's ambient
 * is cut to a leak and the room's own bounced light takes its place, for the room and for the people in it.
 * roomFrame: origin x, z and the along-front unit vector; roomSize: width, depth, floor height, ceiling
 * height (width 0 = no room); roomFront.x: depth where the room proper starts, y: how much more of it people and loose things get
 * (they have no lamp terms of their own, so their share stands in for the lamps overhead); roomAmbient: rgb irradiance, w leak.
 */
export const roomFrame = new SharedVec4(0, 0, 1, 0);
export const roomSize = new SharedVec4(0, 0, 0, 0);
export const roomFront = new SharedVec4(0, 0, 0, 0);
export const roomAmbient = new SharedVec4(0, 0, 0, 0.1);
/** A second, plainer slot for a big open hall (Maxwell): frame as roomFrame, size as roomSize, rgb ambient + leak. No "own surfaces" distinction. */
export const hallFrame = new SharedVec4(0, 0, 1, 0);
export const hallSize = new SharedVec4(0, 0, 0, 0);
export const hallAmbient = new SharedVec4(0, 0, 0, 1);
/** Stall light for people and loose props in the hall (HALL below): x = ceiling tube inside a unit, y = lightbox in front. */
export const hallStall = new SharedVec4(0, 0, 0, 0);
/** The hall's tube rows (rgb, as maxwellLight's uHlTube) and w = skylight gain, for people and loose props (HALL below). */
export const hallTubes = new SharedVec4(0, 0, 0, 0);
/**
 * People's contact shade (PPL below): up to PPL_MAX people nearest the camera, (x, y of the root, z, radius); and
 * pplParams x = count, y = strength. Filled every frame by the engine (GameEngine.updatePeopleShade).
 */
export const PPL_MAX = 24;
export const pplSpots = Array.from({ length: PPL_MAX }, () => new SharedVec4(0, -1e4, 0, 0));
export const pplParams = new SharedVec4(0, 1, 0, 0);
/**
 * The walk-in room's lamps for people and loose things in it (ROOM below): world position + beam exponent, and
 * rgb = colour * power (the walk-in shader's own units: irradiance straight below at 1 m). The room's own surfaces
 * get these lamps from interiors/walkinLight.ts; without this people in the room had no direct lamp light at all
 * (the baked probes and the room ambient are both indirect). Filled by useWalkinAmbient.
 */
export const ROOM_LAMPS = 8;
export const roomLampP = Array.from({ length: ROOM_LAMPS }, () => new SharedVec4(0, -1e4, 0, 1));
export const roomLampC = Array.from({ length: ROOM_LAMPS }, () => new SharedVec4(0, 0, 0, 0));
const HALL = /* glsl */ `
#if defined( STANDARD )
if ( zbHallS.x > 0.0 ) {
  mat3 zbHi = transpose( mat3( viewMatrix ) );
  vec3 zbHp = cameraPosition + zbHi * ( - vViewPosition );
  vec2 zbHq = zbHp.xz - zbHallF.xy;
  float zbHx = dot( zbHq, zbHallF.zw );
  float zbHz = - ( zbHq.x * zbHallF.w - zbHq.y * zbHallF.z );
  float zbHy = zbHp.y - zbHallS.z;
  // fades out over the last metre and a half at the open sides and ends
  float zbHin = smoothstep( 0.0, 1.5, min( min( zbHx, zbHallS.x - zbHx ), min( zbHz, zbHallS.y - zbHz ) ) ) * step( -0.3, zbHy ) * step( zbHy, zbHallS.w );
  if ( zbHin > 0.0 ) {
    vec3 zbHn = normalize( zbHi * nonPerturbedNormal );
    float zbHg = zbHin * ( 1.0 - zbPgW );
    reflectedLight.indirectDiffuse = reflectedLight.indirectDiffuse * mix( 1.0, zbHallA.w, zbHg ) + zbHg * zbHallA.rgb * ( 0.6 + 0.4 * zbHn.y ) * material.diffuseColor * RECIPROCAL_PI;
    #ifndef ZB_HALL_OWN
    // The stalls, for what the hall's own shader does not reach (people, the close-up dressing): inside a unit its
    // ceiling tube (1.2 m in from the front, 2.88 m over the floor), in front of it the lightbox (0.29 m out,
    // 3.91 m up), one source each. Hall-local: x = zbHx - 17, |z| = |zbHz - 37.6|, floor 0.88 = zbHy 0.38.
    if ( zbHallK.x + zbHallK.y > 0.0 ) {
      float zbSx = zbHx - zbHallS.x * 0.5;
      float zbSa = abs( zbSx );
      float zbSz = abs( zbHz - zbHallS.y * 0.5 );
      bool zbSo = zbSa > 7.5;
      float zbSd = zbSo ? 11.5 - zbSa : zbSa - 3.5; // + toward the aisle
      if ( zbSd > -3.0 && zbSd < 3.0 && zbSz > 1.6 && zbSz < 33.0 && zbHy < 3.0 ) {
        bool zbSin = zbSd < 0.0;
        vec2 zbSl = zbSin ? vec2( -1.2 - zbSd, 3.26 - zbHy ) : vec2( 0.29 - zbSd, 4.29 - zbHy );
        float zbSr = length( zbSl );
        float zbSdir = ( zbSo ? -1.0 : 1.0 ) * sign( zbSx ); // hall x of the aisle side
        vec3 zbSL = normalize( vec3( zbHallF.z * zbSl.x * zbSdir, zbSl.y, zbHallF.w * zbSl.x * zbSdir ) );
        IncidentLight zbSh;
        zbSh.color = vec3( 0.97, 0.98, 1.0 ) * ( zbSin ? zbHallK.x : zbHallK.y * smoothstep( 3.0, 1.5, zbSd ) ) * zbHin / ( zbSr * zbSr + 0.9 );
        zbSh.direction = normalize( ( viewMatrix * vec4( zbSL, 0.0 ) ).xyz );
        zbSh.visible = true;
        RE_Direct( zbSh, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );
      }
    }
    // The hall's key light for them: the four tube rows under the trusses (hall x = +-5.75, +-9.75, 5.52 m) and by
    // day the two ridge skylights (x = +-7.75, 8.8 m), the same line sources and falloff as the hall's own
    // surfaces get in maxwellLight.ts, so a face is lit from above and from the nearer row, not by a flat ambient.
    if ( zbHallT.x + zbHallT.w > 0.0 ) {
      float zbTx = zbHx - zbHallS.x * 0.5;
      float zbTy = zbHy + 0.5;
      for ( int i = 0; i < 6; i++ ) {
        float zbLx = i == 0 ? -9.75 : i == 1 ? -5.75 : i == 2 ? 5.75 : i == 3 ? 9.75 : i == 4 ? -7.75 : 7.75;
        float zbLy = i < 4 ? 5.52 : 8.8;
        vec2 zbLd = vec2( zbLx - zbTx, zbLy - zbTy );
        float zbLr = max( length( zbLd ), 0.05 );
        vec3 zbLw = vec3( zbHallF.z * zbLd.x, zbLd.y, zbHallF.w * zbLd.x ) / zbLr;
        IncidentLight zbTl;
        zbTl.color = ( i < 4 ? zbHallT.rgb * smoothstep( -0.1, 0.9, zbLd.y ) : vec3( 0.86, 0.92, 1.0 ) * zbHallT.w ) * zbHin / ( zbLr + 0.8 );
        zbTl.direction = normalize( ( viewMatrix * vec4( zbLw, 0.0 ) ).xyz );
        zbTl.visible = true;
        RE_Direct( zbTl, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );
      }
    }
    #endif
  }
}
#endif
`;
const ROOM = /* glsl */ `
#if defined( STANDARD )
if ( zbRoomS.x > 0.0 ) {
  mat3 zbRi = transpose( mat3( viewMatrix ) );
  vec3 zbRp = cameraPosition + zbRi * ( - vViewPosition );
  // the room's box ends on its own walls: a point on a wall face is tested a few cm off the face along its normal,
  // so the outer face (normal out of the room) is cleanly outside and the inner face inside. Tested on the face
  // itself, the reconstructed position's float error put random pixels of an outer wall in the room, and the sun
  // was cut there: Ya Kuan's Erskine Rd wall showed a dark speckle wherever the player stood beside the room.
  vec2 zbRq = zbRp.xz + normalize( zbRi * nonPerturbedNormal ).xz * 0.08 - zbRoomF.xy;
  float zbRx = dot( zbRq, zbRoomF.zw );
  float zbRz = - ( zbRq.x * zbRoomF.w - zbRq.y * zbRoomF.z );
  float zbRy = zbRp.y - zbRoomS.z;
  float zbRin = step( 0.0, zbRx ) * step( zbRx, zbRoomS.x ) * smoothstep( zbRoomZ.x - 0.35, zbRoomZ.x + 0.25, zbRz ) * step( zbRz, zbRoomS.y ) * step( -0.3, zbRy ) * step( zbRy, zbRoomS.w + 3.5 );
  if ( zbRin > 0.0 ) {
    vec3 zbRn = normalize( zbRi * nonPerturbedNormal );
    float zbRg = zbRin * ( 1.0 - zbPgW ); // the probes carry the room's bounce where they cover it
    float zbRk = mix( 1.0, zbRoomA.w, zbRg );
    // people and loose things inside: the sun does not reach them (the room's own surfaces see to that themselves)
    float zbRs = mix( 1.0 - zbRin, 1.0, zbRoomOwn );
    reflectedLight.directDiffuse *= zbRs;
    reflectedLight.directSpecular *= zbRs;
    reflectedLight.indirectDiffuse = reflectedLight.indirectDiffuse * zbRk + zbRg * zbRoomA.rgb * zbRoomTint * mix( ( 1.0 + ( zbRoomZ.y - 1.0 ) * 0.4 ) * ( 0.38 + 0.62 * clamp( zbRn.y * 0.85 + 0.4, 0.0, 1.0 ) ), 0.62 + 0.38 * zbRn.y, zbRoomOwn ) * zbRoomOcc * material.diffuseColor * RECIPROCAL_PI;
#ifdef ZB_OWN_ENV
    // a material that carries a reflection of the room itself (interiors/room/stainless.ts roomEnv) keeps it: only the sky is shut out
    reflectedLight.indirectSpecular *= mix( 1.0, zbRoomOcc, zbRin );
#else
    reflectedLight.indirectSpecular = reflectedLight.indirectSpecular * mix( 1.0, zbRoomA.w, zbRin ) + zbRg * zbRoomA.rgb * 0.3 * zbRoomOcc * ( 1.0 - material.roughness ) * material.specularColor;
#endif
    // People and loose things: a key light from overhead and the open front (the lamps above the tables and the
    // daylight through the shopfront), so they are modelled like the room around them, not lit flat
    if ( zbRoomOwn < 0.5 ) {
      IncidentLight zbRl;
      vec3 zbRd = normalize( vec3( zbRoomF.w * 0.7, 1.0, - zbRoomF.z * 0.7 ) );
      // (most of the extra light people get over the room's own surfaces, roomFront.y, now comes from this side)
      zbRl.color = zbRoomA.rgb * zbRoomTint * ( ( 0.3 + 1.2 * max( zbRoomZ.y - 1.0, 0.0 ) ) * zbRin * zbRoomOcc );
      zbRl.direction = normalize( ( viewMatrix * vec4( zbRd, 0.0 ) ).xyz );
      zbRl.visible = true;
      RE_Direct( zbRl, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );
      // the room's lamps themselves, as the walk-in shader lights the room: beamed point sources (pow(cos, beam) / r^2)
      for ( int i = 0; i < ${ROOM_LAMPS}; i++ ) {
        vec3 zbLc = zbRoomLC[ i ].rgb;
        if ( zbLc.r + zbLc.g + zbLc.b <= 0.0 ) continue;
        vec3 zbLd = zbRoomLP[ i ].xyz - zbRp;
        float zbLr2 = max( dot( zbLd, zbLd ), 0.09 );
        vec3 zbLn = zbLd * inversesqrt( zbLr2 );
        IncidentLight zbLl;
        zbLl.color = zbLc * pow( max( zbLn.y, 0.0001 ), zbRoomLP[ i ].w ) / zbLr2 * zbRin;
        zbLl.direction = normalize( ( viewMatrix * vec4( zbLn, 0.0 ) ).xyz );
        zbLl.visible = true;
        RE_Direct( zbLl, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );
      }
    }
  }
}
#endif
`;

const PARS = /* glsl */ `
#if defined( STANDARD )
uniform sampler2D zbWao;
uniform vec4 zbWaoP;
uniform sampler2D zbNight;
uniform vec4 zbNightP;
uniform sampler2D zbGlow;
uniform vec4 zbSunBox;
uniform vec4 zbRoomF; uniform vec4 zbRoomS; uniform vec4 zbRoomZ; uniform vec4 zbRoomA;
uniform vec4 zbHallF; uniform vec4 zbHallS; uniform vec4 zbHallA; uniform vec4 zbHallK;
uniform vec4 zbSsrP;
uniform vec4 zbHallT;
uniform vec4 zbPpl[ ${PPL_MAX} ];
uniform vec4 zbPplP;
uniform vec4 zbRoomLP[ ${ROOM_LAMPS} ]; uniform vec4 zbRoomLC[ ${ROOM_LAMPS} ];
float zbRoomOcc = 1.0;
float zbPgW = 0.0; // weight of the baked probe light at this pixel (gi/giProbes.ts)
float zbRoomOwn = 0.0;
vec3 zbRoomTint = vec3( 1.0 );
float zbHash( vec2 p ) { return fract( sin( dot( p, vec2( 127.1, 311.7 ) ) ) * 43758.5453 ); }
float zbNoise( vec2 p ) {
  vec2 i = floor( p ), f = fract( p );
  f = f * f * ( 3.0 - 2.0 * f );
  return mix( mix( zbHash( i ), zbHash( i + vec2( 1.0, 0.0 ) ), f.x ), mix( zbHash( i + vec2( 0.0, 1.0 ) ), zbHash( i + vec2( 1.0, 1.0 ) ), f.x ), f.y );
}
#endif
`;

/*
 * Rain: open ground (facing up, near street level, not under a roof in the height field) turns dark
 * and glossy, with standing water in the low spots. Runs before lighting, on roughness and albedo.
 * Materials with their own rain model (the hero ground, src/game/ground/hero) define ZB_OWN_WET.
 */
const WET = /* glsl */ `
#if defined( STANDARD ) && !defined( ZB_OWN_WET )
if ( zbNightP.z > 0.01 ) {
  mat3 zbIw = transpose( mat3( viewMatrix ) );
  vec3 zbWp = cameraPosition + zbIw * ( - vViewPosition );
  vec3 zbWn = normalize( zbIw * cross( dFdx( vViewPosition ), dFdy( vViewPosition ) ) );
  vec2 zbWuv = ( zbWp.xz - vec2( ${BOX_X0.toFixed(1)}, ${BOX_Z0.toFixed(1)} ) ) / ${BOX_SIZE.toFixed(1)};
  float zbRoof = texture2D( zbWao, zbWuv ).r * ${HMAX.toFixed(1)} - zbWp.y;
  float zbW = zbNightP.z * smoothstep( 0.7, 0.92, zbWn.y ) * ( 1.0 - smoothstep( 0.9, 1.8, zbWp.y ) ) * ( 1.0 - smoothstep( 0.4, 1.0, zbRoof ) );
  float zbPud = smoothstep( 0.56, 0.68, zbNoise( zbWp.xz * 0.28 ) * 0.7 + zbNoise( zbWp.xz * 1.3 ) * 0.3 ) * smoothstep( 0.3, 0.8, zbNightP.z );
  roughnessFactor = mix( roughnessFactor, mix( min( roughnessFactor, 0.3 ), 0.04, zbPud ), zbW );
  diffuseColor.rgb *= mix( 1.0, mix( 0.62, 0.45, zbPud ), zbW );
}
#endif
`;

const FRAG = /* glsl */ `
#if defined( STANDARD )
if ( zbWaoP.x > 0.0 || zbNightP.x > 0.0 || zbGiP.x + zbGiP.y > 0.0${BAKED_GI_ON ? ' || zbPgP.x > 0.0' : ''} ) {
  mat3 zbIv = transpose( mat3( viewMatrix ) );
  vec3 zbN = normalize( zbIv * nonPerturbedNormal );
  ${BAKED_GI_ON ? 'vec3 zbPgD0 = reflectedLight.indirectDiffuse, zbPgS0 = reflectedLight.indirectSpecular; // open-sky terms, before any occlusion' : ''}
  vec3 zbP = cameraPosition + zbIv * ( - vViewPosition );
  // Step off the surface (out of the wall, up from the floor) so the lookup lands in the air in front of it.
  vec3 zbQ = zbP + zbN * 0.55 + vec3( 0.0, 0.08, 0.0 );
  vec2 zbUv = ( zbQ.xz - vec2( ${BOX_X0.toFixed(1)}, ${BOX_Z0.toFixed(1)} ) ) / ${BOX_SIZE.toFixed(1)};
  if ( zbUv.x > 0.0 && zbUv.y > 0.0 && zbUv.x < 1.0 && zbUv.y < 1.0 ) {
    vec4 zbH = texture2D( zbWao, zbUv ) * ${HMAX.toFixed(1)};
    float zbY = zbQ.y;
    // Under something: a five-foot way, an arcade, an eave. Light comes in sideways from the street:
    // brighter near the open edge (local roof well above its 3 m surroundings), darker deep inside.
    float zbCov = smoothstep( 0.35, 1.4, zbH.r - zbY );
    float zbV = 1.0;
    vec3 zbTint = vec3( 1.0 );
    if ( zbWaoP.x > 0.0 ) {
      float zbEdge = clamp( ( zbH.r - zbH.g ) / max( zbH.r - zbY, 0.6 ), 0.0, 1.0 );
      float zbVc = mix( 0.08, 0.35, zbEdge );
      // Open air: the horizon raised by the buildings around at three radii (sine of its elevation).
      vec3 zbE = max( zbH.gba - vec3( zbY ), vec3( 0.0 ) );
      vec3 zbR = vec3( 3.0, 9.0, 24.0 );
      vec3 zbS = zbE / sqrt( zbE * zbE + zbR * zbR );
      float zbSm = max( zbS.x * 0.7, max( zbS.y, zbS.z * 0.9 ) );
      float zbVo = 1.0 - zbSm * zbSm;
      zbV = mix( zbVo, zbVc, zbCov );
      // What the sky no longer gives, sunlit street and walls partly give back (one warm bounce).
      zbV = mix( zbV, 1.0, ( 1.0 - zbV ) * zbWaoP.z );
      zbV = mix( 1.0, zbV, zbWaoP.x );
      zbTint = mix( vec3( 1.0 ), vec3( 1.07, 1.0, 0.9 ), ( 1.0 - zbV ) * zbWaoP.y );
    }
    // Baked path-traced irradiance (giVolume.ts) where a volume covers this point; the estimate elsewhere.
    ${BAKED_GI_ON ? 'vec3 zbGiE = vec3( 0.0 ); float zbGiW = 0.0;' : GI_FRAG}
    vec3 zbEst = reflectedLight.indirectDiffuse * zbV * zbTint;
    vec3 zbGiL = zbGiE * material.diffuseColor * RECIPROCAL_PI * zbGiP.z;
    const vec3 zbLw = vec3( 0.2126, 0.7152, 0.0722 );
    reflectedLight.indirectDiffuse = mix( zbEst, zbGiL, zbGiW );
    // debug view (window.__giP.w = 1): red = GI weight, green = baked irradiance, blue = the sky estimate
    if ( zbGiP.w > 0.5 ) {
      reflectedLight.directDiffuse = vec3( 0.0 ); reflectedLight.directSpecular = vec3( 0.0 ); reflectedLight.indirectSpecular = vec3( 0.0 );
      reflectedLight.indirectDiffuse = vec3( zbGiW, dot( zbGiE, zbLw ), dot( zbEst, zbLw ) / max( dot( material.diffuseColor, zbLw ), 0.02 ) ) * 0.5;
    }
    // Path-traced probe zones (gi/giProbes.ts) replace both where they cover the point.
    ${BAKED_GI_ON ? PG_APPLY : ''}
    // a local reflection probe (the hall's, the dressing's) already holds the roof and the walls: only the sky
    // environment needs the sky visibility
    #if defined( ZB_LOCAL_ENV ) && defined( USE_ENVMAP )
    #elif defined( ZB_HALL_PROBE ) && defined( USE_ENVMAP )
    // the hall probe where it applies (maxwellLight.ts useHallProbe), the sky elsewhere
    reflectedLight.indirectSpecular *= mix( zbV * zbV, 1.0, zbHlHit );
    #else
    reflectedLight.indirectSpecular *= zbV * zbV;
    #endif
    // Contact shade on the ground: where the height field rises within about 0.75 m (the foot of a wall,
    // a column, a kiosk, a planter, the edge of a canopy) that side of the sky is gone. The sky estimate
    // and the metre-spaced GI probes are both too coarse to show it, and without it buildings float.
    if ( zbN.y > 0.8 && zbWaoP.w > 0.0 ) {
      vec2 zbCu = ( zbP.xz - vec2( ${BOX_X0.toFixed(1)}, ${BOX_Z0.toFixed(1)} ) ) / ${BOX_SIZE.toFixed(1)};
      float zbCy = zbP.y / ${HMAX.toFixed(1)};
      const float zbCr = ${(0.75 / BOX_SIZE).toFixed(6)};
      const float zbCa = ${(0.25 / HMAX).toFixed(6)}, zbCb = ${(1.3 / HMAX).toFixed(6)};
      float zbCo = smoothstep( zbCa, zbCb, texture2D( zbWao, zbCu + vec2( zbCr, 0.0 ) ).r - zbCy )
        + smoothstep( zbCa, zbCb, texture2D( zbWao, zbCu + vec2( -zbCr, 0.0 ) ).r - zbCy )
        + smoothstep( zbCa, zbCb, texture2D( zbWao, zbCu + vec2( 0.5 * zbCr, 0.866 * zbCr ) ).r - zbCy )
        + smoothstep( zbCa, zbCb, texture2D( zbWao, zbCu + vec2( -0.5 * zbCr, 0.866 * zbCr ) ).r - zbCy )
        + smoothstep( zbCa, zbCb, texture2D( zbWao, zbCu + vec2( 0.5 * zbCr, -0.866 * zbCr ) ).r - zbCy )
        + smoothstep( zbCa, zbCb, texture2D( zbWao, zbCu + vec2( -0.5 * zbCr, -0.866 * zbCr ) ).r - zbCy );
      zbCo /= 6.0;
      // strongest where half the ring is blocked (a wall's foot); under a whole roof the shade is already there
      float zbCt = 1.0 - zbWaoP.w * smoothstep( 0.0, 0.5, zbCo ) * ( 1.0 - 0.6 * smoothstep( 0.6, 1.0, zbCo ) );
      reflectedLight.indirectDiffuse *= zbCt;
      reflectedLight.indirectSpecular *= zbCt;
    }
    if ( zbNightP.x > 0.0 ) {
      // Lamp pools: strongest on the ground, fading up walls and people, absent under the five-foot way
      // ceilings and on anything facing down.
      vec4 zbNL = texture2D( zbNight, ( zbP.xz - vec2( ${BOX_X0.toFixed(1)}, ${BOX_Z0.toFixed(1)} ) ) / ${BOX_SIZE.toFixed(1)} ) * ${NIGHT_SCALE.toFixed(1)};
      float zbUp = clamp( 0.5 + 0.5 * zbN.y, 0.0, 1.0 );
      float zbFade = clamp( 1.0 - zbP.y / zbNightP.y, 0.0, 1.0 ) * zbUp * ( 1.0 - 0.85 * zbCov );
      // five-foot-way tubes and shop lights: low and close, so they light under the arcade as well
      vec3 zbLow = vec3( 1.0, 0.93, 0.8 ) * zbNL.a * clamp( 1.0 - zbP.y / 4.2, 0.0, 1.0 ) * zbUp;
      vec3 zbL = zbNL.rgb * zbFade + zbLow;
      // Facades: the pools in front of a wall light it from below, fading up the storeys (lamps reach
      // the second floor, shop light the first), so the street walls carry the light, not flat grey.
      float zbSide = 1.0 - abs( zbN.y );
      vec4 zbNW = texture2D( zbNight, ( zbP.xz + zbN.xz * 1.8 - vec2( ${BOX_X0.toFixed(1)}, ${BOX_Z0.toFixed(1)} ) ) / ${BOX_SIZE.toFixed(1)} ) * ${NIGHT_SCALE.toFixed(1)};
      zbL += ( zbNW.rgb * clamp( 1.1 - zbP.y / 12.0, 0.0, 1.0 ) + vec3( 1.0, 0.9, 0.74 ) * zbNW.a * clamp( 1.0 - zbP.y / 6.0, 0.0, 1.0 ) ) * zbSide * 0.5;
      reflectedLight.indirectDiffuse += zbL * zbNightP.x * material.diffuseColor;
      // a soft sheen of the lamp on smoother surfaces (wet-looking asphalt, car paint, tiles)
      // (much stronger on wet ground: the pools and lanterns glint in the standing water)
      float zbGl = 1.0 - material.roughness;
      if ( zbNightP.z > 0.01 && zbN.y > 0.7 ) {
        // Wet ground mirrors the lanterns: follow the reflected view ray up to the lantern plane and
        // read the glow map there (soft, as in rain-dimpled water); glossier puddles reflect more.
        vec3 zbVd = normalize( cameraPosition - zbP );
        vec3 zbR = reflect( - zbVd, zbN );
        if ( zbR.y > 0.02 ) {
          vec2 zbRq = zbP.xz + zbR.xz * ( ( zbNightP.w - zbP.y ) / zbR.y );
          vec3 zbRg = texture2D( zbGlow, ( zbRq - vec2( ${BOX_X0.toFixed(1)}, ${BOX_Z0.toFixed(1)} ) ) / ${BOX_SIZE.toFixed(1)} ).rgb * ${NIGHT_SCALE.toFixed(1)};
          float zbF = 0.04 + 0.96 * pow( 1.0 - max( dot( zbVd, zbN ), 0.0 ), 5.0 );
          reflectedLight.indirectSpecular += zbRg * zbNightP.x * zbGl * zbGl * mix( 0.25, 1.0, zbF ) * 1.6;
        }
      }
      // At night the environment map is still the (dimmed) day sky: glossy wet ground would mirror it as
      // a pale sheet. There the night reflects only what is lit: the pools and the lanterns.
      float zbWetUp = zbNightP.z * smoothstep( 0.7, 0.92, zbN.y );
      reflectedLight.indirectSpecular *= 1.0 - zbNightP.x * zbWetUp;
      reflectedLight.indirectSpecular += zbL * zbNightP.x * 0.35 * ( 1.0 - 0.6 * zbWetUp ) * zbGl * zbUp;
    }
  }
}
#endif
`;

/*
 * The share of what this pixel shows that is a sharp mirror image (Schlick Fresnel at this view angle, only for
 * near-mirror surfaces: puddles, car clearcoat, polished stone, glazing), for the screen-space reflection pass.
 * Rougher surfaces keep their blurred environment and probes only (the pass has no roughness to blur with).
 */
const SSR_ALPHA = /* glsl */ `
#if defined( STANDARD ) && defined( OPAQUE )
if ( zbSsrP.x > 0.5 ) {
  float zbSf = pow( 1.0 - saturate( dot( geometryNormal, geometryViewDir ) ), 5.0 );
  vec3 zbSF = material.specularColor + ( 1.0 - material.specularColor ) * zbSf;
  float zbSk = smoothstep( 0.3, 0.06, material.roughness ) * dot( zbSF, vec3( 0.3333 ) );
  #ifdef USE_CLEARCOAT
  float zbSc = material.clearcoat * smoothstep( 0.3, 0.06, material.clearcoatRoughness ) * ( 0.04 + 0.96 * pow( 1.0 - saturate( dot( geometryClearcoatNormal, geometryViewDir ) ), 5.0 ) );
  zbSk += zbSc * ( 1.0 - zbSk );
  #endif
  gl_FragColor.a = 1.0 - clamp( zbSk, 0.0, 0.95 );
}
#endif
`;

/*
 * People's contact shade: a soft disc under each of the people nearest the camera on whatever faces up below their
 * hips (floor, paving, stool tops). The sky and bounce light (and indoors, where the light comes from overhead, the
 * lamps too) are partly blocked by the body above; the sun's part is the shadow map's. Not on skinned meshes: a
 * person does not shade their own shoes.
 */
const PPL = /* glsl */ `
#if defined( STANDARD ) && !defined( USE_SKINNING )
if ( zbPplP.x > 0.5 ) {
  mat3 zbPi = transpose( mat3( viewMatrix ) );
  vec3 zbPn = normalize( zbPi * nonPerturbedNormal );
  if ( zbPn.y > 0.5 ) {
    vec3 zbPp = cameraPosition + zbPi * ( - vViewPosition );
    float zbPk = 1.0, zbPkc = 1.0;
    for ( int i = 0; i < ${PPL_MAX}; i++ ) {
      if ( float( i ) >= zbPplP.x ) break;
      vec4 zbQ = zbPpl[ i ];
      vec2 zbQd = zbPp.xz - zbQ.xz;
      float zbQh = zbPp.y - zbQ.y;
      float zbQr = length( zbQd );
      if ( zbQr < zbQ.w && zbQh > -0.8 && zbQh < 1.0 ) {
        // a body occludes most of the sky and bounce right at its feet (the dark line where shoes meet the
        // ground, about a foot across) and a little in a wider ring: tight core + soft skirt, as in the photos
        float zbQc = 1.0 - smoothstep( 0.0, 0.45 * zbQ.w, zbQr );
        float zbQs = 1.0 - zbQr / zbQ.w;
        float zbQo = clamp( 0.85 * zbQc * zbQc + 0.6 * zbQs * sqrt( zbQs ), 0.0, 0.94 );
        float zbQv = 1.0 - smoothstep( 0.5, 1.0, zbQh );
        zbPk *= 1.0 - zbQo * zbQv;
        // the core (right under the shoes) is dark under any light, the sun included: the feet hide it
        zbPkc *= 1.0 - 0.8 * zbQc * zbQc * zbQv;
      }
    }
    float zbPs = zbPplP.y * ( 1.0 - zbPk );
    if ( zbPs > 0.0 ) {
      vec2 zbPu = ( zbPp.xz - vec2( ${BOX_X0.toFixed(1)}, ${BOX_Z0.toFixed(1)} ) ) / ${BOX_SIZE.toFixed(1)};
      float zbPc = smoothstep( 0.4, 1.0, texture2D( zbWao, zbPu ).r * ${HMAX.toFixed(1)} - zbPp.y );
      reflectedLight.indirectDiffuse *= 1.0 - zbPs;
      reflectedLight.indirectSpecular *= 1.0 - zbPs;
      reflectedLight.directDiffuse *= 1.0 - max( zbPs * zbPc * 0.85, zbPplP.y * ( 1.0 - zbPkc ) );
    }
  }
}
#endif
`;

let patched = false;
/** Hooks the field into every MeshStandard/Physical material compiled from now on. Call before the city compiles. */
export function installWorldAO() {
  if (patched) return;
  patched = true;
  THREE.ShaderChunk.aomap_pars_fragment =
    THREE.ShaderChunk.aomap_pars_fragment + PARS + (BAKED_GI_ON ? '#if defined( STANDARD )\nuniform vec4 zbGiP;\n#endif\n' + PG_PARS : GI_PARS);
  THREE.ShaderChunk.aomap_fragment = THREE.ShaderChunk.aomap_fragment + FRAG + FAR_SUN + ROOM + HALL + PPL;
  THREE.ShaderChunk.roughnessmap_fragment = THREE.ShaderChunk.roughnessmap_fragment + WET;
  THREE.ShaderChunk.opaque_fragment = THREE.ShaderChunk.opaque_fragment + SSR_ALPHA;
  for (const id of ['standard', 'physical'] as const) {
    const u = THREE.ShaderLib[id].uniforms as Record<string, THREE.IUniform>;
    u.zbWao = { value: waoTexture };
    u.zbWaoP = { value: waoParams };
    u.zbNight = { value: nightTexture };
    u.zbNightP = { value: nightParams };
    u.zbGlow = { value: glowTexture };
    u.zbSunBox = { value: sunBox };
    u.zbRoomF = { value: roomFrame };
    u.zbRoomS = { value: roomSize };
    u.zbRoomZ = { value: roomFront };
    u.zbRoomA = { value: roomAmbient };
    u.zbHallF = { value: hallFrame };
    u.zbHallS = { value: hallSize };
    u.zbHallA = { value: hallAmbient };
    u.zbHallK = { value: hallStall };
    u.zbSsrP = { value: ssrParams };
    u.zbHallT = { value: hallTubes };
    u.zbPpl = { value: pplSpots };
    u.zbPplP = { value: pplParams };
    u.zbRoomLP = { value: roomLampP };
    u.zbRoomLC = { value: roomLampC };
    giUniforms(u);
    if (BAKED_GI_ON) pgUniforms(u);
  }
}
installWorldAO();

export interface WorldAOOptions {
  /** Texture size: 2048 (medium/high) or 1024 (low). */
  size: number;
  /** Objects to leave out of the height field (people, vehicles, the Google tiles...). */
  exclude?: (o: THREE.Object3D) => boolean;
}

/**
 * Draw the static city from above and build the field. Runs on the GPU in a few passes; the temporary
 * targets are freed before it returns. Call once the city is in the scene (and again if it changes).
 */
export function bakeWorldAO(renderer: THREE.WebGLRenderer, scene: THREE.Scene, opts: WorldAOOptions) {
  const N = opts.size;
  const t0 = performance.now();
  // 1. Depth from above, packed into RGBA8 (an orthographic camera's depth is linear in height).
  const TOP = 250, NEAR = 1, FAR = 262; // covers heights -11 .. 249 m
  const cam = new THREE.OrthographicCamera(0, BOX_SIZE, 0, -BOX_SIZE, NEAR, FAR);
  // Looking straight down with +x to the right and +z down the image, so uv = (x - x0, z - z0) / size.
  cam.position.set(BOX_X0, TOP, BOX_Z0);
  cam.up.set(0, 0, -1);
  cam.lookAt(BOX_X0, 0, BOX_Z0);
  cam.updateMatrixWorld();
  const depthRT = new THREE.WebGLRenderTarget(N, N, { depthBuffer: true, type: THREE.UnsignedByteType, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, generateMipmaps: false });
  const depthMat = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking });
  const hidden: THREE.Object3D[] = [];
  scene.traverse((o) => {
    if (!o.visible) return;
    const m = (o as THREE.Mesh).material as THREE.Material | THREE.Material[] | undefined;
    const mats = Array.isArray(m) ? m : m ? [m] : [];
    const drop =
      (o as THREE.SkinnedMesh).isSkinnedMesh ||
      (o as THREE.Points).isPoints ||
      (o as THREE.Line).isLine ||
      (o as THREE.Sprite).isSprite ||
      // leaf cards and glass: trees already cast real shadows, and a canopy is not a roof
      mats.some((mm) => mm.transparent || mm.alphaTest > 0 || (mm as THREE.MeshBasicMaterial).alphaMap) ||
      (opts.exclude ? opts.exclude(o) : false);
    if (drop) {
      o.visible = false;
      hidden.push(o);
    }
  });
  const prevOverride = scene.overrideMaterial;
  const prevBg = scene.background;
  const prevFog = scene.fog;
  const prevTarget = renderer.getRenderTarget();
  const prevClear = renderer.getClearColor(new THREE.Color());
  const prevAlpha = renderer.getClearAlpha();
  const prevAutoClear = renderer.autoClear;
  const prevShadow = renderer.shadowMap.autoUpdate;
  scene.overrideMaterial = depthMat;
  scene.background = null;
  scene.fog = null;
  renderer.shadowMap.autoUpdate = false;
  renderer.autoClear = true;
  renderer.setRenderTarget(depthRT);
  renderer.setClearColor(0xffffff, 1); // packed depth 1.0 = the far plane = ground level -11 m
  renderer.clear();
  renderer.render(scene, cam);
  for (const o of hidden) o.visible = true;
  scene.overrideMaterial = prevOverride;
  scene.background = prevBg;
  scene.fog = prevFog;
  depthMat.dispose();

  // 2. Unpack to height (float), with mipmaps for the wide averages.
  const fsq = new THREE.Mesh(new THREE.PlaneGeometry(2, 2));
  const fsCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const vs = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';
  const hRT = new THREE.WebGLRenderTarget(N, N, { type: THREE.HalfFloatType, format: THREE.RedFormat, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: true, depthBuffer: false });
  fsq.material = new THREE.ShaderMaterial({
    uniforms: { tD: { value: depthRT.texture } },
    vertexShader: vs,
    fragmentShader: /* glsl */ `
      #include <packing>
      uniform sampler2D tD; varying vec2 vUv;
      void main(){
        // the camera has world z = z0 at the top of the image: flip so v = (z - z0) / size like everything else
        float d = unpackRGBAToDepth(texture2D(tD, vec2(vUv.x, 1.0 - vUv.y)));
        float y = ${TOP.toFixed(1)} - (${NEAR.toFixed(1)} + d * ${(FAR - NEAR).toFixed(1)});
        gl_FragColor = vec4(max(y, 0.0), 0.0, 0.0, 1.0);
      }`,
  });
  renderer.setRenderTarget(hRT);
  renderer.render(fsq, fsCam);
  (fsq.material as THREE.Material).dispose();
  depthRT.dispose();

  // 3. Local height plus three ring averages into the shared RGBA8 field.
  const outRT = new THREE.WebGLRenderTarget(N, N, { type: THREE.UnsignedByteType, depthBuffer: false, generateMipmaps: false });
  const texel = BOX_SIZE / N; // metres per texel
  fsq.material = new THREE.ShaderMaterial({
    uniforms: { tH: { value: hRT.texture }, uTexel: { value: 1 / N } },
    vertexShader: vs,
    fragmentShader: /* glsl */ `
      uniform sampler2D tH; uniform float uTexel; varying vec2 vUv;
      float ring(float rMetres) {
        float rt = rMetres / ${texel.toFixed(4)};          // radius in texels
        float lod = max(0.0, log2(rt * 0.5));               // mip whose texel is about half the step
        float s = textureLod(tH, vUv, lod).r * 0.2;
        float w = 0.2;
        for (int i = 0; i < 12; i++) {
          float a = float(i) * 0.5235988;
          vec2 o = vec2(cos(a), sin(a));
          s += textureLod(tH, vUv + o * rt * uTexel, lod).r; w += 1.0;
          s += textureLod(tH, vUv + o * rt * 0.5 * uTexel, lod).r * 0.6; w += 0.6;
        }
        return s / w;
      }
      void main(){
        float h0 = texture2D(tH, vUv).r;
        // local max over the 3x3 texels so thin roofs and eaves are not lost between samples
        for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) h0 = max(h0, textureLod(tH, vUv + vec2(float(i), float(j)) * uTexel * 0.5, 0.0).r);
        gl_FragColor = clamp(vec4(h0, ring(3.0), ring(9.0), ring(24.0)) / ${HMAX.toFixed(1)}, 0.0, 1.0);
      }`,
  });
  renderer.setRenderTarget(outRT);
  renderer.render(fsq, fsCam);
  (fsq.material as THREE.Material).dispose();
  fsq.geometry.dispose();
  hRT.dispose();

  // Debug (?waodump): a PNG of the field for checking the bake (R roof, G/B/A ring means).
  if (typeof window !== 'undefined' && /[?&]waodump/.test(window.location.search)) {
    const px = new Uint8Array(N * N * 4);
    renderer.readRenderTargetPixels(outRT, 0, 0, N, N, px);
    const cv = document.createElement('canvas');
    cv.width = cv.height = N;
    const id = new ImageData(new Uint8ClampedArray(px.buffer), N, N);
    for (let i = 3; i < id.data.length; i += 4) id.data[i] = 255;
    cv.getContext('2d')!.putImageData(id, 0, 0);
    (window as unknown as { __waoPng: string }).__waoPng = cv.toDataURL('image/png');
  }

  // A small page copy of the roof heights (1024 px, 1 MB) for the camera's eye adaptation: is there a roof overhead?
  try {
    const px = new Uint8Array(N * N * 4);
    renderer.readRenderTargetPixels(outRT, 0, 0, N, N, px);
    const M = COVER_N, k = N / M;
    for (let j = 0; j < M; j++) for (let i = 0; i < M; i++) coverField[j * M + i] = px[(Math.floor(j * k) * N + Math.floor(i * k)) * 4];
    coverReady = true;
  } catch {
    coverReady = false;
  }

  // 4. Copy into the texture every material already samples (same object, so no recompiles).
  if (waoTexture.image.width !== N) {
    waoTexture.dispose();
    waoTexture.image = { width: N, height: N } as unknown as typeof waoTexture.image;
    waoTexture.needsUpdate = true;
  }
  renderer.copyFramebufferToTexture(waoTexture);
  outRT.dispose();

  renderer.setRenderTarget(prevTarget);
  renderer.setClearColor(prevClear, prevAlpha);
  renderer.autoClear = prevAutoClear;
  renderer.shadowMap.autoUpdate = prevShadow;
  return performance.now() - t0;
}

const COVER_N = 1024;
const coverField = new Uint8Array(COVER_N * COVER_N);
let coverReady = false;
/** 0..1: how much of the spot round (x, z) has a roof at least 0.6 m above height y (five-foot ways, halls, canopies). */
export function roofOverhead(x: number, y: number, z: number): number {
  if (!coverReady) return 0;
  let c = 0;
  for (const [dx, dz] of [[0, 0], [1.2, 0], [-1.2, 0], [0, 1.2], [0, -1.2]]) {
    const i = Math.floor(((x + dx - BOX_X0) / BOX_SIZE) * COVER_N), j = Math.floor(((z + dz - BOX_Z0) / BOX_SIZE) * COVER_N);
    if (i < 0 || j < 0 || i >= COVER_N || j >= COVER_N) continue;
    if ((coverField[j * COVER_N + i] / 255) * HMAX > y + 0.6) c += 0.2;
  }
  return c;
}

export interface NightLight {
  x: number;
  z: number;
  /** height of the source (m): sets the pool's spread */
  h: number;
  color: THREE.Color;
  /** irradiance on the ground straight below, before NIGHT_SCALE */
  power: number;
  /** A low source (five-foot-way tube, shop light): drawn into alpha, tighter, and it lights under cover too. */
  low?: boolean;
}

/**
 * Draw every night light's pool into the night field (additive, from above). A pool follows a
 * street lamp's cut-off optic at height h, (h^2 / (r^2 + h^2))^3.2, out to 2.0 h: distinct pools with dark gaps between lamps.
 */
export function bakeNightLights(renderer: THREE.WebGLRenderer, lights: NightLight[], size: number) {
  const t0 = performance.now();
  const N = size;
  const n = lights.length;
  if (!n) return 0;
  const geo = new THREE.InstancedBufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, -1, 0, 1, 1, 0, -1, 1, 0], 3));
  const inst = new Float32Array(n * 4);
  const col = new Float32Array(n * 3);
  lights.forEach((l, i) => {
    inst.set([l.x, l.z, l.h, l.power], i * 4);
    if (l.low) col.set([-1, 0, 0], i * 3);
    else col.set([l.color.r, l.color.g, l.color.b], i * 3);
  });
  geo.setAttribute('aL', new THREE.InstancedBufferAttribute(inst, 4));
  geo.setAttribute('aC', new THREE.InstancedBufferAttribute(col, 3));
  geo.instanceCount = n;
  const mat = new THREE.RawShaderMaterial({
    glslVersion: THREE.GLSL3,
    blending: THREE.CustomBlending,
    blendEquation: THREE.AddEquation,
    blendSrc: THREE.OneFactor,
    blendDst: THREE.OneFactor,
    blendSrcAlpha: THREE.OneFactor,
    blendDstAlpha: THREE.OneFactor,
    depthTest: false,
    depthWrite: false,
    transparent: true,
    vertexShader: /* glsl */ `
      precision highp float;
      in vec3 position; in vec4 aL; in vec3 aC;
      out vec2 vR; out vec3 vC; out float vH; out float vLow;
      void main() {
        vLow = aC.r < 0.0 ? 1.0 : 0.0;
        float R = aL.z * mix(2.0, 1.7, vLow);
        vec2 w = aL.xy + position.xy * R;
        vR = position.xy * R; vC = max(aC, 0.0) * aL.w / ${NIGHT_SCALE.toFixed(1)}; vH = aL.z;
        if (vLow > 0.5) vC = vec3(aL.w / ${NIGHT_SCALE.toFixed(1)});
        vec2 uv = (w - vec2(${BOX_X0.toFixed(1)}, ${BOX_Z0.toFixed(1)})) / ${BOX_SIZE.toFixed(1)};
        gl_Position = vec4(uv * 2.0 - 1.0, 0.0, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      precision highp float;
      in vec2 vR; in vec3 vC; in float vH; in float vLow;
      out vec4 o;
      void main() {
        float r2 = dot(vR, vR), h2 = vH * vH;
        if (vLow > 0.5) {
          // bare tube a few metres up: a Lambert-ish pool fading out by 1.7 h
          float e = pow(h2 / (r2 + h2), 1.5) * (1.0 - smoothstep(0.4, 1.0, sqrt(r2) / (vH * 1.7)));
          o = vec4(0.0, 0.0, 0.0, vC.r * e);
        } else {
          float e = pow(h2 / (r2 + h2), 3.2) * (1.0 - smoothstep(0.45, 1.0, sqrt(r2) / (vH * 2.0)));
          o = vec4(vC * e, 0.0);
        }
      }`,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.frustumCulled = false;
  const cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const rt = new THREE.WebGLRenderTarget(N, N, { type: THREE.UnsignedByteType, depthBuffer: false, generateMipmaps: false });
  const prevTarget = renderer.getRenderTarget();
  const prevClear = renderer.getClearColor(new THREE.Color());
  const prevAlpha = renderer.getClearAlpha();
  renderer.setRenderTarget(rt);
  renderer.setClearColor(0x000000, 0);
  renderer.clear();
  renderer.render(mesh, cam);
  if (nightTexture.image.width !== N) {
    nightTexture.dispose();
    nightTexture.image = { width: N, height: N } as unknown as typeof nightTexture.image;
    nightTexture.needsUpdate = true;
  }
  renderer.copyFramebufferToTexture(nightTexture);
  renderer.setRenderTarget(prevTarget);
  renderer.setClearColor(prevClear, prevAlpha);
  rt.dispose();
  geo.dispose();
  mat.dispose();
  return performance.now() - t0;
}

/**
 * Draw the overhead lights (LED curtains, garlands, medallions, lanterns), seen from below at their
 * height, into glowTexture as soft coloured discs. Wet ground reads it to show their reflections.
 */
export function bakeLanternGlow(renderer: THREE.WebGLRenderer, pts: { x: number; z: number; color: THREE.Color; power: number }[], size: number, radius = 0.55) {
  const t0 = performance.now();
  const n = pts.length;
  if (!n) return 0;
  const geo = new THREE.InstancedBufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, -1, 0, 1, 1, 0, -1, 1, 0], 3));
  const inst = new Float32Array(n * 2);
  const col = new Float32Array(n * 3);
  pts.forEach((p, i) => {
    inst.set([p.x, p.z], i * 2);
    col.set([p.color.r * p.power, p.color.g * p.power, p.color.b * p.power], i * 3);
  });
  geo.setAttribute('aP', new THREE.InstancedBufferAttribute(inst, 2));
  geo.setAttribute('aC', new THREE.InstancedBufferAttribute(col, 3));
  geo.instanceCount = n;
  const mat = new THREE.RawShaderMaterial({
    glslVersion: THREE.GLSL3,
    blending: THREE.CustomBlending, // One/One: AdditiveBlending would scale by the (zero) alpha
    blendEquation: THREE.AddEquation,
    blendSrc: THREE.OneFactor,
    blendDst: THREE.OneFactor,
    depthTest: false,
    depthWrite: false,
    transparent: true,
    vertexShader: /* glsl */ `
      precision highp float;
      in vec3 position; in vec2 aP; in vec3 aC; out vec2 vR; out vec3 vC;
      void main() {
        // at least a texel and a half wide, so a lantern never falls between texels
        float R = max(${radius.toFixed(2)}, 1.5 * ${BOX_SIZE.toFixed(1)} / ${size.toFixed(1)});
        vR = position.xy; vC = aC;
        vec2 uv = (aP + position.xy * R - vec2(${BOX_X0.toFixed(1)}, ${BOX_Z0.toFixed(1)})) / ${BOX_SIZE.toFixed(1)};
        gl_Position = vec4(uv * 2.0 - 1.0, 0.0, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      precision highp float;
      in vec2 vR; in vec3 vC; out vec4 o;
      void main() {
        float e = exp(-dot(vR, vR) * 3.0);
        o = vec4(vC * e / ${NIGHT_SCALE.toFixed(1)}, 0.0);
      }`,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.frustumCulled = false;
  const cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const rt = new THREE.WebGLRenderTarget(size, size, { type: THREE.UnsignedByteType, depthBuffer: false, generateMipmaps: false });
  const prevTarget = renderer.getRenderTarget();
  const prevClear = renderer.getClearColor(new THREE.Color());
  const prevAlpha = renderer.getClearAlpha();
  renderer.setRenderTarget(rt);
  renderer.setClearColor(0x000000, 0);
  renderer.clear();
  renderer.render(mesh, cam);
  if (glowTexture.image.width !== size) {
    glowTexture.dispose();
    glowTexture.image = { width: size, height: size } as unknown as typeof glowTexture.image;
    glowTexture.needsUpdate = true;
  }
  renderer.copyFramebufferToTexture(glowTexture);
  renderer.setRenderTarget(prevTarget);
  renderer.setClearColor(prevClear, prevAlpha);
  rt.dispose();
  geo.dispose();
  mat.dispose();
  return performance.now() - t0;
}

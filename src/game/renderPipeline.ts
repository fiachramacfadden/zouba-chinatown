import * as THREE from 'three';
import { loadTexture } from './ktx';
import { RGBELoader } from 'three/examples/jsm/loaders/RGBELoader.js';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { SMAAPass } from 'three/examples/jsm/postprocessing/SMAAPass.js';
import { N8AOPass } from 'n8ao';
import { FullScreenQuad, Pass } from 'three/examples/jsm/postprocessing/Pass.js';
import { sgtDate, sunPosition } from './env/sunPosition';
import { PhotoCamera } from './photoCamera';

/**
 * Photographic render pipeline: hazy Poly Haven sky (IBL + visible sky), screen-space AO,
 * bloom, Khronos PBR Neutral tone mapping, SMAA/FXAA and a camera-like grade (gentle S-curve,
 * warm highlights, contrast-adaptive sharpening, fine grain, faint vignette, muted saturation).
 *
 * Quality tiers:
 *   high   : AO (full res) + bloom + SMAA + full grade (lens CA), 4096 shadow map, DPR <= 1.5
 *   medium : AO (full res, 8 samples, two 8-tap denoise passes) + one fused output pass
 *            (tone map + sRGB + FXAA + CAS + grade), night-only bloom, 2048 shadows, DPR <= 1.25 (default)
 *   low    : fused output pass without FXAA or AO, night-only bloom, 1024 shadows, DPR 1
 *
 * On medium/low the whole post chain after the scene render is a single full-screen pass
 * (two at night), which is what keeps Retina laptops at 60 fps. Under resolution pressure the
 * AO pass is the first thing dropped.
 */
export type GfxQuality = 'low' | 'medium' | 'high';

export interface TierSettings {
  /** Upper bound for the 3D canvas pixel ratio (adaptive resolution scales below this). */
  maxPixelRatio: number;
  shadowMapSize: number;
  /** Shadow casters further than this from the camera (people, cars) stop casting. */
  shadowCasterDistance: number;
  /** Google tiles screen-space error target (px): higher = fewer, coarser background tiles. */
  tilesErrorTarget: number;
  /** People (and their draw calls) beyond this distance are hidden. */
  peopleDistance: number;
  /** Half-size (m) of the sun's shadow box around the player: smaller = fewer shadow casters. */
  shadowHalf: number;
  /** Re-render the shadow map every N frames on foot (high also re-renders while moving/driving). */
  shadowEvery: number;
  /** Traverse the Google tileset every N frames on foot (every 2nd while driving below high). */
  tilesEvery: number;
  /** Small static props (<1.2 m) never cast shadows (they always stop while driving). */
  smallCastersOff: boolean;
  /** Multiplier on shophouse street-detail draw distances (props, trim, tiles, tubes). */
  detailScale: number;
  /** Google tiles kept in memory (MB, the tile cache's own estimate of geometry plus textures): min, max. */
  tileCacheMB: [number, number];
  /** Crowd bodies nearest the camera that may wear 2048 px maps at once (peopleHd.ts); 0 = none. */
  hdPeople: number;
}

export const TIER_SETTINGS: Record<GfxQuality, TierSettings> = {
  high: { maxPixelRatio: 1.5, shadowMapSize: 4096, shadowCasterDistance: 60, tilesErrorTarget: 6, peopleDistance: 110, shadowHalf: 66, shadowEvery: 2, tilesEvery: 2, smallCastersOff: false, detailScale: 1.2, tileCacheMB: [300, 400], hdPeople: 3 },
  medium: { maxPixelRatio: 1.25, shadowMapSize: 2048, shadowCasterDistance: 32, tilesErrorTarget: 10, peopleDistance: 65, shadowHalf: 58, shadowEvery: 2, tilesEvery: 2, smallCastersOff: false, detailScale: 1, tileCacheMB: [300, 400], hdPeople: 2 },
  low: { maxPixelRatio: 1, shadowMapSize: 1024, shadowCasterDistance: 18, tilesErrorTarget: 16, peopleDistance: 45, shadowHalf: 46, shadowEvery: 3, tilesEvery: 3, smallCastersOff: true, detailScale: 0.6, tileCacheMB: [110, 160], hdPeople: 0 },
};

/**
 * The key light is the real Singapore sun (env/sunPosition.ts, NOAA ephemeris) at midday in December,
 * 12:30 SGT (half an hour before solar noon): azimuth ~165 deg, 65 deg up, from the south-south-east.
 * It shines down Pagoda, Temple and Smith St from their South Bridge Rd end, so about two thirds of the
 * paving is in sun and the south-west fronts throw a 3 to 4 m shadow, as in dated midday photographs
 * of Pagoda St (Commons, 2025-02-24 11:23 to 11:47). At 14:45, the earlier setting, the whole street
 * floor was in building shade and read as overcast. SUN_OFFSET is the sun's direction at
 * shadow-camera distance from its target. Shared with the directional light, the sky and the GI bake.
 */
export const SUN_TIME = sgtDate(2026, 12, 8, 12, 30);
const _sun = sunPosition(SUN_TIME).direction;
export const SUN_OFFSET = new THREE.Vector3(_sun.x, _sun.y, _sun.z).normalize().multiplyScalar(134);
export const SUN_DIR = SUN_OFFSET.clone().normalize();

// The sky is Poly Haven's kloofendal_48d_partly_cloudy_puresky: clear blue with fair-weather cumulus, the
// sky of the dated midday references. Its sun sits at u = 0.5935, 47.6 deg elevation.
const HDRI_SUN_AZ = 0.5935 * Math.PI * 2 - Math.PI;
const HDRI_SUN_EL = 47.64;
/** The day sky HDRI (also read by photo mode, so the two always light the scene the same way). */
export const DAY_HDRI_URL = '/textures/env_kloofendal_48d_1k.hdr';
const DAY_SKY_URL = '/textures/sky_kloofendal_48d_top.jpg';
/** Yaw added to a world direction to find its place in the HDRI, so the HDRI sun lines up with the light. */
export const SKY_YAW = HDRI_SUN_AZ - Math.atan2(SUN_OFFSET.z, SUN_OFFSET.x);
/**
 * The photographed sun is lower than the game's (47.6 deg against about 65): elevations are remapped
 * so the bright patch of sky round the photo's sun sits behind the game's sun. Below the sun the sky
 * is stretched a little, above it compressed, with the change of slope eased over +-SKY_KNEE degrees.
 */
const GAME_SUN_EL = (Math.asin(SUN_DIR.y) * 180) / Math.PI;
const SKY_S0 = HDRI_SUN_EL / GAME_SUN_EL;
const SKY_S1 = (90 - HDRI_SUN_EL) / (90 - GAME_SUN_EL);
const SKY_KNEE = 8;
/** Elevation in the game's sky (degrees, 0..90) -> elevation to read in the photo. */
export function skyWarpEl(e: number): number {
  const t = (e - GAME_SUN_EL + SKY_KNEE) / (2 * SKY_KNEE);
  const g = t <= 0 ? 0 : t >= 1 ? t - 0.5 : t * t * t - 0.5 * t * t * t * t;
  return Math.min(90, SKY_S0 * e + (SKY_S1 - SKY_S0) * 2 * SKY_KNEE * g);
}

/** Humid Singapore horizon haze: the fog, the sky's horizon and distant tiles all share it. */
export const DAY_HAZE = new THREE.Color('#c3d3e0');
export const DAY_FOG_DENSITY = 0.0011;
/**
 * Day light levels, set from measured tones in dated midday photographs of Pagoda St (Commons,
 * 2025-02-24): sunlit paving sits about seven times brighter than a cast shadow on the same paving,
 * and the shadow is bluer than the sunlit stone by about a third. That is a clear tropical noon:
 * direct sun four to five times the open sky on the ground.
 */
// v04 again (golden frame, 2026-12-10): the street canyon's luma (rows 300-560) was p50 68 / p95 168 against the
// photo's 95 / 192, the right-hand fronts p95 158 against 205, while the whole frame matched within 8: the canyon was
// a stop-third dark. Exposure 1.2 -> 1.32, with the visible sky's own gain taken down by the same factor (SKY_TUNE).
export const DAY_EXPOSURE = 1.32;
/**
 * Day grade: saturation and S-curve strength after tone mapping. The photographs the daylight was set from
 * are a camera's JPEGs, already curved: grading the frame to their punch on top of a neutral tone curve
 * doubles it (deep shadows, sunburnt reds). main's grade (0.88 / 0.16, before am-atmosphere d1a0ceb raised it
 * to 1.12 / 0.36) keeps the paint near its measured colour and the shade readable.
 */
export const DAY_SAT = 0.9;
export const DAY_CONTRAST = 0.16;
/** Sky radiance scale and tint applied to the HDRI where it lights the scene (IBL and the GI bake). */
/**
 * How the HDRI lights the scene (IBL and the GI bake): radiance scale, how far its blue is pulled toward
 * neutral, and the brightness of the stand-in ground below the horizon relative to the mean sky.
 * With gain 0.46 an open, level surface gets about 0.6 from the sky against 3.3 from the sun.
 */
// (v04, 2026-12-10: the north-facing south row stands in shade at 13:34 and read dark brown-beige, p50 79 on the right
// against the photo's 97, where the photo's shaded fronts are evenly bright: sky fill 0.46 -> 0.6)
export const SKY_LIGHT = { gain: 0.6, desat: 0.3, ground: 1.4 };
/** Visible-sky look: exposure, saturation, haze veil over the dome and horizon falloff power.
 *  Measured at v04 (Pagoda St 2026-01-10 13:34, the photo camera on): the photo's open sky averages sRGB
 *  185 209 222 (blue over red 37, median luma 218); at exposure 1.45, sat 1.0, veil 0.08 the game's was
 *  216 234 239 (blue over red 23, luma 238), a pale hazy dome that also made 11% of the frame clip to white
 *  (photo 4.6%). At 1.15 / 1.25 / 0.03: 194 221 231, blue over red 37, luma 222, 3.8% white. */
export const SKY_TUNE = { exposure: 1.045, sat: 1.25, veil: 0.03, horizon: 9.0 };

/** Tone curve. ACES crushes and greys high-albedo plaster; Khronos PBR Neutral keeps albedo close to true. */
export type ToneCurve = 'aces' | 'neutral' | 'agx';
/** Exposure multiplier per curve so the sunlit road lands at the same brightness (ACES has a built-in 1/0.6 gain). */
const TONE_GAIN: Record<ToneCurve, number> = { aces: 1, neutral: 1.0, agx: 1.2 };
const TONE_THREE: Record<ToneCurve, THREE.ToneMapping> = {
  aces: THREE.ACESFilmicToneMapping,
  neutral: THREE.NeutralToneMapping,
  agx: THREE.AgXToneMapping,
};

const GradeShader = {
  uniforms: {
    tDiffuse: { value: null as THREE.Texture | null },
    uTexel: { value: new THREE.Vector2(1 / 1280, 1 / 800) },
    uTime: { value: 0 },
    uSharpen: { value: 0.32 },
    uCA: { value: 0 },
    uVignette: { value: 0.08 },
    uGrain: { value: 0.015 },
    uSat: { value: DAY_SAT },
    uContrast: { value: DAY_CONTRAST },
    uWarm: { value: 1.0 },
    uSpeedBlur: { value: 0 },
  },
  vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse; uniform vec2 uTexel; uniform float uTime;
    uniform float uSharpen, uCA, uVignette, uGrain, uSat, uContrast, uWarm, uSpeedBlur;
    varying vec2 vUv;
    float hash(vec2 p){ p = fract(p * vec2(443.897, 441.423)); p += dot(p, p.yx + 19.19); return fract((p.x + p.y) * p.x); }
    void main(){
      vec2 d = vUv - 0.5;
      float r2 = dot(d, d);
      // Lens: lateral chromatic aberration that only shows towards the frame edge.
      vec2 ca = d * r2 * uCA * 4.0;
      vec3 c = texture2D(tDiffuse, vUv).rgb;
      c.r = texture2D(tDiffuse, vUv - ca).r;
      c.b = texture2D(tDiffuse, vUv + ca).b;
      // Light unsharp mask (in-camera sharpening), clamped so it never rings on hard edges.
      vec3 n = texture2D(tDiffuse, vUv + vec2(uTexel.x, 0.0)).rgb + texture2D(tDiffuse, vUv - vec2(uTexel.x, 0.0)).rgb
             + texture2D(tDiffuse, vUv + vec2(0.0, uTexel.y)).rgb + texture2D(tDiffuse, vUv - vec2(0.0, uTexel.y)).rgb;
      c += clamp((c - n * 0.25) * uSharpen, -0.06, 0.06);
      c = clamp(c, 0.0, 1.0);
      // Speed: the frame edges streak toward the centre, the middle stays sharp.
      float sb = uSpeedBlur * smoothstep(0.1, 0.52, sqrt(r2));
      if (sb > 0.01) {
        vec2 st = d * sb * 0.05;
        c = mix(c, (c + texture2D(tDiffuse, vUv - st).rgb + texture2D(tDiffuse, vUv - st * 2.0).rgb + texture2D(tDiffuse, vUv - st * 3.0).rgb) * 0.25, min(1.0, sb * 3.0));
      }
      float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
      // Film-like S-curve: a little more depth in the mids without crushing.
      vec3 s = c * c * (3.0 - 2.0 * c);
      c = mix(c, s, uContrast);
      vec3 tone = mix(vec3(1.0), vec3(1.022, 1.0, 0.968), smoothstep(0.35, 0.95, l)); // neutral shadows, sun-warm highlights
      c *= mix(vec3(1.0), tone, uWarm);
      c = mix(vec3(dot(c, vec3(0.2126, 0.7152, 0.0722))), c, uSat);
      // Natural lens falloff.
      c *= 1.0 - uVignette * smoothstep(0.18, 0.62, length(d * vec2(1.0, 0.82)));
      // Fine sensor grain, strongest in the mids, breaks up banding in the sky.
      float g = hash(vUv * 1024.0 + fract(uTime) * 37.0) - 0.5;
      c += g * uGrain * (1.0 - abs(l * 2.0 - 1.0) * 0.6);
      gl_FragColor = vec4(clamp(c, 0.0, 1.0), 1.0);
    }`,
};

/**
 * Fused output pass for medium/low: ACES tone mapping + sRGB, FXAA (tone-mapped luma),
 * light sharpening, S-curve, split tone, saturation, vignette and grain in one full-screen draw.
 * Replaces OutputPass + SMAA (3 passes) + grade.
 */
function makeFusedOutputMaterial() {
  return new THREE.RawShaderMaterial({
    name: 'FusedOutput',
    defines: { NEUTRAL_TONE_MAPPING: '', SRGB_TRANSFER: '', USE_FXAA: '' } as Record<string, string>,
    uniforms: {
      tDiffuse: { value: null as THREE.Texture | null },
      toneMappingExposure: { value: 1 },
      uTexel: { value: new THREE.Vector2(1 / 1280, 1 / 800) },
      uTime: { value: 0 },
      uSharpen: { value: 0.55 },
      uVignette: { value: 0.08 },
      uGrain: { value: 0.015 },
      uSat: { value: DAY_SAT },
      uContrast: { value: DAY_CONTRAST },
      uWarm: { value: 1.0 },
      uSpeedBlur: { value: 0 },
    },
    vertexShader: /* glsl */ `
      precision highp float;
      uniform mat4 modelViewMatrix; uniform mat4 projectionMatrix;
      attribute vec3 position; attribute vec2 uv; varying vec2 vUv;
      void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: /* glsl */ `
      precision highp float;
      uniform sampler2D tDiffuse; uniform vec2 uTexel; uniform float uTime;
      uniform float uSharpen, uVignette, uGrain, uSat, uContrast, uWarm, uSpeedBlur;
      #include <tonemapping_pars_fragment>
      #include <colorspace_pars_fragment>
      varying vec2 vUv;
      vec3 tm(vec2 uv) {
      #if defined(NEUTRAL_TONE_MAPPING)
        vec3 c = NeutralToneMapping(texture2D(tDiffuse, uv).rgb);
      #elif defined(AGX_TONE_MAPPING)
        vec3 c = AgXToneMapping(texture2D(tDiffuse, uv).rgb);
      #else
        vec3 c = ACESFilmicToneMapping(texture2D(tDiffuse, uv).rgb);
      #endif
        return sRGBTransferOETF(vec4(c, 1.0)).rgb;
      }
      float hash(vec2 p){ p = fract(p * vec2(443.897, 441.423)); p += dot(p, p.yx + 19.19); return fract((p.x + p.y) * p.x); }
      const vec3 LW = vec3(0.299, 0.587, 0.114);
      void main(){
        vec3 cM = tm(vUv);
        vec3 cNW = tm(vUv + vec2(-1.0, -1.0) * uTexel);
        vec3 cNE = tm(vUv + vec2(1.0, -1.0) * uTexel);
        vec3 cSW = tm(vUv + vec2(-1.0, 1.0) * uTexel);
        vec3 cSE = tm(vUv + vec2(1.0, 1.0) * uTexel);
        vec3 c = cM;
      #ifdef USE_FXAA
        float lNW = dot(cNW, LW), lNE = dot(cNE, LW), lSW = dot(cSW, LW), lSE = dot(cSE, LW), lM = dot(cM, LW);
        float lMin = min(lM, min(min(lNW, lNE), min(lSW, lSE)));
        float lMax = max(lM, max(max(lNW, lNE), max(lSW, lSE)));
        if (lMax - lMin > max(0.0312, lMax * 0.125)) {
          vec2 dir = vec2(-((lNW + lNE) - (lSW + lSE)), ((lNW + lSW) - (lNE + lSE)));
          float red = max((lNW + lNE + lSW + lSE) * 0.25 * 0.125, 1.0 / 128.0);
          float rcpMin = 1.0 / (min(abs(dir.x), abs(dir.y)) + red);
          dir = clamp(dir * rcpMin, vec2(-8.0), vec2(8.0)) * uTexel;
          vec3 a = 0.5 * (tm(vUv + dir * (1.0 / 3.0 - 0.5)) + tm(vUv + dir * (2.0 / 3.0 - 0.5)));
          vec3 b = a * 0.5 + 0.25 * (tm(vUv - dir * 0.5) + tm(vUv + dir * 0.5));
          float lB = dot(b, LW);
          c = (lB < lMin || lB > lMax) ? a : b;
        }
      #endif
        // Contrast-adaptive sharpening (AMD CAS) on the diagonal neighbours: strong on soft texture
        // detail, backs off on edges that are already high-contrast, so it never rings or re-aliases.
        vec3 mn = min(cM, min(min(cNW, cNE), min(cSW, cSE)));
        vec3 mx = max(cM, max(max(cNW, cNE), max(cSW, cSE)));
        vec3 amp = sqrt(clamp(min(mn, 1.0 - mx) / max(mx, vec3(1e-4)), 0.0, 1.0));
        vec3 w = -amp / mix(8.0, 5.0, uSharpen);
        c = clamp((c + (cNW + cNE + cSW + cSE) * w) / (1.0 + 4.0 * w), 0.0, 1.0);
        vec2 d = vUv - 0.5;
        // Speed: the frame edges streak toward the centre, the middle stays sharp.
        float sb = uSpeedBlur * smoothstep(0.1, 0.52, length(d));
        if (sb > 0.01) {
          vec2 st = d * sb * 0.05;
          c = mix(c, (c + tm(vUv - st) + tm(vUv - st * 2.0) + tm(vUv - st * 3.0)) * 0.25, min(1.0, sb * 3.0));
        }
        float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
        vec3 s = c * c * (3.0 - 2.0 * c);
        c = mix(c, s, uContrast);
        vec3 tone = mix(vec3(1.0), vec3(1.022, 1.0, 0.968), smoothstep(0.35, 0.95, l)); // neutral shadows, sun-warm highlights
        c *= mix(vec3(1.0), tone, uWarm);
        c = mix(vec3(dot(c, vec3(0.2126, 0.7152, 0.0722))), c, uSat);
        c *= 1.0 - uVignette * smoothstep(0.18, 0.62, length(d * vec2(1.0, 0.82)));
        float g = hash(vUv * 1024.0 + fract(uTime) * 37.0) - 0.5;
        c += g * uGrain * (1.0 - abs(l * 2.0 - 1.0) * 0.6);
        gl_FragColor = vec4(clamp(c, 0.0, 1.0), 1.0);
      }`,
  });
}

/**
 * The day sky HDRI as the game lights with it: rotated so its sun lines up with the key light and
 * remapped in elevation (skyWarpEl), the sun disc clamped out (the directional light carries it), the
 * sky scaled and tinted by SKY_LIGHT, and the lower hemisphere replaced by warm sunlit ground. Shared
 * by the IBL, the GI bake (giBake.ts) and photo mode.
 */
export function processDayHdr(data: Float32Array, W: number, H: number): Float32Array {
  const shift = Math.round((SKY_YAW / (Math.PI * 2)) * W);
  const out = new Float32Array(data.length);
  const MAX = 4.0;
  // Average sky luminance (upper hemisphere, solid-angle weighted) sets the strength of the ground bounce.
  let skyL = 0, wsum = 0;
  for (let y = 0; y < H / 2; y++) {
    const w = Math.sin(((y + 0.5) / H) * Math.PI);
    for (let x = 0; x < W; x += 2) {
      const i = (y * W + x) * 4;
      skyL += w * Math.min(MAX, 0.2126 * data[i] + 0.7152 * data[i + 1] + 0.0722 * data[i + 2]);
      wsum += w;
    }
  }
  skyL = (skyL / wsum) * SKY_LIGHT.gain;
  // Shade in a Singapore street is lit from below as much as from above: sunlit paving and walls are
  // about as bright as the sky. The lower hemisphere stands for that ground (the GI bake traces the
  // real one where a volume covers the street).
  const GROUND = [0.44, 0.38, 0.32];
  const gL = 0.2126 * GROUND[0] + 0.7152 * GROUND[1] + 0.0722 * GROUND[2];
  const bounce = (skyL * SKY_LIGHT.ground) / gL;
  for (let y = 0; y < H; y++) {
    const elOut = 90 - ((y + 0.5) / H) * 180; // degrees above the horizon
    // row of the photo to read for this elevation (the lower hemisphere is replaced anyway)
    const sy = elOut > 0 ? Math.min(H - 1, Math.max(0, Math.round(((90 - skyWarpEl(elOut)) / 180) * H - 0.5))) : y;
    for (let x = 0; x < W; x++) {
      const sx = (((x + shift) % W) + W) % W;
      const si = (sy * W + sx) * 4;
      const di = (y * W + x) * 4;
      let r = data[si], g = data[si + 1], b = data[si + 2];
      const m = Math.max(r, g, b);
      if (m > MAX) {
        const k = MAX / m;
        r *= k; g *= k; b *= k;
      }
      const l = 0.2126 * r + 0.7152 * g + 0.0722 * b;
      r = (r + (l - r) * SKY_LIGHT.desat) * SKY_LIGHT.gain;
      g = (g + (l - g) * SKY_LIGHT.desat) * SKY_LIGHT.gain;
      b = (b + (l - b) * SKY_LIGHT.desat) * SKY_LIGHT.gain;
      // Blend into the ground over the last few degrees above the horizon.
      const k = Math.min(1, Math.max(0, (5.4 - elOut) / 10.8));
      r += (GROUND[0] * bounce - r) * k; g += (GROUND[1] * bounce - g) * k; b += (GROUND[2] * bounce - b) * k;
      out[di] = r; out[di + 1] = g; out[di + 2] = b; out[di + 3] = 1;
    }
  }
  return out;
}

/**
 * Light meter for eye adaptation: every few frames the linear HDR frame (after the AO pass, before bloom and
 * exposure) is shrunk to 64 x 36 as encoded log luminance and read back without stalling. The log-average
 * (a camera's average metering, centre weighted) is the scene's key; since it is taken before the exposure,
 * changing the exposure does not feed back into it. 8-bit target: half-float read-back is not portable (Safari).
 */
const METER_W = 64;
const METER_H = 36;
/** encoded value = (log2 L + LOG_OFF) / LOG_SPAN */
const LOG_OFF = 14;
const LOG_SPAN = 20;
class MeterPass extends Pass {
  private rt = new THREE.WebGLRenderTarget(METER_W, METER_H, { depthBuffer: false });
  private quad: FullScreenQuad;
  private mat: THREE.ShaderMaterial;
  private buf = new Uint8Array(METER_W * METER_H * 4);
  private busy = false;
  private frame = 0;
  /** log-average linear luminance of the last metered frame (0 until the first read) */
  lum = 0;
  every = 6;
  constructor() {
    super();
    this.needsSwap = false;
    this.mat = new THREE.ShaderMaterial({
      uniforms: { tDiffuse: { value: null }, uTexel: { value: new THREE.Vector2() } },
      vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
      fragmentShader: `
uniform sampler2D tDiffuse; uniform vec2 uTexel; varying vec2 vUv;
void main() {
  // 4 taps a texel (the frame is ~30x larger than the meter, so this is a sparse but even sample)
  float acc = 0.0;
  for (int i = 0; i < 4; i++) {
    vec2 o = (vec2(float(i & 1), float(i >> 1)) - 0.5) * uTexel * 8.0;
    vec3 c = texture2D(tDiffuse, vUv + o).rgb;
    acc += log2(max(dot(c, vec3(0.2126, 0.7152, 0.0722)), 1e-4));
  }
  gl_FragColor = vec4(clamp((acc * 0.25 + ${LOG_OFF.toFixed(1)}) / ${LOG_SPAN.toFixed(1)}, 0.0, 1.0), 0.0, 0.0, 1.0);
}`,
      depthTest: false,
      depthWrite: false,
    });
    this.quad = new FullScreenQuad(this.mat);
  }
  render(renderer: THREE.WebGLRenderer, _w: THREE.WebGLRenderTarget, readBuffer: THREE.WebGLRenderTarget) {
    if (this.busy || ++this.frame % this.every) return;
    this.mat.uniforms.tDiffuse.value = readBuffer.texture;
    this.mat.uniforms.uTexel.value.set(1 / readBuffer.width, 1 / readBuffer.height);
    const prev = renderer.getRenderTarget();
    renderer.setRenderTarget(this.rt);
    this.quad.render(renderer);
    renderer.setRenderTarget(prev);
    this.busy = true;
    renderer
      .readRenderTargetPixelsAsync(this.rt, 0, 0, METER_W, METER_H, this.buf)
      .then(() => {
        // centre-weighted log average (weight 1 in the middle, 0.35 at the corners)
        let s = 0;
        let ws = 0;
        for (let y = 0; y < METER_H; y++)
          for (let x = 0; x < METER_W; x++) {
            const dx = (x + 0.5) / METER_W - 0.5;
            const dy = (y + 0.5) / METER_H - 0.5;
            const w = 1 - 1.3 * (dx * dx + dy * dy);
            s += w * this.buf[(y * METER_W + x) * 4];
            ws += w;
          }
        this.lum = Math.pow(2, ((s / ws) / 255) * LOG_SPAN - LOG_OFF);
      })
      .catch(() => {
        this.every = 1e9; // no async read-back here: the caller falls back to the roof estimate
      })
      .finally(() => {
        this.busy = false;
      });
  }
  dispose() {
    this.rt.dispose();
    this.mat.dispose();
    this.quad.dispose();
  }
}

/**
 * Screen-space reflections, high tier only. Sharp reflections of what is on screen in the near-mirror surfaces
 * (puddles and wet paving, car clearcoat, glazing, polished stone): the environment map and the hall probe only
 * hold the sky or one room, so a wet street could not mirror the shophouses across it, nor a car door the street.
 * Input: the colour after AO, whose alpha carries each pixel's mirror reflectance (worldAO.ts SSR_ALPHA, 1 - k),
 * and N8AO's depth. Normals come from the depth (the nearer neighbour on each axis, so silhouettes keep theirs).
 * The ray marches in view space with growing steps (jittered per pixel; SMAA smooths the rest) and a binary
 * refinement; hits fade at the screen edge and with distance, and the result replaces k of the pixel (Fresnel
 * blend), so the environment's reflection is not simply doubled. No extra render target: it reads one composer
 * buffer and writes the other.
 */
class SsrPass extends Pass {
  private mat: THREE.ShaderMaterial;
  private quad: FullScreenQuad;
  /** set by the engine: the shared flag the materials read (worldAO.ts ssrParams) */
  flag: THREE.Vector4 | null = null;
  constructor(
    private camera: THREE.PerspectiveCamera,
    private depth: () => THREE.Texture | null
  ) {
    super();
    this.mat = new THREE.ShaderMaterial({
      uniforms: {
        tColor: { value: null },
        tDepth: { value: null },
        uProj: { value: new THREE.Matrix4() },
        uInvProj: { value: new THREE.Matrix4() },
        uRes: { value: new THREE.Vector2(1, 1) },
        uNF: { value: new THREE.Vector2(0.1, 1000) },
        uMaxDist: { value: 45 },
        uStr: { value: 1 },
      },
      vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
      fragmentShader: /* glsl */ `
uniform sampler2D tColor; uniform sampler2D tDepth; uniform mat4 uProj; uniform mat4 uInvProj;
uniform vec2 uRes; uniform vec2 uNF; uniform float uMaxDist; uniform float uStr;
varying vec2 vUv;
float dep(vec2 uv) { return texture2D(tDepth, uv).r; }
vec3 vpos(vec2 uv, float d) { vec4 p = uInvProj * vec4(vec3(uv, d) * 2.0 - 1.0, 1.0); return p.xyz / p.w; }
// view-space z (negative) of a depth-buffer value
float vz(float d) { float z = d * 2.0 - 1.0; return -2.0 * uNF.x * uNF.y / (uNF.y + uNF.x - z * (uNF.y - uNF.x)); }
void main() {
  vec4 c = texture2D(tColor, vUv);
  gl_FragColor = vec4(c.rgb, 1.0);
  float k = (1.0 - c.a) * uStr;
  if (k < 0.004) return;
  float d = dep(vUv);
  if (d >= 1.0) return;
  vec3 P = vpos(vUv, d);
  vec2 px = 1.0 / uRes;
  vec3 Pr = vpos(vUv + vec2(px.x, 0.0), dep(vUv + vec2(px.x, 0.0)));
  vec3 Pl = vpos(vUv - vec2(px.x, 0.0), dep(vUv - vec2(px.x, 0.0)));
  vec3 Pu = vpos(vUv + vec2(0.0, px.y), dep(vUv + vec2(0.0, px.y)));
  vec3 Pd = vpos(vUv - vec2(0.0, px.y), dep(vUv - vec2(0.0, px.y)));
  vec3 dx = abs(Pr.z - P.z) < abs(P.z - Pl.z) ? Pr - P : P - Pl;
  vec3 dy = abs(Pu.z - P.z) < abs(P.z - Pd.z) ? Pu - P : P - Pd;
  vec3 N = normalize(cross(dx, dy));
  vec3 V = normalize(P);
  if (dot(N, V) > 0.0) N = -N;
  vec3 R = normalize(reflect(V, N));
  float dist = -P.z;
  float jit = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
  // geometric steps: fine near the surface (contact reflections), coarse far away
  float t0 = 0.04 + 0.006 * dist;
  float prevT = 0.0, t = 0.0;
  vec2 hit = vec2(-1.0);
  for (int i = 0; i < 36; i++) {
    t = t0 * (pow(1.16, float(i) + jit) - 1.0) / 0.16 + t0 * 0.5;
    if (t > uMaxDist) break;
    vec3 Q = P + R * t;
    if (Q.z > -uNF.x * 2.0) break;
    vec4 cq = uProj * vec4(Q, 1.0);
    vec2 uv = cq.xy / cq.w * 0.5 + 0.5;
    if (uv.x < 0.0 || uv.y < 0.0 || uv.x > 1.0 || uv.y > 1.0) break;
    float sd = dep(uv);
    float diff = vz(sd) - Q.z;
    if (diff > 0.0 && sd < 1.0) {
      if (diff < max(0.12, (t - prevT) * 1.6 + 0.02 * dist)) {
        // refine between the last miss and this step
        float a = prevT, b = t;
        for (int j = 0; j < 6; j++) {
          float m = 0.5 * (a + b);
          vec3 M = P + R * m;
          vec4 cm = uProj * vec4(M, 1.0);
          vec2 um = cm.xy / cm.w * 0.5 + 0.5;
          if (vz(dep(um)) - M.z > 0.0) { b = m; uv = um; } else a = m;
        }
        hit = uv;
        t = b;
      }
      break;
    }
    prevT = t;
  }
  if (hit.x < 0.0) return;
  // a little softness that grows with the reflected distance (rain-dimpled water, clearcoat orange peel)
  vec2 so = px * (1.0 + 0.08 * t);
  vec3 h = (texture2D(tColor, hit).rgb * 2.0 + texture2D(tColor, hit + vec2(so.x, 0.0)).rgb + texture2D(tColor, hit - vec2(so.x, 0.0)).rgb
    + texture2D(tColor, hit + vec2(0.0, so.y)).rgb + texture2D(tColor, hit - vec2(0.0, so.y)).rgb) / 6.0;
  vec2 e = smoothstep(0.0, 0.07, hit) * smoothstep(0.0, 0.07, 1.0 - hit);
  float conf = e.x * e.y * (1.0 - smoothstep(0.6 * uMaxDist, uMaxDist, t));
  gl_FragColor.rgb = mix(c.rgb, h, k * conf);
}`,
      depthTest: false,
      depthWrite: false,
    });
    this.quad = new FullScreenQuad(this.mat);
  }
  render(renderer: THREE.WebGLRenderer, writeBuffer: THREE.WebGLRenderTarget, readBuffer: THREE.WebGLRenderTarget) {
    const u = this.mat.uniforms;
    u.tColor.value = readBuffer.texture;
    u.tDepth.value = this.depth();
    u.uProj.value.copy(this.camera.projectionMatrix);
    u.uInvProj.value.copy(this.camera.projectionMatrixInverse);
    u.uRes.value.set(readBuffer.width, readBuffer.height);
    u.uNF.value.set(this.camera.near, this.camera.far);
    renderer.setRenderTarget(this.renderToScreen ? null : writeBuffer);
    this.quad.render(renderer);
  }
  dispose() {
    this.mat.dispose();
    this.quad.dispose();
  }
}

/**
 * Depth of field for the photo camera (high tier, off unless its settings ask). A phone's lens is small, so its
 * blur is slight: the circle of confusion is dof x 3.4 px m x |1/d - 1/focus| at 1280 px wide (main camera, about
 * 6.9 mm f/1.8). Gathered over a 12-tap disc; a tap counts if its own blur reaches this pixel, or if it lies
 * behind it and this pixel's blur reaches it, so sharp foreground edges never pick up a halo of background.
 */
class DofPass extends Pass {
  private mat: THREE.ShaderMaterial;
  private quad: FullScreenQuad;
  constructor(
    private camera: THREE.PerspectiveCamera,
    private depth: () => THREE.Texture | null,
    private params: () => { dof: number; focus: number | null }
  ) {
    super();
    this.mat = new THREE.ShaderMaterial({
      uniforms: {
        tColor: { value: null },
        tDepth: { value: null },
        uRes: { value: new THREE.Vector2(1, 1) },
        uNF: { value: new THREE.Vector2(0.1, 1000) },
        uK: { value: 3.4 },
        uFocus: { value: 0 },
      },
      vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
      fragmentShader: /* glsl */ `
uniform sampler2D tColor; uniform sampler2D tDepth; uniform vec2 uRes; uniform vec2 uNF; uniform float uK; uniform float uFocus;
varying vec2 vUv;
float vd(vec2 uv) { float z = texture2D(tDepth, uv).r * 2.0 - 1.0; return 2.0 * uNF.x * uNF.y / (uNF.y + uNF.x - z * (uNF.y - uNF.x)); }
float focusD() {
  if (uFocus > 0.0) return uFocus;
  // autofocus: the median-ish of a few points round the middle of the frame
  float a = vd(vec2(0.5, 0.45)), b = vd(vec2(0.42, 0.4)), c = vd(vec2(0.58, 0.4));
  return clamp(max(min(a, b), min(max(a, b), c)), 2.0, 60.0);
}
float coc(float d, float f) { return uK * abs(1.0 / max(d, 0.05) - 1.0 / f); }
void main() {
  vec4 c0 = texture2D(tColor, vUv);
  float f = focusD();
  float d0 = vd(vUv);
  float r0 = coc(d0, f);
  vec4 acc = vec4(c0.rgb, 1.0);
  for (int i = 0; i < 12; i++) {
    float fi = float(i) + 0.5;
    float rho = sqrt(fi / 12.0) * 1.6 * max(r0, 1.2);
    float th = fi * 2.39996323;
    vec2 o = vec2(cos(th), sin(th)) * rho / uRes;
    float ds = vd(vUv + o);
    float rs = coc(ds, f);
    // a nearer tap counts by its own blur; a farther one only as far as this pixel's own blur reaches
    float reach = ds < d0 ? rs : min(rs, r0);
    float w = clamp(reach - rho + 0.5, 0.0, 1.0);
    acc += vec4(texture2D(tColor, vUv + o).rgb * w, w);
  }
  gl_FragColor = vec4(acc.rgb / acc.a, c0.a);
}`,
      depthTest: false,
      depthWrite: false,
    });
    this.quad = new FullScreenQuad(this.mat);
  }
  render(renderer: THREE.WebGLRenderer, writeBuffer: THREE.WebGLRenderTarget, readBuffer: THREE.WebGLRenderTarget) {
    const u = this.mat.uniforms;
    const p = this.params();
    u.tColor.value = readBuffer.texture;
    u.tDepth.value = this.depth();
    u.uRes.value.set(readBuffer.width, readBuffer.height);
    u.uNF.value.set(this.camera.near, this.camera.far);
    u.uK.value = 3.4 * p.dof * (readBuffer.width / 1280);
    u.uFocus.value = p.focus ?? 0;
    renderer.setRenderTarget(this.renderToScreen ? null : writeBuffer);
    this.quad.render(renderer);
  }
  dispose() {
    this.mat.dispose();
    this.quad.dispose();
  }
}

export class RenderPipeline {
  readonly composer: EffectComposer;
  readonly renderPass: RenderPass;
  readonly aoPass: N8AOPass;
  /** eye-adaptation light meter (see MeterPass) */
  readonly meterPass = new MeterPass();
  /** screen-space reflections (high tier, with AO on: it reads the AO pass's depth) */
  readonly ssrPass: SsrPass;
  /** photo camera depth of field (high tier, with AO on: it reads the AO pass's depth) */
  readonly dofPass: DofPass;
  readonly bloomPass: UnrealBloomPass;
  readonly smaaPass: SMAAPass;
  readonly gradePass: ShaderPass;
  readonly outputPass: OutputPass;
  /** Medium/low: tone mapping + FXAA + grade in one pass (replaces output + SMAA + grade). */
  readonly fusedPass: ShaderPass;
  /** Optional phone-camera output stage (photoCamera.ts); replaces the output chain on every tier when on. */
  readonly photoCam: PhotoCamera;
  private speedBlur = 0;
  quality: GfxQuality = 'medium';
  tone: ToneCurve = 'neutral';
  private baseExposure = DAY_EXPOSURE;
  /** Eye adaptation: exposure multiplier while the camera is under a roof by day (1 in the open and at night). */
  private adapt = 1;
  setAdapt(a: number) {
    if (Math.abs(a - this.adapt) < 0.002) return;
    this.adapt = a;
    this.renderer.toneMappingExposure = this.baseExposure * TONE_GAIN[this.tone] * this.adapt;
  }
  /** Set when the adaptive-resolution system is under pressure: AO is dropped until it recovers. */
  private aoSuspended = false;
  private night = false;
  private skyMesh: THREE.Mesh | null = null;
  private skyMat: THREE.ShaderMaterial | null = null;

  constructor(
    private renderer: THREE.WebGLRenderer,
    private scene: THREE.Scene,
    private camera: THREE.PerspectiveCamera,
    w: number,
    h: number
  ) {
    renderer.toneMapping = TONE_THREE[this.tone];
    renderer.toneMappingExposure = DAY_EXPOSURE * TONE_GAIN[this.tone];
    this.composer = new EffectComposer(renderer);
    this.renderPass = new RenderPass(scene, camera);
    this.composer.addPass(this.renderPass);

    this.aoPass = new N8AOPass(scene, camera, w, h);
    this.aoPass.autoDetectTransparency = false; // avoids a full scene traversal every frame
    const ao = this.aoPass.configuration;
    ao.transparencyAware = false;
    // Full resolution: at half resolution the AO noise, upsampled, left blotchy brown mottling on faces,
    // necks and arms up close (every character near the camera). About 3% of frame time on an M-series GPU.
    ao.halfRes = false;
    ao.gammaCorrection = false; // OutputPass handles tone mapping + sRGB
    ao.screenSpaceRadius = false;
    // Contact detail only: the large-scale occlusion (arcades, eaves, streets between blocks) comes
    // from the world AO field and the baked GI. A 2.5 m radius projected to most of the screen when
    // the camera was close to a wall or a column, and its samples showed as stipple and rings there.
    ao.aoRadius = 0.7;
    ao.distanceFalloff = 0.6;
    ao.intensity = 3.2;
    ao.color = new THREE.Color(0x0b0a0c);
    this.composer.addPass(this.aoPass);
    this.ssrPass = new SsrPass(camera, () => (this.aoPass as unknown as { beautyRenderTarget?: THREE.WebGLRenderTarget }).beautyRenderTarget?.depthTexture ?? null);
    this.composer.addPass(this.ssrPass);
    this.dofPass = new DofPass(
      camera,
      () => (this.aoPass as unknown as { beautyRenderTarget?: THREE.WebGLRenderTarget }).beautyRenderTarget?.depthTexture ?? null,
      () => this.photoCam.settings
    );
    this.composer.addPass(this.dofPass);
    this.composer.addPass(this.meterPass);

    this.bloomPass = new UnrealBloomPass(new THREE.Vector2(w, h), 0.16, 0.45, 0.9);
    this.composer.addPass(this.bloomPass);
    this.outputPass = new OutputPass();
    this.composer.addPass(this.outputPass);
    this.smaaPass = new SMAAPass(w * renderer.getPixelRatio(), h * renderer.getPixelRatio());
    this.composer.addPass(this.smaaPass);
    this.gradePass = new ShaderPass(GradeShader);
    this.composer.addPass(this.gradePass);
    this.fusedPass = new ShaderPass(makeFusedOutputMaterial());
    this.composer.addPass(this.fusedPass);
    this.photoCam = new PhotoCamera(() => this.applyPassToggles());
    this.composer.addPass(this.photoCam.pass);

    this.setQuality('medium');
    this.updateTexel(w, h);
  }

  /** Switch the tone curve (fused pass and the high chain's OutputPass). `gain` overrides the exposure match. */
  setToneCurve(t: ToneCurve, gain?: number) {
    this.tone = t;
    if (gain !== undefined) TONE_GAIN[t] = gain;
    this.renderer.toneMapping = TONE_THREE[t];
    const fm = this.fusedPass.material;
    delete fm.defines.ACES_FILMIC_TONE_MAPPING;
    delete fm.defines.NEUTRAL_TONE_MAPPING;
    delete fm.defines.AGX_TONE_MAPPING;
    fm.defines[t === 'neutral' ? 'NEUTRAL_TONE_MAPPING' : t === 'agx' ? 'AGX_TONE_MAPPING' : 'ACES_FILMIC_TONE_MAPPING'] = '';
    fm.needsUpdate = true;
    this.renderer.toneMappingExposure = this.baseExposure * TONE_GAIN[t] * this.adapt;
  }

  setQuality(q: GfxQuality) {
    this.quality = q;
    this.aoPass.setQualityMode(q === 'high' ? 'Medium' : 'Performance');
    // Performance mode takes 8 AO samples. With a single 4-tap denoise pass that noise survived as speckle
    // on skin up close; two passes of 8 taps smooth it out.
    if (q !== 'high') {
      this.aoPass.configuration.denoiseIterations = 2;
      this.aoPass.configuration.denoiseSamples = 8;
    }
    const fm = this.fusedPass.material;
    const fxaa = q !== 'low';
    if (('USE_FXAA' in fm.defines) !== fxaa) {
      if (fxaa) fm.defines.USE_FXAA = '';
      else delete fm.defines.USE_FXAA;
      fm.needsUpdate = true;
    }
    this.photoCam.setTier(q);
    this.applyPassToggles();
  }

  /** Called by the adaptive-resolution controller: true while frames are too slow. */
  setUnderPressure(p: boolean) {
    if (p === this.aoSuspended) return;
    this.aoSuspended = p;
    this.applyPassToggles();
  }

  /** screen-space reflections on the high tier (switchable for A/B tests) */
  ssrOn = true;

  /** Tiers that run screen-space AO (tunable at runtime for A/B tests). */
  aoTiers: GfxQuality[] = ['high', 'medium'];

  applyPassToggles() {
    const high = this.quality === 'high';
    const ao = this.aoTiers.includes(this.quality) && !this.aoSuspended;
    this.aoPass.enabled = ao;
    this.renderPass.enabled = !ao;
    this.ssrPass.enabled = high && ao && this.ssrOn;
    // Daytime bloom (strength 0.16, threshold 0.9) only catches chrome glints: high tier only.
    this.bloomPass.enabled = high || this.night;
    const pc = this.photoCam.enabled;
    this.outputPass.enabled = high && !pc;
    this.smaaPass.enabled = high && !pc;
    this.gradePass.enabled = high && !pc;
    this.fusedPass.enabled = !high && !pc;
    this.photoCam.pass.enabled = pc;
    this.dofPass.enabled = pc && high && ao && this.photoCam.settings.dof > 0;
    if (pc) this.photoCam.setTier(this.quality);
  }

  setSize(w: number, h: number) {
    this.composer.setSize(w, h);
    this.bloomPass.setSize(w, h);
    this.updateTexel(w, h);
  }

  setPixelRatio(pr: number) {
    this.composer.setPixelRatio(pr);
    const size = this.renderer.getSize(new THREE.Vector2());
    this.updateTexel(size.x, size.y);
  }

  private updateTexel(w: number, h: number) {
    const pr = this.renderer.getPixelRatio();
    (this.gradePass.uniforms.uTexel.value as THREE.Vector2).set(1 / (w * pr), 1 / (h * pr));
    (this.fusedPass.uniforms.uTexel.value as THREE.Vector2).set(1 / (w * pr), 1 / (h * pr));
    this.photoCam.setSize(w * pr, h * pr);
  }

  /** `dusk`: night's chain under a sky that is still bright (less bloom and vignette, so the sky does not flare). */
  setNight(night: boolean, dusk = false) {
    this.night = night;
    const u = this.gradePass.uniforms;
    // Neon and lanterns glow at night; daytime bloom only catches chrome and the sun.
    this.bloomPass.strength = night ? (dusk ? 0.3 : 0.42) : 0.16;
    this.bloomPass.radius = night ? 0.6 : 0.45;
    this.bloomPass.threshold = night ? (dusk ? 0.86 : 0.7) : 0.9;
    // night: the warm highlights of tungsten and warm-white LED (set7 night photographs); the temples' own
    // floodlight colours (Buddha Tooth's red-orange) only gain from it
    u.uWarm.value = night ? (dusk ? 0.6 : 1.5) : 1.0;
    u.uVignette.value = night ? (dusk ? 0.12 : 0.2) : 0.08;
    u.uGrain.value = night ? 0.025 : 0.015;
    // Day: a little more contrast and colour than the neutral curve gives, as a camera's own picture
    // profile does (painted fronts in sun are strongly coloured in every dated photograph).
    // night photographs are strongly coloured (signs, lanterns, shopfronts) with deep shadows
    u.uSat.value = night ? (dusk ? 0.95 : 1.12) : DAY_SAT;
    u.uContrast.value = night ? (dusk ? 0.24 : 0.3) : DAY_CONTRAST;
    const f = this.fusedPass.uniforms;
    f.uWarm.value = u.uWarm.value;
    f.uVignette.value = u.uVignette.value;
    f.uGrain.value = u.uGrain.value;
    f.uSat.value = u.uSat.value;
    f.uContrast.value = u.uContrast.value;
    // night 1.2: the set7 night photographs (frame means 78-92) are exposed for the lit street; at 1.0 the street
    // read as underexposed (means 45-60) at the same framing
    this.baseExposure = night ? (dusk ? 1.0 : 1.2) : DAY_EXPOSURE;
    this.renderer.toneMappingExposure = this.baseExposure * TONE_GAIN[this.tone] * this.adapt;
    this.aoPass.configuration.intensity = night ? 2.4 : 3.2;
    if (this.skyMesh) this.skyMesh.visible = !night;
    this.photoCam.setLight(night ? (dusk ? 'dusk' : 'night') : 'day');
    this.applyPassToggles();
  }

  /**
   * Run the passes this tier leaves off (the night-only bloom, the high tier's chain) once into
   * the composer's buffers, so their programs exist before night or a tier change first needs them.
   * Call between frames: the next frame redraws the buffers.
   */
  warmIdlePasses(lowTier = false) {
    const c = this.composer as unknown as { writeBuffer: THREE.WebGLRenderTarget; readBuffer: THREE.WebGLRenderTarget };
    // low never draws the high tier's chain: warming it would only allocate its buffers (SMAA's
    // edge and weight targets, the grade's) for nothing
    const passes: Pass[] = lowTier ? [this.bloomPass, this.fusedPass] : [this.bloomPass, this.outputPass, this.smaaPass, this.gradePass, this.fusedPass];
    if (this.photoCam.enabled) passes.push(this.photoCam.pass);
    for (const pass of passes) {
      if (pass.enabled) continue;
      try {
        pass.render(this.renderer, c.writeBuffer, c.readBuffer, 0, false);
      } catch {
        /* warm-up only */
      }
    }
    this.renderer.setRenderTarget(null);
  }

  /** 0..1: radial streaking at the frame edges while driving fast (0 = off, costs nothing). */
  setSpeedBlur(v: number) {
    this.gradePass.uniforms.uSpeedBlur.value = v;
    this.fusedPass.uniforms.uSpeedBlur.value = v;
    this.speedBlur = v;
  }

  render(time: number) {
    this.gradePass.uniforms.uTime.value = time;
    this.fusedPass.uniforms.uTime.value = time;
    this.fusedPass.uniforms.toneMappingExposure.value = this.renderer.toneMappingExposure;
    if (this.skyMesh) this.skyMesh.position.copy(this.camera.position);
    // the materials write their mirror reflectance into alpha only for the frame the SSR pass reads
    const flag = this.ssrPass.flag;
    if (flag) flag.x = this.ssrPass.enabled ? 1 : 0;
    if (this.photoCam.enabled) {
      this.photoCam.applyLens(this.camera);
      // the photo camera meters and exposes on its own: the base exposure of this light, without the
      // engine's eye adaptation (the camera's auto-exposure replaces it)
      this.photoCam.update(time, this.baseExposure * TONE_GAIN[this.tone], this.meterPass.lum, this.camera, this.speedBlur);
      // (settings can change at runtime: the pass follows them every frame)
      this.dofPass.enabled = this.quality === 'high' && this.aoPass.enabled && this.photoCam.settings.dof > 0;
    } else this.photoCam.applyLens(this.camera);
    this.composer.render();
    if (flag) flag.x = 0;
  }

  /**
   * Loads the Poly Haven sky (kloofendal_48d: blue with fair-weather cumulus, a clear tropical
   * midday): the 1K HDR becomes the PMREM environment (sun clamped out, since the directional light
   * already carries it) and a 4K LDR copy of the upper hemisphere becomes the visible sky, lightly
   * veiled in haze and blended into the fog colour at the horizon.
   */
  loadDaySky(onReady: (envTex: THREE.Texture) => void, onError: () => void) {
    const rgbe = new RGBELoader();
    rgbe.setDataType(THREE.FloatType);
    rgbe.load(
      DAY_HDRI_URL,
      (hdr) => {
        const img = hdr.image as { data: Float32Array; width: number; height: number };
        const out = processDayHdr(img.data, img.width, img.height);
        img.data = out;
        hdr.needsUpdate = true;
        hdr.mapping = THREE.EquirectangularReflectionMapping;
        const pmrem = new THREE.PMREMGenerator(this.renderer);
        const envRT = pmrem.fromEquirectangular(hdr);
        pmrem.dispose();
        hdr.dispose();
        this.scene.environment = envRT.texture;
        onReady(envRT.texture);
      },
      undefined,
      onError
    );

    loadTexture(DAY_SKY_URL, (tex) => {
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.wrapS = THREE.RepeatWrapping;
      // No mips: the atan() seam would otherwise pick the smallest mip and draw a line.
      tex.generateMipmaps = false;
      tex.minFilter = THREE.LinearFilter;
      this.skyMat = new THREE.ShaderMaterial({
        side: THREE.BackSide,
        depthWrite: false,
        depthTest: true,
        fog: false,
        uniforms: {
          uSky: { value: tex },
          uHaze: { value: DAY_HAZE.clone() },
          uYaw: { value: SKY_YAW },
          uExposure: { value: SKY_TUNE.exposure },
          uSunDir: { value: SUN_DIR.clone() },
          uSat: { value: SKY_TUNE.sat },
          uVeil: { value: SKY_TUNE.veil },
          uHorizon: { value: SKY_TUNE.horizon },
          uWarp: { value: new THREE.Vector4(GAME_SUN_EL, SKY_S0, SKY_S1, SKY_KNEE) },
        },
        vertexShader: /* glsl */ `
          varying vec3 vDir;
          void main() {
            vDir = position;
            vec4 p = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
            gl_Position = p.xyww; // pinned to the far plane
          }`,
        fragmentShader: /* glsl */ `
          uniform sampler2D uSky; uniform vec3 uHaze; uniform float uYaw; uniform float uExposure; uniform vec3 uSunDir;
          uniform float uSat, uVeil, uHorizon;
          uniform vec4 uWarp;
          varying vec3 vDir;
          void main() {
            vec3 d = normalize(vDir);
            float el = max(d.y, 0.0);
            float u = fract((atan(d.z, d.x) + uYaw) / 6.2831853 + 0.5);
            // elevation remap (skyWarpEl): the photo's sun patch sits behind the game's sun
            float eo = asin(clamp(el, 0.0, 1.0)) * 57.29578;
            float wt = (eo - uWarp.x + uWarp.w) / (2.0 * uWarp.w);
            float wg = wt <= 0.0 ? 0.0 : (wt >= 1.0 ? wt - 0.5 : wt * wt * wt - 0.5 * wt * wt * wt * wt);
            float v = min(90.0, uWarp.y * eo + (uWarp.z - uWarp.y) * 2.0 * uWarp.w * wg) / 90.0;
            vec3 sky = texture2D(uSky, vec2(u, max(v, 0.004))).rgb * uExposure;
            // Humid equatorial sky: the blue gaps are milky, never postcard blue.
            float sl = dot(sky, vec3(0.2126, 0.7152, 0.0722));
            sky = max(mix(vec3(sl), sky, uSat), 0.0);
            // A thin veil of water vapour over the whole dome, thickening towards the horizon.
            sky = mix(sky, uHaze * max(1.0, sl), uVeil * (0.55 + 0.45 * pow(1.0 - el, 2.0)));
            // Aerial perspective: the last degrees dissolve into the same haze as the fog.
            float haze = pow(1.0 - el, uHorizon);
            vec3 col = mix(sky, uHaze, clamp(haze, 0.0, 1.0));
            if (d.y < 0.0) col = uHaze;
            // Broad forward-scattering glow around the (diffused) sun; the photo already holds the disc.
            float sd = max(dot(d, uSunDir), 0.0);
            col += vec3(1.0, 0.95, 0.88) * (pow(sd, 24.0) * 0.25 + pow(sd, 4.0) * 0.05);
            gl_FragColor = vec4(col, 1.0);
          }`,
      });
      this.skyMesh = new THREE.Mesh(new THREE.SphereGeometry(100, 48, 24), this.skyMat);
      this.skyMesh.frustumCulled = false;
      this.skyMesh.renderOrder = -1000;
      this.skyMesh.name = 'photoSky';
      this.skyMesh.visible = !this.night;
      this.scene.add(this.skyMesh);
    });
  }

  setHaze(c: THREE.Color) {
    if (this.skyMat) (this.skyMat.uniforms.uHaze.value as THREE.Color).copy(c);
  }

  dispose() {
    this.meterPass.dispose();
    this.ssrPass.dispose();
    this.dofPass.dispose();
    this.photoCam.dispose();
    this.composer.dispose();
  }
}

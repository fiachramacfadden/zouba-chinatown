import * as THREE from 'three';
import { FullScreenQuad, Pass } from 'three/examples/jsm/postprocessing/Pass.js';
import type { GfxQuality } from './renderPipeline';

/**
 * Photo camera: an optional output stage that makes the frame look like it came out of a phone camera
 * rather than a renderer. It replaces the game's own output chain (tone map + FXAA/SMAA + grade) with one
 * full-screen pass, in sensor order:
 *
 *   lens        lateral chromatic aberration and vignette falloff (optical, on the linear scene)
 *   motion      video mode only: rotational motion blur over the shutter time and rolling-shutter skew
 *   exposure    auto-exposure from the pipeline's light meter, with a phone's asymmetric adaptation
 *   colour      white balance per light (day, blue hour, night street light)
 *   sensor      shot + read noise in the linear signal, scaled by the gain (ISO) the exposure needed,
 *               lightly correlated as a phone's noise reduction leaves it, chroma noise mostly removed
 *   tone        linear mid-tones with a smooth highlight shoulder per channel (bright colours roll off to
 *               white, clipping past 2 - knee), sRGB, the phone's own contrast and saturation
 *   detail      FXAA, then an unsharp mask wide enough to leave the faint halo phone sharpening leaves
 *
 * Every number marked "calibrated" comes from tools/framematch/calibrate.py run on the dated reference
 * photographs (origin/refs-lookonly set7/street); the measured values and the method are in
 * docs/framematch/CAMERA.md. Off by default; ?photocam=1 (stills) or ?photocam=video turns it on, and
 * window.__zb.pipeline.photoCam is the runtime handle (setEnabled, settings, setLens, settle, state).
 *
 * Cost: one pass that replaces one (medium/low) or three (high) passes, no extra render targets, no history
 * buffers (the motion blur reprojects with last frame's camera rotation, so it needs no velocity buffer).
 * Low tier runs the cheap variant: one texture read, no FXAA, no aberration, no sharpening, no video
 * effects. Memory: one 64 x 36 meter target already in the pipeline; this module adds nothing on the GPU.
 */

export type LightKind = 'day' | 'dusk' | 'night';

/** Phone lenses as 35 mm-equivalent focal lengths (main camera of current phones: 24-26 mm). */
export const PHONE_LENSES = { ultrawide: 13, main: 24, main26: 26, tele2x: 48, tele3x: 77, tele5x: 120 } as const;

export interface PhotoCameraSettings {
  /** 35 mm-equivalent focal length to force on the game camera; null keeps the game's own field of view. */
  lens: number | null;
  /** Video mode: motion blur and rolling shutter. */
  video: boolean;
  /** Auto-exposure on (else the exposure stays at the light's base). */
  autoExposure: boolean;
  /** Exposure compensation in stops. */
  ev: number;
  /** AE: fraction of a metered brightness change the camera corrects (a camera on average metering ~0.85). */
  aeCompensation: number;
  /** AE limits (multiplier on the light's base exposure). */
  aeMin: number;
  aeMax: number;
  /** AE time constants (s): to a brighter scene (closing down) and to a darker one (opening up). */
  aeTauBrighter: number;
  aeTauDarker: number;
  /** Lateral chromatic aberration: shift of red against blue at the frame corner, in pixels at 1280 wide. */
  caPixels: number;
  /** Vignette: light lost at the frame corner (0..1) and the falloff exponent in normalised radius. */
  vignette: number;
  vignettePower: number;
  /** Sensor: base ISO per light and the noise model (sigma^2 = shot * signal + read, at ISO 100). */
  isoBase: Record<LightKind, number>;
  shot: number;
  read: number;
  /** Noise correlation length in pixels (what the phone's noise reduction leaves) and the chroma share. */
  grainSize: number;
  chroma: number;
  /** White balance gains (linear RGB) per light. */
  wb: Record<LightKind, [number, number, number]>;
  /** Tone: knee of the highlight shoulder (linear, after exposure; the shoulder bends smoothly to white at
   * 2 - knee and clips beyond, so bright sky and sunlit plaster clip as a phone's do); profile contrast and saturation. */
  knee: number;
  contrast: number;
  saturation: number;
  /** Sharpening: amount and radius (px); the halo is limited to +-haloLimit. */
  sharpen: number;
  sharpenRadius: number;
  haloLimit: number;
  /** Video: shutter as a fraction of the frame time (180 degree shutter = 0.5) and the rolling-shutter readout (ms). */
  shutter: number;
  readoutMs: number;
  /** Frame rate the video look assumes (the blur is sized for this, not the game's own frame time). */
  videoFps: number;
  /** Tests and offline captures: treat every rendered frame as this many seconds apart (null = real time). */
  fixedFrameDt: number | null;
  /** Depth of field (high tier, needs the AO pass's depth): aperture as a multiple of a phone main camera's
   * (about 6.9 mm at f/1.8, whose blur circle is about 3.4 px m x |1/d - 1/focus| at 1280 px wide); 0 = off. */
  dof: number;
  /** Focus distance in metres; null focuses on what is at the middle of the frame. */
  focus: number | null;
}

/**
 * Defaults. Calibrated against the reference set (docs/framematch/CAMERA.md, "Calibration"): see that file
 * for the measurement behind each value. Values not marked were set by eye and are listed there as such.
 */
export const PHOTO_CAMERA_DEFAULTS: PhotoCameraSettings = {
  lens: null,
  video: false,
  autoExposure: true,
  ev: 0,
  aeCompensation: 0.8,
  aeMin: 0.45,
  aeMax: 1.4,
  aeTauBrighter: 0.18,
  aeTauDarker: 0.55,
  caPixels: 0.15, // calibrated: radial R-B shift at the corners (phones correct most of it)
  vignette: 0.32, // calibrated: edge/centre falloff against the same framings rendered without it
  vignettePower: 2.4,
  isoBase: { day: 64, dusk: 100, night: 100 },
  shot: 0.00012, // calibrated with read and isoBase: residual noise against brightness, day and night
  read: 0.00000002,
  grainSize: 1.1, // calibrated: noise power spectrum slope
  chroma: 0.25,
  wb: { day: [0.99, 1.0, 0.97], dusk: [0.97, 1.0, 1.06], night: [0.98, 1.0, 1.02] },
  knee: 0.75, // calibrated: highlight shoulder (clipped share and highlight saturation)
  contrast: 0.42,
  // measured: HSV saturation at v04 (Pagoda St 2026-01-10) photo 0.283 whole frame, 0.299 in the middle band;
  // 1.4 gave 0.306 / 0.370 (and 25-55% over the 2025 Pagoda photos), 1.15 0.270 / 0.324, 1.0 0.240 / 0.292
  saturation: 1.1,
  sharpen: 0.55,
  sharpenRadius: 1.25,
  haloLimit: 0.09,
  shutter: 0.5,
  readoutMs: 22,
  videoFps: 30,
  fixedFrameDt: null,
  dof: 0,
  focus: null,
};

const vert = /* glsl */ `
  precision highp float;
  uniform mat4 modelViewMatrix; uniform mat4 projectionMatrix;
  attribute vec3 position; attribute vec2 uv; varying vec2 vUv;
  void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;

const frag = /* glsl */ `
  precision highp float;
  uniform sampler2D tDiffuse;
  uniform vec2 uTexel, uRes;
  uniform float uTime, uExposure;
  uniform vec3 uWB;
  uniform float uCA, uVig, uVigPow;
  uniform float uShot, uRead, uGain, uGrainSize, uChroma;
  uniform float uKnee, uContrast, uSat;
  uniform float uSharpen, uSharpR, uHalo;
  uniform mat4 uReproj;
  uniform float uBlur, uRolling, uSpeedBlur;
  varying vec2 vUv;

  float hash(vec2 p){ p = fract(p * vec2(443.897, 441.423)); p += dot(p, p.yx + 19.19); return fract((p.x + p.y) * p.x); }
  // value noise at the grain size: the phone's noise reduction leaves grain a little coarser than a pixel
  float vnoise(vec2 p, float seed){
    vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
    float a = hash(i + seed), b = hash(i + vec2(1.0, 0.0) + seed), c = hash(i + vec2(0.0, 1.0) + seed), d = hash(i + vec2(1.0, 1.0) + seed);
    return mix(mix(a, b, f.x), mix(c, d, f.x), f.y) - 0.5;
  }

  // where this pixel's ray was one frame ago (camera rotation only), in uv
  vec2 prevUv(vec2 uv){ vec4 p = uReproj * vec4(uv * 2.0 - 1.0, 1.0, 1.0); return p.xy / p.w * 0.5 + 0.5; }

  // optical stage: the scene radiance through the lens at uv (lateral CA: red and blue magnified differently)
  vec3 lens(vec2 uv){
  #ifdef PC_CA
    vec2 d = uv - 0.5;
    vec2 ca = d * dot(d, d) * uCA;
    return vec3(texture2D(tDiffuse, uv - ca).r, texture2D(tDiffuse, uv).g, texture2D(tDiffuse, uv + ca).b);
  #else
    return texture2D(tDiffuse, uv).rgb;
  #endif
  }

  vec3 exposeLin(vec3 c, vec2 uv){
    vec2 d = (uv - 0.5) * vec2(uRes.x / uRes.y, 1.0) / (0.5 * length(vec2(uRes.x / uRes.y, 1.0)));
    float v = 1.0 - uVig * pow(clamp(length(d), 0.0, 1.0), uVigPow);
    return c * uExposure * uWB * v;
  }

  // linear to the knee, then a quadratic that leaves the knee at slope 1 and meets white at slope 0 at
  // x = 2 - knee: bright colours roll off channel by channel (towards white) and clip only past that point
  vec3 shoulder(vec3 x){
    float w = 2.0 * (1.0 - uKnee);
    vec3 t = clamp((x - uKnee) / w, 0.0, 1.0);
    vec3 r = uKnee + w * (t - 0.5 * t * t);
    return mix(x, r, step(vec3(uKnee), x));
  }
  vec3 oetf(vec3 c){
    c = clamp(c, 0.0, 1.0);
    return mix(c * 12.92, 1.055 * pow(c, vec3(1.0 / 2.4)) - 0.055, step(vec3(0.0031308), c));
  }
  vec3 profile(vec3 c){
    vec3 s = c * c * (3.0 - 2.0 * c);
    c = mix(c, s, uContrast);
    float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
    // the profile's colour boost is for the mid-tones; towards white the camera drains colour (in the
    // photographs highlights carry half the saturation of the mid-tones)
    float sat = mix(uSat, 0.55, smoothstep(0.55, 0.92, l));
    return clamp(mix(vec3(l), c, sat), 0.0, 1.0);
  }
  // display value of the noiseless signal at uv
  vec3 develop(vec2 uv){ return profile(oetf(shoulder(exposeLin(lens(uv), uv)))); }

  void main(){
    vec2 uv = vUv;
  #ifdef PC_VIDEO
    // rolling shutter: rows are read top to bottom; a row read later sees the scene where the camera's
    // motion has carried it, so the sample point slides along this frame's motion by the row's delay
    vec2 mv = uv - prevUv(uv);
    uv -= mv * uRolling * ((1.0 - uv.y) - 0.5);
  #endif
    vec3 lin = exposeLin(lens(uv), uv);
  #ifdef PC_VIDEO
    // motion blur over the shutter time, along the camera's rotation since the last frame
    vec2 mvb = (uv - prevUv(uv)) * uBlur;
    vec2 d0 = uv - 0.5;
    mvb += d0 * uSpeedBlur * 0.05 * smoothstep(0.1, 0.52, length(d0));
    if (dot(mvb, mvb) * dot(uRes, uRes) > 0.25) {
      vec3 acc = lin;
      for (int i = 1; i < PC_TAPS; i++) {
        vec2 o = mvb * (float(i) / float(PC_TAPS - 1) - 0.5);
        acc += exposeLin(texture2D(tDiffuse, uv + o).rgb, uv + o);
      }
      lin = acc / float(PC_TAPS);
    }
  #endif
    // sensor noise in the linear signal: shot noise grows with the signal, read noise does not; both with gain
    float sig = max(dot(lin, vec3(0.2126, 0.7152, 0.0722)), 0.0);
    float sd = sqrt(uGain * (uShot * sig + uRead));
    vec2 px = gl_FragCoord.xy / uGrainSize;
    float t = floor(fract(uTime * 0.37) * 97.0);
    float nl = vnoise(px, t) * 2.0 + (hash(gl_FragCoord.xy + t) - 0.5) * 1.0;
    vec2 nc = vec2(vnoise(px * 0.5, t + 31.0), vnoise(px * 0.5, t + 57.0)) * 2.4 * uChroma;
    lin += sd * (vec3(nl) + vec3(nc.x, -0.5 * (nc.x + nc.y), nc.y));
    vec3 c = profile(oetf(shoulder(max(lin, 0.0))));

  #if defined(PC_FXAA) || defined(PC_SHARPEN)
    vec3 cNW = develop(uv + vec2(-1.0, -1.0) * uTexel * uSharpR);
    vec3 cNE = develop(uv + vec2(1.0, -1.0) * uTexel * uSharpR);
    vec3 cSW = develop(uv + vec2(-1.0, 1.0) * uTexel * uSharpR);
    vec3 cSE = develop(uv + vec2(1.0, 1.0) * uTexel * uSharpR);
  #endif
  #ifdef PC_FXAA
    const vec3 LW = vec3(0.299, 0.587, 0.114);
    float lNW = dot(cNW, LW), lNE = dot(cNE, LW), lSW = dot(cSW, LW), lSE = dot(cSE, LW), lM = dot(c, LW);
    float lMin = min(lM, min(min(lNW, lNE), min(lSW, lSE)));
    float lMax = max(lM, max(max(lNW, lNE), max(lSW, lSE)));
    if (lMax - lMin > max(0.0312, lMax * 0.125)) {
      vec2 dir = vec2(-((lNW + lNE) - (lSW + lSE)), ((lNW + lSW) - (lNE + lSE)));
      float red = max((lNW + lNE + lSW + lSE) * 0.25 * 0.125, 1.0 / 128.0);
      dir = clamp(dir / (min(abs(dir.x), abs(dir.y)) + red), vec2(-8.0), vec2(8.0)) * uTexel;
      vec3 a = 0.5 * (develop(uv + dir * (1.0 / 3.0 - 0.5)) + develop(uv + dir * (2.0 / 3.0 - 0.5)));
      vec3 b = a * 0.5 + 0.25 * (develop(uv - dir * 0.5) + develop(uv + dir * 0.5));
      float lB = dot(b, LW);
      vec3 aa = (lB < lMin || lB > lMax) ? a : b;
      c += aa - develop(uv); // keep this pixel's noise, take the anti-aliased signal
    }
  #endif
  #ifdef PC_SHARPEN
    // unsharp mask at ~1.25 px: wide enough to leave the faint light/dark halo phone sharpening leaves on edges
    vec3 blur = (cNW + cNE + cSW + cSE) * 0.25;
    c += clamp((c - blur) * uSharpen, -uHalo, uHalo);
  #endif
    gl_FragColor = vec4(clamp(c, 0.0, 1.0), 1.0);
  }`;

class PhotoCameraPassImpl extends Pass {
  readonly material: THREE.RawShaderMaterial;
  private quad: FullScreenQuad;
  constructor() {
    super();
    this.material = new THREE.RawShaderMaterial({
      name: 'PhotoCamera',
      defines: { PC_TAPS: 6 } as Record<string, string | number>,
      uniforms: {
        tDiffuse: { value: null },
        uTexel: { value: new THREE.Vector2(1 / 1280, 1 / 800) },
        uRes: { value: new THREE.Vector2(1280, 800) },
        uTime: { value: 0 },
        uExposure: { value: 1 },
        uWB: { value: new THREE.Vector3(1, 1, 1) },
        uCA: { value: 0 },
        uVig: { value: 0 },
        uVigPow: { value: 2 },
        uShot: { value: 0 },
        uRead: { value: 0 },
        uGain: { value: 1 },
        uGrainSize: { value: 1.3 },
        uChroma: { value: 0.25 },
        uKnee: { value: 0.6 },
        uContrast: { value: 0.2 },
        uSat: { value: 1 },
        uSharpen: { value: 0.5 },
        uSharpR: { value: 1.25 },
        uHalo: { value: 0.08 },
        uReproj: { value: new THREE.Matrix4() },
        uBlur: { value: 0 },
        uRolling: { value: 0 },
        uSpeedBlur: { value: 0 },
      },
      vertexShader: vert,
      fragmentShader: frag,
      depthTest: false,
      depthWrite: false,
    });
    this.quad = new FullScreenQuad(this.material);
  }
  render(renderer: THREE.WebGLRenderer, writeBuffer: THREE.WebGLRenderTarget, readBuffer: THREE.WebGLRenderTarget) {
    this.material.uniforms.tDiffuse.value = readBuffer.texture;
    renderer.setRenderTarget(this.renderToScreen ? null : writeBuffer);
    this.quad.render(renderer);
  }
  dispose() {
    this.material.dispose();
    this.quad.dispose();
  }
}

const _rotNow = new THREE.Matrix4();
const _m = new THREE.Matrix4();

export class PhotoCamera {
  readonly pass = new PhotoCameraPassImpl();
  readonly settings: PhotoCameraSettings = structuredClone(PHOTO_CAMERA_DEFAULTS);
  enabled = false;
  private tier: GfxQuality = 'medium';
  private light: LightKind = 'day';
  /** current auto-exposure multiplier on the light's base exposure */
  private ae = 1;
  private aeAt = 0;
  private wb = new THREE.Vector3(1, 1, 1);
  private prevRot = new THREE.Matrix4();
  private prevProj = new THREE.Matrix4();
  private havePrev = false;
  private snapNext = true;
  private gameFov: number | null = null;
  /**
   * The metering key: the log-average luminance (pipeline meter, before exposure) the camera exposes as
   * "normal". One key for every light, as a phone has: a night street (meter ~0.045 in Pagoda St) is opened
   * up towards it until aeMax (1.4x: at 3x the night street came out at mean luma 97 against the night
   * photographs' 67). Calibrated so the day viewpoints' mean luma matches the photographs (the open street
   * at noon meters ~0.22).
   */
  static readonly METER_KEY = 0.13;

  constructor(private onToggle: () => void) {
    this.pass.enabled = false;
    const q = typeof location !== 'undefined' ? new URLSearchParams(location.search).get('photocam') : null;
    if (q && q !== '0') {
      this.enabled = true;
      this.settings.video = q === 'video';
    }
  }

  setEnabled(on: boolean) {
    if (on === this.enabled) return;
    this.enabled = on;
    this.snapNext = true;
    this.havePrev = false;
    this.onToggle();
  }

  /** Force a phone lens (35 mm equivalent, e.g. PHONE_LENSES.main) on the game camera, or null for the game's own. */
  setLens(f35: number | null) {
    this.settings.lens = f35;
  }

  /** Jump the auto-exposure and white balance to their targets on the next frame (cuts, test cameras). */
  settle() {
    this.snapNext = true;
  }

  setTier(q: GfxQuality) {
    this.tier = q;
    const d = this.pass.material.defines;
    const want: Record<string, boolean> = {
      PC_FXAA: q !== 'low',
      PC_CA: q !== 'low',
      PC_SHARPEN: q !== 'low',
      PC_VIDEO: q !== 'low' && this.settings.video,
    };
    let changed = false;
    for (const [k, on] of Object.entries(want)) {
      if ((k in d) !== on) {
        if (on) d[k] = '';
        else delete d[k];
        changed = true;
      }
    }
    const taps = q === 'high' ? 10 : 6;
    if (d.PC_TAPS !== taps) {
      d.PC_TAPS = taps;
      changed = true;
    }
    if (changed) this.pass.material.needsUpdate = true;
  }

  setLight(l: LightKind) {
    if (l !== this.light) {
      this.light = l;
      this.snapNext = true;
    }
  }

  setSize(w: number, h: number) {
    const u = this.pass.material.uniforms;
    (u.uTexel.value as THREE.Vector2).set(1 / w, 1 / h);
    (u.uRes.value as THREE.Vector2).set(w, h);
  }

  /** Lens override, called just before the scene renders. Restores the game's field of view when switched off. */
  applyLens(camera: THREE.PerspectiveCamera) {
    const f = this.enabled ? this.settings.lens : null;
    if (f) {
      if (this.gameFov === null) this.gameFov = camera.fov;
      // 35 mm equivalent on the diagonal (43.27 mm), for this frame's aspect
      const sensorH = 43.27 / Math.sqrt(camera.aspect * camera.aspect + 1);
      const fov = (2 * Math.atan(sensorH / 2 / f) * 180) / Math.PI;
      if (Math.abs(camera.fov - fov) > 1e-3) {
        camera.fov = fov;
        camera.updateProjectionMatrix();
      }
    } else if (this.gameFov !== null) {
      camera.fov = this.gameFov;
      camera.updateProjectionMatrix();
      this.gameFov = null;
    }
  }

  /**
   * Per frame: auto-exposure from the meter, white balance, gain and the video matrices.
   * baseExposure: the pipeline's exposure for this light before any adaptation; meter: log-average linear
   * luminance of the frame before exposure (RenderPipeline.meterPass.lum, 0 = no reading yet).
   */
  update(time: number, baseExposure: number, meter: number, camera: THREE.PerspectiveCamera, speedBlur: number) {
    const s = this.settings;
    const u = this.pass.material.uniforms;
    this.setTier(this.tier); // picks up a change of settings.video
    const now = performance.now() / 1000;
    const dt = this.snapNext ? 1e3 : Math.min(0.25, Math.max(0, now - this.aeAt));
    this.aeAt = now;
    // Auto-exposure: the phone corrects most of a metered change, inside its limits, quickly towards a
    // brighter scene (it protects highlights) and more slowly towards a darker one.
    let target = 1;
    if (s.autoExposure && meter > 0) {
      const ref = PhotoCamera.METER_KEY;
      target = Math.min(s.aeMax, Math.max(s.aeMin, Math.pow(ref / meter, s.aeCompensation)));
    }
    const tau = target < this.ae ? s.aeTauBrighter : s.aeTauDarker;
    this.ae += (target - this.ae) * (1 - Math.exp(-dt / tau));
    const wbT = s.wb[this.light];
    const k = 1 - Math.exp(-dt / 0.8);
    this.wb.set(this.wb.x + (wbT[0] - this.wb.x) * k, this.wb.y + (wbT[1] - this.wb.y) * k, this.wb.z + (wbT[2] - this.wb.z) * k);
    this.snapNext = false;

    u.uTime.value = time;
    u.uExposure.value = baseExposure * this.ae * Math.pow(2, s.ev);
    (u.uWB.value as THREE.Vector3).copy(this.wb);
    const res = u.uRes.value as THREE.Vector2;
    // caPixels is the red-blue separation at the frame corner, in pixels of a 1280-wide frame. In the shader
    // red and blue move by -/+ d * |d|^2 * uCA (uv), which at the corner is a separation of 0.5 * uCA * diagonal px.
    u.uCA.value = (s.caPixels * (res.x / 1280)) / (0.5 * Math.hypot(res.x, res.y));
    u.uVig.value = s.vignette;
    u.uVigPow.value = s.vignettePower;
    // gain: the light's base ISO, raised by however much the auto-exposure had to open up
    const iso = s.isoBase[this.light] * Math.max(1, this.ae);
    u.uGain.value = iso / 100;
    u.uShot.value = s.shot;
    u.uRead.value = s.read;
    u.uGrainSize.value = s.grainSize * Math.max(1, res.x / 1280);
    u.uChroma.value = s.chroma;
    u.uKnee.value = s.knee;
    u.uContrast.value = s.contrast;
    u.uSat.value = s.saturation;
    u.uSharpen.value = s.sharpen;
    u.uSharpR.value = s.sharpenRadius;
    u.uHalo.value = s.haloLimit;

    // video: the rotation-only reprojection from this frame to the last, scaled from the game's frame time
    // to the shutter time of a video frame (motion per real frame interval, not per rendered frame)
    if (this.tier !== 'low' && s.video) {
      _rotNow.extractRotation(camera.matrixWorldInverse);
      if (this.havePrev) {
        // clip(now) -> view(now) -> world rotation -> view(prev) -> clip(prev), translation left out
        (u.uReproj.value as THREE.Matrix4)
          .multiplyMatrices(this.prevProj, this.prevRot)
          .multiply(_m.copy(_rotNow).invert())
          .multiply(camera.projectionMatrixInverse);
      } else (u.uReproj.value as THREE.Matrix4).identity();
      this.prevRot.copy(_rotNow);
      this.prevProj.copy(camera.projectionMatrix);
      this.havePrev = true;
      const frameDt = s.fixedFrameDt ?? Math.max(1 / 240, dt > 1 ? 1 / 60 : dt);
      const videoDt = 1 / s.videoFps;
      // reprojection spans one rendered frame; scale to the shutter-open time of one video frame
      u.uBlur.value = Math.min(4, (s.shutter * videoDt) / frameDt);
      u.uRolling.value = Math.min(4, s.readoutMs / 1000 / frameDt);
      u.uSpeedBlur.value = speedBlur;
    } else {
      this.havePrev = false;
      u.uBlur.value = 0;
      u.uRolling.value = 0;
      u.uSpeedBlur.value = 0;
    }
  }

  /** For tests and the frame-match sheets: what the camera is doing now. */
  state() {
    const u = this.pass.material.uniforms;
    return {
      enabled: this.enabled,
      tier: this.tier,
      light: this.light,
      ae: +this.ae.toFixed(3),
      exposure: +(+u.uExposure.value).toFixed(3),
      iso: Math.round(this.settings.isoBase[this.light] * Math.max(1, this.ae)),
      wb: [this.wb.x, this.wb.y, this.wb.z].map((v) => +v.toFixed(3)),
      video: this.settings.video && this.tier !== 'low',
      lens: this.settings.lens,
    };
  }

  dispose() {
    this.pass.dispose();
  }
}

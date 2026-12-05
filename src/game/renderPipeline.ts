import * as THREE from 'three';
import { RGBELoader } from 'three/examples/jsm/loaders/RGBELoader.js';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { SMAAPass } from 'three/examples/jsm/postprocessing/SMAAPass.js';
import { N8AOPass } from 'n8ao';

/**
 * Photographic render pipeline: Poly Haven sky (IBL + visible sky), screen-space AO,
 * bloom, ACES, SMAA and a camera-like grade (gentle S-curve, warm highlights, edge-only
 * chromatic aberration, light sharpening, fine grain, soft vignette).
 *
 * Quality tiers:
 *   high   : AO (half res) + bloom + SMAA + full grade (lens CA), 4096 shadow map, DPR <= 1.5
 *   medium : one fused output pass (ACES + sRGB + FXAA + grade), night-only bloom,
 *            2048 shadow map, DPR <= 1.25                                  (default)
 *   low    : fused output pass without FXAA, night-only bloom, 1024 shadows, DPR 1
 *
 * On medium/low the whole post chain after the scene render is a single full-screen pass
 * (two at night), which is what keeps Retina laptops at 60 fps.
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
}

export const TIER_SETTINGS: Record<GfxQuality, TierSettings> = {
  high: { maxPixelRatio: 1.5, shadowMapSize: 4096, shadowCasterDistance: 60, tilesErrorTarget: 6, peopleDistance: 110, shadowHalf: 66, shadowEvery: 2, tilesEvery: 2, smallCastersOff: false, detailScale: 1.2 },
  medium: { maxPixelRatio: 1.25, shadowMapSize: 2048, shadowCasterDistance: 32, tilesErrorTarget: 10, peopleDistance: 80, shadowHalf: 66, shadowEvery: 2, tilesEvery: 2, smallCastersOff: false, detailScale: 1 },
  low: { maxPixelRatio: 1, shadowMapSize: 1024, shadowCasterDistance: 18, tilesErrorTarget: 16, peopleDistance: 45, shadowHalf: 46, shadowEvery: 3, tilesEvery: 3, smallCastersOff: true, detailScale: 0.6 },
};

/** Sun offset from the shadow target (world units). Shared with the directional light. */
export const SUN_OFFSET = new THREE.Vector3(64, 108, -48);
export const SUN_DIR = SUN_OFFSET.clone().normalize();

// The sun in kloofendal_48d_partly_cloudy_puresky sits at u = 0.6017, 48 deg elevation.
const HDRI_SUN_AZ = 0.6017 * Math.PI * 2 - Math.PI;
/** Yaw added to a world direction to find its place in the HDRI, so the HDRI sun lines up with the light. */
export const SKY_YAW = HDRI_SUN_AZ - Math.atan2(SUN_OFFSET.z, SUN_OFFSET.x);

/** Humid Singapore horizon haze: the fog, the sky's horizon and distant tiles all share it. */
export const DAY_HAZE = new THREE.Color('#bdd1e4');
export const DAY_FOG_DENSITY = 0.0011;
export const DAY_EXPOSURE = 1.2;

/** Tone curve. ACES crushes and greys high-albedo plaster; Khronos PBR Neutral keeps albedo close to true. */
export type ToneCurve = 'aces' | 'neutral' | 'agx';
/** Exposure multiplier per curve so the sunlit road lands at the same brightness (ACES has a built-in 1/0.6 gain). */
const TONE_GAIN: Record<ToneCurve, number> = { aces: 1, neutral: 1.3, agx: 1.5 };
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
    uCA: { value: 0.0022 },
    uVignette: { value: 0.22 },
    uGrain: { value: 0.022 },
    uSat: { value: 1.03 },
    uContrast: { value: 0.12 },
    uWarm: { value: 1.0 },
  },
  vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse; uniform vec2 uTexel; uniform float uTime;
    uniform float uSharpen, uCA, uVignette, uGrain, uSat, uContrast, uWarm;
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
      uSharpen: { value: 0.22 },
      uVignette: { value: 0.22 },
      uGrain: { value: 0.022 },
      uSat: { value: 1.03 },
      uContrast: { value: 0.12 },
      uWarm: { value: 1.0 },
    },
    vertexShader: /* glsl */ `
      precision highp float;
      uniform mat4 modelViewMatrix; uniform mat4 projectionMatrix;
      attribute vec3 position; attribute vec2 uv; varying vec2 vUv;
      void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: /* glsl */ `
      precision highp float;
      uniform sampler2D tDiffuse; uniform vec2 uTexel; uniform float uTime;
      uniform float uSharpen, uVignette, uGrain, uSat, uContrast, uWarm;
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
        // Light unsharp mask against the diagonal neighbours, clamped so it never rings.
        vec3 n = (cNW + cNE + cSW + cSE) * 0.25;
        c += clamp((c - n) * uSharpen, -0.05, 0.05);
        c = clamp(c, 0.0, 1.0);
        vec2 d = vUv - 0.5;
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

export class RenderPipeline {
  readonly composer: EffectComposer;
  readonly renderPass: RenderPass;
  readonly aoPass: N8AOPass;
  readonly bloomPass: UnrealBloomPass;
  readonly smaaPass: SMAAPass;
  readonly gradePass: ShaderPass;
  readonly outputPass: OutputPass;
  /** Medium/low: tone mapping + FXAA + grade in one pass (replaces output + SMAA + grade). */
  readonly fusedPass: ShaderPass;
  quality: GfxQuality = 'medium';
  tone: ToneCurve = 'neutral';
  private baseExposure = DAY_EXPOSURE;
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
    ao.halfRes = true;
    ao.gammaCorrection = false; // OutputPass handles tone mapping + sRGB
    ao.screenSpaceRadius = false;
    ao.aoRadius = 3.5; // metres: five-foot-way arcades, eaves, kerbs, cars on the road
    ao.distanceFalloff = 2;
    ao.intensity = 3.5;
    ao.color = new THREE.Color(0x0b0a0c);
    this.composer.addPass(this.aoPass);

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
    this.renderer.toneMappingExposure = this.baseExposure * TONE_GAIN[t];
  }

  setQuality(q: GfxQuality) {
    this.quality = q;
    if (q === 'high') this.aoPass.setQualityMode('Medium');
    const fm = this.fusedPass.material;
    const fxaa = q !== 'low';
    if (('USE_FXAA' in fm.defines) !== fxaa) {
      if (fxaa) fm.defines.USE_FXAA = '';
      else delete fm.defines.USE_FXAA;
      fm.needsUpdate = true;
    }
    this.applyPassToggles();
  }

  /** Called by the adaptive-resolution controller: true while frames are too slow. */
  setUnderPressure(p: boolean) {
    if (p === this.aoSuspended) return;
    this.aoSuspended = p;
    this.applyPassToggles();
  }

  private applyPassToggles() {
    const high = this.quality === 'high';
    const ao = high && !this.aoSuspended;
    this.aoPass.enabled = ao;
    this.renderPass.enabled = !ao;
    // Daytime bloom (strength 0.16, threshold 0.9) only catches chrome glints: high tier only.
    this.bloomPass.enabled = high || this.night;
    this.outputPass.enabled = high;
    this.smaaPass.enabled = high;
    this.gradePass.enabled = high;
    this.fusedPass.enabled = !high;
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
  }

  setNight(night: boolean) {
    this.night = night;
    const u = this.gradePass.uniforms;
    // Neon and lanterns glow at night; daytime bloom only catches chrome and the sun.
    this.bloomPass.strength = night ? 0.42 : 0.16;
    this.bloomPass.radius = night ? 0.6 : 0.45;
    this.bloomPass.threshold = night ? 0.7 : 0.9;
    u.uWarm.value = night ? 0.4 : 1.0;
    u.uVignette.value = night ? 0.3 : 0.22;
    u.uGrain.value = night ? 0.03 : 0.022;
    u.uSat.value = night ? 1.0 : 1.03;
    const f = this.fusedPass.uniforms;
    f.uWarm.value = u.uWarm.value;
    f.uVignette.value = u.uVignette.value;
    f.uGrain.value = u.uGrain.value;
    f.uSat.value = u.uSat.value;
    this.baseExposure = night ? 1.0 : DAY_EXPOSURE;
    this.renderer.toneMappingExposure = this.baseExposure * TONE_GAIN[this.tone];
    this.aoPass.configuration.intensity = night ? 2.5 : 3.5;
    if (this.skyMesh) this.skyMesh.visible = !night;
    this.applyPassToggles();
  }

  render(time: number) {
    this.gradePass.uniforms.uTime.value = time;
    this.fusedPass.uniforms.uTime.value = time;
    this.fusedPass.uniforms.toneMappingExposure.value = this.renderer.toneMappingExposure;
    if (this.skyMesh) this.skyMesh.position.copy(this.camera.position);
    this.composer.render();
  }

  /**
   * Loads the Poly Haven sky: the 1K HDR becomes the PMREM environment (sun clamped out,
   * since the directional light already carries it) and a 4K LDR copy of the upper
   * hemisphere becomes the visible sky, blended into the fog colour at the horizon.
   */
  loadDaySky(onReady: (envTex: THREE.Texture) => void, onError: () => void) {
    const rgbe = new RGBELoader();
    rgbe.setDataType(THREE.FloatType);
    rgbe.load(
      '/textures/env_kloofendal_48d_1k.hdr',
      (hdr) => {
        const img = hdr.image as { data: Float32Array; width: number; height: number };
        const { width: W, height: H, data } = img;
        // Rotate so the HDRI sun lines up with the directional light, and clamp the sun disc.
        const shift = Math.round((SKY_YAW / (Math.PI * 2)) * W);
        const out = new Float32Array(data.length);
        const MAX = 5.0;
        // Average sky luminance (upper hemisphere) sets the strength of the warm ground bounce.
        let skyL = 0;
        for (let y = 0; y < H / 2; y++) for (let x = 0; x < W; x++) {
          const i = (y * W + x) * 4;
          skyL += Math.min(MAX, 0.2126 * data[i] + 0.7152 * data[i + 1] + 0.0722 * data[i + 2]);
        }
        skyL /= (W * H) / 2;
        // Singapore shade is lit by warm paving and walls, not only blue sky: the lower hemisphere
        // becomes sunlit warm-grey ground, and the sky's blue is pulled 30% toward neutral so
        // white walls in shade read off-white rather than lavender. (Lighting only; the visible
        // sky is the separate LDR texture below.)
        const GROUND = [0.43, 0.37, 0.3];
        const gL = 0.2126 * GROUND[0] + 0.7152 * GROUND[1] + 0.0722 * GROUND[2];
        const bounce = (skyL * 0.42) / gL;
        for (let y = 0; y < H; y++) {
          for (let x = 0; x < W; x++) {
            const sx = (((x + shift) % W) + W) % W;
            const si = (y * W + sx) * 4;
            const di = (y * W + x) * 4;
            let r = data[si], g = data[si + 1], b = data[si + 2];
            const m = Math.max(r, g, b);
            if (m > MAX) {
              const k = MAX / m;
              r *= k; g *= k; b *= k;
            }
            const el = 0.5 - (y + 0.5) / H; // +0.5 zenith .. -0.5 nadir
            const l = 0.2126 * r + 0.7152 * g + 0.0722 * b;
            r += (l - r) * 0.3; g += (l - g) * 0.3; b += (l - b) * 0.3;
            // Blend into the ground over the last few degrees above the horizon.
            const k = Math.min(1, Math.max(0, (0.03 - el) / 0.06));
            r += (GROUND[0] * bounce - r) * k; g += (GROUND[1] * bounce - g) * k; b += (GROUND[2] * bounce - b) * k;
            out[di] = r; out[di + 1] = g; out[di + 2] = b; out[di + 3] = 1;
          }
        }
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

    new THREE.TextureLoader().load('/textures/sky_kloofendal_48d_top.jpg', (tex) => {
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
          uExposure: { value: 1.45 },
          uSunDir: { value: SUN_DIR.clone() },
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
          varying vec3 vDir;
          void main() {
            vec3 d = normalize(vDir);
            float el = max(d.y, 0.0);
            float u = fract((atan(d.z, d.x) + uYaw) / 6.2831853 + 0.5);
            float v = asin(clamp(el, 0.0, 1.0)) / 1.5707963;
            vec3 sky = texture2D(uSky, vec2(u, max(v, 0.004))).rgb * uExposure;
            // Equatorial sky is paler and more humid than the source: lift it towards haze.
            // Deepen the blue a touch: Street View's equatorial sky is saturated, with bright white cumulus.
            float sl = dot(sky, vec3(0.2126, 0.7152, 0.0722));
            sky = max(mix(vec3(sl), sky, 1.2), 0.0);
            sky = mix(sky, uHaze, 0.25 * pow(1.0 - el, 4.0));
            // Aerial perspective: the last ~12 degrees dissolve into the same haze as the fog.
            float haze = pow(1.0 - el, 12.0);
            vec3 col = mix(sky, uHaze, clamp(haze, 0.0, 1.0));
            if (d.y < 0.0) col = uHaze;
            // Forward-scattering glow around the sun.
            float sd = max(dot(d, uSunDir), 0.0);
            col += vec3(1.0, 0.93, 0.82) * (pow(sd, 1200.0) * 24.0 + pow(sd, 48.0) * 0.35 + pow(sd, 6.0) * 0.06);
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
    this.composer.dispose();
  }
}

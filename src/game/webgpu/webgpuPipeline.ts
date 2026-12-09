/**
 * The WebGPU render path (?renderer=webgpu): three's WebGPURenderer with a TSL node post chain.
 *
 *   scene pass (MRT: colour, normal, velocity, diffuse colour, metalness/roughness)
 *     -> high:   SSGI (screen-space indirect light and AO, 2 slices x 8 steps, temporally filtered) + SSR
 *        medium: GTAO (contact AO)
 *        low:    nothing
 *     -> TRAA (temporal reprojection AA with per-pixel velocity) -> sharpen
 *     -> lens: barrel distortion, edge-only lateral colour, bloom over the sensor's clip point
 *     -> tone curve (renderer.toneMapping) and sRGB -> vignette and sensor grain
 *
 * This file is only loaded when the WebGPU path was chosen (webgpu/choose.ts), so the WebGL build pays nothing.
 * It mirrors the parts of RenderPipeline (renderPipeline.ts) that the engine calls; the WebGL-only internals
 * (EffectComposer passes) are stubs here. What the WebGPU path does not draw yet is listed in
 * docs/tech/RENDERER.md: every onBeforeCompile hook (the baked GI volume, world AO, road and facade detail
 * shaders) and every ShaderMaterial (skipped, see installFilter()).
 */
import * as THREE from 'three/webgpu';
import {
  pass, mrt, output, normalView, velocity, diffuseColor, metalness, roughness, packNormalToRGB, unpackRGBToNormal, sample,
  vec2, vec3, vec4, float, uniform, uv, screenUV, length, dot, smoothstep, mix, clamp, sqrt, fract, renderOutput, Fn,
  atan, asin, max, pow, normalize, positionWorld, cameraPosition, texture, select, time, screenCoordinate,
  Discard, dFdx, dFdy, mx_noise_float, abs, min as tslMin, convertToTexture,
} from 'three/tsl';
import { ports, type Port } from './ports';
import { traa } from 'three/examples/jsm/tsl/display/TRAANode.js';
import { ao } from 'three/examples/jsm/tsl/display/GTAONode.js';
import { ssgi } from 'three/examples/jsm/tsl/display/SSGINode.js';
import { ssr } from 'three/examples/jsm/tsl/display/SSRNode.js';
import { bloom } from 'three/examples/jsm/tsl/display/BloomNode.js';
import { sharpen } from 'three/examples/jsm/tsl/display/SharpenNode.js';
import { HDRLoader } from 'three/examples/jsm/loaders/HDRLoader.js';
import {
  type GfxQuality, type ToneCurve, DAY_EXPOSURE, DAY_HDRI_URL, DAY_HAZE, LENS, SKY_TUNE, SKY_YAW, SUN_DIR, processDayHdr, skyWarpEl,
} from '../renderPipeline';

const TONE: Record<ToneCurve, THREE.ToneMapping> = { aces: THREE.ACESFilmicToneMapping, neutral: THREE.NeutralToneMapping, agx: THREE.AgXToneMapping };
const TONE_GAIN: Record<ToneCurve, number> = { aces: 1, neutral: 1.0, agx: 1.2 };
const DAY_SKY_URL = '/textures/sky_kloofendal_48d_top.jpg';

/** Create the renderer for this path. `init()` must resolve before the first frame (the engine waits for it). */
export function createWebGPURenderer(): THREE.WebGPURenderer {
  const r = new THREE.WebGPURenderer({ antialias: false, powerPreference: 'high-performance' });
  return r;
}

/** Linear-in-sRGB helper for TSL: an sRGB colour texture read as linear (the GLSL shaders read them raw). */
type N = any;

/**
 * TSL versions of the GLSL ground shaders (ports.ts). Reduced: the colour, roughness and the road mask of each; the
 * wear tracks, oil, cracks, patches, drains, inlays and bump are not ported yet (docs/tech/RENDERER.md).
 * The texture nodes follow the uniform's current value every frame (the road mask arrives after the material).
 */
function portMaterial(m: THREE.Material, port: Port, live: { node: N; u: { value: unknown } }[]) {
  const u = port.uniforms;
  const tex = (k: string, uvn: N) => {
    const n: N = texture(u[k].value as THREE.Texture, uvn);
    live.push({ node: n, u: u[k] });
    return n;
  };
  const mm = m as unknown as { colorNode: N; roughnessNode: N; metalnessNode: N };
  const pw: N = positionWorld.xz;
  if (port.kind === 'asphalt') {
    const uvA = pw.mul(0.5);
    const fA: N = tex('uFine', uvA);
    const agg = fA.r.sub(0.5);
    const rgh = fA.g.sub(0.5);
    const mac = mx_noise_float(pw.mul(0.045)).mul(0.5).add(0.5).mul(0.6).add(mx_noise_float(pw.mul(0.13).add(7)).mul(0.5).add(0.5).mul(0.4));
    const mac2 = mx_noise_float(pw.mul(0.6).add(1.7)).mul(0.5).add(0.5);
    let col: N = vec3(0.088, 0.088, 0.086).mul(mac.mul(0.32).add(0.84)).mul(mac2.mul(0.1).add(0.95));
    col = col.mul(agg.mul(2.7).add(1).add(max(agg.sub(0.1), 0).mul(3.5)));
    mm.colorNode = col;
    mm.roughnessNode = rgh.mul(0.12).add(0.88);
    return;
  }
  if (port.kind === 'pave') {
    const mb = u.uMB.value as THREE.Vector3;
    const muv = pw.sub(vec2(mb.x, mb.y)).div(mb.z);
    const mk: N = tex('uMask', muv);
    const paveGrey = (c: N) => max(c.sub(0.185).mul(1.7).add(0.185), vec3(0.02, 0.02, 0.02)).mul(vec3(1.66, 1.6, 1.5));
    // one half of the paver atlas (set 0 grey, 1 terracotta), explicit gradients so the wrap seam keeps its mip
    const paveAt = (uvn: N, set: number) => {
      const g = vec2(0.5, 1.0);
      const t: N = tex('uPaveC', vec2(fract(uvn.x).add(set).mul(0.5), fract(uvn.y)));
      return t.grad(dFdx(uvn).mul(g), dFdy(uvn).mul(g)).rgb;
    };
    const cSide = paveGrey(paveAt(pw.div(3.5), 0));
    const pr = vec2(pw.x.add(pw.y), pw.y.sub(pw.x)).mul(0.70710678);
    let cPed: N = paveAt(pr.div(1.6), 1);
    cPed = mix(vec3(dot(cPed, vec3(0.3, 0.59, 0.11))), cPed, 0.7).mul(vec3(1.12, 1.04, 1.04));
    // Pagoda St's grey pavers: within 9 m of its centre line
    const segs = u.uGreySeg.value as THREE.Vector4[];
    let dmin: N = float(1e3);
    for (const sg of segs) {
      const a = vec2(sg.x, sg.y);
      const d = vec2(sg.z - sg.x, sg.w - sg.y);
      const dd = Math.max(1e-4, (sg.z - sg.x) ** 2 + (sg.w - sg.y) ** 2);
      const t = clamp(dot(pw.sub(a), d).div(dd), 0, 1);
      dmin = tslMin(dmin, length(pw.sub(a).sub(d.mul(t))));
    }
    const cPedG = paveGrey(paveAt(pr.div(3.5).add(vec2(0.37, 0.21)), 0));
    cPed = select(dmin.lessThan(9), cPedG, cPed);
    mm.colorNode = Fn(() => {
      // the road mask: R = carriageway (drawn by the road mesh, not the paving)
      Discard(mk.r.greaterThan(0.5));
      return select(mk.b.greaterThan(0.5), cPed, cSide);
    })();
    mm.roughnessNode = float(0.86);
    return;
  }
  void abs;
}

export class WebGPUPipeline {
  readonly isWebGPU = true;
  quality: GfxQuality = 'medium';
  tone: ToneCurve = 'neutral';
  /**
   * Screen-space reflections on high. Off by default: with three 0.187's SSRNode in this graph the whole frame went
   * black (no error: most likely NaN from the reflection pass carried through the TRAA history), seen on
   * SwiftShader. ?ssr=1 turns it on for testing on a real GPU.
   */
  ssrOn = typeof location !== 'undefined' && new URLSearchParams(location.search).get('ssr') === '1';
  aaMode: 'traa' | 'spatial' = 'traa';
  /** the engine reads .lum for eye adaptation; 0 = no reading (the engine falls back to its roof estimate) */
  readonly meterPass = { lum: 0, every: 6 };
  // stubs for the engine's WebGL-only hooks
  readonly ssrPass = { flag: null as THREE.Vector4 | null, enabled: false };
  readonly aoPass = { configuration: { intensity: 1, aoRadius: 1, distanceFalloff: 1 } as Record<string, unknown>, enabled: true };
  readonly bloomPass = { strength: 0.16, radius: 0.45, threshold: 0.9, enabled: true };
  readonly gradePass = { uniforms: {} as Record<string, { value: unknown }> };
  readonly composer = { render: () => this.render(0), setSize: () => {}, setPixelRatio: () => {} };
  /** names of the materials hidden because this path cannot draw them yet */
  readonly hidden = new Set<string>();
  /** materials skipped in the last second because a texture's image is still loading (cleared every 60 frames) */
  readonly waiting = new Set<string>();
  private disposeLater: (() => void)[] = [];
  /** texture nodes of ported materials, kept on their uniform's current texture */
  private live: { node: any; u: { value: unknown } }[] = [];

  private post: THREE.RenderPipeline;
  private baseExposure = DAY_EXPOSURE;
  private adapt = 1;
  private night = false;
  private dusk = false;
  private underPressure = false;
  private skyMesh: THREE.Mesh | null = null;
  private skyHaze: any = uniform(new THREE.Color().copy(DAY_HAZE));
  private uSpeedBlur = uniform(0);
  private uVignette = uniform(0.08);
  private uGrain = uniform(0.015);
  private uSat = uniform(1.12);
  private uContrast = uniform(0.36);
  private uWarm = uniform(1.0);
  private uDistort = uniform(LENS.distortion);
  private uCA = uniform(LENS.ca);
  private uAspect = uniform(1.6);
  private uBloomThreshold = uniform(0.9);
  private uBloomStrength = uniform(0.16);
  private frames = 0;
  // light meter (as renderPipeline.ts MeterPass): log luminance of the HDR frame at 64 x 36, read back without stalling
  private meterRT = new THREE.RenderTarget(64, 36, { depthBuffer: false });
  private meterQuad = new THREE.QuadMesh(new THREE.MeshBasicNodeMaterial());
  private meterBusy = false;

  constructor(
    private renderer: THREE.WebGPURenderer,
    private scene: THREE.Scene,
    private camera: THREE.PerspectiveCamera,
    w: number,
    h: number
  ) {
    renderer.toneMapping = TONE[this.tone];
    renderer.toneMappingExposure = DAY_EXPOSURE * TONE_GAIN[this.tone];
    this.installFilter();
    // A texture disposed in the middle of a frame (a sign's close-up released from its layer's update, a swapped map)
    // is still referenced by commands WebGPU has recorded but not yet submitted: "destroyed texture used in a
    // submit", and those draws are lost. Disposal waits for the start of the next frame here; WebGL frees at once.
    {
      const proto = THREE.Texture.prototype as unknown as { dispose: () => void };
      const free = proto.dispose;
      const later = this.disposeLater;
      proto.dispose = function (this: THREE.Texture) {
        if ((this as THREE.Texture & { isRenderTargetTexture?: boolean }).isRenderTargetTexture) return free.call(this);
        later.push(() => free.call(this));
      };
    }
    this.post = new THREE.RenderPipeline(renderer);
    this.post.outputColorTransform = false;
    this.uAspect.value = w / Math.max(1, h);
    if (typeof location !== 'undefined' && new URLSearchParams(location.search).get('aa') === 'spatial') this.aaMode = 'spatial';
    const tq = typeof location !== 'undefined' ? new URLSearchParams(location.search).get('tone') : null;
    if (tq === 'agx' || tq === 'neutral' || tq === 'aces') {
      this.tone = tq;
      renderer.toneMapping = TONE[tq];
      this.applyExposure();
    }
    this.build();
  }

  /** (Re)build the node graph for the current tier. */
  private build() {
    const q = this.quality;
    const cam = this.camera;
    const scenePass = pass(this.scene, cam);
    const high = q === 'high';
    const medium = q === 'medium';
    const outputs: Record<string, unknown> = { output, velocity };
    // WebGPU allows 32 bytes of colour attachments per sample: colour and velocity (RGBA16F, 8 each), normals with
    // metalness in alpha and diffuse colour with roughness in alpha (RGBA8, 4 each) = 24. Separate metalness and
    // roughness targets made 40, and every lit material's pipeline failed to build on high.
    if (high) outputs.normal = vec4(packNormalToRGB(normalView), metalness);
    else if (medium) outputs.normal = packNormalToRGB(normalView);
    if (high) {
      outputs.diffuseColor = vec4(diffuseColor.rgb, roughness);
    }
    scenePass.setMRT(mrt(outputs as never));
    if (outputs.normal) scenePass.getTexture('normal').type = THREE.UnsignedByteType;
    if (outputs.diffuseColor) scenePass.getTexture('diffuseColor').type = THREE.UnsignedByteType;
    const color = scenePass.getTextureNode('output');
    // the meter reads the same HDR frame before exposure (encoded (log2 L + 14) / 20, centre-weighted on the CPU)
    {
      const mm = new THREE.MeshBasicNodeMaterial();
      let acc: any = float(0);
      for (let i = 0; i < 4; i++) {
        const o = vec2((i & 1) - 0.5, (i >> 1) - 0.5).mul(8 / 64);
        const c: any = color.sample(uv().add(o.mul(vec2(1, 64 / 36)).div(8)));
        acc = acc.add(max(dot(c.rgb, vec3(0.2126, 0.7152, 0.0722)), 1e-4).log2());
      }
      mm.colorNode = vec4(clamp(acc.mul(0.25).add(14).div(20), 0, 1), 0, 0, 1);
      (this.meterQuad.material as THREE.Material).dispose();
      this.meterQuad.material = mm;
    }
    const depth = scenePass.getTextureNode('depth');
    const vel = scenePass.getTextureNode('velocity');
    let lit: any = color;
    if ((high || medium) && !this.underPressure) {
      const nTex = scenePass.getTextureNode('normal');
      const sceneNormal = sample((c: any) => unpackRGBToNormal(nTex.sample(c).rgb));
      if (high) {
        // indirect light from what is on screen (the sunlit paving into the five-foot way, a red wall onto the
        // pavement) and its occlusion; the baked GI volume carries the rest on the WebGL path
        const gi: any = ssgi(color, depth, sceneNormal, cam);
        gi.sliceCount.value = 2;
        gi.stepCount.value = 8;
        gi.radius.value = 6;
        gi.giIntensity.value = 3;
        gi.thickness.value = 0.6;
        const diff = scenePass.getTextureNode('diffuseColor');
        lit = vec4(color.rgb.mul(gi.a).add(diff.rgb.mul(gi.rgb)), color.a);
        if (this.ssrOn) {
          const refl: any = ssr(convertToTexture(lit), depth, sceneNormal, { metalnessNode: nTex.a, roughnessNode: diff.a, camera: cam, reflectNonMetals: true } as never);
          refl.maxDistance.value = 45;
          refl.thickness.value = 0.25;
          refl.resolutionScale = 0.5;
          lit = vec4(mix(lit.rgb, refl.rgb, refl.a) as any, float(1));
        }
      } else {
        // contact AO only, as on the WebGL path (N8AO 0.7 m)
        const a: any = ao(depth, sceneNormal, cam);
        a.radius.value = 0.7;
        a.resolutionScale = 0.5;
        lit = vec4(color.rgb.mul(a.getTextureNode().r), color.a);
      }
    }
    // temporal AA: per-pixel velocity, so moving people and cars reproject too
    let aa: any = lit;
    if (this.aaMode === 'traa') aa = traa(lit, depth, vel, cam);
    // lens: barrel distortion and edge-only lateral colour, read from the anti-aliased frame
    const aaTex: any = aa.getTextureNode ? aa.getTextureNode() : aa;
    const lensUv = Fn(() => {
      const u = uv();
      const d = u.sub(0.5).mul(vec2(this.uAspect, 1));
      const rc = this.uAspect.mul(this.uAspect).add(1).mul(0.25);
      const r2 = dot(d, d).div(rc);
      return u.sub(0.5).mul(r2.mul(this.uDistort).add(1)).div(this.uDistort.add(1)).add(0.5);
    })();
    const dd = lensUv.sub(0.5);
    const rr = dot(dd, dd);
    const ca = dd.mul(rr).mul(this.uCA).mul(4);
    const hdr = vec3(aaTex.sample(lensUv.sub(ca)).r, aaTex.sample(lensUv).g, aaTex.sample(lensUv.add(ca)).b);
    // bloom over what clips the sensor at the current exposure (a real lens's veiling glare, not a soft glow)
    const bl: any = bloom(vec4(hdr, 1), this.uBloomStrength, 0.45, this.uBloomThreshold);
    const withBloom = hdr.add(bl.rgb);
    // tone curve + sRGB, then the camera's own picture profile (same as the WebGL fused pass)
    const toned: any = renderOutput(vec4(withBloom, 1));
    let c: any = clamp(toned.rgb, 0, 1);
    const l = dot(c, vec3(0.2126, 0.7152, 0.0722));
    const s = c.mul(c).mul(c.mul(-2).add(3));
    c = mix(c, s, this.uContrast);
    const warm = mix(vec3(1, 1, 1), vec3(1.022, 1.0, 0.968), smoothstep(0.35, 0.95, l));
    c = c.mul(mix(vec3(1, 1, 1), warm, this.uWarm));
    c = mix(vec3(dot(c, vec3(0.2126, 0.7152, 0.0722))), c, this.uSat);
    // sharpen the graded picture (in-camera sharpening, after the TRAA blend), then the lens falloff and the sensor
    // noise on top: sharpening after the grain amplified it into visible speckle in the sky
    let graded: any = vec4(clamp(c, 0, 1) as any, float(1));
    if (this.aaMode === 'traa') graded = sharpen(graded, 0.25);
    let g2: any = graded.rgb;
    const gl2 = dot(g2, vec3(0.2126, 0.7152, 0.0722));
    const dv = uv().sub(0.5);
    g2 = g2.mul(float(1).sub(this.uVignette.mul(smoothstep(0.18, 0.62, length(dv.mul(vec2(1, 0.82)))))));
    // sensor noise: shot noise over a read-noise floor, one pixel in size
    const px = screenCoordinate.xy.add(fract(time.mul(7.31)).mul(vec2(113, 71))).mul(vec2(0.1031, 0.103));
    const p1 = fract(px);
    const p2 = p1.add(dot(p1, p1.yx.add(33.33)));
    const n = fract(p2.x.add(p2.y).mul(p2.x)).add(fract(p2.x.mul(1.7).add(p2.y).mul(p2.y))).sub(1);
    g2 = g2.add(n.mul(this.uGrain).mul(sqrt(clamp(gl2, 0, 1)).mul(0.75).add(0.25)));
    const out: any = vec4(clamp(g2, 0, 1) as any, float(1));
    this.post.outputNode = out;
    this.post.needsUpdate = true;
  }

  /**
   * Every draw goes through this, the scene's and the shadow maps' (three's shadow pass installs its own render-object
   * function, which still ends in renderer.renderObject): a ShaderMaterial (GLSL, which this renderer cannot build)
   * or a material holding a texture marked for upload with no image (it throws inside the binding update and the
   * frame is lost; the WebGL renderer only warns) is skipped and named in `hidden`.
   */
  private installFilter() {
    const r = this.renderer as unknown as { renderObject: (...a: any[]) => void };
    const draw = r.renderObject.bind(r);
    const SLOTS = ['map', 'normalMap', 'roughnessMap', 'metalnessMap', 'emissiveMap', 'aoMap', 'alphaMap', 'bumpMap', 'lightMap', 'clearcoatNormalMap', 'displacementMap', 'specularMap'];
    const glsl = new WeakSet<THREE.Material>();
    const seen = new WeakSet<THREE.Material>();
    r.renderObject = (object: unknown, scene: unknown, camera: unknown, geometry: unknown, material: THREE.Material, ...rest: unknown[]) => {
      if (glsl.has(material)) return;
      if ((material as THREE.ShaderMaterial).isShaderMaterial && !(material as unknown as { isNodeMaterial?: boolean }).isNodeMaterial) {
        glsl.add(material);
        this.hidden.add(`ShaderMaterial ${material.name || (object as THREE.Object3D).name || '(unnamed)'}`);
        return;
      }
      if (!seen.has(material)) {
        seen.add(material);
        const port = ports.get(material);
        if (port) {
          try {
            portMaterial(material, port, this.live);
          } catch (e) {
            console.warn('[renderer] port failed', port.kind, e);
          }
        }
      }
      const m = material as unknown as Record<string, THREE.Texture | null | undefined>;
      for (let i = 0; i < SLOTS.length; i++) {
        const t = m[SLOTS[i]];
        if (t && t.version > 0 && t.image == null && !(t as THREE.Texture & { isRenderTargetTexture?: boolean }).isRenderTargetTexture) {
          this.waiting.add(`${material.name || (object as THREE.Object3D).name || material.type}.${SLOTS[i]}`);
          return;
        }
      }
      draw(object, scene, camera, geometry, material, ...rest);
    };
  }

  setToneCurve(t: ToneCurve, gain?: number) {
    this.tone = t;
    if (gain !== undefined) TONE_GAIN[t] = gain;
    this.renderer.toneMapping = TONE[t];
    this.applyExposure();
    this.build();
  }

  setAdapt(a: number) {
    if (Math.abs(a - this.adapt) < 0.002) return;
    this.adapt = a;
    this.applyExposure();
  }

  private applyExposure() {
    this.renderer.toneMappingExposure = this.baseExposure * TONE_GAIN[this.tone] * this.adapt;
  }

  setQuality(q: GfxQuality) {
    if (q === this.quality && this.frames) return;
    this.quality = q;
    this.build();
  }

  setUnderPressure(p: boolean) {
    if (p === this.underPressure) return;
    this.underPressure = p;
    this.build();
  }

  applyPassToggles() {
    this.build();
  }

  setSize(w: number, h: number) {
    this.uAspect.value = w / Math.max(1, h);
  }

  setPixelRatio(_pr: number) {}

  setNight(night: boolean, dusk = false) {
    this.night = night;
    this.dusk = dusk;
    this.uBloomStrength.value = night ? (dusk ? 0.3 : 0.42) : 0.16;
    this.uWarm.value = night ? (dusk ? 0.6 : 1.5) : 1.0;
    this.uVignette.value = night ? (dusk ? 0.12 : 0.2) : 0.08;
    this.uGrain.value = night ? 0.025 : 0.015;
    this.uSat.value = night ? (dusk ? 0.95 : 1.12) : 1.12;
    this.uContrast.value = night ? (dusk ? 0.24 : 0.3) : 0.36;
    this.baseExposure = night ? (dusk ? 1.0 : 1.2) : DAY_EXPOSURE;
    this.bloomClip = night ? (dusk ? 0.86 : 0.84) : 1.08;
    this.applyExposure();
    if (this.skyMesh) this.skyMesh.visible = !night;
  }
  private bloomClip = 1.08;

  warmIdlePasses() {}

  setSpeedBlur(v: number) {
    this.uSpeedBlur.value = v;
  }

  setHaze(c: THREE.Color) {
    (this.skyHaze.value as THREE.Color).copy(c);
  }

  render(_time: number) {
    if (this.disposeLater.length) for (const f of this.disposeLater.splice(0)) f();
    if (this.skyMesh) this.skyMesh.position.copy(this.camera.position);
    this.uBloomThreshold.value = this.bloomClip / Math.max(0.05, this.renderer.toneMappingExposure);
    if (++this.frames % 60 === 0) this.waiting.clear();
    for (const l of this.live) if (l.node.value !== l.u.value && l.u.value) l.node.value = l.u.value;
    this.post.render();
    if (!this.meterBusy && this.frames % this.meterPass.every === 0) this.meter();
  }

  private meter() {
    const r = this.renderer;
    const prev = r.getRenderTarget();
    r.setRenderTarget(this.meterRT);
    this.meterQuad.render(r);
    r.setRenderTarget(prev);
    this.meterBusy = true;
    (r.readRenderTargetPixelsAsync(this.meterRT, 0, 0, 64, 36) as Promise<ArrayLike<number>>)
      .then((buf) => {
        let sum = 0, ws = 0;
        for (let y = 0; y < 36; y++)
          for (let x = 0; x < 64; x++) {
            const dx = (x + 0.5) / 64 - 0.5, dy = (y + 0.5) / 36 - 0.5;
            const w = 1 - 1.3 * (dx * dx + dy * dy);
            sum += w * buf[(y * 64 + x) * 4];
            ws += w;
          }
        this.meterPass.lum = Math.pow(2, (sum / ws / 255) * 20 - 14);
      })
      .catch(() => {
        this.meterPass.every = 1e9;
      })
      .finally(() => {
        this.meterBusy = false;
      });
  }

  /** Day sky: the same HDRI and the same processing as the WebGL path, the visible dome as a TSL node material. */
  loadDaySky(onReady: (envTex: THREE.Texture) => void, onError: () => void) {
    new HDRLoader().setDataType(THREE.FloatType).load(
      DAY_HDRI_URL,
      (hdr) => {
        const img = hdr.image as { data: Float32Array; width: number; height: number };
        img.data = processDayHdr(img.data, img.width, img.height);
        hdr.needsUpdate = true;
        hdr.mapping = THREE.EquirectangularReflectionMapping;
        // the WebGPU renderer prefilters an equirect environment itself (PMREM on first use)
        this.scene.environment = hdr;
        onReady(hdr);
      },
      undefined,
      onError
    );
    new THREE.TextureLoader().load(DAY_SKY_URL, (tex) => {
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.wrapS = THREE.RepeatWrapping;
      tex.generateMipmaps = false;
      tex.minFilter = THREE.LinearFilter;
      const mat = new THREE.MeshBasicNodeMaterial({ side: THREE.BackSide, depthWrite: false, fog: false });
      // elevation remap as skyWarpEl() (renderPipeline.ts): a lookup baked into 91 steps, linear between them
      const lut = new Float32Array(91);
      for (let e = 0; e <= 90; e++) lut[e] = skyWarpEl(e) / 90;
      const lutTex = new THREE.DataTexture(lut, 91, 1, THREE.RedFormat, THREE.FloatType);
      lutTex.minFilter = lutTex.magFilter = THREE.LinearFilter;
      lutTex.needsUpdate = true;
      mat.colorNode = Fn(() => {
        const d = normalize(positionWorld.sub(cameraPosition));
        const el = max(d.y, 0);
        const u = fract(atan(d.z, d.x).add(SKY_YAW).div(Math.PI * 2).add(0.5));
        const eo = asin(clamp(el, 0, 1)).mul(180 / Math.PI);
        const v = texture(lutTex, vec2(eo.div(90).mul(90 / 91).add(0.5 / 91), 0.5)).r;
        let sky: any = texture(tex, vec2(u, max(v, 0.004))).rgb.mul(SKY_TUNE.exposure);
        const sl = dot(sky, vec3(0.2126, 0.7152, 0.0722));
        sky = max(mix(vec3(sl), sky, SKY_TUNE.sat), 0);
        sky = mix(sky, this.skyHaze.mul(max(1, sl)), float(SKY_TUNE.veil).mul(pow(float(1).sub(el), 2).mul(0.45).add(0.55)));
        const haze = pow(float(1).sub(el), SKY_TUNE.horizon);
        let col: any = mix(sky, this.skyHaze, clamp(haze, 0, 1));
        col = select(d.y.lessThan(0), vec3(this.skyHaze), col);
        const sd = max(dot(d, vec3(SUN_DIR.x, SUN_DIR.y, SUN_DIR.z)), 0);
        col = col.add(vec3(1, 0.95, 0.88).mul(pow(sd, 24).mul(0.25).add(pow(sd, 4).mul(0.05))));
        return col;
      })();
      this.skyMesh = new THREE.Mesh(new THREE.SphereGeometry(100, 48, 24), mat);
      this.skyMesh.frustumCulled = false;
      this.skyMesh.renderOrder = -1000;
      this.skyMesh.name = 'photoSky';
      this.skyMesh.visible = !this.night;
      this.scene.add(this.skyMesh);
    });
  }

  dispose() {
    this.meterRT.dispose();
    this.post.dispose();
  }
}


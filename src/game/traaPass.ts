import * as THREE from 'three';
import { Pass, FullScreenQuad } from 'three/examples/jsm/postprocessing/Pass.js';

/**
 * Temporal reprojection anti-aliasing for the WebGL path (the WebGPU path uses three's TRAANode, webgpuPath.ts).
 *
 * Each frame the projection is shifted by a sub-pixel amount (Halton 2,3, 8 positions), so over eight frames
 * every pixel is sampled at eight places inside its footprint, as a camera sensor integrates over its photosite.
 * The resolve reprojects last frame's result with the depth buffer (camera motion), clips it to the YCoCg
 * colour box of the current 3x3 neighbourhood (variance clipping, so moving people and cars do not ghost), and
 * blends a tenth of the new frame in. Edges and thin lines (cables, railings, window bars, kerb lines) stop
 * crawling and shimmering as the camera moves, which spatial AA (FXAA, SMAA) cannot do.
 *
 * Input: linear HDR colour after AO and SSR, and the scene depth (N8AO's beauty target). Output: linear HDR,
 * so the meter, bloom and tone curve downstream are unchanged. Sharpening happens after tone mapping in the
 * output pass (contrast-adaptive, renderPipeline.ts), which restores the crispness the history blend costs.
 */
const HALTON: [number, number][] = [];
function halton(i: number, b: number) {
  let f = 1, r = 0;
  while (i > 0) { f /= b; r += f * (i % b); i = Math.floor(i / b); }
  return r;
}
for (let i = 1; i <= 8; i++) HALTON.push([halton(i, 2) - 0.5, halton(i, 3) - 0.5]);

export class TraaPass extends Pass {
  private hist: [THREE.WebGLRenderTarget, THREE.WebGLRenderTarget];
  private cur = 0;
  private resolve: THREE.ShaderMaterial;
  private copy: THREE.ShaderMaterial;
  private quad: FullScreenQuad;
  private copyQuad: FullScreenQuad;
  private frame = 0;
  private valid = false;
  private prevVP = new THREE.Matrix4();
  private curVP = new THREE.Matrix4();
  private curVPInv = new THREE.Matrix4();
  private savedProj = new THREE.Matrix4();
  private savedProjInv = new THREE.Matrix4();
  private prevCamPos = new THREE.Vector3();
  private jittered = false;
  /** Base weight of the new frame (0.1 = about ten frames of history). */
  feedback = 0.1;

  constructor(
    private camera: THREE.PerspectiveCamera,
    private depth: () => THREE.Texture | null
  ) {
    super();
    const opts = { type: THREE.HalfFloatType, depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter };
    this.hist = [new THREE.WebGLRenderTarget(1, 1, opts), new THREE.WebGLRenderTarget(1, 1, opts)];
    this.resolve = new THREE.ShaderMaterial({
      name: 'TRAAResolve',
      uniforms: {
        tColor: { value: null },
        tHistory: { value: null },
        tDepth: { value: null },
        uInvVP: { value: new THREE.Matrix4() },
        uPrevVP: { value: new THREE.Matrix4() },
        uRes: { value: new THREE.Vector2(1, 1) },
        uFeedback: { value: 0.1 },
        uValid: { value: 0 },
      },
      vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
      fragmentShader: /* glsl */ `
uniform sampler2D tColor; uniform sampler2D tHistory; uniform sampler2D tDepth;
uniform mat4 uInvVP; uniform mat4 uPrevVP; uniform vec2 uRes; uniform float uFeedback; uniform float uValid;
varying vec2 vUv;
vec3 toYCoCg(vec3 c) { return vec3(dot(c, vec3(0.25, 0.5, 0.25)), dot(c, vec3(0.5, 0.0, -0.5)), dot(c, vec3(-0.25, 0.5, -0.25))); }
vec3 fromYCoCg(vec3 c) { return vec3(c.x + c.y - c.z, c.x + c.z, c.x - c.y - c.z); }
// compress HDR before averaging so a single bright pixel (a glint, a lamp) does not dominate (Karis)
vec3 tmap(vec3 c) { return c / (1.0 + max(c.r, max(c.g, c.b))); }
vec3 itmap(vec3 c) { return c / max(1e-4, 1.0 - max(c.r, max(c.g, c.b))); }
// Catmull-Rom history fetch in 5 bilinear taps (sharper than one bilinear tap, which blurs a little every frame)
vec3 histCR(vec2 uv) {
  vec2 px = uv * uRes - 0.5;
  vec2 tc = floor(px) + 0.5;
  vec2 f = px + 0.5 - tc;
  vec2 w0 = f * (-0.5 + f * (1.0 - 0.5 * f));
  vec2 w1 = 1.0 + f * f * (-2.5 + 1.5 * f);
  vec2 w2 = f * (0.5 + f * (2.0 - 1.5 * f));
  vec2 w3 = f * f * (-0.5 + 0.5 * f);
  vec2 w12 = w1 + w2;
  vec2 o12 = w2 / w12;
  vec2 ip = 1.0 / uRes;
  vec2 t0 = (tc - 1.0) * ip, t3 = (tc + 2.0) * ip, t12 = (tc + o12) * ip;
  vec3 r = texture2D(tHistory, vec2(t12.x, t0.y)).rgb * (w12.x * w0.y)
    + texture2D(tHistory, vec2(t0.x, t12.y)).rgb * (w0.x * w12.y)
    + texture2D(tHistory, t12).rgb * (w12.x * w12.y)
    + texture2D(tHistory, vec2(t3.x, t12.y)).rgb * (w3.x * w12.y)
    + texture2D(tHistory, vec2(t12.x, t3.y)).rgb * (w12.x * w3.y);
  float ws = w12.x * w0.y + w0.x * w12.y + w12.x * w12.y + w3.x * w12.y + w12.x * w3.y;
  return max(r / ws, 0.0);
}
void main() {
  vec2 ip = 1.0 / uRes;
  vec3 c0 = texture2D(tColor, vUv).rgb;
  // neighbourhood statistics, and the nearest depth of the 3x3 (so silhouettes take the foreground's motion)
  vec3 m1 = vec3(0.0), m2 = vec3(0.0);
  float dMin = 1.0; vec2 dUv = vUv;
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
    vec2 o = vec2(float(x), float(y)) * ip;
    vec3 s = toYCoCg(tmap(texture2D(tColor, vUv + o).rgb));
    m1 += s; m2 += s * s;
    float d = texture2D(tDepth, vUv + o).r;
    if (d < dMin) { dMin = d; dUv = vUv + o; }
  }
  vec3 cur = toYCoCg(tmap(c0));
  if (uValid < 0.5) { gl_FragColor = vec4(c0, 1.0); return; }
  // reproject: this pixel's world position (nearest depth) in last frame's unjittered view
  vec4 wp = uInvVP * vec4(vec3(dUv, dMin) * 2.0 - 1.0, 1.0);
  wp /= wp.w;
  vec4 pp = uPrevVP * wp;
  // (the sky sits on the far plane, 8 km out: close enough to a direction for rotation)
  vec2 puv = pp.xy / pp.w * 0.5 + 0.5;
  if (puv.x < 0.0 || puv.y < 0.0 || puv.x > 1.0 || puv.y > 1.0) { gl_FragColor = vec4(c0, 1.0); return; }
  vec3 mean = m1 / 9.0;
  vec3 sig = sqrt(max(m2 / 9.0 - mean * mean, 0.0));
  vec3 lo = mean - sig * 1.1, hi = mean + sig * 1.1;
  vec3 h = toYCoCg(tmap(histCR(puv)));
  // clip towards the box centre (not a per-channel clamp, which shifts hue)
  vec3 ctr = 0.5 * (lo + hi), ext = 0.5 * (hi - lo) + 1e-4;
  vec3 v = h - ctr;
  vec3 a = abs(v / ext);
  float m = max(a.x, max(a.y, a.z));
  vec3 hc = m > 1.0 ? ctr + v / m : h;
  // more of the new frame when the history moved a long way (blur) or had to be clipped hard (disocclusion)
  float motion = length((puv - vUv) * uRes);
  float fb = clamp(uFeedback + motion * 0.012 + clamp(m - 1.0, 0.0, 1.0) * 0.15, uFeedback, 0.5);
  // luminance weighting against flicker on small bright details
  float wc = fb / (1.0 + cur.x), wh = (1.0 - fb) / (1.0 + hc.x);
  vec3 res = (cur * wc + hc * wh) / (wc + wh);
  gl_FragColor = vec4(itmap(max(fromYCoCg(res), 0.0)), 1.0);
}`,
      depthTest: false,
      depthWrite: false,
    });
    this.copy = new THREE.ShaderMaterial({
      uniforms: { t: { value: null } },
      vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
      fragmentShader: 'uniform sampler2D t; varying vec2 vUv; void main() { gl_FragColor = vec4(texture2D(t, vUv).rgb, 1.0); }',
      depthTest: false,
      depthWrite: false,
    });
    this.quad = new FullScreenQuad(this.resolve);
    this.copyQuad = new FullScreenQuad(this.copy);
  }

  /** Drop the history (a cut, a teleport, a tier change). */
  reset() {
    this.valid = false;
  }

  /**
   * Shift the projection for this frame. Call just before the scene render; `unjitter()` after the frame.
   * `w`, `h`: drawing-buffer size in pixels.
   */
  jitter(w: number, h: number) {
    if (!this.enabled) return;
    const cam = this.camera;
    this.savedProj.copy(cam.projectionMatrix);
    this.savedProjInv.copy(cam.projectionMatrixInverse);
    // the unjittered view-projection, for this frame's reprojection and the next one's (the renderer would refresh
    // the camera's world matrix only inside render(), after this)
    cam.updateMatrixWorld();
    this.curVP.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse);
    this.curVPInv.copy(this.curVP).invert();
    const [jx, jy] = HALTON[this.frame++ % HALTON.length];
    const e = cam.projectionMatrix.elements;
    e[8] += (jx * 2) / w;
    e[9] += (jy * 2) / h;
    cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert();
    this.jittered = true;
    // a jump of the camera (a cut, a teleport, entering a car): no history
    if (cam.position.distanceToSquared(this.prevCamPos) > 16) this.valid = false;
    this.prevCamPos.copy(cam.position);
  }

  unjitter() {
    if (!this.jittered) return;
    this.camera.projectionMatrix.copy(this.savedProj);
    this.camera.projectionMatrixInverse.copy(this.savedProjInv);
    this.jittered = false;
  }

  setSize(w: number, h: number) {
    for (const t of this.hist) t.setSize(w, h);
    this.valid = false;
  }

  render(renderer: THREE.WebGLRenderer, writeBuffer: THREE.WebGLRenderTarget, readBuffer: THREE.WebGLRenderTarget) {
    const depth = this.depth();
    const W = readBuffer.width, H = readBuffer.height;
    if (this.hist[0].width !== W || this.hist[0].height !== H) this.setSize(W, H);
    const u = this.resolve.uniforms;
    u.tColor.value = readBuffer.texture;
    u.tDepth.value = depth;
    u.tHistory.value = this.hist[this.cur].texture;
    // unjittered inverse view-projection: the pixel centre stands for the unjittered pixel, so with a still camera
    // the history is read exactly where it was written (with the jittered one it was re-read half a pixel off
    // each frame, and the frame went soft)
    (u.uInvVP.value as THREE.Matrix4).copy(this.curVPInv);
    (u.uPrevVP.value as THREE.Matrix4).copy(this.prevVP);
    (u.uRes.value as THREE.Vector2).set(W, H);
    u.uFeedback.value = this.feedback;
    u.uValid.value = this.valid && depth ? 1 : 0;
    const out = this.hist[1 - this.cur];
    renderer.setRenderTarget(out);
    this.quad.render(renderer);
    this.copy.uniforms.t.value = out.texture;
    renderer.setRenderTarget(this.renderToScreen ? null : writeBuffer);
    this.copyQuad.render(renderer);
    this.cur = 1 - this.cur;
    this.prevVP.copy(this.curVP);
    this.valid = !!depth;
  }

  dispose() {
    for (const t of this.hist) t.dispose();
    this.resolve.dispose();
    this.copy.dispose();
    this.quad.dispose();
    this.copyQuad.dispose();
  }
}

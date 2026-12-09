import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { FullScreenQuad } from 'three/examples/jsm/postprocessing/Pass.js';
import { HERO_SHARED } from '../../../src/game/food/hero/heroMaterial';
import { RIGS, rigEquirect, type Rig } from './rigs';
import { RenderPipeline } from '../../../src/game/renderPipeline';
import { ITEMS, type HeroShot } from './items';

// The hero food workshop: ONE item on its surface, photographed the way the reference was.
//   hero.html?item=<id>&shot=<name>[&rig=photo|kopitiam|window][&spp=48][&orbit=1][&hud=0]
//
// The review image is an average of many frames. Each frame takes a new point on every emitter of
// the light rig (a shadowed spot light), new directions on the dome of surroundings (shadowed
// directional lights), a new point on the camera's lens (depth of field) and a new sub-pixel
// offset. Light bounced up from the table is a second set of frames lit from below, in which the
// table and plates cast no shadow. Reflections come from the rig rendered as an environment map.
// The frames are summed in linear light, then exposed and tone-mapped once with the game's curve
// (Khronos PBR Neutral). `&spp=1` shows a single frame: what a real-time renderer has to work with.

const q = new URLSearchParams(location.search);
const itemId = q.get('item') || Object.keys(ITEMS)[0];
const hud = document.getElementById('hud')!;
if (q.get('hud') === '0') hud.className = 'off';
const W = window.innerWidth, H = window.innerHeight;
const SPP = Number(q.get('spp') || 32);

const renderer = new THREE.WebGLRenderer({ antialias: false, preserveDrawingBuffer: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(1);
renderer.setSize(W, H);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;
renderer.toneMapping = THREE.NoToneMapping;
renderer.debug.checkShaderErrors = true;
renderer.debug.onShaderError = (gl, program, _vs, fs) => {
  const msg = `${gl.getProgramInfoLog(program) || ''} ${gl.getShaderInfoLog(fs) || ''}`.slice(0, 900);
  console.error('[shader] compile failed: ' + msg);
  (window as any).__shaderError = msg;
};
document.body.appendChild(renderer.domElement);

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(40, W / H, 0.01, 50);

// ---- low-discrepancy samples
const halton = (i: number, b: number) => { let f = 1, r = 0; while (i > 0) { f /= b; r += f * (i % b); i = Math.floor(i / b); } return r; };

// ---- accumulation targets
const rtOpts = { type: THREE.HalfFloatType, format: THREE.RGBAFormat, colorSpace: THREE.LinearSRGBColorSpace, depthBuffer: true, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter } as const;
const rtFrame = new THREE.WebGLRenderTarget(W, H, rtOpts);
const rtAcc = new THREE.WebGLRenderTarget(W, H, { ...rtOpts, depthBuffer: false, type: THREE.FloatType });
const addMat = new THREE.ShaderMaterial({
  uniforms: { tMap: { value: rtFrame.texture }, uScale: { value: 1 } },
  vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }',
  fragmentShader: 'uniform sampler2D tMap; uniform float uScale; varying vec2 vUv; void main(){ gl_FragColor = vec4(min(texture2D(tMap, vUv).rgb, vec3(400.)) * uScale, 1.); }',
  blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, depthTest: false, depthWrite: false,
});
const addQuad = new FullScreenQuad(addMat);
// resolve: exposure, white balance, a faint lens glow, the game's tone curve, sRGB
const outMat = new THREE.ShaderMaterial({
  uniforms: { tMap: { value: rtAcc.texture }, uGain: { value: new THREE.Vector3(1, 1, 1) }, uPx: { value: new THREE.Vector2(1 / W, 1 / H) }, uGlow: { value: 0.035 } },
  vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }',
  fragmentShader: /* glsl */ `
    uniform sampler2D tMap; uniform vec3 uGain; uniform vec2 uPx; uniform float uGlow; varying vec2 vUv;
    vec3 neutral(vec3 color) {   // Khronos PBR Neutral, as three.js NeutralToneMapping
      const float StartCompression = 0.8 - 0.04; const float Desaturation = 0.15;
      float x = min(color.r, min(color.g, color.b));
      float offset = x < 0.08 ? x - 6.25 * x * x : 0.04;
      color -= offset;
      float peak = max(color.r, max(color.g, color.b));
      if (peak < StartCompression) return color;
      float d = 1. - StartCompression;
      float newPeak = 1. - d * d / (peak + d - StartCompression);
      color *= newPeak / peak;
      float g = 1. - 1. / (Desaturation * (peak - newPeak) + 1.);
      return mix(color, vec3(newPeak), g);
    }
    void main() {
      vec3 c = texture2D(tMap, vUv).rgb;
      // glow: light scattered in the lens, a wide, weak blur of the highlights
      vec3 g = vec3(0.);
      for (int i = 0; i < 40; i++) {
        float a = float(i) * 2.399963, r = sqrt(float(i) + 0.5) * 2.6;
        g += min(max(texture2D(tMap, vUv + vec2(cos(a), sin(a)) * r * uPx).rgb * uGain - 1.0, 0.0), vec3(2.5));
      }
      c = c * uGain + g / 40.0 * uGlow * 8.0;
      c = neutral(c);
      c = mix(c * 12.92, 1.055 * pow(c, vec3(1. / 2.4)) - 0.055, step(0.0031308, c));
      gl_FragColor = vec4(c, 1.);
    }`,
  depthTest: false, depthWrite: false,
});
const outQuad = new FullScreenQuad(outMat);

async function main() {
  const item = ITEMS[itemId];
  if (!item) throw new Error(`unknown item "${itemId}": ${Object.keys(ITEMS).join(', ')}`);
  const t0 = performance.now();
  const built = await item.build({ lod: Number(q.get('lod') || 0), variant: q.get('variant') || '' });
  const buildMs = Math.round(performance.now() - t0);
  const root = built.root;
  scene.add(root);
  root.updateMatrixWorld(true);
  const shotName = q.get('shot') || Object.keys(built.shots)[0];
  const shot: HeroShot = built.shots[shotName] ?? Object.values(built.shots)[0];
  const rig: Rig = RIGS[q.get('rig') || shot.rig || 'photo'];
  root.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh) return;
    if (m.userData.noShadow !== true) m.castShadow = true;
    m.receiveShadow = m.userData.noReceive !== true;
  });

  // ---- camera
  const fovH0 = (shot.fovH * Math.PI) / 180;
  const pos = new THREE.Vector3(), target = new THREE.Vector3();
  let autoFocus: number | null = null;
  if (shot.pos && shot.target) { pos.set(...shot.pos); target.set(...shot.target); }
  else {
    const fb = built.frame ?? new THREE.Box3().setFromObject(root);
    const c = fb.getCenter(new THREE.Vector3()), sz = fb.getSize(new THREE.Vector3());
    const az = ((shot.az ?? 0) * Math.PI) / 180, el = ((shot.el ?? 35) * Math.PI) / 180;
    const dir = new THREE.Vector3(Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el));
    // width of the box as seen from that direction
    const right = new THREE.Vector3(Math.cos(az), 0, -Math.sin(az));
    const wSeen = Math.abs(right.x) * sz.x + Math.abs(right.z) * sz.z;
    const D = wSeen / 2 / Math.tan(fovH0 / 2) / (shot.fill ?? 0.8);
    const up = new THREE.Vector3().crossVectors(right, dir).normalize().negate();
    const frameW = 2 * D * Math.tan(fovH0 / 2);
    target.copy(c).addScaledVector(right, -(shot.shift?.[0] ?? 0) * frameW).addScaledVector(up, -(shot.shift?.[1] ?? 0) * frameW * (H / W));
    pos.copy(target).addScaledVector(dir, D);
    autoFocus = D + (shot.focusBias ?? 0);
  }
  const fovH = fovH0;
  camera.fov = (2 * Math.atan(Math.tan(fovH / 2) / (W / H)) * 180) / Math.PI;
  camera.near = 0.02; camera.far = 30;
  camera.position.copy(pos);
  camera.up.set(0, 1, 0);
  camera.lookAt(target);
  if (shot.roll) camera.rotateZ((shot.roll * Math.PI) / 180);
  camera.updateMatrixWorld(true);
  camera.updateProjectionMatrix();
  const P0 = camera.projectionMatrix.clone();
  const camRight = new THREE.Vector3().setFromMatrixColumn(camera.matrixWorld, 0), camUp = new THREE.Vector3().setFromMatrixColumn(camera.matrixWorld, 1);
  const focus = shot.focus ?? autoFocus ?? pos.distanceTo(target);
  const lensR = (shot.lens ?? 1.8) * 0.001;

  const gain = rig.exposure * (shot.exposure ?? 1);
  // ---- lights
  const box = new THREE.Box3();
  root.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh && !m.userData.ground) box.expandByObject(m); });
  const centre = box.getCenter(new THREE.Vector3());
  const radius = Math.max(0.12, box.getSize(new THREE.Vector3()).length() * 0.5) * 1.15;
  // the emitters must light everything the camera sees of the table, not only the item
  let lightR = radius;
  {
    const inv = camera.projectionMatrix.clone().invert(), o = camera.position, d = new THREE.Vector3();
    for (const [cx, cy] of [[-1, -1], [1, -1], [-1, 1], [1, 1], [0, 0]]) {
      d.set(cx, cy, 0.5).applyMatrix4(inv).applyMatrix4(camera.matrixWorld).sub(o).normalize();
      const t = d.y < -1e-3 ? -o.y / d.y : 1e9;
      lightR = Math.max(lightR, Math.min(1.1, o.clone().addScaledVector(d, Math.min(t, 3)).setY(centre.y).distanceTo(centre) * 1.1));
    }
  }
  const spots = rig.emitters.map(() => {
    const l = new THREE.SpotLight(0xffffff, 1, 0, 0.3, 0.25, 2);
    l.castShadow = true;
    l.shadow.mapSize.set(lightR > 0.4 ? 4096 : 2048, lightR > 0.4 ? 4096 : 2048);
    l.shadow.bias = -0.00006;
    l.shadow.normalBias = 0.001;
    l.shadow.radius = 1;
    scene.add(l, l.target);
    l.target.position.copy(centre);
    return l;
  });
  const mkDir = (size: number) => {
    const l = new THREE.DirectionalLight(0xffffff, 1);
    l.castShadow = true;
    l.shadow.mapSize.set(size, size);
    l.shadow.bias = -0.00008;
    l.shadow.normalBias = 0.0012;
    l.shadow.radius = 1;
    const c = l.shadow.camera;
    const br = Math.min(lightR, radius * 2.2);
    c.left = -br; c.right = br; c.top = br; c.bottom = -br; c.near = 0.05; c.far = radius * 2 + 2.1;
    c.updateProjectionMatrix();
    scene.add(l, l.target);
    l.target.position.copy(centre);
    return l;
  };
  const DOME_K = 3, BOUNCE_K = 3;
  const domes = Array.from({ length: DOME_K }, () => mkDir(1536));
  const bounces = Array.from({ length: BOUNCE_K }, () => mkDir(1024));
  const grounds: THREE.Mesh[] = [];
  root.traverse((o) => { if ((o as THREE.Mesh).isMesh && o.userData.ground) grounds.push(o as THREE.Mesh); });

  // irradiance on the table (unshadowed) -> the light it sends back up
  const Et = new THREE.Vector3(), EtDome = new THREE.Vector3();
  {
    const N = 4000;
    for (let i = 0; i < N; i++) {
      const u = halton(i + 1, 2), v = halton(i + 1, 3);
      const y = u, r = Math.sqrt(1 - y * y), ph = v * Math.PI * 2;
      const L = rig.dome(r * Math.cos(ph), y, r * Math.sin(ph));
      Et.x += (L[0] * y * 2 * Math.PI) / N; Et.y += (L[1] * y * 2 * Math.PI) / N; Et.z += (L[2] * y * 2 * Math.PI) / N;
    }
    EtDome.copy(Et);
    for (const e of rig.emitters) {
      const c = new THREE.Vector3(...e.c), u = new THREE.Vector3(...e.u), v = new THREE.Vector3(...e.v);
      const n = new THREE.Vector3().crossVectors(u, v).normalize();
      const A = 4 * u.length() * v.length();
      const d = c.clone().sub(centre), dist = d.length();
      d.normalize();
      const k = (A * Math.abs(d.dot(n)) * Math.max(0, d.y)) / (dist * dist);
      Et.x += e.L[0] * k; Et.y += e.L[1] * k; Et.z += e.L[2] * k;
    }
  }
  const groundAlbedo = new THREE.Color(...(built.bounce ?? [0.6, 0.6, 0.58]));
  const bounceL = new THREE.Vector3(Et.x * groundAlbedo.r, Et.y * groundAlbedo.g, Et.z * groundAlbedo.b).multiplyScalar(1 / Math.PI);

  // ---- reflections: the rig as an environment. Rough surfaces see the dome only (the emitters
  // reach them as sampled lights); mirror-like ones see the emitters in the map and take no
  // sampled highlight, so a tube reflects as a tube and not as a row of dots.
  const pm = new THREE.PMREMGenerator(renderer);
  const envDome = pm.fromEquirectangular(rigEquirect(rig, false, 256)).texture;
  const envFull = pm.fromEquirectangular(rigEquirect(rig, true, 1024)).texture;
  scene.environment = envDome;
  scene.background = new THREE.Color(0, 0, 0);
  const mirrors: THREE.MeshStandardMaterial[] = [], rough: THREE.Material[] = [];
  root.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh) return;
    for (const mat of ([] as THREE.Material[]).concat(m.material)) {
      if (mat.userData.mirror) { (mat as THREE.MeshStandardMaterial).envMap = envFull; mirrors.push(mat as THREE.MeshStandardMaterial); } else rough.push(mat);
    }
  });
  HERO_SHARED.uIblDiffuse.value = 0;
  // the review renderer casts real shadows and bounces real light: the real-time stand-ins for both are off
  HERO_SHARED.uHfOn.value = 0;
  const rtOnly: THREE.Object3D[] = [];
  root.traverse((o) => { if (o.userData.rtOnly) { rtOnly.push(o); o.visible = false; } });
  // a backdrop so the far field is the room, softly, not black
  const sky = new THREE.Mesh(new THREE.SphereGeometry(20, 32, 16), new THREE.MeshBasicMaterial({ map: rigEquirect(rig, true, 512), side: THREE.BackSide, toneMapped: false }));
  sky.userData.noShadow = true;
  scene.add(sky);

  const setGroup = (g: 'A' | 'B') => {
    const a = g === 'A';
    spots.forEach((l) => (l.visible = a));
    domes.forEach((l) => (l.visible = a));
    bounces.forEach((l) => (l.visible = !a));
    grounds.forEach((m) => (m.castShadow = a));
    scene.environmentIntensity = a ? 1 : 0;
    sky.visible = a;
    for (const m of mirrors) { m.envMapIntensity = a ? 1 : 0; m.userData.uDirectSpec.value = 0; }
    for (const m of rough) if (m.userData.uDirectSpec) m.userData.uDirectSpec.value = a ? 1 : 0;
    root.traverse((o) => { if (o.userData.emissiveOnly) o.visible = a; });
  };

  const tmp = new THREE.Vector3(), eu = new THREE.Vector3(), ev = new THREE.Vector3(), en = new THREE.Vector3();
  let frame = 0;
  const sampleLights = (g: 'A' | 'B') => {
    const i = frame + 1;
    if (g === 'A') {
      rig.emitters.forEach((e, k) => {
        const a = halton(i, 2 + k * 0) * 2 - 1, b = halton(i, 3) * 2 - 1;
        // decorrelate emitters with a rotation of the sequence
        const a2 = ((a + 1 + k * 0.618) % 2) - 1, b2 = ((b + 1 + k * 0.382) % 2) - 1;
        eu.set(...e.u); ev.set(...e.v);
        const l = spots[k];
        l.position.set(...e.c).addScaledVector(eu, SPP > 1 ? a2 : 0).addScaledVector(ev, SPP > 1 ? b2 : 0);
        en.crossVectors(eu, ev).normalize();
        tmp.copy(centre).sub(l.position);
        const dist = tmp.length();
        tmp.normalize();
        const A = 4 * eu.length() * ev.length();
        const I = A * Math.abs(tmp.dot(en));
        const peak = Math.max(e.L[0], e.L[1], e.L[2]);
        l.color.setRGB(e.L[0] / peak, e.L[1] / peak, e.L[2] / peak);
        l.intensity = I * peak;
        l.angle = Math.min(1.3, Math.atan(lightR / dist) * 1.3);
        l.shadow.camera.near = Math.max(0.05, dist - lightR * 1.5);
        l.shadow.camera.far = dist + lightR * 1.5;
        l.shadow.camera.updateProjectionMatrix();
      });
      domes.forEach((l, k) => {
        const n = i * DOME_K + k;
        const y = halton(n, 2), r = Math.sqrt(1 - y * y), ph = halton(n, 3) * Math.PI * 2;
        const dx = r * Math.cos(ph), dz = r * Math.sin(ph);
        const L = rig.dome(dx, y, dz);
        const peak = Math.max(L[0], L[1], L[2], 1e-6);
        l.color.setRGB(L[0] / peak, L[1] / peak, L[2] / peak);
        l.intensity = (peak * 2 * Math.PI) / DOME_K;
        l.position.copy(centre).addScaledVector(tmp.set(dx, y, dz), radius + 1);
      });
    } else {
      bounces.forEach((l, k) => {
        const n = i * BOUNCE_K + k;
        const y = halton(n, 5), r = Math.sqrt(1 - y * y), ph = halton(n, 7) * Math.PI * 2;
        const peak = Math.max(bounceL.x, bounceL.y, bounceL.z, 1e-6);
        l.color.setRGB(bounceL.x / peak, bounceL.y / peak, bounceL.z / peak);
        l.intensity = (peak * 2 * Math.PI) / BOUNCE_K;
        l.position.copy(centre).addScaledVector(tmp.set(r * Math.cos(ph), -y, r * Math.sin(ph)), radius + 1);
      });
    }
  };
  function sampleLightsCentre() {
    rig.emitters.forEach((e, k) => {
      eu.set(...e.u); ev.set(...e.v);
      const l = spots[k];
      l.position.set(...e.c);
      en.crossVectors(eu, ev).normalize();
      tmp.copy(centre).sub(l.position);
      const dist = tmp.length();
      tmp.normalize();
      const peak = Math.max(e.L[0], e.L[1], e.L[2]);
      l.color.setRGB(e.L[0] / peak / rig.white[0], e.L[1] / peak / rig.white[1], e.L[2] / peak / rig.white[2]);
      l.intensity = 4 * eu.length() * ev.length() * Math.abs(tmp.dot(en)) * peak;
      l.angle = Math.min(1.3, Math.atan(lightR / dist) * 1.3);
      l.shadow.camera.near = Math.max(0.05, dist - lightR * 1.5);
      l.shadow.camera.far = dist + lightR * 1.5;
      l.shadow.camera.updateProjectionMatrix();
    });
  }
  const jitterCamera = () => {
    const i = frame + 1;
    // lens: a point on the aperture disc; the plane of focus stays put
    const lr = Math.sqrt(halton(i, 11)) * lensR, la = halton(i, 13) * Math.PI * 2;
    const ox = SPP > 1 ? Math.cos(la) * lr : 0, oy = SPP > 1 ? Math.sin(la) * lr : 0;
    camera.position.copy(pos).addScaledVector(camRight, ox).addScaledVector(camUp, oy);
    camera.updateMatrixWorld(true);
    camera.projectionMatrix.copy(P0);
    const e = camera.projectionMatrix.elements;
    e[8] += -(ox * P0.elements[0]) / focus + (SPP > 1 ? ((halton(i, 17) - 0.5) * 2) / W : 0);
    e[9] += -(oy * P0.elements[5]) / focus + (SPP > 1 ? ((halton(i, 19) - 0.5) * 2) / H : 0);
    camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
  };

  outMat.uniforms.uGain.value.set(gain / rig.white[0], gain / rig.white[1], gain / rig.white[2]);
  const stats = sceneStats(root);
  (window as any).__stats = { item: itemId, shot: shotName, rig: rig.title, spp: SPP, buildMs, ...stats, ...(root.userData.stats ?? {}) };
  hud.textContent = `${itemId} · ${shotName} · ${rig.title}\n${stats.tris} tris · ${stats.meshes} draws · ${stats.textures} textures (${stats.textureMB} MB, max ${stats.maxSamplersPerMaterial}/material)\nbuild ${buildMs} ms`;

  let controls: OrbitControls | null = null;
  if (q.get('orbit') === '1') { controls = new OrbitControls(camera, renderer.domElement); controls.target.copy(target); }

  // &mode=rt: ONE frame through the game's own post chain (RenderPipeline, high tier: AO, bloom,
  // tone curve, grade), lit the way a real-time frame can be: each emitter as one shadowed light
  // at its centre, everything else from the rig as an environment map.
  if (q.get('mode') === 'rt') {
    HERO_SHARED.uIblDiffuse.value = 1;
    HERO_SHARED.uHfOn.value = 1;
    for (const o of rtOnly) o.visible = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    const pipeline = new RenderPipeline(renderer, scene, camera, W, H);
    pipeline.setQuality('high');
    const k = gain / renderer.toneMappingExposure;
    scene.background = new THREE.Color(0.02, 0.02, 0.02);
    sky.visible = false;
    setGroup('A');
    domes.forEach((l) => (l.visible = false));
    frame = 0;
    sampleLightsCentre();
    // each lamp once, as a point at its centre: its shadow is wide and weak (a tube is 1.2 m long), so
    // the map is small and well blurred; contact comes from the set's height map (contact.ts)
    spots.forEach((l) => { l.intensity *= k; l.shadow.radius = 5; l.shadow.blurSamples = 16; l.shadow.bias = -0.0006; l.shadow.normalBias = 0.003; l.shadow.mapSize.set(1024, 1024); });
    // ambient light from the room without its lamps (they are the lights above: no double count);
    // mirror-like surfaces still see the lamps in their reflections
    scene.environment = envDome;
    scene.environmentIntensity = k / Math.max(rig.white[0], rig.white[1], rig.white[2]);
    for (const m of mirrors) { m.envMap = envFull; m.envMapIntensity = k; m.needsUpdate = true; m.userData.uDirectSpec.value = 0; m.userData.uIblK.value = (EtDome.y / Et.y) / Math.max(rig.white[0], rig.white[1], rig.white[2]); }
    // the table's bounce: its irradiance times its albedo, in the same units as the lights
    HERO_SHARED.uTableBounce.value.set((Et.x * groundAlbedo.r * k) / rig.white[0], (Et.y * groundAlbedo.g * k) / rig.white[1], (Et.z * groundAlbedo.b * k) / rig.white[2]);
    {
      let best = 0;
      rig.emitters.forEach((e) => { const p = Math.max(...e.L) * 4 * new THREE.Vector3(...e.u).length() * new THREE.Vector3(...e.v).length() / new THREE.Vector3(...e.c).sub(centre).lengthSq(); if (p > best) { best = p; HERO_SHARED.uKeyDir.value.set(...e.c).sub(centre).normalize(); } });
    }
    camera.position.copy(pos); camera.projectionMatrix.copy(P0); camera.projectionMatrixInverse.copy(P0).invert(); camera.updateMatrixWorld(true);
    let n = 0;
    const loop = () => { renderer.shadowMap.needsUpdate = true; pipeline.render(0.37); if (++n === 4) { (window as any).__stats.renderS = 0; (window as any).__ready = true; } else requestAnimationFrame(loop); };
    loop();
    return;
  }
  renderer.autoClear = true;
  const clearAcc = () => { renderer.setRenderTarget(rtAcc); renderer.setClearColor(0x000000, 1); renderer.clear(); frame = 0; };
  clearAcc();
  const BOUNCE_EVERY = 3; // one bounce frame after every two direct ones
  const nB = Math.max(1, Math.floor(SPP / BOUNCE_EVERY)), nA = Math.max(1, SPP - nB);
  const tStart = performance.now();
  const step = () => {
    if (controls) {
      controls.update();
      pos.copy(camera.position);
    }
    const g: 'A' | 'B' = SPP > 1 && frame % BOUNCE_EVERY === BOUNCE_EVERY - 1 ? 'B' : 'A';
    setGroup(g);
    sampleLights(g);
    if (!controls) jitterCamera();
    renderer.setRenderTarget(rtFrame);
    renderer.render(scene, camera);
    addMat.uniforms.uScale.value = controls ? 1 : 1 / (g === 'A' ? nA : nB);
    renderer.setRenderTarget(rtAcc);
    renderer.autoClear = false;
    if (controls) renderer.clear();
    addQuad.render(renderer);
    renderer.autoClear = true;
    frame++;
    if (SPP === 1 && !controls) {
      // single frame: add one bounce frame so the two modes are lit alike
      setGroup('B'); sampleLights('B');
      renderer.setRenderTarget(rtFrame); renderer.render(scene, camera);
      renderer.setRenderTarget(rtAcc); renderer.autoClear = false; addQuad.render(renderer); renderer.autoClear = true;
    }
    if (controls || frame % 8 === 0 || frame >= SPP) { renderer.setRenderTarget(null); outQuad.render(renderer); }
    if (controls) requestAnimationFrame(step);
    else if (frame < SPP) setTimeout(step, 0);
    else {
      (window as any).__stats.renderS = +((performance.now() - tStart) / 1000).toFixed(1);
      (window as any).__ready = true;
    }
  };
  step();
}

function sceneStats(root: THREE.Object3D) {
  let tris = 0, meshes = 0, geomBytes = 0;
  const geoms = new Set<THREE.BufferGeometry>();
  const texAll = new Set<THREE.Texture>();
  let maxPerMat = 0;
  const mats = new Set<THREE.Material>();
  root.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh || !m.visible) return;
    meshes++;
    const g = m.geometry;
    if (!geoms.has(g)) { geoms.add(g); for (const a of Object.values(g.attributes)) geomBytes += (a as THREE.BufferAttribute).array.byteLength; if (g.index) geomBytes += g.index.array.byteLength; }
    const n = (g.index ? g.index.count : g.attributes.position.count) / 3;
    tris += n * ((m as unknown as THREE.InstancedMesh).isInstancedMesh ? (m as unknown as THREE.InstancedMesh).count : 1);
    for (const mat of ([] as THREE.Material[]).concat(m.material)) mats.add(mat);
  });
  for (const mat of mats) {
    const own = new Set<THREE.Texture>();
    for (const [k, v] of Object.entries(mat as unknown as Record<string, unknown>)) if (k !== 'envMap' && (v as THREE.Texture)?.isTexture) own.add(v as THREE.Texture);
    ((mat.userData.extraSamplers as THREE.Texture[] | undefined) ?? []).forEach((t) => own.add(t));
    own.forEach((t) => texAll.add(t));
    maxPerMat = Math.max(maxPerMat, own.size);
  }
  let texBytes = 0;
  const sizes: string[] = [];
  for (const t of texAll) {
    const im = t.image as { width?: number; height?: number; depth?: number } | undefined;
    const w = im?.width ?? 0, h = im?.height ?? 0, d = im?.depth ?? 1;
    texBytes += w * h * d * 4 * (t.generateMipmaps ? 1.33 : 1);
    sizes.push(d > 1 ? `${w}x${h}x${d}` : `${w}x${h}`);
  }
  return { tris: Math.round(tris), meshes, materials: mats.size, textures: texAll.size, maxSamplersPerMaterial: maxPerMat, textureSizes: sizes.sort(), textureMB: +(texBytes / 1048576).toFixed(1), geometryMB: +(geomBytes / 1048576).toFixed(1) };
}

main().catch((e) => {
  console.error(e);
  hud.textContent = String(e?.stack || e);
  (window as any).__error = String(e?.message || e);
});

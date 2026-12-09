import * as THREE from 'three';
import { LEAF_ENV, LEAF_TRANSMIT_GLSL, LEVEL_GAIN } from './materials';
import { addFade } from './fade';

// Far level: a hemi-octahedral impostor baked from the tree's near level. The tree is drawn from
// N x N directions over the upper hemisphere (octahedral mapping, so views are evenly spread) into
// one atlas of albedo + alpha and one of normals in the tree's frame. In the game each far tree is
// one camera-facing quad; its shader finds the four baked views nearest the actual view direction
// and blends them, then lights the result with the game's sun, sky and fog like any surface.

export interface Impostor {
  albedo: THREE.Texture;
  normal: THREE.Texture;
  frames: number;
  /** half-size of the quad (m) and its centre height above the tree base */
  radius: number;
  centerY: number;
  targets: THREE.WebGLRenderTarget[];
}

export const OCT_GLSL = /* glsl */ `
vec2 hemiOctEncode(vec3 d) {
  d /= (abs(d.x) + abs(d.y) + abs(d.z));
  return vec2(d.x + d.z, d.z - d.x) * 0.5 + 0.5;
}
vec3 hemiOctDecode(vec2 uv) {
  vec2 t = uv * 2.0 - 1.0;
  float x = (t.x - t.y) * 0.5, z = (t.x + t.y) * 0.5;
  return normalize(vec3(x, 1.0 - abs(x) - abs(z), z));
}`;

function decode(u: number, v: number) {
  const tx = u * 2 - 1, ty = v * 2 - 1;
  const x = (tx - ty) * 0.5, z = (tx + ty) * 0.5;
  return new THREE.Vector3(x, 1 - Math.abs(x) - Math.abs(z), z).normalize();
}

/** billboard axes for a view direction (shared by the bake and the runtime shader) */
function axes(d: THREE.Vector3) {
  const up = Math.abs(d.y) > 0.999 ? new THREE.Vector3(0, 0, -1) : new THREE.Vector3(0, 1, 0);
  const right = new THREE.Vector3().crossVectors(up, d).normalize();
  const u2 = new THREE.Vector3().crossVectors(d, right).normalize();
  return { right, up: u2 };
}

const ALB_FS = /* glsl */ `
uniform sampler2D uMap;
uniform int uKind; // 0 bark, 1 cards
uniform vec3 uBark;
uniform int uMode;
varying vec2 vUv;
varying vec3 vN;
varying vec3 vCol;
varying float vAO;
void main() {
  vec4 c = uKind == 1 ? texture2D(uMap, vUv) : vec4(uBark, 1.0);
  if (c.a < 0.5) discard;
  if (uMode == 0) gl_FragColor = linearToOutputTexel(vec4(c.rgb * vCol * mix(0.8, 1.0, vAO), 1.0));
  else {
    // normal in the tree frame, crown occlusion in alpha (the runtime dims sky light by it)
    vec3 n = normalize(vN) * (gl_FrontFacing ? 1.0 : -1.0);
    gl_FragColor = vec4(n * 0.5 + 0.5, vAO);
  }
}`;
const ALB_VS = /* glsl */ `
attribute vec4 info;
attribute float leafAO;
attribute vec3 color;
uniform int uKind;
varying vec2 vUv;
varying vec3 vN;
varying vec3 vCol;
varying float vAO;
void main() {
  vUv = uv;
  vN = normalize(mat3(modelMatrix) * normal);
  vCol = uKind == 1 ? color : vec3(1.0);
  vAO = uKind == 1 ? leafAO : info.w;
  gl_Position = projectionMatrix * viewMatrix * modelMatrix * vec4(position, 1.0);
}`;

/**
 * Bakes the impostor of a tree from its bark and card geometry (tree frame, base at origin).
 * `cardMap` is the spray atlas albedo; `barkColour` the mean bark albedo.
 */
export function bakeImpostor(renderer: THREE.WebGLRenderer, bark: THREE.BufferGeometry, cards: THREE.BufferGeometry, cardMap: THREE.Texture, barkColour: THREE.Color, o: { frames: number; cell: number }): Impostor {
  const N = o.frames, S = o.cell * N;
  const box = new THREE.Box3().setFromBufferAttribute(cards.attributes.position as THREE.BufferAttribute);
  box.union(new THREE.Box3().setFromBufferAttribute(bark.attributes.position as THREE.BufferAttribute));
  const ctr = box.getCenter(new THREE.Vector3());
  ctr.x = 0;
  ctr.z = 0;
  const rad = Math.max(box.max.x, -box.min.x, box.max.z, -box.min.z, (box.max.y - box.min.y) / 2) * 1.02;
  const mk = () => {
    const t = new THREE.WebGLRenderTarget(S, S, { generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter });
    t.texture.anisotropy = 4;
    return t;
  };
  const tA = mk(), tN = mk();
  tA.texture.colorSpace = THREE.SRGBColorSpace;
  const mats = [0, 1].map((kind) => new THREE.ShaderMaterial({ vertexShader: ALB_VS, fragmentShader: ALB_FS, side: THREE.DoubleSide, uniforms: { uMap: { value: cardMap }, uKind: { value: kind }, uBark: { value: barkColour }, uMode: { value: 0 } } }));
  // bark geometry has no colour / leafAO attributes; cards have no info: give each what it lacks
  const b2 = bark.clone();
  b2.setAttribute('color', new THREE.Float32BufferAttribute(new Float32Array(b2.attributes.position.count * 3).fill(1), 3));
  b2.setAttribute('leafAO', new THREE.Float32BufferAttribute(new Float32Array(b2.attributes.position.count).fill(1), 1));
  const c2 = cards.clone();
  c2.setAttribute('info', new THREE.Float32BufferAttribute(new Float32Array(c2.attributes.position.count * 4).fill(1), 4));
  const scene = new THREE.Scene();
  scene.add(new THREE.Mesh(b2, mats[0]), new THREE.Mesh(c2, mats[1]));
  const cam = new THREE.OrthographicCamera(-rad, rad, rad, -rad, 0.1, rad * 6);
  const prevT = renderer.getRenderTarget();
  const prevC = renderer.getClearColor(new THREE.Color());
  const prevA = renderer.getClearAlpha();
  const prevAuto = renderer.autoClear;
  renderer.autoClear = false;
  const leafAvg = new THREE.Color('#3b4f26');
  for (const [mode, target] of [[0, tA], [1, tN]] as [number, THREE.WebGLRenderTarget][]) {
    for (const m of mats) m.uniforms.uMode.value = mode;
    renderer.setRenderTarget(target);
    renderer.setClearColor(mode === 0 ? leafAvg : new THREE.Color(0.5, 1, 0.5), 0);
    renderer.clear();
    for (let j = 0; j < N; j++)
      for (let i = 0; i < N; i++) {
        const d = decode(i / (N - 1), j / (N - 1));
        const { up } = axes(d);
        cam.position.copy(ctr).addScaledVector(d, rad * 3);
        cam.up.copy(up);
        cam.lookAt(ctr);
        cam.updateMatrixWorld();
        // the cell through the target's own viewport: renderer.setViewport() would scale it by the
        // canvas pixel ratio (1.25-1.5 in the game), putting every view in the wrong place
        target.viewport.set(i * o.cell, j * o.cell, o.cell, o.cell);
        target.scissor.set(i * o.cell, j * o.cell, o.cell, o.cell);
        target.scissorTest = true;
        renderer.setRenderTarget(target);
        renderer.clearDepth();
        renderer.render(scene, cam);
      }
  }
  for (const t of [tA, tN]) {
    t.viewport.set(0, 0, S, S);
    t.scissor.set(0, 0, S, S);
    t.scissorTest = false;
  }
  renderer.setRenderTarget(prevT);
  renderer.setClearColor(prevC, prevA);
  renderer.autoClear = prevAuto;
  mats.forEach((m) => m.dispose());
  b2.dispose();
  c2.dispose();
  return { albedo: tA.texture, normal: tN.texture, frames: N, radius: rad, centerY: ctr.y, targets: [tA, tN] };
}

/**
 * Material for far trees: a quad per instance (instanceMatrix places the tree base, yaw and scale),
 * turned to the camera in the vertex shader, textured with the blend of the 4 nearest baked views.
 */
export function impostorMaterial(imp: Impostor) {
  const m = new THREE.MeshStandardMaterial({ map: imp.albedo, roughness: 0.8, metalness: 0, alphaTest: 0.4 });
  const u = { uNorm: { value: imp.normal }, uFrames: { value: imp.frames }, uRad: { value: imp.radius }, uCY: { value: imp.centerY }, uTransmit: LEAF_ENV.uTransmit, uGain: LEVEL_GAIN.impostor };
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, u);
    sh.vertexShader = sh.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
${OCT_GLSL}
uniform float uFrames, uRad, uCY;
varying vec2 vQ;
varying vec2 vF0;
varying vec2 vFw;
varying mat3 vRot;`,
      )
      .replace(
        '#include <project_vertex>',
        `
  mat4 IM = modelMatrix;
  #ifdef USE_INSTANCING
    IM = modelMatrix * instanceMatrix;
  #endif
  float sc = length(IM[0].xyz);
  mat3 R = mat3(IM[0].xyz / sc, IM[1].xyz / sc, IM[2].xyz / sc);
  vec3 C = (IM * vec4(0.0, uCY, 0.0, 1.0)).xyz;
  vec3 Vw = normalize(cameraPosition - C);
  vec3 V = transpose(R) * Vw;
  V.y = max(V.y, 0.0);
  V = normalize(V + vec3(0.0, 1e-4, 0.0));
  vec2 g = hemiOctEncode(V) * (uFrames - 1.0);
  vF0 = floor(g);
  vFw = g - vF0;
  // billboard axes from the same rule as the bake, in the tree frame, then to the world
  vec3 upL = abs(V.y) > 0.999 ? vec3(0.0, 0.0, -1.0) : vec3(0.0, 1.0, 0.0);
  vec3 rL = normalize(cross(upL, V));
  vec3 uL = cross(V, rL);
  vec3 wp = C + R * (rL * position.x + uL * position.y) * uRad * sc;
  vQ = position.xy * 0.5 + 0.5;
  vRot = R;
  vec4 mvPosition = viewMatrix * vec4(wp, 1.0);
  gl_Position = projectionMatrix * mvPosition;`,
      );
    sh.fragmentShader = sh.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
uniform sampler2D uNorm;
uniform float uFrames, uGain;
varying vec2 vQ;
varying vec2 vF0;
varying vec2 vFw;
varying mat3 vRot;
vec3 impN;
float impAO = 0.0;
uniform float uTransmit;
vec3 leafAux = vec3(0.4, 1.0, 0.5);`,
      )
      .replace(
        '#include <map_fragment>',
        `
  vec4 acc = vec4(0.0);
  vec3 nacc = vec3(0.0);
  for (int k = 0; k < 4; k++) {
    vec2 o = vec2(float(k & 1), float(k >> 1));
    vec2 f = min(vF0 + o, vec2(uFrames - 1.0));
    float w = (o.x > 0.5 ? vFw.x : 1.0 - vFw.x) * (o.y > 0.5 ? vFw.y : 1.0 - vFw.y);
    vec2 uv = (f + clamp(vQ, 0.002, 0.998)) / uFrames;
    vec4 a = texture2D(map, uv);
    acc += a * w;
    vec4 nn = texture2D(uNorm, uv);
    nacc += (nn.xyz * 2.0 - 1.0) * w * a.a;
    impAO += nn.a * w * a.a;
  }
  impAO /= max(acc.a, 1e-3);
  // four views blended: their silhouettes differ, so the blended alpha thins at the crown edge and
  // the alpha test trimmed the tree (it read ~15 % smaller than level 2): sharpen it back
  diffuseColor *= vec4(acc.rgb / max(acc.a, 1e-3) * uGain, min(1.0, acc.a * 1.4));
  impN = normalize(nacc + vec3(0.0, 1e-3, 0.0));
  // only leaves let light through (bark pixels are the brown ones)
  leafAux.r = mix(1.0, 0.62, smoothstep(0.0, 0.04, diffuseColor.g - diffuseColor.r));`,
      )
      .replace('#include <lights_physical_pars_fragment>', '#include <lights_physical_pars_fragment>\n' + LEAF_TRANSMIT_GLSL)
      .replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\n  reflectedLight.indirectDiffuse *= impAO;\n  reflectedLight.indirectSpecular *= impAO * impAO;')
      .replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\n  normal = normalize((viewMatrix * vec4(vRot * impN, 0.0)).xyz);\n  nonPerturbedNormal = normal;');
  };
  m.customProgramCacheKey = () => 'heroImpostor';
  // dissolves into and out of the mid level (aFade per instance)
  addFade(m, 'attr');
  return m;
}

/** the quad: corners at (-1..1, -1..1), turned and sized in the shader */
export function impostorQuad(count = 1) {
  const g = new THREE.PlaneGeometry(2, 2);
  // the dissolve attribute, fully drawn (the level system writes its own per instance)
  g.setAttribute('aFade', new THREE.InstancedBufferAttribute(new Float32Array(Math.max(1, count)).fill(1), 1));
  g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e4);
  return g;
}

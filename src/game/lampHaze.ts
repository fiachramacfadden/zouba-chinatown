import * as THREE from 'three';

/**
 * Night haze round the street lamps: Singapore's humid night air scatters a little of each lamp's light
 * forward, so a lamp seen at a distance sits in a soft, small glow a metre or two across. Here that is a
 * camera-facing quad per lamp head with a narrow core and a faint wide skirt, added on top of the scene at
 * night only. Kept faint on purpose: the bloom pass already handles the bright lens itself.
 */
export interface HazeLamp {
  x: number;
  z: number;
  h: number;
  warm: boolean;
}

const VERT = /* glsl */ `
attribute vec3 aCol;
attribute float aSize;
varying vec2 vUv;
varying vec3 vCol;
varying float vFade;
void main() {
  vec4 c = modelViewMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0);
  // no halo in your face when standing under a lamp: it is an effect of the air between you and the lamp
  float d = -c.z;
  vFade = smoothstep(2.5, 9.0, d);
  c.xy += position.xy * aSize;
  vUv = position.xy;
  vCol = aCol;
  gl_Position = projectionMatrix * c;
}`;

const FRAG = /* glsl */ `
uniform float uAmt;
varying vec2 vUv;
varying vec3 vCol;
varying float vFade;
void main() {
  float r2 = dot(vUv, vUv);
  if (r2 > 1.0) discard;
  float g = exp(-r2 * 14.0) * 0.6 + exp(-r2 * 3.5) * 0.4;
  g *= 1.0 - smoothstep(0.6, 1.0, r2);
  gl_FragColor = vec4(vCol * g * uAmt * vFade, 1.0);
}`;

let mat: THREE.ShaderMaterial | null = null;
let nightNow = false, amtNow = 0.16;

export function buildLampHaze(scene: THREE.Scene, lamps: HazeLamp[]): THREE.InstancedMesh | null {
  if (!lamps.length) return null;
  const geo = new THREE.PlaneGeometry(2, 2);
  const col = new Float32Array(lamps.length * 3);
  const size = new Float32Array(lamps.length);
  const warm = new THREE.Color(1.0, 0.74, 0.46), led = new THREE.Color(0.92, 0.9, 0.86);
  mat = new THREE.ShaderMaterial({
    vertexShader: VERT,
    fragmentShader: FRAG,
    uniforms: { uAmt: { value: 0 } },
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    fog: false,
  });
  const im = new THREE.InstancedMesh(geo, mat, lamps.length);
  const m = new THREE.Matrix4();
  lamps.forEach((l, i) => {
    // the heritage lanterns hang about 0.25 m below the stored head height; the LED diffusers face down
    m.makeTranslation(l.x, l.h - (l.warm ? 0.2 : 0.1), l.z);
    im.setMatrixAt(i, m);
    const c = l.warm ? warm : led;
    col.set([c.r, c.g, c.b], i * 3);
    size[i] = l.warm ? 1.1 : 1.5;
  });
  geo.setAttribute('aCol', new THREE.InstancedBufferAttribute(col, 3));
  geo.setAttribute('aSize', new THREE.InstancedBufferAttribute(size, 1));
  im.instanceMatrix.needsUpdate = true;
  im.frustumCulled = false;
  im.castShadow = false;
  im.receiveShadow = false;
  im.renderOrder = 10;
  im.raycast = () => {};
  im.name = 'lampHaze';
  im.visible = nightNow;
  mat.uniforms.uAmt.value = nightNow ? amtNow : 0;
  scene.add(im);
  return im;
}

/** Night on/off (GameEngine's time-of-day switch). */
export function setLampHazeNight(scene: THREE.Scene, night: boolean, amt = 0.16) {
  nightNow = night;
  amtNow = amt;
  const im = scene.getObjectByName('lampHaze');
  if (!im || !mat) return;
  im.visible = night;
  mat.uniforms.uAmt.value = night ? amt : 0;
}

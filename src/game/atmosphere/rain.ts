// Falling rain, splashes and eave drips: three instanced draws, placed and lit entirely on the GPU.
//
// Rain: drops in a box round the camera, anchored to the world (they do not slide with the camera) and wrapped
// as it moves. Each is drawn as the streak a video camera records: a 2 to 3 mm drop at 6.5 to 9 m/s
// (terminal velocity) over a 1/50 s exposure is a line 13 to 18 cm long and a few millimetres wide, so it is
// sub-pixel beyond a few metres; it is drawn at least 0.7 px wide with its coverage folded into the alpha, as a
// sensor would integrate it. The wind slants it. A drop is not drawn where the world height field has a
// surface above it (a roof, the floor over a five-foot way, an awning), so under cover there is no rain.
// Lighting: the sky by day (seen through, it barely shows against the sky and greys a dark facade); at night
// the night light field at its position (a drop crossing a lamp pool or a shop's spill lights up, so streaks
// show in the light and vanish in the dark gaps, as in every night rain photograph), plus the lantern and sign
// glow around it.
// Splashes: short crowns where drops land on open ground near the camera.
// Drips: from the edges of roofs over the five-foot ways and awnings: a candidate point in the open within half
// a metre of a roof 2.5 to 7 m up becomes a line of drops falling from that edge. They keep dripping after
// the rain stops while the roofs are still wet (state.ts film).
//
// Counts per tier (instances drawn scale with the rain rate): low 1 500 / 300 / 0, medium 7 000 / 900 / 500,
// high 14 000 / 1 600 / 900. Memory: about 0.6 MB of instance data in all.
import * as THREE from 'three';
import { atmoP, atmoQ } from './state';
import type { AtmoTier } from './switch';

export interface FieldRefs {
  wao: THREE.Texture;
  night: THREE.Texture;
  glow: THREE.Texture;
  nightP: THREE.Vector4;
  box: { x0: number; z0: number; size: number; hmax: number; nightScale: number };
}

const COUNTS: Record<AtmoTier, { rain: number; splash: number; drip: number; R: number }> = {
  low: { rain: 1500, splash: 300, drip: 0, R: 10 },
  medium: { rain: 7000, splash: 900, drip: 500, R: 16 },
  high: { rain: 14000, splash: 1600, drip: 900, R: 20 },
};

function seeds(n: number, k = 4) {
  const a = new Float32Array(n * k);
  let s = 1234567;
  for (let i = 0; i < a.length; i++) {
    s = (s * 16807) % 2147483647;
    a[i] = s / 2147483647;
  }
  return a;
}

const COMMON = (f: FieldRefs) => /* glsl */ `
uniform sampler2D zbWao, zbNight, zbGlow;
uniform vec4 zbNightP;
uniform vec3 uSky;
uniform float uTime, uRate, uWind, uFilm, uNightK;
float roofAt(vec2 xz) { return texture2D(zbWao, (xz - vec2(${f.box.x0.toFixed(1)}, ${f.box.z0.toFixed(1)})) / ${f.box.size.toFixed(1)}).r * ${f.box.hmax.toFixed(1)}; }
// light on a drop at p: the sky by day, the night field (pools and spill) and the overhead glow at night
vec3 lightAt(vec3 p) {
  vec2 uv = (p.xz - vec2(${f.box.x0.toFixed(1)}, ${f.box.z0.toFixed(1)})) / ${f.box.size.toFixed(1)};
  vec4 nl = texture2D(zbNight, uv) * ${f.box.nightScale.toFixed(1)};
  vec3 g = texture2D(zbGlow, uv).rgb * ${f.box.nightScale.toFixed(1)};
  // the pool is the light at the ground; a drop higher up is nearer the lamp
  float up = clamp(p.y / 5.0, 0.0, 1.2);
  vec3 night = (nl.rgb * (0.6 + 0.8 * up) + vec3(1.0, 0.92, 0.8) * nl.a * (1.0 - clamp(p.y / 4.5, 0.0, 1.0)) + g * 1.2) * zbNightP.x;
  // a drop is a tiny lens: it glints with the lamp it passes rather than scattering like a surface, so in the
  // lamp's light it shows several times brighter than the lit ground below it
  return uSky + night * uNightK * 6.0;
}
`;

function rainMaterial(f: FieldRefs, drip: boolean) {
  return new THREE.ShaderMaterial({
    name: drip ? 'atmoDrips' : 'atmoRain',
    transparent: true,
    depthWrite: false,
    blending: THREE.CustomBlending,
    blendSrc: THREE.OneFactor,
    blendDst: THREE.OneMinusSrcAlphaFactor,
    uniforms: {
      zbWao: { value: f.wao },
      zbNight: { value: f.night },
      zbGlow: { value: f.glow },
      zbNightP: { value: f.nightP },
      uSky: { value: new THREE.Color(0.5, 0.52, 0.55) },
      uTime: { value: 0 },
      uRate: { value: 0 },
      uWind: { value: 0.6 },
      uFilm: { value: 0 },
      uNightK: { value: 1 },
      uR: { value: 16 },
      uH: { value: 14 },
      uCam: { value: new THREE.Vector3() },
      uPx: { value: 1 / 800 },
    },
    vertexShader: /* glsl */ `
${COMMON(f)}
uniform float uR, uH, uPx;
uniform vec3 uCam;
attribute vec4 aSeed;
varying float vA;
varying vec3 vCol;
varying float vU;
void main() {
  vA = 0.0; vCol = vec3(0.0); vU = position.x;
  float S = 2.0 * uR;
  vec2 w0 = aSeed.xy * S;
  vec2 xz = w0 + S * floor((uCam.xz - w0) / S + 0.5);
  float speed = mix(6.5, 9.0, aSeed.w);
  vec3 V;
  vec3 p;
  float yTop;
#ifdef DRIP
  // an eave within half a metre: the highest neighbour roof 2.5..7 m above this open spot
  float h0 = roofAt(xz);
  float best = 0.0; vec2 bd = vec2(0.0);
  for (int i = 0; i < 4; i++) {
    float a = float(i) * 1.5708 + aSeed.z * 1.5708;
    vec2 d = vec2(cos(a), sin(a));
    float h = roofAt(xz + d * 0.45);
    if (h - h0 > 2.5 && h - h0 < 7.0 && h > best) { best = h; bd = d; }
  }
  if (best < 0.1 || h0 > 0.5) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
  xz += bd * 0.12;
  // one drop every 0.4..1.4 s from this point, falling under gravity from the edge
  float period = mix(0.4, 1.4, aSeed.z) / (0.4 + uRate * 1.5);
  float t = mod(uTime + aSeed.y * 7.0, period);
  float fallT = sqrt(2.0 * max(best - 0.1 - h0, 0.1) / 9.81);
  if (t > fallT) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
  yTop = best - 0.08;
  p = vec3(xz.x, yTop - 4.905 * t * t, xz.y);
  V = vec3(0.0, -9.81 * t - 0.5, 0.0);
  float amt = clamp(max(uRate * 2.0, uFilm), 0.0, 1.0);
#else
  float fall = mod(aSeed.z * uH + uTime * speed, uH);
  float base = max(uCam.y - 4.0, -0.5);
  p = vec3(xz.x, base + uH - fall, xz.y);
  // the wind carries it: the slant of the streak and a drift that grows on the way down
  p.x += uWind * fall / speed;
  V = vec3(uWind, -speed, 0.0);
  if (p.y < roofAt(p.xz) + 0.03) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
  float amt = 1.0;
#endif
  // streak over a 1/50 s exposure, centred on the drop
  vec3 L = V * 0.02;
  vec3 a = p + L * 0.5, b = p - L * 0.5;
  vec4 ca = projectionMatrix * viewMatrix * vec4(a, 1.0);
  vec4 cb = projectionMatrix * viewMatrix * vec4(b, 1.0);
  if (ca.w < 0.2 || cb.w < 0.2) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
  vec2 sa = ca.xy / ca.w, sb = cb.xy / cb.w;
  vec2 dir = sb - sa;
  float len = length(dir);
  dir = len > 1e-6 ? dir / len : vec2(0.0, 1.0);
  vec2 nrm = vec2(-dir.y, dir.x);
  // drop width ~2.5 mm, at least 0.7 px; coverage below a pixel goes into the alpha
  float dist = 0.5 * (ca.w + cb.w);
  float wpx = 0.0025 * projectionMatrix[1][1] / dist / uPx;
  float wDraw = max(wpx, 0.7);
  float cover = wpx / wDraw;
  vec4 c = position.y < 0.5 ? ca : cb;
  vec2 s = position.y < 0.5 ? sa : sb;
  s += nrm * position.x * wDraw * uPx;
  gl_Position = vec4(s * c.w, c.z, c.w);
  float fadeN = smoothstep(0.35, 1.2, dist);
#ifdef DRIP
  float fadeF = 1.0 - smoothstep(12.0, 18.0, dist);
#else
  float fadeF = 1.0 - smoothstep(uR * 0.55, uR, length(p.xz - uCam.xz));
#endif
  vA = cover * fadeN * fadeF * amt;
  vCol = lightAt(p);
}`,
    fragmentShader: /* glsl */ `
varying float vA;
varying vec3 vCol;
varying float vU;
void main() {
  if (vA < 0.002) discard;
  // across the streak: a soft line (the drop's out-of-focus edge)
  float e = 1.0 - smoothstep(0.3, 1.0, abs(vU) * 2.0);
  float a = vA * e * 0.6;
  gl_FragColor = vec4(vCol * a, a * 0.35);
}`,
    defines: drip ? { DRIP: '' } : {},
  });
}

function splashMaterial(f: FieldRefs) {
  return new THREE.ShaderMaterial({
    name: 'atmoSplash',
    transparent: true,
    depthWrite: false,
    blending: THREE.CustomBlending,
    blendSrc: THREE.OneFactor,
    blendDst: THREE.OneMinusSrcAlphaFactor,
    uniforms: {
      zbWao: { value: f.wao },
      zbNight: { value: f.night },
      zbGlow: { value: f.glow },
      zbNightP: { value: f.nightP },
      uSky: { value: new THREE.Color(0.5, 0.52, 0.55) },
      uTime: { value: 0 },
      uRate: { value: 0 },
      uWind: { value: 0 },
      uFilm: { value: 0 },
      uNightK: { value: 1 },
      uR: { value: 10 },
      uCam: { value: new THREE.Vector3() },
    },
    vertexShader: /* glsl */ `
${COMMON(f)}
uniform float uR;
uniform vec3 uCam;
attribute vec4 aSeed;
varying vec2 vUv;
varying float vA;
varying vec3 vCol;
void main() {
  vA = 0.0; vCol = vec3(0.0); vUv = position.xy;
  float period = mix(0.35, 0.8, aSeed.w);
  float cyc = floor((uTime + aSeed.z * 9.0) / period);
  float ph = fract((uTime + aSeed.z * 9.0) / period);
  // a new spot each cycle
  vec2 r = fract(aSeed.xy + vec2(cyc * 0.6180339, cyc * 0.4142135));
  float S = 2.0 * uR;
  vec2 xz = uCam.xz + (r - 0.5) * S;
  float h = roofAt(xz);
  if (h > 0.4 || ph > 0.22) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
  float y = h > 0.07 ? 0.165 : 0.02;
  float k = ph / 0.22;
  // crown: grows to 5..9 cm tall and wide, then falls back
  float sz = mix(0.05, 0.09, aSeed.w) * (0.4 + 0.6 * sqrt(k));
  vec3 cen = vec3(xz.x, y, xz.y);
  vec3 right = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]);
  vec3 wp = cen + right * position.x * sz + vec3(0.0, 1.0, 0.0) * (position.y + 1.0) * 0.5 * sz * (1.0 - k * 0.5);
  gl_Position = projectionMatrix * viewMatrix * vec4(wp, 1.0);
  float dist = length(cen - cameraPosition);
  vA = (1.0 - k) * (1.0 - smoothstep(uR * 0.5, uR, dist)) * smoothstep(0.5, 1.5, dist);
  vCol = lightAt(cen + vec3(0.0, 0.3, 0.0));
}`,
    fragmentShader: /* glsl */ `
varying vec2 vUv;
varying float vA;
varying vec3 vCol;
void main() {
  // a thin crown: a ring opening upward with a few droplets at its rim
  vec2 q = vec2(vUv.x, (vUv.y + 1.0) * 0.5);
  float rim = smoothstep(0.25, 0.0, abs(length(vec2(q.x, q.y * 1.6)) - 0.75)) * step(q.y, 0.75);
  float a = vA * rim * 0.4;
  if (a < 0.003) discard;
  gl_FragColor = vec4(vCol * a, a * 0.3);
}`,
  });
}

function instanced(n: number, base: THREE.BufferGeometry) {
  const g = new THREE.InstancedBufferGeometry();
  g.index = base.index;
  g.setAttribute('position', base.getAttribute('position'));
  g.setAttribute('aSeed', new THREE.InstancedBufferAttribute(seeds(n), 4));
  g.instanceCount = 0;
  return g;
}

export class Rain {
  readonly group = new THREE.Group();
  private rain: THREE.Mesh;
  private splash: THREE.Mesh;
  private drip: THREE.Mesh;
  private max = COUNTS.medium;
  private tier: AtmoTier = 'medium';
  constructor(f: FieldRefs) {
    this.group.name = 'atmoRain';
    // a streak quad: x across (-0.5..0.5), y 0 = head, 1 = tail
    const q = new THREE.BufferGeometry();
    q.setAttribute('position', new THREE.Float32BufferAttribute([-0.5, 0, 0, 0.5, 0, 0, 0.5, 1, 0, -0.5, 1, 0], 3));
    q.setIndex([0, 1, 2, 0, 2, 3]);
    const sq = new THREE.BufferGeometry();
    sq.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3));
    sq.setIndex([0, 1, 2, 0, 2, 3]);
    const hi = COUNTS.high;
    this.rain = new THREE.Mesh(instanced(hi.rain, q), rainMaterial(f, false));
    this.drip = new THREE.Mesh(instanced(hi.drip, q), rainMaterial(f, true));
    this.splash = new THREE.Mesh(instanced(hi.splash, sq), splashMaterial(f));
    for (const m of [this.rain, this.drip, this.splash]) {
      m.frustumCulled = false;
      m.renderOrder = 5;
      m.name = (m.material as THREE.ShaderMaterial).name;
      this.group.add(m);
    }
  }
  setTier(t: AtmoTier) {
    this.tier = t;
    this.max = COUNTS[t];
  }
  stats() {
    const n = (m: THREE.Mesh) => (m.geometry as THREE.InstancedBufferGeometry).instanceCount;
    return { tier: this.tier, rain: n(this.rain), splash: n(this.splash), drip: n(this.drip) };
  }
  update(cam: THREE.Camera, t: number, sky: THREE.Color, night: number, pxPerHeight: number) {
    const rate = atmoP.x, film = atmoQ.x;
    const mx = this.max;
    const vis = (m: THREE.Mesh, n: number) => {
      (m.geometry as THREE.InstancedBufferGeometry).instanceCount = n;
      m.visible = n > 0;
    };
    // heavier rain is more drops, not brighter ones (the count follows the rate; 1 = about 40 mm/h)
    vis(this.rain, Math.round(mx.rain * Math.min(1, rate * 1.15)));
    vis(this.splash, Math.round(mx.splash * Math.min(1, rate * 1.3)));
    vis(this.drip, Math.round(mx.drip * Math.min(1, Math.max(rate * 2.0, film * 0.6))));
    for (const m of [this.rain, this.drip, this.splash]) {
      if (!m.visible) continue;
      const u = (m.material as THREE.ShaderMaterial).uniforms;
      u.uTime.value = t;
      u.uRate.value = rate;
      u.uFilm.value = film;
      u.uWind.value = atmoQ.w;
      (u.uSky.value as THREE.Color).copy(sky);
      u.uNightK.value = night;
      u.uCam.value.copy(cam.position);
      if (u.uR) u.uR.value = m === this.splash ? Math.min(10, mx.R * 0.6) : mx.R;
      if (u.uPx) u.uPx.value = pxPerHeight;
    }
  }
}

// Night light sources the street was missing, and the air around every light.
//
// A real Chinatown street after dark is lit by hundreds of small sources. am-realism already lights the street
// lamps, the five-foot-way tubes, the decor of the season and (shopRooms/roomLight.ts) the spill of every real
// shop room. What was missing, added here in the same baked fields so it costs nothing per light at run time:
//   - Pagoda St market stalls: a bare LED bulb or tube under the front of each canopy (set7: market stall at
//     night, 2012-01-16 21:20), lighting the stall, its goods and the paving in front;
//   - lit signboards: a coloured wash on the paving below each lightbox fascia (about half of the units in the
//     night photographs have a lit sign);
// both baked into the night light field (worldAO.ts bakeNightLights) and into the overhead glow map that wet
// ground reflects. Emissive cards: each stall bulb is a small hot card (the bloom finds it) with a halo.
//
// The air (index.ts scales everything with humidity and rain):
//   - halos: humid tropical air scatters a little of each light forward, more in rain, so every bright source
//     sits in a soft glow (lampHaze.ts does the street lamps; here the stall bulbs and car headlamps);
//   - shafts: at night in rain or heavy haze the cone under each street lamp and the beam of each headlamp is
//     visible (falling drops and the haze catch the light), the cones of the nearest lamps are drawn as soft
//     additive volumes, brightest at the lamp and fading towards the ground, broken by the falling streaks.
// Draw calls: 4 (bulb cards, halos, lamp cones, headlamp beams), all instanced. Memory: under 0.5 MB.
import * as THREE from 'three';
import type { NightLight } from '../worldAO';

export interface StallSpot {
  x: number;
  z: number;
  fx: number;
  fz: number;
}

export interface GlowPt {
  x: number;
  z: number;
  h: number;
  color: THREE.Color;
  power: number;
}

const hash = (n: number) => {
  const s = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return s - Math.floor(s);
};

/** stall bulbs: under the canopy front, 2.25 m up (canopy eaves about 2.4 m) */
export function stallBulbs(stalls: StallSpot[]) {
  return stalls.map((s, i) => {
    const cool = hash(i * 3.7) < 0.55; // LED tubes and bulbs: about half cool white, half warm
    return {
      x: s.x + s.fx * 0.75,
      z: s.z + s.fz * 0.75,
      h: 2.25,
      color: cool ? new THREE.Color(0.93, 0.96, 1.0) : new THREE.Color(1.0, 0.82, 0.6),
    };
  });
}

export interface SignFront {
  x: number;
  z: number;
  nx: number;
  nz: number;
  top: number;
  bg: string;
  seed: number;
}

/** baked sources for the night field and the glow map */
export function atmoNightSources(stalls: StallSpot[], signs: SignFront[], lamps: LampSpot[] = []) {
  const bake: NightLight[] = [];
  const glow: GlowPt[] = [];
  // the street lamps' heads, for their reflections in wet ground (their pools are already in the field)
  for (const l of lamps) glow.push({ x: l.x, z: l.z, h: l.h - 0.2, color: l.warm ? new THREE.Color(1.0, 0.74, 0.46) : new THREE.Color(0.95, 0.93, 0.88), power: l.warm ? 1.0 : 1.4 });
  for (const b of stallBulbs(stalls)) {
    // a low source: it lights under the canopy and the paving in front, in the five-foot-way channel
    bake.push({ x: b.x, z: b.z, h: b.h, color: b.color, power: 0.45, low: true });
    glow.push({ x: b.x, z: b.z, h: b.h, color: b.color, power: 0.9 });
  }
  const c = new THREE.Color();
  for (const s of signs) {
    if (hash(s.seed * 5.3) > 0.5) continue; // about half the fascias are lightboxes
    c.set(s.bg);
    // a lightbox shows its colour washed towards white (the diffuser is bright)
    const col = new THREE.Color().copy(c).lerp(new THREE.Color(1, 1, 1), 0.45);
    const x = s.x + s.nx * 1.2, z = s.z + s.nz * 1.2;
    bake.push({ x, z, h: s.top + 0.4, color: col, power: 0.22 });
    glow.push({ x: s.x + s.nx * 0.15, z: s.z + s.nz * 0.15, h: s.top + 0.4, color: col, power: 0.45 });
  }
  return { bake, glow };
}

// ----------------------------------------------------------------------------- cards, halos, cones, beams

const CARD_VS = /* glsl */ `
attribute vec4 aP;   // x, y, z, size (m)
attribute vec4 aC;   // rgb, kind (0 core, 1 halo)
uniform float uAmt, uHalo;
varying vec2 vUv;
varying vec3 vCol;
varying float vK;
varying float vFade;
void main() {
  vec4 c = viewMatrix * vec4(aP.xyz, 1.0);
  float d = -c.z;
  vK = aC.a;
  float size = aP.w * (vK > 0.5 ? (1.0 + uHalo * 1.4) : 1.0);
  c.xy += position.xy * size;
  vUv = position.xy;
  vCol = aC.rgb;
  // a halo is the air between you and the light: none when standing under it
  vFade = vK > 0.5 ? smoothstep(2.0, 7.0, d) * uHalo : 1.0;
  vFade *= uAmt;
  gl_Position = projectionMatrix * c;
}`;
const CARD_FS = /* glsl */ `
varying vec2 vUv;
varying vec3 vCol;
varying float vK;
varying float vFade;
void main() {
  float r2 = dot(vUv, vUv);
  if (r2 > 1.0) discard;
  float g = vK > 0.5 ? (exp(-r2 * 9.0) * 0.55 + exp(-r2 * 2.5) * 0.45) * (1.0 - smoothstep(0.5, 1.0, r2)) * 0.35
                     : (1.0 - smoothstep(0.35, 1.0, r2)) * 6.0;
  gl_FragColor = vec4(vCol * g * vFade, 1.0);
}`;

/** a soft additive cone: apex at the lamp, opening downwards (lamps) or forwards (headlamps) */
const CONE_VS = /* glsl */ `
attribute vec4 aA;   // apex xyz, length (m)
attribute vec4 aD;   // direction xyz, tan of the half angle
attribute vec3 aC;   // colour x strength
varying float vT;
varying vec3 vCol;
varying float vEdge;
varying vec3 vW;
void main() {
  vec3 d = normalize(aD.xyz);
  vec3 u = abs(d.y) > 0.9 ? vec3(1.0, 0.0, 0.0) : vec3(0.0, 1.0, 0.0);
  vec3 s = normalize(cross(d, u));
  vec3 t = cross(s, d);
  // position: x, z on the unit circle (radius), y = 0 at the apex .. 1 at the end
  float L = aA.w;
  float r = position.y * L * aD.w;
  vec3 w = aA.xyz + d * position.y * L + (s * position.x + t * position.z) * r;
  vT = position.y;
  vCol = aC;
  vW = w;
  vec3 nrm = normalize(s * position.x + t * position.z);
  vec3 v = normalize(cameraPosition - w);
  vEdge = abs(dot(nrm, v));
  gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.0);
}`;
const CONE_FS = /* glsl */ `
uniform float uAmt, uTime, uRain;
varying float vT;
varying vec3 vCol;
varying float vEdge;
varying vec3 vW;
float h1(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
void main() {
  // denser where the path through the cone is longer (face-on), soft at the silhouette, strongest near the source;
  // none in your face when standing under the lamp (the shaft is the air between you and it)
  float a = vEdge * vEdge * (1.0 - smoothstep(0.15, 1.0, vT)) * smoothstep(0.0, 0.06, vT);
  a *= smoothstep(3.0, 9.0, length(vW - cameraPosition));
  // falling rain breaks the shaft into fine vertical streaks
  vec2 q = vec2(floor(vW.x * 23.0 + vW.z * 17.0), floor(vW.y * 3.0 + uTime * 26.0));
  float st = mix(1.0, 0.55 + 0.9 * h1(q), uRain);
  gl_FragColor = vec4(vCol * a * st * uAmt, 1.0);
}`;

function cardMaterial() {
  return new THREE.ShaderMaterial({
    vertexShader: CARD_VS,
    fragmentShader: CARD_FS,
    uniforms: { uAmt: { value: 0 }, uHalo: { value: 0.3 } },
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    fog: false,
  });
}
function coneMaterial() {
  return new THREE.ShaderMaterial({
    vertexShader: CONE_VS,
    fragmentShader: CONE_FS,
    uniforms: { uAmt: { value: 0 }, uTime: { value: 0 }, uRain: { value: 0 } },
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    fog: false,
  });
}

function quadGeo() {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3));
  g.setIndex([0, 1, 2, 0, 2, 3]);
  return g;
}
function coneGeo(seg = 14) {
  const pos: number[] = [];
  const idx: number[] = [];
  for (let j = 0; j <= 1; j++)
    for (let i = 0; i <= seg; i++) {
      const a = (i / seg) * Math.PI * 2;
      pos.push(Math.cos(a), j, Math.sin(a));
    }
  for (let i = 0; i < seg; i++) idx.push(i, i + seg + 1, i + 1, i + 1, i + seg + 1, i + seg + 2);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  return g;
}

export interface LampSpot {
  x: number;
  z: number;
  h: number;
  warm: boolean;
}

const CONES = 40;
const BEAMS = 24;

export class NightCards {
  readonly group = new THREE.Group();
  private cards: THREE.Mesh;
  private cones: THREE.Mesh;
  private beams: THREE.Mesh;
  private cardMat = cardMaterial();
  private coneMat = coneMaterial();
  private beamMat = coneMaterial();
  private lamps: LampSpot[];
  private nextConePick = 0;
  constructor(bulbs: { x: number; z: number; h: number; color: THREE.Color }[], lamps: LampSpot[]) {
    this.group.name = 'atmoNightCards';
    this.lamps = lamps;
    // bulb cores and their halos
    const n = bulbs.length * 2;
    const g = new THREE.InstancedBufferGeometry();
    const q = quadGeo();
    g.index = q.index;
    g.setAttribute('position', q.getAttribute('position'));
    const P = new Float32Array(Math.max(1, n) * 4), C = new Float32Array(Math.max(1, n) * 4);
    bulbs.forEach((b, i) => {
      P.set([b.x, b.h - 0.05, b.z, 0.045], i * 8);
      C.set([b.color.r, b.color.g, b.color.b, 0], i * 8);
      P.set([b.x, b.h - 0.05, b.z, 0.55], i * 8 + 4);
      C.set([b.color.r, b.color.g, b.color.b, 1], i * 8 + 4);
    });
    g.setAttribute('aP', new THREE.InstancedBufferAttribute(P, 4));
    g.setAttribute('aC', new THREE.InstancedBufferAttribute(C, 4));
    g.instanceCount = n;
    this.cards = new THREE.Mesh(g, this.cardMat);
    // cones under the nearest lamps, beams from headlamps: attributes rewritten as the camera moves
    const mk = (count: number, mat: THREE.ShaderMaterial) => {
      const cg = new THREE.InstancedBufferGeometry();
      const base = coneGeo();
      cg.index = base.index;
      cg.setAttribute('position', base.getAttribute('position'));
      cg.setAttribute('aA', new THREE.InstancedBufferAttribute(new Float32Array(count * 4), 4).setUsage(THREE.DynamicDrawUsage));
      cg.setAttribute('aD', new THREE.InstancedBufferAttribute(new Float32Array(count * 4), 4).setUsage(THREE.DynamicDrawUsage));
      cg.setAttribute('aC', new THREE.InstancedBufferAttribute(new Float32Array(count * 3), 3).setUsage(THREE.DynamicDrawUsage));
      cg.instanceCount = 0;
      return new THREE.Mesh(cg, mat);
    };
    this.cones = mk(CONES, this.coneMat);
    this.beams = mk(BEAMS, this.beamMat);
    for (const m of [this.cards, this.cones, this.beams]) {
      m.frustumCulled = false;
      m.renderOrder = 11;
      m.raycast = () => {};
      this.group.add(m);
    }
    this.cards.name = 'atmoBulbs';
    this.cones.name = 'atmoLampCones';
    this.beams.name = 'atmoBeams';
  }

  private pickCones(cam: THREE.Vector3) {
    const near = this.lamps
      .map((l) => ({ l, d: (l.x - cam.x) ** 2 + (l.z - cam.z) ** 2 }))
      .filter((o) => o.d < 70 * 70)
      .sort((a, b) => a.d - b.d)
      .slice(0, CONES);
    const g = this.cones.geometry as THREE.InstancedBufferGeometry;
    const A = g.getAttribute('aA') as THREE.InstancedBufferAttribute, D = g.getAttribute('aD') as THREE.InstancedBufferAttribute, C = g.getAttribute('aC') as THREE.InstancedBufferAttribute;
    near.forEach(({ l }, i) => {
      const y = l.h - (l.warm ? 0.25 : 0.12);
      A.setXYZW(i, l.x, y, l.z, y);
      // a cut-off street optic throws about 60 deg either side; heritage lanterns glow all round, wider
      D.setXYZW(i, 0, -1, 0, l.warm ? 1.25 : 1.0);
      const k = l.warm ? [1.0, 0.72, 0.45] : [0.92, 0.9, 0.86];
      C.setXYZ(i, k[0] * 0.05, k[1] * 0.05, k[2] * 0.05);
    });
    g.instanceCount = near.length;
    A.needsUpdate = D.needsUpdate = C.needsUpdate = true;
  }

  stats() {
    return {
      bulbCards: (this.cards.geometry as THREE.InstancedBufferGeometry).instanceCount,
      lampCones: (this.cones.geometry as THREE.InstancedBufferGeometry).instanceCount,
      beams: (this.beams.geometry as THREE.InstancedBufferGeometry).instanceCount,
    };
  }

  /**
   * night 0..1, humid 0..1 (air's scattering: 0 dry, about 0.3 a humid tropical night, 1 heavy rain), rain rate,
   * headlamps: world position and direction of each lit headlamp near the camera.
   */
  update(cam: THREE.Camera, t: number, night: number, humid: number, rain: number, headlamps: { p: THREE.Vector3; d: THREE.Vector3 }[]) {
    const on = night > 0.5;
    this.group.visible = on;
    if (!on) return;
    this.cardMat.uniforms.uAmt.value = 1;
    this.cardMat.uniforms.uHalo.value = 0.25 + humid * 0.75;
    // shafts only when the air carries enough water to show them
    // (a dry tropical night shows no shafts; drizzle a hint; a downpour clear cones)
    const shaft = Math.min(1, Math.max(0, rain - 0.04) * 1.6);
    this.cones.visible = this.beams.visible = shaft > 0.01;
    if (!this.cones.visible) return;
    if (t >= this.nextConePick) {
      this.nextConePick = t + 0.5;
      this.pickCones(cam.position);
    }
    for (const m of [this.coneMat, this.beamMat]) {
      m.uniforms.uAmt.value = shaft;
      m.uniforms.uTime.value = t;
      m.uniforms.uRain.value = Math.min(1, rain * 1.5);
    }
    const g = this.beams.geometry as THREE.InstancedBufferGeometry;
    const A = g.getAttribute('aA') as THREE.InstancedBufferAttribute, D = g.getAttribute('aD') as THREE.InstancedBufferAttribute, C = g.getAttribute('aC') as THREE.InstancedBufferAttribute;
    const n = Math.min(BEAMS, headlamps.length);
    for (let i = 0; i < n; i++) {
      const h = headlamps[i];
      A.setXYZW(i, h.p.x, h.p.y, h.p.z, 16);
      D.setXYZW(i, h.d.x, h.d.y, h.d.z, 0.2);
      C.setXYZ(i, 0.05, 0.05, 0.048);
    }
    g.instanceCount = n;
    if (n) A.needsUpdate = D.needsUpdate = C.needsUpdate = true;
  }
}

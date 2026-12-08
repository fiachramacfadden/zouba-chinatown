import * as THREE from 'three';

/**
 * Sun shafts through Maxwell's ridge skylights: for each skylight strip, a slanted light volume
 * from the strip down to the floor along the sun direction, and the patch of sun where it lands.
 * Smoke and steam from the stalls make the shafts visible in the real hall; here they are soft
 * additive volumes, broken by the shadows of the trusses (every 3.05 m) and a little drifting haze.
 * Built in the hall's local frame (child of its group). Day only.
 */

export interface SkylightStrip {
  /** centre x of the strip, hall-local */
  x: number;
  /** half width across (m) */
  hw: number;
  /** z extent */
  z0: number;
  z1: number;
  /** height of the strip */
  y: number;
}

const shaftMats: THREE.ShaderMaterial[] = [];
const uniforms = { uDay: { value: 1 }, uTime: { value: 0 } };

/** Day: shafts on; night: off. */
export function setHallShaftsDay(day: boolean) {
  uniforms.uDay.value = day ? 1 : 0;
  for (const m of shaftMats) m.visible = day;
}
export function tickHallShafts(t: number) {
  uniforms.uTime.value = t;
}

export function addHallShafts(parent: THREE.Object3D, strips: SkylightStrip[], floorY: number, sunDirLocal: THREE.Vector3, trussStep = 3.05) {
  const d = sunDirLocal.clone().normalize(); // towards the sun
  if (d.y < 0.2) return null;
  const pos: number[] = [];
  const hv: number[] = [];
  const patch: number[] = [];
  const patchU: number[] = [];
  for (const s of strips) {
    const t = (s.y - floorY) / d.y;
    const ox = -d.x * t, oz = -d.z * t;
    const xa = s.x - s.hw, xb = s.x + s.hw;
    // the two long faces of the slanted prism (the ends are hidden by the gable cladding)
    for (const x of [xa, xb]) {
      const q = [
        [x, s.y, s.z0, 0], [x, s.y, s.z1, 0], [x + ox, floorY, s.z1 + oz, 1],
        [x, s.y, s.z0, 0], [x + ox, floorY, s.z1 + oz, 1], [x + ox, floorY, s.z0 + oz, 1],
      ];
      for (const [px, py, pz, h] of q) { pos.push(px, py, pz); hv.push(h); }
    }
    // sunlit patch on the floor
    const fx = s.x + ox, fz0 = s.z0 + oz, fz1 = s.z1 + oz;
    const y = floorY + 0.006;
    // a little wider than the strip: the soft edge is the penumbra of a 1.3 m opening 8 m up
    const w = s.hw + 0.25;
    patch.push(fx - w, y, fz0, fx + w, y, fz1, fx + w, y, fz0, fx - w, y, fz0, fx - w, y, fz1, fx + w, y, fz1);
    patchU.push(0, 1, 1, 0, 0, 1);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('h', new THREE.Float32BufferAttribute(hv, 1));
  const shaft = new THREE.ShaderMaterial({
    uniforms: { ...uniforms, uStep: { value: trussStep } },
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    vertexShader: /* glsl */ `
      attribute float h;
      varying float vH; varying vec3 vP; varying vec3 vN; varying vec3 vV;
      void main() {
        vH = h; vP = position;
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        vN = normalize(normalMatrix * vec3(1.0, 0.0, 0.0)); vV = normalize(-mv.xyz);
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: /* glsl */ `
      uniform float uDay, uTime, uStep;
      varying float vH; varying vec3 vP; varying vec3 vN; varying vec3 vV;
      float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float noise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
        return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y); }
      void main() {
        // truss shadows: dark bands every truss step along the hall
        float tz = fract(vP.z / uStep);
        float truss = smoothstep(0.0, 0.08, tz) * smoothstep(0.0, 0.08, 1.0 - tz);
        // haze: denser low down, drifting
        float haze = 0.55 + 0.45 * noise(vec2(vP.z * 0.35 + uTime * 0.05, vP.y * 0.6 - uTime * 0.08));
        float fade = smoothstep(0.0, 0.25, vH) * (1.0 - smoothstep(0.7, 1.0, vH));
        float a = 0.05 * truss * haze * fade * uDay;
        gl_FragColor = vec4(vec3(1.0, 0.93, 0.8) * a, 1.0);
      }`,
  });
  shaftMats.push(shaft);
  const shaftMesh = new THREE.Mesh(g, shaft);
  shaftMesh.name = 'hallShafts';
  shaftMesh.renderOrder = 3;
  shaftMesh.frustumCulled = false;
  const pg = new THREE.BufferGeometry();
  pg.setAttribute('position', new THREE.Float32BufferAttribute(patch, 3));
  pg.setAttribute('u', new THREE.Float32BufferAttribute(patchU, 1));
  const patchMat = new THREE.ShaderMaterial({
    uniforms: { ...uniforms, uStep: { value: trussStep } },
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    polygonOffset: true,
    polygonOffsetFactor: -3,
    polygonOffsetUnits: -3,
    vertexShader: /* glsl */ `attribute float u; varying vec3 vP; varying float vU; void main() { vP = position; vU = u; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: /* glsl */ `
      uniform float uDay, uStep;
      varying vec3 vP; varying float vU;
      void main() {
        float tz = fract(vP.z / uStep);
        float truss = smoothstep(0.0, 0.06, tz) * smoothstep(0.0, 0.06, 1.0 - tz);
        float edge = smoothstep(0.0, 0.3, vU) * smoothstep(0.0, 0.3, 1.0 - vU);
        gl_FragColor = vec4(vec3(1.0, 0.9, 0.74) * 0.16 * truss * edge * uDay, 1.0);
      }`,
  });
  shaftMats.push(patchMat);
  const patchMesh = new THREE.Mesh(pg, patchMat);
  patchMesh.name = 'hallShaftPatches';
  patchMesh.renderOrder = 2;
  parent.add(shaftMesh, patchMesh);
  return { shaftMesh, patchMesh };
}

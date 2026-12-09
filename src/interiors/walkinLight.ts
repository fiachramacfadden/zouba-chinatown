import * as THREE from 'three';
import { ROOM_LAMPS, roomAmbient, roomFrame, roomLampC, roomLampP, roomSize, roomFront } from '../game/worldAO';
import type { InteriorFrame } from './registry';

/**
 * Light for a walk-in room, from its real sources only, evaluated in the room's own materials (no scene
 * lights, so the city pays nothing and the light count never changes):
 *  - recessed downlights and pendants: point sources with a downward beam, inverse-square falloff, warm;
 *  - daylight openings (a skylight well, a door): cool by day, gone or a faint street glow at night;
 *  - soft shade under table tops and stool seats, and where the floor meets the side walls;
 *  - the bounced light of the room as one ambient level (worldAO.ts roomAmbient), which also lights the
 *    people inside, and which replaces the sky's ambient under the roof.
 * Day and night are different rooms: by day the openings carry it and the lamps only warm the corners,
 * at night the lamps make pools on the floor and scallops on the walls and the rest falls away.
 * All positions are room-local metres (x across the front, y up from the floor, z inward).
 */
export interface WalkinLamp {
  x: number;
  y: number;
  z: number;
  /** candle-power-like strength: irradiance straight below at 1 m */
  power: number;
  /** beam exponent on the cosine from straight down (0 = bare bulb in all directions) */
  beam: number;
  color: [number, number, number];
}
export interface WalkinOpening {
  /** centre of the opening */
  x: number;
  y: number;
  z: number;
  /** unit direction the daylight travels into the room */
  dir: [number, number, number];
  /** a gap the light must pass (the mouth of a light well): z0, z1 at height `gapY`; omit for a door */
  gap?: { z0: number; z1: number; y: number };
  day: number;
  night: number;
  dayColor: [number, number, number];
  nightColor: [number, number, number];
}
export interface WalkinTables {
  /** table tops (and other slabs) that shade the floor: centre, half sizes, underside height */
  rects: { x: number; z: number; hx: number; hz: number; y: number }[];
}
export interface WalkinLightSpec {
  /** things standing on the floor (stools, table feet, people): x, z, radius of the soft shade, strength 0..1 */
  blobs: [number, number, number, number][];
  /** by day the bounced light is strongest round this depth (a light well): centre z, spread, extra (0 = even) */
  ambientPeak: [number, number, number];
  /** surfaces above this height are the glazing of a light well: their glow follows the sky (0 = none) */
  skyAbove: number;
  width: number;
  depth: number;
  height: number;
  lamps: WalkinLamp[];
  openings: WalkinOpening[];
  tables: WalkinTables;
  /** bounced light in the room (irradiance), day and night, and how much of the outdoor ambient leaks in */
  ambientDay: [number, number, number];
  ambientNight: [number, number, number];
  leak: number;
  /** lamp strength by day relative to night (they stay on, the daylight outshines them) */
  lampsDay: number;
  /** depth at which the room proper starts (behind a porch or recess) */
  front: number;
}

const MAX_LAMPS = 20;
const MAX_OPEN = 3;
const MAX_RECT = 12;
const MAX_BLOB = 56;

interface Live {
  root: THREE.Object3D;
  spec: WalkinLightSpec;
  U: Record<string, THREE.IUniform>;
  frame: InteriorFrame;
}
const live: Live[] = [];
let poll = 0;
let lastTod = '';

function setState(l: Live, night: boolean) {
  const s = l.spec;
  const k = night ? 1 : s.lampsDay;
  (l.U.uWlLampC.value as THREE.Vector3[]).forEach((v, i) => {
    const lamp = s.lamps[i];
    if (lamp) v.set(lamp.color[0] * lamp.power * k, lamp.color[1] * lamp.power * k, lamp.color[2] * lamp.power * k);
    else v.set(0, 0, 0);
  });
  (l.U.uWlDay.value as THREE.Vector4).set(s.ambientPeak[0], s.ambientPeak[1], night ? 0 : s.ambientPeak[2], night ? 0.02 : 0.7);
  (l.U.uWlOpenC.value as THREE.Vector3[]).forEach((v, i) => {
    const o = s.openings[i];
    if (!o) return void v.set(0, 0, 0);
    const c = night ? o.nightColor : o.dayColor, p = (night ? o.night : o.day) * (openScale.get(l) ?? 1);
    v.set(c[0] * p, c[1] * p, c[2] * p);
  });
}

/** The room the player is in or nearest to lends its ambient to everything inside it (people included). */
let lampNear: { x: number; z: number } | null = null;
/** Where the viewer is (the room's lamps nearest it light the people: ROOM_LAMPS at most). */
export function setWalkinViewer(x: number, z: number) {
  lampNear = { x, z };
}
export function useWalkinAmbient(frame: InteriorFrame | null) {
  const l = frame ? live.find((x) => x.frame === frame) : null;
  if (!l) {
    roomSize.set(0, 0, 0, 0);
    roomLampC.forEach((v) => v.set(0, 0, 0, 0));
    return;
  }
  const night = lastTod === 'night';
  // its lamps for the people inside (worldAO ROOM): the ROOM_LAMPS nearest the viewer, in world space
  const m = new THREE.Matrix4().copy(l.U.uWlInv.value as THREE.Matrix4).invert();
  const k = night ? 1 : l.spec.lampsDay;
  const v = lampNear;
  const lamps = l.spec.lamps
    .map((lamp) => ({ lamp, w: new THREE.Vector3(lamp.x, lamp.y, lamp.z).applyMatrix4(m) }))
    .map((e) => ({ ...e, d: v ? Math.hypot(e.w.x - v.x, e.w.z - v.z) : -e.lamp.power }))
    .sort((a, b) => a.d - b.d)
    .slice(0, ROOM_LAMPS);
  for (let i = 0; i < ROOM_LAMPS; i++) {
    const e = lamps[i];
    if (!e) { roomLampC[i].set(0, 0, 0, 0); continue; }
    const { lamp, w: p } = e;
    roomLampP[i].set(p.x, p.y, p.z, lamp.beam);
    roomLampC[i].set(lamp.color[0] * lamp.power * k, lamp.color[1] * lamp.power * k, lamp.color[2] * lamp.power * k, 0);
  }
  const a = night ? l.spec.ambientNight : l.spec.ambientDay;
  roomFrame.set(frame!.ox, frame!.oz, frame!.ax, frame!.az);
  roomSize.set(l.spec.width, l.spec.depth, frame!.floorY, l.spec.height);
  roomFront.set(l.spec.front, night ? 3.0 : 1.7, 0, 0);
  roomAmbient.set(a[0], a[1], a[2], l.spec.leak);
}

/** Forget a room that is being disposed (its materials are the room's own copies: the caller frees them). */
export function releaseWalkinLight(root: THREE.Object3D) {
  const i = live.findIndex((x) => x.root === root);
  if (i >= 0) live.splice(i, 1);
}

export function applyWalkinLight(root: THREE.Object3D, frame: InteriorFrame, spec: WalkinLightSpec) {
  root.updateMatrixWorld(true);
  const pad = <T>(a: T[], n: number, z: () => T) => Array.from({ length: n }, (_, i) => a[i] ?? z());
  const U: Record<string, THREE.IUniform> = {
    uWlInv: { value: new THREE.Matrix4().copy(root.matrixWorld).invert() },
    uWlRot: { value: new THREE.Matrix3().setFromMatrix4(root.matrixWorld) },
    uWlLampP: { value: pad(spec.lamps.map((l) => new THREE.Vector4(l.x, l.y, l.z, l.beam)), MAX_LAMPS, () => new THREE.Vector4(0, -100, 0, 0)) },
    uWlLampC: { value: pad([], MAX_LAMPS, () => new THREE.Vector3()) },
    uWlOpenP: { value: pad(spec.openings.map((o) => new THREE.Vector3(o.x, o.y, o.z)), MAX_OPEN, () => new THREE.Vector3()) },
    uWlOpenD: { value: pad(spec.openings.map((o) => new THREE.Vector3(...o.dir).normalize()), MAX_OPEN, () => new THREE.Vector3(0, -1, 0)) },
    uWlOpenG: { value: pad(spec.openings.map((o) => (o.gap ? new THREE.Vector3(o.gap.z0, o.gap.z1, o.gap.y) : new THREE.Vector3(0, 0, -1))), MAX_OPEN, () => new THREE.Vector3(0, 0, -1)) },
    uWlOpenC: { value: pad([], MAX_OPEN, () => new THREE.Vector3()) },
    uWlRect: { value: pad(spec.tables.rects.map((r) => new THREE.Vector4(r.x, r.z, r.hx, r.hz)), MAX_RECT, () => new THREE.Vector4(0, 0, 0, 0)) },
    uWlRectY: { value: pad(spec.tables.rects.map((r) => r.y), MAX_RECT, () => -1) },
    uWlDim: { value: new THREE.Vector3(spec.width, spec.height, spec.depth) },
    uWlBlob: { value: pad(spec.blobs.map((b) => new THREE.Vector4(b[0], b[1], b[2], b[3])), MAX_BLOB, () => new THREE.Vector4(0, 0, 1, 0)) },
    uWlDay: { value: new THREE.Vector4() },
    uWlSkyY: { value: spec.skyAbove || 1e6 },
    uWlFront: { value: spec.front },
  };
  const l: Live = { root, spec, U, frame };
  live.push(l);
  if (!poll && typeof window !== 'undefined') {
    poll = window.setInterval(() => {
      const tod = (window as unknown as { __zb?: { timeOfDay?: string } }).__zb?.timeOfDay ?? 'day';
      if (tod === lastTod) return;
      lastTod = tod;
      for (const x of live) setState(x, tod === 'night');
      if (roomSize.x > 0) {
        const cur = live.find((x) => x.frame.ox === roomFrame.x && x.frame.oz === roomFrame.y);
        if (cur) useWalkinAmbient(cur.frame);
      }
    }, 300);
  }
  lastTod = (window as unknown as { __zb?: { timeOfDay?: string } }).__zb?.timeOfDay ?? 'day';
  setState(l, lastTod === 'night');
  (window as unknown as { __walkinLight: unknown }).__walkinLight = { live, setState, roomAmbient, roomSize };

  const nL = Math.min(spec.lamps.length, MAX_LAMPS), nO = Math.min(spec.openings.length, MAX_OPEN), nR = Math.min(spec.tables.rects.length, MAX_RECT), nB = Math.min(spec.blobs.length, MAX_BLOB);
  // The room gets its own copies of its materials: plain ones are shared between walk-in rooms, and these
  // must also leave out the shop-room light field (shopRooms/roomLight.ts paints a stand-in room over this
  // footprint, which lit the floor evenly from nowhere and hid every shadow on it).
  const copies = new Map<THREE.Material, THREE.Material>();
  const own = (m: THREE.Material) => {
    let c = copies.get(m);
    if (!c) {
      c = m.clone();
      c.defines = { ...(c.defines ?? {}), ZB_NO_ROOMLIGHT: '' };
      copies.set(m, c);
    }
    return c;
  };
  const seen = new Set<THREE.Material>();
  root.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh) return;
    mesh.material = Array.isArray(mesh.material) ? mesh.material.map((m) => ((m as THREE.MeshStandardMaterial).isMeshStandardMaterial ? own(m) : m)) : (mesh.material as THREE.MeshStandardMaterial).isMeshStandardMaterial ? own(mesh.material) : mesh.material;
    for (const m of Array.isArray(mesh.material) ? mesh.material : [mesh.material]) {
      if (!m || seen.has(m) || !(m as THREE.MeshStandardMaterial).isMeshStandardMaterial) continue;
      seen.add(m);
      patchMaterial(m, U, nL, nO, nR, nB);
    }
  });
}

function patchMaterial(m: THREE.Material, U: Record<string, THREE.IUniform>, nL: number, nO: number, nR: number, nB: number) {
      const prev = m.onBeforeCompile;
      const prevKey = m.customProgramCacheKey;
      m.onBeforeCompile = (sh, r) => {
        prev.call(m, sh, r);
        Object.assign(sh.uniforms, U);
        sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWlW;').replace(
          '#include <project_vertex>',
          `#include <project_vertex>
{
  vec4 ww = vec4(transformed, 1.0);
  #ifdef USE_INSTANCING
  ww = instanceMatrix * ww;
  #endif
  vWlW = (modelMatrix * ww).xyz;
}`
        );
        sh.fragmentShader = sh.fragmentShader
          .replace(
            '#include <common>',
            `#include <common>
varying vec3 vWlW;
uniform mat4 uWlInv; uniform mat3 uWlRot; uniform vec3 uWlDim;
uniform vec4 uWlLampP[${MAX_LAMPS}]; uniform vec3 uWlLampC[${MAX_LAMPS}];
uniform vec3 uWlOpenP[${MAX_OPEN}]; uniform vec3 uWlOpenD[${MAX_OPEN}]; uniform vec3 uWlOpenG[${MAX_OPEN}]; uniform vec3 uWlOpenC[${MAX_OPEN}];
uniform vec4 uWlRect[${MAX_RECT}]; uniform float uWlRectY[${MAX_RECT}];
uniform vec4 uWlBlob[${MAX_BLOB}]; uniform vec4 uWlDay; uniform float uWlSkyY; uniform float uWlFront;`
          )
          .replace(
            '#include <lights_fragment_end>',
            `{
  vec3 wp = (uWlInv * vec4(vWlW, 1.0)).xyz;
  if (wp.x > -0.3 && wp.x < uWlDim.x + 0.3 && wp.z > -3.5 && wp.z < uWlDim.z + 0.3 && wp.y < uWlDim.y + 4.0) {
    // surface normal and view direction in room space
    vec3 wn = normalize(transpose(uWlRot) * (transpose(mat3(viewMatrix)) * geometryNormal));
    vec3 wv = normalize(transpose(uWlRot) * (transpose(mat3(viewMatrix)) * geometryViewDir));
    // Indoors the sun and the scene's other lamps have no way in except the openings counted below
    // (the shadow map does not always hold the roof over a room this deep).
    float inRoom = smoothstep(uWlFront - 0.2, uWlFront + 0.5, wp.z);
    reflectedLight.directDiffuse *= 1.0 - inRoom;
    reflectedLight.directSpecular *= 1.0 - inRoom;
    float vert = 1.0 - abs(wn.y);
#ifndef ZB_WL_PLAIN
    // paint and laminate are never one flat value: faint roller mottling, a scuffed band at the skirting,
    // and a little variation in sheen (no texture: value noise in room space)
    float mott = zbNoise(wp.xz * 1.7 + wp.y * 2.3) * 0.6 + zbNoise(wp.xz * 9.0 + wp.yy * 11.0) * 0.4;
    material.diffuseColor *= (0.94 + 0.09 * mott) * (1.0 - 0.1 * vert * (1.0 - smoothstep(0.0, 0.28, wp.y)) * (0.5 + zbNoise(wp.xz * 6.0)));
    material.roughness = clamp(material.roughness * (0.82 + 0.36 * zbNoise(wp.xz * 3.1 + wp.y * 2.0)), 0.06, 1.0);
#endif
    if (wp.y > uWlSkyY) totalEmissiveRadiance *= uWlDay.w;
    float shin = clamp(2.0 / max(material.roughness * material.roughness * material.roughness * material.roughness, 0.0004) - 2.0, 1.0, 4000.0);
    float specK = (shin + 8.0) * 0.0398 * 0.25;
    vec3 irr = vec3(0.0), spec = vec3(0.0);
    // shade under table tops and stool seats: with a dozen lamps overhead it is a soft patch straight
    // below the slab, darkest in the middle, gone by the slab's own height
    float under = 1.0;
    for (int i = 0; i < ${nR}; i++) {
      vec4 rc = uWlRect[i];
      float ry = uWlRectY[i];
      if (wp.y < ry - 0.01) {
        float spread = 0.06 + (ry - wp.y) * 0.45;
        vec2 dq = (abs(wp.xz - rc.xy) - rc.zw) / spread;
        float inside = (1.0 - smoothstep(-1.0, 0.6, dq.x)) * (1.0 - smoothstep(-1.0, 0.6, dq.y));
        under *= 1.0 - 0.8 * inside * (1.0 - 0.35 * (ry - wp.y) / max(ry, 0.1));
      }
    }
    // things standing on the floor take the light off it round their feet
    if (wn.y > 0.7 && wp.y < 0.3) {
      for (int i = 0; i < ${nB}; i++) {
        vec4 bl = uWlBlob[i];
        float bd = length(wp.xz - bl.xy) / bl.z;
        // a wide soft patch and a tight dark one right at the feet
        under *= (1.0 - 0.55 * bl.w * pow(max(1.0 - bd, 0.0), 1.5)) * (1.0 - bl.w * (1.0 - smoothstep(0.18, 0.62, bd)));
      }
    }
    for (int i = 0; i < ${nL}; i++) {
      vec3 d = uWlLampP[i].xyz - wp;
      float r2 = max(dot(d, d), 0.04);
      vec3 ld = d * inversesqrt(r2);
      float beam = pow(max(ld.y, 0.0001), uWlLampP[i].w);
      vec3 c = uWlLampC[i] * (beam / r2);
      float ndl = max(dot(wn, ld), 0.0);
      irr += c * ndl;
      spec += c * ndl * specK * pow(max(dot(wn, normalize(ld + wv)), 0.0001), shin);
    }
    for (int i = 0; i < ${nO}; i++) {
      vec3 d = uWlOpenP[i] - wp;
      float r2 = max(dot(d, d), 0.25);
      vec3 ld = d * inversesqrt(r2);
      // an opening is a patch of bright sky: it radiates most along its own direction
      float lobe = max(dot(-ld, uWlOpenD[i]), 0.0);
      float vis = 1.0;
      vec3 g = uWlOpenG[i];
      if (g.z > 0.0 && wp.y < g.z) {
        // through the mouth of the light well: where does the ray to the source cross the ceiling plane?
        float zc = wp.z + d.z * (g.z - wp.y) / max(d.y, 0.05);
        vis = smoothstep(-0.5, 0.4, zc - g.x) * smoothstep(-0.5, 0.4, g.y - zc);
      }
      vec3 c = uWlOpenC[i] * (lobe * vis / (r2 + 2.0));
      float ndl = max(dot(wn, ld), 0.0);
      irr += c * ndl;
      spec += c * ndl * specK * pow(max(dot(wn, normalize(ld + wv)), 0.0001), shin) * 0.5;
    }
    // where the floor meets the side walls, and the wall meets the floor, less of the room is in view
    float edge = min(wp.x - 0.12, uWlDim.x - 0.12 - wp.x);
    float corner = 1.0 - 0.5 * max(wn.y, 0.0) * exp(-max(edge, 0.0) / 0.3)
      - vert * (0.42 * exp(-max(wp.y, 0.0) / 0.25) + 0.28 * exp(-max(uWlDim.y - wp.y, 0.0) / 0.45))
      - 0.3 * exp(-max(uWlDim.z - 0.12 - wp.z, 0.0) / 0.5) * (1.0 - vert * 0.5);
    corner = max(corner, 0.25);
    // bounced light takes the colour of what it left: warm off the timber floor low on the walls and on
    // the ceiling, and more of it round the light well by day
    vec3 tint = mix(vec3(1.14, 0.93, 0.74), vec3(1.0), smoothstep(0.0, 2.0, wp.y) * step(-0.5, wn.y));
    float dz = (wp.z - uWlDay.x) / uWlDay.y;
    zbRoomTint = tint * (1.0 + uWlDay.z * exp(-dz * dz));
    float occ = under * corner;
    reflectedLight.directDiffuse += irr * occ * BRDF_Lambert(material.diffuseColor);
    reflectedLight.directSpecular += spec * occ * material.specularColor;
    // the room's bounced light arrives as indirect light further on (worldAO.ts): shade it the same way
    zbRoomOcc = occ;
    zbRoomOwn = 1.0;
  }
}
#include <lights_fragment_end>`
          );
      };
      m.customProgramCacheKey = () => (prevKey ? prevKey.call(m) : '') + '|walkin' + nL + '.' + nO + '.' + nR + '.' + nB;
      m.needsUpdate = true;
}

/**
 * Light something that was put into a lit room after the room was built (a table setting made on
 * demand): its standard materials are patched in place, with the room's lamps and openings but
 * without the paint mottling. `roomRoot` is the group the room was built into. Returns the room's
 * bounced light now (irradiance), or null if the room is not lit by this module.
 */
export function adoptWalkinLight(obj: THREE.Object3D, roomRoot: THREE.Object3D): [number, number, number] | null {
  const l = live.find((x) => x.root === roomRoot);
  if (!l) return null;
  const s = l.spec;
  const nL = Math.min(s.lamps.length, MAX_LAMPS), nO = Math.min(s.openings.length, MAX_OPEN), nR = Math.min(s.tables.rects.length, MAX_RECT), nB = Math.min(s.blobs.length, MAX_BLOB);
  const seen = new Set<THREE.Material>();
  obj.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh) return;
    for (const m of Array.isArray(mesh.material) ? mesh.material : [mesh.material]) {
      if (!m || seen.has(m) || m.userData.walkin || !(m as THREE.MeshStandardMaterial).isMeshStandardMaterial) continue;
      seen.add(m);
      m.userData.walkin = true;
      m.defines = { ...(m.defines ?? {}), ZB_WL_PLAIN: '' };
      patchMaterial(m, l.U, nL, nO, nR, nB);
    }
  });
  return lastTod === 'night' ? s.ambientNight : s.ambientDay;
}

/**
 * The built rooms' lamps in world space, for the baked-GI tracer (gi/giProbeBake.ts): position, the
 * strength the room shader gives them (irradiance straight below at 1 m, so a light of that many
 * candela) and the beam exponent.
 */
export function walkinLampsWorld(night: boolean) {
  const out: { pos: THREE.Vector3; color: THREE.Color; power: number; beam: number }[] = [];
  for (const l of live) {
    const m = new THREE.Matrix4().copy(l.U.uWlInv.value as THREE.Matrix4).invert();
    const k = night ? 1 : l.spec.lampsDay;
    for (const lamp of l.spec.lamps) {
      out.push({ pos: new THREE.Vector3(lamp.x, lamp.y, lamp.z).applyMatrix4(m), color: new THREE.Color(...lamp.color), power: lamp.power * k, beam: lamp.beam });
    }
  }
  return out;
}

/**
 * Daylight-opening strength per room (1 = as designed). Where a baked GI zone covers a room the
 * probes already carry the sky that comes through its well and door, so the opening term steps aside.
 */
const openScale = new WeakMap<Live, number>();
export function setWalkinOpeningScale(inside: (x: number, z: number) => boolean, k: number) {
  for (const l of live) {
    const m = new THREE.Matrix4().copy(l.U.uWlInv.value as THREE.Matrix4).invert();
    const c = new THREE.Vector3(l.spec.width / 2, 1, l.spec.depth / 2).applyMatrix4(m);
    const s = inside(c.x, c.z) ? k : 1;
    if (openScale.get(l) === s) continue;
    openScale.set(l, s);
    setState(l, lastTod === 'night');
  }
}

/** The room lamps as scene lights of the same strength (spot lights aimed down, cone from the beam). */
export function walkinLampLights(night: boolean, center: THREE.Vector3, radius: number) {
  const out: THREE.Object3D[] = [];
  for (const l of walkinLampsWorld(night)) {
    if (l.pos.distanceTo(center) > radius) continue;
    const s = new THREE.SpotLight(l.color, l.power, 0, l.beam > 0 ? Math.min(1.45, Math.acos(Math.pow(0.1, 1 / l.beam))) : 1.5, 1, 2);
    s.position.copy(l.pos);
    s.target.position.set(l.pos.x, l.pos.y - 1, l.pos.z);
    out.push(s, s.target);
  }
  return out;
}

/**
 * The room shader scales the light-well glazing's glow (surfaces above spec.skyAbove) by the time of
 * day (0.7 by day, 0.02 at night); a path tracer reads the raw emissive. Apply the same factor to those
 * materials while `fn` runs (the GI bake and photo mode gather), then put them back.
 */
export async function withWalkinSkyGlow<T>(night: boolean, fn: () => Promise<T> | T): Promise<T> {
  const saved = new Map<THREE.MeshStandardMaterial, number>();
  const k = night ? 0.02 : 0.7;
  const box = new THREE.Box3();
  for (const l of live) {
    if (!l.spec.skyAbove) continue;
    l.root.updateMatrixWorld(true);
    const inv = new THREE.Matrix4().copy(l.U.uWlInv.value as THREE.Matrix4);
    l.root.traverse((o) => {
      const m = o as THREE.Mesh;
      const mat = m.material as THREE.MeshStandardMaterial;
      if (!m.isMesh || !mat || Array.isArray(mat) || !(mat.emissiveIntensity > 0) || saved.has(mat)) return;
      if (!m.geometry.boundingBox) m.geometry.computeBoundingBox();
      box.copy(m.geometry.boundingBox!).applyMatrix4(m.matrixWorld).applyMatrix4(inv);
      if (box.min.y < l.spec.skyAbove) return;
      saved.set(mat, mat.emissiveIntensity);
      mat.emissiveIntensity *= k;
    });
  }
  try {
    return await fn();
  } finally {
    saved.forEach((v, mat) => (mat.emissiveIntensity = v));
  }
}

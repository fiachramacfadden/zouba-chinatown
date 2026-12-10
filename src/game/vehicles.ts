// Parked vehicles for the street dressing (kerbside bays, loading bays, motorcycle lots), and the
// Singapore traffic mix they share. Street View survey (121 frames, 209 vehicles; see the vehicle
// notes): private cars are white 31%, black 25%, grey 15%, silver 12%, red 10%, blue 4%; vans are
// mostly Hiaces; small lorries are Dyna / Canter / Cabstar drop-sides (aluminium or painted
// sides, sometimes a pipe rack, a cage over crates or a canvas cover) or white box bodies;
// working scooters carry top boxes.
//
// buildParkedFleet() draws whole streets of parked vehicles instanced: per car body style one
// coarse far mesh (every car, also the shadow caster) and four detailed meshes (body, glass,
// trim + wheels, plates) holding just the cars near the camera, so the draw-call count does not
// grow with the number of cars. createParkedVehicle() returns a single self-LODed group, for
// one-off vehicles.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { farWheelGeometry, getBodyMaterial, getFleetBodyMaterial, getStyle, glassMaterial, paletteMaterial, SPECS, STYLE_CFG, wheelGeometry } from './carModels';
import { buildLorry, lorryFarGeometry, LORRY_HALF_LEN, type LorryBody, type LorryCargo } from './lorry';
import { buildMotorcycle, motorcycleGeometry, MOTORCYCLE_HALF_LEN, MOTORCYCLE_HALF_WID, PARKED_LEAN } from './motorcycle';
import { buildSedan, drawPlate, plateGeometry, sgPlate, type CarStyle } from './sedan';
import { COACH_HALF_LEN, COACH_HALF_WID, COACH_LIVERIES, coachDetailGeometry, coachGeometry, coachMaterial, coachPlateGeometry } from './coach';

export type ParkedKind = CarStyle | 'lorry' | 'motorcycle' | 'coach';

/** Surveyed private-car colours (paint hex, weight). */
export const SG_CAR_COLOURS: [string, number][] = [
  ['#f2f3f4', 0.31], // white
  ['#17181b', 0.25], // black
  ['#5b6066', 0.15], // grey
  ['#b9bdc2', 0.12], // silver
  ['#8e1b1b', 0.1], // red
  ['#1f2f4f', 0.04], // dark blue
  ['#6b5a45', 0.03], // bronze / other
];
export const SG_SCOOTER_COLOURS: [string, number][] = [
  ['#17181b', 0.35],
  ['#f2f3f4', 0.25],
  ['#9aa0a6', 0.15],
  ['#a3121c', 0.13],
  ['#1f4f9e', 0.12],
];

export function pickWeighted<T>(list: [T, number][], h: number): T {
  const total = list.reduce((s, [, w]) => s + w, 0);
  let acc = 0;
  for (const [v, w] of list) {
    acc += w / total;
    if (h < acc) return v;
  }
  return list[list.length - 1][0];
}

export interface ParkedVehicleOptions {
  /** Registration; a plausible one is made from `seed` if omitted. */
  plate?: string;
  seed?: number;
  /** Lorries: tray colour or closed box, and cargo. */
  lorryBody?: LorryBody;
  cargo?: LorryCargo;
  /** Motorcycles: top box (default true). */
  topBox?: boolean;
  /** Detailed-model distance (m). */
  nearDist?: number;
}

export interface ParkedVehicle {
  group: THREE.Group;
  kind: ParkedKind;
  /** Footprint half-extents (m) along the vehicle (z) and across it (x), for colliders. */
  halfLen: number;
  halfWid: number;
}

const HALF: Record<CarStyle, [number, number]> = {
  sedan: [2.35, 0.92],
  premium: [2.35, 0.94],
  prius: [2.27, 0.9],
  suv: [2.25, 0.93],
  hatch: [2.15, 0.9],
  mpv: [2.47, 0.94],
  van: [2.35, 0.86],
};

/**
 * A parked vehicle, nose along local +z, standing on y = 0: `kind` is any car body ('sedan',
 * 'premium', 'prius', 'suv', 'hatch', 'mpv', 'van'), 'lorry' or 'motorcycle' (leaning on its
 * stand). `colour` is the paint (cab colour for lorries).
 */
export function createParkedVehicle(kind: ParkedKind, colour: string, o: ParkedVehicleOptions = {}): ParkedVehicle {
  const seed = o.seed ?? Math.floor(Math.random() * 1e6);
  if (kind === 'motorcycle') {
    const m = buildMotorcycle(colour, { topBox: o.topBox ?? true, parked: true });
    m.group.name = 'parkedMotorcycle';
    return { group: m.group, kind, halfLen: MOTORCYCLE_HALF_LEN, halfWid: MOTORCYCLE_HALF_WID };
  }
  if (kind === 'coach') {
    const group = new THREE.Group();
    const f = buildParkedFleet(group as unknown as THREE.Scene, [{ kind, colour, x: 0, y: 0, z: 0, yaw: 0, seed }], { nearIn: o.nearDist });
    // a group gets no scene hook: drive the near detail from the coach body's own render callback
    // (positions are fleet-local, so compare against the camera in group space)
    const wp = new THREE.Vector3();
    const cam = new THREE.PerspectiveCamera();
    (f.objects[0] as THREE.Mesh).onBeforeRender = (_r, _s, camera) => {
      if (!(camera as THREE.PerspectiveCamera).isPerspectiveCamera) return;
      cam.position.copy(group.worldToLocal(wp.copy(camera.position)));
      f.update(cam);
    };
    group.name = 'parkedCoach';
    return { group, kind, halfLen: COACH_HALF_LEN, halfWid: COACH_HALF_WID };
  }
  const plate = o.plate ?? sgPlate(seed, kind === 'lorry' ? (['GBA', 'GBB', 'XD', 'YN'] as const)[seed % 4] : undefined);
  const parts = buildSedan({ style: kind, livery: 'private', color: colour, plate, plateStyle: 'black', lorryBody: o.lorryBody, cargo: o.cargo });
  const near2 = (o.nearDist ?? 14) ** 2;
  // Self-managed LOD, checked from the far body's render callback (it is drawn every frame,
  // either as the body or as the shadow caster). Only the view camera counts.
  let level = -1;
  const far0 = parts.far[0];
  const wp = new THREE.Vector3();
  far0.onBeforeRender = (_r, _s, camera) => {
    if (!(camera as THREE.PerspectiveCamera).isPerspectiveCamera) return;
    parts.group.getWorldPosition(wp);
    const d2 = wp.distanceToSquared(camera.position);
    const l = d2 < near2 ? 0 : 1;
    if (l === level) return;
    level = l;
    for (const m of parts.near) m.visible = l === 0;
    for (const m of parts.far) m.visible = l === 1;
  };
  for (const m of parts.near) m.visible = false;
  for (const m of parts.far) m.visible = true;
  parts.group.name = kind === 'lorry' ? 'parkedLorry' : 'parkedCar';
  const [hl, hw] = kind === 'lorry' ? [LORRY_HALF_LEN, 1.0] : HALF[kind];
  return { group: parts.group, kind, halfLen: hl, halfWid: hw };
}

/**
 * Far-LOD pieces of a parked vehicle (geometry in vehicle space + material), for drawing long
 * rows as InstancedMeshes. Same kinds and colours as createParkedVehicle.
 */
export function parkedFarParts(kind: ParkedKind, colour: string, o: { lorryBody?: LorryBody; cargo?: LorryCargo; topBox?: boolean } = {}): { geometry: THREE.BufferGeometry; material: THREE.Material; matrix?: THREE.Matrix4 }[] {
  if (kind === 'motorcycle') {
    const m = new THREE.Matrix4().makeRotationZ(-0.13);
    return [{ geometry: motorcycleGeometry(colour, o.topBox ?? true), material: paletteMaterial(), matrix: m }];
  }
  if (kind === 'lorry') return lorryFarGeometry(colour, o.lorryBody ?? 'aluminium', o.cargo ?? 'none');
  if (kind === 'coach') return []; // coaches need their per-instance livery: use buildParkedFleet
  return [{ geometry: getStyle(kind).far, material: getBodyMaterial(kind, 'private', colour) }];
}

// ------------------------------------------------------------------ instanced parked fleet

export interface ParkedSpot {
  kind: ParkedKind;
  colour: string;
  x: number;
  y: number;
  z: number;
  /** heading: the way the nose points (local +z) */
  yaw: number;
  /** picks the registration */
  seed?: number;
  lorryBody?: LorryBody;
  cargo?: LorryCargo;
  topBox?: boolean;
  /** Taken by the player (a real vehicle stands in for it): no longer drawn here. */
  gone?: boolean;
}

const PLATE_ROWS = 32;
let plateAtlasMat: THREE.MeshStandardMaterial | null = null;
/** 32 registrations in one texture; each instance picks its row (zbRow). */
function plateAtlasMaterial() {
  if (plateAtlasMat) return plateAtlasMat;
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 64 * PLATE_ROWS;
  const ctx = c.getContext('2d')!;
  for (let r = 0; r < PLATE_ROWS; r++) drawPlate(ctx, r * 64, plateFor(r));
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  const m = new THREE.MeshStandardMaterial({ map: t, roughness: 0.35, metalness: 0.1 });
  m.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader
      .replace('void main() {', 'attribute float zbRow;\nvoid main() {')
      .replace('#include <uv_vertex>', `#include <uv_vertex>\n vMapUv.y = 1.0 - ( zbRow + 1.0 ) / ${PLATE_ROWS}.0 + vMapUv.y / ${PLATE_ROWS}.0;`);
  };
  m.customProgramCacheKey = () => 'zbPlateAtlas';
  return (plateAtlasMat = m);
}
// rows 28..31 are private-hire coach plates (PC prefix)
const plateFor = (row: number) => sgPlate(7919 + row * 131, row >= 28 ? 'PC' : undefined);
const COACH_ROW0 = 28;

/** Plate geometry with both plates mapped to a whole atlas row (0..1). */
const atlasPlateGeos = new Map<CarStyle, THREE.BufferGeometry>();
function atlasPlateGeometry(style: CarStyle) {
  let g = atlasPlateGeos.get(style);
  if (g) return g;
  g = plateGeometry(style).clone();
  const uv = g.getAttribute('uv') as THREE.BufferAttribute;
  const pos = g.getAttribute('position') as THREE.BufferAttribute;
  for (let i = 0; i < uv.count; i++) uv.setY(i, pos.getZ(i) > 0 ? (uv.getY(i) - 0.5) * 2 : uv.getY(i) * 2);
  atlasPlateGeos.set(style, g);
  return g;
}

/** Cabin trim, interior and the four wheels as one palette-material geometry. */
const trimWheelGeos = new Map<CarStyle, THREE.BufferGeometry>();
function trimWheelGeometry(style: CarStyle) {
  let g = trimWheelGeos.get(style);
  if (g) return g;
  const keep = (src: THREE.BufferGeometry) => {
    const o = src.index ? src.toNonIndexed() : src.clone();
    for (const k of Object.keys(o.attributes)) if (!['position', 'normal', 'color', 'uv'].includes(k)) o.deleteAttribute(k);
    return o;
  };
  const spec = SPECS[style];
  const wg = wheelGeometry(spec.wheelR, STYLE_CFG[style].wheel, true, STYLE_CFG[style].rim);
  const parts = [keep(getStyle(style).trim), keep(getStyle(style).steer)];
  for (const z of spec.axles) for (const sx of [-1, 1] as const) parts.push(placeWheel(keep(wg), style, sx, z));
  g = mergeGeometries(parts)!;
  trimWheelGeos.set(style, g);
  return g;
}

/** A wheel geometry moved to its place on the car (sx: the side); the left one mirrored, its winding restored so the faces still face out. */
function placeWheel(w: THREE.BufferGeometry, style: CarStyle, sx: -1 | 1, z: number) {
  const spec = SPECS[style];
  w.applyMatrix4(new THREE.Matrix4().makeScale(sx, 1, 1).setPosition(sx * (spec.hwMax[1][1] - 0.12), spec.wheelR, z));
  if (sx < 0) {
    for (const k of Object.keys(w.attributes)) {
      const a = w.getAttribute(k) as THREE.BufferAttribute;
      const arr = a.array as Float32Array, n = a.itemSize;
      for (let i = 0; i < a.count; i += 3) {
        for (let c = 0; c < n; c++) {
          const t = arr[(i + 1) * n + c];
          arr[(i + 1) * n + c] = arr[(i + 2) * n + c];
          arr[(i + 2) * n + c] = t;
        }
      }
    }
  }
  return w;
}

// The far level's wheels: the far body is the bare loft (open arches, the sill a hand above the road), so without
// these a parked car past the near range stood on nothing.
const farWheelGeos = new Map<CarStyle, THREE.BufferGeometry>();
function farFleetWheelGeometry(style: CarStyle) {
  let g = farWheelGeos.get(style);
  if (g) return g;
  const src = farWheelGeometry(SPECS[style].wheelR);
  const parts: THREE.BufferGeometry[] = [];
  for (const z of SPECS[style].axles) for (const sx of [-1, 1] as const) parts.push(placeWheel(src.index ? src.toNonIndexed() : src.clone(), style, sx, z));
  g = mergeGeometries(parts)!;
  farWheelGeos.set(style, g);
  return g;
}
// the palette material, minus the instances whose zbHide is 1 (the near car is drawn there), like the far body
let farWheelMat: THREE.MeshStandardMaterial | null = null;
function farWheelMaterial() {
  if (farWheelMat) return farWheelMat;
  const m = paletteMaterial().clone();
  m.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader
      .replace('void main() {', 'attribute float zbHide;\nvoid main() {')
      .replace('#include <project_vertex>', '#include <project_vertex>\n if ( zbHide > 0.5 ) gl_Position = vec4( 2.0, 2.0, 2.0, 1.0 );');
  };
  m.customProgramCacheKey = () => 'zbFleetFarWheel';
  return (farWheelMat = m);
}

const isCarStyle = (k: ParkedKind): k is CarStyle => k !== 'lorry' && k !== 'motorcycle' && k !== 'coach';

/**
 * Parked vehicles drawn instanced. Cars: per body style, one far mesh with every car (coarse body,
 * casts all the shadows; near cars are dropped from its colour pass) and four detailed meshes
 * holding only the cars within `nearIn` m of the camera, so a style costs at most 5 draw calls
 * however many cars it has. Scooters: one mesh per colour. Lorries: instanced far parts, the
 * full model built on approach. Nothing here collides; callers add colliders.
 */
export function buildParkedFleet(scene: THREE.Scene, spots: ParkedSpot[], o: { nearIn?: number; nearOut?: number } = {}) {
  const nearIn = o.nearIn ?? 14, nearOut = o.nearOut ?? 18;
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0);
  const one = new THREE.Vector3(1, 1, 1), zero = new THREE.Vector3(0, 0, 0), p = new THREE.Vector3(), col = new THREE.Color();
  const matrixOf = (s: ParkedSpot, out: THREE.Matrix4, scale = one) => out.compose(p.set(s.x, s.y, s.z), q.setFromAxisAngle(up, s.yaw), scale);
  const roots: THREE.Object3D[] = [];
  const addIm = (geo: THREE.BufferGeometry, mat: THREE.Material, n: number, name: string, shadow: boolean) => {
    const im = new THREE.InstancedMesh(geo, mat, n);
    im.name = name;
    im.castShadow = shadow;
    im.receiveShadow = true;
    scene.add(im);
    roots.push(im);
    return im;
  };

  type CarBucket = { style: CarStyle; spots: ParkedSpot[]; on: boolean[]; far: THREE.InstancedMesh; hide: THREE.InstancedBufferAttribute; near: THREE.InstancedMesh[]; row: THREE.InstancedBufferAttribute; cull: Cullable; wheelCull: Cullable };
  // The far meshes span whole streets, so three.js cannot cull them; each frame they are compacted
  // to the instances that can show: in the view frustum, or close enough to cast a shadow into it.
  type Cullable = { im: THREE.InstancedMesh; spots: ParkedSpot[]; mats: Float32Array; cols: Float32Array | null; hide: Float32Array | null; slots: Int32Array; n: number; dirty: boolean };
  const cullables: Cullable[] = [];
  const makeCullable = (im: THREE.InstancedMesh, list: ParkedSpot[], hide: Float32Array | null) => {
    const c: Cullable = { im, spots: list, mats: (im.instanceMatrix.array as Float32Array).slice(0, list.length * 16), cols: im.instanceColor ? (im.instanceColor.array as Float32Array).slice(0, list.length * 3) : null, hide, slots: new Int32Array(list.length).fill(-1), n: -1, dirty: true };
    cullables.push(c);
    return c;
  };
  const cars = new Map<CarStyle, CarBucket>();
  type LorryCar = { spot: ParkedSpot; ims: [THREE.InstancedMesh, number][]; group: THREE.Group | null; parts: ReturnType<typeof buildSedan> | null; on: boolean };
  const lorries: LorryCar[] = [];
  const lorryIms = new Map<string, { list: [ParkedSpot, LorryCar][]; parts: ReturnType<typeof lorryFarGeometry> }>();
  const motos = new Map<string, ParkedSpot[]>();
  const coaches: ParkedSpot[] = [];

  for (const s of spots) {
    if (isCarStyle(s.kind)) {
      let b = cars.get(s.kind);
      if (!b) cars.set(s.kind, (b = { style: s.kind, spots: [], on: [] } as unknown as CarBucket));
      b.spots.push(s);
      b.on.push(false);
    } else if (s.kind === 'coach') {
      coaches.push(s);
    } else if (s.kind === 'motorcycle') {
      const key = s.colour + (s.topBox ?? true ? '+box' : '');
      if (!motos.has(key)) motos.set(key, []);
      motos.get(key)!.push(s);
    } else {
      const body = s.lorryBody ?? 'aluminium', cargo = s.cargo ?? 'none';
      const key = `${s.colour}|${body}|${cargo}`;
      if (!lorryIms.has(key)) lorryIms.set(key, { list: [], parts: lorryFarGeometry(s.colour, body, cargo) });
      const lc: LorryCar = { spot: s, ims: [], group: null, parts: null, on: false };
      lorries.push(lc);
      lorryIms.get(key)!.list.push([s, lc]);
    }
  }

  for (const b of cars.values()) {
    const n = b.spots.length;
    const st = getStyle(b.style);
    // far: own geometry wrapper (shared buffers) so the per-instance hide flag stays local
    const fg = new THREE.BufferGeometry();
    fg.setIndex(st.far.index);
    for (const [k, a] of Object.entries(st.far.attributes)) fg.setAttribute(k, a);
    b.hide = new THREE.InstancedBufferAttribute(new Float32Array(n), 1);
    fg.setAttribute('zbHide', b.hide);
    b.far = addIm(fg, getFleetBodyMaterial(b.style, true), n, 'parkedFleetFar', true);
    b.far.frustumCulled = false; // spread along whole streets
    b.spots.forEach((s, i) => {
      b.far.setMatrixAt(i, matrixOf(s, m4));
      b.far.setColorAt(i, col.set(s.colour));
    });
    b.cull = makeCullable(b.far, b.spots, new Float32Array(n));
    // far wheels: same instances, the same hide flags (shared array, own attribute for the compacted order)
    const wsrc = farFleetWheelGeometry(b.style);
    const wgeo = new THREE.BufferGeometry();
    if (wsrc.index) wgeo.setIndex(wsrc.index);
    for (const [k, a] of Object.entries(wsrc.attributes)) wgeo.setAttribute(k, a);
    wgeo.setAttribute('zbHide', new THREE.InstancedBufferAttribute(new Float32Array(n), 1));
    const fw = addIm(wgeo, farWheelMaterial(), n, 'parkedFleetFar', false);
    fw.frustumCulled = false;
    b.spots.forEach((s, i) => fw.setMatrixAt(i, matrixOf(s, m4)));
    b.wheelCull = makeCullable(fw, b.spots, b.cull.hide);
    // near: detailed body, glass, trim + wheels, plates; filled with the cars near the camera
    const pg = atlasPlateGeometry(b.style).clone();
    b.row = new THREE.InstancedBufferAttribute(new Float32Array(n), 1);
    pg.setAttribute('zbRow', b.row);
    b.near = [
      addIm(st.near, getFleetBodyMaterial(b.style, false), n, 'parkedFleetNear', false),
      addIm(st.glass, st.glassMat ?? glassMaterial(), n, 'parkedFleetNear', false),
      addIm(trimWheelGeometry(b.style), paletteMaterial(), n, 'parkedFleetNear', false),
      addIm(pg, plateAtlasMaterial(), n, 'parkedFleetNear', false),
    ];
    b.near[1].renderOrder = 1;
    b.near[0].setColorAt(0, col.set('#ffffff'));
    for (const im of b.near) {
      im.count = 0;
      im.visible = false;
    }
  }

  for (const [, list] of motos) {
    const s0 = list[0];
    const lean = new THREE.Matrix4().makeRotationZ(PARKED_LEAN);
    const im = addIm(motorcycleGeometry(s0.colour, s0.topBox ?? true), paletteMaterial(), list.length, 'parkedFleetMoto', true);
    im.frustumCulled = false;
    list.forEach((s, i) => im.setMatrixAt(i, matrixOf(s, m4).multiply(lean)));
    makeCullable(im, list, null);
  }

  for (const [, { list, parts }] of lorryIms) {
    for (const part of parts) {
      const im = addIm(part.geometry, part.material, list.length, 'parkedFleetLorry', true);
      im.frustumCulled = false;
      list.forEach(([s, lc], i) => {
        im.setMatrixAt(i, matrixOf(s, m4));
        lc.ims.push([im, i]);
      });
    }
  }

  // Coaches (one coach park): every coach in one far mesh (paint + skirt band per instance; three.js
  // culls it as a whole), mirrors / wipers and plates added near the camera.
  let coach: { far: THREE.InstancedMesh; near: THREE.InstancedMesh[]; row: THREE.InstancedBufferAttribute; on: boolean[] } | null = null;
  if (coaches.length) {
    const n = coaches.length;
    const cg = coachGeometry();
    const fg = new THREE.BufferGeometry();
    for (const [k, a] of Object.entries(cg.attributes)) fg.setAttribute(k, a);
    const band = new THREE.InstancedBufferAttribute(new Float32Array(n * 3), 3);
    fg.setAttribute('zbBand', band);
    const far = addIm(fg, coachMaterial(), n, 'parkedFleetCoach', true);
    coaches.forEach((s, i) => {
      const [paint, bandCol] = COACH_LIVERIES[s.colour] ?? COACH_LIVERIES.white;
      far.setMatrixAt(i, matrixOf(s, m4));
      far.setColorAt(i, col.set(paint));
      col.set(bandCol);
      band.setXYZ(i, col.r, col.g, col.b);
    });
    far.computeBoundingSphere();
    const pg = coachPlateGeometry().clone();
    const row = new THREE.InstancedBufferAttribute(new Float32Array(n), 1);
    pg.setAttribute('zbRow', row);
    const near = [addIm(coachDetailGeometry(), paletteMaterial(), n, 'parkedFleetCoach', false), addIm(pg, plateAtlasMaterial(), n, 'parkedFleetCoach', false)];
    for (const im of near) {
      im.count = 0;
      im.visible = false;
    }
    coach = { far, near, row, on: coaches.map(() => false) };
  }

  // LOD pass, a few times a second, from the view camera only (shadow cameras are orthographic)
  let frame = 0;
  const update = (cam: THREE.Camera) => {
    const cx = cam.position.x, cz = cam.position.z;
    for (const b of cars.values()) {
      let n = 0, hideDirty = false;
      b.spots.forEach((s, i) => {
        const d = Math.hypot(s.x - cx, s.z - cz);
        const near = !s.gone && (b.on[i] ? d < nearOut : d < nearIn);
        if (near !== b.on[i]) {
          b.on[i] = near;
          b.cull.hide![i] = near ? 1 : 0;
          hideDirty = true;
        }
        if (!near) return;
        matrixOf(s, m4);
        for (const im of b.near) im.setMatrixAt(n, m4);
        b.near[0].setColorAt(n, col.set(s.colour));
        b.row.setX(n, (s.seed ?? i) % PLATE_ROWS);
        n++;
      });
      if (hideDirty) b.cull.dirty = b.wheelCull.dirty = true;
      for (const im of b.near) {
        im.count = n;
        im.visible = n > 0;
        if (!n) continue;
        im.instanceMatrix.needsUpdate = true;
        im.computeBoundingSphere();
      }
      if (n) {
        b.near[0].instanceColor!.needsUpdate = true;
        b.row.needsUpdate = true;
      }
    }
    if (coach) {
      // a 12 m coach: its detail comes in a little further out than a car's
      let n = 0;
      coaches.forEach((s, i) => {
        const d = Math.hypot(s.x - cx, s.z - cz);
        coach!.on[i] = !s.gone && (coach!.on[i] ? d < nearOut + 8 : d < nearIn + 8);
        if (!coach!.on[i]) return;
        matrixOf(s, m4);
        for (const im of coach!.near) im.setMatrixAt(n, m4);
        coach!.row.setX(n, COACH_ROW0 + ((s.seed ?? i) % (PLATE_ROWS - COACH_ROW0)));
        n++;
      });
      for (const im of coach.near) {
        im.count = n;
        im.visible = n > 0;
        if (!n) continue;
        im.instanceMatrix.needsUpdate = true;
        im.computeBoundingSphere();
      }
      if (n) coach.row.needsUpdate = true;
    }
    for (const lc of lorries) {
      if (lc.spot.gone) continue;
      const d = Math.hypot(lc.spot.x - cx, lc.spot.z - cz);
      const near = lc.on ? d < nearOut : d < nearIn;
      if (near === lc.on) continue;
      lc.on = near;
      if (near && !lc.group) {
        const s = lc.spot;
        const seed = s.seed ?? 1;
        lc.parts = buildSedan({ style: 'lorry', livery: 'private', color: s.colour, plate: sgPlate(seed, (['GBA', 'GBB', 'XD', 'YN'] as const)[seed % 4]), plateStyle: 'black', lorryBody: s.lorryBody, cargo: s.cargo });
        lc.group = lc.parts.group;
        lc.group.name = 'parkedLorry';
        lc.group.position.set(s.x, s.y, s.z);
        lc.group.rotation.y = s.yaw;
        for (const m of lc.parts.far) m.visible = false;
        scene.add(lc.group);
        roots.push(lc.group);
      }
      lc.group!.visible = near;
      for (const [im, i] of lc.ims) {
        im.setMatrixAt(i, matrixOf(lc.spot, m4, near ? zero : one));
        im.instanceMatrix.needsUpdate = true;
      }
    }
  };
  // Keep every car within this range (covers the largest sun shadow box, 66 m half-size, around a
  // camera that trails the player), plus anything whose bounding sphere touches the view frustum.
  const KEEP2 = 120 * 120, R = 3.5;
  const frustum = new THREE.Frustum(), pv = new THREE.Matrix4(), sph = new THREE.Sphere();
  const cull = (cam: THREE.Camera) => {
    pv.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse);
    frustum.setFromProjectionMatrix(pv);
    const cx = cam.matrixWorld.elements[12], cz = cam.matrixWorld.elements[14];
    for (const c of cullables) {
      let n = 0, changed = c.dirty;
      for (let i = 0; i < c.spots.length; i++) {
        const s = c.spots[i];
        const dx = s.x - cx, dz = s.z - cz;
        if (dx * dx + dz * dz > KEEP2) {
          sph.center.set(s.x, s.y + 1, s.z);
          sph.radius = R;
          if (!frustum.intersectsSphere(sph)) continue;
        }
        if (c.slots[n] !== i) {
          c.slots[n] = i;
          changed = true;
        }
        n++;
      }
      if (n !== c.n) changed = true;
      if (!changed) continue;
      c.n = n;
      c.dirty = false;
      const ma = c.im.instanceMatrix.array as Float32Array;
      const ca = c.im.instanceColor?.array as Float32Array | undefined;
      const ha = c.hide ? ((c.im.geometry.getAttribute('zbHide') as THREE.InstancedBufferAttribute).array as Float32Array) : null;
      for (let k = 0; k < n; k++) {
        const i = c.slots[k];
        ma.set(c.mats.subarray(i * 16, i * 16 + 16), k * 16);
        if (ca && c.cols) ca.set(c.cols.subarray(i * 3, i * 3 + 3), k * 3);
        if (ha) ha[k] = c.hide![i];
      }
      c.im.count = n;
      c.im.instanceMatrix.needsUpdate = true;
      if (c.im.instanceColor) c.im.instanceColor.needsUpdate = true;
      if (ha) (c.im.geometry.getAttribute('zbHide') as THREE.InstancedBufferAttribute).needsUpdate = true;
    }
  };
  // Runs before three.js gathers the render list, so the new instance data is uploaded this frame.
  const prevSceneHook = scene.onBeforeRender;
  scene.onBeforeRender = function (r, s, camera, ...rest) {
    prevSceneHook.call(this, r, s, camera, ...rest);
    if (!(camera as THREE.PerspectiveCamera).isPerspectiveCamera) return;
    if (frame++ % 10 === 0) update(camera);
    cull(camera);
  };
  /** Take one parked vehicle out of the instanced draw (the player has taken it; a real one replaces it). */
  const zeroM = new THREE.Matrix4().makeScale(0, 0, 0);
  const hide = (s: ParkedSpot) => {
    if (s.gone) return;
    s.gone = true;
    for (const c of cullables) {
      const i = c.spots.indexOf(s);
      if (i < 0) continue;
      c.mats.fill(0, i * 16, i * 16 + 16);
      c.dirty = true;
    }
    const lc = lorries.find((l) => l.spot === s);
    if (lc) {
      for (const [im, i] of lc.ims) {
        im.setMatrixAt(i, zeroM);
        im.instanceMatrix.needsUpdate = true;
      }
      if (lc.group) lc.group.visible = false;
    }
    const ci = coaches.indexOf(s);
    if (coach && ci >= 0) {
      coach.far.setMatrixAt(ci, zeroM);
      coach.far.instanceMatrix.needsUpdate = true;
    }
    frame = 0; // refresh the near detail on the next frame
  };
  return { objects: roots, update, hide };
}

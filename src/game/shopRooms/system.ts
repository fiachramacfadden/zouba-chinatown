// Real shop rooms behind the shophouse shopfronts.
//
// shophouses.ts reports every open or glazed shopfront (openings.ts). Each one whose trade has a room
// generator becomes a real room, shown by distance:
//   full   walls, furniture, small props, people, turning fans        (close)
//   main   the same without the small props                           (a little further)
//   flat   one vertex-coloured mesh of the room, lit panels kept      (mid distance)
//   far    a card in the opening: the room's own walls, dado, floor   (beyond; and any room not built yet)
//          and tube-lit ceiling drawn as a box in parallax
// Rooms are built one at a time, nearest first, and the farthest are released again. The people in a room
// are ordinary Rocketbox people made on demand by the engine (RoomPeopleApi) up to a per-tier cap, the
// person behind the counter first. Light comes from the room light field (roomLight.ts).
import * as THREE from 'three';
import { FACADE_NIGHT } from '../facadeKit';
import { onShopOpening, shopfrontRecords, shopOpenings, supportShopFronts, type ShopOpening } from './openings';
import { RoomBuilder, disposeRoomMeshes, type RoomMeshes } from './rb';
import { paintRoomLight, setRoomLightStrength, type RoomLightPatch } from './roomLight';
import { roomDecals } from './roomTex';
import { material } from '../../interiors/kit';
import { KM, kopiPotGeo } from './kopiProps';
import { RoomPoser, type PoseAct } from './roomPose';
import { kopiCupGeo, cupHandleGeo, saucerGeo, mergeAll } from '../hawker/propGeo';
import { kopitiamRoom } from './kopitiam';
import { shelfShopRoom } from './shelfShop';
import { diningRoom } from './diningRoom';
import { counterShopRoom } from './counterShop';
import type { PersonSlot, RoomContent, RoomDims, RoomKind, RoomPeopleApi, RoomPersonHandle, SlotAct } from './types';

export type RoomTier = 'low' | 'medium' | 'high';

/** Distances (m from the camera to the opening) and caps per graphics tier. */
export const ROOM_LOD: Record<RoomTier, { detail: number; main: number; flat: number; people: number; maxPeople: number; perRoom: number; keep: number; lightPx: number }> = {
  low: { detail: 7, main: 11, flat: 40, people: 16, maxPeople: 8, perRoom: 4, keep: 8, lightPx: 1024 },
  medium: { detail: 14, main: 24, flat: 65, people: 32, maxPeople: 24, perRoom: 9, keep: 16, lightPx: 2048 },
  high: { detail: 22, main: 36, flat: 100, people: 45, maxPeople: 40, perRoom: 12, keep: 30, lightPx: 2048 },
};
const HYST = 2;
/** Light of a room that has not been built yet (the field is painted before any room is). */
const DEFAULT_LIGHT = { color: '#ffecc8', power: 0.9 };
/**
 * Strength of the room light field (irradiance at power 1). The sun puts about 4.4 on open paving
 * (DAY_SUN 4.0 plus sky); a tube-lit shop seen from the street reads at roughly half of that.
 */
const LIGHT_GAIN = 5.4;
/** Night: the room light as a share of its day strength (see applyLightLevels), and the lit panels and tubes. */
const NIGHT_ROOM = 0.5;
const NIGHT_LIT = 0.5;
/** The spill outside an opening by day, as a share of the room's strength, and how far it reaches (m). */
const SPILL_DAY = 0.3;
const SPILL_REACH = 4.2;

const KINDS: RoomKind[] = [kopitiamRoom, shelfShopRoom, diningRoom, counterShopRoom];
const kindOf = new Map<string, RoomKind>();
for (const k of KINDS) for (const f of k.fronts) kindOf.set(f, k);
// ?roomas=restaurant:kopitiam builds one front kind with another kind's generator (tests: a generator that the
// city's current shop mix gives no deep plot can be looked at on real deep plots)
if (typeof location !== 'undefined') {
  const m = /[?&]roomas=([a-z]+)(?::|%3A|-)([a-z]+)/i.exec(location.search);
  if (m && kindOf.has(m[2])) kindOf.set(m[1], kindOf.get(m[2])!);
}
supportShopFronts([...kindOf.keys()]);

type State = 'far' | 'flat' | 'main' | 'full';

interface Room {
  o: ShopOpening;
  kind: RoomKind;
  dims: RoomDims;
  /** world XZ of room-local (0, 0), along-front axis and outward normal */
  ox: number;
  oz: number;
  ax: number;
  az: number;
  /** midpoint of the opening (distance is measured to it) */
  mx: number;
  mz: number;
  floorY: number;
  state: State;
  group: THREE.Group | null;
  meshes: RoomMeshes | null;
  content: RoomContent | null;
  fans: THREE.Mesh[];
  glass: THREE.Mesh | null;
  people: { slot: PersonSlot; h: RoomPersonHandle }[];
  wantPeople: boolean;
  d: number;
  buildMs: number;
  /** the longest slice of its build and how many frames it took */
  buildWorst?: number;
  buildSlices?: number;
  /** its generator threw: left as a far card */
  failed?: boolean;
  peopleFailed?: boolean;
}

function seeded(seed: number) {
  let s = (Math.floor(Math.abs(seed) * 7919) + 17) >>> 0 || 1;
  return () => {
    s ^= s << 13;
    s >>>= 0;
    s ^= s >> 17;
    s ^= s << 5;
    s >>>= 0;
    return s / 4294967296;
  };
}

// ------------------------------------------------------------------ far cards

/**
 * The room seen from beyond the real range: a quad in the opening that draws the room's own box (its wall
 * paint, tiled dado, floor colour and tube-lit ceiling) in parallax. No furniture and no people: it is
 * never shown closer than the flat layer's range, where neither can be told apart.
 * Geometry: uv = metres from the opening's lower-left, color = wall paint, aRoom = (width, height, depth, id),
 * aRoom2 = (floor rgb, dado height), aRoom3 = (shelf stock rgb, shelf height; 0 = bare walls). A card whose
 * state texel is set is collapsed in the vertex shader.
 */
function farCardMaterial(state: THREE.DataTexture, glass: boolean): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial({ color: glass ? '#050607' : '#000000', roughness: glass ? 0.04 : 1, metalness: 0, vertexColors: true });
  m.envMapIntensity = glass ? 1.4 : 0;
  m.onBeforeCompile = (sh) => {
    sh.uniforms.srState = { value: state };
    sh.uniforms.srStateW = { value: state.image.width };
    sh.uniforms.srNight = FACADE_NIGHT;
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec4 aRoom;\nattribute vec4 aRoom2;\nattribute vec4 aRoom3;\nuniform sampler2D srState;\nuniform float srStateW;\nvarying vec3 vSrW;\nvarying vec3 vSrN;\nvarying vec2 vSrUv;\nvarying vec3 vSrWall;\nvarying vec4 vSrRoom;\nvarying vec4 vSrRoom2;\nvarying vec4 vSrRoom3;')
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
vSrW = (modelMatrix * vec4(transformed, 1.0)).xyz;
vSrN = normalize(mat3(modelMatrix) * objectNormal);
vSrUv = uv;
vSrWall = color;
vSrRoom = aRoom;
vSrRoom2 = aRoom2;
vSrRoom3 = aRoom3;`,
      )
      .replace(
        '#include <project_vertex>',
        `#include <project_vertex>
if (texture2D(srState, vec2((aRoom.w + 0.5) / srStateW, 0.5)).r > 0.5) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);`,
      );
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vSrW;\nvarying vec3 vSrN;\nvarying vec2 vSrUv;\nvarying vec3 vSrWall;\nvarying vec4 vSrRoom;\nvarying vec4 vSrRoom2;\nvarying vec4 vSrRoom3;\nuniform float srNight;')
      .replace('#include <color_fragment>', `#include <color_fragment>\n diffuseColor.rgb = vec3(${glass ? '0.02' : '0.0'});`)
      .replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
{
  vec3 N = normalize(vSrN);
  vec3 R = normalize(vec3(N.z, 0.0, -N.x));
  vec3 V = normalize(vSrW - cameraPosition);
  vec3 d = vec3(dot(V, R), V.y, dot(V, -N));
  d.z = max(d.z, 0.02);
  vec3 p = vec3(vSrUv, 0.0);
  float D = vSrRoom.z;
  float x0 = -0.12, x1 = vSrRoom.x + 0.12, y0 = 0.0, y1 = vSrRoom.y + 0.55;
  float tx = d.x > 0.0 ? (x1 - p.x) / d.x : (x0 - p.x) / min(d.x, -1e-4);
  float ty = d.y > 0.0 ? (y1 - p.y) / d.y : (y0 - p.y) / min(d.y, -1e-4);
  float tz = D / d.z;
  float t = min(min(tx, ty), tz);
  vec3 h = p + d * t;
  vec3 col;
  float up = 1.0;
  if (t == ty) {
    if (d.y < 0.0) { col = vSrRoom2.rgb; up = 1.0; }
    else {
      // ceiling: white, with the bare tubes running down the room
      col = vec3(0.86, 0.85, 0.8);
      up = 0.72;
      float tubeZ = fract(h.z / 2.3 - 0.52);
      if (abs(h.x - (x0 + x1) * 0.5) < 0.05 && tubeZ < 0.53) col = vec3(5.0, 5.2, 5.4);
    }
  } else {
    // walls: tiled dado, its glazed band, paint above
    col = h.y < vSrRoom2.a ? vec3(0.9, 0.89, 0.84) : vSrWall;
    if (abs(h.y - vSrRoom2.a) < 0.03) col *= 0.45;
    // stocked shelving down the side walls: the stock's colour, banded by the shelves
    if (t == tx && h.y < vSrRoom3.a) col = vSrRoom3.rgb * (0.62 + 0.38 * step(0.3, fract(h.y / 0.4)));
    up = 0.82;
  }
  // light falls off toward the corners and the back of the room, as in the real one
  float ex = min(abs(h.x - x0), abs(h.x - x1));
  float ey = min(abs(h.y - y0), abs(h.y - y1));
  float corner = 0.72 + 0.28 * smoothstep(0.0, 0.6, min(ex, min(ey, abs(h.z - D) + 0.3)));
  float depthF = 1.0 - 0.18 * clamp(h.z / max(D, 6.0), 0.0, 1.0);
  vec3 lightC = vec3(1.0, 0.953, 0.875);
  totalEmissiveRadiance = col * lightC * (corner * depthF * up * ${(LIGHT_GAIN * 0.9 * 0.3183).toFixed(3)} * 0.52 * (1.0 - ${(1 - NIGHT_ROOM).toFixed(2)} * srNight));
}`,
      );
  };
  m.customProgramCacheKey = () => `shoproomFar_${glass}`;
  m.name = `shoproom:far-${glass ? 'glass' : 'open'}`;
  return m;
}

let paneMat: THREE.MeshPhysicalMaterial | null = null;
/** Shopfront glass in front of a real room. */
function glassPaneMaterial() {
  if (!paneMat) {
    paneMat = new THREE.MeshPhysicalMaterial({ color: '#dfeceb', roughness: 0.03, metalness: 0, transparent: true, opacity: 0.14, depthWrite: false });
    paneMat.envMapIntensity = 1.6;
    paneMat.name = 'shoproom:glass';
  }
  return paneMat;
}

let shellMat: THREE.MeshBasicMaterial | null = null;
/** Draws nothing in the colour pass; only its shadow counts. */
function shellMaterial() {
  if (!shellMat) {
    shellMat = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false, side: THREE.DoubleSide });
    shellMat.name = 'shoproom:shadow-shell';
  }
  return shellMat;
}
/** Ceiling slab, side walls and back wall of a room box, a little outside it (the front stays open). */
function shellGeo(W: number, H: number, D: number): THREE.BufferGeometry {
  const parts = [
    new THREE.BoxGeometry(W + 0.4, 0.1, D + 0.3).translate(W / 2, H + 0.12, D / 2),
    new THREE.BoxGeometry(0.1, H, D + 0.3).translate(-0.12, H / 2, D / 2),
    new THREE.BoxGeometry(0.1, H, D + 0.3).translate(W + 0.12, H / 2, D / 2),
    new THREE.BoxGeometry(W + 0.4, H, 0.1).translate(W / 2, H / 2, D + 0.2),
  ];
  const n = parts.reduce((a, p) => a + p.index!.count, 0);
  const pos = new Float32Array(n * 3);
  let o = 0;
  for (const p of parts) {
    const q = p.toNonIndexed();
    pos.set(q.getAttribute('position').array as Float32Array, o);
    o += q.getAttribute('position').count * 3;
    q.dispose();
    p.dispose();
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.computeBoundingSphere();
  return g;
}

let bladeGeo: THREE.BufferGeometry | null = null;
let bladeMat: THREE.MeshStandardMaterial | null = null;
/** Three-bladed ceiling fan rotor (arms and blades), hub at the origin. */
function fanBlades(): THREE.Mesh {
  if (!bladeGeo) {
    const parts: THREE.BufferGeometry[] = [];
    for (let k = 0; k < 3; k++) {
      const a = (k / 3) * Math.PI * 2;
      const arm = new THREE.BoxGeometry(0.04, 0.008, 0.2).translate(0, 0, 0.19);
      // a real blade: wider at the tip, pitched a few degrees
      const blade = new THREE.BoxGeometry(0.13, 0.006, 0.5, 1, 1, 4);
      const pos = blade.getAttribute('position');
      for (let i = 0; i < pos.count; i++) {
        const t = pos.getZ(i) / 0.5 + 0.5;
        pos.setX(i, pos.getX(i) * (0.78 + 0.34 * t));
      }
      blade.rotateZ(0.14).translate(0, 0, 0.5);
      for (const g of [arm, blade]) {
        g.rotateY(a);
        parts.push(g.toNonIndexed());
      }
    }
    const n = parts.reduce((s, g) => s + g.getAttribute('position').count, 0);
    const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3);
    let o = 0;
    for (const g of parts) {
      pos.set(g.getAttribute('position').array as Float32Array, o * 3);
      nor.set(g.getAttribute('normal').array as Float32Array, o * 3);
      o += g.getAttribute('position').count;
      g.dispose();
    }
    bladeGeo = new THREE.BufferGeometry();
    bladeGeo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    bladeGeo.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
    bladeGeo.computeBoundingSphere();
    bladeMat = new THREE.MeshStandardMaterial({ color: '#e7e1cf', roughness: 0.5, metalness: 0.1 });
    bladeMat.name = 'shoproom:fan';
  }
  const m = new THREE.Mesh(bladeGeo, bladeMat!);
  m.castShadow = false;
  m.receiveShadow = false;
  return m;
}

// ------------------------------------------------------------------ the system

class ShopRoomSystem {
  private root = new THREE.Group();
  private rooms: Room[] = [];
  private known = 0;
  private stableFrames = 0;
  private farMeshes: THREE.Mesh[] = [];
  private state: THREE.DataTexture | null = null;
  private stateDirty = false;
  private api: RoomPeopleApi | null = null;
  private tier: RoomTier = 'medium';
  private frame = 0;
  private time = 0;
  private peopleCount = 0;
  private lastBuildFrame = -100;

  constructor() {
    this.root.name = 'shopRooms';
    onShopOpening(() => {
      this.stableFrames = 0;
    });
  }

  attach(scene: THREE.Scene) {
    if (!this.root.parent) scene.add(this.root);
  }

  setTier(t: RoomTier) {
    this.tier = t;
  }

  setPeopleApi(api: RoomPeopleApi | null) {
    this.api = api;
  }

  /** Room records, the far cards and the light field for the openings reported so far. */
  private sync() {
    const list = shopOpenings();
    // a new city build starts the list again
    if (list.length < this.known) this.clear();
    for (let i = this.known; i < list.length; i++) {
      const o = list[i];
      const kind = kindOf.get(o.front);
      if (!kind) continue;
      const w = Math.hypot(o.p1[0] - o.p0[0], o.p1[1] - o.p0[1]);
      const ax = (o.p1[0] - o.p0[0]) / w, az = (o.p1[1] - o.p0[1]) / w;
      const openH = o.topY - o.floorY;
      const dims: RoomDims = { width: w + o.padL + o.padR, depth: Math.min(kind.maxDepth, o.depth - 0.18), height: openH + 0.55, openX0: o.padL, openX1: o.padL + w, openH };
      this.rooms.push({
        o, kind, dims, ox: o.p0[0] - ax * o.padL, oz: o.p0[1] - az * o.padL, ax, az, mx: (o.p0[0] + o.p1[0]) / 2, mz: (o.p0[1] + o.p1[1]) / 2,
        floorY: o.floorY + 0.003, state: 'far', group: null, meshes: null, content: null, fans: [], glass: null, people: [], wantPeople: false, d: Infinity, buildMs: 0,
      });
    }
    this.known = list.length;
    this.rebuildFar();
    this.paintLight();
  }

  private clear() {
    this.pending = null;
    for (const r of this.rooms) this.release(r);
    this.rooms = [];
    this.known = 0;
    for (const m of this.farMeshes) {
      m.removeFromParent();
      m.geometry.dispose();
    }
    this.farMeshes = [];
  }

  private toWorld(r: Room, x: number, z: number): [number, number] {
    return [r.ox + r.ax * x - r.o.nx * z, r.oz + r.az * x - r.o.nz * z];
  }

  private paintLight() {
    const patches: RoomLightPatch[] = [];
    for (const r of this.rooms) {
      const W = r.dims.width, D = r.dims.depth;
      // the room box (a hand's width past the threshold), and the light that falls out of the opening across the
      // five-foot way and onto the kerb; rooms that are not built yet use their kind's usual light
      const power = r.content?.light.power ?? DEFAULT_LIGHT.power;
      const o = r.o;
      patches.push({
        pts: [this.toWorld(r, 0, -0.15), this.toWorld(r, W, -0.15), this.toWorld(r, W, D + 0.15), this.toWorld(r, 0, D + 0.15)],
        color: r.content?.light.color ?? DEFAULT_LIGHT.color,
        power,
        spill: { a: [o.p0[0], o.p0[1]], b: [o.p1[0], o.p1[1]], n: [o.nx, o.nz], reach: SPILL_REACH, power: power * (o.kind === 'glass' ? 0.5 : 0.62) },
      });
    }
    paintRoomLight(patches, ROOM_LOD[this.tier].lightPx);
    this.applyLightLevels();
  }

  private rebuildFar() {
    for (const m of this.farMeshes) {
      m.removeFromParent();
      m.geometry.dispose();
    }
    this.farMeshes = [];
    const n = this.rooms.length;
    if (!n) return;
    const w = Math.max(64, 2 ** Math.ceil(Math.log2(n)));
    if (!this.state || this.state.image.width < n) {
      this.state?.dispose();
      this.state = new THREE.DataTexture(new Uint8Array(w * 4), w, 1, THREE.RGBAFormat);
      this.state.minFilter = this.state.magFilter = THREE.NearestFilter;
      this.state.generateMipmaps = false;
      this.farMats = null;
    }
    const data = this.state.image.data as Uint8Array;
    this.rooms.forEach((r, i) => (data[i * 4] = r.state === 'far' ? 0 : 255));
    this.state.needsUpdate = true;
    if (!this.farMats) this.farMats = { open: farCardMaterial(this.state, false), glass: farCardMaterial(this.state, true) };
    // one mesh per 160 m cell and kind, so far cards cull with the view
    const cells = new Map<string, { glass: boolean; rooms: number[] }>();
    this.rooms.forEach((r, i) => {
      const key = `${r.o.kind}|${Math.floor(r.mx / 160)}|${Math.floor(r.mz / 160)}`;
      let c = cells.get(key);
      if (!c) cells.set(key, (c = { glass: r.o.kind === 'glass', rooms: [] }));
      c.rooms.push(i);
    });
    const col = new THREE.Color(), fl = new THREE.Color(), side = new THREE.Color();
    for (const c of cells.values()) {
      const k = c.rooms.length;
      const pos = new Float32Array(k * 18), nor = new Float32Array(k * 18), uv = new Float32Array(k * 12), color = new Float32Array(k * 18), a1 = new Float32Array(k * 24), a2 = new Float32Array(k * 24), a3 = new Float32Array(k * 24);
      c.rooms.forEach((ri, q) => {
        const r = this.rooms[ri], o = r.o;
        const far: RoomContent['far'] = r.content?.far ?? r.kind.far(o, seeded(o.seed + o.id * 0.37));
        col.set(far.wall);
        fl.set(far.floor);
        side.set(far.side ?? '#000000');
        const w0 = Math.hypot(o.p1[0] - o.p0[0], o.p1[1] - o.p0[1]);
        const yb = o.kind === 'glass' ? o.floorY + 0.3 : o.floorY, H = o.topY - o.floorY;
        // just behind the shopfront line, so shutter rails and mullions stay in front
        const ix = -o.nx * 0.03, iz = -o.nz * 0.03;
        // The shader's u runs to the viewer's right, (n.z, -n.x): A is the end of the opening on the viewer's left.
        const p0Left = (o.p1[0] - o.p0[0]) * o.nz - (o.p1[1] - o.p0[1]) * o.nx >= 0;
        const pa = p0Left ? o.p0 : o.p1, pb = p0Left ? o.p1 : o.p0;
        const L = [pa[0] + ix, pa[1] + iz], Rr = [pb[0] + ix, pb[1] + iz];
        const v: [number, number, number, number, number][] = [
          [L[0], yb, L[1], 0, yb - o.floorY], [Rr[0], yb, Rr[1], w0, yb - o.floorY], [Rr[0], o.topY, Rr[1], w0, H],
          [L[0], yb, L[1], 0, yb - o.floorY], [Rr[0], o.topY, Rr[1], w0, H], [L[0], o.topY, L[1], 0, H],
        ];
        // wind the quad so it faces the street: the normal of (A, B, B-top) is (B - A) x up = (-e.z, 0, e.x)
        const ex = Rr[0] - L[0], ez = Rr[1] - L[1];
        const facesOut = -ez * o.nx + ex * o.nz >= 0;
        const order = facesOut ? [0, 1, 2, 3, 4, 5] : [0, 2, 1, 3, 5, 4];
        order.forEach((vi, j) => {
          const p = v[vi], b3 = (q * 6 + j) * 3, b2 = (q * 6 + j) * 2, b4 = (q * 6 + j) * 4;
          pos[b3] = p[0]; pos[b3 + 1] = p[1]; pos[b3 + 2] = p[2];
          nor[b3] = o.nx; nor[b3 + 1] = 0; nor[b3 + 2] = o.nz;
          uv[b2] = p[3]; uv[b2 + 1] = p[4];
          color[b3] = col.r; color[b3 + 1] = col.g; color[b3 + 2] = col.b;
          a1[b4] = w0; a1[b4 + 1] = H; a1[b4 + 2] = r.dims.depth; a1[b4 + 3] = ri;
          a2[b4] = fl.r; a2[b4 + 1] = fl.g; a2[b4 + 2] = fl.b; a2[b4 + 3] = far.dadoH;
          a3[b4] = side.r; a3[b4 + 1] = side.g; a3[b4 + 2] = side.b; a3[b4 + 3] = far.sideH ?? 0;
        });
      });
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      g.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
      g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
      g.setAttribute('color', new THREE.BufferAttribute(color, 3));
      g.setAttribute('aRoom', new THREE.BufferAttribute(a1, 4));
      g.setAttribute('aRoom2', new THREE.BufferAttribute(a2, 4));
      g.setAttribute('aRoom3', new THREE.BufferAttribute(a3, 4));
      g.computeBoundingSphere();
      const mesh = new THREE.Mesh(g, c.glass ? this.farMats.glass : this.farMats.open);
      mesh.name = 'shoproom-far';
      mesh.castShadow = false;
      mesh.receiveShadow = false;
      mesh.matrixAutoUpdate = false;
      this.root.add(mesh);
      this.farMeshes.push(mesh);
    }
  }
  private farMats: { open: THREE.MeshStandardMaterial; glass: THREE.MeshStandardMaterial } | null = null;

  private setState(r: Room, s: State) {
    if (r.state === s) return;
    const wasFar = r.state === 'far';
    r.state = s;
    if (r.meshes && r.group) {
      r.group.visible = s !== 'far';
      r.meshes.main.visible = s === 'main' || s === 'full';
      r.meshes.detail.visible = s === 'full';
      r.meshes.flat.visible = s === 'flat';
      for (const f of r.fans) f.visible = s !== 'flat';
    }
    if (wasFar !== (s === 'far') && this.state) {
      (this.state.image.data as Uint8Array)[this.rooms.indexOf(r) * 4] = s === 'far' ? 0 : 255;
      this.stateDirty = true;
    }
  }

  /** The room being built: its generator has run (the pieces are recorded); the merging is spread over frames. */
  private pending: { r: Room; content: RoomContent; it: Generator<void, RoomMeshes>; ms: number; slices: number; worst: number } | null = null;

  /** Start a room: run its generator (records the pieces; quick) and leave the heavy part to buildStep. */
  private beginBuild(r: Room) {
    const t0 = performance.now();
    const dc = roomDecals();
    const b = new RoomBuilder({ width: r.dims.width, depth: r.dims.depth, height: r.dims.height }, dc.atlas);
    const content = r.kind.build(b, r.o, r.dims, seeded(r.o.seed + r.o.id * 0.37));
    const ms = performance.now() - t0;
    this.pending = { r, content, it: b.steps(), ms, slices: 1, worst: ms };
  }

  /** Work on the pending room for at most `budget` ms. True when it has just been finished. */
  private buildStep(budget: number): boolean {
    const p = this.pending;
    if (!p) return false;
    const t0 = performance.now();
    let done: RoomMeshes | null = null;
    for (;;) {
      const n = p.it.next();
      if (n.done) {
        done = n.value;
        break;
      }
      if (performance.now() - t0 >= budget) break;
    }
    const dt = performance.now() - t0;
    p.ms += dt;
    p.slices++;
    p.worst = Math.max(p.worst, dt);
    if (!done) return false;
    this.pending = null;
    const lightChanged = this.finishBuild(p.r, p.content, done);
    p.r.buildMs = p.ms;
    p.r.buildWorst = p.worst;
    p.r.buildSlices = p.slices;
    this.worstSlice = Math.max(this.worstSlice, p.worst);
    if (lightChanged) this.lightDirty = true;
    return true;
  }
  /** the longest single slice of room building so far (ms): the hitch a player could feel */
  worstSlice = 0;

  private finishBuild(r: Room, content: RoomContent, meshes: RoomMeshes) {
    const g = new THREE.Group();
    g.name = `shoproom-${r.o.id}-${r.o.front}`;
    g.position.set(r.ox, r.floorY, r.oz);
    g.rotation.y = Math.atan2(-r.az, r.ax);
    g.add(meshes.main, meshes.detail, meshes.flat);
    for (const f of content.fans) {
      const m = fanBlades();
      m.position.set(f.x, f.y, f.z);
      m.rotation.y = f.x * 3.1 + f.z;
      g.add(m);
      r.fans.push(m);
    }
    if (r.o.kind === 'glass') {
      const w = r.dims.openX1 - r.dims.openX0;
      const pane = new THREE.Mesh(new THREE.PlaneGeometry(w, r.dims.openH - 0.3), glassPaneMaterial());
      pane.position.set((r.dims.openX0 + r.dims.openX1) / 2, 0.3 + (r.dims.openH - 0.3) / 2, 0.012);
      pane.rotation.y = Math.PI;
      pane.renderOrder = 3;
      g.add(pane);
      r.glass = pane;
    }
    // The building over the room is a facade shell that does not always reach the sun's shadow map: without a
    // lid the sun would shine through the upper floors onto the shop's back wall. An unseen slab above the
    // ceiling and behind the walls casts the shadow the real building would.
    const lid = new THREE.Mesh(shellGeo(r.dims.width, r.dims.height, r.dims.depth), shellMaterial());
    lid.castShadow = true;
    lid.receiveShadow = false;
    lid.name = 'shadow-shell';
    g.add(lid);
    g.updateMatrixWorld(true);
    g.traverse((c) => {
      if (!r.fans.includes(c as THREE.Mesh)) c.matrixAutoUpdate = false;
    });
    g.visible = false;
    this.root.add(g);
    // the light field was painted with the usual light for rooms not built yet: repaint only if this room's differs
    const lightChanged = !r.content && (content.light.color !== DEFAULT_LIGHT.color || content.light.power !== DEFAULT_LIGHT.power);
    r.group = g;
    r.meshes = meshes;
    r.content = content;
    return lightChanged;
  }

  private release(r: Room) {
    this.dropPeople(r);
    if (r.group) {
      r.group.removeFromParent();
      if (r.meshes) disposeRoomMeshes(r.meshes);
      r.glass?.geometry.dispose();
      (r.group.getObjectByName('shadow-shell') as THREE.Mesh | undefined)?.geometry.dispose();
    }
    r.group = null;
    r.meshes = null;
    r.fans = [];
    r.glass = null;
    if (r.state !== 'far') this.setState(r, 'far');
  }

  private dropPeople(r: Room) {
    if (!r.people.length) return;
    for (const p of r.people) {
      this.poser.remove(p.h.root);
      this.api?.despawn(p.h);
    }
    this.peopleCount -= r.people.length;
    r.people = [];
  }

  private poser = new RoomPoser();
  private propMats: Record<string, THREE.MeshStandardMaterial> = {};
  private propGeos: Record<string, THREE.BufferGeometry> = {};

  private worldAct(r: Room, a: SlotAct, s: PersonSlot): PoseAct | null {
    if (a.kind === 'table') {
      const [cx, cz] = this.toWorld(r, a.x, a.z);
      return { kind: 'table', cx, cz, top: r.floorY + a.top, r: a.r, seatTop: r.floorY + (s.seat ?? 0.46), style: a.style };
    }
    if (a.kind === 'wipe') {
      const [cx, cz] = this.toWorld(r, a.x, a.z);
      return { kind: 'wipe', cx, cz, top: r.floorY + a.top, r: a.r };
    }
    if (a.kind === 'carry') return { kind: 'carry', path: a.path.map(([x, z]) => this.toWorld(r, x, z)), speed: 0.85, pause: 5 };
    if (a.kind === 'pull') return { kind: 'pull' };
    if (a.kind === 'serve') return { kind: 'serve' };
    return null;
  }

  /** The things in a worker's hands: shared geometry and materials, one small mesh each. */
  private actProps(a: PoseAct): THREE.Object3D[] {
    const mat = (key: string, color: string, rough: number, metal = 0) => (this.propMats[key] ??= Object.assign(new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: metal }), { name: `shoproom:prop-${key}` }));
    const mesh = (geo: THREE.BufferGeometry, m: THREE.Material) => {
      const o = new THREE.Mesh(geo, m);
      o.castShadow = false;
      o.receiveShadow = false;
      o.visible = false;
      this.root.add(o);
      return o;
    };
    const cup = () => (this.propGeos.cup ??= mergeAll([saucerGeo().clone(), kopiCupGeo().clone().translate(0, 0.012, 0), cupHandleGeo().clone().translate(0, 0.012, 0)]));
    if (a.kind === 'pull') {
      const mug = (this.propGeos.mug ??= mergeAll([kopiCupGeo().clone(), cupHandleGeo().clone()]));
      const stream = (this.propGeos.stream ??= new THREE.CylinderGeometry(0.0035, 0.0028, 1, 6));
      return [mesh(kopiPotGeo(), mat('alu', '#c9ccce', 0.3, 0.2)), mesh(mug, mat('ceramic', '#f6f4ec', 0.18)), mesh(stream, mat('kopi', '#2a160b', 0.1))];
    }
    if (a.kind === 'wipe') return [mesh((this.propGeos.cloth ??= new THREE.BoxGeometry(0.2, 0.012, 0.15, 3, 1, 2)), mat('cloth', '#e6d9a8', 0.95))];
    if (a.kind === 'carry') return [mesh(cup(), mat('ceramic', '#f6f4ec', 0.18))];
    return [];
  }

  /** After the engine has animated everyone: arms onto tables, the turn to a customer (roomPose.ts). */
  pose(dt: number, cam: THREE.Vector3, player: THREE.Vector3 | null) {
    this.poser.apply(dt, cam, player);
  }

  /** One more person for the nearest room that wants one (at most one a frame). */
  private fillPeople(lod: (typeof ROOM_LOD)[RoomTier]) {
    if (!this.api) return;
    let best: Room | null = null;
    let bestSlot: PersonSlot | null = null;
    let bestScore = Infinity;
    for (const r of this.rooms) {
      if (!r.wantPeople || !r.content || r.peopleFailed) continue;
      const have = r.people.length;
      const want = Math.min(lod.perRoom, r.content.people.length);
      if (have >= want) continue;
      // the one you order from first, then staff, then the customers; nearer rooms before farther ones
      const next = r.content.people.filter((s) => !r.people.some((p) => p.slot === s)).sort((a, b) => Number(b.must ?? false) - Number(a.must ?? false) || Number(b.role === 'staff') - Number(a.role === 'staff'))[0];
      if (!next) continue;
      const score = r.d + (next.must ? -100 : 0) + have * 3;
      if (score < bestScore) {
        bestScore = score;
        best = r;
        bestSlot = next;
      }
    }
    if (!best || !bestSlot) return;
    if (this.peopleCount >= lod.maxPeople && !bestSlot.must) return;
    const s = bestSlot, r = best;
    const [x, z] = this.toWorld(r, s.x, s.z);
    const dx = r.ax * Math.sin(s.face) - r.o.nx * Math.cos(s.face), dz = r.az * Math.sin(s.face) - r.o.nz * Math.cos(s.face);
    try {
      const heading = Math.atan2(dx, dz);
      const k = s.act?.kind;
      const h = this.api.spawn({
        x, y: r.floorY, z, heading, female: s.female, variant: s.variant + r.o.id * 37, role: s.role, attire: s.attire, talk: s.talk, seat: s.seat, name: s.name, elder: s.elder,
        tablePose: k === 'table', clip: k === 'carry' ? 'walk' : k === 'pull' || k === 'wipe' ? 'idle' : undefined,
      });
      r.people.push({ slot: s, h });
      this.peopleCount++;
      if (s.act) {
        const act = this.worldAct(r, s.act, s);
        if (act) this.poser.add(h.root, act, heading, s.variant + r.o.id * 37, this.actProps(act), h.mixer, h.clips);
      }
    } catch (e) {
      // leave this room without more people rather than retry every frame
      r.wantPeople = false;
      r.peopleFailed = true;
      console.error(`[shopRooms] could not seat someone in room ${r.o.id}`, e);
    }
  }

  /** Once a frame, with the camera position. */
  update(cam: THREE.Vector3, dt: number) {
    this.frame++;
    this.time += dt;
    if (shopOpenings().length !== this.known) {
      // wait until the city has stopped reporting (it builds in steps), then take the new openings in one go
      if (++this.stableFrames > 20) this.sync();
    }
    if (!this.rooms.length) return;
    const lod = ROOM_LOD[this.tier];
    let toBuild: Room | null = null;
    let built = 0;
    for (const r of this.rooms) {
      const d = Math.hypot(r.mx - cam.x, r.mz - cam.z);
      r.d = d;
      // from behind the shopfront plane (inside another building, in a back lane) the room cannot be seen
      const front = this.insideViews || (cam.x - r.mx) * r.o.nx + (cam.z - r.mz) * r.o.nz > -0.5;
      const cur = r.state;
      const lim = (v: number, inside: boolean) => v + (inside ? HYST : 0);
      let want: State = 'far';
      if (front) {
        if (d < lim(lod.detail, cur === 'full')) want = 'full';
        else if (d < lim(lod.main, cur === 'full' || cur === 'main')) want = 'main';
        else if (d < lim(lod.flat, cur !== 'far')) want = 'flat';
      }
      r.wantPeople = front && d < lim(lod.people, r.people.length > 0);
      if (!r.wantPeople && r.people.length) this.dropPeople(r);
      if (want !== 'far' && !r.group) {
        if (!r.failed && (!toBuild || d < toBuild.d)) toBuild = r;
        want = 'far';
      }
      this.setState(r, want);
      if (r.group) built++;
      if (r.state === 'full' || r.state === 'main') for (let i = 0; i < r.fans.length; i++) r.fans[i].rotation.y += dt * (5.2 + ((r.o.id + i) % 3) * 0.9);
    }
    // one room at a time, nearest first, a few milliseconds of it a frame
    if (this.pending) {
      const p = this.pending;
      try {
        if (this.buildStep(this.buildBudget)) built++;
      } catch (e) {
        this.pending = null;
        p.r.failed = true;
        console.error(`[shopRooms] room ${p.r.o.id} (${p.r.o.front}) failed to build`, e);
      }
    } else if (toBuild && this.frame - this.lastBuildFrame > 1) {
      this.lastBuildFrame = this.frame;
      try {
        this.beginBuild(toBuild);
      } catch (e) {
        // a room that cannot be built keeps its far card: never let one bad room stop the frame loop
        this.pending = null;
        toBuild.failed = true;
        console.error(`[shopRooms] room ${toBuild.o.id} (${toBuild.o.front}) failed to build`, e);
      }
    }
    // release the farthest built rooms past the tier's keep count
    if (built > lod.keep && this.frame % 30 === 0) {
      const far = this.rooms.filter((r) => r.group && r.state === 'far').sort((a, b) => b.d - a.d);
      for (let i = 0; i < Math.min(far.length, built - lod.keep); i++) this.release(far[i]);
    }
    if (this.frame % 2 === 0) this.fillPeople(lod);
    this.poser.step(dt);
    this.applyLightLevels();
    if (this.stateDirty && this.state) {
      this.state.needsUpdate = true;
      this.stateDirty = false;
    }
    if (this.lightDirty && this.frame % 60 === 0) {
      this.lightDirty = false;
      this.paintLight();
    }
  }
  private lightDirty = false;
  private litK = -1;
  /** tests: multipliers on the room light, the spill and the lit panels (bisecting a lighting fault) */
  dbg = { light: 1, spill: 1, lit: 1 };

  /**
   * Day and night levels. By day the room competes with the sun on the street (exposure 1.38); at night the
   * exposure is 1.0 and the room is the brightest thing in view: its painted walls should sit just under the
   * bloom threshold (0.7 linear), so only the tubes and the lit menu glow and the room keeps its contrast.
   */
  private applyLightLevels() {
    const n = FACADE_NIGHT.value;
    if (!this.rooms.length) {
      setRoomLightStrength(0, 0);
      return;
    }
    setRoomLightStrength(LIGHT_GAIN * (1 - (1 - NIGHT_ROOM) * n) * this.dbg.light, LIGHT_GAIN * (SPILL_DAY + (NIGHT_ROOM - SPILL_DAY) * n) * this.dbg.spill);
    const k = (1 - (1 - NIGHT_LIT) * n) * this.dbg.lit;
    if (k !== this.litK) {
      this.litK = k;
      const tex = roomDecals().atlas.texture;
      for (const spec of [KM.tube, KM.warmLamp, KM.redLamp, KM.atlasLit]) material(spec, tex).emissiveIntensity = (spec.emissiveIntensity ?? 1) * k;
    }
  }
  /** milliseconds of room building allowed per frame */
  buildBudget = 2.5;
  /** tests: keep rooms drawn when the camera is inside them (the player never is) */
  insideViews = false;

  /** Debug / tests: counts, states and the cost of what is built. */
  debug() {
    const by: Record<string, number> = { far: 0, flat: 0, main: 0, full: 0 };
    let tris = 0, calls = 0;
    for (const r of this.rooms) {
      by[r.state]++;
      if (!r.meshes) continue;
      if (r.state === 'flat') { tris += r.meshes.tris.flat; calls += r.meshes.calls.flat; }
      if (r.state === 'main' || r.state === 'full') { tris += r.meshes.tris.main; calls += r.meshes.calls.main + r.fans.length; }
      if (r.state === 'full') { tris += r.meshes.tris.detail; calls += r.meshes.calls.detail; }
    }
    return {
      tier: this.tier, failed: this.rooms.filter((r) => r.failed || r.peopleFailed).map((r) => r.o.id), rooms: this.rooms.length, openings: shopOpenings().length, states: by, built: this.rooms.filter((r) => r.group).length, people: this.peopleCount, tris: Math.round(tris), calls,
      nearest: [...this.rooms].sort((a, b) => a.d - b.d).slice(0, 8).map((r) => ({
        id: r.o.id, front: r.o.front, sign: r.o.sign, d: +r.d.toFixed(1), state: r.state, w: +r.dims.width.toFixed(2), depth: +r.dims.depth.toFixed(2), plot: +r.o.depth.toFixed(1), people: r.people.length,
        slots: r.content?.people.length ?? null, buildMs: +r.buildMs.toFixed(1), buildWorst: +(r.buildWorst ?? 0).toFixed(1), buildSlices: r.buildSlices ?? 0, tris: r.meshes ? r.meshes.tris : null, calls: r.meshes ? r.meshes.calls : null, mid: [+r.mx.toFixed(2), +r.mz.toFixed(2)], n: [+r.o.nx.toFixed(3), +r.o.nz.toFixed(3)],
        // where the person you deal with stands (world x, z), for tests that look at the counter
        staff: ((m) => (m ? this.toWorld(r, m.x, m.z).map((v) => +v.toFixed(2)) : null))(r.content?.people.find((q) => q.must)),
      })),
    };
  }

  /** Every room: where it is and what it is (tests, screenshots, the perf walk). */
  list() {
    return this.rooms.map((r) => ({ id: r.o.id, front: r.o.front, trade: r.o.trade, kind: r.o.kind, sign: r.o.sign, en: r.o.en ?? null, cn: r.o.cn ?? null, mid: [+r.mx.toFixed(2), +r.mz.toFixed(2)], n: [+r.o.nx.toFixed(3), +r.o.nz.toFixed(3)], w: +r.dims.width.toFixed(2), depth: +r.dims.depth.toFixed(2), plotMin: +r.o.plotMin.toFixed(2), plotMed: +r.o.plotMed.toFixed(2), walkway: +r.o.walkway.toFixed(2), state: r.state }));
  }

  /** Every shopfront in the city by front kind: how many there are and how many have a real room (inventory). */
  census() {
    const by: Record<string, { open: number; glass: number; real: number }> = {};
    for (const f of shopfrontRecords()) {
      const c = (by[f.front] ??= { open: 0, glass: 0, real: 0 });
      c[f.kind]++;
      if (f.room >= 0) c.real++;
    }
    return by;
  }

  /** Shopfronts of one front kind nearest a point (tests, screenshots). */
  frontsNear(x: number, z: number, front?: string, n = 5) {
    return shopfrontRecords()
      .filter((f) => !front || f.front === front)
      .map((f) => ({ ...f, d: +Math.hypot(f.x - x, f.z - z).toFixed(1) }))
      .sort((a, b) => a.d - b.d)
      .slice(0, n);
  }

  /** Room-local point to world (tests and screenshots). */
  roomPoint(id: number, x: number, y: number, z: number): [number, number, number] | null {
    const r = this.rooms.find((q) => q.o.id === id);
    if (!r) return null;
    const [wx, wz] = this.toWorld(r, x, z);
    return [wx, r.floorY + y, wz];
  }
}

export const shopRooms = new ShopRoomSystem();
// tests and screenshots read the system's state through this
if (typeof window !== 'undefined') (window as unknown as { __zbRooms?: ShopRoomSystem }).__zbRooms = shopRooms;

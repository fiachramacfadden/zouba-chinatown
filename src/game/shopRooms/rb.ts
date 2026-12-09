// Room builder for the see-in shop rooms: merges everything a room is made of into one mesh per material,
// in three layers, so a room costs a handful of draw calls and no per-object matrices:
//   main    walls, floor, ceiling, counters, furniture            (drawn while the room is real)
//   detail  small things (cups, tins, labels, cables)             (drawn only close up)
//   flat    one vertex-coloured mesh of the main layer            (the simplified room past the detail range)
// Vertex colours carry a tint and a baked ambient occlusion for the room box (corners, floor edges, depth).
import * as THREE from 'three';
import { discardGeometry } from '../gpuMemory';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { aoAt, material, type AOField, type AtlasRegion, type MatSpec, type RoomAtlas } from '../../interiors/kit';
import { lathe as smoothLathe } from '../hawker/propGeo';

export type Mat = MatSpec | THREE.Material;
const isMaterial = (m: Mat): m is THREE.Material => (m as THREE.Material).isMaterial === true;

/** Mean albedo of the PBR scans (linear multipliers on the material colour) for the flat layer. */
const PBR_MEAN: Record<string, string> = {
  marble: '#9da3ab', wood: '#6a3c1d', wood_dark: '#3b2d27', woodfloor: '#9a7651', tiles: '#f3f3f1',
  terrazzo: '#cfc6ba', plaster: '#b1aba5', metal: '#90969c',
};

export interface AddOpts {
  /** goes to the detail layer (drawn only close up, left out of the flat layer) */
  detail?: boolean;
  /** box-map UVs at this many metres per repeat (PBR MatSpecs do it by default at spec.scale) */
  boxMap?: number;
  /** baked ambient occlusion in the vertex colours (default: on for MatSpecs without noAO) */
  ao?: boolean;
  /** leave out of the flat layer (glass, lit panels, things that only read close up) */
  noFlat?: boolean;
  /** colour of this piece in the flat layer when the material's own colour is not it (atlas decals) */
  flat?: string;
  /** only in the flat layer: a stand-in for something the main layer draws another way (instanced goods) */
  flatOnly?: boolean;
}

interface Part {
  mat: THREE.Material;
  geos: THREE.BufferGeometry[];
}

export interface RoomMeshes {
  main: THREE.Group;
  detail: THREE.Group;
  flat: THREE.Group;
  calls: { main: number; detail: number; flat: number };
  tris: { main: number; detail: number; flat: number };
}

const _e = new THREE.Euler();
const _q = new THREE.Quaternion();
const _v = new THREE.Vector3();
const _s = new THREE.Vector3();
const _c = new THREE.Color();

/** Shared plain material for the flat layer (vertex colours only). */
let flatMat: THREE.MeshStandardMaterial | null = null;
function flatMaterial() {
  if (!flatMat) {
    flatMat = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.75, metalness: 0, vertexColors: true });
    flatMat.envMapIntensity = 0.5;
    flatMat.name = 'shoproom:flat';
  }
  return flatMat;
}

/**
 * A merged room mesh in smaller vertex formats: normals as normalised 16-bit integers (6 bytes for 12)
 * and vertex colours as normalised 16-bit (6 for 12). Positions and UVs stay floats. A third less
 * memory for the same picture: 1/32767 on a normal and 1/65535 on a colour are far below what a
 * display can show. Colours above 1 (none today) would keep their floats.
 */
/** `?roomsplain=1`: float formats and every layer kept, as before (for before/after comparisons). */
export const ROOMS_PLAIN = typeof location !== 'undefined' && /[?&]roomsplain=1\b/.test(location.search);
function packRoomGeometry(g: THREE.BufferGeometry) {
  if (ROOMS_PLAIN) return g;
  const nor = g.getAttribute('normal') as THREE.BufferAttribute | undefined;
  if (nor && nor.array instanceof Float32Array) {
    const a = nor.array, out = new Int16Array(a.length);
    for (let i = 0; i < a.length; i++) out[i] = Math.round(Math.max(-1, Math.min(1, a[i])) * 32767);
    g.setAttribute('normal', new THREE.BufferAttribute(out, 3, true));
  }
  const col = g.getAttribute('color') as THREE.BufferAttribute | undefined;
  if (col && col.array instanceof Float32Array) {
    const a = col.array;
    let ok = true;
    for (let i = 0; i < a.length; i++) if (!(a[i] >= 0 && a[i] <= 1)) { ok = false; break; }
    if (ok) {
      const out = new Uint16Array(a.length);
      for (let i = 0; i < a.length; i++) out[i] = Math.round(a[i] * 65535);
      g.setAttribute('color', new THREE.BufferAttribute(out, col.itemSize, true));
    }
  }
  return g;
}

export class RoomBuilder {
  private main = new Map<string, Part>();
  private detail = new Map<string, Part>();
  private flatGeos: THREE.BufferGeometry[] = [];
  private flatKeep = new Map<string, Part>();
  /** geometry that is in no main / detail part (flat-only pieces), freed at flush */
  private strays: THREE.BufferGeometry[] = [];
  /** meshes built another way (shop goods) that belong to the main or detail layer */
  private extras: { layer: 'main' | 'detail'; add: (parent: THREE.Object3D) => void }[] = [];
  tint = new THREE.Color(1, 1, 1);
  constructor(readonly ao: AOField, readonly atlas: RoomAtlas | null) {}

  /** A placement matrix: position, yaw (ry), pitch (rx), roll (rz), scale. */
  at(x: number, y: number, z: number, ry = 0, rx = 0, rz = 0, sx = 1, sy = sx, sz = sx): THREE.Matrix4 {
    _e.set(rx, ry, rz, 'YXZ');
    _q.setFromEuler(_e);
    return new THREE.Matrix4().compose(_v.set(x, y, z), _q, _s.set(sx, sy, sz));
  }

  /** Something that builds its own meshes (interiors/goods.ts batches): called at flush with the layer's group. */
  extra(layer: 'main' | 'detail', add: (parent: THREE.Object3D) => void) {
    this.extras.push({ layer, add });
  }

  setTint(c: string | THREE.Color | null) {
    if (!c) this.tint.setRGB(1, 1, 1);
    else this.tint.set(c);
    return this;
  }

  /**
   * Add a geometry (cloned, so cached prop geometry can be passed) with material `m`, placed by `mx`.
   * Plain-colour MatSpecs fold their colour into the vertex colours and share one material per
   * roughness / metalness bucket.
   */
  add(m: Mat, src: THREE.BufferGeometry, mx?: THREE.Matrix4 | null, o: AddOpts = {}) {
    // recorded now, worked later in slices (see steps): the generator's own run stays short
    this.ops.push({ m, src, mx: mx ?? null, o, tr: this.tint.r, tg: this.tint.g, tb: this.tint.b });
  }

  private ops: { m: Mat; src: THREE.BufferGeometry; mx: THREE.Matrix4 | null; o: AddOpts; tr: number; tg: number; tb: number }[] = [];

  private run(op: { m: Mat; src: THREE.BufferGeometry; mx: THREE.Matrix4 | null; o: AddOpts; tr: number; tg: number; tb: number }) {
    const { m, src, mx, o } = op;
    let g = src.index ? src.toNonIndexed() : src.clone();
    if (mx) g.applyMatrix4(mx);
    let fold: THREE.Color | null = null;
    let mat: THREE.Material;
    let key: string;
    let spec: MatSpec | null = null;
    if (isMaterial(m)) {
      mat = m;
      key = m.uuid;
    } else {
      spec = m;
      if (!spec.pbr && !spec.atlas && !spec.emissive && !spec.transparent && !spec.alphaTest && spec.side === undefined) {
        fold = new THREE.Color(spec.color ?? '#ffffff');
        const r = Math.round((spec.roughness ?? 0.8) * 5) / 5, mm = Math.round((spec.metalness ?? 0) * 2) / 2;
        spec = { color: '#ffffff', roughness: r, metalness: mm, envMapIntensity: spec.envMapIntensity, noAO: spec.noAO, castShadow: spec.castShadow };
      }
      mat = material(spec, this.atlas?.texture);
      key = mat.uuid;
    }
    const pos = g.getAttribute('position') as THREE.BufferAttribute;
    if (!g.getAttribute('normal')) g.computeVertexNormals();
    const nor = g.getAttribute('normal') as THREE.BufferAttribute;
    const n = pos.count;
    if (!g.getAttribute('uv')) g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(n * 2), 2));
    const uv = g.getAttribute('uv') as THREE.BufferAttribute;
    const bm = o.boxMap ?? (spec && spec.pbr && !spec.atlas ? spec.scale ?? 1 : 0);
    if (bm) {
      const s = 1 / bm;
      for (let i = 0; i < n; i++) {
        const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
        const ax = Math.abs(nor.getX(i)), ay = Math.abs(nor.getY(i)), az = Math.abs(nor.getZ(i));
        if (ay >= ax && ay >= az) uv.setXY(i, x * s, z * s);
        else if (ax >= az) uv.setXY(i, z * s, y * s);
        else uv.setXY(i, x * s, y * s);
      }
    }
    const useAO = o.ao ?? (spec ? !spec.noAO : false);
    const col = new Float32Array(n * 3);
    const ao = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      const a = useAO ? aoAt(this.ao, pos.getX(i), pos.getY(i), pos.getZ(i)) : 1;
      ao[i] = a;
      col[i * 3] = op.tr * a * (fold ? fold.r : 1);
      col[i * 3 + 1] = op.tg * a * (fold ? fold.g : 1);
      col[i * 3 + 2] = op.tb * a * (fold ? fold.b : 1);
    }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv', 'color'].includes(k)) g.deleteAttribute(k);
    if (!o.flatOnly) {
      const layer = o.detail ? this.detail : this.main;
      let p = layer.get(key);
      if (!p) layer.set(key, (p = { mat, geos: [] }));
      p.geos.push(g);
    } else this.strays.push(g);
    if (o.detail || o.noFlat) return;
    // the flat layer: lit panels and glass keep their own material, everything else becomes vertex colour
    const std = mat as THREE.MeshStandardMaterial;
    const lit = std.emissiveIntensity > 0 && std.emissive && std.emissive.getHex() !== 0;
    if (std.transparent || lit) {
      let fp = this.flatKeep.get(key);
      if (!fp) this.flatKeep.set(key, (fp = { mat, geos: [] }));
      fp.geos.push(g);
      return;
    }
    const fg = new THREE.BufferGeometry();
    fg.setAttribute('position', pos);
    fg.setAttribute('normal', nor);
    const fc = new Float32Array(n * 3);
    if (o.flat) _c.set(o.flat);
    else {
      _c.copy(std.color ?? _c.setRGB(1, 1, 1));
      const pbr = spec?.pbr;
      if (pbr && PBR_MEAN[pbr]) _c.multiply(new THREE.Color(PBR_MEAN[pbr]));
      else if (std.map && !fold) _c.multiplyScalar(0.7);
    }
    const metal = std.metalness ?? 0;
    // metals have no diffuse: in the flat layer they read as their reflection of the room, a mid grey of their tint
    const mk = metal > 0.5 ? 0.55 : 1;
    for (let i = 0; i < n; i++) {
      fc[i * 3] = col[i * 3] * (fold ? 1 : _c.r) * mk;
      fc[i * 3 + 1] = col[i * 3 + 1] * (fold ? 1 : _c.g) * mk;
      fc[i * 3 + 2] = col[i * 3 + 2] * (fold ? 1 : _c.b) * mk;
    }
    fg.setAttribute('color', new THREE.BufferAttribute(fc, 3));
    this.flatGeos.push(fg);
  }

  // ------------------------------------------------------------ shapes

  /** Box by centre-bottom (x, y0, z), size w (x) h (y) d (z), rotated ry about Y. */
  box(m: Mat, x: number, y0: number, z: number, w: number, h: number, d: number, ry = 0, o: AddOpts = {}) {
    this.add(m, new THREE.BoxGeometry(w, h, d), this.at(x, y0 + h / 2, z, ry), o);
  }

  /** Axis-aligned box between two corners. */
  slab(m: Mat, x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, o: AddOpts = {}) {
    this.box(m, (x0 + x1) / 2, Math.min(y0, y1), (z0 + z1) / 2, Math.abs(x1 - x0), Math.abs(y1 - y0), Math.abs(z1 - z0), 0, o);
  }

  cyl(m: Mat, x: number, y0: number, z: number, rTop: number, rBot: number, h: number, seg = 16, o: AddOpts = {}, open = false) {
    this.add(m, new THREE.CylinderGeometry(rTop, rBot, h, seg, 1, open), this.at(x, y0 + h / 2, z), o);
  }

  /** Smooth lathe around a vertical axis: profile [radius, y] bottom to top, creases at the listed points. */
  lathe(m: Mat, x: number, y0: number, z: number, profile: [number, number][], seg = 20, creases: number[] = [], o: AddOpts = {}, ry = 0) {
    this.add(m, smoothLathe(profile, seg, creases), this.at(x, y0, z, ry), o);
  }

  /** A round bar from a to b (legs, rails, pipes). */
  rod(m: Mat, a: [number, number, number], b: [number, number, number], r: number, seg = 8, o: AddOpts = {}) {
    const d = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
    const L = d.length();
    if (L < 1e-4) return;
    const g = new THREE.CylinderGeometry(r, r, L, seg, 1, false);
    const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize());
    this.add(m, g, new THREE.Matrix4().compose(new THREE.Vector3((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2), q, new THREE.Vector3(1, 1, 1)), o);
  }

  /** A square bar from a to b (timber rails and legs), w wide. */
  bar(m: Mat, a: [number, number, number], b: [number, number, number], w: number, t = w, o: AddOpts = {}) {
    const d = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
    const L = d.length();
    if (L < 1e-4) return;
    const g = new THREE.BoxGeometry(w, L, t);
    const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize());
    this.add(m, g, new THREE.Matrix4().compose(new THREE.Vector3((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2), q, new THREE.Vector3(1, 1, 1)), o);
  }

  /** Flat panel facing +z (ry turns it), centred at (x, y, z); uv from an atlas region or 0..1. */
  panel(m: Mat, x: number, y: number, z: number, w: number, h: number, ry = 0, region?: AtlasRegion, rx = 0, o: AddOpts = {}) {
    const g = new THREE.PlaneGeometry(w, h);
    if (region) {
      const uv = g.getAttribute('uv') as THREE.BufferAttribute;
      for (let i = 0; i < uv.count; i++) uv.setXY(i, region.u0 + (region.u1 - region.u0) * uv.getX(i), region.v0 + (region.v1 - region.v0) * uv.getY(i));
    }
    this.add(m, g, this.at(x, y, z, ry, rx), { ...o, boxMap: 0 });
  }

  /** Horizontal plane (floor up, ceiling down), subdivided so the baked AO has vertices to vary on. */
  floor(m: Mat, x0: number, z0: number, x1: number, z1: number, y: number, up = true, cell = 0.4, o: AddOpts = {}) {
    const w = x1 - x0, d = z1 - z0;
    const g = new THREE.PlaneGeometry(w, d, Math.max(1, Math.round(w / cell)), Math.max(1, Math.round(d / cell)));
    this.add(m, g, this.at((x0 + x1) / 2, y, (z0 + z1) / 2, 0, up ? -Math.PI / 2 : Math.PI / 2), o);
  }

  /** Vertical wall from (x0, z0) to (x1, z1) whose face looks along `facing` (x, z). */
  wall(m: Mat, x0: number, z0: number, x1: number, z1: number, y0: number, y1: number, facing: [number, number], cell = 0.4, o: AddOpts = {}) {
    const L = Math.hypot(x1 - x0, z1 - z0);
    if (L < 1e-3 || y1 <= y0) return;
    const g = new THREE.PlaneGeometry(L, y1 - y0, Math.max(1, Math.round(L / cell)), Math.max(1, Math.round((y1 - y0) / cell)));
    this.add(m, g, this.at((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2, Math.atan2(facing[0], facing[1])), o);
  }

  // ------------------------------------------------------------ output

  private *mesh(parts: Map<string, Part>, name: string): Generator<void, { grp: THREE.Group; calls: number; tris: number }> {
    const grp = new THREE.Group();
    grp.name = name;
    let calls = 0, tris = 0;
    for (const { mat, geos } of parts.values()) {
      yield;
      const merged = mergeGeometries(geos, false);
      if (!merged) continue;
      merged.computeBoundingSphere();
      packRoomGeometry(merged);
      const std = mat as THREE.MeshStandardMaterial;
      const mesh = new THREE.Mesh(merged, mat);
      const lit = std.emissiveIntensity > 0 && std.emissive && std.emissive.getHex() !== 0;
      // rooms sit under the building: nothing in them reaches the sun's shadow map
      mesh.castShadow = false;
      mesh.receiveShadow = !lit && !std.transparent;
      mesh.matrixAutoUpdate = false;
      if (std.transparent) mesh.renderOrder = 2;
      grp.add(mesh);
      calls++;
      tris += merged.getAttribute('position').count / 3;
    }
    return { grp, calls, tris };
  }

  /** Merge into meshes in one go. The builder's geometry is released; call once. */
  flush(): RoomMeshes {
    const it = this.steps();
    for (;;) {
      const n = it.next();
      if (n.done) return n.value;
    }
  }

  /** How many pieces the generator has recorded (a measure of the work ahead). */
  get pieces() {
    return this.ops.length;
  }

  /**
   * The same work as flush, in steps: each next() does a small piece (a batch of recorded pieces, one merged
   * mesh), so the caller can spread a room's build over several frames. The last step returns the meshes.
   */
  *steps(): Generator<void, RoomMeshes> {
    let since = 0;
    for (const op of this.ops) {
      this.run(op);
      // a step every few hundred vertices' worth of pieces
      since += op.src.getAttribute('position').count;
      if (since > 900) {
        since = 0;
        yield;
      }
    }
    this.ops = [];
    const main = yield* this.mesh(this.main, 'main');
    const detail = yield* this.mesh(this.detail, 'detail');
    const flat = new THREE.Group();
    flat.name = 'flat';
    let fCalls = 0, fTris = 0;
    yield;
    if (this.flatGeos.length) {
      const merged = mergeGeometries(this.flatGeos, false);
      if (merged) {
        merged.computeBoundingSphere();
        packRoomGeometry(merged);
        const mesh = new THREE.Mesh(merged, flatMaterial());
        mesh.castShadow = false;
        mesh.receiveShadow = false;
        mesh.matrixAutoUpdate = false;
        flat.add(mesh);
        fCalls++;
        fTris += merged.getAttribute('position').count / 3;
      }
    }
    const keep = yield* this.mesh(this.flatKeep, 'keep');
    for (const c of [...keep.grp.children]) flat.add(c);
    fCalls += keep.calls;
    fTris += keep.tris;
    // every geometry pushed was a private clone: free them now that the merged copies exist
    for (const layer of [this.main, this.detail]) for (const p of layer.values()) p.geos.forEach((g) => g.dispose());
    this.flatGeos.forEach((g) => g.dispose());
    this.strays.forEach((g) => g.dispose());
    this.strays = [];
    const count = (grp: THREE.Group) => {
      let calls = 0, tris = 0;
      grp.traverse((o) => {
        const m = o as THREE.Mesh;
        if (!m.isMesh) return;
        calls++;
        tris += (m.geometry.index ? m.geometry.index.count : m.geometry.getAttribute('position').count) / 3;
      });
      return { calls, tris };
    };
    for (const e of this.extras) {
      yield;
      e.add(e.layer === 'main' ? main.grp : detail.grp);
    }
    this.extras = [];
    const cm = count(main.grp), cd = count(detail.grp);
    main.calls = cm.calls; main.tris = cm.tris; detail.calls = cd.calls; detail.tris = cd.tris;
    this.main.clear();
    this.detail.clear();
    this.flatKeep.clear();
    this.flatGeos = [];
    return { main: main.grp, detail: detail.grp, flat, calls: { main: main.calls, detail: detail.calls, flat: fCalls }, tris: { main: main.tris, detail: detail.tris, flat: fTris } };
  }
}

/** Free a flushed room's GPU buffers (materials and textures are shared and stay). */
export function disposeRoomMeshes(r: RoomMeshes) {
  for (const g of [r.main, r.detail, r.flat])
    g.traverse((o) => {
      const m = o as THREE.Mesh;
      if (m.isMesh) discardGeometry(m.geometry);
    });
}

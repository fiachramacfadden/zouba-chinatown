// Building blocks for interiors: a merged-geometry builder (one draw call per material), shared PBR
// materials, a per-room canvas atlas for menu boards, signs and prints, and a cheap baked ambient
// occlusion in vertex colours (corners, floor edges and the back of the room darken a little).
import * as THREE from 'three';
import { textureLoader } from '../game/ktx';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

// ---------------------------------------------------------------- textures and materials

const loader = textureLoader;
const texCache = new Map<string, THREE.Texture>();
function tex(url: string, srgb: boolean): THREE.Texture {
  let t = texCache.get(url);
  if (!t) {
    t = loader.load(url);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.anisotropy = 8;
    if (srgb) t.colorSpace = THREE.SRGBColorSpace;
    texCache.set(url, t);
  }
  return t;
}

export type MatKey = string;

export interface MatSpec {
  color?: string;
  roughness?: number;
  metalness?: number;
  /** PBR set under /textures/interior/<name>_{diff,nor,rough}.jpg */
  pbr?: PbrName;
  /** metres per texture repeat (box-mapped) */
  scale?: number;
  emissive?: string;
  emissiveIntensity?: number;
  transparent?: boolean;
  opacity?: number;
  side?: THREE.Side;
  /** uses the room atlas (decals): uv from the piece, not box-mapped */
  atlas?: boolean;
  envMapIntensity?: number;
  normalScale?: number;
  /** no baked AO (glass, lights, decals) */
  noAO?: boolean;
  castShadow?: boolean;
  /** cut-out (signs with a shaped outline drawn on a transparent part of the atlas) */
  alphaTest?: number;
  /** multiply the colour past white (lightens a mid-tone texture, e.g. light oak from a mid oak scan) */
  bright?: number;
}

export type PbrName = 'marble' | 'wood' | 'wood_dark' | 'woodfloor' | 'tiles' | 'terrazzo' | 'plaster' | 'metal';
const own = (n: string) => ({ diff: `/textures/interior/${n}_diff.jpg`, nor: `/textures/interior/${n}_nor.jpg`, rough: `/textures/interior/${n}_rough.jpg` });
// ambientCG (CC0): Marble012, Wood066, Wood051, WoodFloor051, Tiles107. See public/data/open/SOURCES.md.
const PBR: Record<PbrName, { diff: string; nor: string; rough?: string }> = {
  marble: own('marble'),
  wood: own('wood'),
  wood_dark: own('wood_dark'),
  woodfloor: own('woodfloor'),
  tiles: own('tiles'),
  terrazzo: { diff: '/textures/pbr/civ_terrazzo_diff.jpg', nor: '/textures/pbr/civ_terrazzo_nor.jpg', rough: '/textures/pbr/civ_terrazzo_rough.jpg' },
  plaster: { diff: '/textures/pbr/plaster_diffuse.jpg', nor: '/textures/pbr/plaster_nor_gl.jpg' },
  metal: { diff: '/textures/pbr/civ_metal_diff.jpg', nor: '/textures/pbr/civ_metal_nor.jpg', rough: '/textures/pbr/civ_metal_rough.jpg' },
};

const matCache = new Map<string, THREE.MeshStandardMaterial>();
/** Shared material for a spec (materials without an atlas are shared between rooms). */
/** A room's own materials (drawing its atlas) leave the cache when the room is freed (system.ts). */
export function forgetAtlasMaterials(atlas: THREE.Texture) {
  for (const [k, m] of matCache) if (m.map === atlas || m.emissiveMap === atlas) matCache.delete(k);
}

export function material(spec: MatSpec, atlas?: THREE.Texture): THREE.MeshStandardMaterial {
  const key = JSON.stringify(spec) + (spec.atlas ? (atlas?.uuid ?? '') : '');
  let m = matCache.get(key);
  if (m) return m;
  m = new THREE.MeshStandardMaterial({
    color: new THREE.Color(spec.color ?? '#ffffff'),
    roughness: spec.roughness ?? 0.8,
    metalness: spec.metalness ?? 0,
    vertexColors: true,
    transparent: spec.transparent ?? false,
    opacity: spec.opacity ?? 1,
    side: spec.side ?? THREE.FrontSide,
  });
  if (spec.pbr) {
    const p = PBR[spec.pbr];
    m.map = tex(p.diff, true);
    m.normalMap = tex(p.nor, false);
    const ns = spec.normalScale ?? 0.6;
    m.normalScale.set(ns, ns);
    if (p.rough) m.roughnessMap = tex(p.rough, false);
  }
  if (spec.alphaTest) m.alphaTest = spec.alphaTest;
  if (spec.bright) m.color.multiplyScalar(spec.bright);
  if (spec.atlas && atlas) {
    m.map = atlas;
    if (spec.emissive) m.emissiveMap = atlas;
  }
  if (spec.emissive) {
    m.emissive = new THREE.Color(spec.emissive);
    m.emissiveIntensity = spec.emissiveIntensity ?? 1;
  }
  // Indoors the sky is mostly out of sight: a dimmer environment keeps rooms from glowing like the street.
  m.envMapIntensity = spec.envMapIntensity ?? 0.6;
  m.name = `interior:${spec.pbr ?? spec.color ?? 'mat'}`;
  matCache.set(key, m);
  if (!(spec.atlas && atlas)) sharedMaterials.add(m);
  return m;
}

/** Materials every room draws with (kept when a room is freed): the cache's plain ones, the goods'. */
export const sharedMaterials = new WeakSet<THREE.Material>();

// ---------------------------------------------------------------- atlas (menu boards, signs, prints)

export interface AtlasRegion {
  /** uv rect */
  u0: number;
  v0: number;
  u1: number;
  v1: number;
}

/** A per-room canvas atlas. paint() reserves a rect and draws into it; uv() returns its uv rect. */
export class RoomAtlas {
  readonly canvas: HTMLCanvasElement;
  readonly ctx: CanvasRenderingContext2D;
  readonly texture: THREE.CanvasTexture;
  private x = 0;
  private y = 0;
  private rowH = 0;
  /** paints waiting (a deferred atlas): run a few per frame by drain() */
  private jobs: (() => void)[] | null = null;
  constructor(readonly size = 2048, deferred = false) {
    if (deferred) this.jobs = [];
    this.canvas = document.createElement('canvas');
    this.canvas.width = this.canvas.height = size;
    this.ctx = this.canvas.getContext('2d')!;
    this.ctx.fillStyle = '#808080';
    this.ctx.fillRect(0, 0, size, size);
    this.texture = new THREE.CanvasTexture(this.canvas);
    this.texture.colorSpace = THREE.SRGBColorSpace;
    this.texture.anisotropy = 8;
    this.texture.generateMipmaps = true;
  }
  /** Reserve w x h pixels and draw with f (origin at the rect's top-left). */
  paint(w: number, h: number, f: (ctx: CanvasRenderingContext2D, w: number, h: number) => void): AtlasRegion {
    w = Math.ceil(w);
    h = Math.ceil(h);
    if (this.x + w > this.size) {
      this.x = 0;
      this.y += this.rowH + 4;
      this.rowH = 0;
    }
    if (this.y + h > this.size) console.warn('interior atlas full');
    const X = this.x, Y = this.y;
    this.x += w + 4;
    this.rowH = Math.max(this.rowH, h);
    const draw = () => {
      const c = this.ctx;
      c.save();
      c.beginPath();
      c.rect(X, Y, w, h);
      c.clip();
      c.translate(X, Y);
      f(c, w, h);
      c.restore();
      this.texture.needsUpdate = true;
    };
    // the region depends only on the layout, so a deferred atlas hands it out now and paints later
    if (this.jobs) this.jobs.push(draw);
    else draw();
    const S = this.size;
    return { u0: (X + 0.5) / S, v0: 1 - (Y + h - 0.5) / S, u1: (X + w - 0.5) / S, v1: 1 - (Y + 0.5) / S };
  }

  /**
   * After the room is painted: keep only the rows in use (most rooms fill a fraction of the 2048 px
   * square). The regions handed out stay valid: the texture's own transform maps them onto the
   * shorter canvas (flipY puts canvas row 0 at v = 1, so v' = 1 - (1 - v) * size / rows).
   * Returns the fraction kept.
   */
  /** Paint deferred regions until `budgetMs` is spent; true once none are left. */
  drain(budgetMs: number): boolean {
    const t0 = performance.now();
    while (this.jobs?.length) {
      this.jobs.shift()!();
      if (performance.now() - t0 > budgetMs) break;
    }
    return !this.jobs?.length;
  }

  trim(): number {
    const S = this.size;
    const rows = Math.min(S, Math.ceil((this.y + this.rowH + 4) / 4) * 4);
    if (rows > S * 0.85) return 1;
    const c = document.createElement('canvas');
    c.width = S;
    c.height = rows;
    c.getContext('2d')!.drawImage(this.canvas, 0, 0);
    this.canvas.width = this.canvas.height = 0; // free the full square's backing store
    this.texture.image = c;
    this.texture.repeat.set(1, S / rows);
    this.texture.offset.set(0, 1 - S / rows);
    this.texture.needsUpdate = true;
    return rows / S;
  }
}

// ---------------------------------------------------------------- merged builder

export interface AOField {
  width: number;
  depth: number;
  height: number;
}

/** Baked ambient occlusion for a point in room-local space (1 = open, lower = tucked into a corner). */
export function aoAt(f: AOField, x: number, y: number, z: number): number {
  const dWall = Math.max(0, Math.min(x, f.width - x, f.depth - z, 99));
  const dFloor = Math.max(0, y);
  const dCeil = Math.max(0, f.height - y);
  let a = 1;
  a -= 0.28 * Math.exp(-dWall / 0.35) * Math.exp(-Math.min(dFloor, dCeil) / 0.6);
  a -= 0.16 * Math.exp(-dFloor / 0.25);
  a -= 0.1 * Math.exp(-dCeil / 0.4);
  // light falls off toward the back of a deep room, away from the shopfront
  a *= 1 - 0.18 * Math.min(1, z / Math.max(6, f.depth));
  return Math.max(0.45, a);
}

export class Builder {
  private parts = new Map<string, { spec: MatSpec; geos: THREE.BufferGeometry[] }>();
  private m4 = new THREE.Matrix4();
  private q = new THREE.Quaternion();
  private e = new THREE.Euler();
  private v = new THREE.Vector3();
  private sc = new THREE.Vector3();
  /** current tint multiplied into vertex colours */
  tint = new THREE.Color(1, 1, 1);
  constructor(readonly ao: AOField | null, readonly atlas: RoomAtlas | null) {}

  private tmpC = new THREE.Color();
  private push(spec: MatSpec, g: THREE.BufferGeometry, opts: { boxMap?: boolean; ao?: boolean } = {}) {
    if (g.index) g = g.toNonIndexed();
    // Plain coloured materials share one material per roughness / metalness bucket: the colour goes into the
    // vertex colours, so a room's dozens of paint and plastic colours cost a handful of draw calls.
    let fold: THREE.Color | null = null;
    if (!spec.pbr && !spec.atlas && !spec.emissive && !spec.transparent && !spec.alphaTest && spec.side === undefined) {
      fold = this.tmpC.set(spec.color ?? '#ffffff');
      const r = Math.round((spec.roughness ?? 0.8) * 5) / 5, m = Math.round((spec.metalness ?? 0) * 2) / 2;
      spec = { color: '#ffffff', roughness: r, metalness: m, envMapIntensity: spec.envMapIntensity, noAO: spec.noAO, castShadow: spec.castShadow };
    }
    const pos = g.getAttribute('position') as THREE.BufferAttribute;
    const nor = g.getAttribute('normal') as THREE.BufferAttribute;
    const n = pos.count;
    if (!g.getAttribute('uv')) g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(n * 2), 2));
    const uv = g.getAttribute('uv') as THREE.BufferAttribute;
    if (opts.boxMap ?? (!spec.atlas && Boolean(spec.pbr))) {
      const s = 1 / (spec.scale ?? 1);
      for (let i = 0; i < n; i++) {
        const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
        const ax = Math.abs(nor.getX(i)), ay = Math.abs(nor.getY(i)), az = Math.abs(nor.getZ(i));
        if (ay >= ax && ay >= az) uv.setXY(i, x * s, z * s);
        else if (ax >= az) uv.setXY(i, z * s, y * s);
        else uv.setXY(i, x * s, y * s);
      }
    }
    const col = new Float32Array(n * 3);
    const useAO = (opts.ao ?? !spec.noAO) && this.ao;
    for (let i = 0; i < n; i++) {
      const a = useAO ? aoAt(this.ao!, pos.getX(i), pos.getY(i), pos.getZ(i)) : 1;
      const fr = fold ? fold.r : 1, fg = fold ? fold.g : 1, fb = fold ? fold.b : 1;
      col[i * 3] = this.tint.r * a * fr;
      col[i * 3 + 1] = this.tint.g * a * fg;
      col[i * 3 + 2] = this.tint.b * a * fb;
    }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv', 'color'].includes(k)) g.deleteAttribute(k);
    const key = JSON.stringify(spec);
    let p = this.parts.get(key);
    if (!p) this.parts.set(key, (p = { spec, geos: [] }));
    p.geos.push(g);
  }

  private place(g: THREE.BufferGeometry, x: number, y: number, z: number, ry = 0, rx = 0, rz = 0) {
    this.e.set(rx, ry, rz, 'YXZ');
    this.q.setFromEuler(this.e);
    this.m4.compose(this.v.set(x, y, z), this.q, this.sc.set(1, 1, 1));
    g.applyMatrix4(this.m4);
    return g;
  }

  setTint(c: string | THREE.Color | null) {
    if (!c) this.tint.setRGB(1, 1, 1);
    else this.tint.set(c);
    return this;
  }

  /** Box by centre-bottom (x, y0, z), size w (x) h (y) d (z), rotated ry about Y. */
  box(spec: MatSpec, x: number, y0: number, z: number, w: number, h: number, d: number, ry = 0, subdiv = 1) {
    const g = new THREE.BoxGeometry(w, h, d, subdiv, subdiv, subdiv);
    this.push(spec, this.place(g, x, y0 + h / 2, z, ry));
  }

  /** Box between two corners (axis-aligned in room space). */
  slab(spec: MatSpec, x0: number, y0: number, z0: number, x1: number, y1: number, z1: number) {
    this.box(spec, (x0 + x1) / 2, Math.min(y0, y1), (z0 + z1) / 2, Math.abs(x1 - x0), Math.abs(y1 - y0), Math.abs(z1 - z0));
  }

  cyl(spec: MatSpec, x: number, y0: number, z: number, rTop: number, rBot: number, h: number, seg = 16, open = false) {
    const g = new THREE.CylinderGeometry(rTop, rBot, h, seg, 1, open);
    this.push(spec, this.place(g, x, y0 + h / 2, z));
  }

  /** Lathe around a vertical axis: profile [radius, y] pairs, bottom to top. */
  lathe(spec: MatSpec, x: number, y0: number, z: number, profile: [number, number][], seg = 20) {
    const g = new THREE.LatheGeometry(profile.map(([r, y]) => new THREE.Vector2(r, y)), seg);
    this.push(spec, this.place(g, x, y0, z));
  }

  sphere(spec: MatSpec, x: number, y: number, z: number, r: number, sx = 1, sy = 1, sz = 1, seg = 12) {
    const g = new THREE.SphereGeometry(r, seg, Math.max(6, seg >> 1));
    g.scale(sx, sy, sz);
    this.push(spec, this.place(g, x, y, z));
  }

  torus(spec: MatSpec, x: number, y: number, z: number, R: number, r: number, rx = Math.PI / 2, ry = 0, arc = Math.PI * 2) {
    const g = new THREE.TorusGeometry(R, r, 6, 20, arc);
    this.push(spec, this.place(g, x, y, z, ry, rx));
  }

  /** Flat panel facing +z (ry rotates it), centred at (x, y, z), w x h; uv from an atlas region or 0..1. */
  panel(spec: MatSpec, x: number, y: number, z: number, w: number, h: number, ry = 0, region?: AtlasRegion, rx = 0, segX = 1, segY = 1) {
    const g = new THREE.PlaneGeometry(w, h, segX, segY);
    if (region) {
      const uv = g.getAttribute('uv') as THREE.BufferAttribute;
      for (let i = 0; i < uv.count; i++) uv.setXY(i, region.u0 + (region.u1 - region.u0) * uv.getX(i), region.v0 + (region.v1 - region.v0) * uv.getY(i));
    }
    this.push(spec, this.place(g, x, y, z, ry, rx), { boxMap: !region && !spec.atlas && Boolean(spec.pbr) });
  }

  /** Horizontal plane (floor faces up, ceiling faces down), subdivided so the baked AO has vertices to vary. */
  floor(spec: MatSpec, x0: number, z0: number, x1: number, z1: number, y: number, up = true, cell = 0.3) {
    const w = x1 - x0, d = z1 - z0;
    const g = new THREE.PlaneGeometry(w, d, Math.max(1, Math.round(w / cell)), Math.max(1, Math.round(d / cell)));
    this.push(spec, this.place(g, (x0 + x1) / 2, y, (z0 + z1) / 2, 0, up ? -Math.PI / 2 : Math.PI / 2));
  }

  /** Vertical wall from (x0, z0) to (x1, z1) facing its left side as you walk from 0 to 1 when `flip` is false. */
  wall(spec: MatSpec, x0: number, z0: number, x1: number, z1: number, y0: number, y1: number, facing: [number, number], cell = 0.3) {
    const L = Math.hypot(x1 - x0, z1 - z0);
    if (L < 1e-3 || y1 <= y0) return;
    const g = new THREE.PlaneGeometry(L, y1 - y0, Math.max(1, Math.round(L / cell)), Math.max(1, Math.round((y1 - y0) / cell)));
    // PlaneGeometry faces +z: rotate so its normal is `facing`
    const ry = Math.atan2(facing[0], facing[1]);
    this.push(spec, this.place(g, (x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2, ry));
  }

  /** Flat polygon at height y (room space, [x, z] points, any winding), facing up or down. */
  poly(spec: MatSpec, pts: [number, number][], y: number, up = true) {
    const shape = new THREE.Shape(pts.map(([x, z]) => new THREE.Vector2(x, -z)));
    const g = new THREE.ShapeGeometry(shape);
    // shape is in the XY plane with y = -z: lay it down
    g.rotateX(-Math.PI / 2);
    if (!up) {
      const ix = g.index!.array as Uint16Array | Uint32Array;
      for (let i = 0; i < ix.length; i += 3) [ix[i + 1], ix[i + 2]] = [ix[i + 2], ix[i + 1]];
      const n = g.getAttribute('normal') as THREE.BufferAttribute;
      for (let i = 0; i < n.count; i++) n.setXYZ(i, 0, -1, 0);
    }
    g.translate(0, y, 0);
    this.push(spec, g, { boxMap: true });
  }

  /** Extruded outline (e.g. a wall with an arched opening): shape in (u, v) metres, extruded by depth along +w,
   *  then placed with the shape's u along `ry` at (x, y, z). */
  extrude(spec: MatSpec, shape: THREE.Shape, depth: number, x: number, y: number, z: number, ry = 0) {
    const g = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: false, curveSegments: 16 });
    g.translate(0, 0, -depth / 2);
    this.push(spec, this.place(g, x, y, z, ry), { boxMap: true });
  }

  /** Arbitrary prepared geometry (already in room space). */
  geo(spec: MatSpec, g: THREE.BufferGeometry, opts: { boxMap?: boolean; ao?: boolean } = {}) {
    this.push(spec, g, opts);
  }

  /** Merge into one mesh per material and add to `parent`. Returns the number of draw calls. */
  flush(parent: THREE.Object3D): number {
    let n = 0;
    for (const { spec, geos } of this.parts.values()) {
      const merged = mergeGeometries(geos, false);
      geos.forEach((g) => g.dispose());
      if (!merged) continue;
      merged.computeBoundingSphere();
      const mesh = new THREE.Mesh(merged, material(spec, this.atlas?.texture));
      mesh.castShadow = spec.castShadow ?? !(spec.transparent || spec.emissive);
      mesh.receiveShadow = !spec.emissive;
      mesh.matrixAutoUpdate = false;
      parent.add(mesh);
      n++;
    }
    this.parts.clear();
    return n;
  }
}

// ---------------------------------------------------------------- canvas painting helpers

export const CN_FONT = '"PingFang SC","Hiragino Sans GB","Noto Sans CJK SC","Noto Sans SC","Microsoft YaHei","Heiti SC",sans-serif';
export const CN_SERIF = '"Songti SC","STSong","Noto Serif CJK SC","Noto Serif SC","SimSun",serif';
export const EN_FONT = '"Helvetica Neue",Helvetica,Arial,sans-serif';

/** Fit text into a max width by shrinking the font. */
export function fitText(c: CanvasRenderingContext2D, text: string, x: number, y: number, maxW: number, font: (px: number) => string, px: number) {
  let p = px;
  c.font = font(p);
  while (c.measureText(text).width > maxW && p > 8) {
    p -= 1;
    c.font = font(p);
  }
  c.fillText(text, x, y);
}

/** Subtle print grain and edge darkening so boards do not look flat-rendered. */
export function ageSurface(c: CanvasRenderingContext2D, w: number, h: number, amount = 0.08, seed = 1) {
  let s = seed * 9301 + 49297;
  const rnd = () => ((s = (s * 9301 + 49297) % 233280) / 233280);
  c.save();
  for (let i = 0; i < (w * h) / 900; i++) {
    c.fillStyle = `rgba(${rnd() < 0.5 ? '0,0,0' : '255,255,255'},${amount * rnd() * 0.5})`;
    c.fillRect(rnd() * w, rnd() * h, 1 + rnd() * 2, 1 + rnd() * 2);
  }
  const g = c.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.3, w / 2, h / 2, Math.max(w, h) * 0.75);
  g.addColorStop(0, 'rgba(0,0,0,0)');
  g.addColorStop(1, `rgba(40,30,20,${amount})`);
  c.fillStyle = g;
  c.fillRect(0, 0, w, h);
  c.restore();
}

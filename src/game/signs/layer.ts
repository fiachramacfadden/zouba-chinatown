import * as THREE from 'three';
import { buildSign, type BuiltSign, type Q } from './build';
import { faceMaterial, faceTextures, glowMaterial, neonMaterial, hardwareMaterial, lampMaterial, SIGN_NIGHT, type FaceTextures } from './materials';
import { paintFace, paintFaceSteps, type FaceTex } from './paint';
import type { SignSpec } from './spec';
import { bakedUrl, hasBakedAtlas, isBaking, loadTexture } from '../ktx';

/**
 * Every shop sign of the district.
 *
 * Far (beyond NEAR[1] m): the far level of every sign merged into one face mesh and one hardware
 * mesh per ground cell; all faces share ONE atlas, painted a few faces a frame after the world is
 * up (a face shows its ground colour until its turn). Paper notices and door plaques have no far
 * level: they exist only near.
 * Near: a sign within NEAR[1] m gets its own face textures (albedo, normal, ORM) at street
 * resolution, within NEAR[0] m at close-up resolution, painted in steps of a few milliseconds
 * across frames, and its level-1 or level-0 geometry; its triangles in the far meshes are
 * collapsed meanwhile. Textures are freed when the sign falls back.
 */
export interface SignPlacement {
  spec: SignSpec;
  w: number;
  h: number;
  m: THREE.Matrix4;
}
interface Item extends SignPlacement {
  x: number;
  z: number;
  built: BuiltSign | null;
  /** atlas rectangle of the face in the far atlas, pixels */
  rect: [number, number, number, number] | null;
  cell: Cell | null;
  /** vertex ranges in the cell's far meshes, with the positions to put back */
  fr: [number, number];
  hr: [number, number];
  level: number;
  near: { level: number; meshes: THREE.Mesh[]; tex: FaceTextures; mat: THREE.Material } | null;
}
interface Cell { face: THREE.Mesh | null; hw: THREE.Mesh | null; facePos: Float32Array | null; hwPos: Float32Array | null; minX: number; maxX: number; minZ: number; maxZ: number }

export interface SignLayerOpts {
  /** low graphics tier: no close-up level, a smaller far atlas */
  low?: boolean;
}
const NO_FAR = (s: SignSpec) => s.type === 'small' || (s.type === 'pillar' && s.variant === 'plaque');
const finishOf = (s: SignSpec) => (s.type === 'lightbox' || (s.type === 'vertical' && s.variant === 'box') || s.type === 'banner' ? 'plastic' : s.type === 'pillar' || (s.type === 'letters' && s.variant === 'plaster') ? 'concrete' : 'castpaint');
const twoSided = (s: SignSpec) => s.type === 'valance' || s.type === 'banner' || s.type === 'small';
const tris = (g: THREE.BufferGeometry | null) => (g ? (g.index ? g.index.count : g.attributes.position.count) / 3 : 0);

export class SignLayer {
  readonly group = new THREE.Group();
  /** camera distances (m) inside which a sign is at level 0 and level 1 */
  readonly NEAR: [number, number];
  /** pixels per metre of the near levels */
  readonly PPM: [number, number];
  private items: Item[] = [];
  private cells: Cell[] = [];
  private atlas: THREE.Texture | null = null;
  /** the far atlas came from the bake: nothing to paint */
  private farBaked = false;
  private farName = '';
  private atlasPx: Uint8Array | null = null;
  private farPpm = 0;
  private job: { it: Item; level: number; gen: Generator<void, FaceTex, void> } | null = null;
  private raf = 0;
  private last = 0;
  private farQueue: Item[] = [];
  private farDirty = 0;
  private lodScale = 1;
  private low: boolean;
  stats = { signs: 0, byType: {} as Record<string, number>, farTris: 0, farAtlas: '', farAtlasBytes: 0, farPpm: 0, nearSigns: 0, nearBytes: 0, nearBytesPeak: 0, nearTris: 0, lodTris: [0, 0, 0], farPainted: 0 };

  constructor(o: SignLayerOpts = {}) {
    this.low = !!o.low;
    this.NEAR = this.low ? [0, 14] : [7, 22];
    this.PPM = this.low ? [150, 110] : [300, 140];
    this.group.name = 'shop-signs';
  }

  add(p: SignPlacement) {
    const e = p.m.elements;
    this.items.push({ ...p, x: e[12], z: e[14], built: null, rect: null, cell: null, fr: [0, 0], hr: [0, 0], level: 2, near: null });
  }

  /** Builds the far meshes and the (still unpainted) far atlas. */
  finish() {
    const S = this.stats;
    S.signs = this.items.length;
    for (const it of this.items) {
      const k = it.spec.type + (it.spec.variant ? '/' + it.spec.variant : '');
      S.byType[k] = (S.byType[k] ?? 0) + 1;
      it.built = buildSign(it.spec, it.w, it.h);
    }
    // ---- far atlas: every face at one scale, shelf-packed
    const far = this.items.filter((it) => !NO_FAR(it.spec));
    const AW = this.low ? 1024 : 2048, AH = this.low ? 2048 : 2048, PAD = 2;
    const area = far.reduce((a, it) => a + it.built!.faceW * (it.built!.faceH / 0.92), 0);
    let ppm = Math.min(48, Math.sqrt((AW * AH * 0.86) / Math.max(1e-6, area)));
    const sizes = (pp: number) => far.map((it) => [Math.max(4, Math.round(it.built!.faceW * pp)), Math.max(4, Math.round((it.built!.faceH * pp) / 0.92))] as [number, number]);
    const order = far.map((_, i) => i);
    const pack = (pp: number): [number, number, number, number][] | null => {
      const sz = sizes(pp), out: [number, number, number, number][] = [];
      order.sort((a, b) => sz[b][1] - sz[a][1]);
      let x = PAD, y = PAD, row = 0;
      for (const i of order) {
        const [w, h] = sz[i];
        if (w + PAD * 2 > AW) return null;
        if (x + w + PAD > AW) { x = PAD; y += row + PAD; row = 0; }
        if (y + h + PAD > AH) return null;
        out[i] = [x, y, w, h];
        x += w + PAD;
        row = Math.max(row, h);
      }
      return out;
    };
    let rects = pack(ppm);
    for (let n = 0; !rects && n < 40; n++) rects = pack((ppm *= 0.95));
    if (!rects) rects = far.map(() => [0, 0, 4, 4]);
    this.farPpm = ppm;
    far.forEach((it, i) => (it.rect = rects![i]));
    // The far atlas is fixed by the source tree (the signs, their places, the packing): the bake keeps a
    // compressed copy (`npm run textures:bake`), a quarter of the memory, and then no far face is painted here.
    this.farName = `signs-far-${AW}x${AH}`;
    this.farBaked = hasBakedAtlas(this.farName);
    const px = (this.atlasPx = this.farBaked ? new Uint8Array(4) : new Uint8Array(AW * AH * 4));
    const col = new THREE.Color();
    for (const it of this.farBaked ? [] : far) {
      // until its face is painted a sign shows its ground colour
      col.set(it.spec.bg).convertLinearToSRGB();
      const [rx, ry, rw, rh] = it.rect!;
      const r = col.r * 255, g = col.g * 255, b = col.b * 255;
      for (let y = Math.max(0, ry - PAD); y < Math.min(AH, ry + rh + PAD); y++)
        for (let x = Math.max(0, rx - PAD); x < Math.min(AW, rx + rw + PAD); x++) { const k = (y * AW + x) * 4; px[k] = r; px[k + 1] = g; px[k + 2] = b; px[k + 3] = 0; }
    }
    const tex = (this.atlas = this.farBaked ? loadTexture(bakedUrl(this.farName)) : new THREE.DataTexture(px, AW, AH, THREE.RGBAFormat));
    tex.colorSpace = THREE.SRGBColorSpace;
    if (!this.farBaked) tex.generateMipmaps = true;
    tex.minFilter = THREE.LinearMipmapLinearFilter;
    tex.magFilter = THREE.LinearFilter;
    tex.anisotropy = 4;
    if (!this.farBaked) tex.needsUpdate = true;
    S.farAtlas = `${AW}x${AH}`;
    S.farAtlasBytes = Math.round(AW * AH * 4 * 1.33);
    S.farPpm = +ppm.toFixed(1);
    // ---- far meshes per ground cell
    const CELL = 64;
    const buckets = new Map<string, Item[]>();
    for (const it of far) {
      const k = `${Math.floor(it.x / CELL)},${Math.floor(it.z / CELL)}`;
      let l = buckets.get(k);
      if (!l) buckets.set(k, (l = []));
      l.push(it);
    }
    const faceMat = faceMaterial({ tex: { albedo: tex as THREE.DataTexture, normal: null, orm: null, bytes: 0 }, level: 2, side: THREE.DoubleSide, transmit: true });
    faceMat.name = 'sign:face:far';
    const hwMat = hardwareMaterial(2);
    const v = new THREE.Vector3(), nm = new THREE.Matrix3();
    for (const list of buckets.values()) {
      const fp: number[] = [], fn: number[] = [], fu: number[] = [], fi: number[] = [];
      const hp: number[] = [], hn: number[] = [], hu: number[] = [], hi: number[] = [];
      const cell: Cell = { face: null, hw: null, facePos: null, hwPos: null, minX: Infinity, maxX: -Infinity, minZ: Infinity, maxZ: -Infinity };
      for (const it of list) {
        it.cell = cell;
        cell.minX = Math.min(cell.minX, it.x); cell.maxX = Math.max(cell.maxX, it.x); cell.minZ = Math.min(cell.minZ, it.z); cell.maxZ = Math.max(cell.maxZ, it.z);
        const g = it.built!.lod(2);
        nm.getNormalMatrix(it.m);
        const push = (geo: THREE.BufferGeometry | null, P: number[], N: number[], U: number[], I: number[], rect: [number, number, number, number] | null): [number, number] => {
          if (!geo) return [P.length / 3, 0];
          const base = P.length / 3, gp = geo.attributes.position, gn = geo.attributes.normal, gu = geo.attributes.uv;
          for (let i = 0; i < gp.count; i++) {
            v.fromBufferAttribute(gp, i).applyMatrix4(it.m); P.push(v.x, v.y, v.z);
            v.fromBufferAttribute(gn, i).applyMatrix3(nm).normalize(); N.push(v.x, v.y, v.z);
            if (rect) U.push((rect[0] + gu.getX(i) * rect[2]) / AW, (rect[1] + gu.getY(i) * rect[3]) / AH);
            else U.push(gu.getX(i), gu.getY(i));
          }
          const ix = geo.index!;
          for (let i = 0; i < ix.count; i++) I.push(base + ix.getX(i));
          S.farTris += ix.count / 3;
          return [base, gp.count];
        };
        it.fr = push(g.face, fp, fn, fu, fi, it.rect);
        it.hr = push(g.hw, hp, hn, hu, hi, null);
      }
      const mk = (P: number[], N: number[], U: number[], I: number[], mat: THREE.Material, name: string) => {
        if (!P.length) return null;
        const geo = new THREE.BufferGeometry();
        geo.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
        geo.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3));
        geo.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2));
        geo.setIndex(P.length / 3 > 65535 ? new THREE.Uint32BufferAttribute(I, 1) : new THREE.Uint16BufferAttribute(I, 1));
        geo.computeBoundingSphere();
        const m = new THREE.Mesh(geo, mat);
        m.name = name;
        m.matrixAutoUpdate = false;
        m.castShadow = false;
        m.receiveShadow = true;
        // ranges of this mesh are collapsed and restored as signs come near: the page copy must stay
        m.userData.keepArrays = true;
        this.group.add(m);
        return m;
      };
      cell.face = mk(fp, fn, fu, fi, faceMat, 'signs-far');
      cell.hw = mk(hp, hn, hu, hi, hwMat, 'signs-far-hw');
      cell.facePos = cell.face ? new Float32Array(cell.face.geometry.attributes.position.array) : null;
      cell.hwPos = cell.hw ? new Float32Array(cell.hw.geometry.attributes.position.array) : null;
      this.cells.push(cell);
    }
    this.farQueue = this.farBaked ? [] : far.slice();
    for (const q of [0, 1, 2] as Q[]) S.lodTris[q] = 0;
    (window as unknown as { __signStats?: unknown; __signLayer?: unknown }).__signStats = S;
    (window as unknown as { __signLayer?: unknown }).__signLayer = this;
    this.tick();
  }

  /** triangles of every sign at a level (measures; builds the geometry of that level for all signs) */
  measure(q: Q): number {
    let n = 0;
    for (const it of this.items) { const g = it.built!.lod(q); n += tris(g.face) + tris(g.hw) + tris(g.lamp) + tris(g.neon ?? null) + tris(g.glow ?? null); if (q < 2 && !it.near) it.built!.free(); }
    return (this.stats.lodTris[q] = n);
  }

  setLodScale(k: number) { this.lodScale = k; }

  /** Called every few frames with the camera position. */
  update(cx: number, cz: number) {
    const far = 260 * this.lodScale;
    for (const c of this.cells) {
      const dx = Math.max(c.minX - cx, 0, cx - c.maxX), dz = Math.max(c.minZ - cz, 0, cz - c.maxZ);
      const vis = dx * dx + dz * dz < far * far;
      if (c.face) c.face.visible = vis;
      // the far level's boxes and edges are not worth drawing beyond the next block
      if (c.hw) c.hw.visible = dx * dx + dz * dz < (far * 0.35) * (far * 0.35);
    }
    // the sign that most needs a better level than it has
    let best: Item | null = null, bestD = Infinity, bestLevel = 2;
    const [r0, r1] = this.NEAR;
    this.farQueue.sort((a, b) => Math.hypot(b.x - cx, b.z - cz) - Math.hypot(a.x - cx, a.z - cz)); // nearest last (popped first)
    for (const it of this.items) {
      const d = Math.hypot(it.x - cx, it.z - cz);
      if (d > r1 + 6 && it.level === 2) continue;
      const want = d < (it.level === 0 ? r0 + 1.5 : r0) ? 0 : d < (it.level <= 1 ? r1 + 3 : r1) ? 1 : 2;
      if (want === it.level) continue;
      if (want === 2) { this.drop(it); continue; }
      if (this.job?.it === it && this.job.level === want) continue;
      if (d < bestD) { bestD = d; best = it; bestLevel = want; }
    }
    if (best && !this.job) {
      const b = best.built!;
      this.job = { it: best, level: bestLevel, gen: paintFaceSteps(best.spec, b.faceW, b.faceH, { ppm: this.PPM[bestLevel] }) };
    }
    this.tick();
  }

  private tick = () => {
    if (this.raf) return;
    if (!this.job && !this.farQueue.length && !this.farDirty) return;
    this.raf = requestAnimationFrame(() => {
      this.raf = 0;
      const t0 = performance.now();
      // a fixed slice at speed; at a low frame rate a share of the frame, so painting still gets done
      const budget = Math.min(40, Math.max(3.5, (t0 - this.last) * 0.2));
      this.last = t0;
      if (this.job) {
        // a near face: a few milliseconds of painting a frame
        for (;;) {
          const r = this.job.gen.next();
          if (r.done) { this.promote(this.job.it, this.job.level, r.value); this.job = null; break; }
          if (performance.now() - t0 > budget) break;
        }
      } else if (this.farQueue.length) {
        while (this.farQueue.length && performance.now() - t0 < budget) this.paintFar(this.farQueue.pop()!);
        if (!this.farQueue.length || ++this.farDirty >= 90) { this.atlas!.needsUpdate = true; this.farDirty = 0; }
        if (!this.farQueue.length) this.farDone();
      } else if (this.farDirty) { this.atlas!.needsUpdate = true; this.farDirty = 0; }
      this.tick();
    });
  };

  /** Every far face is painted: in a bake run, the atlas's texels go to the bake script (raw, as the car paint). */
  private farDone() {
    if (!isBaking() || !this.atlasPx || this.farBaked) return;
    const img = this.atlas!.image as { width: number; height: number };
    const w = window as unknown as { __zbBakeData?: Record<string, { w: number; h: number; data: Uint8ClampedArray }> };
    (w.__zbBakeData ??= {})[this.farName] = { w: img.width, h: img.height, data: new Uint8ClampedArray(this.atlasPx.buffer) };
  }

  private paintFar(it: Item) {
    const b = it.built!, [rx, ry, rw, rh] = it.rect!;
    const t = paintFace(it.spec, b.faceW, b.faceH, { ppm: rw / b.faceW, flatLetters: true, albedoOnly: true });
    const px = this.atlasPx!, AW = this.atlas!.image.width;
    const w = Math.min(rw, t.w), h = Math.min(rh, t.h);
    for (let y = 0; y < rh; y++) {
      const sy = Math.min(h - 1, y);
      for (let x = 0; x < rw; x++) {
        const k = ((ry + y) * AW + rx + x) * 4, s = (sy * t.w + Math.min(w - 1, x)) * 4;
        px[k] = t.albedo[s]; px[k + 1] = t.albedo[s + 1]; px[k + 2] = t.albedo[s + 2]; px[k + 3] = t.albedo[s + 3];
      }
    }
    this.stats.farPainted++;
  }

  private collapse(it: Item, on: boolean) {
    const c = it.cell;
    if (!c) return;
    const set = (mesh: THREE.Mesh | null, keep: Float32Array | null, [a, n]: [number, number]) => {
      if (!mesh || !keep || !n) return;
      const attr = mesh.geometry.attributes.position as THREE.BufferAttribute, arr = attr.array as Float32Array;
      if (on) arr.fill(0, a * 3, (a + n) * 3);
      else arr.set(keep.subarray(a * 3, (a + n) * 3), a * 3);
      attr.needsUpdate = true;
    };
    set(c.face, c.facePos, it.fr);
    set(c.hw, c.hwPos, it.hr);
  }

  private promote(it: Item, level: number, t: FaceTex) {
    const old = it.near;
    const tex = faceTextures(t);
    const mat = faceMaterial({ tex, level: level as 0 | 1, finish: finishOf(it.spec), side: twoSided(it.spec) ? THREE.DoubleSide : THREE.FrontSide, transmit: finishOf(it.spec) === 'plastic' && it.spec.lit });
    const g = it.built!.lod(level as Q), meshes: THREE.Mesh[] = [];
    const add = (geo: THREE.BufferGeometry | null, m: THREE.Material, shadow: boolean) => {
      if (!geo) return;
      const mesh = new THREE.Mesh(geo, m);
      mesh.name = 'sign-near';
      mesh.matrixAutoUpdate = false;
      mesh.matrix.copy(it.m);
      mesh.matrixWorldNeedsUpdate = true;
      mesh.castShadow = shadow;
      mesh.receiveShadow = true;
      mesh.userData.keepArrays = true;
      this.group.add(mesh);
      meshes.push(mesh);
    };
    add(g.face, mat, it.spec.type !== 'small');
    add(g.hw, hardwareMaterial(level as 0 | 1), true);
    add(g.lamp, lampMaterial(), false);
    if (g.neon && it.built!.neonColor) add(g.neon, neonMaterial(it.built!.neonColor), false);
    if (g.glow && it.built!.glowColor) { add(g.glow, glowMaterial(it.built!.glowColor), false); meshes[meshes.length - 1].renderOrder = 2; meshes[meshes.length - 1].receiveShadow = false; }
    if (!old) this.collapse(it, true);
    else this.release(old);
    it.near = { level, meshes, tex, mat };
    it.level = level;
    const S = this.stats;
    S.nearSigns += old ? 0 : 1;
    S.nearBytes += tex.bytes;
    S.nearBytesPeak = Math.max(S.nearBytesPeak, S.nearBytes);
    S.nearTris += meshes.reduce((n, m) => n + tris(m.geometry), 0);
  }

  private release(n: NonNullable<Item['near']>) {
    for (const m of n.meshes) { this.group.remove(m); this.stats.nearTris -= tris(m.geometry); }
    n.tex.albedo.dispose(); n.tex.normal?.dispose(); n.tex.orm?.dispose();
    n.mat.dispose();
    this.stats.nearBytes -= n.tex.bytes;
  }

  private drop(it: Item) {
    if (this.job?.it === it) this.job = null;
    if (it.near) { this.release(it.near); it.near = null; this.stats.nearSigns--; this.collapse(it, false); it.built!.free(); }
    it.level = 2;
  }

  /** Paints everything now for a camera position (screenshots and tests; blocks for seconds). */
  flush(cx: number, cz: number) {
    while (this.farQueue.length) this.paintFar(this.farQueue.pop()!);
    if (!this.farBaked) this.atlas!.needsUpdate = true;
    this.farDirty = 0;
    this.farDone();
    for (let n = 0; n < 400; n++) {
      this.update(cx, cz);
      if (!this.job) break;
      for (;;) { const r = this.job.gen.next(); if (r.done) { this.promote(this.job.it, this.job.level, r.value); this.job = null; break; } }
    }
  }

  /** follow the game's night */
  setNight(n: number) { SIGN_NIGHT.value = n; }
}

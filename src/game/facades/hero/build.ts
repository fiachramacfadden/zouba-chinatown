import * as THREE from 'three';
import { buildFar } from './far';
import { Buf, type PackedBuf, geometryFromPacked, packedBytes, packedTransfer } from './geo';
import { decalMaterial, floorMaterial, glassMaterial, glowMaterial, heroTextureBytes, interiorMaterial, paintedMaterial } from './materials';
import { tilePair } from './roof';
import type { HeroLod, HeroUnit } from './types';
import { buildUpper } from './upper';
import { weatherBufs } from './weather';
import * as parts from './parts';

// One hero shophouse unit at one level of detail, from its HeroUnit record.
//   lod 0  hero: every slat, leaf and tile; baked occlusion with 14 rays; fine weathering shader
//   lod 1  near: same parts with fewer segments, no undersides, 8 rays
//   lod 2  mid:  walls, mouldings, leaves as slabs with painted louvres; coarse shader (no mask texture)
//   lod 3  far:  one box per storey with the openings sunk in, vertex paint only
// The group's frame is the unit's: x along the front, y up, z out to the street, origin on the street
// at the middle of the front wall line.
//
// Two stages. buildHeroData() is arithmetic only (no textures, no page): it runs in a worker
// (pool.ts) and returns packed arrays. assembleHeroUnit() hangs materials on them on the main thread.

export interface HeroLight { x: number; y: number; z: number; color: string; power: number; range: number }
/** parts that are placed many times: built once where the meshes are made */
export interface HeroExtra { kind: 'tiles'; tw: number; tileL: number; lod: HeroLod; count: number; matrices: Float32Array; colors: Float32Array }
export interface HeroStats { lod: HeroLod; tris: number; draws: number; byPart: Record<string, number>; weatherMs: number; buildMs: number; textureMB: number; bufferMB: number }
export interface HeroData { id: string; lod: HeroLod; under: string; bufs: PackedBuf[]; extras: HeroExtra[]; lights: HeroLight[]; weatherMs: number; buildMs: number }
export interface HeroBuilt { group: THREE.Group; lights: HeroLight[]; stats: HeroStats }

export interface Bufs { plaster: Buf; timber: Buf; metal: Buf; clay: Buf; glass: Buf; interior: Buf; glow: Buf; floor: Buf; decal: Buf }

export function buildHeroData(u: HeroUnit, lod: HeroLod, opts: { signs?: boolean } = {}): HeroData {
  const t0 = performance.now();
  const B: Bufs = { plaster: new Buf('plaster'), timber: new Buf('timber'), metal: new Buf('metal'), clay: new Buf('clay'), glass: new Buf('glass'), interior: new Buf('interior'), glow: new Buf('glow'), floor: new Buf('floor'), decal: new Buf('decal') };
  const lights: HeroLight[] = [];
  const extras: HeroExtra[] = [];
  // plaster under a century of limewash and paint has no sharp arris left; gloss-painted joinery keeps a little
  B.plaster.soft = 0.4;
  B.timber.soft = 0.22;

  if (lod === 3) buildFar(B.plaster, u);
  else {
    const up = buildUpper(B.plaster, u, lod);
    parts.buildAll(B, u, lod, up, lights, extras, opts);
  }

  // occlusion and weathering from the unit's own geometry
  let weatherMs = 0;
  if (lod <= 2) {
    const occ = [B.plaster, B.timber, B.metal, B.clay, B.floor, B.interior];
    const w = weatherBufs([B.plaster, B.timber, B.metal, B.clay, B.floor], occ, { age: u.age, seed: u.seed, rays: lod === 0 ? 14 : lod === 1 ? 8 : 5 }, [B.interior]);
    weatherMs = w.ms;
  }
  const bufs: PackedBuf[] = [];
  for (const b of [B.plaster, B.timber, B.metal, B.clay, B.floor, B.interior, B.glow, B.decal, B.glass]) if (b.tris) bufs.push(b.pack());
  return { id: u.id, lod, under: u.paint.wallUnder, bufs, extras, lights, weatherMs, buildMs: Math.round(performance.now() - t0) };
}

/** the array buffers of a HeroData, to hand over to another thread without copying */
export function heroDataTransfer(d: HeroData): ArrayBuffer[] {
  const out: ArrayBuffer[] = [];
  for (const b of d.bufs) out.push(...packedTransfer(b));
  for (const e of d.extras) out.push(e.matrices.buffer as ArrayBuffer, e.colors.buffer as ArrayBuffer);
  return out;
}

/** material, shadow casting and draw order of each buffer */
export function heroMaterialFor(name: string, fine: boolean, under?: string): { mat: THREE.Material; shadow: boolean; order: number } {
  switch (name) {
    case 'plaster': return { mat: paintedMaterial('plaster', fine, fine && under ? { under } : {}), shadow: true, order: 0 };
    case 'timber': return { mat: paintedMaterial('timber', fine, { side: THREE.DoubleSide }), shadow: true, order: 0 };
    case 'metal': return { mat: paintedMaterial('metal', fine, { side: THREE.DoubleSide }), shadow: true, order: 0 };
    case 'clay': return { mat: paintedMaterial('clay', fine), shadow: true, order: 0 };
    case 'floor': return { mat: floorMaterial(), shadow: true, order: 0 };
    case 'interior': return { mat: interiorMaterial(), shadow: true, order: 0 };
    case 'glow': return { mat: glowMaterial(), shadow: false, order: 0 };
    case 'decal': return { mat: decalMaterial(), shadow: false, order: 2 };
    default: return { mat: glassMaterial(), shadow: false, order: 3 };
  }
}

const tileGeo = new Map<string, THREE.BufferGeometry>();
/** the roof tiles of a unit as one instanced mesh; the tile pair is shared by every unit with that tile size */
export function tilesMesh(e: HeroExtra): THREE.InstancedMesh {
  const k = `${e.tw.toFixed(4)}:${e.tileL}:${e.lod}`;
  let geo = tileGeo.get(k);
  if (!geo) { geo = tilePair(e.tw, e.tileL, e.lod); tileGeo.set(k, geo); }
  const im = new THREE.InstancedMesh(geo, paintedMaterial('clay', true), e.count);
  im.instanceMatrix = new THREE.InstancedBufferAttribute(e.matrices, 16);
  im.instanceColor = new THREE.InstancedBufferAttribute(e.colors, 3);
  im.count = e.count;
  im.castShadow = true;
  im.receiveShadow = true;
  im.name = 'hero:tiles';
  im.computeBoundingSphere();
  return im;
}

/** `lean`: the page keeps no copy of the vertex arrays once they are on the graphics card (the street; not the workshop, which reads them back) */
export function assembleHeroUnit(d: HeroData, lean = false): HeroBuilt {
  const group = new THREE.Group();
  group.name = `hero:${d.id}:L${d.lod}`;
  const fine = d.lod <= 1;
  let bytes = 0;
  const byPart: Record<string, number> = {};
  let tris = 0, draws = 0;
  for (const b of d.bufs) {
    const { mat, shadow, order } = heroMaterialFor(b.name, fine, d.under);
    const m = new THREE.Mesh(geometryFromPacked(b, { lean }), mat);
    m.name = `hero:${b.name}`;
    m.castShadow = shadow;
    m.receiveShadow = true;
    if (!shadow) m.userData.noShadow = true;
    m.renderOrder = order;
    group.add(m);
    bytes += packedBytes(b);
    byPart[m.name] = Math.round(b.n / 3);
    tris += b.n / 3;
    draws++;
  }
  for (const e of d.extras) {
    const im = tilesMesh(e);
    group.add(im);
    const g = im.geometry, n = ((g.index ? g.index.count : g.attributes.position.count) / 3) * e.count;
    byPart[im.name] = Math.round(n);
    tris += n;
    draws++;
    bytes += e.matrices.byteLength + e.colors.byteLength;
  }
  return { group, lights: d.lights, stats: { lod: d.lod, tris: Math.round(tris), draws, byPart, weatherMs: d.weatherMs, buildMs: d.buildMs, textureMB: +(heroTextureBytes() / 1048576).toFixed(1), bufferMB: +(bytes / 1048576).toFixed(2) } };
}

export function buildHeroUnit(u: HeroUnit, lod: HeroLod, opts: { signs?: boolean } = {}): HeroBuilt {
  return assembleHeroUnit(buildHeroData(u, lod, opts));
}

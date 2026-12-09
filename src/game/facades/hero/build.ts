import * as THREE from 'three';
import { buildFar } from './far';
import { Buf } from './geo';
import { decalMaterial, floorMaterial, glassMaterial, glowMaterial, heroTextureBytes, interiorMaterial, paintedMaterial } from './materials';
import type { HeroLod, HeroUnit } from './types';
import { buildUpper } from './upper';
import { weatherBufs, weatherBufsAsync, type WeatherOpts } from './weather';
import * as parts from './parts';

// One hero shophouse unit at one level of detail, from its HeroUnit record.
//   lod 0  hero: every slat, leaf and tile; baked occlusion with 14 rays; fine weathering shader
//   lod 1  near: same parts with fewer segments, no undersides, 8 rays
//   lod 2  mid:  walls, mouldings, leaves as slabs with painted louvres; coarse shader (no mask texture)
//   lod 3  far:  one box per storey with the openings sunk in, vertex paint only
// The group's frame is the unit's: x along the front, y up, z out to the street, origin on the street
// at the middle of the front wall line.

export interface HeroLight { x: number; y: number; z: number; color: string; power: number; range: number }
export interface HeroBuilt {
  group: THREE.Group;
  lights: HeroLight[];
  stats: { lod: HeroLod; tris: number; draws: number; byPart: Record<string, number>; weatherMs: number; buildMs: number; textureMB: number; bufferMB: number };
}

export interface Bufs { plaster: Buf; timber: Buf; metal: Buf; clay: Buf; glass: Buf; interior: Buf; glow: Buf; floor: Buf; decal: Buf }

interface Stage { t0: number; B: Bufs; group: THREE.Group; lights: HeroLight[]; extra: THREE.Object3D[] }

/** the unit at one level of detail, here and now (tools; the game uses buildHeroUnitAsync) */
export function buildHeroUnit(u: HeroUnit, lod: HeroLod, opts: { signs?: boolean } = {}): HeroBuilt {
  const st = geometry(u, lod, opts);
  const w = weatherArgs(st.B, u, lod);
  return meshes(st, u, lod, w ? weatherBufs(...w).ms : 0);
}

/** the same, with the occlusion and weathering pass in a worker so the street keeps running meanwhile */
export async function buildHeroUnitAsync(u: HeroUnit, lod: HeroLod, opts: { signs?: boolean } = {}): Promise<HeroBuilt> {
  const st = geometry(u, lod, opts);
  const w = weatherArgs(st.B, u, lod);
  return meshes(st, u, lod, w ? (await weatherBufsAsync(...w)).ms : 0);
}

// occlusion and weathering from the unit's own geometry (levels 0 to 2)
function weatherArgs(B: Bufs, u: HeroUnit, lod: HeroLod): [Buf[], Buf[], WeatherOpts, Buf[]] | null {
  if (lod > 2) return null;
  const occ = [B.plaster, B.timber, B.metal, B.clay, B.floor, B.interior];
  return [[B.plaster, B.timber, B.metal, B.clay, B.floor], occ, { age: u.age, seed: u.seed, rays: lod === 0 ? 14 : lod === 1 ? 8 : 5 }, [B.interior]];
}

function geometry(u: HeroUnit, lod: HeroLod, opts: { signs?: boolean }): Stage {
  const t0 = performance.now();
  const B: Bufs = { plaster: new Buf('plaster'), timber: new Buf('timber'), metal: new Buf('metal'), clay: new Buf('clay'), glass: new Buf('glass'), interior: new Buf('interior'), glow: new Buf('glow'), floor: new Buf('floor'), decal: new Buf('decal') };
  const group = new THREE.Group();
  group.name = `hero:${u.id}:L${lod}`;
  const lights: HeroLight[] = [];
  const extra: THREE.Object3D[] = [];

  if (lod === 3) buildFar(B.plaster, u);
  else {
    const up = buildUpper(B.plaster, u, lod);
    parts.buildAll(B, u, lod, up, lights, extra, opts);
  }

  return { t0, B, group, lights, extra };
}

function meshes(st: Stage, u: HeroUnit, lod: HeroLod, weatherMs: number): HeroBuilt {
  const { t0, B, group, lights, extra } = st;

  const fine = lod <= 1;
  const add = (b: Buf, mat: THREE.Material, shadow = true, order = 0) => {
    if (!b.tris) return;
    const m = new THREE.Mesh(b.geometry(), mat);
    m.name = `hero:${b.name}`;
    m.castShadow = shadow;
    m.receiveShadow = true;
    if (!shadow) m.userData.noShadow = true;
    m.renderOrder = order;
    group.add(m);
  };
  add(B.plaster, paintedMaterial('plaster', fine, { under: u.paint.wallUnder }));
  add(B.timber, paintedMaterial('timber', fine, { side: THREE.DoubleSide }));
  add(B.metal, paintedMaterial('metal', fine, { side: THREE.DoubleSide }));
  add(B.clay, paintedMaterial('clay', fine));
  add(B.floor, floorMaterial());
  add(B.interior, interiorMaterial(), true);
  add(B.glow, glowMaterial(), false);
  add(B.decal, decalMaterial(), false, 2);
  add(B.glass, glassMaterial(), false, 3);
  for (const o of extra) group.add(o);

  const byPart: Record<string, number> = {};
  let tris = 0, draws = 0, bytes = 0;
  const seen = new Set<THREE.BufferGeometry>();
  group.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh) return;
    const g = m.geometry;
    const n = ((g.index ? g.index.count : g.attributes.position.count) / 3) * ((m as unknown as THREE.InstancedMesh).isInstancedMesh ? (m as unknown as THREE.InstancedMesh).count : 1);
    byPart[m.name || 'other'] = (byPart[m.name || 'other'] ?? 0) + Math.round(n);
    tris += n;
    draws++;
    if (!seen.has(g)) {
      seen.add(g);
      for (const k in g.attributes) bytes += (g.attributes[k].array as Float32Array).byteLength;
      if (g.index) bytes += (g.index.array as Uint32Array).byteLength;
    }
    const im = m as unknown as THREE.InstancedMesh;
    if (im.isInstancedMesh) bytes += im.instanceMatrix.array.byteLength + (im.instanceColor ? im.instanceColor.array.byteLength : 0);
  });
  return { group, lights, stats: { lod, tris: Math.round(tris), draws, byPart, weatherMs, buildMs: Math.round(performance.now() - t0), textureMB: +(heroTextureBytes() / 1048576).toFixed(1), bufferMB: +(bytes / 1048576).toFixed(2) } };
}

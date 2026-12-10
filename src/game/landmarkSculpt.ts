import * as THREE from 'three';
import { ShaderConsts } from './shaderConsts';
import { textureLoader } from './ktx';
import { releaseAfterUpload } from './gpuMemory';
import { registerNightGlow } from './templeKit';

/**
 * Sculpted statuary for the hero landmarks. The meshes (three levels of detail each) and their
 * colour / normal atlases are authored offline by tools/landmarks (signed-distance sculpts, baked
 * paint, relief and occlusion); this module loads a library and merges placed copies into one mesh
 * per level of detail, so a whole tower of figures costs one draw call.
 */
interface LodRec { nv: number; ni: number; pos: Float32Array; nor: Int8Array; uv: Uint16Array; idx: Uint16Array }
interface FigRec { box: number[]; rect: [number, number, number, number, number]; lods: LodRec[] }
export interface SculptLib { name: string; atlas: [number, number]; figs: Record<string, FigRec> }

const libs = new Map<string, SculptLib>();
const pending = new Map<string, Promise<SculptLib | null>>();

export const gfxTier = (): 'low' | 'medium' | 'high' => ((window as any).__zb?.quality?.tier ?? 'medium');

/** Fetch and parse /models/landmarks/<name>.bin. Resolves null if it cannot be loaded (callers fall back to no statuary). */
export function loadSculptLib(name: string): Promise<SculptLib | null> {
  let p = pending.get(name);
  if (p) return p;
  p = fetch(`/models/landmarks/${name}.bin`)
    .then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(new Error(String(r.status)))))
    .then((buf) => {
      const hl = new DataView(buf).getUint32(0, true);
      const head = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, hl)));
      const base = 4 + hl;
      const lib: SculptLib = { name, atlas: head.atlas, figs: {} };
      for (const [id, f] of Object.entries(head.figs as Record<string, any>)) {
        lib.figs[id] = {
          box: f.box, rect: f.rect,
          lods: f.lods.map((l: any) => ({
            nv: l.nv, ni: l.ni,
            pos: new Float32Array(buf, base + l.pos, l.nv * 3), nor: new Int8Array(buf, base + l.nor, l.nv * 3),
            uv: new Uint16Array(buf, base + l.uv, l.nv * 2), idx: new Uint16Array(buf, base + l.idx, l.ni),
          })),
        };
      }
      libs.set(name, lib);
      return lib;
    })
    .catch((e) => { console.warn('landmarkSculpt: could not load', name, e); return null; });
  pending.set(name, p);
  return p;
}
export const sculptLib = (name: string) => libs.get(name) ?? null;
/** Once every landmark is built the parsed file is no longer needed. */
export function dropSculptLib(name: string) { libs.delete(name); pending.delete(name); }

const matCache = new Map<string, THREE.MeshStandardMaterial>();
/** Enamel-painted stucco: baked paint x occlusion, baked relief. Floodlit at night like the real towers. */
export function sculptMaterial(name: string): THREE.MeshStandardMaterial {
  let m = matCache.get(name);
  if (m) return m;
  const lo = gfxTier() === 'low' ? '_lo' : '';
  const L = textureLoader;
  const map = L.load(`/textures/landmarks/${name}_color${lo}.jpg`);
  map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 8;
  const normalMap = L.load(`/textures/landmarks/${name}_normal${lo}.jpg`);
  normalMap.anisotropy = 4;
  releaseAfterUpload(map); releaseAfterUpload(normalMap);
  m = new THREE.MeshStandardMaterial({ map, normalMap, normalScale: new THREE.Vector2(1.6, 1.6), roughness: 0.46, metalness: 0, envMapIntensity: 1.3, emissive: '#ffffff', emissiveMap: map, emissiveIntensity: 0 });
  m.name = 'sculpt_' + name;
  registerNightGlow(m, 0.16, 0.25); // the cornice floods (floodLights.ts) do the lighting; this is only the fill between ledges
  matCache.set(name, m);
  return m;
}

const _v = new THREE.Vector3(), _n = new THREE.Vector3(), _nm = new THREE.Matrix3();
/** Collects placed figures at one level of detail and merges them into a single mesh. */
export class SculptBatch {
  private pos: number[] = []; private nor: number[] = []; private uv: number[] = []; private idx: number[] = [];
  tris = 0;
  constructor(private lib: SculptLib, private lod: 0 | 1 | 2) {}
  /** m places the figure (its own space: feet at y=0, facing +z). mirror flips it left-right. */
  add(id: string, m: THREE.Matrix4, mirror = false) {
    const f = this.lib.figs[id];
    if (!f) return;
    const l = f.lods[this.lod];
    const base = this.pos.length / 3;
    const [rx, ry, wf, wb, rh] = f.rect, [AW, AH] = this.lib.atlas;
    _nm.getNormalMatrix(m);
    const sx = mirror ? -1 : 1;
    for (let i = 0; i < l.nv; i++) {
      _v.set(l.pos[i * 3] * sx, l.pos[i * 3 + 1], l.pos[i * 3 + 2]).applyMatrix4(m);
      this.pos.push(_v.x, _v.y, _v.z);
      _n.set(l.nor[i * 3] * sx, l.nor[i * 3 + 1], l.nor[i * 3 + 2]).applyMatrix3(_nm).normalize();
      this.nor.push(_n.x, _n.y, _n.z);
      const u = (l.uv[i * 2] / 65535) * 2, v = l.uv[i * 2 + 1] / 65535;
      const px = u < 1 ? rx + 0.5 + u * (wf - 1) : rx + wf + 2.5 + (u - 1) * (wb - 1);
      this.uv.push(px / AW, 1 - (ry + 0.5 + (1 - v) * (rh - 1)) / AH);
    }
    for (let i = 0; i < l.ni; i += 3) {
      if (mirror) this.idx.push(base + l.idx[i], base + l.idx[i + 2], base + l.idx[i + 1]);
      else this.idx.push(base + l.idx[i], base + l.idx[i + 1], base + l.idx[i + 2]);
    }
    this.tris += l.ni / 3;
  }
  build(mat: THREE.Material, shadows = true): THREE.Mesh {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(this.pos), 3));
    const n8 = new Int8Array(this.nor.length);
    for (let i = 0; i < n8.length; i++) n8[i] = Math.round(this.nor[i] * 127);
    g.setAttribute('normal', new THREE.BufferAttribute(n8, 3, true));
    g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(this.uv), 2));
    g.setIndex(new THREE.BufferAttribute(this.pos.length / 3 > 65535 ? new Uint32Array(this.idx) : new Uint16Array(this.idx), 1));
    g.computeBoundingSphere(); g.computeBoundingBox();
    this.pos = []; this.nor = []; this.uv = []; this.idx = [];
    const mesh = new THREE.Mesh(g, mat);
    mesh.castShadow = shadows; mesh.receiveShadow = true;
    return mesh;
  }
}

/**
 * LOD whose switch distances follow the graphics tier: `near` levels are dropped on low, pulled in on
 * medium (docs/perf/BUDGETS.md). Levels are added with their high-tier distances.
 */
export class TierLOD extends THREE.LOD {
  private base: number[] = [];
  private tier = '';
  /** scale of each level's distance per tier; level 0 always starts at 0 */
  /** perTier, when given, lists each level's start distance for every tier (level 0 is always 0) and overrides the scale */
  constructor(private tierScale: Record<string, number> = { low: 0, medium: 0.7, high: 1 }, private keepFar = true, private perTier: Record<string, number[]> | null = null) { super(); }
  addLevel(object: THREE.Object3D, distance = 0, hysteresis = 0): this {
    super.addLevel(object, distance, hysteresis);
    this.base = this.levels.map((l) => (l as any).__base ?? ((l as any).__base = l.distance));
    return this;
  }
  update(camera: THREE.Camera) {
    const t = gfxTier();
    if (t !== this.tier) {
      this.tier = t;
      const s = this.tierScale[t] ?? 1;
      const n = this.levels.length;
      for (let i = 1; i < n; i++) {
        if (this.perTier?.[t]) { this.levels[i].distance = this.perTier[t][i] ?? this.levels[i].distance; continue; }
        const b = (this.levels[i] as any).__base as number;
        // on low the first switch collapses to 0, so the top level is never drawn; the far switch keeps its range
        this.levels[i].distance = i === n - 1 && this.keepFar && n > 2 ? b * Math.max(s, 0.6) : b * s;
      }
    }
    super.update(camera);
  }
}

/**
 * Weathered lime plaster: the given render material plus rain streaks, mottling and grime at the foot,
 * computed from world position in the shader (so it needs no UVs and no extra texture memory).
 */
export function weatheredPlaster(base: THREE.MeshStandardMaterial, strength = 1): THREE.MeshStandardMaterial {
  const m = base.clone();
  m.normalScale = new THREE.Vector2(1.25, 1.25);
  m.onBeforeCompile = (sh) => {
    const C = new ShaderConsts('zbPlC');
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vZbW;').replace('#include <project_vertex>', '#include <project_vertex>\nvZbW = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
varying vec3 vZbW;
float zbH(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float zbN(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(zbH(i), zbH(i + vec2(1.0, 0.0)), f.x), mix(zbH(i + vec2(0.0, 1.0)), zbH(i + vec2(1.0, 1.0)), f.x), f.y); }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
{
  vec2 q = vec2(vZbW.x * 0.83 + vZbW.z * 0.56, vZbW.y);
  float streak = zbN(vec2(q.x * 9.0, q.y * 0.3)) * zbN(vec2(q.x * 1.7, q.y * 0.8 + 3.0));
  float mott = zbN(q * 1.3) * 0.55 + zbN(q * 5.0) * 0.3 + zbN(q * 19.0) * 0.15;
  float foot = smoothstep(1.4, 0.0, vZbW.y - 0.13) * (0.5 + 0.5 * zbN(q * vec2(2.5, 1.0)));
  float dirt = clamp(${C.f(strength, 2)} * (0.85 * smoothstep(0.2, 0.62, streak) + 0.5 * (0.5 - mott) + 0.7 * foot), 0.0, 1.0);
  diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.5, 0.52, 0.44), dirt * 0.55);
  diffuseColor.rgb *= 0.94 + 0.12 * mott;
}`);
    C.install(sh);
  };
  m.customProgramCacheKey = () => 'zbPlaster'; // the strength is a uniform (shaderConsts.ts)
  return m;
}

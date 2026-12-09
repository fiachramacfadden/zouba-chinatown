import * as THREE from 'three';
import { releaseAfterUpload } from '../gpuMemory';

// Materials for the close-up street objects. One object = one baked texture set
// (public/textures/objects/<name>_a.webp albedo, _n.webp normal, _o.webp occlusion / roughness /
// metalness, written by tools/workshop/bake) plus one small tiling micro-detail map shared by
// every object with the same finish.
//
// Samplers per material (the engine keeps about 10 of the 16 units for itself):
//   close-up  : map, normalMap, roughnessMap (ORM: metalness and occlusion are read from the same
//               sample), detail  -> 4
//   mid       : map, normalMap, roughnessMap -> 3
//   far       : map -> 1

const loader = new THREE.TextureLoader();
const cache = new Map<string, THREE.Texture>();

export const OBJECT_TEX_DIR = '/textures/objects/';

function load(file: string, srgb: boolean, repeat = false): THREE.Texture {
  const key = file + (repeat ? ':r' : '');
  let t = cache.get(key);
  if (t) return t;
  t = loader.load(OBJECT_TEX_DIR + file);
  t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  t.wrapS = t.wrapT = repeat ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
  t.anisotropy = 8;
  // the baked sets are drawn once and never updated: keep only the GPU copy (gpuMemory.ts)
  releaseAfterUpload(t);
  cache.set(key, t);
  return t;
}

/** Shared micro-detail tiles: RG = normal, B = roughness offset (0.5 = none). */
export type Finish = 'castpaint' | 'galv' | 'powder' | 'plastic' | 'concrete' | 'cloth' | 'fur';
/** metres per repeat of each tile */
const FINISH_TILE: Record<Finish, number> = { castpaint: 0.09, galv: 0.16, powder: 0.06, plastic: 0.07, concrete: 0.25, cloth: 0.014, fur: 0.03 };

export interface ObjectMatOpts {
  /** texture set name: <name>_a.webp, <name>_n.webp, <name>_o.webp */
  set: string;
  finish: Finish;
  /** 0 close-up (micro-detail), 1 mid, 2 far (albedo only) */
  level: 0 | 1 | 2;
  detailStrength?: number;
  detailRough?: number;
  side?: THREE.Side;
  /** fallback colour and values for the far level */
  farRoughness?: number;
  farMetalness?: number;
  /** a separate instance of an otherwise equal material (for a caller that patches its shader) */
  tag?: string;
  /** the half-size copy of the set (`<set>.lo_*.webp`), for the low tier */
  lo?: boolean;
}

const mats = new Map<string, THREE.MeshStandardMaterial>();

export function objectMaterial(o: ObjectMatOpts): THREE.MeshStandardMaterial {
  const key = JSON.stringify(o);
  const hit = mats.get(key);
  if (hit) return hit;
  const set = o.set + (o.lo ? '.lo' : '');
  const m = new THREE.MeshStandardMaterial({ map: load(set + '_a.webp', true), side: o.side ?? THREE.FrontSide });
  m.name = `obj:${o.set}:L${o.level}`;
  if (o.level === 2) {
    m.roughness = o.farRoughness ?? 0.6;
    m.metalness = o.farMetalness ?? 0;
    mats.set(key, m);
    return m;
  }
  m.normalMap = load(set + '_n.webp', false);
  m.roughnessMap = load(set + '_o.webp', false);
  m.roughness = 1;
  m.metalness = 1;
  const detail = o.level === 0 ? load(`detail_${o.finish}.webp`, false, true) : null;
  const uni = {
    uDetail: { value: detail },
    uDetailK: { value: new THREE.Vector3(1 / FINISH_TILE[o.finish], o.detailStrength ?? 1, o.detailRough ?? 0.35) },
  };
  if (detail) m.userData.extraSamplers = [detail];
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, uni);
    if (detail) {
      sh.vertexShader = sh.vertexShader
        .replace('#include <common>', '#include <common>\nattribute vec2 duv;\nvarying vec2 vDuv;')
        .replace('#include <uv_vertex>', '#include <uv_vertex>\nvDuv = duv;');
    }
    let f = sh.fragmentShader;
    f = f.replace('#include <common>', `#include <common>\n${detail ? 'uniform sampler2D uDetail;\nuniform vec3 uDetailK;\nvarying vec2 vDuv;' : ''}`);
    // ORM: occlusion R, roughness G, metalness B, all from the one roughnessMap sample
    f = f.replace(
      '#include <roughnessmap_fragment>',
      `#include <roughnessmap_fragment>
       ${detail ? 'vec4 detailTex = texture2D( uDetail, vDuv * uDetailK.x );\nroughnessFactor = clamp( roughnessFactor + ( detailTex.b - 0.5 ) * uDetailK.z, 0.05, 1.0 );' : ''}`
    );
    f = f.replace('#include <metalnessmap_fragment>', 'float metalnessFactor = metalness * texelRoughness.b;');
    if (detail)
      f = f.replace(
        '#include <normal_fragment_maps>',
        `#include <normal_fragment_maps>
         {
           mat3 tbnD = getTangentFrame( - vViewPosition, normal, vDuv );
           #if defined( DOUBLE_SIDED ) && ! defined( FLAT_SHADED )
             tbnD[0] *= faceDirection; tbnD[1] *= faceDirection;
           #endif
           vec3 dn = vec3( ( detailTex.xy * 2.0 - 1.0 ) * uDetailK.y, 1.0 );
           normal = normalize( tbnD * normalize( dn ) );
         }`
      );
    f = f.replace(
      '#include <aomap_fragment>',
      `{
         float objAo = texelRoughness.r;
         reflectedLight.indirectDiffuse *= objAo;
         #if defined( USE_ENVMAP ) && defined( STANDARD )
           float objNV = saturate( dot( geometryNormal, geometryViewDir ) );
           reflectedLight.indirectSpecular *= computeSpecularOcclusion( objNV, objAo, material.roughness );
         #endif
       }
       #include <aomap_fragment>`
    );
    sh.fragmentShader = f;
  };
  m.customProgramCacheKey = () => `obj-orm-${detail ? 'detail' : 'plain'}`;
  mats.set(key, m);
  return m;
}

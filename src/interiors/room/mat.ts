// The room material: MeshStandardMaterial reading the packed surfaces of bake.ts.
//   map      albedo, with roughness in alpha            (1 sampler)
//   normal   tangent-space normal, metalness in alpha   (1 sampler)
//            (metal is taken at 0.6: a room has no mirror image to give a pure metal, which would go black)
//   wear     the room's own wear map on the second uv set: R dirt, G roughness shift, B tone shift
//            (1 sampler, in the aoMap slot with its strength at 0, so three supplies the uv)
// At most 3 samplers of its own. `detail` reads the normal map a second time at a finer repeat, so a
// surface that is 300 texels to the metre still has grain when the camera is a hand away.
// The hooks survive clone(): walkinLight.ts gives a lit room its own copies of its materials.
import * as THREE from 'three';
import type { Surf } from './bake';

export interface RoomMatFlags {
  /** roughness from map alpha */
  packed: boolean;
  /** metalness from normal alpha */
  metalA: boolean;
  /** wear map in the aoMap slot */
  wear: boolean;
  /** strength of the finer second reading of the normal map (0 = off) and its repeat */
  detail: number;
  detailRep: number;
}

export class RoomMaterial extends THREE.MeshStandardMaterial {
  zb: RoomMatFlags = { packed: false, metalA: false, wear: false, detail: 0, detailRep: 6.37 };
  constructor(p?: THREE.MeshStandardMaterialParameters) {
    super(p);
    this.hook();
  }
  copy(src: this): this {
    super.copy(src);
    if (src.zb) this.zb = { ...src.zb };
    this.hook();
    return this;
  }
  private hook() {
    this.onBeforeCompile = (sh) => {
      const z = this.zb;
      let f = sh.fragmentShader;
      if (z.wear)
        f = f.replace(
          '#include <map_fragment>',
          `#include <map_fragment>
#ifdef USE_AOMAP
  vec3 zbWear = texture2D( aoMap, vAoMapUv ).rgb;
  diffuseColor.rgb *= mix( vec3( 0.36, 0.31, 0.26 ), vec3( 1.0 ), zbWear.r ) * ( 0.76 + 0.48 * zbWear.b );
#endif`
        );
      let r = '#include <roughnessmap_fragment>';
      if (z.packed) r += '\n#ifdef USE_MAP\n  roughnessFactor *= sampledDiffuseColor.a;\n#endif';
      if (z.wear) r += '\n#ifdef USE_AOMAP\n  roughnessFactor = clamp( roughnessFactor + ( zbWear.g - 0.502 ) * 1.2, 0.03, 1.0 );\n#endif';
      f = f.replace('#include <roughnessmap_fragment>', r);
      if (z.metalA) f = f.replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\n#ifdef USE_NORMALMAP\n  metalnessFactor *= texture2D( normalMap, vNormalMapUv ).a * 0.6;\n#endif');
      if (z.detail > 0)
        f = f.replace(
          '#include <normal_fragment_maps>',
          THREE.ShaderChunk.normal_fragment_maps.replace(
            'mapN.xy *= normalScale;',
            `mapN.xy += ( texture2D( normalMap, vNormalMapUv * ${z.detailRep.toFixed(3)} ).xy * 2.0 - 1.0 ) * ${z.detail.toFixed(3)};\n\tmapN.xy *= normalScale;`
          )
        );
      sh.fragmentShader = f;
    };
    this.customProgramCacheKey = () => 'zbroom' + JSON.stringify(this.zb);
  }
}

export interface RoomMatOpts {
  surf?: Surf;
  /** a plain albedo map (print): no packed roughness */
  map?: THREE.Texture;
  wear?: THREE.Texture;
  color?: string;
  roughness?: number;
  /** with a surf: true reads metalness from the normal map's alpha */
  metal?: boolean;
  metalness?: number;
  normalScale?: number;
  detail?: number;
  detailRep?: number;
  emissive?: string;
  emissiveIntensity?: number;
  /** emissive from the map (lightboxes, screens) */
  emissiveMap?: boolean;
  transparent?: boolean;
  opacity?: number;
  alphaTest?: number;
  side?: THREE.Side;
  envMapIntensity?: number;
  depthWrite?: boolean;
  decal?: boolean;
  name?: string;
}

export function roomMaterial(o: RoomMatOpts): RoomMaterial {
  const m = new RoomMaterial({
    color: o.color ?? '#ffffff',
    roughness: o.roughness ?? (o.surf ? 1 : 0.7),
    metalness: o.metal ? 1 : (o.metalness ?? 0),
    vertexColors: true,
    transparent: o.transparent ?? false,
    opacity: o.opacity ?? 1,
    side: o.side ?? THREE.FrontSide,
  });
  if (o.surf) {
    m.map = o.surf.map;
    m.normalMap = o.surf.normal;
    const ns = o.normalScale ?? 1;
    m.normalScale.set(ns, ns);
    m.zb.packed = true;
    m.zb.metalA = Boolean(o.metal);
  } else if (o.map) m.map = o.map;
  if (o.wear) {
    m.aoMap = o.wear;
    m.aoMapIntensity = 0;
    m.zb.wear = true;
  }
  if (o.detail) {
    m.zb.detail = o.detail;
    m.zb.detailRep = o.detailRep ?? 6.37;
  }
  if (o.emissive) {
    m.emissive = new THREE.Color(o.emissive);
    m.emissiveIntensity = o.emissiveIntensity ?? 1;
    if (o.emissiveMap && m.map) m.emissiveMap = m.map;
  }
  if (o.alphaTest) m.alphaTest = o.alphaTest;
  if (o.depthWrite === false) m.depthWrite = false;
  if (o.decal) {
    m.transparent = true;
    m.depthWrite = false;
    m.polygonOffset = true;
    m.polygonOffsetFactor = -4;
    m.polygonOffsetUnits = -4;
  }
  // indoors the sky is out of sight: the same dim environment the other rooms use
  m.envMapIntensity = o.envMapIntensity ?? 0.6;
  m.name = 'room:' + (o.name ?? 'mat');
  return m;
}

import * as THREE from 'three';
import { objectMaterial, OBJECT_TEX_DIR } from '../objects/materials';
import type { FaceTex } from './paint';

// Materials of the shop signs.
//   face      the painted face of one sign (src/game/signs/paint.ts): albedo (alpha = lamp pattern),
//             normal, ORM, plus one shared micro-detail tile close up -> 4 samplers; 3 at street
//             distance; 1 for the far atlas.
//   hardware  frames, brackets, hooks, fixings, conduits: one baked set `signkit` shared by every
//             sign (tools/workshop/bake/recipes/signkit.ts) through objects/materials.ts.

/** night level of lit faces (0 day .. 1 night); one uniform shared by every sign material */
export const SIGN_NIGHT = { value: 0 };
/** emission of a fully lit face at night; each face's own strength is in the alpha of its albedo (paint.ts) */
export const SIGN_GLOW = 2.4;
export function setSignNight(n: boolean | number) {
  SIGN_NIGHT.value = typeof n === 'number' ? n : n ? 1 : 0;
}

export const hardwareMaterial = (level: 0 | 1 | 2) => objectMaterial({ set: 'signkit', finish: 'castpaint', level, detailStrength: 0.4, farRoughness: 0.6 });

const loader = new THREE.TextureLoader();
const details = new Map<string, THREE.Texture>();
function detail(name: string): THREE.Texture {
  let t = details.get(name);
  if (!t) {
    t = loader.load(`${OBJECT_TEX_DIR}detail_${name}.webp`);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.anisotropy = 8;
    details.set(name, t);
  }
  return t;
}

export interface FaceTextures { albedo: THREE.DataTexture; normal: THREE.DataTexture | null; orm: THREE.DataTexture | null; bytes: number }
export function faceTextures(t: FaceTex, mips = true): FaceTextures {
  const mk = (d: Uint8ClampedArray, srgb: boolean) => {
    const x = new THREE.DataTexture(new Uint8Array(d.buffer, d.byteOffset, d.length), t.w, t.h, THREE.RGBAFormat);
    x.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    x.generateMipmaps = mips;
    x.minFilter = mips ? THREE.LinearMipmapLinearFilter : THREE.LinearFilter;
    x.magFilter = THREE.LinearFilter;
    x.anisotropy = 8;
    x.needsUpdate = true;
    return x;
  };
  const n = t.normal.length ? 3 : 1;
  return { albedo: mk(t.albedo, true), normal: t.normal.length ? mk(t.normal, false) : null, orm: t.orm.length ? mk(t.orm, false) : null, bytes: Math.round(t.w * t.h * 4 * n * (mips ? 1.33 : 1)) };
}

export interface FaceMatOpts {
  tex: FaceTextures;
  /** 0 close-up (micro-detail), 1 street distance, 2 far (albedo only) */
  level: 0 | 1 | 2;
  /** micro-detail tile: 'plastic' acrylic and vinyl, 'castpaint' paint and lacquer, 'concrete' plaster */
  finish?: 'plastic' | 'castpaint' | 'concrete' | 'powder';
  /** emission at night and by day, times the lamp pattern in the albedo's alpha */
  glow?: number;
  dayGlow?: number;
  side?: THREE.Side;
  /**
   * light passes THROUGH the face (light boxes): printed or vinyl colour filters it over its
   * thickness, so the emitted colour is about albedo squared, and ink keeps its colour and contrast
   * against a lit white ground instead of washing out. Otherwise (a lamp washing a board) albedo.
   */
  transmit?: boolean;
}
const TILE: Record<string, number> = { plastic: 0.07, castpaint: 0.09, concrete: 0.25, powder: 0.06 };

export function faceMaterial(o: FaceMatOpts): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial({ map: o.tex.albedo, side: o.side ?? THREE.FrontSide });
  m.name = `sign:face:L${o.level}`;
  const fine = o.level < 2 && o.tex.normal && o.tex.orm;
  if (fine) {
    m.normalMap = o.tex.normal;
    m.roughnessMap = o.tex.orm;
    m.roughness = 1;
    m.metalness = 1;
  } else {
    m.roughness = 0.6;
    m.metalness = 0;
  }
  const det = fine && o.level === 0 ? detail(o.finish ?? 'castpaint') : null;
  if (det) m.userData.extraSamplers = [det];
  const glow = { value: new THREE.Vector2(o.glow ?? SIGN_GLOW, o.dayGlow ?? 0.04) };
  const uni = { uSignNight: SIGN_NIGHT, uGlow: glow, uTransmit: { value: o.transmit ? 1 : 0 }, uDetail: { value: det }, uDetailK: { value: new THREE.Vector3(1 / TILE[o.finish ?? 'castpaint'], 0.35, 0.25) } };
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, uni);
    if (det)
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 duv;\nvarying vec2 vDuv;').replace('#include <uv_vertex>', '#include <uv_vertex>\nvDuv = duv;');
    let f = sh.fragmentShader;
    f = f.replace('#include <common>', `#include <common>\nuniform float uSignNight;\nuniform vec2 uGlow;\nuniform float uTransmit;\n${det ? 'uniform sampler2D uDetail;\nuniform vec3 uDetailK;\nvarying vec2 vDuv;' : ''}`);
    // lamp pattern from the albedo's alpha: the face glows in its own colours
    f = f.replace('#include <emissivemap_fragment>', '#ifdef USE_MAP\n totalEmissiveRadiance += mix( sampledDiffuseColor.rgb, sampledDiffuseColor.rgb * sampledDiffuseColor.rgb * 1.35, uTransmit ) * sampledDiffuseColor.a * mix( uGlow.y, uGlow.x, uSignNight );\n#endif');
    if (fine) {
      f = f.replace(
        '#include <roughnessmap_fragment>',
        `#include <roughnessmap_fragment>
         ${det ? 'vec4 detailTex = texture2D( uDetail, vDuv * uDetailK.x );\nroughnessFactor = clamp( roughnessFactor + ( detailTex.b - 0.5 ) * uDetailK.z, 0.05, 1.0 );' : ''}`
      );
      f = f.replace('#include <metalnessmap_fragment>', 'float metalnessFactor = metalness * texelRoughness.b;');
      if (det)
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
           reflectedLight.directDiffuse *= 0.5 + 0.5 * objAo;
           #if defined( USE_ENVMAP ) && defined( STANDARD )
             float objNV = saturate( dot( geometryNormal, geometryViewDir ) );
             reflectedLight.indirectSpecular *= computeSpecularOcclusion( objNV, objAo, material.roughness );
           #endif
         }
         #include <aomap_fragment>`
      );
    }
    sh.fragmentShader = f;
  };
  m.customProgramCacheKey = () => `sign-face-${fine ? 'orm' : 'flat'}-${det ? 'detail' : 'plain'}`;
  return m;
}

let lampMat: THREE.MeshStandardMaterial | null = null;
/** lamp tubes and bulbs: white glass by day, emissive at night */
export function lampMaterial(): THREE.MeshStandardMaterial {
  if (lampMat) return lampMat;
  const m = new THREE.MeshStandardMaterial({ color: '#eef0ea', roughness: 0.25, emissive: '#fff4dc', emissiveIntensity: 1 });
  m.name = 'sign:lamp';
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uSignNight = SIGN_NIGHT;
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uSignNight;').replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance *= mix( 0.02, 6.0, uSignNight );');
  };
  m.customProgramCacheKey = () => 'sign-lamp';
  return (lampMat = m);
}

const glowMats = new Map<string, THREE.MeshBasicMaterial>();
/**
 * Light a lit sign throws on the wall at night: added on top of whatever is drawn there, strength
 * in the vertex colour (build.ts glowGeo), nothing by day. One material per colour.
 */
export function glowMaterial(color: string): THREE.MeshBasicMaterial {
  let m = glowMats.get(color);
  if (m) return m;
  m = new THREE.MeshBasicMaterial({ color, vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: true, fog: true });
  m.name = 'sign:glow';
  m.polygonOffset = true;
  m.polygonOffsetFactor = -2;
  m.polygonOffsetUnits = -2;
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uSignNight = SIGN_NIGHT;
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uSignNight;').replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb *= uSignNight * uSignNight;');
  };
  m.customProgramCacheKey = () => 'sign-glow';
  glowMats.set(color, m);
  return m;
}

const neonMats = new Map<string, THREE.MeshStandardMaterial>();
/** exposed neon tube: clear glass by day with a hint of its colour, burning in its colour at night */
export function neonMaterial(color: string): THREE.MeshStandardMaterial {
  let m = neonMats.get(color);
  if (m) return m;
  const day = new THREE.Color(color).lerp(new THREE.Color('#e9e6df'), 0.8);
  m = new THREE.MeshStandardMaterial({ color: day, roughness: 0.15, metalness: 0, emissive: color, emissiveIntensity: 1 });
  m.name = 'sign:neon';
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uSignNight = SIGN_NIGHT;
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uSignNight;').replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance *= mix( 0.0, 9.0, uSignNight );');
  };
  m.customProgramCacheKey = () => 'sign-neon';
  neonMats.set(color, m);
  return m;
}

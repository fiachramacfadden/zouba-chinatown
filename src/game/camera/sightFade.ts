// See-through for whatever stands between the camera and the player (GTA, Unreal and Unity third-person
// practice): a lamp post, a sign, a tree trunk or a bus grab pole in the line of sight is dithered out
// round the sight line instead of splitting the view or pulling the camera in. Thin things never count as
// camera collision (camera/cameraRig.ts ignores lone samples); this makes them get out of the way.
//
// Every opaque, non-skinned material in the city gets a few lines in its shaders: the fragment's world
// position is tested against a capsule from the camera to the player's chest (and a small ball round the
// lens, so nothing slices through the near plane), and fragments inside are discarded on an ordered
// dither, so the fade has a soft edge with no transparency sorting. The uniforms are shared by all of
// them and set once a frame (setSightLine).
import * as THREE from 'three';

const U = {
  uZbSightA: { value: new THREE.Vector3() },
  uZbSightB: { value: new THREE.Vector3() },
  /** x: capsule radius, y: lens ball radius, z: on (0 / 1). */
  uZbSightR: { value: new THREE.Vector3(0.45, 0.55, 0) },
};

const VERT_HEAD = 'varying vec3 vZbSightW;\n';
const VERT_BODY = `
{
  vec4 zbW = vec4( transformed, 1.0 );
#ifdef USE_BATCHING
  zbW = batchingMatrix * zbW;
#endif
#ifdef USE_INSTANCING
  zbW = instanceMatrix * zbW;
#endif
  vZbSightW = ( modelMatrix * zbW ).xyz;
}
`;
const FRAG_HEAD = `varying vec3 vZbSightW;
uniform vec3 uZbSightA;
uniform vec3 uZbSightB;
uniform vec3 uZbSightR;
// 4x4 ordered dither (Bayer), 0..1
float zbSightB2( vec2 a ) { a = floor( a ); return fract( dot( a, vec2( 0.5, a.y * 0.75 ) ) ); }
float zbSightBayer( vec2 a ) { return zbSightB2( 0.5 * a ) * 0.25 + zbSightB2( a ) + 0.5 / 16.0; }
`;
const FRAG_BODY = `
if ( uZbSightR.z > 0.5 ) {
  vec3 zbAB = uZbSightB - uZbSightA;
  float zbL = length( zbAB );
  vec3 zbD = zbAB / max( zbL, 1e-4 );
  vec3 zbP = vZbSightW - uZbSightA;
  float zbT = dot( zbP, zbD );
  float zbR = length( zbP - zbD * clamp( zbT, 0.0, zbL ) );
  // the capsule: full inside 55% of the radius, nothing past it; stops short of the player
  float zbF = ( 1.0 - smoothstep( uZbSightR.x * 0.55, uZbSightR.x, zbR ) ) * ( 1.0 - smoothstep( zbL - 0.55, zbL - 0.3, zbT ) ) * step( 0.0, zbT );
  if ( zbF > 0.01 && zbF * 0.97 > zbSightBayer( gl_FragCoord.xy ) ) discard;
  // the lens ball: a clean cut, not a dither (a dithered fade on a wall or column filling the view was a
  // static stipple right in front of the camera)
  if ( length( zbP ) < uZbSightR.y * 0.55 ) discard;
}
`;

const hooked = new WeakSet<THREE.Material>();
const baseKey = THREE.Material.prototype.customProgramCacheKey;

/** Add the see-through to a material (once). False when the material is left alone. */
export function addSightFade(m: THREE.Material): boolean {
  if (hooked.has(m)) return true;
  const any = m as any;
  if (any.isShaderMaterial || any.isRawShaderMaterial || any.isPointsMaterial || any.isLineBasicMaterial || any.isSpriteMaterial || any.isShadowMaterial) return false;
  if (any.isMeshDepthMaterial || any.isMeshDistanceMaterial) return false;
  hooked.add(m);
  const prev = m.onBeforeCompile;
  const prevKeyFn = m.customProgramCacheKey;
  const prevKey = prevKeyFn === baseKey ? () => prev.toString() : () => prevKeyFn.call(m);
  m.onBeforeCompile = function (sh, r) {
    prev.call(this, sh, r);
    if (!sh.fragmentShader.includes('#include <clipping_planes_fragment>') || !sh.vertexShader.includes('#include <project_vertex>')) return;
    // a copy of a hooked material that also copied its hook (Object.assign, explicit hand-over) runs
    // this twice: patch once
    if (sh.vertexShader.includes('vZbSightW')) return;
    sh.uniforms.uZbSightA = U.uZbSightA;
    sh.uniforms.uZbSightB = U.uZbSightB;
    sh.uniforms.uZbSightR = U.uZbSightR;
    sh.vertexShader = VERT_HEAD + sh.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\n' + VERT_BODY);
    sh.fragmentShader = FRAG_HEAD + sh.fragmentShader.replace('#include <clipping_planes_fragment>', '#include <clipping_planes_fragment>\n' + FRAG_BODY);
  };
  m.customProgramCacheKey = () => prevKey() + '|zbSight';
  m.needsUpdate = true;
  return true;
}

/**
 * Hook every mesh material under root, except skinned bodies (people: the player, crowd) and whatever
 * `skip` names (the Google tiles). Returns how many materials were hooked.
 */
export function addSightFadeTree(root: THREE.Object3D, skip?: (o: THREE.Object3D) => boolean): number {
  let n = 0;
  const walk = (o: THREE.Object3D) => {
    if (skip && skip(o)) return;
    const mo = o as any;
    if (mo.isMesh && !mo.isSkinnedMesh && mo.material && !o.userData.zbNoSightFade) {
      for (const m of (Array.isArray(mo.material) ? mo.material : [mo.material]) as THREE.Material[]) if (!hooked.has(m) && addSightFade(m)) n++;
    }
    for (const c of o.children) walk(c);
  };
  walk(root);
  return n;
}

/** Once a frame, after the camera: the sight line from the lens to the player's chest. */
export function setSightLine(cam: THREE.Vector3, target: THREE.Vector3 | null, radius = 0.45, lens = 0.55) {
  U.uZbSightA.value.copy(cam);
  if (target) U.uZbSightB.value.copy(target);
  U.uZbSightR.value.set(radius, lens, target ? 1 : 0);
}

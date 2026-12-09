// The hero's eyes: one eyeball per eye bone, modelled with the cornea's bulge. Units: metres, +Z out of the pupil.
// Anatomy used (adult eye scaled to the socket of the base mesh): the cornea is a cap of a smaller sphere
// (radius 0.60 R) that meets the white at the limbus (0.46 R from the axis); the iris lies on a plane just behind
// the limbus, and the shader finds what the eye sees through the cornea by refracting the view ray onto that plane.
import * as THREE from 'three';

export const LIMBUS = 0.41; // limbus radius / eyeball radius
export const CORNEA_R = 0.56; // cornea radius of curvature / eyeball radius

/** Height of the cornea profile above the eyeball centre along the axis, for a distance r from the axis (unit eye). */
function corneaZ(r: number) {
  const zl = Math.sqrt(1 - LIMBUS * LIMBUS); // limbus plane
  const c = zl - Math.sqrt(CORNEA_R * CORNEA_R - LIMBUS * LIMBUS); // centre of the cornea sphere
  return c + Math.sqrt(Math.max(0, CORNEA_R * CORNEA_R - r * r));
}

/** Eyeball geometry of unit radius (scale the mesh): rings from the corneal apex to the back pole. */
export function eyeballGeometry(seg = 48, rings = 40): THREE.BufferGeometry {
  const pos: number[] = [], nrm: number[] = [], uv: number[] = [], idx: number[] = [];
  const blend = 0.06; // the limbus is a soft groove, not a crease
  const prof = (t: number): [number, number] => {
    // t 0..1: 0 apex, 0.38 limbus, 1 back pole
    if (t < 0.38) {
      const r = (t / 0.38) * LIMBUS;
      return [r, corneaZ(r)];
    }
    const a0 = Math.asin(LIMBUS);
    const a = a0 + ((t - 0.38) / 0.62) * (Math.PI - a0);
    return [Math.sin(a), Math.cos(a)];
  };
  const smooth = (t: number): [number, number] => {
    // average the profile over a small window around the limbus
    const w = Math.max(0, 1 - Math.abs(t - 0.38) / blend);
    if (w <= 0) return prof(t);
    const a = prof(t - blend * 0.5), b = prof(t), c = prof(t + blend * 0.5);
    const k = w * 0.5;
    return [b[0] * (1 - k) + (a[0] + c[0]) * 0.5 * k, b[1] * (1 - k) + (a[1] + c[1]) * 0.5 * k];
  };
  for (let j = 0; j <= rings; j++) {
    const t = j / rings;
    const [r, z] = smooth(t);
    const e = 1e-3;
    const [r1, z1] = smooth(Math.min(1, t + e)), [r0, z0] = smooth(Math.max(0, t - e));
    let nr = -(z1 - z0), nz = r1 - r0;
    const nl = Math.hypot(nr, nz) || 1;
    nr /= nl; nz /= nl;
    if (j === 0) { nr = 0; nz = 1; }
    if (j === rings) { nr = 0; nz = -1; }
    for (let i = 0; i <= seg; i++) {
      const a = (i / seg) * Math.PI * 2;
      pos.push(Math.cos(a) * r, Math.sin(a) * r, z);
      nrm.push(Math.cos(a) * nr, Math.sin(a) * nr, nz);
      uv.push(i / seg, t);
    }
  }
  for (let j = 0; j < rings; j++)
    for (let i = 0; i < seg; i++) {
      const a = j * (seg + 1) + i, b = a + seg + 1;
      idx.push(a, b, a + 1, a + 1, b, b + 1);
    }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  return g;
}

export interface HeroEyes {
  left: THREE.Mesh;
  right: THREE.Mesh;
  /** Turn both eyes: yaw (+ to her left) and pitch (+ up), radians, with a little convergence for near targets. */
  look(yaw: number, pitch: number, converge?: number): void;
  /** Pupil radius as a fraction of the iris (0.25 bright sun .. 0.55 dim room). */
  setPupil(r: number): void;
  /** How far the lids are open, 1 open .. 0 shut (shades the eyeball under them). */
  setLids(open: number): void;
  yaw: number;
  pitch: number;
}

const ZL = Math.sqrt(1 - LIMBUS * LIMBUS);
const CORNEA_C = ZL - Math.sqrt(CORNEA_R * CORNEA_R - LIMBUS * LIMBUS);

const EYE_PARS_V = /* glsl */ `
varying vec3 vEyeObj;
varying vec3 vEyeDir;
varying vec3 vEyeSock;
uniform mat3 eyeRot;
`;
const EYE_PARS_F = /* glsl */ `
varying vec3 vEyeObj;
varying vec3 vEyeDir;
varying vec3 vEyeSock;
uniform sampler2D eyeMap;
uniform mat3 normalMatrix;
uniform float eyePupil;
uniform vec4 eyeLids; // upper lid edge, lower lid edge (socket y / radius), inner and outer corner x
uniform float eyeSide;
float eyeCornea = 0.0;
float eyeIris = 0.0;
vec3 eyeIrisN = vec3( 0.0, 0.0, 1.0 );
float eyeOcc = 1.0;
float eyeWet = 0.0;
`;
// colour of the eye at this pixel: the white, or the iris found by refracting the view ray through the cornea
const EYE_MAP = /* glsl */ `
{
	vec3 P = vEyeObj;
	float r = length( P.xy );
	vec3 V = normalize( vEyeDir );
	eyeCornea = smoothstep( ${(LIMBUS + 0.035).toFixed(3)}, ${(LIMBUS - 0.02).toFixed(3)}, r ) * step( 0.0, P.z );
	vec3 Nc = normalize( P - vec3( 0.0, 0.0, ${CORNEA_C.toFixed(4)} ) );
	vec3 R = refract( V, Nc, 1.0 / 1.376 );
	float irisZ = ${(ZL - 0.045).toFixed(4)};
	vec3 hit = P + R * ( ( irisZ - P.z ) / min( R.z, -0.05 ) );
	vec2 iuv = hit.xy / ${LIMBUS.toFixed(3)};
	float ir = length( iuv );
	vec3 irisCol = texture2D( eyeMap, vec2( 0.25 + iuv.x * 0.245, 0.5 - iuv.y * 0.49 ) ).rgb;
	// the pupil: a hole with a soft, slightly ragged edge; the iris bunches up as it opens
	float pr = eyePupil * ( 1.0 + 0.03 * sin( atan( iuv.y, iuv.x ) * 9.0 ) );
	irisCol *= smoothstep( pr - 0.015, pr + 0.035, ir );
	irisCol *= 1.0 - 0.55 * smoothstep( 0.86, 1.02, ir );
	vec3 scl = texture2D( eyeMap, vec2( 0.75 + P.x * 0.245 * eyeSide, 0.5 - P.y * 0.49 ) ).rgb;
	// the white darkens into the limbus: the edge of the cornea is a soft grey ring, never a line
	scl *= 1.0 - 0.45 * smoothstep( ${(LIMBUS + 0.16).toFixed(3)}, ${(LIMBUS + 0.01).toFixed(3)}, r ) * step( 0.0, P.z );
	eyeIris = eyeCornea * smoothstep( 1.06, 0.98, ir );
	diffuseColor.rgb = mix( scl, irisCol, eyeIris );
	eyeIrisN = normalize( normalMatrix * normalize( vec3( - iuv * 0.55, 1.0 ) ) );
	// the lids shade the eyeball: dark under the upper lid, a little along the lower, and into both corners
	float sy = vEyeSock.y, sx = vEyeSock.x * eyeSide;
	float up = smoothstep( eyeLids.x - 0.30, eyeLids.x + 0.02, sy );
	float lo = smoothstep( eyeLids.y + 0.13, eyeLids.y - 0.02, sy );
	float co = smoothstep( eyeLids.z + 0.22, eyeLids.z - 0.02, sx ) + smoothstep( eyeLids.w - 0.24, eyeLids.w + 0.02, sx );
	eyeOcc = ( 1.0 - 0.80 * up * up ) * ( 1.0 - 0.38 * lo ) * ( 1.0 - 0.55 * min( co, 1.0 ) );
	// the tear film pools along the lower lid: a wet, bright line
	eyeWet = smoothstep( eyeLids.y + 0.09, eyeLids.y + 0.015, sy );
}
`;
const EYE_DIRECT = /* glsl */ `
void RE_Direct_Eye( const in IncidentLight directLight, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in PhysicalMaterial material, inout ReflectedLight reflectedLight ) {
	vec3 L = directLight.direction;
	float dotNL = saturate( dot( geometryNormal, L ) );
	reflectedLight.directSpecular += dotNL * directLight.color * BRDF_GGX( L, geometryViewDir, geometryNormal, material ) * mix( 0.35, 1.0, eyeOcc );
	// the white scatters light a long way: soft wrap. The iris is a shallow bowl lit through the cornea, so the
	// side away from the light is the bright one (the caustic)
	float wrap = saturate( ( dot( geometryNormal, L ) + 0.45 ) / 1.45 );
	float bowl = saturate( dot( eyeIrisN, L ) );
	float caustic = pow( bowl, 4.0 ) * 0.9 * saturate( dot( geometryNormal, L ) * 2.0 + 0.6 );
	vec3 irr = directLight.color * mix( wrap, bowl * 0.75 + caustic, eyeIris );
	reflectedLight.directDiffuse += irr * BRDF_Lambert( material.diffuseColor ) * eyeOcc;
}
#undef RE_Direct
#define RE_Direct RE_Direct_Eye
`;

export function makeEyeMaterial(eyeMap: THREE.Texture, side: 1 | -1): THREE.MeshPhysicalMaterial {
  const m = new THREE.MeshPhysicalMaterial({ color: '#ffffff', roughness: 0.07, metalness: 0, ior: 1.376, specularIntensity: 1, envMapIntensity: 1.25 });
  const u = {
    eyeMap: { value: eyeMap },
    eyePupil: { value: 0.3 },
    eyeLids: { value: new THREE.Vector4(0.42, -0.36, -0.75, 0.8) },
    eyeSide: { value: side },
    eyeRot: { value: new THREE.Matrix3() },
  };
  m.userData.eye = u;
  m.userData.ownTextures = [eyeMap];
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, u);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\n' + EYE_PARS_V)
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvEyeObj = position;\nvEyeDir = position - ( inverse( modelMatrix ) * vec4( cameraPosition, 1.0 ) ).xyz;\nvEyeSock = eyeRot * position;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\n' + EYE_PARS_F)
      .replace('#include <map_fragment>', EYE_MAP)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix( mix( 0.16, 0.06, eyeWet ), 0.035, eyeCornea );')
      .replace('#include <lights_physical_pars_fragment>', '#include <lights_physical_pars_fragment>\n' + EYE_DIRECT)
      .replace('vec3 totalDiffuse =', 'reflectedLight.indirectDiffuse *= eyeOcc * mix( 1.0, 0.8, eyeIris );\nreflectedLight.indirectSpecular *= mix( 0.25, 1.0, eyeOcc );\nvec3 totalDiffuse =');
  };
  m.customProgramCacheKey = () => 'heroEye1';
  return m;
}

export function buildEyes(boneL: THREE.Object3D, boneR: THREE.Object3D, radius: number, material: THREE.Material | { map: THREE.Texture }, seg = 48): HeroEyes {
  const geo = eyeballGeometry(seg, Math.round(seg * 0.85));
  const mats: THREE.MeshPhysicalMaterial[] = [];
  const mk = (bone: THREE.Object3D, name: string, side: 1 | -1) => {
    let mat: THREE.Material;
    if ((material as THREE.Material).isMaterial) mat = material as THREE.Material;
    else {
      const em = makeEyeMaterial((material as { map: THREE.Texture }).map, side);
      mats.push(em);
      mat = em;
    }
    const m = new THREE.Mesh(geo, mat);
    m.name = name;
    // the bone sits under rb_scale (centimetres): undo it so the eyeball is in metres
    const s = new THREE.Vector3();
    bone.updateWorldMatrix(true, false);
    bone.getWorldScale(s);
    m.scale.setScalar(radius / s.x);
    m.castShadow = false;
    m.receiveShadow = true;
    bone.add(m);
    return m;
  };
  const left = mk(boneL, 'eyeL', 1), right = mk(boneR, 'eyeR', -1);
  const rest = 0.0; // parallel at rest; converge for near targets
  const e: HeroEyes = {
    left, right, yaw: 0, pitch: 0,
    look(yaw: number, pitch: number, converge = 0) {
      e.yaw = yaw; e.pitch = pitch;
      left.rotation.set(-pitch, yaw + rest - converge, 0, 'YXZ');
      right.rotation.set(-pitch, yaw - rest + converge, 0, 'YXZ');
      const m4 = new THREE.Matrix4();
      mats.forEach((m, i) => (m.userData.eye.eyeRot.value as THREE.Matrix3).setFromMatrix4(m4.makeRotationFromEuler((i ? right : left).rotation)));
    },
    setPupil(r: number) { for (const m of mats) m.userData.eye.eyePupil.value = r; },
    setLids(open: number) {
      for (const m of mats) {
        const v = m.userData.eye.eyeLids.value as THREE.Vector4;
        const base = m.userData.eye.lidRest as THREE.Vector4 | undefined;
        if (base) v.set(base.y + (base.x - base.y) * open, base.y, base.z, base.w);
      }
    },
  };
  e.look(0, 0);
  return e;
}

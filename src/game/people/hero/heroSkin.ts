// Skin for the hero person. MeshPhysicalMaterial (sheen for the vellus rim) with its lighting replaced by a
// skin model that still runs in the game's forward renderer, one pass, no extra render targets:
//   - diffuse light is taken with softened normals, red softest and blue sharpest, and wraps round the terminator
//     (red light travels furthest under the skin), so fine relief shows in the highlight but not as grey dents;
//   - shadow edges and creases go red-brown, not grey;
//   - thin parts (ears, nose wings, lids) let light through from behind, from a baked thinness map;
//   - two specular lobes (a broad one and a tight oily one), level and roughness per zone from the packed map;
//   - the micro-relief (furrows a third of a millimetre apart) is a tiling normal map laid over the body in its
//     rest pose by three projections, so it has the same true scale everywhere and no seams;
//   - roughness rises where the relief is too fine for the pixel (so skin does not turn to plastic at distance).
// Textures of its own: albedo, normal, packed (R occlusion, G roughness, B thinness, A specular level), detail: 4.
import * as THREE from 'three';

export interface SkinMaps {
  albedo: THREE.Texture;
  normal: THREE.Texture;
  packed: THREE.Texture;
  detail: THREE.Texture;
}

export interface SkinOptions {
  /** Size of the detail tile on the body, metres. */
  detailSize?: number;
  detailStrength?: number;
  /** How far light wraps past the terminator per channel. */
  scatter?: [number, number, number];
  /** Light let through thin parts. */
  translucency?: number;
  normalScale?: number;
}

const loader = new THREE.TextureLoader();

export function loadSkinTexture(url: string, srgb: boolean, repeat = false): Promise<THREE.Texture> {
  return loader.loadAsync(url).then((t) => {
    t.flipY = false;
    t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    t.anisotropy = 8;
    t.wrapS = t.wrapT = repeat ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
    t.needsUpdate = true;
    return t;
  });
}

const PARS = /* glsl */ `
uniform sampler2D skDetail;
uniform float skDetailInv;
uniform float skDetailStrength;
uniform vec3 skScatter;
uniform float skTranslucency;
varying vec3 vSkRest;
varying vec3 vSkRestN;
vec3 skNr, skNg, skNb, skNgeo;
float skThin = 0.0;
float skToksvig = 0.0;
float skCurve = 1.0;
vec3 skLightRaw = vec3( 0.0 );
vec3 skShadowTint( float s ) {
	// the edge of a shadow on skin is red: red light bleeds furthest sideways under the surface
	return pow( vec3( s ), vec3( 0.80, 1.04, 1.14 ) );
}
`;

const NORMAL = /* glsl */ `
skNgeo = normal;
{
	// how tightly the surface turns here: light that enters skin comes out a few millimetres away, so on a nose or
	// an ear (radius under a centimetre) it reaches well round the form, and on a cheek or forehead hardly at all.
	// 1 = a 2 cm radius, the reference the scatter widths are given for.
	float dn = length( fwidth( normal ) ), dp = length( fwidth( vViewPosition ) );
	skCurve = clamp( 0.02 * dn / max( dp, 1e-7 ), 0.4, 1.9 );
}
#ifdef USE_NORMALMAP_TANGENTSPACE
	vec3 mapN = texture2D( normalMap, vNormalMapUv ).xyz * 2.0 - 1.0;
	vec3 mapSoft = texture2D( normalMap, vNormalMapUv, 3.0 ).xyz * 2.0 - 1.0;
	float skLen = length( mapN );
	mapN.xy *= normalScale;
	mapSoft.xy *= normalScale;
	vec3 skBase = normalize( tbn * mapN );
	vec3 skSoft = normalize( tbn * mapSoft );
	// micro-relief in the rest pose: three projections, blended by the rest normal
	vec3 rn = normalize( vSkRestN );
	vec3 bw = pow( abs( rn ), vec3( 4.0 ) );
	bw /= ( bw.x + bw.y + bw.z );
	vec3 rp = vSkRest * skDetailInv;
	vec3 dx = texture2D( skDetail, rp.zy ).xyz * 2.0 - 1.0;
	vec3 dy = texture2D( skDetail, rp.xz ).xyz * 2.0 - 1.0;
	vec3 dz = texture2D( skDetail, rp.xy ).xyz * 2.0 - 1.0;
	float dLen = length( dx ) * bw.x + length( dy ) * bw.y + length( dz ) * bw.z;
	// slope of the relief as a rest-space vector, then carried to view space through the pixel's own tangent plane
	vec3 gRest = ( vec3( 0.0, dx.y, dx.x ) * bw.x + vec3( dy.x, 0.0, dy.y ) * bw.y + vec3( dz.x, dz.y, 0.0 ) * bw.z ) * skDetailStrength;
	vec3 rX = dFdx( vSkRest ), rY = dFdy( vSkRest );
	vec3 pX = dFdx( - vViewPosition ), pY = dFdy( - vViewPosition );
	float m00 = dot( rX, rX ), m01 = dot( rX, rY ), m11 = dot( rY, rY );
	float det = m00 * m11 - m01 * m01;
	vec3 gView = vec3( 0.0 );
	if ( det > 1e-20 ) {
		vec2 rhs = vec2( dot( gRest, rX ), dot( gRest, rY ) );
		vec2 ab = vec2( m11 * rhs.x - m01 * rhs.y, m00 * rhs.y - m01 * rhs.x ) / det;
		gView = ab.x * pX + ab.y * pY;
		// the pixel's tangent vectors carry its size: scale back to a unit slope
		gView *= length( gRest ) / max( length( gView ), 1e-9 );
	}
	normal = normalize( skBase + gView );
	skNb = normalize( mix( skSoft, normal, 0.75 ) );
	skNg = normalize( mix( skNgeo, skSoft, 0.72 ) );
	skNr = normalize( mix( skNgeo, skSoft, 0.38 ) );
	// relief finer than the pixel has averaged out of the maps: give it back as roughness
	skToksvig = clamp( ( 1.0 - skLen ) * 1.2 + ( 1.0 - dLen ) * 0.9, 0.0, 0.6 );
#else
	skNr = skNg = skNb = normal;
#endif
`;

const DIRECT = /* glsl */ `
void RE_Direct_Skin( const in IncidentLight directLight, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in PhysicalMaterial material, inout ReflectedLight reflectedLight ) {
	vec3 L = directLight.direction;
	float dotNL = saturate( dot( geometryNormal, L ) );
	vec3 irradiance = dotNL * directLight.color;
	#ifdef USE_SHEEN
		sheenSpecularDirect += irradiance * BRDF_Sheen( L, geometryViewDir, geometryNormal, material.sheenColor, material.sheenRoughness );
	#endif
	// two lobes
	PhysicalMaterial m2 = material;
	m2.roughness = max( material.roughness * 0.52, 0.09 );
	reflectedLight.directSpecular += irradiance * ( 0.82 * BRDF_GGX( L, geometryViewDir, geometryNormal, material ) + 0.18 * BRDF_GGX( L, geometryViewDir, geometryNormal, m2 ) );
	// diffuse with per-channel softened normals and wrap (energy kept)
	vec3 w = skScatter * ( 0.75 + 0.9 * skThin ) * skCurve;
	vec3 ndl = vec3( dot( skNr, L ), dot( skNg, L ), dot( skNb, L ) );
	vec3 dif = max( ndl + w, vec3( 0.0 ) ) / ( ( 1.0 + w ) * ( 1.0 + w ) );
	// what the wrap adds past the true terminator is light that travelled under the skin: tint it
	vec3 direct = max( ndl, vec3( 0.0 ) );
	vec3 bleed = max( dif - direct * ( 1.0 / ( ( 1.0 + w ) * ( 1.0 + w ) ) ), vec3( 0.0 ) );
	// light only creeps a little way round a form: where the surface as a whole faces well away from the light
	// there is a head in the way, whatever a wrinkle's own slope says (without this, a backlit face in the game,
	// whose shadow map is too coarse to shade the face from its own head, lit every crease orange)
	float skFacing = smoothstep( -0.30, 0.05, dot( skNgeo, L ) );
	bleed *= skFacing;
	dif = min( dif, direct * ( 1.0 / ( ( 1.0 + w ) * ( 1.0 + w ) ) ) + bleed );
	vec3 difCol = directLight.color * ( dif - bleed ) + directLight.color * bleed * vec3( 1.0, 0.68, 0.56 );
	reflectedLight.directDiffuse += difCol * BRDF_Lambert( material.diffuseColor );
	// light through thin parts, lit from behind (taken before the shadow test: the part shadows itself)
	float back = saturate( dot( - skNgeo, L ) * 0.75 + 0.25 );
	reflectedLight.directDiffuse += skLightRaw * ( skThin * skThin * back * skTranslucency ) * vec3( 1.0, 0.24, 0.10 ) * RECIPROCAL_PI * sqrt( material.diffuseColor );
}
#undef RE_Direct
#define RE_Direct RE_Direct_Skin
`;

export function makeSkinMaterial(maps: SkinMaps, o: SkinOptions = {}): THREE.MeshPhysicalMaterial {
  const m = new THREE.MeshPhysicalMaterial({
    map: maps.albedo,
    normalMap: maps.normal,
    roughnessMap: maps.packed,
    aoMap: maps.packed,
    specularIntensityMap: maps.packed,
    roughness: 1,
    metalness: 0,
    ior: 1.4, // F0 0.028
    specularIntensity: 1,
    sheen: 1,
    sheenColor: new THREE.Color(0.05, 0.045, 0.04),
    sheenRoughness: 0.45,
    aoMapIntensity: 1,
  });
  m.normalScale.setScalar(o.normalScale ?? 1);
  const u = {
    skDetail: { value: maps.detail },
    skDetailInv: { value: 1 / (o.detailSize ?? 0.0128) },
    skDetailStrength: { value: o.detailStrength ?? 1 },
    skScatter: { value: new THREE.Vector3(...(o.scatter ?? [0.42, 0.2, 0.1])) },
    skTranslucency: { value: o.translucency ?? 0.9 },
  };
  m.userData.skin = u;
  m.userData.ownTextures = [maps.detail];
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, u);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vSkRest;\nvarying vec3 vSkRestN;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvSkRest = position;\nvSkRestN = normal;');
    const C = THREE.ShaderChunk;
    const lights = C.lights_fragment_begin
      .replace(/directLight\.color \*= (\( directLight\.visible && receiveShadow \) \? get\w*Shadow\([^;]*\) : 1\.0);/g, 'skLightRaw = directLight.color; directLight.color *= skShadowTint( $1 );')
      .replace(/(RE_Direct\( directLight)/g, '$1')
      .replace('vec3 geometryNormal = normal;', 'vec3 geometryNormal = normal;\nmaterial.roughness = min( 1.0, sqrt( material.roughness * material.roughness + skToksvig ) );\nskThin = texture2D( roughnessMap, vRoughnessMapUv ).b;');
    // sky and bounce light take the softened normal (a per-channel split was tried here: under the game's light,
    // bright above and dark below, it drew red lines along every crease)
    const maps2 = C.lights_fragment_maps.replace('getIBLIrradiance( geometryNormal )', 'getIBLIrradiance( skNg )');
    const ao = C.aomap_fragment.replace('reflectedLight.indirectDiffuse *= ambientOcclusion;', 'reflectedLight.indirectDiffuse *= pow( vec3( ambientOcclusion ), vec3( 0.95, 1.0, 1.02 ) ) * vec3( 1.10, 0.97, 0.93 );' /* sky and bounce light come back out of skin a little redder, as the sun's does */);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\n' + PARS)
      .replace('#include <lights_physical_pars_fragment>', '#include <lights_physical_pars_fragment>\n' + DIRECT)
      .replace('#include <normal_fragment_maps>', NORMAL)
      .replace('#include <lights_fragment_begin>', lights)
      .replace('#include <lights_fragment_maps>', maps2)
      .replace('#include <aomap_fragment>', ao);
  };
  m.customProgramCacheKey = () => 'heroSkin4';
  return m;
}

/** The maps of one skinned part of a character, e.g. loadSkinMaps('auntie', 'head'). */
export async function loadSkinMaps(name: string, part: string, lod = 0): Promise<SkinMaps> {
  const base = `/textures/hero/${name}_${part}`;
  const tier = lod <= 0 ? '' : `_lod${Math.min(lod, 2)}`; // half and quarter size cuts (tools/people/hero/build_lods.py)
  const [albedo, normal, packed, detail] = await Promise.all([
    loadSkinTexture(`${base}_albedo${tier}.webp`, true),
    loadSkinTexture(`${base}_normal${tier}.webp`, false),
    loadSkinTexture(`${base}_packed${tier}.webp`, false),
    loadSkinTexture('/textures/hero/skin_detail.webp', false, true),
  ]);
  return { albedo, normal, packed, detail };
}

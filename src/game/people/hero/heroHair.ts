// The hero's hair: strand cards grown by tools/people/hero/build_hair.py (locks of about ten hairs each, plus a
// close cap under them), drawn with hashed alpha so nothing needs sorting, and lit as hair: light scatters along
// the fibre (two shifted highlights, the second tinted by the hair), the mass shades as a volume, roots and inner
// layers sit in the hair's own shadow, and a share of the strands is grey.
// Textures of its own: the strand atlas (R shade, G unused, B strand id, A coverage): 1.
import * as THREE from 'three';
import type { HeroPerson } from './heroPerson';
import { loadSkinTexture } from './heroSkin';

const PARS = /* glsl */ `
uniform vec3 hairDark;
uniform vec3 hairGrey;
uniform float hairGloss;
varying vec2 vHairInfo;
vec3 hairT = vec3( 0.0, 1.0, 0.0 );
float hairId = 0.0;
float hairV = 0.0;
float hairOcc = 1.0;
float hairOpen = 1.0;
float hairKind = 0.0;
float hairIsGrey = 0.0;
vec3 hairTint = vec3( 0.0 );
`;
const MAP = /* glsl */ `
{
	vec4 st = texture2D( map, vMapUv );
	hairId = st.b;
	hairV = vMapUv.y;
	float cap = step( vHairInfo.x, -0.5 );
	// kind 0 hair, 1 brow, 2 facial fuzz, 3 fine hairline hair; the fraction is the lock's share of grey hairs
	hairKind = cap > 0.5 ? 0.0 : floor( vHairInfo.y + 0.001 );
	float share = cap > 0.5 ? vHairInfo.y : fract( vHairInfo.y + 0.001 ) / 0.99;
	float fuzz = step( 1.5, hairKind ) * step( hairKind, 2.5 );
	float fine = step( 2.5, hairKind );
	float brow = step( 0.5, hairKind ) * step( hairKind, 1.5 );
	// keep thin strands from vanishing as the texture shrinks with distance
	float lod = max( 0.0, log2( max( length( dFdx( vMapUv * vec2( 2048.0, 1024.0 ) ) ), length( dFdy( vMapUv * vec2( 2048.0, 1024.0 ) ) ) ) ) );
	diffuseColor.a = clamp( ( st.a - 0.25 ) * ( 2.2 + lod * 1.5 ), 0.0, 1.0 );
	// As a lock shrinks on screen its hairs can no longer be told apart: hashed one by one they read as wire wool,
	// and drawn solid the ribbon reads as a shaving of plastic. Past that point the lock is drawn as a soft tuft:
	// dense along its middle, thinning to nothing at both edges and at the tip.
	float merge = smoothstep( 2.6, 4.6, lod ) * ( 1.0 - cap ) * step( hairKind, 0.5 ) * step( vMapUv.x, 0.5 );
	float fu = fract( vMapUv.x * 8.0 );
	float tuft = smoothstep( 0.02, 0.40, min( fu, 1.0 - fu ) ) * smoothstep( 1.0, 0.72, hairV );
	diffuseColor.a = mix( diffuseColor.a, tuft * 0.95, merge );
	// the cap thins out to nothing at the hairline
	diffuseColor.a *= 1.0 - cap * clamp( - vHairInfo.x - 1.0, 0.0, 1.0 ) * 0.96;
	// one hair is far thinner than a pixel at any distance she is seen from: it covers part of it
	diffuseColor.a *= mix( 1.0, 0.09, fuzz ) * mix( 1.0, 0.62, fine );
	// dyed hair growing out: the first centimetre from the scalp shows far more grey than the lengths
	float gshare = share * ( 1.0 + 2.6 * smoothstep( 0.17, 0.03, hairV ) * ( 1.0 - cap ) * step( hairKind, 0.5 ) ) + cap * 0.14;
	float grey = mix( step( st.b, gshare ), clamp( gshare, 0.0, 1.0 ), merge );
	hairIsGrey = grey;
	// dyed hair: dark, a little warmer and lighter toward the ends where the colour has washed out
	vec3 base = hairDark * ( 0.55 + 0.75 * st.r ) * mix( vec3( 1.0 ), vec3( 1.55, 1.25, 0.95 ), smoothstep( 0.2, 1.0, hairV ) * ( 1.0 - cap ) * 0.7 );
	base = mix( base, hairDark * vec3( 2.1, 1.75, 1.45 ), fine * 0.6 );
	hairTint = mix( base, hairGrey * ( 0.55 + 0.4 * st.r ), grey );
	hairTint = mix( hairTint, vec3( 0.62, 0.52, 0.42 ), fuzz );
	diffuseColor.rgb = hairTint;
	// the hair's own shadow: roots sit in it, and so does every hair with other hair over it
	hairOpen = cap > 0.5 ? 0.0 : clamp( vHairInfo.x, 0.0, 1.0 );
	hairOcc = mix( 0.34, 1.0, smoothstep( 0.0, 0.45, hairV ) ) * mix( 0.16, 1.0, pow( hairOpen, 0.8 ) );
	hairOcc = mix( hairOcc, 0.26, cap );
	hairOcc = mix( hairOcc, 1.0, max( fuzz, brow ) );
	hairOpen = mix( hairOpen, 1.0, max( fuzz, brow ) );
	// fibre direction from the atlas's v across the pixel (follows the skinned, curled card exactly)
	vec3 dpx = dFdx( - vViewPosition ), dpy = dFdy( - vViewPosition );
	vec2 dvx = dFdx( vMapUv ), dvy = dFdy( vMapUv );
	vec3 t = dpx * dvy.x - dpy * dvx.x;
	hairT = normalize( length( t ) > 1e-12 ? t : vec3( 0.0, 1.0, 0.0 ) );
}
`;
const DIRECT = /* glsl */ `
void RE_Direct_Hair( const in IncidentLight directLight, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in PhysicalMaterial material, inout ReflectedLight reflectedLight ) {
	vec3 L = directLight.direction;
	vec3 H = normalize( L + geometryViewDir );
	// diffuse: part fibre (bright when the light is across the hair), part volume
	float tl = dot( hairT, L );
	float fibre = sqrt( max( 0.0, 1.0 - tl * tl ) );
	float vol = saturate( dot( geometryNormal, L ) * 0.6 + 0.4 );
	vec3 irr = directLight.color * vol * mix( 0.55, 1.0, fibre ) * hairOcc;
	reflectedLight.directDiffuse += irr * BRDF_Lambert( material.diffuseColor ) * 1.25;
	// two highlights, shifted along the fibre in opposite directions, broken up strand by strand
	float sh = ( hairId - 0.5 ) * 0.5;
	vec3 t1 = normalize( hairT + geometryNormal * ( -0.10 + sh ) );
	vec3 t2 = normalize( hairT + geometryNormal * ( 0.16 + sh ) );
	float a1 = dot( t1, H ), a2 = dot( t2, H );
	float s1 = pow( sqrt( max( 0.0, 1.0 - a1 * a1 ) ), 70.0 );
	float s2 = pow( sqrt( max( 0.0, 1.0 - a2 * a2 ) ), 18.0 );
	float lit = saturate( dot( geometryNormal, L ) * 1.2 + 0.25 ) * hairOcc;
	reflectedLight.directSpecular += directLight.color * lit * hairGloss * mix( 1.0, 0.25, step( 0.5, hairKind ) ) * ( s1 * 0.07 * vec3( 1.0 ) + s2 * 0.22 * ( hairTint * 2.2 + 0.02 ) );
	// light from behind comes through the outer hairs toward the eye: the bright edge of hair against the sun.
	// Dark hair lets little through and warms it; grey hair and facial fuzz let most of it through
	float through = pow( saturate( dot( - geometryViewDir, L ) * 0.5 + 0.5 ), 5.0 ) * fibre;
	vec3 pass = mix( pow( hairTint, vec3( 0.45 ) ) * vec3( 1.0, 0.72, 0.5 ), vec3( 0.55 ), max( hairIsGrey * 0.8, step( 1.5, hairKind ) * step( hairKind, 2.5 ) ) );
	reflectedLight.directDiffuse += directLight.color * through * hairOpen * hairOpen * pass * 0.22;
}
#undef RE_Direct
#define RE_Direct RE_Direct_Hair
`;

export function makeHairMaterial(atlas: THREE.Texture, dark = '#2a1e17', grey = '#8f8c88', gloss = 1, blended = false): THREE.MeshStandardMaterial {
  // blended: for the facial fuzz, which must not write depth (hashed, each hair became an opaque pixel that the
  // game's ambient occlusion pass then ringed in black)
  const m = new THREE.MeshStandardMaterial({ map: atlas, roughness: 0.95, metalness: 0, side: THREE.DoubleSide, alphaHash: !blended, transparent: blended, depthWrite: !blended });
  const u = { hairDark: { value: new THREE.Color(dark) }, hairGrey: { value: new THREE.Color(grey) }, hairGloss: { value: gloss } };
  m.userData.hair = u;
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, u);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec2 hairInfo;\nvarying vec2 vHairInfo;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvHairInfo = hairInfo;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\n' + PARS)
      .replace('#include <map_fragment>', MAP)
      .replace('#include <lights_physical_pars_fragment>', '#include <lights_physical_pars_fragment>\n' + DIRECT)
      .replace('vec3 totalDiffuse =', 'reflectedLight.indirectDiffuse *= hairOcc;\nreflectedLight.indirectSpecular *= hairOcc * 0.3;\nvec3 totalDiffuse =');
  };
  m.customProgramCacheKey = () => 'heroHair6' + (blended ? 'b' : '');
  return m;
}

const atlases = new Map<string, Promise<THREE.Texture>>();
function hairAtlas(name: string): Promise<THREE.Texture> {
  let a = atlases.get(name);
  if (!a) {
    a = loadSkinTexture(`/textures/hero/${name}_hair.webp`, false).then((t) => { t.wrapS = THREE.ClampToEdgeWrapping; t.wrapT = THREE.RepeatWrapping; return t; });
    atlases.set(name, a);
  }
  return a;
}

/** Eyebrow hairs and the fine fuzz of the face: meshes in the body file (they ride the face's expression shapes),
 *  drawn as hair. */
export async function addFaceHair(hero: HeroPerson): Promise<void> {
  const list = hero.meshes.filter((m) => m.name.endsWith('_brows') || m.name.endsWith('_fuzz'));
  if (!list.length) return;
  const atlas = await hairAtlas(hero.name);
  const mat = makeHairMaterial(atlas, '#1d1612');
  const soft = makeHairMaterial(atlas, '#1d1612', undefined, 1, true);
  for (const m of list) {
    m.castShadow = false;
    const info = m.geometry.getAttribute('uv1');
    if (info) m.geometry.setAttribute('hairInfo', info);
    m.material = m.name.endsWith('_fuzz') ? soft : mat;
    if (m.name.endsWith('_fuzz')) m.renderOrder = 4;
  }
}

export async function addHair(hero: HeroPerson): Promise<void> {
  const lod = hero.lod === 0 ? 0 : 1;
  const [g, atlas] = await Promise.all([hero.loader.loadAsync(`/models/hero/${hero.name}_hair_lod${lod}.glb`), hairAtlas(hero.name)]);
  const mat = makeHairMaterial(atlas);
  const depth = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map: atlas, alphaTest: 0.35, side: THREE.DoubleSide });
  for (const m of hero.attach(g.scene)) {
    // only the close cap throws a shadow: the locks' own would stripe the forehead through a coarse shadow map
    m.castShadow = m.name.endsWith('_haircap');
    const info = m.geometry.getAttribute('uv1');
    if (info) m.geometry.setAttribute('hairInfo', info);
    m.material = mat;
    m.customDepthMaterial = depth;
  }
}

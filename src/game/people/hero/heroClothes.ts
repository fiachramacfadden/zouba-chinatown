// The hero's clothes: separate cloth meshes on her skeleton (tools/people/hero/build_clothes.py).
import * as THREE from 'three';
import type { HeroPerson } from './heroPerson';

interface CoverRule {
  margin: number;
  legHem: number;
  neck: { c: number[]; a: number[]; rx: number; rz: number; ry: number };
  vee: { y: number; tan: number };
  sleeves: Record<'l' | 'r', { o: number[]; a: number[]; t: number }>;
}

/** Is a point of the body (bind pose, metres) under cloth? Same rule as covered_points() in build_clothes.py. */
function covered(p: THREE.Vector3, armL: number, armR: number, r: CoverRule): boolean {
  const mg = r.margin;
  for (const [w, s] of [[armL, r.sleeves.l], [armR, r.sleeves.r]] as const) {
    if (w > 0.5) return (p.x - s.o[0]) * s.a[0] + (p.y - s.o[1]) * s.a[1] + (p.z - s.o[2]) * s.a[2] < s.t - mg;
  }
  if (p.y <= r.legHem + mg) return false;
  {
    const a = r.neck.a, c = r.neck.c;
    const dx = p.x - c[0], dy = p.y - c[1], dz = p.z - c[2];
    const along = Math.min(0, dx * a[0] + dy * a[1] + dz * a[2]);
    const fw = dy * -a[2] + dz * a[1];
    if (Math.hypot(dx / (r.neck.rx + mg), fw / (r.neck.rz + mg), along / (r.neck.ry + mg)) <= 1) return false;
  }
  if (p.z > 0.04 && p.y > r.vee.y - 0.03 - mg && Math.abs(p.x) - (p.y - r.vee.y + mg / r.vee.tan) * r.vee.tan <= mg) return false;
  return true;
}

/** Drop the triangles of the body that the clothes cover (if the body file still has them), so nothing can
 *  poke through when she moves. */
function cullBody(hero: HeroPerson, rule: CoverRule) {
  const body = hero.meshes.find((m) => m.name.endsWith('_body'));
  if (!body || !body.geometry.index) return 0;
  const g = body.geometry;
  const pos = g.attributes.position, si = g.attributes.skinIndex, sw = g.attributes.skinWeight;
  const names = body.skeleton.bones.map((b) => b.name);
  const isArm = (n: string, S: string) => n === `${S}Arm` || n === `${S}ForeArm` || n === `${S}Hand` || n.startsWith(`Bip01_${S[0]}_Finger`);
  const cov = new Uint8Array(pos.count);
  const p = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    let l = 0, r = 0;
    for (let k = 0; k < 4; k++) {
      const n = names[si.getComponent(i, k)] ?? '', w = sw.getComponent(i, k);
      if (isArm(n, 'Left')) l += w; else if (isArm(n, 'Right')) r += w;
    }
    cov[i] = covered(p.fromBufferAttribute(pos, i), l, r, rule) ? 1 : 0;
  }
  const idx = g.index!;
  const keep: number[] = [];
  for (let t = 0; t < idx.count; t += 3) {
    const a = idx.getX(t), b = idx.getX(t + 1), c = idx.getX(t + 2);
    if (!(cov[a] && cov[b] && cov[c])) keep.push(a, b, c);
  }
  const dropped = (idx.count - keep.length) / 3;
  if (dropped) g.setIndex(keep);
  return dropped;
}

const texLoader = new THREE.TextureLoader();
function tex(url: string, srgb: boolean, repeat: boolean, channel = 0): Promise<THREE.Texture> {
  return texLoader.loadAsync(url).then((t) => {
    t.flipY = false;
    t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    t.anisotropy = 8;
    t.wrapS = t.wrapT = repeat ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
    t.channel = channel;
    return t;
  });
}
const optional = (p: Promise<THREE.Texture>) => p.catch(() => null);

export interface ClothLook {
  /** Print, laid in the first UV set (true size: one repeat is 16 cm). */
  print?: THREE.Texture | null;
  colour?: THREE.ColorRepresentation;
  /** Thread structure: normal in rgb, height in alpha, tiling; `weaveSize` metres per repeat. */
  weave: THREE.Texture;
  weaveSize: number;
  weaveStrength?: number;
  /** In the second UV set: seams and creases (normal), and occlusion / wear / thread (packed r, g, b). */
  normal?: THREE.Texture | null;
  packed?: THREE.Texture | null;
  roughness?: number;
  sheen?: number;
  sheenColour?: THREE.ColorRepresentation;
  /** Colour the cloth fades toward where it is worn. */
  fade?: THREE.ColorRepresentation;
  thread?: THREE.ColorRepresentation;
}

/** Woven cloth: MeshPhysicalMaterial (sheen) with the thread structure laid over it in true size, thread-scale
 *  shading of the colour, and wear from a baked map. Textures of its own: print, weave, normal, packed: 4 at most. */
export function makeClothMaterial(l: ClothLook): THREE.MeshPhysicalMaterial {
  const m = new THREE.MeshPhysicalMaterial({
    map: l.print ?? null,
    color: l.print ? '#ffffff' : l.colour ?? '#808080',
    normalMap: l.normal ?? null,
    aoMap: l.packed ?? null,
    roughness: l.roughness ?? 0.82,
    metalness: 0,
    side: THREE.DoubleSide,
    sheen: l.sheen ?? 0.35,
    sheenRoughness: 0.55,
    sheenColor: new THREE.Color(l.sheenColour ?? '#ffffff'),
  });
  const u = {
    clWeave: { value: l.weave },
    clWeaveScale: { value: 0.16 / l.weaveSize }, // the first UV set is in print repeats of 16 cm
    clWeaveStrength: { value: l.weaveStrength ?? 1 },
    clFade: { value: new THREE.Color(l.fade ?? '#c8c8c8') },
    clThread: { value: new THREE.Color(l.thread ?? '#d8d8d8') },
  };
  m.userData.cloth = u;
  m.userData.ownTextures = [l.weave];
  const hasPacked = !!l.packed;
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, u);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec2 vClUv;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvClUv = uv;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
varying vec2 vClUv;
uniform sampler2D clWeave;
uniform float clWeaveScale;
uniform float clWeaveStrength;
uniform vec3 clFade;
uniform vec3 clThread;
vec4 clW;
vec3 clPacked = vec3( 1.0, 0.0, 0.0 );`)
      .replace('#include <map_fragment>', `#include <map_fragment>
clW = texture2D( clWeave, vClUv * clWeaveScale );
${hasPacked ? 'clPacked = texture2D( aoMap, vAoMapUv ).rgb;' : ''}
// threads: the gaps between them are darker, their tops catch the light; worn cloth fades; sewing thread on top
diffuseColor.rgb *= 0.80 + 0.30 * clW.a;
diffuseColor.rgb = mix( diffuseColor.rgb, clFade, clPacked.g * 0.55 );
diffuseColor.rgb = mix( diffuseColor.rgb, clThread, clPacked.b );`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
{
	// the weave as a slope in the cloth's own directions (first UV set), found from screen derivatives
	vec3 q0 = dFdx( - vViewPosition ), q1 = dFdy( - vViewPosition );
	vec2 s0 = dFdx( vClUv ), s1 = dFdy( vClUv );
	vec3 q1p = cross( q1, normal ), q0p = cross( normal, q0 );
	vec3 T = q1p * s0.x + q0p * s1.x, B = q1p * s0.y + q0p * s1.y;
	float dt = max( dot( T, T ), dot( B, B ) );
	float sc = dt == 0.0 ? 0.0 : inversesqrt( dt );
	vec3 wn = clW.xyz * 2.0 - 1.0;
	// fade the threads out before they turn to shimmer: when one repeat is smaller than about two pixels
	float px = length( fwidth( vClUv * clWeaveScale ) ) * 28.0;
	float keep = 1.0 - smoothstep( 0.35, 0.9, px );
	normal = normalize( normal + ( T * wn.x + B * wn.y ) * sc * clWeaveStrength * keep * ( gl_FrontFacing ? 1.0 : -1.0 ) );
}`);
  };
  m.customProgramCacheKey = () => 'heroCloth1' + (hasPacked ? 'p' : '') + (l.print ? 'm' : '') + (l.normal ? 'n' : '');
  return m;
}

export async function addClothes(hero: HeroPerson): Promise<void> {
  const lod = hero.lod === 0 ? 0 : 1;
  let gltf;
  try {
    gltf = await hero.loader.loadAsync(`/models/hero/${hero.name}_clothes_lod${lod}.glb`);
  } catch {
    return; // this character has no clothes file yet
  }
  let rule: CoverRule | null = null;
  let lift = 0;
  gltf.scene.traverse((o) => {
    if (o.userData?.cover) rule = o.userData.cover as CoverRule;
    if (o.userData?.lift) lift = o.userData.lift as number;
  });
  const meshes = hero.attach(gltf.scene);
  // her sandals have soles: everything stands that much higher, and the soles meet the ground
  // the sandals' sole thickness: the life code stands her on it (and locks her feet at that height when she walks)
  if (lift) hero.info.soleLift = lift;
  if (rule) cullBody(hero, rule);
  const T = `/textures/hero/`;
  const n = hero.name;
  const k = lod === 0 ? '' : '_1k'; // the near level takes the half-size maps
  const [print, plain, twill, bN, bP, sN, sP, tN, tP] = await Promise.all([
    tex(`${T}${n}_blouse_print${k}.webp`, true, true),
    tex(`${T}cloth_plain.webp`, false, true),
    tex(`${T}cloth_twill.webp`, false, true),
    optional(tex(`${T}${n}_blouse_normal${k}.webp`, false, false, 1)),
    optional(tex(`${T}${n}_blouse_packed${k}.webp`, false, false, 1)),
    optional(tex(`${T}${n}_slacks_normal${k}.webp`, false, false, 1)),
    optional(tex(`${T}${n}_slacks_packed${k}.webp`, false, false, 1)),
    optional(tex(`${T}cloth_trim_normal.webp`, false, true, 1)),
    optional(tex(`${T}cloth_trim_packed.webp`, false, true, 1)),
  ]);
  for (const t of [tN, tP]) if (t) t.wrapT = THREE.ClampToEdgeWrapping;
  const blouse = makeClothMaterial({ print, weave: plain, weaveSize: 0.008, normal: bN, packed: bP, roughness: 0.78, sheen: 0.45, sheenColour: '#dfe6ff', fade: '#aab4d2', thread: '#5c6ea0' });
  const slacks = makeClothMaterial({ colour: '#1d2029', weave: twill, weaveSize: 0.008, weaveStrength: 1.2, normal: sN, packed: sP, roughness: 0.86, sheen: 0.25, sheenColour: '#8f97b0', fade: '#4a4f5e', thread: '#15171d' });
  const blouseTrim = makeClothMaterial({ print, weave: plain, weaveSize: 0.008, normal: tN, packed: tP, roughness: 0.78, sheen: 0.45, sheenColour: '#dfe6ff', fade: '#aab4d2', thread: '#3f4f86' });
  const slacksTrim = makeClothMaterial({ colour: '#1d2029', weave: twill, weaveSize: 0.008, weaveStrength: 1.2, normal: tN, packed: tP, roughness: 0.86, sheen: 0.25, sheenColour: '#8f97b0', fade: '#4a4f5e', thread: '#0e0f14' });
  const button = new THREE.MeshPhysicalMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: 0.32, clearcoat: 0.6, clearcoatRoughness: 0.25, sheen: 0 });
  const sole = new THREE.MeshPhysicalMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: 0.88, sheen: 0.3, sheenRoughness: 0.7, sheenColor: new THREE.Color('#6a5a4a') });
  const strap = makeClothMaterial({ colour: '#3a2a20', weave: plain, weaveSize: 0.014, weaveStrength: 1.6, normal: tN, packed: tP, roughness: 0.8, sheen: 0.3, sheenColour: '#a08870', fade: '#6a5648', thread: '#8a7460' });
  for (const m of meshes) {
    if (m.name.endsWith('_sandal_sole')) { m.material = sole; continue; }
    if (m.name.endsWith('_sandal_strap')) { m.material = strap; continue; }
    if (m.name.endsWith('_buttons')) m.material = button;
    else if (m.name.endsWith('_slacks_trim')) m.material = slacksTrim;
    else if (m.name.endsWith('_blouse_trim')) m.material = blouseTrim;
    else if (m.name.endsWith('_slacks')) m.material = slacks;
    else if (m.name.endsWith('_blouse')) m.material = blouse;
  }
}

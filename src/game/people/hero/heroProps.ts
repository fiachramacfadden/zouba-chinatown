// What the hero wears and carries that is not cloth: reading glasses on a neck cord, the woven striped market
// bag with her shopping, and a coin purse. Geometry and textures come from tools/people/hero/build_props.py.
//
//   glasses  'none' (default), 'worn' (low on the nose); 'hanging' is kept as a name but draws nothing (no cord)
//   bag      in her left hand: fingers hooked through the handles, the bag a damped pendulum hung from them
//            that answers the hand's motion and is kept off the leg
//   purse    in her right hand, or 'none'
// Runtime API: (hero as any).props (HeroProps). Workshop shots: flags.glasses, flags.bag, flags.purse, flags.lens.
//
// Woven plastic, webbing, binding tape and the braided cord are drawn by one shader from the mesh's uv (metres
// along and across the material): strips passing over and under each other, each with its own tint, bowed
// profile and extrusion lines, fading to their mean when a strip is smaller than a pixel. The only textures:
// prop_wear (old creases as a normal, scuffs in blue), prop_leaf, prop_news. At most 2 per material.
import * as THREE from 'three';
import type { HeroPerson } from './heroPerson';

export type GlassesState = 'hanging' | 'worn' | 'none';

export interface HeroProps {
  setGlasses(s: GlassesState): void;
  setBag(on: boolean): void;
  setPurse(on: boolean): void;
  /** 'fast': thin transparent lens with reflections (one pass). 'refract': true refraction (three.js transmission: one more scene pass). */
  setLens(mode: 'fast' | 'refract'): void;
  /** Let the bag come to rest for the pose she is in (stills). */
  settle(): void;
  /** One step of the bag's swing; called from hero.update. */
  step(dt: number): void;
  readonly glasses: GlassesState;
  readonly bag: THREE.Object3D | null;
}

const texLoader = new THREE.TextureLoader();
function tex(url: string, srgb: boolean, repeat = true): Promise<THREE.Texture> {
  return texLoader.loadAsync(url).then((t) => {
    t.flipY = false;
    t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    t.anisotropy = 8;
    t.wrapS = t.wrapT = repeat ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
    return t;
  });
}

interface WeaveOptions {
  /** Strip width along u and along v, metres. */
  pitch: [number, number];
  /** Colours of the strips that run along v, as [colour, count] runs that repeat; and of those that run along u. */
  warp: [string, number][];
  weft: string;
  relief?: number;
  roughness?: number;
  /** Fine lines along each strip (extrusion marks): strength, and how many per strip. */
  stria?: number;
  striaN?: number;
  /** Size of the wear texture on the surface, metres; strength of its creases; how much scuffing lightens. */
  wearSize?: number;
  crease?: number;
  scuff?: number;
  side?: THREE.Side;
  /** Gaps between strips show what is behind as a dark line. */
  gap?: number;
  /** How much the crossing strips take the colour of the ones they cross (clear tape over coloured tape). */
  tint?: number;
}

/** Woven strips, drawn from uv in metres. */
export function weaveMaterial(wear: THREE.Texture, o: WeaveOptions): THREE.MeshPhysicalMaterial {
  const m = new THREE.MeshPhysicalMaterial({ color: '#ffffff', roughness: o.roughness ?? 0.32, metalness: 0, normalMap: wear, side: o.side ?? THREE.FrontSide, ior: 1.49, specularIntensity: 1 });
  const runs = o.warp.slice(0, 6);
  const period = runs.reduce((a, r) => a + r[1], 0);
  let acc = 0;
  const pick = runs.map(([c, n], i) => {
    acc += n;
    const col = new THREE.Color(c);
    return `${i ? 'else ' : ''}${i === runs.length - 1 ? '' : `if ( p < ${acc.toFixed(1)} ) `}c = vec3( ${col.r.toFixed(4)}, ${col.g.toFixed(4)}, ${col.b.toFixed(4)} );`;
  }).join('\n\t');
  const weft = new THREE.Color(o.weft);
  const u = {
    wvPitch: { value: new THREE.Vector2(...o.pitch) },
    wvRelief: { value: o.relief ?? 0.55 },
    wvStria: { value: new THREE.Vector2(o.stria ?? 0.12, o.striaN ?? 26) },
    wvWear: { value: new THREE.Vector3(1 / (o.wearSize ?? 0.3), o.crease ?? 0.5, o.scuff ?? 0.25) },
    wvRough: { value: o.roughness ?? 0.32 },
    wvGap: { value: o.gap ?? 0.5 },
    wvTint: { value: o.tint ?? 0 },
  };
  m.userData.weave = u;
  m.userData.ownTextures = [wear];
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, u);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec2 vPropUv;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvPropUv = uv;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', /* glsl */ `#include <common>
varying vec2 vPropUv;
uniform vec2 wvPitch;
uniform float wvRelief;
uniform vec2 wvStria;
uniform vec3 wvWear;
uniform float wvRough;
uniform float wvGap;
uniform float wvTint;
vec2 wvSlope = vec2( 0.0 );
float wvFade = 0.0;
float wvScuff = 0.0;
float wvHash( float n ) { return fract( sin( n * 127.1 + 311.7 ) * 43758.5453 ); }
vec3 wvWarp( float i ) {
	float p = mod( i, ${period.toFixed(1)} );
	vec3 c;
	${pick}
	return c;
}`)
      .replace('#include <map_fragment>', /* glsl */ `
{
	vec2 g = vPropUv / wvPitch;
	vec2 id = floor( g ), f = fract( g );
	vec2 fwv = fwidth( g );
	wvFade = smoothstep( 0.14, 0.6, max( fwv.x, fwv.y ) );
	bool warpTop = mod( id.x + id.y, 2.0 ) < 0.5;
	float across = warpTop ? f.x : f.y;
	float along = warpTop ? f.y : f.x;
	float sid = warpTop ? id.x : id.y + 4096.0;
	vec3 warpCol = wvWarp( id.x );
	vec3 weftCol = mix( vec3( ${weft.r.toFixed(4)}, ${weft.g.toFixed(4)}, ${weft.b.toFixed(4)} ), warpCol * 1.12 + 0.03, wvTint );
	float h1 = wvHash( sid ), h2 = wvHash( sid * 1.7 + id.x * 0.13 + id.y * 0.29 );
	vec3 top = ( warpTop ? warpCol : weftCol ) * ( 0.90 + 0.17 * h1 ) * ( 0.97 + 0.06 * h2 );
	// extrusion lines along the strip, the dark slit either side of it, and the dip where it goes under its neighbours
	float st = sin( across * wvStria.y + h1 * 40.0 ) * 0.6 + sin( across * wvStria.y * 2.7 + h1 * 91.0 ) * 0.4;
	float edge = smoothstep( 0.0, 0.07, across ) * smoothstep( 1.0, 0.93, across );
	float dip = sin( 3.14159265 * along );
	vec3 col = top * ( 1.0 + 0.05 * st * wvStria.x * 8.0 ) * mix( 1.0 - wvGap, 1.0, edge ) * mix( 0.80, 1.0, dip );
	vec3 avg = 0.5 * ( warpCol + weftCol ) * ( 0.96 - 0.10 * wvGap );
	vec4 wear = texture2D( normalMap, vPropUv * wvWear.x );
	wvScuff = wear.b;
	col = mix( col, avg, wvFade );
	// scuffing whitens the plastic where it has been rubbed; grime sits in the low parts
	col = mix( col, vec3( dot( col, vec3( 0.333 ) ) ) * 1.25 + 0.05, wvWear.z * smoothstep( 0.55, 0.95, wvScuff ) );
	col *= 1.0 - 0.18 * wvWear.z * smoothstep( 0.45, 0.1, wvScuff );
	diffuseColor.rgb *= col;
	float sa = - cos( 3.14159265 * along ) * wvRelief;
	float sc = ( across - 0.5 ) * 2.0;
	sc = sc * sc * sc * wvRelief * 1.1 + st * wvStria.x;
	wvSlope = ( warpTop ? vec2( sc, sa ) : vec2( sa, sc ) ) * ( 1.0 - wvFade ) + ( wear.xy * 2.0 - 1.0 ) * wvWear.y;
}`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = clamp( wvRough + 0.22 * wvFade + 0.25 * smoothstep( 0.5, 0.95, wvScuff ) * wvWear.z * 2.0, 0.04, 1.0 );')
      .replace('#include <normal_fragment_maps>', 'normal = normalize( tbn * vec3( - wvSlope, 1.0 ) );');
  };
  m.customProgramCacheKey = () => 'heroWeave:' + JSON.stringify([o.warp, o.weft]);
  return m;
}

/** The lens: nearly clear, but its reflections stay at full strength (alpha follows the reflection, not just the glass). */
function lensMaterial(): THREE.MeshPhysicalMaterial {
  const m = new THREE.MeshPhysicalMaterial({ color: '#f4f8f6', roughness: 0.03, metalness: 0, ior: 1.53, transparent: true, opacity: 0.015, depthWrite: false, side: THREE.FrontSide,
    specularIntensity: 0.55, specularColor: new THREE.Color(0.72, 1.0, 0.84), envMapIntensity: 1.0 }); // coated: about half the bare reflection, green residual
  m.blending = THREE.CustomBlending;
  m.blendSrc = THREE.OneFactor;
  m.blendDst = THREE.OneMinusSrcAlphaFactor;
  m.onBeforeCompile = (sh) => {
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <opaque_fragment>', 'float lensA = clamp( diffuseColor.a + dot( totalSpecular, vec3( 0.3333 ) ), 0.0, 1.0 );\noutgoingLight = totalDiffuse * diffuseColor.a + totalSpecular;\ndiffuseColor.a = lensA;\n#include <opaque_fragment>')
      .replace('#include <premultiplied_alpha_fragment>', '');
  };
  m.customProgramCacheKey = () => 'heroLens1';
  return m;
}

const CURL_BAG = [[0.35, 0.4, 0.5], [0.30, 1.25, 0.62], [0.34, 1.30, 0.64], [0.38, 1.32, 0.64], [0.42, 1.28, 0.6]]; // thumb, index .. little: radians per joint
const CURL_PURSE = [[0.35, 0.35, 0.35], [0.5, 0.85, 0.5], [0.55, 0.95, 0.55], [0.6, 1.0, 0.55], [0.6, 1.0, 0.55]];

export async function addProps(hero: HeroPerson): Promise<void> {
  if (hero.lod > 2) return; // the crowd level keeps what she carries (welded coarser by heroLod.ts); the far card has it baked in
  const lod = hero.lod === 0 ? 0 : 1;
  let gltf;
  try {
    gltf = await hero.loader.loadAsync(`/models/hero/${hero.name}_props_lod${lod}.glb`);
  } catch {
    return; // this character has none
  }
  const [wear, leaf, news] = await Promise.all([tex('/textures/hero/prop_wear.webp', false), tex('/textures/hero/prop_leaf.webp', true, false), tex('/textures/hero/prop_news.webp', true)]);
  const scene = gltf.scene;
  const bag = scene.getObjectByName('bag') ?? null;
  const info = (bag?.userData ?? {}) as { com?: number; depth?: number };

  // ---- materials, by the name the builder gave each mesh
  const gold = new THREE.MeshPhysicalMaterial({ color: '#c8a45c', metalness: 1, roughness: 0.24, envMapIntensity: 1.3 });
  const mats: Record<string, THREE.Material> = {
    glasses_metal: gold,
    glasses_dark: new THREE.MeshStandardMaterial({ color: '#15110c', roughness: 0.7 }),
    glasses_tip: new THREE.MeshPhysicalMaterial({ color: '#2b1509', roughness: 0.28, clearcoat: 1, clearcoatRoughness: 0.12 }),
    glasses_rubber: new THREE.MeshPhysicalMaterial({ color: '#1b1b1c', roughness: 0.62 }),
    glasses_pad: new THREE.MeshPhysicalMaterial({ color: '#e9e4d6', roughness: 0.22, transparent: true, opacity: 0.5, ior: 1.41 }),
    glasses_nylon: new THREE.MeshPhysicalMaterial({ color: '#f1f1ee', roughness: 0.2, transparent: true, opacity: 0.45 }),
    glasses_lens_edge: new THREE.MeshPhysicalMaterial({ color: '#dfe7e4', roughness: 0.5, transparent: true, opacity: 0.42, depthWrite: false }),
    glasses_lens: lensMaterial(),
    glasses_cord: weaveMaterial(wear, { pitch: [0.0011, 0.0011], warp: [['#17171a', 3], ['#3a3320', 1]], weft: '#101012', relief: 0.9, roughness: 0.62, stria: 0.05, crease: 0.0, scuff: 0.0, gap: 0.7 }),
    bag_body: weaveMaterial(wear, { pitch: [0.0052, 0.0052], warp: [['#b3231d', 7], ['#e9e6dc', 2], ['#1f3f8f', 5], ['#e9e6dc', 2], ['#d9a21b', 1], ['#e9e6dc', 1]], weft: '#e2dfd4', relief: 0.62, roughness: 0.25, stria: 0.13, striaN: 30, wearSize: 0.33, crease: 0.55, scuff: 0.3, side: THREE.DoubleSide, gap: 0.5, tint: 0.62 }),
    bag_strap: weaveMaterial(wear, { pitch: [0.0021, 0.0012], warp: [['#1b2f6e', 1]], weft: '#1a2c66', relief: 0.75, roughness: 0.5, stria: 0.04, wearSize: 0.12, crease: 0.25, scuff: 0.35, side: THREE.DoubleSide, gap: 0.6 }),
    bag_binding: weaveMaterial(wear, { pitch: [0.0012, 0.0012], warp: [['#1d357d', 1]], weft: '#1c3275', relief: 0.6, roughness: 0.5, stria: 0.03, wearSize: 0.1, crease: 0.3, scuff: 0.3, gap: 0.5 }),
    bag_stitch: new THREE.MeshStandardMaterial({ color: '#d8d4c6', roughness: 0.8 }),
    bag_fill: new THREE.MeshStandardMaterial({ color: '#0b0a09', roughness: 1 }),
    bag_parcel: new THREE.MeshStandardMaterial({ map: news, roughness: 0.92, normalMap: wear, normalScale: new THREE.Vector2(0.5, 0.5) }),
    bag_pink: new THREE.MeshPhysicalMaterial({ color: '#e7708f', roughness: 0.3, normalMap: wear, normalScale: new THREE.Vector2(2.2, 2.2), clearcoat: 0.6, clearcoatRoughness: 0.25, sheen: 0.4, sheenColor: new THREE.Color('#ffd0dc'), transparent: true, opacity: 0.93 }),
    bag_stems: new THREE.MeshPhysicalMaterial({ color: '#7f9a56', roughness: 0.45, sheen: 0.3, sheenColor: new THREE.Color('#d7f0a0') }),
    bag_leaves: new THREE.MeshPhysicalMaterial({ map: leaf, alphaTest: 0.5, side: THREE.DoubleSide, roughness: 0.5, bumpMap: leaf, bumpScale: 1.2, sheen: 0.5, sheenColor: new THREE.Color('#8fb07a'), sheenRoughness: 0.6 }),
    bag_onion: new THREE.MeshPhysicalMaterial({ color: '#ffffff', roughness: 0.4 }),
    purse_body: weaveMaterial(wear, { pitch: [0.00062, 0.00062], warp: [['#7c1d2a', 1]], weft: '#6e1a25', relief: 0.5, roughness: 0.55, stria: 0.03, wearSize: 0.09, crease: 0.5, scuff: 0.5, gap: 0.45 }),
    purse_tape: weaveMaterial(wear, { pitch: [0.0007, 0.0007], warp: [['#5a141d', 1]], weft: '#54131b', relief: 0.5, roughness: 0.6, stria: 0.02, wearSize: 0.05, crease: 0.1, scuff: 0.3, gap: 0.4 }),
    purse_metal: new THREE.MeshPhysicalMaterial({ color: '#b9a377', metalness: 1, roughness: 0.34 }),
  };
  (wear as THREE.Texture).repeat.set(1, 1);
  // spring onion: white at the root, green up the leaf (uv.x runs root to tip)
  mats.bag_onion.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vPropUv;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvPropUv = uv;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vPropUv;')
      .replace('#include <map_fragment>', 'diffuseColor.rgb *= mix( vec3( 0.80, 0.82, 0.70 ), mix( vec3( 0.22, 0.42, 0.10 ), vec3( 0.07, 0.20, 0.05 ), smoothstep( 0.45, 1.0, vPropUv.x ) ), smoothstep( 0.30, 0.52, vPropUv.x ) );');
  };
  mats.bag_onion.customProgramCacheKey = () => 'heroOnion';
  (mats.bag_parcel as THREE.MeshStandardMaterial).normalMap!.repeat.set(1, 1);
  const noShadow = new Set<THREE.Object3D>();
  scene.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh) return;
    const name = (m.material as THREE.Material).name;
    if (mats[name]) m.material = mats[name];
    if (/lens|nylon|pad/.test(name)) noShadow.add(m);
    m.castShadow = !noShadow.has(m);
    m.receiveShadow = true;
    if (/lens/.test(name)) m.renderOrder = 3;
  });

  // ---- attach: skinned parts to her bones, the bag to her own node (it swings on its own)
  if (bag) bag.removeFromParent();
  const skinned = hero.attach(scene);
  for (const m of skinned) if (noShadow.has(m)) m.castShadow = false; // clear parts throw no shadow
  const worn = skinned.filter((m) => m.name.startsWith('worn_'));
  const hang = skinned.filter((m) => m.name.startsWith('hang_'));
  const purse = skinned.filter((m) => m.name.startsWith('purse_'));
  if (bag) {
    hero.group.add(bag);
    bag.matrixAutoUpdate = false;
    bag.traverse((o) => { o.frustumCulled = false; });
  }

  // ---- hands: the fingers have no animation of their own, so the grip is set here every frame
  const bind = new Map<string, THREE.Quaternion>();
  const finger = (side: 'L' | 'R', f: number, seg: number) => hero.bones.get(`Bip01_${side}_Finger${f}${seg ? seg : ''}`);
  for (const s of ['L', 'R'] as const) for (let f = 0; f < 5; f++) for (let k = 0; k < 3; k++) {
    const b = finger(s, f, k);
    if (b) bind.set(b.name, b.quaternion.clone());
  }
  const qz = new THREE.Quaternion(), zAxis = new THREE.Vector3(0, 0, 1), yAxis = new THREE.Vector3(0, 1, 0), q2 = new THREE.Quaternion();
  const pose = (side: 'L' | 'R', curl: number[][] | null) => {
    for (let f = 0; f < 5; f++) for (let k = 0; k < 3; k++) {
      const b = finger(side, f, k);
      if (!b) continue;
      b.quaternion.copy(bind.get(b.name)!);
      if (!curl) continue;
      qz.setFromAxisAngle(zAxis, curl[f][k]);
      if (f === 0 && k === 0) qz.multiply(q2.setFromAxisAngle(yAxis, side === 'L' ? -0.5 : -0.5)); // the thumb swings across the palm
      b.quaternion.multiply(qz);
    }
  };

  // ---- the bag as a pendulum hung from the hooked fingers
  const L = info.com ?? 0.36;
  const halfDepth = (info.depth ?? 0.13) / 2;
  const pivot = new THREE.Vector3(), com = new THREE.Vector3(), prev = new THREE.Vector3();
  const a = new THREE.Vector3(), b2 = new THREE.Vector3(), c = new THREE.Vector3(), d = new THREE.Vector3();
  const mW = new THREE.Matrix4(), inv = new THREE.Matrix4();
  const X = new THREE.Vector3(), Y = new THREE.Vector3(), Z = new THREE.Vector3(), fwd = new THREE.Vector3();
  let started = false;
  let state = { glasses: 'none' as GlassesState, bag: true, purse: true };
  const legBones = ['LeftUpLeg', 'LeftLeg', 'LeftFoot'].map((n) => hero.bones.get(n)!);
  const grip = () => {
    // the handles lie across the palm side of the first finger joints
    pivot.set(0, 0, 0);
    let n = 0;
    for (let f = 1; f < 5; f++) {
      const b0 = finger('L', f, 0), b1 = finger('L', f, 1);
      if (!b0 || !b1) continue;
      pivot.add(a.setFromMatrixPosition(b0.matrixWorld).multiplyScalar(0.5)).add(b2.setFromMatrixPosition(b1.matrixWorld).multiplyScalar(0.5));
      n++;
    }
    pivot.multiplyScalar(1 / Math.max(n, 1));
    const f2 = finger('L', 2, 0);
    if (f2) pivot.addScaledVector(a.setFromMatrixColumn(f2.matrixWorld, 1).normalize(), 0.015);
  };
  const probe = new THREE.Vector3(), push = new THREE.Vector3();
  const collide = () => {
    // keep the bag clear of the leg. The bag is a slab, long in her direction of travel: test its middle, both
    // ends and its upper part against capsules round the thigh and shin, measured level with the ground
    const R = 0.062 + halfDepth + 0.012;
    hero.group.getWorldDirection(fwd);
    for (const [along, up] of [[0, 1], [-0.13, 1], [0.13, 1], [0, 0.55], [0.12, 0.55], [-0.12, 0.55]]) {
      probe.copy(pivot).addScaledVector(d.subVectors(com, pivot), up).addScaledVector(fwd, along);
      for (let i = 0; i < 2; i++) {
        a.setFromMatrixPosition(legBones[i].matrixWorld);
        b2.setFromMatrixPosition(legBones[i + 1].matrixWorld);
        d.subVectors(b2, a);
        const t = THREE.MathUtils.clamp(c.subVectors(probe, a).dot(d) / d.lengthSq(), 0, 1);
        c.copy(a).addScaledVector(d, t);
        push.subVectors(probe, c);
        // only sideways: the bag slides along the leg, it is not shoved forward or back by it
        push.addScaledVector(fwd, -push.dot(fwd));
        push.y = 0;
        const dist = push.length();
        if (dist < R) {
          if (dist < 1e-4) push.set(1, 0, 0).applyQuaternion(hero.group.getWorldQuaternion(new THREE.Quaternion()));
          push.normalize();
          com.addScaledVector(push, (R - dist) / Math.max(up, 0.3));
          const vIn = c.subVectors(com, prev).dot(push);
          if (vIn < 0) prev.addScaledVector(push, vIn * 0.9);
        }
      }
    }
  };
  const place = () => {
    if (!bag) return;
    Y.subVectors(pivot, com).normalize();
    hero.group.getWorldDirection(fwd); // her forward (+z of the group)
    X.copy(fwd).addScaledVector(Y, -fwd.dot(Y)).normalize();
    Z.crossVectors(X, Y);
    mW.makeBasis(X, Y, Z).setPosition(pivot);
    inv.copy(hero.group.matrixWorld).invert();
    bag.matrix.multiplyMatrices(inv, mW);
    bag.matrixWorldNeedsUpdate = true;
  };
  // The swing is worked out relative to her hips (level with the ground), so walking on the spot, real travel
  // and a clip that loops back to its start all give the same motion: only the arm's own movement drives it.
  const hips = hero.bones.get('Bip01')!;
  const hip = new THREE.Vector3(), lastHip = new THREE.Vector3();
  const sim = (dt: number, damp: number) => {
    grip();
    hip.setFromMatrixPosition(hips.matrixWorld);
    hip.y = 0;
    if (!started) { com.copy(pivot).y -= L; prev.copy(com); lastHip.copy(hip); started = true; }
    // carry the bob along with the hips
    d.subVectors(hip, lastHip);
    com.add(d); prev.add(d);
    lastHip.copy(hip);
    const n = Math.max(1, Math.ceil(dt / (1 / 120)));
    const h = dt / n;
    for (let i = 0; i < n; i++) {
      c.subVectors(com, prev).multiplyScalar(damp);
      prev.copy(com);
      com.add(c);
      com.y -= 9.81 * h * h;
      d.subVectors(com, pivot).setLength(L);
      com.copy(pivot).add(d);
      collide();
      d.subVectors(com, pivot).setLength(L);
      com.copy(pivot).add(d);
    }
    // a full bag never swings far: hold it within 28 degrees of plumb
    d.subVectors(com, pivot);
    const hor = Math.hypot(d.x, d.z), maxHor = L * 0.47;
    if (hor > maxHor) { d.x *= maxHor / hor; d.z *= maxHor / hor; d.y = -Math.sqrt(L * L - maxHor * maxHor); com.copy(pivot).add(d); }
    place();
  };
  // an arm with a load on it swings less than a free one: ease the carrying arm toward its own average pose
  const calmBones = ['LeftArm', 'LeftForeArm'].map((n) => hero.bones.get(n)!).filter(Boolean);
  const calmAvg = calmBones.map((b) => b.quaternion.clone());
  let calmOn = false;
  const calm = (dt: number) => {
    calmBones.forEach((b, i) => {
      if (!calmOn) calmAvg[i].copy(b.quaternion);
      else calmAvg[i].slerp(b.quaternion, Math.min(1, dt / 0.9));
      b.quaternion.slerp(calmAvg[i], 0.6);
    });
    calmOn = true;
  };
  const applyHands = () => {
    pose('L', state.bag ? CURL_BAG : null);
    pose('R', state.purse ? CURL_PURSE : null);
  };
  const show = () => {
    // No neck cord: it floated clear of the neck and read as a stray black line. Without it there is nothing to
    // hang the pair from, so 'hanging' draws nothing (the pair is in her bag) until a cord that drapes exists.
    for (const m of worn) m.visible = state.glasses === 'worn' && !m.name.includes('cord');
    for (const m of hang) m.visible = false;
    for (const m of purse) m.visible = state.purse;
    if (bag) bag.visible = state.bag;
  };
  const props: HeroProps = {
    get glasses() { return state.glasses; },
    bag,
    setGlasses(s) { state.glasses = s; show(); },
    setBag(on) { state.bag = on; show(); },
    setPurse(on) { state.purse = on; show(); },
    setLens(mode) {
      const lm = mats.glasses_lens as THREE.MeshPhysicalMaterial;
      if (mode === 'refract') {
        lm.transmission = 1; lm.thickness = 0.0026; lm.opacity = 1; lm.transparent = false; lm.blending = THREE.NormalBlending; lm.side = THREE.FrontSide;
        lm.onBeforeCompile = () => {};
        lm.customProgramCacheKey = () => 'heroLensRefract';
      }
      lm.needsUpdate = true;
    },
    settle() {
      applyHands();
      calmOn = false;
      hero.group.updateMatrixWorld(true);
      started = false;
      for (let i = 0; i < 300; i++) sim(1 / 120, 0.9);
    },
    step(dt) {
      if (!bag || !state.bag) return;
      sim(Math.min(dt, 0.05), 0.988);
    },
  };
  (hero as unknown as { props: HeroProps }).props = props;
  show();
  hero.updaters.push((dt) => {
    applyHands();
    if (state.bag) calm(dt);
    hero.group.updateMatrixWorld(true);
    props.step(dt);
  });
  // workshop shots: states from flags; the bag is brought to where it would be at that moment of the clip
  hero.shotHooks.push((spec) => {
    const s = spec as { flags?: Record<string, unknown>; clip?: string | null; t?: number };
    const f = s.flags ?? {};
    state = { glasses: (f.glasses as GlassesState) ?? 'none', bag: f.bag !== false, purse: f.purse !== false };
    if (f.lens === 'refract') props.setLens('refract');
    show();
    applyHands();
    if (!bag || !state.bag) return;
    const t = s.t ?? 0;
    if (s.clip && f.swing !== false) {
      // run the clip up to the frame so the swing is the one that moment would have
      started = false;
      calmOn = false;
      const lead = 3, dur = hero.clips.get(s.clip)?.duration ?? 1;
      for (let tt = t - lead; tt < t + 1e-6; tt += 1 / 60) {
        hero.seek(((tt % dur) + dur) % dur);
        calm(1 / 60);
        hero.group.updateMatrixWorld(true);
        sim(1 / 60, tt < t - lead + 0.6 ? 0.95 : 0.988);
      }
    } else props.settle();
  });
}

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
  /** Cloth that moves at run time (see ClothMotion): the mesh needs a `clFree` attribute. */
  motion?: { uniforms: Record<string, THREE.IUniform>; folds: boolean };
}

// ---- cloth that moves ---------------------------------------------------------------------------------------
// The drape is solved once, at build time, and skinned; on its own it rides along like a shell. Two cheap things
// at run time make it behave like cloth where the eye looks for it:
//   sway   the free ends (blouse hem, sleeve ends, trouser hems) each hang from a damped spring that follows the
//          body: they lag behind a step, swing past and settle. Each vertex carries how free it is (1 at the hem,
//          0 a hand's width up), so the motion fades into the skinned cloth with no seam. One vec3 per region.
//   folds  the slacks crease afresh behind a bending knee and across the front of a lifting hip: a displacement
//          along the normal (and the matching change of normal) laid over the bind pose, scaled by how far the
//          joint is bent this frame.
// No extra draw calls, no textures; five springs and four angles per person per frame.
const MOTION_PARS = /* glsl */ `
attribute vec2 clFree;
uniform vec3 clSway[ 5 ];
uniform vec4 clFlex;
uniform vec3 clKnee;
uniform vec3 clHip;
float clFoldH = 0.0;
`;
const MOTION_FOLDS = /* glsl */ `
{
	float sgn = position.x > 0.0 ? 1.0 : -1.0;
	float fk = position.x > 0.0 ? clFlex.x : clFlex.y;
	float fh = position.x > 0.0 ? clFlex.z : clFlex.w;
	// behind the knee: three or four cross folds that deepen as it bends
	float yk = position.y - clKnee.y;
	float ek = exp( - yk * yk / ( 0.055 * 0.055 ) ) * smoothstep( 0.0, 0.6, - normal.z );
	float pk = yk * 6.2832 / 0.024 + sin( position.x * 70.0 ) * 1.3;
	// across the front of the hip: diagonal folds running down toward the inseam
	float d = position.y - clHip.y + ( abs( position.x ) - clHip.x ) * 0.8;
	float eh = exp( - d * d / ( 0.06 * 0.06 ) ) * smoothstep( 0.1, 0.7, normal.z ) * smoothstep( clHip.y - 0.16, clHip.y - 0.06, position.y );
	float ph = ( position.y - abs( position.x ) * 0.8 ) * 6.2832 / 0.03 + sin( position.y * 55.0 ) * 1.2;
	float ak = 0.0042 * fk * ek, ah = 0.0040 * fh * eh;
	clFoldH = ak * sin( pk ) + ah * sin( ph );
	vec3 grad = ak * cos( pk ) * vec3( 0.0, 6.2832 / 0.024, 0.0 ) + ah * cos( ph ) * vec3( - sgn * 0.8, 1.0, 0.0 ) * ( 6.2832 / 0.03 );
	grad -= objectNormal * dot( objectNormal, grad );
	objectNormal = normalize( objectNormal - grad );
}
`;

const REGION = { hem: 0, sleeveL: 1, sleeveR: 2, legL: 3, legR: 4 } as const;

/** Gives every cloth vertex its region and how free it is, and returns the per-frame update. */
function clothMotion(hero: HeroPerson, meshes: THREE.SkinnedMesh[], rule: CoverRule | null) {
  const uniforms = {
    clSway: { value: [0, 1, 2, 3, 4].map(() => new THREE.Vector3()) },
    clFlex: { value: new THREE.Vector4() },
    clKnee: { value: new THREE.Vector3() },
    clHip: { value: new THREE.Vector3() },
  };
  // joint positions in the bind pose, in the cloth meshes' own frame (she has not been posed yet at load)
  const body = meshes[0];
  hero.group.updateMatrixWorld(true);
  const bind = (name: string) => {
    const b = hero.bones.get(name);
    return b ? body.worldToLocal(b.getWorldPosition(new THREE.Vector3())) : new THREE.Vector3();
  };
  const knee = bind('LeftLeg'), hip = bind('LeftUpLeg');
  uniforms.clKnee.value.copy(knee);
  uniforms.clHip.value.set(Math.abs(hip.x), hip.y, hip.z);
  let hemY = Infinity, legHem = rule?.legHem ?? 0.2;
  const blouse = meshes.find((m) => m.name.endsWith('_blouse'));
  const armW = (m: THREE.SkinnedMesh, i: number) => {
    const si = m.geometry.attributes.skinIndex, sw = m.geometry.attributes.skinWeight;
    let l = 0, r = 0;
    for (let k = 0; k < 4; k++) {
      const n = m.skeleton.bones[si.getComponent(i, k)]?.name ?? '', w = sw.getComponent(i, k);
      if (n === 'LeftArm' || n === 'LeftForeArm' || n === 'LeftShoulder') l += n === 'LeftShoulder' ? 0 : w; else if (n === 'RightArm' || n === 'RightForeArm') r += w;
    }
    return [l, r];
  };
  if (blouse) {
    const p = blouse.geometry.attributes.position;
    for (let i = 0; i < p.count; i++) { const [l, r] = armW(blouse, i); if (l + r < 0.2) hemY = Math.min(hemY, p.getY(i)); }
  }
  const ss = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
  for (const m of meshes) {
    const isBlouse = m.name.includes('_blouse') || m.name.endsWith('_buttons');
    const isSlacks = m.name.includes('_slacks');
    if (!isBlouse && !isSlacks) continue;
    const p = m.geometry.attributes.position;
    const a = new Float32Array(p.count * 2);
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
      let region = 0, free = 0;
      if (isSlacks) {
        region = x > 0 ? REGION.legL : REGION.legR;
        free = 1 - ss(legHem, legHem + 0.17, y);
      } else {
        const [l, r] = armW(m, i);
        const s = l > 0.5 ? rule?.sleeves.l : r > 0.5 ? rule?.sleeves.r : null;
        if (s) {
          region = l > 0.5 ? REGION.sleeveL : REGION.sleeveR;
          const along = (x - s.o[0]) * s.a[0] + (y - s.o[1]) * s.a[1] + (z - s.o[2]) * s.a[2];
          free = ss(s.t - 0.085, s.t, along) * Math.min(1, (Math.max(l, r) - 0.5) * 4);
        } else {
          region = REGION.hem;
          free = (1 - ss(hemY, hemY + 0.20, y)) * (1 - Math.min(1, (l + r) * 2));
        }
      }
      a[i * 2] = region;
      a[i * 2 + 1] = free * free;
    }
    m.geometry.setAttribute('clFree', new THREE.BufferAttribute(a, 2));
  }
  // springs: each region's free end follows an anchor on the body
  const anchors: [string, number, number, number][] = [
    ['Pelvis', 150, 9, 0.035], ['LeftForeArm', 260, 13, 0.02], ['RightForeArm', 260, 13, 0.02], ['LeftFoot', 220, 12, 0.022], ['RightFoot', 220, 12, 0.022],
  ]; // bone, stiffness (1/s2), damping (1/s), furthest the cloth may trail (m)
  const st = anchors.map(() => ({ x: new THREE.Vector3(), v: new THREE.Vector3(), ok: false }));
  const tgt = new THREE.Vector3(), acc = new THREE.Vector3(), q = new THREE.Quaternion(), off = new THREE.Vector3();
  const rest = new Map<string, THREE.Quaternion>();
  for (const n of ['LeftLeg', 'RightLeg', 'LeftUpLeg', 'RightUpLeg']) { const b = hero.bones.get(n); if (b) rest.set(n, b.quaternion.clone()); }
  const flex = (n: string, full: number) => {
    const b = hero.bones.get(n), r0 = rest.get(n);
    if (!b || !r0) return 0;
    return Math.min(1, (2 * Math.acos(Math.min(1, Math.abs(b.quaternion.dot(r0))))) / full);
  };
  return {
    uniforms,
    update(dt: number) {
      uniforms.clFlex.value.set(flex('LeftLeg', 1.15), flex('RightLeg', 1.15), flex('LeftUpLeg', 0.85), flex('RightUpLeg', 0.85));
      hero.root.getWorldQuaternion(q).invert();
      const sub = Math.max(1, Math.ceil(dt / (1 / 120)));
      for (let i = 0; i < anchors.length; i++) {
        const [bn, k, c, lim] = anchors[i];
        const b = hero.bones.get(bn);
        if (!b) continue;
        b.getWorldPosition(tgt);
        const s = st[i];
        if (!s.ok || s.x.distanceTo(tgt) > 0.4 || dt <= 0) { s.x.copy(tgt); s.v.set(0, 0, 0); s.ok = true; }
        const h = dt / sub;
        for (let j = 0; j < sub && dt > 0; j++) {
          acc.copy(tgt).sub(s.x).multiplyScalar(k).addScaledVector(s.v, -c);
          s.v.addScaledVector(acc, h);
          s.x.addScaledVector(s.v, h);
        }
        off.copy(s.x).sub(tgt);
        off.y *= 0.35; // cloth trails sideways and back far more than it lifts
        if (off.length() > lim) off.setLength(lim);
        uniforms.clSway.value[i].copy(off).applyQuaternion(q);
      }
    },
  };
}

/** Keeps her hands out of her trousers: if a hand or its fingertips come inside the thigh's cloth, the upper arm
 *  is turned outward by just enough. Runs after the clip and the life code have posed her. */
function handsClear(hero: HeroPerson) {
  const a = new THREE.Vector3(), b = new THREE.Vector3(), p = new THREE.Vector3(), ab = new THREE.Vector3(), sh = new THREE.Vector3();
  const fwd = new THREE.Vector3(), qw = new THREE.Quaternion(), qp = new THREE.Quaternion(), dq = new THREE.Quaternion(), out = new THREE.Vector3();
  return () => {
    hero.group.updateMatrixWorld(true);
    for (const S of ['Left', 'Right'] as const) {
      const arm = hero.bones.get(`${S}Arm`), up = hero.bones.get(`${S}UpLeg`), lo = hero.bones.get(`${S}Leg`);
      const tips = [hero.bones.get(`${S}Hand`), hero.bones.get(`Bip01_${S[0]}_Finger2`), hero.bones.get(`Bip01_${S[0]}_Finger22`), hero.bones.get(`Bip01_${S[0]}_Finger42`), hero.bones.get(`Bip01_${S[0]}_Finger02`)];
      if (!arm || !up || !lo) continue;
      up.getWorldPosition(a);
      lo.getWorldPosition(b);
      arm.getWorldPosition(sh);
      ab.copy(b).sub(a);
      const len2 = ab.lengthSq();
      let worst = 0;
      out.set(0, 0, 0);
      for (const t of tips) {
        if (!t) continue;
        t.getWorldPosition(p);
        const u = Math.min(1, Math.max(-0.15, p.clone().sub(a).dot(ab) / len2));
        const c = a.clone().addScaledVector(ab, u);
        const r = 0.118 - 0.03 * Math.max(0, u) + 0.014; // the slack leg's radius from hip to knee, plus a finger
        const d = p.distanceTo(c);
        if (d < r && r - d > worst) { worst = r - d; out.copy(p).sub(c).normalize(); }
      }
      if (worst <= 0) continue;
      // turn the arm about the body's fore-aft axis through the shoulder, away from the leg
      hero.group.getWorldDirection(fwd);
      const side = S === 'Left' ? 1 : -1;
      const ang = Math.min(0.22, worst / Math.max(0.3, sh.distanceTo(p))) * side;
      dq.setFromAxisAngle(fwd, ang);
      arm.getWorldQuaternion(qw);
      arm.parent!.getWorldQuaternion(qp);
      arm.quaternion.copy(qp.invert().multiply(dq).multiply(qw));
      arm.updateMatrixWorld(true);
    }
  };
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
  const mo = l.motion;
  if (mo) Object.assign(u, mo.uniforms);
  m.userData.cloth = u;
  m.userData.ownTextures = [l.weave];
  const hasPacked = !!l.packed;
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, u);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec2 vClUv;' + (mo ? MOTION_PARS : ''))
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvClUv = uv;' + (mo ? '\ntransformed += normal * clFoldH;' : ''));
    if (mo) sh.vertexShader = sh.vertexShader
      .replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\n' + (mo.folds ? MOTION_FOLDS : ''))
      .replace('#include <skinning_vertex>', '#include <skinning_vertex>\ntransformed += clSway[ int( clFree.x + 0.5 ) ] * clFree.y;');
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
  m.customProgramCacheKey = () => 'heroCloth2' + (hasPacked ? 'p' : '') + (l.print ? 'm' : '') + (l.normal ? 'n' : '') + (mo ? (mo.folds ? 'F' : 'S') : '');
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
  const motion = clothMotion(hero, meshes, rule);
  hero.updaters.push((dt) => motion.update(dt));
  hero.updaters.push(handsClear(hero));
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
  const blouse = makeClothMaterial({ motion: { uniforms: motion.uniforms, folds: false }, print, weave: plain, weaveSize: 0.008, normal: bN, packed: bP, roughness: 0.78, sheen: 0.45, sheenColour: '#dfe6ff', fade: '#aab4d2', thread: '#5c6ea0' });
  const slacks = makeClothMaterial({ motion: { uniforms: motion.uniforms, folds: true }, colour: '#1d2029', weave: twill, weaveSize: 0.008, weaveStrength: 1.2, normal: sN, packed: sP, roughness: 0.86, sheen: 0.25, sheenColour: '#8f97b0', fade: '#4a4f5e', thread: '#15171d' });
  const blouseTrim = makeClothMaterial({ motion: { uniforms: motion.uniforms, folds: false }, print, weave: plain, weaveSize: 0.008, normal: tN, packed: tP, roughness: 0.78, sheen: 0.45, sheenColour: '#dfe6ff', fade: '#aab4d2', thread: '#3f4f86' });
  const slacksTrim = makeClothMaterial({ motion: { uniforms: motion.uniforms, folds: true }, colour: '#1d2029', weave: twill, weaveSize: 0.008, weaveStrength: 1.2, normal: tN, packed: tP, roughness: 0.86, sheen: 0.25, sheenColour: '#8f97b0', fade: '#4a4f5e', thread: '#0e0f14' });
  const button = new THREE.MeshPhysicalMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: 0.32, clearcoat: 0.6, clearcoatRoughness: 0.25, sheen: 0 });
  // buttons ride the blouse's sway (same attribute, same uniforms)
  button.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, motion.uniforms);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>' + MOTION_PARS).replace('#include <skinning_vertex>', '#include <skinning_vertex>\ntransformed += clSway[ int( clFree.x + 0.5 ) ] * clFree.y;');
  };
  const buckle = new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 0.9, roughness: 0.38 });
  const sole = new THREE.MeshPhysicalMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: 0.88, sheen: 0.3, sheenRoughness: 0.7, sheenColor: new THREE.Color('#6a5a4a') });
  const strap = makeClothMaterial({ colour: '#3a2a20', weave: plain, weaveSize: 0.014, weaveStrength: 1.6, normal: tN, packed: tP, roughness: 0.8, sheen: 0.3, sheenColour: '#a08870', fade: '#6a5648', thread: '#8a7460' });
  for (const m of meshes) {
    if (m.name.endsWith('_sandal_sole')) { m.material = sole; continue; }
    if (m.name.endsWith('_sandal_strap')) { m.material = strap; continue; }
    if (m.name.endsWith('_sandal_buckle')) { m.material = buckle; continue; }
    if (m.name.endsWith('_buttons')) m.material = button;
    else if (m.name.endsWith('_slacks_trim')) m.material = slacksTrim;
    else if (m.name.endsWith('_blouse_trim')) m.material = blouseTrim;
    else if (m.name.endsWith('_slacks')) m.material = slacks;
    else if (m.name.endsWith('_blouse')) m.material = blouse;
  }
}

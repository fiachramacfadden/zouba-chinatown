// The hero person: one named character built to be seen from conversation distance (1.5 m) down to a 40 cm
// face close-up. Opt-in: nothing here is loaded until loadHero() is called.
//
// She is bound to the crowd's skeleton (the Rocketbox biped; same bone names and rest orientations), so the
// crowd's clips (walk, jog, idle, talk, phone in /models/rb/rb_f_anims.glb) drive her directly. Her assets
// are built by tools/people/hero/*.py from MakeHuman's CC0 base mesh; see docs/people/HERO_PERSON_METHOD.md.
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { buildEyes, type HeroEyes } from './heroEyes';
import { loadSkinMaps, loadSkinTexture, makeSkinMaterial } from './heroSkin';
import { addClothes } from './heroClothes';
import { addProps } from './heroProps';
import { HeroLife } from './heroLife';
import { addHair, addFaceHair } from './heroHair';
import { clusterDecimate, crowdSkin } from './heroLod';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';

export type HeroLod = 0 | 1 | 2 | 3;

export interface HeroOptions {
  /** Character id: files are /models/hero/<name>_*.glb. */
  name?: string;
  /** 0 hero (conversation, photo mode), 1 near, 2 crowd, 3 far impostor. */
  lod?: HeroLod;
  /** Plain grey on everything, to judge the modelling without its surfaces. */
  clay?: boolean;
  loader?: GLTFLoader;
  /** Leave parts out (workshop shots of the body alone). */
  clothes?: boolean;
  props?: boolean;
  hair?: boolean;
}

const CLIPS_URL = '/models/rb/rb_f_anims.glb';

export class HeroPerson {
  readonly group = new THREE.Group();
  readonly bones = new Map<string, THREE.Bone>();
  readonly meshes: THREE.SkinnedMesh[] = [];
  skeleton!: THREE.Skeleton;
  mixer!: THREE.AnimationMixer;
  clips = new Map<string, THREE.AnimationClip>();
  private actions = new Map<string, THREE.AnimationAction>();
  private current: THREE.AnimationAction | null = null;
  private head: THREE.SkinnedMesh | null = null;
  private morphed: THREE.SkinnedMesh[] = [];
  eyes: HeroEyes | null = null;
  /** Numbers written by the asset build (eye radius, stature). */
  info: { eyeRadius: number; stature: number; lids?: number[]; rest?: Record<string, number>; soleLift?: number } = { eyeRadius: 0.0137, stature: 1.55 };
  /** Hip height of her bind pose over the clips' own (the clips' root motion is scaled by this). */
  hipScale = 1;
  time = 0;
  /** Blinks, breath, eye movement, speech: see heroLife.ts. */
  life: HeroLife | null = null;
  /** Called every update with dt (secondary motion of clothes and things carried). */
  readonly updaters: ((dt: number) => void)[] = [];
  /** The node the body meshes hang from: more skinned parts are added here. */
  root: THREE.Object3D = this.group;
  loader!: GLTFLoader;

  constructor(readonly name: string, readonly lod: HeroLod) {
    this.group.name = `hero_${name}`;
  }

  /** Morph weights by name (smile, blinkL, jawOpen ...). Unknown names are ignored. */
  setExpression(w: Record<string, number>, reset = true) {
    for (const h of this.morphed) {
      if (!h.morphTargetDictionary || !h.morphTargetInfluences) continue;
      if (reset) {
        h.morphTargetInfluences.fill(0);
        for (const [k, v] of Object.entries(this.info.rest ?? {})) {
          const i = h.morphTargetDictionary[k];
          if (i !== undefined) h.morphTargetInfluences[i] = v;
        }
      }
      for (const [k, v] of Object.entries(w)) {
        const i = h.morphTargetDictionary[k];
        // a shape on top of the resting face: lids and lips never open past their rest by accident
        if (i !== undefined) h.morphTargetInfluences[i] = Math.min(1, (reset ? this.info.rest?.[k] ?? 0 : 0) + v);
      }
    }
  }

  /** Play a crowd clip by name ('walk', 'idle', 'talk', 'jog', 'phone'); null returns to the bind pose. */
  play(clip: string | null, fade = 0.25) {
    const next = clip ? this.actions.get(clip) ?? null : null;
    if (next === this.current) return;
    if (this.current) this.current.fadeOut(fade);
    if (next) next.reset().fadeIn(fade).play();
    else this.mixer.stopAllAction(), this.skeleton.pose();
    this.current = next;
  }

  /** Jump the playing clip to a time (seconds), for stills. */
  seek(t: number) {
    if (this.current) {
      this.current.time = t % this.current.getClip().duration;
      this.mixer.update(0);
    }
  }

  update(dt: number) {
    this.time += dt;
    this.mixer.update(dt);
    this.life?.update(dt);
    for (const u of this.updaters) u(dt);
  }

  /** Workshop shots pass their spec on (flags for life, speech, carried things). */
  applyShot(spec: unknown) {
    (this.life as unknown as { applyShot?: (s: unknown) => void } | null)?.applyShot?.(spec);
    for (const f of this.shotHooks) f(spec);
  }
  readonly shotHooks: ((spec: unknown) => void)[] = [];

  /** Bind the skinned meshes of another file built on the same skeleton (clothes, hair) to her bones and add them. */
  attach(scene: THREE.Object3D, castShadow = true): THREE.SkinnedMesh[] {
    const out: THREE.SkinnedMesh[] = [];
    scene.updateMatrixWorld(true);
    scene.traverse((o) => { if ((o as THREE.SkinnedMesh).isSkinnedMesh) out.push(o as THREE.SkinnedMesh); });
    for (const m of out) {
      const bones = m.skeleton.bones.map((b) => this.bones.get(b.name) ?? this.bones.get('Bip01')!);
      const sk = new THREE.Skeleton(bones, m.skeleton.boneInverses.map((x) => x.clone()));
      this.root.add(m);
      m.bind(sk, m.bindMatrix);
      m.frustumCulled = false;
      m.castShadow = castShadow;
      m.receiveShadow = true;
      this.meshes.push(m);
      if (m.morphTargetDictionary) this.morphed.push(m);
    }
    return out;
  }

  /** A rigid thing carried on a bone (glasses on Head, a bag in a hand): metres, in the bone's own frame. */
  mount(bone: string, obj: THREE.Object3D): THREE.Group {
    const b = this.bones.get(bone)!;
    const g = new THREE.Group();
    const s = new THREE.Vector3();
    b.updateWorldMatrix(true, false);
    b.getWorldScale(s);
    g.scale.setScalar(1 / s.x); // bones are in centimetres under the rig's 0.01 scale
    g.add(obj);
    b.add(g);
    return g;
  }

  /** @internal */
  _adopt(scene: THREE.Object3D, clips: THREE.AnimationClip[], hipAnim: number) {
    this.group.add(scene);
    scene.traverse((o) => {
      if ((o as THREE.Bone).isBone) this.bones.set(o.name, o as THREE.Bone);
      const m = o as THREE.SkinnedMesh;
      if (m.isSkinnedMesh) {
        this.meshes.push(m);
        m.frustumCulled = false; // the bind-pose bounds do not follow the animation
        m.castShadow = true;
        m.receiveShadow = true;
        if (m.morphTargetDictionary) this.morphed.push(m);
        if (m.name.endsWith('_head')) this.head = m;
      }
    });
    this.skeleton = this.meshes[0].skeleton;
    this.root = this.meshes[0].parent ?? this.group;
    const ex = scene.children[0]?.userData ?? scene.userData;
    for (const o of [scene, ...scene.children]) if (o.userData?.eyeRadius) Object.assign(this.info, o.userData);
    void ex;
    const hip = this.bones.get('Bip01');
    this.hipScale = hip && hipAnim > 0 ? hip.position.y / hipAnim : 1;
    this.mixer = new THREE.AnimationMixer(scene);
    for (const c of clips) {
      const cc = c.clone();
      // the clips' root motion is in their own skeleton's centimetres: scale it to her leg length
      for (const t of cc.tracks) if (t.name === 'Bip01.position') for (let i = 0; i < t.values.length; i++) t.values[i] *= this.hipScale;
      // only the bones she has
      cc.tracks = cc.tracks.filter((t) => this.bones.has(t.name.split('.')[0]));
      this.clips.set(cc.name, cc);
      this.actions.set(cc.name, this.mixer.clipAction(cc));
    }
  }
}

let clipCache: Promise<{ clips: THREE.AnimationClip[]; hip: number }> | null = null;

export async function loadHero(opts: HeroOptions = {}): Promise<HeroPerson> {
  const name = opts.name ?? 'auntie';
  const lod = opts.lod ?? 0;
  const loader = opts.loader ?? new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  clipCache ??= loader.loadAsync(CLIPS_URL).then((g) => ({ clips: g.animations, hip: g.scene.getObjectByName('Bip01')?.position.y ?? 0 }));
  const bodyLod = lod === 0 ? 0 : 1;
  const [body, anim] = await Promise.all([loader.loadAsync(`/models/hero/${name}_body_lod${bodyLod}.glb`), clipCache]);
  const hero = new HeroPerson(name, lod);
  hero.loader = loader;
  hero._adopt(body.scene, anim.clips, anim.hip);
  const clay = opts.clay ? new THREE.MeshStandardMaterial({ color: '#a8a49c', roughness: 0.66, metalness: 0 }) : null;
  if (clay) for (const m of hero.meshes) { m.material = clay; if (m.name.endsWith('_brows') || m.name.endsWith('_fuzz')) m.visible = false; }
  else {
    const headMaps = await loadSkinMaps(name, 'head', lod);
    const headSkin = makeSkinMaterial(headMaps);
    const bodySkin = makeSkinMaterial(await loadSkinMaps(name, 'body', lod));
    for (const m of hero.meshes) {
      if (m.name.endsWith('_head')) m.material = headSkin;
      else if (m.name.endsWith('_body')) m.material = bodySkin;
    }
  }
  const eL = hero.bones.get('HeroEyeL'), eR = hero.bones.get('HeroEyeR');
  if (eL && eR) {
    const eyeMat = clay ?? { map: await loadSkinTexture(`/textures/hero/${name}_eye.webp`, true) };
    hero.eyes = buildEyes(eL, eR, hero.info.eyeRadius, eyeMat, lod === 0 ? 64 : 24);
    const lids = (hero.info as { lids?: number[] }).lids;
    if (lids && !clay) for (const m of [hero.eyes.left, hero.eyes.right]) {
      const u = (m.material as THREE.Material).userData.eye;
      u.lidRest = new THREE.Vector4(...lids);
      u.eyeLids.value.set(...lids);
    }
  }
  if (!clay) for (const m of hero.meshes) {
    if (m.name.endsWith('_lashes')) {
      m.material = new THREE.MeshStandardMaterial({ color: '#0b0908', roughness: 0.45, side: THREE.DoubleSide });
      m.castShadow = false;
      m.renderOrder = 3;
    } else if (m.name.endsWith('_tear')) {
      m.material = new THREE.MeshPhysicalMaterial({ color: '#f3dcd6', roughness: 0.04, transparent: true, opacity: 0.3, ior: 1.34, depthWrite: false });
      m.castShadow = false;
      m.renderOrder = 2;
    } else if (m.name.endsWith('_teeth')) {
      // enamel: ivory, a little yellowed with age, glossy; the mouth is dark so they never read as white
      m.material = new THREE.MeshPhysicalMaterial({ color: '#b9ad92', roughness: 0.22, ior: 1.6, sheen: 0.3, sheenColor: new THREE.Color('#fff0d8') });
      m.castShadow = false;
    } else if (m.name.endsWith('_tongue')) {
      m.material = new THREE.MeshPhysicalMaterial({ color: '#a2504c', roughness: 0.3, sheen: 0.5, sheenColor: new THREE.Color('#ffb0a8') });
      m.castShadow = false;
    } else if (m.name.endsWith('_caruncle')) {
      m.material = new THREE.MeshPhysicalMaterial({ color: '#8f6058', roughness: 0.3, sheen: 0.3, sheenColor: new THREE.Color('#e0b0a0') });
      m.castShadow = false;
    }
  }
  if (!clay) {
    await addFaceHair(hero);
    if (opts.hair !== false) await addHair(hero);
    if (opts.clothes !== false) await addClothes(hero);
    if (opts.props !== false) await addProps(hero);
  }
  if (lod >= 2 && !clay) {
    // crowd level: weld every part on a grid, bake the resting face in, drop what cannot be seen from afar
    const drop = ['_lashes', '_tear', '_caruncle', '_teeth', '_tongue', '_fuzz'];
    for (const m of [...hero.meshes]) {
      if (drop.some((d) => m.name.endsWith(d))) { m.removeFromParent(); hero.meshes.splice(hero.meshes.indexOf(m), 1); continue; }
      if (m.name.endsWith('_hair')) continue; // the near level's locks stay: they are her outline
      const cell = m.name.endsWith('_head') ? 0.008 : m.name.endsWith('_body') ? 0.016 : 0.03;
      const old = m.geometry;
      const isSkin = m.name.endsWith('_head') || m.name.endsWith('_body');
      // skin keeps its atlas seams; cloth and things are mapped in metres, so welding across is harmless
      m.geometry = clusterDecimate(old, cell, m.morphTargetDictionary ? { names: m.morphTargetDictionary, weights: hero.info.rest ?? {} } : undefined, isSkin ? 24 : 6);
      m.morphTargetDictionary = undefined;
      m.morphTargetInfluences = undefined;
      old.dispose();
      const sk = (m.material as THREE.Material).userData?.skin ? (m.material as THREE.MeshPhysicalMaterial) : null;
      if (sk) m.material = crowdSkin(sk.map!, sk.normalMap!);
    }
    (hero as unknown as { morphed: THREE.SkinnedMesh[] }).morphed.length = 0;
    hero.group.traverse((o) => {
      const m = o as THREE.Mesh;
      if (m.isMesh && !(m as THREE.SkinnedMesh).isSkinnedMesh && m.geometry.getAttribute('position').count > 600 && !m.name.startsWith('eye')) m.geometry = clusterDecimate(m.geometry, 0.03, undefined, 0);
    });
  }
  hero.life = new HeroLife(hero);
  hero.life.gait.sole = hero.info.soleLift ?? 0;
  hero.update(0);
  return hero;
}

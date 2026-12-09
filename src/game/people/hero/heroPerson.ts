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
  info: { eyeRadius: number; stature: number; lids?: number[]; rest?: Record<string, number> } = { eyeRadius: 0.0137, stature: 1.55 };
  /** Hip height of her bind pose over the clips' own (the clips' root motion is scaled by this). */
  hipScale = 1;
  time = 0;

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
  hero._adopt(body.scene, anim.clips, anim.hip);
  const clay = opts.clay ? new THREE.MeshStandardMaterial({ color: '#a8a49c', roughness: 0.66, metalness: 0 }) : null;
  if (clay) for (const m of hero.meshes) m.material = clay;
  else {
    const headMaps = await loadSkinMaps(name, 'head');
    const headSkin = makeSkinMaterial(headMaps);
    for (const m of hero.meshes) if (m.name.endsWith('_head')) m.material = headSkin;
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
  if (!clay) for (const m of hero.meshes) if (m.name.endsWith('_lashes')) m.material = new THREE.MeshStandardMaterial({ color: '#0c0a09', roughness: 0.6, transparent: true, opacity: 0.55, side: THREE.DoubleSide });
  return hero;
}

// Hero ground in the game: opt-in (?heroGround=1 or localStorage zb.heroGround = '1'), off by default.
//
// singaporeWorld.ts calls startHeroGround() once the streets are built (with the objects the street
// builder added, whose flat street-level meshes are hidden inside the stretches); GameEngine.ts calls
// heroGroundFrame() before each render: it follows the game's rain (nightParams.z, live NEA weather or
// ?wet=) and draws the street's reflection while the street is wet and a stretch is near.
import * as THREE from 'three';
import { buildHeroGround, HeroReflection, heroWet, type HeroStretch } from './index';
import { setHeroFrame } from './frame';
import { hideOldFloor, hideUnderHero, setHeroMask } from './mask';
import { nightParams } from '../../worldAO';
import type { HeroTier } from './textures';
import { atmoEnabled } from '../../atmosphere/switch';

// With the atmosphere on (?atmo=1) the planar mirror is not drawn: it rendered the whole scene a second time
// (every draw call twice) while the street was wet. The screen-space reflection pass (high, and medium while
// wet) mirrors what is on screen for one full-screen draw instead; low keeps the baked glow reflections.
// ?atmoPlanar=1 brings the mirror back for A/B sheets.
const noPlanar = atmoEnabled() && !/[?&]atmoPlanar=1/.test(typeof location === 'undefined' ? '' : location.search);

let state: { list: HeroStretch[]; refl: HeroReflection | null; groups: THREE.Object3D[]; centres: THREE.Vector3[]; summary: Record<string, unknown> } | null = null;
let forcedWet: number | null = null;
let planarCalls = 0;


export async function startHeroGround(scene: THREE.Scene, streetObjs: THREE.Object3D[], groundMesh: THREE.Mesh | null, tier: HeroTier) {
  if (state) return state;
  const holder = new THREE.Group();
  holder.name = 'heroGround';
  scene.add(holder);
  const { list, summary } = await buildHeroGround(holder, tier);
  setHeroMask(list.map((s) => ({ data: s.data, box: { s0: s.data.s0, s1: s.data.s1, c0: s.sec.box.c0 + 0.5, c1: s.sec.box.c1 - 0.5 } })));
  const hidden = hideOldFloor(streetObjs);
  if (groundMesh) for (const m of ([] as THREE.Material[]).concat(groundMesh.material)) hideUnderHero(m);
  const centres = list.map((s) => {
    const [ux, uz] = s.data.u, m = (s.data.s0 + s.data.s1) / 2;
    return new THREE.Vector3(s.data.O[0] + ux * m, 0, s.data.O[1] + uz * m);
  });
  state = { list, refl: null, groups: list.map((s) => s.group), centres, summary: { ...summary, oldMeshesMasked: hidden } };
  (window as any).__heroGround = {
    stats: () => ({ summary: state!.summary, per: list.map((s) => s.stats) }),
    setWet: (w: number | null) => (forcedWet = w),
    /** the planar mirror: whether it is drawn, and the draw calls of its last render */
    planar: () => ({ on: heroWet.on.value, built: !!state?.refl, calls: planarCalls, noPlanar }),
  };
  setHeroFrame(heroGroundFrame);
  console.info('[hero] ground built', JSON.stringify(state.summary));
  return state;
}

const _v = new THREE.Vector2();
/** per frame, before the main render */
export function heroGroundFrame(renderer: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.Camera) {
  if (!state) return;
  heroWet.wet.value = forcedWet ?? nightParams.z;
  const cam = camera as THREE.PerspectiveCamera;
  const near = state.centres.some((c) => Math.hypot(c.x - cam.position.x, c.z - cam.position.z) < 90);
  if (!near || heroWet.wet.value < 0.02 || noPlanar) {
    heroWet.on.value = 0;
    return;
  }
  renderer.getDrawingBufferSize(_v);
  if (!state.refl) state.refl = new HeroReflection(_v.x, _v.y);
  else if (state.refl.rt.width !== Math.max(4, _v.x >> 1)) state.refl.setSize(_v.x, _v.y);
  const c0 = renderer.info.render.calls;
  state.refl.update(renderer, scene, cam, state.groups);
  planarCalls = renderer.info.render.calls - c0;
}

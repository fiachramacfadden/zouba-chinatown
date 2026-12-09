import * as THREE from 'three';
import type { HeroLod, KayaSet, KayaSetOpts } from './setting';

// Hero food in the game. OFF by default: nothing here is imported, built or allocated until the
// switch is on AND a host places a setting.
//
// Switch:   ?herofood=1 in the URL, or localStorage 'zb.heroFood' = '1', or heroFood.setEnabled(true).
//
// Hook for a table (the kaya toast room, a hawker table):
//
//   import { heroFood } from '../game/food/hero';
//   // once, when the table is built: the matrix takes the setting's frame (y = 0 the table top,
//   // the diner at +z looking towards -z) to the world
//   const off = heroFood.place('yakun:table3:seat1', tableTopMatrix, { drink: 'cup', kind: 'kopi', order: 'A27' });
//   // hide your own stand-in food while heroFood.active('yakun:table3:seat1') is true
//   // when the room is unloaded:
//   off();
//   // while the order close-up (or photo mode) looks at this seat:
//   heroFood.focus('yakun:table3:seat1');   // null when it ends
//
// Levels: the far set (about 660 triangles) is built when a placed setting comes within
// FAR_M; the near set within NEAR_M; the hero set only for the ONE setting that has focus and is
// within HERO_M. The hero set is disposed as soon as focus moves away, so its memory is paid once.
// The set does not include the table unless asked (`table: true`): by default it sits on yours.

export const HERO_M = 1.4, NEAR_M = 6, FAR_M = 30;
/** Costs, measured in the workshop (see docs/food/HERO_FOOD_METHOD.md); used by the budget check. */
export const HERO_FOOD_COST = {
  hero: { tris: 1_031_000, textureMB: 7.3 + 2.7, geometryMB: 42.3 },
  near: { tris: 134_000, textureMB: 7.3 + 0.7, geometryMB: 5.1 },
  far: { tris: 660, textureMB: 0, geometryMB: 0.1 },
};

interface Slot {
  id: string;
  matrix: THREE.Matrix4;
  opts: KayaSetOpts;
  holder: THREE.Group;
  lod: HeroLod | -1;
  set: KayaSet | null;
  building: boolean;
  pos: THREE.Vector3;
  /** placed inside a host's group (a room): gone when that group leaves the scene */
  host: THREE.Object3D | null;
  seen: boolean;
  onBuilt?: (group: THREE.Group, lod: HeroLod) => void;
}

function readSwitch(): boolean {
  try {
    const q = typeof location !== 'undefined' ? new URLSearchParams(location.search).get('herofood') : null;
    if (q !== null) return q === '1';
    return typeof localStorage === 'undefined' || localStorage.getItem('zb.heroFood') !== '0'; // on by default
  } catch {
    return false;
  }
}

class HeroFood {
  private enabled = readSwitch();
  private scene: THREE.Object3D | null = null;
  private slots = new Map<string, Slot>();
  private focusId: string | null = null;
  private t = 0;
  /** the setting the camera has settled on (close, looked at, held for a moment): it gets the hero level without being asked */
  private gaze: { id: string; since: number } | null = null;

  isEnabled() {
    return this.enabled;
  }
  setEnabled(on: boolean) {
    this.enabled = on;
    try { localStorage.setItem('zb.heroFood', on ? '1' : '0'); } catch { /* private mode */ }
    if (!on) for (const s of this.slots.values()) this.swap(s, -1);
  }
  attach(scene: THREE.Object3D) {
    this.scene = scene;
    for (const s of this.slots.values()) scene.add(s.holder);
  }
  /** Place a setting. Returns the function that removes it. */
  place(id: string, matrix: THREE.Matrix4, opts: KayaSetOpts = {}): () => void {
    this.remove(id);
    const holder = new THREE.Group();
    holder.name = 'heroFood:' + id;
    holder.matrixAutoUpdate = false;
    holder.matrix.copy(matrix);
    const s: Slot = { id, matrix: matrix.clone(), opts, holder, lod: -1, set: null, building: false, pos: new THREE.Vector3().setFromMatrixPosition(matrix), host: null, seen: false };
    this.slots.set(id, s);
    this.scene?.add(holder);
    return () => this.remove(id);
  }
  /**
   * Place a setting inside a host's own group (a room built in its own frame): `matrix` is in that
   * group's frame. The setting goes when the group leaves the scene. `onBuilt` is called each time
   * a level is built (to light it the way the host lights its own things).
   */
  placeIn(host: THREE.Object3D, id: string, matrix: THREE.Matrix4, opts: KayaSetOpts = {}, onBuilt?: (group: THREE.Group, lod: HeroLod) => void): () => void {
    this.remove(id);
    const holder = new THREE.Group();
    holder.name = 'heroFood:' + id;
    holder.matrixAutoUpdate = false;
    holder.matrix.copy(matrix);
    const s: Slot = { id, matrix: matrix.clone(), opts, holder, lod: -1, set: null, building: false, pos: new THREE.Vector3(), host, seen: false, onBuilt };
    this.slots.set(id, s);
    host.add(holder);
    return () => this.remove(id);
  }
  /** Build every placed setting now at `lod` (tools and tests; the game builds by distance in update()). */
  async buildAll(lod: HeroLod, heroId?: string): Promise<void> {
    const { buildHeroKayaSet } = await import('./setting');
    for (const s of this.slots.values()) {
      const l = s.id === heroId ? 0 : lod;
      const next = buildHeroKayaSet({ ...s.opts, lod: l });
      if (s.set) { s.holder.remove(s.set.group); s.set.dispose(); }
      s.set = next; s.lod = l;
      s.holder.add(next.group);
      s.onBuilt?.(next.group, l);
    }
  }
  remove(id: string) {
    const s = this.slots.get(id);
    if (!s) return;
    this.swap(s, -1);
    s.holder.removeFromParent();
    this.slots.delete(id);
    if (this.focusId === id) this.focusId = null;
  }
  /** The setting the ordering close-up or photo mode is looking at (only this one may go to the hero level). */
  focus(id: string | null) {
    this.focusId = id;
  }
  /** True while a setting of ours is drawn at this place (hide your stand-in then). */
  active(id: string): boolean {
    return (this.slots.get(id)?.lod ?? -1) >= 0;
  }
  /** Which level a placed setting is drawn at, -1 for none. */
  level(id: string): number {
    return this.slots.get(id)?.lod ?? -1;
  }

  private swap(s: Slot, lod: HeroLod | -1) {
    if (s.lod === lod || s.building) return;
    if (lod === -1) {
      if (s.set) { s.holder.remove(s.set.group); s.set.dispose(); s.set = null; }
      s.lod = -1;
      return;
    }
    s.building = true;
    // the builders are a separate chunk: nothing of the hero food is downloaded until first use
    import('./setting')
      .then(({ buildHeroKayaSet }) => {
        const next = buildHeroKayaSet({ ...s.opts, lod });
        next.group.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh) { m.castShadow = lod < 2 && m.userData.noShadow !== true; m.receiveShadow = m.userData.noReceive !== true; } });
        if (s.set) { s.holder.remove(s.set.group); s.set.dispose(); }
        s.set = next;
        s.lod = lod;
        s.holder.add(next.group);
        s.holder.updateMatrixWorld(true);
        s.onBuilt?.(next.group, lod);
      })
      .catch((e) => console.warn('[heroFood] build failed', e))
      .finally(() => { s.building = false; });
  }

  /** Every frame. Cheap when nothing is placed or the switch is off. */
  update(camera: THREE.Camera, dt: number) {
    if (!this.enabled || this.slots.size === 0) return;
    this.t += dt;
    let nearest: Slot | null = null, nearestD = HERO_M;
    camera.getWorldDirection(_dir);
    for (const s of [...this.slots.values()]) {
      if (s.host) {
        // a host's group: follow it, and go when it has left the scene
        let top: THREE.Object3D = s.host;
        while (top.parent) top = top.parent;
        const inScene = (top as THREE.Scene).isScene === true;
        if (inScene) s.seen = true;
        else if (s.seen) { this.remove(s.id); continue; }
        else continue;
        s.pos.setFromMatrixPosition(s.holder.matrixWorld);
      }
      const d = camera.position.distanceTo(s.pos);
      if (d < nearestD && _to.copy(s.pos).sub(camera.position).normalize().dot(_dir) > 0.75) { nearest = s; nearestD = d; }
    }
    if (nearest && this.gaze?.id !== nearest.id) this.gaze = { id: nearest.id, since: this.t };
    if (!nearest) this.gaze = null;
    const gazeId = this.gaze && this.t - this.gaze.since > 0.5 ? this.gaze.id : null;
    for (const s of this.slots.values()) {
      if (s.host && !s.seen) continue;
      const d = camera.position.distanceTo(s.pos);
      const want: HeroLod | -1 = d > FAR_M ? -1 : d > NEAR_M ? 2 : (this.focusId === s.id || gazeId === s.id) && d < HERO_M ? 0 : 1;
      // hysteresis: do not flip at the boundary
      if (want !== s.lod && !(s.lod === 1 && want === 2 && d < NEAR_M * 1.15) && !(s.lod === 2 && want === -1 && d < FAR_M * 1.1)) this.swap(s, want);
      s.set?.update(this.t);
    }
  }
}

const _dir = new THREE.Vector3(), _to = new THREE.Vector3();
export const heroFood = new HeroFood();
export type { KayaSetOpts, HeroLod };

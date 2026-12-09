// Opt-in hook for standing a hero person in the live game: nothing of the hero is fetched until a test, a
// screenshot tool or the console calls it. The game itself does not use it yet.
//   const h = await window.__zbHero.place({ name: 'auntie', x: -6, z: 250, heading: 120, lod: 0, clip: 'idle' })
//   window.__zbHero.clear()
// Positions are world metres (the game's frame: x west, z north); heading in degrees, 0 = facing +z.
import type * as THREE from 'three';

export interface HeroPlace {
  name?: string;
  x: number;
  z: number;
  y?: number;
  heading?: number;
  lod?: 0 | 1 | 2;
  clip?: string | null;
  /** Clip time to hold (seconds); omitted, the clip plays. */
  t?: number;
  /** A point she looks at, world metres. */
  lookAt?: [number, number, number];
  mood?: string;
  glasses?: 'none' | 'worn';
}

export function installHeroHook(scene: THREE.Scene, onFrame: (fn: (dt: number) => void) => void) {
  const placed: { group: THREE.Object3D; update: (dt: number) => void; hold: boolean }[] = [];
  let hooked = false;
  (window as unknown as { __zbHero: unknown }).__zbHero = {
    async place(o: HeroPlace) {
      const [{ loadHero }, T] = await Promise.all([import('./heroPerson'), import('three')]);
      const h = await loadHero({ name: o.name ?? 'auntie', lod: o.lod ?? 0 });
      h.group.position.set(o.x, o.y ?? 0, o.z);
      h.group.rotation.y = ((o.heading ?? 0) * Math.PI) / 180;
      h.play(o.clip === undefined ? 'idle' : o.clip, 0);
      if (o.t !== undefined) h.seek(o.t);
      const props = (h as unknown as { props?: { setGlasses(s: string): void } }).props;
      if (o.glasses) props?.setGlasses(o.glasses);
      if (o.mood) h.life?.setMood(o.mood);
      if (o.lookAt) h.life?.lookAt(new T.Vector3(...o.lookAt), { face: true });
      scene.add(h.group);
      const entry = { group: h.group, hold: o.t !== undefined, update: (dt: number) => h.update(dt) };
      // settle: a second of life so the eyes, the bag and the cloth are where they would be
      for (let i = 0; i < 60; i++) h.update(entry.hold ? 0 : 1 / 60);
      placed.push(entry);
      if (!hooked) {
        hooked = true;
        onFrame((dt) => { for (const p of placed) p.update(p.hold ? 0 : dt); });
      }
      return { tris: h.meshes.reduce((a, m) => a + (m.geometry.index ? m.geometry.index.count : m.geometry.attributes.position.count) / 3, 0), meshes: h.meshes.length };
    },
    clear() {
      for (const p of placed) p.group.removeFromParent();
      placed.length = 0;
    },
  };
}

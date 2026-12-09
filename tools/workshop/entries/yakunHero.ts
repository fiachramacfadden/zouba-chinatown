import * as THREE from 'three';
import type { BuildOpts } from '../registry';

// The kaya-toast room with the hero table settings switched on (?herofood=1 in the game): the room
// is built by the game's own code, its table hook hands every place to the hero food
// (src/game/food/hero/roomHook.ts), and the settings are lit by the room's own lamps. Every placed
// setting is built at the near level; the one in front of the 'tabletop' camera at the hero level.
export default async function build(o: BuildOpts): Promise<THREE.Object3D> {
  (window as unknown as { __zb: { timeOfDay: string } }).__zb = { timeOfDay: o.night ? 'night' : 'day' };
  const [{ YAKUN }, { Builder, RoomAtlas }, { useWalkinAmbient }, { heroFood }, { registerHeroTables }] = await Promise.all([
    import('../../../src/interiors/places/yakun'), import('../../../src/interiors/kit'), import('../../../src/interiors/walkinLight'), import('../../../src/game/food/hero'), import('../../../src/game/food/hero/roomHook'),
  ]);
  await (await import('../../../src/interiors/room/fonts')).loadRoomFonts();
  heroFood.setEnabled(true);
  registerHeroTables();
  const frame = { ox: 0, oz: 0, ax: 1, az: 0, nx: 0, nz: -1, floorY: 0 };
  const L = YAKUN.layout({ width: 0, plotDepth: 0, ceil: 0 });
  const g = new THREE.Group();
  g.name = 'interior-yakun';
  const t0 = performance.now();
  const atlas = new RoomAtlas();
  const b = new Builder({ width: L.width, depth: L.depth, height: L.height }, atlas);
  YAKUN.build({ b, atlas, L, root: g, lod: o.lod });
  const calls = b.flush(g);
  g.updateMatrixWorld(true);
  YAKUN.lit?.(g, frame);
  useWalkinAmbient(frame);
  g.traverse((m) => (m.userData.noShadow = true));
  const roomMs = Math.round(performance.now() - t0);
  const t1 = performance.now();
  await heroFood.buildAll(o.lod === 0 ? 1 : 2, o.lod === 0 ? 'yakun:1' : undefined);
  g.updateMatrixWorld(true);
  let heroTris = 0, heroDraws = 0, sets = 0;
  g.traverse((c) => {
    if (c.name.startsWith('heroFood:')) sets++;
    let p: THREE.Object3D | null = c, inHero = false;
    while (p) { if (p.name.startsWith('heroFood:')) inHero = true; p = p.parent; }
    const m = c as THREE.Mesh;
    if (!inHero || !m.isMesh) return;
    m.userData.noShadow = true;
    heroDraws++;
    const n = (m.geometry.index ? m.geometry.index.count : m.geometry.attributes.position.count) / 3;
    heroTris += n * ((m as unknown as THREE.InstancedMesh).isInstancedMesh ? (m as unknown as THREE.InstancedMesh).count : 1);
  });
  g.userData.stats = { roomBuildMs: roomMs, heroBuildMs: Math.round(performance.now() - t1), heroSets: sets, heroTris: Math.round(heroTris), heroDraws, builderCalls: calls, ...((g.userData.roomStats as Record<string, unknown> | undefined) ?? {}) };
  return g;
}

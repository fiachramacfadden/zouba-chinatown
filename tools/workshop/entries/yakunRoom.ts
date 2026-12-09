import * as THREE from 'three';
import type { BuildOpts } from '../registry';
import cfg from '../objects/yakunRoom.json';

// The kaya-toast room ('yakun') alone, built by the game's own room code and lit by its own lamps
// and openings (walkinLight.ts): no sun reaches inside. Day is the lamps under the skylight well,
// night the lamps alone. The room stands at the origin: x across the front, z inward, floor at y = 0.
// before: the room as built at `baseRef` (objects/yakunRoom.json); after: the working tree, at the
// level of detail asked for (0 inside, 1 from the door, 2 from the street).
const slug = (cfg as { baseRef: string }).baseRef.replace(/[^A-Za-z0-9]+/g, '-');
const base = (file: string) => import(/* @vite-ignore */ `/out/workshop/base-${slug}/${file}`);

export default async function build(o: BuildOpts): Promise<THREE.Object3D> {
  (window as unknown as { __zb: { timeOfDay: string } }).__zb = { timeOfDay: o.night ? 'night' : 'day' };
  const before = o.variant === 'before';
  const [{ YAKUN }, { Builder, RoomAtlas }, { useWalkinAmbient }] = before
    ? await Promise.all([base('src/interiors/places/yakun.ts'), base('src/interiors/kit.ts'), base('src/interiors/walkinLight.ts')])
    : await Promise.all([import('../../../src/interiors/places/yakun'), import('../../../src/interiors/kit'), import('../../../src/interiors/walkinLight')]);
  if (!before) await (await import('../../../src/interiors/room/fonts')).loadRoomFonts();
  const frame = { ox: 0, oz: 0, ax: 1, az: 0, nx: 0, nz: -1, floorY: 0 };
  const L = YAKUN.layout({ width: 0, plotDepth: 0, ceil: 0 });
  const g = new THREE.Group();
  g.name = 'interior-yakun';
  const t0 = performance.now();
  const atlas = new RoomAtlas(before ? 2048 : undefined);
  const b = new Builder({ width: L.width, depth: L.depth, height: L.height }, atlas);
  YAKUN.build({ b, atlas, L, root: g, lod: o.lod });
  const calls = b.flush(g);
  g.updateMatrixWorld(true);
  YAKUN.lit?.(g, frame);
  useWalkinAmbient(frame);
  // no shadow casting: the room's shade is in its own materials, and the workshop sun is off
  g.traverse((m) => (m.userData.noShadow = true));
  g.userData.stats = { roomBuildMs: Math.round(performance.now() - t0), builderCalls: calls, ...((g.userData.roomStats as Record<string, unknown> | undefined) ?? {}) };
  return g;
}

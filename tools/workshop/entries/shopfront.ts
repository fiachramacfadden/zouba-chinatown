import * as THREE from 'three';
import type { BuildOpts } from '../registry';

// The hero shop front in a stub of shophouse (piers, five-foot way, columns, the wall over it: plain
// scenery, not part of the object). The shot's name picks the shop and the shutter:
//   prov*, eat*, med*, tail*, chg*, rest*  the provision shop / the eating house / the medicine hall / the tailor /
//   the money changer / the restaurant (default: the souvenir shop)
//   *Closed, *Half  the shutter down / at one metre
// `?sfw=<metres>` changes the width of the opening.
export const SHOP_W = 4.4, SHOP_H = 2.99, WALK = 2.4;
export default async function build(o: BuildOpts): Promise<THREE.Object3D> {
  const B = await import('../../../src/game/objects/shopfrontBuild');
  const qs = new URLSearchParams(location.search), shot = qs.get('shot') ?? '';
  const type = shot.startsWith('prov') ? 'provision' : shot.startsWith('eat') ? 'eating' : shot.startsWith('med') ? 'medicine' : shot.startsWith('tail') ? 'tailor' : shot.startsWith('chg') ? 'changer' : shot.startsWith('rest') ? 'restaurant' : 'souvenir';
  const state = /Closed/.test(shot) ? 'closed' : /Half/.test(shot) ? 'half' : 'open';
  const w = Number(qs.get('sfw') || SHOP_W);
  const sp = { w, h: SHOP_H, walk: WALK, depth: 3.2, padL: 0.16, padR: 0.16, type, state, seed: Number(qs.get('seed') || (type === 'souvenir' ? 3.1 : type === 'provision' ? 5.2 : 8.4)), boxed: qs.get('coil') ? false : type !== 'eating' } as const;
  B.setShopfrontNight(o.night);
  const t0 = performance.now();
  const { lod, geo } = B.buildShopfront(sp, o.lod as 0 | 1 | 2);
  const ms = performance.now() - t0;
  const g = new THREE.Group(), unit = lod.toGroup();
  g.add(unit);
  // ---- scenery ----
  const sc = new THREE.Group();
  sc.userData.scenery = true;
  const plaster = new THREE.MeshStandardMaterial({ color: '#d9d2bf', roughness: 0.9 }), tile = new THREE.MeshStandardMaterial({ color: '#9a5a3e', roughness: 0.7 }), dark = new THREE.MeshStandardMaterial({ color: '#cfc8b6', roughness: 0.9 });
  const add = (x: number, y: number, z: number, sx: number, sy: number, sz: number, m: THREE.Material) => { const b = new THREE.Mesh(new THREE.BoxGeometry(sx, sy, sz), m); b.position.set(x, y, z); b.castShadow = b.receiveShadow = true; sc.add(b); };
  const U = w + 0.32 + 0.3; // party wall to party wall
  for (const s of [-1, 1]) {
    add(s * (w / 2 + 0.08 + 0.15), 2.1, -0.15, 0.16 + 0.3, 4.2, 0.3, plaster); // pier and the front wall beside the opening
    add(s * (U / 2), 1.8, WALK - 0.25, 0.5, 3.75, 0.5, plaster); // column
    add(s * (U / 2 + 0.6), 2.1, -1.8, 0.3, 4.2, 3.6, plaster); // party wall
  }
  add(0, SHOP_H + 0.38, -0.15, w, 0.76, 0.3, plaster); // the wall over the opening (the signboard's place)
  add(0, -0.07, WALK / 2 - 1.6, U + 1.5, 0.14, WALK + 3.2, tile); // five-foot-way floor slab
  add(0, 3.68, WALK / 2 - 0.15, U + 1.5, 0.14, WALK + 0.3, dark); // ceiling of the way
  add(0, 3.75 + 1.4, WALK - 0.25, U + 1.5, 2.8, 0.5, plaster); // the upper storey's wall on the column line
  add(0, 3.75 + 0.05, -2.0, U + 1.5, 0.3, 3.7, dark); // floor over the room
  g.add(sc);
  g.position.y = 0.14;
  const parts: Record<string, number> = {};
  for (const p of geo.parts) parts[p.name] = (p.geometry.index ? p.geometry.index.count : p.geometry.attributes.position.count) / 3;
  g.userData.stats = { type, state, w, buildMs: Math.round(ms), unitTris: geo.tris, parts, drawCalls: geo.parts.length, count: geo.count, itemsPlaced: Object.values(geo.count).reduce((a, b) => a + b, 0), refused: geo.plan.refused, slots: geo.slots.length, floorRects: geo.plan.taken.map((t) => t[4]) };
  return g;
}

import * as THREE from 'three';
import type { BuildOpts } from '../registry';

// The Buddha Tooth Relic Temple hero landmark (src/game/landmarks/hero/), standing at the origin with
// its front to +z. lod 0..3 = hero, near, mid, far. The shot name may carry a level ("*_lod2") and
// "overlay" draws the photo-measured reference heights (docs/landmarks/MEASUREMENTS.md, P1) as coloured
// bars on the facade planes they were measured on.
export const OVERLAY: [string, number, number, number, string][] = [
  // label, height, z of the plane (building frame, W 30 / D 40), half-width, colour
  ['porch eave 5.6', 5.6, 29.6, 8.2, '#00e5ff'],
  ['tower balcony 6.0', 6.0, 21.0, 15.2, '#7cff00'],
  ['tower eave 10.2', 10.2, 22.9, 15.2, '#ffe600'],
  ['tower ridge 11.7', 11.7, 18.6, 15.2, '#ff9900'],
  ['skirt eave 15.2', 15.2, 18.2, 13.5, '#ff3df2'],
  ['balcony 18.3', 18.3, 17.5, 13.5, '#00e5ff'],
  ['top eave 23.0', 23.0, 18.9, 14.3, '#ffe600'],
  ['wing ridge 26.7', 26.7, 1.75, 12.5, '#ff9900'],
  ['pavilions 30.5', 30.5, 12.9, 11.5, '#7cff00'],
  ['spire 37.97', 37.97, -0.6, 1.5, '#ff3df2'],
];
export default async function build(o: BuildOpts): Promise<THREE.Object3D> {
  const { buildHeroTempleLocal } = await import('../../../src/game/landmarks/hero/buddhaToothHero');
  const { setHeroNight, setHeroLights } = await import('../../../src/game/landmarks/hero/heroMaterials');
  const shot = new URLSearchParams(location.search).get('shot') || '';
  const m = /_lod(\d)/.exec(shot);
  const lv = (m ? Number(m[1]) : o.lod) as 0 | 1 | 2 | 3;
  const t0 = performance.now();
  const b = buildHeroTempleLocal(30, 40, lv);
  setHeroLights(b.lights, 0, { center: [0, 0], ...b.wash });
  setHeroNight(o.night);
  b.group.userData.stats = { ...b.stats, buildModelMs: Math.round(performance.now() - t0) };
  if (shot.includes('overlay')) {
    for (const [, y, z, hw, col] of OVERLAY) {
      const bar = new THREE.Mesh(new THREE.BoxGeometry(hw * 2, 0.12, 0.12), new THREE.MeshBasicMaterial({ color: col, depthTest: false }));
      bar.position.set(0, y, z);
      bar.renderOrder = 10;
      bar.userData.noShadow = true;
      b.group.add(bar);
    }
  }
  return b.group;
}

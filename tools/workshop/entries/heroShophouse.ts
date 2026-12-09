import * as THREE from 'three';
import type { BuildOpts } from '../registry';

// The hero shophouse (71 Pagoda Street) standing on a strip of pavement and street.
export default async function build(o: BuildOpts): Promise<THREE.Object3D> {
  const [{ buildHeroUnit }, { PAGODA_71 }, M, { dressHeroUnit }] = await Promise.all([import('../../../src/game/facades/hero/build'), import('../../../src/game/facades/hero/units/pagoda71'), import('../../../src/game/facades/hero/materials'), import('../../../src/game/facades/hero/dress')]);
  M.setHeroNight(o.night);
  const q = new URLSearchParams(location.search);
  const lod = Math.min(3, Number(q.get('hlod') ?? o.lod)) as 0 | 1 | 2 | 3;
  const built = buildHeroUnit(PAGODA_71, lod, { signs: true });
  const dressed = q.get('bare') === '1' ? { signs: [] } : await dressHeroUnit(built, PAGODA_71, lod, o.night);
  const g = new THREE.Group();
  g.add(built.group);
  // plain stand-ins for the neighbours, so the unit is seen in a row (not part of the object)
  if (q.get('solo') !== '1') {
    const W = PAGODA_71.width, mat = (c: string) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.9 });
    const sc = new THREE.Group();
    sc.userData.scenery = true;
    const box = (w: number, h: number, d: number, x: number, y: number, z: number, m: THREE.Material) => { const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); b.position.set(x, y, z); sc.add(b); };
    for (const sx of [-1, 1]) {
      const cx = sx * (W + 0.02), wall = mat(sx < 0 ? '#e9dcda' : '#d9b25a');
      box(W - 0.3, PAGODA_71.roof.eave - 3.05, 0.3, cx, (PAGODA_71.roof.eave + 3.05) / 2 - (sx < 0 ? 0.3 : 0), -0.16, wall); // upper wall
      box(W - 0.3, 3.1, 0.3, cx, 1.55, -2.16, mat('#cfc8bc')); // shopfront wall
      box(0.46, 2.9, 0.46, sx * (W * 1.5 + 0.02), 1.45, -0.17, wall); // far pier
      box(W, 0.15, 2.4, cx, 0.075, -0.84, mat('#8d8a84')); // walkway slab
      box(W - 0.3, 0.3, 2.0, cx, 3.1, -1.1, wall); // walkway ceiling
      const roof = new THREE.Mesh(new THREE.PlaneGeometry(W - 0.3, 6.6), mat('#a9634a'));
      roof.position.set(cx, PAGODA_71.roof.eave + 1.55 - (sx < 0 ? 0.3 : 0), -2.4);
      roof.rotation.x = -Math.PI / 2 + PAGODA_71.roof.pitch;
      sc.add(roof);
      box(W - 0.3, 9, 15, cx, 4.5, -13.5, mat('#bdb6aa')); // the rest of the plot
    }
    g.add(sc);
  }
  for (const l of built.lights) {
    if (!o.night) continue;
    const p = new THREE.PointLight(l.color, l.power, l.range, 2);
    p.position.set(l.x, l.y, l.z);
    g.add(p);
  }
  g.userData.stats = { hero: built.stats, signs: dressed.signs };
  return g;
}

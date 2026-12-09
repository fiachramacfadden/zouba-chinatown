// Hero taxi: assembles the Toyota Prius (XW50) built from surfaces. See docs/vehicles/HERO_METHOD.md.
import * as THREE from 'three';
import { priusBody } from './body';
import { SMesh, tessellate } from './surf';

export interface HeroOpts {
  /** 'surfaces': the three bare master patches (for the smoothness check). */
  stage?: 'surfaces' | 'full';
  /** Chord tolerance of the tessellation in metres (hero 0.00015). */
  tol?: number;
  maxLen?: number;
}

export function bareSurfaces(o: HeroOpts = {}): { name: string; mesh: SMesh }[] {
  const b = priusBody();
  const t = { tol: o.tol ?? 0.00015, maxLen: o.maxLen ?? 0.03 };
  return [
    { name: 'tub', mesh: tessellate(b.tub, t) },
    { name: 'bonnet', mesh: tessellate(b.bonnet, t) },
    { name: 'canopy', mesh: tessellate(b.canopy, t) },
  ];
}

export function buildHeroSurfaces(mat: THREE.Material, o: HeroOpts = {}) {
  const g = new THREE.Group();
  let tris = 0;
  for (const { name, mesh } of bareSurfaces(o)) {
    const both = mesh.clone().append(mesh.mirrored());
    tris += both.nt;
    const m = new THREE.Mesh(both.toGeometry(), mat);
    m.name = 'hero_' + name;
    m.castShadow = m.receiveShadow = true;
    g.add(m);
  }
  g.userData.tris = tris;
  return g;
}

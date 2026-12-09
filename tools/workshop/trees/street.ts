import * as THREE from 'three';
import { buildVerge } from '../../../src/game/trees/hero/verge';
import { heroTexture } from '../../../src/game/trees/hero/materials';
import type { HeroTree } from '../../../src/game/trees/hero/heroTree';
import { fbm3 } from '../../../src/game/trees/hero/rng';

// A stretch of a Chinatown main road for the tree studio: the tree in its grass verge (from the
// game's verge builder), the kerb, two lanes of asphalt with a lane line, the far footpath, and
// plain building masses behind both footpaths so the light and the views are street-like.
export function buildStudioStreet(t: HeroTree, spId = 'angsana', extra: THREE.Object3D[] = []): THREE.Object3D {
  const g = new THREE.Group();
  const z0 = -1.0, z1 = 1.2, kerbH = 0.15, foot = 2.4;
  const leafA = heroTexture(`/textures/trees/hero/${spId}_leaf_a.webp`, true);
  const leafX = heroTexture(`/textures/trees/hero/${spId}_leaf_x.webp`, false);
  // fallen leaflets: the ageing cell of the atlas, browned
  const lit = new THREE.PlaneGeometry(0.045, 0.09);
  const uv = lit.attributes.uv as THREE.BufferAttribute;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, 0.5 + uv.getX(i) * 0.25, uv.getY(i) * 0.5);
  const litMat = new THREE.MeshStandardMaterial({ map: leafA, alphaMap: leafX, alphaTest: 0.45, color: '#c89f62', roughness: 0.9, side: THREE.DoubleSide });
  g.add(buildVerge(t.build.bole, { z0, z1, length: 40, kerbH, footpath: foot, seed: 7, blades: 60000, litter: { geo: lit, mat: litMat, count: 900 } }));
  // road: asphalt with aggregate, worn wheel paths, a dashed lane line
  const c = document.createElement('canvas');
  c.width = c.height = 1024;
  const x = c.getContext('2d')!;
  const id = x.createImageData(1024, 1024);
  for (let i = 0; i < 1024 * 1024; i++) {
    const px = i % 1024, py = Math.floor(i / 1024);
    const n = fbm3(px * 0.02, py * 0.02, 2.2, 4), f = Math.random();
    const v = 62 + n * 22 + (f > 0.93 ? 40 * f : 0) + (f - 0.5) * 12;
    id.data[i * 4] = v; id.data[i * 4 + 1] = v; id.data[i * 4 + 2] = v * 1.02; id.data[i * 4 + 3] = 255;
  }
  x.putImageData(id, 0, 0);
  const at = new THREE.CanvasTexture(c);
  at.colorSpace = THREE.SRGBColorSpace;
  at.wrapS = at.wrapT = THREE.RepeatWrapping;
  at.repeat.set(30, 8);
  at.anisotropy = 8;
  const road = new THREE.Mesh(new THREE.PlaneGeometry(200, 10.8), new THREE.MeshStandardMaterial({ map: at, roughness: 0.92 }));
  road.rotation.x = -Math.PI / 2;
  road.position.set(0, -kerbH, z1 + 0.16 + 5.4);
  road.receiveShadow = true;
  g.add(road);
  const paint = new THREE.MeshStandardMaterial({ color: '#d9d6cc', roughness: 0.7 });
  for (let k = -100; k < 100; k += 12) {
    const d = new THREE.Mesh(new THREE.PlaneGeometry(6, 0.12), paint);
    d.rotation.x = -Math.PI / 2;
    d.position.set(k, -kerbH + 0.003, z1 + 0.16 + 3.5);
    d.receiveShadow = true;
    g.add(d);
  }
  // yellow line along the kerb (no parking)
  for (const off of [0.3, 0.45]) {
    const y = new THREE.Mesh(new THREE.PlaneGeometry(200, 0.1), new THREE.MeshStandardMaterial({ color: '#d8b13a', roughness: 0.7 }));
    y.rotation.x = -Math.PI / 2;
    y.position.set(0, -kerbH + 0.003, z1 + 0.16 + off);
    y.receiveShadow = true;
    g.add(y);
  }
  // far footpath and plain building masses (shophouse heights, render colours)
  const far = new THREE.Mesh(new THREE.PlaneGeometry(200, 4), new THREE.MeshStandardMaterial({ color: '#9d9890', roughness: 0.9 }));
  far.rotation.x = -Math.PI / 2;
  far.position.set(0, 0, z1 + 11 + 2);
  far.receiveShadow = true;
  g.add(far);
  const near = new THREE.Mesh(new THREE.PlaneGeometry(200, 6), new THREE.MeshStandardMaterial({ color: '#a29d95', roughness: 0.9 }));
  near.rotation.x = -Math.PI / 2;
  near.position.set(0, -0.005, z0 - 0.1 - foot - 3 + 0.05);
  near.receiveShadow = true;
  g.add(near);
  const cols = ['#d9cdb4', '#c9b79a', '#e1d7c4', '#b9a58c', '#d3c3a6', '#cdbfae'];
  for (const side of [-1, 1]) {
    let xx = -100;
    let k = 0;
    while (xx < 100) {
      const w = 5 + ((k * 7) % 3);
      const h = 11 + ((k * 5) % 4) * 1.5;
      const b = new THREE.Mesh(new THREE.BoxGeometry(w - 0.1, h, 10), new THREE.MeshStandardMaterial({ color: cols[(k + (side > 0 ? 2 : 0)) % cols.length], roughness: 0.85 }));
      b.position.set(xx + w / 2, h / 2, side > 0 ? z1 + 15 + 5 : z0 - 0.1 - foot - 6 - 5);
      b.castShadow = b.receiveShadow = true;
      g.add(b);
      xx += w;
      k++;
    }
  }
  for (const e of extra) g.add(e);
  return g;
}

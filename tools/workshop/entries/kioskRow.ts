import * as THREE from 'three';
import type { BuildOpts } from '../registry';

// Six kiosks in a row at the street's 4.5 m pitch, one of each variant (objects/kiosk.ts
// KIOSK_VARIANTS), each with a different dressing kit (objects/stallDressing.ts) and fascia
// (objects/kioskFascia.ts), as the street places them; the seventh bay is the shut kiosk.
export default async function build(o: BuildOpts): Promise<THREE.Object3D> {
  const K = await import('../../../src/game/objects/kiosk');
  const D = await import('../../../src/game/objects/stallDressing');
  const F = await import('../../../src/game/objects/kioskFascia');
  const g = new THREE.Group();
  const kits = [0, 3, 1, 5, 2, 4, D.DRESS_CLOSED];
  const names = [-1, 0, 2, 4, 6, 8, 5];
  const tris: number[] = [];
  for (let i = 0; i < 7; i++) {
    const x = (i - 3) * 4.5;
    const v = kits[i] === D.DRESS_CLOSED ? K.KIOSK_SHUT : i % K.KIOSK_SHUT;
    const k = K.buildKiosk(v);
    k.setNight(o.night);
    const parts = [k.lods[o.lod].toGroup(), D.buildStallDressing(kits[i]).lods[o.lod].toGroup()];
    if (names[i] >= 0) parts.push(F.buildKioskFascia(names[i]).lods[o.lod].toGroup());
    for (const p of parts) { p.position.x = x; g.add(p); }
    tris.push(k.lods[o.lod].tris + D.buildStallDressing(kits[i]).lods[o.lod].tris);
  }
  g.userData.stats = { trisPerKiosk: tris, kits: D.DRESS_KITS, variants: K.KIOSK_VARIANTS.length, names: F.FASCIAS.length + 1 };
  return g;
}

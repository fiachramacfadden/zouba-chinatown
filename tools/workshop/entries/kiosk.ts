import * as THREE from 'three';
import type { BuildOpts } from '../registry';

// The kiosk at the requested level; at night with the two optional real lights its notes describe.
// The shots `designsA` and `designsB` show the proof of the design count instead: one of every
// design as the same 3D item the kiosk uses, laid out on a board with its running numbers.
export default async function build(o: BuildOpts): Promise<THREE.Object3D> {
  const K = await import('../../../src/game/objects/kiosk');
  const G = await import('../../../src/game/objects/kioskGoods');
  const shot = new URLSearchParams(location.search).get('shot') ?? '';
  const kiosk = K.buildKiosk();
  kiosk.setNight(o.night);
  if (shot.startsWith('designs')) {
    const b = G.designBoard(shot === 'designsA' ? 'small' : 'soft');
    const geo = K.kioskItemsGeometry(b.items);
    const g = new THREE.Group(), inner = new THREE.Group();
    inner.add(new THREE.Mesh(geo.goods, K.kioskMaterials.goods(0)), new THREE.Mesh(geo.soft, K.kioskMaterials.soft(0)), new THREE.Mesh(geo.plush, K.kioskMaterials.plush(0)));
    const back = new THREE.Mesh(new THREE.PlaneGeometry(b.w + 0.16, b.h + 0.16), new THREE.MeshStandardMaterial({ color: '#17171a', roughness: 0.9 }));
    back.position.set(b.w / 2, -b.h / 2, -0.004);
    inner.add(back);
    for (const l of b.labels) {
      const c = document.createElement('canvas'); c.width = 1024; c.height = 64;
      const x = c.getContext('2d')!; x.fillStyle = '#f2f0e8'; x.font = '700 40px "DejaVu Sans", Arial, sans-serif'; x.textBaseline = 'middle'; x.fillText(l.text, 6, 34);
      const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
      const m = new THREE.Mesh(new THREE.PlaneGeometry(b.w > 5 ? 1.12 : 0.8, b.w > 5 ? 0.07 : 0.05), new THREE.MeshBasicMaterial({ map: t, transparent: true, toneMapped: false }));
      m.position.set(l.x + (b.w > 5 ? 0.56 : 0.4), l.y - 0.022, 0.002);
      m.userData.noShadow = true;
      inner.add(m);
    }
    const s = Math.min(7.6 / b.w, 4.7 / b.h);
    inner.scale.setScalar(s);
    inner.position.set((-b.w / 2) * s, 1.75 + (b.h / 2) * s, 0);
    g.add(inner);
    g.userData.stats = { designs: { ...G.GOODS_COUNTS, total: G.KIOSK_DESIGN_TOTAL }, boardItems: b.items.length };
    return g;
  }
  const g = kiosk.lods[o.lod].toGroup();
  if (o.night) for (const l of K.KIOSK_LIGHTS) { const p = new THREE.PointLight(l.color, l.intensity, l.distance, 2); p.position.set(...l.pos); g.add(p); }
  const fam: Record<string, number> = {};
  for (const it of K.kioskLayout()) fam[it.f] = (fam[it.f] ?? 0) + (it.f === 'card' ? it.n ?? 1 : 1);
  const parts: Record<string, number> = {};
  for (const lod of [0, 1, 2]) for (const p of kiosk.lods[lod].parts) parts[`L${lod}.${p.name}`] = (p.geometry.index ? p.geometry.index.count : p.geometry.attributes.position.count) / 3;
  g.userData.stats = { designs: { ...G.GOODS_COUNTS, total: G.KIOSK_DESIGN_TOTAL }, placed: fam, placedTotal: Object.values(fam).reduce((a, b) => a + b, 0), parts, lodTris: kiosk.lods.map((l) => l.tris) };
  return g;
}

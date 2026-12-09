import * as THREE from 'three';
import type { BuildOpts } from './registry';

// One sign of one real shop record on a piece of shophouse front: the wall, a fascia beam and two
// piers (plain plaster stand-ins), the sign where the game mounts it. `before` is the flat board
// the game drew until now (shopfrontArt.ts paintSign on a 5 cm box), at the size and place
// shophouses.ts gave it. Used by entries/sign*.ts.
export interface SignSceneOpts {
  /** SHOPS index of the record shown */
  shop: number;
  /** which of the shop's signs: 'main' or a secondary sign type */
  pick: string;
  /** overall size of the new sign and the height of its centre */
  w: number; h: number; y: number;
  /** size of the old board (shophouses.ts: width of the unit less the piers, height min(0.8, w / 8 x 1.45)) */
  oldW?: number; oldH?: number;
  /** x of the sign's centre and how far out of the wall it starts */
  x?: number; z?: number;
  /** turn the sign to face along the street (projecting signs) */
  yaw?: number;
  unitW?: number;
  /** force the lamp batten on (the night capture) */
  lamp?: boolean;
}

const PPM = [420, 150, 48];

export async function signScene(o: BuildOpts, c: SignSceneOpts): Promise<THREE.Object3D> {
  const [{ SHOPS, paintSignCanvas }, F, { mainSign, secondarySigns }, { buildSign }, { paintFace }, M] = await Promise.all([
    import('../../src/game/shopfrontArt'), import('../../src/game/signs/fonts'), import('../../src/game/signs/spec'), import('../../src/game/signs/build'), import('../../src/game/signs/paint'), import('../../src/game/signs/materials'),
  ]);
  const g = new THREE.Group();
  const unitW = c.unitW ?? 4.6;
  const plaster = new THREE.MeshStandardMaterial({ color: '#c9c0b0', roughness: 0.9 });
  const wall = new THREE.Mesh(new THREE.BoxGeometry(unitW + 1.2, 5.6, 0.3), plaster);
  wall.position.set(0, 2.8, -0.15);
  g.add(wall);
  for (const sx of [-1, 1]) {
    const pier = new THREE.Mesh(new THREE.BoxGeometry(0.42, 5.6, 0.1), plaster);
    pier.position.set(sx * (unitW / 2), 2.8, 0.05);
    g.add(pier);
  }
  const e = SHOPS[c.shop];
  if (o.variant === 'before') {
    const t = new THREE.CanvasTexture(paintSignCanvas(c.shop));
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 8;
    const w = c.oldW ?? unitW - 0.66, h = c.oldH ?? Math.min(0.8, (w / 8) * 1.45);
    // the game's material for sign boards (shophouses.ts 'signs' / 'signs-lit')
    const mat = new THREE.MeshStandardMaterial({ map: t, emissiveMap: t, emissive: new THREE.Color('#ffffff'), emissiveIntensity: e.lit ? 0.55 : 0.18, roughness: e.lit ? 0.4 : 0.5 });
    const board = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat);
    board.position.set(c.x ?? 0, c.y, 0.05);
    const edge = new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.05), new THREE.MeshStandardMaterial({ color: new THREE.Color(e.bg).multiplyScalar(0.6), roughness: 0.8 }));
    edge.position.set(c.x ?? 0, c.y, 0.024);
    g.add(edge, board);
    g.userData.stats = { record: `SHOPS[${c.shop}] ${e.cn ?? ''} ${e.en ?? ''}`.trim() };
    return g;
  }
  const before = F.shopSignFontsReady();
  if (!(await F.loadShopSignFonts()) || !F.shopSignFontsReady()) throw new Error('sign typefaces not loaded: the lettering would be a fallback face');
  const seed = c.shop * 5 + 1;
  const main = mainSign(e, seed);
  const all = [...(main ? [main] : []), ...secondarySigns(e, main, seed, { hasAwning: true, hasWalkway: true, open: true })];
  const spec = c.pick === 'main' ? main : all.find((s) => s.type === c.pick || `${s.type}/${s.variant}` === c.pick);
  if (!spec) throw new Error(`SHOPS[${c.shop}] has no ${c.pick} sign (it has ${all.map((s) => s.type + '/' + s.variant).join(', ')})`);
  if (c.lamp !== undefined) spec.lamp = c.lamp;
  const built = buildSign(spec, c.w, c.h);
  const t0 = performance.now();
  const tex = M.faceTextures(paintFace(spec, built.faceW, built.faceH, { ppm: PPM[o.lod], flatLetters: o.lod === 2, albedoOnly: o.lod === 2 }));
  const paintMs = Math.round(performance.now() - t0);
  M.setSignNight(o.night);
  const lod = built.lods[o.lod];
  const s = new THREE.Group();
  const finish = spec.type === 'lightbox' || (spec.type === 'vertical' && spec.variant === 'box') ? 'plastic' : spec.type === 'pillar' ? 'concrete' : 'castpaint';
  if (lod.face) s.add(new THREE.Mesh(lod.face, M.faceMaterial({ tex, level: o.lod as 0 | 1 | 2, finish, glow: spec.lit ? 2.4 : spec.lamp ? 1.3 : 0, dayGlow: spec.lit ? 0.05 : 0 })));
  if (lod.hw) s.add(new THREE.Mesh(lod.hw, M.hardwareMaterial(o.lod as 0 | 1 | 2)));
  if (lod.lamp) { const lm = new THREE.Mesh(lod.lamp, M.lampMaterial()); lm.userData.noShadow = true; s.add(lm); }
  s.position.set(c.x ?? 0, c.y, c.z ?? 0);
  s.rotation.y = c.yaw ?? 0;
  g.add(s);
  const tris = (b: THREE.BufferGeometry | null) => (b ? (b.index ? b.index.count : b.attributes.position.count) / 3 : 0);
  g.userData.stats = {
    record: `SHOPS[${c.shop}] ${e.cn ?? ''} ${e.en ?? ''}`.trim(),
    sign: `${spec.type}${spec.variant ? '/' + spec.variant : ''}, ${spec.script}${spec.rtl ? ', right to left' : ''}, faces ${spec.cnFace}/${spec.enFace}, age ${spec.age.toFixed(2)}`,
    signTris: built.lods.map((l) => tris(l.face) + tris(l.hw) + tris(l.lamp)),
    faceTexture: `${tex.albedo.image.width}x${tex.albedo.image.height} at ${PPM[o.lod]} px/m, ${(tex.bytes / 1048576).toFixed(2)} MB, painted in ${paintMs} ms`,
    fonts: { readyBeforeLoad: before, readyAtDraw: F.shopSignFontsReady() },
  };
  return g;
}

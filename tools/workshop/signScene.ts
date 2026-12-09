import * as THREE from 'three';
import type { BuildOpts } from './registry';

// Signs of real shop records on a piece of shophouse front: the wall, two piers and, where a sign
// needs them, an awning or a glazed door (plain stand-ins). `before` is what the game drew until
// now for the first item: the flat board of shopfrontArt.ts paintSign on a 5 cm box at the size
// shophouses.ts gave it, the 0.85 x 0.42 m blade for projecting signs, or nothing where the game
// had no such sign. Used by entries/sign*.ts.
export interface SignItem {
  /** SHOPS index of the record shown */
  shop: number;
  /** 'main', a sign type, 'type/variant', or '!type/variant' to build that type whatever the rules pick */
  pick: string;
  /** overall size of the sign, the position of its centre, how far out of the wall its back is */
  w: number; h: number; x?: number; y: number; z?: number;
  yaw?: number;
  lamp?: boolean;
  age?: number;
}
export interface SignSceneOpts {
  items: SignItem[];
  /** what the game drew before for the first item */
  old?: { kind: 'board' | 'blade' | 'none'; w?: number; h?: number; x?: number; y?: number };
  unitW?: number;
  awning?: { y: number; out: number; drop: number; color: string };
  door?: boolean;
}

const PPM = [420, 150, 48];

export async function signScene(o: BuildOpts, c: SignSceneOpts): Promise<THREE.Object3D> {
  const [{ SHOPS, paintSignCanvas, paintBladeCanvas }, F, { mainSign, secondarySigns, signOfType }, { buildSign }, { paintFace }, M] = await Promise.all([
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
  if (c.door) {
    const glass = new THREE.Mesh(new THREE.BoxGeometry(1.8, 2.3, 0.02), new THREE.MeshStandardMaterial({ color: '#1b2226', roughness: 0.08, metalness: 0.2 }));
    glass.position.set(0, 1.15, 0.0);
    const frame = new THREE.Mesh(new THREE.BoxGeometry(1.92, 2.42, 0.012), new THREE.MeshStandardMaterial({ color: '#3a3b3d', roughness: 0.5, metalness: 0.6 }));
    frame.position.set(0, 1.19, -0.004);
    g.add(frame, glass);
  }
  if (c.awning) {
    const a = c.awning, geo = new THREE.PlaneGeometry(unitW - 0.5, Math.hypot(a.out, a.drop));
    const m = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color: a.color, roughness: 0.9, side: THREE.DoubleSide }));
    m.rotation.x = -Math.PI / 2 + Math.atan2(a.drop, a.out);
    m.position.set(0, a.y - a.drop / 2, a.out / 2);
    g.add(m);
  }
  const first = c.items[0], e0 = SHOPS[first.shop];
  if (o.variant === 'before') {
    const old = c.old ?? { kind: 'board' };
    g.userData.stats = { record: `SHOPS[${first.shop}] ${e0.cn ?? ''} ${e0.en ?? ''}`.trim() + (old.kind === 'none' ? ': the game drew no sign of this kind' : '') };
    if (old.kind === 'none') return g;
    const t = new THREE.CanvasTexture(old.kind === 'blade' ? paintBladeCanvas(first.shop) : paintSignCanvas(first.shop));
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 8;
    // the game's materials for sign boards (shophouses.ts 'signs', 'signs-lit', 'signs-blade')
    const mat = new THREE.MeshStandardMaterial({ map: t, emissiveMap: t, emissive: new THREE.Color('#ffffff'), emissiveIntensity: old.kind === 'blade' ? 0.22 : e0.lit ? 0.55 : 0.18, roughness: e0.lit ? 0.4 : 0.5, side: THREE.DoubleSide });
    if (old.kind === 'blade') {
      // shophouses.ts: 0.85 x 0.42 m, 0.1 m off the pier, two faces 4 cm apart under a 4 cm bar
      for (const s of [1, -1]) {
        const p = new THREE.Mesh(new THREE.PlaneGeometry(0.85, 0.42), mat);
        p.rotation.y = (s * Math.PI) / 2;
        p.position.set((old.x ?? 0) + s * 0.02, old.y ?? 2.74, 0.1 + 0.525);
        g.add(p);
      }
      const bar = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.04, 0.93), new THREE.MeshStandardMaterial({ color: '#2e2f31', roughness: 0.6 }));
      bar.position.set(old.x ?? 0, (old.y ?? 2.74) + 0.21, 0.1 + 0.525);
      g.add(bar);
      return g;
    }
    const w = old.w ?? unitW - 0.66, h = old.h ?? Math.min(0.8, (w / 8) * 1.45);
    const board = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat);
    board.position.set(old.x ?? 0, old.y ?? first.y, 0.05);
    const edge = new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.05), new THREE.MeshStandardMaterial({ color: new THREE.Color(e0.bg).multiplyScalar(0.6), roughness: 0.8 }));
    edge.position.set(old.x ?? 0, old.y ?? first.y, 0.024);
    g.add(edge, board);
    return g;
  }
  const before = F.shopSignFontsReady();
  if (!(await F.loadShopSignFonts()) || !F.shopSignFontsReady()) throw new Error('sign typefaces not loaded: the lettering would be a fallback face');
  M.setSignNight(o.night);
  const tris = (b: THREE.BufferGeometry | null) => (b ? (b.index ? b.index.count : b.attributes.position.count) / 3 : 0);
  const info: string[] = [], triList: string[] = [], texList: string[] = [];
  for (const it of c.items) {
    const e = SHOPS[it.shop], seed = it.shop * 5 + 1;
    const main = mainSign(e, seed);
    const all = [...(main ? [main] : []), ...secondarySigns(e, main, seed, { hasAwning: true, hasWalkway: true, open: true })];
    let spec = it.pick === 'main' ? main : all.find((s) => s.type === it.pick || `${s.type}/${s.variant}` === it.pick);
    if (it.pick.startsWith('!')) { const [ty, va = ''] = it.pick.slice(1).split('/'); spec = signOfType(e, seed, ty as never, va); }
    if (!spec) throw new Error(`SHOPS[${it.shop}] has no ${it.pick} sign (it has ${all.map((s) => s.type + '/' + s.variant).join(', ')})`);
    if (it.lamp !== undefined) spec.lamp = it.lamp;
    if (it.age !== undefined) spec.age = it.age;
    const built = buildSign(spec, it.w, it.h);
    const t0 = performance.now();
    const tex = M.faceTextures(paintFace(spec, built.faceW, built.faceH, { ppm: PPM[o.lod], flatLetters: o.lod === 2, albedoOnly: o.lod === 2 }));
    const paintMs = Math.round(performance.now() - t0);
    const lod = built.lod(o.lod as 0 | 1 | 2);
    const s = new THREE.Group();
    const box = spec.type === 'lightbox' || (spec.type === 'vertical' && spec.variant === 'box');
    const finish = box || spec.type === 'banner' ? 'plastic' : spec.type === 'pillar' || (spec.type === 'letters' && spec.variant === 'plaster') ? 'concrete' : 'castpaint';
    const cloth = spec.type === 'valance' || spec.type === 'banner' || spec.type === 'small';
    if (lod.face) s.add(new THREE.Mesh(lod.face, M.faceMaterial({ tex, level: o.lod as 0 | 1 | 2, finish, side: cloth ? THREE.DoubleSide : THREE.FrontSide, transmit: box || (o.lod === 2) })));
    if (lod.hw) s.add(new THREE.Mesh(lod.hw, M.hardwareMaterial(o.lod as 0 | 1 | 2)));
    if (lod.lamp) { const lm = new THREE.Mesh(lod.lamp, M.lampMaterial()); lm.userData.noShadow = true; s.add(lm); }
    if (lod.neon && built.neonColor) { const nm = new THREE.Mesh(lod.neon, M.neonMaterial(built.neonColor)); nm.userData.noShadow = true; s.add(nm); }
    if (lod.glow && built.glowColor) { const gm = new THREE.Mesh(lod.glow, M.glowMaterial(built.glowColor)); gm.castShadow = false; gm.userData.noShadow = true; gm.renderOrder = 2; s.add(gm); }
    s.position.set(it.x ?? 0, it.y, it.z ?? 0);
    s.rotation.y = it.yaw ?? 0;
    g.add(s);
    info.push(`${e.cn ?? ''} ${e.en ?? ''}`.trim() + `: ${spec.type}${spec.variant ? '/' + spec.variant : ''}, ${spec.script}${spec.rtl ? ', right to left' : ''}, faces ${spec.cnFace}/${spec.enFace}, age ${spec.age.toFixed(2)}`);
    triList.push(`${spec.type}${spec.variant ? '/' + spec.variant : ''} ` + ([0, 1, 2] as const).map((q) => built.lod(q)).map((l) => tris(l.face) + tris(l.hw) + tris(l.lamp) + tris(l.neon ?? null) + tris(l.glow ?? null)).join(' / '));
    texList.push(`${tex.albedo.image.width}x${tex.albedo.image.height} at ${PPM[o.lod]} px/m (${(tex.bytes / 1048576).toFixed(2)} MB, ${paintMs} ms)`);
  }
  g.userData.stats = { record: `SHOPS[${first.shop}] ${e0.cn ?? ''} ${e0.en ?? ''}`.trim(), sign: info[0], signs: info.join('; '), signTris: triList.join('; '), faceTexture: texList.join('; '), fonts: { readyBeforeLoad: before, readyAtDraw: F.shopSignFontsReady() } };
  return g;
}

import * as THREE from 'three';
import type { HeroBuilt } from './build';
import type { HeroLod, HeroUnit } from './types';

// What the unit wears that other systems make: its signs from the sign system (src/game/signs), red
// lanterns and a potted kumquat from the street objects (src/game/objects). Kept apart from build.ts
// because the sign typefaces load asynchronously.

const PPM = [420, 150, 48];

export async function dressHeroUnit(built: HeroBuilt, u: HeroUnit, lod: HeroLod, night: boolean): Promise<{ signs: string[] }> {
  const g = built.group;
  const made: string[] = [];
  if (lod >= 3) return { signs: made };
  const sl = Math.min(2, lod) as 0 | 1 | 2;
  const [F, { mainSign }, { buildSign }, { paintFace }, SM] = await Promise.all([import('../../signs/fonts'), import('../../signs/spec'), import('../../signs/build'), import('../../signs/paint'), import('../../signs/materials')]);
  const ok = (await F.loadShopSignFonts()) && F.shopSignFontsReady();
  if (ok) {
    SM.setSignNight(night);
    const put = (spec: import('../../signs/spec').SignSpec, w: number, h: number, pos: [number, number, number], yaw: number) => {
      const b = buildSign(spec, w, h);
      const tex = SM.faceTextures(paintFace(spec, b.faceW, b.faceH, { ppm: PPM[sl], flatLetters: sl === 2, albedoOnly: sl === 2 }));
      const l = b.lods[sl];
      const s = new THREE.Group();
      const finish = spec.type === 'lightbox' || (spec.type === 'vertical' && spec.variant === 'box') ? 'plastic' : 'castpaint';
      if (l.face) s.add(new THREE.Mesh(l.face, SM.faceMaterial({ tex, level: sl, finish, glow: spec.lit ? 2.4 : spec.lamp ? 1.3 : 0, dayGlow: spec.lit ? 0.05 : 0 })));
      if (l.hw) s.add(new THREE.Mesh(l.hw, SM.hardwareMaterial(sl)));
      if (l.lamp) { const lm = new THREE.Mesh(l.lamp, SM.lampMaterial()); lm.userData.noShadow = true; s.add(lm); }
      s.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh) { m.castShadow = m.userData.noShadow !== true; m.receiveShadow = true; } });
      s.position.set(...pos);
      s.rotation.y = yaw;
      s.name = `hero:sign:${spec.type}`;
      g.add(s);
      made.push(`${spec.type}${spec.variant ? '/' + spec.variant : ''} ${spec.cn ?? ''} ${spec.en ?? ''} (${spec.cnFace}/${spec.enFace}, ${tex.albedo.image.width}x${tex.albedo.image.height})`);
    };
    // the shop's carved timber signboard over its doors
    const sf = u.shopfront;
    const main = mainSign({ kind: sf.trade, cn: sf.sign.cn, en: sf.sign.en, bg: sf.sign.bg, fg: sf.sign.fg, cnStyle: 'kai', fontStyle: 'serif', layout: 'cnBig' }, u.seed * 5 + 1);
    if (main) {
      main.type = 'carved';
      main.lamp = true;
      put(main, 1.8, 0.56, [0, u.ffw.floor + sf.headH + 0.36, -u.ffw.depth + 0.01], 0);
    }
    // the upper tenant's light box, hung off the left bay pilaster as in the photograph
    if (u.blade) {
      const v = mainSign({ kind: 'clinic', cn: u.blade.cn, en: `${u.blade.en} ${u.blade.no}`, bg: u.blade.bg, fg: u.blade.fg, lit: true, layout: 'cnBig' }, u.seed * 7 + 3);
      if (v) {
        v.type = 'vertical';
        v.variant = 'box';
        v.lit = true;
        v.age = 0.35;
        const s1 = u.storeys[0];
        put(v, 0.62, 2.19, [-u.width / 2 + 0.33, s1.y0 + 1.425, 0.12 + 0.45], -Math.PI / 2);
      }
    }
  }
  // lanterns and the plant
  const lanterns = u.fixtures.filter((f) => f.kind === 'lantern'), plants = u.fixtures.filter((f) => f.kind === 'plant');
  if (lanterns.length && lod <= 2) {
    const { buildRedLantern, buildLanternTassel, RLANTERN } = await import('../../objects/redLantern');
    const L = buildRedLantern(), T = buildLanternTassel();
    L.setNight(night);
    for (const f of lanterns) {
      const a = L.lods[sl].toGroup();
      a.position.set(f.at[0], f.at[1], f.at[2]);
      a.scale.setScalar(0.7);
      const t = T.lods[sl].toGroup();
      t.position.set(f.at[0], f.at[1] - (RLANTERN.h / 2 + RLANTERN.tasselGap * 0.4) * 0.7, f.at[2]);
      t.scale.setScalar(0.7);
      g.add(a, t);
      built.lights.push({ x: f.at[0], y: f.at[1], z: f.at[2], color: '#ff5a2a', power: 0.12, range: 3 });
    }
  }
  if (plants.length && lod <= 2) {
    const { buildPottedKumquat } = await import('../../objects/kumquat');
    const P = buildPottedKumquat();
    for (const f of plants) {
      const a = P.lods[sl].toGroup();
      a.position.set(f.at[0], f.at[1], f.at[2]);
      a.scale.setScalar(f.a ?? 1);
      g.add(a);
    }
  }
  return { signs: made };
}

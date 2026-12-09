import * as THREE from 'three';
import type { BuildOpts } from '../registry';

// Street-name sign on a post: the plates and holders (objects/streetSign.ts) with the game's own
// lettering planes (ltaSignFaces.ts) for Pagoda St and its Chinese plate, as ltaFurniture.ts
// places them. The lettering is drawn only after the street-name typeface has loaded and measured
// true (nameFontReady); a capture fails otherwise, and the result is in stats.json (`signFont`).
export default async function build(o: BuildOpts): Promise<THREE.Object3D> {
  const F = await import('../../../src/game/ltaSignFaces');
  const k = await import('../../../src/game/objects/streetSign');
  const before = F.nameFontReady();
  const loaded = await F.loadSignFonts();
  if (!loaded || !F.nameFontReady()) throw new Error('street-name typeface not loaded: the lettering would be a fallback face');
  const g = new THREE.Group();
  const f = F.streetNameFace('Pagoda St', '宝塔街', true);
  // proof that the canvas really draws with the bundled face: measured glyph widths against the font's table
  const mc = document.createElement('canvas').getContext('2d')!;
  mc.font = `${F.NAME_FONT.weight} 1000px "${F.NAME_FONT.family}", monospace`;
  const probe = [...'PagodSt'].map((ch) => [Math.round(mc.measureText(ch).width), F.NAME_FONT.adv[ch.charCodeAt(0) - 32]]);
  g.userData.stats = {
    signFont: { family: 'Rosario Medium (bundled as "' + F.NAME_FONT.family + '")', readyBeforeLoad: before, readyAtDraw: F.nameFontReady(), measuredVsTable: probe.map((p) => p.join('/')).join(' ') },
    plate: { h: k.SSIGN.en, len: +f.w.toFixed(3), ratio: +(f.w / k.SSIGN.en).toFixed(2), corner: k.SSIGN.corner, cornerMm: Math.round(k.SSIGN.corner * k.SSIGN.en * 1000), gap: k.SSIGN.gap, depth: k.SSIGN.depth },
  };
  const tex = (spec: typeof f) => {
    const c = document.createElement('canvas');
    c.width = Math.round(spec.w * 600);
    c.height = Math.round(spec.h * 600);
    spec.draw(c.getContext('2d')!, c.width, c.height);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 8;
    return t;
  };
  const postR = 0.038, top = 3.0, cy = top - f.h / 2;
  const post = new THREE.Mesh(new THREE.CylinderGeometry(postR, postR, top + 0.04, 20), new THREE.MeshStandardMaterial({ color: '#4a4636', roughness: 0.5, metalness: 0.2 }));
  post.position.y = (top + 0.04) / 2;
  g.add(post);
  const x0 = postR + 0.02, half = k.SSIGN.depth / 2 + 0.001;
  const plane = (spec: typeof f, z: number, yaw: number) => {
    // the game's sign-face material values (ltaFurniture.ts signFaceMesh)
    const m = new THREE.Mesh(new THREE.PlaneGeometry(spec.w, spec.h), new THREE.MeshStandardMaterial({ map: tex(spec), transparent: true, alphaTest: 0.5, roughness: 0.38 }));
    m.position.set(x0 + spec.w / 2, cy, z);
    m.rotation.y = yaw;
    m.userData.noShadow = true;
    return m;
  };
  g.add(plane(f, half, 0), plane(f.twin ?? f, -half, Math.PI));
  const lens = f.bladeLens ?? [f.w, 0];
  [[lens[0], k.SSIGN.en, cy + f.h / 2 - k.SSIGN.en / 2], [lens[1], k.SSIGN.cn, cy - f.h / 2 + k.SSIGN.cn / 2]].forEach(([len, hh, yc]) => {
    if (!len) return;
    const straight = len - k.SSIGN.corner * hh;
    const b = k.buildStreetSignPart('body', hh).lods[o.lod].toGroup();
    b.position.set(x0, yc, 0);
    b.scale.x = straight;
    const c = k.buildStreetSignPart('cap', hh).lods[o.lod].toGroup();
    c.position.set(x0 + straight, yc, 0);
    const cl = k.buildStreetSignPart('cleat', hh).lods[o.lod].toGroup();
    cl.position.set(x0, yc, 0);
    g.add(b, c, cl);
  });
  // the arm bar and the two clamp bands the game draws (in the post's colour there)
  const galv = new THREE.MeshStandardMaterial({ color: '#8b9094', roughness: 0.5, metalness: 0.6 });
  const arm = new THREE.Mesh(new THREE.BoxGeometry(0.02, f.h * 0.9, 0.02), galv);
  arm.position.set(postR + 0.01, cy, 0);
  g.add(arm);
  for (const dy of [f.h / 2 - 0.06, -f.h / 2 + 0.06]) {
    const band = new THREE.Mesh(new THREE.CylinderGeometry(postR + 0.004, postR + 0.004, 0.03, 20), galv);
    band.position.set(0, cy + dy, 0);
    g.add(band);
  }
  return g;
}

import * as THREE from 'three';
import type { BuildOpts } from '../registry';

// Street-name sign on a post: the box blades (objects/streetSign.ts) with the game's own lettering
// planes (ltaSignFaces.ts) for Pagoda St and its Chinese plate, as ltaFurniture.ts places them.
export default async function build(o: BuildOpts): Promise<THREE.Object3D> {
  const { streetNameFace } = await import('../../../src/game/ltaSignFaces');
  const g = new THREE.Group();
  const f = streetNameFace('Pagoda St', '宝塔街', true);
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
  const plane = (spec: typeof f, z: number, yaw: number) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(spec.w, spec.h), new THREE.MeshStandardMaterial({ map: tex(spec), transparent: true, alphaTest: 0.5, roughness: 0.45 }));
    m.position.set((postR + 0.02 + spec.w / 2) * (yaw ? -1 : 1), cy, z);
    m.rotation.y = yaw;
    m.userData.noShadow = true;
    return m;
  };
  const side = new THREE.Group();
  g.add(side);
  if (o.variant === 'before') {
    side.add(plane(f, 0.006, 0));
    const back = plane(f.twin ?? f, -0.006, Math.PI);
    back.position.x = postR + 0.02 + f.w / 2;
    side.add(back);
    return g;
  }
  const k = await import('../../../src/game/objects/streetSign');
  const half = k.SSIGN.depth / 2 + 0.001;
  side.add(plane(f, half, 0));
  const back = plane(f.twin ?? f, -half, Math.PI);
  back.position.x = postR + 0.02 + f.w / 2;
  side.add(back);
  const x0 = postR + 0.02;
  const lens = f.bladeLens ?? [f.w, 0];
  [[lens[0], k.SSIGN.en, cy + f.h / 2 - k.SSIGN.en / 2], [lens[1], k.SSIGN.cn, cy - f.h / 2 + k.SSIGN.cn / 2]].forEach(([len, hh, yc]) => {
    if (!len) return;
    const straight = len - hh / 2;
    const b = k.buildStreetSignPart('body', hh).lods[o.lod].toGroup();
    b.position.set(x0, yc, 0);
    b.scale.x = straight;
    const c = k.buildStreetSignPart('cap', hh).lods[o.lod].toGroup();
    c.position.set(x0 + straight, yc, 0);
    const cl = k.buildStreetSignPart('cleat').lods[o.lod].toGroup();
    cl.position.set(x0, yc, 0);
    g.add(b, c, cl);
  });
  // the arm bar and the two clamp bands the game draws (plain cylinders there)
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

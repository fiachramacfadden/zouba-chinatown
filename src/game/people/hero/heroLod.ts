// The two cheap levels of the hero person.
//   crowd (level 2): the near level's own meshes welded on a grid (vertex clustering), resting face baked in,
//     lashes, tear line, teeth and hair locks dropped, quarter-size textures, plain standard materials for skin.
//     Same body, same clothes, same bag: only detail goes.
//   far (level 3): one upright card showing her from the nearest of eight baked directions
//     (tools/people/impostor.py), 2 triangles and one texture.
import * as THREE from 'three';

/** Weld vertices that fall in the same grid cell (and the same patch of the texture) and drop collapsed triangles. */
export function clusterDecimate(geo: THREE.BufferGeometry, cell: number, rest?: { names: Record<string, number>; weights: Record<string, number> }, uvCells = 24): THREE.BufferGeometry {
  const pos = geo.getAttribute('position') as THREE.BufferAttribute;
  const uv = geo.getAttribute('uv') as THREE.BufferAttribute | undefined;
  const n = pos.count;
  const P = new Float32Array(pos.array as ArrayLike<number>).slice(0, n * 3);
  // the resting face goes into the positions: this level carries no expression shapes
  if (rest && geo.morphAttributes.position) {
    for (const [name, w] of Object.entries(rest.weights)) {
      const i = rest.names[name];
      const m = i === undefined ? undefined : (geo.morphAttributes.position[i] as THREE.BufferAttribute | undefined);
      if (!m || !w) continue;
      for (let k = 0; k < n * 3; k++) P[k] += (m.array as ArrayLike<number>)[k] * w;
    }
  }
  const rep = new Int32Array(n);
  const seen = new Map<string, number>();
  const inv = 1 / cell;
  for (let i = 0; i < n; i++) {
    const key = `${Math.round(P[i * 3] * inv)},${Math.round(P[i * 3 + 1] * inv)},${Math.round(P[i * 3 + 2] * inv)}` + (uv && uvCells ? `,${Math.floor(uv.getX(i) * uvCells)},${Math.floor(uv.getY(i) * uvCells)}` : '');
    let r = seen.get(key);
    if (r === undefined) { r = i; seen.set(key, i); }
    rep[i] = r;
  }
  const index = geo.index ? (geo.index.array as ArrayLike<number>) : Array.from({ length: n }, (_, i) => i);
  const remap = new Int32Array(n).fill(-1);
  const keep: number[] = [];
  const out: number[] = [];
  for (let t = 0; t < index.length; t += 3) {
    const a = rep[index[t]], b = rep[index[t + 1]], c = rep[index[t + 2]];
    if (a === b || b === c || a === c) continue;
    for (const v of [a, b, c]) {
      if (remap[v] < 0) { remap[v] = keep.length; keep.push(v); }
      out.push(remap[v]);
    }
  }
  const g = new THREE.BufferGeometry();
  for (const [name, attr] of Object.entries(geo.attributes)) {
    const a = attr as THREE.BufferAttribute;
    const src = name === 'position' ? P : (a.array as ArrayLike<number>);
    const Ctor = (name === 'position' ? Float32Array : a.array.constructor) as new (n: number) => Float32Array;
    const arr = new Ctor(keep.length * a.itemSize);
    for (let i = 0; i < keep.length; i++) for (let k = 0; k < a.itemSize; k++) arr[i * a.itemSize + k] = src[keep[i] * a.itemSize + k];
    g.setAttribute(name, new THREE.BufferAttribute(arr, a.itemSize, a.normalized));
  }
  g.setIndex(out);
  g.computeVertexNormals();
  return g;
}

/** A plain material for skin seen from across the street: the bake's colour and normal, nothing else. */
export function crowdSkin(albedo: THREE.Texture, normal: THREE.Texture): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({ map: albedo, normalMap: normal, roughness: 0.62, metalness: 0 });
}

const DIRS = 8;

/** The far level: an upright card that shows her from the nearest of eight baked directions. Turn the card with
 * `card.userData.face(camera, herYaw)` each frame (or let onBeforeRender do it: it does, from the mesh's own yaw). */
export async function loadHeroImpostor(name: string, height = 1.7): Promise<THREE.Mesh> {
  const tex = await new THREE.TextureLoader().loadAsync(`/textures/hero/${name}_impostor.webp`);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.flipY = false;
  const w = height * (tex.image.width / DIRS) / tex.image.height;
  const geo = new THREE.PlaneGeometry(w, height);
  geo.translate(0, height / 2, 0);
  const mat = new THREE.MeshBasicMaterial({ map: tex, alphaTest: 0.5, side: THREE.DoubleSide, toneMapped: true });
  mat.userData.frame = { value: 0 };
  mat.userData.tint = { value: new THREE.Color(1, 1, 1) };
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.impFrame = mat.userData.frame;
    sh.uniforms.impTint = mat.userData.tint;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nuniform float impFrame;').replace('#include <uv_vertex>', `#include <uv_vertex>\nvMapUv = vec2( ( uv.x + impFrame ) / ${DIRS}.0, 1.0 - uv.y );`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec3 impTint;').replace('#include <map_fragment>', '#include <map_fragment>\ndiffuseColor.rgb *= impTint;');
  };
  const card = new THREE.Mesh(geo, mat);
  card.name = `hero_${name}_far`;
  /** Her own facing (radians about y), set by the game; the card itself always turns to the camera. */
  card.userData.yaw = 0;
  const v = new THREE.Vector3();
  card.onBeforeRender = (_r, _s, camera) => {
    card.getWorldPosition(v);
    const toCam = Math.atan2(camera.position.x - v.x, camera.position.z - v.z);
    card.rotation.y = toCam;
    // which side of her the camera sees: 0 = front, going round to her left
    let rel = (toCam - (card.userData.yaw as number)) / (Math.PI * 2);
    rel -= Math.floor(rel);
    mat.userData.frame.value = Math.round(rel * DIRS) % DIRS;
    card.updateMatrixWorld();
  };
  /** Daylight level and colour for the baked card (the bake is lit by a neutral overcast sky). */
  card.userData.setTint = (c: THREE.ColorRepresentation) => (mat.userData.tint.value as THREE.Color).set(c);
  return card;
}

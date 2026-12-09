import * as THREE from 'three';
import { rng } from './rng';
import { NodeKind, type Skeleton } from './grow';
import type { WindNodes } from './barkMesh';
import { buildLeafProto } from './leaves';
import { heroTexture } from './materials';
import type { HeroSpecies } from './types';

// Leaf cards for the near and mid levels, baked from the hero leaves. Eight leafy shoots are
// modelled exactly as on the hero tree (the same leaf prototypes, phyllotaxis and hang) and drawn
// flat-on into an atlas: albedo with alpha, and the leaves' normals in the card's own frame (a
// tangent-space normal map). Each shoot of a tree is then one or two cards textured with a baked
// shoot, so the level keeps the hero's leaf colour, density and outline at a fraction of the cost.

export interface SprayAtlas {
  albedo: THREE.Texture;
  normal: THREE.Texture;
  /** cells across and down */
  cols: number;
  rows: number;
  /** metres covered by one cell (square) */
  size: number;
  targets: THREE.WebGLRenderTarget[];
}

const BAKE_VS = /* glsl */ `
varying vec2 vUv;
varying vec3 vN;
varying vec3 vCol;
void main() {
  vUv = uv;
  mat4 im = instanceMatrix;
  vN = normalize(mat3(viewMatrix) * mat3(modelMatrix) * mat3(im) * normal);
  #ifdef USE_INSTANCING_COLOR
    vCol = instanceColor;
  #else
    vCol = vec3(1.0);
  #endif
  gl_Position = projectionMatrix * viewMatrix * modelMatrix * im * vec4(position, 1.0);
}`;
const BAKE_FS = /* glsl */ `
uniform sampler2D uMap;
uniform sampler2D uAux;
uniform int uMode;
varying vec2 vUv;
varying vec3 vN;
varying vec3 vCol;
void main() {
  float a = texture2D(uAux, vUv).g;
  if (a < 0.45) discard;
  if (uMode == 0) {
    vec3 c = texture2D(uMap, vUv).rgb * vCol;
    // lower sides seen from above are rare; keep the upper colour
    gl_FragColor = linearToOutputTexel(vec4(c, 1.0));
  } else {
    vec3 n = normalize(vN) * (gl_FrontFacing ? 1.0 : -1.0);
    if (n.z < 0.0) n = -n;
    gl_FragColor = vec4(n * 0.5 + 0.5, 1.0);
  }
}`;

/**
 * Bakes the spray atlas on the GPU (no read-back: the render targets are the textures).
 * The colour target is cleared to the mean leaf colour with zero alpha so mip levels do not
 * darken the cut-out edges.
 */
export function bakeSprays(renderer: THREE.WebGLRenderer, sp: HeroSpecies, px = 1024): SprayAtlas {
  const cols = 4, rows = 2, size = 1.1;
  const cell = px / cols;
  const map = heroTexture(`/textures/trees/hero/${sp.id}_leaf_a.webp`, true, renderer);
  const aux = heroTexture(`/textures/trees/hero/${sp.id}_leaf_x.webp`, false, renderer);
  const mk = () => {
    const t = new THREE.WebGLRenderTarget(px, (px / cols) * rows, { generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, depthBuffer: true });
    t.texture.wrapS = t.texture.wrapT = THREE.ClampToEdgeWrapping;
    t.texture.anisotropy = 4;
    return t;
  };
  const tA = mk(), tN = mk();
  tA.texture.colorSpace = THREE.SRGBColorSpace;
  const mat = new THREE.ShaderMaterial({ vertexShader: BAKE_VS, fragmentShader: BAKE_FS, uniforms: { uMap: { value: map }, uAux: { value: aux }, uMode: { value: 0 } }, side: THREE.DoubleSide });
  const scene = new THREE.Scene();
  const protos = Array.from({ length: 4 }, (_, i) => buildLeafProto(sp, 1000 + i * 7, { rows: 3 }));
  const meshes: THREE.InstancedMesh[] = [];
  for (let c = 0; c < cols * rows; c++) {
    // one shoot hanging down the cell from its top-centre, leaves spiralling round it
    const r = rng(sp.id.length * 101 + c * 17);
    const len = 0.75 + r.next() * 0.3;
    const n = Math.round(len * sp.leaf.perMetre * 1.1);
    const lists: THREE.Matrix4[][] = [[], [], [], []];
    const cols3: THREE.Color[][] = [[], [], [], []];
    const flush = new THREE.Color(sp.leaf.flush), upC = new THREE.Color(sp.leaf.upper);
    let phy = r.next() * 6.28;
    for (let k = 0; k < n; k++) {
      const f = 0.25 + 0.75 * ((k + r.next() * 0.5) / n);
      const at = new THREE.Vector3(0, size * 0.45 - f * len, 0);
      phy += 2.513 + r.gauss() * 0.2;
      // in the card frame: x right, y up the card, z toward the viewer (the leaf faces +z)
      const radial = new THREE.Vector3(Math.cos(phy), 0, Math.sin(phy) * 0.35);
      const d = new THREE.Vector3(0, -0.55, 0).addScaledVector(radial, 0.85).normalize();
      d.y -= sp.leaf.hang * r.range(0.3, 0.7);
      d.normalize();
      const face = new THREE.Vector3(0, 0, 1).addScaledVector(d, -d.z).normalize();
      face.applyAxisAngle(d, r.gauss() * 0.3);
      const xAx = new THREE.Vector3().crossVectors(face, d).normalize();
      const s = r.range(0.85, 1.15);
      const m = new THREE.Matrix4().makeBasis(xAx.multiplyScalar(s), face.multiplyScalar(s), d.multiplyScalar(s)).setPosition(at);
      const p = r.int(4);
      lists[p].push(m);
      const col = new THREE.Color(1, 1, 1).multiplyScalar(0.82 + 0.3 * f + r.gauss() * 0.05);
      if (f > 0.85 && r.next() < 0.2) col.setRGB(1 + (flush.r / upC.r - 1) * 0.3, 1 + (flush.g / upC.g - 1) * 0.3, 1 + (flush.b / upC.b - 1) * 0.3);
      cols3[p].push(col);
    }
    const ox = ((c % cols) + 0.5) * size, oy = -(Math.floor(c / cols) + 0.5) * size;
    for (let p = 0; p < 4; p++) {
      if (!lists[p].length) continue;
      const im = new THREE.InstancedMesh(protos[p], mat, lists[p].length);
      lists[p].forEach((m, i) => {
        im.setMatrixAt(i, m.clone().premultiply(new THREE.Matrix4().makeTranslation(ox, oy, 0)));
        im.setColorAt(i, cols3[p][i]);
      });
      im.frustumCulled = false;
      scene.add(im);
      meshes.push(im);
    }
    // a twig: a thin dark line down the shoot (drawn as a narrow box)
    const tw = new THREE.Mesh(new THREE.BoxGeometry(0.008, len * 0.9, 0.004), new THREE.MeshBasicMaterial({ color: '#4a4434' }));
    tw.position.set(ox, oy + size * 0.45 - len * 0.45, -0.02);
    tw.userData.twig = true;
    scene.add(tw);
  }
  const cam = new THREE.OrthographicCamera(0, cols * size, 0, -rows * size, -5, 5);
  cam.position.set(0, 0, 2);
  cam.lookAt(0, 0, 0);
  cam.position.set(0, 0, 2);
  cam.updateProjectionMatrix();
  const prevTarget = renderer.getRenderTarget();
  const prevClear = renderer.getClearColor(new THREE.Color());
  const prevAlpha = renderer.getClearAlpha();
  const leaf = new THREE.Color(sp.leaf.upper);
  // albedo
  mat.uniforms.uMode.value = 0;
  renderer.setRenderTarget(tA);
  renderer.setClearColor(leaf, 0);
  renderer.clear();
  renderer.render(scene, cam);
  // normals (twigs hidden: their flat box would print a seam)
  mat.uniforms.uMode.value = 1;
  scene.traverse((o) => { if (o.userData.twig) o.visible = false; });
  renderer.setRenderTarget(tN);
  renderer.setClearColor(new THREE.Color(0.5, 0.5, 1), 0);
  renderer.clear();
  renderer.render(scene, cam);
  renderer.setRenderTarget(prevTarget);
  renderer.setClearColor(prevClear, prevAlpha);
  for (const m of meshes) m.dispose();
  scene.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh && m.userData.twig) { m.geometry.dispose(); (m.material as THREE.Material).dispose(); } });
  mat.dispose();
  protos.forEach((p) => p.dispose());
  return { albedo: tA.texture, normal: tN.texture, cols, rows, size, targets: [tA, tN] };
}

/**
 * Card geometry for a tree: one or two cards per leafy shoot, each textured with a baked shoot.
 * Attributes match the leaf material: uv, windA (the shoot's limb hierarchy), windB (flutter),
 * color (leaf tint), leafAO (crown occlusion at the shoot).
 */
export function buildCards(sk: Skeleton, wind: WindNodes, atlas: Pick<SprayAtlas, 'cols' | 'rows' | 'size'>, occ: (x: number, y: number, z: number) => number, o: { perShoot: number; keep: number; scale: number; seed: number; tone?: number }) {
  const r = rng(o.seed * 7.7 + 3);
  const pos: number[] = [], nor: number[] = [], uv: number[] = [], wa: number[] = [], wb: number[] = [], col: number[] = [], ao: number[] = [], idx: number[] = [];
  const up = new THREE.Vector3(0, 1, 0);
  for (let i = 1; i < sk.n; i++) {
    if (sk.kind[i] !== NodeKind.Shoot || sk.kind[sk.parent[i]] === NodeKind.Shoot) continue;
    if (r.next() > o.keep) continue;
    // the shoot's line: base node to tip
    const b = sk.parent[i];
    let j = i;
    while (sk.children[j].length === 1 && sk.kind[sk.children[j][0]] === NodeKind.Shoot) j = sk.children[j][0];
    const p0 = new THREE.Vector3(sk.pos[b * 3], sk.pos[b * 3 + 1], sk.pos[b * 3 + 2]);
    const p1 = new THREE.Vector3(sk.pos[j * 3], sk.pos[j * 3 + 1], sk.pos[j * 3 + 2]);
    const down = p1.clone().sub(p0);
    const len = down.length();
    if (len < 0.05) continue;
    down.normalize();
    const mid = p0.clone().lerp(p1, 0.5);
    const out = new THREE.Vector3(mid.x, 0, mid.z).normalize();
    const a = occ(mid.x, mid.y, mid.z);
    const tint = (o.tone ?? 1) * (1.0 + r.gauss() * 0.06);
    const S = atlas.size * o.scale * Math.max(0.7, len / 0.8);
    const nCards = Math.floor(o.perShoot) + (r.next() < o.perShoot % 1 ? 1 : 0);
    for (let k = 0; k < nCards; k++) {
      // card plane: contains the shoot; faces up and out, the second card turned ~70 degrees
      let face = up.clone().addScaledVector(out, 0.7);
      face.addScaledVector(down, -face.dot(down)).normalize();
      if (k === 1) face.applyAxisAngle(down, 1.2 * (r.next() < 0.5 ? 1 : -1));
      face.applyAxisAngle(down, r.gauss() * 0.25);
      const xAx = new THREE.Vector3().crossVectors(down, face).normalize();
      const yAx = down.clone().negate();
      // the baked shoot hangs from the top-centre of its cell: put the top at the shoot base
      const top = p0.clone().addScaledVector(yAx, S * 0.05);
      const c = r.int(atlas.cols * atlas.rows);
      const cx = c % atlas.cols, cy = Math.floor(c / atlas.cols);
      const u0 = cx / atlas.cols, u1 = (cx + 1) / atlas.cols;
      const v1 = 1 - cy / atlas.rows, v0 = 1 - (cy + 1) / atlas.rows;
      const base = pos.length / 3;
      const corners: [number, number, number, number][] = [[-0.5, 0, u0, v1], [0.5, 0, u1, v1], [-0.5, -1, u0, v0], [0.5, -1, u1, v0]];
      for (const [x, y, uu, vv] of corners) {
        const p = top.clone().addScaledVector(xAx, x * S).addScaledVector(yAx, y * S);
        pos.push(p.x, p.y, p.z);
        // normals bent outward so the card shades like a rounded clump
        const n = face.clone().addScaledVector(xAx, x * 0.6).addScaledVector(yAx, (y + 0.5) * 0.4).normalize();
        nor.push(n.x, n.y, n.z);
        uv.push(uu, vv);
        wa.push(wind.a[j * 4], wind.a[j * 4 + 1], wind.a[j * 4 + 2], wind.a[j * 4 + 3]);
        wb.push(r.next() * 6.28, -y * S * 0.6, 0, 0);
        col.push(tint, tint, tint);
        ao.push(Math.pow(a, 0.7));
      }
      idx.push(base, base + 1, base + 2, base + 1, base + 3, base + 2);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setAttribute('windA', new THREE.Float32BufferAttribute(wa, 4));
  g.setAttribute('windB', new THREE.Float32BufferAttribute(wb, 4));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setAttribute('leafAO', new THREE.Float32BufferAttribute(ao, 1));
  g.setIndex(pos.length / 3 > 65535 ? new THREE.Uint32BufferAttribute(idx, 1) : new THREE.Uint16BufferAttribute(idx, 1));
  g.computeBoundingSphere();
  return g;
}

// ---------------------------------------------------------------- per-leaf cards (hero crown)

/** a baked compound leaf per prototype: where it sits in the atlas and in the leaf's own frame */
export interface LeafCardAtlas {
  albedo: THREE.Texture;
  normal: THREE.Texture;
  /** per prototype: leaf-frame bounds (x across, z along the rachis) and the mean droop y(z) */
  cells: { x0: number; x1: number; z0: number; z1: number; y: [number, number, number] }[];
  cols: number;
  rows: number;
  targets: THREE.WebGLRenderTarget[];
}

/** leaf-frame bounds of a prototype and its droop at the base, middle and tip */
export function leafProtoBounds(g: THREE.BufferGeometry) {
  const P = g.attributes.position as THREE.BufferAttribute;
  let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
  for (let i = 0; i < P.count; i++) {
    x0 = Math.min(x0, P.getX(i)); x1 = Math.max(x1, P.getX(i));
    z0 = Math.min(z0, P.getZ(i)); z1 = Math.max(z1, P.getZ(i));
  }
  const ys: [number, number][] = [[0, 0], [0, 0], [0, 0]];
  for (let i = 0; i < P.count; i++) {
    const k = Math.min(2, Math.floor(((P.getZ(i) - z0) / Math.max(1e-4, z1 - z0)) * 3));
    ys[k][0] += P.getY(i);
    ys[k][1]++;
  }
  const pad = 0.004;
  return { x0: x0 - pad, x1: x1 + pad, z0: z0 - pad, z1: z1 + pad, y: ys.map(([s, n]) => (n ? s / n : 0)) as [number, number, number] };
}

/**
 * Bakes each leaf prototype seen square-on from above (+y, the leaf's upper side) into a 2 x 2
 * atlas: albedo with alpha and the leaf's normals in the card's tangent frame. The crown of a hero
 * tree draws most of its leaves as one card each from this atlas; they keep the leaf's exact
 * outline, leaflet count, colour and shading at 2 triangles instead of ~45.
 */
export function bakeLeafCards(renderer: THREE.WebGLRenderer, sp: HeroSpecies, px = 1024): LeafCardAtlas {
  const cols = 2, rows = 2, cell = px / cols;
  const map = heroTexture(`/textures/trees/hero/${sp.id}_leaf_a.webp`, true, renderer);
  const aux = heroTexture(`/textures/trees/hero/${sp.id}_leaf_x.webp`, false, renderer);
  const mk = () => {
    const t = new THREE.WebGLRenderTarget(px, px, { generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, depthBuffer: true });
    t.texture.wrapS = t.texture.wrapT = THREE.ClampToEdgeWrapping;
    t.texture.anisotropy = 4;
    return t;
  };
  const tA = mk(), tN = mk();
  tA.texture.colorSpace = THREE.SRGBColorSpace;
  const mat = new THREE.ShaderMaterial({ vertexShader: BAKE_VS, fragmentShader: BAKE_FS, uniforms: { uMap: { value: map }, uAux: { value: aux }, uMode: { value: 0 } }, side: THREE.DoubleSide });
  const protos = Array.from({ length: 4 }, (_, i) => buildLeafProto(sp, 1000 + i * 7, { rows: 3 }));
  const cells = protos.map(leafProtoBounds);
  const prevT = renderer.getRenderTarget();
  const prevC = renderer.getClearColor(new THREE.Color());
  const prevA = renderer.getClearAlpha();
  const prevAuto = renderer.autoClear;
  renderer.autoClear = false;
  const leaf = new THREE.Color(sp.leaf.upper);
  for (const [mode, target] of [[0, tA], [1, tN]] as [number, THREE.WebGLRenderTarget][]) {
    mat.uniforms.uMode.value = mode;
    renderer.setRenderTarget(target);
    renderer.setClearColor(mode === 0 ? leaf : new THREE.Color(0.5, 0.5, 1), 0);
    renderer.clear();
    protos.forEach((g, p) => {
      const b = cells[p];
      const im = new THREE.InstancedMesh(g, mat, 1);
      im.setMatrixAt(0, new THREE.Matrix4());
      im.frustumCulled = false;
      const scene = new THREE.Scene();
      scene.add(im);
      // looking down -y with +z up the image: image right is -x, so u runs along -x, v along +z
      const cx = (b.x0 + b.x1) / 2, cz = (b.z0 + b.z1) / 2;
      const hw = (b.x1 - b.x0) / 2, hh = (b.z1 - b.z0) / 2;
      const cam = new THREE.OrthographicCamera(-hw, hw, hh, -hh, 0.01, 2);
      cam.position.set(cx, 1, cz);
      cam.up.set(0, 0, 1);
      cam.lookAt(cx, 0, cz);
      cam.updateMatrixWorld();
      const i = p % cols, j = Math.floor(p / cols);
      // the cell through the target's own viewport (renderer.setViewport() scales by the pixel ratio)
      target.viewport.set(i * cell, j * cell, cell, cell);
      target.scissor.set(i * cell, j * cell, cell, cell);
      target.scissorTest = true;
      renderer.setRenderTarget(target);
      renderer.clearDepth();
      renderer.render(scene, cam);
      im.dispose();
    });
  }
  for (const t of [tA, tN]) {
    t.viewport.set(0, 0, px, px);
    t.scissor.set(0, 0, px, px);
    t.scissorTest = false;
  }
  renderer.setRenderTarget(prevT);
  renderer.setClearColor(prevC, prevA);
  renderer.autoClear = prevAuto;
  mat.dispose();
  protos.forEach((g) => g.dispose());
  return { albedo: tA.texture, normal: tN.texture, cells, cols, rows, targets: [tA, tN] };
}

/**
 * The card for one leaf prototype, in the leaf's frame (instanced exactly like the modelled leaf):
 * two triangles at the leaf's mean droop (a compound leaf sags 2-3 cm over its length: not worth a
 * fold). windB carries the flutter phase and the distance along the leaf, as on the modelled leaf.
 */
export function leafCardProto(cell: LeafCardAtlas['cells'][number], p: number, cols = 2, rows = 2) {
  const pos: number[] = [], nor: number[] = [], uv: number[] = [], wb: number[] = [];
  const i = p % cols, j = Math.floor(p / cols);
  const inset = 0.5 / 512;
  for (let k = 0; k < 2; k++) {
    const t = k;
    const z = cell.z0 + (cell.z1 - cell.z0) * t;
    const y = k ? (cell.y[1] + cell.y[2]) / 2 : (cell.y[0] + cell.y[1]) / 2;
    for (const s of [0, 1]) {
      const x = s ? cell.x0 : cell.x1; // u runs along -x
      pos.push(x, y, z);
      // shading normal: up, bent a little across the blade so the card does not shade flat
      const nx = (s ? -1 : 1) * 0.25, nz = (k - 0.5) * -0.2;
      const l = Math.hypot(nx, 1, nz);
      nor.push(nx / l, 1 / l, nz / l);
      uv.push((i + inset + s * (1 - 2 * inset)) / cols, (j + inset + t * (1 - 2 * inset)) / rows);
      wb.push(s * 3.1 + k * 1.3, Math.max(0, z), 0, 0);
    }
  }
  // front face toward +y (the upper side): counter-clockwise seen from above
  const idx = [0, 1, 2, 1, 3, 2];
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setAttribute('windB', new THREE.Float32BufferAttribute(wb, 4));
  g.setIndex(idx);
  g.computeBoundingSphere();
  return g;
}

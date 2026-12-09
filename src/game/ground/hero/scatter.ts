// Hero ground: what lies on the floor. Fallen leaves (more under the trees, swept by traffic and feet
// into the channel and against kerbs and facades), and litter at a believable level for a street that
// is swept every morning: cigarette ends by the drains, a bottle cap, a receipt, a straw. Instanced,
// one draw call each, a 256 px canvas atlas (leaf shapes, a receipt) drawn here.
import * as THREE from 'three';
import type { Layout } from './layout';
import { rng, type Section } from './stretch';
import type { HeroTier } from './textures';

let atlas: THREE.CanvasTexture | null = null;
function leafAtlas() {
  if (atlas) return atlas;
  const S = 256;
  const c = document.createElement('canvas');
  c.width = c.height = S;
  const g = c.getContext('2d')!;
  g.clearRect(0, 0, S, S);
  // four leaves (2 x 2 cells of 128): an elliptic leaf with midrib and veins, shades from green to dead brown
  const cols = [['#6f7a2c', '#4f5a1c'], ['#a8812e', '#7c5a1c'], ['#7a4a22', '#553014'], ['#5c4a30', '#3e3020']];
  cols.forEach(([fill, vein], i) => {
    const x0 = (i % 2) * 128, y0 = Math.floor(i / 2) * 128;
    g.save();
    g.translate(x0 + 64, y0 + 64);
    g.beginPath();
    g.moveTo(0, -58);
    g.bezierCurveTo(34, -40, 30, 30, 0, 58);
    g.bezierCurveTo(-30, 30, -34, -40, 0, -58);
    g.fillStyle = fill;
    g.fill();
    // mottling and a ragged bite
    for (let k = 0; k < 60; k++) {
      g.fillStyle = `rgba(${k % 2 ? 40 : 200},${k % 2 ? 30 : 160},${k % 3 ? 20 : 60},0.12)`;
      g.beginPath();
      g.arc((Math.sin(k * 7.1) * 22), (Math.cos(k * 3.3) * 46), 2 + (k % 5), 0, 6.283);
      g.fill();
    }
    g.strokeStyle = vein;
    g.lineWidth = 2.2;
    g.beginPath();
    g.moveTo(0, -56);
    g.lineTo(0, 62);
    g.stroke();
    g.lineWidth = 1;
    for (let k = -4; k <= 4; k++) {
      g.beginPath();
      g.moveTo(0, k * 11);
      g.lineTo(20, k * 11 - 12);
      g.moveTo(0, k * 11);
      g.lineTo(-20, k * 11 - 12);
      g.stroke();
    }
    if (i === 2) {
      g.globalCompositeOperation = 'destination-out';
      g.beginPath();
      g.arc(26, 10, 14, 0, 6.283);
      g.fill();
      g.globalCompositeOperation = 'source-over';
    }
    g.restore();
  });
  atlas = new THREE.CanvasTexture(c);
  atlas.colorSpace = THREE.SRGBColorSpace;
  atlas.generateMipmaps = true;
  return atlas;
}

/** a leaf: 4 x 3 quads bent into a curled, slightly cupped blade, 1 unit long */
function leafGeometry() {
  const g = new THREE.PlaneGeometry(0.5, 1, 3, 4);
  const p = g.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i);
    // lie flat (y -> z), cup across, curl at the tip
    p.setXYZ(i, x, 0.06 * (x * x * 8) + 0.08 * Math.max(0, y - 0.1) * Math.max(0, y - 0.1) * 4, y);
  }
  g.computeVertexNormals();
  return g;
}

export function buildScatter(sec: Section, L: Layout, group: THREE.Group, tier: HeroTier, seed: number) {
  const d = sec.d;
  const r = rng(seed * 101 + 7);
  const road = d.kind === 'road';
  const at = (s: number, c: number) => {
    // grime field (L2.b) says where things collect; read it back from the CPU copy
    const x = Math.floor((s - L.s0) / 0.025), y = Math.floor((c - L.c0) / 0.025);
    const data = L.l2.image.data as Uint8Array;
    if (x < 0 || y < 0 || x >= L.W || y >= L.H) return 0;
    return data[(y * L.W + x) * 4 + 2] / 255;
  };
  const leaves: { s: number; c: number; a: number; sc: number; k: number; tilt: number }[] = [];
  const nLeaves = tier === 'low' ? 60 : tier === 'medium' ? 160 : 320;
  let tries = 0;
  while (leaves.length < nLeaves && tries++ < nLeaves * 40) {
    const s = d.s0 + r() * (d.s1 - d.s0);
    const c = sec.box.c0 + r() * (sec.box.c1 - sec.box.c0);
    let p = 0.03 + at(s, c) * 1.2;
    for (const t of d.trees) p += 1.4 * Math.exp(-((s - t[0]) ** 2 + (c - t[1]) ** 2) / 18);
    // lane centres are swept clean by traffic
    if (road && sec.onRoad(s, c) && at(s, c) < 0.2) p *= 0.15;
    if (r() > p) continue;
    // clumps: a few leaves around each accepted spot
    const n = 1 + Math.floor(r() * (p > 0.6 ? 4 : 2));
    for (let k = 0; k < n; k++) leaves.push({ s: s + (r() - 0.5) * 0.25, c: c + (r() - 0.5) * 0.2, a: r() * 6.283, sc: 0.06 + r() * 0.07, k: Math.floor(r() * 4), tilt: (r() - 0.5) * 0.25 });
  }
  const mat = new THREE.MeshStandardMaterial({ map: leafAtlas(), alphaTest: 0.5, side: THREE.DoubleSide, roughness: 0.75 });
  mat.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec2 hgCell;')
      .replace('#include <uv_vertex>', '#include <uv_vertex>\n#ifdef USE_MAP\nvMapUv = uv * 0.5 + hgCell * 0.5;\n#endif');
  };
  mat.customProgramCacheKey = () => 'heroLeaf';
  const lg = leafGeometry();
  const cells = new Float32Array(leaves.length * 2);
  const im = new THREE.InstancedMesh(lg, mat, leaves.length);
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler();
  leaves.forEach((lf, i) => {
    e.set(lf.tilt, lf.a, lf.tilt * 0.5);
    q.setFromEuler(e);
    m4.compose(new THREE.Vector3(lf.s, L.height(lf.s, lf.c) + (road && !sec.onRoad(lf.s, lf.c) ? 0.004 : 0.004), lf.c), q, new THREE.Vector3(lf.sc, lf.sc, lf.sc));
    // the footway sits at its own level: the layout height is the carriageway's; lift by the step
    if (road && !sec.onRoad(lf.s, lf.c)) m4.elements[13] = 0.15 + 0.005;
    im.setMatrixAt(i, m4);
    cells[i * 2] = lf.k % 2;
    cells[i * 2 + 1] = Math.floor(lf.k / 2);
  });
  lg.setAttribute('hgCell', new THREE.InstancedBufferAttribute(cells, 2));
  im.name = 'heroLeaves';
  im.receiveShadow = true;
  im.castShadow = false;
  group.add(im);

  // litter: cigarette ends (most, by gratings and kerbs), caps, a receipt or two, a straw
  const litter: THREE.Mesh[] = [];
  const geoButt = new THREE.CylinderGeometry(0.0038, 0.0038, 0.024, 8, 1);
  geoButt.rotateZ(Math.PI / 2);
  const geoCap = new THREE.CylinderGeometry(0.0145, 0.0145, 0.006, 16, 1);
  const geoPaper = new THREE.PlaneGeometry(0.06, 0.15, 3, 6);
  {
    const p = geoPaper.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < p.count; i++) p.setXYZ(i, p.getX(i), 0.004 * Math.sin(p.getY(i) * 60) + 0.003 * Math.sin(p.getX(i) * 90), p.getY(i));
    geoPaper.computeVertexNormals();
  }
  const geoStraw = new THREE.CylinderGeometry(0.003, 0.003, 0.19, 6, 1);
  geoStraw.rotateZ(Math.PI / 2);
  const kinds = [
    { g: geoButt, mat: new THREE.MeshStandardMaterial({ color: '#d8cfb8', roughness: 0.9 }), n: road ? 14 : 22, y: 0.0038 },
    { g: geoButt, mat: new THREE.MeshStandardMaterial({ color: '#b8743a', roughness: 0.85 }), n: road ? 5 : 7, y: 0.0038 },
    { g: geoCap, mat: new THREE.MeshStandardMaterial({ color: '#8e9296', metalness: 0.8, roughness: 0.4 }), n: 3, y: 0.003 },
    { g: geoPaper, mat: new THREE.MeshStandardMaterial({ color: '#d9d6cc', roughness: 0.95, side: THREE.DoubleSide }), n: road ? 2 : 3, y: 0.004 },
    { g: geoStraw, mat: new THREE.MeshStandardMaterial({ color: '#c23a2e', roughness: 0.5 }), n: 1, y: 0.003 },
  ];
  const drains = L.covers.filter((c) => c.kind === 'grating' || c.kind === 'gully');
  let nLitter = 0;
  for (const k of kinds) {
    const imL = new THREE.InstancedMesh(k.g, k.mat, k.n);
    for (let i = 0; i < k.n; i++) {
      let s: number, c: number;
      if (drains.length && r() < 0.55) {
        const dr = drains[Math.floor(r() * drains.length)];
        s = dr.s + (r() - 0.5) * (dr.l + 0.6);
        c = dr.c + (r() - 0.5) * (dr.w + 0.5);
      } else {
        s = d.s0 + r() * (d.s1 - d.s0);
        const e = r() < 0.5 ? sec.edgeL(s) - 0.15 - r() * 0.5 : sec.edgeR(s) + 0.15 + r() * 0.5;
        c = e;
      }
      e.set(0, r() * 6.283, 0);
      q.setFromEuler(e);
      let y = L.height(s, c);
      if (road && !sec.onRoad(s, c)) y = 0.15;
      m4.compose(new THREE.Vector3(s, y + k.y, c), q, new THREE.Vector3(1, 1, 1));
      imL.setMatrixAt(i, m4);
      nLitter++;
    }
    imL.name = 'heroLitter';
    imL.receiveShadow = true;
    imL.castShadow = k.g === geoPaper;
    group.add(imL);
    litter.push(imL);
  }
  const tris = leaves.length * 24 + nLitter * 20;
  return { leaves: leaves.length, litter: nLitter, tris };
}

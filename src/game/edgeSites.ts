import * as THREE from 'three';
import { textureLoader } from './ktx';
import { weatherGrass } from './roadSurface';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { buildStreetTree, leafCardMaterial, shrubClump } from './foliage';
import { surveyCovers } from './surveyTrees';
import { chainLinkTexture } from './pearlsHill';

// Two sites on the edge of the play area whose photogrammetry stood at eye level as melted shards:
//  - Duxton Plain Park courts (Craig Rd): a fenced basketball court and futsal pitch on a green
//    acrylic deck, floodlights, a grass verge with shade trees (Street View V096).
//  - Chinatown MRT Exit E (Upper Cross St plaza): a long, low steel-and-glass entrance pavilion with
//    a flat grey roof and a lit escalator mouth (V088).
// Footprints are the OSM outlines (leisure=pitch, railway station building).

type Ring = [number, number][];

const BASKETBALL: Ring = [[240.1, -379.3], [254.3, -403.6], [240.4, -411.8], [226.2, -387.5]];
const FUTSAL: Ring = [[253.4, -369.9], [263.9, -387.6], [251.7, -394.8], [241.2, -377.1]];
// Duxton Plain Park (the linear park on the old railway reserve), OSM leisure=park
const DUXTON_PLAIN: Ring = [
  [340.9, -282.5], [354.2, -292.7], [310.4, -359.1], [261.8, -447.9], [288.0, -465.4], [257.7, -486.5], [236.9, -464.5],
  [249.8, -453.9], [249.3, -433.2], [239.7, -420.9], [270.0, -383.2], [275.7, -385.7],
];
function pip(P: Ring, x: number, z: number) {
  let c = false;
  for (let i = 0, j = P.length - 1; i < P.length; j = i++) {
    const [xi, zi] = P[i], [xj, zj] = P[j];
    if (zi > z !== zj > z && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) c = !c;
  }
  return c;
}
const EXIT_E: Ring = [[31.6, 444.5], [4.8, 474.9], [-0.7, 470.1], [12.6, 454.9], [26.0, 439.6]];

function hull(pts: Ring): Ring {
  const p = pts.slice().sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const cr = (o: number[], a: number[], b: number[]) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const lo: Ring = [], up: Ring = [];
  for (const q of p) { while (lo.length >= 2 && cr(lo[lo.length - 2], lo[lo.length - 1], q) <= 0) lo.pop(); lo.push(q); }
  for (const q of p.slice().reverse()) { while (up.length >= 2 && cr(up[up.length - 2], up[up.length - 1], q) <= 0) up.pop(); up.push(q); }
  return lo.slice(0, -1).concat(up.slice(0, -1));
}

/** convex ring pushed out by d metres (corners pushed along the bisector) */
function grow(r: Ring, d: number): Ring {
  let cx = 0, cz = 0;
  for (const [x, z] of r) { cx += x; cz += z; }
  cx /= r.length; cz /= r.length;
  return r.map(([x, z]) => {
    const L = Math.hypot(x - cx, z - cz) || 1;
    return [x + ((x - cx) / L) * d * 1.3, z + ((z - cz) / L) * d * 1.3] as [number, number];
  });
}

function flatPoly(r: Ring, y: number): THREE.BufferGeometry {
  const tris = THREE.ShapeUtils.triangulateShape(r.map(([x, z]) => new THREE.Vector2(x, z)), []);
  const pos: number[] = [], uv: number[] = [];
  for (const t of tris) {
    // keep faces pointing up whatever the winding
    const [a, b, c] = t.map((i) => r[i]);
    const up = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]) < 0;
    for (const p of up ? [a, b, c] : [a, c, b]) { pos.push(p[0], y, p[1]); uv.push(p[0] / 3, p[1] / 3); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.computeVertexNormals();
  return g;
}

function courtTexture(kind: 'basketball' | 'futsal'): THREE.Texture {
  const c = document.createElement('canvas');
  c.width = 1024; c.height = 576;
  const g = c.getContext('2d')!;
  // weathered acrylic: blue playing area on a green run-off
  g.fillStyle = '#4f7f62';
  g.fillRect(0, 0, 1024, 576);
  g.fillStyle = kind === 'basketball' ? '#3f6fa6' : '#4677ad';
  g.fillRect(40, 40, 944, 496);
  for (let i = 0; i < 2600; i++) {
    g.fillStyle = `rgba(255,255,255,${Math.random() * 0.05})`;
    g.fillRect(Math.random() * 1024, Math.random() * 576, 3 + Math.random() * 10, 2);
  }
  g.strokeStyle = 'rgba(240,240,236,0.92)';
  g.lineWidth = 5;
  g.strokeRect(40, 40, 944, 496);
  g.beginPath(); g.moveTo(512, 40); g.lineTo(512, 536); g.stroke();
  g.beginPath(); g.arc(512, 288, 62, 0, Math.PI * 2); g.stroke();
  if (kind === 'basketball') {
    for (const s of [0, 1]) {
      const x0 = s ? 984 : 40, dir = s ? -1 : 1;
      g.fillStyle = 'rgba(176,62,52,0.85)';
      g.fillRect(Math.min(x0, x0 + dir * 196), 210, 196, 156); // key
      g.strokeRect(Math.min(x0, x0 + dir * 196), 210, 196, 156);
      g.beginPath(); g.arc(x0 + dir * 196, 288, 62, -Math.PI / 2, Math.PI / 2, s === 1); g.stroke();
      g.beginPath(); g.arc(x0 + dir * 50, 288, 225, -Math.PI / 2, Math.PI / 2, s === 1); g.stroke();
    }
  } else {
    for (const s of [0, 1]) {
      const x0 = s ? 984 : 40, dir = s ? -1 : 1;
      g.beginPath(); g.arc(x0, 288, 150, -Math.PI / 2, Math.PI / 2, s === 1); g.stroke();
      g.fillStyle = 'rgba(240,240,236,0.92)';
      g.fillRect(x0 + dir * 140 - 4, 284, 8, 8);
    }
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

/** textured quad over a 4-corner court outline, u along p0->p1 */
function courtQuad(r: Ring, y: number, mat: THREE.Material): THREE.Mesh {
  const g = new THREE.BufferGeometry();
  const P = r.map(([x, z]) => [x, y, z]);
  const pos = [...P[0], ...P[1], ...P[2], ...P[0], ...P[2], ...P[3]];
  const uv = [0, 1, 1, 1, 1, 0, 0, 1, 1, 0, 0, 0];
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.computeVertexNormals();
  if (g.attributes.normal.getY(0) < 0) {
    g.setAttribute('position', new THREE.Float32BufferAttribute([...P[0], ...P[2], ...P[1], ...P[0], ...P[3], ...P[2]], 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute([0, 1, 1, 0, 1, 1, 0, 1, 0, 0, 1, 0], 2));
    g.computeVertexNormals();
  }
  const m = new THREE.Mesh(g, mat);
  m.receiveShadow = true;
  return m;
}

function fence(ring: Ring, y0: number, h: number, gapEdge = -1): THREE.Object3D {
  const grp = new THREE.Group();
  const posts: THREE.BufferGeometry[] = [];
  const fp: number[] = [], fu: number[] = [];
  let s = 0;
  for (let i = 0; i < ring.length; i++) {
    const [ax, az] = ring[i], [bx, bz] = ring[(i + 1) % ring.length];
    const L = Math.hypot(bx - ax, bz - az);
    const n = Math.max(1, Math.round(L / 3));
    for (let k = 0; k < n; k++) {
      const x = ax + ((bx - ax) * k) / n, z = az + ((bz - az) * k) / n;
      const p = new THREE.CylinderGeometry(0.045, 0.045, h, 6);
      p.translate(x, y0 + h / 2, z);
      posts.push(p);
    }
    for (const yy of [y0 + 1.2, y0 + h]) {
      const rail = new THREE.CylinderGeometry(0.03, 0.03, L, 5);
      rail.rotateZ(Math.PI / 2);
      rail.rotateY(-Math.atan2(bz - az, bx - ax));
      rail.translate((ax + bx) / 2, yy, (az + bz) / 2);
      posts.push(rail);
    }
    // mesh panels (a 3 m gate opening in the middle of gapEdge)
    const spans: [number, number][] = i === gapEdge ? [[0, L / 2 - 1.5], [L / 2 + 1.5, L]] : [[0, L]];
    for (const [t0, t1] of spans) {
      const x0 = ax + ((bx - ax) * t0) / L, z0 = az + ((bz - az) * t0) / L, x1 = ax + ((bx - ax) * t1) / L, z1 = az + ((bz - az) * t1) / L;
      fp.push(x0, y0, z0, x1, y0, z1, x1, y0 + h, z1, x0, y0, z0, x1, y0 + h, z1, x0, y0 + h, z0);
      const u0 = (s + t0) / 0.6, u1 = (s + t1) / 0.6, v = h / 0.6;
      fu.push(u0, 0, u1, 0, u1, v, u0, 0, u1, v, u0, v);
    }
    s += L;
  }
  const steel = new THREE.MeshStandardMaterial({ color: '#a3a8a6', metalness: 0.6, roughness: 0.45 });
  grp.add(new THREE.Mesh(mergeGeometries(posts.map((p) => p.toNonIndexed())), steel));
  const mg = new THREE.BufferGeometry();
  mg.setAttribute('position', new THREE.Float32BufferAttribute(fp, 3));
  mg.setAttribute('uv', new THREE.Float32BufferAttribute(fu, 2));
  mg.computeVertexNormals();
  grp.add(new THREE.Mesh(mg, new THREE.MeshStandardMaterial({ map: chainLinkTexture(), alphaTest: 0.35, side: THREE.DoubleSide, metalness: 0.4, roughness: 0.6, color: '#c8ccc8' })));
  return grp;
}

export interface EdgeSites {
  /** rings whose tiles are cut at every height (procedural replacement stands there) */
  clip: Ring[];
  /** collision outlines */
  collide: Ring[];
}

export function buildEdgeSites(scene: THREE.Scene, barkMat: THREE.Material): EdgeSites {
  const root = new THREE.Group();
  root.name = 'edge-sites';
  const clip: Ring[] = [], collide: Ring[] = [];

  // ---------------------------------------------------------------- Duxton Plain Park courts
  {
    const enclosure = hull([...BASKETBALL, ...FUTSAL]);
    const deck = grow(enclosure, 1.2);
    const verge = grow(enclosure, 7);
    const grassMat = new THREE.MeshStandardMaterial({ color: '#8fa86f', roughness: 1 });
    const tl = textureLoader;
    const gt = tl.load('/textures/pbr/civ_grass_diff.jpg');
    gt.wrapS = gt.wrapT = THREE.RepeatWrapping;
    gt.colorSpace = THREE.SRGBColorSpace;
    grassMat.map = gt;
    weatherGrass(grassMat);
    const grass = new THREE.Mesh(mergeGeometries([flatPoly(verge, 0.14), flatPoly(DUXTON_PLAIN, 0.135)]), grassMat);
    grass.receiveShadow = true;
    root.add(grass);
    const deckMat = new THREE.MeshStandardMaterial({ color: '#4f7f62', roughness: 0.8 });
    const dm = new THREE.Mesh(flatPoly(deck, 0.17), deckMat);
    dm.receiveShadow = true;
    root.add(dm);
    // a low concrete kerb under the fence line
    {
      const kp: number[] = [];
      for (let i = 0; i < deck.length; i++) {
        const [ax, az] = deck[i], [bx, bz] = deck[(i + 1) % deck.length];
        kp.push(ax, 0.12, az, bx, 0.12, bz, bx, 0.45, bz, ax, 0.12, az, bx, 0.45, bz, ax, 0.45, az);
      }
      const kg = new THREE.BufferGeometry();
      kg.setAttribute('position', new THREE.Float32BufferAttribute(kp, 3));
      kg.computeVertexNormals();
      root.add(new THREE.Mesh(kg, new THREE.MeshStandardMaterial({ color: '#b9b8b1', roughness: 0.9, side: THREE.DoubleSide })));
    }
    root.add(courtQuad(BASKETBALL, 0.19, new THREE.MeshStandardMaterial({ map: courtTexture('basketball'), roughness: 0.75 })));
    root.add(courtQuad(FUTSAL, 0.2, new THREE.MeshStandardMaterial({ map: courtTexture('futsal'), roughness: 0.75 })));
    root.add(fence(deck, 0.45, 4.2, 0));
    // basketball hoops on the short ends, futsal goals
    const metal = new THREE.MeshStandardMaterial({ color: '#5d6466', metalness: 0.5, roughness: 0.5 });
    const parts: THREE.BufferGeometry[] = [];
    const along = (r: Ring, t: number, s: number, o: number) => {
      // point at fraction t along the long axis (p0->p1 short side midpoints), s across, o metres inward
      const m0 = [(r[0][0] + r[3][0]) / 2, (r[0][1] + r[3][1]) / 2], m1 = [(r[1][0] + r[2][0]) / 2, (r[1][1] + r[2][1]) / 2];
      const dx = m1[0] - m0[0], dz = m1[1] - m0[1], L = Math.hypot(dx, dz);
      const ux = dx / L, uz = dz / L;
      const d = t === 0 ? o : L - o;
      return [m0[0] + ux * d - uz * s, m0[1] + uz * d + ux * s, Math.atan2(dz, dx)];
    };
    for (const t of [0, 1]) {
      const [px, pz, ang] = along(BASKETBALL, t, 0, -0.6);
      const pole = new THREE.CylinderGeometry(0.09, 0.11, 3.4, 8);
      pole.translate(px, 0.2 + 1.7, pz);
      parts.push(pole);
      const [bx, bz] = along(BASKETBALL, t, 0, 0.6);
      const arm = new THREE.BoxGeometry(1.4, 0.1, 0.1);
      arm.rotateY(-ang);
      arm.translate((px + bx) / 2, 3.45, (pz + bz) / 2);
      parts.push(arm);
      const board = new THREE.BoxGeometry(0.05, 1.05, 1.8);
      board.rotateY(-ang);
      board.translate(bx, 3.55, bz);
      parts.push(board);
      const [rx, rz] = along(BASKETBALL, t, 0, 0.85);
      const rim = new THREE.TorusGeometry(0.23, 0.02, 4, 16);
      rim.rotateX(Math.PI / 2);
      rim.translate(rx, 3.05, rz);
      parts.push(rim);
      // futsal goal frame
      const [gx, gz, ga] = along(FUTSAL, t, 0, 1.6);
      for (const sgn of [-1, 1]) {
        const ux = Math.cos(ga), uz = Math.sin(ga);
        const p = new THREE.CylinderGeometry(0.05, 0.05, 2, 6);
        p.translate(gx - uz * sgn * 1.5, 0.2 + 1, gz + ux * sgn * 1.5);
        parts.push(p);
      }
      const bar = new THREE.BoxGeometry(0.08, 0.08, 3.0);
      bar.rotateY(-ga);
      bar.translate(gx, 2.2, gz);
      parts.push(bar);
    }
    // floodlight masts at the enclosure corners
    for (let i = 0; i < deck.length; i += Math.max(1, Math.floor(deck.length / 4))) {
      const [x, z] = deck[i];
      const m = new THREE.CylinderGeometry(0.1, 0.14, 9, 8);
      m.translate(x, 4.5 + 0.45, z);
      parts.push(m);
      const head = new THREE.BoxGeometry(0.9, 0.35, 0.5);
      head.translate(x, 9.4, z);
      parts.push(head);
    }
    const pm = new THREE.Mesh(mergeGeometries(parts.map((p) => p.toNonIndexed())), metal);
    pm.castShadow = true;
    root.add(pm);

    // shade trees and shrubs on the verge
    // (the verge round the courts, then the park itself, which the street clip used to shred)
    const ring = grow(enclosure, 4.2);
    const trees: [number, number, number][] = [];
    for (let i = 0; i < ring.length; i++) {
      const [ax, az] = ring[i], [bx, bz] = ring[(i + 1) % ring.length];
      const L = Math.hypot(bx - ax, bz - az);
      for (let d = 5; d < L - 3; d += 11) trees.push([ax + ((bx - ax) * d) / L, az + ((bz - az) * d) / L, i * 7 + d]);
    }
    const inCourts = grow(enclosure, 5);
    for (let z = -490; z < -280; z += 12)
      for (let x = 230; x < 360; x += 12) {
        const jx = x + (Math.sin(x * 12.9 + z * 4.1) * 0.5) * 7, jz = z + (Math.sin(x * 3.7 + z * 9.3) * 0.5) * 7;
        if (!pip(DUXTON_PLAIN, jx, jz) || pip(inCourts, jx, jz)) continue;
        if (Math.hypot(jx, jz) > 560) continue; // beyond that the tiles stay (out of reach of the clip)
        trees.push([jx, jz, jx * 3.1 + jz]);
      }
    // inside the NParks survey window the park's real trees are planted from the inventory instead
    trees.splice(0, trees.length, ...trees.filter(([x, z]) => !surveyCovers(x, z)));
    const variants = trees.length ? [buildStreetTree(13, 'angsana'), buildStreetTree(37, 'rain')] : [];
    const leafMat = leafCardMaterial('/textures/foliage/raintree_atlas.png', '#b8c8a4');
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0);
    variants.forEach((vg, v) => {
      const list = trees.filter((_, k) => k % 2 === v);
      if (!list.length) return;
      for (const [geo, mat] of [[vg.bark, barkMat], [vg.leaves, leafMat]] as [THREE.BufferGeometry, THREE.Material][]) {
        const im = new THREE.InstancedMesh(geo, mat, list.length);
        list.forEach(([x, z, sd], k) => {
          const s = 0.8 + ((sd * 0.37) % 0.3);
          q.setFromAxisAngle(up, sd);
          im.setMatrixAt(k, m4.compose(new THREE.Vector3(x, 0.14, z), q, new THREE.Vector3(s, s, s)));
        });
        im.castShadow = true;
        im.computeBoundingSphere();
        root.add(im);
      }
    });
    const shrubs: THREE.BufferGeometry[] = [];
    trees.forEach(([x, z, sd], k) => { if (k % 3 === 1) shrubs.push(shrubClump(x + 1.5, 0.14, z - 1, 1.1, 1.2, sd, false)); });
    if (shrubs.length) root.add(new THREE.Mesh(mergeGeometries(shrubs), leafCardMaterial('/textures/foliage/shrub_atlas.png')));

    clip.push(grow(enclosure, 9));
    clip.push(DUXTON_PLAIN);
    collide.push(deck);
  }

  // ---------------------------------------------------------------- Chinatown MRT Exit E
  {
    const r = EXIT_E;
    const H = 4.4;
    const steel = new THREE.MeshStandardMaterial({ color: '#7d8488', metalness: 0.55, roughness: 0.45 });
    const roofMat = new THREE.MeshStandardMaterial({ color: '#b4b8ba', metalness: 0.3, roughness: 0.55, side: THREE.DoubleSide });
    const glassMat = new THREE.MeshStandardMaterial({ color: '#7d969f', metalness: 0.2, roughness: 0.08, transparent: true, opacity: 0.38, side: THREE.DoubleSide, depthWrite: false });
    const roofRing = grow(r, 1.0);
    const roof = flatPoly(roofRing, H);
    const roofTop = flatPoly(roofRing, H + 0.55);
    const rp = new THREE.Mesh(mergeGeometries([roof, roofTop]), roofMat);
    rp.castShadow = true;
    root.add(rp);
    // fascia band round the roof
    const fp: number[] = [];
    for (let i = 0; i < roofRing.length; i++) {
      const [ax, az] = roofRing[i], [bx, bz] = roofRing[(i + 1) % roofRing.length];
      fp.push(ax, H, az, bx, H, bz, bx, H + 0.55, bz, ax, H, az, bx, H + 0.55, bz, ax, H + 0.55, az);
    }
    const fg = new THREE.BufferGeometry();
    fg.setAttribute('position', new THREE.Float32BufferAttribute(fp, 3));
    fg.computeVertexNormals();
    root.add(new THREE.Mesh(fg, roofMat));
    // glass walls on the long sides, open at the north-east end (escalator mouth), columns every 4 m
    const gp: number[] = [];
    const cols: THREE.BufferGeometry[] = [];
    for (let i = 0; i < r.length; i++) {
      const [ax, az] = r[i], [bx, bz] = r[(i + 1) % r.length];
      const L = Math.hypot(bx - ax, bz - az);
      const n = Math.max(1, Math.round(L / 4));
      for (let k = 0; k <= n; k++) {
        const c = new THREE.BoxGeometry(0.22, H, 0.22);
        c.translate(ax + ((bx - ax) * k) / n, H / 2, az + ((bz - az) * k) / n);
        cols.push(c);
      }
      if (i === 1) continue; // the short north end: open mouth
      gp.push(ax, 0.12, az, bx, 0.12, bz, bx, H, bz, ax, 0.12, az, bx, H, bz, ax, H, az);
    }
    root.add(new THREE.Mesh(mergeGeometries(cols.map((c) => c.toNonIndexed())), steel));
    const gg = new THREE.BufferGeometry();
    gg.setAttribute('position', new THREE.Float32BufferAttribute(gp, 3));
    gg.computeVertexNormals();
    const gm = new THREE.Mesh(gg, glassMat);
    gm.renderOrder = 2;
    root.add(gm);
    // lit interior floor and the escalator well inside
    const floor = new THREE.Mesh(flatPoly(r, 0.15), new THREE.MeshStandardMaterial({ color: '#c9c6bd', roughness: 0.5, emissive: '#3a3528', emissiveIntensity: 0.4 }));
    root.add(floor);
    const lightStrip = new THREE.Mesh(flatPoly(grow(r, -1.2), H - 0.05), new THREE.MeshStandardMaterial({ color: '#f4f1e6', emissive: '#fff4dc', emissiveIntensity: 0.9, side: THREE.DoubleSide }));
    root.add(lightStrip);
    clip.push(grow(r, 3.5));
    collide.push(r);
  }

  scene.add(root);
  return { clip, collide };
}

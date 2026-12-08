import * as THREE from 'three';
import { PINNACLE_BRIDGE_STOREYS, PINNACLE_H } from './skylineFixes';

// The skyline without Google's 3D Tiles: plain massing for every building the procedural town does not
// rebuild (the towers over 45 m round the play area, and everything past its 450 m edge), at the
// heights in the building list after skylineFixes.ts. Background buildings, so each is one extruded
// footprint with a facade texture of the right rhythm and colour for its type: HDB slabs (2.8 m
// storeys, window bands), The Pinnacle@Duxton (grey precast, sky gardens at storeys 26 and 50),
// office towers (curtain wall), mid-rise blocks and the low streets past the edge.
//
// It only shows when the tiles are off (no Maps key, or they failed to start): with tiles on, the
// photogrammetry draws these buildings. Five materials, one merged mesh each: about six draw calls
// and a few thousand triangles for the whole skyline.

type Ring = [number, number][];
export type SkyKind = 'hdb' | 'pinnacle' | 'office' | 'block' | 'low';
export interface SkylineInput {
  p: Ring;
  /** roof height (m) */
  h: number;
  /** where the massing starts (top of the procedural podium under a tower, else 0) */
  base: number;
  kind: SkyKind;
  /** HDB block label, e.g. "Blk 1A Cantonment Rd" (Pinnacle sky bridges link these in order) */
  label?: string;
}

const SPEC: Record<SkyKind, { bay: number; storey: number; bays: number; tints: string[] }> = {
  // HDB slabs: 2.8 m storeys, windows in pairs; cream, white and the pale repaint colours
  hdb: { bay: 3.0, storey: 2.8, bays: 2, tints: ['#f2efe6', '#efe6cf', '#e9ddc8', '#e4ebe4', '#f1e2d2', '#e8e8e2'] },
  // The Pinnacle@Duxton: light grey precast, deep window reveals, 3.12 m storeys (156 m / 50)
  pinnacle: { bay: 2.6, storey: PINNACLE_H / 50, bays: 2, tints: ['#e2e3df'] },
  // CBD office towers: glass curtain wall with spandrels and mullions
  office: { bay: 1.5, storey: 3.9, bays: 1, tints: ['#ffffff', '#e4edf3', '#d9e3ea', '#eef0ee'] },
  // mid-rise blocks and hotels: punched windows in render
  block: { bay: 3.4, storey: 3.4, bays: 2, tints: ['#ece8de', '#e3ddd0', '#d9d8d2', '#efe9dc', '#dcd3c2'] },
  // low streets past the edge: shophouse-scale storeys with timber windows
  low: { bay: 2.2, storey: 3.6, bays: 2, tints: ['#efe3c4', '#e8d6c0', '#dfe7de', '#e9dfd2', '#f2ece0', '#dcd2e0'] },
};

function rnd(s: number) {
  const x = Math.sin(s * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
}

function facadeTexture(kind: SkyKind): THREE.CanvasTexture {
  const sp = SPEC[kind];
  const W = 128 * sp.bays, H = 128;
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const g = c.getContext('2d')!;
  // canvas y=0 is the top of the storey
  const bw = W / sp.bays;
  if (kind === 'office') {
    const gr = g.createLinearGradient(0, 0, 0, H);
    gr.addColorStop(0, '#7f97a6');
    gr.addColorStop(1, '#5d7686');
    g.fillStyle = gr;
    g.fillRect(0, 0, W, H);
    g.fillStyle = '#46535c'; // spandrel
    g.fillRect(0, H * 0.78, W, H * 0.22);
    g.fillStyle = '#c9cfd2'; // mullions and transom
    g.fillRect(0, 0, 4, H);
    g.fillRect(0, H * 0.78, W, 3);
  } else {
    g.fillStyle = '#ffffff'; // wall: tinted per building by the vertex colour
    g.fillRect(0, 0, W, H);
    for (let k = 0; k < sp.bays; k++) {
      const x0 = k * bw;
      if (kind === 'hdb') {
        // window pair over a sill ledge; shadow line of the ledge above
        g.fillStyle = '#c9c4b8';
        g.fillRect(x0, H * 0.86, bw, H * 0.06);
        g.fillStyle = '#3c4852';
        g.fillRect(x0 + bw * 0.14, H * 0.3, bw * 0.72, H * 0.46);
        g.fillStyle = '#d8dcdc';
        g.fillRect(x0 + bw * 0.49, H * 0.3, bw * 0.03, H * 0.46);
        g.fillRect(x0 + bw * 0.14, H * 0.44, bw * 0.72, H * 0.025);
        g.fillStyle = 'rgba(0,0,0,0.10)';
        g.fillRect(x0, 0, bw, H * 0.07);
      } else if (kind === 'pinnacle') {
        g.fillStyle = '#b9bcb8'; // floor band
        g.fillRect(x0, H * 0.84, bw, H * 0.16);
        g.fillStyle = '#28333b';
        g.fillRect(x0 + bw * 0.1, H * 0.12, bw * 0.8, H * 0.66);
        g.fillStyle = '#9aa3a8';
        g.fillRect(x0 + bw * 0.495, H * 0.12, bw * 0.02, H * 0.66);
        g.fillStyle = '#cfd2ce'; // precast fin
        g.fillRect(x0, 0, bw * 0.06, H);
      } else if (kind === 'block') {
        g.fillStyle = '#d0c9bc';
        g.fillRect(x0, H * 0.82, bw, H * 0.06);
        g.fillStyle = '#44505a';
        g.fillRect(x0 + bw * 0.12, H * 0.28, bw * 0.76, H * 0.44);
        g.fillStyle = '#c8ccca';
        g.fillRect(x0 + bw * 0.12, H * 0.27, bw * 0.76, H * 0.02);
      } else {
        // low: tall timber-shuttered window per bay, cornice line
        g.fillStyle = '#c7bca8';
        g.fillRect(x0, 0, bw, H * 0.06);
        g.fillStyle = rnd(k + 3) < 0.5 ? '#4f6a58' : '#6b4a32';
        g.fillRect(x0 + bw * 0.24, H * 0.22, bw * 0.52, H * 0.6);
        g.fillStyle = '#2f3438';
        g.fillRect(x0 + bw * 0.31, H * 0.28, bw * 0.38, H * 0.5);
      }
    }
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 4;
  return t;
}

class Mass {
  pos: number[] = [];
  nor: number[] = [];
  uv: number[] = [];
  col: number[] = [];
  quad(a: number[], b: number[], c: number[], d: number[], ua: number[], ub: number[], uc: number[], ud: number[], n: number[], col: THREE.Color) {
    for (const [p, u] of [[a, ua], [b, ub], [c, uc], [a, ua], [c, uc], [d, ud]] as [number[], number[]][]) {
      this.pos.push(p[0], p[1], p[2]);
      this.nor.push(n[0], n[1], n[2]);
      this.uv.push(u[0], u[1]);
      this.col.push(col.r, col.g, col.b);
    }
  }
  tri(a: number[], b: number[], c: number[], col: THREE.Color) {
    for (const p of [a, b, c]) {
      this.pos.push(p[0], p[1], p[2]);
      this.nor.push(0, 1, 0);
      this.uv.push(p[0] / 8, p[2] / 8);
      this.col.push(col.r, col.g, col.b);
    }
  }
  geometry(): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nor, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3));
    g.computeBoundingSphere();
    return g;
  }
}

function signedArea(r: Ring) {
  let a = 0;
  for (let i = 0, j = r.length - 1; i < r.length; j = i++) a += r[j][0] * r[i][1] - r[i][0] * r[j][1];
  return a / 2;
}

/** Walls from y0 to y1 round a ring (counter-clockwise in x/z so (dz, -dx) points out), facade UVs. */
function walls(m: Mass, ring: Ring, y0: number, y1: number, kind: SkyKind, col: THREE.Color) {
  const sp = SPEC[kind];
  const uw = sp.bay * sp.bays;
  for (let i = 0; i < ring.length; i++) {
    const [ax, az] = ring[i], [bx, bz] = ring[(i + 1) % ring.length];
    const L = Math.hypot(bx - ax, bz - az);
    if (L < 0.05) continue;
    const n = [(bz - az) / L, 0, -(bx - ax) / L];
    // whole bays per wall, so a corner never cuts a window in half
    const u0 = 0, u1 = Math.max(1, Math.round(L / uw));
    const v0 = y0 / sp.storey, v1 = y1 / sp.storey;
    m.quad([ax, y0, az], [ax, y1, az], [bx, y1, bz], [bx, y0, bz], [u0, v0], [u0, v1], [u1, v1], [u1, v0], n, col);
  }
}

function cap(m: Mass, ring: Ring, y: number, col: THREE.Color) {
  const tris = THREE.ShapeUtils.triangulateShape(ring.map(([x, z]) => new THREE.Vector2(x, z)), []);
  for (const [a, b, c] of tris) {
    const A = [ring[a][0], y, ring[a][1]], B = [ring[b][0], y, ring[b][1]], C = [ring[c][0], y, ring[c][1]];
    // upward-facing winding in x/z
    const cross = (B[0] - A[0]) * (C[2] - A[2]) - (B[2] - A[2]) * (C[0] - A[0]);
    if (cross < 0) m.tri(A, B, C, col);
    else m.tri(A, C, B, col);
  }
}

function inset(ring: Ring, d: number): Ring {
  // small inward offset (counter-clockwise ring): average of the two edge normals at each vertex
  const n = ring.length;
  return ring.map((p, i) => {
    const a = ring[(i - 1 + n) % n], b = ring[(i + 1) % n];
    const l1 = Math.hypot(p[0] - a[0], p[1] - a[1]) || 1, l2 = Math.hypot(b[0] - p[0], b[1] - p[1]) || 1;
    const n1 = [(p[1] - a[1]) / l1, -(p[0] - a[0]) / l1], n2 = [(b[1] - p[1]) / l2, -(b[0] - p[0]) / l2];
    const nx = n1[0] + n2[0], nz = n1[1] + n2[1];
    const l = Math.hypot(nx, nz) || 1;
    return [p[0] - (nx / l) * d, p[1] - (nz / l) * d] as [number, number];
  });
}

let group: THREE.Group | null = null;
let wantVisible = false;

/** Show the massing skyline (tiles off) or hide it (tiles on). Safe to call before the world is built. */
export function setSkylineFallback(on: boolean) {
  wantVisible = on;
  if (group) group.visible = on;
}

export function buildSkyline(scene: THREE.Scene, list: SkylineInput[]): THREE.Group {
  const masses: Record<SkyKind | 'roof', Mass> = { hdb: new Mass(), pinnacle: new Mass(), office: new Mass(), block: new Mass(), low: new Mass(), roof: new Mass() };
  const roofCol = new THREE.Color('#8e908b');
  const pinnacleRings: { label: string; ring: Ring }[] = [];
  let k = 0;
  for (const b of list) {
    let ring = b.p.slice();
    if (ring.length > 1 && ring[0][0] === ring[ring.length - 1][0] && ring[0][1] === ring[ring.length - 1][1]) ring = ring.slice(0, -1);
    if (ring.length < 3 || b.h <= b.base + 0.5) continue;
    if (signedArea(ring) < 0) ring.reverse();
    // tower walls stand 0.4 m inside a podium's parapet
    if (b.base > 0) ring = inset(ring, 0.4);
    const sp = SPEC[b.kind];
    const tint = new THREE.Color(sp.tints[Math.floor(rnd(++k + b.p[0][0] * 0.13) * sp.tints.length)]);
    walls(masses[b.kind], ring, b.base, b.h, b.kind, tint);
    // parapet band and roof
    cap(masses.roof, ring, b.h, b.kind === 'pinnacle' ? new THREE.Color('#7f8f78') : roofCol);
    if (b.kind === 'pinnacle' && b.label) pinnacleRings.push({ label: b.label, ring });
  }
  // The Pinnacle's two sky gardens: a continuous deck through all seven blocks at storeys 26 and 50
  pinnacleRings.sort((a, b) => a.label.localeCompare(b.label));
  const deckCol = new THREE.Color('#cfd1cc');
  for (let i = 0; i + 1 < pinnacleRings.length; i++) {
    const A = pinnacleRings[i].ring, B = pinnacleRings[i + 1].ring;
    // nearest pair of vertices between the two towers
    let best = Infinity, pa = A[0], pb = B[0];
    for (const a of A) for (const b of B) { const d = Math.hypot(a[0] - b[0], a[1] - b[1]); if (d < best) { best = d; pa = a; pb = b; } }
    if (best > 40) continue;
    const ca = A.reduce((s, p) => [s[0] + p[0] / A.length, s[1] + p[1] / A.length], [0, 0]);
    const cb = B.reduce((s, p) => [s[0] + p[0] / B.length, s[1] + p[1] / B.length], [0, 0]);
    // bridge runs from 3 m inside tower A to 3 m inside tower B, along the line between the near corners
    const dx = pb[0] - pa[0], dz = pb[1] - pa[1], L = Math.hypot(dx, dz) || 1;
    const ux = dx / L, uz = dz / L, nx = -uz, nz = ux, hw = 4.5;
    const a0 = [pa[0] - ux * 3 + (ca[0] - pa[0]) * 0.15, pa[1] - uz * 3 + (ca[1] - pa[1]) * 0.15];
    const b0 = [pb[0] + ux * 3 + (cb[0] - pb[0]) * 0.15, pb[1] + uz * 3 + (cb[1] - pb[1]) * 0.15];
    const st = SPEC.pinnacle.storey;
    for (const s of PINNACLE_BRIDGE_STOREYS) {
      const y1 = Math.min(PINNACLE_H, s * st), y0 = y1 - st * 1.2;
      const q: Ring = [[a0[0] + nx * hw, a0[1] + nz * hw], [b0[0] + nx * hw, b0[1] + nz * hw], [b0[0] - nx * hw, b0[1] - nz * hw], [a0[0] - nx * hw, a0[1] - nz * hw]];
      const ring = signedArea(q) < 0 ? q.slice().reverse() : q;
      walls(masses.pinnacle, ring, y0, y1, 'pinnacle', deckCol);
      cap(masses.roof, ring, y1, new THREE.Color('#7f8f78'));
      // soffit
      const tris: Ring = ring.slice().reverse();
      cap(masses.roof, tris, y0, deckCol.clone().multiplyScalar(0.6));
    }
  }

  group = new THREE.Group();
  group.name = 'skyline-massing';
  for (const kind of Object.keys(masses) as (SkyKind | 'roof')[]) {
    const m = masses[kind];
    if (!m.pos.length) continue;
    const mat =
      kind === 'roof'
        ? new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, side: THREE.DoubleSide })
        : new THREE.MeshStandardMaterial({ map: facadeTexture(kind), vertexColors: true, roughness: kind === 'office' ? 0.35 : 0.85, metalness: kind === 'office' ? 0.25 : 0 });
    const mesh = new THREE.Mesh(m.geometry(), mat);
    mesh.name = 'skyline-' + kind;
    mesh.castShadow = false;
    mesh.receiveShadow = false;
    mesh.matrixAutoUpdate = false;
    mesh.updateMatrix();
    group.add(mesh);
  }
  group.visible = wantVisible;
  scene.add(group);
  return group;
}

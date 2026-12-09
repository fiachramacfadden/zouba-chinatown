// Geometry tools of the lower levels of detail: vertex clustering (parts whose builders have one fixed
// density are thinned here), merging by material, and the memory a geometry takes.
import * as THREE from 'three';

const triCount = (g: THREE.BufferGeometry) => (g.index ? g.index.count : g.getAttribute('position').count) / 3;
export { triCount };

/** Bytes of every attribute and the index. */
export function geometryBytes(g: THREE.BufferGeometry) {
  let n = g.index ? (g.index.array as Uint32Array).byteLength : 0;
  for (const k of Object.keys(g.attributes)) n += ((g.attributes[k] as THREE.BufferAttribute).array as Float32Array).byteLength;
  return n;
}

/**
 * Vertex clustering: every vertex snaps to the mean of the vertices in its grid cell of side `cell` (metres);
 * triangles that collapse are dropped, doubled ones kept once. Normals, colours and texture coordinates are
 * averaged per cell and facing (six directions), so the two faces of a thin plate keep their own shading
 * while sharing positions (no cracks). `shared`: cell means found over several parts (cellMeans). Small parts turn to a few facets, which is the point: use it only
 * where the part is a handful of pixels at the distance its level is shown.
 */
export function clusterGeometry(src: THREE.BufferGeometry, cell: number, shared?: CellMeans): THREE.BufferGeometry {
  if (!(cell > 0)) return src;
  const pos = src.getAttribute('position') as THREE.BufferAttribute;
  if (!src.getAttribute('normal')) src.computeVertexNormals();
  const nrm = src.getAttribute('normal') as THREE.BufferAttribute;
  const col = src.getAttribute('color') as THREE.BufferAttribute | undefined;
  const uv = src.getAttribute('uv') as THREE.BufferAttribute | undefined;
  const nv = pos.count, inv = 1 / cell;
  // cells: mean position; (cell, facing): mean normal, colour, uv
  const cellOf = new Map<string, number>(), cp: number[] = [], cn: number[] = [];
  const vertOf = new Map<number, number>(), vc: number[] = [], acc: number[] = [];
  const remap = new Uint32Array(nv);
  const W = 3 + 3 + 2 + 1;
  for (let i = 0; i < nv; i++) {
    const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
    const key = Math.floor(x * inv) + ',' + Math.floor(y * inv) + ',' + Math.floor(z * inv);
    let c = cellOf.get(key);
    const fixed = shared?.get(key);
    if (c === undefined) { c = cn.length; cellOf.set(key, c); if (fixed) { cp.push(fixed[0], fixed[1], fixed[2]); cn.push(fixed[3]); } else { cp.push(0, 0, 0); cn.push(0); } }
    if (!fixed) { cp[c * 3] += x; cp[c * 3 + 1] += y; cp[c * 3 + 2] += z; cn[c]++; }
    const nx = nrm.getX(i), ny = nrm.getY(i), nz = nrm.getZ(i), ax = Math.abs(nx), ay = Math.abs(ny), az = Math.abs(nz);
    const face = ax >= ay && ax >= az ? (nx < 0 ? 0 : 1) : ay >= az ? (ny < 0 ? 2 : 3) : nz < 0 ? 4 : 5;
    const vk = c * 6 + face;
    let v = vertOf.get(vk);
    if (v === undefined) { v = vc.length; vertOf.set(vk, v); vc.push(c); for (let k = 0; k < W; k++) acc.push(0); }
    const o = v * W;
    acc[o] += nx; acc[o + 1] += ny; acc[o + 2] += nz;
    if (col) { acc[o + 3] += col.getX(i); acc[o + 4] += col.getY(i); acc[o + 5] += col.getZ(i); } else { acc[o + 3]++; acc[o + 4]++; acc[o + 5]++; }
    if (uv) { acc[o + 6] += uv.getX(i); acc[o + 7] += uv.getY(i); }
    acc[o + 8]++;
    remap[i] = v;
  }
  const idx: number[] = [], seen = new Set<string>();
  const at = (k: number) => (src.index ? src.index.getX(k) : k);
  const nIdx = src.index ? src.index.count : nv;
  for (let k = 0; k < nIdx; k += 3) {
    const a = remap[at(k)], b = remap[at(k + 1)], c = remap[at(k + 2)];
    const ca = vc[a], cb = vc[b], cc = vc[c];
    if (ca === cb || cb === cc || ca === cc) continue;
    // one triangle per set of three cells and winding
    const lo = Math.min(a, b, c), key = lo === a ? `${a},${b},${c}` : lo === b ? `${b},${c},${a}` : `${c},${a},${b}`;
    if (seen.has(key)) continue;
    seen.add(key);
    idx.push(a, b, c);
  }
  // keep only the vertices still used
  const used = new Int32Array(vc.length).fill(-1);
  let n = 0;
  for (const i of idx) if (used[i] < 0) used[i] = n++;
  const P = new Float32Array(n * 3), N = new Float32Array(n * 3), C = new Float32Array(n * 3), U = uv ? new Float32Array(n * 2) : null;
  for (let v = 0; v < vc.length; v++) {
    const j = used[v];
    if (j < 0) continue;
    const c = vc[v], o = v * W, k = acc[o + 8];
    P[j * 3] = cp[c * 3] / cn[c]; P[j * 3 + 1] = cp[c * 3 + 1] / cn[c]; P[j * 3 + 2] = cp[c * 3 + 2] / cn[c];
    const l = Math.hypot(acc[o], acc[o + 1], acc[o + 2]) || 1;
    N[j * 3] = acc[o] / l; N[j * 3 + 1] = acc[o + 1] / l; N[j * 3 + 2] = acc[o + 2] / l;
    C[j * 3] = acc[o + 3] / k; C[j * 3 + 1] = acc[o + 4] / k; C[j * 3 + 2] = acc[o + 5] / k;
    if (U) { U[j * 2] = acc[o + 6] / k; U[j * 2 + 1] = acc[o + 7] / k; }
  }
  // a small triangle can turn over when its corners snap: wind every triangle to face the way its normals do
  const I = idx.map((i) => used[i]);
  for (let k = 0; k < I.length; k += 3) {
    const a = I[k] * 3, b = I[k + 1] * 3, c = I[k + 2] * 3;
    const ux = P[b] - P[a], uy = P[b + 1] - P[a + 1], uz = P[b + 2] - P[a + 2], wx = P[c] - P[a], wy = P[c + 1] - P[a + 1], wz = P[c + 2] - P[a + 2];
    const fx = uy * wz - uz * wy, fy = uz * wx - ux * wz, fz = ux * wy - uy * wx;
    if (fx * (N[a] + N[b] + N[c]) + fy * (N[a + 1] + N[b + 1] + N[c + 1]) + fz * (N[a + 2] + N[b + 2] + N[c + 2]) < 0) { const t = I[k + 1]; I[k + 1] = I[k + 2]; I[k + 2] = t; }
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.BufferAttribute(P, 3));
  out.setAttribute('normal', new THREE.BufferAttribute(N, 3));
  out.setAttribute('color', new THREE.BufferAttribute(C, 3));
  if (U) out.setAttribute('uv', new THREE.BufferAttribute(U, 2));
  out.setIndex(new THREE.BufferAttribute(n > 65535 ? Uint32Array.from(I) : Uint16Array.from(I), 1));
  return out;
}

/** Sum of the positions in each cell and their number, keyed as clusterGeometry keys its cells. */
export type CellMeans = Map<string, [number, number, number, number]>;
/** Cell means over several geometries, so parts that meet along an edge snap to the same points (the panels
 *  of one skin: no cracks open between them). */
export function cellMeans(geos: THREE.BufferGeometry[], cell: number): CellMeans {
  const out: CellMeans = new Map(), inv = 1 / cell;
  for (const g of geos) {
    const pos = g.getAttribute('position') as THREE.BufferAttribute;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
      const key = Math.floor(x * inv) + ',' + Math.floor(y * inv) + ',' + Math.floor(z * inv);
      const e = out.get(key);
      if (e) { e[0] += x; e[1] += y; e[2] += z; e[3]++; } else out.set(key, [x, y, z, 1]);
    }
  }
  return out;
}

export interface MergeItem {
  geometry: THREE.BufferGeometry;
  /** Moves the geometry into the frame of the merged mesh (a mirroring matrix turns the winding back). */
  matrix?: THREE.Matrix4;
  /** Multiplies the vertex colour (a material's own colour, when several materials become one). */
  tint?: THREE.Color;
  /** The vertex colour is not a colour (the tyre keeps its tread depth there): use the tint alone. */
  solid?: boolean;
}

/** One indexed geometry (position, normal, colour, and uv when `uv`) out of many. */
export function mergeItems(items: MergeItem[], uv: boolean): THREE.BufferGeometry {
  let nv = 0, ni = 0;
  for (const it of items) { nv += it.geometry.getAttribute('position').count; ni += it.geometry.index ? it.geometry.index.count : it.geometry.getAttribute('position').count; }
  const P = new Float32Array(nv * 3), N = new Float32Array(nv * 3), C = new Float32Array(nv * 3), U = uv ? new Float32Array(nv * 2) : null;
  const I = nv > 65535 ? new Uint32Array(ni) : new Uint16Array(ni);
  const v = new THREE.Vector3(), nm = new THREE.Matrix3();
  let vo = 0, io = 0;
  for (const it of items) {
    const g = it.geometry;
    if (!g.getAttribute('normal')) g.computeVertexNormals();
    const p = g.getAttribute('position') as THREE.BufferAttribute, n = g.getAttribute('normal') as THREE.BufferAttribute;
    const c = g.getAttribute('color') as THREE.BufferAttribute | undefined, t = g.getAttribute('uv') as THREE.BufferAttribute | undefined;
    const M = it.matrix, flip = M ? M.determinant() < 0 : false;
    if (M) nm.getNormalMatrix(M);
    const tr = it.tint?.r ?? 1, tg = it.tint?.g ?? 1, tb = it.tint?.b ?? 1;
    for (let i = 0; i < p.count; i++) {
      const o = (vo + i) * 3;
      v.fromBufferAttribute(p, i);
      if (M) v.applyMatrix4(M);
      P[o] = v.x; P[o + 1] = v.y; P[o + 2] = v.z;
      v.fromBufferAttribute(n, i);
      if (M) v.applyMatrix3(nm).normalize();
      N[o] = v.x; N[o + 1] = v.y; N[o + 2] = v.z;
      const own = c && !it.solid;
      C[o] = (own ? c.getX(i) : 1) * tr; C[o + 1] = (own ? c.getY(i) : 1) * tg; C[o + 2] = (own ? c.getZ(i) : 1) * tb;
      if (U && t) { U[(vo + i) * 2] = t.getX(i); U[(vo + i) * 2 + 1] = t.getY(i); }
    }
    const cnt = g.index ? g.index.count : p.count;
    for (let k = 0; k < cnt; k += 3) {
      const a = g.index ? g.index.getX(k) : k, b = g.index ? g.index.getX(k + 1) : k + 1, d = g.index ? g.index.getX(k + 2) : k + 2;
      I[io++] = vo + a; I[io++] = vo + (flip ? d : b); I[io++] = vo + (flip ? b : d);
    }
    vo += p.count;
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.BufferAttribute(P, 3));
  out.setAttribute('normal', new THREE.BufferAttribute(N, 3));
  out.setAttribute('color', new THREE.BufferAttribute(C, 3));
  if (U) out.setAttribute('uv', new THREE.BufferAttribute(U, 2));
  out.setIndex(new THREE.BufferAttribute(I, 1));
  return out;
}

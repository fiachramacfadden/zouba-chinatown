// ONE stall bay of Maxwell Food Centre alone, for the render workshop
// (tools/workshop/entries/maxwellStall.ts): the same builders the hall uses, at each level of detail.
//   lod 0  shell + the close-up dressing with every prop
//   lod 1  shell + the close-up dressing as it draws from 12 m (small props culled)
//   lod 2  shell + the far kit (plain shapes in one vertex-coloured mesh)
// The bay stands at the origin, front line on z = 0, facing +z, on a patch of the hall's floor.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { maxwellStallLayout, MX_FLOOR, MX_SLOT_W, type MaxwellUnit } from '../maxwellStalls';
import { bakeHallFloor, hallFloorMaterial } from './hallFloor';
import { makeBayDresser } from './maxwellDressing';
import { Scatter } from './scatter';
import { emitBayFarExtras, emitBayShell, makeBayShell, tint } from './stallBay';
import { emitBayFarKit, FAR_GLASS } from './stallFar';
import type { SteamSource } from './steam';

/** Which unit: 'roast' (default, the named roast-meat stall), a trade ('wok', 'kopi', ...), 'closed', or a layout index. */
export function pickUnit(units: MaxwellUnit[], pick: string | null): MaxwellUnit {
  if (pick === 'closed') return units.find((u) => u.closed) ?? units[0];
  if (pick && /^\d+$/.test(pick)) return units[Number(pick)] ?? units[0];
  if (pick && pick !== 'roast') return units.find((u) => !u.closed && u.def.props === pick) ?? units[0];
  return units.find((u) => u.hero?.showcaseKind === 'roast_duck') ?? units[0];
}

/** stall-local to hall-local, as the hall places the unit */
export function bayMatrix(U: MaxwellUnit): THREE.Matrix4 {
  const theta = U.row.facing > 0 ? Math.PI / 2 : -Math.PI / 2;
  return new THREE.Matrix4().compose(new THREE.Vector3(U.row.frontX, MX_FLOOR, U.lz), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, theta, 0)), new THREE.Vector3(1, 1, 1));
}

function floorPatch(): THREE.Mesh {
  // 4.8 m x 6.3 m of the hall floor: ochre field, a cream row, the drain at the front line, cream kitchen tile behind
  const pos: number[] = [], uv: number[] = [], col: number[] = [], idx: number[] = [];
  const cell = (k: number): [number, number] => [[0, 0], [0.5, 0], [0, 0.5], [0.5, 0.5]][k] as [number, number];
  const quad = (x0: number, z0: number, w: number, d: number, k: number, wear: number) => {
    const [cu, cv] = cell(k);
    const b = pos.length / 3;
    const e = 0.0006;
    for (const [dx, dz] of [[0, 0], [1, 0], [1, 1], [0, 1]]) {
      pos.push(x0 + dx * w, 0, z0 + dz * d);
      if (k === 3) uv.push(cu + e + dx * (0.5 - 2 * e), 1 - (cv + e + dz * (0.125 - 2 * e)));
      else uv.push(cu + e + dx * (w / 1.2) * (0.5 - 2 * e), 1 - (cv + e + dz * (d / 1.2) * (0.5 - 2 * e)));
      col.push(wear, wear, wear * 0.97);
    }
    idx.push(b, b + 3, b + 2, b, b + 2, b + 1);
  };
  for (let x = -2.4; x < 2.39; x += 1.2) {
    for (let z = 0.6; z < 2.9; z += 1.2) quad(x, z, 1.2, 1.2, 0, 0.9 + (z > 1.7 ? 0.08 : 0));
    quad(x, 0.3, 1.2, 0.3, 2, 0.84);
    quad(x, 0.0, 1.2, 0.3, 3, 0.92);
    for (let z = -3.6; z < -0.01; z += 1.2) quad(x, z, 1.2, 1.2, 2, 0.82);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  const m = new THREE.Mesh(g, hallFloorMaterial(bakeHallFloor()));
  m.position.y = 0.003;
  m.name = 'floorPatch';
  m.userData.noShadow = true;
  return m;
}

export function buildWorkshopBay(o: { lod: number; night: boolean; pick?: string | null; cam?: THREE.Vector3; lights?: boolean }): THREE.Group {
  const units = maxwellStallLayout();
  const U = pickUnit(units, o.pick ?? null);
  const root = new THREE.Group();
  root.add(floorPatch());
  const K = makeBayShell(units);
  for (const e of K.emissive) e.material.emissiveIntensity = o.night ? e.night : e.day;
  const parts = new Map<THREE.Material, THREE.BufferGeometry[]>();
  const put = (mat: THREE.Material, geo: THREE.BufferGeometry, m: THREE.Matrix4) => {
    geo.applyMatrix4(m);
    if (!parts.has(mat)) parts.set(mat, []);
    parts.get(mat)!.push(geo.index ? geo.toNonIndexed() : geo);
  };
  const shell = emitBayShell(put, K, U);
  let farTris = 0;
  if (o.lod >= 2 && !U.closed) {
    const before = [...parts.values()].reduce((n, l) => n + l.reduce((a, g) => a + g.getAttribute('position').count / 3, 0), 0);
    const T = (x: number, y: number, z: number, rx = 0, ry = 0, rz = 0) => new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), new THREE.Vector3(1, 1, 1));
    let s = 12345;
    emitBayFarKit(
      (geo, c, x, y, z, rx = 0, ry = 0, rz = 0) => {
        if (c !== FAR_GLASS) put(K.flat, tint(geo, c.color), T(x, y, z, rx, ry, rz));
      },
      U,
      {
        puffs: () => undefined,
        fridgeFront: (m) => put(K.flat, tint(new THREE.PlaneGeometry(0.5, 1.4), '#cfe4f5'), m),
        sticker: () => undefined,
        rnd: () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296),
      }
    );
    emitBayFarExtras((geo, colour, m) => put(K.flat, tint(geo, colour), m), U);
    farTris = [...parts.values()].reduce((n, l) => n + l.reduce((a, g) => a + g.getAttribute('position').count / 3, 0), 0) - before;
  }
  let shellTris = 0;
  for (const [mat, geos] of parts) {
    const merged = mergeGeometries(geos, false);
    if (!merged) continue;
    shellTris += merged.getAttribute('position').count / 3;
    const mesh = new THREE.Mesh(merged, mat);
    mesh.name = 'bayShell';
    root.add(mesh);
  }
  const stats: Record<string, unknown> = { unit: U.unit, name: U.def.en, trade: U.def.props, closed: U.closed, shellTris: Math.round(shellTris - farTris), farTris: Math.round(farTris), shellDraws: parts.size };
  if (o.lod < 2 && !U.closed) {
    // the close-up dressing places itself in hall axes; bring it back to the bay's own
    const hall = bayMatrix(U);
    const holder = new THREE.Group();
    holder.applyMatrix4(hall.clone().invert());
    root.add(holder);
    const S = new Scatter();
    const D = makeBayDresser((x) => x, units);
    const steam: SteamSource[] = [], wc: THREE.BufferGeometry[] = [], bc: THREE.BufferGeometry[] = [];
    D.dress(S, U, steam, wc, bc);
    for (const [list, mat] of [[wc, D.whiteCable], [bc, D.cable]] as const) {
      if (!list.length) continue;
      const g = mergeGeometries(list.map((x) => (x.index ? x.toNonIndexed() : x)), false);
      if (g) holder.add(new THREE.Mesh(g, mat));
    }
    const built = S.build(holder);
    const cam = (o.cam ?? new THREE.Vector3(0, 1.6, 2.5)).clone();
    if (o.lod === 1) cam.z += 12;
    S.update(cam.applyMatrix4(hall), undefined, true);
    const live = S.live();
    stats.nearTris = live.tris;
    stats.nearDraws = built.meshes;
    stats.nearTop = live.top.slice(0, 8);
  }
  if (o.night && o.lights !== false && !U.closed) {
    // workshop scenery: point lights at the bay's tubes, standing in for the lighting the game will give it
    for (const [x, y, z] of shell.tubes) {
      const pl = new THREE.PointLight('#eef4ff', z > 0 ? 0.9 : 2.2, 7, 2);
      pl.position.set(x, y - (z > 0 ? 0.25 : 0.12), z + (z > 0 ? 0.25 : 0));
      pl.userData.scenery = true;
      root.add(pl);
    }
  }
  root.userData.stats = stats;
  void MX_SLOT_W;
  return root;
}

// Maxwell's dining tables up close. The furniture, the tableware and the food are built in
// tableGeo.ts and tableFood.ts, surfaced by tableTex.ts and placed by tableLayout.ts (the same
// layout the hall's far stand-in draws, so nothing moves when the close-up takes over):
//   lod 0, within TABLE_LOD.relief of the camera: full geometry (noodle strands, garnish, ice,
//          the can's tab, the spoon's shape);
//   lod 1, the rest of the active zone: the same objects in a few hundred triangles each;
//   lod 2, zones the camera is not in: the hall's merged stand-in (tableFar.ts).
// Every part is instanced through the dressing's Scatter: one draw call per geometry and material
// for the whole hall.
//
// This file also keeps the photo relief used for the food on the stall counters (foodLod).
import * as THREE from 'three';
import { MX_FLOOR } from '../maxwellStalls';
import { mxSeating, mxTableColour } from '../maxwellHall';
import { dishAtlasImage, dishCell, DISH_COLS } from './dishPhotos';
import * as G from './propGeo';
import type { PropMats } from './propMats';
import type { Scatter } from './scatter';
import { layoutTable, mxStoolColour, mxTableSpec } from './tableLayout';
import { emitFurniture, emitSetting, makeTableKitSteps } from './tableSet';
import { TABLE_TOP_H } from './tableFar';

const F = MX_FLOOR;
export const TABLE_TOP = F + TABLE_TOP_H;

/**
 * A relief of a dish photo: a polar grid whose height follows where the food is in the photo
 * (saturated or darker than the plate), blurred into soft mounds. UVs are planar from above.
 */
/** Draw distances for the tables, set per graphics tier by the dressing before it builds. */
export const TABLE_LOD = { relief: 5, small: 6, mid: 10 };
/** Food with real volume close up, a flat photo disc further out (and on the low tier). */
export function foodLod(S: Scatter, food: THREE.Material, a: [string, number, number, number], m: THREE.Matrix4, cell: number) {
  const [kind, r, zoom, h] = a;
  if (TABLE_LOD.relief > 0) S.add(reliefGeo(kind, r, zoom, h), food, m, { cell, near: TABLE_LOD.relief });
  S.add(flatFoodGeo(r, zoom), food, m.clone().multiply(new THREE.Matrix4().makeTranslation(0, h * 0.5, 0)), { cell, from: TABLE_LOD.relief });
}
function flatFoodGeo(r: number, zoom: number): THREE.BufferGeometry {
  return G.cached(`flatfood:${r}:${zoom}`, () => {
    const g = new THREE.CircleGeometry(r, 18).rotateX(-Math.PI / 2);
    const uv = g.getAttribute('uv');
    for (let i = 0; i < uv.count; i++) uv.setXY(i, 0.5 + (uv.getX(i) - 0.5) / zoom, 0.5 + (uv.getY(i) - 0.5) / zoom);
    return g;
  });
}
export function reliefGeo(kind: string, r: number, zoom: number, height: number): THREE.BufferGeometry {
  return G.cached(`relief:${kind}:${r}:${zoom}:${height}`, () => {
    const N = 40;
    const field = foodField(kind, N);
    const rings = 9, segs = 24;
    const pos: number[] = [], uv: number[] = [], idx: number[] = [];
    const sample = (u: number, v: number) => {
      if (!field) return 0;
      const x = Math.min(N - 1.001, Math.max(0, u * (N - 1))), y = Math.min(N - 1.001, Math.max(0, (1 - v) * (N - 1)));
      const x0 = Math.floor(x), y0 = Math.floor(y), fx = x - x0, fy = y - y0;
      const a = field[y0 * N + x0], b = field[y0 * N + x0 + 1], c = field[(y0 + 1) * N + x0], d = field[(y0 + 1) * N + x0 + 1];
      return (a * (1 - fx) + b * fx) * (1 - fy) + (c * (1 - fx) + d * fx) * fy;
    };
    pos.push(0, 0, 0);
    uv.push(0.5, 0.5);
    pos[1] = sample(0.5, 0.5) * height;
    for (let i = 1; i <= rings; i++) {
      const rr = (i / rings) * r;
      for (let s = 0; s < segs; s++) {
        const a = (s / segs) * Math.PI * 2;
        const x = Math.cos(a) * rr, z = Math.sin(a) * rr;
        const u = 0.5 + x / (2 * r) / zoom, v = 0.5 - z / (2 * r) / zoom;
        const edge = 1 - Math.pow(i / rings, 6);
        pos.push(x, sample(u, v) * height * edge, z);
        uv.push(u, v);
      }
    }
    for (let s = 0; s < segs; s++) idx.push(0, 1 + ((s + 1) % segs), 1 + s);
    for (let i = 1; i < rings; i++)
      for (let s = 0; s < segs; s++) {
        const a = 1 + (i - 1) * segs + s, b = 1 + (i - 1) * segs + ((s + 1) % segs);
        const c = 1 + i * segs + s, d = 1 + i * segs + ((s + 1) % segs);
        idx.push(a, b, c, b, d, c);
      }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(idx);
    g.computeVertexNormals();
    return g;
  });
}
const fieldCache = new Map<string, Float32Array | null>();
/** 0..1 "food-ness" of the photo cell of `kind` on an N x N grid (blurred). */
function foodField(kind: string, N: number): Float32Array | null {
  const key = kind + N;
  if (fieldCache.has(key)) return fieldCache.get(key)!;
  const img = dishAtlasImage();
  if (!img) return null;
  const c = document.createElement('canvas');
  c.width = c.height = N;
  const g = c.getContext('2d', { willReadFrequently: true })!;
  const cell = img.naturalWidth / DISH_COLS;
  const i = dishCell(kind);
  g.drawImage(img, (i % DISH_COLS) * cell, Math.floor(i / DISH_COLS) * cell, cell, cell, 0, 0, N, N);
  const d = g.getImageData(0, 0, N, N).data;
  let f = new Float32Array(N * N);
  for (let k = 0; k < N * N; k++) {
    const R = d[k * 4] / 255, Gc = d[k * 4 + 1] / 255, B = d[k * 4 + 2] / 255;
    const mx = Math.max(R, Gc, B), mn = Math.min(R, Gc, B);
    const sat = mx > 0 ? (mx - mn) / mx : 0;
    const lum = 0.3 * R + 0.59 * Gc + 0.11 * B;
    // plates are bright and grey; food is coloured or darker (rice: bright but warm -> partly)
    f[k] = Math.min(1, Math.max(0, (sat - 0.1) * 3.2) + Math.max(0, 0.72 - lum) * 1.6);
  }
  for (let pass = 0; pass < 3; pass++) {
    const o = new Float32Array(N * N);
    for (let y = 0; y < N; y++)
      for (let x = 0; x < N; x++) {
        let s = 0, n = 0;
        for (let dy = -1; dy <= 1; dy++)
          for (let dx = -1; dx <= 1; dx++) {
            const xx = x + dx, yy = y + dy;
            if (xx < 0 || yy < 0 || xx >= N || yy >= N) continue;
            s += f[yy * N + xx];
            n++;
          }
        o[y * N + x] = s / n;
      }
    f = o;
  }
  for (let k = 0; k < N * N; k++) f[k] = Math.pow(f[k], 0.8);
  fieldCache.set(key, f);
  return f;
}

// ------------------------------------------------------------------ the dressing
/**
 * All of Maxwell's tables at the two close-up levels. The signature is unchanged from the earlier
 * dressing (maxwellDressing.ts calls it as before); `M`, `food`, `tissueMat` and `tissueCols` are
 * no longer used: the tables bring their own materials (tableSet.ts).
 */
/** A generator: yields between the atlas bakes and after each table run, so a caller can spread it over frames. */
export function* dressTables(S: Scatter, _M: PropMats, _food: THREE.Material, keep: <T extends THREE.Material | THREE.Texture>(x: T) => T, _tissueMat?: THREE.Material, _tissueCols?: string[]): Generator<string, void, unknown> {
  const K = yield* makeTableKitSteps(keep);
  const AISLE = 7.5;
  // the same runs, in the same order, as maxwellHall.ts ("Tables & stools"): the order decides who gets a diner
  const runs: [number, number[], number, number][] = [
    [-AISLE, [-1.6, 1.6], 13, 2.6],
    [AISLE, [-1.6, 1.6], 13, 2.6],
    [-17.45, [0], 10, 7.4],
    [17.45, [0], 10, 7.4],
  ];
  const D0 = Math.max(0, TABLE_LOD.relief);
  const seating = mxSeating();
  for (const [ac, cols, kN, k0] of runs)
    for (const col of cols)
      for (let k = 0; k < kN; k++)
        for (const half of [-1, 1]) {
          const tx = ac + col, tz = half * (k0 + k * 2.5);
          const base = new THREE.Matrix4().makeTranslation(tx, F, tz);
          const spec = mxTableSpec(tx, tz, seating.dinerAt, seating.occupied);
          const items = layoutTable(spec);
          const tableColour = mxTableColour(tx, tz);
          const e = { tableColour, stoolColour: mxStoolColour(tableColour, tz), spin: (tx * 7 + tz * 3) % 6.28 };
          if (D0 > 0) {
            emitFurniture(S, K, 0, base, { ...e, o: { near: D0 } });
            emitSetting(S, K, 0, base, spec, items, { ...e, o: { near: D0 } });
          }
          emitFurniture(S, K, 1, base, { ...e, o: D0 > 0 ? { from: D0 } : {} });
          emitSetting(S, K, 1, base, spec, items, { ...e, o: D0 > 0 ? { from: D0 } : {} });
          yield 'table';
        }
}

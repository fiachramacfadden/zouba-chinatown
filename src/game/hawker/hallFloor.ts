// The floor of Maxwell Food Centre, from the 2024 photographs (docs/objects/notes/maxwellHall.md).
//
// What the photographs show: 30 cm square glazed tiles laid straight, dark joints. The seating
// field is ochre (a warm tan that reads pale beige where the skylights hit it); a band of red-brown
// quarry tile about a metre wide runs along the outer stall fronts between single rows of pale
// grey-cream tile; the cross aisle and the two end bays are red-brown with cream borders; cream
// bands cross the field at intervals. A slotted steel drain grating runs along the foot of every
// stall front. The glaze is worn dull down the walking lanes and is darkest at the stall fronts.
//
// One mesh, one material, three textures (1024 albedo, 512 normal, 512 roughness): the tiles are
// four 1.2 m blocks in one atlas, the floor is cut on the 30 cm tile grid so every joint lines up,
// and wear is painted per vertex. Stains, wet patches, mop marks, access covers and floor traps
// are quads from one 512 decal atlas, merged into two more meshes.
//
// Triangles: floor about 7,000; decals about 1,000. Texture bytes: 8.4 MB + 1.4 MB with mipmaps
// (the two 1024 tile maps it replaces were 11.2 MB).
import * as THREE from 'three';

type G2 = CanvasRenderingContext2D;
const TILE = 0.3;
const BLOCK = 1.2;
function lcg(seed: number) {
  let s = seed >>> 0 || 1;
  return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
}
const grey = (v: number, a = 1) => `rgba(${v | 0},${v | 0},${v | 0},${a})`;
function canvas(w: number, h: number): G2 {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c.getContext('2d', { willReadFrequently: true })!;
}
function blob(g: G2, x: number, y: number, r: number, rnd: () => number, lobes = 7, wob = 0.35) {
  g.beginPath();
  const a0 = rnd() * 6.28;
  const rs: number[] = [];
  for (let i = 0; i < lobes; i++) rs.push(r * (1 - wob + rnd() * wob * 2));
  const n = lobes * 6;
  for (let i = 0; i <= n; i++) {
    const t = (i / n) * lobes;
    const k = Math.floor(t) % lobes, f = t - Math.floor(t), s = f * f * (3 - 2 * f);
    const rr = rs[k] * (1 - s) + rs[(k + 1) % lobes] * s;
    const a = a0 + (i / n) * Math.PI * 2;
    if (i === 0) g.moveTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr);
    else g.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr);
  }
  g.closePath();
}
function tex(c: HTMLCanvasElement, srgb: boolean): THREE.CanvasTexture {
  const t = new THREE.CanvasTexture(c);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}
function half(src: HTMLCanvasElement): HTMLCanvasElement {
  const g = canvas(src.width / 2, src.height / 2);
  g.imageSmoothingQuality = 'high';
  g.drawImage(src, 0, 0, g.canvas.width, g.canvas.height);
  return g.canvas;
}
/** normal map from a height canvas (grey, 128 = level) */
function normalFrom(h: G2, strength: number): HTMLCanvasElement {
  const S = h.canvas.width, T = h.canvas.height;
  const hd = h.getImageData(0, 0, S, T).data;
  const out = canvas(S, T);
  const id = out.createImageData(S, T);
  const H = (x: number, y: number) => hd[(Math.min(T - 1, Math.max(0, y)) * S + Math.min(S - 1, Math.max(0, x))) * 4];
  for (let y = 0; y < T; y++)
    for (let x = 0; x < S; x++) {
      const dx = (H(x + 1, y) - H(x - 1, y)) * strength, dy = (H(x, y + 1) - H(x, y - 1)) * strength;
      const l = Math.hypot(dx, dy, 255);
      const i = (y * S + x) * 4;
      id.data[i] = 127.5 - (dx / l) * 127.5;
      id.data[i + 1] = 127.5 + (dy / l) * 127.5;
      id.data[i + 2] = 127.5 + (255 / l) * 127.5;
      id.data[i + 3] = 255;
    }
  out.putImageData(id, 0, 0);
  return out.canvas;
}
function grain(g: G2, x0: number, y0: number, w: number, h: number, seed: number, amp: number) {
  const r = lcg(seed);
  const id = g.getImageData(x0, y0, w, h);
  const d = id.data;
  for (let i = 0; i < d.length; i += 4) {
    const v = (r() - 0.5) * amp * 2;
    d[i] += v;
    d[i + 1] += v;
    d[i + 2] += v * 0.9;
  }
  g.putImageData(id, x0, y0);
}

// ------------------------------------------------------------------ the tile atlas
/** floor kinds; the first three are tiles (a 512 px cell = a 1.2 m block of 4 x 4), 3 is the drain grating */
export const enum Kind { Ochre = 0, Red = 1, Cream = 2, Drain = 3, None = -1 }
const CELL = 512;
const CELL_AT: [number, number][] = [[0, 0], [CELL, 0], [0, CELL], [CELL, CELL]];

interface TileLook { base: [number, number, number]; vary: number; grout: string; rough: number; mottle: [number, number, number][] }
const LOOK: TileLook[] = [
  // the seating field's glazed tile: an olive beige (2024-05-14 (02), (05): the open floor reads (93-99, 90-92,
  // 59-66) in the photographs, R and G nearly equal, blue at 0.62 of red; earlier passes painted it a warm
  // tan that rendered cream-yellow), mottled glaze, glossy where it is not walked on
  { base: [106, 103, 72], vary: 8, grout: '#3a372d', rough: 0.3, mottle: [[92, 89, 60], [121, 117, 84], [100, 96, 66]] },
  // red-brown quarry tile: unglazed, flatter, flashed darker at the edges; browner and duller than before
  // (2024 (01): (96, 50, 37) in the end bay)
  { base: [118, 66, 48], vary: 9, grout: '#3e2c24', rough: 0.52, mottle: [[96, 52, 38], [134, 80, 58], [108, 60, 44]] },
  // the paler tile of the bands and borders: a grey beige, only a little lighter than the field
  { base: [146, 140, 112], vary: 7, grout: '#47433a', rough: 0.4, mottle: [[128, 122, 98], [160, 154, 126], [138, 130, 104]] },
];

function paintTiles(c: G2, h: G2, ro: G2, ox: number, oy: number, L: TileLook, seed: number) {
  const r = lcg(seed);
  const s = CELL / 4, gp = 2.6;
  for (const g of [c, h, ro]) {
    g.save();
    g.translate(ox, oy);
    g.beginPath();
    g.rect(0, 0, CELL, CELL);
    g.clip();
  }
  // joints: dark cement, a little lower than the tile faces, rough, dirtier in patches
  c.fillStyle = L.grout;
  c.fillRect(0, 0, CELL, CELL);
  h.fillStyle = grey(96);
  h.fillRect(0, 0, CELL, CELL);
  ro.fillStyle = grey(238);
  ro.fillRect(0, 0, CELL, CELL);
  for (let j = 0; j < 4; j++)
    for (let i = 0; i < 4; i++) {
      const v = (r() - 0.5) * 2 * L.vary;
      const x = i * s + gp, y = j * s + gp, w = s - gp * 2;
      // each tile differs a shade from its neighbours (different firing batches, replaced tiles)
      c.fillStyle = `rgb(${L.base[0] + v},${L.base[1] + v * 0.9},${L.base[2] + v * 0.7})`;
      c.fillRect(x, y, w, w);
      c.save();
      c.beginPath();
      c.rect(x, y, w, w);
      c.clip();
      for (let k = 0; k < 30; k++) {
        const m = L.mottle[Math.floor(r() * L.mottle.length)];
        c.fillStyle = `rgba(${m[0]},${m[1]},${m[2]},${0.03 + r() * 0.04})`;
        blob(c, x + r() * w, y + r() * w, 5 + r() * 24, r, 6, 0.4);
        c.fill();
      }
      // fine scratches from chair feet and trolley wheels
      c.lineWidth = 0.7;
      for (let k = 0; k < 7; k++) {
        c.strokeStyle = `rgba(${r() < 0.5 ? 70 : 225},${r() < 0.5 ? 60 : 215},${r() < 0.5 ? 50 : 195},${0.05 + r() * 0.07})`;
        const sx = x + r() * w, sy = y + r() * w, a = r() * Math.PI, l = 6 + r() * 34;
        c.beginPath();
        c.moveTo(sx, sy);
        c.lineTo(sx + Math.cos(a) * l, sy + Math.sin(a) * l);
        c.stroke();
      }
      // dirt worked into the edges of the tile from the joint
      const eg = c.createLinearGradient(x, 0, x + w, 0);
      eg.addColorStop(0, 'rgba(50,40,30,0.22)');
      eg.addColorStop(0.07, 'rgba(50,40,30,0)');
      eg.addColorStop(0.93, 'rgba(50,40,30,0)');
      eg.addColorStop(1, 'rgba(50,40,30,0.22)');
      c.fillStyle = eg;
      c.fillRect(x, y, w, w);
      const eg2 = c.createLinearGradient(0, y, 0, y + w);
      eg2.addColorStop(0, 'rgba(50,40,30,0.22)');
      eg2.addColorStop(0.07, 'rgba(50,40,30,0)');
      eg2.addColorStop(0.93, 'rgba(50,40,30,0)');
      eg2.addColorStop(1, 'rgba(50,40,30,0.22)');
      c.fillStyle = eg2;
      c.fillRect(x, y, w, w);
      c.restore();
      // the face: level, with the pressed tile's slightly cushioned edge
      h.fillStyle = grey(150);
      h.fillRect(x, y, w, w);
      h.fillStyle = grey(132);
      h.fillRect(x, y, w, 1.6);
      h.fillRect(x, y + w - 1.6, w, 1.6);
      h.fillRect(x, y, 1.6, w);
      h.fillRect(x + w - 1.6, y, 1.6, w);
      // glaze: glossy at the rim of the tile, worn matt in the middle where feet land
      ro.fillStyle = grey(L.rough * 255 + (r() - 0.5) * 30);
      ro.fillRect(x, y, w, w);
      const g2 = ro.createRadialGradient(x + w / 2, y + w / 2, 4, x + w / 2, y + w / 2, w * 0.62);
      g2.addColorStop(0, 'rgba(168,168,168,0.55)');
      g2.addColorStop(1, 'rgba(168,168,168,0)');
      ro.fillStyle = g2;
      ro.fillRect(x, y, w, w);
      // the odd chipped corner, filled with dirt
      if (r() < 0.14) {
        const cx = r() < 0.5 ? x : x + w, cy = r() < 0.5 ? y : y + w, d = 5 + r() * 8;
        for (const [g, st] of [[c, L.grout], [h, grey(104)], [ro, grey(235)]] as [G2, string][]) {
          g.fillStyle = st;
          g.beginPath();
          g.moveTo(cx, cy);
          g.lineTo(cx + (cx === x ? d : -d), cy);
          g.lineTo(cx, cy + (cy === y ? d * 0.8 : -d * 0.8));
          g.fill();
        }
      }
      // a hairline crack across one tile in the block
      if (r() < 0.05) {
        for (const [g, st] of [[c, 'rgba(40,30,24,0.7)'], [h, grey(100)]] as [G2, string][]) {
          g.strokeStyle = st;
          g.lineWidth = 1;
          g.beginPath();
          let px = x, py = y + r() * w;
          g.moveTo(px, py);
          while (px < x + w) {
            px += 6 + r() * 10;
            py += (r() - 0.5) * 9;
            g.lineTo(Math.min(px, x + w), py);
          }
          g.stroke();
        }
      }
    }
  for (const g of [c, h, ro]) g.restore();
}

function paintDrain(c: G2, h: G2, ro: G2, ox: number, oy: number) {
  // top 128 px rows: a 1.2 m x 0.3 m length of grating, tileable along x. A galvanised steel frame
  // set in the tile, slots across the run, the channel black below; rust at the welds, grease on top.
  const r = lcg(77);
  for (let v = 0; v < 4; v++) {
    const y0 = oy + v * 128;
    c.fillStyle = '#3c3a36';
    c.fillRect(ox, y0, CELL, 128);
    h.fillStyle = grey(70);
    h.fillRect(ox, y0, CELL, 128);
    ro.fillStyle = grey(210);
    ro.fillRect(ox, y0, CELL, 128);
    // frame angles along both edges
    for (const fy of [y0 + 6, y0 + 110]) {
      c.fillStyle = v % 2 ? '#8b8d8a' : '#9a9c98';
      c.fillRect(ox, fy, CELL, 12);
      h.fillStyle = grey(156);
      h.fillRect(ox, fy, CELL, 12);
      ro.fillStyle = grey(120);
      ro.fillRect(ox, fy, CELL, 12);
    }
    // bars: 16 mm bars at 32 mm centres (1.2 m = 512 px, so 13.65 px a bar pitch)
    const pitch = CELL / 38;
    for (let k = 0; k < 38; k++) {
      const x = ox + k * pitch;
      const shade = 138 + (r() - 0.5) * 26;
      c.fillStyle = `rgb(${shade},${shade + 2},${shade})`;
      c.fillRect(x + 1, y0 + 16, pitch * 0.52, 96);
      h.fillStyle = grey(150);
      h.fillRect(x + 1, y0 + 16, pitch * 0.52, 96);
      ro.fillStyle = grey(105 + r() * 40);
      ro.fillRect(x + 1, y0 + 16, pitch * 0.52, 96);
      c.fillStyle = '#0c0b0a';
      c.fillRect(x + 1 + pitch * 0.52, y0 + 18, pitch * 0.48 - 1, 92);
      h.fillStyle = grey(20);
      h.fillRect(x + 1 + pitch * 0.52, y0 + 18, pitch * 0.48 - 1, 92);
      if (r() < 0.2) {
        c.fillStyle = `rgba(120,60,26,${0.25 + r() * 0.3})`;
        c.fillRect(x + 1, y0 + 16 + r() * 80, pitch * 0.52, 4 + r() * 10);
      }
    }
    // grease and food scraps caught on the bars
    for (let k = 0; k < 26 + v * 16; k++) {
      c.fillStyle = `rgba(${40 + r() * 30},${30 + r() * 20},${16 + r() * 14},${0.2 + r() * 0.3})`;
      blob(c, ox + r() * CELL, y0 + 14 + r() * 100, 3 + r() * (10 + v * 5), r, 6, 0.5);
      c.fill();
    }
  }
}

export interface HallFloorTex { map: THREE.CanvasTexture; normal: THREE.CanvasTexture; rough: THREE.CanvasTexture }
export function bakeHallFloor(): HallFloorTex {
  const S = CELL * 2;
  const c = canvas(S, S), h = canvas(S, S), ro = canvas(S, S);
  LOOK.forEach((L, i) => paintTiles(c, h, ro, CELL_AT[i][0], CELL_AT[i][1], L, 31 + i * 17));
  paintDrain(c, h, ro, CELL_AT[3][0], CELL_AT[3][1]);
  grain(c, 0, 0, S, S, 5, 5);
  grain(h, 0, 0, S, S, 9, 3);
  grain(ro, 0, 0, S, S, 13, 9);
  const map = tex(c.canvas, true);
  const normal = tex(half(normalFrom(h, 1.7)), false);
  const rough = tex(half(ro.canvas), false);
  return { map, normal, rough };
}

// ------------------------------------------------------------------ the plan
export interface HallPlan {
  /** half width and half length of the tiled slab */
  hx: number;
  hz: number;
  /** stall fronts: |x| of the inner block's faces and of the outer rows' faces */
  inner: number;
  outer: number;
  outerBack: number;
  /** stall rows run from rowStart to rowEnd along |z| */
  rowStart: number;
  rowEnd: number;
  /** aisle centre |x| (the two columns of tables stand either side of it) */
  aisle: number;
}

/** Which tile lies at (x, z), on the 30 cm grid. Symmetric in x and z. */
export function floorKind(P: HallPlan, x: number, z: number): Kind {
  const ax = Math.abs(x), az = Math.abs(z);
  const q = (v: number) => Math.round(v / TILE) * TILE;
  const inF = q(P.inner + 0.1), outF = q(P.outer - 0.1), outB = q(P.outerBack + 0.2);
  const inRow = az > P.rowStart - 0.05 && az < P.rowEnd + 0.05;
  const endZ = q(P.rowEnd + 0.3);
  // end bays: red-brown with a cream border and a cream band across
  if (az >= endZ) {
    if (az < endZ + TILE || az >= P.hz - TILE) return Kind.Cream;
    if (ax >= P.hx - TILE) return Kind.Cream;
    const t = az - endZ;
    return t >= 1.5 && t < 1.8 ? Kind.Cream : Kind.Red;
  }
  // perimeter corridors behind the outer stalls: red-brown between cream edges
  if (ax >= outB) {
    if (ax < outB + TILE || ax >= P.hx - TILE) return Kind.Cream;
    return Kind.Red;
  }
  // inside the stall blocks: cream kitchen tile
  if (inRow && (ax < inF || ax >= outF + TILE)) return Kind.Cream;
  // the drain at the foot of each stall front
  if (inRow && ((ax >= inF && ax < inF + TILE) || (ax >= outF && ax < outF + TILE))) return Kind.Drain;
  // the cross aisle: red-brown between cream rows
  const cross = q(P.rowStart - 0.1);
  if (az < cross) return az >= cross - TILE ? Kind.Cream : Kind.Red;
  // along the outer stall fronts: cream, red-brown band, cream
  if (ax >= outF - TILE * 4 && ax < outF) {
    const t = Math.round((outF - ax) / TILE);
    return t === 4 || t === 0 ? Kind.Cream : Kind.Red;
  }
  // along the inner fronts: one cream row
  if (ax >= inF + TILE && ax < inF + TILE * 2) return Kind.Cream;
  // cream bands across the seating field every fourth roof bay
  for (const b of [12.0, 24.3]) if (az >= b && az < b + TILE * 2) return Kind.Cream;
  return Kind.Ochre;
}

/**
 * Wear, 0.55 (grimy) to 1.06 (clean, bright): multiplies the tile colour at each vertex.
 * Walking lanes run down the middle of each aisle and along both stall fronts; the cross aisle and
 * the ends take everybody; the floor under and between the tables is walked on least.
 */
export function floorWear(P: HallPlan, x: number, z: number): number {
  const ax = Math.abs(x), az = Math.abs(z);
  const lane = (c: number, w: number) => Math.exp(-(((ax - c) / w) ** 2));
  // low-frequency unevenness (two sines per axis, fixed phases): mopping, patches of newer tile
  const n = Math.sin(x * 0.83 + 1.3) * Math.sin(z * 0.61 + 0.4) * 0.5 + Math.sin(x * 2.1 + z * 1.7 + 2.2) * 0.3 + Math.sin(x * 0.37 - z * 0.29) * 0.4;
  let w = 1.0 + n * 0.05;
  const inRow = az > P.rowStart && az < P.rowEnd;
  if (inRow && ax > P.inner && ax < P.outer) {
    w -= 0.16 * lane(P.aisle, 0.6); // between the two columns of tables
    w -= 0.19 * lane(P.inner + 0.75, 0.5); // the queueing strip at the inner fronts
    w -= 0.19 * lane(P.outer - 0.75, 0.5);
    w -= 0.2 * Math.exp(-(((ax - P.inner) / 0.35) ** 2)); // grease and wash-down at the foot of the fronts
    w -= 0.2 * Math.exp(-(((P.outer - ax) / 0.35) ** 2));
  } else if (inRow && (ax <= P.inner || (ax >= P.outer && ax <= P.outerBack))) {
    w -= 0.16; // kitchen floors: wet, greasy, never polished
  } else if (az <= P.rowStart) {
    w -= 0.09 * Math.exp(-((az / 1.1) ** 2));
  } else if (az >= P.rowEnd) {
    w -= 0.07 * Math.exp(-(((az - P.rowEnd - 1.6) / 1.2) ** 2));
  }
  if (ax > P.outerBack) w -= 0.06 * Math.exp(-(((ax - P.outerBack - 1.2) / 0.8) ** 2));
  return Math.max(0.55, Math.min(1.06, w));
}

/** The floor as one geometry: position, normal, uv (into the tile atlas), colour (wear). y = 0. */
export function hallFloorGeometry(P: HallPlan): THREE.BufferGeometry {
  const pos: number[] = [], uv: number[] = [], col: number[] = [], idx: number[] = [];
  const nx = Math.round((P.hx * 2) / TILE), nz = Math.round((P.hz * 2) / TILE);
  const x0 = -nx * TILE * 0.5, z0 = -nz * TILE * 0.5;
  const kinds = new Int8Array(nx * nz);
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) kinds[j * nx + i] = floorKind(P, x0 + (i + 0.5) * TILE, z0 + (j + 0.5) * TILE);
  const inset = 0.5 / (CELL * 2);
  const vert = new Map<string, number>();
  const tint = new THREE.Color();
  const quad = (i0: number, j0: number, nw: number, nh: number, k: Kind) => {
    // nw x nh tiles from tile (i0, j0), all of kind k, inside one 1.2 m block; UVs continue the
    // 4 x 4 block so the joints line up from quad to quad
    const [cx, cy] = CELL_AT[k];
    const corners: number[] = [];
    for (const [di, dj] of [[0, 0], [nw, 0], [nw, nh], [0, nh]]) {
      const i = i0 + di, j = j0 + dj;
      const x = x0 + i * TILE, z = z0 + j * TILE;
      let u: number, v: number;
      if (k === Kind.Drain) {
        // the grating runs along z: u follows z, v crosses the 30 cm width (one of four 128 px variants)
        const along = ((j0 % 4) + dj) / 4;
        const variant = (Math.floor(j0 / 4) * 7 + (x > 0 ? 1 : 0) * 3) % 4;
        u = (cx + along * CELL) / (CELL * 2);
        v = (cy + (variant + di / nw) * 128) / (CELL * 2);
        u = Math.min(Math.max(u, cx / (CELL * 2) + inset), (cx + CELL) / (CELL * 2) - inset);
        v = Math.min(Math.max(v, (cy + variant * 128) / (CELL * 2) + inset), (cy + (variant + 1) * 128) / (CELL * 2) - inset);
      } else {
        const bu = ((i0 % 4) + di) / 4, bv = ((j0 % 4) + dj) / 4;
        u = Math.min(Math.max((cx + bu * CELL) / (CELL * 2), cx / (CELL * 2) + inset), (cx + CELL) / (CELL * 2) - inset);
        v = Math.min(Math.max((cy + bv * CELL) / (CELL * 2), cy / (CELL * 2) + inset), (cy + CELL) / (CELL * 2) - inset);
      }
      // vertices are shared only within one kind and one block phase (the UVs differ otherwise)
      const key = `${i},${j},${k},${u.toFixed(4)},${v.toFixed(4)}`;
      let id = vert.get(key);
      if (id === undefined) {
        id = pos.length / 3;
        pos.push(x, 0, z);
        uv.push(u, 1 - v);
        const w = k === Kind.Drain ? 0.92 : floorWear(P, x, z);
        // grime is browner than it is dark
        tint.setRGB(w, w * (0.985 + 0.015 * w), w * (0.955 + 0.045 * w));
        col.push(tint.r, tint.g, tint.b);
        vert.set(key, id);
      }
      corners.push(id);
    }
    idx.push(corners[0], corners[3], corners[2], corners[0], corners[2], corners[1]);
  };
  // each 1.2 m block is cut into the fewest rectangles of one kind (greedy: widest run, then as
  // many rows as match); a block of one kind is one quad
  const per = Math.round(BLOCK / TILE);
  const used = new Uint8Array(nx * nz);
  for (let bj = 0; bj < nz; bj += per)
    for (let bi = 0; bi < nx; bi += per) {
      const i1 = Math.min(nx, bi + per), j1 = Math.min(nz, bj + per);
      for (let j = bj; j < j1; j++)
        for (let i = bi; i < i1; i++) {
          if (used[j * nx + i]) continue;
          const k = kinds[j * nx + i] as Kind;
          let w = 1;
          while (i + w < i1 && !used[j * nx + i + w] && kinds[j * nx + i + w] === k) w++;
          let h = 1;
          rows: while (j + h < j1) {
            for (let t = 0; t < w; t++) if (used[(j + h) * nx + i + t] || kinds[(j + h) * nx + i + t] !== k) break rows;
            h++;
          }
          for (let jj = j; jj < j + h; jj++) for (let ii = i; ii < i + w; ii++) used[jj * nx + ii] = 1;
          quad(i, j, w, h, k);
        }
    }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(idx);
  const nrm = new Float32Array(pos.length);
  for (let i = 1; i < nrm.length; i += 3) nrm[i] = 1;
  g.setAttribute('normal', new THREE.BufferAttribute(nrm, 3));
  g.name = 'mxFloor';
  return g;
}

export function hallFloorMaterial(t: HallFloorTex): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial({
    map: t.map,
    normalMap: t.normal,
    normalScale: new THREE.Vector2(0.8, 0.8),
    roughnessMap: t.rough,
    roughness: 1,
    metalness: 0,
    vertexColors: true,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  });
  m.name = 'mxFloor';
  // glazed tiles reflect the hall probe (maxwellLight.ts setHallEnv)
  m.userData.hallEnv = true;
  return m;
}

// ------------------------------------------------------------------ decals
// 512 atlas, 4 x 4 cells of 128 px. Row 0 and 1: dry marks (alpha, tinted dark). Row 2: wet
// (drawn glossy). Row 3 and the right half of row 2: an access cover (2 x 2 cells) and floor traps.
export const DECAL = {
  grease: [0, 1, 2, 3],
  spill: [4, 5],
  mop: [6],
  gum: [7],
  wet: [8, 9],
  trap: [12, 13],
  /** 2 x 2 cells with its top-left at cell 10 */
  cover: 10,
  /** the lower half of the atlas (rows 4 to 7): where people stand and shuffle */
  scuff: [16, 17, 18],
  crack: [19, 23],
  haze: [20],
  prints: [21],
  litter: [22, 24, 25],
} as const;
/** rows of 128 px cells in the decal atlas (512 wide, 1024 tall) */
const DECAL_ROWS = 8;

export function bakeHallDecals(): THREE.CanvasTexture {
  const S = 512, C = 128;
  const g = canvas(S, S * 2);
  g.clearRect(0, 0, S, S * 2);
  const r = lcg(404);
  const cell = (i: number, fn: (cx: number, cy: number) => void) => {
    g.save();
    const x = (i % 4) * C, y = Math.floor(i / 4) * C;
    g.beginPath();
    g.rect(x + 1, y + 1, C - 2, C - 2);
    g.clip();
    fn(x + C / 2, y + C / 2);
    g.restore();
  };
  // grease and food stains: brown-black, soft, built from overlapping lobes with darker cores
  for (const i of DECAL.grease)
    cell(i, (cx, cy) => {
      for (let k = 0; k < 18; k++) {
        const a = r() * 6.28, d = r() * 26, rr = 8 + r() * 26;
        const x = cx + Math.cos(a) * d, y = cy + Math.sin(a) * d * 0.8;
        const gr = g.createRadialGradient(x, y, 0, x, y, rr);
        const al = 0.1 + r() * 0.16;
        gr.addColorStop(0, `rgba(${34 + r() * 20},${24 + r() * 14},${14 + r() * 8},${al})`);
        gr.addColorStop(0.6, `rgba(40,28,16,${al * 0.6})`);
        gr.addColorStop(1, 'rgba(40,28,16,0)');
        g.fillStyle = gr;
        g.fillRect(x - rr, y - rr, rr * 2, rr * 2);
      }
      for (let k = 0; k < 40; k++) {
        g.fillStyle = `rgba(28,18,10,${0.15 + r() * 0.25})`;
        g.beginPath();
        g.arc(cx + (r() - 0.5) * 100, cy + (r() - 0.5) * 100, 0.6 + r() * 2.4, 0, 6.3);
        g.fill();
      }
    });
  // a dried spill: a ring darker at its edge (coffee, sweet drinks), splashes thrown one way
  for (const i of DECAL.spill)
    cell(i, (cx, cy) => {
      const tint = i === DECAL.spill[0] ? [58, 34, 14] : [92, 50, 30];
      blob(g, cx, cy, 34, r, 8, 0.3);
      g.fillStyle = `rgba(${tint[0]},${tint[1]},${tint[2]},0.16)`;
      g.fill();
      g.lineWidth = 2.2;
      g.strokeStyle = `rgba(${tint[0] - 16},${tint[1] - 12},${tint[2] - 6},0.42)`;
      g.stroke();
      const a0 = r() * 6.28;
      for (let k = 0; k < 22; k++) {
        const a = a0 + (r() - 0.5) * 1.2, d = 38 + r() * 22;
        g.fillStyle = `rgba(${tint[0]},${tint[1]},${tint[2]},${0.2 + r() * 0.25})`;
        g.beginPath();
        g.ellipse(cx + Math.cos(a) * d, cy + Math.sin(a) * d, 1 + r() * 3.5, 0.8 + r() * 2, a, 0, 6.3);
        g.fill();
      }
    });
  // mop marks: pale grey swirls of dried dirty water
  cell(DECAL.mop[0], (cx, cy) => {
    g.lineCap = 'round';
    for (let k = 0; k < 9; k++) {
      g.strokeStyle = `rgba(88,80,68,${0.05 + r() * 0.06})`;
      g.lineWidth = 8 + r() * 12;
      g.beginPath();
      const y = cy - 46 + k * 11;
      g.moveTo(cx - 54, y + (r() - 0.5) * 8);
      g.bezierCurveTo(cx - 20, y - 14 + r() * 28, cx + 20, y - 14 + r() * 28, cx + 54, y + (r() - 0.5) * 8);
      g.stroke();
    }
  });
  // trodden chewing gum and black scuffs
  cell(DECAL.gum[0], (cx, cy) => {
    for (let k = 0; k < 9; k++) {
      g.fillStyle = `rgba(${22 + r() * 18},${20 + r() * 16},${18 + r() * 14},${0.55 + r() * 0.3})`;
      blob(g, cx + (r() - 0.5) * 100, cy + (r() - 0.5) * 100, 2.5 + r() * 4, r, 6, 0.3);
      g.fill();
    }
    g.lineCap = 'round';
    for (let k = 0; k < 5; k++) {
      g.strokeStyle = `rgba(20,20,20,${0.16 + r() * 0.16})`;
      g.lineWidth = 1.5 + r() * 2.5;
      const x = cx + (r() - 0.5) * 80, y = cy + (r() - 0.5) * 80, a = r() * 3.14, l = 10 + r() * 22;
      g.beginPath();
      g.moveTo(x, y);
      g.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l);
      g.stroke();
    }
  });
  // wet patches: white = wet (used as coverage); puddled in lobes, thin at the edge
  for (const i of DECAL.wet)
    cell(i, (cx, cy) => {
      for (let k = 0; k < 16; k++) {
        const a = r() * 6.28, d = r() * 30, rr = 12 + r() * 24;
        const x = cx + Math.cos(a) * d, y = cy + Math.sin(a) * d;
        const gr = g.createRadialGradient(x, y, 0, x, y, rr);
        gr.addColorStop(0, 'rgba(255,255,255,0.9)');
        gr.addColorStop(0.75, 'rgba(255,255,255,0.7)');
        gr.addColorStop(1, 'rgba(255,255,255,0)');
        g.fillStyle = gr;
        g.fillRect(x - rr, y - rr, rr * 2, rr * 2);
      }
    });
  // access cover: a recessed steel tray 90 cm square with the floor tile laid in it, a 12 mm steel
  // edge, lifting keyholes at two corners (2024 (09), middle of the ochre field)
  {
    const x = 2 * C, y = 2 * C, w = 2 * C;
    g.fillStyle = '#8f8f8a';
    g.fillRect(x + 2, y + 2, w - 4, w - 4);
    g.fillStyle = '#4c443a';
    g.fillRect(x + 7, y + 7, w - 14, w - 14);
    const s = (w - 16) / 3;
    for (let j = 0; j < 3; j++)
      for (let i = 0; i < 3; i++) {
        const v = (r() - 0.5) * 18;
        g.fillStyle = `rgb(${170 + v},${146 + v},${102 + v})`;
        g.fillRect(x + 9 + i * s, y + 9 + j * s, s - 2.5, s - 2.5);
      }
    g.strokeStyle = 'rgba(40,36,30,0.75)';
    g.lineWidth = 1.5;
    g.strokeRect(x + 2.5, y + 2.5, w - 5, w - 5);
    for (const [kx, ky] of [[x + 16, y + 16], [x + w - 16, y + w - 16]]) {
      g.fillStyle = '#b9b9b2';
      g.beginPath();
      g.arc(kx, ky, 7, 0, 6.3);
      g.fill();
      g.fillStyle = '#1a1a18';
      g.fillRect(kx - 4, ky - 1.5, 8, 3);
    }
    for (let k = 0; k < 30; k++) {
      g.fillStyle = `rgba(40,30,20,${0.05 + r() * 0.08})`;
      blob(g, x + r() * w, y + r() * w, 4 + r() * 14, r, 6, 0.4);
      g.fill();
    }
  }
  // floor traps: a 15 cm square stainless grating in a tile, and a round brass clean-out cap
  cell(DECAL.trap[0], (cx, cy) => {
    g.fillStyle = '#a9aba8';
    g.fillRect(cx - 60, cy - 60, 120, 120);
    g.fillStyle = '#1a1917';
    for (let j = 0; j < 7; j++) for (let i = 0; i < 7; i++) g.fillRect(cx - 50 + i * 15, cy - 50 + j * 15, 9, 9);
    g.strokeStyle = '#6b6d6a';
    g.lineWidth = 3;
    g.strokeRect(cx - 59, cy - 59, 118, 118);
    for (const [sx, sy] of [[-52, -52], [52, 52], [52, -52], [-52, 52]]) {
      g.fillStyle = '#5c5e5b';
      g.beginPath();
      g.arc(cx + sx, cy + sy, 3, 0, 6.3);
      g.fill();
    }
  });
  cell(DECAL.trap[1], (cx, cy) => {
    g.fillStyle = '#a58a4a';
    g.beginPath();
    g.arc(cx, cy, 58, 0, 6.3);
    g.fill();
    g.strokeStyle = '#6e5a2c';
    g.lineWidth = 4;
    g.stroke();
    g.fillStyle = '#7d6634';
    g.fillRect(cx - 20, cy - 20, 40, 40);
    g.strokeStyle = 'rgba(40,30,12,0.5)';
    g.lineWidth = 2;
    for (let k = 1; k < 4; k++) {
      g.beginPath();
      g.arc(cx, cy, 58 - k * 8, 0, 6.3);
      g.stroke();
    }
  });
  // heel and sole scuffs: short dark curved strokes where shoes twist and drag, over a faint grey
  // haze of rubbed glaze (2024 (02), (05): the queueing strips in front of the busy stalls)
  for (const i of DECAL.scuff)
    cell(i, (cx, cy) => {
      const haze = g.createRadialGradient(cx, cy, 6, cx, cy, 60);
      haze.addColorStop(0, 'rgba(70,66,60,0.06)');
      haze.addColorStop(1, 'rgba(70,66,60,0)');
      g.fillStyle = haze;
      g.fillRect(cx - 64, cy - 64, 128, 128);
      const n = 10 + Math.floor(r() * 14);
      for (let k = 0; k < n; k++) {
        const x = cx + (r() - 0.5) * 100, y = cy + (r() - 0.5) * 100;
        const a = r() * 6.28, l = 6 + r() * 22, bend = (r() - 0.5) * 0.9;
        g.strokeStyle = `rgba(${18 + r() * 20},${16 + r() * 16},${14 + r() * 12},${0.25 + r() * 0.45})`;
        g.lineWidth = 0.8 + r() * 2.4;
        g.lineCap = 'round';
        g.beginPath();
        g.moveTo(x, y);
        g.quadraticCurveTo(x + Math.cos(a + bend) * l * 0.5, y + Math.sin(a + bend) * l * 0.5, x + Math.cos(a) * l, y + Math.sin(a) * l);
        g.stroke();
      }
    });
  // cracked and chipped tiles: hairline cracks across a 30 cm tile, a chipped corner showing grey bed
  for (const i of DECAL.crack)
    cell(i, (cx, cy) => {
      g.strokeStyle = 'rgba(30,24,18,0.75)';
      g.lineWidth = 1.1;
      for (let k = 0; k < 2 + Math.floor(r() * 2); k++) {
        let x = cx + (r() - 0.5) * 120, y = cy - 62;
        if (r() < 0.5) [x, y] = [cx - 62, cy + (r() - 0.5) * 120];
        const ang = Math.atan2(cy - y, cx - x) + (r() - 0.5) * 0.8;
        g.beginPath();
        g.moveTo(x, y);
        for (let t = 0; t < 9; t++) {
          x += Math.cos(ang + (r() - 0.5) * 0.9) * 14;
          y += Math.sin(ang + (r() - 0.5) * 0.9) * 14;
          g.lineTo(x, y);
        }
        g.stroke();
      }
      // a chipped corner: the glaze gone, the grey bed showing, dirt in it
      const qx = cx + (r() < 0.5 ? -1 : 1) * 56, qy = cy + (r() < 0.5 ? -1 : 1) * 56;
      g.fillStyle = 'rgba(118,112,100,0.9)';
      blob(g, qx, qy, 9 + r() * 8, r, 7, 0.5);
      g.fill();
      g.fillStyle = 'rgba(50,42,34,0.5)';
      blob(g, qx, qy, 5 + r() * 4, r, 6, 0.5);
      g.fill();
    });
  // rubbed glaze: a pale matt haze (white = lighter, drawn at low strength)
  cell(DECAL.haze[0], (cx, cy) => {
    for (let k = 0; k < 10; k++) {
      const x = cx + (r() - 0.5) * 50, y = cy + (r() - 0.5) * 50, rr = 24 + r() * 36;
      const gr = g.createRadialGradient(x, y, 0, x, y, rr);
      gr.addColorStop(0, 'rgba(226,222,210,0.07)');
      gr.addColorStop(1, 'rgba(226,222,210,0)');
      g.fillStyle = gr;
      g.fillRect(x - rr, y - rr, rr * 2, rr * 2);
    }
  });
  // dusty shoe prints: soles with a tread of bars, heels, walking one way
  cell(DECAL.prints[0], (cx, cy) => {
    for (let k = 0; k < 5; k++) {
      const x = cx - 40 + k * 20 + (r() - 0.5) * 6, y = cy + (k % 2 ? 14 : -14);
      g.save();
      g.translate(x, y);
      g.rotate(Math.PI / 2 + (r() - 0.5) * 0.3);
      g.fillStyle = `rgba(60,50,40,${0.12 + r() * 0.12})`;
      for (let b = 0; b < 6; b++) g.fillRect(-6, -14 + b * 3.2, 12, 1.6);
      g.fillRect(-5, 7, 10, 7);
      g.restore();
    }
  });
  // litter: a paper straw wrapper and tissue scraps; a squashed tissue; a red chilli-sauce packet
  cell(DECAL.litter[0], (cx, cy) => {
    g.save();
    g.translate(cx, cy);
    g.rotate(r() * 3);
    g.fillStyle = 'rgba(244,242,236,0.95)';
    g.fillRect(-34, -2, 68, 4);
    g.fillRect(-36, -1.5, 6, 3);
    g.fillStyle = 'rgba(200,40,40,0.8)';
    g.fillRect(-20, -2, 2, 4);
    g.fillRect(4, -2, 2, 4);
    g.restore();
    for (let k = 0; k < 4; k++) {
      g.fillStyle = 'rgba(250,250,246,0.9)';
      blob(g, cx + (r() - 0.5) * 80, cy + (r() - 0.5) * 80, 3 + r() * 5, r, 7, 0.6);
      g.fill();
    }
  });
  cell(DECAL.litter[1], (cx, cy) => {
    // a used tissue, crumpled: white with grey folds
    g.fillStyle = 'rgba(248,247,243,0.97)';
    blob(g, cx, cy, 22, r, 11, 0.35);
    g.fill();
    g.strokeStyle = 'rgba(150,146,140,0.6)';
    g.lineWidth = 1;
    for (let k = 0; k < 9; k++) {
      g.beginPath();
      const a = r() * 6.28;
      g.moveTo(cx + Math.cos(a) * 3, cy + Math.sin(a) * 3);
      g.lineTo(cx + Math.cos(a + 0.4) * (12 + r() * 9), cy + Math.sin(a + 0.4) * (12 + r() * 9));
      g.stroke();
    }
  });
  cell(DECAL.litter[2], (cx, cy) => {
    // a torn sauce sachet and a dropped rubber band
    g.save();
    g.translate(cx - 14, cy);
    g.rotate(0.4);
    g.fillStyle = 'rgba(196,32,26,0.95)';
    g.fillRect(-14, -9, 28, 18);
    g.fillStyle = 'rgba(250,240,220,0.9)';
    g.fillRect(-8, -4, 16, 8);
    g.restore();
    g.strokeStyle = 'rgba(200,150,40,0.9)';
    g.lineWidth = 1.5;
    g.beginPath();
    g.ellipse(cx + 24, cy + 14, 9, 6, 0.6, 0, 6.3);
    g.stroke();
  });
  const t = tex(g.canvas, true);
  t.anisotropy = 4;
  return t;
}

export interface FloorMark {
  x: number;
  z: number;
  /** size in metres */
  s: number;
  rot: number;
  cell: number;
  /** cells spanned (the access cover is 2) */
  span?: number;
  wet?: boolean;
  /** 0..1 strength of a dry mark */
  a?: number;
}

/**
 * Where the marks are, authored from how a hall is used: grease at the foot of every cooked-food
 * stall, heaviest at the fry stalls; wash-down wet beside the drains and at the drinks stalls; spills
 * under the tables; mop swirls in the walking lanes; gum where people stand and queue; an access
 * cover in each half of each aisle; floor traps along the kitchens' drain line.
 */
export function hallFloorMarks(
  P: HallPlan,
  stalls: { x: number; z: number; facing: number; fry: boolean; wet: boolean; open: boolean }[],
  tables: { x: number; z: number }[],
  queues: { x: number; z: number; dir: number; len: number }[] = []
): FloorMark[] {
  const out: FloorMark[] = [];
  // a second stream for the added marks, so the marks above keep their places
  const q = lcg(4242);
  const qpick = <T>(a: readonly T[]) => a[Math.floor(q() * a.length)];
  for (const s of stalls) {
    if (!s.open) continue;
    // where customers stand to order: scuffs and rubbed glaze in front of every open counter
    for (let k = 0; k < 2; k++) out.push({ x: s.x + s.facing * (0.45 + q() * 0.6), z: s.z + (q() - 0.5) * 1.6, s: 0.55 + q() * 0.4, rot: q() * 6.28, cell: qpick(DECAL.scuff), a: 0.8 + q() * 0.2 });
    out.push({ x: s.x + s.facing * (0.6 + q() * 0.3), z: s.z + (q() - 0.5) * 0.8, s: 1.1 + q() * 0.5, rot: q() * 6.28, cell: DECAL.haze[0], a: 1 });
    if (q() < 0.18) out.push({ x: s.x + s.facing * (0.15 + Math.floor(q() * 3) * 0.3), z: s.z + (Math.floor(q() * 6) - 3) * 0.3 + 0.15, s: 0.3, rot: Math.floor(q() * 4) * Math.PI / 2, cell: qpick(DECAL.crack), a: 0.9 });
    if (q() < 0.35) out.push({ x: s.x + s.facing * (0.3 + q() * 1.2), z: s.z + (q() - 0.5) * 1.8, s: 0.22 + q() * 0.12, rot: q() * 6.28, cell: qpick(DECAL.litter), a: 1 });
  }
  // the queue lines themselves: worn down the middle, scuffed every pace, a few cracked tiles
  for (const Q of queues) {
    for (let d = 0; d < Q.len; d += 0.45 + q() * 0.3) {
      const x = Q.x + (q() - 0.5) * 0.35, z = Q.z + Q.dir * d;
      out.push({ x, z, s: 0.5 + q() * 0.35, rot: q() * 6.28, cell: qpick(DECAL.scuff), a: 0.85 + q() * 0.15 });
      if (q() < 0.5) out.push({ x, z: z + Q.dir * 0.2, s: 0.9 + q() * 0.4, rot: q() * 6.28, cell: DECAL.haze[0], a: 1 });
    }
    out.push({ x: Q.x + (q() - 0.5) * 0.6, z: Q.z + Q.dir * Q.len * q(), s: 0.3, rot: Math.floor(q() * 4) * Math.PI / 2, cell: qpick(DECAL.crack), a: 0.85 });
    out.push({ x: Q.x + 0.4, z: Q.z + Q.dir * Q.len * 0.5, s: 0.9, rot: Q.dir > 0 ? Math.PI / 2 : -Math.PI / 2, cell: DECAL.prints[0], a: 0.8 });
  }
  // litter under and between tables, prints across the lanes
  for (const t of tables) {
    if (q() < 0.3) out.push({ x: t.x + (q() - 0.5) * 1.8, z: t.z + (q() - 0.5) * 1.8, s: 0.2 + q() * 0.14, rot: q() * 6.28, cell: qpick(DECAL.litter), a: 1 });
    if (q() < 0.12) out.push({ x: t.x + (q() - 0.5) * 2.4, z: t.z + (q() - 0.5) * 2.4, s: 0.8 + q() * 0.3, rot: q() * 6.28, cell: DECAL.prints[0], a: 0.6 + q() * 0.3 });
    if (q() < 0.05) out.push({ x: Math.round((t.x + (q() - 0.5) * 2) / TILE) * TILE + TILE / 2, z: Math.round((t.z + (q() - 0.5) * 2) / TILE) * TILE + TILE / 2, s: 0.3, rot: Math.floor(q() * 4) * Math.PI / 2, cell: qpick(DECAL.crack), a: 0.8 });
  }
  const r = lcg(2024);
  const pick = <T>(a: readonly T[]) => a[Math.floor(r() * a.length)];
  for (const s of stalls) {
    if (!s.open) {
      if (r() < 0.3) out.push({ x: s.x + s.facing * (0.5 + r() * 0.4), z: s.z + (r() - 0.5) * 1.4, s: 0.5 + r() * 0.4, rot: r() * 6.28, cell: pick(DECAL.grease), a: 0.5 });
      continue;
    }
    const n = s.fry ? 3 : 2;
    for (let k = 0; k < n; k++)
      out.push({ x: s.x + s.facing * (0.45 + r() * 0.7), z: s.z + (r() - 0.5) * 1.9, s: 0.55 + r() * (s.fry ? 0.75 : 0.5), rot: r() * 6.28, cell: pick(DECAL.grease), a: s.fry ? 1 : 0.7 });
    if (s.wet || r() < 0.3) out.push({ x: s.x + s.facing * (0.5 + r() * 0.5), z: s.z + (r() - 0.5) * 1.5, s: 0.8 + r() * 0.9, rot: r() * 6.28, cell: pick(DECAL.wet), wet: true });
    if (r() < 0.5) out.push({ x: s.x + s.facing * (0.9 + r() * 0.6), z: s.z + (r() - 0.5) * 1.6, s: 0.5 + r() * 0.3, rot: r() * 6.28, cell: DECAL.gum[0], a: 0.9 });
    // inside the stall, at the wash-up end
    out.push({ x: s.x - s.facing * (0.9 + r() * 1.2), z: s.z + (r() - 0.5) * 1.2, s: 0.8 + r() * 0.7, rot: r() * 6.28, cell: pick(DECAL.wet), wet: true });
    if (r() < 0.25) out.push({ x: s.x - s.facing * (1.5 + r() * 0.8), z: s.z + (r() - 0.5) * 1.2, s: 0.16, rot: 0, cell: DECAL.trap[0] });
  }
  for (const t of tables) {
    if (r() < 0.42) out.push({ x: t.x + (r() - 0.5) * 1.3, z: t.z + (r() - 0.5) * 1.3, s: 0.35 + r() * 0.4, rot: r() * 6.28, cell: pick(DECAL.spill), a: 0.8 });
    if (r() < 0.2) out.push({ x: t.x + (r() - 0.5) * 1.6, z: t.z + (r() - 0.5) * 1.6, s: 0.45 + r() * 0.3, rot: r() * 6.28, cell: DECAL.gum[0], a: 0.8 });
    if (r() < 0.07) out.push({ x: t.x + (r() - 0.5) * 1.2, z: t.z + (r() - 0.5) * 1.2, s: 0.5 + r() * 0.5, rot: r() * 6.28, cell: pick(DECAL.wet), wet: true });
  }
  for (const sx of [-1, 1])
    for (const sz of [-1, 1]) {
      for (let z = P.rowStart + 1.5; z < P.rowEnd; z += 2.2 + r() * 2.4) {
        const lane = pick([P.aisle, P.inner + 0.8, P.outer - 0.8]);
        out.push({ x: sx * (lane + (r() - 0.5) * 0.5), z: sz * z, s: 1.3 + r() * 0.9, rot: r() < 0.5 ? 0 : Math.PI / 2 + (r() - 0.5) * 0.4, cell: DECAL.mop[0], a: 0.9 });
      }
      // one access cover per quarter, on the tile grid in the walking lane; a brass cap near it
      const cz = Math.round((P.rowStart + 9.3 + r() * 8) / TILE) * TILE, cx = Math.round(P.aisle / TILE) * TILE;
      out.push({ x: sx * cx, z: sz * cz, s: 0.9, rot: 0, cell: DECAL.cover, span: 2 });
      out.push({ x: sx * (cx + 0.45), z: sz * (cz + 6.15), s: 0.14, rot: 0, cell: DECAL.trap[1] });
    }
  // the cross aisle and both ends: everybody's wet shoes on a rainy day
  for (let k = 0; k < 10; k++) out.push({ x: (r() - 0.5) * 2 * (P.outer - 1), z: (r() < 0.5 ? -1 : 1) * (P.rowEnd + 0.8 + r() * 2.2), s: 0.9 + r() * 1.2, rot: r() * 6.28, cell: pick(DECAL.wet), wet: true });
  for (let k = 0; k < 6; k++) out.push({ x: (r() < 0.5 ? -1 : 1) * (P.inner + 0.6 + r() * (P.outer - P.inner - 1.2)), z: (r() - 0.5) * 2 * (P.rowStart - 0.4), s: 0.7 + r() * 0.8, rot: r() * 6.28, cell: pick(DECAL.mop), a: 0.8 });
  return out;
}

/** Merge marks into two geometries (dry marks and covers; wet patches). y = 0; uv into the decal atlas. */
export function floorMarkGeometry(marks: FloorMark[], wet: boolean): THREE.BufferGeometry {
  const pos: number[] = [], uv: number[] = [], col: number[] = [], idx: number[] = [], nrm: number[] = [];
  for (const m of marks) {
    if (!!m.wet !== wet) continue;
    const span = m.span ?? 1;
    const cx = m.cell % 4, cy = Math.floor(m.cell / 4);
    const u0 = cx / 4 + 0.004, u1 = (cx + span) / 4 - 0.004, v0 = 1 - cy / DECAL_ROWS - 0.002, v1 = 1 - (cy + span) / DECAL_ROWS + 0.002;
    const c = Math.cos(m.rot) * m.s * 0.5, s = Math.sin(m.rot) * m.s * 0.5;
    const b = pos.length / 3;
    for (const [dx, dz, u, v] of [[-1, -1, u0, v0], [1, -1, u1, v0], [1, 1, u1, v1], [-1, 1, u0, v1]] as [number, number, number, number][]) {
      pos.push(m.x + dx * c - dz * s, 0, m.z + dx * s + dz * c);
      uv.push(u, v);
      nrm.push(0, 1, 0);
      const a = m.a ?? 1;
      col.push(a, a, a);
    }
    idx.push(b, b + 3, b + 2, b, b + 2, b + 1);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(idx);
  g.name = wet ? 'mxFloorWet' : 'mxFloorMarks';
  return g;
}

/** Dry marks and covers: the atlas's own colours, alpha-blended just above the tile. */
export function floorMarkMaterial(decals: THREE.Texture): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial({ map: decals, transparent: true, roughness: 0.6, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -5, polygonOffsetUnits: -5 });
  // the vertex colour is the mark's strength, not a tint
  m.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 color;\nvarying float vMark;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvMark = color.r;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vMark;').replace('#include <map_fragment>', '#include <map_fragment>\ndiffuseColor.a *= vMark;');
  };
  m.customProgramCacheKey = () => 'mxFloorMark';
  m.name = 'mxFloorMarks';
  return m;
}

/** Wet patches: the tile shows through darker and mirror-smooth; coverage from the atlas alpha. */
export function floorWetMaterial(decals: THREE.Texture): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial({ color: '#2b2219', alphaMap: decals, transparent: true, opacity: 0.26, roughness: 0.05, metalness: 0, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -6, polygonOffsetUnits: -6 });
  m.name = 'mxFloorWet';
  return m;
}

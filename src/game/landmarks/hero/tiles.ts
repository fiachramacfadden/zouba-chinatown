import * as THREE from 'three';

/**
 * Roof-tile prototypes, each one rigid piece in its own frame: x across the row, y the roof normal,
 * z down the slope (the exposed lower end at z = 0, the body running up-slope to -z). uv point into
 * the glaze atlas (tools/workshop/bake/recipes/heroTemple.ts):
 *   cover tile  u 0..0.5 round the half-round, v 0..1 along it
 *   pan tile    u 0.5..1, v 0.5..1
 *   end disc    u 0.5..0.75, v 0.25..0.5 (Sanskrit OM in a ring of beads)
 *   drip tile   u 0.75..1, v 0.25..0.5
 *   ridge       u 0.5..1, v 0..0.25
 *
 * Sizes: Japanese Asuka-type temple tiles (the temple's roofs are tiled from Nara): cover tile
 * 0.16 m across, rows 0.30 m apart, courses 0.25 m. A tile scale shrinks them for small roofs.
 */
export function TILE(scale = 1) {
  return { pitch: 0.3 * scale, step: 0.25 * scale, r: 0.08 * scale };
}

interface G { pos: number[]; uv: number[]; idx: number[] }
const newG = (): G => ({ pos: [], uv: [], idx: [] });
function quadStrip(g: G, rows: [number, number, number, number, number][][]) {
  // rows of [x, y, z, u, v]; connect consecutive rows
  const base = g.pos.length / 3, nc = rows[0].length;
  for (const r of rows) for (const [x, y, z, u, v] of r) { g.pos.push(x, y, z); g.uv.push(u, v); }
  for (let i = 0; i < rows.length - 1; i++)
    for (let j = 0; j < nc - 1; j++) {
      const a = base + i * nc + j, b = a + 1, c = a + nc, d = c + 1;
      g.idx.push(a, b, c, b, d, c);
    }
}
function done(g: G, s: number): THREE.BufferGeometry {
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.Float32BufferAttribute(g.pos.map((v) => v * s), 3));
  out.setAttribute('uv', new THREE.Float32BufferAttribute(g.uv, 2));
  out.setIndex(g.idx);
  out.computeVertexNormals();
  // the outward side must face +y on average (flip if built the other way)
  return out;
}

const BASE = 0.028; // the cover tile's axis sits this far above the deck (on the pans' edges)

function coverBody(g: G, step: number, r: number, t: number, SEG = 6) {
  // outer half-round, exposed part (z 0..-step) then the shoulder and the tongue under the next tile
  const ring = (z: number, rr: number, v: number) => Array.from({ length: SEG + 1 }, (_, i) => {
    const a = Math.PI - (Math.PI * i) / SEG; // left to right over the top
    return [rr * Math.cos(a), BASE + rr * Math.sin(a), z, (i / SEG) * 0.5, v] as [number, number, number, number, number];
  });
  // slight swell to the lower end (the tiles are thrown thicker at the mouth)
  quadStrip(g, [ring(0, r * 1.02, 0.0), ring(-step, r * 0.995, 0.98)]);
  // the lower end: annulus of the tile's thickness
  const nc0 = SEG + 1;
  void nc0;
  const ann: [number, number, number, number, number][][] = [ring(0, r * 1.02, 0.0).map((p) => [p[0], p[1], p[2], p[3], 0.0]), ring(0, r - t, 0.0).map((p) => [p[0], p[1], p[2], p[3], 0.02])];
  const base = g.pos.length / 3, nc = SEG + 1;
  for (const row of ann) for (const [x, y, z, u, v] of row) { g.pos.push(x, y, z); g.uv.push(u, v); }
  for (let j = 0; j < nc - 1; j++) { const a = base + j, b = a + 1, c = a + nc, d = c + 1; g.idx.push(a, c, b, b, c, d); }
}

export function coverTile(scale = 1, seg = 6): THREE.BufferGeometry {
  const { step, r } = TILE(1);
  const g = newG();
  coverBody(g, step, r, 0.014, seg);
  return done(g, scale);
}

/** eave cover tile with its end disc */
export function coverTileEnd(scale = 1, part: 'all' | 'body' | 'disc' = 'all'): THREE.BufferGeometry {
  const { step, r } = TILE(1);
  const g = newG();
  if (part !== 'disc') coverBody(g, step, r, 0.014);
  if (part === 'body') return done(g, scale);
  // end disc: face, rim, back; slightly larger than the tile, tilted a hair forward
  const R = r * 1.08, th = 0.022, n = 12;
  const cy = BASE + 0.004;
  const face = g.pos.length / 3;
  g.pos.push(0, cy, 0.018); g.uv.push(0.625, 0.375);
  for (let i = 0; i <= n; i++) {
    const a = (i / n) * Math.PI * 2;
    g.pos.push(R * Math.cos(a), cy + R * Math.sin(a), 0.018);
    g.uv.push(0.625 + 0.125 * 0.94 * Math.cos(a), 0.375 + 0.125 * 0.94 * Math.sin(a));
  }
  for (let i = 0; i < n; i++) g.idx.push(face, face + 1 + i, face + 2 + i);
  // rim (cylinder side)
  const rim = g.pos.length / 3;
  for (let i = 0; i <= n; i++) {
    const a = (i / n) * Math.PI * 2;
    for (const z of [0.018, 0.018 - th]) { g.pos.push(R * Math.cos(a), cy + R * Math.sin(a), z); g.uv.push(0.625 + 0.112 * Math.cos(a), 0.375 + 0.112 * Math.sin(a)); }
  }
  for (let i = 0; i < n; i++) { const a = rim + i * 2, b = a + 1, c = a + 2, d = a + 3; g.idx.push(a, b, c, b, d, c); }
  return done(g, scale);
}

function panBody(g: G, w: number, len: number, sag: number, t: number) {
  const N = 4;
  const row = (z: number, v: number, lift = 0) => Array.from({ length: N + 1 }, (_, i) => {
    const x = -w / 2 + (w * i) / N;
    const y = 0.012 + lift + sag * (2 * Math.abs(x) / w) ** 2;
    return [x, y, z, 0.5 + 0.5 * (i / N), 0.5 + 0.5 * v] as [number, number, number, number, number];
  });
  quadStrip(g, [row(0, 0), row(-len, 1, 0.008)]);
  // front edge
  const top = row(0, 0), bot = top.map((p) => [p[0], p[1] - t, p[2], p[3], 0.5] as [number, number, number, number, number]);
  quadStrip(g, [bot, top]);
}

export function panTile(scale = 1): THREE.BufferGeometry {
  const { pitch, step } = TILE(1);
  const g = newG();
  panBody(g, pitch * 1.02, step * 1.4, 0.02, 0.016);
  return done(g, scale);
}

/** eave pan tile with its hanging drip apron (pointed, lobed: dripOutline in the bake recipe) */
export function dripTile(scale = 1): THREE.BufferGeometry {
  const { pitch, step } = TILE(1);
  const g = newG();
  panBody(g, pitch * 1.02, step * 1.4, 0.02, 0.016);
  const w = pitch * 0.92, h = 0.13, N = 8;
  const ang = 1.05; // the apron hangs about 60 degrees below the tile plane
  const outline = (x01: number) => { const t = Math.abs(x01 - 0.5) * 2; return 0.04 + 0.5 * t + 0.07 * Math.sin(t * Math.PI * 2) * (1 - t); };
  const P = (x01: number, y01: number) => {
    const x = -w / 2 + w * x01, d = h * (1 - y01); // distance down the apron from its top edge
    return [x, 0.01 - d * Math.sin(ang), 0.012 + d * Math.cos(ang) * 0.35] as [number, number, number];
  };
  for (const side of [0, 1]) {
    const base = g.pos.length / 3;
    for (let i = 0; i <= N; i++) {
      const x01 = i / N, yb = outline(x01);
      for (const y01 of [yb, 1]) {
        const [x, y, z] = P(x01, y01);
        g.pos.push(x, y, z + (side ? -0.016 : 0));
        g.uv.push(0.75 + 0.25 * x01, 0.25 + 0.25 * y01);
      }
    }
    for (let i = 0; i < N; i++) {
      const a = base + i * 2, b = a + 1, c = a + 2, d = a + 3;
      if (side) g.idx.push(a, b, c, b, d, c); else g.idx.push(a, c, b, b, c, d);
    }
  }
  return done(g, scale);
}

/**
 * Ridge segment, 0.42 m long along +z, cross-section for a 0.8 m ridge body: a course of tiles laid
 * across (the throat), three stacked courses of flat ridge tiles, each set back, and a half-round
 * cap. The atlas's ridge region (joints included) wraps the profile.
 */
export function ridgeSegment(): THREE.BufferGeometry {
  const prof: [number, number][] = [
    [-0.3, 0.0], [-0.3, 0.09], [-0.27, 0.1], [-0.26, 0.2], [-0.24, 0.21], [-0.24, 0.31], [-0.22, 0.32], [-0.22, 0.43], [-0.2, 0.44],
    [-0.2, 0.52], [-0.16, 0.54], [-0.13, 0.62], [-0.08, 0.68], [0, 0.7], [0.08, 0.68], [0.13, 0.62], [0.16, 0.54], [0.2, 0.52],
    [0.2, 0.44], [0.22, 0.43], [0.22, 0.32], [0.24, 0.31], [0.24, 0.21], [0.26, 0.2], [0.27, 0.1], [0.3, 0.09], [0.3, 0.0],
  ];
  const L = 0.42;
  const len: number[] = [0];
  for (let i = 1; i < prof.length; i++) len.push(len[i - 1] + Math.hypot(prof[i][0] - prof[i - 1][0], prof[i][1] - prof[i - 1][1]));
  const tot = len[len.length - 1];
  const g = newG();
  const rows: [number, number, number, number, number][][] = [];
  for (const z of [0, L]) rows.push(prof.map(([x, y], i) => [x, y, i] as [number, number, number]).reverse().map(([x, y, i]) => [x, y, z, 0.5 + 0.5 * (z / L) * 0.4 + 0.02, 0.25 * (len[i] / tot)]));
  quadStrip(g, rows);
  return done(g, 1);
}

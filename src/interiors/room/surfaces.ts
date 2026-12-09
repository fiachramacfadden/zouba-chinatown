// The repeating surfaces a traditional shop room is made of, painted per texel (bake.ts). Each is
// made once and shared by every room that asks for it; release() when the room goes.
//   plaster   emulsion over hand-floated plaster: roller stipple, a slow wave, laps of sheen
//   wallTile  10 cm glazed wall tiles, each a little out of plane so lamps break across them
//   planks    timber-look floor planks, 15 cm by 90 cm, bevelled joints, grain you can follow
//   quarry    20 cm unglazed floor tiles in a wide grout (tinted by vertex colour: grey, terracotta)
import { bakeTile, type Surf } from './bake';
import { fbm, hash2, mix, smooth, vnoise2 } from './noise';

const live = new Map<string, { s: Surf; n: number }>();
function shared(key: string, make: () => Surf): Surf {
  let e = live.get(key);
  if (!e) live.set(key, (e = { s: make(), n: 0 }));
  e.n++;
  return e.s;
}
/** Give a shared surface back; its textures are freed when no room holds it. */
export function releaseSurf(s: Surf) {
  for (const [k, e] of live)
    if (e.s === s && --e.n <= 0) {
      s.map.dispose();
      s.normal.dispose();
      live.delete(k);
    }
}

export const plaster = (size = 512) =>
  shared('plaster' + size, () =>
    bakeTile('plaster', size, 1.6, (u, v, p) => {
      const wave = fbm(u, v, 3, 3, 1), stip = fbm(u, v, 96, 2, 2, 0.6), trowel = vnoise2(u * 6, v * 14, 6, 14, 3);
      // vertical roller laps: a faint change of sheen every 23 cm or so
      const lap = smooth(0.42, 0.5, Math.abs(((u * 7 + 0.3 * fbm(u, v, 4, 2, 7)) % 1) - 0.5));
      const k = 0.955 + 0.035 * wave + 0.02 * (stip - 0.5) + 0.012 * (trowel - 0.5);
      p.r = 0.9 * k;
      p.g = 0.888 * k;
      p.b = 0.858 * k;
      p.h = 0.0012 * wave + 0.0005 * trowel + 0.00022 * stip;
      p.rough = 0.8 + 0.1 * (stip - 0.5) - 0.07 * lap + 0.05 * (wave - 0.5);
    })
  );

export const wallTile = (size = 512) =>
  shared('wallTile' + size, () => {
    const N = 6; // tiles across the repeat (0.6 m)
    return bakeTile('wallTile', size, 0.6, (u, v, p) => {
      const tx = u * N, ty = v * N, ix = Math.floor(tx), iy = Math.floor(ty), fx = tx - ix, fy = ty - iy;
      const e = Math.min(fx, 1 - fx, fy, 1 - fy); // distance to the tile edge, in tiles
      const grout = 1 - smooth(0.012, 0.022, e);
      const lip = smooth(0.022, 0.07, e); // the glaze rolls over the edge
      const r1 = hash2(ix, iy, 11), r2 = hash2(ix, iy, 12), r3 = hash2(ix, iy, 13);
      const craze = fbm(u, v, 40, 2, 5);
      const tone = 0.9 + 0.035 * r3 + 0.012 * (craze - 0.5);
      const gr = 0.7 + 0.1 * fbm(u, v, 64, 2, 8);
      p.r = mix(0.975 * tone, gr * 0.98, grout);
      p.g = mix(0.972 * tone, gr * 0.96, grout);
      p.b = mix(0.955 * tone, gr * 0.9, grout);
      // each tile is a plane a hair out of true, pillowed at the edges; the grout sits back
      p.h = mix(0.0009 * (r1 - 0.5) * (fx - 0.5) * 2 + 0.0009 * (r2 - 0.5) * (fy - 0.5) * 2 + 0.0004 * lip + 0.00008 * craze, -0.0011, grout);
      p.rough = mix(0.11 + 0.07 * craze + 0.05 * r3, 0.92, grout);
    });
  });

export const planks = (size = 512) =>
  shared('planks' + size, () => {
    const NX = 8, M = 1.2; // 8 planks of 15 cm across 1.2 m, each 1.2 m long, joints staggered
    return bakeTile('planks', size, M, (u, v, p) => {
      const ix = Math.floor(u * NX), fx = u * NX - ix;
      const off = hash2(ix, 0, 31);
      const tv = v + off, iv = Math.floor(tv), fv = tv - iv;
      const id = hash2(ix, 3, 37), id2 = hash2(ix, 5, 41);
      void iv;
      // grain: fine lines down the plank, bent round a cathedral figure on some, with open pores
      const gu = fx - 0.5 + 0.25 * (id - 0.5);
      const fig = id2 > 0.5 ? Math.sin(gu * gu * 70 + fv * 4 + id * 9) : Math.sin(gu * 9 + id * 5) * 0.4;
      const line = vnoise2(u * 300 + fig * 2.2 + id * 50, v * 5 + id * 7, 300, 5, 3);
      const fine = vnoise2(u * 640 + fig * 3 + id * 90, v * 16, 640, 16, 4);
      const pores = vnoise2(u * 512 + id * 31, v * 70, 512, 70, 6);
      const cloud = fbm(u, v, 4, 3, 9);
      const jx = (Math.min(fx, 1 - fx) / NX) * M, jv = Math.min(fv, 1 - fv) * M; // metres to the joint
      const joint = 1 - smooth(0.0005, 0.002, Math.min(jx, jv));
      const tone = 0.93 + 0.13 * (id - 0.5) + 0.06 * (cloud - 0.5);
      const g = 1 - 0.13 * smooth(0.5, 0.9, line) - 0.09 * (fine - 0.5) - 0.1 * smooth(0.72, 0.95, pores) + 0.03 * fig;
      p.r = mix(0.705 * tone * g, 0.19, joint * 0.8);
      p.g = mix(0.545 * tone * g, 0.13, joint * 0.8);
      p.b = mix(0.385 * tone * (g - 0.015), 0.09, joint * 0.8);
      p.h = -0.0005 * joint + 0.00007 * (line - 0.5) + 0.00005 * (fine - 0.5) - 0.00008 * smooth(0.72, 0.95, pores);
      p.rough = mix(0.36 + 0.1 * (line - 0.5) + 0.08 * (fine - 0.5) + 0.14 * smooth(0.72, 0.95, pores) + 0.05 * (id - 0.5), 0.85, joint);
    });
  });

export const quarry = (size = 256) =>
  shared('quarry' + size, () => {
    const N = 3; // 20 cm tiles, 0.6 m repeat
    return bakeTile('quarry', size, 0.6, (u, v, p) => {
      const tx = u * N, ty = v * N, ix = Math.floor(tx), iy = Math.floor(ty), fx = tx - ix, fy = ty - iy;
      const e = Math.min(fx, 1 - fx, fy, 1 - fy);
      const grout = 1 - smooth(0.018, 0.034, e);
      const id = hash2(ix, iy, 51);
      const sp = fbm(u, v, 70, 2, 4, 0.6), cl = fbm(u, v, 9, 3, 6);
      const tone = 0.9 + 0.12 * id + 0.1 * (cl - 0.5) + 0.08 * (sp - 0.5);
      const k = mix(tone, 0.42 + 0.1 * sp, grout);
      p.r = p.g = p.b = k;
      p.h = mix(0.0005 * cl + 0.00025 * sp + 0.0005 * smooth(0.034, 0.09, e), -0.0016, grout);
      p.rough = mix(0.58 + 0.16 * (sp - 0.5) + 0.1 * (cl - 0.5), 0.95, grout);
    });
  });

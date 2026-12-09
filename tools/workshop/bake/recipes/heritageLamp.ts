import { clamp01, fbm3, hash3, lin, mix3, scatter, sstep, surfaceData, toCanvas, type BakedImage } from '../core';
import { bareMetal, compose, inRect, newLayers, paintedMetal, stamp } from '../finishes';
import { heritageLampGeometry, HLAMP_BASE_RECTS, HLAMP_DOOR, HLAMP_TOP_RECTS } from '../../../../src/game/objects/heritageLamp';

// Surfaces of the Chinatown heritage lamp post: many coats of black gloss enamel over a cast base and
// a steel column, chalked where the sun reaches, dusty on every ledge and in the flutes, chipped
// to undercoat and rust on the plinth and arrises, splashed at the foot. The lantern has opal panes
// with dirt along their lower beads; the number plate is white reflective sheet on steel banding.

const BLACK = { paint: [0.011, 0.011, 0.012] as [number, number, number], faded: [0.026, 0.027, 0.03] as [number, number, number], primer: lin('#45423f'), dust: lin('#8c877f') };

export function bake(): BakedImage[] {
  const out: BakedImage[] = [];
  // ---- bottom metre --------------------------------------------------------------------------
  {
    const geo = heritageLampGeometry('base', 0, true);
    const gb = surfaceData(geo, 1024, { rays: 28, aoDist: 0.22 });
    const L = newLayers(gb);
    const D = HLAMP_DOOR;
    paintedMetal(gb, L, {
      seed: 11, ...BLACK, gloss: 0.3, fade: 0.5, substrate: 'iron', dustAmt: 0.4, splash: 0.18, chips: 75, oldCoats: 380, area: 1.25,
      // the plinth takes the knocks (trolleys, bicycles, kerbside deliveries); so does the door rim
      wearBoost: (k) => {
        const y = gb.pos[k * 3 + 1];
        const onDoor = Math.abs(Math.atan2(gb.pos[k * 3], gb.pos[k * 3 + 2]) - D.a) < D.half + 0.03 && y > D.y0 - 0.01 && y < D.y1 + 0.01;
        return (y < 0.13 ? 5 : 1) * (onDoor ? 1.6 : 1);
      },
    });
    // lock sockets: the triangular key polishes the socket to bare brass
    bareMetal(gb, L, { where: inRect(gb, HLAMP_BASE_RECTS.lockSocket), col: [0.42, 0.33, 0.17], rough: 0.45, seed: 3, tarnish: 1.0 });
    out.push(...compose(gb, L, 'hlamp_base'));
  }
  // ---- column, arms and lantern ------------------------------------------------------------------
  {
    const geo = heritageLampGeometry('top', 0, true);
    // the panes belong to another mesh but shade the frame: bake them together
    const glassGeo = heritageLampGeometry('glass', 0, true);
    const R = HLAMP_TOP_RECTS;
    const both = mergeForBake(geo, glassGeo);
    const gb = surfaceData(both, 1024, { rays: 24, aoDist: 0.25 });
    const L = newLayers(gb);
    const isGlass = inRect(gb, R.glass), isPlate = inRect(gb, R.plate), isStrap = inRect(gb, R.strap), isBack = inRect(gb, R.plateBack);
    const painted = (k: number) => !isGlass(k) && !isPlate(k) && !isStrap(k) && !isBack(k);
    paintedMetal(gb, L, { seed: 23, ...BLACK, gloss: 0.3, fade: 0.5, substrate: 'iron', dustAmt: 0.34, splash: 0, chips: 10, oldCoats: 90, area: 4.2, where: painted, wearBoost: (k) => (gb.pos[k * 3 + 1] < 2.3 ? 2.2 : 0.5) });
    bareMetal(gb, L, { where: isStrap, col: [0.6, 0.6, 0.6], rough: 0.34, seed: 5, tarnish: 0.5, brushed: 'x' });
    bareMetal(gb, L, { where: isBack, col: [0.66, 0.67, 0.68], rough: 0.5, seed: 6, tarnish: 0.6 });
    // number plate: white reflective sheet, black figures (lamp post no. 11 of Trengganu St in the LTA survey)
    stamp(gb, L, R.plate, (g, w, h) => {
      g.fillStyle = '#e9ebe6';
      g.fillRect(0, 0, w, h);
      g.strokeStyle = '#15161a';
      g.lineWidth = 3;
      g.strokeRect(5.5, 5.5, w - 11, h - 11);
      g.fillStyle = '#15161a';
      g.font = `700 ${Math.round(h * 0.7)}px "DejaVu Sans Condensed", "Arial Narrow", Arial, sans-serif`;
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.fillText('11', w / 2, h * 0.53);
    }, { rough: 0.38 });
    // weather on the plate: dust along the top edge and bottom lip, a few scuffs
    for (let k = 0; k < gb.S * gb.S; k++) {
      if (!gb.mask[k] || !isPlate(k)) continue;
      const x = gb.pos[k * 3], y = gb.pos[k * 3 + 1], z = gb.pos[k * 3 + 2];
      const v = (y - (2.2 - 0.0365)) / 0.073;
      const d = clamp01(sstep(0.82, 1, v) * 0.5 + sstep(0.12, 0, v) * 0.35 + sstep(0.5, 0.8, fbm3(x * 40, y * 40, z * 40, 4, 3)) * 0.3) * (0.6 + 0.8 * fbm3(x * 300, y * 300, z * 300, 2, 9));
      const c = mix3([L.col[k * 3], L.col[k * 3 + 1], L.col[k * 3 + 2]], BLACK.dust, d * 0.5);
      L.col[k * 3] = c[0]; L.col[k * 3 + 1] = c[1]; L.col[k * 3 + 2] = c[2];
      L.rough[k] = clamp01(L.rough[k] + d * 0.4);
    }
    // opal acrylic panes: warm white, dirt along the bottom bead and in the lower corners, insects inside
    const bugs = scatter(gb, 46, 77, (k) => (isGlass(k) ? sstep(HLAMP_Y - 0.05, HLAMP_Y - 0.17, gb.pos[k * 3 + 1]) : 0), (i) => 0.0016 + 0.0022 * hash3(i, 2, 2, 1), 0.5);
    const glow = new Float32Array(gb.S * gb.S);
    for (let k = 0; k < gb.S * gb.S; k++) {
      if (!gb.mask[k] || !isGlass(k)) continue;
      const x = gb.pos[k * 3], y = gb.pos[k * 3 + 1], z = gb.pos[k * 3 + 2];
      const px = (k % gb.S) - R.glass[0], py = ((k / gb.S) | 0) - R.glass[1];
      const u = (px % (R.glass[2] / 6)) / (R.glass[2] / 6), v = 1 - py / R.glass[3];
      const side = Math.min(u, 1 - u);
      const film = clamp01(sstep(0.3, 0, v) * 0.75 + sstep(0.12, 0, side) * 0.3 * sstep(0.7, 0, v) + sstep(0.93, 1, v) * 0.35) * (0.55 + 0.9 * fbm3(x * 60, y * 60, z * 60, 4, 31));
      const haze = 0.1 * fbm3(x * 9, y * 9, z * 9, 3, 12);
      let c = mix3([0.66, 0.64, 0.57], [0.74, 0.73, 0.68], fbm3(x * 4, y * 4, z * 4, 2, 2));
      c = mix3(c, [0.2, 0.17, 0.12], clamp01(film * 0.75 + haze));
      const bug = sstep(0.1, 0.5, bugs.v[k]);
      c = mix3(c, [0.03, 0.025, 0.02], bug * 0.85);
      const ao = 0.8 + 0.2 * gb.ao[k];
      L.col[k * 3] = c[0] * ao; L.col[k * 3 + 1] = c[1] * ao; L.col[k * 3 + 2] = c[2] * ao;
      L.rough[k] = clamp01(0.3 + film * 0.5);
      L.metal[k] = 0;
      L.height[k] = 0;
      // lamp glow as seen through the pane: hot in the middle, falling off to the frame, cut by dirt
      const gx = (u - 0.5) / 0.34, gy = (v - 0.52) / 0.42;
      glow[k] = clamp01((0.2 + 0.8 * Math.exp(-(gx * gx + gy * gy))) * (1 - clamp01(film * 0.8)) * (1 - bug));
    }
    out.push(...compose(gb, L, 'hlamp_top'));
    // lantern glow map (256, same atlas): emissive only on the panes
    const E = 256, f = gb.S / E;
    const e = new Uint8ClampedArray(E * E * 4);
    for (let y = 0; y < E; y++)
      for (let x = 0; x < E; x++) {
        let s = 0;
        for (let j = 0; j < f; j++) for (let i = 0; i < f; i++) s += glow[(y * f + j) * gb.S + x * f + i];
        const v = Math.pow(s / (f * f), 1 / 2.2) * 255;
        const k = (y * E + x) * 4;
        e[k] = v; e[k + 1] = v; e[k + 2] = v; e[k + 3] = 255;
      }
    out.push({ file: 'hlamp_glass_e.webp', canvas: toCanvas(e, E), quality: 0.9 });
  }
  return out;
}

const HLAMP_Y = 6.05;

import * as THREE from 'three';
function mergeForBake(a: THREE.BufferGeometry, b: THREE.BufferGeometry): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry();
  for (const name of ['position', 'normal', 'uv'] as const) {
    const A = a.attributes[name].array as Float32Array, B = b.attributes[name].array as Float32Array;
    const m = new Float32Array(A.length + B.length);
    m.set(A);
    m.set(B, A.length);
    g.setAttribute(name, new THREE.BufferAttribute(m, name === 'uv' ? 2 : 3));
  }
  const off = a.attributes.position.count;
  const idx = new Uint32Array(a.index!.count + b.index!.count);
  idx.set(a.index!.array as ArrayLike<number>);
  for (let i = 0; i < b.index!.count; i++) idx[a.index!.count + i] = b.index!.getX(i) + off;
  g.setIndex(new THREE.BufferAttribute(idx, 1));
  return g;
}

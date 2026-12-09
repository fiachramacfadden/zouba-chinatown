import { clamp01, fbm3, lin, mix3, sstep, surfaceData, type BakedImage } from '../core';
import { bareMetal, compose, inRect, newLayers, paintedMetal, setCol } from '../finishes';
import { KIT as R, kitSheet } from '../../../../src/game/signs/build';

// Shared hardware of the shop signs (src/game/signs/build.ts): lacquered moulded frame, mill
// aluminium frame, black wrought iron going to rust, galvanised arms and plates, bare timber backs,
// painted box bodies, fixings, conduit, lamp tubes and shades, rope, eyelets, plaster, brass and
// black letter returns. One 1024 set for every sign in the district.
export function bake(): BakedImage[] {
  const geo = kitSheet();
  geo.deleteAttribute('duv');
  const gb = surfaceData(geo, 1024, { rays: 16, aoDist: 0.08 });
  const L = newLayers(gb);
  const any = (...rs: (readonly [number, number, number, number])[]) => { const fs = rs.map((r) => inRect(gb, r)); return (k: number) => fs.some((f) => f(k)); };
  const dust = lin('#8c877f');
  // black iron: old gloss paint, chipped to rust on the arrises
  paintedMetal(gb, L, { seed: 201, paint: [0.012, 0.012, 0.013], faded: [0.05, 0.048, 0.045], primer: [0.25, 0.08, 0.04], dust, gloss: 0.45, fade: 0.5, substrate: 'iron', dustAmt: 0.5, splash: 0, chips: 900, oldCoats: 200, area: 0.2, where: any(R.iron, R.ring, R.black) });
  paintedMetal(gb, L, { seed: 203, paint: lin('#d9d6cc'), faded: lin('#e6e3da'), primer: [0.4, 0.4, 0.4], dust, gloss: 0.5, fade: 0.5, substrate: 'alu', dustAmt: 0.6, splash: 0, chips: 60, oldCoats: 0, area: 0.4, where: any(R.box) });
  paintedMetal(gb, L, { seed: 205, paint: lin('#2f5a3a'), faded: lin('#5c7a62'), primer: [0.3, 0.3, 0.3], dust, gloss: 0.5, fade: 0.6, substrate: 'iron', dustAmt: 0.5, splash: 0, chips: 300, oldCoats: 60, area: 0.1, where: any(R.shade) });
  bareMetal(gb, L, { where: any(R.alu), col: [0.68, 0.69, 0.7], rough: 0.36, seed: 6, tarnish: 0.5, brushed: 'x' });
  bareMetal(gb, L, { where: any(R.galv, R.plate, R.bolt, R.eyelet), col: [0.5, 0.52, 0.53], rough: 0.52, seed: 8, tarnish: 0.7 });
  bareMetal(gb, L, { where: any(R.brass), col: [0.72, 0.56, 0.24], rough: 0.34, seed: 9, tarnish: 0.6, brushed: 'x' });
  const isLacq = inRect(gb, R.lacq), isTimber = inRect(gb, R.timber), isConduit = inRect(gb, R.conduit), isTube = inRect(gb, R.tube), isRope = inRect(gb, R.rope), isPlaster = inRect(gb, R.plaster), isCable = inRect(gb, R.cable), isAlu = inRect(gb, R.alu);
  for (let k = 0; k < gb.S * gb.S; k++) {
    if (!gb.mask[k]) continue;
    const x = gb.pos[k * 3], y = gb.pos[k * 3 + 1], z = gb.pos[k * 3 + 2];
    if (isLacq(k)) {
      // black lacquer over a gilt bead: gold on the ridge of the moulding, worn; dust in the hollows
      const n = fbm3(x * 50, y * 50, z * 50, 3, 31), ridge = sstep(0.0185, 0.0205, z) * sstep(0.0, 0.3, 1 - gb.nor[k * 3 + 2] * 0) ;
      const gold = ridge * sstep(0.35, 0.6, fbm3(x * 25, y * 25, z * 25, 3, 33));
      let c = mix3([0.02, 0.016, 0.014], [0.07, 0.04, 0.03], n * 0.6);
      c = mix3(c, [0.52, 0.36, 0.1], gold * 0.85);
      const dusty = clamp01((1 - gb.ao[k]) * 1.4 + (gb.nor[k * 3 + 1] > 0.5 ? 0.6 : 0)) * (0.5 + 0.5 * n);
      c = mix3(c, dust, dusty * 0.45);
      setCol(L, k, c);
      L.rough[k] = clamp01(0.26 + n * 0.2 + dusty * 0.5 - gold * 0.05);
      L.metal[k] = gold * 0.9;
      L.height[k] = (n - 0.5) * 0.00008;
    } else if (isTimber(k)) {
      const g = fbm3(x * 4, y * 120, z * 120, 3, 41), n = fbm3(x * 20, y * 20, z * 20, 3, 42);
      setCol(L, k, mix3([0.16, 0.1, 0.06], [0.07, 0.045, 0.03], g * 0.7 + n * 0.3));
      L.rough[k] = 0.8; L.height[k] = (g - 0.5) * 0.0004;
    } else if (isConduit(k)) {
      const n = fbm3(x * 40, y * 40, z * 40, 3, 51);
      setCol(L, k, mix3(lin('#d8d5cc'), lin('#9c978c'), n * 0.6 + (1 - gb.ao[k]) * 0.4));
      L.rough[k] = 0.55;
    } else if (isTube(k)) {
      setCol(L, k, [0.92, 0.93, 0.9]); L.rough[k] = 0.25;
    } else if (isRope(k)) {
      const tw = Math.sin((y * 900 + x * 2600)) * 0.5 + 0.5;
      setCol(L, k, mix3(lin('#cfc7b2'), lin('#8a826f'), tw * 0.5)); L.rough[k] = 0.9; L.height[k] = tw * 0.0006;
    } else if (isCable(k)) {
      // black PVC sheath: matte, greyed by dust on top, a faint mould line along it
      const n = fbm3(x * 60, y * 60, z * 60, 3, 71), up = clamp01(gb.nor[k * 3 + 1]);
      setCol(L, k, mix3([0.018, 0.018, 0.02], [0.2, 0.19, 0.17], up * 0.5 * (0.4 + 0.6 * n) + n * 0.05));
      L.rough[k] = 0.55 + up * 0.25; L.metal[k] = 0; L.height[k] = (n - 0.5) * 0.0001;
    } else if (isAlu(k)) {
      // mill aluminium outdoors: dust on the upper faces, black grime washed into the lower edges and creases
      const n = fbm3(x * 30, y * 30, z * 30, 3, 81), up = clamp01(gb.nor[k * 3 + 1]), down = clamp01(-gb.nor[k * 3 + 1]);
      const grime = clamp01((1 - gb.ao[k]) * 1.6 + down * 0.35) * (0.5 + 0.5 * n);
      const k3 = k * 3;
      const c: [number, number, number] = [L.col[k3], L.col[k3 + 1], L.col[k3 + 2]];
      let o = mix3(c, [0.06, 0.055, 0.05], grime * 0.55);
      o = mix3(o, dust, up * (0.35 + 0.4 * n));
      setCol(L, k, o);
      L.rough[k] = clamp01(L.rough[k] + grime * 0.3 + up * 0.35);
      L.metal[k] = L.metal[k] * (1 - up * 0.6 - grime * 0.4);
    } else if (isPlaster(k)) {
      const n = fbm3(x * 30, y * 30, z * 30, 4, 61);
      setCol(L, k, mix3(lin('#e6ddd0'), lin('#c9c0b2'), n)); L.rough[k] = 0.88; L.height[k] = (n - 0.5) * 0.0008;
    }
  }
  return compose(gb, L, 'signkit');
}

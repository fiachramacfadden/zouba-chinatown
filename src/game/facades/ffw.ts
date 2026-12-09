import { BASE, CAPITAL, Pen, type RGB, type Sink, mul, scaleProf } from './geo';

// Five-foot-way parts: the square piers along the street edge with a moulded base and capital on all
// four faces (mitred), and the beams that cross the walkway ceiling at each party wall.

/** Square pier centred at (cx, cz), `half` its half-width, standing to height H. (rx, rz) runs along the front. */
export function pier(plaster: Sink, trim: Sink, cx: number, cz: number, rx: number, rz: number, half: number, H: number, col: RGB, capCol: RGB, baseCol: RGB, fine: boolean) {
  const dirs: [number, number][] = [[rz * -1, rx], [rx, rz], [rz, -rx], [-rx, -rz]];
  const base = scaleProf(BASE, 0.07, 0.36), cap = scaleProf(CAPITAL, 0.085, 0.3);
  for (const [dx, dz] of dirs) {
    const pen = new Pen(cx, cz, dz, -dx, dx, dz);
    // shaft, a little darker toward the floor (splash and hands) and under the beam
    const lo = mul(col, 0.84), hi = mul(col, 0.9);
    pen.quad(plaster, [[-half, 0, half], [half, 0, half], [half, 1.3, half], [-half, 1.3, half]], [0, 0, 1], [lo, lo, col, col]);
    pen.quad(plaster, [[-half, 1.3, half], [half, 1.3, half], [half, H, half], [-half, H, half]], [0, 0, 1], [col, col, hi, hi]);
    if (fine) {
      pen.mitre(trim, -half, half, half, base, baseCol, 0);
      pen.mitre(trim, -half, half, half, cap, capCol, H - 0.3);
    } else {
      pen.mitre(plaster, -half, half, half, [[0, 0], [0.06, 0], [0.06, 0.3], [0, 0.36]], baseCol, 0);
      pen.mitre(plaster, -half, half, half, [[0, 0], [0.08, 0.2], [0.08, 0.3], [0, 0.3]], capCol, H - 0.3);
    }
  }
}

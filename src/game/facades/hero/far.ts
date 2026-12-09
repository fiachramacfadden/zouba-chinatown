import { Buf, mulc, paint } from './geo';
import type { HeroUnit } from './types';
import { bayX, entablatureProfile } from './upper';

// The far level: the unit as a few hundred triangles. Openings are sunk boxes painted in the joinery
// colours, cornices are single wedges, the roof one ridged plane. It reads the same record, so its
// silhouette, bay rhythm and paints agree with the hero model it replaces.
export function buildFar(b: Buf, u: HeroUnit) {
  const hw = u.width / 2, r = u.roof, e = u.entablature, E = entablatureProfile(u);
  const wall = paint(u.paint.wall), trim = paint(u.paint.trim), join = paint(u.paint.joinery), panel = paint(u.paint.panel);
  const yb = u.ffw.floor + 2.75;
  b.w = [0.1, 0.05, 0.05, 0];
  // upper wall in strips between the openings
  const strip = (x0: number, x1: number, y0: number, y1: number, z = 0) => b.quad([x0, y0, z], [x1, y0, z], [x1, y1, z], [x0, y1, z]);
  let lastTop = yb;
  u.storeys.forEach((s, si) => {
    const y0 = s.y0 + s.sill, y1 = y0 + s.openH + (s.head === 'arch' ? s.openW * 0.42 : 0);
    const top = si + 1 < u.storeys.length ? u.storeys[si + 1].y0 : r.eave;
    b.c = wall;
    strip(-hw, hw, lastTop, y0);
    strip(-hw, hw, y1, top);
    let x = -hw;
    for (let i = 0; i < u.bays; i++) {
      const cx = bayX(u, i);
      b.c = wall;
      strip(x, cx - s.openW / 2, y0, y1);
      // the opening: shut leaves in panel paint framed in joinery paint, set back
      b.c = join;
      strip(cx - s.openW / 2, cx + s.openW / 2, y0, y1, -0.08);
      b.c = panel;
      const open = (s.open[i * 2] ?? 0) > 0.5;
      if (open) b.c = [0.03, 0.03, 0.03];
      strip(cx - s.openW / 2 + 0.07, cx - 0.02, y0 + 0.1, y1 - 0.12, -0.075);
      strip(cx + 0.02, cx + s.openW / 2 - 0.07, y0 + 0.1, y1 - 0.12, -0.075);
      x = cx + s.openW / 2;
    }
    b.c = wall;
    strip(x, hw, y0, y1);
    lastTop = top;
    // pilasters as raised strips
    b.c = trim;
    for (let i = 0; i <= u.bays; i++) {
      const px = bayX(u, 0) - u.bayPitch / 2 + i * u.bayPitch;
      strip(px - s.bayPilaster.w / 2, px + s.bayPilaster.w / 2, s.y0, y0 + s.openH, s.bayPilaster.out);
    }
    for (const sx of [-1, 1]) strip(sx * hw - u.partyPilaster.w / 2, sx * hw + u.partyPilaster.w / 2, s.y0, top - 0.4, u.partyPilaster.out);
  });
  // cornices as wedges
  const wedge = (y: number, h: number, out: number) => {
    b.c = trim;
    b.quad([-hw, y, 0], [hw, y, 0], [hw, y + h * 0.7, out], [-hw, y + h * 0.7, out]);
    b.quad([-hw, y + h * 0.7, out], [hw, y + h * 0.7, out], [hw, y + h, out], [-hw, y + h, out]);
    b.c = mulc(trim, 0.9);
    b.quad([-hw, y + h, out], [hw, y + h, out], [hw, y + h + 0.05, 0], [-hw, y + h + 0.05, 0]);
  };
  wedge(e.y, E.top - 0.055, e.coronaOut + 0.06);
  wedge(r.eave - 0.5, 0.4, 0.22);
  wedge(u.storeys[0].y0 - 0.2, 0.2, 0.085);
  // ground storey: piers, the dark of the walkway, the shop opening glowing a little
  const f = u.ffw, pz = f.pierOut;
  b.c = wall;
  for (const sx of [-1, 1]) {
    const x0 = sx * hw - f.pier / 2, x1 = sx * hw + f.pier / 2;
    strip(x0, x1, 0, yb, pz);
    b.quad([x1, 0, pz], [x1, 0, pz - f.pier], [x1, yb, pz - f.pier], [x1, yb, pz]);
    b.quad([x0, 0, pz - f.pier], [x0, 0, pz], [x0, yb, pz], [x0, yb, pz - f.pier]);
  }
  b.c = mulc(wall, 0.45);
  strip(-hw, hw, f.floor, yb, -f.depth);
  b.c = [0.16, 0.12, 0.08];
  strip(-u.shopfront.openW / 2, u.shopfront.openW / 2, f.floor, f.floor + u.shopfront.headH, -f.depth + 0.01);
  b.c = paint('#8e8b85');
  b.quad([-hw, f.floor, pz + 0.3], [hw, f.floor, pz + 0.3], [hw, f.floor, -f.depth], [-hw, f.floor, -f.depth]);
  strip(-hw, hw, 0, f.floor, pz + 0.3);
  b.c = mulc(paint('#4b3a2f'), 0.6);
  b.quad([-hw, yb, -f.depth], [hw, yb, -f.depth], [hw, yb, 0], [-hw, yb, 0]);
  // roof: fascia, one ridged slope, party upstands
  const ov = r.overhang, eaveY = r.eave + 0.14, eaveZ = ov + 0.03, ridgeZ = eaveZ - r.run, ridgeY = eaveY + r.run * Math.tan(r.pitch);
  b.c = paint(u.paint.fascia);
  strip(-hw + 0.12, hw - 0.12, r.eave - 0.04, r.eave + 0.15, ov);
  b.c = mulc(paint(u.paint.fascia), 0.6);
  b.quad([-hw, r.eave - 0.02, 0], [-hw, r.eave - 0.02, ov], [hw, r.eave - 0.02, ov], [hw, r.eave - 0.02, 0]);
  b.c = paint('#a86246');
  b.w = [0.15, 0, 0.25, 0];
  b.quad([-hw, eaveY, eaveZ], [hw, eaveY, eaveZ], [hw, ridgeY, ridgeZ], [-hw, ridgeY, ridgeZ]);
  b.quad([hw, ridgeY, ridgeZ], [hw, ridgeY - 1.6, ridgeZ - 3.4], [-hw, ridgeY - 1.6, ridgeZ - 3.4], [-hw, ridgeY, ridgeZ]);
  b.w = [0.1, 0.05, 0.05, 0];
  b.c = trim;
  for (const sx of [-1, 1]) b.box(sx * hw - 0.125, r.eave - 0.3, ridgeZ, sx * hw + 0.125, eaveY + 0.42, eaveZ + 0.12, 'y-z-');
  // the plot behind, so the unit is solid from the side and from above
  b.c = mulc(wall, 0.9);
  const back = eaveZ - u.depth;
  b.quad([hw + 0.12, 0, -f.depth], [hw + 0.12, 0, back], [hw + 0.12, ridgeY - 1.6, back], [hw + 0.12, ridgeY - 1.6, -f.depth]);
  b.quad([-hw - 0.12, 0, back], [-hw - 0.12, 0, -f.depth], [-hw - 0.12, ridgeY - 1.6, -f.depth], [-hw - 0.12, ridgeY - 1.6, back]);
  b.quad([hw, 0, back], [-hw, 0, back], [-hw, ridgeY - 1.6, back], [hw, ridgeY - 1.6, back]);
  b.c = paint('#a86246');
  b.quad([-hw, ridgeY - 1.6, ridgeZ - 3.4], [hw, ridgeY - 1.6, ridgeZ - 3.4], [hw, ridgeY - 1.6, back], [-hw, ridgeY - 1.6, back]);
  b.w = [0, 0, 0, 0];
}

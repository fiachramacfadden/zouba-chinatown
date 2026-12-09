import * as THREE from 'three';
import type { Bufs } from './build';
import { Buf, M, type V3, hash, mulc, paint } from './geo';
import { paintedMaterial } from './materials';
import type { HeroLod, HeroUnit } from './types';
import { partySides } from './upper';

// The roof edge as seen from the street and from above: V-profile unglazed clay tiles laid pan and
// cover (one small geometry, instanced once per tile pair with its own tint), timber fascia and eave
// boards, half-round gutter on brackets, downpipe with swan neck and stand-off brackets, the party walls
// standing above the tiles with their corbelled front ends, ridge, jack roof and the rear block behind
// the airwell.

/** one pan with the cover over its right-hand joint; x across, z down the slope, y off the slope */
function tilePair(w: number, len: number, lod: HeroLod): THREE.BufferGeometry {
  const b = new Buf('tile');
  b.c = [1, 1, 1];
  b.w = [0.12, 0, 0.3, 0.55];
  const th = 0.011, d = w * 0.24, lap = len * 0.3, L = len + lap;
  const S = lod === 0 ? 4 : 2;
  const lift = th * 1.6; // the lower end rides on the course below
  const sec = (x0: number, ww: number, up: boolean, yoff: number) => {
    // V with an eased bottom; `up` = cover (ridge upwards)
    const pts: [number, number][] = [];
    for (let i = 0; i <= S; i++) {
      const t = i / S, xx = (t - 0.5) * ww, v = 1 - Math.pow(Math.abs(t - 0.5) * 2, 1.25);
      pts.push([x0 + xx, yoff + (up ? v * d * 0.9 : -v * d)]);
    }
    const taper = 0.93;
    for (let i = 0; i < S; i++) {
      const a = pts[i], c = pts[i + 1];
      // top surface from the head (z = 0) to the tail (z = L)
      const A0: V3 = [x0 + (a[0] - x0) * taper, a[1], 0], C0: V3 = [x0 + (c[0] - x0) * taper, c[1], 0];
      const A1: V3 = [a[0], a[1] + lift, L], C1: V3 = [c[0], c[1] + lift, L];
      const uv: [number, number][] = [[a[0], 0], [c[0], 0], [c[0], L], [a[0], L]];
      b.quad(A0, A1, C1, C0, [uv[0], uv[3], uv[2], uv[1]]);
      // tail edge (the thickness you see from the street)
      b.quad([a[0], a[1] + lift, L], [a[0], a[1] + lift - th, L], [c[0], c[1] + lift - th, L], [c[0], c[1] + lift, L]);
      if (lod === 0) {
        // underside near the tail
        b.quad([a[0], a[1] + lift - th, L], [a[0], a[1] + lift * 0.6 - th, L * 0.55], [c[0], c[1] + lift * 0.6 - th, L * 0.55], [c[0], c[1] + lift - th, L]);
      }
    }
    // side edges of the cover
    if (up && lod === 0) {
      const a = pts[0], c = pts[S];
      b.quad([a[0], a[1], 0], [a[0], a[1] - th, 0], [a[0], a[1] + lift - th, L], [a[0], a[1] + lift, L]);
      b.quad([c[0], c[1] - th, 0], [c[0], c[1], 0], [c[0], c[1] + lift, L], [c[0], c[1] + lift - th, L]);
    }
  };
  sec(0, w * 0.98, false, d * 0.55);
  sec(w / 2, w * 0.74, true, d * 0.6);
  return b.geometry();
}

export function buildRoof(B: Bufs, u: HeroUnit, lod: HeroLod, extra: THREE.Object3D[]) {
  const r = u.roof, hw = u.width / 2;
  const ov = r.overhang, sp = Math.sin(r.pitch), cp = Math.cos(r.pitch);
  const eaveY = r.eave + 0.14, eaveZ = ov + 0.03;
  const slopeLen = r.run / cp;
  const ridgeZ = eaveZ - r.run, ridgeY = eaveY + r.run * Math.tan(r.pitch);
  const tb = B.timber, mt = B.metal, pl = B.plaster;

  // ---- eave: boarded soffit on rafter feet, fascia
  tb.c = paint(u.paint.fascia);
  tb.bar(-hw + 0.12, r.eave - 0.04, ov - 0.03, hw - 0.12, r.eave + 0.15, ov + 0.005, 'x', 0.004, false);
  tb.c = mulc(paint(u.paint.fascia), 1.15);
  if (lod <= 1) {
    const nb = 4;
    for (let i = 0; i < nb; i++) {
      const z0 = 0.2 + ((ov - 0.23) * i) / nb, z1 = 0.2 + ((ov - 0.23) * (i + 1)) / nb - 0.004;
      tb.quad([-hw + 0.12, r.eave - 0.02, z0], [-hw + 0.12, r.eave - 0.02, z1], [hw - 0.12, r.eave - 0.02, z1], [hw - 0.12, r.eave - 0.02, z0]);
    }
    const nr = Math.round(u.width / 0.45);
    for (let i = 0; i <= nr; i++) {
      const x = -hw + 0.16 + ((u.width - 0.32) * i) / nr;
      tb.box(x - 0.025, r.eave - 0.09, 0.2, x + 0.025, r.eave - 0.02, ov - 0.03, 'y+z+');
    }
  } else tb.quad([-hw + 0.12, r.eave - 0.02, 0.2], [-hw + 0.12, r.eave - 0.02, ov], [hw - 0.12, r.eave - 0.02, ov], [hw - 0.12, r.eave - 0.02, 0.2]);

  // ---- gutter: half-round, on strap brackets, falling to the left-hand outlet
  mt.c = paint(u.paint.gutter);
  const gr = 0.065, gz = ov + 0.01 + gr, gy = r.eave + 0.1;
  const gx0 = -hw + 0.13, gx1 = hw - 0.13;
  const GS = lod === 0 ? 8 : 4;
  for (let k = 0; k < GS; k++) {
    const a0 = Math.PI + (k / GS) * Math.PI, a1 = Math.PI + ((k + 1) / GS) * Math.PI;
    const p = (a: number, x: number, rr: number): V3 => [x, gy + Math.sin(a) * rr - (x - gx0) * 0.004, gz + Math.cos(a) * rr];
    const nseg = lod <= 1 ? 8 : 2;
    for (let j = 0; j < nseg; j++) {
      const xa = gx0 + ((gx1 - gx0) * j) / nseg, xb = gx0 + ((gx1 - gx0) * (j + 1)) / nseg;
      mt.quad(p(a0, xa, gr), p(a1, xa, gr), p(a1, xb, gr), p(a0, xb, gr)); // outside
      mt.quad(p(a1, xa, gr - 0.004), p(a0, xa, gr - 0.004), p(a0, xb, gr - 0.004), p(a1, xb, gr - 0.004)); // inside
    }
    for (const [x, s] of [[gx0, -1], [gx1, 1]] as const) {
      const c: V3 = [x, gy - (x - gx0) * 0.004, gz];
      if (s < 0) mt.tri(c, p(a1, x, gr), p(a0, x, gr)); else mt.tri(c, p(a0, x, gr), p(a1, x, gr));
    }
  }
  if (lod <= 1) {
    mt.c = paint('#8e9092');
    for (let x = gx0 + 0.25; x < gx1; x += 0.62) mt.tube([[x, gy + 0.02, ov], [x, gy + 0.005, gz - gr - 0.006], [x, gy - gr - 0.006, gz], [x, gy + 0.005, gz + gr + 0.006]], 0.006, 4);
  }

  // ---- downpipe at the left party wall: outlet, swan neck back to the wall, offsets round the cornices
  mt.c = paint(u.paint.downpipe);
  const px = -hw + 0.2, pr = 0.05, zw = 0.11;
  const en = u.entablature;
  const path: V3[] = [
    [px, gy - gr, gz], [px, gy - gr - 0.12, gz], [px, r.eave - 0.4, 0.33], [px, r.eave - 0.62, 0.33], [px, r.eave - 0.85, zw], [px, en.y + 1.15, zw],
    [px, en.y + 0.95, en.coronaOut + 0.13], [px, en.y - 0.08, en.coronaOut + 0.13], [px, en.y - 0.32, zw], [px, u.storeys[0].y0 + 0.3, zw], [px, u.storeys[0].y0 + 0.1, 0.16], [px, u.storeys[0].y0 - 0.3, 0.16], [px, u.storeys[0].y0 - 0.5, zw], [px, 0.32, zw], [px, 0.22, zw + 0.08],
  ];
  mt.tube(path, pr, lod === 0 ? 12 : lod === 1 ? 8 : 5, true);
  if (lod <= 1) {
    // socket collars and stand-off brackets
    for (const y of [r.eave - 1.3, en.y + 1.6, en.y - 1.0, en.y - 2.2, 2.4, 1.2]) {
      mt.c = paint(u.paint.downpipe);
      mt.push(M.T(px, y, zw));
      mt.lathe([[pr + 0.001, 0], [pr + 0.008, 0.004], [pr + 0.008, 0.06], [pr + 0.001, 0.064]], lod === 0 ? 12 : 8);
      mt.pop();
      mt.c = paint('#6f6a64');
      mt.box(px - pr - 0.012, y + 0.075, 0, px + pr + 0.012, y + 0.1, zw + pr + 0.006, 'z-');
    }
  }

  // ---- party walls above the roof, with corbelled front ends
  for (const sx of partySides(u)) {
    pl.c = paint(u.paint.trim);
    const t = 0.25, up = r.upstand + 0.12;
    pl.push(M.T(sx * hw, 0, 0).multiply(M.RY(-Math.PI / 2)));
    // corbel block at the eave: steps out from the wall face to carry the end of the upstand
    pl.prism([[0, r.eave - 0.62], [0.1, r.eave - 0.56], [0.1, r.eave - 0.42], [0.22, r.eave - 0.36], [0.22, r.eave - 0.22], [ov + 0.16, r.eave - 0.14], [ov + 0.16, eaveY + up - 0.1], [0, eaveY + up + 0.05]], -t / 2, t / 2, true);
    // the upstand following the slope
    pl.prism([[0.02, eaveY - 0.3], [0.02, eaveY + up + 0.04], [ridgeZ, ridgeY + up], [ridgeZ - 0.2, ridgeY + up], [ridgeZ - 0.2, ridgeY - 0.4]], -t / 2, t / 2, true);
    pl.pop();
    // coping
    pl.push(M.T(sx * hw, eaveY + up + 0.04, 0.02).multiply(M.RX(r.pitch)));
    pl.box(-t / 2 - 0.02, 0, -slopeLen, t / 2 + 0.02, 0.04, 0.14);
    pl.pop();
  }

  // ---- tiles on the front slope
  const cols = Math.floor((u.width - 0.25) / r.tileW), tw = (u.width - 0.25) / cols;
  const courses = Math.ceil(slopeLen / r.tileL);
  if (lod <= 1) {
    const geo = tilePair(tw, r.tileL, lod);
    const im = new THREE.InstancedMesh(geo, paintedMaterial('clay', true), cols * courses);
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), c = new THREE.Color(), s = new THREE.Vector3(1, 1, 1), p = new THREE.Vector3();
    const base = new THREE.Color('#b0674a');
    let n = 0;
    for (let k = 0; k < courses; k++)
      for (let i = 0; i < cols; i++) {
        const h1 = hash(u.seed + i * 37.1 + k * 91.7), h2 = hash(u.seed * 3 + i * 11.3 + k * 5.9), h3 = hash(i * 7.7 + k * 13.1 + 2);
        const d = (k + 1) * r.tileL;
        p.set(-hw + 0.125 + (i + 0.5) * tw + (h1 - 0.5) * 0.006, eaveY + d * sp + 0.005, eaveZ - d * cp);
        e.set(r.pitch + (h2 - 0.5) * 0.03, (h3 - 0.5) * 0.025, (h1 - 0.5) * 0.02, 'YXZ');
        q.setFromEuler(e);
        m.compose(p, q, s);
        im.setMatrixAt(n, m);
        // kiln colours: orange to plum; a few pale replacements; darker down at the wet eave
        c.copy(base).offsetHSL((h2 - 0.5) * 0.03, (h1 - 0.5) * 0.15, (h3 - 0.5) * 0.14 - (k < 3 ? 0.04 : 0));
        if (h1 > 0.93) c.lerp(new THREE.Color('#c98f6e'), 0.6);
        if (h2 < 0.08) c.multiplyScalar(0.72);
        im.setColorAt(n++, c);
      }
    im.count = n;
    im.instanceMatrix.needsUpdate = true;
    if (im.instanceColor) im.instanceColor.needsUpdate = true;
    im.castShadow = true;
    im.receiveShadow = true;
    im.name = 'hero:tiles';
    im.computeBoundingSphere();
    extra.push(im);
    // sarking under the tiles, so nothing shows through the laps
    B.clay.c = mulc(paint('#5a4034'), 0.6);
    B.clay.quad([-hw + 0.12, eaveY - 0.01, eaveZ], [hw - 0.12, eaveY - 0.01, eaveZ], [hw - 0.12, ridgeY - 0.01, ridgeZ], [-hw + 0.12, ridgeY - 0.01, ridgeZ]);
  } else {
    // mid and far: the slope as one surface ridged along the fall, so it still catches light in lines
    B.clay.c = paint('#a86246');
    const n = lod === 2 ? cols : 1;
    for (let i = 0; i < n; i++) {
      const xa = -hw + 0.125 + (i / n) * (u.width - 0.25), xb = -hw + 0.125 + ((i + 1) / n) * (u.width - 0.25), xm = (xa + xb) / 2;
      const rise = lod === 2 ? 0.035 : 0;
      B.clay.quad([xa, eaveY, eaveZ], [xm, eaveY + rise, eaveZ], [xm, ridgeY + rise, ridgeZ], [xa, ridgeY, ridgeZ]);
      B.clay.quad([xm, eaveY + rise, eaveZ], [xb, eaveY, eaveZ], [xb, ridgeY, ridgeZ], [xm, ridgeY + rise, ridgeZ]);
    }
  }

  // ---- ridge, rear slope, jack roof, rear block beyond the airwell
  const cl = B.clay;
  cl.c = paint('#a25d43');
  cl.w = [0.1, 0, 0.35, 0.5];
  if (lod <= 2) {
    cl.push(M.T(-hw + 0.13, ridgeY + 0.02, ridgeZ).multiply(M.RZ(-Math.PI / 2)));
    cl.lathe([[0.085, 0], [0.085, u.width - 0.26]], 8, Math.PI, 0);
    cl.pop();
  }
  const rearRun = 3.4, rearY = ridgeY - rearRun * Math.tan(r.pitch);
  const ridgedSlope = (z0: number, y0: number, z1: number, y1: number) => {
    const n = lod <= 1 ? Math.round(cols / 1) : lod === 2 ? 6 : 1;
    for (let i = 0; i < n; i++) {
      const xa = -hw + 0.125 + (i / n) * (u.width - 0.25), xb = -hw + 0.125 + ((i + 1) / n) * (u.width - 0.25), xm = (xa + xb) / 2, rise = n > 1 ? 0.04 : 0;
      cl.c = mulc(paint('#a25d43'), 0.85 + 0.3 * hash(i * 3.3 + z0));
      cl.quad([xa, y0, z0], [xm, y0 + rise, z0], [xm, y1 + rise, z1], [xa, y1, z1]);
      cl.quad([xm, y0 + rise, z0], [xb, y0, z0], [xb, y1, z1], [xm, y1 + rise, z1]);
    }
  };
  ridgedSlope(ridgeZ, ridgeY, ridgeZ - rearRun, rearY);
  // jack roof: a raised strip of roof over a louvred clerestory, venting the stair hall
  if (lod <= 2) {
    const jz = ridgeZ + 0.9, jw = 1.5, jh = 0.55, jl = 1.7;
    tb.c = paint(u.paint.joinery);
    tb.box(-jw / 2, ridgeY - 0.5, jz - jl, jw / 2, ridgeY + jh, jz, 'y-');
    cl.c = paint('#9c5b42');
    cl.quad([-jw / 2 - 0.15, ridgeY + jh - 0.02, jz + 0.15], [0, ridgeY + jh + 0.35, jz + 0.15], [0, ridgeY + jh + 0.35, jz - jl - 0.15], [-jw / 2 - 0.15, ridgeY + jh - 0.02, jz - jl - 0.15]);
    cl.quad([0, ridgeY + jh + 0.35, jz + 0.15], [jw / 2 + 0.15, ridgeY + jh - 0.02, jz + 0.15], [jw / 2 + 0.15, ridgeY + jh - 0.02, jz - jl - 0.15], [0, ridgeY + jh + 0.35, jz - jl - 0.15]);
  }
  // airwell: the roof stops, a lower lean-to, then the rear block with its own ridge
  const awZ = ridgeZ - rearRun, depth = u.depth;
  pl.c = mulc(paint(u.paint.wall), 0.92);
  pl.w = [0.25, 0.1, 0.3, 0.3];
  pl.quad([-hw, 0, awZ], [-hw, rearY, awZ], [hw, rearY, awZ], [hw, 0, awZ]);
  const rbZ0 = awZ - 3.2, rbRidge = (rbZ0 + (eaveZ - depth)) / 2, rbY = rearY - 0.6;
  pl.quad([hw, 0, rbZ0], [hw, rbY, rbZ0], [-hw, rbY, rbZ0], [-hw, 0, rbZ0]);
  pl.w = [0, 0, 0, 0];
  cl.c = paint('#a25d43');
  ridgedSlope(rbRidge, rbY + (rbZ0 - rbRidge) * Math.tan(r.pitch) * 0.8, rbZ0, rbY);
  ridgedSlope(eaveZ - depth, rbY, rbRidge, rbY + (rbZ0 - rbRidge) * Math.tan(r.pitch) * 0.8);
  cl.w = [0, 0, 0, 0];
  // side (party) walls of the whole plot, so the unit is a solid from any angle
  pl.c = mulc(paint(u.paint.wall), 0.9);
  for (const sx of partySides(u)) {
    const x = sx * (hw + 0.125);
    const fy = u.storeys[0].y0, fz = -u.ffw.depth;
    // below the first floor the wall starts behind the five-foot way, which runs on through
    if (sx > 0) pl.quad([x, 0, fz], [x, 0, eaveZ - depth], [x, fy, eaveZ - depth], [x, fy, fz]);
    else pl.quad([x, 0, eaveZ - depth], [x, 0, fz], [x, fy, fz], [x, fy, eaveZ - depth]);
    const A: V3 = [x, fy, 0.0], Bq: V3 = [x, fy, eaveZ - depth], C: V3 = [x, rbY + 0.4, eaveZ - depth], D: V3 = [x, ridgeY + 0.3, ridgeZ], E: V3 = [x, eaveY + 0.3, 0.0];
    if (sx > 0) { pl.tri(A, Bq, C); pl.tri(A, C, D); pl.tri(A, D, E); }
    else { pl.tri(A, C, Bq); pl.tri(A, D, C); pl.tri(A, E, D); }
  }
  pl.quad([hw, 0, eaveZ - depth], [-hw, 0, eaveZ - depth], [-hw, rbY, eaveZ - depth], [hw, rbY, eaveZ - depth]);
}

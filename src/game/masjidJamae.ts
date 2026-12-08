import * as THREE from 'three';
import { Kit, templeMaterials, registerNightGlow, type AddOpts } from './templeKit';
import { TierLOD, weatheredPlaster } from './landmarkSculpt';
import { releaseAfterUpload } from './gpuMemory';

/**
 * Masjid Jamae (Chulia), 218 South Bridge Rd: the 1830s street gateway. A low gate block with an open
 * round arch between two chamfered piers under a heavy rounded canopy; two square, tapering minarets
 * of seven niche storeys and a latticed lantern under ribbed domes; and between them, on the roof, the
 * white miniature palace facade with its pierced screens.
 *
 * Olive green with white bands since the 2024 repaint. Built to dated photographs
 * (docs/realism/LANDMARK_REFS.md): across the road 2026-03-26, gateway 2026-09-18, minaret 2026-03-26.
 * Everything here is modelled: niches, arches and lattices are real openings with depth.
 */
const OLIVE = '#959a6c', OLIVE_DK = '#787c56', WHITE = '#f1eee4', DOME = '#9a9c72', VOID = '#14160f';
// 6.3 m wide (OSM frontage 5.95 m; the next-door shophouse's ground storey then measures 3.9 m), 4.88 m to the top of the canopy
export const JAMAE_GATE = { w: 6.3, d: 3.4, h: 4.88 };

/** wall plate (in the xy plane, facing +z, thickness t) with pointed-arch openings cut through it */
function pierced(w: number, h: number, t: number, holes: { x: number; y: number; w: number; h: number; kind?: 'point' | 'round' | 'diamond' }[]) {
  const s = new THREE.Shape();
  s.moveTo(-w / 2, 0); s.lineTo(w / 2, 0); s.lineTo(w / 2, h); s.lineTo(-w / 2, h); s.closePath();
  for (const o of holes) {
    const p = new THREE.Path();
    if (o.kind === 'diamond') { p.moveTo(o.x, o.y - o.h / 2); p.lineTo(o.x + o.w / 2, o.y); p.lineTo(o.x, o.y + o.h / 2); p.lineTo(o.x - o.w / 2, o.y); p.closePath(); }
    else if (o.kind === 'round') { const r = o.w / 2; p.moveTo(o.x - r, o.y); p.lineTo(o.x + r, o.y); p.lineTo(o.x + r, o.y + o.h - r); p.absarc(o.x, o.y + o.h - r, r, 0, Math.PI, false); p.closePath(); }
    else { const sp = o.y + o.h * 0.58; p.moveTo(o.x - o.w / 2, o.y); p.lineTo(o.x + o.w / 2, o.y); p.lineTo(o.x + o.w / 2, sp); p.quadraticCurveTo(o.x + o.w / 2, o.y + o.h * 0.86, o.x, o.y + o.h); p.quadraticCurveTo(o.x - o.w / 2, o.y + o.h * 0.86, o.x - o.w / 2, sp); p.closePath(); }
    s.holes.push(p);
  }
  const g = new THREE.ExtrudeGeometry(s, { depth: t, bevelEnabled: false, curveSegments: 6 });
  g.translate(0, 0, -t);
  return g;
}
const YAW = [0, Math.PI / 2, Math.PI, -Math.PI / 2];

export function buildJamaeGateway(): THREE.Group {
  const grp = new THREE.Group();
  grp.name = 'masjidJamaeGateway';
  const tm = templeMaterials();
  const glaze = (tm.painted as THREE.MeshStandardMaterial).clone(); glaze.roughness = 0.25;
  const plaster = weatheredPlaster(tm.render as THREE.MeshStandardMaterial, 1.25);
  // no dated night photograph exists: lit plausibly, as by the street lamps and its own bracket lamps (a faint warm wash)
  plaster.emissive = new THREE.Color('#c9b98a'); registerNightGlow(plaster, 0, 0.1);
  const M = { ...tm, glaze, plaster };
  const both = new Kit(), hi = new Kit(), lo = new Kit();
  const { w: GW, d: GD, h: GH } = JAMAE_GATE;
  const grime = (y0: number, h: number): AddOpts['ao'] => (p) => 0.8 + 0.2 * Math.min(1, Math.max(0, (p.y - y0) / h));
  // measured off the 2026-03-26 view from across the road (docs/realism/LANDMARK_REFS.md)
  const PW = 1.55, CAP = 3.9; // pier width; top of the pier shaft, where its capital starts
  const BANDS = [0.1, 1.05, 1.97, 2.89, 3.79];
  const AW = 2.89, SPRING = 2.46, CROWN = 3.47; // archway
  const cw = GW - 2 * PW, zp = GD / 2, zf = GD / 2 - 0.28; // pier front; the white panel sits back between the piers
  const archPath = (p: THREE.Path | THREE.Shape, w: number, y0: number, sp: number, cr: number, close = true) => {
    p.moveTo(-w / 2, y0); p.lineTo(w / 2, y0); p.lineTo(w / 2, sp);
    p.bezierCurveTo(w / 2, sp + (cr - sp) * 0.72, w * 0.2, cr - (cr - sp) * 0.06, 0, cr);
    p.bezierCurveTo(-w * 0.2, cr - (cr - sp) * 0.06, -w / 2, sp + (cr - sp) * 0.72, -w / 2, sp);
    if (close) p.closePath();
  };
  const archPlate = (w: number, h: number, t: number) => {
    const s = new THREE.Shape();
    s.moveTo(-w / 2, 0); s.lineTo(w / 2, 0); s.lineTo(w / 2, h); s.lineTo(-w / 2, h); s.closePath();
    const hole = new THREE.Path(); archPath(hole, AW, 0, SPRING, CROWN); s.holes.push(hole);
    return new THREE.ExtrudeGeometry(s, { depth: t, bevelEnabled: false, curveSegments: 14 }).translate(0, 0, -t);
  };

  // ---- gate block ---------------------------------------------------------------------------------
  for (const sz of [1, -1]) {
    const g = archPlate(cw + 0.2, CAP + 0.4, 0.34);
    if (sz < 0) g.rotateY(Math.PI);
    both.add('plaster', g.translate(0, 0, sz * zf), { tint: WHITE, ao: grime(0, 3) });
    // raised archivolt: a second, thinner plate whose face stands 3 cm proud round the opening
    const rim = new THREE.Shape(); archPath(rim, AW + 0.3, 0, SPRING + 0.02, CROWN + 0.16);
    const rh = new THREE.Path(); archPath(rh, AW, 0, SPRING, CROWN); rim.holes.push(rh);
    const rg = new THREE.ExtrudeGeometry(rim, { depth: 0.03, bevelEnabled: false, curveSegments: 14 });
    if (sz < 0) rg.rotateY(Math.PI);
    hi.add('plaster', rg.translate(0, 0, sz * zf), { tint: WHITE });
  }
  // passage: side walls, flat plastered soffit with two beams, clay-tile floor running out to the pavement
  for (const sx of [-1, 1]) both.box('plaster', 0.2, CAP + 0.3, 2 * zf - 0.6, sx * (AW / 2 + 0.1), 0, 0, { tint: WHITE, ao: grime(0, 2.5) });
  both.box('plaster', AW + 0.4, 0.2, 2 * zf - 0.6, 0, CROWN + 0.25, 0, { tint: '#e2dfd2', ao: 0.8 });
  for (const bz of [-0.6, 0.6]) hi.box('plaster', AW, 0.16, 0.22, 0, CROWN + 0.1, bz, { tint: '#d8d4c4' });
  both.box('terracotta', AW + 0.2, 0.025, GD - 0.1, 0, 0, 0, { tint: '#8c4a38' });
  // fretwork screen in the head of the arch: dark timber, the shahada across the top, the name round the lower edge
  {
    const sh = new THREE.Shape(); archPath(sh, AW - 0.04, 2.0, SPRING, CROWN - 0.03, false);
    // lower edge: a second arch springing lower and rising to 2.77 m
    sh.lineTo(-AW / 2 + 0.02, 2.0);
    const g = new THREE.ShapeGeometry(sh, 14);
    const cut = new THREE.Shape(); archPath(cut, AW - 0.04, 1.9, 2.0, 2.77);
    const uvp = g.attributes.position as THREE.BufferAttribute, uv = new Float32Array(uvp.count * 2);
    for (let i = 0; i < uvp.count; i++) { uv[i * 2] = (uvp.getX(i) + AW / 2) / AW; uv[i * 2 + 1] = (uvp.getY(i) - 2.0) / (CROWN - 2.0); }
    g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    const scr = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ map: screenTexture(AW, CROWN - 2.0, (x, y) => { // inside the lower arch = open
      const t = Math.abs(x) / (AW / 2 - 0.02); const yy = 2.0 + (2.77 - 2.0) * Math.sqrt(Math.max(0, 1 - t * t)) * (1 - 0.12 * t); return y < yy; }), alphaTest: 0.5, side: THREE.DoubleSide, roughness: 0.6 }));
    scr.position.z = zf - 0.2; grp.add(scr);
    void cut;
  }
  // piers: half-octagon bastions, slightly battered, with five white roll bands
  const r0 = PW / 2 / Math.cos(Math.PI / 8);
  const oct = (rt: number, rb: number, h: number) => new THREE.CylinderGeometry(rt, rb, h, 8, 1, false, Math.PI / 8).scale(1, 1, 0.5);
  for (const sx of [-1, 1]) {
    const px = sx * (GW / 2 - PW / 2);
    both.box('plaster', PW, CAP + 0.98, GD - 0.8, px, 0, 0, { tint: OLIVE, ao: grime(0, 3) });
    for (const sz of [1, -1]) {
      const pz = sz * (zp - 0.42);
      both.add('plaster', oct(r0, r0 * 1.025, CAP).translate(px, CAP / 2, pz), { tint: OLIVE, ao: grime(0, 3) });
      for (const by of BANDS) for (const [dr, hh, dy] of [[0.03, 0.04, -0.02], [0.075, 0.075, 0.02], [0.03, 0.04, 0.095]] as [number, number, number][])
        both.add('plaster', oct(r0 * 1.012 + dr, r0 * 1.012 + dr, hh).translate(px, by + dy + hh / 2, pz), { tint: WHITE });
      // capital: a cove swelling to a heavy roll under a thin white slab
      const prof: [number, number][] = [[0, 0], [0.02, 0.14], [0.08, 0.4], [0.16, 0.56], [0.2, 0.68], [0.2, 0.82], [0.14, 0.92], [0.05, 0.97]];
      both.add('plaster', new THREE.LatheGeometry(prof.map(([e, yy]) => new THREE.Vector2(r0 + e, yy)), 8, Math.PI / 8).scale(1, 1, 0.5).translate(px, CAP, pz), { tint: OLIVE, ao: (p) => 0.74 + 0.26 * Math.min(1, (p.y - CAP) / 0.9) });
      hi.add('plaster', oct(r0 + 0.1, r0 + 0.1, 0.06).translate(px, CAP + 0.97 + 0.035, pz), { tint: '#d9d6c6' });
    }
    both.box('plaster', PW + 0.06, 0.07, GD + 0.04, px, 0, 0, { tint: WHITE });
  }
  // canopy between the piers: a plastered pent roof with standing seams over a shadowed fascia
  for (const sz of [1, -1]) {
    const zw = sz * (zf + 0.02), ze = sz * (zf + 0.7);
    const quad = (pts: number[], tint: string, a: number) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3)); g.setIndex(sz > 0 ? [0, 1, 2, 0, 2, 3] : [0, 2, 1, 0, 3, 2]); g.computeVertexNormals(); both.add('plaster', g, { tint, ao: a }); };
    const x0 = -cw / 2 - 0.1, x1 = cw / 2 + 0.1;
    // rounded sheet-metal hood: a convex quarter-round in six strips, standing seams with rivet heads
    const NS = 6, hy = (t: number) => CAP + 0.26 + (GH - CAP - 0.26) * (0.55 * t + 0.45 * Math.sin((t * Math.PI) / 2)), hz = (t: number) => ze + (zw - ze) * t; for (let i = 0; i < NS; i++) { const yA = hy(i / NS), yB = hy((i + 1) / NS), zA = hz(i / NS), zB = hz((i + 1) / NS); quad([x0, yA, zA, x1, yA, zA, x1, yB, zB, x0, yB, zB], '#8a8d66', 0.86 + 0.14 * (i / NS)); }
    for (let s5 = 0; s5 <= 5; s5++) { const sx5 = x0 + (s5 * (x1 - x0)) / 5 + (s5 === 0 ? 0.03 : s5 === 5 ? -0.03 : 0); for (let i = 0; i <= 8; i++) { const t = (i / 8) * 0.96; hi.add('plaster', new THREE.SphereGeometry(0.014, 5, 4).translate(sx5, hy(t) + 0.008, hz(t)), { tint: '#777a58' }); } for (let i = 0; i < NS; i++) { const t0 = i / NS, t1 = (i + 1) / NS, len = Math.hypot(hy(t1) - hy(t0), hz(t1) - hz(t0)); hi.add('plaster', new THREE.BoxGeometry(0.03, 0.022, len).rotateX(-Math.atan2(hy(t1) - hy(t0), hz(t1) - hz(t0))).translate(sx5, (hy(t0) + hy(t1)) / 2 + 0.006, (hz(t0) + hz(t1)) / 2), { tint: '#7f8260' }); } }
    quad([x0, CAP + 0.14, ze - sz * 0.03, x1, CAP + 0.14, ze - sz * 0.03, x1, CAP + 0.26, ze, x0, CAP + 0.26, ze], OLIVE, 0.8); // lip
    quad([x0, CAP + 0.05, zw, x1, CAP + 0.05, zw, x1, CAP + 0.14, ze - sz * 0.03, x0, CAP + 0.14, ze - sz * 0.03], OLIVE_DK, 0.6); // soffit
  }
  both.box('plaster', GW - 0.1, GH - CAP - 0.3, GD - 0.9, 0, CAP + 0.3, 0, { tint: OLIVE, ao: 0.9 });
  both.box('plaster', GW - 0.3, 0.05, GD - 0.5, 0, GH, 0, { tint: '#8a8f78' });
  // rainwater pipe down the right-hand pier, a service cable sagging across, weeds rooted on the hood
  both.add('plaster', new THREE.CylinderGeometry(0.05, 0.05, GH - 0.1, 8).translate(GW / 2 - 0.08, (GH - 0.1) / 2, zp - 0.05), { tint: OLIVE_DK });
  for (const by of [0.6, 2.4, 4.2]) hi.box('plaster', 0.14, 0.04, 0.1, GW / 2 - 0.08, by, zp - 0.06, { tint: OLIVE_DK });
  { const pts: THREE.Vector3[] = []; for (let i = 0; i <= 12; i++) { const t = i / 12; pts.push(new THREE.Vector3(1.9 - t * 0.5, 6.6 - t * 3.4 - Math.sin(t * Math.PI) * 0.35, zp - 0.25 + t * 0.12)); } hi.add('void', new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 16, 0.012, 4), { tint: '#1a1a18' }); }
  for (const [wx, n] of [[-1.25, 5], [-0.9, 3], [0.35, 2], [1.3, 3]] as [number, number][]) for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI + wx; const blade = new THREE.ConeGeometry(0.035, 0.26 + 0.1 * ((i * 7) % 3), 4).rotateZ(Math.cos(a) * 0.5).rotateX(Math.sin(a) * 0.5).translate(wx + Math.cos(a) * 0.08, GH + 0.14, zf + 0.25 + Math.sin(a) * 0.06); hi.add('plaster', blade, { tint: i % 2 ? '#5f7a3a' : '#7a8f48' }); }
  // bracket lamps on the pier capitals, floodlights on the roof
  for (const sx of [-1, 1]) { hi.box('void', 0.09, 0.2, 0.09, sx * (GW / 2 - PW / 2), CAP - 0.02, zp + 0.14, { tint: '#d8d8d2' }); hi.box('lamp', 0.07, 0.07, 0.07, sx * (GW / 2 - PW / 2), CAP - 0.1, zp + 0.14, {}); hi.box('void', 0.26, 0.16, 0.1, sx * (GW / 2 - PW / 2), GH + 0.12, zp - 0.3, { tint: '#cfcfc8' }); }

  // ---- minarets: square, tapering, seven storeys of paired niches, a latticed lantern, a ribbed dome ----
  const FLOORS = [4.9, 5.71, 6.55, 7.4, 8.27, 9.11, 9.92, 10.73, 11.01, 11.43];
  const WIDTH = (y: number) => 1.34 - ((y - 4.9) / (11.43 - 4.9)) * 0.36;
  for (const sx of [-1, 1]) {
    const mx = sx * 2.27, mz = zp - 0.3 - 0.67;
    for (let k = 0; k < FLOORS.length - 1; k++) {
      const y = FLOORS[k], h = FLOORS[k + 1] - y, s = WIDTH(y + h / 2);
      const blank = k === 7, lantern = k === 8;
      const t = 0.14;
      for (const yaw of YAW) {
        const holes = blank ? [] : lantern
          ? (() => { const a: { x: number; y: number; w: number; h: number; kind: 'diamond' }[] = []; const n = 5, m = 3, cw2 = (s * 0.62) / n, chh = (h * 0.62) / m; for (let i = 0; i < n * 2 - 1; i++) for (let j = 0; j < m * 2 - 1; j++) { if ((i + j) % 2) continue; a.push({ x: (i - (n - 1)) * cw2 / 2, y: h * 0.47 + (j - (m - 1)) * chh / 2, w: cw2 * 0.78, h: chh * 0.78, kind: 'diamond' }); } return a; })()
          : [-1, 1].map((q) => ({ x: q * s * 0.155, y: h * 0.4, w: 0.15, h: 0.21, kind: 'round' as const }));
        const g = pierced(s, h - 0.14, t, holes).translate(0, 0, s / 2).rotateY(yaw).translate(mx, y, mz);
        both.add('plaster', g, { tint: OLIVE, ao: (p) => 0.86 + 0.14 * Math.min(1, (p.y - y) / h) });
        if (!blank && !lantern) for (const q of [-1, 1]) {
          // the square sunk panel round each niche, drawn by its raised border
          const fx = q * s * 0.155, fw = 0.27, fh = 0.35, fy = y + h * 0.4 - 0.06;
          for (const [bx, by, bw, bh] of [[fx, fy, fw, 0.022], [fx, fy + fh, fw, 0.022], [fx - fw / 2, fy, 0.022, fh + 0.022], [fx + fw / 2, fy, 0.022, fh + 0.022]] as [number, number, number, number][])
            hi.add('plaster', new THREE.BoxGeometry(bw + 0.012, bh + 0.012, 0.028).translate(bx, by + bh / 2, s / 2 + 0.012).rotateY(yaw).translate(mx, 0, mz), { tint: '#c3c79e' });
        }
      }
      both.box('void', s - 2 * t + 0.02, h - 0.14, s - 2 * t + 0.02, mx, y, mz, { tint: lantern ? '#3a3c30' : '#262a1c' });
      lo.box('plaster', s, h, s, mx, y, mz, { tint: OLIVE });
      // white cornice: three fillets flaring outward
      for (const [e, hh, dy] of [[0.035, 0.04, 0.0], [0.085, 0.045, 0.04], [0.14, 0.055, 0.085]] as [number, number, number][]) both.box('plaster', s + 2 * e, hh, s + 2 * e, mx, y + h - 0.14 + dy, mz, { tint: WHITE });
    }
    const yd = FLOORS[FLOORS.length - 1], R = 0.45;
    const dome = new THREE.LatheGeometry([[R * 0.98, 0], [R * 1.04, R * 0.2], [R * 1.0, R * 0.48], [R * 0.84, R * 0.78], [R * 0.56, R * 1.02], [R * 0.24, R * 1.16], [0.05, R * 1.22]].map(([r, hh]) => new THREE.Vector2(r, hh)), 32);
    const dp = dome.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < dp.count; i++) { const a = Math.atan2(dp.getZ(i), dp.getX(i)); const k = 1 + 0.035 * Math.abs(Math.cos(a * 8)); dp.setX(i, dp.getX(i) * k); dp.setZ(i, dp.getZ(i) * k); }
    dome.computeVertexNormals();
    both.add('plaster', dome.translate(mx, yd, mz), { tint: DOME, ao: (p, n) => 0.8 + 0.2 * Math.max(0, n.y) });
    both.add('plaster', new THREE.LatheGeometry([[0.07, 0], [0.09, 0.04], [0.04, 0.08], [0.08, 0.14], [0.03, 0.2], [0.055, 0.25], [0.012, 0.3], [0.01, 0.44], [0, 0.46]].map(([r, hh]) => new THREE.Vector2(r, hh)), 10).translate(mx, yd + R * 1.2, mz), { tint: OLIVE_DK });
  }

  // ---- miniature palace facade on the roof between the minarets ------------------------------------
  {
    const PWD = 3.2, z0 = zp - 0.55, y0 = GH + 0.02;
    const lower: { x: number; y: number; w: number; h: number; kind?: 'point' }[] = [{ x: 0, y: 0.06, w: 0.34, h: 0.56 }];
    for (const sx of [-1, 1]) for (let i = 0; i < 5; i++) lower.push({ x: sx * (0.42 + i * 0.25), y: 0.1, w: 0.12, h: 0.32 });
    for (const sz of [1, -1]) { const g = pierced(PWD, 0.8, 0.12, lower); if (sz < 0) g.rotateY(Math.PI); both.add('plaster', g.translate(0, y0, sz > 0 ? z0 : z0 - 0.45), { tint: WHITE, ao: 0.95 }); }
    both.box('plaster', PWD + 0.08, 0.06, 0.66, 0, y0 + 0.8, z0 - 0.28, { tint: WHITE });
    both.box('plaster', PWD + 0.05, 0.04, 0.17, 0, y0 + 0.5, z0 + 0.02, { tint: WHITE });
    both.box('void', PWD - 0.2, 0.7, 0.04, 0, y0 + 0.04, z0 - 0.3, { tint: '#3a3c34' });
    const up: { x: number; y: number; w: number; h: number }[] = [{ x: -0.24, y: 0.22, w: 0.1, h: 0.12 }, { x: 0, y: 0.22, w: 0.1, h: 0.12 }, { x: 0.24, y: 0.22, w: 0.1, h: 0.12 }];
    both.add('plaster', pierced(0.95, 0.66, 0.1, up).translate(0, y0 + 0.86, z0 - 0.05), { tint: WHITE });
    both.box('void', 0.85, 0.6, 0.04, 0, y0 + 0.86, z0 - 0.24, { tint: '#2a2c24' });
    both.box('plaster', 1.05, 0.06, 0.26, 0, y0 + 1.52, z0 - 0.1, { tint: WHITE });
    for (const sx of [-1, 1]) {
      const tx = sx * 0.56;
      both.add('plaster', new THREE.CylinderGeometry(0.125, 0.135, 1.54, 12).translate(tx, y0 + 0.77, z0 - 0.02), { tint: WHITE, ao: 0.95 });
      for (const ry of [0.5, 0.8, 1.5]) both.add('plaster', new THREE.CylinderGeometry(0.16, 0.16, 0.05, 12).translate(tx, y0 + ry, z0 - 0.02), { tint: WHITE });
      both.add('plaster', new THREE.SphereGeometry(0.15, 14, 8, 0, Math.PI * 2, 0, Math.PI * 0.62).translate(tx, y0 + 1.6, z0 - 0.02), { tint: WHITE, ao: (p, n) => 0.85 + 0.15 * Math.max(0, n.y) });
      const sw = PWD / 2 - 0.72, n = 5, m = 3, holes: { x: number; y: number; w: number; h: number; kind: 'diamond' }[] = [];
      for (let i = 0; i < n * 2 - 1; i++) for (let j = 0; j < m * 2 - 1; j++) { if ((i + j) % 2) continue; holes.push({ x: -sw / 2 + ((i + 1) * sw) / (n * 2), y: ((j + 1) * 0.62) / (m * 2), w: (sw / n) * 0.74, h: (0.62 / m) * 0.74, kind: 'diamond' }); }
      both.add('plaster', pierced(sw, 0.62, 0.06, holes).translate(sx * (0.7 + sw / 2), y0 + 0.86, z0 - 0.04), { tint: WHITE });
      both.box('plaster', sw + 0.04, 0.05, 0.1, sx * (0.7 + sw / 2), y0 + 1.48, z0 - 0.07, { tint: WHITE });
    }
    lo.box('plaster', PWD, 1.5, 0.3, 0, y0, z0 - 0.15, { tint: WHITE });
  }

  // ---- the wall panel left of the gate: green glazed vent tile and the brass monument plaque ---------------
  {
    const ww = 1.6, x0 = -GW / 2 - ww / 2, wz = zp - 0.35;
    both.add('plaster', pierced(ww, 4.8, 0.3, [{ x: 0.25, y: 4.05, w: 0.3, h: 0.3, kind: 'diamond' }]).translate(x0, 0, wz), { tint: OLIVE, ao: grime(0, 3) });
    both.box('plaster', ww, 0.1, 0.36, x0, 4.8, wz - 0.15, { tint: OLIVE });
    both.box('void', 0.4, 0.4, 0.04, x0 + 0.25, 3.85, wz - 0.3, { tint: '#22301f' });
    // square vent with a pierced rosette: ring, hub and eight petals
    hi.add('plaster', new THREE.TorusGeometry(0.12, 0.022, 5, 16).translate(x0 + 0.25, 4.05, wz - 0.1), { tint: '#cfd2bc' });
    hi.add('plaster', new THREE.CylinderGeometry(0.03, 0.03, 0.04, 8).rotateX(Math.PI / 2).translate(x0 + 0.25, 4.05, wz - 0.1), { tint: '#cfd2bc' });
    for (let i = 0; i < 8; i++) hi.add('plaster', new THREE.BoxGeometry(0.1, 0.022, 0.03).translate(0.07, 0, 0).rotateZ((i * Math.PI) / 4).translate(x0 + 0.25, 4.05, wz - 0.1), { tint: '#cfd2bc' });
    const plaque = new THREE.Mesh(new THREE.PlaneGeometry(0.55, 1.65), new THREE.MeshStandardMaterial({ map: plaqueTexture(), roughness: 0.4, metalness: 0.6 }));
    plaque.position.set(x0 - 0.1, 1.95, wz + 0.016); grp.add(plaque);
    hi.box('gold', 0.59, 1.69, 0.02, x0 - 0.1, 1.105, wz, { tint: '#b48a2e' });
  }

  grp.add(both.build(M));
  const lod = new TierLOD({ low: 0.6, medium: 0.9, high: 1 }, false);
  lod.addLevel(hi.build(M), 0);
  lod.addLevel(lo.build(M, false), 90);
  grp.add(lod);
  (window as any).__templeTris = { ...((window as any).__templeTris || {}), jamaeGate: { near: Math.round(both.tris + hi.tris), far: Math.round(both.tris + lo.tris) } };
  return grp;
}

/** Timber fretwork in the head of the gateway arch: pierced lattice, the shahada in the top band, the mosque's name round the lower edge. */
function screenTexture(w: number, h: number, open: (x: number, y: number) => boolean): THREE.CanvasTexture {
  const cv = document.createElement('canvas');
  cv.width = 1024; cv.height = Math.round((1024 * h) / w);
  const c = cv.getContext('2d')!;
  const H = cv.height;
  c.fillStyle = '#3a2418'; c.fillRect(0, 0, 1024, H);
  // pierced lattice: clear diamonds
  c.globalCompositeOperation = 'destination-out';
  for (let j = 0; j < 30; j++) for (let i = 0; i < 44; i++) { const x = i * 24 + (j % 2 ? 12 : 0), y = j * 18; c.beginPath(); c.moveTo(x, y - 6); c.lineTo(x + 7, y); c.lineTo(x, y + 6); c.lineTo(x - 7, y); c.fill(); }
  c.globalCompositeOperation = 'source-over';
  // solid bands for the lettering
  c.fillStyle = '#2e1c12'; c.fillRect(262, H * 0.11, 500, H * 0.15);
  c.fillStyle = '#f1eee4'; c.textAlign = 'center'; c.textBaseline = 'middle';
  c.font = `${Math.round(H * 0.095)}px "Geeza Pro", "Noto Naskh Arabic", "Arial", serif`;
  c.fillText('لا إله إلا الله محمد رسول الله', 512, H * 0.185, 470);
  // name on a band following the lower arch
  const txt = 'JAMAE (CHULIA) MOSQUE';
  c.font = `bold ${Math.round(H * 0.075)}px Georgia, serif`;
  // letters stand on a band 9 cm above the lower arch, each turned to the curve
  const edge = (x: number) => { const t = Math.min(0.999, Math.abs(x) / (w / 2 - 0.02)); return 2.0 + 0.77 * Math.sqrt(1 - t * t) * (1 - 0.12 * t); };
  for (let pass = 0; pass < 2; pass++) for (let i = 0; i < txt.length; i++) {
    const x = -1.02 + (2.04 * (i + 0.5)) / txt.length, wy = edge(x) + 0.1, sl = (edge(x + 0.02) - edge(x - 0.02)) / 0.04;
    c.save(); c.translate((x / w + 0.5) * 1024, H * (1 - (wy - 2.0) / h)); c.rotate(-Math.atan(sl));
    if (pass === 0) { c.fillStyle = '#2e1c12'; c.fillRect(-24, -H * 0.05, 48, H * 0.1); } else { c.fillStyle = '#f1eee4'; c.fillText(txt[i], 0, 0); }
    c.restore();
  }
  // clear everything inside the lower arch
  const id = c.getImageData(0, 0, 1024, H);
  for (let y = 0; y < H; y++) for (let x = 0; x < 1024; x++) { const wx = (x / 1024 - 0.5) * w, wy = 2.0 + (1 - y / H) * h; if (open(wx, wy)) id.data[(x + y * 1024) * 4 + 3] = 0; }
  c.putImageData(id, 0, 0);
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  return t;
}

/** The brass monument plaque on the wall left of the gate (heading only; body text set as fine lines of type). */
function plaqueTexture(): THREE.CanvasTexture {
  const cv = document.createElement('canvas');
  cv.width = 256; cv.height = 620;
  const c = cv.getContext('2d')!;
  c.fillStyle = '#c59a34'; c.fillRect(0, 0, 256, 620);
  c.strokeStyle = '#5a4210'; c.lineWidth = 3; c.strokeRect(8, 8, 240, 604);
  c.fillStyle = '#2e2208'; c.textAlign = 'center';
  c.font = 'bold 19px Georgia, serif'; c.fillText('JAMAE MOSQUE', 128, 44);
  c.font = '13px Georgia, serif'; c.fillText('(CHULIA)', 128, 62);
  c.font = '10px Georgia, serif'; c.textAlign = 'left';
  const text = 'This mosque was established by the Chulias, Tamil Muslims from the Coromandel Coast of South India, under the leadership of Anser Saib, about 1826. The present building, completed in the 1830s, combines a South Indian gateway with a prayer hall in the Neo-Classical style. It was gazetted as a National Monument in 1974.';
  let line = '', y = 92;
  for (const wd of text.split(' ')) { if (c.measureText(line + wd).width > 212) { c.fillText(line, 22, y); y += 14; line = ''; } line += wd + ' '; }
  c.fillText(line, 22, y);
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  releaseAfterUpload(t);
  return t;
}

/** Clay-tiled hipped roof over the main prayer hall: centre (cx, cz), long axis (ux, uz), half-length hl, half-width hw. */
export function buildJamaeHallRoof(cx: number, cz: number, ux: number, uz: number, hl: number, hw: number, y: number, rise: number): THREE.Group {
  const kit = new Kit();
  const vx = -uz, vz = ux;
  const P = (a: number, b: number, yy: number) => new THREE.Vector3(cx + ux * a + vx * b, yy, cz + uz * a + vz * b);
  const e = 0.7, r = hl - hw; // eaves overhang; half-length of the ridge
  const c = [P(-hl - e, -hw - e, y), P(hl + e, -hw - e, y), P(hl + e, hw + e, y), P(-hl - e, hw + e, y)];
  const r0 = P(-Math.max(r, 0.4), 0, y + rise), r1 = P(Math.max(r, 0.4), 0, y + rise);
  const face = (pts: THREE.Vector3[]) => {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pts.flatMap((p) => [p.x, p.y, p.z]), 3));
    g.setIndex(pts.length === 4 ? [0, 1, 2, 0, 2, 3] : [0, 1, 2]);
    g.computeVertexNormals();
    if ((g.attributes.normal as THREE.BufferAttribute).getY(0) < 0) { g.setIndex(pts.length === 4 ? [0, 2, 1, 0, 3, 2] : [0, 2, 1]); g.computeVertexNormals(); }
    kit.add('terracotta', g, { tint: '#b65a3a', ao: (p) => 0.82 + 0.18 * Math.min(1, (p.y - y) / rise) });
  };
  face([c[0], c[1], r1, r0]); face([c[2], c[3], r0, r1]); face([c[1], c[2], r1]); face([c[3], c[0], r0]);
  // roll ridges along the hips and the top
  const roll = (a: THREE.Vector3, b: THREE.Vector3) => { const d = b.clone().sub(a); const g = new THREE.CylinderGeometry(0.13, 0.13, d.length(), 8); g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.clone().normalize())); g.translate((a.x + b.x) / 2, (a.y + b.y) / 2 + 0.04, (a.z + b.z) / 2); kit.add('terracotta', g, { tint: '#9c4a30' }); };
  roll(r0, r1); roll(c[0], r0); roll(c[3], r0); roll(c[1], r1); roll(c[2], r1);
  // eaves fascia
  for (let i = 0; i < 4; i++) { const a = c[i], b = c[(i + 1) % 4], d = b.clone().sub(a); kit.box('plaster', d.length(), 0.22, 0.12, (a.x + b.x) / 2, y - 0.2, (a.z + b.z) / 2, { tint: WHITE, ry: -Math.atan2(d.z, d.x) }); }
  const g = kit.build({ ...templeMaterials(), plaster: templeMaterials().render });
  g.name = 'masjidJamaeHallRoof';
  return g;
}

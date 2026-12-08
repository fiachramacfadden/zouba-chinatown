import * as THREE from 'three';
import { Kit, templeMaterials, type AddOpts } from './templeKit';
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
const OLIVE = '#84875f', OLIVE_DK = '#6b6e4e', WHITE = '#f1eee4', DOME = '#9a9c72', VOID = '#14160f';
export const JAMAE_GATE = { w: 8.3, d: 4.0, h: 5.6 };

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
  const M = { ...tm, glaze, plaster: weatheredPlaster(tm.render as THREE.MeshStandardMaterial, 1) };
  const both = new Kit(), hi = new Kit(), lo = new Kit();
  const { w: GW, d: GD, h: GH } = JAMAE_GATE;
  const grime = (y0: number, h: number): AddOpts['ao'] => (p) => 0.8 + 0.2 * Math.min(1, Math.max(0, (p.y - y0) / h));
  const PW = 1.95, CAN = 4.55; // pier width, underside of the canopy
  const zf = GD / 2 - 0.45; // the central panel sits back between the piers

  // ---- gate block ---------------------------------------------------------------------------------
  // central white panel with the round arch (3.7 m wide, 4.3 m to the crown), moulded archivolt
  const AW = 3.7, AH = 4.3, cw = GW - 2 * PW;
  for (const sz of [1, -1]) {
    const g = pierced(cw + 0.3, CAN, 0.4, [{ x: 0, y: 0, w: AW, h: AH, kind: 'round' }]);
    if (sz < 0) g.rotateY(Math.PI);
    g.translate(0, 0, sz * zf);
    both.add('plaster', g, { tint: WHITE, ao: grime(0, 3) });
    const arch = new THREE.TorusGeometry(AW / 2 + 0.1, 0.085, 6, 24, Math.PI).translate(0, AH - AW / 2, sz * (zf + 0.02));
    both.add('plaster', arch, { tint: WHITE });
    for (const sx of [-1, 1]) both.box('plaster', 0.17, AH - AW / 2, 0.14, sx * (AW / 2 + 0.1), 0, sz * (zf + 0.02), { tint: WHITE, ao: grime(0, 2) });
    hi.box('plaster', 0.26, 0.5, 0.2, 0, AH - 0.1, sz * (zf + 0.06), { tint: WHITE }); // keystone
  }
  // imposts at the arch springing, as moulded blocks
  for (const sz of [1, -1]) {
    for (const sx of [-1, 1]) { both.box('plaster', 0.5, 0.16, 0.24, sx * (AW / 2 + 0.1), AH - AW / 2 - 0.08, sz * (zf + 0.05), { tint: WHITE }); both.box('plaster', 0.42, 0.07, 0.2, sx * (AW / 2 + 0.1), AH - AW / 2 - 0.16, sz * (zf + 0.04), { tint: WHITE }); }
  }
  // passage: side walls, barrel soffit with ribs, tiled floor
  for (const sx of [-1, 1]) both.box('plaster', 0.3, AH - AW / 2, 2 * zf - 0.8, sx * (AW / 2 + 0.15), 0, 0, { tint: WHITE, ao: grime(0, 2.5) });
  const sof = new THREE.CylinderGeometry(AW / 2, AW / 2, 2 * zf - 0.8, 20, 1, true, Math.PI / 2, Math.PI).rotateX(Math.PI / 2).translate(0, AH - AW / 2, 0);
  { const ix = sof.index!.array as Uint16Array; for (let i = 0; i < ix.length; i += 3) { const t = ix[i + 1]; ix[i + 1] = ix[i + 2]; ix[i + 2] = t; } sof.computeVertexNormals(); }
  both.add('plaster', sof, { tint: '#e2dfd2', ao: 0.8 });
  for (let i = -2; i <= 2; i++) hi.add('plaster', new THREE.TorusGeometry(AW / 2 - 0.03, 0.05, 5, 20, Math.PI).translate(0, AH - AW / 2, i * 0.55), { tint: OLIVE });
  both.box('terracotta', AW + 0.6, 0.06, GD, 0, 0, 0, { tint: '#8c4a38' });
  // piers: chamfered (half-octagon) bastions with five white bands
  for (const sx of [-1, 1]) {
    const px = sx * (GW / 2 - PW / 2);
    both.box('plaster', PW, CAN, GD - 0.9, px, 0, 0, { tint: OLIVE, ao: grime(0, 3) });
    for (const sz of [1, -1]) {
      const oct = new THREE.CylinderGeometry(PW / 2 / Math.cos(Math.PI / 8), PW / 2 / Math.cos(Math.PI / 8), CAN, 8, 1, false, Math.PI / 8).scale(1, 1, 0.62).translate(px, CAN / 2, sz * (GD / 2 - 0.62));
      both.add('plaster', oct, { tint: OLIVE, ao: grime(0, 3) });
      for (const by of [0.1, 1.2, 2.3, 3.4, 4.36]) {
        const r0 = PW / 2 / Math.cos(Math.PI / 8);
        for (const [dr, hh, dy] of [[0.035, 0.05, 0], [0.07, 0.07, 0.05], [0.035, 0.05, 0.12]] as [number, number, number][])
          both.add('plaster', new THREE.CylinderGeometry(r0 + dr, r0 + dr, hh, 8, 1, false, Math.PI / 8).scale(1, 1, 0.62).translate(px, by + dy + hh / 2, sz * (GD / 2 - 0.62)), { tint: WHITE });
      }
    }
    // weathered render breaks: a raised dado rail and a skirting roll round each bastion
    for (const sz of [1, -1]) {
      const r0 = PW / 2 / Math.cos(Math.PI / 8);
      for (const [by, dr, hh] of [[0.22, 0.05, 0.3], [0.52, 0.025, 0.05], [1.0, 0.018, 0.035]] as [number, number, number][])
        both.add('plaster', new THREE.CylinderGeometry(r0 + dr, r0 + dr, hh, 8, 1, false, Math.PI / 8).scale(1, 1, 0.62).translate(px, by + hh / 2, sz * (GD / 2 - 0.62)), { tint: by < 0.3 ? OLIVE_DK : OLIVE });
    }
    // plinth
    both.box('plaster', PW + 0.12, 0.1, GD + 0.1, px, 0, 0, { tint: WHITE });
  }
  // canopy: a heavy rounded cornice across the front, swelling round each pier
  {
    const prof: [number, number][] = [[0, 0], [0.18, 0.06], [0.34, 0.2], [0.42, 0.42], [0.42, 0.62], [0.3, 0.8], [0.08, 0.92], [0, 1.05]];
    for (const sz of [1, -1]) {
      for (let i = 0; i < prof.length - 1; i++) {
        const [e0, y0] = prof[i], [e1, y1] = prof[i + 1];
        const zc = GD / 2 - 0.5;
        const pos = [-GW / 2, CAN + y0, sz * (zc + e0), GW / 2, CAN + y0, sz * (zc + e0), GW / 2, CAN + y1, sz * (zc + e1), -GW / 2, CAN + y1, sz * (zc + e1)];
        const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(sz > 0 ? [0, 1, 2, 0, 2, 3] : [0, 2, 1, 0, 3, 2]); g.computeVertexNormals();
        both.add('plaster', g, { tint: OLIVE, ao: 0.78 + 0.22 * (i / prof.length) });
      }
      for (const sx of [-1, 1]) {
        const px = sx * (GW / 2 - PW / 2), r0 = PW / 2 / Math.cos(Math.PI / 8);
        const cap = new THREE.LatheGeometry(prof.map(([e, yy]) => new THREE.Vector2(r0 + e, yy)), 8, Math.PI / 8).scale(1, 1, 0.62).translate(px, CAN, sz * (GD / 2 - 0.62));
        both.add('plaster', cap, { tint: OLIVE, ao: (p) => 0.78 + 0.22 * Math.min(1, (p.y - CAN) / 1) });
      }
    }
    both.box('plaster', GW + 0.1, 1.05, GD - 1.0, 0, CAN, 0, { tint: OLIVE, ao: 0.9 });
    both.box('plaster', GW - 0.4, 0.06, GD - 0.4, 0, GH, 0, { tint: '#8a8f78' });
  }
  // floodlights on the canopy and bracket lamps on the piers
  for (const fx of [-GW / 2 + 0.7, GW / 2 - 0.7]) { hi.box('void', 0.3, 0.2, 0.12, fx, GH + 0.08, GD / 2 - 0.2, { tint: '#d8d8d2' }); hi.box('void', 0.1, 0.22, 0.1, fx * 0.97, CAN - 0.5, GD / 2 + 0.05, { tint: '#cfcfc8' }); }

  // ---- minarets -----------------------------------------------------------------------------------
  const TH = 1.3, TIERS = 7;
  for (const sx of [-1, 1]) {
    const mx = sx * (GW / 2 - PW / 2 + 0.02), mz = GD / 2 - 1.2;
    let y = GH - 0.4, s = 1.78;
    for (let k = 0; k <= TIERS; k++) {
      const lantern = k === TIERS, h = lantern ? 0.95 : TH;
      const t = 0.2; // wall thickness: the niches are that deep
      for (const yaw of YAW) {
        const holes = lantern
          ? (() => { const a: { x: number; y: number; w: number; h: number; kind: 'diamond' }[] = []; const n = 5, m = 3, cw2 = (s * 0.56) / n, chh = (h * 0.5) / m; for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) a.push({ x: (i - (n - 1) / 2) * cw2, y: h * 0.48 + (j - (m - 1) / 2) * chh, w: cw2 * 0.8, h: chh * 0.8, kind: 'diamond' }); return a; })()
          : [-1, 1].map((q) => ({ x: q * s * 0.17, y: h * 0.3, w: s * 0.125, h: h * 0.3, kind: 'point' as const }));
        const g = pierced(s, h, t, holes).translate(0, 0, s / 2).rotateY(yaw).translate(mx, y, mz);
        both.add('plaster', g, { tint: OLIVE, ao: (p) => 0.88 + 0.12 * Math.min(1, (p.y - y) / h) });
      }
      both.box('void', s - 2 * t + 0.02, h, s - 2 * t + 0.02, mx, y, mz, { tint: VOID });
      lo.box('plaster', s, h, s, mx, y, mz, { tint: OLIVE });
      // white cornice: three stepped fillets
      const cy = y + h;
      for (const [e, hh, dy] of [[0.05, 0.06, -0.06], [0.11, 0.07, 0], [0.17, 0.06, 0.07]] as [number, number, number][]) both.box('plaster', s + 2 * e, hh, s + 2 * e, mx, cy + dy, mz, { tint: WHITE });
      y = cy + 0.13; s -= 0.06;
    }
    // ribbed dome on a short drum, finial of stacked balls and a spike
    both.box('plaster', s + 0.04, 0.12, s + 0.04, mx, y, mz, { tint: DOME });
    const R = s * 0.52;
    const dome = new THREE.LatheGeometry([[R * 0.96, 0], [R * 1.04, R * 0.22], [R * 1.0, R * 0.5], [R * 0.84, R * 0.82], [R * 0.56, R * 1.1], [R * 0.24, R * 1.3], [0.05, R * 1.38]].map(([r, hh]) => new THREE.Vector2(r, hh)), 32);
    const dp = dome.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < dp.count; i++) { const a = Math.atan2(dp.getZ(i), dp.getX(i)); const k = 1 + 0.035 * Math.abs(Math.cos(a * 8)); dp.setX(i, dp.getX(i) * k); dp.setZ(i, dp.getZ(i) * k); }
    dome.computeVertexNormals();
    both.add('plaster', dome.translate(mx, y + 0.12, mz), { tint: DOME, ao: (p, n) => 0.8 + 0.2 * Math.max(0, n.y) });
    const fy = y + 0.12 + R * 1.36;
    both.add('plaster', new THREE.LatheGeometry([[0.09, 0], [0.11, 0.05], [0.05, 0.1], [0.1, 0.17], [0.04, 0.24], [0.07, 0.3], [0.015, 0.36], [0.012, 0.75], [0, 0.78]].map(([r, hh]) => new THREE.Vector2(r, hh)), 10).translate(mx, fy, mz), { tint: OLIVE_DK });
  }

  // ---- miniature palace facade on the roof between the minarets ------------------------------------
  {
    const PWD = GW - 2 * PW - 0.1, z0 = GD / 2 - 0.95, y0 = GH + 0.06;
    // lower storey: a row of little pointed arches with a taller central doorway
    const lower: { x: number; y: number; w: number; h: number; kind?: 'point' }[] = [{ x: 0, y: 0.08, w: 0.44, h: 0.74 }];
    for (const sx of [-1, 1]) for (let i = 0; i < 6; i++) lower.push({ x: sx * (0.52 + i * 0.28), y: 0.12, w: 0.15, h: 0.4 });
    for (const sz of [1, -1]) { const g = pierced(PWD, 1.0, 0.14, lower); if (sz < 0) g.rotateY(Math.PI); both.add('plaster', g.translate(0, y0, sz > 0 ? z0 : z0 - 0.5), { tint: WHITE, ao: 0.95 }); }
    both.box('plaster', PWD + 0.1, 0.07, 0.76, 0, y0 + 1.0, z0 - 0.32, { tint: WHITE });
    both.box('plaster', PWD + 0.06, 0.05, 0.2, 0, y0 + 0.62, z0 + 0.02, { tint: WHITE });
    // upper storey: central block with three windows between engaged round turrets under onion domes
    const up: { x: number; y: number; w: number; h: number }[] = [{ x: -0.3, y: 0.28, w: 0.11, h: 0.24 }, { x: 0, y: 0.28, w: 0.11, h: 0.24 }, { x: 0.3, y: 0.28, w: 0.11, h: 0.24 }];
    both.add('plaster', pierced(1.15, 0.86, 0.12, up).translate(0, y0 + 1.07, z0 - 0.06), { tint: WHITE });
    both.box('void', 1.0, 0.8, 0.04, 0, y0 + 1.07, z0 - 0.28, { tint: '#2a2c24' });
    both.box('plaster', 1.25, 0.07, 0.3, 0, y0 + 1.93, z0 - 0.12, { tint: WHITE });
    for (const sx of [-1, 1]) {
      const tx = sx * 0.68;
      both.add('plaster', new THREE.CylinderGeometry(0.15, 0.16, 1.95, 12).translate(tx, y0 + 0.975, z0 - 0.02), { tint: WHITE, ao: 0.95 });
      for (const ry of [0.62, 1.0, 1.9]) both.add('plaster', new THREE.CylinderGeometry(0.19, 0.19, 0.06, 12).translate(tx, y0 + ry, z0 - 0.02), { tint: WHITE });
      both.add('plaster', new THREE.LatheGeometry([[0.14, 0], [0.2, 0.08], [0.2, 0.2], [0.12, 0.33], [0.03, 0.4], [0.02, 0.48], [0, 0.5]].map(([r, hh]) => new THREE.Vector2(r, hh)), 12).translate(tx, y0 + 1.96, z0 - 0.02), { tint: WHITE, ao: (p, n) => 0.85 + 0.15 * Math.max(0, n.y) });
      // pierced lattice screens out to the minarets
      const sw = PWD / 2 - 0.9, n = 6, m = 3, holes: { x: number; y: number; w: number; h: number; kind: 'diamond' }[] = [];
      for (let i = 0; i < n * 2 - 1; i++) for (let j = 0; j < m * 2 - 1; j++) { if ((i + j) % 2) continue; holes.push({ x: -sw / 2 + ((i + 1) * sw) / (n * 2), y: ((j + 1) * 0.78) / (m * 2), w: (sw / n) * 0.74, h: (0.78 / m) * 0.74, kind: 'diamond' }); }
      both.add('plaster', pierced(sw, 0.78, 0.07, holes).translate(sx * (0.86 + sw / 2), y0 + 1.07, z0 - 0.04), { tint: WHITE });
      both.box('plaster', sw + 0.04, 0.06, 0.12, sx * (0.86 + sw / 2), y0 + 1.85, z0 - 0.075, { tint: WHITE });
    }
    lo.box('plaster', PWD, 1.9, 0.3, 0, y0, z0 - 0.15, { tint: WHITE });
  }

  // ---- the wall panel beside the gate: green glazed vent tile and the monument plaque ---------------
  {
    const x0 = -GW / 2 - 1.55;
    both.add('plaster', pierced(3.0, 4.6, 0.3, [{ x: 0.2, y: 3.62, w: 0.42, h: 0.42, kind: 'diamond' }]).translate(x0, 0, GD / 2 - 1.3), { tint: OLIVE, ao: grime(0, 3) });
    both.box('plaster', 3.0, 0.12, 0.4, x0, 4.6, GD / 2 - 1.5, { tint: OLIVE });
    for (let i = -2; i <= 2; i++) for (const rot of [Math.PI / 4, -Math.PI / 4]) hi.add('glaze', new THREE.BoxGeometry(0.6, 0.035, 0.04).translate(0, i * 0.1, 0).rotateZ(rot).translate(x0 + 0.2, 3.62, GD / 2 - 1.42), { tint: '#1f7a5c' });
    const plaque = new THREE.Mesh(new THREE.PlaneGeometry(0.62, 1.5), new THREE.MeshStandardMaterial({ map: plaqueTexture(), roughness: 0.4, metalness: 0.6 }));
    plaque.position.set(x0 - 0.2, 1.9, GD / 2 - 1.285); grp.add(plaque);
    hi.box('gold', 0.66, 1.54, 0.02, x0 - 0.2, 1.13, GD / 2 - 1.3, { tint: '#b48a2e' });
  }

  grp.add(both.build(M));
  const lod = new TierLOD({ low: 0.6, medium: 0.9, high: 1 }, false);
  lod.addLevel(hi.build(M), 0);
  lod.addLevel(lo.build(M, false), 90);
  grp.add(lod);
  (window as any).__templeTris = { ...((window as any).__templeTris || {}), jamaeGate: { near: Math.round(both.tris + hi.tris), far: Math.round(both.tris + lo.tris) } };
  return grp;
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

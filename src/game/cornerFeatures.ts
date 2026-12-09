import * as THREE from 'three';
import { clayRoofMaterial, plasterize } from './facadeKit';
import { yakunShellCuts, YK_PORCH_CEIL } from '../interiors/places/yakunShell';

// Distinctive corner buildings the generic shophouse kit can't express. The Working Capitol
// (Telok Ayer St / Boon Tat St): a white 1930s art deco block with a rounded corner drum,
// curved wrap-around balconies with solid parapets, vertical fins and a flagpole.

const GROUND_H = 4.2, FLOOR_H = 3.6;

function seg(x: number, z: number, ang: number) {
  return [x + Math.sin(ang), z + Math.cos(ang)];
}

export function buildCornerFeatures(): THREE.Group {
  const g = new THREE.Group();
  g.name = 'corner-features';
  const white = new THREE.MeshStandardMaterial({ color: new THREE.Color('#eeeeea'), roughness: 0.85 });
  const shade = new THREE.MeshStandardMaterial({ color: new THREE.Color('#c9cbc6'), roughness: 0.9 });
  const glass = new THREE.MeshStandardMaterial({ color: new THREE.Color('#2c3438'), roughness: 0.15, metalness: 0.2 });
  const add = (geo: THREE.BufferGeometry, mat: THREE.Material, x: number, y: number, z: number, ry = 0) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    m.rotation.y = ry;
    m.castShadow = true;
    m.receiveShadow = true;
    g.add(m);
    return m;
  };

  // The Working Capitol corner (game XZ, from the shophouse frontage lines of both streets)
  const cx = -393.75, cz = 43.62;
  const bx = 0.25, bz = 0.968; // outward bisector
  const th = Math.atan2(bx, bz);
  const top = GROUND_H + 2 * FLOOR_H + 0.7;
  const R = 2.3;
  const ox = cx - bx * 1.1, oz = cz - bz * 1.1; // drum centre, set back into the block
  // drum (upper storeys), half cylinder facing the junction
  add(new THREE.CylinderGeometry(R, R, top - (GROUND_H - 0.3), 32, 1, false, th - Math.PI / 2, Math.PI), white, ox, (top + GROUND_H - 0.3) / 2, oz);
  // ribbon windows round the drum on each storey
  for (let f = 0; f < 2; f++) {
    const y = GROUND_H + f * FLOOR_H + 1.6;
    add(new THREE.CylinderGeometry(R + 0.02, R + 0.02, 1.2, 32, 1, true, th - Math.PI / 2 + 0.25, Math.PI - 0.5), glass, ox, y, oz);
  }
  // curved wrap-around balconies: slab + solid parapet, one per upper floor
  for (let f = 0; f < 2; f++) {
    const y = GROUND_H + f * FLOOR_H;
    add(new THREE.CylinderGeometry(R + 0.95, R + 0.95, 0.16, 36, 1, false, th - Math.PI / 2, Math.PI), white, ox, y + 0.08, oz);
    add(new THREE.CylinderGeometry(R + 0.95, R + 0.95, 1.0, 36, 1, true, th - Math.PI / 2, Math.PI), white, ox, y + 0.66, oz).material = white;
    add(new THREE.CylinderGeometry(R + 0.97, R + 0.97, 0.08, 36, 1, true, th - Math.PI / 2, Math.PI), shade, ox, y + 1.12, oz);
  }
  // crowning band and three vertical fins rising above the parapet
  add(new THREE.CylinderGeometry(R + 0.25, R + 0.25, 0.45, 32, 1, false, th - Math.PI / 2, Math.PI), white, ox, top + 0.2, oz);
  for (const a of [-0.55, 0, 0.55]) {
    const [fx, fz] = seg(0, 0, th + a);
    add(new THREE.BoxGeometry(0.18, top - GROUND_H + 1.6, 0.55), white, ox + fx * (R + 0.2), (top + GROUND_H) / 2 + 0.8, oz + fz * (R + 0.2), th + a);
  }
  // flagpole
  add(new THREE.CylinderGeometry(0.05, 0.06, 5.5, 8), shade, ox, top + 2.9, oz);

  // straight balconies running along both street fronts from the drum
  const fronts: [number, number, number, number][] = [
    [0.511, -0.86, 0.86, 0.511], // Telok Ayer: along, normal
    [-0.863, -0.506, -0.506, 0.863], // Boon Tat
  ];
  for (const [ax, az, nx, nz] of fronts) {
    const len = 12;
    const sx = cx + ax * (len / 2 + 0.6) + nx * 0.45, sz = cz + az * (len / 2 + 0.6) + nz * 0.45;
    const ry = Math.atan2(-az, ax);
    for (let f = 0; f < 2; f++) {
      const y = GROUND_H + f * FLOOR_H;
      add(new THREE.BoxGeometry(len, 0.16, 0.9), white, sx, y + 0.08, sz, ry);
      add(new THREE.BoxGeometry(len, 1.0, 0.1), white, sx + nx * 0.42, y + 0.66, sz + nz * 0.42, ry);
    }
  }
  g.add(buildYaKun());
  g.add(workingCapitolLettering());
  return g;
}

/** OSM outline of the Ya Kuan Kaya Toast building, Erskine Rd (the shophouse layer skips it). */
export const YAKUN_RING: [number, number][] = [[-65.91, 28.28], [-63.0, 24.15], [-38.82, 41.5], [-41.38, 45.58]];

// Ya Kuan Kaya Toast, Erskine Rd: a plain grey rendered two-storey block under a pitched roof with
// gable ends, small white louvred windows, the name painted on the wall in red script and a small
// red clay-tile hood over the single street door. No arcade or five-foot way.
function buildYaKun(): THREE.Group {
  const g = new THREE.Group();
  g.name = 'yakun';
  const [A, B, C, D] = YAKUN_RING;
  const EAVE = 8.8, RIDGE = 11.4;
  const wallMat = plasterize(new THREE.MeshStandardMaterial({ color: new THREE.Color('#8f9395'), roughness: 0.92, side: THREE.DoubleSide }), { streaks: 0.5, base: 0.6 });
  const pos: number[] = [];
  const quad = (p: number[][]) => { for (const k of [0, 1, 2, 0, 2, 3]) pos.push(...p[k]); };
  const tri = (p: number[][]) => { for (const k of [0, 1, 2]) pos.push(...p[k]); };
  const ring = [A, B, C, D];
  // The walk-in Ya Kuan (src/interiors/places/yakun.ts) builds the South Bridge Rd five-foot way and shopfront
  // under the C-D end and needs the Erskine Rd door open: the shell leaves those parts out.
  const cuts = yakunShellCuts(Math.hypot(C[0] - B[0], C[1] - B[1]));
  for (let i = 0; i < 4; i++) {
    const [ax, az] = ring[i], [bx, bz] = ring[(i + 1) % 4];
    const y0 = i === 2 ? YK_PORCH_CEIL : 0;
    if (i !== 1) {
      quad([[ax, y0, az], [bx, y0, bz], [bx, EAVE, bz], [ax, EAVE, az]]);
      continue;
    }
    const len = Math.hypot(bx - ax, bz - az);
    const P = (s: number, y: number) => [ax + ((bx - ax) * s) / len, y, az + ((bz - az) * s) / len];
    const piece = (s0: number, s1: number, y0: number, y1: number) => s1 - s0 > 1e-3 && y1 > y0 && quad([P(s0, y0), P(s1, y0), P(s1, y1), P(s0, y1)]);
    let cur = 0;
    for (const [s0, s1, , h] of cuts) {
      piece(cur, s0, 0, EAVE);
      piece(s0, Math.min(s1, len), h, EAVE);
      cur = Math.min(s1, len);
    }
    piece(cur, len, 0, EAVE);
  }
  const mAB = [(A[0] + B[0]) / 2, (A[1] + B[1]) / 2], mCD = [(C[0] + D[0]) / 2, (C[1] + D[1]) / 2];
  // gable ends (short sides A-B and C-D)
  tri([[A[0], EAVE, A[1]], [B[0], EAVE, B[1]], [mAB[0], RIDGE, mAB[1]]]);
  tri([[C[0], EAVE, C[1]], [D[0], EAVE, D[1]], [mCD[0], RIDGE, mCD[1]]]);
  const wg = new THREE.BufferGeometry();
  wg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  wg.computeVertexNormals();
  const wm = new THREE.Mesh(wg, wallMat);
  wm.castShadow = wm.receiveShadow = true;
  g.add(wm);
  // roof: two slopes with a small overhang, clay tiles
  const o = 0.35;
  const ext = (p: number[], q: number[], k: number) => [p[0] + (p[0] - q[0]) * k, p[1] + (p[1] - q[1]) * k];
  const rpos: number[] = [], ruv: number[] = [];
  const slope = (e0: number[], e1: number[], r0: number[], r1: number[]) => {
    const pts = [[e0[0], EAVE - 0.15, e0[1]], [e1[0], EAVE - 0.15, e1[1]], [r1[0], RIDGE + 0.05, r1[1]], [r0[0], RIDGE + 0.05, r0[1]]];
    const L = Math.hypot(e1[0] - e0[0], e1[1] - e0[1]), H = Math.hypot(r0[0] - e0[0], RIDGE - EAVE, r0[1] - e0[1]);
    const uv = [[0, 0], [L / 2, 0], [L / 2, H / 2], [0, H / 2]];
    for (const k of [0, 1, 2, 0, 2, 3]) { rpos.push(...pts[k]); ruv.push(...uv[k]); }
  };
  const lenAxis = Math.hypot(mCD[0] - mAB[0], mCD[1] - mAB[1]);
  const k = o / lenAxis;
  const rA = ext(mAB, mCD, k), rD = ext(mCD, mAB, k);
  const Ae = ext(A, D, k), Be = ext(B, C, k), Ce = ext(C, B, k), De = ext(D, A, k);
  const out = (p: number[], m: number[]) => { const dx = p[0] - m[0], dz = p[1] - m[1], l = Math.hypot(dx, dz); return [p[0] + (dx / l) * o, p[1] + (dz / l) * o]; };
  slope(out(Be, rA), out(Ce, rD), rA, rD);
  slope(out(De, rD), out(Ae, rA), rD, rA);
  const rg = new THREE.BufferGeometry();
  rg.setAttribute('position', new THREE.Float32BufferAttribute(rpos, 3));
  rg.setAttribute('uv', new THREE.Float32BufferAttribute(ruv, 2));
  rg.computeVertexNormals();
  const roofMat = clayRoofMaterial(); // a new material per call
  roofMat.side = THREE.DoubleSide;
  const rm = new THREE.Mesh(rg, roofMat);
  rm.castShadow = rm.receiveShadow = true;
  g.add(rm);

  // street face B->C (faces Erskine Rd): door, windows, painted name
  const ux = (C[0] - B[0]), uz = (C[1] - B[1]), L = Math.hypot(ux, uz);
  const rx = ux / L, rz = uz / L, nx = rz, nz = -rx; // outward normal (south-east)
  const at = (s: number, t = 0): [number, number] => [B[0] + rx * s + nx * t, B[1] + rz * s + nz * t];
  const ry = Math.atan2(rx, rz) - Math.PI / 2;
  const box = (w: number, h: number, d: number, s: number, y: number, t: number, mat: THREE.Material) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    const [x, z] = at(s, t);
    m.position.set(x, y, z);
    m.rotation.y = ry;
    m.castShadow = true;
    g.add(m);
    return m;
  };
  const louvre = new THREE.MeshStandardMaterial({ color: new THREE.Color('#f1f1ec'), roughness: 0.6 });
  const dark = new THREE.MeshStandardMaterial({ color: new THREE.Color('#2b2a28'), roughness: 0.8 });
  const tileMat = new THREE.MeshStandardMaterial({ color: new THREE.Color('#a8442e'), roughness: 0.7 });
  const trim = new THREE.MeshStandardMaterial({ color: new THREE.Color('#e9e9e4'), roughness: 0.8 });
  // the door sits in front of the Ya Kuan unit (game unit -44.9, 37.2)
  const sDoor = (-44.9 - B[0]) * rx + (37.2 - B[1]) * rz;
  // (the door itself stands open: the Ya Kuan interior is behind it)
  for (const sx of [-0.72, 0.72]) box(0.12, 2.7, 0.1, sDoor + sx, 1.35, 0.04, trim);
  // red clay-tile door hood on two brackets
  const hood = box(1.9, 0.12, 0.75, sDoor, 2.95, 0.38, tileMat);
  hood.rotation.x = 0;
  for (let i = 0; i < 9; i++) box(0.12, 0.08, 0.78, sDoor - 0.88 + i * 0.22, 3.05, 0.38, tileMat);
  for (const sx of [-0.8, 0.8]) box(0.08, 0.45, 0.6, sDoor + sx, 2.7, 0.3, trim);
  // small louvred windows on both storeys
  const win = (s: number, y: number, w = 0.8, h = 1.05) => {
    box(w + 0.16, h + 0.16, 0.06, s, y, 0.02, trim);
    const lv = box(w, h, 0.08, s, y, 0.05, louvre);
    for (let i = 0; i < 9; i++) box(w - 0.06, 0.025, 0.03, s, y - h / 2 + (i + 0.5) * (h / 9), 0.1, dark).scale.set(1, 0.6, 1);
    return lv;
  };
  for (const s of [sDoor - 3.2, sDoor + 6.5, sDoor + 12, sDoor - 9, sDoor - 15]) if (s > 1 && s < L - 1) win(s, 1.7);
  for (const s of [sDoor + 2.4, sDoor + 7.5, sDoor - 4.5, sDoor - 11]) if (s > 1 && s < L - 1) win(s, 6.2, 1.0, 1.3);
  // the name, painted on the wall in red script
  const c = document.createElement('canvas');
  c.width = 1024; c.height = 192;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#a3262a';
  ctx.font = 'italic 112px "Snell Roundhand","Brush Script MT","Apple Chancery",Georgia,serif';
  ctx.textBaseline = 'middle';
  ctx.fillText('Ya Kuan Kaya Toast', 24, 96);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(5.6, 1.05), new THREE.MeshStandardMaterial({ map: tex, transparent: true, roughness: 0.9, depthWrite: false }));
  const [sx, sz] = at(sDoor - 3.6, 0.03);
  sign.position.set(sx, 5.4, sz);
  sign.rotation.y = Math.atan2(nx, nz);
  g.add(sign);
  return g;
}

/** "THE WORKING CAPITOL" in black capitals on the Club St corner bay, above the Merci Marcel awnings (Street View). */
function workingCapitolLettering(): THREE.Mesh {
  const c = document.createElement('canvas');
  c.width = 1024; c.height = 96;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#1c1c1c';
  ctx.font = '600 58px "Helvetica Neue", Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  if ('letterSpacing' in ctx) (ctx as unknown as { letterSpacing: string }).letterSpacing = '6px';
  ctx.fillText('THE WORKING CAPITOL', 512, 50);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  const mat = new THREE.MeshStandardMaterial({ map: tex, transparent: true, roughness: 0.6, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 });
  const nx = 0.998, nz = 0.061; // the corner bay facing the Club St / Gemmill Ln junction (unit -284.2, 178.9)
  const m = new THREE.Mesh(new THREE.PlaneGeometry(3.4, 0.32), mat);
  m.position.set(-284.2 + nx * 0.14, GROUND_H + 0.3, 178.9 + nz * 0.14);
  m.rotation.y = Math.atan2(nx, nz);
  m.name = 'working-capitol-lettering';
  return m;
}

import * as THREE from 'three';
import { lathe, Mesher, ObjectLod, rbox, T, type DetailObject, type Rect } from './kit';
import { capX, extrudeX, flatTop, planarXZ, stadiumBar, V, type PPt } from './kitGround';
import { objectMaterial, type Finish } from './materials';

/**
 * Ground furniture, one family on one 1024 atlas (`ground`). Notes and sources:
 * docs/objects/notes/ground.md.
 *
 *  - steel kerb bollard: galvanised tube with a welded cap, grouted into the paving, a yellow
 *    chevron sheet wrapped round it (as on the bus-bay bollard in the 2024 Joo Koon photograph)
 *  - island bollard: the stout white bollard with a grey domed cap and a yellow and black diagonal
 *    band (bus interchange photograph, 2018)
 *  - tactile paving: 300 mm warning tile (6 x 6 truncated domes) and guidance tile (4 bars)
 *  - precast kerb units 600 mm long with mortar joints: bare, painted white, painted black, a
 *    dropping transition unit, a flush (dropped) unit, and an inlet unit with a side opening
 *  - gully: bar grating in a flat frame set in a concrete channel apron, a pit below
 *  - access cover: cast cover of ribbed square panels in its frame and a concrete surround
 *
 * Local frames. Kerb units: length along x (centred), road side +z, road channel at y = 0, kerb
 * top at y = KERB.h, back of the kerb at z = -KERB.w. Gully: apron against the kerb face, x
 * centred, road at y = 0. Tiles and the cover: centred, lying on y = 0. Bollards: axis at the
 * origin, standing on y = 0.
 *
 * Triangles (measured, LOD 0 / 1 / 2): steel bollard 1,824 / 156 / 36; island bollard 2,240 /
 * 280 / 128; warning tile 2,170 / 10 / 2; guidance tile 442 / 10 / 2; kerb unit 52 / 24 / 4
 * (dropping unit 132 / 34 / 8, inlet unit 94 / 54 / 4); gully 1,404 / 402 / 4; access cover
 * 506 / 112 / 2.
 * Textures: ground_a / _n / _o at 1024 and the shared detail tiles (galvanised for the metal,
 * concrete for the rest, cast paint for the cover): 4 samplers per material at close range.
 */
export const GROUND_RECTS = {
  cover: [0, 0, 512, 440],
  tactWarn: [516, 0, 252, 252],
  tactDir: [772, 0, 252, 252],
  kerbBare: [516, 256, 252, 120],
  kerbWhite: [772, 256, 252, 120],
  bars: [516, 380, 252, 60],
  frame: [772, 380, 252, 60],
  steelShaft: [0, 444, 200, 440],
  steelCap: [0, 888, 200, 136],
  islShaft: [204, 444, 300, 400],
  islCap: [204, 848, 300, 176],
  kerbBlack: [508, 444, 252, 120],
  kerbDrop: [764, 444, 252, 120],
  kerbFlush: [508, 568, 252, 80],
  kerbEnd: [764, 568, 80, 80],
  gullyFar: [848, 568, 64, 64],
  pit: [916, 568, 100, 80],
  apron: [508, 652, 508, 180],
  kerbInlet: [508, 836, 252, 120],
  mortar: [764, 836, 120, 40],
  grout: [888, 836, 128, 40],
  pitWall: [764, 880, 252, 76],
} satisfies Record<string, Rect>;

type Q = 0 | 1 | 2;

// ---- bollards ---------------------------------------------------------------------------------

/** steel kerb bollard: tube radius, height to the cap weld, chevron sheet (y0, y1, width round the tube) */
export const STEEL_BOLLARD = { r: 0.075, h: 0.85, capH: 0.026, sheet: [0.6, 0.8, 0.24] as const };

function steelBollard(q: Q): THREE.BufferGeometry {
  const m = new Mesher();
  const R = GROUND_RECTS;
  const { r, h, capH } = STEEL_BOLLARD;
  const seg = q === 0 ? 48 : q === 1 ? 12 : 6;
  if (q === 2) {
    lathe(m, [[r, 0], [r, h]], R.steelShaft, { seg, sub: 1 });
    lathe(m, [[r, h, 's'], [r * 0.6, h + capH * 0.8], [0.0005, h + capH]], R.steelCap, { seg, sub: 1 });
    return m.build();
  }
  // tube; the sheet stands 0.5 mm proud so its edge catches the light
  lathe(m, [[r, 0], [r, h]], R.steelShaft, { seg, sub: 1 });
  // pressed cap welded on: a bead round the joint, then a shallow dome
  lathe(m, q === 0
    ? [[r + 0.0004, h - 0.004, 's'], [r + 0.0022, h - 0.001], [r + 0.0016, h + 0.003], [r - 0.002, h + 0.0045, 's'], [r - 0.004, h + 0.008], [r * 0.82, h + capH * 0.62], [r * 0.5, h + capH * 0.9], [0.0005, h + capH]]
    : [[r, h, 's'], [r * 0.82, h + capH * 0.62], [r * 0.5, h + capH * 0.9], [0.0005, h + capH]],
    R.steelCap, { seg, sub: q === 0 ? 2 : 1, radial: q === 0 ? (a, y, rr) => (y < h + 0.004 && rr > r ? rr + 0.0007 * Math.sin(a * 43) * Math.sin(a * 5 + 1) : rr) : undefined });
  // cement grout round the core-drilled hole: a low, uneven collar
  lathe(m, [[r + 0.034, 0, 's'], [r + 0.03, 0.004], [r + 0.012, 0.007], [r + 0.0005, 0.011]], R.grout, { seg: q === 0 ? 32 : 10, sub: q === 0 ? 2 : 1, radial: q === 0 ? (a, _y, rr) => rr + (rr > r + 0.02 ? 0.004 * Math.sin(a * 5 + 0.7) + 0.002 * Math.sin(a * 13) : 0) : undefined });
  return m.build();
}

/** island bollard: body radius, band (y0, y1), neck and the top of the dome */
export const ISLAND_BOLLARD = { r: 0.15, band: [0.32, 0.62] as const, neck: 0.645, top: 0.78, capR: 0.158 };

function islandBollard(q: Q): THREE.BufferGeometry {
  const m = new Mesher();
  const R = GROUND_RECTS;
  const B = ISLAND_BOLLARD;
  const seg = q === 0 ? 56 : q === 1 ? 14 : 8;
  // body: the band is a sheet wrapped round, 1 mm proud (its edges are in the profile at LOD 0)
  lathe(m, q === 0
    ? [[B.r + 0.004, 0, 's'], [B.r, 0.006, 's'], [B.r, B.band[0], 's'], [B.r + 0.001, B.band[0] + 0.0005, 's'], [B.r + 0.001, B.band[1] - 0.0005, 's'], [B.r, B.band[1], 's'], [B.r, B.neck - 0.012, 's'], [B.r - 0.012, B.neck - 0.006, 's'], [B.r - 0.012, B.neck]]
    : [[B.r, 0], [B.r, B.neck - 0.012, 's'], [B.r - 0.012, B.neck - 0.006, 's'], [B.r - 0.012, B.neck]],
    R.islShaft, { seg, sub: 1 });
  // cap: a separate precast mushroom, its underside lip, then the dome
  const dome: [number, number][] = [];
  const nd = q === 0 ? 9 : q === 1 ? 4 : 2;
  for (let i = 0; i <= nd; i++) {
    const t = (i / nd) * (Math.PI / 2);
    dome.push([Math.max(0.0005, B.capR * Math.cos(t)), B.neck + 0.012 + (B.top - B.neck - 0.012) * Math.sin(t)]);
  }
  lathe(m, [[B.r - 0.012, B.neck, 's'], [B.capR - 0.003, B.neck, 's'], [B.capR, B.neck + 0.004], ...dome], R.islCap, { seg, sub: 1 });
  return m.build();
}

// ---- tactile paving ---------------------------------------------------------------------------

/** 300 mm tiles; domes 35 mm at the foot, 25 mm on top, 5 mm high at 50 mm centres; bars the same section at 75 mm centres */
export const TACTILE = { size: 0.3, lift: 0.004, dome: [0.0175, 0.0125, 0.005] as const, pitch: 0.05, barPitch: 0.075, barLen: 0.27 };

function tactile(kind: 'warn' | 'dir', q: Q): THREE.BufferGeometry {
  const m = new Mesher();
  const rect = kind === 'warn' ? GROUND_RECTS.tactWarn : GROUND_RECTS.tactDir;
  const s = TACTILE.size / 2, y = TACTILE.lift;
  const bounds = [-s, -s, s, s] as const;
  if (q === 2) {
    flatTop(m, -s, -s, s, s, y, rect);
    planarXZ(m, 0, rect, bounds);
    return m.build();
  }
  // tile: flat top with a 2 mm arris down to the bed
  const e = 0.002;
  flatTop(m, -s + e, -s + e, s - e, s - e, y, rect);
  const ring: [number, number][] = [[-s, s], [s, s], [s, -s], [-s, -s]];
  for (let i = 0; i < 4; i++) {
    const a = ring[i], b = ring[(i + 1) % 4];
    const ia = V(a[0] - Math.sign(a[0]) * e, y, a[1] - Math.sign(a[1]) * e), ib = V(b[0] - Math.sign(b[0]) * e, y, b[1] - Math.sign(b[1]) * e);
    m.quad(V(a[0], y - e, a[1]), V(b[0], y - e, b[1]), ib, ia, rect);
  }
  if (q === 0) {
    const [r0, r1, hh] = TACTILE.dome;
    if (kind === 'warn') {
      for (let i = 0; i < 6; i++)
        for (let j = 0; j < 6; j++)
          lathe(m, [[r0, 0], [r0 - 0.002, 0.003], [r1, hh, 's'], [0.0003, hh]], rect, { seg: 10, sub: 1, at: [(i - 2.5) * TACTILE.pitch, y, (j - 2.5) * TACTILE.pitch] });
    } else {
      for (let i = 0; i < 4; i++)
        stadiumBar(m, [[r0, 0], [r0 - 0.002, 0.003], [r1, hh], [0.0003, hh]], TACTILE.barLen / 2 - r0, rect, 8, [(i - 1.5) * TACTILE.barPitch, y, 0]);
    }
  }
  planarXZ(m, 0, rect, bounds);
  return m.build();
}

// ---- kerbs ------------------------------------------------------------------------------------

/** unit pitch, joint width, top width, upstand, batter of the road face, dropped upstand */
export const KERB = { pitch: 0.6, joint: 0.008, w: 0.125, h: 0.15, batter: 0.025, low: 0.025 };
export type KerbKind = 'bare' | 'white' | 'black' | 'dropL' | 'dropR' | 'flush' | 'inlet';
/** side opening of the inlet unit: half width and height */
export const KERB_INLET = { half: 0.17, h: 0.08, depth: 0.105 };

function kerbProfile(h: number, arc: number): PPt[] {
  const bat = KERB.batter * (h / KERB.h);
  const r = Math.min(0.02, h * 0.5);
  const len = Math.hypot(bat, h);
  // the face ends r below the corner, the top starts r behind it; a quadratic curve between
  const fz = (bat * r) / len, fy = h - (h * r) / len;
  const pts: PPt[] = [[bat * (1 + 0.012 / h), -0.012], [fz, fy]];
  for (let i = 1; i <= arc; i++) {
    const t = i / arc, a = (1 - t) * (1 - t), b = 2 * t * (1 - t), c = t * t;
    pts.push([a * fz + b * 0 + c * -r, a * fy + b * h + c * h]);
  }
  pts.push([-KERB.w + 0.004, h, 's'], [-KERB.w, h - 0.004]);
  return pts;
}

function kerb(kind: KerbKind, q: Q): THREE.BufferGeometry {
  const m = new Mesher();
  const R = GROUND_RECTS;
  const rect = kind === 'bare' ? R.kerbBare : kind === 'white' ? R.kerbWhite : kind === 'black' ? R.kerbBlack : kind === 'flush' ? R.kerbFlush : kind === 'inlet' ? R.kerbInlet : R.kerbDrop;
  const L = KERB.pitch - KERB.joint, x0 = -L / 2, x1 = L / 2;
  const arc = q === 0 ? 5 : q === 1 ? 2 : 1;
  const hAt = (u: number) => {
    if (kind === 'flush') return KERB.low;
    if (kind !== 'dropL' && kind !== 'dropR') return KERB.h;
    const t = kind === 'dropL' ? u : 1 - u;
    return KERB.h + (KERB.low - KERB.h) * t;
  };
  const prof = (u: number) => kerbProfile(hAt(u), arc);
  const drop = kind === 'dropL' || kind === 'dropR';
  if (q === 2) {
    // face and top only
    extrudeX(m, (u) => { const h = hAt(u); return [[KERB.batter * (h / KERB.h), 0], [0, h, 's'], [-KERB.w, h]]; }, -KERB.pitch / 2, KERB.pitch / 2, rect, drop ? 2 : 1);
    return m.build();
  }
  if (kind === 'inlet') {
    // solid ends, and between them a lintel over the side opening
    const I = KERB_INLET;
    const full = kerbProfile(KERB.h, arc);
    const frac = (x: number) => (x - x0) / L;
    const piece = (a: number, b: number, p: () => readonly PPt[]) => extrudeX(m, p, a, b, [rect[0] + frac(a) * rect[2], rect[1], (frac(b) - frac(a)) * rect[2], rect[3]], 1);
    piece(x0, -I.half, () => full);
    piece(I.half, x1, () => full);
    // lintel: the same section cut off at the head of the opening
    const zAt = (y: number) => KERB.batter * (1 - y / KERB.h);
    const lint: PPt[] = [[zAt(I.h), I.h], ...full.slice(1)];
    const total = full.reduce((s, p, i) => (i ? s + Math.hypot(p[0] - full[i - 1][0], p[1] - full[i - 1][1]) : 0), 0);
    const cut = Math.hypot(full[0][0] - zAt(I.h), full[0][1] - I.h) / total;
    extrudeX(m, () => lint, -I.half, I.half, [rect[0] + frac(-I.half) * rect[2], rect[1], (frac(I.half) - frac(-I.half)) * rect[2], rect[3] * (1 - cut)], 1);
    // soffit, jambs and the back of the throat (dark: the pit rect)
    const zf = zAt(I.h), zb = -I.depth;
    m.quad(V(-I.half, I.h, zb), V(I.half, I.h, zb), V(I.half, I.h, zf), V(-I.half, I.h, zf), R.pitWall);
    m.quad(V(-I.half, -0.012, zb), V(I.half, -0.012, zb), V(I.half, I.h, zb), V(-I.half, I.h, zb), R.pit);
    m.quad(V(-I.half, -0.012, zAt(0)), V(-I.half, -0.012, zb), V(-I.half, I.h, zb), V(-I.half, I.h, zf), R.pitWall);
    m.quad(V(I.half, -0.012, zb), V(I.half, -0.012, zAt(0)), V(I.half, I.h, zf), V(I.half, I.h, zb), R.pitWall);
    // floor of the throat, dark and wet, a hair above the channel
    m.quad(V(-I.half, 0.001, zAt(0) - 0.004), V(I.half, 0.001, zAt(0) - 0.004), V(I.half, 0.001, zb), V(-I.half, 0.001, zb), R.pit);
  } else {
    extrudeX(m, prof, x0, x1, rect, drop ? (q === 0 ? 6 : 2) : 1);
  }
  // ends: 3 mm in from the face all round, so the joint reads as a groove; mortar set back in it
  const end = (x: number, dir: 1 | -1, u: number) => {
    const p = prof(u);
    const closed: PPt[] = [...p, [-KERB.w, -0.012]];
    capX(m, closed, x, dir, R.kerbEnd);
  };
  end(x0, -1, 0);
  end(x1, 1, 1);
  if (q === 0) {
    // mortar in the joint at the +x end, 4 mm back from the surface
    const inset = (p: readonly PPt[]): PPt[] => p.map((pt, i) => {
      const a = p[Math.max(0, i - 1)], b = p[Math.min(p.length - 1, i + 1)];
      const tz = b[0] - a[0], ty = b[1] - a[1], l = Math.hypot(tz, ty) || 1;
      // walking up the face and back over the top, the inside is at (-ty, tz) / l
      return [pt[0] - (ty / l) * 0.004, pt[1] + (tz / l) * 0.004] as const;
    });
    const mp = inset(prof(1));
    extrudeX(m, () => mp, x1, x1 + KERB.joint, R.mortar, 1);
  }
  return m.build();
}

// ---- gully ------------------------------------------------------------------------------------

/** grating (length along the kerb, width), bar count, apron (length, width), distance of the grating from the kerb face */
export const GULLY = { len: 0.5, wid: 0.3, bars: 11, apronLen: 0.9, apronWid: 0.4, off: 0.045, pit: 0.28 };

function gully(q: Q): THREE.BufferGeometry {
  const m = new Mesher();
  const R = GROUND_RECTS;
  const G = GULLY;
  const ya = 0.004; // apron stands a few millimetres proud of the asphalt
  const ax0 = -G.apronLen / 2, ax1 = G.apronLen / 2, az0 = KERB.batter - 0.004, az1 = az0 + G.apronWid;
  const gx0 = -G.len / 2, gx1 = G.len / 2, gz0 = az0 + G.off, gz1 = gz0 + G.wid;
  const bounds = [ax0, az0, ax1, az1] as const;
  if (q === 2) {
    flatTop(m, ax0, az0, ax1, az1, ya, R.apron);
    planarXZ(m, 0, R.apron, bounds);
    // the grating as a picture of itself
    flatTop(m, gx0, gz0, gx1, gz1, ya + 0.001, R.gullyFar);
    return m.build();
  }
  // apron: four slabs round the opening, a small arris on the road edge
  const from = m.vertexCount;
  flatTop(m, ax0, az0, gx0, az1 - 0.006, ya, R.apron, 1, 1);
  flatTop(m, gx1, az0, ax1, az1 - 0.006, ya, R.apron, 1, 1);
  flatTop(m, gx0, az0, gx1, gz0, ya, R.apron);
  flatTop(m, gx0, gz1, gx1, az1 - 0.006, ya, R.apron);
  m.quad(V(ax0, ya - 0.006, az1), V(ax1, ya - 0.006, az1), V(ax1, ya, az1 - 0.006), V(ax0, ya, az1 - 0.006), R.apron);
  planarXZ(m, from, R.apron, bounds);
  // frame: flat bar on edge all round, its top flush with the apron
  const ft = 0.008, fd = 0.03;
  const yt = ya + 0.001;
  const fr = (x0: number, z0: number, x1: number, z1: number) => rbox(m, x1 - x0, fd, z1 - z0, 0.0012, R.frame, T((x0 + x1) / 2, yt - fd / 2, (z0 + z1) / 2), { seg: 1, noBottom: true });
  fr(gx0, gz0, gx1, gz0 + ft);
  fr(gx0, gz1 - ft, gx1, gz1);
  fr(gx0, gz0 + ft, gx0 + ft, gz1 - ft);
  fr(gx1 - ft, gz0 + ft, gx1, gz1 - ft);
  // bearing bars across the flow (at right angles to the kerb), 10 x 30 mm flats
  const bt = 0.01, bd = 0.03;
  const inner = G.len - 2 * ft;
  for (let i = 0; i < G.bars; i++) {
    const x = gx0 + ft + ((i + 0.5) / G.bars) * inner;
    if (q === 0) rbox(m, bt, bd, G.wid - 2 * ft, 0.001, R.bars, T(x, yt - 0.001 - bd / 2, (gz0 + gz1) / 2), { seg: 1, noBottom: true });
    else {
      const z0 = gz0 + ft, z1 = gz1 - ft, y1 = yt - 0.001;
      m.quad(V(x - bt / 2, y1, z1), V(x + bt / 2, y1, z1), V(x + bt / 2, y1, z0), V(x - bt / 2, y1, z0), R.bars);
    }
  }
  if (q === 0) {
    // two round cross rods through the bars, 8 mm, just under the top
    for (const fz of [1 / 3, 2 / 3]) {
      const g = new THREE.CylinderGeometry(0.004, 0.004, inner, 8, 1, true);
      g.rotateZ(Math.PI / 2);
      g.translate(0, yt - 0.009, gz0 + ft + fz * (G.wid - 2 * ft));
      m.geo(g, R.frame, inner);
    }
  }
  // pit: four walls and the silted floor, seen through the bars
  const yb = -G.pit;
  const px0 = gx0 + ft, px1 = gx1 - ft, pz0 = gz0 + ft, pz1 = gz1 - ft;
  m.quad(V(px0, yb, pz0), V(px1, yb, pz0), V(px1, yt - fd, pz0), V(px0, yt - fd, pz0), R.pitWall);
  m.quad(V(px1, yb, pz1), V(px0, yb, pz1), V(px0, yt - fd, pz1), V(px1, yt - fd, pz1), R.pitWall);
  m.quad(V(px0, yb, pz1), V(px0, yb, pz0), V(px0, yt - fd, pz0), V(px0, yt - fd, pz1), R.pitWall);
  m.quad(V(px1, yb, pz0), V(px1, yb, pz1), V(px1, yt - fd, pz1), V(px1, yt - fd, pz0), R.pitWall);
  flatTop(m, px0, pz0, px1, pz1, yb, R.pit);
  // under the floor, never seen: the texels the far level's picture of the grating is painted on
  if (q === 0) flatTop(m, gx0, gz0, gx1, gz1, yb - 0.02, R.gullyFar);
  return m.build();
}

// ---- access cover -----------------------------------------------------------------------------

/** cover (x, z), panels across and down, border band, frame, concrete surround */
export const COVER = { w: 0.9, d: 0.75, nx: 6, nz: 5, border: 0.045, frame: 0.022, gap: 0.004, surround: 0.1 };

function accessCover(q: Q): THREE.BufferGeometry {
  const m = new Mesher();
  const rect = GROUND_RECTS.cover;
  const C = COVER;
  const hw = C.w / 2, hd = C.d / 2;
  const ow = hw + C.gap + C.frame + C.surround, od = hd + C.gap + C.frame + C.surround;
  const bounds = [-ow, -od, ow, od] as const;
  const y = 0.003;
  if (q === 2) {
    flatTop(m, -ow, -od, ow, od, y, rect);
    planarXZ(m, 0, rect, bounds);
    return m.build();
  }
  // rings, outside in: surround with an arris, frame, the 4 mm gap (a real groove), cover
  const ring = (a: number, b: number, c: number, d: number, ya: number, yb: number) => {
    // from half sizes (a, b) at height ya in to (c, d) at height yb
    const P = (x: number, z: number, yy: number) => V(x, yy, z);
    m.quad(P(-a, b, ya), P(a, b, ya), P(c, d, yb), P(-c, d, yb), rect);
    m.quad(P(a, -b, ya), P(-a, -b, ya), P(-c, -d, yb), P(c, -d, yb), rect);
    m.quad(P(a, b, ya), P(a, -b, ya), P(c, -d, yb), P(c, d, yb), rect);
    m.quad(P(-a, -b, ya), P(-a, b, ya), P(-c, d, yb), P(-c, -d, yb), rect);
  };
  const fw = hw + C.gap + C.frame, fd = hd + C.gap + C.frame;
  ring(ow, od, ow - 0.006, od - 0.006, y - 0.004, y);
  ring(ow - 0.006, od - 0.006, fw, fd, y, y);
  ring(fw, fd, hw + C.gap, hd + C.gap, y + 0.001, y + 0.001);
  if (q === 0) {
    ring(hw + C.gap, hd + C.gap, hw + C.gap * 0.75, hd + C.gap * 0.75, y + 0.001, y - 0.008);
    ring(hw + C.gap * 0.25, hd + C.gap * 0.25, hw, hd, y - 0.008, y);
  }
  // plate; at LOD 0 the far border strip is cut round the two key slots
  const ix = hw - C.border, iz = hd - C.border;
  const slots = [-1, 1].map((sx) => ({ cx: sx * (ix - 0.12), cz: -hd + C.border / 2, a: 0.016, b: 0.006 }));
  if (q === 0) {
    flatTop(m, -hw, -iz, hw, hd, y, rect);
    let x = -hw;
    for (const s of slots) {
      flatTop(m, x, -hd, s.cx - s.a, -iz, y, rect);
      flatTop(m, s.cx - s.a, -hd, s.cx + s.a, s.cz - s.b, y, rect);
      flatTop(m, s.cx - s.a, s.cz + s.b, s.cx + s.a, -iz, y, rect);
      x = s.cx + s.a;
    }
    flatTop(m, x, -hd, hw, -iz, y, rect);
  } else flatTop(m, -hw, -hd, hw, hd, y, rect);
  // ribs: 9 mm wide, 3.5 mm high, chamfered; one frame rib inside the border and a grid of panels
  const ribH = 0.0035, ribW = 0.009;
  const rib = (x0: number, z0: number, x1: number, z1: number) => {
    const c = 0.002;
    if (q === 0) {
      flatTop(m, x0 + c, z0 + c, x1 - c, z1 - c, y + ribH, rect);
      const P = (x: number, z: number, yy: number) => V(x, yy, z);
      m.quad(P(x0, z1, y), P(x1, z1, y), P(x1 - c, z1 - c, y + ribH), P(x0 + c, z1 - c, y + ribH), rect);
      m.quad(P(x1, z0, y), P(x0, z0, y), P(x0 + c, z0 + c, y + ribH), P(x1 - c, z0 + c, y + ribH), rect);
      m.quad(P(x1, z1, y), P(x1, z0, y), P(x1 - c, z0 + c, y + ribH), P(x1 - c, z1 - c, y + ribH), rect);
      m.quad(P(x0, z0, y), P(x0, z1, y), P(x0 + c, z1 - c, y + ribH), P(x0 + c, z0 + c, y + ribH), rect);
    } else flatTop(m, x0, z0, x1, z1, y + ribH * 0.6, rect);
  };
  for (let i = 0; i <= C.nx; i++) {
    const x = -ix + (i / C.nx) * 2 * ix;
    rib(x - ribW / 2, -iz - ribW / 2, x + ribW / 2, iz + ribW / 2);
  }
  for (let j = 0; j <= C.nz; j++) {
    const z = -iz + (j / C.nz) * 2 * iz;
    for (let i = 0; i < C.nx; i++) {
      const xa = -ix + (i / C.nx) * 2 * ix + ribW / 2, xb = -ix + ((i + 1) / C.nx) * 2 * ix - ribW / 2;
      rib(xa, z - ribW / 2, xb, z + ribW / 2);
    }
  }
  if (q === 0) {
    // two lifting key slots in the border, 32 x 12 mm, 14 mm deep
    for (const { cx, cz, a, b } of slots) {
      const yb = y - 0.014;
      const P = (x: number, z: number, yy: number) => V(x, yy, z);
      m.quad(P(cx - a, cz + b, yb), P(cx + a, cz + b, yb), P(cx + a, cz - b, yb), P(cx - a, cz - b, yb), rect);
      m.quad(P(cx - a, cz - b, yb), P(cx + a, cz - b, yb), P(cx + a, cz - b, y), P(cx - a, cz - b, y), rect);
      m.quad(P(cx + a, cz + b, yb), P(cx - a, cz + b, yb), P(cx - a, cz + b, y), P(cx + a, cz + b, y), rect);
      m.quad(P(cx - a, cz + b, yb), P(cx - a, cz - b, yb), P(cx - a, cz - b, y), P(cx - a, cz + b, y), rect);
      m.quad(P(cx + a, cz - b, yb), P(cx + a, cz + b, yb), P(cx + a, cz + b, y), P(cx + a, cz - b, y), rect);
    }
  }
  planarXZ(m, 0, rect, bounds);
  return m.build();
}

// ---- objects ----------------------------------------------------------------------------------

export type GroundPart = 'steelBollard' | 'islandBollard' | 'tactWarn' | 'tactDir' | 'gully' | 'cover' | `kerb:${KerbKind}`;
const cache = new Map<string, THREE.BufferGeometry>();
export function groundGeometry(part: GroundPart, q: Q): THREE.BufferGeometry {
  const k = part + q;
  let g = cache.get(k);
  if (g) return g;
  if (part === 'steelBollard') g = steelBollard(q);
  else if (part === 'islandBollard') g = islandBollard(q);
  else if (part === 'tactWarn') g = tactile('warn', q);
  else if (part === 'tactDir') g = tactile('dir', q);
  else if (part === 'gully') g = gully(q);
  else if (part === 'cover') g = accessCover(q);
  else g = kerb(part.slice(5) as KerbKind, q);
  cache.set(k, g);
  return g;
}

function obj(part: GroundPart, name: string, finish: Finish, d: [number, number], o: { far?: [number, number]; shadow?: boolean; detail?: number } = {}): DetailObject {
  const lod = (q: Q) => new ObjectLod([{ name, geometry: groundGeometry(part, q), castShadow: o.shadow, material: objectMaterial({ set: 'ground', finish, level: q, detailStrength: o.detail ?? 1, farRoughness: o.far?.[0] ?? 0.85, farMetalness: o.far?.[1] ?? 0 }) }]);
  return { lods: [lod(0), lod(1), lod(2)], lodDistances: d, setNight() {} };
}
export const buildSteelBollard = () => obj('steelBollard', 'bollard', 'galv', [10, 36], { far: [0.5, 0.5] });
export const buildIslandBollard = () => obj('islandBollard', 'islandBollard', 'concrete', [10, 40], { detail: 0.5 });
export const buildTactileTile = (kind: 'warn' | 'dir') => obj(kind === 'warn' ? 'tactWarn' : 'tactDir', kind === 'warn' ? 'tactileWarn' : 'tactileDir', 'concrete', [7, 30], { shadow: false, detail: 0.5 });
export const buildKerbUnit = (kind: KerbKind) => obj(`kerb:${kind}`, 'kerb' + kind[0].toUpperCase() + kind.slice(1), 'concrete', [9, 40]);
export const buildGully = () => obj('gully', 'gully', 'concrete', [8, 30], { shadow: false, detail: 0.6 });
export const buildAccessCover = () => obj('cover', 'accessCover', 'castpaint', [8, 30], { shadow: false, detail: 0.5 });

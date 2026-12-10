// Pagoda St as it stood in January 2026, west end (between New Bridge Rd and Trengganu St), dressed from the
// dated photo Pagoda_Street_Chinatown_Singapore.jpg (2026-01-10 13:34, CC BY-SA 4.0, look-only on refs-lookonly;
// the frame-match viewpoint v04_pagoda_2026). What the street had that the kiosk rows did not:
//   - a restaurant terrace on the south side: a dark timber balustrade along the stall line, a deck with tables,
//     and a steel awning whose street edge is one long lightbox of dish photos under a row of spotlights
//   - a giant takeaway-cup promotion prop (about 2.4 m) in front of the north five-foot way (no brand on it)
//   - a shophouse on the north side under renovation, its front wrapped in green scaffold netting
//   - festive medallions (round red, oval gold) hanging from the cross-street wires
// Positions are in a street frame along Pagoda St's axis (bearing 119.5 deg), measured against the photo with
// the solved camera (tools/framematch). On by default; ?pagoda2026=0 turns it off.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { makeCanvas, tex } from './procTex';
import { propScan } from './propScan';
import { drawDishPhoto, onDishPhotos } from './hawker/dishPhotos';
import { addABoard, addAirconUnit, addCanvasAwning, addTiledStall, addHangingMenus, addDownpipe, addFiveFootClutter, addHangingMedallion, addLanternString, addLedSign, addPavilionBooth, paintMural, addScaffoldNet, addStandee, addWeatherStain } from './chinatownKit';

export function pagoda2026On(): boolean {
  try {
    const q = new URLSearchParams(location.search).get('pagoda2026');
    if (q === '0') return false;
    if (q === '1') return true;
    return localStorage.getItem('zb.pagoda2026') !== '0';
  } catch {
    return true;
  }
}

// street frame: s along the street towards South Bridge Rd (ESE), t to the north side (left when looking ESE). x is
// metres west, z north. The dressing was first laid out round a v04 camera solved at 31 mm equivalent; the Commons
// original's EXIF gives a FUJIFILM X-T30 at 54 mm equivalent, and the CBD towers on the photo's skyline fit 50 mm, so
// everything had been put about 30 m west of where it stands. Two fixed points place it now: the photo's near
// pole carries lamp number 6, LTA lamp PAS10X/6 (lamp_posts.json), and the cup is Amacha's (pois.json, No. 40s),
// with the Chinatown Heritage Centre's sign under the scaffold behind the pole. The origin moved 28.3 m along the
// street; every s below is in the original layout's numbers.
const B = (119.5 * Math.PI) / 180;
const F = { x: -Math.sin(B), z: Math.cos(B) };
const L = { x: -Math.sin(B - Math.PI / 2), z: Math.cos(B - Math.PI / 2) };
const S_SHIFT = 28.3;
const O = { x: 56.8 + F.x * S_SHIFT, z: 290.0 + F.z * S_SHIFT };
const Y0 = 0.1; // paving level here
function W(s: number, t: number): [number, number] {
  return [O.x + F.x * s + L.x * t, O.z + F.z * s + L.z * t];
}
function ST(x: number, z: number): [number, number] {
  const dx = x - O.x, dz = z - O.z;
  return [dx * F.x + dz * F.z, dx * L.x + dz * L.z];
}
/** yaw (three.js, about +y) that turns local +z to face along the street frame direction (ds, dt) */
function yawOf(ds: number, dt: number) {
  const x = F.x * ds + L.x * dt, z = F.z * ds + L.z * dt;
  return Math.atan2(x, z);
}

// Street trees (photo: a broad angsana crown over the north stall line about 22 m down, rising over the roofs,
// and smaller crowns further down the north side), which the NParks inventory does not list. Placed by the frame
// solve: the photo's crown spans about px 300-580, rows 300-425 of the 1280 frame. (s, t, height m, girth m)
const TREES: [number, number, number, number][] = [
  // (re-solved against the fitted camera, 2026-12: the crown's base at row 470 and top at 300 put it about 34 m
  // off, 10 m tall and 9 m across; at s 22 it hung down to head height over the middle of the frame)
  // (again with the lens and heading the CBD towers fix, 2026-12-10: the crown's foot 88 px over the horizon puts it
  // about 44 m ahead, 3 degrees left of the axis; the far crowns on the south side, 38 px over it, about 89 m. In
  // this frame's numbers, after the 28.3 m shift.)
  [42, 4.8, 8, 0.9],
  [86, -5, 8, 0.8],
  [95, -4.5, 7.5, 0.7],
];
/** The street trees as NParks survey rows (x, z, species index 45 = Pterocarpus indicus, girth, band, height). */
export function pagoda2026Trees(): [number, number, number, number | null, string, number | null, number | null, string, number | null, string, string][] {
  if (!pagoda2026On()) return [];
  return TREES.map(([s, t, h, g], i) => {
    const [x, z] = W(s, t);
    return [x, z, 45, g, g > 1 ? '1.0 - 1.5' : '0.5 - 1.0', h - 1, h, g > 1 ? 'L' : 'M', g > 1 ? 40 : 20, 'S', 'pagoda2026-' + i];
  });
}

/** Kiosk bays that this dressing replaces (the cup's spot and the terrace). */
export function pagoda2026SkipKiosk(x: number, z: number): boolean {
  if (!pagoda2026On()) return false;
  const [s, t] = ST(x, z);
  if (t > 0 && s > -4 && s < 18.4) return true; // the cup and its deck, and the tiled stall behind it
  if (t < 0 && s > -3 && s < 23.5) return true; // the terrace
  if (TREES.some(([a, b]) => Math.hypot(s - a, t - b) < 2.6)) return true; // a planter tree
  return false;
}

// ------------------------------------------------------------------ helpers

class Parts {
  list: THREE.BufferGeometry[] = [];
  add(g: THREE.BufferGeometry) {
    const n = g.index ? g.toNonIndexed() : g;
    for (const k of Object.keys(n.attributes)) if (k !== 'position' && k !== 'normal' && k !== 'uv') n.deleteAttribute(k);
    if (!n.getAttribute('uv')) n.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(n.attributes.position.count * 2), 2));
    this.list.push(n);
  }
  /** box of size (w along s, h, d along t) centred at street (s, y, t) */
  box(w: number, h: number, d: number, s: number, y: number, t: number, extraYaw = 0) {
    const g = new THREE.BoxGeometry(d, h, w); // local z along the street
    g.rotateY(yawOf(1, 0) + extraYaw);
    const [x, z] = W(s, t);
    g.translate(x, y, z);
    this.add(g);
  }
  mesh(mat: THREE.Material, name: string, shadow = true): THREE.Mesh | null {
    if (!this.list.length) return null;
    const g = mergeGeometries(this.list, false);
    this.list.forEach((p) => p.dispose());
    this.list = [];
    if (!g) return null;
    g.computeBoundingSphere();
    const m = new THREE.Mesh(g, mat);
    m.name = name;
    m.castShadow = shadow;
    m.receiveShadow = true;
    return m;
  }
}

function hash(n: number) {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
}

// ------------------------------------------------------------------ textures


/** The giant cup's wrap: red with a white lattice-and-flower band, white foot band with a meander. */
function cupTexture(): THREE.Texture {
  const { c, g } = makeCanvas(1024, 512);
  g.fillStyle = '#c4161c';
  g.fillRect(0, 0, 1024, 512);
  // white meander band near the top
  g.fillStyle = '#f4efe6';
  g.fillRect(0, 40, 1024, 34);
  g.strokeStyle = '#c4161c';
  g.lineWidth = 5;
  for (let x = 0; x < 1024; x += 32) {
    g.beginPath();
    g.moveTo(x + 4, 70);
    g.lineTo(x + 4, 46);
    g.lineTo(x + 26, 46);
    g.lineTo(x + 26, 64);
    g.lineTo(x + 14, 64);
    g.lineTo(x + 14, 56);
    g.stroke();
  }
  // white floral medallions and lattice over the body
  g.strokeStyle = 'rgba(250,244,236,0.95)';
  g.fillStyle = 'rgba(250,244,236,0.95)';
  for (let i = 0; i < 4; i++) {
    const cx = 128 + i * 256, cy = 230;
    g.lineWidth = 6;
    g.beginPath();
    g.arc(cx, cy, 92, 0, Math.PI * 2);
    g.stroke();
    for (let k = 0; k < 8; k++) {
      const a = (k / 8) * Math.PI * 2;
      g.beginPath();
      g.ellipse(cx + Math.cos(a) * 46, cy + Math.sin(a) * 46, 30, 13, a, 0, Math.PI * 2);
      g.fill();
    }
    g.beginPath();
    g.arc(cx, cy, 18, 0, Math.PI * 2);
    g.fillStyle = '#c4161c';
    g.fill();
    g.fillStyle = 'rgba(250,244,236,0.95)';
    g.beginPath();
    g.arc(cx, cy, 9, 0, Math.PI * 2);
    g.fill();
    // small sprigs between medallions
    for (const dy of [-120, 120]) {
      g.beginPath();
      g.arc(cx + 128, cy + dy * 0.6, 16, 0, Math.PI * 2);
      g.fill();
    }
  }
  // foot band: white with a red meander
  g.fillStyle = '#f4efe6';
  g.fillRect(0, 392, 1024, 120);
  g.fillStyle = '#c4161c';
  for (let x = 0; x < 1024; x += 64) {
    g.fillRect(x + 8, 420, 44, 10);
    g.fillRect(x + 8, 420, 10, 50);
    g.fillRect(x + 8, 460, 34, 10);
    g.fillRect(x + 32, 440, 10, 30);
  }
  g.fillRect(0, 488, 1024, 8);
  // sun-bleached and scuffed: faint mottling
  for (let i = 0; i < 1600; i++) {
    g.fillStyle = `rgba(255,255,255,${hash(i) * 0.05})`;
    g.fillRect(hash(i * 3.1) * 1024, hash(i * 7.3) * 512, 3 + hash(i) * 8, 2 + hash(i * 1.7) * 6);
  }
  const t = tex(c, true);
  t.wrapT = THREE.ClampToEdgeWrapping;
  return t;
}

const LIGHTBOX_DISHES = ['char_kway_teow', 'hokkien_mee', 'chicken_rice', 'laksa', 'fried_rice', 'satay', 'roast_meat_rice', 'prawn_mee', 'wanton_mee', 'mee_goreng', 'chicken_chop', 'braised_duck', 'curry_noodle', 'nasi_lemak'];

/** The terrace's lightbox: dish photos on round plates over a dark printed ground, prices in white. */
function lightboxTexture(): THREE.Texture {
  const { c, g } = makeCanvas(2048, 128);
  const t = tex(c, true);
  t.wrapS = THREE.RepeatWrapping;
  t.wrapT = THREE.ClampToEdgeWrapping;
  const paint = () => {
    const gr = g.createLinearGradient(0, 0, 0, 128);
    gr.addColorStop(0, '#2b2320');
    gr.addColorStop(1, '#14100e');
    g.fillStyle = gr;
    g.fillRect(0, 0, 2048, 128);
    // (v04 photo at 62 mm, 2026-12: the band is a row of big square-cropped dish photos, nearly the band's height,
    // on a near-black face with thin gaps, each shot on its own dark table, not plates on a white ring)
    const n = 12, cw = 2048 / n;
    for (let i = 0; i < n; i++) {
      const x0 = i * cw + 6, w = cw - 12, y0 = 8, h = 112;
      g.save();
      g.beginPath();
      g.roundRect(x0, y0, w, h, 6);
      g.clip();
      g.fillStyle = '#1d1814';
      g.fillRect(x0, y0, w, h);
      if (!drawDishPhoto(g, LIGHTBOX_DISHES[i % LIGHTBOX_DISHES.length], x0 + 4, y0 + 2, w - 8, h - 4, 1.05 + 0.2 * hash(i * 3.1))) {
        g.fillStyle = ['#c8792f', '#d9a441', '#9b4b2a'][i % 3];
        g.beginPath();
        g.ellipse(x0 + w / 2, y0 + h / 2, w * 0.4, h * 0.38, 0, 0, Math.PI * 2);
        g.fill();
      }
      // the lightbox glows through the print: brighter middle, darker edges
      const vg = g.createRadialGradient(x0 + w / 2, y0 + h / 2, 10, x0 + w / 2, y0 + h / 2, w * 0.75);
      vg.addColorStop(0, 'rgba(255,240,220,0.06)');
      vg.addColorStop(1, 'rgba(0,0,0,0.35)');
      g.fillStyle = vg;
      g.fillRect(x0, y0, w, h);
      g.restore();
      g.fillStyle = 'rgba(250,240,220,0.85)';
      g.font = 'bold 13px sans-serif';
      g.fillText(`$${(6 + (i * 7) % 12).toFixed(0)}.90`, x0 + w - 48, y0 + h - 8);
    }
    t.needsUpdate = true;
  };
  paint();
  onDishPhotos(paint);
  return t;
}


// ------------------------------------------------------------------ build

export function buildPagoda2026(scene: THREE.Scene, opts: { low?: boolean } = {}): THREE.Group | null {
  const browseSpots: { x: number; z: number; yaw: number }[] = [];
  if (!pagoda2026On()) return null;
  const root = new THREE.Group();
  root.name = 'pagoda2026';
  const low = !!opts.low;

  // ---- 1. the giant takeaway cup, on a low timber plinth, in front of the north five-foot way
  {
    // (placed against the fitted v04 camera: the photo has it a metre further north than first guessed)
    const [cx, cz] = W(9.9, 4.0);
    // about 1.5 m to the lid: in the photo its foot is 230 px under the horizon and it stands 222 px tall at 50 mm
    // equivalent, so 12.4 m from the camera
    const K = 0.72;
    const H = 1.78 * K, rb = 0.44 * K, rt = 0.5 * K;
    const body = new THREE.CylinderGeometry(rt, rb, H, low ? 20 : 40, 1, true);
    body.translate(0, Y0 + 0.14 + H / 2, 0);
    // printed fibreglass with scanned scuffs, handling smudges and splash dirt at the foot (judges: 'clean CG cup')
    const cupMat = propScan(new THREE.MeshStandardMaterial({ map: cupTexture(), roughness: 0.42, metalness: 0, side: THREE.DoubleSide }), 'paint', { scale: 0.7, detail: 0.25, bump: 0.35, dirt: 0.8, wear: 0.7, stickers: 0.05 });
    const cup = new THREE.Mesh(body, cupMat);
    cup.position.set(cx, 0, cz);
    cup.rotation.y = yawOf(-1, 0.4);
    cup.castShadow = cup.receiveShadow = true;
    cup.name = 'pagoda2026:cup';
    root.add(cup);
    // white lid: a rim, a raised dome and a sip slot
    const white = propScan(new THREE.MeshStandardMaterial({ color: '#f2f1ec', roughness: 0.35 }), 'paint', { scale: 0.5, detail: 0.3, bump: 0.3, dirt: 0.25 });
    const lidPts: THREE.Vector2[] = [
      [0.0, 0.22], [0.2, 0.22], [0.34, 0.2], [0.44, 0.16], [0.48, 0.1], [0.52, 0.08], [0.54, 0.04], [0.54, 0.0], [0.5, -0.02], [0.49, 0.0],
    ].map(([x, y]) => new THREE.Vector2(x, y));
    const lid = new THREE.Mesh(new THREE.LatheGeometry(lidPts, low ? 20 : 40), white);
    lid.scale.setScalar(K);
    lid.position.set(cx, Y0 + 0.14 + H, cz);
    lid.castShadow = true;
    root.add(lid);
    const foot = new THREE.Mesh(new THREE.CylinderGeometry(rb + 0.015, rb + 0.022, 0.05, 32), white);
    foot.position.set(cx, Y0 + 0.17, cz);
    root.add(foot);
    // plinth: dark stained timber deck
    const plinth = new THREE.Mesh(new THREE.BoxGeometry(1.0, 0.14, 1.0), new THREE.MeshStandardMaterial({ color: '#3a2a20', roughness: 0.75 }));
    plinth.position.set(cx, Y0 + 0.07, cz);
    plinth.rotation.y = yawOf(1, 0);
    plinth.receiveShadow = plinth.castShadow = true;
    root.add(plinth);
  }

  // ---- 2. the restaurant terrace on the south side
  {
    const timber = new Parts(), steel = new Parts(), deck = new Parts(), dark = new Parts(), spots = new Parts(), top = new Parts();
    const FENCE_T = -3.05, BACK_T = -6.6;
    const S0 = -2, S1 = 23;
    const GAPS: [number, number][] = [[10.3, 11.9], [19.0, 20.4]];
    const inGap = (s: number) => GAPS.some(([a, b]) => s > a && s < b);
    // timber deck laid on the paving (thin, so the crowd's diners stand and sit on the street's own level)
    const DECK = 0.03;
    const seats: { x: number; z: number; yaw: number }[] = [];
    deck.box(S1 - S0, DECK, FENCE_T - BACK_T, (S0 + S1) / 2, Y0 + DECK / 2, (FENCE_T + BACK_T) / 2);
    // balustrade: posts, top and bottom rails, turned balusters
    const runs: [number, number][] = [];
    let a = S0;
    for (const [g0, g1] of GAPS) {
      runs.push([a, g0]);
      a = g1;
    }
    runs.push([a, S1]);
    for (const [r0, r1] of runs) {
      const len = r1 - r0, mid = (r0 + r1) / 2;
      timber.box(len, 0.07, 0.13, mid, Y0 + DECK + 0.92, FENCE_T); // top rail
      timber.box(len, 0.06, 0.1, mid, Y0 + DECK + 0.1, FENCE_T); // bottom rail
      for (let s = r0; s <= r1 + 1e-3; s += 1.8) timber.box(0.1, 1.0, 0.1, Math.min(s, r1), Y0 + DECK + 0.5, FENCE_T); // posts
      const n = Math.floor(len / 0.13);
      const bal = new THREE.LatheGeometry(
        [[0.0, 0], [0.028, 0], [0.028, 0.08], [0.018, 0.12], [0.03, 0.3], [0.036, 0.42], [0.02, 0.5], [0.032, 0.6], [0.02, 0.7], [0.024, 0.74], [0.024, 0.78], [0.0, 0.78]].map(([x, y]) => new THREE.Vector2(x, y)),
        low ? 5 : 8
      );
      for (let i = 1; i < n; i++) {
        const s = r0 + (i * len) / n;
        const g = bal.clone();
        const [x, z] = W(s, FENCE_T);
        g.translate(x, Y0 + DECK + 0.13, z);
        timber.add(g);
      }
    }
    // tables (dark steel base, timber top) and stools on the deck, two rows
    for (let s = S0 + 1; s < S1 - 0.6; s += 1.7) {
      for (const t of [-3.9, -5.4]) {
        if (inGap(s) && t > -4.5) continue;
        const j = hash(s * 3.1 + t);
        steel.box(0.06, 0.72, 0.06, s, Y0 + DECK + 0.36, t);
        steel.box(0.45, 0.03, 0.45, s, Y0 + DECK + 0.01, t);
        timber.box(0.72, 0.035, 0.72, s, Y0 + DECK + 0.74, t);
        // two seats a table, facing it: the crowd's diners take them (crowd/crowdSpots.ts reads __terraceSeats)
        for (const ds of [0.62, -0.62]) {
          const ss = s + ds + (j - 0.5) * 0.08;
          const [x, z] = W(ss, t);
          seats.push({ x, z, yaw: yawOf(-Math.sign(ds), 0) });
        }
      }
    }
    (window as unknown as { __terraceSeats?: typeof seats }).__terraceSeats = seats;
    // the street side of the balustrade: people stop there to read the menu lightbox and talk to the diners, and
    // bunch along it in the 2026-01-10 photo (browseSpots: crowd/crowdSpots.ts reads them as __browseSpots)
    for (let s = S0 + 1.5; s < S1 - 1; s += 2.6) {
      if (inGap(s)) continue;
      const [x, z] = W(s, FENCE_T + 0.55);
      browseSpots.push({ x, z, yaw: yawOf(0, -1) });
    }
    // awning: steel posts at the balustrade line, a beam, a sloping roof back to the five-foot way
    const ROOF_Y = 3.35;
    for (let s = S0; s <= S1 + 1e-3; s += 4.2) if (!inGap(s)) steel.box(0.09, ROOF_Y - Y0, 0.09, s, (Y0 + ROOF_Y) / 2, FENCE_T - 0.25);
    dark.box(S1 - S0 + 0.4, 0.84, 0.16, (S0 + S1) / 2, 2.86, FENCE_T - 0.32); // lightbox carcass
    // menus, offers and hand-made signs hung under the lightbox on wires (the photo's 'BEAT THE HEAT' boards)
    if (!low) addHangingMenus(root, { a: W(S0 + 0.6, FENCE_T - 0.1), b: W(S1 - 0.6, FENCE_T - 0.1), y: 2.44, drop: 0.12, seed: 21, every: 2.2 });
    // retractable canvas awnings out from under the lightbox over the balustrade, one per stall, never quite square
    // (the 2026-01-10 photo: grey canvas pitched at different angles between the lightbox and the diners' heads)
    if (!low) {
      let s = S0 + 0.1, k = 0;
      while (s < S1 - 1.2) {
        const w = 2.6 + 1.8 * hash(k * 3.7 + 1);
        let e = Math.min(S1 - 0.1, s + w);
        const g = GAPS.find(([g0, g1]) => e > g0 && s < g1);
        if (g) e = Math.min(e, g[0] - 0.1);
        if (e - s > 1.2)
          addCanvasAwning(root, { a: W(s, FENCE_T - 0.15), b: W(e, FENCE_T - 0.15), y: 2.4, depth: 0.9 + 0.6 * hash(k * 5.3 + 2), drop: 0.2 + 0.28 * hash(k * 7.1 + 3), side: -1, seed: 40 + k });
        s = g && e < g[1] ? g[1] + 0.1 : e + 0.12 + 0.3 * hash(k * 9.9);
        k++;
      }
    }
    top.box(S1 - S0 + 0.4, 0.05, BACK_T - FENCE_T - 0.6, (S0 + S1) / 2, ROOF_Y + 0.12, (FENCE_T + BACK_T) / 2 - 0.3);
    // spotlights on short arms over the lightbox, every 1.5 m
    for (let s = S0 + 0.5; s < S1; s += 1.5) {
      steel.box(0.03, 0.03, 0.42, s, 3.24, FENCE_T - 0.1);
      const g = new THREE.CylinderGeometry(0.06, 0.075, 0.2, 10);
      g.rotateX(0.9);
      g.rotateY(yawOf(0, 1));
      const [x, z] = W(s, FENCE_T + 0.12);
      g.translate(x, 3.2, z);
      spots.add(g);
    }
    const timberMat = new THREE.MeshStandardMaterial({ color: '#4a2c19', roughness: 0.55 });
    const steelMat = propScan(new THREE.MeshStandardMaterial({ color: '#2a2b2d', roughness: 0.45, metalness: 0.6 }), 'steel', { detail: 0.8 });
    const deckMat = new THREE.MeshStandardMaterial({ color: '#6e5643', roughness: 0.8 });
    const darkMat = propScan(new THREE.MeshStandardMaterial({ color: '#1b1a19', roughness: 0.6 }), 'panel', { detail: 0.6 });
    const topMat = propScan(new THREE.MeshStandardMaterial({ color: '#3b3936', roughness: 0.8, side: THREE.DoubleSide }), 'paint', { detail: 0.6 });
    for (const [p, m, n] of [[timber, timberMat, 'timber'], [steel, steelMat, 'steel'], [deck, deckMat, 'deck'], [dark, darkMat, 'lightboxCarcass'], [spots, steelMat, 'spots'], [top, topMat, 'roof']] as const) {
      const mesh = p.mesh(m, 'pagoda2026:terrace:' + n);
      if (mesh) root.add(mesh);
    }
    // the lightbox face: one long quad, tilted a little down to the street
    const len = S1 - S0 + 0.4;
    const face = new THREE.PlaneGeometry(len, 0.8);
    face.rotateX(-0.08);
    face.rotateY(yawOf(0, 1));
    const [fx, fz] = W((S0 + S1) / 2, FENCE_T - 0.23);
    face.translate(fx, 2.86, fz);
    const lt = lightboxTexture();
    lt.repeat.set(len / 12, 1);
    const fm = new THREE.MeshStandardMaterial({ map: lt, emissiveMap: lt, emissive: '#ffffff', emissiveIntensity: 0.32, roughness: 0.3 });
    const fmesh = new THREE.Mesh(face, fm);
    fmesh.name = 'pagoda2026:lightbox';
    root.add(fmesh);
  }

  // ---- 3. scaffold netting over the renovation on the north side (facade line t = 6.35 here)
  addScaffoldNet(root, { a: W(9.6, 6.35), b: W(24.3, 6.35), yBottom: 4.0, yTop: 12.6, out: 0.35 });

  // ---- 4. medallions on the cross-street wires: red discs and gold ovals, alternating down the street
  const MED: [number, number, number, 'red' | 'gold'][] = [
    // (the first two re-placed with the v04 camera the CBD towers fix, 2026-12-10: the red disc 26 m off just right of
    // the axis, the gold oval 32 m off on the left)
    [23.6, 0.3, 7.0, 'red'],
    [29.4, 4.3, 7.1, 'gold'],
    [36, -1.5, 7.3, 'gold'],
    [48, 2.5, 7.3, 'red'],
    [60, -0.5, 7.4, 'gold'],
    [72, 1.5, 7.4, 'red'],
  ];
  for (const [s, t, y, kind] of MED) {
    const [x, z] = W(s, t);
    addHangingMedallion(root, { x, y, z, yaw: yawOf(-1, 0) + (hash(s) - 0.5) * 0.4, kind, size: kind === 'red' ? 1.15 : 1.0 });
  }

  // ---- 5. (the pole at the photo's left edge is LTA lamp PAS10X/6, built from the lamp data with the others)

  // ---- 6. LED curtain strings across the street, above the medallion wires
  for (const [s0, y, sag] of [[11.5, 9.2, 0.7], [23, 8.8, 0.6], [36, 8.6, 0.5]] as const) {
    const [ax, az] = W(s0, 6.2), [bx, bz] = W(s0 + 1.5, -7.9);
    addLanternString(root, { a: [ax, y, az], b: [bx, y - 0.3, bz], sag, kind: 'icicle', seed: s0 });
  }

  // ---- 7. the north five-foot way and its kerb: the heritage centre's standee and booth, a massage parlour's
  // A-board, the money changer's LED sign, and the everyday pile of cartons, crates and stools
  {
    const face = yawOf(-0.35, -1); // towards the street, turned a little to people walking up from New Bridge Rd
    // (re-placed with the v04 camera the CBD towers fix, 2026-12-10, each from its column and the row of its foot:
    // the standee 13 m from the camera, the booth 15-18 m, the A-board 16 m out near the middle of the street, the
    // pent-roofed stall 17-21 m, the '$' sign 32 m on a kiosk front)
    const [ax, az] = W(10.6, 5.9);
    addStandee(root, { x: ax, z: az, yaw: face, seed: 3 });
    const [bx, bz] = W(13.2, 6.1);
    addPavilionBooth(root, { x: bx, z: bz, yaw: face });
    const [cx, cz] = W(13.3, 3.2);
    addABoard(root, { x: cx, z: cz, yaw: yawOf(-1, -0.25), colour: '#f2c230', title: 'Traditional massage' });
    // the heritage centre's fascia over the five-foot way, under the scaffold (photo: px 40-215, rows 280-430)
    {
      const { c, g } = makeCanvas(1024, 96);
      const gr = g.createLinearGradient(0, 0, 0, 96);
      gr.addColorStop(0, '#7a3f26');
      gr.addColorStop(1, '#5c2d1b');
      g.fillStyle = gr;
      g.fillRect(0, 0, 1024, 96);
      for (let i = 0; i < 400; i++) {
        g.fillStyle = `rgba(${hash(i) < 0.5 ? '30,15,8' : '160,110,80'},${0.05 + 0.1 * hash(i * 3.3)})`;
        g.fillRect(hash(i * 7.7) * 1024, hash(i * 1.9) * 96, 2 + hash(i * 5.1) * 30, 1 + hash(i * 2.3) * 3);
      }
      g.font = '600 52px serif';
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.fillStyle = 'rgba(20,10,5,0.55)';
      g.fillText('CHINATOWN HERITAGE CENTRE', 514, 52);
      g.fillStyle = '#e9d6b0';
      g.fillText('CHINATOWN HERITAGE CENTRE', 512, 49);
      const board = new THREE.Mesh(new THREE.BoxGeometry(0.08, 1.2, 6.4), [
        new THREE.MeshStandardMaterial({ color: '#4e2617', roughness: 0.7 }), new THREE.MeshStandardMaterial({ map: tex(c, true, false), roughness: 0.55 }),
        new THREE.MeshStandardMaterial({ color: '#4e2617', roughness: 0.7 }), new THREE.MeshStandardMaterial({ color: '#4e2617', roughness: 0.7 }),
        new THREE.MeshStandardMaterial({ color: '#4e2617', roughness: 0.7 }), new THREE.MeshStandardMaterial({ color: '#4e2617', roughness: 0.7 }),
      ]);
      const [hx, hz] = W(12.9, 5.85);
      board.position.set(hx, Y0 + 3.25, hz);
      board.rotation.y = yawOf(0, -1) - Math.PI / 2;
      board.name = 'pagoda2026:heritageFascia';
      root.add(board);
    }
    // the open stall under a clay-tile pent roof on timber posts (photo: px 215-385, rows 380-470), where the
    // street's other stretches have a white kiosk
    {
      const [x, z] = W(16.4, 5.55);
      addTiledStall(root, { x, z, yaw: yawOf(0, -1), w: 3.3, d: 1.9, h: 2.75, y: Y0, seed: 7 });
    }
    const [dx, dz] = W(29.6, 4.5);
    addLedSign(root, { x: dx, y: 2.65, z: dz, yaw: yawOf(-1, 0), glyph: '$', colour: '#3b7bff', size: 0.9 });
    addFiveFootClutter(root, { a: W(13.5, 7.6), b: W(22, 7.6), depth: 1.2, seed: 11, y: Y0 + 0.03 });
    // where people stop on this side in the 2026-01-10 photo, 10 to 20 m from the camera: the heritage booth, the
    // A-board, and the shop racks along the kerb (browseSpots: the crowd's stall stops)
    {
      const [x, z] = W(6.1, 4.7);
      browseSpots.push({ x, z, yaw: yawOf(0, 1) });
    }
    for (let s = 9.5; s < 23; s += 2.4) {
      const [x, z] = W(s, 4.6);
      browseSpots.push({ x, z, yaw: yawOf(0, 1) });
    }
  }

  // ---- 8. the mural on the gable of the taller block behind the south row (photo: a cream wall with a blue
  // roundel, white flowers and a row of cartoon figures, above the orange shophouses)
  // (with the v04 camera the CBD towers fix it is the upper front of the building past the orange shophouse, 30-43 m
  // from the camera on the south face, which stands at t -10.2 there, from about 6.2 m to the roof: px 1060-1280, rows
  // 0-330. Painted into the plaster shader, so it takes the wall's surface, joints and grime; a plane in front of the
  // old facade line floated 2 m off the wall.)
  paintMural({ a: W(40.3, -10.2), b: W(27.5, -10.2), yBottom: 6.2, yTop: 16, seed: 4 });

  // ---- 9. services on the upper floors the photo shows: split aircon units on brackets with their pipe runs,
  // downpipes at the party walls and rain streaks under the cornices (north face t 6.7, south face t -8.1)
  {
    const N = yawOf(0, -1), S = yawOf(0, 1);
    const ac: [number, number, number, 'split' | 'window'][] = [
      [8.6, 6.7, 6.4, 'split'], [3.2, 6.7, 7.9, 'window'], [21.5, -8.1, 6.9, 'split'], [26.2, -8.1, 8.6, 'split'], [33.5, -8.1, 6.8, 'window'],
    ];
    ac.forEach(([as, at, ay, kind], i) => {
      const [x, z] = W(as, at);
      addAirconUnit(root, { x, y: ay, z, yaw: at > 0 ? N : S, kind, seed: 5 + i });
    });
    for (const [ps, pt] of [[10.2, 6.7], [23.9, -8.1], [30.8, -8.1]] as [number, number][]) {
      const [x, z] = W(ps, pt);
      addDownpipe(root, { x, z, yaw: pt > 0 ? N : S, yBottom: 0.1, yTop: pt > 0 ? 11.2 : 10.4, colour: pt > 0 ? '#9a948a' : '#b4682f' });
    }
    addWeatherStain(root, { a: W(1, 6.68), b: W(10.3, 6.68), yTop: 11.4, height: 5.5, out: 0.02, strength: 0.6, seed: 2 });
    addWeatherStain(root, { a: W(34, -8.08), b: W(19, -8.08), yTop: 10.6, height: 4, out: 0.02, strength: 0.45, seed: 3 });
  }

  (window as unknown as { __browseSpots?: typeof browseSpots }).__browseSpots = browseSpots;
  scene.add(root);
  return root;
}

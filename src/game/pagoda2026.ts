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
import { addABoard, addAirconUnit, addCanvasAwning, addTiledStall, addHangingMenus, addDownpipe, addFiveFootClutter, addHangingMedallion, addLanternString, addLedSign, addPavilionBooth, addScaffoldNet, addStandee, addWeatherStain } from './chinatownKit';
import { KitBatch, addCctv, addCeilingSpot, addDrainGrate, addFloodlight, addGoodsShelves, addGroundGrime, addGroundMarks, type GroundMark, addGoodsRack, addUmbrella, addHornSpeaker, addStallRun, addGlazedKiosk, addLedgePlants, addMuralGable, addRoofAerial, addSignBox, addSignStack, addSuitcase, addTimberDeck, addWallFan } from './chinatownKitDetail';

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

/**
 * LTA lamp PAS10X/7, the twin-lantern post behind the terrace: in the 2026-01-10 photo its pole stands at px 1037 and
 * its lanterns hang at row 265 (px 965 and 1110) with the arms' casting at row 205. On the kerb line (t -7.6) that puts
 * the post at s 33.2, 3.4 m on from the survey point, with the lanterns 7.5 m up and 2.7 m apart: a taller column
 * than the street's standard heritage post (lanterns at 3.9 m), so it is drawn scaled (x 1.94 up, x 2.4 along the arms).
 */
export function pagoda2026LampOverride(lampNo: string, code: string): { x: number; z: number; scale: [number, number, number] } | null {
  if (!pagoda2026On() || code.slice(0, 5) !== 'PAS10' || lampNo !== '7') return null;
  const [x, z] = W(33.2, -7.6);
  return { x, z, scale: [1.94, 1.94, 2.4] };
}

/** LTA control boxes the 2026-01-10 photo does not show: the one at s 11.8, t 3.2 stood where the photo has the massage
 *  parlour's yellow A-board and the money changer's sign boxes, and hid them */
export function pagoda2026SkipBox(x: number, z: number): boolean {
  if (!pagoda2026On()) return false;
  const [s, t] = ST(x, z);
  return s > 8 && s < 16 && t > 1.5 && t < 5.5;
}

/** OSM shophouse units this dressing replaces: the two plots west of the mural gable on the south side, which the
 *  2026-01-10 photo shows as a single-storey shop under the terrace roof, the gable rising clear above it. */
/**
 * Pagoda St's south fronts re-laid on the line the 2026-01-10 photo shows (v04 frame match). The OSM plots put s 38.7-48.6
 * at t -10.2 and s 52.6-86 at t -6.9 with no building between, so the game drew a 3.3 m step and a blank orange flank
 * where the photo has one straight run of orange arched fronts. Back-projected with the solved camera, the photo's
 * first orange pier stands against the mural gable at t -9.2 (px 1040 at s 38.3), and the arched window heads, sills
 * and the cornice's vent band all lie on one plane with it. So: every street-facing vertex of those plots goes to
 * t -9.2, and the s 43-48.6 plot runs on to s 52.6 to close the gap. Back walls and party walls stay. Applied once to the
 * loaded data right after correctBuildingLines, so shophouses, hero units, colliders and the tile mask all agree.
 */
export const PAGODA2026_SOUTH_FRONT_T = -9.2;
export function relayPagoda2026Fronts(buildings: { p: [number, number][]; c: [number, number]; s?: string }[]): number {
  if (!pagoda2026On()) return 0;
  let n = 0;
  for (const b of buildings) {
    if (!b.p || b.s !== 'shophouse') continue;
    const [cs, ct] = ST(b.c[0], b.c[1]);
    if (cs < 38.5 || cs > 86.2 || ct > -11 || ct < -20) continue;
    const st = b.p.map(([x, z]) => ST(x, z));
    const closesGap = st.some(([s0]) => s0 > 48 && s0 < 49) && !st.some(([s0]) => s0 > 50);
    b.p = st.map(([s0, t0]) => W(closesGap && s0 > 48 ? 52.6 : s0, t0 > -11.5 ? PAGODA2026_SOUTH_FRONT_T : t0));
    n++;
  }
  return n;
}

export function pagoda2026SkipBuilding(cx: number, cz: number): boolean {
  if (!pagoda2026On()) return false;
  const [s, t] = ST(cx, cz);
  return s > 28 && s < 38.2 && t > -14 && t < -10;
}
/** the stretch of Pagoda St this dressing details itself (the street-wide pass, chinatownKitDetail.ts, leaves it) */
export function pagoda2026Covers(x: number, z: number): boolean {
  if (!pagoda2026On()) return false;
  const [s, t] = ST(x, z);
  return s > -6 && s < 80 && Math.abs(t) < 14;
}

/** Kiosk bays that this dressing replaces (the cup's spot and the terrace). */
export function pagoda2026SkipKiosk(x: number, z: number): boolean {
  if (!pagoda2026On()) return false;
  const [s, t] = ST(x, z);
  // the cup and its deck, the tiled stall behind it, and the money changer's sign boxes at the kerb (no kiosk stands
  // there in the 2026-01-10 photo: its glazed shopfront shows through)
  if (t > 0 && s > -4 && s < 27) return true;
  if (t < 0 && s > -3 && s < 23.5) return true; // the terrace
  if (t < 0 && s > 26 && s < 66) return true; // the glazed kiosks down the middle (section 11)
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
    // (2026-12-10: its foot is at row 805, px 270-385 of the photo: s 8.6, t 3.8, on the paving in front of the timber
    // deck, not on it; 240 px tall from the lid to the foot band at 11 m)
    const [cx, cz] = W(8.6, 3.8);
    // about 1.5 m to the lid: in the photo its foot is 230 px under the horizon and it stands 222 px tall at 50 mm
    // equivalent, so 12.4 m from the camera
    const K = 0.72;
    const H = 1.78 * K, rb = 0.44 * K, rt = 0.5 * K;
    const body = new THREE.CylinderGeometry(rt, rb, H, low ? 20 : 40, 1, true);
    const PL = 0.03; // a thin base ring on the paving
    body.translate(0, Y0 + PL + H / 2, 0);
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
    lid.position.set(cx, Y0 + PL + H, cz);
    lid.castShadow = true;
    root.add(lid);
    const foot = new THREE.Mesh(new THREE.CylinderGeometry(rb + 0.015, rb + 0.022, 0.05, 32), white);
    foot.position.set(cx, Y0 + PL + 0.02, cz);
    root.add(foot);
    // plinth: dark stained timber deck
    const plinth = new THREE.Mesh(new THREE.CylinderGeometry(rb + 0.04, rb + 0.05, PL, 32), new THREE.MeshStandardMaterial({ color: '#3a2a20', roughness: 0.75 }));
    plinth.position.set(cx, Y0 + PL / 2, cz);
    plinth.rotation.y = yawOf(1, 0);
    plinth.receiveShadow = plinth.castShadow = true;
    root.add(plinth);
  }

  // ---- 1b. the bronze figure on the north kerb in the Samsui worker's red headdress (photo px 140-255, rows 705-853:
  // a crouching figure about 0.9 m to the top of the headdress, at s 6.4, t 4.15, cut by the frame's foot)
  {
    const [sx, sz] = W(6.4, 4.15);
    const g = new THREE.Group();
    g.name = 'pagoda2026:samsuiFigure';
    g.position.set(sx, Y0, sz);
    g.rotation.y = yawOf(0.3, -1);
    const bronze = propScan(new THREE.MeshStandardMaterial({ color: '#3a2f27', roughness: 0.42, metalness: 0.65 }), 'steel', { detail: 0.7, dirt: 0.5 });
    const red = propScan(new THREE.MeshStandardMaterial({ color: '#c0241f', roughness: 0.55 }), 'paint', { scale: 0.4, detail: 0.5, dirt: 0.4, wear: 0.5 });
    const add = (geo: THREE.BufferGeometry, m: THREE.Material, x: number, y: number, z: number, rx = 0, ry = 0, rz = 0, sx2 = 1, sy2 = 1, sz2 = 1) => {
      const me = new THREE.Mesh(geo, m);
      me.position.set(x, y, z);
      me.rotation.set(rx, ry, rz);
      me.scale.set(sx2, sy2, sz2);
      me.castShadow = me.receiveShadow = true;
      g.add(me);
    };
    // a low granite base
    add(new THREE.BoxGeometry(0.62, 0.06, 0.6), new THREE.MeshStandardMaterial({ color: '#8d8a84', roughness: 0.8 }), 0, 0.03, 0);
    // the body: crouched, wrapped in a loose dark samfu that falls to the ground in folds (a lathe profile, squashed
    // front to back, hunched forward), knees showing under the cloth in front
    const prof: [number, number][] = [[0, 0.06], [0.24, 0.06], [0.25, 0.12], [0.235, 0.24], [0.21, 0.36], [0.19, 0.46], [0.17, 0.54], [0.12, 0.6], [0.06, 0.635], [0, 0.64]];
    const lat = new THREE.LatheGeometry(prof.map(([r, y]) => new THREE.Vector2(r, y)), 18);
    // folds: ripple the radius round the hem and down the back
    const pa = lat.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < pa.count; i++) {
      const x = pa.getX(i), y = pa.getY(i), z = pa.getZ(i), a = Math.atan2(z, x);
      const k = 1 + 0.06 * Math.sin(a * 7 + y * 9) * (1 - y / 0.7);
      pa.setXYZ(i, x * k, y, z * k * 0.82);
    }
    lat.computeVertexNormals();
    add(lat, bronze, 0, 0, -0.05, 0.34, 0, 0, 1, 0.95, 1.25);
    // a cloth bundle held in the lap
    add(new THREE.SphereGeometry(0.13, 12, 10), bronze, 0, 0.3, 0.2, 0, 0, 0, 1.1, 0.85, 0.9);
    for (const sgn of [-1, 1]) add(new THREE.SphereGeometry(0.085, 10, 8), bronze, sgn * 0.1, 0.36, 0.13, 0, 0, 0, 1, 0.9, 1.1);
    // forearms crossed over the knees
    add(new THREE.CapsuleGeometry(0.045, 0.24, 4, 8), bronze, 0, 0.45, 0.17, 0, 0, Math.PI / 2);
    // neck and head, bent forward
    add(new THREE.CylinderGeometry(0.045, 0.055, 0.07, 8), bronze, 0, 0.64, 0.1, 0.6);
    add(new THREE.SphereGeometry(0.082, 14, 12), bronze, 0, 0.7, 0.14, 0, 0, 0, 0.9, 1.08, 0.98);
    // the red headdress: a square of starched cloth folded into a deep box sitting low over the brow, its top a little
    // peaked and its front brim turned down over the face, a fold standing up at the back
    add(new THREE.CylinderGeometry(0.16, 0.22, 0.1, 4, 1), red, 0, 0.8, 0.12, 0.3, Math.PI / 4);
    add(new THREE.CylinderGeometry(0.03, 0.16, 0.05, 4, 1), red, 0, 0.87, 0.14, 0.3, Math.PI / 4);
    add(new THREE.BoxGeometry(0.3, 0.1, 0.02), red, 0, 0.74, 0.28, 0.5);
    add(new THREE.BoxGeometry(0.26, 0.08, 0.02), red, 0, 0.79, -0.03, -0.1);
    root.add(g);
  }

  // ---- 2. the restaurant terrace on the south side
  {
    const timber = new Parts(), turned = new Parts(), steel = new Parts(), deck = new Parts(), dark = new Parts(), spots = new Parts(), top = new Parts();
    // the balustrade's line from the photo: its plinth and top rail back-project onto one plane at t -0.9 to -1.8
    // around s 8 (rail 0.84 m), 1.5 m further into the street than the -3.05 it stood on
    const FENCE_T = -1.6, BACK_T = -6.6;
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
      // the photo's balusters are fat turned spindles, honey-brown, set close: a square foot, a vase, two beads, a neck
      const n = Math.floor(len / 0.115);
      const bal = new THREE.LatheGeometry(
        [[0.0, 0], [0.036, 0], [0.036, 0.07], [0.026, 0.1], [0.04, 0.2], [0.048, 0.34], [0.044, 0.42], [0.026, 0.5], [0.04, 0.55], [0.026, 0.6], [0.036, 0.64], [0.024, 0.7], [0.032, 0.74], [0.032, 0.78], [0.0, 0.78]].map(([x, y]) => new THREE.Vector2(x, y)),
        low ? 6 : 10
      );
      for (let i = 1; i < n; i++) {
        const s = r0 + (i * len) / n;
        const g = bal.clone();
        const [x, z] = W(s, FENCE_T);
        g.translate(x, Y0 + DECK + 0.13, z);
        turned.add(g);
      }
    }
    // tables (dark steel base, timber top) and stools on the deck, two rows
    for (let s = S0 + 1; s < S1 - 0.6; s += 1.7) {
      for (const t of [-2.5, -3.95, -5.4]) {
        if (inGap(s) && t > -3) continue;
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
    const turnedMat = new THREE.MeshStandardMaterial({ color: '#9a5a2a', roughness: 0.42 });
    const steelMat = propScan(new THREE.MeshStandardMaterial({ color: '#2a2b2d', roughness: 0.45, metalness: 0.6 }), 'steel', { detail: 0.8 });
    const deckMat = new THREE.MeshStandardMaterial({ color: '#6e5643', roughness: 0.8 });
    const darkMat = propScan(new THREE.MeshStandardMaterial({ color: '#1b1a19', roughness: 0.6 }), 'panel', { detail: 0.6 });
    const topMat = propScan(new THREE.MeshStandardMaterial({ color: '#3b3936', roughness: 0.8, side: THREE.DoubleSide }), 'paint', { detail: 0.6 });
    for (const [p, m, n] of [[timber, timberMat, 'timber'], [turned, turnedMat, 'balusters'], [steel, steelMat, 'steel'], [deck, deckMat, 'deck'], [dark, darkMat, 'lightboxCarcass'], [spots, steelMat, 'spots'], [top, topMat, 'roof']] as const) {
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
      // (the lettered face is +x, which the turn below points at the street: it was on -x, against the wall, and
      // the board read as a blank brown plank; the letters are raised brass, so the same canvas drives a bump)
      const ft = tex(c, true, false);
      const board = new THREE.Mesh(new THREE.BoxGeometry(0.08, 1.2, 6.4), [
        new THREE.MeshStandardMaterial({ map: ft, bumpMap: ft, bumpScale: 1.5, roughness: 0.5, metalness: 0.15 }), new THREE.MeshStandardMaterial({ color: '#4e2617', roughness: 0.7 }),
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

  const kit = new KitBatch('pagoda2026');
  // ---- 8. the mural: on the west gable of the shophouse past the single-storey shop on the south side. In the
  // 2026-01-10 photo it fills the top right of the frame (px 1060-1280, rows 0-330): its street corner stands where the
  // orange row begins (s 38.3 here, 10.8 m up at the eave), the top rises with the roof slope behind (12.7 m at t
  // -12.3: px 1170, row 90), and the shop under the terrace roof leaves it clear above 3.5 m. Before, it was painted
  // into the shophouse fronts along the street, where windows, shutters and a rain-stain plane covered it.
  addMuralGable(root, kit, { a: W(38.3, -10.1), b: W(38.3, -20.0), toward: W(0, 0), yBottom: 3.5, yFront: 10.8, yRidge: 15.6, ridgeAt: 5.0, seed: 4 });
  // the single-storey shop in front of it (in place of the two OSM units, pagoda2026SkipBuilding): a flat roof at
  // the terrace's height, a fascia band, its back and side walls, and shelves of goods seen past the diners
  {
    const wall = new Parts(), roof = new Parts();
    const S0 = 27.7, S1 = 38.3, TF = -10.15, TB = -19.9, RY = 3.75;
    roof.box(S1 - S0, 0.16, TF - TB + 0.4, (S0 + S1) / 2, RY, (TF + TB) / 2 + 0.2);
    wall.box(S1 - S0, 0.5, 0.18, (S0 + S1) / 2, RY - 0.3, TF + 0.05); // fascia band
    wall.box(S1 - S0, RY, 0.2, (S0 + S1) / 2, RY / 2, TB); // back wall
    wall.box(0.2, RY, TF - TB, S0, RY / 2, (TF + TB) / 2); // side walls
    wall.box(0.2, RY, TF - TB, S1 - 0.1, RY / 2, (TF + TB) / 2);
    for (const ps of [S0 + 0.2, (S0 + S1) / 2, S1 - 0.3]) wall.box(0.3, RY - 0.4, 0.3, ps, (RY - 0.4) / 2, TF + 0.1); // piers
    const wm = propScan(new THREE.MeshStandardMaterial({ color: '#d7cdb6', roughness: 0.85 }), 'paint', { scale: 0.8, detail: 0.6, dirt: 0.9, wear: 0.4 });
    const rm = propScan(new THREE.MeshStandardMaterial({ color: '#6d6a64', roughness: 0.9 }), 'concrete', { detail: 0.6, dirt: 0.8 });
    for (const [p, m, n] of [[wall, wm, 'shopWalls'], [roof, rm, 'shopRoof']] as const) {
      const mesh = p.mesh(m, 'pagoda2026:' + n);
      if (mesh) root.add(mesh);
    }
    addGoodsShelves(kit, { a: W(S0 + 0.5, TF - 2.4), b: W(S1 - 0.6, TF - 2.4), h: 2.1, depth: 0.5, seed: 9 });
    addGoodsShelves(kit, { a: W(S0 + 0.5, TB + 0.5), b: W(S1 - 0.6, TB + 0.5), h: 2.6, depth: 0.45, seed: 13, shelves: 6 });
    for (const ps of [29.5, 32.5, 35.5]) addCeilingSpot(kit, { x: W(ps, TF - 1.2)[0], y: RY - 0.08, z: W(ps, TF - 1.2)[1] });
  }

  // ---- 9. services on the upper floors the photo shows: split aircon units on brackets with their pipe runs,
  // downpipes at the party walls and rain streaks under the cornices. North face t 6.7. The south fronts, measured by
  // casting across from the street's centre line in the built town: t -10.15 from the gable to s 49, then the row
  // steps out to t -6.85 at s 52.5 and holds it to s 86 (the aircon, pipes and stains once stood on t -8.1, 2 m in
  // front of the first stretch and inside the second; the stain drew as a pale streaky slab across the towers).
  const southFace = (_ps: number) => PAGODA2026_SOUTH_FRONT_T + 0.02;
  {
    const N = yawOf(0, -1), S = yawOf(0, 1);
    const ac: [number, number, number, 'split' | 'window'][] = [
      [8.6, 6.7, 6.4, 'split'], [3.2, 6.7, 7.9, 'window'], [46.8, southFace(46.8), 7.4, 'split'], [55.2, southFace(55.2), 6.9, 'window'], [62.6, southFace(62.6), 7.7, 'split'], [74.5, southFace(74.5), 7.2, 'split'],
    ];
    ac.forEach(([as, at, ay, kind], i) => {
      const [x, z] = W(as, at);
      addAirconUnit(root, { x, y: ay, z, yaw: at > 0 ? N : S, kind, seed: 5 + i });
    });
    for (const [ps, pt] of [[10.2, 6.7], [43.0, southFace(43)], [53.0, southFace(53)], [66.4, southFace(66.4)]] as [number, number][]) {
      const [x, z] = W(ps, pt);
      addDownpipe(root, { x, z, yaw: pt > 0 ? N : S, yBottom: 0.1, yTop: pt > 0 ? 11.2 : 9.7, colour: pt > 0 ? '#9a948a' : '#b4682f' });
    }
    // a downpipe down the gable's street corner
    {
      const [x, z] = W(38.15, -10.35);
      addDownpipe(root, { x, z, yaw: yawOf(-1, 0), yBottom: 3.8, yTop: 10.8, colour: '#c9c3b5' });
    }
    addWeatherStain(root, { a: W(1, 6.68), b: W(10.3, 6.68), yTop: 11.4, height: 5.5, out: 0.02, strength: 0.6, seed: 2 });
    addWeatherStain(root, { a: W(86, southFace(86)), b: W(38.8, southFace(38.8)), yTop: 9.6, height: 3.4, out: 0.02, strength: 0.45, seed: 6 });
  }

  // ---- 10. the detail the 2026-01-10 photo has and the street lacked (golden-frame counts, detail_counts.md):
  // service cables and festive strings across the street, cameras and a speaker on the lamp posts, floodlights on the
  // fronts, the heritage centre's canopy with its downlights, cameras and fan, the money changer's sign boxes, a
  // suitcase, the timber deck under the cup, a granite strip and drain grates in the paving, aerials and weeds up top
  {
    // cables across, anchored on the upper fronts either side (north t 6.5, south on the re-laid front), at uneven
    // heights; none ends over Trengganu St or the low shop (s 20-38), where there is no wall to hold it
    const cables: [number, number, number, number][] = [[17, 7.2, 7.6, 0.35], [38.8, 8.6, 8.1, 0.5], [44.6, 6.9, 7.4, 0.3], [41, 9.1, 8.6, 0.6], [47.5, 7.4, 7.9, 0.4], [54, 8.3, 8.8, 0.45], [61, 7.0, 7.3, 0.3], [69, 8.8, 8.4, 0.5], [77, 7.6, 7.9, 0.35]];
    for (const [cs, ya, yb, sag] of cables) {
      const [ax, az] = W(cs, 6.45), [bx, bz] = W(cs + 1.2, southFace(cs + 1.2));
      addLanternString(root, { a: [ax, ya, az], b: [bx, yb, bz], sag, kind: 'bare' });
    }
    // the light curtain over the street (photo: a catenary from px 300, row 205 on the north front up out of the frame's
    // top right, strands hanging to rows 190-250): north s 26.2 at 7.2 m to the south row at s 19, 9.6 m; a second one
    // further down so the net has depth
    {
      const [ax, az] = W(26.2, 6.3), [bx, bz] = W(19, -7.5);
      addLanternString(root, { a: [ax, 7.2, az], b: [bx, 9.6, bz], sag: 0.45, kind: 'curtain', drop: 1.9, seed: 7 });
      const [cx2, cz2] = W(47, 6.3), [dx2, dz2] = W(44, southFace(44));
      addLanternString(root, { a: [cx2, 8.4, cz2], b: [dx2, 9.0, dz2], sag: 0.4, kind: 'curtain', drop: 1.5, seed: 8 });
    }
    // red lantern strings and more medallions further down (the festive dressing runs to Trengganu St and past it)
    for (const [ls, y] of [[57, 7.9], [83, 7.7]] as const) {
      const [ax, az] = W(ls, 6.3), [bx, bz] = W(ls + 0.8, southFace(ls + 0.8));
      addLanternString(root, { a: [ax, y, az], b: [bx, y - 0.2, bz], sag: 0.5, kind: 'lantern', pitch: 1.4 });
    }
    for (const [ms, mt, my, kind] of [[84, -1, 7.5, 'gold'], [96, 1.5, 7.5, 'red'], [108, -1, 7.6, 'gold']] as [number, number, number, 'red' | 'gold'][]) {
      const [x, z] = W(ms, mt);
      addHangingMedallion(root, { x, y: my, z, yaw: yawOf(-1, 0) + (hash(ms) - 0.5) * 0.4, kind, size: kind === 'red' ? 1.1 : 1.0 });
    }
    // on lamp 8 (s 25.9, t 3.5): a dome and a bullet camera (photo px 465 and 497, rows 440-490); a horn speaker on lamp 10
    {
      const [x, z] = W(25.9, 3.5);
      addCctv(kit, { x, y: 3.35, z, yaw: yawOf(-1, 0), kind: 'dome', pole: 0.075 });
      addCctv(kit, { x, y: 3.05, z, yaw: yawOf(-1, -0.7), kind: 'bullet', pole: 0.075 });
      const [hx, hz] = W(46.4, 3.1);
      addHornSpeaker(kit, { x: hx, y: 4.3, z: hz, yaw: yawOf(-1, 0.3), pole: 0.072 });
    }
    // floodlights: one on the orange row (px 905, row 380), one at the gable corner over the terrace (px 1050, row 395)
    {
      const [x1, z1] = W(48.3, southFace(48.3) + 0.15), [x2, z2] = W(38.2, -10.5);
      addFloodlight(kit, { x: x1, y: 6.6, z: z1, yaw: yawOf(-0.2, 1), tilt: 0.55 });
      addFloodlight(kit, { x: x2, y: 5.0, z: z2, yaw: yawOf(-0.5, 1), tilt: 0.6, size: 1.2 });
    }
    // the heritage centre's canopy under the fascia: a soffit with four downlights, two dome cameras and a wall fan
    {
      const soffit = new Parts();
      soffit.box(6.6, 0.08, 1.7, 12.9, 2.64, 6.75);
      const sm = propScan(new THREE.MeshStandardMaterial({ color: '#e4e1d8', roughness: 0.7 }), 'paint', { detail: 0.5, dirt: 0.6 });
      const m = soffit.mesh(sm, 'pagoda2026:canopySoffit');
      if (m) root.add(m);
      for (const cs of [10.3, 11.9, 13.5, 15.1]) {
        const [x, z] = W(cs, 6.8);
        addCeilingSpot(kit, { x, y: 2.6, z });
      }
      for (const [cs, ct] of [[9.9, 5.95], [15.9, 5.95]] as [number, number][]) {
        const [x, z] = W(cs, ct);
        addCctv(kit, { x, y: 2.48, z, yaw: yawOf(-0.4, -1), kind: 'dome' });
      }
      const [fx, fz] = W(16.0, 6.25);
      addWallFan(kit, { x: fx, y: 2.25, z: fz, yaw: yawOf(-0.3, -1) });
    }
    // the money changer's sign boxes at the kerb (px 395-430, rows 545-670): a stand of three red boxes and a black
    // standing board with gold characters
    {
      const [x, z] = W(25.5, 4.6);
      addSignStack(root, kit, { x, z, yaw: yawOf(-1, -0.3), n: 3, w: 0.42, h: 0.34, seed: 3 });
      const [vx, vz] = W(25.0, 4.0);
      addSignBox(root, { x: vx, y: 0.62, z: vz, yaw: yawOf(-1, -0.3), w: 0.32, h: 1.0, d: 0.08, bg: '#121212', ink: '#f2c230', text: '找换店' });
    }
    // a hard-shell suitcase by the booth, handle up (px 380-420, rows 670-730)
    {
      const [x, z] = W(13.5, 3.9);
      addSuitcase(kit, { x, z, y: Y0, yaw: yawOf(1, 0.4), colour: '#1d5683', handle: true });
    }
    // the two-step timber deck behind the cup (px 215-430, rows 745-795; its front edge just behind the cup's foot)
    {
      const [x, z] = W(10.05, 3.9);
      addTimberDeck(kit, { x, y: Y0, z, yaw: yawOf(1, 0), w: 1.6, l: 1.7, h: 0.1, seed: 2 });
      const [x2, z2] = W(10.45, 4.0);
      addTimberDeck(kit, { x: x2, y: Y0 + 0.1, z: z2, yaw: yawOf(1, 0), w: 1.4, l: 0.9, h: 0.11, seed: 3 });
    }
    // a pale granite strip laid in the paving along the north side (px 455, rows 790-853) and drain grates
    {
      const strip = new Parts();
      strip.box(70, 0.012, 0.14, 33, Y0 + 0.004, 2.96);
      const gm = propScan(new THREE.MeshStandardMaterial({ color: '#cfccc3', roughness: 0.75 }), 'concrete', { detail: 0.8, dirt: 0.9 });
      const m = strip.mesh(gm, 'pagoda2026:granite', false);
      if (m) root.add(m);
      for (const [gs, gt] of [[8.2, 2.1], [21, 2.1], [36, 2.1], [52, 2.1]] as [number, number][]) {
        const [x, z] = W(gs, gt);
        addDrainGrate(kit, { x, y: Y0, z, yaw: yawOf(1, 0), w: 0.45, l: 1.0 });
      }
    }
    // aerials on the roofs against the sky, weeds rooted in the orange row's cornice and on the gable's coping
    if (!low) {
      for (const [as, at, ay, sd] of [[41.2, -15.5, 15.7, 1], [50, -14.5, 10.4, 2], [61, -13.5, 10.1, 3], [36, 10.5, 11.0, 4], [58, 9.5, 10.4, 5]] as [number, number, number, number][]) {
        const [x, z] = W(as, at);
        addRoofAerial(kit, { x, y: ay, z, yaw: hash(sd) * 6, h: 2.2 + hash(sd * 3) * 1.2, seed: sd });
      }
      addLedgePlants(kit, { a: W(41, -9.45), b: W(72, -9.45), y: 9.75, out: 0.12, seed: 7, n: 5, size: 1.1 });
      addLedgePlants(kit, { a: W(18, 6.5), b: W(40, 6.5), y: 10.6, out: -0.1, seed: 9, n: 3, size: 0.8 });
    }
  }
  {
    // grime over the near paving: spills, gum, worn lanes, relaid patches (judges: 'clean, uniform tiled ground')
    addGroundGrime(root, { a: W(-2, -0.4), b: W(84, -0.4), width: 12.6, y: Y0, seed: 5 });
    // marks on the paving (2026-12-10, golden frame: the photo's ground varies over 20-40 m and has stains under the
    // stalls, relaid concrete patches with crisp joints, channel covers and dirt banked against the brick edge, where
    // ours repeated one even herringbone)
    const marks: GroundMark[] = [];
    const along = yawOf(1, 0), back = yawOf(-1, 0);
    const mk = (s: number, t: number, w: number, l: number, kind: GroundMark['kind'], o: Partial<GroundMark> = {}) => {
      const [x, z] = W(s, t);
      marks.push({ x, z, w, l, yaw: along, kind, ...o });
    };
    // broad clouds, 8-14 m across and 12-30 m long, alternating darker and bleached
    for (let s = -4, k = 0; s < 92; k++) {
      const l = 12 + 18 * hash(k * 5.1 + 1), t = -3.5 + 6.5 * hash(k * 2.7 + 3);
      mk(s + l / 2, t, 8 + 6 * hash(k * 3.9 + 2), l, 'cloud', { pale: k % 3 === 1, a: 0.6 + 0.4 * hash(k * 7.3), yaw: along + (hash(k) - 0.5) * 0.3 });
      s += l * (0.55 + 0.3 * hash(k * 1.3));
    }
    // dirt banked against the brick band on the north side (t 3.4) and the south five-foot way's step
    for (let s = -2; s < 86; s += 6) {
      mk(s + 3, 3.1, 0.7, 6.2, 'kerb', { yaw: back, a: 0.55 + 0.35 * hash(s) });
      if (s > 23) mk(s + 3, PAGODA2026_SOUTH_FRONT_T + 2.6, 0.8, 6.2, 'kerb', { a: 0.6 + 0.3 * hash(s + 9) });
    }
    // food and oil stains: along the terrace's fence and its gaps, at the stall fronts, by the cup, the booth and bins
    const stainAt: [number, number, number][] = [
      [0.5, -1.3, 1.2], [4.2, -1.2, 0.9], [8.6, -1.25, 1.4], [11.1, -1.5, 1.6], [14.5, -1.2, 1.0], [19.7, -1.4, 1.8], [22.4, -1.3, 1.1],
      [8.4, 3.4, 1.0], [13.3, 4.2, 1.2], [16.5, 4.4, 1.6], [24.8, 4.0, 1.1], [29.0, 3.3, 1.3],
      [31, -4.9, 1.4], [35.5, -5.2, 1.2], [41, -5.6, 1.6], [47, -5.3, 1.3], [53, -5.9, 1.5], [60, -5.5, 1.2], [68, -5.6, 1.6],
      [33, 3.0, 1.4], [38.5, 3.1, 1.2], [44, 3.0, 1.5], [49.5, 3.2, 1.1],
      [3.0, 0.8, 0.7], [6.8, -0.2, 0.6], [17.5, 1.1, 0.8], [26, 0.4, 0.9], [37, -0.8, 0.7], [57, 0.6, 0.9],
    ];
    // and the everyday scatter between: drink spills, mop marks, gum fields, 2 to 4 per 10 m of street
    for (let i = 0; i < 34; i++) stainAt.push([-1 + 88 * hash(i * 13.7 + 5), -6 + 10.5 * hash(i * 7.9 + 2), 0.5 + 1.3 * hash(i * 3.1 + 8)]);
    stainAt.forEach(([s, t, r], i) => mk(s, t, r * (0.8 + 0.5 * hash(i * 3.3)), r * (1 + 0.6 * hash(i * 4.4)), 'stain', { yaw: along + hash(i * 9.1) * 3, a: 0.75 + 0.25 * hash(i * 2.2) }));
    // relaid concrete patches with crisp sawn joints, a little off square, mostly down the middle where the services run
    const patches: [number, number, number, number][] = [
      [9.4, 1.4, 1.6, 1.1], [11.2, 0.4, 1.0, 1.9], [12.8, 2.0, 0.9, 0.9], [15.5, -0.6, 1.3, 2.4], [20.5, 1.6, 1.1, 1.4],
      [27, -0.2, 1.6, 2.8], [33.5, 1.0, 0.9, 1.2], [40, -1.0, 1.4, 2.2], [46, 0.6, 1.2, 1.2], [55, -0.4, 1.6, 3.0], [64, 1.2, 1.0, 1.6], [72, -0.8, 1.5, 2.4],
    ];
    patches.forEach(([s, t, w, l], i) => mk(s, t, w, l, 'patch', { yaw: along + (hash(i * 5.7) - 0.5) * 0.06, a: 0.75 + 0.25 * hash(i) }));
    // slotted channel covers just inside the brick band, in 6 m lengths with a gap at each joint box
    for (let s = 24; s < 84; s += 6.2) mk(s + 3, 3.25, 0.28, 5.8, 'drain');
    addGroundMarks(root, marks, Y0);
  }
  // ---- 11. the middle distance, 15-40 m and on (the photo's stalls, awnings, umbrellas and racks crowding both sides past the
  // terrace and the booth, where the street was an open plaza): a stall run along each front, the awnings on the walls
  addStallRun(root, kit, { a: W(39.2, PAGODA2026_SOUTH_FRONT_T + 0.05), b: W(84, PAGODA2026_SOUTH_FRONT_T + 0.05), seed: 3, awningY: 2.7 });
  // (2026-12-10: the north run stood on the front at t 6.4, behind the survey trees and the five-foot way's piers; the
  // photo's stalls stand out on the paving at about t 4.3, either side of the big tree, px 420-560 rows 470-560)
  addStallRun(root, kit, { a: W(39.6, 4.4), b: W(27.8, 4.4), seed: 5, awningY: 2.6 });
  addStallRun(root, kit, { a: W(58, 4.3), b: W(44.6, 4.3), seed: 6, awningY: 2.55 });
  // the glazed kiosks down the middle of the street (photo px 650-910, roofs rows 487-522: t -3.5 at s 30-58, roofs at
  // 2.9 m), fronts to the north, with a rack and a stand out front, and umbrellas between them
  {
    const names = ['CHINESE TEA', 'SOUVENIRS', 'SILK & GIFTS', 'DRIED GOODS', 'HANDICRAFT', 'BAK KWA'];
    const KS: [number, number, number][] = [[31.6, -3.7, 4.6], [37.2, -3.6, 4.2], [43.4, -3.45, 4.6], [49.6, -3.35, 4.2], [56, -3.2, 4.6], [62.2, -3.1, 4.2]];
    KS.forEach(([ks, kt, kw], i) => {
      const [x, z] = W(ks, kt - 1.15);
      addGlazedKiosk(root, kit, { x, z, y: Y0, yaw: yawOf(0, 1), w: kw, d: 2.3, h: 2.85, name: names[i % names.length], seed: 11 + i });
      if (i % 2 === 0) {
        const [ux, uz] = W(ks + kw / 2 + 0.75, kt + 0.2);
        addUmbrella(kit, { x: ux, y: Y0, z: uz, r: 1.05, seed: 70 + i });
      } else {
        const [gx, gz] = W(ks + kw / 2 + 0.7, kt - 0.4);
        addGoodsRack(kit, { x: gx, y: Y0, z: gz, yaw: yawOf(-1, 0.6), w: 0.9, h: 1.55, seed: 90 + i });
      }
    });
  }
  kit.flush(root);

  (window as unknown as { __browseSpots?: typeof browseSpots }).__browseSpots = browseSpots;
  scene.add(root);
  return root;
}

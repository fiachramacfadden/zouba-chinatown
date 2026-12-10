import { CJK_SANS, CJK_SERIF } from './signs/cjk';
import * as THREE from 'three';
import { weatherMaterial } from './shopfrontArt';
import { FACADE_NIGHT, louvreLeafGeometry, plasterize } from './facadeKit';
import { buildPunchedWall, punchedLayout } from './facades/punched';
import { makeRoofTiles } from './shophouses';
import { nightRooms } from './facades/nightGlass';
import { reportShopOpening } from './shopRooms/openings';

// Procedural stand-ins for the low-rise blocks that are not shophouse rows. Up close the Google
// photogrammetry of these is a smeared, melted shell, so they are masked out of the tiles and
// rebuilt here in one of the building types that actually line Chinatown's streets:
//  - modern:  1960s-80s low-rise, ribbon windows under concrete sun-hoods, fins, mosaic pillars
//  - inst:    institutional block, punched grid windows, cornice, parapet, name band
//  - hdb:     HDB / complex podium, shops with signboards below, open access corridors above
//  - market:  market / hawker hall, open column bays under a deep pitched roof
//  - clan:    clan hall / association, shuttered windows, timber doors, clay-tile roof
//  - temple:  temple / church / mosque hall, whitewash, tall openings, clay-tile roof
//  - office:  CBD tower podium / office block: granite-clad piers, dark glazed lobby, silver
//             curtain wall with aluminium fins (Cecil St, Cross St, Maxwell Rd)
//  - screen:  contemporary infill: board-formed grey concrete, dark perforated-metal screens,
//             recessed windows and planter boxes (Liberty House, Club St)
//  - carpark: HDB market + multi-storey car park (Chinatown Complex): open decks behind white
//             curved upstands on red columns, market bays with green steel railings below
//  - panel:   1950s modernist walk-up: white concrete frame, terracotta-salmon textured infill
//             panels beside steel-framed windows (Keong Saik Rd)
//  - ledge:   1960s-70s institutional block: deep coloured ledges over blue-glass ribbon windows
//  - emporium: 1920s Chinatown hotel-turned-emporium (Yue Hwa Building, 70 Eu Tong Sen St): cream
//             render, oxblood bands at every floor and over each window, dark three-light windows,
//             arched five-foot way, deep eaves on red brackets, a rooftop pavilion
//  - theatre: 1928 cinema (The Majestic, 80 Eu Tong Sen St): white walls, green-framed windows, a
//             painted front with a polychrome tile frame, ceramic opera panels and a stepped gable
// Colours are the muted Singapore palette (cream, pale grey, white, the odd washed pastel).

type Ring = [number, number][];
type Style = 'modern' | 'inst' | 'hdb' | 'market' | 'clan' | 'temple' | 'colonial' | 'office' | 'ledge' | 'screen' | 'carpark' | 'panel' | 'emporium' | 'theatre';
type Shutter = 'green' | 'dark' | 'brown';

interface Look {
  style: Style;
  tint?: string;
  shutter?: Shutter;
  /** roof tile colour (Chinese temples: green glaze) */
  roof?: string;
  /** storeys above the ground storey */
  floors?: number;
  /** ledge / sun-hood colour (style 'ledge') */
  ledge?: string;
  /** match the centroid within 0.5 m instead of 3 m (to tell overlapping OSM outlines apart) */
  exact?: boolean;
  /** duplicate outline of a building drawn from another entry: mask its tiles, build nothing */
  skip?: boolean;
  /** midpoint of the street-front edge that gets the painted front (style 'theatre') */
  front?: [number, number];
}

// Per-building looks, matched against Google Street View (scratchpad/sv/ref), keyed by OSM centroid.
const LOOKS: [number, number, Look][] = [
  [-118, -304, { style: 'colonial', tint: '#f2f0ea', shutter: 'dark' }], // Maxwell Chambers Suites
  [-335, 8, { style: 'clan', tint: '#b0553c', roof: '#4f8a6a', floors: 0 }], // Thian Hock Keng: single-storey hall, green glazed roof
  [-366, 215, { style: 'modern', tint: '#dcdcd6' }], // Far East Square
  [28, -117, { style: 'ledge', tint: '#f1efe9', ledge: '#c9a24a' }], // Fairfield Methodist Church: white block, mustard ledges over blue glass
  [-315, -172, { style: 'modern', tint: '#d6d6d2' }], // The Clift
  [229, -323, { style: 'colonial', tint: '#efe2c4', shutter: 'brown' }], // Craig Place
  [250, 64, { style: 'hdb', tint: '#eeece6' }], // Keong Saik community block
  [283, 101, { style: 'inst', tint: '#d9d4cc' }], // Shaw Oriental
  [-150, -238, { style: 'modern', tint: '#eeeeea' }],
  [-174, -134, { style: 'inst', tint: '#ece3cf' }],
  [122, 23, { style: 'hdb', tint: '#ece9e0' }], // Kreta Ayer HDB slab
  [-48, -221, { style: 'colonial', tint: '#f3f1ec', shutter: 'brown' }], // Airview Building
  [346, -231, { style: 'market', tint: '#e8e4da' }], // The Working Capitol
  [-66, 165, { style: 'inst', tint: '#efede8' }],
  [-354, -197, { style: 'modern', tint: '#f1f1ee' }], // Bangkok Bank
  [148, -245, { style: 'colonial', tint: '#d9ddd7', shutter: 'dark' }], // Duxton Reserve
  // Yue Hwa Building (former Nam Tin / Great Southern Hotel), Commons photos of 2025-02-24 and
  // 2026-02-17: five storeys of cream render with oxblood bands, not an HDB block. OSM has it twice;
  // the 25 m copy (a hair off-centre) is skipped so the walls do not fight.
  [111.5, 434.4, { style: 'emporium', exact: true, skip: true }],
  [111.4, 435.7, { style: 'emporium', tint: '#eee3c6', floors: 4, roof: '#5f4a42' }],
  [178, 0, { style: 'inst', tint: '#e4ddcc' }],
  [39, 175, { style: 'colonial', tint: '#f3f1ec', shutter: 'green' }],
  [-167, 106, { style: 'screen', tint: '#a4a39e' }], // Liberty House, 51 Club St
  [149, 143, { style: 'carpark', tint: '#eeeee8' }], // Chinatown Complex: market + car park decks
  // Keong Saik Rd 1950s walk-up block (four footprints, one building): 4 storeys, flat roof
  [321.9, -185.3, { style: 'panel', tint: '#e9e7e1', floors: 3 }],
  [319.4, -175.5, { style: 'panel', tint: '#e9e7e1', floors: 3 }],
  [321.9, -166.3, { style: 'panel', tint: '#e9e7e1', floors: 3 }],
  [326.4, -156.3, { style: 'panel', tint: '#e9e7e1', floors: 3 }],
  [-79, -52, { style: 'colonial', tint: '#f3f2ee', shutter: 'dark' }], // KADA
  [26, -255, { style: 'colonial', tint: '#f3f1ec', shutter: 'green' }], // ST Signature Tanjong Pagar
  // The Majestic (1928 Majestic Theatre), Commons photos of 2025-02-24 and 2025-03-08: white with
  // green-framed windows; its painted front faces Eu Tong Sen St
  [146.2, 412.0, { style: 'theatre', tint: '#f1f0ea', floors: 3, front: [128.25, 397.6] }],
  [318, -279, { style: 'colonial', tint: '#f1efe9', shutter: 'green' }],
  [135, 294, { style: 'modern', tint: '#f0ece6' }], // Lucky Chinatown
  [-138, 276, { style: 'colonial', tint: '#efe6d2', shutter: 'brown' }], // The Southbridge Hotel
  // the cream block that closes Pagoda St's sightline past South Bridge Rd (v04 photo 2026-01-10, px 560-710, rows 310-470:
  // cream walls, window grids in dark green frames, cornice bands; the 40 m OSM outline is the only footprint on that
  // ray whose height puts its eave on row 335 at that range, 284 m)
  [-243, 87.4, { style: 'colonial', tint: '#ece6d6', shutter: 'green', floors: 9 }], // eave solved at 38 m: past the 6-storey cap
  [319, 31, { style: 'temple', tint: '#f1e2d6' }], // Sri Layan Sithi Vinayagar
  [-305, -74, { style: 'temple', tint: '#f3f1ea', roof: '#8f9a92' }], // Masjid Al-Abrar
  [-34, 205, { style: 'inst', tint: '#efe6d2' }], // Sri Mariamman multi-purpose centre
  [201, 36, { style: 'modern', tint: '#e6d6bd' }], // Kreta Ayer People's Theatre
  [-229, -117, { style: 'clan', tint: '#b0553c', roof: '#4f8a6a', floors: 0 }], // Siang Cho Keong
];
function lookFor(c?: [number, number]): Look | null {
  if (!c) return null;
  for (const [x, z, l] of LOOKS) if (Math.hypot(c[0] - x, c[1] - z) < (l.exact ? 0.5 : 3)) return l;
  return null;
}

const BAY = 3.2;
const PARAPET = 0.9;
const CELL = 300;

const PALETTE = {
  neutral: ['#eee6d3', '#f1efe8', '#d9d8d2', '#e4ddcc', '#cfcac0', '#e9e4d8', '#dcd6c8', '#f3ede0'],
  pastel: ['#d6e2d6', '#d3dee6', '#ecd8cf', '#e8dfb9', '#d9d2e2', '#cfe0dc'],
  temple: ['#f4f1ea', '#f1ead8', '#efe2cc'],
};

function ringArea(r: Ring) {
  let a = 0;
  for (let i = 0, j = r.length - 1; i < r.length; j = i++) a += r[j][0] * r[i][1] - r[i][0] * r[j][1];
  return a / 2;
}

function cleanRing(src: Ring): Ring {
  let ring: Ring = src.slice();
  const f = ring[0], l = ring[ring.length - 1];
  if (ring.length > 1 && f[0] === l[0] && f[1] === l[1]) ring = ring.slice(0, -1);
  let changed = true;
  while (changed && ring.length > 3) {
    changed = false;
    for (let i = 0; i < ring.length; i++) {
      const a = ring[(i - 1 + ring.length) % ring.length], b = ring[i], c = ring[(i + 1) % ring.length];
      const abx = b[0] - a[0], abz = b[1] - a[1], bcx = c[0] - b[0], bcz = c[1] - b[1];
      const lab = Math.hypot(abx, abz), lbc = Math.hypot(bcx, bcz);
      const cross = lab > 0 && lbc > 0 ? Math.abs(abx * bcz - abz * bcx) / (lab * lbc) : 0;
      if (lab < 0.25 || (cross < 0.035 && abx * bcx + abz * bcz > 0)) {
        ring.splice(i, 1);
        changed = true;
        break;
      }
    }
  }
  return ring;
}

/** Minimum-area oriented rectangle: centre, unit long axis, half extents (long, short). */
function obb(r: Ring) {
  let best = { area: Infinity, cx: 0, cz: 0, ux: 1, uz: 0, hl: 0, hw: 0 };
  for (let i = 0; i < r.length; i++) {
    const [ax, az] = r[i], [bx, bz] = r[(i + 1) % r.length];
    const len = Math.hypot(bx - ax, bz - az);
    if (len < 0.5) continue;
    const ux = (bx - ax) / len, uz = (bz - az) / len;
    let minU = Infinity, maxU = -Infinity, minV = Infinity, maxV = -Infinity;
    for (const [x, z] of r) {
      const u = x * ux + z * uz, v = -x * uz + z * ux;
      minU = Math.min(minU, u); maxU = Math.max(maxU, u); minV = Math.min(minV, v); maxV = Math.max(maxV, v);
    }
    const area = (maxU - minU) * (maxV - minV);
    if (area < best.area) {
      const cu = (minU + maxU) / 2, cv = (minV + maxV) / 2;
      let hl = (maxU - minU) / 2, hw = (maxV - minV) / 2;
      let lx = ux, lz = uz;
      if (hw > hl) { [hl, hw] = [hw, hl]; lx = -uz; lz = ux; }
      best = { area, cx: cu * ux - cv * uz, cz: cu * uz + cv * ux, ux: lx, uz: lz, hl, hw };
    }
  }
  return best;
}

function hash(n: number) {
  const s = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return s - Math.floor(s);
}

// ---------------------------------------------------------------- facade textures
// Each texture is one bay (3.2 m) x one storey; canvas y runs top-down, v = 0 is the floor line.

const TW = 128, TH = 144;
// Office towers at night: lit floors with ceiling strips, dark floors, some bays with blinds; never the
// whole curtain wall glowing evenly.
const officeNightMats: THREE.MeshStandardMaterial[] = [];
let officeNightLast = -1;
function updOfficeNight() {
  const n = FACADE_NIGHT.value;
  if (n === officeNightLast) return;
  officeNightLast = n;
  for (const m of officeNightMats) m.emissiveIntensity = 0.65 * n;
}
function officeNightTex(): THREE.Texture {
  const B = 8, S = 8, bw = 32, sh = 36;
  const cv = document.createElement('canvas');
  cv.width = B * bw;
  cv.height = S * sh;
  const g = cv.getContext('2d')!;
  g.fillStyle = '#000';
  g.fillRect(0, 0, cv.width, cv.height);
  for (let s = 0; s < S; s++) {
    const floorOn = hash(s * 7.1 + 0.3) < 0.45;
    const k0 = 0.35 + hash(s * 3.3 + 1.7) * 0.45;
    for (let b = 0; b < B; b++) {
      const r = hash(s * 13.7 + b * 1.9 + 0.5);
      if (!(floorOn ? r < 0.85 : r < 0.08)) continue;
      const k = k0 * (0.7 + hash(b * 5.1 + s) * 0.3);
      const x = b * bw + 1, y = s * sh + sh * 0.3;
      g.fillStyle = `rgb(${Math.round(140 * k)},${Math.round(155 * k)},${Math.round(170 * k)})`;
      g.fillRect(x, y, bw - 2, sh * 0.55);
      g.fillStyle = `rgb(${Math.round(240 * k + 15)},${Math.round(244 * k + 15)},${Math.round(250 * k + 15)})`;
      g.fillRect(x, y, bw - 2, 2);
      if (hash(b * 2.3 + s * 9.1) < 0.25) {
        g.fillStyle = 'rgba(0,0,0,0.55)';
        for (let yy = y + 3; yy < y + sh * 0.55; yy += 3) g.fillRect(x, yy, bw - 2, 1);
      }
    }
  }
  const t = new THREE.CanvasTexture(cv);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(1 / B, 1 / S);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function canvasTex(draw: (g: CanvasRenderingContext2D) => void, scale = 2): THREE.Texture {
  const cv = document.createElement('canvas');
  cv.width = TW * scale;
  cv.height = TH * scale;
  const g = cv.getContext('2d')!;
  g.scale(scale, scale);
  g.fillStyle = '#f4f1ea';
  g.fillRect(0, 0, TW, TH);
  draw(g);
  const t = new THREE.CanvasTexture(cv);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}
let glassSeed = 0;
/**
 * A recessed window: frame, a reveal shadowed along the head and one jamb (sun from above-left),
 * sky reflection on the pane, glazing bars, and sometimes a curtain or blind behind the glass,
 * so the openings read as set into the wall instead of flat black rectangles.
 */
const glass = (g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, frame = '#4a4e52') => {
  const r = hash(++glassSeed * 7.31);
  // reveal: dark head and right jamb, lit sill
  g.fillStyle = 'rgba(0,0,0,0.38)';
  g.fillRect(x - 3, y - 4, w + 6, 4);
  g.fillRect(x + w - 1, y - 2, 4, h + 4);
  g.fillStyle = 'rgba(255,255,255,0.35)';
  g.fillRect(x - 4, y + h + 2, w + 8, 3);
  g.fillStyle = frame;
  g.fillRect(x - 2, y - 2, w + 4, h + 4);
  const gr = g.createLinearGradient(x, y, x + w * 0.6, y + h);
  gr.addColorStop(0, '#9fb4bf');
  gr.addColorStop(0.35, '#5f7682');
  gr.addColorStop(0.6, '#3e4e58');
  gr.addColorStop(1, '#2c3840');
  g.fillStyle = gr;
  g.fillRect(x, y, w, h);
  // what is behind the glass: drawn curtains, a blind, or a dim room with a ceiling light
  if (r < 0.3) {
    g.fillStyle = ['rgba(226,220,204,0.75)', 'rgba(200,190,170,0.7)', 'rgba(170,180,186,0.7)'][Math.floor(r * 10) % 3];
    g.fillRect(x + 1, y + 1, w * 0.32, h - 2);
    g.fillRect(x + w * 0.68 - 1, y + 1, w * 0.32, h - 2);
  } else if (r < 0.5) {
    g.fillStyle = 'rgba(214,210,198,0.8)';
    g.fillRect(x + 1, y + 1, w - 2, h * (0.25 + r * 0.6));
    g.fillStyle = 'rgba(0,0,0,0.08)';
    for (let yy = y + 3; yy < y + h * (0.25 + r * 0.6); yy += 3) g.fillRect(x + 1, yy, w - 2, 1);
  } else if (r < 0.62) {
    g.fillStyle = 'rgba(255,244,214,0.35)';
    g.fillRect(x + w * 0.3, y + 3, w * 0.4, 2);
  }
  // sky streak and the shadow of the head inside the pane
  g.fillStyle = 'rgba(235,244,250,0.18)';
  g.beginPath();
  g.moveTo(x, y + h * 0.15);
  g.lineTo(x + w * 0.35, y);
  g.lineTo(x + w * 0.55, y);
  g.lineTo(x, y + h * 0.5);
  g.fill();
  g.fillStyle = 'rgba(0,0,0,0.22)';
  g.fillRect(x, y, w, Math.min(5, h * 0.1));
  // glazing bars: a transom and a centre mullion on larger openings
  g.fillStyle = frame;
  if (h > 40) g.fillRect(x, y + h * 0.3, w, 2);
  if (w > 30) g.fillRect(x + w / 2 - 1, y, 2, h);
};
/** generic trade words (no invented business names): Chinese line + English line */
const signText = (g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, ink: string, label: [string, string]) => {
  g.save();
  // the wall quads run u to the viewer's left, so letters are painted mirrored to read correctly
  g.translate(2 * x + w, 0);
  g.scale(-1, 1);
  g.fillStyle = ink;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  const [cn, en] = label;
  let s = 13;
  g.font = `bold ${s}px ${CJK_SANS}`;
  g.fillText(cn, x + w / 2, y + h * 0.36);
  s = 7;
  g.font = `600 ${s}px "Helvetica Neue",Arial,sans-serif`;
  while (s > 4 && g.measureText(en).width > w - 8) g.font = `600 ${--s}px "Helvetica Neue",Arial,sans-serif`;
  g.fillText(en, x + w / 2, y + h * 0.8);
  g.restore();
};

function makeTextures() {
  const T: Record<string, THREE.Texture> = {};
  // --- upper storeys
  T.modernUpper = canvasTex((g) => {
    g.fillStyle = '#e9e4d8';
    g.fillRect(0, 0, TW, 40); // spandrel under the hood
    glass(g, 0, 48, TW, 58, '#5d6166'); // continuous ribbon window
    g.fillStyle = '#5d6166';
    for (const x of [0, 42, 85]) g.fillRect(x, 48, 3, 58);
    g.fillStyle = 'rgba(210,230,240,0.25)';
    g.fillRect(0, 50, TW, 14);
  });
  T.instUpper = canvasTex((g) => {
    glass(g, 18, 38, 36, 62, '#d8d4ca');
    glass(g, 74, 38, 36, 62, '#d8d4ca');
    g.fillStyle = '#e2ddd0';
    g.fillRect(14, 102, 44, 5);
    g.fillRect(70, 102, 44, 5);
  });
  T.hdbUpper = canvasTex((g) => {
    // open access corridor: shaded back wall with doors / windows, parapet wall in front
    g.fillStyle = '#8d8a84';
    g.fillRect(0, 10, TW, 90);
    g.fillStyle = '#6c6a66';
    g.fillRect(0, 10, TW, 10);
    g.fillStyle = '#a5523a';
    g.fillRect(16, 40, 26, 60); // flat door
    glass(g, 62, 44, 44, 30, '#d9d6cf');
    g.fillStyle = '#f0ede6';
    g.fillRect(0, 100, TW, 44); // parapet
    g.fillStyle = '#d7d3ca';
    g.fillRect(0, 100, TW, 4);
  });
  T.clanUpper = canvasTex((g) => {
    for (const x of [22, 74]) {
      g.fillStyle = '#d8d1c0';
      g.fillRect(x - 4, 30, 40, 72);
      glass(g, x, 34, 32, 64, '#6a4a32');
      g.fillStyle = '#2f5e4c';
      g.fillRect(x - 12, 34, 10, 64); // timber shutters, folded open
      g.fillRect(x + 34, 34, 10, 64);
    }
  });
  T.templeUpper = canvasTex((g) => {
    g.fillStyle = '#e3dccd';
    g.fillRect(0, 0, TW, 12);
    g.fillStyle = '#b54a32';
    for (let x = 4; x < TW; x += 16) g.fillRect(x, 4, 8, 4);
    g.fillStyle = '#ddd5c4';
    g.beginPath();
    g.ellipse(TW / 2, 52, 22, 22, 0, Math.PI, 0);
    g.fill();
    glass(g, TW / 2 - 20, 52, 40, 52, '#7a5a3a');
  });
  T.marketUpper = T.instUpper;
  // office curtain wall, one bay x one storey: aluminium spandrel, tinted double glazing, mullions
  T.officeUpper = canvasTex((g) => {
    const gr = g.createLinearGradient(0, 0, TW * 0.4, TH);
    gr.addColorStop(0, '#8fa3ad');
    gr.addColorStop(0.45, '#56697300');
    gr.addColorStop(0.46, '#566973');
    gr.addColorStop(1, '#34424a');
    g.fillStyle = '#4f626c';
    g.fillRect(0, 0, TW, TH);
    g.fillStyle = gr;
    g.fillRect(0, 0, TW, TH);
    // ceiling-light rows and blinds seen through the glass
    for (let k = 0; k < 2; k++) {
      const x0 = k * 64, r = hash(k * 3.7 + 1.3);
      if (r < 0.45) {
        g.fillStyle = 'rgba(206,204,196,0.55)';
        g.fillRect(x0 + 2, 38, 60, 18 + r * 40);
      }
      g.fillStyle = 'rgba(240,244,236,0.35)';
      g.fillRect(x0 + 6, 40, 52, 2);
    }
    g.fillStyle = 'rgba(225,236,242,0.16)';
    g.beginPath();
    g.moveTo(0, 60);
    g.lineTo(50, 36);
    g.lineTo(78, 36);
    g.lineTo(0, 96);
    g.fill();
    // spandrel panel (floor slab) and its shadow line
    g.fillStyle = '#aeb3b5';
    g.fillRect(0, TH - 30, TW, 30);
    g.fillStyle = '#c9cdce';
    g.fillRect(0, TH - 30, TW, 3);
    g.fillStyle = 'rgba(0,0,0,0.25)';
    g.fillRect(0, TH - 27, TW, 2);
    // mullions and transom
    g.fillStyle = '#8b9194';
    for (const x of [0, 63, TW - 2]) g.fillRect(x, 0, 3, TH);
    g.fillRect(0, 30, TW, 2);
  });
  // double-height office lobby / retail glazing behind the granite piers
  T.officeLobby = canvasTex((g) => {
    g.fillStyle = '#2b3236';
    g.fillRect(0, 0, TW, TH);
    g.fillStyle = 'rgba(255,232,196,0.32)'; // warm lobby lighting
    g.fillRect(4, 40, TW - 8, TH - 40);
    g.fillStyle = 'rgba(255,240,215,0.55)';
    for (let x = 12; x < TW; x += 26) g.fillRect(x, 34, 10, 2); // downlights
    g.fillStyle = 'rgba(30,26,22,0.5)';
    g.fillRect(14, TH - 34, 40, 34); // reception desk / planter silhouettes
    g.fillRect(84, TH - 26, 30, 26);
    const rf = g.createLinearGradient(0, 0, TW, TH);
    rf.addColorStop(0, 'rgba(190,208,218,0.35)');
    rf.addColorStop(0.5, 'rgba(190,208,218,0.04)');
    rf.addColorStop(1, 'rgba(190,208,218,0.18)');
    g.fillStyle = rf;
    g.fillRect(0, 0, TW, TH);
    g.fillStyle = '#4a5054';
    g.fillRect(0, 0, TW, 26); // transom / bulkhead
    g.fillRect(0, 26, TW, 3);
    g.fillRect(TW / 2 - 1, 26, 3, TH - 26);
    g.fillRect(0, 26, 3, TH);
    g.fillRect(TW - 3, 26, 3, TH);
  }, 4);
  // flamed granite cladding: grey-green speckle with panel joints
  T.granite = canvasTex((g) => {
    for (let y = 0; y < TH; y += 2)
      for (let x = 0; x < TW; x += 2) {
        const v = hash(x * 1.37 + y * 9.13);
        g.fillStyle = v < 0.5 ? '#8a8d88' : v < 0.8 ? '#9c9e98' : v < 0.95 ? '#6f736f' : '#c2c3bd';
        g.fillRect(x, y, 2, 2);
      }
    g.fillStyle = 'rgba(40,40,38,0.55)';
    for (let y = 0; y < TH; y += 36) g.fillRect(0, y, TW, 1);
    g.fillRect(0, 0, 1, TH);
    g.fillRect(TW / 2, 0, 1, TH);
  }, 2);
  // perforated dark-metal screen panels; the odd panel hinged open on a recessed window
  T.screenUpper = canvasTex((g) => {
    g.fillStyle = '#3d4246';
    g.fillRect(0, 0, TW, TH);
    for (let y = 2; y < TH; y += 4)
      for (let x = 2 + ((y / 4) % 2) * 2; x < TW; x += 4) {
        g.fillStyle = 'rgba(160,170,172,0.35)';
        g.fillRect(x, y, 1.5, 1.5);
      }
    // panel joints
    g.fillStyle = 'rgba(0,0,0,0.55)';
    for (const x of [0, 42, 85]) g.fillRect(x, 0, 2, TH);
    g.fillRect(0, TH - 3, TW, 3);
    // one open panel: dark recess with a lit window and a planter lip
    g.fillStyle = '#1e2124';
    g.fillRect(44, 16, 40, 96);
    glass(g, 48, 22, 32, 78, '#2a2d30');
    g.fillStyle = '#596256';
    g.fillRect(42, 108, 44, 10);
    g.fillStyle = '#3f6b2e';
    for (let x = 44; x < 86; x += 5) g.fillRect(x, 96 - (x % 3) * 4, 6, 14 + (x % 3) * 4);
  });
  T.screenGround = canvasTex((g) => {
    // board-formed concrete over a recessed glazed frontage
    g.fillStyle = '#a9a8a2';
    g.fillRect(0, 0, TW, TH);
    for (let y = 0; y < 40; y += 6) {
      g.fillStyle = `rgba(0,0,0,${0.04 + hash(y) * 0.06})`;
      g.fillRect(0, y, TW, 6);
    }
    g.fillStyle = '#5b5c58';
    g.fillRect(8, 40, TW - 16, TH - 40);
    glass(g, 12, 46, TW - 24, TH - 46, '#3a3c3a');
    g.fillStyle = 'rgba(255,236,206,0.25)';
    g.fillRect(14, 70, TW - 28, TH - 70);
  }, 4);
  // open car-park deck seen between the upstands: dark soffit, parked cars, lit fluorescent tubes
  T.deckVoid = canvasTex((g) => {
    g.fillStyle = '#2c2e2f';
    g.fillRect(0, 0, TW, TH);
    g.fillStyle = '#4a4c4c';
    g.fillRect(0, 0, TW, 22); // soffit edge beam seen from below
    g.fillStyle = 'rgba(235,240,230,0.7)';
    g.fillRect(20, 30, 30, 3);
    g.fillRect(80, 30, 30, 3);
    for (let k = 0; k < 2; k++) {
      const x = 8 + k * 64, v = hash(k * 9.1 + 3);
      g.fillStyle = v < 0.33 ? '#6c7176' : v < 0.66 ? '#8d2f2a' : '#c9ccc9';
      g.globalAlpha = 0.55;
      g.fillRect(x, 92, 48, 22);
      g.fillRect(x + 8, 80, 32, 14);
      g.globalAlpha = 1;
    }
  });
  // market bays: blue-grey tiled dado, green perforated steel railing, stalls and shutters behind
  T.ctcMarket = canvasTex((g) => {
    g.fillStyle = '#e9e8e2';
    g.fillRect(0, 0, TW, 30); // canopy fascia
    g.fillStyle = '#26292a';
    g.fillRect(0, 30, TW, TH - 30);
    g.fillStyle = '#4f8f6a';
    g.fillRect(6, 34, TW - 12, 44); // green roller shutters of closed stalls
    g.fillStyle = 'rgba(0,0,0,0.25)';
    for (let y = 36; y < 78; y += 3) g.fillRect(6, y, TW - 12, 1);
    // railing
    g.fillStyle = '#55a77a';
    g.fillRect(0, 88, TW, 4);
    for (let y = 94; y < 118; y += 4) for (let x = (y % 8) / 2; x < TW; x += 4) g.fillRect(x, y, 2.4, 2.4);
    g.fillRect(0, 118, TW, 3);
    g.fillRect(0, 88, 5, 34);
    g.fillRect(TW - 5, 88, 5, 34);
    // tiled dado
    g.fillStyle = '#8fa1a8';
    g.fillRect(0, 122, TW, TH - 122);
    g.fillStyle = 'rgba(255,255,255,0.25)';
    for (let x = 0; x < TW; x += 10) g.fillRect(x, 122, 1, TH - 122);
    g.fillRect(0, 132, TW, 1);
  }, 4);
  // 1950s walk-up bay: steel-framed casement window beside and over stippled salmon panels
  T.panelUpper = canvasTex((g) => {
    for (let y = 0; y < TH; y += 2)
      for (let x = 0; x < TW; x += 2) {
        const v = hash(x * 3.7 + y * 11.3);
        g.fillStyle = v < 0.5 ? '#d98d6c' : v < 0.85 ? '#cf7f5f' : '#e7a284';
        g.fillRect(x, y, 2, 2);
      }
    // panel edges in the white frame
    g.fillStyle = 'rgba(0,0,0,0.18)';
    g.fillRect(0, 0, TW, 2);
    g.fillRect(0, 0, 2, TH);
    // window: white surround, dark glazing, black steel glazing bars
    g.fillStyle = '#ecebe6';
    g.fillRect(44, 14, 78, 84);
    glass(g, 48, 18, 70, 74, '#2e3134');
    g.fillStyle = '#1f2224';
    for (const x of [65, 83, 100]) g.fillRect(x, 18, 2, 74);
    g.fillRect(48, 44, 70, 2);
    g.fillStyle = '#f2f1ec';
    g.fillRect(40, 98, 86, 5); // sill
  });
  T.panelGround = canvasTex((g) => {
    g.fillStyle = '#e6e4de';
    g.fillRect(0, 0, TW, 26); // fascia
    g.fillStyle = 'rgba(0,0,0,0.2)';
    g.fillRect(0, 24, TW, 3);
    // shaded five-foot way: dark recess, a lit shop interior through the glazing, timber frames
    g.fillStyle = '#34312d';
    g.fillRect(0, 27, TW, TH - 27);
    g.fillStyle = 'rgba(255,226,186,0.16)';
    g.fillRect(12, 44, TW - 24, TH - 44);
    g.fillStyle = 'rgba(210,222,228,0.12)';
    g.fillRect(12, 44, TW - 24, 20);
    g.fillStyle = '#5a4532';
    g.fillRect(10, 42, TW - 20, 3);
    g.fillRect(10, 42, 3, TH - 42);
    g.fillRect(TW - 13, 42, 3, TH - 42);
    g.fillRect(TW / 2 - 1, 42, 3, TH - 42);
    g.fillStyle = 'rgba(40,30,24,0.45)';
    g.fillRect(18, TH - 30, 30, 30); // tables and chairs inside
    g.fillRect(70, TH - 26, 36, 26);
  }, 4);
  // 1960s ribbon window: blue-tinted glass in slim steel frames under the ledge
  T.ledgeUpper = canvasTex((g) => {
    g.fillStyle = '#ecebe6';
    g.fillRect(0, 0, TW, TH);
    const gr = g.createLinearGradient(0, 30, 40, 120);
    gr.addColorStop(0, '#7f9cb4');
    gr.addColorStop(0.5, '#4d6a86');
    gr.addColorStop(1, '#36506a');
    g.fillStyle = gr;
    g.fillRect(0, 34, TW, 76);
    g.fillStyle = 'rgba(214,224,232,0.2)';
    g.fillRect(0, 36, TW, 10);
    g.fillStyle = 'rgba(220,214,200,0.6)';
    g.fillRect(70, 46, 40, 60); // a blind half down
    g.fillStyle = '#3c4246';
    for (const x of [0, 32, 64, 96, TW - 2]) g.fillRect(x, 34, 2, 76);
    g.fillRect(0, 34, TW, 2);
    g.fillRect(0, 70, TW, 2);
    g.fillRect(0, 108, TW, 2);
    g.fillStyle = 'rgba(0,0,0,0.25)';
    g.fillRect(0, 110, TW, 3);
  });
  // colonial / heritage block: tall timber-louvred windows in moulded surrounds, string course
  const colonial = (shut: string) =>
    canvasTex((g) => {
      g.fillStyle = '#e9e6df';
      g.fillRect(0, 0, TW, 10);
      for (const x of [32, 96]) {
        g.fillStyle = '#d8d3c8';
        g.fillRect(x - 22, 18, 44, 110); // moulded surround
        g.fillStyle = 'rgba(0,0,0,0.35)'; // reveal shadow under the head and down one jamb
        g.fillRect(x - 19, 20, 38, 4);
        g.fillRect(x + 17, 20, 3, 102);
        glass(g, x - 18, 22, 36, 18, '#e4e0d6'); // glazed fanlight over the shutters
        g.fillStyle = shut;
        g.fillRect(x - 18, 42, 36, 80); // pair of louvred shutters
        for (let y = 46; y < 120; y += 4) {
          g.fillStyle = 'rgba(0,0,0,0.28)';
          g.fillRect(x - 16, y, 32, 2);
          g.fillStyle = 'rgba(255,255,255,0.12)';
          g.fillRect(x - 16, y + 2, 32, 1);
        }
        g.fillStyle = 'rgba(0,0,0,0.45)';
        g.fillRect(x - 1, 42, 2, 80);
        g.fillStyle = 'rgba(255,255,255,0.22)';
        g.fillRect(x - 18, 42, 36, 3);
        g.fillRect(x - 18, 42, 2, 80); // leaf stiles
        g.fillRect(x + 16, 42, 2, 80);
        g.fillStyle = '#ece8e0';
        g.fillRect(x - 24, 124, 48, 6); // sill
      }
    });
  T.colGreen = colonial('#3f6b55');
  T.colDark = colonial('#6f7672');
  T.colBrown = colonial('#6e4632');
  T.arcade = canvasTex((g) => {
    // five-foot-way arcade: arched opening over a shaded walkway and glazed shopfront
    g.fillStyle = '#f0ede6';
    g.fillRect(0, 0, TW, TH);
    g.fillStyle = '#77726a';
    g.beginPath();
    g.moveTo(20, TH);
    g.lineTo(20, 56);
    g.ellipse(TW / 2, 56, TW / 2 - 20, 28, 0, Math.PI, 0);
    g.lineTo(TW - 20, TH);
    g.fill();
    glass(g, 34, 70, TW - 68, TH - 70, '#3a3630');
    g.fillStyle = 'rgba(255,236,200,0.3)';
    g.fillRect(30, 80, TW - 60, TH - 80);
    g.fillStyle = '#d9d5cc';
    g.fillRect(0, 0, TW, 8);
  }, 4);
  // --- ground storeys
  const shop = (bg: string, ink: string, awning: string, seed: number, label: [string, string]) =>
    canvasTex((g) => {
      g.fillStyle = '#e8e3d8';
      g.fillRect(0, 0, TW, TH);
      g.fillStyle = bg;
      g.fillRect(6, 10, TW - 12, 26); // signboard
      signText(g, 6, 10, TW - 12, 26, ink, label);
      g.fillStyle = awning;
      g.fillRect(4, 38, TW - 8, 8);
      glass(g, 10, 52, TW - 20, TH - 52, '#3f4347');
      // lit shop interior: shelves
      g.fillStyle = 'rgba(255,236,200,0.35)';
      g.fillRect(12, 70, TW - 24, TH - 70);
      // dim shelving silhouettes and a few muted goods, then a sky reflection across the glass
      for (let r = 0; r < 3; r++) {
        g.fillStyle = 'rgba(40,36,30,0.45)';
        g.fillRect(14, 76 + r * 22, TW - 28, 3);
        for (let c = 0; c < 10; c++) {
          const v = hash(seed * 7 + r * 13 + c);
          if (v < 0.35) continue;
          g.fillStyle = v < 0.6 ? 'rgba(170,120,90,0.55)' : v < 0.85 ? 'rgba(200,190,160,0.5)' : 'rgba(150,60,50,0.5)';
          g.fillRect(16 + c * 10, 64 + r * 22, 7, 11);
        }
      }
      const rf = g.createLinearGradient(10, 52, TW - 10, TH);
      rf.addColorStop(0, 'rgba(220,235,245,0.28)');
      rf.addColorStop(0.5, 'rgba(220,235,245,0.0)');
      rf.addColorStop(1, 'rgba(220,235,245,0.12)');
      g.fillStyle = rf;
      g.fillRect(10, 52, TW - 20, TH - 52);
      g.fillStyle = '#3f4347';
      g.fillRect(TW / 2 - 1, 52, 3, TH - 52);
    }, 4);
  T.shopA = shop('#8e3a30', '#efe2c0', '#6b4a3a', 1, ['找换店', 'MONEY CHANGER']);
  T.shopB = shop('#2f4a63', '#e9edf0', '#56606a', 2, ['诊所', 'CLINIC']);
  T.shopC = shop('#ece4d0', '#7a2a22', '#4f6b58', 3, ['肉干', 'BAK KWA']);
  T.shopD = shop('#1f1f1f', '#d8c48a', '#3a3a3a', 4, ['药行', 'MEDICAL HALL']);
  T.lobby = canvasTex((g) => {
    g.fillStyle = '#d9d5cb';
    g.fillRect(0, 0, TW, 18);
    glass(g, 4, 22, TW - 8, TH - 22, '#7b7f84');
    g.fillStyle = '#7b7f84';
    g.fillRect(TW / 2 - 2, 22, 4, TH - 22);
    g.fillRect(4, 60, TW - 8, 3);
    g.fillStyle = 'rgba(255,240,210,0.35)';
    g.fillRect(8, 64, TW - 16, TH - 64);
  }, 4);
  T.mosaic = canvasTex((g) => {
    // 1970s mosaic-tiled pillar either side of a glazed opening
    for (let y = 0; y < TH; y += 6)
      for (let x = 0; x < TW; x += 6) {
        const v = hash(x * 3.1 + y * 7.7);
        g.fillStyle = v < 0.55 ? '#7f9aa3' : v < 0.85 ? '#97b0b6' : '#c9d3cf';
        g.fillRect(x, y, 5, 5);
      }
    glass(g, 26, 26, TW - 52, TH - 26, '#2f3336');
    g.fillStyle = 'rgba(255,236,200,0.3)';
    g.fillRect(28, 60, TW - 56, TH - 60);
  });
  T.marketBay = canvasTex((g) => {
    // open bay: square column at the bay edges, shaded interior with stall counters
    g.fillStyle = '#3c3a36';
    g.fillRect(0, 0, TW, TH);
    g.fillStyle = '#56524b';
    g.fillRect(0, 0, TW, 16);
    g.fillStyle = '#e8e2d4';
    g.fillRect(0, 0, 12, TH);
    g.fillRect(TW - 12, 0, 12, TH);
    g.fillRect(0, 0, TW, 10);
    g.fillStyle = '#7a6a52';
    g.fillRect(20, 100, TW - 40, 30);
    g.fillStyle = '#c94a3a';
    g.fillRect(24, 44, 30, 12);
    g.fillStyle = '#e8b23a';
    g.fillRect(70, 48, 34, 10);
    g.fillStyle = 'rgba(255,230,190,0.25)';
    g.fillRect(16, 30, TW - 32, 70);
  }, 4);
  T.clanGround = canvasTex((g) => {
    g.fillStyle = '#d5cdbb';
    g.fillRect(0, 0, TW, 16);
    g.fillStyle = '#8c2a20';
    g.fillRect(36, 34, 56, 110); // timber double door
    g.fillStyle = '#6b1f18';
    g.fillRect(63, 34, 2, 110);
    g.fillStyle = '#d9b04a';
    g.fillRect(32, 26, 64, 8); // name board
    g.fillStyle = '#c23a2a';
    g.beginPath();
    g.arc(22, 46, 7, 0, Math.PI * 2);
    g.arc(106, 46, 7, 0, Math.PI * 2);
    g.fill();
  }, 4);
  T.templeGround = canvasTex((g) => {
    g.fillStyle = '#e6dfcf';
    g.fillRect(0, 0, TW, TH);
    g.fillStyle = '#d6cdb9';
    g.beginPath();
    g.ellipse(TW / 2, 56, 30, 30, 0, Math.PI, 0);
    g.fill();
    g.fillStyle = '#5a3f2a';
    g.fillRect(TW / 2 - 28, 56, 56, TH - 56);
    g.fillStyle = '#b54a32';
    g.fillRect(0, TH - 10, TW, 10);
  }, 4);
  // Yue Hwa Building bay: oxblood hood band over a dark three-light window, render sill, faint
  // rain streaks under the sill (the cream comes from the vertex tint)
  T.yhUpper = canvasTex((g) => {
    g.fillStyle = '#8a2e26';
    g.fillRect(14, 18, 100, 8);
    g.fillStyle = 'rgba(0,0,0,0.18)';
    g.fillRect(14, 26, 100, 2);
    for (const x of [22, 51, 80]) glass(g, x, 32, 26, 80, '#2b2e2e');
    g.fillStyle = '#e6dcc6';
    g.fillRect(18, 115, 92, 4);
    g.fillStyle = 'rgba(0,0,0,0.12)';
    g.fillRect(18, 119, 92, 2);
    for (let k = 0; k < 6; k++) {
      const x = 22 + hash(k * 4.3 + 0.7) * 84;
      g.fillStyle = 'rgba(92,82,62,0.06)';
      g.fillRect(x, 121, 2 + hash(k) * 3, 10 + hash(k * 2.1) * 22);
    }
  });
  // The Majestic, side bays: white wall, a green-framed window of 3 x 3 panes
  T.mjUpper = canvasTex((g) => {
    glass(g, 34, 34, 60, 76, '#2e6b57');
    g.fillStyle = '#2e6b57';
    g.fillRect(53, 34, 3, 76);
    g.fillRect(72, 34, 3, 76);
    g.fillRect(34, 58, 60, 3);
    g.fillRect(34, 84, 60, 3);
    g.fillStyle = '#e8e6df';
    g.fillRect(30, 112, 68, 4);
  });
  T.mjFront = majesticFront();
  T.mjGable = majesticGable();
  return T;
}

function bigTex(w: number, h: number, draw: (g: CanvasRenderingContext2D) => void): THREE.Texture {
  const cv = document.createElement('canvas');
  cv.width = w;
  cv.height = h;
  const g = cv.getContext('2d')!;
  draw(g);
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

const MJ_GREEN = '#2e6b57';
/** a run of small glazed tiles (pink, green, ochre, blue) along a strip, as on the Majestic's frame */
function tileStrip(g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, vertical: boolean) {
  const cols = ['#cf7f8c', '#3f8a6b', '#d9b04e', '#5b84ad', '#e9e2cf'];
  const n = Math.max(1, Math.round((vertical ? h : w) / 9));
  for (let i = 0; i < n; i++) {
    g.fillStyle = cols[(i * 3 + Math.floor(hash(i * 1.37) * 2)) % cols.length];
    if (vertical) g.fillRect(x + 2, y + (i * h) / n + 1, w - 4, h / n - 2);
    else g.fillRect(x + (i * w) / n + 1, y + 2, w / n - 2, h - 4);
  }
  g.fillStyle = '#2c5a48';
  if (vertical) { g.fillRect(x, y, 2, h); g.fillRect(x + w - 2, y, 2, h); }
  else { g.fillRect(x, y, w, 2); g.fillRect(x, y + h - 2, w, 2); }
}

// The Majestic's street front (28 m x 17 m, 1024 x 620; Commons photos of 2025-02-24 and 2025-03-08):
// a white field framed by a polychrome tile border, the building's own name in green capitals, a
// central glazed bay with five ceramic Cantonese-opera panels, green-framed windows either side, and
// glazed entrance doors at the foot. Drawn unmirrored: the front quad's u runs right to left.
function majesticFront(): THREE.Texture {
  const W = 1024, H = 620;
  return bigTex(W, H, (g) => {
    g.fillStyle = '#f4f3ee';
    g.fillRect(0, 0, W, H);
    // weathering: soft grey wash down from the parapet, darker at the foot
    for (let k = 0; k < 40; k++) {
      const x = hash(k * 5.1) * W, w = 4 + hash(k * 2.3) * 14;
      g.fillStyle = `rgba(110,108,96,${0.025 + hash(k * 7.7) * 0.03})`;
      g.fillRect(x, 0, w, 40 + hash(k * 3.9) * 160);
    }
    const foot = g.createLinearGradient(0, H - 90, 0, H);
    foot.addColorStop(0, 'rgba(90,88,80,0)');
    foot.addColorStop(1, 'rgba(90,88,80,0.16)');
    g.fillStyle = foot;
    g.fillRect(0, H - 90, W, 90);
    // wings: a set-back line and tall narrow green windows
    g.fillStyle = 'rgba(0,0,0,0.07)';
    g.fillRect(140, 0, 10, H);
    g.fillRect(874, 0, 10, H);
    for (const x of [56, 930]) {
      glass(g, x, 150, 38, 330, MJ_GREEN);
      g.fillStyle = MJ_GREEN;
      for (let y = 150; y < 480; y += 33) g.fillRect(x, y, 38, 3);
      g.fillRect(x + 18, 150, 3, 330);
    }
    // the framed centre: tile border and a tiled band along the top
    tileStrip(g, 150, 0, 18, 520, true);
    tileStrip(g, 856, 0, 18, 520, true);
    tileStrip(g, 150, 0, 724, 22, false);
    tileStrip(g, 168, 22, 688, 12, false);
    // the building's name
    g.fillStyle = MJ_GREEN;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.font = 'bold 50px "Times New Roman", Georgia, serif';
    const name = 'THE MAJESTIC';
    let x = 512 - (name.length * 42) / 2 + 21;
    for (const ch of name) {
      g.font = ch === 'T' || ch === 'M' ? 'bold 56px "Times New Roman", Georgia, serif' : 'bold 44px "Times New Roman", Georgia, serif';
      g.fillText(ch, x, 92);
      x += ch === ' ' ? 26 : 42;
    }
    // central glazed bay: green mullion grid, opera panels across the middle
    const cx0 = 420, cx1 = 604, pw = (cx1 - cx0) / 5;
    for (let i = 0; i < 5; i++) {
      glass(g, cx0 + i * pw + 3, 140, pw - 6, 110, MJ_GREEN);
      glass(g, cx0 + i * pw + 3, 470, pw - 6, 48, MJ_GREEN);
      // ceramic panel: cream ground, a robed figure in a headdress (shapes only), a gold-on-green tablet
      const px = cx0 + i * pw + 4, py = 262, ph = 160;
      g.fillStyle = '#efe2bf';
      g.fillRect(px, py, pw - 8, ph);
      g.fillStyle = '#c49a52';
      g.fillRect(px, py, pw - 8, 3);
      g.fillRect(px, py + ph - 3, pw - 8, 3);
      const robe = ['#a8443a', '#3e6c9a', '#b98a2e', '#5b7f5a', '#8a3f6a'][i];
      const mx = px + (pw - 8) / 2;
      g.fillStyle = robe;
      g.beginPath();
      g.moveTo(mx - 6, py + 46);
      g.lineTo(mx + 6, py + 46);
      g.lineTo(mx + 13, py + ph - 14);
      g.lineTo(mx - 13, py + ph - 14);
      g.fill();
      g.fillStyle = 'rgba(255,255,255,0.25)';
      g.fillRect(mx - 1, py + 50, 2, ph - 66);
      g.fillStyle = '#e3bd96';
      g.beginPath();
      g.ellipse(mx, py + 36, 6, 8, 0, 0, Math.PI * 2);
      g.fill();
      g.fillStyle = '#2a2622';
      g.fillRect(mx - 8, py + 22, 16, 7);
      g.fillStyle = '#d4a93e';
      g.fillRect(mx - 3, py + 16, 6, 6);
      g.fillStyle = '#244a3c';
      g.fillRect(px + 2, py + ph + 10, pw - 12, 28);
      g.fillStyle = '#d4b45a';
      g.fillRect(mx - 4, py + ph + 16, 8, 16);
    }
    g.fillStyle = MJ_GREEN;
    g.fillRect(cx0 - 6, 132, cx1 - cx0 + 12, 6);
    g.fillRect(cx0 - 6, 132, 6, 390);
    g.fillRect(cx1, 132, 6, 390);
    // flanking window groups: a three-light window high, a pair lower down
    for (const gx of [236, 680]) {
      for (let k = 0; k < 3; k++) glass(g, gx + k * 36, 150, 30, 82, MJ_GREEN);
      for (let k = 0; k < 3; k++) glass(g, gx + k * 36, 326, 30, 40, MJ_GREEN);
    }
    // canopy line and the glazed entrance doors
    g.fillStyle = '#d9d7cf';
    g.fillRect(150, 520, 724, 10);
    g.fillStyle = 'rgba(0,0,0,0.25)';
    g.fillRect(150, 530, 724, 6);
    for (let i = 0; i < 8; i++) glass(g, 190 + i * 82, 544, 70, 76, '#33463e');
    g.fillStyle = 'rgba(255,236,200,0.22)';
    g.fillRect(190, 570, 650, 50);
  });
}

/** Stepped gable over the Majestic's front (28 m x 3.6 m): green-glazed body, diamond mosaic, copings. */
const MJ_STEPS: [number, number, number][] = [
  // [x0, x1] as fractions of the front width, top as a fraction of the gable height
  [0.146, 0.854, 0.4],
  [0.22, 0.78, 0.7],
  [0.33, 0.67, 1.0],
];
function majesticGable(): THREE.Texture {
  const W = 1024, H = 132;
  return bigTex(W, H, (g) => {
    g.fillStyle = '#f4f3ee';
    g.fillRect(0, 0, W, H);
    for (const [a, b2, t] of MJ_STEPS) {
      const x0 = a * W, x1 = b2 * W, y0 = (1 - t) * H;
      g.fillStyle = '#5d8a73';
      g.fillRect(x0, y0, x1 - x0, H - y0);
      // diamonds of pink and ochre tile
      for (let y = y0 + 14; y < H - 6; y += 16)
        for (let x = x0 + 10 + ((y / 16) % 2) * 8; x < x1 - 8; x += 16) {
          g.fillStyle = hash(x * 0.37 + y * 1.3) < 0.5 ? '#cf7f8c' : '#d9b04e';
          g.beginPath();
          g.moveTo(x, y - 4);
          g.lineTo(x + 4, y);
          g.lineTo(x, y + 4);
          g.lineTo(x - 4, y);
          g.fill();
        }
      // coping and a tile line under it
      g.fillStyle = '#2c5a48';
      g.fillRect(x0, y0, x1 - x0, 5);
      g.fillStyle = '#e9e2cf';
      g.fillRect(x0, y0 + 5, x1 - x0, 3);
      g.fillStyle = '#2c5a48';
      g.fillRect(x0, y0, 4, H - y0);
      g.fillRect(x1 - 4, y0, 4, H - y0);
    }
    g.fillStyle = 'rgba(70,70,60,0.12)';
    for (let k = 0; k < 30; k++) g.fillRect(hash(k * 3.3) * W, hash(k * 1.9) * H, 3, 12);
  });
}

// ---------------------------------------------------------------- geometry buckets

class Bucket {
  pos: number[] = [];
  nor: number[] = [];
  uv: number[] = [];
  col: number[] = [];
  tri(a: number[], b: number[], c: number[], ua: number[], ub: number[], uc: number[], col: THREE.Color) {
    const e1 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], e2 = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
    let nx = e1[1] * e2[2] - e1[2] * e2[1], ny = e1[2] * e2[0] - e1[0] * e2[2], nz = e1[0] * e2[1] - e1[1] * e2[0];
    const l = Math.hypot(nx, ny, nz) || 1;
    nx /= l; ny /= l; nz /= l;
    this.pos.push(...a, ...b, ...c);
    this.nor.push(nx, ny, nz, nx, ny, nz, nx, ny, nz);
    this.uv.push(...ua, ...ub, ...uc);
    for (let k = 0; k < 3; k++) this.col.push(col.r, col.g, col.b);
  }
  quad(a: number[], b: number[], c: number[], d: number[], ua: number[], ub: number[], uc: number[], ud: number[], col: THREE.Color) {
    this.tri(a, b, c, ua, ub, uc, col);
    this.tri(a, c, d, ua, uc, ud, col);
  }
  /** quad with a colour per corner (a recess darkening toward its back: the contact shadow) */
  quadC(a: number[], b: number[], c: number[], d: number[], ca: THREE.Color, cb: THREE.Color, cc: THREE.Color, cd: THREE.Color) {
    const n0 = this.col.length;
    this.quad(a, b, c, d, [0, 0], [0, 1], [1, 1], [1, 0], ca);
    const cs = [ca, cb, cc, ca, cc, cd];
    for (let k = 0; k < 6; k++) { this.col[n0 + k * 3] = cs[k].r; this.col[n0 + k * 3 + 1] = cs[k].g; this.col[n0 + k * 3 + 2] = cs[k].b; }
  }
  /** axis-free box from a base quad (4 corners at y0) extruded to y1; skips the bottom */
  prism(base: number[][], y0: number, y1: number, col: THREE.Color) {
    const n = base.length;
    for (let i = 0; i < n; i++) {
      const a = base[i], b = base[(i + 1) % n];
      this.quad([a[0], y0, a[1]], [a[0], y1, a[1]], [b[0], y1, b[1]], [b[0], y0, b[1]], [0, 0], [0, 1], [1, 1], [1, 0], col);
    }
    this.tri([base[0][0], y1, base[0][1]], [base[2][0], y1, base[2][1]], [base[1][0], y1, base[1][1]], [0, 0], [1, 1], [1, 0], col);
    this.tri([base[0][0], y1, base[0][1]], [base[3][0], y1, base[3][1]], [base[2][0], y1, base[2][1]], [0, 0], [0, 1], [1, 1], col);
  }
  chunks(): THREE.BufferGeometry[] {
    const by = new Map<string, number[]>();
    for (let t = 0; t < this.pos.length / 9; t++) {
      const x = (this.pos[t * 9] + this.pos[t * 9 + 3] + this.pos[t * 9 + 6]) / 3;
      const z = (this.pos[t * 9 + 2] + this.pos[t * 9 + 5] + this.pos[t * 9 + 8]) / 3;
      const k = `${Math.floor(x / CELL)},${Math.floor(z / CELL)}`;
      if (!by.has(k)) by.set(k, []);
      by.get(k)!.push(t);
    }
    const out: THREE.BufferGeometry[] = [];
    for (const tris of by.values()) {
      const n = tris.length * 3;
      const P = new Float32Array(n * 3), N = new Float32Array(n * 3), U = new Float32Array(n * 2), C = new Float32Array(n * 3);
      tris.forEach((t, i) => {
        for (let k = 0; k < 9; k++) {
          P[i * 9 + k] = this.pos[t * 9 + k];
          N[i * 9 + k] = this.nor[t * 9 + k];
          C[i * 9 + k] = this.col[t * 9 + k];
        }
        for (let k = 0; k < 6; k++) U[i * 6 + k] = this.uv[t * 6 + k];
      });
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(P, 3));
      geo.setAttribute('normal', new THREE.BufferAttribute(N, 3));
      geo.setAttribute('uv', new THREE.BufferAttribute(U, 2));
      geo.setAttribute('color', new THREE.BufferAttribute(C, 3));
      geo.computeBoundingSphere();
      geo.computeBoundingBox();
      out.push(geo);
    }
    return out;
  }
}

// Shop awnings on the Keong Saik walk-up's five-foot way, as on Street View (2024): LouLou's maroon
// canvas, and Kok Sen's charcoal canvases with 國成 in white brush script over the sponsor valance,
// plus Kok Sen's small red vertical board on the first-floor pier. [x0, z0, x1, z1] run along the
// column line (outward normal +x, towards Keong Saik Rd).
const PANEL_AWNINGS: { a: [number, number]; b: [number, number]; bg: string; title: string; sub: string; brush?: boolean }[] = [
  { a: [330.0, -163.5], b: [329.2, -172.6], bg: '#7e1d2e', title: 'LOULOU', sub: 'French Cuisine & Wine Bar' },
  { a: [329.0, -175.2], b: [328.3, -182.6], bg: '#3b3e42', title: '國成', sub: 'MEGA GAS ENTERPRISE PTE LTD   TEL: 6567 4000', brush: true },
  { a: [328.2, -183.2], b: [327.0, -190.6], bg: '#3b3e42', title: '國成', sub: 'MEGA GAS ENTERPRISE PTE LTD', brush: true },
];

function awningTex(bg: string, title: string, sub: string, brush: boolean, valance: boolean): THREE.Texture {
  const c = document.createElement('canvas');
  c.width = 1024;
  c.height = valance ? 96 : 384;
  const g = c.getContext('2d')!;
  g.fillStyle = bg;
  g.fillRect(0, 0, c.width, c.height);
  // canvas weave and sun-fade toward the front edge
  for (let y = 0; y < c.height; y += 3) {
    g.fillStyle = `rgba(255,255,255,${0.02 + (y % 6 === 0 ? 0.02 : 0)})`;
    g.fillRect(0, y, c.width, 1);
  }
  g.fillStyle = '#f3efe6';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  if (valance) {
    g.font = '600 40px Arial, Helvetica, sans-serif';
    if (brush) g.fillText(sub, 512, 50);
  } else if (brush) {
    g.font = `bold 230px ${CJK_SERIF}`;
    g.fillText(title[0], 330, 200);
    g.fillText(title[1], 700, 200);
    g.font = '600 34px Georgia, serif';
    g.fillText('KOK SEN', 515, 205);
  } else {
    g.font = '400 150px "Didot", "Bodoni 72", Georgia, serif';
    g.fillText(title.split('').join(String.fromCharCode(8202)), 512, 170);
    g.font = 'italic 64px "Snell Roundhand", "Brush Script MT", Georgia, serif';
    g.fillText(sub, 512, 300);
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

function panelAwnings(): THREE.Group {
  const grp = new THREE.Group();
  grp.name = 'panel-awnings';
  const Y0 = 4.0, OUT = 1.9, DROP = 1.35, VAL = 0.3;
  for (const aw of PANEL_AWNINGS) {
    const [ax, az] = aw.a, [bx, bz] = aw.b;
    const L = Math.hypot(bx - ax, bz - az);
    const ux = (bx - ax) / L, uz = (bz - az) / L;
    let nx = uz, nz = -ux;
    if (nx < 0) { nx = -nx; nz = -nz; } // outward = towards Keong Saik Rd (+x)
    const p = (t: number, o: number, y: number) => [ax + ux * t + nx * o, y, az + uz * t + nz * o];
    const quad = (q: number[][], tex: THREE.Texture) => {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute([...q[0], ...q[1], ...q[2], ...q[0], ...q[2], ...q[3]], 3));
      g.setAttribute('uv', new THREE.Float32BufferAttribute([0, 1, 1, 1, 1, 0, 0, 1, 1, 0, 0, 0], 2));
      g.computeVertexNormals();
      const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ map: tex, roughness: 0.9, side: THREE.DoubleSide }));
      m.castShadow = true;
      grp.add(m);
    };
    // sloping canvas, read from the street, then the hanging valance
    const slope = awningTex(aw.bg, aw.title, aw.sub, !!aw.brush, false);
    quad([p(0, 0.1, Y0), p(L, 0.1, Y0), p(L, OUT, Y0 - DROP), p(0, OUT, Y0 - DROP)], slope);
    quad([p(0, OUT, Y0 - DROP), p(L, OUT, Y0 - DROP), p(L, OUT, Y0 - DROP - VAL), p(0, OUT, Y0 - DROP - VAL)], awningTex(aw.bg, aw.title, aw.sub, !!aw.brush, true));
  }
  // Kok Sen's red vertical board on the first-floor pier
  {
    const c = document.createElement('canvas');
    c.width = 128;
    c.height = 448;
    const g = c.getContext('2d')!;
    g.fillStyle = '#b3242a';
    g.fillRect(0, 0, 128, 448);
    g.strokeStyle = '#f0e4cf';
    g.lineWidth = 5;
    g.strokeRect(8, 8, 112, 432);
    g.fillStyle = '#f6efe0';
    g.font = `bold 86px ${CJK_SERIF}`;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    ['國', '成', '餐', '室'].forEach((ch, i) => g.fillText(ch, 64, 64 + i * 104));
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    const board = new THREE.Mesh(new THREE.BoxGeometry(0.06, 1.7, 0.5), [
      new THREE.MeshStandardMaterial({ map: t, roughness: 0.6 }),
      new THREE.MeshStandardMaterial({ map: t, roughness: 0.6 }),
      ...Array(4).fill(new THREE.MeshStandardMaterial({ color: '#8a1c20' })),
    ]);
    board.position.set(329.1, 5.6, -175.0);
    grp.add(board);
  }
  return grp;
}

export interface PlainBuildingInput {
  p: Ring;
  h: number;
  s?: string;
  n?: string;
  /** base under a kept tower: flat roof, parapet; `h` is its height */
  podium?: boolean;
  /** facade colour override */
  tint?: string;
  /** force a building type */
  style?: Style;
  /** OSM centroid, used to look up the Street View matched look */
  c?: [number, number];
}

function pickStyle(b: PlainBuildingInput, area: number, seed: number): Style {
  if (b.style) return b.style;
  const n = (b.n || '').toLowerCase();
  if (/temple|keong|kuil|vinayagar|mariamman|church|methodist|masjid|mosque|durgha|cathedral/.test(n)) return 'temple';
  if (/clan|kongsi|guild|association|huay kuan|会馆|公会|hall/.test(n)) return 'clan';
  if (/market|food cent|hawker|complex/.test(n)) return b.podium ? 'hdb' : 'market';
  // CBD towers (OSM 'cbd': offices, banks, hotels, malls) stand on granite-and-glass bases, never on
  // HDB shop podiums; so do the mid-rise office blocks named as centres / towers
  if (b.s === 'cbd') return 'office';
  if (/tower|cent(er|re)|plaza|point/.test(n) && area > 1200) return 'office';
  if (/school|police|station|ministry|office|centre|center|chambers|theatre|capitol|building|house|hotel/.test(n)) return 'inst';
  if (b.podium) return area > 2500 ? 'hdb' : hash(seed + 9) < 0.5 ? 'modern' : 'inst';
  const h = b.h || 12;
  if (h <= 9 && area > 1200) return 'market';
  if (area > 3000) return 'hdb';
  const r = hash(seed + 11);
  return r < 0.45 ? 'modern' : r < 0.8 ? 'inst' : 'clan';
}

function lowTierNow() {
  try {
    const q = new URLSearchParams(location.search);
    const t = q.get('tier') ?? q.get('gfx') ?? (localStorage.getItem('zb.gfx') !== 'auto' ? localStorage.getItem('zb.gfx') : null);
    if (t && t !== 'auto') return t === 'low';
    return (localStorage.getItem('zb.gfx.auto') ?? '').startsWith('low');
  } catch { return false; }
}
/** Shutter leaves of the punched windows: instanced per ground cell, drawn within LEAF_FAR of the camera. */
const LEAF_FAR = 70;
const leafChunks: { m: THREE.InstancedMesh; minX: number; maxX: number; minZ: number; maxZ: number }[] = [];
/** Called by the engine every few frames with the camera position (and the tier's detail scale). */
export function updatePlainBuildingsLod(x: number, z: number, scale = 1) {
  const far = LEAF_FAR * scale;
  for (const c of leafChunks) {
    const dx = Math.max(c.minX - x, 0, x - c.maxX), dz = Math.max(c.minZ - z, 0, z - c.maxZ);
    c.m.visible = dx * dx + dz * dz < far * far;
  }
}

/** Builds the procedural blocks; returns the cleaned rings (for the tile clip mask). */
export function buildPlainBuildings(scene: THREE.Scene, list: PlainBuildingInput[]): Ring[] {
  const buckets = new Map<string, Bucket>();
  const B = (k: string) => {
    if (!buckets.has(k)) buckets.set(k, new Bucket());
    return buckets.get(k)!;
  };
  const rings: Ring[] = [];
  const WHITE = new THREE.Color(1, 1, 1);
  const lowTier = lowTierNow();
  const leaves: { m: THREE.Matrix4; c: THREE.Color; x: number; z: number }[] = [];
  const punchSinks = { wall: B('plaster'), glass: B('punchGlass'), glassLit: B('punchGlassLit'), leaf: (m: THREE.Matrix4, c: THREE.Color, x: number, z: number) => leaves.push({ m, c, x, z }) };
  const SHOPS = ['shopA', 'shopB', 'shopC', 'shopD'];

  for (const b of list) {
    let ring = cleanRing(b.p);
    if (ring.length < 3) continue;
    const signed = ringArea(ring);
    const area = Math.abs(signed);
    if (area < 12) continue;
    if (signed < 0) ring = ring.slice().reverse(); // counter-clockwise: outward normal = (dz, -dx)
    rings.push(ring);
    let cx = 0, cz = 0;
    for (const [x, z] of ring) { cx += x; cz += z; }
    cx /= ring.length; cz /= ring.length;
    const seed = cx * 0.37 + cz * 1.91;
    const look = lookFor(b.c);
    if (look?.skip) continue;
    // (a podium follows a matched look only when it names one of the podium types)
    const style: Style = b.podium && look?.style !== 'carpark' ? pickStyle(b, area, seed) : look?.style ?? pickStyle(b, area, seed);
    const h = b.h || 12;

    // storeys
    const office = style === 'office';
    const deck = style === 'carpark';
    // office podiums: a double-height lobby; a low tower base (under 10 m) is all lobby
    const GH = office ? (h < 10 ? h : 5.0) : deck ? 4.5 : style === 'market' ? 5.2 : style === 'temple' || style === 'theatre' ? 5.0 : style === 'emporium' ? 4.6 : 4.2;
    const FH = office ? 3.9 : deck ? 3.0 : style === 'modern' || style === 'hdb' || style === 'ledge' ? 3.2 : style === 'emporium' ? 3.8 : style === 'theatre' ? 4.0 : 3.6;
    const heritage = style === 'emporium' || style === 'theatre';
    let floors = Math.max(0, Math.round((h - GH) / FH));
    if (style === 'market' || style === 'temple') floors = Math.min(floors, 1);
    if (b.podium) floors = Math.max(0, Math.round((h - GH) / FH));
    floors = Math.min(floors, 6);
    if (!b.podium && look?.floors !== undefined) floors = look.floors;
    const top = GH + floors * FH;

    // colours
    const pal = style === 'temple' ? PALETTE.temple : hash(seed + 2) < 0.22 ? PALETTE.pastel : PALETTE.neutral;
    const tint = new THREE.Color(b.tint ?? (b.podium ? undefined : look?.tint) ?? pal[Math.floor(hash(seed) * pal.length)]);
    const trim = tint.clone().multiplyScalar(0.86);

    // roof form
    const box = obb(ring);
    const rect = area / (4 * box.hl * box.hw);
    const tiled = !b.podium && (style === 'clan' || style === 'temple' || style === 'market');
    const hip = tiled && rect > 0.8 && box.hw <= 22 && box.hl <= 60;
    const skirt = tiled && !hip; // clay-tile eave band around a flat roof, for irregular plans
    const wallTop = hip ? top : top + PARAPET;
    const colKey = { green: 'colGreen', dark: 'colDark', brown: 'colBrown' }[look?.shutter ?? (['green', 'dark', 'brown'] as Shutter[])[Math.floor(hash(seed + 4) * 3)]];
    const upperKey = { modern: 'modernUpper', inst: 'instUpper', hdb: 'hdbUpper', market: 'marketUpper', clan: 'clanUpper', temple: 'templeUpper', colonial: colKey, office: 'officeUpper', ledge: 'ledgeUpper', screen: 'screenUpper', carpark: 'deckVoid', panel: 'panelUpper', emporium: 'yhUpper', theatre: 'mjUpper' }[style];
    const ledgeCol = new THREE.Color(look?.ledge ?? '#c9a24a');
    const alu = new THREE.Color('#b4b9bb');

    // walls
    let bayIndex = 0;
    for (let i = 0; i < ring.length; i++) {
      const [ax, az] = ring[i], [bx, bz] = ring[(i + 1) % ring.length];
      const len = Math.hypot(bx - ax, bz - az);
      if (len < 0.05) continue;
      const dx = (bx - ax) / len, dz = (bz - az) / len;
      const nx = dz, nz = -dx; // outward
      const P = (t: number, y: number, out = 0) => [ax + dx * t + nx * out, y, az + dz * t + nz * out];
      const plain = B('plaster');
      // the Majestic's painted front and stepped gable (u reversed so the name reads left to right)
      if (look?.front && Math.hypot((ax + bx) / 2 - look.front[0], (az + bz) / 2 - look.front[1]) < 2.5) {
        B('mjFront').quad(P(0, 0), P(0, top), P(len, top), P(len, 0), [1, 0], [1, 1], [0, 1], [0, 0], tint);
        plain.quad(P(0, top), P(0, wallTop), P(len, wallTop), P(len, top), [0, 0], [0, 1], [1, 1], [1, 0], tint);
        const GHt = 3.6;
        for (const [f0, f1, ft] of MJ_STEPS) {
          const y1 = top + ft * GHt;
          B('mjGable').quad(P(f0 * len, top, 0.04), P(f0 * len, y1, 0.04), P(f1 * len, y1, 0.04), P(f1 * len, top, 0.04), [1 - f0, 0], [1 - f0, ft], [1 - f1, ft], [1 - f1, 0], WHITE);
          // coping on the step: a thin slab so the steps have depth from below
          const c0 = P(f0 * len, y1, -0.3), c1 = P(f1 * len, y1, -0.3), c2 = P(f1 * len, y1, 0.12), c3 = P(f0 * len, y1, 0.12);
          plain.prism([[c0[0], c0[2]], [c1[0], c1[2]], [c2[0], c2[2]], [c3[0], c3[2]]], y1 - 0.12, y1 + 0.06, new THREE.Color('#2c5a48'));
        }
        // canopy over the entrance doors
        const k0 = P(0.15 * len, 3.0, 0), k1 = P(0.85 * len, 3.0, 0), k2 = P(0.85 * len, 3.0, 1.6), k3 = P(0.15 * len, 3.0, 1.6);
        plain.prism([[k0[0], k0[2]], [k1[0], k1[2]], [k2[0], k2[2]], [k3[0], k3[2]]], 2.82, 3.0, new THREE.Color('#dcdad2'));
        bayIndex += Math.max(1, Math.round(len / BAY));
        continue;
      }
      if (len < 2.0) {
        plain.quad(P(0, 0), P(0, wallTop), P(len, wallTop), P(len, 0), [0, 0], [0, 1], [1, 1], [1, 0], tint);
        continue;
      }
      const bays = Math.max(1, Math.round(len / BAY));
      const bw = len / bays;
      // ground storey, bay by bay
      for (let k = 0; k < bays; k++, bayIndex++) {
        const t0 = k * bw, t1 = (k + 1) * bw;
        let key: string;
        let col = WHITE;
        const r = hash(seed * 3 + bayIndex * 1.7);
        if (style === 'market') key = 'marketBay';
        else if (style === 'clan') key = k === Math.floor(bays / 2) || r < 0.25 ? 'clanGround' : 'clanUpper';
        else if (style === 'temple') key = 'templeGround';
        else if (style === 'colonial') key = 'arcade';
        else if (style === 'inst') key = r < 0.35 ? 'lobby' : r < 0.6 ? SHOPS[Math.floor(hash(seed + bayIndex) * 4)] : 'instUpper';
        else if (style === 'modern') key = r < 0.3 ? 'mosaic' : SHOPS[Math.floor(hash(seed + bayIndex * 2.3) * 4)];
        else if (office) key = 'officeLobby';
        else if (style === 'ledge') key = r < 0.5 ? 'lobby' : 'ledgeUpper';
        else if (style === 'screen') key = 'screenGround';
        else if (deck) key = 'ctcMarket';
        else if (style === 'panel') key = 'panelGround';
        else if (style === 'emporium') key = 'arcade';
        else if (style === 'theatre') key = 'mjUpper';
        else key = SHOPS[Math.floor(hash(seed + bayIndex * 3.1) * 4)];
        if (key === 'clanUpper' || key === 'instUpper' || key === 'templeGround' || key === 'clanGround' || key === 'arcade' || key === 'ledgeUpper' || key === 'mjUpper') col = tint;
        // the walk-up's shopfronts stand back under the upper floors (a five-foot way)
        const rec = style === 'panel' ? -1.8 : 0;
        // A glazed shop bay offers its opening to the shop-room system (src/game/shopRooms): where a real room
        // takes it, only the painted sign band and the piers are drawn and the room shows behind the glass line.
        let room = -1;
        if (key.startsWith('shop') && bw > 1.6) {
          const PIER = 0.22, TOPY = GH * 0.72;
          // left to right as seen from the street runs with the wall's own direction (outward normal = (dz, -dx)),
          // the same order shophouses.ts reports; the other way round the room is built mirrored, out on the street
          const q = (t: number): [number, number] => { const v = P(t, 0, rec); return [v[0], v[2]]; };
          room = reportShopOpening({
            p0: q(t0 + PIER), p1: q(t1 - PIER), u0: q(t0), u1: q(t1), nx, nz, floorY: 0.12, topY: TOPY, kind: 'glass', walkway: rec ? -rec : 0,
            front: 'glass', trade: 'retail', sign: -1, bg: '#e9e6dd', fg: '#2b2b2b', seed: seed * 1.3 + bayIndex * 5.7, ring,
          });
          if (room >= 0) {
            const bk = B(key), v = TOPY / GH, u = PIER / bw;
            bk.quad(P(t0, TOPY, rec), P(t0, GH, rec), P(t1, GH, rec), P(t1, TOPY, rec), [0, v], [0, 1], [1, 1], [1, v], col); // sign band
            bk.quad(P(t0, 0, rec), P(t0, TOPY, rec), P(t0 + PIER, TOPY, rec), P(t0 + PIER, 0, rec), [0, 0], [0, v], [u, v], [u, 0], col);
            bk.quad(P(t1 - PIER, 0, rec), P(t1 - PIER, TOPY, rec), P(t1, TOPY, rec), P(t1, 0, rec), [1 - u, 0], [1 - u, v], [1, v], [1, 0], col);
          }
        }
        if (room < 0) B(key).quad(P(t0, 0, rec), P(t0, GH, rec), P(t1, GH, rec), P(t1, 0, rec), [0, 0], [0, 1], [1, 1], [1, 0], col);
        if (rec) plain.quad(P(t0, GH, rec), P(t0, GH, 0), P(t1, GH, 0), P(t1, GH, rec), [0, 0], [0, 1], [1, 1], [1, 0], tint.clone().multiplyScalar(0.8));
      }
      // upper storeys: real openings for the punched-wall types (facades/punched.ts), the painted tile for the rest
      const shutCol = new THREE.Color({ colGreen: '#3f6b55', colDark: '#6f7672', colBrown: '#6e4632' }[colKey] ?? '#3f6b55');
      if (floors > 0 && punchedLayout(style) && !b.podium)
        buildPunchedWall(punchSinks, { P, len, nx, nz, dx, dz, bays, y0: GH, storey: FH, floors, style, wall: tint, shutter: style === 'clan' ? new THREE.Color('#2f5e4c') : shutCol, frame: style === 'inst' ? new THREE.Color('#d8d4ca') : new THREE.Color('#e9e6df'), seed: seed + i * 7.3, detail: lowTier ? 0 : 1 });
      else if (floors > 0) B(upperKey).quad(P(0, GH), P(0, top), P(len, top), P(len, GH), [0, 0], [0, floors], [bays, floors], [bays, 0], office || style === 'screen' || deck || style === 'panel' ? WHITE : tint);
      if (wallTop > top) (office ? B('granite') : plain).quad(P(0, top), P(0, wallTop), P(len, wallTop), P(len, top), [0, 0], [0, 1], [1, 1], [1, 0], office ? alu : trim);

      // ---- relief
      const slab = (y: number, depth: number, thick: number, col: THREE.Color, t0 = 0, t1 = len) => {
        // projecting horizontal slab along the wall (hood / corridor edge / cornice / canopy)
        const a0 = P(t0, y, 0), a1 = P(t1, y, 0), b0 = P(t0, y, depth), b1 = P(t1, y, depth);
        const lo = (p: number[]) => [p[0], p[1] - thick, p[2]];
        plain.quad(lo(b0), b0, b1, lo(b1), [0, 0], [0, 1], [1, 1], [1, 0], col); // front
        plain.quad(a0, a1, b1, b0, [0, 0], [1, 0], [1, 1], [0, 1], col); // top
        plain.quad(lo(a0), lo(b0), lo(b1), lo(a1), [0, 0], [0, 1], [1, 1], [1, 0], col.clone().multiplyScalar(0.8)); // soffit
      };
      if (style !== 'market' && style !== 'temple' && style !== 'clan' && style !== 'colonial' && !office && style !== 'ledge' && style !== 'screen' && !deck && style !== 'panel' && !heritage) slab(GH, 1.4, 0.18, trim); // shop canopy
      if (office) {
        // granite-clad square piers on the bay lines, standing proud of the lobby glazing
        const gb = B('granite');
        for (let k = 0; k <= bays; k++) {
          const t = Math.min(len - 0.45, Math.max(0.45, k * bw));
          const a = P(t - 0.45, 0, 0), b2 = P(t + 0.45, 0, 0), c2 = P(t + 0.45, 0, 0.55), d2 = P(t - 0.45, 0, 0.55);
          gb.prism([[a[0], a[2]], [b2[0], b2[2]], [c2[0], c2[2]], [d2[0], d2[2]]], 0, GH, WHITE);
        }
        // granite band over the lobby, then aluminium fins up the curtain wall
        slab(GH + 0.02, 0.6, 0.55, new THREE.Color('#9a9c97'));
        if (floors > 0)
          for (let t = 0.6; t < len - 0.3; t += 1.6) {
            const f0 = P(t - 0.05, 0, 0), f1 = P(t + 0.05, 0, 0), f2 = P(t + 0.05, 0, 0.45), f3 = P(t - 0.05, 0, 0.45);
            plain.prism([[f0[0], f0[2]], [f1[0], f1[2]], [f2[0], f2[2]], [f3[0], f3[2]]], GH, top, alu);
          }
        if (floors > 0) slab(top, 0.3, 0.2, alu); // coping
      }
      if (deck) {
        // white curved upstand along each deck edge (two stepped slabs read as a rounded nosing),
        // a thin teal line on its lip, red columns on the bay lines, a deep canopy over the market
        const white = new THREE.Color('#eeeee8');
        slab(GH + 0.25, 2.6, 0.22, white);
        for (let f = 0; f < floors; f++) {
          const y = GH + f * FH;
          slab(y + 1.3, 0.7, 1.15, white);
          slab(y + 1.15, 0.85, 0.85, white.clone().multiplyScalar(0.97));
          slab(y + 1.34, 0.72, 0.05, new THREE.Color('#5f9aa6'));
        }
        const red = new THREE.Color('#b8463a');
        const nc = Math.max(1, Math.round(len / 8));
        for (let k = 0; k <= nc; k++) {
          const t = Math.min(len - 0.35, Math.max(0.35, (k * len) / nc));
          // set back behind the upstands, which run across in front of them
          const a = P(t - 0.3, 0, 0.0), b2 = P(t + 0.3, 0, 0.0), c2 = P(t + 0.3, 0, 0.45), d2 = P(t - 0.3, 0, 0.45);
          plain.prism([[a[0], a[2]], [b2[0], b2[2]], [c2[0], c2[2]], [d2[0], d2[2]]], 0, top, red);
        }
      }
      if (style === 'panel') {
        // white concrete frame: pilasters on the bay lines and a band at every floor
        const fr = new THREE.Color('#d6d5cf'); // weathered grey-white concrete
        for (let k = 0; k <= bays; k++) {
          const t = Math.min(len - 0.18, Math.max(0.18, k * bw));
          const a = P(t - 0.18, 0, 0), b2 = P(t + 0.18, 0, 0), c2 = P(t + 0.18, 0, 0.22), d2 = P(t - 0.18, 0, 0.22);
          plain.prism([[a[0], a[2]], [b2[0], b2[2]], [c2[0], c2[2]], [d2[0], d2[2]]], 0, wallTop, fr);
        }
        for (let f = 0; f <= floors; f++) slab(GH + f * FH + 0.1, 0.26, 0.3, fr);
        slab(GH - 0.2, 1.2, 0.15, fr); // shop canopy
      }
      if (style === 'screen') {
        // planter boxes jutting from a few bays, with shrubs spilling over
        const pl = B('plaster');
        for (let k = 0; k < bays; k++)
          for (let f = 0; f < floors; f++) {
            if (hash(seed * 2.7 + k * 5.1 + f * 3.3 + i) > 0.3) continue;
            const t = (k + 0.5) * bw, y = GH + f * FH + 0.3;
            const a = P(t - 0.9, 0, 0), b2 = P(t + 0.9, 0, 0), c2 = P(t + 0.9, 0, 0.55), d2 = P(t - 0.9, 0, 0.55);
            pl.prism([[a[0], a[2]], [b2[0], b2[2]], [c2[0], c2[2]], [d2[0], d2[2]]], y, y + 0.5, new THREE.Color('#4a4f52'));
            const e0 = P(t - 0.8, 0, 0.05), e1 = P(t + 0.8, 0, 0.05), e2 = P(t + 0.8, 0, 0.5), e3 = P(t - 0.8, 0, 0.5);
            pl.prism([[e0[0], e0[2]], [e1[0], e1[2]], [e2[0], e2[2]], [e3[0], e3[2]]], y + 0.5, y + 0.85, new THREE.Color('#3f6a2c'));
          }
      }
      if (style === 'ledge') {
        // continuous projecting ledges at every floor and over the ground storey
        for (let f = 0; f <= floors; f++) slab(GH + f * FH + 0.02, 0.9, 0.22, ledgeCol);
        slab(wallTop, 0.25, 0.25, trim);
      }
      if (style === 'colonial') {
        for (let f = 0; f <= floors; f++) slab(GH + f * FH, 0.25, 0.22, trim); // string courses + cornice
      }
      if (style === 'modern') {
        for (let f = 0; f < floors; f++) slab(GH + f * FH + FH * 0.72, 0.7, 0.12, trim); // sun-hoods
        if (len > 6)
          for (let k = 0; k <= bays; k += 2) {
            // vertical fins through the upper storeys
            const t = Math.min(len - 0.1, Math.max(0.1, k * bw));
            const f0 = P(t - 0.08, 0, 0), f1 = P(t + 0.08, 0, 0), f2 = P(t + 0.08, 0, 0.6), f3 = P(t - 0.08, 0, 0.6);
            if (floors > 0) plain.prism([[f0[0], f0[2]], [f1[0], f1[2]], [f2[0], f2[2]], [f3[0], f3[2]]], GH, top, trim);
          }
      }
      if (style === 'emporium') {
        // oxblood bands: a deep one over the arcade, a thin one at every floor; deep eaves on red brackets
        const red = new THREE.Color('#8a2e26');
        slab(GH + 0.15, 0.4, 0.5, red);
        for (let f = 1; f < floors; f++) slab(GH + f * FH + 0.02, 0.16, 0.24, red);
        slab(wallTop, 1.1, 0.3, tint);
        for (let k = 0; k <= bays; k++) {
          const t = Math.min(len - 0.12, Math.max(0.12, k * bw));
          const a = P(t - 0.11, 0, 0), b2 = P(t + 0.11, 0, 0), c2 = P(t + 0.11, 0, 0.95), d2 = P(t - 0.11, 0, 0.95);
          plain.prism([[a[0], a[2]], [b2[0], b2[2]], [c2[0], c2[2]], [d2[0], d2[2]]], wallTop - 1.0, wallTop - 0.3, red);
        }
      }
      if (style === 'theatre') slab(wallTop, 0.25, 0.25, trim);
      if (style === 'hdb') for (let f = 1; f <= floors; f++) slab(GH + f * FH - FH + 0.05, 0.25, 0.25, trim);
      // street clutter on the upper storeys: thin string courses, AC condensers on brackets, downpipes
      if (style !== 'market' && style !== 'temple' && !office && style !== 'screen' && !deck && style !== 'panel' && !heritage && floors > 0) {
        if (style !== 'colonial' && style !== 'hdb' && style !== 'ledge') for (let f = 1; f < floors; f++) slab(GH + f * FH + 0.04, 0.07, 0.08, trim.clone().multiplyScalar(1.06));
        const props = B('plaster');
        for (let k = 0; k < bays; k++)
          for (let f = 0; f < floors; f++) {
            if (hash(seed * 5.3 + k * 2.1 + f * 7.9 + i * 3.3) > (style === 'hdb' || style === 'modern' ? 0.22 : 0.1)) continue;
            const t = k * bw + bw * (hash(seed + k + f) < 0.5 ? 0.18 : 0.82);
            const y = GH + f * FH + 0.35;
            const c = P(t, y, 0.3);
            const ux = dx * 0.41, uz = dz * 0.41, ox = nx * 0.17, oz = nz * 0.17;
            const base = [[c[0] - ux - ox, c[2] - uz - oz], [c[0] + ux - ox, c[2] + uz - oz], [c[0] + ux + ox, c[2] + uz + oz], [c[0] - ux + ox, c[2] - uz + oz]];
            props.prism(base, y, y + 0.56, new THREE.Color('#d9dbd8'));
            // fan grille
            const g0 = P(t - 0.2, y + 0.08, 0.475), g1 = P(t + 0.16, y + 0.48, 0.475);
            props.quad([g0[0], g0[1], g0[2]], [g0[0], g1[1], g0[2]], [g1[0], g1[1], g1[2]], [g1[0], g0[1], g1[2]], [0, 0], [0, 1], [1, 1], [1, 0], new THREE.Color('#4e5357'));
            // bracket
            const bc = P(t, y - 0.04, 0.3);
            props.prism([[bc[0] - ux - ox, bc[2] - uz - oz], [bc[0] + ux - ox, bc[2] + uz - oz], [bc[0] + ux + ox, bc[2] + uz + oz], [bc[0] - ux + ox, bc[2] - uz + oz]], y - 0.05, y, new THREE.Color('#7c8083'));
          }
        if (len > 8 && hash(seed + i * 1.7) < 0.6) {
          const d0 = P(0.35, 0, 0.06);
          props.prism([[d0[0] - 0.05, d0[2] - 0.05], [d0[0] + 0.05, d0[2] - 0.05], [d0[0] + 0.05, d0[2] + 0.05], [d0[0] - 0.05, d0[2] + 0.05]], 0, wallTop, new THREE.Color('#6a6e6b'));
        }
      }
      if (!office && (style === 'inst' || b.podium)) slab(top, 0.35, 0.3, trim);
      if (style === 'market' && hip) {
        // free-standing columns along the open sides, under the eaves
        for (let k = 0; k <= bays; k++) {
          const t = Math.min(len - 0.3, Math.max(0.3, k * bw));
          const c = P(t, 0, 0.9);
          plain.prism([[c[0] - 0.2, c[2] - 0.2], [c[0] + 0.2, c[2] - 0.2], [c[0] + 0.2, c[2] + 0.2], [c[0] - 0.2, c[2] + 0.2]], 0, top, trim);
        }
      }
    }

    // ---- roofs
    const roofCol = look?.roof
      ? new THREE.Color(look.roof)
      : style === 'market'
      ? new THREE.Color('#9c9a94')
      : style === 'temple'
        ? new THREE.Color().setHSL(0.03, 0.45, 0.6)
        : new THREE.Color().setHSL(0.04, 0.35, 0.55 + hash(seed + 3) * 0.12);
    const uvOf = (p: number[]) => [p[0] / 3.4, p[2] / 3.4 + p[1] / 3.4];
    const up = (a: number[], b2: number[], c: number[]) => {
      const e1 = [b2[0] - a[0], b2[2] - a[2]], e2 = [c[0] - a[0], c[2] - a[2]];
      return e1[1] * e2[0] - e1[0] * e2[1] > 0;
    };
    const tile = B('roofTile');
    const addTri = (a: number[], b2: number[], c: number[]) =>
      up(a, b2, c) ? tile.tri(a, b2, c, uvOf(a), uvOf(b2), uvOf(c), roofCol) : tile.tri(c, b2, a, uvOf(c), uvOf(b2), uvOf(a), roofCol);
    const addQuad = (a: number[], b2: number[], c: number[], d: number[]) => {
      addTri(a, b2, c);
      addTri(a, c, d);
    };
    if (hip) {
      const ux = box.ux, uz = box.uz, vx = -uz, vz = ux;
      const eave = style === 'market' ? 1.6 : 0.8;
      const L = box.hl + eave, Wd = box.hw + eave;
      const rise = Math.min(Wd * (style === 'market' ? 0.4 : 0.62), style === 'temple' ? 7 : 5.5);
      const ridge = L - Wd;
      const Q = (u: number, v: number, y: number) => [box.cx + ux * u + vx * v, y, box.cz + uz * u + vz * v];
      const y0 = top - 0.3;
      const c0 = Q(-L, -Wd, y0), c1 = Q(L, -Wd, y0), c2 = Q(L, Wd, y0), c3 = Q(-L, Wd, y0);
      const r0 = Q(-ridge, 0, y0 + rise), r1 = Q(ridge, 0, y0 + rise);
      addQuad(c0, c1, r1, r0);
      addQuad(c2, c3, r0, r1);
      addTri(c1, c2, r1);
      addTri(c3, c0, r0);
      B('roofFlat').quad(c0, c3, c2, c1, [0, 0], [0, 1], [1, 1], [1, 0], new THREE.Color('#d8d2c4'));
      if (style === 'clan' || style === 'temple') {
        // ridge with upswept ends
        const k0 = Q(-ridge - 0.6, 0, y0 + rise + 0.25), k1 = Q(ridge + 0.6, 0, y0 + rise + 0.25);
        const e0 = Q(-ridge - 1.4, 0, y0 + rise + 1.0), e1 = Q(ridge + 1.4, 0, y0 + rise + 1.0);
        const dark = new THREE.Color('#7a3326');
        const rw = 0.22;
        const strip = (p: number[], q: number[]) => {
          const o = [vx * rw, 0, vz * rw];
          tile.quad([p[0] - o[0], p[1], p[2] - o[2]], [p[0] + o[0], p[1], p[2] + o[2]], [q[0] + o[0], q[1], q[2] + o[2]], [q[0] - o[0], q[1], q[2] - o[2]], [0, 0], [0, 1], [1, 1], [1, 0], dark);
          tile.quad([q[0] - o[0], q[1], q[2] - o[2]], [q[0] + o[0], q[1], q[2] + o[2]], [p[0] + o[0], p[1], p[2] + o[2]], [p[0] - o[0], p[1], p[2] - o[2]], [0, 0], [0, 1], [1, 1], [1, 0], dark);
        };
        strip(k0, k1);
        strip(e0, k0);
        strip(k1, e1);
      }
    } else {
      const contour = ring.map(([x, z]) => new THREE.Vector2(x, z));
      const tris = THREE.ShapeUtils.triangulateShape(contour, []);
      const flatCol = new THREE.Color('#a29f98').multiplyScalar(0.9 + hash(seed + 5) * 0.15);
      for (const [i0, i1, i2] of tris) {
        const a = [ring[i0][0], top, ring[i0][1]], b2 = [ring[i1][0], top, ring[i1][1]], c = [ring[i2][0], top, ring[i2][1]];
        if (up(a, b2, c)) B('roofFlat').tri(a, b2, c, [0, 0], [1, 0], [0, 1], flatCol);
        else B('roofFlat').tri(c, b2, a, [0, 0], [1, 0], [0, 1], flatCol);
      }
      if (skirt) {
        // clay-tile eave band sloping up from the wall head to just behind the parapet line
        for (let i = 0; i < ring.length; i++) {
          const [ax, az] = ring[i], [bx, bz] = ring[(i + 1) % ring.length];
          const len = Math.hypot(bx - ax, bz - az);
          if (len < 0.3) continue;
          const nx = (bz - az) / len, nz = -(bx - ax) / len;
          const o = 0.9, inw = 1.6;
          const a0 = [ax + nx * o, top - 0.2, az + nz * o], b0 = [bx + nx * o, top - 0.2, bz + nz * o];
          const a1 = [ax - nx * inw, top + 1.5, az - nz * inw], b1 = [bx - nx * inw, top + 1.5, bz - nz * inw];
          tile.quad(a0, b0, b1, a1, uvOf(a0), uvOf(b0), uvOf(b1), uvOf(a1), roofCol);
        }
      } else {
        // roof clutter on flat roofs: water tank / lift motor room
        if (area > 150 && hash(seed + 7) < 0.8 && style !== 'emporium') {
          const s = Math.min(3.2, Math.sqrt(area) * 0.15);
          const tx = cx + (hash(seed + 8) - 0.5) * box.hw * 0.6, tz = cz + (hash(seed + 9) - 0.5) * box.hw * 0.6;
          B('plaster').prism([[tx - s, tz - s], [tx - s, tz + s], [tx + s, tz + s], [tx + s, tz - s]].reverse(), top, top + 2.4, trim);
        }
      }
    }
    if (style === 'emporium') {
      // rooftop pavilion: one storey of the same bays under a low hipped roof with deep eaves
      const ux = box.ux, uz = box.uz, vx = -uz, vz = ux;
      const Q = (u: number, v: number, y: number) => [box.cx + ux * u + vx * v, y, box.cz + uz * u + vz * v];
      const hu = Math.min(4.8, box.hl * 0.4), hv = Math.min(3.4, box.hw * 0.4), ph = 3.6;
      const cs = [Q(-hu, -hv, top), Q(hu, -hv, top), Q(hu, hv, top), Q(-hu, hv, top)];
      // walls counter-clockwise seen from above, like the ring
      const ccw = ringArea(cs.map((q) => [q[0], q[2]] as [number, number])) > 0 ? cs : cs.slice().reverse();
      for (let k = 0; k < 4; k++) {
        const a = ccw[k], c = ccw[(k + 1) % 4];
        const n = Math.max(1, Math.round(Math.hypot(c[0] - a[0], c[2] - a[2]) / BAY));
        B('yhUpper').quad(a, [a[0], top + ph, a[2]], [c[0], top + ph, c[2]], c, [0, 0], [0, ph / FH], [n, ph / FH], [n, 0], tint);
      }
      const e = 1.0, y0 = top + ph, rise = 1.5;
      const r0 = Q(-(hu - hv), 0, y0 + rise), r1 = Q(hu - hv, 0, y0 + rise);
      const c0 = Q(-hu - e, -hv - e, y0), c1 = Q(hu + e, -hv - e, y0), c2 = Q(hu + e, hv + e, y0), c3 = Q(-hu - e, hv + e, y0);
      addQuad(c0, c1, r1, r0);
      addQuad(c2, c3, r0, r1);
      addTri(c1, c2, r1);
      addTri(c3, c0, r0);
    }
  }

  const group = new THREE.Group();
  group.name = 'plain-buildings';
  const T = makeTextures();
  const std = (o: THREE.MeshStandardMaterialParameters) => new THREE.MeshStandardMaterial({ roughness: 0.85, metalness: 0, side: THREE.DoubleSide, ...o });
  const mats = new Map<string, THREE.Material>();
  const matFor = (k: string): THREE.Material => {
    if (mats.has(k)) return mats.get(k)!;
    let m: THREE.Material;
    const FH_OF: Record<string, [number, number]> = { modernUpper: [4.2, 3.2], hdbUpper: [4.2, 3.2], ledgeUpper: [4.2, 3.2], instUpper: [4.2, 3.6], screenUpper: [4.2, 3.6], panelUpper: [4.2, 3.6] };
    if (k === 'plaster') m = plasterize(std({ vertexColors: true }), { floor0: 4.2, storey: 3.4 });
    else if (k === 'punchGlass' || k === 'punchGlassLit') {
      // window glass at the back of the recess: dark, smooth, reflecting the sky; a lit room's glass glows after dark
      const gm = std({ vertexColors: true, roughness: 0.06, metalness: 0.15, envMapIntensity: 1.2, side: THREE.FrontSide });
      if (k === 'punchGlassLit') {
        gm.emissive = new THREE.Color('#ffd9a0');
        gm.onBeforeCompile = (sh) => {
          sh.uniforms.fkNight = FACADE_NIGHT;
          sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform float fkNight;').replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance *= fkNight * 0.9;');
        };
        gm.customProgramCacheKey = () => 'punch-glass-lit';
      }
      m = gm;
    }
    else if (k === 'roofTile') m = weatherMaterial(std({ map: makeRoofTiles(), vertexColors: true, roughness: 0.75 }), { grime: 0, streaks: 0, blotch: 1.6 });
    else if (k === 'roofFlat') m = std({ vertexColors: true });
    else if (k === 'officeUpper') {
      // night: an 8 x 8 bay emissive tile (its own uv repeat) so floors and bays light differently
      const om = std({ map: T[k], emissiveMap: officeNightTex(), emissive: new THREE.Color('#ffffff'), emissiveIntensity: 0, roughness: 0.25, metalness: 0.35 });
      officeNightMats.push(om);
      m = om;
    } else if (k === 'officeLobby')
      m = std({ map: T[k], emissiveMap: T[k], emissive: new THREE.Color('#ffffff'), emissiveIntensity: 0.22, roughness: 0.3, metalness: 0.1 });
    else if (k === 'granite') m = std({ map: T[k], vertexColors: true, roughness: 0.6 });
    else if (k.startsWith('shop') || k === 'lobby' || k === 'mosaic' || k === 'marketBay')
      m = weatherMaterial(std({ map: T[k], vertexColors: true, emissiveMap: T[k], emissive: new THREE.Color('#ffffff'), emissiveIntensity: k === 'mosaic' ? 0.05 : 0.18 }), { grime: 0.4, streaks: 0 });
    else {
      m = plasterize(std({ map: T[k], vertexColors: true }), { detail: 0.7, floor0: 4.2, storey: 3.4 });
      if (FH_OF[k]) m = nightRooms(m as THREE.MeshStandardMaterial, { ground: FH_OF[k][0], storey: FH_OF[k][1] });
    }
    // Closed blocks drawn two-sided: the sun's depth is taken from the faces turned away from it, so a lit wall
    // never shadows itself at zero depth (the speckled acne on every generated block)
    m.shadowSide = THREE.BackSide;
    mats.set(k, m);
    return m;
  };
  for (const [k, bk] of buckets) {
    for (const geo of bk.chunks()) {
      const m = new THREE.Mesh(geo, matFor(k));
      m.name = 'plain-' + k;
      if (k === 'officeUpper') m.onBeforeRender = updOfficeNight;
      m.castShadow = !k.startsWith('shop');
      m.receiveShadow = true;
      m.matrixAutoUpdate = false;
      m.updateMatrix();
      group.add(m);
    }
  }
  if (leaves.length) {
    // the punched windows' louvred leaves (facades/punched.ts): one instanced mesh per 96 m ground cell
    const geo = louvreLeafGeometry(16);
    const mat = new THREE.MeshStandardMaterial({ roughness: 0.72, metalness: 0, side: THREE.DoubleSide });
    const cells = new Map<number, typeof leaves>();
    for (const l of leaves) { const ck = Math.floor(l.x / 96) * 4096 + Math.floor(l.z / 96); let a = cells.get(ck); if (!a) cells.set(ck, (a = [])); a.push(l); }
    for (const lst of cells.values()) {
      const im = new THREE.InstancedMesh(geo, mat, lst.length);
      let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
      lst.forEach((l, i) => { im.setMatrixAt(i, l.m); im.setColorAt(i, l.c); minX = Math.min(minX, l.x); maxX = Math.max(maxX, l.x); minZ = Math.min(minZ, l.z); maxZ = Math.max(maxZ, l.z); });
      im.instanceMatrix.needsUpdate = true;
      if (im.instanceColor) im.instanceColor.needsUpdate = true;
      im.computeBoundingSphere();
      im.name = 'plain-shutter-leaves';
      im.castShadow = false;
      im.receiveShadow = true;
      im.matrixAutoUpdate = false;
      group.add(im);
      leafChunks.push({ m: im, minX, maxX, minZ, maxZ });
    }
  }
  if (list.some((b) => lookFor(b.c)?.style === 'panel')) group.add(panelAwnings());
  scene.add(group);
  return rings;
}

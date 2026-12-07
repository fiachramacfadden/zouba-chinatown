// SG Bus cabin, modelled to be walked round (the player can ride inside): grey speckled vinyl floor
// with yellow step nosings, light linings, ceiling light strips, purple moquette seats with red
// reserved seats at the front, yellow grab poles with red STOP buttons, ceiling rails, the driver's
// cab with its partition, SimplyGo card readers at the front door and the exit, the orange LED route
// display over the windscreen, a next-stop screen (Chinese and English) and, on double-deckers, the
// staircase up to the top deck. Shared geometry per bus type; the next-stop screen is one canvas per bus.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { BUS_DIMS, CORNER, FLOOR, LAYOUT, busPlan, domeDeform, type BusType } from './busSpec';

function prep(g: THREE.BufferGeometry, color: string, keepUv = false) {
  const out = g.index ? g.toNonIndexed() : g;
  for (const k of Object.keys(out.attributes)) if (k !== 'position' && k !== 'normal' && !(keepUv && k === 'uv')) out.deleteAttribute(k);
  const c = new THREE.Color(color);
  const n = out.getAttribute('position').count;
  const arr = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) arr.set([c.r, c.g, c.b], i * 3);
  out.setAttribute('color', new THREE.BufferAttribute(arr, 3));
  return out;
}
const box = (w: number, h: number, d: number, x: number, y: number, z: number, color: string) => prep(new THREE.BoxGeometry(w, h, d).translate(x, y, z), color);
const cyl = (r: number, h: number, x: number, y: number, z: number, color: string, seg = 8) => prep(new THREE.CylinderGeometry(r, r, h, seg).translate(x, y, z), color);

const POLE = '#e8b10f';
const LINING = '#cfd2d0';
const CEIL = '#e6e8e5';
const FLOOR_C = '#5b5f62';
const SEAT_PURPLE = '#5a3474';
const SEAT_RED = '#a3232b';
const FRAME = '#a7adb2';
const DARK = '#1b1d20';

const shellGeos = new Map<BusType, THREE.BufferGeometry>();
const seatGeos = new Map<BusType, THREE.BufferGeometry>();
const glowGeos = new Map<BusType, THREE.BufferGeometry>();
let shellMat: THREE.MeshStandardMaterial | null = null;
let seatMat: THREE.MeshStandardMaterial | null = null;
let glowMat: THREE.MeshBasicMaterial | null = null;
let floorTex: THREE.Texture | null = null;

/** Speckled grey vinyl floor, tiling. */
function vinyl() {
  if (floorTex) return floorTex;
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, 256, 256);
  let s = 7;
  const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < 4200; i++) {
    const v = 150 + rnd() * 105;
    ctx.fillStyle = `rgb(${v},${v},${v})`;
    ctx.fillRect(rnd() * 256, rnd() * 256, 1 + rnd() * 2, 1 + rnd() * 2);
  }
  floorTex = new THREE.CanvasTexture(c);
  floorTex.wrapS = floorTex.wrapT = THREE.RepeatWrapping;
  floorTex.colorSpace = THREE.SRGBColorSpace;
  return floorTex;
}

/** Bus moquette: a small woven pattern (multiplied by the seat colour). */
let moquetteTex: THREE.Texture | null = null;
function moquette() {
  if (moquetteTex) return moquetteTex;
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#d8d8d8';
  ctx.fillRect(0, 0, 128, 128);
  for (let y = 0; y < 128; y += 2) {
    ctx.fillStyle = y % 4 ? 'rgba(255,255,255,0.18)' : 'rgba(0,0,0,0.1)';
    ctx.fillRect(0, y, 128, 1);
  }
  // little diagonal flecks and dots, as on SG bus fabric
  ctx.fillStyle = 'rgba(255,255,255,0.55)';
  for (let i = 0; i < 64; i++) {
    const x = (i * 37) % 128, y = (i * 53) % 128;
    ctx.fillRect(x, y, 3, 1);
    ctx.fillRect(x + 1, y + 1, 3, 1);
  }
  ctx.fillStyle = 'rgba(40,40,40,0.35)';
  for (let i = 0; i < 90; i++) ctx.fillRect((i * 71) % 128, (i * 29) % 128, 1, 1);
  moquetteTex = new THREE.CanvasTexture(c);
  moquetteTex.wrapS = moquetteTex.wrapT = THREE.RepeatWrapping;
  moquetteTex.colorSpace = THREE.SRGBColorSpace;
  moquetteTex.repeat.set(3, 3);
  return moquetteTex;
}

/** The fixed cabin: floor, walls, ceiling, poles, cab, stairs, readers, buttons (one vertex-coloured mesh). */
function shellGeometry(type: BusType) {
  let g = shellGeos.get(type);
  if (g) return g;
  const { L, W } = BUS_DIMS[type];
  const lay = LAYOUT[type];
  const plan = busPlan(type);
  const parts: THREE.BufferGeometry[] = [];
  const iw = W - 0.08;
  const zf = L / 2;
  const wallX = (sx: number, y0: number, y1: number, z0: number, z1: number, col = LINING) =>
    parts.push(prep(new THREE.PlaneGeometry(z1 - z0, y1 - y0).rotateY((-sx * Math.PI) / 2).translate(sx * (W / 2 - 0.04), (y0 + y1) / 2, (z0 + z1) / 2), col));
  const st = plan.stairs;
  lay.decks.forEach((deck, di) => {
    const { floor, ceil } = deck;
    // floor (deck 1 and deck 0's ceiling have the stairwell cut out)
    const strip = (x0: number, x1: number, z0: number, z1: number, y: number, up: boolean, col: string) => {
      const p = new THREE.PlaneGeometry(x1 - x0, z1 - z0).rotateX(up ? -Math.PI / 2 : Math.PI / 2);
      parts.push(prep(p.translate((x0 + x1) / 2, y, (z0 + z1) / 2), col));
    };
    const zA = -L / 2 + 0.22, zB = zf - 0.22;
    const holes = st ? [[st.x0 - 0.04, st.x1 + 0.04, st.zTop - 0.05, st.zBottom + 0.05]] : [];
    const plane = (y: number, up: boolean, col: string, cut: boolean) => {
      if (!cut || !holes.length) return strip(-iw / 2, iw / 2, zA, zB, y, up, col);
      const [hx0, hx1, hz0, hz1] = holes[0];
      strip(-iw / 2, iw / 2, zA, hz0, y, up, col);
      strip(-iw / 2, iw / 2, hz1, zB, y, up, col);
      strip(-iw / 2, hx0, hz0, hz1, y, up, col);
      strip(hx1, iw / 2, hz0, hz1, y, up, col);
    };
    if (di === 0) {
      // the floor is drawn by its own vinyl-textured mesh (vinylFloor), not here
    } else plane(floor + 0.004, true, FLOOR_C, true);
    plane(ceil - 0.004, false, CEIL, di === 0);
    for (const sx of [-1, 1]) {
      const band = lay.bands[di];
      wallX(sx, floor, band[0], -L / 2 + CORNER, zf - CORNER);
      if (ceil > band[1]) wallX(sx, band[1], ceil, -L / 2 + CORNER, zf - CORNER);
      // ceiling grab rails on drop brackets
      const rl = L - 2.6;
      parts.push(prep(new THREE.CylinderGeometry(0.017, 0.017, rl, 8).rotateX(Math.PI / 2).translate(sx * 0.36, ceil - 0.2, -0.5), POLE));
      for (let z = -0.5 - rl / 2 + 0.3; z < -0.5 + rl / 2; z += 1.6) parts.push(cyl(0.012, 0.2, sx * 0.36, ceil - 0.1, z, FRAME, 6));
      // air-con ducts along the ceiling edges with grilles
      parts.push(box(0.36, 0.1, L - 1.2, sx * (W / 2 - 0.26), ceil - 0.06, -0.3, '#d9dcda'));
      parts.push(box(0.02, 0.05, L - 1.3, sx * (W / 2 - 0.45), ceil - 0.08, -0.3, '#9ea3a6'));
    }
    // rear wall
    parts.push(prep(new THREE.PlaneGeometry(iw, ceil - floor).translate(0, (floor + ceil) / 2, -L / 2 + 0.2), LINING));
    // seat-row poles (floor to ceiling), stop buttons on the bell poles
    for (const p of plan.poles) {
      if (p.deck !== di) continue;
      parts.push(cyl(0.019, ceil - floor, p.x, (floor + ceil) / 2, p.z, POLE, 10));
      if (p.bell) {
        // red STOP push: a small red pod with a white face, at hand height
        const sx = Math.sign(p.x) || 1;
        parts.push(prep(new RoundedBoxGeometry(0.06, 0.1, 0.05, 2, 0.015).translate(p.x - sx * 0.03, floor + 1.28, p.z), '#c4161c'));
        parts.push(box(0.004, 0.05, 0.03, p.x - sx * 0.061, floor + 1.29, p.z, '#f4f4f4'));
      }
    }
  });
  // wheel-arch housings inside (the raised seats stand on them)
  for (const [z0, z1] of plan.benches.length ? archBoxes(type) : []) {
    for (const sx of [-1, 1]) parts.push(box(0.9, 0.42, z1 - z0, sx * (W / 2 - 0.5), FLOOR + 0.21, (z0 + z1) / 2, '#6a6e72'));
  }
  // step nosings at the doors: yellow edges on the threshold
  for (const d of plan.doors) {
    parts.push(box(0.08, 0.02, d.z1 - d.z0 - 0.1, W / 2 - 0.09, FLOOR + 0.006, (d.z0 + d.z1) / 2, '#f2c40f'));
    parts.push(box(0.3, FLOOR - 0.36, d.z1 - d.z0 - 0.08, W / 2 - 0.2, (FLOOR + 0.36) / 2, (d.z0 + d.z1) / 2, '#4a4e52'));
  }
  // driver's cab: dashboard, binnacle, wheel, seat, partition with its glass, ticket shelf
  const f = FLOOR;
  const dashTop = lay.screens[0][0] - 0.04;
  parts.push(box(W - 0.3, dashTop - f, 0.42, 0, (dashTop + f) / 2, zf - 0.26, '#17191b'));
  parts.push(box(0.7, 0.16, 0.36, -0.55, dashTop + 0.05, zf - 0.42, '#202326'));
  parts.push(box(0.36, 0.1, 0.02, -0.55, dashTop + 0.12, zf - 0.61, '#0d2235'));
  parts.push(prep(new THREE.TorusGeometry(0.24, 0.022, 8, 24).rotateX(-1.05).translate(-0.5, f + 0.92, zf - 0.72), '#111214'));
  parts.push(prep(new THREE.CylinderGeometry(0.04, 0.05, 0.5, 8).rotateX(-1.05 + Math.PI / 2).translate(-0.5, f + 0.78, zf - 0.55), '#111214'));
  parts.push(prep(new RoundedBoxGeometry(0.52, 0.12, 0.5, 2, 0.04).translate(-0.5, f + 0.48, zf - 1.3), '#22262b'));
  parts.push(prep(new RoundedBoxGeometry(0.5, 0.78, 0.12, 2, 0.04).rotateX(-0.15).translate(-0.5, f + 0.92, zf - 1.57), '#22262b'));
  parts.push(box(0.12, 0.45, 0.12, -0.5, f + 0.22, zf - 1.3, '#3a3d40'));
  // partition: lower panel and a framed glass screen (the glass itself is see-through: frame only)
  parts.push(box(0.04, 0.9, 1.0, -0.12, f + 0.45, zf - 1.5, '#6d737a'));
  parts.push(box(0.04, 0.04, 1.0, -0.12, f + 1.7, zf - 1.5, '#2b2f33'));
  parts.push(box(0.04, 0.84, 0.04, -0.12, f + 1.28, zf - 1.98, '#2b2f33'));
  parts.push(box(1.0, 0.9, 0.04, -W / 2 + 0.62, f + 0.45, zf - 2.0, '#6d737a'));
  // SimplyGo card readers: grey body, lit screen (glow mesh), mounted on a short post
  for (const [x, y, z] of plan.readers) {
    parts.push(prep(new RoundedBoxGeometry(0.2, 0.3, 0.12, 2, 0.02).translate(x, y, z), '#3a4047'));
    parts.push(cyl(0.025, y - 0.15 - f, x, (y - 0.15 + f) / 2, z, FRAME, 8));
  }
  // staircase: treads with yellow nosings, risers, stringer wall, handrail
  if (st) {
    const f0 = lay.decks[0].floor, f1 = lay.decks[1].floor;
    const n = st.steps;
    const run = (st.zBottom - st.zTop) / (n + 1);
    for (let k = 1; k <= n; k++) {
      const y = f0 + ((f1 - f0) * k) / n;
      const z = st.zBottom - run * (k + 0.5);
      parts.push(box(st.x1 - st.x0, 0.04, run, (st.x0 + st.x1) / 2, y - 0.02, z, '#53575b'));
      parts.push(box(st.x1 - st.x0, 0.025, 0.04, (st.x0 + st.x1) / 2, y - 0.012, z + run / 2 - 0.02, '#f2c40f'));
      parts.push(box(st.x1 - st.x0, (f1 - f0) / n, 0.02, (st.x0 + st.x1) / 2, y - (f1 - f0) / n / 2, z + run / 2, '#45494d'));
    }
    // stringer wall on the aisle side, up to the upper deck floor
    const zm = (st.zBottom + st.zTop) / 2, zl = st.zBottom - st.zTop;
    parts.push(box(0.05, f1 - f0 + 0.95, zl - 0.5, st.x1 + 0.09, (f0 + f1 + 0.95) / 2 - 0.2, zm - 0.25, LINING));
    // handrails
    const rail = new THREE.CatmullRomCurve3([new THREE.Vector3(st.x1 + 0.04, f0 + 0.95, st.zBottom), new THREE.Vector3(st.x1 + 0.04, f1 + 0.95, st.zTop)]);
    parts.push(prep(new THREE.TubeGeometry(rail, 8, 0.02, 8), POLE));
    const rail2 = new THREE.CatmullRomCurve3([new THREE.Vector3(st.x0 + 0.03, f0 + 0.95, st.zBottom - 0.3), new THREE.Vector3(st.x0 + 0.03, f1 + 0.95, st.zTop)]);
    parts.push(prep(new THREE.TubeGeometry(rail2, 8, 0.02, 8), POLE));
    // balustrade round the stairwell on the top deck
    parts.push(box(0.04, 0.95, zl, st.x1 + 0.08, f1 + 0.47, zm, '#c8ccca'));
    parts.push(prep(new THREE.CylinderGeometry(0.02, 0.02, zl, 8).rotateX(Math.PI / 2).translate(st.x1 + 0.08, f1 + 1.0, zm), POLE));
    // upper front: dashboard ledge under the panoramic window, a rail across
    const uf = lay.decks[1].floor;
    parts.push(box(W - 0.4, 0.5, 0.14, 0, uf + 0.25, zf - 0.16, '#17191b'));
    parts.push(prep(new THREE.CylinderGeometry(0.02, 0.02, W - 0.2, 8).rotateZ(Math.PI / 2).translate(0, uf + 0.95, zf - 0.32), POLE));
  }
  // LED display housing over the windscreen (the lit face is the display mesh)
  parts.push(box(1.3, 0.24, 0.08, 0.1, lay.decks[0].ceil - 0.17, zf - 0.38, '#111'));
  // next-stop screen housing hanging from the ceiling behind the cab
  parts.push(box(0.74, 0.28, 0.06, 0.25, lay.decks[0].ceil - 0.25, zf - 2.25, '#16181a'));
  parts.push(cyl(0.012, 0.1, 0.25, lay.decks[0].ceil - 0.06, zf - 2.25, FRAME, 6));
  g = mergeGeometries(parts)!;
  domeDeform(g, type);
  shellGeos.set(type, g);
  return g;
}

function archBoxes(type: BusType): [number, number][] {
  const plan = busPlan(type);
  const out: [number, number][] = [];
  for (const b of plan.benches) if (b.plinth && b.deck === 0 && b.w < 1.5) out.push([b.z - 0.35, b.z + 0.35]);
  return out;
}

/** The low floor in grey speckled vinyl (textured, so it does not read as flat paint). */
let floorGeos = new Map<BusType, THREE.BufferGeometry>();
let floorMat: THREE.MeshStandardMaterial | null = null;
function vinylFloor(type: BusType) {
  let g = floorGeos.get(type);
  if (!g) {
    const { L, W } = BUS_DIMS[type];
    g = new THREE.PlaneGeometry(W - 0.08, L - 0.44).rotateX(-Math.PI / 2).translate(0, FLOOR + 0.004, 0);
    const uv = g.getAttribute('uv') as THREE.BufferAttribute;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * (W / 1.2), uv.getY(i) * (L / 1.2));
    floorGeos.set(type, g);
  }
  floorMat ??= new THREE.MeshStandardMaterial({ color: '#7d8185', map: vinyl(), roughness: 0.62, metalness: 0.02 });
  return { g, m: floorMat };
}

/** Seats: moquette cushions and backs with grey frames and top grab handles. */
function seatGeometry(type: BusType) {
  let g = seatGeos.get(type);
  if (g) return g;
  const plan = busPlan(type);
  const parts: THREE.BufferGeometry[] = [];
  for (const b of plan.benches) {
    const col = b.prio ? SEAT_RED : SEAT_PURPLE;
    const y = b.fy;
    parts.push(prep(new RoundedBoxGeometry(b.w, 0.1, 0.44, 2, 0.035).translate(b.cx, y + 0.43, b.z), col, true));
    parts.push(prep(new RoundedBoxGeometry(b.w, 0.62, 0.08, 2, 0.03).rotateX(-0.12).translate(b.cx, y + 0.78, b.z - 0.23), col, true));
  }
  g = mergeGeometries(parts)!;
  seatGeos.set(type, g);
  return g;
}

function seatFrames(type: BusType) {
  const plan = busPlan(type);
  const parts: THREE.BufferGeometry[] = [];
  for (const b of plan.benches) {
    const y = b.fy;
    // grab handle along the seat back top, shell back
    parts.push(box(b.w, 0.045, 0.045, b.cx, y + 1.11, b.z - 0.27, FRAME));
    parts.push(prep(new RoundedBoxGeometry(b.w + 0.02, 0.6, 0.03, 2, 0.012).rotateX(-0.12).translate(b.cx, y + 0.78, b.z - 0.28), '#55595e'));
    if (!b.plinth) parts.push(box(0.07, 0.38, 0.07, b.cx, y + 0.19, b.z, FRAME));
  }
  return parts;
}

/** Light strips, card reader screens: unlit, always bright. */
function glowGeometry(type: BusType) {
  let g = glowGeos.get(type);
  if (g) return g;
  const { L, W } = BUS_DIMS[type];
  const lay = LAYOUT[type];
  const plan = busPlan(type);
  const parts: THREE.BufferGeometry[] = [];
  lay.decks.forEach((deck) => {
    for (const sx of [-1, 1]) parts.push(box(0.1, 0.012, L - 1.6, sx * (W / 2 - 0.47), deck.ceil - 0.115, -0.3, '#f6f6ee'));
  });
  for (const [x, y, z] of plan.readers) {
    // screen facing the person tapping (towards +x / the door side, or the front door for the cab one)
    parts.push(box(0.012, 0.12, 0.09, x + 0.105, y + 0.06, z, '#3fa8e0'));
    parts.push(box(0.012, 0.05, 0.09, x + 0.105, y - 0.06, z, '#f2f2f2'));
  }
  g = mergeGeometries(parts)!;
  glowGeos.set(type, g);
  return g;
}

/** Orange LED route display (inside, over the windscreen) and the next-stop screen, per bus. */
export interface BusScreens {
  setNextStop(en: string, zh: string, stopping: boolean): void;
}

function ledTexture(no: string, dest: string) {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 96;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#080604';
  ctx.fillRect(0, 0, 512, 96);
  ctx.fillStyle = '#ffa21a';
  ctx.shadowColor = '#ff8a00';
  ctx.shadowBlur = 8;
  ctx.font = "900 62px 'Arial Narrow', Arial, sans-serif";
  ctx.textBaseline = 'middle';
  ctx.fillText(no, 14, 50);
  ctx.font = "700 34px 'Arial Narrow', Arial, sans-serif";
  ctx.fillText(dest, 150, 50, 350);
  // LED dot mask
  ctx.shadowBlur = 0;
  ctx.fillStyle = 'rgba(0,0,0,0.45)';
  for (let y = 0; y < 96; y += 4) ctx.fillRect(0, y, 512, 1);
  for (let x = 0; x < 512; x += 4) ctx.fillRect(x, 0, 1, 96);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/** Build the cabin into a bus group. Returns the per-bus screens. */
export function addBusInterior(group: THREE.Group, type: BusType, route: { no: string; dest: string }): BusScreens {
  const { L } = BUS_DIMS[type];
  const lay = LAYOUT[type];
  // the cabin is lit by its own light strips: a soft fill so it never sits in the roof's shadow
  shellMat ??= new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.78, metalness: 0.04, emissive: '#ffffff', emissiveIntensity: 0.22 });
  seatMat ??= new THREE.MeshStandardMaterial({ vertexColors: true, map: moquette(), roughness: 0.95, metalness: 0, emissive: '#ffffff', emissiveIntensity: 0.12 });
  for (const m of [shellMat, seatMat] as THREE.MeshStandardMaterial[]) {
    if (m.userData.fill) continue;
    m.userData.fill = true;
    // the fill takes each part's own colour (dark trim stays dark)
    m.onBeforeCompile = (sh) => {
      sh.fragmentShader = sh.fragmentShader.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n  totalEmissiveRadiance *= vColor.rgb * 2.2;');
    };
  }
  glowMat ??= new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false });
  // everything inside goes in one group, so the whole cabin can be dropped with distance (bus/busRide.ts)
  const inner = new THREE.Group();
  inner.name = 'busInterior';
  group.add(inner);
  const add = (geo: THREE.BufferGeometry, mat: THREE.Material, name: string) => {
    const m = new THREE.Mesh(geo, mat);
    m.name = name;
    // the roof's own shadow over the cabin is noise at this range (soft-shadow dither): the cabin is lit by
    // its strips instead; only the floor takes the sun patches through the windows
    m.receiveShadow = name === 'busFloor';
    m.castShadow = false;
    inner.add(m);
    return m;
  };
  let shell = shellGeos.get(type);
  if (!shell) {
    shell = shellGeometry(type);
    // frames merged in once
    const merged = mergeGeometries([shell, ...seatFrames(type)])!;
    shellGeos.set(type, merged);
    shell = merged;
  }
  add(shell, shellMat, 'busCabin');
  const fl = vinylFloor(type);
  add(fl.g, fl.m, 'busFloor');
  add(seatGeometry(type), seatMat, 'busSeats');
  add(glowGeometry(type), glowMat, 'busLights');
  // route LED over the windscreen, facing the passengers
  const led = new THREE.Mesh(new THREE.PlaneGeometry(1.22, 0.2), new THREE.MeshBasicMaterial({ map: ledTexture(route.no, route.dest), toneMapped: false }));
  led.position.set(0.1, lay.decks[0].ceil - 0.17, L / 2 - 0.43);
  led.rotation.y = Math.PI;
  inner.add(led);
  // next-stop screen
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 192;
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const scr = new THREE.Mesh(new THREE.PlaneGeometry(0.68, 0.24), new THREE.MeshBasicMaterial({ map: tex, toneMapped: false }));
  scr.position.set(0.25, lay.decks[0].ceil - 0.25, L / 2 - 2.285);
  scr.rotation.y = Math.PI;
  scr.name = 'busNextStop';
  inner.add(scr);
  let last = '';
  const screens: BusScreens = {
    setNextStop(en, zh, stopping) {
      const key = `${en}|${zh}|${stopping}`;
      if (key === last) return;
      last = key;
      const ctx = c.getContext('2d')!;
      ctx.fillStyle = '#0a0f1a';
      ctx.fillRect(0, 0, 512, 192);
      ctx.fillStyle = stopping ? '#c4161c' : '#1d5fa8';
      ctx.fillRect(0, 0, 512, 50);
      ctx.fillStyle = '#fff';
      ctx.font = "700 30px 'PingFang SC', 'Noto Sans SC', Arial, sans-serif";
      ctx.textBaseline = 'middle';
      ctx.fillText(stopping ? '下一站停车 · Bus stopping' : '下一站 · Next stop', 16, 26);
      ctx.font = "800 46px 'PingFang SC', 'Noto Sans SC', sans-serif";
      ctx.fillText(zh, 16, 92, 480);
      ctx.font = "600 34px Arial, sans-serif";
      ctx.fillStyle = '#ffd54a';
      ctx.fillText(en, 16, 150, 480);
      tex.needsUpdate = true;
    },
  };
  screens.setNextStop('Maxwell Stn Exit 2', '麦士威地铁站', false);
  return screens;
}

// ---------------------------------------------------------------- doors

/**
 * Kerb-side doors: two glazed leaves per door on outward-sliding plug mechanisms. They push out from
 * the body, then glide apart along it and park beside the opening.
 */
export interface BusDoors {
  /** 0..1 per door (0 = front). */
  set(door: number, k: number): void;
  get(door: number): number;
}

let leafFrameMat: THREE.MeshStandardMaterial | null = null;
let leafGlassMat: THREE.MeshPhysicalMaterial | null = null;
export function addBusDoors(group: THREE.Group, type: BusType): BusDoors {
  const { L, W } = BUS_DIMS[type];
  const lay = LAYOUT[type];
  leafFrameMat ??= new THREE.MeshStandardMaterial({ color: '#141618', roughness: 0.5, metalness: 0.3 });
  leafGlassMat ??= new THREE.MeshPhysicalMaterial({ color: '#2a3842', roughness: 0.04, transparent: true, opacity: 0.4, depthWrite: false, side: THREE.DoubleSide });
  const y0 = 0.38, y1 = lay.doorTop - 0.02;
  const leaves: { g: THREE.Group; dir: number; w: number }[][] = [];
  lay.doors.forEach(([d0, d1]) => {
    const z0 = L / 2 - d1, z1 = L / 2 - d0;
    const w = (z1 - z0) / 2;
    const pair: { g: THREE.Group; dir: number; w: number }[] = [];
    for (const dir of [1, -1]) {
      const g = new THREE.Group();
      const frame = new THREE.Mesh(leafFrameGeometry(w, y1 - y0), leafFrameMat!);
      const glass = new THREE.Mesh(new THREE.PlaneGeometry(w - 0.14, y1 - y0 - 0.5).rotateY(Math.PI / 2).translate(0, 0.08, 0), leafGlassMat!);
      glass.renderOrder = 1;
      frame.castShadow = true;
      g.add(frame, glass);
      // closed: flush with the skin, each leaf on its half of the opening
      g.position.set(W / 2 + 0.012, (y0 + y1) / 2, (z0 + z1) / 2 + (dir * w) / 2);
      g.userData.home = g.position.clone();
      group.add(g);
      pair.push({ g, dir, w });
    }
    leaves.push(pair);
  });
  const state = lay.doors.map(() => 0);
  return {
    set(door, k) {
      state[door] = k;
      for (const l of leaves[door]) {
        const h = l.g.userData.home as THREE.Vector3;
        const out = Math.min(1, k / 0.3);
        const slide = Math.max(0, (k - 0.25) / 0.75);
        const e = slide * slide * (3 - 2 * slide);
        l.g.position.set(h.x + 0.1 * out, h.y, h.z + l.dir * l.w * 0.98 * e);
      }
    },
    get(door) {
      return state[door];
    },
  };
}

const leafGeos = new Map<string, THREE.BufferGeometry>();
/** A leaf frame in the x = 0 plane: rails round a glazed panel, a lower kick panel, a vertical grab bar. */
function leafFrameGeometry(w: number, h: number) {
  const key = `${w.toFixed(3)}|${h.toFixed(3)}`;
  let g = leafGeos.get(key);
  if (g) return g;
  const t = 0.04;
  const parts = [
    new THREE.BoxGeometry(t, 0.07, w).translate(0, h / 2 - 0.035, 0),
    new THREE.BoxGeometry(t, 0.42, w).translate(0, -h / 2 + 0.21, 0),
    new THREE.BoxGeometry(t, h, 0.07).translate(0, 0, w / 2 - 0.035),
    new THREE.BoxGeometry(t, h, 0.07).translate(0, 0, -w / 2 + 0.035),
    new THREE.BoxGeometry(0.035, 0.05, w).translate(0, -h / 2 + 0.47, 0),
    new THREE.CylinderGeometry(0.014, 0.014, h * 0.55, 8).translate(-0.04, 0.05, 0),
  ].map((p) => p.toNonIndexed());
  g = mergeGeometries(parts)!;
  leafGeos.set(key, g);
  return g;
}

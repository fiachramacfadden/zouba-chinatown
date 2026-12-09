// SG Bus cabin, modelled to be walked round (the player can ride inside), after photographs of the
// LTA fleet. Double-deckers follow a Tower Transit Enviro500: yellow poles and ceiling rails, the LTA
// pale-blue moquette with raspberry priority seats, light grey speckled vinyl with yellow-and-black
// sawtooth edges, the straight offside staircase behind the cab, an amber LED next-stop board upstairs.
// Single-deckers follow an SMRT MAN A22: polished stainless poles with strap grips, the same pale-blue
// moquette and red priority seats as the double-decker (owner's decision), dark flecked vinyl with yellow nosings. Both: low floor to the exit door and two steps up
// to the rear saloon, charcoal seat shells with black hoop handles, yellow STOP boxes with red pushes on
// poles and pillars, light grey linings with charcoal pillars, LED strips and slot vents along the
// ceiling coves, CCTV domes, the wheelchair bay opposite the exit door, teal SimplyGo readers, the
// glazed cab partition and a next-stop screen (Chinese and English) behind the cab. Shared geometry per
// bus type (a handful of draw calls); the screens are per bus.
import { releaseAfterUpload } from '../gpuMemory';
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { mergeGeometries, mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { addCockpit, cockpitStaticGeometry } from '../vehicles/cockpit';
import { paletteMaterial } from '../carModels';
import { ddSeatPadGeometry, ddSeatShellGeometry } from './busSeatsDouble';
import { BUS_DIMS, CAB_FLOOR, FLOOR, LAYOUT, ROOF_R, busPlan, domeDeform, lowerFloorAt, sideSpan, windowPanes, type BusType } from './busSpec';

type G = THREE.BufferGeometry;

/** Non-indexed, position + normal (+ uv) + a flat vertex colour, ready to merge. */
function prep(g: G, color: string, keepUv = false) {
  const out = g.index ? g.toNonIndexed() : g;
  for (const k of Object.keys(out.attributes)) if (k !== 'position' && k !== 'normal' && !(keepUv && k === 'uv')) out.deleteAttribute(k);
  if (keepUv && !out.getAttribute('uv')) out.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(out.getAttribute('position').count * 2), 2));
  const c = new THREE.Color(color);
  const n = out.getAttribute('position').count;
  const arr = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) arr.set([c.r, c.g, c.b], i * 3);
  out.setAttribute('color', new THREE.BufferAttribute(arr, 3));
  return out;
}
/** As prep, but indexed (the instanced seat parts: a quarter of the vertices to shade). */
function prepI(g: G, color: string, keepUv = false) {
  for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal' && !(keepUv && k === 'uv')) g.deleteAttribute(k);
  const out = mergeVertices(g.index ? g.toNonIndexed() : g, 1e-5);
  const c = new THREE.Color(color);
  const n = out.getAttribute('position').count;
  const arr = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) arr.set([c.r, c.g, c.b], i * 3);
  out.setAttribute('color', new THREE.BufferAttribute(arr, 3));
  return out;
}
const box = (w: number, h: number, d: number, x: number, y: number, z: number, color: string) => prep(new THREE.BoxGeometry(w, h, d).translate(x, y, z), color);
const rbox = (w: number, h: number, d: number, r: number, x: number, y: number, z: number, color: string, seg = 1) => prep(new RoundedBoxGeometry(w, h, d, seg, r).translate(x, y, z), color);
const cyl = (r: number, h: number, x: number, y: number, z: number, color: string, seg = 8) => prep(new THREE.CylinderGeometry(r, r, h, seg).translate(x, y, z), color);
/** Tubes along z / x (rails). */
const railZ = (r: number, len: number, x: number, y: number, z: number, color: string) => prep(new THREE.CylinderGeometry(r, r, len, 8).rotateX(Math.PI / 2).translate(x, y, z), color);
const railX = (r: number, len: number, x: number, y: number, z: number, color: string) => prep(new THREE.CylinderGeometry(r, r, len, 8).rotateZ(Math.PI / 2).translate(x, y, z), color);
const tube = (pts: [number, number, number][], r: number, color: string, seg = 16) =>
  prep(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map(([x, y, z]) => new THREE.Vector3(x, y, z)), false, 'centripetal'), Math.max(4, Math.round(seg * 0.6)), r, 6), color);

/** Per-type look, read off photographs (see the header). */
interface Scheme {
  pole: string;
  poleMetal: number;
  poleRough: number;
  grip: string;
  /** Moquette colours: per seat, cycling; priority seats. */
  moq: string[];
  moqPrio: string;
  /** LTA dashed geometric pattern, or a plain fine weave. */
  pattern: 'lta' | 'weave';
  floor: string;
  flecks: [string, number][];
  /** Plinth / step edges: yellow-and-black sawtooth tape, or a plain yellow nosing. */
  sawtooth: boolean;
  /** Triangular strap grips along the ceiling rails everywhere (A22), or only by the doors. */
  gripsEverywhere: boolean;
}
/** Owner's decision: both bus types carry the same seat fabric (pale blue LTA moquette, red priority seats). */
const MOQ = { moq: ['#9db9d6'], moqPrio: '#9b3a4d', pattern: 'lta' as const };
const SCHEMES: Record<BusType, Scheme> = {
  double: {
    pole: '#e8cb3e', poleMetal: 0.05, poleRough: 0.38, grip: '#e8cb3e',
    // owner's decision (docs/vehicles/REFS.md, "Owner decisions"): the pale blue patterned moquette with red
    // priority seats, charcoal shells and the light flecked floor. Not to be changed from reference photographs.
    ...MOQ,
    floor: '#bdbcb3', flecks: [['#f1f0ea', 5200], ['#5c5d5c', 2600], ['#e2c23a', 900], ['#8c8c86', 3000]],
    sawtooth: true, gripsEverywhere: false,
  },
  single: {
    pole: '#d9dde0', poleMetal: 0.85, poleRough: 0.22, grip: '#7a7d80',
    // owner's decision: the double-decker's seat fabric (the older blue / mauve / red scheme is retired)
    ...MOQ,
    floor: '#5e5f62', flecks: [['#a99b80', 1500], ['#3c3d3f', 3600], ['#77787a', 3000], ['#8d8170', 700]],
    sawtooth: false, gripsEverywhere: true,
  },
};

const POLE_FOOT = '#2a2c2e'; // black plastic clamps and flanges
const LINING = '#d6d8d4'; // light grey side linings
const PILLAR = '#2d2f31'; // charcoal window pillars
const CEIL = '#d9dbd7';
const COVE = '#e2e4e0';
const VENT = '#111214';
const SEAL = '#151617';
const SHELL = '#3b3e41'; // charcoal seat shells
const HANDLE = '#1b1c1e'; // black rubber hoop
const NOSING = '#f2c230';
const ALU = '#b9bcbd';
const CAB_GREY = '#8a8c8c';
const DASH = '#1c1f22';
const STOP_BOX = '#f4d43c';
const STOP_RED = '#c8202e';
const TEAL = '#2e7f94';

interface Mats {
  lining: THREE.MeshStandardMaterial;
  ceiling: THREE.MeshStandardMaterial;
  poles: THREE.MeshStandardMaterial;
  seats: THREE.MeshStandardMaterial;
  floor: THREE.MeshStandardMaterial;
  decals: THREE.MeshStandardMaterial;
  glow: THREE.MeshBasicMaterial;
  glass: THREE.MeshPhysicalMaterial;
}
const mats = new Map<BusType, Mats>();
let shared: { lining: THREE.MeshStandardMaterial; ceiling: THREE.MeshStandardMaterial; decals: THREE.MeshStandardMaterial; glow: THREE.MeshBasicMaterial; glass: THREE.MeshPhysicalMaterial } | null = null;
function materials(type: BusType): Mats {
  let m = mats.get(type);
  if (m) return m;
  const S = SCHEMES[type];
  shared ??= {
    lining: withFill(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6, metalness: 0.02, envMapIntensity: 0.5 }), 0.15),
    // the ceiling and coves face down, away from the sky: the LED strips along them are what lights them
    ceiling: withFill(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.7, metalness: 0, envMapIntensity: 0.5 }), 0.42),
    decals: withFill(new THREE.MeshStandardMaterial({ map: atlas(), alphaTest: 0.5, roughness: 0.45, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, envMapIntensity: 0.5 }), 0.22),
    glow: new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false }),
    glass: new THREE.MeshPhysicalMaterial({ color: '#a9b8bd', roughness: 0.04, metalness: 0, transparent: true, opacity: 0.14, depthWrite: false, side: THREE.DoubleSide }),
  };
  m = {
    ...shared,
    poles: withFill(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: S.poleRough, metalness: S.poleMetal, envMapIntensity: S.poleMetal > 0.5 ? 1.2 : 0.7 }), 0.1),
    seats: withFill(new THREE.MeshStandardMaterial({ vertexColors: true, map: moquette(S.pattern), roughness: 0.95, metalness: 0, envMapIntensity: 0.35 }), 0.12),
    floor: withFill(new THREE.MeshStandardMaterial({ vertexColors: true, map: vinyl(type), roughness: 0.7, metalness: 0, envMapIntensity: 0.45 }), 0.09),
  };
  mats.set(type, m);
  return m;
}

/** Daylight through the glazing and the LED strips: a soft fill in each surface's own colour, so the cabin never sits black in the roof's shadow. */
function withFill<M extends THREE.MeshStandardMaterial>(m: M, fill: number) {
  m.onBeforeCompile = (sh) => {
    sh.fragmentShader = sh.fragmentShader.replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>\n  totalEmissiveRadiance += diffuseColor.rgb * ${fill.toFixed(3)};`);
  };
  m.customProgramCacheKey = () => `busFill${fill}`;
  return m;
}

function mulberry(seed: number) {
  let s = seed;
  return () => {
    s = (s * 16807) % 2147483647;
    return s / 2147483647;
  };
}

/** Anti-slip safety vinyl: base colour with soft mottling and flecks (a quartz / coloured chip mix). */
const floorTexs = new Map<BusType, THREE.Texture>();
function vinyl(type: BusType) {
  let t = floorTexs.get(type);
  if (t) return t;
  const S = SCHEMES[type];
  const N = 512;
  const c = document.createElement('canvas');
  c.width = c.height = N;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = S.floor;
  ctx.fillRect(0, 0, N, N);
  const rnd = mulberry(type === 'double' ? 11 : 23);
  for (let i = 0; i < 220; i++) {
    ctx.fillStyle = rnd() < 0.5 ? 'rgba(255,255,255,0.035)' : 'rgba(0,0,0,0.04)';
    ctx.beginPath();
    ctx.arc(rnd() * N, rnd() * N, 10 + rnd() * 34, 0, Math.PI * 2);
    ctx.fill();
  }
  for (const [col, n] of S.flecks) {
    ctx.fillStyle = col;
    for (let i = 0; i < n; i++) {
      const s = 0.8 + rnd() * (type === 'single' && col === '#a99b80' ? 3.2 : 1.8);
      const x = rnd() * N, y = rnd() * N;
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(rnd() * Math.PI);
      ctx.fillRect(-s / 2, -s / 4, s, s * (0.35 + rnd() * 0.5));
      ctx.restore();
    }
  }
  t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  releaseAfterUpload(t);
  floorTexs.set(type, t);
  return t;
}

/**
 * Moquette, grey-scale (multiplied by the seat colour): the LTA pattern of thin dark dashed zigzags,
 * arrows and tangram outlines on a light weave, or a plain fine weave (the A22's solid colours).
 */
const moqTexs = new Map<string, THREE.Texture>();
function moquette(kind: 'lta' | 'weave') {
  let t = moqTexs.get(kind);
  if (t) return t;
  const N = 256;
  const c = document.createElement('canvas');
  c.width = c.height = N;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#f2f2f2';
  ctx.fillRect(0, 0, N, N);
  for (let y = 0; y < N; y += 2) {
    ctx.fillStyle = y % 4 ? 'rgba(255,255,255,0.2)' : 'rgba(0,0,0,0.07)';
    ctx.fillRect(0, y, N, 1);
  }
  for (let x = 0; x < N; x += 2) {
    ctx.fillStyle = 'rgba(0,0,0,0.035)';
    ctx.fillRect(x, 0, 1, N);
  }
  const rnd = mulberry(kind === 'lta' ? 5 : 9);
  if (kind === 'lta') {
    ctx.strokeStyle = 'rgba(60,52,45,0.62)';
    ctx.lineWidth = 2;
    ctx.setLineDash([7, 4]);
    for (let i = 0; i < 26; i++) {
      // a zigzag, an arrow head or a triangle outline, on a loose grid
      const x = (i % 5) * 52 + rnd() * 20, y = Math.floor(i / 5) * 52 + rnd() * 20, s = 16 + rnd() * 18;
      ctx.beginPath();
      const k = i % 3;
      if (k === 0) {
        ctx.moveTo(x, y);
        ctx.lineTo(x + s * 0.5, y + s * 0.6);
        ctx.lineTo(x + s, y);
        ctx.lineTo(x + s * 1.5, y + s * 0.6);
      } else if (k === 1) {
        ctx.moveTo(x, y + s);
        ctx.lineTo(x + s * 0.6, y);
        ctx.lineTo(x + s * 1.2, y + s);
        ctx.closePath();
      } else {
        ctx.moveTo(x, y);
        ctx.lineTo(x + s, y + s * 0.3);
        ctx.lineTo(x + s * 0.2, y + s);
      }
      ctx.stroke();
    }
    ctx.setLineDash([]);
  }
  ctx.fillStyle = 'rgba(30,30,30,0.18)';
  for (let i = 0; i < 1400; i++) ctx.fillRect(rnd() * N, rnd() * N, 1, 1);
  t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  moqTexs.set(kind, t);
  return t;
}

// ---------------------------------------------------------------- signs (one atlas)

/** Atlas cells (u0, v0, u1, v1 in 0..1, v up), drawn once. */
const ATLAS: Record<string, [number, number, number, number]> = {};
let atlasTex: THREE.Texture | null = null;
function atlas() {
  if (atlasTex) return atlasTex;
  const N = 1024;
  const c = document.createElement('canvas');
  c.width = N;
  c.height = N;
  const ctx = c.getContext('2d')!;
  ctx.clearRect(0, 0, N, N);
  const cell = (name: string, x: number, y: number, w: number, h: number, draw: () => void) => {
    ctx.save();
    ctx.translate(x, y);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'alphabetic';
    draw();
    ctx.restore();
    ATLAS[name] = [(x + 1) / N, 1 - (y + h - 1) / N, (x + w - 1) / N, 1 - (y + 1) / N];
  };
  const zh = "'PingFang SC', 'Hiragino Sans GB', 'Noto Sans SC', 'Microsoft YaHei', sans-serif";
  const en = "'Helvetica Neue', Arial, sans-serif";
  const round = (x: number, y: number, w: number, h: number, r: number, fill: string) => {
    ctx.fillStyle = fill;
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, r);
    ctx.fill();
  };
  const person = (x: number, y: number, s: number, col: string, kind: number) => {
    ctx.fillStyle = col;
    ctx.strokeStyle = col;
    ctx.lineWidth = s * 0.08;
    ctx.beginPath();
    ctx.arc(x, y, s * 0.14, 0, Math.PI * 2);
    ctx.fill();
    // body; the pregnant figure rounder, the elderly one bent with a stick
    ctx.beginPath();
    ctx.roundRect(x - s * 0.13, y + s * 0.18, s * 0.26, s * 0.42, s * 0.06);
    ctx.fill();
    if (kind === 1) {
      ctx.beginPath();
      ctx.arc(x + s * 0.12, y + s * 0.4, s * 0.12, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillRect(x - s * 0.11, y + s * 0.58, s * 0.08, s * 0.4);
    ctx.fillRect(x + s * 0.03, y + s * 0.58, s * 0.08, s * 0.4);
    if (kind === 0) {
      ctx.beginPath();
      ctx.moveTo(x + s * 0.24, y + s * 0.35);
      ctx.lineTo(x + s * 0.3, y + s * 0.98);
      ctx.stroke();
    }
    if (kind === 2) {
      ctx.beginPath();
      ctx.arc(x + s * 0.24, y + s * 0.3, s * 0.08, 0, Math.PI * 2);
      ctx.fill();
    }
    if (kind === 3) {
      ctx.beginPath();
      ctx.moveTo(x - s * 0.26, y + s * 0.3);
      ctx.lineTo(x - s * 0.3, y + s * 0.98);
      ctx.stroke();
    }
  };
  const wheelchair = (x: number, y: number, s: number, col: string) => {
    ctx.strokeStyle = col;
    ctx.fillStyle = col;
    ctx.lineWidth = s * 0.08;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.arc(x + s * 0.42, y + s * 0.1, s * 0.1, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(x + s * 0.4, y + s * 0.24);
    ctx.lineTo(x + s * 0.4, y + s * 0.55);
    ctx.lineTo(x + s * 0.68, y + s * 0.55);
    ctx.lineTo(x + s * 0.78, y + s * 0.85);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(x + s * 0.4, y + s * 0.66, s * 0.26, Math.PI * 0.15, Math.PI * 1.45);
    ctx.stroke();
    ctx.lineCap = 'butt';
  };
  // priority seat sticker: purple-blue with the four figures
  cell('priority', 0, 0, 384, 160, () => {
    round(0, 0, 384, 160, 14, '#4b3f97');
    ctx.fillStyle = '#fff';
    ctx.font = `700 30px ${en}`;
    ctx.fillText('Priority Seat', 192, 38);
    ctx.font = `700 26px ${zh}`;
    ctx.fillText('优先座位', 192, 72);
    for (let i = 0; i < 4; i++) person(78 + i * 76, 88, 58, '#fff', i);
  });
  // no eating or drinking (with the no-smoking icon, as on the rear wall strips)
  cell('noeat', 384, 0, 384, 128, () => {
    round(0, 0, 384, 128, 10, '#ffffff');
    const icon = (cx: number, draw: () => void) => {
      ctx.save();
      ctx.translate(cx, 52);
      ctx.fillStyle = '#1a1a1a';
      ctx.strokeStyle = '#1a1a1a';
      draw();
      ctx.strokeStyle = '#d0202e';
      ctx.lineWidth = 7;
      ctx.beginPath();
      ctx.arc(0, 0, 36, 0, Math.PI * 2);
      ctx.moveTo(-25, -25);
      ctx.lineTo(25, 25);
      ctx.stroke();
      ctx.restore();
    };
    icon(64, () => {
      ctx.beginPath();
      ctx.ellipse(0, -6, 20, 10, 0, Math.PI, 0);
      ctx.fill();
      ctx.fillRect(-20, 0, 40, 5);
      ctx.fillRect(-19, 8, 38, 9);
    });
    icon(192, () => {
      ctx.beginPath();
      ctx.moveTo(-12, -20);
      ctx.lineTo(12, -20);
      ctx.lineTo(8, 22);
      ctx.lineTo(-8, 22);
      ctx.fill();
      ctx.fillRect(2, -32, 3, 14);
    });
    icon(320, () => {
      ctx.fillRect(-24, -4, 40, 9);
      ctx.fillRect(18, -4, 6, 9);
    });
    ctx.fillStyle = '#1a1a1a';
    ctx.font = `700 19px ${zh}`;
    ctx.fillText('请勿饮食 · No eating or drinking', 192, 118);
  });
  // hold firmly onto the railings (red)
  cell('hold', 768, 0, 256, 128, () => {
    round(0, 0, 256, 128, 10, '#c8202e');
    ctx.fillStyle = '#fff';
    ctx.font = `700 30px ${zh}`;
    ctx.fillText('请握紧扶手', 128, 48);
    ctx.font = `600 18px ${en}`;
    ctx.fillText('Please hold firmly onto railings', 128, 96, 240);
  });
  // wheelchair space (wall)
  cell('wheelchair', 0, 256, 192, 192, () => {
    round(0, 0, 192, 192, 14, '#0b5cad');
    wheelchair(24, 16, 140, '#fff');
    ctx.fillStyle = '#fff';
    ctx.font = `700 22px ${zh}`;
    ctx.fillText('轮椅位', 96, 182);
  });
  // stroller notice (blue)
  cell('stroller', 192, 256, 192, 192, () => {
    round(0, 0, 192, 192, 12, '#0b5cad');
    ctx.fillStyle = '#fff';
    person(48, 34, 74, '#fff', 4);
    ctx.fillRect(84, 88, 56, 26);
    ctx.beginPath();
    ctx.arc(92, 126, 8, 0, Math.PI * 2);
    ctx.arc(132, 126, 8, 0, Math.PI * 2);
    ctx.fill();
    ctx.font = `600 14px ${en}`;
    ctx.fillText('Fold strollers for', 96, 158);
    ctx.fillText('wheelchair users', 96, 176);
  });
  // floor wheelchair marking
  cell('wcfloor', 384, 256, 192, 192, () => {
    ctx.fillStyle = 'rgba(11,92,173,0.95)';
    ctx.fillRect(0, 0, 192, 192);
    wheelchair(22, 18, 150, '#f4f4f4');
  });
  // STOP push: yellow box, red button with STOP in white
  cell('stop', 576, 256, 96, 192, () => {
    round(0, 0, 96, 192, 14, STOP_BOX);
    round(16, 46, 64, 100, 10, STOP_RED);
    ctx.fillStyle = '#fff';
    ctx.font = `800 21px ${en}`;
    ctx.save();
    ctx.translate(48, 96);
    ctx.rotate(-Math.PI / 2);
    ctx.fillText('STOP', 0, 8);
    ctx.restore();
  });
  // wheelchair bell (low, blue)
  cell('stopwc', 672, 256, 96, 192, () => {
    round(0, 0, 96, 192, 14, '#0b5cad');
    round(14, 50, 68, 92, 10, '#e9edf2');
    wheelchair(22, 62, 52, '#0b5cad');
  });
  // emergency exit (green, four languages) on the glass
  cell('exitglass', 768, 128, 256, 128, () => {
    round(0, 0, 256, 128, 8, '#1e7a3a');
    ctx.fillStyle = '#fff';
    ctx.textAlign = 'left';
    ctx.font = `700 22px ${en}`;
    ctx.fillText('Emergency Exit', 70, 30);
    ctx.font = `700 22px ${zh}`;
    ctx.fillText('紧急出口', 70, 58);
    ctx.font = `600 17px ${en}`;
    ctx.fillText('Pintu Kecemasan', 70, 84);
    ctx.font = `600 17px 'Tamil Sangam MN', 'Noto Sans Tamil', sans-serif`;
    ctx.fillText('அவசர வழி', 70, 110);
    // hammer on glass
    ctx.save();
    ctx.translate(34, 64);
    ctx.rotate(-0.6);
    ctx.fillRect(-4, -6, 8, 40);
    ctx.fillRect(-16, -16, 32, 12);
    ctx.restore();
  });
  // CCTV notice
  cell('cctv', 768, 256, 256, 96, () => {
    round(0, 0, 256, 96, 8, '#ffffff');
    round(4, 4, 248, 88, 6, '#0b5cad');
    ctx.fillStyle = '#fff';
    ctx.font = `700 22px ${zh}`;
    ctx.fillText('本车设有闭路电视', 128, 38);
    ctx.font = `600 18px ${en}`;
    ctx.fillText('CCTV in operation', 128, 72);
  });
  // no standing on steps (on the risers)
  cell('nostand', 0, 448, 384, 64, () => {
    round(0, 0, 384, 64, 6, '#ffffff');
    round(6, 6, 52, 52, 4, '#c8202e');
    person(32, 14, 34, '#fff', 4);
    ctx.fillStyle = '#c8202e';
    ctx.textAlign = 'left';
    ctx.font = `700 22px ${en}`;
    ctx.fillText('NO STANDING ON STEPS', 72, 30);
    ctx.font = `700 19px ${zh}`;
    ctx.fillText('请勿站在台阶上', 72, 55);
  });
  // mind your head
  cell('mindhead', 384, 448, 256, 64, () => {
    round(0, 0, 256, 64, 6, '#ffffff');
    ctx.fillStyle = '#c8202e';
    ctx.font = `800 21px ${en}`;
    ctx.fillText('MIND YOUR HEAD', 128, 28);
    ctx.font = `700 19px ${zh}`;
    ctx.fillText('小心碰头', 128, 54);
  });
  // stand clear of the door (red, on the door glass)
  cell('clear', 640, 448, 256, 64, () => {
    round(0, 0, 256, 64, 6, '#c8202e');
    ctx.fillStyle = '#fff';
    ctx.font = `700 20px ${en}`;
    ctx.fillText('Stand clear of the door', 128, 27);
    ctx.font = `700 19px ${zh}`;
    ctx.fillText('请勿靠近车门', 128, 53);
  });
  // EXIT lightbox face
  cell('exitbox', 896, 448, 128, 64, () => {
    round(0, 0, 128, 64, 4, '#f6f2ee');
    ctx.fillStyle = '#d0202e';
    ctx.font = `800 40px ${en}`;
    ctx.fillText('EXIT', 64, 48);
  });
  // SimplyGo reader face: colour LCD on top, card pad with the scheme logos below
  cell('tap', 0, 512, 128, 192, () => {
    round(0, 0, 128, 192, 10, TEAL);
    round(10, 10, 108, 78, 6, '#0d1a2a');
    const g = ctx.createLinearGradient(14, 14, 114, 84);
    g.addColorStop(0, '#2d8fd6');
    g.addColorStop(1, '#5fd0c4');
    round(14, 14, 100, 70, 4, '#000');
    ctx.fillStyle = g;
    ctx.fillRect(14, 14, 100, 70);
    ctx.fillStyle = '#fff';
    ctx.font = `700 16px ${en}`;
    ctx.fillText('SimplyGo', 64, 38);
    ctx.font = `500 13px ${en}`;
    ctx.fillText('Tap card', 64, 58);
    ctx.fillText('$1.19', 64, 76);
    round(14, 100, 100, 80, 8, '#23606f');
    ctx.strokeStyle = '#d8f0f4';
    ctx.lineWidth = 4;
    for (let i = 0; i < 3; i++) {
      ctx.beginPath();
      ctx.arc(64, 160, 10 + i * 9, -Math.PI * 0.8, -Math.PI * 0.2);
      ctx.stroke();
    }
    ctx.fillStyle = '#fff';
    ctx.font = `700 10px ${en}`;
    ctx.fillText('ez-link  NETS  VISA', 64, 116);
  });
  // "tap your card when alighting" exit door sticker
  cell('tapout', 128, 512, 256, 96, () => {
    round(0, 0, 256, 96, 8, '#ffffff');
    ctx.fillStyle = '#0b5cad';
    ctx.font = `700 26px ${zh}`;
    ctx.fillText('下车请刷卡', 128, 40);
    ctx.font = `600 18px ${en}`;
    ctx.fillText('Tap your card when alighting', 128, 76, 240);
  });
  // yellow-and-black sawtooth edge tape (tiles along x)
  cell('saw', 384, 512, 256, 32, () => {
    ctx.fillStyle = '#111';
    ctx.fillRect(0, 0, 256, 32);
    ctx.fillStyle = '#f2c230';
    for (let x = 0; x < 256; x += 32) {
      ctx.beginPath();
      ctx.moveTo(x, 32);
      ctx.lineTo(x + 16, 4);
      ctx.lineTo(x + 32, 32);
      ctx.fill();
    }
  });
  // fleet number plate (upper deck bulkhead)
  cell('fleet', 640, 512, 192, 48, () => {
    round(0, 0, 192, 48, 4, '#0f3d2a');
    ctx.fillStyle = '#fff';
    ctx.font = `700 26px ${en}`;
    ctx.fillText('SG5950M', 96, 34);
  });
  atlasTex = new THREE.CanvasTexture(c);
  atlasTex.colorSpace = THREE.SRGBColorSpace;
  atlasTex.anisotropy = 4;
  releaseAfterUpload(atlasTex);
  return atlasTex;
}

/** A sign quad facing (nx, nz) (axis aligned), centred at (x, y, z), w x h metres; or flat on the floor. */
function decal(name: string, w: number, h: number, x: number, y: number, z: number, nx: number, nz: number, floor = false) {
  atlas();
  const [u0, v0, u1, v1] = ATLAS[name];
  const g = new THREE.PlaneGeometry(w, h);
  if (floor) g.rotateX(-Math.PI / 2);
  else g.rotateY(Math.atan2(nx, nz));
  g.translate(x, y, z);
  const uv = g.getAttribute('uv') as THREE.BufferAttribute;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, u0 + uv.getX(i) * (u1 - u0), v0 + uv.getY(i) * (v1 - v0));
  return prep(g, '#ffffff', true);
}
/** A strip of tape along x (sawtooth), tiled every `tile` metres, facing (nx, nz). */
function tape(len: number, h: number, x: number, y: number, z: number, nx: number, nz: number, tile = 0.3) {
  const out: G[] = [];
  const n = Math.max(1, Math.round(len / tile));
  const w = len / n;
  for (let i = 0; i < n; i++) {
    const off = -len / 2 + w * (i + 0.5);
    // along the face's own horizontal axis
    const ax = nz !== 0 ? 1 : 0, az = nx !== 0 ? 1 : 0;
    out.push(decal('saw', w, h, x + ax * off, y, z + az * off, nx, nz));
  }
  return out;
}

// ---------------------------------------------------------------- the cabin

interface CabinGeos {
  lining: G;
  ceiling: G;
  poles: G;
  seats: G;
  /** Seat instances (pads and shells). */
  seatInst: SeatInst[];
  floor: G;
  decals: G;
  glow: G;
  glass: G;
}
const cabins = new Map<BusType, CabinGeos>();

/** Floor quads (with world-metre UVs) for the vinyl. */
function floorQuad(out: G[], x0: number, x1: number, z0: number, z1: number, y: number, col = '#ffffff') {
  if (x1 - x0 < 0.01 || z1 - z0 < 0.01) return;
  const g = new THREE.PlaneGeometry(x1 - x0, z1 - z0).rotateX(-Math.PI / 2).translate((x0 + x1) / 2, y, (z0 + z1) / 2);
  const pos = g.getAttribute('position') as THREE.BufferAttribute;
  const uv = g.getAttribute('uv') as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) uv.setXY(i, pos.getX(i) / 1.1, pos.getZ(i) / 1.1);
  out.push(prep(g, col, true));
}
/** A riser (vertical floor face) facing +z, with UVs. */
function riser(out: G[], x0: number, x1: number, z: number, y0: number, y1: number, col: string) {
  const g = new THREE.PlaneGeometry(x1 - x0, y1 - y0).translate((x0 + x1) / 2, (y0 + y1) / 2, z);
  const pos = g.getAttribute('position') as THREE.BufferAttribute;
  const uv = g.getAttribute('uv') as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) uv.setXY(i, pos.getX(i) / 1.1, pos.getY(i) / 1.1);
  out.push(prep(g, col, true));
}

/** Place a seat: an instance of the pad and shell, and (on the aisle side) its pedestal into `hard`. */
function seatUnit(inst: SeatInst[], hard: G[], x: number, fy: number, floorY: number, z: number, col: string, aisleSide: number, leg: boolean, w = 0.43) {
  inst.push({ x, y: fy, z, sx: w / 0.43, col });
  if (leg) {
    const sw = w - 0.03;
    const lx = x + aisleSide * (sw / 2 - 0.07);
    hard.push(rbox(0.07, fy + 0.33 - floorY, 0.1, 0.02, lx, (fy + 0.33 + floorY) / 2, z - 0.02, SHELL));
    hard.push(box(0.16, 0.012, 0.18, lx, floorY + 0.006, z - 0.02, SHELL));
  }
}
interface SeatInst { x: number; y: number; z: number; sx: number; col: string }

/** A tip-up seat folded against the offside wall (the wheelchair bay). */
function foldedSeat(sea: G[], hard: G[], x: number, f: number, z: number, col: string) {
  sea.push(prep(new RoundedBoxGeometry(0.09, 0.44, 0.42, 2, 0.035).translate(x + 0.075, f + 0.66, z), col, true));
  sea.push(prep(new RoundedBoxGeometry(0.06, 0.4, 0.4, 2, 0.03).translate(x + 0.04, f + 1.12, z), col, true));
  hard.push(rbox(0.05, 0.92, 0.44, 0.02, x, f + 0.86, z, SHELL));
}

/** Hanging strap grips (the bottom bar of each triangle), bus space, per type: for the riders' hands. */
const GRIPS = new Map<BusType, { x: number; y: number; z: number; deck: number }[]>();
export function busGrips(type: BusType) {
  if (!GRIPS.has(type)) cabinGeometry(type);
  return GRIPS.get(type) ?? [];
}

function cabinGeometry(type: BusType): CabinGeos {
  const got = cabins.get(type);
  if (got) return got;
  const { L, W } = BUS_DIMS[type];
  const lay = LAYOUT[type];
  const plan = busPlan(type);
  const S = SCHEMES[type];
  const grips: { x: number; y: number; z: number; deck: number }[] = [];
  GRIPS.set(type, grips);
  const lin: G[] = [];
  const cei: G[] = [];
  const pol: G[] = [];
  const sea: G[] = [];
  const hard: G[] = [];
  const inst: SeatInst[] = [];
  const flo: G[] = [];
  const dec: G[] = [];
  const glo: G[] = [];
  const gla: G[] = [];
  const iw = W - 0.08;
  const zf = L / 2;
  const xw = W / 2 - 0.045; // inner face of the side linings
  const st = plan.stairs;
  const floor0 = (z: number) => lowerFloorAt(plan, z);
  const RISE = plan.rear.rise;
  const deckFloor = (di: number, z: number) => (di === 0 ? floor0(z) : lay.decks[di].floor);
  const kerbDoors = plan.doors.map((d) => [d.z0 - 0.04, d.z1 + 0.04] as [number, number]);
  const [zA, zB] = sideSpan(type);
  /** Edge trim: sawtooth tape (double) or a yellow nosing strip (single), along x at (y, z) facing +z. */
  const edgeX = (x0: number, x1: number, y: number, z: number) => {
    lin.push(box(x1 - x0, 0.012, 0.04, (x0 + x1) / 2, y + 0.006, z - 0.02, S.sawtooth ? ALU : NOSING));
    if (S.sawtooth) dec.push(...tape(x1 - x0, 0.045, (x0 + x1) / 2, y - 0.03, z + 0.003, 0, 1));
    else lin.push(box(x1 - x0, 0.035, 0.012, (x0 + x1) / 2, y - 0.017, z + 0.006, NOSING));
  };

  // --- side walls: lining below the glazing (door openings left open), charcoal pillars, rubber seals
  const wall = (sx: number, y0: number, y1: number, z0: number, z1: number, col = LINING) => {
    if (z1 - z0 < 0.01 || y1 - y0 < 0.01) return;
    lin.push(prep(new THREE.PlaneGeometry(z1 - z0, y1 - y0).rotateY((-sx * Math.PI) / 2).translate(sx * xw, (y0 + y1) / 2, (z0 + z1) / 2), col));
  };
  lay.decks.forEach((deck, di) => {
    const [b0, b1] = lay.bands[di];
    for (const sx of [-1, 1]) {
      const cuts = sx > 0 && di === 0 ? kerbDoors : [];
      for (const [s0, s1] of segmentsAvoiding(zA, zB, cuts)) {
        wall(sx, deck.floor - 0.02, b0 + 0.09, s0, s1);
        // the sill ledge along the glazing
        lin.push(box(0.07, 0.025, s1 - s0, sx * (xw - 0.035), b0 + 0.09, (s0 + s1) / 2, PILLAR));
      }
      if (deck.ceil > b1 - 0.09) wall(sx, b1 - 0.09, deck.ceil + 0.02, zA, zB, PILLAR);
    }
  });
  for (const kerb of [true, false]) {
    const sx = kerb ? 1 : -1;
    const panes = windowPanes(type, kerb);
    lay.bands.forEach(([y0, y1], bi) => {
      const ps = panes.filter((p) => p.band === bi).map((p) => ({ z0: zf - p.o1, z1: zf - p.o0 })).sort((a, b) => a.z0 - b.z0);
      for (const p of ps) {
        const zc = (p.z0 + p.z1) / 2, zl = p.z1 - p.z0;
        lin.push(box(0.03, 0.03, zl + 0.04, sx * (xw - 0.005), y0 + 0.085, zc, SEAL));
        lin.push(box(0.03, 0.03, zl + 0.04, sx * (xw - 0.005), y1 - 0.085, zc, SEAL));
      }
      // pillars between the openings and at the band's ends (none over a doorway)
      let at = zA;
      const edges: [number, number][] = [];
      for (const p of ps) {
        edges.push([at, p.z0 - 0.005]);
        at = p.z1 + 0.005;
      }
      edges.push([at, zB]);
      for (const [a, b] of edges) {
        if (b - a < 0.02) continue;
        let parts: [number, number][] = [[a, b]];
        if (kerb && bi === 0 && y0 < lay.doorTop) parts = segmentsAvoiding(a, b, kerbDoors);
        for (const [c0, c1] of parts) if (c1 - c0 > 0.02) lin.push(box(0.05, y1 - y0, c1 - c0, sx * (xw - 0.02), (y0 + y1) / 2, (c0 + c1) / 2, PILLAR));
      }
      // red break-glass hammers on alternate pillars, the green emergency exit stickers on two panes
      ps.forEach((p, i) => {
        if (i % 2 === 1 && i < ps.length - 1) {
          const zc = p.z1 + 0.13;
          lin.push(rbox(0.04, 0.2, 0.06, 0.012, sx * (xw - 0.06), y0 + 0.62, zc, STOP_RED));
          lin.push(box(0.03, 0.06, 0.1, sx * (xw - 0.085), y0 + 0.69, zc, '#a5141d'));
        }
        if (i === 1 || i === ps.length - 2) dec.push(decal('exitglass', 0.24, 0.12, sx * (W / 2 - 0.035), y1 - 0.24, (p.z0 + p.z1) / 2, -sx, 0));
      });
    });
  }
  // kerb-side door portals: charcoal jambs and header, threshold nosing, the step to the kerb
  for (const d of plan.doors) {
    for (const z of [d.z0 - 0.06, d.z1 + 0.06]) lin.push(box(0.1, lay.doorTop - FLOOR, 0.08, xw - 0.03, (lay.doorTop + FLOOR) / 2, z, PILLAR));
    const top = Math.min(lay.doorTop, lay.decks[0].ceil);
    lin.push(box(0.14, lay.decks[0].ceil - top + 0.14, d.z1 - d.z0 + 0.2, xw - 0.05, (top + lay.decks[0].ceil) / 2, (d.z0 + d.z1) / 2, COVE));
    lin.push(box(0.06, 0.012, d.z1 - d.z0, W / 2 - 0.07, FLOOR + 0.008, (d.z0 + d.z1) / 2, NOSING));
    lin.push(box(0.14, FLOOR - 0.3, d.z1 - d.z0, W / 2 - 0.02, (FLOOR + 0.3) / 2, (d.z0 + d.z1) / 2, '#4d5155'));
  }
  // red EXIT lightbox over the exit door
  {
    const d = plan.doors[1];
    const y = Math.min(lay.doorTop, lay.decks[0].ceil) - 0.12;
    lin.push(rbox(0.1, 0.1, 0.26, 0.015, W / 2 - 0.2, y, (d.z0 + d.z1) / 2, '#e9e5df'));
    dec.push(decal('exitbox', 0.22, 0.09, W / 2 - 0.252, y, (d.z0 + d.z1) / 2, -1, 0));
    dec.push(decal('clear', 0.26, 0.065, W / 2 + 0.035 - 0.0, FLOOR + 1.2, (d.z0 + d.z1) / 2 - 0.3, -1, 0));
  }
  // rear walls: lining, the "mind your head" strip and the no-food icons
  lay.decks.forEach((deck, di) => {
    const zr = -L / 2 + 0.2;
    lin.push(prep(new THREE.PlaneGeometry(iw, deck.ceil - deck.floor + 0.04).translate(0, (deck.floor + deck.ceil) / 2, zr), LINING));
    if (di === 0) dec.push(decal('mindhead', 0.3, 0.075, 0, deck.ceil - 0.24, zr + 0.004, 0, 1));
    dec.push(decal('noeat', 0.36, 0.12, di === 0 ? 0 : 0, deck.ceil - (di === 0 ? 0.36 : 0.26), zr + 0.004, 0, 1));
  });

  // --- ceilings: light grey panels with joints; coves with the LED strips, slot vents and eyeball vents
  lay.decks.forEach((deck, di) => {
    const { ceil } = deck;
    const z0 = -L / 2 + 0.2, z1 = zf - (di === 0 ? 0.3 : 0.2);
    const hole = di === 0 && st ? [st.x0 - 0.06, st.x1 + 0.06, st.zTop - 0.06, st.zBottom + 0.06] : null;
    const cx0 = -W / 2 + 0.38, cx1 = W / 2 - 0.38;
    const ceilQuad = (x0: number, x1: number, a: number, b: number) => {
      if (x1 - x0 < 0.01 || b - a < 0.01) return;
      cei.push(prep(new THREE.PlaneGeometry(x1 - x0, b - a).rotateX(Math.PI / 2).translate((x0 + x1) / 2, ceil, (a + b) / 2), CEIL));
    };
    if (hole) {
      const [hx0, hx1, hz0, hz1] = hole;
      ceilQuad(cx0, cx1, z0, hz0);
      ceilQuad(cx0, cx1, hz1, z1);
      ceilQuad(cx0, hx0, hz0, hz1);
      ceilQuad(hx1, cx1, hz0, hz1);
    } else ceilQuad(cx0, cx1, z0, z1);
    for (let z = z0 + 1.1; z < z1 - 0.3; z += 1.1) {
      if (hole && z > hole[2] - 0.05 && z < hole[3] + 0.05) continue;
      lin.push(box(cx1 - cx0, 0.004, 0.01, 0, ceil - 0.002, z, '#b9bcb8'));
    }
    // rows of small black slot outlets across the ceiling centre (double-deck lower saloon), or the A22's
    // big square louvred return grille
    if (type === 'single') {
      lin.push(box(0.62, 0.012, 0.62, 0, ceil - 0.006, -0.4, '#c4c7c3'));
      for (let k = -5; k <= 5; k++) lin.push(box(0.56, 0.008, 0.018, 0, ceil - 0.014, -0.4 + k * 0.05, '#8a8d8a'));
    } else if (di === 0) {
      for (let z = z0 + 0.8; z < z1 - 0.5; z += 0.8) {
        if (hole && z > hole[2] - 0.2 && z < hole[3] + 0.2) continue;
        for (const x of [-0.2, 0.2]) lin.push(box(0.03, 0.006, 0.13, x, ceil - 0.004, z, VENT));
      }
    }
    for (const sx of [-1, 1]) {
      // the cove: from the wall in, its underside a little below the ceiling (it also fills the top of
      // the glazing seen from outside); an angled inner face carries the LED diffuser
      const dx0 = W / 2 - 0.04, dx1 = W / 2 - 0.4, yb = ceil - 0.15;
      const zl = z1 - z0 - 0.1, zc = (z0 + z1) / 2;
      // (kept under the roof's radiused edge, or it shows on top of the bus)
      const top = di === 0 && st ? ceil + 0.02 : Math.min(ceil + 0.35, BUS_DIMS[type].H - ROOF_R[type] - 0.035);
      cei.push(box(dx0 - dx1, top - yb, zl, sx * (dx0 + dx1) / 2, (top + yb) / 2, zc, COVE));
      // (the double-decker's is a broad continuous diffuser, as photographed)
      // (the single-decker's likewise, in a slim aluminium frame with a joint every bay)
      glo.push(prep(new THREE.PlaneGeometry(zl - 0.3, type === 'double' ? 0.125 : 0.115).rotateY((sx * Math.PI) / 2).rotateZ(sx * 0.35).translate(sx * (dx1 - 0.004), yb + (type === 'double' ? 0.075 : 0.078), zc), '#f6f7f4'));
      if (type === 'single') {
        for (const e of [-1, 1]) lin.push(prep(new THREE.BoxGeometry(0.006, 0.012, zl - 0.28).rotateZ(sx * 0.35).translate(sx * (dx1 - 0.006) + sx * e * 0.0215, yb + 0.078 + e * 0.059, zc), ALU));
        for (let z = z0 + 1.3; z < z1 - 0.6; z += 1.3) lin.push(prep(new THREE.BoxGeometry(0.006, 0.125, 0.012).rotateZ(sx * 0.35).translate(sx * (dx1 - 0.006), yb + 0.078, z), ALU));
      }
      glo.push(box(0.03, 0.008, zl - 0.3, sx * (dx1 + 0.02), yb - 0.003, zc, '#eef0ee'));
      // a slot vent per seat pitch and paired eyeball vents every other, on the cove underside
      let k = 0;
      for (let z = z0 + 0.5; z < z1 - 0.4; z += 0.8, k++) {
        if (hole && sx < 0 && z > hole[2] && z < hole[3]) continue;
        lin.push(box(0.03, 0.006, 0.12, sx * (W / 2 - 0.12), yb - 0.003, z, VENT));
        if (type === 'double' && k % 2 === 0) {
          lin.push(box(0.08, 0.012, 0.2, sx * (W / 2 - 0.26), yb - 0.006, z + 0.3, VENT));
          for (const dz of [-0.045, 0.045]) lin.push(prep(new THREE.SphereGeometry(0.026, 7, 3, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2).translate(sx * (W / 2 - 0.26), yb - 0.012, z + 0.3 + dz), '#2c2e30'));
        }
      }
      // the ceiling rail over the seats' aisle edge, on drop brackets, with strap grips
      const rl = z1 - z0 - 1.2;
      const rz = (z0 + z1) / 2 - 0.1;
      const rx = sx * 0.42;
      pol.push(railZ(0.016, rl, rx, ceil - 0.2, rz, S.pole));
      for (let z = rz - rl / 2 + 0.15; z < rz + rl / 2; z += 1.4) {
        if (hole && sx < 0 && z > hole[2] - 0.1 && z < hole[3] + 0.1) continue;
        pol.push(cyl(0.011, 0.2, rx, ceil - 0.1, z, S.pole, 8));
      }
      const gripsAt: number[] = [];
      if (S.gripsEverywhere) for (let z = rz - rl / 2 + 0.3; z < rz + rl / 2 - 0.2; z += 0.4) gripsAt.push(z);
      else if (di === 0) for (const d of plan.doors) for (let k2 = -2; k2 <= 2; k2++) gripsAt.push((d.z0 + d.z1) / 2 + k2 * 0.36);
      for (const z of gripsAt) {
        if (hole && sx < 0 && z > hole[2] - 0.1 && z < hole[3] + 0.1) continue;
        if (z < rz - rl / 2 || z > rz + rl / 2) continue;
        // a webbing strap and the triangular grip
        grips.push({ x: rx, y: ceil - 0.5, z, deck: di });
        pol.push(box(0.012, 0.2, 0.03, rx, ceil - 0.32, z, S.gripsEverywhere ? '#6d7073' : '#3c3f42'));
        pol.push(prep(new THREE.TorusGeometry(0.065, 0.011, 6, 3).rotateZ(Math.PI / 2).rotateY(Math.PI / 2).translate(rx, ceil - 0.47, z), S.grip));
      }
    }
    // speaker grilles, CCTV domes at the front of each deck
    for (let z = z0 + 2; z < z1 - 1; z += 3.2) {
      if (hole && z > hole[2] - 0.2 && z < hole[3] + 0.2) continue;
      lin.push(cyl(0.045, 0.004, 0.0, ceil - 0.002, z, '#a9aca8', 16));
      for (let k = -2; k <= 2; k++) lin.push(box(0.06, 0.002, 0.006, 0, ceil - 0.0045, z + k * 0.014, '#6b6e6b'));
    }
    const dome = (x: number, z: number) => {
      lin.push(cyl(0.065, 0.02, x, ceil - 0.01, z, '#e6e7e3', 16));
      lin.push(prep(new THREE.SphereGeometry(0.05, 14, 7, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2).translate(x, ceil - 0.02, z), '#16181a'));
    };
    dome(0.3, z1 - 0.9);
    if (di === 0) dome(W / 2 - 0.55, (plan.doors[1].z0 + plan.doors[1].z1) / 2);
  });

  // --- floors: the low floor, two steps up to the rear saloon, the top deck round the stairwell
  {
    const fx0 = -iw / 2, fx1 = iw / 2;
    const zA2 = -L / 2 + 0.2, zB2 = zf - 0.2;
    const { z: rz, run } = plan.rear;
    // the lower floor stops at the wheel housings (only the gangway runs between them)
    const lowFloor = (x0: number, x1: number, z0: number, z1: number, y: number) => {
      const cuts = [...new Set(plan.arches.map((a) => `${a.z0},${a.z1}`))].map((k) => k.split(',').map(Number)).sort((p, q) => p[0] - q[0]);
      let at = z0;
      for (const [a0, a1] of cuts) {
        const c0 = Math.max(z0, a0), c1 = Math.min(z1, a1);
        if (c1 <= c0) continue;
        if (c0 > at) floorQuad(flo, x0, x1, at, c0, y);
        floorQuad(flo, -0.37, 0.37, c0, c1, y);
        at = c1;
      }
      if (z1 > at) floorQuad(flo, x0, x1, at, z1, y);
    };
    if (RISE > 0) {
      lowFloor(fx0, fx1, rz, zB2, FLOOR + 0.004);
      lowFloor(fx0, fx1, rz - run, rz, FLOOR + RISE / 2 + 0.004);
      lowFloor(fx0, fx1, zA2, rz - run, FLOOR + RISE + 0.004);
      riser(flo, fx0, fx1, rz, FLOOR, FLOOR + RISE / 2 + 0.004, '#8a8b88');
      riser(flo, fx0, fx1, rz - run, FLOOR + RISE / 2, FLOOR + RISE + 0.004, '#8a8b88');
      edgeX(fx0 + 0.01, fx1 - 0.01, FLOOR + RISE / 2, rz);
      edgeX(fx0 + 0.01, fx1 - 0.01, FLOOR + RISE, rz - run);
      dec.push(decal('nostand', 0.34, 0.057, 0, FLOOR + RISE * 0.75, rz - run + 0.004, 0, 1));
    } else lowFloor(fx0, fx1, zA2, zB2, FLOOR + 0.004);
    if (type === 'single') {
      // inspection covers let into the gangway floor: a slim aluminium frame, two lift rings
      for (const hz of [zf - 3.4, zf - 5.4]) {
        const y = lowerFloorAt(plan, hz) + 0.0055;
        for (const e of [-1, 1]) {
          lin.push(box(0.5, 0.003, 0.012, 0, y, hz + e * 0.3, ALU));
          lin.push(box(0.012, 0.003, 0.612, e * 0.25, y, hz, ALU));
          lin.push(cyl(0.014, 0.003, e * 0.17, y, hz - 0.22, '#8c8f90', 8));
        }
      }
    }
    if (st) {
      const y = lay.decks[1].floor + 0.004;
      const hx0 = st.x0 - 0.04, hx1 = st.x1 + 0.04, hz0 = st.zTop - 0.05, hz1 = st.zBottom + 0.05;
      floorQuad(flo, fx0, fx1, zA2, hz0, y);
      floorQuad(flo, fx0, fx1, hz1, zf - 0.2, y);
      floorQuad(flo, fx0, hx0, hz0, hz1, y);
      floorQuad(flo, hx1, fx1, hz0, hz1, y);
    }
  }
  // wheel-arch casings: dark grey, the seats on top; their gangway edges trimmed
  for (const a of plan.arches) {
    const h = a.y1 - a.y0;
    {
      // open toward the wheel: from outside, the arch shows the tyre in its dark tub (bus/busExterior.ts), not a lid
      const bg = new THREE.BoxGeometry(a.x1 - a.x0, h, a.z1 - a.z0);
      const idx = Array.from(bg.index!.array as ArrayLike<number>);
      idx.splice(a.x0 < 0 ? 6 : 0, 6); // BoxGeometry faces: +x, -x, +y, -y, +z, -z
      bg.setIndex(idx);
      lin.push(prep(bg.translate((a.x0 + a.x1) / 2, a.y0 + h / 2, (a.z0 + a.z1) / 2), '#5d6064'));
    }
    const ex = a.x0 < 0 ? a.x1 : a.x0, nx = a.x0 < 0 ? 1 : -1;
    lin.push(box(0.04, 0.012, a.z1 - a.z0 - 0.02, ex + nx * 0.02, a.y1 + 0.006, (a.z0 + a.z1) / 2, S.sawtooth ? ALU : NOSING));
    if (S.sawtooth) dec.push(...tape(a.z1 - a.z0 - 0.04, 0.045, ex + nx * 0.004, a.y1 - 0.03, (a.z0 + a.z1) / 2, nx, 0));
    else lin.push(box(0.012, 0.035, a.z1 - a.z0 - 0.02, ex + nx * 0.006, a.y1 - 0.017, (a.z0 + a.z1) / 2, NOSING));
  }

  // --- poles, with the yellow STOP boxes at hand height
  const stopBox = (x: number, y: number, z: number, faceX: number, faceZ: number, wc = false) => {
    // box clamped round the pole / on the wall, red push on its aisle face
    const w = faceX !== 0 ? 0.045 : 0.06, d = faceX !== 0 ? 0.06 : 0.045;
    // (an eight-sided prism reads as the rounded moulding at a tenth of the triangles)
    pol.push(prep(new THREE.CylinderGeometry(0.5412, 0.5412, 0.13, 8).rotateY(Math.PI / 8).scale(w, 1, d).translate(x, y, z), wc ? '#0b5cad' : STOP_BOX));
    if (type !== 'double') {
      // the single-decker's: a raised lip round the push's face, a cable gland under it and a small
      // "bus stopping" lamp on top
      const fw = faceX !== 0 ? 0.008 : 0.052, fd = faceX !== 0 ? 0.052 : 0.008;
      const lip = wc ? '#084a8c' : '#d9b82c';
      for (const e of [-1, 1]) {
        pol.push(box(fw, 0.008, fd, x + faceX * (w / 2 + 0.001), y + e * 0.057, z + faceZ * (d / 2 + 0.001), lip));
        pol.push(box(faceX !== 0 ? 0.008 : 0.006, 0.116, faceX !== 0 ? 0.006 : 0.008, x + faceX * (w / 2 + 0.001) + (faceX !== 0 ? 0 : e * 0.027), y, z + faceZ * (d / 2 + 0.001) + (faceX !== 0 ? e * 0.027 : 0), lip));
      }
      pol.push(cyl(0.008, 0.02, x, y - 0.074, z, POLE_FOOT, 6));
      pol.push(prep(new THREE.SphereGeometry(0.009, 6, 3, 0, Math.PI * 2, 0, Math.PI / 2).translate(x, y + 0.065, z), '#b01e2a'));
    }
    dec.push(decal(wc ? 'stopwc' : 'stop', 0.06, 0.12, x + faceX * (w / 2 + 0.002), y, z + faceZ * (d / 2 + 0.002), faceX, faceZ));
  };
  for (const p of plan.poles) {
    const deck = lay.decks[p.deck];
    const fy = deckFloor(p.deck, p.z);
    if (type === 'double' && Math.abs(p.x) < 0.3) {
      // the gangway poles sweep outward at the head into the ceiling rail (as photographed), a clamp where they meet
      const sgn = p.x < 0 ? -1 : 1, yr = deck.ceil - 0.2, yk = deck.ceil - 0.5;
      pol.push(cyl(0.0175, yk - fy, p.x, (yk + fy) / 2, p.z, S.pole, 10));
      pol.push(tube([[p.x, yk - 0.02, p.z], [p.x, yk + 0.1, p.z], [p.x + sgn * 0.05, yk + 0.21, p.z], [sgn * 0.42 - sgn * 0.07, yr - 0.02, p.z], [sgn * 0.42, yr, p.z]], 0.0175, S.pole, 14));
      pol.push(prep(new THREE.CylinderGeometry(0.026, 0.026, 0.05, 8).rotateX(Math.PI / 2).translate(sgn * 0.42, yr, p.z), POLE_FOOT));
    } else {
      pol.push(cyl(0.0175, deck.ceil - fy, p.x, (deck.ceil + fy) / 2, p.z, S.pole, 14));
      pol.push(cyl(0.028, 0.03, p.x, deck.ceil - 0.015, p.z, POLE_FOOT, 12));
    }
    pol.push(cyl(0.03, 0.04, p.x, fy + 0.02, p.z, POLE_FOOT, 12));
    if (p.bell) {
      const wc = p.deck === 0 && Math.abs(p.z - plan.bay.z1) < 0.01 && p.x < 0;
      stopBox(p.x, fy + (wc ? 0.9 : 1.38), p.z + (wc ? 0 : 0.03), 0, wc ? 1 : -1, wc);
      pol.push(cyl(0.024, 0.05, p.x, fy + (wc ? 0.9 : 1.38) - 0.09, p.z, POLE_FOOT, 10));
    }
  }
  // STOP boxes flat on the pillars beside the seats, at shoulder height
  for (const b of plan.benches) {
    if (b.w > 1.2 || b.deck > 1) continue;
    const sx = Math.sign(b.cx);
    stopBox(sx * (xw - 0.03), b.fy + 1.0, b.z + 0.12, -sx, 0);
  }

  // --- seats; priority seats face a modesty board with a rail
  const seatCol = (b: (typeof plan.benches)[number], i: number) => (b.prio ? S.moqPrio : S.moq[(i + Math.round(b.z * 1.25) + (b.cx > 0 ? 1 : 0)) % S.moq.length]);
  for (const b of plan.benches) {
    const n = Math.max(1, Math.round(b.w / 0.43));
    const w = b.w / n;
    for (let i = 0; i < n; i++) {
      const x = b.cx - b.w / 2 + w * (i + 0.5);
      const aisle = Math.abs(b.cx) < 0.05 ? (x < 0 ? 1 : -1) : -Math.sign(b.cx);
      const atAisle = Math.abs(b.cx) >= 0.05 && (aisle > 0 ? i === n - 1 : i === 0);
      seatUnit(inst, hard, x, b.fy, b.floorY, b.z, seatCol(b, i), aisle, !b.plinth && atAisle, w);
    }
    if (b.plinth) {
      // the back row's moulded step (arch seats stand on the arch casings)
      if (b.w > 1.2 && b.fy > b.floorY + 0.05) {
        lin.push(box(b.w + 0.1, b.fy - b.floorY, 0.62, b.cx, (b.fy + b.floorY) / 2, b.z - 0.02, '#5d6064'));
        edgeX(b.cx - b.w / 2 - 0.04, b.cx + b.w / 2 + 0.04, b.fy, b.z + 0.29);
      }
    }
    if (b.prio && b.deck === 0) {
      const first = !plan.benches.some((o) => o !== b && o.prio && Math.sign(o.cx) === Math.sign(b.cx) && o.z > b.z);
      if (first) {
        // the board in front of the first priority pair, a rail on top
        const zb = b.z + 0.5, x0 = b.cx - b.w / 2, x1 = b.cx + b.w / 2 - 0.08;
        lin.push(rbox(x1 - x0, 0.7, 0.03, 0.01, (x0 + x1) / 2, b.floorY + 0.5, zb, '#b5b1a8'));
        pol.push(railX(0.016, x1 - x0 + 0.06, (x0 + x1) / 2, b.floorY + 0.9, zb, S.pole));
      }
      dec.push(decal('priority', 0.2, 0.083, Math.sign(b.cx) * (xw - 0.004), lay.bands[0][0] - 0.12, b.z, -Math.sign(b.cx), 0));
    }
  }
  // no eating or drinking at the front of the lower saloon
  dec.push(decal('noeat', 0.3, 0.1, xw - 0.004, lay.bands[0][0] - 0.2, zf - 3.0, -1, 0));

  // --- the wheelchair bay: mid grey wall, backrest pad, raspberry tip-up seat, rail, blue signs, floor mark
  {
    const bay = plan.bay;
    const zc = (bay.z0 + bay.z1) / 2;
    const zl = bay.z1 - bay.z0;
    lin.push(box(0.012, lay.bands[0][0] + 0.09 - FLOOR, zl, -xw + 0.006, (lay.bands[0][0] + 0.09 + FLOOR) / 2, zc, CAB_GREY));
    lin.push(rbox(0.1, 0.5, 0.36, 0.04, -xw + 0.06, FLOOR + 0.95, zc + 0.28, '#3d4a5c'));
    foldedSeat(sea, hard, -xw + 0.04, FLOOR, zc - 0.32, S.moqPrio);
    pol.push(railZ(0.016, zl - 0.15, -xw + 0.08, FLOOR + 0.85, zc, S.pole));
    for (const z of [bay.z0 + 0.1, bay.z1 - 0.1]) pol.push(railX(0.014, 0.08, -xw + 0.04, FLOOR + 0.85, z, S.pole));
    dec.push(decal('wheelchair', 0.17, 0.17, -xw + 0.014, FLOOR + 1.32, zc + 0.28, 1, 0));
    dec.push(decal('stroller', 0.17, 0.17, -xw + 0.014, FLOOR + 1.32, zc + 0.05, 1, 0));
    dec.push(decal('wcfloor', 0.6, 0.6, (bay.x0 + bay.x1) / 2 + 0.05, FLOOR + 0.008, zc, 0, 0, true));
  }

  // --- driver's cab: dais, dashboard, binnacle, wheel, seat, the glazed partition framed in tube
  {
    const c = plan.cab;
    const f = FLOOR;
    const dashTop = lay.screens[0][0] - 0.04;
    lin.push(box(c.x1 - c.x0 - 0.06, CAB_FLOOR - f, c.z1 - c.z0 - 0.25, (c.x0 + c.x1) / 2, (CAB_FLOOR + f) / 2, (c.z0 + c.z1) / 2 - 0.12, '#4a4e52'));
    floorQuad(flo, c.x0 + 0.04, c.x1 - 0.04, c.z0 + 0.02, c.z1 - 0.3, CAB_FLOOR + 0.004, '#6a6c6c');
    lin.push(rbox(W - 0.24, dashTop - f, 0.46, 0.05, 0, (dashTop + f) / 2, zf - 0.28, DASH));
    lin.push(rbox(0.74, 0.18, 0.4, 0.05, -0.55, dashTop + 0.04, zf - 0.46, '#24282c'));
    glo.push(box(0.42, 0.11, 0.01, -0.55, dashTop + 0.1, zf - 0.666, '#123247'));
    // The wheel, column, stalks and pedals are the shared cockpit (vehicles/cockpit.ts, added in addBusInterior):
    // a bus wheel sits low and nearly flat over the captain's lap, on a column raked back from the floor.
    {
      // the captain's air-suspension seat: pedestal with a rubber gaiter, cushion with raised bolsters, a tall
      // back with side wings and a headrest, the fold-up armrest on the gangway side
      const sx = plan.driverSeat.x, sy = plan.driverSeat.y, sz = plan.driverSeat.z;
      const cloth = '#23272c', frame = '#15171a';
      lin.push(box(0.34, 0.06, 0.4, sx, CAB_FLOOR + 0.03, sz - 0.02, frame));
      for (let k = 0; k < 4; k++) lin.push(rbox(0.3 - (k % 2) * 0.03, 0.055, 0.36 - (k % 2) * 0.03, 0.02, sx, CAB_FLOOR + 0.09 + k * 0.055, sz - 0.02, '#0e0f10'));
      lin.push(rbox(0.46, 0.05, 0.46, 0.02, sx, sy - 0.1, sz - 0.01, frame));
      lin.push(rbox(0.47, 0.1, 0.47, 0.045, sx, sy - 0.03, sz, cloth, 3));
      for (const k of [-1, 1]) lin.push(rbox(0.07, 0.07, 0.4, 0.03, sx + k * 0.215, sy + 0.01, sz + 0.01, cloth, 2));
      lin.push(prep(new RoundedBoxGeometry(0.46, 0.62, 0.1, 3, 0.045).rotateX(-0.12).translate(sx, sy + 0.36, sz - 0.275), cloth));
      for (const k of [-1, 1]) lin.push(prep(new RoundedBoxGeometry(0.07, 0.5, 0.12, 2, 0.03).rotateX(-0.12).translate(sx + k * 0.215, sy + 0.34, sz - 0.25), cloth));
      lin.push(prep(new RoundedBoxGeometry(0.26, 0.2, 0.09, 3, 0.04).rotateX(-0.08).translate(sx, sy + 0.79, sz - 0.335), cloth));
      for (const k of [-1, 1]) lin.push(cyl(0.008, 0.1, sx + k * 0.07, sy + 0.68, sz - 0.325, '#9aa0a6', 6));
      lin.push(rbox(0.055, 0.045, 0.3, 0.02, sx + 0.27, sy + 0.2, sz - 0.08, frame, 2));
      lin.push(box(0.46, 0.03, 0.03, sx, sy - 0.11, sz + 0.23, '#2f3338'));
      // seat-belt reel on the offside pillar and the buckle stalk
      lin.push(box(0.05, 0.09, 0.07, sx - 0.3, sy + 0.02, sz - 0.2, '#101112'));
      lin.push(box(0.03, 0.12, 0.02, sx + 0.25, sy + 0.0, sz - 0.14, '#b0201f'));
    }
    {
      // instrument binnacle behind the wheel: hooded cluster with two round dials and a centre display, switch
      // banks either side angled at the captain, the ticket machine / driver's display unit on an arm, a
      // handbrake valve and door buttons on the offside console
      const bx = plan.driverSeat.x, by = dashTop + 0.02, bz = zf - 0.62;
      lin.push(prep(new RoundedBoxGeometry(0.56, 0.2, 0.24, 2, 0.04).rotateX(0.5).translate(bx, by + 0.1, bz), '#191b1e'));
      lin.push(prep(new RoundedBoxGeometry(0.6, 0.03, 0.2, 2, 0.012).rotateX(0.12).translate(bx, by + 0.215, bz - 0.03), '#101113'));
      for (const k of [-1, 1]) {
        lin.push(prep(new THREE.CylinderGeometry(0.062, 0.062, 0.012, 24).rotateX(Math.PI / 2 + 0.5).translate(bx + k * 0.15, by + 0.115, bz - 0.125), '#07080a'));
        lin.push(prep(new THREE.TorusGeometry(0.063, 0.005, 6, 24).rotateX(0.5).translate(bx + k * 0.15, by + 0.118, bz - 0.131), '#8b9198'));
        glo.push(prep(new THREE.BoxGeometry(0.004, 0.05, 0.002).translate(0, 0.02, 0).rotateZ(k * 0.9).rotateX(0.5).translate(bx + k * 0.15, by + 0.118, bz - 0.134), '#ff5a2a'));
        lin.push(prep(new RoundedBoxGeometry(0.2, 0.16, 0.2, 2, 0.03).rotateX(0.45).rotateY(-k * 0.5).translate(bx + k * 0.4, by + 0.07, bz + 0.02), '#1d2023'));
        for (let r = 0; r < 2; r++) for (let q = 0; q < 4; q++) {
          const sw = prep(new THREE.BoxGeometry(0.03, 0.022, 0.012).translate(-0.06 + q * 0.04, 0.03 - r * 0.045, -0.106).rotateX(0.45).rotateY(-k * 0.5).translate(bx + k * 0.4, by + 0.07, bz + 0.02), (r + q + (k > 0 ? 1 : 0)) % 5 === 0 ? '#c9302c' : (r + q) % 3 === 0 ? '#d9a521' : '#3b4046');
          lin.push(sw);
        }
      }
      glo.push(prep(new THREE.PlaneGeometry(0.1, 0.07).rotateY(Math.PI).rotateX(0.5).translate(bx, by + 0.118, bz - 0.133), '#16425c'));
      // driver's display unit (ticketing): screen on a stalk to the left of the binnacle, facing the captain
      const tx = bx + 0.47, ty = by + 0.3, tz = zf - 0.5;
      pol.push(cyl(0.014, 0.26, tx, by + 0.15, tz + 0.03, POLE_FOOT, 8));
      lin.push(prep(new RoundedBoxGeometry(0.24, 0.17, 0.045, 2, 0.015).rotateX(0.2).rotateY(-0.45).translate(tx, ty, tz), '#16181b'));
      glo.push(prep(new THREE.PlaneGeometry(0.2, 0.13).rotateY(Math.PI).translate(0, 0, -0.024).rotateX(0.2).rotateY(-0.45).translate(tx, ty, tz), '#1d5f86'));
      // offside console under the driver's window: park-brake valve, door buttons, the microphone
      const ox = -W / 2 + 0.2;
      lin.push(rbox(0.22, 0.5, 0.95, 0.03, ox, CAB_FLOOR + 0.25, zf - 1.15, '#2a2d31', 2));
      lin.push(rbox(0.2, 0.03, 0.9, 0.012, ox, CAB_FLOOR + 0.51, zf - 1.15, '#17191b', 2));
      lin.push(cyl(0.012, 0.09, ox, CAB_FLOOR + 0.57, zf - 0.95, '#1a1a1a', 8));
      lin.push(prep(new THREE.SphereGeometry(0.026, 12, 8).translate(ox, CAB_FLOOR + 0.63, zf - 0.95), '#d2a41c'));
      for (let q = 0; q < 3; q++) {
        lin.push(cyl(0.019, 0.02, ox, CAB_FLOOR + 0.535, zf - 1.12 - q * 0.07, '#111213', 12));
        glo.push(prep(new THREE.CylinderGeometry(0.014, 0.014, 0.008, 12).translate(ox, CAB_FLOOR + 0.548, zf - 1.12 - q * 0.07), q === 2 ? '#d63a2f' : '#33b35a'));
      }
      // sun visor blind rolled at the head of the screen, and the interior mirror for the saloon
      lin.push(railX(0.03, 1.0, bx + 0.05, lay.screens[0][1] - 0.06, zf - 0.2, '#1a1b1d'));
      lin.push(prep(new RoundedBoxGeometry(0.34, 0.14, 0.025, 2, 0.01).rotateX(-0.25).translate(bx + 0.42, lay.screens[0][1] - 0.2, zf - 0.34), '#111214'));
    }
    // partition along the gangway: solid lower panel, clear screen above, framed in tube to the ceiling
    const px = c.x1 - 0.02, pz0 = c.z0 + 0.04, pz1 = zf - 0.55;
    const yGlass = f + 0.95, yTop = lay.decks[0].ceil - 0.03;
    lin.push(box(0.03, yGlass - f, pz1 - pz0, px, (f + yGlass) / 2, (pz0 + pz1) / 2, '#9a9d9e'));
    gla.push(prep(new THREE.PlaneGeometry(pz1 - pz0, yTop - yGlass).rotateY(Math.PI / 2).translate(px, (yGlass + yTop) / 2, (pz0 + pz1) / 2), '#ffffff'));
    pol.push(railZ(0.02, pz1 - pz0, px + 0.02, yGlass, (pz0 + pz1) / 2, S.pole));
    pol.push(railZ(0.02, pz1 - pz0, px + 0.02, yTop - 0.08, (pz0 + pz1) / 2, S.pole));
    for (const z of [pz0, pz1]) pol.push(cyl(0.02, yTop - f, px + 0.02, (yTop + f) / 2, z, S.pole, 12));
    // across the back of the cab: solid panel, clear upper screen
    const bx0 = c.x0 + 0.05, bx1 = px;
    lin.push(box(bx1 - bx0, yGlass - f, 0.03, (bx0 + bx1) / 2, (f + yGlass) / 2, c.z0 + 0.02, '#9a9d9e'));
    gla.push(prep(new THREE.PlaneGeometry(bx1 - bx0, yTop - yGlass).translate((bx0 + bx1) / 2, (yGlass + yTop) / 2, c.z0 + 0.02), '#ffffff'));
    pol.push(railX(0.02, bx1 - bx0, (bx0 + bx1) / 2, yGlass, c.z0 + 0.04, S.pole));
    // the fare console by the front door (grey / stainless), the reader on it
    lin.push(rbox(0.26, 0.95, 0.36, 0.03, px + 0.15, f + 0.48, zf - 1.2, '#7d8183'));
    lin.push(rbox(0.3, 0.04, 0.4, 0.015, px + 0.15, f + 0.97, zf - 1.2, '#b9bcbd'));
    dec.push(decal('hold', 0.18, 0.09, px + 0.016, f + 0.62, (pz0 + pz1) / 2 - 0.25, 1, 0));
    dec.push(decal('cctv', 0.2, 0.075, px + 0.016, f + 0.78, (pz0 + pz1) / 2 - 0.25, 1, 0));
  }
  // SimplyGo readers: teal body with its LCD and tap pad, angled to the door; at the exit on an arm off the pole
  for (const [x, y, z] of plan.readers) {
    const atCab = x < 0.5;
    const face = 1; // both face the kerb side: the front door from the console, the exit door from the pole
    const tilt = atCab ? 0.25 : 0.15;
    lin.push(prep(new RoundedBoxGeometry(0.07, 0.21, 0.13, 3, 0.02).rotateZ(-face * tilt).translate(x, y, z), TEAL));
    const fg = decal('tap', 0.11, 0.165, 0, 0, 0, face, 0);
    fg.rotateZ(-face * tilt);
    fg.translate(x + face * 0.037, y, z);
    dec.push(fg);
    if (!atCab) {
      // short arm to the exit door's pole, and the black box beside the door
      pol.push(railZ(0.012, 0.22, x, y - 0.12, z - 0.12, POLE_FOOT));
      lin.push(rbox(0.1, 0.26, 0.16, 0.015, W / 2 - 0.12, FLOOR + 1.1, plan.doors[1].z0 - 0.2, '#1e1e1e'));
      dec.push(decal('tapout', 0.22, 0.083, xw - 0.004, lay.bands[0][0] - 0.12, z + 0.35, -1, 0));
    } else lin.push(cyl(0.02, y - 0.1 - (FLOOR + 0.97), x, (y - 0.1 + FLOOR + 0.97) / 2, z, POLE_FOOT, 10));
  }

  // --- double-decker staircase: straight offside flight against the glazing, charcoal treads with
  // aluminium nosings, handrails both sides, the enclosure panel to the gangway, the moulded well upstairs
  if (st) {
    const f0 = lay.decks[0].floor, f1 = lay.decks[1].floor;
    const n = st.steps;
    const run = (st.zBottom - st.zTop) / (n + 1);
    const sw = st.x1 - st.x0, scx = (st.x0 + st.x1) / 2;
    const rise = (f1 - f0) / n;
    for (let k = 1; k <= n; k++) {
      const y = f0 + rise * k;
      const z = st.zBottom - run * (k + 0.5);
      floorQuad(flo, st.x0, st.x1, z - run / 2, z + run / 2, y + 0.002, '#4a4c4e');
      riser(flo, st.x0, st.x1, z + run / 2, y - rise, y + 0.002, '#3a3c3e');
      lin.push(box(sw, 0.014, 0.05, scx, y + 0.009, z + run / 2 - 0.025, ALU));
      lin.push(box(sw, 0.03, 0.01, scx, y - 0.012, z + run / 2 + 0.006, ALU));
    }
    const zl = st.zBottom - st.zTop;
    // the soffit under the flight
    const soffit = new THREE.PlaneGeometry(sw + 0.1, Math.hypot(zl, f1 - f0)).rotateX(Math.PI / 2 + Math.atan2(f1 - f0, zl)).translate(scx, (f0 + f1) / 2 - 0.12, (st.zBottom + st.zTop) / 2);
    lin.push(prep(soffit, LINING));
    // the enclosure on the gangway side, stepped to follow the flight up to the deck
    const ex = st.x1 + 0.09;
    {
      // one moulded panel whose top edge runs up with the flight to the ceiling, its edge rounded over
      const c0 = lay.decks[0].ceil;
      const top = (z: number) => Math.min(c0, f0 + (f1 - f0) * ((st.zBottom - z) / zl) + 0.95);
      const zKnee = st.zBottom - (zl * (c0 - f0 - 0.95)) / (f1 - f0);
      const sh = new THREE.Shape();
      sh.moveTo(st.zTop, f0);
      sh.lineTo(st.zBottom - 0.06, f0);
      sh.lineTo(st.zBottom, f0 + 0.06);
      sh.lineTo(st.zBottom, top(st.zBottom) - 0.05);
      sh.quadraticCurveTo(st.zBottom, top(st.zBottom), st.zBottom - 0.08, top(st.zBottom - 0.08));
      sh.lineTo(zKnee, c0);
      sh.lineTo(st.zTop, c0);
      sh.closePath();
      const panel = new THREE.ExtrudeGeometry(sh, { depth: 0.04, bevelEnabled: true, bevelThickness: 0.008, bevelSize: 0.008, bevelSegments: 2, curveSegments: 6 });
      // the shape is drawn in (z, y): turn it to stand along the bus
      panel.rotateY(-Math.PI / 2).translate(ex + 0.02, 0, 0);
      lin.push(prep(panel, CAB_GREY));
    }
    lin.push(box(sw + 0.24, lay.decks[0].ceil - f0, 0.04, scx + 0.06, (lay.decks[0].ceil + f0) / 2, st.zTop - 0.06, CAB_GREY));
    // the offside glazing beside the flight is window: an inner sill rail runs up with it
    pol.push(tube([[st.x1 + 0.04, f0 + 0.95, st.zBottom + 0.05], [st.x1 + 0.04, f1 + 0.95, st.zTop + 0.05]], 0.017, S.pole, 6));
    pol.push(tube([[st.x0 + 0.04, f0 + 0.9, st.zBottom - 0.2], [st.x0 + 0.04, f1 + 0.9, st.zTop - 0.05]], 0.017, S.pole, 6));
    for (let k = 1; k < 4; k++) {
      const t = k / 4, zz = st.zBottom - 0.2 - (st.zBottom - 0.2 - st.zTop + 0.05) * t;
      pol.push(railX(0.01, 0.06, st.x0 + 0.01, f0 + 0.9 + (f1 - f0) * t, zz, POLE_FOOT));
    }
    dec.push(decal('hold', 0.2, 0.1, ex + 0.022, f0 + 1.45, st.zBottom - 0.35, 1, 0));
    // the stairwell upstairs: a grey moulded well with a rounded top edge, the guard rail above it
    const wellCol = '#9c9e9c';
    lin.push(rbox(0.07, 0.9, zl, 0.03, st.x1 + 0.09, f1 + 0.45, (st.zBottom + st.zTop) / 2 - 0.0, wellCol, 3));
    lin.push(rbox(sw + 0.24, 0.9, 0.07, 0.03, scx + 0.06, f1 + 0.45, st.zBottom + 0.09, wellCol, 3));
    pol.push(railZ(0.017, zl, st.x1 + 0.09, f1 + 1.02, (st.zBottom + st.zTop) / 2, S.pole));
    pol.push(railX(0.017, sw + 0.2, scx + 0.06, f1 + 1.02, st.zBottom + 0.09, S.pole));
    for (const z of [st.zTop + 0.3, (st.zBottom + st.zTop) / 2, st.zBottom - 0.1]) pol.push(cyl(0.012, 0.1, st.x1 + 0.09, f1 + 0.95, z, S.pole, 8));
    pol.push(cyl(0.0175, lay.decks[1].ceil - f1, st.x1 + 0.09, (lay.decks[1].ceil + f1) / 2, st.zTop + 0.05, S.pole, 14));
    stopBox(st.x1 + 0.09, f1 + 1.35, st.zTop + 0.05 + 0.03, 0, -1);
    // CCTV dome and the convex mirror over the head of the stairs
    lin.push(cyl(0.065, 0.02, scx, lay.decks[1].ceil - 0.01, st.zTop - 0.3, '#e6e7e3', 16));
    lin.push(prep(new THREE.SphereGeometry(0.05, 14, 7, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2).translate(scx, lay.decks[1].ceil - 0.02, st.zTop - 0.3), '#16181a'));
    // upper front: the ledge under the panoramic window, the guard bar on stubs, the front centre pole
    const uf = f1;
    lin.push(rbox(W - 0.3, 0.42, 0.26, 0.05, 0, uf + 0.21, zf - 0.21, type === 'double' ? '#26282b' : '#d0d2ce'));
    pol.push(railX(0.018, W - 0.34, 0, uf + 0.76, zf - 0.34, S.pole));
    for (const x of [-0.85, -0.3, 0.3, 0.85]) pol.push(cyl(0.014, 0.34, x, uf + 0.59, zf - 0.34, S.pole, 10));
    pol.push(cyl(0.0175, lay.decks[1].ceil - uf, 0, (lay.decks[1].ceil + uf) / 2, zf - 0.36, S.pole, 14));
    stopBox(0, uf + 1.35, zf - 0.36 - 0.03, 0, -1);
  }
  // housings for the screens (the lit faces are the per-bus display meshes)
  for (const s of screenSpots(type)) {
    if (s.kind === 'led') {
      // the lozenge bezel in the bulkhead over the windscreen
      const shape = new THREE.Shape();
      const hw = s.w / 2 + 0.06, hh = s.h / 2 + 0.05;
      shape.moveTo(-hw, -hh * 0.2);
      shape.lineTo(-hw + 0.12, -hh);
      shape.lineTo(hw - 0.12, -hh);
      shape.lineTo(hw, -hh * 0.2);
      shape.lineTo(hw - 0.06, hh);
      shape.lineTo(-hw + 0.06, hh);
      shape.closePath();
      const bez = new THREE.ExtrudeGeometry(shape, { depth: 0.05, bevelEnabled: true, bevelThickness: 0.015, bevelSize: 0.015, bevelSegments: 2 });
      lin.push(prep(bez.translate(s.x, s.y, s.z + 0.012), '#e9ebe7'));
      // the bulkhead it sits in, from the ceiling down to the window head
      lin.push(box(W - 0.2, 0.24, 0.08, 0, s.y + 0.02, s.z + 0.07, '#e9ebe7'));
      dec.push(decal('fleet', 0.16, 0.04, s.x, s.y - s.h / 2 + 0.005, s.z - 0.009, 0, -1));
      lin.push(prep(new THREE.SphereGeometry(0.045, 14, 7, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2).translate(s.x, s.y - s.h / 2 - 0.06, s.z + 0.02), '#16181a'));
    } else {
      // the TFT in a white frame on two drop rods
      lin.push(rbox(s.w + 0.07, s.h + 0.07, 0.06, 0.02, s.x, s.y, s.z + 0.035, '#eef0ed'));
      if (s.drop > 0) for (const dx of [-s.w / 3, s.w / 3]) lin.push(cyl(0.012, s.drop, s.x + dx, s.y + s.h / 2 + s.drop / 2, s.z + 0.035, '#9ea1a0', 6));
    }
  }
  // the back of the destination box over the windscreen
  lin.push(box(1.5, 0.3, 0.12, 0.1, lay.decks[0].ceil - 0.12, zf - 0.28, type === 'double' ? '#26282b' : '#d0d2ce'));
  lin.push(...hard);

  const merge = (parts: G[]) => {
    const g = mergeGeometries(parts)!;
    domeDeform(g, type, 0.035);
    return g;
  };
  const out: CabinGeos = {
    lining: merge(lin),
    ceiling: merge(cei),
    poles: merge(pol),
    seats: merge(sea),
    seatInst: inst,
    floor: merge(flo),
    decals: merge(dec),
    glow: merge(glo),
    glass: merge(gla),
  };
  cabins.set(type, out);
  return out;
}

/** Where the per-bus screens hang (bus/busSpec.ts plans them, so the camera keeps out of them). */
function screenSpots(type: BusType) {
  return busPlan(type).screens;
}

/** Split [a, b] around the given cuts. */
function segmentsAvoiding(a: number, b: number, cuts: [number, number][]) {
  const out: [number, number][] = [];
  let at = a;
  for (const [c0, c1] of [...cuts].sort((p, q) => p[0] - q[0])) {
    if (c1 <= at || c0 >= b) continue;
    if (c0 > at) out.push([at, c0]);
    at = Math.max(at, c1);
  }
  if (b > at) out.push([at, b]);
  return out;
}

/** Instance buffers per bus type (shared by every bus of the type). */
const seatBufs = new Map<BusType, { n: number; matrix: THREE.InstancedBufferAttribute; color: THREE.InstancedBufferAttribute }>();
function seatInstances(type: BusType, list: SeatInst[]) {
  let got = seatBufs.get(type);
  if (got) return got;
  const n = list.length;
  const matrix = new THREE.InstancedBufferAttribute(new Float32Array(n * 16), 16);
  const color = new THREE.InstancedBufferAttribute(new Float32Array(n * 3), 3);
  const m4 = new THREE.Matrix4();
  const c = new THREE.Color();
  list.forEach((s, i) => {
    m4.makeScale(s.sx, 1, 1).setPosition(s.x, s.y, s.z);
    m4.toArray(matrix.array as Float32Array, i * 16);
    c.set(s.col).toArray(color.array as Float32Array, i * 3);
  });
  got = { n, matrix, color };
  seatBufs.set(type, got);
  return got;
}

/** The next-stop displays (the TFT, and the amber LED board upstairs), per bus. */
export interface BusScreens {
  setNextStop(en: string, zh: string, stopping: boolean): void;
}

/** Build the cabin into a bus group. Returns the per-bus screens. */
export function addBusInterior(group: THREE.Group, type: BusType, route: { no: string; dest: string }): BusScreens {
  const m = materials(type);
  const geo = cabinGeometry(type);
  // everything inside goes in one group, so the whole cabin can be dropped with distance (bus/busRide.ts)
  const inner = new THREE.Group();
  inner.name = 'busInterior';
  group.add(inner);
  const add = (g: G, mat: THREE.Material, name: string, receive = false) => {
    const mesh = new THREE.Mesh(g, mat);
    mesh.name = name;
    // only the floor takes the sun patches through the windows: the roof's own shadow over the rest of the
    // cabin is noise at this range (soft-shadow dither), the fill and the strips light it instead
    mesh.receiveShadow = receive;
    mesh.castShadow = false;
    inner.add(mesh);
    return mesh;
  };
  add(geo.lining, m.lining, 'busCabin');
  add(geo.ceiling, m.ceiling, 'busCeiling');
  add(geo.poles, m.poles, 'busPoles');
  add(geo.floor, m.floor, 'busFloor', true);
  add(geo.seats, m.seats, 'busSeatsFolded');
  // the seats: one instanced pad (the moquette colour per instance) and one instanced shell
  const si = seatInstances(type, geo.seatInst);
  // both types carry the moulded seat shaped from photographs (bus/busSeatsDouble.ts): one-piece shell with
  // a recessed back panel, waisted back pad, dished cushion, the broad handle across the head; each type
  // keeps its own moquette and colours (per instance)
  const pads = new THREE.InstancedMesh(ddSeatPadGeometry(), m.seats, si.n);
  const shells = new THREE.InstancedMesh(ddSeatShellGeometry(SHELL, HANDLE), m.lining, si.n);
  pads.instanceMatrix = si.matrix;
  pads.instanceColor = si.color;
  shells.instanceMatrix = si.matrix;
  for (const [mesh, name] of [[pads, 'busSeats'], [shells, 'busSeatShells']] as const) {
    mesh.name = name;
    mesh.castShadow = mesh.receiveShadow = false;
    mesh.computeBoundingSphere();
    inner.add(mesh);
  }
  add(geo.decals, m.decals, 'busSigns');
  add(geo.glow, m.glow, 'busLights');
  add(geo.glass, m.glass, 'busCabGlass').renderOrder = 1;
  // the driving position: static column, stalks and pedals; the wheel is its own node and turns
  {
    const plan = busPlan(type);
    const spec = { kind: 'bus' as const, hip: new THREE.Vector3(plan.driverSeat.x, plan.driverSeat.y + 0.06, plan.driverSeat.z), floorY: CAB_FLOOR };
    add(cockpitStaticGeometry(spec, 'bus-' + type), paletteMaterial(), 'busCockpit');
    addCockpit(group, spec, inner);
  }
  // the destination box's back carries a small amber repeater of the route, facing the passengers
  const lay = LAYOUT[type];
  const { L } = BUS_DIMS[type];
  const led = new THREE.Mesh(new THREE.PlaneGeometry(0.9, 0.14), new THREE.MeshBasicMaterial({ map: ledTexture(route.no, route.dest), toneMapped: false }));
  led.position.set(0.1, lay.decks[0].ceil - 0.13, L / 2 - 0.35);
  led.rotation.y = Math.PI;
  inner.add(led);
  // next-stop displays: the TFT (placed by busSpec), the LED board upstairs
  const tft = document.createElement('canvas');
  tft.width = 640;
  tft.height = 228;
  const tftTex = new THREE.CanvasTexture(tft);
  tftTex.colorSpace = THREE.SRGBColorSpace;
  tftTex.anisotropy = 4;
  const ledC = document.createElement('canvas');
  ledC.width = 640;
  ledC.height = 128;
  const ledTex = new THREE.CanvasTexture(ledC);
  ledTex.colorSpace = THREE.SRGBColorSpace;
  for (const s of screenSpots(type)) {
    const tex = s.kind === 'tft' ? tftTex : ledTex;
    const scr = new THREE.Mesh(new THREE.PlaneGeometry(s.w, s.h), new THREE.MeshBasicMaterial({ map: tex, toneMapped: false }));
    scr.position.set(s.x, s.y, s.z);
    scr.rotation.y = Math.PI;
    scr.name = 'busNextStop';
    inner.add(scr);
  }
  const hasLed = lay.decks.length > 1;
  let last = '';
  const screens: BusScreens = {
    setNextStop(en, zh, stopping) {
      const key = `${en}|${zh}|${stopping}`;
      if (key === last) return;
      last = key;
      drawTft(tft, route, en, zh, stopping);
      tftTex.needsUpdate = true;
      if (hasLed) {
        drawLedBoard(ledC, route, en, zh, stopping);
        ledTex.needsUpdate = true;
      }
    },
  };
  screens.setNextStop('Maxwell Stn Exit 2', '麦士威地铁站', false);
  return screens;
}

/** The TFT: white frame, the green route disc and destination, then the next stop in Chinese and English. */
function drawTft(c: HTMLCanvasElement, route: { no: string; dest: string }, en: string, zh: string, stopping: boolean) {
  const ctx = c.getContext('2d')!;
  const W = c.width, H = c.height;
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = '#eef3f1';
  ctx.fillRect(0, 0, W, 62);
  ctx.fillStyle = '#1b8a3c';
  ctx.beginPath();
  ctx.arc(40, 31, 25, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#fff';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = "800 24px 'Helvetica Neue', Arial, sans-serif";
  ctx.fillText(route.no, 40, 32);
  ctx.textAlign = 'left';
  ctx.fillStyle = '#4b5359';
  ctx.font = "500 20px 'Helvetica Neue', Arial, sans-serif";
  ctx.fillText('Destination:', 76, 20);
  ctx.fillStyle = '#111';
  ctx.font = "700 26px 'Helvetica Neue', Arial, sans-serif";
  ctx.fillText(route.dest, 76, 45, 440);
  const now = new Date();
  ctx.textAlign = 'right';
  ctx.fillStyle = '#4b5359';
  ctx.font = "600 22px 'Helvetica Neue', Arial, sans-serif";
  ctx.fillText(`${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`, W - 14, 31);
  // the route line with the next stop's disc
  ctx.fillStyle = '#1b8a3c';
  ctx.fillRect(44, 62, 8, H - 62);
  ctx.beginPath();
  ctx.arc(48, 126, 26, 0, Math.PI * 2);
  ctx.fillStyle = stopping ? '#c4161c' : '#1b8a3c';
  ctx.fill();
  ctx.fillStyle = '#fff';
  ctx.textAlign = 'center';
  ctx.font = "800 15px 'Helvetica Neue', Arial, sans-serif";
  ctx.fillText(stopping ? 'STOP' : 'NEXT', 48, 127);
  ctx.textAlign = 'left';
  ctx.fillStyle = stopping ? '#c4161c' : '#1b8a3c';
  ctx.font = "700 22px 'PingFang SC', 'Noto Sans SC', Arial, sans-serif";
  ctx.fillText(stopping ? '下一站停车 · Bus stopping' : '下一站 · Next stop', 90, 82, W - 110);
  ctx.fillStyle = '#101418';
  ctx.font = "700 46px 'PingFang SC', 'Noto Sans SC', sans-serif";
  ctx.fillText(zh, 90, 128, W - 110);
  ctx.fillStyle = '#0e3f66';
  ctx.font = "700 34px 'Helvetica Neue', Arial, sans-serif";
  ctx.fillText(en, 90, 182, W - 110);
  ctx.fillStyle = '#d9dedb';
  ctx.fillRect(0, H - 6, W, 6);
}

/** Amber LED dot-matrix board (upper deck): route and destination, then NEXT» the stop in both scripts. */
function drawLedBoard(c: HTMLCanvasElement, route: { no: string; dest: string }, en: string, zh: string, stopping: boolean) {
  const ctx = c.getContext('2d')!;
  const W = c.width, H = c.height;
  ctx.fillStyle = '#0b0805';
  ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = '#ffa020';
  ctx.shadowColor = '#ff8a00';
  ctx.shadowBlur = 5;
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';
  ctx.font = "800 38px 'Arial Narrow', Arial, sans-serif";
  ctx.fillText(`${route.no} ${route.dest}`, 16, 32, W - 32);
  ctx.font = "700 34px 'PingFang SC', 'Arial Narrow', Arial, sans-serif";
  ctx.fillText(`${stopping ? 'STOP»' : 'NEXT»'} ${en}  ${zh}`, 16, 90, W - 32);
  ctx.shadowBlur = 0;
  ctx.fillStyle = 'rgba(0,0,0,0.55)';
  for (let y = 0; y < H; y += 4) ctx.fillRect(0, y, W, 2);
  for (let x = 0; x < W; x += 4) ctx.fillRect(x, 0, 2, H);
}

function ledTexture(no: string, dest: string) {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 80;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#080604';
  ctx.fillRect(0, 0, 512, 80);
  ctx.fillStyle = '#ffa21a';
  ctx.shadowColor = '#ff8a00';
  ctx.shadowBlur = 6;
  ctx.font = "900 54px 'Arial Narrow', Arial, sans-serif";
  ctx.textBaseline = 'middle';
  ctx.fillText(no, 12, 42);
  ctx.font = "700 30px 'Arial Narrow', Arial, sans-serif";
  ctx.fillText(dest, 130, 42, 370);
  ctx.shadowBlur = 0;
  ctx.fillStyle = 'rgba(0,0,0,0.5)';
  for (let y = 0; y < 80; y += 4) ctx.fillRect(0, y, 512, 1);
  for (let x = 0; x < 512; x += 4) ctx.fillRect(x, 0, 1, 80);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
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
let leafGlassDark: THREE.MeshPhysicalMaterial | null = null;
export function addBusDoors(group: THREE.Group, type: BusType): BusDoors {
  const { L, W } = BUS_DIMS[type];
  const lay = LAYOUT[type];
  leafFrameMat ??= new THREE.MeshStandardMaterial({ color: '#141618', roughness: 0.5, metalness: 0.3 });
  leafGlassMat ??= new THREE.MeshPhysicalMaterial({ color: '#10161a', roughness: 0.03, transparent: true, opacity: 0.55, depthWrite: false, side: THREE.DoubleSide, clearcoat: 1 });
  // the door glass carries the same dark tint as the saloon glazing (as photographed on both types)
  leafGlassDark ??= new THREE.MeshPhysicalMaterial({ color: '#0a0e11', roughness: 0.03, transparent: true, opacity: 0.8, depthWrite: false, side: THREE.DoubleSide, clearcoat: 1 });
  const leafGlass = leafGlassDark;
  const y0 = 0.3, y1 = lay.doorTop - 0.02;
  const leaves: { g: THREE.Group; dir: number; w: number }[][] = [];
  lay.doors.forEach(([d0, d1]) => {
    const z0 = L / 2 - d1, z1 = L / 2 - d0;
    const w = (z1 - z0) / 2;
    const pair: { g: THREE.Group; dir: number; w: number }[] = [];
    for (const dir of [1, -1]) {
      const g = new THREE.Group();
      const frame = new THREE.Mesh(leafFrameGeometry(w, y1 - y0), leafFrameMat!);
      // glazed nearly full height, as on the photographed fleet: slim rails, a low kick rail
      const glass = new THREE.Mesh(new THREE.PlaneGeometry(w - 0.1, y1 - y0 - 0.22).rotateY(Math.PI / 2).translate(0, 0.05, 0), leafGlass);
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
    new THREE.BoxGeometry(t, 0.06, w).translate(0, h / 2 - 0.03, 0),
    new THREE.BoxGeometry(t, 0.16, w).translate(0, -h / 2 + 0.08, 0),
    new THREE.BoxGeometry(t, h, 0.05).translate(0, 0, w / 2 - 0.025),
    new THREE.BoxGeometry(t, h, 0.05).translate(0, 0, -w / 2 + 0.025),
    // rubber meeting edge and the inside grab bar on its two stand-offs
    new THREE.BoxGeometry(t + 0.012, h - 0.02, 0.016).translate(0, 0, w / 2 - 0.004),
    new THREE.CylinderGeometry(0.014, 0.014, h * 0.6, 8).translate(-0.05, 0.02, 0),
    new THREE.CylinderGeometry(0.008, 0.008, 0.05, 6).rotateZ(Math.PI / 2).translate(-0.025, 0.02 + h * 0.28, 0),
    new THREE.CylinderGeometry(0.008, 0.008, 0.05, 6).rotateZ(Math.PI / 2).translate(-0.025, 0.02 - h * 0.28, 0),
  ].map((p) => p.toNonIndexed());
  g = mergeGeometries(parts)!;
  leafGeos.set(key, g);
  return g;
}

/**
 * The look and everyday life of Chinatown's people on the shared Ready Player Me rigs.
 *
 * dressHuman(): a Singapore crowd from three base avatars. Chinese, Malay and Indian skin tones, realistic
 * clothing palettes and prints (floral blouses, polo stripes, checked shirts, batik, school uniform, office
 * wear), new hairstyles (bob, bun, ponytail, perm, tudung, greying uncles), glasses, height and build.
 * Materials: physical skin with a soft sheen, matte cotton with sheen, satin hair. Materials are shared
 * through a cache so a crowd of 200 costs a few dozen programs and uniforms, not hundreds.
 *
 * PeopleLife: props (phones, totes, plastic bags, sun umbrellas, backpacks, auntie trolleys, lanyards)
 * and pose layers over the mocap clips (texting, eating at hawker tables, holding an umbrella, pulling a
 * trolley), plus speed-matched walk cycles and eased turning.
 */
import * as THREE from 'three';
import { RbHd, withSkin } from './peopleHd';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import * as SkeletonUtils from 'three/examples/jsm/utils/SkeletonUtils.js';
import { attachLongHair } from './longHair';
import { attachRectGlasses } from './rectGlasses';
import {
  CrowdPicker, RB_POOL, RB_LEGACY_MASK, RESIDENT_CAP, PALETTE, SCHOOL_TOP, SCHOOL_BOTTOM, DELIVERY_TOP, chooseResident,
  hairColour, type PoolBody, type PickWant, type Ethnicity, type RbCrowdEntry,
} from './crowdCatalog';

export type Archetype =
  | 'uncle' | 'auntie' | 'office' | 'officeF' | 'student' | 'studentF' | 'youngM' | 'youngF'
  | 'malayM' | 'malayF' | 'indianM' | 'indianF' | 'tourist' | 'touristF';

/** 'long': straight, past the shoulders, side part (longHair.ts; Rocketbox bodies only, others keep their own hair). */
type HairStyle = 'orig' | 'bob' | 'bun' | 'pony' | 'perm' | 'tudung' | 'crop' | 'long';
type Pattern = 'plain' | 'floral' | 'stripe' | 'check' | 'batik' | 'heather';

export interface Look {
  archetype: Archetype;
  female: boolean;
  top: string;
  bottom: string;
  shoe: string;
  pattern: Pattern;
  skin: [number, number, number];
  hair: string;
  hairStyle: HairStyle;
  headscarf?: string;
  glasses: boolean;
  /** frame colour (default near-black) */
  glassesColor?: string;
  /** a named story character with a fixed design (see hongleLook) */
  special?: 'hongle';
  /** a child (the wider crowd): no props, never knocked down by cars */
  child?: boolean;
  /** the wider crowd's body (crowdCatalog.ts), when the picker chose one */
  body?: string;
  beard: boolean;
  /** Height multiplier and build (x/z) multiplier. */
  height: number;
  build: number;
}

// ------------------------------------------------------------------ deterministic random

function rng(seed: number) {
  let s = (Math.floor(seed) * 2654435761 + 0x9e3779b9) >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const pick = <T,>(r: () => number, a: readonly T[]): T => a[Math.floor(r() * a.length) % a.length];

// ------------------------------------------------------------------ palettes (from Chinatown street photos)

// Linear multipliers on the avatar skin texture (>1 lightens).
const SKIN_CHINESE: [number, number, number][] = [
  [1.72, 1.52, 1.34], [1.62, 1.45, 1.27], [1.8, 1.58, 1.38], [1.55, 1.38, 1.2], [1.68, 1.47, 1.26], [1.5, 1.32, 1.12],
];
const SKIN_MALAY: [number, number, number][] = [[1.22, 1.06, 0.9], [1.3, 1.13, 0.96], [1.14, 0.99, 0.84]];
const SKIN_INDIAN: [number, number, number][] = [[0.86, 0.74, 0.64], [0.96, 0.83, 0.71], [0.76, 0.65, 0.56], [1.04, 0.9, 0.77]];
const SKIN_TOURIST: [number, number, number][] = [[1.95, 1.7, 1.55], [1.85, 1.62, 1.5], [1.0, 0.9, 0.8], [1.65, 1.46, 1.28]];

const HAIR_BLACK = ['#0d0b0a', '#16110e', '#1d1510', '#0a0908'];
const HAIR_GREY = ['#8d8a86', '#6f6c69', '#a9a6a1', '#5a5653', '#bdb9b3'];
const HAIR_DYED = ['#3b2617', '#4a2e1c', '#2c1d14', '#5a3a24'];

const T = {
  uncleTop: ['#f2f0ea', '#e8e4da', '#d9d4c7', '#9fb3c8', '#c8c2b4', '#7f8c8d', '#e6e1d3', '#5d6d7e', '#b9c3b0'],
  uncleBottom: ['#4a4a48', '#3a3c40', '#6b6458', '#8a826f', '#2e3135', '#55514a'],
  auntieTop: ['#b55b7a', '#5f7fa8', '#7d5ba6', '#c27a4e', '#4f8a7a', '#a8454f', '#d8a0a8', '#6e8f5a'],
  auntieBottom: ['#25262b', '#3b3a3f', '#2d3446', '#4b4640', '#1f2a3a'],
  officeTop: ['#f6f7f8', '#dde8f3', '#c9dbef', '#f2efe9', '#e3e6ea', '#cfd8e0', '#bcc9d8'],
  officeBottom: ['#1c1f26', '#2a2d33', '#33373d', '#3d3a36', '#1e2733'],
  officeFTop: ['#f4f1ec', '#e8d9d0', '#d9e2ec', '#efe4e1', '#2f3440', '#cbbfb3'],
  youngTop: ['#121212', '#f3f3f1', '#7a8a6a', '#c9b79c', '#38404c', '#a3a8ad', '#5b4636', '#d8cfc0', '#4d5b6a', '#e9dccb', '#253041'],
  youngBottom: ['#2f3d52', '#283447', '#1b1c1f', '#c8bba5', '#6b6f73', '#3b4a63', '#8f8572'],
  youngFTop: ['#f5f3ef', '#d6c2b5', '#e8d8d0', '#1a1a1a', '#b8c7d6', '#c9a98d', '#93a48b', '#f0e2c8', '#d9b8c4'],
  touristTop: ['#e85d4a', '#2f80c2', '#f2c14e', '#4aa36c', '#f3f3f3', '#ff8c69', '#5bb6c9'],
  touristBottom: ['#c9b48e', '#5d6b78', '#2f3d52', '#9a8f7e'],
  malayTop: ['#2e6b5b', '#7b3f61', '#355c8a', '#b78d3f', '#5a7d4a', '#8d4b3b'],
  indianTop: ['#e7e2d6', '#6a3d6e', '#a0472b', '#2f5d7c', '#c89b3c', '#f1ede3', '#3d6b55'],
  tudung: ['#d8c3b0', '#3a3f58', '#8b5e70', '#e4d4c6', '#5c6e63', '#232323', '#a78b7b', '#6e7fa0'],
  shoesM: ['#f3f3f3', '#1a1a1a', '#5b4a3a', '#2a2a2a', '#d9d4c9', '#3d3428'],
  shoesF: ['#f3f3f3', '#1a1a1a', '#c9b7a3', '#7c5c48', '#e7d6d0'],
};

export type LookRole = 'ped' | 'cook' | 'diner' | 'npc' | 'driver' | 'police';

export function pickLook(female: boolean, variant: number, role: LookRole = 'ped'): Look {
  if (role === 'police') return policeLook(female, variant);
  const r = rng(variant * 7919 + (female ? 101 : 0));
  const u = r();
  let a: Archetype;
  if (female) {
    a = u < 0.22 ? 'auntie' : u < 0.4 ? 'officeF' : u < 0.56 ? 'youngF' : u < 0.64 ? 'studentF' : u < 0.77 ? 'malayF' : u < 0.87 ? 'indianF' : u < 0.94 ? 'touristF' : 'auntie';
  } else {
    a = u < 0.26 ? 'uncle' : u < 0.44 ? 'office' : u < 0.58 ? 'youngM' : u < 0.65 ? 'student' : u < 0.76 ? 'malayM' : u < 0.87 ? 'indianM' : u < 0.94 ? 'tourist' : 'uncle';
  }
  if (role === 'cook') a = female ? (u < 0.6 ? 'auntie' : u < 0.8 ? 'malayF' : 'indianF') : u < 0.6 ? 'uncle' : u < 0.8 ? 'malayM' : 'indianM';
  if (role === 'driver' && (a === 'student' || a === 'studentF' || a === 'tourist' || a === 'touristF')) a = female ? 'officeF' : 'office';

  const L: Look = {
    archetype: a, female, top: '#ffffff', bottom: '#2a2d33', shoe: pick(r, female ? T.shoesF : T.shoesM), pattern: 'heather',
    skin: pick(r, SKIN_CHINESE), hair: pick(r, HAIR_BLACK), hairStyle: 'orig', glasses: r() < 0.3, beard: false,
    height: 1, build: 1,
  };
  const hr = r();
  switch (a) {
    case 'uncle':
      L.top = pick(r, T.uncleTop); L.bottom = pick(r, T.uncleBottom);
      L.pattern = hr < 0.3 ? 'check' : hr < 0.55 ? 'stripe' : 'heather';
      L.hair = pick(r, HAIR_GREY); L.hairStyle = 'crop'; L.glasses = r() < 0.55;
      L.height = 0.93 + r() * 0.06; L.build = 1.0 + r() * 0.12; L.shoe = pick(r, ['#3d3428', '#1a1a1a', '#5b4a3a', '#d9d4c9']);
      break;
    case 'auntie':
      L.top = pick(r, T.auntieTop); L.bottom = pick(r, T.auntieBottom);
      L.pattern = hr < 0.7 ? 'floral' : 'heather';
      L.hair = r() < 0.5 ? pick(r, HAIR_GREY) : pick(r, HAIR_DYED); L.hairStyle = r() < 0.65 ? 'perm' : 'bob'; L.glasses = r() < 0.45;
      L.height = 0.9 + r() * 0.05; L.build = 1.03 + r() * 0.1;
      break;
    case 'office':
      L.top = pick(r, T.officeTop); L.bottom = pick(r, T.officeBottom); L.pattern = hr < 0.35 ? 'stripe' : 'plain';
      L.shoe = pick(r, ['#1a1a1a', '#2a2a2a', '#3d3428']); L.hairStyle = 'crop'; L.height = 0.97 + r() * 0.06; L.build = 0.96 + r() * 0.08;
      break;
    case 'officeF':
      L.top = pick(r, T.officeFTop); L.bottom = pick(r, T.officeBottom); L.pattern = 'plain';
      L.hairStyle = pick(r, ['bob', 'pony', 'bun', 'bob', 'long'] as const); L.hair = r() < 0.7 ? pick(r, HAIR_BLACK) : pick(r, HAIR_DYED);
      L.shoe = pick(r, ['#1a1a1a', '#c9b7a3', '#7c5c48']); L.height = 0.94 + r() * 0.05;
      break;
    case 'student':
      L.top = '#f7f7f5'; L.bottom = pick(r, ['#2b3a55', '#3a4a3a', '#2a2d33', '#53647a']); L.pattern = 'plain';
      L.shoe = '#f3f3f3'; L.glasses = r() < 0.45; L.height = 0.93 + r() * 0.06; L.build = 0.93;
      break;
    case 'studentF':
      L.top = '#f7f7f5'; L.bottom = pick(r, ['#2b3a55', '#1f4a6b', '#5b6b8a']); L.pattern = 'plain';
      L.shoe = '#f3f3f3'; L.hairStyle = ((h: number) => (h < 0.45 ? 'pony' : h < 0.65 ? 'long' : 'orig'))(r()); L.glasses = r() < 0.4; L.height = 0.92 + r() * 0.04; L.build = 0.94;
      break;
    case 'youngM':
      L.top = pick(r, T.youngTop); L.bottom = pick(r, T.youngBottom); L.pattern = hr < 0.2 ? 'stripe' : 'heather';
      L.hair = pick(r, [...HAIR_BLACK, '#3b2617']); L.height = 0.97 + r() * 0.07; L.build = 0.94 + r() * 0.1;
      break;
    case 'youngF':
      L.top = pick(r, T.youngFTop); L.bottom = pick(r, T.youngBottom); L.pattern = hr < 0.18 ? 'floral' : hr < 0.3 ? 'stripe' : 'heather';
      L.hairStyle = pick(r, ['orig', 'bob', 'pony', 'bun', 'long'] as const); L.hair = r() < 0.6 ? pick(r, HAIR_BLACK) : pick(r, HAIR_DYED);
      L.height = 0.93 + r() * 0.06; L.build = 0.92 + r() * 0.06;
      break;
    case 'malayM':
      L.skin = pick(r, SKIN_MALAY); L.top = pick(r, [...T.malayTop, ...T.youngTop.slice(0, 4)]); L.bottom = pick(r, T.uncleBottom);
      L.pattern = hr < 0.35 ? 'batik' : 'heather'; L.beard = r() < 0.35; L.height = 0.95 + r() * 0.06; L.build = 0.98 + r() * 0.1;
      if (r() < 0.25) L.hair = pick(r, HAIR_GREY);
      break;
    case 'malayF':
      L.skin = pick(r, SKIN_MALAY); L.top = pick(r, T.malayTop); L.bottom = pick(r, T.auntieBottom);
      L.pattern = hr < 0.45 ? 'batik' : hr < 0.6 ? 'floral' : 'plain'; L.hairStyle = 'tudung'; L.headscarf = pick(r, T.tudung);
      L.height = 0.92 + r() * 0.05; L.build = 0.98 + r() * 0.08;
      break;
    case 'indianM':
      L.skin = pick(r, SKIN_INDIAN); L.top = pick(r, T.indianTop); L.bottom = pick(r, [...T.uncleBottom, ...T.officeBottom]);
      L.pattern = hr < 0.3 ? 'check' : hr < 0.5 ? 'stripe' : 'plain'; L.beard = r() < 0.45; L.height = 0.96 + r() * 0.06;
      if (r() < 0.25) L.hair = pick(r, HAIR_GREY);
      break;
    case 'indianF':
      L.skin = pick(r, SKIN_INDIAN); L.top = pick(r, T.indianTop); L.bottom = pick(r, T.auntieBottom);
      L.pattern = hr < 0.4 ? 'floral' : hr < 0.6 ? 'batik' : 'plain'; L.hairStyle = ((h: number) => (h < 0.45 ? 'bun' : h < 0.75 ? 'pony' : 'long'))(r());
      L.height = 0.92 + r() * 0.05;
      break;
    case 'tourist':
      L.skin = pick(r, SKIN_TOURIST); L.top = pick(r, T.touristTop); L.bottom = pick(r, T.touristBottom); L.pattern = hr < 0.3 ? 'stripe' : 'heather';
      L.hair = pick(r, ['#6b4a2b', '#2b1d14', '#a07a4f', '#0d0b0a']); L.height = 1.0 + r() * 0.06; L.build = 1.0 + r() * 0.1;
      break;
    case 'touristF':
      L.skin = pick(r, SKIN_TOURIST); L.top = pick(r, T.touristTop); L.bottom = pick(r, T.touristBottom); L.pattern = hr < 0.3 ? 'floral' : 'heather';
      L.hair = pick(r, ['#6b4a2b', '#a07a4f', '#c9a36b', '#2b1d14']); L.hairStyle = pick(r, ['pony', 'bob', 'orig', 'long'] as const);
      L.height = 0.96 + r() * 0.05;
      break;
  }
  if (role === 'cook') {
    // Hawkers get their caps, scarves and aprons from the stall (maxwellHall attire), so keep the base hair.
    L.hairStyle = 'orig';
    L.headscarf = undefined;
  }
  return L;
}

/** SPF dark police blue: shirt a shade lighter than the trousers, as in daylight photos. */
export const SPF_SHIRT = '#1d2639';
export const SPF_TROUSERS = '#171e2d';

/**
 * A Singapore Police Force officer: Chinese, Malay and Indian Singaporeans, men and women; short
 * regulation crops, hair up in a bun for women, and the dark blue uniform tudung some Muslim women
 * officers wear (allowed with the uniform since 2021). Black boots.
 */
function policeLook(female: boolean, variant: number): Look {
  const r = rng(variant * 4447 + (female ? 211 : 17));
  const e = r();
  const eth = e < 0.58 ? 'chinese' : e < 0.83 ? 'malay' : 'indian';
  const a: Archetype = female ? (eth === 'malay' ? 'malayF' : eth === 'indian' ? 'indianF' : 'officeF') : eth === 'malay' ? 'malayM' : eth === 'indian' ? 'indianM' : 'office';
  const L: Look = {
    archetype: a, female, top: SPF_SHIRT, bottom: SPF_TROUSERS, shoe: '#0b0b0c', pattern: 'plain',
    skin: pick(r, eth === 'malay' ? SKIN_MALAY : eth === 'indian' ? SKIN_INDIAN : SKIN_CHINESE),
    hair: pick(r, HAIR_BLACK), hairStyle: female ? 'bun' : 'crop', glasses: r() < 0.15, beard: false,
    height: female ? 0.95 + r() * 0.04 : 0.98 + r() * 0.05, build: female ? 0.98 + r() * 0.05 : 1.02 + r() * 0.07,
  };
  if (female && eth === 'malay' && r() < 0.55) {
    L.hairStyle = 'tudung';
    L.headscarf = '#1a2234';
  }
  return L;
}

// ------------------------------------------------------------------ fabric, hair and skin textures

const texCache = new Map<string, THREE.Texture>();

function canvasTex(key: string, size: number, draw: (g: CanvasRenderingContext2D, s: number) => void, repeat = 1): THREE.Texture {
  const hit = texCache.get(key);
  if (hit) return hit;
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const g = c.getContext('2d')!;
  draw(g, size);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(repeat, repeat);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  t.flipY = false;
  texCache.set(key, t);
  return t;
}

/** Fabric prints are white-based (multiplied by the garment colour), so one texture serves every colour. */
function patternTex(p: Pattern): THREE.Texture | null {
  if (p === 'plain') return null;
  return canvasTex('pat-' + p, 256, (g, s) => {
    const r = rng(p.length * 31 + 7);
    g.fillStyle = '#ffffff';
    g.fillRect(0, 0, s, s);
    if (p === 'heather') {
      // Cotton jersey: fine slub noise so flat colours read as cloth.
      for (let i = 0; i < 5200; i++) {
        const v = 226 + Math.floor(r() * 29);
        g.fillStyle = `rgb(${v},${v},${v})`;
        g.fillRect(r() * s, r() * s, 1 + r() * 2.5, 1);
      }
    } else if (p === 'stripe') {
      for (let y = 0; y < s; y += 16) {
        g.fillStyle = '#c9ccd4';
        g.fillRect(0, y, s, 5);
        g.fillStyle = '#f4f4f4';
        g.fillRect(0, y + 8, s, 2);
      }
    } else if (p === 'check') {
      g.globalAlpha = 0.35;
      g.fillStyle = '#8a8f9a';
      for (let x = 0; x < s; x += 32) g.fillRect(x, 0, 12, s);
      for (let y = 0; y < s; y += 32) g.fillRect(0, y, s, 12);
      g.globalAlpha = 0.5;
      g.fillStyle = '#b84b4b';
      for (let x = 22; x < s; x += 32) g.fillRect(x, 0, 2, s);
      for (let y = 22; y < s; y += 32) g.fillRect(0, y, s, 2);
      g.globalAlpha = 1;
    } else if (p === 'floral') {
      // Auntie blouse: dense hibiscus/plumeria print, light petals and darker leaves (garment colour shows between).
      g.fillStyle = '#d8d8d8';
      g.fillRect(0, 0, s, s);
      for (let i = 0; i < 46; i++) {
        const x = r() * s, y = r() * s, rad = 7 + r() * 11;
        g.fillStyle = r() < 0.5 ? '#6a6a6a' : '#8c8c8c';
        for (let k = 0; k < 3; k++) {
          const a = r() * Math.PI * 2;
          g.beginPath();
          g.ellipse(x + Math.cos(a) * rad * 1.2, y + Math.sin(a) * rad * 1.2, rad * 0.9, rad * 0.35, a, 0, Math.PI * 2);
          g.fill();
        }
        g.fillStyle = r() < 0.5 ? '#ffffff' : '#f2e6c8';
        for (let k = 0; k < 5; k++) {
          const a = (k / 5) * Math.PI * 2 + r() * 0.3;
          for (const dx of [-s, 0, s]) for (const dy of [-s, 0, s]) {
            g.beginPath();
            g.ellipse(x + dx + Math.cos(a) * rad * 0.55, y + dy + Math.sin(a) * rad * 0.55, rad * 0.55, rad * 0.32, a, 0, Math.PI * 2);
            g.fill();
          }
        }
        g.fillStyle = '#e2b24a';
        g.beginPath();
        g.arc(x, y, rad * 0.18, 0, Math.PI * 2);
        g.fill();
      }
    } else if (p === 'batik') {
      g.fillStyle = '#e0e0e0';
      g.fillRect(0, 0, s, s);
      g.strokeStyle = '#7a7a7a';
      g.lineWidth = 3;
      for (let y = 0; y < s; y += 32) {
        for (let x = 0; x < s; x += 32) {
          const ox = (y / 32) % 2 ? 16 : 0;
          g.beginPath();
          g.arc(x + ox, y + 16, 11, 0, Math.PI * 2);
          g.stroke();
          g.fillStyle = '#ffffff';
          g.beginPath();
          g.arc(x + ox, y + 16, 5, 0, Math.PI * 2);
          g.fill();
          g.fillStyle = '#9a9a9a';
          g.fillRect(x + ox + 13, y + 2, 3, 3);
        }
      }
    }
  }, p === 'floral' ? 3 : p === 'heather' ? 2 : p === 'stripe' ? 3 : 2.5);
}

function hairStrandTex() {
  return canvasTex('hair-strands', 128, (g, s) => {
    const r = rng(99);
    g.fillStyle = '#c8c8c8';
    g.fillRect(0, 0, s, s);
    for (let i = 0; i < 1600; i++) {
      const v = 90 + Math.floor(r() * 165);
      g.strokeStyle = `rgb(${v},${v},${v})`;
      g.lineWidth = 0.6 + r();
      const x = r() * s;
      g.beginPath();
      g.moveTo(x, 0);
      g.bezierCurveTo(x + (r() - 0.5) * 6, s * 0.33, x + (r() - 0.5) * 6, s * 0.66, x + (r() - 0.5) * 4, s);
      g.stroke();
    }
  });
}

// ------------------------------------------------------------------ materials (cached and shared)

const matCache = new Map<string, THREE.Material>();
function cached<M extends THREE.Material>(key: string, make: () => M): M {
  let m = matCache.get(key) as M | undefined;
  if (!m) {
    m = make();
    matCache.set(key, m);
  }
  return m;
}

const skinKey = (s: [number, number, number]) => s.map((v) => v.toFixed(2)).join(',');

function skinMat(src: THREE.MeshStandardMaterial, skin: [number, number, number]) {
  return cached(`skin|${src.uuid}|${skinKey(skin)}`, () => {
    const m = new THREE.MeshPhysicalMaterial({
      name: src.name,
      map: src.map,
      normalMap: src.normalMap,
      roughness: 0.52,
      metalness: 0,
      // Soft warm rim: skin scatters red light at grazing angles.
      sheen: 0.35,
      sheenRoughness: 0.55,
      sheenColor: new THREE.Color(0.55, 0.22, 0.16),
      specularIntensity: 0.45,
    });
    m.color.setRGB(skin[0], skin[1], skin[2], THREE.LinearSRGBColorSpace);
    return m;
  });
}

function fabricMat(src: THREE.MeshStandardMaterial, color: string, pattern: Pattern, rough = 0.9) {
  return cached(`fab|${src.uuid}|${color}|${pattern}`, () => {
    const c = new THREE.Color(color);
    // Matte cotton: high roughness, the garment's own normal map for folds, a woven print on top.
    const m = new THREE.MeshStandardMaterial({
      name: src.name,
      color: c,
      map: patternTex(pattern),
      normalMap: src.normalMap,
      roughness: rough,
      metalness: 0,
    });
    return m;
  });
}

function shoeMat(src: THREE.MeshStandardMaterial, color: string) {
  return cached(`shoe|${src.uuid}|${color}`, () => {
    const m = (src.clone() as THREE.MeshStandardMaterial);
    m.color.set(color);
    m.roughness = 0.6;
    return m;
  });
}

function hairMat(color: string, src?: THREE.MeshStandardMaterial) {
  return cached(`hair|${src?.uuid ?? 'proc'}|${color}`, () => {
    const c = new THREE.Color(color);
    return new THREE.MeshPhysicalMaterial({
      name: 'Wolf3D_Hair',
      color: c,
      map: src ? src.map : hairStrandTex(),
      normalMap: src?.normalMap ?? null,
      bumpMap: src ? null : hairStrandTex(),
      bumpScale: 2.5,
      alphaTest: src?.alphaTest ?? 0,
      transparent: src?.transparent ?? false,
      side: src ? src.side : THREE.FrontSide,
      roughness: 0.48,
      sheen: 0.8,
      sheenRoughness: 0.35,
      sheenColor: c.clone().lerp(new THREE.Color('#ffffff'), 0.5),
      specularIntensity: 0.5,
    });
  });
}

function clothMat(color: string, rough = 0.85) {
  return cached(`cloth|${color}|${rough}`, () => new THREE.MeshStandardMaterial({ color, roughness: rough, map: patternTex('heather') }));
}

// ------------------------------------------------------------------ hair and accessory geometry (shared)

let G: Record<string, THREE.BufferGeometry> | null = null;
function geo() {
  if (G) return G;
  // Hair pieces are modelled around the skull centre, then tilted back (hairline above the brow, nape low)
  // and moved into the Head bone frame. Skull from the avatar head mesh: centre (0, 0.085, 0), radius ~0.1.
  // Lathe profiles run bottom to top so the faces point outwards.
  const V = (pts: [number, number][]) => pts.map(([r, y]) => new THREE.Vector2(r, y));
  const fit = (gg: THREE.BufferGeometry, tilt = -0.32) => gg.rotateX(tilt).translate(0, 0.085, -0.004);
  const crown = fit(new THREE.LatheGeometry(V([[0.104, -0.012], [0.108, 0.02], [0.1, 0.058], [0.08, 0.088], [0.047, 0.108], [0.001, 0.114]]), 32));
  // Bob: sides fall to the jaw and flick in, open over the face.
  const bob = fit(new THREE.LatheGeometry(
    V([[0.1, -0.142], [0.116, -0.13], [0.114, -0.095], [0.112, -0.05], [0.109, -0.015], [0.105, 0.0]]), 28, 2.05 / 2, Math.PI * 2 - 2.05), -0.12);
  // Short back-and-sides: just over the tops of the ears.
  const crop = fit(new THREE.LatheGeometry(V([[0.094, -0.045], [0.102, -0.03], [0.105, -0.01], [0.105, 0.0]]), 24, 2.3 / 2, Math.PI * 2 - 2.3));
  const tudungSides = fit(new THREE.LatheGeometry(
    V([[0.1, -0.15], [0.112, -0.1], [0.12, -0.05], [0.122, -0.01], [0.12, 0.02]]), 28, 1.45 / 2, Math.PI * 2 - 1.45), -0.1);
  const tudungDrape = new THREE.LatheGeometry(
    V([[0.168, -0.12], [0.172, -0.08], [0.158, -0.035], [0.125, 0.0], [0.095, 0.03], [0.077, 0.07], [0.072, 0.12]]), 28);
  tudungDrape.scale(1, 1, 0.78);
  // Perm: tight curls over the crown and back.
  const perm = new THREE.SphereGeometry(0.112, 48, 28, 0, Math.PI * 2, 0, Math.PI * 0.6);
  {
    const p = perm.attributes.position as THREE.BufferAttribute;
    const v = new THREE.Vector3();
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i);
      const n = Math.sin(v.x * 230) * Math.sin(v.y * 210) * Math.sin(v.z * 250) + 0.5 * Math.sin(v.x * 410 + v.z * 380);
      v.multiplyScalar(1 + n * 0.04);
      p.setXYZ(i, v.x, v.y, v.z);
    }
    perm.scale(1, 0.95, 1.06);
    fit(perm, -0.38);
    perm.computeVertexNormals();
  }
  const bunBall = new THREE.SphereGeometry(0.055, 14, 10);
  const pony = new THREE.CapsuleGeometry(0.03, 0.17, 4, 10);
  const glasses = new THREE.TorusGeometry(0.026, 0.0035, 6, 18);
  const bridge = new THREE.CylinderGeometry(0.003, 0.003, 0.022, 5);
  bridge.rotateZ(Math.PI / 2);
  const temple = new THREE.CylinderGeometry(0.0028, 0.0028, 0.12, 5);
  temple.rotateX(Math.PI / 2);
  // Props
  const phone = new THREE.BoxGeometry(0.068, 0.14, 0.008);
  // Canvas tote: slightly tapered body with rounded bottom corners and soft bevels, two long strap loops.
  const toteShape = new THREE.Shape();
  toteShape.moveTo(-0.15, 0);
  toteShape.lineTo(0.15, 0);
  toteShape.lineTo(0.165, -0.3);
  toteShape.quadraticCurveTo(0.17, -0.34, 0.13, -0.345);
  toteShape.lineTo(-0.13, -0.345);
  toteShape.quadraticCurveTo(-0.17, -0.34, -0.165, -0.3);
  toteShape.closePath();
  const toteBody = new THREE.ExtrudeGeometry(toteShape, { depth: 0.05, bevelEnabled: true, bevelThickness: 0.015, bevelSize: 0.012, bevelSegments: 3, curveSegments: 6 });
  toteBody.translate(0, -0.13, -0.025);
  const strap = (x: number) => {
    const t = new THREE.TorusGeometry(0.075, 0.007, 5, 18, Math.PI);
    t.scale(0.55, 1.75, 1);
    t.translate(x, -0.13, 0);
    return t;
  };
  const tote = mergeGeometries([toteBody.toNonIndexed(), strap(-0.065).toNonIndexed(), strap(0.065).toNonIndexed()])!;
  tote.computeVertexNormals();
  const toteHandle = new THREE.BufferGeometry();
  // Singapore kopitiam/market plastic bag: gathered neck under the knotted handles, bulging with shopping,
  // a little flattened, two thin handle loops.
  const plasticBody = new THREE.LatheGeometry([
    [0.012, -0.36], [0.09, -0.355], [0.135, -0.33], [0.15, -0.27], [0.145, -0.2], [0.12, -0.13], [0.07, -0.075], [0.035, -0.05],
  ].map(([r, y]) => new THREE.Vector2(r, y)), 18);
  {
    const pos = plasticBody.attributes.position as THREE.BufferAttribute;
    const v = new THREE.Vector3();
    for (let i = 0; i < pos.count; i++) {
      v.fromBufferAttribute(pos, i);
      // crumple: lumps of shopping and creases
      const n = Math.sin(v.x * 60 + v.y * 25) * Math.cos(v.z * 55 - v.y * 30) * 0.012;
      pos.setXYZ(i, v.x * (1 + n * 6), v.y + n * 0.5, v.z * 0.62 * (1 + n * 6));
    }
  }
  const loop = (x: number) => {
    const t = new THREE.TorusGeometry(0.045, 0.006, 4, 14, Math.PI * 1.15);
    t.rotateZ(-0.07);
    t.scale(0.8, 1.2, 1);
    t.translate(x, -0.055, 0);
    return t.toNonIndexed();
  };
  const plastic = mergeGeometries([plasticBody.toNonIndexed(), loop(-0.03), loop(0.03)])!;
  plastic.computeVertexNormals();
  const canopy = new THREE.ConeGeometry(0.52, 0.2, 10, 1, true);
  canopy.translate(0, 0.62, 0);
  const shaft = new THREE.CylinderGeometry(0.007, 0.007, 0.72, 5);
  shaft.translate(0, 0.28, 0);
  // Daypack: rounded body hugging the back, front pocket, top grab handle, two shoulder straps.
  const bpShape = new THREE.Shape();
  bpShape.moveTo(-0.14, -0.2);
  bpShape.lineTo(0.14, -0.2);
  bpShape.quadraticCurveTo(0.16, -0.2, 0.16, -0.17);
  bpShape.lineTo(0.15, 0.12);
  bpShape.quadraticCurveTo(0.14, 0.21, 0.0, 0.215);
  bpShape.quadraticCurveTo(-0.14, 0.21, -0.15, 0.12);
  bpShape.lineTo(-0.16, -0.17);
  bpShape.quadraticCurveTo(-0.16, -0.2, -0.14, -0.2);
  const bpBody = new THREE.ExtrudeGeometry(bpShape, { depth: 0.08, bevelEnabled: true, bevelThickness: 0.035, bevelSize: 0.025, bevelSegments: 4, curveSegments: 8 });
  bpBody.translate(0, 0, -0.245);
  const pocket = new THREE.ExtrudeGeometry(
    new THREE.Shape([new THREE.Vector2(-0.1, -0.17), new THREE.Vector2(0.1, -0.17), new THREE.Vector2(0.095, -0.03), new THREE.Vector2(-0.095, -0.03)]),
    { depth: 0.02, bevelEnabled: true, bevelThickness: 0.015, bevelSize: 0.015, bevelSegments: 3 });
  pocket.translate(0, 0, -0.29);
  const grab = new THREE.TorusGeometry(0.03, 0.007, 4, 10, Math.PI);
  grab.translate(0, 0.215, -0.2);
  const shoulder = (x: number) => {
    const t = new THREE.TorusGeometry(0.13, 0.012, 4, 16, Math.PI * 0.95);
    t.rotateY(Math.PI / 2);
    t.scale(1, 1.35, 0.85);
    t.rotateZ(x > 0 ? -0.08 : 0.08);
    t.translate(x, 0.02, -0.07);
    return t.toNonIndexed();
  };
  const backpack = mergeGeometries([bpBody.toNonIndexed(), pocket.toNonIndexed(), grab.toNonIndexed(), shoulder(-0.09), shoulder(0.09)])!;
  backpack.computeVertexNormals();
  const card = new THREE.BoxGeometry(0.055, 0.08, 0.004);
  const lanyard = new THREE.TorusGeometry(0.085, 0.004, 4, 20, Math.PI);
  lanyard.rotateZ(Math.PI);
  // Auntie market trolley: tartan bag on a frame with two wheels.
  const trolleyBag = new THREE.BoxGeometry(0.34, 0.5, 0.22);
  trolleyBag.translate(0, 0.42, 0);
  const trolleyFrame = new THREE.CylinderGeometry(0.009, 0.009, 0.95, 5);
  trolleyFrame.translate(0, 0.47, -0.12);
  const wheel = new THREE.CylinderGeometry(0.075, 0.075, 0.03, 12);
  wheel.rotateZ(Math.PI / 2);
  // One mesh per hairstyle and per pair of glasses (draw calls matter with ~200 people).
  const at = (gg: THREE.BufferGeometry, x: number, y: number, z: number, rx = 0, sc = 1) =>
    gg.clone().scale(sc, sc, sc).rotateX(rx).translate(x, y, z);
  const hairBob = mergeGeometries([crown, bob])!;
  const hairBun = mergeGeometries([crown, crop, at(bunBall, 0, 0.16, -0.09)])!;
  const hairPony = mergeGeometries([crown, crop, at(bunBall, 0, 0.13, -0.1, 0, 0.55), at(pony, 0, 0.03, -0.13, 0.3)])!;
  const tudungHead = mergeGeometries([at(crown, 0, 0.004, 0.004, 0, 1.07), tudungSides])!;
  const gy = 0.075, gz = 0.112;
  const glassesAll = mergeGeometries([
    at(glasses, -0.033, gy, gz), at(glasses, 0.033, gy, gz), at(bridge, 0, gy + 0.004, gz + 0.002),
    at(temple, -0.064, gy + 0.002, gz - 0.06), at(temple, 0.064, gy + 0.002, gz - 0.06),
  ])!;
  G = { hairBob, hairBun, hairPony, tudungHead, glassesAll, crown, bob, crop, tudungSides, tudungDrape, perm, bunBall, pony, glasses, bridge, temple, phone, tote, toteHandle, plastic, canopy, shaft, backpack, card, lanyard, trolleyBag, trolleyFrame, wheel };
  return G;
}

function tartanTex() {
  return canvasTex('tartan', 128, (g, s) => {
    g.fillStyle = '#3a4f7a';
    g.fillRect(0, 0, s, s);
    g.globalAlpha = 0.55;
    g.fillStyle = '#9c2f2f';
    for (let x = 0; x < s; x += 32) g.fillRect(x, 0, 12, s);
    for (let y = 0; y < s; y += 32) g.fillRect(0, y, s, 12);
    g.fillStyle = '#e8d27a';
    for (let x = 20; x < s; x += 32) g.fillRect(x, 0, 2, s);
    for (let y = 20; y < s; y += 32) g.fillRect(0, y, s, 2);
    g.globalAlpha = 1;
  }, 2);
}

// ------------------------------------------------------------------ dressing a model

/** Recolours the single-atlas avatar (casual_male_2): outfit tiles, blonde hair, beanie, beard and skin. */
function dressAtlas(src: THREE.MeshStandardMaterial, L: Look) {
  const key = `atlas|${L.top}|${L.bottom}|${L.hair}|${L.beard ? 1 : 0}|${skinKey(L.skin)}`;
  return cached(key, () => {
    const m = src.clone() as THREE.MeshStandardMaterial;
    const top = new THREE.Color(L.top), bot = new THREE.Color(L.bottom), hair = new THREE.Color(L.hair);
    const skin = new THREE.Vector3(L.skin[0], L.skin[1], L.skin[2]).multiplyScalar(0.62);
    m.roughness = 0.75;
    m.onBeforeCompile = (sh) => {
      sh.uniforms.uZbTop = { value: top };
      sh.uniforms.uZbBot = { value: bot };
      sh.uniforms.uZbHair = { value: hair };
      sh.uniforms.uZbSkin = { value: skin };
      sh.uniforms.uZbBeard = { value: L.beard ? 1 : 0 };
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', '#include <common>\nuniform vec3 uZbTop;\nuniform vec3 uZbBot;\nuniform vec3 uZbHair;\nuniform vec3 uZbSkin;\nuniform float uZbBeard;')
        .replace(
          '#include <map_fragment>',
          `#include <map_fragment>
#ifdef USE_MAP
{
  vec2 uv = vMapUv;
  float lum = dot(diffuseColor.rgb, vec3(0.2126, 0.7152, 0.0722));
  if (uv.y < 0.25 && uv.x > 0.5) {
    diffuseColor.rgb = (uv.x > 0.75 ? uZbTop : uZbBot) * clamp(lum / 0.17, 0.2, 1.25);
  } else if (uv.y > 0.5 && uv.y < 0.75 && uv.x < 0.5 && diffuseColor.b > diffuseColor.r) {
    diffuseColor.rgb = uZbHair * clamp(lum / 0.05, 0.5, 1.6);
  } else if (uv.y > 0.8 && uv.x < 0.2) {
    diffuseColor.rgb = uZbHair * clamp(lum / 0.45, 0.4, 1.5);
  } else if (uv.x < 0.5 && uv.y < 0.5) {
    vec3 skinTone = vec3(0.62, 0.38, 0.33);
    float dark = smoothstep(0.32, 0.18, lum) * step(0.155, uv.y) * step(uv.y, 0.33) * step(0.11, uv.x) * step(uv.x, 0.39);
    vec3 c = mix(diffuseColor.rgb, skinTone, dark * (1.0 - uZbBeard));
    diffuseColor.rgb = c * uZbSkin;
  }
}
#endif`
        );
    };
    m.customProgramCacheKey = () => 'zb-atlas-v2';
    return m;
  });
}

/**
 * Applies a Look to a freshly cloned avatar (meshes still carry the source materials).
 * Adds procedural hair, headscarf and glasses on the Head bone, and scales height/build.
 */
export function dressHuman(model: THREE.Object3D, L: Look) {
  const bones: Record<string, THREE.Object3D> = {};
  let hairMesh: THREE.Mesh | null = null;
  model.traverse((o: any) => {
    if (o.isBone) bones[o.name] = o;
    if (!o.isMesh) return;
    const mat = o.material as THREE.MeshStandardMaterial;
    if (!mat) return;
    switch (mat.name) {
      case 'Wolf3D_Outfit_Top':
        o.material = fabricMat(mat, L.top, L.pattern);
        break;
      case 'Wolf3D_Outfit_Bottom':
        o.material = fabricMat(mat, L.bottom, L.bottom === '#2f3d52' || L.bottom === '#283447' || L.bottom === '#3b4a63' ? 'heather' : 'plain', 0.86);
        break;
      case 'Wolf3D_Outfit_Footwear':
      case 'aleksandr@readyplayer':
        o.material = shoeMat(mat, L.shoe);
        break;
      case 'Wolf3D_Skin':
      case 'Wolf3D_Body':
        o.material = skinMat(mat, L.skin);
        break;
      case 'Wolf3D_Hair':
        hairMesh = o;
        o.material = hairMat(L.hair, mat);
        break;
      case 'Wolf3D_Avatar':
        o.material = dressAtlas(mat, L);
        break;
      case 'Wolf3D_Avatar_Transparent':
        o.visible = false; // mirrored sunglasses lenses
        break;
    }
  });
  const head = bones['Head'];
  const g = geo();
  const add = (parent: THREE.Object3D | undefined, gg: THREE.BufferGeometry, mat: THREE.Material, x: number, y: number, z: number, rx = 0) => {
    if (!parent) return null;
    const m = new THREE.Mesh(gg, mat);
    m.position.set(x, y, z);
    m.rotation.x = rx;
    m.castShadow = false;
    parent.add(m);
    return m;
  };
  const isAtlas = !hairMesh;
  if (head && !isAtlas) {
    const hm = hairMat(L.hair);
    const hy = 0, hz = 0;
    const replaces = L.hairStyle !== 'orig' && L.hairStyle !== 'crop' && L.hairStyle !== 'long';
    if (replaces && hairMesh) (hairMesh as THREE.Mesh).visible = false;
    switch (L.hairStyle) {
      case 'bob':
        add(head, g.hairBob, hm, 0, 0, 0);
        break;
      case 'bun':
        add(head, g.hairBun, hm, 0, 0, 0);
        break;
      case 'pony':
        add(head, g.hairPony, hm, 0, 0, 0);
        break;
      case 'perm':
        add(head, g.perm, hm, 0, 0, 0);
        break;
      case 'tudung': {
        const tm = clothMat(L.headscarf ?? '#d8c3b0', 0.9);
        add(head, g.tudungHead, tm, 0, 0, 0);
        add(bones['Neck'], g.tudungDrape, tm, 0, -0.03, 0.004);
        break;
      }
    }
  }
  if (head && L.glasses) {
    const gc = L.glassesColor ?? '#141414';
    const fm = cached(`glasses|${gc}`, () => new THREE.MeshStandardMaterial({ color: gc, roughness: 0.35, metalness: gc === '#141414' ? 0.4 : 0.1 }));
    add(head, g.glassesAll, fm, 0, 0, 0);
  }
}

// ------------------------------------------------------------------ life: props and pose layers

export type Activity = 'none' | 'phone' | 'eat' | 'umbrella' | 'bag' | 'plastic' | 'trolley';

/** Minimal view of an engine person this module needs (structural, so the engine type stays private). */
export interface LivingPerson {
  obj: THREE.Object3D;
  kind: string;
  female: boolean;
  shakeUntil: number;
  react: THREE.AnimationAction | null;
  knock?: unknown;
}

interface LifeEntry {
  p: LivingPerson;
  act: Activity;
  arm?: THREE.Object3D;
  fore?: THREE.Object3D;
  hand?: THREE.Object3D;
  head?: THREE.Object3D;
  prop?: THREE.Object3D;
  phase: number;
  /** Seated diner: is the arm currently heading to the mouth. */
  yaw: number;
}

const _a = new THREE.Vector3();
const _b = new THREE.Vector3();
const _c = new THREE.Vector3();
const _q1 = new THREE.Quaternion();
const _q2 = new THREE.Quaternion();
const _q3 = new THREE.Quaternion();
const _d1 = new THREE.Vector3();
const _d2 = new THREE.Vector3();

const _s = new THREE.Vector3();
const _e = new THREE.Vector3();

/**
 * Swing a bone so the direction to its child bone points along dir (world space). Assumes the parent's
 * matrixWorld is current and updates only this bone's matrixWorld (the renderer refreshes the rest), so a
 * chain arm -> forearm costs a handful of matrix products instead of whole-skeleton updates.
 */
function aim(bone: THREE.Object3D | undefined, dir: THREE.Vector3, k = 1) {
  if (!bone || !bone.parent || k <= 0) return;
  const child = bone.children.find((c: any) => c.name === 'HeadTop_End') ?? bone.children.find((c: any) => c.isBone);
  if (!child) return;
  bone.updateMatrix();
  bone.matrixWorld.multiplyMatrices(bone.parent.matrixWorld, bone.matrix);
  const bp = _a.setFromMatrixPosition(bone.matrixWorld);
  const cur = _b.copy(child.position).applyMatrix4(bone.matrixWorld).sub(bp).normalize();
  const target = _c.copy(cur).lerp(dir, k).normalize();
  const delta = _q1.setFromUnitVectors(cur, target);
  bone.matrixWorld.decompose(_e, _q2, _s);
  bone.parent.matrixWorld.decompose(_e, _q3, _s);
  _q3.invert();
  bone.quaternion.copy(_q3.multiply(delta.multiply(_q2)));
  bone.updateMatrix();
  bone.matrixWorld.multiplyMatrices(bone.parent.matrixWorld, bone.matrix);
}

const LIFE_DIST = 26;

export class PeopleLife {
  private list: LifeEntry[] = [];
  private scene: THREE.Scene;

  constructor(scene: THREE.Scene) {
    this.scene = scene;
  }

  /** Give a person an everyday activity (with its prop) suited to who they are and what they are doing. */
  adopt(p: LivingPerson, model: THREE.Object3D, look: Look, seed: number, walking: boolean) {
    const r = rng(seed * 131 + 17);
    const bones: Record<string, THREE.Object3D> = {};
    model.traverse((o: any) => {
      if (o.isBone) bones[o.name] = o;
    });
    const g = geo();
    const e: LifeEntry = {
      p, act: 'none', arm: bones['RightArm'], fore: bones['RightForeArm'], hand: bones['RightHand'], head: bones['Head'],
      phase: r() * 10, yaw: 0,
    };
    const a = look.archetype;
    const u = r();
    // Rocketbox rigs are in centimetres with Biped bone axes: props there live in world space instead.
    const rbRig = !!model.userData.rocketbox;
    // Everyday accessories that need no pose.
    if (!rbRig && (a === 'student' || a === 'studentF' || a === 'tourist' || a === 'touristF' || (a === 'youngM' && u < 0.4)) && p.kind !== 'diner') {
      const bp = new THREE.Mesh(g.backpack, clothMat(pick(r, ['#1f2937', '#334155', '#3f3f46', '#14532d', '#7c2d12', '#1e3a8a']), 0.8));
      bp.position.set(0, 0.06, 0.0);
      bones['Spine2']?.add(bp);
    }
    if (!rbRig && (a === 'office' || a === 'officeF') && r() < 0.7) {
      const lm = cached('lanyard', () => new THREE.MeshStandardMaterial({ color: '#1d4ed8', roughness: 0.7 }));
      const cm = cached('card', () => new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.5 }));
      const ly = new THREE.Mesh(g.lanyard, lm);
      ly.position.set(0, 0.12, 0.08);
      ly.rotation.x = -0.35;
      bones['Spine2']?.add(ly);
      const cd = new THREE.Mesh(g.card, cm);
      cd.position.set(0, 0.03, 0.135);
      bones['Spine2']?.add(cd);
    }
    // Activities.
    if (look.child) e.act = 'none';
    else if (p.kind === 'diner') e.act = 'eat';
    else if (p.kind === 'cook' || p.kind === 'npc' || p.kind === 'chat') e.act = 'none';
    else if (walking) {
      const v = r();
      if ((a === 'auntie' || a === 'malayF' || a === 'indianF') && v < 0.35) e.act = 'trolley';
      else if (v < 0.2) e.act = 'phone';
      else if (v < 0.32 && (look.female || a === 'uncle')) e.act = 'umbrella';
      else if (v < 0.5) e.act = 'bag';
      else if (v < 0.6) e.act = 'plastic';
    } else {
      // Queueing / standing: half are on their phones, as in any Singapore queue.
      const v = r();
      e.act = v < 0.45 ? 'phone' : v < 0.6 ? 'bag' : v < 0.7 ? 'plastic' : 'none';
    }
    // Props.
    if (e.act === 'phone' && e.hand) {
      const pm = cached('phone', () => new THREE.MeshStandardMaterial({ color: '#0b0b0d', roughness: 0.25, metalness: 0.5 }));
      const ph = new THREE.Mesh(g.phone, pm);
      if (rbRig) {
        // Held in the palm, screen up to the face (placed every frame in apply()).
        e.prop = ph;
        ph.visible = false;
        this.scene.add(ph);
      } else {
        ph.position.set(0, 0.09, 0.03);
        e.hand.add(ph);
      }
    } else if (e.act === 'bag' || e.act === 'plastic') {
      const hand = bones['LeftHand'];
      if (hand) {
        const grp = new THREE.Group();
        if (e.act === 'bag') {
          const bm = clothMat(pick(r, ['#e9e1cf', '#c9b79c', '#2f3d52', '#7a8a6a', '#8c3b3b', '#d8cfc0']), 0.9);
          grp.add(new THREE.Mesh(g.tote, bm));
        } else {
          const pc = pick(r, ['#f3f1ea', '#f3f1ea', '#f4d9dc', '#e6edf4', '#f2e3c4']);
          const pm = cached('plastic-' + pc, () => new THREE.MeshPhysicalMaterial({ color: pc, roughness: 0.32, transmission: 0, transparent: true, opacity: 0.9, sheen: 0.4, sheenColor: new THREE.Color('#ffffff'), side: THREE.DoubleSide }));
          grp.add(new THREE.Mesh(g.plastic, pm));
        }
        e.hand = hand;
        e.prop = grp;
        this.scene.add(grp);
        grp.visible = false;
      }
    } else if (e.act === 'umbrella') {
      const grp = new THREE.Group();
      const col = pick(r, ['#1e293b', '#7f1d1d', '#334155', '#0f3d3e', '#4a2c5a', '#2b2b2b', '#5b6b3a']);
      const cm = cached('umb-' + col, () => new THREE.MeshStandardMaterial({ color: col, roughness: 0.6, side: THREE.DoubleSide }));
      const sm = cached('umb-shaft', () => new THREE.MeshStandardMaterial({ color: '#9ca3af', roughness: 0.3, metalness: 0.7 }));
      grp.add(new THREE.Mesh(g.canopy, cm), new THREE.Mesh(g.shaft, sm));
      e.prop = grp;
      this.scene.add(grp);
      grp.visible = false;
    } else if (e.act === 'trolley') {
      const grp = new THREE.Group();
      const tm = cached('tartan', () => new THREE.MeshStandardMaterial({ map: tartanTex(), roughness: 0.85 }));
      const fm = cached('trolley-frame', () => new THREE.MeshStandardMaterial({ color: '#b7bcc2', roughness: 0.35, metalness: 0.8 }));
      const wm = cached('trolley-wheel', () => new THREE.MeshStandardMaterial({ color: '#141414', roughness: 0.9 }));
      const inner = new THREE.Group();
      inner.add(new THREE.Mesh(g.trolleyBag, tm), new THREE.Mesh(g.trolleyFrame, fm));
      for (const sx of [-0.15, 0.15]) {
        const w = new THREE.Mesh(g.wheel, wm);
        w.position.set(sx, 0.075, -0.05);
        inner.add(w);
      }
      inner.rotation.x = -0.5; // tilted back on its wheels, handle up to the hand
      grp.add(inner);
      grp.position.set(-0.3, 0, -0.5);
      p.obj.add(grp);
      e.prop = grp;
      e.arm = bones['RightArm'];
      e.fore = bones['RightForeArm'];
    }
    if (e.act !== 'none') this.list.push(e);
  }

  /** Pose layers over the mocap; call after mixers update and before rendering. */
  apply(now: number, camPos: THREE.Vector3) {
    const t = now / 1000;
    for (const e of this.list) {
      const o = e.p.obj;
      const vis = o.visible;
      if (e.prop && e.prop.parent === this.scene) e.prop.visible = vis;
      if (!vis) continue;
      const dx = o.position.x - camPos.x, dz = o.position.z - camPos.z;
      const far = dx * dx + dz * dz > LIFE_DIST * LIFE_DIST;
      const busy = e.p.shakeUntil > now || !!e.p.knock || (e.p.react !== null && e.p.react.isRunning() && e.p.react.getEffectiveWeight() > 0.3);
      // Hand-carried props follow the hand even when far (cheap), hanging straight down.
      if ((e.act === 'bag' || e.act === 'plastic') && e.prop && e.hand) {
        e.hand.getWorldPosition(e.prop.position);
        e.prop.rotation.set(0, o.rotation.y, 0);
        e.prop.visible = !e.p.knock;
        continue;
      }
      if (far || busy) {
        if ((e.act === 'umbrella' || e.act === 'phone') && e.prop && e.prop.parent === this.scene) e.prop.visible = false;
        continue;
      }
      const yaw = o.rotation.y + (o.parent && o.parent !== this.scene ? o.parent.rotation.y : 0);
      const fx = Math.sin(yaw), fz = Math.cos(yaw);
      const rx = -Math.cos(yaw), rz = Math.sin(yaw); // character's right
      (e.arm?.parent ?? o).updateWorldMatrix(true, false);
      if (e.act === 'phone') {
        // Upper arm down by the side, forearm up in front of the chest, head bowed to the screen.
        aim(e.arm, _d1.set(fx * 0.18 - rx * 0.12, -0.97, fz * 0.18 - rz * 0.12).normalize());
        aim(e.fore, _d2.set(fx * 0.8 - rx * 0.5, 0.45, fz * 0.8 - rz * 0.5).normalize());
        e.head?.parent?.updateWorldMatrix(false, false);
        aim(e.head, _d1.set(fx * 0.42, 0.9, fz * 0.42).normalize());
        if (e.prop && e.hand) {
          e.hand.updateWorldMatrix(false, false);
          e.hand.getWorldPosition(e.prop.position);
          e.prop.position.y += 0.03;
          e.prop.rotation.set(-0.9, yaw, 0, 'YXZ');
          e.prop.visible = true;
        }
      } else if (e.act === 'eat') {
        // Spoon to mouth every few seconds, otherwise resting on the table edge.
        const cyc = (t + e.phase) % 4.2;
        const up = cyc < 0.5 ? cyc / 0.5 : cyc < 1.2 ? 1 : cyc < 1.7 ? 1 - (cyc - 1.2) / 0.5 : 0;
        const s = up * up * (3 - 2 * up);
        aim(e.arm, _d1.set(fx * (0.45 + 0.15 * s) - rx * 0.1, -0.85 + 0.2 * s, fz * (0.45 + 0.15 * s) - rz * 0.1).normalize());
        aim(e.fore, _d2.set(fx * (0.95 - 0.5 * s) - rx * (0.25 + 0.3 * s), -0.05 + 0.95 * s, fz * (0.95 - 0.5 * s) - rz * (0.25 + 0.3 * s)).normalize());
        e.head?.parent?.updateWorldMatrix(false, false);
        aim(e.head, _d1.set(fx * 0.3 * (1 - s), 0.95, fz * 0.3 * (1 - s)).normalize(), 0.8);
      } else if (e.act === 'umbrella' && e.prop) {
        aim(e.arm, _d1.set(fx * 0.3 - rx * 0.12, -0.92, fz * 0.3 - rz * 0.12).normalize());
        aim(e.fore, _d2.set(fx * 0.6 - rx * 0.2, 0.75, fz * 0.6 - rz * 0.2).normalize());
        e.hand?.getWorldPosition(e.prop.position);
        e.prop.rotation.set(0.08 * Math.cos(yaw), 0, -0.08 * Math.sin(yaw));
        e.prop.visible = true;
      } else if (e.act === 'trolley') {
        // Right hand back on the trolley handle.
        aim(e.arm, _d1.set(-fx * 0.35 - rx * 0.1, -0.93, -fz * 0.35 - rz * 0.1).normalize());
        aim(e.fore, _d2.set(-fx * 0.45, -0.89, -fz * 0.45).normalize());
      }
    }
  }
}

// ------------------------------------------------------------------ walking

/** Ground speed (m/s) of a walk clip with root motion stripped: how fast the planted foot slides back. */
export function measureWalkSpeed(model: THREE.Object3D, mixer: THREE.AnimationMixer, clip: THREE.AnimationClip): number {
  const bones: THREE.Object3D[] = [];
  model.traverse((o: any) => {
    if (o.isBone && (o.name === 'LeftFoot' || o.name === 'RightFoot')) bones.push(o);
  });
  if (bones.length < 2) return 1.4;
  const act = mixer.clipAction(clip);
  act.reset().play();
  act.setEffectiveWeight(1);
  const N = 48, dur = clip.duration;
  const pos: { y: number; z: number }[][] = [[], []];
  const p = new THREE.Vector3();
  for (let i = 0; i <= N; i++) {
    mixer.setTime((i / N) * dur);
    model.updateMatrixWorld(true);
    bones.forEach((b, k) => {
      b.getWorldPosition(p);
      model.worldToLocal(p);
      pos[k].push({ y: p.y, z: p.z });
    });
  }
  act.stop();
  // Planted foot = the lower one; its backward speed is the walking speed.
  let sum = 0, n = 0;
  for (let i = 0; i < N; i++) {
    const k = pos[0][i].y < pos[1][i].y ? 0 : 1;
    const dz = pos[k][i + 1].z - pos[k][i].z;
    if (dz < 0) {
      sum += -dz;
      n++;
    }
  }
  const sc = model.scale.z || 1;
  const v = n ? (sum / n) * (N / dur) * sc : 1.4;
  return v > 0.5 && v < 3 ? v : 1.4;
}

/** Shortest-way eased yaw. */
export function easeYaw(cur: number, target: number, dt: number, rate = 7) {
  let d = target - cur;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return cur + d * Math.min(1, dt * rate);
}

// ------------------------------------------------------------------ extra street walkers

export interface WalkPath {
  points: [number, number][];
  cumLengths: number[];
  totalLength: number;
  /** On a pedestrian mall (Pagoda, Smith, Trengganu, Sago St): the busiest walks. */
  mall?: boolean;
}

function cum(points: [number, number][]): WalkPath {
  const cumLengths = [0];
  for (let i = 1; i < points.length; i++) {
    cumLengths.push(cumLengths[i - 1] + Math.hypot(points[i][0] - points[i - 1][0], points[i][1] - points[i - 1][1]));
  }
  return { points, cumLengths, totalLength: cumLengths[cumLengths.length - 1] };
}

function offsetLine(pts: [number, number][], off: number): [number, number][] {
  return pts.map((p, i) => {
    const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)];
    const dx = b[0] - a[0], dz = b[1] - a[1];
    const l = Math.hypot(dx, dz) || 1;
    return [p[0] + (dz / l) * off, p[1] - (dx / l) * off];
  });
}

/**
 * Walkable lines along Chinatown's pedestrian malls and five-foot ways, from the OSM road list.
 * Lines are resampled every 2 m and cut wherever they hit a building, stall or step.
 */
export function buildStreetWalks(
  roads: { p: [number, number][]; w: number; k: string; n?: string }[],
  blocked: (x: number, z: number) => boolean,
  centre: { x: number; z: number },
  radius: number,
): WalkPath[] {
  const out: WalkPath[] = [];
  for (const r of roads) {
    if (r.k !== 'pedestrian' && r.k !== 'residential') continue;
    const mid = r.p[Math.floor(r.p.length / 2)];
    if (Math.hypot(mid[0] - centre.x, mid[1] - centre.z) > radius) continue;
    const offs = r.k === 'pedestrian' ? [-r.w * 0.32, r.w * 0.32] : [-(r.w / 2 + 1.1), r.w / 2 + 1.1];
    for (const off of offs) {
      const line = offsetLine(r.p, off);
      // resample
      const dense: [number, number][] = [];
      for (let i = 0; i < line.length - 1; i++) {
        const [ax, az] = line[i], [bx, bz] = line[i + 1];
        const n = Math.max(1, Math.ceil(Math.hypot(bx - ax, bz - az) / 2));
        for (let k = 0; k < n; k++) dense.push([ax + ((bx - ax) * k) / n, az + ((bz - az) * k) / n]);
      }
      dense.push(line[line.length - 1]);
      let run: [number, number][] = [];
      const flush = () => {
        if (run.length > 1) {
          const w = cum(run);
          if (w.totalLength >= 34) out.push({ ...w, mall: r.k === 'pedestrian' });
        }
        run = [];
      };
      for (const pt of dense) {
        if (blocked(pt[0], pt[1])) flush();
        else run.push(pt);
      }
      flush();
    }
  }
  return out;
}

/** A companion walking alongside: the same line shifted sideways. */
export function companionPath(w: WalkPath, side: number): WalkPath {
  return cum(offsetLine(w.points, side));
}

// ------------------------------------------------------------------ Rocketbox avatars (Singapore faces)

/** Bodies whose alpha cards (rb_hair) are only eyelashes, not hair. */
const RB_LASH_CARDS = new Set(['mf_abaya', 'Female_Adult_10']);

/**
 * Microsoft Rocketbox avatars (MIT licence) with East Asian, Malay and South Asian faces, converted from FBX
 * to meshopt GLB with Biped bones renamed to the Mixamo names the engine uses (RightArm, LeftUpLeg, Head...).
 * Each file's scene is a root group holding an 'rb_scale' group (centimetres to metres) and the rig.
 */
const RB_FILES = [
  'Male_Adult_16_MaleAdult10', 'Male_Adult_09', 'Male_Adult_01_BusinessMale06', 'Male_Adult_11_BusinessMale02',
  'Male_Adult_11_MaleAdult17', 'Business_Male_02', 'Business_Male_06', 'Male_Adult_15',
  'Female_Adult_03', 'Female_Adult_08_FemaleAdult03', 'Female_Adult_08_BusinessFemale01', 'Female_Adult_17_BusinessFemale03',
  'Business_Female_03', 'Female_Adult_06', 'Chef_Female_01',
  // 红乐 only: the knit-dress body with its textures repainted offline (plain red dress, Female_Adult_03's face,
  // fair skin, bare arms and legs, black flats).
  'Female_Adult_11_Hongle',
] as const;
type RbName = (typeof RB_FILES)[number];

// Street wear for 31 degrees: tees, polos, shorts and short sleeves; office shirts only for office workers;
// tudung and long dress for Malay women. (Bodies with an "_X" suffix carry a Singaporean head from X.)
const RB_BY_TYPE: Record<Archetype, RbName[]> = {
  uncle: ['Male_Adult_01_BusinessMale06'],
  office: ['Male_Adult_11_BusinessMale02', 'Business_Male_02'],
  youngM: ['Male_Adult_16_MaleAdult10', 'Male_Adult_09'],
  student: ['Male_Adult_16_MaleAdult10'],
  tourist: ['Male_Adult_09', 'Male_Adult_16_MaleAdult10'],
  malayM: ['Male_Adult_15'],
  indianM: ['Male_Adult_11_MaleAdult17'],
  auntie: ['Female_Adult_17_BusinessFemale03', 'Female_Adult_08_FemaleAdult03'],
  officeF: ['Business_Female_03', 'Female_Adult_08_FemaleAdult03'],
  youngF: ['Female_Adult_03', 'Female_Adult_08_FemaleAdult03'],
  studentF: ['Female_Adult_08_FemaleAdult03'],
  touristF: ['Female_Adult_03'],
  malayF: ['Female_Adult_06'],
  indianF: ['Female_Adult_08_BusinessFemale01'],
};

/** Bodies whose plain tee/shirt (the centre column of the body atlas) takes a per-person colour. */
const RB_TEE = new Set<RbName>(['Male_Adult_16_MaleAdult10', 'Male_Adult_11_BusinessMale02', 'Male_Adult_11_MaleAdult17', 'Female_Adult_08_FemaleAdult03', 'Female_Adult_08_BusinessFemale01', 'Female_Adult_17_BusinessFemale03']);
const TEE_COLOURS = ['#1f2a44', '#e9e6df', '#6b7280', '#8b5e3c', '#2f4858', '#b8a88a', '#7a2e3a', '#d9c7b8', '#4a5d7a', '#f2f0ea', '#556b2f'];
/** Bodies fitted for longHair.ts (checked for clipping in idle and walk); others keep their own hair. */
const RB_LONG_HAIR = new Set<RbName>(['Female_Adult_11_Hongle', 'Business_Female_03', 'Female_Adult_03', 'Female_Adult_08_FemaleAdult03', 'Female_Adult_08_BusinessFemale01']);
/** Hair cards on swapped heads were painted for other hair colours: darken to black/brown. */
/** Police officers: bodies whose atlas uniformMaterial can repaint (never Male_Adult_16, the player). */
const RB_POLICE_M: Partial<Record<Archetype, RbName[]>> = {
  office: ['Male_Adult_11_BusinessMale02'],
  malayM: ['Male_Adult_11_BusinessMale02'],
  indianM: ['Male_Adult_11_MaleAdult17'],
};
const RB_POLICE_F: RbName[] = ['Female_Adult_08_FemaleAdult03', 'Female_Adult_08_BusinessFemale01', 'Female_Adult_17_BusinessFemale03'];
function policeBody(female: boolean, v: number, look: Look): RbName {
  if (female) return RB_POLICE_F[v % RB_POLICE_F.length];
  const o = RB_POLICE_M[look.archetype] ?? RB_POLICE_M.office!;
  return o[v % o.length];
}

const RB_DARK_HAIR = new Set<RbName>(['Female_Adult_08_FemaleAdult03', 'Female_Adult_08_BusinessFemale01', 'Female_Adult_17_BusinessFemale03']);

export interface RbClips {
  idle: THREE.AnimationClip;
  walk: THREE.AnimationClip;
  jog: THREE.AnimationClip;
  talk: THREE.AnimationClip;
  cook: THREE.AnimationClip;
  phone: THREE.AnimationClip;
}

/** Forest green, kept out of the NPC palette so the player never matches anyone. */
const PLAYER_TEE = '#2f4034';
const PLAYER_JEANS = '#232a3a';
const JEANS_COLOURS = ['#232a3a', '#1b1d22', '#3a4a66', '#8a7f68', '#4b4f55', '#2c3550'];

/**
 * The blue-tee body (Male_Adult_16): tee, sleeves and jeans each sit in their own atlas block, so all three
 * can be recoloured. Jeans are flattened to a clean, even wash (no faded whiskering).
 */
function teeJeansMaterial(src: THREE.MeshStandardMaterial, tee: string, jeans: string) {
  return cached(`rbtj|${src.uuid}|${tee}|${jeans}`, () => {
    const m = src.clone();
    const t = new THREE.Color(tee);
    const j = new THREE.Color(jeans);
    m.onBeforeCompile = (sh) => {
      sh.uniforms.uTee = { value: t };
      sh.uniforms.uJeans = { value: j };
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', '#include <common>\nuniform vec3 uTee;\nuniform vec3 uJeans;')
        .replace('#include <map_fragment>', `#include <map_fragment>
#ifdef USE_MAP
{
  vec2 uv = vec2(vMapUv.x, 1.0 - vMapUv.y); // atlas image rows, top = 0
  vec3 c = diffuseColor.rgb;
  float lum = dot(c, vec3(0.2126, 0.7152, 0.0722));
  float side = 1.0 - step(0.30, uv.x) * step(uv.x, 0.70);
  float jeans = side * step(uv.y, 0.43) * step(0.01, lum);
  float sleeve = side * step(0.43, uv.y) * step(uv.y, 0.585) * step(0.01, lum) * step(c.r, c.b);
  float shirt = step(0.32, uv.x) * step(uv.x, 0.68) * step(uv.y, 0.87) * step(0.01, lum);
  diffuseColor.rgb = mix(c, uTee * clamp(0.55 + lum * 2.0, 0.5, 1.4), max(shirt, sleeve));
  diffuseColor.rgb = mix(diffuseColor.rgb, uJeans * clamp(0.8 + (lum - 0.3) * 0.6, 0.65, 1.0), jeans);
}
#endif`);
    };
    m.customProgramCacheKey = () => 'rb-tee-jeans';
    return withSkin(m);
  });
}

/** Glasses for a Rocketbox head, fitted from its eye bones. Call in the rest pose, before attachLongHair. */
function dressRocketboxHead(model: THREE.Object3D, L: Look) {
  if (L.glasses) attachRectGlasses(model);
}

/**
 * 红乐 Hóng Lè, founder of the fictional Megaswee (src/story): early thirties, fair, long straight black hair
 * with a side part, a simple sleeveless knee-length red dress and black flats. The body is Rocketbox
 * Female_Adult_11 (the one Rocketbox woman in a dress) wearing Female_Adult_03's face, both textures repainted
 * offline (tools/hongle-dress.py). An original design, not based on any real person.
 */
export function hongleLook(): Look {
  return {
    archetype: 'officeF', female: true, top: '#8e1119', bottom: '#8e1119', shoe: '#141212', pattern: 'plain',
    skin: [1.68, 1.48, 1.3], hair: '#17130f', hairStyle: 'long', glasses: false, beard: false,
    height: 1, build: 0.97, special: 'hongle',
  };
}

/**
 * SPF uniform on a Rocketbox body atlas: shirt and trousers become police blue with the cloth's own
 * folds kept but its print and wash flattened, and footwear goes black. Atlas blocks per body family
 * (image rows, top = 0): Male_Adult_11 has the collared shirt down the centre column and jeans in the
 * lower side blocks; Female_Adult_08/17 have the tee in the centre column and jeans in the upper side blocks.
 */
function uniformMaterial(src: THREE.MeshStandardMaterial, family: 'm11' | 'f08', shirt: string, trousers: string) {
  return cached(`rbspf|${src.uuid}|${family}|${shirt}|${trousers}`, () => {
    const m = src.clone();
    m.roughness = 0.78;
    const s = new THREE.Color(shirt);
    const t = new THREE.Color(trousers);
    m.onBeforeCompile = (sh) => {
      sh.uniforms.uShirt = { value: s };
      sh.uniforms.uTrousers = { value: t };
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', '#include <common>\nuniform vec3 uShirt;\nuniform vec3 uTrousers;')
        .replace('#include <map_fragment>', `#include <map_fragment>
#ifdef USE_MAP
{
  vec2 uv = vMapUv;
  vec3 c = diffuseColor.rgb;
  float lum = dot(c, vec3(0.2126, 0.7152, 0.0722));
  float skin = smoothstep(0.05, 0.12, c.r - c.b) * smoothstep(0.02, 0.06, c.r - c.g) * step(0.08, lum);
  float centre = step(0.29, uv.x) * step(uv.x, 0.705);
  float sides = 1.0 - centre;
  float lit = step(0.012, lum);
${family === 'm11'
  ? `  float collar = step(abs(uv.x - 0.5), 0.105) * step(0.03, uv.y);
  float shirt = lit * max(max(centre * step(0.14, uv.y), collar), sides * step(0.4, uv.y) * step(uv.y, 0.555));
  float trousers = sides * step(0.555, uv.y) * lit;
  float shoes = step(uv.y, 0.14) * step(0.2, uv.x) * step(uv.x, 0.8) * (1.0 - step(0.4, uv.x) * step(uv.x, 0.6)) * lit * step(lum, 0.3);`
  : `  float shirt = centre * step(0.125, uv.y) * lit;
  float trousers = (sides * step(uv.y, 0.42) + centre * step(uv.y, 0.125)) * lit;
  float shoes = sides * step(0.68, uv.y) * step(0.16, abs(uv.x - 0.5)) * step(abs(uv.x - 0.5), 0.34) * lit * step(lum, 0.3);`}
  // folds from the luminance, print and fading squashed to a narrow band
  float fold = clamp(0.82 + (lum - 0.35) * 0.45, 0.62, 1.05);
  diffuseColor.rgb = mix(c, uShirt * fold, shirt);
  diffuseColor.rgb = mix(diffuseColor.rgb, uTrousers * fold, trousers);
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.025) * clamp(lum / 0.12, 0.5, 2.2), shoes);
}
#endif`);
    };
    m.customProgramCacheKey = () => `rb-spf-${family}`;
    return withSkin(m);
  });
}

/**
 * 红乐's body and head (whose chest is part of the neckline): the red dress has a little silk sheen (lower
 * roughness, picked out of the texture by colour), the black leather flats a little too; skin stays as it was.
 */
function silkMaterial(src: THREE.MeshStandardMaterial) {
  return cached(`rbsilk|${src.uuid}`, () => {
    const m = src.clone();
    m.onBeforeCompile = (sh) => {
      sh.fragmentShader = sh.fragmentShader.replace(
        '#include <roughnessmap_fragment>',
        `#include <roughnessmap_fragment>
#ifdef USE_MAP
{
  vec3 c = texture2D(map, vMapUv).rgb;
  float red = 1.0 - smoothstep(0.06, 0.16, c.g / max(c.r, 1e-3));
  float shoe = 1.0 - smoothstep(0.004, 0.01, dot(c, vec3(0.333)));
  roughnessFactor = mix(roughnessFactor, 0.42, max(red, shoe * 0.8));
}
#endif`,
      );
    };
    m.customProgramCacheKey = () => 'rb-silk';
    return withSkin(m);
  });
}

/** Recolours a tee by luminance inside the shirt column of the body atlas (sleeves/trousers/skin untouched). */
function teeMaterial(src: THREE.MeshStandardMaterial, colour: string) {
  return cached(`rbtee|${src.uuid}|${colour}`, () => {
    const m = src.clone();
    const c = new THREE.Color(colour);
    m.onBeforeCompile = (sh) => {
      sh.uniforms.uTee = { value: c };
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', '#include <common>\nuniform vec3 uTee;')
        .replace('#include <map_fragment>', `#include <map_fragment>
#ifdef USE_MAP
{
  vec2 uv = vMapUv;
  float inShirt = step(0.3, uv.x) * step(uv.x, 0.7) * step(uv.y, 0.9);
  vec3 c = diffuseColor.rgb;
  float lum = dot(c, vec3(0.2126, 0.7152, 0.0722));
  float skin = smoothstep(0.05, 0.12, c.r - c.b) * smoothstep(0.02, 0.06, c.r - c.g);
  float k = inShirt * (1.0 - skin) * step(0.015, lum);
  diffuseColor.rgb = mix(c, uTee * clamp(lum / 0.22, 0.25, 1.6), k);
}
#endif`);
    };
    m.customProgramCacheKey = () => 'rb-tee';
    return withSkin(m);
  });
}

/** Mask-driven recolour for the wider crowd (crowdCatalog.ts): up to two garments or hair / headscarf per material. */
/** span: how far the texel's own shading may carry the new colour (hair keeps more of its strands than cloth its folds) */
interface Slot { colour: THREE.Color | null; lum: number; channel: [number, number, number]; span?: [number, number] }
const WHITE_MASK = (() => {
  const t = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1);
  t.needsUpdate = true;
  return t;
})();
function crowdMaterial(src: THREE.MeshStandardMaterial, mask: THREE.Texture | null, a: Slot, b: Slot | null) {
  const hex = (x: Slot | null) => (x?.colour ? x.colour.getHexString() : '-');
  return cached(`rbx|${src.uuid}|${hex(a)}|${hex(b)}|${a.span ?? ''}`, () => {
    const m = src.clone();
    const u = {
      uZbMask: { value: mask ?? WHITE_MASK },
      uZbA: { value: a.colour ?? new THREE.Color() }, uZbALum: { value: Math.max(a.lum, 0.004) },
      uZbAOn: { value: new THREE.Vector3(...a.channel).multiplyScalar(a.colour ? 1 : 0) },
      uZbB: { value: b?.colour ?? new THREE.Color() }, uZbBLum: { value: Math.max(b?.lum ?? 1, 0.004) },
      uZbBOn: { value: new THREE.Vector3(...(b?.channel ?? [0, 0, 0])).multiplyScalar(b?.colour ? 1 : 0) },
      uZbASpan: { value: new THREE.Vector2(...(a.span ?? [0.3, 1.7])) },
      uZbBSpan: { value: new THREE.Vector2(...(b?.span ?? [0.3, 1.7])) },
    };
    m.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, u);
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', '#include <common>\nuniform sampler2D uZbMask;\nuniform vec3 uZbA;\nuniform vec3 uZbB;\nuniform float uZbALum;\nuniform float uZbBLum;\nuniform vec3 uZbAOn;\nuniform vec3 uZbBOn;\nuniform vec2 uZbASpan;\nuniform vec2 uZbBSpan;')
        .replace('#include <map_fragment>', `#include <map_fragment>
#ifdef USE_MAP
{
  // the garment's own folds and print carried by its luminance relative to the garment's average
  vec3 zm = texture2D(uZbMask, vMapUv).rgb;
  vec3 c = diffuseColor.rgb;
  float lum = dot(c, vec3(0.2126, 0.7152, 0.0722));
  float wa = clamp(dot(zm, uZbAOn), 0.0, 1.0);
  float wb = clamp(dot(zm, uZbBOn), 0.0, 1.0);
  c = mix(c, uZbA * clamp(lum / uZbALum, uZbASpan.x, uZbASpan.y), wa);
  diffuseColor.rgb = mix(c, uZbB * clamp(lum / uZbBLum, uZbBSpan.x, uZbBSpan.y), wb);
}
#endif`);
    };
    m.customProgramCacheKey = () => 'rb-crowd';
    if (mask) m.userData.zbMask = mask; // (memory accounting in tests)
    return withSkin(m);
  });
}

/**
 * A headscarf's crochet fringe (Female_Adult_06's alpha cards) closed into solid cloth with a fringed hem: its lace
 * holes show the dress beneath, which in other colours reads as torn patches. Alpha is blurred and re-thresholded.
 */
function solidLace(t: THREE.Texture): THREE.Texture {
  const img = t.image as CanvasImageSource & { width: number; height: number };
  if (!img?.width) return t;
  try {
    const w = img.width, h = img.height;
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    const g = c.getContext('2d', { willReadFrequently: true })!;
    g.drawImage(img, 0, 0);
    const d = g.getImageData(0, 0, w, h);
    const a = new Float32Array(w * h);
    for (let i = 0; i < w * h; i++) a[i] = d.data[i * 4 + 3] / 255;
    const r = Math.max(1, Math.round(w / 128)); // ~2 px at 256
    const blur = (src: Float32Array, dx: number, dy: number) => {
      const out = new Float32Array(w * h);
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
        let s = 0, n = 0;
        for (let k = -r; k <= r; k++) {
          const xx = x + k * dx, yy = y + k * dy;
          if (xx < 0 || yy < 0 || xx >= w || yy >= h) continue;
          s += src[yy * w + xx];
          n++;
        }
        out[y * w + x] = s / n;
      }
      return out;
    };
    const b = blur(blur(a, 1, 0), 0, 1);
    for (let i = 0; i < w * h; i++) {
      const closed = b[i] > 0.42 ? 1 : 0;
      d.data[i * 4 + 3] = Math.round(255 * Math.max(a[i], closed));
    }
    g.putImageData(d, 0, 0);
    const out = new THREE.CanvasTexture(c);
    out.flipY = t.flipY;
    out.colorSpace = t.colorSpace;
    out.wrapS = t.wrapS;
    out.wrapT = t.wrapT;
    return out;
  } catch {
    return t;
  }
}

/** Mean linear luminance of a texture's opaque texels (hair cards), read once from a 32 px copy. */
function meanLum(t: THREE.Texture | null | undefined): number {
  const img = t?.image as CanvasImageSource | undefined;
  if (!img) return 0.02;
  try {
    const c = document.createElement('canvas');
    c.width = c.height = 32;
    const g = c.getContext('2d', { willReadFrequently: true })!;
    g.drawImage(img, 0, 0, 32, 32);
    const d = g.getImageData(0, 0, 32, 32).data;
    let sum = 0, w = 0;
    const lin = (v: number) => ((v /= 255) <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4));
    for (let i = 0; i < d.length; i += 4) {
      const a = d[i + 3] / 255;
      if (a < 0.4) continue;
      sum += (0.2126 * lin(d[i]) + 0.7152 * lin(d[i + 1]) + 0.0722 * lin(d[i + 2])) * a;
      w += a;
    }
    return w ? Math.max(sum / w, 0.004) : 0.02;
  } catch {
    return 0.02;
  }
}

export type CrowdTier = 'low' | 'medium' | 'high';

/** Where a person will be and who they are with, for the picker (crowdCatalog.ts). */
export interface RbMakeOpts {
  at?: { x: number; z: number };
  /** a child (walking beside a parent) */
  child?: boolean;
  /** same ethnicity as this (a child beside a parent) */
  eth?: Ethnicity;
  /** a named local: keep to the look's archetype (an "uncle" stays an older Chinese man) */
  keepArchetype?: boolean;
  /** this body (debug sheets) */
  force?: string;
}

const ARCH_FILTER: Record<Archetype, Pick<PickWant, 'eth' | 'age'>> = {
  uncle: { eth: ['chinese'], age: ['elder'] }, auntie: { eth: ['chinese'], age: ['elder'] },
  office: { eth: ['chinese'], age: ['adult', 'young'] }, officeF: { eth: ['chinese'], age: ['adult', 'young'] },
  student: { eth: ['chinese'], age: ['young'] }, studentF: { eth: ['chinese'], age: ['young'] },
  youngM: { eth: ['chinese'], age: ['young', 'adult'] }, youngF: { eth: ['chinese'], age: ['young', 'adult'] },
  malayM: { eth: ['malay'] }, malayF: { eth: ['malay'] }, indianM: { eth: ['indian'] }, indianF: { eth: ['indian'] },
  tourist: { eth: ['white', 'black', 'eurasian'] }, touristF: { eth: ['white', 'black', 'eurasian'] },
};

/** The archetype a picked body reads as (props, walking pace, the inspect layer). */
function archetypeOf(b: PoolBody): Archetype {
  const f = b.sex === 'f';
  if (b.eth === 'malay') return f ? 'malayF' : 'malayM';
  if (b.eth === 'indian') return f ? 'indianF' : 'indianM';
  if (b.eth === 'white' || b.eth === 'black') return f ? 'touristF' : 'tourist';
  if (b.age === 'elder') return f ? 'auntie' : 'uncle';
  if (b.roles.includes('office')) return f ? 'officeF' : 'office';
  return f ? 'youngF' : 'youngM';
}

/** The graphics tier for the crowd: ?tier= (or ?gfx=) first, else the engine's. */
export function crowdTier(engineTier?: string): CrowdTier {
  const q = new URLSearchParams(typeof location !== 'undefined' ? location.search : '');
  const t = q.get('tier') ?? q.get('gfx') ?? engineTier;
  return t === 'low' || t === 'high' ? t : 'medium';
}

export async function loadRocketbox(loadGltf: (url: string) => Promise<any>, opts: { tier?: string } = {}) {
  // Only this tier's share of the pool is downloaded (crowdCatalog.ts RESIDENT_CAP): the bodies the engine names
  // (player, police, hawkers, 红乐) and a spread over the crowd mix.
  const tier = crowdTier(opts.tier);
  const wanted = chooseResident(RESIDENT_CAP[tier]);
  const texLoader = new THREE.TextureLoader();
  const loadMask = (url: string) =>
    texLoader.loadAsync(url).then((t) => {
      t.flipY = false;
      t.colorSpace = THREE.NoColorSpace;
      t.wrapS = t.wrapT = THREE.RepeatWrapping;
      return t;
    });
  const [anims, ...loaded] = await Promise.all([
    Promise.all([loadGltf('/models/rb/rb_m_anims.glb'), loadGltf('/models/rb/rb_f_anims.glb')]),
    ...wanted.map((b) =>
      Promise.all([loadGltf(b.url), b.maskUrl ? loadMask(b.maskUrl).catch(() => null) : Promise.resolve(null)]).catch((e) => {
        console.warn('rocketbox body', b.name, e);
        return null;
      }),
    ),
  ]);
  const clipSet = (g: any): RbClips => {
    const get = (n: string) => g.animations.find((a: THREE.AnimationClip) => a.name === n) as THREE.AnimationClip;
    return { idle: get('idle'), walk: get('walk'), jog: get('jog'), talk: get('talk'), cook: get('talk'), phone: get('phone') };
  };
  const M = clipSet(anims[0]);
  const F = clipSet(anims[1]);
  // hip height of the clips' own skeleton (centimetres): a body whose hips sit much lower (children) gets clips
  // with the root's height scaled to match, or it would float
  const animHip = (g: any) => (g.scene.getObjectByName('Bip01') as THREE.Object3D | undefined)?.position.y ?? 0;
  const hipM = animHip(anims[0]), hipF = animHip(anims[1]);
  const scaledClips = (set: RbClips, k: number): RbClips => {
    const one = (c: THREE.AnimationClip) => {
      const cc = c.clone();
      for (const t of cc.tracks) if (t.name === 'Bip01.position') for (let i = 1; i < t.values.length; i += 3) t.values[i] *= k;
      return cc;
    };
    const idle = one(set.idle), talk = one(set.talk);
    return { idle, walk: one(set.walk), jog: one(set.jog), talk, cook: talk, phone: one(set.phone) };
  };
  interface Loaded { scene: THREE.Object3D; height: number; hip: number; body: PoolBody; mask: THREE.Texture | null; hairLum: number; clips: RbClips | null; crowd: RbCrowdEntry | null }
  const scenes = new Map<string, Loaded>();
  const hd = new RbHd();
  wanted.forEach((b, i) => {
    const got = loaded[i];
    if (!got) return;
    const sc = got[0].scene as THREE.Object3D;
    let hairLum = 0.02;
    // The hair cards come out of the conversion as flat dark slabs over the crown and down the back (patchy,
    // camouflage-like); the head textures already paint the hair, so the cards are dropped. Kept: a headscarf's
    // fringe (its cards are the scarf) and the bodies whose cards are only eyelashes.
    const slot = b.crowd?.headSlot ?? RB_LEGACY_MASK.get(b.name)?.headSlot;
    if (slot !== 'scarf' && !RB_LASH_CARDS.has(b.name)) {
      const cards: THREE.Object3D[] = [];
      sc.traverse((o: any) => {
        if (o.isMesh && (o.material as THREE.Material)?.name === 'rb_hair') cards.push(o);
      });
      for (const o of cards) o.removeFromParent();
    }
    sc.traverse((o: any) => {
      if (!o.isMesh) return;
      const m = o.material as THREE.MeshStandardMaterial;
      // Skin and cloth both read better slightly matte under the tropical sun.
      if (m.name === 'rb_head') m.roughness = 0.62;
      if (m.name === 'rb_body') m.roughness = 0.82;
      if (m.name === 'rb_hair' && (b.crowd?.headSlot ?? RB_LEGACY_MASK.get(b.name)?.headSlot) === 'scarf' && m.map) m.map = solidLace(m.map);
      if (m.name === 'rb_hair') {
        m.roughness = 0.55;
        if (RB_DARK_HAIR.has(b.name as RbName)) m.color.setRGB(0.16, 0.12, 0.1);
        hairLum = meanLum(m.map) * (RB_DARK_HAIR.has(b.name as RbName) ? 0.025 : 1);
      }
    });
    hd.registerBody(b.name, sc, b.crowd?.hd);
    sc.updateMatrixWorld(true);
    // Bind-pose height (head top bone) and hip height, in metres.
    const p = new THREE.Vector3();
    const top = sc.getObjectByName('HeadTop_End');
    const hip = sc.getObjectByName('Bip01');
    const height = top ? top.getWorldPosition(p).y + 0.02 : 1.8;
    const k = hip ? hip.position.y / (b.sex === 'f' ? hipF : hipM) : 1;
    const clips = hip && Math.abs(k - 1) > 0.06 ? scaledClips(b.sex === 'f' ? F : M, k) : null;
    scenes.set(b.name, { scene: sc, height, hip: hip ? hip.getWorldPosition(p).y : 0.9, body: b, mask: got[1], hairLum, clips, crowd: b.crowd ?? RB_LEGACY_MASK.get(b.name) ?? null });
  });
  const residentStreet = [...scenes.values()].map((s) => s.body).filter((b) => b.street);
  const picker = new CrowdPicker(residentStreet);
  const anyOf = (female: boolean) => residentStreet.find((b) => b.sex === (female ? 'f' : 'm') && b.age !== 'child')?.name ?? 'Male_Adult_16_MaleAdult10';
  return {
    tier,
    picker,
    /** names of the bodies loaded this session */
    resident: [...scenes.keys()],
    make(female: boolean, v: number, look: Look | null, role: LookRole, mo: RbMakeOpts = {}) {
      let name: string;
      let picked: PoolBody | null = null;
      // The player: young Singaporean Chinese man, short black hair, plain tee, jeans, white sneakers.
      if (!look) name = 'Male_Adult_16_MaleAdult10';
      else if (look.special === 'hongle') name = 'Female_Adult_11_Hongle';
      else if (role === 'police') name = policeBody(female, v, look);
      else if (role === 'cook' && !(picked =
        picker.pick({ female, role: 'cook', at: mo.at }, rng(v * 5113 + (female ? 17 : 5)))
        // (the low and medium tiers may hold few older locals in everyday clothes: any local adult then)
        ?? picker.pick({ female, role: 'npc', eth: ['chinese', 'malay', 'indian', 'eurasian'], age: ['adult', 'elder', 'young'], at: mo.at }, rng(v * 5113 + 3))))
        name = female ? (v % 3 === 2 ? 'Female_Adult_06' : 'Chef_Female_01') : v % 2 ? 'Male_Adult_01_BusinessMale06' : 'Male_Adult_11_MaleAdult17';
      else if (role === 'cook' && picked) {
        // hawkers come from the same pool as everyone else, so no two stalls share a cook
        name = picked.name;
        look.body = picked.name;
      } else {
        // Everyone else (walkers, queues, diners, drivers, locals): the anti-repeat picker over the resident pool.
        const r0 = rng(v * 7349 + (female ? 31 : 0) + 11);
        const want: PickWant = { female, role: mo.keepArchetype ? 'npc' : role === 'diner' ? 'diner' : 'ped', child: mo.child, at: mo.at };
        if (mo.keepArchetype) Object.assign(want, ARCH_FILTER[look.archetype]);
        if (mo.eth) want.eth = [mo.eth];
        picked = mo.force ? scenes.get(mo.force)?.body ?? null
          : picker.pick(want, r0) ?? (mo.keepArchetype ? picker.pick({ ...want, eth: undefined, age: undefined }, r0) : null);
        if (picked) {
          name = picked.name;
          female = picked.sex === 'f'; // (forced bodies) clips and heights follow the body
          look.archetype = archetypeOf(picked);
          look.body = picked.name;
          look.child = picked.age === 'child';
          if (look.hairStyle === 'long' && !RB_LONG_HAIR.has(name as RbName)) look.hairStyle = 'orig';
        } else {
          const opts = RB_BY_TYPE[look.archetype];
          name = opts[v % opts.length];
        }
      }
      if (!scenes.has(name)) name = anyOf(female);
      const src = scenes.get(name)!;
      const model = cloneSkinned(src.scene);
      // Real Singaporean heights: men about 1.64-1.78 m, women 1.53-1.66 m; children 1.08-1.38 m.
      const r = rng(v * 977 + (female ? 7 : 3));
      const child = src.body.age === 'child';
      const target = !look ? 1.74 : look.special === 'hongle' ? 1.63 : child ? 1.08 + r() * 0.3 : female ? 1.53 + r() * 0.13 : 1.64 + r() * 0.14;
      const f = target / src.height;
      const inner = model.getObjectByName('rb_scale');
      if (inner) inner.scale.multiplyScalar(f);
      if (look) {
        look.height = 1;
        look.build = 0.96 + r() * 0.08; // +-4%
      }
      const cop = role === 'police' && look ? look : null;
      const tee = RB_TEE.has(name as RbName) ? (!look ? PLAYER_TEE : TEE_COLOURS[Math.floor(r() * TEE_COLOURS.length)]) : null;
      const jeans = name === 'Male_Adult_16_MaleAdult10' ? (!look ? PLAYER_JEANS : JEANS_COLOURS[Math.floor(r() * JEANS_COLOURS.length)]) : null;
      const hongle = look?.special === 'hongle';
      // The wider crowd's own colours: top, bottom, hair or headscarf (masks from tools/rocketbox-crowd.py).
      const cw = look && (picked || role === 'diner' || role === 'ped') ? src.crowd : null;
      let slots: { top: Slot; bottom: Slot | null; head: Slot | null; hair: Slot | null } | null = null;
      let extra: 'delivery' | 'school' | null = null;
      if (cw && look && src.body.street) {
        const pk = (a: string[] | undefined, k: number, keep = 0) => {
          if (!a) return null;
          const i = Math.floor(r() * (a.length + keep) + k * 5) % (a.length + keep);
          return i < a.length ? a[i] : null; // `keep` extra chances of the garment's own colour
        };
        const eth = src.body.eth;
        const roll = r();
        if (src.body.roles.includes('student') && src.body.age !== 'elder' && roll < 0.3 && (role === 'ped' || role === 'diner')) extra = 'school';
        else if (!female && cw.top && /tee|polo|hoodie/.test(cw.top) && src.body.age !== 'child' && roll > 0.9 && role === 'ped') extra = 'delivery';
        const hc = cw.headSlot === 'hair' ? hairColour(r, eth, src.body.age) : cw.headSlot === 'scarf' ? pk(PALETTE.scarf, 0) : null;
        const base = Math.floor(r() * 997);
        const variant = picker.variant(src.body, mo.at, (k) => {
          const top = extra === 'school' ? SCHOOL_TOP : extra === 'delivery' ? DELIVERY_TOP[(base + k) % 3] : pk(cw.top ? PALETTE[cw.top] : undefined, k + base, 2);
          const bottom = extra === 'school' ? SCHOOL_BOTTOM[(base + k) % SCHOOL_BOTTOM.length] : pk(cw.bottom ? PALETTE[cw.bottom] : undefined, k * 3 + base, 2);
          return `${top ?? '-'}|${bottom ?? '-'}|${hc ?? '-'}`;
        });
        const [top, bottom] = variant.split('|').map((x) => (x === '-' ? null : new THREE.Color(x)));
        const hcol = hc ? new THREE.Color(hc) : null;
        slots = {
          top: { colour: cw.top ? top : null, lum: cw.topLum, channel: [1, 0, 0] },
          bottom: { colour: cw.bottom ? bottom : null, lum: cw.bottomLum, channel: [0, 1, 0] },
          head: hcol ? { colour: hcol, lum: cw.headLum, channel: [0, 0, 1], span: [0.15, 3.2] } : null,
          // alpha cards: hair and lashes, or the headscarf's lace fringe (Female_Adult_06); Female_Adult_10's cards are
          // only her lashes
          hair: hcol ? { colour: hcol, lum: src.hairLum, channel: [1, 1, 1], span: [0.15, 3.2] } : null,
        };
        picker.record(src.body, variant, mo.at);
      } else if (picked) picker.record(picked, `${tee ?? ''}|${jeans ?? ''}`, mo.at);
      const recolour = (m: any) =>
        hongle && (m?.name === 'rb_body' || m?.name === 'rb_head') ? silkMaterial(m) // the head mesh carries her collar
        : slots && m?.name === 'rb_body' ? (slots.top.colour || slots.bottom?.colour ? crowdMaterial(m, src.mask, slots.top, slots.bottom) : m)
        : slots && m?.name === 'rb_head' ? (slots.head ? crowdMaterial(m, src.mask, slots.head, null) : m)
        : slots && m?.name === 'rb_hair' ? (slots.hair ? crowdMaterial(m, null, slots.hair, null) : m)
        : m?.name !== 'rb_body' ? m
        : cop ? uniformMaterial(m, female ? 'f08' : 'm11', cop.top, cop.bottom)
        : !tee ? m : jeans ? teeJeansMaterial(m, tee, jeans) : teeMaterial(m, tee);
      model.traverse((o: any) => {
        if (!o.isMesh) return;
        o.castShadow = true;
        o.receiveShadow = true;
        o.frustumCulled = false;
        o.material = Array.isArray(o.material) ? o.material.map(recolour) : recolour(o.material);
      });
      if (hongle) dressRocketboxHead(model, look!);
      // Glasses now and then on the street crowd (more of the elders); never children or 红乐's look-alikes.
      else if (look && picked && !child) {
        const gp = src.body.age === 'elder' ? 0.42 : src.body.age === 'young' ? 0.16 : 0.24;
        if (r() < gp) attachRectGlasses(model, pick(r, ['#ffffff', '#3a3a3a', '#ffffff', '#8c8c8c', '#5a4030']));
      }
      if (extra === 'delivery' || (picked && !child && (src.body.roles.includes('student') || src.body.roles.includes('tourist')) && r() < 0.35 && role === 'ped')) {
        attachBackpack(model, extra === 'delivery' ? 'box' : 'pack', extra === 'delivery' ? '#202326' : pick(r, ['#1f2937', '#334155', '#3f3f46', '#14532d', '#7c2d12', '#1e3a8a', '#6b7280']));
      }
      if (extra === 'school' && look) look.archetype = female ? 'studentF' : 'student';
      // Long hair replaces the body's own (short, bun or ponytail) hair mesh.
      if (look?.hairStyle === 'long' && female && RB_LONG_HAIR.has(name as RbName)) {
        model.traverse((o: any) => {
          if (o.isMesh && (o.material as THREE.Material)?.name === 'rb_hair') o.visible = false;
        });
        const fit = name === 'Business_Female_03' ? 'slim' : name === 'Female_Adult_03' ? 'nape' : 'baked';
        // The other heads carry dark hair of their own at the hairline: keep the lengths dark to match.
        const hc = new THREE.Color(look.hair);
        const colour = fit === 'slim' || hc.r + hc.g + hc.b < 0.12 ? look.hair : '#2b1d16';
        // 红乐's head mesh (Female_Adult_11) is about 13% narrower and a little lower than the one the hair was
        // measured on.
        attachLongHair(model, colour, (female ? F : M).idle, fit, name === 'Female_Adult_11_Hongle' ? [0.87, 0.95, 1] : [1, 1, 1]);
        model.userData.longHair = true;
      }
      model.userData.rocketbox = name;
      if (child) model.userData.child = true;
      // (elders take a hurried step back from a car instead of diving aside: GameEngine reads it off person.obj)
      if (src.body.age === 'elder') model.userData.zbAge = 'elder';
      hd.track(model);
      return { model, clips: src.clips ?? (female ? F : M), hip: src.hip * f, child };
    },
    /** Close-up 2048 px maps for the bodies nearest the camera (peopleHd.ts); call update() every frame. */
    hd,
  };
}

/**
 * A backpack (students, tourists) or a food-delivery rider's insulated box, fitted in the rest pose to the
 * upper spine: a holder bone-child aligned with the model's own axes (+z forward), so the bag sits on the back
 * whatever the Biped bone axes are, and follows the spine as they walk.
 */
function attachBackpack(model: THREE.Object3D, kind: 'pack' | 'box', colour: string) {
  model.updateMatrixWorld(true);
  const spine = model.getObjectByName('Spine2') ?? model.getObjectByName('Spine1');
  const neck = model.getObjectByName('Neck');
  if (!spine || !neck) return;
  const q = new THREE.Quaternion();
  model.matrixWorld.decompose(new THREE.Vector3(), q, new THREE.Vector3());
  const sp = spine.getWorldPosition(new THREE.Vector3());
  const np = neck.getWorldPosition(new THREE.Vector3());
  const want = new THREE.Matrix4().compose(sp, q, new THREE.Vector3(1, 1, 1));
  const holder = new THREE.Object3D();
  holder.name = kind === 'box' ? 'deliveryBox' : 'backpack';
  holder.matrixAutoUpdate = false;
  holder.matrix.copy(new THREE.Matrix4().copy(spine.matrixWorld).invert().multiply(want));
  spine.add(holder);
  // torso depth from the rest pose: the back is about 11-13 cm behind the spine bones
  const up = Math.max(0.05, np.y - sp.y); // spine to neck, metres
  const g = geo();
  if (kind === 'pack') {
    const m = new THREE.Mesh(g.backpack, clothMat(colour, 0.8));
    m.position.set(0, up * 0.15 - 0.05, 0.1);
    m.scale.setScalar(0.92);
    m.castShadow = true;
    holder.add(m);
  } else {
    const box = new THREE.Mesh(deliveryBoxGeo(), cached('delivery-box', () => new THREE.MeshStandardMaterial({ color: colour, roughness: 0.7 })));
    box.position.set(0, up * 0.5 - 0.1, -0.31);
    box.castShadow = true;
    holder.add(box);
  }
}

let DELIVERY_BOX: THREE.BufferGeometry | null = null;
/** An insulated food-delivery box: 40 x 40 x 30 cm, rounded edges, two shoulder straps. */
function deliveryBoxGeo() {
  if (DELIVERY_BOX) return DELIVERY_BOX;
  const s = new THREE.Shape();
  const w = 0.2, h = 0.2, r = 0.035;
  s.moveTo(-w + r, -h);
  s.lineTo(w - r, -h);
  s.quadraticCurveTo(w, -h, w, -h + r);
  s.lineTo(w, h - r);
  s.quadraticCurveTo(w, h, w - r, h);
  s.lineTo(-w + r, h);
  s.quadraticCurveTo(-w, h, -w, h - r);
  s.lineTo(-w, -h + r);
  s.quadraticCurveTo(-w, -h, -w + r, -h);
  const box = new THREE.ExtrudeGeometry(s, { depth: 0.26, bevelEnabled: true, bevelThickness: 0.02, bevelSize: 0.015, bevelSegments: 2, curveSegments: 4 });
  box.translate(0, 0, -0.13);
  const strap = (x: number) => {
    const t = new THREE.TorusGeometry(0.13, 0.012, 4, 16, Math.PI * 0.95);
    t.rotateY(Math.PI / 2);
    t.scale(1, 1.3, 0.9);
    t.translate(x, 0.02, 0.2);
    return t.toNonIndexed();
  };
  DELIVERY_BOX = mergeGeometries([box.toNonIndexed(), strap(-0.09), strap(0.09)])!;
  DELIVERY_BOX.computeVertexNormals();
  return DELIVERY_BOX;
}

const cloneSkinned = (o: THREE.Object3D) => SkeletonUtils.clone(o) as THREE.Object3D;

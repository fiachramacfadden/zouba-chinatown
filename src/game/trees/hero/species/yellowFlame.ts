import type { HeroSpecies } from '../types';

// Yellow Flame, Peltophorum pterocarpum (DC.) Backer ex K.Heyne (Fabaceae). Sources in REFS.md:
//  - Trees.SG inventory: 184 in the surveyed window (the commonest street tree there, 23 % of its
//    trunk basal area); the 142 trees of 9 m and over: girth median 2.0 m, height band mostly
//    12-15 m, planted about 29 years ago.
//  - PROSEA, World Agroforestry: crown dense and spreading, flat-topped at first, then
//    umbrella-shaped as the outer branches lengthen and droop; bark smooth and grey; young shoots
//    and buds with rusty hairs.
//  - NParks FFW 3056, Kew POWO, Hong Kong Greening: leaves bipinnate 30-60 cm, 7-15 pairs of
//    pinnae (FFW: 16-20 pinnae), 10-20 pairs of leaflets per pinna, leaflets oblong 8-25 x 4-10 mm,
//    tip rounded and notched, deep green above, paler below.
//  - Flowers yellow, 25-40 mm, crinkled petals, in erect panicles above the leaves; pods flat,
//    winged, 5-10 x 2.5 cm, red then copper then dark brown, persistent. Leaf drop Jan-Feb
//    (Wild Singapore). Flowering months in Singapore: not found.
export const YELLOW_FLAME: HeroSpecies = {
  id: 'yellowFlame',
  scientific: 'Peltophorum pterocarpum',
  common: 'Yellow Flame',
  chinese: '盾柱木',
  matches: ['Peltophorum'],
  height: 14,
  girth: 1.9,
  crown: {
    base: 0.26,
    spread: 0.62,
    // umbrella: narrow low, widest high up, a flat top
    profile: (v) => {
      if (v < 0) return 0;
      const rise = Math.min(1, 0.45 + v * 0.95);
      const top = Math.pow(Math.max(0, 1 - Math.pow(Math.max(0, v - 0.55) / 0.45, 3)), 0.5);
      return rise * top;
    },
    shell: 0.3,
    shellBias: 0.75,
    clump: 1.8,
    clumping: 0.5,
    fringeDrop: 0.08,
  },
  arch: {
    forkHeight: [2.8, 3.6],
    scaffolds: [4, 6],
    scaffoldAngle: [0.65, 0.95],
    scaffoldReach: [0.55, 0.75],
    secondTier: true,
    segment: 0.28,
    influence: 2.2,
    kill: 0.45,
    attractorDensity: 3.6,
    phototropism: 0.4,
    stiffness: 2.2,
    pipeExponent: [2.15, 2.7],
    twigRadius: 0.005,
    shoots: [1, 3],
    shootLength: [0.35, 0.8],
    shootDroop: 0.5,
    pendulous: 0.08,
    leafyDepth: 5,
  },
  bark: {
    ridge: '#a3a09a',
    fissure: '#5b574f',
    scar: '#a39c90',
    pattern: 'smooth',
    tile: 0.8,
    depth: 0.004,
    lichen: 0.45,
    moss: 0.15,
    algae: 0.35,
  },
  buttress: {
    count: [3, 5],
    height: [0.25, 0.55],
    reach: [0.1, 0.25],
    rootLength: [0.8, 2.0],
  },
  leaf: {
    kind: 'bipinnate',
    leaflets: [20, 40],
    pinnae: [14, 22],
    // for a bipinnate leaf the instanced unit is a pinna: these are pinna length and width
    leafletLength: [0.07, 0.12],
    leafletWidth: [0.03, 0.045],
    widest: 0.5,
    acumen: 0,
    alternate: false,
    rachis: [0.3, 0.5],
    petiole: 0.05,
    upper: '#2f4a1d',
    lower: '#73875a',
    flush: '#7f9c3c',
    stalk: '#7a5a3a',
    gloss: 0.45,
    perMetre: 5,
    hang: 0.35,
  },
  season: {
    nightFold: 0,
    flower: { colour: '#ffd21a', months: [], perShoot: 6, size: 0.06 },
    fruit: { colour: '#8b3a1f', size: 0.08, perShoot: 2.5 },
  },
  epiphytes: { birdsNest: [0, 2], ferns: [2, 8] },
};

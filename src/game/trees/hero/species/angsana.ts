import type { HeroSpecies } from '../types';

// Angsana, Pterocarpus indicus Willd. (Fabaceae). Sources in docs/trees/REFS.md:
//  - Trees.SG inventory (public/data/open/trees.json): the twelve angsanas within 14 m of the five
//    Chinatown roads have girth 1.6-3.9 m (median 3.0 m) and stand 15-24 m (median band 18-21 m).
//  - Wong Yew Kwan, Horticultural notes on the Angsana: Singapore trees 25-30 m with a crown
//    spread about equal to the height; street spacing 25 m.
//  - NParks Flora & Fauna Web 3093, NTBG, JCU, GlobinMed, PROSEA: crown dome-shaped, wide-spreading,
//    branchlets drooping; bark grey-brown, finely fissured, flaking in small scales, trunk often
//    fluted and buttressed, red kino where cut; leaves imparipinnate 12-22 cm, 5-11 (to 13) leaflets
//    mostly alternate on the rachis, ovate-elliptic with a drawn-out acuminate tip, 70-110 x 35-55 mm,
//    glabrous, glossy above; flowers yellow, ~15 mm, in panicles, the whole tree in bloom for a day
//    after a cool spell; fruit a flat papery-winged disc 3-5 cm.
export const ANGSANA: HeroSpecies = {
  id: 'angsana',
  scientific: 'Pterocarpus indicus',
  common: 'Angsana',
  chinese: '印度紫檀',
  matches: ['Pterocarpus'],
  height: 19.5,
  girth: 3.0,
  crown: {
    base: 0.24,
    spread: 0.56,
    // a broad dome, widest a third of the way up, flattening on top
    profile: (v) => {
      if (v < 0) return 0;
      const top = Math.pow(Math.max(0, 1 - Math.pow(Math.max(0, v - 0.28) / 0.72, 2.6)), 0.55);
      const low = Math.min(1, 0.62 + v * 1.4);
      return top * low;
    },
    shell: 0.32,
    shellBias: 0.72,
    clump: 2.2,
    clumping: 0.5,
    fringeDrop: 0.1,
  },
  arch: {
    forkHeight: [3.0, 4.6],
    scaffolds: [3, 5],
    scaffoldAngle: [0.6, 0.95],
    scaffoldReach: [0.5, 0.68],
    secondTier: true,
    segment: 0.3,
    influence: 2.4,
    kill: 0.48,
    attractorDensity: 3.2,
    phototropism: 0.18,
    stiffness: 1.0,
    pipeExponent: [2.15, 2.7],
    twigRadius: 0.0045,
    shoots: [2, 3],
    shootLength: [0.45, 1.05],
    shootDroop: 0.85,
    pendulous: 0.35,
    leafyDepth: 6,
  },
  bark: {
    ridge: '#8a8075',
    fissure: '#3e352d',
    scar: '#a08a72',
    pattern: 'fissured',
    tile: 0.8,
    depth: 0.012,
    lichen: 0.32,
    moss: 0.22,
    algae: 0.3,
  },
  buttress: {
    count: [4, 7],
    height: [0.6, 1.5],
    reach: [0.35, 0.8],
    rootLength: [1.2, 3.2],
  },
  leaf: {
    kind: 'pinnate',
    leaflets: [5, 11],
    pinnae: [1, 1],
    leafletLength: [0.07, 0.11],
    leafletWidth: [0.035, 0.055],
    widest: 0.4,
    acumen: 0.16,
    alternate: true,
    rachis: [0.12, 0.22],
    petiole: 0.025,
    upper: '#3d5a24',
    lower: '#7e9558',
    flush: '#9fb84a',
    stalk: '#6a6b3a',
    gloss: 0.62,
    perMetre: 9,
    hang: 0.55,
  },
  season: {
    nightFold: 0,
    flower: { colour: '#f2c21a', months: [2, 3, 4], perShoot: 3, size: 0.015 },
    fruit: { colour: '#a39a7a', size: 0.045, perShoot: 1.2 },
  },
  epiphytes: { birdsNest: [2, 4], ferns: [4, 12] },
};

// Data that defines one hero-tree species. Every number here comes from a measurement (NParks
// Flora & Fauna Web, the Trees.SG inventory, dated photographs; see docs/trees/REFS.md) or is a
// growth-model constant tuned against those photographs. A new species is a new file of these.

export interface CrownEnvelope {
  /** crown base (lowest live branches over the footpath) as a fraction of total height */
  base: number;
  /** crown radius / total height for a mature tree */
  spread: number;
  /**
   * crown radius fraction at crown-height fraction v (0 = crown base, 1 = top), 0..1;
   * the dome shape the attractor points fill
   */
  profile: (v: number) => number;
  /** fraction of attractors kept in an outer shell of this thickness (crown radius fraction) */
  shell: number;
  /** points in the shell vs filling the volume, 0..1 */
  shellBias: number;
  /** foliage clump radius (m) and the share of attractors in clumps */
  clump: number;
  clumping: number;
  /** how far the hanging fringe drops below the crown base at the rim, fraction of height */
  fringeDrop: number;
}

export interface Architecture {
  /** clear bole to the first fork, metres for a 20 m tree (scaled with height) */
  forkHeight: [number, number];
  /** scaffold limbs from the fork */
  scaffolds: [number, number];
  /** scaffold angle from vertical at the fork (radians) */
  scaffoldAngle: [number, number];
  /** scaffold length as a fraction of crown radius */
  scaffoldReach: [number, number];
  /** a second tier of scaffolds higher up the leading limb */
  secondTier: boolean;
  /** space colonisation: segment length, influence radius, kill distance (m, for a 20 m tree) */
  segment: number;
  influence: number;
  kill: number;
  /** attractor points per m^3 of crown volume */
  attractorDensity: number;
  /** pull toward the light (+y) and toward gravity in growth direction */
  phototropism: number;
  /** branch sag: Euler-Bernoulli stiffness constant; lower droops more */
  stiffness: number;
  /** pipe-model exponent range: r^n = sum of children r^n */
  pipeExponent: [number, number];
  /** radius of the thinnest woody twig that carries leaves (m) */
  twigRadius: number;
  /** leafy shoots per terminal branch, their length (m) and droop (0 stiff .. 1 hanging) */
  shoots: [number, number];
  shootLength: [number, number];
  shootDroop: number;
  /** shoots also leave branches this many nodes from their tips (leaves along the outer ~2 m) */
  leafyDepth: number;
  /** share of rim shoots that grow into long hanging branchlets (weeping species) */
  pendulous: number;
}

export interface BarkLook {
  /** base colours (sRGB hex): ridge tops, fissure floors, fresh flake scars */
  ridge: string;
  fissure: string;
  scar: string;
  /** pattern: 'fissured' long shallow fissures (angsana), 'flaky' plates, 'smooth' lenticels */
  pattern: 'fissured' | 'flaky' | 'smooth';
  /** world size of one bark tile (m) */
  tile: number;
  /** fissure depth (m) for the normal map */
  depth: number;
  /** cover: crustose lichen fraction, moss on the shaded/wet side, algal green near the foot */
  lichen: number;
  moss: number;
  algae: number;
}

export interface Buttress {
  /** number of buttress / flare lobes */
  count: [number, number];
  /** height up the trunk (m) and outward reach (m), for a girth of 3 m */
  height: [number, number];
  reach: [number, number];
  /** surface roots running out from the lobes: length (m) */
  rootLength: [number, number];
}

export interface CompoundLeaf {
  /** 'pinnate' (one rachis), 'bipinnate' (pinnae on a rachis) */
  kind: 'pinnate' | 'bipinnate';
  /** leaflets per leaf (or per pinna for bipinnate) */
  leaflets: [number, number];
  /** pinnae per leaf for bipinnate */
  pinnae: [number, number];
  /** leaflet length and width (m) */
  leafletLength: [number, number];
  leafletWidth: [number, number];
  /** leaflet outline: position of widest point (0 base..1 tip), tip acumen length fraction */
  widest: number;
  acumen: number;
  /** leaflets alternate (true) or opposite */
  alternate: boolean;
  /** rachis length incl. petiole (m) */
  rachis: [number, number];
  petiole: number;
  /** colours (sRGB): upper side, lower side, young flush, petiole/rachis */
  upper: string;
  lower: string;
  flush: string;
  stalk: string;
  /** upper-side gloss (0 matte .. 1 waxy) */
  gloss: number;
  /** leaves per metre of leafy shoot */
  perMetre: number;
  /** leaflet droop of the whole leaf from the shoot (radians) */
  hang: number;
}

export interface Seasonal {
  /** leaflets fold together at dusk (nyctinasty): fold angle at night (radians) */
  nightFold: number;
  /** flowers: colour, months (1..12) when the species mass-flowers, flowers per shoot */
  flower?: { colour: string; months: number[]; perShoot: number; size: number };
  /** fruit: e.g. angsana's round winged pods; colour, diameter (m), per shoot */
  fruit?: { colour: string; size: number; perShoot: number; perTip?: number };
}

export interface HeroSpecies {
  id: string;
  scientific: string;
  common: string;
  chinese: string;
  /** NParks Trees.SG genus/species keys this hero replaces */
  matches: string[];
  /** reference tree (Trees.SG): total height (m), girth at 1.3 m (m) */
  height: number;
  girth: number;
  crown: CrownEnvelope;
  arch: Architecture;
  bark: BarkLook;
  buttress?: Buttress;
  leaf: CompoundLeaf;
  season: Seasonal;
  /** epiphytes on the limbs: bird's-nest ferns per tree, other ferns/moss tufts */
  epiphytes: { birdsNest: [number, number]; ferns: [number, number] };
}

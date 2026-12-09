// What a car does to each kind of street prop, GTA-style:
//  - 'pole' props (lamp posts, sign posts, small signal poles, beacons, mirrors, saplings) snap at the
//    base above a speed and topple over, pivoting on the ground;
//  - 'tumble' props (bollards, bins, railing panels, café table sets, hydrants) are thrown, spin,
//    bounce and slide to rest;
//  - below the speed they are solid, and on foot they are always solid.
// Bushes, hedges and shrub beds are not props: the car drives through them (softZones.ts). Mature
// trees, buildings, shelters, gantries, controller cabinets and the stations stay solid walls.

export type PropMode = 'pole' | 'tumble';

export interface PropKind {
  id: string;
  mode: PropMode;
  /** below this car speed (m/s) the prop is a wall (a slow nudge does not snap a lamp post) */
  minSpeed: number;
  /** car speed kept per hit (GTA: a lamp post costs a little speed, a bollard almost none) */
  keep: number;
  /** contact radius (m) round the base for the car's collision samples */
  r: number;
  /** half extents of the thrown body (tumble) or its height (pole) */
  hx: number;
  hy: number;
  hz: number;
  /** how far the hit flings it, relative to the car's speed */
  fling: number;
  /** camera kick on the hit */
  trauma: number;
  /** wanted-heat points (chaos.vandalism) */
  heat: number;
  /** debris colour burst on the hit */
  debris: number;
  debrisColor: number;
  /** a lamp lens breaks: glass shards */
  glass?: boolean;
}

const K = (k: PropKind) => k;

export const PROP_KINDS: Record<string, PropKind> = {
  lamp: K({ id: 'lamp', mode: 'pole', minSpeed: 5, keep: 0.82, r: 0.2, hx: 0.15, hy: 8, hz: 0.15, fling: 0.7, trauma: 0.14, heat: 2, debris: 10, debrisColor: 0x6b7178, glass: true }),
  sign: K({ id: 'sign', mode: 'pole', minSpeed: 3.5, keep: 0.94, r: 0.14, hx: 0.05, hy: 2.6, hz: 0.05, fling: 0.9, trauma: 0.06, heat: 1, debris: 5, debrisColor: 0x8a8f94 }),
  pedSignal: K({ id: 'pedSignal', mode: 'pole', minSpeed: 4.5, keep: 0.88, r: 0.18, hx: 0.08, hy: 3.2, hz: 0.08, fling: 0.8, trauma: 0.1, heat: 2, debris: 8, debrisColor: 0x3d4146, glass: true }),
  beacon: K({ id: 'beacon', mode: 'pole', minSpeed: 3.5, keep: 0.94, r: 0.14, hx: 0.06, hy: 3, hz: 0.06, fling: 0.9, trauma: 0.06, heat: 1, debris: 5, debrisColor: 0x1d1d1d, glass: true }),
  mirror: K({ id: 'mirror', mode: 'pole', minSpeed: 3.5, keep: 0.95, r: 0.14, hx: 0.05, hy: 3, hz: 0.05, fling: 0.9, trauma: 0.05, heat: 1, debris: 4, debrisColor: 0xdddddd, glass: true }),
  bollard: K({ id: 'bollard', mode: 'tumble', minSpeed: 3, keep: 0.96, r: 0.14, hx: 0.09, hy: 0.45, hz: 0.09, fling: 1.0, trauma: 0.05, heat: 0.5, debris: 4, debrisColor: 0x9aa0a6 }),
  islandPost: K({ id: 'islandPost', mode: 'tumble', minSpeed: 2.5, keep: 0.97, r: 0.12, hx: 0.07, hy: 0.5, hz: 0.07, fling: 1.0, trauma: 0.04, heat: 0.5, debris: 4, debrisColor: 0xe8e8e8 }),
  bin: K({ id: 'bin', mode: 'tumble', minSpeed: 2.5, keep: 0.96, r: 0.32, hx: 0.27, hy: 0.46, hz: 0.27, fling: 1.1, trauma: 0.05, heat: 0.5, debris: 10, debrisColor: 0x9c8a6e }),
  hydrant: K({ id: 'hydrant', mode: 'tumble', minSpeed: 4, keep: 0.9, r: 0.22, hx: 0.16, hy: 0.4, hz: 0.16, fling: 0.8, trauma: 0.08, heat: 1, debris: 6, debrisColor: 0xc8302a }),
  rail: K({ id: 'rail', mode: 'tumble', minSpeed: 3.5, keep: 0.9, r: 0.08, hx: 1.2, hy: 0.52, hz: 0.04, fling: 0.75, trauma: 0.08, heat: 1, debris: 8, debrisColor: 0x1d5a3a }),
  tableSet: K({ id: 'tableSet', mode: 'tumble', minSpeed: 2.5, keep: 0.93, r: 0.95, hx: 0.9, hy: 0.38, hz: 0.95, fling: 0.8, trauma: 0.07, heat: 0.5, debris: 6, debrisColor: 0xa51f1b }),
  aframe: K({ id: 'aframe', mode: 'tumble', minSpeed: 2, keep: 0.97, r: 0.4, hx: 0.33, hy: 0.59, hz: 0.37, fling: 1.1, trauma: 0.04, heat: 0.5, debris: 4, debrisColor: 0xb8bcc0 }),
  sapling: K({ id: 'sapling', mode: 'pole', minSpeed: 4, keep: 0.85, r: 0.15, hx: 0.1, hy: 5, hz: 0.1, fling: 0.6, trauma: 0.12, heat: 0.5, debris: 14, debrisColor: 0x4f7a32 }),
};

/** Instanced meshes (by name) that make up each prop kind; the first list holds its bodies. */
export const INSTANCED_KINDS: { kind: string; bodies: string[]; companions?: string[]; colliderSrc: string[] }[] = [
  { kind: 'lamp', bodies: ['ltaLampStd', 'ltaLampTwin', 'ltaLampHeritage'], companions: ['ltaLampStdL0', 'ltaLampStdL2', 'ltaLampTwinL0', 'ltaLampTwinL2', 'ltaLampLens', 'ltaLampLensTwin', 'ltaLampGlass', 'ltaLampHeritageBase', 'ltaLampHeritageL0', 'ltaLampHeritageBaseL0', 'ltaLampGlassL0', 'ltaLampHeritageL2', 'ltaLampHeritageBaseL2', 'ltaLampGlassL2', 'ltaLampBulb', 'ltaLampBulbL0', 'ltaLampBulbL2', ...Array.from({ length: 10 }, (_, d) => ['ltaLampNo' + d, 'ltaLampNo' + d + 'L0', 'ltaLampStdNo' + d, 'ltaLampStdNo' + d + 'L0']).flat(), ...['ltaLampLens', 'ltaLampLensTwin', 'ltaLampStdGlass', 'ltaLampStdGlassTwin', 'ltaLampFestive', 'ltaLampFestiveLeds'].flatMap((n) => [n + 'L0', n + 'L2']), 'ltaLampFestive', 'ltaLampFestiveLeds'], colliderSrc: ['lta:lamp'] },
  { kind: 'bollard', bodies: ['ltaBollards'], colliderSrc: ['lta:bollard'] },
  { kind: 'islandPost', bodies: ['ltaIslandPosts'], colliderSrc: ['lta:islandSign'] },
  { kind: 'mirror', bodies: ['ltaMirrors'], companions: ['ltaMirrorGlass'], colliderSrc: ['lta:mirror'] },
  { kind: 'beacon', bodies: ['ltaBeaconPoles'], companions: ['ltaBeaconGlobes'], colliderSrc: ['lta:signal'] },
  { kind: 'bin', bodies: ['litterBins'], companions: ['litterBinsL0', 'litterBinsL2'], colliderSrc: ['bin'] },
  { kind: 'hydrant', bodies: ['fireHydrants'], colliderSrc: ['hydrant'] },
  { kind: 'aframe', bodies: ['aframe'], companions: ['aframeCover', 'aframeL0', 'aframeCoverL0', 'aframeL2', 'aframeCoverL2'], colliderSrc: ['aframe'] },
];

/** Parts hung on a pole that fall with it: sign plates, pedestrian signal heads and their lenses. */
export const POLE_ATTACHMENTS = ['ltaSignFaces', 'ltaSignBacks', 'ltaNameBlade', 'ltaNameBladeL0', 'ltaNameBladeL2', 'ltaNameBladeCap', 'ltaNameBladeCapL0', 'ltaNameBladeCapL2', 'ltaNameBladeCn', 'ltaNameBladeCnL0', 'ltaNameBladeCnL2', 'ltaNameBladeCnCap', 'ltaNameBladeCnCapL0', 'ltaNameBladeCnCapL2', 'ltaNameCleat', 'ltaNameCleatL0', 'ltaNameCleatL2', 'ltaPedHeads', 'ltaPedHeadsL0', 'ltaPedHeadsL2', 'ltaPushButtons', 'ltaPushButtonsL0', 'ltaPushButtonsL2', 'ltaSignalLenses', 'ltaPedLenses', 'ltaSignalGlow', 'ltaSignalPost', 'ltaSignalPostL0', 'ltaSignalPostL2', 'ltaBeaconGlobes'];
/** Contact shadows under small furniture: hidden with the prop. */
export const BASE_SHADOWS = ['furnitureContactShadows'];

export const RESET_AFTER_S = 90;

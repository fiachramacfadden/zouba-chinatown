// Fixed cameras for the tree studio. Positions may be functions of the tree's height and crown
// radius so a shot frames any species the same way.
type V = [number, number, number] | ((h: number, r: number, tr: number) => [number, number, number]);
export interface TreeShot {
  pos: V;
  target: V;
  fov?: number;
  near?: number;
  light?: 'day' | 'dusk';
  /** sun at a clock time on 8 Dec (SGT) instead of the game's 12:30 */
  sunTime?: [number, number];
  sun?: { az: number; el: number };
  sunScale?: number;
  shadowHalf?: number;
  shadowAt?: V;
  seed?: number;
  level?: number;
  leaves?: boolean;
  verge?: boolean;
  street?: boolean;
  wind?: number;
  season?: 'leaf' | 'flower';
  /** frame a low hanging leaf cluster: camera this far from it (m), sun 'front' or 'back' */
  leafAt?: { dist: number; sun: 'front' | 'back'; up?: number };
}

export const SHOTS: Record<string, TreeShot> = {
  // the whole tree side-on from across the road, eye height, sun from the side
  whole: { pos: (h) => [0, 1.6, h * 2.0], target: (h) => [0, h * 0.46, 0], fov: 40, sunTime: [16, 0] },
  wholeHigh: { pos: (h) => [h * 1.4, h * 0.7, h * 1.6], target: (h) => [0, h * 0.45, 0], fov: 40 },
  // looking up into the crown from under it
  under: { pos: (h, r) => [r * 0.55, 1.6, r * 0.2], target: (h) => [0, h * 0.62, 0], fov: 70 },
  // the bole and buttresses from 3 m
  bole: { pos: () => [2.4, 1.5, 2.2], target: () => [0, 0.9, 0], fov: 50, sunTime: [15, 30], shadowHalf: 8, shadowAt: () => [0, 1, 0] },
  // 40 cm from the bark at chest height, sun raking
  bark40: { pos: (h, r, tr) => [tr + 0.45, 1.35, 0.15], target: (h, r, tr) => [tr * 0.8, 1.3, 0.05], fov: 50, near: 0.02, sunTime: [15, 30], shadowHalf: 3, shadowAt: (h, r, tr) => [tr, 1.3, 0] },
  // the foot: flare, buttresses and roots
  foot: { pos: () => [2.2, 0.9, 1.6], target: () => [0.3, 0.2, 0.2], fov: 55, sunTime: [15, 30], shadowHalf: 6, shadowAt: () => [0, 0, 0] },
// a hanging leaf spray at 40 cm, sun behind the camera / sun behind the leaves
  leafFront: { pos: [0, 0, 0], target: [0, 0, 0], fov: 50, near: 0.02, leafAt: { dist: 0.42, sun: 'front' } },
  leafBack: { pos: [0, 0, 0], target: [0, 0, 0], fov: 50, near: 0.02, leafAt: { dist: 0.42, sun: 'back' } },
  // a spray at 1.5 m: several leaves and their shoot
  spray: { pos: [0, 0, 0], target: [0, 0, 0], fov: 45, near: 0.02, leafAt: { dist: 1.5, sun: 'front' } },
  // side-on, square to the tree, for silhouettes and the bare structure (sun overhead)
  side: { pos: (h) => [0, h * 0.45, h * 2.6], target: (h) => [0, h * 0.45, 0], fov: 40, sunTime: [12, 30] },
  // in the street: from the far footpath across the road, eye height, game noon
  street: { pos: () => [-16, 1.6, 15.5], target: () => [2, 6.5, 0], fov: 55, street: true, shadowHalf: 30, shadowAt: () => [0, 0, 0] },
  streetDusk: { pos: () => [-16, 1.6, 15.5], target: () => [2, 6.5, 0], fov: 55, street: true, light: 'dusk', shadowHalf: 30 },
  // on the footpath under the crown, looking along it: dappled shade on the slabs
  pavement: { pos: () => [-9, 1.6, -2.2], target: () => [2, 1.2, -1.2], fov: 60, street: true, shadowHalf: 22, shadowAt: () => [0, 0, 0] },
  // levels of detail: the same tree from 40 m at each level (pass &level=0..3)
  lod40: { pos: (h) => [0, 1.7, 40], target: (h) => [0, h * 0.45, 0], fov: 40, sunTime: [12, 30] },
  lodClose: { pos: (h) => [0, 1.7, 22], target: (h) => [0, h * 0.5, 0], fov: 55, sunTime: [12, 30] },
  // up into the first forks from the footpath: the epiphytes in the crotches
  fork: { pos: (h, r, tr) => [4.5, 2.2, 4.0], target: (h) => [0, h * 0.2, 0], fov: 45 },
  // the crown from 25 m at eye height, game noon
  crown: { pos: (h) => [h * 0.9, 1.7, h * 1.0], target: (h) => [0, h * 0.5, 0], fov: 50 },
};

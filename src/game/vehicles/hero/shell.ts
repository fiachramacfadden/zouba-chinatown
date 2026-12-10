// What turns the cut skins into a car body with depth: inner shells and jambs behind the panels, glass with
// thickness, frit bands, seals, the headliner and door cards. Inner parts come from a coarser cut of the same
// surfaces (they are never seen edge-on against the sky), so the hero skin keeps the triangles.
import * as THREE from 'three';
import { panelSteps, GAP, HEM_R, type PanelSet } from './panels';
import { SMesh, boundaryLoops, hem, sstep, sweepProfile, type P2, type V3 } from './surf';
import type { HeroPart, MatKey, NodeKey } from './types';
import { BELT } from './skin';
import { cspline } from './surf';

const beltY = cspline(BELT.map((k) => [k[0], k[2]] as P2).sort((a, b) => a[0] - b[0]));
/** On the belt line (foot of the side glass)? */
const onBelt = (p: V3) => Math.abs(p[0]) > 0.7 && Math.abs(p[1] - beltY(p[2])) < 0.014;

const geo = (m: SMesh) => m.toGeometry();
const both = (m: SMesh) => m.clone().append(m.mirrored());
const notCentre = (a: V3, b: V3) => !(Math.abs(a[0]) < 1e-5 && Math.abs(b[0]) < 1e-5);

export interface ShellOpts { tol?: number; maxLen?: number; lod?: 0 | 1 | 2 | 3; /** Add the unseen shadow-casting sheet behind the skin (stills). */ shadowHull?: boolean }

/** Door-card relief: how far in from the outer skin the trim panel sits, by position on the door (side view). */
function cardDepth(p: V3) {
  const y = p[1];
  // armrest shelf, the swell above it up to the belt, the map pocket low down
  const arm = sstep(0.6, 0.66, y) * (1 - sstep(0.71, 0.75, y));
  const upper = sstep(0.74, 0.9, y);
  const pocket = (1 - sstep(0.36, 0.44, y)) * 0.6;
  return 0.085 + 0.055 * arm + 0.012 * upper + 0.03 * pocket;
}

/** `lod` (see lod.ts): 0 everything; 1 the skins without their rolled hems, no glass thickness, gap floors,
 *  jambs, door seals or card edges, the glass seals as flat strips; 2 no glass seals; 3 the outer skins only. From level 1 down the inner
 *  parts are cut from the level's own tessellation (one cut of the skin instead of two). */
export interface Shell { parts: HeroPart[]; fine: PanelSet; coarse: PanelSet; /** Names of the outer panels and panes. */ skin: Set<string> }
export function buildShell(o: ShellOpts = {}): Shell {
  const it = shellSteps(o);
  for (;;) { const r = it.next(); if (r.done) return r.value; }
}
/** buildShell in steps (the game builds the taxi a step per task, so no frame waits on the whole shell). */
export function* shellSteps(o: ShellOpts = {}): Generator<string, Shell> {
  const lod = o.lod ?? 0;
  const fine = yield* panelSteps({ tol: o.tol, maxLen: o.maxLen });
  const coarse = lod >= 1 || (o.tol ?? 0) >= 0.0012 ? fine : yield* panelSteps({ tol: 0.0012, maxLen: 0.09 });
  const parts: HeroPart[] = [];
  const skin = new Set<string>();
  const push = (name: string, m: SMesh, mat: MatKey, node: NodeKey, side: 'L' | 'R' | 'LR', extra: Partial<HeroPart> = {}) => {
    if (m.nt === 0 || (extra.maxLod ?? 0) < lod) return;
    const nodeFor = (s: 'L' | 'R') => (s === 'R' ? (node.replace(/L$/, 'R') as NodeKey) : node);
    if (side === 'LR' && !/L$/.test(node)) { parts.push({ name, geometry: geo(both(m)), mat, node, ...extra }); return; }
    if (side !== 'R') parts.push({ name: name + '_L', geometry: geo(m), mat, node: nodeFor('L'), ...extra });
    if (side !== 'L') parts.push({ name: name + '_R', geometry: geo(m.mirrored()), mat, node: nodeFor('R'), ...extra });
  };

  // ---- outer skins (with their hems), glass outers
  const glassNames = new Set(['windscreen', 'backlight', 'lowerGlass', 'doorF_glass', 'doorR_glass', 'quarter_glass', 'aPillar_light']);
  const lensNames = new Set(['headlampLens', 'fogLens', 'tailLampLens', 'tailLampClear', 'intakeFace', 'slotFace']);
  for (const p of fine.panels) {
    if (lensNames.has(p.name)) continue; // lamps.ts and trim.ts fill these openings
    const side = p.leftOnly ? 'L' : p.rightOnly ? 'R' : 'LR';
    const isGlass = glassNames.has(p.name);
    // the hems are a millimetre and a half of rolled edge: below the hero level the panel is the bare cut region
    const mesh = lod === 0 ? p.mesh : fine.regions[p.name];
    const n0 = parts.length;
    push(p.name, isGlass ? mesh.offset(-0.0012) : mesh, p.mat, p.node, side, isGlass ? { transparent: true, castShadow: false, maxLod: 3 } : { maxLod: 3 });
    for (let i = n0; i < parts.length; i++) skin.add(parts[i].name);
  }

  yield 'skins';
  // ---- a dark floor under every gap between fixed panels (the eye must not see through a shut line)
  const gapFloor: P2[] = [[-0.003, -0.0118], [2 * (GAP + HEM_R) + 0.004, -0.0118]];
  for (const name of ['bumperF', 'wingF', 'quarterL', 'quarterR', 'bumperR', 'bumperR_lower', 'roof', 'tailLampAll', 'headlampLens', 'fogLens', 'intakeFace', 'slotFace']) {
    if (lod >= 1) break; // from the near level down the inner shells are all the darkness a 6 mm gap needs
    const r = coarse.regions[name];
    if (!r || r.nt === 0) continue;
    push(name + '_gapfloor', sweepProfile(r, boundaryLoops(r, notCentre), gapFloor, 0.1), 'primerBlack', 'body', name === 'quarterL' ? 'L' : name === 'quarterR' ? 'R' : 'LR', { castShadow: false, maxLod: 0 });
  }
  // ---- glass: inner face, edge, seal
  for (const name of glassNames) {
    if (lod >= 2) break;
    const src = fine.panels.find((p) => p.name === name);
    const c = coarse.regions[name], f = fine.regions[name];
    if (!src || !c || c.nt === 0) continue;
    push(name + '_in', c.offset(-0.0052).flipped(), src.mat, src.node, 'LR', { transparent: true, castShadow: false, maxLod: 0 });
    const loops = boundaryLoops(f, notCentre);
    // rubber seal bridging the glass edge to the panel beside it
    const seal: P2[] = [[-0.004, -0.0006], [-0.0015, 0.0012], [GAP + HEM_R, 0.0016], [2 * (GAP + HEM_R) + 0.0012, 0.0006], [2 * (GAP + HEM_R) + 0.003, -0.002]];
    // near level: the seal is a flat strip over the gap
    push(name + '_seal', sweepProfile(f, loops, lod === 0 ? seal : [seal[0], seal[seal.length - 1]]), 'rubber', src.node, 'LR', { maxLod: 1 });
  }
  // frit bands (printed on the inside of the glass: black seen through it)
  push('windscreen_frit', coarse.regions.windscreen_frit.offset(-0.0045), 'frit', 'body', 'LR', { maxLod: 2 });
  push('backlight_frit', coarse.regions.backlight_frit.offset(-0.0045), 'frit', 'tailgate', 'LR', { maxLod: 2 });
  if (lod === 3) return { parts, fine, coarse, skin };

  // ---- stills only: a sheet 6 mm behind the skin that casts the body's shadow and is never drawn, so the
  //      sun does not draw every shut line as a bright thread across the car's shadow on the road
  if (o.shadowHull && coarse.regions.shadowHull) push('shadow_hull', coarse.regions.shadowHull.offset(-0.006), 'shadowOnly', 'body', 'LR', { maxLod: 0 });

  yield 'glass';
  // ---- inner shells
  const inner = (name: string, depth: number, mat: MatKey, node: NodeKey, side: 'L' | 'R' | 'LR' = 'LR') => {
    const r = coarse.regions[name];
    if (r) push(name + '_inner', r.offset(-depth).flipped(), mat, node, side, { castShadow: false, maxLod: 2 });
  };
  inner('roof', 0.032, 'headliner', 'body');
  inner('bonnet', 0.02, 'paintJamb', 'bonnet');
  inner('wingF', 0.02, 'primerBlack', 'body');
  inner('bumperF', 0.02, 'primerBlack', 'body');
  inner('bumperR', 0.02, 'primerBlack', 'body');
  inner('bumperR_lower', 0.02, 'primerBlack', 'body');
  inner('quarterL', 0.03, 'primerBlack', 'body', 'L');
  inner('quarterR', 0.03, 'primerBlack', 'body', 'R');
  inner('doorF_skin', 0.03, 'paintJamb', 'doorFL');
  inner('doorR_skin', 0.03, 'paintJamb', 'doorRL');
  inner('doorF_frame', 0.02, 'blackSatin', 'doorFL');
  inner('doorR_frame', 0.02, 'blackSatin', 'doorRL');
  inner('quarter_garnish', 0.03, 'plasticLight', 'body');
  inner('tailgate_lower', 0.025, 'blackGrain', 'tailgate');
  inner('tailgate_upper', 0.025, 'blackGrain', 'tailgate');
  // door cards
  for (const [name, node] of [['doorF_card', 'doorFL'], ['doorR_card', 'doorRL']] as [string, NodeKey][]) {
    const r = coarse.regions[name];
    const card = r.offset((p) => -cardDepth(p)).flipped();
    push(name, card, 'softTouch', node, 'LR', { castShadow: false, maxLod: 2 });
    // closing wall from the card's edge back to the inner shell
    if (lod === 0) push(name + '_edge', hem(card, boundaryLoops(card), { r: 0.004, depth: 0.05, aoDeep: 0.5 }), 'plasticDash', node, 'LR', { castShadow: false, maxLod: 0 });
  }
  // jambs and door seals are seen past an open panel's edge: hero only
  if (lod >= 1) return { parts, fine, coarse, skin };
  yield 'inner';

  // ---- body apertures: the jamb behind each opening panel's edge, with the door seal
  const jamb: P2[] = [[2 * GAP + HEM_R, -0.011], [2 * GAP + HEM_R, -0.034], [-0.004, -0.04], [-0.03, -0.04], [-0.034, -0.052]];
  const sealBead: P2[] = [[-0.012, -0.04], [-0.015, -0.031], [-0.021, -0.028], [-0.027, -0.031], [-0.03, -0.04]];
  for (const name of ['doorF_skin', 'doorR_skin', 'doorF_frame', 'doorR_frame']) {
    const r = coarse.regions[name];
    // not along the belt, where the door's skin and its window frame meet (one aperture, not two)
    const loops = boundaryLoops(r, (p, q) => !(onBelt(p) && onBelt(q)));
    push(name + '_jamb', sweepProfile(r, loops, jamb, 0.6), 'paintJamb', 'body', 'LR', { castShadow: false, maxLod: 0 });
    push(name + '_seal', sweepProfile(r, loops, sealBead, 0.7), 'rubber', 'body', 'LR', { castShadow: false, maxLod: 0 });
  }
  for (const [name, d] of [['bonnet', 0.03], ['tailgate_lower', 0.035], ['tailgate_upper', 0.035], ['fuelFlap', 0.03]] as [string, number][]) {
    const r = coarse.regions[name];
    const loops = boundaryLoops(r, notCentre);
    const prof: P2[] = [[2 * GAP + HEM_R, -0.011], [2 * GAP + HEM_R, -d], [-0.03, -d - 0.004]];
    push(name + '_jamb', sweepProfile(r, loops, prof, 0.6), name === 'fuelFlap' ? 'paintJamb' : 'paintJamb', 'body', name === 'fuelFlap' ? 'L' : 'LR', { castShadow: false, maxLod: 0 });
  }
  void THREE;
  return { parts, fine, coarse, skin };
}

// Lamps as optical assemblies: a clear outer lens with thickness cut from the body surface, a housing bowl set
// back behind it, and inside that the real parts: projector lens in a shroud, reflector bowls, LED emitters,
// light guides. Also the two grille openings of the nose (recessed, slatted).
import * as THREE from 'three';
import { priusBody } from './bodyOld';
import { at, frame, lathe, merge, mirrorX, rbox, tube } from './kit';
import type { PanelSet } from './panels';
import { SMesh, boundaryLoops, clamp, len, sstep, sub, type V3 } from './surf';
import type { HeroPart, MatKey } from './types';

/** The region pushed back into a bowl: depth grows from `d0` at the edge to `d1` over `w` metres in from it. */
export function pocket(region: SMesh, d0: number, d1: number, w: number, dir?: V3): SMesh {
  const edge: V3[] = [];
  for (const run of boundaryLoops(region)) for (const i of run) edge.push(region.P(i));
  const m = region.clone();
  for (let i = 0; i < m.nv; i++) {
    const p = m.P(i);
    let d = Infinity;
    for (const e of edge) d = Math.min(d, len(sub(e, p)));
    const k = d0 + (d1 - d0) * sstep(0, w, d);
    for (let a = 0; a < 3; a++) m.pos[i * 3 + a] -= (dir ? dir[a] : m.nrm[i * 3 + a]) * k;
  }
  return m;
}

export function buildLamps(fine: PanelSet, coarse: PanelSet): HeroPart[] {
  const B = priusBody();
  const F = (x: number) => B.plan.aXF(x), S = (z: number) => B.plan.aZ(z), R = (x: number) => B.plan.aXR(x);
  const parts: HeroPart[] = [];
  const pushG = (name: string, g: THREE.BufferGeometry, mat: MatKey, extra: Partial<HeroPart> = {}) => {
    parts.push({ name: name + '_L', geometry: g, mat, ...extra }, { name: name + '_R', geometry: mirrorX(g), mat, ...extra });
  };
  const pushM = (name: string, m: SMesh, mat: MatKey, extra: Partial<HeroPart> = {}) => {
    if (m.nt === 0) return;
    parts.push({ name: name + '_L', geometry: m.toGeometry(), mat, ...extra }, { name: name + '_R', geometry: m.mirrored().toGeometry(), mat, ...extra });
  };
  const lensOpt = { transparent: true, castShadow: false };
  /** A point `depth` behind the body surface at chart position (arc, y), with the surface frame there. */
  const behind = (a: number, y: number, depth: number) => {
    const f = B.tubAt(a, y);
    return { p: [f.p[0] - f.n[0] * depth, f.p[1] - f.n[1] * depth, f.p[2] - f.n[2] * depth] as V3, n: f.n, t: f.t, b: f.b };
  };
  const placed = (g: THREE.BufferGeometry, a: number, y: number, depth: number, aim?: V3) => {
    const f = behind(a, y, depth);
    return at(g, frame(f.p, aim ?? f.n, f.t));
  };
  /** Projector: convex lens in a shroud ring with a barrel behind. Local +z = out of the lamp. */
  const projector = (r: number) => ({
    lens: lathe([[0, r * 0.62], [r * 0.3, r * 0.58], [r * 0.6, r * 0.45], [r * 0.85, r * 0.26], [r, 0.0], [r, 0.0], [r, -r * 0.12]], 28),
    ring: lathe([[r * 1.02, -r * 0.1], [r * 1.02, r * 0.06], [r * 1.1, r * 0.2], [r * 1.24, r * 0.26], [r * 1.34, r * 0.2], [r * 1.36, 0], [r * 1.36, 0], [r * 1.36, -r * 0.5]], 32),
    barrel: lathe([[r * 1.02, -r * 0.1], [r * 0.98, -r * 1.6], [r * 0.98, -r * 1.6], [0, -r * 1.6]], 20),
  });
  /** Parabolic reflector bowl of mouth radius r with a bulb. */
  const bowl = (r: number, d: number) => lathe([[0, -d], [r * 0.35, -d * 0.86], [r * 0.65, -d * 0.55], [r * 0.88, -d * 0.2], [r, 0], [r, 0], [r * 1.12, 0.002]], 24);
  const bulb = (r: number, l: number) => lathe([[0, 0], [r, -l * 0.15], [r, -l * 0.7], [r * 0.6, -l]], 12);
  const led = (w: number) => rbox(w, w, w * 0.5, w * 0.12, 1);

  // ---------------- headlamp
  {
    const lens = fine.regions.headlampLens, c = coarse.regions.headlampLens;
    pushM('headlamp_lens', lens, 'lensClear', lensOpt);
    pushM('headlamp_lens_in', c.offset(-0.003).flipped(), 'lensClear', lensOpt);
    pushM('headlamp_bowl', pocket(c, 0.004, 0.07, 0.034), 'blackSatin', { castShadow: false });
    const fwd: V3 = [0.12, -0.03, 1];
    const pr = projector(0.03);
    const pa = F(0.655), py = 0.708;
    pushG('headlamp_proj_lens', placed(pr.lens, pa, py, 0.052, fwd), 'lensClear', lensOpt);
    pushG('headlamp_proj_ring', placed(pr.ring, pa, py, 0.052, fwd), 'chrome');
    pushG('headlamp_proj_barrel', placed(pr.barrel, pa, py, 0.052, fwd), 'steelDark');
    // inboard: second reflector (main beam assist) and the turn signal with its amber bulb
    pushG('headlamp_refl', merge([placed(bowl(0.022, 0.028), F(0.555), 0.716, 0.03, fwd), placed(bowl(0.014, 0.018), F(0.47), 0.722, 0.022, fwd)]), 'reflector');
    pushG('headlamp_turn_bulb', placed(bulb(0.005, 0.02), F(0.47), 0.722, 0.026, fwd), 'lensAmber');
    pushG('headlamp_bulb', placed(bulb(0.006, 0.02), F(0.555), 0.716, 0.036, fwd), 'emitWhite');
    // clearance / daytime light guide along the lower edge and down the fang, with its emitters
    const guide: V3[] = [[F(0.44), 0.711], [F(0.52), 0.702], [F(0.6), 0.692], [F(0.68), 0.679], [F(0.735), 0.664], [F(0.762), 0.64], [F(0.772), 0.615]].map(([a, y]) => behind(a, y, 0.012).p);
    pushG('headlamp_guide', tube(guide, 0.0038, 8), 'emitWhite');
    const leds: THREE.BufferGeometry[] = [];
    for (let i = 0; i < 6; i++) leds.push(placed(led(0.006), F(0.585 + i * 0.012), 0.728 - i * 0.002, 0.02));
    pushG('headlamp_leds', merge(leds), 'emitWhite', { maxLod: 0 });
    // amber side reflector in the tail of the lamp
    pushG('headlamp_side_reflex', placed(rbox(0.05, 0.012, 0.004, 0.002, 1), S(1.7), 0.77, 0.01), 'lensAmber');
  }

  // ---------------- fog / accessory lamp pod
  {
    const lens = fine.regions.fogLens, c = coarse.regions.fogLens;
    pushM('fog_lens', lens, 'lensClear', lensOpt);
    pushM('fog_lens_in', c.offset(-0.003).flipped(), 'lensClear', lensOpt);
    pushM('fog_bowl', pocket(c, 0.004, 0.04, 0.018), 'blackGloss', { castShadow: false });
    pushM('fog_plate', pocket(c, 0.012, 0.022, 0.012), 'reflector', { castShadow: false });
    const leds: THREE.BufferGeometry[] = [];
    for (let i = 0; i < 5; i++) leds.push(placed(led(0.009), F(0.786 - i * 0.004), 0.44 + i * 0.024, 0.016));
    pushG('fog_leds', merge(leds), 'emitWhite');
    const pr = projector(0.016);
    pushG('fog_proj_lens', placed(pr.lens, F(0.745), 0.482, 0.026), 'lensClear', lensOpt);
    pushG('fog_proj_ring', placed(pr.ring, F(0.745), 0.482, 0.026), 'chrome');
  }

  // ---------------- tail lamp
  {
    const red = fine.regions.tailLampLens, clear = fine.regions.tailLampClear, all = coarse.regions.tailLampAll;
    pushM('tail_lens', red, 'lensRed', lensOpt);
    pushM('tail_lens_clear', clear, 'lensClear', lensOpt);
    pushM('tail_lens_in', all.offset(-0.003).flipped(), 'lensClear', lensOpt);
    pushM('tail_bowl', pocket(all, 0.004, 0.045, 0.02), 'reflector', { castShadow: false });
    // the tall light guides that draw the lamp's signature at night: along the upper bar and down the blade
    const pts = (l: [number, number][], d: number) => l.map(([a, y]) => behind(a, y, d).p);
    const upper = pts([[S(-1.84), 1.088], [S(-1.95), 1.104], [S(-2.06), 1.122], [R(0.78), 1.142], [R(0.725), 1.155]], 0.011);
    const blade = pts([[R(0.722), 1.15], [R(0.72), 1.08], [R(0.722), 1.0], [R(0.752), 0.9], [R(0.79), 0.8], [R(0.83), 0.7]], 0.011);
    pushG('tail_guides', merge([tube(upper, 0.0045, 8), tube(blade, 0.0045, 8)]), 'emitRed');
    const outer = pts([[S(-2.05), 1.06], [S(-2.085), 1.0], [S(-2.105), 0.9], [S(-2.115), 0.8]], 0.011);
    pushG('tail_guide_outer', tube(outer, 0.003, 8), 'emitRed', { maxLod: 1 });
    // stop-lamp emitters in the upper bar
    const leds: THREE.BufferGeometry[] = [];
    for (let i = 0; i < 9; i++) leds.push(placed(led(0.007), S(-1.9 - i * 0.022), 1.1 + i * 0.0075, 0.026));
    pushG('tail_stop_leds', merge(leds), 'emitRed');
    // turn (amber bulb) and reverse (clear) reflectors behind the clear section
    pushG('tail_refl', merge([placed(bowl(0.02, 0.024), R(0.752), 0.955, 0.02), placed(bowl(0.02, 0.024), R(0.776), 0.9, 0.02)]), 'reflector');
    pushG('tail_turn_bulb', placed(bulb(0.006, 0.02), R(0.752), 0.955, 0.03), 'lensAmber');
    pushG('tail_rev_bulb', placed(bulb(0.006, 0.02), R(0.776), 0.9, 0.03), 'emitWhite');
  }

  // ---------------- nose openings: lower intake and the slot under the emblem
  {
    const intake = coarse.regions.intakeFace, slot = coarse.regions.slotFace;
    pushM('intake_recess', pocket(intake, 0.003, 0.07, 0.03, [0, 0, 1]), 'blackGrain', { castShadow: false });
    pushM('slot_recess', pocket(slot, 0.002, 0.02, 0.008, [0, 0, 1]), 'blackGrain', { castShadow: false });
    const slats: THREE.BufferGeometry[] = [];
    for (const [y, half] of [[0.335, 0.57], [0.37, 0.57], [0.405, 0.545]] as [number, number][]) {
      const pts: V3[] = [];
      for (let i = 0; i <= 10; i++) pts.push(behind(F(clamp((i / 10) * half, 0, 0.62)), y, 0.022).p);
      const g = tube(pts, 0.007, 6, false, 3);
      g.scale(1, 0.75, 1).translate(0, y * 0.25, 0);
      slats.push(g);
    }
    pushG('intake_slats', merge(slats), 'blackSatin');
  }
  return parts;
}

// Hero taxi cabin: floor, mats, roof trim, mirror and parcel shelf, and the assembly of seats, dashboard and
// taxi equipment. The body shell, door cards, headliner, pillar trims and glass belong to the shell builder.
import * as THREE from 'three';
import type { HeroPart, MatKey } from './types';
import { DRIVE } from './types';
import { G, Kit, ax, bezel, box, bump, cmat, cyl, decal, grid, lathe, lerp, normalTex, path, prism, rbox, rng, rpoly, rrect, sstep, tex, tnoise, tube, buildSeats } from './seats';
import type { P2, V3 } from './seats';
import { M4, buildDash, key, label, mDashLow, wheelMatrix } from './dash';
import { buildTaxiKit, mPrint, prn } from './taxiKit';

export { setSpeedDisplay, wheelMatrix } from './dash';

type Mat = MatKey | THREE.Material;
const { T4, tr, rotX, rotY, rotZ } = M4;

const mCarpet = () => cmat('carpetPile', () => {
  const a = tnoise(256, 31), b = tnoise(64, 32);
  return new THREE.MeshPhysicalMaterial({
    color: '#ffffff', roughness: 1, sheen: 0.3, sheenRoughness: 0.9, sheenColor: new THREE.Color('#3a3c40'),
    map: tex('carpetC', 256, 256, (c, w) => { const im = c.createImageData(w, w), r = rng(41); for (let i = 0; i < w * w; i++) { const v = 22 + r() * 20 + 8 * b((i % w) / w, Math.floor(i / w) / w); im.data[i * 4] = v; im.data[i * 4 + 1] = v; im.data[i * 4 + 2] = v + 2; im.data[i * 4 + 3] = 255; } c.putImageData(im, 0, 0); }, { repeat: 1 / 0.06 }),
    normalMap: normalTex('carpetN', 256, (x, y) => a(x, y) + 0.5 * b(x, y), 3.2, 1 / 0.06),
  });
});
/** Rubber mat: diamond tread, with road dust and scuffs worked into it. */
const mMat = () => cmat('floorMat', () => new THREE.MeshPhysicalMaterial({
  color: '#ffffff', roughness: 0.82,
  map: tex('matC', 512, 512, (c, w) => {
    c.fillStyle = '#121213'; c.fillRect(0, 0, w, w);
    const r = rng(51);
    for (let i = 0; i < 60; i++) { const x = r() * w, y = r() * w, s = 30 + r() * 90, g = c.createRadialGradient(x, y, 0, x, y, s); g.addColorStop(0, `rgba(96,86,70,${0.05 + r() * 0.1})`); g.addColorStop(1, 'rgba(96,86,70,0)'); c.fillStyle = g; for (const dx of [-w, 0, w]) for (const dy of [-w, 0, w]) c.fillRect(x - s + dx, y - s + dy, s * 2, s * 2); }
    for (let i = 0; i < 2600; i++) { c.fillStyle = `rgba(150,140,120,${r() * 0.12})`; c.fillRect(r() * w, r() * w, 1 + r() * 2, 1 + r() * 2); }
  }, { repeat: 1 / 0.42 }),
  normalMap: normalTex('matN', 128, (x, y) => { const u = (x + y) * 4, v = (x - y) * 4, fu = Math.abs((u % 1) - 0.5), fv = Math.abs((v % 1) - 0.5); return Math.min(1, Math.min(fu, fv) * 9); }, 3.5, 1 / 0.055),
}));
const mMirror = () => cmat('mirrorGlass', () => new THREE.MeshPhysicalMaterial({ color: '#dfe6ea', metalness: 1, roughness: 0.015 }));
const mLampLens = () => cmat('lampLens', () => new THREE.MeshPhysicalMaterial({ color: '#f4f2ea', roughness: 0.25, transmission: 0, emissive: '#fff6e0', emissiveIntensity: 0.08, clearcoat: 1, clearcoatRoughness: 0.1, normalMap: normalTex('lensN', 64, (x, y) => Math.sin(x * Math.PI * 16) * 0.5 + Math.sin(y * Math.PI * 16) * 0.5, 1.4, 1 / 0.012) }));
const mVisor = () => cmat('visorCloth', () => new THREE.MeshPhysicalMaterial({ color: '#b3b1aa', roughness: 0.96, normalMap: normalTex('visorN', 128, (() => { const a = tnoise(128, 61); return (x: number, y: number) => a(x, y); })(), 1.6, 1 / 0.03) }));

/** Carpeted floor: footwells, tunnel, toe board up to the firewall. */
function floor(k: Kit) {
  const f = (x: number, z: number) => {
    const rear = sstep(-0.1, -0.3, z);
    let y = lerp(DRIVE.floorY, 0.25, rear) - 0.003;
    y += 0.062 * sstep(0.135, 0.085, Math.abs(x));
    y += Math.max(0, z - 0.74) * 1.15 + 0.03 * sstep(0.7, 0.78, z) - 0.03;
    y += 0.03 * sstep(0.62, 0.7, Math.abs(x));
    return y + (z > 0.7 ? 0.03 * sstep(0.7, 0.74, z) * 0 : 0);
  };
  const g = grid((u, v) => { const x = lerp(-0.7, 0.7, u), z = lerp(1.04, -0.72, v); return [x, f(x, z), z]; }, k.n(30, 8), k.n(34, 8), false, (u, v) => [u * 1.4, v * 1.76]);
  k.put(mCarpet(), g);
}

function mats(k: Kit) {
  if (k.lod > 1) return;
  const hero = k.hero;
  const one = (cx: number, cz: number, o: P2[], driver: boolean) => {
    const M = T4(tr(cx, (cz > 0 ? DRIVE.floorY : 0.25) - 0.002, cz), rotX(-Math.PI / 2));
    k.put(mMat(), prism(o, 0, 0.005, 0.0015).xf(M));
    k.put('rubberMat', bezel(o, [[-0.001, 0], [-0.001, 0.009], [0.0005, 0.011], [0.004, 0.011], [0.006, 0.009], [0.008, 0.0052]]).xf(M));
    if (driver) {
      // heel pad with ribs, worn under the right heel
      const hp = rrect(0.19, 0.17, 0.015, 4);
      k.put('rubberMat', prism(hp, 0.004, 0.0075, 0.001).at(-0.035, -0.07, 0).xf(M));
      if (hero) for (let i = 0; i < 9; i++) k.put(i > 2 && i < 6 ? cmat('rubberWorn2', () => new THREE.MeshPhysicalMaterial({ color: '#19191a', roughness: 0.5 })) : 'rubber', rbox(0.165, 0.008, 0.0028, 0.001, 1, 1).at(-0.035, -0.14 + i * 0.0175, 0.008).xf(M));
    } else if (hero) k.put(mPrint(), decal(0.06, 0.024, prn('matTag')).at(0, o[0][1] > 0 ? -0.16 : 0.16, 0.0054).xf(M));
    if (hero) for (const s of [-1, 1]) {
      // retaining clips at the rear edge
      if (cz > 0) k.put('blackGrain', lathe([[0, 0], [0.011, 0], [0.012, 0.0015], [0.0105, 0.004], [0.005, 0.0052], [0, 0.0052]], 14).rx(Math.PI / 2).at(s * 0.11, -0.185, 0.005).xf(M));
    }
  };
  // outlines are drawn in (x, -z): +y of the outline points to the rear of the car
  const front = (s: number) => rpoly(s < 0 ? [[-0.2, -0.22], [0.21, -0.22], [0.215, 0.05], [0.185, 0.215], [-0.19, 0.215], [-0.215, 0.0]] : [[-0.21, -0.22], [0.2, -0.22], [0.215, 0.0], [0.19, 0.215], [-0.185, 0.215], [-0.215, 0.05]], 0.03, 4);
  one(-0.4, 0.5, front(-1), true);
  one(0.4, 0.5, front(1), false);
  const rear = rpoly([[-0.2, -0.18], [0.2, -0.18], [0.2, 0.2], [-0.2, 0.2]], 0.035, 4);
  one(-0.41, -0.455, rear, false);
  one(0.41, -0.455, rear, false);
}

function roofTrim(k: Kit) {
  if (k.lod > 1) return;
  const hero = k.hero;
  // sun visors, folded up against the lining
  for (const s of [-1, 1]) {
    const M = T4(tr(s * 0.385, 1.392, 0.2), rotX(0.12));
    const pad = box(ax(-0.185, 0.185, k.n(8, 2), 0.012, hero ? 3 : 2), ax(-0.0115, 0.0115, 1, 0.01, hero ? 3 : 2), ax(-0.16, 0, k.n(5, 2), 0.012, hero ? 3 : 2), 0.012).warp((p) => [p[0] + (p[2] < -0.1 ? -s * 0.02 * sstep(-0.1, -0.16, p[2]) * sstep(-s * 0.05, s * 0.18, p[0]) : 0), p[1], p[2]]);
    k.put(mVisor(), pad.xf(M));
    // hinge arm at the outboard end, clip inboard
    k.put('plasticLight', tube(path([[s * 0.195, 0.004, -0.012], [s * 0.21, 0.006, -0.008], [s * 0.222, 0.016, 0.0]], 8), 0.0055, 8).xf(M));
    k.put('plasticLight', lathe([[0.02, 0], [0.019, -0.006], [0.012, -0.011], [0, -0.012]], hero ? 20 : 8).cr(60).flip().at(s * 0.222, 0.027, 0).xf(M));
    k.put('plasticLight', rbox(0.022, 0.018, 0.02, 0.005, 1, 2).at(-s * 0.175, 0.012, -0.01).xf(M));
    k.put('plasticLight', tube([[-s * 0.185, 0.002, -0.01], [-s * 0.16, 0.002, -0.01]], 0.004, 8).xf(M));
    if (s < 0) {
      // ticket strap with a car-park receipt tucked under it
      k.put('fabricDark', rbox(0.018, 0.0255, 0.165, 0.002, 1, 1).at(0.06, 0, -0.08).xf(M));
      k.put(mPrint(), decal(0.1, 0.052, prn('ticket')).rx(Math.PI / 2).ry(0.12).at(0.045, -0.0122, -0.085).xf(M));
    } else if (k.lod <= 1) {
      // vanity mirror lid
      const L = T4(M, tr(0.01, -0.0118, -0.082), rotX(Math.PI / 2));
      k.put('plasticLight', prism(rrect(0.15, 0.07, 0.008, 4), -0.002, 0.0016, 0.001).xf(L));
      k.put('plasticLight', rbox(0.03, 0.007, 0.003, 0.001, 1, 1).at(0, -0.03, 0.0026).xf(L));
      k.put('primerBlack', bezel(rrect(0.15, 0.07, 0.008, 4), [[-0.0012, -0.001], [-0.0012, 0.0003], [0, 0.0003], [0, -0.001]]).xf(L));
    }
  }
  // overhead console: map lights, switches, sunglasses bin
  {
    const M = T4(tr(0, 1.395, 0.09), rotX(Math.PI / 2 + 0.1));
    k.put('plasticLight', box(ax(-0.085, 0.085, 3, 0.02, hero ? 3 : 2), ax(-0.12, 0.12, 4, 0.02, hero ? 3 : 2), ax(-0.02, 0.016, 1, 0.012, 2), 0.02).xf(M));
    for (const s of [-1, 1]) {
      k.put(mLampLens(), prism(rrect(0.045, 0.034, 0.008, 4), 0.012, 0.0172, 0.001).at(s * 0.04, 0.075, 0).xf(M));
      key(k, T4(M, tr(s * 0.04, 0.04, 0.016)), 0.03, 0.014, null, 'plasticLight', 0.0018, 0.003);
    }
    if (hero) {
      k.put('primerBlack', bezel(rrect(0.12, 0.085, 0.012, 4), [[-0.001, 0.015], [-0.001, 0.0163], [0, 0.0163], [0, 0.015]]).at(0, -0.045, 0).xf(M));
      k.put('plasticLight', prism(rrect(0.03, 0.012, 0.004, 3), 0.015, 0.0172, 0.0008).at(0, -0.012, 0).xf(M));
      label(k, M, 0, -0.045, 0.012, 'PUSH', 0.0164);
      // microphone grille
      for (let i = 0; i < 5; i++) k.put('primerBlack', rbox(0.001, 0.012, 0.0004, 0, 1, 1).at(-0.008 + i * 0.004, 0.105, 0.016).xf(M));
    }
  }
  // dome lamp over the rear seat
  {
    const M = T4(tr(0, 1.378, -0.72), rotX(Math.PI / 2 - 0.05));
    k.put('plasticLight', prism(rrect(0.16, 0.085, 0.02, 5), -0.006, 0.006, 0.004).xf(M));
    k.put(mLampLens(), prism(rrect(0.1, 0.06, 0.012, 4), 0.004, 0.0085, 0.0015).at(-0.018, 0, 0).xf(M));
    k.put('blackGrain', rbox(0.014, 0.024, 0.006, 0.002, 1, 1).at(0.058, 0, 0.006).xf(M));
  }
  // grab handles (none over the driver) and coat hooks
  const handle = (x: number, y: number, z: number) => {
    const s = Math.sign(x);
    const M = T4(tr(x, y, z), rotZ(s * 0.5));
    const P = path([[0, 0, -0.085], [-s * 0.012, -0.012, -0.08], [-s * 0.02, -0.026, -0.06], [-s * 0.022, -0.03, 0], [-s * 0.02, -0.026, 0.06], [-s * 0.012, -0.012, 0.08], [0, 0, 0.085]], k.n(28, 10));
    k.put('plasticLight', tube(P, (t) => 0.0085 + 0.0025 * bump(t, 0.5, 0.3), hero ? 10 : 6, true, 0.8).xf(M));
    for (const e of [-1, 1]) k.put('plasticLight', rbox(0.028, 0.014, 0.034, 0.006, 1, 2).at(0.002 * s, 0.004, e * 0.085).xf(M));
  };
  handle(0.615, 1.325, -0.03);
  for (const s of [-1, 1]) {
    handle(s * 0.6, 1.285, -0.93);
    k.put('plasticLight', box(ax(-0.008, 0.008, 1, 0.004, 2), ax(-0.02, 0, 2, 0.004, 2), ax(-0.011, 0.011, 1, 0.004, 2), 0.004).warp((p) => [p[0] - s * 0.014 * sstep(-0.006, -0.02, p[1]), p[1], p[2]]).xf(T4(tr(s * 0.602, 1.278, -1.05), rotZ(s * 0.5))));
  }
}

/** Rear-view mirror on its ball stalk, with the sensor shroud on the screen behind it. */
function mirror(k: Kit) {
  if (k.lod > 1) return;
  const hero = k.hero, slope = Math.atan2(0.46, 0.98);
  // shroud hugging the glass (the screen falls forward at about 25 degrees)
  const S = T4(tr(0, 1.338, 0.342), rotX(slope));
  k.put('blackGrain', box(ax(-0.04, 0.04, 2, 0.016, hero ? 3 : 2), ax(-0.03, 0, 1, 0.014, hero ? 3 : 2), ax(-0.02, 0.1, 4, 0.016, hero ? 3 : 2), 0.016).warp((p) => [p[0] * (1 - 0.3 * sstep(0.02, 0.1, p[2])), p[1] * (1 - 0.45 * sstep(0.0, 0.1, p[2])), p[2]]).xf(S));
  if (hero) for (let i = 0; i < 4; i++) k.put('primerBlack', rbox(0.03, 0.0012, 0.002, 0, 1, 1).at(0, -0.0302, 0.03 + i * 0.008).xf(S));
  k.put('blackSatin', tube([[0, 1.318, 0.334], [0, 1.296, 0.318]], 0.0065, 10));
  k.put('blackSatin', lathe([[0, -0.011], [0.008, -0.008], [0.011, 0], [0.008, 0.008], [0, 0.011]], 12).cr(60).at(0, 1.294, 0.316));
  const c: V3 = [0, 1.288, 0.3];
  const M = T4(tr(c[0], c[1], c[2]), rotY(Math.PI + 0.36), rotX(-0.1));
  const body = box(ax(-0.122, 0.122, k.n(8, 2), 0.022, hero ? 4 : 2), ax(-0.036, 0.036, 2, 0.022, hero ? 4 : 2), ax(-0.03, 0, 1, 0.012, 2), 0.022).warp((p) => [p[0], p[1] * (1 - 0.1 * (p[0] / 0.122) ** 2), p[2] < -0.01 ? p[2] * (1 - 0.5 * (p[0] / 0.122) ** 2) : p[2]]);
  k.put('blackGrain', body.xf(M));
  const o = rrect(0.232, 0.06, 0.017, 5);
  k.put(mMirror(), prism(o, -0.002, 0.0012, 0.0008).xf(M));
  if (hero) {
    k.put('blackSatin', bezel(o, [[-0.0035, -0.004], [-0.0035, 0.0012], [-0.002, 0.0026], [-0.0004, 0.0026], [0.0006, 0.0016]]).xf(M));
    k.put('blackGrain', rbox(0.022, 0.009, 0.014, 0.003, 1, 1).at(0, -0.039, -0.012).xf(M));
  }
}

/** Luggage cover behind the rear seat: a taut vinyl blind in a cassette, with side wings. */
function parcelShelf(k: Kit) {
  const top = (z: number) => 0.976 + 0.05 * sstep(-1.5, -2.0, z);
  const half = (z: number) => 0.64 - 0.1 * sstep(-1.55, -2.0, z);
  const g = box(ax(-1, 1, k.n(12, 2), 0.04, 2), ax(-0.02, 0, 1, 0.008, 2), ax(-2.0, -1.5, k.n(10, 2), 0.02, 2), 0.01).warp((p) => [p[0] * half(p[2]), p[1] + top(p[2]) + 0.004 * (1 - p[0] * p[0]) * bump(p[2], -1.75, 0.2), p[2]]);
  k.put('fabricDark', g);
  if (k.lod > 1) return;
  // cassette along the front edge and the pull handle at the rear
  k.put('blackGrain', rbox(1.24, 0.04, 0.05, 0.014, [k.n(4, 1), 1, 1], 2).at(0, 0.972, -1.508));
  k.put('blackGrain', rbox(0.16, 0.012, 0.024, 0.005, 1, 2).at(0, top(-1.985) + 0.004, -1.985));
  if (k.hero) for (const s of [-1, 1]) k.put('blackGrain', rbox(0.02, 0.03, 0.03, 0.006, 1, 1).at(s * 0.54, top(-1.99) - 0.008, -1.99));
}

export function buildInterior(lod: 0 | 1 | 2 | 3): HeroPart[] {
  if (lod === 3) return [];
  const k = new Kit(lod);
  buildSeats(k);
  buildDash(k);
  if (lod <= 1) {
    floor(k);
    mats(k);
    roofTrim(k);
    mirror(k);
    parcelShelf(k);
    buildTaxiKit(k);
  }
  return k.parts();
}
/** The whole cabin with the steering wheel baked into vehicle space (for viewing without the assembler). */
export function preview(lod: 0 | 1 | 2 | 3 = 0): HeroPart[] {
  const W = wheelMatrix();
  return buildInterior(lod).map((p) => {
    if (p.node !== 'steeringWheel') return p;
    return { ...p, geometry: p.geometry.clone().applyMatrix4(W), node: undefined, local: false };
  });
}
/** Facts for the assembler. */
export const STEERING = { hub: DRIVE.hub, rake: DRIVE.rake, /** local +z points along the column to the driver; turn the node about its local z */ axis: 'z' as const };
void rotY; void cyl; void G; void mDashLow;

import * as THREE from 'three';

// Light for the hero workshop, described as what is really there: rectangles that emit (tubes, a
// softbox, the opening to the five-foot way) and a dome of dim surroundings (walls, ceiling). The
// review renderer samples these as shadowed lights, a new point on every emitter each frame, and
// averages the frames: soft shadows with the right penumbra, occlusion of the room's own bounce,
// and highlights with the shape of the lamp.

export interface Emitter {
  name: string;
  /** centre and the two half-edges of the rectangle (m, y up, the table top at y = 0) */
  c: [number, number, number];
  u: [number, number, number];
  v: [number, number, number];
  /** radiance, linear RGB */
  L: [number, number, number];
}
export interface Rig {
  title: string;
  emitters: Emitter[];
  /** radiance of everything else seen in a direction (unit vector, y up) */
  dome: (x: number, y: number, z: number) => [number, number, number];
  exposure: number;
  /** white balance: the render is divided by this (the camera's white point), linear RGB */
  white: [number, number, number];
}

const k2rgb = (k: number): [number, number, number] => {
  // black-body-ish tint, normalised to green; enough for 3000..8000 K lamp colours
  const t = k / 100;
  const r = t <= 66 ? 1 : Math.min(1, 1.2929 * Math.pow(t - 60, -0.1332));
  const g = t <= 66 ? Math.min(1, Math.max(0, 0.39008 * Math.log(t) - 0.63184)) : Math.min(1, 1.1299 * Math.pow(t - 60, -0.0755));
  const b = t >= 66 ? 1 : Math.min(1, Math.max(0, 0.54321 * Math.log(t - 10) - 1.19625));
  const lin = (v: number) => Math.pow(v, 2.2);
  return [lin(r), lin(g), lin(b)];
};
const mul = (c: [number, number, number], s: number): [number, number, number] => [c[0] * s, c[1] * s, c[2] * s];

/**
 * A neutral food-photography light: one large softbox high at the back left, a white card low at
 * the front right, grey studio beyond. For judging the objects themselves.
 */
const photo: Rig = {
  title: 'neutral food-photography light (softbox back left, white card front right)',
  emitters: [
    { name: 'softbox', c: [-0.55, 0.75, -0.7], u: [0.36, 0, -0.28], v: [0.2, 0.36, 0.25], L: mul(k2rgb(5600), 60) },
    { name: 'card', c: [0.6, 0.3, 0.55], u: [0.25, 0, -0.27], v: [0, 0.3, 0], L: mul(k2rgb(5600), 5.5) },
  ],
  dome: (_x, y) => { const v = 1.1 + 0.9 * Math.max(0, y); return [v, v, v * 1.02]; },
  exposure: 0.05,
  white: k2rgb(5600),
};

/**
 * A kopitiam at mid-morning. Two twin-tube fluorescent battens on the ceiling (cool white, a
 * little green, 1.6 m above the table), the open shopfront to the five-foot way 3.4 m to one side
 * (skylight under the arcade, no direct sun), cream walls and a white ceiling with the room's
 * bounce, a darker floor zone low down.
 */
const tube: [number, number, number] = [0.86, 1.0, 0.9];
const kopitiam: Rig = {
  title: 'kopitiam room light (fluorescent battens overhead, daylight from the five-foot way)',
  emitters: [
    { name: 'batten A', c: [0.35, 1.6, -0.25], u: [0.6, 0, 0], v: [0, 0, 0.045], L: mul(tube, 230) },
    { name: 'batten B', c: [-1.5, 1.6, 0.9], u: [0.6, 0, 0], v: [0, 0, 0.045], L: mul(tube, 230) },
    { name: 'shopfront', c: [-3.4, 0.75, -0.6], u: [0, 0, 1.5], v: [0, 0.95, 0], L: mul(k2rgb(6800), 26) },
  ],
  dome: (x, y, z) => {
    // ceiling bright from the tubes, walls cream, a warm dim band low down (floor, furniture, people)
    const up = Math.max(0, y), side = 1 - Math.abs(y);
    const toDoor = Math.max(0, -x);
    const c = 1.5 * up + 1.25 * side + 0.9 * toDoor * side;
    const low = Math.max(0, -y);
    return [c * 1.0 + low * 0.5, c * 0.97 + low * 0.42, c * 0.86 + low * 0.34];
  },
  exposure: 0.2,
  white: [0.93, 1.0, 0.93],
};

/** Window light on a pale table, as in the phone photographs of a plate by a window. */
const windowSide: Rig = {
  title: 'by a window (phone photograph): soft daylight from the back left, pale room',
  emitters: [
    { name: 'window', c: [-0.9, 0.7, -1.3], u: [0.7, 0, 0.35], v: [0, 0.55, 0], L: mul(k2rgb(6500), 24) },
  ],
  dome: (_x, y, z) => { const v = 2.4 + 1.2 * Math.max(0, y) + 1.0 * Math.max(0, -z); return [v, v, v * 1.03]; },
  exposure: 0.26,
  white: k2rgb(6300),
};

/**
 * The plate-by-a-window photograph (Kaya_toast_on_a_plate.jpg): one tall window behind and to the
 * left, a dim room on the camera's side, so shadows under the food are deep and soft.
 */
const windowDeep: Rig = {
  title: 'by a window, dim room behind the camera (phone photograph)',
  emitters: [
    { name: 'window', c: [-0.7, 0.75, -1.3], u: [0.75, 0, 0.3], v: [0, 0.6, 0], L: mul(k2rgb(6500), 30) },
  ],
  dome: (_x, y, z) => { const v = 0.75 + 0.9 * Math.max(0, y) + 1.1 * Math.max(0, -z); return [v, v, v * 1.04]; },
  exposure: 0.25,
  white: k2rgb(6300),
};

/**
 * The kopitiam with a compact camera's flash fired from just beside the lens, as in the 2008
 * photograph of the eggs: flat frontal light, a small hard highlight on every wet bulge. The flash
 * sits where the camera of the eggs' `bowl` shot is (17 cm from the bowl, 47 degrees up).
 */
const kopitiamFlash: Rig = {
  title: 'kopitiam room light with the camera\'s flash',
  emitters: [...kopitiam.emitters, { name: 'flash', c: [0.02, 0.165, 0.135], u: [0.006, 0, 0], v: [0, 0.004, -0.004], L: mul(k2rgb(5800), 9000) }],
  dome: kopitiam.dome,
  exposure: 0.115,
  white: [0.97, 1.0, 0.97],
};

export const RIGS: Record<string, Rig> = { photo, kopitiam, window: windowSide, windowDeep, kopitiamFlash };

/** Equirectangular radiance map of a rig (for reflections): the dome, with or without the emitters drawn in. */
export function rigEquirect(rig: Rig, withEmitters: boolean, W = 768): THREE.DataTexture {
  const H = W / 2, data = new Float32Array(W * H * 4);
  const SS = withEmitters ? 3 : 1;
  const em = rig.emitters.map((e) => {
    const c = new THREE.Vector3(...e.c), u = new THREE.Vector3(...e.u), v = new THREE.Vector3(...e.v);
    return { c, u, v, n: new THREE.Vector3().crossVectors(u, v).normalize(), uu: u.lengthSq(), vv: v.lengthSq(), L: e.L };
  });
  const d = new THREE.Vector3(), p = new THREE.Vector3();
  for (let j = 0; j < H; j++)
    for (let i = 0; i < W; i++) {
      let r = 0, g = 0, b = 0;
      for (let sj = 0; sj < SS; sj++)
        for (let si = 0; si < SS; si++) {
          const uu = (i + (si + 0.5) / SS) / W, vv = (j + (sj + 0.5) / SS) / H;
          // three.js equirect convention: u = atan2(z, x) / 2pi + 0.5, v = asin(y) / pi + 0.5 (v up)
          const phi = (uu - 0.5) * Math.PI * 2, th = (vv - 0.5) * Math.PI;
          d.set(Math.cos(th) * Math.cos(phi), Math.sin(th), Math.cos(th) * Math.sin(phi));
          let c = rig.dome(d.x, d.y, d.z);
          if (withEmitters)
            for (const e of em) {
              const dn = d.dot(e.n);
              if (Math.abs(dn) < 1e-5) continue;
              const t = e.c.dot(e.n) / dn;
              if (t <= 0) continue;
              p.copy(d).multiplyScalar(t).sub(e.c);
              if (Math.abs(p.dot(e.u)) <= e.uu && Math.abs(p.dot(e.v)) <= e.vv) c = e.L;
            }
          r += c[0]; g += c[1]; b += c[2];
        }
      const o = (j * W + i) * 4, k = 1 / (SS * SS);
      data[o] = r * k; data[o + 1] = g * k; data[o + 2] = b * k; data[o + 3] = 1;
    }
  const t = new THREE.DataTexture(data, W, H, THREE.RGBAFormat, THREE.FloatType);
  t.mapping = THREE.EquirectangularReflectionMapping;
  t.colorSpace = THREE.LinearSRGBColorSpace;
  t.minFilter = t.magFilter = THREE.LinearFilter;
  t.needsUpdate = true;
  return t;
}

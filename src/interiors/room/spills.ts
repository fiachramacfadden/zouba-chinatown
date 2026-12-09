// Wet marks: what is spilt, dripped and wiped on a working counter, as glossy decals (the 'wet'
// material: transparent, smooth, reflecting the room). One 512 sheet with alpha; the colour of each
// mark comes from the vertex colour (tintA), so one shape serves milk, coffee and water.
//   run      a drip running down a vertical face, fat at the foot
//   pool     a puddle with a wandering edge
//   drops    a scatter of drops and splashes
//   ring     the ring a wet cup or pot leaves
//   smear    a wiped smear with streaks
//   print    a sticky fingerprint pair
import * as THREE from 'three';
import { PrintAtlas, type Reg } from './bake';
import { M, quad, tintA, uvReg, type RoomKit } from './geo';
import { lcg, vnoise } from './noise';

export const SPILL_SIZE = 512;
const R = (x: number, y: number, w: number, h: number): Reg => ({ x, y, w, h });
export const SPILL = {
  run: R(0, 0, 64, 256),
  run2: R(64, 0, 64, 256),
  pool: R(128, 0, 128, 128),
  pool2: R(256, 0, 128, 128),
  drops: R(384, 0, 128, 128),
  ring: R(128, 128, 128, 128),
  ring2: R(256, 128, 128, 128),
  smear: R(384, 128, 128, 128),
  print: R(0, 256, 64, 64),
  splash: R(64, 256, 128, 128),
  streak: R(192, 256, 256, 64),
} as const;
export type SpillKind = keyof typeof SPILL;

export function bakeSpills(): THREE.CanvasTexture {
  const A = new PrintAtlas(SPILL_SIZE, 'roomSpills', true);
  const W = 'rgba(255,255,255,';
  const runs = (r: Reg, seed: number) =>
    A.paint(r, (c, w, h) => {
      const rnd = lcg(seed);
      // a run: a thin trail from the top, a bead at its foot, a second trail beside it
      for (let k = 0; k < 2; k++) {
        const x0 = w * (0.35 + k * 0.3 + (rnd() - 0.5) * 0.1), len = h * (k ? 0.55 + rnd() * 0.3 : 0.88);
        c.fillStyle = W + (k ? 0.75 : 0.95) + ')';
        c.beginPath();
        c.moveTo(x0 - 1.5, 0);
        for (let y = 0; y < len; y += 4) c.lineTo(x0 - (1.5 + (y / len) * 3) + Math.sin(y * 0.05 + k) * 1.2, y);
        for (let y = len; y > 0; y -= 4) c.lineTo(x0 + (1.5 + (y / len) * 3) + Math.sin(y * 0.05 + k) * 1.2, y);
        c.closePath();
        c.fill();
        c.beginPath();
        c.ellipse(x0 + Math.sin(len * 0.05 + k) * 1.2, len, 6 + rnd() * 3, 8 + rnd() * 4, 0, 0, Math.PI * 2);
        c.fill();
      }
    });
  runs(SPILL.run, 3);
  runs(SPILL.run2, 7);
  const pool = (r: Reg, seed: number, a: number) =>
    A.paint(r, (c, w, h) => {
      c.fillStyle = W + a + ')';
      c.beginPath();
      for (let k = 0; k <= 64; k++) {
        const t = (k / 64) * Math.PI * 2;
        const rr = w * 0.36 * (0.75 + 0.45 * vnoise(Math.cos(t) * 2 + 5, Math.sin(t) * 2 + 5, 0, seed) + 0.1 * Math.sin(t * 5 + seed));
        const x = w / 2 + Math.cos(t) * rr, y = h / 2 + Math.sin(t) * rr * 0.8;
        k ? c.lineTo(x, y) : c.moveTo(x, y);
      }
      c.closePath();
      c.fill();
      // the edge is fuller than the middle (surface tension)
      c.strokeStyle = W + '1)';
      c.lineWidth = 2;
      c.stroke();
      const rnd = lcg(seed);
      for (let k = 0; k < 14; k++) {
        c.beginPath();
        c.arc(w / 2 + (rnd() - 0.5) * w * 0.9, h / 2 + (rnd() - 0.5) * h * 0.9, 1 + rnd() * 3.5, 0, Math.PI * 2);
        c.fill();
      }
    });
  pool(SPILL.pool, 11, 0.85);
  pool(SPILL.pool2, 13, 0.7);
  A.paint(SPILL.drops, (c, w, h) => {
    const rnd = lcg(17);
    c.fillStyle = W + '1)';
    for (let k = 0; k < 70; k++) {
      const r = 0.6 + rnd() ** 3 * 7;
      c.beginPath();
      c.ellipse(rnd() * w, rnd() * h, r, r * (0.7 + rnd() * 0.3), rnd() * 3, 0, Math.PI * 2);
      c.fill();
    }
  });
  const ring = (r: Reg, seed: number, full: boolean) =>
    A.paint(r, (c, w, h) => {
      const rnd = lcg(seed);
      // a ring is darker at the rim where the drying edge stopped
      for (let k = 0; k < 3; k++) {
        c.strokeStyle = W + (0.9 - k * 0.3) + ')';
        c.lineWidth = 2.5 - k * 0.6;
        c.beginPath();
        const ox = (rnd() - 0.5) * 8, oy = (rnd() - 0.5) * 8, r0 = w * (0.36 + k * 0.025);
        const a0 = full ? 0 : rnd() * 6, a1 = full ? Math.PI * 2 : a0 + 3.5 + rnd() * 2;
        c.arc(w / 2 + ox, h / 2 + oy, r0, a0, a1);
        c.stroke();
      }
      const g = c.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w * 0.38);
      g.addColorStop(0, W + '0.05)');
      g.addColorStop(0.9, W + '0.18)');
      g.addColorStop(1, W + '0)');
      c.fillStyle = g;
      c.fillRect(0, 0, w, h);
    });
  ring(SPILL.ring, 19, true);
  ring(SPILL.ring2, 23, false);
  A.paint(SPILL.smear, (c, w, h) => {
    const rnd = lcg(29);
    for (let k = 0; k < 26; k++) {
      c.strokeStyle = W + (0.2 + rnd() * 0.6) + ')';
      c.lineWidth = 1 + rnd() * 4;
      c.beginPath();
      const y = h * (0.2 + rnd() * 0.6);
      c.moveTo(w * 0.1 + rnd() * 10, y);
      c.bezierCurveTo(w * 0.4, y - 10 + rnd() * 20, w * 0.6, y - 10 + rnd() * 20, w * (0.7 + rnd() * 0.25), y + (rnd() - 0.5) * 20);
      c.stroke();
    }
  });
  A.paint(SPILL.print, (c, w, h) => {
    for (const [x, y, a] of [[0.35, 0.5, -0.3], [0.65, 0.45, 0.2]]) {
      c.save();
      c.translate(w * x, h * y);
      c.rotate(a);
      for (let k = 0; k < 7; k++) {
        c.strokeStyle = W + (0.8 - k * 0.08) + ')';
        c.lineWidth = 1;
        c.beginPath();
        c.ellipse(0, 0, 2 + k * 1.8, 3 + k * 2.3, 0, 0, Math.PI * 2);
        c.stroke();
      }
      c.restore();
    }
  });
  A.paint(SPILL.splash, (c, w, h) => {
    const rnd = lcg(31);
    c.fillStyle = W + '1)';
    c.beginPath();
    c.ellipse(w / 2, h / 2, w * 0.14, h * 0.12, 0.3, 0, Math.PI * 2);
    c.fill();
    for (let k = 0; k < 40; k++) {
      const a = rnd() * Math.PI * 2, d = w * (0.15 + rnd() ** 1.5 * 0.32), r = 0.8 + rnd() * 3;
      c.beginPath();
      c.ellipse(w / 2 + Math.cos(a) * d, h / 2 + Math.sin(a) * d, r * 1.6, r, a, 0, Math.PI * 2);
      c.fill();
    }
  });
  A.paint(SPILL.streak, (c, w, h) => {
    // a wiped line of liquid left by a cloth: streaks along it, beads at the ends
    const rnd = lcg(37);
    for (let k = 0; k < 18; k++) {
      c.fillStyle = W + (0.3 + rnd() * 0.6) + ')';
      const y = h * (0.2 + rnd() * 0.6), x0 = w * rnd() * 0.2, x1 = w * (0.7 + rnd() * 0.3);
      c.fillRect(x0, y, x1 - x0, 0.8 + rnd() * 2.5);
    }
  });
  return A.finish();
}

/**
 * A wet mark lying on a surface at `m` (the decal's local +z is the surface normal, as for decal()):
 * w x h metres, colour and opacity per mark.
 */
export function spill(kit: RoomKit, kind: SpillKind, m: THREE.Matrix4, w: number, h: number, colour: THREE.ColorRepresentation, alpha = 1) {
  if (kit.lod) return;
  kit.add('wet', tintA(uvReg(quad(w, h), SPILL[kind], SPILL_SIZE, 1), colour, alpha), m);
}
/** A wet mark flat on a horizontal surface at height y. */
export function spillFlat(kit: RoomKit, kind: SpillKind, x: number, y: number, z: number, w: number, h: number, colour: THREE.ColorRepresentation, alpha = 1, ry = 0) {
  spill(kit, kind, M(x, y, z, ry, -Math.PI / 2), w, h, colour, alpha);
}
export const MILK = '#efe2bf', COFFEE = '#3b2110', WATER = '#9aa4a6', KAYA = '#5a3412', GREASE = '#b89a5a', TEA = '#7a3e12';

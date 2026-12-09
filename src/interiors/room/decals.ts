// Decals: marks that sit on a surface and take its light. One 512 sheet with alpha, one draw call.
//   blob, strip   soft shade where an object meets a wall, a floor or a table (contact shadow)
//   crack1..3     hairline plaster cracks
//   arc           the scratches a stool's feet leave when it is dragged
//   scuff         a rubber or shoe scuff
//   drip          a run of dirty water down a wall
//   tape          the ghost of sticky tape and its dirt outline
//   ring          a cup ring
import * as THREE from 'three';
import { PrintAtlas, type Reg } from './bake';
import { M, quad, tintA, uvReg, type RoomKit } from './geo';
import { lcg } from './noise';

export const DECAL_SIZE = 512;
const R = (x: number, y: number, w: number, h: number): Reg => ({ x, y, w, h });
export const DECAL = {
  blob: R(0, 0, 128, 128),
  strip: R(128, 0, 128, 64),
  box: R(256, 0, 128, 128),
  crack1: R(0, 128, 256, 64),
  crack2: R(256, 128, 256, 64),
  crack3: R(0, 192, 128, 128),
  arc: R(128, 192, 128, 128),
  scuff: R(256, 192, 128, 64),
  drip: R(384, 192, 64, 128),
  tape: R(256, 256, 64, 64),
  ring: R(320, 256, 64, 64),
  stain: R(128, 320, 128, 128),
} as const;

export function bakeDecals(): THREE.CanvasTexture {
  const A = new PrintAtlas(DECAL_SIZE, 'roomDecals', true);
  A.paint(DECAL.blob, (c, w, h) => {
    const g = c.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2);
    g.addColorStop(0, 'rgba(255,255,255,1)');
    g.addColorStop(0.45, 'rgba(255,255,255,0.55)');
    g.addColorStop(0.8, 'rgba(255,255,255,0.12)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    c.fillStyle = g;
    c.fillRect(0, 0, w, h);
  });
  A.paint(DECAL.strip, (c, w, h) => {
    // full along the top edge, gone at the bottom, soft at both ends
    for (let x = 0; x < w; x++) {
      const e = Math.min(1, Math.min(x, w - 1 - x) / (w * 0.12));
      const g = c.createLinearGradient(0, 2, 0, h - 2);
      g.addColorStop(0, `rgba(255,255,255,${e})`);
      g.addColorStop(0.3, `rgba(255,255,255,${e * 0.4})`);
      g.addColorStop(1, 'rgba(255,255,255,0)');
      c.fillStyle = g;
      c.fillRect(x, 2, 1, h - 4);
    }
  });
  A.paint(DECAL.box, (c, w, h) => {
    // a soft-edged square: the shade under something with a flat base
    for (let k = 0; k < 14; k++) {
      c.fillStyle = 'rgba(255,255,255,0.12)';
      const i = 4 + k * 2.2;
      c.fillRect(i, i, w - 2 * i, h - 2 * i);
    }
  });
  const crack = (r: Reg, seed: number, branch: boolean) =>
    A.paint(r, (c, w, h) => {
      const rnd = lcg(seed);
      const run = (x: number, y: number, a: number, len: number, lw: number, depth: number) => {
        c.beginPath();
        c.moveTo(x, y);
        const n = Math.round(len / 4);
        for (let k = 0; k < n; k++) {
          a += (rnd() - 0.5) * 0.7;
          x += Math.cos(a) * 4;
          y += Math.sin(a) * 4;
          if (x < 3 || y < 3 || x > w - 3 || y > h - 3) break;
          c.lineTo(x, y);
          if (branch && depth < 2 && rnd() < 0.09) {
            c.stroke();
            run(x, y, a + (rnd() < 0.5 ? 0.8 : -0.8), len * 0.4, lw * 0.7, depth + 1);
            c.beginPath();
            c.moveTo(x, y);
          }
        }
        c.lineWidth = lw;
        c.strokeStyle = `rgba(255,255,255,${0.75 - depth * 0.15})`;
        c.stroke();
      };
      if (branch) run(w * 0.5, 6, Math.PI / 2, h * 1.1, 1.1, 0);
      else run(6, h * (0.3 + rnd() * 0.4), 0, w * 1.05, 1.0, 0);
    });
  crack(DECAL.crack1, 3, false);
  crack(DECAL.crack2, 8, false);
  crack(DECAL.crack3, 5, true);
  A.paint(DECAL.arc, (c, w, h) => {
    const rnd = lcg(21);
    for (let k = 0; k < 26; k++) {
      c.beginPath();
      const r = w * (0.2 + rnd() * 0.28), a0 = rnd() * 6.3, da = 0.3 + rnd() * 1.1;
      c.arc(w / 2 + (rnd() - 0.5) * 10, h / 2 + (rnd() - 0.5) * 10, r, a0, a0 + da);
      c.lineWidth = 0.6 + rnd() * 0.8;
      c.strokeStyle = `rgba(255,255,255,${0.25 + rnd() * 0.45})`;
      c.stroke();
    }
  });
  A.paint(DECAL.scuff, (c, w, h) => {
    const rnd = lcg(33);
    for (let k = 0; k < 40; k++) {
      c.beginPath();
      const y = h * (0.3 + rnd() * 0.4), x = w * (0.08 + rnd() * 0.3);
      c.moveTo(x, y);
      c.bezierCurveTo(x + w * 0.2, y + (rnd() - 0.5) * 8, x + w * 0.35, y + (rnd() - 0.5) * 8, x + w * (0.4 + rnd() * 0.2), y + (rnd() - 0.5) * 6);
      c.lineWidth = 0.8 + rnd() * 2;
      c.strokeStyle = `rgba(255,255,255,${0.05 + rnd() * 0.12})`;
      c.stroke();
    }
  });
  A.paint(DECAL.drip, (c, w, h) => {
    const rnd = lcg(41);
    for (let k = 0; k < 7; k++) {
      const x = w * (0.15 + rnd() * 0.7), len = h * (0.35 + rnd() * 0.6);
      const g = c.createLinearGradient(0, 2, 0, len);
      g.addColorStop(0, 'rgba(255,255,255,0.55)');
      g.addColorStop(1, 'rgba(255,255,255,0)');
      c.fillStyle = g;
      c.fillRect(x, 2, 1.2 + rnd() * 2.2, len);
    }
  });
  A.paint(DECAL.tape, (c, w, h) => {
    c.fillStyle = 'rgba(255,255,255,0.22)';
    c.fillRect(8, 22, w - 16, 20);
    c.strokeStyle = 'rgba(255,255,255,0.6)';
    c.lineWidth = 1;
    c.strokeRect(8.5, 22.5, w - 17, 19);
  });
  A.paint(DECAL.ring, (c, w, h) => {
    const rnd = lcg(55);
    for (let k = 0; k < 3; k++) {
      c.beginPath();
      c.arc(w / 2 + (rnd() - 0.5) * 3, h / 2 + (rnd() - 0.5) * 3, w * 0.36, rnd() * 6, rnd() * 6 + 4.5);
      c.lineWidth = 1.2 + rnd() * 1.4;
      c.strokeStyle = `rgba(255,255,255,${0.3 + rnd() * 0.35})`;
      c.stroke();
    }
  });
  A.paint(DECAL.stain, (c, w, h) => {
    const rnd = lcg(61);
    for (let k = 0; k < 30; k++) {
      const x = w * (0.25 + rnd() * 0.5), y = h * (0.25 + rnd() * 0.5), r = w * (0.06 + rnd() * 0.2);
      const g = c.createRadialGradient(x, y, 0, x, y, r);
      g.addColorStop(0, 'rgba(255,255,255,0.16)');
      g.addColorStop(0.8, 'rgba(255,255,255,0.1)');
      g.addColorStop(1, 'rgba(255,255,255,0)');
      c.fillStyle = g;
      c.fillRect(x - r, y - r, 2 * r, 2 * r);
    }
  });
  const t = A.finish();
  t.colorSpace = THREE.NoColorSpace;
  return t;
}

/** A decal quad placed by `m` (the quad faces +z in its own frame, w x h metres), tinted and faded. */
export function decal(kit: RoomKit, reg: Reg, m: THREE.Matrix4, w: number, h: number, colour: THREE.ColorRepresentation = '#000000', alpha = 0.5) {
  if (kit.lod > 0) return;
  kit.add('decal', tintA(uvReg(quad(w, h), reg, DECAL_SIZE, 1), colour, alpha), m);
}
/** A decal lying on a floor or table top at (x, y, z), turned by ry. */
export const decalFlat = (kit: RoomKit, reg: Reg, x: number, y: number, z: number, w: number, d: number, colour: THREE.ColorRepresentation = '#000000', alpha = 0.5, ry = 0) =>
  decal(kit, reg, M(x, y, z, ry, -Math.PI / 2), w, d, colour, alpha);

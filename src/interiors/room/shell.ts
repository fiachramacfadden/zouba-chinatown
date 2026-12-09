// Walls, floors and mouldings of a room, on the repeating surfaces (surfaces.ts) with the room's wear
// map on the second uv set. Positions are room-local metres: x across the front, y up, z inward.
import * as THREE from 'three';
import type { Reg } from './bake';
import { M, prism, quad, uvMetres, uvSwatch, type Geo, type P2, type RoomKit } from './geo';

export type WearUv = (a: number, b: number) => [number, number];

function setUv1(g: Geo, f: (x: number, y: number, z: number) => [number, number]) {
  const pos = g.getAttribute('position');
  const uv1 = new Float32Array(pos.count * 2);
  for (let i = 0; i < pos.count; i++) {
    const [u, v] = f(pos.getX(i), pos.getY(i), pos.getZ(i));
    uv1[i * 2] = u;
    uv1[i * 2 + 1] = v;
  }
  g.setAttribute('uv1', new THREE.Float32BufferAttribute(uv1, 2));
}

export interface PieceOpts {
  /** metres per repeat of the surface */
  metres: number;
  /** wear uv from (distance along the wall, height) or (x, z) on a floor; omit for a clean texel */
  wear?: WearUv;
  clean: [number, number];
  colour?: THREE.ColorRepresentation;
  /** stand the surface off the wall line by this much (tiles over plaster) */
  off?: number;
  /** vertex spacing for the baked corner shading */
  cell?: number;
  /** no corner shading */
  noAO?: boolean;
}

/** A wall face from p0 to p1 ([x, z]), between heights y0 and y1, facing `n` ([nx, nz]). */
export function wallPiece(kit: RoomKit, mat: string, p0: P2, p1: P2, y0: number, y1: number, n: P2, o: PieceOpts) {
  const L = Math.hypot(p1[0] - p0[0], p1[1] - p0[1]);
  if (L < 1e-3 || y1 - y0 < 1e-3) return;
  const cell = kit.lod ? 1.2 : (o.cell ?? 0.3);
  const g = quad(L, y1 - y0, Math.max(1, Math.round(L / cell)), Math.max(1, Math.round((y1 - y0) / cell)));
  const off = o.off ?? 0;
  g.applyMatrix4(M((p0[0] + p1[0]) / 2 + n[0] * off, (y0 + y1) / 2, (p0[1] + p1[1]) / 2 + n[1] * off, Math.atan2(n[0], n[1])));
  uvMetres(g, o.metres);
  const dx = (p1[0] - p0[0]) / L, dz = (p1[1] - p0[1]) / L;
  setUv1(g, (x, y, z) => (o.wear ? o.wear((x - p0[0]) * dx + (z - p0[1]) * dz, y) : o.clean));
  kit.add(mat, g, null, o.colour, !o.noAO);
}

/** A floor (up) or ceiling (down) rectangle at height y. */
export function floorPiece(kit: RoomKit, mat: string, x0: number, z0: number, x1: number, z1: number, y: number, up: boolean, o: PieceOpts & { turn?: boolean }) {
  const w = x1 - x0, d = z1 - z0;
  if (w < 1e-3 || d < 1e-3) return;
  const cell = kit.lod ? 1.2 : (o.cell ?? 0.3);
  const g = quad(w, d, Math.max(1, Math.round(w / cell)), Math.max(1, Math.round(d / cell)));
  g.applyMatrix4(M((x0 + x1) / 2, y, (z0 + z1) / 2, 0, up ? -Math.PI / 2 : Math.PI / 2));
  uvMetres(g, o.metres, o.turn);
  setUv1(g, (x, _y, z) => (o.wear ? o.wear(x, z) : o.clean));
  kit.add(mat, g, null, o.colour, !o.noAO);
}

/**
 * A moulding along a wall: `profile` is its section as [out from the wall, height] points, counter-clockwise
 * seen with the wall on the left; it runs from p0 to p1 at floor height y, standing out toward `n`.
 * Textured from a swatch with the grain along its length.
 */
export function moulding(kit: RoomKit, mat: string, profile: P2[], p0: P2, p1: P2, y: number, n: P2, reg: Reg, size: number, colour?: THREE.ColorRepresentation, ppm = 900) {
  const L = Math.hypot(p1[0] - p0[0], p1[1] - p0[1]);
  if (L < 1e-3) return;
  const ry = Math.atan2(-(p1[1] - p0[1]), p1[0] - p0[0]);
  // the sweep's local +z after the turn: flip the section if the wall faces the other way
  const flip = Math.sin(ry) * n[0] + Math.cos(ry) * n[1] < 0;
  const prof: P2[] = flip ? profile.map(([z, yy]) => [-z, yy] as P2).reverse() : profile;
  const g = uvSwatch(prism(prof, L), reg, size, ppm, 'x');
  kit.add(mat, g, M(p0[0], y, p0[1], ry), colour);
}

/** Sections (out, up), in metres. */
export const PROFILE = {
  /** 10 cm timber skirting with an eased top */
  skirting: (h = 0.1, t = 0.014): P2[] => [[0, 0], [t, 0], [t, h - 0.012], [t - 0.003, h - 0.004], [t - 0.008, h], [0, h]],
  /** dado capping: a bullnose rail over the top edge of the tiles */
  dadoCap: (h = 0.04, t = 0.022): P2[] => [[0, 0], [t - 0.008, 0], [t - 0.002, 0.006], [t, h * 0.5], [t - 0.002, h - 0.006], [t - 0.008, h], [0, h]],
  /** 25 x 16 mm cable trunking with a clip-on lid */
  trunking: (w = 0.025, t = 0.016): P2[] => [[0, 0], [t - 0.002, 0], [t, 0.002], [t, w - 0.002], [t - 0.002, w], [0, w]],
  /** aluminium threshold: a low ramp with a flat crown */
  threshold: (w = 0.06, t = 0.008): P2[] => [[0, 0], [w, 0], [w - 0.012, t], [0.012, t]],
};

// The far level of a hawker table and its setting: a few dozen triangles per item, plain colours,
// the dish as its photo on a disc. The hall merges these into one mesh per material per zone, so a
// whole hall of tables costs two draw calls per zone. Same layout as the close-up levels
// (tableLayout.ts): what is seen across the hall is what is on the table close up.
//
// Triangles: table and four stools 248; a served seat 140 to 180 (its tray is the close-up tray's low level).
import * as THREE from 'three';
import { TRAY_COLOURS, trayGeo } from './tableGeo';
import {
  MX_SEAT_COUNT, MX_STOOL_COLOURS, MX_STOOL_SEAT_R, MX_STOOL_TOP, MX_TABLE_COLOURS, MX_TABLE_R, mxSeatPos, type Placed, type TableSpec,
} from './tableLayout';

export const TABLE_TOP_H = 0.7625;
export const TABLE_THICK = 0.042;

/** Material slots of the far level; the owner maps each to a plain material. */
export type FarMat =
  | 'top0' | 'top1' | 'black' | 'footing' | 'stool0' | 'stool1' | 'stool2' | 'white' | 'cream' | 'food'
  | 'tray0' | 'tray1' | 'tray2' | 'tray3' | 'tray4'
  | 'kopi' | 'teh' | 'sugarcane' | 'bandung' | 'lime' | 'barley' | 'can0' | 'can1' | 'can2' | 'can3'
  | 'tissue0' | 'tissue1' | 'tissue2' | 'cloth' | 'wood';
export type FarAdd = (mat: FarMat, geo: THREE.BufferGeometry, m: THREE.Matrix4) => void;
/**
 * Colours of the far level. Everything but the dish photos is plain colour, so the owner can give
 * each part its colour per vertex (farTint) and draw the lot with ONE material: a zone of tables is
 * then two draw calls (plain colours, dish photos).
 */
export const FAR_COLOUR: Record<Exclude<FarMat, 'food'>, string> = {
  top0: MX_TABLE_COLOURS[0], top1: MX_TABLE_COLOURS[1], black: '#1c1c1e', footing: '#8d8a84',
  stool0: MX_STOOL_COLOURS[0], stool1: MX_STOOL_COLOURS[1], stool2: MX_STOOL_COLOURS[2], white: '#fbfbfb', cream: '#f2ead6',
  tray0: TRAY_COLOURS[0], tray1: TRAY_COLOURS[1], tray2: TRAY_COLOURS[2], tray3: TRAY_COLOURS[3], tray4: TRAY_COLOURS[4],
  kopi: '#4a2510', teh: '#b98a5a', sugarcane: '#c3cf6e', bandung: '#f29ab6', lime: '#b8dc5a', barley: '#e2d6b2',
  can0: '#e9b923', can1: '#0f8a8a', can2: '#e9b923', can3: '#0f8a8a',
  tissue0: '#ffffff', tissue1: '#f8d7e3', tissue2: '#d7ecf8', cloth: '#e8d44a', wood: '#c9a66b',
};
const _col = new THREE.Color();
/** Paint a far part its slot's colour per vertex. */
export function farTint(mat: Exclude<FarMat, 'food'>, geo: THREE.BufferGeometry): THREE.BufferGeometry {
  _col.set(FAR_COLOUR[mat]);
  const n = geo.getAttribute('position').count;
  const c = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    c[i * 3] = _col.r;
    c[i * 3 + 1] = _col.g;
    c[i * 3 + 2] = _col.b;
  }
  geo.setAttribute('color', new THREE.Float32BufferAttribute(c, 3));
  return geo;
}

const _q = new THREE.Quaternion(), _e = new THREE.Euler(), _p = new THREE.Vector3(), _s = new THREE.Vector3(1, 1, 1);
function at(base: THREE.Matrix4, x: number, y: number, z: number, ry = 0, rx = 0): THREE.Matrix4 {
  _q.setFromEuler(_e.set(rx, ry, 0, 'YXZ'));
  return new THREE.Matrix4().compose(_p.set(x, y, z), _q, _s).premultiply(base);
}
/** open-bottomed can: side wall and top cap */
function tin(rTop: number, rBot: number, h: number, seg: number): THREE.BufferGeometry {
  const g = new THREE.CylinderGeometry(rTop, rBot, h, seg, 1, false);
  // drop the bottom cap (the last `seg` triangles)
  g.setIndex(Array.from(g.index!.array).slice(0, seg * 6 + seg * 3));
  return g;
}
const DRINK_MAT: Record<string, FarMat> = { kopi: 'kopi', teh_tarik: 'teh', sugarcane: 'sugarcane', bandung: 'bandung', lime_juice: 'lime', barley: 'barley' };

/** Table top, pedestal, footing and the stools. `base` puts the table's floor centre in place. */
export function farFurniture(add: FarAdd, base: THREE.Matrix4, colour: number, stoolColour = 0) {
  const top: FarMat = colour ? 'top1' : 'top0';
  add(top, tin(MX_TABLE_R, MX_TABLE_R - 0.012, TABLE_THICK, 28), at(base, 0, TABLE_TOP_H - TABLE_THICK / 2, 0));
  add('black', new THREE.CylinderGeometry(0.036, 0.036, TABLE_TOP_H - TABLE_THICK - 0.05, 4, 1, true), at(base, 0, (TABLE_TOP_H - TABLE_THICK + 0.05) / 2, 0, Math.PI / 4));
  add('footing', tin(0.05, 0.27, 0.07, 4), at(base, 0, 0.035, 0, Math.PI / 4));
  for (let s = 0; s < MX_SEAT_COUNT; s++) {
    const p = mxSeatPos(s);
    add((['stool0', 'stool1', 'stool2'] as FarMat[])[stoolColour], tin(MX_STOOL_SEAT_R, MX_STOOL_SEAT_R - 0.012, 0.04, 10), at(base, p.x, MX_STOOL_TOP - 0.02, p.z));
    add('black', new THREE.CylinderGeometry(0.03, 0.03, MX_STOOL_TOP - 0.1, 5, 1, true), at(base, p.x, (MX_STOOL_TOP - 0.04 + 0.06) / 2, p.z));
    add('footing', new THREE.CylinderGeometry(0.04, 0.095, 0.07, 6, 1, true), at(base, p.x, 0.035, p.z));
  }
}

/**
 * What is on the table. `base` puts the table's floor centre in place; `foodDisc` returns a disc
 * of radius r carrying the dish's picture (the hall's small photo atlas).
 */
export function farSetting(add: FarAdd, base: THREE.Matrix4, spec: TableSpec, items: Placed[], foodDisc: (kind: string, r: number) => THREE.BufferGeometry) {
  const T = TABLE_TOP_H;
  for (const it of items) {
    const y = it.on === 'stool' ? MX_STOOL_TOP : T + it.y;
    const fp = it.fp;
    switch (it.kind) {
      case 'tray': {
        if (fp.kind !== 'rect') break;
        // the close-up tray's own low level (tableGeo.ts: sloped wall, rolled rim, 112 triangles), not a slab:
        // one tray model everywhere, so a tray never changes shape as the camera comes closer
        const g = trayGeo(1, +(fp.hw * 2).toFixed(3), +(fp.hd * 2).toFixed(3), fp.cr).clone();
        add((['tray0', 'tray1', 'tray2', 'tray3', 'tray4'] as FarMat[])[it.v % 8 % 5], g, at(base, it.x, y, it.z, it.yaw));
        break;
      }
      case 'bowl':
      case 'stack': {
        const n = it.kind === 'stack' ? it.v : 1;
        const h = 0.066 + (n - 1) * 0.02;
        add(it.v % 2 ? 'cream' : 'white', new THREE.CylinderGeometry(0.085, 0.045, h, 8, 1, true), at(base, it.x, y + h / 2, it.z));
        if (it.kind === 'bowl' && it.dish) add('food', foodDisc(it.dish, 0.078), at(base, it.x, y + 0.03 + 0.026 * it.fill, it.z, it.yaw));
        break;
      }
      case 'plate': {
        add(it.v % 2 ? 'cream' : 'white', new THREE.CylinderGeometry(0.113, 0.07, 0.018, 10, 1, true), at(base, it.x, y + 0.009, it.z));
        if (it.dish) add('food', foodDisc(it.dish, 0.108), at(base, it.x, y + 0.019, it.z, it.yaw));
        break;
      }
      case 'glass':
        add(DRINK_MAT[it.dish ?? ''] ?? 'barley', tin(0.035, 0.028, 0.02 + 0.105 * it.fill, 6), at(base, it.x, y + (0.02 + 0.105 * it.fill) / 2, it.z));
        break;
      case 'ppcup':
        add('kopi', tin(0.043, 0.03, 0.11, 6), at(base, it.x, y + 0.055, it.z));
        break;
      case 'can':
        add((['can0', 'can1', 'can2', 'can3'] as FarMat[])[it.v % 4], tin(0.033, 0.033, 0.122, 6), at(base, it.x, y + 0.061, it.z));
        break;
      case 'kopi':
        add('white', tin(0.041, 0.03, 0.062, 6), at(base, it.x, y + 0.04, it.z));
        add('white', new THREE.CircleGeometry(0.068, 8).rotateX(-Math.PI / 2), at(base, it.x, y + 0.008, it.z));
        break;
      case 'tissue':
        add((['tissue0', 'tissue1', 'tissue2'] as FarMat[])[it.v % 3], new THREE.BoxGeometry(0.105, 0.026, 0.072), at(base, it.x, y + 0.013, it.z, it.yaw));
        break;
      case 'cloth':
        add('cloth', new THREE.BoxGeometry(0.17, 0.012, 0.12), at(base, it.x, y + 0.006, it.z, it.yaw));
        break;
      case 'chopsticks':
        if (fp.kind === 'rect') add('wood', new THREE.PlaneGeometry(fp.hw * 2, 0.012).rotateX(-Math.PI / 2), at(base, it.x, y + (it.rests >= 0 ? (items[it.rests].kind === 'bowl' ? 0.07 : 0.024) : 0.004), it.z, it.yaw));
        break;
      default:
        break; // saucers, spoons, buzzers and used tissues are too small to see from across the hall
    }
  }
  void spec;
}

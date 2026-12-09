import * as THREE from 'three';
import { AMBER_END, FLASH_END, glslByGroup, GREEN_END, PED_FLASH_END, PED_WALK_END, SIGNAL_CYCLE, SIGNAL_GROUP_SHIFT, signalClock, WALK_END } from '../trafficSignals';
import { cowlPoint, SIGNAL_COWL, SIGNAL_LENS } from './signalKit';

/**
 * The lit parts of the signal heads: LED lenses, the glow inside the cowls, the pedestrian
 * figures and the countdown. Measured from the look-only photographs
 * (set3/push_button_signal 01, 03, 05 and traffic_light/traffic_light_1):
 *  - clear (untinted) domed cover over a black board of discrete 5 mm LEDs in concentric rings
 *    about a centre element: red 7 rings (169 counted, 177 built), amber 9 rings (242 counted,
 *    253 built), green 6 rings (127 counted and built); the outer ring is 0.885 of the aperture
 *  - unlit: pale clear domes on black, the sky in the cover; lit: each LED a hot point
 *    (red #fefa76, amber #fefa59, green #9cfdfc at the core) in its colour, and the inside of
 *    the cowl lit by it
 *  - pedestrian: a standing man drawn in single rows of LEDs (outline), a walking man in rows
 *    three wide, and two seven-segment digits of double rows behind the standing man (the
 *    countdown shows in the upper aperture while the green man flashes)
 *
 * Everything is instanced: one InstancedMesh for all vehicle lenses, one for their cowl glow, one
 * for all pedestrian lenses. Each instance carries the game's own four numbers
 * (aspect, phase group, cycle offset, cell: ltaFurniture.ts `lensA`), and the vertex shader works
 * out what is lit from the signal clock exactly as the game's lens shader does, so the cars and
 * walkers (trafficSignals.ts) still obey what is shown. States can also be forced, for the whole
 * set (setVehicleAspect, setPedState) or per instance (setInstanceState).
 *
 * Textures: two canvases drawn here, 1024 x 1024 (vehicle: red, amber, green, arrow) and
 * 1024 x 512 (standing man with the digits, walking man); one sampler per material.
 */

export type VehicleAspect = 'auto' | 'off' | 'red' | 'amber' | 'green' | 'redAmber';
export type PedState = 'auto' | 'off' | 'red' | 'green' | 'flash';
const VEH_CODE: Record<VehicleAspect, number> = { auto: -1, off: 0, red: 1, amber: 2, redAmber: 3, green: 4 };
const PED_CODE: Record<PedState, number> = { auto: -1, off: 0, red: 1, green: 2, flash: 3 };

/** LED rings per colour: [rings, LEDs per ring per ring number] (photographs 05, 01, 03). */
export const LED_RINGS = { red: [7, 6.28], amber: [9, 5.6], green: [6, 6] } as const;
/** outer LED ring radius over the aperture radius */
const ARRAY_R = 0.885;

function ringDots(rings: number, per: number): [number, number][] {
  const out: [number, number][] = [];
  for (let n = 1; n <= rings; n++) {
    const k = Math.round(per * n), r = (ARRAY_R * n) / rings;
    for (let i = 0; i < k; i++) {
      const a = ((i + (n % 2) * 0.5) / k) * Math.PI * 2;
      out.push([Math.sin(a) * r, Math.cos(a) * r]);
    }
  }
  return out;
}
export const ledCount = (c: keyof typeof LED_RINGS) => ringDots(LED_RINGS[c][0], LED_RINGS[c][1]).length;

/** dots of a filled shape on a hexagonal grid of the given pitch */
function fillDots(inside: (x: number, y: number) => boolean, pitch: number): [number, number][] {
  const out: [number, number][] = [];
  const dy = pitch * 0.866;
  for (let j = -Math.ceil(1 / dy); j <= 1 / dy; j++)
    for (let i = -Math.ceil(1 / pitch); i <= 1 / pitch; i++) {
      const x = (i + (j & 1) * 0.5) * pitch, y = j * dy;
      if (inside(x, y)) out.push([x, y]);
    }
  return out;
}
/** dots along a polyline at the given pitch */
function lineDots(pts: [number, number][], pitch: number): [number, number][] {
  const out: [number, number][] = [];
  let carry = 0;
  for (let i = 1; i < pts.length; i++) {
    const [ax, ay] = pts[i - 1], [bx, by] = pts[i];
    const L = Math.hypot(bx - ax, by - ay);
    let d = carry;
    for (; d <= L + 1e-9; d += pitch) out.push([ax + ((bx - ax) * d) / L, ay + ((by - ay) * d) / L]);
    carry = d - L;
  }
  return out;
}
const segDist = (x: number, y: number, a: [number, number], b: [number, number]) => {
  const vx = b[0] - a[0], vy = b[1] - a[1];
  const t = Math.max(0, Math.min(1, ((x - a[0]) * vx + (y - a[1]) * vy) / (vx * vx + vy * vy)));
  return Math.hypot(x - a[0] - vx * t, y - a[1] - vy * t);
};

/** LED pitch of the pedestrian figures over the aperture radius (0.024 of the diameter, measured). */
const PED_PITCH = 0.048;

/**
 * Standing man, my own drawing in the photographed manner: an outline in single rows. Units: the
 * aperture radius; the figure is 0.80 of the diameter tall and 0.32 wide, set 0.05 low.
 */
export function standingManDots(): [number, number][] {
  const P = PED_PITCH;
  const d: [number, number][] = [];
  const mirror = (pts: [number, number][]) => pts.map(([x, y]) => [-x, y] as [number, number]);
  // head: a small ring with a centre LED
  for (let i = 0; i < 6; i++) d.push([Math.sin((i / 6) * Math.PI * 2) * 0.052, 0.69 + Math.cos((i / 6) * Math.PI * 2) * 0.052]);
  d.push([0, 0.69]);
  // shoulder and the outside of the arm, round the hand and back up the inside
  const armL: [number, number][] = [[-0.05, 0.585], [-0.15, 0.575], [-0.25, 0.52], [-0.305, 0.42], [-0.32, 0.3], [-0.325, 0.05], [-0.3, -0.02], [-0.25, -0.02], [-0.225, 0.05], [-0.215, 0.3], [-0.205, 0.43]];
  d.push(...lineDots(armL, P), ...lineDots(mirror(armL), P));
  // body side and the outside of the leg; the left leg stands a little apart, as photographed
  d.push(...lineDots([[-0.125, 0.47], [-0.12, 0.0], [-0.16, -0.4], [-0.21, -0.86]], P));
  d.push(...lineDots([[-0.015, -0.1], [-0.06, -0.45], [-0.105, -0.86]], P));
  d.push(...lineDots([[-0.26, -0.87], [-0.33, -0.87]], P));
  d.push(...lineDots([[0.125, 0.47], [0.12, 0.0], [0.13, -0.4], [0.135, -0.88]], P));
  d.push(...lineDots([[0.02, -0.1], [0.03, -0.45], [0.035, -0.88]], P));
  d.push(...lineDots([[0.185, -0.89], [0.25, -0.89]], P));
  return d.map(([x, y]) => [x, y - 0.03]);
}

/** Walking man: limbs three LEDs wide. 0.76 of the diameter tall, 0.44 wide. */
export function walkingManDots(): [number, number][] {
  const w = PED_PITCH * 1.32;
  const bones: [[number, number], [number, number], number][] = [
    [[-0.02, 0.5], [0.0, 0.02], w * 1.25], // trunk
    [[0.0, 0.03], [-0.17, -0.34], w], [[-0.17, -0.34], [-0.33, -0.66], w], [[-0.33, -0.68], [-0.42, -0.7], w * 0.8], // rear leg and foot
    [[0.01, 0.03], [0.17, -0.3], w], [[0.17, -0.3], [0.3, -0.62], w], [[0.3, -0.64], [0.42, -0.62], w * 0.8], // leading leg and foot
    [[-0.04, 0.46], [-0.24, 0.24], w * 0.85], [[-0.24, 0.24], [-0.33, 0.06], w * 0.85], // rear arm
    [[0.0, 0.46], [0.2, 0.26], w * 0.85], [[0.2, 0.26], [0.36, 0.3], w * 0.85], // leading arm
  ];
  const body = fillDots((x, y) => bones.some(([a, b, r]) => segDist(x, y, a, b) < r) || Math.hypot(x + 0.03, y - 0.67) < 0.1, PED_PITCH);
  return body.map(([x, y]) => [x + 0.0, y + 0.02]);
}

/** Seven-segment digits: centre x = +-0.48, 0.38 wide, 1.25 tall (aperture radii), double rows. */
const DIGIT = { cx: 0.48, w: 0.38, h: 1.25, cy: 0.02 };
export function digitDots(): [number, number][] {
  const P = PED_PITCH, { w, h } = DIGIT;
  const d: [number, number][] = [];
  const rows = [0.022, 0.022 + P];
  for (const sx of [-1, 1]) {
    const ox = sx * DIGIT.cx, oy = DIGIT.cy;
    const hx = (y: number) => { for (let x = -w / 2 + 0.085; x <= w / 2 - 0.085 + 1e-6; x += P * 0.98) d.push([ox + x, oy + y]); };
    const vy = (x: number, y0: number, y1: number) => { for (let y = y0; y <= y1 + 1e-6; y += P) d.push([ox + x, oy + y]); };
    for (const r of rows) {
      hx(h / 2 - r); // a
      hx(-h / 2 + r); // d
      for (const s of [-1, 1]) {
        vy(s * (w / 2 - r), 0.115, h / 2 - 0.17); // f, b
        vy(s * (w / 2 - r), -h / 2 + 0.17, -0.115); // e, c
      }
    }
    for (const r of [-P / 2, P / 2]) hx(r); // g
  }
  return d;
}

function drawDots(g: CanvasRenderingContext2D, cx: number, cy: number, R: number, dots: [number, number][], rLed: number, chan: 'rg' | 'b', big?: number, halo = 2.1) {
  g.globalCompositeOperation = 'lighter';
  dots.forEach(([x, y], i) => {
    const px = cx + x * R, py = cy - y * R;
    const rb = rLed * R * (i === 0 && big ? big : 1);
    if (chan === 'rg') {
      // G: the LED's dome (and a faint halo on the board round it); R: its hot centre
      let gr = g.createRadialGradient(px, py, 0, px, py, rb * halo);
      gr.addColorStop(0, 'rgba(0,255,0,1)');
      gr.addColorStop(0.92 / halo, 'rgba(0,255,0,1)');
      gr.addColorStop(1.18 / halo, 'rgba(0,70,0,1)');
      gr.addColorStop(1, 'rgba(0,0,0,1)');
      g.fillStyle = gr;
      g.fillRect(px - rb * halo, py - rb * halo, rb * halo * 2, rb * halo * 2);
      gr = g.createRadialGradient(px, py, 0, px, py, rb * 0.8);
      gr.addColorStop(0, 'rgba(255,0,0,1)');
      gr.addColorStop(0.4, 'rgba(255,0,0,1)');
      gr.addColorStop(1, 'rgba(0,0,0,1)');
      g.fillStyle = gr;
      g.fillRect(px - rb, py - rb, rb * 2, rb * 2);
    } else {
      const gr = g.createRadialGradient(px, py, 0, px, py, rb * 2.1);
      gr.addColorStop(0, 'rgba(0,0,255,1)');
      gr.addColorStop(0.3, 'rgba(0,0,200,1)');
      gr.addColorStop(0.5, 'rgba(0,0,120,1)');
      gr.addColorStop(0.6, 'rgba(0,0,40,1)');
      gr.addColorStop(1, 'rgba(0,0,0,1)');
      g.fillStyle = gr;
      g.fillRect(px - rb * 2.2, py - rb * 2.2, rb * 4.4, rb * 4.4);
    }
  });
  g.globalCompositeOperation = 'source-over';
}

const CELL = 512;
/** LED dome radius over the aperture radius: a 5 mm LED in a 200 mm (vehicle) or 240 mm aperture. */
const R_LED_VEH = 0.027, R_LED_PED = 0.019;

function canvasTexture(c: HTMLCanvasElement): THREE.CanvasTexture {
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.NoColorSpace;
  t.anisotropy = 8;
  t.generateMipmaps = true;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  return t;
}
let vehTex: THREE.CanvasTexture | null = null, pedTex: THREE.CanvasTexture | null = null;
/** Vehicle atlas: cells red, amber (top row), green, arrow (bottom row). */
export function vehicleLensAtlas(): THREE.CanvasTexture {
  if (vehTex) return vehTex;
  const c = document.createElement('canvas');
  c.width = c.height = CELL * 2;
  const g = c.getContext('2d')!;
  g.fillStyle = '#000';
  g.fillRect(0, 0, c.width, c.height);
  const R = CELL / 2 - 4;
  (['red', 'amber', 'green'] as const).forEach((k, i) => {
    const dots: [number, number][] = [[0, 0], ...ringDots(LED_RINGS[k][0], LED_RINGS[k][1])];
    // the centre element is larger than an LED (a bright spot in every photograph)
    drawDots(g, (i % 2) * CELL + CELL / 2, Math.floor(i / 2) * CELL + CELL / 2, R, dots, R_LED_VEH, 'rg', 1.6);
  });
  // arrow (pointing left; no photograph shows one: LEDs on the green lens's pitch inside the arrow)
  const pitch = ARRAY_R / 6;
  const inArrow = (x: number, y: number) => (Math.abs(y) < 0.17 && x > -0.2 && x < 0.72) || (x <= -0.1 && x > -0.74 && Math.abs(y) < (x + 0.74) * 0.86);
  drawDots(g, CELL + CELL / 2, CELL + CELL / 2, R, fillDots(inArrow, pitch * 0.82), R_LED_VEH, 'rg');
  return (vehTex = canvasTexture(c));
}
/** Pedestrian atlas: standing man (R, G) with the two digits behind it (B); walking man. */
export function pedLensAtlas(): THREE.CanvasTexture {
  if (pedTex) return pedTex;
  const c = document.createElement('canvas');
  c.width = CELL * 2;
  c.height = CELL;
  const g = c.getContext('2d')!;
  g.fillStyle = '#000';
  g.fillRect(0, 0, c.width, c.height);
  const R = CELL / 2 - 4;
  drawDots(g, CELL / 2, CELL / 2, R, digitDots(), R_LED_PED, 'b');
  drawDots(g, CELL / 2, CELL / 2, R, standingManDots(), R_LED_PED, 'rg', undefined, 3.2);
  drawDots(g, CELL + CELL / 2, CELL / 2, R, walkingManDots(), R_LED_PED, 'rg', undefined, 2.3);
  return (pedTex = canvasTexture(c));
}

// ---- geometry: unit lens (x, y in aperture diameters, z in metres, as the game places its lenses) ----

/** Domed clear cover: 8 mm of crown on the vehicle lens, 5 mm on the pedestrian one. */
function domeGeometry(q: 0 | 1 | 2, crown: number): THREE.BufferGeometry {
  const seg = q === 0 ? 48 : q === 1 ? 20 : 8, rings = q === 0 ? 4 : q === 1 ? 2 : 1;
  const pos: number[] = [0, 0, crown * 0.5], nor: number[] = [0, 0, 1], uv: number[] = [0.5, 0.5], idx: number[] = [];
  for (let j = 1; j <= rings; j++) {
    const r = (0.5 * j) / rings;
    for (let i = 0; i < seg; i++) {
      const a = (i / seg) * Math.PI * 2, x = Math.cos(a) * r, y = Math.sin(a) * r;
      const rr = r * 2; // 0..1
      pos.push(x, y, crown * (0.5 - rr * rr));
      // slope in unit space; the instance matrix's inverse transpose makes it a true normal
      const n = new THREE.Vector3(4 * crown * x, 4 * crown * y, 1).normalize();
      nor.push(n.x, n.y, n.z);
      uv.push(0.5 + x, 0.5 + y);
    }
  }
  for (let i = 0; i < seg; i++) idx.push(0, 1 + i, 1 + ((i + 1) % seg));
  for (let j = 1; j < rings; j++)
    for (let i = 0; i < seg; i++) {
      const a = 1 + (j - 1) * seg + i, b = 1 + (j - 1) * seg + ((i + 1) % seg), c2 = a + seg, d = b + seg;
      idx.push(a, c2, b, b, c2, d);
    }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  return g;
}

/**
 * The inside of the cowl as a shell 1 mm inside the housing's own, carrying how strongly each
 * point is lit by the lens (uv.x): the lens as a forward-throwing disc, irradiance
 * ~ cos(source) cos(surface) / d2, which is dark at the root, brightest a few centimetres out and
 * falls away to the lip, as the photographs show.
 */
function glowGeometry(q: 0 | 1 | 2): THREE.BufferGeometry {
  const n = q === 0 ? 36 : q === 1 ? 12 : 6, nv = q === 0 ? 6 : q === 1 ? 3 : 1;
  const C = SIGNAL_COWL, D = SIGNAL_LENS.vehD;
  const pos: number[] = [], uv: number[] = [], idx: number[] = [];
  const p = new THREE.Vector3();
  const r = C.r - C.wall - 0.001;
  for (let j = 0; j <= nv; j++)
    for (let i = 0; i <= n; i++) {
      cowlPoint(i / n, j / nv, r, p);
      const z = p.z - C.z0;
      // sum over a few points of the lens disc
      let e = 0;
      for (let k = 0; k < 7; k++) {
        const sx = k ? Math.cos(k * 1.047) * 0.06 : 0, sy = k ? Math.sin(k * 1.047) * 0.06 : 0;
        const dx = p.x - sx, dy = p.y - sy, dz = z - 0.006;
        const d2 = dx * dx + dy * dy + dz * dz, d = Math.sqrt(d2);
        const rad = Math.hypot(p.x, p.y) || 1;
        const cosS = Math.max(0, dz / d), cosR = Math.max(0, (dx * p.x + dy * p.y) / (rad * d));
        e += (Math.pow(cosS, 0.6) * cosR) / d2;
      }
      pos.push(p.x / D, p.y / D, p.z - SIGNAL_LENS.vehZ);
      uv.push(Math.min(1, Math.pow(e / 7 / 26, 0.75)), j / nv);
    }
  const w = n + 1;
  for (let j = 0; j < nv; j++)
    for (let i = 0; i < n; i++) {
      const a = j * w + i, b = a + 1, c2 = a + w, d = c2 + 1;
      idx.push(a, b, c2, b, d, c2);
    }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

// ---- shader -----------------------------------------------------------------------------------

const f1 = (n: number) => n.toFixed(1);
/** What is lit, from the clock or a forced state. Out: vOn (x figure or lens, y digits, z count, w aspect), vCol, vHot. */
const STATE_GLSL = `
attribute vec4 aLens;
uniform float uT;
uniform vec3 uForce;
varying vec4 vOn;
varying vec3 vCol;
varying vec3 vBody;
varying vec3 vHot;
void signalState() {
  float grp = mod(aLens.y, 16.0);
  float inst = floor(aLens.y / 16.0) - 1.0;
  float tg = mod(uT + aLens.z - grp * ${f1(SIGNAL_GROUP_SHIFT)}, ${f1(SIGNAL_CYCLE)});
  float gEnd = ${glslByGroup(GREEN_END, 'grp')}, aEnd = ${glslByGroup(AMBER_END, 'grp')};
  float wEnd = ${glslByGroup(WALK_END, 'grp')}, fEnd = ${glslByGroup(FLASH_END, 'grp')};
  float green = step(tg, gEnd);
  float amber = step(gEnd, tg) * step(tg, aEnd) * (1.0 - green);
  float red = 1.0 - green - amber;
  float fv = inst >= 0.0 ? inst : uForce.x;
  if (fv >= 0.0) { red = mod(fv, 2.0); amber = mod(floor(fv / 2.0), 2.0); green = mod(floor(fv / 4.0), 2.0); }
  float blink = step(0.5, fract(uT * 1.1));
  float walk = step(tg, wEnd);
  float flash = step(wEnd, tg) * step(tg, fEnd) * (1.0 - walk);
  float count = ceil(fEnd - tg);
  float pedRed = 1.0 - walk - flash;
  float fp = inst >= 0.0 ? inst : uForce.y;
  if (fp >= 0.0) {
    pedRed = fp == 1.0 ? 1.0 : 0.0; walk = fp == 2.0 ? 1.0 : 0.0; flash = fp == 3.0 ? 1.0 : 0.0;
    if (uForce.z >= 0.0) count = uForce.z; else count = ceil(${f1(PED_FLASH_END - PED_WALK_END)} * (1.0 - fract(uT / ${f1(PED_FLASH_END - PED_WALK_END)})));
  }
  float a = aLens.x;
  float on = a < 0.5 ? red : a < 1.5 ? amber : a < 2.5 ? green : a < 3.5 ? pedRed : a < 4.5 ? walk + flash * blink : a < 5.5 ? blink : 0.0;
  // y: the countdown is showing (standing-man aperture), or this green lens is an arrow
  vOn = vec4(on, a > 2.5 && a < 3.5 ? flash : (a < 2.5 && aLens.w > 2.5 ? 1.0 : 0.0), count, a);
  // LED colours (linear): what floods the board and the cowl, the LED's dome, its hot centre
  vCol = a < 0.5 ? vec3(1.0, 0.03, 0.01) : a < 1.5 ? vec3(1.0, 0.2, 0.004) : a < 2.5 ? vec3(0.01, 1.0, 0.6) : a < 3.5 ? vec3(1.0, 0.03, 0.012) : a < 4.5 ? vec3(0.03, 1.0, 0.55) : vec3(1.0, 0.2, 0.004);
  vBody = a < 0.5 ? vec3(1.0, 0.2, 0.025) : a < 1.5 ? vec3(1.0, 0.55, 0.02) : a < 2.5 ? vec3(0.01, 1.0, 0.72) : a < 3.5 ? vec3(1.0, 0.17, 0.04) : a < 4.5 ? vec3(0.03, 1.0, 0.62) : vec3(1.0, 0.55, 0.02);
  vHot = a < 0.5 ? vec3(1.0, 0.78, 0.1) : a < 1.5 ? vec3(1.0, 0.92, 0.1) : a < 2.5 ? vec3(0.3, 1.0, 0.97) : a < 3.5 ? vec3(1.0, 0.82, 0.4) : a < 4.5 ? vec3(0.4, 1.0, 0.9) : vec3(1.0, 0.92, 0.1);
}`;

interface LensUniforms {
  uT: { value: number };
  uForce: { value: THREE.Vector3 };
  uGain: { value: number };
}

function lensMaterial(kind: 'veh' | 'ped', U: LensUniforms): THREE.MeshStandardMaterial {
  const tex = kind === 'veh' ? vehicleLensAtlas() : pedLensAtlas();
  // the clear cover: nearly black behind, smooth enough to carry the sky
  const m = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.07, metalness: 0, envMapIntensity: 2.2 });
  m.name = 'obj:signalLens:' + kind;
  m.userData.extraSamplers = [tex];
  const uLed = { value: tex };
  // board depth behind the cover over the aperture diameter (parallax)
  const depth = kind === 'veh' ? 0.016 / SIGNAL_LENS.vehD : 0.012 / SIGNAL_LENS.pedD;
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, U, { uLed });
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', `#include <common>\n${STATE_GLSL}\nvarying vec2 vLuv;\nvarying vec3 vPar;`)
      .replace(
        '#include <project_vertex>',
        `#include <project_vertex>
  signalState();
  vLuv = uv;
  {
    // the view direction in the lens's own axes, for the parallax of the LED board behind the cover
    mat4 mvI = modelViewMatrix;
    #ifdef USE_INSTANCING
      mvI = modelViewMatrix * instanceMatrix;
    #endif
    vec3 tx = normalize((mvI * vec4(1.0, 0.0, 0.0, 0.0)).xyz), ty = normalize((mvI * vec4(0.0, 1.0, 0.0, 0.0)).xyz), tz = normalize((mvI * vec4(0.0, 0.0, 1.0, 0.0)).xyz);
    vec3 v = normalize(-mvPosition.xyz);
    vPar = vec3(dot(v, tx), dot(v, ty), max(0.25, dot(v, tz)));
  }`
      );
    sh.fragmentShader = sh.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
uniform sampler2D uLed;
uniform float uGain;
varying vec4 vOn;
varying vec3 vCol;
varying vec3 vBody;
varying vec3 vHot;
varying vec2 vLuv;
varying vec3 vPar;
vec3 ledEmit = vec3(0.0);
const int SEG7[10] = int[10](63, 6, 91, 79, 102, 109, 125, 7, 127, 111);
float digitLit(vec2 p, float countIn) {
  float count = floor(countIn + 0.5);
  // p: -1..1 across the aperture. Which digit, which segment, is it on for this number?
  float sx = p.x < 0.0 ? -1.0 : 1.0;
  float value = sx < 0.0 ? floor(count / 10.0) : mod(count, 10.0);
  if (sx < 0.0 && count < 10.0) return 0.0;
  vec2 l = vec2(p.x - sx * ${DIGIT.cx.toFixed(3)}, p.y - ${DIGIT.cy.toFixed(3)});
  float hh = ${(DIGIT.h / 2).toFixed(4)};
  int seg = abs(l.y) < 0.07 ? 6 : l.y > hh - 0.125 ? 0 : l.y < -hh + 0.125 ? 3 : l.x < 0.0 ? (l.y > 0.0 ? 5 : 4) : (l.y > 0.0 ? 1 : 2);
  return float((SEG7[int(clamp(value, 0.0, 9.0))] >> seg) & 1);
}`
      )
      .replace(
        '#include <map_fragment>',
        `#include <map_fragment>
  {
    vec2 q = vLuv - vPar.xy / vPar.z * ${depth.toFixed(4)};
    vec2 p = q * 2.0 - 1.0;
    float inside = 1.0 - smoothstep(0.96, 1.0, length(p));
    float a = vOn.w;
    ${kind === 'veh'
      ? 'float cell = a < 0.5 ? 0.0 : (a < 1.5 || a > 4.5) ? 1.0 : vOn.y > 0.5 ? 3.0 : 2.0;\n    vec2 cuv = vec2((mod(cell, 2.0) + clamp(q.x, 0.0, 1.0)) * 0.5, 1.0 - (floor(cell / 2.0) + 1.0 - clamp(q.y, 0.0, 1.0)) * 0.5);'
      : 'float cell = a < 3.5 ? 0.0 : 1.0;\n    vec2 cuv = vec2((cell + clamp(q.x, 0.0, 1.0)) * 0.5, clamp(q.y, 0.0, 1.0));'}
    vec4 led = texture2D(uLed, cuv) * inside;
    float digits = ${kind === 'ped' ? 'vOn.y * digitLit(p, vOn.z)' : '0.0'};
    // unlit: the black board, each LED a pale clear dome with a glint
    diffuseColor.rgb = vec3(0.012) + vec3(0.3, 0.29, 0.27) * (led.g * 0.42 + led.r * 0.5 + led.b * 0.3) * inside * ${kind === 'veh' ? '1.0' : '0.7'};
    // lit: the dome in its colour, a hot centre, and the board between flooded with it; far away
    // the dots merge, so the mean is lifted a little to keep the lens reading as lit
    float far = smoothstep(0.004, 0.02, max(fwidth(vLuv.x), fwidth(vLuv.y)));
    float flood = (a < 0.5 ? 0.6 : a < 1.5 ? 0.5 : 0.12) * inside * step(a, 2.5) * (1.0 - smoothstep(0.86, 0.97, length(p)));
    vec3 lit = vCol * flood + vBody * led.g * ${kind === 'veh' ? '1.15' : '1.0'} + vHot * led.r * led.r * 1.9;
    ledEmit = lit * vOn.x * (1.0 + far * 1.2) * uGain;
    // countdown digits: green
    ledEmit += (vec3(0.03, 1.0, 0.55) * (smoothstep(0.3, 0.85, led.b) * 1.3 + led.b * 0.25) + vec3(0.45, 1.0, 0.9) * smoothstep(0.8, 1.0, led.b) * 3.0) * digits * uGain;
  }`
      )
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n  totalEmissiveRadiance += ledEmit;');
  };
  m.customProgramCacheKey = () => 'objSignalLens:' + kind;
  return m;
}

function glowMaterial(U: LensUniforms): THREE.ShaderMaterial {
  const m = new THREE.ShaderMaterial({
    uniforms: U as unknown as Record<string, THREE.IUniform>,
    vertexShader: `${STATE_GLSL}
varying float vGlow;
void main() {
  signalState();
  vGlow = uv.x;
  vec4 p = vec4(position, 1.0);
  #ifdef USE_INSTANCING
    p = instanceMatrix * p;
  #endif
  gl_Position = projectionMatrix * modelViewMatrix * p;
}`,
    fragmentShader: `uniform float uGain;
varying vec4 vOn;
varying vec3 vCol;
varying float vGlow;
void main() {
  // the glossy black inside of the cowl lit by its lens (added to the housing's own surface)
  gl_FragColor = vec4(vCol * vGlow * vOn.x * 0.5 * uGain, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    transparent: true,
    side: THREE.FrontSide,
  });
  m.name = 'obj:signalGlow';
  return m;
}

// ---- the set ----------------------------------------------------------------------------------

export interface SignalLensSet {
  /** ltaSignalLenses (vehicle lenses), ltaSignalGlow (cowl glow), ltaPedLenses */
  meshes: THREE.InstancedMesh[];
  /** every vehicle lens of the set: follow the clock ('auto') or show one state */
  setVehicleAspect(a: VehicleAspect): void;
  /** every pedestrian head: 'flash' is the flashing green man with the countdown (seconds; omitted = it runs down by itself) */
  setPedState(s: PedState, countdown?: number): void;
  /** one lens (index into the matrices given): a forced state as for the two calls above, or 'auto' */
  setInstanceState(index: number, state: VehicleAspect | PedState): void;
  /** day/night hook: at night the exposure is longer, so the lamps are given 1.8 times the gain and bloom */
  setNight(night: boolean): void;
  dispose(): void;
}

export interface SignalLensOpts {
  /** geometry level: 0 close-up (the sheet), 1 the street (default), 2 far */
  level?: 0 | 1 | 2;
  /** seconds; default the game's signal clock */
  clock?: () => number;
}

/**
 * All lit signal parts for a list of lenses. `matrices` and `attrs` are exactly what
 * ltaFurniture.ts builds for its own lens mesh: one matrix per lens (head matrix x lens seat,
 * scaled by the aperture diameter in x and y) and four numbers per lens: aspect (0 red, 1 amber,
 * 2 green, 3 standing man, 4 walking man, 5 flashing amber, 6 dark), phase group (0 or 1), cycle
 * offset (s), cell (3 = the green lens is an arrow).
 */
export function buildSignalLenses(matrices: THREE.Matrix4[], attrs: ArrayLike<number>, o: SignalLensOpts = {}): SignalLensSet {
  const level = o.level ?? 1;
  const clock = o.clock ?? signalClock;
  const U: LensUniforms = { uT: { value: 0 }, uForce: { value: new THREE.Vector3(-1, -1, -1) }, uGain: { value: 1 } };
  const veh: number[] = [], ped: number[] = [];
  matrices.forEach((_, i) => (attrs[i * 4] > 2.5 && attrs[i * 4] < 4.5 ? ped : veh).push(i));
  const slot = new Map<number, { attr: THREE.InstancedBufferAttribute[]; at: number }>();
  const make = (name: string, geo: THREE.BufferGeometry, mat: THREE.Material, ids: number[]) => {
    const a = new Float32Array(ids.length * 4);
    ids.forEach((id, k) => {
      a[k * 4] = attrs[id * 4];
      a[k * 4 + 1] = attrs[id * 4 + 1];
      a[k * 4 + 2] = attrs[id * 4 + 2];
      a[k * 4 + 3] = attrs[id * 4 + 3];
    });
    const attr = new THREE.InstancedBufferAttribute(a, 4);
    geo.setAttribute('aLens', attr);
    const im = new THREE.InstancedMesh(geo, mat, ids.length);
    ids.forEach((id, k) => {
      im.setMatrixAt(k, matrices[id]);
      const s = slot.get(id) ?? { attr: [], at: k };
      s.attr.push(attr);
      slot.set(id, s);
    });
    im.instanceMatrix.needsUpdate = true;
    im.castShadow = false;
    im.receiveShadow = false;
    im.userData.noShadow = true;
    im.computeBoundingSphere();
    im.name = name;
    im.onBeforeRender = () => { U.uT.value = clock(); };
    return im;
  };
  const meshes: THREE.InstancedMesh[] = [];
  if (veh.length) {
    meshes.push(make('ltaSignalLenses', domeGeometry(level, 0.008), lensMaterial('veh', U), veh));
    const glow = make('ltaSignalGlow', glowGeometry(level), glowMaterial(U), veh);
    glow.renderOrder = 2;
    meshes.push(glow);
  }
  if (ped.length) meshes.push(make('ltaPedLenses', domeGeometry(level, 0.005), lensMaterial('ped', U), ped));
  return {
    meshes,
    setVehicleAspect(a) { U.uForce.value.x = VEH_CODE[a]; },
    setPedState(s, countdown) { U.uForce.value.y = PED_CODE[s]; U.uForce.value.z = countdown ?? -1; },
    setInstanceState(index, state) {
      const s = slot.get(index);
      if (!s) return;
      const code = state in VEH_CODE && !(attrs[index * 4] > 2.5 && attrs[index * 4] < 4.5) ? VEH_CODE[state as VehicleAspect] : PED_CODE[state as PedState] ?? -1;
      for (const at of s.attr) {
        const arr = at.array as Float32Array;
        arr[s.at * 4 + 1] = (arr[s.at * 4 + 1] % 16) + 16 * (code + 1);
        at.needsUpdate = true;
      }
    },
    setNight(night) { U.uGain.value = night ? 1.8 : 1; },
    dispose() { meshes.forEach((m) => { m.geometry.dispose(); (m.material as THREE.Material).dispose(); }); },
  };
}

import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { queueStaticCollider } from './busStop';
import { buildStreetFurniture } from './streetFurniture';
import { buildFoodStreetFurniture } from './foodStreet';
import { buildParkedCars, type ParkingBay } from './parkedCars';

// Singapore street surface: sunken asphalt carriageways, raised paved footpaths with granite
// kerbs, precast drain covers, tactile paving, zebra & signalised crossings.
//
// The footpath is one big ground plane at PAVE_Y. A world-space mask (painted from the real OSM
// road centrelines) cuts the carriageways out of it in the shader and tells it how far each pixel
// is from the kerb, so it can pick drain covers, footpath pavers or plaza tiles at real-world scale.

export const ROAD_Y = 0.0;
export const PAVE_Y = 0.135;
export const KERB_TOP = 0.15;

export interface RoadLike {
  p: [number, number][];
  w: number;
  k: string;
  n?: string;
  ow?: number;
}

const MASK_N = 3072;
const MASK_MIN = -600;
const MASK_SIZE = 1200;
const RAMP = 4.0; // metres of distance-from-kerb encoded in G

function hash(n: number) {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
}

function canvas(w: number, h: number) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return { c, ctx: c.getContext('2d')! };
}

function repTex(c: HTMLCanvasElement, srgb = true) {
  const t = new THREE.CanvasTexture(c);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 8;
  return t;
}

function speckle(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, seed: number, n: number, a: number) {
  for (let i = 0; i < n; i++) {
    const r = hash(seed + i * 1.37);
    ctx.fillStyle = r < 0.5 ? `rgba(0,0,0,${a * (0.4 + r)})` : `rgba(255,255,255,${a * (r - 0.3)})`;
    const sx = x + hash(seed + i * 2.11) * w;
    const sy = y + hash(seed + i * 3.07) * h;
    ctx.fillRect(sx, sy, 1 + hash(seed + i) * 1.6, 1 + hash(seed + i * 5.3) * 1.6);
  }
}

/** 100 x 200 mm interlocking concrete pavers laid in 90° herringbone, 12 units (1.2 m) per repeat. */
function herringboneCanvas(tones: string[], joint: string, seed: number, accent?: string) {
  const UNITS = 12;
  const PX = 576;
  const s = PX / UNITS;
  const { c, ctx } = canvas(PX, PX);
  ctx.fillStyle = joint;
  ctx.fillRect(0, 0, PX, PX);
  const g = 1.6;
  for (let y = -3; y < UNITS + 3; y++) {
    for (let x = -3; x < UNITS + 3; x++) {
      const k = (((x - y) % 4) + 4) % 4;
      let rx: number, ry: number, rw: number, rh: number;
      if (k === 0) { rx = x; ry = y; rw = 2; rh = 1; }
      else if (k === 2) { rx = x; ry = y - 1; rw = 1; rh = 2; }
      else continue;
      const mx = ((x % UNITS) + UNITS) % UNITS, my = ((y % UNITS) + UNITS) % UNITS;
      const id = mx * 31 + my * 17 + seed;
      const r = hash(id);
      let tone = tones[Math.floor(r * tones.length)];
      if (accent && hash(id * 1.9) < 0.06) tone = accent;
      const px = rx * s + g, py = ry * s + g, pw = rw * s - 2 * g, ph = rh * s - 2 * g;
      ctx.fillStyle = tone;
      ctx.fillRect(px, py, pw, ph);
      // worn arris: light top-left, dark bottom-right
      ctx.fillStyle = 'rgba(255,255,255,0.10)';
      ctx.fillRect(px, py, pw, 1.5);
      ctx.fillRect(px, py, 1.5, ph);
      ctx.fillStyle = 'rgba(0,0,0,0.16)';
      ctx.fillRect(px, py + ph - 1.5, pw, 1.5);
      ctx.fillRect(px + pw - 1.5, py, 1.5, ph);
      speckle(ctx, px, py, pw, ph, id * 7, 26, 0.18);
      if (hash(id * 3.3) < 0.12) {
        ctx.fillStyle = 'rgba(40,30,20,0.10)';
        ctx.fillRect(px, py, pw, ph);
      }
    }
  }
  // tropical grime: faint dark blotches and gum spots
  for (let i = 0; i < 40; i++) {
    const x = hash(seed + i * 9.1) * PX, y = hash(seed + i * 4.7) * PX;
    const rad = 6 + hash(seed + i) * 26;
    const gr = ctx.createRadialGradient(x, y, 0, x, y, rad);
    gr.addColorStop(0, 'rgba(30,25,20,0.10)');
    gr.addColorStop(1, 'rgba(30,25,20,0)');
    ctx.fillStyle = gr;
    ctx.fillRect(x - rad, y - rad, rad * 2, rad * 2);
  }
  for (let i = 0; i < 6; i++) {
    ctx.fillStyle = 'rgba(60,60,60,0.35)';
    ctx.beginPath();
    ctx.arc(hash(seed + i * 13.3) * PX, hash(seed + i * 17.9) * PX, 2 + hash(i) * 2, 0, Math.PI * 2);
    ctx.fill();
  }
  return c;
}

/** 600 x 300 mm flamed granite slabs in stretcher bond, 2.4 m per repeat. */
function graniteSlabCanvas() {
  const PX = 512;
  const s = PX / 2.4;
  const { c, ctx } = canvas(PX, PX);
  ctx.fillStyle = '#6f6b66';
  ctx.fillRect(0, 0, PX, PX);
  const tones = ['#a39f98', '#aaa69e', '#9c9891', '#a7a196', '#99958e'];
  for (let row = 0; row < 8; row++) {
    const off = row % 2 ? 0.3 : 0;
    for (let col = -1; col < 5; col++) {
      const x0 = (col * 0.6 + off) * s, y0 = row * 0.3 * s;
      const id = row * 13 + (((col % 4) + 4) % 4) * 7;
      ctx.fillStyle = tones[Math.floor(hash(id) * tones.length)];
      ctx.fillRect(x0 + 1.5, y0 + 1.5, 0.6 * s - 3, 0.3 * s - 3);
      speckle(ctx, x0 + 1.5, y0 + 1.5, 0.6 * s - 3, 0.3 * s - 3, id * 11, 260, 0.22);
    }
  }
  // wrap the half slab that hangs off the right edge
  ctx.drawImage(c, PX, 0, PX, PX, 0, 0, PX, PX);
  return c;
}

function kerbCanvas() {
  const { c, ctx } = canvas(256, 64);
  ctx.fillStyle = '#8e8c87';
  ctx.fillRect(0, 0, 256, 64);
  speckle(ctx, 0, 0, 256, 64, 5, 900, 0.25);
  ctx.fillStyle = 'rgba(0,0,0,0.12)';
  ctx.fillRect(0, 56, 256, 8);
  ctx.fillStyle = '#5a5853';
  ctx.fillRect(0, 0, 3, 64); // 1 m block joint
  const gr = ctx.createLinearGradient(0, 40, 0, 64);
  gr.addColorStop(0, 'rgba(40,35,30,0)');
  gr.addColorStop(1, 'rgba(40,35,30,0.25)');
  ctx.fillStyle = gr;
  ctx.fillRect(0, 40, 256, 24);
  return c;
}

function islandKerbCanvas() {
  // LTA black-and-white painted kerb used on traffic islands
  const { c, ctx } = canvas(256, 64);
  ctx.fillStyle = '#e8e6e0';
  ctx.fillRect(0, 0, 128, 64);
  ctx.fillStyle = '#2b2c30';
  ctx.fillRect(128, 0, 128, 64);
  speckle(ctx, 0, 0, 256, 64, 9, 500, 0.18);
  return c;
}

function tactileCanvas() {
  // 300 mm yellow blister tiles, 2 x 2 tiles per repeat
  const { c, ctx } = canvas(256, 256);
  ctx.fillStyle = '#7a6a1c';
  ctx.fillRect(0, 0, 256, 256);
  for (let ty = 0; ty < 2; ty++)
    for (let tx = 0; tx < 2; tx++) {
      ctx.fillStyle = hash(tx * 3 + ty * 7) < 0.5 ? '#e3b622' : '#d9ad1f';
      ctx.fillRect(tx * 128 + 2, ty * 128 + 2, 124, 124);
      for (let j = 0; j < 6; j++)
        for (let i = 0; i < 6; i++) {
          const x = tx * 128 + 14 + i * 20, y = ty * 128 + 14 + j * 20;
          const gr = ctx.createRadialGradient(x - 2, y - 2, 1, x, y, 8);
          gr.addColorStop(0, '#fbe37a');
          gr.addColorStop(0.7, '#d9a91c');
          gr.addColorStop(1, '#9c7a14');
          ctx.fillStyle = gr;
          ctx.beginPath();
          ctx.arc(x, y, 7, 0, Math.PI * 2);
          ctx.fill();
        }
    }
  speckle(ctx, 0, 0, 256, 256, 3, 500, 0.15);
  return c;
}

function grateCanvas() {
  const { c, ctx } = canvas(128, 256);
  ctx.fillStyle = '#3d3b38';
  ctx.fillRect(0, 0, 128, 256);
  ctx.fillStyle = '#0c0b0a';
  for (let y = 14; y < 246; y += 14) ctx.fillRect(14, y, 100, 7);
  ctx.strokeStyle = '#59554f';
  ctx.lineWidth = 6;
  ctx.strokeRect(3, 3, 122, 250);
  speckle(ctx, 0, 0, 128, 256, 21, 300, 0.25);
  return c;
}

function treeGrateCanvas() {
  const { c, ctx } = canvas(256, 256);
  ctx.fillStyle = '#2c2a27';
  ctx.fillRect(0, 0, 256, 256);
  ctx.strokeStyle = '#47433d';
  ctx.lineWidth = 7;
  for (let r = 30; r < 128; r += 16) {
    ctx.beginPath();
    ctx.arc(128, 128, r, 0, Math.PI * 2);
    ctx.stroke();
  }
  for (let a = 0; a < 16; a++) {
    ctx.save();
    ctx.translate(128, 128);
    ctx.rotate((a / 16) * Math.PI * 2);
    ctx.fillRect(-3, 26, 6, 102);
    ctx.restore();
  }
  // granite surround
  ctx.lineWidth = 18;
  ctx.strokeStyle = '#9d9a94';
  ctx.strokeRect(9, 9, 238, 238);
  ctx.fillStyle = '#3b2a1c';
  ctx.beginPath();
  ctx.arc(128, 128, 30, 0, Math.PI * 2);
  ctx.fill();
  return c;
}

function belishaPoleCanvas() {
  const { c, ctx } = canvas(16, 128);
  for (let i = 0; i < 8; i++) {
    ctx.fillStyle = i % 2 ? '#f4f4f0' : '#141414';
    ctx.fillRect(0, i * 16, 16, 16);
  }
  return c;
}

// ---------------------------------------------------------------------------------------------

export interface StreetGround {
  mesh: THREE.Mesh;
  setMask: (tex: THREE.Texture) => void;
  /** lay a granite-slab forecourt: centre, half sizes along its local x/z, rotation (rad, same sense as object.rotation.y) */
  setPlaza: (i: number, cx: number, cz: number, hx: number, hz: number, rotY: number) => void;
}

/** The paved ground everywhere off the carriageway. Call before the road data loads. */
export function createStreetGround(scene: THREE.Scene): StreetGround {
  const side = repTex(
    herringboneCanvas(['#968f86', '#9f978c', '#8c857c', '#a39a8e', '#92897d', '#9a938a'], '#5c5650', 11, '#8d7262')
  );
  const ped = repTex(
    // muted brown-red clay pavers as on Pagoda / Trengganu St (Street View)
    herringboneCanvas(['#80594a', '#755043', '#8a6454', '#6d4b3e', '#8f6a5a', '#7c5a4b'], '#4a382f', 23)
  );
  const plaza = repTex(graniteSlabCanvas());
  // placeholder mask: everything is footpath until the roads load
  const blank = new THREE.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1);
  blank.needsUpdate = true;

  const uniforms = {
    uMask: { value: blank as THREE.Texture },
    uMB: { value: new THREE.Vector3(MASK_MIN, MASK_MIN, MASK_SIZE) },
    uSide: { value: side },
    uPed: { value: ped },
    uPlaza: { value: plaza },
    // up to 4 oriented forecourt rectangles laid in granite slabs: (cx, cz, halfX, halfZ) + angle
    uPlazaRect: { value: [0, 1, 2, 3].map(() => new THREE.Vector4(0, 0, 0, 0)) },
    uPlazaAng: { value: [0, 0, 0, 0] },
  };
  const mat = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.86, metalness: 0 });
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, uniforms);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vPaveW;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvPaveW = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    sh.fragmentShader = sh.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
varying vec3 vPaveW;
uniform sampler2D uMask; uniform vec3 uMB;
uniform sampler2D uSide; uniform sampler2D uPed; uniform sampler2D uPlaza;
uniform vec4 uPlazaRect[4]; uniform float uPlazaAng[4];
vec3 paveBump(vec3 surf_pos, vec3 surf_norm, vec2 dHdxy, float fd) {
  vec3 vSigmaX = normalize(dFdx(surf_pos));
  vec3 vSigmaY = normalize(dFdy(surf_pos));
  vec3 R1 = cross(vSigmaY, surf_norm);
  vec3 R2 = cross(surf_norm, vSigmaX);
  float fDet = dot(vSigmaX, R1) * fd;
  vec3 vGrad = sign(fDet) * (dHdxy.x * R1 + dHdxy.y * R2);
  return normalize(abs(fDet) * surf_norm - vGrad);
}`
      )
      .replace(
        '#include <map_fragment>',
        `vec2 pw = vPaveW.xz;
vec2 muv = (pw - uMB.xy) / uMB.z;
vec4 mk = texture2D(uMask, muv);
if (mk.r > 0.5) discard;
float dd = (1.0 - mk.g) * ${RAMP.toFixed(1)};
vec3 cSide = texture2D(uSide, pw / 1.2).rgb;
vec2 pr = vec2(pw.x + pw.y, pw.y - pw.x) * 0.70710678;
vec3 cPed = texture2D(uPed, pr / 1.2).rgb;
vec3 cPlaza = texture2D(uPlaza, pw / 2.4).rgb;
// precast concrete drain covers just behind the kerb, 1 m joints running along the kerb line
float e = 1.2 / uMB.z;
vec2 gr = vec2(texture2D(uMask, muv + vec2(e, 0.0)).g - texture2D(uMask, muv - vec2(e, 0.0)).g,
               texture2D(uMask, muv + vec2(0.0, e)).g - texture2D(uMask, muv - vec2(0.0, e)).g);
vec2 tg = length(gr) > 1e-4 ? normalize(vec2(-gr.y, gr.x)) : vec2(1.0, 0.0);
float along = dot(pw, tg);
float jn = abs(fract(along) - 0.5);
float joint = 1.0 - smoothstep(0.475, 0.49, jn);
vec3 cDrain = mix(vec3(0.33, 0.32, 0.30), vec3(0.62, 0.60, 0.57) * (0.86 + 0.28 * cPlaza.r), joint);
float inPlaza = 0.0;
float plazaEdge = 0.0;
for (int i = 0; i < 4; i++) {
  vec4 R = uPlazaRect[i];
  if (R.z <= 0.0) continue;
  float ca = cos(uPlazaAng[i]), sa = sin(uPlazaAng[i]);
  vec2 q = pw - R.xy;
  vec2 l = vec2(q.x * ca - q.y * sa, q.x * sa + q.y * ca);
  vec2 ex = R.zw - abs(l);
  if (ex.x > 0.0 && ex.y > 0.0) { inPlaza = 1.0; plazaEdge = max(plazaEdge, 1.0 - step(0.25, min(ex.x, ex.y))); }
}
vec3 pc;
float onRamp = step(0.001, mk.g);
if (mk.b > 0.5) pc = cPed;
else if (onRamp > 0.5 && dd < 0.8) pc = cDrain;
else if (inPlaza > 0.5) pc = plazaEdge > 0.5 ? vec3(0.36, 0.35, 0.33) * (0.85 + 0.3 * cPlaza.g) : cPlaza;
else pc = cSide;
// Kreta Ayer Square: one uniform field of clay pavers (the pedestrian-way strokes left wavy
// red/grey seams across the plaza)
if (!(onRamp > 0.5 && dd < 0.8) && inPlaza < 0.5 && pw.x > 45.0 && pw.x < 125.0 && pw.y > 45.0 && pw.y < 125.0) pc = cPed;
// Telok Ayer St by Thian Hock Keng: plain grey granite-concrete slabs, not brick (Street View)
if (mk.b < 0.5 && !(onRamp > 0.5 && dd < 0.8) && inPlaza < 0.5 && pw.x > -385.0 && pw.x < -285.0 && pw.y > -60.0 && pw.y < 60.0)
  pc = vec3(0.30, 0.297, 0.285) * (0.8 + 0.3 * texture2D(uPlaza, pw / 1.2).g);
float paveH = dot(pc, vec3(0.3, 0.55, 0.15));
diffuseColor.rgb *= pc;`
      )
      .replace(
        '#include <normal_fragment_maps>',
        `#include <normal_fragment_maps>
normal = paveBump(-vViewPosition, normal, vec2(dFdx(paveH), dFdy(paveH)) * 1.1, faceDirection);`
      );
  };
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(MASK_SIZE, MASK_SIZE), mat);
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.set(MASK_MIN + MASK_SIZE / 2, PAVE_Y, MASK_MIN + MASK_SIZE / 2);
  mesh.receiveShadow = true;
  scene.add(mesh);
  return {
    mesh,
    setMask: (tex) => {
      uniforms.uMask.value = tex;
    },
    setPlaza: (i, cx, cz, hx, hz, rotY) => {
      uniforms.uPlazaRect.value[i].set(cx, cz, hx, hz);
      uniforms.uPlazaAng.value[i] = rotY;
    },
  };
}

// ---------------------------------------------------------------------------------------------

/** Flat-quad accumulator for road paint, studs and pads (all horizontal). */
class FlatBucket {
  pos: number[] = [];
  uv: number[] = [];
  /** quad centred at (x,z), length `len` along (dx,dz), width `wid` across */
  quad(x: number, z: number, dx: number, dz: number, len: number, wid: number, y: number, uvLen = 1, uvWid = 1) {
    const l = Math.hypot(dx, dz) || 1;
    const ax = dx / l, az = dz / l;
    const nx = -az, nz = ax;
    const hl = len / 2, hw = wid / 2;
    const p = [
      [x - ax * hl - nx * hw, z - az * hl - nz * hw, 0, 0],
      [x + ax * hl - nx * hw, z + az * hl - nz * hw, uvLen, 0],
      [x + ax * hl + nx * hw, z + az * hl + nz * hw, uvLen, uvWid],
      [x - ax * hl + nx * hw, z - az * hl + nz * hw, 0, uvWid],
    ];
    // make it face up regardless of the input orientation
    const cy = (p[1][1] - p[0][1]) * (p[2][0] - p[0][0]) - (p[1][0] - p[0][0]) * (p[2][1] - p[0][1]);
    const order = cy > 0 ? [0, 1, 2, 0, 2, 3] : [0, 2, 1, 0, 3, 2];
    for (const i of order) {
      this.pos.push(p[i][0], y, p[i][1]);
      this.uv.push(p[i][2], p[i][3]);
    }
  }
  seg(x0: number, z0: number, x1: number, z1: number, wid: number, y: number) {
    this.quad((x0 + x1) / 2, (z0 + z1) / 2, x1 - x0, z1 - z0, Math.hypot(x1 - x0, z1 - z0), wid, y);
  }
  build() {
    if (!this.pos.length) return null;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    const n = new Float32Array(this.pos.length);
    for (let i = 1; i < n.length; i += 3) n[i] = 1;
    g.setAttribute('normal', new THREE.BufferAttribute(n, 3));
    return g;
  }
}

function densify(pts: [number, number][], step: number): [number, number][] {
  const out: [number, number][] = [pts[0]];
  for (let i = 1; i < pts.length; i++) {
    const [x0, z0] = pts[i - 1];
    const [x1, z1] = pts[i];
    const n = Math.max(1, Math.ceil(Math.hypot(x1 - x0, z1 - z0) / step));
    for (let k = 1; k <= n; k++) out.push([x0 + ((x1 - x0) * k) / n, z0 + ((z1 - z0) * k) / n]);
  }
  // drop duplicates
  return out.filter((p, i) => i === 0 || Math.hypot(p[0] - out[i - 1][0], p[1] - out[i - 1][1]) > 0.02);
}

/** per-vertex unit normals (left of travel), mitred */
function vertexNormals(pts: [number, number][]): [number, number][] {
  return pts.map((_, i) => {
    const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)];
    const dx = b[0] - a[0], dz = b[1] - a[1];
    const l = Math.hypot(dx, dz) || 1;
    return [-dz / l, dx / l];
  });
}

export interface StreetscapeResult {
  onCarriageway: (x: number, z: number) => boolean;
  /** nearest point on a named road: position + unit direction */
  roadPoint: (name: string, hx: number, hz: number) => { x: number; z: number; dx: number; dz: number; w: number } | null;
  treeGrate: (x: number, z: number, size?: number) => void;
}

export function buildStreetscape(
  scene: THREE.Scene,
  roads: RoadLike[],
  ground: StreetGround,
  textures: { asphaltDiff: THREE.Texture; asphaltNor: THREE.Texture; asphaltRough: THREE.Texture },
  isInsideBuilding: (x: number, z: number) => boolean,
  /** bus stop positions: bins and hydrants keep out of the bus bays */
  busStops: [number, number][] = []
): StreetscapeResult {
  const ppm = MASK_N / MASK_SIZE;
  const toPx = (v: number) => (v - MASK_MIN) * ppm;
  // Kerbside parking (Street View, Telok Ayer St / Amoy St / Club St): the OSM centreline only
  // covers the running lane, so the angled parking bays in front of the shophouses came out as a
  // wide paved plaza. Where a side has more than a normal footpath's worth of room before the
  // building line, add a parking strip of asphalt with bay markings, leaving a 2.6 m footpath.
  // OSM tags these one-way secondaries at 10.4 m; on Street View each is a two-lane carriageway of
  // about 7.4 m, and the full width turned the Neil Rd / Tanjong Pagar Rd fork round Jinrikisha
  // Station into an asphalt field.
  const REAL_WIDTH: Record<string, number> = { 'Neil Road': 7.4, 'Tanjong Pagar Road': 7.4 };
  roads = roads.map((r) => (r.n && REAL_WIDTH[r.n] && r.w > REAL_WIDTH[r.n] ? { ...r, w: REAL_WIDTH[r.n] } : r));
  const PARKING_STREETS = new Set(['Telok Ayer Street', 'Amoy Street', 'Club Street', 'Gemmill Lane', 'Ann Siang Road', 'Keong Saik Road', 'Boon Tat Street']);
  const bayStrips: { p: [number, number][]; w: number; side: number; inRoad?: boolean }[] = [];
  for (const r of roads) {
    if (!r.n || !PARKING_STREETS.has(r.n) || r.k === 'pedestrian' || r.p.length < 2) continue;
    for (let i = 0; i < r.p.length - 1; i++) {
      const [ax, az] = r.p[i], [bx, bz] = r.p[i + 1];
      const L = Math.hypot(bx - ax, bz - az);
      if (L < 6) continue;
      const tx = (bx - ax) / L, tz = (bz - az) / L;
      for (const side of [-1, 1]) {
        const nx = -tz * side, nz = tx * side;
        // clearance to the building line, sampled at three points along the segment
        let clear = 99;
        for (const f of [0.25, 0.5, 0.75]) {
          const mx = ax + (bx - ax) * f, mz = az + (bz - az) * f;
          let d = r.w / 2;
          while (d < 16 && !isInsideBuilding(mx + nx * d, mz + nz * d)) d += 0.25;
          clear = Math.min(clear, d);
        }
        const extra = Math.min(5.2, clear - r.w / 2 - 1.9 - 1.8); // footpath + five-foot way
        const inset = Math.min(2.5, L * 0.15);
        if (extra < 2.2 && (r.w >= 8.5 || ((r as { ow?: number }).ow && r.w >= 6.8)) && side === 1 && clear < 16) {
          // no room beside the road (Ann Siang Rd): the outer 2.2 m of the wide carriageway is
          // marked out for parallel parking instead
          const o2 = r.w / 2 - 1.15;
          bayStrips.push({
            p: [
              [ax + tx * inset + nx * o2, az + tz * inset + nz * o2],
              [bx - tx * inset + nx * o2, bz - tz * inset + nz * o2],
            ],
            w: 2.2,
            side,
            inRoad: true,
          });
          continue;
        }
        if (extra < 2.2 || clear >= 16) continue;
        const off = r.w / 2 + extra / 2 - 0.05;
        bayStrips.push({
          p: [
            [ax + tx * inset + nx * off, az + tz * inset + nz * off],
            [bx - tx * inset + nx * off, bz - tz * inset + nz * off],
          ],
          w: extra + 0.1,
          side,
        });
      }
    }
  }
  roads = [...roads, ...bayStrips.filter((b) => !b.inRoad).map((b) => ({ p: b.p, w: b.w, k: 'service', n: 'parking bays' }) as RoadLike)];
  const carRoads = roads.filter((r) => r.k !== 'pedestrian' && r.p.length >= 2);
  const pedRoads = roads.filter((r) => r.k === 'pedestrian' && r.p.length >= 2);

  // ---- 1. Mask: R = carriageway, G = distance-from-kerb ramp, B = pedestrian street ----
  const { c: mc, ctx } = canvas(MASK_N, MASK_N);
  ctx.fillStyle = '#000';
  ctx.fillRect(0, 0, MASK_N, MASK_N);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.globalCompositeOperation = 'lighten';
  const stroke = (r: RoadLike, width: number, style: string) => {
    ctx.strokeStyle = style;
    ctx.lineWidth = Math.max(1, width * ppm);
    ctx.beginPath();
    ctx.moveTo(toPx(r.p[0][0]), toPx(r.p[0][1]));
    for (let i = 1; i < r.p.length; i++) ctx.lineTo(toPx(r.p[i][0]), toPx(r.p[i][1]));
    ctx.stroke();
  };
  for (const r of pedRoads) stroke(r, r.w + 3.0, 'rgb(0,0,255)');
  const STEPS = 20;
  for (const r of carRoads) {
    for (let k = 0; k <= STEPS; k++) {
      const d = RAMP * (1 - k / STEPS);
      stroke(r, r.w + 0.2 + 2 * d, `rgb(0,${Math.round((255 * k) / STEPS)},0)`);
    }
  }
  for (const r of carRoads) stroke(r, r.w + 0.2, 'rgb(255,255,255)');
  const img = ctx.getImageData(0, 0, MASK_N, MASK_N).data;
  const carr = new Uint8Array(MASK_N * MASK_N);
  for (let i = 0; i < carr.length; i++) carr[i] = img[i * 4];
  const maskTex = new THREE.CanvasTexture(mc);
  maskTex.flipY = false;
  maskTex.generateMipmaps = false;
  maskTex.minFilter = THREE.LinearFilter;
  maskTex.magFilter = THREE.LinearFilter;
  maskTex.wrapS = maskTex.wrapT = THREE.ClampToEdgeWrapping;
  maskTex.needsUpdate = true;
  ground.setMask(maskTex);

  const onCarriageway = (x: number, z: number) => {
    const px = toPx(x), py = toPx(z);
    if (px < 1 || py < 1 || px >= MASK_N - 1 || py >= MASK_N - 1) return false;
    // bilinear, same threshold as the shader
    const x0 = Math.floor(px - 0.5), y0 = Math.floor(py - 0.5);
    const fx = px - 0.5 - x0, fy = py - 0.5 - y0;
    const at = (xx: number, yy: number) => carr[yy * MASK_N + xx];
    const v =
      at(x0, y0) * (1 - fx) * (1 - fy) + at(x0 + 1, y0) * fx * (1 - fy) + at(x0, y0 + 1) * (1 - fx) * fy + at(x0 + 1, y0 + 1) * fx * fy;
    return v > 127;
  };

  // ---- 2. Asphalt: wide world-UV ribbons sitting below the footpath plane ----
  {
    const pos: number[] = [];
    // wear.x = distance across the carriageway from its left edge (m), wear.y = 1 on ribbons
    const wear: number[] = [];
    let wx = 0, wy = 0;
    const add = (x: number, z: number) => {
      pos.push(x, ROAD_Y, z);
      wear.push(wx, wy);
    };
    for (const r of carRoads) {
      const pts = r.p;
      const hw = r.w / 2 + 1.6;
      const L = -1.6, Rr = r.w + 1.6;
      for (let i = 0; i < pts.length - 1; i++) {
        const [x1, z1] = pts[i];
        const [x2, z2] = pts[i + 1];
        const l = Math.hypot(x2 - x1, z2 - z1);
        if (l < 0.05) continue;
        const nx = -(z2 - z1) / l, nz = (x2 - x1) / l;
        const a = [x1 - nx * hw, z1 - nz * hw], b = [x1 + nx * hw, z1 + nz * hw];
        const c2 = [x2 - nx * hw, z2 - nz * hw], d = [x2 + nx * hw, z2 + nz * hw];
        wy = 1;
        wx = L; add(a[0], a[1]); wx = Rr; add(b[0], b[1]); wx = L; add(c2[0], c2[1]);
        wx = Rr; add(b[0], b[1]); add(d[0], d[1]); wx = L; add(c2[0], c2[1]);
        wy = 0;
        wx = 0;
      }
      for (const [cx, cz] of pts) {
        const S = 14;
        for (let s = 0; s < S; s++) {
          const a0 = (s / S) * Math.PI * 2, a1 = ((s + 1) / S) * Math.PI * 2;
          add(cx, cz);
          add(cx + Math.cos(a1) * hw, cz + Math.sin(a1) * hw);
          add(cx + Math.cos(a0) * hw, cz + Math.sin(a0) * hw);
        }
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('wear', new THREE.Float32BufferAttribute(wear, 2));
    const uv = new Float32Array((pos.length / 3) * 2);
    const nor = new Float32Array(pos.length);
    for (let i = 0; i < pos.length / 3; i++) {
      uv[i * 2] = pos[i * 3] / 6.0;
      uv[i * 2 + 1] = pos[i * 3 + 2] / 6.0;
      nor[i * 3 + 1] = 1;
    }
    g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    g.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
    const m = new THREE.Mesh(
      g,
      new THREE.MeshStandardMaterial({
        map: textures.asphaltDiff,
        normalMap: textures.asphaltNor,
        normalScale: new THREE.Vector2(0.45, 0.45),
        roughnessMap: textures.asphaltRough,
        // texture averages sRGB #707070 (≈0.16 linear albedo): darker than the footpaths
        color: '#ffffff',
        roughness: 0.84,
        metalness: 0.02,
      })
    );
    // tyre-wear: two darker, slightly polished wheel tracks per 3.3 m lane
    (m.material as THREE.MeshStandardMaterial).onBeforeCompile = (sh) => {
      sh.vertexShader = sh.vertexShader
        .replace('#include <common>', '#include <common>\nattribute vec2 wear;\nvarying vec2 vWear;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvWear = wear;');
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', '#include <common>\nvarying vec2 vWear;\nfloat zbTrack;')
        .replace(
          '#include <map_fragment>',
          `#include <map_fragment>
  {
    float f = fract(vWear.x / 3.3);
    float t = exp(-pow((f - 0.24) / 0.075, 2.0)) + exp(-pow((f - 0.76) / 0.075, 2.0));
    zbTrack = t * step(0.5, vWear.y) * step(0.0, vWear.x);
    diffuseColor.rgb *= 1.0 - 0.17 * zbTrack;
  }`
        )
        .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n  roughnessFactor *= 1.0 - 0.18 * zbTrack;');
    };
    (m.material as THREE.MeshStandardMaterial).customProgramCacheKey = () => 'zbAsphaltWear';
    m.receiveShadow = true;
    scene.add(m);
  }

  // ---- 3. Granite kerbs (top + chamfer + road face), dropped where another carriageway lies behind ----
  const kerbW = 0.3;
  const kerbB: { pos: number[]; nor: number[]; uv: number[] } = { pos: [], nor: [], uv: [] };
  // main roads: LTA black-and-white painted kerb (Street View on South Bridge / Neil / New Bridge Rd)
  const kerbBW: { pos: number[]; nor: number[]; uv: number[] } = { pos: [], nor: [], uv: [] };
  const pushQuad = (
    B: { pos: number[]; nor: number[]; uv: number[] },
    a: number[], b: number[], c: number[], d: number[], n: number[], u0: number, u1: number, v0: number, v1: number
  ) => {
    // a,b bottom (u0,u1) ; d,c top. Emit both triangles with winding matching n.
    const e1 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
    const e2 = [d[0] - a[0], d[1] - a[1], d[2] - a[2]];
    const cr = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]];
    const ok = cr[0] * n[0] + cr[1] * n[1] + cr[2] * n[2] >= 0;
    const P = ok ? [a, b, c, a, c, d] : [a, c, b, a, d, c];
    const U = ok
      ? [[u0, v0], [u1, v0], [u1, v1], [u0, v0], [u1, v1], [u0, v1]]
      : [[u0, v0], [u1, v1], [u1, v0], [u0, v0], [u0, v1], [u1, v1]];
    for (let i = 0; i < 6; i++) {
      B.pos.push(P[i][0], P[i][1], P[i][2]);
      B.nor.push(n[0], n[1], n[2]);
      B.uv.push(U[i][0], U[i][1]);
    }
  };
  const kerbRuns: { x: number; z: number; nx: number; nz: number; dx: number; dz: number; major: boolean; w: number }[] = [];
  for (const r of carRoads) {
    const pts = densify(r.p, 1.0);
    if (pts.length < 2) continue;
    const ns = vertexNormals(pts);
    const major = r.k === 'primary' || r.k === 'secondary';
    let cum = 0;
    for (let i = 0; i < pts.length - 1; i++) {
      const seg = Math.hypot(pts[i + 1][0] - pts[i][0], pts[i + 1][1] - pts[i][1]);
      for (const s of [-1, 1]) {
        const off = (j: number, o: number) => [pts[j][0] + ns[j][0] * s * o, pts[j][1] + ns[j][1] * s * o];
        const mx = (pts[i][0] + pts[i + 1][0]) / 2, mz = (pts[i][1] + pts[i + 1][1]) / 2;
        const mnx = (ns[i][0] + ns[i + 1][0]) / 2 * s, mnz = (ns[i][1] + ns[i + 1][1]) / 2 * s;
        const hw = r.w / 2;
        if (onCarriageway(mx + mnx * (hw + 0.55), mz + mnz * (hw + 0.55))) continue;
        if (onCarriageway(mx + mnx * (hw + 0.15), mz + mnz * (hw + 0.15))) {
          // the kerb itself sits on someone else's carriageway (junction mouth)
          if (onCarriageway(mx + mnx * (hw + 0.3), mz + mnz * (hw + 0.3))) continue;
        }
        const i0 = off(i, hw), i1 = off(i + 1, hw);
        const c0 = off(i, hw + 0.03), c1 = off(i + 1, hw + 0.03);
        const o0 = off(i, hw + kerbW), o1 = off(i + 1, hw + kerbW);
        const u0 = cum, u1 = cum + seg;
        const faceN = [-mnx, 0, -mnz];
        const kB = major ? kerbBW : kerbB;
        const lo = ROAD_Y - 0.02, hi = KERB_TOP - 0.03;
        pushQuad(kB, [i0[0], lo, i0[1]], [i1[0], lo, i1[1]], [i1[0], hi, i1[1]], [i0[0], hi, i0[1]], faceN, u0, u1, 0.0, 0.45);
        const chN = [-mnx * 0.7, 0.7, -mnz * 0.7];
        pushQuad(kB, [i0[0], hi, i0[1]], [i1[0], hi, i1[1]], [c1[0], KERB_TOP, c1[1]], [c0[0], KERB_TOP, c0[1]], chN, u0, u1, 0.45, 0.55);
        pushQuad(kB, [c0[0], KERB_TOP, c0[1]], [c1[0], KERB_TOP, c1[1]], [o1[0], KERB_TOP, o1[1]], [o0[0], KERB_TOP, o0[1]], [0, 1, 0], u0, u1, 0.55, 1.0);
        // back face down to the footpath (1.5 cm lip)
        pushQuad(kB, [o0[0], PAVE_Y - 0.01, o0[1]], [o1[0], PAVE_Y - 0.01, o1[1]], [o1[0], KERB_TOP, o1[1]], [o0[0], KERB_TOP, o0[1]], [mnx, 0, mnz], u0, u1, 0.95, 1.0);
        if (i % 9 === 4) kerbRuns.push({ x: mx, z: mz, nx: mnx, nz: mnz, dx: pts[i + 1][0] - pts[i][0], dz: pts[i + 1][1] - pts[i][1], major, w: r.w });
      }
      cum += seg;
    }
  }
  const kerbTex = repTex(kerbCanvas());
  const kerbGeo = new THREE.BufferGeometry();
  kerbGeo.setAttribute('position', new THREE.Float32BufferAttribute(kerbB.pos, 3));
  kerbGeo.setAttribute('normal', new THREE.Float32BufferAttribute(kerbB.nor, 3));
  kerbGeo.setAttribute('uv', new THREE.Float32BufferAttribute(kerbB.uv, 2));
  const kerbMat = new THREE.MeshStandardMaterial({ map: kerbTex, roughness: 0.82 });
  const kerbMesh = new THREE.Mesh(kerbGeo, kerbMat);
  kerbMesh.receiveShadow = true;
  kerbMesh.castShadow = true;
  scene.add(kerbMesh);
  if (kerbBW.pos.length) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(kerbBW.pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(kerbBW.nor, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(kerbBW.uv, 2));
    const t = repTex(islandKerbCanvas());
    t.repeat.set(0.5, 1); // 1 m painted blocks
    const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ map: t, roughness: 0.8 }));
    m.receiveShadow = m.castShadow = true;
    m.name = 'kerbBlackWhite';
    scene.add(m);
  }

  // ---- 4. Steel drain gratings in the drain-cover strip along every major road ----
  const grateB = new FlatBucket();
  for (const k of kerbRuns) {
    if (!k.major) continue;
    const off = k.w / 2 + 0.3 + 0.25;
    const gx = k.x + k.nx * off, gz = k.z + k.nz * off;
    if (isInsideBuilding(gx, gz) || onCarriageway(gx, gz)) continue;
    grateB.quad(gx, gz, k.dx, k.dz, 0.9, 0.42, PAVE_Y + 0.004);
  }
  const gg = grateB.build();
  if (gg) {
    const gm = new THREE.Mesh(gg, new THREE.MeshStandardMaterial({ map: repTex(grateCanvas()), metalness: 0.5, roughness: 0.6, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));
    gm.receiveShadow = true;
    scene.add(gm);
  }

  // ---- 5. Road paint from the real centrelines ----
  const white = new FlatBucket();
  const yellow = new FlatBucket();
  const PY = ROAD_Y + 0.008;
  const roadIndexOf = new Map<RoadLike, number>();
  carRoads.forEach((r, i) => roadIndexOf.set(r, i));
  // is (x,z) inside the carriageway of a higher-priority road than `self`?
  const coveredByOther = (self: RoadLike, x: number, z: number, margin: number) => {
    const si = roadIndexOf.get(self)!;
    for (let ri = 0; ri < carRoads.length; ri++) {
      const r = carRoads[ri];
      if (r === self) continue;
      const pri = (q: RoadLike) => (q.k === 'primary' ? 3 : q.k === 'secondary' ? 2 : q.k === 'residential' ? 1 : 0);
      if (pri(r) < pri(self) || (pri(r) === pri(self) && ri > si)) continue;
      const hw = r.w / 2 + margin;
      for (let i = 0; i < r.p.length - 1; i++) {
        const [ax, az] = r.p[i];
        const [bx, bz] = r.p[i + 1];
        if (Math.max(ax, bx) + hw < x || Math.min(ax, bx) - hw > x || Math.max(az, bz) + hw < z || Math.min(az, bz) - hw > z) continue;
        const dx = bx - ax, dz = bz - az;
        const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1)));
        if (Math.hypot(ax + dx * t - x, az + dz * t - z) < hw) return true;
      }
    }
    return false;
  };
  for (const r of carRoads) {
    if (r.k === 'service') continue;
    const pts = densify(r.p, 0.5);
    const ns = vertexNormals(pts);
    const major = r.k === 'primary' || r.k === 'secondary';
    const lanes = major ? Math.max(2, Math.round(r.w / 3.5)) : 2;
    const oneWay = r.ow === 1;
    let cum = 0;
    for (let i = 0; i < pts.length - 1; i++) {
      const [x0, z0] = pts[i];
      const [x1, z1] = pts[i + 1];
      const seg = Math.hypot(x1 - x0, z1 - z0);
      const [nx, nz] = ns[i];
      const mx = (x0 + x1) / 2, mz = (z0 + z1) / 2;
      // edge lines: double yellow (no parking) 0.3 m off each kerb, only where the kerb is real
      for (const s of [-1, 1]) {
        const eo = r.w / 2 - 0.3;
        const ex = mx + nx * s * eo, ez = mz + nz * s * eo;
        if (onCarriageway(mx + nx * s * (r.w / 2 + 0.55), mz + nz * s * (r.w / 2 + 0.55))) continue;
        if (coveredByOther(r, ex, ez, -0.4)) continue;
        for (const extra of major ? [0, 0.2] : [0]) {
          const o = eo - extra;
          yellow.seg(x0 + nx * s * o, z0 + nz * s * o, x1 + nx * s * o, z1 + nz * s * o, 0.1, PY);
        }
      }
      // lane lines: 2 m dash / 4 m gap (urban), only where this road owns the carriageway
      const phase = cum % 6;
      if (phase < 2 && r.w >= 7) {
        for (let L = 1; L < lanes; L++) {
          const o = -r.w / 2 + (r.w * L) / lanes;
          const lx = mx + nx * o, lz = mz + nz * o;
          if (coveredByOther(r, lx, lz, -0.5)) continue;
          if (!oneWay && L === lanes / 2) continue; // centre line drawn below
          white.seg(x0 + nx * o, z0 + nz * o, x1 + nx * o, z1 + nz * o, 0.12, PY);
        }
      }
      if (!oneWay && r.w >= 7) {
        // two-way: single white centre line, dashed
        if (cum % 4 < 2.5 && !coveredByOther(r, mx, mz, -0.5)) white.seg(x0, z0, x1, z1, 0.12, PY);
      }
      cum += seg;
    }
    // direction arrows on one-way major roads every ~45 m
    if (major && oneWay) {
      let acc = 0;
      for (let i = 0; i < pts.length - 1; i++) {
        const seg = Math.hypot(pts[i + 1][0] - pts[i][0], pts[i + 1][1] - pts[i][1]);
        acc += seg;
        if (acc < 45) continue;
        acc = 0;
        const [x0, z0] = pts[i];
        const dx = pts[i + 1][0] - x0, dz = pts[i + 1][1] - z0;
        const l = Math.hypot(dx, dz) || 1;
        const ax = dx / l, az = dz / l;
        const [nx, nz] = ns[i];
        for (let L = 0; L < lanes; L++) {
          const o = -r.w / 2 + (r.w * (L + 0.5)) / lanes;
          const cx = x0 + nx * o, cz = z0 + nz * o;
          if (coveredByOther(r, cx, cz, -0.5) || !onCarriageway(cx, cz)) continue;
          white.quad(cx - ax * 0.6, cz - az * 0.6, ax, az, 2.4, 0.18, PY);
          // arrow head as two angled bars
          for (const sd of [-1, 1]) {
            const hx = cx + ax * 0.95 + nx * sd * 0.22, hz = cz + az * 0.95 + nz * sd * 0.22;
            white.quad(hx, hz, ax - nx * sd * 0.9, az - nz * sd * 0.9, 0.75, 0.16, PY);
          }
        }
      }
    }
  }

  // ---- 6. Crossings ----
  const tactB = new FlatBucket();
  const roadPoint = (name: string, hx: number, hz: number) => {
    let best: { x: number; z: number; dx: number; dz: number; w: number } | null = null;
    let bd = Infinity;
    for (const r of carRoads) {
      if (r.n !== name) continue;
      for (let i = 0; i < r.p.length - 1; i++) {
        const [ax, az] = r.p[i];
        const [bx, bz] = r.p[i + 1];
        const dx = bx - ax, dz = bz - az;
        const t = Math.max(0, Math.min(1, ((hx - ax) * dx + (hz - az) * dz) / (dx * dx + dz * dz || 1)));
        const px = ax + dx * t, pz = az + dz * t;
        const d = Math.hypot(px - hx, pz - hz);
        if (d < bd) {
          bd = d;
          const l = Math.hypot(dx, dz) || 1;
          best = { x: px, z: pz, dx: dx / l, dz: dz / l, w: r.w };
        }
      }
    }
    return best;
  };
  const galv = new THREE.MeshStandardMaterial({ color: '#8f969c', metalness: 0.6, roughness: 0.4 });
  const black = new THREE.MeshStandardMaterial({ color: '#1b1c1e', roughness: 0.5 });
  const redLamp = new THREE.MeshStandardMaterial({ color: '#ff3b2f', emissive: '#ff2a1a', emissiveIntensity: 1.4 });
  const greenLamp = new THREE.MeshStandardMaterial({ color: '#30e07a', emissive: '#18c060', emissiveIntensity: 1.3 });
  const dimLamp = new THREE.MeshStandardMaterial({ color: '#3a3a3a', roughness: 0.4 });
  const amberGlobe = new THREE.MeshStandardMaterial({ color: '#ffb02e', emissive: '#ff9a1a', emissiveIntensity: 1.2, roughness: 0.3 });
  const belishaTex = repTex(belishaPoleCanvas());
  const belishaMat = new THREE.MeshStandardMaterial({ map: belishaTex, roughness: 0.5 });
  const pushBoxMat = new THREE.MeshStandardMaterial({ color: '#d9b51c', roughness: 0.5 });

  // angled parking bay lines (white, ~2.5 m apart, raked 60 degrees) along each parking strip
  const bays: ParkingBay[] = [];
  for (const b of bayStrips) {
    const [[ax, az], [bx, bz]] = b.p;
    const L = Math.hypot(bx - ax, bz - az);
    const tx = (bx - ax) / L, tz = (bz - az) / L;
    const nx = -tz * b.side, nz = tx * b.side;
    const hw = b.w / 2 - 0.15;
    if (b.w < 4.0) {
      // too shallow for angled bays: parallel lots, 5.4 m long, end ticks and the outer line
      for (let d = 0.3; d < L - 0.2; d += 5.4) {
        const cx = ax + tx * d, cz = az + tz * d;
        white.seg(cx - nx * hw, cz - nz * hw, cx + nx * hw, cz + nz * hw, 0.1, PY);
        if (d + 5.4 < L - 0.2) bays.push({ x: cx + tx * 2.7 - nx * 0.05, z: cz + tz * 2.7 - nz * 0.05, yaw: Math.atan2(tx, tz) });
      }
      white.seg(ax - nx * hw, az - nz * hw, bx - nx * hw, bz - nz * hw, 0.1, PY);
      continue;
    }
    for (let d = 0.5; d < L - 0.4; d += 2.5) {
      const cx = ax + tx * d, cz = az + tz * d;
      const s0x = cx - nx * hw, s0z = cz - nz * hw;
      const s1x = cx + nx * hw + tx * hw * 0.55, s1z = cz + nz * hw + tz * hw * 0.55;
      white.seg(s0x, s0z, s1x, s1z, 0.1, PY);
    }
    // the bay end line along the running lane
    white.seg(ax - nx * hw, az - nz * hw, bx - nx * hw, bz - nz * hw, 0.1, PY);
    // parked cars nose-in between the raked lines (only where the strip is deep enough)
    if (b.w >= 4.0) {
      const rx = nx * 2 * hw + tx * hw * 0.55, rz = nz * 2 * hw + tz * hw * 0.55;
      const yaw = Math.atan2(rx, rz);
      for (let d = 0.5 + 1.25; d < L - 1.6; d += 2.5) {
        const cx = ax + tx * (d + hw * 0.275), cz = az + tz * (d + hw * 0.275);
        bays.push({ x: cx, z: cz, yaw });
      }
    }
  }
  buildParkedCars(scene, bays, ROAD_Y);

  // painted road text (LTA): LOOK RIGHT at each kerb of a crossing, SLOW on zebra approaches
  const lookB = new FlatBucket();
  const slowB = new FlatBucket();
  const zig = (tl: number, a0: number, dir: number, at: (t: number, a: number) => number[], n = 9) => {
    let prev = at(tl, a0);
    for (let k = 1; k <= n; k++) {
      const zz = k % 2 ? 0.28 : -0.28;
      const nxt = at(tl + zz, a0 + dir * k);
      white.seg(prev[0], prev[1], nxt[0], nxt[1], 0.1, PY);
      prev = nxt;
    }
  };
  const crossing = (name: string, hx: number, hz: number, kind: 'signal' | 'zebra') => {
    const rp = roadPoint(name, hx, hz);
    if (!rp) return;
    const { x, z, dx, dz } = rp;
    const nx = -dz, nz = dx;
    // find the carriageway extent across the road at this point
    let tmin = 0, tmax = 0;
    while (tmax < 30 && onCarriageway(x + nx * (tmax + 0.1), z + nz * (tmax + 0.1))) tmax += 0.1;
    while (tmin > -30 && onCarriageway(x + nx * (tmin - 0.1), z + nz * (tmin - 0.1))) tmin -= 0.1;
    const span = tmax - tmin;
    if (span < 3) return;
    const at = (t: number, a: number) => [x + nx * t + dx * a, z + nz * t + dz * a];
    const W = kind === 'signal' ? 4.0 : 3.2;
    if (kind === 'signal') {
      // two lines of white road studs bounding the crossing + stop lines
      for (const a of [-W / 2, W / 2]) {
        for (let t = tmin + 0.35; t < tmax - 0.2; t += 0.5) {
          const [sx, sz] = at(t, a);
          white.quad(sx, sz, dx, dz, 0.2, 0.2, PY + 0.004);
        }
      }
      for (const a of [-W / 2 - 2.2, W / 2 + 2.2]) {
        const [s0x, s0z] = at(tmin + 0.3, a);
        const [s1x, s1z] = at(tmax - 0.3, a);
        white.seg(s0x, s0z, s1x, s1z, 0.3, PY);
      }
      // zig-zag approach lines along both kerbs beyond the stop lines
      for (const tl of [tmin + 0.35, tmax - 0.35]) for (const dir of [-1, 1]) zig(tl, dir * (W / 2 + 2.6), dir, at, 8);
    } else {
      // zebra: white bars running with the traffic, 0.6 m bars / 0.6 m gaps
      for (let t = tmin + 0.3; t < tmax - 0.5; t += 1.2) {
        const [sx, sz] = at(t + 0.3, 0);
        white.quad(sx, sz, dx, dz, W, 0.6, PY);
      }
      // zigzag approach lines along both kerbs and the centre, 9 m on each side
      for (const tl of [tmin + 0.35, tmax - 0.35, (tmin + tmax) / 2]) {
        for (const dir of [-1, 1]) {
          let prev = at(tl, dir * (W / 2 + 1.2));
          for (let k = 1; k <= 9; k++) {
            const zz = k % 2 ? 0.28 : -0.28;
            const nxt = at(tl + zz, dir * (W / 2 + 1.2 + k));
            white.seg(prev[0], prev[1], nxt[0], nxt[1], 0.1, PY);
            prev = nxt;
          }
        }
      }
    }
    // LOOK RIGHT painted in the crossing at each kerb, reading for the pedestrian about to step out
    for (const side of [-1, 1]) {
      const tEdge = side > 0 ? tmax : tmin;
      const [lx, lz] = at(tEdge - side * 0.75, 0);
      lookB.quad(lx, lz, side > 0 ? -dx : dx, side > 0 ? -dz : dz, Math.min(2.8, W - 0.4), 0.7, PY + 0.003);
    }
    if (kind === 'zebra' && span > 5) {
      const mid = (tmin + tmax) / 2;
      for (const sgn of [-1, 1]) {
        const [sx, sz] = at(sgn < 0 ? (tmin + mid) / 2 : (mid + tmax) / 2, sgn * (W / 2 + 6.5));
        // text top towards the crossing for traffic approaching from this side
        slowB.quad(sx, sz, sgn < 0 ? -nx : nx, sgn < 0 ? -nz : nz, Math.min(1.9, span / 2 - 0.6), 3.2, PY + 0.003);
      }
    }
    // tactile warning tiles on the footpath at each end, plus poles
    for (const side of [-1, 1]) {
      const tEdge = side > 0 ? tmax : tmin;
      const [px, pz] = at(tEdge + side * (0.3 + 0.35), 0);
      if (onCarriageway(px, pz)) continue;
      tactB.quad(px, pz, dx, dz, W, 0.6, PAVE_Y + 0.006, W / 0.6, 1);
      const [qx, qz] = at(tEdge + side * 0.75, W / 2 + 0.55);
      if (isInsideBuilding(qx, qz)) continue;
      const g = new THREE.Group();
      g.position.set(qx, PAVE_Y, qz);
      // face across the road
      g.rotation.y = Math.atan2(-nx * side, -nz * side);
      if (kind === 'signal') {
        const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.075, 3.4, 10), galv);
        pole.position.y = 1.7;
        pole.castShadow = true;
        g.add(pole);
        // pedestrian signal box facing across the crossing (red man lit)
        const box = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.62, 0.22), black);
        box.position.set(0, 2.55, 0.17);
        g.add(box);
        const red = new THREE.Mesh(new THREE.PlaneGeometry(0.22, 0.22), redLamp);
        red.position.set(0, 2.7, 0.285);
        g.add(red);
        const grn = new THREE.Mesh(new THREE.PlaneGeometry(0.22, 0.22), dimLamp);
        grn.position.set(0, 2.42, 0.285);
        g.add(grn);
        // vehicle signal head facing oncoming traffic
        const vh = new THREE.Group();
        vh.position.set(0, 3.05, 0);
        vh.rotation.y = Math.PI / 2 * side;
        const vbox = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.95, 0.25), black);
        vh.add(vbox);
        const lamps = [redLamp, dimLamp, dimLamp];
        lamps.forEach((lm, li) => {
          const l = new THREE.Mesh(new THREE.CircleGeometry(0.095, 14), lm);
          l.position.set(0, 0.3 - li * 0.3, 0.13);
          vh.add(l);
        });
        g.add(vh);
        // push-button box
        const pb = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.26, 0.12), pushBoxMat);
        pb.position.set(0, 1.15, 0.1);
        g.add(pb);
        void greenLamp;
      } else {
        const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 2.7, 10), belishaMat);
        pole.position.y = 1.35;
        pole.castShadow = true;
        g.add(pole);
        const globe = new THREE.Mesh(new THREE.SphereGeometry(0.2, 16, 12), amberGlobe);
        globe.position.y = 2.9;
        g.add(globe);
      }
      scene.add(g);
    }
  };

  // Signalised crossings on South Bridge Rd (Maxwell / Buddha Tooth, Smith St, Temple St, Pagoda St)
  crossing('South Bridge Road', -13, 18, 'signal');
  crossing('South Bridge Road', -63, 97, 'signal');
  crossing('South Bridge Road', -83, 132, 'signal');
  crossing('South Bridge Road', -111, 182, 'signal');
  crossing('Maxwell Road', 22, -87, 'signal');
  // Zebra crossings on the quieter streets
  crossing('Erskine Road', -44, 31, 'zebra');
  crossing('Temple Street', -40, 151, 'zebra');
  crossing('Spring Street', 44, -21, 'zebra');
  crossing('Mosque Street', -125, 259, 'zebra');

  // thermoplastic paint, scuffed by tyres: world-space wear noise lets the asphalt show through
  const paintMat = (color: string, map?: THREE.Texture) => {
    const m = new THREE.MeshStandardMaterial({
      color,
      map,
      transparent: !!map,
      roughness: 0.62,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    });
    m.onBeforeCompile = (sh) => {
      sh.vertexShader = sh.vertexShader
        .replace('#include <common>', '#include <common>\nvarying vec2 vPW;')
        .replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvPW = (modelMatrix * vec4(transformed, 1.0)).xz;');
      sh.fragmentShader = sh.fragmentShader
        .replace(
          '#include <common>',
          `#include <common>
varying vec2 vPW;
float zbH(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float zbN(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(zbH(i), zbH(i + vec2(1, 0)), f.x), mix(zbH(i + vec2(0, 1)), zbH(i + vec2(1, 1)), f.x), f.y); }`
        )
        .replace(
          '#include <map_fragment>',
          `#include <map_fragment>
  {
    float w = zbN(vPW * 1.7) * 0.6 + zbN(vPW * 9.0) * 0.3 + zbN(vPW * 41.0) * 0.25;
    float worn = smoothstep(0.62, 0.86, w);
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.16, 0.16, 0.165), worn * 0.85);
    diffuseColor.rgb *= 0.9 + 0.1 * zbN(vPW * 23.0);
  }`
        );
    };
    m.customProgramCacheKey = () => 'zbRoadPaint' + (map ? 'T' : '');
    return m;
  };
  const wordTex = (word: string, w: number, h: number) => {
    const { c, ctx: g } = canvas(w, h);
    g.clearRect(0, 0, w, h);
    g.fillStyle = '#ffffff';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.font = `bold ${Math.floor(h * 0.86)}px "Arial Narrow","Helvetica Neue",Arial,sans-serif`;
    g.fillText(word, w / 2, h / 2, w * 0.96);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 8;
    return t;
  };
  for (const [bk, word, w, h] of [
    [lookB, 'LOOK RIGHT', 512, 128],
    [slowB, 'SLOW', 256, 256],
  ] as [FlatBucket, string, number, number][]) {
    const gg = bk.build();
    if (!gg) continue;
    const m = new THREE.Mesh(gg, paintMat('#e8e9e6', wordTex(word, w, h)));
    m.receiveShadow = true;
    m.name = 'roadText';
    scene.add(m);
  }
  const wg = white.build();
  if (wg) {
    const m = new THREE.Mesh(wg, paintMat('#e4e5e2'));
    m.receiveShadow = true;
    scene.add(m);
  }
  const yg = yellow.build();
  if (yg) {
    const m = new THREE.Mesh(yg, paintMat('#d9a520'));
    m.receiveShadow = true;
    scene.add(m);
  }
  const tg = tactB.build();
  if (tg) {
    const tex = repTex(tactileCanvas());
    const m = new THREE.Mesh(
      tg,
      new THREE.MeshStandardMaterial({ map: tex, bumpMap: tex, bumpScale: 2, roughness: 0.7, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 })
    );
    m.receiveShadow = true;
    scene.add(m);
  }

  // ---- 7. Manhole covers & utility patches on the major carriageways ----
  {
    const mh: THREE.BufferGeometry[] = [];
    const patch = new FlatBucket();
    let n = 0;
    for (const r of carRoads) {
      if (r.k !== 'primary' && r.k !== 'secondary') continue;
      const pts = densify(r.p, 13);
      for (let i = 1; i < pts.length - 1; i++) {
        const h = hash(pts[i][0] * 3.1 + pts[i][1] * 7.7);
        const [nx, nz] = vertexNormals(pts)[i];
        if (h < 0.35) {
          const o = (h - 0.17) * 18;
          const x = pts[i][0] + nx * o, z = pts[i][1] + nz * o;
          if (!onCarriageway(x, z) || coveredByOther(r, x, z, -0.2)) continue;
          const c = new THREE.CircleGeometry(0.33, 18);
          c.rotateX(-Math.PI / 2);
          c.translate(x, ROAD_Y + 0.006, z);
          mh.push(c);
          n++;
        } else if (h > 0.85) {
          const o = (h - 0.92) * 40;
          const x = pts[i][0] + nx * o, z = pts[i][1] + nz * o;
          if (!onCarriageway(x, z)) continue;
          const dx = pts[i + 1][0] - pts[i][0], dz = pts[i + 1][1] - pts[i][1];
          patch.quad(x, z, dx, dz, 2 + h * 3, 1.0 + hash(h) * 1.4, ROAD_Y + 0.004);
        }
      }
    }
    if (mh.length) {
      const m = new THREE.Mesh(
        mergeGeometries(mh, false),
        new THREE.MeshStandardMaterial({ color: '#4a4744', metalness: 0.55, roughness: 0.55, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 })
      );
      m.receiveShadow = true;
      scene.add(m);
    }
    const pg = patch.build();
    if (pg) {
      const m = new THREE.Mesh(
        pg,
        new THREE.MeshStandardMaterial({ color: '#6a6d72', roughness: 0.9, transparent: true, opacity: 0.35, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 })
      );
      m.receiveShadow = true;
      scene.add(m);
    }
    void n;
  }

  // ---- 8. Tree pits: square cast-iron grates with granite surround ----
  const treeGrateMat = new THREE.MeshStandardMaterial({ map: repTex(treeGrateCanvas()), metalness: 0.35, roughness: 0.7, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  const treeGrate = (x: number, z: number, size = 1.5) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(size, size), treeGrateMat);
    m.rotation.x = -Math.PI / 2;
    m.position.set(x, PAVE_Y + 0.005, z);
    m.receiveShadow = true;
    scene.add(m);
  };

  // ---- 9. Chinatown Food Street canopy over Smith Street (South Bridge Rd -> Trengganu St) ----
  // Glass roof on white steel frames, held up by tall white columns with raking struts.
  {
    const smith = pedRoads.find((r) => r.n === 'Smith Street' && r.p.some(([x, z]) => Math.hypot(x + 47, z - 98) < 4));
    if (smith) {
      const pts = densify(smith.p, 3.0);
      const frame: THREE.BufferGeometry[] = [];
      const glass: THREE.BufferGeometry[] = [];
      const hw = 4.7;
      const yE = 10.6;
      const yR = 11.6;
      const bar = (ax: number, ay: number, az: number, bx: number, by: number, bz: number, t: number) => {
        const L = Math.hypot(bx - ax, by - ay, bz - az);
        const g = new THREE.BoxGeometry(t, t, L);
        const m = new THREE.Matrix4().lookAt(new THREE.Vector3(ax, ay, az), new THREE.Vector3(bx, by, bz), new THREE.Vector3(0, 1, 0));
        m.setPosition((ax + bx) / 2, (ay + by) / 2, (az + bz) / 2);
        g.applyMatrix4(m);
        frame.push(g);
      };
      let acc = 0;
      let col = 0;
      for (let i = 0; i < pts.length - 1; i++) {
        const [x0, z0] = pts[i];
        const [x1, z1] = pts[i + 1];
        const L = Math.hypot(x1 - x0, z1 - z0);
        const nx = -(z1 - z0) / L, nz = (x1 - x0) / L;
        // two glass slopes per segment
        for (const sd of [-1, 1]) {
          const g = new THREE.BufferGeometry();
          const v = [
            x0, yR, z0, x1, yR, z1, x1 + nx * hw * sd, yE, z1 + nz * hw * sd,
            x0, yR, z0, x1 + nx * hw * sd, yE, z1 + nz * hw * sd, x0 + nx * hw * sd, yE, z0 + nz * hw * sd,
          ];
          g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3));
          g.computeVertexNormals();
          glass.push(g);
          // edge beam
          bar(x0 + nx * hw * sd, yE, z0 + nz * hw * sd, x1 + nx * hw * sd, yE, z1 + nz * hw * sd, 0.22);
        }
        bar(x0, yR, z0, x1, yR, z1, 0.26);
        // rafter at each panel joint
        bar(x0 - nx * hw, yE, z0 - nz * hw, x0, yR, z0, 0.12);
        bar(x0, yR, z0, x0 + nx * hw, yE, z0 + nz * hw, 0.12);
        acc += L;
        if (acc >= 15 || i === 0) {
          acc = 0;
          const sd = col++ % 2 ? 1 : -1;
          const cx = x0 + nx * 3.4 * sd, cz = z0 + nz * 3.4 * sd;
          const cg = new THREE.BoxGeometry(1.0, 8.6, 1.0);
          cg.translate(cx, PAVE_Y + 4.3, cz);
          frame.push(cg);
          queueStaticCollider(cx, cz, 0.62);
          // tree-like raking struts to the roof
          const top: [number, number, number] = [cx, PAVE_Y + 8.6, cz];
          const tx = (z1 - z0) / L, tz = -(x1 - x0) / L; // along-street unit (rotated normal)
          for (const [a, b] of [[2.6, 0], [-2.6, 0], [0, 1], [0, -1]] as [number, number][]) {
            const ex = x0 + tz * -a + nx * (b > 0 ? hw * 0.9 : b < 0 ? -hw * 0.9 : 0);
            const ez = z0 + tx * a + nz * (b > 0 ? hw * 0.9 : b < 0 ? -hw * 0.9 : 0);
            const ey = b === 0 ? yR - 0.1 : yE + 0.1;
            bar(top[0], top[1], top[2], ex, ey, ez, 0.16);
          }
        }
      }
      // dark-grey composite decking laid over the covered stretch
      {
        const dc = canvas(128, 256);
        dc.ctx.fillStyle = '#2b2c2e';
        dc.ctx.fillRect(0, 0, 128, 256);
        for (let i = 0; i < 8; i++) {
          const v = 52 + Math.round(hash(i * 7.3) * 14);
          dc.ctx.fillStyle = `rgb(${v},${v + 1},${v + 3})`;
          dc.ctx.fillRect(i * 16 + 1, 0, 14, 256);
        }
        const dt = repTex(dc.c);
        const vs: number[] = [];
        const uvs: number[] = [];
        const dw = 3.6;
        let run = 0;
        for (let i = 0; i < pts.length - 1; i++) {
          const [x0, z0] = pts[i];
          const [x1, z1] = pts[i + 1];
          const L = Math.hypot(x1 - x0, z1 - z0);
          const nx = -(z1 - z0) / L, nz = (x1 - x0) / L;
          const y = PAVE_Y + 0.012;
          const a0 = [x0 - nx * dw, y, z0 - nz * dw], b0 = [x0 + nx * dw, y, z0 + nz * dw];
          const a1 = [x1 - nx * dw, y, z1 - nz * dw], b1 = [x1 + nx * dw, y, z1 + nz * dw];
          vs.push(...a0, ...b0, ...b1, ...a0, ...b1, ...a1);
          const u0 = run / 2, u1 = (run + L) / 2;
          uvs.push(0, u0, (dw * 2) / 2, u0, (dw * 2) / 2, u1, 0, u0, (dw * 2) / 2, u1, 0, u1);
          run += L;
        }
        const dg = new THREE.BufferGeometry();
        dg.setAttribute('position', new THREE.Float32BufferAttribute(vs, 3));
        dg.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
        dg.computeVertexNormals();
        const dm = new THREE.Mesh(dg, new THREE.MeshStandardMaterial({ map: dt, roughness: 0.75, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 }));
        dm.receiveShadow = true;
        scene.add(dm);
      }
      const fm = new THREE.Mesh(mergeGeometries(frame, false), new THREE.MeshStandardMaterial({ color: '#f1f2f0', roughness: 0.5, metalness: 0.2 }));
      fm.castShadow = true;
      scene.add(fm);
      const gm = new THREE.Mesh(
        mergeGeometries(glass, false),
        new THREE.MeshStandardMaterial({ color: '#dceef2', roughness: 0.1, metalness: 0.1, transparent: true, opacity: 0.36, side: THREE.DoubleSide, depthWrite: false })
      );
      scene.add(gm);
      buildFoodStreetFurniture(scene, pts, PAVE_Y + 0.012, 3.6, yR); // tables, fans, edge strips (foodStreet.ts)
    }
  }

  buildStreetFurniture(scene, roads, onCarriageway, isInsideBuilding, PAVE_Y, 420, busStops);

  return { onCarriageway, roadPoint, treeGrate };
}

/** Black/white painted kerb texture for traffic islands (exported for medians). */
export function islandKerbTexture() {
  return repTex(islandKerbCanvas());
}

let graniteTexCache: THREE.Texture | null = null;
/** Flamed-granite slab texture (2.4 m per repeat) for plinths, steps and kerbed islands. */
export function graniteSlabTexture() {
  if (!graniteTexCache) graniteTexCache = repTex(graniteSlabCanvas());
  return graniteTexCache;
}

/** BoxGeometry whose UVs are in real metres (one texture repeat = `repeat` m) on every face. */
export function worldUvBox(w: number, h: number, d: number, repeat = 2.4) {
  const g = new THREE.BoxGeometry(w, h, d);
  const uv = g.attributes.uv as THREE.BufferAttribute;
  // face order: +x, -x, +y, -y, +z, -z ; 4 verts each
  const dims: [number, number][] = [[d, h], [d, h], [w, d], [w, d], [w, h], [w, h]];
  for (let f = 0; f < 6; f++)
    for (let k = 0; k < 4; k++) {
      const i = f * 4 + k;
      uv.setXY(i, (uv.getX(i) * dims[f][0]) / repeat, (uv.getY(i) * dims[f][1]) / repeat);
    }
  return g;
}

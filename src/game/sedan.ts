// Singapore street cars: the ComfortDelGro Toyota Prius taxi (blue or yellow), and modern saloons /
// compact SUVs in muted private colours, on the lofted body system (carModels.ts / carBody.ts).
// Geometry, textures and materials are shared across the fleet; near a car is ~12 draw calls
// (body, painted parts, glass, cabin, trim, plates, 4 wheels, roof sign), far away it is the
// merged coarse body plus wheels.
import * as THREE from 'three';
import { buildLorry, type LorryBody, type LorryCargo } from './lorry';
import { uOfZ } from './carBody';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { addCockpit } from './vehicles/cockpit';
import { SPECS, STYLE_CFG, farWheelGeometry, cockpitSpec, driverSeatOrigin, getBodyMaterial, getStyle, glassMaterial, lodShadowBody, paletteMaterial, sequentialIndex, setBodyLamps, wheelGeometry } from './carModels';

export type CarStyle = 'sedan' | 'suv' | 'prius' | 'premium' | 'hatch' | 'mpv' | 'van';
/** Every traffic / parked body type: the lofted cars plus the lorry. */
export type FleetStyle = CarStyle | 'lorry';
export type CarLivery = 'private' | 'cdg' | 'cdg_yellow';
export type TaxiSign = 'TAXI' | 'HIRED' | 'BUSY';

export interface SedanOptions {
  style: FleetStyle;
  /** Lorries: open tray colour / closed box, and what's on the tray. */
  lorryBody?: LorryBody;
  cargo?: LorryCargo;
  livery: CarLivery;
  /** Body colour for private cars (taxis use their fleet colour). */
  color?: string;
  plate: string;
  /** 'black' = black plate with white characters; 'wy' = white front, yellow rear. */
  plateStyle?: 'black' | 'wy';
  sign?: TaxiSign;
}

export interface SedanParts {
  group: THREE.Group;
  wheels: THREE.Object3D[];
  /** Small readable detail, hidden at medium range. */
  detail: THREE.Object3D[];
  /** Trim, hidden only far away. */
  small: THREE.Object3D[];
  taxi: boolean;
  /** Full-detail meshes (shown near) and the merged far body (shown beyond the LOD distance). */
  near: THREE.Object3D[];
  far: THREE.Mesh[];
  /** Force a level (0 near, 1 mid, 2 far) instead of the car choosing mid / far by distance itself. */
  setLod?: (level: 0 | 1 | 2) => void;
}


const paintMats = new Map<string, THREE.Material>();
const signMats = new Map<string, THREE.Material>();

const FLEET_COLOR: Record<Exclude<CarLivery, 'private'>, string> = {
  cdg: '#1f6ee8',
  cdg_yellow: '#f7d000',
};

function canvasTex(w: number, h: number, draw: (ctx: CanvasRenderingContext2D) => void) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  draw(c.getContext('2d')!);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

/** Non-indexed, no uv, optional flat vertex colour: so differently-built parts merge cleanly. */
function prep(g: THREE.BufferGeometry, color?: string, keepUv = false) {
  const out = g.index ? g.toNonIndexed() : g;
  if (!keepUv) out.deleteAttribute('uv');
  if (out.getAttribute('uv1')) out.deleteAttribute('uv1');
  if (color) {
    const c = new THREE.Color(color);
    const n = out.getAttribute('position').count;
    const arr = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) arr.set([c.r, c.g, c.b], i * 3);
    out.setAttribute('color', new THREE.BufferAttribute(arr, 3));
  }
  return out;
}

function at(g: THREE.BufferGeometry, x: number, y: number, z: number, rx = 0, ry = 0) {
  if (rx) g.rotateX(rx);
  if (ry) g.rotateY(ry);
  return g.translate(x, y, z);
}

function getPaint(color: string) {
  let m = paintMats.get(color);
  if (!m) {
    m = new THREE.MeshPhysicalMaterial({ color, roughness: 0.35, metalness: 0.4, clearcoat: 1, clearcoatRoughness: 0.05 });
    paintMats.set(color, m);
  }
  return m;
}

/** Roof sign LED: green TAXI when free, red HIRED / BUSY otherwise. */
function getSign(sign: TaxiSign, yellow = false) {
  const key = `${sign}-${yellow}`;
  let m = signMats.get(key);
  if (m) return m;
  // Dot-matrix LED behind smoked glass: green TAXI when free, red HIRED / BUSY otherwise.
  const tex = canvasTex(512, 144, (ctx) => {
    // lower half: side panel of the sign in the fleet colour with the ComfortDelGro name
    ctx.fillStyle = yellow ? FLEET_COLOR.cdg_yellow : FLEET_COLOR.cdg;
    ctx.fillRect(0, 72, 512, 72);
    ctx.font = "700 40px 'Trebuchet MS', 'Arial', sans-serif";
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = yellow ? '#1f3f99' : '#ffffff';
    ctx.fillText('ComfortDelGro', 256, 110, 470);
    ctx.fillStyle = '#060708';
    ctx.fillRect(0, 0, 512, 72);
    const g = document.createElement('canvas');
    g.width = 512;
    g.height = 72;
    const gc = g.getContext('2d')!;
    gc.fillStyle = '#fff';
    gc.font = "900 56px 'Arial Narrow', 'Arial', sans-serif";
    gc.textAlign = 'center';
    gc.textBaseline = 'middle';
    gc.fillText(sign, 256, 38, 380);
    const d = gc.getImageData(0, 0, 512, 72).data;
    const on = sign === 'TAXI' ? '#46ff7a' : '#ff3b2a';
    const off = sign === 'TAXI' ? '#0d2414' : '#2a0d0b';
    for (let y = 3; y < 72; y += 6) {
      for (let x = 3; x < 512; x += 6) {
        ctx.fillStyle = d[(y * 512 + x) * 4] > 100 ? on : off;
        ctx.beginPath();
        ctx.arc(x, y, 2.3, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    // smoked-glass sheen over the LED half
    const sh = ctx.createLinearGradient(0, 0, 0, 72);
    sh.addColorStop(0, 'rgba(255,255,255,0.16)');
    sh.addColorStop(0.45, 'rgba(255,255,255,0)');
    ctx.fillStyle = sh;
    ctx.fillRect(0, 0, 512, 72);
    void yellow;
  });
  // Only the LED half glows.
  const emi = canvasTex(512, 144, (ctx) => {
    ctx.fillStyle = '#000';
    ctx.fillRect(0, 0, 512, 144);
    ctx.drawImage(tex.image as HTMLCanvasElement, 0, 0, 512, 72, 0, 0, 512, 72);
  });
  m = new THREE.MeshStandardMaterial({ map: tex, emissiveMap: emi, emissive: '#ffffff', emissiveIntensity: 1.0, roughness: 0.2, metalness: 0 });
  signMats.set(key, m);
  return m;
}

/** Draw one 256 x 64 plate at canvas row y. */
export function drawPlate(ctx: CanvasRenderingContext2D, y: number, text: string, bg = '#0b0b0c', fg = '#ffffff') {
  ctx.fillStyle = bg;
  ctx.fillRect(0, y, 256, 64);
  ctx.strokeStyle = fg === '#ffffff' ? '#d4d4d8' : '#111111';
  ctx.lineWidth = 3;
  ctx.strokeRect(4, y + 4, 248, 56);
  ctx.fillStyle = fg;
  ctx.font = "800 36px 'Arial Narrow', 'Arial', sans-serif";
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, 128, y + 34, 236);
}

export function plateTexture(text: string, style: 'black' | 'wy') {
  return canvasTex(256, 128, (ctx) => {
    const draw = (y: number, bg: string, fg: string) => drawPlate(ctx, y, text, bg, fg);
    if (style === 'wy') {
      draw(0, '#f7f7f5', '#111111'); // front
      draw(64, '#f6c915', '#111111'); // rear
    } else {
      draw(0, '#0b0b0c', '#ffffff');
      draw(64, '#0b0b0c', '#ffffff');
    }
  });
}
// ---- Opt-in hero taxi: `?heroTaxi=1` (docs/vehicles/README.md, "Hero taxi (opt-in)") ------------------------
// Off by default, and then nothing here runs: the module is never fetched and buildSedan is as it was. On, the
// engine waits for heroTaxiReady() before it makes the fleet, and the blue Prius taxi is built by
// vehicles/hero/game.ts instead (same group layout: road wheels, driving position, door description).
let heroSedan: ((o: { plate: string; sign?: TaxiSign }) => SedanParts) | null = null;
let heroPending: Promise<void> | null = null;
let heroNear: Promise<void> = Promise.resolve();
let heroMod: typeof import('./vehicles/hero/game') | null = null;
/** Compiles the hero taxi's built levels (the loading's warm-up calls it once the near levels are built). */
export function heroTaxiCompile(renderer: THREE.WebGLRenderer, scene: THREE.Object3D, camera: THREE.Camera): Promise<void> {
  return heroMod ? heroMod.compileHeroLevels(renderer, scene, camera) : Promise.resolve();
}
/** Resolves once the hero taxi's near and mid levels are built (at once when the hero taxi is off): the warm-up waits for it. */
export function heroTaxiNear(): Promise<void> {
  return heroNear;
}
export function heroTaxiReady(): Promise<void> {
  // on by default; ?heroTaxi=0 or localStorage zb.heroTaxi = '0' keeps the standard taxi
  if (typeof location === 'undefined' || /[?&]heroTaxi=0\b/.test(location.search) || (!/[?&]heroTaxi=1\b/.test(location.search) && localStorage.getItem('zb.heroTaxi') === '0')) return Promise.resolve();
  return (heroPending ??= import('./vehicles/hero/game')
    .then((m) => { heroMod = m; heroNear = m.heroNearLevels(); return m.prepareHeroTaxi(); })
    .then((build) => { heroSedan = build; })
    .catch((err) => console.warn('hero taxi unavailable, keeping the standard taxi', err)));
}

export function buildSedan(opts: SedanOptions): SedanParts {
  if (heroSedan && opts.style === 'prius' && opts.livery === 'cdg') return heroSedan({ plate: opts.plate, sign: opts.sign });
  if (opts.style === 'lorry') {
    const l = buildLorry({ color: opts.color, body: opts.lorryBody, cargo: opts.cargo, plate: opts.plate });
    l.group.userData.vehicleKind = 'lorry';
    return l;
  }
  const o = opts as SedanOptions & { style: CarStyle };
  const st = getStyle(o.style);
  const spec = st.shape.spec;
  const taxi = o.livery !== 'private';
  const color = taxi ? FLEET_COLOR[o.livery as Exclude<CarLivery, 'private'>] : o.color ?? '#e5e7eb';
  const bodyMat = getBodyMaterial(o.style, o.livery, color);
  const group = new THREE.Group();
  const near: THREE.Object3D[] = [];
  const far: THREE.Mesh[] = [];
  const add = (geo: THREE.BufferGeometry, mat: THREE.Material, cast = false, list?: THREE.Object3D[]) => {
    const m = new THREE.Mesh(geo, mat);
    m.castShadow = cast;
    m.receiveShadow = true;
    group.add(m);
    list?.push(m);
    return m;
  };
  // Detailed body (glass cut out, cabin behind it, painted parts and the roof sign base merged in)
  // near; the coarse body far away. The coarse body is also the shadow caster at every distance.
  add(taxi ? taxiBody(o.style) : st.near, bodyMat, false, near);
  const glass = add(st.glass, st.glassMat ?? glassMaterial(), false, near);
  glass.renderOrder = 1;
  add(st.trim, paletteMaterial(), false, near);
  const farBody = lodShadowBody(st.far, bodyMat);
  group.add(farBody);
  far.push(farBody);
  const detail: THREE.Object3D[] = [];
  const small: THREE.Object3D[] = [];
  if (taxi) near.push(add(signGeometry(o.style).face, getSign(o.sign ?? 'TAXI', o.livery === 'cdg_yellow')));
  // Number plates on both ends.
  const plateMat = new THREE.MeshStandardMaterial({ map: plateTexture(o.plate, o.plateStyle ?? 'black'), roughness: 0.35, metalness: 0.1 });
  add(plateGeometry(o.style), plateMat);

  const wheels: THREE.Object3D[] = [];
  const wg = wheelGeometry(spec.wheelR, STYLE_CFG[o.style].wheel, true, STYLE_CFG[o.style].rim);
  // right-side wheels are the same wheel mirrored: they get a copy whose sidewall lettering is mirrored back
  const wgR = wheelGeometry(spec.wheelR, STYLE_CFG[o.style].wheel, true, STYLE_CFG[o.style].rim, true);
  for (const z of spec.axles) {
    for (const sx of [-1, 1]) {
      const w = new THREE.Mesh(sx < 0 ? wgR : wg, paletteMaterial());
      w.castShadow = false; // the body's shadow and the contact blob cover the wheels
      w.position.set(sx * (spec.hwMax[1][1] - 0.12), spec.wheelR, z);
      w.scale.x = sx; // outer face outward on both sides
      // Steer about the car's vertical axis, then roll: front wheels turn with the steering.
      w.rotation.order = 'YXZ';
      w.userData.front = z > 0;
      group.add(w);
      wheels.push(w);
    }
  }
  // Three levels: near (the engine shows `near`), then with the coarse body shown, mid (lighter wheels) and,
  // past 90 m, far (a few hundred triangles: the body as a low hull, wheels as drums). The far body is drawn
  // every frame (as the body or as the shadow caster), so its render callback keeps the level.
  const wMid = wheelGeometry(spec.wheelR, STYLE_CFG[o.style].wheel, false, STYLE_CFG[o.style].rim), wFar = farWheelGeometry(spec.wheelR);
  let level = 0, forced = -1;
  const apply = (l: number) => {
    if (l === level) return;
    level = l;
    for (const w of wheels) (w as THREE.Mesh).geometry = l === 0 ? (w.scale.x < 0 ? wgR : wg) : l === 1 ? wMid : wFar;
    farBody.geometry = l === 2 ? st.far2 : st.far;
  };
  const wp = new THREE.Vector3();
  farBody.onBeforeRender = (_r, _s, camera) => {
    if (forced >= 0 || !(camera as THREE.PerspectiveCamera).isPerspectiveCamera) return;
    if (farBody.material !== bodyMat) return apply(0);
    apply(group.getWorldPosition(wp).distanceToSquared(camera.position) > 90 * 90 ? 2 : 1);
  };
  const setLod = (l: 0 | 1 | 2) => {
    forced = l;
    for (const m of near) m.visible = l === 0;
    for (const m of far) m.visible = l !== 0;
    apply(l);
  };
  // Driver's door info for the engine's GTA-style entry (hinged door proxy in the paint colour).
  const belt = st.shape.section(0).yB;
  group.userData.zbDoorInfo = { halfW: spec.hwMax[1][1], mat: getPaint(color), y0: 0.3, y1: belt, roof: st.shape.section(-0.4).yT - 0.06, seat: driverSeatOrigin(o.style) };
  // the driving position: the steering wheel is its own node (it turns with the front wheels)
  addCockpit(group, cockpitSpec(o.style));
  near.push(group.getObjectByName('zbSteeringColumn')!);
  group.userData.vehicleKind = o.style;
  return { group, wheels, detail, small, taxi, near, far, setLod };
}

/** Night: headlamps, tail lamps and the LED strips glow on every car body. */
export function setCarLamps(night: boolean) {
  setBodyLamps(night ? 1.6 : 0.06);
}

const signGeos = new Map<CarStyle, { base: THREE.BufferGeometry; face: THREE.BufferGeometry }>();
/** Slim roof sign in the body colour (uv on plain paint), LED face on both ends. */
const taxiBodies = new Map<CarStyle, THREE.BufferGeometry>();
/** Near body with the roof sign base merged in (same material, one draw call). */
function taxiBody(style: CarStyle) {
  let g = taxiBodies.get(style);
  if (!g) taxiBodies.set(style, (g = mergeGeometries([getStyle(style).near, sequentialIndex(signGeometry(style).base)])!));
  return g;
}

function signGeometry(style: CarStyle) {
  let s = signGeos.get(style);
  if (s) return s;
  const st = getStyle(style);
  const z = -0.36;
  const y = st.shape.section(z).yT;
  const shape = new THREE.Shape();
  shape.moveTo(-0.085, 0);
  shape.lineTo(0.085, 0);
  shape.lineTo(0.065, 0.08);
  shape.lineTo(-0.065, 0.08);
  shape.closePath();
  const base = new THREE.ExtrudeGeometry(shape, { depth: 0.38, bevelEnabled: true, bevelThickness: 0.01, bevelSize: 0.01, bevelSegments: 2 });
  base.translate(0, 0, -0.19);
  base.rotateY(Math.PI / 2);
  base.translate(0, y + 0.005, z);
  const u = uOfZ(st.shape.spec, z);
  const n = base.getAttribute('position').count;
  const uv = new Float32Array(n * 2);
  for (let i = 0; i < n; i++) uv.set([u, 0.004], i * 2);
  base.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  // LED faces use the top half of the atlas, the side panels the bottom half.
  const vRange = (g: THREE.BufferGeometry, top: boolean) => {
    const uvA = g.getAttribute('uv') as THREE.BufferAttribute;
    for (let i = 0; i < uvA.count; i++) uvA.setY(i, top ? 0.5 + uvA.getY(i) * 0.5 : uvA.getY(i) * 0.5);
    return g;
  };
  const face = mergeGeometries([
    // LED display in the upper part of each end face, the ComfortDelGro name under it
    prep(at(vRange(new THREE.PlaneGeometry(0.34, 0.042), true), 0, y + 0.062, z + 0.095, -0.245), undefined, true),
    prep(at(vRange(new THREE.PlaneGeometry(0.34, 0.042), true), 0, y + 0.062, z - 0.095, -0.245, Math.PI), undefined, true),
    prep(at(vRange(new THREE.PlaneGeometry(0.3, 0.028), false), 0, y + 0.024, z + 0.105, -0.245), undefined, true),
    prep(at(vRange(new THREE.PlaneGeometry(0.3, 0.028), false), 0, y + 0.024, z - 0.105, -0.245, Math.PI), undefined, true),
  ])!;
  s = { base, face };
  signGeos.set(style, s);
  return s;
}

const plateGeos = new Map<CarStyle | 'altis', THREE.BufferGeometry>();
export function plateGeometry(style: CarStyle | 'altis') {
  let g = plateGeos.get(style);
  if (g) return g;
  const spec = SPECS[style];
  const fy = STYLE_CFG[style].plateF;
  const ry = STYLE_CFG[style].plateR;
  const fz = spec.zMax + (spec.deform?.(spec.zMax, fy) ?? 0) + 0.012;
  const rz = spec.zMin + (spec.deform?.(spec.zMin, ry) ?? 0) - 0.012;
  const fp = new THREE.PlaneGeometry(0.52, 0.12);
  const fuv = fp.getAttribute('uv') as THREE.BufferAttribute;
  for (let i = 0; i < fuv.count; i++) fuv.setY(i, 0.5 + fuv.getY(i) * 0.5);
  const rp = new THREE.PlaneGeometry(0.52, 0.12);
  const ruv = rp.getAttribute('uv') as THREE.BufferAttribute;
  for (let i = 0; i < ruv.count; i++) ruv.setY(i, ruv.getY(i) * 0.5);
  g = mergeGeometries([prep(at(fp, 0, fy, fz), undefined, true), prep(at(rp, 0, ry, rz, 0, Math.PI), undefined, true)])!;
  plateGeos.set(style, g);
  return g;
}

// ---------------------------------------------------------------- fleet mix

const LETTERS = 'ABCDEFGHJKLMPRSTUXYZ';
/** A plausible Singapore registration: S + two letters + digits + checksum letter. */
export function sgPlate(seed: number, prefix?: string) {
  const r = (n: number) => Math.abs(Math.floor(Math.sin(seed * 12.9898 + n * 78.233) * 43758.5453)) ;
  const pre = prefix ?? 'S' + LETTERS[r(1) % LETTERS.length] + LETTERS[r(2) % LETTERS.length];
  const num = 1 + (r(3) % 9899);
  return `${pre} ${num}${LETTERS[r(4) % LETTERS.length]}`;
}

export interface FleetEntry {
  kind: 'sedan' | 'suv' | 'taxi' | 'exotic' | 'premium' | 'hatch' | 'mpv' | 'van' | 'lorry';
  opts?: SedanOptions;
  /** For exotics: the sports-car body colour. */
  color?: string;
}

const W = '#f2f3f4', BK = '#17181b', GR = '#5b6066', SV = '#b9bdc2', RD = '#8e1b1b', BL = '#1f2f4f';
const priv = (kind: FleetEntry['kind'], style: FleetStyle, color: string, extra: Partial<SedanOptions> = {}): FleetEntry => ({ kind, opts: { style, livery: 'private', color, plate: '', plateStyle: 'black', ...extra } });

/**
 * Chinatown traffic mix from the Street View survey (taxis held at ~24% for the CBD fringe):
 * saloons 7, premium 2, SUVs 3, hatch 1, MPVs 2, Hiace vans 2, small lorries 2 per 25, private
 * colours white / black / grey / silver / red / blue in the surveyed proportions.
 */
export function fleetEntry(i: number): FleetEntry {
  const pattern: FleetEntry[] = [
    { kind: 'taxi', opts: { style: 'prius', livery: 'cdg', plate: '', sign: 'HIRED' } },
    priv('sedan', 'sedan', W),
    priv('suv', 'suv', GR),
    { kind: 'taxi', opts: { style: 'prius', livery: 'cdg_yellow', plate: '', sign: 'TAXI' } },
    priv('van', 'van', W),
    priv('premium', 'premium', BK),
    { kind: 'taxi', opts: { style: 'prius', livery: 'cdg', plate: '', sign: 'TAXI' } },
    priv('sedan', 'sedan', SV),
    priv('lorry', 'lorry', W, { lorryBody: 'green', cargo: 'pipes' }),
    priv('mpv', 'mpv', W),
    priv('sedan', 'sedan', BK),
    { kind: 'taxi', opts: { style: 'prius', livery: 'cdg', plate: '', sign: 'BUSY' } },
    priv('hatch', 'hatch', RD),
    priv('suv', 'suv', W),
    priv('sedan', 'sedan', GR),
    { kind: 'taxi', opts: { style: 'prius', livery: 'cdg_yellow', plate: '', sign: 'HIRED' } },
    priv('van', 'van', SV),
    priv('premium', 'premium', W),
    priv('sedan', 'sedan', RD),
    priv('mpv', 'mpv', BK),
    { kind: 'taxi', opts: { style: 'prius', livery: 'cdg', plate: '', sign: 'TAXI' } },
    priv('lorry', 'lorry', W, { lorryBody: 'box' }),
    priv('sedan', 'sedan', W),
    priv('suv', 'suv', BL),
    priv('sedan', 'sedan', BK),
  ];
  const e = pattern[i % pattern.length];
  if (!e.opts) return e;
  const taxiPre = ['SHA', 'SHB', 'SHC', 'SH'][i % 4];
  return { ...e, opts: { ...e.opts, plate: sgPlate(i + 7, e.kind === 'taxi' ? taxiPre : e.kind === 'lorry' ? 'GB' + 'ABCDEFGH'[i % 8] : undefined) } };
}

// Low-poly procedural Singapore street cars: Hyundai i40 / Corolla-style saloons and compact SUVs,
// in private colours or the real taxi fleet liveries (ComfortDelGro blue, CityCab yellow,
// Trans-Cab red, Premier white). Geometry and materials are shared across the whole fleet;
// each car is ~10 draw calls (paint, glass, trim, livery, plates, 4 wheels, roof sign).
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

export type CarStyle = 'sedan' | 'suv';
export type CarLivery = 'private' | 'cdg' | 'citycab' | 'transcab' | 'premier';
export type TaxiSign = 'TAXI' | 'HIRED' | 'BUSY';

export interface SedanOptions {
  style: CarStyle;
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
}

interface Profile {
  L: number;
  W: number;
  bot: number;
  wheelR: number;
  axle: number;
  nose: number;
  bonnet: number;
  bonnetZ: number;
  waist: number;
  deck: number;
  tailZ: number;
  roof: number;
  roofF: number;
  roofR: number;
  glassR: number;
}

const PROFILES: Record<CarStyle, Profile> = {
  // Hyundai i40 / Toyota Corolla Altis proportions
  sedan: { L: 4.74, W: 1.82, bot: 0.3, wheelR: 0.32, axle: 1.4, nose: 0.82, bonnet: 0.96, bonnetZ: 1.02, waist: 0.99, deck: 1.02, tailZ: -2.05, roof: 1.45, roofF: 0.12, roofR: -0.82, glassR: -1.5 },
  // Honda Vezel / Toyota RAV4 proportions
  suv: { L: 4.55, W: 1.84, bot: 0.4, wheelR: 0.36, axle: 1.33, nose: 0.98, bonnet: 1.1, bonnetZ: 1.2, waist: 1.13, deck: 1.15, tailZ: -2.2, roof: 1.68, roofF: 0.5, roofR: -1.98, glassR: -2.18 },
};

interface StyleGeo {
  p: Profile;
  paint: THREE.BufferGeometry;
  glass: THREE.BufferGeometry;
  trim: THREE.BufferGeometry;
  decal: THREE.BufferGeometry;
  plate: THREE.BufferGeometry;
  signBase: THREE.BufferGeometry;
  signFace: THREE.BufferGeometry;
}

const styleGeo = new Map<CarStyle, StyleGeo>();
const paintMats = new Map<string, THREE.Material>();
const decalMats = new Map<string, THREE.Material>();
const signMats = new Map<TaxiSign, THREE.Material>();
let wheelGeo: THREE.BufferGeometry | null = null;
let common: { glass: THREE.Material; trim: THREE.Material; wheel: THREE.Material } | null = null;

const FLEET_COLOR: Record<Exclude<CarLivery, 'private'>, string> = {
  cdg: '#1f4fc4',
  citycab: '#f2c418',
  transcab: '#c8161d',
  premier: '#f1f3f5',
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
  let out = g.index ? g.toNonIndexed() : g;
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

/** Extrude a side profile (z, y) across the car's width, centred on x = 0. */
function extrudeProfile(shape: THREE.Shape, width: number, bevel: number) {
  const g = new THREE.ExtrudeGeometry(shape, {
    depth: width - bevel * 2,
    bevelEnabled: bevel > 0,
    bevelThickness: bevel,
    bevelSize: Math.min(bevel, 0.03),
    bevelSegments: 2,
    curveSegments: 6,
  });
  g.rotateY(-Math.PI / 2);
  g.translate((width - bevel * 2) / 2, 0, 0);
  g.computeVertexNormals();
  return g;
}

function buildStyle(style: CarStyle): StyleGeo {
  const p = PROFILES[style];
  const { L, W, bot, wheelR: R, axle } = p;
  const arch = R + 0.1;

  // Lower body with wheel arches.
  const b = new THREE.Shape();
  b.moveTo(-L / 2 + 0.1, bot);
  b.lineTo(-axle - arch, bot);
  b.absarc(-axle, R + 0.02, arch, Math.PI, 0, true);
  b.lineTo(axle - arch, bot);
  b.absarc(axle, R + 0.02, arch, Math.PI, 0, true);
  b.lineTo(L / 2 - 0.14, bot);
  b.quadraticCurveTo(L / 2 + 0.02, bot + 0.05, L / 2, bot + 0.34);
  b.quadraticCurveTo(L / 2 - 0.04, p.nose, L / 2 - 0.42, p.nose + 0.05);
  b.lineTo(p.bonnetZ, p.bonnet);
  b.lineTo(p.glassR + 0.05, p.waist);
  if (style === 'sedan') {
    b.lineTo(-L / 2 + 0.3, p.deck);
    b.quadraticCurveTo(-L / 2 + 0.02, p.deck - 0.02, -L / 2, p.deck - 0.28);
  } else {
    b.lineTo(-L / 2 + 0.06, p.deck);
    b.lineTo(-L / 2, p.deck - 0.3);
  }
  b.quadraticCurveTo(-L / 2 - 0.02, bot + 0.04, -L / 2 + 0.1, bot);
  const body = extrudeProfile(b, W, 0.1);

  // Glasshouse
  const c = new THREE.Shape();
  c.moveTo(p.glassR, p.waist - 0.02);
  c.lineTo(p.roofR, p.roof - 0.05);
  c.quadraticCurveTo((p.roofR + p.roofF) / 2, p.roof + 0.03, p.roofF, p.roof);
  c.lineTo(p.bonnetZ - 0.04, p.bonnet - 0.02);
  c.lineTo(p.glassR, p.waist - 0.02);
  const cabin = extrudeProfile(c, W - 0.2, 0.04);

  // Roof panel over the glass, and B pillars
  const r = new THREE.Shape();
  const rr = p.roofR + 0.04;
  const rf = p.roofF - 0.02;
  r.moveTo(rr, p.roof - 0.04);
  r.quadraticCurveTo((rr + rf) / 2, p.roof + 0.06, rf, p.roof + 0.02);
  r.lineTo(rf + 0.02, p.roof - 0.03);
  r.quadraticCurveTo((rr + rf) / 2, p.roof, rr, p.roof - 0.08);
  r.lineTo(rr, p.roof - 0.04);
  const roof = extrudeProfile(r, W - 0.16, 0.02);
  const pillarH = p.roof - p.waist - 0.02;
  const bpZ = (p.roofF + p.roofR) / 2 - 0.08;
  const paint = mergeGeometries([
    prep(body),
    prep(roof),
    prep(at(new THREE.BoxGeometry(W - 0.15, pillarH, 0.1), 0, p.waist + pillarH / 2, bpZ)),
    ...(style === 'suv' ? [prep(at(new THREE.BoxGeometry(W - 0.15, pillarH, 0.12), 0, p.waist + pillarH / 2, p.roofR + 0.35))] : []),
  ])!;

  // Trim: bumpers, grille, lamps, mirrors, sills (vertex coloured, one draw call)
  const dark = '#24272b';
  const parts: THREE.BufferGeometry[] = [
    prep(at(new THREE.BoxGeometry(W - 0.04, 0.16, 0.12), 0, bot + 0.1, L / 2 - 0.03), dark),
    prep(at(new THREE.BoxGeometry(W - 0.04, 0.16, 0.12), 0, bot + 0.1, -L / 2 + 0.04), dark),
    // Hexagonal-ish grille with a chrome surround (i40 / Corolla nose)
    prep(at(new THREE.BoxGeometry(0.8, 0.17, 0.04), 0, bot + 0.27, L / 2 - 0.0), '#aeb4bb'),
    prep(at(new THREE.BoxGeometry(0.74, 0.13, 0.04), 0, bot + 0.27, L / 2 + 0.012), '#121417'),
    prep(at(new THREE.BoxGeometry(0.09, 0.06, 0.03), 0, bot + 0.27, L / 2 + 0.03), '#d6dbe0'),
    // Side sills
    prep(at(new THREE.BoxGeometry(0.05, 0.1, 2 * axle - 2 * arch - 0.04), W / 2 - 0.02, bot + 0.04, 0), dark),
    prep(at(new THREE.BoxGeometry(0.05, 0.1, 2 * axle - 2 * arch - 0.04), -W / 2 + 0.02, bot + 0.04, 0), dark),
  ];
  for (const sx of [-1, 1]) {
    // Swept headlamps and wide tail lamps
    parts.push(prep(at(new THREE.BoxGeometry(0.46, 0.1, 0.18), sx * (W / 2 - 0.3), p.nose - 0.02, L / 2 - 0.16, -0.3), '#e9eef3'));
    parts.push(prep(at(new THREE.BoxGeometry(0.16, 0.06, 0.06), sx * (W / 2 - 0.12), p.nose - 0.06, L / 2 - 0.08), '#f5a623'));
    parts.push(prep(at(new THREE.BoxGeometry(0.5, 0.11, 0.06), sx * (W / 2 - 0.3), p.deck - 0.12, -L / 2 - 0.0), '#b3121c'));
    // Mirrors
    parts.push(prep(at(new THREE.BoxGeometry(0.15, 0.09, 0.08), sx * (W / 2 + 0.04), p.waist + 0.08, p.bonnetZ - 0.15), dark));
    // Door handles
    for (const dz of [0.15, -0.95]) parts.push(prep(at(new THREE.BoxGeometry(0.03, 0.03, 0.16), sx * (W / 2 + 0.005), p.waist - 0.1, dz), '#9aa1a8'));
  }
  const trim = mergeGeometries(parts)!;

  // Livery decals (both doors) as one geometry; uv kept.
  const decalW = style === 'sedan' ? 1.9 : 1.8;
  const decal = mergeGeometries([
    prep(at(new THREE.PlaneGeometry(decalW, 0.44), W / 2 + 0.012, p.waist - 0.33, -0.32, 0, Math.PI / 2), undefined, true),
    prep(at(new THREE.PlaneGeometry(decalW, 0.44), -W / 2 - 0.012, p.waist - 0.33, -0.32, 0, -Math.PI / 2), undefined, true),
  ])!;

  // Front plate uses the top half of the plate texture, rear the bottom half.
  const fp = new THREE.PlaneGeometry(0.52, 0.12);
  const fuv = fp.getAttribute('uv') as THREE.BufferAttribute;
  for (let i = 0; i < fuv.count; i++) fuv.setY(i, 0.5 + fuv.getY(i) * 0.5);
  const rp = new THREE.PlaneGeometry(0.52, 0.12);
  const ruv = rp.getAttribute('uv') as THREE.BufferAttribute;
  for (let i = 0; i < ruv.count; i++) ruv.setY(i, ruv.getY(i) * 0.5);
  const plate = mergeGeometries([
    prep(at(fp, 0, bot + 0.12, L / 2 + 0.095), undefined, true),
    prep(at(rp, 0, style === 'sedan' ? p.deck - 0.38 : bot + 0.32, -L / 2 - 0.035, 0, Math.PI), undefined, true),
  ])!;

  // Taxi roof sign: the LED face shows on both ends.
  const signBase = at(new THREE.BoxGeometry(0.56, 0.15, 0.18), 0, p.roof + 0.1, -0.1);
  const signFace = mergeGeometries([
    prep(at(new THREE.PlaneGeometry(0.5, 0.11), 0, p.roof + 0.1, -0.1 + 0.092), undefined, true),
    prep(at(new THREE.PlaneGeometry(0.5, 0.11), 0, p.roof + 0.1, -0.1 - 0.092, 0, Math.PI), undefined, true),
  ])!;

  return { p, paint, glass: prep(cabin), trim, decal, plate, signBase, signFace };
}

function getWheelGeo() {
  if (wheelGeo) return wheelGeo;
  const R = 0.33;
  const parts = [
    prep(new THREE.CylinderGeometry(R, R, 0.22, 18).rotateZ(Math.PI / 2), '#151515'),
    // Alloy rim on both faces with a dark hub cap and five spokes' worth of shading
    prep(new THREE.CylinderGeometry(0.22, 0.22, 0.235, 14).rotateZ(Math.PI / 2), '#b9bfc6'),
    prep(new THREE.CylinderGeometry(0.06, 0.06, 0.25, 8).rotateZ(Math.PI / 2), '#3a3f45'),
  ];
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2;
    parts.push(prep(new THREE.BoxGeometry(0.24, 0.05, 0.02).translate(0, 0.13, 0).rotateX(a), '#6b7178'));
  }
  wheelGeo = mergeGeometries(parts)!;
  return wheelGeo;
}

function getCommon() {
  return (common ??= {
    glass: new THREE.MeshStandardMaterial({ color: '#2b3d4f', roughness: 0.04, metalness: 0.75, envMapIntensity: 1.6, transparent: true, opacity: 0.93 }),
    trim: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.5, metalness: 0.25 }),
    wheel: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55, metalness: 0.35 }),
  });
}

function getPaint(color: string) {
  let m = paintMats.get(color);
  if (!m) {
    m = new THREE.MeshPhysicalMaterial({ color, roughness: 0.24, metalness: 0.35, clearcoat: 1, clearcoatRoughness: 0.08, envMapIntensity: 1.2 });
    paintMats.set(color, m);
  }
  return m;
}

const decalMat = (tex: THREE.Texture) =>
  new THREE.MeshStandardMaterial({ map: tex, transparent: true, roughness: 0.3, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 });

/**
 * Door livery. The canvas is drawn front-to-the-right for the car's right side; the left
 * side's plane faces the other way, so the swoosh mirrors naturally and the text still reads.
 */
function getDecal(livery: Exclude<CarLivery, 'private'>) {
  let m = decalMats.get(livery);
  if (m) return m;
  const tex = canvasTex(1024, 236, (ctx) => {
    ctx.clearRect(0, 0, 1024, 236);
    const font = (w: string, px: number) => `${w} ${px}px 'Arial', 'Helvetica Neue', sans-serif`;
    if (livery === 'cdg') {
      // "BOOK NOW" app panel on the rear door, wordmark with the orange swoosh on the front door.
      ctx.fillStyle = 'rgba(255,255,255,0.92)';
      ctx.beginPath();
      ctx.roundRect(40, 30, 120, 150, 14);
      ctx.fill();
      ctx.fillStyle = '#1f4fc4';
      ctx.fillRect(62, 60, 76, 48);
      ctx.fillStyle = '#ffffff';
      ctx.font = font('700', 26);
      ctx.textAlign = 'center';
      ctx.fillText('BOOK NOW', 100, 214);
      ctx.textAlign = 'left';
      ctx.textBaseline = 'alphabetic';
      ctx.font = font('600', 92);
      ctx.fillStyle = '#ffffff';
      ctx.fillText('Comfort', 230, 120);
      const w = ctx.measureText('Comfort').width;
      ctx.fillStyle = '#f26a21';
      ctx.fillText('DelGro', 230 + w + 4, 120);
      // swoosh: orange blade over a white one
      ctx.fillStyle = '#f26a21';
      ctx.beginPath();
      ctx.moveTo(500, 150);
      ctx.quadraticCurveTo(700, 128, 990, 140);
      ctx.lineTo(980, 156);
      ctx.quadraticCurveTo(720, 150, 520, 178);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.moveTo(540, 178);
      ctx.quadraticCurveTo(740, 154, 980, 160);
      ctx.lineTo(975, 170);
      ctx.quadraticCurveTo(760, 172, 560, 192);
      ctx.closePath();
      ctx.fill();
    } else if (livery === 'citycab') {
      ctx.fillStyle = '#1b3f94';
      ctx.font = font('900', 104);
      ctx.textAlign = 'center';
      ctx.fillText('CityCab', 540, 125);
      ctx.font = font('700', 46);
      ctx.fillText('6552 1111', 540, 195);
    } else if (livery === 'transcab') {
      ctx.fillStyle = '#ffffff';
      ctx.font = font('900', 100);
      ctx.textAlign = 'center';
      ctx.fillText('TRANS-CAB', 540, 125);
      ctx.font = font('700', 46);
      ctx.fillText('6555 3333', 540, 195);
    } else {
      ctx.fillStyle = '#16326e';
      ctx.font = font('800', 96);
      ctx.textAlign = 'center';
      ctx.fillText('PREMIER', 540, 120);
      ctx.fillStyle = '#c8161d';
      ctx.fillRect(250, 146, 580, 10);
      ctx.fillStyle = '#16326e';
      ctx.font = font('700', 42);
      ctx.fillText('6363 6888', 540, 205);
    }
  });
  m = decalMat(tex);
  decalMats.set(livery, m);
  return m;
}

/** Roof sign LED: green TAXI when free, red HIRED / BUSY otherwise. */
function getSign(sign: TaxiSign) {
  let m = signMats.get(sign);
  if (m) return m;
  const tex = canvasTex(256, 56, (ctx) => {
    ctx.fillStyle = '#0b0b0d';
    ctx.fillRect(0, 0, 256, 56);
    ctx.fillStyle = sign === 'TAXI' ? '#3cff6a' : '#ff2a2a';
    ctx.font = "900 44px 'Arial', sans-serif";
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(sign, 128, 30);
    // LED dot grid
    ctx.fillStyle = 'rgba(0,0,0,0.55)';
    for (let x = 0; x < 256; x += 4) ctx.fillRect(x, 0, 1, 56);
    for (let y = 0; y < 56; y += 4) ctx.fillRect(0, y, 256, 1);
  });
  m = new THREE.MeshBasicMaterial({ map: tex });
  signMats.set(sign, m);
  return m;
}

function plateTexture(text: string, style: 'black' | 'wy') {
  return canvasTex(256, 128, (ctx) => {
    const draw = (y: number, bg: string, fg: string) => {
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
    };
    if (style === 'wy') {
      draw(0, '#f7f7f5', '#111111'); // front
      draw(64, '#f6c915', '#111111'); // rear
    } else {
      draw(0, '#0b0b0c', '#ffffff');
      draw(64, '#0b0b0c', '#ffffff');
    }
  });
}

export function buildSedan(o: SedanOptions): SedanParts {
  const g = styleGeo.get(o.style) ?? buildStyle(o.style);
  styleGeo.set(o.style, g);
  const cm = getCommon();
  const taxi = o.livery !== 'private';
  const color = taxi ? FLEET_COLOR[o.livery as Exclude<CarLivery, 'private'>] : o.color ?? '#e5e7eb';
  const group = new THREE.Group();
  const detail: THREE.Object3D[] = [];
  const small: THREE.Object3D[] = [];
  const add = (geo: THREE.BufferGeometry, mat: THREE.Material, cast = false) => {
    const m = new THREE.Mesh(geo, mat);
    m.castShadow = cast;
    m.receiveShadow = true;
    group.add(m);
    return m;
  };
  add(g.paint, getPaint(color), true);
  add(g.glass, cm.glass, true);
  small.push(add(g.trim, cm.trim));
  if (taxi) {
    const d = add(g.decal, getDecal(o.livery as Exclude<CarLivery, 'private'>));
    d.renderOrder = 2;
    detail.push(d);
    // Trans-Cab: black roof over the red body
    if (o.livery === 'transcab') {
      const roof = new THREE.Mesh(new THREE.BoxGeometry(g.p.W - 0.3, 0.02, Math.abs(g.p.roofF - g.p.roofR) - 0.1), getPaint('#111214'));
      roof.position.set(0, g.p.roof + 0.025, (g.p.roofF + g.p.roofR) / 2 - 0.02);
      group.add(roof);
    }
    small.push(add(g.signBase, getPaint('#1a2a5e')));
    detail.push(add(g.signFace, getSign(o.sign ?? 'TAXI')));
  }
  detail.push(add(g.plate, new THREE.MeshBasicMaterial({ map: plateTexture(o.plate, o.plateStyle ?? 'black') })));

  const wheels: THREE.Object3D[] = [];
  const wg = getWheelGeo();
  const s = g.p.wheelR / 0.33;
  for (const z of [-g.p.axle, g.p.axle]) {
    for (const sx of [-1, 1]) {
      const w = new THREE.Mesh(wg, cm.wheel);
      w.scale.setScalar(s);
      w.castShadow = true;
      w.position.set(sx * (g.p.W / 2 - 0.14), g.p.wheelR, z);
      group.add(w);
      wheels.push(w);
    }
  }
  // Driver's door info for the engine's GTA-style entry (hinged door proxy in the paint colour).
  group.userData.zbDoorInfo = { halfW: g.p.W / 2, mat: getPaint(color), y0: g.p.bot + 0.06, y1: g.p.waist, roof: g.p.roof - 0.06 };
  return { group, wheels, detail, small, taxi };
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
  kind: 'sedan' | 'suv' | 'taxi' | 'exotic';
  opts?: SedanOptions;
  /** For exotics: the sports-car body colour. */
  color?: string;
}

/**
 * Chinatown traffic mix: mostly ComfortDelGro taxis and muted private saloons / SUVs,
 * the other taxi fleets now and then, and a rare exotic.
 */
export function fleetEntry(i: number): FleetEntry {
  const pattern: FleetEntry[] = [
    { kind: 'taxi', opts: { style: 'sedan', livery: 'cdg', plate: '', sign: 'HIRED' } },
    { kind: 'sedan', opts: { style: 'sedan', livery: 'private', color: '#f2f3f4', plate: '', plateStyle: 'black' } },
    { kind: 'suv', opts: { style: 'suv', livery: 'private', color: '#9aa0a6', plate: '', plateStyle: 'wy' } },
    { kind: 'taxi', opts: { style: 'sedan', livery: 'citycab', plate: '', sign: 'TAXI' } },
    { kind: 'sedan', opts: { style: 'sedan', livery: 'private', color: '#17181b', plate: '', plateStyle: 'black' } },
    { kind: 'taxi', opts: { style: 'sedan', livery: 'cdg', plate: '', sign: 'TAXI' } },
    { kind: 'suv', opts: { style: 'suv', livery: 'private', color: '#eceeef', plate: '', plateStyle: 'black' } },
    { kind: 'sedan', opts: { style: 'sedan', livery: 'private', color: '#5b6066', plate: '', plateStyle: 'wy' } },
    { kind: 'taxi', opts: { style: 'sedan', livery: 'transcab', plate: '', sign: 'BUSY' } },
    { kind: 'sedan', opts: { style: 'sedan', livery: 'private', color: '#b9bdc2', plate: '', plateStyle: 'black' } },
    { kind: 'taxi', opts: { style: 'sedan', livery: 'cdg', plate: '', sign: 'HIRED' } },
    { kind: 'exotic', color: '#c1121f' },
    { kind: 'taxi', opts: { style: 'sedan', livery: 'premier', plate: '', sign: 'TAXI' } },
    { kind: 'suv', opts: { style: 'suv', livery: 'private', color: '#2b2f36', plate: '', plateStyle: 'black' } },
  ];
  const e = pattern[i % pattern.length];
  if (!e.opts) return e;
  const taxiPre = ['SHA', 'SHB', 'SHC', 'SHD'][i % 4];
  return { ...e, opts: { ...e.opts, plate: sgPlate(i + 7, e.kind === 'taxi' ? taxiPre : undefined) } };
}

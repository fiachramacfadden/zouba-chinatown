// Low-poly procedural Singapore street cars: the ComfortDelGro Toyota Prius taxi (blue or yellow),
// and modern saloons / compact SUVs in muted private colours. Geometry and materials are shared
// across the whole fleet; each car is ~10 draw calls (paint, glass, trim, livery, plates,
// 4 wheels, roof sign).
import * as THREE from 'three';
import { mergeGeometries, mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

export type CarStyle = 'sedan' | 'suv' | 'prius';
export type CarLivery = 'private' | 'cdg' | 'cdg_yellow';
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
  noseTaper?: number;
  tumble?: number;
}

const PROFILES: Record<CarStyle, Profile> = {
  // Hyundai i40 / Toyota Corolla Altis proportions
  sedan: { L: 4.74, W: 1.82, bot: 0.28, wheelR: 0.33, axle: 1.39, nose: 0.76, bonnet: 0.93, bonnetZ: 0.98, waist: 0.98, deck: 1.04, tailZ: -2.05, roof: 1.46, roofF: 0.02, roofR: -1.0, glassR: -1.62 },
  // Honda Vezel / Toyota RAV4 proportions
  suv: { L: 4.55, W: 1.84, bot: 0.38, wheelR: 0.36, axle: 1.33, nose: 0.94, bonnet: 1.08, bonnetZ: 1.15, waist: 1.12, deck: 1.16, tailZ: -2.2, roof: 1.68, roofF: 0.35, roofR: -1.95, glassR: -2.15 },
  // Toyota Prius (XW50), the ComfortDelGro taxi
  prius: { L: 4.54, W: 1.76, bot: 0.25, wheelR: 0.31, axle: 1.35, nose: 0.76, bonnet: 0.97, bonnetZ: 1.1, waist: 1.0, deck: 1.1, tailZ: -2.2, roof: 1.52, roofF: 0.02, roofR: -0.82, glassR: -1.86, noseTaper: 0.17, tumble: 0.13 },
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
  cdg: '#1d6fe6',
  cdg_yellow: '#f5e400',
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
function extrudeProfile(shape: THREE.Shape, width: number, bevel: number, curveSegments = 6) {
  const g = new THREE.ExtrudeGeometry(shape, {
    depth: width - bevel * 2,
    bevelEnabled: bevel > 0,
    bevelThickness: bevel,
    bevelSize: Math.min(bevel, 0.03),
    bevelSegments: 2,
    curveSegments,
  });
  g.rotateY(-Math.PI / 2);
  g.translate((width - bevel * 2) / 2, 0, 0);
  g.computeVertexNormals();
  return g;
}

const smooth = (a: number, b: number, x: number) => {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

/**
 * Half-width scale at (y, z): rounded corners in plan at the nose and tail, and tumblehome
 * (the glasshouse leaning in) above the shoulder. Applied to the extruded side profiles.
 */
function taperAt(p: Profile, y: number, z: number) {
  const nose = 1 - (p.noseTaper ?? 0.1) * smooth(p.L / 2 - 0.75, p.L / 2 + 0.02, z) - 0.07 * smooth(p.L / 2 - 0.55, p.L / 2 + 0.02, -z);
  const shoulder = 1 - 0.05 * smooth(p.waist - 0.2, p.waist + 0.02, y);
  const tumble = 1 - (p.tumble ?? 0.2) * smooth(p.waist, p.roof, y);
  return nose * shoulder * tumble;
}

function taper(g: THREE.BufferGeometry, p: Profile, scale = 1) {
  const pos = g.getAttribute('position') as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) pos.setX(i, pos.getX(i) * taperAt(p, pos.getY(i), pos.getZ(i)) * scale);
  pos.needsUpdate = true;
  g.computeVertexNormals();
  return g;
}

/** A flat shape (x, y) in a plane facing +z, at depth z. */
function flat(points: [number, number][], z: number, color: string) {
  const s = new THREE.Shape(points.map(([x, y]) => new THREE.Vector2(x, y)));
  return prep(new THREE.ShapeGeometry(s).translate(0, 0, z), color);
}

function buildStyle(style: CarStyle): StyleGeo {
  if (style === 'prius') return buildPrius();
  const p = PROFILES[style];
  const { L, W, bot, wheelR: R, axle } = p;
  const arch = R + 0.09;
  const F = L / 2;
  const sedan = style === 'sedan';

  // Lower body: low nose, bonnet curving up to the screen, shoulder rising to a high short boot.
  const b = new THREE.Shape();
  b.moveTo(-F + 0.08, bot);
  b.lineTo(-axle - arch, bot);
  b.absarc(-axle, R + 0.02, arch, Math.PI, 0, true);
  b.lineTo(axle - arch, bot);
  b.absarc(axle, R + 0.02, arch, Math.PI, 0, true);
  b.lineTo(F - 0.12, bot);
  b.quadraticCurveTo(F + 0.02, bot + 0.02, F, bot + 0.22);
  b.quadraticCurveTo(F - 0.01, p.nose - 0.06, F - 0.16, p.nose);
  b.quadraticCurveTo((F + p.bonnetZ) / 2, p.bonnet - 0.02, p.bonnetZ, p.bonnet);
  b.lineTo(p.glassR - 0.05, p.waist);
  if (sedan) {
    b.quadraticCurveTo(-F + 0.5, p.deck + 0.02, -F + 0.12, p.deck);
    b.quadraticCurveTo(-F - 0.01, p.deck - 0.04, -F, p.deck - 0.24);
  } else {
    b.lineTo(-F + 0.08, p.deck);
    b.quadraticCurveTo(-F, p.deck - 0.02, -F, p.deck - 0.24);
  }
  b.quadraticCurveTo(-F - 0.02, bot + 0.06, -F + 0.08, bot);
  const body = taper(extrudeProfile(b, W, 0.09), p);

  // Continuous tinted glasshouse: raked screen, coupe-like roof arc, fast rear screen.
  const roofCurve = sedan
    ? new THREE.CubicBezierCurve(new THREE.Vector2(p.roofF, p.roof - 0.03), new THREE.Vector2(p.roofF - 0.45, p.roof + 0.05), new THREE.Vector2(p.roofR + 0.1, p.roof + 0.02), new THREE.Vector2(p.roofR - 0.25, p.roof - 0.12))
    : new THREE.CubicBezierCurve(new THREE.Vector2(p.roofF, p.roof - 0.03), new THREE.Vector2(p.roofF - 0.6, p.roof + 0.03), new THREE.Vector2(p.roofR + 0.5, p.roof + 0.03), new THREE.Vector2(p.roofR, p.roof - 0.05));
  const top = roofCurve.getPoints(12);
  const c = new THREE.Shape();
  c.moveTo(p.bonnetZ - 0.02, p.bonnet - 0.03);
  for (const v of top) c.lineTo(v.x, v.y);
  if (sedan) c.quadraticCurveTo(p.glassR + 0.1, p.waist + 0.16, p.glassR - 0.06, p.waist - 0.02);
  else c.lineTo(p.glassR, p.waist - 0.02);
  c.lineTo(p.bonnetZ - 0.02, p.bonnet - 0.03);
  const cabin = taper(extrudeProfile(c, W - 0.08, 0.04), p);

  // Painted roof skin a touch above the glass, stopping short of the screens.
  const r = new THREE.Shape();
  const skin = top.slice(2, sedan ? 11 : 12);
  r.moveTo(skin[0].x, skin[0].y + 0.004);
  for (const v of skin) r.lineTo(v.x, v.y + 0.022);
  for (const v of [...skin].reverse()) r.lineTo(v.x, v.y - 0.03);
  const roof = taper(extrudeProfile(r, W - 0.06, 0.02), p, 1.01);
  const paint = mergeGeometries([prep(body), prep(roof)])!;

  // Trim (vertex coloured): hex grille, swept lamps, LED strips, fogs, wide tails, mirrors,
  // handles, chrome window line, sills.
  const chrome = '#c9ced4';
  const dkChrome = '#3b4046';
  const black = '#0d0f11';
  const fz = F + 0.034; // in front of the bevelled nose
  const parts: THREE.BufferGeometry[] = [
    flat([[-0.47, 0.64], [0.47, 0.64], [0.56, 0.47], [0.4, 0.31], [-0.4, 0.31], [-0.56, 0.47]], fz, dkChrome),
    flat([[-0.43, 0.61], [0.43, 0.61], [0.51, 0.47], [0.37, 0.335], [-0.37, 0.335], [-0.51, 0.47]], fz + 0.006, black),
    // lower intake + fog lamp recesses
    prep(at(new THREE.BoxGeometry(1.2, 0.07, 0.05), 0, bot + 0.05, F + 0.0), black),
  ];
  for (let i = 0; i < 3; i++) parts.push(prep(at(new THREE.BoxGeometry(0.86 - i * 0.06, 0.012, 0.012), 0, 0.42 + i * 0.07, fz + 0.012), dkChrome));
  for (const sx of [-1, 1]) {
    // Thin, angular headlamp swept back round the corner, LED strip under it.
    const hl = new THREE.BoxGeometry(0.56, 0.1, 0.36);
    hl.rotateZ(sx * 0.12);
    hl.rotateY(sx * 0.5);
    parts.push(prep(at(hl, sx * (W / 2 - 0.27), p.nose - 0.08, F - 0.17), '#e3e9f0'));
    const inner = new THREE.BoxGeometry(0.18, 0.05, 0.02);
    inner.rotateY(sx * 0.45);
    parts.push(prep(at(inner, sx * (W / 2 - 0.32), p.nose - 0.08, F + 0.0), '#5b636c'));
    const led = new THREE.BoxGeometry(0.4, 0.016, 0.3);
    led.rotateY(sx * 0.5);
    parts.push(prep(at(led, sx * (W / 2 - 0.27), p.nose - 0.14, F - 0.16), '#ffffff'));
    parts.push(prep(at(new THREE.BoxGeometry(0.2, 0.09, 0.04), sx * 0.6, bot + 0.08, F + 0.0), black));
    parts.push(prep(at(new THREE.CircleGeometry(0.035, 10), sx * 0.6, bot + 0.08, F + 0.022), '#f4f1e4'));
    // Wide tail lamps wrapping the rear corners
    const tl = new THREE.BoxGeometry(0.62, 0.12, 0.2);
    tl.rotateY(-sx * 0.35);
    parts.push(prep(at(tl, sx * (W / 2 - 0.33), p.deck - 0.13, -F + 0.05), '#a50f18'));
    // Mirrors on the doors at the A pillar, door handles, sills, chrome waist line
    parts.push(prep(at(new THREE.BoxGeometry(0.2, 0.11, 0.1), sx * (W / 2 + 0.03), p.waist + 0.07, p.bonnetZ - 0.22), black));
    parts.push(prep(at(new THREE.BoxGeometry(0.03, 0.02, 0.06), sx * (W / 2 - 0.05), p.waist + 0.02, p.bonnetZ - 0.16), black));
    for (const dz of [0.25, -0.85]) parts.push(prep(at(new THREE.BoxGeometry(0.03, 0.035, 0.17), sx * (W / 2 * taperAt(p, p.waist - 0.11, dz) + 0.008), p.waist - 0.11, dz), chrome));
    parts.push(prep(at(new THREE.BoxGeometry(0.03, 0.08, 2 * axle - 2 * arch - 0.06), sx * (W / 2 - 0.03), bot + 0.04, 0), black));
    const wl = Math.abs(p.bonnetZ - p.glassR) - 0.15;
    const wz = (p.bonnetZ + p.glassR) / 2;
    parts.push(prep(at(new THREE.BoxGeometry(0.025, 0.02, wl), sx * (W / 2 * taperAt(p, p.waist + 0.01, wz) - 0.015), p.waist + 0.01, wz), chrome));
    // chrome line over the side windows, following the roof
    const pts = top.slice(1, 12).map((v) => new THREE.Vector3(sx * ((W - 0.08) / 2 * taperAt(p, v.y - 0.06, v.x) + 0.004), v.y - 0.06, v.x));
    parts.push(prep(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 16, 0.012, 4), chrome));
    // B pillar (black)
    const bz = (p.roofF + p.roofR) / 2 - 0.05;
    parts.push(prep(at(new THREE.BoxGeometry(0.02, p.roof - p.waist - 0.12, 0.09), sx * ((W - 0.08) / 2 * taperAt(p, (p.roof + p.waist) / 2, bz) + 0.006), (p.roof + p.waist) / 2 - 0.04, bz), black));
  }
  const trim = mergeGeometries(parts)!;

  // Livery decals (both doors) as one geometry. Each side reads its own half of the canvas.
  const decalW = sedan ? 1.95 : 1.85;
  const side = (sx: number) => {
    const g = new THREE.PlaneGeometry(decalW, 0.44);
    const uv = g.getAttribute('uv') as THREE.BufferAttribute;
    for (let i = 0; i < uv.count; i++) uv.setX(i, uv.getX(i) * 0.5 + (sx > 0 ? 0.5 : 0));
    return prep(at(g, sx * (W / 2 + 0.006), p.waist - 0.36, -0.3, 0, sx * Math.PI / 2), undefined, true);
  };
  const decal = mergeGeometries([side(1), side(-1)])!;

  // Front plate uses the top half of the plate texture, rear the bottom half.
  const fp = new THREE.PlaneGeometry(0.52, 0.12);
  const fuv = fp.getAttribute('uv') as THREE.BufferAttribute;
  for (let i = 0; i < fuv.count; i++) fuv.setY(i, 0.5 + fuv.getY(i) * 0.5);
  const rp = new THREE.PlaneGeometry(0.52, 0.12);
  const ruv = rp.getAttribute('uv') as THREE.BufferAttribute;
  for (let i = 0; i < ruv.count; i++) ruv.setY(i, ruv.getY(i) * 0.5);
  const plate = mergeGeometries([
    prep(at(fp, 0, 0.4, F + 0.065), undefined, true),
    prep(at(rp, 0, sedan ? p.deck - 0.36 : bot + 0.34, -F - 0.05, 0, Math.PI), undefined, true),
  ])!;

  // Taxi roof sign: dark housing, LED face on both ends.
  const sy = p.roof + 0.09;
  const sz = (p.roofF + p.roofR) / 2 + 0.1;
  const signBase = at(new THREE.BoxGeometry(0.6, 0.15, 0.2), 0, sy, sz);
  const signFace = mergeGeometries([
    prep(at(new THREE.PlaneGeometry(0.54, 0.11), 0, sy + 0.005, sz + 0.102), undefined, true),
    prep(at(new THREE.PlaneGeometry(0.54, 0.11), 0, sy + 0.005, sz - 0.102, 0, Math.PI), undefined, true),
  ])!;

  return { p, paint, glass: prep(cabin), trim, decal, plate, signBase, signFace };
}

/**
 * 4th-generation Toyota Prius (the ComfortDelGro taxi): low pointed nose and wedge bonnet,
 * very raked screen into an arched roof peaking over the B pillar, long fastback hatch with a
 * spoiler lip, cut-off Kammback tail. Boomerang headlamps, vertical fog slashes, big black intake.
 */
function buildPrius(): StyleGeo {
  const p = PROFILES.prius;
  const { L, W, bot, wheelR: R, axle } = p;
  const arch = R + 0.09;
  const F = L / 2;

  const b = new THREE.Shape();
  b.moveTo(-F + 0.06, bot);
  b.lineTo(-axle - arch, bot);
  b.absarc(-axle, R + 0.02, arch, Math.PI, 0, true);
  b.lineTo(axle - arch, bot);
  b.absarc(axle, R + 0.02, arch, Math.PI, 0, true);
  b.lineTo(F - 0.1, bot);
  b.quadraticCurveTo(F - 0.01, bot + 0.0, F + 0.0, bot + 0.12); // full-height bumper face
  b.quadraticCurveTo(F + 0.05, 0.42, F + 0.04, 0.56); // pointed nose
  b.quadraticCurveTo(F + 0.02, 0.69, F - 0.24, p.nose);
  b.quadraticCurveTo(F - 0.8, p.nose + 0.12, p.bonnetZ, p.bonnet); // wedge bonnet
  b.lineTo(p.glassR - 0.02, p.deck - 0.01); // rising beltline
  b.lineTo(-F + 0.2, p.deck + 0.01);
  b.quadraticCurveTo(-F + 0.04, p.deck + 0.06, -F - 0.02, p.deck + 0.05); // spoiler lip
  b.lineTo(-F, p.deck - 0.07);
  b.lineTo(-F - 0.01, 0.5); // Kammback
  b.quadraticCurveTo(-F, bot + 0.03, -F + 0.06, bot);
  // Smooth-shaded shell: weld the extrusion's vertices so the curved nose and bonnet don't facet.
  let body = taper(extrudeProfile(b, W, 0.09, 14), p);
  body.deleteAttribute('uv');
  body.deleteAttribute('normal');
  body = mergeVertices(body, 1e-4);
  body.computeVertexNormals();

  // Drape thin parts (lamps, intake, slashes) onto the shell by ray-casting against it.
  const shell = new THREE.Mesh(body, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }));
  shell.updateMatrixWorld(true);
  const rc = new THREE.Raycaster();
  const v3 = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
  const project = (pt: THREE.Vector3, out: THREE.Vector3) => {
    const d = out.clone().normalize();
    rc.set(pt.clone().addScaledVector(d, 0.6), d.clone().negate());
    const h = rc.intersectObject(shell)[0];
    if (!h) return { p: pt.clone(), n: d };
    const n = h.face!.normal.clone();
    if (n.dot(d) < 0) n.negate();
    return { p: h.point, n };
  };
  /** A ribbon following `path` over the shell, `width(t)` wide, lifted `lift` off the paint. */
  const ribbon = (path: THREE.Vector3[], out: THREE.Vector3, width: (t: number) => number, color: string, lift = 0.006) => {
    const pts = path.map((q) => project(q, out));
    const pos: number[] = [];
    const nor: number[] = [];
    const L2: THREE.Vector3[] = [];
    const R2: THREE.Vector3[] = [];
    pts.forEach((s0, i) => {
      const a = pts[Math.max(0, i - 1)].p, bb = pts[Math.min(pts.length - 1, i + 1)].p;
      const tan = bb.clone().sub(a).normalize();
      const sideV = new THREE.Vector3().crossVectors(s0.n, tan).normalize();
      const w = width(i / (pts.length - 1)) / 2;
      const base = s0.p.clone().addScaledVector(s0.n, lift);
      L2.push(base.clone().addScaledVector(sideV, w));
      R2.push(base.clone().addScaledVector(sideV, -w));
    });
    for (let i = 0; i < pts.length - 1; i++) {
      const quad = [L2[i], R2[i], L2[i + 1], R2[i], R2[i + 1], L2[i + 1]];
      const ns = [pts[i].n, pts[i].n, pts[i + 1].n, pts[i].n, pts[i + 1].n, pts[i + 1].n];
      // keep the outward winding
      const e1 = R2[i].clone().sub(L2[i]), e2 = L2[i + 1].clone().sub(L2[i]);
      const flip = new THREE.Vector3().crossVectors(e1, e2).dot(pts[i].n) < 0;
      const order = flip ? [0, 2, 1, 3, 5, 4] : [0, 1, 2, 3, 4, 5];
      for (const k of order) {
        pos.push(quad[k].x, quad[k].y, quad[k].z);
        nor.push(ns[k].x, ns[k].y, ns[k].z);
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
    return prep(g, color);
  };
  const curve = (...q: THREE.Vector3[]) => new THREE.CatmullRomCurve3(q).getPoints(14);

  // Glasshouse: straight raked screen, arched roof (peak over the B pillar), fastback hatch glass.
  const roofCurve = new THREE.CubicBezierCurve(
    new THREE.Vector2(p.roofF, p.roof - 0.04),
    new THREE.Vector2(p.roofF - 0.35, p.roof + 0.04),
    new THREE.Vector2(p.roofR + 0.35, p.roof + 0.03),
    new THREE.Vector2(p.roofR, p.roof - 0.05),
  );
  const hatch = new THREE.QuadraticBezierCurve(new THREE.Vector2(p.roofR, p.roof - 0.05), new THREE.Vector2(p.roofR - 0.45, p.roof - 0.17), new THREE.Vector2(p.glassR + 0.02, p.deck + 0.0));
  const top = [...roofCurve.getPoints(10), ...hatch.getPoints(6).slice(1)];
  const c = new THREE.Shape();
  c.moveTo(p.bonnetZ - 0.02, p.bonnet - 0.03);
  for (const v of top) c.lineTo(v.x, v.y);
  c.lineTo(p.glassR + 0.04, p.deck - 0.04);
  c.lineTo(p.bonnetZ - 0.02, p.bonnet - 0.03);
  const cabin = taper(extrudeProfile(c, W - 0.08, 0.04), p);

  // Painted roof skin over the arch only.
  const skin = roofCurve.getPoints(10).slice(1, 10);
  const r = new THREE.Shape();
  r.moveTo(skin[0].x, skin[0].y);
  for (const v of skin) r.lineTo(v.x, v.y + 0.022);
  for (const v of [...skin].reverse()) r.lineTo(v.x, v.y - 0.03);
  const roof = taper(extrudeProfile(r, W - 0.06, 0.02), p, 1.01);
  // Body-colour door mirrors
  const mirrors = [-1, 1].map((sx) => prep(at(new THREE.BoxGeometry(0.17, 0.1, 0.11), sx * (W / 2 + 0.06), p.bonnet + 0.08, p.bonnetZ - 0.3)));
  const paint = mergeGeometries([prep(body), prep(roof), ...mirrors])!;

  const black = '#0b0c0e';
  const chrome = '#c9ced4';
  const fwd = v3(0, 0.15, 1);
  const badge = project(v3(0, 0.6, F), fwd);
  const disc = (r: number, color: string, lift: number) =>
    prep(new THREE.CircleGeometry(r, 18).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(v3(0, 0, 1), badge.n)).translate(badge.p.x + badge.n.x * lift, badge.p.y + badge.n.y * lift, badge.p.z + badge.n.z * lift), color);
  const parts: THREE.BufferGeometry[] = [
    // Large black lower intake spanning the bumper, and the slim slot under the badge
    ribbon(curve(v3(-0.66, 0.36, F), v3(0, 0.355, F), v3(0.66, 0.36, F)), v3(0, 0, 1), (t) => 0.24 - 0.08 * Math.abs(t * 2 - 1) ** 3, black),
    ribbon(curve(v3(-0.42, 0.52, F), v3(0, 0.515, F), v3(0.42, 0.52, F)), fwd, (t) => 0.04 - 0.02 * Math.abs(t * 2 - 1) ** 2, black),
    // Toyota badge on the nose
    disc(0.06, chrome, 0.008),
    disc(0.045, '#24539a', 0.011),
  ];
  for (const sx of [-1, 1]) {
    // Boomerang headlamp: from beside the badge out to the corner, then swept back along the
    // bonnet edge toward the A pillar. Chrome housing, clear lens, LED strip under it.
    const out = v3(sx * 0.55, 0.75, 0.6);
    const lampPath = curve(v3(sx * 0.2, 0.61, F), v3(sx * 0.46, 0.66, F - 0.06), v3(sx * 0.68, 0.72, F - 0.3), v3(sx * 0.7, 0.8, F - 0.6), v3(sx * 0.66, 0.86, F - 0.85));
    const wHouse = (t: number) => 0.04 + 0.15 * Math.sin(Math.min(1, t * 1.45) * Math.PI * 0.75) * (1 - t * 0.6);
    parts.push(ribbon(lampPath, out, (t) => wHouse(t) + 0.025, '#2e343b', 0.005));
    parts.push(ribbon(lampPath, out, wHouse, '#aeb8c3', 0.009));
    // dark projector band inside the clear lens
    parts.push(ribbon(lampPath.slice(4, 12), out, (t) => 0.06 * Math.sin(t * Math.PI) + 0.01, '#39414b', 0.011));
    parts.push(ribbon(lampPath.slice(2, 13), out, (t) => 0.018 * Math.sin(t * Math.PI) + 0.006, '#f6f9ff', 0.013));
    // Vertical fog-lamp slash in each bumper corner (black surround, lamp inside)
    const fogOut = v3(sx * 0.75, 0, 0.66);
    const fogPath = curve(v3(sx * 0.6, 0.56, F - 0.05), v3(sx * 0.66, 0.45, F - 0.12), v3(sx * 0.7, 0.32, F - 0.2));
    parts.push(ribbon(fogPath, fogOut, (t) => 0.06 + 0.03 * Math.sin(t * Math.PI), black, 0.006));
    parts.push(ribbon(fogPath.slice(2, 13), fogOut, (t) => 0.02 + 0.02 * Math.sin(t * Math.PI), '#eef3fb', 0.01));
    // Kammback tail lamps: tall red blades on the tail corners and a bar under the spoiler.
    const tl = new THREE.BoxGeometry(0.08, 0.36, 0.2);
    tl.rotateY(-sx * 0.5);
    parts.push(prep(at(tl, sx * (W / 2 - 0.12), 0.8, -F + 0.04), '#b0101a'));
    parts.push(prep(at(new THREE.BoxGeometry(0.45, 0.05, 0.05), sx * 0.5, p.deck - 0.1, -F - 0.02), '#b0101a'));
    // Mirrors, door handles, black sills
    parts.push(prep(at(new THREE.BoxGeometry(0.06, 0.05, 0.12), sx * (W / 2 - 0.0), p.bonnet + 0.04, p.bonnetZ - 0.28), black));
    for (const dz of [0.15, -0.95]) parts.push(prep(at(new THREE.BoxGeometry(0.03, 0.035, 0.16), sx * (W / 2 * taperAt(p, 0.86, dz) + 0.008), 0.86, dz), '#d0d4d8'));
    parts.push(prep(at(new THREE.BoxGeometry(0.03, 0.08, 2 * axle - 2 * arch - 0.06), sx * (W / 2 - 0.03), bot + 0.04, 0), black));
    // Black window frames: over the side glass, along the beltline, A pillar; B and C pillars
    const off = (y: number, z: number) => sx * ((W - 0.08) / 2 * taperAt(p, y, z) + 0.005);
    const tp = top.slice(0, top.length - 1).map((v) => new THREE.Vector3(off(v.y - 0.035, v.x), v.y - 0.035, v.x));
    parts.push(prep(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([new THREE.Vector3(off(p.bonnet, p.bonnetZ - 0.05), p.bonnet + 0.0, p.bonnetZ - 0.05), ...tp]), 20, 0.02, 4), black));
    const belt = [new THREE.Vector3(off(p.bonnet, p.bonnetZ - 0.1), p.bonnet + 0.01, p.bonnetZ - 0.1), new THREE.Vector3(off(p.deck - 0.03, p.glassR + 0.1), p.deck - 0.03, p.glassR + 0.1)];
    parts.push(prep(new THREE.TubeGeometry(new THREE.LineCurve3(belt[0], belt[1]), 1, 0.022, 4), black));
    for (const [z, wd] of [[-0.3, 0.1], [-1.22, 0.12]] as const) {
      const y0 = p.bonnet + (p.deck - p.bonnet) * ((p.bonnetZ - z) / (p.bonnetZ - p.glassR));
      const yTop = z > -1 ? p.roof - 0.06 : hatch.getPoint(0.45).y - 0.04;
      const h = yTop - y0;
      parts.push(prep(at(new THREE.BoxGeometry(0.02, h, wd), off(y0 + h / 2, z), y0 + h / 2, z), black));
    }
  }
  const trim = mergeGeometries(parts)!;

  // Door livery, each side reading its own half of the canvas.
  const side = (sx: number) => {
    const g = new THREE.PlaneGeometry(2.2, 0.5);
    const uv = g.getAttribute('uv') as THREE.BufferAttribute;
    for (let i = 0; i < uv.count; i++) uv.setX(i, uv.getX(i) * 0.5 + (sx > 0 ? 0.5 : 0));
    return prep(at(g, sx * (W / 2 + 0.006), 0.6, -0.28, 0, sx * Math.PI / 2), undefined, true);
  };
  const decal = mergeGeometries([side(1), side(-1)])!;

  const fp = new THREE.PlaneGeometry(0.52, 0.12);
  const fuv = fp.getAttribute('uv') as THREE.BufferAttribute;
  for (let i = 0; i < fuv.count; i++) fuv.setY(i, 0.5 + fuv.getY(i) * 0.5);
  const rp = new THREE.PlaneGeometry(0.52, 0.12);
  const ruv = rp.getAttribute('uv') as THREE.BufferAttribute;
  for (let i = 0; i < ruv.count; i++) ruv.setY(i, ruv.getY(i) * 0.5);
  const plate = mergeGeometries([
    prep(at(fp, 0, 0.375, project(v3(0, 0.375, F), v3(0, 0, 1)).p.z + 0.022), undefined, true),
    prep(at(rp, 0, 0.6, -F - 0.05, 0, Math.PI), undefined, true),
  ])!;

  // Slim roof sign in the body colour, LED face on both ends.
  const sy = p.roof + 0.065;
  const sz = -0.32;
  const signBase = at(new THREE.BoxGeometry(0.62, 0.12, 0.2), 0, sy + 0.01, sz);
  const signFace = mergeGeometries([
    prep(at(new THREE.PlaneGeometry(0.56, 0.09), 0, sy + 0.01, sz + 0.102), undefined, true),
    prep(at(new THREE.PlaneGeometry(0.56, 0.09), 0, sy + 0.01, sz - 0.102, 0, Math.PI), undefined, true),
  ])!;

  return { p, paint, glass: prep(cabin), trim, decal, plate, signBase, signFace };
}

/** 17" five-twin-spoke alloy: tyre with sidewalls, rim lip, ten spokes over a dark barrel, centre cap. */
function getWheelGeo() {
  if (wheelGeo) return wheelGeo;
  const R = 0.33;
  const parts: THREE.BufferGeometry[] = [prep(new THREE.CylinderGeometry(R, R, 0.22, 20, 1, true).rotateZ(Math.PI / 2), '#141414')];
  for (const sx of [-1, 1]) {
    const face = (g: THREE.BufferGeometry, x: number, color: string) => parts.push(prep(g.rotateY(sx * Math.PI / 2).translate(sx * x, 0, 0), color));
    face(new THREE.RingGeometry(0.235, R, 20), 0.11, '#202020'); // sidewall
    face(new THREE.CircleGeometry(0.235, 18), 0.07, '#1c1f22'); // barrel
    face(new THREE.RingGeometry(0.205, 0.235, 18), 0.113, '#cfd4d9'); // rim lip
    face(new THREE.CircleGeometry(0.06, 10), 0.118, '#cfd4d9'); // centre cap
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2 + (i % 2 ? 0.12 : -0.12) * 0;
      const spoke = new THREE.BoxGeometry(0.03, 0.155, 0.032).translate(0, 0.13, 0).rotateX(a + (i % 2 ? 0.1 : -0.1));
      parts.push(prep(spoke.translate(sx * 0.1, 0, 0), '#c3c8ce'));
    }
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
  const yellow = livery === 'cdg_yellow';
  const word = yellow ? '#1b3e9a' : '#ffffff';
  const zigBlue = '#2167d8';
  // Two layouts side by side: [0, 1024) for the right side (canvas left = rear),
  // [1024, 2048) for the left side (canvas left = front). 2.2 m x 0.5 m of door.
  const tex = canvasTex(2048, 232, (ctx) => {
    ctx.clearRect(0, 0, 2048, 232);
    const font = (w: string, px: number) => `${w} ${px}px 'Arial', 'Helvetica Neue', sans-serif`;
    for (const [ox, frontRight] of [[0, true], [1024, false]] as const) {
      ctx.save();
      ctx.translate(ox, 0);
      // Rear door: rounded-square blue "zig" app tile, BOOK NOW, store badges.
      const tx = frontRight ? 150 : 740;
      ctx.fillStyle = zigBlue;
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = yellow ? 0 : 5;
      ctx.beginPath();
      ctx.roundRect(tx, 12, 96, 120, 18);
      ctx.fill();
      if (!yellow) ctx.stroke();
      ctx.fillStyle = '#ffffff';
      ctx.font = font('900', 46);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('zig', tx + 48, 74);
      ctx.fillStyle = word;
      ctx.font = font('700', 25);
      ctx.fillText('BOOK NOW', tx + 48, 160);
      for (let i = 0; i < 2; i++) {
        const bx = tx + 112, by = 36 + i * 36;
        ctx.fillStyle = '#111111';
        ctx.beginPath();
        ctx.roundRect(bx, by, 74, 28, 5);
        ctx.fill();
        ctx.fillStyle = '#ffffff';
        ctx.font = font('600', 12);
        ctx.textAlign = 'left';
        ctx.fillText(i ? '▶ Google Play' : ' App Store', bx + 6, by + 15, 64);
        ctx.textAlign = 'center';
      }
      // Front door: COMFORTDELGRO wordmark with the orange/red swoosh underline.
      const wx = frontRight ? 470 : 70;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'alphabetic';
      ctx.font = font('600', 56);
      ctx.fillStyle = word;
      ctx.fillText('COMFORT', wx, 100);
      const w1 = ctx.measureText('COMFORT').width;
      ctx.fillStyle = yellow ? '#e0322a' : '#f05a3a';
      ctx.font = font('600', 56);
      ctx.fillText('DELGRO', wx + w1 + 2, 100);
      const end = wx + w1 + 2 + ctx.measureText('DELGRO').width;
      ctx.fillStyle = '#f07a1e';
      ctx.beginPath();
      ctx.moveTo(wx + w1 - 40, 118);
      ctx.quadraticCurveTo(wx + w1 + 80, 108, end, 106);
      ctx.lineTo(end - 6, 120);
      ctx.quadraticCurveTo(wx + w1 + 90, 124, wx + w1 - 20, 140);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = yellow ? '#1b3e9a' : '#ffffff';
      ctx.beginPath();
      ctx.moveTo(wx + w1 + 0, 140);
      ctx.quadraticCurveTo(wx + w1 + 110, 126, end - 10, 124);
      ctx.lineTo(end - 14, 132);
      ctx.quadraticCurveTo(wx + w1 + 120, 138, wx + w1 + 20, 150);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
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
  const tex = canvasTex(256, 48, (ctx) => {
    ctx.fillStyle = '#0b0b0d';
    ctx.fillRect(0, 0, 256, 48);
    ctx.fillStyle = sign === 'TAXI' ? '#38ff72' : '#ff2a22';
    ctx.font = "900 38px 'Arial', sans-serif";
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(sign, 128, 26);
    ctx.fillStyle = 'rgba(0,0,0,0.55)';
    for (let x = 0; x < 256; x += 4) ctx.fillRect(x, 0, 1, 48);
    for (let y = 0; y < 48; y += 4) ctx.fillRect(0, y, 256, 1);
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
    small.push(add(g.signBase, getPaint(color))); // slim sign box in the body colour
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
      // Steer about the car's vertical axis, then roll: front wheels turn with the steering.
      w.rotation.order = 'YXZ';
      w.userData.front = z > 0;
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
    { kind: 'taxi', opts: { style: 'prius', livery: 'cdg', plate: '', sign: 'HIRED' } },
    { kind: 'sedan', opts: { style: 'sedan', livery: 'private', color: '#f2f3f4', plate: '', plateStyle: 'black' } },
    { kind: 'suv', opts: { style: 'suv', livery: 'private', color: '#9aa0a6', plate: '', plateStyle: 'wy' } },
    { kind: 'taxi', opts: { style: 'prius', livery: 'cdg_yellow', plate: '', sign: 'TAXI' } },
    { kind: 'sedan', opts: { style: 'sedan', livery: 'private', color: '#17181b', plate: '', plateStyle: 'black' } },
    { kind: 'taxi', opts: { style: 'prius', livery: 'cdg', plate: '', sign: 'TAXI' } },
    { kind: 'suv', opts: { style: 'suv', livery: 'private', color: '#eceeef', plate: '', plateStyle: 'black' } },
    { kind: 'sedan', opts: { style: 'sedan', livery: 'private', color: '#5b6066', plate: '', plateStyle: 'wy' } },
    { kind: 'taxi', opts: { style: 'prius', livery: 'cdg', plate: '', sign: 'BUSY' } },
    { kind: 'sedan', opts: { style: 'sedan', livery: 'private', color: '#b9bdc2', plate: '', plateStyle: 'black' } },
    { kind: 'taxi', opts: { style: 'prius', livery: 'cdg_yellow', plate: '', sign: 'HIRED' } },
    { kind: 'exotic', color: '#c1121f' },
    { kind: 'taxi', opts: { style: 'prius', livery: 'cdg', plate: '', sign: 'TAXI' } },
    { kind: 'suv', opts: { style: 'suv', livery: 'private', color: '#2b2f36', plate: '', plateStyle: 'black' } },
  ];
  const e = pattern[i % pattern.length];
  if (!e.opts) return e;
  const taxiPre = ['SHA', 'SHB', 'SHC', 'SH'][i % 4];
  return { ...e, opts: { ...e.opts, plate: sgPlate(i + 7, e.kind === 'taxi' ? taxiPre : undefined) } };
}

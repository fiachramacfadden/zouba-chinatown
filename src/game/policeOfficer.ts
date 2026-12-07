/**
 * Singapore Police Force frontline officer kit for the Ready Player Me rigs (chaos.ts officers).
 *
 * Reference (public SPF material, studied not copied): the dark police-blue operational uniform
 * introduced in 2018 (short-sleeved shirt with two flapped chest pockets, POLICE embroidered over
 * the name tag, shoulder epaulettes with rank slides, unit patch on the left sleeve, matching
 * trousers, black boots), the black duty belt (pistol holster on the strong side, yellow TASER on
 * the support side, extendable baton, radio, handcuff and spray pouches), the body-worn camera on
 * the chest, a shoulder radio mic, the dark blue peak cap with black peak, and the fluorescent
 * vest with silver bands and POLICE across the back worn at traffic incidents. No SPF crest or logo
 * artwork: the sleeve patch and cap badge are plain stylised shapes.
 *
 * Every piece is placed by ray casting the officer's own (skinned, bind pose) body, so the kit sits
 * on the shirt of either rig. All pieces on one bone are merged into a single mesh with one shared
 * material (vertex colours over a small atlas), and the merged geometry is cached per rig and kit
 * variant: an officer costs a handful of draw calls and no per-officer geometry or textures.
 */
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

export interface KitOpts {
  female: boolean;
  /** Peak cap on (most patrol officers wear it out of the car; not with a tudung). */
  cap: boolean;
  /** Fluorescent traffic vest. */
  vest: boolean;
  /** Name tag row in the atlas. */
  name: number;
  /** 0 constable (no bars), 1 corporal (two), 2 sergeant (three). */
  rank: number;
  /** Add a shirt collar (bodies whose shirt texture is a crew-neck tee). */
  collar: boolean;
}

const NAMES_M = ['TAN', 'MUHAMMAD', 'RAJ', 'LIM', 'ONG', 'HAKIM', 'KUMAR', 'GOH'];
const NAMES_F = ['NURUL', 'WONG', 'PRIYA', 'CHUA', 'SITI', 'LEE', 'DEVI', 'NG'];

/** Deterministic kit for officer `variant` (tudung: a Muslim officer's dark blue tudung replaces the cap). */
export function kitOptions(female: boolean, variant: number, tudung: boolean, collar = true): KitOpts {
  const v = Math.abs(Math.floor(variant));
  return {
    female,
    collar,
    cap: !tudung && (female || v % 5 !== 3),
    vest: v % 4 === 2,
    name: (v * 3 + (female ? 1 : 0)) % 8,
    rank: v % 3,
  };
}

// ------------------------------------------------------------------ colours (linear-ish sRGB picks from photos)

const C = {
  navy: new THREE.Color('#1b2335'),
  navyDark: new THREE.Color('#192131'),
  black: new THREE.Color('#0e0f11'),
  leather: new THREE.Color('#17181a'),
  metal: new THREE.Color('#9aa1a8'),
  silver: new THREE.Color('#c9ced4'),
  taser: new THREE.Color('#e2c21a'),
  vest: new THREE.Color('#c6e22c'),
  band: new THREE.Color('#b9bec4'),
  lens: new THREE.Color('#05070a'),
  red: new THREE.Color('#b3121b'),
  white: new THREE.Color('#ffffff'),
};

// ------------------------------------------------------------------ atlas: embroidery, name tags, patch, cap badge, vest text

const AT = 512;
type Rect = [number, number, number, number]; // x, y, w, h in atlas px
const R = {
  solid: [2, 2, 8, 8] as Rect,
  police: [16, 0, 200, 40] as Rect,
  name: (i: number): Rect => [16, 48 + i * 34, 200, 30],
  patch: [400, 0, 112, 136] as Rect,
  capBadge: [400, 148, 112, 112] as Rect,
  vestBack: [0, 330, 400, 90] as Rect,
  vestChest: [0, 430, 200, 50] as Rect,
};

let atlasTex: THREE.CanvasTexture | null = null;
function atlas(): THREE.CanvasTexture {
  if (atlasTex) return atlasTex;
  const c = document.createElement('canvas');
  c.width = c.height = AT;
  const g = c.getContext('2d')!;
  g.fillStyle = '#ffffff';
  g.fillRect(0, 0, AT, AT);
  const font = (px: number, w = 800) => `${w} ${px}px 'Arial Narrow', 'Arial', sans-serif`;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  // POLICE embroidery: off-white thread on uniform blue
  {
    const [x, y, w, h] = R.police;
    g.fillStyle = '#1b2335';
    g.fillRect(x, y, w, h);
    g.fillStyle = '#e8eaec';
    g.font = font(30);
    g.fillText('POLICE', x + w / 2, y + h / 2 + 1, w - 16);
  }
  // name tags: black plate, white capitals
  for (let i = 0; i < 8; i++) {
    const [x, y, w, h] = R.name(i);
    g.fillStyle = '#121316';
    g.fillRect(x, y, w, h);
    g.fillStyle = '#f2f2f2';
    g.font = font(22, 700);
    // male and female names alternate rows so one row index serves both lists
    g.fillText(i % 2 === 0 ? NAMES_M[i] : NAMES_F[i], x + w / 2, y + h / 2 + 1, w - 20);
  }
  // sleeve patch: a plain navy shield, silver edge, a simple eight-point star and POLICE (stylised, not the crest)
  {
    const [x, y, w, h] = R.patch;
    g.fillStyle = '#1b2335';
    g.fillRect(x, y, w, h);
    const sx = x + w / 2;
    g.beginPath();
    g.moveTo(x + 10, y + 10);
    g.lineTo(x + w - 10, y + 10);
    g.lineTo(x + w - 10, y + 80);
    g.quadraticCurveTo(x + w - 14, y + 116, sx, y + h - 8);
    g.quadraticCurveTo(x + 14, y + 116, x + 10, y + 80);
    g.closePath();
    g.fillStyle = '#20304f';
    g.fill();
    g.lineWidth = 5;
    g.strokeStyle = '#c9ced4';
    g.stroke();
    g.fillStyle = '#c9ced4';
    g.beginPath();
    for (let k = 0; k < 16; k++) {
      const a = (k / 16) * Math.PI * 2 - Math.PI / 2;
      const r = k % 2 ? 10 : 24;
      g.lineTo(sx + Math.cos(a) * r, y + 70 + Math.sin(a) * r);
    }
    g.fill();
    g.font = font(20);
    g.fillText('POLICE', sx, y + 30, w - 30);
  }
  // cap badge: silver ring with a star (stylised)
  {
    const [x, y, w, h] = R.capBadge;
    g.fillStyle = '#1b2335';
    g.fillRect(x, y, w, h);
    const cx = x + w / 2, cy = y + h / 2;
    g.fillStyle = '#c9ced4';
    g.beginPath();
    g.arc(cx, cy, 46, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = '#2a3a5c';
    g.beginPath();
    g.arc(cx, cy, 36, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = '#e1e4e8';
    g.beginPath();
    for (let k = 0; k < 10; k++) {
      const a = (k / 10) * Math.PI * 2 - Math.PI / 2;
      const r = k % 2 ? 12 : 30;
      g.lineTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r);
    }
    g.fill();
  }
  // vest lettering (multiplied by the vest's fluorescent vertex colour): dark blue on white
  for (const [rect, px] of [[R.vestBack, 74], [R.vestChest, 40]] as [Rect, number][]) {
    const [x, y, w, h] = rect;
    g.fillStyle = '#ffffff';
    g.fillRect(x, y, w, h);
    g.fillStyle = '#0d1a4a';
    g.font = font(px, 900);
    g.fillText('POLICE', x + w / 2, y + h / 2 + 2, w - 20);
  }
  atlasTex = new THREE.CanvasTexture(c);
  atlasTex.colorSpace = THREE.SRGBColorSpace;
  atlasTex.anisotropy = 4;
  return atlasTex;
}

let kitMat: THREE.MeshStandardMaterial | null = null;
/** The one material every officer's kit shares. */
export function kitMaterial() {
  return (kitMat ??= new THREE.MeshStandardMaterial({ name: 'spf-kit', map: atlas(), vertexColors: true, roughness: 0.62, metalness: 0.05 }));
}

// ------------------------------------------------------------------ geometry pieces

interface Piece {
  bone: string;
  geo: THREE.BufferGeometry;
}

/** Non-indexed position/normal/uv/color geometry: colour `col`, uvs squeezed into atlas `rect` (or the white texel). */
function paint(g: THREE.BufferGeometry, col: THREE.Color, rect: Rect | null = null): THREE.BufferGeometry {
  const ng = g.index ? g.toNonIndexed() : g;
  for (const k of Object.keys(ng.attributes)) if (!['position', 'normal', 'uv'].includes(k)) ng.deleteAttribute(k);
  if (!ng.getAttribute('normal')) ng.computeVertexNormals();
  const n = ng.getAttribute('position').count;
  const uv = (ng.getAttribute('uv') as THREE.BufferAttribute | undefined) ?? new THREE.BufferAttribute(new Float32Array(n * 2), 2);
  const r = rect ?? R.solid;
  for (let i = 0; i < n; i++) {
    const u = rect ? uv.getX(i) : 0.5, v = rect ? uv.getY(i) : 0.5;
    uv.setXY(i, (r[0] + u * r[2]) / AT, 1 - (r[1] + (1 - v) * r[3]) / AT);
  }
  ng.setAttribute('uv', uv);
  const c = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) col.toArray(c, i * 3);
  ng.setAttribute('color', new THREE.BufferAttribute(c, 3));
  return ng;
}

/** A box whose front (+z) face carries the atlas rect; the other faces take the edge colour. */
function labelBox(w: number, h: number, d: number, col: THREE.Color, rect: Rect, edge: THREE.Color) {
  const b = new THREE.BoxGeometry(w, h, d).toNonIndexed();
  const front = paint(b.clone(), col, rect);
  const sides = paint(b, edge);
  // BoxGeometry face order: +x, -x, +y, -y, +z, -z (6 vertices each, non-indexed)
  const pick = (src: THREE.BufferGeometry, faces: number[]) => {
    const out = new THREE.BufferGeometry();
    for (const k of ['position', 'normal', 'uv', 'color']) {
      const a = src.getAttribute(k) as THREE.BufferAttribute;
      const arr = new Float32Array(faces.length * 6 * a.itemSize);
      faces.forEach((f, j) => arr.set((a.array as Float32Array).subarray(f * 6 * a.itemSize, (f + 1) * 6 * a.itemSize), j * 6 * a.itemSize));
      out.setAttribute(k, new THREE.BufferAttribute(arr, a.itemSize));
    }
    return out;
  };
  return mergeGeometries([pick(front, [4]), pick(sides, [0, 1, 2, 3, 5])])!;
}

const _m = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _up = new THREE.Vector3(0, 1, 0);
const _z = new THREE.Vector3(0, 0, 1);

/** Place a geometry (authored facing +z, up +y) at p, facing out along n (kept upright). */
function placeOn(g: THREE.BufferGeometry, p: THREE.Vector3, n: THREE.Vector3, tilt = 0) {
  const flat = new THREE.Vector3(n.x, 0, n.z).normalize();
  const yaw = Math.atan2(flat.x, flat.z);
  _m.compose(p, _q.setFromEuler(new THREE.Euler(tilt, yaw, 0, 'YXZ')), new THREE.Vector3(1, 1, 1));
  return g.applyMatrix4(_m);
}

// ------------------------------------------------------------------ body probe (bind pose ray casts)

class Probe {
  private ray = new THREE.Raycaster();
  private hits: THREE.Intersection[] = [];
  constructor(private meshes: THREE.Mesh[]) {}
  /** First body surface point leaving (x, y, z) along dir (from inside out). */
  out(o: THREE.Vector3, dir: THREE.Vector3, fallback: number) {
    this.ray.set(o, dir.clone().normalize());
    this.ray.far = 0.6;
    this.hits.length = 0;
    // from inside, the shirt's faces point away: hit both sides, keep the farthest layer within 6 cm of the first
    const saved = this.meshes.map((m) => (m.material as THREE.Material).side);
    for (const m of this.meshes) (m.material as THREE.Material).side = THREE.DoubleSide;
    this.ray.intersectObjects(this.meshes, false, this.hits);
    this.meshes.forEach((m, i) => ((m.material as THREE.Material).side = saved[i]));
    if (!this.hits.length) return o.clone().addScaledVector(this.ray.ray.direction, fallback);
    const d0 = this.hits[0].distance;
    let d = d0;
    for (const h of this.hits) if (h.distance < d0 + 0.06) d = Math.max(d, h.distance);
    return o.clone().addScaledVector(this.ray.ray.direction, d);
  }
}

// ------------------------------------------------------------------ the kit

const cache = new Map<string, Map<string, THREE.BufferGeometry>>();

/**
 * Dresses a freshly cloned, dressed (peopleLook.dressHuman) RPM officer in SPF kit. Call before the
 * model is posed or moved (bind pose at the origin).
 */
export function kitOfficer(model: THREE.Object3D, o: KitOpts) {
  model.updateMatrixWorld(true);
  const bones: Record<string, THREE.Bone> = {};
  const torso: THREE.Mesh[] = [];
  let head: THREE.Mesh | null = null;
  let hair: THREE.Mesh | null = null;
  model.traverse((x: any) => {
    if (x.isBone) bones[x.name] = x;
    if (!x.isSkinnedMesh) return;
    // Ready Player Me (Wolf3D_*) or Rocketbox (rb_body / rb_head / rb_hair) parts
    const id = `${x.name}|${x.material?.name ?? ''}`;
    if (/hair/i.test(id)) hair = x;
    else if (/Wolf3D_Head|rb_head/.test(id)) head = x;
    else if (!/eye|teeth|lash|transparent/i.test(id)) torso.push(x);
  });
  // Rocketbox rigs: Biped pelvis and eye bones under their own names
  bones.Hips ??= bones.Pelvis;
  bones.LeftEye ??= bones.Bip01_LEye;
  if (!bones.Hips || !bones.Spine2 || !bones.Head) return;
  const key = `${torso.map((m) => m.geometry.uuid).join(',')}|${o.collar}|${o.female}|${o.cap}|${o.vest}|${o.name}|${o.rank}`;
  let byBone = cache.get(key);
  if (!byBone) {
    byBone = buildKit(bones, new Probe(torso), head ? new Probe([head]) : null, o);
    cache.set(key, byBone);
  }
  const mat = kitMaterial();
  for (const [name, g] of byBone) {
    const mesh = new THREE.Mesh(g, mat);
    mesh.name = `spf-kit-${name}`;
    mesh.castShadow = true;
    mesh.frustumCulled = false;
    bones[name].add(mesh);
  }
  // a peak cap sits over a short male crop: hide the hair cap mesh that would poke through
  if (o.cap && hair && !o.female && /Wolf3D/.test((hair as THREE.Mesh).name)) (hair as THREE.Mesh).visible = false;
}

function buildKit(bones: Record<string, THREE.Bone>, body: Probe, headProbe: Probe | null, o: KitOpts) {
  const pieces: Piece[] = [];
  const add = (bone: string, geo: THREE.BufferGeometry) => pieces.push({ bone, geo });
  const W = (b: string) => bones[b].getWorldPosition(new THREE.Vector3());
  const hips = W('Hips'), spine = W('Spine'), spine2 = W('Spine2'), neck = W('Neck'), headP = W('Head');
  const axisZ = (hips.z + spine.z) / 2;
  const dirA = (a: number) => new THREE.Vector3(Math.sin(a), 0, Math.cos(a)); // a = 0 front, +pi/2 officer's left (+x)
  const surfAt = (y: number, a: number, z0 = axisZ, push = 0) => body.out(new THREE.Vector3(0, y, z0), dirA(a), 0.13).addScaledVector(dirA(a), push);

  // --- duty belt: a band following the waist just above the trouser top
  const beltY = hips.y + (o.female ? 0.0 : 0.005);
  const ring = 28;
  const rad: number[] = [];
  for (let i = 0; i < ring; i++) {
    const a = (i / ring) * Math.PI * 2;
    const p = surfAt(beltY, a);
    rad.push(Math.hypot(p.x, p.z - axisZ) + 0.014);
  }
  const beltH = 0.05;
  {
    const pos: number[] = [], nor: number[] = [], uv: number[] = [];
    const P = (i: number, y: number) => {
      const a = ((i % ring) / ring) * Math.PI * 2;
      return [Math.sin(a) * rad[i % ring], y, axisZ + Math.cos(a) * rad[i % ring]];
    };
    for (let i = 0; i < ring; i++) {
      const a0 = (i / ring) * Math.PI * 2, a1 = ((i + 1) / ring) * Math.PI * 2;
      const q = [P(i, beltY - beltH / 2), P(i + 1, beltY - beltH / 2), P(i + 1, beltY + beltH / 2), P(i, beltY + beltH / 2)];
      const n0 = [Math.sin(a0), 0, Math.cos(a0)], n1 = [Math.sin(a1), 0, Math.cos(a1)];
      for (const [v, nn] of [[q[0], n0], [q[1], n1], [q[2], n1], [q[0], n0], [q[2], n1], [q[3], n0]] as number[][][]) {
        pos.push(...v);
        nor.push(...nn);
        uv.push(0.5, 0.5);
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    add('Hips', paint(g, C.leather));
  }
  const onBelt = (a: number) => {
    const i = Math.round(((((a % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2)) / (Math.PI * 2)) * ring) % ring;
    const n = dirA(a);
    return { p: new THREE.Vector3(n.x * rad[i], beltY, axisZ + n.z * rad[i]), n };
  };
  // buckle
  {
    const { p, n } = onBelt(0);
    add('Hips', placeOn(paint(new THREE.BoxGeometry(0.06, 0.045, 0.012), C.metal), p.clone().addScaledVector(n, 0.004), n));
  }
  // holster on the strong (right, -x) hip: body hangs below the belt, pistol grip rising behind it
  {
    const { p, n } = onBelt(-Math.PI * 0.55);
    const hol = mergeGeometries([
      paint(new THREE.BoxGeometry(0.045, 0.18, 0.06).translate(0, -0.075, 0.026), C.leather),
      paint(new THREE.BoxGeometry(0.035, 0.085, 0.045).rotateX(0.0).rotateZ(0.25).translate(0, 0.045, 0.035), C.black),
      paint(new THREE.BoxGeometry(0.052, 0.03, 0.08).translate(0, 0.012, 0.03), C.leather),
    ])!;
    add('Hips', placeOn(hol, p, n));
  }
  // spray / magazine pouch front right
  {
    const { p, n } = onBelt(-Math.PI * 0.2);
    add('Hips', placeOn(paint(new THREE.BoxGeometry(0.04, 0.075, 0.035).translate(0, -0.02, 0.018), C.leather), p, n));
  }
  // yellow TASER in a cross-draw holster on the support (left, +x) front hip
  {
    const { p, n } = onBelt(Math.PI * 0.3);
    const t = mergeGeometries([
      paint(new THREE.BoxGeometry(0.045, 0.13, 0.05).translate(0, -0.055, 0.027), C.black),
      paint(new THREE.BoxGeometry(0.032, 0.06, 0.036).rotateZ(-0.3).translate(0.008, 0.035, 0.03), C.taser),
    ])!;
    add('Hips', placeOn(t, p, n));
  }
  // radio on the left side, antenna up
  {
    const { p, n } = onBelt(Math.PI * 0.58);
    const r = mergeGeometries([
      paint(new THREE.BoxGeometry(0.06, 0.12, 0.035).translate(0, -0.03, 0.022), C.black),
      paint(new THREE.CylinderGeometry(0.005, 0.006, 0.07, 6).translate(0.018, 0.065, 0.022), C.black),
    ])!;
    add('Hips', placeOn(r, p, n));
  }
  // extendable baton in its open frog, left rear
  {
    const { p, n } = onBelt(Math.PI * 0.78);
    add('Hips', placeOn(paint(new THREE.CylinderGeometry(0.014, 0.012, 0.22, 8).translate(0, -0.06, 0.022), C.black), p, n));
  }
  // handcuff pouch at the back
  {
    const { p, n } = onBelt(Math.PI * 1.05);
    add('Hips', placeOn(paint(new THREE.BoxGeometry(0.075, 0.06, 0.035).translate(0, -0.015, 0.018), C.leather), p, n));
  }

  // --- vest: fluorescent yellow-green, two silver bands, POLICE across the back and on the chest
  const vestPush = o.vest ? 0.012 : 0;
  if (o.vest) {
    const y0 = hips.y + 0.05, y1 = spine2.y + (o.female ? 0.0 : 0.02);
    const rows = 14, cols = 32;
    // the arms hang beside the chest: keep the vest to the torso by clamping the side radius
    const grid: THREE.Vector3[][] = [];
    for (let r = 0; r <= rows; r++) {
      const y = y0 + ((y1 - y0) * r) / rows;
      const z0 = axisZ + (spine2.z - axisZ) * (r / rows);
      const row: THREE.Vector3[] = [];
      for (let c = 0; c <= cols; c++) {
        const a = (c / cols) * Math.PI * 2;
        const p = body.out(new THREE.Vector3(0, y, z0), dirA(a), 0.13);
        const d = Math.min(Math.hypot(p.x, p.z - z0), o.female ? 0.19 : 0.215);
        row.push(new THREE.Vector3(Math.sin(a) * (d + 0.012), y, z0 + Math.cos(a) * (d + 0.012)));
      }
      grid.push(row);
    }
    const pos: number[] = [], col: number[] = [], uv: number[] = [];
    const bandRows = new Set([3, 9]);
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const q = [grid[r][c], grid[r][c + 1], grid[r + 1][c + 1], grid[r + 1][c]];
        const cc = bandRows.has(r) ? C.band : C.vest;
        for (const v of [q[0], q[1], q[2], q[0], q[2], q[3]]) {
          pos.push(v.x, v.y, v.z);
          col.push(cc.r, cc.g, cc.b);
          uv.push((R.solid[0] + 4) / AT, 1 - (R.solid[1] + 4) / AT);
        }
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    g.computeVertexNormals();
    add('Spine1', g);
    // shoulder straps over the top to the back
    for (const sx of [-1, 1]) {
      const pts: THREE.Vector3[] = [];
      const x = sx * (o.female ? 0.095 : 0.11);
      for (let k = 0; k <= 8; k++) {
        // front top edge, up over the shoulder (on the shirt), down to the back top edge
        const a = Math.PI * (k / 8);
        const dir = new THREE.Vector3(0, Math.sin(a), Math.cos(a));
        const from = new THREE.Vector3(x, y1, spine2.z);
        pts.push(body.out(from, dir, 0.15).addScaledVector(dir, 0.016));
      }
      const tube = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 10, 0.022, 4, false);
      tube.scale(1, 1, 1);
      add('Spine2', paint(tube, C.vest));
    }
    // POLICE on the back (between the bands) and small on the right chest
    const back = surfAt(y0 + (y1 - y0) * 0.45, Math.PI, axisZ, vestPush + 0.004);
    add('Spine1', placeOn(paint(new THREE.PlaneGeometry(0.3, 0.07), C.vest, R.vestBack), back, dirA(Math.PI)));
    const chest = surfAt(spine2.y - 0.07, -0.5, spine2.z, vestPush + 0.004);
    add('Spine2', placeOn(paint(new THREE.PlaneGeometry(0.11, 0.028), C.vest, R.vestChest), chest, dirA(-0.5)));
  }

  // --- shirt front: pockets with flaps, POLICE over the name tag (right), body-worn camera (centre), radio mic (left)
  const chestY = spine2.y + (o.female ? -0.01 : 0.02);
  if (!o.vest) {
    for (const sx of [-1, 1]) {
      const a = sx * 0.6;
      const p = surfAt(chestY - 0.03, a, spine2.z, 0.003);
      const pocket = mergeGeometries([
        paint(new THREE.BoxGeometry(0.1, 0.115, 0.005), C.navyDark),
        paint(new THREE.BoxGeometry(0.106, 0.038, 0.008).translate(0, 0.048, 0.004), C.navy),
        paint(new THREE.CylinderGeometry(0.005, 0.005, 0.004, 8).rotateX(Math.PI / 2).translate(0, 0.04, 0.01), C.navyDark),
      ])!;
      add('Spine2', placeOn(pocket, p, dirA(a), -0.12));
    }
    // POLICE embroidery and the name tag above the right pocket
    const pr = surfAt(chestY + 0.065, -0.6, spine2.z, 0.003);
    add('Spine2', placeOn(paint(new THREE.PlaneGeometry(0.09, 0.018), C.white, R.police), pr.clone().add(new THREE.Vector3(0, 0.026, 0)), dirA(-0.6), -0.15));
    add('Spine2', placeOn(labelBox(0.085, 0.017, 0.004, C.white, R.name(o.name), C.black), pr, dirA(-0.6), -0.15));
  }
  // body-worn camera clipped centre chest
  {
    const p = surfAt(chestY + 0.01, 0, spine2.z, vestPush + 0.002);
    const cam = mergeGeometries([
      paint(new THREE.BoxGeometry(0.058, 0.085, 0.028).translate(0, 0, 0.014), C.black),
      paint(new THREE.CylinderGeometry(0.012, 0.012, 0.006, 14).rotateX(Math.PI / 2).translate(0, 0.016, 0.03), C.lens),
      paint(new THREE.BoxGeometry(0.006, 0.006, 0.004).translate(0.019, 0.034, 0.029), C.red),
      paint(new THREE.BoxGeometry(0.045, 0.012, 0.004).translate(0, -0.028, 0.029), C.metal),
    ])!;
    add('Spine2', placeOn(cam, p, dirA(0), -0.1));
  }
  // shoulder radio mic on the left chest, cable to the belt radio
  {
    const p = surfAt(chestY + 0.1, 0.62, spine2.z, vestPush + 0.002);
    add('Spine2', placeOn(paint(new THREE.BoxGeometry(0.045, 0.07, 0.025).translate(0, 0, 0.012), C.black), p, dirA(0.62), -0.25));
    const belt = onBelt(Math.PI * 0.55).p;
    const mid = surfAt((belt.y + p.y) / 2, 0.95, axisZ, vestPush + 0.012);
    const curve = new THREE.CatmullRomCurve3([p.clone().add(new THREE.Vector3(0, -0.035, 0.01)), mid, belt.clone().add(new THREE.Vector3(0, 0.05, 0))]);
    add('Spine2', paint(new THREE.TubeGeometry(curve, 10, 0.0035, 4, false), C.black));
  }
  // epaulettes on both shoulders: from the collar out to the shoulder seam, following its slope
  for (const sx of [-1, 1]) {
    const sh = W(sx > 0 ? 'LeftArm' : 'RightArm');
    const down = new THREE.Vector3(0, -1, 0);
    const upV = new THREE.Vector3(0, 1, 0);
    const onTop = (x: number) => {
      const p = body.out(new THREE.Vector3(x, sh.y + 0.14, sh.z), down, 0.1);
      return body.out(p.add(new THREE.Vector3(0, -0.03, 0)), upV, 0.03);
    };
    const pIn = onTop(sx * 0.075), pOut = onTop(sx * (Math.abs(sh.x) - 0.005));
    const len = pIn.distanceTo(pOut);
    const parts = [paint(new THREE.BoxGeometry(0.048, 0.007, len), o.vest ? C.vest : C.navy)];
    if (!o.vest) {
      parts.push(paint(new THREE.CylinderGeometry(0.0055, 0.0055, 0.004, 8).translate(0, 0.005, len / 2 - 0.012), C.navyDark));
      for (let k = 0; k < (o.rank === 0 ? 0 : o.rank + 1); k++) parts.push(paint(new THREE.BoxGeometry(0.044, 0.003, 0.006).translate(0, 0.005, -len / 2 + 0.016 + k * 0.013), C.silver));
    }
    const g = mergeGeometries(parts)!;
    // local +z runs from the shoulder seam to the collar
    const zAxis = pIn.clone().sub(pOut).normalize();
    const xAxis = new THREE.Vector3(0, 1, 0).cross(zAxis).normalize();
    const yAxis = new THREE.Vector3().crossVectors(zAxis, xAxis).normalize();
    if (yAxis.y < 0) {
      yAxis.negate();
      xAxis.negate();
    }
    g.applyMatrix4(new THREE.Matrix4().makeBasis(xAxis, yAxis, zAxis));
    const mid = pIn.clone().lerp(pOut, 0.5);
    g.translate(mid.x, mid.y + 0.006, mid.z);
    add(sx > 0 ? 'LeftShoulder' : 'RightShoulder', g);
  }
  // shirt collar (open at the throat, rolled outward) and its two points on the chest
  if (o.collar) {
    const cy0 = neck.y - (o.female ? 0.035 : 0.03);
    const nc = new THREE.Vector3(0, cy0, neck.z + 0.005);
    const seg = 22, h = 0.032;
    const pos: number[] = [], uv: number[] = [];
    const ring: THREE.Vector3[] = [];
    for (let i = 0; i <= seg; i++) {
      const a = 0.42 + (i / seg) * (Math.PI * 2 - 0.84);
      const p = body.out(nc, dirA(a), 0.07);
      const r = Math.min(Math.hypot(p.x - nc.x, p.z - nc.z), o.female ? 0.062 : 0.07) + 0.006;
      ring.push(new THREE.Vector3(Math.sin(a) * r, 0, Math.cos(a) * r));
    }
    const lo = (v: THREE.Vector3) => [nc.x + v.x, cy0 - 0.004, nc.z + v.z];
    const hi = (v: THREE.Vector3) => [nc.x + v.x * 1.18, cy0 + h, nc.z + v.z * 1.18];
    for (let i = 0; i < seg; i++) {
      const a = ring[i], b = ring[i + 1];
      for (const v of [lo(a), hi(b), lo(b), lo(a), hi(a), hi(b)]) {
        pos.push(...v);
        uv.push(0.5, 0.5);
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.computeVertexNormals();
    add('Neck', paint(g, C.navy));
    for (const sx of o.female ? [] : [-1, 1]) {
      const a = sx * 0.5;
      const p = surfAt(cy0 - 0.04, a, spine2.z, 0.004);
      const tri = new THREE.BufferGeometry();
      const v = sx > 0 ? [0, 0.045, 0, sx * 0.01, -0.03, 0, sx * 0.045, 0.03, 0] : [0, 0.045, 0, sx * 0.045, 0.03, 0, sx * 0.01, -0.03, 0];
      tri.setAttribute('position', new THREE.Float32BufferAttribute(v, 3));
      tri.setAttribute('uv', new THREE.Float32BufferAttribute([0.5, 0.5, 0.5, 0.5, 0.5, 0.5], 2));
      tri.computeVertexNormals();
      add('Spine2', placeOn(paint(tri, C.navy), p, dirA(a), -0.35));
    }
  }
  // button placket down the shirt front, collar to belt (bodies with a real shirt already have one)
  if (!o.vest && o.collar) {
    const cy0 = neck.y - (o.female ? 0.035 : 0.03);
    const top = cy0 - 0.05, bot = beltY + 0.04;
    for (let k = 0; k < 6; k++) {
      const y = top - (k * (top - bot)) / 5;
      const t = Math.min(1, Math.max(0, (y - beltY) / (spine2.y - beltY)));
      const p = surfAt(y, 0, axisZ + (spine2.z - axisZ) * t, 0.002);
      const strip = mergeGeometries([
        paint(new THREE.BoxGeometry(0.026, (top - bot) / 5 + 0.004, 0.003), C.navyDark),
        paint(new THREE.CylinderGeometry(0.0045, 0.0045, 0.003, 8).rotateX(Math.PI / 2).translate(0, 0, 0.003), C.black),
      ])!;
      add(y > spine2.y - 0.08 ? 'Spine2' : y > spine.y ? 'Spine1' : 'Spine', placeOn(strip, p, dirA(0)));
    }
  }
  // sleeve patch on the left upper arm (stylised shield, not the crest)
  if (bones.LeftArm && bones.LeftForeArm) {
    const a0 = W('LeftArm'), a1 = W('LeftForeArm');
    const along = a1.clone().sub(a0).normalize();
    const c = a0.clone().lerp(a1, 0.22);
    const out = new THREE.Vector3(along.y, -along.x, 0).normalize(); // outward in the frontal plane
    if (out.x < 0) out.negate();
    const p = body.out(c, out, 0.06).addScaledVector(out, 0.002);
    const g = paint(new THREE.PlaneGeometry(0.06, 0.073), C.white, R.patch);
    // face the patch outward (+x) and run it down the arm
    const basis = new THREE.Matrix4().makeBasis(new THREE.Vector3().crossVectors(along.clone().negate(), out), along.clone().negate(), out);
    g.applyMatrix4(basis);
    g.translate(p.x, p.y, p.z);
    add('LeftArm', g);
  }

  // --- peak cap: dark blue crown, black band and glossy peak, a stylised silver badge
  if (o.cap) {
    const hp = headProbe;
    const eyeY = bones.LeftEye ? W('LeftEye').y : headP.y + 0.08;
    // band just above the brow: from the skull top (head mesh only, so hair volume does not lift it)
    const skull = hp ? hp.out(headP.clone().add(new THREE.Vector3(0, 0.06, 0.01)), new THREE.Vector3(0, 1, 0), 0.15) : null;
    const cy = Math.max(eyeY + 0.045, skull && skull.y > eyeY + 0.05 ? skull.y - 0.075 : 0);
    const hc = new THREE.Vector3(0, cy, headP.z + 0.01);
    // head radius at the band, sampled round the skull
    let rMax = 0;
    const rs: number[] = [];
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2;
      const p = hp ? hp.out(hc, dirA(a), 0.1) : hc.clone().addScaledVector(dirA(a), 0.1);
      const r = Math.hypot(p.x - hc.x, p.z - hc.z);
      rs.push(r);
      rMax = Math.max(rMax, r);
    }
    const rx = Math.max(rs[4], rs[12]) + 0.012, rzF = rs[0] + 0.012, rzB = rs[8] + 0.012;
    const zc = hc.z + (rzF - rzB) / 2, rz = (rzF + rzB) / 2;
    const band = 0.034;
    // band (black), crown flaring wider, front lifted, flat top
    const crownProfile: [number, number][] = [[1.0, 0], [1.0, band], [1.03, band + 0.004], [1.17, band + 0.036], [1.19, band + 0.046], [1.13, band + 0.054], [0, band + 0.057]];
    const lathe = (prof: [number, number][]) => new THREE.LatheGeometry(prof.map(([r, y]) => new THREE.Vector2(r, y)), 24);
    const fit = (g: THREE.BufferGeometry) => {
      const p = g.getAttribute('position') as THREE.BufferAttribute;
      for (let i = 0; i < p.count; i++) {
        const x = p.getX(i) * rx, z = p.getZ(i) * rz;
        let y = p.getY(i);
        // the crown rises at the front (saddle shape of a peak cap)
        if (y > band) y += Math.max(0, z / rz) * 0.024 * ((y - band) / 0.057);
        p.setXYZ(i, x, y + cy - 0.012, z + zc);
      }
      g.computeVertexNormals();
      return g;
    };
    add('Head', paint(fit(lathe([[1.0, 0], [1.005, band]])), C.black));
    add('Head', paint(fit(lathe(crownProfile.slice(1))), C.navy));
    // peak: a half ellipse sloping down over the brow
    const peak = new THREE.CylinderGeometry(1, 1, 0.006, 20, 1, false, -Math.PI / 2, Math.PI);
    peak.scale(rx * 1.0, 1, 0.062);
    peak.rotateX(0.3);
    peak.translate(0, cy - 0.012, zc + rz - 0.016);
    add('Head', paint(peak, C.black));
    // chin strap line over the band front and the badge on the raised front
    add('Head', paint(new THREE.BoxGeometry(rx * 1.4, 0.006, 0.004).translate(0, cy + 0.008, zc + rz + 0.002), C.leather));
    const badge = paint(new THREE.PlaneGeometry(0.04, 0.04), C.white, R.capBadge);
    badge.rotateX(-0.2);
    badge.translate(0, cy + band + 0.016, zc + rz * 1.1 + 0.008);
    add('Head', badge);
  }

  // --- into each bone's frame and merged
  const byBone = new Map<string, THREE.BufferGeometry[]>();
  for (const pc of pieces) {
    const b = bones[pc.bone] ?? bones.Spine2;
    const inv = b.matrixWorld.clone().invert();
    pc.geo.applyMatrix4(inv);
    const name = bones[pc.bone] ? pc.bone : 'Spine2';
    if (!byBone.has(name)) byBone.set(name, []);
    byBone.get(name)!.push(pc.geo);
  }
  const out = new Map<string, THREE.BufferGeometry>();
  for (const [name, list] of byBone) {
    const norm = list.map((g) => {
      const n = g.index ? g.toNonIndexed() : g;
      for (const k of Object.keys(n.attributes)) if (!['position', 'normal', 'uv', 'color'].includes(k)) n.deleteAttribute(k);
      return n;
    });
    const m = mergeGeometries(norm);
    if (m) out.set(name, m);
  }
  void _up;
  void _z;
  return out;
}

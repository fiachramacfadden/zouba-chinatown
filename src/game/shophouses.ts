import * as THREE from 'three';

// Procedural Singapore Chinatown shophouse layer drawn on real OSM footprints.
// Replaces the soft Google photogrammetry for low-rise buildings with crisp, GTA-style facades.

type Ring = [number, number][];
interface OsmBuilding {
  p: Ring;
  h: number;
  s: string;
  c: [number, number];
  n?: string;
}

const BAY = 4.8; // one shophouse bay (m)
const BAYS_PER_TEX = 4;
const GROUND_H = 4.2;
const FLOOR_H = 3.6;

const PALETTES = [
  { wall: '#7cc4b4', shutter: '#24584d' }, // mint
  { wall: '#f0a07c', shutter: '#2f4a32' }, // peach
  { wall: '#7fb4dc', shutter: '#4e2f1c' }, // sky
  { wall: '#efcf62', shutter: '#244f61' }, // butter
  { wall: '#e07f6d', shutter: '#244a30' }, // salmon
  { wall: '#eadcbc', shutter: '#5e2419' }, // cream
  { wall: '#b39ad6', shutter: '#274651' }, // lilac
  { wall: '#a3c47e', shutter: '#5b391c' }, // sage
];

const SHOP_NAMES = [
  ['茶室', 'TEA ROOM'],
  ['金铺', 'GOLDSMITH'],
  ['药材', 'MEDICAL HALL'],
  ['咖啡店', 'KOPITIAM'],
  ['中医', 'TCM CLINIC'],
  ['布庄', 'TEXTILES'],
  ['杂货', 'SUNDRY'],
  ['肉干', 'BAK KWA'],
  ['面家', 'NOODLE HOUSE'],
  ['饼家', 'BAKERY'],
  ['酒家', 'RESTAURANT'],
  ['旅社', 'HOTEL'],
  ['香烛', 'JOSS STICKS'],
  ['茶行', 'TEA MERCHANT'],
  ['钟表', 'WATCHES'],
  ['书局', 'BOOKSTORE'],
];
const SIGN_STYLES = [
  { bg: '#9b1c1c', fg: '#f6d365' },
  { bg: '#111111', fg: '#e9c46a' },
  { bg: '#f1e3c4', fg: '#7a1f1f' },
  { bg: '#1f4e3d', fg: '#f6d365' },
  { bg: '#b8860b', fg: '#2b1608' },
];

function hash(n: number) {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
}

function shade(hex: string, f: number) {
  const c = new THREE.Color(hex);
  c.multiplyScalar(f);
  return `#${c.getHexString()}`;
}

function grime(ctx: CanvasRenderingContext2D, w: number, h: number, seed: number) {
  // speckle + vertical rain streaks
  for (let i = 0; i < 900; i++) {
    const x = hash(seed + i) * w;
    const y = hash(seed + i * 3.1) * h;
    ctx.fillStyle = `rgba(40,30,20,${0.02 + hash(seed + i * 7.7) * 0.05})`;
    ctx.fillRect(x, y, 2 + hash(i) * 4, 2 + hash(i * 2) * 4);
  }
  for (let i = 0; i < 40; i++) {
    const x = hash(seed * 2 + i) * w;
    const len = 20 + hash(seed + i * 5) * h * 0.6;
    const g = ctx.createLinearGradient(0, 0, 0, len);
    g.addColorStop(0, 'rgba(50,40,30,0.12)');
    g.addColorStop(1, 'rgba(50,40,30,0)');
    ctx.fillStyle = g;
    ctx.fillRect(x, 0, 2 + hash(i) * 3, len);
  }
}

function makeTex(canvas: HTMLCanvasElement) {
  const t = new THREE.CanvasTexture(canvas);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = THREE.RepeatWrapping;
  t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 8;
  return t;
}

// Upper floor: 4 bays wide, one storey tall. Tiles vertically per floor.
function makeUpperFacade(pi: number): THREE.Texture {
  const pal = PALETTES[pi];
  const W = 1024, H = 256, bw = W / BAYS_PER_TEX;
  const cv = document.createElement('canvas');
  cv.width = W;
  cv.height = H;
  const ctx = cv.getContext('2d')!;
  ctx.fillStyle = pal.wall;
  ctx.fillRect(0, 0, W, H);
  for (let b = 0; b < BAYS_PER_TEX; b++) {
    const x0 = b * bw;
    const r = hash(pi * 31 + b);
    // cream pilasters
    ctx.fillStyle = '#f4eee0';
    ctx.fillRect(x0, 0, 16, H);
    ctx.fillRect(x0 + bw - 16, 0, 16, H);
    ctx.fillStyle = 'rgba(0,0,0,0.12)';
    ctx.fillRect(x0 + 16, 0, 3, H);
    ctx.fillRect(x0 + bw - 19, 0, 3, H);
    // windows: 2 or 3 tall timber louvred shutters
    const n = r < 0.5 ? 3 : 2;
    const ww = n === 3 ? 46 : 62;
    const gap = (bw - 32 - n * ww) / (n + 1);
    const arched = hash(pi * 17 + b * 3) < 0.55;
    const shutter = hash(pi + b * 9) < 0.25 ? '#2f6b5e' : pal.shutter;
    for (let k = 0; k < n; k++) {
      const wx = x0 + 16 + gap * (k + 1) + ww * k;
      const wy = 62, wh = 150;
      // plaster surround
      ctx.fillStyle = '#f7f1e3';
      ctx.fillRect(wx - 7, wy - 8, ww + 14, wh + 16);
      if (arched) {
        ctx.beginPath();
        ctx.arc(wx + ww / 2, wy, ww / 2 + 7, Math.PI, 0);
        ctx.fill();
        // fanlight glass
        ctx.fillStyle = '#2b3440';
        ctx.beginPath();
        ctx.arc(wx + ww / 2, wy, ww / 2, Math.PI, 0);
        ctx.fill();
        ctx.strokeStyle = '#f7f1e3';
        ctx.lineWidth = 2;
        for (let s = 1; s < 4; s++) {
          const a = Math.PI + (s * Math.PI) / 4;
          ctx.beginPath();
          ctx.moveTo(wx + ww / 2, wy);
          ctx.lineTo(wx + ww / 2 + Math.cos(a) * ww * 0.5, wy + Math.sin(a) * ww * 0.5);
          ctx.stroke();
        }
      } else {
        ctx.fillStyle = '#2b3440';
        ctx.fillRect(wx, wy - 26, ww, 20);
        ctx.fillStyle = '#f7f1e3';
        ctx.fillRect(wx + ww / 2 - 1, wy - 26, 2, 20);
      }
      // louvred shutters (two leaves)
      ctx.fillStyle = shutter;
      ctx.fillRect(wx, wy, ww, wh);
      ctx.fillStyle = shade(shutter, 0.6);
      for (let y = wy + 6; y < wy + wh - 4; y += 6) ctx.fillRect(wx + 3, y, ww - 6, 2);
      ctx.fillStyle = shade(shutter, 0.45);
      ctx.fillRect(wx + ww / 2 - 1.5, wy, 3, wh);
      ctx.fillRect(wx, wy, ww, 3);
      ctx.fillRect(wx, wy + wh - 3, ww, 3);
      // sill shadow
      ctx.fillStyle = 'rgba(0,0,0,0.25)';
      ctx.fillRect(wx - 7, wy + wh + 8, ww + 14, 4);
    }
    // decorative plaster panel under windows
    ctx.strokeStyle = 'rgba(255,255,255,0.55)';
    ctx.lineWidth = 2;
    ctx.strokeRect(x0 + 30, 226, bw - 60, 18);
  }
  // cornice at top of floor + AO below it
  ctx.fillStyle = '#f4eee0';
  ctx.fillRect(0, 0, W, 16);
  ctx.fillStyle = '#d9d1bf';
  ctx.fillRect(0, 16, W, 4);
  const ao = ctx.createLinearGradient(0, 20, 0, 46);
  ao.addColorStop(0, 'rgba(0,0,0,0.22)');
  ao.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = ao;
  ctx.fillRect(0, 20, W, 26);
  grime(ctx, W, H, pi * 101);
  return makeTex(cv);
}

// Ground floor: five-foot-way arcade with shop signboards, 4 bays wide.
function makeGroundFacade(pi: number): THREE.Texture {
  const pal = PALETTES[pi];
  const W = 1024, H = 288, bw = W / BAYS_PER_TEX;
  const cv = document.createElement('canvas');
  cv.width = W;
  cv.height = H;
  const ctx = cv.getContext('2d')!;
  ctx.fillStyle = pal.wall;
  ctx.fillRect(0, 0, W, H);
  for (let b = 0; b < BAYS_PER_TEX; b++) {
    const x0 = b * bw;
    const r = hash(pi * 13 + b * 7);
    // arcade opening (five-foot way, deep shadow)
    const ox = x0 + 22, ow = bw - 44, oy = 34, oh = H - 34 - 14;
    const g = ctx.createLinearGradient(0, oy, 0, oy + oh);
    g.addColorStop(0, '#15110e');
    g.addColorStop(1, '#3a3029');
    ctx.fillStyle = g;
    ctx.fillRect(ox, oy, ow, oh);
    if (r < 0.22) {
      // closed roller shutter
      ctx.fillStyle = '#8d9096';
      ctx.fillRect(ox + 10, oy + 70, ow - 20, oh - 70);
      ctx.fillStyle = '#6d7076';
      for (let y = oy + 74; y < oy + oh; y += 7) ctx.fillRect(ox + 10, y, ow - 20, 2);
    } else {
      // lit shop interior: shelves, goods, warm light
      ctx.fillStyle = 'rgba(255,214,150,0.35)';
      ctx.fillRect(ox + 10, oy + 72, ow - 20, oh - 80);
      for (let s = 0; s < 3; s++) {
        const sy = oy + 92 + s * 42;
        ctx.fillStyle = '#5a4030';
        ctx.fillRect(ox + 14, sy + 26, ow - 28, 4);
        for (let k = 0; k < 9; k++) {
          ctx.fillStyle = ['#c0392b', '#e9c46a', '#2a9d8f', '#f4a261', '#e76f51', '#ffffff'][Math.floor(hash(pi + b * 11 + s * 5 + k) * 6)];
          ctx.fillRect(ox + 18 + k * ((ow - 36) / 9), sy + 6 + hash(k + s) * 8, (ow - 36) / 9 - 4, 20);
        }
      }
    }
    // signboard over the opening
    const nm = SHOP_NAMES[Math.floor(hash(pi * 7 + b * 3.3) * SHOP_NAMES.length)];
    const st = SIGN_STYLES[Math.floor(hash(pi * 5 + b) * SIGN_STYLES.length)];
    ctx.fillStyle = st.bg;
    ctx.fillRect(ox + 6, oy + 10, ow - 12, 52);
    ctx.strokeStyle = st.fg;
    ctx.lineWidth = 3;
    ctx.strokeRect(ox + 10, oy + 14, ow - 20, 44);
    ctx.fillStyle = st.fg;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = 'bold 30px "PingFang SC","Noto Sans SC","Microsoft YaHei",sans-serif';
    ctx.fillText(nm[0], x0 + bw / 2, oy + 32);
    ctx.font = 'bold 10px Arial, sans-serif';
    ctx.fillText(nm[1], x0 + bw / 2, oy + 52);
    // pilasters
    ctx.fillStyle = '#f4eee0';
    ctx.fillRect(x0, 0, 22, H);
    ctx.fillRect(x0 + bw - 22, 0, 22, H);
    ctx.fillStyle = 'rgba(0,0,0,0.18)';
    ctx.fillRect(x0 + 22, oy, 4, oh);
    ctx.fillRect(x0 + bw - 26, oy, 4, oh);
    // pilaster base
    ctx.fillStyle = '#b9ad98';
    ctx.fillRect(x0, H - 40, 22, 26);
    ctx.fillRect(x0 + bw - 22, H - 40, 22, 26);
  }
  // beam/fascia across top of arcade
  ctx.fillStyle = '#f4eee0';
  ctx.fillRect(0, 0, W, 30);
  ctx.fillStyle = 'rgba(0,0,0,0.25)';
  ctx.fillRect(0, 30, W, 5);
  // encaustic-tile five-foot-way floor strip
  for (let x = 0; x < W; x += 14) {
    ctx.fillStyle = (x / 14) % 2 ? '#a8553a' : '#d9c7a5';
    ctx.fillRect(x, H - 14, 14, 14);
  }
  const base = ctx.createLinearGradient(0, H - 60, 0, H);
  base.addColorStop(0, 'rgba(30,20,10,0)');
  base.addColorStop(1, 'rgba(30,20,10,0.35)');
  ctx.fillStyle = base;
  ctx.fillRect(0, H - 60, W, 60);
  grime(ctx, W, H, pi * 57);
  return makeTex(cv);
}

// Modern walk-up / HDB-ish block facade for taller footprints
function makeModernFacade(): THREE.Texture {
  const W = 512, H = 256;
  const cv = document.createElement('canvas');
  cv.width = W;
  cv.height = H;
  const ctx = cv.getContext('2d')!;
  ctx.fillStyle = '#e8e4dc';
  ctx.fillRect(0, 0, W, H);
  for (let i = 0; i < 4; i++) {
    const x = i * 128 + 18;
    ctx.fillStyle = '#2c3a46';
    ctx.fillRect(x, 70, 92, 110);
    ctx.fillStyle = 'rgba(160,200,230,0.35)';
    ctx.fillRect(x + 4, 74, 40, 102);
    ctx.fillStyle = '#d8d3c8';
    ctx.fillRect(x + 44, 70, 4, 110);
    ctx.fillStyle = '#c9c2b4';
    ctx.fillRect(x - 6, 182, 104, 10); // ledge
    ctx.fillStyle = 'rgba(0,0,0,0.2)';
    ctx.fillRect(x - 6, 192, 104, 4);
  }
  ctx.fillStyle = '#b9b2a4';
  ctx.fillRect(0, 0, W, 12);
  grime(ctx, W, H, 999);
  return makeTex(cv);
}

function makeRoofTiles(): THREE.Texture {
  const W = 256, H = 256;
  const cv = document.createElement('canvas');
  cv.width = W;
  cv.height = H;
  const ctx = cv.getContext('2d')!;
  ctx.fillStyle = '#c8643c';
  ctx.fillRect(0, 0, W, H);
  for (let y = 0; y < H; y += 16) {
    ctx.fillStyle = 'rgba(80,25,10,0.35)';
    ctx.fillRect(0, y, W, 3);
    for (let x = (y / 16) % 2 ? 0 : 10; x < W; x += 20) {
      ctx.fillStyle = `rgba(255,190,140,${0.08 + hash(x * 3 + y) * 0.12})`;
      ctx.fillRect(x, y + 3, 12, 11);
    }
  }
  grime(ctx, W, H, 77);
  return makeTex(cv);
}

class GeoBucket {
  pos: number[] = [];
  nor: number[] = [];
  uv: number[] = [];
  quad(
    a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3, d: THREE.Vector3, // a-b bottom, c-d top (d above a)
    n: THREE.Vector3,
    ua: number, ub: number, v0: number, v1: number
  ) {
    // triangles a,b,c and a,c,d with normal n (caller guarantees CCW seen from n)
    const P = [a, b, c, a, c, d];
    const U = [[ua, v0], [ub, v0], [ub, v1], [ua, v0], [ub, v1], [ua, v1]];
    for (let i = 0; i < 6; i++) {
      this.pos.push(P[i].x, P[i].y, P[i].z);
      this.nor.push(n.x, n.y, n.z);
      this.uv.push(U[i][0], U[i][1]);
    }
  }
  tri(p: THREE.Vector3[], n: THREE.Vector3, uvs: number[][]) {
    for (let i = 0; i < 3; i++) {
      this.pos.push(p[i].x, p[i].y, p[i].z);
      this.nor.push(n.x, n.y, n.z);
      this.uv.push(uvs[i][0], uvs[i][1]);
    }
  }
  build(): THREE.BufferGeometry | null {
    if (!this.pos.length) return null;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nor, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    g.computeBoundingSphere();
    return g;
  }
}

function pointInRing(r: Ring, x: number, z: number) {
  let inside = false;
  for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
    const xi = r[i][0], zi = r[i][1], xj = r[j][0], zj = r[j][1];
    if (zi > z !== zj > z && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) inside = !inside;
  }
  return inside;
}

function ringArea(r: Ring) {
  let a = 0;
  for (let i = 0, j = r.length - 1; i < r.length; j = i++) a += r[j][0] * r[i][1] - r[i][0] * r[j][1];
  return a / 2;
}

export function buildShophouseLayer(
  scene: THREE.Scene,
  buildings: OsmBuilding[],
  skip: (cx: number, cz: number) => boolean
): { replaced: Ring[] } {
  const replaced: Ring[] = [];
  const upperTex = PALETTES.map((_, i) => makeUpperFacade(i));
  const groundTex = PALETTES.map((_, i) => makeGroundFacade(i));
  const modernTex = makeModernFacade();
  const roofTex = makeRoofTiles();

  const upperB = PALETTES.map(() => new GeoBucket());
  const groundB = PALETTES.map(() => new GeoBucket());
  const modernB = new GeoBucket();
  const trimB = new GeoBucket();
  const roofTileB = new GeoBucket();
  const roofFlatB = new GeoBucket();

  const v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

  for (let bi = 0; bi < buildings.length; bi++) {
    const b = buildings[bi];
    if (!b.p || b.p.length < 3) continue;
    const [cx, cz] = b.c;
    if (Math.hypot(cx, cz) > 380) continue;
    let h = b.h || 12;
    // Taller buildings stay as the real Google photogrammetry (no procedural slab)
    // (OSM tags many 3-storey heritage rows at 16.2 m, so allow a little slack for those)
    if (h > (b.s === 'shophouse' ? 17 : 16)) continue;
    if (skip(cx, cz)) continue;
    // Religious and heritage buildings keep their real photogrammetry
    if (b.n && /temple|mosque|kuil|masjid/i.test(b.n)) continue;
    // OSM block at the Maxwell MRT junction has no building in the real 3D scan
    if (b.s !== 'shophouse' && Math.hypot(cx + 31.7, cz + 2.2) < 3) continue;
    // drop closing duplicate
    let ring: Ring = b.p.slice();
    const f = ring[0], l = ring[ring.length - 1];
    if (f[0] === l[0] && f[1] === l[1]) ring = ring.slice(0, -1);
    if (ring.length < 3) continue;
    const area = Math.abs(ringArea(ring));
    if (area < 12) continue;

    const modern = h > 17;
    const floors = modern
      ? Math.max(3, Math.round((h - GROUND_H) / FLOOR_H))
      : Math.max(1, Math.min(2, Math.round((h - GROUND_H - 0.6) / FLOOR_H)));
    const top = GROUND_H + floors * FLOOR_H;
    const pi = Math.floor(hash(cx * 0.37 + cz * 1.91) * PALETTES.length);
    // orientation: in x/z, CCW when signed area > 0 means interior on the left of a->b
    const ccw = ringArea(ring) > 0;

    let cum = 0;
    for (let i = 0; i < ring.length; i++) {
      const [ax, az] = ring[i];
      const [bx, bz] = ring[(i + 1) % ring.length];
      const dx = bx - ax, dz = bz - az;
      const len = Math.hypot(dx, dz);
      if (len < 0.05) continue;
      // outward normal: for CCW (x right, z down-screen) the outside is (dz,-dx) -> verify with centroid
      let nx = dz / len, nz = -dx / len;
      if (!ccw) { nx = -nx; nz = -nz; }
      // robust: make sure the normal points out of the footprint
      if (pointInRing(ring, (ax + bx) / 2 + nx * 0.15, (az + bz) / 2 + nz * 0.15)) { nx = -nx; nz = -nz; }
      const n = v(nx, 0, nz);
      // triangle a0,b0,b1 has normal direction (-dz, dx); choose winding to match n
      const flip = -dz * nx + dx * nz < 0;
      const A = (y: number) => v(ax, y, az);
      const B = (y: number) => v(bx, y, bz);
      // u must run left-to-right as seen from outside, or the shop signs read mirrored
      const sgn = dx * nz - dz * nx >= 0 ? 1 : -1;
      const u0 = (sgn * cum) / (BAY * BAYS_PER_TEX), u1 = (sgn * (cum + len)) / (BAY * BAYS_PER_TEX);
      const wall = (bucket: GeoBucket, y0: number, y1: number, vv0: number, vv1: number, off = 0) => {
        const ox = nx * off, oz = nz * off;
        const a0 = v(ax + ox, y0, az + oz), b0 = v(bx + ox, y0, bz + oz), b1 = v(bx + ox, y1, bz + oz), a1 = v(ax + ox, y1, az + oz);
        if (!flip) bucket.quad(a0, b0, b1, a1, n, u0, u1, vv0, vv1);
        else bucket.quad(b0, a0, a1, b1, n, u1, u0, vv0, vv1);
      };
      if (modern) {
        wall(modernB, 0, top, 0, top / FLOOR_H);
      } else {
        wall(groundB[pi], 0, GROUND_H, 0, 1);
        wall(upperB[pi], GROUND_H, top, 0, floors);
        // projecting cornice ledge between ground and first floor
        const off = 0.6; // deep verandah ledge over the five-foot way
        wall(trimB, GROUND_H - 0.05, GROUND_H + 0.32, 0, 1, off);
        // ledge underside (faces down) and top (faces up)
        const ox = nx * off, oz = nz * off;
        const ya = GROUND_H - 0.05, yb = GROUND_H + 0.32;
        const under = [A(ya), B(ya), v(bx + ox, ya, bz + oz), v(ax + ox, ya, az + oz)];
        const over = [A(yb), B(yb), v(bx + ox, yb, bz + oz), v(ax + ox, yb, az + oz)];
        // pick winding by checking cross product sign
        const addFlat = (q: THREE.Vector3[], up: boolean) => {
          const e1 = q[1].clone().sub(q[0]);
          const e2 = q[2].clone().sub(q[0]);
          const cy = e1.z * e2.x - e1.x * e2.z; // y component of e1 x e2
          const nn = v(0, up ? 1 : -1, 0);
          if ((cy > 0) === up) trimB.quad(q[0], q[1], q[2], q[3], nn, 0, 1, 0, 1);
          else trimB.quad(q[1], q[0], q[3], q[2], nn, 0, 1, 0, 1);
        };
        addFlat(under, false);
        addFlat(over, true);
        // parapet band
        wall(trimB, top, top + 0.9, 0, 1);
      }
      cum += len;
    }

    // roof cap
    const roofY = modern ? top : top + 0.9;
    const contour = ring.map(([x, z]) => new THREE.Vector2(x, z));
    let tris: number[][] = [];
    try {
      tris = THREE.ShapeUtils.triangulateShape(contour, []);
    } catch {
      tris = [];
    }
    const roofBucket = modern ? roofFlatB : roofTileB;
    const up = v(0, 1, 0);
    for (const t of tris) {
      const p = t.map((k) => v(contour[k].x, roofY - (modern ? 0 : 0.35), contour[k].y));
      const e1 = p[1].clone().sub(p[0]);
      const e2 = p[2].clone().sub(p[0]);
      const cy = e1.z * e2.x - e1.x * e2.z;
      const ord = cy > 0 ? [0, 1, 2] : [0, 2, 1];
      roofBucket.tri(ord.map((k) => p[k]), up, ord.map((k) => [p[k].x / 4, p[k].z / 4]));
    }
    // Pitched terracotta clay-tile roof rising from just inside the parapet to the centre
    if (!modern) {
      let mx = 0, mz = 0;
      for (const [x, z] of ring) { mx += x; mz += z; }
      mx /= ring.length;
      mz /= ring.length;
      if (pointInRing(ring, mx, mz)) {
        const rise = Math.min(2.8, Math.sqrt(area) * 0.16);
        const apex = v(mx, roofY - 0.25 + rise, mz);
        for (let i = 0; i < ring.length; i++) {
          const [ax, az] = ring[i];
          const [bx, bz] = ring[(i + 1) % ring.length];
          // pull eave slightly inside the parapet so the slope reads above it
          const pa = v(ax + (mx - ax) * 0.03, roofY - 0.25, az + (mz - az) * 0.03);
          const pb = v(bx + (mx - bx) * 0.03, roofY - 0.25, bz + (mz - bz) * 0.03);
          let tri = [pa, pb, apex];
          const nrm = pb.clone().sub(pa).cross(apex.clone().sub(pa));
          if (nrm.y < 0) { tri = [pb, pa, apex]; nrm.negate(); }
          nrm.normalize();
          roofTileB.tri(tri, nrm, tri.map((q) => [q.x / 3 + q.y / 3, q.z / 3]));
        }
      }
    }
    replaced.push(ring);
  }

  const std = (opts: THREE.MeshStandardMaterialParameters) => new THREE.MeshStandardMaterial({ roughness: 0.85, metalness: 0, ...opts });
  const addMesh = (bucket: GeoBucket, mat: THREE.Material) => {
    const g = bucket.build();
    if (!g) return;
    const m = new THREE.Mesh(g, mat);
    m.castShadow = true;
    m.receiveShadow = true;
    m.matrixAutoUpdate = false;
    m.updateMatrix();
    scene.add(m);
  };
  PALETTES.forEach((_, i) => {
    addMesh(upperB[i], std({ map: upperTex[i] }));
    addMesh(groundB[i], std({ map: groundTex[i] }));
  });
  addMesh(modernB, std({ map: modernTex }));
  addMesh(trimB, std({ color: '#f1ebdd' }));
  addMesh(roofTileB, std({ map: roofTex, roughness: 0.75 }));
  addMesh(roofFlatB, std({ color: '#9a9a96' }));

  return { replaced };
}

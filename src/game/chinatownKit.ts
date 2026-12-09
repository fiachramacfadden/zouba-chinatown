// Chinatown street-dressing kit: small, parameterised builders for the things that make a real shophouse street
// read as lived in, reused by every view that is matched to a photo (pagoda2026.ts first). World space: x metres
// west, z north, y up. A frontage is given by two points a -> b along the facade; "out" is the side the street is
// on, +1 = to the right of a -> b looking from above with north up... in practice: pass the outward normal's sign
// that puts the object on the street side (check with ?kitDebug in the test page, scripts/test-chinatown-kit.ts).
//
//   addScaffoldNet(parent, { a: [42, 289], b: [35, 285], yBottom: 3.6, yTop: 12.6, out: 0.35 })
//   addAirconUnit(parent, { x: 40, y: 6.2, z: 287, yaw: 2.1, kind: 'split', seed: 3 })
//   addDownpipe(parent, { x: 40, z: 287, yaw: 2.1, yBottom: 0.1, yTop: 11.5 })
//   addWeatherStain(parent, { a: [42, 289], b: [35, 285], yTop: 11, height: 4, out: 0.02, strength: 0.5, seed: 1 })
//   addHangingMedallion(parent, { x: 43, y: 7, z: 283, yaw: -2, kind: 'red', size: 1.1 })
//   addLanternString(parent, { a: [60, 7.6, 297], b: [66, 7.6, 285], sag: 0.6, kind: 'icicle' })
//   addHangingSignboard(parent, { x: 45, y: 5.5, z: 288, yaw: 2.1, text: '茶', w: 0.5, h: 1.6, colour: '#7a1f1f' })
//   addFiveFootClutter(parent, { a: [42, 289], b: [35, 285], depth: 1.4, seed: 7 })
//   addPintuPagar(parent, { x: 44, z: 289, yaw: 2.1, w: 1.4, h: 1.5, colour: '#2f5d50' })
//   addJalousieShutter(parent, { x: 44, y: 6, z: 289, yaw: 2.1, w: 0.9, h: 2.2, colour: '#3f6f5f', open: 0.3 })
//
// Every builder returns the Object3D it added (so callers can name, hide or count it) and uses shared materials
// and textures (one per kind) so a street full of them stays a handful of programs.
import * as THREE from 'three';
import { makeCanvas, tex } from './procTex';

type V2 = [number, number];
type V3 = [number, number, number];

export function kitHash(n: number) {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
}

const cache = new Map<string, unknown>();
function once<T>(key: string, make: () => T): T {
  if (!cache.has(key)) cache.set(key, make());
  return cache.get(key) as T;
}

/** frame of a frontage: unit along a->b, unit normal (left of a->b in x/z), length, yaw facing the normal */
export function frontage(a: V2, b: V2) {
  const dx = b[0] - a[0], dz = b[1] - a[1];
  const len = Math.hypot(dx, dz) || 1;
  const ux = dx / len, uz = dz / len;
  const nx = -uz, nz = ux; // a 90 deg turn of the run
  return { ux, uz, nx, nz, len, yawNormal: Math.atan2(nx, nz), yawRun: Math.atan2(ux, uz) };
}

// ------------------------------------------------------------------ scaffold netting

function nettingTexture(): THREE.Texture {
  return once('tex:netting', () => {
    const { c, g } = makeCanvas(512, 512);
    g.fillStyle = '#41a8a0';
    g.fillRect(0, 0, 512, 512);
    for (let x = 0; x < 512; x += 2) {
      const v = Math.sin(x * 0.11) * 0.5 + Math.sin(x * 0.037 + 1.3) * 0.7 + (kitHash(x) - 0.5) * 0.4;
      const l = Math.round(v * 22);
      g.fillStyle = l > 0 ? `rgba(190,255,235,${Math.min(0.35, l / 90)})` : `rgba(0,30,25,${Math.min(0.45, -l / 70)})`;
      g.fillRect(x, 0, 2, 512);
    }
    for (const x of [0, 256]) {
      g.fillStyle = 'rgba(10,50,40,0.55)';
      g.fillRect(x, 0, 4, 512);
    }
    const id = g.getImageData(0, 0, 512, 512);
    const d = id.data;
    for (let y = 0; y < 512; y++)
      for (let x = 0; x < 512; x++) {
        const i = (y * 512 + x) * 4;
        const k = (x + y) % 4 === 0 || (x - y + 512) % 4 === 0 ? 0.86 : 1.04;
        const n = 1 + (kitHash(x * 13.1 + y * 7.7) - 0.5) * 0.12;
        d[i] = Math.min(255, d[i] * k * n);
        d[i + 1] = Math.min(255, d[i + 1] * k * n);
        d[i + 2] = Math.min(255, d[i + 2] * k * n);
        d[i + 3] = x % 4 === 1 && y % 4 === 1 ? 120 : 235;
      }
    g.putImageData(id, 0, 0);
    const gr = g.createLinearGradient(0, 0, 0, 512);
    gr.addColorStop(0, 'rgba(220,255,240,0.10)');
    gr.addColorStop(0.92, 'rgba(0,0,0,0)');
    gr.addColorStop(1, 'rgba(20,30,20,0.25)');
    g.fillStyle = gr;
    g.fillRect(0, 0, 512, 512);
    return tex(c, true);
  });
}

/** Green shade-cloth netting on a tube scaffold in front of a facade, from yBottom to yTop, `out` m proud of it. */
export function addScaffoldNet(parent: THREE.Object3D, o: { a: V2; b: V2; yBottom: number; yTop: number; out?: number; tubes?: boolean; colour?: string }) {
  const f = frontage(o.a, o.b);
  const out = o.out ?? 0.35;
  const grp = new THREE.Group();
  grp.name = 'kit:scaffoldNet';
  const mx = (o.a[0] + o.b[0]) / 2 + f.nx * out, mz = (o.a[1] + o.b[1]) / 2 + f.nz * out;
  const h = o.yTop - o.yBottom;
  const t = nettingTexture().clone();
  t.needsUpdate = true;
  t.repeat.set(f.len / 3.6, h / 3.6);
  const net = new THREE.Mesh(
    new THREE.PlaneGeometry(f.len, h),
    new THREE.MeshStandardMaterial({ map: t, color: o.colour ?? '#ffffff', alphaTest: 0.3, roughness: 0.9, side: THREE.DoubleSide })
  );
  net.position.set(mx, o.yBottom + h / 2, mz);
  net.rotation.y = f.yawNormal;
  net.castShadow = net.receiveShadow = true;
  grp.add(net);
  if (o.tubes !== false) {
    const tm = once('mat:tube', () => new THREE.MeshStandardMaterial({ color: '#8c8f92', metalness: 0.7, roughness: 0.4 }));
    const geos: THREE.BufferGeometry[] = [];
    const tx = (o.a[0] + o.b[0]) / 2 + f.nx * (out - 0.15), tz = (o.a[1] + o.b[1]) / 2 + f.nz * (out - 0.15);
    // ledgers below the net, where they show (the lift under the first sheet)
    for (let y = o.yBottom; y <= o.yTop; y += 2) {
      const g = new THREE.CylinderGeometry(0.024, 0.024, f.len, 5);
      g.rotateZ(Math.PI / 2);
      g.rotateY(f.yawRun - Math.PI / 2);
      g.translate(tx, y, tz);
      geos.push(g);
    }
    for (let s = 0; s <= f.len + 1e-3; s += 1.95) {
      const g = new THREE.CylinderGeometry(0.024, 0.024, o.yTop - 0.1, 5);
      g.translate(o.a[0] + f.ux * s + f.nx * (out - 0.15), (o.yTop + 0.1) / 2, o.a[1] + f.uz * s + f.nz * (out - 0.15));
      geos.push(g);
    }
    const m = new THREE.Mesh(mergeSimple(geos), tm);
    m.castShadow = true;
    grp.add(m);
  }
  parent.add(grp);
  return grp;
}

/** merge plain position/normal geometries (no attributes beyond those) */
export function mergeSimple(geos: THREE.BufferGeometry[]): THREE.BufferGeometry {
  let n = 0;
  const flat = geos.map((g) => (g.index ? g.toNonIndexed() : g));
  for (const g of flat) n += g.attributes.position.count;
  const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3);
  let o = 0;
  for (const g of flat) {
    if (!g.attributes.normal) g.computeVertexNormals();
    pos.set(g.attributes.position.array as Float32Array, o * 3);
    nor.set(g.attributes.normal.array as Float32Array, o * 3);
    o += g.attributes.position.count;
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  out.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  out.computeBoundingSphere();
  return out;
}

// ------------------------------------------------------------------ services on the facade

/** An outdoor aircon unit on wall brackets (split condenser) or a window unit, facing yaw (its grille side). */
export function addAirconUnit(parent: THREE.Object3D, o: { x: number; y: number; z: number; yaw: number; kind?: 'split' | 'window'; seed?: number }) {
  const kind = o.kind ?? 'split';
  const r = kitHash(o.seed ?? 1);
  const grp = new THREE.Group();
  grp.name = 'kit:aircon';
  const body = once('mat:acBody', () => new THREE.MeshStandardMaterial({ color: '#d9d8d2', roughness: 0.55 }));
  const dirty = once('mat:acDirty', () => new THREE.MeshStandardMaterial({ color: '#b9b5aa', roughness: 0.7 }));
  const grille = once('mat:acGrille', () => new THREE.MeshStandardMaterial({ color: '#3a3b3c', roughness: 0.8 }));
  const steel = once('mat:acBracket', () => new THREE.MeshStandardMaterial({ color: '#6f6a62', roughness: 0.6, metalness: 0.4 }));
  const W = kind === 'split' ? 0.8 : 0.6, H = kind === 'split' ? 0.55 : 0.42, D = kind === 'split' ? 0.3 : 0.55;
  const box = new THREE.Mesh(new THREE.BoxGeometry(W, H, D), r < 0.5 ? body : dirty);
  box.position.set(0, 0, D / 2 + 0.08);
  grp.add(box);
  const fan = new THREE.Mesh(new THREE.CircleGeometry(H * 0.38, 16), grille);
  fan.position.set(kind === 'split' ? -W * 0.15 : 0, 0, D + 0.081);
  grp.add(fan);
  if (kind === 'split') {
    for (const sx of [-W * 0.4, W * 0.4]) {
      const br = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.04, D + 0.15), steel);
      br.position.set(sx, -H / 2 - 0.02, (D + 0.15) / 2);
      grp.add(br);
    }
    // refrigerant pipe run down the wall
    const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 1.4, 6), grille);
    pipe.position.set(W / 2 + 0.06, -0.5, 0.04);
    grp.add(pipe);
  }
  grp.position.set(o.x, o.y, o.z);
  grp.rotation.y = o.yaw;
  grp.traverse((m) => ((m as THREE.Mesh).castShadow = true));
  parent.add(grp);
  return grp;
}

/** A downpipe from the eaves gutter to the drain, with a hopper head and brackets, on the wall facing yaw. */
export function addDownpipe(parent: THREE.Object3D, o: { x: number; z: number; yaw: number; yBottom: number; yTop: number; colour?: string }) {
  const grp = new THREE.Group();
  grp.name = 'kit:downpipe';
  const col = o.colour ?? '#8a8478';
  const m = once('mat:pipe:' + col, () => new THREE.MeshStandardMaterial({ color: col, roughness: 0.6, metalness: 0.2 }));
  const h = o.yTop - o.yBottom;
  const p = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, h, 8), m);
  p.position.set(0, o.yBottom + h / 2, 0.09);
  grp.add(p);
  const hopper = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.25, 0.18), m);
  hopper.position.set(0, o.yTop - 0.1, 0.1);
  grp.add(hopper);
  for (let y = o.yBottom + 1; y < o.yTop - 0.4; y += 1.8) {
    const b = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.03, 0.1), m);
    b.position.set(0, y, 0.05);
    grp.add(b);
  }
  grp.position.set(o.x, 0, o.z);
  grp.rotation.y = o.yaw;
  parent.add(grp);
  return grp;
}

function stainTexture(seed: number): THREE.Texture {
  return once('tex:stain' + (seed % 4), () => {
    const { c, g } = makeCanvas(256, 256);
    g.clearRect(0, 0, 256, 256);
    // rain streaks from sills and cornices: dark, soft, longer at the top
    for (let i = 0; i < 70; i++) {
      const x = kitHash(seed * 31 + i) * 256, w = 2 + kitHash(i * 3.3 + seed) * 10, l = 40 + kitHash(i * 7.1) * 200;
      const gr = g.createLinearGradient(0, 0, 0, l);
      const a = 0.08 + kitHash(i * 1.7 + seed) * 0.22;
      gr.addColorStop(0, `rgba(40,36,30,${a})`);
      gr.addColorStop(1, 'rgba(40,36,30,0)');
      g.fillStyle = gr;
      g.fillRect(x, 0, w, l);
    }
    // a general grime wash
    const gw = g.createLinearGradient(0, 0, 0, 256);
    gw.addColorStop(0, 'rgba(50,45,38,0.18)');
    gw.addColorStop(1, 'rgba(50,45,38,0)');
    g.fillStyle = gw;
    g.fillRect(0, 0, 256, 256);
    const t = tex(c, true);
    t.wrapT = THREE.ClampToEdgeWrapping;
    return t;
  });
}

/** Rain streaks and grime as a decal a hair in front of a facade, from yTop down by height. */
export function addWeatherStain(parent: THREE.Object3D, o: { a: V2; b: V2; yTop: number; height: number; out?: number; strength?: number; seed?: number }) {
  const f = frontage(o.a, o.b);
  const out = o.out ?? 0.03;
  const t = stainTexture(o.seed ?? 1).clone();
  t.needsUpdate = true;
  t.repeat.set(f.len / 4, 1);
  const m = new THREE.Mesh(
    new THREE.PlaneGeometry(f.len, o.height),
    new THREE.MeshStandardMaterial({ map: t, transparent: true, opacity: o.strength ?? 0.6, depthWrite: false, roughness: 1, polygonOffset: true, polygonOffsetFactor: -2 })
  );
  m.position.set((o.a[0] + o.b[0]) / 2 + f.nx * out, o.yTop - o.height / 2, (o.a[1] + o.b[1]) / 2 + f.nz * out);
  m.rotation.y = f.yawNormal;
  m.name = 'kit:stain';
  m.receiveShadow = true;
  parent.add(m);
  return m;
}

// ------------------------------------------------------------------ overhead decoration

function medallionTexture(kind: 'red' | 'gold'): THREE.Texture {
  return once('tex:medallion:' + kind, () => {
    const { c, g } = makeCanvas(256, 256);
    const cx = 128, cy = 128;
    const scallop = (r: number, n: number, depth: number, sy = 1) => {
      g.beginPath();
      for (let i = 0; i <= 360; i++) {
        const a = (i / 360) * Math.PI * 2;
        const rr = r + depth * Math.cos(a * n);
        const x = cx + Math.cos(a) * rr, y = cy + Math.sin(a) * rr * sy;
        if (i === 0) g.moveTo(x, y);
        else g.lineTo(x, y);
      }
      g.closePath();
    };
    if (kind === 'red') {
      scallop(112, 12, 8);
      g.fillStyle = '#d8232a';
      g.fill();
      scallop(92, 12, 5);
      g.fillStyle = '#f6efe2';
      g.fill();
      g.beginPath();
      g.arc(cx, cy, 70, 0, Math.PI * 2);
      g.strokeStyle = '#c21f26';
      g.lineWidth = 6;
      g.stroke();
      g.strokeStyle = '#b3171f';
      g.lineCap = 'round';
      g.lineWidth = 9;
      for (const [x0, y0, x1, y1] of [[-30, -34, 30, -34], [0, -50, 0, 44], [-34, 6, 34, 6], [-24, 40, 26, 28], [-20, -16, -6, 24], [22, -18, 8, 20]]) {
        g.beginPath();
        g.moveTo(cx + x0, cy + y0);
        g.quadraticCurveTo(cx + (x0 + x1) / 2 + 4, cy + (y0 + y1) / 2 - 4, cx + x1, cy + y1);
        g.stroke();
      }
    } else {
      scallop(80, 16, 4, 1.35);
      const gr = g.createRadialGradient(cx - 20, cy - 30, 10, cx, cy, 110);
      gr.addColorStop(0, '#ffe58a');
      gr.addColorStop(0.6, '#e0b23a');
      gr.addColorStop(1, '#a8781c');
      g.fillStyle = gr;
      g.fill();
      g.strokeStyle = '#8a5d12';
      g.lineWidth = 3;
      for (let i = -3; i <= 3; i++) {
        g.beginPath();
        g.moveTo(cx + i * 16, cy - 85);
        g.bezierCurveTo(cx + i * 22, cy - 20, cx + i * 22, cy + 20, cx + i * 16, cy + 85);
        g.stroke();
      }
    }
    return tex(c, true, false);
  });
}

/** A festive medallion (round red, oval gold) hanging on a drop wire from y + size/2 + drop. */
export function addHangingMedallion(parent: THREE.Object3D, o: { x: number; y: number; z: number; yaw: number; kind: 'red' | 'gold'; size?: number; drop?: number }) {
  const size = o.size ?? 1.1;
  const grp = new THREE.Group();
  grp.name = 'kit:medallion';
  const mat = once('mat:medallion:' + o.kind, () =>
    new THREE.MeshStandardMaterial({ map: medallionTexture(o.kind), alphaTest: 0.5, side: THREE.DoubleSide, roughness: o.kind === 'gold' ? 0.35 : 0.5, metalness: o.kind === 'gold' ? 0.4 : 0 })
  );
  const disc = new THREE.Mesh(new THREE.PlaneGeometry(size, size), mat);
  disc.castShadow = true;
  grp.add(disc);
  const drop = o.drop ?? 1.2;
  const w = new THREE.Mesh(new THREE.CylinderGeometry(0.004, 0.004, drop, 3), once('mat:wire', () => new THREE.MeshStandardMaterial({ color: '#1d1d1d' })));
  w.position.y = size / 2 + drop / 2;
  grp.add(w);
  grp.position.set(o.x, o.y, o.z);
  grp.rotation.y = o.yaw;
  parent.add(grp);
  return grp;
}

/**
 * A catenary across the street with what hangs from it: 'icicle' (LED curtain strands, warm white, 0.3-0.9 m),
 * 'lantern' (small red silk lanterns) or 'bare'. a and b are the wire's end points [x, y, z].
 */
export function addLanternString(parent: THREE.Object3D, o: { a: V3; b: V3; sag?: number; kind?: 'icicle' | 'lantern' | 'bare'; pitch?: number; seed?: number }) {
  const kind = o.kind ?? 'icicle';
  const sag = o.sag ?? 0.5;
  const grp = new THREE.Group();
  grp.name = 'kit:string:' + kind;
  const N = 24;
  const pts: THREE.Vector3[] = [];
  for (let i = 0; i <= N; i++) {
    const u = i / N;
    pts.push(new THREE.Vector3(o.a[0] + (o.b[0] - o.a[0]) * u, o.a[1] + (o.b[1] - o.a[1]) * u - sag * 4 * u * (1 - u), o.a[2] + (o.b[2] - o.a[2]) * u));
  }
  const wireMat = once('mat:wire', () => new THREE.MeshStandardMaterial({ color: '#1d1d1d' }));
  const curve = new THREE.CatmullRomCurve3(pts);
  grp.add(new THREE.Mesh(new THREE.TubeGeometry(curve, N, 0.006, 3, false), wireMat));
  const len = curve.getLength();
  const pitch = o.pitch ?? (kind === 'icicle' ? 0.22 : kind === 'lantern' ? 1.6 : 99);
  const geos: THREE.BufferGeometry[] = [];
  for (let s = pitch / 2, i = 0; s < len; s += pitch, i++) {
    const p = curve.getPointAt(s / len);
    if (kind === 'icicle') {
      const l = 0.3 + kitHash((o.seed ?? 1) * 17 + i) * 0.6;
      const g = new THREE.CylinderGeometry(0.004, 0.004, l, 3);
      g.translate(p.x, p.y - l / 2, p.z);
      geos.push(g);
    } else if (kind === 'lantern') {
      const g = new THREE.SphereGeometry(0.16, 10, 6);
      g.scale(1, 0.85, 1);
      g.translate(p.x, p.y - 0.32, p.z);
      geos.push(g);
    }
  }
  if (geos.length) {
    const m = kind === 'icicle'
      ? once('mat:icicle', () => new THREE.MeshStandardMaterial({ color: '#d9d4c6', emissive: '#fff1cf', emissiveIntensity: 0.15, roughness: 0.4 }))
      : once('mat:lanternSilk', () => new THREE.MeshStandardMaterial({ color: '#c8161d', emissive: '#4a0505', roughness: 0.6 }));
    grp.add(new THREE.Mesh(mergeSimple(geos), m));
  }
  parent.add(grp);
  return grp;
}

// ------------------------------------------------------------------ signs and shutters

/** A vertical blade signboard on a wall bracket (Chinese characters top to bottom), facing yaw (its face). */
export function addHangingSignboard(parent: THREE.Object3D, o: { x: number; y: number; z: number; yaw: number; text: string; w?: number; h?: number; colour?: string; ink?: string }) {
  const w = o.w ?? 0.5, h = o.h ?? 1.6;
  const { c, g } = makeCanvas(128, Math.round((128 * h) / w));
  g.fillStyle = o.colour ?? '#7a1f1f';
  g.fillRect(0, 0, c.width, c.height);
  g.strokeStyle = 'rgba(255,230,180,0.8)';
  g.lineWidth = 6;
  g.strokeRect(6, 6, c.width - 12, c.height - 12);
  g.fillStyle = o.ink ?? '#f5d77a';
  const n = [...o.text].length;
  const fs = Math.min(100, (c.height - 30) / Math.max(1, n));
  g.font = `bold ${fs}px serif`;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  [...o.text].forEach((ch, i) => g.fillText(ch, c.width / 2, 15 + fs * (i + 0.5)));
  const t = tex(c, true, false);
  const mat = new THREE.MeshStandardMaterial({ map: t, roughness: 0.5 });
  const grp = new THREE.Group();
  grp.name = 'kit:signboard';
  const board = new THREE.Mesh(new THREE.BoxGeometry(0.05, h, w), [mat, mat, mat, mat, mat, mat]);
  board.position.set(0, 0, w / 2 + 0.25);
  board.castShadow = true;
  grp.add(board);
  const arm = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.03, w + 0.4), once('mat:acBracket', () => new THREE.MeshStandardMaterial({ color: '#6f6a62', roughness: 0.6, metalness: 0.4 })));
  arm.position.set(0, h / 2 + 0.05, (w + 0.4) / 2);
  grp.add(arm);
  grp.position.set(o.x, o.y, o.z);
  grp.rotation.y = o.yaw + Math.PI / 2; // the board's faces point along the street
  parent.add(grp);
  return grp;
}

function louvreTexture(colour: string): THREE.Texture {
  return once('tex:louvre:' + colour, () => {
    const { c, g } = makeCanvas(128, 256);
    g.fillStyle = colour;
    g.fillRect(0, 0, 128, 256);
    for (let y = 8; y < 248; y += 8) {
      g.fillStyle = 'rgba(0,0,0,0.35)';
      g.fillRect(10, y + 5, 108, 3);
      g.fillStyle = 'rgba(255,255,255,0.12)';
      g.fillRect(10, y, 108, 2);
    }
    g.strokeStyle = 'rgba(0,0,0,0.4)';
    g.lineWidth = 8;
    g.strokeRect(4, 4, 120, 248);
    // peeling paint
    for (let i = 0; i < 60; i++) {
      g.fillStyle = `rgba(230,225,210,${kitHash(i) * 0.3})`;
      g.fillRect(kitHash(i * 3) * 128, kitHash(i * 5) * 256, 2 + kitHash(i * 7) * 6, 1 + kitHash(i * 9) * 3);
    }
    return tex(c, true, false);
  });
}

/** A pair of louvred timber window shutters (jalousie), each leaf open by `open` (0 shut .. 1 flat to the wall). */
export function addJalousieShutter(parent: THREE.Object3D, o: { x: number; y: number; z: number; yaw: number; w?: number; h?: number; colour?: string; open?: number }) {
  const w = o.w ?? 0.9, h = o.h ?? 2.2, open = o.open ?? 0.3;
  const mat = new THREE.MeshStandardMaterial({ map: louvreTexture(o.colour ?? '#3f6f5f'), roughness: 0.7 });
  const grp = new THREE.Group();
  grp.name = 'kit:jalousie';
  for (const side of [-1, 1]) {
    const hinge = new THREE.Group();
    hinge.position.set((side * w) / 2, 0, 0.04);
    const leaf = new THREE.Mesh(new THREE.BoxGeometry(w / 2, h, 0.035), mat);
    leaf.position.set((-side * w) / 4, 0, 0);
    leaf.castShadow = true;
    hinge.add(leaf);
    hinge.rotation.y = side * open * (Math.PI / 2);
    grp.add(hinge);
  }
  grp.position.set(o.x, o.y, o.z);
  grp.rotation.y = o.yaw;
  parent.add(grp);
  return grp;
}

/** Half-height swing doors (pintu pagar) in a shop doorway: carved timber leaves on hinges, with a fanlight frame. */
export function addPintuPagar(parent: THREE.Object3D, o: { x: number; z: number; yaw: number; w?: number; h?: number; colour?: string; y?: number }) {
  const w = o.w ?? 1.4, h = o.h ?? 1.5;
  const mat = new THREE.MeshStandardMaterial({ map: louvreTexture(o.colour ?? '#2f5d50'), roughness: 0.65 });
  const grp = new THREE.Group();
  grp.name = 'kit:pintuPagar';
  for (const side of [-1, 1]) {
    const leaf = new THREE.Mesh(new THREE.BoxGeometry(w / 2 - 0.02, h, 0.04), mat);
    leaf.position.set((side * w) / 4, (o.y ?? 0.1) + 0.35 + h / 2, 0.05);
    leaf.castShadow = true;
    grp.add(leaf);
  }
  grp.position.set(o.x, 0, o.z);
  grp.rotation.y = o.yaw;
  parent.add(grp);
  return grp;
}

// ------------------------------------------------------------------ five-foot-way clutter

/**
 * What piles up in a five-foot way: carton stacks, plastic crates, red stools, a folding A-board, a potted plant,
 * a trolley of drinks, bundles of cardboard. Laid along a -> b within `depth` m of the facade, deterministic by seed.
 */
export function addFiveFootClutter(parent: THREE.Object3D, o: { a: V2; b: V2; depth?: number; seed?: number; y?: number; density?: number }) {
  const f = frontage(o.a, o.b);
  const depth = o.depth ?? 1.4, y0 = o.y ?? 0.1, seed = o.seed ?? 1, dens = o.density ?? 1;
  const grp = new THREE.Group();
  grp.name = 'kit:fiveFootClutter';
  const mats = once('mats:clutter', () => ({
    carton: new THREE.MeshStandardMaterial({ color: '#b8915e', roughness: 0.9 }),
    crate: [new THREE.MeshStandardMaterial({ color: '#1f5fa8', roughness: 0.6 }), new THREE.MeshStandardMaterial({ color: '#c8322a', roughness: 0.6 }), new THREE.MeshStandardMaterial({ color: '#2f7d3a', roughness: 0.6 })],
    stool: new THREE.MeshStandardMaterial({ color: '#c62828', roughness: 0.5 }),
    board: new THREE.MeshStandardMaterial({ color: '#1e1e1e', roughness: 0.6 }),
    pot: new THREE.MeshStandardMaterial({ color: '#7b4a2e', roughness: 0.8 }),
    leaf: new THREE.MeshStandardMaterial({ color: '#3f6b2f', roughness: 0.8 }),
  }));
  const place = (m: THREE.Mesh, s: number, d: number, y: number, rot = 0) => {
    m.position.set(o.a[0] + f.ux * s + f.nx * d, y, o.a[1] + f.uz * s + f.nz * d);
    m.rotation.y = f.yawNormal + rot;
    m.castShadow = m.receiveShadow = true;
    grp.add(m);
  };
  let s = 0.3;
  let i = 0;
  while (s < f.len - 0.3) {
    const r = kitHash(seed * 101 + i * 7.3);
    const d = 0.25 + kitHash(seed * 53 + i) * (depth - 0.5);
    if (r < 0.28) {
      // carton stack
      const n = 1 + Math.floor(kitHash(i + seed) * 3);
      for (let k = 0; k < n; k++) place(new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.35, 0.4), mats.carton), s, d, y0 + 0.175 + k * 0.35, (kitHash(i * 3 + k) - 0.5) * 0.3);
      s += 0.6;
    } else if (r < 0.48) {
      const n = 1 + Math.floor(kitHash(i * 2 + seed) * 3);
      const m = mats.crate[Math.floor(kitHash(i * 5 + seed) * 3)];
      for (let k = 0; k < n; k++) place(new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.3, 0.38), m), s, d, y0 + 0.15 + k * 0.3, (kitHash(i + k) - 0.5) * 0.2);
      s += 0.65;
    } else if (r < 0.62) {
      // stacked red stools
      const st = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.17, 0.45 + kitHash(i) * 0.3, 12), mats.stool);
      place(st, s, d, y0 + 0.3, 0);
      s += 0.45;
    } else if (r < 0.72) {
      // folding A-board
      const ab = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.9, 0.04), mats.board);
      ab.rotation.x = 0.18;
      place(ab, s, Math.min(depth, d + 0.6), y0 + 0.45, Math.PI / 2 - f.yawNormal + f.yawRun);
      s += 0.7;
    } else if (r < 0.82) {
      place(new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.16, 0.35, 12), mats.pot), s, 0.3, y0 + 0.175);
      place(new THREE.Mesh(new THREE.IcosahedronGeometry(0.35, 1), mats.leaf), s, 0.3, y0 + 0.65);
      s += 0.6;
    } else {
      s += 0.6 + kitHash(i * 9) * 1.2; // a gap
    }
    s += (0.2 + kitHash(i * 11 + seed) * 0.8) / dens;
    i++;
  }
  parent.add(grp);
  return grp;
}

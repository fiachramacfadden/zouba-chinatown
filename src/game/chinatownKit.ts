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
//   addMural(parent, { a: [40, 270], b: [40, 258], yBottom: 9.5, yTop: 16, seed: 2 })
//   addPintuPagar(parent, { x: 44, z: 289, yaw: 2.1, w: 1.4, h: 1.5, colour: '#2f5d50' })
//   addJalousieShutter(parent, { x: 44, y: 6, z: 289, yaw: 2.1, w: 0.9, h: 2.2, colour: '#3f6f5f', open: 0.3 })
//
// Every builder returns the Object3D it added (so callers can name, hide or count it) and uses shared materials
// and textures (one per kind) so a street full of them stays a handful of programs.
import { HERO_MURAL } from './facades/hero/materials';
import { cjkFont, drawCjkFit } from './signs/cjk';
import * as THREE from 'three';
import { makeCanvas, tex } from './procTex';
import { addContactShadows, blobTexture } from './contactShadows';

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
    // (v04 photo: a bright green shade cloth the facade, its windows and the scaffold read through)
    g.fillStyle = '#4db48f';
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
        d[i + 3] = x % 4 === 1 && y % 4 === 1 ? 40 : 200;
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
  // folds: the cloth hangs in soft vertical pleats between its ties (about 0.9 m, with a finer ripple), so it
  // shades in bands under the sun instead of reading as a flat panel
  const ng = new THREE.PlaneGeometry(f.len, h, Math.max(8, Math.round(f.len * 8)), Math.max(2, Math.round(h / 2)));
  {
    const pa = ng.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < pa.count; i++) {
      const x = pa.getX(i), y = pa.getY(i);
      const tie = 0.5 + 0.5 * Math.cos(((y + h / 2) / 2) * Math.PI * 2); // pulled in at each ledger, bellied between
      pa.setZ(i, (0.07 * Math.sin((x / 0.9) * Math.PI * 2 + kitHash(Math.floor(x / 0.9)) * 2) + 0.03 * Math.sin((x / 0.37) * Math.PI * 2)) * (0.6 + 0.4 * tie));
    }
    ng.computeVertexNormals();
  }
  const net = new THREE.Mesh(
    ng,
    new THREE.MeshStandardMaterial({ map: t, color: o.colour ?? '#ffffff', transparent: true, opacity: 0.86, depthWrite: false, alphaTest: 0.02, roughness: 0.9, side: THREE.DoubleSide })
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
export function addAirconUnit(parent: THREE.Object3D, o: { x: number; y: number; z: number; yaw: number; kind?: 'split' | 'window'; seed?: number; drip?: boolean }) {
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
  grp.traverse((m) => ((m as THREE.Mesh).castShadow = true));
  // condensate and rust: a drip streak down the wall from the unit (every outdoor unit in the photos has one)
  if (o.drip !== false) {
    const dm = once('mat:acDrip:' + ((o.seed ?? 1) % 4), () => new THREE.MeshStandardMaterial({ map: stainTexture((o.seed ?? 1) + 2), transparent: true, opacity: 0.55, depthWrite: false, roughness: 1, polygonOffset: true, polygonOffsetFactor: -2 }));
    const len = 1.2 + r * 1.4;
    const drip = new THREE.Mesh(new THREE.PlaneGeometry(W * 0.7, len), dm);
    drip.position.set(kind === 'split' ? W * 0.1 : 0, -H / 2 - len / 2 + 0.1, 0.012);
    drip.name = 'kit:acDrip';
    drip.receiveShadow = true;
    grp.add(drip);
  }
  grp.position.set(o.x, o.y, o.z);
  grp.rotation.y = o.yaw;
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
    const { c, g } = makeCanvas(512, 512);
    g.scale(2, 2);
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
      // the character: 福 set in Noto Serif SC Black (signs/cjk.ts), never strokes drawn to look like one
      drawCjkFit(g, '福', cx - 56, cy - 56, 112, 112, { style: 'serif', fill: '#b3171f' });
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
  const w = hairMesh(new THREE.CylinderGeometry(0.004, 0.004, drop, 4, 1, true), once('mat:wire4', () => hairline(new THREE.MeshStandardMaterial({ color: '#1d1d1d' }), 0.004)));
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

// ------------------------------------------------------------------ hairline parts (wires, LED drops)

const HAIR_VIEW_H = { value: 853 };
const _hairSize = new THREE.Vector2();
/**
 * Coverage-preserving width for parts thinner than a pixel (a 6 mm wire at 15 m is under one): the vertex shader
 * widens a tube or thin cylinder of radius r to at least `minPx` pixels on screen and the fragment fades it by
 * the same ratio, so it reads as the continuous fine line a camera records, not aliased dashes (v04 judges,
 * 2026-12: "thin, aliased dashes and broken lines").
 */
function hairline(m: THREE.MeshStandardMaterial, r: number, minPx = 1.1) {
  m.transparent = true;
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uHairH = HAIR_VIEW_H;
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nuniform float uHairH;\nvarying float vHairA;')
      .replace(
        '#include <project_vertex>',
        `{
    // the part's own axis point: the vertex less its radial offset (normal is radial on tube and cylinder sides)
    vec3 hc = transformed - objectNormal * ${r.toFixed(4)};
    vec4 hv = modelViewMatrix * vec4(hc, 1.0);
    float px = 2.0 * max(-hv.z, 0.01) / (projectionMatrix[1][1] * uHairH);
    float R = max(${r.toFixed(4)}, ${(minPx / 2).toFixed(3)} * px);
    vHairA = ${r.toFixed(4)} / R;
    transformed = hc + objectNormal * R;
  }
  #include <project_vertex>`,
      );
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying float vHairA;')
      .replace('#include <opaque_fragment>', 'diffuseColor.a *= clamp(vHairA, 0.08, 1.0);\n#include <opaque_fragment>');
  };
  m.customProgramCacheKey = () => 'hair' + r;
  return m;
}
function hairMesh(geo: THREE.BufferGeometry, m: THREE.Material) {
  const mesh = new THREE.Mesh(geo, m);
  mesh.onBeforeRender = (r) => {
    HAIR_VIEW_H.value = r.getDrawingBufferSize(_hairSize).y;
  };
  return mesh;
}

export function addLanternString(parent: THREE.Object3D, o: { a: V3; b: V3; sag?: number; kind?: 'icicle' | 'lantern' | 'bare' | 'curtain'; pitch?: number; seed?: number; drop?: number }) {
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
  const wireMat = once('mat:wire', () => hairline(new THREE.MeshStandardMaterial({ color: '#1d1d1d' }), 0.006));
  const curve = new THREE.CatmullRomCurve3(pts);
  grp.add(hairMesh(new THREE.TubeGeometry(curve, N, 0.006, 4, false), wireMat));
  const len = curve.getLength();
  const pitch = o.pitch ?? (kind === 'icicle' ? 0.22 : kind === 'curtain' ? 0.28 : kind === 'lantern' ? 1.6 : 99);
  const geos: THREE.BufferGeometry[] = [];
  for (let s = pitch / 2, i = 0; s < len; s += pitch, i++) {
    const p = curve.getPointAt(s / len);
    if (kind === 'icicle') {
      // (short drops, 15-45 cm: the long ones read as rain streaks across the towers by day)
      const l = 0.15 + kitHash((o.seed ?? 1) * 17 + i) * 0.3;
      const g = new THREE.CylinderGeometry(0.004, 0.004, l, 4, 1, true);
      g.translate(p.x, p.y - l / 2, p.z);
      geos.push(g);
    } else if (kind === 'curtain') {
      // a light curtain: long strands hung close along the catenary, ragged at the foot (the v04 photo's net over
      // the street: 1.5-2 m strands every 25-30 cm, reading by day as fine pale lines against the sky)
      const d = o.drop ?? 1.8;
      const l = d * (0.55 + 0.45 * kitHash((o.seed ?? 1) * 31 + i * 1.7));
      const g = new THREE.CylinderGeometry(0.0035, 0.0035, l, 3, 1, true);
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
    // (strands darker and under a pixel wide: in the v04 photo they are dark wire against the sky, the bulbs too small to
    // read at 20 m; ours drew as bright white bars)
    const m = kind === 'curtain'
      ? once('mat:curtain', () => hairline(new THREE.MeshStandardMaterial({ color: '#d9d6cc', emissive: '#fff1cf', emissiveIntensity: 0.05, roughness: 0.5, opacity: 0.55 }), 0.0035, 0.8))
      : kind === 'icicle'
      ? once('mat:icicle', () => {
          // by day an unlit LED drop is a faint grey thread against the sky: pale and part-transparent, so the strands
          // do not draw as rain across the towers
          const m = hairline(new THREE.MeshStandardMaterial({ color: '#9d9b95', emissive: '#fff1cf', emissiveIntensity: 0.02, roughness: 0.5, opacity: 0.4 }), 0.004, 0.7);
          return m;
        })
      : once('mat:lanternSilk', () => new THREE.MeshStandardMaterial({ color: '#c8161d', emissive: '#4a0505', roughness: 0.6 }));
    grp.add(kind === 'icicle' || kind === 'curtain' ? hairMesh(mergeSimple(geos), m) : new THREE.Mesh(mergeSimple(geos), m));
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
  g.font = cjkFont(fs, 'serif');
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
// ------------------------------------------------------------------ hand-made signs and posters

const SIGN_LINES = [
  ['3 FOR $10'], ['SALE', '50% OFF'], ['$5 ONLY'], ['特价'], ['TOURIST SIM', 'CARD HERE'], ['NO DURIAN', 'PLEASE'],
  ['OPEN', '10am - 9pm'], ['CLOSED', 'MONDAY'], ['MAGNETS', '$2 / 3 for $5'], ['老字号'], ['SHIOK PRICE!'],
  ['WE MOVED', 'NEXT DOOR'], ['NO CHANGE', 'FOR $50'], ['平卖'], ['KOPI $1.80'],
  ['STAFF WANTED', 'ask inside'], ['PRIVATE', 'NO ENTRY'], ['WIFI', 'ask counter'], ['TAX FREE'],
];
const PAPER = ['#f7f4ea', '#fdf3a7', '#ffd23f', '#f9c6d0', '#c8f0c8', '#ffffff', '#ffb347', '#e9e4d2'];
const INK = ['#1b1b1b', '#c62828', '#1a3e8f', '#1b1b1b', '#0f5d2a'];

function posterTexture(seed: number, wPx: number, hPx: number, single = false): THREE.Texture {
  return once(`tex:posters:${seed}:${wPx}x${hPx}:${single ? 1 : 0}`, () => {
    const { c, g } = makeCanvas(wPx, hPx);
    g.clearRect(0, 0, wPx, hPx);
    const r = (k: number) => kitHash(seed * 71.3 + k * 3.7);
    const n = single ? 1 : Math.max(3, Math.floor(wPx / 85) + Math.floor(r(1) * 2));
    for (let i = 0; i < n; i++) {
      const sw = single ? wPx * 0.96 : Math.min((wPx / n) * 1.15, 70 + r(i * 5 + 2) * 70);
      const sh = single ? hPx * 0.96 : Math.min(hPx * 0.8, sw * (0.7 + r(i * 5 + 3) * 0.7));
      const x = single ? wPx * 0.02 : (i + 0.5) * (wPx / n) - sw / 2 + (r(i * 5 + 4) - 0.5) * 12;
      const y = single ? hPx * 0.02 : (hPx - sh) * (0.1 + r(i * 5 + 5) * 0.7);
      const rot = single ? 0 : (r(i * 5 + 6) - 0.5) * 0.16;
      g.save();
      g.translate(x + sw / 2, y + sh / 2);
      g.rotate(rot);
      const printed = r(i * 5 + 7) < 0.3;
      if (!single) {
        g.fillStyle = 'rgba(0,0,0,0.18)';
        g.fillRect(-sw / 2 + 2, -sh / 2 + 3, sw, sh);
      }
      g.fillStyle = printed ? '#f2efe6' : PAPER[Math.floor(r(i * 5 + 8) * PAPER.length)];
      g.fillRect(-sw / 2, -sh / 2, sw, sh);
      if (printed) {
        // a printed poster: a colour block, a title band and lines of small print
        g.fillStyle = ['#c8322a', '#1f5fa8', '#e8743b', '#2f7d3a'][Math.floor(r(i * 5 + 9) * 4)];
        g.fillRect(-sw / 2 + 4, -sh / 2 + 4, sw - 8, sh * 0.45);
        g.fillStyle = '#fff';
        g.fillRect(-sw / 2 + 8, -sh / 2 + sh * 0.12, sw * 0.5, Math.max(3, sh * 0.05));
        g.fillStyle = '#333';
        for (let k = 0; k < 4; k++) g.fillRect(-sw / 2 + 6, -sh / 2 + sh * 0.55 + k * sh * 0.09, sw * (0.5 + r(i * 9 + k) * 0.4), Math.max(2, sh * 0.03));
      } else {
        // hand lettering in marker, on an uneven baseline
        const lines = SIGN_LINES[Math.floor(r(i * 5 + 10) * SIGN_LINES.length)];
        const ink = INK[Math.floor(r(i * 5 + 11) * INK.length)];
        g.fillStyle = ink;
        const fs = Math.min(sw / (Math.max(...lines.map((l) => l.length)) * 0.62), sh / (lines.length * 1.5));
        g.font = `bold ${Math.round(fs)}px "Marker Felt", "Chalkboard SE", "Bradley Hand", cursive`;
        g.textAlign = 'center';
        g.textBaseline = 'middle';
        lines.forEach((l, k) => {
          g.save();
          g.rotate((r(i * 13 + k) - 0.5) * 0.06);
          if (/[\u3400-\u9fff]/.test(l)) {
            // Chinese: set straight in the CJK face (a glyph is never jittered or bent)
            g.font = cjkFont(fs, 'sans');
            g.fillText(l, 0, (k - (lines.length - 1) / 2) * fs * 1.25);
            g.font = `bold ${Math.round(fs)}px "Marker Felt", "Chalkboard SE", "Bradley Hand", cursive`;
            g.restore();
            return;
          }
          // letter by letter, each a little off the line and size: hand lettering, not a typeset line
          const y0 = (k - (lines.length - 1) / 2) * fs * 1.25;
          let x0 = -g.measureText(l).width / 2;
          g.textAlign = 'left';
          for (let q = 0; q < l.length; q++) {
            const ch = l[q];
            g.save();
            g.translate(x0, y0 + (r(i * 31 + k * 7 + q) - 0.5) * fs * 0.12);
            g.rotate((r(i * 37 + k * 5 + q) - 0.5) * 0.12);
            g.fillText(ch, 0, 0);
            g.restore();
            x0 += g.measureText(ch).width * (0.96 + r(i * 41 + q) * 0.1);
          }
          g.textAlign = 'center';
          g.restore();
        });
        if (r(i * 5 + 12) < 0.4) {
          g.strokeStyle = ink;
          g.lineWidth = 2;
          g.beginPath();
          g.moveTo(-sw * 0.35, sh * 0.38);
          g.lineTo(sw * 0.35, sh * 0.36);
          g.stroke();
        }
      }
      // sun fading at the top, grime towards the bottom
      const fade = g.createLinearGradient(0, -sh / 2, 0, sh / 2);
      fade.addColorStop(0, `rgba(255,250,235,${0.05 + r(i * 5 + 13) * 0.2})`);
      fade.addColorStop(1, `rgba(120,100,70,${0.08 + r(i * 5 + 14) * 0.18})`);
      g.fillStyle = fade;
      g.fillRect(-sw / 2, -sh / 2, sw, sh);
      if (!single) {
        // tape at two or four corners: translucent, yellowed
        g.fillStyle = 'rgba(235,225,190,0.75)';
        const corners = r(i * 5 + 15) < 0.5 ? [[-1, -1], [1, -1]] : [[-1, -1], [1, -1], [-1, 1], [1, 1]];
        for (const [cx, cy] of corners) {
          g.save();
          g.translate((cx * sw) / 2, (cy * sh) / 2);
          g.rotate(cx * cy * 0.7);
          g.fillRect(-11, -4, 22, 8);
          g.restore();
        }
      }
      g.restore();
    }
    if (!single)
      // old tape and torn paper left from earlier sheets
      for (let k = 0; k < 4; k++) {
        g.fillStyle = k % 2 ? 'rgba(225,215,180,0.6)' : 'rgba(245,240,225,0.55)';
        g.save();
        g.translate(r(50 + k) * wPx, hPx * (0.2 + r(60 + k) * 0.6));
        g.rotate((r(70 + k) - 0.5) * 1.2);
        g.fillRect(-9, -4, 18 + r(80 + k) * 14, 7);
        g.restore();
      }
    return tex(c, true, false);
  });
}

/**
 * Hand-made signs, printed posters and taped notices on a wall, pier, shutter or kiosk side (any street): from a to
 * b (the frontage's normal faces the street), between yBottom and yTop, a hair in front. One plane and one canvas
 * texture (cached by seed and size).
 */
export function addPosterCluster(parent: THREE.Object3D, o: { a: V2; b: V2; yBottom: number; yTop: number; out?: number; seed?: number }) {
  const f = frontage(o.a, o.b);
  const h = o.yTop - o.yBottom;
  const wPx = Math.max(128, Math.min(1024, Math.round((f.len * 200) / 64) * 64)), hPx = Math.max(128, Math.min(512, Math.round((h * 200) / 64) * 64));
  const m = new THREE.Mesh(
    new THREE.PlaneGeometry(f.len, h),
    new THREE.MeshStandardMaterial({ map: posterTexture(o.seed ?? 1, wPx, hPx), transparent: true, alphaTest: 0.05, roughness: 0.85, polygonOffset: true, polygonOffsetFactor: -2 })
  );
  const out = o.out ?? 0.015;
  m.position.set((o.a[0] + o.b[0]) / 2 + f.nx * out, (o.yBottom + o.yTop) / 2, (o.a[1] + o.b[1]) / 2 + f.nz * out);
  m.rotation.y = f.yawNormal;
  m.name = 'kit:posters';
  m.receiveShadow = true;
  parent.add(m);
  return m;
}

/** Menu boards and hand-made signs hanging under an awning or canopy edge on short wires, a little askew (any street). */
export function addHangingMenus(parent: THREE.Object3D, o: { a: V2; b: V2; y: number; drop?: number; seed?: number; every?: number }) {
  const f = frontage(o.a, o.b);
  const grp = new THREE.Group();
  grp.name = 'kit:hangingMenus';
  const seed = o.seed ?? 1, every = o.every ?? 2.6;
  const wire = once('mat:menuWire', () => new THREE.MeshStandardMaterial({ color: '#2a2a2a', roughness: 0.6 }));
  let k = 0;
  for (let s = 0.6 + kitHash(seed) * 0.8; s < f.len - 0.4; s += every * (0.7 + kitHash(seed + s) * 0.6)) {
    // A4 to A3 card, a few larger boards (the photo's boards are 0.3 to 0.6 m across)
    const w = 0.3 + kitHash(seed * 3 + k) * 0.25, h = w * (0.7 + kitHash(seed * 5 + k) * 0.6);
    const drop = (o.drop ?? 0.25) + kitHash(seed * 7 + k) * 0.2;
    const t = posterTexture(seed * 97 + k, 128, Math.max(64, Math.round((128 * h) / w / 16) * 16), true);
    // two faces back to back (one double-sided plane reads mirrored from behind), each lettered the right way round
    const board = new THREE.Group();
    const bm = new THREE.MeshStandardMaterial({ map: t, roughness: 0.7 });
    for (const flip of [0, Math.PI]) {
      const face = new THREE.Mesh(new THREE.PlaneGeometry(w, h), bm);
      face.rotation.y = flip;
      face.position.z = flip ? -0.004 : 0.004;
      face.castShadow = true;
      board.add(face);
    }
    const x = o.a[0] + f.ux * s, z = o.a[1] + f.uz * s;
    board.position.set(x, o.y - drop - h / 2, z);
    // facing along the frontage, to the people walking up it (as the photo's terrace boards hang), a little askew
    board.rotation.y = f.yawRun + (kitHash(seed * 11 + k) - 0.5) * 0.4;
    board.rotation.z = (kitHash(seed * 13 + k) - 0.5) * 0.08;
    grp.add(board);
    for (const sx of [-w * 0.4, w * 0.4]) {
      const wl = hairMesh(new THREE.CylinderGeometry(0.004, 0.004, drop, 4, 1, true), once('mat:wire4', () => hairline(new THREE.MeshStandardMaterial({ color: '#1d1d1d' }), 0.004)));
      wl.position.set(x + f.nx * sx, o.y - drop / 2, z + f.nz * sx);
      grp.add(wl);
    }
    k++;
  }
  parent.add(grp);
  return grp;
}

/**
 * Contact shadow: a soft dark blob on the paving under something standing on it (local to `grp`, w x d metres,
 * at floor height y). The sun's shadow map leaves small things floating where they meet the ground; the sky and
 * bounce light they hide from the paving right under them is what the eye reads as contact.
 */
export function kitContact(grp: THREE.Object3D, w: number, d: number, y: number, darkness = 0.55) {
  const mat = once(`mat:contact:${darkness}`, () => new THREE.MeshBasicMaterial({ color: '#0d0a08', map: blobTexture(), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, opacity: darkness }));
  const geo = once('geo:contact', () => new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2));
  const m = new THREE.Mesh(geo, mat);
  m.scale.set(w / 2 + 0.12, 1, d / 2 + 0.12);
  m.position.y = y + 0.02; // over the hero paving's relief (it stands up to 2 cm above the nominal level)
  m.renderOrder = 1;
  m.name = 'kit:contact';
  grp.add(m);
  return m;
}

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
  const contact: { x: number; z: number; r: number }[] = [];
  const place = (m: THREE.Mesh, s: number, d: number, y: number, rot = 0) => {
    m.position.set(o.a[0] + f.ux * s + f.nx * d, y, o.a[1] + f.uz * s + f.nz * d);
    // the bottom of a stack (or a pot): a contact shadow under it
    if (y < y0 + 0.5) contact.push({ x: m.position.x, z: m.position.z, r: 0.42 });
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
  addContactShadows(grp, contact, y0 + 0.016, 0.6, 'kit:clutterContact');
  parent.add(grp);
  return grp;
}

// ------------------------------------------------------------------ murals

export function muralTexture(seed: number, aspect: number): THREE.Texture {
  return once(`tex:mural:${seed}:${aspect.toFixed(2)}`, () => {
    // A commissioned street mural in the flat illustrated style of the 2026-01-10 photo: every part filled, outlined in
    // dark ink, big botanical shapes (frangipani, monstera, palm fronds), a blue roundel with a white tree in it, a row of
    // townsfolk across the top, a tea-shop scene, all painted over a warm yellow ground. No lettering.
    const W = 1536, H = Math.max(512, Math.min(2560, Math.round(1536 / aspect)));
    const { c, g } = makeCanvas(W, H);
    const r = (k: number) => kitHash(seed * 97.1 + k);
    const ink = '#2b2420';
    const outline = (w = 6) => { g.strokeStyle = ink; g.lineWidth = w; g.lineJoin = 'round'; g.stroke(); };
    const sky = g.createLinearGradient(0, 0, 0, H);
    sky.addColorStop(0, '#f6d66a');
    sky.addColorStop(0.5, '#f3e3a8');
    sky.addColorStop(1, '#e9c56a');
    g.fillStyle = sky;
    g.fillRect(0, 0, W, H);
    // soft painted bands behind everything
    const bands = ['#a8d5c8', '#f2b6a0', '#cfe3a6', '#9cc7e8'];
    for (let i = 0; i < 6; i++) {
      g.fillStyle = bands[i % bands.length];
      g.beginPath();
      const y = H * (0.25 + 0.13 * i);
      g.moveTo(0, y);
      for (let x = 0; x <= W; x += 64) g.lineTo(x, y + Math.sin(x / 180 + i * 1.7) * 40 + r(i) * 30);
      g.lineTo(W, y + 90);
      g.lineTo(0, y + 90);
      g.closePath();
      g.globalAlpha = 0.55;
      g.fill();
      g.globalAlpha = 1;
    }
    const leaf = (x: number, y: number, len: number, wid: number, a: number, col: string) => {
      g.save(); g.translate(x, y); g.rotate(a);
      g.beginPath(); g.moveTo(0, 0); g.quadraticCurveTo(len * 0.5, -wid, len, 0); g.quadraticCurveTo(len * 0.5, wid, 0, 0);
      g.fillStyle = col; g.fill(); outline(4);
      g.beginPath(); g.moveTo(0, 0); g.lineTo(len * 0.95, 0); g.strokeStyle = 'rgba(20,40,20,0.6)'; g.lineWidth = 3; g.stroke();
      for (let k = 1; k < 6; k++) { g.beginPath(); g.moveTo(len * k / 6, 0); g.lineTo(len * k / 6 + len * 0.08, -wid * 0.6); g.moveTo(len * k / 6, 0); g.lineTo(len * k / 6 + len * 0.08, wid * 0.6); g.stroke(); }
      g.restore();
    };
    const greens = ['#3f8a4a', '#5aa35a', '#2f6e3e', '#7bbf5e', '#4b9a6a'];
    // fronds and leaves over the lower two thirds
    for (let i = 0; i < 70; i++) {
      const x = r(200 + i) * W, y = H * (0.35 + 0.65 * r(300 + i)), L = 120 + 220 * r(400 + i);
      leaf(x, y, L, L * (0.22 + 0.15 * r(500 + i)), -Math.PI / 2 + (r(600 + i) - 0.5) * 2.4, greens[i % greens.length]);
    }
    // the blue roundel with a white tree
    const rx = W * 0.7, ry = H * 0.55, rr = Math.min(W, H) * 0.27;
    g.beginPath(); g.arc(rx, ry, rr, 0, Math.PI * 2); g.fillStyle = '#1f56a6'; g.fill(); outline(10);
    g.beginPath(); g.arc(rx, ry, rr * 0.9, 0, Math.PI * 2); g.strokeStyle = '#e9eef6'; g.lineWidth = 6; g.stroke();
    g.strokeStyle = '#f3f5f8'; g.lineCap = 'round';
    const branch = (x: number, y: number, a: number, l: number, d: number) => {
      if (d > 6 || l < 6) return;
      const x2 = x + Math.cos(a) * l, y2 = y + Math.sin(a) * l;
      g.lineWidth = Math.max(2, 14 - d * 2.2); g.beginPath(); g.moveTo(x, y); g.lineTo(x2, y2); g.stroke();
      branch(x2, y2, a - 0.45 - r(d * 7 + x) * 0.2, l * 0.72, d + 1);
      branch(x2, y2, a + 0.45 + r(d * 9 + y) * 0.2, l * 0.72, d + 1);
    };
    branch(rx, ry + rr * 0.75, -Math.PI / 2, rr * 0.42, 0);
    for (let k = 0; k < 90; k++) {
      const a = r(700 + k) * Math.PI * 2, d = rr * (0.2 + 0.6 * Math.sqrt(r(800 + k)));
      g.fillStyle = 'rgba(240,244,250,0.9)'; g.beginPath(); g.ellipse(rx + Math.cos(a) * d, ry - rr * 0.1 + Math.sin(a) * d * 0.7, 9, 5, a, 0, Math.PI * 2); g.fill();
    }
    // big frangipani flowers
    const flower = (x: number, y: number, fr: number) => {
      for (let p = 0; p < 5; p++) {
        const a = (p / 5) * Math.PI * 2 + r(x);
        g.beginPath(); g.ellipse(x + Math.cos(a) * fr * 0.55, y + Math.sin(a) * fr * 0.55, fr * 0.62, fr * 0.32, a, 0, Math.PI * 2);
        const pg = g.createRadialGradient(x, y, 0, x, y, fr);
        pg.addColorStop(0, '#f7c232'); pg.addColorStop(0.35, '#fbf3dc'); pg.addColorStop(1, '#ffffff');
        g.fillStyle = pg; g.fill(); outline(4);
      }
    };
    for (let i = 0; i < 7; i++) flower(W * (0.1 + 0.55 * r(20 + i)), H * (0.42 + 0.5 * r(30 + i)), 60 + 70 * r(40 + i));
    // a tea-shop scene lower left: a stall with a striped awning, a teapot and cups
    {
      const x0 = W * 0.06, y0 = H * 0.66, w = W * 0.32, h = H * 0.18;
      g.fillStyle = '#c9473a'; g.fillRect(x0, y0 + h * 0.3, w, h * 0.7); g.beginPath(); g.rect(x0, y0 + h * 0.3, w, h * 0.7); outline(6);
      for (let k = 0; k < 8; k++) { g.fillStyle = k % 2 ? '#f5efe0' : '#2f7d6d'; g.beginPath(); g.moveTo(x0 + (k * w) / 8, y0 + h * 0.3); g.lineTo(x0 + ((k + 1) * w) / 8, y0 + h * 0.3); g.lineTo(x0 + ((k + 0.5) * w) / 8, y0 + h * 0.45); g.closePath(); g.fill(); }
      g.beginPath(); g.moveTo(x0 - 10, y0 + h * 0.3); g.lineTo(x0 + w + 10, y0 + h * 0.3); outline(8);
      g.fillStyle = '#f0e6cf'; g.beginPath(); g.ellipse(x0 + w * 0.3, y0 + h * 0.18, w * 0.08, h * 0.12, 0, 0, Math.PI * 2); g.fill(); outline(5);
      for (let k = 0; k < 3; k++) { g.fillStyle = '#ffffff'; g.beginPath(); g.rect(x0 + w * (0.5 + k * 0.12), y0 + h * 0.12, w * 0.07, h * 0.15); g.fill(); outline(4); }
    }
    // the row of townsfolk across the top: proper figures (head, hair, torso, arms), each in its own clothes
    const shirts = ['#e2574c', '#3d9bd6', '#f2b33d', '#6cbf6a', '#c873b8', '#ef8f3a', '#ffffff', '#4a6fb5'];
    const skins = ['#f3c9a3', '#e0ac7e', '#c98b5e', '#f6d2b0'];
    const n = 9;
    for (let i = 0; i < n; i++) {
      const px = W * ((i + 0.5) / n) + (r(60 + i) - 0.5) * 30, s = H * 0.055 * (0.85 + 0.3 * r(80 + i)), py = H * 0.1 + (r(70 + i) - 0.5) * 20;
      g.fillStyle = shirts[i % shirts.length];
      g.beginPath(); g.moveTo(px - s * 0.9, py + s * 3.4); g.quadraticCurveTo(px - s * 1.0, py + s * 1.1, px, py + s * 1.0); g.quadraticCurveTo(px + s * 1.0, py + s * 1.1, px + s * 0.9, py + s * 3.4); g.closePath(); g.fill(); outline(5);
      g.fillStyle = skins[i % skins.length];
      for (const sx of [-1, 1]) { g.beginPath(); g.ellipse(px + sx * s * 1.05, py + s * 2.1, s * 0.22, s * 0.8, sx * 0.25, 0, Math.PI * 2); g.fill(); outline(4); }
      g.beginPath(); g.arc(px, py, s * 0.75, 0, Math.PI * 2); g.fill(); outline(5);
      g.fillStyle = i % 3 === 1 ? '#7a4a2a' : '#1f1a18';
      g.beginPath(); g.arc(px, py - s * 0.15, s * 0.78, Math.PI * 1.05, Math.PI * 1.95); g.closePath(); g.fill();
      g.fillStyle = ink; g.beginPath(); g.arc(px - s * 0.25, py + s * 0.05, s * 0.08, 0, Math.PI * 2); g.arc(px + s * 0.25, py + s * 0.05, s * 0.08, 0, Math.PI * 2); g.fill();
      g.beginPath(); g.arc(px, py + s * 0.25, s * 0.25, 0.2, Math.PI - 0.2); g.strokeStyle = ink; g.lineWidth = 3; g.stroke();
    }
    // weathering: soft streaks from the coping and a dusty foot
    for (let i = 0; i < 60; i++) {
      const x = r(100 + i) * W, l = 60 + r(140 + i) * H * 0.35;
      const gr = g.createLinearGradient(0, 0, 0, l);
      gr.addColorStop(0, 'rgba(60,50,40,0.16)');
      gr.addColorStop(1, 'rgba(60,50,40,0)');
      g.fillStyle = gr;
      g.fillRect(x, 0, 3 + r(180 + i) * 10, l);
    }
    const t = tex(c, true, false);
    t.anisotropy = 8;
    return t;
  });
}

/** A painted mural on a gable or party wall, a hair proud of it: a -> b along the wall, from yBottom to yTop. */
export function addMural(parent: THREE.Object3D, o: { a: V2; b: V2; yBottom: number; yTop: number; out?: number; seed?: number }) {
  const f = frontage(o.a, o.b);
  const h = o.yTop - o.yBottom;
  const m = new THREE.Mesh(
    new THREE.PlaneGeometry(f.len, h),
    new THREE.MeshStandardMaterial({ map: muralTexture(o.seed ?? 1, f.len / h), roughness: 0.85, polygonOffset: true, polygonOffsetFactor: -2 })
  );
  const out = o.out ?? 0.04;
  m.position.set((o.a[0] + o.b[0]) / 2 + f.nx * out, o.yBottom + h / 2, (o.a[1] + o.b[1]) / 2 + f.nz * out);
  m.rotation.y = f.yawNormal;
  m.receiveShadow = true;
  m.name = 'kit:mural';
  parent.add(m);
  return m;
}

/** A mural painted into the hero plaster walls themselves (facades/hero/materials.ts HERO_MURAL): a -> b along the
 *  wall face, yBottom..yTop. One per scene; it only shows where a hero plaster wall stands on that line. */
export function paintMural(o: { a: V2; b: V2; yBottom: number; yTop: number; seed?: number }) {
  const f = frontage(o.a, o.b);
  HERO_MURAL.uHMural.value = muralTexture(o.seed ?? 1, f.len / (o.yTop - o.yBottom));
  HERO_MURAL.uHMuralA.value.set(o.a[0], o.a[1]);
  HERO_MURAL.uHMuralB.value.set(o.b[0], o.b[1]);
  HERO_MURAL.uHMuralY.value.set(o.yBottom, o.yTop);
  HERO_MURAL.uHMuralOn.value = 1;
}

// ------------------------------------------------------------------ street-front advertising

function wrapText(g: CanvasRenderingContext2D, text: string, x: number, y: number, maxW: number, lh: number) {
  const words = text.split(' ');
  let line = '';
  for (const w of words) {
    const t = line ? line + ' ' + w : w;
    if (g.measureText(t).width > maxW && line) {
      g.fillText(line, x, y);
      y += lh;
      line = w;
    } else line = t;
  }
  if (line) g.fillText(line, x, y);
  return y + lh;
}

/** A printed pull-up banner standee (aluminium foot, printed fabric): title, an illustration, a code square. */
export function addStandee(parent: THREE.Object3D, o: { x: number; z: number; yaw: number; w?: number; h?: number; title?: string; seed?: number; bg?: string; y?: number }) {
  const w = o.w ?? 0.85, h = o.h ?? 2.0, seed = o.seed ?? 1;
  const { c, g } = makeCanvas(256, Math.round((256 * h) / w));
  g.fillStyle = o.bg ?? '#f4f1ea';
  g.fillRect(0, 0, c.width, c.height);
  g.fillStyle = '#1b1b1b';
  g.font = 'bold 30px sans-serif';
  let y = wrapText(g, (o.title ?? 'Chinatown stories, told by its people').toUpperCase(), 14, 50, 228, 32);
  g.font = '15px sans-serif';
  g.fillStyle = '#444';
  y = wrapText(g, 'Step inside for the stories of the people who lived here', 14, y + 6, 228, 18);
  // illustration: a figure in a red jacket and a big leaf motif
  const r = (k: number) => kitHash(seed * 13 + k);
  g.fillStyle = '#e8743b';
  g.beginPath();
  g.arc(70, y + 120, 54, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = '#c62828';
  g.fillRect(52 + r(1) * 10, y + 70, 36, 70);
  g.fillStyle = '#f0c8a0';
  g.beginPath();
  g.arc(70, y + 58, 14, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = '#d9a42b';
  for (let k = 0; k < 3; k++) {
    g.beginPath();
    g.arc(170 + k * 22, c.height - 120 + (k % 2) * 20, 26, 0, Math.PI * 2);
    g.fill();
  }
  g.fillStyle = '#111';
  g.fillRect(180, y + 4, 56, 56);
  g.fillStyle = '#fff';
  for (let k = 0; k < 40; k++) if (r(10 + k) < 0.5) g.fillRect(183 + (k % 7) * 7.5, y + 7 + Math.floor(k / 7) * 7.5, 6, 6);
  const t = tex(c, true, false);
  const grp = new THREE.Group();
  grp.name = 'kit:standee';
  const face = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshStandardMaterial({ map: t, roughness: 0.7, side: THREE.DoubleSide }));
  face.position.y = (o.y ?? 0.1) + 0.06 + h / 2;
  face.castShadow = true;
  grp.add(face);
  const foot = new THREE.Mesh(new THREE.BoxGeometry(w + 0.04, 0.06, 0.22), once('mat:alu', () => new THREE.MeshStandardMaterial({ color: '#b8bcc0', metalness: 0.8, roughness: 0.35 })));
  foot.position.y = (o.y ?? 0.1) + 0.03;
  grp.add(foot);
  kitContact(grp, w + 0.1, 0.3, o.y ?? 0.1);
  grp.position.set(o.x, 0, o.z);
  grp.rotation.y = o.yaw;
  parent.add(grp);
  return grp;
}

/** A folding A-frame pavement board, printed both sides (bright header, a photo block, a few lines). */
export function addABoard(parent: THREE.Object3D, o: { x: number; z: number; yaw: number; colour?: string; title?: string; y?: number; seed?: number }) {
  const { c, g } = makeCanvas(128, 224);
  g.fillStyle = o.colour ?? '#f2c230';
  g.fillRect(0, 0, 128, 224);
  g.fillStyle = '#c62828';
  g.fillRect(8, 10, 112, 10);
  g.fillStyle = '#1b1b1b';
  g.font = 'bold 17px sans-serif';
  wrapText(g, (o.title ?? 'Foot reflexology 30 min').toUpperCase(), 10, 42, 108, 18);
  g.fillStyle = '#7a8a9a';
  g.fillRect(10, 90, 108, 70);
  g.fillStyle = '#d8b090';
  g.beginPath();
  g.arc(50, 125, 22, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = '#c62828';
  g.font = 'bold 22px sans-serif';
  g.fillText('PROMO', 18, 200);
  const t = tex(c, true, false);
  const mat = new THREE.MeshStandardMaterial({ map: t, roughness: 0.6, side: THREE.DoubleSide });
  const grp = new THREE.Group();
  grp.name = 'kit:aboard';
  for (const side of [-1, 1]) {
    const p = new THREE.Mesh(new THREE.PlaneGeometry(0.6, 1.05), mat);
    p.position.set(0, (o.y ?? 0.1) + 0.5, side * 0.12);
    p.rotation.x = side * 0.22;
    if (side < 0) p.rotation.y = Math.PI;
    p.castShadow = true;
    grp.add(p);
  }
  kitContact(grp, 0.65, 0.45, o.y ?? 0.1);
  grp.position.set(o.x, 0, o.z);
  grp.rotation.y = o.yaw;
  parent.add(grp);
  return grp;
}

/** A small LED box sign on a wall bracket: dark face, one glyph or short word in lit LED dots. */
export function addLedSign(parent: THREE.Object3D, o: { x: number; y: number; z: number; yaw: number; glyph?: string; colour?: string; size?: number }) {
  const sz = o.size ?? 0.6;
  const { c, g } = makeCanvas(128, 128);
  g.fillStyle = '#0d0f14';
  g.fillRect(0, 0, 128, 128);
  g.fillStyle = o.colour ?? '#3b7bff';
  g.font = 'bold 110px sans-serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText(o.glyph ?? '$', 64, 70);
  // dot screen over the glyph
  const id = g.getImageData(0, 0, 128, 128);
  for (let y = 0; y < 128; y++)
    for (let x = 0; x < 128; x++) if (x % 4 === 3 || y % 4 === 3) {
      const i = (y * 128 + x) * 4;
      id.data[i] *= 0.25;
      id.data[i + 1] *= 0.25;
      id.data[i + 2] *= 0.25;
    }
  g.putImageData(id, 0, 0);
  const t = tex(c, true, false);
  const grp = new THREE.Group();
  grp.name = 'kit:ledSign';
  const box = new THREE.Mesh(new THREE.BoxGeometry(sz, sz, 0.12), once('mat:signBox', () => new THREE.MeshStandardMaterial({ color: '#1a1a1a', roughness: 0.5 })));
  grp.add(box);
  const face = new THREE.Mesh(new THREE.PlaneGeometry(sz * 0.92, sz * 0.92), new THREE.MeshStandardMaterial({ map: t, emissiveMap: t, emissive: '#ffffff', emissiveIntensity: 1.2, roughness: 0.3 }));
  face.position.z = 0.061;
  grp.add(face);
  const back = face.clone();
  back.rotation.y = Math.PI;
  back.position.z = -0.061;
  grp.add(back);
  grp.position.set(o.x, o.y, o.z);
  grp.rotation.y = o.yaw;
  parent.add(grp);
  return grp;
}

/** A red-lacquered timber kiosk booth with a little tiled gable, a printed panel inside (an information point). */
export function addPavilionBooth(parent: THREE.Object3D, o: { x: number; z: number; yaw: number; y?: number }) {
  const red = once('mat:lacquer', () => new THREE.MeshStandardMaterial({ color: '#b5341f', roughness: 0.45 }));
  const gold = once('mat:boothGold', () => new THREE.MeshStandardMaterial({ color: '#c9a04a', roughness: 0.4, metalness: 0.5 }));
  const grp = new THREE.Group();
  grp.name = 'kit:pavilionBooth';
  const y0 = o.y ?? 0.1;
  for (const sx of [-0.5, 0.5]) {
    const p = new THREE.Mesh(new THREE.BoxGeometry(0.08, 2.2, 0.08), red);
    p.position.set(sx, y0 + 1.1, 0);
    grp.add(p);
  }
  const lintel = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.12, 0.14), red);
  lintel.position.set(0, y0 + 2.2, 0);
  grp.add(lintel);
  const roof = new THREE.Mesh(new THREE.ConeGeometry(0.85, 0.35, 4, 1), red);
  roof.rotation.y = Math.PI / 4;
  roof.scale.set(1, 1, 0.45);
  roof.position.set(0, y0 + 2.45, 0);
  grp.add(roof);
  const panel = addStandee(grp, { x: 0, z: -0.02, yaw: 0, w: 0.86, h: 1.25, title: 'Ask about our heritage trails', seed: 5, bg: '#f6d9d0', y: y0 + 0.5 });
  void panel;
  const base = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.12, 0.4), gold);
  base.position.set(0, y0 + 0.06, 0);
  grp.add(base);
  grp.traverse((m) => ((m as THREE.Mesh).castShadow = true));
  kitContact(grp, 1.2, 0.5, y0);
  grp.position.set(o.x, 0, o.z);
  grp.rotation.y = o.yaw;
  parent.add(grp);
  return grp;
}

// ------------------------------------------------------------------ canvas awnings

function canvasTexture(colour: string, stripe: string | null): THREE.Texture {
  return once(`tex:canvas:${colour}:${stripe}`, () => {
    const W = 256, H = 256;
    const { c, g } = makeCanvas(W, H);
    g.fillStyle = colour;
    g.fillRect(0, 0, W, H);
    if (stripe) {
      g.fillStyle = stripe;
      for (let x = 0; x < W; x += 64) g.fillRect(x, 0, 32, H);
    }
    // weave, then years of sun (paler at the top, the fixed edge) and rain (dirt run down to the valance)
    const id = g.getImageData(0, 0, W, H);
    const d = id.data;
    for (let y = 0; y < H; y++)
      for (let x = 0; x < W; x++) {
        const i = (y * W + x) * 4;
        const weave = (x + y) % 2 ? 0.95 : 1.03;
        const fade = 1.12 - 0.2 * (y / H);
        const run = 1 - 0.28 * Math.max(0, Math.sin(x * 0.21 + Math.sin(x * 0.05) * 3)) ** 6 * (y / H);
        const n = 1 + (kitHash(x * 3.1 + y * 17.3) - 0.5) * 0.1;
        for (let k = 0; k < 3; k++) d[i + k] = Math.min(255, d[i + k] * weave * fade * run * n);
      }
    g.putImageData(id, 0, 0);
    const gr = g.createLinearGradient(0, H * 0.7, 0, H);
    gr.addColorStop(0, 'rgba(40,34,26,0)');
    gr.addColorStop(1, 'rgba(40,34,26,0.35)');
    g.fillStyle = gr;
    g.fillRect(0, 0, W, H);
    return tex(c, true);
  });
}

/**
 * A retractable canvas awning out from a frontage a -> b: fixed at height y, `depth` m out on the street side
 * (`side` +1 = the frontage's left normal, -1 its right), its front bar `drop` m lower. Real ones are never
 * square: each end drops a different amount, the canvas sags between the arms, and some have a valance.
 *   addCanvasAwning(parent, { a: [42, 289], b: [38, 287], y: 2.6, depth: 1.4, drop: 0.35, side: -1, seed: 3 })
 */
export function addCanvasAwning(parent: THREE.Object3D, o: { a: V2; b: V2; y: number; depth: number; drop: number; side?: number; seed?: number; colour?: string; stripe?: string | null; valance?: boolean }) {
  const f = frontage(o.a, o.b);
  const sd = o.side ?? 1;
  const seed = o.seed ?? 1;
  const nx = f.nx * sd, nz = f.nz * sd;
  const tilt = (kitHash(seed * 3.3) - 0.5) * 0.5; // one end lower than the other, by up to a quarter of the drop either way
  const sag = 0.04 + 0.06 * kitHash(seed * 5.1);
  const NU = 10, NV = 5;
  const pos: number[] = [], uv: number[] = [], idx: number[] = [];
  const P = (u: number, v: number): V3 => {
    const x = o.a[0] + f.ux * f.len * u + nx * o.depth * v, z = o.a[1] + f.uz * f.len * u + nz * o.depth * v;
    const dropHere = o.drop * (1 + tilt * (u * 2 - 1));
    const y = o.y - dropHere * v - sag * Math.sin(Math.PI * u) * Math.sin(Math.PI * Math.min(1, v * 1.1)) * (0.5 + 0.5 * v);
    return [x, y, z];
  };
  for (let j = 0; j <= NV; j++)
    for (let i = 0; i <= NU; i++) {
      pos.push(...P(i / NU, j / NV));
      uv.push((i / NU) * f.len / 1.5, j / NV);
    }
  for (let j = 0; j < NV; j++)
    for (let i = 0; i < NU; i++) {
      const k = j * (NU + 1) + i;
      idx.push(k, k + NU + 1, k + 1, k + 1, k + NU + 1, k + NU + 2);
    }
  // valance: a 0.22 m flap hanging from the front bar
  if (o.valance ?? kitHash(seed * 7.7) < 0.6) {
    const base = pos.length / 3;
    for (const dv of [0, 0.22])
      for (let i = 0; i <= NU; i++) {
        const [x, y, z] = P(i / NU, 1);
        pos.push(x, y - dv, z);
        uv.push((i / NU) * f.len / 1.5, dv > 0 ? 1 : 0.85);
      }
    for (let i = 0; i < NU; i++) idx.push(base + i, base + NU + 1 + i, base + i + 1, base + i + 1, base + NU + 1 + i, base + NU + 2 + i);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  const colour = o.colour ?? ['#8a9196', '#6f7a80', '#9a8f80', '#7d8a7a'][Math.floor(kitHash(seed * 2.9) * 4)];
  const t = canvasTexture(colour, o.stripe ?? null);
  const mat = once(`mat:canvas:${colour}:${o.stripe ?? null}`, () => new THREE.MeshStandardMaterial({ map: t, roughness: 0.92, side: THREE.DoubleSide }));
  const grp = new THREE.Group();
  grp.name = 'kit:awning';
  const m = new THREE.Mesh(geo, mat);
  m.castShadow = m.receiveShadow = true;
  grp.add(m);
  // front bar and two folding arms back to the wall
  const steel = once('mat:awningSteel', () => new THREE.MeshStandardMaterial({ color: '#5c6064', roughness: 0.5, metalness: 0.5 }));
  const rod = (p: V3, q: V3, r: number) => {
    const v = new THREE.Vector3(q[0] - p[0], q[1] - p[1], q[2] - p[2]);
    const g = new THREE.CylinderGeometry(r, r, v.length(), 6);
    const mm = new THREE.Mesh(g, steel);
    mm.position.set((p[0] + q[0]) / 2, (p[1] + q[1]) / 2, (p[2] + q[2]) / 2);
    mm.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), v.normalize());
    mm.castShadow = true;
    grp.add(mm);
  };
  rod(P(0, 1), P(1, 1), 0.022);
  for (const u of [0.08, 0.92]) {
    const [fx, fy, fz] = P(u, 1);
    const [wx, , wz] = P(u, 0);
    rod([wx, o.y - 0.5, wz], [fx, fy - 0.02, fz], 0.014);
  }
  parent.add(grp);
  return grp;
}

// ------------------------------------------------------------------ open stall under a clay-tile pent roof

function clayTileTexture(): THREE.Texture {
  return once('tex:clayTiles', () => {
    const W = 256, H = 256;
    const { c, g } = makeCanvas(W, H);
    g.fillStyle = '#7a4a33';
    g.fillRect(0, 0, W, H);
    // barrel tiles in columns (light crest, dark trough) and courses every 32 px with a shadowed lap
    for (let x = 0; x < W; x += 16) {
      const gr = g.createLinearGradient(x, 0, x + 16, 0);
      gr.addColorStop(0, 'rgba(30,14,8,0.55)');
      gr.addColorStop(0.45, 'rgba(255,200,160,0.18)');
      gr.addColorStop(1, 'rgba(30,14,8,0.55)');
      g.fillStyle = gr;
      g.fillRect(x, 0, 16, H);
    }
    for (let y = 0; y < H; y += 32) {
      g.fillStyle = 'rgba(20,10,6,0.5)';
      g.fillRect(0, y + 28, W, 4);
    }
    // tile to tile tone, moss and soot in the troughs, rain streaks down the fall
    const id = g.getImageData(0, 0, W, H);
    const d = id.data;
    for (let y = 0; y < H; y++)
      for (let x = 0; x < W; x++) {
        const i = (y * W + x) * 4;
        const tile = kitHash(Math.floor(x / 16) * 7.1 + Math.floor(y / 32) * 13.3);
        const k = (0.82 + 0.3 * tile) * (1 + (kitHash(x * 5.3 + y * 1.7) - 0.5) * 0.12) * (1 - 0.25 * Math.max(0, Math.sin(x * 0.4 + y * 0.01)) ** 8);
        d[i] = Math.min(255, d[i] * k);
        d[i + 1] = Math.min(255, d[i + 1] * k * (tile > 0.9 ? 1.08 : 1));
        d[i + 2] = Math.min(255, d[i + 2] * k);
      }
    g.putImageData(id, 0, 0);
    return tex(c, true);
  });
}

/**
 * An open market stall (any street): four timber posts, a counter across the front, a back board papered with
 * notices, under a clay-tile pent roof that falls towards the street. (x, z) is its centre on the ground, local +z
 * (yaw) faces the street.
 *   addTiledStall(parent, { x: 43.4, z: 287.6, yaw: 2.1, w: 3.2, d: 2.0, h: 2.6, seed: 5 })
 */
export function addTiledStall(parent: THREE.Object3D, o: { x: number; z: number; yaw: number; w?: number; d?: number; h?: number; y?: number; seed?: number }) {
  const w = o.w ?? 3.2, d = o.d ?? 2.0, h = o.h ?? 2.6, y0 = o.y ?? 0.1, seed = o.seed ?? 1;
  const grp = new THREE.Group();
  grp.name = 'kit:tiledStall';
  const timber = once('mat:stallTimber', () => new THREE.MeshStandardMaterial({ color: '#4b3020', roughness: 0.7 }));
  const dark = once('mat:stallDark', () => new THREE.MeshStandardMaterial({ color: '#2a211b', roughness: 0.85 }));
  const box = (bw: number, bh: number, bd: number, x: number, y: number, z: number, m: THREE.Material) => {
    const mm = new THREE.Mesh(new THREE.BoxGeometry(bw, bh, bd), m);
    mm.position.set(x, y, z);
    mm.castShadow = mm.receiveShadow = true;
    grp.add(mm);
    return mm;
  };
  const back = h + 0.45, front = h; // eave heights: the roof falls to the street
  for (const [px, pz] of [[-w / 2, -d / 2], [w / 2, -d / 2], [-w / 2, d / 2], [w / 2, d / 2]] as const) box(0.1, (pz < 0 ? back : front) - y0, 0.1, px, (y0 + (pz < 0 ? back : front)) / 2, pz, timber);
  box(w, 0.92, 0.45, 0, y0 + 0.46, d / 2 - 0.2, timber); // counter
  box(w, 0.04, 0.55, 0, y0 + 0.94, d / 2 - 0.2, dark); // counter top
  // back board: painted plywood, sun-faded (a dark one read as a black wall from the street)
  box(w + 0.1, back - y0 - 0.1, 0.05, 0, (y0 + back) / 2, -d / 2, once('mat:stallBoard', () => new THREE.MeshStandardMaterial({ color: '#c9bfa8', roughness: 0.85 })));
  // the roof: tiles over a dark underside, oversailing 0.35 m all round, with a timber fascia at the front
  const rl = Math.hypot(d + 0.7, back - front);
  const roof = new THREE.Mesh(new THREE.PlaneGeometry(w + 0.7, rl), once('mat:clayTiles', () => new THREE.MeshStandardMaterial({ map: clayTileTexture(), roughness: 0.8 })));
  const t = clayTileTexture();
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  (roof.material as THREE.MeshStandardMaterial).map!.repeat.set((w + 0.7) / 1.0, rl / 1.0);
  const pitch = Math.atan2(back - front, d + 0.7);
  roof.rotation.order = 'YXZ';
  roof.rotation.x = -Math.PI / 2 + pitch;
  roof.position.set(0, (back + front) / 2 + 0.08, 0);
  roof.castShadow = true;
  grp.add(roof);
  const under = new THREE.Mesh(new THREE.PlaneGeometry(w + 0.7, rl), dark);
  under.rotation.order = 'YXZ';
  under.rotation.x = Math.PI / 2 + pitch;
  under.position.set(0, (back + front) / 2 + 0.05, 0);
  grp.add(under);
  box(w + 0.75, 0.2, 0.05, 0, front - 0.05, d / 2 + 0.37, timber); // fascia
  grp.position.set(o.x, 0, o.z);
  grp.rotation.y = o.yaw;
  kitContact(grp, w, d, y0, 0.5);
  parent.add(grp);
  // notices on the back board, facing the street
  const c = Math.cos(o.yaw), s = Math.sin(o.yaw);
  const P = (lx: number, lz: number): V2 => [o.x + lx * c + lz * s, o.z - lx * s + lz * c];
  addPosterCluster(parent, { a: P(-w / 2 + 0.1, -d / 2 + 0.04), b: P(w / 2 - 0.1, -d / 2 + 0.04), yBottom: y0 + 1.0, yTop: back - 0.25, out: 0.0, seed: seed + 3 });
  return grp;
}

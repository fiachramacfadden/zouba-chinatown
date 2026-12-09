// Maxwell's dining tables up close: laminate tops with a rolled stainless edge on a central
// pedestal, four moulded fibreglass stools on curved arms bolted to the same base, and what is
// on the tables: dishes with real volume (a relief built from each dish photo, so rice domes,
// heaped noodles and chicken slices stand up off the plate), soup with a glossy surface, kopi on
// saucers, iced drinks in printed PP cups with lids, condensation and ice, choping tissue packets
// and trays, every item sitting on a soft contact shadow.
import * as THREE from 'three';
import { MX_FLOOR } from '../maxwellStalls';
import { MX_STOOL_COLOUR, MX_TABLE_COLOURS, mxTableColour } from '../maxwellHall';
import { useHallProbe } from '../maxwellLight';
import { rand } from '../hawkerArt';
import { dishAtlasImage, dishCell, DISH_COLS } from './dishPhotos';
import * as G from './propGeo';
import type { PropMats } from './propMats';
import type { Scatter } from './scatter';

const F = MX_FLOOR;
export const TABLE_TOP = F + 0.7625;
const TOP_R = 0.46;
const PLATE_R = 0.112;
const BOWL_R = 0.082;

const _e = new THREE.Euler(), _q = new THREE.Quaternion(), _p = new THREE.Vector3(), _s = new THREE.Vector3();
function trs(x: number, y: number, z: number, rx = 0, ry = 0, rz = 0, sx = 1, sy = sx, sz = sx) {
  _e.set(rx, ry, rz);
  _q.setFromEuler(_e);
  return new THREE.Matrix4().compose(_p.set(x, y, z), _q, _s.set(sx, sy, sz));
}
function canvasTexture(w: number, h: number, draw: (g: CanvasRenderingContext2D) => void, srgb = true): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  draw(c.getContext('2d')!);
  const t = new THREE.CanvasTexture(c);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

// ------------------------------------------------------------------ textures
/** Laminate top: speckled off-white, coffee rings, food stains, scratches. Colour + roughness. */
function laminateTextures(): { map: THREE.CanvasTexture; rough: THREE.CanvasTexture } {
  const r = rand(404);
  const rings: [number, number, number][] = [];
  for (let i = 0; i < 7; i++) rings.push([60 + r() * 392, 60 + r() * 392, 14 + r() * 8]);
  const stains: [number, number, number][] = [];
  for (let i = 0; i < 10; i++) stains.push([40 + r() * 432, 40 + r() * 432, 3 + r() * 10]);
  const scratches: number[][] = [];
  for (let i = 0; i < 60; i++) scratches.push([r() * 512, r() * 512, r() * Math.PI, 10 + r() * 70]);
  const map = canvasTexture(512, 512, (g) => {
    g.fillStyle = '#ffffff';
    g.fillRect(0, 0, 512, 512);
    const rr = rand(7);
    for (let i = 0; i < 9000; i++) {
      const v = 225 + Math.floor(rr() * 30);
      g.fillStyle = `rgba(${v},${v},${v},0.4)`;
      g.fillRect(rr() * 512, rr() * 512, 1 + rr() * 1.5, 1 + rr() * 1.5);
    }
    // wear: a duller, slightly greyer band where arms and trays rest
    const gr = g.createRadialGradient(256, 256, 120, 256, 256, 256);
    gr.addColorStop(0, 'rgba(0,0,0,0)');
    gr.addColorStop(0.75, 'rgba(120,112,100,0.10)');
    gr.addColorStop(1, 'rgba(70,64,58,0.28)');
    g.fillStyle = gr;
    g.fillRect(0, 0, 512, 512);
    for (const [x, y, rad] of rings) {
      g.strokeStyle = `rgba(110,70,35,${0.18 + r() * 0.15})`;
      g.lineWidth = 1.6 + r() * 1.5;
      g.beginPath();
      g.arc(x, y, rad, r() * 2, r() * 2 + Math.PI * (1.3 + r() * 0.7));
      g.stroke();
    }
    for (const [x, y, rad] of stains) {
      g.fillStyle = ['rgba(170,90,30,0.22)', 'rgba(120,80,40,0.2)', 'rgba(190,60,30,0.18)'][Math.floor(r() * 3)];
      g.beginPath();
      g.ellipse(x, y, rad, rad * (0.5 + r() * 0.5), r() * 3, 0, Math.PI * 2);
      g.fill();
    }
    g.lineCap = 'round';
    for (const [x, y, a, L] of scratches) {
      g.strokeStyle = 'rgba(170,165,155,0.35)';
      g.lineWidth = 0.7;
      g.beginPath();
      g.moveTo(x, y);
      g.lineTo(x + Math.cos(a) * L, y + Math.sin(a) * L);
      g.stroke();
    }
  });
  const rough = canvasTexture(512, 512, (g) => {
    g.fillStyle = 'rgb(80,80,80)';
    g.fillRect(0, 0, 512, 512);
    const gr = g.createRadialGradient(256, 256, 100, 256, 256, 256);
    gr.addColorStop(0, 'rgba(150,150,150,0)');
    gr.addColorStop(1, 'rgba(150,150,150,0.6)');
    g.fillStyle = gr;
    g.fillRect(0, 0, 512, 512);
    for (const [x, y, rad] of rings) {
      g.strokeStyle = 'rgba(40,40,40,0.8)';
      g.lineWidth = 3;
      g.beginPath();
      g.arc(x, y, rad, 0, Math.PI * 2);
      g.stroke();
    }
    for (const [x, y, rad] of stains) {
      g.fillStyle = 'rgba(30,30,30,0.7)';
      g.beginPath();
      g.arc(x, y, rad, 0, Math.PI * 2);
      g.fill();
    }
    g.lineCap = 'round';
    for (const [x, y, a, L] of scratches) {
      g.strokeStyle = 'rgba(210,210,210,0.8)';
      g.lineWidth = 1;
      g.beginPath();
      g.moveTo(x, y);
      g.lineTo(x + Math.cos(a) * L, y + Math.sin(a) * L);
      g.stroke();
    }
  }, false);
  return { map, rough };
}

/** Fibreglass stool: glossy colour with paler scuffs toward the rim (lathe v runs centre-bottom -> rim -> top). */
function stoolTexture(): THREE.CanvasTexture {
  return canvasTexture(256, 128, (g) => {
    g.fillStyle = '#ffffff';
    g.fillRect(0, 0, 256, 128);
    const r = rand(88);
    for (let i = 0; i < 220; i++) {
      const y = 30 + r() * 60;
      g.fillStyle = `rgba(255,255,255,0)`;
      g.strokeStyle = `rgba(150,160,170,${0.2 + r() * 0.35})`;
      g.lineWidth = 0.6 + r();
      g.beginPath();
      const x = r() * 256;
      g.moveTo(x, y);
      g.lineTo(x + (r() - 0.5) * 18, y + (r() - 0.5) * 6);
      g.stroke();
    }
    // grime in the dish
    const gr = g.createLinearGradient(0, 70, 0, 128);
    gr.addColorStop(0, 'rgba(90,90,80,0)');
    gr.addColorStop(1, 'rgba(90,90,80,0.18)');
    g.fillStyle = gr;
    g.fillRect(0, 70, 256, 58);
  });
}

function contactShadowTexture(): THREE.CanvasTexture {
  return canvasTexture(64, 64, (g) => {
    const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    gr.addColorStop(0, 'rgba(255,255,255,0.9)');
    gr.addColorStop(0.55, 'rgba(255,255,255,0.55)');
    gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr;
    g.fillRect(0, 0, 64, 64);
  }, false);
}

/** PP cup print: an invented kopitiam logo band, droplets of condensation; colour and alpha maps. */
function cupTextures(): { map: THREE.CanvasTexture; alpha: THREE.CanvasTexture } {
  const r = rand(61);
  const drops: [number, number, number][] = [];
  for (let i = 0; i < 500; i++) drops.push([r() * 256, 30 + r() * 98, 0.6 + r() * r() * 2.2]);
  const logo = (g: CanvasRenderingContext2D, color: boolean) => {
    for (const cx of [64, 192]) {
      g.fillStyle = color ? '#7a1f14' : '#ffffff';
      g.beginPath();
      g.arc(cx, 56, 28, 0, Math.PI * 2);
      g.fill();
      if (color) {
        g.fillStyle = '#f2d37a';
        g.font = 'bold 24px "PingFang SC","Heiti SC",sans-serif';
        g.textAlign = 'center';
        g.textBaseline = 'middle';
        g.fillText('咖啡', cx, 57);
        g.fillStyle = '#7a1f14';
        g.font = 'bold 17px "Arial Black",Arial';
        g.fillText('KOPI KAKI', cx, 100);
      } else {
        g.font = 'bold 17px "Arial Black",Arial';
        g.textAlign = 'center';
        g.textBaseline = 'middle';
        g.fillText('KOPI KAKI', cx, 100);
      }
    }
  };
  const map = canvasTexture(256, 128, (g) => {
    g.fillStyle = '#f4f6f6';
    g.fillRect(0, 0, 256, 128);
    logo(g, true);
  });
  const alpha = canvasTexture(256, 128, (g) => {
    g.fillStyle = 'rgb(70,70,70)';
    g.fillRect(0, 0, 256, 128);
    // rim and base bands are more opaque (thicker plastic)
    g.fillStyle = 'rgb(150,150,150)';
    g.fillRect(0, 118, 256, 10);
    g.fillRect(0, 0, 256, 6);
    for (const [x, y, rr] of drops) {
      g.fillStyle = 'rgb(200,200,200)';
      g.beginPath();
      g.arc(x, y, rr, 0, Math.PI * 2);
      g.fill();
    }
    logo(g, false);
  }, false);
  return { map, alpha };
}

// ------------------------------------------------------------------ geometry
function tableEdgeGeo() {
  return G.cached('tableEdge', () =>
    G.lathe([[TOP_R - 0.06, -0.035], [TOP_R - 0.01, -0.036], [TOP_R + 0.012, -0.03], [TOP_R + 0.022, -0.017], [TOP_R + 0.022, -0.005], [TOP_R + 0.014, 0.003], [TOP_R - 0.004, 0.0012], [TOP_R - 0.004, 0.0005]], 32, [])
  );
}
function tableTopGeo() {
  return G.cached('tableTop', () => new THREE.CircleGeometry(TOP_R - 0.003, 48).rotateX(-Math.PI / 2).translate(0, 0.001, 0));
}
function tableUnderGeo() {
  return G.cached('tableUnder', () => new THREE.CircleGeometry(TOP_R + 0.01, 32).rotateX(Math.PI / 2).translate(0, -0.032, 0));
}
function pedestalGeo() {
  // black column with a cross foot of four splayed feet, and a spider bracket under the top
  return G.cached('pedestal2', () => {
    const col = G.lathe([[0.0005, 0.03], [0.045, 0.03], [0.04, 0.06], [0.038, 0.66], [0.06, 0.69], [0.14, 0.715], [0.15, 0.725], [0.0005, 0.727]], 16, [1, 5]);
    const feet = [0, 1, 2, 3].map((i) => {
      const a = Math.PI / 4 + (i * Math.PI) / 2;
      const g = new THREE.BoxGeometry(0.3, 0.03, 0.05).translate(0.17, 0.035, 0);
      const pa = g.getAttribute('position');
      for (let k = 0; k < pa.count; k++) if (pa.getX(k) > 0.25) pa.setY(k, pa.getY(k) * 0.5 - 0.005); // taper toward the toe
      g.computeVertexNormals();
      const pad = new THREE.CylinderGeometry(0.035, 0.035, 0.012, 10).translate(0.3, 0.006, 0);
      return G.mergeAll([g, pad]).rotateY(a);
    });
    return G.mergeAll([col, ...feet]);
  });
}
function stoolSeatGeo() {
  // moulded fibreglass dish: rolled rim, dished top (origin at the underside centre)
  return G.cached('stoolSeat', () =>
    G.lathe([[0.0005, 0.0], [0.05, 0.0], [0.13, 0.012], [0.168, 0.026], [0.178, 0.04], [0.176, 0.052], [0.166, 0.056], [0.14, 0.05], [0.08, 0.04], [0.0005, 0.037]], 24, [])
  );
}
function stoolPostGeo() {
  // a black post on a round floor plate bolted down (origin on the floor, seat cup at the top)
  return G.cached('stoolPost', () => G.lathe([[0.0005, 0.008], [0.1, 0.008], [0.1, 0.0], [0.11, 0.0], [0.11, 0.008], [0.045, 0.016], [0.026, 0.03], [0.026, 0.41], [0.05, 0.43], [0.06, 0.44], [0.0005, 0.441]], 10, [1, 2, 3, 4, 7]));
}
function stoolArmGeo() {
  // a curved steel arm from the pedestal foot out and up under the seat, along +x
  return G.cached('stoolArm', () => {
    const pts = [new THREE.Vector3(0.08, 0.03, 0), new THREE.Vector3(0.45, 0.045, 0), new THREE.Vector3(0.74, 0.1, 0), new THREE.Vector3(0.84, 0.22, 0), new THREE.Vector3(0.86, 0.36, 0), new THREE.Vector3(0.86, 0.43, 0)];
    const arm = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, false, 'catmullrom', 0.3), 20, 0.022, 8, false);
    const cup = G.lathe([[0.05, 0], [0.06, 0.01], [0.06, 0.03], [0.0005, 0.03]], 12, [1, 2]).translate(0.86, 0.41, 0);
    return mergeNI([arm, cup]);
  });
}
function mergeNI(parts: THREE.BufferGeometry[]) {
  return G.mergeAll(parts);
}

/**
 * A relief of a dish photo: a polar grid whose height follows where the food is in the photo
 * (saturated or darker than the plate), blurred into soft mounds. UVs are planar from above.
 */
/** Draw distances for the tables, set per graphics tier by the dressing before it builds. */
export const TABLE_LOD = { relief: 5, small: 6, mid: 10 };
/** Food with real volume close up, a flat photo disc further out (and on the low tier). */
export function foodLod(S: Scatter, food: THREE.Material, a: [string, number, number, number], m: THREE.Matrix4, cell: number) {
  const [kind, r, zoom, h] = a;
  if (TABLE_LOD.relief > 0) S.add(reliefGeo(kind, r, zoom, h), food, m, { cell, near: TABLE_LOD.relief });
  S.add(flatFoodGeo(r, zoom), food, m.clone().multiply(new THREE.Matrix4().makeTranslation(0, h * 0.5, 0)), { cell, from: TABLE_LOD.relief });
}
function flatFoodGeo(r: number, zoom: number): THREE.BufferGeometry {
  return G.cached(`flatfood:${r}:${zoom}`, () => {
    const g = new THREE.CircleGeometry(r, 18).rotateX(-Math.PI / 2);
    const uv = g.getAttribute('uv');
    for (let i = 0; i < uv.count; i++) uv.setXY(i, 0.5 + (uv.getX(i) - 0.5) / zoom, 0.5 + (uv.getY(i) - 0.5) / zoom);
    return g;
  });
}
export function reliefGeo(kind: string, r: number, zoom: number, height: number): THREE.BufferGeometry {
  return G.cached(`relief:${kind}:${r}:${zoom}:${height}`, () => {
    const N = 40;
    const field = foodField(kind, N);
    const rings = 9, segs = 24;
    const pos: number[] = [], uv: number[] = [], idx: number[] = [];
    const sample = (u: number, v: number) => {
      if (!field) return 0;
      const x = Math.min(N - 1.001, Math.max(0, u * (N - 1))), y = Math.min(N - 1.001, Math.max(0, (1 - v) * (N - 1)));
      const x0 = Math.floor(x), y0 = Math.floor(y), fx = x - x0, fy = y - y0;
      const a = field[y0 * N + x0], b = field[y0 * N + x0 + 1], c = field[(y0 + 1) * N + x0], d = field[(y0 + 1) * N + x0 + 1];
      return (a * (1 - fx) + b * fx) * (1 - fy) + (c * (1 - fx) + d * fx) * fy;
    };
    pos.push(0, 0, 0);
    uv.push(0.5, 0.5);
    pos[1] = sample(0.5, 0.5) * height;
    for (let i = 1; i <= rings; i++) {
      const rr = (i / rings) * r;
      for (let s = 0; s < segs; s++) {
        const a = (s / segs) * Math.PI * 2;
        const x = Math.cos(a) * rr, z = Math.sin(a) * rr;
        const u = 0.5 + x / (2 * r) / zoom, v = 0.5 - z / (2 * r) / zoom;
        const edge = 1 - Math.pow(i / rings, 6);
        pos.push(x, sample(u, v) * height * edge, z);
        uv.push(u, v);
      }
    }
    for (let s = 0; s < segs; s++) idx.push(0, 1 + ((s + 1) % segs), 1 + s);
    for (let i = 1; i < rings; i++)
      for (let s = 0; s < segs; s++) {
        const a = 1 + (i - 1) * segs + s, b = 1 + (i - 1) * segs + ((s + 1) % segs);
        const c = 1 + i * segs + s, d = 1 + i * segs + ((s + 1) % segs);
        idx.push(a, b, c, b, d, c);
      }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(idx);
    g.computeVertexNormals();
    return g;
  });
}
const fieldCache = new Map<string, Float32Array | null>();
/** 0..1 "food-ness" of the photo cell of `kind` on an N x N grid (blurred). */
function foodField(kind: string, N: number): Float32Array | null {
  const key = kind + N;
  if (fieldCache.has(key)) return fieldCache.get(key)!;
  const img = dishAtlasImage();
  if (!img) return null;
  const c = document.createElement('canvas');
  c.width = c.height = N;
  const g = c.getContext('2d', { willReadFrequently: true })!;
  const cell = img.naturalWidth / DISH_COLS;
  const i = dishCell(kind);
  g.drawImage(img, (i % DISH_COLS) * cell, Math.floor(i / DISH_COLS) * cell, cell, cell, 0, 0, N, N);
  const d = g.getImageData(0, 0, N, N).data;
  let f = new Float32Array(N * N);
  for (let k = 0; k < N * N; k++) {
    const R = d[k * 4] / 255, Gc = d[k * 4 + 1] / 255, B = d[k * 4 + 2] / 255;
    const mx = Math.max(R, Gc, B), mn = Math.min(R, Gc, B);
    const sat = mx > 0 ? (mx - mn) / mx : 0;
    const lum = 0.3 * R + 0.59 * Gc + 0.11 * B;
    // plates are bright and grey; food is coloured or darker (rice: bright but warm -> partly)
    f[k] = Math.min(1, Math.max(0, (sat - 0.1) * 3.2) + Math.max(0, 0.72 - lum) * 1.6);
  }
  for (let pass = 0; pass < 3; pass++) {
    const o = new Float32Array(N * N);
    for (let y = 0; y < N; y++)
      for (let x = 0; x < N; x++) {
        let s = 0, n = 0;
        for (let dy = -1; dy <= 1; dy++)
          for (let dx = -1; dx <= 1; dx++) {
            const xx = x + dx, yy = y + dy;
            if (xx < 0 || yy < 0 || xx >= N || yy >= N) continue;
            s += f[yy * N + xx];
            n++;
          }
        o[y * N + x] = s / n;
      }
    f = o;
  }
  for (let k = 0; k < N * N; k++) f[k] = Math.pow(f[k], 0.8);
  fieldCache.set(key, f);
  return f;
}

// ------------------------------------------------------------------ the dressing
const MEALS = ['chicken_rice', 'chicken_rice', 'char_kway_teow', 'wanton_mee', 'laksa', 'fish_soup', 'economic_rice', 'hokkien_mee', 'nasi_lemak', 'nasi_lemak', 'roast_meat_rice', 'porridge', 'bak_chor_mee', 'mee_rebus', 'prata', 'satay', 'biryani', 'fishball_mee', 'carrot_cake_black', 'mee_goreng', 'yong_tau_foo', 'prawn_mee', 'chicken_chop', 'kaya_toast', 'braised_duck', 'fried_rice'];
const BOWL = /soup|laksa|porridge|prawn_mee|mee_rebus|yong_tau|curry_noodle|mee_soto/;
const HEIGHT: Record<string, number> = { chicken_rice: 0.04, roast_meat_rice: 0.038, nasi_lemak: 0.035, economic_rice: 0.034, biryani: 0.04, fried_rice: 0.035, braised_duck: 0.035, char_kway_teow: 0.03, hokkien_mee: 0.03, wanton_mee: 0.032, bak_chor_mee: 0.03, fishball_mee: 0.03, mee_goreng: 0.03, carrot_cake_black: 0.022, satay: 0.02, prata: 0.014, chicken_chop: 0.025, kaya_toast: 0.03 };

export function dressTables(S: Scatter, M: PropMats, food: THREE.Material, keep: <T extends THREE.Material | THREE.Texture>(x: T) => T, tissueMat: THREE.Material, tissueCols: string[]) {
  const lam = laminateTextures();
  keep(lam.map);
  keep(lam.rough);
  const topMat = keep(new THREE.MeshPhysicalMaterial({ map: lam.map, roughnessMap: lam.rough, roughness: 0.55, clearcoat: 1, clearcoatRoughness: 0.06 }));
  const underMat = keep(new THREE.MeshStandardMaterial({ color: '#2a2a2a', roughness: 0.8 }));
  const stoolMap = keep(stoolTexture());
  const stoolMat = keep(new THREE.MeshPhysicalMaterial({ color: MX_STOOL_COLOUR, map: stoolMap, roughness: 0.32, clearcoat: 0.6, clearcoatRoughness: 0.25 }));
  const rimMats = MX_TABLE_COLOURS.map((c) => keep(new THREE.MeshPhysicalMaterial({ color: c, roughness: 0.28, clearcoat: 0.8, clearcoatRoughness: 0.15 })));
  // the hall probe, box-projected (maxwellLight.ts): the tops carry the roof, the skylights and the lit stalls as
  // the broad pale sheen of the 2024-05-14 photographs
  for (const m of [topMat, stoolMat, ...rimMats]) useHallProbe(m);
  const blackSteel = keep(new THREE.MeshStandardMaterial({ color: '#1b1b1d', roughness: 0.45, metalness: 0.6 }));
  const shadowMat = keep(new THREE.MeshBasicMaterial({ color: '#000000', alphaMap: keep(contactShadowTexture()), transparent: true, opacity: 0.55, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }));
  const cup = cupTextures();
  keep(cup.map);
  keep(cup.alpha);
  const cupMat = keep(new THREE.MeshPhysicalMaterial({ map: cup.map, alphaMap: cup.alpha, transparent: true, roughness: 0.2, clearcoat: 0.8, clearcoatRoughness: 0.1, depthWrite: false, side: THREE.DoubleSide }));
  const ice = keep(new THREE.MeshPhysicalMaterial({ color: '#f2fbff', transparent: true, opacity: 0.55, roughness: 0.05, clearcoat: 1, depthWrite: false }));
  const trayMat = keep(new THREE.MeshPhysicalMaterial({ color: '#ffffff', roughness: 0.45, clearcoat: 0.7, clearcoatRoughness: 0.2 }));
  const soupTop = keep(new THREE.MeshPhysicalMaterial({ color: '#b98a4e', transparent: true, opacity: 0.55, roughness: 0.04, clearcoat: 1, clearcoatRoughness: 0.02, depthWrite: false }));
  const cucumber = keep(new THREE.MeshPhysicalMaterial({ map: keep(cucumberTex()), roughness: 0.3, clearcoat: 0.6 }));
  const sliceGeo = G.cached('cslice', () => chickenSliceGeo());
  const cucGeo = G.cached('cuc', () => new THREE.CylinderGeometry(0.014, 0.014, 0.004, 14).translate(0, 0.002, 0));
  const shadowGeo = G.cached('cshadow', () => new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2));
  const iceGeo = G.cached('icecube', () => G.roundBoxGeo(0.022, 0.02, 0.022, 0.004, 1));
  const ppDrink = G.cached('ppliq2', () => G.lathe([[0.0005, 0.002], [0.028, 0.002], [0.041, 0.105], [0.0005, 0.105]], 16, [1, 2]));
  const trayGeo = G.cached('fctray', () => trayShellGeo());
  const T = TABLE_TOP;
  const AISLE = 7.5;
  const runs: [number, number[], number, number][] = [
    [-AISLE, [-1.6, 1.6], 13, 2.6],
    [AISLE, [-1.6, 1.6], 13, 2.6],
    [-17.45, [0], 10, 7.4],
    [17.45, [0], 10, 7.4],
  ];
  const trays = ['#1f5fa8', '#8a6a4a', '#9aa0a6', '#2e8b57'];
  const shadow = (x: number, z: number, y: number, rad: number, k = 1) => S.add(shadowGeo, shadowMat, trs(x, y + 0.0012, z, 0, 0, 0, rad * 2.3, 1, rad * 2.3 * k), { renderOrder: 1 });
  for (const [ac, cols, kN, k0] of runs)
    for (const col of cols)
      for (let k = 0; k < kN; k++)
        for (const half of [-1, 1]) {
          const tx = ac + col, tz = half * (k0 + k * 2.5);
          // furniture: same stool colours as the hall's plan
          const tc = mxTableColour(tx, tz);
          S.add(tableTopGeo(), topMat, trs(tx, T, tz, 0, (tx * 7 + tz * 3) % 6.28, 0), { shadow: true, color: MX_TABLE_COLOURS[tc] });
          S.add(tableEdgeGeo(), rimMats[tc], trs(tx, T, tz), { shadow: true });
          S.add(tableUnderGeo(), underMat, trs(tx, T, tz));
          S.add(pedestalGeo(), blackSteel, trs(tx, F, tz, 0, (tx + tz) % 1.5, 0), { shadow: true });
          for (let s = 0; s < 4; s++) {
            const a = Math.PI / 4 + (s * Math.PI) / 2;
            const qx = tx + Math.cos(a) * 0.86, qz = tz + Math.sin(a) * 0.86;
            S.add(stoolPostGeo(), blackSteel, trs(qx, F, qz), { shadow: true });
            S.add(stoolSeatGeo(), stoolMat, trs(qx, F + 0.44, qz, 0, s, 0), { shadow: true });
          }
          for (let s = 0; s < 4; s++) {
            const a = Math.PI / 4 + (s * Math.PI) / 2;
            const sx = Math.cos(a) * 0.86, sz = Math.sin(a) * 0.86;
            // same hash as maxwellHall, so the food sits where its diners sit
            const h = Math.abs(Math.sin(tx * 12.9898 + tz * 78.233 + s * 37.719) * 43758.5453) % 1;
            const r = rand(Math.floor(h * 1e6) + 5);
            const px = tx + sx * 0.42, pz = tz + sz * 0.42;
            const face = Math.atan2(-sx, -sz);
            if (h < 0.36) {
              const kind = MEALS[Math.floor(r() * MEALS.length)];
              let y = T;
              if (r() < 0.25) {
                S.add(trayGeo, trayMat, trs(px, T, pz, 0, face, 0), { color: trays[Math.floor(r() * 4)] });
                shadow(px, pz, T, 0.2, 0.75);
                y += 0.012;
              }
              const mel = M.melamine[Math.floor(r() * 4)];
              const spin = r() * 6;
              if (BOWL.test(kind)) {
                S.add(G.bowlGeo(BOWL_R, 0.068), mel, trs(px, y, pz, 0, spin, 0));
                // broth: a glossy surface with the photo's toppings rising a little out of it
                foodLod(S, food, [kind, BOWL_R * 0.9, 1.45, 0.012], trs(px, y + 0.05, pz, 0, spin, 0), dishCell(kind));
                S.add(G.discGeo(BOWL_R * 0.86, 28), soupTop, trs(px, y + 0.056, pz), { renderOrder: 2, color: /laksa|mee_rebus|curry/.test(kind) ? '#e08a3a' : /porridge/.test(kind) ? '#efe6d0' : '#c9a46a' });
                S.add(G.cached('spoon2', () => spoonGeo()), M.melamine[3], trs(px + 0.03, y + 0.06, pz, -0.35, face + 0.6, 0), { near: TABLE_LOD.small });
                shadow(px, pz, y, BOWL_R * 0.8);
              } else {
                S.add(G.plateGeo(PLATE_R), mel, trs(px, y, pz, 0, spin, 0));
                foodLod(S, food, [kind, PLATE_R * 0.98, 1.03, HEIGHT[kind] ?? 0.025], trs(px, y + 0.021, pz, 0, spin, 0), dishCell(kind));
                shadow(px, pz, y, PLATE_R);
                if (kind === 'chicken_rice' || kind === 'roast_meat_rice') {
                  // a fan of sliced chicken over the rice, cucumber on the rim, chilli and ginger on the side
                  const skin = kind === 'roast_meat_rice' || r() < 0.3 ? M.roastChicken : M.chicken;
                  const fa = spin;
                  for (let i = 0; i < 6; i++) {
                    const u = (i - 2.5) * 0.024;
                    const cx = px + Math.cos(fa) * u + Math.sin(fa) * 0.03, cz = pz - Math.sin(fa) * u + Math.cos(fa) * 0.03;
                    S.add(sliceGeo, skin, trs(cx, y + 0.032 + Math.cos(u * 30) * 0.006, cz, -0.25, fa + Math.PI / 2, (r() - 0.5) * 0.1), { near: TABLE_LOD.mid });
                  }
                  for (let i = 0; i < 4; i++) {
                    const aa = fa + 2.2 + i * 0.28;
                    S.add(cucGeo, cucumber, trs(px + Math.cos(aa) * 0.085, y + 0.02 + i * 0.0015, pz + Math.sin(aa) * 0.085, 0.15, aa, 0), { near: TABLE_LOD.mid });
                  }
                  const sx2 = px + Math.cos(fa + 0.9) * 0.17, sz2 = pz + Math.sin(fa + 0.9) * 0.17;
                  S.add(G.sauceDishGeo(), M.ceramic, trs(sx2, y, sz2), { near: TABLE_LOD.mid });
                  S.add(G.discGeo(0.022, 16), M.liquids.chilli, trs(sx2, y + 0.013, sz2), { near: TABLE_LOD.mid });
                  shadow(sx2, sz2, y, 0.035);
                }
              }
              if (/mee|teow|noodle|wanton/.test(kind)) for (const o of [-0.012, 0.012]) S.add(G.cached('chop1', () => new THREE.CylinderGeometry(0.0028, 0.0038, 0.235, 5).rotateX(Math.PI / 2)), M.chopstick, trs(px, y + 0.03, pz, 0, face, 0).multiply(trs(0.14 + o, 0, 0)), { near: TABLE_LOD.small });
              if (r() < 0.12) {
                const ta = a - Math.PI / 2 + 0.6;
                const tpx = tx + sx * 0.36 + Math.cos(ta) * 0.17, tpz = tz + sz * 0.36 + Math.sin(ta) * 0.17;
                S.add(G.tissuePackGeo(), tissueMat, trs(tpx, T, tpz, 0, r() * 6, 0), { color: tissueCols[Math.floor(r() * tissueCols.length)] });
                shadow(tpx, tpz, T, 0.06, 0.6);
              }
              // a drink by the right hand
              const hd = (h * 7.31) % 1;
              if (hd < 0.75) {
                const dx = tx + sx * 0.5 + Math.cos(a + Math.PI / 2) * 0.2, dz = tz + sz * 0.5 + Math.sin(a + Math.PI / 2) * 0.2;
                if (hd < 0.4) {
                  S.add(G.saucerGeo(), M.ceramic, trs(dx, T, dz));
                  S.add(G.kopiCupGeo(), M.ceramic, trs(dx, T + 0.008, dz, 0, r() * 6, 0));
                  S.add(G.cupHandleGeo(), M.ceramic, trs(dx, T + 0.008, dz, 0, face + 1.2, 0), { near: TABLE_LOD.mid });
                  S.add(G.discGeo(0.036, 18), hd < 0.25 ? M.liquids.kopi : M.liquids.teh, trs(dx, T + 0.072, dz));
                  shadow(dx, dz, T, 0.07);
                } else {
                  const col = ['#b07a46', '#c9cf7a', '#f29ab6', '#a8c43a', '#3a1c0c'][Math.floor(hd * 50) % 5];
                  S.add(ppDrink, M.liquids.kopi, trs(dx, T, dz), { color: col });
                  S.add(G.plasticCupGeo(), cupMat, trs(dx, T, dz, 0, r() * 6, 0), { renderOrder: 2 });
                  S.add(G.cupLidGeo(), M.pp, trs(dx, T, dz), { renderOrder: 3 });
                  for (let c = 0; c < 3; c++) S.add(iceGeo, ice, trs(dx + (r() - 0.5) * 0.03, T + 0.09 + c * 0.006, dz + (r() - 0.5) * 0.03, r(), r(), r()), { near: TABLE_LOD.small, renderOrder: 2 });
                  S.add(G.strawGeo(), M.pp, trs(dx + 0.008, T + 0.05, dz, 0.1, 0, -0.12), { near: TABLE_LOD.mid, color: ['#f2f2ee', '#8fb1cc', '#d9a0a0', '#e8e4d0'][Math.floor(hd * 30) % 4] });
                  shadow(dx, dz, T, 0.05);
                }
              }
            } else if (h > 0.36 && h < 0.5) {
              // "chope": a tissue packet keeping the seat
              const onStool = h < 0.4;
              const cx = onStool ? tx + sx : tx + sx * 0.55, cz = onStool ? tz + sz : tz + sz * 0.55;
              const y = onStool ? F + 0.476 : T;
              S.add(G.tissuePackGeo(), tissueMat, trs(cx, y, cz, 0, h * 20, 0), { color: tissueCols[Math.floor(h * 400) % tissueCols.length] });
              shadow(cx, cz, y, 0.06, 0.6);
            }
          }
          // left-over crockery on empty tables, waiting for the cleaners
          const hh = Math.abs(Math.sin(tx * 3.1 + tz * 1.7) * 9973.1) % 1;
          if (hh < 0.08) {
            const kind = MEALS[Math.floor(hh * 97) % MEALS.length];
            S.add(G.plateGeo(PLATE_R), M.melamine[Math.floor(hh * 13) % 4], trs(tx + 0.15, T, tz - 0.1));
            foodLod(S, food, [kind, PLATE_R * 0.98, 1.03, (HEIGHT[kind] ?? 0.025) * 0.4], trs(tx + 0.15, T + 0.021, tz - 0.1, 0, hh * 9, 0), dishCell(kind));
            shadow(tx + 0.15, tz - 0.1, T, PLATE_R);
          }
        }
}

function trayShellGeo(): THREE.BufferGeometry {
  // moulded food-court tray: a shallow dished floor and a rounded rim, all one piece
  const W = 0.4, D = 0.3, R = 0.03;
  const outline = (inset: number) => {
    const sh = new THREE.Shape();
    const w = W / 2 - inset, d = D / 2 - inset, r = Math.max(0.004, R - inset);
    sh.moveTo(-w + r, -d);
    sh.lineTo(w - r, -d);
    sh.quadraticCurveTo(w, -d, w, -d + r);
    sh.lineTo(w, d - r);
    sh.quadraticCurveTo(w, d, w - r, d);
    sh.lineTo(-w + r, d);
    sh.quadraticCurveTo(-w, d, -w, d - r);
    sh.lineTo(-w, -d + r);
    sh.quadraticCurveTo(-w, -d, -w + r, -d);
    return sh;
  };
  const rim = outline(0);
  rim.holes.push(new THREE.Path(outline(0.018).getPoints(6).reverse()));
  const rimG = new THREE.ExtrudeGeometry(rim, { depth: 0.012, bevelEnabled: true, bevelThickness: 0.004, bevelSize: 0.004, bevelSegments: 2, curveSegments: 6 }).rotateX(-Math.PI / 2).translate(0, 0.004, 0);
  const floor = new THREE.ShapeGeometry(outline(0.016), 6).rotateX(-Math.PI / 2).translate(0, 0.004, 0);
  const under = new THREE.ShapeGeometry(outline(0.01), 6).rotateX(Math.PI / 2).translate(0, 0.0005, 0);
  return G.mergeAll([rimG, floor, under]);
}
function spoonGeo(): THREE.BufferGeometry {
  const bowl = G.lathe([[0.0005, 0], [0.018, 0.002], [0.024, 0.012], [0.022, 0.014], [0.016, 0.005], [0.0005, 0.004]], 12);
  bowl.scale(1, 1, 1.5);
  const handle = new THREE.BoxGeometry(0.014, 0.004, 0.07).rotateX(-0.35).translate(0, 0.02, -0.06);
  return G.mergeAll([bowl, handle]);
}

/** A slice of poached chicken: skin on top, a sliver of white meat below, slightly arched. */
function chickenSliceGeo(): THREE.BufferGeometry {
  const g = new THREE.BoxGeometry(0.022, 0.009, 0.06, 1, 1, 6);
  const pa = g.getAttribute('position');
  for (let i = 0; i < pa.count; i++) {
    const z = pa.getZ(i);
    pa.setY(i, pa.getY(i) - (z * z) * 3.5);
    pa.setX(i, pa.getX(i) * (1 - Math.abs(z) * 4));
  }
  g.computeVertexNormals();
  return g;
}
function cucumberTex(): THREE.CanvasTexture {
  return canvasTexture(64, 64, (g) => {
    g.fillStyle = '#2f5a1e';
    g.fillRect(0, 0, 64, 64);
    g.fillStyle = '#cfe3a2';
    g.beginPath();
    g.arc(32, 32, 27, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = '#b7d27e';
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      g.beginPath();
      g.ellipse(32 + Math.cos(a) * 9, 32 + Math.sin(a) * 9, 3, 1.6, a, 0, Math.PI * 2);
      g.fill();
    }
  });
}

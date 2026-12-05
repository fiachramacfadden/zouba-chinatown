import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { graniteSlabTexture } from './streetscape';
import { weatherMaterial } from './shopfrontArt';

/**
 * Procedural Buddha Tooth Relic Temple (South Bridge Rd / Sago St).
 * Tang-style: stone podium, maroon walls with red lattice windows, stacked
 * dark-green glazed hip roofs with upturned eave horns, red/gold bracket bands,
 * gold finial, big red doors, gold signboard and red lanterns.
 */

function canvasTex(w: number, h: number, draw: (c: CanvasRenderingContext2D) => void, wrap = true) {
  const cv = document.createElement('canvas');
  cv.width = w;
  cv.height = h;
  draw(cv.getContext('2d')!);
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  if (wrap) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 8;
  return t;
}

// One bay (4 m wide x 4 m tall) of maroon wall with a red lattice window
const wallTex = () =>
  canvasTex(256, 256, (c) => {
    c.fillStyle = '#5f241b';
    c.fillRect(0, 0, 256, 256);
    c.fillStyle = '#3e1a12';
    c.fillRect(0, 0, 14, 256);
    c.fillRect(242, 0, 14, 256);
    c.fillStyle = '#9c8456';
    c.fillRect(0, 0, 256, 6);
    // window
    c.fillStyle = '#2a0a06';
    c.fillRect(52, 52, 152, 150);
    c.strokeStyle = '#6e3322';
    c.lineWidth = 10;
    c.strokeRect(52, 52, 152, 150);
    c.lineWidth = 4;
    for (let x = 52 + 19; x < 204; x += 19) {
      c.beginPath(); c.moveTo(x, 52); c.lineTo(x, 202); c.stroke();
    }
    for (let y = 52 + 19; y < 202; y += 19) {
      c.beginPath(); c.moveTo(52, y); c.lineTo(204, y); c.stroke();
    }
    c.fillStyle = '#e8e0cc';
    c.fillRect(46, 204, 164, 8);
  });

// Glazed dark brown-grey roof tiles: rows of half-round tiles running down the slope
const tileTex = () =>
  canvasTex(128, 128, (c) => {
    c.fillStyle = '#2a2320';
    c.fillRect(0, 0, 128, 128);
    for (let x = 0; x < 128; x += 16) {
      const g = c.createLinearGradient(x, 0, x + 16, 0);
      g.addColorStop(0, '#332a26');
      g.addColorStop(0.45, '#6a5c54');
      g.addColorStop(0.6, '#54483f');
      g.addColorStop(1, '#2a2220');
      c.fillStyle = g;
      c.fillRect(x + 2, 0, 12, 128);
    }
    c.fillStyle = 'rgba(0,0,0,0.28)';
    for (let y = 0; y < 128; y += 32) c.fillRect(0, y, 128, 3);
  });

const bracketTex = () =>
  canvasTex(256, 64, (c) => {
    c.fillStyle = '#62261b';
    c.fillRect(0, 0, 256, 64);
    for (let x = 0; x < 256; x += 64) {
      c.fillStyle = '#d4a52c';
      c.fillRect(x + 24, 6, 16, 52);
      c.fillRect(x + 10, 6, 44, 10);
      c.fillRect(x + 16, 22, 32, 8);
      c.fillStyle = '#1f5e4a';
      c.fillRect(x + 4, 40, 14, 14);
      c.fillRect(x + 46, 40, 14, 14);
    }
    c.fillStyle = '#d4a52c';
    c.fillRect(0, 58, 256, 6);
  });

const doorTex = () =>
  canvasTex(256, 256, (c) => {
    c.fillStyle = '#5a0c0c';
    c.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 2; i++) {
      const x0 = 20 + i * 112;
      c.fillStyle = '#b3201a';
      c.fillRect(x0, 20, 104, 236);
      c.fillStyle = '#e0b448';
      for (let r = 0; r < 7; r++) for (let k = 0; k < 5; k++) {
        c.beginPath();
        c.arc(x0 + 14 + k * 19, 40 + r * 30, 4, 0, Math.PI * 2);
        c.fill();
      }
      c.beginPath();
      c.arc(x0 + (i ? 12 : 92), 150, 9, 0, Math.PI * 2);
      c.fill();
    }
  }, false);

const signTex = () =>
  canvasTex(512, 160, (c) => {
    c.fillStyle = '#16140f';
    c.fillRect(0, 0, 512, 160);
    c.strokeStyle = '#e2b84c';
    c.lineWidth = 10;
    c.strokeRect(8, 8, 496, 144);
    c.fillStyle = '#f2c94c';
    c.font = 'bold 104px "PingFang SC","Heiti SC","Noto Sans CJK SC","Microsoft YaHei",serif';
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillText('佛牙寺', 256, 84);
  }, false);

function scaleBoxUV(g: THREE.BufferGeometry, w: number, h: number, d: number, tile: number) {
  const uv = g.getAttribute('uv') as THREE.BufferAttribute;
  // BoxGeometry face order: +x, -x, +y, -y, +z, -z (4 verts each)
  const dims: [number, number][] = [[d, h], [d, h], [w, d], [w, d], [w, h], [w, h]];
  for (let f = 0; f < 6; f++) {
    for (let k = 0; k < 4; k++) {
      const i = f * 4 + k;
      uv.setXY(i, uv.getX(i) * Math.max(1, Math.round(dims[f][0] / tile)), uv.getY(i) * Math.max(1, Math.round(dims[f][1] / tile)));
    }
  }
}

export function buildBuddhaToothTemple(scene: THREE.Scene, ring: [number, number][]): THREE.Group {
  // Oriented frame: long axis u runs back from South Bridge Rd, front faces -u
  let ux = 0.879, uz = 0.477;
  {
    // use longest edge for the axis
    let best = 0;
    for (let i = 0; i < ring.length; i++) {
      const a = ring[i], b = ring[(i + 1) % ring.length];
      const L = Math.hypot(b[0] - a[0], b[1] - a[1]);
      if (L > best) { best = L; ux = (b[0] - a[0]) / L; uz = (b[1] - a[1]) / L; }
    }
  }
  const vx = -uz, vz = ux;
  let umin = Infinity, umax = -Infinity, vmin = Infinity, vmax = -Infinity;
  for (const [x, z] of ring) {
    const u = x * ux + z * uz, v = x * vx + z * vz;
    umin = Math.min(umin, u); umax = Math.max(umax, u);
    vmin = Math.min(vmin, v); vmax = Math.max(vmax, v);
  }
  // Which end of the long axis faces South Bridge Rd (towards world origin side)?
  const midU = (umin + umax) / 2, midV = (vmin + vmax) / 2;
  const cx = midU * ux + midV * vx, cz = midU * uz + midV * vz;
  const D = umax - umin - 2; // depth
  const W = vmax - vmin - 2; // facade width
  // front direction: the end of u closer to the road side (lower u if origin projects low)
  // South Bridge Rd lies on the narrow end nearest the map origin
  const frontSign = midU > 0 ? -1 : 1;
  const fx = ux * frontSign, fz = uz * frontSign;

  const group = new THREE.Group();
  group.position.set(cx, 0, cz);
  group.rotation.y = Math.atan2(fx, fz); // local +z -> front

  const parts: Record<string, THREE.BufferGeometry[]> = {
    stone: [], soffit: [], wall: [], roof: [], tiles: [], ridge: [], bracket: [], gold: [], red: [], door: [], sign: [], lantern: [], dark: [],
  };
  const box = (key: string, w: number, h: number, d: number, x: number, y: number, z: number, tile = 0) => {
    const g = new THREE.BoxGeometry(w, h, d);
    // granite slabs at real scale on the podium, steps and plinths
    if (!tile && key === 'stone') tile = 2.4;
    if (tile) scaleBoxUV(g, w, h, d, tile);
    g.translate(x, y + h / 2, z);
    parts[key].push(g);
    return g;
  };

  // Podium + front steps
  const P = 1.4;
  box('stone', W + 1.2, P, D + 1.2, 0, 0, 0);
  for (let s = 0; s < 4; s++) box('stone', W * 0.5, P * (1 - s / 4), 1.0, 0, 0, D / 2 + 0.6 + s * 1.0 + 0.5);
  // balustrade along podium edge
  box('stone', W + 1.2, 0.9, 0.25, -0, P, -D / 2 - 0.5);

  // ---- Roof helpers -------------------------------------------------------
  const TILE_M = 4.8; // metres per tile-texture repeat
  /**
   * Swept hip "skirt" roof between an outer eave rectangle and an inner rectangle.
   * Concave Tang-style profile (flat at the eave, steep near the top) with the
   * eave corners kicked up. Inner rect of ~0 width gives a full hip roof.
   * Adds tiles, a red underside, a gold fascia, hip ridges with end ornaments,
   * and a cap ridge along the inner edge.
   */
  const skirtRoof = (
    ow: number, od: number, iw: number, id: number,
    yOut: number, rise: number, upturn: number,
    opts: { innerRidge?: boolean; ornaments?: boolean } = {}
  ) => {
    const N = 16, M = 6;
    const O = [[-ow / 2, od / 2], [ow / 2, od / 2], [ow / 2, -od / 2], [-ow / 2, -od / 2]];
    const I = [[-iw / 2, id / 2], [iw / 2, id / 2], [iw / 2, -id / 2], [-iw / 2, -id / 2]];
    const prof = (t: number) => rise * Math.pow(t, 1.45);
    const lift = (s: number, t: number) => upturn * Math.pow(Math.abs(2 * s - 1), 3) * Math.pow(1 - t, 2);
    const pt = (k: number, s: number, t: number): THREE.Vector3 => {
      const o0 = O[k], o1 = O[(k + 1) % 4], i0 = I[k], i1 = I[(k + 1) % 4];
      const ox = o0[0] + (o1[0] - o0[0]) * s, oz = o0[1] + (o1[1] - o0[1]) * s;
      const ix = i0[0] + (i1[0] - i0[0]) * s, iz = i0[1] + (i1[1] - i0[1]) * s;
      return new THREE.Vector3(ox + (ix - ox) * t, yOut + prof(t) + lift(s, t), oz + (iz - oz) * t);
    };
    for (let k = 0; k < 4; k++) {
      const sideLen = Math.hypot(O[(k + 1) % 4][0] - O[k][0], O[(k + 1) % 4][1] - O[k][1]);
      const run = Math.hypot(I[k][0] - O[k][0], I[k][1] - O[k][1]);
      const slope = Math.hypot(run * 0.8, rise);
      const pos: number[] = [], uv: number[] = [], idx: number[] = [];
      const posU: number[] = [];
      for (let j = 0; j <= M; j++) for (let i = 0; i <= N; i++) {
        const sv = i / N, t = j / M;
        const v = pt(k, sv, t);
        pos.push(v.x, v.y, v.z);
        posU.push(v.x, v.y - 0.32 * (1 - t) - 0.08, v.z);
        uv.push((sv * sideLen) / TILE_M, (t * slope) / TILE_M);
      }
      for (let j = 0; j < M; j++) for (let i = 0; i < N; i++) {
        const a0 = j * (N + 1) + i, a1 = a0 + 1, b0 = a0 + N + 1, b1 = b0 + 1;
        idx.push(a0, a1, b1, a0, b1, b0);
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
      g.setIndex(idx);
      g.computeVertexNormals();
      // make sure normals point up (winding differs per side)
      const nrm = g.getAttribute('normal') as THREE.BufferAttribute;
      if (nrm.getY(Math.floor(nrm.count / 2)) < 0) {
        for (let q = 0; q < idx.length; q += 3) { const tmp = idx[q + 1]; idx[q + 1] = idx[q + 2]; idx[q + 2] = tmp; }
        g.setIndex(idx);
        g.computeVertexNormals();
      }
      parts.tiles.push(g);
      const gu = new THREE.BufferGeometry();
      gu.setAttribute('position', new THREE.Float32BufferAttribute(posU, 3));
      gu.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
      const idxU = idx.slice();
      for (let q = 0; q < idxU.length; q += 3) { const tmp = idxU[q + 1]; idxU[q + 1] = idxU[q + 2]; idxU[q + 2] = tmp; }
      gu.setIndex(idxU);
      gu.computeVertexNormals();
      parts.soffit.push(gu);
      // gold fascia ribbon along the eave edge
      const fp: number[] = [], fi: number[] = [];
      for (let i = 0; i <= N; i++) {
        const v = pt(k, i / N, 0);
        fp.push(v.x, v.y + 0.02, v.z, v.x, v.y - 0.42, v.z);
        if (i < N) { const q = i * 2; fi.push(q, q + 1, q + 3, q, q + 3, q + 2); }
      }
      const gf = new THREE.BufferGeometry();
      gf.setAttribute('position', new THREE.Float32BufferAttribute(fp, 3));
      gf.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array((fp.length / 3) * 2), 2));
      gf.setIndex(fi);
      gf.computeVertexNormals();
      parts.gold.push(gf);
      // hip ridge from the outer corner up to the inner corner
      for (let j = 0; j < M; j++) beam('ridge', pt(k, 0, j / M), pt(k, 0, (j + 1) / M), 0.42, 0.3);
      if (opts.ornaments !== false) {
        const c = pt(k, 0, 0);
        const tipG = new THREE.ConeGeometry(0.22, 1.1, 6);
        tipG.translate(c.x * 1.01, c.y + 0.7, c.z * 1.01);
        parts.ridge.push(tipG);
        const beast = new THREE.SphereGeometry(0.26, 8, 6);
        const c2 = pt(k, 0, 0.18);
        beast.translate(c2.x, c2.y + 0.45, c2.z);
        parts.gold.push(beast);
      }
      if (opts.innerRidge !== false && iw > 0.5) {
        beam('ridge', pt(k, 0, 1), pt(k, 1, 1), 0.5, 0.35);
      }
    }
  };
  const _q = new THREE.Quaternion(), _z = new THREE.Vector3(0, 0, 1);
  function beam(key: string, a: THREE.Vector3, b: THREE.Vector3, w: number, h: number) {
    const dir = new THREE.Vector3().subVectors(b, a);
    const len = dir.length();
    if (len < 1e-3) return;
    const g = new THREE.BoxGeometry(w, h, len + w * 0.5);
    _q.setFromUnitVectors(_z, dir.normalize());
    g.applyQuaternion(_q);
    g.translate((a.x + b.x) / 2, (a.y + b.y) / 2 + h * 0.35, (a.z + b.z) / 2);
    parts[key].push(g);
  }
  const columns = (tw: number, td: number, y0: number, hh: number, n: number) => {
    for (let c = 0; c < n; c++) {
      const x = -tw / 2 + 0.4 + (c * (tw - 0.8)) / (n - 1);
      box('red', 0.75, hh, 0.75, x, y0, td / 2 + 0.25);
      box('red', 0.75, hh, 0.75, x, y0, -td / 2 - 0.25);
    }
  };

  // ---- Main halls: three stacked storeys, each set back so every roof shows ----
  // [width, depth, wall height, eave overhang, setback to next tier, skirt rise]
  const tierDefs: [number, number, number, number, number, number][] = [
    [W, D, 7.2, 3.4, 3.6, 4.2],
    [W - 7.2, D - 7.2, 5.6, 3.0, 3.2, 3.6],
    [W - 13.6, D - 13.6, 5.2, 2.8, 0, 0],
  ];
  let y = P;
  let topY = 0, topW = 0, topD = 0;
  tierDefs.forEach(([tw, td, hh, ov, setback, rise], ti) => {
    box('wall', tw, hh, td, 0, y, 0, 4);
    columns(tw, td, y, hh, ti === 0 ? 8 : 6);
    // dougong bracket band right under the eave
    box('bracket', tw + 1.0, 1.1, td + 1.0, 0, y + hh - 0.5, 0, 4);
    const ey = y + hh + 0.6;
    const ow = tw + ov * 2, od = td + ov * 2;
    if (ti < tierDefs.length - 1) {
      // skirt roof from the eave up to the (set back) wall of the next storey
      const nw = tw - setback * 2, nd = td - setback * 2;
      skirtRoof(ow, od, nw, nd, ey, rise, 1.5);
      y = ey + rise - 0.3;
    } else {
      // top hall: hip roof up to a flat roof-garden terrace
      const tw2 = Math.max(10, tw * 0.62), td2 = td * 0.8;
      skirtRoof(ow, od, tw2, td2, ey, 4.6, 1.6);
      topY = ey + 4.6;
      topW = tw2; topD = td2;
    }
  });
  // terrace slab + low balustrade
  box('stone', topW + 0.2, 0.3, topD + 0.2, 0, topY - 0.25, 0);
  box('red', topW, 0.7, 0.2, 0, topY, topD / 2 - 0.1);
  box('red', topW, 0.7, 0.2, 0, topY, -topD / 2 + 0.1);
  box('red', 0.2, 0.7, topD, topW / 2 - 0.1, topY, 0);
  box('red', 0.2, 0.7, topD, -topW / 2 + 0.1, topY, 0);

  // ---- 5th storey: pagoda pavilion with double roof and gold finial ----
  {
    const pw = Math.min(8, topW - 2);
    const py = topY;
    box('stone', pw + 1.2, 0.6, pw + 1.2, 0, py, 0);
    box('wall', pw, 3.8, pw, 0, py + 0.6, 0, 4);
    columns(pw, pw, py + 0.6, 3.8, 4);
    box('bracket', pw + 0.8, 0.8, pw + 0.8, 0, py + 3.9, 0, 4);
    const e1 = py + 4.6;
    skirtRoof(pw + 4.4, pw + 4.4, pw * 0.62, pw * 0.62, e1, 2.4, 1.3);
    const dy = e1 + 2.1;
    box('wall', pw * 0.62, 2.2, pw * 0.62, 0, dy, 0, 4);
    box('bracket', pw * 0.62 + 0.6, 0.6, pw * 0.62 + 0.6, 0, dy + 1.7, 0, 4);
    const e2 = dy + 2.4;
    skirtRoof(pw * 0.62 + 3.6, pw * 0.62 + 3.6, 0.3, 0.3, e2, 4.2, 1.2, { innerRidge: false });
    const fy = e2 + 4.2;
    const f0 = new THREE.CylinderGeometry(0.45, 0.7, 0.8, 12); f0.translate(0, fy + 0.2, 0); parts.gold.push(f0);
    for (let r = 0; r < 5; r++) {
      const ring = new THREE.TorusGeometry(0.42 - r * 0.05, 0.1, 6, 16);
      ring.rotateX(Math.PI / 2);
      ring.translate(0, fy + 0.8 + r * 0.38, 0);
      parts.gold.push(ring);
    }
    const shaft = new THREE.CylinderGeometry(0.08, 0.12, 2.6, 8); shaft.translate(0, fy + 2.0, 0); parts.gold.push(shaft);
    const pearl = new THREE.SphereGeometry(0.5, 14, 10); pearl.translate(0, fy + 3.5, 0); parts.gold.push(pearl);
    const spike = new THREE.ConeGeometry(0.16, 1.2, 10); spike.translate(0, fy + 4.4, 0); parts.gold.push(spike);
  }

  // ---- Entrance: red doors, gold 佛牙寺 signboard, lanterns ----
  const fz0 = D / 2;
  const door = new THREE.PlaneGeometry(6.5, 4.6);
  door.translate(0, P + 2.3, fz0 + 0.03);
  parts.door.push(door);
  box('red', 7.8, 0.5, 0.5, 0, P + 4.6, fz0);
  box('gold', 6.4, 2.1, 0.05, 0, P + 4.95, fz0 + 0.02);
  const sign = new THREE.PlaneGeometry(6.0, 1.8);
  sign.translate(0, P + 6.0, fz0 + 0.06);
  parts.sign.push(sign);
  for (const sx of [-4.9, -3.0, 3.0, 4.9]) {
    const l = new THREE.SphereGeometry(0.5, 14, 10);
    l.scale(1, 1.25, 1);
    l.translate(sx, P + 3.6, fz0 + 1.0);
    parts.lantern.push(l);
    box('gold', 0.5, 0.12, 0.5, sx, P + 4.2, fz0 + 1.0);
    box('dark', 0.04, 0.55, 0.04, sx, P + 4.3, fz0 + 1.0);
  }
  // bracket arm holding the lanterns
  box('red', 11, 0.2, 1.2, 0, P + 4.8, fz0 + 0.6);
  // stone lions plinths at the steps
  for (const sx of [-W * 0.28, W * 0.28]) {
    box('stone', 1.3, 1.6, 1.3, sx, 0, D / 2 + 2.2);
    // seated guardian lion in dark patinated stone: haunches, upright chest, maned head, forelegs
    const lz = D / 2 + 2.2, ly = 1.6;
    const blob = (r: number, sx2: number, sy: number, sz: number, x: number, y: number, z: number) => {
      const g = new THREE.SphereGeometry(r, 12, 8);
      g.scale(sx2, sy, sz);
      g.translate(x, y, z);
      parts.ridge.push(g);
    };
    box('ridge', 1.0, 0.14, 1.1, sx, ly, lz);
    blob(0.38, 1.15, 0.8, 1.0, sx, ly + 0.42, lz - 0.18);
    blob(0.3, 1.1, 1.45, 0.85, sx, ly + 0.72, lz + 0.08);
    blob(0.3, 1.25, 1.1, 1.0, sx, ly + 1.2, lz + 0.14);
    blob(0.2, 1.0, 0.9, 1.1, sx, ly + 1.16, lz + 0.38);
    for (const fx2 of [-0.17, 0.17]) {
      const leg = new THREE.CylinderGeometry(0.08, 0.1, 0.62, 8);
      leg.translate(sx + fx2, ly + 0.45, lz + 0.32);
      parts.ridge.push(leg);
    }
  }

  const mats: Record<string, THREE.Material> = {
    stone: weatherMaterial(new THREE.MeshStandardMaterial({ map: graniteSlabTexture(), color: '#f3efe6', roughness: 0.78 }), { streaks: 0.6 }),
    wall: weatherMaterial(new THREE.MeshStandardMaterial({ map: wallTex(), roughness: 0.8 }), { grime: 0.5, ground: 1.4 }),
    roof: new THREE.MeshStandardMaterial({ color: '#4a403b', roughness: 0.4, metalness: 0.1 }),
    tiles: new THREE.MeshStandardMaterial({ map: tileTex(), roughness: 0.38, metalness: 0.12, side: THREE.DoubleSide }),
    ridge: new THREE.MeshStandardMaterial({ color: '#2e2724', roughness: 0.45, metalness: 0.1 }),
    soffit: new THREE.MeshStandardMaterial({ color: '#58251a', roughness: 0.7, side: THREE.DoubleSide }),
    bracket: new THREE.MeshStandardMaterial({ map: bracketTex(), roughness: 0.7 }),
    gold: new THREE.MeshStandardMaterial({ color: '#b39257', roughness: 0.45, metalness: 0.45, side: THREE.DoubleSide }),
    red: new THREE.MeshStandardMaterial({ color: '#6c2619', roughness: 0.6 }),
    door: new THREE.MeshStandardMaterial({ map: doorTex(), roughness: 0.6 }),
    sign: new THREE.MeshStandardMaterial({ map: signTex(), roughness: 0.5, emissive: '#3a2a08', emissiveIntensity: 0.4 }),
    lantern: new THREE.MeshStandardMaterial({ color: '#e0261c', emissive: '#c2140c', emissiveIntensity: 0.8, roughness: 0.5 }),
    dark: new THREE.MeshStandardMaterial({ color: '#1a1a1a' }),
  };
  for (const [k, geos] of Object.entries(parts)) {
    if (!geos.length) continue;
    const norm = geos.map((g) => (g.index ? g.toNonIndexed() : g));
    norm.forEach((g) => { if (!g.getAttribute('uv')) g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array((g.getAttribute('position').count) * 2), 2)); });
    const merged = mergeGeometries(norm, false);
    if (!merged) continue;
    const m = new THREE.Mesh(merged, mats[k]);
    m.castShadow = true;
    m.receiveShadow = true;
    group.add(m);
  }
  scene.add(group);
  return group;
}

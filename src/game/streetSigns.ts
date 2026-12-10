import { drawCjkFit } from './signs/cjk';
import { CJK_SANS } from './signs/cjk';
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

/**
 * Street-level signage in the Chinatown conservation streets, matched to dated photos (accuracy AUDIT #13, #15):
 *
 * - Vertical blade signboards on the upper floors of Pagoda St and Smith St, about one per 2-3 units: white or
 *   blue boards with red or gold characters, some lit (Commons, Pagoda Street 2019 4505 / 4515).
 * - Round signs hung under the five-foot-way beam, facing along the street (same photos).
 * - A-frame menu boards at the edge of the five-foot way (same photos).
 * - White wall-mounted street name plates at the street corners of Pagoda, Temple, Trengganu, Smith and Sago St
 *   (black "PAGODA ST" over the Chinese name, a lattice panel and a Chinatown logo tile), with a gold NHB
 *   interpretive plaque under one plate per street (Commons, Pagoda Street name board 2023-11-09).
 *
 * The Chinese names come from public/data/open/street_names_zh.json (OSM name:zh), never hardcoded here, so data
 * fixes flow through. Shop texts are generic trade names, not real businesses.
 */

export interface StreetSignOpts {
  scene: THREE.Scene;
  roads: { p: [number, number][]; n?: string }[];
  /** true inside a building footprint (the facade / colonnade line) */
  insideSolid: (x: number, z: number) => boolean;
  /** English street name -> Chinese name */
  zh: Map<string, string>;
}

const BLADE_STREETS = ['Pagoda Street', 'Smith Street'];
const PLATE_STREETS = ['Pagoda Street', 'Temple Street', 'Trengganu Street', 'Smith Street', 'Sago Street'];
/** "PAGODA ST": the plates abbreviate Street */
const plateEn = (n: string) => n.replace(/ Street$/, ' St').replace(/ Road$/, ' Rd').toUpperCase();

/** generic trades seen on the vertical boards: massage, tea, medical hall, goldsmith, hotel, restaurant, tailor */
const BLADE_TEXT = ['中华指压推拿', '茶艺馆', '药材行', '金饰店', '旅店', '海鲜饭店', '裁缝店', '土产公司', '钟表行', '书画'];
const ROUND_TEXT = ['茶', '药', '当', '酒', '金', '饭', '面', '画'];

let seed = 11;
const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;

const signMats: THREE.MeshStandardMaterial[] = [];
/** Lit signboards glow softly at night (lightboxes); unlit by day. */
export function setStreetSignsNight(night: boolean) {
  for (const m of signMats) m.emissiveIntensity = night ? m.userData.nightE ?? 0 : 0;
}

function canvasTex(w: number, h: number, draw: (g: CanvasRenderingContext2D) => void) {
  const cv = document.createElement('canvas');
  cv.width = w;
  cv.height = h;
  draw(cv.getContext('2d')!);
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  t.generateMipmaps = true;
  return t;
}

const CJK = `${CJK_SANS}`;

/** one atlas column per distinct blade (board look and text), however many blades share it: a column per blade made
 *  the strip wider than the GPU's largest texture, so it was scaled down and the characters broke up */
function bladeAtlas(n: number) {
  const CW = 128, CH = 512;
  const looks: { bg: string; ink: string; rim: string; lit: boolean }[] = [];
  const texts: string[] = [];
  const cellOf: number[] = [];
  const keys = new Map<string, number>();
  for (let i = 0; i < n; i++) {
    const r = rnd();
    const L = r < 0.45 ? { bg: '#f3f1ea', ink: '#b3121b', rim: '#b3121b', lit: rnd() < 0.5 } : r < 0.75 ? { bg: '#1f3f8a', ink: '#f2f0e8', rim: '#c9a43a', lit: rnd() < 0.5 } : r < 0.9 ? { bg: '#a3161c', ink: '#e8c25a', rim: '#e8c25a', lit: false } : { bg: '#f3f1ea', ink: '#14223f', rim: '#14223f', lit: true };
    const t = BLADE_TEXT[Math.floor(rnd() * BLADE_TEXT.length)];
    const k = L.bg + L.ink + L.lit + t;
    let c = keys.get(k);
    if (c === undefined) {
      keys.set(k, (c = looks.length));
      looks.push(L);
      texts.push(t);
    }
    cellOf.push(c);
  }
  const m = looks.length;
  const tex = canvasTex(CW * m, CH, (g) => {
    for (let i = 0; i < m; i++) {
      const x0 = i * CW, L = looks[i], t = texts[i];
      g.fillStyle = L.bg;
      g.fillRect(x0, 0, CW, CH);
      g.strokeStyle = L.rim;
      g.lineWidth = 6;
      g.strokeRect(x0 + 8, 8, CW - 16, CH - 16);
      // the characters top to bottom in Noto Sans SC Black (signs/cjk.ts), as large as the board allows
      drawCjkFit(g, t, x0 + 14, 22, CW - 28, CH - 90, { vertical: true, fill: L.ink, maxPx: 92, gap: 0.1 });
      // unit number at the foot, as on the real boards ("71A")
      g.fillStyle = L.ink;
      g.font = `bold 26px Helvetica, Arial, sans-serif`;
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.fillText(`${20 + ((i * 37) % 60)}${i % 3 === 0 ? 'A' : ''}`, x0 + CW / 2, CH - 34);
    }
  });
  return { tex, looks, CW, CH, n: m, cellOf };
}

function roundAtlas() {
  const N = 128;
  const tex = canvasTex(N * ROUND_TEXT.length, N, (g) => {
    ROUND_TEXT.forEach((c, i) => {
      const cx = i * N + N / 2;
      g.fillStyle = '#7a1414';
      g.beginPath();
      g.arc(cx, N / 2, N / 2 - 1, 0, Math.PI * 2);
      g.fill();
      g.fillStyle = i % 3 === 0 ? '#14223f' : '#f1ead8';
      g.beginPath();
      g.arc(cx, N / 2, N * 0.4, 0, Math.PI * 2);
      g.fill();
      g.fillStyle = i % 3 === 0 ? '#e8c25a' : '#a3161c';
      g.font = `bold ${N * 0.5}px ${CJK}`;
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.fillText(c, cx, N / 2 + 3);
    });
  });
  return tex;
}

/** chalkboard / printed menu A-frames */
function aframeAtlas() {
  const W = 128, H = 192, K = 4;
  return canvasTex(W * K, H, (g) => {
    for (let i = 0; i < K; i++) {
      const x0 = i * W;
      g.fillStyle = '#3a2a1c';
      g.fillRect(x0, 0, W, H);
      const board = i % 2 === 0 ? '#1d2320' : '#f2efe6';
      g.fillStyle = board;
      g.fillRect(x0 + 8, 8, W - 16, H - 16);
      const ink = i % 2 === 0 ? '#e9e6dc' : '#b3121b';
      g.fillStyle = ink;
      g.font = `bold 22px ${CJK}`;
      g.textAlign = 'center';
      g.fillText(['今日特价', 'MENU', '推荐', 'SET $8'][i], x0 + W / 2, 40);
      // menu lines (printed, not legible at street distance)
      g.globalAlpha = 0.75;
      for (let r = 0; r < 6; r++) g.fillRect(x0 + 20, 62 + r * 18, 50 + ((r * 37 + i * 13) % 40), 5);
      g.globalAlpha = 1;
      if (i % 2 === 1) {
        g.fillStyle = '#d9a43a';
        g.fillRect(x0 + 20, H - 46, W - 40, 26);
      }
    }
  });
}

function plateTexture(en: string, cn: string | null) {
  const W = 512, H = 200;
  return canvasTex(W, H, (g) => {
    g.fillStyle = '#f4f3ee';
    g.fillRect(0, 0, W, H);
    g.strokeStyle = '#1a1a1a';
    g.lineWidth = 4;
    g.strokeRect(4, 4, W - 8, H - 8);
    // lattice panel and the red/black Chinatown logo tile on the left
    g.fillStyle = '#2a1d18';
    g.fillRect(14, 14, 92, H - 28);
    g.strokeStyle = '#8a6a3a';
    g.lineWidth = 3;
    for (let k = 1; k < 6; k++) {
      g.beginPath(); g.moveTo(14 + (92 * k) / 6, 14); g.lineTo(14 + (92 * k) / 6, H - 14); g.stroke();
      g.beginPath(); g.moveTo(14, 14 + ((H - 28) * k) / 6); g.lineTo(106, 14 + ((H - 28) * k) / 6); g.stroke();
    }
    g.fillStyle = '#b3121b';
    g.fillRect(36, H / 2 - 24, 48, 48);
    g.fillStyle = '#111';
    g.fillRect(48, H / 2 - 12, 24, 24);
    g.fillStyle = '#111';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    const cx = 106 + (W - 106) / 2;
    g.font = `bold ${en.length > 12 ? 40 : 48}px Helvetica, Arial, sans-serif`;
    g.fillText(en, cx, cn ? 66 : H / 2);
    if (cn) {
      g.font = `bold 56px ${CJK}`;
      g.fillText(cn, cx, 140);
    }
  });
}

function plaqueTexture(en: string, cn: string | null) {
  const W = 256, H = 340;
  return canvasTex(W, H, (g) => {
    const gr = g.createLinearGradient(0, 0, W, H);
    gr.addColorStop(0, '#c9a24a');
    gr.addColorStop(0.5, '#e2c272');
    gr.addColorStop(1, '#a9822f');
    g.fillStyle = gr;
    g.fillRect(0, 0, W, H);
    g.strokeStyle = '#6e5320';
    g.lineWidth = 6;
    g.strokeRect(8, 8, W - 16, H - 16);
    g.fillStyle = '#3b2a10';
    g.textAlign = 'center';
    g.font = `bold 22px Georgia, serif`;
    g.fillText(en.toUpperCase(), W / 2, 44);
    if (cn) {
      g.font = `bold 24px ${CJK}`;
      g.fillText(cn, W / 2, 76);
    }
    // body text lines: an interpretive panel, read up close in real life; not legible here
    g.globalAlpha = 0.7;
    for (let r = 0; r < 12; r++) g.fillRect(24, 100 + r * 17, W - 48 - ((r * 29) % 50), 4);
    g.globalAlpha = 1;
  });
}

const stdMat = (o: THREE.MeshStandardMaterialParameters, nightE = 0) => {
  const m = new THREE.MeshStandardMaterial(o);
  m.userData.nightE = nightE;
  signMats.push(m);
  return m;
};

export function buildStreetSigns(o: StreetSignOpts) {
  seed = 11;
  signMats.length = 0;
  const group = new THREE.Group();
  group.name = 'streetSigns';
  const up = new THREE.Vector3(0, 1, 0);

  /** distance from the centre line to the facade on one side, or null. Only a building counts: solid for 6 m
   *  and more behind the face. insideSolid also holds the street's own furniture (the Pagoda St kiosks, planter
   *  beds), and a sign "fixed" to the face of a 2.4 m kiosk hung in mid-air over the street once the kiosk was
   *  gone or shorter than the sign (owner, v04 camera). */
  const reach = (cx: number, cz: number, nx: number, nz: number, max = 18) => {
    const solid = (d: number) => o.insideSolid(cx + nx * d, cz + nz * d);
    for (let d = 1.5; d <= max; d += 0.2) if (solid(d) && solid(d + 3.5) && solid(d + 6)) return d - 0.1;
    return null;
  };

  // ---- blade signs, round signs, A-frames ------------------------------------------------------
  interface Spot { x: number; z: number; nx: number; nz: number; ux: number; uz: number }
  const spots: Spot[] = [];
  for (const road of o.roads) {
    if (!road.n || !BLADE_STREETS.includes(road.n)) continue;
    const p = road.p;
    let carry = 2.5;
    for (let i = 0; i + 1 < p.length; i++) {
      const [ax, az] = p[i], [bx, bz] = p[i + 1];
      const L = Math.hypot(bx - ax, bz - az);
      if (L < 0.5) continue;
      const ux = (bx - ax) / L, uz = (bz - az) / L;
      let s = carry;
      for (; s < L; s += 5.2) {
        const cx = ax + ux * s, cz = az + uz * s;
        if (o.insideSolid(cx, cz)) continue;
        for (const sg of [-1, 1]) {
          const nx = -uz * sg, nz = ux * sg;
          const d = reach(cx, cz, nx, nz);
          if (d === null) continue;
          // facade point; the normal points back out to the street
          spots.push({ x: cx + nx * d, z: cz + nz * d, nx: -nx, nz: -nz, ux, uz });
        }
      }
      carry = s - L;
    }
  }

  const blades: { m: THREE.Matrix4; cell: number }[] = [];
  const rounds: { m: THREE.Matrix4; cell: number }[] = [];
  const frames: { m: THREE.Matrix4; cell: number }[] = [];
  const brackets: THREE.BufferGeometry[] = [];
  for (const s of spots) {
    const yaw = Math.atan2(s.nx, s.nz); // +z faces out from the facade
    const q = new THREE.Quaternion().setFromAxisAngle(up, yaw);
    // blade sign: board perpendicular to the wall, on the upper floors, one per 2-3 units
    if (rnd() < 0.4) {
      const h = 2.2 + rnd() * 1.2;
      const y = 4.3 + h / 2 + rnd() * 0.8;
      const out = 0.25 + 0.32;
      const pos = new THREE.Vector3(s.x + s.nx * out, y, s.z + s.nz * out);
      // the board plane contains the facade normal: rotate 90 degrees so its face looks along the street
      const qb = q.clone().multiply(new THREE.Quaternion().setFromAxisAngle(up, Math.PI / 2));
      blades.push({ m: new THREE.Matrix4().compose(pos, qb, new THREE.Vector3(0.55, h, 1)), cell: blades.length });
      for (const dy of [h / 2 - 0.15, -h / 2 + 0.15]) {
        const b = new THREE.BoxGeometry(0.03, 0.03, 0.3);
        b.applyQuaternion(q);
        b.translate(s.x + s.nx * 0.15, y + dy, s.z + s.nz * 0.15);
        brackets.push(b);
      }
    }
    // round sign hung from a bracket under the five-foot-way beam
    if (rnd() < 0.22) {
      const pos = new THREE.Vector3(s.x + s.nx * 0.55, 3.0, s.z + s.nz * 0.55);
      const qr = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), new THREE.Vector3(s.ux, 0, s.uz));
      rounds.push({ m: new THREE.Matrix4().compose(pos, qr, new THREE.Vector3(0.55, 0.55, 1)), cell: Math.floor(rnd() * ROUND_TEXT.length) });
      // wall bracket: a 4 cm square bar out from the facade with a diagonal strut and a wall plate, and two
      // short drop rods to the sign's rim
      const bar = (len: number, out: number, y: number, rx = 0) => {
        const g = new THREE.BoxGeometry(0.04, 0.04, len);
        g.rotateX(rx);
        g.applyQuaternion(q);
        g.translate(s.x + s.nx * out, y, s.z + s.nz * out);
        brackets.push(g);
      };
      bar(0.85, 0.42, 3.42);
      bar(0.5, 0.2, 3.24, Math.atan2(0.36, 0.38));
      const plate = new THREE.BoxGeometry(0.16, 0.5, 0.02);
      plate.applyQuaternion(q);
      plate.translate(s.x + s.nx * 0.01, 3.2, s.z + s.nz * 0.01);
      brackets.push(plate);
      for (const k of [-0.18, 0.18]) {
        const rx = s.ux * k, rz = s.uz * k;
        const top = pos.y + Math.sqrt(0.275 * 0.275 - k * k); // the rim of the 0.55 m sign under this rod
        const rod = new THREE.CylinderGeometry(0.008, 0.008, 3.42 - top, 4);
        rod.translate(pos.x + rx, (3.42 + top) / 2, pos.z + rz);
        brackets.push(rod);
      }
    }
    // A-frame menu board at the edge of the five-foot way
    if (rnd() < 0.3) {
      const pos = new THREE.Vector3(s.x + s.nx * (0.55 + rnd() * 0.3), 0, s.z + s.nz * (0.55 + rnd() * 0.3));
      // boards face along the street, to people walking past (Commons, Pagoda St 2019 4505), give or take
      const qa = new THREE.Quaternion().setFromAxisAngle(up, Math.atan2(s.ux, s.uz) + (rnd() - 0.5) * 0.35);
      frames.push({ m: new THREE.Matrix4().compose(pos, qa, new THREE.Vector3(1, 1, 1)), cell: Math.floor(rnd() * 4) });
    }
  }

  const cellMesh = (name: string, geo: THREE.BufferGeometry, mat: THREE.Material, list: { m: THREE.Matrix4; cell: number }[], cells: number) => {
    if (!list.length) return;
    const g = geo.clone();
    const off = new Float32Array(list.length);
    list.forEach((l, i) => (off[i] = l.cell / cells));
    g.setAttribute('aCell', new THREE.InstancedBufferAttribute(off, 1));
    const im = new THREE.InstancedMesh(g, mat, list.length);
    list.forEach((l, i) => im.setMatrixAt(i, l.m));
    im.name = name;
    // solid boards and boxes: they throw the short, hard midday shadows the photographs show under every sign
    im.castShadow = true;
    im.receiveShadow = true;
    group.add(im);
  };
  /** shift a material's map uv into its atlas cell (horizontal strip atlases) */
  const cellUv = (m: THREE.MeshStandardMaterial, cells: number) => {
    m.onBeforeCompile = (sh) => {
      sh.vertexShader = sh.vertexShader
        .replace('#include <common>', '#include <common>\nattribute float aCell;')
        .replace(
          '#include <uv_vertex>',
          `#include <uv_vertex>\n#ifdef USE_MAP\nvMapUv.x = vMapUv.x / ${cells.toFixed(1)} + aCell;\n#endif\n#ifdef USE_EMISSIVEMAP\nvEmissiveMapUv.x = vEmissiveMapUv.x / ${cells.toFixed(1)} + aCell;\n#endif`
        );
    };
    m.customProgramCacheKey = () => 'zbCell' + cells;
  };

  if (blades.length) {
    const at = bladeAtlas(blades.length);
    for (const b of blades) b.cell = at.cellOf[b.cell];
    // board: a dark 7 cm core with the art on both faces (the back face turned round so its text reads right)
    const core = new THREE.BoxGeometry(1, 1, 0.07);
    const front = new THREE.PlaneGeometry(1, 1);
    front.translate(0, 0, 0.036);
    const back = new THREE.PlaneGeometry(1, 1);
    back.translate(0, 0, 0.036);
    back.rotateY(Math.PI);
    const faces = mergeGeometries([front, back])!;
    const edge = new THREE.MeshStandardMaterial({ color: '#2b2b2b', roughness: 0.6, metalness: 0.4 });
    cellMesh('bladeSignCores', core, edge, blades, at.n);
    // lightbox boards glow at night; painted boards stay dark
    const lit = blades.filter((b) => at.looks[b.cell].lit), dark = blades.filter((b) => !at.looks[b.cell].lit);
    const face = stdMat({ map: at.tex, emissiveMap: at.tex, emissive: '#ffffff', emissiveIntensity: 0, roughness: 0.5 }, 0.32);
    cellUv(face, at.n);
    cellMesh('bladeSignsLit', faces, face, lit, at.n);
    const faceDark = stdMat({ map: at.tex, roughness: 0.55 }, 0);
    cellUv(faceDark, at.n);
    cellMesh('bladeSigns', faces, faceDark, dark, at.n);
  }
  if (rounds.length) {
    const tex = roundAtlas();
    const m = stdMat({ map: tex, emissiveMap: tex, emissive: '#ffffff', emissiveIntensity: 0, roughness: 0.5 }, 0.18);
    cellUv(m, ROUND_TEXT.length);
    // a 6 cm deep round box: rolled steel rim, art on both faces (the back turned so it reads right)
    const rim = new THREE.CylinderGeometry(0.5, 0.5, 0.06, 32, 1, true);
    rim.rotateX(Math.PI / 2);
    const fr = new THREE.CircleGeometry(0.5, 32);
    fr.translate(0, 0, 0.03);
    const bk = new THREE.CircleGeometry(0.5, 32);
    bk.translate(0, 0, 0.03);
    bk.rotateY(Math.PI);
    cellMesh('roundSigns', mergeGeometries([fr, bk])!, m, rounds, ROUND_TEXT.length);
    cellMesh('roundSignRims', rim, new THREE.MeshStandardMaterial({ color: '#5a1010', roughness: 0.45, metalness: 0.5 }), rounds, ROUND_TEXT.length);
  }
  if (frames.length) {
    const tex = aframeAtlas();
    const m = stdMat({ map: tex, roughness: 0.8 }, 0);
    cellUv(m, 4);
    // sandwich board: two 64 x 100 cm timber-framed boards hinged at the top, splayed 0.2 rad, on legs.
    // Art panels sit 1 cm proud of each board's outer face.
    const art: THREE.BufferGeometry[] = [];
    const wood: THREE.BufferGeometry[] = [];
    for (const sg of [1, -1]) {
      const tilt = (g: THREE.BufferGeometry) => {
        g.translate(0, 0.52, 0);
        g.rotateX(-0.2 * sg);
        g.translate(0, 0.0, 0.11 * sg);
        if (sg < 0) g.rotateY(Math.PI);
        return g;
      };
      const pnl = new THREE.PlaneGeometry(0.54, 0.82);
      pnl.translate(0, 0.02, 0.016);
      art.push(sg > 0 ? tilt(pnl) : tilt(pnl).rotateY(0));
      // frame: stiles, rails and a backing board
      const parts = [
        new THREE.BoxGeometry(0.04, 1.04, 0.03).translate(-0.3, 0, 0),
        new THREE.BoxGeometry(0.04, 1.04, 0.03).translate(0.3, 0, 0),
        new THREE.BoxGeometry(0.56, 0.05, 0.03).translate(0, 0.46, 0),
        new THREE.BoxGeometry(0.56, 0.06, 0.03).translate(0, -0.42, 0),
        new THREE.BoxGeometry(0.56, 0.86, 0.012).translate(0, 0.02, -0.004),
      ];
      for (const q of parts) wood.push(tilt(q.index ? q.toNonIndexed() : q));
    }
    const sideFix = (gs: THREE.BufferGeometry[]) => mergeGeometries(gs.map((g) => (g.index ? g.toNonIndexed() : g)))!;
    cellMesh('aFrames', sideFix(art), m, frames, 4);
    cellMesh('aFrameWood', sideFix(wood), new THREE.MeshStandardMaterial({ color: '#4a3424', roughness: 0.75 }), frames, 4);
  }
  if (brackets.length) {
    const bg = mergeGeometries(brackets.map((b) => (b.index ? b.toNonIndexed() : b)))!;
    const bm = new THREE.Mesh(bg, new THREE.MeshStandardMaterial({ color: '#1e1e1e', roughness: 0.6, metalness: 0.5 }));
    bm.name = 'signBrackets';
    group.add(bm);
  }

  // ---- wall name plates and NHB plaques at the street corners ----------------------------------
  let plates = 0;
  for (const name of PLATE_STREETS) {
    const cn = o.zh.get(name) ?? null;
    const plateMat = new THREE.MeshStandardMaterial({ map: plateTexture(plateEn(name), cn), roughness: 0.45 });
    const plaqueMat = new THREE.MeshStandardMaterial({ map: plaqueTexture(name, cn), roughness: 0.4, metalness: 0.6 });
    const roads = o.roads.filter((r) => r.n === name && r.p.length > 1);
    if (!roads.length) continue;
    // the two extreme ends of the street (its longest polyline's ends)
    const ends: { x: number; z: number; ux: number; uz: number }[] = [];
    for (const r of roads) {
      const p = r.p, n = p.length;
      for (const [a, b] of [[0, 1], [n - 1, n - 2]] as const) {
        const L = Math.hypot(p[b][0] - p[a][0], p[b][1] - p[a][1]) || 1;
        ends.push({ x: p[a][0], z: p[a][1], ux: (p[b][0] - p[a][0]) / L, uz: (p[b][1] - p[a][1]) / L });
      }
    }
    // keep ends that are not joined to another piece of the same street
    const free = ends.filter((e, i) => !ends.some((f, j) => j !== i && Math.hypot(f.x - e.x, f.z - e.z) < 3));
    let plaque = false;
    for (const e of free) {
      // a few metres into the street, find the corner building's wall on either side
      let placed = false;
      for (const into of [4, 6, 8]) {
        const cx = e.x + e.ux * into, cz = e.z + e.uz * into;
        for (const sg of [1, -1]) {
          const nx = -e.uz * sg, nz = e.ux * sg;
          const d = reach(cx, cz, nx, nz, 12);
          if (d === null) continue;
          const wx = cx + nx * (d + 0.06), wz = cz + nz * (d + 0.06);
          const yaw = Math.atan2(-nx, -nz);
          // enamelled plate, 2 cm thick on a dark backing tray standing 3 cm off the wall
          const tray = new THREE.Mesh(new THREE.BoxGeometry(1.29, 0.53, 0.03), new THREE.MeshStandardMaterial({ color: '#2b2b2b', roughness: 0.5, metalness: 0.5 }));
          tray.position.set(wx - nx * 0.015, 2.75, wz - nz * 0.015);
          tray.rotation.y = yaw;
          group.add(tray);
          const pm = new THREE.Mesh(new THREE.PlaneGeometry(1.25, 0.49), plateMat);
          pm.position.set(wx - nx * 0.032, 2.75, wz - nz * 0.032);
          pm.rotation.y = yaw;
          pm.name = 'streetNamePlate';
          group.add(pm);
          plates++;
          if (!plaque) {
            const qm = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.8, 0.03), [plaqueMat, plaqueMat, plaqueMat, plaqueMat, plaqueMat, plaqueMat]);
            qm.position.set(wx - nx * 0.03, 1.6, wz - nz * 0.03);
            qm.rotation.y = yaw;
            qm.name = 'nhbPlaque';
            group.add(qm);
            plaque = true;
          }
          placed = true;
          break;
        }
        if (placed) break;
      }
    }
  }

  o.scene.add(group);
  return { blades: blades.length, rounds: rounds.length, aframes: frames.length, plates };
}

/** English street name -> Chinese, from public/data/open/street_names_zh.json (OSM name:zh; LTA rows). */
export function loadStreetNamesZh(): Promise<Map<string, string>> {
  return fetch('/data/open/street_names_zh.json')
    .then((r) => (r.ok ? r.json() : null))
    .then((j: { items?: [string, string, ...unknown[]][] } | null) => new Map((j?.items ?? []).filter((r) => r[0] && r[1]).map((r) => [r[0], r[1]] as [string, string])))
    .catch(() => new Map<string, string>());
}

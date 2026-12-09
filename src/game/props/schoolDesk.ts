// The teacher's classroom-anywhere props (docs/learn/LEARN_UX.md §7), modelled to match the combo
// desks in Singapore secondary schools and a mobile whiteboard:
//   - desk: ~600 × 450 mm laminate top in light beech with a dark PVC edge band, powder-coated steel
//     tube frame with a sheet-metal book tray under the top, and an attached chair on a shared floor
//     runner: moulded polypropylene seat and curved backrest;
//   - whiteboard: 1200 × 900 mm glossy board in an anodised aluminium frame with a pen tray, on an
//     A-frame stand with four braked castors. Its text is drawn on a canvas on the FRONT face only, so
//     it reads correctly (never mirrored) from where the player sits.
// All geometry is procedural three.js (no external models), so there is nothing to license.
import * as THREE from 'three';

const CN = '"Noto Sans SC","PingFang SC","Hiragino Sans GB","Microsoft YaHei",sans-serif';
const HAND = '"Marker Felt","Chalkboard SE","Comic Neue","Segoe Print","Bradley Hand",cursive';
/** Whiteboard marker lettering: a hand face where there is one, else a rounded bold sans (never a thin serif). */
const MARKER = '"Marker Felt","Chalkboard SE","Comic Neue","Segoe Print","Arial Rounded MT Bold","Helvetica Neue",Arial,sans-serif';

function canvas(w: number, h: number) {
  const cv = document.createElement('canvas');
  cv.width = w;
  cv.height = h;
  return { cv, c: cv.getContext('2d')! };
}

/** Light beech laminate: soft growth lines, a little figure, fine pores. */
function woodTexture(): THREE.Texture {
  const { cv, c } = canvas(1024, 768);
  const g = c.createLinearGradient(0, 0, 1024, 0);
  g.addColorStop(0, '#c9a370');
  g.addColorStop(0.5, '#c49d69');
  g.addColorStop(1, '#cfac7c');
  c.fillStyle = g;
  c.fillRect(0, 0, 1024, 768);
  let seed = 7;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  // growth lines run along the long side of the top
  for (let i = 0; i < 140; i++) {
    const y0 = rnd() * 768;
    const amp = 4 + rnd() * 14;
    const f = 0.002 + rnd() * 0.004;
    const ph = rnd() * 6.28;
    c.strokeStyle = `rgba(${105 + rnd() * 30},${68 + rnd() * 20},${38 + rnd() * 15},${0.12 + rnd() * 0.22})`;
    c.lineWidth = 0.6 + rnd() * 2.2;
    c.beginPath();
    for (let x = 0; x <= 1024; x += 8) {
      const y = y0 + Math.sin(x * f + ph) * amp + Math.sin(x * f * 3.1 + ph * 2) * amp * 0.25;
      if (x === 0) c.moveTo(x, y);
      else c.lineTo(x, y);
    }
    c.stroke();
  }
  // pores
  for (let i = 0; i < 9000; i++) {
    c.fillStyle = `rgba(90,60,30,${0.04 + rnd() * 0.06})`;
    c.fillRect(rnd() * 1024, rnd() * 768, 1 + rnd() * 2.5, 0.8);
  }
  // every school desk has history: a compass-point carving in the corner, and a heart scratched out
  c.save();
  c.translate(700, 600);
  c.rotate(-0.06);
  c.font = `600 46px ${HAND}`;
  c.lineWidth = 2;
  c.strokeStyle = 'rgba(70,40,18,0.55)';
  c.fillStyle = 'rgba(95,58,28,0.35)';
  c.fillText('小明 was here', 0, 0);
  c.strokeText('小明 was here', 0, 0);
  c.restore();
  c.strokeStyle = 'rgba(70,40,18,0.45)';
  c.lineWidth = 2;
  c.beginPath();
  c.moveTo(120, 640);
  c.bezierCurveTo(100, 610, 140, 600, 150, 625);
  c.bezierCurveTo(160, 600, 200, 610, 180, 640);
  c.lineTo(150, 670);
  c.closePath();
  c.stroke();
  for (let i = 0; i < 6; i++) {
    c.beginPath();
    c.moveTo(108 + i * 14, 600);
    c.lineTo(122 + i * 14, 680);
    c.stroke();
  }
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

/** A gentle bump so the laminate catches the light (very low relief). */
function grainBump(): THREE.Texture {
  const { cv, c } = canvas(512, 384);
  c.fillStyle = '#808080';
  c.fillRect(0, 0, 512, 384);
  let seed = 11;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < 4000; i++) {
    c.fillStyle = `rgba(${rnd() > 0.5 ? 255 : 0},${rnd() > 0.5 ? 255 : 0},${rnd() > 0.5 ? 255 : 0},0.05)`;
    c.fillRect(rnd() * 512, rnd() * 384, 2 + rnd() * 6, 1);
  }
  return new THREE.CanvasTexture(cv);
}

function roundedRect(w: number, d: number, r: number) {
  const s = new THREE.Shape();
  const x = -w / 2, y = -d / 2;
  s.moveTo(x + r, y);
  s.lineTo(x + w - r, y);
  s.quadraticCurveTo(x + w, y, x + w, y + r);
  s.lineTo(x + w, y + d - r);
  s.quadraticCurveTo(x + w, y + d, x + w - r, y + d);
  s.lineTo(x + r, y + d);
  s.quadraticCurveTo(x, y + d, x, y + d - r);
  s.lineTo(x, y + r);
  s.quadraticCurveTo(x, y, x + r, y);
  return s;
}

/** A steel tube between two points. */
function tube(a: THREE.Vector3, b: THREE.Vector3, r: number, m: THREE.Material) {
  const len = a.distanceTo(b);
  const g = new THREE.CylinderGeometry(r, r, len, 14, 1);
  const mesh = new THREE.Mesh(g, m);
  mesh.position.copy(a).add(b).multiplyScalar(0.5);
  mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.clone().sub(a).normalize());
  mesh.castShadow = true;
  return mesh;
}

/** A bent tube through points (rounded corners), e.g. a sled runner. */
function bentTube(pts: THREE.Vector3[], r: number, m: THREE.Material) {
  const path = new THREE.CatmullRomCurve3(pts, false, 'catmullrom', 0.08);
  const mesh = new THREE.Mesh(new THREE.TubeGeometry(path, 64, r, 12, false), m);
  mesh.castShadow = true;
  return mesh;
}

const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

/** A crumpled paper ball: a sphere pushed in and out by a few random dents. */
function crumple(r: number) {
  const geo = new THREE.IcosahedronGeometry(r, 3);
  const pos = geo.attributes.position as THREE.BufferAttribute;
  const v = new THREE.Vector3();
  let seed = 3;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const dents = Array.from({ length: 14 }, () => new THREE.Vector3(rnd() - 0.5, rnd() - 0.5, rnd() - 0.5).normalize());
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i);
    const n = v.clone().normalize();
    let k = 1;
    for (const d of dents) k -= Math.max(0, n.dot(d) - 0.75) * 0.9;
    v.copy(n).multiplyScalar(r * k * (0.92 + rnd() * 0.12));
    pos.setXYZ(i, v.x, v.y, v.z);
  }
  geo.computeVertexNormals();
  return geo;
}

/** The test paper's print: ruled lines, handwriting and a red 4/10 with a 加油 underneath. */
function testPaperTexture() {
  const { cv, c } = canvas(256, 256);
  c.fillStyle = '#f4f1e8';
  c.fillRect(0, 0, 256, 256);
  c.strokeStyle = 'rgba(80,110,170,0.35)';
  for (let y = 30; y < 256; y += 18) {
    c.beginPath();
    c.moveTo(0, y);
    c.lineTo(256, y);
    c.stroke();
  }
  c.fillStyle = 'rgba(30,30,40,0.7)';
  c.font = `400 15px ${CN}`;
  ['1. 你好', '2. 谢谢', '3. 再兄', '4. 走巴'].forEach((l, i) => c.fillText(l, 12, 44 + i * 36));
  c.fillStyle = '#c0281f';
  c.font = `700 44px ${HAND}`;
  c.fillText('4/10', 140, 80);
  c.font = `500 22px ${CN}`;
  c.fillText('加油!', 150, 118);
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/**
 * The combo desk. Origin on the floor under the middle of the seat; the desk top is ahead (+z) and
 * the seat faces +z (the player sits facing the board).
 */
export function buildSchoolDesk(): THREE.Group {
  const g = new THREE.Group();
  g.name = 'school-desk';
  const steel = new THREE.MeshStandardMaterial({ color: '#4d5560', metalness: 0.55, roughness: 0.42 });
  const rubber = new THREE.MeshStandardMaterial({ color: '#141414', roughness: 0.9 });
  const laminate = new THREE.MeshPhysicalMaterial({ map: woodTexture(), bumpMap: grainBump(), bumpScale: 0.25, roughness: 0.48, clearcoat: 0.35, clearcoatRoughness: 0.4 });
  const edge = new THREE.MeshStandardMaterial({ color: '#2a2a2a', roughness: 0.55 });
  const pp = new THREE.MeshPhysicalMaterial({ color: '#1f4e7a', roughness: 0.55, clearcoat: 0.15, side: THREE.DoubleSide });

  // ---- desk top (600 × 450 × 18 mm, 730 mm high), 0.55 m ahead of the seat centre
  const TOPZ = 0.62, TOPY = 0.73, W = 0.6, D = 0.45, T = 0.018;
  const topGeo = new THREE.ExtrudeGeometry(roundedRect(W, D, 0.02), { depth: T, bevelEnabled: true, bevelThickness: 0.002, bevelSize: 0.002, bevelSegments: 2, curveSegments: 6 });
  // UVs of the caps follow x/y of the shape: map the 0.6 × 0.45 m top onto the whole texture
  const uv = topGeo.attributes.uv as THREE.BufferAttribute;
  // turned 180°, so anything written on the laminate reads the right way up from the seat
  for (let i = 0; i < uv.count; i++) uv.setXY(i, 1 - (uv.getX(i) + W / 2) / W, 1 - (uv.getY(i) + D / 2) / D);
  const top = new THREE.Mesh(topGeo, [laminate, edge]);
  top.rotation.x = -Math.PI / 2;
  top.position.set(0, TOPY, TOPZ);
  top.castShadow = top.receiveShadow = true;
  g.add(top);

  // ---- a crumpled-up spelling test (听写) on the corner of the desk: 4/10, in red
  const paper = new THREE.Mesh(crumple(0.045), new THREE.MeshStandardMaterial({ map: testPaperTexture(), roughness: 0.95 }));
  paper.position.set(W / 2 - 0.1, TOPY + T + 0.035, TOPZ + D / 2 - 0.11);
  paper.rotation.set(0.4, 0.8, 0.2);
  paper.castShadow = true;
  g.add(paper);

  // ---- desk frame: four legs, side rails, a book tray
  const lx = W / 2 - 0.04, lzF = TOPZ + D / 2 - 0.04, lzB = TOPZ - D / 2 + 0.04;
  for (const x of [-lx, lx]) {
    g.add(tube(V(x, 0.02, lzF), V(x, TOPY, lzF), 0.0125, steel));
    g.add(tube(V(x, 0.02, lzB), V(x, TOPY, lzB), 0.0125, steel));
    g.add(tube(V(x, TOPY - 0.03, lzB), V(x, TOPY - 0.03, lzF), 0.01, steel));
    g.add(tube(V(x, 0.18, lzB), V(x, 0.18, lzF), 0.01, steel));
    for (const z of [lzF, lzB]) {
      const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.018, 0.02, 12), rubber);
      cap.position.set(x, 0.01, z);
      g.add(cap);
    }
  }
  g.add(tube(V(-lx, TOPY - 0.03, lzF), V(lx, TOPY - 0.03, lzF), 0.01, steel));
  const tray = new THREE.Mesh(new THREE.BoxGeometry(W - 0.1, 0.008, D - 0.12), steel);
  tray.position.set(0, TOPY - 0.12, TOPZ + 0.02);
  tray.castShadow = true;
  g.add(tray);
  const lip = new THREE.Mesh(new THREE.BoxGeometry(W - 0.1, 0.05, 0.006), steel);
  lip.position.set(0, TOPY - 0.1, TOPZ - D / 2 + 0.065);
  g.add(lip);

  // ---- the attached chair: a floor runner from the desk's back legs to the seat frame
  const SEATY = 0.44;
  for (const x of [-0.17, 0.17]) {
    // runner: desk back leg foot -> under the seat -> up into the seat frame
    g.add(bentTube([V(x * 1.6, 0.02, lzB), V(x, 0.02, 0.05), V(x, 0.02, -0.12), V(x, 0.06, -0.2)], 0.012, steel));
    g.add(tube(V(x, 0.02, 0.05), V(x, SEATY - 0.02, 0.02), 0.012, steel));
    g.add(tube(V(x, 0.02, -0.16), V(x, SEATY - 0.02, -0.14), 0.012, steel));
    // back post
    g.add(bentTube([V(x, SEATY - 0.02, -0.16), V(x, SEATY + 0.1, -0.205), V(x, SEATY + 0.38, -0.236)], 0.011, steel));
  }
  g.add(tube(V(-0.17, SEATY - 0.03, 0.0), V(0.17, SEATY - 0.03, 0.0), 0.01, steel));
  g.add(tube(V(-0.17, SEATY - 0.03, -0.15), V(0.17, SEATY - 0.03, -0.15), 0.01, steel));

  // moulded seat: a rounded slab with a shallow dish and a waterfall front edge
  const seatGeo = new THREE.ExtrudeGeometry(roundedRect(0.4, 0.38, 0.05), { depth: 0.012, bevelEnabled: true, bevelThickness: 0.006, bevelSize: 0.006, bevelSegments: 3, curveSegments: 8 });
  const sp = seatGeo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < sp.count; i++) {
    const x = sp.getX(i), y = sp.getY(i);
    const dish = 0.014 * (1 - Math.min(1, (x * x) / 0.04 + (y * y) / 0.036));
    const fall = y < -0.13 ? (y + 0.13) * 0.25 : 0; // shape -y is the front after the rotation
    sp.setZ(i, sp.getZ(i) - dish + fall);
  }
  seatGeo.computeVertexNormals();
  const seat = new THREE.Mesh(seatGeo, pp);
  seat.rotation.x = -Math.PI / 2;
  seat.position.set(0, SEATY, -0.06);
  seat.castShadow = seat.receiveShadow = true;
  g.add(seat);

  // curved backrest: a 12 mm moulded slab bent around the sitter, bolted to the two back posts
  const R = 0.45;
  const backGeo = new THREE.BoxGeometry(0.4, 0.2, 0.012, 28, 2, 1);
  const bp = backGeo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < bp.count; i++) {
    const x = bp.getX(i), z = bp.getZ(i);
    const a = x / R;
    bp.setXYZ(i, Math.sin(a) * (R - z), bp.getY(i), z + (R - z) * (1 - Math.cos(a)));
  }
  backGeo.computeVertexNormals();
  const back = new THREE.Mesh(backGeo, pp);
  back.position.set(0, SEATY + 0.3, -0.252);
  back.rotation.x = -0.1;
  back.castShadow = true;
  g.add(back);
  return g;
}

export interface BoardLine {
  hz?: string;
  py?: string;
  en?: string;
  /** marker colour */
  ink?: 'blue' | 'black' | 'red';
}

const INK = { blue: '#1d3f9b', black: '#1b1b1d', red: '#b3261e' } as const;

/** Small marker doodles a bored student (or a teacher on a long day) leaves in the corners. */
function doodles(c: CanvasRenderingContext2D, w: number, h: number) {
  c.save();
  c.lineCap = 'round';
  c.lineJoin = 'round';
  // a stick-figure car, bottom right, with speed lines (somebody wants to go home)
  c.strokeStyle = INK.black;
  c.lineWidth = 6;
  const cx = w - 330, cy = h - 120;
  c.beginPath();
  c.moveTo(cx, cy);
  c.lineTo(cx + 40, cy - 50);
  c.lineTo(cx + 150, cy - 50);
  c.lineTo(cx + 190, cy);
  c.lineTo(cx + 230, cy);
  c.lineTo(cx + 230, cy + 30);
  c.lineTo(cx - 20, cy + 30);
  c.lineTo(cx - 20, cy);
  c.closePath();
  c.stroke();
  for (const wx of [cx + 20, cx + 180]) {
    c.beginPath();
    c.arc(wx, cy + 34, 20, 0, Math.PI * 2);
    c.stroke();
  }
  for (let i = 0; i < 3; i++) {
    c.beginPath();
    c.moveTo(cx - 50 - i * 6, cy - 30 + i * 22);
    c.lineTo(cx - 100 - i * 6, cy - 30 + i * 22);
    c.stroke();
  }
  // a durian, bottom left: an oval with spikes, and its smell lines
  c.strokeStyle = '#2f7a3a';
  c.lineWidth = 5;
  const dx = w - 640, dy = h - 92; // beside the car, clear of the word rows
  c.beginPath();
  c.ellipse(dx, dy, 62, 48, 0, 0, Math.PI * 2);
  c.stroke();
  for (let a = 0; a < Math.PI * 2; a += Math.PI / 9) {
    const x0 = dx + Math.cos(a) * 62, y0 = dy + Math.sin(a) * 48;
    c.beginPath();
    c.moveTo(x0, y0);
    c.lineTo(dx + Math.cos(a) * 80, dy + Math.sin(a) * 64);
    c.stroke();
  }
  c.strokeStyle = 'rgba(47,122,58,0.7)';
  c.lineWidth = 4;
  for (let i = 0; i < 3; i++) {
    c.beginPath();
    const sx = dx - 30 + i * 30;
    c.moveTo(sx, dy - 78);
    c.bezierCurveTo(sx - 14, dy - 98, sx + 14, dy - 112, sx, dy - 132);
    c.stroke();
  }
  // a frowning face next to the date: the teacher's opinion of homework
  c.strokeStyle = INK.red;
  c.lineWidth = 5;
  const fx = w - 120, fy = 150;
  c.beginPath();
  c.arc(fx, fy, 38, 0, Math.PI * 2);
  c.stroke();
  c.beginPath();
  c.arc(fx - 13, fy - 9, 3, 0, Math.PI * 2);
  c.arc(fx + 13, fy - 9, 3, 0, Math.PI * 2);
  c.fill();
  c.beginPath();
  c.arc(fx, fy + 22, 16, Math.PI * 1.15, Math.PI * 1.85);
  c.stroke();
  c.restore();
}

/** Draw the board: the date, a big 上课！, then the class's words (one to three), and doodles. */
function drawBoard(c: CanvasRenderingContext2D, w: number, h: number, title: string, lines: BoardLine[]) {
  // glossy white, very faint ghosting from earlier lessons
  c.fillStyle = '#f7f8f6';
  c.fillRect(0, 0, w, h);
  c.fillStyle = 'rgba(120,130,150,0.06)';
  c.font = `500 90px ${CN}`;
  c.fillText('你好', w * 0.6, h * 0.62);
  c.fillText('谢谢', w * 0.08, h * 0.7);
  const d = new Date();
  c.textBaseline = 'top';
  c.fillStyle = INK.black;
  c.font = `400 40px ${HAND}`;
  c.fillText(`${d.getDate()}/${d.getMonth() + 1}`, w - 200, 30);
  // the headline: 上课！ in big red marker, underlined twice
  c.fillStyle = INK.red;
  c.font = `800 250px ${CN}`;
  c.save();
  c.translate(60, 26);
  c.rotate(-0.02);
  c.fillText(title, 0, 0);
  const tw = c.measureText(title).width;
  c.restore();
  c.strokeStyle = INK.red;
  c.lineWidth = 7;
  for (const yy of [292, 308]) {
    c.beginPath();
    c.moveTo(66, yy);
    c.quadraticCurveTo(66 + tw * 0.5, yy + 8, 66 + tw, yy - 4);
    c.stroke();
  }
  // the words: big hanzi, pinyin and English beside them
  const shown = lines.slice(0, 3);
  const rowH = shown.length > 2 ? 200 : 240;
  let y = 336;
  for (const l of shown) {
    c.fillStyle = INK[l.ink ?? 'blue'];
    if (l.hz) {
      const size = l.hz.length > 4 ? 110 : 150;
      c.font = `600 ${size}px ${CN}`;
      c.save();
      c.translate(80, y);
      c.rotate(-0.01);
      c.fillText(l.hz, 0, 0);
      const hw = c.measureText(l.hz).width;
      c.restore();
      // readable from the desk: pinyin and English in bold marker blue, stroked so they stay thick
      // even where the hand-lettering font is missing (MARKER falls back to a rounded bold face)
      const ink = INK[l.ink ?? 'blue'];
      const maxW = w - 176 - hw;
      c.fillStyle = ink;
      c.strokeStyle = ink;
      c.lineJoin = 'round';
      c.font = `800 100px ${MARKER}`;
      c.lineWidth = 5;
      c.strokeText(l.py ?? '', 116 + hw, y - 4, maxW);
      c.fillText(l.py ?? '', 116 + hw, y - 4, maxW);
      c.font = `700 80px ${MARKER}`;
      c.lineWidth = 3.5;
      c.strokeText(l.en ?? '', 116 + hw, y + 100, maxW);
      c.fillText(l.en ?? '', 116 + hw, y + 100, maxW);
    } else if (l.en) {
      c.font = `400 52px ${HAND}`;
      c.fillText(l.en, 80, y);
    }
    y += rowH;
  }
  doodles(c, w, h);
}

export interface Whiteboard {
  group: THREE.Group;
  write: (title: string, lines: BoardLine[]) => void;
  /** the writing surface's four corners and centre, in world space (for UI that must not cover it) */
  corners: () => THREE.Vector3[];
}

/** A mobile whiteboard; origin on the floor at the centre of the stand; the writing faces +z. */
export function buildWhiteboard(): Whiteboard {
  const g = new THREE.Group();
  g.name = 'whiteboard';
  const alu = new THREE.MeshStandardMaterial({ color: '#c9ccd1', metalness: 0.85, roughness: 0.3 });
  const grey = new THREE.MeshStandardMaterial({ color: '#8b9097', metalness: 0.6, roughness: 0.4 });
  const plastic = new THREE.MeshStandardMaterial({ color: '#2b2d30', roughness: 0.6 });
  const BW = 1.2, BH = 0.9, CY = 1.35;

  const { cv, c } = canvas(1536, 1152);
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  // written on through the class: the GPU memory pass must never take its canvas (gpuMemory.releasable)
  tex.userData.live = true;
  const surface = new THREE.MeshPhysicalMaterial({ map: tex, roughness: 0.18, clearcoat: 0.9, clearcoatRoughness: 0.08 });
  // the writing: a plane facing +z (front), so the canvas reads left to right
  const face = new THREE.Mesh(new THREE.PlaneGeometry(BW, BH), surface);
  face.position.set(0, CY, 0.012);
  g.add(face);
  // the board's body and back (plain, so nothing reads backwards from behind)
  const body = new THREE.Mesh(new THREE.BoxGeometry(BW, BH, 0.02), new THREE.MeshStandardMaterial({ color: '#e9ebee', roughness: 0.5 }));
  body.position.set(0, CY, 0);
  body.castShadow = true;
  g.add(body);
  // aluminium frame
  const fr = 0.022;
  for (const [w, h, x, y] of [
    [BW + fr * 2, fr, 0, CY + BH / 2 + fr / 2],
    [BW + fr * 2, fr, 0, CY - BH / 2 - fr / 2],
    [fr, BH, -BW / 2 - fr / 2, CY],
    [fr, BH, BW / 2 + fr / 2, CY],
  ] as const) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.032), alu);
    m.position.set(x, y, 0.004);
    m.castShadow = true;
    g.add(m);
  }
  for (const [x, y] of [[-1, 1], [1, 1], [-1, -1], [1, -1]] as const) {
    const k = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.04, 0.036), plastic);
    k.position.set(x * (BW / 2 + fr / 2), CY + y * (BH / 2 + fr / 2), 0.004);
    g.add(k);
  }
  // pen tray and markers
  const trayY = CY - BH / 2 - fr - 0.012;
  const tray = new THREE.Mesh(new THREE.BoxGeometry(BW * 0.7, 0.012, 0.07), alu);
  tray.position.set(0, trayY, 0.04);
  g.add(tray);
  const tlip = new THREE.Mesh(new THREE.BoxGeometry(BW * 0.7, 0.02, 0.006), alu);
  tlip.position.set(0, trayY + 0.01, 0.073);
  g.add(tlip);
  ['#1d3f9b', '#1b1b1d', '#b3261e'].forEach((col, i) => {
    const pen = new THREE.Mesh(new THREE.CylinderGeometry(0.009, 0.009, 0.13, 10), new THREE.MeshStandardMaterial({ color: '#f2f2f2', roughness: 0.5 }));
    pen.rotation.z = Math.PI / 2;
    pen.position.set(-0.2 + i * 0.05, trayY + 0.015, 0.045);
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.0095, 0.0095, 0.035, 10), new THREE.MeshStandardMaterial({ color: col, roughness: 0.4 }));
    cap.rotation.z = Math.PI / 2;
    cap.position.set(-0.2 + i * 0.05 + 0.065, trayY + 0.015, 0.045);
    g.add(pen, cap);
  });
  const eraser = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.03, 0.05), new THREE.MeshStandardMaterial({ color: '#3a3f46', roughness: 0.8 }));
  eraser.position.set(0.22, trayY + 0.021, 0.045);
  g.add(eraser);

  // A-frame stand: two side posts with feet and castors, a cross bar
  const postTop = CY + BH / 2 - 0.05;
  for (const sx of [-1, 1]) {
    const x = sx * (BW / 2 + 0.06);
    g.add(tube(V(x, 0.12, 0), V(x, postTop, 0), 0.016, grey));
    // pivot knob holding the board
    const knob = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.03, 16), plastic);
    knob.rotation.z = Math.PI / 2;
    knob.position.set(x - sx * 0.025, CY, 0);
    g.add(knob);
    // foot: a flat bar front to back
    const foot = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.04, 0.6), grey);
    foot.position.set(x, 0.12, 0);
    foot.castShadow = true;
    g.add(foot);
    for (const z of [-0.27, 0.27]) {
      const fork = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.04, 0.03), grey);
      fork.position.set(x, 0.085, z);
      const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.022, 18), plastic);
      wheel.rotation.z = Math.PI / 2;
      wheel.position.set(x, 0.037, z + 0.012);
      const brake = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.008, 0.03), new THREE.MeshStandardMaterial({ color: '#c33', roughness: 0.6 }));
      brake.position.set(x, 0.07, z + 0.03);
      g.add(fork, wheel, brake);
    }
  }
  g.add(tube(V(-BW / 2 - 0.06, 0.35, 0), V(BW / 2 + 0.06, 0.35, 0), 0.014, grey));

  const write = (title: string, lines: BoardLine[]) => {
    drawBoard(c, cv.width, cv.height, title, lines);
    tex.needsUpdate = true;
  };
  write('上课！', []);
  // the frame's outer edge, a hair proud of the writing
  const ex = BW / 2 + 0.03, ey = BH / 2 + 0.03;
  const corners = () => {
    g.updateWorldMatrix(true, false);
    return [V(-ex, CY - ey, 0.02), V(ex, CY - ey, 0.02), V(ex, CY + ey, 0.02), V(-ex, CY + ey, 0.02), V(0, CY, 0.02)].map((p) => g.localToWorld(p));
  };
  return { group: g, write, corners };
}

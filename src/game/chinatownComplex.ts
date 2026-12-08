import * as THREE from 'three';

// Chinatown Complex (Blk 335 Smith St, 1983): the main front on Kreta Ayer Square, at the Trengganu St /
// Sago St end. The rest of the 4-storey market and car-park podium is the 'carpark' block in
// plainBuildings.ts; this adds what makes the front recognisable, as seen in dated Commons photos
// (Chinatown Complex 09-11-2023 (1) and (2), CC BY-SA 4.0; Chinatown, Singapore 24 September 2024 01):
//  - a patchwork of big flat colour squares (blue, green, yellow, peach) over the upper storeys
//  - a white steel-truss canopy along the first-floor line, its top edge in two long waves
//  - a yellow fascia band under it, terracotta-red square columns and a red lattice balustrade
//    on the mezzanine, and the black name board with gold 牛车水大厦 / CHINATOWN COMPLEX
//  - at the north end, a deep blue steel grid frame over a yellow perforated screen with a round
//    moon-gate opening, and a blue pilaster carrying 牛 车 水 大 厦 in white roundels
//  - broad granite steps up to the raised ground floor, and a pink lamp mast left of the entrance
// Footprint and height (4 storeys, about 16.6 m) come from HDB open data via skylineFixes.ts.

type Ring = [number, number][];

/** Kreta Ayer Square, in front of the main entrance (game frame). The front is the footprint's long edge facing it. */
const SQUARE: [number, number] = [100, 86];

function canvas(w: number, h: number, draw: (g: CanvasRenderingContext2D) => void, alpha = false): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const g = c.getContext('2d')!;
  draw(g);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  if (alpha) t.premultiplyAlpha = false;
  return t;
}

/** The patchwork: cols x rows squares, no two neighbours the same colour. */
function patchwork(cols: number, rows: number): THREE.CanvasTexture {
  const S = 64;
  const pal = ['#2f58a8', '#3c9a6c', '#e3c64e', '#e9a77b', '#7cc08f'];
  let s = 7;
  const r = () => ((s = (s * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff);
  const grid: number[][] = [];
  return canvas(cols * S, rows * S, (g) => {
    for (let y = 0; y < rows; y++) {
      grid[y] = [];
      for (let x = 0; x < cols; x++) {
        let k = 0;
        for (let tries = 0; tries < 20; tries++) {
          k = Math.floor(r() * pal.length);
          if ((x === 0 || grid[y][x - 1] !== k) && (y === 0 || grid[y - 1][x] !== k)) break;
        }
        grid[y][x] = k;
        g.fillStyle = pal[k];
        g.fillRect(x * S, y * S, S, S);
        // panel joints and a little weathering
        g.fillStyle = 'rgba(0,0,0,0.12)';
        g.fillRect(x * S, y * S, S, 1.5);
        g.fillRect(x * S, y * S, 1.5, S);
        g.fillStyle = 'rgba(255,255,255,0.05)';
        g.fillRect(x * S + 3, y * S + 3, S - 6, S * 0.4);
      }
    }
  });
}

function nameBoard(): THREE.CanvasTexture {
  return canvas(1024, 256, (g) => {
    g.fillStyle = '#17181a';
    g.fillRect(0, 0, 1024, 256);
    g.strokeStyle = '#3a3b3d';
    g.lineWidth = 6;
    g.strokeRect(6, 6, 1012, 244);
    g.fillStyle = '#d6b25a';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.font = '700 128px "Kaiti SC","STKaiti","KaiTi","Songti SC",serif';
    g.fillText('牛车水大厦', 512, 104);
    g.font = '700 50px Georgia,"Times New Roman",serif';
    g.fillText('CHINATOWN COMPLEX', 512, 208);
  });
}

/** The five roundels 牛 车 水 大 厦, stacked top to bottom in one texture. */
function roundels(chars: string[]): THREE.CanvasTexture {
  return canvas(128, 128 * chars.length, (g) => {
    chars.forEach((ch, i) => {
      const y0 = i * 128;
      g.fillStyle = '#2a4f9c';
      g.fillRect(0, y0, 128, 128);
      g.fillStyle = '#ffffff';
      g.beginPath();
      g.arc(64, y0 + 64, 56, 0, Math.PI * 2);
      g.fill();
      g.strokeStyle = '#2a4f9c';
      g.lineWidth = 5;
      g.beginPath();
      g.arc(64, y0 + 64, 48, 0, Math.PI * 2);
      g.stroke();
      g.fillStyle = '#2a4f9c';
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.font = '700 66px "Kaiti SC","STKaiti","KaiTi","Songti SC",serif';
      g.fillText(ch, 64, y0 + 68);
    });
  });
}

/** Red timber-look lattice balustrade (alpha). */
function lattice(): THREE.CanvasTexture {
  const t = canvas(128, 64, (g) => {
    g.clearRect(0, 0, 128, 64);
    g.fillStyle = '#b8442e';
    g.fillRect(0, 0, 128, 7);
    g.fillRect(0, 57, 128, 7);
    g.strokeStyle = '#b8442e';
    g.lineWidth = 5;
    for (let x = -64; x < 192; x += 16) {
      g.beginPath();
      g.moveTo(x, 7);
      g.lineTo(x + 50, 57);
      g.moveTo(x + 50, 7);
      g.lineTo(x, 57);
      g.stroke();
    }
  }, true);
  t.wrapS = THREE.RepeatWrapping;
  return t;
}

/** White Warren truss face for the canopy edge (alpha). */
function truss(): THREE.CanvasTexture {
  const t = canvas(256, 64, (g) => {
    g.clearRect(0, 0, 256, 64);
    g.fillStyle = '#f1f1ee';
    g.fillRect(0, 0, 256, 8);
    g.fillRect(0, 54, 256, 6);
    g.strokeStyle = '#ecece8';
    g.lineWidth = 4;
    g.beginPath();
    for (let x = 0; x <= 256; x += 32) {
      g.moveTo(x, 8);
      g.lineTo(x + 16, 54);
      g.lineTo(x + 32, 8);
    }
    g.stroke();
  }, true);
  t.wrapS = THREE.RepeatWrapping;
  return t;
}

/** Yellow perforated screen with the round moon-gate opening cut out (alpha). */
function moonScreen(): THREE.CanvasTexture {
  return canvas(256, 256, (g) => {
    g.fillStyle = '#e6c650';
    g.fillRect(0, 0, 256, 256);
    g.fillStyle = 'rgba(120,96,20,0.35)';
    for (let y = 4; y < 256; y += 8) for (let x = 4 + ((y / 8) % 2) * 4; x < 256; x += 8) g.fillRect(x, y, 2, 2);
    // the round opening: the moon gate itself, rimmed in blue
    g.globalCompositeOperation = 'destination-out';
    g.beginPath();
    g.arc(128, 150, 92, 0, Math.PI * 2);
    g.fill();
    g.fillRect(36, 150, 184, 106);
    g.globalCompositeOperation = 'source-over';
    g.strokeStyle = '#2a4f9c';
    g.lineWidth = 12;
    g.beginPath();
    g.arc(128, 150, 92, Math.PI, Math.PI * 2);
    g.stroke();
    g.fillStyle = '#2a4f9c';
    g.fillRect(30, 150, 12, 106);
    g.fillRect(214, 150, 12, 106);
  }, true);
}

class Quads {
  pos: number[] = [];
  nor: number[] = [];
  uv: number[] = [];
  quad(a: number[], b: number[], c: number[], d: number[], n: number[], uv: [number, number, number, number] = [0, 0, 1, 1]) {
    const [u0, v0, u1, v1] = uv;
    const P = [a, b, c, a, c, d];
    const U = [[u0, v0], [u0, v1], [u1, v1], [u0, v0], [u1, v1], [u1, v0]];
    for (let i = 0; i < 6; i++) {
      this.pos.push(P[i][0], P[i][1], P[i][2]);
      this.nor.push(n[0], n[1], n[2]);
      this.uv.push(U[i][0], U[i][1]);
    }
  }
  mesh(mat: THREE.Material, name: string) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nor, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    g.computeBoundingSphere();
    const m = new THREE.Mesh(g, mat);
    m.name = name;
    m.matrixAutoUpdate = false;
    m.updateMatrix();
    return m;
  }
}

/**
 * Builds the front onto the Chinatown Complex footprint `ring` (podium roof at `top`).
 * `collide` receives the steps' outline. Returns the group, or null if no front edge was found.
 */
export function buildChinatownComplexFront(scene: THREE.Scene, ringIn: Ring, top: number, collide: (r: Ring) => void): THREE.Group | null {
  let ring = ringIn.slice();
  let a2 = 0;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) a2 += ring[j][0] * ring[i][1] - ring[i][0] * ring[j][1];
  if (a2 < 0) ring = ring.reverse(); // counter-clockwise: outward normal (dz, -dx)
  // the long edge nearest Kreta Ayer Square, facing it
  let best = -1, bd = Infinity;
  for (let i = 0; i < ring.length; i++) {
    const [ax, az] = ring[i], [bx, bz] = ring[(i + 1) % ring.length];
    const L = Math.hypot(bx - ax, bz - az);
    if (L < 30) continue;
    const mx = (ax + bx) / 2, mz = (az + bz) / 2;
    const nx = (bz - az) / L, nz = -(bx - ax) / L;
    if ((SQUARE[0] - mx) * nx + (SQUARE[1] - mz) * nz <= 0) continue;
    const d = Math.hypot(SQUARE[0] - mx, SQUARE[1] - mz);
    if (d < bd) { bd = d; best = i; }
  }
  if (best < 0 || bd > 30) return null;
  // walk the edge from its north end (the blue frame) to its south end
  let [ax, az] = ring[best], [bx, bz] = ring[(best + 1) % ring.length];
  if (az < bz) [ax, az, bx, bz] = [bx, bz, ax, az];
  const L = Math.hypot(bx - ax, bz - az);
  const dx = (bx - ax) / L, dz = (bz - az) / L;
  // outward normal: away from the footprint, towards the square
  let nx = dz, nz = -dx;
  if ((SQUARE[0] - ax) * nx + (SQUARE[1] - az) * nz < 0) { nx = -nx; nz = -nz; }
  const N = [nx, 0, nz];
  const P = (t: number, y: number, o = 0) => [ax + dx * t + nx * o, y, az + dz * t + nz * o];
  const face = (q: Quads, t0: number, t1: number, y0: number, y1: number, o: number, uv?: [number, number, number, number]) =>
    q.quad(P(t0, y0, o), P(t0, y1, o), P(t1, y1, o), P(t1, y0, o), N, uv);
  /** axis-aligned (edge frame) box: t, y, out ranges */
  const box = (q: Quads, t0: number, t1: number, y0: number, y1: number, o0: number, o1: number) => {
    const Nb = [-nx, 0, -nz], T = [dx, 0, dz], Tb = [-dx, 0, -dz];
    q.quad(P(t0, y0, o1), P(t0, y1, o1), P(t1, y1, o1), P(t1, y0, o1), N);
    q.quad(P(t1, y0, o0), P(t1, y1, o0), P(t0, y1, o0), P(t0, y0, o0), Nb);
    q.quad(P(t0, y0, o0), P(t0, y1, o0), P(t0, y1, o1), P(t0, y0, o1), Tb);
    q.quad(P(t1, y0, o1), P(t1, y1, o1), P(t1, y1, o0), P(t1, y0, o0), T);
    q.quad(P(t0, y1, o1), P(t0, y1, o0), P(t1, y1, o0), P(t1, y1, o1), [0, 1, 0]);
    q.quad(P(t0, y0, o0), P(t0, y0, o1), P(t1, y0, o1), P(t1, y0, o0), [0, -1, 0]);
  };

  const g = new THREE.Group();
  g.name = 'chinatown-complex-front';
  const std = (o: THREE.MeshStandardMaterialParameters) => new THREE.MeshStandardMaterial({ roughness: 0.8, metalness: 0, ...o });

  const FRAME_T = Math.min(10.5, L * 0.26); // blue frame width at the north end
  const CANOPY_Y = 8.2; // canopy / first-floor line
  const STEP_H = 1.05, STEP_D = 4.2;
  // the car-park block's deck upstands stand up to 0.85 m proud and its market canopy 2.6 m: the
  // patchwork skin goes in front of the upstands, the column line at the canopy's edge
  const SKIN = 0.95, FRONT = 2.75;

  // 1. patchwork squares over the upper storeys (about 4 m x 2.9 m each)
  {
    const q = new Quads();
    const cols = Math.max(4, Math.round(L / 4)), rows = 3;
    face(q, 0, L, CANOPY_Y, top, SKIN);
    g.add(q.mesh(std({ map: patchwork(cols, rows), roughness: 0.7 }), 'ccx-patchwork'));
  }
  // 2. yellow fascia band under the canopy, and the yellow ground-floor wall south of the steps
  const yellow = std({ color: '#e1c24f', roughness: 0.75 });
  {
    const q = new Quads();
    face(q, FRAME_T, L, 5.75, CANOPY_Y, SKIN);
    face(q, L - 3.2, L, 0, 5.75, SKIN);
    g.add(q.mesh(yellow, 'ccx-yellow'));
  }
  // 3. wavy truss canopy: a white deck projecting 2.8 m, its front edge a two-wave truss
  {
    const deck = new Quads(), edge = new Quads();
    const t0 = 1.2, t1 = L - 0.8, n = 48, D = SKIN + 2.8;
    // top edge: two long waves along the front
    const wave = (t: number) => CANOPY_Y + 0.75 + 0.6 * Math.sin(((t - t0) / (t1 - t0)) * Math.PI * 4 - Math.PI / 2);
    for (let i = 0; i < n; i++) {
      const ta = t0 + ((t1 - t0) * i) / n, tb = t0 + ((t1 - t0) * (i + 1)) / n;
      const ya = wave(ta), yb = wave(tb);
      // deck: from the wall at the first-floor line out to the truss's bottom chord
      deck.quad(P(ta, CANOPY_Y, SKIN), P(ta, ya - 1.0, D), P(tb, yb - 1.0, D), P(tb, CANOPY_Y, SKIN), [0, 1, 0]);
      // truss face on the front edge
      const ua = (ta - t0) / 1.6, ub = (tb - t0) / 1.6;
      edge.quad(P(ta, ya - 1.0, D), P(ta, ya, D), P(tb, yb, D), P(tb, yb - 1.0, D), N, [ua, 0, ub, 1]);
    }
    g.add(deck.mesh(std({ color: '#efefeb', roughness: 0.6, side: THREE.DoubleSide }), 'ccx-canopy'));
    g.add(edge.mesh(std({ map: truss(), transparent: true, alphaTest: 0.4, side: THREE.DoubleSide, roughness: 0.5 }), 'ccx-truss'));
  }
  // 4. terracotta-red square columns and the red lattice balustrade on the mezzanine
  {
    const cols = new Quads(), bal = new Quads();
    const n = 5;
    for (let k = 0; k < n; k++) {
      const t = FRAME_T + 2.5 + ((L - FRAME_T - 6) * k) / (n - 1);
      box(cols, t - 0.55, t + 0.55, STEP_H, CANOPY_Y, FRONT - 1.1, FRONT);
    }
    face(bal, FRAME_T + 0.5, L - 3.4, 4.75, 5.7, FRONT - 0.2, [0, 0, (L - FRAME_T - 3.9) / 2.2, 1]);
    g.add(cols.mesh(std({ color: '#c4573f', roughness: 0.7 }), 'ccx-columns'));
    g.add(bal.mesh(std({ map: lattice(), transparent: true, alphaTest: 0.4, side: THREE.DoubleSide }), 'ccx-balustrade'));
  }
  // 5. name board over the entrance, hung from the mezzanine edge
  {
    const q = new Quads();
    const mid = FRAME_T + (L - FRAME_T) * 0.46, w = 9.0;
    // u runs right to left as seen from the square, so the texture is flipped to read the right way
    face(q, mid - w / 2, mid + w / 2, 3.0, 4.5, FRONT + 0.05, [1, 0, 0, 1]);
    g.add(q.mesh(std({ map: nameBoard(), roughness: 0.5 }), 'ccx-nameboard'));
  }
  // 6. blue steel grid frame at the north end, with the moon-gate screen and the roundel pilaster
  {
    const blue = new Quads();
    const fy = 13.2, o0 = FRONT - 1.0, o1 = FRONT, m = 0.55;
    // posts and rails: 3 bays across, 3 tiers above the ground-floor screen
    for (const t of [1.6, 1.6 + (FRAME_T - 1.6) / 3, 1.6 + (2 * (FRAME_T - 1.6)) / 3, FRAME_T]) box(blue, t - m / 2, t + m / 2, 0, fy, o0, o1);
    for (const y of [5.4, 8.0, 10.6, fy - m]) box(blue, 1.6, FRAME_T, y, y + m, o0, o1);
    // the pilaster with the five roundels
    box(blue, 0, 1.6, 0, fy + 1.2, 0.1, FRONT + 0.3);
    g.add(blue.mesh(std({ color: '#2a4f9c', roughness: 0.55, metalness: 0.2 }), 'ccx-blueframe'));
    const scr = new Quads();
    face(scr, 1.6 + m / 2, FRAME_T - m / 2, STEP_H, 5.4, FRONT - 0.5, [1, 0, 0, 1]);
    g.add(scr.mesh(std({ map: moonScreen(), transparent: true, alphaTest: 0.4, side: THREE.DoubleSide }), 'ccx-moonscreen'));
    const chars = ['牛', '车', '水', '大', '厦'];
    const q = new Quads();
    chars.forEach((_, i) => {
      const y1 = fy - 0.2 - i * 2.2;
      // canvas row i is the i-th character from the top (flipY: v runs bottom to top)
      face(q, 0.1, 1.5, y1 - 1.4, y1, FRONT + 0.32, [1, 1 - (i + 1) / chars.length, 0, 1 - i / chars.length]);
    });
    g.add(q.mesh(std({ map: roundels(chars), roughness: 0.5 }), 'ccx-roundels'));
  }
  // 7. broad steps up to the raised ground floor
  {
    const q = new Quads();
    const t0 = FRAME_T - 0.5, t1 = L - 3.4, n = 7;
    for (let i = 0; i < n; i++) {
      const y = (STEP_H * (i + 1)) / n, o = FRONT + STEP_D * (1 - i / n);
      box(q, t0, t1, 0, y, 0, o);
    }
    g.add(q.mesh(std({ color: '#b9b6ae', roughness: 0.9 }), 'ccx-steps'));
    const r: Ring = [[P(t0, 0, 0)[0], P(t0, 0, 0)[2]], [P(t1, 0, 0)[0], P(t1, 0, 0)[2]], [P(t1, 0, FRONT + STEP_D)[0], P(t1, 0, FRONT + STEP_D)[2]], [P(t0, 0, FRONT + STEP_D)[0], P(t0, 0, FRONT + STEP_D)[2]]];
    collide(r);
    // dark entrance hall behind the columns (the existing market bays read through it)
    const hall = new Quads();
    face(hall, FRAME_T + 0.5, L - 3.4, STEP_H, 5.6, 0.05);
    g.add(hall.mesh(std({ color: '#2b2622', roughness: 0.95 }), 'ccx-hall'));
  }
  // 8. the pink lamp mast left of the entrance
  {
    const t = FRAME_T + (L - FRAME_T) * 0.72;
    const p = P(t, 0, FRONT + STEP_D + 0.8);
    const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.2, 14, 12), std({ color: '#e08a8c', roughness: 0.6 }));
    mast.position.set(p[0], 7, p[2]);
    mast.updateMatrix();
    mast.matrixAutoUpdate = false;
    g.add(mast);
    collide([[p[0] - 0.3, p[2] - 0.3], [p[0] + 0.3, p[2] - 0.3], [p[0] + 0.3, p[2] + 0.3], [p[0] - 0.3, p[2] + 0.3]]);
  }
  for (const c of g.children) {
    c.castShadow = true;
    c.receiveShadow = true;
  }
  scene.add(g);
  return g;
}

import * as THREE from 'three';

// Singapore LTA traffic sign faces, drawn once into a canvas texture atlas.
// Colours, shapes and layouts follow the LTA Code of Practice sign families:
//  - regulatory: red ring on white (prohibitions), blue disc (mandatory), red disc (no entry),
//    red octagon (stop), red-bordered inverted triangle (give way), blue disc with red ring
//    (no waiting / no stopping);
//  - warning: red-bordered white triangle with a black symbol;
//  - informatory: blue squares and rectangles (one way, parking, pedestrian crossing);
//  - street names: white lettering on dark green plates;
//  - supplementary plates: black lettering on white.
// Each face carries its real size in metres; the atlas cell keeps that aspect.

export type FaceShape = 'circle' | 'octagon' | 'tri' | 'invtri' | 'rect';

export interface FaceSpec {
  key: string;
  /** metres */
  w: number;
  h: number;
  shape: FaceShape;
  /** supplementary plate: hangs under the main sign of its pole */
  plate?: boolean;
  /** the same face on both sides (street names, back-to-back crossing signs) */
  double?: boolean;
  /** street-name blade: the face seen from the other side (its rounded end mirrored), and the plate hangs
   * beside the pole rather than in front of it */
  twin?: FaceSpec;
  blade?: boolean;
  /** street-name blade: lengths (m) of the English plate and of the Chinese plate under it (0 if none) */
  bladeLens?: [number, number];
  draw: (g: CanvasRenderingContext2D, W: number, H: number) => void;
}

const RED = '#c8102e';
const BLUE = '#0b4ea2';
const WHITE = '#f6f7f4';
const BLACK = '#161616';
const GREEN = '#0b6a3e';
const NAME_GREEN = '#15533f';
const BROWN = '#6b3a1e';
const YELLOW = '#f2c200';
const FONT = '"Helvetica Neue", Arial, Helvetica, sans-serif';

type G = CanvasRenderingContext2D;

const disc = (g: G, cx: number, cy: number, r: number, fill: string) => {
  g.fillStyle = fill;
  g.beginPath();
  g.arc(cx, cy, r, 0, Math.PI * 2);
  g.fill();
};

/** arrow from (x0,y0) to (x1,y1), shaft width w, head length hl, head half-width hw */
function arrow(g: G, x0: number, y0: number, x1: number, y1: number, w: number, hl: number, hw: number, col: string) {
  const dx = x1 - x0, dy = y1 - y0;
  const L = Math.hypot(dx, dy) || 1;
  const ux = dx / L, uy = dy / L, nx = -uy, ny = ux;
  const bx = x1 - ux * hl, by = y1 - uy * hl;
  g.fillStyle = col;
  g.beginPath();
  g.moveTo(x0 + nx * w / 2, y0 + ny * w / 2);
  g.lineTo(bx + nx * w / 2, by + ny * w / 2);
  g.lineTo(bx + nx * hw, by + ny * hw);
  g.lineTo(x1, y1);
  g.lineTo(bx - nx * hw, by - ny * hw);
  g.lineTo(bx - nx * w / 2, by - ny * w / 2);
  g.lineTo(x0 - nx * w / 2, y0 - ny * w / 2);
  g.closePath();
  g.fill();
}

/** bent arrow: up from the bottom, then turning left (dir -1) or right (dir 1) */
function bentArrow(g: G, cx: number, cy: number, s: number, dir: number, col: string) {
  const w = s * 0.16;
  g.strokeStyle = col;
  g.lineWidth = w;
  g.lineCap = 'butt';
  g.beginPath();
  g.moveTo(cx - dir * s * 0.12, cy + s * 0.45);
  g.lineTo(cx - dir * s * 0.12, cy - s * 0.02);
  g.arcTo(cx - dir * s * 0.12, cy - s * 0.2, cx + dir * s * 0.08, cy - s * 0.2, s * 0.2);
  g.lineTo(cx + dir * s * 0.12, cy - s * 0.2);
  g.stroke();
  arrow(g, cx + dir * s * 0.08, cy - s * 0.2, cx + dir * s * 0.45, cy - s * 0.2, 0.01, s * 0.26, s * 0.2, col);
}

function walker(g: G, cx: number, cy: number, s: number, col: string, walking = true) {
  g.fillStyle = col;
  g.strokeStyle = col;
  g.lineCap = 'round';
  g.lineJoin = 'round';
  disc(g, cx + s * 0.04, cy - s * 0.38, s * 0.1, col);
  g.lineWidth = s * 0.13;
  g.beginPath();
  g.moveTo(cx + s * 0.02, cy - s * 0.24);
  g.lineTo(cx - s * 0.02, cy + s * 0.08);
  g.stroke();
  g.lineWidth = s * 0.09;
  g.beginPath();
  if (walking) {
    g.moveTo(cx - s * 0.02, cy + s * 0.06);
    g.lineTo(cx + s * 0.14, cy + s * 0.24);
    g.lineTo(cx + s * 0.16, cy + s * 0.46);
    g.moveTo(cx - s * 0.02, cy + s * 0.06);
    g.lineTo(cx - s * 0.14, cy + s * 0.27);
    g.lineTo(cx - s * 0.28, cy + s * 0.42);
    g.moveTo(cx + s * 0.02, cy - s * 0.18);
    g.lineTo(cx + s * 0.18, cy - s * 0.02);
    g.lineTo(cx + s * 0.26, cy + s * 0.08);
    g.moveTo(cx + s * 0.02, cy - s * 0.18);
    g.lineTo(cx - s * 0.14, cy - s * 0.02);
    g.lineTo(cx - s * 0.2, cy + s * 0.12);
  } else {
    g.moveTo(cx - s * 0.06, cy + s * 0.06);
    g.lineTo(cx - s * 0.08, cy + s * 0.46);
    g.moveTo(cx + s * 0.02, cy + s * 0.06);
    g.lineTo(cx + s * 0.04, cy + s * 0.46);
    g.moveTo(cx - s * 0.04, cy - s * 0.2);
    g.lineTo(cx - s * 0.12, cy + s * 0.1);
    g.moveTo(cx + s * 0.06, cy - s * 0.2);
    g.lineTo(cx + s * 0.12, cy + s * 0.1);
  }
  g.stroke();
}

function text(g: G, s: string, x: number, y: number, px: number, col: string, weight = 700, maxW?: number) {
  g.fillStyle = col;
  g.font = `${weight} ${px}px ${FONT}`;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  if (maxW) {
    const m = g.measureText(s).width;
    if (m > maxW) {
      g.save();
      g.translate(x, y);
      g.scale(maxW / m, 1);
      g.fillText(s, 0, 0);
      g.restore();
      return;
    }
  }
  g.fillText(s, x, y);
}

/** wraps words into at most `max` lines that fit width w at font px */
function wrap(g: G, s: string, w: number, px: number, max = 4): string[] {
  g.font = `700 ${px}px ${FONT}`;
  const words = s.split(/\s+/).filter(Boolean);
  const out: string[] = [];
  let cur = '';
  for (const wd of words) {
    const t = cur ? cur + ' ' + wd : wd;
    if (g.measureText(t).width > w && cur) {
      out.push(cur);
      cur = wd;
    } else cur = t;
  }
  if (cur) out.push(cur);
  if (out.length > max) {
    const head = out.slice(0, max - 1);
    head.push(out.slice(max - 1).join(' '));
    return head;
  }
  return out;
}

// ---- base shapes ---------------------------------------------------------------------------

const ringSign = (inner: string, body?: (g: G, c: number, r: number) => void, slash = false) => (g: G, W: number) => {
  const c = W / 2, r = W / 2 - 2;
  disc(g, c, c, r, RED);
  disc(g, c, c, r * 0.8, inner);
  body?.(g, c, r * 0.8);
  if (slash) {
    g.save();
    g.beginPath();
    g.arc(c, c, r * 0.8, 0, Math.PI * 2);
    g.clip();
    g.strokeStyle = RED;
    g.lineWidth = r * 0.17;
    g.beginPath();
    g.moveTo(c - r, c - r);
    g.lineTo(c + r, c + r);
    g.stroke();
    g.restore();
  }
};

const blueDisc = (body: (g: G, c: number, r: number) => void) => (g: G, W: number) => {
  const c = W / 2, r = W / 2 - 2;
  disc(g, c, c, r, WHITE);
  disc(g, c, c, r * 0.95, BLUE);
  body(g, c, r * 0.95);
};

const warnTri = (body: (g: G, cx: number, cy: number, s: number) => void) => (g: G, W: number, H: number) => {
  const pad = 3;
  const tri = (inset: number) => {
    g.beginPath();
    g.moveTo(W / 2, pad + inset * 1.15);
    g.lineTo(W - pad - inset, H - pad - inset * 0.6);
    g.lineTo(pad + inset, H - pad - inset * 0.6);
    g.closePath();
  };
  g.lineJoin = 'round';
  g.fillStyle = RED;
  tri(0);
  g.fill();
  g.fillStyle = WHITE;
  tri(W * 0.11);
  g.fill();
  body(g, W / 2, H * 0.63, W * 0.42);
};

const blueRect = (body: (g: G, W: number, H: number) => void, bg = BLUE) => (g: G, W: number, H: number) => {
  g.fillStyle = WHITE;
  g.beginPath();
  g.roundRect(1, 1, W - 2, H - 2, Math.min(W, H) * 0.06);
  g.fill();
  g.fillStyle = bg;
  const b = Math.min(W, H) * 0.035;
  g.beginPath();
  g.roundRect(1 + b, 1 + b, W - 2 - 2 * b, H - 2 - 2 * b, Math.min(W, H) * 0.045);
  g.fill();
  body(g, W, H);
};

const textPlate = (lines: string[], bg = WHITE, fg = BLACK, border = BLACK) => (g: G, W: number, H: number) => {
  g.fillStyle = bg;
  g.beginPath();
  g.roundRect(1, 1, W - 2, H - 2, H * 0.08);
  g.fill();
  g.strokeStyle = border;
  g.lineWidth = Math.max(3, H * 0.035);
  g.beginPath();
  g.roundRect(H * 0.06, H * 0.06, W - H * 0.12, H - H * 0.12, H * 0.06);
  g.stroke();
  const n = lines.length;
  const px = Math.min((H * 0.72) / n, H * 0.3);
  lines.forEach((l, i) => text(g, l, W / 2, H / 2 + (i - (n - 1) / 2) * px * 1.15, px, fg, 700, W * 0.86));
};

/** abstract lettering bars: for destination signs whose legends the data does not carry */
const legendBars = (g: G, x: number, y: number, w: number, h: number, rows: number, col: string) => {
  g.fillStyle = col;
  for (let i = 0; i < rows; i++) {
    const ww = w * (0.55 + ((i * 37) % 40) / 100);
    const yy = y + (i + 0.5) * (h / rows) - h / rows * 0.2;
    // word gaps
    let xx = x;
    let k = 0;
    while (xx < x + ww) {
      const wl = Math.min(x + ww - xx, w * (0.12 + ((i * 13 + k * 29) % 17) / 100));
      g.fillRect(xx, yy, wl, h / rows * 0.4);
      xx += wl + w * 0.035;
      k++;
    }
  }
};

// ---- the catalogue ---------------------------------------------------------------------------

const C = 0.6; // standard regulatory disc on Chinatown's streets (600 mm)

function circleFace(key: string, draw: (g: G, W: number, H: number) => void, d = C): FaceSpec {
  return { key, w: d, h: d, shape: 'circle', draw };
}

function triFace(key: string, body: (g: G, cx: number, cy: number, s: number) => void): FaceSpec {
  return { key, w: 0.75, h: 0.66, shape: 'tri', draw: warnTri(body) };
}

const noEntry = circleFace('noEntry', (g, W) => {
  const c = W / 2, r = W / 2 - 2;
  disc(g, c, c, r, WHITE);
  disc(g, c, c, r * 0.96, RED);
  g.fillStyle = WHITE;
  g.fillRect(c - r * 0.68, c - r * 0.16, r * 1.36, r * 0.32);
});

const noPedCrossing = circleFace('noPedCrossing', ringSign(WHITE, (g, c, r) => walker(g, c, c + r * 0.05, r * 1.25, BLACK), true));

const noTurn = (dir: number) =>
  circleFace(dir < 0 ? 'noLeftTurn' : 'noRightTurn', ringSign(WHITE, (g, c, r) => bentArrow(g, c, c + r * 0.05, r * 1.4, dir, BLACK), true));

const noWaitingBody = (cross: boolean, arrows: number[] = []) => (g: G, W: number) => {
  const c = W / 2, r = W / 2 - 2;
  disc(g, c, c, r, RED);
  disc(g, c, c, r * 0.8, BLUE);
  g.save();
  g.beginPath();
  g.arc(c, c, r * 0.8, 0, Math.PI * 2);
  g.clip();
  g.strokeStyle = RED;
  g.lineWidth = r * 0.17;
  g.beginPath();
  g.moveTo(c - r, c - r);
  g.lineTo(c + r, c + r);
  if (cross) {
    g.moveTo(c + r, c - r);
    g.lineTo(c - r, c + r);
  }
  g.stroke();
  for (const d of arrows) arrow(g, c, c + r * 0.45, c + d * r * 0.62, c + r * 0.45, r * 0.07, r * 0.2, r * 0.12, WHITE);
  g.restore();
};

const speedLimit = (n: string) =>
  circleFace('speed' + n, ringSign(WHITE, (g, c, r) => text(g, n, c, c + r * 0.04, r * 0.95, BLACK, 700)), 0.75);

const heightLimit = circleFace('height45', ringSign(WHITE, (g, c, r) => {
  text(g, '4.5m', c, c, r * 0.6, BLACK);
  g.fillStyle = BLACK;
  for (const s of [-1, 1]) {
    g.beginPath();
    g.moveTo(c - r * 0.18, c + s * r * 0.78);
    g.lineTo(c + r * 0.18, c + s * r * 0.78);
    g.lineTo(c, c + s * r * 0.5);
    g.closePath();
    g.fill();
  }
}));

const weightLimit = circleFace('weight', ringSign(WHITE, (g, c, r) => text(g, '10t', c, c, r * 0.8, BLACK)));

const lorrySilhouette = (bus: boolean) => (g: G, c: number, r: number) => {
  g.fillStyle = BLACK;
  if (bus) {
    g.beginPath();
    g.roundRect(c - r * 0.6, c - r * 0.3, r * 1.2, r * 0.5, r * 0.08);
    g.fill();
    g.fillStyle = WHITE;
    for (let i = 0; i < 4; i++) g.fillRect(c - r * 0.5 + i * r * 0.27, c - r * 0.22, r * 0.18, r * 0.16);
  } else {
    g.fillRect(c - r * 0.6, c - r * 0.35, r * 0.8, r * 0.5);
    g.fillRect(c + r * 0.24, c - r * 0.15, r * 0.36, r * 0.3);
  }
  g.fillStyle = BLACK;
  disc(g, c - r * 0.35, c + r * 0.25, r * 0.12, BLACK);
  disc(g, c + r * 0.35, c + r * 0.25, r * 0.12, BLACK);
};

const mandatory = (key: string, body: (g: G, c: number, r: number) => void) => circleFace(key, blueDisc(body));

const keepArrow = (dir: number) => (g: G, c: number, r: number) =>
  arrow(g, c - dir * r * 0.45, c - r * 0.45, c + dir * r * 0.42, c + r * 0.42, r * 0.24, r * 0.5, r * 0.36, WHITE);

const stop: FaceSpec = {
  key: 'stop',
  w: 0.75,
  h: 0.75,
  shape: 'octagon',
  draw: (g, W) => {
    const oct = (r: number) => {
      g.beginPath();
      for (let i = 0; i < 8; i++) {
        const a = Math.PI / 8 + (i * Math.PI) / 4;
        g.lineTo(W / 2 + Math.cos(a) * r, W / 2 + Math.sin(a) * r);
      }
      g.closePath();
    };
    g.fillStyle = WHITE;
    oct(W / 2 - 1);
    g.fill();
    g.fillStyle = RED;
    oct(W / 2 - 1 - W * 0.035);
    g.fill();
    text(g, 'STOP', W / 2, W / 2 + W * 0.01, W * 0.29, WHITE, 700, W * 0.74);
  },
};

const giveWay: FaceSpec = {
  key: 'giveWay',
  w: 0.75,
  h: 0.66,
  shape: 'invtri',
  draw: (g, W, H) => {
    const tri = (i: number) => {
      g.beginPath();
      g.moveTo(3 + i, 3 + i * 0.6);
      g.lineTo(W - 3 - i, 3 + i * 0.6);
      g.lineTo(W / 2, H - 3 - i * 1.15);
      g.closePath();
    };
    g.lineJoin = 'round';
    g.fillStyle = RED;
    tri(0);
    g.fill();
    g.fillStyle = WHITE;
    tri(W * 0.11);
    g.fill();
  },
};

const sq = (key: string, body: (g: G, W: number, H: number) => void, w = 0.6, h = 0.6, double = false, bg = BLUE): FaceSpec => ({
  key,
  w,
  h,
  shape: 'rect',
  double,
  draw: blueRect(body, bg),
});

const oneWay = (dir: number) =>
  sq(dir < 0 ? 'oneWayL' : 'oneWayR', (g, W, H) => arrow(g, W / 2 - dir * W * 0.36, H / 2, W / 2 + dir * W * 0.38, H / 2, H * 0.17, W * 0.3, H * 0.3, WHITE), 0.6, 0.6);

const parkingP = (key: string, sub?: string) =>
  sq(key, (g, W, H) => {
    text(g, 'P', W / 2, sub ? H * 0.42 : H / 2 + H * 0.02, H * (sub ? 0.62 : 0.78), WHITE);
    if (sub) text(g, sub, W / 2, H * 0.82, H * 0.13, WHITE, 700, W * 0.8);
  });

const pedCrossing = (double: boolean) =>
  sq(double ? 'pedCrossing2' : 'pedCrossing', (g, W, H) => {
    g.fillStyle = WHITE;
    g.beginPath();
    g.moveTo(W / 2, H * 0.12);
    g.lineTo(W * 0.9, H * 0.86);
    g.lineTo(W * 0.1, H * 0.86);
    g.closePath();
    g.fill();
    g.fillStyle = BLACK;
    for (let i = 0; i < 4; i++) g.fillRect(W * (0.26 + i * 0.13), H * 0.79, W * 0.08, H * 0.04);
    walker(g, W / 2, H * 0.56, H * 0.38, BLACK);
  }, 0.6, 0.6, double);

const uTurn = sq('uTurn', (g, W, H) => {
  g.strokeStyle = WHITE;
  g.lineWidth = W * 0.1;
  g.beginPath();
  g.moveTo(W * 0.62, H * 0.82);
  g.lineTo(W * 0.62, H * 0.42);
  g.arc(W * 0.47, H * 0.42, W * 0.15, 0, Math.PI, true);
  g.lineTo(W * 0.32, H * 0.6);
  g.stroke();
  g.fillStyle = WHITE;
  g.beginPath();
  g.moveTo(W * 0.32, H * 0.84);
  g.lineTo(W * 0.18, H * 0.58);
  g.lineTo(W * 0.46, H * 0.58);
  g.closePath();
  g.fill();
});

const noThroughRoad = sq('noThrough', (g, W, H) => {
  g.fillStyle = WHITE;
  g.fillRect(W * 0.41, H * 0.3, W * 0.18, H * 0.58);
  g.fillStyle = RED;
  g.fillRect(W * 0.2, H * 0.16, W * 0.6, H * 0.16);
});

const wheelchair = sq('wheelchair', (g, W, H) => {
  g.strokeStyle = WHITE;
  g.fillStyle = WHITE;
  g.lineWidth = W * 0.06;
  disc(g, W * 0.45, H * 0.22, W * 0.07, WHITE);
  g.beginPath();
  g.moveTo(W * 0.45, H * 0.32);
  g.lineTo(W * 0.45, H * 0.55);
  g.lineTo(W * 0.66, H * 0.55);
  g.lineTo(W * 0.72, H * 0.76);
  g.stroke();
  g.beginPath();
  g.arc(W * 0.42, H * 0.64, W * 0.18, -0.6, Math.PI * 1.25);
  g.stroke();
});

const busLane = (time: boolean) =>
  sq(time ? 'busLaneT' : 'busLane', (g, W, H) => {
    text(g, 'BUS', W / 2, H * 0.28, H * 0.22, WHITE);
    text(g, 'LANE', W / 2, H * 0.5, H * 0.17, WHITE);
    if (time) {
      text(g, '7.30-9.30am', W / 2, H * 0.7, H * 0.1, WHITE, 700, W * 0.8);
      text(g, '5.00-8.00pm', W / 2, H * 0.83, H * 0.1, WHITE, 700, W * 0.8);
    }
  }, 0.6, time ? 0.75 : 0.6);

const taxi = (key: string, sub: string) =>
  sq(key, (g, W, H) => {
    text(g, 'TAXI', W / 2, H * 0.42, H * 0.28, WHITE, 700, W * 0.84);
    text(g, sub, W / 2, H * 0.75, H * 0.13, WHITE, 700, W * 0.84);
  }, 0.6, 0.5);

const chevron: FaceSpec = {
  key: 'chevron',
  w: 0.6,
  h: 0.75,
  shape: 'rect',
  draw: (g, W, H) => {
    g.fillStyle = YELLOW;
    g.fillRect(1, 1, W - 2, H - 2);
    g.fillStyle = BLACK;
    for (const ox of [-0.2, 0.12]) {
      g.beginPath();
      g.moveTo(W * (0.22 + ox), H * 0.18);
      g.lineTo(W * (0.52 + ox), H * 0.5);
      g.lineTo(W * (0.22 + ox), H * 0.82);
      g.lineTo(W * (0.36 + ox), H * 0.82);
      g.lineTo(W * (0.66 + ox), H * 0.5);
      g.lineTo(W * (0.36 + ox), H * 0.18);
      g.closePath();
      g.fill();
    }
  },
};

const objectMarker = (dir: number): FaceSpec => ({
  key: dir < 0 ? 'objL' : 'objR',
  w: 0.3,
  h: 0.9,
  shape: 'rect',
  draw: (g, W, H) => {
    g.fillStyle = YELLOW;
    g.fillRect(1, 1, W - 2, H - 2);
    g.save();
    g.beginPath();
    g.rect(1, 1, W - 2, H - 2);
    g.clip();
    g.strokeStyle = BLACK;
    g.lineWidth = W * 0.22;
    for (let y = -W; y < H + W; y += W * 0.62) {
      g.beginPath();
      g.moveTo(0, y);
      g.lineTo(W, y + dir * W);
      g.stroke();
    }
    g.restore();
  },
});

const arrowPlate = (double: boolean): FaceSpec => ({
  key: double ? 'arrow2' : 'arrow1',
  w: 0.6,
  h: 0.2,
  shape: 'rect',
  plate: true,
  draw: (g, W, H) => {
    textPlate([])(g, W, H);
    if (double) {
      arrow(g, W / 2, H / 2, W * 0.1, H / 2, H * 0.16, H * 0.36, H * 0.26, BLACK);
      arrow(g, W / 2, H / 2, W * 0.9, H / 2, H * 0.16, H * 0.36, H * 0.26, BLACK);
    } else arrow(g, W * 0.82, H / 2, W * 0.14, H / 2, H * 0.16, H * 0.36, H * 0.26, BLACK);
  },
});

const destination = (key: string, bg: string, dir: number, rows: number, w = 1.2, h = 0.45, pict?: string): FaceSpec => ({
  key,
  w,
  h,
  shape: 'rect',
  draw: (g, W, H) => {
    blueRect(() => {}, bg)(g, W, H);
    const aw = H * 0.62;
    const ax = dir < 0 ? H * 0.12 : W - H * 0.12 - aw;
    if (dir) arrow(g, ax + (dir < 0 ? aw : 0), H / 2, ax + (dir < 0 ? 0 : aw), H / 2, H * 0.13, H * 0.3, H * 0.24, WHITE);
    let x0 = dir < 0 ? ax + aw + H * 0.12 : H * 0.14;
    const x1 = dir > 0 ? ax - H * 0.12 : W - H * 0.14;
    if (pict) {
      g.fillStyle = WHITE;
      g.fillRect(x0, H * 0.2, H * 0.6, H * 0.6);
      text(g, pict, x0 + H * 0.3, H * 0.5, H * 0.46, bg);
      x0 += H * 0.75;
    }
    legendBars(g, x0, H * 0.18, x1 - x0, H * 0.66, rows, WHITE);
  },
});

/** street name plate: white lettering and border on dark green */
/**
 * Street name blade (owner's reference photo of the Upp Cross St sign; Commons, Smith Street sign 2018-10-05):
 * a green plate with white lettering and a thin white border that follows its outline. The end at the pole is
 * square, the free end (the way the sign points) is fully rounded. With a Chinese name, a separate, shorter green
 * plate of the same shape hangs directly beneath, anchored at the pole end. `free` is the side of the texture
 * the rounded end is on; a blade is drawn once per side so each face reads correctly.
 */
export function streetNameFace(name: string, cn: string | null, double: boolean, free: 'R' | 'L' = 'R'): FaceSpec {
  const EN = 0.22, GAP = 0.05, CN = 0.2;
  const h = cn ? EN + GAP + CN : EN;
  // plate lengths follow the lettering (never squeezed): text width + a margin at the square end + the round end
  const mc = document.createElement('canvas').getContext('2d')!;
  mc.font = `400 15.5px ${FONT}`;
  const enW = mc.measureText(name).width / 100;
  mc.font = `400 14px "PingFang SC", "Noto Sans SC", "Heiti SC", sans-serif`;
  const cnTW = cn ? mc.measureText(cn).width / 100 : 0;
  const w = Math.min(2.2, Math.max(0.7, enW + 0.1 + EN * 0.75));
  const cnW = cn ? Math.min(w, Math.max(0.6, cnTW + 0.1 + CN * 0.75)) : 0;
  /** blade outline: square at the pole end, a semicircle at the free end */
  const outline = (g: CanvasRenderingContext2D, x0: number, y0: number, pw: number, ph: number, W: number, inset: number) => {
    const r = ph / 2 - inset;
    const top = y0 + inset, bot = y0 + ph - inset, cy = y0 + ph / 2;
    g.beginPath();
    if (free === 'R') {
      const xs = x0 + inset, xe = x0 + pw - ph / 2;
      g.moveTo(xs, top); g.lineTo(xe, top); g.arc(xe, cy, r, -Math.PI / 2, Math.PI / 2); g.lineTo(xs, bot); g.closePath();
    } else {
      const xs = W - x0 - inset, xe = W - x0 - pw + ph / 2;
      g.moveTo(xs, top); g.lineTo(xe, top); g.arc(xe, cy, r, -Math.PI / 2, Math.PI / 2, true); g.lineTo(xs, bot); g.closePath();
    }
  };
  const plate = (g: CanvasRenderingContext2D, y0: number, pw: number, ph: number, W: number, ppm: number) => {
    const P = pw * ppm, H = ph * ppm;
    // name plates are a darker blue-green than the regulatory signs (owner's Upp Cross St photo)
    g.fillStyle = NAME_GREEN;
    outline(g, 0, y0, P, H, W, 1);
    g.fill();
    // thin white border following the outline, set in from the edge
    g.strokeStyle = WHITE;
    g.lineWidth = Math.max(2, ppm * 0.01);
    outline(g, 0, y0, P, H, W, ppm * 0.018);
    g.stroke();
    // faint weathering: a little dust low down and a lighter sun-faded top
    const gr = g.createLinearGradient(0, y0, 0, y0 + H);
    gr.addColorStop(0, 'rgba(255,255,255,0.05)');
    gr.addColorStop(1, 'rgba(60,50,30,0.08)');
    g.fillStyle = gr;
    outline(g, 0, y0, P, H, W, 1);
    g.fill();
  };
  const face = (side: 'R' | 'L'): FaceSpec => ({
    key: 'name:' + name + (cn ? '|' + cn : '') + (double ? '|2' : '') + '|' + side,
    w,
    h,
    shape: 'rect',
    double,
    blade: true,
    bladeLens: [w, cn ? cnW : 0],
    draw: (g, W, H) => {
      const ppm = H / h;
      g.clearRect(0, 0, W, H);
      const keep = free;
      free = side;
      plate(g, 0, w, EN, W, ppm);
      // text centred on the straight part of the plate (the round end is margin)
      const tx = side === 'R' ? (w - EN / 2) * ppm / 2 + ppm * 0.02 : W - (w - EN / 2) * ppm / 2 - ppm * 0.02;
      text(g, name, tx, (EN / 2) * ppm + ppm * 0.005, ppm * 0.155, WHITE, 400, (w - EN * 0.6) * ppm);
      if (cn) {
        const y0 = (EN + GAP) * ppm;
        plate(g, y0, cnW, CN, W, ppm);
        g.fillStyle = WHITE;
        g.font = `400 ${ppm * 0.14}px "PingFang SC", "Noto Sans SC", "Heiti SC", sans-serif`;
        g.textAlign = 'center';
        g.textBaseline = 'middle';
        const cx = side === 'R' ? (cnW - CN / 2) * ppm / 2 + ppm * 0.02 : W - (cnW - CN / 2) * ppm / 2 - ppm * 0.02;
        g.fillText(cn, cx, y0 + (CN / 2) * ppm);
      }
      free = keep;
    },
  });
  const R = face('R'), L = face('L');
  R.twin = L;
  void free;
  return R;
}

function genericPlate(key: string, lines: string[], w: number, blue: boolean, plate: boolean): FaceSpec {
  const h = Math.min(0.75, 0.14 + lines.length * 0.12);
  return {
    key,
    w,
    h,
    shape: 'rect',
    plate,
    draw: blue ? blueRect((g, W, H) => {
      const n = lines.length;
      const px = Math.min((H * 0.7) / n, H * 0.3);
      lines.forEach((l, i) => text(g, l, W / 2, H / 2 + (i - (n - 1) / 2) * px * 1.15, px, WHITE, 700, W * 0.86));
    }) : textPlate(lines),
  };
}

/** plain-language wording of the LTA supplementary / text signs */
const PLATE_TEXT: Record<number, string[]> = {
  4004: ['EXCEPT', 'AUTHORISED VEHICLES'],
  4029: ['EXCEPT COACHES'],
  4010: ['EXCEPT', 'LOADING/UNLOADING'],
  4007: ['VEHICLES NOT EXCEEDING', '2500 KG UNLADEN WEIGHT'],
  4030: ['7.30 AM - 7.00 PM', 'MON - SAT'],
  4151: ['FINE UP TO $500', '& 3 DEMERIT POINTS'],
  4154: ['DROP-OFF', 'POINT'],
  4110: ['MRT STATION', '225 m AHEAD'],
  4127: ['MRT STATION', '300 m AHEAD'],
  4131: ['MRT STATION', '350 m AHEAD'],
  4132: ['MRT STATION', '400 m AHEAD'],
  4065: ['PUBLIC', 'CAR PARK'],
  3041: ['TO STAY WITHIN', 'RESTRICTED ZONE'],
  3183: ['END OF', 'RESTRICTED ZONE'],
  3184: ['END OF', 'RESTRICTED ZONE'],
  3190: ['TOW-AWAY', 'ZONE'],
  3055: ['WHEEL CLAMP', 'ZONE'],
  3024: ['RED LIGHT', 'CAMERA'],
  3484: ['PARKING', 'ENFORCEMENT CAMERA'],
  3303: ['SWITCH ON', 'HEADLIGHTS'],
  3302: ['REVERSE', 'TRAFFIC'],
  3129: ['NO', 'U-TURN'],
  3029: ['U-TURNING VEHICLES', 'KEEP RIGHT'],
  3157: ['GIVE WAY TO', 'BUSES EXITING'],
  3158: ['GIVE WAY TO', 'BUSES EXITING'],
  3355: ['WATCH OUT', 'FOR VEHICLES'],
  3056: ['WAITING LANE', 'AHEAD'],
  3073: ['CHANGE IN TRAFFIC', 'LIGHT TIMING'],
  3067: ['SCRAMBLE', 'CROSSING'],
};

const cache = new Map<string, FaceSpec>();
const once = (f: FaceSpec) => {
  if (!cache.has(f.key)) cache.set(f.key, f);
  return cache.get(f.key)!;
};

/**
 * Maps an LTA TrafficSign description ("No Entry [1003]") onto a face. Street names are
 * handled by the caller (they need the road). Unknown types get a text plate with the
 * sign's own wording (blue for informatory 3xxx signs, white for 4xxx plates).
 */
export function faceForSign(desc: string): FaceSpec | null {
  const m = /\[(\d+)\]/.exec(desc);
  const code = m ? +m[1] : 0;
  switch (code) {
    case 1003: return once(noEntry);
    case 3124: return once(noEntry);
    case 1014: return once(noPedCrossing);
    case 1001: return once(noTurn(1));
    case 1002: return once(noTurn(-1));
    case 1008: return once(circleFace('noWaiting', noWaitingBody(false)));
    case 1023: return once(circleFace('noWaiting', noWaitingBody(false)));
    case 1059: return once(circleFace('noWaiting', noWaitingBody(false)));
    case 1074: return once(circleFace('noWaitingL', noWaitingBody(false, [-1])));
    case 1072: return once(circleFace('noWaitingR', noWaitingBody(false, [1])));
    case 1073: return once(circleFace('noWaitingLR', noWaitingBody(false, [-1, 1])));
    case 1009: return once(circleFace('noStopping', noWaitingBody(true)));
    case 1004: return once(speedLimit('50'));
    case 1029: return once(speedLimit('40'));
    case 1017: return once(speedLimit('60'));
    case 1007: return once(heightLimit);
    case 1006: return once(weightLimit);
    case 1011: return once(circleFace('noLorry', ringSign(WHITE, lorrySilhouette(false), true)));
    case 1036: return once(circleFace('noLorry', ringSign(WHITE, lorrySilhouette(false), true)));
    case 1046: return once(circleFace('noBus', ringSign(WHITE, lorrySilhouette(true), true)));
    case 5001: return once(stop);
    case 5002: return once(giveWay);
    case 5005: return once(mandatory('turnL', (g, c, r) => bentArrow(g, c, c + r * 0.05, r * 1.4, -1, WHITE)));
    case 5006: return once(mandatory('turnR', (g, c, r) => bentArrow(g, c, c + r * 0.05, r * 1.4, 1, WHITE)));
    case 5007: return once(mandatory('keepL', keepArrow(-1)));
    case 5008: return once(mandatory('keepR', keepArrow(1)));
    case 5011: return once(mandatory('passEither', (g, c, r) => {
      arrow(g, c - r * 0.08, c - r * 0.3, c - r * 0.5, c + r * 0.45, r * 0.16, r * 0.36, r * 0.26, WHITE);
      arrow(g, c + r * 0.08, c - r * 0.3, c + r * 0.5, c + r * 0.45, r * 0.16, r * 0.36, r * 0.26, WHITE);
    }));
    case 2043: return once(triFace('slow', (g, cx, cy, s) => text(g, 'SLOW', cx, cy, s * 0.36, BLACK)));
    case 2025: return once(triFace('pedAhead', (g, cx, cy, s) => walker(g, cx, cy, s * 0.95, BLACK)));
    case 2053: return once(triFace('zebraAhead', (g, cx, cy, s) => {
      walker(g, cx, cy - s * 0.08, s * 0.8, BLACK);
      g.fillStyle = BLACK;
      g.beginPath();
      g.ellipse(cx, cy + s * 0.4, s * 0.55, s * 0.12, 0, Math.PI, 0);
      g.fill();
    }));
    case 2036: return once(triFace('hump', (g, cx, cy, s) => {
      g.fillStyle = BLACK;
      g.beginPath();
      g.ellipse(cx, cy + s * 0.25, s * 0.5, s * 0.32, 0, Math.PI, 0);
      g.fill();
      g.fillRect(cx - s * 0.75, cy + s * 0.25, s * 1.5, s * 0.08);
    }));
    case 2001:
    case 2002: return once(triFace('twoWay', (g, cx, cy, s) => {
      arrow(g, cx - s * 0.18, cy + s * 0.4, cx - s * 0.18, cy - s * 0.38, s * 0.12, s * 0.24, s * 0.17, BLACK);
      arrow(g, cx + s * 0.18, cy - s * 0.38, cx + s * 0.18, cy + s * 0.4, s * 0.12, s * 0.24, s * 0.17, BLACK);
    }));
    case 2023: return once(triFace('roundabout', (g, cx, cy, s) => {
      g.strokeStyle = BLACK;
      g.lineWidth = s * 0.1;
      for (let i = 0; i < 3; i++) {
        const a0 = (i * Math.PI * 2) / 3;
        g.beginPath();
        g.arc(cx, cy, s * 0.32, a0, a0 + 1.5);
        g.stroke();
        const a1 = a0 + 1.5;
        arrow(g, cx + Math.cos(a1 - 0.2) * s * 0.32, cy + Math.sin(a1 - 0.2) * s * 0.32, cx + Math.cos(a1 + 0.25) * s * 0.32, cy + Math.sin(a1 + 0.25) * s * 0.32, 0.01, s * 0.2, s * 0.14, BLACK);
      }
    }));
    case 2048: return once(triFace('merge', (g, cx, cy, s) => {
      g.strokeStyle = BLACK;
      g.lineWidth = s * 0.12;
      g.beginPath();
      g.moveTo(cx, cy + s * 0.45);
      g.lineTo(cx, cy - s * 0.4);
      g.moveTo(cx + s * 0.4, cy + s * 0.45);
      g.quadraticCurveTo(cx + s * 0.4, cy, cx, cy - s * 0.15);
      g.stroke();
    }));
    case 2042: return once(triFace('elderly', (g, cx, cy, s) => {
      walker(g, cx - s * 0.18, cy, s * 0.8, BLACK, false);
      walker(g, cx + s * 0.2, cy + s * 0.03, s * 0.75, BLACK, false);
    }));
    case 2031: return once(triFace('heightAhead', (g, cx, cy, s) => text(g, '4.5m', cx, cy + s * 0.05, s * 0.34, BLACK)));
    case 3006: return once(oneWay(-1));
    case 3080: return once(oneWay(1));
    case 3012: return once(parkingP('parking'));
    case 3423: return once(parkingP('parkingMc', 'MOTORCYCLES'));
    case 3005: return once(pedCrossing(false));
    case 3439: return once(pedCrossing(true));
    case 3008: return once(uTurn);
    case 3002: return once(noThroughRoad);
    case 3214: return once(wheelchair);
    case 3001:
    case 3233: return once(busLane(false));
    case 3301: return once(busLane(true));
    case 3010:
    case 4077: return once(taxi('taxiStand', 'STAND'));
    case 3392: return once(taxi('taxi2', '2 TAXIS ONLY'));
    case 4078: return once(taxi('taxiOnly', 'ONLY'));
    case 3009: return once(taxi('taxiStop', 'STOP'));
    case 3022: return once(taxi('taxiDrop', 'DROP-OFF'));
    case 3350: return once(taxi('taxiQueue', 'QUEUE HERE'));
    case 3113: return once(chevron);
    case 3115: return once(objectMarker(-1));
    case 3116: return once(objectMarker(1));
    case 4006: return once(arrowPlate(false));
    case 4028: return once(arrowPlate(true));
    case 3159: case 3163: return once(destination('poiR', BROWN, 1, 2));
    case 3180: case 3178: return once(destination('placeL', BROWN, -1, 2));
    case 3109: return once(destination('placeR', BROWN, 1, 2));
    case 3201: return once(destination('ccL', BROWN, -1, 2));
    case 3031: return once(destination('ccR', BROWN, 1, 2));
    case 3273: return once(destination('mrtL', BLUE, -1, 1, 1.1, 0.4, 'M'));
    case 3179: case 3225: case 3378: case 3318: return once(destination('roadR', GREEN, 1, 2));
    case 3035: return once(destination('ads', GREEN, 0, 3, 1.4, 0.9));
    case 3021: return once(destination('underL', GREEN, -1, 1, 1.1, 0.4));
    case 3078: return once(destination('underR', GREEN, 1, 1, 1.1, 0.4));
    case 3144: return once(destination('cpL', BLUE, -1, 1, 1.0, 0.4, 'P'));
    case 3228: return once(destination('cpR', BLUE, 1, 1, 1.0, 0.4, 'P'));
  }
  const lines = PLATE_TEXT[code];
  const words = desc.replace(/\[.*?\]/g, '').replace(/\(.*?\)/g, '').replace(/\s+/g, ' ').trim().toUpperCase();
  if (!words) return null;
  const plate = code >= 4000 && code < 5000;
  const key = 'txt:' + (lines ? lines.join('/') : words) + (plate ? 'p' : 'b');
  if (cache.has(key)) return cache.get(key)!;
  const meas = document.createElement('canvas').getContext('2d')!;
  const L = lines ?? wrap(meas, words, 600 * 0.86, 600 * 0.11, 3);
  return once(genericPlate(key, L, plate ? 0.6 : 0.6, !plate, plate));
}

// ---- atlas ----------------------------------------------------------------------------------

export interface AtlasCell {
  /** uv offset and size (flipY: v measured from the bottom) */
  u: number;
  v: number;
  du: number;
  dv: number;
}

/**
 * Packs the faces into one canvas (shelf packing, ~330 px per metre, 6 px gutters so mipmaps
 * don't bleed). Returns the texture and each face's cell.
 */
export function buildSignAtlas(faces: FaceSpec[]): { tex: THREE.CanvasTexture; cells: Map<string, AtlasCell>; full: number } {
  const S = 2048;
  const GUT = 6;
  let ppm = 330;
  const fit = (scale: number) => {
    let x = GUT, y = GUT, row = 0;
    const pos: [number, number, number, number][] = [];
    const sorted = [...faces].sort((a, b) => b.h - a.h);
    for (const f of sorted) {
      const w = Math.ceil(f.w * scale), h = Math.ceil(f.h * scale);
      if (x + w + GUT > S) {
        x = GUT;
        y += row + GUT;
        row = 0;
      }
      if (y + h + GUT > S) return null;
      pos.push([x, y, w, h]);
      x += w + GUT;
      row = Math.max(row, h);
    }
    return { sorted, pos };
  };
  let packed = fit(ppm);
  while (!packed && ppm > 80) {
    ppm *= 0.85;
    packed = fit(ppm);
  }
  const c = document.createElement('canvas');
  c.width = c.height = S;
  const g = c.getContext('2d')!;
  const cells = new Map<string, AtlasCell>();
  if (packed) {
    packed.sorted.forEach((f, i) => {
      const [x, y, w, h] = packed!.pos[i];
      g.save();
      g.translate(x, y);
      g.beginPath();
      g.rect(0, 0, w, h);
      g.clip();
      f.draw(g, w, h);
      g.restore();
      // flipY texture: v=1 at the canvas top
      cells.set(f.key, { u: x / S, v: 1 - (y + h) / S, du: w / S, dv: h / S });
    });
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  return { tex, cells, full: ppm };
}

/** Chinese names on the bilingual (ethnic) street name plates of the conservation area */
export const STREET_CN: Record<string, string> = {
  'South Bridge Road': '桥南路',
  'New Bridge Road': '新桥路',
  'Eu Tong Sen Street': '余东旋街',
  'Upper Cross Street': '克罗士街',
  'Cross Street': '克罗士街',
  'Maxwell Road': '麦士威路',
  'Neil Road': '尼路',
  'Tanjong Pagar Road': '丹戎巴葛路',
  'Keong Saik Road': '恭锡路',
  'Smith Street': '史密斯街',
  'Temple Street': '登婆街',
  'Pagoda Street': '宝塔街',
  'Mosque Street': '摩士街',
  'Trengganu Street': '丁加奴街',
  'Sago Street': '硕莪街',
  'Sago Lane': '硕莪巷',
  'Club Street': '客纳街',
  'Ann Siang Road': '安祥路',
  'Ann Siang Hill': '安祥山',
  'Amoy Street': '厦门街',
  'Telok Ayer Street': '直落亚逸街',
  'Duxton Road': '达士敦路',
};

/** Singapore plates abbreviate the road type: "Smith St", "Neil Rd" */
export function plateName(n: string): string {
  // LTA name-plate abbreviations (Upp: owner's photo of the Upp Cross St sign; St / Rd: Commons sign photos)
  return n
    .replace(/^Upper /, 'Upp ')
    .replace(/^Lorong /, 'Lor ')
    .replace(/\bRoad$/, 'Rd')
    .replace(/\bStreet$/, 'St')
    .replace(/\bCrescent$/, 'Cres')
    .replace(/\bAvenue$/, 'Ave')
    .replace(/\bTerrace$/, 'Ter');
}

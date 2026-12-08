import * as THREE from 'three';
import { FACADE_NIGHT } from './facadeKit';
import { EdgeFrame, Quads, heightToNormal, makeCanvas, rng, streaks, tex, weatherCanvas } from './procTex';

// People's Park Complex (珍珠坊, 1973), as it looks after its red-and-white repaint. Built to the
// owner's reference photos of 2026-12-08 (scratchpad accuracy/owner_refs, look-only) and dated
// Commons photos; nothing here is traced from them, every element is drawn from measurements:
//  - slab: red floor bands, dark window bands with air-con units, thin white dividers (NE face)
//    and deep white fins with red tops (SW face); 23 flat floors over a white pilotis storey
//  - the pearl-in-shell logo painted white on the spandrels across the NE face
//  - the white crown band with seven big four-pane round windows and clusters of small round
//    holes; a red-roofed plant room with red tanks on top
//  - the SE end: red panels with the logo and 珍 珠 坊 stacked vertically
//  - the podium: red tile with a white stripe and white cloud motifs, a blue travel-agency band and
//    a rainbow 我 ♥ 新加坡 SINGAPORE billboard on Eu Tong Sen St (the agency name is invented)
//  - lit flats at night.
// Slab outline from OSM way 326926558 (via civicLandmarks.ts): centre line A -> B, 13.7 m deep.

type Ring = [number, number][];
type V2 = [number, number];

const RED = '#c92b27';
const RED_SHADE = '#a82420';
const WHITE = '#ece9e2';
const FH = 2.8; // floor to floor
const FLOORS = 23; // flat floors on the slab
const TILE_W = 48; // facade tile: 48 m x 12 floors
const TILE_F = 12;

interface AcUnit { x: number; f: number; w: number; h: number }

/** The slab facade tile: colour, normal, roughness, night emissive, and the air-con units in it. */
function slabTile() {
  const W = 2048, H = 1024;
  const pxm = W / TILE_W, pxf = H / TILE_F;
  const { c, g } = makeCanvas(W, H);
  const { c: hc, g: hg } = makeCanvas(W / 2, H / 2);
  const { c: ec, g: eg } = makeCanvas(W / 2, H / 2);
  const { c: rc, g: rg } = makeCanvas(W / 2, H / 2);
  const r = rng(23);
  g.fillStyle = RED;
  g.fillRect(0, 0, W, H);
  hg.fillStyle = '#ffffff';
  hg.fillRect(0, 0, W / 2, H / 2);
  eg.fillStyle = '#000000';
  eg.fillRect(0, 0, W / 2, H / 2);
  rg.fillStyle = '#9a9a9a'; // paint ~0.6
  rg.fillRect(0, 0, W / 2, H / 2);
  const ac: AcUnit[] = [];
  // window band: 0.95 .. 2.25 m above each floor
  const wb0 = 0.95, wb1 = 2.25;
  for (let f = 0; f < TILE_F; f++) {
    const yTop = H - (f + 1) * pxf; // canvas y of the floor's top
    const y0 = H - f * pxf - wb1 * (pxf / FH), y1 = H - f * pxf - wb0 * (pxf / FH);
    // flats are 4.0-5.6 m wide; each has 3-4 window panes
    let x = 0;
    while (x < TILE_W - 0.5) {
      const fw = Math.min(TILE_W - x, 4 + r() * 1.6);
      const panes = fw > 4.8 ? 4 : 3;
      const pw = fw / panes;
      const kind = r();
      for (let p = 0; p < panes; p++) {
        const px0 = (x + p * pw) * pxm, px1 = (x + (p + 1) * pw) * pxm;
        // glass: dark with a sky gradient
        const gr = g.createLinearGradient(0, y0, 0, y1);
        const sky = 0.6 + r() * 0.4;
        gr.addColorStop(0, `rgb(${Math.round(70 * sky)},${Math.round(84 * sky)},${Math.round(96 * sky)})`);
        gr.addColorStop(1, `rgb(${Math.round(30 * sky)},${Math.round(36 * sky)},${Math.round(42 * sky)})`);
        g.fillStyle = gr;
        g.fillRect(px0, y0, px1 - px0, y1 - y0);
        // what is behind the pane: curtains, blinds, an open window, laundry
        const q = r();
        if (q < 0.28) {
          g.fillStyle = ['#d8cfbd', '#c7b9a0', '#9fb2b8', '#b98d7a', '#e3e0d6', '#8f9a86'][Math.floor(r() * 6)];
          const cw = (px1 - px0) * (0.35 + r() * 0.65);
          g.fillRect(r() < 0.5 ? px0 : px1 - cw, y0 + 2, cw, y1 - y0 - 4);
        } else if (q < 0.4) {
          g.fillStyle = 'rgba(210,210,200,0.75)';
          for (let k = y0 + 3; k < y1 - 2; k += 3) g.fillRect(px0 + 1, k, px1 - px0 - 2, 1.2);
        } else if (q < 0.52) {
          g.fillStyle = '#121416';
          g.fillRect(px0 + 2, y0 + 2, (px1 - px0) * 0.5, y1 - y0 - 4);
        }
        // night: a lit room shows through some panes (one flat lit together)
        const lit = kind < 0.42;
        if (lit) {
          eg.fillStyle = kind < 0.2 ? 'rgb(255,214,160)' : kind < 0.32 ? 'rgb(236,242,255)' : 'rgb(255,190,120)';
          eg.globalAlpha = q < 0.28 ? 0.55 : 1;
          eg.fillRect(px0 / 2 + 1, y0 / 2, (px1 - px0) / 2 - 2, (y1 - y0) / 2);
          eg.globalAlpha = 1;
        }
        // aluminium frame and mullion
        g.fillStyle = '#b9bcbc';
        g.fillRect(px0, y0, 2, y1 - y0);
        g.fillRect(px0, y0, px1 - px0, 2);
        g.fillRect(px0, (y0 + y1) / 2 - 1, px1 - px0, 1.5);
        rg.fillStyle = '#262626';
        rg.fillRect(px0 / 2 + 1, y0 / 2 + 1, (px1 - px0) / 2 - 1, (y1 - y0) / 2 - 1);
      }
      // laundry poles sticking out of some flats
      if (kind > 0.8) {
        g.fillStyle = 'rgba(180,180,175,0.9)';
        g.fillRect(x * pxm + 4, y0 + (y1 - y0) * 0.25, fw * pxm - 8, 1.5);
        for (let k = 0; k < 5; k++) {
          g.fillStyle = ['#e9e6dc', '#3f5f8f', '#b23b30', '#d6c25a', '#6a8a5a'][Math.floor(r() * 5)];
          g.fillRect(x * pxm + 8 + r() * (fw * pxm - 24), y0 + (y1 - y0) * 0.27, 6 + r() * 6, (y1 - y0) * (0.3 + r() * 0.3));
        }
      }
      // air-con condensers on the spandrel below the window band (one or two per flat)
      const n = r() < 0.75 ? (r() < 0.35 ? 2 : 1) : 0;
      for (let k = 0; k < n; k++) {
        const aw = 0.8 + r() * 0.15, ah = 0.55 + r() * 0.1;
        const ax = x + 0.3 + r() * (fw - aw - 0.6);
        ac.push({ x: ax, f, w: aw, h: ah });
        // shadow and drip stain under the unit
        g.fillStyle = 'rgba(60,15,12,0.35)';
        g.fillRect(ax * pxm, y1 + 2, aw * pxm, 3);
        const sg = g.createLinearGradient(0, y1, 0, y1 + pxf * 0.35);
        sg.addColorStop(0, 'rgba(70,40,30,0.25)');
        sg.addColorStop(1, 'rgba(70,40,30,0)');
        g.fillStyle = sg;
        g.fillRect(ax * pxm + aw * pxm * 0.4, y1, 3, pxf * 0.35);
      }
      x += fw;
      // party wall between flats: a slightly shaded strip in the window band
      g.fillStyle = RED_SHADE;
      g.fillRect(x * pxm - 3, y0, 6, y1 - y0);
    }
    // floor slab edge line and the recess shadow at the head of the window band
    g.fillStyle = 'rgba(0,0,0,0.25)';
    g.fillRect(0, y0, W, 3);
    g.fillStyle = 'rgba(255,255,255,0.10)';
    g.fillRect(0, y1, W, 2);
    hg.fillStyle = '#3a3a3a';
    hg.fillRect(0, y0 / 2, W / 2, (y1 - y0) / 2);
    void yTop;
  }
  // weathering: paint fade, run-off under each window band
  const lines: number[] = [];
  for (let f = 0; f < TILE_F; f++) lines.push(H - f * pxf - wb0 * (pxf / FH) + 2);
  streaks(g, W, lines, pxf * 0.5, 9, 0.18, 5, '70,20,18');
  weatherCanvas(g, W, H, 0.06, 0.05, 1.2, 4);
  const map = tex(c, true);
  const normalMap = tex(heightToNormal(hc, 3), false);
  const roughnessMap = tex(rc, false);
  const emissiveMap = tex(ec, true);
  return { map, normalMap, roughnessMap, emissiveMap, ac };
}

/** The pearl-in-shell logo, drawn in white into a box of w x h at (x, y) (canvas units). */
function drawLogo(g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, bg: string) {
  // unit box: 50 wide x 52 tall, measured off the NE face (pearl r 15 centred at 23, 12.5 from the top)
  const sx = w / 50, sy = h / 52;
  const X = (u: number) => x + u * sx, Y = (v: number) => y + v * sy;
  g.save();
  g.fillStyle = '#ffffff';
  // shell: a cup that wraps the pearl from about ten and two o'clock, narrowing to the hinge point
  // (owner photos ppc_3, ppc_4: the cup's rim rises well above the pearl's equator)
  g.beginPath();
  g.moveTo(X(4), Y(6));
  g.bezierCurveTo(X(-3), Y(26), X(10), Y(44), X(24.5), Y(51.5));
  g.bezierCurveTo(X(39), Y(44), X(52), Y(26), X(45), Y(6));
  g.bezierCurveTo(X(40), Y(16), X(34), Y(30), X(24.5), Y(30.5));
  g.bezierCurveTo(X(15), Y(30), X(9), Y(16), X(4), Y(6));
  g.closePath();
  g.fill();
  // red gap round the pearl and the shell's ribs, fanning from the hinge
  g.strokeStyle = bg;
  g.lineWidth = 3.0 * sx;
  g.beginPath();
  g.arc(X(24.5), Y(14), 17 * sx, 0, Math.PI * 2);
  g.stroke();
  g.lineWidth = 1.6 * sx;
  g.beginPath();
  for (const [ux, uy] of [[9, 30], [15, 36], [34, 36], [40, 30]] as [number, number][]) {
    g.moveTo(X(24.5), Y(50));
    g.quadraticCurveTo(X((ux + 24.5) / 2 + (ux < 24.5 ? -2 : 2)), Y(45), X(ux), Y(uy));
  }
  g.stroke();
  // the pearl
  g.fillStyle = '#ffffff';
  g.beginPath();
  g.ellipse(X(24.5), Y(14), 14 * sx, 14 * sy, 0, 0, Math.PI * 2);
  g.fill();
  g.restore();
}

/** Logo decal for the NE face: white only on the red spandrels (the window bands stay dark). */
function logoDecal(wM: number, floors: number) {
  const W = 1024, H = 1024;
  // the logo box is 50 m x 52 m; the decal is wM wide and floors x FH tall
  const { g: mg } = makeCanvas(W, H);
  const hM = floors * FH;
  drawLogo(mg, 0, H * (1 - 52 / hM) * 0.5, W * (50 / wM), H * (52 / hM), '#000');
  // build the alpha from the logo mask, then cut the window bands
  const out = makeCanvas(W, H);
  const im = mg.getImageData(0, 0, W, H);
  const d = im.data;
  const pxf = H / floors;
  for (let y = 0; y < H; y++) {
    const fy = ((H - y) % pxf) / pxf * FH; // metres above the floor
    // the logo's paint covers the sills and frames too, so only a narrow strip of glass shows dark
    const inWindow = fy > 1.2 && fy < 2.05;
    for (let x = 0; x < W; x++) {
      const i = (y * W + x) * 4;
      const white = d[i] > 128 && d[i + 3] > 128;
      d[i] = 236; d[i + 1] = 233; d[i + 2] = 226;
      d[i + 3] = white && !inWindow ? 255 : 0;
    }
  }
  out.g.putImageData(im, 0, 0);
  return tex(out.c, true, false);
}

/** Crown band: white render with big four-pane round windows and small round holes (96 m x 6.6 m). */
function crownTex(lenM: number, hM: number) {
  const W = 2048, H = 160;
  const { c, g } = makeCanvas(W, H);
  const { c: hc, g: hg } = makeCanvas(W, H);
  g.fillStyle = WHITE;
  g.fillRect(0, 0, W, H);
  hg.fillStyle = '#fff';
  hg.fillRect(0, 0, W, H);
  const sx = W / lenM, sy = H / hM;
  const big = [0.094, 0.193, 0.297, 0.396, 0.703, 0.854, 0.958];
  const small: [number, number][] = [];
  for (const u of [0.474, 0.526, 0.578, 0.63, 0.766]) small.push([u, 0.36], [u, 0.62]);
  small.push([0.026, 0.62]);
  const R = 2.1;
  for (const u of big) {
    const cx = u * W, cy = H * 0.5;
    g.fillStyle = '#9da3a6';
    g.beginPath(); g.ellipse(cx, cy, (R + 0.18) * sx, (R + 0.18) * sy, 0, 0, Math.PI * 2); g.fill();
    const gr = g.createLinearGradient(0, cy - R * sy, 0, cy + R * sy);
    gr.addColorStop(0, '#5d6a72'); gr.addColorStop(1, '#1f2529');
    g.fillStyle = gr;
    g.beginPath(); g.ellipse(cx, cy, R * sx, R * sy, 0, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#d9dcdc';
    g.fillRect(cx - 0.09 * sx, cy - R * sy, 0.18 * sx, 2 * R * sy);
    g.fillRect(cx - R * sx, cy - 0.09 * sy, 2 * R * sx, 0.18 * sy);
    hg.fillStyle = '#222';
    hg.beginPath(); hg.ellipse(cx, cy, R * sx, R * sy, 0, 0, Math.PI * 2); hg.fill();
  }
  for (const [u, v] of small) {
    g.fillStyle = '#1b1e20';
    g.beginPath(); g.ellipse(u * W, v * H, 0.6 * sx, 0.6 * sy, 0, 0, Math.PI * 2); g.fill();
    hg.fillStyle = '#111';
    hg.beginPath(); hg.ellipse(u * W, v * H, 0.6 * sx, 0.6 * sy, 0, 0, Math.PI * 2); hg.fill();
  }
  // top drip line and grime under it
  g.fillStyle = 'rgba(0,0,0,0.18)';
  g.fillRect(0, 0, W, 3);
  streaks(g, W, [3], H * 0.6, 14, 0.12, 9, '60,58,50');
  streaks(g, W, [H * 0.5 + 2.1 * sy], H * 0.35, 6, 0.1, 12, '60,58,50');
  weatherCanvas(g, W, H, 0.05, 0.04, 2, 8);
  return { map: tex(c, true, false), normalMap: tex(heightToNormal(hc, 2), false, false) };
}

/** SE end wall: red panels with the logo and 珍 珠 坊, window strips between, normal bands below. */
function endTex(wM: number) {
  const W = 512, H = 2048;
  const { c, g } = makeCanvas(W, H);
  const { c: ec, g: eg } = makeCanvas(W / 4, H / 4);
  eg.fillStyle = '#000';
  eg.fillRect(0, 0, W / 4, H / 4);
  g.fillStyle = RED;
  g.fillRect(0, 0, W, H);
  const pxf = H / FLOORS;
  const r = rng(77);
  // window strips (one floor's band) at the bottom four floors and between the panels
  const strip = (f: number) => {
    const y0 = H - f * pxf - 2.25 * (pxf / FH), y1 = H - f * pxf - 0.95 * (pxf / FH);
    for (let x = 18; x < W - 18; x += 62) {
      g.fillStyle = r() < 0.3 ? '#4d5961' : '#2a3035';
      g.fillRect(x, y0, 56, y1 - y0);
      g.fillStyle = '#b9bcbc';
      g.fillRect(x, y0, 56, 2);
      if (r() < 0.4) { eg.fillStyle = 'rgb(255,210,150)'; eg.fillRect(x / 4, y0 / 4, 14, (y1 - y0) / 4); }
    }
  };
  for (const f of [0, 1, 2, 3, 8, 13, 18]) strip(f);
  // panel edges: a white reveal round each red panel
  const panels: [number, number][] = [[19, 23], [14, 18], [9, 13], [4, 8]];
  for (const [f0, f1] of panels) {
    const yT = H - f1 * pxf + 6, yB = H - f0 * pxf - 6;
    g.strokeStyle = 'rgba(255,255,255,0.35)';
    g.lineWidth = 3;
    g.strokeRect(6, yT, W - 12, yB - yT);
  }
  // logo on the top panel, characters below (brush style, white)
  const [lf0, lf1] = panels[0];
  const ly0 = H - lf1 * pxf, ly1 = H - lf0 * pxf;
  const lh = (ly1 - ly0) * 0.86, lw = lh * (50 / 52) * (W / wM) / (H / (FLOORS * FH));
  drawLogo(g, W / 2 - Math.min(lw, W * 0.8) / 2, ly0 + (ly1 - ly0 - lh) / 2, Math.min(lw, W * 0.8), lh, RED);
  g.fillStyle = '#ffffff';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  ['珍', '珠', '坊'].forEach((ch, i) => {
    const [f0, f1] = panels[i + 1];
    const yc = H - ((f0 + f1 + 1) / 2) * pxf;
    g.save();
    g.translate(W / 2, yc);
    // the panel is 13.7 m wide but only ~14 m tall in metres: stretch the glyph to its true aspect
    g.scale(1, (H / (FLOORS * FH)) / (W / wM));
    g.font = '700 330px "Kaiti SC","STKaiti","KaiTi","Xingkai SC","Songti SC",serif';
    g.fillText(ch, 0, 0);
    g.restore();
  });
  streaks(g, W, [4], 200, 20, 0.12, 2, '70,20,18');
  weatherCanvas(g, W, H, 0.05, 0.04, 1.5, 11);
  return { map: tex(c, true, false), emissiveMap: tex(ec, true, false) };
}

/** Podium red tile: 4 m x 4 m, 0.2 m tiles with panel joints every 2 m. */
function podiumTile() {
  const W = 512;
  const { c, g } = makeCanvas(W, W);
  const { c: hc, g: hg } = makeCanvas(W, W);
  g.fillStyle = '#c4262a';
  g.fillRect(0, 0, W, W);
  hg.fillStyle = '#fff';
  hg.fillRect(0, 0, W, W);
  const r = rng(5);
  const t = W / 20;
  for (let y = 0; y < 20; y++)
    for (let x = 0; x < 20; x++) {
      const v = (r() - 0.5) * 16;
      g.fillStyle = `rgb(${196 + v},${38 + v * 0.3},${42 + v * 0.3})`;
      g.fillRect(x * t + 1, y * t + 1, t - 2, t - 2);
    }
  g.fillStyle = 'rgba(90,20,20,0.5)';
  hg.fillStyle = '#555';
  for (let k = 0; k <= 20; k++) {
    g.fillRect(k * t - 0.5, 0, 1, W);
    g.fillRect(0, k * t - 0.5, W, 1);
    hg.fillRect(k * t - 1, 0, 2, W);
    hg.fillRect(0, k * t - 1, W, 2);
  }
  weatherCanvas(g, W, W, 0.05, 0.03, 1, 21);
  return { map: tex(c, true), normalMap: tex(heightToNormal(hc, 2), false) };
}

/** White cloud-scroll motif (alpha), 8 m x 2.4 m. */
function cloudTex() {
  const { c, g } = makeCanvas(512, 160);
  g.fillStyle = '#f4f2ec';
  const bar = (x0: number, x1: number, y: number, h: number) => {
    g.beginPath();
    g.moveTo(x0 + h / 2, y);
    g.lineTo(x1 - h / 2, y);
    g.arc(x1 - h / 2, y + h / 2, h / 2, -Math.PI / 2, Math.PI / 2);
    g.lineTo(x0 + h / 2, y + h);
    g.arc(x0 + h / 2, y + h / 2, h / 2, Math.PI / 2, Math.PI * 1.5);
    g.fill();
  };
  bar(20, 300, 18, 30);
  bar(120, 492, 66, 30);
  bar(60, 260, 112, 30);
  g.fillRect(150, 40, 30, 40);
  g.fillRect(200, 88, 30, 40);
  return tex(c, true, false);
}

/** Rainbow billboard: 我 ♥ 新加坡 SINGAPORE. */
function billboardTex() {
  const W = 1024, H = 640;
  const { c, g } = makeCanvas(W, H);
  const bands = ['#d8394a', '#ea7a3b', '#f2c33a', '#f3e15a', '#9bc95a', '#4ea65b'];
  bands.forEach((col, i) => {
    g.fillStyle = col;
    g.fillRect(0, (i * H) / bands.length, W, H / bands.length + 1);
  });
  g.strokeStyle = '#2b2b2b';
  g.lineWidth = 14;
  g.strokeRect(7, 7, W - 14, H - 14);
  g.fillStyle = '#141414';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.font = '700 150px "PingFang SC","Heiti SC","Noto Sans SC",sans-serif';
  g.fillText('我', 210, 250);
  g.fillText('新加坡', 690, 250);
  // heart
  g.fillStyle = '#d4202c';
  g.beginPath();
  const hx = 385, hy = 225, s = 62;
  g.moveTo(hx, hy + s * 1.1);
  g.bezierCurveTo(hx - s * 1.6, hy + s * 0.1, hx - s * 0.9, hy - s * 1.1, hx, hy - s * 0.35);
  g.bezierCurveTo(hx + s * 0.9, hy - s * 1.1, hx + s * 1.6, hy + s * 0.1, hx, hy + s * 1.1);
  g.fill();
  g.fillStyle = '#141414';
  g.font = '700 96px "Helvetica Neue",Arial,sans-serif';
  g.fillText('S I N G A P O R E', W / 2, 470);
  weatherCanvas(g, W, H, 0.03, 0.03, 1, 31);
  return tex(c, true, false);
}

/** Blue travel-agency sign band (invented agency). */
function agencyTex() {
  const W = 1024, H = 128;
  const { c, g } = makeCanvas(W, H);
  const gr = g.createLinearGradient(0, 0, 0, H);
  gr.addColorStop(0, '#22356f');
  gr.addColorStop(1, '#152452');
  g.fillStyle = gr;
  g.fillRect(0, 0, W, H);
  g.strokeStyle = '#c8ccd8';
  g.lineWidth = 5;
  g.strokeRect(3, 3, W - 6, H - 6);
  g.fillStyle = '#ffffff';
  g.textBaseline = 'middle';
  g.font = '700 70px "Arial Black","Helvetica Neue",Arial,sans-serif';
  g.fillText('TIONG LAM', 26, 68);
  g.font = '700 34px Arial,sans-serif';
  g.fillText('TRAVEL', 418, 80);
  g.fillStyle = '#f2d24a';
  g.font = 'italic 700 74px Georgia,serif';
  g.fillText('1958', 560, 70);
  g.fillStyle = '#ffffff';
  g.font = '700 70px "PingFang SC","Heiti SC",sans-serif';
  g.fillText('中南旅行社', 740, 68);
  return tex(c, true, false);
}

/** Ground-floor shopfronts: glazing, mullions, signboards (8 m x 5 m per tile). */
function shopTile() {
  const W = 512, H = 320;
  const { c, g } = makeCanvas(W, H);
  const r = rng(41);
  g.fillStyle = '#3b4441';
  g.fillRect(0, 0, W, H);
  const cols = ['#c8302b', '#e8c840', '#2f5f9e', '#f1efe8', '#2d7d4f', '#d96b2b', '#7b3f8c'];
  for (let k = 0; k < 4; k++) {
    const x = k * 128;
    g.fillStyle = cols[Math.floor(r() * cols.length)];
    g.fillRect(x + 3, 14, 122, 46);
    g.fillStyle = 'rgba(255,255,255,0.85)';
    g.fillRect(x + 14, 26, 70 + r() * 30, 9);
    g.fillRect(x + 14, 42, 40 + r() * 40, 6);
    const gr = g.createLinearGradient(0, 70, 0, H);
    gr.addColorStop(0, '#5f726f');
    gr.addColorStop(1, '#25302e');
    g.fillStyle = gr;
    g.fillRect(x + 6, 72, 116, H - 72);
    // goods and people behind the glass
    for (let j = 0; j < 6; j++) {
      g.fillStyle = `hsl(${Math.floor(r() * 360)},14%,${30 + r() * 22}%)`;
      g.fillRect(x + 10 + r() * 100, 150 + r() * 80, 10 + r() * 14, 30 + r() * 60);
    }
    g.fillStyle = '#a9aeae';
    g.fillRect(x, 64, 6, H - 64);
    g.fillRect(x + 62, 72, 3, H - 72);
    g.fillRect(x, 64, 128, 6);
  }
  return tex(c, true);
}

function stdMat(o: THREE.MeshStandardMaterialParameters) {
  return new THREE.MeshStandardMaterial({ roughness: 0.75, metalness: 0, ...o });
}

export interface PpcOptions {
  podium: Ring;
  /** slab centre line: SE end (named, on Eu Tong Sen St) and NW end */
  A: V2;
  B: V2;
  halfDepth: number;
  podiumTop: number;
  ground: number;
}

export function buildPeoplesParkComplex(scene: THREE.Scene, o: PpcOptions): THREE.Group {
  const grp = new THREE.Group();
  grp.name = 'peoples-park-complex';
  const { A, B, halfDepth: hd, podiumTop: PH, ground: G0 } = o;
  const L = Math.hypot(B[0] - A[0], B[1] - A[1]);
  const u: V2 = [(B[0] - A[0]) / L, (B[1] - A[1]) / L];
  const ne: V2 = [-u[1], u[0]]; // the logo face looks this way
  const S0 = PH + 3; // white pilotis storey 25-28 m
  const S1 = S0 + FLOORS * FH; // top of the flats
  const CROWN = 6.6;
  const C1 = S1 + CROWN;
  const corner = (s: number, side: number): V2 => [A[0] + u[0] * s + ne[0] * hd * side, A[1] + u[1] * s + ne[1] * hd * side];

  // ---- slab faces
  const tile = slabTile();
  const slabMat = stdMat({ map: tile.map, normalMap: tile.normalMap, roughnessMap: tile.roughnessMap, roughness: 1, emissiveMap: tile.emissiveMap, emissive: new THREE.Color('#ffffff'), emissiveIntensity: 0 });
  slabMat.normalScale.set(0.8, 0.8);
  const faces = new Quads();
  const NEf = new EdgeFrame(corner(0, 1), corner(L, 1), ne);
  const SWf = new EdgeFrame(corner(L, -1), corner(0, -1), [-ne[0], -ne[1]]);
  for (const [k, F] of [NEf, SWf].entries()) {
    const off = k * 0.37;
    F.face(faces, 0, F.L, S0, S1, 0, [off, 0, off + F.L / TILE_W, FLOORS / TILE_F]);
  }
  // NW end: plain bands
  const NWf = new EdgeFrame(corner(L, 1), corner(L, -1), u);
  NWf.face(faces, 0, NWf.L, S0, S1, 0, [0.6, 0, 0.6 + NWf.L / TILE_W, FLOORS / TILE_F]);
  const slab = faces.mesh(slabMat, 'ppc-slab');
  grp.add(slab);

  // SE end: named panels
  const SEf = new EdgeFrame(corner(0, -1), corner(0, 1), [-u[0], -u[1]]);
  const et = endTex(SEf.L);
  const endMat = stdMat({ map: et.map, emissiveMap: et.emissiveMap, emissive: new THREE.Color('#ffffff'), emissiveIntensity: 0, roughness: 0.65 });
  const eq = new Quads();
  SEf.face(eq, 0, SEf.L, S0, S1, 0.12);
  // the panels stand a little proud: returns along both sides
  grp.add(eq.mesh(endMat, 'ppc-end'));

  // white pilotis storey: recessed glass, white columns
  const pil = new Quads(), pilGlass = new Quads();
  for (const F of [NEf, SWf, NWf, SEf]) {
    F.face(pilGlass, 0.5, F.L - 0.5, PH, S0, -1.2);
    for (let t = 0.3; t < F.L; t += 8) F.box(pil, t, t + 0.8, PH, S0, -1.2, 0);
    F.box(pil, 0, F.L, S0 - 0.45, S0, -0.4, 0.15);
  }
  const whiteMat = stdMat({ color: WHITE, roughness: 0.8 });
  grp.add(pil.mesh(whiteMat, 'ppc-pilotis'));
  grp.add(pilGlass.mesh(stdMat({ color: '#2b3436', roughness: 0.2, metalness: 0.1 }), 'ppc-pilotis-glass'));

  // ---- logo decal on the NE face, centred 47 % along from the SE end, top just under the crown
  {
    // 50 m x 19 floors; the pearl's centre 47 % along the face from the SE end (left as seen)
    const lw = 50, lfl = 19;
    const s0 = 0.469 * L - 23.5;
    const q = new Quads();
    const tl = NEf.tFromLeft(s0), tr = NEf.tFromLeft(s0 + lw);
    const y1 = S1 - FH, y0 = y1 - lfl * FH;
    q.quad(NEf.P(tl, y0, 0.03), NEf.P(tl, y1, 0.03), NEf.P(tr, y1, 0.03), NEf.P(tr, y0, 0.03), NEf.N, [0, 0, 1, 1]);
    const decal = q.mesh(stdMat({ map: logoDecal(lw, lfl), transparent: true, alphaTest: 0.5, roughness: 0.7, polygonOffset: true, polygonOffsetFactor: -2 }), 'ppc-logo');
    grp.add(decal);
  }

  // ---- thin white dividers (NE face) and deep white fins with red tops (SW face)
  const fins = new Quads(), caps: THREE.BufferGeometry[] = [];
  for (let k = 0; k < 10; k++) {
    const t = 4.5 + k * ((L - 9) / 9);
    NEf.box(fins, t - 0.16, t + 0.16, S0, S1, 0, 0.35);
  }
  // SW face: six white service cores, 3.6 m wide and 4 m deep, rising past the crown to red drum caps
  const slots = new Quads();
  for (let k = 0; k < 6; k++) {
    const t = 6 + k * ((L - 12) / 5);
    SWf.box(fins, t - 1.8, t + 1.8, PH, C1 + 0.6, 0, 4.0);
    const p = SWf.P(t, C1 + 0.6, 2.0);
    const cg = new THREE.CylinderGeometry(1.55, 1.55, 2.6, 18, 1);
    cg.translate(p[0], p[1] + 1.3, p[2]);
    caps.push(cg);
    // narrow stair windows up both sides of each core
    for (let f = 0; f < FLOORS; f++) {
      const y = S0 + f * FH + 1.0;
      for (const side of [-1, 1]) {
        const tt = t + side * 1.81;
        const a = SWf.P(tt, y, 1.6), b = SWf.P(tt, y + 1.0, 1.6), c = SWf.P(tt, y + 1.0, 2.4), d = SWf.P(tt, y, 2.4);
        slots.quad(a, b, c, d, [SWf.dx * side, 0, SWf.dz * side]);
      }
    }
  }
  grp.add(slots.mesh(stdMat({ color: '#2b3034', roughness: 0.3 }), 'ppc-core-slots'));
  grp.add(fins.mesh(whiteMat, 'ppc-fins'));

  // ---- crown band (all four sides) and red roof structure
  const crown = crownTex(L, CROWN);
  const crownMat = stdMat({ map: crown.map, normalMap: crown.normalMap, roughness: 0.8 });
  const cq = new Quads();
  NEf.face(cq, 0, NEf.L, S1, C1, 0.1);
  SWf.face(cq, 0, SWf.L, S1, C1, 0.1);
  NWf.face(cq, 0, NWf.L, S1, C1, 0.1, [0.46, 0, 0.46 + NWf.L / L, 1]);
  SEf.face(cq, 0, SEf.L, S1, C1, 0.12, [0.46, 0, 0.46 + SEf.L / L, 1]);
  grp.add(cq.mesh(crownMat, 'ppc-crown'));
  // roof slab
  const roof = new Quads();
  const at = (s: number, side: number, y: number) => [corner(s, side)[0], y, corner(s, side)[1]];
  roof.quad(at(0, -1, C1), at(0, 1, C1), at(L, 1, C1), at(L, -1, C1), [0, 1, 0]);
  // slab soffit over the pilotis storey
  roof.quad(at(0, -1, S0 - 0.45), at(0, 1, S0 - 0.45), at(L, 1, S0 - 0.45), at(L, -1, S0 - 0.45), [0, -1, 0]);
  grp.add(roof.mesh(stdMat({ color: '#8c8a84', roughness: 0.95, side: THREE.DoubleSide }), 'ppc-roof'));
  // plant room: red walls with a dark window strip, low red pitched roof, red tanks
  const red = new Quads();
  const ax = new EdgeFrame(corner(1.2, 0), corner(L - 1.2, 0), ne);
  ax.box(red, 0, ax.L, C1, C1 + 1.8, -4.6, 4.6);
  for (const tt of [0.08, 0.25, 0.42, 0.6, 0.78, 0.93]) ax.box(red, tt * ax.L - 1.1, tt * ax.L + 1.1, C1 + 2.9, C1 + 4.4, -1.1, 1.1);
  const redMat = stdMat({ color: RED, roughness: 0.6 });
  grp.add(red.mesh(redMat, 'ppc-plant'));
  {
    // pitched roof over the plant room: two sloping planes
    const pr = new Quads();
    const ridge = C1 + 3.0, eave = C1 + 1.8;
    const a0 = ax.P(-0.4, eave, -5.0), a1 = ax.P(ax.L + 0.4, eave, -5.0), r0 = ax.P(-0.4, ridge, 0), r1 = ax.P(ax.L + 0.4, ridge, 0), b0 = ax.P(-0.4, eave, 5.0), b1 = ax.P(ax.L + 0.4, eave, 5.0);
    const nA = new THREE.Vector3(-ne[0] * 1.2, 5, -ne[1] * 1.2).normalize(), nB = new THREE.Vector3(ne[0] * 1.2, 5, ne[1] * 1.2).normalize();
    pr.quad(a0, r0, r1, a1, [nA.x, nA.y, nA.z], [0, 0, ax.L / 2, 2]);
    pr.quad(b0, r0, r1, b1, [nB.x, nB.y, nB.z], [0, 0, ax.L / 2, 2]);
    // gable ends
    pr.quad(a0, r0, r0, b0, [-u[0], 0, -u[1]]);
    pr.quad(a1, r1, r1, b1, [u[0], 0, u[1]]);
    grp.add(pr.mesh(stdMat({ color: '#b3302a', roughness: 0.55, side: THREE.DoubleSide }), 'ppc-plant-roof'));
    const strip = new Quads();
    ax.face(strip, 0.5, ax.L - 0.5, C1 + 0.7, C1 + 1.3, 4.62);
    const axb = new EdgeFrame(ax.P(ax.L, 0, 0).filter((_, i) => i !== 1) as V2, ax.P(0, 0, 0).filter((_, i) => i !== 1) as V2, [-ne[0], -ne[1]]);
    axb.face(strip, 0.5, axb.L - 0.5, C1 + 0.7, C1 + 1.3, 4.62);
    grp.add(strip.mesh(stdMat({ color: '#2a2f33', roughness: 0.3 }), 'ppc-plant-windows'));
  }
  if (caps.length) {
    const g = new THREE.BufferGeometry();
    const merged = caps.map((c) => c.toNonIndexed());
    const pos: number[] = [], nor: number[] = [];
    for (const m of merged) {
      pos.push(...(m.getAttribute('position').array as Float32Array));
      nor.push(...(m.getAttribute('normal').array as Float32Array));
    }
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
    const m = new THREE.Mesh(g, redMat);
    m.name = 'ppc-fin-caps';
    grp.add(m);
  }

  // ---- air-con units: instanced, matching the ones painted in the tile
  const acGeom = new THREE.BoxGeometry(1, 1, 1);
  acGeom.translate(0, 0.5, 0.5);
  const acList: THREE.Matrix4[] = [];
  const m4 = new THREE.Matrix4(), q4 = new THREE.Quaternion(), sc = new THREE.Vector3(), ps = new THREE.Vector3();
  for (const [k, F] of [NEf, SWf, NWf].entries()) {
    const off = k === 2 ? 0.6 : k * 0.37; // same uv offsets as the faces
    const yaw = Math.atan2(F.nx, F.nz);
    q4.setFromAxisAngle(new THREE.Vector3(0, 1, 0), yaw);
    const reps = Math.ceil(F.L / TILE_W) + 1;
    for (let rep = -1; rep < reps; rep++)
      for (let fr = 0; fr < Math.ceil(FLOORS / TILE_F); fr++)
        for (const a of tile.ac) {
          // position of the unit along the face as seen: u = s / TILE_W + off  ->  s = (rep + a.x / TILE_W - off) * TILE_W
          const sAlong = (rep - off) * TILE_W + a.x + a.w / 2;
          const floor = fr * TILE_F + a.f;
          if (sAlong < 0.6 || sAlong > F.L - 0.6 || floor >= FLOORS) continue;
          const t = F.tFromLeft(sAlong);
          const p = F.P(t, S0 + floor * FH + 0.95 - a.h - 0.05, 0);
          ps.set(p[0], p[1], p[2]);
          sc.set(a.w, a.h, 0.32);
          acList.push(new THREE.Matrix4().compose(ps, q4, sc));
        }
  }
  void m4;
  const acMat = stdMat({ color: '#d9d9d4', roughness: 0.55, metalness: 0.15 });
  const acMesh = new THREE.InstancedMesh(acGeom, acMat, acList.length);
  acList.forEach((m, i) => acMesh.setMatrixAt(i, m));
  acMesh.name = 'ppc-aircon';
  acMesh.computeBoundingSphere();
  grp.add(acMesh);

  // ---- podium: red tile walls with a white stripe, cloud motifs, sign band and billboard
  {
    const ring = o.podium.slice();
    const inside = (x: number, z: number) => {
      let c = false;
      for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
        const [xi, zi] = ring[i], [xj, zj] = ring[j];
        if (zi > z !== zj > z && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) c = !c;
      }
      return c;
    };
    const pt = podiumTile();
    const podMat = stdMat({ map: pt.map, normalMap: pt.normalMap, roughness: 0.45 });
    const shopMat = stdMat({ map: shopTile(), roughness: 0.35, emissive: new THREE.Color('#ffffff'), emissiveIntensity: 0.12 });
    shopMat.emissiveMap = shopMat.map;
    const wq = new Quads(), sq = new Quads(), stripe = new Quads(), canopy = new Quads();
    const cloud = new Quads();
    let longest = -1, longestScore = -1;
    const frames: EdgeFrame[] = [];
    for (let i = 0; i < ring.length; i++) {
      const a = ring[i], b = ring[(i + 1) % ring.length];
      const dx = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dx, dz);
      if (l < 0.5) continue;
      let out: V2 = [dz / l, -dx / l];
      if (inside((a[0] + b[0]) / 2 + out[0] * 0.3, (a[1] + b[1]) / 2 + out[1] * 0.3)) out = [-out[0], -out[1]];
      const F = new EdgeFrame(a, b, out);
      frames.push(F);
      F.face(sq, 0, l, G0, 5.2, 0, [0, 0, l / 8, 1]);
      F.face(wq, 0, l, 5.2, PH, 0, [0, 0, l / 4, (PH - 5.2) / 4]);
      F.box(stripe, 0, l, PH - 3.4, PH - 2.8, 0, 0.12);
      F.box(canopy, 0, l, 4.9, 5.3, 0, 2.2);
      // the frontage on Eu Tong Sen St: the long edge facing east (towards -x)
      const score = -out[0] * l;
      if (score > longestScore) { longestScore = score; longest = frames.length - 1; }
      if (l > 20) {
        for (const f of [0.12, 0.88]) {
          const s = f * l;
          F.face(cloud, F.tFromLeft(s) - 4, F.tFromLeft(s) + 4, PH - 6.2, PH - 3.8, 0.14);
        }
      }
    }
    grp.add(wq.mesh(podMat, 'ppc-podium'));
    grp.add(sq.mesh(shopMat, 'ppc-shops'));
    grp.add(stripe.mesh(whiteMat, 'ppc-stripe'));
    grp.add(canopy.mesh(whiteMat, 'ppc-canopy'));
    grp.add(cloud.mesh(stdMat({ map: cloudTex(), transparent: true, alphaTest: 0.5, roughness: 0.6 }), 'ppc-clouds'));
    if (longest >= 0) {
      const F = frames[longest];
      const bq = new Quads(), aq = new Quads(), fq = new Quads();
      // billboard 16 m x 10 m, a little left of centre as seen from the street
      const s0 = F.L * 0.42 - 8;
      const tl = F.tFromLeft(s0), tr = F.tFromLeft(s0 + 16);
      // tl and tr are already the left and right ends as seen, so u runs 0 -> 1 between them
      const [u0, u1] = [0, 1];
      bq.quad(F.P(tl, 9, 0.35), F.P(tl, 19, 0.35), F.P(tr, 19, 0.35), F.P(tr, 9, 0.35), F.N, [u0, 0, u1, 1]);
      F.box(fq, Math.min(tl, tr) - 0.3, Math.max(tl, tr) + 0.3, 8.7, 19.3, 0, 0.3);
      grp.add(fq.mesh(stdMat({ color: '#2a2a2a', roughness: 0.6 }), 'ppc-billboard-frame'));
      const bbMat = stdMat({ map: billboardTex(), roughness: 0.5, emissive: new THREE.Color('#ffffff'), emissiveIntensity: 0 });
      bbMat.emissiveMap = bbMat.map;
      grp.add(bq.mesh(bbMat, 'ppc-billboard'));
      // agency band above and left of the billboard
      const a0 = Math.max(1, s0 - 14);
      const al = F.tFromLeft(a0), ar = F.tFromLeft(a0 + 17);
      aq.quad(F.P(al, PH - 2.6, 0.3), F.P(al, PH - 0.4, 0.3), F.P(ar, PH - 0.4, 0.3), F.P(ar, PH - 2.6, 0.3), F.N, [u0, 0, u1, 1]);
      const agMat = stdMat({ map: agencyTex(), roughness: 0.4, emissive: new THREE.Color('#ffffff'), emissiveIntensity: 0 });
      agMat.emissiveMap = agMat.map;
      grp.add(aq.mesh(agMat, 'ppc-agency'));
      // night: the billboard and band are lit
      const upd = () => {
        const n = FACADE_NIGHT.value;
        bbMat.emissiveIntensity = 0.55 * n;
        agMat.emissiveIntensity = 0.7 * n;
      };
      grp.userData.updSigns = upd;
    }
  }

  // ---- night: lit flats
  let last = -1;
  slab.onBeforeRender = () => {
    const n = FACADE_NIGHT.value;
    if (n === last) return;
    last = n;
    slabMat.emissiveIntensity = 1.6 * n;
    endMat.emissiveIntensity = 1.6 * n;
    (grp.userData.updSigns as (() => void) | undefined)?.();
  };

  for (const c of grp.children) {
    c.castShadow = true;
    c.receiveShadow = true;
    c.matrixAutoUpdate = false;
    c.updateMatrix();
  }
  acMesh.castShadow = false;
  scene.add(grp);
  return grp;
}

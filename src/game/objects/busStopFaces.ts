import * as THREE from 'three';
import { NAME_FONT } from '../ltaSignFaces';
import { BUSSTOP, TOTEM } from './busStopDims';

// The printed faces of a bus stop, drawn per stop at run time from its code, name and services:
// the totem's sign face (both sides), the stop-name plate on the roof fascia, the route panel
// (in the shelter's case and in the totem's case) and, shared by every stop, the sheet of notices
// on the back of the totem and the public-service poster of the light box.
// Layouts and colours are measured from photographs (docs/objects/notes/busStop.md). The route
// text is written for the game: real terminal and road names in the published format, but not a
// transcription of any real panel; first and last bus times, frequencies and fares are invented.

export interface BusStopInfo { code: string; name: string; services: string[]; /** road the stop stands on, for the fascia plate */ road?: string }
type G2 = CanvasRenderingContext2D;
/** the street-name face (bundled, humanist) first: the real signs use a humanist sans too */
const FONT = `"${NAME_FONT.family}", "Helvetica Neue", Arial, "DejaVu Sans", sans-serif`;
/** lining figures for codes and service numbers (the bundled face has old-style figures) */
const NUM = '"Helvetica Neue", Arial, "Liberation Sans", "DejaVu Sans", sans-serif';
const CJK = '"Noto Sans CJK SC", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif';

/** colours sampled from the photographs (sRGB) */
export const BUS_SIGN_COLORS = {
  logoBand: '#235b66', pictBand: '#2389bb', codeStrip: '#0e80b5', nameStrip: '#f1f3ef', dark: '#15455a', darker: '#113a4c',
  grid: '#abd274', gridLine: '#c6e497', ink: '#1b2420', mark: '#d99a1c', pict: '#e9ecea',
};

// ---- routes ----------------------------------------------------------------------------------------

/** key points of each service from one terminal to the other; '*' is Chinatown */
const LINES: Record<string, string[]> = {
  '2': ['Changi Village Ter', 'Upp Changi Rd East', 'Tanah Merah Stn', 'Bedok Stn', 'Kembangan Stn', 'Sims Ave', 'Lavender Stn', 'Bugis Stn', 'Hill St', '*', 'Outram Park Stn', 'Kampong Bahru Ter'],
  '12': ['Pasir Ris Int', 'Tampines Ave 2', 'Bedok Reservoir Rd', 'Bedok North Rd', 'Eunos Stn', 'Sims Ave', 'Kallang Stn', 'Bugis Stn', 'Hill St', '*', 'Outram Park Stn', 'Kampong Bahru Ter'],
  '33': ['Bedok Int', 'Still Rd', 'Joo Chiat Rd', 'Geylang Rd', 'Kallang Rd', 'Victoria St', 'Hill St', '*', 'Outram Rd', 'Tiong Bahru Rd', 'Alexandra Rd', 'Pasir Panjang Rd', 'Kent Ridge Ter'],
  '54': ['Bishan Int', 'Bishan St 13', 'Thomson Rd', 'Novena Stn', 'Scotts Rd', 'Orchard Blvd', 'River Valley Rd', 'Clarke Quay Stn', '*', 'Outram Park Stn', 'Kampong Bahru Ter'],
  '61': ['Eunos Int', 'Sims Ave', 'Aljunied Stn', 'Kallang Rd', 'Victoria St', 'North Bridge Rd', '*', 'Outram Park Stn', 'Telok Blangah Rd', 'Alexandra Rd', 'Holland Rd', 'Bt Timah Rd', 'Bt Batok Int'],
  '80': ['Sengkang Int', 'Sengkang East Rd', 'Upp Serangoon Rd', 'Kovan Stn', 'MacPherson Rd', 'Sims Ave', 'Kallang Rd', 'Victoria St', 'North Bridge Rd', '*', 'Neil Rd', 'Kampong Bahru Rd', 'HarbourFront Int'],
  '143': ['Toa Payoh Int', 'Thomson Rd', 'Newton Rd', 'Scotts Rd', 'Orchard Rd', 'Dhoby Ghaut Stn', 'Clarke Quay Stn', '*', 'Outram Park Stn', 'Telok Blangah Rd', 'West Coast Hwy', 'Pandan Gdns', 'Jurong East Int'],
  '145': ['Toa Payoh Int', 'Balestier Rd', 'Serangoon Rd', 'Little India Stn', 'Bencoolen St', 'North Bridge Rd', '*', 'Neil Rd', 'Henderson Rd', 'Redhill Stn', 'Alexandra Rd', 'Dover Rd', 'Buona Vista Ter'],
  '147': ['Hougang Ctrl Int', 'Upp Serangoon Rd', 'Potong Pasir Stn', 'Serangoon Rd', 'Jln Besar', 'Victoria St', 'Hill St', '*', 'Neil Rd', 'Jln Bt Merah', 'Queensway', 'Commonwealth Ave', 'Clementi Int'],
  '166': ['Ang Mo Kio Int', 'Ang Mo Kio Ave 6', 'Thomson Rd', 'Novena Stn', 'Bt Timah Rd', 'Selegie Rd', 'Hill St', '*', 'Neil Rd', 'Jln Bt Merah', 'Queensway', 'Commonwealth Ave West', 'Clementi Int'],
  '190': ['Choa Chu Kang Int', 'Bt Panjang Rd', 'Pan-Island Expy', 'Stevens Rd', 'Scotts Rd', 'Orchard Rd', 'Clemenceau Ave', '*', 'Outram Park Stn', 'Kampong Bahru Ter'],
  '197': ['Bedok Int', 'Marine Parade Rd', 'Mountbatten Rd', 'Nicoll Hwy', 'North Bridge Rd', '*', 'Neil Rd', 'Jln Bt Merah', 'Commonwealth Ave West', 'Boon Lay Way', 'Jurong East Int'],
  '961': ['Woodlands Int', 'Woodlands Rd', 'Bt Panjang Rd', 'Upp Bt Timah Rd', 'Bt Timah Rd', 'Rochor Rd', 'Hill St', '*', 'Eu Tong Sen St', 'Victoria St', 'Kallang Rd', 'Lor 1 Geylang Ter'],
};
const POOL_T = ['Bedok Int', 'Toa Payoh Int', 'Clementi Int', 'Ang Mo Kio Int', 'HarbourFront Int', 'Kampong Bahru Ter', 'Eunos Int', 'Bishan Int'];
const POOL_R = ['Hill St', 'Victoria St', 'Sims Ave', 'Kallang Rd', 'Thomson Rd', 'Neil Rd', 'Alexandra Rd', 'Queensway', 'Outram Rd', 'River Valley Rd', 'Serangoon Rd', 'Commonwealth Ave'];
const hash = (s: string) => { let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); return h >>> 0; };
const hhmm = (min: number) => { const m = ((min % 1440) + 1440) % 1440; return String(Math.floor(m / 60)).padStart(2, '0') + String(m % 60).padStart(2, '0'); };

export interface BusRoute { service: string; to: string; from: string; next: string[]; first: string; last: string; peak: string; off: string }
/**
 * What the panel prints for one service at one stop: where it is going from here, the next key
 * points, first and last bus, frequency. Stops whose code ends in 9 face the other way along the
 * road from those ending in 1 or 3, so the two sides of a street show opposite destinations.
 */
export function busRoute(service: string, stopCode: string): BusRoute {
  let line = LINES[service];
  const h = hash(service + '/' + stopCode), hs = hash(service);
  if (!line) {
    const a = POOL_T[hs % POOL_T.length], b = POOL_T[(hs >>> 5) % POOL_T.length === hs % POOL_T.length ? (hs + 3) % POOL_T.length : (hs >>> 5) % POOL_T.length];
    const mid = [0, 1, 2, 3, 4, 5].map((i) => POOL_R[(hs + i * 5 + (hs >>> (i + 3))) % POOL_R.length]).filter((v, i, arr) => arr.indexOf(v) === i);
    line = [a, ...mid.slice(0, 3), '*', ...mid.slice(3), b];
  }
  const at = line.indexOf('*');
  const onward = stopCode.endsWith('9') ? line.slice(at + 1) : line.slice(0, at).reverse();
  const back = stopCode.endsWith('9') ? line[0] : line[line.length - 1];
  const p0 = 4 + (hs % 5), o0 = p0 + 4 + ((hs >>> 4) % 4);
  return {
    service, to: onward[onward.length - 1], from: back, next: onward.slice(0, -1),
    first: hhmm(325 + (h % 50)), last: hhmm(1395 + ((h >>> 6) % 55)),
    peak: `${p0}–${p0 + 4 + ((hs >>> 8) % 3)}`, off: `${o0}–${o0 + 5 + ((hs >>> 10) % 4)}`,
  };
}

// ---- drawing helpers -------------------------------------------------------------------------------

function busPictogram(g: G2, cx: number, cy: number, w: number, fill: string, hole: string) {
  // front of a bus: body, destination slot, windscreen, two lamps, two wheels (measured: body 0.87 as tall as wide)
  const h = w * 0.87, x = cx - w / 2, y = cy - h / 2 - w * 0.05;
  g.fillStyle = fill;
  g.beginPath(); g.roundRect(x + w * 0.08, y + h * 0.86, w * 0.17, h * 0.2, w * 0.03); g.fill();
  g.beginPath(); g.roundRect(x + w * 0.75, y + h * 0.86, w * 0.17, h * 0.2, w * 0.03); g.fill();
  g.beginPath(); g.roundRect(x, y, w, h * 0.94, [w * 0.2, w * 0.2, w * 0.07, w * 0.07]); g.fill();
  g.fillStyle = hole;
  g.beginPath(); g.roundRect(x + w * 0.3, y + h * 0.065, w * 0.4, h * 0.075, w * 0.03); g.fill();
  g.beginPath(); g.roundRect(x + w * 0.1, y + h * 0.2, w * 0.8, h * 0.38, w * 0.05); g.fill();
  g.beginPath(); g.roundRect(x + w * 0.1, y + h * 0.7, w * 0.2, h * 0.09, w * 0.035); g.fill();
  g.beginPath(); g.roundRect(x + w * 0.7, y + h * 0.7, w * 0.2, h * 0.09, w * 0.035); g.fill();
}

/** the game's own road mark for the sign's top band: an amber lozenge with two lanes (not the authority's emblem) */
function roadMark(g: G2, cx: number, cy: number, w: number, band: string) {
  const h = w * 0.5;
  g.fillStyle = BUS_SIGN_COLORS.mark;
  g.beginPath();
  g.moveTo(cx - w / 2, cy); g.quadraticCurveTo(cx - w * 0.22, cy - h * 0.62, cx, cy - h / 2);
  g.quadraticCurveTo(cx + w * 0.3, cy - h * 0.42, cx + w / 2, cy);
  g.quadraticCurveTo(cx + w * 0.22, cy + h * 0.62, cx, cy + h / 2);
  g.quadraticCurveTo(cx - w * 0.3, cy + h * 0.42, cx - w / 2, cy);
  g.fill();
  g.strokeStyle = band;
  g.lineCap = 'round';
  g.lineWidth = h * 0.13;
  for (const o of [-0.13, 0.13]) {
    g.beginPath();
    g.moveTo(cx - w * 0.3, cy + h * o + h * 0.08);
    g.bezierCurveTo(cx - w * 0.1, cy + h * o - h * 0.18, cx + w * 0.1, cy + h * o + h * 0.18, cx + w * 0.3, cy + h * o - h * 0.08);
    g.stroke();
  }
}

const SIGN_W = 256;
/** rows of the sign canvas, in units of 1/256 of its width: the face, then the fascia plate */
export const BUS_SIGN_ROWS = { face: Math.round((TOTEM.faceH / TOTEM.bodyW) * SIGN_W), plateY: Math.round((TOTEM.faceH / TOTEM.bodyW) * SIGN_W) + 4, plateH: 32 };

/**
 * Totem sign face (measured on set3/bus_stop_sg/bus_stop_sg_01.jpg): from the top a dark band with
 * the mark, a blue band with the bus pictogram, the stop code on a blue strip over the stop name on
 * a white strip, a lime grid of service numbers (five across, four rows), two dark plates.
 */
export function drawBusSignFace(g: G2, info: BusStopInfo, k = 2) {
  const C = BUS_SIGN_COLORS;
  const W = SIGN_W * k, U = (m: number) => (m / TOTEM.bodyW) * W, H = BUS_SIGN_ROWS.face * k;
  g.fillStyle = C.dark;
  g.fillRect(0, 0, W, H);
  g.fillStyle = C.logoBand;
  g.fillRect(0, 0, W, U(0.19));
  roadMark(g, W / 2, U(0.095), U(0.27), C.logoBand);
  g.fillStyle = C.pictBand;
  g.fillRect(0, U(0.19), W, U(0.215));
  busPictogram(g, W / 2, U(0.3), U(0.148), C.pict, C.pictBand);
  // code and name strips, inset 8 mm from the plate's edges
  const inset = U(0.008);
  g.fillStyle = C.darker;
  g.fillRect(0, U(0.405), W, U(0.175));
  g.fillStyle = C.codeStrip;
  g.fillRect(inset, U(0.415), W - 2 * inset, U(0.05));
  g.fillStyle = C.nameStrip;
  g.fillRect(inset, U(0.465), W - 2 * inset, U(0.075));
  g.textAlign = 'center';
  g.textBaseline = 'alphabetic';
  g.fillStyle = '#ffffff';
  g.font = `500 ${U(0.043)}px ${NUM}`;
  g.fillText(info.code, W / 2, U(0.4565));
  g.fillStyle = C.ink;
  g.font = `600 ${U(0.04)}px ${FONT}`;
  g.fillText(info.name, W / 2, U(0.517), W - 4 * inset);
  // service grid
  const gy = U(0.58), gh = U(0.235), rows = 4, cols = 5, ch = gh / rows, cw = (W - 2 * inset) / cols;
  g.fillStyle = C.grid;
  g.fillRect(inset, gy, W - 2 * inset, gh);
  g.strokeStyle = C.gridLine;
  g.lineWidth = Math.max(1, k * 0.5);
  for (let i = 1; i < cols; i++) { g.beginPath(); g.moveTo(inset + i * cw, gy); g.lineTo(inset + i * cw, gy + gh); g.stroke(); }
  for (let j = 1; j < rows; j++) { g.beginPath(); g.moveTo(inset, gy + j * ch); g.lineTo(W - inset, gy + j * ch); g.stroke(); }
  g.fillStyle = C.ink;
  g.font = `700 ${U(0.045)}px ${NUM}`;
  info.services.slice(0, rows * cols).forEach((s, i) => g.fillText(s, inset + ((i % cols) + 0.5) * cw, gy + (Math.floor(i / cols) + 0.5) * ch + U(0.018), cw - 3 * k));
  // plate joints and the screws at their corners
  g.strokeStyle = 'rgba(6,14,22,0.75)';
  g.lineWidth = Math.max(1, k * 0.6);
  for (const y of [0.19, 0.405, 0.575, 0.82, 1.005]) { g.beginPath(); g.moveTo(0, U(y)); g.lineTo(W, U(y)); g.stroke(); }
  g.fillStyle = 'rgba(214,220,220,0.8)';
  for (const y of [0.41, 0.57, 0.585, 0.812, 0.83, 0.995, 1.015, 1.34]) for (const x of [0.018, TOTEM.bodyW - 0.018]) { g.beginPath(); g.arc(U(x), U(y), U(0.003), 0, Math.PI * 2); g.fill(); }
  // weather on the dark plates: chalking towards the top, dust lines over each joint
  const grd = g.createLinearGradient(0, U(0.82), 0, H);
  grd.addColorStop(0, 'rgba(160,176,184,0.10)');
  grd.addColorStop(1, 'rgba(160,176,184,0.02)');
  g.fillStyle = grd;
  g.fillRect(0, U(0.82), W, H - U(0.82));

  // fascia plate under the face rows: stop number and road in black capitals on white
  const py = BUS_SIGN_ROWS.plateY * k, ph = BUS_SIGN_ROWS.plateH * k;
  g.fillStyle = '#eceeeb';
  g.fillRect(0, py, W, ph);
  g.fillStyle = '#15171a';
  g.font = `700 ${ph * 0.66}px "DejaVu Sans Condensed", "Arial Narrow", "Helvetica Neue", Arial, sans-serif`;
  g.fillText(`B${info.code.slice(-2)} ${(info.road ?? info.name).toUpperCase()}`, W / 2, py + ph * 0.74, W - 10 * k);
}

/**
 * Route panel (layout from set3/bus_stop_sg/bus_stop_sg_05.jpg: a white sheet, a list of services
 * in two columns, each a number box with its text to the right). 333 x 512 units.
 */
export function drawBusInfoPanel(g: G2, info: BusStopInfo, k = 2) {
  const C = BUS_SIGN_COLORS;
  const W = 333 * k, H = 512 * k;
  const f = (px: number, wgt = 500, fam = FONT) => { g.font = `${wgt} ${px * k}px ${fam}`; };
  const text = (s: string, x: number, y: number, max?: number) => g.fillText(s, x * k, y * k, max ? max * k : undefined);
  g.fillStyle = '#fbfbf8';
  g.fillRect(0, 0, W, H);
  // header
  g.fillStyle = C.dark;
  g.fillRect(0, 0, W, 44 * k);
  g.fillStyle = C.pictBand;
  g.fillRect(0, 0, 44 * k, 44 * k);
  busPictogram(g, 22 * k, 22 * k, 24 * k, C.pict, C.pictBand);
  g.textAlign = 'left';
  g.textBaseline = 'alphabetic';
  g.fillStyle = '#ffffff';
  f(17, 600); text('Bus Services', 52, 21);
  f(7.5, 500, CJK); text('巴士服务', 52, 34);
  f(7.5); text('· Perkhidmatan Bas · பேருந்து சேவைகள்', 84, 34, 120);
  g.fillStyle = C.codeStrip;
  g.fillRect(238 * k, 6 * k, 88 * k, 16 * k);
  g.fillStyle = C.nameStrip;
  g.fillRect(238 * k, 22 * k, 88 * k, 16 * k);
  g.textAlign = 'center';
  g.fillStyle = '#ffffff';
  f(11.5, 500, NUM); text(info.code, 282, 18.2);
  g.fillStyle = C.ink;
  f(8.5, 600); text(info.name, 282, 33, 84);
  // "you are here" strip
  g.fillStyle = C.grid;
  g.fillRect(0, 44 * k, W, 13 * k);
  g.fillStyle = C.ink;
  g.textAlign = 'left';
  f(7, 600); text(`You are here: ${info.name}${info.road ? ', ' + info.road : ''}`, 8, 53.5, 200);
  g.textAlign = 'right';
  f(6.2); text(`${info.services.length} services call at this stop`, 325, 53.5);

  // services, in two columns when there are more than three
  const n = info.services.length, cols = n > 3 ? 2 : 1, per = Math.ceil(n / cols);
  const top = 62, bottom = 392, cw = (333 - 16 - (cols - 1) * 7) / cols, rh = Math.min(112, (bottom - top) / per);
  info.services.forEach((s, i) => {
    const r = busRoute(s, info.code);
    const x = 8 + Math.floor(i / per) * (cw + 7), y = top + (i % per) * rh;
    if ((i % per) % 2 === 0) { g.fillStyle = '#eef2f4'; g.fillRect(x * k, y * k, cw * k, (rh - 3) * k); }
    // number box (the grid's lime, as on the sign)
    g.fillStyle = C.grid;
    g.beginPath(); g.roundRect((x + 3) * k, (y + 4) * k, 37 * k, 21 * k, 2.5 * k); g.fill();
    g.fillStyle = C.ink;
    g.textAlign = 'center';
    f(14, 700, NUM); text(s, x + 21.5, y + 19.6, 34);
    g.textAlign = 'left';
    g.fillStyle = '#5b6468';
    f(5.2); text('To', x + 45, y + 10);
    g.fillStyle = C.ink;
    f(9.6, 600); text(r.to, x + 45, y + 20.5, cw - 50);
    // via line, wrapped to two lines
    g.fillStyle = '#2f3a3f';
    f(5.6);
    const words = ('via ' + r.next.slice(0, 5).join(', ')).split(' ');
    let lineTxt = '', ly = y + 33;
    for (const w of words) {
      if (g.measureText(lineTxt + w).width > (cw - 10) * k && lineTxt) { text(lineTxt, x + 4, ly); lineTxt = ''; ly += 7; if (ly > y + 41) break; }
      lineTxt += w + ' ';
    }
    if (ly <= y + 41) text(lineTxt, x + 4, ly);
    // route line: this stop, the next key points, the terminal
    if (rh > 78) {
      const pts = ['This stop', ...r.next.slice(0, 4), r.to], ly2 = y + 60, x0 = x + 14, x1 = x + cw - 16;
      g.strokeStyle = C.codeStrip;
      g.lineWidth = 2.2 * k;
      g.beginPath(); g.moveTo(x0 * k, ly2 * k); g.lineTo(x1 * k, ly2 * k); g.stroke();
      pts.forEach((p, j) => {
        const px = x0 + ((x1 - x0) * j) / (pts.length - 1);
        g.fillStyle = j === 0 ? '#d8262c' : '#ffffff';
        g.strokeStyle = j === 0 ? '#d8262c' : C.codeStrip;
        g.lineWidth = 1.2 * k;
        g.beginPath();
        if (j === pts.length - 1) g.rect((px - 2.6) * k, (ly2 - 2.6) * k, 5.2 * k, 5.2 * k); else g.arc(px * k, ly2 * k, 2.5 * k, 0, Math.PI * 2);
        g.fill(); g.stroke();
        g.fillStyle = j === 0 ? '#d8262c' : '#222a2e';
        g.textAlign = j === 0 ? 'left' : j === pts.length - 1 ? 'right' : 'center';
        f(4.5, j === 0 || j === pts.length - 1 ? 600 : 500);
        text(p, j === 0 ? px - 4 : j === pts.length - 1 ? px + 4 : px, j % 2 ? ly2 + 10.5 : ly2 - 6.5, 52);
      });
    }
    g.textAlign = 'left';
    g.fillStyle = '#3a4448';
    f(4.9, 500, NUM);
    const ty = y + rh - (rh > 78 ? 17 : 12);
    text(`First bus ${r.first}   Last bus ${r.last}`, x + 4, ty);
    text(`Every ${r.peak} min (peak), ${r.off} min`, x + 4, ty + 7.5, cw - 8);
    g.fillStyle = '#c9cfd2';
    g.fillRect(x * k, (y + rh - 2.6) * k, cw * k, 0.5 * k);
  });

  // fares, notes, code square
  const by = 398;
  g.fillStyle = C.dark;
  g.fillRect(8 * k, by * k, 150 * k, 11 * k);
  g.fillStyle = '#ffffff';
  f(6, 600); text('Fares from this stop (card)', 11, by + 8);
  const band = ['Up to 3.2 km', '3.3 – 6.2 km', '6.3 – 10.2 km', 'Over 10.2 km'], cents = [[119, 77, 52], [149, 92, 60], [176, 103, 65], [208, 112, 70]];
  g.fillStyle = '#5b6468';
  f(5); ['Adult', 'Senior', 'Student'].forEach((t, i) => text(t, 72 + i * 30, by + 19));
  band.forEach((b, i) => {
    const y = by + 28 + i * 9;
    if (i % 2 === 0) { g.fillStyle = '#eef2f4'; g.fillRect(8 * k, (y - 6.5) * k, 150 * k, 9 * k); }
    g.fillStyle = C.ink;
    f(5, 500, NUM); text(b, 11, y);
    cents[i].forEach((c, j) => text('$' + (c / 100).toFixed(2), 72 + j * 30, y));
  });
  g.fillStyle = '#5b6468';
  f(4.4); text('Cash fares are higher. Children under 0.9 m travel free with an adult.', 8, by + 68, 150);
  g.fillStyle = C.ink;
  f(6, 600); text('Good to know', 168, by + 8);
  f(5);
  ['Flag the bus early.', 'Have your card ready.', 'Board at the front, alight at the rear.', 'Give way to wheelchair users.', 'Times are a guide only.'].forEach((t, i) => {
    g.fillStyle = C.codeStrip; g.beginPath(); g.arc(170 * k, (by + 17.2 + i * 9) * k, 1.2 * k, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#2f3a3f'; text(t, 174, by + 19 + i * 9, 84);
  });
  // a square code: three finders and a field seeded by the stop code (not a real, scannable code)
  const qx = 268, qy = by + 2, qs = 54, nq = 25, cell = qs / nq;
  g.fillStyle = '#ffffff';
  g.fillRect((qx - 2) * k, (qy - 2) * k, (qs + 4) * k, (qs + 4) * k);
  g.fillStyle = '#111416';
  let hs = hash(info.code + 'q');
  for (let j = 0; j < nq; j++) for (let i = 0; i < nq; i++) {
    hs = (Math.imul(hs, 1664525) + 1013904223) >>> 0;
    const finder = (i < 7 && j < 7) || (i >= nq - 7 && j < 7) || (i < 7 && j >= nq - 7);
    if (!finder && hs > 2147483648) g.fillRect((qx + i * cell) * k, (qy + j * cell) * k, cell * k + 0.5, cell * k + 0.5);
  }
  for (const [fx, fy] of [[0, 0], [nq - 7, 0], [0, nq - 7]]) {
    g.fillStyle = '#111416'; g.fillRect((qx + fx * cell) * k, (qy + fy * cell) * k, 7 * cell * k, 7 * cell * k);
    g.fillStyle = '#ffffff'; g.fillRect((qx + (fx + 1) * cell) * k, (qy + (fy + 1) * cell) * k, 5 * cell * k, 5 * cell * k);
    g.fillStyle = '#111416'; g.fillRect((qx + (fx + 2) * cell) * k, (qy + (fy + 2) * cell) * k, 3 * cell * k, 3 * cell * k);
  }
  g.fillStyle = C.ink;
  g.textAlign = 'center';
  f(5.4, 600); text('Arrival times', qx + qs / 2, qy + qs + 9);
  g.fillStyle = '#5b6468';
  f(4.4); text('point a phone camera here', qx + qs / 2, qy + qs + 15.5);
  // footer
  g.fillStyle = '#dfe3e4';
  g.fillRect(0, 498 * k, W, 14 * k);
  g.fillStyle = '#4a5357';
  g.textAlign = 'left';
  f(4.3, 500, NUM); text(`Panel ${info.code}-A   Printed 07/2026   Routes and times may change without notice.`, 8, 507);
}

/** the sheet on the back of the totem's case: mostly bare, a service notice and a leaflet tucked low down (as photographed) */
export function drawBusNotices(g: G2, k = 2) {
  const W = 333 * k, H = 512 * k;
  const f = (px: number, wgt = 500) => { g.font = `${wgt} ${px * k}px ${FONT}`; };
  g.fillStyle = '#f4f3ee';
  g.fillRect(0, 0, W, H);
  // the notice: red header, two lines, a strip map and a small table
  const nx = 196, ny = 360, nw = 122, nh = 86;
  g.save();
  g.translate(nx * k, ny * k);
  g.rotate(-0.012);
  g.fillStyle = 'rgba(0,0,0,0.12)'; g.fillRect(1.5 * k, 1.5 * k, nw * k, nh * k);
  g.fillStyle = '#ffffff'; g.fillRect(0, 0, nw * k, nh * k);
  g.fillStyle = '#d2232a'; g.fillRect(4 * k, 5 * k, 70 * k, 14 * k);
  g.fillStyle = '#ffffff'; g.textAlign = 'left'; f(6.4, 700); g.fillText('SERVICE NOTICE', 7 * k, 15 * k);
  g.fillStyle = '#dfe3e4'; g.fillRect(78 * k, 5 * k, 40 * k, 14 * k);
  g.fillStyle = '#1b2420'; g.font = `700 ${9 * k}px ${NUM}`; g.fillText('147', 86 * k, 16 * k);
  f(4.2);
  ['Route change from Monday 20 July 2026', 'Buses skip two stops along Neil Rd during road works.', 'Board at the next stop, 200 m ahead.'].forEach((t, i) => g.fillText(t, 5 * k, (27 + i * 5.6) * k, (nw - 10) * k));
  g.strokeStyle = '#d2232a'; g.lineWidth = 1.2 * k;
  g.beginPath(); g.moveTo(10 * k, 54 * k); g.lineTo(26 * k, 50 * k); g.lineTo(40 * k, 60 * k); g.lineTo(52 * k, 56 * k); g.lineTo(52 * k, 74 * k); g.stroke();
  g.fillStyle = '#1b2420';
  for (const [px, py] of [[10, 54], [26, 50], [40, 60], [52, 56], [52, 74]]) { g.beginPath(); g.arc(px * k, py * k, 1.4 * k, 0, Math.PI * 2); g.fill(); }
  for (let r = 0; r < 6; r++) {
    g.fillStyle = r === 0 ? '#173a52' : r % 2 ? '#eef2f4' : '#ffffff';
    g.fillRect(62 * k, (46 + r * 5.4) * k, 56 * k, 5.4 * k);
    g.fillStyle = r === 0 ? '#ffffff' : '#3a4448';
    f(3.4);
    g.fillText(r === 0 ? 'Stop            Mon–Fri   Sat   Sun' : `0${5 + r}${r}1${r}     06${r}5   07${r}0   07${r}5`, 64 * k, (50 + r * 5.4) * k, 52 * k);
  }
  g.restore();
  // the leaflet: a green edge, a dense table, overlapping the notice
  g.save();
  g.translate(150 * k, 398 * k);
  g.rotate(0.02);
  g.fillStyle = 'rgba(0,0,0,0.12)'; g.fillRect(1.5 * k, 1.5 * k, 104 * k, 70 * k);
  g.fillStyle = '#fdfdf9'; g.fillRect(0, 0, 104 * k, 70 * k);
  g.fillStyle = '#5c9d2e'; g.fillRect(0, 0, 9 * k, 70 * k);
  g.fillStyle = '#ffffff'; g.save(); g.translate(6.4 * k, 66 * k); g.rotate(-Math.PI / 2); f(4.6, 700); g.fillText('Weekend timings 2026', 0, 0); g.restore();
  g.fillStyle = '#8a9296';
  for (let r = 0; r < 14; r++) for (let c2 = 0; c2 < 5; c2++) g.fillRect((14 + c2 * 17.5) * k, (6 + r * 4.4) * k, (8 + ((r * 7 + c2 * 3) % 6)) * k, 1.3 * k);
  g.fillStyle = '#5c9d2e'; g.beginPath(); g.arc(97 * k, 63 * k, 4 * k, 0, Math.PI * 2); g.fill();
  g.restore();
  // old tape marks where earlier notices hung
  g.fillStyle = 'rgba(196,186,150,0.35)';
  for (const [x, y] of [[40, 60], [150, 58], [42, 250], [152, 252]]) g.fillRect(x * k, y * k, 16 * k, 5 * k);
}

/** the public-service poster of the light box (tray return), as the game's shelter shows it */
export function drawBusPoster(g: G2, k = 3) {
  const W = 256 * k, H = 384 * k;
  g.fillStyle = '#f4f6f2';
  g.fillRect(0, 0, W, H);
  g.fillStyle = '#0d6b4a';
  g.fillRect(0, 0, W, 96 * k);
  g.fillStyle = '#ffffff';
  g.textAlign = 'center';
  g.font = `bold ${26 * k}px ${FONT}`;
  g.fillText('Return your tray', W / 2, 42 * k);
  g.font = `${18 * k}px ${FONT}`;
  g.fillText('Keep our tables clean', W / 2, 74 * k);
  g.fillStyle = '#1f73b7';
  g.fillRect(48 * k, 214 * k, 160 * k, 16 * k);
  g.fillStyle = '#ffffff';
  g.strokeStyle = '#1b2a36';
  g.lineWidth = 4 * k;
  g.beginPath(); g.arc(104 * k, 196 * k, 30 * k, 0, Math.PI); g.fill(); g.stroke();
  g.beginPath(); g.moveTo(74 * k, 196 * k); g.lineTo(134 * k, 196 * k); g.stroke();
  g.fillRect(150 * k, 160 * k, 34 * k, 50 * k); g.strokeRect(150 * k, 160 * k, 34 * k, 50 * k);
  g.strokeStyle = '#0d6b4a'; g.lineWidth = 8 * k;
  g.beginPath(); g.moveTo(W / 2, 246 * k); g.lineTo(W / 2, 286 * k); g.stroke();
  g.fillStyle = '#0d6b4a';
  g.beginPath(); g.moveTo(112 * k, 282 * k); g.lineTo(144 * k, 282 * k); g.lineTo(W / 2, 300 * k); g.fill();
  g.fillStyle = '#1b2a36';
  g.font = `bold ${22 * k}px ${CJK}`;
  g.fillText('请归还托盘', W / 2, 332 * k);
  g.font = `${13 * k}px ${FONT}`;
  g.fillText('Kembalikan dulang anda', W / 2, 356 * k);
  g.font = `${13 * k}px "Noto Sans Tamil", ${FONT}`;
  g.fillText('உங்கள் தட்டை திருப்பி வைக்கவும்', W / 2, 374 * k);
}

function faceTexture(w: number, h: number, draw: (g: G2) => void, weather = 1): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const g = c.getContext('2d')!;
  draw(g);
  // a printed sheet out of doors: a little sun fade and dust, the same on every face
  let s = 99;
  const r = () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296);
  const grd = g.createLinearGradient(0, 0, 0, h);
  grd.addColorStop(0, `rgba(120,112,98,${0.1 * weather})`);
  grd.addColorStop(0.25, `rgba(120,112,98,${0.02 * weather})`);
  grd.addColorStop(1, `rgba(120,112,98,${0.07 * weather})`);
  g.fillStyle = grd;
  g.fillRect(0, 0, w, h);
  for (let i = 0; i < 40; i++) { g.fillStyle = `rgba(96,90,80,${(0.02 + r() * 0.035) * weather})`; g.fillRect(r() * w, 0, 1 + r() * 3, h * (0.2 + r() * 0.8)); }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

let shared: { poster: THREE.MeshStandardMaterial; notices: THREE.MeshStandardMaterial } | null = null;

/**
 * The printed faces of one stop as plain quads in the shelter's frame: both faces of the totem
 * sign, the stop-name plate on the front fascia, the route panel (shelter case and totem case),
 * the notices on the back of the totem, both faces of the poster. One sampler per material; two
 * canvas textures belong to the stop (sign 512 x 1272, route panel 666 x 1024), two are shared by
 * every stop (poster, notices). setNight lights the poster and the cased sheets from behind.
 */
export function buildBusStopFaces(info: BusStopInfo, k0 = 2): { group: THREE.Group; setNight(night: boolean): void; setScale(k: number): void; dispose(): void } {
  const B = BUSSTOP, P = B.pole, K = TOTEM, R = BUS_SIGN_ROWS;
  const group = new THREE.Group();
  const signH = R.plateY + R.plateH + 2;
  // k: drawing scale of the stop's own two sheets (2 = full size; 1 = half, a quarter of the memory)
  let k = k0;
  let signTex = faceTexture(256 * k, signH * k, (g) => drawBusSignFace(g, info, k), 0.6);
  const sign = new THREE.MeshStandardMaterial({ map: signTex, roughness: 0.42 });
  let panelTex = faceTexture(333 * k, 512 * k, (g) => drawBusInfoPanel(g, info, k), 0.25);
  const panel = new THREE.MeshStandardMaterial({ map: panelTex, emissiveMap: panelTex, emissive: '#fff4e2', emissiveIntensity: 0, roughness: 0.55 });
  if (!shared) {
    const posterTex = faceTexture(768, 1152, (g) => drawBusPoster(g, 3));
    const noticeTex = faceTexture(666, 1024, (g) => drawBusNotices(g, 2), 0.2);
    shared = {
      poster: new THREE.MeshStandardMaterial({ map: posterTex, emissiveMap: posterTex, emissive: '#ffffff', emissiveIntensity: 0.06, roughness: 0.18 }),
      notices: new THREE.MeshStandardMaterial({ map: noticeTex, emissiveMap: noticeTex, emissive: '#fff4e2', emissiveIntensity: 0, roughness: 0.55 }),
    };
  }
  const { poster, notices } = shared;
  /** a quad w x h at (x, y, z) turned by `yaw` about the vertical; v0..v1: the rows of the texture it shows (0 = top) */
  const add = (w: number, h: number, mat2: THREE.Material, x: number, y: number, z: number, yaw: number, name: string, v0 = 0, v1 = 1) => {
    const geo = new THREE.PlaneGeometry(w, h);
    if (v0 !== 0 || v1 !== 1) {
      const uv = geo.attributes.uv;
      for (let i = 0; i < uv.count; i++) uv.setY(i, 1 - (v0 + (1 - uv.getY(i)) * (v1 - v0)));
    }
    const q = new THREE.Mesh(geo, mat2);
    q.position.set(x, y, z);
    q.rotation.y = yaw;
    q.name = name;
    q.userData.noShadow = true;
    group.add(q);
  };
  const faceV = R.face / signH;
  // totem: sign faces to +x and -x, the route panel in the case towards the shelter's far end
  // (+x, the side people walk up to), the notices on the other side
  for (const s of [1, -1]) add(K.bodyW, K.faceH, sign, P.x + s * (K.bodyD / 2 + 0.0012), K.H - 0.005 - K.faceH / 2, P.z, (s * Math.PI) / 2, 'busSignFace', 0, faceV);
  const caseY = K.caseY0 + K.caseH / 2;
  add(K.openW, K.openH, panel, P.x + K.caseD / 2 + 0.0015, caseY, P.z, Math.PI / 2, 'busInfoFace');
  add(K.openW, K.openH, notices, P.x - K.caseD / 2 - 0.0015, caseY, P.z, -Math.PI / 2, 'busNoticeFace');
  // stop-name plate on the front fascia, at the sign end (1.12 m x 0.14 m, tilted with the roof)
  {
    const slope = Math.atan2(B.yFront - B.yBack, 2.5), hd = B.depth / 2;
    const yTop = (B.yBack + B.yFront) / 2 + 0.07 + hd * Math.tan(slope);
    const geo = new THREE.PlaneGeometry(1.12, 0.14);
    const uv = geo.attributes.uv;
    const a = R.plateY / signH, b = (R.plateY + R.plateH) / signH;
    for (let i = 0; i < uv.count; i++) uv.setY(i, 1 - (a + (1 - uv.getY(i)) * (b - a)));
    const q = new THREE.Mesh(geo, sign);
    q.position.set(3.55, yTop - 0.076, hd + 0.0035);
    q.rotation.x = -slope;
    q.name = 'busNamePlate';
    q.userData.noShadow = true;
    group.add(q);
  }
  // shelter: the same route panel in the case on the rear screen, the poster both sides
  add(B.info.w, B.info.h, panel, B.info.x, B.info.y, B.colZ + 0.0635, 0, 'busInfoFace');
  add(B.ad.w - 0.14, B.ad.y1 - B.ad.y0 - 0.14, poster, B.ad.x, (B.ad.y0 + B.ad.y1) / 2, B.colZ + B.ad.d / 2 + 0.003, 0, 'busPosterFace');
  add(B.ad.w - 0.14, B.ad.y1 - B.ad.y0 - 0.14, poster, B.ad.x, (B.ad.y0 + B.ad.y1) / 2, B.colZ - B.ad.d / 2 - 0.003, Math.PI, 'busPosterFace');
  return {
    group,
    setNight: (night) => {
      poster.emissiveIntensity = night ? 0.5 : 0.06;
      panel.emissiveIntensity = night ? 0.2 : 0;
      notices.emissiveIntensity = night ? 0.2 : 0;
    },
    setScale: (k1) => {
      if (k1 === k) return;
      k = k1;
      const oldSign = signTex, oldPanel = panelTex;
      signTex = faceTexture(256 * k, signH * k, (g) => drawBusSignFace(g, info, k), 0.6);
      panelTex = faceTexture(333 * k, 512 * k, (g) => drawBusInfoPanel(g, info, k), 0.25);
      sign.map = signTex;
      panel.map = panelTex;
      panel.emissiveMap = panelTex;
      oldSign.dispose();
      oldPanel.dispose();
    },
    dispose: () => { signTex.dispose(); panelTex.dispose(); sign.dispose(); panel.dispose(); },
  };
}

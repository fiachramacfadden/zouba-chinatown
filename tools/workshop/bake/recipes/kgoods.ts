import type { BakedImage } from '../core';

// The goods atlas: 64 invented souvenir packs, 8 x 8 cells of 128 px. Each has its ground colour
// in the corners (box sides sample it), a motif, and a name band along the bottom quarter (the
// front of a lying box). Cards get a hanging slot. No real brand, logo or mascot is drawn.
const PAL = [['#c8202b', '#f6e7b0'], ['#0f5c4a', '#f2efe2'], ['#1c3f8f', '#ffffff'], ['#f1c232', '#3a1d0a'], ['#f08aa8', '#5a1230'], ['#6e3aa8', '#f4e9ff'], ['#111111', '#e8c15a'], ['#f4f1e8', '#b3161c'], ['#e9762b', '#fff4dd'], ['#3aa6c9', '#08324a'], ['#8a5a2b', '#f6e3c0'], ['#d9d2c2', '#27323a']];
const NAMES = ['SINGAPORE', 'CHINATOWN', '牛车水', '新加坡', 'LION CITY', 'PAGODA ST', 'I ♥ SG', 'KAYA', 'PANDAN', 'MAGNET', 'KEYCHAIN', '福', 'ORCHID', 'TEA', '茶', 'MILK CANDY', 'COCONUT', 'DURIAN', 'LUCKY', '吉祥'];

export function bake(): BakedImage[] {
  const S = 1024;
  const mk = () => { const c = document.createElement('canvas'); c.width = c.height = S; return c; };
  const a = mk(), n = mk(), o = mk();
  const g = a.getContext('2d')!;
  let seed = 7;
  const r = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296);
  for (let i = 0; i < 64; i++) {
    const x0 = (i % 8) * 128, y0 = Math.floor(i / 8) * 128;
    g.save();
    g.translate(x0, y0);
    g.beginPath(); g.rect(0, 0, 128, 128); g.clip();
    if (i === 63) { g.fillStyle = '#d8d8d4'; g.fillRect(0, 0, 128, 128); g.restore(); continue; }
    // as on the street: most hanging packs are a white card with a red or dark header and a small
    // coloured item; a minority are fully coloured boxes
    const plain = r() < 0.58;
    const pick = PAL[Math.floor(r() * PAL.length)];
    const bg = plain ? '#eeece4' : pick[0], fg = plain ? (r() < 0.6 ? '#b3161c' : pick[0] === '#f4f1e8' ? '#1c3f8f' : pick[0]) : pick[1];
    const [bg2] = PAL[Math.floor(r() * PAL.length)];
    g.fillStyle = bg; g.fillRect(0, 0, 128, 128);
    if (plain) { g.fillStyle = fg; g.fillRect(0, 0, 128, 18); }
    const motif = i % 10;
    g.fillStyle = fg; g.strokeStyle = fg; g.lineWidth = 3;
    const cx = 64, cy = 52;
    if (motif === 0) { // skyline
      for (let k = 0; k < 9; k++) { const h = 14 + r() * 44; g.fillRect(14 + k * 11, 86 - h, 9, h); }
    } else if (motif === 1) { // orchid
      for (let k = 0; k < 5; k++) { g.save(); g.translate(cx, cy); g.rotate((k / 5) * Math.PI * 2); g.beginPath(); g.ellipse(0, -18, 9, 20, 0, 0, Math.PI * 2); g.fill(); g.restore(); }
      g.fillStyle = bg2; g.beginPath(); g.arc(cx, cy, 7, 0, Math.PI * 2); g.fill();
    } else if (motif === 2) { // lantern
      g.beginPath(); g.ellipse(cx, cy, 26, 30, 0, 0, Math.PI * 2); g.fill();
      g.fillStyle = bg; for (let k = -2; k <= 2; k++) g.fillRect(cx + k * 9 - 1, cy - 28, 2, 56);
      g.fillStyle = fg; g.fillRect(cx - 12, cy - 36, 24, 7); g.fillRect(cx - 12, cy + 29, 24, 7); g.fillRect(cx - 1, cy + 36, 2, 12);
    } else if (motif === 3) { // fan
      g.beginPath(); g.moveTo(cx, cy + 30); g.arc(cx, cy + 30, 52, Math.PI * 1.15, Math.PI * 1.85); g.closePath(); g.fill();
      g.strokeStyle = bg; g.lineWidth = 1.5; for (let k = 0; k < 9; k++) { const t = Math.PI * (1.15 + (k / 8) * 0.7); g.beginPath(); g.moveTo(cx, cy + 30); g.lineTo(cx + Math.cos(t) * 52, cy + 30 + Math.sin(t) * 52); g.stroke(); }
    } else if (motif === 4) { // big character
      g.font = '700 70px "Noto Sans CJK SC", "Noto Sans SC", "WenQuanYi Zen Hei", sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillText(['福', '龙', '虎', '吉', '茶', '喜', '寿'][Math.floor(r() * 7)], cx, cy + 4);
    } else if (motif === 5) { // heart slogan
      g.font = '700 30px "DejaVu Sans", Arial, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillText('I', 30, cy); g.fillText('SG', 96, cy);
      g.fillStyle = '#e0222e'; g.font = '700 40px "DejaVu Sans", Arial, sans-serif'; g.fillText('♥', 58, cy + 2);
    } else if (motif === 6) { // round tin
      g.beginPath(); g.arc(cx, cy, 34, 0, Math.PI * 2); g.fill();
      g.strokeStyle = bg; g.lineWidth = 2; g.beginPath(); g.arc(cx, cy, 27, 0, Math.PI * 2); g.stroke();
      g.fillStyle = bg; g.font = '700 16px "DejaVu Sans", Arial, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('BALM', cx, cy);
    } else if (motif === 7) { // layered cake
      const cols = ['#e86a8a', '#f4f0e0', '#6dbb6a', '#f4f0e0', '#e86a8a', '#f4f0e0', '#6dbb6a'];
      cols.forEach((c, k) => { g.fillStyle = c; g.fillRect(28, 20 + k * 9, 72, 9); });
    } else if (motif === 8) { // spiky fruit
      g.beginPath(); for (let k = 0; k < 28; k++) { const t = (k / 28) * Math.PI * 2, rr = k % 2 ? 22 : 34; g.lineTo(cx + Math.cos(t) * rr, cy + Math.sin(t) * rr * 1.1); } g.closePath(); g.fill();
    } else { // chopsticks in a sleeve
      g.save(); g.translate(cx, cy); g.rotate(-0.5); g.fillRect(-46, -8, 92, 5); g.fillRect(-46, 4, 92, 5); g.fillStyle = bg2; g.fillRect(-18, -12, 36, 24); g.restore();
    }
    // name band: the front of a lying box
    g.fillStyle = fg; g.fillRect(0, 96, 128, 32);
    g.fillStyle = bg; g.font = '700 17px "DejaVu Sans Condensed", "Noto Sans CJK SC", "WenQuanYi Zen Hei", Arial, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText(NAMES[Math.floor(r() * NAMES.length)], 64, 113);
    // hanging slot and a price dot
    g.fillStyle = 'rgba(10,10,10,0.85)'; g.beginPath(); g.roundRect(54, 6, 20, 6, 3); g.fill();
    if (r() < 0.4) { g.fillStyle = '#f2d21c'; g.beginPath(); g.arc(108, 22, 11, 0, Math.PI * 2); g.fill(); g.fillStyle = '#111'; g.font = '700 11px "DejaVu Sans", Arial, sans-serif'; g.fillText('$' + (2 + Math.floor(r() * 8)), 108, 23); }
    // print border and a film of shelf dust
    g.strokeStyle = 'rgba(255,255,255,0.35)'; g.lineWidth = 2; g.strokeRect(6, 16, 116, 76);
    g.restore();
  }
  // cellophane glare and handling scuffs, differently on every pack
  const id = g.getImageData(0, 0, S, S);
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const k = (y * S + x) * 4;
    const h = Math.sin(x * 12.9898 + y * 78.233) * 43758.5453, nz = (h - Math.floor(h) - 0.5) * 8;
    const glare = Math.max(0, 1 - Math.abs(((x % 128) + (y % 128) * 0.6 - 70 - ((x >> 7) * 13) % 50) / 9)) * 16;
    const lum = id.data[k] * 0.3 + id.data[k + 1] * 0.59 + id.data[k + 2] * 0.11;
    for (let c = 0; c < 3; c++) id.data[k + c] = Math.min(255, Math.max(0, (id.data[k + c] * 0.8 + lum * 0.2) * 0.93 + nz + glare));
  }
  g.putImageData(id, 0, 0);
  const gn = n.getContext('2d')!; gn.fillStyle = 'rgb(128,128,255)'; gn.fillRect(0, 0, S, S);
  const go = o.getContext('2d')!; go.fillStyle = 'rgb(255,84,0)'; go.fillRect(0, 0, S, S);
  return [{ file: 'kgoods_a.webp', canvas: a, quality: 0.9 }, { file: 'kgoods_n.webp', canvas: n, quality: 0.9 }, { file: 'kgoods_o.webp', canvas: o, quality: 0.9 }];
}

import type { BakedImage } from '../core';
import { drawGoods, drawSoft, mk, sprite } from '../kioskArt';
import { KIOSK_PANELS, kioskLayout } from '../../../../src/game/objects/kiosk';

// The far levels of the kiosk: every wall and stand of stock painted flat, from the same layout
// the close-up level builds in 3D, so a kiosk does not change what it sells as it comes nearer.
// One 1024 albedo with alpha: walls are opaque, free-standing racks are cut-outs.
export function bake(): BakedImage[] {
  const A = drawGoods(), S = drawSoft();
  const c = mk(1024), g = c.getContext('2d')!;
  const items = kioskLayout();
  for (const p of KIOSK_PANELS) {
    const [rx, ry, rw, rh] = p.rect, ppm = rw / p.w;
    g.save();
    g.translate(rx, ry);
    g.beginPath(); g.rect(0, 0, rw, rh); g.clip();
    // panel metres (x from the centre, y up from the foot) -> pixels
    const X = (x: number) => (x + p.w / 2) * ppm, Y = (y: number) => rh - y * ppm;
    const box = (x0: number, y0: number, x1: number, y1: number, col: string) => { g.fillStyle = col; g.fillRect(X(x0), Y(y1), (x1 - x0) * ppm, (y1 - y0) * ppm); };
    const wall = '#cbc9be', peg = '#151517';
    g.shadowColor = 'transparent';
    if (p.id === 'back') {
      box(-9, -9, 9, 9, wall);
      for (let y = 0; y < p.h; y += 0.1) box(-9, y, 9, y + 0.012, '#8f8d84');
      box(-2.0, -0.1, -0.72, 1.54, peg); box(-0.63, 0.13, 0.63, 1.54, '#17161a'); box(0.72, 0.4, 1.5, 1.52, peg);
      for (let s = 0; s < 3; s++) box(1.545, 0.43 + s * 0.36 - 0.02, 2.0, 0.43 + s * 0.36, '#e4e2da');
    } else if (p.id === 'left') {
      box(-9, -9, 9, 9, wall);
      for (let y = 0; y < p.h; y += 0.1) box(-9, y + 0.08, 9, y + 0.092, '#8f8d84');
      for (const y of [1.71, 0.98]) box(-1.12, y - 0.008, 1.12, y + 0.008, '#b9bcc2');
      box(0.38, -0.5, 0.74, -0.2, '#a98456'); box(-0.2, -0.5, 0.16, -0.24, '#b08a5a');
    } else if (p.id === 'right') {
      box(-9, -9, 9, 9, wall); box(-0.425, 0.1, 0.425, 1.74, peg);
      for (let s = 0; s < 4; s++) box(-0.3 + s * 0.2 - 0.016, 0.28, -0.3 + s * 0.2 + 0.016, 1.68, '#d8d2c4');
    } else if (p.id === 'totes') {
      g.strokeStyle = '#b9bcc2'; g.lineWidth = 2; g.strokeRect(X(-0.62), Y(1.9), 1.24 * ppm, 1.5 * ppm);
      for (const sx of [-1, 1]) box(sx * 0.62 - 0.008, 0, sx * 0.62 + 0.008, 0.4, '#b9bcc2');
    } else if (p.id === 'spin') {
      box(-0.02, 0.02, 0.02, 1.8, '#2a2a2e'); box(-0.26, 0, 0.26, 0.035, '#232326'); box(-0.115, 0.5, 0.115, 1.8, '#2c2c30');
    } else if (p.id === 'rack') {
      for (const sx of [-1, 1]) { box(sx * 0.5 - 0.012, 0, sx * 0.5 + 0.012, 1.5, '#e6e4dc'); }
      for (const y of [0.2, 0.46, 0.72, 0.98]) box(-0.49, y - 0.075, 0.49, y - 0.03, '#eeece4');
      for (let s = 0; s < 3; s++) box(-0.49, 1.13 + s * 0.13, 0.49, 1.146 + s * 0.13, '#e6e4dc');
    } else if (p.id === 'table') {
      for (const sx of [-1, 1]) box(sx * 0.42 - 0.015, 0, sx * 0.42 + 0.015, 0.72, '#e2e0d8');
      box(-0.45, 0.72, 0.45, 0.75, '#c9c5b8');
      for (const sx of [-1, 1]) { g.fillStyle = '#b89a66'; g.beginPath(); g.moveTo(X(sx * 0.23 - 0.18), Y(0.75)); g.lineTo(X(sx * 0.23 + 0.18), Y(0.75)); g.lineTo(X(sx * 0.23 + 0.205), Y(0.88)); g.lineTo(X(sx * 0.23 - 0.205), Y(0.88)); g.fill(); }
    } else if (p.id === 'charms') {
      for (let r = 0; r < 3; r++) box(-0.48, 0.955 - r * 0.28, 0.48, 0.968 - r * 0.28, '#b9bcc2');
      for (const sx of [-1, 1]) box(sx * 0.48 - 0.005, 0.36, sx * 0.48 + 0.005, 1.0, '#b9bcc2');
    } else if (p.id === 'counter') {
      box(0.05, 0, 0.55, 0.87, '#dddbd2'); box(0.03, 0.87, 0.57, 0.9, '#bdb9ae'); box(0.13, 0.9, 0.43, 0.985, '#4c5a66');
      g.fillStyle = '#c22a25'; g.beginPath(); g.moveTo(X(-0.53), Y(0)); g.lineTo(X(-0.49), Y(0.45)); g.lineTo(X(-0.21), Y(0.45)); g.lineTo(X(-0.17), Y(0)); g.lineTo(X(-0.25), Y(0)); g.lineTo(X(-0.27), Y(0.3)); g.lineTo(X(-0.43), Y(0.3)); g.lineTo(X(-0.45), Y(0)); g.fill();
    }
    const inv = p.M.clone().invert();
    const list = items.filter((it) => it.panel === p.id).map((it) => {
      const e = inv.clone().multiply(it.M).elements;
      return { it, x: e[12], y: e[13], z: e[14], roll: Math.atan2(e[1], e[0]), sx: Math.hypot(e[0], e[1]), face: e[10] };
    }).filter((o) => o.face > 0.2 || o.it.f === 'plush' || o.it.f === 'lantern' || o.it.f === 'charm' || (o.it.f === 'fan' && (o.it.n ?? 1) < 0.5)).sort((a, b) => a.z - b.z);
    g.shadowColor = 'rgba(0,0,0,0.5)'; g.shadowBlur = p.cut ? 0 : 2.5; g.shadowOffsetY = p.cut ? 0 : 1.5;
    for (const o of list) {
      g.save();
      g.translate(X(o.x), Y(o.y));
      const free = o.it.f === 'plush' || o.it.f === 'lantern' || o.it.f === 'charm';
      g.rotate(free ? Math.max(-0.5, Math.min(0.5, -o.roll)) : -o.roll);
      g.scale(free ? 1 : Math.max(0.35, o.sx), 1);
      sprite(g, o.it, ppm, A, S);
      g.restore();
    }
    g.shadowColor = 'transparent';
    if (p.id === 'rack') for (const y of [0.2, 0.46, 0.72, 0.98]) box(-0.49, y - 0.075, 0.49, y - 0.045, '#eeece4');
    g.restore();
  }
  return [{ file: 'klod_a.webp', canvas: c, quality: 0.9 }];
}

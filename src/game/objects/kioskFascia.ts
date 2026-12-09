import * as THREE from 'three';
import { ObjectLod, type DetailObject } from './kit';
import { releaseAfterUpload } from '../gpuMemory';
import { addLit, KIOSK, KIOSK_SIGN, lit, signLit } from './kiosk';

/**
 * Fascia prints, one per kiosk (the baked "Nanyang Gift House" print in the `kiosk` atlas is the
 * eleventh, shown where no overlay is placed). Drawn once at run time into one 2048 x 1024 canvas,
 * two columns of five rows; each is a quad 3 mm in front of the kiosk's own sign.
 *
 * From the Pagoda St photographs of 2025-02-24 (01, 02): each kiosk's fascia is a printed panel in
 * one strong ground colour (red, maroon, orange-red, green, black) with a large white or yellow
 * name in a heavy sans, often italic, a line of goods below it ("Souvenir · Chocolate · Gift"),
 * sometimes a Chinese name in a box, a pale scroll or cloud motif in the corners, and the grime of
 * a few years outdoors: sun fade along the top, dark runs from the roof edge, scuffs. All names are
 * invented; no real shop, logo or mascot (the Merlion is a registered mark and is not drawn).
 */
export const FASCIAS = [
  { name: 'Lucky Pagoda Gifts', zh: '吉祥礼品', line: 'Souvenirs · Keychains · Magnets', bg: '#0e6a3c', bg2: '#0a4f2c', ink: '#ffffff', accent: '#f4c430', italic: true },
  { name: 'Red Lantern Souvenir', zh: '红灯笼纪念品', line: 'Gifts · Fans · Snacks', bg: '#7a1420', bg2: '#5a0d16', ink: '#ffffff', accent: '#e8b64a', italic: false },
  { name: 'Golden Fan Gift Shop', zh: '金扇礼品店', line: 'Souvenir · Chocolate · Gift', bg: '#cf4a1c', bg2: '#a8350f', ink: '#ffffff', accent: '#ffe08a', italic: true },
  { name: 'Chinatown Gift Corner', zh: '牛车水礼品', line: 'Magnets · T-shirts · Bags', bg: '#1c1b1b', bg2: '#0e0d0d', ink: '#ffd21f', accent: '#e23a2a', italic: false },
  { name: 'Fortune Star Souvenirs', zh: '福星纪念品', line: 'Keychains · Fans · Lucky Charms', bg: '#c3121c', bg2: '#94080f', ink: '#ffffff', accent: '#ffd34a', italic: true },
  { name: 'Merdeka Souvenir House', zh: '独立纪念品', line: 'Souvenir · Chocolate · Gift', bg: '#b0101a', bg2: '#7e0a12', ink: '#ffffff', accent: '#ffffff', italic: false },
  { name: 'Jade Garden Gifts', zh: '翠园礼品', line: 'Fans · Silk · Keychains', bg: '#0b5c55', bg2: '#06403b', ink: '#ffffff', accent: '#f0d27a', italic: true },
  { name: 'Ah Seng Trading', zh: '亚成贸易', line: 'Souvenirs · Snacks · Magnets', bg: '#e0a91d', bg2: '#b9860f', ink: '#6b0d0d', accent: '#6b0d0d', italic: false },
  { name: 'Double Happiness Gifts', zh: '双喜礼品', line: 'Lucky Charms · Lanterns · Fans', bg: '#a10f24', bg2: '#730a19', ink: '#ffe9a8', accent: '#ffe9a8', italic: true },
  { name: 'Lion City Keepsakes', zh: '狮城纪念品', line: 'T-shirts · Bags · Keychains', bg: '#1e5aa8', bg2: '#123f7a', ink: '#ffffff', accent: '#ffd84a', italic: false },
] as const;

const ROW = 204, H = 196;
/** cell of fascia i in the 2048 x 1024 canvas: [x, y, w, h] in pixels */
const cell = (i: number) => [(i % 2) * 1024, Math.floor(i / 2) * ROW + 4, 1024, H] as const;

let tex: THREE.CanvasTexture | null = null;
export function kioskFasciaTexture(): THREE.Texture {
  if (tex) return tex;
  const c = document.createElement('canvas');
  c.width = 2048;
  c.height = 1024;
  const g = c.getContext('2d')!;
  g.fillStyle = '#333';
  g.fillRect(0, 0, 2048, 1024);
  let seed = 7;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  FASCIAS.forEach((f, i) => {
    const [x0, y0] = cell(i);
    g.save();
    g.translate(x0, 0);
    g.beginPath();
    g.rect(0, y0, 1024, H);
    g.clip();
    // ground: printed vinyl, a little lighter at the middle where the floodlights fall
    const gr = g.createLinearGradient(0, y0, 0, y0 + H);
    gr.addColorStop(0, f.bg2);
    gr.addColorStop(0.45, f.bg);
    gr.addColorStop(1, f.bg2);
    g.fillStyle = gr;
    g.fillRect(0, y0, 1024, H);
    // pale scroll / cloud motif in the corners (printed, low contrast)
    g.globalAlpha = 0.13;
    g.strokeStyle = f.accent;
    g.lineWidth = 4;
    for (const [cx, dir] of [[40, 1], [984, -1]] as const)
      for (let k = 0; k < 3; k++) {
        g.beginPath();
        g.arc(cx + dir * k * 26, y0 + H - 30 - k * 18, 26 + k * 6, Math.PI * 0.9, Math.PI * 2.2);
        g.stroke();
      }
    g.globalAlpha = 1;
    // thin accent rule top and bottom
    g.fillStyle = f.accent;
    g.fillRect(0, y0 + 8, 1024, 4);
    g.fillRect(0, y0 + H - 12, 1024, 4);
    // Chinese name in a rounded box at the left
    const bx = 22, by = y0 + 34, bw = 150, bh = 112;
    g.fillStyle = f.accent;
    g.beginPath();
    g.roundRect(bx, by, bw, bh, 14);
    g.fill();
    g.fillStyle = f.bg2;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    const zh = f.zh;
    // two lines: 5 characters break 2 + 3 (纪念品 is one word), 6 as 3 + 3, 4 as 2 + 2
    const per = zh.length === 5 ? 2 : zh.length > 4 ? 3 : 2;
    const lines = [zh.slice(0, per), zh.slice(per)];
    g.font = `bold ${zh.length > 4 ? 40 : 46}px "Noto Sans SC","Noto Sans CJK SC","PingFang SC","Microsoft YaHei",sans-serif`;
    lines.forEach((l, k) => g.fillText(l, bx + bw / 2, by + bh / 2 + (k - 0.5) * 50));
    // the name: heavy sans, white with a dark offset shadow (the printed drop shadow on photo 01)
    g.textAlign = 'left';
    let size = 92;
    const font = (s: number) => `${f.italic ? 'italic ' : ''}900 ${s}px "Arial Black","Helvetica Neue",Arial,sans-serif`;
    g.font = font(size);
    while (g.measureText(f.name).width > 800 && size > 50) g.font = font((size -= 2));
    const tx = 196, ty = y0 + 86;
    g.fillStyle = 'rgba(0,0,0,0.45)';
    g.fillText(f.name, tx + 4, ty + 5);
    g.fillStyle = f.ink;
    g.fillText(f.name, tx, ty);
    // line of goods
    g.font = `600 32px "Helvetica Neue",Arial,sans-serif`;
    g.fillStyle = f.accent;
    g.fillText(f.line, tx + 4, y0 + 152);
    // weathering: sun fade along the top, runs from the roof edge, scuffs and dust
    const fade = g.createLinearGradient(0, y0, 0, y0 + 60);
    fade.addColorStop(0, 'rgba(255,250,235,0.16)');
    fade.addColorStop(1, 'rgba(255,250,235,0)');
    g.fillStyle = fade;
    g.fillRect(0, y0, 1024, 60);
    for (let k = 0; k < 26; k++) {
      const x = rnd() * 1024, len = 20 + rnd() * 90, w = 2 + rnd() * 6;
      const rg = g.createLinearGradient(0, y0, 0, y0 + len);
      rg.addColorStop(0, `rgba(30,26,20,${0.1 + rnd() * 0.18})`);
      rg.addColorStop(1, 'rgba(30,26,20,0)');
      g.fillStyle = rg;
      g.fillRect(x, y0, w, len);
    }
    for (let k = 0; k < 140; k++) {
      g.fillStyle = `rgba(${rnd() < 0.5 ? '255,255,255' : '20,16,12'},${0.04 + rnd() * 0.08})`;
      g.fillRect(rnd() * 1024, y0 + rnd() * H, 1 + rnd() * 3, 1 + rnd() * 2);
    }
    const dust = g.createLinearGradient(0, y0 + H - 40, 0, y0 + H);
    dust.addColorStop(0, 'rgba(60,55,45,0)');
    dust.addColorStop(1, 'rgba(60,55,45,0.22)');
    g.fillStyle = dust;
    g.fillRect(0, y0 + H - 40, 1024, 40);
    g.restore();
  });
  tex = new THREE.CanvasTexture(c);
  tex.generateMipmaps = true;
  releaseAfterUpload(tex);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

let mat: THREE.MeshStandardMaterial | null = null;
/**
 * Fascia i (0 .. FASCIAS.length - 1) as an object: one quad over the kiosk's sign plane, lit like
 * the baked print (signLit), so it brightens with the floodlights at night through the kiosk's
 * shared uniform. Three identical levels (the quad is all there is).
 */
export function buildKioskFascia(i: number): DetailObject {
  if (!mat) {
    mat = lit(new THREE.MeshStandardMaterial({ map: kioskFasciaTexture(), roughness: 0.42, metalness: 0, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));
    mat.name = 'obj:kioskFascia';
  }
  const [cx, cy, cw, ch] = cell(i % FASCIAS.length);
  const u0 = cx / 2048, u1 = (cx + cw) / 2048, v1 = 1 - cy / 1024, v0 = 1 - (cy + ch) / 1024;
  const w = (KIOSK.W + 0.1) / 2, h = 0.355, z = 0.003;
  const g = new THREE.BufferGeometry();
  const P = [[-w, -h], [w, -h], [w, h], [-w, h]].map(([x, y]) => new THREE.Vector3(x, y, z).applyMatrix4(KIOSK_SIGN));
  g.setAttribute('position', new THREE.Float32BufferAttribute(P.flatMap((p) => [p.x, p.y, p.z]), 3));
  const n = new THREE.Vector3(0, 0, 1).transformDirection(KIOSK_SIGN);
  g.setAttribute('normal', new THREE.Float32BufferAttribute([n, n, n, n].flatMap((p) => [p.x, p.y, p.z]), 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute([u0, v0, u1, v0, u1, v1, u0, v1], 2));
  g.setIndex([0, 1, 2, 0, 2, 3]);
  g.computeBoundingSphere();
  signLit(addLit(g));
  const lod = new ObjectLod([{ name: 'kioskFascia', geometry: g, material: mat, castShadow: false }]);
  return { lods: [lod, lod, lod], lodDistances: [12, 45], setNight() {} };
}

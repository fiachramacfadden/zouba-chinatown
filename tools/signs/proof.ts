import { SHOPS } from '../../src/game/shopfrontArt';
import { FACES, fontCss, loadShopSignFonts, type FaceId } from '../../src/game/signs/fonts';
import { paintFace, type FaceTex } from '../../src/game/signs/paint';
import { mainSign, secondarySigns, type SignSpec } from '../../src/game/signs/spec';

// Flat proofs of the sign faces (no 3D): proof.html?set=<name>. Each face is shown as its albedo
// and as a lit preview (the normal, roughness and metal maps under a raking lamp).
//   set=types   one or two faces of every sign type from real shop records
//   set=strip   the typeface comparison strips
//   set=shop&i=<SHOPS index>   every sign of one shop
const q = new URLSearchParams(location.search);
const out = document.getElementById('out')!;

function show(t: FaceTex, label: string, lit = true, px = 0) {
  const fig = document.createElement('figure');
  const cap = document.createElement('figcaption');
  cap.textContent = label;
  fig.appendChild(cap);
  const mk = (data: Uint8ClampedArray) => {
    const c = document.createElement('canvas');
    c.width = t.w; c.height = t.h;
    c.getContext('2d')!.putImageData(new ImageData(data as Uint8ClampedArray<ArrayBuffer>, t.w, t.h), 0, 0);
    if (px) c.style.width = px + 'px';
    fig.appendChild(c);
  };
  const a = new Uint8ClampedArray(t.albedo);
  for (let k = 3; k < a.length; k += 4) a[k] = 255;
  mk(a);
  if (lit && t.normal.length) {
    const o = new Uint8ClampedArray(a.length);
    const L = [-0.55, -0.6, 0.58], Hv = [-0.32, -0.35, 0.88];
    for (let k = 0; k < a.length; k += 4) {
      const nx = t.normal[k] / 127.5 - 1, ny = t.normal[k + 1] / 127.5 - 1, nz = t.normal[k + 2] / 127.5 - 1;
      const d = Math.max(0, nx * L[0] + ny * L[1] + nz * L[2]), ao = t.orm[k] / 255, r = t.orm[k + 1] / 255, m = t.orm[k + 2] / 255;
      const sp = Math.pow(Math.max(0, nx * Hv[0] + ny * Hv[1] + nz * Hv[2]), 4 + 120 * (1 - r) * (1 - r)) * (0.08 + 0.9 * m) * (1.2 - r);
      for (let c = 0; c < 3; c++) {
        const alb = Math.pow(a[k + c] / 255, 2.2);
        const v = alb * (0.25 * ao + d * 1.5) * (1 - m * 0.6) + sp * (m ? alb * 3 + 0.1 : 1);
        o[k + c] = Math.pow(Math.min(1, v), 1 / 2.2) * 255;
      }
      o[k + 3] = 255;
    }
    mk(o);
  }
  out.appendChild(fig);
}

const SIZE: Record<string, [number, number]> = { carved: [2.4, 0.75], fascia: [3.6, 0.62], lightbox: [3.6, 0.62], letters: [3.6, 0.7], vertical: [0.5, 1.9], pillar: [0.34, 1.5], valance: [3.6, 0.24], banner: [2.4, 0.7], small: [0.3, 0.42] };
const sizeOf = (s: SignSpec): [number, number] => (s.type === 'pillar' && s.variant === 'plaque' ? [0.3, 0.2] : s.type === 'small' && s.variant === 'stickers' ? [0.3, 0.3] : s.type === 'small' && s.variant === 'closed' ? [0.4, 0.28] : SIZE[s.type]);

(async () => {
  if (!(await loadShopSignFonts())) throw new Error('sign typefaces not loaded');
  const set = q.get('set') ?? 'types', ppm = +(q.get('ppm') ?? 300);
  if (set === 'strip') {
    const rows: [string, string, string, string[], FaceId[]][] = [
      ['traditional boards (kaishu, antique)', '#15110e', '#d9b25a', ['泰生藥行', '中華醫院', '東興', '李氏書室', '萬春藥行'], ['kaiTrad', 'antique', 'kai', 'song']],
      ['brush faces for simplified names', '#7a1712', '#f3cf6a', ['惠州会馆', '南洋老咖啡', '川苑酒家', '福满楼'], ['brush', 'kai', 'xing', 'wei']],
      ['modern signs (Hei, Song, display)', '#b3201c', '#ffe7a0', ['老成都', '爆鼎烧烤', '甜品屋', '蜜冰工坊'], ['hei', 'song', 'deco', 'kai']],
      ['English', '#efe9da', '#1d3f7a', ['TONG HENG', 'Confectionery', 'Medical Hall', 'Est. 1936'], ['gothic', 'cond', 'grot', 'serif', 'didot', 'roman', 'slab', 'script', 'script2']],
    ];
    for (const [title, bg, fg, texts, faces] of rows) {
      const c = document.createElement('canvas');
      const S = 54, W = 1560, H = 34 + faces.length * (S + 18);
      c.width = W; c.height = H;
      const g = c.getContext('2d')!;
      g.fillStyle = bg; g.fillRect(0, 0, W, H);
      g.fillStyle = '#9aa'; g.font = fontCss('cond', 20); g.fillText(title, 10, 22);
      faces.forEach((f, i) => {
        const y = 34 + i * (S + 18) + S * 0.82;
        g.fillStyle = '#9aa'; g.font = fontCss('cond', 18);
        g.fillText(`${f}: ${FACES[f].family.replace('ZBSign ', '')} = ${(FACES[f] as unknown as { upstream: string }).upstream.replace(/[-_].*/, '')}`, 10, y - S * 0.3);
        g.fillStyle = fg; g.font = fontCss(f, S);
        let x = 300;
        for (const t of texts) { g.fillText(t, x, y); x += g.measureText(t).width + 46; }
      });
      const fig = document.createElement('figure'); fig.appendChild(c); out.appendChild(fig);
    }
  } else if (set === 'shop') {
    const i = +(q.get('i') ?? 0), e = SHOPS[i];
    const main = mainSign(e, i * 5 + 1);
    const all = [...(main ? [main] : []), ...secondarySigns(e, main, i * 5 + 1, { hasAwning: true, hasWalkway: true, open: true })];
    for (const s of all) show(paintFace(s, ...sizeOf(s), { ppm, flatLetters: true }), `${s.type}/${s.variant} ${s.cnFace}/${s.enFace} age ${s.age.toFixed(2)}`);
  } else {
    const want = (q.get('t') ?? 'carved,fascia,lightbox,letters,vertical,pillar,valance,banner,small').split(',');
    const n = +(q.get('n') ?? 2), seen: Record<string, number> = {};
    const from = +(q.get('from') ?? 0);
    SHOPS.forEach((e, i) => {
      if (i < from) return;
      const main = mainSign(e, i * 5 + 1);
      const all = [...(main ? [main] : []), ...secondarySigns(e, main, i * 5 + 1, { hasAwning: true, hasWalkway: true, open: true })];
      for (const s of all) {
        const key = s.type + '/' + s.variant;
        if (!want.includes(s.type) || (seen[key] ?? 0) >= n) continue;
        seen[key] = (seen[key] ?? 0) + 1;
        show(paintFace(s, ...sizeOf(s), { ppm, flatLetters: true }), `#${i} ${key} ${s.cnFace}/${s.enFace} age ${s.age.toFixed(2)} ${s.rtl ? 'rtl' : ''}`);
      }
    });
  }
  (window as unknown as { __ready: boolean }).__ready = true;
})().catch((e) => { console.error(e); (window as unknown as { __error: string }).__error = String(e?.stack || e); });

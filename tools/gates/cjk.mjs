// CJK text gate (gate:cjk). Every Chinese character the game draws on a canvas must be a real glyph of a bundled
// CJK face (signs/cjk.ts), drawn true. The page's fillText / strokeText are wrapped before the game loads; for every
// draw whose text has a Han character the wrapper records the font, checks that the bundled face itself has each
// glyph (no system fallback), and copies the drawn text's box out of the canvas at once, beside a clean render of the
// same text in the same font. tools/gates/cjk_check.py then reads each copy (tesseract chi_sim when installed) or,
// failing that, compares its ink with the clean render (SSIM >= 0.9), at the canvas size and at about 24 px a glyph.
//
//   node tools/gates/cjk.mjs        (ZB_URL, ZB_SOFTWARE_GL as for the other gates); writes $ZB_OUT/gates/cjk/
//   then python3 tools/gates/cjk_check.py $ZB_OUT/gates/cjk     (run.sh cjk does both)
import { CHROME, ANGLE, url } from '../lib/env.mjs';
import puppeteer from 'puppeteer-core';
import fs from 'node:fs';
import path from 'node:path';

const OUT = path.join(process.env.ZB_OUT || 'out', 'gates', 'cjk');
fs.rmSync(OUT, { recursive: true, force: true });
fs.mkdirSync(OUT, { recursive: true });
const b = await puppeteer.launch({ executablePath: CHROME, headless: 'new', protocolTimeout: 600000, args: ['--mute-audio', ...ANGLE, '--window-size=1280,800'] });
const p = await b.newPage();
await p.setViewport({ width: 1280, height: 800 });
const errs = [];
p.on('pageerror', (e) => errs.push('PAGEERR ' + e.message));
await p.evaluateOnNewDocument(() => {
  const HAN = /[㐀-鿿]/;
  const rec = (window.__cjkDraws = []);
  const seen = new Map();
  const layers = new WeakMap();
  const wrap = (name) => {
    const orig = CanvasRenderingContext2D.prototype[name];
    CanvasRenderingContext2D.prototype[name] = function (text, x, y, maxW) {
      const r = orig.apply(this, arguments);
      try {
        const t = String(text);
        if (!HAN.test(t) || rec.length > 6000) return r;
        const spotKey = `${Math.round(x)},${Math.round(y)},${t}`;
        const again = layers.get(this.canvas)?.has(spotKey);
        const key = this.font + '|' + t;
        const n = seen.get(key) || 0;
        if (!again) {
          seen.set(key, n + 1);
          if (n >= 2) return r; // two places of each (font, text) are enough
        }
        const m = this.measureText(t);
        const T = this.getTransform();
        const sx = Math.hypot(T.a, T.b), sy = Math.hypot(T.c, T.d);
        const axis = Math.abs(T.b) < 1e-6 && Math.abs(T.c) < 1e-6 && T.a > 0 && T.d > 0;
        const x0 = x - m.actualBoundingBoxLeft, x1 = x + m.actualBoundingBoxRight, y0 = y - m.actualBoundingBoxAscent, y1 = y + m.actualBoundingBoxDescent;
        const px = parseFloat((this.font.match(/([\d.]+)px/) || [0, 0])[1]);
        const fam = this.font.replace(/^.*?px\s*/, '');
        const first = (fam.match(/^\s*("[^"]+"|'[^']+'|[^,]+)/) || [0, ''])[1].replace(/["']/g, '').trim();
        const item = { name, text: t, font: this.font, family: first, px: px * Math.min(sx, sy), canvas: [this.canvas.width, this.canvas.height], ink: typeof this[name === 'fillText' ? 'fillStyle' : 'strokeStyle'] === 'string' ? this[name === 'fillText' ? 'fillStyle' : 'strokeStyle'] : null, axis, maxW: maxW ?? null };
        if (axis && x1 > x0 && y1 > y0 && !maxW) {
          const pad = 2;
          const X0 = Math.max(0, Math.floor(T.a * x0 + T.e) - pad), Y0 = Math.max(0, Math.floor(T.d * y0 + T.f) - pad);
          const X1 = Math.min(this.canvas.width, Math.ceil(T.a * x1 + T.e) + pad), Y1 = Math.min(this.canvas.height, Math.ceil(T.d * y1 + T.f) + pad);
          if (X1 - X0 > 3 && Y1 - Y0 > 3 && (X1 - X0) * (Y1 - Y0) < 4e6) {
            const c1 = document.createElement('canvas');
            c1.width = X1 - X0;
            c1.height = Y1 - Y0;
            c1.getContext('2d').drawImage(this.canvas, X0, Y0, c1.width, c1.height, 0, 0, c1.width, c1.height);
            // the clean reference: the same text, font, size, alignment and transform, black on white
            const c2 = document.createElement('canvas');
            c2.width = c1.width;
            c2.height = c1.height;
            const g2 = c2.getContext('2d');
            g2.fillStyle = '#fff';
            g2.fillRect(0, 0, c2.width, c2.height);
            g2.setTransform(T.a, 0, 0, T.d, T.e - X0, T.f - Y0);
            g2.font = this.font;
            g2.textAlign = this.textAlign;
            g2.textBaseline = this.textBaseline;
            g2.direction = this.direction;
            g2.letterSpacing = this.letterSpacing;
            g2.fillStyle = '#000';
            g2.strokeStyle = '#000';
            g2.lineWidth = this.lineWidth;
            if (name === 'fillText') g2.fillText(t, x, y);
            else g2.strokeText(t, x, y);
            item.crop = c1.toDataURL('image/png');
            item.clean = c2.toDataURL('image/png');
          }
        }
        // lettering is often laid in layers (an outline, a shadow, then the fill): only the last layer drawn at a spot
        // is the text as it shows, so it replaces the earlier ones
        const spot = `${Math.round(x)},${Math.round(y)},${t}`;
        let spots = layers.get(this.canvas);
        if (!spots) layers.set(this.canvas, (spots = new Map()));
        const prev = spots.get(spot);
        if (prev !== undefined) rec[prev] = item;
        else {
          spots.set(spot, rec.length);
          rec.push(item);
        }
      } catch (e) {
        /* never break the game's own drawing */
      }
      return r;
    };
  };
  wrap('fillText');
  wrap('strokeText');
});
await p.goto(url('skipTitle'), { waitUntil: 'domcontentloaded' });
await p.waitForFunction('!!window.__zb && !!window.__prog', { timeout: 180000, polling: 250 });
await p.evaluate(() => window.__skipTitle && window.__skipTitle());
const t0 = Date.now();
while (Date.now() - t0 < 240000) {
  if (await p.evaluate(() => { const m = window.__zb?.getLoadState?.().marks || window.__zb?.loadMarks || {}; return !!(m.world && m.people && m.cars); }).catch(() => false)) break;
  await new Promise((r) => setTimeout(r, 500));
}
await new Promise((r) => setTimeout(r, 4000));
const draws = await p.evaluate(() => window.__cjkDraws);
await b.close();
// glyph coverage from the subset table, per character, the way the browser falls back: walking the font's families in
// order, each Han character must land in a bundled face that has it before it reaches a system face (a Latin bundled
// face first, with the CJK sans after it, is fine: its Han characters fall through to the sans)
const table = JSON.parse(fs.readFileSync(new URL('../../src/game/signs/fontTable.json', import.meta.url), 'utf8'));
// the interiors bundle their own faces (src/interiors/room/fontTable.json, "ZBRoom ..."), held to the same rule
const roomTable = JSON.parse(fs.readFileSync(new URL('../../src/interiors/room/fontTable.json', import.meta.url), 'utf8'));
const byFamily = new Map([...Object.values(table.faces), ...Object.values(roomTable.faces)].map((f) => [f.family, new Set(f.cover)]));
const LATIN_SYSTEM = /^(Georgia|Times New Roman|Times|Arial|Arial Narrow|Helvetica|Helvetica Neue|Avenir|Avenir Next|Avenir Next Condensed|Futura|Verdana|Impact|Courier New|Menlo|Inter)$/i;
const familiesOf = (font) => (font.match(/\d(?:\.\d+)?px\s*(.*)$/)?.[1] ?? '').split(',').map((f) => f.trim().replace(/^["']|["']$/g, '')).filter(Boolean);
const man = draws.map((d, i) => {
  const o = { ...d };
  const fams = familiesOf(d.font);
  const sys = new Set(), lacks = [];
  for (const ch of [...d.text].filter((c) => /[\u3400-\u9fff]/.test(c))) {
    let hit = false;
    for (const f of fams) {
      const cover = byFamily.get(f);
      if (cover?.has(ch)) { hit = true; break; }
      if (!cover && LATIN_SYSTEM.test(f)) continue; // no Han in it: the browser falls past it too
      if (!cover) { sys.add(f); hit = true; break; }
    }
    if (!hit) lacks.push(ch);
  }
  o.bundled = sys.size === 0;
  if (sys.size) o.family = [...sys].join(', ');
  o.missing = [...new Set(lacks)].join('');
  for (const k of ['crop', 'clean']) {
    if (!d[k]) continue;
    const f = `${String(i).padStart(4, '0')}_${k}.png`;
    fs.writeFileSync(path.join(OUT, f), Buffer.from(d[k].split(',')[1], 'base64'));
    o[k] = f;
  }
  return o;
});
fs.writeFileSync(path.join(OUT, 'draws.json'), JSON.stringify({ errors: errs, draws: man }, null, 1));
console.log(`cjk: ${man.length} CJK draws recorded (${man.filter((d) => d.crop).length} with crops) -> ${OUT}`);
// the reading check (OCR or SSIM): its exit code is the gate's
import { spawnSync } from 'node:child_process';
const chk = spawnSync('python3', [new URL('./cjk_check.py', import.meta.url).pathname, OUT], { stdio: 'inherit' });
process.exit(chk.status ?? 1);

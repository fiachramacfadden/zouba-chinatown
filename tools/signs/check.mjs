// Checks every sign text and prints which sign type each shop record gets.
//   node tools/signs/check.mjs [--list]
// Fails if a Chinese name mixes traditional and simplified characters, or if the face chosen for a
// line lacks one of its characters (the line would be drawn in a fallback face).
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createServer } from 'vite';
const here = path.dirname(fileURLToPath(import.meta.url));
const server = await createServer({ configFile: path.join(here, '../workshop/vite.config.ts'), logLevel: 'error', server: { middlewareMode: true }, appType: 'custom' });
const { SHOPS, TEMPLATE_COUNT } = await server.ssrLoadModule('/src/game/shopfrontArt.ts');
const { mainSign, secondarySigns, scriptOf } = await server.ssrLoadModule('/src/game/signs/spec.ts');
const { faceCovers } = await server.ssrLoadModule('/src/game/signs/fonts.ts');
let bad = 0;
const scripts = {}, types = {}, second = {}, faces = {};
const list = process.argv.includes('--list');
SHOPS.forEach((e, i) => {
  if (i < TEMPLATE_COUNT) return;
  const sc = scriptOf(e.cn);
  if (e.cn) scripts[sc] = (scripts[sc] ?? 0) + 1;
  if (sc === 'mixed') { bad++; console.log(`MIXED characters: SHOPS[${i}] ${e.cn}`); }
  const seed = i * 5 + 1;
  const m = mainSign(e, seed);
  const key = m ? m.type + (m.variant ? '/' + m.variant : '') : '(no name board)';
  types[key] = (types[key] ?? 0) + 1;
  const all = [...(m ? [m] : []), ...secondarySigns(e, m, seed, { hasAwning: (e.signMount ?? '').includes('awning'), hasWalkway: true, open: !!e.open })];
  for (const s of all) {
    if (s !== m) { const k = s.type + (s.variant ? '/' + s.variant : ''); second[k] = (second[k] ?? 0) + 1; }
    if (s.cn && !faceCovers(s.cnFace, s.cn)) { bad++; console.log(`NO GLYPH: SHOPS[${i}] ${s.cn} in ${s.cnFace}`); }
    if (s.en && !faceCovers(s.enFace, s.en + (s.sub ?? '')) && !/[㐀-鿿가-힯]/.test(s.en + (s.sub ?? ''))) { bad++; console.log(`NO GLYPH: SHOPS[${i}] ${s.en} in ${s.enFace}`); }
    if (s === m && s.cn) faces[s.cnFace] = (faces[s.cnFace] ?? 0) + 1;
    if (s === m && s.en) faces[s.enFace] = (faces[s.enFace] ?? 0) + 1;
  }
  if (list && m) console.log(`${i}\t${key}\t${m.script}${m.rtl ? ' rtl' : ''}\t${m.cnFace}/${m.enFace}\t${e.kind}\t${e.cn ?? ''}\t${e.en ?? ''}`);
});
const show = (t, o) => console.log(t + ': ' + Object.entries(o).sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k} ${v}`).join(', '));
console.log(`${SHOPS.length - TEMPLATE_COUNT} named shop records`);
show('Chinese names by character set', scripts);
show('main sign type', types);
show('further signs', second);
show('typeface of the main line', faces);
await server.close();
if (bad) { console.error(bad + ' problem(s)'); process.exit(1); }
console.log('ok');

// Writes docs/landmarks/MEASUREMENTS.md: every dimension of the hero temple as built
// (src/game/landmarks/hero/buddhaToothHero.ts) beside its reference value, how that value was
// obtained and its likely error.          npx tsx tools/landmarks/heroDims.ts [--json]
import fs from 'node:fs';
import { buildHeroTempleLocal } from '../../src/game/landmarks/hero/buddhaToothHero';

const b = buildHeroTempleLocal(30, 40, 0, { noBuild: true });
if (process.argv.includes('--json')) {
  console.log(JSON.stringify(b.dims));
  process.exit(0);
}

// Reference values. Methods:
//   P1  photo, Commons "Buddha Tooth Relic Temple, Singapore, 20240122 0832 2927" (2024-01-22, across South
//       Bridge Rd): pixels scaled by a man at the porch steps (1.72 m = 55 px); measured in the earlier pass,
//       docs/realism/LANDMARK_REFS.md. Error: +-2 px at the porch (+-6 cm), growing with height and depth
//       (perspective), taken as +-4 % of the height plus 0.2 m.
//   P2  photo, Commons "Buddha Tooth Relic Temple 14-05-2024(1)" (dusk, Maxwell side), ratios to the roof
//       pavilions' top; agrees with P1 within 5 %.
//   P3  photo, set5 "BTRTM as seen from Maxwell MRT entrance (2025) - img_01" (2025-03-02, CC BY 4.0), matched
//       camera (32.6 m from the porch front columns, pitched up 17.6 deg, iPhone 1x vertical fov 53.1 deg; no
//       EXIF, so the fov is assumed): heights from each feature's angle at its own depth. Agrees with P1 at the
//       porch (5.4 vs 5.6 m); above it P1, scaled at the porch, reads set-back faces low. Error +-1.5 m high up.
//   PUB published figure (docs/landmarks/REFS.md section 2), error as stated by the source.
//   YZ  Yingzao Fashi rule (1103) for the bracket module; error: the module grade chosen (one grade = 10 %).
//   TANG proportion of surviving Tang halls (Foguang Temple East Hall), +-15 %.
//   ASK Japanese Asuka-type temple tiles (the temple's tile type, Nara), maker's standard sizes, +-10 %.
//   EST estimate from the massing and the other measurements; error stated per row.
// "Model" is the value the code builds. "Diff" is model minus reference where a reference exists.
type Ref = { ref?: number; m: string; err: string };
const R: Record<string, Ref> = {
  'Mountain Gate porch: eave edge (tile top, mid-eave)': { ref: 5.6, m: 'P1', err: '+-0.3 m' },
  'Mountain Gate porch: ridge line (tile top)': { ref: 8.0, m: 'EST (P1: ridge behind the board, partly hidden)', err: '+-0.6 m' },
  'Mountain Gate porch: eave overhang beyond the column line': { ref: 2.1, m: 'TANG (overhang about 0.55 x column height)', err: '+-0.3 m' },
  'Drum tower (north): eave edge (tile top, mid-eave)': { ref: 10.2, m: 'P1 (P2 ratio 0.36 of 30.5 = 11.0)', err: '+-0.6 m' },
  'Drum tower (north): ridge line (tile top)': { ref: 11.7, m: 'P1', err: '+-0.6 m' },
  'Bell tower (south): eave edge (tile top, mid-eave)': { ref: 10.2, m: 'P1, mirrored', err: '+-0.6 m' },
  'Bell tower (south): ridge line (tile top)': { ref: 11.7, m: 'P1, mirrored', err: '+-0.6 m' },
  'North wing skirt eave: eave edge (tile top, mid-eave)': { ref: 16.8, m: 'P2 (0.55 x 30.5); P1 15.2 reads low (porch scale on a set-back face)', err: '+-1.0 m' },
  'South wing skirt eave: eave edge (tile top, mid-eave)': { ref: 15.2, m: 'P1', err: '+-0.8 m' },
  'Centre bay skirt eave: eave edge (tile top, mid-eave)': { ref: 15.2, m: 'P1 (same course as the wings)', err: '+-0.8 m' },
  'North wing top roof: eave edge (tile top, mid-eave)': { ref: 25.5, m: 'P3 (P2: 24.7; P1 23.0 reads low)', err: '+-1.5 m' },
  'North wing top roof: ridge line (tile top)': { ref: 26.7, m: 'P1 (P2: 0.84 x 30.5 = 25.6)', err: '+-1.3 m' },
  'South wing top roof: eave edge (tile top, mid-eave)': { ref: 23.0, m: 'P1', err: '+-1.1 m' },
  'South wing top roof: ridge line (tile top)': { ref: 26.7, m: 'P1', err: '+-1.3 m' },
  'Roof pavilion (north front): eave edge (tile top, mid-eave)': { ref: 32.0, m: 'P3 (P1 29.0 reads low)', err: '+-1.8 m' },
  'Roof pavilion (north front): ridge line (tile top)': { ref: 35.0, m: 'P3 (pavilion apex; P1 30.5 reads low)', err: '+-2.0 m' },
  'Spire: top (published 37.966 m)': { ref: 37.966, m: 'PUB (design institute project page)', err: '+-0.01 m' },
  'Balcony floor (white fascia top)': { ref: 20.5, m: 'P3 21.6 and P2 19.4, mean (P1 18.3 reads low)', err: '+-1.2 m' },
  'White fascia depth': { ref: 1.4, m: 'P1', err: '+-0.15 m' },
  'Upper block foot / tower balcony floor': { ref: 7.4, m: 'P3 (P1 "about 6 m" reads low; hall 8.2 m high inside, PUB)', err: '+-0.6 m' },
  'Width across the wings (column lines)': { ref: 24, m: 'P1 ("about 23-25 m")', err: '+-1.5 m' },
  'Porch width (column centres, outer)': { ref: 11.2, m: 'EST from P1 (porch about 12.4 m over the bases)', err: '+-0.6 m' },
  'Door studs per leaf': { ref: 45, m: 'EST: Tang plank doors carry 5 x 9 studs ("gilt bronze studs", PUB, count not published)', err: 'count unverified' },
  'Ground hall column height': { ref: 4.7, m: 'EST: porch column 4.1 m plus the porch step (P1)', err: '+-0.5 m' },
  'Bracket cai, main eaves': { ref: 0.165, m: 'YZ grade 5 (6.6 cun x 0.0312 m x 0.8 = 0.165 m) for a 5-bay hall', err: '+-10 %' },
  'Bracket cai, lesser eaves': { ref: 0.13, m: 'YZ grade 7 for lesser eaves', err: '+-10 %' },
  'Cap block (ludou) top': { ref: 0.352, m: 'YZ: 32 fen', err: 'rule' },
  'Cap block height': { ref: 0.22, m: 'YZ: 20 fen (ear 8, flat 4, bowl 8)', err: 'rule' },
  'Wall arm (nidao gong) length': { ref: 0.682, m: 'YZ: 62 fen', err: 'rule' },
  'Long arm (man gong) length': { ref: 1.012, m: 'YZ: 92 fen', err: 'rule' },
  'End arm (ling gong) length': { ref: 0.792, m: 'YZ: 72 fen', err: 'rule' },
  'Small block (sandou) width': { ref: 0.176, m: 'YZ: 16 fen', err: 'rule' },
  'Cover tile diameter': { ref: 0.16, m: 'ASK (Asuka-type maru-gawara)', err: '+-0.02 m' },
  'Tile row pitch': { ref: 0.3, m: 'ASK', err: '+-0.03 m' },
  'Tile course': { ref: 0.25, m: 'ASK', err: '+-0.03 m' },
  'End disc diameter': { ref: 0.17, m: 'ASK; Tang discs 11.7-14 cm (REFS 4.4) are smaller', err: '+-0.02 m' },
  'Chiwei height (wing ridges)': { ref: 1.9, m: 'EST: about 2.4 x the ridge body, as Toshodai-ji (REFS 4.5)', err: '+-0.4 m' },
  'Column entasis: top diameter / foot': { ref: 0.86, m: 'TANG (suozhu: upper third tapered)', err: '+-0.04' },
  'Column base lotus petals': { ref: 16, m: 'TANG (inverted-lotus bases)', err: 'count unverified' },
  'Window bar pitch': { ref: 0.09, m: 'TANG (zhiling windows)', err: '+-0.02 m' },
  'Steps: number': { ref: 3, m: 'P1 (three steps to the porch platform)', err: 'count' },
  'Podium (granite) height': { ref: 0.75, m: 'P1 (three steps of 0.25 m)', err: '+-0.08 m' },
};
const fmt = (v: number) => (Math.abs(v) >= 100 ? v.toFixed(0) : v.toFixed(3).replace(/0+$/, '').replace(/\.$/, ''));
let rows = '';
let n = 0, withRef = 0, within = 0;
for (const d of b.dims) {
  const r = R[d.item];
  const m = r?.m ?? (d.item.includes('bracket') ? 'YZ (from the cai)' : d.item.includes(': ') ? 'EST (fitted: column top + bracket set + rafters, see the method)' : 'EST');
  const err = r?.err ?? (d.unit === 'count' ? 'count' : d.unit === 'ratio' ? '+-15 %' : '+-15 %');
  let diff = '';
  if (r?.ref !== undefined) {
    withRef++;
    const dv = d.value - r.ref;
    diff = (dv >= 0 ? '+' : '') + fmt(dv);
    const e = parseFloat((r.err.match(/[\d.]+/) ?? ['0'])[0]);
    if (r.err.includes('%') ? Math.abs(dv) <= (e / 100) * r.ref + 1e-6 : Math.abs(dv) <= e + 1e-6) within++;
  }
  rows += `| ${++n} | ${d.item} | ${r?.ref !== undefined ? fmt(r.ref) : ''} | ${fmt(d.value)} ${d.unit === 'm' ? '' : d.unit} | ${diff} | ${m} | ${err} |\n`;
}
const md = `# Buddha Tooth Relic Temple: measurements

${n} dimensions of the hero model as built, beside the reference value where one exists, with the method
and its likely error. Written by \`npx tsx tools/landmarks/heroDims.ts\` from the model's own numbers
(\`src/game/landmarks/hero/buddhaToothHero.ts\`), so the "Model" column cannot drift from the code.
Heights are above the pavement in front of the forecourt; plan sizes in metres.

${withRef} rows have a reference; ${within} of them are inside the stated error. The heights with a P1
reference are the values the massing was fitted to, so their agreement shows the fit, not an independent
check; the independent checks are the P2 ratios quoted beside them and the published spire height.

**Methods.** P1: photograph Commons "Buddha Tooth Relic Temple, Singapore, 20240122 0832 2927" (2024-01-22,
across South Bridge Rd), pixels scaled by a man at the porch steps (1.72 m = 55 px), measured in the earlier
pass (\`docs/realism/LANDMARK_REFS.md\`); error +-2 px at the porch, growing with height and depth, taken as
+-4 % of the height plus 0.2 m. P2: Commons "Buddha Tooth Relic Temple 14-05-2024(1)" (dusk, from the
Maxwell side), heights as fractions of the roof pavilions' top. P3: set5 "BTRTM as seen from Maxwell MRT
entrance (2025) - img_01" (2025-03-02), matched camera, each feature's height from its angle at its own
depth (fov assumed: no EXIF); +-1.5 m high up. P1 and P3 agree at the porch; above it P1 (scaled at the
porch) reads every set-back face low, and P2 and P3 both put the upper levels 1.5-3 m higher. PUB: published
figure (\`docs/landmarks/REFS.md\` section 2). YZ: Yingzao Fashi (1103) rule from the chosen module (cai);
one module grade = 10 %. TANG: proportions of surviving Tang halls (Foguang Temple East Hall), +-15 %.
ASK: Japanese Asuka-type temple tiles (the temple's tiles are from Nara), +-10 %. EST: estimate from the
massing and the other measurements. Where a roof's eave edge has no row of its own it was not measured:
it follows from the column top, the bracket set (YZ) and the roof's section (fitted, \`fitRoof\` in roof.ts).

**2026-12-09 pass.** The set5 photographs (origin/refs-lookonly) were opened; P3 was measured from them and
the massing raised: hall storey 6.6 m (was 5.6), upper storeys 4.2 + 4.4 m (were 3.7 + 3.9), pagoda storeys
lowered so the spire still ends at the published 37.97 m. The P3 camera is a single-photo solve with an
assumed lens: a second matched photograph (img_05, the 2024-05-14 dusk set) should pin the upper heights.
Rows marked EST are the first to re-measure.

| # | Item | Reference | Model | Diff | Method | Error |
|---|---|---|---|---|---|---|
${rows}`;
fs.writeFileSync('docs/landmarks/MEASUREMENTS.md', md);
console.log(`${n} rows, ${withRef} with a reference, ${within} within error`);

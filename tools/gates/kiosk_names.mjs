// Kiosk names: every Pagoda/Trengganu/Sago St kiosk carries its own fascia (objects/kioskFascia.ts). Fails if a
// name is repeated while another is unused, or if two kiosks within 60 m share a name.
//   node tools/gates/kiosk_names.mjs        (ZB_SOFTWARE_GL=1 for SwiftShader)
import { CHROME, ANGLE, url } from '../lib/env.mjs';
import puppeteer from 'puppeteer-core';

const b = await puppeteer.launch({ executablePath: CHROME, headless: 'new', protocolTimeout: 240000, args: ['--mute-audio', ...ANGLE] });
let fail = 0;
try {
  const p = await b.newPage();
  await p.goto(url('skipTitle&heroObjects=1'), { waitUntil: 'domcontentloaded' });
  await p.waitForFunction('!!window.__heroKiosks && window.__heroKiosks.kiosks > 0', { timeout: 180000, polling: 500 });
  const st = await p.evaluate(() => window.__heroKiosks);
  const used = st.names.map((x) => x ?? 0);
  const nNames = Math.max(used.length, 1);
  const unused = used.filter((x) => !x).length + Math.max(0, (st.nNames ?? nNames) - used.length);
  const maxUse = Math.max(...used);
  console.log(`kiosks ${st.kiosks}, names used ${used.filter(Boolean).length}, most uses of one name ${maxUse}`);
  if (maxUse > 1 && unused > 0) { console.log('FAIL a name is repeated while another is unused'); fail++; }
  if (st.near?.length) { console.log('FAIL same name within 60 m:', st.near.slice(0, 5).join('; ')); fail++; }
} finally {
  await b.close();
}
console.log(fail ? 'FAIL kiosk_names' : 'ALL PASSED');
process.exit(fail ? 1 : 0);

// One screenshot after a scripted set of actions. Headless, muted.
//   node tools/shots/shot.mjs <out.png> [wait ms=14000] [actions]
// actions, separated by ';':  Enter | KeyF (a key press) | hold:KeyW/2000 | wait:1500 | click:640/400 |
//   eval:<js run in the page>.   ZB_QUERY sets the page query (e.g. skipTitle&gfx=low).
import { CHROME, ANGLE, url } from '../lib/env.mjs';
import puppeteer from 'puppeteer-core';
const [,, out, waitMs='14000', actions=''] = process.argv;
const b = await puppeteer.launch({ executablePath: CHROME, headless: 'new', args: ['--mute-audio', ...ANGLE,'--enable-gpu','--ignore-gpu-blocklist','--window-size=1280,800'] });
const p = await b.newPage();
await p.setViewport({ width: 1280, height: 800 });
const logs = [];
p.on('console', m => { if (['error','warning'].includes(m.type())) logs.push(m.type()+': '+m.text().slice(0,200)); });
p.on('pageerror', e => logs.push('PAGEERR: '+e.message.slice(0,300)));
await p.goto(url(process.env.ZB_QUERY || ''), { waitUntil: 'domcontentloaded' });
await new Promise(r => setTimeout(r, +waitMs));
// click through any start screen
for (const a of actions.split(';').filter(Boolean)) {
  if (a.startsWith('eval:')) { await p.evaluate(a.slice(5)); }
  else if (a.startsWith('wait:')) await new Promise(r => setTimeout(r, +a.slice(5)));
  else if (a.startsWith('hold:')) { const [k, ms] = a.slice(5).split('/'); await p.keyboard.down(k); await new Promise(r=>setTimeout(r,+ms)); await p.keyboard.up(k); }
  else if (a.startsWith('click:')) { const [x,y]=a.slice(6).split('/'); await p.mouse.click(+x,+y); }
  else await p.keyboard.press(a);
}
await p.screenshot({ path: out });
console.log(logs.slice(0,25).join('\n'));
await b.close();

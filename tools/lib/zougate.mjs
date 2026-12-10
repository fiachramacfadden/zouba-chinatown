// The start gate, shared by the gates: a new player starts frozen, and 黄老师's opening card asks them
// to hold Space and say 走 (Gemini scores it). Test servers run without a working Gemini key, so the
// card must offer its fallback, "Press Enter to walk anyway", and Enter must then open walking.
// Call it with her opening card on screen.
const W = (ms) => new Promise((r) => setTimeout(r, ms));
const playerXZ = `(() => { const q = window.__zb.playerPos; return [q.x, q.z]; })()`;

export async function zouGate({ p, ev, ok }) {
  const a = await ev(playerXZ);
  await p.keyboard.down('KeyW');
  await W(1500);
  await p.keyboard.up('KeyW');
  const b = await ev(playerXZ);
  const d = Math.hypot(b[0] - a[0], b[1] - a[1]);
  ok(d < 0.3, `frozen at the start: W does not walk before 走 is said (${d.toFixed(2)} m)`);
  ok(await ev(`!!document.getElementById('opening-card') && !document.getElementById('head-card')`), 'her card stays up while frozen (no second card over the player)');
  ok(await ev(`/Say\\s*走/.test(document.querySelector('#opening-card .zb-note')?.innerText ?? '') && !!document.querySelector('#opening-card [data-gate]')`), 'her card asks you to say 走');
  const up = () => p.waitForFunction(`!!document.getElementById('say-gate-anyway')`, { timeout: 8000, polling: 250 }).then(() => true, () => false);
  let anyway = await up();
  // Gemini looked available: try with the test browser's microphone (silent, or none) up to three times
  for (let i = 0; i < 3 && !anyway; i++) {
    await p.keyboard.down('Space');
    await W(1000);
    await p.keyboard.up('Space');
    anyway = await up();
  }
  const label = await ev(`document.getElementById('say-gate-anyway')?.innerText ?? ''`);
  ok(anyway && /Press Enter to walk anyway/.test(label), `no voice check on this server: the card offers "Press Enter to walk anyway" (${JSON.stringify(label)}, gate ${await ev(`document.querySelector('#opening-card [data-gate]')?.dataset.gate ?? null`)})`);
  await p.keyboard.press('Enter');
  const learned = await p.waitForFunction(`window.__prog.getBadges().some((b) => b.id === 'zou') && !document.getElementById('opening-card')`, { timeout: 8000, polling: 250 }).then(() => true, () => false);
  ok(learned, 'Enter: walking opens, 走 learned, her card closes');
  await W(400);
}

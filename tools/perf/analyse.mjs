export function pct(a, q) { if (!a.length) return 0; const s = [...a].sort((x, y) => x - y); return s[Math.min(s.length - 1, Math.floor(q * s.length))]; }
export function analyse(name, F) {
  if (F.length < 10) return { name, n: F.length };
  const dts = F.slice(1).map((f) => f.dt);
  const mean = dts.reduce((a, x) => a + x, 0) / dts.length;
  const long = F.filter((f, i) => i > 0 && f.dt > 33.4);
  // attribute long frames: the biggest timed section, or counters
  const cause = {};
  for (const f of long) {
    const top = Object.entries(f.sec).sort((a, b) => b[1] - a[1])[0];
    let why = top && top[1] > 8 ? top[0] : f.work > 20 ? 'frameWork' : f.lt > 20 ? 'longTaskOutsideFrame' : 'gpu/other';
    if (f.prog > 0) why = 'shaderCompile+' + why;
    else if (f.tex > 2) why = 'texUpload+' + why;
    if (f.heap && F[F.indexOf(f) - 1]?.heap - f.heap > 2e6) why = 'GC+' + why;
    cause[why] = (cause[why] || 0) + 1;
  }
  // player world step vs dt: non-monotonic speed (speed flips > 35% against both neighbours) and jumps
  const sp = [], cs = [];
  for (let i = 1; i < F.length; i++) {
    const a = F[i - 1], c = F[i];
    const dt = Math.max(1, c.dt) / 1000;
    let d;
    if (c.bus && a.bus) {
      // in the bus frame (what matters for riding): player relative to the bus
      const loc = (f) => { const dx = f.p[0] - f.bus[0], dz = f.p[2] - f.bus[2], h = f.bus[3]; return [dx * Math.cos(h) - dz * Math.sin(h), f.p[1] - f.bus[1], dx * Math.sin(h) + dz * Math.cos(h)]; };
      const la = loc(a), lc = loc(c);
      d = Math.hypot(lc[0] - la[0], lc[2] - la[2]);
    } else d = Math.hypot(c.p[0] - a.p[0], c.p[2] - a.p[2]);
    sp.push(d / dt);
    let dc;
    if (c.bus && a.bus) {
      const loc = (f) => { const dx = f.c[0] - f.bus[0], dz = f.c[2] - f.bus[2], h = f.bus[3]; return [dx * Math.cos(h) - dz * Math.sin(h), f.c[1] - f.bus[1], dx * Math.sin(h) + dz * Math.cos(h)]; };
      const la = loc(a), lc = loc(c);
      dc = Math.hypot(lc[0] - la[0], lc[1] - la[1], lc[2] - la[2]);
    } else dc = Math.hypot(c.c[0] - a.c[0], c.c[1] - a.c[1], c.c[2] - a.c[2]);
    cs.push(dc / dt);
  }
  const flips = (s, minV) => {
    let n = 0;
    for (let i = 1; i < s.length - 1; i++) {
      const m = (s[i - 1] + s[i + 1]) / 2;
      if (m < minV && s[i] < minV) continue;
      if (Math.abs(s[i] - m) > 0.35 * Math.max(m, minV)) n++;
    }
    return n;
  };
  const jumps = F.slice(1).filter((f, i) => { const a = F[i]; const d = Math.hypot(f.p[0] - a.p[0], f.p[2] - a.p[2]); const vmax = f.bus ? 16 : f.veh ? 40 : 10; return d > vmax * Math.max(f.dt, 16) / 1000 + 0.15; }).length;
  const yjumps = F.slice(1).filter((f, i) => Math.abs(f.p[1] - F[i].p[1]) > 0.12 && !f.veh).length;
  // screen-space shake of the player's chest: |second difference| in px (pure smooth motion = 0)
  const acc = [];
  for (let i = 2; i < F.length; i++) acc.push(Math.hypot(F[i].s[0] - 2 * F[i - 1].s[0] + F[i - 2].s[0], F[i].s[1] - 2 * F[i - 1].s[1] + F[i - 2].s[1]));
  const accIn = acc.filter((x) => x < 400);
  // clip weight pops (> 0.25 in one frame)
  let pops = 0;
  for (let i = 1; i < F.length; i++) for (let k = 0; k < 3; k++) if (F[i].w[k] >= 0 && Math.abs(F[i].w[k] - F[i - 1].w[k]) > 0.25) pops++;
  // step evenness: per-frame world displacement of the player and of the camera, frame to frame, while the
  // motion is steady (the display ticks evenly, so even motion means equal steps); p95 of the relative change
  const stepJ = (get) => {
    const out = [];
    for (let i = 2; i < F.length; i++) {
      const a = get(F[i - 2]), b = get(F[i - 1]), c = get(F[i]);
      const d1 = Math.hypot(b[0] - a[0], b[2] - a[2]), d2 = Math.hypot(c[0] - b[0], c[2] - b[2]);
      if (d1 < 0.01 || d2 < 0.01 || Math.abs(F[i].spd - F[i - 1].spd) > 0.02 || F[i].loco !== F[i - 1].loco) continue;
      out.push(Math.abs(d2 - d1) / ((d1 + d2) / 2));
    }
    return out;
  };
  const pj = stepJ((f) => f.p), cj = stepJ((f) => f.c);
  // pace: per-frame step divided by that frame's own interval (uneven frames must give proportionally uneven
  // steps; anything else is judder): p95 relative change of step/dt
  const velJ = (get) => {
    const out = [];
    for (let i = 2; i < F.length; i++) {
      const a = get(F[i - 2]), b = get(F[i - 1]), c = get(F[i]);
      const d1 = Math.hypot(b[0] - a[0], b[2] - a[2]) / F[i - 1].dt, d2 = Math.hypot(c[0] - b[0], c[2] - b[2]) / F[i].dt;
      if (d1 * 16.7 < 0.02 || d2 * 16.7 < 0.02 || Math.abs(F[i].spd - F[i - 1].spd) > 0.02 || F[i].loco !== F[i - 1].loco || F[i].bus || F[i].dt > 60) continue;
      out.push(Math.abs(d2 - d1) / ((d1 + d2) / 2));
    }
    return out;
  };
  const pv = velJ((f) => f.p), cv = velJ((f) => f.c);
  let visFlips = 0;
  for (let i = 1; i < F.length; i++) if (F[i].vis !== F[i - 1].vis) visFlips++;
  let locoSw = 0;
  for (let i = 1; i < F.length; i++) if (F[i].loco !== F[i - 1].loco) locoSw++;
  return {
    name, n: F.length, fps: +(1000 / mean).toFixed(1), p50: +pct(dts, 0.5).toFixed(1), p95: +pct(dts, 0.95).toFixed(1), p99: +pct(dts, 0.99).toFixed(1), max: +Math.max(...dts).toFixed(1),
    long33: long.length, long50: dts.filter((x) => x > 50).length, causes: cause,
    playerSpeedFlips: flips(sp, 0.3), camSpeedFlips: flips(cs, 0.3), playerJumps: jumps, playerYJumps: yjumps,
    screenShakeP95: +pct(accIn, 0.95).toFixed(2), screenShakeMax: +Math.max(0, ...accIn).toFixed(1), screenShake3px: accIn.filter((x) => x > 3).length,
    playerStepJitterP95: +(pct(pj, 0.95) * 100).toFixed(1), camStepJitterP95: +(pct(cj, 0.95) * 100).toFixed(1), playerPaceErrP95: +(pct(pv, 0.95) * 100).toFixed(1), camPaceErrP95: +(pct(cv, 0.95) * 100).toFixed(1),
    weightPops: pops, locoSwitches: locoSw, visFlips, dpr: F[F.length - 1].dpr,
  };
}


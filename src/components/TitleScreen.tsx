// Title + loading screen. Sits over the live engine (which keeps initialising underneath),
// shows real Google 3D Tiles progress, rotates Mandarin tips, then waits for ENTER / click.
// That gesture unlocks WebAudio (ambience, engine sounds, TTS) and asks for the mic up front.
//
// Automation: ?skipTitle skips it, window.__skipTitle() dismisses it, and headless browsers
// (navigator.webdriver) skip it too unless the URL has ?title, so existing screenshot scripts
// keep seeing gameplay.

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ambientAudio } from '../game/ambientAudio';

type Tip = { hanzi: string; pinyin: string; english: string };

const TIPS: Tip[] = [
  { hanzi: '走', pinyin: 'zǒu', english: "walk. You can't move until you say it!" },
  { hanzi: '说', pinyin: 'shuō', english: 'speak. Hold SPACE to speak, let go to be scored.' },
  { hanzi: '握手', pinyin: 'wòshǒu', english: 'shake hands. Press H next to someone.' },
  { hanzi: '徽章', pinyin: 'huīzhāng', english: 'badges. Press B to see every word you have earned.' },
  { hanzi: '跑', pinyin: 'pǎo', english: 'run. Say it to unlock SHIFT.' },
  { hanzi: '车', pinyin: 'chē', english: 'car. Press F beside one to get in.' },
  { hanzi: '好吃', pinyin: 'hǎochī', english: 'delicious. Maxwell Food Centre is just across the road.' },
  { hanzi: '谢谢', pinyin: 'xièxie', english: 'thank you. Hawkers love to hear it.' },
  { hanzi: '庙', pinyin: 'miào', english: 'temple. The Buddha Tooth Relic Temple is up South Bridge Road.' },
  { hanzi: '声音', pinyin: 'shēngyīn', english: 'sound. Press M to mute the street ambience.' },
  { hanzi: '晚上', pinyin: 'wǎnshang', english: 'evening. Press N to switch day and night, V to change camera.' },
];

const TIMEOUT_MS = 25000; // never block longer than this
const ESCAPE_AFTER_MS = 5000;
const TILES_ENOUGH = 250; // "Start anyway" appears after this

type Phase = 'loading' | 'ready' | 'leaving' | 'gone';

function shouldAutoSkip() {
  const q = new URLSearchParams(window.location.search);
  if (q.has('skipTitle')) return true;
  if (q.has('title')) return false;
  return Boolean(navigator.webdriver);
}

/** Reads loading state from the engine (window.__zb). */
function readEngine(elapsed: number) {
  const zb = (window as any).__zb;
  if (!zb) return { frac: 0.04, ready: false, label: 'Starting the engine' };
  // Real readiness: city art, people, cars, the Google tiles around the camera, GPU warm-up.
  if (typeof zb.getLoadState === 'function') {
    const st = zb.getLoadState();
    return { frac: st.progress as number, ready: Boolean(st.ready), label: st.label as string };
  }
  const tiles = zb.tiles;
  if (!tiles) {
    // Maps key fetch still in flight, or no key at all (then the procedural city is all there is).
    if (elapsed > 4000) return { frac: 1, ready: true, label: 'City ready' };
    return { frac: 0.12, ready: false, label: 'Contacting Google 3D Tiles' };
  }
  const s = tiles.stats ?? {};
  const pending = (s.queued ?? 0) + (s.downloading ?? 0) + (s.parsing ?? 0);
  const loaded = s.loaded ?? 0;
  // The far-field queue runs into the thousands and drains slowly, so judge "ready" by how much
  // of the near city is in: ~250 tiles covers the start street, or the renderer going idle.
  const idle = Boolean(zb.tilesLoadedFlag) && pending === 0 && loaded >= 12;
  const enough = loaded >= TILES_ENOUGH && elapsed > 6000;
  const frac = idle ? 1 : 0.15 + 0.85 * Math.min(1, loaded / TILES_ENOUGH);
  const ready = idle || enough;
  const label = loaded > 0 ? `Streaming 3D Chinatown · ${loaded} tiles` : 'Requesting city tiles';
  return { frac, ready, label };
}

// ---------------------------------------------------------------- backdrop

function drawBackdrop(cv: HTMLCanvasElement) {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const W = Math.round(Math.min(2800, window.innerWidth * 1.15 * dpr));
  const H = Math.round(Math.min(1700, window.innerHeight * 1.15 * dpr));
  cv.width = W;
  cv.height = H;
  const c = cv.getContext('2d');
  if (!c) return;
  let seed = 7;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
  const u = Math.min(W / 1600, H / 900) * 1.0; // design unit
  const horizon = H * 0.66;

  // Sky
  const sky = c.createLinearGradient(0, 0, 0, horizon);
  sky.addColorStop(0, '#12082e');
  sky.addColorStop(0.28, '#3d1460');
  sky.addColorStop(0.52, '#9c2073');
  sky.addColorStop(0.72, '#e8485e');
  sky.addColorStop(0.88, '#ff8c42');
  sky.addColorStop(1, '#ffc86b');
  c.fillStyle = sky;
  c.fillRect(0, 0, W, H);

  // Stars in the upper sky
  for (let i = 0; i < 140; i++) {
    const y = rnd() * horizon * 0.42;
    c.globalAlpha = (1 - y / (horizon * 0.42)) * (0.3 + rnd() * 0.6);
    c.fillStyle = '#fff';
    c.fillRect(rnd() * W, y, 1.4 * u, 1.4 * u);
  }
  c.globalAlpha = 1;

  // Striped sunset sun
  const sunR = H * 0.2;
  const sx = W * 0.6;
  const sy = horizon - H * 0.05;
  const sun = document.createElement('canvas');
  sun.width = sun.height = Math.ceil(sunR * 2 + 4);
  const sc = sun.getContext('2d')!;
  const sg = sc.createLinearGradient(0, 0, 0, sunR * 2);
  sg.addColorStop(0, '#fff3a8');
  sg.addColorStop(0.45, '#ffb44d');
  sg.addColorStop(1, '#ff3f7f');
  sc.fillStyle = sg;
  sc.beginPath();
  sc.arc(sunR + 2, sunR + 2, sunR, 0, Math.PI * 2);
  sc.fill();
  sc.globalCompositeOperation = 'destination-out';
  for (let i = 0; i < 7; i++) {
    const y = sunR * 1.05 + i * sunR * 0.14;
    sc.fillRect(0, y, sun.width, 2 + i * sunR * 0.018);
  }
  c.save();
  c.shadowColor = 'rgba(255,120,90,0.9)';
  c.shadowBlur = 90 * u;
  c.drawImage(sun, sx - sunR - 2, sy - sunR - 2);
  c.restore();

  // Long streaky clouds across the sun
  const streak = (y: number, x0: number, len: number, th: number, col: string) => {
    c.fillStyle = col;
    c.beginPath();
    c.ellipse(x0 + len / 2, y, len / 2, th, 0, 0, Math.PI * 2);
    c.fill();
  };
  streak(horizon - H * 0.2, W * 0.32, W * 0.5, 4 * u, 'rgba(120,30,110,0.55)');
  streak(horizon - H * 0.15, W * 0.48, W * 0.42, 3 * u, 'rgba(150,35,105,0.5)');
  streak(horizon - H * 0.32, W * 0.05, W * 0.35, 5 * u, 'rgba(255,140,170,0.18)');
  streak(horizon - H * 0.09, W * 0.6, W * 0.3, 2.5 * u, 'rgba(160,40,100,0.45)');

  // Far skyline: CBD towers and the Pinnacle's linked blocks
  c.fillStyle = '#5a2470';
  let x = -10;
  while (x < W) {
    const w = (28 + rnd() * 60) * u;
    const h = (60 + rnd() * 190) * u;
    c.fillRect(x, horizon - h, w, h + 2);
    x += w + rnd() * 10 * u;
  }
  // Pinnacle@Duxton: seven slim towers with sky bridges
  for (let i = 0; i < 7; i++) {
    const px = W * 0.08 + i * 26 * u;
    c.fillRect(px, horizon - 290 * u, 20 * u, 290 * u);
  }
  c.fillRect(W * 0.08, horizon - 290 * u, 7 * 26 * u - 6 * u, 8 * u);
  c.fillRect(W * 0.08, horizon - 160 * u, 7 * 26 * u - 6 * u, 6 * u);
  // a few lit windows
  c.fillStyle = 'rgba(255,200,120,0.55)';
  for (let i = 0; i < 160; i++) c.fillRect(rnd() * W, horizon - rnd() * 220 * u, 2 * u, 2.5 * u);
  // haze above the horizon
  const haze = c.createLinearGradient(0, horizon - 120 * u, 0, horizon);
  haze.addColorStop(0, 'rgba(255,120,110,0)');
  haze.addColorStop(1, 'rgba(255,120,110,0.45)');
  c.fillStyle = haze;
  c.fillRect(0, horizon - 120 * u, W, 120 * u);

  const silhouette = '#2a0d3a';
  const rim = '#ffb054';

  // Buddha Tooth Relic Temple: tiered roofs with upswept eaves
  const tx = W * 0.27;
  const base = horizon + 6 * u;
  const tier = (cy: number, half: number, rise: number) => {
    c.beginPath();
    c.moveTo(tx - half - 18 * u, cy - 14 * u);
    c.quadraticCurveTo(tx - half * 0.7, cy, tx - half * 0.45, cy - rise * 0.55);
    c.lineTo(tx + half * 0.45, cy - rise * 0.55);
    c.quadraticCurveTo(tx + half * 0.7, cy, tx + half + 18 * u, cy - 14 * u);
    c.lineTo(tx + half * 0.9, cy + 6 * u);
    c.lineTo(tx - half * 0.9, cy + 6 * u);
    c.closePath();
    c.fill();
    c.save();
    c.strokeStyle = rim;
    c.globalAlpha = 0.75;
    c.lineWidth = 2 * u;
    c.beginPath();
    c.moveTo(tx + half * 0.2, cy - rise * 0.55);
    c.lineTo(tx + half * 0.45, cy - rise * 0.55);
    c.quadraticCurveTo(tx + half * 0.7, cy, tx + half + 18 * u, cy - 14 * u);
    c.stroke();
    c.restore();
  };
  c.fillStyle = silhouette;
  c.fillRect(tx - 150 * u, base - 70 * u, 300 * u, 76 * u); // podium hall
  const tiers = [
    { y: base - 70 * u, half: 175 * u, rise: 40 * u, wall: 58 * u },
    { y: base - 135 * u, half: 140 * u, rise: 34 * u, wall: 50 * u },
    { y: base - 192 * u, half: 112 * u, rise: 30 * u, wall: 44 * u },
    { y: base - 242 * u, half: 86 * u, rise: 30 * u, wall: 40 * u },
  ];
  tiers.forEach((t, i) => {
    c.fillStyle = silhouette;
    if (i > 0) c.fillRect(tx - t.half * 0.62, t.y, t.half * 1.24, t.wall);
    tier(t.y, t.half, t.rise);
    // glowing red-gold windows on each storey
    c.fillStyle = i % 2 ? 'rgba(255,90,60,0.85)' : 'rgba(255,190,90,0.8)';
    const wy = t.y + (i === 0 ? 30 : 18) * u;
    for (let k = -3; k <= 3; k++) c.fillRect(tx + k * t.half * 0.14 - 4 * u, wy, 8 * u, 14 * u);
    c.fillStyle = silhouette;
  });
  // crowning roof + finial
  tier(base - 280 * u, 64 * u, 40 * u);
  c.fillRect(tx - 3 * u, base - 330 * u, 6 * u, 40 * u);
  c.beginPath();
  c.arc(tx, base - 332 * u, 7 * u, 0, Math.PI * 2);
  c.fill();

  // Maxwell Food Centre: long hall, raised clerestory roof, warm light inside
  const mx0 = W * 0.6;
  const mx1 = W * 0.98;
  const mTop = base - 92 * u;
  const glow = c.createLinearGradient(0, mTop + 30 * u, 0, base);
  glow.addColorStop(0, 'rgba(255,190,110,0.95)');
  glow.addColorStop(1, 'rgba(255,120,70,0.75)');
  c.fillStyle = glow;
  c.fillRect(mx0 + 10 * u, mTop + 34 * u, mx1 - mx0 - 20 * u, base - mTop - 34 * u);
  c.fillStyle = silhouette;
  for (let px = mx0 + 10 * u; px < mx1 - 10 * u; px += 46 * u) c.fillRect(px, mTop + 34 * u, 7 * u, base - mTop); // columns
  // hawker figures in the glow
  for (let i = 0; i < 26; i++) {
    const fx = mx0 + 30 * u + rnd() * (mx1 - mx0 - 60 * u);
    const fh = (16 + rnd() * 8) * u;
    c.fillRect(fx, base - fh, 6 * u, fh);
    c.beginPath();
    c.arc(fx + 3 * u, base - fh - 4 * u, 4 * u, 0, Math.PI * 2);
    c.fill();
  }
  c.beginPath(); // main roof
  c.moveTo(mx0 - 14 * u, mTop + 40 * u);
  c.lineTo(mx0 + 40 * u, mTop + 12 * u);
  c.lineTo(mx1 - 40 * u, mTop + 12 * u);
  c.lineTo(mx1 + 14 * u, mTop + 40 * u);
  c.closePath();
  c.fill();
  c.fillRect(mx0 + 90 * u, mTop - 14 * u, mx1 - mx0 - 180 * u, 28 * u); // clerestory
  c.beginPath();
  c.moveTo(mx0 + 80 * u, mTop - 10 * u);
  c.lineTo(mx0 + 110 * u, mTop - 30 * u);
  c.lineTo(mx1 - 110 * u, mTop - 30 * u);
  c.lineTo(mx1 - 80 * u, mTop - 10 * u);
  c.closePath();
  c.fill();
  c.fillStyle = 'rgba(255,200,120,0.6)';
  for (let px = mx0 + 100 * u; px < mx1 - 100 * u; px += 22 * u) c.fillRect(px, mTop - 6 * u, 12 * u, 8 * u); // vents glowing
  c.strokeStyle = rim;
  c.globalAlpha = 0.6;
  c.lineWidth = 2 * u;
  c.beginPath();
  c.moveTo(mx0 + 40 * u, mTop + 12 * u);
  c.lineTo(mx1 - 40 * u, mTop + 12 * u);
  c.stroke();
  c.globalAlpha = 1;
  // teal neon sign
  c.save();
  c.font = `900 ${20 * u}px "Arial Black", Impact, sans-serif`;
  c.textAlign = 'center';
  c.fillStyle = '#7ff7ec';
  c.shadowColor = '#22e5d4';
  c.shadowBlur = 16 * u;
  c.fillText('MAXWELL FOOD CENTRE', (mx0 + mx1) / 2, mTop + 34 * u);
  c.restore();

  // Palms
  const palm = (px: number, py: number, h: number, lean: number) => {
    c.strokeStyle = '#1a0726';
    c.fillStyle = '#1a0726';
    c.lineWidth = 7 * u;
    c.lineCap = 'round';
    c.beginPath();
    c.moveTo(px, py);
    c.quadraticCurveTo(px + lean * 0.3, py - h * 0.6, px + lean, py - h);
    c.stroke();
    const topX = px + lean;
    const topY = py - h;
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * Math.PI * 2 + 0.3;
      const len = (70 + (i % 3) * 18) * u;
      const ex = topX + Math.cos(a) * len;
      const ey = topY + Math.sin(a) * len * 0.45 + len * 0.35;
      c.lineWidth = 5 * u;
      c.beginPath();
      c.moveTo(topX, topY);
      c.quadraticCurveTo((topX + ex) / 2, topY - 26 * u, ex, ey);
      c.stroke();
    }
  };

  // Foreground shophouse row
  const rowTop = H * 0.72;
  const facadeCols = ['#3b1450', '#2f1a52', '#46164a', '#341048', '#2b1748'];
  const winCols = ['#ffcf7a', '#ff9a5c', '#7ff7ec', '#ffe2a0', '#ff7aa8'];
  let hx = -20 * u;
  let k = 0;
  while (hx < W) {
    const w = (120 + rnd() * 40) * u;
    const top = rowTop - (rnd() * 30 + 70) * u;
    c.fillStyle = facadeCols[k % facadeCols.length];
    c.fillRect(hx, top, w, H - top);
    // pitched roof
    c.fillStyle = '#1e0a2b';
    c.beginPath();
    c.moveTo(hx - 6 * u, top + 4 * u);
    c.lineTo(hx + w / 2, top - 22 * u);
    c.lineTo(hx + w + 6 * u, top + 4 * u);
    c.closePath();
    c.fill();
    c.fillRect(hx - 6 * u, top, w + 12 * u, 6 * u); // cornice
    // pilasters
    c.fillStyle = 'rgba(0,0,0,0.25)';
    c.fillRect(hx, top, 8 * u, H - top);
    // three shuttered windows upstairs
    for (let j = 0; j < 3; j++) {
      const wx = hx + 18 * u + j * (w - 36 * u) / 3;
      const ww = (w - 36 * u) / 3 - 10 * u;
      const lit = rnd() > 0.3;
      c.fillStyle = lit ? winCols[Math.floor(rnd() * winCols.length)] : '#1a0a26';
      c.globalAlpha = lit ? 0.8 : 1;
      c.beginPath();
      c.moveTo(wx, top + 58 * u);
      c.lineTo(wx, top + 30 * u);
      c.arc(wx + ww / 2, top + 30 * u, ww / 2, Math.PI, 0);
      c.lineTo(wx + ww, top + 58 * u);
      c.closePath();
      c.fill();
      c.globalAlpha = 1;
      c.fillStyle = 'rgba(20,6,30,0.7)';
      c.fillRect(wx + ww / 2 - 1 * u, top + 22 * u, 2 * u, 36 * u);
    }
    // five-foot way arcade glow
    const ay = top + 78 * u;
    const ag = c.createLinearGradient(0, ay, 0, ay + 60 * u);
    ag.addColorStop(0, 'rgba(255,170,90,0.75)');
    ag.addColorStop(1, 'rgba(120,30,80,0.2)');
    c.fillStyle = ag;
    c.fillRect(hx + 10 * u, ay, w - 20 * u, H - ay);
    // shop sign band
    c.fillStyle = k % 3 === 0 ? '#c7254e' : k % 3 === 1 ? '#0f8f8a' : '#d98a1c';
    c.fillRect(hx + 12 * u, top + 64 * u, w - 24 * u, 10 * u);
    hx += w;
    k++;
  }
  // Red lanterns strung across the street
  for (let row = 0; row < 2; row++) {
    const ly = rowTop - (40 - row * 26) * u;
    c.strokeStyle = 'rgba(20,6,30,0.8)';
    c.lineWidth = 1.5 * u;
    c.beginPath();
    for (let lx = 0; lx <= W; lx += 40 * u) {
      const sag = Math.sin((lx / W) * Math.PI * 3) * 8 * u;
      if (lx === 0) c.moveTo(lx, ly + sag);
      else c.lineTo(lx, ly + sag);
    }
    c.stroke();
    for (let lx = 20 * u + row * 30 * u; lx < W; lx += 64 * u) {
      const sag = Math.sin((lx / W) * Math.PI * 3) * 8 * u;
      c.save();
      c.shadowColor = 'rgba(255,60,40,0.9)';
      c.shadowBlur = 18 * u;
      c.fillStyle = '#ff3b2f';
      c.beginPath();
      c.ellipse(lx, ly + sag + 12 * u, 9 * u, 11 * u, 0, 0, Math.PI * 2);
      c.fill();
      c.restore();
      c.fillStyle = '#ffd36b';
      c.fillRect(lx - 4 * u, ly + sag + 22 * u, 8 * u, 2.5 * u);
    }
  }
  palm(W * 0.035, H, H * 0.5, 50 * u);
  palm(W * 0.965, H, H * 0.55, -60 * u);
  palm(W * 0.47, rowTop + 40 * u, H * 0.28, 24 * u);

  // Wet street at the very bottom with reflections
  const streetY = H * 0.9;
  const st = c.createLinearGradient(0, streetY, 0, H);
  st.addColorStop(0, '#1b0b2e');
  st.addColorStop(1, '#0a0516');
  c.fillStyle = st;
  c.fillRect(0, streetY, W, H - streetY);
  for (let i = 0; i < 50; i++) {
    c.fillStyle = rnd() > 0.5 ? 'rgba(255,120,160,0.25)' : 'rgba(110,240,230,0.2)';
    c.fillRect(rnd() * W, streetY + rnd() * (H - streetY), (20 + rnd() * 80) * u, 1.5 * u);
  }

  // Vignette
  const vg = c.createRadialGradient(W / 2, H * 0.45, Math.min(W, H) * 0.35, W / 2, H * 0.5, Math.max(W, H) * 0.75);
  vg.addColorStop(0, 'rgba(0,0,0,0)');
  vg.addColorStop(1, 'rgba(8,2,20,0.7)');
  c.fillStyle = vg;
  c.fillRect(0, 0, W, H);
}

// ---------------------------------------------------------------- component

export function TitleScreen({ onStart }: { onStart?: () => void }) {
  const [phase, setPhase] = useState<Phase>(() => (shouldAutoSkip() ? 'gone' : 'loading'));
  const [progress, setProgress] = useState(0);
  const [label, setLabel] = useState('Starting the engine');
  const [tipIdx, setTipIdx] = useState(0);
  const [tipShown, setTipShown] = useState(true);
  const [showEscape, setShowEscape] = useState(false);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const phaseRef = useRef(phase);
  phaseRef.current = phase;

  const dismiss = useCallback(
    (withGesture: boolean) => {
      if (phaseRef.current === 'leaving' || phaseRef.current === 'gone') return;
      if (withGesture) {
        // Inside the user gesture: unlock every audio path and ask for the mic now, not mid-lesson.
        ambientAudio.start();
        const engCtx = (window as any).__zb?.audioCtx as AudioContext | undefined;
        engCtx?.resume?.().catch(() => undefined);
        navigator.mediaDevices
          ?.getUserMedia?.({ audio: true })
          .then((s) => s.getTracks().forEach((t) => t.stop()))
          .catch(() => undefined);
      }
      setPhase(withGesture ? 'leaving' : 'gone');
      onStart?.();
    },
    [onStart]
  );

  // Test hook
  useEffect(() => {
    (window as any).__skipTitle = () => {
      if (phaseRef.current === 'gone') return 'already gone';
      setPhase('gone');
      onStart?.();
      return 'skipped';
    };
  }, [onStart]);

  useEffect(() => {
    if (phase !== 'leaving') return;
    const t = setTimeout(() => setPhase('gone'), 900);
    return () => clearTimeout(t);
  }, [phase]);

  // Backdrop: draw once (and on resize)
  useEffect(() => {
    if (phase === 'gone') return;
    const cv = canvasRef.current;
    if (!cv) return;
    drawBackdrop(cv);
    let raf = 0;
    const onResize = () => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => drawBackdrop(cv));
    };
    window.addEventListener('resize', onResize);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('resize', onResize);
    };
  }, [phase === 'gone']);

  // Progress polling
  useEffect(() => {
    if (phase !== 'loading') return;
    const t0 = performance.now();
    let shown = 0;
    let readySince = 0;
    const id = setInterval(() => {
      const elapsed = performance.now() - t0;
      const eng = readEngine(elapsed);
      // Timed fallback keeps the bar moving even when the tiles report nothing.
      const timed = 0.6 * (1 - Math.exp(-elapsed / 6000));
      const target = Math.min(0.98, Math.max(eng.frac, timed));
      shown = Math.max(shown, shown + (target - shown) * 0.25);
      if (eng.ready && elapsed > 2500) readySince ||= performance.now();
      else readySince = 0;
      const settled = readySince && performance.now() - readySince > 300;
      if (settled || elapsed > TIMEOUT_MS) {
        setProgress(1);
        setLabel(settled ? 'Chinatown is ready' : 'Still streaming, good enough to play');
        setPhase('ready');
        return;
      }
      setProgress(shown);
      setLabel(eng.label);
      if (elapsed > ESCAPE_AFTER_MS) setShowEscape(true);
    }, 200);
    return () => clearInterval(id);
  }, [phase]);

  // Tip rotation with a short crossfade
  useEffect(() => {
    if (phase === 'gone') return;
    const id = setInterval(() => {
      setTipShown(false);
      setTimeout(() => {
        setTipIdx((i) => (i + 1) % TIPS.length);
        setTipShown(true);
      }, 350);
    }, 4800);
    return () => clearInterval(id);
  }, [phase === 'gone']);

  // Swallow keys while visible so the game underneath doesn't react; ENTER starts when ready.
  useEffect(() => {
    if (phase === 'gone') return;
    const onKey = (e: KeyboardEvent) => {
      if (phaseRef.current === 'gone') return;
      e.stopImmediatePropagation();
      if (e.code === 'Space' || e.code === 'Enter') e.preventDefault();
      if ((e.code === 'Enter' || e.code === 'NumpadEnter') && phaseRef.current === 'ready') dismiss(true);
    };
    const onUp = (e: KeyboardEvent) => {
      if (phaseRef.current !== 'gone') e.stopImmediatePropagation();
    };
    window.addEventListener('keydown', onKey, true);
    window.addEventListener('keyup', onUp, true);
    return () => {
      window.removeEventListener('keydown', onKey, true);
      window.removeEventListener('keyup', onUp, true);
    };
  }, [phase === 'gone', dismiss]);

  if (phase === 'gone') return null;
  const tip = TIPS[tipIdx];
  const ready = phase === 'ready';

  return (
    <div
      className={`zbt-root ${phase === 'leaving' ? 'zbt-leaving' : ''}`}
      onClick={() => ready && dismiss(true)}
      role="dialog"
      aria-label="ZǒuBa title screen"
    >
      <style>{CSS}</style>
      <div className="zbt-pan">
        <canvas ref={canvasRef} className="zbt-canvas" />
      </div>
      <div className="zbt-scan" />

      <div className="zbt-logo">
        <h1 className="zbt-word" aria-label="ZǒuBa">
          <span className="zbt-latin">
            Z<span className="zbt-o">o<i className="zbt-caron" /></span>u<span className="zbt-ba">Ba</span>
          </span>
          <span className="zbt-han" lang="zh">走吧</span>
        </h1>
        <p className="zbt-tag">Speak Mandarin. Unlock Chinatown.</p>
      </div>

      <div className="zbt-bottom">
        <div className={`zbt-tip ${tipShown ? '' : 'zbt-tip-out'}`}>
          <span className="zbt-tip-han" lang="zh">{tip.hanzi}</span>
          <span className="zbt-tip-body">
            <span className="zbt-tip-pin">{tip.pinyin}</span>
            <span className="zbt-tip-en">= {tip.english}</span>
          </span>
        </div>

        {ready ? (
          <button className="zbt-press" onClick={(e) => { e.stopPropagation(); dismiss(true); }} autoFocus>
            Press ENTER / click to start
          </button>
        ) : (
          <div className="zbt-load">
            <div className="zbt-bar">
              <div className="zbt-fill" style={{ transform: `scaleX(${progress.toFixed(3)})` }} />
            </div>
            <div className="zbt-load-row">
              <span>{label}</span>
              <span className="zbt-pct">{Math.round(progress * 100)}%</span>
            </div>
            {showEscape && (
              <button className="zbt-escape" onClick={(e) => { e.stopPropagation(); dismiss(true); }}>
                Start anyway
              </button>
            )}
          </div>
        )}
        <div className="zbt-keys">SPACE speak · H shake hands · B badges · M mute ambience</div>
      </div>
    </div>
  );
}

const CSS = `
.zbt-root{position:fixed;inset:0;z-index:9999;overflow:hidden;background:#12082e;color:#fff;
  font-family:"Arial Black","Arial Bold",Arial,sans-serif;user-select:none;cursor:default;
  transition:opacity .85s cubic-bezier(.4,0,.2,1), transform .85s cubic-bezier(.4,0,.2,1)}
.zbt-leaving{opacity:0;transform:scale(1.04);pointer-events:none}
.zbt-pan{position:absolute;inset:-7%;animation:zbt-kb 38s ease-in-out infinite alternate;will-change:transform}
.zbt-canvas{width:100%;height:100%;display:block}
@keyframes zbt-kb{0%{transform:scale(1.02) translate3d(-2.5%,1%,0)}100%{transform:scale(1.14) translate3d(2.5%,-2%,0)}}
.zbt-scan{position:absolute;inset:0;pointer-events:none;opacity:.18;
  background:repeating-linear-gradient(0deg,rgba(0,0,0,.5) 0 1px,transparent 1px 3px)}
.zbt-logo{position:absolute;left:0;right:0;top:9vh;display:flex;flex-direction:column;align-items:center;text-align:center}
.zbt-word{margin:0;display:flex;align-items:flex-end;justify-content:center;gap:.18em;flex-wrap:wrap;
  transform:rotate(-5deg) skewX(-7deg);line-height:.9;animation:zbt-in 1.1s cubic-bezier(.2,.9,.2,1.15) both}
@keyframes zbt-in{0%{opacity:0;transform:rotate(-5deg) skewX(-7deg) scale(.6)}100%{opacity:1;transform:rotate(-5deg) skewX(-7deg) scale(1)}}
.zbt-latin{position:relative;font-family:Impact,Haettenschweiler,"Arial Narrow Bold","Arial Black",sans-serif;
  font-size:clamp(84px,15vw,210px);letter-spacing:.01em;
  background:linear-gradient(180deg,#fff5b8 0%,#ffcf5a 30%,#ff7a45 55%,#ff3d8b 78%,#b5179e 100%);
  -webkit-background-clip:text;background-clip:text;color:transparent;-webkit-text-stroke:.035em #1a0630;
  filter:drop-shadow(.035em .035em 0 #19d3c5) drop-shadow(.03em .03em 0 #1a0630) drop-shadow(0 0 .25em rgba(255,70,150,.55))}
.zbt-ba{font-size:.86em}
.zbt-o{position:relative;display:inline-block}
.zbt-caron{position:absolute;left:50%;top:-.02em;width:.42em;height:.2em;transform:translateX(-50%);
  background:#2ff0df;clip-path:polygon(0 0,22% 0,50% 55%,78% 0,100% 0,62% 100%,38% 100%);
  filter:drop-shadow(0 0 .06em rgba(47,240,223,.9))}
.zbt-han{font-family:"PingFang SC","Hiragino Sans GB","Noto Sans SC","Source Han Sans SC","Microsoft YaHei",sans-serif;
  font-weight:900;font-size:clamp(56px,9vw,128px);margin-bottom:.12em;
  background:linear-gradient(180deg,#e9fffd 0%,#5ff5e6 45%,#11b3c9 100%);-webkit-background-clip:text;background-clip:text;
  color:transparent;-webkit-text-stroke:.03em #1a0630;
  filter:drop-shadow(.04em .04em 0 #ff3d8b) drop-shadow(.03em .03em 0 #1a0630) drop-shadow(0 0 .2em rgba(47,240,223,.5))}
.zbt-tag{margin:2.2vh 0 0;font-size:clamp(15px,1.7vw,24px);letter-spacing:.14em;text-transform:uppercase;font-style:italic;
  color:#fff;text-shadow:2px 2px 0 #c2185b,0 0 18px rgba(255,61,139,.6);transform:rotate(-2deg);
  animation:zbt-fade 1.2s .5s both}
@keyframes zbt-fade{from{opacity:0;transform:rotate(-2deg) translateY(10px)}to{opacity:1;transform:rotate(-2deg)}}
.zbt-bottom{position:absolute;left:0;right:0;bottom:0;padding:0 6vw 4vh;display:flex;flex-direction:column;align-items:center;gap:18px;
  background:linear-gradient(180deg,rgba(10,3,22,0) 0%,rgba(10,3,22,.72) 45%,rgba(10,3,22,.9) 100%);padding-top:12vh}
.zbt-tip{display:flex;align-items:center;gap:18px;max-width:760px;width:100%;padding:12px 20px;
  background:rgba(8,2,18,.62);border-left:4px solid #ff3d8b;transition:opacity .35s, transform .35s}
.zbt-tip-out{opacity:0;transform:translateY(6px)}
.zbt-tip-han{font-family:"PingFang SC","Hiragino Sans GB","Noto Sans SC","Microsoft YaHei",sans-serif;font-weight:900;
  font-size:44px;line-height:1;color:#5ff5e6;text-shadow:2px 2px 0 #1a0630;flex:none;min-width:1.2em;text-align:center}
.zbt-tip-body{display:flex;flex-direction:column;gap:3px;font-family:"Helvetica Neue",Arial,sans-serif;text-align:left}
.zbt-tip-pin{font-size:20px;font-weight:700;color:#ff8fc0;letter-spacing:.02em}
.zbt-tip-en{font-size:16px;color:#f4ecff;font-weight:500;line-height:1.35}
.zbt-load{width:100%;max-width:760px;display:flex;flex-direction:column;gap:8px}
.zbt-bar{height:10px;background:rgba(255,255,255,.1);border:2px solid #1a0630;box-shadow:0 0 0 1px rgba(255,255,255,.15);overflow:hidden}
.zbt-fill{height:100%;width:100%;transform-origin:left;transition:transform .2s linear;
  background:linear-gradient(90deg,#ff3d8b,#ff9a3c 50%,#2ff0df)}
.zbt-load-row{display:flex;justify-content:space-between;font-family:"Helvetica Neue",Arial,sans-serif;font-size:13px;
  letter-spacing:.08em;text-transform:uppercase;color:rgba(244,236,255,.75)}
.zbt-pct{font-variant-numeric:tabular-nums;color:#fff;font-weight:700}
.zbt-escape{align-self:flex-end;background:none;border:0;padding:4px 0;color:rgba(255,255,255,.7);cursor:pointer;
  font-family:"Helvetica Neue",Arial,sans-serif;font-size:13px;text-decoration:underline;text-underline-offset:3px;letter-spacing:.04em}
.zbt-escape:hover{color:#fff}
.zbt-press{background:none;border:0;cursor:pointer;color:#fff;font-family:Impact,"Arial Black",sans-serif;
  font-size:clamp(22px,2.6vw,34px);letter-spacing:.08em;text-transform:uppercase;
  text-shadow:3px 3px 0 #c2185b,0 0 22px rgba(255,61,139,.8);animation:zbt-pulse 1.4s ease-in-out infinite;outline:none}
@keyframes zbt-pulse{0%,100%{opacity:1}50%{opacity:.45}}
.zbt-keys{font-family:"Helvetica Neue",Arial,sans-serif;font-size:12px;letter-spacing:.14em;text-transform:uppercase;color:rgba(244,236,255,.5)}
@media (prefers-reduced-motion:reduce){.zbt-pan,.zbt-press,.zbt-word,.zbt-tag{animation:none}}
`;

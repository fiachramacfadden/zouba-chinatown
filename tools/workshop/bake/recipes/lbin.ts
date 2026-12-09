import { clamp01, fbm3, lin, mix3, scatter, sstep, surfaceData, vnoise3, type BakedImage } from '../core';
import { bareMetal, compose, inRect, newLayers, paintedMetal, stamp } from '../finishes';
import { LBIN, LBIN_RECTS as R, lbinHoodLen, litterBinGeometry } from '../../../../src/game/objects/litterBin';

// Litter bin: dark green polyethylene, coloured through. It does not chip: it chalks in the sun,
// scuffs to a paler green where trolleys and bags rub, and holds dirt in its moulding texture.
// Runs come down from the hood's skirt and from the sills of the openings; the plinth and the
// bottom hand-width are splashed. Stainless hinges, lock and stub-out dish; a black bag inside;
// one printed label on the door.

export function bake(): BakedImage[] {
  const geo = litterBinGeometry(0);
  const gb = surfaceData(geo, 1024, { rays: 28, aoDist: 0.3 });
  const L = newLayers(gb);
  const S = gb.S;
  const any = (...rs: (readonly [number, number, number, number])[]) => { const fs = rs.map((r) => inRect(gb, r)); return (k: number) => fs.some((f) => f(k)); };
  const isSteel = any(R.hinge, R.rivet, R.lock, R.dish);
  const isLiner = inRect(gb, R.liner), isIn = inRect(gb, R.hoodIn), isHood = inRect(gb, R.hood), isBody = inRect(gb, R.body), isPlinth = inRect(gb, R.plinth), isLabel = inRect(gb, R.label);
  const isGreen = (k: number) => !isSteel(k) && !isLiner(k);
  const dust = lin('#8a847a');
  const green = lin('#1d5a36'), pale = lin('#5d9477');
  paintedMetal(gb, L, { seed: 71, paint: green, faded: lin('#3f7858'), primer: pale, dust, gloss: 0.44, fade: 0.75, substrate: 'alu', dustAmt: 0.5, splash: 0.2, chips: 0, oldCoats: 0, area: 2, where: (k) => isGreen(k) && !isIn(k) && !isPlinth(k) });
  paintedMetal(gb, L, { seed: 73, paint: lin('#174a2c'), faded: lin('#2f6044'), primer: pale, dust: lin('#3a362f'), gloss: 0.5, fade: 0.1, substrate: 'alu', dustAmt: 1.0, splash: 0, chips: 0, oldCoats: 0, area: 1, where: isIn });
  paintedMetal(gb, L, { seed: 75, paint: lin('#2b2e2c'), faded: lin('#4a4d4a'), primer: lin('#6b6e6a'), dust, gloss: 0.6, fade: 0.4, substrate: 'alu', dustAmt: 0.9, splash: 0.06, chips: 0, oldCoats: 0, area: 0.1, where: isPlinth });

  // burns: cigarettes stubbed on the plastic round the dish leave small melted pits
  const burns = scatter(gb, 16, 77, (k) => (isHood(k) && gb.pos[k * 3 + 1] > 0.955 && Math.hypot(gb.pos[k * 3], gb.pos[k * 3 + 2]) > 0.095 ? 1 : 0), (i) => 0.0022 + 0.003 * ((i * 0.618) % 1), 0.35);
  // knocks: short pale bruises where something hard hit the body
  const knocks = scatter(gb, 46, 79, (k) => (isBody(k) && gb.pos[k * 3 + 1] > 0.08 ? 1 + (gb.edge[k] < 0.02 ? 5 : 0) + sstep(0.5, 0.1, gb.pos[k * 3 + 1]) * 2 : 0), (i) => 0.002 + 0.006 * Math.pow((i * 0.754) % 1, 3), 0.8);
  const D = LBIN.door, SL = LBIN.slot;
  for (let k = 0; k < S * S; k++) {
    if (!gb.mask[k] || !isGreen(k) || isIn(k)) continue;
    const x = gb.pos[k * 3], y = gb.pos[k * 3 + 1], z = gb.pos[k * 3 + 2];
    const up = gb.nor[k * 3 + 1];
    let c: [number, number, number] = [L.col[k * 3], L.col[k * 3 + 1], L.col[k * 3 + 2]];
    let rough = L.rough[k], h = L.height[k];
    const wall = 1 - Math.abs(up);
    const outer = isBody(k) || isHood(k);
    if (outer) {
      // moulding mottle: the pigment is never quite even
      const mot = fbm3(x * 7, y * 7, z * 7, 4, 81) - 0.5;
      c = [c[0] * (1 + mot * 0.22), c[1] * (1 + mot * 0.16), c[2] * (1 + mot * 0.22)];
      // rub marks: long, fine, level scrapes at bag and trolley height, paler and duller
      const zone = sstep(0.1, 0.2, y) * sstep(0.68, 0.5, y) * sstep(0.42, 0.62, fbm3(x * 4.2, y * 2.6, z * 4.2, 3, 83));
      const line = sstep(0.6, 0.72, fbm3(x * 9 + z * 9, y * 420, (x - z) * 5, 3, 85));
      const rub = wall * zone * line;
      c = mix3(c, pale, rub * 0.42);
      rough += rub * 0.25;
      h -= 0.00005 * rub;
      // a few slanting scratches, deeper
      const sc = sstep(0.83, 0.86, vnoise3((x + z) * 14 + y * 46, (x - z) * 3 - y * 1.2, 1.5, 87)) * sstep(0.55, 0.7, fbm3(x * 3, y * 3, z * 3, 2, 88)) * wall * sstep(0.08, 0.2, y);
      const scLine = sc * sstep(0.35, 0.5, fbm3(x * 600, y * 600, z * 600, 2, 89) * 0.4 + 0.35);
      c = mix3(c, pale, scLine * 0.6);
      h -= 0.00012 * scLine;
      rough += scLine * 0.2;
      // rain runs from the skirt of the hood down the body, darker and matt
      if (isBody(k) && y < 0.69) {
        const run = sstep(0.5, 0.72, fbm3(x * 55, y * 1.6, z * 55, 3, 91)) * sstep(0.2, 0.685, y) * wall;
        const part = 0.35 + 0.65 * sstep(0.35, 0.65, fbm3(x * 3.1, 1, z * 3.1, 2, 92));
        c = mix3(c, [0.035, 0.034, 0.03], run * 0.3 * part);
        rough += run * 0.2 * part;
      }
      // sticky runs under each opening: spilt drink dried glossy and brown, dust stuck to it
      if (Math.abs(x) < SL.half + 0.02 && Math.abs(z) > 0.19 && y < SL.y0 + 0.002 && y > 0.3) {
        const t = sstep(0.3, SL.y0, y);
        const drip = sstep(0.62 - 0.18 * t, 0.8, fbm3(x * 85 + (z > 0 ? 0 : 40), y * 2.4, 3, 3, 93)) * t * sstep(SL.half + 0.02, SL.half - 0.03, Math.abs(x));
        const smear = sstep(SL.y0 - 0.03, SL.y0, y) * (0.4 + 0.6 * fbm3(x * 40, y * 40, z, 3, 94));
        const a = clamp01(drip * 0.85 + smear * 0.5);
        c = mix3(c, [0.05, 0.036, 0.022], a * 0.7);
        rough = rough + (0.28 - rough) * drip * 0.7 + smear * 0.1;
      }
      // green-black growth where the bin stays damp: the bottom hand-width, mostly at the back
      const damp = sstep(0.2, 0.055, y) * sstep(0.35, 0.7, fbm3(x * 12, y * 20, z * 12, 4, 95) + (z < 0 ? 0.12 : 0)) * wall;
      c = mix3(c, [0.018, 0.03, 0.016], damp * 0.7);
      rough += damp * 0.2;
      // door: a 3 mm joint all round, sunk and full of dirt
      if (isBody(k) && z > 0.15 && y > 0.06) {
        const dx = Math.abs(x) - D.half, dy = Math.max(D.y0 - y, y - D.y1);
        const d = dx > 0 || dy > 0 ? Math.hypot(Math.max(dx, 0), Math.max(dy, 0)) : Math.min(-dx, -dy);
        const g = sstep(0.0024, 0.0009, d);
        h -= 0.0016 * g;
        c = mix3(c, [0.012, 0.014, 0.012], g * 0.85);
        rough += g * 0.3;
        // the door stands a hair proud: a soft step just inside the joint
        if (dx < 0 && dy < 0) h += 0.0004 * sstep(0.012, 0.003, d);
        gb.ao[k] *= 1 - 0.55 * g;
      }
      // ghost of a notice on the back: cleaner plastic in a rectangle, grey gum left at its edge
      if (isBody(k) && z < -0.15) {
        const gx = Math.abs(x - 0.02) - 0.085, gy = Math.abs(y - 0.47) - 0.06;
        if (gx < 0.004 && gy < 0.004) {
          const inside = gx < 0 && gy < 0;
          const edge = Math.min(Math.abs(gx), Math.abs(gy));
          const gum = sstep(0.006, 0.0, edge) * sstep(0.5, 0.62, fbm3(x * 22, y * 22, 7, 3, 97)) * 0.55 + (inside ? sstep(0.68, 0.8, fbm3(x * 45, y * 45, 9, 3, 98)) * 0.6 : 0);
          if (inside) c = mix3(c, green, 0.3);
          c = mix3(c, [0.3, 0.3, 0.26], clamp01(gum) * 0.55);
          rough += clamp01(gum) * 0.3;
          h += 0.00008 * clamp01(gum);
        }
      }
      // crown: ash and smudges round the dish, and melted stub burns
      if (isHood(k) && y > 0.9) {
        const r = Math.hypot(x, z);
        const ash = sstep(0.2, 0.09, r) * (0.3 + 0.7 * fbm3(x * 30, 2, z * 30, 4, 99));
        c = mix3(c, [0.2, 0.2, 0.19], ash * 0.5);
        rough += ash * 0.25;
        const b = burns.v[k];
        if (b > 0) {
          const core = sstep(0.25, 0.6, b);
          c = mix3(c, [0.02, 0.014, 0.01], sstep(0.0, 0.3, b) * 0.9);
          h += 0.00025 * sstep(0, 0.25, b) * (1 - core) - 0.0006 * core;
          rough = rough + (0.25 - rough) * core;
        }
      }
      // mould parting line: a fine raised seam down the middle of each side
      if (Math.abs(z) < 0.004 && wall > 0.6) h += 0.00035 * sstep(0.0016, 0.0004, Math.abs(z + (fbm3(0, y * 30, 0, 2, 96) - 0.5) * 0.0008));
      const kn = knocks.v[k];
      if (isBody(k) && kn > 0.1) {
        const a = sstep(0.1, 0.4, kn);
        c = mix3(c, pale, a * 0.55);
        h -= 0.00018 * a;
        rough += a * 0.2;
      }
    }
    L.col[k * 3] = c[0]; L.col[k * 3 + 1] = c[1]; L.col[k * 3 + 2] = c[2];
    L.rough[k] = clamp01(rough);
    L.height[k] = h;
  }

  // stainless: brushed, finger-dull, tea-stained where water sits
  bareMetal(gb, L, { where: isSteel, col: [0.6, 0.6, 0.585], rough: 0.36, seed: 101, tarnish: 0.7, brushed: 'x' });
  const isDish = inRect(gb, R.dish), isLock = inRect(gb, R.lock);
  for (let k = 0; k < S * S; k++) {
    if (!gb.mask[k]) continue;
    const x = gb.pos[k * 3], y = gb.pos[k * 3 + 1], z = gb.pos[k * 3 + 2];
    if (isDish(k)) {
      const r = Math.hypot(x, z);
      let c: [number, number, number] = [L.col[k * 3], L.col[k * 3 + 1], L.col[k * 3 + 2]];
      if (r < 0.0775 && gb.nor[k * 3 + 1] > 0.9) {
        // perforated plate: 5 mm holes on a 10 mm staggered pitch
        const py = z / 0.00866, row = Math.round(py), px = x / 0.01 - (row & 1) * 0.5, col = Math.round(px);
        const d = Math.hypot((px - col) * 0.01, (py - row) * 0.00866);
        const hole = sstep(0.0029, 0.0022, d) * sstep(0.074, 0.07, Math.hypot((col + (row & 1) * 0.5) * 0.01, row * 0.00866));
        // ash packed on the plate, stub smears, a brown tide from wet ash
        const ash = clamp01(0.25 + 0.9 * fbm3(x * 60, 5, z * 60, 4, 103) - r * 3);
        const stub = sstep(0.7, 0.8, fbm3(x * 140, 3, z * 140, 3, 105));
        c = mix3(c, [0.16, 0.155, 0.15], ash * 0.75);
        c = mix3(c, [0.03, 0.028, 0.026], stub * 0.8);
        L.rough[k] = clamp01(L.rough[k] + ash * 0.45 + stub * 0.3);
        L.metal[k] *= 1 - clamp01(ash * 0.8 + stub);
        if (hole > 0) {
          c = mix3(c, [0.006, 0.006, 0.006], hole);
          L.rough[k] = 0.9;
          L.metal[k] *= 1 - hole;
          L.height[k] -= 0.0012 * hole;
          gb.ao[k] *= 1 - 0.7 * hole;
        }
      } else {
        // rolled rim: bright where hands wipe it, brown in the fold
        const fold = sstep(0.0815, 0.079, r) * sstep(0.0775, 0.079, r);
        c = mix3(c, [0.12, 0.08, 0.05], fold * 0.6);
        L.rough[k] = clamp01(L.rough[k] + fold * 0.3);
      }
      L.col[k * 3] = c[0]; L.col[k * 3 + 1] = c[1]; L.col[k * 3 + 2] = c[2];
    } else if (isLock(k)) {
      // triangular spindle sunk in the escutcheon (the usual budget lock of street furniture)
      const lx = x - (D.half - 0.03), ly = y - 0.4;
      if (Math.hypot(lx, ly) < 0.0105 && z > 0) {
        const tri = Math.max(-ly - 0.0028, 0.866 * lx + 0.5 * ly - 0.0028, -0.866 * lx + 0.5 * ly - 0.0028);
        const well = sstep(0.0085, 0.0075, Math.hypot(lx, ly));
        const t = sstep(0.0004, -0.0004, tri);
        const c = mix3([0.03, 0.03, 0.03], [0.5, 0.5, 0.49], t);
        L.col[k * 3] = c[0] * well + L.col[k * 3] * (1 - well); L.col[k * 3 + 1] = c[1] * well + L.col[k * 3 + 1] * (1 - well); L.col[k * 3 + 2] = c[2] * well + L.col[k * 3 + 2] * (1 - well);
        L.height[k] += well * (t * 0.0012 - 0.0012);
        L.rough[k] = 0.5;
        L.metal[k] = L.metal[k] * (1 - well) + well * t;
      }
    } else if (isLiner(k)) {
      // black bag: thin film in sharp folds, glossy, dusty in the creases; pulled tight over the rim
      const tight = sstep(0.66, 0.705, y);
      const f1 = Math.abs(fbm3(x * 38 + z * 21, y * 14, z * 38 - x * 17, 3, 107) - 0.5) * 2;
      const f2 = Math.abs(fbm3(x * 120, y * 60, z * 120, 2, 109) - 0.5) * 2;
      const fold = (1 - f1) * (1 - f1);
      L.height[k] = (0.0022 * fold + 0.0005 * (1 - f2)) * (1 - tight * 0.75);
      const sheen = 0.014 + 0.012 * fold;
      const dusty = clamp01(f1 * 0.5 + sstep(0.6, 0.4, y) * 0.3) * 0.25;
      const c = mix3([sheen, sheen, sheen * 1.05], [0.12, 0.115, 0.105], dusty);
      L.col[k * 3] = c[0]; L.col[k * 3 + 1] = c[1]; L.col[k * 3 + 2] = c[2];
      L.rough[k] = clamp01(0.24 + 0.3 * f2 + dusty);
      L.metal[k] = 0;
    }
  }

  // the door label: a printed vinyl sticker (wording generic: see the notes; no photograph)
  const toHex = (c: number[]) => '#' + c.map((v) => Math.round(255 * (v <= 0.0031308 ? v * 12.92 : 1.055 * Math.pow(v, 1 / 2.4) - 0.055)).toString(16).padStart(2, '0')).join('');
  void toHex;
  stamp(gb, L, R.label, (g, W, H) => {
    const rr = (x: number, y: number, w: number, h: number, r: number) => { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); };
    // sticker with a torn-away lower right corner
    g.save();
    g.beginPath();
    g.moveTo(0, 0); g.lineTo(W, 0); g.lineTo(W, H - 46); g.lineTo(W - 9, H - 40); g.lineTo(W - 22, H - 27); g.lineTo(W - 30, H - 12); g.lineTo(W - 44, H); g.lineTo(0, H); g.closePath();
    g.clip();
    rr(2, 2, W - 4, H - 4, 12);
    g.fillStyle = '#e9ebe4';
    g.fill();
    rr(8, 8, W - 16, H - 16, 8);
    g.strokeStyle = '#1e6a3c';
    g.lineWidth = 3;
    g.stroke();
    // pictogram: a figure dropping litter into a bin, white on a green disc
    const cx = 72, cy = 92, r0 = 52;
    g.fillStyle = '#1e6a3c';
    g.beginPath(); g.arc(cx, cy, r0, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#f4f5f0';
    g.strokeStyle = '#f4f5f0';
    g.lineCap = 'round';
    g.lineJoin = 'round';
    g.beginPath(); g.arc(cx - 14, cy - 28, 8, 0, Math.PI * 2); g.fill(); // head
    g.lineWidth = 10;
    g.beginPath(); g.moveTo(cx - 14, cy - 14); g.lineTo(cx - 16, cy + 10); g.stroke(); // body
    g.lineWidth = 7;
    g.beginPath(); g.moveTo(cx - 16, cy + 10); g.lineTo(cx - 24, cy + 36); g.moveTo(cx - 16, cy + 10); g.lineTo(cx - 8, cy + 36); g.stroke(); // legs
    g.lineWidth = 6;
    g.beginPath(); g.moveTo(cx - 13, cy - 10); g.lineTo(cx + 4, cy - 4); g.lineTo(cx + 14, cy - 12); g.stroke(); // arm
    g.fillRect(cx + 15, cy - 6, 6, 6); // the litter
    g.beginPath(); g.moveTo(cx + 8, cy + 8); g.lineTo(cx + 32, cy + 8); g.lineTo(cx + 29, cy + 37); g.lineTo(cx + 11, cy + 37); g.closePath(); g.fill(); // bin
    g.fillRect(cx + 5, cy + 3, 30, 4);
    // wording
    g.fillStyle = '#1e6a3c';
    g.textAlign = 'left';
    g.textBaseline = 'alphabetic';
    g.font = '700 27px "DejaVu Sans Condensed", "DejaVu Sans", Arial, sans-serif';
    g.fillText('KEEP', 140, 62);
    g.fillText('SINGAPORE', 140, 92);
    g.fillText('CLEAN', 140, 122);
    g.fillStyle = '#20242a';
    g.font = '700 25px "WenQuanYi Zen Hei", "Noto Sans CJK SC", sans-serif';
    g.fillText('请勿乱抛垃圾', 140, 158);
    g.fillStyle = '#1e6a3c';
    g.fillRect(20, 172, W - 40, 2);
    g.fillStyle = '#20242a';
    g.font = '600 15px "DejaVu Sans", Arial, sans-serif';
    g.fillText('Please bin your litter.', 22, 196);
    g.fillText('Littering is an offence.', 22, 216);
    g.restore();
  }, { rough: 0.38, relief: 0.00012 });
  const lr = R.label;
  for (let py = 0; py < lr[3]; py++)
    for (let px = 0; px < lr[2]; px++) {
      const k = (lr[1] + py) * S + lr[0] + px;
      if (!gb.mask[k] || L.height[k] < 0.00005) continue;
      // the print fades and yellows, picks up scratches and a dirty rim; the film lifts at the tear
      const u = px / lr[2], v = py / lr[3];
      const fade = 0.1 + 0.25 * fbm3(u * 3, v * 3, 1, 3, 111);
      const yel: [number, number, number] = [0.62, 0.6, 0.48];
      let c = mix3([L.col[k * 3], L.col[k * 3 + 1], L.col[k * 3 + 2]], yel, fade);
      const rim = sstep(0.05, 0.0, Math.min(u, v * 0.7, 1 - u, (1 - v) * 0.7)) * (0.4 + 0.6 * fbm3(u * 40, v * 30, 2, 3, 113));
      const dirt = clamp01(rim * 0.7 + sstep(0.6, 0.8, fbm3(u * 9, v * 5, 3, 4, 115)) * 0.35 + sstep(0.55, 0.75, fbm3(u * 120, v * 2.5, 4, 3, 117)) * 0.22);
      c = mix3(c, [0.09, 0.085, 0.07], dirt * 0.6);
      const scr = sstep(0.84, 0.87, vnoise3(u * 30 + v * 60, u * 6 - v * 3, 5, 119)) * sstep(0.5, 0.7, fbm3(u * 5, v * 5, 6, 2, 121));
      c = mix3(c, [0.8, 0.8, 0.76], scr * 0.7);
      L.col[k * 3] = c[0]; L.col[k * 3 + 1] = c[1]; L.col[k * 3 + 2] = c[2];
      L.rough[k] = clamp01(L.rough[k] + dirt * 0.4 + scr * 0.3 + fade * 0.2);
      L.height[k] -= scr * 0.00006;
    }

  // the far level has no cut openings: paint them dark where the hood's unused texels lie
  {
    const per = 2 * (LBIN.hoodW + LBIN.hoodD) - 8 * 0.076 + 2 * Math.PI * 0.076, total = lbinHoodLen();
    const vOf = (y: number) => R.hood[1] + (1 - (0.0075 + (y - 0.685)) / total) * R.hood[3];
    const y0 = Math.ceil(vOf(SL.y1)), y1 = Math.floor(vOf(SL.y0));
    const du = (SL.half / per) * R.hood[2];
    for (let py = y0; py <= y1; py++)
      for (let px = 0; px < R.hood[2]; px++) {
        const d = Math.min(Math.abs(px - R.hood[2] / 2), px, R.hood[2] - px);
        if (d > du) continue;
        const k = py * S + R.hood[0] + px;
        if (gb.mask[k]) continue;
        gb.mask[k] = 1;
        gb.ao[k] = 0.35;
        L.col[k * 3] = 0.008; L.col[k * 3 + 1] = 0.011; L.col[k * 3 + 2] = 0.009;
        L.rough[k] = 0.8;
        L.metal[k] = 0;
        // give the texel a place so the normal pass treats it as a flat neighbour
        gb.mu[k] = gb.mv[k] = 0.0018;
      }
  }
  return compose(gb, L, 'lbin');
}

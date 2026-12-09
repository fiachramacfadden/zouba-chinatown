// Surfaces of the hawker table and its setting, authored in code and baked to three shared
// atlases when the dressing is built (nothing is loaded from disk):
//   setAtlas   1024: trays, melamine, wood, steel, broth, rice, noodles, egg, fish cake, meats,
//                    leaf, cucumber, cloth, used tissue
//   printAtlas 1024: can labels and ends, tissue wrap, buzzer face, kopi cup band
//   furnAtlas  1024: the table top (scratches, cup rings, worn sheen), stool seat (worn edge),
//                    black painted steel (chips), concrete footing
//   decals      256: contact shadow, wet ring under a cold drink, crumbs, a spill
// Each atlas is albedo + normal + ORM (occlusion unused, roughness in G, metalness in B): a
// material takes at most 4 samplers from here (albedo, normal, roughness, metalness).
// Every brand and every word printed here is invented.
import * as THREE from 'three';

export interface Reg {
  x: number;
  y: number;
  w: number;
  h: number;
}
export const SET_SIZE = 1024;
export const SET: Record<string, Reg> = {
  tray: { x: 0, y: 0, w: 512, h: 384 },
  melamine: { x: 512, y: 0, w: 256, h: 256 },
  broth: { x: 512, y: 256, w: 256, h: 256 },
  rice: { x: 768, y: 256, w: 256, h: 256 },
  wood: { x: 0, y: 640, w: 256, h: 32 },
  noodle: { x: 256, y: 640, w: 256, h: 32 },
  steel: { x: 0, y: 672, w: 256, h: 96 },
  prawn: { x: 256, y: 672, w: 128, h: 96 },
  straw: { x: 384, y: 672, w: 128, h: 96 },
  noodlebed: { x: 512, y: 512, w: 256, h: 256 },
  egg: { x: 768, y: 512, w: 128, h: 128 },
  fishcake: { x: 896, y: 512, w: 128, h: 128 },
  meat: { x: 768, y: 640, w: 128, h: 128 },
  chicken: { x: 896, y: 640, w: 128, h: 128 },
  fried: { x: 0, y: 768, w: 256, h: 256 },
  tissueUsed: { x: 256, y: 768, w: 256, h: 256 },
  leaf: { x: 512, y: 768, w: 128, h: 128 },
  cucumber: { x: 640, y: 768, w: 128, h: 128 },
  plain: { x: 768, y: 768, w: 64, h: 64 },
  gloss: { x: 832, y: 768, w: 64, h: 64 },
  cloth: { x: 896, y: 768, w: 128, h: 128 },
  sauce: { x: 512, y: 896, w: 128, h: 128 },
  tofu: { x: 640, y: 896, w: 128, h: 128 },
  matte: { x: 768, y: 832, w: 64, h: 64 },
  ice: { x: 832, y: 832, w: 64, h: 64 },
};
export const PRINT_SIZE = 1024;
export const PRINT: Record<string, Reg> = {
  label0: { x: 0, y: 0, w: 512, h: 256 },
  label1: { x: 512, y: 0, w: 512, h: 256 },
  tissue: { x: 0, y: 256, w: 512, h: 384 },
  buzzer: { x: 512, y: 256, w: 256, h: 256 },
  cantop: { x: 768, y: 256, w: 256, h: 256 },
  kopiband: { x: 512, y: 512, w: 512, h: 64 },
  film: { x: 512, y: 576, w: 128, h: 128 },
};
export const FURN_SIZE = 1024;
export const FURN: Record<string, Reg> = {
  top: { x: 0, y: 0, w: 640, h: 640 },
  seat: { x: 640, y: 0, w: 384, h: 384 },
  paint: { x: 640, y: 384, w: 384, h: 256 },
  concrete: { x: 0, y: 640, w: 512, h: 384 },
  edge: { x: 512, y: 640, w: 512, h: 64 },
  under: { x: 512, y: 704, w: 256, h: 256 },
};
export const DECAL: Record<string, Reg> = {
  shadow: { x: 0, y: 0, w: 128, h: 128 },
  ring: { x: 128, y: 0, w: 128, h: 128 },
  crumbs: { x: 0, y: 128, w: 128, h: 128 },
  spill: { x: 128, y: 128, w: 128, h: 128 },
};

type G2 = CanvasRenderingContext2D;
/** Run a step generator to the end. */
export function runSteps<T>(it: Generator<string, T, unknown>): T {
  for (;;) {
    const r = it.next();
    if (r.done) return r.value;
  }
}
function lcg(seed: number) {
  let s = seed >>> 0 || 1;
  return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
}
const grey = (v: number, a = 1) => `rgba(${v | 0},${v | 0},${v | 0},${a})`;

/** Albedo, height (for the normal map), roughness and metalness canvases painted side by side. */
class Bake {
  col: G2;
  hgt: G2;
  rgh: G2;
  met: G2;
  constructor(readonly size: number) {
    const mk = () => {
      const c = document.createElement('canvas');
      c.width = c.height = size;
      return c.getContext('2d', { willReadFrequently: true })!;
    };
    this.col = mk();
    this.hgt = mk();
    this.rgh = mk();
    this.met = mk();
    this.hgt.fillStyle = grey(128);
    this.hgt.fillRect(0, 0, size, size);
    this.rgh.fillStyle = grey(128);
    this.rgh.fillRect(0, 0, size, size);
    this.met.fillStyle = '#000';
    this.met.fillRect(0, 0, size, size);
  }
  /** Run `fn` with all four contexts clipped and translated to a region. */
  region(r: Reg, fn: (c: G2, h: G2, ro: G2, m: G2, w: number, hh: number) => void) {
    const all = [this.col, this.hgt, this.rgh, this.met];
    for (const g of all) {
      g.save();
      g.beginPath();
      g.rect(r.x, r.y, r.w, r.h);
      g.clip();
      g.translate(r.x, r.y);
    }
    fn(this.col, this.hgt, this.rgh, this.met, r.w, r.h);
    for (const g of all) g.restore();
  }
  fill(r: Reg, colour: string, rough: number, height = 128, metal = 0) {
    this.region(r, (c, h, ro, m, w, hh) => {
      c.fillStyle = colour;
      c.fillRect(0, 0, w, hh);
      h.fillStyle = grey(height);
      h.fillRect(0, 0, w, hh);
      ro.fillStyle = grey(rough * 255);
      ro.fillRect(0, 0, w, hh);
      m.fillStyle = grey(metal * 255);
      m.fillRect(0, 0, w, hh);
    });
  }
  /** Fine per-pixel noise on a region: albedo +-amp, height +-hAmp, roughness +-rAmp. */
  grain(r: Reg, seed: number, amp: number, hAmp: number, rAmp = 0, scale = 1) {
    const rnd = lcg(seed);
    const w = Math.ceil(r.w / scale), h = Math.ceil(r.h / scale);
    const n = new Float32Array(w * h);
    for (let i = 0; i < n.length; i++) n[i] = rnd() - 0.5;
    const apply = (g: G2, a: number, mono: boolean) => {
      if (!a) return;
      const id = g.getImageData(r.x, r.y, r.w, r.h);
      const d = id.data;
      for (let y = 0; y < r.h; y++)
        for (let x = 0; x < r.w; x++) {
          const v = n[Math.floor(y / scale) * w + Math.floor(x / scale)] * a * 2;
          const i = (y * r.w + x) * 4;
          d[i] += v;
          d[i + 1] += v;
          d[i + 2] += mono ? v : v * 0.9;
        }
      g.putImageData(id, r.x, r.y);
    };
    apply(this.col, amp, false);
    apply(this.hgt, hAmp, true);
    apply(this.rgh, rAmp, true);
  }
  textures(strength: number): { map: THREE.CanvasTexture; normal: THREE.CanvasTexture; orm: THREE.CanvasTexture } {
    const S = this.size;
    const hd = this.hgt.getImageData(0, 0, S, S).data;
    const nc = document.createElement('canvas');
    nc.width = nc.height = S;
    const ng = nc.getContext('2d')!;
    const nid = ng.createImageData(S, S);
    const H = (x: number, y: number) => hd[(Math.min(S - 1, Math.max(0, y)) * S + Math.min(S - 1, Math.max(0, x))) * 4];
    for (let y = 0; y < S; y++)
      for (let x = 0; x < S; x++) {
        const dx = (H(x + 1, y) - H(x - 1, y)) * strength, dy = (H(x, y + 1) - H(x, y - 1)) * strength;
        const l = Math.hypot(dx, dy, 255);
        const i = (y * S + x) * 4;
        nid.data[i] = 127.5 - (dx / l) * 127.5;
        nid.data[i + 1] = 127.5 + (dy / l) * 127.5;
        nid.data[i + 2] = 127.5 + (255 / l) * 127.5;
        nid.data[i + 3] = 255;
      }
    ng.putImageData(nid, 0, 0);
    const rd = this.rgh.getImageData(0, 0, S, S).data, md = this.met.getImageData(0, 0, S, S).data;
    const oc = document.createElement('canvas');
    oc.width = oc.height = S;
    const og = oc.getContext('2d')!;
    const oid = og.createImageData(S, S);
    for (let i = 0; i < S * S * 4; i += 4) {
      oid.data[i] = 255;
      oid.data[i + 1] = rd[i];
      oid.data[i + 2] = md[i];
      oid.data[i + 3] = 255;
    }
    og.putImageData(oid, 0, 0);
    const tex = (c: HTMLCanvasElement, srgb: boolean) => {
      const t = new THREE.CanvasTexture(c);
      if (srgb) t.colorSpace = THREE.SRGBColorSpace;
      t.anisotropy = 8;
      return t;
    };
    return { map: tex(this.col.canvas, true), normal: tex(nc, false), orm: tex(oc, false) };
  }
}

/** Draw the same path on albedo / height / roughness with different inks. */
function ink(ctxs: [G2, string | null][], draw: (g: G2) => void) {
  for (const [g, style] of ctxs) {
    if (!style) continue;
    g.fillStyle = style;
    g.strokeStyle = style;
    draw(g);
  }
}
function blob(g: G2, x: number, y: number, r: number, rnd: () => number, lobes = 7, wob = 0.35) {
  g.beginPath();
  const a0 = rnd() * 6.28;
  const rs: number[] = [];
  for (let i = 0; i < lobes; i++) rs.push(r * (1 - wob + rnd() * wob * 2));
  for (let i = 0; i <= lobes * 6; i++) {
    const t = (i / (lobes * 6)) * lobes;
    const k = Math.floor(t) % lobes, f = t - Math.floor(t);
    const s = f * f * (3 - 2 * f);
    const rr = rs[k] * (1 - s) + rs[(k + 1) % lobes] * s;
    const a = a0 + (i / (lobes * 6)) * Math.PI * 2;
    if (i === 0) g.moveTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr);
    else g.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr);
  }
  g.closePath();
}

// ------------------------------------------------------------------ the setting
export function bakeSetAtlas(): { map: THREE.CanvasTexture; normal: THREE.CanvasTexture; orm: THREE.CanvasTexture } {
  return runSteps(bakeSetAtlasSteps());
}
/** bakeSetAtlas as steps (a yield between the painted regions), for building over several frames. */
export function* bakeSetAtlasSteps(): Generator<string, { map: THREE.CanvasTexture; normal: THREE.CanvasTexture; orm: THREE.CanvasTexture }, unknown> {
  const B = new Bake(SET_SIZE);
  B.fill({ x: 0, y: 0, w: SET_SIZE, h: SET_SIZE }, '#ffffff', 0.5);
  const r = lcg(2024);

  yield 'bakeSetAtlas';
  // ---- tray: pebbled anti-slip floor, tinted per tray. Sauce drips, dried rings, crumbs.
  B.fill(SET.tray, '#f4f4f2', 0.52);
  yield 'bakeSetAtlas';
  B.region(SET.tray, (c, h, ro, _m, w, hh) => {
    // pebble texture: tiny raised bumps on a grid with jitter (albedo untouched, height + roughness)
    for (let y = 2; y < hh; y += 4)
      for (let x = (y / 4) % 2 ? 2 : 4; x < w; x += 4) {
        const jx = x + (r() - 0.5) * 1.2, jy = y + (r() - 0.5) * 1.2;
        h.fillStyle = grey(150 + r() * 40, 0.9);
        h.fillRect(jx, jy, 2, 2);
      }
    // scuffed centre where crockery slides: slightly paler and glossier
    const gr = c.createRadialGradient(w / 2, hh / 2, 30, w / 2, hh / 2, w * 0.5);
    gr.addColorStop(0, 'rgba(255,255,255,0.22)');
    gr.addColorStop(1, 'rgba(255,255,255,0)');
    c.fillStyle = gr;
    c.fillRect(0, 0, w, hh);
    const g2 = ro.createRadialGradient(w / 2, hh / 2, 30, w / 2, hh / 2, w * 0.5);
    g2.addColorStop(0, 'rgba(95,95,95,0.5)');
    g2.addColorStop(1, 'rgba(95,95,95,0)');
    ro.fillStyle = g2;
    ro.fillRect(0, 0, w, hh);
    // fine scratches
    c.lineCap = 'round';
    for (let i = 0; i < 140; i++) {
      const x = r() * w, y = r() * hh, a = r() * 6.28, L = 6 + r() * 40;
      ink([[c, `rgba(255,255,255,${0.1 + r() * 0.15})`], [ro, grey(190, 0.5)], [h, grey(110, 0.5)]], (g) => {
        g.lineWidth = 0.7;
        g.beginPath();
        g.moveTo(x, y);
        g.lineTo(x + Math.cos(a) * L, y + Math.sin(a) * L);
        g.stroke();
      });
    }
    // dried ring where a wet bowl stood
    for (let i = 0; i < 2; i++) {
      const x = 110 + r() * 220, y = 110 + r() * 150, rad = 46 + r() * 20;
      ink([[c, 'rgba(120,96,70,0.16)'], [ro, grey(70, 0.5)]], (g) => {
        g.lineWidth = 2.2;
        g.beginPath();
        g.arc(x, y, rad, r() * 3, r() * 3 + 4.4);
        g.stroke();
      });
    }
    // sauce drips: chilli (red-orange), dark soy (brown), curry (yellow); glossy, slightly raised
    const sauces = ['rgba(176,44,20,0.85)', 'rgba(58,30,14,0.8)', 'rgba(196,128,26,0.8)', 'rgba(150,52,22,0.8)'];
    for (let i = 0; i < 9; i++) {
      const x = 30 + r() * (w - 60), y = 30 + r() * (hh - 60), s = sauces[Math.floor(r() * sauces.length)];
      const rad = 2 + r() * r() * 9;
      for (const g of [c, ro, h]) blob(g, x, y, rad, lcg(i * 31 + 7), 6, 0.4);
      c.fillStyle = s;
      c.fill();
      ro.fillStyle = grey(18);
      ro.fill();
      h.fillStyle = grey(178, 0.8);
      h.fill();
      // a few satellite spatters
      for (let k = 0; k < 4; k++) {
        const a = r() * 6.28, d = rad * (1.4 + r() * 2);
        ink([[c, s], [ro, grey(25)]], (g) => {
          g.beginPath();
          g.arc(x + Math.cos(a) * d, y + Math.sin(a) * d, 0.6 + r() * 1.3, 0, 6.3);
          g.fill();
        });
      }
    }
    // crumbs and rice grains
    for (let i = 0; i < 70; i++) {
      const x = r() * w, y = r() * hh, a = r() * 3.14;
      const rice = r() < 0.35;
      ink([[c, rice ? 'rgba(250,246,232,0.95)' : `rgba(${150 + r() * 60},${100 + r() * 50},${50 + r() * 30},0.9)`], [h, grey(215)], [ro, grey(170)]], (g) => {
        g.beginPath();
        g.ellipse(x, y, rice ? 2.6 : 0.8 + r() * 1.2, rice ? 1.1 : 0.7 + r() * 0.8, a, 0, 6.3);
        g.fill();
      });
    }
  });
  B.grain(SET.tray, 5, 5, 0, 10);

  yield 'bakeSetAtlas';
  // ---- melamine: smooth, glossy, with fine cutlery scratches and faint tea staining
  B.fill(SET.melamine, '#fbfaf6', 0.2);
  yield 'bakeSetAtlas';
  B.region(SET.melamine, (c, h, ro, _m, w, hh) => {
    for (let i = 0; i < 160; i++) {
      const x = r() * w, y = r() * hh, a = r() * 6.28, L = 5 + r() * 28;
      ink([[c, `rgba(150,140,125,${0.06 + r() * 0.1})`], [ro, grey(150, 0.55)], [h, grey(116, 0.6)]], (g) => {
        g.lineWidth = 0.6;
        g.beginPath();
        g.moveTo(x, y);
        g.quadraticCurveTo(x + Math.cos(a) * L * 0.5 + (r() - 0.5) * 6, y + Math.sin(a) * L * 0.5 + (r() - 0.5) * 6, x + Math.cos(a) * L, y + Math.sin(a) * L);
        g.stroke();
      });
    }
    for (let i = 0; i < 6; i++) {
      const gx = r() * w, gy = r() * hh, gr = c.createRadialGradient(gx, gy, 0, gx, gy, 30 + r() * 30);
      gr.addColorStop(0, 'rgba(190,160,110,0.07)');
      gr.addColorStop(1, 'rgba(190,160,110,0)');
      c.fillStyle = gr;
      c.fillRect(0, 0, w, hh);
    }
  });
  B.grain(SET.melamine, 9, 2, 1.5, 6);

  yield 'bakeSetAtlas';
  // ---- broth: droplets of oil, a darker rim, flecks. Tinted per dish.
  B.fill(SET.broth, '#f2ead8', 0.06);
  yield 'bakeSetAtlas';
  B.region(SET.broth, (c, h, ro, _m, w, hh) => {
    const gr = c.createRadialGradient(w / 2, hh / 2, w * 0.2, w / 2, hh / 2, w * 0.5);
    gr.addColorStop(0, 'rgba(120,90,50,0)');
    gr.addColorStop(0.85, 'rgba(120,90,50,0.1)');
    gr.addColorStop(1, 'rgba(90,60,30,0.3)');
    c.fillStyle = gr;
    c.fillRect(0, 0, w, hh);
    for (let i = 0; i < 230; i++) {
      const x = r() * w, y = r() * hh, rad = 1 + r() * r() * 9;
      // an oil eye: paler disc with a thin bright edge
      c.fillStyle = `rgba(255,196,84,${0.22 + r() * 0.2})`;
      c.beginPath();
      c.arc(x, y, rad, 0, 6.3);
      c.fill();
      c.strokeStyle = 'rgba(150,96,30,0.35)';
      c.lineWidth = 0.7;
      c.stroke();
      h.fillStyle = grey(140, 0.6);
      h.beginPath();
      h.arc(x, y, rad, 0, 6.3);
      h.fill();
      ro.fillStyle = grey(8);
      ro.beginPath();
      ro.arc(x, y, rad, 0, 6.3);
      ro.fill();
    }
    for (let i = 0; i < 160; i++) {
      c.fillStyle = r() < 0.5 ? 'rgba(60,100,30,0.6)' : 'rgba(120,60,20,0.5)';
      c.fillRect(r() * w, r() * hh, 1 + r() * 1.5, 1 + r());
    }
  });

  yield 'bakeSetAtlas';
  // ---- rice: packed grains
  B.fill(SET.rice, '#f3efe2', 0.55, 90);
  yield 'bakeSetAtlas';
  B.region(SET.rice, (c, h, ro, _m, w, hh) => {
    for (let i = 0; i < 2600; i++) {
      const x = r() * w, y = r() * hh, a = r() * 3.14, L = 5.5 + r() * 2.5, t = 1.8 + r() * 0.6;
      const v = 232 + r() * 23;
      c.fillStyle = `rgb(${v},${v - 3},${v - 16 + r() * 8})`;
      c.beginPath();
      c.ellipse(x, y, L / 2, t / 2, a, 0, 6.3);
      c.fill();
      c.strokeStyle = 'rgba(150,135,100,0.25)';
      c.lineWidth = 0.4;
      c.stroke();
      h.fillStyle = grey(150 + r() * 90);
      h.beginPath();
      h.ellipse(x, y, L / 2, t / 2, a, 0, 6.3);
      h.fill();
      ro.fillStyle = grey(95 + r() * 50);
      ro.beginPath();
      ro.ellipse(x, y, L / 2, t / 2, a, 0, 6.3);
      ro.fill();
    }
  });

  yield 'bakeSetAtlas';
  // ---- bamboo / melamine chopsticks: long grain
  B.fill(SET.wood, '#d9b77c', 0.55);
  yield 'bakeSetAtlas';
  B.region(SET.wood, (c, h, _ro, _m, w, hh) => {
    for (let i = 0; i < 90; i++) {
      const y = r() * hh;
      ink([[c, `rgba(${110 + r() * 50},${70 + r() * 40},30,${0.15 + r() * 0.25})`], [h, grey(110, 0.4)]], (g) => {
        g.lineWidth = 0.5 + r();
        g.beginPath();
        g.moveTo(0, y);
        g.lineTo(w, y + (r() - 0.5) * 3);
        g.stroke();
      });
    }
    // the tip end is stained by soup
    const gr = c.createLinearGradient(0, 0, w, 0);
    gr.addColorStop(0, 'rgba(120,60,20,0.35)');
    gr.addColorStop(0.3, 'rgba(120,60,20,0)');
    c.fillStyle = gr;
    c.fillRect(0, 0, w, hh);
  });

  yield 'bakeSetAtlas';
  // ---- one noodle strand (u along it): faint streaks, a sheen of sauce
  B.fill(SET.noodle, '#ffffff', 0.3);
  yield 'bakeSetAtlas';
  B.region(SET.noodle, (c, _h, ro, _m, w, hh) => {
    for (let i = 0; i < 60; i++) {
      c.fillStyle = `rgba(150,110,40,${r() * 0.12})`;
      c.fillRect(r() * w, 0, 2 + r() * 14, hh);
      ro.fillStyle = grey(40 + r() * 80, 0.4);
      ro.fillRect(r() * w, 0, 3 + r() * 20, hh);
    }
  });

  yield 'bakeSetAtlas';
  // ---- stainless: brushed along u
  B.fill(SET.steel, '#d8dadc', 0.26, 128, 1);
  yield 'bakeSetAtlas';
  B.region(SET.steel, (c, _h, ro, _m, w, hh) => {
    for (let i = 0; i < 260; i++) {
      const y = r() * hh;
      c.fillStyle = `rgba(${r() < 0.5 ? 255 : 90},${r() < 0.5 ? 255 : 95},${r() < 0.5 ? 255 : 100},0.07)`;
      c.fillRect(0, y, w, 0.6 + r());
      ro.fillStyle = grey(30 + r() * 90, 0.3);
      ro.fillRect(0, y, w, 0.6 + r());
    }
  });

  yield 'bakeSetAtlas';
  // ---- prawn shell: orange bands
  B.fill(SET.prawn, '#f3a274', 0.28);
  yield 'bakeSetAtlas';
  B.region(SET.prawn, (c, h, _ro, _m, w, hh) => {
    for (let x = 0; x < w; x += 16) {
      c.fillStyle = 'rgba(226,84,40,0.75)';
      c.fillRect(x, 0, 6, hh);
      c.fillStyle = 'rgba(255,236,220,0.5)';
      c.fillRect(x + 9, 0, 4, hh);
      h.fillStyle = grey(100);
      h.fillRect(x + 6, 0, 1.5, hh);
    }
  });

  yield 'bakeSetAtlas';
  // ---- straw: white with thin stripes along its length
  B.fill(SET.straw, '#fbfbf8', 0.35);
  yield 'bakeSetAtlas';
  B.region(SET.straw, (c, _h, _ro, _m, w, hh) => {
    for (let y = 0; y < hh; y += 24) {
      c.fillStyle = '#d9342b';
      c.fillRect(0, y, w, 5);
      c.fillStyle = '#2b6fd9';
      c.fillRect(0, y + 12, w, 2);
    }
  });

  yield 'bakeSetAtlas';
  // ---- noodle bed (top view of a tangle): tinted per dish
  B.fill(SET.noodlebed, '#b9b3a2', 0.45, 60);
  yield 'bakeSetAtlas';
  B.region(SET.noodlebed, (c, h, ro, _m, w, hh) => {
    for (let pass = 0; pass < 3; pass++)
      for (let i = 0; i < 70; i++) {
        let x = r() * w, y = r() * hh, a = r() * 6.28;
        const lw = 5.5;
        const pts: [number, number][] = [[x, y]];
        for (let k = 0; k < 26; k++) {
          a += (r() - 0.5) * 0.9;
          x += Math.cos(a) * 7;
          y += Math.sin(a) * 7;
          pts.push([x, y]);
        }
        const path = (g: G2) => {
          g.beginPath();
          g.moveTo(pts[0][0], pts[0][1]);
          for (const p of pts) g.lineTo(p[0], p[1]);
          g.stroke();
        };
        const lv = 60 + pass * 60 + r() * 30;
        for (const [g, s, wd] of [[c, 'rgba(110,95,60,0.55)', lw + 1.6], [c, grey(215 + pass * 15 + r() * 10), lw], [h, grey(lv), lw + 1], [h, grey(lv + 45), lw * 0.45], [ro, grey(60 + r() * 60), lw]] as [G2, string, number][]) {
          g.strokeStyle = s;
          g.lineWidth = wd;
          g.lineCap = 'round';
          g.lineJoin = 'round';
          path(g);
        }
      }
  });

  yield 'bakeSetAtlas';
  // ---- hard-boiled egg, cut face: white with a yolk
  B.fill(SET.egg, '#fbf8ee', 0.42);
  yield 'bakeSetAtlas';
  B.region(SET.egg, (c, h, ro, _m, w, hh) => {
    const gr = c.createRadialGradient(w / 2, hh * 0.52, 2, w / 2, hh * 0.52, w * 0.27);
    gr.addColorStop(0, '#f2a51c');
    gr.addColorStop(0.75, '#f5b62e');
    gr.addColorStop(0.96, '#e9c768');
    gr.addColorStop(1, 'rgba(240,225,170,0)');
    c.fillStyle = gr;
    c.beginPath();
    c.arc(w / 2, hh * 0.52, w * 0.27, 0, 6.3);
    c.fill();
    ro.fillStyle = grey(165);
    ro.beginPath();
    ro.arc(w / 2, hh * 0.52, w * 0.26, 0, 6.3);
    ro.fill();
    for (let i = 0; i < 300; i++) {
      const a = r() * 6.28, d = r() * w * 0.25;
      h.fillStyle = grey(110 + r() * 40, 0.6);
      h.fillRect(w / 2 + Math.cos(a) * d, hh * 0.52 + Math.sin(a) * d, 1.5, 1.5);
    }
  });

  yield 'bakeSetAtlas';
  // ---- fish cake slice: white paste, a browned fried skin round the edge
  B.fill(SET.fishcake, '#f4efe2', 0.4);
  yield 'bakeSetAtlas';
  B.region(SET.fishcake, (c, h, _ro, _m, w, hh) => {
    c.strokeStyle = '#b9763a';
    c.lineWidth = 9;
    c.strokeRect(0, 0, w, hh);
    c.strokeStyle = 'rgba(214,160,96,0.7)';
    c.lineWidth = 5;
    c.strokeRect(7, 7, w - 14, hh - 14);
    for (let i = 0; i < 200; i++) {
      h.fillStyle = grey(110 + r() * 40, 0.5);
      h.beginPath();
      h.arc(r() * w, r() * hh, 0.6 + r() * 1.2, 0, 6.3);
      h.fill();
    }
  });

  yield 'bakeSetAtlas';
  // ---- char siew / roast meat slice: red-lacquered edge, grained lean meat
  B.fill(SET.meat, '#b9826a', 0.45);
  yield 'bakeSetAtlas';
  B.region(SET.meat, (c, h, ro, _m, w, hh) => {
    for (let i = 0; i < 80; i++) {
      const y = r() * hh;
      ink([[c, `rgba(${90 + r() * 60},${50 + r() * 30},40,0.3)`], [h, grey(100, 0.5)]], (g) => {
        g.lineWidth = 0.7 + r() * 1.2;
        g.beginPath();
        g.moveTo(0, y);
        g.bezierCurveTo(w * 0.3, y + (r() - 0.5) * 12, w * 0.7, y + (r() - 0.5) * 12, w, y + (r() - 0.5) * 6);
        g.stroke();
      });
    }
    c.fillStyle = '#a81e22';
    c.fillRect(0, 0, w, 12);
    c.fillStyle = '#5a1410';
    c.fillRect(0, 0, w, 4);
    ro.fillStyle = grey(30);
    ro.fillRect(0, 0, w, 12);
    c.fillStyle = 'rgba(244,226,200,0.7)';
    c.fillRect(0, hh - 10, w, 10);
  });

  yield 'bakeSetAtlas';
  // ---- poached chicken: pale yellow skin with pores (top band), white grained meat below
  B.fill(SET.chicken, '#efe6d2', 0.5);
  yield 'bakeSetAtlas';
  B.region(SET.chicken, (c, h, ro, _m, w, hh) => {
    for (let i = 0; i < 70; i++) {
      const y = hh * 0.4 + r() * hh * 0.6;
      ink([[c, 'rgba(180,160,130,0.3)'], [h, grey(108, 0.5)]], (g) => {
        g.lineWidth = 0.6 + r();
        g.beginPath();
        g.moveTo(0, y);
        g.lineTo(w, y + (r() - 0.5) * 8);
        g.stroke();
      });
    }
    c.fillStyle = '#ecd58a';
    c.fillRect(0, 0, w, hh * 0.38);
    ro.fillStyle = grey(40);
    ro.fillRect(0, 0, w, hh * 0.38);
    for (let i = 0; i < 260; i++) {
      const x = r() * w, y = r() * hh * 0.36;
      c.fillStyle = 'rgba(190,150,70,0.45)';
      c.fillRect(x, y, 1.2, 1.2);
      h.fillStyle = grey(96);
      h.fillRect(x, y, 1.5, 1.5);
    }
  });

  yield 'bakeSetAtlas';
  // ---- fried things (shallots, ikan bilis, fried chicken, fritters): blistered golden crust
  B.fill(SET.fried, '#c98a3a', 0.6, 100);
  yield 'bakeSetAtlas';
  B.region(SET.fried, (c, h, ro, _m, w, hh) => {
    for (let i = 0; i < 900; i++) {
      const x = r() * w, y = r() * hh, rad = 1 + r() * 4;
      const v = r();
      ink([[c, `rgba(${150 + v * 90},${85 + v * 75},${25 + v * 40},0.55)`], [h, grey(90 + v * 130, 0.7)], [ro, grey(110 + r() * 80, 0.6)]], (g) => {
        blob(g, x, y, rad, r, 5, 0.4);
        g.fill();
      });
    }
  });

  yield 'bakeSetAtlas';
  // ---- a used tissue: creased white paper, a little grease
  B.fill(SET.tissueUsed, '#f7f5ef', 0.85);
  yield 'bakeSetAtlas';
  B.region(SET.tissueUsed, (c, h, _ro, _m, w, hh) => {
    for (let i = 0; i < 120; i++) {
      const x = r() * w, y = r() * hh, a = r() * 6.28, L = 10 + r() * 50;
      ink([[h, grey(r() < 0.5 ? 60 : 200, 0.6)], [c, `rgba(170,165,150,${0.1 + r() * 0.15})`]], (g) => {
        g.lineWidth = 1 + r() * 2.5;
        g.beginPath();
        g.moveTo(x, y);
        g.lineTo(x + Math.cos(a) * L, y + Math.sin(a) * L);
        g.stroke();
      });
    }
    for (let i = 0; i < 5; i++) {
      c.fillStyle = `rgba(${200 + r() * 30},${130 + r() * 50},60,0.22)`;
      blob(c, r() * w, r() * hh, 8 + r() * 16, r, 6, 0.4);
      c.fill();
    }
    // embossed dots of the ply
    for (let y = 4; y < hh; y += 8) for (let x = 4; x < w; x += 8) {
      h.fillStyle = grey(150, 0.5);
      h.fillRect(x, y, 2, 2);
    }
  });

  yield 'bakeSetAtlas';
  // ---- leaf (bok choy, lettuce, coriander): veins. u across, v stem to tip
  B.fill(SET.leaf, '#3f7d2c', 0.45);
  yield 'bakeSetAtlas';
  B.region(SET.leaf, (c, h, _ro, _m, w, hh) => {
    const gr = c.createLinearGradient(0, hh, 0, 0);
    gr.addColorStop(0, '#d2dcae');
    gr.addColorStop(0.28, '#6f9a44');
    gr.addColorStop(1, '#3a6426');
    c.fillStyle = gr;
    c.fillRect(0, 0, w, hh);
    ink([[c, 'rgba(225,238,200,0.75)'], [h, grey(175)]], (g) => {
      g.lineWidth = 3;
      g.beginPath();
      g.moveTo(w / 2, hh);
      g.lineTo(w / 2, 0);
      g.stroke();
      g.lineWidth = 1;
      for (let i = 1; i < 9; i++)
        for (const s of [-1, 1]) {
          g.beginPath();
          g.moveTo(w / 2, hh - i * 13);
          g.quadraticCurveTo(w / 2 + s * 24, hh - i * 13 - 12, w / 2 + s * 60, hh - i * 13 - 30);
          g.stroke();
        }
    });
  });
  B.grain(SET.leaf, 12, 6, 10, 8);

  yield 'bakeSetAtlas';
  // ---- cucumber slice: dark skin ring, pale flesh, seed chambers
  B.fill(SET.cucumber, '#27501c', 0.4);
  yield 'bakeSetAtlas';
  B.region(SET.cucumber, (c, h, _ro, _m, w, hh) => {
    c.fillStyle = '#d7e8ae';
    c.beginPath();
    c.arc(w / 2, hh / 2, w * 0.45, 0, 6.3);
    c.fill();
    c.fillStyle = '#c3dc8e';
    c.beginPath();
    c.arc(w / 2, hh / 2, w * 0.28, 0, 6.3);
    c.fill();
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * 6.28;
      ink([[c, 'rgba(238,244,206,0.9)'], [h, grey(105)]], (g) => {
        g.beginPath();
        g.ellipse(w / 2 + Math.cos(a) * w * 0.17, hh / 2 + Math.sin(a) * w * 0.17, 7, 3, a, 0, 6.3);
        g.fill();
      });
    }
  });

  yield 'bakeSetAtlas';
  // ---- plain swatches for vertex-coloured bits: semi-matte, glossy (sauces), matte, ice
  B.fill(SET.plain, '#ffffff', 0.45);
  B.fill(SET.gloss, '#ffffff', 0.08);
  B.fill(SET.matte, '#ffffff', 0.85);
  B.fill(SET.ice, '#ffffff', 0.04);
  B.grain(SET.plain, 21, 3, 5, 8);

  yield 'bakeSetAtlas';
  // ---- cleaning cloth: woven
  B.fill(SET.cloth, '#f2e9b8', 0.95);
  yield 'bakeSetAtlas';
  B.region(SET.cloth, (c, h, _ro, _m, w, hh) => {
    for (let y = 0; y < hh; y += 3) for (let x = 0; x < w; x += 3) {
      const up = ((x / 3) + (y / 3)) % 2 === 0;
      h.fillStyle = grey(up ? 170 : 90);
      h.fillRect(x, y, 3, 3);
      c.fillStyle = up ? 'rgba(255,255,255,0.12)' : 'rgba(110,90,30,0.12)';
      c.fillRect(x, y, 3, 3);
    }
    for (let i = 0; i < 9; i++) {
      c.fillStyle = `rgba(110,80,40,${0.08 + r() * 0.12})`;
      blob(c, r() * w, r() * hh, 10 + r() * 22, r, 6, 0.4);
      c.fill();
    }
    c.fillStyle = 'rgba(60,110,190,0.7)';
    c.fillRect(0, hh * 0.12, w, 4);
    c.fillRect(0, hh * 0.84, w, 4);
  });

  yield 'bakeSetAtlas';
  // ---- chunky sauce (sambal, minced meat, gravy): glossy, lumpy; tinted per use
  B.fill(SET.sauce, '#e8e0d4', 0.14, 100);
  yield 'bakeSetAtlas';
  B.region(SET.sauce, (c, h, ro, _m, w, hh) => {
    for (let i = 0; i < 420; i++) {
      const x = r() * w, y = r() * hh, rad = 1.5 + r() * 5, v = r();
      ink([[c, `rgba(${v < 0.5 ? 255 : 90},${v < 0.5 ? 240 : 60},${v < 0.5 ? 220 : 40},0.16)`], [h, grey(70 + v * 150, 0.7)], [ro, grey(10 + r() * 60, 0.7)]], (g) => {
        blob(g, x, y, rad, r, 5, 0.35);
        g.fill();
      });
    }
  });

  yield 'bakeSetAtlas';
  // ---- tofu / tau pok: porous golden skin
  B.fill(SET.tofu, '#e9c88a', 0.6, 120);
  yield 'bakeSetAtlas';
  B.region(SET.tofu, (c, h, _ro, _m, w, hh) => {
    for (let i = 0; i < 700; i++) {
      const x = r() * w, y = r() * hh, rad = 0.6 + r() * 2.2;
      ink([[c, `rgba(150,100,40,${0.2 + r() * 0.3})`], [h, grey(60 + r() * 40)]], (g) => {
        g.beginPath();
        g.arc(x, y, rad, 0, 6.3);
        g.fill();
      });
    }
  });

  yield 'bakeSetAtlas';
  return B.textures(2.2);
}

// ------------------------------------------------------------------ printed things
/** Can labels and ends, the tissue wrap, the buzzer face, the kopi cup's transfer band. */
export function bakePrintAtlas(): { map: THREE.CanvasTexture; normal: THREE.CanvasTexture; orm: THREE.CanvasTexture } {
  return runSteps(bakePrintAtlasSteps());
}
/** bakePrintAtlas as steps (a yield between the painted regions), for building over several frames. */
export function* bakePrintAtlasSteps(): Generator<string, { map: THREE.CanvasTexture; normal: THREE.CanvasTexture; orm: THREE.CanvasTexture }, unknown> {
  const B = new Bake(PRINT_SIZE);
  B.fill({ x: 0, y: 0, w: PRINT_SIZE, h: PRINT_SIZE }, '#ffffff', 0.4);
  const r = lcg(4242);
  const brands = [
    { name: 'KIRANA', sub: 'CHRYSANTHEMUM TEA', cn: '菊花茶', a: '#f2c41a', b: '#1d6a34', ink: '#16351f' },
    { name: 'TOLO', sub: 'ISOTONIC LIME', cn: '青柠', a: '#0f8a8a', b: '#f4f6f2', ink: '#ffffff' },
  ];
  brands.forEach((b, k) => {
    const reg = k ? PRINT.label1 : PRINT.label0;
    B.fill(reg, '#ffffff', 0.3, 128, 1);
    B.region(reg, (c, _h, ro, m, w, hh) => {
      const y0 = 0, H = hh;
      c.fillStyle = b.a;
      c.fillRect(0, y0, w, H);
      for (const half of [0, 1]) {
      c.save();
      c.beginPath();
      c.rect((half * w) / 2, 0, w / 2, H);
      c.clip();
      c.translate((half * w) / 2, 0);
      c.scale(0.5, 1);
      // a diagonal swoosh and a medallion
      c.fillStyle = b.b;
      c.beginPath();
      c.moveTo(0, y0 + H * 0.78);
      c.bezierCurveTo(w * 0.3, y0 + H * 0.5, w * 0.6, y0 + H * 0.95, w, y0 + H * 0.62);
      c.lineTo(w, y0 + H);
      c.lineTo(0, y0 + H);
      c.fill();
      c.fillStyle = b.ink;
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      c.font = `900 ${H * 0.34}px "Arial Black",Arial,sans-serif`;
      c.fillText(b.name, w * 0.5, y0 + H * 0.32, w * 0.8);
      c.font = `700 ${H * 0.1}px Arial,sans-serif`;
      c.fillText(b.sub, w * 0.5, y0 + H * 0.53, w * 0.86);
      c.font = `700 ${H * 0.17}px "Noto Sans CJK SC","PingFang SC","Heiti SC",sans-serif`;
      c.fillStyle = k ? b.a : '#ffffff';
      c.fillText(b.cn, w * 0.5, y0 + H * 0.82);
      // small print and a barcode at the seam
      c.fillStyle = b.ink;
      c.font = `${H * 0.05}px Arial`;
      c.fillText('320 ml', w * 0.9, y0 + H * 0.1);
      for (let i = 0; i < 14; i++) c.fillRect(4 + i * 2, y0 + H * 0.06, r() < 0.5 ? 1 : 0.5, H * 0.12);
      c.restore();
      }
      // bare aluminium bands at the top and bottom of each label
      for (const yy of [y0, y0 + H - 5]) {
        c.fillStyle = '#c9ccd0';
        c.fillRect(0, yy, w, 5);
        ro.fillStyle = grey(70);
        ro.fillRect(0, yy, w, 5);
      }
      // printed ink is a little rougher and less mirror-like than bare metal
      ro.fillStyle = grey(95, 0.75);
      ro.fillRect(0, 0, w, hh);
      m.fillStyle = grey(150);
      m.fillRect(0, 0, w, hh);
    });
  });

  yield 'bakePrintAtlas';
  // ---- can end: brushed aluminium, the scored opening, stamped rings (tab is geometry)
  B.fill(PRINT.cantop, '#cfd2d6', 0.32, 128, 1);
  yield 'bakePrintAtlas';
  B.region(PRINT.cantop, (c, h, ro, _m, w, hh) => {
    for (let i = 0; i < 260; i++) {
      c.strokeStyle = `rgba(${r() < 0.5 ? 255 : 120},${r() < 0.5 ? 255 : 125},${130 + r() * 125},0.1)`;
      c.lineWidth = 0.5;
      c.beginPath();
      c.arc(w / 2, hh / 2, r() * w * 0.5, r() * 6, r() * 6 + 1.5);
      c.stroke();
    }
    ink([[h, grey(96)], [c, 'rgba(90,92,96,0.5)']], (g) => {
      g.lineWidth = 1.6;
      g.beginPath();
      g.arc(w / 2, hh / 2, w * 0.4, 0, 6.3);
      g.stroke();
    });
    // the opening: a dark teardrop where the scored panel was pushed in
    ink([[c, '#17120e'], [h, grey(40)], [ro, grey(60)]], (g) => {
      g.beginPath();
      g.ellipse(w / 2, hh * 0.3, w * 0.13, hh * 0.16, 0, 0, 6.3);
      g.fill();
    });
  });

  yield 'bakePrintAtlas';
  // ---- tissue packet: printed flow-wrap (invented brand), glossy film
  B.fill(PRINT.tissue, '#ffffff', 0.22);
  yield 'bakePrintAtlas';
  B.region(PRINT.tissue, (c, h, ro, _m, w, hh) => {
    c.fillStyle = '#f7fbff';
    c.fillRect(0, 0, w, hh);
    // pastel field with a white cloud panel
    const gr = c.createLinearGradient(0, 0, w, hh);
    gr.addColorStop(0, '#dff0ff');
    gr.addColorStop(1, '#ffffff');
    c.fillStyle = gr;
    c.fillRect(0, 0, w, hh);
    c.fillStyle = 'rgba(255,255,255,0.95)';
    c.beginPath();
    c.ellipse(w * 0.5, hh * 0.52, w * 0.36, hh * 0.3, 0, 0, 6.3);
    c.fill();
    c.fillStyle = '#4a4f57';
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.font = `800 ${hh * 0.2}px "Arial Rounded MT Bold",Arial,sans-serif`;
    c.fillText('SoftLeaf', w * 0.5, hh * 0.44);
    c.font = `600 ${hh * 0.075}px Arial,sans-serif`;
    c.fillText('POCKET TISSUE · 3 PLY · 10 SHEETS', w * 0.5, hh * 0.62, w * 0.62);
    c.font = `700 ${hh * 0.1}px "Noto Sans CJK SC","PingFang SC",sans-serif`;
    c.fillText('柔叶纸巾', w * 0.5, hh * 0.76);
    // leaf motif
    for (let i = 0; i < 9; i++) {
      c.fillStyle = `rgba(110,170,120,${0.35 + r() * 0.3})`;
      c.beginPath();
      c.ellipse(w * (0.08 + r() * 0.84), hh * (i % 2 ? 0.14 : 0.9) + (r() - 0.5) * 8, 9, 4, r() * 3, 0, 6.3);
      c.fill();
    }
    // the perforated opening flap and the film's wrinkles
    ink([[c, 'rgba(120,130,145,0.6)'], [h, grey(105)]], (g) => {
      g.setLineDash([3, 3]);
      g.lineWidth = 1;
      g.beginPath();
      g.ellipse(w * 0.5, hh * 0.5, w * 0.4, hh * 0.36, 0, 0, 6.3);
      g.stroke();
      g.setLineDash([]);
    });
    for (let i = 0; i < 26; i++) {
      const x = r() * w, y = r() * hh, a = (r() - 0.5) * 0.8 + (r() < 0.5 ? 0 : 1.57), L = 20 + r() * 60;
      ink([[h, grey(r() < 0.5 ? 165 : 95, 0.55)], [ro, grey(60, 0.3)]], (g) => {
        g.lineWidth = 1 + r() * 2;
        g.beginPath();
        g.moveTo(x, y);
        g.lineTo(x + Math.cos(a) * L, y + Math.sin(a) * L);
        g.stroke();
      });
    }
    // crimped end seals: fine ridges across both short ends
    for (const x0 of [0, w - 14])
      for (let x = x0; x < x0 + 14; x += 2) {
        h.fillStyle = grey(x % 4 ? 170 : 90);
        h.fillRect(x, 0, 1, hh);
        c.fillStyle = 'rgba(200,210,225,0.25)';
        c.fillRect(x, 0, 1, hh);
      }
  });

  yield 'bakePrintAtlas';
  // ---- buzzer: black puck, a numbered sticker, a ring of LEDs
  B.fill(PRINT.buzzer, '#141516', 0.38);
  yield 'bakePrintAtlas';
  B.region(PRINT.buzzer, (c, h, ro, _m, w, hh) => {
    c.fillStyle = '#f4f0e6';
    c.fillRect(w * 0.2, hh * 0.3, w * 0.6, hh * 0.4);
    ro.fillStyle = grey(150);
    ro.fillRect(w * 0.2, hh * 0.3, w * 0.6, hh * 0.4);
    c.fillStyle = '#b3141b';
    c.font = `900 ${hh * 0.32}px "Arial Black",Arial`;
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillText('27', w * 0.5, hh * 0.52);
    for (let i = 0; i < 10; i++) {
      const x = w * (0.1 + (i % 5) * 0.2), y = i < 5 ? hh * 0.13 : hh * 0.87;
      c.fillStyle = i === 2 || i === 7 ? '#ff5a3c' : '#5a1512';
      c.beginPath();
      c.arc(x, y, 3.2, 0, 6.3);
      c.fill();
      h.fillStyle = grey(190);
      h.beginPath();
      h.arc(x, y, 3.2, 0, 6.3);
      h.fill();
    }
  });
  B.grain(PRINT.buzzer, 3, 3, 6, 10);

  yield 'bakePrintAtlas';
  // ---- kopi cup band: the thick white kopitiam cup with a green floral transfer
  B.fill(PRINT.kopiband, '#f6f3ea', 0.18);
  yield 'bakePrintAtlas';
  B.region(PRINT.kopiband, (c, _h, _ro, _m, w, hh) => {
    c.strokeStyle = '#2f7d4f';
    c.lineWidth = 2;
    for (const y of [hh * 0.2, hh * 0.84]) {
      c.beginPath();
      c.moveTo(0, y);
      c.lineTo(w, y);
      c.stroke();
    }
    for (let x = 16; x < w; x += 64) {
      // a sprig: stem, five petals, two leaves
      c.fillStyle = '#2f7d4f';
      for (let p = 0; p < 5; p++) {
        const a = (p / 5) * 6.28;
        c.beginPath();
        c.ellipse(x + 14 + Math.cos(a) * 6, hh * 0.52 + Math.sin(a) * 6, 4.5, 2.4, a, 0, 6.3);
        c.fill();
      }
      c.fillStyle = '#d9b23a';
      c.beginPath();
      c.arc(x + 14, hh * 0.52, 2.2, 0, 6.3);
      c.fill();
      c.fillStyle = '#3f9a63';
      c.beginPath();
      c.ellipse(x + 36, hh * 0.44, 9, 3.4, -0.5, 0, 6.3);
      c.fill();
      c.beginPath();
      c.ellipse(x + 40, hh * 0.64, 8, 3, 0.5, 0, 6.3);
      c.fill();
    }
  });

  yield 'bakePrintAtlas';
  return B.textures(1.6);
}

// ------------------------------------------------------------------ table and stools
export function bakeFurnAtlas(): { map: THREE.CanvasTexture; normal: THREE.CanvasTexture; orm: THREE.CanvasTexture } {
  return runSteps(bakeFurnAtlasSteps());
}
/** bakeFurnAtlas as steps (a yield between the painted regions), for building over several frames. */
export function* bakeFurnAtlasSteps(): Generator<string, { map: THREE.CanvasTexture; normal: THREE.CanvasTexture; orm: THREE.CanvasTexture }, unknown> {
  const B = new Bake(FURN_SIZE);
  B.fill({ x: 0, y: 0, w: FURN_SIZE, h: FURN_SIZE }, '#ffffff', 0.5);
  const r = lcg(77);

  yield 'bakeFurnAtlas';
  // ---- table top (the instance colour is the laminate's colour; this is what years of use add):
  //      a duller, paler band where arms and trays rub, scratches, cup rings, stains
  B.fill(FURN.top, '#ffffff', 0.16);
  yield 'bakeFurnAtlas';
  B.region(FURN.top, (c, h, ro, _m, w, hh) => {
    const cx = w / 2, cy = hh / 2, R = w / 2;
    // worn band: paler (scuffed white into the colour) and rougher toward the edge where diners sit
    const wear = c.createRadialGradient(cx, cy, R * 0.35, cx, cy, R);
    wear.addColorStop(0, 'rgba(255,255,255,0)');
    wear.addColorStop(0.7, 'rgba(236,232,226,0.10)');
    wear.addColorStop(0.93, 'rgba(232,226,216,0.22)');
    wear.addColorStop(1, 'rgba(225,215,200,0.34)');
    c.fillStyle = wear;
    c.fillRect(0, 0, w, hh);
    const wr = ro.createRadialGradient(cx, cy, R * 0.3, cx, cy, R);
    wr.addColorStop(0, 'rgba(120,120,120,0)');
    wr.addColorStop(0.75, 'rgba(120,120,120,0.45)');
    wr.addColorStop(1, 'rgba(150,150,150,0.75)');
    ro.fillStyle = wr;
    ro.fillRect(0, 0, w, hh);
    // dull patches in front of the seats
    for (let s = 0; s < 6; s++) {
      const a = Math.PI / 6 + (s * Math.PI) / 3, px = cx + Math.cos(a) * R * 0.62, py = cy + Math.sin(a) * R * 0.62;
      const g1 = ro.createRadialGradient(px, py, 0, px, py, R * 0.42);
      g1.addColorStop(0, 'rgba(165,165,165,0.55)');
      g1.addColorStop(1, 'rgba(165,165,165,0)');
      ro.fillStyle = g1;
      ro.fillRect(0, 0, w, hh);
      const g2 = c.createRadialGradient(px, py, 0, px, py, R * 0.42);
      g2.addColorStop(0, 'rgba(240,236,228,0.13)');
      g2.addColorStop(1, 'rgba(240,236,228,0)');
      c.fillStyle = g2;
      c.fillRect(0, 0, w, hh);
    }
    // scratches: hundreds of hairlines (tray corners dragged across), a few deeper
    c.lineCap = 'round';
    for (let i = 0; i < 900; i++) {
      const a0 = r() * 6.28, d = Math.sqrt(r()) * R, x = cx + Math.cos(a0) * d, y = cy + Math.sin(a0) * d;
      const a = r() < 0.6 ? a0 + (r() - 0.5) * 0.9 : r() * 6.28;
      const L = 8 + r() * r() * 110, deep = r() < 0.06;
      ink([[c, `rgba(255,246,232,${deep ? 0.6 : 0.16 + r() * 0.26})`], [ro, grey(225, deep ? 0.95 : 0.7)], [h, grey(deep ? 60 : 100, deep ? 0.9 : 0.6)]], (g) => {
        g.lineWidth = deep ? 1.3 : 0.6;
        g.beginPath();
        g.moveTo(x, y);
        g.quadraticCurveTo(x + Math.cos(a) * L * 0.5 + (r() - 0.5) * 8, y + Math.sin(a) * L * 0.5 + (r() - 0.5) * 8, x + Math.cos(a) * L, y + Math.sin(a) * L);
        g.stroke();
      });
    }
    // dried cup rings: kopi brown, some just a ghost in the sheen
    for (let i = 0; i < 24; i++) {
      const a0 = r() * 6.28, d = (0.15 + r() * 0.75) * R, x = cx + Math.cos(a0) * d, y = cy + Math.sin(a0) * d;
      const rad = (w / 1000) * (30 + r() * 12), ghost = r() < 0.4;
      const from = r() * 6.28, sweep = 2.5 + r() * 3.8;
      ink([[c, ghost ? 'rgba(255,248,236,0.12)' : `rgba(70,40,16,${0.14 + r() * 0.16})`], [ro, grey(ghost ? 190 : 40, 0.8)]], (g) => {
        g.lineWidth = 1.5 + r() * 1.6;
        g.beginPath();
        g.arc(x, y, rad, from, from + sweep);
        g.stroke();
      });
    }
    // old stains and sticky patches (stronger since the owner's review beside the 2024 photographs:
    // the real tops are visibly stained, chilli and soy and kopi, under the gloss)
    for (let i = 0; i < 40; i++) {
      const a0 = r() * 6.28, d = Math.sqrt(r()) * R * 0.92, x = cx + Math.cos(a0) * d, y = cy + Math.sin(a0) * d;
      const rad = 3 + r() * r() * 26;
      const col = ['rgba(120,70,30,0.15)', 'rgba(160,45,18,0.12)', 'rgba(40,30,20,0.12)', 'rgba(95,60,25,0.17)'][Math.floor(r() * 4)];
      for (const g of [c, ro]) blob(g, x, y, rad, lcg(i * 13 + 5), 7, 0.4);
      c.fillStyle = col;
      c.fill();
      ro.fillStyle = grey(r() < 0.5 ? 40 : 190, 0.5);
      ro.fill();
    }
    // dried wipe marks: arcs where a damp cloth swept the top, a faint grey film with a sharper edge
    for (let i = 0; i < 7; i++) {
      const x = cx + (r() - 0.5) * R, y = cy + (r() - 0.5) * R, rad = R * (0.35 + r() * 0.4), from = r() * 6.28;
      ink([[c, `rgba(80,70,60,${0.025 + r() * 0.03})`], [ro, grey(150, 0.3)]], (g) => {
        g.lineWidth = 10 + r() * 16;
        g.beginPath();
        g.arc(x, y, rad, from, from + 0.8 + r() * 1.2);
        g.stroke();
      });
    }
    // chips in the laminate near the rim, showing the pale core
    for (let i = 0; i < 9; i++) {
      const a0 = r() * 6.28, x = cx + Math.cos(a0) * R * (0.955 + r() * 0.04), y = cy + Math.sin(a0) * R * (0.955 + r() * 0.04);
      ink([[c, 'rgba(226,214,190,0.9)'], [h, grey(70)], [ro, grey(220)]], (g) => {
        blob(g, x, y, 2 + r() * 4, r, 5, 0.5);
        g.fill();
      });
    }
  });
  B.grain(FURN.top, 3, 1.5, 0, 5);

  yield 'bakeFurnAtlas';
  // ---- edge band: rubbed pale along the top arris, scuffs
  B.fill(FURN.edge, '#ffffff', 0.3);
  yield 'bakeFurnAtlas';
  B.region(FURN.edge, (c, h, ro, _m, w, hh) => {
    c.fillStyle = 'rgba(235,228,214,0.28)';
    c.fillRect(0, 0, w, hh * 0.3);
    ro.fillStyle = grey(170, 0.6);
    ro.fillRect(0, 0, w, hh * 0.3);
    for (let i = 0; i < 160; i++) {
      const x = r() * w, y = r() * hh;
      ink([[c, `rgba(${r() < 0.5 ? 245 : 40},${r() < 0.5 ? 240 : 36},${r() < 0.5 ? 228 : 30},${0.12 + r() * 0.2})`], [ro, grey(200, 0.6)], [h, grey(100, 0.5)]], (g) => {
        g.lineWidth = 0.7 + r();
        g.beginPath();
        g.moveTo(x, y);
        g.lineTo(x + 4 + r() * 26, y + (r() - 0.5) * 5);
        g.stroke();
      });
    }
  });

  yield 'bakeFurnAtlas';
  // ---- underside of the top: raw dark board
  B.fill(FURN.under, '#3a3632', 0.85);
  B.grain(FURN.under, 8, 8, 12, 14, 2);

  yield 'bakeFurnAtlas';
  // ---- stool seat (planar, from above): glossy gelcoat, worn matt and pale at the rim, scratched
  B.fill(FURN.seat, '#ffffff', 0.2);
  yield 'bakeFurnAtlas';
  B.region(FURN.seat, (c, h, ro, _m, w, hh) => {
    const cx = w / 2, cy = hh / 2, R = w / 2;
    const wr = ro.createRadialGradient(cx, cy, R * 0.1, cx, cy, R);
    wr.addColorStop(0, 'rgba(150,150,150,0.5)');
    wr.addColorStop(0.55, 'rgba(120,120,120,0.25)');
    wr.addColorStop(0.86, 'rgba(180,180,180,0.7)');
    wr.addColorStop(1, 'rgba(200,200,200,0.85)');
    ro.fillStyle = wr;
    ro.fillRect(0, 0, w, hh);
    const we = c.createRadialGradient(cx, cy, R * 0.6, cx, cy, R);
    we.addColorStop(0, 'rgba(255,255,255,0)');
    we.addColorStop(0.86, 'rgba(250,246,232,0.22)');
    we.addColorStop(1, 'rgba(244,238,220,0.5)');
    c.fillStyle = we;
    c.fillRect(0, 0, w, hh);
    for (let i = 0; i < 420; i++) {
      const a0 = r() * 6.28, d = Math.sqrt(r()) * R, x = cx + Math.cos(a0) * d, y = cy + Math.sin(a0) * d, a = r() * 6.28, L = 5 + r() * 40;
      ink([[c, `rgba(255,252,240,${0.1 + r() * 0.2})`], [ro, grey(210, 0.5)], [h, grey(108, 0.5)]], (g) => {
        g.lineWidth = 0.6;
        g.beginPath();
        g.moveTo(x, y);
        g.lineTo(x + Math.cos(a) * L, y + Math.sin(a) * L);
        g.stroke();
      });
    }
    // chips through the gelcoat at the rim: grey fibreglass showing
    for (let i = 0; i < 14; i++) {
      const a0 = r() * 6.28, x = cx + Math.cos(a0) * R * (0.9 + r() * 0.09), y = cy + Math.sin(a0) * R * (0.9 + r() * 0.09);
      ink([[c, 'rgba(120,112,98,0.85)'], [h, grey(60)], [ro, grey(230)]], (g) => {
        blob(g, x, y, 2 + r() * 5, r, 5, 0.5);
        g.fill();
      });
    }
    // grime in the shallow dish
    const gm = c.createRadialGradient(cx, cy, 0, cx, cy, R * 0.5);
    gm.addColorStop(0, 'rgba(70,60,40,0.10)');
    gm.addColorStop(1, 'rgba(70,60,40,0)');
    c.fillStyle = gm;
    c.fillRect(0, 0, w, hh);
  });

  yield 'bakeFurnAtlas';
  // ---- black painted steel: satin, chipped to bare metal and rust low down (v = 0 is the floor)
  B.fill(FURN.paint, '#1c1c1e', 0.42, 128, 0.2);
  yield 'bakeFurnAtlas';
  B.region(FURN.paint, (c, h, ro, m, w, hh) => {
    for (let i = 0; i < 46; i++) {
      const x = r() * w, y = hh - r() * r() * r() * hh, rad = 0.8 + r() * 2.6, rust = r() < 0.5;
      for (const g of [c, h, ro, m]) blob(g, x, y, rad, lcg(i * 7 + 3), 5, 0.5);
      c.fillStyle = rust ? `rgb(${110 + r() * 40},${58 + r() * 20},30)` : '#8d9094';
      c.fill();
      h.fillStyle = grey(80);
      h.fill();
      ro.fillStyle = grey(rust ? 220 : 90);
      ro.fill();
      m.fillStyle = grey(rust ? 0 : 230);
      m.fill();
    }
    // shoe scuffs: pale dusty streaks near the floor
    for (let i = 0; i < 70; i++) {
      const x = r() * w, y = hh - r() * hh * 0.4;
      ink([[c, `rgba(150,140,125,${0.08 + r() * 0.14})`], [ro, grey(200, 0.5)]], (g) => {
        g.lineWidth = 1 + r() * 2;
        g.beginPath();
        g.moveTo(x, y);
        g.lineTo(x + (r() - 0.5) * 30, y + (r() - 0.5) * 8);
        g.stroke();
      });
    }
    const dust = c.createLinearGradient(0, hh, 0, hh * 0.6);
    dust.addColorStop(0, 'rgba(140,128,110,0.35)');
    dust.addColorStop(1, 'rgba(140,128,110,0)');
    c.fillStyle = dust;
    c.fillRect(0, 0, w, hh);
  });
  B.grain(FURN.paint, 4, 3, 5, 10);

  yield 'bakeFurnAtlas';
  // ---- concrete footing: trowelled grey haunch, darker and dirtier at the floor
  B.fill(FURN.concrete, '#7d7a73', 0.9);
  yield 'bakeFurnAtlas';
  B.region(FURN.concrete, (c, h, _ro, _m, w, hh) => {
    for (let i = 0; i < 500; i++) {
      const x = r() * w, y = r() * hh, rad = 0.6 + r() * 2.4, v = r();
      ink([[c, `rgba(${v < 0.5 ? 60 : 210},${v < 0.5 ? 58 : 205},${v < 0.5 ? 54 : 195},0.25)`], [h, grey(v < 0.5 ? 70 : 170, 0.7)]], (g) => {
        g.beginPath();
        g.arc(x, y, rad, 0, 6.3);
        g.fill();
      });
    }
    const dirt = c.createLinearGradient(0, hh, 0, hh * 0.4);
    dirt.addColorStop(0, 'rgba(50,40,30,0.5)');
    dirt.addColorStop(1, 'rgba(50,40,30,0)');
    c.fillStyle = dirt;
    c.fillRect(0, 0, w, hh);
    for (let i = 0; i < 12; i++) {
      const x = r() * w;
      ink([[c, 'rgba(40,34,28,0.12)'], [h, grey(110, 0.4)]], (g) => {
        g.lineWidth = 0.8;
        g.beginPath();
        g.moveTo(x, r() * hh);
        g.lineTo(x + (r() - 0.5) * 40, r() * hh);
        g.stroke();
      });
    }
  });
  B.grain(FURN.concrete, 6, 9, 22, 12);

  yield 'bakeFurnAtlas';
  return B.textures(2.0);
}

// ------------------------------------------------------------------ decals
/** One alpha atlas: soft contact shadow, a wet ring, crumbs, a spill. */
export function bakeDecals(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const g = c.getContext('2d')!;
  g.fillStyle = '#000';
  g.fillRect(0, 0, 256, 256);
  const r = lcg(5);
  // contact shadow
  let gr = g.createRadialGradient(64, 64, 0, 64, 64, 62);
  gr.addColorStop(0, 'rgba(255,255,255,0.95)');
  gr.addColorStop(0.62, 'rgba(255,255,255,0.8)');
  gr.addColorStop(0.8, 'rgba(255,255,255,0.32)');
  gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr;
  g.fillRect(0, 0, 128, 128);
  // wet ring: a ring of water with beads broken off it
  g.save();
  g.beginPath();
  g.rect(128, 0, 128, 128);
  g.clip();
  g.strokeStyle = 'rgba(255,255,255,0.9)';
  g.lineWidth = 7;
  g.beginPath();
  g.arc(192, 64, 44, 0.3, 5.6);
  g.stroke();
  g.lineWidth = 3;
  g.beginPath();
  g.arc(192, 64, 46, 5.7, 6.5);
  g.stroke();
  g.fillStyle = 'rgba(255,255,255,0.35)';
  g.beginPath();
  g.arc(192, 64, 42, 0, 6.3);
  g.fill();
  for (let i = 0; i < 22; i++) {
    const a = r() * 6.28, d = 40 + r() * 20;
    g.fillStyle = 'rgba(255,255,255,0.9)';
    g.beginPath();
    g.arc(192 + Math.cos(a) * d, 64 + Math.sin(a) * d, 1 + r() * 3, 0, 6.3);
    g.fill();
  }
  g.restore();
  // crumbs
  for (let i = 0; i < 60; i++) {
    g.fillStyle = `rgba(255,255,255,${0.5 + r() * 0.5})`;
    g.beginPath();
    g.ellipse(14 + r() * 100, 142 + r() * 100, 0.8 + r() * 2, 0.6 + r() * 1.2, r() * 3, 0, 6.3);
    g.fill();
  }
  // spill
  g.save();
  g.beginPath();
  g.rect(128, 128, 128, 128);
  g.clip();
  g.fillStyle = 'rgba(255,255,255,0.9)';
  blob(g, 192, 192, 34, r, 8, 0.35);
  g.fill();
  for (let i = 0; i < 9; i++) {
    const a = r() * 6.28, d = 36 + r() * 20;
    g.beginPath();
    g.arc(192 + Math.cos(a) * d, 192 + Math.sin(a) * d, 1.5 + r() * 4, 0, 6.3);
    g.fill();
  }
  g.restore();
  const t = new THREE.CanvasTexture(c);
  t.anisotropy = 4;
  return t;
}

/** Floor tiles as in the Maxwell photographs: 30 cm glazed ochre tiles, dark grout, a 4 x 4 repeat. */
export function bakeFloorTiles(): { map: THREE.CanvasTexture; normal: THREE.CanvasTexture; orm: THREE.CanvasTexture } {
  const B = new Bake(512);
  const r = lcg(31);
  const full = { x: 0, y: 0, w: 512, h: 512 };
  B.fill(full, '#4d463c', 0.9, 60);
  B.region(full, (c, h, ro, _m, w) => {
    const n = 4, s = w / n, gp = 2.5;
    for (let j = 0; j < n; j++)
      for (let i = 0; i < n; i++) {
        const v = r();
        const col = `rgb(${150 + v * 16},${124 + v * 14},${78 + v * 14})`;
        const x = i * s + gp, y = j * s + gp, ww = s - gp * 2;
        c.fillStyle = col;
        c.fillRect(x, y, ww, ww);
        // mottled glaze
        for (let k = 0; k < 26; k++) {
          c.fillStyle = `rgba(${r() < 0.5 ? 110 : 190},${r() < 0.5 ? 86 : 160},${r() < 0.5 ? 50 : 110},0.035)`;
          blob(c, x + r() * ww, y + r() * ww, 6 + r() * 22, r, 6, 0.4);
          c.fill();
        }
        h.fillStyle = grey(150);
        h.fillRect(x, y, ww, ww);
        h.fillStyle = grey(120);
        h.fillRect(x, y, ww, 1.5);
        h.fillRect(x, y, 1.5, ww);
        ro.fillStyle = grey(70 + r() * 50);
        ro.fillRect(x, y, ww, ww);
        // foot traffic dulls the middle of each tile
        const g2 = ro.createRadialGradient(x + ww / 2, y + ww / 2, 5, x + ww / 2, y + ww / 2, ww * 0.6);
        g2.addColorStop(0, 'rgba(150,150,150,0.5)');
        g2.addColorStop(1, 'rgba(150,150,150,0)');
        ro.fillStyle = g2;
        ro.fillRect(x, y, ww, ww);
      }
    for (let i = 0; i < 160; i++) {
      c.fillStyle = `rgba(40,30,20,${0.05 + r() * 0.1})`;
      blob(c, r() * w, r() * w, 2 + r() * 9, r, 6, 0.4);
      c.fill();
    }
  });
  B.grain(full, 2, 5, 3, 8);
  const t = B.textures(1.6);
  for (const x of [t.map, t.normal, t.orm]) x.wrapS = x.wrapT = THREE.RepeatWrapping;
  return t;
}

/** Condensation on a cold glass: colour (pale, nearly white) and alpha (film + beads + runs). */
export function bakeCondensation(): { alpha: THREE.CanvasTexture; normal: THREE.CanvasTexture } {
  const S = 256;
  const a = document.createElement('canvas');
  a.width = a.height = S;
  const g = a.getContext('2d')!;
  const hc = document.createElement('canvas');
  hc.width = hc.height = S;
  const h = hc.getContext('2d', { willReadFrequently: true })!;
  h.fillStyle = grey(128);
  h.fillRect(0, 0, S, S);
  // v runs base (canvas bottom) to rim (top): clear glass above the liquid line, fogged below
  g.fillStyle = grey(20);
  g.fillRect(0, 0, S, S);
  g.fillStyle = grey(38);
  g.fillRect(0, S * 0.22, S, S * 0.78);
  const r = lcg(909);
  for (let i = 0; i < 1300; i++) {
    const x = r() * S, y = S * 0.2 + r() * S * 0.8, rad = 0.4 + r() * r() * 2.4;
    g.fillStyle = grey(90 + r() * 90);
    g.beginPath();
    g.arc(x, y, rad, 0, 6.3);
    g.fill();
    h.fillStyle = grey(200);
    h.beginPath();
    h.arc(x, y, rad, 0, 6.3);
    h.fill();
  }
  // runs: beads that grew heavy and slid, leaving a clear track
  for (let i = 0; i < 14; i++) {
    const x = r() * S, y0 = S * (0.3 + r() * 0.3), L = 30 + r() * 90;
    g.strokeStyle = grey(30);
    g.lineWidth = 2.2;
    g.beginPath();
    g.moveTo(x, y0);
    g.bezierCurveTo(x + 2, y0 + L * 0.3, x - 2, y0 + L * 0.7, x + (r() - 0.5) * 4, y0 + L);
    g.stroke();
    g.fillStyle = grey(235);
    g.beginPath();
    g.ellipse(x, y0 + L, 2.6, 3.6, 0, 0, 6.3);
    g.fill();
    h.fillStyle = grey(230);
    h.beginPath();
    h.ellipse(x, y0 + L, 2.6, 3.6, 0, 0, 6.3);
    h.fill();
  }
  const hd = h.getImageData(0, 0, S, S).data;
  const nc = document.createElement('canvas');
  nc.width = nc.height = S;
  const ng = nc.getContext('2d')!;
  const nid = ng.createImageData(S, S);
  const H = (x: number, y: number) => hd[(((y + S) % S) * S + ((x + S) % S)) * 4];
  for (let y = 0; y < S; y++)
    for (let x = 0; x < S; x++) {
      const dx = (H(x + 1, y) - H(x - 1, y)) * 2.5, dy = (H(x, y + 1) - H(x, y - 1)) * 2.5;
      const l = Math.hypot(dx, dy, 255), i = (y * S + x) * 4;
      nid.data[i] = 127.5 - (dx / l) * 127.5;
      nid.data[i + 1] = 127.5 + (dy / l) * 127.5;
      nid.data[i + 2] = 127.5 + (255 / l) * 127.5;
      nid.data[i + 3] = 255;
    }
  ng.putImageData(nid, 0, 0);
  const alpha = new THREE.CanvasTexture(a);
  const normal = new THREE.CanvasTexture(nc);
  alpha.wrapS = normal.wrapS = THREE.RepeatWrapping;
  alpha.anisotropy = normal.anisotropy = 4;
  return { alpha, normal };
}

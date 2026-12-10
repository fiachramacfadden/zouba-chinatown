// The game's CJK text on canvas textures. Every Chinese character the game draws goes through here, so it is set
// in a real CJK typeface and never in a system fallback or a hand-drawn imitation:
//   - 'sans': Noto Sans SC Black (public/fonts/signs/hei.woff2), 'serif': Noto Serif SC Black (song.woff2), both
//     OFL, subset by tools/signs/subset.py to every Han character in src/ and public/data/.
//   - A glyph's shape is never jittered, roughened or distorted: wear, fading and grime go over the top as a
//     separate layer (cjkWear).
//   - Sizes: a stroke must stay at least about 1.5 texels at the size the text is drawn (cjkMinPx), so the strokes
//     hold through mipmapping at the distance the sign is seen from.
// The faces load before the world is built (singaporeWorld awaits cjkFontsReady()); a texture painted earlier can
// repaint itself with onCjkFonts(paint).
import { FACES, loadShopSignFonts, shopSignFontsReady } from './fonts';

export type CjkStyle = 'sans' | 'serif';
const FACE: Record<CjkStyle, 'hei' | 'song'> = { sans: 'hei', serif: 'song' };
// the bundled face first; the named fallbacks only matter if the woff2 failed to load (a broken network)
const FALLBACK: Record<CjkStyle, string> = {
  sans: '"Noto Sans SC", "Noto Sans CJK SC", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif',
  serif: '"Noto Serif SC", "Noto Serif CJK SC", "Songti SC", "STSong", "SimSun", serif',
};

/** CSS font for CJK text (with Latin in the same face): px is the em size on the canvas */
export function cjkFont(px: number, style: CjkStyle = 'sans'): string {
  const f = FACES[FACE[style]];
  return `${f.weight} ${Math.round(px)}px "${f.family}", ${FALLBACK[style]}`;
}
/** the CSS family list alone (for code that builds its own font string) */
export const CJK_SANS = `"${FACES.hei.family}", ${FALLBACK.sans}`;
export const CJK_SERIF = `"${FACES.song.family}", ${FALLBACK.serif}`;

/** smallest em size (px) at which a Black weight's thinnest stroke is about 1.5 texels */
export const cjkMinPx = 18;

let ready: Promise<boolean> | null = null;
/** resolves once the CJK faces are in (true) or have failed (false) */
export function cjkFontsReady(): Promise<boolean> {
  ready ??= loadShopSignFonts();
  return ready;
}
export const cjkFontsLoaded = (): boolean => shopSignFontsReady();

const waiting: (() => void)[] = [];
/** run paint now, and again once the faces have loaded if they were not in yet */
export function onCjkFonts(paint: () => void) {
  paint();
  if (cjkFontsLoaded()) return;
  waiting.push(paint);
  if (waiting.length === 1)
    cjkFontsReady().then(() => {
      for (const p of waiting.splice(0)) p();
    });
}

/**
 * Fit text to a box: one line across (vertical = false) or one column down, centred, the largest em size that fits.
 * Returns the em size used. No glyph is stretched or squashed: a long text is set smaller, never condensed.
 */
export function drawCjkFit(g: CanvasRenderingContext2D, text: string, x: number, y: number, w: number, h: number, o: { style?: CjkStyle; vertical?: boolean; maxPx?: number; fill?: string; stroke?: string; strokeW?: number; gap?: number } = {}): number {
  const chars = [...text];
  const style = o.style ?? 'sans';
  g.save();
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  let px: number;
  if (o.vertical) {
    const gap = o.gap ?? 0.08;
    px = Math.min(o.maxPx ?? 1e9, w * 0.92, h / (chars.length * (1 + gap)));
    g.font = cjkFont(px, style);
    const step = px * (1 + gap), y0 = y + h / 2 - (step * chars.length) / 2 + step / 2;
    chars.forEach((c, k) => {
      if (o.stroke) {
        g.strokeStyle = o.stroke;
        g.lineWidth = o.strokeW ?? px * 0.08;
        g.lineJoin = 'round';
        g.strokeText(c, x + w / 2, y0 + k * step);
      }
      g.fillStyle = o.fill ?? '#000';
      g.fillText(c, x + w / 2, y0 + k * step);
    });
  } else {
    px = Math.min(o.maxPx ?? 1e9, h * 0.86);
    g.font = cjkFont(px, style);
    const tw = g.measureText(text).width;
    if (tw > w * 0.94) {
      px *= (w * 0.94) / tw;
      g.font = cjkFont(px, style);
    }
    if (o.stroke) {
      g.strokeStyle = o.stroke;
      g.lineWidth = o.strokeW ?? px * 0.08;
      g.lineJoin = 'round';
      g.strokeText(text, x + w / 2, y + h / 2);
    }
    g.fillStyle = o.fill ?? '#000';
    g.fillText(text, x + w / 2, y + h / 2);
  }
  g.restore();
  return px;
}

/** fading and grime laid over finished lettering (the glyphs themselves stay true) */
export function cjkWear(g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, amount = 0.5, seed = 1) {
  const r = (k: number) => {
    const v = Math.sin((seed * 131.7 + k) * 12.9898) * 43758.5453;
    return v - Math.floor(v);
  };
  g.save();
  // even sun fade (a wash), then a few soft grime blotches: no streak runs across a stroke's edge
  g.fillStyle = `rgba(255,250,240,${0.06 * amount})`;
  g.fillRect(x, y, w, h);
  for (let i = 0; i < 6; i++) {
    const cx = x + r(i) * w, cy = y + r(i + 9) * h, rr = (0.15 + 0.25 * r(i + 17)) * Math.max(w, h);
    const gr = g.createRadialGradient(cx, cy, 0, cx, cy, rr);
    gr.addColorStop(0, `rgba(40,30,20,${0.08 * amount})`);
    gr.addColorStop(1, 'rgba(40,30,20,0)');
    g.fillStyle = gr;
    g.fillRect(x, y, w, h);
  }
  g.restore();
}

/**
 * The guard behind the rule: any canvas text with a Han character whose font does not start with a bundled CJK face
 * (a menu line set in Georgia or Avenir, say) is drawn in the bundled sans at the same weight and size instead of
 * falling through to whatever face the system has. Installed once, when this module loads.
 */
const HAN = /[㐀-鿿]/;
const BUNDLED = /^\s*["']?ZBSign /;
/** the bundled faces with Latin letters only (fontTable.json) */
const LATIN_FIRST = /^\s*["']?ZBSign (cond|grot|didot|serif|roman|slab|script2?|deco)["']?\s*(,|$)/;
function guardText(proto: { fillText: (...a: never[]) => void; strokeText: (...a: never[]) => void } | undefined) {
  if (!proto || (proto as { __zbCjk?: boolean }).__zbCjk) return;
  (proto as { __zbCjk?: boolean }).__zbCjk = true;
  for (const name of ['fillText', 'strokeText'] as const) {
    const orig = proto[name] as unknown as (this: CanvasRenderingContext2D, t: string, x: number, y: number, w?: number) => void;
    (proto as unknown as Record<string, unknown>)[name] = function (this: CanvasRenderingContext2D, t: string, x: number, y: number, w?: number) {
      const f = this.font;
      const m = typeof t === 'string' && HAN.test(t) ? f.match(/^(.*?\d+(?:\.\d+)?px)\s*(.*)$/) : null;
      if (!m || (BUNDLED.test(m[2]) && !LATIN_FIRST.test(m[2])) || /ZBSign (hei|song)/.test(m[2])) return w === undefined ? orig.call(this, t, x, y) : orig.call(this, t, x, y, w);
      // a bundled Latin face first keeps its Latin letters; the Han ones fall through to the CJK sans after it
      this.font = LATIN_FIRST.test(m[2]) ? `${m[1]} ${m[2].split(',')[0]}, ${CJK_SANS}` : `${m[1]} ${/serif/i.test(m[2]) && !/sans/i.test(m[2]) ? CJK_SERIF : CJK_SANS}`;
      try {
        return w === undefined ? orig.call(this, t, x, y) : orig.call(this, t, x, y, w);
      } finally {
        this.font = f;
      }
    };
  }
}
if (typeof CanvasRenderingContext2D !== 'undefined') guardText(CanvasRenderingContext2D.prototype as never);
if (typeof OffscreenCanvasRenderingContext2D !== 'undefined') guardText(OffscreenCanvasRenderingContext2D.prototype as never);

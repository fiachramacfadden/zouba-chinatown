import table from './fontTable.json';

// The shop-sign typefaces (public/fonts/signs, subset by tools/signs/subset.py to the glyphs the
// game's sign texts use). A canvas asked for a family that has not loaded draws another face
// without saying so, so nothing here is drawn until every face has loaded AND measures to the
// advance widths in its own table (the guard the street-name signs use, ltaSignFaces.ts).

export type FaceId = keyof typeof table.faces;
interface Face { family: string; file: string; weight: number; kind: string; cover: string; probe: Record<string, number>; bytes: number }
export const FACES = table.faces as Record<FaceId, Face>;
export const SIGN_FONT_DIR = '/fonts/signs/';

const covers = new Map<FaceId, Set<string>>();
/** true when the face has a glyph for every character of the text */
export function faceCovers(id: FaceId, text: string): boolean {
  let s = covers.get(id);
  if (!s) covers.set(id, (s = new Set(FACES[id].cover)));
  for (const ch of text) {
    const c = ch.codePointAt(0)!;
    if (c >= 0x20 && c <= 0x7e) continue;
    if (!s.has(ch)) return false;
  }
  return true;
}
/** the first face of the list that can set the whole text (one face per line: no mixed fallbacks) */
export function faceFor(text: string, prefs: FaceId[]): FaceId {
  for (const p of prefs) if (faceCovers(p, text)) return p;
  return /[㐀-鿿]/.test(text) ? 'kai' : /[가-힯]/.test(text) ? 'kr' : 'grot';
}
export const fontCss = (id: FaceId, px: number) => `${FACES[id].weight} ${px}px "${FACES[id].family}"`;

let ok = false;
let loading: Promise<boolean> | null = null;
let probeCtx: CanvasRenderingContext2D | null = null;

function measuresTrue(id: FaceId): boolean {
  const f = FACES[id];
  if (!document.fonts.check(`${f.weight} 64px "${f.family}"`)) { console.warn('[signs] not loaded: ' + id); return false; }
  probeCtx ??= document.createElement('canvas').getContext('2d')!;
  probeCtx.font = `${f.weight} 1000px "${f.family}", monospace`;
  const bad = Object.entries(f.probe).filter(([ch, adv]) => Math.abs(probeCtx!.measureText(ch).width - adv) >= 8);
  if (bad.length) console.warn(`[signs] ${id} does not measure true:`, bad.map(([ch, adv]) => `${ch} ${probeCtx!.measureText(ch).width.toFixed(0)}/${adv}`).join(' '));
  return !bad.length;
}
export function shopSignFontsReady(): boolean {
  if (ok) return true;
  if (typeof document === 'undefined' || !document.fonts) return false;
  try {
    ok = (Object.keys(FACES) as FaceId[]).every(measuresTrue);
  } catch {
    ok = false;
  }
  return ok;
}
/** Loads every face; resolves true only when all of them are in and measure true. */
export function loadShopSignFonts(): Promise<boolean> {
  if (loading) return loading;
  if (typeof FontFace === 'undefined' || typeof document === 'undefined') return Promise.resolve(false);
  loading = Promise.all(
    (Object.keys(FACES) as FaceId[]).map((id) => {
      const f = FACES[id];
      return new FontFace(f.family, `url(${SIGN_FONT_DIR}${f.file}) format("woff2")`, { weight: String(f.weight), style: 'normal' }).load().then((ff) => {
        document.fonts.add(ff);
        return true;
      });
    })
  )
    .then(() => shopSignFontsReady())
    .catch((e) => {
      console.warn('[signs] typefaces failed to load', e);
      return false;
    });
  return loading;
}

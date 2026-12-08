// Photographs of every hawker dish (generated, see public/data/open/SOURCES.md), packed into one
// 8 x 8 atlas. Menu boards, stall signs and the food on the tables draw from it. The low tier loads
// the 1024 px atlas, the others the 2048 px one. The atlas starts loading when this module loads;
// canvases painted before it arrives are repainted once it has (hawkerArt.photoCanvasTex).
import type { DishKind } from '../hawkerArt';

/** Cell order of public/textures/props/dishes_*.jpg (row-major, 8 columns). */
export const DISH_PHOTO_ORDER = [
  'chicken_rice', 'roast_meat_rice', 'char_kway_teow', 'fishball_mee', 'wanton_mee', 'porridge', 'popiah', 'oyster_cake',
  'carrot_cake_white', 'carrot_cake_black', 'rojak', 'laksa', 'prawn_mee', 'bak_chor_mee', 'fish_soup', 'economic_rice',
  'braised_duck', 'yong_tau_foo', 'hokkien_mee', 'chwee_kueh', 'fried_rice', 'chee_cheong_fun', 'curry_noodle', 'ban_mian',
  'kway_chap', 'orh_luak', 'nasi_lemak', 'mee_rebus', 'mee_soto', 'nasi_padang', 'satay', 'mee_goreng',
  'mee_siam', 'ayam_penyet', 'roti_john', 'prata', 'thosai', 'biryani', 'murtabak', 'indian_rojak',
  'sup_kambing', 'chapati', 'teh_tarik', 'kopi', 'sugarcane', 'coconut', 'cans', 'bandung',
  'lime_juice', 'barley', 'ice_kachang', 'chendol', 'tau_suan', 'tau_huay', 'chicken_chop', 'fish_chips',
  'spaghetti', 'kaya_toast', 'fritters', 'tray_curry_chicken', 'tray_tofu', 'tray_veg', 'tray_sweet_sour', 'tray_fried_fish',
] as const;
export type PhotoKind = DishKind | 'tray_curry_chicken' | 'tray_tofu' | 'tray_veg' | 'tray_sweet_sour' | 'tray_fried_fish';
export const DISH_COLS = 8;
const INDEX = new Map<string, number>(DISH_PHOTO_ORDER.map((k, i) => [k, i]));
/** Dishes with no photo of their own borrow a close one. */
const ALIAS: Partial<Record<string, string>> = { oyster_cake: 'oyster_cake' };

export function dishCell(kind: string): number {
  return INDEX.get(ALIAS[kind] ?? kind) ?? 0;
}

function lowTier(): boolean {
  try {
    const q = new URLSearchParams(location.search);
    const t = q.get('tier') ?? q.get('gfx');
    if (t) return t === 'low';
    const auto = localStorage.getItem('zb.gfx.auto') ?? '';
    if (auto.startsWith('low')) return true;
    const mem = (navigator as any).deviceMemory;
    return typeof mem === 'number' && mem <= 4;
  } catch {
    return false;
  }
}

let img: HTMLImageElement | null = null;
let ready = false;
const waiters: (() => void)[] = [];
export const DISH_ATLAS_URL = typeof location !== 'undefined' && lowTier() ? '/textures/props/dishes_1024.jpg' : '/textures/props/dishes_2048.jpg';
if (typeof Image !== 'undefined') {
  img = new Image();
  img.decoding = 'async';
  img.onload = () => {
    ready = true;
    for (const w of waiters.splice(0)) {
      try {
        w();
      } catch (e) {
        console.warn('dish photo repaint failed', e);
      }
    }
  };
  img.src = DISH_ATLAS_URL;
}

export function dishPhotosReady(): boolean {
  return ready;
}
export function onDishPhotos(cb: () => void) {
  if (ready) cb();
  else waiters.push(cb);
}
export function dishAtlasImage(): HTMLImageElement | null {
  return ready ? img : null;
}

/**
 * Draw the photo of `kind` into a w x h box, cropped to cover it (zoom > 1 crops tighter on the
 * plate). Returns false when the photos have not loaded.
 */
export function drawDishPhoto(g: CanvasRenderingContext2D, kind: string, x: number, y: number, w: number, h: number, zoom = 1): boolean {
  if (!ready || !img) return false;
  const cell = img.naturalWidth / DISH_COLS;
  const i = dishCell(kind);
  const sx = (i % DISH_COLS) * cell, sy = Math.floor(i / DISH_COLS) * cell;
  // cover: the largest centred square-ish window with the box's aspect
  const aspect = w / h;
  let sw = cell / zoom, sh = cell / zoom;
  if (aspect > 1) sh = sw / aspect;
  else sw = sh * aspect;
  g.drawImage(img, sx + (cell - sw) / 2, sy + (cell - sh) / 2, sw, sh, x, y, w, h);
  return true;
}

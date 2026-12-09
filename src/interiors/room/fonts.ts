// The typefaces of room print (menu boards, posters, notices). Chinese: Noto Sans SC at two weights
// and Noto Serif SC, subset to the characters the rooms use (tools/interiors/subsetFonts.py, files in
// public/fonts/rooms). Latin: three of the shop-sign faces (public/fonts/signs: Libre Franklin, Archivo
// Narrow, Libre Baskerville). All under the SIL Open Font Licence.
// A canvas asked for a family that has not loaded draws another face without saying so. So, as for the
// street-name and shop signs, nothing is taken as loaded until every face is in AND measures to the
// advance widths in its table. Rooms wait for roomFontsReady() before they paint; if loading fails
// they paint with the device's own faces (the stack after each family) rather than not at all.
import table from './fontTable.json';

export type RoomFace = keyof typeof table.faces;
interface Face { family: string; file: string; weight: number; cover: string; probe: Record<string, number> }
const FACES = table.faces as Record<RoomFace, Face>;
const DIR = '/fonts/rooms/';
const CN_FALLBACK = '"PingFang SC","Hiragino Sans GB","Noto Sans CJK SC","Noto Sans SC","Microsoft YaHei",sans-serif';
const FALLBACK: Record<RoomFace, string> = { hei: CN_FALLBACK, heiBold: CN_FALLBACK, song: '"Songti SC","Noto Serif CJK SC","SimSun",serif', grot: '"Helvetica Neue",Arial,sans-serif', cond: '"Arial Narrow",Arial,sans-serif', serif: 'Georgia,serif' };

/** A canvas font string for a face at a size, e.g. c.font = face('hei', 24). */
export const face = (id: RoomFace, px: number) => `${FACES[id].weight} ${px}px "${FACES[id].family}",${FALLBACK[id]}`;
/** a function of the size, for fitText() */
export const faceFn = (id: RoomFace) => (px: number) => face(id, px);

let state: 'idle' | 'loading' | 'ok' | 'failed' = 'idle';
let loading: Promise<boolean> | null = null;
let probe: CanvasRenderingContext2D | null = null;

function measuresTrue(id: RoomFace): boolean {
  const f = FACES[id];
  if (!document.fonts.check(`${f.weight} 64px "${f.family}"`)) return false;
  probe ??= document.createElement('canvas').getContext('2d')!;
  probe.font = `${f.weight} 1000px "${f.family}", monospace`;
  return Object.entries(f.probe).every(([ch, adv]) => Math.abs(probe!.measureText(ch).width - adv) < 8);
}
/** Loads every face; resolves true only when all are in and measure true. Safe to call many times. */
export function loadRoomFonts(): Promise<boolean> {
  if (loading) return loading;
  if (typeof FontFace === 'undefined' || typeof document === 'undefined') {
    state = 'failed';
    return (loading = Promise.resolve(false));
  }
  state = 'loading';
  loading = Promise.all(
    (Object.keys(FACES) as RoomFace[]).map((id) => {
      const f = FACES[id];
      return new FontFace(f.family, `url(${DIR}${f.file}) format("woff2")`, { weight: String(f.weight), style: 'normal' }).load().then((ff) => document.fonts.add(ff));
    })
  )
    .then(() => {
      const bad = (Object.keys(FACES) as RoomFace[]).filter((id) => !measuresTrue(id));
      if (bad.length) console.warn('[rooms] typefaces do not measure true: ' + bad.join(', '));
      state = bad.length ? 'failed' : 'ok';
      return state === 'ok';
    })
    .catch((e) => {
      console.warn('[rooms] typefaces failed to load', e);
      state = 'failed';
      return false;
    });
  return loading;
}
/** True once the faces are usable, or once it is known they never will be (the fallbacks are then used). */
export function roomFontsReady(): boolean {
  if (state === 'idle') void loadRoomFonts();
  return state === 'ok' || state === 'failed';
}

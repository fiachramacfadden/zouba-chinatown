// Tiny typed event bus shared by the gameplay layer (progression, engine) and the HUD.
// Gameplay emits; HUD components subscribe. Keep payloads plain data.

export type GameEvent =
  | { type: 'banner'; text: string; sub?: string; tone: 'success' | 'fail' | 'info' } // big centre word, e.g. SUCCESS / 加油
  | { type: 'notify'; title: string; body: string; hanzi?: string } // top rectangle notification
  | { type: 'objective'; text: string; highlight?: string } // bottom-centre mission line, highlight shown in pink
  | { type: 'stats'; face: number; qi: number; ear: number } // 0..1 bars: 面子 face, 气 energy, 耳 listening
  | { type: 'proficiency'; level: number; title: string; xp: number; xpToNext: number }
  | { type: 'wanted'; stars: number } // 0..5 police stars
  | { type: 'taunt'; speaker: string; text: string; english: string }; // NPC speech bubble line

type Listener = (e: GameEvent) => void;
const listeners = new Set<Listener>();
const last = new Map<GameEvent['type'], GameEvent>();

export const gameEvents = {
  emit(e: GameEvent) {
    last.set(e.type, e);
    listeners.forEach((l) => l(e));
  },
  on(l: Listener) {
    listeners.add(l);
    return () => listeners.delete(l);
  },
  /** Latest event of a type, so late-mounting HUD pieces can initialise. */
  latest<T extends GameEvent['type']>(type: T) {
    return last.get(type) as Extract<GameEvent, { type: T }> | undefined;
  },
};

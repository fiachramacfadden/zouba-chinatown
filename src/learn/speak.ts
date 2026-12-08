// Optional "try saying it": record, grade, and teach from the result. Uses the server grader when it
// is up. When it is not (out of credit, rate-limited, offline, any error) the attempt is accepted
// kindly with a small "voice check offline" note and still counts: a mission never waits on it.
// gradeOffline (pitch contours on this device) stays for tests and the dev hook.
import { evaluateSpokenMandarin, type SpeechEvalResult } from '../services/geminiClient';
import { contourTones } from '../../server/pinyinTones';
import { hanOf, surfaceTones, syllables, TONE_NAME, TONE_SHAPE } from './pinyin';

export interface SpeakResult extends SpeechEvalResult {
  /** graded on this device by pitch only (grader unavailable) */
  offline?: boolean;
  /** one teaching line: which syllable, what to do */
  tip: string;
  /** a small note to show beside the result (e.g. "Voice check offline") */
  note?: string;
}

/** The note shown when the grader is unavailable and an attempt is accepted as said. */
export const VOICE_CHECK_OFFLINE = 'Voice check offline';

/** An attempt accepted without grading (the grader is unavailable): counts as said, no score shown. */
export function acceptedOffline(pitch?: SpeechEvalResult['pitch']): SpeakResult {
  return { passed: true, heard: '', toneScore: PASS, feedback: '', offline: true, pitch, tip: '', note: VOICE_CHECK_OFFLINE };
}

const PASS = 70;
const SHAPE_SAID: Record<string, string> = { fall: 'fell', 'soft-fall': 'fell a little', rise: 'rose', dip: 'dipped', level: 'stayed level', unclear: 'was unclear' };

export function tipFor(hz: string, py: string, syl: SpeechEvalResult['syllables'], shapes?: (string | null)[]): string {
  const sy = syllables(py);
  const chars = hanOf(hz);
  const tones = surfaceTones(hz, py);
  const i = syl?.findIndex((s) => s.issue === 'tone') ?? -1;
  if (i >= 0) {
    const t = tones[i] ?? sy[i]?.tone ?? 5;
    const shape = shapes?.[i];
    return `${chars[i] ?? ''} ${sy[i]?.text ?? ''}: the ${TONE_NAME[t]} ${TONE_SHAPE[t]}${shape ? `; yours ${SHAPE_SAID[shape] ?? shape}` : ''}.`;
  }
  const j = syl?.findIndex((s) => s.issue === 'sound' || s.issue === 'near') ?? -1;
  if (j >= 0 && syl) return `${chars[j] ?? ''}: heard ${syl[j].heard ?? '?'}, not ${sy[j]?.text ?? syl[j].target}. Listen again and copy the start of the syllable.`;
  if (syl?.some((s) => s.issue === 'missing')) return 'Say every syllable: one beat per character.';
  return '';
}

/** Grade a recording of `hz` / `py`. Never throws. */
export async function gradeSpeech(blob: Blob, hz: string, py: string, en: string): Promise<SpeakResult> {
  try {
    const r = await evaluateSpokenMandarin({ audioBlob: blob, targetHanzi: hz, targetPinyin: py, targetEnglish: en, context: 'Chinatown, Singapore' });
    const score = Math.max(0, Math.min(100, Math.round(Number(r.toneScore ?? 0))));
    return { ...r, toneScore: score, passed: score >= PASS, tip: score >= PASS ? '' : tipFor(hz, py, r.syllables) || r.feedback || 'Listen once more, then try again.' };
  } catch {
    return acceptedOffline();
  }
}

/** Pitch-only grade (exported for tests and the dev hook). */
export function gradeOffline(pitch: { f0: number[]; rms: number[]; speakerF0?: number } | undefined, hz: string, py: string): SpeakResult {
  const chars = hanOf(hz);
  const sy = syllables(py);
  const want = surfaceTones(hz, py);
  const n = chars.length;
  const contours = n <= 6 ? contourTones(pitch, n) : null;
  if (!contours) {
    return {
      passed: false, heard: '', toneScore: 0, feedback: '', offline: true, pitch,
      tip: n > 6 ? 'Long phrase: listen and repeat it; the offline check only covers short words.' : "Couldn't hear the tones clearly. Hold the key, speak a little louder, one beat per character.",
    };
  }
  let known = 0;
  let ok = 0;
  const verdicts = chars.map((c, i) => {
    const ct = contours[i];
    const t = want[i] ?? 5;
    const sure = ct.tones.length > 0 && t !== 5;
    if (!sure) return { hanzi: c, target: sy[i]?.text ?? '', heard: null, issue: 'ok' as const };
    known++;
    // a 3rd tone said on its own dips; mid-phrase it is often just low (heard as level / soft fall)
    const good = ct.tones.includes(t) || (t === 3 && (ct.shape === 'level' || ct.shape === 'soft-fall')) || (t === 2 && ct.shape === 'dip');
    if (good) ok++;
    return { hanzi: c, target: sy[i]?.text ?? '', heard: null, issue: good ? ('ok' as const) : ('tone' as const) };
  });
  const score = known ? Math.round((ok / known) * 100) : 0;
  const passed = known > 0 && score >= PASS;
  const tip = passed ? '' : known === 0 ? "Couldn't make out the tones. Try again a little louder." : tipFor(hz, py, verdicts, contours.map((c) => c.shape));
  return { passed, heard: '', toneScore: score, feedback: tip, syllables: verdicts, pitch, offline: true, tip };
}

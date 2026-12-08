// 黄老师 Huáng lǎoshī, "Mdm Ng": the player's Mandarin teacher.
// Her surname is 黄; on her IC it is spelled Ng, the Teochew and Hokkien reading of the same
// character, which is how many Singaporean Chinese surnames are written (Tan 陈, Lim 林, Ng 黄).
// She taught 华文 (Chinese) at a neighbourhood primary school for thirty years, has her kopi-o
// kosong at Maxwell most mornings, and tutors on the side. Warm, unhurried, a dry sense of humour;
// she explains in English and models in Mandarin. She never nags: she texts at natural moments
// (before something you are about to try, after something went wrong) and is otherwise on your
// phone whenever you want her.
import { localXZToGps, maxwellLocalToWorldXZ } from '../game/chinatownGps';

export const TEACHER = {
  /** the in-world spot (src/game/chinatownGps.ts) */
  spot: 'npc-teacher-ng',
  cn: '黄老师',
  py: 'huáng lǎo shī',
  name: 'Mdm Ng',
  full: 'Mdm Ng · 黄老师',
  bio: 'Retired after thirty years teaching 华文 at a neighbourhood primary school. Kopi-o kosong at Maxwell most mornings. Tutors anyone who asks nicely.',
};

/** Where she sits: a Maxwell hawker table near the kopi stall (Maxwell local frame). */
export const TEACHER_LOCAL = { lx: -3.2, lz: 12.4 };
export const teacherXZ = () => maxwellLocalToWorldXZ(TEACHER_LOCAL.lx, TEACHER_LOCAL.lz);
export const teacherGps = () => {
  const p = teacherXZ();
  return localXZToGps(p.x, p.z);
};

/** Short things she says between activities (English with a little Mandarin, never scolding). */
export const TEACHER_SAYS = {
  welcomeBack: 'Ah, you came back. 很好. Sit, sit.',
  onPhone: "I'm on the phone, so keep your eyes on the road… or on the hawker. Listen first.",
  driving: "You're driving! 安全第一, safety first. I'll text you when you've parked.",
  busy: 'Finish what you are doing first. I will wait. 慢慢来, take your time.',
  noContext: "Nothing in particular happening? Then let's do the next lesson in the course.",
  skipped: 'OK, go and explore. I am in your phone (Tab) whenever you want a lesson.',
};

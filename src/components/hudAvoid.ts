// World-anchored HUD prompts (the F prompt, context bubbles) must not slide under the learning panels
// docked on the right (word card, review). Called once a frame from their trackers; no React state.
// None docked there any more (word cards are world-anchored; review is centred). Kept for future panels.
const PANELS: string[] = [];

/** Keep a centred element of half-width `halfW` left of any open right-hand panel. */
export function leftOfPanels(x: number, halfW: number) {
  let lim = Infinity;
  for (const id of PANELS) {
    const el = document.getElementById(id);
    if (!el) continue;
    const r = el.getBoundingClientRect();
    if (r.width > 0) lim = Math.min(lim, r.left);
  }
  return lim === Infinity ? x : Math.max(halfW + 10, Math.min(x, lim - 14 - halfW));
}

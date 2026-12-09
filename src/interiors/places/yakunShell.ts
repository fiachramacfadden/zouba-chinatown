// Openings the Ya Kuan interior needs in the gable building's shell (cornerFeatures.ts). Constants only, so
// cornerFeatures can import it without pulling in the interior builder.

/** five-foot way depth behind the South Bridge Rd property line */
export const YK_PORCH = 2.0;
/** Erskine Rd side door, metres inward from the South Bridge Rd corner (game unit -44.9, 37.2) */
export const YK_SIDE_DOOR: [number, number] = [6.8, 8.1];
export const YK_SIDE_DOOR_H = 2.45;
/** five-foot-way ceiling: below it the South Bridge Rd end is open */
export const YK_PORCH_CEIL = 3.7;

/** Holes in the Erskine Rd (B->C) wall, as [from, to, y0, y1] in metres along B->C from B (L = its length). */
export function yakunShellCuts(L: number): [number, number, number, number][] {
  return [
    [L - YK_SIDE_DOOR[1], L - YK_SIDE_DOOR[0], 0, YK_SIDE_DOOR_H],
    [L - YK_PORCH, L + 0.01, 0, YK_PORCH_CEIL],
  ];
}

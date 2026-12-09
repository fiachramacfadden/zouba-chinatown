// Measured points of the Toyota Prius (XW50): the table in docs/vehicles/REFS.md is generated from this list
// (tools/vehicles/hero/refs.ts), and the workshop viewer draws it over the orthographic views.
import type { V3 } from './surf';
export interface Measured {
  id: string;
  what: string;
  /** Orthographic view the point is checked in. */
  view: 'side' | 'front' | 'rear' | 'top';
  p: V3;
  /** A: from the published specification; B: scaled from a photograph against a specified length; C: estimated. */
  grade: 'A' | 'B' | 'C';
  /** Expected error, mm. */
  err: number;
  how: string;
}
export const MEASURED: Measured[] = [];

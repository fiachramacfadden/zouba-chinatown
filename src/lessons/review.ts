import type { Ask, Line } from './types';
export interface ReviewMoment { id: string; spot: string; r: number; after: string[]; reviews: string[]; lines: Line[]; asks: () => Ask[] }
export const REVIEW_MOMENTS: ReviewMoment[] = [];

// Real ground-floor businesses of Chinatown / Telok Ayer / Tanjong Pagar, one record per shophouse unit.
// Generated from public/data/shopfronts.json (OpenStreetMap POIs, checked and corrected against Street View).
export interface RealShopfront {
  /** unit frontage midpoint and outward normal (game XZ) */
  x: number; z: number; nx: number; nz: number;
  kind: string;
  en?: string;
  cn?: string;
  sub?: string;
  bg: string;
  fg: string;
  font?: string;
  cnFont?: string;
  layout?: 'cnBig' | 'enBig' | 'cnOnly' | 'enOnly' | 'split' | 'blank' | 'none';
  awning?: string;
  tables?: boolean;
  src: 'osm' | 'sv';
}

export const REAL_SHOPFRONTS: RealShopfront[] = [];

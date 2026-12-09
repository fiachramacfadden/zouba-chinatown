// The per-unit data format of the hero shophouse method. One HeroUnit describes one real unit: what was
// measured, its paints, its shopfront and its fixtures. The builders in this folder read nothing else,
// so another unit is another record (see docs/facades/HERO_SHOPHOUSE_METHOD.md).
//
// Frame: x along the front, 0 at the middle of the unit; y up from the street; z out towards the street,
// 0 at the face of the upper wall. All lengths in metres.

export interface HeroPaint {
  /** lime-washed wall */
  wall: string;
  /** an earlier coat that shows where the top coat has flaked */
  wallUnder: string;
  /** mouldings, pilasters, capitals, cornices */
  trim: string;
  /** shutter and door stiles and rails, balusters, fanlight frame */
  joinery: string;
  /** shutter panels and louvre blades */
  panel: string;
  /** capitals, archivolts and consoles where they are picked out in another colour (else trim) */
  accent?: string;
  /** glazed casement frames and fanlight bars */
  sash: string;
  /** five-foot-way piers, where they differ from the wall */
  pier?: string;
  fascia: string;
  gutter: string;
  downpipe: string;
}

/** one louvred leaf: heights of its parts from the bottom rail up; 'p' fielded panel, 'l' louvres */
export interface LeafSpec {
  parts: { kind: 'p' | 'l'; h: number }[];
  stile: number;
  rail: number;
  thick: number;
  /** louvre blade pitch */
  pitch: number;
}

export interface StoreySpec {
  /** floor level and the level of the next floor (or of the eave plate) */
  y0: number;
  y1: number;
  /** clear opening: width, sill above the floor, height to the head or to the springing */
  openW: number;
  sill: number;
  openH: number;
  head: 'arch' | 'flat';
  /** depth of the reveal */
  reveal: number;
  leaf: LeafSpec;
  /** how far each leaf stands open, radians, two per bay left to right (0 shut, positive swings out) */
  open: number[];
  /** timber balustrade in the opening: rail height above the floor, 0 for none */
  balustrade: number;
  /** glazed inner doors behind the shutters */
  inner: boolean;
  /** pilasters between the bays */
  bayPilaster: { w: number; out: number; kind: 'panelled' | 'fluted'; capH: number; pedestalH: number };
}

export type ShopfrontKind = 'folding-timber' | 'roller-shutter' | 'glazed';

export interface Fixture {
  kind:
    | 'blade-sign' | 'floodlight' | 'junction-box' | 'antenna' | 'ac-condenser' | 'conduit' | 'cctv' | 'mail-slot'
    | 'lantern' | 'plant' | 'bicycle' | 'altar' | 'db-box' | 'cable' | 'cable-bundle' | 'tube-light' | 'fan' | 'stool' | 'bin' | 'meter';
  /** position in the unit's frame */
  at: [number, number, number];
  /** size, yaw or other numbers the fixture reads */
  a?: number;
  b?: number;
  c?: number;
  text?: string;
  /** second point for things that run (conduit, cable) */
  to?: [number, number, number];
}

export interface HeroUnit {
  id: string;
  address: string;
  /** what the record was measured from */
  source: string;
  style: 'early' | 'trans1' | 'late' | 'trans2' | 'deco';
  /** party wall centre to party wall centre, and the depth of the plot */
  width: number;
  depth: number;
  bays: number;
  /** which party-line elements this unit builds (pilasters, piers, wall heads): [left, right]; a row gives each line to one unit. Default both */
  party?: [boolean, boolean];
  bayPitch: number;
  /** ground storey: level of the five-foot-way floor, clear depth of the walkway, pier size */
  ffw: { floor: number; depth: number; pier: number; pierOut: number; beamH: number; step: number };
  /** upper storeys, bottom to top */
  storeys: StoreySpec[];
  /** party-wall pilaster on the upper storeys */
  partyPilaster: { w: number; out: number; capW: number; capH: number; /** plain block between the abacus and the entablature */ capGap: number };
  /** entablature between the storeys: bottom level and the heights of its bands */
  entablature: { y: number; architrave: number; dentil: number; band: number; modillion: number; corona: number; coronaOut: number; modPitch: number; modW: number; dentilPitch: number };
  /** roof: eave height, pitch (radians), eave overhang, ridge setback, party wall upstand */
  roof: { eave: number; pitch: number; overhang: number; run: number; upstand: number; tileW: number; tileL: number };
  paint: HeroPaint;
  shopfront: { kind: ShopfrontKind; openW: number; headH: number; trade: string; sign: { cn: string; en: string; bg: string; fg: string } };
  /** upper-floor tenant's blade sign */
  blade?: { cn: string; en: string; no: string; bg: string; fg: string };
  fixtures: Fixture[];
  /** 0..1: how weathered the front is overall */
  age: number;
  seed: number;
}

/** detail level: 0 hero (within about 15 m), 1 near, 2 mid, 3 far */
export type HeroLod = 0 | 1 | 2 | 3;

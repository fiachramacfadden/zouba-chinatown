import type { HeroUnit, LeafSpec } from '../types';

// 71 Pagoda Street (Kreta Ayer conservation area), three storeys, Late style.
// Measured from one photograph: Commons "Singapore (SG), China Town, Pagoda Street -- 2019 -- 4505.jpg"
// (Dietmar Rabich, 2019-11-04, CC BY-SA 4.0), rectified to an elevation and scaled by the unit's URA
// plot frontage (4.48 m), with every reading corrected for how far the feature stands off the wall. The measured points, method and error are in docs/facades/HERO_MEASUREMENTS.md.
// The photograph shows the first and second storeys only. Everything below the first floor and above
// the second-storey sills is built to the district's type and is marked "typical" in that table.

// first-storey leaf, bottom to top: tall panel, small panel, louvres, small panel (photo, bay 3)
const LEAF_1: LeafSpec = {
  parts: [{ kind: 'p', h: 0.64 }, { kind: 'p', h: 0.175 }, { kind: 'l', h: 0.7 }, { kind: 'p', h: 0.205 }],
  stile: 0.064, rail: 0.085, thick: 0.034, pitch: 0.045,
};
// second-storey leaf: the photo shows the lower two thirds (tall panel, small panel, louvres)
const LEAF_2: LeafSpec = {
  parts: [{ kind: 'p', h: 0.6 }, { kind: 'p', h: 0.2 }, { kind: 'l', h: 0.62 }, { kind: 'p', h: 0.2 }],
  stile: 0.064, rail: 0.08, thick: 0.034, pitch: 0.045,
};

export const PAGODA_71: HeroUnit = {
  id: 'pagoda71',
  address: '71 Pagoda Street',
  source: 'Commons: Singapore (SG), China Town, Pagoda Street -- 2019 -- 4505.jpg (Dietmar Rabich, 2019-11-04, CC BY-SA 4.0)',
  style: 'late',
  width: 4.48,
  depth: 21.4,
  bays: 3,
  bayPitch: 1.22,
  ffw: { floor: 0.15, depth: 2.0, pier: 0.46, pierOut: 0.06, beamH: 0.42, step: 0.15 },
  storeys: [
    {
      y0: 3.26, y1: 6.8, openW: 0.76, sill: 0, openH: 2.285, head: 'arch', reveal: 0.2, leaf: LEAF_1,
      // photo: bays 1 and 2 stand open, bay 3 is shut
      open: [1.5, 1.25, 1.45, 1.2, 0.0, 0.0],
      balustrade: 0.84, inner: true,
      bayPilaster: { w: 0.2, out: 0.07, kind: 'panelled', capH: 0.3, pedestalH: 0.22 },
    },
    {
      y0: 6.8, y1: 10.0, openW: 0.78, sill: 0.02, openH: 2.3, head: 'flat', reveal: 0.16, leaf: LEAF_2,
      open: [0, 0, 0.0, 0.0, 0.0, 0.12],
      balustrade: 0, inner: false,
      bayPilaster: { w: 0.2, out: 0.06, kind: 'fluted', capH: 0.2, pedestalH: 0.56 },
    },
  ],
  partyPilaster: { w: 0.28, out: 0.13, capW: 0.6, capH: 0.43, capGap: 0.2 },
  entablature: { y: 6.33, architrave: 0.03, dentil: 0.1, band: 0.012, modillion: 0.08, corona: 0.11, coronaOut: 0.3, modPitch: 0.25, modW: 0.13, dentilPitch: 0.101 },
  roof: { eave: 10.0, pitch: 0.47, overhang: 0.42, run: 5.6, upstand: 0.3, tileW: 0.2, tileL: 0.24 },
  paint: {
    // wall: the photograph's pinkish light pixels against its neutral ones run (1.00, 0.95, 0.95): a very pale pink
    wall: '#f4e7e6', wallUnder: '#e9dfc4', trim: '#f3f2ee', joinery: '#75362c', panel: '#e6e5d2', sash: '#eef0e8',
    pier: '#f4e7e6', fascia: '#5a3a30', gutter: '#e9e8ec', downpipe: '#ecebf0',
  },
  shopfront: {
    kind: 'folding-timber', openW: 3.3, headH: 2.45, trade: 'tea',
    sign: { cn: '和興茶莊', en: 'WOH HENG TEA MERCHANTS', bg: '#1b1410', fg: '#d9b24a' },
  },
  blade: { cn: '指壓推拿中心', en: 'ACUPRESSURE CENTRE', no: '71A', bg: '#2250d5', fg: '#ffffff' },
  fixtures: [
    // seen in the photograph
    { kind: 'floodlight', at: [-1.63, 3.2, 0.2], a: 0.95 },
    { kind: 'floodlight', at: [0.71, 3.2, 0.2], a: 0.95 },
    { kind: 'junction-box', at: [-2.24, 3.25, 0.15], a: 0.35, b: 0.33 },
    { kind: 'antenna', at: [-1.93, 6.1, 0.3] },
    // photo: two thin grey drops beside the right party pilaster, a blue cable down the left edge
    { kind: 'cable', at: [1.52, 9.9, 0.09], to: [1.5, 3.3, 0.1], text: '#b9b6b4', a: 0.0025 },
    { kind: 'cable', at: [1.6, 9.9, 0.09], to: [1.66, 3.3, 0.1], text: '#c9c6c4', a: 0.002 },
    { kind: 'cable', at: [-2.33, 9.9, 0.16], to: [-2.36, 3.4, 0.17], text: '#2f62c8', a: 0.006 },
    // typical of the street, not seen in a photograph of this unit
    // cables clipped along the beam under the first floor (as on the fronts in the Smith Street photograph 4521)
    { kind: 'cable-bundle', at: [-1.95, 3.0, 0.0], to: [2.02, 3.0, 0.0], a: 6 },
    { kind: 'ac-condenser', at: [1.5, 2.62, -1.72], a: 0 },
    { kind: 'conduit', at: [-1.95, 3.1, -1.96], to: [1.9, 3.1, -1.96] },
    { kind: 'db-box', at: [-1.86, 1.75, -1.93] },
    { kind: 'meter', at: [-1.5, 1.72, -1.95] },
    { kind: 'cctv', at: [0.9, 3.02, -0.9] },
    { kind: 'mail-slot', at: [1.95, 1.2, -1.96] },
    { kind: 'tube-light', at: [0, 3.02, -1.0], a: 1.2 },
    { kind: 'lantern', at: [-1.0, 2.55, -0.35] },
    { kind: 'lantern', at: [1.0, 2.55, -0.35] },
    { kind: 'plant', at: [-1.72, 0.15, -0.55], a: 0.8 },
    { kind: 'bicycle', at: [1.35, 0.15, -0.5], a: 0.12 },
    { kind: 'altar', at: [-1.55, 0.15, -1.8] },
  ],
  // the 2019 photograph shows a coat about a year old: clean wall, light runs under the string course only
  age: 0.3,
  seed: 71,
};

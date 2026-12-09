import type { HeroUnit } from '../types';
import { PAGODA_71 } from './pagoda71';

// The neighbours of 71 Pagoda Street as the same photograph shows them (Commons, Pagoda Street 2019,
// 4505): the same builder's row, so the same measured elevation, in other owners' paint. Each record is
// the 71 record with what differs. Colours are read off the photograph in its overcast light.

/** 73: ochre wall, teal shutter frames with crimson panels, purple capitals and archivolts */
export const PAGODA_73: HeroUnit = {
  ...PAGODA_71,
  id: 'pagoda73',
  party: [false, true],
  address: '73 Pagoda Street',
  storeys: [
    { ...PAGODA_71.storeys[0], open: [0.1, 0, 0, 0.9, 1.1, 0.2], inner: false },
    { ...PAGODA_71.storeys[1], open: [0, 0, 0.8, 1.0, 0, 0] },
  ],
  paint: {
    wall: '#e5b43a', wallUnder: '#d9c9a2', trim: '#e9bd45', accent: '#8d3f79', joinery: '#17907c', panel: '#b3262b', sash: '#17907c',
    pier: '#e5b43a', fascia: '#3b3d3a', gutter: '#e9e8ec', downpipe: '#ecebf0',
  },
  shopfront: { kind: 'folding-timber', openW: 3.3, headH: 2.45, trade: 'souvenirs', sign: { cn: '\u798f\u6e90\u79ae\u54c1', en: 'FOOK YUEN GIFTS', bg: '#7a1712', fg: '#e6c45a' } },
  blade: undefined,
  fixtures: [
    { kind: 'floodlight', at: [-0.9, 3.2, 0.2], a: 0.95 },
    { kind: 'floodlight', at: [1.3, 3.2, 0.2], a: 0.95 },
    { kind: 'tube-light', at: [0, 3.02, -1.0], a: 1.2 },
    { kind: 'conduit', at: [-1.95, 2.9, -1.96], to: [1.9, 2.9, -1.96] },
    { kind: 'ac-condenser', at: [-1.2, 2.62, -1.72], a: 0 },
  ],
  age: 0.3,
  seed: 73,
};

/** 69: the same pink and white, shutters shut, an older coat */
export const PAGODA_69: HeroUnit = {
  ...PAGODA_71,
  id: 'pagoda69',
  party: [true, false],
  address: '69 Pagoda Street',
  storeys: [
    { ...PAGODA_71.storeys[0], open: [0, 0, 0, 0, 1.3, 1.2], inner: false },
    { ...PAGODA_71.storeys[1], open: [0.7, 0, 0, 0, 0, 0] },
  ],
  paint: { ...PAGODA_71.paint, wall: '#f2e3e3', pier: '#f2e3e3', panel: '#e2e2d4' },
  shopfront: { kind: 'folding-timber', openW: 3.3, headH: 2.45, trade: 'medicine', sign: { cn: '\u842c\u5b89\u85e5\u884c', en: 'BAN ANN MEDICAL HALL', bg: '#15110d', fg: '#d6b04c' } },
  blade: undefined,
  fixtures: [
    { kind: 'floodlight', at: [0.4, 3.2, 0.2], a: 0.95 },
    { kind: 'tube-light', at: [0, 3.02, -1.0], a: 1.2 },
    { kind: 'cable', at: [1.9, 9.9, 0.16], to: [1.93, 3.4, 0.17], text: '#2f62c8', a: 0.006 },
    { kind: 'db-box', at: [1.5, 1.75, -1.93] },
  ],
  age: 0.38,
  seed: 69,
};

/** 75: white wall, red archivolts and capitals bands, striped pilasters are not built */
export const PAGODA_75: HeroUnit = {
  ...PAGODA_71,
  id: 'pagoda75',
  party: [false, true],
  address: '75 Pagoda Street',
  storeys: [
    { ...PAGODA_71.storeys[0], open: [0, 0, 0.3, 0, 0, 0], inner: false },
    { ...PAGODA_71.storeys[1], open: [0, 0, 0, 0, 0, 0] },
  ],
  paint: {
    wall: '#f1efe9', wallUnder: '#e3dcc6', trim: '#f4f3ef', accent: '#b3222c', joinery: '#6a4a3a', panel: '#d9d6c6', sash: '#eceade',
    pier: '#f1efe9', fascia: '#3b3d3a', gutter: '#e9e8ec', downpipe: '#ecebf0',
  },
  shopfront: { kind: 'folding-timber', openW: 3.3, headH: 2.45, trade: 'tailor', sign: { cn: '\u6c38\u8208\u6d0b\u670d', en: 'WENG HENG TAILOR', bg: '#f1ead6', fg: '#7a1712' } },
  blade: undefined,
  fixtures: [
    { kind: 'floodlight', at: [-0.2, 3.2, 0.2], a: 0.95 },
    { kind: 'tube-light', at: [0, 3.02, -1.0], a: 1.2 },
  ],
  age: 0.25,
  seed: 75,
};

export const PAGODA_ROW: HeroUnit[] = [PAGODA_69, PAGODA_71, PAGODA_73, PAGODA_75];

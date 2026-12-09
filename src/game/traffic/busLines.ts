// Bus services run by hero traffic on the two arterials the engine's buses do not cover (they run the
// South Bridge Rd spine). Only services whose stops and terminals were confirmed from published
// sources are used (docs/traffic/TRAFFIC_NUMBERS.md, "Buses"):
//   New Bridge Rd, Chinatown Stn Exit E (LTA stop 05049): 2, 12, 12e, 33, 54, 143, 147, 190 call there.
//   Eu Tong Sen St, Chinatown Stn Exit C (05013): 2, 12, 12e, 33, 61, 63, 80, 143, 197, 961, 970;
//     after Exit D (05022): 54, 124, 145, 147, 166, 190, 851.
//   Terminals: 2 Changi Village - Kampong Bahru; 12 Pasir Ris - Kampong Bahru; 33 Bedok - Kent Ridge;
//     54 Bishan - Kampong Bahru.
// New Bridge Rd runs south-west (towards Outram and Kampong Bahru), Eu Tong Sen St north-east.
// Frequency: about one bus a minute per corridor at midday across all its services; the four used
// here are drawn at that rate (the other services' destinations are not yet confirmed).
import type { BusLine } from './trafficSim';

export const BUS_LINES: BusLine[] = [
  {
    road: 'New Bridge Road',
    services: [
      { no: '2', dest: 'KAMPONG BAHRU TER' },
      { no: '12', dest: 'KAMPONG BAHRU TER' },
      { no: '33', dest: 'KENT RIDGE TER' },
      { no: '54', dest: 'KAMPONG BAHRU TER' },
    ],
    perHour: 40,
  },
  {
    road: 'Eu Tong Sen Street',
    services: [
      { no: '2', dest: 'CHANGI VILLAGE TER' },
      { no: '12', dest: 'PASIR RIS INT' },
      { no: '33', dest: 'BEDOK INT' },
      { no: '54', dest: 'BISHAN INT' },
    ],
    perHour: 40,
  },
];

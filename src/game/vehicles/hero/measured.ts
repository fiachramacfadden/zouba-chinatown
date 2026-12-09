// Measured points of the Toyota Prius (XW50). Each was read off one of the two reference photographs with a
// solved camera (see docs/vehicles/HERO_METHOD.md, "Measuring"): the pixel is given, and the way its ray was
// turned into a point (met with a known plane, or triangulated with its mirror image on the far side of the
// car). The skin's nodes (skin.ts) and the panel outlines (panels.ts) are set from these. The table in
// docs/vehicles/REFS.md is generated from this list (tools/vehicles/hero/refs.ts); the workshop viewer draws
// the points over the orthographic views.
import { SPEC, AXLE_F, AXLE_R, HALF_W, Z_FRONT, Z_REAR, WHEEL_Y } from './spec';
import type { V3 } from './surf';

export interface Measured {
  id: string;
  what: string;
  /** Orthographic view the point is checked in. */
  view: 'side' | 'front' | 'rear' | 'top';
  p: V3;
  /** A: published specification; B: ray met with a plane the point is known to lie on, or triangulated from a mirror pair with under 4 px residual; C: plane or depth assumed, or residual over 4 px. */
  grade: 'A' | 'B' | 'C';
  /** Expected error, mm. */
  err: number;
  how: string;
}

type Row = [string, string, Measured['view'], number, number, number, Measured['grade'], number, string];
const F = 'front photograph', R = 'rear photograph';
// [id, what, view, x, y, z (mm), grade, +-mm, how]
const ROWS: Row[] = [
  // ---- nose, centre plane (front photograph, ray met with x = 0)
  ['N1', 'bonnet leading edge, centre', 'side', 0, 718, 2268, 'B', 30, `${F} px (419,777), plane x=0`],
  ['N2', 'front emblem, top', 'side', 0, 629, 2276, 'B', 25, `${F} px (419,812), plane x=0`],
  ['N3', 'front emblem, centre', 'side', 0, 578, 2280, 'B', 25, `${F} px (419,832), plane x=0`],
  ['N4', 'front emblem, foot', 'side', 0, 527, 2284, 'B', 25, `${F} px (419,852), plane x=0`],
  ['N5', 'front plate, lower edge centre', 'side', 0, 392, 2295, 'B', 25, `${F} px (419,905), plane x=0`],
  ['N6', 'lower intake, foot at centre', 'side', 0, 282, 2304, 'C', 30, `${F} px (419,948), plane x=0`],
  ['N7', 'chin, lower edge at centre', 'side', 0, 231, 2308, 'C', 30, `${F} px (419,968), plane x=0`],
  // ---- nose, mirror pairs (front photograph)
  ['N8', 'front plate, upper outer corner', 'front', 255, 504, 2305, 'B', 12, `${F} px (487,867) and mirror (343,857), residual 1.4 px`],
  ['N9', 'front plate, lower outer corner', 'front', 256, 390, 2314, 'B', 12, `${F} px (487,913) and mirror (343,901), residual 1.5 px`],
  ['N10', 'bonnet edge, kink where the bonnet crease meets it', 'front', 224, 691, 2162, 'B', 25, `${F} px (513,788) and mirror (387,778), residual 3.2 px`],
  ['N11', 'headlamp, inner tip', 'front', 379, 704, 2155, 'C', 40, `${F} px (560,787) and mirror (347,768), residual 6.7 px`],
  ['N12', 'slot under the bonnet edge, outer end', 'front', 453, 571, 2263, 'B', 15, `${F} px (556,838) and mirror (300,830), residual 1.6 px`],
  ['N13', 'lower intake, outer tip', 'front', 632, 310, 2174, 'B', 25, `${F} px (640,945) and mirror (285,915), residual 3.1 px`],
  // ---- nose corner (front photograph, ray met with the nose's plan curve)
  ['N14', 'headlamp fang, tip', 'front', 646, 556, 2140, 'C', 30, `${F} px (648,842), plan curve`],
  ['N15', 'headlamp fang, inner kink', 'front', 720, 670, 2059, 'C', 30, `${F} px (690,793), plan curve`],
  ['N16', 'headlamp fang, outer corner', 'front', 763, 576, 1994, 'C', 30, `${F} px (722,828), plan curve`],
  ['N17', 'fog pod, head', 'front', 769, 490, 1984, 'C', 30, `${F} px (728,862), plan curve`],
  ['N18', 'fog pod, foot', 'front', 786, 285, 1954, 'C', 30, `${F} px (745,942), plan curve`],
  ['N19', 'fog pod, inner corner', 'front', 717, 421, 2063, 'C', 30, `${F} px (693,893), plan curve`],
  ['N20', 'shelf foot crease under the headlamp', 'front', 543, 466, 2209, 'C', 35, `${F} px (600,880), plan curve`],
  ['N21', 'bumper side crease behind the fang', 'side', 817, 568, 1890, 'C', 35, `${F} px (765,827), plan curve`],
  ['N22', 'headlamp blade, lower edge', 'front', 598, 675, 2105, 'C', 35, `${F} px (640,792), plan curve set back 80 mm`],
  // ---- bonnet (front photograph, ray met with the bonnet's mean plane y + 0.29 z = 1.339)
  ['B1', 'bonnet crease', 'top', 306, 716, 2149, 'C', 40, `${F} px (540,775), bonnet plane`],
  ['B2', 'bonnet crease', 'top', 338, 745, 2050, 'C', 40, `${F} px (575,760), bonnet plane`],
  ['B3', 'bonnet crease', 'top', 371, 774, 1950, 'C', 40, `${F} px (610,745), bonnet plane`],
  ['B4', 'bonnet crease', 'top', 393, 813, 1815, 'C', 40, `${F} px (650,725), bonnet plane`],
  ['B5', 'bonnet crease', 'top', 432, 859, 1656, 'C', 40, `${F} px (700,702), bonnet plane`],
  ['B6', 'bonnet crease', 'top', 467, 896, 1528, 'C', 40, `${F} px (740,684), bonnet plane`],
  ['B7', 'bonnet crease, near the cowl', 'top', 484, 915, 1463, 'C', 40, `${F} px (760,675), bonnet plane`],
  ['B8', 'bonnet shut line over the headlamp', 'top', 590, 744, 2052, 'C', 40, `${F} px (650,762), bonnet plane`],
  ['B9', 'bonnet shut line over the headlamp', 'top', 661, 777, 1940, 'C', 40, `${F} px (700,745), bonnet plane`],
  ['B10', 'headlamp, upper rear corner (bonnet shut line)', 'top', 733, 873, 1609, 'C', 35, `${F} px (801,696), bonnet plane`],
  ['B11', 'bonnet, rear outer corner', 'top', 749, 942, 1369, 'B', 30, `${F} px (860,662), bonnet plane; mirror (455,648) gives z 1354`],
  ['B12', 'bonnet rear edge, centre', 'side', 0, 947, 1344, 'C', 45, `${F} px (650,660), plane x=0 (edge read where it crosses the centre plane)`],
  ['B13', 'headlamp, rear tip', 'side', 780, 878, 1670, 'C', 35, `${F} px (801,696), plane x=0.78`],
  ['B14', 'wing crown behind the headlamp', 'side', 800, 860, 1574, 'C', 35, `${F} px (830,700), plane x=0.80`],
  ['B15', 'wing crown ahead of the A-pillar foot', 'side', 800, 874, 1442, 'C', 35, `${F} px (860,690), plane x=0.80`],
  // ---- screen and A-pillar (front photograph)
  ['W1', 'screen glass, lower outer corner', 'side', 700, 975, 1186, 'C', 35, `${F} px (885,645), plane x=0.70`],
  ['W2', 'A-pillar, outer edge', 'side', 780, 991, 1226, 'B', 25, `${F} px (900,640), plane x=0.78`],
  ['W3', 'A-pillar, outer edge', 'side', 780, 1111, 981, 'B', 25, `${F} px (950,590), plane x=0.78`],
  ['W4', 'A-pillar, outer edge', 'side', 780, 1223, 726, 'B', 25, `${F} px (1000,545), plane x=0.78`],
  ['W5', 'A-pillar, outer edge', 'side', 780, 1340, 459, 'B', 30, `${F} px (1050,500), plane x=0.78`],
  ['W6', 'roof front edge (head of the screen), centre', 'side', 0, 1362, 272, 'B', 30, `${F} px (870,499), plane x=0`],
  ['W7', 'roof front edge, centre', 'side', 0, 1368, 374, 'C', 40, `${F} px (850,498), plane x=0`],
  ['W8', 'roof front edge, centre', 'side', 0, 1354, 114, 'C', 40, `${F} px (900,500), plane x=0`],
  // ---- body side, front half (front photograph)
  ['S1', 'belt, tip of the front quarter glass', 'side', 830, 855, 1432, 'C', 40, `${F} px (872,697), plane x=0.83`],
  ['S2', 'belt', 'side', 830, 837, 1307, 'B', 25, `${F} px (900,700), plane x=0.83`],
  ['S3', 'belt', 'side', 830, 844, 1074, 'B', 25, `${F} px (950,690), plane x=0.83`],
  ['S4', 'belt', 'side', 830, 873, 828, 'B', 25, `${F} px (1000,672), plane x=0.83`],
  ['S5', 'belt at the B-pillar', 'side', 820, 994, -6, 'B', 30, `${F} px (1150,610), plane x=0.82`],
  ['S6', 'front door, leading edge', 'side', 875, 865, 1066, 'B', 25, `${F} px (965,682), plane x=0.875`],
  ['S7', 'front door, leading edge', 'side', 875, 751, 954, 'B', 25, `${F} px (990,720), plane x=0.875`],
  ['S8', 'front door, leading edge', 'side', 875, 636, 914, 'B', 25, `${F} px (1000,760), plane x=0.875`],
  ['S9', 'hybrid badge on the wing, centre', 'side', 875, 733, 1195, 'B', 25, `${F} px (940,735), plane x=0.875`],
  ['S10', 'front door handle, centre', 'side', 875, 827, -19, 'B', 25, `${F} px (1170,665), plane x=0.875`],
  ['S11', 'shut line between the doors', 'side', 875, 939, -146, 'B', 30, `${F} px (1190,625), plane x=0.875`],
  ['S12', 'shut line between the doors', 'side', 875, 734, -221, 'B', 30, `${F} px (1205,690), plane x=0.875`],
  ['S13', 'door lower edge', 'side', 870, 181, 942, 'B', 25, `${F} px (1000,925), plane x=0.87`],
  ['S14', 'door lower edge', 'side', 870, 191, 419, 'B', 25, `${F} px (1100,895), plane x=0.87`],
  ['S15', 'door lower edge', 'side', 870, 202, -159, 'B', 30, `${F} px (1200,865), plane x=0.87`],
  ['S16', 'door lower edge', 'side', 870, 213, -735, 'C', 40, `${F} px (1290,838), plane x=0.87`],
  ['S17', 'front arch lip, top', 'side', 875, 649, 1416, 'B', 25, `${F} px (893,775), plane x=0.875`],
  ['S18', 'top of the side glazing', 'side', 640, 1397, 15, 'C', 35, `${F} px (1090,478), plane x=0.64`],
  ['S19', 'top of the side glazing', 'side', 640, 1383, -275, 'C', 35, `${F} px (1140,480), plane x=0.64`],
  ['S20', 'roof edge over the doors', 'side', 580, 1426, 143, 'C', 40, `${F} px (1050,470), plane x=0.58`],
  ['S21', 'roof edge over the doors', 'side', 580, 1435, -141, 'C', 40, `${F} px (1100,465), plane x=0.58`],
  ['S22', 'roof edge over the doors', 'side', 580, 1404, -750, 'C', 50, `${F} px (1200,470), plane x=0.58`],
  // ---- body side, rear half (rear photograph)
  ['Q1', 'belt', 'side', 820, 989, -324, 'B', 30, `${R} px (600,383), plane x=0.82`],
  ['Q2', 'belt', 'side', 820, 1025, -655, 'B', 25, `${R} px (700,392), plane x=0.82`],
  ['Q3', 'belt', 'side', 820, 1066, -967, 'B', 25, `${R} px (800,397), plane x=0.82`],
  ['Q4', 'belt', 'side', 820, 1107, -1263, 'B', 25, `${R} px (900,401), plane x=0.82`],
  ['Q5', 'roof edge over the doors', 'side', 600, 1393, -47, 'C', 40, `${R} px (620,148), plane x=0.60`],
  ['Q6', 'roof edge over the doors', 'side', 600, 1400, -320, 'C', 35, `${R} px (700,162), plane x=0.60`],
  ['Q7', 'roof edge over the doors', 'side', 600, 1390, -518, 'C', 35, `${R} px (760,180), plane x=0.60`],
  ['Q8', 'roof edge over the doors', 'side', 600, 1368, -710, 'C', 35, `${R} px (820,205), plane x=0.60`],
  ['Q9', 'roof edge over the doors', 'side', 600, 1328, -898, 'C', 35, `${R} px (880,240), plane x=0.60`],
  ['Q10', 'roof edge over the doors', 'side', 600, 1305, -1020, 'C', 35, `${R} px (920,262), plane x=0.60`],
  ['Q11', 'rear door glass, top edge', 'side', 660, 1332, -410, 'C', 35, `${R} px (700,205), plane x=0.66`],
  ['Q12', 'rear door glass, top edge', 'side', 660, 1309, -733, 'C', 35, `${R} px (800,240), plane x=0.66`],
  ['Q13', 'rear door glass, top edge', 'side', 660, 1284, -920, 'C', 35, `${R} px (860,268), plane x=0.66`],
  ['Q14', 'rear door handle, centre', 'side', 875, 938, -1095, 'B', 25, `${R} px (815,482), plane x=0.875`],
  ['Q15', 'rear door, rear edge at the belt', 'side', 870, 1107, -1444, 'B', 25, `${R} px (940,420), plane x=0.87`],
  ['Q16', 'rear door, rear edge', 'side', 875, 1062, -1382, 'B', 25, `${R} px (915,440), plane x=0.875`],
  ['Q17', 'rear door, rear edge', 'side', 870, 1010, -1370, 'B', 25, `${R} px (912,468), plane x=0.87`],
  ['Q18', 'shoulder crease', 'side', 875, 944, -738, 'C', 30, `${R} px (700,445), plane x=0.875`],
  ['Q19', 'shoulder crease', 'side', 875, 1027, -1283, 'C', 30, `${R} px (880,450), plane x=0.875`],
  ['Q20', 'shoulder crease', 'side', 860, 1041, -1463, 'B', 25, `${R} px (950,459), plane x=0.86`],
  ['Q21', 'shoulder crease', 'side', 860, 1074, -1736, 'B', 25, `${R} px (1050,467), plane x=0.86`],
  ['Q22', 'tail lamp, front tip (end of the shoulder crease)', 'side', 820, 1069, -1775, 'B', 25, `${R} px (1083,472), plane x=0.82`],
  ['Q23', 'fuel flap, upper front corner', 'side', 860, 1005, -1437, 'B', 25, `${R} px (940,477), plane x=0.86`],
  ['Q24', 'fuel flap, upper rear corner', 'side', 860, 1044, -1692, 'B', 25, `${R} px (1033,480), plane x=0.86`],
  ['Q25', 'fuel flap, lower front corner', 'side', 860, 859, -1437, 'B', 25, `${R} px (937,560), plane x=0.86`],
  ['Q26', 'fuel flap, lower rear corner', 'side', 860, 893, -1694, 'B', 25, `${R} px (1030,568), plane x=0.86`],
  ['Q27', 'side glazing, rear tip', 'side', 760, 1183, -1960, 'C', 40, `${R} px (1185,420), planes x=0.74 and 0.78 averaged`],
  ['Q28', 'backlight, side edge', 'top', 620, 1346, -1305, 'C', 40, `${R} px (1010,262), plane x=0.62`],
  ['Q29', 'backlight, side edge', 'top', 620, 1247, -1452, 'C', 40, `${R} px (1060,330), plane x=0.62`],
  ['Q30', 'backlight, side edge', 'top', 620, 1177, -1621, 'C', 40, `${R} px (1120,385), plane x=0.62`],
  ['Q31', 'backlight, lower outer corner', 'top', 680, 1159, -1854, 'C', 40, `${R} px (1180,420), plane x=0.68`],
  ['Q32', 'tail lamp arm, lower edge', 'side', 780, 1060, -2031, 'C', 35, `${R} px (1200,502), plane x=0.78`],
  ['Q33', 'tail lamp arm, lower edge at the corner', 'side', 780, 1040, -2182, 'C', 40, `${R} px (1260,530), plane x=0.78`],
  ['Q34', 'tail lamp arm, upper edge at the corner', 'side', 780, 1151, -2174, 'C', 40, `${R} px (1260,462), plane x=0.78`],
  // ---- tail (rear photograph)
  ['T1', 'rear plate, upper outer corner', 'rear', 257, 850, -2158, 'B', 15, `${R} px (1479,612) and mirror (1692,577), residual 2.8 px`],
  ['T2', 'rear plate, lower outer corner', 'rear', 257, 716, -2189, 'B', 15, `${R} px (1487,692) and mirror (1700,656), residual 1.9 px`],
  ['T3', 'spoiler edge, outer end', 'rear', 621, 1126, -2097, 'C', 45, `${R} px (1303,473) and mirror (1820,390), residual 13 px`],
  ['T4', 'tail lamp, lower inner corner of the blade', 'rear', 624, 924, -2136, 'C', 35, `${R} px (1310,590) and mirror (1830,512), residual 5 px`],
  ['T5', 'lower rear glass, lower outer corner', 'rear', 606, 981, -2114, 'C', 45, `${R} px (1312,560) and mirror (1815,472), residual 13 px`],
  ['T6', 'tailgate garnish, outer end', 'rear', 506, 648, -2233, 'C', 45, `${R} px (1395,765) and mirror (1812,672), residual 13 px`],
  ['T7', 'tail lamp, lower tip', 'rear', 776, 629, -2105, 'C', 40, `${R} px (1220,775) and mirror (1862,655), residual 10 px`],
  ['T8', 'rear emblem, centre', 'side', 0, 924, -2201, 'B', 25, `${R} px (1608,557), plane x=0`],
  ['T9', 'tailgate garnish, centre', 'side', 0, 661, -2205, 'B', 25, `${R} px (1600,707), plane x=0`],
  ['T10', 'spoiler edge, centre', 'side', 0, 1110, -2068, 'C', 45, `${R} px (1560,437), plane x=0`],
  ['T11', 'foot of the backlight (front of the spoiler deck), centre', 'side', 0, 1167, -1964, 'C', 45, `${R} px (1520,395), plane x=0`],
  ['T12', 'tail lamp blade, outer edge', 'rear', 767, 929, -2126, 'C', 35, `${R} px (1240,590), tail plan curve`],
  ['T13', 'tail lamp blade, outer edge', 'rear', 763, 829, -2129, 'C', 35, `${R} px (1240,650), tail plan curve`],
  ['T14', 'tail lamp spike, outer edge', 'rear', 776, 709, -2115, 'C', 35, `${R} px (1225,720), tail plan curve`],
  ['T15', 'tail lamp spike, inner edge', 'rear', 727, 831, -2162, 'C', 35, `${R} px (1270,650), tail plan curve`],
  // ---- cross-checks and fittings (kept although less sure: far end of a photograph, or a reflection edge)
  ['X1', 'belt, far end of the front photograph', 'side', 820, 1066, -626, 'C', 60, `${F} px (1250,575), plane x=0.82`],
  ['X2', 'belt, far end of the front photograph', 'side', 820, 1127, -1245, 'C', 60, `${F} px (1340,547), plane x=0.82`],
  ['X3', 'belt, far end of the front photograph', 'side', 820, 1155, -1693, 'C', 60, `${F} px (1400,533), plane x=0.82`],
  ['X4', 'top of the side glazing, far end of the front photograph', 'side', 640, 1308, -967, 'C', 60, `${F} px (1250,497), plane x=0.64`],
  ['X5', 'top of the side glazing, far end of the front photograph', 'side', 640, 1247, -1308, 'C', 60, `${F} px (1300,512), plane x=0.64`],
  ['X6', 'top of the side glazing, far end of the front photograph', 'side', 640, 1195, -1671, 'C', 60, `${F} px (1350,523), plane x=0.64`],
  ['X7', 'rear door handle seen from the front', 'side', 875, 930, -915, 'C', 150, `${F} px (1310,612), plane x=0.875 (the rear photograph puts it 180 mm further back: Q14 is used)`],
  ['X8', 'rear door, rear edge seen from the front', 'side', 875, 953, -1176, 'C', 200, `${F} px (1347,600), plane x=0.875 (superseded by Q15)`],
  ['X9', 'rear door, rear edge seen from the front', 'side', 875, 784, -1221, 'C', 150, `${F} px (1355,650), plane x=0.875`],
  ['X10', 'rear door, rear edge seen from the front', 'side', 875, 660, -1105, 'C', 100, `${F} px (1340,690), plane x=0.875`],
  ['X11', 'roof edge, far end of the front photograph', 'side', 580, 1319, -1425, 'C', 80, `${F} px (1300,490), plane x=0.58`],
  ['X12', 'wing above the arch (reflection edge)', 'side', 875, 733, 1467, 'C', 50, `${F} px (880,745), plane x=0.875`],
  ['X13', 'front door, light edge under the belt', 'side', 875, 746, 651, 'C', 60, `${F} px (1050,712), plane x=0.875 (a reflection, not the crease)`],
  ['X14', 'front door, light edge under the belt', 'side', 875, 765, 383, 'C', 60, `${F} px (1100,697), plane x=0.875 (a reflection, not the crease)`],
  ['X15', 'shoulder shelf, lower edge', 'side', 875, 872, -449, 'C', 50, `${F} px (1240,640), plane x=0.875`],
  ['X16', 'shoulder shelf, lower edge', 'side', 875, 938, -780, 'C', 60, `${F} px (1290,612), plane x=0.875`],
  ['X17', 'door mirror, housing centre', 'side', 970, 1035, 776, 'C', 40, `${F} px (1050,612), plane x=0.97`],
  ['X18', 'door mirror, foot of the stalk', 'side', 860, 961, 816, 'C', 40, `${F} px (1010,640), plane x=0.86`],
  ['X19', 'roof sign, middle of its face', 'side', 0, 1451, 264, 'B', 30, `${F} px (870,470), plane x=0`],
  ['X20', 'roof sign, front end', 'side', 0, 1457, 518, 'C', 60, `${F} px (820,470), plane x=0 (the sign's near end, not on the centre plane: overstates its length)`],
  ['X21', 'roof sign, rear end', 'side', 0, 1444, -28, 'C', 60, `${F} px (925,470), plane x=0`],
  ['X22', 'roof sign, top', 'side', 0, 1514, 225, 'C', 40, `${R} px (790,60), plane x=0`],
  ['X23', 'shark-fin antenna, top', 'side', 0, 1445, -1069, 'C', 40, `${R} px (1195,172), plane x=0`],
];

let cache: Measured[] | null = null;
export function measuredPoints(): Measured[] {
  if (cache) return cache;
  const out: Measured[] = [];
  const add = (id: string, what: string, view: Measured['view'], p: V3, grade: Measured['grade'], err: number, how: string) => out.push({ id, what, view, p, grade, err, how });
  const spec = 'published specification (see the table above)';
  add('P1', 'nose tip (overall length 4,540; front overhang 950)', 'side', [0, 0.45, Z_FRONT], 'A', 5, spec + '; height from N5');
  add('P2', 'tail end (rear overhang 890)', 'side', [0, 0.52, Z_REAR], 'A', 5, spec);
  add('P3', 'roof peak (overall height 1,470)', 'side', [0, SPEC.height, -0.35], 'A', 3, spec + '; position along the car from the roof-edge points (+-100 mm)');
  add('P4', 'widest point, left (overall width 1,760)', 'front', [HALF_W, 0.62, 0], 'A', 3, spec);
  add('P5', 'widest point, right', 'front', [-HALF_W, 0.62, 0], 'A', 3, spec);
  add('P6', 'lowest point of the underbody (ground clearance 130)', 'side', [0, SPEC.groundClearance, 0.4], 'A', 5, spec);
  for (const [i, z, tr] of [[0, AXLE_F, SPEC.trackFront], [1, AXLE_R, SPEC.trackRear]] as [number, number, number][]) {
    add(`P${7 + i * 3}`, `${i ? 'rear' : 'front'} wheel centre, left (wheelbase 2,700; track ${Math.round(tr * 1000)})`, 'side', [tr / 2, WHEEL_Y, z], 'A', 3, spec + '; height = loaded radius of a 195/65R15');
    add(`P${8 + i * 3}`, `${i ? 'rear' : 'front'} tyre, top`, 'side', [tr / 2, WHEEL_Y + SPEC.tyreDiameter / 2, z], 'A', 5, spec);
    add(`P${9 + i * 3}`, `${i ? 'rear' : 'front'} tyre contact`, 'side', [tr / 2, 0, z], 'A', 3, spec);
  }
  add('P13', 'rim flange, top (15 x 6.5J)', 'side', [SPEC.trackFront / 2, WHEEL_Y + 0.208, AXLE_F], 'A', 4, spec + '; the camera of each photograph is solved from ten to thirteen points on each rim flange');
  for (const r of ROWS) add(r[0], r[1], r[2], [r[3] / 1000, r[4] / 1000, r[5] / 1000], r[6], r[7], r[8]);
  cache = out;
  return out;
}
export const MEASURED: Measured[] = measuredPoints();

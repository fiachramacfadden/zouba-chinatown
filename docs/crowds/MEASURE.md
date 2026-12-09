# Crowd density and behaviour: measurements

Every number the crowd plan uses (`src/game/crowd/crowdPlan.ts`) and where it came from. Photos are the look-only
sets on `refs-lookonly` (never committed). Checked by `npx tsx scripts/crowd-plan-check.ts`.

Confidence: **H** counted in a dated photo; **M** consistent across photos but indirect (an area estimate, a
by-eye share); **L** inference, waiting for the owner's videos. L numbers are the first to change.

## Method

- **People** counted by eye on the full-size photo: anyone with a head visible, including the distant crowd
  (heads of 5 px and up). Error about +-10% (two counts of Pagoda 2025 (01) gave 25 and 27).
- **Area** counted: street width times the counted depth. Width from known sizes in the same plane: Pagoda St
  stall fronts to stall fronts 9 m (stall bay 2.9 m wide in `greenery.ts`), five-foot way 1.5-2 m, paver
  0.2 x 0.1 m, adult 1.6-1.75 m. Depth: on a busy pedestrian street people beyond about 50 m are mostly hidden
  behind nearer ones and are not counted, so the counted depth is about 50 m (45 m in the 2026 photo, which is
  taken further along). Error about +-25%, mostly the depth: this is the weakest number here.
- **First pass, corrected:** the first pass took the depth to where an adult is 12 px tall (about 80 m). The game
  frame at the same framing then showed about half the photo's people (sheet `stage2_pagoda.jpg`, first row), so
  the depth was re-measured as above and the market streets' peaks went up by 1.6.
- **Hour and day** from the photo's EXIF time (logged in `set7/street/SOURCES.txt`).

## Counts (the calibration points)

| Photo (set7/street) | Taken | Day | People | Area m2 | Per 100 m2 | Conf. |
|---|---|---|---|---|---|---|
| Pagoda_Street,_Singapore,_2025_(01) | 2025-02-24 11:23 | Mon | 25 | ~450 (9 x 50) | 5.6 | H count, M area |
| Pagoda_Street,_Singapore,_2025_(02) | 2025-02-24 11:46 | Mon | 12 | ~240 (8 x 30, view cut by a stall) | 5.0 | H, M |
| Pagoda_Street,_Singapore,_2025_(03) | 2025-02-24 11:47 | Mon | 22 | ~550 (east end, 11 x 50) | 4.0 | H, M |
| Pagoda_Street_Chinatown_Singapore | 2026-01-10 (EXIF 05:34 UTC = 13:34 SGT) | Sat | 33 | ~405 (9 x 45) | 8.1 | H, M |
| Singapore_(SG),_China_Town,_Pagoda_Street_--_2019_--_4504 | 2019-11-04, daytime | Mon | 22 | ~450 | 4.9 | H, M (hour unknown) |
| Pagoda_Street,_Chinatown,_Singapore_-_20090907 | 2009-09-07 17:44, overcast and wet | Mon | 1 | ~300 | 0.3 | H; old, wet: rain factor only |
| Smith_Street,_Singapore,_2018_(01) | 2018-10-05 10:22 | Fri | 8 | ~600 | 1.3 | H, M |
| Smith_Street,_Singapore,_2014 | 2014-07-25 18:05 | Fri | ~50 | ~800 | 6.2 | M (distant crowd hard to count) |
| Chinatown,_Singapore,_at_night_-_20140214 | 2014-02-14 22:37 (CNY season) | Fri | ~20 | ~120 | ~17 | M; festival, not used for the ordinary curve |

## What the plan takes from them

| Number in crowdPlan.ts | Value | From | Conf. |
|---|---|---|---|
| Pagoda St weekday peak | 7.2 / 100 m2 | 5.6 at 11:23 on a curve of 0.78 | M |
| Trengganu, Sago, Temple St peaks | 5.8, 3.8, 4.5 | Pagoda's scaled by the 2025 (03) east-end count (Trengganu) and judgement (Sago, Temple: no photo) | M / L |
| Saturday factor, market streets | 1.3 | Sat 13:34 (8.1) against the weekday curve | M |
| Smith St peak | 6.5 / 100 m2 | 6.2 at 18:05 Fri at curve 0.9; 1.3 at 10:22 | M |
| Market curve shape | 0.5 at 10:00, 0.75 at 11:00, 0.85 midday, 1.0 at 19:00-20:00, 0.2 at 23:00 | photo hours above; stall trading hours about 10:00-22:00 | M by day, L at night and before 10:00 |
| Food curve shape | 0.15 at 10:00, 0.7 at 12:00, 0.3 mid-afternoon, 1.0 at 19:00-20:00 | Smith 10:22 and 18:05; hawker hours | M |
| Main-road and side-street peaks and curves | 0.6-1.8 / 100 m2; commute and lunch peaks | no counted photo | **L** |
| Activity shares, market | walking 72%, at goods 13%, groups 5%, sitting 5%, queue 2%, shop staff at doors 3% | Pagoda 2026: 26 walking, 3 at a stall counter, 3 seated at a counter, 1 standing; Pagoda 2025 (01): 3 at the gift-shop racks | M |
| Group sizes | alone 42%, two 37%, three 12%, four 7%, guided group 2% | by eye in the Pagoda photos (most parties one or two) | M for 1-2, L beyond |
| Tourist share at the busiest hour, Pagoda | 55% | backpacks, caps, cameras, shorts in Pagoda 2025 (01) and 2026 | M |
| Caps | about a third of tourists | Pagoda 2025 (01), 2026 | M |
| Walking speeds | tourists 0.85-1.15, locals 1.05-1.35, elders 0.75-1.0, office 1.2-1.45 m/s | general pedestrian figures; no video in the sets | L |
| Browse dwell | 6-38 s | none | L |
| Rain halves the open streets | 0.5 | Pagoda 2009 wet evening (1 person) | L |

## References still missing (asked of the owner)

1. One-minute phone videos, held at eye height, on Pagoda St, Smith St and South Bridge Rd at 09:00, 12:00,
   15:00, 19:00 and 21:00 on a weekday and a Saturday: people counts per hour, walking speeds (scaled by pavers),
   dwell at stalls, group sizes.
2. A guided tour group on Pagoda or Trengganu St.
3. The morning market on Trengganu St (before 10:00).
4. A lunchtime queue at a Maxwell stall, and the takeaway queue at a bakery or bak kwa shop.
5. People sitting in five-foot ways (stools, steps, ledges), by day and at night.
6. South Bridge Rd footpaths at weekday lunch (office crowd).

Until these exist, the main roads, side streets, night and early-morning numbers stay L.

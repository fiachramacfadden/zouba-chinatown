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
| Shophouse,_Smith_Street,_Singapore,_2025_(01) (set7) | 2025-02-24 11:50 | Mon | 18 | ~400 (Smith/Trengganu corner) | 4.5 | H count, M area. **Newest Smith photo**: the food street's tables went in 2021, so the 2014 and 2018 Smith photos count a street that no longer exists; kept only for the curve's shape |
| hawker_maxwell_02 (set3) | 2024-05-14 14:07 | Tue | 45: 26 seated, 19 standing or walking (4 of them stall staff) | ~25 tables seen (~100 seats), ~260 m2 of aisle | seats 0.26 taken; aisles 3.5 / 100 m2 | H count, M share of the hall |
| BTRTM_as_seen_from_Maxwell_MRT_entrance_(2025)_-_img_01 (set5/temple) | 2025-03-02 10:12 | Sun | 16 | ~320 (temple forecourt and the footpath before it) | 5.0 | H count, M area |
| shop_signs_26 (set4, South Bridge Rd 2014 (01)) | 2014-07-25 17:55 | Fri | 12 (5 at the bus stop) | ~700 of footpath both sides | 1.7 | H count, M area; supports the main-road peak of 1.8 |

## What the plan takes from them

| Number in crowdPlan.ts | Value | From | Conf. |
|---|---|---|---|
| Pagoda St weekday peak | 7.2 / 100 m2 | 5.6 at 11:23 on a curve of 0.78 | M |
| Trengganu, Sago, Temple St peaks | 5.8, 3.8, 4.5 | Pagoda's scaled by the 2025 (03) east-end count (Trengganu) and judgement (Sago, Temple: no photo) | M / L |
| Saturday factor, market streets | 1.3 | Sat 13:34 (8.1) against the weekday curve | M |
| Smith St peak | 7.0 / 100 m2 (was 6.5) | 4.5 at 11:50 Mon 2025 at curve 0.64 (newest); 2014 and 2018 points kept for the curve's shape only | M |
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
| Maxwell seats taken by hour | 0.26 at 14:07 (counted); lunch peak 0.75, dinner 0.55; capped at 70 / 160 / 300 diners by tier | hawker_maxwell_02; the peak and evening are L (hall hours, food-street shape) | M at 14:07, L elsewhere |
| Maxwell aisle peak | 10 / 100 m2 at 12:30 | 3.5 at 14:07 on the aisle curve 0.36 | M at 14:07 |
| Temple forecourt peak | 4.8 / 100 m2 | 5.0 at Sun 10:12, temple curve 0.8 x Sunday 1.3 | H count, M area |
| Tourists by origin | East Asian-looking 40%, South Asian 8%, Western, African and mixed 52% | Singapore Tourism Board 2024 arrivals (mainland China, Indonesia, India, Malaysia, Australia, Japan and Korea lead); the Pagoda photos show all three | M |
| Delivery riders among street workers | about half (men, box on the back) | none counted; riders on foot to shops are common in the Smith and Pagoda photos' surroundings | L |
| Umbrellas | rain: 75% of walkers; midday sun: older women 28%, women 10%, older men 6%, men 2% | Pagoda 2025 (01): one sun umbrella in 25; rain share L | M sun, L rain |
| Pauses | one considered about every 20-65 m walked; 60% taken on market and food streets, 25% on main roads; 2-7 s (tourists to 11 s) | none counted (needs the owner's videos) | L |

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

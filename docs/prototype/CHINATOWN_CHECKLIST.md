# Chinatown prototype: the perfection checklist

Chinatown is the prototype area. Every system and every detail gets perfected here first. We only expand to the rest of Singapore once the owner signs off on this list.

Each row is a piece of the owner's feedback, in their words where possible. A row is **done** only when it is live on the site and the owner has seen it.

Status key:
- **live:** on the site
- **merged:** in the code, not yet live
- **building:** being worked on now
- **todo:** not started
- **owner:** waiting on the owner

## Look and accuracy
| # | Feedback | Status | Notes |
|---|---|---|---|
| L1 | Photoreal and reference-matched everywhere; no toy, gimmicky or orientalist look | building | the standing bar for every change |
| L2 | Streets look European or American, not Singapore (South Bridge Rd screenshot, 7 Dec) | live | lamps, awnings and cars fixed; five-foot way on the row opposite the temple still to do; street furniture, lamps, awnings, road markings, five-foot ways, signage; checked against real photos |
| L3 | Real hills and dips (Ann Siang Hill etc.), "super super accurate" | merged | open elevation data (am-terrain); needs Ann Siang screenshots |
| L4 | Buildings like Pinnacle@Duxton load slowly or look grey and melted | building | tile streaming (TILES), loading speed (SLOWLINK) |
| L5 | Shop interiors look real (merchandise, packaging, layout) | live | Lim Chye Guan still has too much bare wall |
| L6 | Lego-block or gimmicky props anywhere | todo | full sweep after L2 |

## Moving around
| # | Feedback | Status | Notes |
|---|---|---|---|
| M1 | No invisible barriers; the character can walk everywhere properly | live | invisible-wall clusters went from 139 to 16 |
| M2 | Driving knocks over trees and railings, and goes through bushes (GTA-style) | live | |
| M3 | Get into ANY vehicle, including buses | live | |
| M4 | Door animation not glitchy; you're seen pulling the driver out, and he's angry | live | |
| M5 | Ride the bus: board, walk the aisle, sit; or pull the driver out and drive | live | |
| M7 | Bus interior more realistic and less glitchy | live | am-businside, matched to real SG bus photos |
| M8 | Car-on-car crashes badass and realistic (GTA-style) | live | am-crash: crumple, glass, smoke, angry drivers |
| M9 | In-car music: classic Chinese, karaoke | live | am-radio; commercial-safe only (public-domain or original arrangements); karaoke lyrics only when stopped |
| M10 | Police look like real Singapore Police Force | live | am-police: uniform, kit, patrol cars |
| M11 | Everything smooth: no jitter or flicker when walking, camera never blocked by poles, smooth bus boarding with hand on a pole, steady frame rate in Safari | building: quality tiers with memory budgets (docs/perf/BUDGETS.md), Safari memory 10.8 GB to about 7 GB, shader re-derivations 106 a frame to 0, graceful play when Google refuses the tiles; under budget on medium still to do | 2026-12-08 owner feedback; am-smooth |
| M6 | The app loads much faster and runs smoother | building | SMOOTH, TILES, SLOWLINK |

## Places and things to do
| # | Feedback | Status | Notes |
|---|---|---|---|
| P1 | Order from ANY stall, not just chicken rice | live | 70 stalls, 291 dishes |
| P2 | Go inside places like Ya Kuan Kaya Toast, and lots of buildings | live | 6 interiors; more to come |

## Learning
| # | Feedback | Status | Notes |
|---|---|---|---|
| E1 | No 走 card always over the head | live | am-lessons: words show only when you look |
| E2 | No random words while driving | live | review fixes and lessons |
| E3 | Words learned in context, genuinely useful | live | lessons and errands |
| E4 | A recurring Chinese teacher who gives lessons on what you're doing | live | 黄老师 |
| E5 | Guided-tour and immersion activities | live | walking tour |
| E6 | Curriculum audit: can someone actually learn this way? | live | docs/learning/DESIGN.md |
| E7 | Fun, not intrusive, entry points to learn everywhere (expert review) | live | docs/review/LEARNING_GAME_REVIEW.md; top-5 backlog still to do |
| E8 | Later: Hokkien, Cantonese, Malay, Tamil, Singlish | todo | keep the learning system language-agnostic |

## Story
| # | Feedback | Status | Notes |
|---|---|---|---|
| S1 | 红乐 spy parody: Megaswee, CBD, state-secrets comedy tied to learning | live | v0.3 plot approved; the owner wants to play it, not read it; all 6 missions being built (am-hongle) |
| S3 | 红乐: a Chinese woman in a simple red dress | live (stopgap; new characters coming) | 2026-12-08: the qipao was rejected ("just a standard red dress"). Now a plain sleeveless knee-length red dress, a softer, younger face (Female_Adult_03's), fair skin, long black hair, no glasses, black flats |
| S2 | Teck Lim Rd hotel: just call it "hotel" | live | sign reads HOTEL |

## Ways of working
| # | Feedback | Status | Notes |
|---|---|---|---|
| W1 | No Chinese audio through the laptop speakers, ever | live | headless, muted tests only; no browser-control tools |
| W2 | Repo private | live | |
| W3 | Heavy work in the cloud where possible | live | |

## The expansion gate
When every row above is **done** and the owner says "Chinatown is perfect, expand", we plan the next district, reusing every system built here.
| M12 | Cars crash into more things: no invisible barriers at shopfronts, breakable props, shopfronts smash, glancing hits scrape past pillars with visible damage | building | 2026-12-08; am-stuck phase 2 |
| P3 | All people in shops and interiors use the same realistic models as the street | building | 2026-12-08; am-shoppeople |
| E9 | Learning overhaul: 1–3 new items at a time in context, action-first missions, sleek GTA-style subtitles, opt-in cards centred above people, summonable teacher with school desk, no robotic voice | building | 2026-12-08; am-learnux |
| V1 | Night and wet-road look: lit shop signs that glow and pool light on the pavement, lanterns, varied lit windows, broken wet-road reflections, haze. Checked on a wet-night lap | next | 2026-12-08; ideas from a driving-town game the owner liked |
| V2 | Street readability from the car: landmarks and signs visible about 3 s before the turn they mark, facades with depth (recessed entrances, sills, eave undersides), no shimmering distant textures, no poles in the camera path. Checked on a lap in both directions | next | 2026-12-08; same source |
| G1 | Car repaint workshop that teaches colour words (红色, 蓝色…) by choosing paint, with saved per-car looks | idea | 2026-12-08; adapted from the same game's car garage |
| X1 | Runs smoothly on anyone's laptop and later on phones: auto quality tiers (low, medium, high) with memory budgets ≤1.2, ≤2.5 and ≤4 GB, low tier tested with throttling | building | 2026-12-08; am-smooth; WebKit measured about 10.8 GB before the fixes |
| H1 | Humour throughout: whiteboards say 上课！, a deadpan Singapore teacher, funny beats in every mission, signs and NPC reactions; never at anyone's expense | building | 2026-12-08; am-learnux, am-story |
| P4 | Many more distinct people: 45–60 bodies plus per-person variation, no visible repeats nearby, a Singapore mix of ethnicities, ages and outfits | building | 2026-12-08; am-variety; only 16 bodies before |
| V3 | Photoreal streets: lighting and grade, real PBR materials, weathering, facade depth, emissive signs and night light pools, no artefacts; scaled by quality tier | building | 2026-12-08; am-realism; owner: '100 times more real looking' |
| P5 | Hawker food and shop goods: real-looking dishes, pots, woks and steam instead of coloured blocks; plainer shop interiors get proper detail | next | 2026-12-08; follow-up from am-shoppeople |
| D1 | Data-driven accuracy: wrong building heights (Chinatown Complex, Hong Lim, Blk 334, People's Park, Cecil), missing Pinnacle@Duxton and Tanjong Pagar Plaza blocks, 16 Chinese street names to check against the physical signs | next | 2026-12-08; am-data audit |

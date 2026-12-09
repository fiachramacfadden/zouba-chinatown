# Hyper-real ledger

The owner's bar, verbatim: "the minimum is hyper-realism. Everything needs to look hyper-realistic. Don't
downplay the hyper, and don't downplay the realistic." "This should apply across the board for everything
we do." "The very minimum bar is the latest Grand Theft Auto... 100x more ambitious."

This ledger makes that bar measurable for every element class a player sees. One row per class: how far it
is from a photograph today, who is working on it, what is worst about it, and which reference photos to judge
it against. It is regenerated from `docs/playbook/shots/audit/audit.json` by `python3 tools/audit/ledger.py`;
edit the JSON, not the table.

**Audit date:** 2026-12-09, on `am-hyperaudit` = `am-integrate3` + `am-integrate4` (the hero branches
`am-herocar`, `am-heroperson`, `am-heroshophouse`, `am-herotemple`, `am-herotrees`, `am-maxwell`, `am-yakun`,
`am-shopsigns`, `am-objects`, `am-vehicles`, `am-realism` are **not** merged into this build; their work is
not scored here, only listed as ownership). **{{N}} classes, mean score {{MEAN}} / 10, {{UNOWNED}} unowned.**
Nothing in the game reaches 5.

## How it was scored

- **Score 0-10** answers one question: put the game frame beside the photograph at the same framing; can a
  viewer tell which is which? 10 = cannot. 5 = must look for a few seconds. 3 = obvious at a glance but the
  thing is recognisable. 1 = a placeholder. 0 = absent. Scores were set harshly on purpose: a generous score
  hides work. A score is the worst of the frames that class appears in, not the best.
- **Captures:** `tools/audit/capture.mjs` with `tools/audit/views.audit*.json`, headless Chromium on
  SwiftShader (no GPU in this environment), tier `high`, 1280x800, no Google 3D tiles (fallback skyline).
  Eye height 1.7 m at street level, plus the closest the camera gets (five-foot ways, interiors, people at
  conversation distance, the chase camera on the player). SwiftShader matches GPU output for shading but
  is slow; nothing here depends on frame rate.
- **References:** the look-only photo sets on `refs-lookonly` (set2-set7, bus_*, taxi, police_car,
  lamp_post, traffic_light, owner). Photos are never committed; crops sit inside the sheets only.
- **Priority** = screen time (1-5) x closeness or screen share (1-5) x gap (10 - score). It ranks what a
  player notices most, longest, closest, and worst.
- **Owner** is the branch now in flight on that class. A class owned by a branch whose hero covers only one
  instance (for example `am-heroshophouse` building 71 Pagoda St) is still listed under it: the branch's
  method is meant to roll out to the rest. **UNOWNED** means nobody is on it.

## Sheets

One per class group under `docs/playbook/shots/audit/` (game left, photo middle, score and gaps right):
`sky_light`, `ground`, `facades`, `signs_decor`, `landmarks`, `green`, `furniture`, `vehicles`, `people`,
`food_interiors`, `distance_ui`, plus `seasonal` (CNY and wet test at night).

## Ranked ledger (highest priority first)

{{TABLE}}

## Cross-cutting findings (affect many rows)

1. **Emptiness is the biggest tell.** Streets, five-foot ways, stalls, roads and the food street are nearly
   empty of people, goods, vehicles and clutter compared with every dated photo. Density is a realism
   property in its own right; no branch owns it (rows: crowd density, traffic life, shop fronts, stalls,
   Food Street, five-foot-way dressing).
2. **Everything is clean.** No class has convincing wear: stains, chips, patched paint, algae, rust, gum,
   litter. Every hero brief must author wear from references, not noise.
3. **Light at night is far below the photos.** Night frames are grey; the photos are saturated with shopfront
   and lantern light. Owned by `am-realism`, but shop fronts and lanterns must emit for it to work.
4. **Wet mode shows nothing.** `?wet=1` and `__nightP.z = 1` gave frames we could not tell from dry ones (road,
   kerb, Pagoda St, day and night). Either the effect is too weak or it is not reaching these materials on this
   build; the rain brief starts by proving it on a GPU.
5. **Camera and collision disagree in arcades.** Several fixed views at street-centre coordinates landed inside
   five-foot-way columns or stall volumes (Amoy St, Club St, Maxwell stalls, souvenir shop display). A player's
   camera can do the same when it pulls in to 0.75 m.
6. **Flat black surfaces at close range**: the back of the bus-stop info panel renders as an untextured
   black rectangle filling a third of the frame from the footpath at (-5.3, 22.5) looking down.
7. **Built but not wired:** the hero kiosk, red lantern, potted kumquat, A-frame and hang sign, ground kit
   (drain grates, kerb bollards), bus-stop kit and signal lenses exist on `am-objects` but are not in the game,
   so the game still shows the old versions scored here.

## Ten hero briefs for the worst unowned classes

In `docs/playbook/hero_briefs/`, one element per run, each self-contained (references, measurements to
take, geometry, materials, levels of detail, opt-in switch, budgets, sheets, done criteria):

| # | Brief | Class |
|---|---|---|
| 1 | [shop_fronts.md](hero_briefs/shop_fronts.md) | Ground-floor shop fronts and see-in rooms |
| 2 | [traffic_life.md](hero_briefs/traffic_life.md) | Traffic life (density, flow, behaviour) |
| 3 | [crowd_density.md](hero_briefs/crowd_density.md) | Crowd density and behaviour |
| 4 | [plants.md](hero_briefs/plants.md) | Shrubs, flowerbeds and potted plants |
| 5 | [world_ui.md](hero_briefs/world_ui.md) | UI in the world |
| 6 | [birds_animals.md](hero_briefs/birds_animals.md) | Animals and birds |
| 7 | [walkin_shops.md](hero_briefs/walkin_shops.md) | Walk-in shops |
| 8 | [rain.md](hero_briefs/rain.md) | Rain, wet surfaces and standing water |
| 9 | [two_wheelers.md](hero_briefs/two_wheelers.md) | Motorcycles, scooters and bicycles |
| 10 | [food_street.md](hero_briefs/food_street.md) | Chinatown Food Street |

Next unowned after these: sky and clouds (105), facade services and overhead clutter (96), hands (80),
steam and smoke (81), distant skyline (80), festive garlands (64), civic buildings (64), Sri Mariamman (54),
Masjid Jamae (48).

## Re-running the audit

```sh
npm run build && ZB_OUT=out tools/gates/serve.sh start
export ZB_SOFTWARE_GL=1 ZB_CHROME=<chromium>
node tools/audit/capture.mjs out/audit/a/a tools/audit/views.audit.json
node tools/audit/capture.mjs out/audit/b/b tools/audit/views.audit2.json
ZB_QUERY="wet=1&season=cny&fair=1" node tools/audit/capture.mjs out/audit/c/c tools/audit/views.audit3.json
for g in sky_light ground facades signs_decor landmarks green furniture vehicles people food_interiors distance_ui seasonal; do
  AUDIT_RENDERS=out/audit AUDIT_REFS=/tmp/refs python3 tools/audit/sheet.py docs/playbook/shots/audit/audit.json $g docs/playbook/shots/audit/$g.jpg
done
python3 tools/audit/ledger.py
```

`capture.mjs` waits for the world, people, cars and batching to finish (about 4 minutes on SwiftShader), then
takes each view; a view can aim at a moving person or car (`track`), stand inside a walk-in room (`room`),
or compute its position in page JS (`pre`). Run one capture at a time on a 16 GB machine: two SwiftShader
pages at once ran out of memory. A class's score changes only with a new sheet beside the same reference.

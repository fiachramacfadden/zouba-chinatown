# Atmosphere: rain, air and the night's small lights

Branch `am-atmosphere` (cut from `am-realism`, with `am-heroground` merged). Opt-in: `?atmo=1` or
`localStorage['zb.atmo'] = '1'`; off by default, and with it off every shader and every frame is what
`am-realism` + `am-heroground` ship (the chunks are not even compiled in).

Code: `src/game/atmosphere/` (`state.ts`, `shading.ts`, `rain.ts`, `lights.ts`, `steam.ts`, `sources.ts`,
`index.ts`), hooks in `worldAO.ts` (shader install, glow streaks), `GameEngine.ts` (bake inputs, start, per-frame),
`renderPipeline.ts` (`ssrWet`), `ground/hero/game.ts` (planar mirror off). Tools: `tools/atmosphere/`.
Sheets: `docs/playbook/shots/atmosphere/`.

## Switches

| URL | Effect |
| --- | --- |
| `?atmo=1` | the whole atmosphere |
| `?rain=0..1` | pins the rain rate (1 = about 40 mm/h); the sky closes at once |
| `?wet=0..1` | pins film, soak and puddles (fixed wet street) |
| `?weather=rain` etc. | drives it like live NEA weather (`env/liveWeather.ts`) |
| `?atmoDry=k` | drying k times faster (look-dev) |
| `?atmoPlanar=1` | brings the hero ground's planar mirror back (A/B of the draw-call fix) |

Console: `__atmo.setRain(r)`, `__atmo.setWet(w)`, `__atmo.setState(film, soak, puddle)`, `__atmo.state()`,
`__atmo.stats()`.

## What it does

**Weather state** (`state.ts`). Rain rate, and what it leaves with its own time constants: *film* (gloss; builds in
about a minute, dries in 10-20 min of sun, twice as long at night), *soak* (darkening of porous surfaces; dries
more slowly, in patches), *puddles* (fill over about 10 min of moderate rain, last longest), *overcast* (closes in
before the rain, opens slowly after). Live NEA rain drives it unless pinned.

**Wet surfaces** (`shading.ts`, replaces worldAO's single-factor WET when on). Read from each material: porous
(rough dielectric: plaster, concrete, pavers, timber, cloth) darkens to 0.64 and glosses late to a smeared sheen
(roughness 0.33-0.42); sealed (smooth dielectric: glazed tile, glass, stone) hardly darkens and glosses at once;
metal and clear-coated paint (cars, poles, signs) bead (slightly glossier). Orientation and exposure from the
world height field: up-facing open ground takes the full rain; walls a streaked share below exposed ledges; under
the five-foot-way roof, an eave or an awning nothing. People, umbrellas and cars go through the same path, so
an umbrella's top and a car's roof are wet and its underside dry. Puddles fill the low spots by the puddle level
(the hero ground keeps its own authored basins and kerb channels). Drying is patchy (crowns first).

**Ripples**: rings from landing drops on standing water and a faint dimpling of the wet film (analytic normal,
medium and high), on every engine material and on the hero ground.

**Falling rain** (`rain.ts`): world-anchored streaks round the camera, each the 1/50 s exposure of a 2-3 mm drop
at 6.5-9 m/s (13-18 cm), slanted by the wind, at least 0.7 px wide with sub-pixel coverage in the alpha; none
under cover (height field). Lit by the sky by day and by the night light field at night (a drop crossing a lamp
pool or a shop's spill glints; in the dark gaps it vanishes). Splash crowns on open ground near the camera.
Drips from the edges of roofs over the five-foot ways and awnings (found on the GPU from the height field), which
keep dripping after the rain while the roofs are wet.

**Air**: the fog becomes extinction (1 - exp(-sigma d)); sigma 0.00055 /m on a humid day (about 5.5 km
visibility), 0.0008 at night, + 0.0038 x rain rate (about 700 m in a 40 mm/h downpour); in rain the fog turns the
grey-white of a rain veil by day and a warm grey holding the street's light at night. Overcast: the sun drops to
15 %, the sky becomes an even bright grey (rain photographs: sky luma 215-247), the open sky's light rises. Humid
glow round every lamp grows with the rain (`lampHaze.ts`, reused); halos round the stall bulbs. At night in rain:
soft cones under the nearest 40 street lamps and the beams of the nearest 12 cars' headlamps (light shafts),
broken by the falling streaks. Steam: wisps from the Maxwell stalls (two in three cooking stalls) and kopitiam
counters, lit by the stall light at night, and off the sunlit wet paving once the rain has stopped.

**Night light sources**: the Pagoda St market stalls' bulbs (104 stalls: a low pool under each canopy front and a
hot emissive card with a halo), about half of the 1 140 shop signboards as lightboxes (a coloured wash on the
paving in front), and the street lamps' heads, all baked into the existing night light field and the glow map
(no per-light cost at run time; the many-light method is the bake that `am-realism` already uses, extended).
Wet ground reflects the glow map as a streak drawn out towards the viewer (seven taps, longer on rougher ground),
so lamps, bulbs and lightboxes smear down wet asphalt the way they do in photographs. Shop interiors' spill is
`am-realism`'s room light field (reused, not duplicated). Christmas/CNY/Mid-Autumn decor stays date-driven
(`streetLanterns.ts`): nothing seasonal is added here.

## The draw-call fix

`am-heroground`'s wet mode drew the whole scene a second time into a planar mirror every frame while the street
was wet near a hero stretch (every draw call twice). With the atmosphere on, the mirror is not drawn: the
screen-space reflection pass (`am-realism`, high) also runs on medium while the street is wet (`ssrWet`): one
full-screen draw, no scene render, no extra draw calls. Low keeps the baked glow streaks only. The cost of SSR is
what it costs on high already; the loss is what is off screen (a facade above the frame top cannot be mirrored).

## Tiers

| | low | medium | high |
| --- | --- | --- | --- |
| rain streaks / splashes / drips | 1 500 / 300 / 0 (10 m) | 7 000 / 900 / 500 (16 m) | 14 000 / 1 600 / 900 (20 m) |
| ripples | off | on | on |
| reflections when wet | glow streaks | SSR + glow streaks | SSR + glow streaks |
| steam wisps | 0 | 260 | 520 |
| cones, beams, bulb cards | on | on | on |

Instance counts scale with the rain rate; nothing is drawn when it is dry except the bulb cards at night.

## Budgets

Memory: no textures. Instance buffers 0.3 MB (allocated at the high size on every tier). Draw calls: + 1 dry
(steam, by day only near cooking) or 1 at night (bulb cards), + 3 in rain (streaks, splashes, drips), + 2 at night
in rain (cones, beams). See the sheet for measured numbers.

## Measuring

```sh
npm run build && copy dist, dist-server to a frozen folder; serve with the no-key environment
ZB_URL=... ZB_SOFTWARE_GL=1 ZB_CHROME=<chromium> ZB_QUERY="heroGround=1&atmo=1" \
  node tools/atmosphere/capture.mjs out/atmo/a/a tools/atmosphere/views.atmo.json
python3 tools/atmosphere/sheet.py <sheet.json> docs/playbook/shots/atmosphere/<name>.jpg
```

On SwiftShader the engine's GPU warm-up never finishes (texture uploads are spread over frames, and a frame
takes 3-4 s), so the world AO and night-light bake that follows it never runs: no night field, no wet
parameters. `capture.mjs` calls the bake once after load. **This is also why the audit's wet captures showed
nothing**: `window.__nightP` did not exist in those runs, so `?wet=1` and `__nightP.z = 1` changed nothing.

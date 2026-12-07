# Terrain: how the relief reaches everything

The city is still **built flat**, at y = 0, exactly as before. When the build is complete, one pass sets the finished world onto the baked relief and switches the relief on for gameplay. After that, every query that asks "where is the floor?" includes it. Data and licences are in [DATA.md](DATA.md). Run the audit with `npx tsx scripts/terrain-audit.ts` (no browser; it writes [AUDIT.md](AUDIT.md)).

Add `?flat` to the URL to run without the relief, for an A/B comparison.

## Modules (`src/game/terrain/`)

| File | Role |
|---|---|
| `heightfield.ts` | Loads `public/data/terrain/chinatown_dtm.bin` and serves bilinear `heightAt`, `slopeAt` and `normalAt` (bare street level). All of them return 0 until the drape switches the relief on. Also provides a half-float `terrainTexture()` for shaders. |
| `plots.ts` | Every solid footprint becomes a level **plot** at its front-door height. That is the highest ground outside the edge facing the nearest road; a door on any other road is at most 45 cm below grade. So a row of shophouses steps down unit by unit. |
| `drape.ts` | `drapeWorld(scene)`: <br>• the footpath plane is rebuilt as a grid on the relief (`ground.ts`);<br>• small objects (up to 6 m) are lifted rigidly: poles by their centre, anything wider onto the lowest ground under them;<br>• instances are lifted one by one;<br>• larger meshes are displaced per vertex. Flat meshes are first subdivided to 2.5 m edges. Inside a plot, vertices go to the plot floor; building base vertices reach down to the ground on the low side, forming a plinth.<br>• Shaders that read world height get a `zbLift` correction.<br>Exports `liftAt` (plot floor, or ground). |
| `follow.ts` | `followTerrain(obj, {tilt})`: actors that are still placed flat (traffic, parked cars, buses, cops, strollers) are lifted each frame. Vehicles are pitched and rolled to the ground under a 4.4 × 1.7 m footprint. The follower can tell an owner's fresh flat write from its own last write, so nothing is lifted twice. |
| `steps.ts` | OSM `highway=steps` become stone flights of 15 cm risers on the graded ramp the bake made under them. |
| `probe.ts` | `window.__zbTerrain`: `heightAt`, `liftAt`, `normalAt`, `probe(r)` (float/burial report), and the drape stats. |
| `index.ts` | The public face. |

## Hook points, and every edit to a shared file

Other branches edit these files too. Each edit is small and marked `// terrain`.

### `src/game/singaporeWorld.ts`

1. **Imports:** `buildTerrainSteps, drapeWorld, liftAt, loadTerrain, registerPlotRing, setPlotRoads` from `./terrain`, and `installTerrainProbe` from `./terrain/probe`.
2. **`SingaporeCityResult`** gains `getLocalFloorY`. `getWalkableFloorY` is documented as including the relief.
3. **Floor functions:** the old `getWalkableFloorY` body is renamed `getLocalFloorY`, unchanged (0 on a carriageway, 0.12 on a footpath, Maxwell's 0.88 hall and its stairs). The new `getWalkableFloorY(x, z) = getLocalFloorY(x, z) + liftAt(x, z)`. `const terrainPromise = loadTerrain()` starts the fetch at build start.
4. **`registerBuildingPoly`** also calls `registerPlotRing(ring)`.
5. **After `fitRoadsToKerbs`:** `setPlotRoads(fit.roads)`.
6. **`readyPromise`** gets one more `.then` after the existing `.catch`. It awaits the heightfield, runs `drapeWorld(scene)`, builds the steps and installs the probe. If the file fails to load, the world stays flat and complete.
7. **The returned object** gets `getLocalFloorY`.

### `src/game/GameEngine.ts`

1. **Imports:** `heightAt, slopeAt, terrainActive, followTerrain, updateFollowers` from `./terrain`, and `terrainTexture, terrainTexInfo, onTerrainActive` from `./terrain/heightfield`.
2. **Tile clip relative to the relief:**
   - `patchTileMaterial` gets the uniforms `uZbTerr` and `uZbTerrInfo`. The fragment clip height becomes `vZbWorld.y - texture(uZbTerr, ...)`.
   - `tileVolumeClipped` adds `heightAt` to each texel's clip height and caches the result per `terrainActive()`. Field: `tileTerrSeen`.
   - `cullClippedTiles` does the same through its `clipH` and `boxClipped`, and requeues every tile when the relief switches on.
3. **Road tests:** the five "is this a road?" checks (`getWalkableFloorY(...) < 0.08` and `Math.abs(... - 0.12) > 0.3`) now call `getLocalFloorY`. They are in the NPC footpath search, the chat-pair placement, the stroller check, the traffic road check and `isRoadAt`.
4. **`followTerrain(...)`** is called right after each flat placement: strollers (spawn and per frame), parked cars (two spawn sites), traffic cars (spawn and per frame), buses, and the respawned parked car in the reset path.
5. **Drive host:** `floorY` becomes `getLocalFloorY + heightAt`, so wheels ride kerbs on the bare ground and never on a plot floor. It also gains `slopeAt`. Field: `_slope`.
6. **`updateCamera`:** calls `updateFollowers()` first, after every system has moved its actors this frame.
7. **`updateRigCamera`:** after the rig, the camera is clamped to at least 0.35 m above the walkable floor.

### `src/game/chaos.ts`

- Import `followTerrain`.
- `followTerrain(...)` after each flat placement: the police car on spawn, the police car per frame, and the officer on foot (two sites).

### `src/game/drive/carPhysics.ts`

- `PhysHost` gains an optional `slopeAt`.
- In `substep`, before yaw damping: gravity along the slope, −g·(∇h·forward). A car coasting with no pedal on a grade steeper than about 4 % creeps back; the brake or the handbrake holds it.

### `src/game/drive/driveController.ts`

- `DriveHost` gains an optional `slopeAt`.
- `attach` sets `group.userData.zbDriven`.
- `detach` clears it and calls `markOnTerrain(group)`.

### `src/game/streetscape.ts`

- `createStreetGround` tags its plane with `userData.zbGroundPlane = true`.

## What reads the relief, and through what

| Who | Through |
|---|---|
| Player, pedestrians, crowds, ragdolls, collectibles | `getWalkableFloorY` (ragdolls and chaos through `floorY`) |
| Driven car | Drive host `floorY` (local floor + `heightAt`) for heave, pitch and roll. Physics uses `slopeAt`. |
| Traffic, parked cars, buses, cops | `followTerrain`: `heightAt`, plus tilt from four contact points |
| Street furniture, signs, trees, stalls, landmarks, buildings, roads, kerbs, paint | `drapeWorld` (once) |
| Late-built static objects | `drapeLate(obj)`, which can be called by anyone who builds after the drape |
| Camera | Clamp above `getWalkableFloorY` |
| Google tiles | Clip relative to `terrainTexture` (shader) and `heightAt` (CPU cull) |

## Rebuilding the heightfield

```
pip install numpy pillow tifffile imagecodecs
python3 tools/terrain/bake_dtm.py --report   # writes the .bin and .json; previews in tools/terrain/.cache/preview
npx tsx scripts/terrain-audit.ts --strict    # must report 0 hard failures
```

## Visual check on a GPU machine

Install puppeteer-core with `npm i --no-save puppeteer-core`, then run:

```
URL=http://localhost:5173 CHROME=/path/to/chrome node tests/terrain_check.mjs
```

It saves screenshots looking up Ann Siang Hill from South Bridge Rd, of the Ann Siang Hill Park steps, up Club St, at Pearl's Hill, Duxton Plain and Erskine Rd, and of a car driven up Club St. It also runs the in-page float/burial probe at each view.

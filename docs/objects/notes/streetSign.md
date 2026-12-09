# 3. Street-name sign (`streetSign`): integration

The sign itself (proportions, typeface, sheet) is described in `docs/objects/REFS.md` section 3
and was corrected on the `am-signs` branch; it is not reworked here. This note only says how it
sits in the game.

## What it replaces, and where

Already wired in on this branch. `buildLtaFurniture()` in `src/game/ltaFurniture.ts` builds the
name plates at the end of its sign pass:

```ts
// src/game/ltaFurniture.ts, about line 1317
[SSIGN.en, SSIGN.cn].forEach((hh, bi) => (['body', 'cap'] as const).forEach((part, pi) =>
  addInstancedLods({ scene, obj: buildStreetSignPart(part, hh), matrices: bladeM[bi * 2 + pi],
    name: (_p, lod) => 'ltaNameBlade' + (bi ? 'Cn' : '') + (pi ? 'Cap' : '') + (lod === 1 ? '' : 'L' + lod) })));
addInstancedLods({ scene, obj: buildStreetSignPart('cleat', SSIGN.en), matrices: cleatM,
  name: (_p, lod) => 'ltaNameCleat' + (lod === 1 ? '' : 'L' + lod) });
```

On `origin/main`, `origin/am-integrate2`, `origin/am-props`, `origin/am-realism` and
`origin/am-facades` there is no `src/game/objects/` directory: those branches still draw the old
half-round blades from private geometry inside `ltaFurniture.ts` (`buildLtaFurniture()` starts at
line 671 on am-integrate2, am-realism and am-facades and at line 554 on am-props and main).
Merging this branch replaces that block; nothing else calls it.

## Signature

```ts
buildStreetSignPart(part: 'body' | 'cap' | 'cleat', h = SSIGN.en): DetailObject   // objects/streetSign.ts
streetNameFace(...)                                                              // ltaSignFaces.ts, the printed face
loadSignFonts(): Promise<void>                                                   // awaited by loadLtaFurnitureData()
```

A plate is `body` scaled along x to the name's length plus one `cap` (the free end); the `cleat`
part is the box holder. Faces come from the sign atlas, drawn only after Rosario has loaded.

## Cost

| Level | Per plate (body + cap) | Per holder | One sign (2 plates, 2 holders) | Samplers |
| --- | --- | --- | --- | --- |
| LOD 0 (to 10 m) | 374 | 636 | 2,020 | 4 |
| LOD 1 (to 36 m) | 178 | 108 | 572 | 3 |
| LOD 2 | 38 | 108 | 292 | 1 |

Textures: `ssign_a/n/o` at 512 (3 x 1.4 MB decoded with mips = 4.2 MB) plus the shared 256
powder-coat tile; the printed faces are in the existing sign atlas, which the sign pass already
owns.

## How many

`public/data/open/traffic_signs.json` (LTA DataMall) holds 1,347 signs in the map window, of which
220 are street-name signs (203 "Double-Sided, Non-Ethnic", 10 "Single-Sided, Non-Ethnic", 6
"Double-Sided, Ethnic", 1 "Single-Sided, Ethnic"; counted by the description field). The engine
drops those with no road name nearby or no clear spot (`skip(L, 'no street name')`), so the placed
number is at most 220; `stats.signFaces` and `stats.signPosts` report the real count at run time.
Upper bound for the whole map, every sign at the far level: 220 x 292 = 64,240 triangles in five
draw calls; a street's worth near the player (about 6 signs within 36 m) adds 6 x 572 = 3,432.
The far holder (108 triangles, the same mesh as LOD 1) is the obvious saving if one is needed.

## Collision and knock-over

The post is the collider (`solidSquare(px, pz, 0.08, 'lta:sign')`). The plates and holders are in
`POLE_ATTACHMENTS` in `src/game/props/propCatalog.ts` with their `L0` and `L2` names, so they
fall with a knocked-over post at every level. Nothing to add.

## Night

No light of its own; `setNight()` is a no-op. The sign face is retro-reflective in life; the
game's sign atlas material handles its night look (`setStreetSignsNight()` in `streetSigns.ts` is
for shop signs, not these).

## Blockers

None. Not yet seen in the running game on a GPU (the sheet says so).

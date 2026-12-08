# Character sources: licence notes (checked 2026-12-08)

Research for a more realistic crowd. Nothing here ships today: the crowd stays on Microsoft Rocketbox (MIT), with
close-up 2048 px maps (`public/models/rbhd`, `tools/rocketbox-hd.py`). Keep these notes so a later upgrade
does not have to redo the licence work. Re-read each licence page before using anything from it.

## Bake-off result

Three pipelines were rendered in the game at the same spot and framing (shipped Rocketbox, Rocketbox with
2048 px maps, and MakeHuman bodies bound to the Rocketbox skeleton). The owner preferred the shipped Rocketbox
faces. MakeHuman faces read as doll-like (hard hairline, flat eyes) and its tudung as a cap, so it was dropped.
Rocketbox with sharper maps was kept, on the condition that no face or outfit changes.

## Sources

| Source | Licence | Verdict |
|---|---|---|
| Microsoft Rocketbox, https://github.com/microsoft/Microsoft-Rocketbox | MIT | In use. Archived repo; the original 2048 px TGAs give the close-up maps. Headbox (the face blendshape tool) has no licence: do not use it. |
| MakeHuman / MPFB2, https://github.com/makehumancommunity/mpfb2 (LICENSE.md), https://static.makehumancommunity.org/about/license.html, https://static.makehumancommunity.org/assets/assetpacks.html | Base mesh, targets, rig, weights and the system assets pack: CC0. Exported characters: no claim by MakeHuman. | Usable. Community packs are mixed: Skins01/02, Eyebrows01, Eyelashes01, Dress01, Shirts01, Pants01, Shoes01 and Skirts01 are CC0; Hair02 (Elvaerwyn), Shirts03, Shoes02, Pants02 and Pants03 are CC-BY with the named author credited (the packs do not state a CC-BY version). Each asset's .mhclo header names its author and licence. Quality without hand work falls short of Rocketbox faces. |
| Epic MetaHuman, https://www.metahuman.com/en-US/license (read via the Wayback Machine, capture of 2026-10-25) | MetaHuman licence: may be used in any engine or software as "Non-Engine Products"; no royalty; an Unreal Engine seat licence is needed above US$1M revenue; no AI training. | Allowed but impractical for a web game: no glTF export (DCC export is .dna for Maya/Houdini) and the face rig is RigLogic with about 713 joints; LOD0 face about 24k vertices. The live EULA page could not be read, so check it again before use. |
| Adobe Mixamo | Royalty-free in games; raw character files may not be redistributed | Not usable: a web build ships the GLB as a public file. Characters are stylised. |
| Renderpeople | Site licence §4.3b forbids making 3D data extractable | Not usable. Its free Sketchfab CC-BY uploads are scans of identifiable real people. |
| Sketchfab | Per model | No realistic CC0 humans found. Avoid models built from DAZ, Character Creator or FaceGen. |
| Quaternius | CC0 | Licence fine, style stylised. |
| Poly Haven | CC0 | No people. |
| VALID avatars (MIT), glTF conversions at c-frame/valid-avatars-glb (MIT) | MIT | Licence fine; 2016-era quality, no elders, no hijab or dresses. |
| Reallusion (Character Creator), Daz 3D | Content EULAs forbid redistribution in a web build | Not usable. |
| SMPL / SMPL-X | Non-commercial | Not usable. |
| MB-Lab | AGPL | Not usable. |
| Ready Player Me | Service shut down January 2026 | Not usable for new work. |
| CharMorph | Mixed; its CC-BY bases are usable with credit | Possible, not evaluated further. |
| VRoid | Anime style | Off style. |

Rules for any future source: generic, original characters only (no real person's likeness, no scans of
identifiable people, no celebrity models); modest everyday Singapore clothes; log every asset with its licence
in `public/data/open/SOURCES.md` and `CREDITS.md`; never derive anything from Google Maps, Street View or 3D Tiles.

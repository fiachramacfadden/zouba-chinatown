# Character sources: licence notes (checked 2026-12-08)

Research for a more realistic crowd. The crowd stays on Microsoft Rocketbox (MIT), with close-up 2048 px maps
(`public/models/rbhd`, `tools/rocketbox-hd.py`), and from 2026-12-08 the wider crowd: 44 more Rocketbox people
(60 bodies in all, `public/models/rb/x`, `tools/rocketbox-crowd.py`, see below). Keep these notes so a later upgrade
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

## The wider crowd (2026-12-08)

Rocketbox has 115 adults (Adults and Professions) and four children, all MIT. 44 more were converted with the
same pipeline as the first sixteen, so they share the rig, scale, animations and look:

- Bodies: Female_Adult_01, 02, 09, 10, 12, 13, 14, 15; Male_Adult_01, 03, 06, 08, 12, 14, 20; Business_Female_02, 04; Business_Male_01, 05, 07; Construction_Male_07, 08; Medical_Female_01; Medical_Male_01; Sports_Female_02; Sports_Male_04; Wood_Male_01; Female_Child_01, 02; Male_Child_01, 02.
- Faces worn on other bodies: Business_Male_02, Business_Male_06, Male_Adult_09, Male_Adult_10, Male_Adult_15, Male_Adult_17, Police_Male_01, Female_Adult_03, Female_Adult_05, Female_Adult_12, Business_Female_01, Business_Female_03, Business_Female_04, Chef_Female_01, Medical_Female_01, Medical_Female_02, Sports_Female_02. Rocketbox has about ten faces that read as Chinese, four as Malay and
  three as Indian; pairing them with different bodies, and carrying each face's skin tone onto its body, gives
  many more distinct Singaporeans than the avatars alone. Three brunette European faces re-toned darker read as
  Indian women, for whom Rocketbox has no face of its own.
- Children: Female_Child_01, Female_Child_02 (in a headscarf), Male_Child_01, Male_Child_02. No East or South Asian
  child exists in the set, so children walk beside European, Malay and African parents only. Cars never knock a
  child down (the car stops, the child startles).
- Not used: Male_Adult_19 and 21 (Gulf dress) and Female_Adult_16 (burqa), rare in Singapore; firefighter,
  military, pilot and SWAT uniforms; swimwear; avatars whose head mesh carries a helmet or cap (the face texture
  of another avatar cannot go on them).

Per person on top of the body (`src/game/crowdCatalog.ts`): clothing colours from a palette for the garment,
hair colour by age and ethnicity, headscarf colour, height and build, glasses, backpacks and delivery boxes,
and the existing props (phones, totes, market bags, umbrellas, trolleys). A picker chooses ethnicity, then age group, then
the least-used body, and never repeats a body in the same colours within 40 m. The mix (`CROWD_MIX`, `AGE_MIX`) is
calibrated on the Singapore Census of Population 2020 for the Chinatown subzone (Department of Statistics; residents:
Chinese 81.4%, Malay 9.0%, Indian 7.0%, others 2.6%; 26% aged 65 and over), blended with tourists (25%) and CBD
office workers (15%): about 66% Chinese, 8% Malay, 10% Indian, 12% European, 2% Eurasian, 2% African, and a
quarter of the adults elderly.

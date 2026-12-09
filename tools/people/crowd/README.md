# Street crowd from MakeHuman bodies

Builds the people who walk the streets (`public/models/mh/*.glb`) from recipes, with no hand editing:

1. `gen_recipes.py` writes `recipes/*.json` from the roster in that file. Each recipe sets who the person is (sex,
   ethnicity, age, roles), the MakeHuman phenotype, skin, hair and hair colour, and the clothes, with an optional
   tint and woven pattern (stripes, checks) per garment.
2. `bl_build.py` runs in Blender with the MPFB2 extension:
   - it builds the human and applies the shape and the clothes' delete masks;
   - it removes skin hidden under clothes and colours the scalp under the hair;
   - it bakes one colour, occlusion and normal atlas per person, plus a hair atlas;
   - it decimates to the recipe's triangle budget and exports the mesh and its skin weights.
3. `assemble.py` writes the game GLB without Blender:
   - it fits the crowd's shared skeleton (the Rocketbox biped, so every crowd clip drives the body unchanged) to
     the MakeHuman joints and maps the weights;
   - it writes WebP textures and the recolour mask (R top, G bottom);
   - it compresses with gltfpack (meshopt).
4. `build_all.py` runs both for every recipe that changed and writes `src/game/people/crowd/mhCrowd.gen.ts`.
   - It refuses any asset whose own files do not state CC0 or CC-BY (`licences.py`).
   - It writes `CREDITS.tsv` (asset, licence, author) for the credits.

Setup (once):

- Blender 4.2 or later, plus MPFB2 2.0.x installed as an extension in a separate profile (`BLENDER_USER_RESOURCES`).
- The MakeHuman system assets and community asset packs unpacked into that profile's `mpfb/data`.

Environment variables: `BLENDER`, `BLENDER_USER_RESOURCES`, `PEOPLE_WORK` (scratch outputs, default `out/people`) and
`GLTFPACK`. Blender runs one person at a time on six threads; a person takes about 15 s.

    python3 tools/people/crowd/gen_recipes.py
    python3 tools/people/crowd/build_all.py            # or: build_all.py mh_cf_auntie,mh_cm_child  [--force]
    npm run textures                                   # KTX2 copies of the GLB images

In the game the street crowd is opt-in: `?people=mh` (or `localStorage zb.people = 'mh'`); the Rocketbox crowd stays the default until this one is judged more realistic.

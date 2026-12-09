# Hero person: how she is built, and how to build the rest of the cast

One named person, the auntie, is built to be looked at from conversation distance (1.5 m) down to a face close-up
at 40 cm. Everything is made by code from one freely licensed base mesh; nothing is sculpted or painted by hand,
so a second person is a second recipe file, not a second month. This document is the method, the numbers, what is
still wrong, and the plan for a cast and a crowd.

Sheets (each with numbers and an honest "still differs from a photograph" list): `docs/people/shots/hero/`.
Third pass (2026-12-09): `hero_skin`, `hero_hair`, `hero_clothes`, `hero_inscene`, `hero_lods` and `hero_eyes` were
re-shot from the current build, each with a score out of 10 and the gap to 10. `hero_anatomy`, `hero_motion` and
`hero_things` are from the second pass (older face, older hair, the neck cord still drawn) and are kept only for
what they measure; the far card was re-baked.
Workshop and commands: `tools/people/README.md`. Reference photographs looked at: `docs/people/REFS.md`.
Stage notes written while building: `notes_clothes.md`, `notes_props.md`, `notes_motion.md` in this folder.

## The parts, and what makes each

| Part | Built by | Loaded by | What it is |
| --- | --- | --- | --- |
| Shape | `tools/people/hero/build_body.py`, `characters/<name>.py`, `sculpt.py`, `landmarks.py` | `heroPerson.ts` | MakeHuman's CC0 base mesh, morphed by its own sliders, then an age sculpt placed from facial landmarks; bound to the crowd's skeleton; head subdivided twice, body once |
| Skin | `build_skin.py`, `skin.py`, `bake.py`, `native/hero_native.c` | `heroSkin.ts` | Albedo, normal and a packed map per atlas, every feature placed in millimetres on the surface; skin shader |
| Eyes | `build_eyes.py`; lashes, tear line, caruncle in `build_body.py` (`eye_parts`) | `heroEyes.ts` | Eyeball with a cornea bulge, painted iris and sclera, refraction in the shader, lids' shade from the lid edges a camera sees |
| Hair | `build_hair.py` | `heroHair.ts` | Locks grown over the scalp as strand cards, a close cap under them, hair shader |
| Clothes | `build_clothes.py`, `cloth*.py`, `native/cloth.c` | `heroClothes.ts` | Garments cut from the base mesh's body-suit helper, draped by a position-based solver, sewn details as strips |
| Things | `build_props.py`, `props_geo.py` | `heroProps.ts` | Glasses on a cord (worn or hanging), woven market bag with shopping on a pendulum, coin purse |
| Life | (none: all runtime) | `heroLife.ts`, `heroGait.ts`, `heroSpeech.ts` | Breath, blinks, gaze, moods, speech from pinyin, measured gait with a foot lock |
| Levels | `build_lods.py`, `tools/people/impostor.py` | `heroLod.ts` | Texture tiers, the welded crowd level, the eight-view far card |

Build order for a new or changed person (about 25 minutes on four cores, no GPU):

```sh
export HERO_MH=~/mpfb2/src/mpfb/data            # the CC0 base mesh data, see tools/people/README.md
N=auntie
python3 tools/people/hero/build_body.py $N       # shape, rig, expression shapes, lashes      (20 s)
python3 tools/people/hero/build_clothes.py $N    # needs the body                             (2-3 min)
python3 tools/people/hero/build_body.py $N       # again: now the skin under the clothes is left out
python3 tools/people/hero/build_eyes.py $N       # eye texture                                (5 s)
python3 tools/people/hero/build_skin.py $N --res 4096   # head 2048 x 4096, body 2048 x 2048  (8 min)
python3 tools/people/hero/build_lods.py $N       # half and quarter size skin maps
python3 tools/people/hero/build_hair.py $N       # fits the head                              (40 s)
python3 tools/people/hero/build_props.py $N      # fits nose, ears, chest, hands              (1 min)
python3 tools/people/impostor.py shots $N && node tools/people/capture.mjs impostor && python3 tools/people/impostor.py pack $N
```

Anything that changes the head's shape means hair, glasses and the head bake again; anything that changes the body
means clothes, props and the body bake again.

## 1. Shape

* **Base.** MakeHuman / MPFB2 `hm08` (CC0): 13,378 quads of body, plus helper geometry that follows every morph
  (a body suit, teeth, tongue, eye spheres, joint markers). `mhlib.py` reads it and applies the macro sliders
  (age, weight, muscle, proportions, ethnicity mix) and detail targets exactly as MakeHuman does. A character
  file is a list of slider values: `MACRO`, `DETAILS`.
* **Rig.** The crowd's skeleton (the Rocketbox biped: same bone names and rest orientations) is fitted to the
  base mesh's joint markers, so every crowd clip drives a hero unchanged. Skin weights are MakeHuman's default
  weights summed onto the crowd's bones. Two extra bones carry the eyeballs.
* **Expressions.** MakeHuman's expression units become glTF morph targets with normal deltas (`EXPR` in
  `build_body.py`): 30 shapes including one-sided smiles. `REST` in the character file is the face she holds when
  nothing is asked of her (relaxed lids, lips together, a trace of a smile).
* **Age sculpt** (`sculpt.py`). The sliders alone give a smooth young face at any age setting. The forms an older
  face has are added as displacement fields placed from landmarks: nasolabial fold with the cheek hanging over
  it, marionette line, jowl and the hollow in front of it, bag over the tear trough, the hooded upper lid and
  dropped outer brow, hollow temple, loose skin under the chin, and a slow one-millimetre asymmetry. Each has a
  strength in the character file (`SCULPT`), 0 to 1, so a younger or older person is the same code.
* **Landmarks** (`landmarks.py`). Canthi, lid margins, lip line, nose tip and wings, nasion, glabella, chin,
  brows, ears, hairline are read off the mesh by topology and geometry. The sculpt, the skin bake, the hair and
  the glasses all place themselves from these, so they follow any face. **Print them and check them against
  the face before trusting anything built on them**: the nose wing was once taken as the widest vertex in a
  search box and landed 12 mm out on the cheek, so every fold that starts at the wing was placed too wide and
  the face read as a mask for two passes. It is now found where the surface falls away fastest from the wing.
* **Forms a face has that sliders do not give** (third pass, all in `sculpt.py`, each with a strength): the
  alar crease and the wing swelling inside it; the philtrum's two columns and gutter; the upper lip's rolled
  edge and bow, its tubercle, the lower lip's two lobes, the hollow over the chin; the chin's pad; and five
  definite skews (the nose leans, one mouth corner and one brow sit lower, the jaw is fuller on one side, one
  cheek has dropped further), chosen by the seed, on top of the slow millimetre drift. Narrow forms are laid on
  the surface before they are measured (`_curve(..., snap=True)`).
* **Resting face.** A held smile shape reads as a smirk. The resting face is the neutral mouth, lips just
  closed, lids a little relaxed; warmth comes from the eyes and the life code.
* **Levels.** The hero head is the base subdivided twice (131,200 triangles), the body once; the near level is one
  subdivision lower. The head's edge is put exactly on the body's coarser edge, takes the body's bone weights
  there, and no expression reaches it: the neck is watertight in every pose.
* **Hidden skin.** Faces completely under the clothes (with a margin) are left out of the body mesh.

## 2. Skin

The bake works per texel in 3D: every texel knows its position on the surface, so a pore is 0.1 mm wide whatever
the texture size or the stretch of the UVs, and a seam cannot show because both sides evaluate the same function
of position.

* **Atlases.** The head has its own 1:2 atlas, warped about the nose so the face gets about twice the texel
  density of the scalp (8.8 texels per millimetre at the median, more on the nose). The skin that shows below
  the head (neck and top of the chest, arms, hands, shins, feet) is repacked into a body atlas; hands get 1.5
  times the density of arms.
* **Colour** is two pigments, not a paint colour: melanin and haemoglobin amounts per texel through their
  absorption per channel, on a pale dermis. The character gives one target tone; the recipe adds what skin has:
  mottling at four scales, darker round the eyes and mouth corners, paler under the chin, melasma over the
  cheekbones, age spots (irregular blobs, counts and sizes from age and sun), freckles, moles, flush on cheeks,
  nose and ears, thread veins, the blue of thin skin under the eye, lips, a darker scalp peppered with follicles
  under the hair. The body adds sun on the outer arms and backs of the hands, pale palms and soles, veins on the
  hands and feet, knuckles, nails. The body bake is matched to the head's colour at the neck.
* **Pigment swings are compressed** about the tone (power 0.55 in linear light). Uncompressed, cheeks and
  patches came out a saturated orange. The check is a number: in the dated Pagoda St photograph (2025-02-24)
  shaded skin keeps about 0.4 of its red in blue; the first bakes kept 0.1.
* **Moles are placed by rule and painted as pigment**, not as more of the skin's melanin (which is orange):
  outer cheek, beside the chin, the jaw in front of the ear, one pale flat mark at the temple; never mirrored,
  never on a fold line. `SKIN['moles']` in the character file overrides the draw.
* **Lines branch and vary.** A third of the fine lines fork at 30 to 60 degrees; depth varies along a line and
  from line to line by a factor of several; forehead rows tilt, sag and step. Cheek pores are stretched down
  and outward with age; the chin is pebbled.
* **Relief** goes into the normal map: named creases as curves on the surface (nasolabial, marionette, crow's
  feet, lid creases, forehead rows, glabella, neck rings); fine lines grown as thousands of short strokes along
  each region's own direction (across the forehead, round the eye, radially from the mouth, round the limbs,
  across the knuckles); about 60,000 pores on the head placed with an even spread, larger on the nose and inner
  cheeks; soft lumps. Brows are hairs grown the same way and drawn into the albedo.
* **Packed map.** R ambient occlusion and B thinness come from rays cast inside the mesh (a small BVH in C);
  G roughness and A specular level are per zone (oilier T-zone, drier neck, wet lips, cavities dulled).
* **Shader** (`heroSkin.ts`, a patched MeshPhysicalMaterial, one pass, four textures of its own):
  diffuse light taken with softened normals, red softest; wrap past the terminator with the wrapped part tinted;
  red shadow edges; light through thin parts from behind; two specular lobes; the wrap width follows how
  tightly the surface turns (screen-space curvature: wide on a nose or ear, narrow on a cheek), and is shut
  off where the form as a whole faces away from the light; sky and bounce light come back a little redder; the micro-relief (furrows a third
  of a millimetre apart) as a tiling normal map laid over the body in its rest pose by three projections, so it
  has true scale everywhere; roughness raised where relief is finer than the pixel; sheen for the vellus rim.

## 3. Eyes

* One eyeball per eye bone with a real cornea bulge (`heroEyes.ts`). The shader refracts the view ray at the
  cornea and looks the iris up where the ray lands, so the iris sits at depth and swims correctly as she turns.
  The iris is lit as a shallow bowl (the side away from the light is the bright one); the white wraps light
  softly; the cornea is a tight highlight and mirrors the sky.
* The texture is painted by code (`build_eyes.py`): radial fibres at three scales, collarette, crypts, furrows,
  limbal darkening, an arcus that grows with age; the white with yellowing toward the corners and branching veins.
* The lids shade the eyeball from the lid edges as a camera sees them (found by casting rays at the resting
  face: on an older, hooded lid these are several millimetres from the mesh's own margin). Lashes are tapered
  three-sided tubes rooted on those edges; the tear line is a wet bead on the lower lid; a caruncle fills the
  inner corner. All of them ride the lids' expression shapes.
* Pupil size, gaze, convergence and lid following are driven by the life code.

## 4. Hair

Short permed hair fails in a particular way: identical coils standing off the head read as a scouring pad.
What a head of set curls has instead, and what `build_hair.py` now grows:

| Layer | Count (hero / near) | What it is for |
| --- | --- | --- |
| locks | 2,400 / 720, two crossed ribbons each at the hero level | The mass. Curl radius, pitch, handedness and flatness vary by lock and by region (rollers differ; the back has been slept on); a third are waves lying on the head; the curl opens toward the tip; the fringe is swept to one side |
| flyaways | 240 / 72 single hairs | Hairs that leave an outer lock and arc away |
| frizz | 1,100 / 330 short kinked hairs | The halo against a light |
| baby hairs | 950 / 285 | The whole hairline (forehead, temples, in front of the ear, nape) as hairs, so the edge is not the edge of a shape |
| cap | the scalp's triangles pushed out | Solid hair under the locks, fading raggedly to nothing at the hairline |
| brows | about 300 hairs a side | Real hairs on the brow, riding the face's expression shapes (in the body file) |
| fuzz | 9,000, hero level only | Pale fine hairs on cheeks, lip and jaw: seen only against a light, blended (never written to depth) |

* **Exposure.** Every card vertex stores how exposed it is (within a patch of the head, the share of hair
  lying further out). The shader darkens buried hair: that is the shadow of hair on hair, with no shadow map.
* **Grey reads when it is laid by lock**: streaks of whole locks at the temples and front hairline, a sprinkle
  elsewhere, and a regrowth band next to the scalp. Grey strand by strand is invisible at 2 m.
* **Atlas**: 2048 x 1024, eight strips (three lock variants, a wispy lock, the cap, one hair, a few hairs).
  Single hairs twist along their length so they never present only their edge.
* **Shader**: fibre direction from the atlas, two shifted highlights (kept dull: set hair is not glossy),
  volume shading, exposure, light from behind coming through the outer hairs, hashed alpha.
* **Small on screen**, a lock's hairs cannot be told apart: hashed one by one they read as wire wool, drawn solid
  the ribbon reads as a shaving of plastic. Past that point (from the atlas's footprint on screen) each lock is
  drawn as a soft tuft, dense along its middle and thinning to both edges and the tip. Check hair at the game's
  own pixel density (a 1600 x 1000 frame at 1.6 m), not only in close-ups. Open: the grey streaks merge into the
  dark at that size.
* Straight, wavy and long hair are the same code with a large pitch and no winding.

## 5. Clothes and things

See `notes_clothes.md` and `notes_props.md`. Cloth moves at run time in two cheap ways (`heroClothes.ts`):
free ends (blouse hem, sleeve ends, trouser hems) hang from five damped springs, each vertex weighted by how
free it is; and the slacks crease behind a bending knee and across a lifting hip by a displacement laid over
the bind pose, scaled by the joint's angle. Hands are kept out of the trouser cloth by turning the upper arm
outward by just enough. No extra draws or textures. In short, for the build: garments are cut from the base mesh's body-suit helper
(which follows every body), given a loose rest shape, draped over the body by a position-based solver in C, and
skinned to the same bones; hems, plackets, collars and buttons are strips sewn onto the draped surface; prints
and weaves are painted by code. The same code cuts a shirt, a dress, shorts or a uniform from different cut lines.
Glasses are fitted from the nose bridge and ear landmarks; the bag hangs from the hand on a damped pendulum that
is kept off the leg.

## 6. Life

See `notes_motion.md`. The crowd's clips play on her skeleton; on top of them the life code adds breath, blinks,
gaze with the head following, moods, and speech from pinyin. The walk was measured on her legs: as recorded the
planted foot wanders 65 mm per stance; with the foot lock it is 2 mm, at 1.00 m/s for her stride.

## 7. Levels of detail, and what each costs

Same body, same clothes, same bag at every level: only detail changes. Numbers are for the auntie with everything
on; texture megabytes are uncompressed on the GPU with mip maps (the files on disk are WebP and far smaller).

| Level | For | Triangles | Draws | Own textures | GPU textures | Geometry on the GPU |
| --- | --- | --- | --- | --- | --- | --- |
| 0 hero | conversation, photo mode | 767,432 | 34 | 22 | 305 MB | 107 MB |
| 1 near | within about 6 m | 176,818 | 33 | 22 | 106 MB | 21 MB |
| 2 crowd | to about 25 m | 57,810 | 28 | 18 | 71 MB | 3 MB (made from the near level at load) |
| 3 far | beyond | 2 | 1 | 1 | 5 MB | 0 |

Measured in the workshop on 2026-12-09 after the third pass (`out/hero/lods/stats.json`). The third pass made
the hero level heavier: hair went from 127,716 to 203,128 triangles (crossed ribbons and single hairs), and
brows and fuzz added 60,840. These are a named character's numbers, far over what a crowd body may cost: the
budgets a crowd can afford are in "Adopting this for the crowd bodies" below.

* The hero level loads only when asked for (`loadHero({ lod: 0 })`): a conversation or photo mode. It is not
  part of any streaming set. On the game's budgets (low 1.2 GB, medium 2.5 GB, high 4 GB) one hero-level person
  fits the high tier with room; the medium tier should cap named people at the near level and the low tier at
  the crowd level. Two hero-level people at once (a two-shot) is the practical ceiling on high.
* No material has more than 4 textures of its own (the limit given is 5).
* What is not done: the crowd level is welded at load time, not authored, and at about 57,810 triangles in 28 draws is
  several times a crowd body; it has no expression shapes (the resting face is baked in). The far card is lit
  once, by a neutral top light, and tinted by the game for time of day; it does not walk.

## Opt-in use from the game

```ts
import { loadHero } from './people/hero/heroPerson';
const auntie = await loadHero({ name: 'auntie', lod: 1 });   // nothing is fetched before this call
scene.add(auntie.group);
auntie.play('walk');                                          // any crowd clip
auntie.group.position.z += auntie.life!.walkSpeed('walk') * dt;
auntie.life!.lookAt(playerHead, { face: true });
auntie.life!.say('ni3 hao3, chi1 bao3 le ma?');
auntie.update(dt);
```

`loadHeroImpostor(name)` in `heroLod.ts` gives the far card. Switching level is loading another level and
swapping groups; the skeleton and clip time carry over by name. Nothing in the game imports these files yet.

## Building the rest of the cast

A person is `tools/people/hero/characters/<name>.py`. The auntie's file is the template; each block is a set of
numbers, and nothing else is per person.

| Block | Varies | Examples |
| --- | --- | --- |
| `STATURE`, `MACRO` | sex, age, build, height, ethnicity mix of the base | uncle: gender 1, age 0.78, weight 0.62; student: age 0.42, weight 0.45; child: age 0.25 |
| `DETAILS` | face and body shape targets | wider jaw, higher nose bridge, deeper-set eyes, fuller lips |
| `SCULPT` | age forms, 0 to 1 | student: all near 0 except asymmetry; office worker: 0.25; uncle: 0.8 with more jowl |
| `SKIN` | tone (one sRGB colour), age, sun, oil, flush, seed | Malay and Indian Singaporeans: tone and a higher melanin share of variation; a hawker: more sun and oil |
| `EYES` | iris colour, age | |
| `HAIR` | locks, length, curl, pitch, width, grey, fringe | uncle: short, straight, thin on top (a density map by region is the one thing to add); student: long and straight |
| `REST` | resting face | |
| outfit | cut lines, ease, fabric, print | singlet and shorts; office shirt and trousers; school uniform; baju kurung; sari blouse and drape (a new garment type) |
| things | which, and where they hang | phone, umbrella, backpack, lanyard |

What the code still needs for a wider cast, in order: a beard and stubble pass (the brow code, on the jaw);
scalp density maps for balding; a tudung and a turban as garments; children's proportions checked against the
rig (the crowd skeleton is an adult's); skin recipes checked on darker tones (the pigment model is general, the
lighting was only judged on one tone); and real close portraits to judge against, which the build machine
could not open.

## A crowd of sixty or more distinct people

Building sixty people at this level by hand is out of the question; generating them is not, because a person is
numbers. The plan:

1. **A generator** (`characters/generate.py`, to write): draws a character file from distributions conditioned on
   a few labels (sex, age band, ethnicity, build, trade). Slider correlations come from the base mesh's own macro
   system; skin tone, hair and outfit come from tables written for Singapore's Chinatown (who is on the street at
   which hour is already in the game's crowd schedule).
2. **Fourteen bodies, sixty people.** Bake about 14 body shapes (the expensive part: clothes drape and body
   skin), and give each several heads, skins, hairstyles and outfits. Heads are the cheap, distinctive part:
   a head bake is 6 minutes and a head is what tells people apart at 5 m.
3. **Levels.** Only named characters get a hero level. The crowd uses the near level within 6 m (two or three
   people at once), the crowd level to 25 m, cards beyond. For the crowd level to be affordable the welding must
   become an authored 8,000 triangle mesh with one 1024 atlas baked from the near level (a render-to-texture
   bake in the workshop): 60 people then cost about 60 x 5 MB of textures and 480,000 triangles if all were
   in view, which they never are.
4. **Budget check before any of it ships**: the game's memory gate on each tier with 12 near, 40 crowd and
   the rest cards, and a frame-time gate on the medium tier.
5. **Variety checks**: a contact sheet of all sixty at 3 m and at 15 m beside the street photographs, looked at
   for repeats, for anything that reads as a caricature, and for whether the mix looks like the street.

## Putting a person in the real street

`window.__zbHero.place({ name, x, z, heading, lod, clip })` (`heroDev.ts`) stands a hero in the live game; nothing
loads until it is called. `tools/people/ingame.mjs` photographs her there with the game's own sun, shadow box,
sky-visibility field, light volumes, occlusion and grade. Lessons from the first frames:

* A material that replaces three.js lighting chunks must take them from `THREE.ShaderChunk` at compile time:
  the game appends its world occlusion and light volumes to those chunks, and she then receives them free.
* The game's shadow map is too coarse to shade a face from its own head, so anything that lets light creep
  round a form must be shut off by the form's own facing, not by the shadow map.
* Hashed-alpha hairs write depth; the occlusion pass rings each in black. Sparse fine hair is blended instead.
* Judge tone by numbers against a dated photograph of the same street: sunlit paving, shaded paving, shaded
  skin (R, G, B and the blue-to-red ratio).

## Adopting this for the crowd bodies (branch `am-crowds`)

The crowd draws 40 / 120 / 250 full bodies by tier (low / medium / high) out to 45 / 65 / 110 m, so a crowd
body must cost what a Rocketbox body costs. Two levels are specified here. **Status: specification with
measured parts; neither level has been built for a second person or run in the crowd.**

### Near level (inside about 6 m; at most 6 on low, 12 on medium and high)

| | Budget | What carries over from the hero |
| --- | --- | --- |
| Triangles | 60,000 (the hero's near level is about 150,000: cloth must drop to 20,000, hair to 15,000) | Face forms in geometry at one subdivision; brow hairs (2,500 triangles); lashes |
| Draws | 12 | head, body, eyes x2, mouth, hair, brows, 3 cloth, shoes, one carried thing |
| Textures | 30 MB on the GPU: head 1024 x 2048 albedo + normal, 512 x 1024 packed; body and cloth at 1024 | Skin shader as it is (one pass, 4 textures of its own) |
| Per frame | 5 springs, 4 joint angles, hands-clear, blink and gaze | `clothMotion`, `handsClear`, `HeroLife` |

### Crowd level (6 m to the tier's people distance)

| | Budget | How |
| --- | --- | --- |
| Triangles | 12,000 | Authored by decimating the near level offline to targets per part (head 2,500, body 3,500, cloth 4,000, hair 2,000), not welded at load |
| Draws | 3 (skin, cloth, hair) | One 1024 albedo and one 512 normal per draw, baked from the near level in the workshop (render to texture); about 7 MB a person |
| Face | resting face baked in, no shapes | Blink by a lid texture swap is enough beyond 6 m |
| Skin | standard material plus two terms | Wrap by a per-vertex curvature baked at build time (no screen derivatives), and the redder return of sky light |
| Hair | cap plus 150 wide ribbons plus 60 outer single hairs | Keep the exposure attribute and grey by lock: the silhouette and the streaks are what read at 10 m |
| Cloth | the five springs, no folds | Free weights baked per vertex |

### What the existing Rocketbox crowd bodies can take without being rebuilt

1. **Tone by measurement**: compress the swings of their skin textures about the mean and check shaded skin
   against the Pagoda St numbers (one script over their atlases).
2. **Hair**: run `build_hair.grow` over their scalp (it needs a head mesh, a hairline and a crown), and draw
   their existing hair shell as the cap. Flyaways, frizz and hairline hairs alone remove the helmet outline.
3. **Cloth sway**: `clothMotion` needs only bind positions, skin weights and the garment's cut lines (hem
   height, sleeve axis and length). Their clothes are part of the body mesh, so the free weight comes from
   height above each hem and the springs work unchanged.
4. **Hands clear of the leg**: `handsClear` works on any body with these bone names.
5. **Brows as hairs** where a face is seen inside 3 m.

Order of work: one Rocketbox body through steps 1 to 4 with a sheet beside the dated street photograph, then
the batch script, then the memory and frame gates with 12 near and the tier's cap of crowd bodies.

## Honest state

The bar is a photograph that cannot be told from the render. She is not there; the sheets give a score out of
10 for each part and list what differs, worst first. After the third pass: the face is an older woman with a
real nose, mouth and folds, real brow hairs and believable tone, and still reads as a render at 40 cm (skin
too even and too clean, lids and lips simplified, no true subsurface scattering, eyes a little glassy); the
hair reads as set, greying hair with a soft edge, and close up the ribbons still show; cloth moves at its
edges but does not re-drape; she has stood in the real Pagoda St under the game's light, where the street
around her is far cruder than she is. **No close portrait of a real woman of her age could be opened on the
build machine** (image hosts are blocked there), so the face has still not been judged side by side with one;
the judgement is against dated street photographs at 5 to 8 m and against measured tones.

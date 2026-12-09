# Sources for the Blender hero taxi sheets

## Environment (HDRI)

| Used as | Asset | Author | Licence | Obtained from |
|---|---|---|---|---|
| Light and far reflections in every render (orbit views, close-ups, Cycles reference; behind the camera in the photo-camera renders) | Poly Haven "Potsdamer Platz" (`potsdamer_platz`), https://polyhaven.com/a/potsdamer_platz | Greg Zaal (Poly Haven) | CC0 | The 512 x 256 EXR mirror shipped in the npm package `@pmndrs/assets@1.7.0` (`hdri/city.exr`, MIT package, the HDRI itself CC0). polyhaven.com and its CDN were blocked by the build machine's network policy, so the full-resolution file could not be fetched. |

Not a Singapore street: Poly Haven has no Singapore street HDRI that could be reached from the build machine. To
put the car in a real Singapore street, the photo-camera renders project the dated photograph itself (below)
from its solved camera onto a proxy of its street, seen by reflection and bounce rays only; the photograph's
own pixels are the backplate. The HDRI is not committed to the repository and is not used by the game.

## Photographs (look-only branch `refs-lookonly`; nothing copied into this repository)

| File | Commons title | Date | Licence | Author | Used for |
|---|---|---|---|---|---|
| set2/taxi_other/taxi_other_09.jpg | Strides Taxi SHB5597G (Singapore Premier Taxi) 12-08-2025 | 2025-08-12 | CC BY-SA 4.0 | LN9267 | front three-quarter camera and backplate (another operator's car: shape only) |
| set2/taxi_ioniq/taxi_ioniq_09.jpg | (SGP-Singapore) ComfortDelgro Toyota Prius SH9179S rear 2024-05-03 | 2024-05-03 | CC BY 4.0 | S5A-0043 | rear three-quarter camera and backplate, livery |

The photographs appear on the sheets beside the renders (as on the earlier hero sheets in `docs/vehicles/shots/hero/`).

## Software

Blender 4.5.17 LTS (`bpy` from PyPI, GPL), glTF Transform 4 (MIT), meshoptimizer (MIT), ktx2-encoder 0.6.0 /
Basis Universal (MIT / Apache-2.0), sharp (Apache-2.0), Pillow, numpy, scipy. Fonts drawn into the livery and
plate textures: Liberation Sans (SIL OFL 1.1).

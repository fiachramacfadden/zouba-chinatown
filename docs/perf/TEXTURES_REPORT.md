# Texture report

Written by `npm run textures` (tools/textures/build.mjs). Do not edit by hand.

Disk is what the browser downloads if it needs every texture of the group. GPU is the memory the
group takes once uploaded with full mip chains: before as RGBA8 (what a JPG, PNG or WebP becomes),
after as ASTC 4x4 / BC7 (UASTC) or ETC2 (ETC1S; 8 bits per pixel instead of 4 where the GPU has only BC7).

| Group | Textures | Disk before | Disk high | Disk medium | Disk low | GPU before | GPU high | GPU medium | GPU low | Lowest PSNR |
|---|---|---|---|---|---|---|---|---|---|---|
| Facades and roofs: PBR sets | 9 | 2.0 MB | 3.8 MB | 3.8 MB | 0.9 MB | 48.0 MB | 8.0 MB | 8.0 MB | 2.0 MB | 32.5 dB |
| Foliage | 11 | 1.3 MB | 4.2 MB | 4.2 MB | 1.2 MB | 47.0 MB | 11.5 MB | 11.5 MB | 2.9 MB | 29.5 dB |
| Interiors: PBR sets | 15 | 1.2 MB | 1.5 MB | 1.5 MB | 0.5 MB | 40.0 MB | 5.8 MB | 5.8 MB | 1.5 MB | 32.9 dB |
| Landmarks: temple and civic PBR sets | 40 | 4.4 MB | 11.2 MB | 11.2 MB | 3.3 MB | 174.7 MB | 30.0 MB | 30.0 MB | 7.5 MB | 26 dB |
| Paving and roads | 9 | 2.9 MB | 5.9 MB | 5.9 MB | 1.6 MB | 64.0 MB | 13.3 MB | 13.3 MB | 3.3 MB | 33 dB |
| People: close-up maps (rbhd) | 64 | 10.3 MB | 59.6 MB | 59.6 MB | 19.4 MB | 789.3 MB | 154.7 MB | 154.7 MB | 42.7 MB | 34.1 dB |
| People: crowd bodies (GLB images) | 74 | 4.5 MB | 13.9 MB | 13.9 MB | 4.2 MB | 156.7 MB | 30.7 MB | 30.7 MB | 8.3 MB | 30.2 dB |
| People: rigs (GLB images) | 33 | 1.2 MB | 4.6 MB | 4.6 MB | 1.4 MB | 85.8 MB | 14.5 MB | 14.5 MB | 3.8 MB | 33.7 dB |
| Sky and other | 1 | 0.1 MB | 0.9 MB | 0.9 MB | 0.4 MB | 21.3 MB | 4.0 MB | 4.0 MB | 1.0 MB | 53 dB |
| **All** | 256 | 27.9 MB | 105.6 MB | 105.6 MB | 33.0 MB | 1426.8 MB | 272.5 MB | 272.5 MB | 73.0 MB | |

Not every texture is loaded in one session (the 2048 px people maps stream onto the three nearest
bodies, interiors load at the door), so the totals are an upper bound for both columns.

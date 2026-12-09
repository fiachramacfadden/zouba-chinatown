# Texture report

Written by `npm run textures` (tools/textures/build.mjs). Do not edit by hand.

Disk is what the browser downloads if it needs every texture of the group. GPU is the memory the
group takes once uploaded with full mip chains: before as RGBA8 (what a JPG, PNG or WebP becomes),
after as ASTC 4x4 / BC7 (UASTC) or ETC2 (ETC1S; 8 bits per pixel instead of 4 where the GPU has only BC7).

| Group | Textures | Disk before | Disk high | Disk medium | Disk low | GPU before | GPU high | GPU medium | GPU low | Lowest PSNR |
|---|---|---|---|---|---|---|---|---|---|---|
| Facades and roofs: PBR sets | 11 | 3.3 MB | 7.0 MB | 7.0 MB | 1.7 MB | 69.3 MB | 13.3 MB | 13.3 MB | 3.3 MB | 32.5 dB |
| Foliage | 11 | 1.3 MB | 4.2 MB | 4.2 MB | 1.2 MB | 47.0 MB | 11.5 MB | 11.5 MB | 2.9 MB | 29.5 dB |
| Interiors: PBR sets | 15 | 1.2 MB | 1.5 MB | 1.5 MB | 0.5 MB | 40.0 MB | 5.8 MB | 5.8 MB | 1.5 MB | 32.9 dB |
| Landmarks: temple and civic PBR sets | 40 | 4.4 MB | 11.2 MB | 11.2 MB | 3.3 MB | 174.7 MB | 30.0 MB | 30.0 MB | 7.5 MB | 26 dB |
| Paving and roads | 9 | 2.9 MB | 5.9 MB | 5.9 MB | 1.6 MB | 64.0 MB | 13.3 MB | 13.3 MB | 3.3 MB | 33 dB |
| People: close-up maps (rbhd) | 246 | 34.8 MB | 246.0 MB | 246.0 MB | 77.6 MB | 2852.0 MB | 641.0 MB | 641.0 MB | 172.0 MB | 31 dB |
| People: crowd bodies (GLB images) | 192 | 9.4 MB | 18.7 MB | 18.7 MB | 6.6 MB | 287.0 MB | 55.4 MB | 55.4 MB | 16.2 MB | 28.7 dB |
| People: rigs (GLB images) | 104 | 11.3 MB | 14.2 MB | 14.2 MB | 4.7 MB | 346.7 MB | 47.7 MB | 47.7 MB | 11.9 MB | 21.8 dB |
| Sky and other | 176 | 36.7 MB | 104.1 MB | 104.1 MB | 35.2 MB | 1097.3 MB | 251.5 MB | 251.5 MB | 75.5 MB | 20.6 dB |
| **All** | 804 | 105.2 MB | 412.9 MB | 412.9 MB | 132.3 MB | 4978.0 MB | 1069.6 MB | 1069.6 MB | 294.1 MB | |

Not every texture is loaded in one session (the 2048 px people maps stream onto the three nearest
bodies, interiors load at the door), so the totals are an upper bound for both columns.

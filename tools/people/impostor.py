#!/usr/bin/env python3
"""Bakes the far level of a hero person: eight views round her as one texture.

  python3 tools/people/impostor.py shots [name]   # writes tools/people/shots/impostor.json
  node tools/people/capture.mjs impostor          # renders each view on black and on white (near level, idle pose)
  python3 tools/people/impostor.py pack [name]    # -> public/textures/hero/<name>_impostor.webp (8 x 256 x 512, RGBA)

Rendering on black and on white gives the coverage of every pixel without a special pass: where the two frames
agree the pixel is hers, where they differ by the full range it is background. The card in the game is 1.70 m tall
(src/game/people/hero/heroLod.ts, loadHeroImpostor)."""
import json
import math
import os
import sys

import numpy as np
from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__))
REPO = os.path.dirname(os.path.dirname(HERE))
OUT = os.path.join(os.environ.get("ZB_OUT", os.path.join(REPO, "out")), "hero", "impostor")
H, DIST, DIRS = 1.70, 13.0, 8


def shots():
    fov = math.degrees(2 * math.atan(H / 2 / DIST))
    d = {}
    for i in range(DIRS):
        for bg, col in (("k", "#000000"), ("w", "#ffffff")):
            d[f"v{i}{bg}"] = {"cam": {"pos": [0, H / 2, DIST], "target": [0, H / 2, 0], "fov": fov}, "yaw": -i * 360 / DIRS, "lod": 1, "light": "studio", "clip": "idle", "t": 1.0,
                              "flags": {"bg": col, "quality": "low"}, "w": 512, "h": 1024}
    json.dump(d, open(os.path.join(HERE, "shots", "impostor.json"), "w"), indent=1)


def pack(name):
    frames = []
    for i in range(DIRS):
        k = np.asarray(Image.open(f"{OUT}/v{i}k.png").convert("RGB"), np.float32) / 255
        w = np.asarray(Image.open(f"{OUT}/v{i}w.png").convert("RGB"), np.float32) / 255
        a = np.clip(1 - (w - k).mean(axis=2), 0, 1)
        rgb = np.clip(k / np.maximum(a[..., None], 0.05), 0, 1) ** 0.82  # the card goes through the game's tone curve a second time: lift it
        im = Image.fromarray((np.dstack([rgb, a]) * 255 + 0.5).astype(np.uint8), "RGBA").resize((256, 512), Image.LANCZOS)
        frames.append(im)
    atlas = Image.new("RGBA", (256 * DIRS, 512))
    for i, f in enumerate(frames):
        atlas.paste(f, (i * 256, 0))
    out = f"{REPO}/public/textures/hero/{name}_impostor.webp"
    atlas.save(out, quality=90, method=6)
    print(f"{os.path.relpath(out, REPO)} {os.path.getsize(out) / 1e3:.0f} kB, {atlas.size[0]} x {atlas.size[1]}")


if __name__ == "__main__":
    cmd = sys.argv[1] if len(sys.argv) > 1 else "shots"
    nm = sys.argv[2] if len(sys.argv) > 2 else "auntie"
    shots() if cmd == "shots" else pack(nm)

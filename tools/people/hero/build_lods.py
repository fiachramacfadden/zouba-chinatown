"""Texture tiers for the lower levels of detail, cut from the hero bakes (run after build_skin.py).

    python3 tools/people/hero/build_lods.py [character]
For every public/textures/hero/<name>_<part>_<map>.webp it writes _lod1 (half size) and _lod2 (quarter size, at
most 1024 on the long side). Normal maps are renormalised after shrinking."""
import glob
import os
import sys

import numpy as np
from PIL import Image

ROOT = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..", ".."))


def shrink(path, k):
    im = Image.open(path)
    w, h = im.size
    k = max(k, max(w, h) // 1024 if k >= 4 else k)
    out = im.resize((max(1, w // k), max(1, h // k)), Image.LANCZOS)
    if path.endswith("_normal.webp"):
        a = np.asarray(out, np.float32)[..., :3] / 127.5 - 1
        a /= np.maximum(np.linalg.norm(a, axis=-1, keepdims=True), 1e-6)
        out = Image.fromarray(((a * 0.5 + 0.5) * 255 + 0.5).astype(np.uint8))
    return out


def main(name):
    total = {0: 0, 1: 0, 2: 0}
    for p in sorted(glob.glob(f"{ROOT}/public/textures/hero/{name}_*.webp")):
        if "_lod" in p or not any(p.endswith(f"_{m}.webp") for m in ("albedo", "normal", "packed")):
            continue
        w, h = Image.open(p).size
        total[0] += w * h * 4 * 4 // 3
        for lod, k in ((1, 2), (2, 4)):
            im = shrink(p, k)
            q = p.replace(".webp", f"_lod{lod}.webp")
            im.save(q, quality=90, method=6, exact=True)
            total[lod] += im.size[0] * im.size[1] * 4 * 4 // 3
    for lod, b in total.items():
        print(f"  level {lod}: {b / 1048576:.0f} MB of skin textures on the GPU")


if __name__ == "__main__":
    main(sys.argv[1] if len(sys.argv) > 1 else "auntie")

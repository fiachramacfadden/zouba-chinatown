"""Stage 2: skin. Bakes the head's (and later the body's) albedo, normal and packed maps from the recipe in skin.py.

    python3 tools/people/hero/build_skin.py [character] [--res 4096] [--debug]
Writes public/textures/hero/<name>_head_{albedo,normal,packed}.webp and work images under out/hero/."""
import importlib
import os
import sys
import time

import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bake  # noqa: E402
import build_body as bb  # noqa: E402
import landmarks  # noqa: E402
import mhlib  # noqa: E402
import native  # noqa: E402
import skin  # noqa: E402

ROOT = bb.ROOT


def main(name, res=2048, debug=False):
    t0 = time.time()
    char = importlib.import_module(f"characters.{name}")
    b, v, skel, bones, Wm, expr = bb.build(name)
    L = landmarks.find(b, v)
    isl = bb.head_islands(b)
    inner = np.zeros(b.n)
    for k in ("mouth", "socket_l", "socket_r"):
        inner[np.unique(b.faces[isl[k]])] = 1
    inner[np.unique(b.faces[isl["head"]])] = 0
    parts, s, _ = bb.hero_parts(name, b, v, Wm, {}, 0, extra={"inner": inner})
    head = parts["head"]
    hs = skin.HeadSkin(char, head, L, (int(res * bb.HEAD_ASPECT), res), f"{mhlib.MH}/textures")
    print(f"  texels {len(hs.P):,} ({hs.tex.mask.mean() * 100:.0f}% of the atlas), {np.median(hs.tex.px_per_mm):.1f} px/mm, regions {time.time() - t0:.0f} s")
    # occlusion and thickness from the whole body surface (so the shoulders shade the neck)
    ao_v, _, th_v = native.occlusion(s["pos"], s["tris"], s["pos"], s["nrm"], rays=96, maxd=0.05, thick_max=0.03)
    hv = np.unique(s["tris"][s["is_head"]])  # head vertices in the order cut() keeps them
    ao = hs.tex.interp(ao_v[hv])
    th = hs.tex.interp(th_v[hv])
    h = hs.height()
    print(f"  relief: {hs.C.n} creases, {hs.pore_n:,} pores, {time.time() - t0:.0f} s")
    col = hs.albedo()
    print(f"  colour {time.time() - t0:.0f} s")
    pk = hs.packed(ao ** 0.8, th)
    out = f"{ROOT}/public/textures/hero"
    os.makedirs(out, exist_ok=True)
    a, n, p = skin.save_maps(hs.tex, f"{out}/{name}_head", col, h, pk)
    for k in ("albedo", "normal", "packed"):
        f = f"{out}/{name}_head_{k}.webp"
        print(f"  {os.path.relpath(f, ROOT)} {os.path.getsize(f) / 1e6:.2f} MB")
    from PIL import Image
    dn, dmm = skin.detail_tile()
    Image.fromarray((dn * 255 + 0.5).astype(np.uint8)).save(f"{out}/skin_detail.webp", lossless=True, method=6)
    print(f"  skin_detail.webp: {dmm} mm tile, slope rms {np.sqrt(((dn[..., :2] * 2 - 1) ** 2).sum(-1).mean()):.3f}")
    if debug:
        dbg = f"{bb.OUT}/skin_debug"
        os.makedirs(dbg, exist_ok=True)
        Image.fromarray(a).save(f"{dbg}/albedo.png")
        Image.fromarray((n * 255).astype(np.uint8)).save(f"{dbg}/normal.png")
        Image.fromarray(p[..., :3]).save(f"{dbg}/packed_rgb.png")
        Image.fromarray(p[..., 3]).save(f"{dbg}/packed_a.png")
        hh = hs.tex.image(h)
        Image.fromarray(np.clip((hh + 0.4) / 0.5 * 255, 0, 255).astype(np.uint8)).save(f"{dbg}/height.png")
        for k, w in hs.R.items():
            Image.fromarray((hs.tex.image(w, pad=False) * 255).astype(np.uint8)).resize((256, 512)).save(f"{dbg}/r_{k}.png")
    print(f"  done in {time.time() - t0:.0f} s")


if __name__ == "__main__":
    a = sys.argv[1:]
    nm = next((x for x in a if not x.startswith("--") and not x.isdigit()), "auntie")
    res = int(a[a.index("--res") + 1]) if "--res" in a else 2048
    main(nm, res, "--debug" in a)

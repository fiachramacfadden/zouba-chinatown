"""Stage 2: skin. Bakes the head's (and later the body's) albedo, normal and packed maps from the recipe in skin.py.

    python3 tools/people/hero/build_skin.py [character] [head|body] [--res 4096] [--debug]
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


def main(name, res=2048, debug=False, only=None):
    from PIL import Image

    t0 = time.time()
    char = importlib.import_module(f"characters.{name}")
    b, v, skel, bones, Wm, expr = bb.build(name)
    L = landmarks.find(b, v)
    isl = bb.head_islands(b)
    inner = np.zeros(b.n)
    for k in ("mouth", "socket_l", "socket_r"):
        inner[np.unique(b.faces[isl[k]])] = 1
    inner[np.unique(b.faces[isl["head"]])] = 0
    parts, s_head, s_body = bb.hero_parts(name, b, v, Wm, {}, 0, extra={"inner": inner})
    out = f"{ROOT}/public/textures/hero"
    os.makedirs(out, exist_ok=True)
    dbg = f"{bb.OUT}/skin_debug"
    os.makedirs(dbg, exist_ok=True)
    gain_file = f"{bb.OUT}/{name}_skin_gain.npy"

    def occl(s_all, keep_mask):
        """Occlusion and thickness at the vertices of a part, cast against the whole figure."""
        ao_v, _, th_v = native.occlusion(s_all["pos"], s_all["tris"], s_all["pos"], s_all["nrm"], rays=96, maxd=0.05, thick_max=0.03)
        # single vertices come back dark where a ray start sits on a neighbouring face (seen as a rash of dark
        # dots on the neck and arms): a vertex is never much darker than the brightest of its neighbours, smoothed
        from scipy import sparse
        t = s_all["tris"]
        n = len(ao_v)
        ij = np.concatenate([t[:, [0, 1]], t[:, [1, 2]], t[:, [2, 0]], t[:, [1, 0]], t[:, [2, 1]], t[:, [0, 2]]])
        A = sparse.csr_matrix((np.ones(len(ij)), (ij[:, 0], ij[:, 1])), shape=(n, n))
        A.data[:] = 1
        opened = ao_v
        for _ in range(3):  # three rings: the dark patches are clusters of a few vertices, real occlusion is broad
            opened = np.maximum(opened, np.asarray((A @ sparse.diags(opened)).max(axis=1).todense()).ravel())
        deg = np.maximum(np.asarray(A.sum(axis=1)).ravel(), 1)
        for _ in range(3):
            opened = 0.5 * opened + 0.5 * (A @ opened) / deg
        ao_v = np.maximum(ao_v, 0.95 * opened)
        used = np.unique(s_all["tris"][keep_mask])
        return ao_v[used], th_v[used]

    # where head and body meet: the two bakes are matched in colour there
    from scipy.spatial import cKDTree
    hp, bp = np.unique(np.round(parts["head"]["pos"], 6), axis=0), np.unique(np.round(parts["body"]["pos"], 6), axis=0)
    dd, _ = cKDTree(bp).query(hp)
    seam_pts = hp[dd < 1e-6]
    seam_file = f"{bb.OUT}/{name}_seam_colour.npy"

    def seam_colour(sk, col):
        """Low-pass colour of a bake at the seam points."""
        low = np.stack([sk.tex.blur_mm(col[:, k], 2.5) for k in range(3)], 1)
        _, i = cKDTree(sk.P).query(seam_pts, workers=-1)
        return low[i]

    def write(part, sk, tex_res, ao_v, th_v):
        h = sk.height()
        print(f"  {part} relief: {sk.C.n} creases, {sk.pore_n:,} pores, {time.time() - t0:.0f} s")
        col = sk.albedo()
        if part == "head":
            np.save(seam_file, seam_colour(sk, col))
        elif os.path.exists(seam_file):
            ratio = np.load(seam_file) / np.maximum(seam_colour(sk, col), 1e-4)
            d, i = cKDTree(seam_pts).query(sk.P, workers=-1)
            # the body carries the head's tone everywhere (one person), and its local detail at the seam itself
            w = (0.35 + 0.65 * np.exp(-d / 0.03))[:, None]
            col = np.clip(col * (ratio.mean(axis=0)[None, :] * (1 - w) + ratio[i] * w), 0, 1)
        pk = sk.packed(sk.tex.interp(ao_v) ** 0.8, sk.tex.interp(th_v))
        a, n, p = skin.save_maps(sk.tex, f"{out}/{name}_{part}", col, h, pk)
        for k in ("albedo", "normal", "packed"):
            f = f"{out}/{name}_{part}_{k}.webp"
            print(f"  {os.path.relpath(f, ROOT)} {os.path.getsize(f) / 1e6:.2f} MB")
        if debug:
            Image.fromarray(a).save(f"{dbg}/{part}_albedo.png")
            Image.fromarray((n * 255).astype(np.uint8)).save(f"{dbg}/{part}_normal.png")
            for k, w in sk.R.items():
                im = sk.tex.image(w, pad=False)
                Image.fromarray((im * 255).astype(np.uint8)).resize((im.shape[1] * 512 // im.shape[0], 512)).save(f"{dbg}/{part}_r_{k}.png")

    if only in (None, "head"):
        hs = skin.HeadSkin(char, parts["head"], L, (int(res * bb.HEAD_ASPECT), res), f"{mhlib.MH}/textures")
        print(f"  head texels {len(hs.P):,} ({hs.tex.mask.mean() * 100:.0f}% of the atlas), {np.median(hs.tex.px_per_mm):.1f} px/mm, {time.time() - t0:.0f} s")
        write("head", hs, res, *occl(s_head, s_head["is_head"]))
        np.save(gain_file, hs.gain)
    if only in (None, "body"):
        J = {k: b.joint(v, k) for k in b.vgroups if k.startswith("joint-")}
        char.SKIN = dict(getattr(char, "SKIN", {}), _gain=np.load(gain_file) if os.path.exists(gain_file) else np.ones(3))
        bres = res // 2 if res > 2048 else res
        bs = skin.BodySkin(char, parts["body"], J, bres, f"{mhlib.MH}/textures")
        print(f"  body texels {len(bs.P):,} ({bs.tex.mask.mean() * 100:.0f}% of the atlas), {np.median(bs.tex.px_per_mm):.1f} px/mm, {time.time() - t0:.0f} s")
        write("body", bs, bres, *occl(s_body, ~s_body["is_head"]))
    dn, dmm = skin.detail_tile()
    Image.fromarray((dn * 255 + 0.5).astype(np.uint8)).save(f"{out}/skin_detail.webp", lossless=True, method=6)
    print(f"  done in {time.time() - t0:.0f} s")


if __name__ == "__main__":
    a = sys.argv[1:]
    nm = next((x for x in a if not x.startswith("--") and not x.isdigit() and x not in ("head", "body")), "auntie")
    res = int(a[a.index("--res") + 1]) if "--res" in a else 2048
    main(nm, res, "--debug" in a, "head" if "head" in a else "body" if "body" in a else None)

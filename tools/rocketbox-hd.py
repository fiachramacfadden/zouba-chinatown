"""Builds the close-up texture set for the Rocketbox crowd: public/models/rbhd/<body>_{body,head}_{c,n}.webp.

The crowd GLBs in public/models/rb carry 512 px body and 1024 px head colour maps and no normal maps. People near
the camera swap these in at run time (src/game/peopleHd.ts): 2048 px colour maps and smaller normal maps, from the
original Rocketbox TGAs (https://github.com/microsoft/Microsoft-Rocketbox, MIT).

  python3 tools/rocketbox-hd.py <dir of Rocketbox avatar folders, each with its *_color.tga / *_normal.tga>
                                <dir with 红乐's repaint at 2048 px: tools/hongle-dress.py ... <out> 2048>

Images are flipped top to bottom to match the GLB textures (glTF UV orientation). Each colour map is checked
against the GLB's own texture (correlation at 64 px), so a body whose shipped texture was edited after
conversion is reported rather than silently replaced.
"""
import glob
import io
import json
import os
import struct
import sys

import numpy as np
from PIL import Image

SRC, HONGLE = sys.argv[1], sys.argv[2]
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
GLB = f"{ROOT}/public/models/rb"
OUT = f"{ROOT}/public/models/rbhd"

# GLB name -> (body avatar, head avatar): "_X" suffixes carry another avatar's head (the heads share one UV layout).
BODIES = {
    "Male_Adult_16_MaleAdult10": ("Male_Adult_16", "Male_Adult_10"),
    "Male_Adult_09": ("Male_Adult_09", "Male_Adult_09"),
    "Male_Adult_01_BusinessMale06": ("Male_Adult_01", "Business_Male_06"),
    "Male_Adult_11_BusinessMale02": ("Male_Adult_11", "Business_Male_02"),
    "Male_Adult_11_MaleAdult17": ("Male_Adult_11", "Male_Adult_17"),
    "Business_Male_02": ("Business_Male_02", "Business_Male_02"),
    "Business_Male_06": ("Business_Male_06", "Business_Male_06"),
    "Male_Adult_15": ("Male_Adult_15", "Male_Adult_15"),
    "Female_Adult_03": ("Female_Adult_03", "Female_Adult_03"),
    "Female_Adult_08_FemaleAdult03": ("Female_Adult_08", "Female_Adult_03"),
    "Female_Adult_08_BusinessFemale01": ("Female_Adult_08", "Business_Female_01"),
    "Female_Adult_17_BusinessFemale03": ("Female_Adult_17", "Business_Female_03"),
    "Business_Female_03": ("Business_Female_03", "Business_Female_03"),
    "Female_Adult_06": ("Female_Adult_06", "Female_Adult_06"),
    "Chef_Female_01": ("Chef_Female_01", "Chef_Female_01"),
    "Female_Adult_11_Hongle": None,
}


def tga(avatar, part, kind):
    # Chef_Female_01 ships its head as variant "_a" only
    f = glob.glob(f"{SRC}/{avatar}/*_{part}_{kind}.tga") or sorted(glob.glob(f"{SRC}/{avatar}/*_{part}_{kind}_a.tga"))
    if len(f) != 1:
        sys.exit(f"missing {avatar} {part} {kind}")
    return Image.open(f[0]).convert("RGB")


def glb_maps(path):
    """Base colour images of rb_body and rb_head in a GLB."""
    b = open(path, "rb").read()
    n = struct.unpack_from("<I", b, 12)[0]
    j = json.loads(b[20 : 20 + n])
    bin0 = 20 + n + 8
    out = {}
    for m in j["materials"]:
        t = m.get("pbrMetallicRoughness", {}).get("baseColorTexture")
        if not t:
            continue
        tex = j["textures"][t["index"]]
        src = tex.get("source", tex.get("extensions", {}).get("EXT_texture_webp", {}).get("source"))
        bv = j["bufferViews"][j["images"][src]["bufferView"]]
        o = bin0 + bv.get("byteOffset", 0)
        out[m["name"]] = Image.open(io.BytesIO(b[o : o + bv["byteLength"]])).convert("RGB")
    return out


def corr(a, b):
    x = np.asarray(a.resize((64, 64), Image.BILINEAR)).astype(np.float32).ravel()
    y = np.asarray(b.resize((64, 64), Image.BILINEAR)).astype(np.float32).ravel()
    return float(np.corrcoef(x, y)[0, 1])


# GPU budget (src/game/peopleHd.ts HD_MAX = 3 bodies, ~154 MB with mips): colour maps carry the faces and
# prints at full size; head normals at 1024, body normals (cloth folds) at 512.
SIZE = {"body_c": 2048, "head_c": 2048, "head_n": 1024, "body_n": 512}

os.makedirs(OUT, exist_ok=True)
total = 0
for name, pair in BODIES.items():
    if pair:
        maps = {
            "body_c": tga(pair[0], "body", "color"), "body_n": tga(pair[0], "body", "normal"),
            "head_c": tga(pair[1], "head", "color"), "head_n": tga(pair[1], "head", "normal"),
        }
    else:  # tools/hongle-dress.py keeps the TGAs' orientation
        maps = {k: Image.open(f"{HONGLE}/{f}.png").convert("RGB") for k, f in
                [("body_c", "body_color"), ("body_n", "body_normal"), ("head_c", "head_color"), ("head_n", "head_normal")]}
    maps = {k: v.transpose(Image.FLIP_TOP_BOTTOM) for k, v in maps.items()}
    ref = glb_maps(f"{GLB}/{name}.glb")
    check = {p: corr(maps[f"{p}_c"], ref[f"rb_{p}"]) for p in ("body", "head")}
    flag = "" if min(check.values()) > 0.98 else "   <-- differs from the shipped texture"
    for k, im in maps.items():
        px = SIZE[k]
        if im.size[0] != px:
            im = im.resize((px, px), Image.LANCZOS)
        p = f"{OUT}/{name}_{k}.webp"
        im.save(p, "WEBP", quality=84 if k.endswith("c") else 88, method=6)
        total += os.path.getsize(p)
    print(f"{name:36s} match body {check['body']:.3f} head {check['head']:.3f}{flag}")
print(f"{len(BODIES)} bodies, {total / 1e6:.1f} MB")

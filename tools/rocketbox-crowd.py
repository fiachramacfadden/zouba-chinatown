"""The wider Rocketbox crowd: 44 more people for Chinatown's streets (public/models/rb/x).

Microsoft Rocketbox (https://github.com/microsoft/Microsoft-Rocketbox, MIT). Each crowd person is one Rocketbox
body (outfit and build) wearing its own or another avatar's face (the heads share one UV layout). This script
prepares, per person:

  <prep>/<name>/body.png, head.png   2048 px colour maps in glTF orientation (flipped top to bottom):
                                     a borrowed face's skin tone carried onto the body's arms and legs, and an
                                     optional skin tone for the face itself (`tone`)
  public/models/rb/x/<name>.mask.webp
                                     256 px recolour mask, lossless: R = top, G = bottom (body UVs),
                                     B = hair or headscarf (head UVs)
  public/models/rbhd/x/<key>_{body,head}_{c,n}.webp
                                     close-up maps (src/game/peopleHd.ts), shared between people with the same
                                     body or face
  src/game/rbCrowd.gen.ts            per person: avatar parts, mask statistics and close-up map keys

then tools/rocketbox-crowd.mjs turns the FBX bodies into GLBs with these maps.

  python3 tools/rocketbox-crowd.py <Rocketbox avatar folders (FBX and TGAs per avatar)> <prep dir>
"""
import glob
import json
import os
import sys

import numpy as np
from PIL import Image, ImageFilter

SRC, PREP = sys.argv[1], sys.argv[2]
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT_MASK = f"{ROOT}/public/models/rb/x"
OUT_HD = f"{ROOT}/public/models/rbhd/x"

# Skin tone multipliers (linear) for a borrowed face: warmer and darker Malay and Indian Singaporeans.
TONES = {
    "malay": (0.80, 0.70, 0.60),
    "indian": (0.58, 0.47, 0.40),
}

# name: body avatar, head avatar (None = its own), sex, ethnicity, age, roles,
#   top / bottom: (u, v) sample points on the garment in the body atlas (image rows, top = 0) and the palette kind,
#   head: 'hair' (tint the hair) or 'scarf:<u>,<v>' (headscarf colour) or None, tone: face skin tone.
P = []


def add(name, body, head=None, sex="m", eth="chinese", age="adult", roles=("ped",), top=None, bottom=None,
        headslot="hair", tone=None, tol=(24, 24), hair_lum=0.14, top_vmax=1.0, legacy=False, skin_at=None):
    P.append(dict(name=name, body=body, head=head or body, sex=sex, eth=eth, age=age, roles=list(roles), top=top,
                  bottom=bottom, headslot=headslot, tone=tone, tol=tol, hair_lum=hair_lum, top_vmax=top_vmax, legacy=legacy, skin_at=skin_at))


# Chinese Singaporeans
add("cm_office_shirt", "Male_Adult_08", "Business_Male_02", roles=("ped", "office"), top=([(0.5, 0.3)], "shirt"))
add("cm_young_henley", "Male_Adult_06", "Male_Adult_10", age="young", top=([(0.5, 0.3)], "tee"), bottom=([(0.1, 0.2)], "denim"))
add("cm_uncle_khakis", "Male_Adult_14", "Male_Adult_09", age="elder", top=([(0.5, 0.6)], "shirt"), bottom=([(0.1, 0.1)], "chinos"))
add("cm_white_shirt", "Business_Male_07", "Male_Adult_10", age="young", roles=("ped", "office", "student"),
    top=([(0.5, 0.4)], "shirtLight"), bottom=([(0.1, 0.2)], "denim"), top_vmax=0.86)
add("cm_suit", "Business_Male_01", "Male_Adult_09", roles=("office",))
add("cm_jogger", "Sports_Male_04", "Business_Male_02", age="young", top=([(0.5, 0.5)], "sport"), bottom=([(0.1, 0.05)], "shorts"))
add("cm_hoodie", "Male_Adult_20", "Male_Adult_10", age="young", top=([(0.5, 0.5)], "tee"), bottom=([(0.1, 0.2)], "denim"))
add("cm_polo_shorts", "Male_Adult_01", "Male_Adult_09", top=([(0.5, 0.2)], "polo"), bottom=([(0.1, 0.05)], "shorts"), top_vmax=0.84)
add("cm_hospital", "Medical_Male_01", roles=("ped", "uniform"))
add("cf_pink_shirt", "Female_Adult_01", "Female_Adult_05", sex="f", age="young", top=([(0.5, 0.3)], "blouse"), bottom=([(0.1, 0.7)], "denim"))
add("cf_denim_skirt", "Female_Adult_02", "Sports_Female_02", sex="f", age="young", roles=("ped", "student"),
    top=([(0.5, 0.3)], "topLight"), bottom=([(0.1, 0.6)], "skirt"))
add("cf_auntie_cardigan", "Female_Adult_09", "Business_Female_03", sex="f", age="elder", top=([(0.5, 0.25)], "auntie"), bottom=([(0.1, 0.6)], "trousersDark"))
add("cf_auntie_beige", "Female_Adult_14", "Medical_Female_01", sex="f", age="elder", top=([(0.5, 0.4)], "auntie"), bottom=([(0.1, 0.6)], "denim"))
add("cf_office_blouse", "Female_Adult_15", "Female_Adult_03", sex="f", roles=("ped", "office"), top=([(0.5, 0.4)], "blouse"), tol=(17, 24))
add("cf_suit", "Business_Female_04", "Business_Female_01", sex="f", roles=("office",))
add("cf_grey_vest", "Female_Adult_13", "Female_Adult_05", sex="f", age="young", top=([(0.5, 0.25)], "vest"), bottom=([(0.1, 0.6)], "denim"))
add("cf_tank", "Sports_Female_02", sex="f", age="young", top=([(0.5, 0.6)], "tee"))
add("cf_nurse", "Medical_Female_01", sex="f", roles=("ped", "uniform"))
add("cf_hoodie_fringe", "Female_Adult_12", sex="f", age="young", eth="eurasian", top=([(0.5, 0.45)], "hoodie"), bottom=([(0.1, 0.5)], "denim"), hair_lum=0.22)
# Malay Singaporeans
# the black tudung and jubah are one garment of the body: recoloured together
add("mf_abaya", "Female_Adult_10", sex="f", eth="malay", headslot=None, top=([(0.5, 0.5)], "abaya"))
add("mf_denim_skirt", "Female_Adult_02", "Business_Female_01", sex="f", eth="malay", age="young",
    top=([(0.5, 0.3)], "topLight"), bottom=([(0.1, 0.6)], "skirt"))
add("mf_cardigan", "Female_Adult_14", "Business_Female_01", sex="f", eth="malay", top=([(0.5, 0.4)], "auntie"), bottom=([(0.1, 0.6)], "denim"))
add("mm_office_shirt", "Male_Adult_08", "Business_Male_06", eth="malay", roles=("ped", "office"), top=([(0.5, 0.3)], "shirt"))
add("mm_hoodie", "Male_Adult_20", "Business_Male_06", eth="malay", age="young", top=([(0.5, 0.5)], "tee"), bottom=([(0.1, 0.2)], "denim"))
add("mm_pakcik_khakis", "Male_Adult_14", "Male_Adult_15", eth="malay", age="elder", top=([(0.5, 0.6)], "shirt"), bottom=([(0.1, 0.1)], "chinos"))
add("mf_girl_tudung", "Female_Child_02", sex="f", eth="malay", age="child", headslot="scarf:0.5,0.08", top=([(0.5, 0.5)], "kurung"))
# Indian Singaporeans and South Asian workers
add("im_suit", "Business_Male_01", "Male_Adult_17", eth="indian", roles=("office",))
add("im_uncle_khakis", "Male_Adult_14", "Police_Male_01", eth="indian", age="elder", top=([(0.5, 0.6)], "shirt"), bottom=([(0.1, 0.1)], "chinos"))
add("im_office_tie", "Business_Male_05", eth="indian", roles=("office",))
add("im_worker_yellow", "Construction_Male_08", eth="indian", roles=("worker",), headslot=None)
add("im_worker_orange", "Construction_Male_07", "Male_Adult_17", eth="indian", roles=("worker",), headslot=None)
add("im_worker_denim", "Wood_Male_01", eth="indian", age="elder", roles=("ped", "worker"), headslot=None)
add("if_office_blouse", "Female_Adult_15", "Female_Adult_12", sex="f", eth="indian", tone="indian", roles=("ped", "office"), top=([(0.5, 0.4)], "blouse"), tol=(17, 24), hair_lum=0.22)
add("if_auntie_cardigan", "Female_Adult_09", "Medical_Female_02", sex="f", eth="indian", age="elder", tone="indian", top=([(0.5, 0.25)], "auntie"), bottom=([(0.1, 0.6)], "trousersDark"), hair_lum=0.22)
add("if_pink_shirt", "Female_Adult_01", "Business_Female_04", sex="f", eth="indian", age="young", tone="indian",
    top=([(0.5, 0.3)], "blouse"), bottom=([(0.1, 0.7)], "denim"), hair_lum=0.22)
# Expats, tourists and Eurasians
add("wf_tourist_pink", "Female_Adult_01", sex="f", eth="white", age="young", roles=("ped", "tourist"), top=([(0.5, 0.3)], "blouse"), bottom=([(0.1, 0.7)], "denim"))
add("wf_expat_blazer", "Business_Female_02", sex="f", eth="white", age="elder", roles=("ped", "office"), top=([(0.5, 0.4)], "blazer"))
add("wm_tourist_polo", "Male_Adult_01", eth="white", roles=("ped", "tourist"), top=([(0.5, 0.2)], "polo"), bottom=([(0.1, 0.05)], "shorts"), top_vmax=0.84)
add("wm_retiree", "Male_Adult_03", eth="white", age="elder", roles=("ped", "tourist"))
add("em_hoodie", "Male_Adult_20", eth="eurasian", age="young", top=([(0.5, 0.5)], "tee"), bottom=([(0.1, 0.2)], "denim"))
add("bm_denim_jacket", "Male_Adult_12", eth="black", roles=("ped", "tourist"), headslot=None)
# One of the original sixteen (public/models/rb): a recolour mask only, for her dress and white tudung
add("Female_Adult_06", "Female_Adult_06", sex="f", eth="malay", headslot="scarf:0.3,0.6", top=([(0.5, 0.7)], "baju"), legacy=True)
# Children (they walk beside a parent; cars never hit them, see GameEngine)
add("wf_girl", "Female_Child_01", sex="f", eth="white", age="child", top=([(0.5, 0.3)], "kidTop"), bottom=([(0.1, 0.7)], "denim"))
add("wm_boy", "Male_Child_01", eth="white", age="child", top=([(0.5, 0.3)], "kidTop"), bottom=([(0.1, 0.1)], "denim"))
add("bm_boy", "Male_Child_02", eth="black", age="child", top=([(0.5, 0.3)], "kidTop"), headslot=None, skin_at=(0.04, 0.93))


def tga(avatar, part, kind):
    f = glob.glob(f"{SRC}/{avatar}/*_{part}_{kind}.tga") or sorted(glob.glob(f"{SRC}/{avatar}/*_{part}_{kind}_a.tga"))
    if not f:
        sys.exit(f"missing {avatar} {part} {kind}")
    return Image.open(f[0]).convert("RGB")


def lin(a):
    return np.where(a <= 0.04045, a / 12.92, ((a + 0.055) / 1.055) ** 2.4)


def srgb(a):
    a = np.clip(a, 0, 1)
    return np.where(a <= 0.0031308, a * 12.92, 1.055 * a ** (1 / 2.4) - 0.055)


def lab(rgb):
    """CIE Lab of sRGB floats (..., 3)."""
    l = lin(rgb)
    m = np.array([[0.4124, 0.3576, 0.1805], [0.2126, 0.7152, 0.0722], [0.0193, 0.1192, 0.9505]])
    xyz = l @ m.T / np.array([0.9505, 1.0, 1.089])
    f = np.where(xyz > 0.008856, np.cbrt(xyz), 7.787 * xyz + 16 / 116)
    return np.stack([116 * f[..., 1] - 16, 500 * (f[..., 0] - f[..., 1]), 200 * (f[..., 1] - f[..., 2])], -1)


def skin_candidates(a):
    r, g, b = a[..., 0], a[..., 1], a[..., 2]
    gr = g / np.maximum(r, 1e-3)
    return (r > g) & (g > b) & (r - b > 0.1) & (gr > 0.45) & (gr < 0.9) & (r > 0.15)


def skin_mask(a, region=None, at=None):
    """Soft mask of the avatar's skin: texels near the median skin colour (in a/b chroma) of the candidates.
    Khaki and beige cloth pass the candidate test too, so the candidates are split in two by chroma and the
    pinker group (higher a*) is taken as skin."""
    L = lab(a)
    cand = skin_candidates(a) & (L[..., 1] > 7)  # skin of every tone is pinker than khaki and olive cloth
    if region is not None:
        cand &= region
    ab = L[cand][:, 1:]
    c = np.percentile(ab, [25, 75], axis=0)
    for _ in range(12):
        k = np.argmin(((ab[:, None, :] - c[None]) ** 2).sum(-1), 1)
        c = np.array([ab[k == i].mean(0) if (k == i).any() else c[i] for i in range(2)])
    pink = int(np.argmax(c[:, 0] - 0.35 * c[:, 1]))
    sel = np.zeros(cand.shape, bool)
    sel[cand] = (k == pink) if (k == pink).sum() > 0.15 * len(k) else True
    ref = np.median(L[sel], axis=0)
    if at is not None:  # an orange tee is pinker than dark skin: sample the skin itself
        ref = np.median(lab(patch(a, at)), axis=0)
        sel = np.linalg.norm(L[..., 1:] - ref[1:], axis=-1) < 8
    d = np.hypot(L[..., 1] - ref[1], L[..., 2] - ref[2])
    soft = np.clip((12 - d) / 5, 0, 1) * (L[..., 0] > 12) * (np.abs(L[..., 0] - ref[0]) < 45)
    return soft, np.median(lin(a)[sel], axis=0)


def region(shape, u0, u1, v0, v1):
    h, w = shape[:2]
    m = np.zeros(shape[:2], bool)
    m[int(v0 * h):int(v1 * h), int(u0 * w):int(u1 * w)] = True
    return m


def patch(a, uv, r=6):
    h, w = a.shape[:2]
    x, y = int(uv[0] * w), int(uv[1] * h)
    return a[max(0, y - r):y + r, max(0, x - r):x + r].reshape(-1, 3)


def slot_dist(a, pts):
    """Lab distance (lightness weighted down: folds and shading) to the garment colour sampled at `pts`,
    and that colour's chroma."""
    L = lab(a)
    best, chroma = None, 0.0
    for uv in pts:
        ref = np.median(lab(patch(a, uv)), axis=0)
        d = np.linalg.norm((L - ref) * np.array([0.55, 1, 1]), axis=-1)
        if best is None or d.mean() < best.mean():
            best, chroma = d, float(np.hypot(ref[1], ref[2]))
    return best, chroma, L


def slot_mask(a, d, chroma, L, tol, skin, rival=None):
    """Garment mask: texels within `tol` of the garment colour (and nearer it than the other garment's), never
    skin or unused black; a coloured garment also needs some colour (dark shoes are not dark denim)."""
    m = np.clip((tol - d) / 6, 0, 1)
    if rival is not None:
        m *= d <= rival
    if chroma > 10:
        m *= np.clip((np.hypot(L[..., 1], L[..., 2]) - chroma * 0.5) / 3, 0, 1)
    lum = (lin(a) * [0.2126, 0.7152, 0.0722]).sum(-1)
    return m * (1 - skin) * (lum > 0.004)


def blur(m, sigma):
    im = Image.fromarray((np.clip(m, 0, 1) * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(sigma))
    return np.asarray(im).astype(np.float32) / 255


def small(m, px=256):
    im = Image.fromarray((np.clip(m, 0, 1) * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(1.2))
    return np.asarray(im.resize((px, px), Image.BOX)).astype(np.float32) / 255


def stats(a, m):
    """Mean linear luminance and colour of the masked texels (for the shader's shading ratio)."""
    w = m.ravel()
    if w.sum() < 50:
        return None
    l = lin(a).reshape(-1, 3)
    c = (l * w[:, None]).sum(0) / w.sum()
    lum = float(c @ [0.2126, 0.7152, 0.0722])
    return dict(lum=round(lum, 4), cover=round(float(w.mean()), 4))


os.makedirs(OUT_MASK, exist_ok=True)
os.makedirs(OUT_HD, exist_ok=True)
gen = []
hd_written = {}


def save_hd(key, kind, im, px, q):
    p = f"{OUT_HD}/{key}_{kind}.webp"
    if p in hd_written:
        return
    if im.size[0] != px:
        im = im.resize((px, px), Image.LANCZOS)
    im.save(p, "WEBP", quality=q, method=6)
    hd_written[p] = os.path.getsize(p)


only = set(sys.argv[3].split(",")) if len(sys.argv) > 3 else None
for e in P:
    if only and e["name"] not in only:
        continue
    n = e["name"]
    body = np.asarray(tga(e["body"], "body", "color")).astype(np.float32) / 255
    head = np.asarray(tga(e["head"], "head", "color")).astype(np.float32) / 255
    face = region(head.shape, 0.36, 0.64, 0.22, 0.4)
    hskin, hmed = skin_mask(head, face)
    if e["tone"]:
        g = np.array(TONES[e["tone"]])
        head = srgb(lin(head) * (1 + (g - 1) * hskin[..., None])).astype(np.float32)
        hmed = hmed * g
    bskin, bmed = skin_mask(body, at=e["skin_at"])
    body_key = e["body"]
    if e["head"] != e["body"] or e["tone"]:
        gain = np.clip(hmed / np.maximum(bmed, 1e-4), 0.3, 1.6)
        if np.abs(gain - 1).max() > 0.04:
            body = srgb(lin(body) * (1 + (gain - 1) * bskin[..., None])).astype(np.float32)
            body_key = f"{e['body']}_{n}"
    head_key = e["head"] + (f"_{e['tone']}" if e["tone"] else "")
    # masks (computed at full size, upright, then flipped like the textures)
    ms = {}
    dt = slot_dist(body, e["top"][0]) if e["top"] else None
    db = slot_dist(body, e["bottom"][0]) if e["bottom"] else None
    if dt:
        ms["top"] = slot_mask(body, *dt, e["tol"][0], bskin, db[0] if db else None) * region(body.shape, 0, 1, 0, e["top_vmax"])
    if db:
        ms["bottom"] = slot_mask(body, *db, e["tol"][1], bskin, dt[0] if dt else None)
    hm = None
    if e["headslot"] == "hair":
        lumh = (lin(head) * [0.2126, 0.7152, 0.0722]).sum(-1)
        hsk = skin_candidates(head)
        r, g = head[..., 0], head[..., 1]
        # hair and brows: dark, not skin, not the reddish lips; the scalp half of the atlas only
        scalp = region(head.shape, 0, 1, 0, 0.62)
        hm = ((lumh > 0.0035) & (lumh < e["hair_lum"]) & ~hsk & (r < g * 1.45 + 0.02) & scalp).astype(float)
        hm *= 1 - hskin
        # The dark-strand test alone leaves the lighter strands out: tinted, the hair turns blotchy (camouflage).
        # Close it into one solid region (the strands keep their shading through the luminance ratio). Light or
        # fine hair (blonde, grey, light brown) cannot be found that way: it keeps its own colour.
        w = head.shape[1]
        closed = (blur(hm, w / 160) > 0.3) * scalp
        solid = (hm * closed).sum() / max(1.0, closed.sum())
        if solid < 0.6 or hm.mean() < 0.06:
            print(f"{e['name']:22s} hair left natural (solid {solid:.2f}, cover {hm.mean():.3f})")
            hm = None
        else:
            hm = blur(np.maximum(hm, closed) * np.clip(1 - 1.6 * hskin, 0, 1), w / 1024)
    elif e["headslot"] and e["headslot"].startswith("scarf:"):
        uv = tuple(float(x) for x in e["headslot"][6:].split(","))
        key = np.median(lab(patch(head, uv)), axis=0)
        if np.hypot(key[1], key[2]) < 10:
            # a white or grey scarf: colour distance misses its shadowed folds, so take every pale, colourless texel
            # that is not skin (the face, neck and hands are all skin-toned)
            L = lab(head)
            C = np.hypot(L[..., 1], L[..., 2])
            hm = np.clip((16 - C) / 6, 0, 1) * np.clip((L[..., 0] - 22) / 8, 0, 1) * (1 - hskin) * (1 - skin_candidates(head))
        else:
            hm = slot_mask(head, *slot_dist(head, [uv]), 26, hskin)
        hm = hm * ~region(head.shape, 0, 0.36, 0.8, 1)  # not the eyes
    st = {k: stats(body, v) for k, v in ms.items()}
    hst = stats(head, hm) if hm is not None else None
    R = small(ms["top"]) if "top" in ms else np.zeros((256, 256), np.float32)
    G = small(ms["bottom"]) if "bottom" in ms else np.zeros((256, 256), np.float32)
    B = small(hm) if hm is not None else np.zeros((256, 256), np.float32)
    mask = Image.fromarray((np.stack([R, G, B], -1) * 255).astype(np.uint8)).transpose(Image.FLIP_TOP_BOTTOM)
    mask.save(f"{OUT_MASK}/{n}.mask.webp", "WEBP", lossless=True, quality=100, method=6)
    if e["legacy"]:
        gen.append(dict(name=n, body=e["body"], head=e["head"], sex=e["sex"], eth=e["eth"], age=e["age"], roles=e["roles"],
                        top=e["top"][1], topLum=st["top"]["lum"], bottom=None, bottomLum=0, headSlot="scarf",
                        headLum=hst["lum"], hd=dict(bc=n, bn=n, hc=n, hn=n)))
        print(f"{n:22s} legacy mask top {st.get('top')} head {hst}")
        continue
    os.makedirs(f"{PREP}/{n}", exist_ok=True)
    bim = Image.fromarray((np.clip(body, 0, 1) * 255 + 0.5).astype(np.uint8)).transpose(Image.FLIP_TOP_BOTTOM)
    him = Image.fromarray((np.clip(head, 0, 1) * 255 + 0.5).astype(np.uint8)).transpose(Image.FLIP_TOP_BOTTOM)
    bim.save(f"{PREP}/{n}/body.png")
    him.save(f"{PREP}/{n}/head.png")
    # download budget: faces at full size, clothes at twice the GLB's 512 px
    save_hd(body_key, "body_c", bim, 1024, 82)
    save_hd(head_key, "head_c", him, 2048, 80)
    save_hd(e["body"], "body_n", tga(e["body"], "body", "normal").transpose(Image.FLIP_TOP_BOTTOM), 512, 84)
    save_hd(e["head"], "head_n", tga(e["head"], "head", "normal").transpose(Image.FLIP_TOP_BOTTOM), 1024, 82)
    json.dump(dict(e, body_key=body_key, head_key=head_key), open(f"{PREP}/{n}/meta.json", "w"))
    gen.append(dict(name=n, body=e["body"], head=e["head"], sex=e["sex"], eth=e["eth"], age=e["age"], roles=e["roles"],
                    top=e["top"][1] if e["top"] and st.get("top") else None, topLum=st["top"]["lum"] if st.get("top") else 0,
                    bottom=e["bottom"][1] if e["bottom"] and st.get("bottom") else None,
                    bottomLum=st["bottom"]["lum"] if st.get("bottom") else 0,
                    headSlot=(("scarf" if e["headslot"].startswith("scarf") else "hair") if hst else None),
                    headLum=hst["lum"] if hst else 0, hd=dict(bc=body_key, bn=e["body"], hc=head_key, hn=e["head"])))
    print(f"{n:22s} top {st.get('top')} bottom {st.get('bottom')} head {hst} body {body_key}")

if not only:
    with open(f"{ROOT}/src/game/rbCrowd.gen.ts", "w") as f:
        f.write("// Generated by tools/rocketbox-crowd.py: do not edit. The wider Rocketbox crowd (public/models/rb/x).\n")
        f.write("import type { RbCrowdEntry } from './crowdCatalog';\n\n")
        f.write("export const RB_CROWD: RbCrowdEntry[] = " + json.dumps(gen, indent=1) + ";\n")
    print(f"{len(gen)} people; close-up maps {len(hd_written)} files {sum(hd_written.values()) / 1e6:.1f} MB")

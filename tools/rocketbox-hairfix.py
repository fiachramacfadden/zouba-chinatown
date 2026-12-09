"""Makes every Rocketbox head's hair whole: borrowed faces on another avatar's head mesh, stray hair bands.

A body can wear another avatar's face (rocketbox-crowd.py, rocketbox-hd.py). The heads share one UV layout, but each
avatar's hair volumes (ponytails, buns, fringes) are their own UV islands. Where the body's mesh samples texels the
borrowed face never painted, the hair showed skin, background or another avatar's scrunchie: holes, strips, tan
patches. Here each head mesh's UV coverage is rasterised (rocketbox-headuv.mjs dumps it from the GLBs), and every
texel the mesh uses that the face's own mesh does not is painted from the body avatar's own head texture, its hair
recoloured (Lab mean and spread) to the face's hair. Saturated bands and clips in the hair (Medical_Female_01's
yellow band) are filled from the strands beside them.

  node tools/rocketbox-headuv.mjs <uv dir> public/models/rb/*.glb public/models/rb/x/*.glb
  python3 tools/rocketbox-hairfix.py <Rocketbox avatar folders> <uv dir>
  node tools/rocketbox-headmap.mjs <uv dir>/glb.json        (puts the low-resolution maps into the GLBs)

Writes the close-up maps (public/models/rbhd, public/models/rbhd/x/<person>_head_c.webp), the GLB head maps to
<uv dir>/lo/<glb>.webp, and points src/game/rbCrowd.gen.ts at the new close-up maps.
"""
import glob
import json
import os
import sys

import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage as ndi

SRC, UV = sys.argv[1], sys.argv[2]
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
N = 2048

# legacy GLB -> (body avatar, head avatar): as in rocketbox-hd.py
LEGACY = {
    "Male_Adult_16_MaleAdult10": ("Male_Adult_16", "Male_Adult_10"), "Male_Adult_09": ("Male_Adult_09", "Male_Adult_09"),
    "Male_Adult_01_BusinessMale06": ("Male_Adult_01", "Business_Male_06"), "Male_Adult_11_BusinessMale02": ("Male_Adult_11", "Business_Male_02"),
    "Male_Adult_11_MaleAdult17": ("Male_Adult_11", "Male_Adult_17"), "Business_Male_02": ("Business_Male_02", "Business_Male_02"),
    "Business_Male_06": ("Business_Male_06", "Business_Male_06"), "Male_Adult_15": ("Male_Adult_15", "Male_Adult_15"),
    "Female_Adult_03": ("Female_Adult_03", "Female_Adult_03"), "Female_Adult_08_FemaleAdult03": ("Female_Adult_08", "Female_Adult_03"),
    "Female_Adult_08_BusinessFemale01": ("Female_Adult_08", "Business_Female_01"),
    "Female_Adult_17_BusinessFemale03": ("Female_Adult_17", "Business_Female_03"),
    "Business_Female_03": ("Business_Female_03", "Business_Female_03"), "Female_Adult_06": ("Female_Adult_06", "Female_Adult_06"),
    "Chef_Female_01": ("Chef_Female_01", "Chef_Female_01"),
}
gen_path = f"{ROOT}/src/game/rbCrowd.gen.ts"
gen_src = open(gen_path).read()
head_txt, body_txt = gen_src[:gen_src.index("= [") + 2], gen_src[gen_src.index("= [") + 2:]
crowd = json.loads(body_txt[:body_txt.rindex("]") + 1])
JOBS = []  # (glb path, body avatar, head avatar, hd file, lo px, crowd entry or None)
for g, (b, h) in LEGACY.items():
    JOBS.append((f"{ROOT}/public/models/rb/{g}.glb", g, b, h, f"{ROOT}/public/models/rbhd/{g}_head_c.webp", 1024, None))
for e in crowd:
    if e["name"] in LEGACY:
        continue
    JOBS.append((f"{ROOT}/public/models/rb/x/{e['name']}.glb", e["name"], e["body"], e["head"], f"{ROOT}/public/models/rbhd/x/{e['hd']['hc']}_head_c.webp", 512, e))
# a face's own mesh: any GLB that wears its own face
SELF = {}
for glb, name, b, h, *_ in JOBS:
    if b == h and os.path.exists(f"{UV}/{name}.json"):
        SELF.setdefault(b, name)


def lin(a):
    return np.where(a <= 0.04045, a / 12.92, ((a + 0.055) / 1.055) ** 2.4)


def srgb(a):
    a = np.clip(a, 0, 1)
    return np.where(a <= 0.0031308, a * 12.92, 1.055 * a ** (1 / 2.4) - 0.055)


M = np.array([[0.4124, 0.3576, 0.1805], [0.2126, 0.7152, 0.0722], [0.0193, 0.1192, 0.9505]])
W = np.array([0.9505, 1.0, 1.089])


def lab(rgb):
    xyz = lin(rgb) @ M.T / W
    f = np.where(xyz > 0.008856, np.cbrt(xyz), 7.787 * xyz + 16 / 116)
    return np.stack([116 * f[..., 1] - 16, 500 * (f[..., 0] - f[..., 1]), 200 * (f[..., 1] - f[..., 2])], -1)


def rgb(L):
    fy = (L[..., 0] + 16) / 116
    f = np.stack([fy + L[..., 1] / 500, fy, fy - L[..., 2] / 200], -1)
    xyz = np.where(f ** 3 > 0.008856, f ** 3, (f - 16 / 116) / 7.787) * W
    return srgb(np.clip(xyz @ np.linalg.inv(M).T, 0, None))


def coverage(name, part="rb_head"):
    d = json.load(open(f"{UV}/{name}.json")).get(part, [])
    im = Image.new("L", (N, N), 0)
    dr = ImageDraw.Draw(im)
    for p in d:
        uv = np.array(p["uv"]).reshape(-1, 2) * N
        for i in range(0, len(p["ix"]) - 2, 3):
            dr.polygon([tuple(uv[p["ix"][i + k]]) for k in range(3)], fill=255)
    return np.asarray(im) > 0


def inpaint(img, holes, good):
    """Holes filled smoothly from the good texels around them (normalised convolution, widening until all are)."""
    out = img.copy()
    left = holes.copy()
    g = good & ~holes
    for sg in (4, 10, 24, 60, 150, 400):
        den = ndi.gaussian_filter(g.astype(np.float32), sg)
        ok = left & (den > (0.02 if sg < 400 else 1e-9))
        if ok.any():
            for c in range(3):
                num = ndi.gaussian_filter(img[..., c] * g, sg)
                out[..., c][ok] = num[ok] / den[ok]
            left &= ~ok
        if not left.any():
            break
    return out


def front_low(name):
    """Texels of the body's head mesh on the throat and upper chest (in front, below the chin): always skin."""
    d = json.load(open(f"{UV}/{name}.json")).get("rb_head", [])
    if not d or "pos" not in d[0]:
        return np.zeros((N, N), bool)
    im = Image.new("I", (N, N), 0)
    dr = ImageDraw.Draw(im)
    cents = [np.zeros(3)]
    for p in d:
        uv = np.array(p["uv"]).reshape(-1, 2) * N
        P = np.array(p["pos"]).reshape(-1, 3)
        for i in range(0, len(p["ix"]) - 2, 3):
            t = [p["ix"][i + k] for k in range(3)]
            cents.append(P[t].mean(0))
            dr.polygon([tuple(uv[k]) for k in t], fill=len(cents) - 1)
    a = np.asarray(im)
    C = np.array(cents)
    y, z = C[1:, 1], C[1:, 2]
    fl = (z > z.min() + 0.52 * (z.max() - z.min())) & (y < y.min() + 0.47 * (y.max() - y.min()))
    # (never the teeth, tongue and eyeballs: they sit in front, as low as the mouth)
    return (a > 0) & np.concatenate([[False], fl])[a] & ~EYES


def own_texture(avatar):
    f = glob.glob(f"{SRC}/{avatar}/*_head_color.tga") or sorted(glob.glob(f"{SRC}/{avatar}/*_head_color_a.tga"))
    im = Image.open(f[0]).convert("RGB").transpose(Image.FLIP_TOP_BOTTOM).resize((N, N), Image.LANCZOS)
    return np.asarray(im).astype(np.float32) / 255


def fill_up(img, holes, good):
    """Each hole texel takes the nearest good texel straight along its column (strands run that way), else the
    nearest anywhere."""
    img = img.copy()
    hy, hx = np.nonzero(holes)
    src = np.full((len(hy), 2), -1)
    for step in range(1, 400, 3):
        left = src[:, 0] < 0
        if not left.any():
            break
        for sgn in (1, -1):
            yy_ = np.clip(hy + sgn * step, 0, N - 1)
            ok = left & good[yy_, hx] & (src[:, 0] < 0)
            src[ok, 0], src[ok, 1] = yy_[ok], hx[ok]
    left = src[:, 0] < 0
    if left.any():
        idx = ndi.distance_transform_edt(~good, return_distances=False, return_indices=True)
        src[left, 0], src[left, 1] = idx[0][hy[left], hx[left]], idx[1][hy[left], hx[left]]
    img[hy, hx] = img[src[:, 0], src[:, 1]]
    return img


yy, xx = np.mgrid[0:N, 0:N] / N           # GLB image coordinates: v down from the top (the TGA flipped)
# hair-only volumes (upright: the lower part of the atlas), not the eye, teeth and tongue pieces
EYES = ((xx < 0.2) & (yy < 0.36)) | (((xx - 0.263) / 0.06) ** 2 + ((yy - 0.066) / 0.06) ** 2 < 1)
ISLANDS = (yy < 0.45) & ~EYES
FACE = (((xx - 0.5) / 0.17) ** 2 + ((1 - yy - 0.33) / 0.22) ** 2 < 1)
written, done = {}, {}
SCARF_HEADS = {"Female_Adult_06", "Female_Child_02"}   # tudung and hijab faces


def hair_weight(img):
    """0..1 hair per texel: nearer the head's own hair colour (the scalp either side of the face) than its skin."""
    L = lab(img)
    painted = ndi.binary_closing(img.max(-1) > 0.012, iterations=3)
    ref = (yy > 0.6) & ~ndi.binary_dilation(FACE, iterations=40) & painted
    if ref.sum() < 1000:
        return np.zeros(img.shape[:2], np.float32)
    dark = ref & (L[..., 0] < np.percentile(L[..., 0][ref], 85) + 5)
    hm, sm = L[dark].mean(0), L[FACE & painted].mean(0)
    dh, ds = np.linalg.norm(L - hm, axis=-1), np.linalg.norm(L - sm, axis=-1)
    w = np.clip((ds - dh) / 15 + 0.5, 0, 1) * painted * ~EYES
    w *= 1 - ndi.gaussian_filter((((xx - 0.5) / 0.13) ** 2 + ((1 - yy - 0.36) / 0.16) ** 2 < 1).astype(np.float32), 8)
    return ndi.gaussian_filter(w.astype(np.float32), 2)


def flatten_hair(img, hair):
    """One hair colour over the whole head, strand detail kept: the low-frequency brightness and colour of the hair
    (islands from another avatar, the scalp halves either side of a UV seam, black or bleached patches) all go to the
    hair's mean, and only the fine strand detail of each texel stays (its ratio to the local mean, clamped)."""
    m = hair > 0.5
    if m.sum() < 2000:
        return img
    li = lin(img)
    Y = (li * [0.2126, 0.7152, 0.0722]).sum(-1)
    wm = m.astype(np.float32)
    def mblur(x, s):
        return ndi.gaussian_filter(x * wm, s) / np.maximum(ndi.gaussian_filter(wm, s), 1e-4)
    e = 0.004
    d = np.clip((Y + e) / (mblur(Y, 14) + e), 0.5, 1.45)
    # (softer strand contrast: islands painted for other heads run their strands their own way)
    d = d ** np.where(ISLANDS, 0.7, 0.95)
    # (the strand texture of the hair proper, not its patches: the median of the darker 80%, as hair_weight does)
    # (the face's own hair, the scalp either side of it, sets the colour: the islands follow it)
    r = m & (yy > 0.45)
    r = r if r.sum() > 2000 else m
    Ym = Y[r]
    sel = Ym < np.percentile(Ym, 80)
    M = max(float(Ym[sel].mean()), 0.014)        # (never a flat #000 helmet: black hair is ~1.5% albedo)
    col = (li[r] * sel[:, None]).sum(0)
    col = col / max(1e-6, (col * [0.2126, 0.7152, 0.0722]).sum())
    col = 0.6 * col + 0.4                                  # (a little of its own hue, the tint does the rest)
    new = srgb(np.clip(col * (M * d)[..., None], 0, 1))
    w = np.clip(hair, 0, 1)[..., None]
    return img * (1 - w) + new * w


ONLY = os.environ.get("ONLY")  # (a trial on a few heads: previews only, nothing written)
for glb, name, b, h, hd, lo_px, e in JOBS:
    if ONLY and name not in ONLY.split(","):
        continue
    if not os.path.exists(f"{UV}/{name}.json") or not os.path.exists(hd):
        print(f"{name:34s} skipped (no uv or close-up map)")
        continue
    t = np.asarray(Image.open(hd).convert("RGB").resize((N, N), Image.LANCZOS)).astype(np.float32) / 255
    # (padded well past the triangles: mip levels and filtering sample the texels around an island too)
    cov = ndi.binary_dilation(coverage(name), iterations=8)
    # painted: anything but the empty black of the atlas (black hair is very dark too: close its gaps)
    painted = ndi.binary_erosion(ndi.binary_closing(t.max(-1) > 0.012, iterations=3), iterations=2)
    face_cov = ndi.binary_erosion(coverage(SELF[h]), iterations=2) if h in SELF else painted
    # only the hair volumes' islands: the scalp, face and neck are the same on every head
    # (where both meshes use an island texel it still belongs to different geometry: a scrunchie on one head is
    # a ponytail on the other, so the body's own island is used throughout)
    need = cov & ISLANDS
    unp = np.zeros((N, N), bool)
    fl = ndi.binary_dilation(front_low(name), iterations=4)
    out = t.copy()
    changed = False
    if b != h and need.sum() > 400:
        own = own_texture(b)
        Lo_all, Lt_all = lab(own), lab(t)
        # reference hair: the scalp lobes either side of the face; reference skin: the face itself
        HAIR_REF = (yy > 0.6) & ~ndi.binary_dilation(FACE, iterations=40)
        def ref(img, L, m):
            sel = m & (img.max(-1) > 0.012)
            return L[sel].mean(0), np.clip(L[sel].std(0), 0.5, None)
        def dark(img, L):  # the hair proper, not the skin showing at a parting
            sel = HAIR_REF & (img.max(-1) > 0.012)
            return L[..., 0] < np.percentile(L[..., 0][sel], 85) + 5
        oh = ref(own, Lo_all, HAIR_REF & dark(own, Lo_all)); th = ref(t, Lt_all, HAIR_REF & dark(t, Lt_all))
        os_ = ref(own, Lo_all, FACE); ts = ref(t, Lt_all, FACE)
        def move(L, a, b):
            k = np.clip(b[1] / a[1], 0.25, 2.0)
            k[1:] = np.minimum(k[1:], 0.5)   # never amplify the chroma spread (blonde to black went olive)
            return (L - a[0]) * k + b[0]
        Lh, Ls = move(Lo_all, oh, th), move(Lo_all, os_, ts)
        # each texel of the body's own island: hair or skin, by which reference it sits nearer to
        dh = np.linalg.norm(Lo_all - oh[0], axis=-1); ds = np.linalg.norm(Lo_all - os_[0], axis=-1)
        ws = np.clip((dh - ds) / 20 + 0.5, 0, 1)[..., None]
        rec = np.clip(rgb(Lh * (1 - ws) + Ls * ws), 0, 1)
        # the neck and shoulders are the same on every head: keep the face's own skin there (no seams)
        # (and the face's own white or pale hair ties, which on this mesh are hair)
        tie = cov & ISLANDS & (Lt_all[..., 0] > 75) & (np.hypot(Lt_all[..., 1], Lt_all[..., 2]) < 15)
        # where the face's own mesh shows skin (the neck, the nape) its skin stays, whatever the body's texture has
        dth = np.linalg.norm(Lt_all - th[0], axis=-1); dts = np.linalg.norm(Lt_all - ts[0], axis=-1)
        t_skin = painted & face_cov & (dts < dth)
        need &= ((ws[..., 0] < 0.5) | ~painted | ndi.binary_dilation(tie, iterations=4)) & ~t_skin
        # (thin lines and specks are a necklace or a strap on the body's own texture, not hair)
        need = ndi.binary_closing(ndi.binary_opening(need, iterations=6), iterations=3) & cov
        lab_, n = ndi.label(need)
        if n:
            sz = ndi.sum(need, lab_, range(1, n + 1))
            need = np.isin(lab_, 1 + np.nonzero(sz > 6000)[0])
        # and wherever the body's mesh samples texels the face's texture never painted (the atlas corners: a black
        # triangle at the crown otherwise)
        unp = ndi.binary_dilation(coverage(name), iterations=3) & ndi.binary_dilation(t.max(-1) < 0.012, iterations=2) & ~EYES & ~ISLANDS
        need |= unp
        # hair ties, clips and stray bright cards of the body's own texture read as white blobs once recoloured
        Lr = lab(rec)
        blob = need & (Lr[..., 0] > th[0][0] + 35)
        if blob.sum():
            rec = fill_up(rec, ndi.binary_dilation(blob, iterations=3), need & ~blob)
        # bands and ties woven into the body's own hair (Female_Adult_15's gold band): more colourful than the hair
        Lr = lab(rec)
        loud = need & (np.hypot(Lr[..., 1] - th[0][1], Lr[..., 2] - th[0][2]) > 14)
        loud = ndi.binary_dilation(ndi.binary_opening(loud, iterations=1), iterations=3) & need
        if loud.sum():
            rec = fill_up(rec, loud, need & ~loud)
        w = np.maximum(ndi.gaussian_filter(need.astype(np.float32), 1.2), need)[..., None]
        out = out * (1 - w) + rec * w
        changed = True
    # bands and clips: strongly saturated texels in the hair, outside the face
    L = lab(out)
    C = np.hypot(L[..., 1], L[..., 2])
    hairish = cov & ~FACE & (L[..., 0] < 75)
    hue = np.degrees(np.arctan2(L[..., 2], L[..., 1]))
    stray = hairish & (C > 40) & (hue > 72) & (hue < 160)  # yellow, gold, green bands; never skin (hue ~50-65)
    stray = ndi.binary_opening(stray, iterations=2)
    if stray.sum() > 300:
        stray = ndi.binary_dilation(stray, iterations=5) & ~FACE
        good = (yy > 0.6) & ~ndi.binary_dilation(FACE, iterations=40) & ~stray & (out.max(-1) > 0.03) & (L[..., 0] < 60) & (C < 22)
        out = fill_up(out, stray, good)
        changed = True
    print(f"{name:34s} {b}+{h}: islands {int(need.sum()):7d} px, bands {int(stray.sum()):6d} px{'' if changed else ' (unchanged)'}")
    # hair weight in the alpha channel (stored as 1 - hair / 2, so a map without alpha means no hair): the head shader
    # gives hair its strand highlight there (peopleHd.ts rbSkinShader)
    hair = hair_weight(out)
    # every hair-volume island is hair, whatever its colour (white ties and strips included)
    # (not the neck and nape skin that shares the islands' part of the atlas: anything near the face's skin colour)
    Lq = lab(out)
    sk = Lq[FACE & (out.max(-1) > 0.03)].mean(0)
    isl = cov & ISLANDS & ndi.binary_opening(np.linalg.norm(Lq - sk, axis=-1) > 22, iterations=5)
    # (whole hair volumes only: a necklace's beads or lace on the neck are small specks)
    lab_, n = ndi.label(isl)
    if n:
        sz = ndi.sum(isl, lab_, range(1, n + 1))
        isl = np.isin(lab_, 1 + np.nonzero(sz > 6000)[0])
    # the throat and chest: skin (the face's own where it painted any, else the skin beside it)
    # (skin: near the face's skin colour and smooth; specks of lace, beads and smudges are neither)
    s_ok = (out.max(-1) > 0.03) & (np.linalg.norm(Lq - sk, axis=-1) < 16)
    s_ok &= np.abs(Lq[..., 0] - ndi.gaussian_filter(Lq[..., 0], 4)) < 4
    s_ok = ndi.binary_erosion(s_ok, iterations=2)
    if fl.any():
        sm = ndi.gaussian_filter(fl.astype(np.float32), 2)[..., None]
        # (only what is plainly not skin: much darker, or far off its colour; jaw shading and blush stay)
        dE = np.linalg.norm(Lq - sk, axis=-1)
        # (lace and beads are specks darker than the skin around them; a smooth chin shadow is not)
        foreign = fl & (((ndi.grey_closing(Lq[..., 0], size=11) - Lq[..., 0] > 9) & (Lq[..., 0] < sk[0] - 8))
                        | (dE > 40) | (Lq[..., 0] < sk[0] - 35))
        hole = ndi.binary_dilation(foreign, iterations=3) & fl
        s_ok = s_ok | (fl & ~hole & (dE < 30))
        flt = inpaint(out, hole, s_ok)
        # (no darker blotch: the filled skin is as light as the face's, with a fine grain)
        Lf = lab(flt)
        Lf[..., 0] = np.where(hole, np.maximum(Lf[..., 0], sk[0] - 4), Lf[..., 0])
        Lf[..., 1:] = np.where(hole[..., None], 0.5 * Lf[..., 1:] + 0.5 * sk[1:], Lf[..., 1:])
        grain = ndi.gaussian_filter(np.random.default_rng(7).normal(0, 1, Lf.shape[:2]), 1.2) * 2.5
        Lf[..., 0] += np.where(hole, grain, 0)
        flt = np.clip(rgb(Lf), 0, 1)
        if ONLY and os.environ.get("DBG"):
            from PIL import Image as _I
            q = np.asarray(_I.open(f"{UV}/dbg2_{name}.jpg")) if False else None
            ys, xs = np.nonzero(fl & (out.max(-1) < 0.08) & (yy > 0.25) & (yy < 0.45))
            print("dark in fl", len(ys), "sample", ys[:3], xs[:3], "flt", flt[ys[:3], xs[:3]].round(3).tolist(), "sm", sm[ys[:3], xs[:3], 0].round(2).tolist())
        out = out * (1 - sm) + flt * sm
        Lq = lab(out)
        if ONLY and os.environ.get("DBG"):
            print("dark after", int((fl & (out.max(-1) < 0.08)).sum()))
        if ONLY and os.environ.get("DBG"):
            Image.fromarray((np.clip(out, 0, 1) * 255).astype(np.uint8)).resize((700, 700)).save(f"{UV}/dbg2_{name}.jpg")
            Image.fromarray((np.stack([fl & ~s_ok, s_ok, fl], -1) * 255).astype(np.uint8)).resize((700, 700)).save(f"{UV}/dbg3_{name}.png")
        Lq = lab(out)
    isl = isl & ~fl
    # (skin-coloured patches inside a hair volume, a bun's or a ponytail's: hair too, filled from the hair around)
    inner = ndi.binary_fill_holes(isl) & ~isl
    if inner.sum():
        out = inpaint(out, ndi.binary_dilation(inner, iterations=2) & ~fl, isl)
        Lq = lab(out)
        isl |= inner
    hair = hair * ~ndi.binary_dilation(fl, iterations=2)
    # thin dark wisps the face's own texture painted over its skin (strands across a cheek or the neck): on
    # another body's mesh they land on the neck as lines. Outside the face, the ears and the hair.
    EARS = (((xx - 0.243) / 0.07) ** 2 + ((yy - 0.64) / 0.08) ** 2 < 1) | (((xx - 0.757) / 0.07) ** 2 + ((yy - 0.64) / 0.08) ** 2 < 1)
    if b != h:
        Lw = Lq[..., 0]
        # (thin lines below the ears, wider blots only in the neck band of the atlas: never on a cheek)
        wisp = (((ndi.grey_closing(Lw, size=7) - Lw > 5) & (yy < 0.6) & ~ndi.binary_dilation(FACE, iterations=40))
                | ((ndi.grey_closing(Lw, size=25) - Lw > 12) & ISLANDS)) \
            & ((hair < 0.3) | (ISLANDS & ~ndi.binary_dilation(isl, iterations=3))) & ~EARS & ~EYES & cov
        wisp &= ndi.binary_dilation(near_skin_all := (np.linalg.norm(Lq - sk, axis=-1) < 25), iterations=6)
        if wisp.sum() > 50:
            out = inpaint(out, ndi.binary_dilation(wisp, iterations=2), near_skin_all & ~wisp)
            Lq = lab(out)
    # dark specks left in the island band (lace or beads of the body's own top, on the neck): the skin around them
    near_skin = np.linalg.norm(Lq - sk, axis=-1) < 22
    speck = ISLANDS & cov & ~isl & ~fl & ~near_skin & ~ndi.binary_dilation(isl, iterations=3) & (Lq[..., 0] < 55)
    if speck.sum():
        out = inpaint(out, ndi.binary_dilation(speck, iterations=2) & ~isl, near_skin & ~speck)
        hair = hair * ~ndi.binary_dilation(speck, iterations=4)
    isl = isl.astype(np.float32)
    hair = np.maximum(hair, ndi.gaussian_filter(isl, 2) * isl)
    if ONLY and os.environ.get("DBG"):
        dbg = np.stack([fl, hair > 0.5, isl > 0.5], -1).astype(np.uint8) * 255
        Image.fromarray(dbg).resize((700, 700)).save(f"{UV}/dbg_{name}.png")
    # (the unpainted corners: carry on whatever surrounds them, colour and hair alike: the crown is hair on a
    # haired head and scalp on a bald one)
    if unp.any():
        # (the corners are the back of the crown: hair, unless the head has next to none)
        hairy = unp if (hair[cov] > 0.5).mean() > 0.15 else np.zeros_like(unp)
        if hairy.any():
            out = inpaint(out, hairy, (hair > 0.5) & ~unp)
            hair = np.where(hairy, 1.0, hair)
        rest = unp & ~hairy
        if rest.any():
            out = inpaint(out, rest, (out.max(-1) > 0.03) & (hair < 0.5) & ~unp & ~EYES & cov)
    if h in SCARF_HEADS:
        hair = np.zeros_like(hair)   # (a headscarf is cloth: no flattening, no strand highlight)
    out = flatten_hair(out, hair)
    changed = True
    # (alpha 1 - hair / 2, never below one half: browsers that premultiply decoded images keep the hair's colour)
    rgba = np.concatenate([np.clip(out, 0, 1), 1 - 0.5 * np.clip(hair, 0, 1)[..., None]], -1)
    im = Image.fromarray((rgba * 255 + 0.5).astype(np.uint8), "RGBA")
    if ONLY:
        Image.fromarray((np.clip(out, 0, 1) * 255).astype(np.uint8)).resize((700, 700)).save(f"{UV}/prev_{name}.jpg")
        continue
    if e is None or not changed:
        dst = hd
    else:
        dst = f"{ROOT}/public/models/rbhd/x/{name}_head_c.webp"
        e["hd"]["hc"] = name
    if e is not None and e.get("headSlot") == "hair":
        # the hair tint covers all of the hair now, the body's own islands included (no two-tone hair)
        mp = f"{ROOT}/public/models/rb/x/{name}.mask.webp"
        mk = np.asarray(Image.open(mp).convert("RGB")).copy()
        hb = np.asarray(Image.fromarray((hair * 255).astype(np.uint8)).resize((256, 256), Image.BOX))
        mk[..., 2] = hb
        Image.fromarray(mk).save(mp, "WEBP", lossless=True, quality=100, method=6)
        ll = (lin(out) * [0.2126, 0.7152, 0.0722]).sum(-1)
        e["headLum"] = round(float((ll * hair).sum() / max(1.0, hair.sum())), 4)
    if dst in done:
        written[glb] = done[dst]
        continue
    # (exact: the colour under part-transparent texels kept as it is)
    im.save(dst, "WEBP", quality=80, method=6, exact=True)
    os.makedirs(f"{UV}/lo", exist_ok=True)
    # (colour and alpha resized apart: an RGBA resize premultiplies them)
    lo_rgb = im.convert("RGB").resize((lo_px, lo_px), Image.LANCZOS)
    lo_a = im.getchannel("A").resize((lo_px, lo_px), Image.LANCZOS)
    lo_rgb.putalpha(lo_a)
    lo_rgb.save(f"{UV}/lo/{name}.webp", "WEBP", quality=88, method=6, exact=True)
    written[glb] = done[dst] = f"{UV}/lo/{name}.webp"
if ONLY:
    sys.exit(0)
json.dump(written, open(f"{UV}/glb.json", "w"), indent=1)
open(gen_path, "w").write(head_txt + json.dumps(crowd, indent=1) + ";\n")
print(f"{len(written)} head maps written")

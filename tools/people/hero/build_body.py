"""Stage 1: the body. Morphs the CC0 MakeHuman base mesh to the character, binds it to the crowd's skeleton
(the Rocketbox biped: same bone names, same rest orientations as the crowd's clips expect), subdivides, and
writes  <out>/<name>_work.npz  (everything later stages need)  and  public/models/hero/<name>_body.glb.

    python3 tools/people/hero/build_body.py [character]
"""
import importlib
import json
import os
import sys

import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import glbio  # noqa: E402
import mhlib  # noqa: E402

ROOT = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..", ".."))
OUT = os.environ.get("HERO_OUT", f"{ROOT}/out/hero")
RB_TEMPLATE = f"{ROOT}/public/models/rb/x/cf_auntie_cardigan.glb"  # any crowd woman: the bind pose of the shared rig

# crowd bone -> (MakeHuman joint for its position, how its bind rotation is found, joint it aims at)
#   keep: the crowd rig's own world rotation (trunk: both figures stand upright in bind)
#   swing: rotate the crowd rig's rotation so the bone points along the MakeHuman limb (A-pose differences)
#   yaw: turn about the vertical only (feet stay flat)
SIDES = (("Left", "l"), ("Right", "r"))
BONES = [
    ("Bip01", None, "joint-pelvis", "keep", None),
    ("Pelvis", "Bip01", "joint-pelvis", "keep", None),
    ("Spine", "Pelvis", ("joint-spine-4", "joint-spine-3"), "keep", None),
    ("Spine1", "Spine", "joint-spine-2", "keep", None),
    ("Spine2", "Spine1", "joint-spine-1", "keep", None),
    ("Neck", "Spine2", "joint-neck", "keep", None),
    ("Head", "Neck", "joint-head", "keep", None),
    ("HeadTop_End", "Head", "TOP", "keep", None),
    # her own bones (not in the crowd rig, so no clip moves them): world-aligned in bind, +Z forward
    ("HeroEyeL", "Head", "joint-l-eye", "world", None),
    ("HeroEyeR", "Head", "joint-r-eye", "world", None),
]
FINGERS = {0: 1, 1: 2, 2: 3, 3: 4, 4: 5}  # crowd finger index -> MakeHuman finger (1 = thumb)
for S, s in SIDES:
    BONES += [
        (f"{S}Shoulder", "Neck", f"joint-{s}-clavicle", "swing", f"joint-{s}-shoulder"),
        (f"{S}Arm", f"{S}Shoulder", f"joint-{s}-shoulder", "swing", f"joint-{s}-elbow"),
        (f"{S}ForeArm", f"{S}Arm", f"joint-{s}-elbow", "swing", f"joint-{s}-hand"),
        (f"{S}Hand", f"{S}ForeArm", f"joint-{s}-hand", "swing", f"joint-{s}-finger-3-1"),
    ]
    for rf, mf in FINGERS.items():
        par = f"{S}Hand"
        for seg in range(3):
            name = f"Bip01_{S[0]}_Finger{rf}{seg if seg else ''}"
            BONES.append((name, par, f"joint-{s}-finger-{mf}-{seg + 1}", "swing", f"joint-{s}-finger-{mf}-{seg + 2}"))
            par = name
    BONES += [
        (f"{S}UpLeg", "Pelvis", f"joint-{s}-upper-leg", "swing", f"joint-{s}-knee"),
        (f"{S}Leg", f"{S}UpLeg", f"joint-{s}-knee", "swing", f"joint-{s}-ankle"),
        (f"{S}Foot", f"{S}Leg", f"joint-{s}-ankle", "yaw", f"joint-{s}-toe-2-1"),
        (f"{S}ToeBase", f"{S}Foot", f"joint-{s}-foot-1", "yaw", f"joint-{s}-toe-2-3"),
    ]

# MakeHuman default-rig bone -> crowd bone (weights are summed)
def weight_map(mh_bone):
    b = mh_bone
    side = "Left" if b.endswith(".L") else "Right" if b.endswith(".R") else ""
    core = b[:-2] if side else b
    if core in ("root", "spine05", "pelvis"):
        return "Pelvis"
    if core in ("spine04", "spine03"):
        return "Spine"
    if core in ("spine02", "breast"):
        return "Spine1"
    if core == "spine01":
        return "Spine2"
    if core in ("neck01", "neck02"):
        return "Neck"
    if core in ("clavicle", "shoulder01"):
        return side + "Shoulder"
    if core.startswith("upperarm"):
        return side + "Arm"
    if core.startswith("lowerarm"):
        return side + "ForeArm"
    if core == "wrist" or core.startswith("metacarpal"):
        return side + "Hand"
    if core.startswith("finger"):
        f, seg = int(core[6]), int(core[8])
        return f"Bip01_{side[0]}_Finger{f - 1}{seg - 1 if seg > 1 else ''}"
    if core.startswith("upperleg"):
        return side + "UpLeg"
    if core.startswith("lowerleg"):
        return side + "Leg"
    if core == "foot":
        return side + "Foot"
    if core.startswith("toe"):
        return side + "ToeBase"
    return "Head"  # neck03, head, jaw, eyes, tongue and every face muscle bone


def swing(a, b):
    """Smallest rotation taking unit vector a to unit vector b."""
    a = a / np.linalg.norm(a)
    b = b / np.linalg.norm(b)
    v = np.cross(a, b)
    c = float(a @ b)
    if c < -0.999999:
        raise ValueError("opposite vectors")
    k = np.array([[0, -v[2], v[1]], [v[2], 0, -v[0]], [-v[1], v[0], 0]])
    return np.eye(3) + k + k @ k / (1 + c)


EXPRESSIONS = None  # filled by build(): morph name -> {expression unit: weight}


def shape(char):
    """The character's rest shape: (base, vertices in metres with the soles on y = 0, scale applied to targets)."""
    b = mhlib.Base()
    v = b.v.copy()
    mhlib.macro(v, **char.MACRO)
    for rel, w in char.DETAILS:
        if "/lr-" in rel:
            mhlib.apply(v, rel.replace("/lr-", "/l-"), w)
            mhlib.apply(v, rel.replace("/lr-", "/r-"), w)
        else:
            mhlib.apply(v, rel, w)
    body = b.vgroups["body"]
    h = v[body, 1].max() - v[body, 1].min()
    k = char.STATURE / h
    v *= k
    v[:, 1] -= v[body, 1].min()
    return b, v, k


def skeleton(b, v):
    """Bind matrices (world, metres) of the crowd rig fitted to the character."""
    j = glbio.read_json(RB_TEMPLATE)
    W, _ = glbio.node_world(j)
    names = [n.get("name", "") for n in j["nodes"]]
    rb_rot = {}
    for n in set(x[0] for x in BONES):
        if n not in names:
            rb_rot[n] = np.eye(3)
            continue
        m = W[names.index(n)][:3, :3]
        rb_rot[n] = m / np.linalg.norm(m, axis=0, keepdims=True)
    body = b.vgroups["body"]

    def jp(spec):
        if spec == "TOP":
            p = b.joint(v, "joint-head-2").copy()
            p[1] = v[body, 1].max()
            return p
        if isinstance(spec, tuple):
            return np.mean([b.joint(v, s) for s in spec], axis=0)
        return b.joint(v, spec)

    out = {}
    for name, parent, pos, mode, aim in BONES:
        p = jp(pos)
        R = rb_rot[name]
        if mode == "swing":
            R = swing(R[:, 0], jp(aim) - p) @ R
        elif mode == "yaw":
            d = jp(aim) - p
            fwd_rb = R[:, 0] if "Toe" in name else R[:, 1]  # the biped foot's x points down, its y forward
            a0 = np.arctan2(fwd_rb[0], fwd_rb[2])
            a1 = np.arctan2(d[0], d[2])
            c, s = np.cos(a1 - a0), np.sin(a1 - a0)
            R = np.array([[c, 0, s], [0, 1, 0], [-s, 0, c]]) @ R
        m = np.eye(4)
        m[:3, :3] = R
        m[:3, 3] = p
        out[name] = (parent, m)
    return out


def weights(b):
    w = json.load(open(f"{mhlib.MH}/rigs/standard/weights.default.json"))["weights"]
    bones = [x[0] for x in BONES]
    Wm = np.zeros((b.n, len(bones)))
    for mh_bone, pairs in w.items():
        col = bones.index(weight_map(mh_bone))
        a = np.array(pairs).reshape(-1, 2)
        np.add.at(Wm[:, col], a[:, 0].astype(int), a[:, 1])
    return bones, Wm


# Expression shapes built from MakeHuman's expression units (asian set). Values are unit weights.
U = "expression/units/asian/"
EXPR = {
    "blinkL": {"eye-left-closure": 1.0},
    "blinkR": {"eye-right-closure": 1.0},
    "squintL": {"eye-left-slit": 1.0},
    "squintR": {"eye-right-slit": 1.0},
    "wideL": {"eye-left-opened-up": 1.0},
    "wideR": {"eye-right-opened-up": 1.0},
    "browUpL": {"eyebrows-left-up": 1.0},
    "browUpR": {"eyebrows-right-up": 1.0},
    "browInnerUp": {"eyebrows-left-inner-up": 1.0, "eyebrows-right-inner-up": 1.0},
    "browDown": {"eyebrows-left-down": 1.0, "eyebrows-right-down": 1.0},
    "smile": {"mouth-corner-puller": 1.0},
    "smileOpen": {"mouth-corner-puller": 0.8, "mouth-open": 0.25, "mouth-elevation": 0.3},
    "frown": {"mouth-depression": 1.0},
    "jawOpen": {"mouth-open": 1.0},
    "lipsPart": {"mouth-parling": 1.0},
    "pucker": {"mouth-pursing": 1.0},
    "funnel": {"mouth-protusion": 1.0},
    "press": {"mouth-compression": 1.0},
    "wide": {"mouth-retraction": 1.0},
    "upperUp": {"mouth-elevation": 1.0},
    "lowerDown": {"mouth-depression-retraction": 1.0},
    "noseWrinkle": {"nose-left-elevation": 1.0, "nose-right-elevation": 1.0},
    "neckTense": {"neck-platysma": 1.0},
    "browOuterUpL": {"eyebrows-left-extern-up": 1.0},
    "browOuterUpR": {"eyebrows-right-extern-up": 1.0},
    "lipsOut": {"mouth-eversion": 1.0},
    "nostrils": {"nose-left-dilatation": 1.0, "nose-right-dilatation": 1.0},
    "mouthSide": {"mouth-part-later": 1.0},
    "cheekUp": {"mouth-upward-retraction": 1.0},
}
# one-sided versions of a symmetric unit, split at the midline with a soft blend: (new name, source name, side)
EXPR_HALVES = [("smileL", "smile", 1), ("smileR", "smile", -1)]


def build(name):
    char = importlib.import_module(f"characters.{name}")
    b, v, k = shape(char)
    skel = skeleton(b, v)
    bones, Wm = weights(b)
    expr = {}
    for en, units in EXPR.items():
        d = np.zeros((b.n, 3))
        for u, w in units.items():
            d += mhlib.dense(b.n, U + u, w)
        expr[en] = d * k
    expr = {en: d for en, d in expr.items() if np.abs(d).max() > 0}
    for new, src, sx in EXPR_HALVES:
        w = np.clip(0.5 + sx * v[:, 0] / 0.016, 0, 1)
        expr[new] = expr[src] * (w * w * (3 - 2 * w))[:, None]
    os.makedirs(OUT, exist_ok=True)
    np.savez_compressed(
        f"{OUT}/{name}_work.npz", v=v, scale=k, faces=b.faces, fuv=b.fuv, vt=b.vt, fgroup=b.fgroup, groups=np.array(b.groups),
        bones=np.array(bones), bone_parent=np.array([skel[n][0] or "" for n in bones]), bind=np.stack([skel[n][1] for n in bones]), weights=Wm.astype(np.float32),
        expr_names=np.array(list(expr)), expr=np.stack(list(expr.values())).astype(np.float32),
        **{"vg_" + g: i for g, i in b.vgroups.items() if g.startswith("helper") or g.startswith("joint")},
    )
    print(f"{name}: stature {v[b.vgroups['body'], 1].max():.3f} m, scale {k:.4f}, hip {skel['Pelvis'][1][1, 3]:.3f} m, eye {b.joint(v, 'joint-l-eye')[1]:.3f} m")
    return b, v, skel, bones, Wm, expr


# ---------------------------------------------------------------------------------------- export

NOSE_TIP = 294  # base-mesh vertex at the tip of the nose (the topology never changes)

# The head's own atlas is twice as tall as it is wide (the head island of the base layout has that shape), and the
# face is magnified in it: the layout is warped about the nose so the face gets about twice the texels of the scalp.
HEAD_ASPECT = 0.5  # texture width / height
HEAD_WARP = (1.0, 0.9)  # magnification at the nose is 1 + k per axis; the far edges shrink by the same factor
HEAD_LEVEL = 1  # subdivision level of the hero head


def _warp(t, c, k):
    """Monotonic map of 0..1 onto itself that magnifies around c by (1 + k)."""
    s = np.where(t >= c, (t - c) / max(1 - c, 1e-9), (c - t) / max(c, 1e-9))
    s2 = (1 + k) * s / (1 + k * s)
    return np.where(t >= c, c + s2 * (1 - c), c - s2 * c)


def head_islands(b):
    """Faces of the head by UV island: {'head', 'socket_l', 'socket_r', 'mouth'} -> face mask over all faces."""
    isl = b.uv_islands()
    body = np.zeros(len(b.faces), bool)
    body[b.group_faces("body")] = True
    head_id = isl[np.nonzero((b.faces == NOSE_TIP).any(axis=1) & body)[0][0]]
    head = (isl == head_id) & body
    hv = np.zeros(b.n, bool)
    hv[b.faces[head].ravel()] = True
    out = {"head": head}
    sizes = np.bincount(isl[body])
    for i in np.unique(isl[body]):
        if i == head_id or sizes[i] > 2000:
            continue
        m = (isl == i) & body
        if not hv[b.faces[m].ravel()].any():
            continue  # not joined to the head
        c = b.v[b.faces[m].ravel()].mean(axis=0)
        key = "mouth" if abs(c[0]) < 0.005 else "socket_l" if c[0] > 0 else "socket_r"
        out[key] = m
    return out


_head_uv_cache = {}


def head_uv(b):
    """The head atlas: per-UV-index coordinates (same indexing as b.vt, v up) and the mask of head faces."""
    if id(b) in _head_uv_cache:
        return _head_uv_cache[id(b)]
    out = b.vt.copy()
    isl = head_islands(b)
    is_head = np.zeros(len(b.faces), bool)
    for m in isl.values():
        is_head |= m
    m = isl["head"]
    ui = np.unique(b.fuv[m])
    lo, hi = b.vt[ui].min(axis=0), b.vt[ui].max(axis=0)
    t = (b.vt[ui] - lo) / (hi - lo)
    f = np.nonzero(m & (b.faces == NOSE_TIP).any(axis=1))[0][0]
    c = ((b.vt[b.fuv[f][list(b.faces[f]).index(NOSE_TIP)]]) - lo) / (hi - lo)
    pad = 0.004
    for k in range(2):
        out[ui, k] = pad + (1 - 2 * pad) * _warp(t[:, k], c[k], HEAD_WARP[k])
    # the small islands (eye sockets, inside of the mouth) go in the largest free squares the head leaves
    import native
    R = 256
    tri = np.concatenate([b.fuv[m][:, [0, 1, 2]], b.fuv[m][:, [0, 2, 3]]])
    face, _ = native.raster_uv(np.stack([out[:, 0], 1 - out[:, 1]], 1), tri, R, R)
    from scipy import ndimage
    free = ndimage.binary_erosion(face < 0, iterations=3, border_value=1)
    for key, size in (("mouth", 0.11), ("socket_l", 0.075), ("socket_r", 0.075)):
        n = int(size * R)
        # a free n x n block (texture space is 1:2, so a square in the texture is n wide and n/2 tall in uv)
        nh = max(2, int(n * HEAD_ASPECT))
        ok = ndimage.minimum_filter(free.astype(np.uint8), size=(nh, n), origin=(-(nh // 2), -(n // 2)))
        ys, xs = np.nonzero(ok)
        if len(ys) == 0:
            raise RuntimeError("no room in the head atlas for " + key)
        j = np.argmax(xs + ys)  # toward the bottom-right corner
        x0, y0 = xs[j] / R, ys[j] / R
        free[ys[j]:ys[j] + nh, xs[j]:xs[j] + n] = False
        ui2 = np.unique(b.fuv[isl[key]])
        lo2, hi2 = b.vt[ui2].min(axis=0), b.vt[ui2].max(axis=0)
        k2 = min(size / (hi2[0] - lo2[0]), size * HEAD_ASPECT / (hi2[1] - lo2[1])) * 0.9
        out[ui2, 0] = x0 + size / 2 + (b.vt[ui2, 0] - (lo2[0] + hi2[0]) / 2) * k2
        out[ui2, 1] = 1 - (y0 + size * HEAD_ASPECT / 2) + (b.vt[ui2, 1] - (lo2[1] + hi2[1]) / 2) * k2 / HEAD_ASPECT * HEAD_ASPECT
    _head_uv_cache[id(b)] = (out, is_head)
    return out, is_head


# ---------------------------------------------------------------------------------------- body atlas
# The skin that shows (neck and the top of the chest, arms from mid upper arm, hands, shins and feet) gets its own
# atlas, packed from pieces of the base layout; everything under the clothes shares a small plain patch.
BODY_DENSITY = {"hand": 1.5, "neck": 1.25, "arm": 1.0, "leg": 0.8, "foot": 1.0, "covered": 0.10}
_hero_uv_cache = {}


def body_regions(b, v, Wm, bones):
    """Region name of every face of the body group ('' for faces of other groups)."""
    dom = np.array(bones)[np.argmax(Wm, axis=1)]

    def grp(n):
        side = "_l" if n.startswith("Left") or "_L_" in n else "_r" if n.startswith("Right") or "_R_" in n else ""
        if "Finger" in n or n.endswith("Hand"):
            return "hand" + side
        if n.endswith("ForeArm"):
            return "arm" + side
        if n.endswith("Arm"):
            return "uparm" + side
        if n in ("Neck", "Head", "HeadTop_End"):
            return "neck"
        if n.endswith("Foot") or n.endswith("ToeBase"):
            return "foot" + side
        if n.endswith("Leg") and not n.endswith("UpLeg"):
            return "leg" + side
        return "torso"

    vg = np.array([grp(n) for n in dom])
    out = np.full(len(b.faces), "", dtype=object)
    c = v[b.faces].mean(axis=1)
    neck_y = b.joint(v, "joint-neck")[1]
    for f in b.group_faces("body"):
        g = vg[b.faces[f]]
        vals, cnt = np.unique(g, return_counts=True)
        r = vals[cnt.argmax()]
        if r.startswith("uparm"):
            s_ = "l" if r.endswith("_l") else "r"
            sh, el = b.joint(v, f"joint-{s_}-shoulder"), b.joint(v, f"joint-{s_}-elbow")
            t = ((c[f] - sh) @ (el - sh)) / ((el - sh) @ (el - sh))
            r = "arm_" + s_ if t > 0.25 else "covered"
        elif r == "torso":
            r = "neck" if (c[f, 1] > neck_y - 0.085 and abs(c[f, 0]) < 0.105) else "covered"
        elif r.startswith("leg"):
            r = r if c[f, 1] < 0.36 else "covered"
        out[f] = r
    return out


def hero_uv(b, v, Wm, bones):
    """UVs of the whole skin: dict(vt, fuv (per face corner), vtb (base-layout coordinates of the same indices),
    is_head (per face), region (per face)). Head faces use the head atlas, body faces the body atlas."""
    if id(b) in _hero_uv_cache:
        return _hero_uv_cache[id(b)]
    hv, is_head = head_uv(b)
    reg = body_regions(b, v, Wm, bones)
    isl = b.uv_islands()
    vt = [hv]
    vtb = [b.vt]
    fuv = b.fuv.copy()
    n = len(hv)
    pieces = []
    body = np.zeros(len(b.faces), bool)
    body[b.group_faces("body")] = True
    for r in sorted(set(reg[body & ~is_head])):
        fr = body & ~is_head & (reg == r)
        for i in np.unique(isl[fr]):
            m = fr & (isl == i)
            ui = np.unique(b.fuv[m])
            lo, hi = b.vt[ui].min(axis=0), b.vt[ui].max(axis=0)
            k = BODY_DENSITY[r.split("_")[0]]
            # new indices for this piece
            re = np.full(len(b.vt), -1)
            re[ui] = n + np.arange(len(ui))
            fuv[m] = re[b.fuv[m]]
            pieces.append(dict(size=(hi - lo) * k, lo=lo, k=k, start=n, ui=ui))
            vt.append(np.zeros((len(ui), 2)))
            vtb.append(b.vt[ui])
            n += len(ui)
    # shelf packing into the unit square, scaled to fit
    order = sorted(range(len(pieces)), key=lambda i: -pieces[i]["size"][1])
    pad = 0.004

    def pack(sc):
        x = y = pad
        row = 0.0
        pos = {}
        for i in order:
            w, h = pieces[i]["size"] * sc
            if x + w + pad > 1:
                x, y, row = pad, y + row + pad, 0.0
            if y + h + pad > 1 or w + 2 * pad > 1:
                return None
            pos[i] = (x, y)
            x += w + pad
            row = max(row, h)
        return pos

    lo_s, hi_s = 0.1, 8.0
    for _ in range(40):
        mid = (lo_s + hi_s) / 2
        if pack(mid):
            lo_s = mid
        else:
            hi_s = mid
    pos = pack(lo_s)
    for i, p in enumerate(pieces):
        x, y = pos[i]
        vt[1 + i][:] = np.array([x, y]) + (b.vt[p["ui"]] - p["lo"]) * p["k"] * lo_s
    out = dict(vt=np.concatenate(vt), fuv=fuv, vtb=np.concatenate(vtb), is_head=is_head, region=reg, scale=lo_s)
    _hero_uv_cache[id(b)] = out
    return out


def top4(Wm):
    idx = np.argsort(-Wm, axis=1)[:, :4]
    w = np.take_along_axis(Wm, idx, axis=1)
    w = w / np.maximum(w.sum(axis=1, keepdims=True), 1e-9)
    idx[w == 0] = 0
    return idx, w


def write_skeleton(g, skel, bones):
    """The crowd rig as glTF nodes: root > rb_scale (0.01) > Bip01 ... in centimetres, as the crowd's clips expect."""
    root = g.node("hero")
    sc = g.node("rb_scale", root, s=[0.01, 0.01, 0.01])
    node = {}
    for n in bones:
        parent, m = skel[n]
        if parent:
            local = np.linalg.inv(skel[parent][1]) @ m
            pn = node[parent]
        else:
            local = m
            pn = sc
        node[n] = g.node(n, pn, t=local[:3, 3] * 100, r=glbio.mat_quat(local[:3, :3]))
    inv = []
    for n in bones:
        m = skel[n][1].copy()
        m[:3, :3] *= 0.01  # the bone's world matrix carries rb_scale
        inv.append(np.linalg.inv(m))
    skin = g.skin([node[n] for n in bones], inv)
    return root, skin


def surface(b, v, Wm, expr, level, groups=("body",), remap=True, rigid_to=None, faces=None, uv=None, extra=None, sculpt=None, uvset=None):
    """A surface of the base mesh at a subdivision level, as render vertices.
    faces: explicit face subset (overrides groups). uv: per-UV-index coordinates to use instead of the base layout.
    extra: {name: per-base-vertex array} carried through the subdivision.
    Returns dict(pos, nrm, uv, tris, W, expr, is_head (per triangle), vsrc (render vertex -> subdivided vertex), extra)."""
    bf = b.group_faces(*groups) if faces is None else faces
    used = np.unique(b.faces[bf])
    re = np.full(b.n, -1)
    re[used] = np.arange(len(used))
    quads, fuv = re[b.faces[bf]], b.fuv[bf]
    P, Wb = v[used], Wm[used]
    if rigid_to is not None:
        Wb = np.zeros_like(Wb)
        Wb[:, rigid_to] = 1
    E = {k: d[used] for k, d in expr.items()}
    X = {k: np.asarray(d, np.float64)[used] for k, d in (extra or {}).items()}
    UB = b.vt  # the base layout too: the base mesh's own mask textures are read through it
    if uvset is not None:
        UV, UB, fuv, fh = uvset["vt"], uvset["vtb"], uvset["fuv"][bf], uvset["is_head"][bf]
    elif uv is not None:
        UV, fh = uv, np.zeros(len(bf), bool)
    elif remap:
        UV, is_head_face = head_uv(b)
        fh = is_head_face[bf]
    else:
        UV, fh = b.vt, np.zeros(len(bf), bool)
    n_prev, edge_ends, n_faces_prev = len(P), None, len(quads)
    for _ in range(level):
        n_prev, n_faces_prev = len(P), len(quads)
        S, nq = mhlib.subdivision_matrix(len(P), quads)
        edge_ends = mhlib.subdivision_matrix.last_edges
        Su, nfuv = mhlib.uv_subdivision(len(UV), fuv)
        P, Wb, UV, UB = S @ P, S @ Wb, Su @ UV, Su @ UB
        E = {k: S @ d for k, d in E.items()}
        X = {k: S @ d for k, d in X.items()}
        quads, fuv = nq, nfuv
        fh = np.repeat(fh, 4)
    tris_v = mhlib.quads_to_tris(quads)
    nrm = mhlib.tri_normals(P, tris_v)
    if sculpt is not None:
        P = P + sculpt(P, nrm)
        nrm = mhlib.tri_normals(P, tris_v)
    vmap, uvmap, rq = mhlib.weld_corners(quads, fuv)
    tris = mhlib.quads_to_tris(rq)
    is_head = np.concatenate([fh, fh])
    en = {}
    for k, d in E.items():  # normal deltas, so expressions shade correctly
        n2 = mhlib.tri_normals(P + d, tris_v)
        en[k] = (d[vmap], (n2 - nrm)[vmap])
    uvr = UV[uvmap]
    return dict(pos=P[vmap], nrm=nrm[vmap], uv=np.stack([uvr[:, 0], 1 - uvr[:, 1]], 1), tris=tris, W=Wb[vmap], expr=en, is_head=is_head, vsrc=vmap,
                extra={k: d[vmap] for k, d in X.items()}, quads=rq, uv_base=UB[uvmap],
                sub=dict(P=P, N=nrm, n_prev=n_prev, n_faces_prev=n_faces_prev, edge_ends=edge_ends, quads=quads))


def sub_mesh(s, tri_mask):
    """Compact the vertices used by a subset of triangles."""
    t = s["tris"][tri_mask]
    used = np.unique(t)
    re = np.full(len(s["pos"]), -1)
    re[used] = np.arange(len(used))
    return used, re[t]


def sculptor(name, b, v):
    """The character's sculpt as a function (positions, normals) -> displacement, or None."""
    char = importlib.import_module(f"characters.{name}")
    if not getattr(char, "SCULPT", None):
        return None
    import landmarks
    import sculpt
    return sculpt.Sculpt(char, landmarks.find(b, v), b, v)


def hero_parts(name, b, v, Wm, expr, lod=0, extra=None):
    """The skin of one level of detail as render meshes: {'head': ..., 'body': ...}, each a surface dict cut to
    its own triangles. The head is one subdivision finer than the body; its edge is put exactly on the body's."""
    sc = sculptor(name, b, v)
    lb = 1 if lod == 0 else 0
    lh = lb + (1 if lod == 0 else 1)
    bones = [x[0] for x in BONES]
    U = hero_uv(b, v, Wm, bones)
    # region weights ride along so the skin bake knows hand from arm from neck
    extra = dict(extra or {})
    for r in ("hand", "arm", "neck", "leg", "foot", "covered"):
        fm = np.array([str(x).startswith(r) for x in U["region"]])
        w = np.zeros(b.n)
        w[np.unique(b.faces[fm])] = 1
        extra["r_" + r] = w
    # skin that the clothes cover completely is left out (needs a finished clothes build; without one it all stays)
    try:
        import build_clothes
        cf = build_clothes.covered_faces(b, v, name)
        cv = np.ones(b.n)
        cv[np.unique(b.faces[~cf])] = 0
        extra["under_cloth"] = cv
    except Exception as e:  # noqa: BLE001
        print(f"  (no clothes rule yet: the whole body is kept) {type(e).__name__}")
    body = surface(b, v, Wm, expr, lb, extra=extra, sculpt=sc, uvset=U)
    head = surface(b, v, Wm, expr, lh, extra=extra, sculpt=sc, uvset=U)
    # the seam: subdivided vertices used by both head and body faces
    q = head["sub"]["quads"]
    nq = len(q)
    fh = head["is_head"][:nq]
    in_head = np.zeros(len(head["sub"]["P"]), bool)
    in_body = np.zeros(len(head["sub"]["P"]), bool)
    in_head[q[fh].ravel()] = True
    in_body[q[~fh].ravel()] = True
    seam = np.nonzero(in_head & in_body)[0]
    Pb, Nb = body["sub"]["P"], body["sub"]["N"]
    n_prev, nf = head["sub"]["n_prev"], head["sub"]["n_faces_prev"]
    ee = head["sub"]["edge_ends"]
    Ph, Nh = head["sub"]["P"].copy(), head["sub"]["N"].copy()
    old = seam[seam < n_prev]
    Ph[old], Nh[old] = Pb[old], Nb[old]
    new = seam[seam >= n_prev + nf]
    ends = ee[new - n_prev - nf]
    Ph[new] = Pb[ends].mean(axis=1)
    nn = Nb[ends].sum(axis=1)
    Nh[new] = nn / np.linalg.norm(nn, axis=1, keepdims=True)
    head["pos"], head["nrm"] = Ph[head["vsrc"]], Nh[head["vsrc"]]
    # the edge must also MOVE with the body's: same bone weights there, and no expression reaches it
    Wsub = np.zeros((len(Ph), head["W"].shape[1]))
    Wsub[head["vsrc"]] = head["W"]
    Wb_sub = np.zeros((len(Pb), body["W"].shape[1]))
    Wb_sub[body["vsrc"]] = body["W"]
    Wsub[old] = Wb_sub[old]
    Wsub[new] = Wb_sub[ends].mean(axis=1)
    head["W"] = Wsub[head["vsrc"]]
    from scipy.spatial import cKDTree
    dist, _ = cKDTree(Ph[seam]).query(head["pos"])
    fade = np.clip(dist / 0.018, 0, 1)
    fade = (fade * fade * (3 - 2 * fade))[:, None]
    head["expr"] = {k: (dp * fade, dn * fade) for k, (dp, dn) in head["expr"].items()}
    keep = ~body["is_head"]
    if "under_cloth" in body["extra"]:
        keep &= ~(body["extra"]["under_cloth"][body["tris"]] > 0.999).all(axis=1)
    return {"head": cut(head, head["is_head"]), "body": cut(body, keep)}, head, body


def cut(s, tri_mask):
    """A surface dict reduced to a subset of its triangles."""
    used, t = sub_mesh(s, tri_mask)
    out = dict(pos=s["pos"][used], nrm=s["nrm"][used], uv=s["uv"][used], uv_base=s["uv_base"][used], tris=t, W=s["W"][used],
               expr={k: (dp[used], dn[used]) for k, (dp, dn) in s["expr"].items()}, extra={k: d[used] for k, d in s["extra"].items()})
    return out


def visible_lids(head, L, rest):
    """The lid edges as a camera in front of her sees them (the mesh's own margin loop lies deeper, under the
    fold of an older lid). Rays are cast from the front at the resting face; per side returns the upper and lower
    edge as polylines from the inner to the outer corner, and the nearest head vertex of every edge point."""
    import native
    from scipy.spatial import cKDTree

    P = head["pos"].copy()
    for k, w in (rest or {}).items():
        if k in head["expr"]:
            P = P + head["expr"][k][0] * w
    kd = cKDTree(P)
    out = {}
    R = L["eye_radius"]
    for sx, s in ((1, "l"), (-1, "r")):
        eye = L[f"eye_{s}"]
        xs = np.linspace(eye[0] - 0.021, eye[0] + 0.021, 211)
        ys = np.linspace(eye[1] - 0.011, eye[1] + 0.011, 221)
        gx, gy = np.meshgrid(xs, ys)
        o = np.stack([gx.ravel(), gy.ravel(), np.full(gx.size, eye[2] + 0.06)], 1)
        d = np.tile([0, 0, -1.0], (len(o), 1))
        t = native.raycast(P, head["tris"], o, d, 0.2).reshape(gx.shape)
        z = eye[2] + 0.06 - t
        op = (z < eye[2] + 0.45 * R) & (z > eye[2] - 3.0 * R)
        # only the opening itself: the connected patch under the pupil
        from scipy import ndimage as _nd
        lab, _n = _nd.label(op)
        ci_, cj_ = np.abs(ys - eye[1]).argmin(), np.abs(xs - eye[0]).argmin()
        if lab[ci_, cj_] == 0:
            near_open = np.argwhere(op)
            ci_, cj_ = near_open[np.abs(near_open - [ci_, cj_]).sum(axis=1).argmin()]
        op = lab == lab[ci_, cj_]
        cols = np.nonzero(op.sum(axis=0) >= 6)[0]  # columns where the eye is open at least 0.6 mm
        if len(cols) == 0:
            continue
        up_pts, lo_pts = [], []
        for c in cols:
            rows = np.nonzero(op[:, c])[0]
            r1, r0 = min(rows.max() + 2, len(ys) - 1), max(rows.min() - 2, 0)
            up_pts.append([xs[c], ys[r1], z[r1, c]])
            lo_pts.append([xs[c], ys[r0], z[r0, c]])
        up_pts, lo_pts = np.array(up_pts), np.array(lo_pts)
        if sx < 0:
            up_pts, lo_pts = up_pts[::-1], lo_pts[::-1]  # inner corner first
        # smooth the staircase of the ray grid
        from scipy.ndimage import uniform_filter1d
        up_pts, lo_pts = uniform_filter1d(up_pts, 9, axis=0, mode="nearest"), uniform_filter1d(lo_pts, 9, axis=0, mode="nearest")
        out[s] = dict(up=up_pts, lo=lo_pts, up_v=kd.query(up_pts)[1], lo_v=kd.query(lo_pts)[1])
    return out


def eye_parts(head, L, rest, hero=True, seed=5):
    """Lashes, the tear line along the lower lid and the caruncle, built on the visible lid edges of a head mesh.
    Returns ({'lashes': mesh, 'tear': mesh, 'caruncle': mesh}, lids): a mesh is dict(pos, nrm, tris, uv, morphs);
    lids = [upper edge, lower edge (y over the eye centre / eye radius), inner and outer corner x] for the eye shader."""
    rng = np.random.default_rng(seed)
    up, fw = np.array([0, 1, 0.0]), np.array([0, 0, 1.0])
    expr = {k: dp for k, (dp, dn) in head["expr"].items()}
    restd = np.zeros_like(head["pos"])
    for k, w in (rest or {}).items():
        if k in expr:
            restd = restd + expr[k] * w
    out = {k: dict(pos=[], nrm=[], tris=[], uv=[], morphs={n: [] for n in expr}) for k in ("lashes", "tear", "caruncle")}

    def add(key, pos, nrm, tris, uv, vid):
        """vid: the head vertex each new vertex rides on (its expression deltas; the rest offset is taken out
        again, because the parts are built on the resting face and the rest shapes are applied to them too)."""
        m = out[key]
        base = sum(len(p) for p in m["pos"])
        vid = np.broadcast_to(vid, (len(pos),))
        m["pos"].append(pos - restd[vid])
        m["nrm"].append(nrm)
        m["tris"].append(np.asarray(tris) + base)
        m["uv"].append(uv)
        for n, d in expr.items():
            m["morphs"][n].append(d[vid])

    V = visible_lids(head, L, rest)
    lids = None
    for sx, s in ((1, "l"), (-1, "r")):
        if s not in V:
            continue
        X = np.array([sx, 0, 0.0])
        eye = L[f"eye_{s}"]
        Rr = L["eye_radius"]
        if s == "l":
            mid = len(V[s]["up"]) // 2
            lids = [float((V[s]["up"][mid, 1] - eye[1]) / Rr), float((V[s]["lo"][mid, 1] - eye[1]) / Rr), float((V[s]["up"][0, 0] - eye[0]) / Rr), float((V[s]["up"][-1, 0] - eye[0]) / Rr)]
        for upper in (True, False):
            q = V[s]["up" if upper else "lo"]
            qv = V[s]["up_v" if upper else "lo_v"]
            seg = np.linalg.norm(np.diff(q, axis=0), axis=1)
            al = np.concatenate([[0], np.cumsum(seg)])
            n_l = int((74 if upper else 34) * (1.0 if hero else 0.45))
            # lashes start a little way out from the inner corner and thin toward both ends
            t = np.sort(rng.beta(1.6, 1.3, n_l) * 0.84 + 0.12) if upper else np.sort(rng.uniform(0.22, 0.93, n_l))
            for tt in t:
                a = tt * al[-1]
                j = int(np.clip(np.searchsorted(al, a) - 1, 0, len(q) - 2))
                f = (a - al[j]) / max(seg[j], 1e-9)
                root = q[j] * (1 - f) + q[j + 1] * f
                rid = qv[j] if f < 0.5 else qv[j + 1]
                outward = root - eye
                outward /= np.linalg.norm(outward)
                root = root + (fw * 0.0002 + up * 0.0004 if upper else fw * 0.0009 - up * 0.0002) + rng.normal(0, 0.00015, 3)
                fan = (tt - 0.5) * 1.1 + rng.normal(0, 0.12)
                if upper:
                    ln = (0.0052 * np.sin(np.pi * (0.12 + 0.8 * tt)) ** 0.6 + 0.0012) * rng.uniform(0.7, 1.1)
                    d0 = fw * 0.92 - up * 0.42 + X * fan * 0.6
                    curl = (up * 0.7 + fw * 0.3) * rng.uniform(0.25, 0.6)
                else:
                    ln = 0.0028 * rng.uniform(0.6, 1.1)
                    d0 = fw * 0.65 - up * 0.80 + X * fan * 0.5
                    curl = fw * 0.2
                d0 /= np.linalg.norm(d0)
                nseg = 5 if hero else 2
                w0 = rng.uniform(0.000075, 0.00011) * (1.0 if hero else 1.6)
                ts = np.linspace(0, 1, nseg + 1)
                cen = root[None, :] + d0[None, :] * (ts * ln)[:, None] + curl[None, :] * (ts ** 2 * ln * 0.45)[:, None]
                # lashes clump in twos and threes: lean toward a neighbour's tip
                cen += X[None, :] * (ts ** 1.5 * rng.normal(0, 0.0007))[:, None]
                side_v = np.cross(d0, outward)
                side_v /= np.linalg.norm(side_v)
                side_w = np.cross(d0, side_v)
                wv = w0 * (1 - ts ** 1.6 * 0.92)
                # a three-sided tube: a flat ribbon vanishes when it is seen edge on
                k = nseg + 1
                dirs = [side_v * np.cos(a_) + side_w * np.sin(a_) for a_ in (0.0, 2.0944, 4.18879)]
                pos = np.concatenate([cen + dv[None, :] * wv[:, None] for dv in dirs])
                nrm = np.concatenate([np.repeat(dv[None, :], k, 0) for dv in dirs])
                tris = []
                for r_ in range(3):
                    a0, a1 = r_ * k, ((r_ + 1) % 3) * k
                    tris += [[a0 + i, a0 + i + 1, a1 + i] for i in range(nseg)] + [[a0 + i + 1, a1 + i + 1, a1 + i] for i in range(nseg)]
                uv = np.stack([np.concatenate([np.full(k, r_ / 3) for r_ in range(3)]), np.concatenate([ts, ts, ts])], 1)
                add("lashes", pos, nrm, tris, uv, rid)
            if not upper:
                # the tear line: a thin wet bead lying where the lower lid meets the eyeball
                m = np.linspace(0.05, 0.97, 30 if hero else 10) * al[-1]
                jj = np.clip(np.searchsorted(al, m) - 1, 0, len(q) - 2)
                ff = ((m - al[jj]) / np.maximum(seg[jj], 1e-9))[:, None]
                cen = q[jj] * (1 - ff) + q[jj + 1] * ff
                rid = np.where(ff[:, 0] < 0.5, qv[jj], qv[jj + 1])
                # onto the eyeball, just above the lid edge
                cen = cen + up * 0.0005
                rel = cen - eye
                zz = np.sqrt(np.maximum((Rr * 1.01) ** 2 - rel[:, 0] ** 2 - rel[:, 1] ** 2, 0))
                cen = np.stack([cen[:, 0], cen[:, 1], eye[2] + zz], 1)
                outw = cen - eye
                outw /= np.linalg.norm(outw, axis=1, keepdims=True)
                r = 0.00024 * np.sin(np.pi * np.linspace(0.04, 0.96, len(cen))) ** 0.5
                nr = 6
                ang = np.linspace(0, 2 * np.pi, nr, endpoint=False)
                tg = np.gradient(cen, axis=0)
                tg /= np.linalg.norm(tg, axis=1, keepdims=True)
                bn = np.cross(tg, outw)
                nrm = outw[:, None, :] * np.cos(ang)[None, :, None] + bn[:, None, :] * np.sin(ang)[None, :, None]
                ring = cen[:, None, :] + nrm * r[:, None, None]
                tris = []
                for i in range(len(cen) - 1):
                    for a_ in range(nr):
                        a0, a1 = i * nr + a_, i * nr + (a_ + 1) % nr
                        tris += [[a0, a1, a0 + nr], [a1, a1 + nr, a0 + nr]]
                add("tear", ring.reshape(-1, 3), nrm.reshape(-1, 3), tris, np.zeros((len(cen) * nr, 2)), np.repeat(rid, nr))
        # caruncle: the small pink mound in the inner corner
        ci = (V[s]["up"][0] + V[s]["lo"][0]) / 2
        cc = ci + X * 0.0009 - fw * 0.0019
        nu, nv = (10, 8) if hero else (6, 4)
        th, ph = np.meshgrid(np.linspace(0.05, np.pi - 0.05, nv), np.linspace(0, 2 * np.pi, nu, endpoint=False), indexing="ij")
        sph = np.stack([np.sin(th) * np.cos(ph), np.sin(th) * np.sin(ph), np.cos(th)], -1).reshape(-1, 3)
        pos = cc + sph * np.array([0.0013, 0.0010, 0.0006])
        tris = []
        for i in range(nv - 1):
            for j in range(nu):
                a0, a1 = i * nu + j, i * nu + (j + 1) % nu
                tris += [[a0, a0 + nu, a1], [a1, a0 + nu, a1 + nu]]
        add("caruncle", pos, sph, tris, np.zeros((len(pos), 2)), V[s]["up_v"][0])
    for k, m in out.items():
        m["pos"], m["nrm"], m["tris"], m["uv"] = np.concatenate(m["pos"]), np.concatenate(m["nrm"]), np.concatenate(m["tris"]), np.concatenate(m["uv"])
        mm = {n: np.concatenate(d) for n, d in m["morphs"].items()}
        m["morphs"] = {n: (d, None) for n, d in mm.items() if np.abs(d).max() > 1e-5}
    return out, lids


def face_hair(head, L, hero=True, seed=9, char=None):
    """Eyebrow hairs and the fine pale fuzz of the face, as single-hair ribbons (build_hair.ribbons) riding the
    head's expression shapes. Returns {'brows': mesh, 'fuzz': mesh}: dict(pos, nrm, tris, uv, uv2, morphs)."""
    from scipy.spatial import cKDTree
    import build_hair as bh
    import bake

    rng = np.random.default_rng(seed)
    P, N = head["pos"], head["nrm"]
    kd = cKDTree(P)
    expr = {k: dp for k, (dp, dn) in head["expr"].items()}
    u = L["face_h"] / 0.105
    up = np.array([0, 1, 0.0])
    centre = np.array([0.0, L["eye_l"][1] + 0.03, 0.04])
    age = float(getattr(char, "SKIN", {}).get("age", 50))

    def lay(roots, dirs, length, nseg, lift, curl=0.05):
        """Hairs that leave the skin at a low angle and follow it: (n, nseg+1, 3)."""
        n = len(roots)
        out = np.zeros((n, nseg + 1, 3))
        _, i0 = kd.query(roots)
        out[:, 0] = P[i0] - N[i0] * 0.0002
        d = dirs / np.maximum(np.linalg.norm(dirs, axis=1, keepdims=True), 1e-9)
        st = (length / nseg)[:, None]
        for j in range(1, nseg + 1):
            d = d + rng.normal(0, curl, (n, 3))
            q = out[:, j - 1] + d / np.linalg.norm(d, axis=1, keepdims=True) * st
            _, ii = kd.query(q)
            h = ((q - P[ii]) * N[ii]).sum(1)
            want = lift * np.sin(np.pi * min(1.0, j / nseg * 0.85)) + 0.00012
            q = q + N[ii] * (want - h)[:, None]
            d = q - out[:, j - 1]
            d /= np.maximum(np.linalg.norm(d, axis=1, keepdims=True), 1e-9)
            out[:, j] = q
        return out, i0

    res = {}
    # ---- brows: denser at the inner two thirds, hairs rising at the head and lying outward along the arch; an
    # older brow is thinner at the tail, has a few long strays and some grey
    allp, allw, allg, allv = [], [], [], []
    for sx, s in ((1, "l"), (-1, "r")):
        X = np.array([sx, 0, 0.0])
        b0 = L[f"brow_{s}"]
        ctrl = np.array([b0 - X * 0.019 * u - up * 0.0035, b0 - X * 0.008 * u, b0 + X * 0.006 * u + up * 0.0012, b0 + X * 0.017 * u - up * 0.0018, b0 + X * 0.024 * u - up * 0.0065])
        tt = np.linspace(0, 1, 200)
        arch = np.stack([np.interp(tt, np.linspace(0, 1, len(ctrl)), ctrl[:, c]) for c in range(3)], 1)
        arch = P[kd.query(arch + [0, 0, 0.02])[1]]
        n = int((300 if hero else 110) * u * rng.uniform(0.9, 1.1))
        f = rng.beta(1.25, 1.7, n)
        i = np.clip((f * 199).astype(int), 0, 199)
        half = (0.0034 * (1 - f) ** 1.3 + 0.0008) * u
        roots = arch[i] + up[None, :] * (rng.normal(0, 0.45, n).clip(-1.3, 1.3) * half)[:, None] + X[None, :] * rng.normal(0, 0.0006, (n, 1))
        fv = f[:, None]
        dv = X[None, :] * (0.30 + 1.0 * fv) + up[None, :] * (1.25 * (1 - fv) ** 1.3 - 0.50 * fv)
        # hairs above the arch lean down to it, those below lean up
        dv += up[None, :] * (-(roots[:, 1] - arch[i, 1]) / 0.004)[:, None] * 0.35 * fv + rng.normal(0, 0.16, (n, 3))
        ln = rng.uniform(0.0045, 0.0095, n) * (1 - 0.35 * f) * u
        stray = rng.random(n) < 0.05
        ln = np.where(stray, ln * 1.7, ln)
        pts, _ = lay(roots, dv, ln, 5, np.where(stray, 0.0014, rng.uniform(0.0003, 0.0009, n)), 0.06)
        allp.append(pts)
        allw.append(np.full(n, 0.00015 if hero else 0.0004))
        allg.append((rng.random(n) < np.clip((age - 40) / 120, 0, 0.3)).astype(float))
    pts = np.concatenate(allp)
    w, g = np.concatenate(allw), np.concatenate(allg)
    res["brows"] = (pts, w, np.full(len(pts), 5), 1 + g * 0.99)
    # ---- fuzz: fine pale hairs over cheeks, upper lip, jaw and in front of the ears; longest on the jaw and lip,
    # growing down and back. Hero level only (it is invisible beyond about a metre)
    if hero:
        T = head["tris"]
        tc = P[T].mean(1)
        tn = N[T].mean(1)
        eye_y = L["eye_l"][1]
        area = np.linalg.norm(np.cross(P[T[:, 1]] - P[T[:, 0]], P[T[:, 2]] - P[T[:, 0]]), axis=1)
        ax = np.abs(tc[:, 0])
        face = (tc[:, 1] < eye_y - 0.012) & (tc[:, 1] > L["menton"][1] - 0.005) & (tc[:, 2] > L["ear_l"][2] + 0.012) & (tn[:, 2] > -0.3)
        lip = np.exp(-0.5 * (((tc[:, 1] - (L["mouth"][1] + 0.011)) / 0.006) ** 2 + (tc[:, 0] / 0.02) ** 2))
        side = np.clip((ax - 0.03) / 0.03, 0, 1)
        mouth_d = np.linalg.norm((tc - L["mouth"]) * [1, 1.6, 0], axis=1)
        nose_d = np.linalg.norm(tc - L["nose_tip"], axis=1)
        wgt = area * face * (0.25 + 1.2 * side + 1.4 * lip) * (mouth_d > 0.011) * (nose_d > 0.02) * (bh.scalp_mask(tc, L) < -0.004)
        n = 9000
        ti = rng.choice(len(T), n, p=wgt / wgt.sum())
        r1, r2 = rng.random(n), rng.random(n)
        s1 = np.sqrt(r1)
        bc = np.stack([1 - s1, s1 * (1 - r2), s1 * r2], 1)
        roots = (P[T[ti]] * bc[:, :, None]).sum(1)
        dv = np.stack([np.sign(roots[:, 0]) * 0.25, -np.ones(n), -0.6 * np.ones(n)], 1) + rng.normal(0, 0.3, (n, 3))
        sd = np.clip((np.abs(roots[:, 0]) - 0.03) / 0.03, 0, 1)
        ln = rng.uniform(0.0012, 0.0032, n) * (1 + 1.0 * sd)
        pts, _ = lay(roots, dv, ln, 3, rng.uniform(0.0003, 0.0011, n), 0.12)
        res["fuzz"] = (pts, np.full(n, 0.00013), np.full(n, 5), np.full(n, 2.0))
    out = {}
    for key, (pts, w, var, info_y) in res.items():
        pos, nrm, uv, uv2, tris = bh.ribbons(pts, None, w, var, np.ones(len(pts)), info_y, centre, rng, twist=True, taper=0.6)
        k = pts.shape[1]
        _, rid = kd.query(pts[:, 0])
        vid = np.repeat(rid, 2 * k)
        morphs = {nm: (d[vid], None) for nm, d in expr.items() if np.abs(d[vid]).max() > 1e-5}
        out[key] = dict(pos=pos, nrm=nrm, tris=tris, uv=uv, uv2=uv2, morphs=morphs)
    return out


def export(name, b, v, skel, bones, Wm, expr, lods=(0, 1)):
    os.makedirs(f"{ROOT}/public/models/hero", exist_ok=True)
    for li in lods:
        level = 1 if li == 0 else 0
        parts, _, _ = hero_parts(name, b, v, Wm, expr, li)
        g = glbio.GlbWriter()
        root, skin = write_skeleton(g, skel, bones)
        for part, s in parts.items():
            ji, jw = top4(s["W"])
            morphs = s["expr"] if part == "head" else None
            m = g.mesh(f"{name}_{part}", s["pos"], s["nrm"], s["tris"], uv=s["uv"], joints=ji, weights=jw, morphs=morphs, material=f"hero_{part}_skin")
            g.node(f"{name}_{part}", root, mesh=m, skin=skin)
            print(f"  lod{li} {part}: {len(s['pos'])} vertices, {len(s['tris'])} triangles")
        head_bone = bones.index("Head")
        extra = [("teeth", ("helper-upper-teeth", "helper-lower-teeth"), "hero_teeth", min(level + 1, 2)), ("tongue", ("helper-tongue",), "hero_tongue", min(level + 1, 2))]
        for part, groups, mat, lv in extra:
            m_ = surface(b, v, Wm, expr, lv, groups=groups, remap=False, rigid_to=head_bone)
            ji, jw = top4(m_["W"])
            morphs = {k: dd for k, dd in m_["expr"].items() if np.abs(dd[0]).max() > 1e-5}
            m = g.mesh(f"{name}_{part}", m_["pos"], m_["nrm"], m_["tris"], uv=m_["uv"], joints=ji, weights=jw, morphs=morphs, material=mat)
            g.node(f"{name}_{part}", root, mesh=m, skin=skin)
            print(f"  lod{li} {part}: {len(m_['pos'])} vertices, {len(m_['tris'])} triangles, {len(morphs)} shapes")
        import landmarks
        Lm = landmarks.find(b, v)
        rest = getattr(importlib.import_module(f"characters.{name}"), "REST", {})
        eparts, lids_vis = eye_parts(parts["head"], Lm, rest, hero=li == 0)
        for part, m_ in eparts.items():
            n = len(m_["pos"])
            ji = np.zeros((n, 4), np.int64)
            ji[:, 0] = head_bone
            jw = np.zeros((n, 4))
            jw[:, 0] = 1
            m = g.mesh(f"{name}_{part}", m_["pos"], m_["nrm"], m_["tris"], uv=m_["uv"], joints=ji, weights=jw, morphs=m_["morphs"], material=f"hero_{part}")
            g.node(f"{name}_{part}", root, mesh=m, skin=skin)
            print(f"  lod{li} {part}: {n} vertices, {len(m_['tris'])} triangles, {len(m_['morphs'])} shapes")
        for part, m_ in face_hair(parts["head"], Lm, hero=li == 0, char=importlib.import_module(f"characters.{name}")).items():
            n = len(m_["pos"])
            ji = np.zeros((n, 4), np.int64)
            ji[:, 0] = head_bone
            jw = np.zeros((n, 4))
            jw[:, 0] = 1
            m = g.mesh(f"{name}_{part}", m_["pos"], m_["nrm"], m_["tris"], uv=m_["uv"], uv2=m_["uv2"], joints=ji, weights=jw, morphs=m_["morphs"], material="hero_hair")
            g.node(f"{name}_{part}", root, mesh=m, skin=skin)
            print(f"  lod{li} {part}: {n} vertices, {len(m_['tris'])} triangles, {len(m_['morphs'])} shapes")
        eye = b.vgroups["helper-l-eye"]
        er = float(np.linalg.norm(v[eye] - v[eye].mean(axis=0), axis=1).mean())
        tgt = b.joint(v, "joint-l-eye-target") - b.joint(v, "joint-l-eye")
        lids = lids_vis
        g.j["nodes"][root]["extras"] = {"rest": getattr(importlib.import_module(f"characters.{name}"), "REST", {}), "lids": lids, "eyeRadius": er, "eyeAimL": (tgt / np.linalg.norm(tgt)).tolist(), "stature": float(v[b.vgroups["body"], 1].max())}
        path = f"{ROOT}/public/models/hero/{name}_body_lod{li}.glb"
        g.save(path)
        print(f"  -> {os.path.relpath(path, ROOT)} {os.path.getsize(path) / 1e6:.2f} MB")


if __name__ == "__main__":
    nm = sys.argv[1] if len(sys.argv) > 1 else "auntie"
    export(nm, *build(nm))

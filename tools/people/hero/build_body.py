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
}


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


def surface(b, v, Wm, expr, level, groups=("body",), remap=True, rigid_to=None, faces=None, uv=None, extra=None, sculpt=None):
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
    if uv is not None:
        UV, fh = uv, np.zeros(len(bf), bool)
    elif remap:
        UV, is_head_face = head_uv(b)
        fh = is_head_face[bf]
    else:
        UV, fh = b.vt, np.zeros(len(bf), bool)
    UB = b.vt  # the base layout too: the base mesh's own mask textures are read through it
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
    body = surface(b, v, Wm, expr, lb, extra=extra, sculpt=sc)
    head = surface(b, v, Wm, expr, lh, extra=extra, sculpt=sc)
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
    return {"head": cut(head, head["is_head"]), "body": cut(body, ~body["is_head"])}, head, body


def cut(s, tri_mask):
    """A surface dict reduced to a subset of its triangles."""
    used, t = sub_mesh(s, tri_mask)
    out = dict(pos=s["pos"][used], nrm=s["nrm"][used], uv=s["uv"][used], uv_base=s["uv_base"][used], tris=t, W=s["W"][used],
               expr={k: (dp[used], dn[used]) for k, (dp, dn) in s["expr"].items()}, extra={k: d[used] for k, d in s["extra"].items()})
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
        extra = [("mouth", ("helper-upper-teeth", "helper-lower-teeth", "helper-tongue"), "hero_mouth", min(level + 1, 2)),
                 ("lashes", tuple(g for g in b.groups if "eyelashes" in g), "hero_lashes", level)]
        for part, groups, mat, lv in extra:
            m_ = surface(b, v, Wm, expr, lv, groups=groups, remap=False, rigid_to=head_bone)
            ji, jw = top4(m_["W"])
            morphs = {k: dd for k, dd in m_["expr"].items() if np.abs(dd[0]).max() > 1e-5}
            m = g.mesh(f"{name}_{part}", m_["pos"], m_["nrm"], m_["tris"], uv=m_["uv"], joints=ji, weights=jw, morphs=morphs, material=mat)
            g.node(f"{name}_{part}", root, mesh=m, skin=skin)
            print(f"  lod{li} {part}: {len(m_['pos'])} vertices, {len(m_['tris'])} triangles, {len(morphs)} shapes")
        eye = b.vgroups["helper-l-eye"]
        er = float(np.linalg.norm(v[eye] - v[eye].mean(axis=0), axis=1).mean())
        tgt = b.joint(v, "joint-l-eye-target") - b.joint(v, "joint-l-eye")
        import landmarks
        Lm = landmarks.find(b, v)
        ec = Lm["eye_l"]
        lids = [float((Lm["lid_up_l"][1] - ec[1]) / er), float((Lm["lid_lo_l"][1] - ec[1]) / er), float((Lm["canthus_in_l"][0] - ec[0]) / er), float((Lm["canthus_out_l"][0] - ec[0]) / er)]
        g.j["nodes"][root]["extras"] = {"rest": getattr(importlib.import_module(f"characters.{name}"), "REST", {}), "lids": lids, "eyeRadius": er, "eyeAimL": (tgt / np.linalg.norm(tgt)).tolist(), "stature": float(v[b.vgroups["body"], 1].max())}
        path = f"{ROOT}/public/models/hero/{name}_body_lod{li}.glb"
        g.save(path)
        print(f"  -> {os.path.relpath(path, ROOT)} {os.path.getsize(path) / 1e6:.2f} MB")


if __name__ == "__main__":
    nm = sys.argv[1] if len(sys.argv) > 1 else "auntie"
    export(nm, *build(nm))

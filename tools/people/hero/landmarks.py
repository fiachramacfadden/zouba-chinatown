"""Facial landmarks read off the base mesh (its topology is fixed, so the same code works for every character).
All points are in metres in the character's rest pose: x to her left, y up, z forward."""
import numpy as np

import build_body as bb


def find(b, v):
    isl = bb.head_islands(b)
    head_v = np.unique(b.faces[isl["head"]])
    hp = v[head_v]
    L = {}

    def loop(key):
        hv = np.zeros(b.n, bool)
        hv[head_v] = True
        ids = np.unique(b.faces[isl[key]])
        return ids[hv[ids]]

    for side, key in (("l", "socket_l"), ("r", "socket_r")):
        ids = loop(key)
        p = v[ids]
        sx = 1 if side == "l" else -1
        L[f"lid_{side}"] = p  # the lid margin, all round
        L[f"lid_{side}_ids"] = ids
        L[f"canthus_out_{side}"] = p[(p[:, 0] * sx).argmax()]
        L[f"canthus_in_{side}"] = p[(p[:, 0] * sx).argmin()]
        L[f"lid_up_{side}"] = p[p[:, 1].argmax()]
        L[f"lid_lo_{side}"] = p[p[:, 1].argmin()]
        L[f"eye_{side}"] = b.joint(v, f"joint-{side}-eye")
    ids = loop("mouth")
    p = v[ids]
    L["lip_line"] = p
    L["mouth_l"], L["mouth_r"] = p[p[:, 0].argmax()], p[p[:, 0].argmin()]
    L["mouth"] = (L["mouth_l"] + L["mouth_r"]) / 2
    L["mouth"][2] = p[:, 2].max()
    L["nose_tip"] = v[bb.NOSE_TIP]
    L["eye_radius"] = float(np.linalg.norm(v[b.vgroups["helper-l-eye"]] - v[b.vgroups["helper-l-eye"]].mean(0), axis=1).mean())
    eye_y = L["eye_l"][1]
    mid = np.abs(hp[:, 0]) < 0.004
    front = mid & (hp[:, 2] > L["eye_l"][2] - 0.03)

    def mid_at(y0, y1, pick):
        m = front & (hp[:, 1] > y0) & (hp[:, 1] < y1)
        q = hp[m]
        return q[pick(q)]

    # the midline profile from the top of the forehead to under the chin
    L["subnasale"] = mid_at(L["mouth"][1] + 0.004, L["nose_tip"][1] - 0.004, lambda q: q[:, 2].argmin())
    L["nasion"] = mid_at(eye_y - 0.006, eye_y + 0.012, lambda q: q[:, 2].argmin())
    L["glabella"] = mid_at(eye_y + 0.012, eye_y + 0.030, lambda q: q[:, 2].argmax())
    L["chin"] = mid_at(L["mouth"][1] - 0.05, L["mouth"][1] - 0.02, lambda q: q[:, 2].argmax())
    below = front & (hp[:, 1] < L["chin"][1])
    L["menton"] = hp[below][hp[below][:, 1].argmin()] if below.any() else L["chin"]
    lower = mid_at(L["chin"][1], L["mouth"][1] - 0.006, lambda q: q[:, 2].argmin())
    L["labiomental"] = lower
    # nose wings: widest points of the nose at the height of its base
    for side, sx in (("l", 1), ("r", -1)):
        m = (hp[:, 1] > L["subnasale"][1] - 0.002) & (hp[:, 1] < L["nose_tip"][1] + 0.006) & (hp[:, 2] > L["subnasale"][2] - 0.012) & (np.abs(hp[:, 0]) < 0.03)
        q = hp[m]
        # the wing is the outermost point that still stands proud of the cheek
        zc = q[:, 2] - (L["subnasale"][2] - 0.012)
        L[f"ala_{side}"] = q[(q[:, 0] * sx + zc * 0.3).argmax()]
        # ear: centroid of far lateral vertices
        e = hp[(hp[:, 0] * sx > np.abs(hp[:, 0]).max() - 0.012)]
        L[f"ear_{side}"] = e.mean(axis=0)
        # brow: on the surface 0.021 m above the upper lid, over the eye
        m = (np.abs(hp[:, 0] * sx - L[f"eye_{side}"][0] * sx) < 0.004) & (hp[:, 2] > L[f"eye_{side}"][2]) & (hp[:, 1] > L[f"lid_up_{side}"][1] + 0.012)
        q = hp[m]
        L[f"brow_{side}"] = q[np.abs(q[:, 1] - (L[f"lid_up_{side}"][1] + 0.019)).argmin()]
    L["top"] = hp[hp[:, 1].argmax()]
    # face height unit: nasion to menton (about 0.105 m on an adult woman)
    L["face_h"] = float(L["nasion"][1] - L["menton"][1])
    L["hairline"] = np.array([0.0, L["glabella"][1] + 0.052 * L["face_h"] / 0.105, 0.0])
    m = mid & (hp[:, 2] > 0.02)
    q = hp[m]
    L["hairline"] = q[np.abs(q[:, 1] - L["hairline"][1]).argmin()]
    return L


if __name__ == "__main__":
    import sys
    b, v, *_ = bb.build(sys.argv[1] if len(sys.argv) > 1 else "auntie")
    for k, p in find(b, v).items():
        if np.ndim(p) < 2:
            print(k, np.round(p, 4))

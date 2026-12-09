"""Tree skeletons by space colonisation (Runions, Lane, Prusinkiewicz 2007), with clumped crowns.

Frame: z up, base of the trunk at the origin, metres. No Blender imports: runs under any Python
with numpy and scipy. grow(sp, seed) returns a Skeleton:
  pos[n,3], parent[n] (-1 for the root), radius[n], order[n] (0 trunk, 1 scaffold, 2+ branches),
  tips (indices of terminal nodes), shoots (list of (node, direction, length, rim)),
  clump[n] (index of the foliage clump a node grew toward, -1 trunk/scaffold)
"""
import math
import numpy as np
from scipy.spatial import cKDTree


class Skeleton:
    pass


def _profile(shape, v):
    """crown radius fraction (0..1) at height fraction v (0 crown base .. 1 top)"""
    v = np.clip(v, 0.0, 1.0)
    if shape == "dome":
        return np.sqrt(np.clip(1 - ((v - 0.38) / 0.62) ** 2, 0, 1)) * np.where(v < 0.38, 0.75 + 0.25 * np.sqrt(np.clip(v / 0.38, 0, 1)), 1.0)
    if shape == "umbrella":
        return np.where(v < 0.5, 0.55 + 0.45 * np.sqrt(np.clip(v / 0.5, 0, 1)), np.sqrt(np.clip(1 - np.abs((v - 0.5) / 0.5) ** 2.2, 0, 1)))
    if shape == "oval":
        return np.sqrt(np.clip(1 - ((v - 0.45) / 0.55) ** 2, 0, 1))
    if shape == "column":
        return np.where(v < 0.75, 0.82 + 0.18 * np.sin(np.clip(v / 0.75, 0, 1) * math.pi / 2), np.sqrt(np.clip(1 - ((v - 0.75) / 0.25) ** 2, 0, 1)))
    if shape == "cone":
        return np.clip(1.05 - v, 0, 1) ** 0.85 * np.where(v < 0.12, 0.7 + 2.5 * v, 1.0)
    raise ValueError(shape)


def crown_geometry(sp):
    H = sp["height"]
    c = sp["crown"]
    base = c["base"] * H
    R = c["spread"] * H / 2
    return H, base, R


def inside(sp, p):
    """points (n,3) inside the crown envelope"""
    H, base, R = crown_geometry(sp)
    v = (p[:, 2] - base) / (H - base)
    r = np.hypot(p[:, 0], p[:, 1])
    return (v >= 0) & (v <= 1) & (r <= R * _profile(sp["crown"]["shape"], v))


def attractors(sp, rng):
    """foliage clumps on the envelope; points fill each clump, denser near its surface"""
    H, base, R = crown_geometry(sp)
    c = sp["crown"]
    K = c["clumps"]
    # clump centres: spread over the envelope shell (Poisson-ish by rejection), a few inside
    cand = []
    tries = 0
    rc = c["clumpR"] * R
    while len(cand) < K and tries < 20000:
        tries += 1
        v = rng.uniform(0.08, 0.95)
        a = rng.uniform(0, 2 * math.pi)
        prof = _profile(c["shape"], np.array([v]))[0]
        if prof <= 0.05:
            continue
        rr = R * prof * (rng.uniform(0.55, 0.92) if rng.random() < 0.85 else rng.uniform(0.15, 0.5))
        p = np.array([rr * math.cos(a), rr * math.sin(a), base + v * (H - base) * c.get("flat", 1.0) ** (1 - v)])
        if p[2] > H - rc * 0.4:
            p[2] = H - rc * 0.4
        if all(np.linalg.norm(p - q) > rc * 1.15 for q in cand):
            cand.append(p)
    centres = np.array(cand)
    pts, owner = [], []
    for k, cc in enumerate(centres):
        rk = rc * rng.uniform(0.75, 1.2)
        vol = 4 / 3 * math.pi * rk ** 3 * 0.75
        n = int(vol * c["fill"] / sp["arch"]["kill"] ** 3 * 0.6) + 8
        d = rng.normal(size=(n * 3, 3))
        d /= np.linalg.norm(d, axis=1, keepdims=True)
        # radial distribution: shell share near the surface, the rest through the clump
        u = rng.random(n * 3)
        rad = np.where(u < c["shell"], rng.uniform(0.7, 1.0, n * 3), rng.random(n * 3) ** (1 / 3) * 0.75)
        q = cc + d * rad[:, None] * rk * np.array([1.0, 1.0, 0.72])
        q = q[inside(sp, q) | (q[:, 2] > base)][:n]
        pts.append(q)
        owner.append(np.full(len(q), k))
    P = np.concatenate(pts)
    O = np.concatenate(owner)
    keep = P[:, 2] > base * 0.9
    return P[keep], O[keep], centres


def grow(sp, seed):
    rng = np.random.default_rng(seed)
    H, base, R = crown_geometry(sp)
    a = sp["arch"]
    P, owner, centres = attractors(sp, rng)

    pos = [np.zeros(3)]
    parent = [-1]
    order = [0]
    clump = [-1]
    lean = rng.normal(size=2) * a["lean"]
    # bole to the fork (or a leader to ~70 % of the height for excurrent species)
    fork = a["fork"] * H if not a.get("leader") else base * 0.95
    nb = max(3, int(fork / 0.35))
    for i in range(1, nb + 1):
        t = i / nb
        wob = rng.normal(size=2) * 0.03
        p = np.array([lean[0] * t * fork + wob[0], lean[1] * t * fork + wob[1], t * fork])
        pos.append(p)
        parent.append(len(pos) - 2)
        order.append(0)
        clump.append(-1)
    forkI = len(pos) - 1

    def add_limb(start, direction, length, ordr, curve):
        n = max(2, int(length / a["seg"]))
        cur = start
        d = direction / np.linalg.norm(direction)
        for i in range(n):
            d = d + np.array([0, 0, curve]) + rng.normal(size=3) * 0.06
            d /= np.linalg.norm(d)
            p = pos[cur] + d * a["seg"]
            pos.append(p)
            parent.append(cur)
            order.append(ordr)
            clump.append(-1)
            cur = len(pos) - 1
        return cur

    if a.get("leader"):
        # excurrent: the leader continues to near the top; tiers come from colonisation
        add_limb(forkI, np.array([0, 0, 1.0]), (H * 0.86 - fork), 0, 0.0)
    else:
        S = a["scaffolds"]
        # aim the scaffolds at groups of clumps, spaced round the tree
        ang0 = rng.uniform(0, 2 * math.pi)
        for s in range(S):
            ang = ang0 + s * 2 * math.pi / S + rng.normal() * 0.25
            rise = math.radians(a["rise"] + rng.normal() * 7)
            d = np.array([math.cos(ang) * math.cos(rise), math.sin(ang) * math.cos(rise), math.sin(rise)])
            L = (base - fork) / max(0.25, math.sin(rise)) * rng.uniform(0.75, 1.0) + R * 0.15
            start = forkI if s < 2 or rng.random() < 0.6 else max(1, forkI - rng.integers(1, 3))
            add_limb(start, d, L, 1, -a["bend"] * 0.02)
        # a weaker central leader in most broad crowns
        if sp["crown"]["shape"] in ("dome", "oval"):
            add_limb(forkI, np.array([rng.normal() * 0.1, rng.normal() * 0.1, 1.0]), (base - fork) * 1.1, 1, 0)

    pos = [np.asarray(p, float) for p in pos]
    nchild = [0] * len(pos)
    for q in parent[1:]:
        nchild[q] += 1
    alive = np.ones(len(P), bool)
    seg, infl, kill = a["seg"], a["infl"], a["kill"]
    trop = np.array([0, 0, a["tropism"]])
    for it in range(420):
        if not alive.any():
            break
        N = np.array(pos)
        tree = cKDTree(N)
        idx = np.nonzero(alive)[0]
        d, nn = tree.query(P[idx], distance_upper_bound=infl * 4)
        ok = d < infl
        if not ok.any():
            # stalled (crown parts out of reach): let the nearest reach out further this step
            ok = np.isfinite(d)
            if not ok.any():
                break
        # kill reached attractors
        killed = idx[d < kill]
        alive[killed] = False
        idx, nn, d = idx[ok & (d >= kill)], nn[ok & (d >= kill)], d[ok & (d >= kill)]
        if len(idx) == 0:
            continue
        dirs = (P[idx] - N[nn]) / d[:, None]
        acc = np.zeros((len(N), 3))
        cnt = np.zeros(len(N))
        np.add.at(acc, nn, dirs)
        np.add.at(cnt, nn, 1)
        votes = {}
        for i_n, i_a in zip(nn, idx):
            votes.setdefault(i_n, []).append(owner[i_a])
        grown = 0
        for i in np.nonzero(cnt)[0]:
            # pulled two ways at once (attractors on both sides): no growth, it only knots
            if np.linalg.norm(acc[i]) < 0.12 * cnt[i] or nchild[i] >= 4:
                alive[idx[nn == i]] = False  # contested: those attractors are given up
                continue
            g = acc[i] / np.linalg.norm(acc[i]) + trop
            # rim droop for weeping species: the further out, the more it hangs
            rr = math.hypot(N[i][0], N[i][1]) / max(R, 1e-3)
            if a["weep"] > 0 and rr > 0.6:
                g = g + np.array([0, 0, -a["weep"] * (rr - 0.6) * 1.6])
            g /= np.linalg.norm(g) + 1e-9
            # no turn sharper than ~75 degrees from the parent's direction
            if parent[i] >= 0:
                pd = N[i] - N[parent[i]]
                pd /= np.linalg.norm(pd) + 1e-9
                lim = 0.34 if nchild[i] > 0 else 0.82  # branching up to ~70 deg, continuing ~35 deg
                for _ in range(4):
                    if np.dot(pd, g) >= lim:
                        break
                    g = g + pd * 0.6
                    g /= np.linalg.norm(g)
            q = N[i] + g * seg
            dq, _ = tree.query(q)
            if dq < seg * 0.45:
                alive[idx[nn == i]] = False
                continue
            pos.append(q)
            parent.append(int(i))
            order.append(max(2, order[i] + (1 if nchild[i] > 0 else 0)))
            nchild[i] += 1
            nchild.append(0)
            clump.append(int(np.bincount(votes[i]).argmax()))
            grown += 1
        if grown == 0 and not alive.any():
            break
    sk_iters = (it, int(alive.sum()), len(P))

    pos = np.array(pos)
    parent = np.array(parent)
    # smooth the limbs: every node with one child moves toward the mid-point of its neighbours
    nkids = np.bincount(parent[1:], minlength=len(pos))
    only = np.full(len(pos), -1)
    for j in range(1, len(pos)):
        if nkids[parent[j]] == 1:
            only[parent[j]] = j
    sm = np.nonzero((only >= 0) & (parent >= 0))[0]
    for _ in range(4):
        pos[sm] = pos[sm] * 0.5 + 0.25 * (pos[parent[sm]] + pos[only[sm]])
    order = np.array(order)
    clump = np.array(clump)
    n = len(pos)
    children = [[] for _ in range(n)]
    for i in range(1, n):
        children[parent[i]].append(i)
    tips = np.array([i for i in range(n) if not children[i]])

    # pipe model radii: r^e = sum of children's r^e; tip radius solved from the surveyed girth
    e = a["pipe"]
    w = np.zeros(n)
    for i in range(n - 1, -1, -1):
        w[i] = 1.0 if not children[i] else sum(w[c] for c in children[i])
    r_trunk = sp["girth"] / (2 * math.pi)
    # the bole at 1.3 m carries every tip
    tipR = r_trunk / (w[0] ** (1 / e))
    radius = np.maximum(tipR * w ** (1 / e), 0.004)
    # bole taper: thicker at the foot (root flare handled in the mesh)
    sk = Skeleton()
    sk.pos, sk.parent, sk.radius, sk.order, sk.clump = pos, parent, radius, order, clump
    sk.children = children
    sk.tips = tips
    sk.height = float(pos[:, 2].max())
    sk.crownR = float(np.hypot(pos[:, 0], pos[:, 1]).max())
    sk.H, sk.base, sk.R = H, base, R
    sk.centres = centres
    sk.weight = w
    sk.iters = sk_iters
    _sag(sk, sp)
    sk.shoots = _shoots(sk, sp, rng)
    sk.limb = _limbs(sk)
    return sk


def _sag(sk, sp):
    """thin branches bend down under their own load (stiffness ~ r^4, load ~ leaves beyond)"""
    a = sp["arch"]
    pos = sk.pos
    n = len(pos)
    drop = np.zeros(n)
    for i in range(1, n):
        p = sk.parent[i]
        r = sk.radius[i]
        if r > 0.08:
            drop[i] = drop[p]
            continue
        hd = np.hypot(*(pos[i][:2] - pos[p][:2]))
        load = sk.weight[i] ** 0.6
        drop[i] = drop[p] + hd * min(0.6, 0.0009 * load / max(r, 0.004) ** 1.2 * (0.6 + a["weep"]))
    pos[:, 2] -= drop


def _shoots(sk, sp, rng):
    """leafy shoots: at every tip, and along the last stretch of thin branches"""
    L = sp["leaf"]
    a = sp["arch"]
    out = []
    pos = sk.pos
    R = max(sk.R, 1e-3)
    for t in sk.tips:
        p = sk.parent[t]
        d = pos[t] - pos[p]
        d /= np.linalg.norm(d) + 1e-9
        rim = np.hypot(*pos[t][:2]) / R
        length = L["shootL"] * rng.uniform(0.7, 1.3)
        # weeping rim: some shoots become long hanging branchlets
        if a["weep"] > 0.3 and rim > 0.7 and rng.random() < a["weep"] * 0.5:
            d = d * 0.4 + np.array([0, 0, -1.0])
            d /= np.linalg.norm(d)
            length *= rng.uniform(2.0, 3.2)
        out.append((int(t), d, length, rim))
        # side shoots back along the branch
        q = p
        for k in range(sp["crown"].get("side", 3)):
            if q < 0 or sk.radius[q] > 0.03 or rng.random() < 0.25:
                break
            dd = pos[q] - pos[sk.parent[q]] if sk.parent[q] >= 0 else d
            dd = dd / (np.linalg.norm(dd) + 1e-9) + rng.normal(size=3) * 0.6
            dd /= np.linalg.norm(dd)
            out.append((int(q), dd, L["shootL"] * rng.uniform(0.5, 1.0), rim))
            q = sk.parent[q]
    return out


def _limbs(sk):
    """wind hierarchy per node: (phase of its level-1 limb, distance along it, phase of its level-2
    branch, distance along that). Level 1 starts where a branch leaves the trunk; level 2 where a
    branch under 8 cm leaves a thicker one."""
    n = len(sk.pos)
    out = np.zeros((n, 4))
    for i in range(1, n):
        p = sk.parent[i]
        seg = np.linalg.norm(sk.pos[i] - sk.pos[p])
        if sk.order[i] == 0:
            out[i] = 0
            continue
        ph1, d1, ph2, d2 = out[p]
        if sk.order[p] == 0:
            ph1, d1 = (i * 0.618) % 1 * 6.283, 0.0
        if sk.radius[i] < 0.08 and sk.radius[p] >= 0.08:
            ph2, d2 = (i * 0.414) % 1 * 6.283, 0.0
        d1 += seg
        if sk.radius[i] < 0.08:
            d2 += seg
        out[i] = (ph1, d1, ph2, d2)
    return out

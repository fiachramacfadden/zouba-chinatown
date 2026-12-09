"""Hero ground, pass 1: derive each street stretch's section from the open data.

usage: python3 tools/hero_ground/derive_streets.py  ->  public/data/hero_ground/stretches.json

A stretch is a straight piece of street with a local frame: origin O, unit vector u along the street,
s = metres along u, c = metres to the left of u (c = -dx*uz + dz*ux). Everything the runtime builds is
in (s, c). The only hand-written input is the table STRETCHES below (where, how long, what kind of
street, which paving); everything else comes from the LTA / URA / OSM layers in public/data/open and
the game's own building outlines (public/data/chinatown_real.json):

  kerbs        LTA kerb_lines: the kerb face line on each side, sampled every metre (a road stretch);
               on a pedestrianised street the old kerb lines become the line of the covered drains
  markings     LTA lane_markings (type code and polyline), arrow_markings, word_markings,
               road_crossings (zebra / signalised), clipped to the stretch
  furniture    LTA lamp_posts, NParks trees, bollards, control boxes: they set tree grates, lamp
               bases, where litter and leaves gather
  buildings    the nearest facade on each side, sampled every metre (footway extent)
"""
import json, math, os

D = 'public/data/open/'
OUT = 'public/data/hero_ground/stretches.json'

STRETCHES = [
    {
        'id': 'pagoda', 'name': 'Pagoda Street', 'kind': 'pedestrian',
        # origin on the south LTA kerb line where it leaves South Bridge Rd, pointing north-east
        'O': [-104.3, 192.5], 'B': [7.7, 253.9], 's0': 14.0, 's1': 54.0,
        # paving between the shopfronts: 100 x 200 x 60 mm grey concrete pavers, herringbone at 45 deg to
        # the street (Commons, Pagoda Street 2025-02-24, 2019-11-04)
        'surface': {'c0': -3.4, 'c1': 10.6, 'paving': 'grey_herringbone45'},
        'oldKerbsAreDrains': True,
    },
    {
        'id': 'sbr', 'name': 'South Bridge Road', 'kind': 'road',
        # origin at the Temple St junction, pointing north-west towards Pagoda St
        'O': [-86.0, 137.0], 'B': [-116.0, 190.0], 's0': 20.0, 's1': 60.0,
        # carriageway between the LTA kerb lines; footways out to the shophouse fronts (west) and the
        # temple wall (east), clay brick pavers in herringbone (Commons, South Bridge Road 2014 (01)-(05))
        'footways': [
            {'side': 'L', 'paving': 'clay_herringbone90', 'drain': True},
            {'side': 'R', 'paving': 'clay_herringbone90', 'drain': True, 'width': 3.2},
        ],
        'kerb': 'bw',
    },
]


def items(f):
    return json.load(open(D + f + '.json'))['items']


def frame(st):
    ox, oz = st['O']
    bx, bz = st['B']
    L = math.hypot(bx - ox, bz - oz)
    ux, uz = (bx - ox) / L, (bz - oz) / L
    loc = lambda p: (round((p[0] - ox) * ux + (p[1] - oz) * uz, 3), round(-(p[0] - ox) * uz + (p[1] - oz) * ux, 3))
    return ux, uz, loc


def simplify(pl, tol=0.02):
    """drop collinear points left by densify"""
    out = [pl[0]]
    for i in range(1, len(pl) - 1):
        a, b, c = out[-1], pl[i], pl[i + 1]
        cr = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])
        if abs(cr) / max(math.hypot(c[0] - a[0], c[1] - a[1]), 1e-6) > tol:
            out.append(b)
    out.append(pl[-1])
    return out


def clip_poly(pl, s0, s1, cmax):
    """keep the parts of a local polyline inside s0..s1 (with 1 m margin) and |c| < cmax"""
    out, cur = [], []
    for s, c in densify(pl, 0.5):
        if s0 - 1 <= s <= s1 + 1 and abs(c) < cmax:
            cur.append([s, c])
        else:
            if len(cur) >= 2: out.append(cur)
            cur = []
    if len(cur) >= 2: out.append(cur)
    return out


def densify(pl, step=0.5):
    out = [pl[0]]
    for a, b in zip(pl, pl[1:]):
        n = max(1, math.ceil(math.hypot(b[0] - a[0], b[1] - a[1]) / step))
        for k in range(1, n + 1):
            out.append([a[0] + (b[0] - a[0]) * k / n, a[1] + (b[1] - a[1]) * k / n])
    return out


def side_line(lines, s0, s1, side, cmin, cmax):
    """c of the line on one side of the axis at every metre (longest run of samples)"""
    samples = {}
    for pl in lines:
        for s, c in densify(pl, 0.25):
            if not (cmin <= abs(c) <= cmax) or (c > 0) != (side == 'L'):
                continue
            k = round(s)
            if s0 - 1 <= k <= s1 + 1 and abs(s - k) < 0.2:
                if k not in samples or abs(c) < abs(samples[k]):
                    samples[k] = c
    return [[k, round(samples[k], 3)] for k in sorted(samples)]


def facade_line(buildings, loc, s0, s1, side, cmin=2.0, cmax=30.0):
    """nearest building edge on one side, sampled every metre (ray across the street)"""
    res = []
    polys = [[loc(q) for q in b['p']] for b in buildings]
    polys = [p for p in polys if any(s0 - 5 < s < s1 + 5 for s, c in p)]
    for s in range(int(s0) - 1, int(s1) + 2):
        best = None
        for p in polys:
            for (sa, ca), (sb, cb) in zip(p, p[1:] + p[:1]):
                if (sa - s) * (sb - s) > 0 or sa == sb:
                    continue
                c = ca + (cb - ca) * (s - sa) / (sb - sa)
                if (c > 0) != (side == 'L') or not (cmin <= abs(c) <= cmax):
                    continue
                if best is None or abs(c) < abs(best):
                    best = c
        if best is not None:
            res.append([s, round(best, 3)])
    return res


def main():
    real = json.load(open('public/data/chinatown_real.json'))
    out = {'about': 'Hero ground stretches, derived by tools/hero_ground/derive_streets.py from the LTA, NParks and OSM layers (see public/data/open/SOURCES.md). Local frame: s along u from O, c to the left.', 'stretches': []}
    for st in STRETCHES:
        ux, uz, loc = frame(st)
        s0, s1 = st['s0'], st['s1']
        rec = {k: v for k, v in st.items() if k not in ('B',)}
        rec['u'] = [round(ux, 6), round(uz, 6)]
        kl = [[loc(q) for q in it['p']] for it in items('kerb_lines')]
        kl = [c for pl in kl for c in clip_poly(pl, s0 - 3, s1 + 3, 25)]
        # raw kerb polylines (the runtime sweeps the kerb along them, returns into side streets included)
        rec['kerbLines'] = [[[round(a, 3), round(b, 3)] for a, b in simplify(pl, 0.01)] for pl in kl if any(s0 - 1 <= s <= s1 + 1 for s, c in pl)] if st['kind'] == 'road' else []
        rec['kerbL'] = side_line(kl, s0, s1, 'L', 0.5, 16) if st['kind'] == 'road' else []
        rec['kerbR'] = side_line(kl, s0, s1, 'R', 0.5, 16) if st['kind'] == 'road' else []
        if st['kind'] == 'pedestrian':
            # the old kerb lines on a flush street: c = 0 (the frame's own line) and the far one, which
            # the survey only has for part of the stretch: carried on at its mean offset where missing
            far = dict((s, c) for s, c in side_line(kl, s0, s1, 'L', 4, 12))
            mean = sum(far.values()) / len(far) if far else 8.4
            rec['oldKerbs'] = [[[s, round(far.get(s, mean), 3)] for s in range(int(s0) - 1, int(s1) + 2)], [[s, 0.0] for s in range(int(s0) - 1, int(s1) + 2)]]
        rec['facadeL'] = facade_line(real['buildings'], loc, s0, s1, 'L')
        rec['facadeR'] = facade_line(real['buildings'], loc, s0, s1, 'R')
        mk = []
        for it in items('lane_markings'):
            for pl in clip_poly([loc(q) for q in it['p']], s0, s1, 18):
                mk.append({'t': it['t'], 'p': [[round(a, 3), round(b, 3)] for a, b in simplify(pl)]})
        rec['markings'] = mk if st['kind'] == 'road' else []
        rec['dropped'] = [] if st['kind'] == 'road' else sorted({m['t'] for it in items('lane_markings') for m in [{'t': it['t']}] if any(s0 <= loc(q)[0] <= s1 and abs(loc(q)[1] - 4) < 6 for q in it['p'])})
        rec['arrows'] = [[*loc(a[:2]), a[2], a[3]] for a in items('arrow_markings') if s0 - 2 < loc(a[:2])[0] < s1 + 2 and abs(loc(a[:2])[1]) < 18] if st['kind'] == 'road' else []
        rec['words'] = [[*loc(a[:2]), a[2], a[3]] for a in items('word_markings') if s0 - 2 < loc(a[:2])[0] < s1 + 2 and abs(loc(a[:2])[1]) < 18] if st['kind'] == 'road' else []
        cr = []
        for it in items('road_crossings'):
            pl = [loc(q) for q in it['p']]
            if any(s0 - 8 < s < s1 + 8 and abs(c) < 20 for s, c in pl):
                cr.append(pl)
        rec['crossings'] = cr
        def pts(f, extra=None):
            r = []
            for a in items(f):
                s, c = loc(a[:2])
                if s0 - 3 < s < s1 + 3 and abs(c) < 18:
                    r.append([s, c] + (list(a[2:2 + extra]) if extra else []))
            return r
        rec['lamps'] = pts('lamp_posts', 2)
        rec['trees'] = pts('trees', 2)
        rec['bollards'] = pts('bollards')
        rec['boxes'] = pts('control_boxes')
        out['stretches'].append(rec)
        print(st['id'], 'kerbs', len(rec['kerbL']), len(rec['kerbR']), 'facades', len(rec['facadeL']), len(rec['facadeR']), 'markings', len(mk), 'lamps', len(rec['lamps']), 'trees', len(rec['trees']), 'dropped', rec['dropped'])
    os.makedirs(os.path.dirname(OUT), exist_ok=True)
    json.dump(out, open(OUT, 'w'), separators=(',', ':'))
    print(OUT, os.path.getsize(OUT), 'bytes')


main()

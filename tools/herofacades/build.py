# One hand-built shophouse front, from its hero record and the photo overrides in units.json.
#
#   ZB_ACG=<ambientCG folder> blender -b -t 6 --python tools/herofacades/build.py -- <records.json> <unit id> <out dir> [--fast]
#
# Everything in the unit's frame (glbFronts.ts): x along the front to the viewer's right, y up, z out to
# the street, origin on the street at the middle of the upper wall line. Blender is z-up, so a point
# (x, y, z) is made at (x, -z, y); the glTF exporter turns it back.
#
# The front is real geometry: wall slab with its openings cut (reveals), pilasters with bases and
# capitals, moulded architraves and arched heads with keystones, cornice with dentils, louvred
# shutters slat by slat, fanlights, parapet piers and glazed vent tiles, a tiled roof, the five-foot
# way's piers, beam, ceiling and roller shutters, signboards with depth, downpipes with hoppers and
# brackets, gutters, conduit, cable runs, a CCTV dome, a floodlight, an aircon unit, potted plants.
# Its look is baked into one atlas per unit (Cycles): scanned CC0 bases (ambientCG, box-projected,
# tinted to the photo's paints), curvature chips, contact grime from occlusion, water stains under
# every ledge, a bevelled normal. Then three levels: lod0 as built, lod1 and lod2 decimated.
import bpy, bmesh, json, math, os, sys, random
from mathutils import Vector, Matrix

argv = sys.argv[sys.argv.index('--') + 1:]
REC, UID, OUT = argv[0], argv[1], argv[2]
FAST = '--fast' in argv
HERE = os.path.dirname(os.path.abspath(__file__))
ACG = os.environ['ZB_ACG']  # folder of ambientCG sets (<name>/<name>_1K-JPG_*.jpg)
TEXD = os.environ.get('ZB_HF_TEX', os.path.join(OUT, '_tex'))
os.makedirs(OUT, exist_ok=True); os.makedirs(TEXD, exist_ok=True)

cfg = json.load(open(os.path.join(HERE, 'units.json')))
ALL = json.load(open(REC))
rec = next(r for r in ALL if r['u']['id'] == UID)
# which ends of the front have no neighbour (a street corner or a gap): those get a side return
def _open_ends():
    import numpy as _np
    m = _np.array(rec['m']).reshape(4, 4).T; o = m[:3, 3]; ex = m[:3, 0]; ez = m[:3, 2]
    w = rec['u']['width']; ends = [True, True]
    for r in ALL:
        if r is rec: continue
        m2 = _np.array(r['m']).reshape(4, 4).T
        if abs(m2[:3, 2] @ ez) < 0.95: continue
        d = m2[:3, 3] - o; s_ = d @ ex; t_ = d @ ez
        if abs(t_) > 1.5: continue
        gap = abs(s_) - (w + r['u']['width']) / 2
        if abs(gap) < 0.8: ends[0 if s_ < 0 else 1] = False
    return ends
OPEN = _open_ends()
u = rec['u']
ov = cfg['units'][UID]
T = cfg['templates'][ov['template']]
P = dict(u['paint']); P.update(T['paint'])
rnd = random.Random(u['seed'])
W = u['width']; HW = W / 2
party = u.get('party') or [True, True]
FF = u['ffw']
ATLAS = 512 if FAST else ov.get('atlas', 1024)

def hexc(h, a=1.0):
    h = h.lstrip('#'); c = [int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)]
    return tuple(x ** 2.2 for x in c) + (a,)

# ---------------------------------------------------------------- geometry collector
class Geo:
    def __init__(self):
        self.parts = {}
    def _p(self, mat):
        return self.parts.setdefault(mat, ([], []))
    def poly(self, mat, pts):
        """one face from unit-frame points"""
        v, f = self._p(mat); i = len(v)
        v.extend((p[0], -p[2], p[1]) for p in pts); f.append(tuple(range(i, i + len(pts))))
    def mesh(self, mat, verts, faces):
        v, f = self._p(mat); i = len(v)
        v.extend((p[0], -p[2], p[1]) for p in verts); f.extend(tuple(i + k for k in fc) for fc in faces)
    def box(self, mat, x0, x1, y0, y1, z0, z1, m=None):
        c = [(x0, y0, z0), (x1, y0, z0), (x1, y1, z0), (x0, y1, z0), (x0, y0, z1), (x1, y0, z1), (x1, y1, z1), (x0, y1, z1)]
        if m: c = [m(p) for p in c]
        self.mesh(mat, c, [(0, 3, 2, 1), (4, 5, 6, 7), (0, 1, 5, 4), (2, 3, 7, 6), (1, 2, 6, 5), (0, 4, 7, 3)])
    def sweep(self, mat, path, prof, z0=0.0, closed=False, cap=True):
        """profile (s: out from the path's right side, t: towards the street) along a path in the wall plane"""
        n = len(path); rings = []
        for i in range(n):
            a = path[i - 1] if (closed or i > 0) else None
            b = path[(i + 1) % n] if (closed or i < n - 1) else None
            p = Vector(path[i])
            d1 = (p - Vector(a)).normalized() if a is not None else None
            d2 = (Vector(b) - p).normalized() if b is not None else None
            d = (d1 + d2).normalized() if d1 is not None and d2 is not None else (d1 or d2)
            nn = Vector((d.y, -d.x))
            k = 1.0
            if d1 is not None and d2 is not None:
                k = 1 / max(0.3, Vector((d1.y, -d1.x)).dot(nn))
            rings.append([(p.x + nn.x * s * k, p.y + nn.y * s * k, z0 + t) for s, t in prof])
        m = len(prof); verts = [q for r in rings for q in r]; faces = []
        segs = n if closed else n - 1
        for i in range(segs):
            j = (i + 1) % n
            for k in range(m - 1):
                faces.append((i * m + k, j * m + k, j * m + k + 1, i * m + k + 1))
        if cap and not closed:
            faces.append(tuple(range(m - 1, -1, -1))); faces.append(tuple((n - 1) * m + k for k in range(m)))
        self.mesh(mat, verts, faces)
    def tube(self, mat, pts, r, sides=6):
        rings = []
        for i, p in enumerate(pts):
            p = Vector(p)
            d = (Vector(pts[min(i + 1, len(pts) - 1)]) - Vector(pts[max(i - 1, 0)])).normalized()
            a = Vector((0, 1, 0)) if abs(d.y) < 0.9 else Vector((1, 0, 0))
            e1 = d.cross(a).normalized(); e2 = d.cross(e1)
            rings.append([tuple(p + (e1 * math.cos(2 * math.pi * k / sides) + e2 * math.sin(2 * math.pi * k / sides)) * r) for k in range(sides)])
        verts = [q for r_ in rings for q in r_]; faces = []
        for i in range(len(pts) - 1):
            for k in range(sides):
                faces.append((i * sides + k, i * sides + (k + 1) % sides, (i + 1) * sides + (k + 1) % sides, (i + 1) * sides + k))
        faces.append(tuple(range(sides - 1, -1, -1))); faces.append(tuple((len(pts) - 1) * sides + k for k in range(sides)))
        self.mesh(mat, verts, faces)
    def cyl(self, mat, c, r, h, axis='y', sides=10):
        x, y, z = c
        if axis == 'y': self.tube(mat, [(x, y, z), (x, y + h, z)], r, sides)
        elif axis == 'z': self.tube(mat, [(x, y, z), (x, y, z + h)], r, sides)
        else: self.tube(mat, [(x, y, z), (x + h, y, z)], r, sides)

G = Geo()
counts = {}
def count(k, n=1): counts[k] = counts.get(k, 0) + n

def rotx(cy, cz, a):
    ca, sa = math.cos(a), math.sin(a)
    return lambda p: (p[0], cy + (p[1] - cy) * ca - (p[2] - cz) * sa, cz + (p[1] - cy) * sa + (p[2] - cz) * ca)

# ---------------------------------------------------------------- layout from the record and template
up = T['upper']
storeys = []
if up:
    storeys.append({'y0': up['y0'], 'y1': up['y1'], 'sill': up['sill'], 'w': up['openW'], 'h': up['openH'], 'arch': up['arch'], 'leaf': u['storeys'][0]['leaf']})
else:
    for s in u['storeys']:
        storeys.append({'y0': s['y0'], 'y1': s['y1'], 'sill': max(0.05, s['sill']), 'w': s['openW'], 'h': s['openH'], 'arch': (s['openW'] * 0.42 if s['head'] == 'arch' else 0), 'leaf': s['leaf']})
BAYS = T['bays'] or u['bays']
pitch = W / BAYS
bayx = [-HW + pitch * (i + 0.5) for i in range(BAYS)]
GROUND_TOP = storeys[0]['y0']
cor = T['cornice']
COR_Y = cor['y'] if cor['y'] else storeys[-1]['y1'] - 0.1
roofT = T['roof']
EAVE = roofT['eave'] if roofT else u['roof']['eave']
PAR = T['parapet']
WALL_TOP = (PAR['y0'] + PAR['wall'] + PAR['vent'] + PAR['coping']) if PAR else EAVE
SLAB = 0.24

# ---------------------------------------------------------------- upper wall with its openings cut
def opening_outline(cx, s, grow=0.0):
    x0, x1 = cx - s['w'] / 2 - grow, cx + s['w'] / 2 + grow
    y0 = s['y0'] + s['sill'] - grow; ys = s['y0'] + s['sill'] + s['h']
    pts = [(x0, y0), (x1, y0), (x1, ys)]
    if s['arch'] > 0:
        a = s['arch'] + grow; hw = (x1 - x0) / 2
        R = (hw * hw + a * a) / (2 * a); cy = ys + a - R; th = math.asin(hw / R)
        for k in range(1, 12):
            t = th - 2 * th * k / 12
            pts.append((cx + R * math.sin(t), cy + R * math.cos(t)))
    pts.append((x0, ys))
    return pts

wall_cutters = []
SLABG = Geo()
def wall():
    SLABG.box('plaster', -HW, HW, GROUND_TOP, (PAR['y0'] + PAR['wall']) if PAR else EAVE + 0.05, -SLAB, 0)
    for s in storeys:
        for cx in bayx:
            wall_cutters.append(opening_outline(cx, s))
            count('openings')

# ---------------------------------------------------------------- pilasters
def pilaster(x, w, out, y0, y1, mat='trim', cap=True):
    G.box(mat, x - w / 2, x + w / 2, y0 + 0.25, y1 - (0.32 if cap else 0), 0, out)
    # base: plinth and torus as stepped profiles
    G.box(mat, x - w / 2 - 0.04, x + w / 2 + 0.04, y0, y0 + 0.14, 0, out + 0.04)
    G.box(mat, x - w / 2 - 0.02, x + w / 2 + 0.02, y0 + 0.14, y0 + 0.25, 0, out + 0.02)
    if cap:
        yc = y1 - 0.32
        G.box(mat, x - w / 2 - 0.015, x + w / 2 + 0.015, yc, yc + 0.06, 0, out + 0.015)
        G.box(mat, x - w / 2, x + w / 2, yc + 0.06, yc + 0.2, 0, out)
        G.box(mat, x - w / 2 - 0.03, x + w / 2 + 0.03, yc + 0.2, yc + 0.25, 0, out + 0.03)
        G.box(mat, x - w / 2 - 0.05, x + w / 2 + 0.05, yc + 0.25, y1, 0, out + 0.05)
    # panel sunk in the shaft
    if w > 0.22 and y1 - y0 > 1.6:
        G.box(mat, x - w / 2 + 0.05, x + w / 2 - 0.05, y0 + 0.4, y1 - 0.6, out, out + 0.012)
    count('pilasters')

def pilasters():
    pp = u['partyPilaster']; w = max(pp['w'], 0.3)
    top = COR_Y
    for side, x in ((0, -HW + w / 2), (1, HW - w / 2)):
        if party[side]:
            pilaster(x, w, pp['out'], GROUND_TOP, top, 'pilaster')
    for i in range(1, BAYS):
        x = -HW + pitch * i
        pilaster(x, 0.2, 0.06, GROUND_TOP + 0.2, storeys[0]['y0'] + storeys[0]['sill'] + storeys[0]['h'], 'pilaster')

# ---------------------------------------------------------------- windows: architrave, sill, apron, keystone, joinery
ARCH_PROF = [(0, 0), (0, 0.03), (0.03, 0.05), (0.07, 0.05), (0.09, 0.03), (0.13, 0.025), (0.13, 0)]
def window(cx, s):
    outline = opening_outline(cx, s)
    G.sweep('trim', outline, ARCH_PROF, 0.0, closed=True)
    x0, x1 = cx - s['w'] / 2, cx + s['w'] / 2
    ysill = s['y0'] + s['sill']
    # sill: projecting, with a drip groove; apron panel below
    G.box('trim', x0 - 0.16, x1 + 0.16, ysill - 0.1, ysill, -0.02, 0.09)
    G.box('trim', x0 - 0.12, x1 + 0.12, ysill - 0.14, ysill - 0.1, -0.02, 0.06)
    if ysill - s['y0'] > 0.15:
        G.box('trim', x0, x1, s['y0'] + 0.05, ysill - 0.2, 0, 0.02)
    ys = ysill + s['h']
    if s['arch'] > 0:
        G.box('trim', cx - 0.07, cx + 0.07, ys + s['arch'] - 0.06, ys + s['arch'] + 0.18, 0, 0.07)  # keystone
        count('keystones')
    else:
        # flat head: a moulded hood on two small consoles
        G.box('trim', x0 - 0.18, x1 + 0.18, ys + 0.14, ys + 0.24, -0.01, 0.12)
        for xx in (x0 - 0.12, x1 + 0.08):
            G.box('trim', xx, xx + 0.04, ys - 0.02, ys + 0.14, 0, 0.08)
    # joinery set back in the reveal: frame, two leaves of louvres, fanlight
    zb = -0.13
    G.box('timber', x0, x0 + 0.06, ysill, ys, zb - 0.06, zb)
    G.box('timber', x1 - 0.06, x1, ysill, ys, zb - 0.06, zb)
    G.box('timber', x0, x1, ys - 0.06, ys, zb - 0.06, zb)
    leaf = s['leaf']; pitch_ = max(0.04, leaf['pitch'])
    for li, (lx0, lx1) in enumerate(((x0 + 0.06, cx - 0.005), (cx + 0.005, x1 - 0.06))):
        shutter(lx0, lx1, ysill + 0.02, ys - 0.06, zb + 0.004, leaf, pitch_, open_=0)
    if s['arch'] > 0:
        a = s['arch']; hw = s['w'] / 2; R = (hw * hw + a * a) / (2 * a); cyy = ys + a - R
        y = ys + 0.04
        n = 0
        while y < ys + a - 0.03:
            half = math.sqrt(max(0, R * R - (y - cyy) ** 2)) - 0.03
            if half > 0.05:
                G.box('timber', cx - half, cx + half, y - 0.007, y + 0.007, zb - 0.03, zb + 0.005, rotx(y, zb - 0.012, -0.6))
                n += 1
            y += pitch_ * 1.1
        G.box('timber', cx - 0.015, cx + 0.015, ys, ys + a - 0.02, zb - 0.035, zb + 0.008)
        count('fanlight slats', n)
    count('windows')

def shutter(x0, x1, y0, y1, z, leaf, pitch_, open_=0):
    st, rl = leaf['stile'], leaf['rail']
    G.box('timber', x0, x0 + st, y0, y1, z - leaf['thick'], z)
    G.box('timber', x1 - st, x1, y0, y1, z - leaf['thick'], z)
    G.box('timber', x0, x1, y0, y0 + rl * 1.4, z - leaf['thick'], z)
    G.box('timber', x0, x1, y1 - rl, y1, z - leaf['thick'], z)
    ym = y0 + (y1 - y0) * 0.52
    G.box('timber', x0, x1, ym - rl / 2, ym + rl / 2, z - leaf['thick'], z)
    n = 0
    for (a, b) in ((y0 + rl * 1.4, ym - rl / 2), (ym + rl / 2, y1 - rl)):
        y = a + pitch_ / 2
        while y < b - pitch_ / 3:
            G.box('timber', x0 + st, x1 - st, y - 0.0045, y + 0.0045, z - leaf['thick'] * 0.9, z - 0.004, rotx(y, z - leaf['thick'] / 2, -0.75))
            y += pitch_; n += 1
    # dark behind the louvres (the room)
    G.box('interior', x0, x1, y0, y1, z - leaf['thick'] - 0.06, z - leaf['thick'] - 0.05)
    count('shutter leaves'); count('louvre slats', n)
    # hinges: two per leaf
    for yy in (y0 + 0.25, y1 - 0.3):
        G.box('metal', x0 - 0.012, x0 + 0.02, yy, yy + 0.07, z - 0.01, z + 0.006)
        count('hinges')

# ---------------------------------------------------------------- cornice with dentils, string course
COR_PROF = [(0, 0), (0, 0.04), (-0.05, 0.06), (-0.09, 0.08), (-0.13, 0.14), (-0.18, 0.2), (-0.22, 0.3), (-0.3, 0.32), (-0.34, 0.3), (-0.36, 0.0)]
def cornice():
    h = cor['h']; y = COR_Y
    # a path along +x puts positive s below the line: the profile's negative s rises
    prof = [(s_ / 0.36 * h, t * cor['out'] / 0.32) for s_, t in COR_PROF]
    G.sweep('trim', [(-HW, y), (HW, y)], prof, 0.0)
    k = int(W / 0.11)
    for i in range(k):
        x = -HW + 0.05 + i * (W - 0.1) / max(1, k - 1)
        G.box('trim', x - 0.03, x + 0.03, y + 0.02, y + 0.1, 0.0, 0.09)
    count('dentils', k)
    # string course at the ffw beam
    G.box('trim', -HW, HW, GROUND_TOP - 0.04, GROUND_TOP + 0.1, 0, 0.07)
    G.box('trim', -HW, HW, GROUND_TOP + 0.1, GROUND_TOP + 0.14, 0, 0.04)

# ---------------------------------------------------------------- parapet of glazed vent tiles
def parapet():
    pr = PAR; y0 = pr['y0']; yv0 = y0 + pr['wall']; yv1 = yv0 + pr['vent']; yc = yv1
    G.box('trim', -HW, HW, yv0 - 0.05, yv0, -0.24, 0.04)
    piers = [-HW + 0.18, HW - 0.18] + [-HW + pitch * i for i in range(1, BAYS)]
    pw = 0.36
    for x in piers:
        G.box('pilaster', x - pw / 2, x + pw / 2, COR_Y + cor['h'], pr['pierTop'] - 0.18, -0.26, 0.06)
        G.box('pilaster', x - pw / 2 - 0.05, x + pw / 2 + 0.05, pr['pierTop'] - 0.18, pr['pierTop'] - 0.1, -0.31, 0.11)
        G.box('pilaster', x - pw / 2 - 0.02, x + pw / 2 + 0.02, pr['pierTop'] - 0.1, pr['pierTop'], -0.28, 0.08)
        G.box('pilaster', x - pw / 2 - 0.03, x + pw / 2 + 0.03, yv0 + 0.1, yv0 + 0.16, -0.28, 0.08)
        count('parapet piers')
    # vent tiles between the piers: a frame, a ring and four spokes each
    xs = sorted(piers)
    nt = 0
    for a, b in zip(xs[:-1], xs[1:]):
        x0, x1 = a + pw / 2, b - pw / 2
        tw = 0.2; cols = max(1, int((x1 - x0) / tw)); tw = (x1 - x0) / cols
        rows = max(1, int(pr['vent'] / 0.2)); th = pr['vent'] / rows
        for i in range(cols):
            for j in range(rows):
                tx0 = x0 + i * tw; ty0 = yv0 + j * th; cx = tx0 + tw / 2; cy = ty0 + th / 2
                G.box('vent', tx0, tx0 + tw, ty0, ty0 + 0.018, -0.12, -0.02)
                G.box('vent', tx0, tx0 + 0.018, ty0, ty0 + th, -0.12, -0.02)
                G.tube('vent', [(cx, cy, -0.12), (cx, cy, -0.02)], min(tw, th) * 0.28, 8)
                G.box('vent', cx - 0.008, cx + 0.008, ty0, ty0 + th, -0.1, -0.04)
                G.box('vent', tx0, tx0 + tw, cy - 0.008, cy + 0.008, -0.1, -0.04)
                nt += 1
        G.box('vent', x0, x1, yv1 - 0.018, yv1, -0.12, -0.02)
        G.box('interior', x0, x1, yv0, yv1, -0.2, -0.19)
    count('vent tiles', nt)
    G.box('trim', -HW, HW, yc, yc + pr['coping'], -0.28, 0.06)
    G.box('trim', -HW, HW, yc + pr['coping'] - 0.05, yc + pr['coping'], -0.3, 0.08)

# ---------------------------------------------------------------- roof: clay tiles in courses, fascia, gutter
def roof():
    if roofT:
        eave, ridge, run = roofT['eave'], roofT['ridge'], roofT['run']
        ov_, z0 = 0.0, -0.4
    else:
        r = u['roof']; eave = r['eave']; run = min(r['run'], 4.5); ridge = eave + math.tan(r['pitch']) * run; ov_, z0 = r['overhang'], 0.0
    zf = z0 + ov_
    slope = (ridge - eave) / run
    cols = int(W / 0.2); tw = W / cols; rows = int((run + ov_) / 0.24)
    seg = 4
    for j in range(rows):
        za = zf - j * 0.24; zb_ = za - 0.27
        ya = eave + (zf - za) * slope; yb = eave + (zf - zb_) * slope
        verts, faces = [], []
        for i in range(cols):
            for k in range(seg + 1):
                xx = -HW + i * tw + tw * k / seg
                hh = math.sin(math.pi * k / seg) * 0.045 + 0.012
                verts += [(xx, ya + hh + 0.012, za), (xx, yb + hh, zb_)]
        for i in range(cols * (seg + 1) - 1):
            if (i + 1) % (seg + 1) == 0: continue
            a = i * 2
            faces.append((a, a + 2, a + 3, a + 1))
        G.mesh('clay', verts, faces)
        # nose of the course
        G.box('clay', -HW, HW, ya - 0.006, ya + 0.02, za - 0.03, za)
    count('roof tile courses', rows); count('roof tiles', rows * cols)
    # rafters under the eave, fascia board and half-round gutter
    if ov_ > 0.1:
        for i in range(int(W / 0.6) + 1):
            x = -HW + 0.1 + i * 0.6
            if x > HW - 0.05: break
            G.box('timber_dark', x - 0.035, x + 0.035, eave - 0.12, eave - 0.02, 0.0, zf)
            count('rafters')
        G.box('timber_dark', -HW, HW, eave - 0.2, eave + 0.02, zf - 0.03, zf)
        G.box('timber_dark', -HW, HW, eave - 0.03, eave, 0.0, zf)
    gz = zf + 0.07
    pts = [(-HW, eave - 0.1, gz), (HW, eave - 0.1, gz)]
    G.tube('metal_light', pts, 0.06, 8)
    count('gutters')
    # ridge and party-wall upstands
    G.box('clay', -HW, HW, ridge - 0.02, ridge + 0.12, zf - run - ov_ - 0.1, zf - run - ov_ + 0.12)
    # party-wall coping following the slope (the gable walls themselves are the neighbours')
    if not PAR:
        for side, x in ((0, -HW), (1, HW)):
            if party[side]:
                xa, xb = (x, x + 0.14) if side == 0 else (x - 0.14, x)
                G.mesh('plaster', [(xa, eave + 0.05, zf), (xb, eave + 0.05, zf), (xb, ridge + 0.25, zf - run - ov_), (xa, ridge + 0.25, zf - run - ov_),
                                   (xa, eave + 0.3, zf), (xb, eave + 0.3, zf), (xb, ridge + 0.5, zf - run - ov_), (xa, ridge + 0.5, zf - run - ov_)],
                       [(0, 3, 2, 1), (4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (3, 0, 4, 7), (2, 3, 7, 6)])

# ---------------------------------------------------------------- five-foot way: piers, beam, ceiling, floor, shopfront
def ground():
    pier = FF['pier']; d = FF['depth']; fl = FF['floor']
    yb = GROUND_TOP
    for side, x in ((0, -HW + pier / 2), (1, HW - pier / 2)):
        if not party[side]: continue
        G.box('plaster_low', x - pier / 2, x + pier / 2, fl, yb - 0.45, -pier, FF['pierOut'])
        G.box('trim', x - pier / 2 - 0.03, x + pier / 2 + 0.03, fl, fl + 0.22, -pier - 0.03, FF['pierOut'] + 0.03)
        G.box('trim', x - pier / 2 - 0.04, x + pier / 2 + 0.04, yb - 0.6, yb - 0.45, -pier - 0.04, FF['pierOut'] + 0.04)
        count('ffw piers')
    G.box('plaster', -HW, HW, yb - 0.45, yb, -0.3, 0.02)  # beam
    G.box('plaster_low', -HW, HW, yb - 0.47, yb - 0.45, -d, 0)  # ceiling
    G.box('floor', -HW, HW, 0, fl, -d, 0.0)
    G.box('trim', -HW, HW, 0, fl, 0.0, 0.03)
    # back wall and shopfront at the back of the walkway
    G.box('plaster_low', -HW, HW, fl, yb - 0.45, -d - 0.25, -d)
    sw = min(u['shopfront']['openW'], W - 0.8); sh = 2.55
    x0, x1 = -sw / 2, sw / 2
    if ov['template'] == 'white' or u['shopfront']['kind'] == 'roller-shutter':
        # roller shutter: ribbed slats, bottom rail, side guides, a box drum above
        n = int(sh / 0.075)
        for i in range(n):
            y = fl + i * 0.075
            G.box('shutter', x0, x1, y, y + 0.07, -d + 0.02, -d + 0.035)
        G.box('metal', x0 - 0.06, x0, fl, fl + sh, -d + 0.0, -d + 0.06)
        G.box('metal', x1, x1 + 0.06, fl, fl + sh, -d + 0.0, -d + 0.06)
        G.box('metal', x0 - 0.08, x1 + 0.08, fl + sh, fl + sh + 0.32, -d, -d + 0.2)
        G.box('metal', x0 + 0.4, x0 + 0.6, fl + 0.02, fl + 0.06, -d + 0.035, -d + 0.07)  # handle
        count('roller shutter slats', n)
    else:
        # folding timber doors: panelled leaves
        nl = max(4, int(sw / 0.55)); lw = sw / nl
        for i in range(nl):
            a = x0 + i * lw
            G.box('timber', a + 0.004, a + lw - 0.004, fl, fl + sh, -d + 0.02, -d + 0.06)
            for (p0, p1) in ((0.12, 1.1), (1.25, 2.4)):
                G.box('timber', a + 0.06, a + lw - 0.06, fl + p0, fl + p1, -d + 0.06, -d + 0.075)
            count('door leaves')
    # signboard with depth over the shopfront: a frame and a sunk panel
    G.box('sign_wood', x0 - 0.1, x1 + 0.1, fl + sh + 0.35, yb - 0.55, -d + 0.02, -d + 0.12)
    G.box('trim', x0 - 0.14, x1 + 0.14, fl + sh + 0.32, fl + sh + 0.38, -d + 0.02, -d + 0.15)
    count('signboards')

# ---------------------------------------------------------------- services
def downpipe(x, ytop, z=0.09):
    G.tube('metal_light', [(x, 0.15, z), (x, ytop - 0.35, z)], 0.045, 8)
    G.box('metal_light', x - 0.11, x + 0.11, ytop - 0.35, ytop - 0.1, z - 0.08, z + 0.1)  # hopper head
    G.box('metal_light', x - 0.13, x + 0.13, ytop - 0.12, ytop - 0.08, z - 0.09, z + 0.12)
    G.tube('metal_light', [(x, 0.15, z), (x, 0.06, z + 0.06), (x, 0.04, z + 0.18)], 0.045, 8)  # shoe
    y = 0.8; n = 0
    while y < ytop - 0.5:
        G.box('metal', x - 0.06, x + 0.06, y, y + 0.035, -0.0, z + 0.05); y += 1.6; n += 1
    count('downpipes'); count('pipe brackets', n)

def cables():
    # a sagging run along the beam and a drop to a junction box, cleats every 0.5 m
    y = GROUND_TOP - 0.2; z = 0.05
    for k, off in enumerate((0.0, 0.035, 0.07)):
        pts = [(-HW + 0.05, y - off, z + 0.01 * k)]
        for i in range(1, 9):
            x = -HW + W * i / 8
            pts.append((x, y - off - 0.03 * math.sin(math.pi * (i % 2)), z + 0.01 * k))
        G.tube('cable', pts, 0.008, 5)
    for i in range(int(W / 0.5)):
        x = -HW + 0.25 + i * 0.5
        G.box('metal', x - 0.012, x + 0.012, y - 0.1, y + 0.02, 0.0, z + 0.03)
    count('cables', 3); count('cable cleats', int(W / 0.5))
    # conduit up the party side to the upper floor with a junction box
    x = -HW + 0.45
    G.tube('metal_light', [(x, GROUND_TOP - 0.2, 0.03), (x, storeys[0]['y0'] + 1.4, 0.03)], 0.016, 6)
    G.box('metal_light', x - 0.09, x + 0.09, storeys[0]['y0'] + 1.4, storeys[0]['y0'] + 1.62, 0.0, 0.08)
    count('conduits'); count('junction boxes')

def cctv(x, y):
    G.box('metal_light', x - 0.05, x + 0.05, y, y + 0.1, 0, 0.03)
    G.tube('metal_light', [(x, y + 0.05, 0.03), (x, y + 0.05, 0.18)], 0.015, 6)
    G.cyl('metal_light', (x, y - 0.02, 0.2), 0.06, 0.1, 'y', 10)
    G.cyl('glass_dark', (x, y - 0.06, 0.2), 0.045, 0.05, 'y', 10)
    count('cctv')

def floodlight(x, y):
    G.box('metal', x - 0.03, x + 0.03, y - 0.05, y + 0.05, 0, 0.02)
    G.tube('metal', [(x, y, 0.02), (x, y + 0.05, 0.25)], 0.012, 6)
    G.box('metal', x - 0.16, x + 0.16, y - 0.06, y + 0.16, 0.22, 0.3, rotx(y + 0.05, 0.26, 0.5))
    G.box('glass_dark', x - 0.14, x + 0.14, y - 0.04, y + 0.14, 0.3, 0.305, rotx(y + 0.05, 0.26, 0.5))
    count('floodlights')

def aircon(x, y):
    # split condenser on angle brackets, with its pipe pair and drain
    G.box('ac', x - 0.4, x + 0.4, y, y + 0.55, 0.06, 0.36)
    for i in range(10):
        G.box('metal', x - 0.36 + i * 0.05, x - 0.355 + i * 0.05, y + 0.06, y + 0.5, 0.36, 0.365)
    G.cyl('metal', (x + 0.12, y + 0.27, 0.36), 0.19, 0.012, 'z', 14)
    for xx in (x - 0.3, x + 0.3):
        G.box('metal', xx - 0.02, xx + 0.02, y - 0.04, y, 0.0, 0.42)
        G.box('metal', xx - 0.02, xx + 0.02, y - 0.4, y, 0.0, 0.03)
        G.tube('metal', [(xx, y - 0.38, 0.02), (xx, y - 0.02, 0.4)], 0.012, 4)
    G.tube('cable', [(x - 0.42, y + 0.2, 0.15), (x - 0.6, y + 0.2, 0.06), (x - 0.6, y + 1.2, 0.05)], 0.02, 6)
    G.tube('cable', [(x + 0.3, y, 0.2), (x + 0.3, y - 0.3, 0.1), (x + 0.35, y - 1.5, 0.06)], 0.008, 5)
    count('aircon units'); count('aircon brackets', 2)

def vsign(x, y0, y1, face_png):
    # a vertical lightbox on two brackets, standing off the wall: box, rim, face on both sides
    w = 0.07; d = 0.5; zc = 0.3 + d / 2
    G.box('metal', x - 0.02, x + 0.02, y0 + 0.3, y0 + 0.36, 0, zc - d / 2)
    G.box('metal', x - 0.02, x + 0.02, y1 - 0.36, y1 - 0.3, 0, zc - d / 2)
    G.box('sign_rim', x - 0.03, x + 0.03, y0, y1, zc - d / 2 - 0.02, zc + d / 2 + 0.02)
    # the faces are their own UV-mapped quads (the sign texture is baked into the atlas)
    G.box('sign_rim', x - 0.035, x + 0.035, y0 - 0.02, y0, zc - d / 2 - 0.03, zc + d / 2 + 0.03)
    G.box('sign_rim', x - 0.035, x + 0.035, y1, y1 + 0.02, zc - d / 2 - 0.03, zc + d / 2 + 0.03)
    count('vertical signs')
    return (x, y0, y1, zc, d)

# ---------------------------------------------------------------- side return at an open end
def side_return(side):
    x = -HW if side == 0 else HW
    depth = min(u['depth'], 12.0)
    top = WALL_TOP if PAR else EAVE + 0.05
    xo = x - 0.24 if side == 0 else x
    xi = x if side == 0 else x + 0.24
    # the wall itself, back from the front line (the five-foot way's end is open under the beam)
    G.box('plaster', xo, xi, GROUND_TOP - 0.45, top, -depth, 0)
    G.box('plaster_low', xo, xi, 0, GROUND_TOP - 0.45, -depth, -FF['depth'] - 0.25)
    # string course and cornice carried round, quoin pilaster at the corner
    sx = -1 if side == 0 else 1
    face = xo if side == 0 else xi
    G.box('trim', face - (0.07 if side == 0 else 0), face + (0.07 if side else 0), GROUND_TOP - 0.04, GROUND_TOP + 0.12, -depth, 0)
    G.box('trim', face - (0.3 if side == 0 else 0), face + (0.3 if side else 0), COR_Y, COR_Y + cor['h'] * 0.6, -depth, 0.1)
    pilaster_side = 'pilaster'
    G.box(pilaster_side, face - (0.12 if side == 0 else 0), face + (0.12 if side else 0), GROUND_TOP, COR_Y, -0.34, 0.13)
    # closed windows along the side, a downpipe at the back
    n = max(1, int((depth - 2.5) / 3.0))
    for i in range(n):
        zc = -2.2 - i * 3.0
        for s_ in storeys:
            y0 = s_['y0'] + s_['sill'] + 0.2; y1 = y0 + min(2.2, s_['h'] * 0.8)
            fo = face - 0.012 if side == 0 else face + 0.012
            G.box('trim', min(face, fo) - 0.04, max(face, fo) + 0.04, y0 - 0.12, y1 + 0.12, zc - 0.62, zc + 0.62)
            G.box('timber', min(face, fo) - 0.05, max(face, fo) + 0.05, y0, y1, zc - 0.5, zc + 0.5)
            for k in range(int((y1 - y0) / 0.06)):
                yy = y0 + 0.03 + k * 0.06
                G.box('timber', min(face, fo) - 0.07, max(face, fo) + 0.07, yy, yy + 0.012, zc - 0.47, zc + 0.47)
            count('side windows')
    G.tube('metal_light', [(face + sx * 0.08, 0.15, -depth + 0.3), (face + sx * 0.08, top - 0.3, -depth + 0.3)], 0.045, 8)
    # the gable: the side wall carried up under the roof's slope to the ridge, with a coping on its rake
    if not PAR:
        r = u['roof']; run = min(r['run'], 4.5); rise = math.tan(r['pitch']) * run
        zf = r['overhang']; zr = -run
        for xa, xb in ((xo, xi),):
            vs = [(xa, top, zf), (xa, top, zr), (xa, top + rise + 0.05, zr), (xb, top, zf), (xb, top, zr), (xb, top + rise + 0.05, zr)]
            G.mesh('plaster', vs, [(0, 1, 2), (5, 4, 3), (0, 3, 4, 1), (1, 4, 5, 2), (2, 5, 3, 0)])
            G.mesh('trim', [(xa - 0.04, top + 0.02, zf + 0.05), (xb + 0.04, top + 0.02, zf + 0.05), (xb + 0.04, top + rise + 0.1, zr), (xa - 0.04, top + rise + 0.1, zr),
                            (xa - 0.04, top + 0.14, zf + 0.05), (xb + 0.04, top + 0.14, zf + 0.05), (xb + 0.04, top + rise + 0.22, zr), (xa - 0.04, top + rise + 0.22, zr)],
                   [(0, 3, 2, 1), (4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (3, 0, 4, 7), (2, 3, 7, 6)])
        count('gables')
    count('side returns'); count('downpipes')

# ---------------------------------------------------------------- build
for side in (0, 1):
    if OPEN[side]: side_return(side)
print('HF_OPEN', UID, OPEN)
wall()
pilasters()
for s in storeys:
    for cx in bayx:
        window(cx, s)
cornice()
if PAR: parapet()
roof()
ground()
cables()
if party[0]: downpipe(-HW + 0.12, EAVE if not PAR else PAR['y0'] + 0.3)
elif not PAR: downpipe(HW - 0.12, EAVE)
if T['aircon'] and rnd.random() < 0.75:
    aircon(bayx[0] + pitch * 0.5 if BAYS > 1 else 0, storeys[0]['y1'] - 0.9)
if rnd.random() < 0.5 or ov.get('sign'):
    cctv(HW - 0.4, GROUND_TOP - 0.62)
if ov['template'] == 'orange' and UID.endswith('25'):
    floodlight(-HW + 0.5, storeys[0]['y0'] + 0.6)
sign = None
if ov.get('sign') and ov['template'] == 'orange':
    sign = vsign(HW - 0.32, storeys[0]['y0'] + 0.2, storeys[0]['y1'] + 0.6, None)

# ---------------------------------------------------------------- materials (bake sources)
def img(path):
    return bpy.data.images.load(path, check_existing=True)

def acg(name, kind):
    for f in os.listdir(os.path.join(ACG, name)):
        if f.endswith('_' + kind + '.jpg'): return os.path.join(ACG, name, f)
    return None

BASES = {
    'plaster': 'PaintedPlaster017', 'plaster_low': 'Plaster007', 'trim': 'PaintedPlaster017', 'pilaster': 'PaintedPlaster017',
    'timber': 'PaintedWood007A', 'timber_dark': 'Wood049', 'sign_wood': 'PaintedWood005', 'metal': 'Metal034', 'metal_light': 'Paint004',
    'clay': 'RoofingTiles013A', 'vent': 'GlazedTerracotta001', 'floor': 'Plaster007', 'shutter': 'Metal034', 'ac': 'Paint004',
    'cable': None, 'interior': None, 'glass_dark': None, 'sign_rim': 'Paint004', 'sign_face': None, 'leaf': None,
}
PAINT = {
    'plaster': P['wall'], 'plaster_low': P.get('ground', P['wall']), 'trim': P.get('trim', P['wall']), 'pilaster': P.get('pilaster', P['trim']),
    'timber': P['joinery'], 'timber_dark': '#3b2c22', 'sign_wood': '#2a1d14', 'metal': '#5d5f60', 'metal_light': '#d9d8d2',
    'clay': '#a4583a', 'vent': P.get('vent', '#22483a'), 'floor': '#8f8a80', 'shutter': P.get('shutter', '#8f9294'), 'ac': '#e6e5df',
    'cable': '#141414', 'interior': '#0d0b0a', 'glass_dark': '#101214', 'sign_rim': '#c9c6be', 'sign_face': '#ffffff', 'leaf': '#3a6a2a',
}
ROUGH = {'metal': 0.55, 'metal_light': 0.6, 'vent': 0.3, 'glass_dark': 0.15, 'cable': 0.5, 'clay': 0.8, 'timber': 0.62, 'ac': 0.5}
SCALE = {'plaster': 1.6, 'plaster_low': 1.6, 'trim': 1.2, 'pilaster': 1.4, 'timber': 0.9, 'timber_dark': 1.2, 'clay': 1.2, 'vent': 0.6, 'floor': 1.4, 'metal': 0.8, 'metal_light': 1.0, 'shutter': 1.0, 'ac': 1.0, 'sign_wood': 1.0, 'sign_rim': 1.0}
AGE = 0.55 + u['age'] * 0.6

_means = {}
def scan_mean(im):
    import numpy as np
    if im.name not in _means:
        px = np.array(im.pixels[:], np.float32).reshape(-1, 4)[::7]
        _means[im.name] = float((px[:, :3] @ np.array([0.2126, 0.7152, 0.0722], np.float32)).mean())
    return _means[im.name]

def make_mat(name):
    m = bpy.data.materials.new('hf_' + name); m.use_nodes = True
    nt = m.node_tree; N = nt.nodes; L = nt.links
    for n in list(N): N.remove(n)
    out = N.new('ShaderNodeOutputMaterial'); bsdf = N.new('ShaderNodeBsdfPrincipled')
    L.new(bsdf.outputs[0], out.inputs[0])
    paint = N.new('ShaderNodeRGB'); paint.outputs[0].default_value = hexc(PAINT[name])
    col = paint.outputs[0]
    rough = N.new('ShaderNodeValue'); rough.outputs[0].default_value = ROUGH.get(name, 0.85)
    rgh = rough.outputs[0]
    nrm = None
    base = BASES.get(name)
    tc = N.new('ShaderNodeTexCoord'); mp = N.new('ShaderNodeMapping')
    s = 1.0 / SCALE.get(name, 1.0); mp.inputs['Scale'].default_value = (s, s, s)
    L.new(tc.outputs['Object'], mp.inputs['Vector'])
    if base:
        def tex(kind, non_color):
            p = acg(base, kind)
            if not p: return None
            t = N.new('ShaderNodeTexImage'); t.image = img(p); t.projection = 'BOX'; t.projection_blend = 0.25
            if non_color: t.image.colorspace_settings.name = 'Non-Color'
            L.new(mp.outputs[0], t.inputs[0]); return t
        c = tex('Color', False)
        if c:
            # the scan's light and dark, around the paint colour (its own hue is dropped)
            bw = N.new('ShaderNodeRGBToBW'); L.new(c.outputs[0], bw.inputs[0])
            # normalised to the scan's own mean, so a dark scan does not darken a pale paint
            mean = scan_mean(c.image)
            k = N.new('ShaderNodeMath'); k.operation = 'MULTIPLY_ADD'; k.inputs[1].default_value = 0.6 / max(0.05, mean); k.inputs[2].default_value = 0.4
            L.new(bw.outputs[0], k.inputs[0])
            mul = N.new('ShaderNodeMix'); mul.data_type = 'RGBA'; mul.blend_type = 'MULTIPLY'; mul.inputs['Factor'].default_value = 1.0
            L.new(paint.outputs[0], mul.inputs[6]); L.new(k.outputs[0], mul.inputs[7])
            if name in ('clay', 'vent', 'timber_dark', 'metal'):
                # these keep some of their own colour variation
                mx = N.new('ShaderNodeMix'); mx.data_type = 'RGBA'; mx.inputs['Factor'].default_value = 0.08 if name == 'vent' else 0.35
                L.new(mul.outputs[2], mx.inputs[6]); L.new(c.outputs[0], mx.inputs[7]); col = mx.outputs[2]
            else:
                col = mul.outputs[2]
        r = tex('Roughness', True)
        if r:
            rm = N.new('ShaderNodeMath'); rm.operation = 'MULTIPLY_ADD'; rm.inputs[1].default_value = 0.5; rm.inputs[2].default_value = ROUGH.get(name, 0.85) * 0.55
            L.new(r.outputs[0], rm.inputs[0]); rgh = rm.outputs[0]
        nm = tex('NormalGL', True)
        if nm:
            nmap = N.new('ShaderNodeNormalMap'); nmap.inputs['Strength'].default_value = 0.8
            L.new(nm.outputs[0], nmap.inputs['Color']); nrm = nmap.outputs[0]
    # weathering: edges chipped, hollows grimed, streaks under every ledge
    if name not in ('interior', 'glass_dark', 'cable', 'sign_face', 'leaf'):
        geo = N.new('ShaderNodeNewGeometry')
        bev = N.new('ShaderNodeBevel'); bev.samples = 6; bev.inputs['Radius'].default_value = 0.018
        if nrm: L.new(nrm, bev.inputs['Normal'])
        dot = N.new('ShaderNodeVectorMath'); dot.operation = 'DOT_PRODUCT'
        L.new(bev.outputs[0], dot.inputs[0]); L.new(geo.outputs['Normal'], dot.inputs[1])
        edge = N.new('ShaderNodeMapRange'); edge.inputs['From Min'].default_value = 0.995; edge.inputs['From Max'].default_value = 0.9
        L.new(dot.outputs['Value'], edge.inputs['Value'])
        nz = N.new('ShaderNodeTexNoise'); nz.inputs['Scale'].default_value = 9.0; nz.inputs['Detail'].default_value = 8
        L.new(tc.outputs['Object'], nz.inputs['Vector'])
        chip = N.new('ShaderNodeMath'); chip.operation = 'MULTIPLY'; L.new(edge.outputs[0], chip.inputs[0]); L.new(nz.outputs[0], chip.inputs[1])
        chip2 = N.new('ShaderNodeMapRange'); chip2.inputs['From Min'].default_value = 0.32 - 0.08 * AGE; chip2.inputs['From Max'].default_value = 0.42
        L.new(chip.outputs[0], chip2.inputs['Value'])
        under = N.new('ShaderNodeRGB'); under.outputs[0].default_value = hexc('#b9ae98' if name.startswith(('plaster', 'trim', 'pilaster')) else '#6b5a4a')
        mc = N.new('ShaderNodeMix'); mc.data_type = 'RGBA'; L.new(chip2.outputs[0], mc.inputs['Factor']); L.new(col, mc.inputs[6]); L.new(under.outputs[0], mc.inputs[7]); col = mc.outputs[2]
        # contact grime in the hollows
        joinery = name in ('timber', 'shutter', 'metal', 'metal_light', 'ac', 'sign_rim')
        ao = N.new('ShaderNodeAmbientOcclusion'); ao.samples = 12 if not FAST else 4; ao.inputs['Distance'].default_value = 0.1 if joinery else 0.35
        g1 = N.new('ShaderNodeMapRange'); g1.inputs['From Min'].default_value = 1.0; g1.inputs['From Max'].default_value = 0.25
        g1.inputs['To Max'].default_value = (0.2 if joinery else 0.5) * AGE
        L.new(ao.outputs['AO'], g1.inputs['Value'])
        # streaks: what is sheltered from straight above, drawn out downward
        aoup = N.new('ShaderNodeAmbientOcclusion'); aoup.samples = 8 if not FAST else 3; aoup.inputs['Distance'].default_value = 1.6; aoup.only_local = False
        upn = N.new('ShaderNodeCombineXYZ'); upn.inputs[2].default_value = 1.0
        L.new(upn.outputs[0], aoup.inputs['Normal'])
        sm = N.new('ShaderNodeMapping'); sm.inputs['Scale'].default_value = (14.0, 14.0, 0.7)
        L.new(tc.outputs['Object'], sm.inputs['Vector'])
        sn = N.new('ShaderNodeTexNoise'); sn.inputs['Scale'].default_value = 3.0; sn.inputs['Detail'].default_value = 4
        L.new(sm.outputs[0], sn.inputs['Vector'])
        st = N.new('ShaderNodeMath'); st.operation = 'MULTIPLY'
        inv = N.new('ShaderNodeMath'); inv.operation = 'SUBTRACT'; inv.inputs[0].default_value = 1.0; L.new(aoup.outputs['AO'], inv.inputs[1])
        L.new(inv.outputs[0], st.inputs[0]); L.new(sn.outputs['Fac'], st.inputs[1])
        st2 = N.new('ShaderNodeMapRange'); st2.inputs['From Min'].default_value = 0.08; st2.inputs['From Max'].default_value = 0.45; st2.inputs['To Max'].default_value = 0.6 * AGE
        L.new(st.outputs[0], st2.inputs['Value'])
        # a broad, low-frequency mottling of the paint
        mn = N.new('ShaderNodeTexNoise'); mn.inputs['Scale'].default_value = 0.6; mn.inputs['Detail'].default_value = 3
        L.new(tc.outputs['Object'], mn.inputs['Vector'])
        mot = N.new('ShaderNodeMapRange'); mot.inputs['From Min'].default_value = 0.4; mot.inputs['From Max'].default_value = 0.7; mot.inputs['To Max'].default_value = 0.22 * AGE
        L.new(mn.outputs['Fac'], mot.inputs['Value'])
        dirt = N.new('ShaderNodeRGB'); dirt.outputs[0].default_value = hexc('#4a4236')
        streakc = N.new('ShaderNodeRGB'); streakc.outputs[0].default_value = hexc('#56524a')
        for fac, cc in ((mot.outputs[0], dirt), (g1.outputs[0], dirt), (st2.outputs[0], streakc)):
            mm = N.new('ShaderNodeMix'); mm.data_type = 'RGBA'; mm.blend_type = 'MULTIPLY' if cc is dirt else 'MIX'
            L.new(fac, mm.inputs['Factor']); L.new(col, mm.inputs[6]); L.new(cc.outputs[0], mm.inputs[7]); col = mm.outputs[2]
        # roughness: streaks and grime a little rougher
        rr = N.new('ShaderNodeMath'); rr.operation = 'ADD'; L.new(rgh, rr.inputs[0]); L.new(g1.outputs[0], rr.inputs[1]); rr.use_clamp = True; rgh = rr.outputs[0]
        nrm = bev.outputs[0]
    L.new(col, bsdf.inputs['Base Color']); L.new(rgh, bsdf.inputs['Roughness'])
    if nrm: L.new(nrm, bsdf.inputs['Normal'])
    m['hf_name'] = name
    return m

# ---------------------------------------------------------------- objects
def build_object(name, parts, extra=None):
    me = bpy.data.meshes.new(name); verts, faces, mids = [], [], []
    mats = []
    for mat, (v, f) in parts.items():
        i0 = len(verts); verts.extend(v); mi = len(mats); mats.append(mat)
        for fc in f: faces.append(tuple(i0 + k for k in fc)); mids.append(mi)
    me.from_pydata(verts, [], faces); me.update()
    for mat in mats: me.materials.append(make_mat(mat))
    for p, mi in zip(me.polygons, mids): p.material_index = mi
    ob = bpy.data.objects.new(name, me); bpy.context.scene.collection.objects.link(ob)
    return ob

for o in list(bpy.data.objects): bpy.data.objects.remove(o)
front = build_object('front', G.parts)
bpy.context.view_layer.objects.active = front; front.select_set(True)

# cut the openings (boolean with one prism per opening)
cut_parts = Geo()
for ol in wall_cutters:
    n = len(ol)
    vs = [(x, y, 0.3) for x, y in ol] + [(x, y, -SLAB - 0.3) for x, y in ol]
    fs = [tuple(range(n - 1, -1, -1)), tuple(range(n, 2 * n))] + [(i, (i + 1) % n, n + (i + 1) % n, n + i) for i in range(n)]
    cut_parts.mesh('cut', vs, fs)
cv, cf = cut_parts.parts['cut']
cme = bpy.data.meshes.new('cut'); cme.from_pydata(cv, [], cf); cme.update()
cutter = bpy.data.objects.new('cut', cme); bpy.context.scene.collection.objects.link(cutter)
def fix_normals(me_):
    b_ = bmesh.new(); b_.from_mesh(me_); bmesh.ops.recalc_face_normals(b_, faces=b_.faces); b_.to_mesh(me_); b_.free()
fix_normals(cme)
slab_ob = build_object('slab', SLABG.parts)
fix_normals(slab_ob.data)
bpy.ops.object.select_all(action='DESELECT'); slab_ob.select_set(True); bpy.context.view_layer.objects.active = slab_ob
mod = slab_ob.modifiers.new('cut', 'BOOLEAN'); mod.operation = 'DIFFERENCE'; mod.object = cutter; mod.solver = 'EXACT'
bpy.ops.object.modifier_apply(modifier='cut')
bpy.data.objects.remove(cutter)
bpy.ops.object.select_all(action='DESELECT'); front.select_set(True); slab_ob.select_set(True); bpy.context.view_layer.objects.active = front
bpy.ops.object.join()
# faces nobody in the street sees: pointing into the building at or behind the wall line, or straight down on the roof
bm = bmesh.new(); bm.from_mesh(front.data)
names = [m['hf_name'] if m else '' for m in front.data.materials]
dead = []
for f in bm.faces:
    c = f.calc_center_median(); n = f.normal  # blender frame: unit z = -y
    uz, uy = -c.y, c.z; nz_, ny_ = -n.y, n.z
    if nz_ < -0.7 and uz < 0.002: dead.append(f)
    elif names[f.material_index] == 'clay' and ny_ < -0.5: dead.append(f)
bmesh.ops.delete(bm, geom=dead, context='FACES')
bm.to_mesh(front.data); bm.free()
print('HF_CULLED', len(dead))

# sign faces: quads on both sides of the lightbox with their own image
if sign:
    sx, y0, y1, zc, d = sign
    face_png = os.path.join(TEXD, UID + '_sign.png')
    if os.path.exists(face_png):
        sg = Geo()
        for side in (-1, 1):
            x = sx + side * 0.036
            pts = [(x, y0 + 0.03, zc - d / 2 + 0.01), (x, y0 + 0.03, zc + d / 2 - 0.01), (x, y1 - 0.03, zc + d / 2 - 0.01), (x, y1 - 0.03, zc - d / 2 + 0.01)]
            if side < 0: pts = pts[::-1]
            sg.poly('sign_face', pts)
        so = build_object('signface', sg.parts)
        uvl = so.data.uv_layers.new(name='UVMap')
        for poly in so.data.polygons:
            for li, vi in zip(poly.loop_indices, poly.vertices):
                co = so.data.vertices[vi].co
                uvl.data[li].uv = ((-co.y - (zc - d / 2)) / d, (co.z - y0) / (y1 - y0))
        m = so.data.materials[0]; N = m.node_tree.nodes; L = m.node_tree.links
        t = N.new('ShaderNodeTexImage'); t.image = img(face_png)
        uvn = N.new('ShaderNodeUVMap'); uvn.uv_map = 'UVMap'; L.new(uvn.outputs[0], t.inputs[0])
        bsdf = [n for n in N if n.type == 'BSDF_PRINCIPLED'][0]; L.new(t.outputs[0], bsdf.inputs['Base Color'])
        bpy.ops.object.select_all(action='DESELECT'); front.select_set(True); so.select_set(True); bpy.context.view_layer.objects.active = front
        if not front.data.uv_layers: front.data.uv_layers.new(name='UVMap')
        bpy.ops.object.join()
        count('sign faces', 2)

# ---------------------------------------------------------------- plants on the parapet / in pots (alpha cards, not baked)
leaf_ob = None
if T['plants']:
    import numpy as np
    S_ = 128; yy, xx = np.mgrid[0:S_, 0:S_] / (S_ - 1)
    rgba = np.zeros((S_, S_, 4), np.float32)
    rr = random.Random(7)
    for k in range(9):
        cx, cy, ang, L_, Wd = rr.uniform(0.25, 0.75), rr.uniform(0.2, 0.8), rr.uniform(0, math.pi), rr.uniform(0.25, 0.42), rr.uniform(0.06, 0.1)
        dx, dy = xx - cx, yy - cy
        a = dx * math.cos(ang) + dy * math.sin(ang); b = -dx * math.sin(ang) + dy * math.cos(ang)
        inside = (a / L_) ** 2 + (b / Wd) ** 2 < 1
        g = rr.uniform(0.18, 0.42)
        shade = 0.75 + 0.25 * (a / L_)
        col = np.stack([g * 0.35 * shade, g * shade, g * 0.25 * shade, np.ones_like(shade)], -1)
        rgba[inside] = col[inside]
    im = bpy.data.images.new('hf_leaf', S_, S_, alpha=True); im.pixels = rgba.ravel(); im.filepath_raw = os.path.join(TEXD, 'leaf.png'); im.file_format = 'PNG'; im.save()
    lg = Geo(); quads = []
    spots = []
    if PAR:
        for i in range(T['plants']):
            spots.append((rnd.uniform(-HW + 0.4, HW - 0.4), PAR['y0'] + PAR['wall'] + 0.05, -0.6 - rnd.uniform(0, 0.6), rnd.uniform(0.6, 1.6)))
    else:
        spots.append((rnd.uniform(-HW + 0.6, HW - 0.6), storeys[0]['y0'] + storeys[0]['sill'] - 0.02, 0.12, 0.45))
    for (px, py, pz, h) in spots:
        for k in range(int(10 + h * 14)):
            a = rnd.uniform(0, math.pi * 2); r_ = rnd.uniform(0.05, 0.35 * h); y = py + 0.2 + rnd.uniform(0.0, h)
            cx, cz = px + math.cos(a) * r_, pz + math.sin(a) * r_
            s = rnd.uniform(0.25, 0.45); t = rnd.uniform(0, math.pi)
            ex, ez = math.cos(t) * s / 2, math.sin(t) * s / 2
            lg.poly('leaf', [(cx - ex, y - s / 2, cz - ez), (cx + ex, y - s / 2, cz + ez), (cx + ex, y + s / 2, cz + ez), (cx - ex, y + s / 2, cz - ez)])
            quads.append(1)
        count('plants')
    leaf_ob = build_object('leaves', {'leaf': lg.parts['leaf']})
    uvl = leaf_ob.data.uv_layers.new(name='UVMap')
    for poly in leaf_ob.data.polygons:
        for li, c in zip(poly.loop_indices, [(0, 0), (1, 0), (1, 1), (0, 1)]): uvl.data[li].uv = c
    m = bpy.data.materials.new('hf_leaves'); m.use_nodes = True; N = m.node_tree.nodes; L = m.node_tree.links
    bsdf = N['Principled BSDF']; t = N.new('ShaderNodeTexImage'); t.image = im
    L.new(t.outputs['Color'], bsdf.inputs['Base Color']); L.new(t.outputs['Alpha'], bsdf.inputs['Alpha'])
    bsdf.inputs['Roughness'].default_value = 0.7
    try: m.surface_render_method = 'DITHERED'
    except Exception: pass
    leaf_ob.data.materials.clear(); leaf_ob.data.materials.append(m)
    # pots: baked with the rest
    pg = Geo()
    for (px, py, pz, h) in spots:
        pr_ = 0.2 if PAR else 0.1
        pg.tube('clay', [(px, py, pz), (px, py + 0.32, pz)], pr_, 10)
        pg.tube('clay', [(px, py + 0.3, pz), (px, py + 0.34, pz)], pr_ * 1.15, 10)
        count('pots')
    po = build_object('pots', pg.parts)
    bpy.ops.object.select_all(action='DESELECT'); front.select_set(True); po.select_set(True); bpy.context.view_layer.objects.active = front
    if not front.data.uv_layers: front.data.uv_layers.new(name='UVMap')
    bpy.ops.object.join()

print('HF_SLOTS', [m.name if m else None for m in front.data.materials])
bpy.ops.object.select_all(action='DESELECT'); front.select_set(True); bpy.context.view_layer.objects.active = front
bpy.ops.object.material_slot_remove_unused()
tris_lod0 = sum(len(p.vertices) - 2 for p in front.data.polygons)
print('HF_GEOM', UID, 'tris', tris_lod0, json.dumps(counts))

# ---------------------------------------------------------------- bake the look into one atlas
sc = bpy.context.scene
sc.render.engine = 'CYCLES'; sc.cycles.device = 'CPU'; sc.cycles.samples = 8 if FAST else 24
sc.cycles.use_denoising = False
sc.render.bake.margin = 6
me = front.data
if 'UVMap' not in me.uv_layers: me.uv_layers.new(name='UVMap')
atl = me.uv_layers.new(name='atlas'); me.uv_layers.active = atl
bpy.ops.object.select_all(action='DESELECT'); front.select_set(True); bpy.context.view_layer.objects.active = front
bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT')
bpy.ops.uv.smart_project(angle_limit=math.radians(60), island_margin=0.002, scale_to_bounds=False)
bpy.ops.object.mode_set(mode='OBJECT')
SHARE = {'clay': 0.4, 'interior': 0.15, 'floor': 0.35, 'plaster_low': 0.6, 'cable': 0.4, 'shutter': 0.6, 'sign_face': 2.5, 'plaster': 1.25, 'pilaster': 1.15, 'trim': 1.1}
bm = bmesh.new(); bm.from_mesh(me); uvl_ = bm.loops.layers.uv['atlas']
names = [m['hf_name'] if m else '' for m in me.materials]
for f in bm.faces:
    k = SHARE.get(names[f.material_index], 1.0)
    if k != 1.0:
        for l in f.loops: l[uvl_].uv *= k
bm.to_mesh(me); bm.free()
bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT')
try:
    bpy.ops.uv.pack_islands(margin=0.0015, rotate=True, shape_method='AABB')
except TypeError:
    bpy.ops.uv.pack_islands(margin=0.0015)
bpy.ops.object.mode_set(mode='OBJECT')

def bake(kind, size, colorspace, **kw):
    im = bpy.data.images.new(f'{UID}_{kind}', size, size, alpha=False, float_buffer=False)
    im.colorspace_settings.name = colorspace
    for m in me.materials:
        N = m.node_tree.nodes
        for n in [n for n in N if n.name == 'hf_target']: N.remove(n)
        t = N.new('ShaderNodeTexImage'); t.name = 'hf_target'; t.image = im
        for n in N: n.select = False
        t.select = True; N.active = t
    bpy.ops.object.bake(**kw)
    return im

A = ATLAS
im_col = bake('albedo', A, 'sRGB', type='DIFFUSE', pass_filter={'COLOR'}, margin=6)
im_nrm = bake('normal', max(512, A // 2), 'Non-Color', type='NORMAL', normal_space='TANGENT', margin=6)
im_rgh = bake('rough', max(256, A // 2), 'Non-Color', type='ROUGHNESS', margin=6)
sc.cycles.samples = 16 if FAST else 64
im_ao = bake('ao', max(256, A // 2), 'Non-Color', type='AO', margin=6)

# ORM: occlusion in R, roughness in G, no metal
import numpy as np
n2 = im_rgh.size[0]
ao = np.array(im_ao.pixels[:]).reshape(n2, n2, 4)
rg = np.array(im_rgh.pixels[:]).reshape(n2, n2, 4)
orm = np.ones((n2, n2, 4), np.float32)
orm[..., 0] = 0.35 + 0.65 * ao[..., 0]; orm[..., 1] = rg[..., 0]; orm[..., 2] = 0.0
im_orm = bpy.data.images.new(f'{UID}_orm', n2, n2, alpha=False); im_orm.colorspace_settings.name = 'Non-Color'; im_orm.pixels = orm.ravel()
# a little of the occlusion also darkens the albedo (contact shadow the sun cannot remove)
ac = np.array(im_col.pixels[:]).reshape(A, A, 4)
aoA = np.kron(ao[..., 0], np.ones((A // n2, A // n2)))
ac[..., :3] *= (0.78 + 0.22 * aoA)[..., None]
im_col.pixels = ac.ravel()
for im, nm_ in ((im_col, 'albedo'), (im_nrm, 'normal'), (im_orm, 'orm')):
    im.filepath_raw = os.path.join(TEXD, f'{UID}_{nm_}.png'); im.file_format = 'PNG'; im.save()

# ---------------------------------------------------------------- final material, export three levels
def final_mat():
    m = bpy.data.materials.new(f'hf_{UID}'); m.use_nodes = True; N = m.node_tree.nodes; L = m.node_tree.links
    b = N['Principled BSDF']
    uvn = N.new('ShaderNodeUVMap'); uvn.uv_map = 'atlas'
    t1 = N.new('ShaderNodeTexImage'); t1.image = im_col; L.new(uvn.outputs[0], t1.inputs[0]); L.new(t1.outputs[0], b.inputs['Base Color'])
    t2 = N.new('ShaderNodeTexImage'); t2.image = im_nrm; L.new(uvn.outputs[0], t2.inputs[0])
    nm = N.new('ShaderNodeNormalMap'); nm.uv_map = 'atlas'; L.new(t2.outputs[0], nm.inputs['Color']); L.new(nm.outputs[0], b.inputs['Normal'])
    t3 = N.new('ShaderNodeTexImage'); t3.image = im_orm; L.new(uvn.outputs[0], t3.inputs[0])
    sp = N.new('ShaderNodeSeparateColor'); L.new(t3.outputs[0], sp.inputs[0])
    L.new(sp.outputs[1], b.inputs['Roughness']); L.new(sp.outputs[2], b.inputs['Metallic'])
    # occlusion for the exporter
    g = bpy.data.node_groups.get('glTF Material Output') or bpy.data.node_groups.new('glTF Material Output', 'ShaderNodeTree')
    if not g.interface.items_tree:
        g.interface.new_socket('Occlusion', in_out='INPUT', socket_type='NodeSocketFloat')
    gn = N.new('ShaderNodeGroup'); gn.node_tree = g; L.new(sp.outputs[0], gn.inputs['Occlusion'])
    return m

fm = final_mat()
me.materials.clear(); me.materials.append(fm)
for p in me.polygons: p.material_index = 0
# keep only the atlas UVs
for l in [l for l in me.uv_layers if l.name != 'atlas']: me.uv_layers.remove(l)
me.uv_layers['atlas'].name = 'UVMap'
for n in fm.node_tree.nodes:
    if n.type == 'UV_MAP': n.uv_map = 'UVMap'
    if n.type == 'NORMAL_MAP': n.uv_map = 'UVMap'

stats = {'id': UID, 'tris': [], 'bytes': 0, 'counts': counts}
def export(lod, ratio):
    objs = [front] + ([leaf_ob] if leaf_ob else [])
    dups = []
    for o in objs:
        d = o.copy(); d.data = o.data.copy(); bpy.context.scene.collection.objects.link(d); dups.append(d)
        if ratio < 1 and o is front:
            md = d.modifiers.new('dec', 'DECIMATE'); md.ratio = ratio; md.use_collapse_triangulate = True
            bpy.ops.object.select_all(action='DESELECT'); d.select_set(True); bpy.context.view_layer.objects.active = d
            bpy.ops.object.modifier_apply(modifier='dec')
        if ratio < 0.5 and o is leaf_ob:
            bm_ = bmesh.new(); bm_.from_mesh(d.data); bm_.faces.ensure_lookup_table()
            bmesh.ops.delete(bm_, geom=[f for i, f in enumerate(bm_.faces) if i % 3], context='FACES'); bm_.to_mesh(d.data); bm_.free()
    for d, o in zip(dups, objs): d.name = o.name
    swaps = []
    if lod >= 2:
        # the far level carries its atlas at half size
        for im in (im_col, im_nrm, im_orm):
            h = im.copy(); h.scale(max(128, im.size[0] // 2), max(128, im.size[1] // 2)); swaps.append((im, h))
        for n in fm.node_tree.nodes:
            if n.type == 'TEX_IMAGE':
                for a, b in swaps:
                    if n.image == a: n.image = b
    bpy.ops.object.select_all(action='DESELECT')
    for d in dups: d.select_set(True)
    path = os.path.join(OUT, f'{UID}.lod{lod}.glb')
    bpy.ops.export_scene.gltf(filepath=path, export_format='GLB', use_selection=True, export_image_format='JPEG',
                              export_jpeg_quality=92, export_apply=True, export_yup=True, export_materials='EXPORT', export_texcoords=True, export_normals=True, export_tangents=False)
    t = sum(sum(len(p.vertices) - 2 for p in d.data.polygons) for d in dups)
    stats['tris'].append(t); stats['bytes'] += os.path.getsize(path)
    for d in dups: bpy.data.objects.remove(d)
    for n in fm.node_tree.nodes:
        if n.type == 'TEX_IMAGE':
            for a, b in swaps:
                if n.image == b: n.image = a
export(0, 1.0)
export(1, 0.45)
export(2, 0.12)
json.dump(stats, open(os.path.join(OUT, f'{UID}.json'), 'w'))
print('HF_OK', json.dumps(stats))

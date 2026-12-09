"""Geometry sink for the baked pilot: plain Python lists of vertices and faces per material, with
per-vertex attributes, turned into one Blender mesh per (group, material) at the end.

Everything is built in a local frame (a shophouse unit, the street) and transformed into the street frame
(Blender X = metres along Pagoda St from t0, Y = -s (towards the south row), Z up) by a 4x4 matrix.
Bevels are real geometry: `box()` cuts its edges with a chamfer of width `bev` (two segments, so edges catch
light like plaster and timber do), and the Bevel + Weighted Normal modifiers in build_scene.py round off
what the primitives leave sharp.
"""
import math

V3 = tuple


def mat_apply(M, p):
    x, y, z = p
    return (
        M[0][0] * x + M[0][1] * y + M[0][2] * z + M[0][3],
        M[1][0] * x + M[1][1] * y + M[1][2] * z + M[1][3],
        M[2][0] * x + M[2][1] * y + M[2][2] * z + M[2][3],
    )


def mat_mul(A, B):
    return [[sum(A[i][k] * B[k][j] for k in range(4)) for j in range(4)] for i in range(4)]


def mat_translate(x, y, z):
    return [[1, 0, 0, x], [0, 1, 0, y], [0, 0, 1, z], [0, 0, 0, 1]]


def mat_rot_z(a):
    c, s = math.cos(a), math.sin(a)
    return [[c, -s, 0, 0], [s, c, 0, 0], [0, 0, 1, 0], [0, 0, 0, 1]]


def mat_rot_x(a):
    c, s = math.cos(a), math.sin(a)
    return [[1, 0, 0, 0], [0, c, -s, 0], [0, s, c, 0], [0, 0, 0, 1]]


def mat_rot_y(a):
    c, s = math.cos(a), math.sin(a)
    return [[c, 0, s, 0], [0, 1, 0, 0], [-s, 0, c, 0], [0, 0, 0, 1]]


IDENT = [[1, 0, 0, 0], [0, 1, 0, 0], [0, 0, 1, 0], [0, 0, 0, 1]]


class Part:
    """One material's triangles/quads in one group."""

    def __init__(self):
        self.v = []      # positions (street frame)
        self.f = []      # faces (tuples of vertex indices)
        self.paint = []  # per vertex RGB (linear 0..1): the paint or base tint
        self.lp = []     # per vertex local position (unit frame): drives streaks, splash, soot
        self.wear = []   # per vertex scalar: how much this surface is handled / weathered (0..1)


class Sink:
    def __init__(self):
        self.parts = {}  # (group, material) -> Part
        self.M = IDENT
        self.L = IDENT  # local frame -> unit frame (what 'lp' stores: streaks and splash follow unit heights)
        self.group = 'misc'
        self.paint = (0.8, 0.8, 0.8)
        self.wear = 0.5
        self.stack = []

    # ----------------------------------------------------------------- state
    def push(self, M=None, group=None, paint=None, wear=None, unit=False):
        self.stack.append((self.M, self.L, self.group, self.paint, self.wear))
        if M is not None:
            self.M = mat_mul(self.M, M)
            self.L = IDENT if unit else mat_mul(self.L, M)
        if group is not None:
            self.group = group
        if paint is not None:
            self.paint = paint
        if wear is not None:
            self.wear = wear

    def pop(self):
        self.M, self.L, self.group, self.paint, self.wear = self.stack.pop()

    def part(self, mat):
        k = (self.group, mat)
        if k not in self.parts:
            self.parts[k] = Part()
        return self.parts[k]

    # ----------------------------------------------------------------- raw
    def poly(self, mat, pts, paint=None):
        """A planar polygon (local coordinates, counter-clockwise seen from its front)."""
        P = self.part(mat)
        base = len(P.v)
        c = paint or self.paint
        for p in pts:
            P.v.append(mat_apply(self.M, p))
            P.paint.append(c)
            P.lp.append(mat_apply(self.L, p))
            P.wear.append(self.wear)
        P.f.append(tuple(range(base, base + len(pts))))

    def quad_strip(self, mat, rows, closed_u=False, cap=False, paint=None, flip=False):
        """A grid of points rows[i][j] (i across, j along); faces between neighbours."""
        P = self.part(mat)
        base = len(P.v)
        c = paint or self.paint
        nI = len(rows)
        nJ = len(rows[0])
        for row in rows:
            for p in row:
                P.v.append(mat_apply(self.M, p))
                P.paint.append(c)
                P.lp.append(mat_apply(self.L, p))
                P.wear.append(self.wear)
        iMax = nI if closed_u else nI - 1
        for i in range(iMax):
            i2 = (i + 1) % nI
            for j in range(nJ - 1):
                a = base + i * nJ + j
                b = base + i2 * nJ + j
                P.f.append((b, b + 1, a + 1, a) if flip else (a, a + 1, b + 1, b))
        if cap and closed_u:
            P.f.append(tuple(base + i * nJ for i in range(nI))[::-1])
            P.f.append(tuple(base + i * nJ + nJ - 1 for i in range(nI)))

    # ----------------------------------------------------------------- solids
    def box(self, mat, x0, x1, y0, y1, z0, z1, bev=0.006, paint=None, skip=()):
        """Axis-aligned box in local coordinates with chamfered edges (bev metres).
        skip: faces to leave out ('-x', '+x', '-y', '+y', '-z', '+z')."""
        if x1 < x0:
            x0, x1 = x1, x0
        if y1 < y0:
            y0, y1 = y1, y0
        if z1 < z0:
            z0, z1 = z1, z0
        b = min(bev, (x1 - x0) * 0.3, (y1 - y0) * 0.3, (z1 - z0) * 0.3)
        if b <= 0.0005:
            self._box_plain(mat, x0, x1, y0, y1, z0, z1, paint, skip)
            return
        # chamfered box: 24 vertices (each corner split in three), 6 main faces, 12 edge faces, 8 corner tris
        xs = (x0, x0 + b, x1 - b, x1)
        ys = (y0, y0 + b, y1 - b, y1)
        zs = (z0, z0 + b, z1 - b, z1)
        def V(ix, iy, iz):
            return (xs[ix], ys[iy], zs[iz])
        F = []
        # main faces
        if '-x' not in skip: F.append([V(0, 1, 1), V(0, 1, 2), V(0, 2, 2), V(0, 2, 1)])
        if '+x' not in skip: F.append([V(3, 1, 1), V(3, 2, 1), V(3, 2, 2), V(3, 1, 2)])
        if '-y' not in skip: F.append([V(1, 0, 1), V(2, 0, 1), V(2, 0, 2), V(1, 0, 2)])
        if '+y' not in skip: F.append([V(1, 3, 1), V(1, 3, 2), V(2, 3, 2), V(2, 3, 1)])
        if '-z' not in skip: F.append([V(1, 1, 0), V(1, 2, 0), V(2, 2, 0), V(2, 1, 0)])
        if '+z' not in skip: F.append([V(1, 1, 3), V(2, 1, 3), V(2, 2, 3), V(1, 2, 3)])
        # edges along x
        for iy, iz, fl in ((0, 0, 0), (3, 0, 1), (3, 3, 0), (0, 3, 1)):
            a = (1 if iy == 0 else 2, iz if iz in (0, 3) else iz)
        # explicit edge faces (chamfers)
        F += [
            # along x (y,z corners)
            [V(1, 0, 1), V(1, 1, 0), V(2, 1, 0), V(2, 0, 1)],
            [V(1, 2, 0), V(1, 3, 1), V(2, 3, 1), V(2, 2, 0)],
            [V(1, 3, 2), V(1, 2, 3), V(2, 2, 3), V(2, 3, 2)],
            [V(1, 1, 3), V(1, 0, 2), V(2, 0, 2), V(2, 1, 3)],
            # along y (x,z corners)
            [V(0, 1, 1), V(0, 2, 1), V(1, 2, 0), V(1, 1, 0)],
            [V(2, 1, 0), V(2, 2, 0), V(3, 2, 1), V(3, 1, 1)],
            [V(3, 1, 2), V(3, 2, 2), V(2, 2, 3), V(2, 1, 3)],
            [V(1, 1, 3), V(1, 2, 3), V(0, 2, 2), V(0, 1, 2)],
            # along z (x,y corners)
            [V(0, 1, 1), V(1, 0, 1), V(1, 0, 2), V(0, 1, 2)],
            [V(2, 0, 1), V(3, 1, 1), V(3, 1, 2), V(2, 0, 2)],
            [V(3, 2, 1), V(2, 3, 1), V(2, 3, 2), V(3, 2, 2)],
            [V(1, 3, 1), V(0, 2, 1), V(0, 2, 2), V(1, 3, 2)],
            # corners
            [V(0, 1, 1), V(1, 1, 0), V(1, 0, 1)],
            [V(3, 1, 1), V(2, 0, 1), V(2, 1, 0)],
            [V(3, 2, 1), V(2, 2, 0), V(2, 3, 1)],
            [V(0, 2, 1), V(1, 3, 1), V(1, 2, 0)],
            [V(0, 1, 2), V(1, 0, 2), V(1, 1, 3)],
            [V(3, 1, 2), V(2, 1, 3), V(2, 0, 2)],
            [V(3, 2, 2), V(2, 3, 2), V(2, 2, 3)],
            [V(0, 2, 2), V(1, 2, 3), V(1, 3, 2)],
        ]
        for f in F:
            self.poly(mat, f, paint)

    def _box_plain(self, mat, x0, x1, y0, y1, z0, z1, paint=None, skip=()):
        F = {
            '-x': [(x0, y0, z0), (x0, y0, z1), (x0, y1, z1), (x0, y1, z0)],
            '+x': [(x1, y0, z0), (x1, y1, z0), (x1, y1, z1), (x1, y0, z1)],
            '-y': [(x0, y0, z0), (x1, y0, z0), (x1, y0, z1), (x0, y0, z1)],
            '+y': [(x0, y1, z0), (x0, y1, z1), (x1, y1, z1), (x1, y1, z0)],
            '-z': [(x0, y0, z0), (x0, y1, z0), (x1, y1, z0), (x1, y0, z0)],
            '+z': [(x0, y0, z1), (x1, y0, z1), (x1, y1, z1), (x0, y1, z1)],
        }
        for k, f in F.items():
            if k not in skip:
                self.poly(mat, f, paint)

    def sweep_x(self, mat, profile, x0, x1, cap=True, paint=None, miter=(0.0, 0.0)):
        """Moulding: a profile [(y, z), ...] (open polyline, from the wall outwards and back) swept along x.
        miter: how far the profile's outermost point is pulled in at each end (a mitred return is
        approximated by sloping the end, giving a 45-degree return where miter = projection)."""
        rows = []
        for (y, z) in profile:
            # end x shifted by -y * miter (projection-proportional) so returns read as mitred
            ax = x0 + (-y) * miter[0]
            bx = x1 - (-y) * miter[1]
            rows.append([(ax, y, z), (bx, y, z)])
        self.quad_strip(mat, rows, paint=paint)
        if cap:
            # end caps: polygon from the profile closed back to the wall (y = 0 plane)
            p0 = [(x0 + (-y) * miter[0], y, z) for (y, z) in profile]
            p1 = [(x1 - (-y) * miter[1], y, z) for (y, z) in profile]
            self.poly(mat, p0[::-1] if self._cap_flip(profile) else p0, paint)
            self.poly(mat, p1 if self._cap_flip(profile) else p1[::-1], paint)

    @staticmethod
    def _cap_flip(profile):
        # signed area of the profile polygon in (y, z): decides the cap winding
        a = 0.0
        n = len(profile)
        for i in range(n):
            y0, z0 = profile[i]
            y1, z1 = profile[(i + 1) % n]
            a += y0 * z1 - y1 * z0
        return a > 0

    def sweep_path(self, mat, profile, path, paint=None, closed=False):
        """Sweep a profile [(o, z')] along a path in the local x-z plane [(x, z, nx, nz)]: o is the offset
        along the path's outward normal (nx, nz) in the wall plane, y' is the stand-off from the wall
        (profile given as (y, d): y stand-off (negative = out of the wall), d along the in-plane normal)."""
        rows = []
        for (y, d) in profile:
            row = []
            for (x, z, nx, nz) in path:
                row.append((x + nx * d, y, z + nz * d))
            rows.append(row)
        self.quad_strip(mat, rows, paint=paint)

    def cylinder(self, mat, p0, p1, r, seg=10, cap=True, paint=None, r1=None):
        """Cylinder (or cone frustum with r1) between local points p0 and p1."""
        r1 = r if r1 is None else r1
        ax = [p1[i] - p0[i] for i in range(3)]
        L = math.sqrt(sum(a * a for a in ax)) or 1e-6
        a = [c / L for c in ax]
        # perpendicular basis
        t = (1, 0, 0) if abs(a[0]) < 0.9 else (0, 1, 0)
        b1 = (a[1] * t[2] - a[2] * t[1], a[2] * t[0] - a[0] * t[2], a[0] * t[1] - a[1] * t[0])
        n1 = math.sqrt(sum(c * c for c in b1))
        b1 = tuple(c / n1 for c in b1)
        b2 = (a[1] * b1[2] - a[2] * b1[1], a[2] * b1[0] - a[0] * b1[2], a[0] * b1[1] - a[1] * b1[0])
        rows = []
        for i in range(seg):
            th = 2 * math.pi * i / seg
            c, s = math.cos(th), math.sin(th)
            d = tuple(b1[k] * c + b2[k] * s for k in range(3))
            rows.append([tuple(p0[k] + d[k] * r for k in range(3)), tuple(p1[k] + d[k] * r1 for k in range(3))])
        self.quad_strip(mat, rows[::-1], closed_u=True, cap=cap, paint=paint)

    def lathe(self, mat, base, prof, seg=10, paint=None):
        """Turned part about the local z axis at base (x, y, z): prof = [(r, h), ...] bottom to top."""
        bx, by, bz = base
        rows = []
        for i in range(seg):
            th = 2 * math.pi * i / seg
            c, s = math.cos(th), math.sin(th)
            rows.append([(bx + r * c, by + r * s, bz + h) for (r, h) in prof])
        self.quad_strip(mat, rows[::-1], closed_u=True, paint=paint)

    def tilted_board(self, mat, x0, x1, yc, zc, depth, thick, angle, bev=0.003, paint=None):
        """A louvre blade: a board spanning x0..x1, centred at (yc, zc), rotated by angle about x."""
        self.push(mat_mul(mat_translate(0, yc, zc), mat_rot_x(angle)))
        self.box(mat, x0, x1, -depth / 2, depth / 2, -thick / 2, thick / 2, bev=bev, paint=paint)
        self.pop()

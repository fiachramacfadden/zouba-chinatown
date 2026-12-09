"""Build the pilot stretch of Pagoda St in Blender (headless) and save it as a .blend (not committed).

  python tools/bakedpilot/blender/build_scene.py --out /path/scene.blend [--kiosks kiosks.json]

Runs with the `bpy` module (Blender 4.5 LTS as a Python package, GPL; outputs are ours).
Frames: game world x = metres west, z = metres north. Street frame (this scene): X = t - t0 metres along the
Pagoda St centre line (OSM, as streetscape.ts) from A = (-109.4, 194.7) towards the west, Y = -s (s = metres
to the north side of the line), Z up from the street paving. bakedPilot.ts in the game applies the inverse.
"""
import argparse
import json
import math
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
REPO = os.path.abspath(os.path.join(HERE, '..', '..', '..'))
sys.path.insert(0, HERE)

import bpy  # noqa: E402
import bmesh  # noqa: E402
import numpy as np  # noqa: E402

from geo import Sink, mat_translate, mat_rot_z  # noqa: E402
import shophouse  # noqa: E402
import units  # noqa: E402
import materials  # noqa: E402

FRAME = json.load(open(os.path.join(HERE, '..', 'plots.json')))
A = FRAME['A']
UX, UZ = FRAME['u']
T0 = FRAME['t0']
GROUND_T = (74.0, 113.0)


def ts_to_b(t, s):
    return (t - T0, -s)


def world_to_b(x, z):
    dx, dz = x - A[0], z - A[1]
    t = dx * UX + dz * UZ
    s = -dx * UZ + dz * UX
    return ts_to_b(t, s)


def b_dir_to_world(v):
    """Blender street-frame direction -> game world (x west, y up, z north)."""
    bx, by, bz = v
    t, s = bx, -by
    return (t * UX + s * (-UZ), bz, t * UZ + s * UX)


def world_dir_to_b(d):
    wx, wy, wz = d
    t = wx * UX + wz * UZ
    s = wx * (-UZ) + wz * UX
    return (t, -s, wy)


def unit_fronts(side):
    """Front edges of the plots on one side, ordered left to right as seen from the street."""
    out = []
    for p in FRAME['plots']:
        if p['side'] != side:
            continue
        ring = p['ring']
        smin = min(abs(s) for t, s in ring)
        near = [(t, s) for t, s in ring if abs(s) < smin + 0.35]
        a = min(near, key=lambda q: q[0])
        b = max(near, key=lambda q: q[0])
        out.append((a, b))
    out.sort(key=lambda e: e[0][0])
    if side == 'N':
        # seen from the street the north row runs right to left in t
        out = [(b, a) for (a, b) in out[::-1]]
    return out


def b_to_world(X, Y):
    t, s = X + T0, -Y
    return (A[0] + UX * t - UZ * s, A[1] + UZ * t + UX * s)


def pilot_kiosks():
    """Kiosks of the Chinatown Street Market in front of the pilot's walkways (the game's own kiosk object,
    objects/kiosk.ts: 4.4 m with deck, 2.4 m deep plus a 0.9 m apron, one every 4.5 m, as the photographs
    of 2025-02-24 show both sides of this part of the street lined). Back of the footprint 0.6 m in front of
    the walkway step, open front towards the aisle (local +z)."""
    out = []
    for side in ('S', 'N'):
        fronts = unit_fronts(side)
        ts = [p[0] for e in fronts for p in e]
        t0, t1 = min(ts), max(ts)
        n = int((t1 - t0 - 0.3) / 4.5)
        start = (t0 + t1) / 2 - (n - 1) * 4.5 / 2
        for k in range(n):
            t = start + k * 4.5
            # facade s at this t (interpolate the nearest front)
            sf = None
            for (a, b) in fronts:
                lo, hi = min(a[0], b[0]), max(a[0], b[0])
                if lo - 0.01 <= t <= hi + 0.01:
                    f = (t - a[0]) / (b[0] - a[0])
                    sf = a[1] + (b[1] - a[1]) * f
            if sf is None:
                continue
            sg = 1 if sf > 0 else -1
            sc = sf - sg * 2.0
            X, Y = t - T0, -sc
            x, z = b_to_world(X, Y)
            # facing the aisle: towards the centre line
            fx, fz = b_to_world(X, Y + sg * 1.0)
            fx, fz = fx - x, fz - z
            out.append({'x': round(x, 3), 'z': round(z, 3), 'fx': round(fx, 4), 'fz': round(fz, 4), 'side': side, 't': round(t, 2)})
    return out


def pilot_colliders():
    """Collision rings (world frame) for the pilot rows: each plot behind its walkway (the shopfront wall
    2.0 m in from the front), plus one 0.46 m square per pier on the party lines."""
    rings = []
    for side in ('S', 'N'):
        fronts = unit_fronts(side)
        plots = sorted([q for q in FRAME['plots'] if q['side'] == side], key=lambda q: min(x for x, _ in q['ring']))
        for q in plots:
            ring = q['ring']
            smin = min(abs(s) for t, s in ring)
            sg = 1 if ring[0][1] > 0 else -1
            out = []
            for t, s in ring:
                if abs(s) < smin + 0.35:
                    s = s + sg * 2.0  # front pulled back to the shopfront wall
                out.append(b_to_world(t - T0, -s))
            rings.append([[round(x, 3), round(z, 3)] for x, z in out])
        for (a, b) in fronts:
            for (t, s) in (a, b):
                sg = 1 if s > 0 else -1
                c = [(t - 0.23, s - sg * 0.06), (t + 0.23, s - sg * 0.06), (t + 0.23, s + sg * 0.4), (t - 0.23, s + sg * 0.4)]
                rings.append([[round(x, 3), round(z, 3)] for x, z in (b_to_world(tt - T0, -ss) for tt, ss in c)])
    return rings


def build(kiosks):
    S = Sink()
    i = 0
    for side in ('S', 'N'):
        fronts = unit_fronts(side)
        n = len(fronts)
        for k, (a, b) in enumerate(fronts):
            pa = ts_to_b(*a)
            pb = ts_to_b(*b)
            dx, dy = pb[0] - pa[0], pb[1] - pa[1]
            W = math.hypot(dx, dy)
            ex = (dx / W, dy / W)
            ey = (-ex[1], ex[0])
            M = [[ex[0], ey[0], 0, pa[0]], [ex[1], ey[1], 0, pa[1]], [0, 0, 1, 0], [0, 0, 0, 1]]
            rec = units.record(i)
            S.push(M, group=side, unit=True)
            shophouse.build_unit(S, rec, W, left_party=True, right_party=(k == n - 1), end_left=(k == 0), end_right=(k == n - 1))
            S.pop()
            i += 1
    # ---------------------------------------------------------------- street
    S.push(group='G', paint=(1, 1, 1), wear=0.5)
    x0, x1 = GROUND_T[0] - T0, GROUND_T[1] - T0
    yN, yS = -5.6, 8.9
    nx, ny = int((x1 - x0) / 0.5), int((yS - yN) / 0.5)
    rows = []
    for ix in range(nx + 1):
        x = x0 + (x1 - x0) * ix / nx
        rows.append([(x, yN + (yS - yN) * j / ny, 0.0) for j in range(ny + 1)])
    S.quad_strip('paving', rows, flip=True)
    # drain gratings along the foot of each walkway step, and two inspection covers on the centre line
    for side, yy, sgn in (('S', 8.33, 1), ('N', -4.92, -1)):
        for (a, b) in unit_fronts(side):
            p = ts_to_b(*a)
            q = ts_to_b(*b)
            xa, xb = min(p[0], q[0]), max(p[0], q[0])
            ya = (p[1] + q[1]) / 2
            # the grating sits 0.30 to 0.62 m in front of the step
            g0 = ya - sgn * 0.62
            g1 = ya - sgn * 0.32
            lo, hi = min(g0, g1), max(g0, g1)
            S.push(paint=(0.4, 0.4, 0.39))
            S.box('grating', xa + 0.02, xb - 0.02, lo + 0.03, hi - 0.03, -0.02, 0.003, 0.003, skip=('-z',))
            S.box('metal', xa, xb, lo, lo + 0.03, -0.02, 0.006, 0.003, skip=('-z',), paint=(0.3, 0.3, 0.29))
            S.box('metal', xa, xb, hi - 0.03, hi, -0.02, 0.006, 0.003, skip=('-z',), paint=(0.3, 0.3, 0.29))
            S.pop()
    for xc in (14.0, 30.0):
        S.box('grating', xc - 0.45, xc + 0.45, 1.3 - 0.3, 1.3 + 0.3, -0.01, 0.004, 0.004, skip=('-z',), paint=(0.33, 0.33, 0.32))
    S.pop()
    # ---------------------------------------------------------------- kiosk proxies (bake occluders only)
    S.push(group='K', paint=(0.5, 0.5, 0.5))
    for k in kiosks:
        bx, by = world_to_b(k['x'], k['z'])
        fx, fy = world_dir_to_b((k['fx'], 0, k['fz']))[:2]
        ang = math.atan2(-fx, fy)
        S.push(mat_translate(bx, by, 0.0))
        S.push(mat_rot_z(ang))
        # deck, back and side panels, roof canopy, stock mass (KIOSK_FOOTPRINT: x -2.2..2.2, front +z 2.1)
        S.box('proxy', -2.2, 2.2, -1.2, 1.25, 0.0, 0.12, 0.01)
        S.box('proxy', -2.1, 2.1, -1.2, -1.1, 0.12, 2.55, 0.01)
        S.box('proxy', -2.1, -2.0, -1.2, 1.2, 0.12, 2.55, 0.01)
        S.box('proxy', 2.0, 2.1, -1.2, 1.2, 0.12, 2.55, 0.01)
        S.box('proxy', -2.25, 2.25, -1.3, 1.45, 2.55, 2.62, 0.01)
        S.box('proxy', -2.25, 2.25, 1.3, 1.45, 2.2, 2.62, 0.01)
        S.box('proxy', -1.9, 1.9, -1.05, -0.4, 0.12, 2.1, 0.02)
        S.box('proxy', -1.5, 1.5, 1.2, 2.0, 0.12, 1.3, 0.02)
        S.pop()
        S.pop()
    S.pop()
    return S


def make_objects(S):
    mats = materials.build_all()
    groups = {}
    for (g, m), P in S.parts.items():
        groups.setdefault(g, []).append((m, P))
    objs = {}
    for g, parts in groups.items():
        verts, faces, fmat, paint, lp, wear = [], [], [], [], [], []
        names = []
        for m, P in parts:
            if m not in names:
                names.append(m)
            mi = names.index(m)
            base = len(verts)
            verts += P.v
            paint += P.paint
            lp += P.lp
            wear += P.wear
            for f in P.f:
                faces.append(tuple(base + i for i in f))
                fmat.append(mi)
        me = bpy.data.meshes.new('bp_' + g)
        me.from_pydata(verts, [], faces)
        me.update(calc_edges=True)
        for m in names:
            me.materials.append(mats[m])
        me.polygons.foreach_set('material_index', fmat)
        a = me.attributes.new('paint', 'FLOAT_COLOR', 'POINT')
        a.data.foreach_set('color', np.c_[np.array(paint, dtype=np.float32), np.ones(len(paint), np.float32)].ravel())
        a = me.attributes.new('lp', 'FLOAT_VECTOR', 'POINT')
        a.data.foreach_set('vector', np.array(lp, dtype=np.float32).ravel())
        a = me.attributes.new('wear', 'FLOAT', 'POINT')
        a.data.foreach_set('value', np.array(wear, dtype=np.float32))
        # weld coincident vertices inside each part (keeps the chamfers connected for smooth normals)
        bm = bmesh.new()
        bm.from_mesh(me)
        bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=0.0002)
        bmesh.ops.dissolve_degenerate(bm, edges=bm.edges, dist=0.00005)
        # tiling UVs in metres: box projection in the unit frame ('lp')
        uv = bm.loops.layers.uv.new('tile')
        lpl = bm.verts.layers.float_vector.get('lp')
        for f in bm.faces:
            if len(f.verts) < 3:
                continue
            p = [v[lpl] for v in f.verts]
            # face normal in the unit frame
            nxx = nyy = nzz = 0.0
            for k in range(len(p)):
                a0, b0 = p[k], p[(k + 1) % len(p)]
                nxx += (a0[1] - b0[1]) * (a0[2] + b0[2])
                nyy += (a0[2] - b0[2]) * (a0[0] + b0[0])
                nzz += (a0[0] - b0[0]) * (a0[1] + b0[1])
            ax = max((abs(nxx), 0), (abs(nyy), 1), (abs(nzz), 2))[1]
            for l in f.loops:
                q = l.vert[lpl]
                if ax == 0:
                    l[uv].uv = (q[1], q[2])
                elif ax == 1:
                    l[uv].uv = (q[0], q[2])
                else:
                    l[uv].uv = (q[0], q[1])
        bm.to_mesh(me)
        bm.free()
        me.set_sharp_from_angle(angle=math.radians(40))
        ob = bpy.data.objects.new('bp_' + g, me)
        bpy.context.scene.collection.objects.link(ob)
        mod = ob.modifiers.new('wn', 'WEIGHTED_NORMAL')
        mod.mode = 'FACE_AREA'
        mod.keep_sharp = True
        objs[g] = ob
    return objs


def setup_light(scene):
    sky = json.load(open(os.path.join(OUT_DIR, 'sky_game.json')))
    W, H = sky['w'], sky['h']
    data = np.fromfile(os.path.join(OUT_DIR, 'sky_game.f32'), dtype=np.float32).reshape(H, W, 4)
    # resample the game's equirect (three.js convention, row 0 = zenith) into Blender's (row 0 = nadir)
    BW, BH = 1024, 512
    u = (np.arange(BW) + 0.5) / BW
    v = (np.arange(BH) + 0.5) / BH
    uu, vv = np.meshgrid(u, v)
    lon = -(uu - 0.5) * 2 * np.pi
    lat = (vv - 0.5) * np.pi
    bx, by, bz = np.cos(lat) * np.cos(lon), np.cos(lat) * np.sin(lon), np.sin(lat)
    t, s = bx, -by
    wx, wy, wz = t * UX - s * UZ, bz, t * UZ + s * UX
    gu = np.arctan2(wz, wx) / (2 * np.pi) + 0.5
    gv = np.arcsin(np.clip(wy, -1, 1)) / np.pi + 0.5
    px = np.clip((gu * W).astype(int), 0, W - 1)
    py = np.clip(((1 - gv) * H).astype(int), 0, H - 1)
    img = data[py, px]
    im = bpy.data.images.new('sky_game', BW, BH, alpha=True, float_buffer=True)
    im.pixels.foreach_set(img.astype(np.float32).ravel())
    im.pack()
    world = bpy.data.worlds.new('sky')
    world.use_nodes = True
    nt = world.node_tree
    nt.nodes.clear()
    env = nt.nodes.new('ShaderNodeTexEnvironment')
    env.image = im
    bg = nt.nodes.new('ShaderNodeBackground')
    out = nt.nodes.new('ShaderNodeOutputWorld')
    nt.links.new(env.outputs[0], bg.inputs[0])
    nt.links.new(bg.outputs[0], out.inputs[0])
    bg.inputs[1].default_value = 1.0
    scene.world = world
    # the sun: game SUN_DIR (2026-12-08 12:30 SGT), DAY_SUN 3.6, colour #fffaf2, 0.53 degree disc
    d = world_dir_to_b(sky['sun'])
    L = bpy.data.lights.new('sun', 'SUN')
    L.energy = 3.6
    c = [int('fffaf2'[i:i + 2], 16) / 255 for i in (0, 2, 4)]
    L.color = tuple(x / 12.92 if x <= 0.04045 else ((x + 0.055) / 1.055) ** 2.4 for x in c)
    L.angle = math.radians(0.53)
    sun = bpy.data.objects.new('sun', L)
    scene.collection.objects.link(sun)
    # the light shines along its local -Z: point -Z at -d
    import mathutils
    sun.rotation_euler = mathutils.Vector(d).to_track_quat('Z', 'Y').to_euler()
    print('sun dir (street frame):', d)
    return sun


OUT_DIR = '/opt/bp'


def main():
    global OUT_DIR
    ap = argparse.ArgumentParser()
    ap.add_argument('--out', default='/opt/bp/scene.blend')
    ap.add_argument('--kiosks', default=os.path.join(REPO, 'public', 'models', 'bakedpilot', 'pilot.json'))
    args = ap.parse_args(sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else sys.argv[1:])
    OUT_DIR = os.path.dirname(os.path.abspath(args.out))
    bpy.ops.wm.read_factory_settings(use_empty=True)
    materials.init(REPO)
    kiosks = pilot_kiosks()
    os.makedirs(os.path.dirname(args.kiosks), exist_ok=True)
    json.dump({'note': 'Baked pilot placements, world frame (x west, z north). kiosks: centre and open-front direction; '
                       'colliders: rings behind the walkways and the piers. Written by tools/bakedpilot/blender/build_scene.py.',
               'kiosks': kiosks, 'colliders': pilot_colliders()}, open(args.kiosks, 'w'))
    print('kiosk proxies:', len(kiosks))
    S = build(kiosks)
    objs = make_objects(S)
    scene = bpy.context.scene
    scene.render.engine = 'CYCLES'
    scene.cycles.device = 'CPU'
    setup_light(scene)
    for g, ob in objs.items():
        print(g, len(ob.data.vertices), 'verts', len(ob.data.polygons), 'faces', [m.name for m in ob.data.materials])
    bpy.ops.wm.save_as_mainfile(filepath=args.out, compress=True)
    print('saved', args.out)


if __name__ == '__main__':
    main()

"""Solve each viewpoint's camera (position, height, heading, pitch, roll, focal length) against the game's map.

    python3 tools/framematch/solve.py [ids,...] [--no-render]

Stage 1, geometry: Levenberg-Marquardt on the hand-marked correspondences in viewpoints.json:
  "points": [{"px": [u, v], "w": [x, y, z], "n": "what it is"}]   pixel <-> map point (x west, y up, z north)
  "vps":    [{"px": [u, v], "seg": [[x0, z0], [x1, z1]]}]          vanishing point of a street axis
  "prior":  {"h": [1.6, 0.15], "f35": [26, 4], ...}                 value and sigma per parameter
Map points come from public/data (LTA lamp posts and kerbs, URA unit outlines, chinatown_real footprints).
Pixels are in the full reference photo; the solve works in the crop frame.

Stage 2, render refine (day views with "refine": "sky"): the game is rendered at the camera with its sky
dome keyed magenta, and a coordinate descent moves the camera to maximise the overlap (IoU) of the render's
sky with the photo's sky, the roofline and skyline silhouette, while the stage-1 residual stays in the
objective. This is the "against the game's map" part: the final camera is the one under which the game's
own buildings line up with the photo.

Writes tools/framematch/cameras.json (camera, reprojection RMS in px, sky IoU before/after).
"""
import json
import math
import os
import sys
import numpy as np
from PIL import Image

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import camera as C  # noqa: E402
import fmlib as L  # noqa: E402

KEYS = ['x', 'z', 'h', 'yaw', 'pitch', 'roll', 'vfov']


def crop_offset(vp):
    return (vp['crop'][0], vp['crop'][1]) if vp.get('crop') else (0, 0)


def crop_wh(vp):
    if vp.get('crop'):
        x0, y0, x1, y1 = vp['crop']
        return x1 - x0, y1 - y0
    return tuple(vp['size'])


def residuals(params, vp, W, H):
    cam = dict(zip(KEYS, params))
    ox, oy = crop_offset(vp)
    res = []
    if vp.get('points'):
        P = np.array([p['w'] for p in vp['points']], float)
        uv, depth = C.project(cam, P, W, H)
        obs = np.array([[p['px'][0] - ox, p['px'][1] - oy] for p in vp['points']], float)
        r = (uv - obs).ravel()
        r[np.repeat(depth, 2) <= 0.2] = 2000  # behind the camera
        res.extend(r)
    for v in vp.get('vps', []):
        (x0, z0), (x1, z1) = v['seg']
        d = np.array([x1 - x0, 0, z1 - z0])
        uv = C.project_dir(cam, d, W, H)
        res.extend(uv - np.array([v['px'][0] - ox, v['px'][1] - oy]))
    # priors, scaled to pixels: one sigma costs as much as a 10 px error
    pr = {'roll': [0, 2], **vp.get('prior', {})}  # hand-held photos are close to level unless marked
    if 'f35' in pr:
        f, s = pr.pop('f35')
        v0 = C.vfov_from_35mm(f, W, H)
        dv = abs(C.vfov_from_35mm(f - s, W, H) - v0)
        pr['vfov'] = [v0, dv]
    for k, (m, s) in pr.items():
        res.append(10 * (cam[k] - m) / s)
    return np.array(res, float)


def lm(vp, init, fixed=(), iters=60):
    W, H = crop_wh(vp)
    x = np.array([init[k] for k in KEYS], float)
    free = [i for i, k in enumerate(KEYS) if k not in fixed]
    lam = 1e-2
    r = residuals(x, vp, W, H)
    cost = float(r @ r)
    steps = {'x': 0.05, 'z': 0.05, 'h': 0.02, 'yaw': 0.05, 'pitch': 0.05, 'roll': 0.05, 'vfov': 0.05}
    for _ in range(iters):
        J = np.zeros((len(r), len(free)))
        for j, i in enumerate(free):
            d = steps[KEYS[i]]
            xp = x.copy()
            xp[i] += d
            J[:, j] = (residuals(xp, vp, W, H) - r) / d
        A = J.T @ J
        g = J.T @ r
        improved = False
        for _t in range(12):
            dx = -np.linalg.solve(A + lam * np.diag(np.diag(A) + 1e-6), g)
            xn = x.copy()
            xn[free] += dx
            xn[KEYS.index('vfov')] = min(110, max(8, xn[KEYS.index('vfov')]))
            rn = residuals(xn, vp, W, H)
            cn = float(rn @ rn)
            if cn < cost:
                x, r, cost = xn, rn, cn
                lam = max(1e-6, lam / 3)
                improved = True
                break
            lam *= 4
        if not improved or np.abs(dx).max() < 1e-4:
            break
    return dict(zip(KEYS, map(float, x)))


def reproj_rms(vp, cam):
    W, H = crop_wh(vp)
    ox, oy = crop_offset(vp)
    errs = []
    if vp.get('points'):
        uv, _ = C.project(cam, np.array([p['w'] for p in vp['points']], float), W, H)
        obs = np.array([[p['px'][0] - ox, p['px'][1] - oy] for p in vp['points']], float)
        errs.extend(np.linalg.norm(uv - obs, axis=1))
    for v in vp.get('vps', []):
        (x0, z0), (x1, z1) = v['seg']
        uv = C.project_dir(cam, np.array([x1 - x0, 0, z1 - z0]), W, H)
        errs.append(float(np.linalg.norm(uv - np.array([v['px'][0] - ox, v['px'][1] - oy]))))
    return float(np.sqrt(np.mean(np.square(errs)))) if errs else None


# ---------------------------------------------------------------- render refine

SMALL_W = 256


def sky_refine(vp, cam, drv, evals=30):
    """Search the camera positions the hand constraints leave open, scoring each by sky overlap.

    With a street-axis vanishing point marked, heading and pitch follow from the focal length alone, so the
    search runs over position along the street (coarse 5 m, then 2.5 and 1.25 m), lateral offset and focal
    length, re-solving the orientation (LM, VP constraint) for every candidate. Without a vanishing point
    the heading takes the lateral slot."""
    W, H = L.frame_size(vp, SMALL_W)
    ref = L.ref_image(vp).resize((W, H), Image.BILINEAR)
    photo_sky = L.sky_mask_photo(ref, night=False)
    os.makedirs(L.WORK, exist_ok=True)
    tmp = os.path.join(L.WORK, f"solve_{vp['id']}.png")
    has_vp = bool(vp.get('vps'))
    if has_vp:
        (x0, z0), (x1, z1) = vp['vps'][0]['seg']
        n = math.hypot(x1 - x0, z1 - z0)
        ax = np.array([(x1 - x0) / n, (z1 - z0) / n])
    else:
        a = (cam['yaw']) * math.pi / 180  # bearing -> (x west, z north) direction
        ax = np.array([-math.sin(a), math.cos(a)])
    lat = np.array([-ax[1], ax[0]])
    base = np.array([cam['x'], cam['z']])
    cache = {}

    def make(s_, t_, dv):
        c = dict(cam)
        c['x'], c['z'] = map(float, base + ax * s_ + lat * (t_ if has_vp else 0))
        c['vfov'] = cam['vfov'] + dv
        if has_vp:
            v2 = dict(vp)
            v2['prior'] = {k: v for k, v in vp.get('prior', {}).items() if k in ('h',)}
            c = lm(v2, c, fixed=('x', 'z', 'h', 'vfov'), iters=30)
        else:
            c['yaw'] = cam['yaw'] + t_
        return c

    def score(s_, t_, dv):
        key = (round(s_, 2), round(t_, 2), round(dv, 2))
        if key not in cache:
            c = make(s_, t_, dv)
            drv.cmd(cmd='shot', out=tmp, w=W, h=H, cam=c, light='day', sky='key', frames=3, photocam=0)
            cache[key] = (L.iou(photo_sky, L.sky_mask_key(Image.open(tmp).convert('RGB'))), c)
        return cache[key][0]

    i0 = score(0, 0, 0)
    best = (0.0, 0.0, 0.0)
    fb = i0
    # a focal length known from the photo's EXIF stays put ("fix": ["vfov"])
    fixf = 'vfov' in vp.get('fix', [])
    # 1: along the street, coarse
    for s_ in (-40, -30, -20, -15, -10, -5, 5, 10, 15, 20):
        f = score(s_, 0, 0)
        if f > fb:
            fb, best = f, (s_, 0.0, 0.0)
    steps = [(2.5, 1.5 if has_vp else 2.0, 4.0), (1.25, 0.75 if has_vp else 1.0, 2.0), (0.6, 0.4, 1.0)]
    for st in steps:
        improved = True
        while improved and len(cache) < evals:
            improved = False
            for i in range(2 if fixf else 3):
                for sg in (1, -1):
                    c = list(best)
                    c[i] += sg * st[i]
                    if abs(c[2]) > 14:
                        continue
                    f = score(*c)
                    if f > fb + 1e-4:
                        fb, best, improved = f, tuple(c), True
                        break
                if improved or len(cache) >= evals:
                    break
    i1, cbest = cache[(round(best[0], 2), round(best[1], 2), round(best[2], 2))]
    drv.cmd(cmd='shot', out=tmp, w=W, h=H, cam=cbest, light='day', sky='key', frames=3, photocam=0)
    Image.fromarray(np.concatenate([photo_sky, L.sky_mask_key(Image.open(tmp).convert('RGB'))], 1).astype(np.uint8) * 255).save(
        os.path.join(L.WORK, f"solve_{vp['id']}_masks.png"))
    return cbest, i0, i1


def main():
    args = [a for a in sys.argv[1:] if not a.startswith('--')]
    only = set(args[0].split(',')) if args else None
    render = '--no-render' not in sys.argv
    vps = [v for v in L.load_viewpoints() if not only or v['id'] in only]
    cams = L.load_cameras()
    drivers = {}
    try:
        for vp in vps:
            W, H = crop_wh(vp)
            init = dict(vp['init'])
            if 'f35' in init:
                init['vfov'] = C.vfov_from_35mm(init.pop('f35'), W, H)
            init.setdefault('roll', 0)
            cam = lm(vp, init, fixed=vp.get('fix', [])) if (vp.get('points') or vp.get('vps')) else init
            rms = reproj_rms(vp, cam)
            rec = {'stage1': {k: round(cam[k], 3) for k in KEYS}, 'rms_px': rms and round(rms, 1)}
            if render and vp.get('refine') == 'sky':
                q = 'gfx=low&season=baseline&fair=0'  # the silhouette depends on neither tier nor weather; low is fastest
                if q not in drivers:
                    for d in drivers.values():
                        d.close()
                    drivers = {q: L.Driver(q)}
                cam2, i0, i1 = sky_refine(vp, cam, drivers[q])
                rec.update(sky_iou_before=round(i0, 3), sky_iou_after=round(i1, 3), rms_px_after=reproj_rms(vp, cam2))
                if rec['rms_px_after'] is not None:
                    rec['rms_px_after'] = round(rec['rms_px_after'], 1)
                cam = cam2
            rec['cam'] = {k: round(cam[k], 3) for k in KEYS}
            rec['f35'] = round(C.f35_from_vfov(cam['vfov'], W, H), 1)
            cams[vp['id']] = rec
            print(vp['id'], json.dumps(rec), flush=True)
            L.save_cameras(cams)
    finally:
        for d in drivers.values():
            d.close()


if __name__ == '__main__':
    main()

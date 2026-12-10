"""Shared pieces of the frame-match harness: paths, reference loading, the render-driver client, masks."""
import json
import os
import subprocess
import sys
import numpy as np
from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__))
REPO = os.path.abspath(os.path.join(HERE, '..', '..'))
VIEWPOINTS = os.path.join(HERE, 'viewpoints.json')
CAMERAS = os.path.join(HERE, 'cameras.json')
SHEETS = os.path.join(REPO, 'docs', 'framematch', 'sheets')
OUT = os.path.abspath(os.environ.get('ZB_OUT', os.path.join(REPO, 'out')))
WORK = os.path.join(OUT, 'framematch')


def refs_dir():
    """The look-only reference photos: $ZB_REFS, else extracted from origin/refs-lookonly into out/ (git-ignored).
    They are never copied anywhere inside the repository's tracked tree."""
    given = os.environ.get('ZB_REFS')
    if given:
        return given
    d = os.path.join(OUT, 'refs-lookonly')
    marker = os.path.join(d, '.extracted')
    if not os.path.exists(marker):
        os.makedirs(d, exist_ok=True)
        subprocess.run(f"git -C '{REPO}' fetch -q origin refs-lookonly", shell=True)
        p = subprocess.run(f"git -C '{REPO}' archive origin/refs-lookonly set7 | tar -x -C '{d}'", shell=True)
        if p.returncode != 0:
            sys.exit('cannot read origin/refs-lookonly: set ZB_REFS to a folder holding set7/street/')
        open(marker, 'w').write('from origin/refs-lookonly\n')
    return d


def load_viewpoints():
    return json.load(open(VIEWPOINTS))


def load_cameras():
    return json.load(open(CAMERAS)) if os.path.exists(CAMERAS) else {}


def save_cameras(c):
    with open(CAMERAS, 'w') as f:
        json.dump(c, f, indent=1, sort_keys=True)
        f.write('\n')


def ref_image(vp):
    """The reference photo cropped to the viewpoint's crop box, as RGB."""
    im = Image.open(os.path.join(refs_dir(), vp['photo'])).convert('RGB')
    if vp.get('crop'):
        im = im.crop(tuple(vp['crop']))
    return im


def frame_size(vp, width=1280):
    """Render size for a viewpoint: the crop's aspect at the given width (height capped at 1000)."""
    w, h = vp['size']
    if vp.get('crop'):
        x0, y0, x1, y1 = vp['crop']
        w, h = x1 - x0, y1 - y0
    H = round(width * h / w)
    if H > 1000:
        width = round(width * 1000 / H)
        H = 1000
    return width, H


class Driver:
    """Client for driver.mjs: one browser page per page query (tier, season, weather)."""

    def __init__(self, query):
        env = dict(os.environ)
        env.setdefault('ZB_SOFTWARE_GL', '1')
        self.p = subprocess.Popen(
            ['node', os.path.join(HERE, 'driver.mjs'), query],
            stdin=subprocess.PIPE, stdout=subprocess.PIPE, stderr=sys.stderr, text=True, env=env, cwd=REPO,
        )
        self.ready = self._read()
        if not self.ready.get('ready'):
            raise RuntimeError(f'driver did not start: {self.ready}')

    def _read(self):
        line = self.p.stdout.readline()
        if not line:
            raise RuntimeError('driver exited')
        return json.loads(line)

    def cmd(self, **c):
        self.p.stdin.write(json.dumps(c) + '\n')
        self.p.stdin.flush()
        r = self._read()
        if not r.get('ok', False):
            raise RuntimeError(f'driver: {r}')
        return r

    def close(self):
        try:
            self.p.stdin.write('{"cmd":"quit"}\n')
            self.p.stdin.flush()
            self.p.wait(timeout=60)
        except Exception:
            self.p.kill()


def page_query(vp, tier='medium'):
    q = [f'gfx={tier}', f"season={vp.get('season', 'baseline')}", 'fair=0']
    if vp.get('weather'):
        q.append(f"weather={vp['weather']}")
    if vp.get('wet'):
        q.append('wet')
    if vp.get('clock'):
        # the photo's hour and day of the week: the crowd's density and mix follow them (crowd/crowdPlan.ts)
        q.append(f"clock={vp['clock']}&day={vp.get('day', 'weekday')}")
    return '&'.join(q)


# ---------------------------------------------------------------- masks

def _grow(seed, allowed, iters=600):
    m = seed & allowed
    for _ in range(iters):
        n = m.copy()
        n[1:] |= m[:-1]
        n[:-1] |= m[1:]
        n[:, 1:] |= m[:, :-1]
        n[:, :-1] |= m[:, 1:]
        n &= allowed
        if (n == m).all():
            break
        m = n
    return m


def sky_mask_photo(im, night=False):
    """Sky in a photo: bright, unsaturated or bluish pixels connected to the top edge."""
    a = np.asarray(im, dtype=np.float32) / 255
    r, g, b = a[..., 0], a[..., 1], a[..., 2]
    mx, mn = a.max(-1), a.min(-1)
    sat = (mx - mn) / np.maximum(mx, 1e-3)
    lum = 0.2126 * r + 0.7152 * g + 0.0722 * b
    if night:
        # dusk sky: blue-grey and smooth; a night sky is too dark to separate from roofs (mask unreliable)
        allowed = (b > r) & (lum > 0.12) & (sat < 0.6)
    else:
        # cloud: bright and grey; blue sky: blue over red. Both are smooth: a facade in sun is as bright and
        # as grey as cloud, but its windows, shutters and mouldings give it texture at every scale.
        gy, gx = np.gradient(lum)
        tex = np.hypot(gx, gy)
        k = np.ones(5) / 5
        tex = np.apply_along_axis(lambda v: np.convolve(v, k, 'same'), 0, np.apply_along_axis(lambda v: np.convolve(v, k, 'same'), 1, tex))
        allowed = (((lum > 0.62) & (sat < 0.16)) | ((b > r + 0.05) & (b > g - 0.02) & (lum > 0.3))) & (tex < 0.022)
    seed = np.zeros_like(allowed)
    seed[0] = True
    return _grow(seed, allowed)


def sky_mask_key(im):
    """Sky in a render whose sky dome was drawn magenta (driver 'sky':'key')."""
    a = np.asarray(im, dtype=np.float32) / 255
    return (a[..., 0] > 0.6) & (a[..., 2] > 0.6) & (a[..., 1] < 0.35)


def iou(a, b):
    u = (a | b).sum()
    return float((a & b).sum() / u) if u else 1.0

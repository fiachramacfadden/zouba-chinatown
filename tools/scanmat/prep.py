"""Scanned-material library, step 1 of 2: fetch and normalise the CC0 sources, write per-tier raw maps.

usage: python3 -I tools/scanmat/prep.py [--offline] [--only name,name]
  then: node tools/scanmat/encode.mjs        (step 2: raw maps -> KTX2 in public/textures/scan/<tier>/)

For each material in tools/scanmat/materials.json:
  1. try the 2K original from its CC0 site (Poly Haven API / ambientCG zip) into .cache/scanmat/src/<name>/;
  2. otherwise fall back to the CC0 1K files already in public/textures/pbr (same assets, logged in CREDITS.md);
  3. normalise to albedo (sRGB), OpenGL normal, roughness, AO, height at the source size;
  4. write each tier (2048 / 1024 / 512) that is not larger than the source as raw RGBA:
     <name>_c = albedo (sRGB), <name>_n = normal (GL, xyz), <name>_m = AO, roughness, height.
Nothing is upscaled: a tier larger than the source is skipped and the loader falls back to the next one down.
Originals and raw maps stay in .cache (gitignored); only the KTX2 files are committed.
"""
import io, json, os, sys, urllib.request, zipfile
import numpy as np
from PIL import Image
from scipy import ndimage

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
CFG = json.load(open(os.path.join(ROOT, 'tools/scanmat/materials.json')))
PBR = os.path.join(ROOT, 'public/textures/pbr')
CACHE = os.path.join(ROOT, '.cache/scanmat')
OFFLINE = '--offline' in sys.argv
ONLY = None
if '--only' in sys.argv:
    ONLY = set(sys.argv[sys.argv.index('--only') + 1].split(','))


def load(path, mode):
    return np.asarray(Image.open(path).convert(mode)).astype(np.float32) / 255.0


def get(url):
    req = urllib.request.Request(url, headers={'User-Agent': 'zouba-scanmat/1.0'})
    with urllib.request.urlopen(req, timeout=60) as r:
        return r.read()


def fetch_remote(name, m):
    """2K originals into .cache/scanmat/src/<name>/; returns dict of map -> path, or None."""
    d = os.path.join(CACHE, 'src', name)
    os.makedirs(d, exist_ok=True)
    try:
        if m['site'] == 'polyhaven':
            files = json.loads(get(f"https://api.polyhaven.com/files/{m['id']}"))
            want = {'albedo': 'Diffuse', 'normal': 'nor_gl', 'rough': 'Rough', 'ao': 'AO', 'height': 'Displacement'}
            out = {}
            for k, key in want.items():
                if key in files and '2k' in files[key]:
                    url = files[key]['2k']['jpg']['url'] if 'jpg' in files[key]['2k'] else files[key]['2k']['png']['url']
                    p = os.path.join(d, k + os.path.splitext(url)[1])
                    open(p, 'wb').write(get(url))
                    out[k] = p
            return out if 'albedo' in out and 'normal' in out else None
        if m['site'] == 'ambientcg':
            z = zipfile.ZipFile(io.BytesIO(get(f"https://ambientcg.com/get?file={m['id']}_2K-JPG.zip")))
            want = {'albedo': '_Color.', 'normal': '_NormalGL.', 'rough': '_Roughness.', 'ao': '_AmbientOcclusion.', 'height': '_Displacement.'}
            out = {}
            for n in z.namelist():
                for k, tag in want.items():
                    if tag in n and k not in out:
                        p = os.path.join(d, k + os.path.splitext(n)[1])
                        open(p, 'wb').write(z.read(n))
                        out[k] = p
            return out if 'albedo' in out and 'normal' in out else None
    except Exception as e:  # blocked host, offline, changed API: fall back to the repo copy
        print(f'  {name}: remote fetch failed ({type(e).__name__}: {str(e)[:80]}); using the 1K repo copy')
    return None


def from_files(files):
    a = load(files['albedo'], 'RGB')
    h, w = a.shape[:2]
    rs = lambda x: x if x.shape[:2] == (h, w) else np.asarray(Image.fromarray((np.clip(x, 0, 1) * 255).astype(np.uint8)).resize((w, h), Image.LANCZOS)).astype(np.float32) / 255.0
    n = rs(load(files['normal'], 'RGB'))
    r = rs(load(files['rough'], 'L')) if 'rough' in files else np.full((h, w), 0.6, np.float32)
    ao = rs(load(files['ao'], 'L')) if 'ao' in files else None
    ht = rs(load(files['height'], 'L')) if 'height' in files else None
    return a, n, r, ao, ht


def from_repo(name, m):
    s = m['repo']
    if 'atlas' in s:  # pave_atlas: 2048 x 1024, grey left / terracotta right; NR = normal XY + roughness in B
        c = load(os.path.join(PBR, 'pave_atlas_diff.jpg'), 'RGB')
        nr = load(os.path.join(PBR, 'pave_atlas_nr.jpg'), 'RGB')
        half = c.shape[1] // 2
        sl = slice(0, half) if s['atlas'] == 'left' else slice(half, 2 * half)
        a, q = c[:, sl], nr[:, sl]
        xy = q[..., :2] * 2 - 1
        z = np.sqrt(np.clip(1 - (xy ** 2).sum(-1), 0, 1))
        n = np.dstack([xy * 0.5 + 0.5, z * 0.5 + 0.5])
        return a, n, q[..., 2], None, None  # AO is already baked into this colour
    if 'packed' in s:  # asphalt_fine: R = albedo luminance (mean 0.5), G = roughness, B = height
        p = load(os.path.join(PBR, s['packed']), 'RGB')
        a = np.dstack([p[..., 0]] * 3)
        n = load(os.path.join(PBR, s['normal']), 'RGB')
        return a, n, p[..., 1], None, p[..., 2]
    return from_files({k: os.path.join(PBR, v) for k, v in s.items()})


def srgb_to_lin(x):
    return np.where(x <= 0.04045, x / 12.92, ((x + 0.055) / 1.055) ** 2.4)


def lin_to_srgb(x):
    x = np.clip(x, 0, 1)
    return np.where(x <= 0.0031308, x * 12.92, 1.055 * x ** (1 / 2.4) - 0.055)


def normalise(name, a, n, r, ao, ht):
    h, w = a.shape[:2]
    # flatten half of the very low frequencies (blotches wider than a sixteenth of the tile) so one repeat does
    # not print as a pattern; the shader brings back variation at a scale that does not repeat (macro noise)
    if name not in ('pave_grey', 'pave_clay', 'roof'):
        lin = srgb_to_lin(a)
        lum = lin @ np.array([0.2126, 0.7152, 0.0722], np.float32)
        low = ndimage.gaussian_filter(lum, w / 16, mode='wrap')
        lin = lin * (np.sqrt(low.mean() / np.maximum(low, 1e-4)))[..., None]
        a = lin_to_srgb(lin)
    # cavity AO from height where the set has none (only the fine, not the slope)
    if ao is None and ht is not None:
        cav = ht - ndimage.gaussian_filter(ht, max(2, w / 256), mode='wrap')
        ao = np.clip(1 + cav * 2.5, 0.55, 1)
    if ao is None:
        ao = np.ones((h, w), np.float32)
    if ht is None:
        ht = np.full((h, w), 0.5, np.float32)
    m = np.dstack([ao, r, ht])
    return a, n, m


def write_raw(path, img):
    img = np.clip(img, 0, 1)
    h, w = img.shape[:2]
    rgba = np.dstack([img, np.ones((h, w), np.float32)]) if img.shape[2] == 3 else img
    with open(path, 'wb') as f:
        f.write(np.array([w, h], '<u4').tobytes())
        f.write((rgba * 255 + 0.5).astype(np.uint8).tobytes())


def resize(img, size, srgb):
    if img.shape[1] == size:
        return img
    x = srgb_to_lin(img) if srgb else img
    out = np.dstack([np.asarray(Image.fromarray(x[..., c].astype(np.float32), 'F').resize((size, size * img.shape[0] // img.shape[1]), Image.LANCZOS)) for c in range(img.shape[2])])
    return lin_to_srgb(out) if srgb else np.clip(out, 0, 1)


def main():
    meta = {}
    for name, m in CFG['materials'].items():
        if ONLY and name not in ONLY:
            continue
        if m['repo'].get('rawatlas'):  # repacked atlas: colour and NR as they are, per-set width = tier
            c = load(os.path.join(PBR, 'pave_atlas_diff.jpg'), 'RGB')
            nr = load(os.path.join(PBR, 'pave_atlas_nr.jpg'), 'RGB')
            tiers = {}
            for tier, size in CFG['tiers'].items():
                if size * 2 > c.shape[1]:
                    continue
                d = os.path.join(CACHE, 'raw', str(size))
                os.makedirs(d, exist_ok=True)
                write_raw(os.path.join(d, f'{name}_c.rgba'), resize(c, size * 2, True))
                write_raw(os.path.join(d, f'{name}_n.rgba'), resize(nr, size * 2, False))
                tiers[tier] = size
            meta[name] = {'source': 'repo-1k', 'sourcePx': [c.shape[1], c.shape[0]], 'tiers': tiers, 'maps': 'cn',
                          'meanAlbedoLinear': [round(float(x), 4) for x in srgb_to_lin(c).reshape(-1, 3).mean(0)],
                          'meanRough': round(float(nr[..., 2].mean()), 3), 'tile': m['tile'], 'texelsPerMetre': round(c.shape[1] / 2 / m['tile'], 1)}
            print(f'{name}: atlas, tiers {tiers}')
            continue
        files = None if OFFLINE else fetch_remote(name, m)
        src = 'remote-2k' if files else 'repo-1k'
        a, n, r, ao, ht = from_files(files) if files else from_repo(name, m)
        a, n, mm = normalise(name, a, n, r, ao, ht)
        if name in ('plaster', 'timber', 'clay_tile') and n.shape[0] != a.shape[0]:
            pass
        sw = a.shape[1]
        lin_mean = srgb_to_lin(a).reshape(-1, 3).mean(0)
        tiers = {}
        for tier, size in CFG['tiers'].items():
            if size > sw:
                continue
            d = os.path.join(CACHE, 'raw', str(size))
            os.makedirs(d, exist_ok=True)
            write_raw(os.path.join(d, f'{name}_c.rgba'), resize(a, size, True))
            nn = resize(n, size, False)
            v = nn * 2 - 1
            v /= np.maximum(np.linalg.norm(v, axis=-1, keepdims=True), 1e-4)
            write_raw(os.path.join(d, f'{name}_n.rgba'), v * 0.5 + 0.5)
            write_raw(os.path.join(d, f'{name}_m.rgba'), resize(mm, size, False))
            tiers[tier] = size
        meta[name] = {'maps': 'cnm', 'source': src, 'sourcePx': [int(a.shape[1]), int(a.shape[0])], 'tiers': tiers,
                      'meanAlbedoLinear': [round(float(x), 4) for x in lin_mean],
                      'meanRough': round(float(mm[..., 1].mean()), 3), 'tile': m['tile'],
                      'texelsPerMetre': round(sw / m['tile'], 1)}
        print(f'{name}: {src} {a.shape[1]}x{a.shape[0]}, tiers {tiers}, {sw / m["tile"]:.0f} px/m')
    os.makedirs(os.path.join(CACHE, 'raw'), exist_ok=True)
    mp = os.path.join(CACHE, 'raw', 'meta.json')
    if ONLY and os.path.exists(mp):  # partial run: keep the other materials' entries
        old = json.load(open(mp))
        old.update(meta)
        meta = old
    meta = {k: meta[k] for k in CFG['materials'] if k in meta}
    json.dump(meta, open(os.path.join(CACHE, 'raw', 'meta.json'), 'w'), indent=1)


if __name__ == '__main__':
    main()

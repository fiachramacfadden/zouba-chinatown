#!/usr/bin/env python3
"""Second half of gate:cjk (tools/gates/cjk.mjs records the draws). Fails if any CJK draw:
  - is not set in a bundled face (signs/cjk.ts) or the face lacks one of its characters, or
  - does not read as the text it should: tesseract chi_sim (if installed; TESSDATA_PREFIX may point at a folder
    holding chi_sim.traineddata) must return exactly the Han characters drawn, else the ink in the canvas must match
    a clean render of the same text in the same font: SSIM >= 0.9 at the canvas size and at about 24 px a glyph (the
    size a sign is seen at), or, for lettering laid over an outline or on a low-contrast board, a stroke F-score >= 0.9
    (each ink pixel within a pixel or two of the clean glyph's ink and the other way round). A misreading that
    tesseract also makes on the clean render at the same size is tesseract's limit, not the texture's.
  Draws under 10 px a glyph are far copies (an atlas for distance, a sign seen across the town): they cannot be read
  in the texture by construction and are listed as warnings, still held to the bundled-face rule. A faint layer
  (alpha < 0.5: a drop shadow) is not the lettering itself and is not read.
  python3 tools/gates/cjk_check.py <dir>    (writes <dir>/report.json; exit code = number of failures, capped at 99)
"""
import json, os, re, shutil, subprocess, sys
import numpy as np
from PIL import Image

D = sys.argv[1] if len(sys.argv) > 1 else 'out/gates/cjk'
HAN = re.compile(r'[㐀-鿿]')
man = json.load(open(os.path.join(D, 'draws.json'), encoding='utf8'))
draws = man['draws']


def have_chi():
    if not shutil.which('tesseract'):
        return False
    try:
        out = subprocess.run(['tesseract', '--list-langs'], capture_output=True, text=True, timeout=20).stdout
    except Exception:
        return False
    return 'chi_sim' in out


CHI = have_chi()


def ocr(img, vertical):
    tmp = os.path.join(D, '_ocr.png')
    img.save(tmp)
    psm = '5' if vertical else '7'
    lang = 'chi_sim_vert' if vertical and 'chi_sim_vert' in subprocess.run(['tesseract', '--list-langs'], capture_output=True, text=True).stdout else 'chi_sim'
    r = subprocess.run(['tesseract', tmp, '-', '-l', lang, '--psm', psm], capture_output=True, text=True, timeout=60)
    return ''.join(HAN.findall(r.stdout))


def rgb(s):
    if not s:
        return None
    s = s.strip()
    m = re.match(r'#([0-9a-f]{6})$', s, re.I)
    if m:
        v = int(m.group(1), 16)
        return np.array([(v >> 16) & 255, (v >> 8) & 255, v & 255], float)
    m = re.match(r'#([0-9a-f]{3})$', s, re.I)
    if m:
        return np.array([int(c * 2, 16) for c in m.group(1)], float)
    m = re.match(r'rgba?\(([^)]*)\)', s)
    if m:
        return np.array([float(v) for v in m.group(1).split(',')[:3]], float)
    return None


def ink_mask(im, ink):
    """1 where the pixel is the text's ink (by colour when known, else the minority side of an Otsu split)"""
    a = np.asarray(im.convert('RGBA'), float)
    al = a[..., 3:4] / 255
    # over white, as the clean render; light ink on a transparent canvas (a decal, a glow map) goes over black instead
    under = 0 if ink is not None and ink.mean() > 160 else 255
    c = a[..., :3] * al + under * (1 - al)
    if ink is not None:
        d = np.sqrt(((c - ink) ** 2).sum(-1))
        bg = np.median(c.reshape(-1, 3), 0)
        sep = max(30.0, np.sqrt(((bg - ink) ** 2).sum()) * 0.5)
        return (d < sep).astype(float)
    g = c.mean(-1)
    hist = np.histogram(g, 64, (0, 256))[0]
    best, th = -1, 128
    for t in range(1, 64):
        w0, w1 = hist[:t].sum(), hist[t:].sum()
        if not w0 or not w1:
            continue
        m0 = (hist[:t] * np.arange(t)).sum() / w0
        m1 = (hist[t:] * np.arange(t, 64)).sum() / w1
        v = w0 * w1 * (m0 - m1) ** 2
        if v > best:
            best, th = v, t * 4
    m = g < th
    return (m if m.mean() < 0.5 else ~m).astype(float)


def ssim(a, b):
    from numpy.lib.stride_tricks import sliding_window_view as sw
    k = 7
    if min(a.shape) < k:
        return float(1 - np.abs(a - b).mean())
    A, B = sw(a, (k, k)), sw(b, (k, k))
    ma, mb = A.mean((-1, -2)), B.mean((-1, -2))
    va, vb = A.var((-1, -2)), B.var((-1, -2))
    cov = (A * B).mean((-1, -2)) - ma * mb
    C1, C2 = 0.01 ** 2, 0.03 ** 2
    s = ((2 * ma * mb + C1) * (2 * cov + C2)) / ((ma ** 2 + mb ** 2 + C1) * (va + vb + C2))
    return float(s.mean())


def grow(m, r):
    out = m.copy()
    for dy in range(-r, r + 1):
        for dx in range(-r, r + 1):
            if dx * dx + dy * dy > r * r:
                continue
            out = np.maximum(out, np.roll(np.roll(m, dy, 0), dx, 1))
    return out


def stroke_f(a, b, r):
    """boundary F-score of two ink masks: the share of each one's ink lying within r px of the other's"""
    a, b = a > 0.5, b > 0.5
    if not a.any() or not b.any():
        return 0.0
    p = (a & (grow(b.astype(float), r) > 0.5)).sum() / a.sum()
    q = (b & (grow(a.astype(float), r) > 0.5)).sum() / b.sum()
    return float(2 * p * q / max(p + q, 1e-9))


def alpha(s):
    m = re.match(r'rgba\([^)]*,\s*([\d.]+)\)', s or '')
    return float(m.group(1)) if m else 1.0


def at_size(m, glyph_px, px):
    """resample a mask so one glyph is about glyph_px high"""
    k = glyph_px / max(px, 1)
    if k >= 1:
        return m
    im = Image.fromarray((m * 255).astype(np.uint8))
    w, h = max(4, round(im.width * k)), max(4, round(im.height * k))
    return np.asarray(im.resize((w, h), Image.BOX), float) / 255


fails, warns, rep = [], [], []
for d in draws:
    r = {'text': d['text'], 'font': d['font'], 'px': round(d['px'], 1)}
    why = []
    if not d.get('bundled'):
        why.append('system face: ' + d['family'])
    if d.get('missing'):
        why.append('face lacks ' + d['missing'])
    if d.get('crop') and alpha(d.get('ink')) < 0.5:
        r['layer'] = 'faint (shadow)'
    elif d.get('crop') and d['px'] >= 10:
        crop = Image.open(os.path.join(D, d['crop']))
        clean = Image.open(os.path.join(D, d['clean']))
        vertical = len(d['text']) == 1 or crop.height > crop.width * 1.6
        ok = False
        want = ''.join(HAN.findall(d['text']))
        if CHI:
            k = max(1.0, 48 / max(d['px'], 1))
            big = crop.convert('RGB').resize((round(crop.width * k), round(crop.height * k)), Image.LANCZOS)
            got = ocr(big, vertical and len(want) > 1)
            r['ocr'] = got
            ok = got == want
            if not ok:
                kc = Image.open(os.path.join(D, d['clean'])).convert('RGB')
                kc = kc.resize((round(kc.width * k), round(kc.height * k)), Image.LANCZOS)
                r['ocr_clean'] = ocr(kc, vertical and len(want) > 1)
                ok = got == r['ocr_clean'] and got != ''
        if not ok:
            m1, m2 = ink_mask(crop, rgb(d.get('ink'))), ink_mask(clean, np.array([0, 0, 0.0]))
            s1 = ssim(m1, m2)
            s2 = ssim(at_size(m1, 24, d['px']), at_size(m2, 24, d['px']))
            r['ssim'] = [round(s1, 3), round(s2, 3)]
            f = stroke_f(m1, m2, 1 if d['px'] < 30 else 2)
            r['strokeF'] = round(f, 3)
            ok = min(s1, s2) >= 0.9 or f >= 0.9
            if not ok:
                why.append(f'reads wrong (ocr {r.get("ocr", "-")!r}, ssim {s1:.2f}/{s2:.2f}, strokes {f:.2f})')
    elif d.get('crop'):
        r['warn'] = f'far copy: {d["px"]:.1f} px a glyph'
        warns.append(r)
    r['fail'] = why
    rep.append(r)
    if why:
        fails.append(r)
json.dump({'ocr': CHI, 'draws': len(draws), 'failed': len(fails), 'far_copies': len(warns), 'items': rep}, open(os.path.join(D, 'report.json'), 'w', encoding='utf8'), ensure_ascii=False, indent=1)
print(f'gate:cjk {len(draws)} draws, {len(fails)} failed, {len(warns)} far copies under 10 px (ocr {"chi_sim" if CHI else "off, SSIM only"})')
for f in fails[:60]:
    print('  FAIL', repr(f['text'][:24]), f['font'][:60], '|', '; '.join(f['fail']))
sys.exit(min(99, len(fails)))

"""Measure the same kind of surface in the reference photographs and in the renders, and write the numbers
into the beside-photo sheet (tools/hero_ground/sheets.json, ground_beside_photo: swatches and numbers).

usage: ZB_REFS=/tmp/refs python3 tools/hero_ground/measure.py

Only numbers leave the photographs (mean sRGB, luminance percentiles, unit-to-unit contrast); no pixels.
"""
import json, os
import numpy as np
from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__))
REPO = os.path.abspath(os.path.join(HERE, '..', '..'))
REFS = os.environ.get('ZB_REFS', '/tmp/refs')
OUT = os.path.join(REPO, 'out', 'hero')

# (label, file, box) - boxes chosen on sunlit, unobstructed ground of each kind
PAIRS = [
    ('Pagoda St paving in sun',
     ('photo', 'lamp_post/lamp_post_1.jpg', (600, 1150, 900, 1300), 'Commons "Pagoda Street, Singapore, 2025 (01)", 2025-02-24 11:23'),
     ('game', 'game_g_pag_walk.png', (420, 560, 860, 700), 'game, hero ground on, 12:30'),
     ('bench', 'pag_walk-day-w0.png', (450, 500, 800, 650), 'bench, 12:30')),
    ('South Bridge Rd asphalt',
     ('photo', 'set4/shop_signs/shop_signs_30.jpg', (300, 1000, 900, 1150), 'Commons "South Bridge Road, Singapore, 2014 (05)"'),
     ('game', 'game_g_sbr_road.png', (420, 640, 900, 780), 'game, hero ground on, 12:30'),
     ('bench', 'sbr_road-day-w0.png', (400, 650, 800, 780), 'bench, 12:30')),
    ('Weathered clay pavers in sun',
     ('photo', 'lamp_post/lamp_post_3.jpg', (300, 1350, 700, 1430), 'Commons "Pagoda Street, Singapore, 2025 (03)" (Trengganu St corner)'),
     ('bench', 'sbr_tactile-day-w0.png', (500, 550, 1000, 780), 'bench, sunlit footway by the Pagoda St mouth')),
]


def stats(path, box):
    a = np.asarray(Image.open(path).convert('RGB').crop(box)).reshape(-1, 3).astype(float)
    lum = 0.2126 * a[:, 0] + 0.7152 * a[:, 1] + 0.0722 * a[:, 2]
    p10, p50, p90 = np.percentile(lum, [10, 50, 90])
    return [int(round(x)) for x in a.mean(0)], int(round(p50)), int(round(p90 - p10))


def main():
    sheets = json.load(open(os.path.join(HERE, 'sheets.json')))
    sw, nums = [], []
    for label, *items in PAIRS:
        parts = []
        for kind, f, box, desc in items:
            p = os.path.join(REFS if kind == 'photo' else OUT, f)
            if not os.path.exists(p):
                continue
            rgb, med, spread = stats(p, box)
            sw.append({'label': f'{label}: {kind}', 'rgb': rgb})
            parts.append(f'{kind} ({desc}) sRGB {rgb[0]} {rgb[1]} {rgb[2]}, median luminance {med}, p90-p10 spread {spread}')
        nums.append(label + ': ' + '; '.join(parts))
    s = sheets['ground_beside_photo']
    s['swatches'] = sw
    s['numbers'] = nums + [n for n in s.get('numbers', []) if not any(n.startswith(p[0]) for p in PAIRS)]
    json.dump(sheets, open(os.path.join(HERE, 'sheets.json'), 'w'), indent=1, ensure_ascii=False)
    print('\n'.join(nums))


main()

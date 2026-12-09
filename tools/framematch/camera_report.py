"""Paired summary of the photo camera against the references: for every viewpoint, the same measures on the
photo, the game with the camera off and with it on (numbers.json from run.py), as medians per light.

    python3 tools/framematch/camera_report.py      # prints a markdown table (pasted into docs/framematch/CAMERA.md)
"""
import json
import os
import sys
import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import fmlib as L  # noqa: E402

ROWS = [
    ('mean luma (frame)', lambda s: s['regions']['frame']['L']),
    ('contrast spread p95-p5', lambda s: s['regions']['frame']['spread']),
    ('mean saturation', lambda s: s['regions']['frame']['sat']),
    ('noise sigma, luma 0.25-0.55 (median of bins)', lambda s: np.median([v for k, v in s['noise'].items() if 0.2 < float(k) < 0.6]) if any(0.2 < float(k) < 0.6 for k in s['noise']) else None),
    ('grain ratio (hi / mid frequency)', lambda s: s['grain_ratio']),
    ('clipped share', lambda s: s['highlights']['clipped']),
    ('p99 luma', lambda s: s['highlights']['p99']),
    ('highlight saturation / mid saturation', lambda s: (s['highlights']['sat_hi'] / s['highlights']['sat_mid']) if s['highlights']['sat_hi'] and s['highlights']['sat_mid'] else None),
    ('edge / centre luma along rows', lambda s: s['vignette_edge_ratio']),
    ('lateral CA estimate (px)', lambda s: abs(s['ca_px']) if s['ca_px'] is not None else None),
    ('neutral cast b/g', lambda s: s['neutral_rb'][1] if s['neutral_rb'] else None),
    ('neutral cast r/g', lambda s: s['neutral_rb'][0] if s['neutral_rb'] else None),
]


def main():
    nums = json.load(open(os.path.join(L.WORK, 'numbers.json')))
    vps = {v['id']: v for v in L.load_viewpoints()}
    groups = {}
    for vid, rec in nums.items():
        if 'game' in rec and 'photocam' in rec:
            groups.setdefault('day' if vps[vid]['light'] == 'day' else 'dusk/night', []).append(rec)
    out = []
    for g, recs in groups.items():
        out.append(f'**{g}** ({len(recs)} viewpoints, medians)\n')
        out.append('| measure | photo | game, camera off | game, camera on |')
        out.append('|---|---|---|---|')
        for name, fn in ROWS:
            cells = []
            for k in ('reference', 'game', 'photocam'):
                vals = []
                for r in recs:
                    try:
                        v = fn(r[k])
                    except Exception:
                        v = None
                    if v is not None:
                        vals.append(float(v))
                cells.append(f'{np.median(vals):.3g}' if vals else '-')
            out.append(f'| {name} | ' + ' | '.join(cells) + ' |')
        out.append('')
    print('\n'.join(out))


if __name__ == '__main__':
    main()

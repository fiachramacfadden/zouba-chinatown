"""Calibration targets for the photo camera, measured on the look-only reference photos.

    python3 tools/framematch/calibrate.py            # measure the references -> calibration_refs.json
    python3 tools/framematch/calibrate.py renders    # also measure out/framematch/renders/*.png (before/after)

Per light class (day, dusk, night) it takes the median over the photos of: noise sigma per brightness bin,
the grain (spectral) ratio, the edge/centre falloff along each row (vignette), the highlight shoulder
statistics, the lateral CA estimate and the neutral cast. Medians, because each photo carries its own scene.
Only numbers are written; no pixels of the references leave out/.
"""
import json
import os
import sys
import numpy as np
from PIL import Image

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import fmlib as L  # noqa: E402
import measure as M  # noqa: E402

# light class of each set7/street photo (by looking; aerial and the 1987 rain scan are left out)
CLASS = {
    'A_five_foot_way_in_Singapore.jpg': 'day',
    'Beary_Best!_Hostel,_Chinatown,_Singapore_-_20140215.jpg': 'night',
    'Bury_Road,_Singapore_(2025)_wet.jpg': 'day',
    'Chinatown,_Singapore,_at_night_-_20050204.jpg': 'night',
    'Chinatown,_Singapore,_at_night_-_20140213.jpg': 'night',
    'Chinatown,_Singapore,_at_night_-_20140214.jpg': 'night',
    'Chinatown_Singapore_market_stall_at_night.jpg': 'night',
    'Chinatown_at_night,_Singapore.jpg': 'dusk',
    'Chinatown_singapore2.JPG': 'day',
    'Chinese_Lanterns_at_Night_in_Chinatown.jpg': 'night',
    'Chinese_Lanterns_at_Night_in_Chinatown_(2).jpg': 'night',
    'Five-foot_way_on_Purvis_street_in_Singapore.jpg': 'night',
    'Five_foot_way_in_Chinatown,_Singapore_-_20121017.jpg': 'night',
    'Lanterns,_Pagoda_Street_-_panoramio.jpg': 'day',
    'Lanterns_in_Chinatown,_Singapore.jpg': 'day',
    'Lanterns_in_Chinatown,_Singapore_-_20140214.jpg': 'night',
    'Lanterns_near_the_Chinatown_Visitor_Centre,_Singapore_-_20120926.jpg': 'night',
    'Light_trails_at_night_-_Chinatown_-_Singapore.jpg': 'night',
    'Mid-Autumn_Festival_4,_Chinatown,_Singapore,_Sep_06.JPG': 'night',
    'Mid-Autumn_Festival_42,_Chinatown,_Singapore,_Sep_06.JPG': 'night',
    'Pagoda_Street,_Chinatown,_Singapore_-_20090907.jpg': 'day',
    'Pagoda_Street,_Singapore,_2025_(01).jpg': 'day',
    'Pagoda_Street,_Singapore,_2025_(02).jpg': 'day',
    'Pagoda_Street,_Singapore,_2025_(03).jpg': 'day',
    'Pagoda_Street_Chinatown_Singapore.jpg': 'day',
    'Pagoda_Street_and_Sri_Mariamman_Temple,_Singapore_-_20101102.jpg': 'day',
    "People's_Park_building,_lanterns_in_Chinatown,_Singapore_-_panoramio.jpg": 'day',
    'Shophouse,_Smith_Street,_Singapore,_2025_(01).jpg': 'day',
    'Singapore_(SG),_China_Town,_Pagoda_Street_--_2019_--_4504.jpg': 'day',
    'Singapore_(SG),_China_Town,_Pagoda_Street_--_2019_--_4505.jpg': 'day',
    'Singapore_(SG),_China_Town,_Pagoda_Street_--_2019_--_4507.jpg': 'day',
    'Singapore_(SG),_China_Town,_Pagoda_Street_--_2019_--_4515.jpg': 'day',
    'Singapore_(SG),_China_Town,_Smith_Street_--_2019_--_4521.jpg': 'day',
    'Singapore_2014-01-25_(12848733274).jpg': 'day',
    'Singapore_Chinatown_Lanterns-2_(15981645780).jpg': 'night',
    'Smith_Street,_Chinatown_–_Singapore_(3180946019).jpg': 'night',
    'Smith_Street,_Singapore,_2014.JPG': 'day',
    'Smith_Street,_Singapore,_2014_(02).JPG': 'day',
    'Smith_Street,_Singapore,_2018_(01).jpg': 'day',
    'Smith_Street,_Singapore,_2018_(02).jpg': 'day',
    'Smith_Street,_Singapore,_2018_(03).jpg': 'day',
    'Smith_Street,_Singapore,_2018_(04).jpg': 'day',
    'Smith_Street,_Singapore,_2018_(05).jpg': 'day',
    'Smith_Street,_Singapore_-_20070516.jpg': 'day',
    'Smith_Street_2.JPG': 'day',
    'Victoria_Gift_Centre,_Pagoda_Street,_Singapore_-_20100504.jpg': 'night',
}

OUT_JSON = os.path.join(L.HERE, 'calibration_refs.json')


def med(xs):
    xs = [x for x in xs if x is not None]
    return round(float(np.median(xs)), 4) if xs else None


def summarise(stats):
    noise = {}
    for s in stats:
        for k, v in s['noise'].items():
            noise.setdefault(k, []).append(v)
    return {
        'n': len(stats),
        'noise_sigma_by_luma': {k: med(v) for k, v in sorted(noise.items()) if len(v) >= 3},
        'grain_ratio': med([s['grain_ratio'] for s in stats]),
        'vignette_edge_ratio': med([s['vignette_edge_ratio'] for s in stats]),
        'clipped': med([s['highlights']['clipped'] for s in stats]),
        'near_white': med([s['highlights']['near_white'] for s in stats]),
        'sat_hi': med([s['highlights']['sat_hi'] for s in stats]),
        'sat_mid': med([s['highlights']['sat_mid'] for s in stats]),
        'p99': med([s['highlights']['p99'] for s in stats]),
        'ca_px': med([abs(s['ca_px']) if s['ca_px'] is not None else None for s in stats]),
        'neutral_r_g': med([s['neutral_rb'][0] if s['neutral_rb'] else None for s in stats]),
        'neutral_b_g': med([s['neutral_rb'][1] if s['neutral_rb'] else None for s in stats]),
        'frame_L': med([s['regions']['frame']['L'] for s in stats]),
        'frame_spread': med([s['regions']['frame']['spread'] for s in stats]),
        'frame_sat': med([s['regions']['frame']['sat'] for s in stats]),
    }


def refs():
    d = os.path.join(L.refs_dir(), 'set7', 'street')
    by = {}
    for f, c in CLASS.items():
        p = os.path.join(d, f)
        try:
            im = Image.open(p).convert('RGB')
        except Exception:
            continue
        s = M.all_stats(im)
        s['file'] = f
        by.setdefault(c, []).append(s)
    return {c: summarise(v) for c, v in by.items()}


def main():
    res = {'references': refs()}
    if len(sys.argv) > 1 and sys.argv[1] == 'renders':
        d = os.path.join(L.WORK, 'renders')
        groups = {}
        for f in sorted(os.listdir(d)):
            if not f.endswith('.png'):
                continue
            # <viewpoint>__<variant>.png ; light class from the viewpoint definition
            vid, var = f[:-4].split('__')
            vp = next(v for v in L.load_viewpoints() if v['id'] == vid)
            s = M.all_stats(Image.open(os.path.join(d, f)), recompress=True)
            groups.setdefault(f"{vp['light']}:{var}", []).append(s)
        res['renders'] = {k: summarise(v) for k, v in groups.items()}
    json.dump(res, open(OUT_JSON, 'w'), indent=1, sort_keys=True)
    for grp, table in res.items():
        for k, v in table.items():
            print(grp, k, json.dumps(v))


if __name__ == '__main__':
    main()

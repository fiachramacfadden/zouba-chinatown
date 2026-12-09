"""Frame-match: render the game at every solved reference camera and build the comparison sheets.

    tools/framematch/run.sh                      # everything: server, renders, sheets, scoreboard numbers
    python3 tools/framematch/run.py [ids] [--tier medium] [--no-render] [--variants game,photocam]

Steps
  1. renders  out/framematch/renders/<id>__<variant>.png at the photo's framing (1280 wide), the viewpoint's
              light (day / dusk / night), weather and season; variant 'game' is the game as it ships, variant
              'photocam' adds the phone-camera stage (src/game/photoCamera.ts).
  2. numbers  out/framematch/numbers.json: per region mean luma, colour, contrast spread, saturation for the
              reference crop and each render (measure.py), plus noise/highlight/vignette/CA/neutral.
  3. sheets   docs/framematch/sheets/<id>.jpg (reference crop | game frame | numbers | notes) and the camera
              before/after sheets docs/framematch/sheets/camera_<id>.jpg for the viewpoints in CAMERA_SHEETS.
  4. scoreboard docs/framematch/SCOREBOARD.md from assessments.json (scores and worst gaps, written by a
              person looking at the sheets) and the numbers.

Reference photos are read from $ZB_REFS or extracted from origin/refs-lookonly into out/ (git-ignored);
only downscaled crops inside the sheet JPGs are written under docs/.
"""
import json
import os
import sys
import time

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import fmlib as L  # noqa: E402
import measure as M  # noqa: E402
import sheets as S  # noqa: E402

CAMERA_SHEETS = ['v02_pagoda_2025b', 'v04_pagoda_2026', 'v11_night_road_2005']


def arg(name, default=None):
    if name in sys.argv:
        return sys.argv[sys.argv.index(name) + 1]
    return default


def render_all(vps, cams, tier, variants):
    d = os.path.join(L.WORK, 'renders')
    os.makedirs(d, exist_ok=True)
    meta_p = os.path.join(d, 'meta.json')
    meta = json.load(open(meta_p)) if os.path.exists(meta_p) else {}
    groups = {}
    for vp in vps:
        groups.setdefault(L.page_query(vp, tier), []).append(vp)
    for q, group in groups.items():
        t0 = time.time()
        drv = L.Driver(q)
        print(f'[framematch] page {q} ready in {drv.ready.get("loadSeconds")} s', flush=True)
        try:
            for vp in group:
                cam = cams.get(vp['id'], {}).get('cam')
                if not cam:
                    print(f"[framematch] {vp['id']}: no solved camera (run solve.py)", flush=True)
                    continue
                W, H = L.frame_size(vp, 1280)
                for var in variants:
                    out = os.path.join(d, f"{vp['id']}__{var}.png")
                    r = drv.cmd(cmd='shot', out=out, w=W, h=H, cam=cam, light=vp['light'],
                                photocam=1 if var == 'photocam' else 0, frames=int(vp.get('frames', 8)), settle=var == 'photocam')
                    meta[f"{vp['id']}__{var}"] = {'query': q, 'tier': tier, 'info': r['info'], 'errors': r['errors'], 'ms': r['ms'],
                                                  'when': time.strftime('%Y-%m-%d %H:%M')}
                    print(f"[framematch] {vp['id']} {var}: {r['ms'] / 1000:.0f} s {json.dumps(r['info'])}", flush=True)
                    json.dump(meta, open(meta_p, 'w'), indent=1, sort_keys=True)
        finally:
            drv.close()
        print(f'[framematch] page done in {time.time() - t0:.0f} s', flush=True)
    return meta


def numbers(vps, variants):
    d = os.path.join(L.WORK, 'renders')
    np_ = os.path.join(L.WORK, 'numbers.json')
    res = json.load(open(np_)) if os.path.exists(np_) else {}
    for vp in vps:
        ref = L.ref_image(vp)
        W, H = L.frame_size(vp, 1280)
        ref = ref.resize((W, H))
        rec = {'reference': M.all_stats(ref)}
        for var in variants:
            p = os.path.join(d, f"{vp['id']}__{var}.png")
            if os.path.exists(p):
                from PIL import Image
                rec[var] = M.all_stats(Image.open(p), recompress=True)
        res[vp['id']] = rec
    json.dump(res, open(np_, 'w'), indent=1)
    return res


def main():
    ids = [a for a in sys.argv[1:] if not a.startswith('--') and a not in (arg('--tier'), arg('--variants'))]
    only = set(ids[0].split(',')) if ids else None
    tier = arg('--tier', 'medium')
    variants = arg('--variants', 'game,photocam').split(',')
    vps = [v for v in L.load_viewpoints() if not only or v['id'] in only]
    cams = L.load_cameras()
    if '--no-render' not in sys.argv:
        render_all(vps, cams, tier, variants)
    nums = numbers(vps, variants)
    os.makedirs(L.SHEETS, exist_ok=True)
    assess = S.load_assessments()
    for vp in vps:
        S.frame_sheet(vp, cams.get(vp['id'], {}), nums[vp['id']], assess.get(vp['id'], {}))
        if vp['id'] in CAMERA_SHEETS:
            S.camera_sheet(vp, nums[vp['id']])
    S.scoreboard(L.load_viewpoints(), L.load_cameras(), assess)
    print('[framematch] sheets in docs/framematch/sheets/, scoreboard docs/framematch/SCOREBOARD.md')


if __name__ == '__main__':
    main()

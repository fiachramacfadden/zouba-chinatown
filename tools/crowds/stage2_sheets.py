#!/usr/bin/env python3
"""Crowd stage 2 sheets: matched views beside the dated photos, life and hand-off, numbers per tier.

  CROWD_RENDERS=out/crowds CROWD_REFS=<refs-lookonly checkout> python3 tools/crowds/stage2_sheets.py <notes.json> <out dir>

notes.json holds what a person judged on the frames (eye counts, scores, the 'still differs' list) and the paths of the
capture JSON files; every measured number comes from those captures (tools/crowds/capture.mjs). Photos are look-only:
they appear as crops inside the sheets and are never committed.
"""
import json
import os
import subprocess
import sys

from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__))


def views(path):
    d = json.load(open(path))
    return {v['view']['n']: v for v in d['views']}


def strip(renders, prefix, view, n, box, out):
    """The hand-off strip: the same crop from n frames in a 2-row grid, 2x, numbered."""
    from PIL import ImageDraw
    tiles = []
    for k in range(1, n + 1):
        im = Image.open(os.path.join(renders, f'{prefix}_{view}_s{k}.png')).convert('RGB').crop(box)
        im = im.resize((im.width * 2, im.height * 2), Image.LANCZOS)
        ImageDraw.Draw(im).text((8, 6), f'frame {k}', fill=(255, 230, 120))
        tiles.append(im)
    cols = (len(tiles) + 1) // 2
    tw, th = tiles[0].size
    s = Image.new('RGB', (cols * tw + 6 * (cols - 1), 2 * th + 6), (22, 22, 24))
    for i, t in enumerate(tiles):
        s.paste(t, ((i % cols) * (tw + 6), (i // cols) * (th + 6)))
    s.save(os.path.join(renders, out))
    return out


def main():
    notes = json.load(open(sys.argv[1]))
    out_dir = sys.argv[2]
    os.makedirs(out_dir, exist_ok=True)
    renders = os.environ.get('CROWD_RENDERS', '.')
    for sheet in notes['sheets']:
        spec = dict(sheet)
        if sheet.get('strip'):
            st = sheet['strip']
            name = strip(renders, st['prefix'], st['view'], st['n'], tuple(st['box']), st['out'])
            for r in spec['rows']:
                if r.get('game') == '@strip':
                    r['game'] = name
        p = os.path.join(out_dir, sheet['file'].replace('.jpg', '.spec.json'))
        json.dump(spec, open(p, 'w'), indent=1)
        subprocess.run([sys.executable, os.path.join(HERE, 'sheet.py'), p, os.path.join(out_dir, sheet['file'])], check=True)
        os.remove(p)


if __name__ == '__main__':
    main()

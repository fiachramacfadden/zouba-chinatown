#!/usr/bin/env python3
"""Subsets the Chinese typefaces of the walk-in rooms to the characters their print uses.

  python3 tools/interiors/subsetFonts.py <dir with NotoSansSC_wght.ttf and NotoSerifSC_wght.ttf>
  (the variable fonts from https://github.com/google/fonts/tree/main/ofl/notosanssc and .../notoserifsc;
   pip install fonttools brotli)

Reads every .ts file under src/interiors/ and collects the characters outside ASCII that appear in
them. Writes public/fonts/rooms/<face>.woff2 and src/interiors/room/fontTable.json (family, file,
weight, the characters covered, advance widths the load guard checks). The Latin faces are the shop-sign
ones (public/fonts/signs, Libre Franklin, Archivo Narrow, Libre Baskerville) and are only listed here.
Licences: SIL Open Font Licence 1.1 (public/fonts/signs/*-OFL.txt)."""
import json, os, sys
from fontTools.ttLib import TTFont
from fontTools import subset
from fontTools.varLib import instancer

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
SRC = sys.argv[1]
OUT = os.path.join(ROOT, 'public/fonts/rooms')
FACES = {
    'hei': ('NotoSansSC_wght.ttf', 500),
    'heiBold': ('NotoSansSC_wght.ttf', 800),
    'song': ('NotoSerifSC_wght.ttf', 700),
}
LATIN = {
    'grot': {'family': 'ZBSign grot', 'file': '../signs/grot.woff2', 'weight': 700},
    'cond': {'family': 'ZBSign cond', 'file': '../signs/cond.woff2', 'weight': 700},
    'serif': {'family': 'ZBSign serif', 'file': '../signs/serif.woff2', 'weight': 700},
}

def chars():
    s = set()
    for d, _, files in os.walk(os.path.join(ROOT, 'src/interiors')):
        for f in files:
            if f.endswith('.ts'):
                for ch in open(os.path.join(d, f), encoding='utf8').read():
                    if ord(ch) > 0x2000 and not (0xE000 <= ord(ch) <= 0xF8FF):
                        s.add(ch)
    return ''.join(sorted(s))

def main():
    os.makedirs(OUT, exist_ok=True)
    text = chars()
    table = {'faces': {}}
    for fid, (file, wght) in FACES.items():
        f = TTFont(os.path.join(SRC, file))
        f = instancer.instantiateVariableFont(f, {'wght': wght})
        o = subset.Options()
        o.flavor = 'woff2'
        o.layout_features = ['kern', 'palt', 'vert']
        o.name_IDs = [1, 2]
        o.notdef_outline = True
        s = subset.Subsetter(o)
        # ASCII too, so digits and prices set in the same face as the characters beside them
        s.populate(text=text + ''.join(chr(c) for c in range(0x20, 0x7F)) + '·$')
        s.subset(f)
        out = os.path.join(OUT, fid + '.woff2')
        f.flavor = 'woff2'
        f.save(out)
        cmap = f.getBestCmap()
        upm = f['head'].unitsPerEm
        cover = ''.join(ch for ch in text if ord(ch) in cmap)
        probe = {ch: round(f['hmtx'][cmap[ord(ch)]][0] * 1000 / upm) for ch in 'M8g' + cover[len(cover) // 2] if ord(ch) in cmap}
        table['faces'][fid] = {'family': 'ZBRoom ' + fid, 'file': fid + '.woff2', 'weight': wght, 'cover': cover, 'probe': probe, 'bytes': os.path.getsize(out)}
        missing = [ch for ch in text if ord(ch) not in cmap and 0x3400 <= ord(ch) <= 0x9FFF]
        print(fid, len(cover), 'characters,', os.path.getsize(out), 'bytes', ('MISSING ' + ''.join(missing)) if missing else '')
    for fid, v in LATIN.items():
        f = TTFont(os.path.join(ROOT, 'public/fonts/signs', os.path.basename(v['file'])))
        cmap = f.getBestCmap()
        upm = f['head'].unitsPerEm
        table['faces'][fid] = {**v, 'cover': '', 'probe': {ch: round(f['hmtx'][cmap[ord(ch)]][0] * 1000 / upm) for ch in 'M8g'}, 'bytes': 0}
    json.dump(table, open(os.path.join(ROOT, 'src/interiors/room/fontTable.json'), 'w', encoding='utf8'), ensure_ascii=False, indent=1)

main()

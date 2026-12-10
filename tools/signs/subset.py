#!/usr/bin/env python3
"""Collects every sign string the game draws and subsets the sign typefaces to exactly those glyphs.

  python3 tools/signs/subset.py <dir with the upstream .ttf files>     (pip install fonttools brotli)

Reads  src/game/shopfrontData.ts (REAL_SHOPFRONTS: cn, en, sub, awningText), src/game/shopfrontArt.ts
       (SMITH_FNB, VSIGNS) and src/game/signs/extraTexts.json.
Writes public/fonts/signs/<face>.woff2 and src/game/signs/fontTable.json (family, file, weight, the
       characters each face covers, probe advances for the load guard, bytes). Upstream files and
       licences are listed in FACES below and in public/data/open/SOURCES.md.
"""
import json, os, re, sys
from fontTools.ttLib import TTFont
from fontTools import subset
from fontTools.varLib import instancer

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
SRC = sys.argv[1] if len(sys.argv) > 1 and not sys.argv[1].startswith('--') else 'fonts_dl'
# --only hei,song: rebuild just those faces and keep the others' table entries as they are
ONLY = set(sys.argv[sys.argv.index('--only') + 1].split(',')) if '--only' in sys.argv else None
# The plain sans and serif faces are the game's general CJK faces (src/game/signs/cjk.ts): every Han character that
# appears anywhere in the source or the data, so no canvas ever falls back to a system face or a missing glyph.
GENERAL = {'hei', 'song'}
OUT = os.path.join(ROOT, 'public/fonts/signs')

# id: (upstream file in google/fonts, axes to pin, css weight, kind, licence dir)
FACES = {
    'kaiTrad': ('YujiSyuku-Regular.ttf', None, 400, 'cjk', 'ofl/yujisyuku'),
    'antique': ('ZenAntique-Regular.ttf', None, 400, 'cjk', 'ofl/zenantique'),
    'kai': ('LXGWWenKaiTC-Bold.ttf', None, 700, 'cjk', 'ofl/lxgwwenkaitc'),
    'brush': ('MaShanZheng-Regular.ttf', None, 400, 'cjk', 'ofl/mashanzheng'),
    'xing': ('ZhiMangXing-Regular.ttf', None, 400, 'cjk', 'ofl/zhimangxing'),
    'hei': ('NotoSansSC_wght.ttf', {'wght': 900}, 900, 'cjk', 'ofl/notosanssc'),
    'song': ('NotoSerifSC_wght.ttf', {'wght': 900}, 900, 'cjk', 'ofl/notoserifsc'),
    'deco': ('ZCOOLQingKeHuangYou-Regular.ttf', None, 400, 'cjk', 'ofl/zcoolqingkehuangyou'),
    'wei': ('ZCOOLXiaoWei-Regular.ttf', None, 400, 'cjk', 'ofl/zcoolxiaowei'),
    'kr': ('NotoSansKR_wght.ttf', {'wght': 700}, 700, 'kr', 'ofl/notosanskr'),
    'gothic': ('Oswald_wght.ttf', {'wght': 600}, 600, 'latin', 'ofl/oswald'),
    'cond': ('ArchivoNarrow_wght.ttf', {'wght': 700}, 700, 'latin', 'ofl/archivonarrow'),
    'grot': ('LibreFranklin_wght.ttf', {'wght': 700}, 700, 'latin', 'ofl/librefranklin'),
    'didot': ('PlayfairDisplay_wght.ttf', {'wght': 700}, 700, 'latin', 'ofl/playfairdisplay'),
    'serif': ('LibreBaskerville_wght.ttf', {'wght': 700}, 700, 'latin', 'ofl/librebaskerville'),
    'roman': ('Cinzel_wght.ttf', {'wght': 600}, 600, 'latin', 'ofl/cinzel'),
    'slab': ('AlfaSlabOne-Regular.ttf', None, 400, 'latin', 'ofl/alfaslabone'),
    'script': ('KaushanScript-Regular.ttf', None, 400, 'latin', 'ofl/kaushanscript'),
    'script2': ('Yellowtail-Regular.ttf', None, 400, 'latin', 'apache/yellowtail'),
}

def unesc(s):
    return s.encode('utf-16', 'surrogatepass').decode('utf-16') if '\\u' not in s else json.loads('"' + s + '"')

def collect():
    strs = []
    t = open(os.path.join(ROOT, 'src/game/shopfrontData.ts'), encoding='utf8').read()
    t = t[t.index('export const REAL_SHOPFRONTS'):]
    for k in ('cn', 'en', 'sub', 'awningText'):
        strs += [unesc(m) for m in re.findall(r'\b' + k + r': "((?:[^"\\]|\\.)*)"', t)]
    a = open(os.path.join(ROOT, 'src/game/shopfrontArt.ts'), encoding='utf8').read()
    blk = a[a.index('const SMITH_FNB'):a.index('const smithStart')]
    strs += re.findall(r"cn: '([^']*)'", blk) + re.findall(r"en: '([^']*)'", blk)
    blk = a[a.index('const VSIGNS'):a.index('export const VSIGN_COUNT')]
    strs += re.findall(r"\['([^']*)'", blk)
    x = json.load(open(os.path.join(ROOT, 'src/game/signs/extraTexts.json'), encoding='utf8'))
    for k, v in x.items():
        if isinstance(v, list): strs += v
        elif isinstance(v, dict):
            for vv in v.values(): strs += vv if isinstance(vv, list) else [vv]
    return [s for s in strs if s]

def is_han(c): return 0x3400 <= ord(c) <= 0x9fff

def all_han():
    import glob
    out = set()
    pats = ['src/**/*.ts', 'src/**/*.tsx', 'public/data/**/*.json']
    for pat in pats:
        for p in glob.glob(os.path.join(ROOT, pat), recursive=True):
            try:
                out |= {c for c in open(p, encoding='utf8').read() if is_han(c)}
            except (UnicodeDecodeError, OSError):
                pass
    # punctuation the CJK texts use
    return out | set('，。、：；！？「」『』（）《》〈〉·—…')
def is_kr(c): return 0xac00 <= ord(c) <= 0xd7af

def main():
    strs = collect()
    chars = set(''.join(strs))
    han = sorted(c for c in chars if is_han(c))
    kr = sorted(c for c in chars if is_kr(c))
    latin = sorted(set(chr(i) for i in range(0x20, 0x7f)) | {c for c in chars if not is_han(c) and not is_kr(c)})
    os.makedirs(OUT, exist_ok=True)
    table = {'strings': len(strs), 'han': len(han), 'faces': {}}
    old = json.load(open(os.path.join(ROOT, 'src/game/signs/fontTable.json'), encoding='utf8')) if ONLY else None
    every = sorted(set(han) | all_han())
    total = 0
    for fid, (file, axes, weight, kind, lic) in FACES.items():
        if ONLY and fid not in ONLY:
            table['faces'][fid] = old['faces'][fid]
            total += old['faces'][fid]['bytes']
            continue
        f = TTFont(os.path.join(SRC, file))
        if axes: f = instancer.instantiateVariableFont(f, axes)
        cm = f.getBestCmap()
        want = set(latin) | (set(every) if fid in GENERAL else set(han) if kind == 'cjk' else set(kr) if kind == 'kr' else set())
        have = sorted(c for c in want if ord(c) in cm)
        opt = subset.Options()
        opt.flavor = 'woff2'; opt.layout_features = ['kern', 'liga', 'calt', 'locl']; opt.hinting = False; opt.desubroutinize = True
        opt.name_IDs = [0, 1, 2, 3, 4, 6, 13, 14]; opt.notdef_outline = True
        sb = subset.Subsetter(opt); sb.populate(unicodes=[ord(c) for c in have]); sb.subset(f)
        # a subset is a Modified Version: it must not carry a Reserved Font Name, so it is renamed
        for rec in f['name'].names:
            if rec.nameID in (1, 3, 4, 6, 16): rec.string = 'ZBSign ' + fid if rec.nameID != 6 else 'ZBSign-' + fid
        path = os.path.join(OUT, fid + '.woff2')
        f.flavor = 'woff2'; f.save(path)
        g = TTFont(path); upm = g['head'].unitsPerEm; hm = g['hmtx']; gcm = g.getBestCmap()
        probe = {c: round(hm[gcm[ord(c)]][0] * 1000 / upm) for c in 'WiMg' if ord(c) in gcm}
        size = os.path.getsize(path); total += size
        nonascii = ''.join(c for c in have if ord(c) > 0x7e)
        table['faces'][fid] = {'family': 'ZBSign ' + fid, 'file': fid + '.woff2', 'weight': weight, 'kind': kind, 'cover': nonascii, 'probe': probe, 'bytes': size, 'upstream': file, 'licence': lic}
        miss = [c for c in (every if fid in GENERAL else han if kind == 'cjk' else kr if kind == 'kr' else []) if ord(c) not in cm]
        print(f'{fid:8} {size:7d} B  glyphs {len(have):4d}  missing {len(miss):3d} {"".join(miss)[:60]}')
    table['bytes'] = total
    json.dump(table, open(os.path.join(ROOT, 'src/game/signs/fontTable.json'), 'w', encoding='utf8'), ensure_ascii=False, indent=1)
    print('total', total, 'bytes in', len(FACES), 'files;', len(strs), 'strings,', len(han), 'Han characters')

if __name__ == '__main__':
    main()

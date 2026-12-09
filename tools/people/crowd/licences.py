"""Licence of each MakeHuman asset, read from the asset's own files (.mhclo / .mhmat / .proxy headers).

  python3 licences.py <mpfb data dir> [--all]     table of every asset: folder, licence, author
  from licences import licence_of                  used by build_all.py, which refuses anything not CC0 / CC-BY

Only CC0 and CC-BY (any version) are commercial-safe for this project. AGPL, NC, ND, or no stated licence: refused.
"""
import glob
import os
import re
import sys

OK = ('CC0', 'CC-BY')


def _norm(txt):
    t = txt.upper().replace('_', '-').replace(' ', '')
    if 'NC' in re.sub(r'[^A-Z-]', '', t).split('-') or 'NONCOMMERCIAL' in t or '-NC' in t:
        return 'NC'
    if '-ND' in t or 'NODERIV' in t:
        return 'ND'
    if 'AGPL' in t or 'AFFERO' in t:
        return 'AGPL'
    if 'CC0' in t or 'CC-0' in t or 'PUBLICDOMAIN' in t:
        return 'CC0'
    if 'CC-BY' in t or 'CCBY' in t:
        return 'CC-BY'
    return None


def licence_of(folder):
    """(licence, author) from the asset's own text files; licence None when none is stated."""
    lic, author = None, ''
    for f in sorted(glob.glob(os.path.join(folder, '*'))):
        if not f.endswith(('.mhclo', '.mhmat', '.proxy', '.mhpxy', '.txt')):
            continue
        try:
            head = open(f, errors='ignore').read(4000)
        except OSError:
            continue
        for line in head.splitlines():
            l = line.strip('# ').strip()
            low = l.lower()
            if low.startswith('author') and not author:
                author = l.split(None, 1)[1] if len(l.split(None, 1)) > 1 else ''
            if 'licen' in low or 'released as cc0' in low or 'affero' in low:
                n = _norm(l)
                if n in ('NC', 'ND', 'AGPL'):
                    return n, author  # the strictest statement wins
                if n and not lic:
                    v = re.search(r'(\d\.\d)', l)
                    lic = f'{n} {v.group(1)}' if n == 'CC-BY' and v else n
    return lic, author.strip(': ')


if __name__ == '__main__':
    root = sys.argv[1]
    for kind in ('clothes', 'hair', 'skins', 'eyebrows', 'eyelashes', 'eyes', 'proxymeshes'):
        for d in sorted(glob.glob(os.path.join(root, kind, '*'))):
            if os.path.isdir(d):
                l, a = licence_of(d)
                if '--all' in sys.argv or (l or '').split()[0:1] and l.split()[0] in OK:
                    print(f'{kind}/{os.path.basename(d)}\t{l}\t{a}')

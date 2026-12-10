#!/usr/bin/env python3
"""Writes the audit report (markdown) from summaries made by summarize.mjs.

  python3 tools/audit/report.py <out.md> <causes.json> before=<summary.json> [after1=<summary.json> ...] [--worst <audit.json>]

causes.json: {"<category>": "root cause (which generator or file produces it) and the fix", ...}
Columns: one per summary, in the order given (before, then each fix step).
"""
import json
import sys

out = sys.argv[1]
causes = json.load(open(sys.argv[2]))
cols, worst = [], None
args = sys.argv[3:]
i = 0
while i < len(args):
    if args[i] == '--worst':
        worst = json.load(open(args[i + 1]))
        i += 2
        continue
    name, path = args[i].split('=', 1)
    cols.append((name, json.load(open(path))))
    i += 1

L = ['# Scene audit', '']
L.append('Every mesh drawn round 16 playable sites, read back from the live three.js scene (tools/audit/scene_audit.mjs), '
         'on the high and low tier, with the camera at the site (near levels) and 140 m away (far levels). '
         'A case is counted once however many sites, tiers or levels show it (same mesh, kind and place to the metre).')
L.append('')
L.append('| Category | ' + ' | '.join(n for n, _ in cols) + ' | Main source (first column) |')
L.append('|---|' + '---|' * len(cols) + '---|')
first = cols[0][1]
for k, c in first['cats'].items():
    row = [str(s['cats'][k]['count']) if k in s['cats'] else '-' for _, s in cols]
    src = ', '.join(f'{a} ({b})' for a, b in list(c['bySrc'].items())[:3])
    L.append(f"| {c['label']} | " + ' | '.join(row) + f' | {src} |')
L.append('')
if first.get('lights'):
    L.append('Sun shadow settings per tier (first column): ' + '; '.join(
        f"{t}: map {l[0]['mapSize']}, texel {l[0]['texelCm']} cm, depth bias {l[0]['biasCm']} cm, normal bias {l[0]['normalBias']} m = {l[0]['normalBiasTexels']} texel"
        for t, l in first['lights'].items()))
    if len(cols) > 1 and cols[-1][1].get('lights'):
        last = cols[-1][1]['lights']
        L.append('')
        L.append('Last column: ' + '; '.join(f"{t}: normal bias {l[0]['normalBias']:.3f} m = {l[0]['normalBiasTexels']} texel" for t, l in last.items()))
    L.append('')
L.append('## Root causes')
L.append('')
for k, txt in causes.items():
    lab = first['cats'].get(k, {}).get('label', k)
    L.append(f'**{lab}.** {txt}')
    L.append('')
if worst:
    L.append('## Worst cases (contact sheet audit_sheet_01.jpg, numbered as there)')
    L.append('')
    L.append('| # | Category | Mesh (build step) | Measure | World position | Site |')
    L.append('|---|---|---|---|---|---|')
    cases = [c for c in worst.get('shots', []) if c.get('shot')]
    by = {}
    for c in cases:
        by.setdefault(c['cat'], []).append(c)
    order = []
    while any(by.values()) and len(order) < 30:
        for kk in list(by):
            if by[kk]:
                order.append(by[kk].pop(0))
            if len(order) >= 30:
                break
    for n, c in enumerate(order, 1):
        what = c.get('front') and f"{c['occluder']} in front of {c['front']}" or c.get('a') and f"{c['a']} / {c['b']}" or c.get('what', '')
        m = {k2: c.get(k2) for k2 in ('covered', 'area', 'backRays', 'frac', 'openWallArea', 'gap', 'sunk', 'worst', 'gaps', 'flat') if c.get(k2) is not None}
        L.append(f"| {n} | {c['cat']} | {what[:110]} ({c.get('src') or c.get('occluderSrc') or c.get('aSrc', '')}) | {json.dumps(m)} | {c.get('at')} | {c.get('site')} |")
    L.append('')
open(out, 'w').write('\n'.join(L) + '\n')
print('wrote', out)

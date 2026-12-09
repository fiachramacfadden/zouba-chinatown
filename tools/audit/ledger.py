"""Writes docs/playbook/HYPERREAL_LEDGER.md from docs/playbook/shots/audit/audit.json.
   python3 tools/audit/ledger.py
Priority = screen time (1-5) x closeness / screen share (1-5) x gap (10 - score)."""
import json, os
ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
D = json.load(open(os.path.join(ROOT, 'docs/playbook/shots/audit/audit.json')))
C = D['classes']
for c in C: c['p'] = c['st'] * c['cl'] * (10 - c['score'])
C.sort(key=lambda c: (-c['p'], c['score']))
BRIEFS = D.get('briefs', {})
head = open(os.path.join(ROOT, 'tools/audit/ledger_head.md')).read()
rows = ['| # | Class | Score | Priority (time x close x gap) | Owner | Top three gaps (worst first) | Reference set | Sheet |', '|---|---|---|---|---|---|---|---|']
for i, c in enumerate(C, 1):
    own = c['owner'] or '**UNOWNED**'
    if c['id'] in BRIEFS: own += f" (brief: [{c['id']}](hero_briefs/{BRIEFS[c['id']]}))"
    gaps = '<br>'.join(f'{k + 1}. {g}' for k, g in enumerate(c['gaps'][:3]))
    ref = c['ref'] or ('missing: ' + c['missing'] if c['missing'] else 'missing')
    if c['ref'] and c['missing']: ref += '<br>still missing: ' + c['missing']
    rows.append(f"| {i} | {c['cls']} | **{c['score']}**/10 | {c['p']} ({c['st']}x{c['cl']}x{10 - c['score']}) | {own} | {gaps} | {ref} | [{c['group']}](shots/audit/{c['group']}.jpg) |")
mean = sum(c['score'] for c in C) / len(C)
out = head.replace('{{TABLE}}', '\n'.join(rows)).replace('{{N}}', str(len(C))).replace('{{MEAN}}', f'{mean:.1f}')
out = out.replace('{{UNOWNED}}', str(sum(1 for c in C if not c['owner'])))
open(os.path.join(ROOT, 'docs/playbook/HYPERREAL_LEDGER.md'), 'w').write(out)
print('wrote ledger', len(C), 'classes, mean', round(mean, 2))

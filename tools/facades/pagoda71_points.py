#!/usr/bin/env python3
"""Measured points of 71 Pagoda Street and what was built, as a table.

Readings were taken by eye on the rectified elevation of the one close photograph (see
docs/facades/HERO_MEASUREMENTS.md for the method). Frame of the readings: x in metres from the centre of
the left party pilaster as it appears on the wall plane, y in metres above the street (camera height
taken as 1.6 m). `out` is how far the feature stands in front of the wall plane; readings are corrected
for it (the camera stood 5.83 m from the wall, 4.06 m left of x = 0).
Writes docs/facades/HERO_MEASUREMENTS.md and tools/facades/pagoda71_points.json.
"""
import json, os, math
D, CX, CY = 5.83, -4.06, 1.6   # camera: distance to the wall plane, x of its foot, height (first-pass scale)
X0 = 2.13          # corrected x of the middle bay's centre line = the unit's x = 0
S = 1.0275         # second-pass scale: the corrected party pilasters are 4.36 apart, the plot is 4.48
W, PITCH = 4.48, 1.22
hw = W / 2
EY, FL1, SPR, FL2 = 6.33, 3.26, 5.545, 6.80
pts = []
def P(id, what, x, y, out, bx, by, err=0.04, note=''):
    """reading (x, y) on the rectified plane; `out` metres in front of the wall (negative = recessed); built (bx, by)"""
    k = 1 - out / D
    tx, ty = (CX + (x - CX) * k - X0) * S, CY + (y - CY) * k * S
    if bx is None: bx = tx
    pts.append(dict(id=id, what=what, read=[x, y], out=out, measured=[round(tx, 3), round(ty, 3)], built=[round(bx, 3), round(by, 3)], err=err, note=note))
R = 0.38
for i, cx in enumerate([0.84, 2.03, 3.22]):
    b = (i - 1) * PITCH
    P(f'A{i+1}c', f'bay {i+1}: centre line of the fanlight', cx, 5.42, -0.1, b, SPR, 0.03, 'bay 1 from the visible right half of its fanlight' if i == 0 else '')
    P(f'A{i+1}l', f'bay {i+1}: left edge of the fanlight glass', cx - 0.365, 5.42, -0.1, b - R, SPR, 0.03)
    P(f'A{i+1}r', f'bay {i+1}: right edge of the fanlight glass', cx + 0.365, 5.42, -0.1, b + R, SPR, 0.03)
    P(f'A{i+1}t', f'bay {i+1}: crown of the fanlight glass', cx, 5.77, -0.1, b, SPR + R - 0.055, 0.03)
    P(f'A{i+1}o', f'bay {i+1}: crown of the archivolt (outer)', cx, 6.08, 0.07, b, SPR + R + 0.14, 0.05, 'reads 0.1 above a concentric moulding: stilted, or misread against the soffit')
    P(f'A{i+1}s', f'bay {i+1}: threshold of the French window', cx, 3.2, -0.05, b, FL1, 0.06, 'at the bottom edge of the photo')
    P(f'A{i+1}h', f'bay {i+1}: top of the baluster rail', cx, 4.0, -0.07, b, FL1 + 0.84, 0.05)
leaf = [(3.27, 'foot of the leaf'), (3.33, 'top of bottom rail'), (3.95, 'top of tall panel'), (4.03, 'foot of small panel'), (4.2, 'top of small panel'), (4.3, 'foot of louvres'), (4.98, 'top of louvres'), (5.05, 'foot of top panel'), (5.25, 'top of top panel'), (5.37, 'head of the leaf')]
# built leaf: foot FL1 + 0.04, height 2.175; rails 0.085; parts scaled to fill
lh = SPR - 0.07 - (FL1 + 0.04); parts = [0.64, 0.175, 0.70, 0.205]; free = lh - 0.085 * 5; ssum = sum(parts)
ys = [FL1 + 0.04]; y = FL1 + 0.04
for ph in parts:
    y += 0.085; ys.append(y); y += ph / ssum * free; ys.append(y)
ys.append(y + 0.085)
for j, (yr, what) in enumerate(leaf):
    P(f'L{j+1}', f'bay 3 leaf: {what}', 3.05, yr, -0.03, PITCH - 0.19, ys[j], 0.03)
P('L11', 'bay 3: meeting stiles', 3.22, 4.5, -0.03, PITCH, 4.57, 0.02)
P('L12', 'bay 3 leaf: hinge stile, outer edge', 2.875, 4.6, -0.03, PITCH - R + 0.055, 4.67, 0.015)
P('L13', 'bay 3 leaf: hinge stile, inner edge', 2.935, 4.6, -0.03, PITCH - R + 0.055 + 0.064, 4.67, 0.015)
P('L14', 'louvres: first blade', 3.05, 4.33, -0.03, PITCH - 0.19, ys[5] + 0.023, 0.01, '15 blades counted')
P('L15', 'louvres: fifteenth blade', 3.05, 4.96, -0.03, PITCH - 0.19, ys[6] - 0.023, 0.01)
P('F1', 'fanlight: top of the hub', 3.22, 5.52, -0.1, PITCH, SPR + 0.325 * 0.3, 0.02)
P('F2', 'fanlight: middle ring (top)', 3.22, 5.63, -0.1, PITCH, SPR + 0.325 * 0.64, 0.02)
P('F3', 'fanlight: frame inner edge (top)', 3.22, 5.73, -0.1, PITCH, SPR + 0.325, 0.02)
for k, a in enumerate([30, 60, 90, 120, 150]):
    r = 0.26
    P(f'F{4+k}', f'fanlight: outer spoke at {a} deg', 3.22 + r * math.cos(math.radians(a)), 5.42 + r * math.sin(math.radians(a)), -0.1, PITCH + r * 1.045 * math.cos(math.radians(a)), SPR + r * 1.045 * math.sin(math.radians(a)), 0.03)
for i, (cx, b) in enumerate([(1.59, -0.61), (2.86, 0.61), (4.0, 1.83)]):
    P(f'B{i+1}c', f'bay pilaster {i+2}: centre of capital', cx, 5.3, 0.09, b, SPR - 0.2, 0.05, 'small composite capital')
    P(f'B{i+1}t', f'bay pilaster {i+2}: top of capital (springing)', cx, 5.5, 0.09, b, SPR, 0.05)
    P(f'B{i+1}b', f'bay pilaster {i+2}: foot of capital', cx, 5.2, 0.09, b, SPR - 0.31, 0.05)
    P(f'B{i+1}l', f'bay pilaster {i+2}: shaft left edge', cx - 0.1, 4.5, 0.07, b - 0.1, 4.55, 0.03)
    P(f'B{i+1}r', f'bay pilaster {i+2}: shaft right edge', cx + 0.1, 4.5, 0.07, b + 0.1, 4.55, 0.03)
    P(f'B{i+1}p', f'bay pilaster {i+2}: top of pedestal', cx, 3.47, 0.07, b, FL1 + 0.22, 0.05)
P('Q1', 'right party pilaster: shaft left edge', 4.32, 5.0, 0.13, hw - 0.14, 5.02, 0.04)
P('Q2', 'right party pilaster: shaft right edge', 4.6, 5.0, 0.13, hw + 0.14, 5.02, 0.04)
P('Q3', 'right party pilaster: foot of capital', 4.46, 5.7, 0.15, hw, 5.70, 0.05)
P('Q4', 'right party pilaster: top of abacus', 4.46, 6.17, 0.2, hw, 6.13, 0.05)
P('Q5', 'right party pilaster: abacus left corner', 4.13, 6.12, 0.2, hw - 0.3, 6.09, 0.05)
P('Q6', 'right party pilaster: abacus right corner', 4.87, 6.12, 0.2, hw + 0.3, 6.09, 0.05)
P('Q7', 'left party pilaster: shaft left edge', -0.2, 5.0, 0.13, -hw - 0.14, 5.02, 0.05, "carries the lower neighbour's capital in the photo; built at this unit's level")
P('Q8', 'left party pilaster: shaft right edge', 0.17, 5.0, 0.13, -hw + 0.14, 5.02, 0.05)
for j, (yr, by, out, what) in enumerate([(6.2, EY, 0.0, 'foot of the architrave'), (6.31, EY + 0.036, 0.1, 'foot of the dentils'), (6.41, EY + 0.124, 0.1, 'top of the dentils'),
                                        (6.65, EY + 0.222, 0.28, 'soffit of the corona'), (6.72, EY + 0.273, 0.3, 'top of the corona fascia'), (6.84, EY + 0.332, 0.36, 'top of the cymatium'), (6.84, 6.98, 0.0, 'lowest wall seen over the cornice')]):
    P(f'E{j+1}', f'entablature: {what}', 2.6, yr, out, None, by, 0.03, 'a sight line, not a feature' if j == 6 else '')
mods = [300, 365, 430, 505, 575, 650, 725, 795, 870, 940, 1010, 1085, 1160, 1235, 1310, 1385]
x0 = -hw + 0.14 + 0.05; x1 = hw - 0.14 - 0.05; n = 16; mp = (x1 - x0) / n
for j, px in enumerate(mods):
    P(f'M{j+1}', f'modillion {j+1}: centre', (px - 180) / 300 + 0.065, 6.56, 0.2, x0 + (j + 0.5) * mp, EY + 0.19, 0.04, 'x of projecting parts reads 0.1-0.2 left of the model: see Error')
P('M17', 'modillion: right edge of the one read at 2.30', 2.43, 6.56, 0.2, x0 + 7.5 * mp + 0.065, EY + 0.19, 0.02, '0.13 m wide')
nd = int((x1 - x0) / 0.101); dp = (x1 - x0) / nd
for j in range(8):
    k = round(((CX + (2.3 + j * 0.1 - CX) * (1 - 0.1 / D) - X0) * S - x0) / dp - 0.2)
    P(f'D{j+1}', f'dentil: left edge ({j+1} of 8 read from x = 2.3)', 2.3 + j * 0.1, 6.36, 0.1, x0 + (k + 0.2) * dp, EY + 0.08, 0.02, 'pitch 0.10 m read')
P('E8', 'cornice: left end (meets the downpipe)', 0.3, 6.75, 0.3, -hw + 0.14, EY + 0.3, 0.08, 'hidden behind the pipe')
P('E9', 'cornice: right end with its return', 4.8, 6.75, 0.36, hw + 0.17 + 0.12 + 0.3, EY + 0.3, 0.08)
P('E10', 'end console over the right pilaster: centre', 4.46, 6.55, 0.3, hw, EY + 0.19, 0.06)
for i, (cx, b) in enumerate([(0.9, -PITCH), (2.12, 0.0), (3.32, PITCH)]):
    P(f'U{i+1}c', f'upper bay {i+1}: centre line', cx, 7.2, -0.05, b, 7.42, 0.05)
    P(f'U{i+1}l', f'upper bay {i+1}: left edge of the opening', cx - 0.375, 7.2, 0, b - 0.39, 7.35, 0.05)
    P(f'U{i+1}r', f'upper bay {i+1}: right edge of the opening', cx + 0.375, 7.2, 0, b + 0.39, 7.35, 0.05)
for i, (cx, b) in enumerate([(0.4, -1.83), (1.6, -0.61), (2.8, 0.61), (4.1, 1.83)]):
    P(f'V{i+1}c', f'upper pilaster {i+1}: centre', cx, 7.3, 0.06, b, 7.4, 0.06)
    P(f'V{i+1}p', f'upper pilaster {i+1}: top of pedestal', cx, 7.2, 0.08, b, FL2 - 0.1 + 0.42, 0.06)
    P(f'V{i+1}w', f'upper pilaster {i+1}: shaft right edge', cx + 0.1, 7.35, 0.06, b + 0.1, 7.45, 0.04)
P('V13', 'upper pedestal 3: left foot of its skirt', 2.55, 6.9, 0.1, 0.61 - 0.29, 6.72, 0.05)
P('V14', 'upper pedestal 3: left edge of the die', 2.67, 7.1, 0.08, 0.61 - 0.125, 7.1, 0.04)
P('S1', 'blade sign: top', 0.6, 6.05, 0.5, -hw + 0.33, 5.78, 0.08)
P('S2', 'blade sign: bottom', 0.6, 3.72, 0.5, -hw + 0.33, 3.59, 0.08)
P('S4', 'junction box: top left', -0.22, 3.53, 0.2, -hw - 0.175, 3.58, 0.06)
P('S5', 'junction box: bottom right', 0.13, 3.2, 0.2, -hw + 0.175, 3.25, 0.06)
P('S6', 'floodlight 1: head centre', 1.5, 3.72, 1.0, -1.63, 3.40, 0.15, 'a metre in front of the wall: large correction')
P('S7', 'floodlight 2: head centre', 4.25, 3.72, 1.0, 0.71, 3.40, 0.15)
P('S9', 'left downpipe: centre', 0.25, 5.0, 0.11, -hw + 0.2, 5.0, 0.05, 'diameter reads 0.10 m')
P('S10', 'antenna unit: centre', 0.38, 6.15, 0.3, -1.93, 6.1, 0.08)
P('S11', 'right downpipes (no. 73): centre of the pair', 5.0, 5.0, 0.15, hw + 0.45, 5.0, 0.08, 'not built')
P('S12', 'strap bracket on the right pipes', 4.95, 5.55, 0.15, hw + 0.45, 5.55, 0.08, 'not built')
os.makedirs('docs/facades', exist_ok=True)
json.dump(pts, open('tools/facades/pagoda71_points.json', 'w'), indent=1)
import statistics
dx = [p['measured'][0] - p['built'][0] for p in pts if 'not built' not in p['note']]
dy = [p['measured'][1] - p['built'][1] for p in pts if 'not built' not in p['note']]
rms = lambda a: (sum(v * v for v in a) / len(a)) ** 0.5
head = open('tools/facades/measurements_head.md').read() if os.path.exists('tools/facades/measurements_head.md') else ''
with open('docs/facades/HERO_MEASUREMENTS.md', 'w') as f:
    f.write(head)
    f.write(f'\n## The points\n\n{len(pts)} points. Residual (measured minus built) over the {len(dx)} built ones: x mean {statistics.mean(dx):+.3f} m, RMS {rms(dx):.3f} m; y mean {statistics.mean(dy):+.3f} m, RMS {rms(dy):.3f} m; worst x {max(dx, key=abs):+.2f} m, worst y {max(dy, key=abs):+.2f} m.\n\n')
    f.write('`read` is the reading on the rectified plane (x from the left party pilaster, y above the street); `measured` is corrected for the feature standing in front of the wall and moved to the unit frame (x = 0 on the middle bay); `built` is where the model has it.\n\n')
    f.write('| id | what | read x, y (m) | in front of wall (m) | measured x, y | built x, y | dx, dy | reading error (m) | note |\n|---|---|---|---|---|---|---|---|---|\n')
    for p in pts:
        f.write(f"| {p['id']} | {p['what']} | {p['read'][0]:.2f}, {p['read'][1]:.2f} | {p['out']:.2f} | {p['measured'][0]:.2f}, {p['measured'][1]:.2f} | {p['built'][0]:.2f}, {p['built'][1]:.2f} | {p['measured'][0]-p['built'][0]:+.2f}, {p['measured'][1]-p['built'][1]:+.2f} | {p['err']:.3f} | {p['note']} |\n")
print(len(pts), 'points; rms x %.3f y %.3f; worst x %.2f y %.2f' % (rms(dx), rms(dy), max(dx, key=abs), max(dy, key=abs)))
for p in sorted(pts, key=lambda p: -max(abs(p['measured'][0]-p['built'][0]), abs(p['measured'][1]-p['built'][1])))[:14]:
    print(p['id'], p['what'], p['measured'], p['built'])

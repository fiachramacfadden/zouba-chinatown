#!/usr/bin/env python3
"""Top-view lane sheet for the hero-traffic lane graph.

    python3 tools/traffic/lane_sheet.py graph.json out.jpg [x0 z0 x1 z1]

graph.json comes from `npx tsx tools/traffic/lanegraph.ts --json graph.json`. Lanes are coloured by
lane index (kerb lane first), connectors by turn, sources and sinks marked. North is up, east right
(the game frame has x pointing west, so x is mirrored).
"""
import json, sys
from PIL import Image, ImageDraw, ImageFont

g = json.load(open(sys.argv[1]))
out = sys.argv[2]
x0, z0, x1, z1 = (float(v) for v in sys.argv[3:7]) if len(sys.argv) >= 7 else (-470, -450, 400, 560)
W = 1800
S = W / (x1 - x0)
H = int((z1 - z0) * S) + 150
img = Image.new('RGB', (W, H), (24, 25, 28))
d = ImageDraw.Draw(img)
try:
    font = ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf', 22)
    small = ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf', 16)
except Exception:
    font = small = ImageFont.load_default()

def P(q):
    # east to the right: screen x grows as game x (west) falls
    return ((x1 - q[0]) * S, 150 + (z1 - q[1]) * S)

LANE = [(80, 200, 255), (255, 190, 60), (120, 230, 120), (240, 110, 200), (200, 200, 200)]
TURN = {'S': (110, 110, 120), 'L': (60, 140, 90), 'R': (150, 80, 80), 'U': (160, 160, 40)}
for t in g['tracks']:
    if t['k'] == 'conn':
        d.line([P(q) for q in t['p']], fill=TURN.get(t['turn'], (90, 90, 90)), width=1)
for t in g['tracks']:
    if t['k'] != 'lane':
        continue
    pts = [P(q) for q in t['p']]
    d.line(pts, fill=LANE[min(t['i'], 4)], width=3 if t['c'] <= 1 else 2)
    # arrow head at the end shows the direction
    if len(pts) >= 2:
        (ax, ay), (bx, by) = pts[-2], pts[-1]
        d.ellipse([bx - 2, by - 2, bx + 2, by + 2], fill=(255, 255, 255))
    if t['src']:
        x, y = pts[0]
        d.ellipse([x - 6, y - 6, x + 6, y + 6], outline=(80, 255, 80), width=3)
    if t['sink']:
        x, y = pts[-1]
        d.rectangle([x - 5, y - 5, x + 5, y + 5], outline=(255, 70, 70), width=3)
st = g['stats']
d.rectangle([0, 0, W, 140], fill=(12, 12, 14))
d.text((20, 14), 'Hero traffic lane graph (LTA kerbs + lane paint + arrows; OSM topology)', fill=(240, 240, 240), font=font)
d.text((20, 48), f"{st['roads']} ways, {st['lanes']} lanes ({st['laneKm']:.1f} lane-km), {st['conns']} junction connectors; lanes from paint on {st['markedRoads']} ways, turn arrows on {st['arrowLanes']} lanes; {st['deadEnds']} closed dead ends; problems: {len([p for p in st['problems'] if 'nowhere' in p])} lanes ending nowhere", fill=(200, 200, 200), font=small)
x = 20
for i, c in enumerate(LANE):
    d.line([(x, 92), (x + 40, 92)], fill=c, width=4)
    d.text((x + 46, 82), ['kerb lane', 'lane 2', 'lane 3', 'lane 4', 'lane 5'][i], fill=(220, 220, 220), font=small)
    x += 150
for k, c in TURN.items():
    d.line([(x, 92), (x + 40, 92)], fill=c, width=2)
    d.text((x + 46, 82), {'S': 'straight', 'L': 'left turn', 'R': 'right turn', 'U': 'U-turn'}[k], fill=(220, 220, 220), font=small)
    x += 150
d.ellipse([20, 112, 32, 124], outline=(80, 255, 80), width=3)
d.text((40, 108), 'source (edge of the OSM extract)', fill=(220, 220, 220), font=small)
d.rectangle([360, 112, 372, 124], outline=(255, 70, 70), width=3)
d.text((380, 108), 'sink', fill=(220, 220, 220), font=small)
d.text((W - 300, 108), 'north up, east right; 100 m = %d px' % int(100 * S), fill=(220, 220, 220), font=small)
img.save(out, quality=86)
print(out, img.size)

"""Builds public/data/open/cbd_towers.json: the towers of the CBD, Marina Bay and Tanjong Pagar past the edge of
chinatown_real.json, for the far skyline (src/game/skyline.ts). From an Overpass snapshot (ODbL):

  <raw>/ways.json   [out:json];way["building"](1.268,103.844,1.296,103.864);out body geom;
  <raw>/parts.json  [out:json];(way["building:part"](...);relation["building"](...););out body geom;

    python3 tools/opendata/build_cbd_towers.py <raw dir>

Keeps every building and building:part at least 40 m tall (height, else building:levels x 3.9 m) whose centre is
outside the extent of chinatown_real.json's buildings (those are already in the game). min_height becomes the
part's base. Footprints in the game frame (lib/frame.py), rounded to 0.1 m.
"""
import json, math, os, sys
sys.path.insert(0, os.path.join(os.path.dirname(__file__), 'lib'))
from frame import to_local  # noqa

RAW = sys.argv[1]
ROOT = os.path.join(os.path.dirname(__file__), '..', '..')
OUT = os.path.join(ROOT, 'public/data/open/cbd_towers.json')

real = json.load(open(os.path.join(ROOT, 'public/data/chinatown_real.json')))['buildings']
XS = [b['c'][0] for b in real]; ZS = [b['c'][1] for b in real]
EXT = (min(XS), max(XS), min(ZS), max(ZS))


def num(v):
    try:
        return float(str(v).split()[0].replace('m', ''))
    except (ValueError, TypeError):
        return None


def height(t):
    h = num(t.get('height'))
    if h is None and t.get('building:levels'):
        lv = num(t.get('building:levels'))
        h = lv * 3.9 if lv else None
    return h


def base(t):
    b = num(t.get('min_height'))
    if b is None and t.get('building:min_level'):
        lv = num(t.get('building:min_level'))
        b = lv * 3.9 if lv else None
    return b or 0.0


out, seen = [], set()
for f in ('ways.json', 'parts.json'):
    for e in json.load(open(os.path.join(RAW, f)))['elements']:
        key = e['type'] + str(e['id'])
        if key in seen:
            continue
        seen.add(key)
        t = e.get('tags', {})
        h = height(t)
        if not h or h < 40:
            continue
        g = e.get('geometry')
        if not g and e['type'] == 'relation':
            outs = [m for m in e.get('members', []) if m.get('role') == 'outer' and m.get('geometry')]
            if not outs:
                continue
            g = max(outs, key=lambda m: len(m['geometry']))['geometry']
        if not g or len(g) < 4:
            continue
        p = [list(to_local(n['lat'], n['lon'])) for n in g]
        if p[0] == p[-1]:
            p = p[:-1]
        cx = sum(q[0] for q in p) / len(p)
        cz = sum(q[1] for q in p) / len(p)
        if EXT[0] <= cx <= EXT[1] and EXT[2] <= cz <= EXT[3]:
            continue
        use = t.get('building', t.get('building:part', ''))
        kind = 'block' if use in ('residential', 'apartments', 'hotel') and h < 120 else 'office'
        out.append({'p': p, 'h': round(h, 1), 'base': round(min(base(t), h - 3), 1), 'kind': kind, 'osm': key, **({'n': t['name']} if t.get('name') else {})})

# OSM heights inside the town's extent: chinatown_real.json carries placeholder heights for some far CBD blocks
# (148 m and 155 m recur on buildings of 15-40 storeys and on a two-storey food centre), so the game takes OSM's
# height for any far skyline block that contains one of these points (singaporeWorld.ts)
fixes, seen2 = [], set()
for e in json.load(open(os.path.join(RAW, 'ways.json')))['elements']:
    key = e['type'] + str(e['id'])
    if key in seen2:
        continue
    seen2.add(key)
    t = e.get('tags', {})
    if 'building' not in t or 'building:part' in t:
        continue
    h = height(t)
    g = e.get('geometry')
    if not h or not g or len(g) < 4:
        continue
    p = [to_local(n['lat'], n['lon']) for n in g]
    cx = sum(q[0] for q in p) / len(p)
    cz = sum(q[1] for q in p) / len(p)
    if EXT[0] <= cx <= EXT[1] and EXT[2] <= cz <= EXT[3]:
        fixes.append([round(cx, 1), round(cz, 1), round(h, 1)])

doc = {
    'layer': 'cbd_towers',
    'kind': 'polygons',
    'source': 'OpenStreetMap buildings and building:parts with height or building:levels, bbox S1.268 W103.844 N1.296 E103.864, Overpass API (overpass-api.de) snapshot 2026-12-10',
    'licence': 'ODbL 1.0',
    'attribution': '(c) OpenStreetMap contributors, ODbL 1.0',
    'fetched': '2026-12-10',
    'frame': 'x = metres WEST of origin (east is -x), z = metres NORTH, y up; origin lat 1.28098 lng 103.84452 (src/game/chinatownGps.ts gpsToLocalXZ)',
    'notes': 'Only footprints whose centre lies outside the extent of chinatown_real.json buildings %s. h = roof height (m), base = min_height (m).' % [round(v) for v in EXT],
    'towers': out,
    'heights': fixes,
}
json.dump(doc, open(OUT, 'w'), separators=(',', ':'))
print(len(out), 'towers,', len(fixes), 'height points ->', OUT, os.path.getsize(OUT), 'bytes')

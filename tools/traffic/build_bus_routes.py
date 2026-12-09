#!/usr/bin/env python3
"""District bus routes: which LTA services call at which of the district's bus stops, in order.

Inputs (downloaded, not committed):
  services.min.json, stops.min.json from the sgbusdata repository (data/v1), whose stop sequences come
  from LTA DataMall BusRoutes and the LTA bus service map files (data (c) Land Transport Authority).
  Fetch: https://raw.githubusercontent.com/cheeaun/sgbusdata/main/data/v1/{services,stops}.min.json
Uses facts only (service numbers, stop order, stop names, destination names); no route geometry: the
game routes each bus between its stops on its own lane graph.
  python3 tools/traffic/build_bus_routes.py <download dir> [fetched YYYY-MM-DD]
Writes public/data/open/bus_routes.json.
"""
import json, sys, os

root = os.path.join(os.path.dirname(__file__), '..', '..', 'public', 'data', 'open')
src = sys.argv[1]
fetched = sys.argv[2] if len(sys.argv) > 2 else '2026-12-09'
services = json.load(open(os.path.join(src, 'services.min.json')))
stops_all = json.load(open(os.path.join(src, 'stops.min.json')))
local = json.load(open(os.path.join(root, 'bus_stops.json')))
xz = {it[2]: (it[0], it[1]) for it in local['items']}

routes = []
for no, s in sorted(services.items(), key=lambda kv: (len(kv[0]), kv[0])):
    for d, seq in enumerate(s['routes']):
        # runs of consecutive stops inside the district window (a route may leave and come back)
        run = []
        runs = []
        for i, code in enumerate(seq):
            if code in xz:
                run.append(code)
            elif run:
                runs.append((run, i))
                run = []
        if run:
            runs.append((run, len(seq)))
        for r, end in runs:
            if len(r) < 1:
                continue
            last = seq[-1]
            dest = stops_all.get(last, [0, 0, last])[2]
            routes.append({'no': no, 'dir': d, 'stops': r, 'dest': dest, 'name': s['name'],
                           # the stop before the run and after it (for where the bus comes from / goes)
                           'prev': seq[seq.index(r[0]) - 1] if seq.index(r[0]) > 0 else None,
                           'next': seq[end] if end < len(seq) else None})

names = {c: stops_all[c][2] for c in xz if c in stops_all}
roads = {c: stops_all[c][3] for c in xz if c in stops_all}
# where the stops just outside the district lie (to choose the entry and exit of each run)
outside = {}
for r in routes:
    for k in ('prev', 'next'):
        c = r[k]
        if c and c in stops_all:
            lng, lat = stops_all[c][0], stops_all[c][1]
            # same frame as gpsToLocalXZ (equirectangular about the origin): x west, z north
            import math
            lat0, lng0 = 1.28098, 103.84452
            x = -(lng - lng0) * 111320 * math.cos(math.radians(lat0))
            z = (lat - lat0) * 110574
            outside[c] = [round(x, 1), round(z, 1)]
out = {
    'layer': 'bus_routes',
    'source': 'LTA bus routes (service stop sequences) via the sgbusdata repository (github.com/cheeaun/sgbusdata, data/v1), '
              'data from LTA DataMall BusRoutes / LTA bus service map files',
    'licence': 'LTA DataMall Terms of Use (data (c) Land Transport Authority); facts only, no geometry',
    'attribution': 'Bus data (c) LTA, via LTA DataMall',
    'fetched': fetched,
    'frame': local['frame'],
    'fields': ['no', 'dir', 'stops (district stop codes in order)', 'dest', 'prev / next stop outside the district'],
    'stopNames': names,
    'stopRoads': roads,
    'outside': outside,
    'routes': routes,
}
json.dump(out, open(os.path.join(root, 'bus_routes.json'), 'w'), separators=(',', ':'))
print(len(routes), 'route runs;', len({r['no'] for r in routes}), 'services;', sum(len(r['stops']) for r in routes), 'stop calls')

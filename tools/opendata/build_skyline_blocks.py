"""Skyline corrections layer (public/data/open/skyline_blocks.json).

The footprints and storey counts the game needs to put the Chinatown skyline at its real height:
the HDB blocks of Chinatown Complex, Kreta Ayer, Hong Lim, Tanjong Pagar Plaza and The Pinnacle@Duxton
(whole footprints, including the parts outside the usual window), plus a few OpenStreetMap heights
for non-HDB buildings that the old building extract got wrong (DATA_AUDIT.md section 4).

Same frame and conventions as build_extra_layers.py. No Google data of any kind.

Run:
  python -I tools/opendata/build_skyline_blocks.py <raw_dir> public/data/open
Raw inputs:
  <raw>/dgs/hdb_existing_building.geojson   data.gov.sg d_16b157c52ed637edd6ba1232e026258d (SODL)
  <raw>/dgs/hdb_property_info.geojson       data.gov.sg d_17f5382f26140b1fdae0ba2ef6239d2f (SODL; CSV)
  <raw>/osm2/osm_buildings_2026-12-05.json  Overpass snapshot (ODbL)
  <raw>/osm2/osm_way_326926558_ppc_slab.json, osm_way_44414589_ppc.json
                                            https://api.openstreetmap.org/api/0.6/way/<id>/full.json (ODbL)
"""
import collections, csv, json, os, sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(HERE, 'lib'))
from frame import to_local, ORIGIN_LAT, ORIGIN_LNG  # noqa: E402

RAW, OUT = sys.argv[1], sys.argv[2]
FETCHED = '2026-12-08'

# (block, HDB street code, postal code) for every block the game corrects or adds. The postal code picks
# the right footprint where a block number repeats in the same district.
BLOCKS = [
    ('335', 'SMITH ST', '050335'), ('335A', 'SMITH ST', '051335'), ('335B', 'SMITH ST', '052335'),
    ('334', 'KRETA AYER RD', '080334'), ('333', 'KRETA AYER RD', '080333'), ('5', 'BANDA ST', '050005'), ('4', 'SAGO LANE', '050004'),
    ('531', 'UPP CROSS ST', '050531'), ('531A', 'UPP CROSS ST', '051531'), ('532', 'UPP CROSS ST', '050532'), ('533', 'UPP CROSS ST', '050533'),
    ('533A', 'UPP CROSS ST', '051533'), ('535', 'UPP CROSS ST', '050535'), ('536', 'UPP CROSS ST', '050536'), ('538', 'UPP CROSS ST', '050538'),
    ('1', 'TG PAGAR PLAZA', '082001'), ('5', 'TG PAGAR PLAZA', '081005'), ('6', 'TG PAGAR PLAZA', '081006'), ('7', 'TG PAGAR PLAZA', '081007'), ('8', 'TG PAGAR PLAZA', '080008'),
    ('1A', 'CANTONMENT RD', '085101'), ('1B', 'CANTONMENT RD', '085201'), ('1C', 'CANTONMENT RD', '085301'), ('1D', 'CANTONMENT RD', '085401'),
    ('1E', 'CANTONMENT RD', '085501'), ('1F', 'CANTONMENT RD', '085601'), ('1G', 'CANTONMENT RD', '085701'),
]

# OSM heights for non-HDB buildings the old extract had wrong (way id -> what the game uses)
OSM_FIX = {
    172025312: ('Cecil Court, 138 Cecil St', 'height=56'),
    171995560: ('158 Cecil Street', 'building:levels=14'),
    117058629: ('MND Building (Annexe B), 7 Maxwell Rd', 'building:levels=5'),
    125836967: ('Hong Lim Market and Food Centre, 531A Upper Cross St', 'height=16'),
    44414589: ("People's Park Complex podium", 'height=25'),
}


def ring_of(coords):
    r = [to_local(lat, lng) for lng, lat in coords]
    if len(r) > 1 and r[0] == r[-1]:
        r = r[:-1]
    return [list(p) for p in r]


def main():
    prop = {}
    with open(os.path.join(RAW, 'dgs', 'hdb_property_info.geojson'), encoding='utf-8-sig') as f:
        for row in csv.DictReader(f):
            prop[(row['blk_no'], row['street'])] = row
    geo = json.load(open(os.path.join(RAW, 'dgs', 'hdb_existing_building.geojson')))
    items = []
    for blk, st, postal in BLOCKS:
        pr = prop.get((blk, st))
        if not pr:
            raise SystemExit('no property row for %s %s' % (blk, st))
        feats = [g for g in geo['features'] if g['properties']['BLK_NO'] == blk and g['properties']['POSTAL_COD'] == postal]
        parts = []
        for g in feats:
            gm = g['geometry']
            polys = [gm['coordinates']] if gm['type'] == 'Polygon' else gm['coordinates']
            for poly in polys:
                r = ring_of(poly[0])
                parts.append(r)
        if not parts:
            raise SystemExit('no footprint for %s %s' % (blk, st))
        uses = [k for k in ('residential', 'commercial', 'market_hawker', 'miscellaneous', 'multistorey_carpark') if pr[k] == 'Y']
        items.append(collections.OrderedDict([
            ('blk', blk), ('street', st), ('postal', postal), ('storeys', int(pr['max_floor_lvl'])), ('year', int(pr['year_completed'])),
            ('uses', uses), ('p', parts)]))

    osm = []
    snap = json.load(open(os.path.join(RAW, 'osm2', 'osm_buildings_2026-12-05.json')))
    by_id = {e['id']: e for e in snap['elements']}
    for wid, (name, tag) in OSM_FIX.items():
        e = by_id.get(wid)
        k, v = tag.split('=')
        if e is not None and e.get('tags', {}).get(k) != v:
            raise SystemExit('OSM way %d: %s is %r, expected %s' % (wid, k, e.get('tags', {}).get(k), v))
        osm.append(collections.OrderedDict([('way', wid), ('name', name), ('tag', tag)]))
    # People's Park Complex slab: OSM building:part (way 326926558) outline and height
    full = json.load(open(os.path.join(RAW, 'osm2', 'osm_way_326926558_ppc_slab.json')))
    nodes = {e['id']: e for e in full['elements'] if e['type'] == 'node'}
    way = [e for e in full['elements'] if e['type'] == 'way'][0]
    slab = [list(to_local(nodes[n]['lat'], nodes[n]['lon'])) for n in way['nodes']]
    if slab[0] == slab[-1]:
        slab = slab[:-1]
    t = way['tags']
    ppc = collections.OrderedDict([('way', way['id']), ('p', slab), ('height', float(t['height'])),
                                   ('levels', int(t['building:levels'])), ('minLevel', int(t['building:min_level'])),
                                   ('colour', t.get('building:colour')), ('roofColour', t.get('roof:colour'))])

    out = collections.OrderedDict()
    out['layer'] = 'skyline_blocks'
    out['kind'] = 'polygon'
    out['source'] = ('data.gov.sg HDB Existing Building (https://data.gov.sg/datasets/d_16b157c52ed637edd6ba1232e026258d/view) joined '
                     '(block + street) to HDB Property Information (https://data.gov.sg/datasets/d_17f5382f26140b1fdae0ba2ef6239d2f/view); '
                     "OpenStreetMap heights and the People's Park Complex slab outline (way 326926558)")
    out['licence'] = 'HDB rows: Singapore Open Data Licence v1.0; osm and ppcSlab: ODbL 1.0'
    out['attribution'] = ('Contains information from HDB Existing Building and HDB Property Information accessed on 2026-12-06 from data.gov.sg, '
                          'made available under the terms of the Singapore Open Data Licence version 1.0. (c) OpenStreetMap contributors, ODbL 1.0')
    out['fetched'] = FETCHED
    out['frame'] = 'x = metres WEST of origin (east is -x), z = metres NORTH, y up; origin lat %.5f lng %.5f (src/game/chinatownGps.ts gpsToLocalXZ)' % (ORIGIN_LAT, ORIGIN_LNG)
    out['notes'] = ['storeys = HDB max_floor_lvl. p = every footprint part of the block, not clipped to the window.',
                    'osm = OSM tags the game uses for heights of non-HDB buildings (snapshot 2026-12-05).']
    out['count'] = len(items)
    out['items'] = items
    out['osm'] = osm
    out['ppcSlab'] = ppc
    with open(os.path.join(OUT, 'skyline_blocks.json'), 'w') as f:
        json.dump(out, f, ensure_ascii=False, separators=(',', ':'))
    print('skyline_blocks.json', len(items), 'blocks;', 'ppc slab', len(slab), 'points')


if __name__ == '__main__':
    main()

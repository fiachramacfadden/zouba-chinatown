"""Second batch of open-data layers for Chinatown (December 2026 gap audit).

Same conventions as the first batch (public/data/open/SOURCES.md): game frame x = metres WEST,
z = metres NORTH, origin lat 1.28098 lng 103.84452; window x -560..420, z -540..670; coordinates
rounded to 0.1 m; point layers are `fields` + `items` arrays; lines `items[i].p`; polygons
`items[i].p = [outer, *holes]` with open rings. Every file carries source, licence, attribution
and fetched.

Run (needs shapely, pyshp, pyproj):
  RAW=<raw dir> python -I tools/opendata/build_extra_layers.py <raw_dir> public/data/open
Raw inputs, fetched with tools/opendata/dgs_download.sh (data.gov.sg ids in datasets.txt),
LTA DataMall static zips (unzipped to <raw>/dm3/x/<name>/...), Overpass (<raw>/osm2/), and the
GEDTM30 window (<raw>/gedtm30/gedtm30_v1.2_chinatown_window.json).
"""
import collections, csv, glob, json, math, os, re, sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(HERE, 'lib'))
from frame import to_local, in_window, XMIN, XMAX, ZMIN, ZMAX, ORIGIN_LAT, ORIGIN_LNG  # noqa: E402
from svy import svy_to_ll  # noqa: E402
import shapefile  # noqa: E402
from shapely.geometry import LineString, Polygon, Point, box  # noqa: E402

RAW, OUT = sys.argv[1], sys.argv[2]
FETCHED = '2026-12-08'
WIN = box(XMIN, ZMIN, XMAX, ZMAX)
SODL = 'Singapore Open Data Licence v1.0'
ATTR_DGS = 'Contains information from {ds} accessed on ' + FETCHED + ' from data.gov.sg, made available under the terms of the Singapore Open Data Licence version 1.0'
ATTR_DM = 'Contains information from LTA DataMall ({ds}) accessed on ' + FETCHED + ', made available under the terms of the Singapore Open Data Licence version 1.0'
ATTR_OSM = '(c) OpenStreetMap contributors, ODbL 1.0'
STATS = collections.OrderedDict()


def dgs_url(i):
    return 'https://data.gov.sg/datasets/%s/view' % i


def r1(v):
    return round(float(v), 1)


def meta(layer, kind, source, licence, attribution, fields=None, notes=None):
    m = collections.OrderedDict()
    m['layer'] = layer
    m['kind'] = kind
    m['source'] = source
    m['licence'] = licence
    m['attribution'] = attribution
    m['fetched'] = FETCHED
    m['frame'] = 'x = metres WEST of origin (east is -x), z = metres NORTH, y up; origin lat %.5f lng %.5f (src/game/chinatownGps.ts gpsToLocalXZ)' % (ORIGIN_LAT, ORIGIN_LNG)
    m['window'] = [XMIN, ZMIN, XMAX, ZMAX]
    if fields:
        m['fields'] = fields
    if notes:
        m['notes'] = notes
    return m


def write(name, m, items=None, extra=None):
    if items is not None:
        if not items:
            print('%-28s EMPTY, not written' % name)
            STATS[name] = (0, 0, m['source'], m['licence'])
            return
        m['count'] = len(items)
    if extra:
        m.update(extra)
    if items is not None:
        m['items'] = items
    path = os.path.join(OUT, name + '.json')
    with open(path, 'w') as f:
        json.dump(m, f, ensure_ascii=False, separators=(',', ':'))
    STATS[name] = (len(items) if items is not None else '-', os.path.getsize(path), m['source'], m['licence'])
    print('%-28s %6s items %8d bytes' % (name, len(items) if items is not None else '-', os.path.getsize(path)))


def clip_line(pts, simplify=0.05):
    if len(pts) < 2:
        return []
    g = LineString(pts)
    if not g.intersects(WIN):
        return []
    g = g.intersection(WIN)
    if simplify:
        g = g.simplify(simplify)
    out = []
    for gg in getattr(g, 'geoms', [g]):
        if gg.geom_type == 'LineString' and gg.length >= 0.05:
            out.append([[r1(x), r1(z)] for x, z in gg.coords])
    return out


def clip_poly(rings, simplify=0.05, win=WIN):
    if len(rings[0]) < 3:
        return []
    try:
        g = Polygon(rings[0], rings[1:]).buffer(0)
    except Exception:
        return []
    if not g.intersects(win):
        return []
    g = g.intersection(win)
    if simplify:
        g = g.simplify(simplify, preserve_topology=True)
    out = []
    for gg in getattr(g, 'geoms', [g]):
        if gg.geom_type != 'Polygon' or gg.area < 0.2:
            continue
        rs = [gg.exterior] + list(gg.interiors)
        out.append([[[r1(x), r1(z)] for x, z in list(r.coords)[:-1]] for r in rs])
    return out


def gj(name):
    """data.gov.sg GeoJSON; KML-derived files keep their attributes in an HTML table in Description."""
    with open(os.path.join(RAW, 'dgs2', name)) as f:
        feats = json.load(f)['features']
    for ft in feats:
        p = ft.get('properties') or {}
        d = p.get('Description')
        if isinstance(d, str) and '<th>' in d:
            ft['properties'] = {k: (v.strip() or None) for k, v in re.findall(r'<th>([^<]+)</th>\s*<td>([^<]*)</td>', d)}
    return feats


def gj_point(f):
    g = f.get('geometry')
    if not g or g['type'] != 'Point':
        return None
    ln, la = g['coordinates'][:2]
    return to_local(la, ln)


def gj_polys(f):
    g = f.get('geometry')
    if not g:
        return []
    polys = [g['coordinates']] if g['type'] == 'Polygon' else g['coordinates'] if g['type'] == 'MultiPolygon' else []
    out = []
    for rings in polys:
        lr = [[to_local(c[1], c[0]) for c in r] for r in rings]
        out += clip_poly(lr)
    return out


def clean(s):
    if s is None:
        return None
    s = str(s)
    if any(m in s for m in ('\u00e2\u20ac', '\u00c3')):
        try:  # UTF-8 text that was decoded as cp1252 once (seen in the STB file)
            s = s.encode('cp1252').decode('utf-8')
        except (UnicodeEncodeError, UnicodeDecodeError):
            pass
    s = re.sub(r'<[^>]+>', ' ', s)
    s = s.replace('&nbsp;', ' ').replace('&amp;', '&').replace('&#39;', "'").replace('&quot;', '"')
    s = re.sub(r'\s+', ' ', s).strip()
    return s or None


def shp_iter(name):
    shp = glob.glob(os.path.join(RAW, 'dm3', 'x', name, '**', '*.shp'), recursive=True)[0]
    r = shapefile.Reader(shp, encodingErrors='replace')
    for sr in r.iterShapeRecords():
        if sr.shape.shapeType == 0 or not sr.shape.points:
            continue
        yield sr.shape, sr.record.as_dict()


def parts(shp):
    idx = list(shp.parts) + [len(shp.points)]
    return [shp.points[idx[i]:idx[i + 1]] for i in range(len(shp.parts))]


# ======================= Census 2020 by subzone =======================

AGE_BANDS = ['0_4', '5_9', '10_14', '15_19', '20_24', '25_29', '30_34', '35_39', '40_44', '45_49', '50_54', '55_59', '60_64', '65_69', '70_74', '75_79', '80_84', '85_89', '90andOver']


def num(v):
    v = (v or '').strip().replace(',', '')
    return 0 if v in ('-', '', 'na') else int(float(v))


def build_census():
    eth = {r['Number'].strip(): r for r in csv.DictReader(open(os.path.join(RAW, 'dgs2', 'census2020_subzone_ethnic_sex.csv'), encoding='utf-8-sig'))}
    age = {r['Number'].strip(): r for r in csv.DictReader(open(os.path.join(RAW, 'dgs2', 'census2020_subzone_age_sex.csv'), encoding='utf-8-sig'))}

    def rec(key):
        e, a = eth[key], age[key]
        return {
            'total': num(e['Total_Total']),
            'male': num(e['Total_Males']), 'female': num(e['Total_Females']),
            'ethnic': {k.lower(): num(e[k + '_Total']) for k in ('Chinese', 'Malays', 'Indians', 'Others')},
            'ethnicBySex': {k.lower(): [num(e[k + '_Males']), num(e[k + '_Females'])] for k in ('Chinese', 'Malays', 'Indians', 'Others')},
            'age5': [num(a['Total_' + b]) for b in AGE_BANDS],
            'age5Male': [num(a['Males_' + b]) for b in AGE_BANDS],
            'age5Female': [num(a['Females_' + b]) for b in AGE_BANDS],
        }

    def shares(r):
        t = max(1, sum(r['ethnic'].values()))
        a = r['age5']
        ta = max(1, sum(a))
        band = lambda i, j: round(100 * sum(a[i:j]) / ta, 1)
        # median age by linear interpolation inside the 5-year band
        half, acc, med = ta / 2, 0, None
        for i, v in enumerate(a):
            if acc + v >= half and v:
                med = round(5 * i + 5 * (half - acc) / v, 1)
                break
            acc += v
        return {
            'ethnicPct': {k: round(100 * v / t, 1) for k, v in r['ethnic'].items()},
            'sexPct': {'male': round(100 * r['male'] / max(1, r['male'] + r['female']), 1), 'female': round(100 * r['female'] / max(1, r['male'] + r['female']), 1)},
            'agePct': {'0-14': band(0, 3), '15-24': band(3, 5), '25-44': band(5, 9), '45-64': band(9, 13), '65+': band(13, 19)},
            'medianAgeApprox': med,
        }

    def merge(keys):
        out = None
        for k in keys:
            r = rec(k)
            if out is None:
                out = json.loads(json.dumps(r))
                continue
            for f in ('total', 'male', 'female'):
                out[f] += r[f]
            for k2 in out['ethnic']:
                out['ethnic'][k2] += r['ethnic'][k2]
                out['ethnicBySex'][k2] = [out['ethnicBySex'][k2][i] + r['ethnicBySex'][k2][i] for i in (0, 1)]
            for f in ('age5', 'age5Male', 'age5Female'):
                out[f] = [x + y for x, y in zip(out[f], r[f])]
        return out

    # subzone polygons (MP2019, the boundaries Census 2020 is tabulated on)
    zones = []
    for f in gj('ura_mp19_subzone.geojson'):
        p = f['properties']
        polys = gj_polys(f)
        if not polys:
            continue
        name = p['SUBZONE_N'].title().replace("'S", "'s")
        key = {'Pearl\'s Hill': "Pearl's Hill", "People's Park": "People's Park"}.get(name, name)
        if key not in eth:
            # census spelling differences
            alt = [k for k in eth if k.lower() == key.lower()]
            key = alt[0] if alt else None
        z = {'name': name, 'code': p['SUBZONE_C'], 'planningArea': p['PLN_AREA_N'].title(), 'conservationArea': p.get('CA_IND') == 'Y', 'p': polys}
        if key:
            r = rec(key)
            z.update(r)
            if r['total'] >= 200:
                z.update(shares(r))
        zones.append(z)

    core_keys = ['Chinatown', "Pearl's Hill", "People's Park", 'China Square']
    core = merge(core_keys)
    sg = rec('Total')
    out = meta('census2020_chinatown', 'table+polygons',
               'data.gov.sg SingStat Census of Population 2020: Resident Population by Planning Area/Subzone of Residence, Ethnic Group and Sex (%s) and ... Age Group and Sex (%s); subzone polygons from URA Master Plan 2019 Subzone Boundary (No Sea) (%s)' % (dgs_url('d_e7ae90176a68945837ad67892b898466'), dgs_url('d_d95ae740c0f8961a0b10435836660ce0'), dgs_url('d_8594ae9ff96d0c708bc2af633048edfb')),
               SODL,
               ATTR_DGS.format(ds='Singapore Department of Statistics Census of Population 2020 and URA Master Plan 2019 Subzone Boundary'),
               notes=['Residents only (citizens and permanent residents) counted where they LIVE, in June 2020. Not visitors, tourists, office workers or non-resident workers, who are most of the daytime crowd in Chinatown.',
                      'Counts are rounded by SingStat to the nearest 10; "-" (nil or under 5) reads as 0.',
                      'age5 = 19 five-year bands 0-4 .. 85-89, 90+. ethnic keys follow SingStat: chinese, malays, indians, others.',
                      'Subzone polygons are clipped to the window; zones with fewer than 200 residents carry counts but no percentage summary.'])
    write('census2020_chinatown', out, items=zones, extra={
        'chinatownCore': dict(label='Chinatown core: Outram planning area (Chinatown, Pearl\'s Hill, People\'s Park, China Square subzones)', **core, **shares(core)),
        'chinatownSubzone': dict(label='Chinatown subzone only', **rec('Chinatown'), **shares(rec('Chinatown'))),
        'singapore': dict(label='Singapore, all residents', **sg, **shares(sg)),
    })
    return core, shares(core), shares(rec('Chinatown')), shares(sg)


# ======================= Hawker centres and markets (NEA) =======================

def build_hawkers():
    lst = collections.OrderedDict()
    for r in csv.DictReader(open(os.path.join(RAW, 'dgs2', 'nea_gov_markets_hawker_list.csv'), encoding='utf-8-sig')):
        m = re.search(r'S\((\d{6})\)', r['location_of_centre'])
        if m:
            lst[m.group(1)] = r
    mfc = {}
    for f in gj('nea_market_food_centre.geojson'):
        p = f['properties']
        pc = str(p.get('POSTAL_CODE') or '').zfill(6)
        mfc[pc] = p
    items = []
    for f in gj('nea_hawker_centres.geojson'):
        xz = gj_point(f)
        if not xz or not in_window(*xz):
            continue
        p = f['properties']
        pc = str(p.get('ADDRESSPOSTALCODE') or '').zfill(6)
        l = lst.get(pc, {})
        m = mfc.get(pc, {})
        total = num(l.get('no_of_stalls')) or (m.get('TOTAL_STALLS') or 0)
        cooked = num(l.get('no_of_cooked_food_stalls')) or (m.get('CF_STALLS') or p.get('NUMBER_OF_COOKED_FOOD_STALLS') or 0)
        market = num(l.get('no_of_mkt_produce_stalls')) or (m.get('MP_STALLS') or 0)
        items.append([xz[0], xz[1], clean(l.get('name_of_centre')) or clean(p['NAME']), clean(p['NAME']), clean(p.get('ADDRESS_MYENV')), pc,
                      l.get('type_of_centre') or m.get('TYPE'), l.get('owner') or m.get('OWNER'), total, cooked, market,
                      p.get('EST_ORIGINAL_COMPLETION_DATE'), clean(p.get('DESCRIPTION')), p.get('HUP_COMPLETION_DATE')])
    m = meta('hawker_centres', 'points',
             'data.gov.sg NEA Hawker Centres (%s), NEA Market and Food Centre (%s) and List of Government Markets Hawker Centres (%s), joined on postal code' % (dgs_url('d_4a086da0a5553be1d89383cd90d07ecd'), dgs_url('d_a57a245b3cf3ec76ad36d55393a16e97'), dgs_url('d_68a42f09f350881996d83f9cd73ab02f')),
             SODL, ATTR_DGS.format(ds='NEA Hawker Centres, NEA Market and Food Centre and List of Government Markets Hawker Centres'),
             fields=['x', 'z', 'name', 'neaName', 'address', 'postal', 'type', 'owner', 'stalls', 'cookedFoodStalls', 'marketStalls', 'built', 'upgrade', 'hupCompleted'],
             notes=['type: HC = hawker centre, MHC = market and hawker centre, MK = market only.', 'Stall counts are NEA figures (all stalls, including vacant or closed ones). Photo URLs in the source were not kept.'])
    write('hawker_centres', m, items)


# ======================= NHB historic sites, monuments; STB attractions =======================

def build_heritage():
    items = []
    for fn, kind in (('nhb_monuments.geojson', 'national_monument'), ('nhb_historic_sites.geojson', 'historic_site')):
        for f in gj(fn):
            xz = gj_point(f)
            if not xz or not in_window(*xz):
                continue
            p = f['properties']
            addr = ' '.join(x for x in [clean(p.get('ADDRESSBLOCKHOUSENUMBER')), clean(p.get('ADDRESSSTREETNAME'))] if x) or clean(p.get('ADDRESSBUILDINGNAME'))
            items.append([xz[0], xz[1], kind, clean(p['NAME']), clean(p.get('DESCRIPTION')), addr, clean(p.get('HYPERLINK')), 'exact'])
    # STB rounds latitude to 3 decimals (about 110 m steps), so snap each attraction to the NHB point
    # or OSM POI of the same place when one is near; otherwise flag the position as coarse.
    pois = []
    try:
        for q in json.load(open(os.path.join(RAW, '..', 'pois_snapshot.json'))):
            if q.get('name'):
                pois.append((q['x'], q['z'], q['name'].lower()))
    except FileNotFoundError:
        pass
    words = lambda t: {w for w in re.findall(r'[a-z]{4,}', (t or '').lower()) if w not in ('singapore', 'temple', 'museum', 'chinatown', 'street', 'places', 'interest')}
    for f in gj('stb_tourist_attractions.geojson'):
        p = f['properties']
        try:
            xz = to_local(float(p['LATITUDE']), float(p['LONGTITUDE']))
        except (TypeError, ValueError, KeyError):
            xz = gj_point(f)
        if not xz or not in_window(*xz):
            continue
        name = clean((p.get('PAGETITLE') or '').split(':')[0]) or clean(p.get('META_DESCRIPTION'))
        wn = words(name)
        need = max(1, min(2, len(wn)))
        cands = [(len(wn & words(r[3])), -math.hypot(r[0] - xz[0], r[1] - xz[1]), (r[0], r[1]), 'nhb') for r in items]
        cands += [(len(wn & words(qn)), -math.hypot(qx - xz[0], qz - xz[1]), (qx, qz), 'osm') for qx, qz, qn in pois]
        cands = [c for c in cands if c[0] >= need and -c[1] < 130]
        best, pos = None, 'coarse'
        if cands:
            c = max(cands)
            best, pos = c[2], c[3]
        if best:
            xz = best
        items.append([xz[0], xz[1], 'attraction', name, clean(p.get('OVERVIEW')), clean(p.get('ADDRESS')), clean(p.get('URL_PATH')), pos])
    items.sort(key=lambda r: (r[2], r[3] or ''))
    m = meta('heritage_sites', 'points',
             'data.gov.sg NHB Monuments (%s), NHB Historic Sites (%s), STB Tourist Attractions (%s)' % (dgs_url('d_b29c230ec6b609e29ed42f71ca9a8767'), dgs_url('d_31e16b12809e66673e90d8b04fdee1b2'), dgs_url('d_0f2f47515425404e6c9d2a040dd87354')),
             SODL, ATTR_DGS.format(ds='National Heritage Board Monuments and Historic Sites, and Singapore Tourism Board Tourist Attractions'),
             fields=['x', 'z', 'kind', 'name', 'description', 'address', 'url', 'pos'],
             notes=['kind: national_monument (gazetted), historic_site (NHB marker sites), attraction (STB list).', 'Descriptions are the agencies\' own text, shipped under the Open Data Licence with the attribution above. Photo URLs, photo credits and image alt text were dropped: the photos are not covered.', 'pos: exact = agency address point; nhb / osm = STB attraction snapped to the NHB point or OSM POI of the same place (STB rounds latitude to 3 decimals, about 110 m); coarse = STB point as published, up to about 60 m off.'])
    write('heritage_sites', m, items)


# ======================= Hotels, police, community, Wi-Fi =======================

def build_civic():
    items = []
    for f in gj('hotels.geojson'):
        xz = gj_point(f)
        if not xz or not in_window(*xz):
            continue
        p = f['properties']
        # Repo naming policy: one small hotel (postal 088387) is left out of the shipped layer.
        if str(p.get('POSTALCODE') or '').zfill(6) == '088387':
            continue
        # KEEPERNAME (a person) and HYPERLINK (an e-mail address) are deliberately not kept.
        items.append([xz[0], xz[1], 'hotel', clean(p.get('NAME')), str(p.get('POSTALCODE') or '').zfill(6), num(str(p.get('TOTALROOMS') or ''))])
    for f in gj('spf_establishments.geojson'):
        xz = gj_point(f)
        if not xz or not in_window(*xz):
            continue
        p = f['properties']
        items.append([xz[0], xz[1], 'police', clean(p.get('DEPARTMENT')), str(p.get('POSTAL_CODE') or '').zfill(6), None])
    for f in gj('pa_community_clubs.geojson'):
        xz = gj_point(f)
        if not xz or not in_window(*xz):
            continue
        p = f['properties']
        items.append([xz[0], xz[1], 'community_club', clean(p.get('NAME')), str(p.get('ADDRESSPOSTALCODE') or '').zfill(6), None])
    for f in gj('imda_wireless_hotspots.geojson'):
        xz = gj_point(f)
        if not xz or not in_window(*xz):
            continue
        p = f['properties']
        items.append([xz[0], xz[1], 'wifi', clean(p.get('LOCATION_NAME')), str(p.get('POSTAL_CODE') or '').zfill(6), None])
    m = meta('civic_points', 'points',
             'data.gov.sg Hotels Licensing Board Hotels (%s), SPF Establishments (%s), PA Community Clubs (%s), IMDA Wireless@SG Hotspots (%s)' % (dgs_url('d_654e22f14e5bb817423f0e0c9ac4f632'), dgs_url('d_c69e6d27d72f765fabfbeea362299378'), dgs_url('d_f706de1427279e61fe41e89e24d440fa'), dgs_url('d_d8644084f8b54f851a1acbb2f04d5089')),
             SODL, ATTR_DGS.format(ds='Hotels Licensing Board Hotels, Singapore Police Force Establishments, People\'s Association Community Clubs and IMDA Wireless Hotspots'),
             fields=['x', 'z', 'kind', 'name', 'postal', 'rooms'],
             notes=['kind: hotel (licensed hotels, with room count), police, community_club, wifi (Wireless@SG hotspot sites).', 'Personal data in the hotel source (the licensed keeper\'s name and a contact e-mail) was not kept.'])
    write('civic_points', m, items)


# ======================= URA historic district core =======================

def build_ura_extra():
    items = []
    for f in gj('ura_mp25_historic_district_core.geojson'):
        for p in gj_polys(f):
            items.append({'name': clean(f['properties'].get('NAME')), 'p': p})
    m = meta('historic_district_core', 'polygons',
             'data.gov.sg URA Master Plan 2025 SDCP Historic District Core Area layer (%s)' % dgs_url('d_cdd6d4f2f84d2e082e5db14b415ad830'),
             SODL, ATTR_DGS.format(ds='URA Master Plan 2025 SDCP Historic District Core Area layer'),
             notes=['The Kreta Ayer core of the Chinatown Historic District, where URA conservation rules are strictest.'])
    write('historic_district_core', m, items)


# ======================= LTA DataMall: cycling paths, ERP gantry, detector loops =======================

def build_lta_extra():
    items = []
    for shp, rec in shp_iter('CyclingPath_Oct2026'):
        for part in parts(shp):
            pts = [to_local(*svy_to_ll(e, n)) for e, n in part]
            for l in clip_line(pts):
                items.append({'w': rec.get('WIDTH'), 'shared': rec.get('IS_SHARING') == 'Y', 'mat': rec.get('TYP_MATERI') or None, 'p': l})
    m = meta('cycling_paths', 'lines',
             'LTA DataMall static geospatial CyclingPath (https://datamall.lta.gov.sg/content/dam/datamall/datasets/Geospatial/CyclingPath_Oct2026.zip), SVY21 -> WGS84 via pyproj EPSG:3414',
             SODL, ATTR_DM.format(ds='Cycling Path'),
             notes=['w = path width (m); shared = shared with pedestrians; mat = LTA surface material code (e.g. CHSCS).'])
    write('cycling_paths', m, items)

    items = []
    for shp, rec in shp_iter('ERPGantry_Sep2026'):
        for part in parts(shp):
            pts = [to_local(*svy_to_ll(e, n)) for e, n in part]
            for l in clip_line(pts):
                items.append({'type': rec.get('TYP_CD'), 'minHeight': rec.get('MIN_HT_NUM'), 'p': l})
    m = meta('erp_gantries', 'lines',
             'LTA DataMall static geospatial ERPGantry (https://datamall.lta.gov.sg/content/dam/datamall/datasets/Geospatial/ERPGantry_Sep2026.zip), SVY21 -> WGS84 via pyproj EPSG:3414',
             SODL, ATTR_DM.format(ds='ERP Gantry'),
             notes=['Line across the carriageway where the gantry stands. minHeight = clearance (m).'])
    write('erp_gantries', m, items)

    items = []
    for shp, rec in shp_iter('DetectorLoop_Sep2026'):
        rings = [[to_local(*svy_to_ll(e, n)) for e, n in part] for part in parts(shp)]
        for p in clip_poly(rings):
            items.append({'p': p})
    m = meta('detector_loops', 'polygons',
             'LTA DataMall static geospatial DetectorLoop (https://datamall.lta.gov.sg/content/dam/datamall/datasets/Geospatial/DetectorLoop_Sep2026.zip), SVY21 -> WGS84 via pyproj EPSG:3414',
             SODL, ATTR_DM.format(ds='Detector Loop'),
             notes=['Inductive vehicle-detector loops cut into the road surface near signals: the sealed saw-cut rectangles visible in the asphalt behind stop lines.'])
    write('detector_loops', m, items)


# ======================= Climate normals (SingStat / MSS Changi) =======================

def build_climate():
    rows = list(csv.reader(open(os.path.join(RAW, 'dgs2', 'singstat_climate_monthly.csv'), encoding='utf-8-sig')))
    head = rows[0][1:]
    months = [(int(h[:4]), h[4:]) for h in head]
    names = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
    key = {'Air Temperature Means Daily Maximum': 'tMaxC', 'Air Temperature Means Daily Minimum': 'tMinC', 'Total Rainfall': 'rainMm',
           'Number Of Rainy Days': 'rainDays', 'Bright Sunshine Daily Mean': 'sunshineHours', '24 Hours Mean Relative Humidity': 'rhPct',
           'Minimum Relative Humidity': 'rhMinPct', 'Highest Daily Rainfall Total': 'maxDailyRainMm'}
    years = sorted({y for y, _ in months})
    span = [y for y in years if 1991 <= y <= 2020] or years
    out = {}
    for r in rows[1:]:
        k = key.get(r[0].strip())
        if not k:
            continue
        per = collections.defaultdict(list)
        for (y, mo), v in zip(months, r[1:]):
            if y in span and v not in ('', 'na', '-'):
                per[mo].append(float(v))
        out[k] = [round(sum(per[n]) / len(per[n]), 1) if per[n] else None for n in names]
    m = meta('climate_normals', 'table',
             'data.gov.sg SingStat "Air Temperature And Sunshine, Relative Humidity And Rainfall, Monthly" (%s), Meteorological Service Singapore observations at Changi climate station' % dgs_url('d_1744ca68dc7ed37221b17c441042405e'),
             SODL, ATTR_DGS.format(ds='Singapore Department of Statistics Air Temperature And Sunshine, Relative Humidity And Rainfall, Monthly'),
             notes=['Monthly means over %d-%d computed here from the monthly series (the WMO 1991-2020 normal period when the series covers it). Changi is about 17 km east of Chinatown; the city centre runs about 0.5-1 C warmer at night (urban heat island).' % (span[0], span[-1]),
                    'Use for a typical-weather fallback and for seasonal colour (wet NE monsoon Nov-Jan, drier Feb, inter-monsoon thunderstorms Apr-May and Oct-Nov).'])
    write('climate_normals', m, None, extra={'months': names, 'period': [span[0], span[-1]], **out})


# ======================= Terrain: GEDTM30 bare-earth + anchors =======================

def build_terrain():
    p = os.path.join(RAW, 'gedtm30', 'gedtm30_v1.2_chinatown_window.json')
    if not os.path.exists(p):
        print('terrain: no GEDTM30 window, skipped')
        return
    d = json.load(open(p))
    grid = d['grid']
    nz, nx = len(grid), len(grid[0])
    W, N, dx, dy = d['west_edge'], d['north_edge'], d['dx'], d['dy']
    # pixel centres -> game frame; the grid is regular in degrees, so it is regular in metres too
    x0, z0 = to_local(N - dy / 2, W + dx / 2)
    x1, _ = to_local(N - dy / 2, W + dx / 2 + dx)
    _, z1 = to_local(N - dy / 2 - dy, W + dx / 2)
    o = to_local(ORIGIN_LAT, ORIGIN_LNG)
    # bilinear sample at the origin to reference heights to the street at (0,0)
    fi = (W + dx / 2 - ORIGIN_LNG) / -dx
    fj = (N - dy / 2 - ORIGIN_LAT) / dy
    i0, j0 = int(fi), int(fj)
    ti, tj = fi - i0, fj - j0
    h0 = (grid[j0][i0] * (1 - ti) * (1 - tj) + grid[j0][i0 + 1] * ti * (1 - tj) + grid[j0 + 1][i0] * (1 - ti) * tj + grid[j0 + 1][i0 + 1] * ti * tj)
    rows = [[round(v - h0, 1) for v in row] for row in grid]
    # SLA 20 m contour inside the window
    contour = []
    try:
        for f in json.load(open(os.path.join(RAW, 'dgs', 'sla_natmap_line.geojson')))['features']:
            a = f['properties']
            if a.get('FOLDERPATH') != 'Layers/Contour_250K':
                continue
            g = f['geometry']
            ps = [g['coordinates']] if g['type'] == 'LineString' else g['coordinates']
            for part in ps:
                pts = [to_local(c[1], c[0]) for c in part]
                for l in clip_line(pts, simplify=1.0):
                    contour.append({'ele': float(a['NAME']), 'p': l})
    except FileNotFoundError:
        pass
    m = meta('terrain_gedtm30', 'grid',
             'GEDTM30 v1.2 global bare-earth DTM, 1 arc-second (about 31 m), OpenGeoHub (Ho et al. 2025, https://doi.org/10.7717/peerj.19673), read by HTTP range requests from https://s3.opengeohub.org/global/dtm/v1.2/gedtm_rf_m_30m_s_20060101_20151231_go_epsg.4326.3855_v1.2.tif (Zenodo record 18887460); contours from data.gov.sg SLA National Map Line (%s)' % dgs_url('d_10480c0b59e65663dfae1028ff4aa8bb'),
             'GEDTM30: CC BY 4.0. SLA contours: ' + SODL,
             'Elevation: GEDTM30 v1.2 (c) OpenGeoHub Foundation, CC BY 4.0 (Ho et al. 2025). ' + ATTR_DGS.format(ds='SLA National Map Line (contours)'),
             notes=['h[j][i] = metres relative to the street at the game origin (the source datum is EGM2008; origin sample %.1f m EGM2008, about %.1f m SHD using the unverified -1.67 m offset in docs/terrain/RESEARCH_NOTES.md on am-terrain).' % (h0, h0 - 1.67),
                    'Row j=0 is the NORTH edge; column i=0 the WEST edge. Cell centre (i, j) is at x = x0 + i*dxm, z = z0 + j*dzm (dxm is negative: x grows westward, so i grows eastward).',
                    'About 31 m cells: good for the broad slope of Pearl\'s Hill, Ann Siang Hill and Duxton, not for kerbs or steps. A bare-earth model trained on ICESat-2/GEDI; expect a few metres of bias on the flat reclaimed ground near the river. The source labels it "for testing purposes, as is".',
                    'contours: the SLA 20 m (SHD) contour where it crosses the window; Pearl\'s Hill\'s 40 m ring is just west of the window.'])
    write('terrain_gedtm30', m, None, extra={
        'nx': nx, 'nz': nz, 'x0': x0, 'z0': z0, 'dxm': round(x1 - x0, 3), 'dzm': round(z1 - z0, 3),
        'originEgm2008': round(h0, 2), 'h': rows, 'contours': contour,
    })


# ======================= Chinese street and station names =======================

# the traditional characters that occur in the window's OSM name:zh tags
TRAD_TO_SIMP = str.maketrans({'橋': '桥', '車': '车', '廣': '广', '場': '场', '錫': '锡', '東': '东', '羅': '罗', '頓': '顿', '樂': '乐', '麥': '麦', '連': '连'})


def build_names_zh():
    items = {}
    try:
        for e in json.load(open(os.path.join(RAW, 'osm2', 'osm_street_names.json')))['elements']:
            t = e.get('tags', {})
            zh = t.get('name:zh-Hans') or t.get('name:zh')
            if not zh or 'name' not in t:
                continue
            zh = zh.split(';')[0].split('/')[0].strip()
            r = items.setdefault(t['name'], {'en': t['name'], 'zh': collections.Counter(), 'zhHant': None, 'src': 'osm'})
            r['zh'][zh] += 1
            if t.get('name:zh-Hant'):
                r['zhHant'] = t['name:zh-Hant']
    except FileNotFoundError:
        pass
    out = []
    for r in sorted(items.values(), key=lambda r: r['en']):
        zh = r['zh'].most_common()
        name, other, hant = zh[0][0], [z for z, _ in zh[1:]], r['zhHant']
        # zh must be simplified (signs and the game use simplified). Some OSM ways carry the traditional
        # form (South Bridge Rd 橋南路 on most segments, Kreta Ayer Square 牛車水廣場): prefer a simplified
        # spelling seen on other ways, else convert the few traditional characters that occur here.
        simp = name.translate(TRAD_TO_SIMP)
        if simp != name:
            hant = hant or name
            other = [z for z in other if z != simp and z != name]
            name = simp
        out.append([r['en'], name, other or None, hant, 'osm'])
    for row in csv.DictReader(open(os.path.join(RAW, 'dgs2', 'lta_train_station_chinese_names.csv'), encoding='utf-8-sig')):
        if row['mrt_station_english'] in ('Chinatown', 'Maxwell', 'Tanjong Pagar', 'Outram Park', 'Telok Ayer', 'Clarke Quay', 'Raffles Place', 'Downtown', 'Shenton Way'):
            out.append([row['mrt_station_english'] + ' MRT (' + row['stn_code'] + ', ' + row['mrt_line_english'] + ')', row['mrt_station_chinese'], None, None, 'lta'])
    for row in csv.DictReader(open(os.path.join(RAW, 'dgs2', 'lta_bus_stop_chinese_names.csv'), encoding='utf-8-sig')):
        if row['street_name_orig'] in ('Sth Bridge Rd',):
            out.append(['Bus stop ' + row['id'] + ' ' + row['bldg_name'].title() + ' (' + row['street_name_orig'] + ')', row['building_chinese_name'], [row['street_chinese_name']], None, 'lta'])
    m = meta('street_names_zh', 'table',
             'OpenStreetMap name:zh tags on named highways in bbox S1.2755 W103.8395 N1.2875 E103.8500 (Overpass, maps.mail.ru mirror, 2026-12-08); data.gov.sg LTA Train Station Chinese Names (%s) and Bus Stop Chinese Names (%s)' % (dgs_url('d_d312a5b127e1ae74299b8ae664cedd4e'), dgs_url('d_54592963dbd23464b875379a21c2cfe9')),
             'OSM rows: ODbL 1.0; LTA rows: ' + SODL,
             ATTR_OSM + '. ' + ATTR_DGS.format(ds='LTA Train Station Chinese Names and Bus Stop Chinese Names'),
             fields=['en', 'zh', 'zhOther', 'zhHant', 'src'],
             notes=['zh = simplified Chinese name as mapped (OSM) or published (LTA). OSM names are community-mapped, mostly from street signs and SLA street directories: treat as strong evidence, not as the official register. zhOther = other spellings seen.',
                    'LTA rows are official: MRT station names, and bus stop names on South Bridge Road with the LTA street name in zhOther.'])
    write('street_names_zh', m, out)
    return {r[0]: r[1] for r in out if r[4] == 'osm'}


# ======================= Licensed eating establishments (NEA list) =======================

COMPANY = re.compile(r'\b(PTE\.?|LTD\.?|LIMITED|LLP|BHD|CORPORATION|INCORPORATED|INC\.)\b', re.I)


def build_eating():
    blds = json.load(open(os.path.join(RAW, 'osm2', 'osm_buildings_2026-12-05.json')))['elements']
    by_post, by_addr = {}, {}
    for e in blds:
        t, c = e.get('tags', {}), e.get('center')
        if not c:
            continue
        xz = to_local(c['lat'], c['lon'])
        if t.get('addr:postcode'):
            by_post.setdefault(t['addr:postcode'].strip(), xz)
        if t.get('addr:housenumber') and t.get('addr:street'):
            by_addr.setdefault((t['addr:housenumber'].strip().upper(), t['addr:street'].strip().upper()), xz)
    abbr = {'RD': 'ROAD', 'ST': 'STREET', 'STH': 'SOUTH', 'UPP': 'UPPER'}
    items, unmatched = [], 0
    for r in csv.DictReader(open(os.path.join(RAW, 'dgs2', 'nea_licensed_eating_establishments.csv'), encoding='utf-8-sig')):
        a = r['premises_address'].strip()
        m = re.search(r'SINGAPORE (\d{6})\s*$', a)
        if not m or not m.group(1)[:2] in ('05', '06', '07', '08'):
            continue
        post = m.group(1)
        xz = by_post.get(post)
        how = 'postcode'
        if not xz:
            mm = re.match(r'(\d+[A-Z]?)\s+([A-Z \']+?)\s+(#|\(|SINGAPORE|[A-Z]+ (BUILDING|CENTRE|PLAZA|COMPLEX))', a)
            if mm:
                street = ' '.join(abbr.get(w, w) for w in mm.group(2).split())
                xz = by_addr.get((mm.group(1), street))
                how = 'address'
        if not xz or not in_window(*xz):
            unmatched += 1 if xz is None else 0
            continue
        unit = re.search(r'#[0-9A-Z][0-9A-Z\-/#]*', a)
        lic = r['licensee_name'].strip().rstrip('?')
        items.append([xz[0], xz[1], post, clean(a.replace(' SINGAPORE ' + post, '')), unit.group(0).strip() if unit else None,
                      lic.title() if COMPANY.search(lic) else None, how])
    m = meta('eating_establishments', 'points',
             'data.gov.sg NEA List of Licensed Eating Establishments (%s); positions from OpenStreetMap building addresses (addr:postcode, else house number + street; Overpass snapshot 2026-12-05)' % dgs_url('d_227473e811b09731e64725f140b77697'),
             SODL + ' (list); ODbL 1.0 (positions)',
             ATTR_DGS.format(ds='NEA List of Licensed Eating Establishments') + '. Positions ' + ATTR_OSM,
             fields=['x', 'z', 'postal', 'address', 'unit', 'licensee', 'match'],
             notes=['One row per food-shop licence (restaurants, coffee shops, food-court and hawker stalls, hotel kitchens). The list is an NEA snapshot published before food licensing moved to SFA; data.gov.sg dates it 2024-06 but much of it predates that, so use it for density and mix, not for who trades there today.',
                    'licensee = the licensed company where the licensee is a company (PTE LTD, LLP, ...); null where the licensee is a private individual (their name is not kept). The licensee is often not the name on the signboard.',
                    'Hygiene grades, demerit points and suspensions were deliberately not kept. Several licences share one building point; positions are building centroids, not shop units.'])
    write('eating_establishments', m, items)
    print('  eating: unmatched (no OSM address) in Chinatown postal sectors:', unmatched)


def main():
    os.makedirs(OUT, exist_ok=True)
    core, core_sh, ct_sh, sg_sh = build_census()
    print('census core', core['total'], core_sh)
    print('census chinatown subzone', ct_sh)
    print('census singapore', sg_sh)
    build_hawkers()
    build_heritage()
    build_civic()
    build_ura_extra()
    build_lta_extra()
    build_climate()
    build_terrain()
    build_names_zh()
    build_eating()
    for k, v in STATS.items():
        print('STAT', k, v[0], v[1])


if __name__ == '__main__':
    main()

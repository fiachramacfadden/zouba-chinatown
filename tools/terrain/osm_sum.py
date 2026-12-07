# Summarise an Overpass JSON dump of terrain features (ele, incline, steps, retaining walls).
# usage: python3 tools/terrain/osm_sum.py overpass.json   (query: see docs/terrain/RESEARCH_NOTES.md section 3)
import json,sys,collections
d=json.load(open(sys.argv[1]))
els=d['elements']
c=collections.Counter()
for e in els:
    t=e.get('tags',{})
    keys=[k for k in ('ele','natural','incline','highway','barrier','man_made','embankment') if k in t]
    if t.get('highway')=='steps': cat='steps'
    elif 'ele' in t: cat='ele'
    elif 'incline' in t: cat='incline'
    elif t.get('barrier')=='retaining_wall': cat='retaining_wall'
    elif t.get('man_made')=='embankment' or 'embankment' in t: cat='embankment'
    elif 'natural' in t: cat='natural'
    else: cat='name'
    c[cat]+=1
    if e['type']=='node': pos=(e['lat'],e['lon'])
    elif 'geometry' in e: g=e['geometry']; pos=(round(sum(p['lat'] for p in g)/len(g),5),round(sum(p['lon'] for p in g)/len(g),5))
    elif 'bounds' in e: b=e['bounds']; pos=(round((b['minlat']+b['maxlat'])/2,5),round((b['minlon']+b['maxlon'])/2,5))
    else: pos=None
    keep={k:v for k,v in t.items() if k in ('name','ele','natural','incline','highway','barrier','man_made','embankment','step_count','leisure','tourism','building','height','layer','level')}
    n=len(e.get('geometry',[])) if 'geometry' in e else ''
    print(cat,e['type'],e['id'],pos,n,keep)
print(c)

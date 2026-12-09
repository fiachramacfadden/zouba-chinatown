"""Share of trunk basal area (girth squared) in the survey window drawn by the Blender-built species.

    python3 tools/blender/trees/coverage.py [trees.json]

'own' = the tree's genus is the species' own genus; 'form' = a related genus drawn with that
species' form (e.g. Albizia as Rain Tree); palms by palm form. Missing girths use the band middle.
"""
import collections, json, os, sys
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
from species import SPECIES  # noqa: E402

f = sys.argv[1] if len(sys.argv) > 1 else os.path.join(HERE, "..", "..", "..", "public", "data", "open", "trees.json")
d = json.load(open(f))
band = {"< 0.5": 0.3, "0.5 - 1.0": 0.75, "1.0 - 1.5": 1.25, "> 1.5": 1.9}
genus = {}
own = {}
for sid, sp in SPECIES.items():
    for i, g in enumerate(sp["genera"]):
        genus.setdefault(g, sid)
    own[sp["sci"].split()[0]] = sid
tot = 0.0
acc = collections.Counter()
by = collections.Counter()
for t in d["items"]:
    sci = d["species"][t[2]][0]
    g = (t[3] or band.get(t[4], 0.5)) ** 2
    tot += g
    gen = sci.replace("'", " ").split()[0] if sci else ""
    sid = genus.get(gen)
    if sid is None:
        acc["none"] += g
        by["(not drawn) " + (d["species"][t[2]][1] or gen)] += g
    elif gen in own and own[gen] == sid:
        acc["own"] += g
        by[sid] += g
    else:
        acc["form"] += g
        by[f"{sid} form: {gen}"] += g
print(f"window {d['window']}, {len(d['items'])} trees")
print(f"own species {100 * acc['own'] / tot:.1f} %, related genus by a built form {100 * acc['form'] / tot:.1f} %, drawn total {100 * (acc['own'] + acc['form']) / tot:.1f} %, not drawn {100 * acc['none'] / tot:.1f} %")
for k, v in by.most_common(40):
    print(f"  {100 * v / tot:5.1f} %  {k}")

"""public/models/trees/index.json: the species built, and which Trees.SG genus each one draws."""
import json, os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from species import SPECIES
out = sys.argv[1]
idx = {"species": [], "genus": {}}
for d in sorted(os.listdir(out)):
    m = os.path.join(out, d, "manifest.json")
    if not os.path.exists(m):
        continue
    j = json.load(open(m))
    idx["species"].append(d)
    for g in SPECIES[d]["genera"]:
        idx["genus"].setdefault(g, d)
json.dump(idx, open(os.path.join(out, "index.json"), "w"), indent=1)
print(idx["species"])

#!/bin/bash
# Fetch the 2K originals of the CC0 scanned sets the baked pilot uses (SOURCES.md), for a sharper re-bake.
# The pilot as committed was baked from the 1K copies already in public/textures/pbr/ (Poly Haven and
# ambientCG were not reachable from the machine that ran it). Raw downloads stay out of the repository.
#
#   tools/bakedpilot/fetch_sources.sh [dir]      (default: out/bakedpilot_sources)
set -eu
DIR="${1:-$(cd "$(dirname "$0")/../.." && pwd)/out/bakedpilot_sources}"
mkdir -p "$DIR"
cd "$DIR"
# Poly Haven: the files API lists every map and resolution of an asset
for id in painted_plaster_wall clay_roof_tiles_02; do
  curl -fsSL "https://api.polyhaven.com/files/$id" -o "$id.json"
  for map in Diffuse nor_gl Rough; do
    url=$(python3 -c "import json,sys; d=json.load(open('$id.json')); print(d['$map']['2k']['jpg']['url'])" 2>/dev/null || true)
    [ -n "$url" ] && curl -fsSL "$url" -o "${id}_${map}_2k.jpg"
  done
done
curl -fsSL "https://api.polyhaven.com/files/kloofendal_48d_partly_cloudy_puresky" -o sky.json
url=$(python3 -c "import json; print(json.load(open('sky.json'))['hdri']['4k']['hdr']['url'])")
curl -fsSL "$url" -o kloofendal_48d_partly_cloudy_puresky_4k.hdr
# ambientCG: one zip per set and resolution
for id in PaintedPlaster017 Wood066 GlazedTerracotta001 Granite005A PavingStones110; do
  curl -fsSL "https://ambientcg.com/get?file=${id}_2K-JPG.zip" -o "${id}_2K-JPG.zip"
done
ls -la

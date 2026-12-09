#!/bin/sh
# Build every species (Blender, headless) then encode (KTX2 + meshopt). Usage: run_all.sh [species...]
set -e
HERE=$(cd "$(dirname "$0")" && pwd)
PY=${BLENDER_PY:-/opt/bl/venv/bin/python}
OUT=${OUT:-$HERE/../../../public/models/trees}
LIST=${*:-"angsana yellowFlame rainTree trumpet seaGutta tamalan royalPalm manilaPalm madrasThorn sterculia goldenPenda chengalPasir tembusu banyan"}
for s in $LIST; do
  "$PY" "$HERE/build.py" "$s" --samples ${SAMPLES:-12} --imp ${IMP:-8x128} --out "$OUT" 2>&1 | grep --line-buffered "^ \|^[a-zA-Z]*:"
  sh "$HERE/encode.sh" "$OUT/$s"
done
"$PY" "$HERE/index.py" "$OUT"

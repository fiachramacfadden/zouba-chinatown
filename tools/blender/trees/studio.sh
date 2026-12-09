#!/bin/sh
# Cycles studio renders of every built species (variant 0, hero level): side and under views.
#   tools/blender/trees/studio.sh <out dir> [species...]
set -e
HERE=$(cd "$(dirname "$0")" && pwd)
PY=${BLENDER_PY:-/opt/bl/venv/bin/python}
K=${KTX_DIR:-/opt/ktx}
M=$(cd "$HERE/../../../public/models/trees" && pwd)
OUT=$1; shift
mkdir -p "$OUT"
LIST=${*:-$(cd "$M" && ls -d */ | tr -d /)}
cp "$HERE/decode.mjs" "$K/decode.mjs"
for s in $LIST; do
  (cd "$K" && node decode.mjs "$M/$s/v0_hero.glb" "$OUT/_$s.glb")
  for v in side under; do
    # (bpy as a module can crash on exit after saving: judge by the file)
    rm -f "$OUT/${s}_$v.png"
    "$PY" "$HERE/preview.py" "$M/$s" "$OUT/_$s.glb" "$OUT/${s}_$v.png" $v 600 600 ${SPP:-24} >/dev/null 2>&1 || true
    [ -f "$OUT/${s}_$v.png" ] || echo "  $s $v failed"
  done
  rm "$OUT/_$s.glb"
  echo "$s"
done

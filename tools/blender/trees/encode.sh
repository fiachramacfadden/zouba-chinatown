#!/bin/sh
# PNG -> KTX2 (Basis Universal: ETC1S for colour, UASTC for normals), GLB -> meshopt, in one species dir.
# Needs node with ktx2-encoder, sharp and @gltf-transform/cli installed in $KTX_DIR (see BLENDER_TREES.md).
set -e
D=$1
K=${KTX_DIR:-/opt/ktx}
HERE=$(cd "$(dirname "$0")" && pwd)
for f in "$D"/leaf.png "$D"/bark_a.png "$D"/litter.png "$D"/v*_imp_a.png; do
  [ -f "$f" ] && (cp "$HERE/ktx.mjs" "$K/ktx.mjs" && node "$K/ktx.mjs" "$f" "${f%.png}.ktx2" etc1s srgb 200 >/dev/null)
done
for f in "$D"/bark_n.png "$D"/v*_imp_n.png; do
  [ -f "$f" ] && (cp "$HERE/ktx.mjs" "$K/ktx.mjs" && node "$K/ktx.mjs" "$f" "${f%.png}.ktx2" uastc linear >/dev/null)
done
for f in "$D"/v*_hero.glb "$D"/v*_mid.glb; do
  case "$f" in *.raw.glb) continue;; esac
  mv "$f" "${f%.glb}.raw.glb"
  "$K/node_modules/.bin/gltf-transform" meshopt "${f%.glb}.raw.glb" "$f" --level high >/dev/null
  rm "${f%.glb}.raw.glb"
done
rm -f "$D"/*.png
ls -la "$D" | awk '{s+=$5} END {print "'"$D"'", s/1048576 " MB"}'

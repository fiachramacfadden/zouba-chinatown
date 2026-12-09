#!/bin/bash
# Before/after captures, memory and draw calls, and the sampler gate for ?scanMat=1.
#   ZB_URL=... ZB_SOFTWARE_GL=1 bash tools/scanmat/sheets.sh <out dir>
# then: python3 -I tools/scanmat/sheet.py <out>/before <out>/after <refs-lookonly checkout> tools/scanmat/notes.json docs/playbook/shots/scanmat
set -u
OUT="${1:-out/scanmat}"; mkdir -p "$OUT"
cd "$(dirname "$0")/../.."
echo "== captures before"; node tools/scanmat/capture.mjs "$OUT/before" tools/scanmat/views.json > "$OUT/cap_before.log" 2>&1
echo "== captures after";  ZB_QUERY=scanMat=1 node tools/scanmat/capture.mjs "$OUT/after" tools/scanmat/views.json > "$OUT/cap_after.log" 2>&1
for t in medium low; do
  echo "== memprof $t before"; TIER=$t ENGINE=chrome ZB_BUILD_WAIT=900000 node tools/perf/memprof.mjs --out "$OUT/mem_${t}_before.json" > "$OUT/mem_${t}_before.log" 2>&1
  echo "== memprof $t after";  TIER=$t ENGINE=chrome ZB_BUILD_WAIT=900000 ZB_QUERY=scanMat=1 node tools/perf/memprof.mjs --out "$OUT/mem_${t}_after.json" > "$OUT/mem_${t}_after.log" 2>&1
done
[ -n "${SKIP_GATE:-}" ] || { echo "== texunits after"; ZB_QUERY=scanMat=1 node tools/gates/texunits.mjs > "$OUT/texunits_after.log" 2>&1; echo "exit $?" >> "$OUT/texunits_after.log"; }
echo "== done"

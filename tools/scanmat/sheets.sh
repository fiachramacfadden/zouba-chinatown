#!/bin/bash
# Before/after captures, memory and draw calls, and the sampler gate for ?scanMat=1.
#   ZB_URL=... ZB_SOFTWARE_GL=1 bash tools/scanmat/sheets.sh <out dir>
# then: python3 -I tools/scanmat/sheet.py <out>/before <out>/after <refs-lookonly checkout> tools/scanmat/notes.json docs/playbook/shots/scanmat
set -u
OUT="${1:-out/scanmat}"; mkdir -p "$OUT"
cd "$(dirname "$0")/../.."
echo "== captures before"; node tools/scanmat/capture.mjs "$OUT/before" tools/scanmat/views.json > "$OUT/cap_before.log" 2>&1
echo "== captures after";  ZB_QUERY=scanMat=1 node tools/scanmat/capture.mjs "$OUT/after" tools/scanmat/views.json > "$OUT/cap_after.log" 2>&1
# memory and draw calls at one fixed view, with and without the switch (tools/perf/memprof.mjs times out on
# software GL, and its scene walk cannot see textures bound through onBeforeCompile uniforms)
echo "== measure"; node tools/scanmat/measure.mjs "$OUT/measure.json" medium,low > "$OUT/measure.log" 2>&1
[ -n "${SKIP_GATE:-}" ] || { echo "== texunits after"; ZB_QUERY=scanMat=1 node tools/gates/texunits.mjs > "$OUT/texunits_after.log" 2>&1; echo "exit $?" >> "$OUT/texunits_after.log"; }
echo "== done"

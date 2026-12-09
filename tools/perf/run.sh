#!/bin/bash
# Measurements. Each one takes ALL browser slots (ZB_EXCLUSIVE=1), so nothing else is rendering
# on this machine while it measures; numbers taken any other way are not to be trusted.
#
#   tools/perf/run.sh mem     [extra args]   memory breakdown per tier (TIER=low|medium|high, default all three)
#   tools/perf/run.sh frames  [scenarios]    frame times and jitter: walk bus drive crowd (default walk)
#   tools/perf/run.sh walk                   draw calls, triangles, GPU memory, frame times on a scripted walk
#   tools/perf/run.sh load    [tag]          time to "ready", long tasks, first-seconds hitches
#   tools/perf/run.sh watch                  heap, geometries, textures, draw calls every 5 s for 70 s
#
# Results: $ZB_OUT/perf/. ENGINE=chrome (default here) or webkit for mem and frames.
# Uses the server from tools/gates/serve.sh unless ZB_URL is set.
set -u
HERE="$(cd "$(dirname "$0")" && pwd)"; REPO="$(cd "$HERE/../.." && pwd)"
export ZB_OUT="${ZB_OUT:-$REPO/out}"
if [ -z "${ZB_URL:-}" ] && [ -f "$ZB_OUT/server.port" ]; then export ZB_URL="http://localhost:$(cat "$ZB_OUT/server.port")"; fi
out="$ZB_OUT/perf"; mkdir -p "$out"
export ENGINE="${ENGINE:-chrome}"
x() { ZB_EXCLUSIVE=1 "$REPO/tools/gates/withbrowser.sh" "$@"; }
what="${1:-}"; [ $# -gt 0 ] && shift
case "$what" in
  mem)
    for t in ${TIER:-low medium high}; do
      TIER=$t x node "$HERE/memprof.mjs" --out "$out/mem_${ENGINE}_$t.json" "$@" 2>&1 | tee "$out/mem_${ENGINE}_$t.log"
    done ;;
  frames) x node "$HERE/frameprobe.mjs" "${@:-walk}" --out "$out/frames_${ENGINE}.json" 2>&1 | tee "$out/frames_${ENGINE}.log" ;;
  walk)   OUT="$out/walk_${TIER:-medium}.json" x node "$HERE/walkperf.mjs" 2>&1 | tee "$out/walk_${TIER:-medium}.log" ;;
  load)   x node "$HERE/loadtime.mjs" "${1:-run}" 2>&1 | tee "$out/load_${1:-run}.log" ;;
  watch)  x node "$HERE/memwatch.mjs" 2>&1 | tee "$out/memwatch.log" ;;
  *) sed -n '2,12p' "$0" | sed 's/^# \{0,1\}//'; exit 2 ;;
esac

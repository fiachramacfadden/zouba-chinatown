#!/bin/bash
# Run browser gates against a running test server, one browser slot per gate.
#
#   tools/gates/run.sh <gate...>      gates: open openA openB openC openD jack_all learn order
#                                            first10 bus_ride missions lessons radio story ui ai boot texunits cjk
#                                            maxwell_standins maxwell_standins_sw (Metal / SwiftShader) kiosk_names
#                                            standins (stand-in props and floating parts, high and low tier, then floating)
#                                            floating (kit plaster above a hero eave)
#                                            tpose (anyone near drawn without their animation: T- or A-pose)
#                                            facades (pixel speckle and probe-light blotches on walls, high and low tier)
#                                            audit (scene hygiene: no new occluder or z-fight on the six views,
#                                            other mesh and scene categories under their counts: tools/audit)
#   tools/gates/run.sh all            the standard set (everything except missions and boot)
#
# Each gate runs through withbrowser.sh (3 slots per machine), with a 295 s limit and up to three
# tries if the browser itself drops out. A gate passes only if its process exits 0.
# Logs: $ZB_OUT/gates/logs/<gate>.log and summary.log. Exit code: number of failed gates.
#
#   ZB_URL        server to test. Default: the one started by tools/gates/serve.sh, else
#                 http://localhost:8080
#   ZB_OUT        output folder (default <repo>/out)
#   ZB_LOCK_DIR   lock directory shared with other runs on this machine (see withbrowser.sh)
#   ZB_ONE_SLOT=1   take one browser slot for the whole list instead of one per gate (less queueing
#                 on a busy machine; keep the list under 45 minutes, after which a slot is reclaimed)
#   ZB_SKIP_BUILD_CHECK=1   don't compare the server's build with ./dist (testing another checkout)
set -u
HERE="$(cd "$(dirname "$0")" && pwd)"
REPO="$(cd "$HERE/../.." && pwd)"
export ZB_OUT="${ZB_OUT:-$REPO/out}"
if [ -z "${ZB_URL:-}" ]; then
  if [ -f "$ZB_OUT/server.port" ]; then ZB_URL="http://localhost:$(cat "$ZB_OUT/server.port")"; else ZB_URL="http://localhost:${ZB_PORT:-8080}"; fi
fi
export ZB_URL="${ZB_URL%/}"
LOGS="$ZB_OUT/gates/logs"; mkdir -p "$LOGS"
SUM="$LOGS/summary.log"

# Never test somebody else's server: the bundle it serves must be the one in ./dist.
served=$(curl -fs "$ZB_URL/api/build" | sed -n 's/.*"entry":"\([^"]*\)".*/\1/p')
if [ -z "$served" ]; then echo "no server at $ZB_URL (start one: tools/gates/serve.sh start)" >&2; exit 99; fi
if [ -z "${ZB_SKIP_BUILD_CHECK:-}" ]; then
  mine=$(grep -o '/assets/index-[^"'"'"']*\.js' "$REPO/dist/index.html" 2>/dev/null | head -1)
  if [ "$served" != "$mine" ]; then echo "build mismatch: $ZB_URL serves $served, ./dist has ${mine:-nothing}" >&2; exit 98; fi
fi

if [ -n "${ZB_ONE_SLOT:-}" ] && [ -z "${ZB_IN_SLOT:-}" ]; then
  [ $# -eq 0 ] || exec "$HERE/withbrowser.sh" env ZB_IN_SLOT=1 "$0" "$@"
fi
if [ -n "${ZB_IN_SLOT:-}" ]; then SLOT=(); else SLOT=("$HERE/withbrowser.sh"); fi

# Time limit per gate: 295 s; 560 s for order and story; 1200 s for missions. ZB_GATE_LIMIT overrides both.
if command -v timeout >/dev/null; then TO=(timeout)
elif command -v gtimeout >/dev/null; then TO=(gtimeout)
else TO=(perl -e 'alarm shift; exec @ARGV'); fi
LIM=295

# The tests in tests/ read URL / PORT / OUT / CHROME; map the shared settings onto them.
port="${ZB_URL##*:}"
failed=0
run() { # run <name> <node args...>
  local n=$1 rc t; shift
  # keep the last run's log: a rerun must not erase what a failure said
  [ -f "$LOGS/$n.log" ] && mv -f "$LOGS/$n.log" "$LOGS/$n.prev.log"
  for t in 1 2 3; do
    ${SLOT[@]+"${SLOT[@]}"} "${TO[@]}" "${ZB_GATE_LIMIT:-$LIM}" node "$@" > "$LOGS/$n.log" 2>&1; rc=$?
    grep -qE "detached Frame|Session closed|Target closed|Execution context was destroyed|browser disconnected" "$LOGS/$n.log" || break
    echo "$n try $t: browser dropped out" >> "$SUM"
  done
  local verdict=PASS; [ $rc -ne 0 ] && { verdict=FAIL; failed=$((failed + 1)); }
  [ $rc -eq 124 ] || [ $rc -eq 142 ] && verdict="FAIL (time limit)"
  # browser error reports the server received during this gate (the server log is kept, never lost with a restart)
  if [ -f "$ZB_OUT/server.log" ]; then
    local total; total=$(grep -c '^\[client\]' "$ZB_OUT/server.log")
    if [ "$total" -gt "${CLIENT_SEEN:-0}" ]; then
      grep '^\[client\]' "$ZB_OUT/server.log" | tail -n +$(( ${CLIENT_SEEN:-0} + 1 )) | sed "s|^|$(date '+%Y-%m-%d %H:%M:%S') $n $served |" >> "$LOGS/client_errors.log"
      echo "$n: $(( total - ${CLIENT_SEEN:-0} )) client error report(s), see client_errors.log" | tee -a "$SUM"
    fi
    CLIENT_SEEN=$total
  fi
  local line="$verdict $n exit=$rc pass=$(grep -c PASS "$LOGS/$n.log") fail=$(grep -c FAIL "$LOGS/$n.log") | $(grep -v '^$' "$LOGS/$n.log" | tail -1 | cut -c1-160)"
  echo "$line" | tee -a "$SUM"
}
tests_env() { URL="$1" PORT="$port" OUT="$ZB_OUT/gates/$2" CHROME="$(node -e "import('$REPO/tools/lib/env.mjs').then(m=>console.log(m.CHROME))")" run "$2" "${@:3}"; }

[ $# -eq 0 ] && { sed -n '2,13p' "$0" | sed 's/^# \{0,1\}//'; exit 2; }
set -- $(for g in "$@"; do [ "$g" = all ] && echo openA openB openC openD jack_all learn order first10 bus_ride lessons radio story standins tpose facades audit || echo "$g"; done)
echo "== $(date '+%Y-%m-%d %H:%M:%S') $ZB_URL $served: $*" >> "$SUM"
CLIENT_SEEN=$(grep -c '^\[client\]' "$ZB_OUT/server.log" 2>/dev/null || echo 0)
cd "$REPO"
for g in "$@"; do case $g in
  open)      run open tools/gates/open.mjs ;;
  open[A-D]) run "$g" tools/gates/open.mjs "${g#open}" ;;
  jack_all)  run jack_all tools/gates/jack_all.mjs ;;
  learn)     run learn tools/gates/learn_check.mjs ;;
  order)     LIM=560 run order tools/gates/order_check.mjs ;;
  first10)   run first10 tools/gates/first10.mjs ;;
  bus_ride)  run bus_ride tools/gates/bus_ride.mjs ;;
  missions)  LIM=1200 run missions tools/gates/missions.mjs ;;
  boot)      run boot tools/gates/boot.mjs ;;
  kiosk_names) run kiosk_names tools/gates/kiosk_names.mjs ;;
  standins)  LIM=2700 run standins tools/gates/standins.mjs; run floating tools/gates/floating.mjs ;;
  tpose)     LIM=600 run tpose tools/gates/tpose.mjs ;;
  facades)   LIM=2400 run facades tools/gates/facades.mjs ;;
  audit)     LIM=2400 run audit tools/audit/audit_gate.mjs ;;
  maxwell_standins) run maxwell_standins tools/gates/maxwell_standins.mjs ;;
  floating)  run floating tools/gates/floating.mjs ;;
  maxwell_standins_sw) LIM=1800 ZB_SOFTWARE_GL=1 run maxwell_standins_sw tools/gates/maxwell_standins.mjs ;;
  texunits)  LIM=900 run texunits tools/gates/texunits.mjs ;;
  cjk)       LIM=900 run cjk tools/gates/cjk.mjs ;;
  lessons)   tests_env "$ZB_URL/?title" lessons tests/lessons_check.mjs ;;
  radio)     tests_env "$ZB_URL/?title" radio tests/radio_check.mjs ;;
  story)     LIM=560 tests_env "$ZB_URL" story tests/story_check.mjs ;;
  ui)        LIM=560 tests_env "$ZB_URL" ui tests/ui_check.mjs ;;
  ai)        LIM=560 tests_env "$ZB_URL" ai tests/ai_offline_check.mjs ;;
  *) echo "unknown gate: $g" | tee -a "$SUM"; failed=$((failed + 1)) ;;
esac; done
echo "== done, $failed failed" | tee -a "$SUM"
exit $failed

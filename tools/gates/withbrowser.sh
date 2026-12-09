#!/bin/bash
# Usage: withbrowser.sh <command...>
# Runs a command that opens a game browser, at most 3 such commands at once on this machine
# (3 slots, shared by everyone who uses the same lock directory). Waits for a free slot, runs
# the command, then releases the slot. A slot is reclaimed only if its holder has died, or
# after 45 minutes.
#
# For measurements (fps, frame time, memory) set ZB_EXCLUSIVE=1: the run then waits for all
# three slots, so nothing else is rendering while it measures.
#
#   ZB_LOCK_DIR   first slot directory; slots 2 and 3 are "$ZB_LOCK_DIR.2" and ".3".
#                 Default: $TMPDIR/zouba-browser.lock (or /tmp). Everyone sharing a machine
#                 must use the same value.
if [ $# -eq 0 ]; then echo "usage: withbrowser.sh <command...>" >&2; exit 2; fi
TMP="${TMPDIR:-/tmp}"
B="${ZB_LOCK_DIR:-${TMP%/}/zouba-browser.lock}"
mkdir -p "$(dirname "$B")"
SLOTS=("$B" "$B.2" "$B.3")
HELD=()
mtime() { stat -f %m "$1" 2>/dev/null || stat -c %Y "$1" 2>/dev/null; }
try() { # try to take slot $1
  local L="$1" p t now m
  if mkdir "$L" 2>/dev/null; then echo $$ > "$L/pid"; echo "${CMD}" > "$L/cmd"; date +%s > "$L/t"; return 0; fi
  p=$(cat "$L/pid" 2>/dev/null); t=$(cat "$L/t" 2>/dev/null || echo 0); now=$(date +%s)
  if [ -n "$p" ] && ! kill -0 "$p" 2>/dev/null; then rm -rf "$L"; fi
  m=$(mtime "$L"); m=${m:-$now}
  if [ -z "$p" ] && [ $(( now - m )) -gt 30 ]; then rm -rf "$L"; fi
  if [ "$t" -gt 0 ] && [ $(( now - t )) -gt 2700 ]; then rm -rf "$L"; fi
  return 1
}
release() { rm -f "$B.want.$$"; for L in "${HELD[@]}"; do [ "$(cat "$L/pid" 2>/dev/null)" = "$$" ] && rm -rf "$L"; done; }
# An exclusive run (a measurement) announces itself; ordinary runs then hold back so it can't starve.
wanted() { local f q; for f in "$B".want.*; do [ -e "$f" ] || continue; q="${f##*.}"; if kill -0 "$q" 2>/dev/null; then return 0; else rm -f "$f"; fi; done; return 1; }
trap release EXIT
trap 'exit 130' INT
trap 'exit 143' TERM
CMD="$*"
if [ -n "$ZB_EXCLUSIVE" ]; then
  : > "$B.want.$$"
  for L in "${SLOTS[@]}"; do until try "$L"; do sleep 2; done; HELD+=("$L"); done
  rm -f "$B.want.$$"
else
  while [ ${#HELD[@]} -eq 0 ]; do
    if wanted; then sleep 3; continue; fi
    for L in "${SLOTS[@]}"; do if try "$L"; then HELD+=("$L"); break; fi; done
    [ ${#HELD[@]} -eq 0 ] && sleep $(( 1 + RANDOM % 3 ))
  done
fi
"$@"

#!/bin/bash
# Captures a shot set, trying again when the shared workshop page was reloaded under it (other stages being edited).
#   tools/people/shots/clothes_retry.sh <set> [capture args]
set=$1; shift
log=${ZB_OUT:-out}/hero/$set.capture.log
mkdir -p "$(dirname "$log")"
for i in 1 2 3 4 5 6 7 8; do
  node tools/people/capture.mjs "$set" "$@" > "$log" 2>&1 && ! grep -q FAILED "$log" && break
  sleep 30
done
grep -E "ok|FAILED" "$log" | cut -c1-160

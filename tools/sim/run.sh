#!/bin/bash
# Car physics checks without a browser: runs the real CarPhysics class from src/ in Node.
#   tools/sim/run.sh [simrev|simcol2|simcorner ...]   (default: all three)
cd "$(dirname "$0")/../.." || exit 1
rc=0
for s in ${@:-simrev simcol2 simcorner}; do
  echo "== $s"
  npx tsx "tools/sim/$s.ts" || rc=1
done
exit $rc

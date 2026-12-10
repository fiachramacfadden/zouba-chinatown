#!/bin/bash
# Frame-match, one command: build (if there is none), start a no-cost test server, render every viewpoint
# at its solved camera, measure, and write the sheets and the scoreboard.
#
#   tools/framematch/run.sh                 renders + sheets + scoreboard for all 12 viewpoints (cameras.json)
#   tools/framematch/run.sh --solve         re-solve the cameras first (solve.py: map fit + render refine)
#   tools/framematch/run.sh --build         rebuild the game first (npm run build)
#   tools/framematch/run.sh v01_pagoda_2025a,v05_pagoda_temple_2010     only these viewpoints
#   ZB_SOFTWARE_GL=1 by default here (no GPU needed; SwiftShader). Unset it on a machine with a GPU.
#   ZB_REFS=/path holding set7/street/  (default: extracted from origin/refs-lookonly into out/, git-ignored)
#
# Cost: nothing. The server runs with GOOGLE_MAPS_API_KEY= GEMINI_API_KEY=invalid ZB_NO_TTS=1 (serve.sh).
# Time on a 4-core machine without a GPU: about 4 min per page load (6 pages) + 1-2 min per frame.
set -eu
REPO="$(cd "$(dirname "$0")/../.." && pwd)"
cd "$REPO"
export ZB_SOFTWARE_GL="${ZB_SOFTWARE_GL-1}"
[ -n "${ZB_SOFTWARE_GL}" ] || unset ZB_SOFTWARE_GL
BUILD=0; SOLVE=0; ARGS=()
for a in "$@"; do
  case "$a" in
    --build) BUILD=1 ;;
    --solve) SOLVE=1 ;;
    *) ARGS+=("$a") ;;
  esac
done
if [ $BUILD = 1 ] || [ ! -f dist/index.html ] || [ ! -f dist-server/index.js ]; then npm run build; fi
STARTED=0
if ! bash tools/gates/serve.sh url >/dev/null 2>&1; then bash tools/gates/serve.sh start; STARTED=1; fi
export ZB_URL="$(bash tools/gates/serve.sh url)"
cleanup() { [ $STARTED = 1 ] && bash tools/gates/serve.sh stop >/dev/null; }
trap cleanup EXIT
if [ $SOLVE = 1 ] || [ ! -f tools/framematch/cameras.json ]; then python3 tools/framematch/solve.py "${ARGS[@]+"${ARGS[@]}"}"; fi
python3 tools/framematch/run.py "${ARGS[@]+"${ARGS[@]}"}"

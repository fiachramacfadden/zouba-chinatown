#!/bin/bash
# Take the fixed-camera views in a views file and build one contact sheet from them.
#
#   tools/shots/run.sh [views.json] [tag] [only,comma,separated]
#
# Default views: tools/shots/views.chinatown.json. Output: $ZB_OUT/shots/<tag>_<view>.png and
# $ZB_OUT/shots/<tag>_sheet.jpg (the sheet needs python3 with Pillow; skipped without it).
# GFX=low|medium|high picks the quality tier (default medium). Runs in one browser slot.
# Uses the server from tools/gates/serve.sh unless ZB_URL is set.
set -u
HERE="$(cd "$(dirname "$0")" && pwd)"; REPO="$(cd "$HERE/../.." && pwd)"
export ZB_OUT="${ZB_OUT:-$REPO/out}"
if [ -z "${ZB_URL:-}" ] && [ -f "$ZB_OUT/server.port" ]; then export ZB_URL="http://localhost:$(cat "$ZB_OUT/server.port")"; fi
views="${1:-$HERE/views.chinatown.json}"; tag="${2:-$(date +%m%d-%H%M)}"; only="${3:-}"
out="$ZB_OUT/shots"; mkdir -p "$out"
"$REPO/tools/gates/withbrowser.sh" node "$HERE/views.mjs" "$out/$tag" "$views" $only | tee "$out/$tag.log" || exit 1
if python3 -c "import PIL" 2>/dev/null; then
  ( cd "$HERE" && python3 sheet.py "$out/${tag}_sheet.jpg" 4 640 "$out/$tag"_*.png )
else
  echo "no Pillow: sheet skipped (pip install pillow)"
fi

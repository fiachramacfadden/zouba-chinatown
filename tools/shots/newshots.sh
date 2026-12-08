#!/bin/bash
# List the images made since the last time this was run (newest first, at most 40), then mark
# them as seen. Use it to pick work-in-progress pictures to share.
#   ZB_OUT   folder to search (default <repo>/out)
REPO="$(cd "$(dirname "$0")/../.." && pwd)"
OUT="${ZB_OUT:-$REPO/out}"
mkdir -p "$OUT"
MARK="$OUT/.last_shared"
[ -f "$MARK" ] || touch -t 197001010000 "$MARK"
find "$OUT" -type f \( -name "*.png" -o -name "*.jpg" \) -newer "$MARK" -not -path "*/node_modules/*" 2>/dev/null \
  | tr '\n' '\0' | xargs -0 ls -t 2>/dev/null | head -40
touch "$MARK"

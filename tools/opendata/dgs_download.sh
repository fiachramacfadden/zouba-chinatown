#!/bin/sh
# usage: dgs_dl2.sh <datasetId> <outname-with-ext>   (same initiate/poll flow as dgs_download.sh)
id=$1; out="${RAW:-raw}"/dgs2/$2
[ -s "$out" ] && { echo "have $out"; exit 0; }
curl -sS -A "zouba-build/1.0" --max-time 60 "https://api-open.data.gov.sg/v1/public/api/datasets/$id/initiate-download" >/dev/null
for i in 1 2 3 4 5 6 7 8 9 10 11 12; do
  r=$(curl -sS -A "zouba-build/1.0" --max-time 60 "https://api-open.data.gov.sg/v1/public/api/datasets/$id/poll-download")
  url=$(printf '%s' "$r" | python3 -c "import sys,json;d=json.load(sys.stdin);print((d.get('data') or {}).get('url') or '')" 2>/dev/null)
  if [ -n "$url" ]; then curl -sS -A "zouba-build/1.0" --max-time 400 "$url" -o "$out"; echo "$2 $(wc -c <"$out")"; exit 0; fi
  echo "$2 wait: $(printf '%s' "$r" | head -c 160)"; sleep 5
done

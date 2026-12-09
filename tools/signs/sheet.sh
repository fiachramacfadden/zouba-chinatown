#!/bin/sh
# Captures and builds the review sheet of one sign type:  tools/signs/sheet.sh signCarved [strip query]
# -> docs/signs/shots/<id>.jpg  (needs the fonts and the signkit textures; see docs/signs/REFS.md)
set -e
id="$1"
out="${ZB_OUT:-out}/workshop/$id"
node tools/workshop/capture.mjs "$id" --variant both --lods 0
node tools/workshop/capture.mjs "$id" --variant after --lods 1,2 --shots context,threeq
node tools/workshop/capture.mjs "$id" --variant after --lods 0 --shots context,threeq --night 1 --tag night
node tools/workshop/capture.mjs "$id" --variant after --lods 0 --shots threeq
node tools/signs/proof.mjs "${2:-set=strip}" "$out/strip.png" 1580
ZB_SHEET_KB=575 python3 tools/workshop/sheet.py "$id" "docs/signs/shots/$id.jpg"

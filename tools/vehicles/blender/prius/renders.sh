#!/usr/bin/env bash
# All the review renders of the Blender Prius (Cycles, CPU).  renders.sh <hi.blend> <refs dir> <hdri.exr> <out dir>
set -e
HERE=$(cd "$(dirname "$0")" && pwd); ROOT=$(cd "$HERE/../../../.." && pwd)
BL=${BLENDER_PY:-/opt/bl/venv/bin/python}
HI=$1; REFS=$2; HDRI=$3; OUT=$4; mkdir -p "$OUT"
R() { "$BL" "$HERE/render.py" -- "$HI" "$@" 2>&1 | grep -E "Error|Traceback|Saved" | tail -1; }
export HDRI
# 1. through the solved photo cameras, the photographs' own street projected for reflections, shadow catcher
VIEW=Standard PHOTO="$REFS/set2/taxi_other/taxi_other_09.jpg" R "$OUT/photo_front.png" photo:"$ROOT/tools/vehicles/hero/measure/front_cam.json" 0 0 ${SPP_PHOTO:-96}
VIEW=Standard PHOTO="$REFS/set2/taxi_ioniq/taxi_ioniq_09.jpg" SUN=200,50 R "$OUT/photo_rear.png" photo:"$ROOT/tools/vehicles/hero/measure/rear_cam.json" 0 0 ${SPP_PHOTO:-96}
# 2. orbit in the street HDRI
i=0
for v in "5.2,1.5,6.2:0,0.6,0.1:40" "-5.6,1.3,-5.4:0,0.6,-0.1:40" "0.3,1.0,7.5:0,0.6,0:45" "0.2,1.2,-7.5:0,0.65,0:45" "7.6,0.9,0.2:0,0.6,0:35" "4.0,4.6,4.0:0,0.5,0:38"; do
  R "$OUT/orbit_$i.png" "orbit:$v" 1280 720 ${SPP:-64}; i=$((i+1)); done
# 3. close-ups
R "$OUT/close_headlamp.png" "orbit:1.55,0.95,3.35:0.55,0.68,2.05:85" 1000 700 ${SPP:-64}
R "$OUT/close_tail.png" "orbit:-1.4,1.25,-3.3:-0.55,0.95,-2.05:85" 1000 700 ${SPP:-64}
R "$OUT/close_door.png" "orbit:2.0,1.05,0.6:0.88,0.7,-0.5:70" 1000 700 ${SPP:-64}
R "$OUT/close_wheel.png" "orbit:2.4,0.55,2.2:0.77,0.31,1.35:70" 1000 700 ${SPP:-64}
R "$OUT/close_mirror.png" "orbit:1.9,1.25,1.7:0.95,1.0,0.78:80" 1000 700 ${SPP:-64}
R "$OUT/close_grille.png" "orbit:0.9,0.6,3.6:0.1,0.42,2.25:70" 1000 700 ${SPP:-64}
# 4. the ceiling: one Cycles render at high sample count
R "$OUT/reference.png" "orbit:5.0,1.25,5.6:0,0.62,0.15:50" 1800 1012 ${SPP_REF:-384}

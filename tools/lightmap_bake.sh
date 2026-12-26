#!/bin/bash
# Bakes a map's light volume (public/js/lightmap.js) from the running game. Do it again whenever the map's walls or furniture move.
# tools/lightmap_bake.sh villa public/models/villa/light.bin -1 -3.45 -9 178 72 211 0.15 1.2 -3.2
# tools/lightmap_bake.sh terminal public/models/terminal/light.bin -8 -0.5 -37 336 50 242 0.5 2.6 0
# tools/lightmap_bake.sh grandprix public/models/grandprix/light.bin -10 -0.3 -15.4 430 44 280 0.2 2.4 0 13 18 0.2 3.4 14.2 15.95
# tools/lightmap_bake.sh airport public/models/airport/light.bin -4 -0.3 -67 214 56 478 0.3 2.6 0
# BL_GAP='9 51.6' tools/lightmap_bake.sh casino public/models/casino/light.bin -2 -0.3 -2 254 73 260 0.3 2.6 0   (a tower: above 9 m, 51.6 m of it are left out)
# BL_CEIL='2.9 0 34 -16 28' tools/lightmap_bake.sh training public/models/training/light.bin -1 -0.2 -17 180 25 230 0.2 2.4 0
# BL_CEIL='6.1 0 24 0 16' tools/lightmap_bake.sh mansion public/models/mansion/light.bin -6 -3.4 -14 180 56 210 0.2 2.4 -3.2
# BL_CEIL='14.1 0 56 6 28' tools/lightmap_bake.sh stadium public/models/stadium/light.bin -2 7 -2 300 43 160 0.2 2.4 7.2
# BL_CEIL='6.9 0 58 0 42' tools/lightmap_bake.sh club public/models/club/light.bin -1 -0.2 -14 300 44 285 0.2 2.4 0
# BL_CEIL='8.7 0 84 0 34' tools/lightmap_bake.sh winery public/models/winery/light.bin -3 -0.25 -14 360 49 208 0.25 2.4 0
# tools/lightmap_bake.sh cruise public/models/cruise/light.bin -25 17.25 -17 424 60 136 0.25 2.4 17.5
# tools/lightmap_bake.sh bank public/models/bank/light.bin -1 -3.9 -18 143 99 327 0.3 2.6 -3.6
#   map, output, the box's low corner x y z, cells along x y z, cell size (the same numbers go in the map's `light`), and how far
#   away a surface still shades its neighbour (1.2 m), and the height of the lowest floor,
#   and for an open stair the box it stands in (x0 x1 y0 y1 z0 z1)
set -e
cd "$(dirname "$0")/.."
T=$(mktemp -d); X=$(python3 -c "print([$3-24, $5-22, $3+$6*$9+20, $5+$8*$9+31])")
sed "s/__MAP__/$1/;s/__WAIT__/60000/;s/__RANGE__/$X/" tools/lightmap_export.js > "$T/ex.js"
(cd public && exec python3 -m http.server 8765 >/dev/null 2>&1) & S=$!; trap 'kill $S' EXIT; sleep 1
BL_Q0='x=1&' python3 test/vr.py "$T/ex.js" "$T/p.png" | head -4
gcc -O3 -march=native -ffast-math -pthread tools/lightmap_bake.c -o "$T/bake" -lm
"$T/bake" /tmp/shot-geo.png "$T/v.raw" $3 $4 $5 $6 $7 $8 $9 160 ${10:-1.2} ${11:--999} "${@:12}"
gzip -9 -n -c "$T/v.raw" > "$2"; ls -la "$2"

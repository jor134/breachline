#!/bin/sh
# Rebuild the bank's baked models and their js data. Sources (Sketchfab downloads, not in the repo): the hall, the vault, the city.
#   sh tools/bank_assets.sh the_bank_hall.glb heist_-_mc_union_bank.glb street_city_7_for_games_free.glb
set -e
HALL=$1 VAULT=$2 CITY=$3
# the banking hall (85%, game frame), its walkable heights and collision; split in two under the Worker's asset limit
# (the collision from the trimmed model; what you see is the model as it comes, RAW=1, in three files)
# (NOGLASS: the model's own glass inside the hall, booths and counters, taken out of the collision and the look: open openings)
FRONTWALL=1 NOGLASS=5.2,34.8,-1,8,2.2,73 python3 -I tools/bank_kit.py "$HALL" /tmp/bank-trim.glb public/js/core/maps/bank-scene.js
RAW=1 python3 -I tools/bank_kit.py "$HALL" assets-src/bank-kit.glb /tmp/bank-raw.js
python3 -I tools/glb_drop.py assets-src/bank-kit.glb assets-src/bank-kit.glb glass 5.2 34.8 -1 8 2.2 73
python3 tools/glb_split.py assets-src/bank-kit.glb /tmp/bank-hall 3
for k in 0 1 2; do python3 tools/obf_glb.py /tmp/bank-hall$k.glb public/models/bank/hall$k.blx; done
# the vault: 40%, turned so its round door faces the antechamber (x 22), in the basement behind the landing (centre z -12)
python3 -I tools/prop_kit.py "$VAULT" assets-src/bank-vault.glb '{"s":0.4,"ry":-90,"o":[0.3,0.1,4.5],"t":[22.15,-3.59,-12],"cs":0.02}'
python3 -I tools/vault_grid.py assets-src/bank-vault.glb public/js/core/maps/bank-vault.js
python3 tools/obf_glb.py assets-src/bank-vault.glb public/models/bank/vault.blx
# the city block (2.2x, its loose kit pieces left out, towers set on the ground), placed four times by js/maps/bank-gfx.js
python3 -I tools/prop_kit.py "$CITY" assets-src/bank-city.glb '{"s":2.2,"o":[1.15,0,0],"t":[0,0.02,0],"keep":[-99,17.8,-99,99],"double":["Material.011"],"big":999,"cs":0.2,"tile":1000,"uvq":0,"tex":1024,"ground":1}'
python3 tools/obf_glb.py assets-src/bank-city.glb public/models/bank/city.blx
# the hall's openings onto the outside, glazed (after the hall: it reads the baked model)
python3 -I tools/bank_glass.py assets-src/bank-kit.glb public/js/core/maps/bank-glass.js

# people LODs (.lod beside each glb)
gcc -O2 -o /tmp/qem tools/qem.c -lm
python3 -I tools/lod_glb.py public/models/chars/*.glb public/models/civ/*.glb

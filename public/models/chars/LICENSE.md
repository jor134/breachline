# Character models

All of these were downloaded from Sketchfab, where they are listed under CC BY 4.0 (http://creativecommons.org/licenses/by/4.0/).
Changes for the game: textures re-encoded to JPEG (PNG where they need transparency), the bundled animation removed,
old specular-glossiness materials converted to metal-roughness (tools/pack_glb.py). In game they are posed by code (js/chars.js).

- `thug.glb`: "terrorist" by DJMaesen (https://sketchfab.com/bumstrum), https://sketchfab.com/3d-models/terrorist-ccce1abd9086451da3bed9ec30c82c37
- `gunman.glb`: "Terrorist 4" by Upgrade titan camera man (https://sketchfab.com/Upgradetitancameraman), https://sketchfab.com/3d-models/terrorist-4-5c7aa149588f418eacb72adc9beea1ec
- `boss.glb`: "Business Man" by qsardor (https://sketchfab.com/qsardor57913), https://sketchfab.com/3d-models/business-man-71abfba65139471dabac10ffeb5bf2bb
- `swat.glb` (since q299): "Realistic Swat police officer 3d model" by BlenderMaster (https://sketchfab.com/Blend_GUY), https://sketchfab.com/3d-models/realistic-swat-police-officer-3d-model-1d942be40a0d431789387524e8d62272. Rigged on Adobe Mixamo; its camouflage, olive and tan textures turned black and its night-vision goggles split into their own piece (tools/swat2_prep.py); simplified to about 39k triangles with textures at 1024 px (tools/rig_glb.py, seams locked; the head gear and balaclava kept whole: simplified, the balaclava's eye opening went jagged). Earlier builds used "S.W.A.T. Operator" by Mateusz Woliński.
- `../anim/rifle.json`: movement clips (walk, run, sprint and crouched walk in eight directions, idles, turns, deaths) from Adobe Mixamo's "Pro Rifle Pack", https://www.mixamo.com, used under Mixamo's terms (free for use in games; not redistributed as animation files on their own). Baked by tools/mocap_bake.py into joint rotations for the game's own characters.
- `../anim/hostage.json`: the hostages' clips (Taken Hostage, Brutal Assassination, Kick To The Groin, Defeat, Getting Hit, Injured Wave Idle, Waving) from Adobe Mixamo, same terms. Baked by tools/hostage_bake.py.

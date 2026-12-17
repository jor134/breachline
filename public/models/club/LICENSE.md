# Club models

**kit.blx** — "Night Club" by MBRODERI2 (https://sketchfab.com/MBRODERI2)
Source: https://sketchfab.com/3d-models/night-club-51698a2a7171450ea40438a5dbc105f5 — License: CC BY 4.0 (http://creativecommons.org/licenses/by/4.0/)
Modified by tools/club_kit.py: cut into furniture kits (bar, shelves, booths, stools, DJ stand, speakers, screen, lights, dance floor),
re-centred, materials converted from specular-glossiness to metal-roughness, textures shrunk.

**crowd/*.blx** (q208) — the club's and the winery's dancers, built by tools/crowd_people.py (simplified, one texture atlas per
person, skeleton kept); their dances in ../anim/dances.json, baked by tools/dance_bake.py. People:
- "Belly Dance" by zhuoyi0904 (https://sketchfab.com/zhuoyi0904) — https://sketchfab.com/3d-models/belly-dance-3a3ff40c0fa04554954d89a8febbaa9d — CC BY 4.0 (her dance only; her model was taken out in q304)
- "Dancing girl" by wk1978 (https://sketchfab.com/wk1978) — https://sketchfab.com/3d-models/dancing-girl-735d6e8ce4944aa89a394d749d5ab6dd — CC BY 4.0 (the DJ)
- "Samba Dancing" by reizibarrientos (https://sketchfab.com/reizibarrientos) — https://sketchfab.com/3d-models/samba-dancing-47fa81811674452995e2d9cc189ff2ed — CC BY 4.0
- five of Michael Constantine's civilians (see ../civ/LICENSE.md), CC BY 4.0
- three Mixamo characters (Adobe Mixamo, https://www.mixamo.com), under Mixamo's terms (free in games, not redistributed as files: shipped obfuscated)
The three above were rigged on Mixamo by the studio, and their dances are Mixamo animations. Dances also taken from (animation only):
- "Gina Dancing" by Drachengeifer (https://sketchfab.com/Seans_Step_by_Step) — https://sketchfab.com/3d-models/gina-dancing-5b0b3d38c6d643a8b745e753bfb17f81 — CC BY 4.0
- "Tifa dancing" by PainMcpainful (https://sketchfab.com/PainMcpainful) — https://sketchfab.com/3d-models/tifa-dancing-6a9c2e83cbe845479d6b00bdc154a111 — CC BY 4.0: its
  ANIMATION only. The character model is not in the game or in assets-src.
(Until q207 the crowd was dancers.blx, tools/dancers_glb.py: the four "Background People" by Jungle Jim with Gina herself, as morph targets.)

Shipped obfuscated (tools/obf_glb.py); the originals are in assets-src/, not served.

**van.blx** — "Swat Van" by maregajavier (https://sketchfab.com/maregajavier)
Source: https://sketchfab.com/3d-models/swat-van-5445f03cfe9c474f9ca2b75739b5184f — License: CC BY 4.0. Unmodified (scaled and placed in the game).

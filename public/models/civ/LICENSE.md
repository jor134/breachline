# Civilian models

All by Michael Constantine (https://sketchfab.com/devdesgames), downloaded from Sketchfab under CC BY 4.0 (http://creativecommons.org/licenses/by/4.0/).
Changes for the game: textures re-encoded, specular-glossiness materials converted to metal-roughness (tools/pack_glb.py).
Rigged on Mixamo (Adobe) in December 2026: tools/civ_to_obj.py exported each for upload, tools/dae_to_glb.py brought the rigged
Collada back as a skinned glb (Mixamo skeleton and skin weights; the texture from the earlier glb). Their animations are Mixamo clips
(tools/hostage_bake.py, public/models/anim/hostage.json). In game they are hostages and bystanders.

- `male_civ_v1.glb`: "Male civilian v1", https://sketchfab.com/3d-models/male-civilian-v1-866f91409a67408d848bca50d92f420c
- `male_civ_v2.glb`: "Male civilian v2", https://sketchfab.com/3d-models/male-civilian-v2-793953c6738e409995dc9d204ab14159
- `male_civ_v5.glb`: "Male civilian v5", https://sketchfab.com/3d-models/male-civilian-v5-156163af17be49dbbc097bcda66bf9fb
- `female_civ_v1.glb`: "Female civilian v1", https://sketchfab.com/3d-models/female-civilian-v1-53e877e1b0f0446bbbf82809b185a215
- `female_civ_v4.glb`: "Female civilian v4", https://sketchfab.com/3d-models/female-civilian-v4-c9d2cc4b52be4319a564228cfd0f4fb4
- `male_pol_v1.glb`: "Male police v1", https://sketchfab.com/3d-models/male-police-v1-61d17fc13ecd4b88b33e47b2ee5ac39c
- `female_pol_v2.glb`: "Female police v2", https://sketchfab.com/3d-models/female-police-v2-3e8aedd37db14e8ea9e57310e9840daf

- `new_dancer_1.glb`, `new_dancer_2.glb`, `new_dancer_3.glb`, `worker.glb` (q208): Mixamo characters (Adobe Mixamo, https://www.mixamo.com) under Mixamo's terms, converted by tools/fbx_char.py. The worker's idle is a Mixamo clip (hostage.json, h_worker).

# The SWAT roles' props

- `shotgun.glb`: "Remington 870 Shotgun" by Milin Andrei (https://sketchfab.com/milinam2002), from https://sketchfab.com/3d-models/remington-870-shotgun-6db0ad4764d14eee8f063eea3600071b. CC BY 4.0 (http://creativecommons.org/licenses/by/4.0/).
- `ram.blx` (the Breacher's breaching ram, since q295): "Battering Ram" by thecrazy_craft (https://sketchfab.com/thecrazy_craft), from https://sketchfab.com/3d-models/battering-ram-b9922e50a32040178d95de5418e4e0f7. Sketchfab Standard licence: shipped obfuscated (tools/obf_glb.py), not as a downloadable model.
- `shield.blx`: "Riot Shield" by BUCKY (https://sketchfab.com/ananthakrishnannandhu2003), from https://sketchfab.com/3d-models/riot-shield-c0e1626c50b24defb63d811b9d7b24db. Sketchfab Standard licence: shipped obfuscated (tools/obf_glb.py), not as a downloadable model.
- `rubble.jpg`: the broken-concrete texture of "Bomb Crack_Ground_00 (Free)" by paulyang (https://sketchfab.com/PaulYang), from https://sketchfab.com/3d-models/bomb-crack-ground-00-free-c5cb1a953d1747b0af697c004d74735d. CC BY 4.0. Only the texture is used, at 256 px, on the game's own rubble chunks.
- `containers.jpg`, `fence.png`, `grime.png`: textures from "Apocalypse Scene. Shipping container port" by vork0n (https://sketchfab.com/vork0n), from https://sketchfab.com/3d-models/apocalypse-scene-shipping-container-port-e7a7c37fae2246fea091e5139dfde925. CC BY 4.0. Only textures are used, on the terminal's own containers, fence and yard: the container photos cut into one atlas, flipped, shipping-line names and markings painted out, two colours re-tinted (tools/container_tex.py).

Changes: turned to point down the hand's -z, scaled to real size, the grip at the origin, the shield simplified to about 4,900 triangles, textures re-encoded (tools/handheld_glb.py).

- `laptop.blx`: the laptop from "Night Club" by MBRODERI2 (https://sketchfab.com/3d-models/night-club-51698a2a7171450ea40438a5dbc105f5), CC BY 4.0, the same club furniture kit as models/club, taken out on its own (tools/glb_pick.py) and shipped obfuscated (tools/obf_glb.py).

- `bomb.blx`: "Bomb" by heedongq (https://sketchfab.com/heedongq), from https://sketchfab.com/3d-models/bomb-de254bd2521c49db9d4710829cf42868. CC BY 4.0 (http://creativecommons.org/licenses/by/4.0/). The same file as Nineties Action Hero's (its tools/bomb_import.py: transforms applied, scaled, texture shrunk with its emissive added), shown at 0.8 of that size; the wires to cut, the cut-order tag and the status light are the game's own. Shipped obfuscated (tools/obf_glb.py).

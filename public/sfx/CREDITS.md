# Sound credits

All recorded sounds here are CC0 (public domain) or under the Pixabay Content License: free to use and change, also commercially, no credit required. Credited anyway.

| Sounds | Source | Licence |
|---|---|---|
| The Technician's drone, rotors (`drone_loop`, an 8 s loop cut from the recording, shipped as obfuscated .blx) | **Drone fly** by klemenflerin, Pixabay | Pixabay Content License |
| Rifle shots (5.56 for SWAT, 7.62x39 for suspects and terrorist players), AR magazine out/in, charging handle, bolt release (`sg_*`) | **Snake's Authentic Gun Sounds** by SnakeF8, https://f8studios.itch.io/snakes-authentic-gun-sounds | Free for commercial use, credit not required (credited anyway) |
| Pistol shots and handling, dry fire, selector (`pistol*`, `click`, `selector*`, `lock`) | **The Free Firearm Sound Library** (AR-15 and Walther PPQ recordings), mirrored at https://github.com/buddingmonkey/FreeFirearmsSFXLibrary | CC0 |
| Doors, lock rattle, unlock, cuffs, wire snip (`door_*`, `locked*`, `unlock`, `cuff*`, `snip*`) | **RPG Audio** by Kenney (kenney.nl), via https://github.com/Boyquotes/kenney-rpg-audio-for-godot | CC0 |
| Being hit by a bullet (`hurt_u1`) | "Combat Impact" (352458) by Universfield, from https://pixabay.com/sound-effects/ (trimmed of its silence, levelled) | Pixabay Content License |
| Door kicks, bullet impacts, grenade bounces, breaker clunk, carpet and snow footsteps (`kick*`, `impact*`, `clink*`, `hurt*`, `power*`, `step_carpet*`, `step_snow*`) | **Impact Sounds** by Kenney, via https://github.com/Boyquotes/kenney-impact-sounds-for-godot | CC0 |
| Footsteps on concrete, metal, wood, gravel and grass (`step_concrete*`, `step_metal*`, `step_wood*`, `step_gravel*`, `step_grass*`, shipped as obfuscated .blx) | **Footsteps Sound Kit** (free sample set, supplied by Jordan): Pavement Tiles, Low Metal, Creaking Wood Floor, Stones, Ground | Licence to confirm |
| Explosions, flashbang (`boom*`, `flashbang*`) | **Sci-Fi Sounds** by Kenney, via https://github.com/Boyquotes/kenney-sci-fi-sounds-for-godot | CC0 |
| Menu and confirmation tones (`ui*`, `ok`, `error`) | **Interface Sounds** by Kenney, via https://github.com/Calinou/kenney-interface-sounds | CC0 |
| Race-car engine (`engine_f1`) | **grandprix** by freesound_community, from Pixabay (the file was named freesound_community-grandprix-61253) | Pixabay Content License |

Cut, converted to mono MP3 and level-matched by `tools/build_sfx.py`; the engine is cut into a seamless 16 s loop by `tools/engine_loop.py`. Rain, thunder, smoke hiss, ear ringing and the night-vision whine are synthesised in `public/js/audio.js`.

## Hostage voices (`vo_c_*`)

| Sounds | Source | Licence |
|---|---|---|
| Sobbing, man (`vo_c_cry_m_*`) | **crying male** by freesound_community, from Pixabay (crying-male-103153) | Pixabay Content License |
| Sobbing, woman (`vo_c_cry_f_*`) | **woman sobbing** by Dragon Studio, from Pixabay (woman-sobbing-372482) | Pixabay Content License |
| Relieved sigh (`vo_c_sigh_*`) | **male sigh** by freesound_community, from Pixabay (male-sigh-6763) | Pixabay Content License |
| Cry when hit (`vo_c_die_*`) | **male death sound** by vinodadora, from Pixabay (male-death-sound-128357) | Pixabay Content License |
| "Help! Help!" (`vo_c_help_*`) | **help help** by u_q2b5lx2vqb, from Pixabay (help-help-322552) | Pixabay Content License |

Cut and level-matched by `tools/build_hostage_vo.py`. Each take has one voice; the other version (a woman's sigh and cry when hit,
a man's "help") is the same take pitch-shifted with its formants.

## Club music (`club_music.blx`)

**dance** by atlasaudio, from Pixabay (dance-518070), Pixabay Content License. Shipped as .blx (tools/obf_audio.py).

## Stadium crowd (`stadium_crowd.blx`)

**stadium roar** by mrmark81, from Pixabay (stadium-roar-concert-for-hire-message-me-471943), Pixabay Content License. Made into a
seamless 24 s mono loop (its last 2 s cross-faded into its start). Shipped as .blx (tools/obf_audio.py).

## Casino floor (`casino_floor.blx`)

**Pachinko ambience** from freesound_community, via Pixabay (pachinko-ambience-72179), Pixabay Content License. Made into a seamless
41 s mono loop (its last 2.5 s cross-faded into its start). Shipped as .blx (tools/obf_audio.py).

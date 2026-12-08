# Mission pictures (public/img/maps/<id>.jpg)

Rendered from the game itself in the headset simulator (test/vr.py), with every model loaded (not ?lite) and QUALITY graphics.
The player is moved to each viewpoint first, so the rooms, lamps and models that depend on where you stand are the ones you would see.

- `plan.mjs`: picks each map's biggest rooms and two outside views into plan.json (paths in it point to /tmp/shots: copy the folder there).
- `run.py [map ...]`: renders those candidates (cap.tmpl.js): four corners of each room at eye height and high, and the outside views.
- `custom.py [map ...]`: renders hand-placed views from views.json (custom.tmpl.js): `[name, camera xyz, look-at xyz, fov, exposure, floor y]`.
- `sheet.py <map>`: a contact sheet of a map's candidates to choose from.
- A view's 7th value is a burst count: that many pictures 0.35 s apart (the Grand Prix's cars). The player stands 3 m behind the
  camera so his own body stays out of shot. `VIEWS=<file> custom.py` uses another views file.

Pictures in the game (8 Dec 2026): mansion (outside, dusk), terminal (low in a corridor between container stacks, the cranes and a truck at its end), grandprix (on the circuit beside
the pit wall, cars coming down the straight and the pits and lounges to the left: two frames of the same camera combined, as the
cars come by one at a time), airport (the
terminal at night), casino (the slot floor), stadium (the pitch and stands at night), club (the stage from the balcony), winery (from a drone over the west corner at dusk,
brightened: the roof terrace party and the front stairs up to it), bank (the banking hall). Saved at 960x540, JPEG quality 80.

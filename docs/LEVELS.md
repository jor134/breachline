# How levels are built in BREACHLINE (You Can't Hide)

BREACHLINE is a co-op VR SWAT game for Meta Quest, played in the browser (WebXR + three.js) and shipped to the Horizon Store as a
web-app wrapper. Up to four players clear a building of armed suspects, rescue hostages and defuse bombs. AI officers fill empty
slots. This document explains how a level goes from a few lists of numbers to a playable, rendered map.

## The core idea: a level is data plus a shared engine

Each map is split into two files:

| File | What it is | Where it runs |
|---|---|---|
| `public/js/core/maps/<id>.js` | The **plan**: rooms, doors, glass, furniture, stairs, spawn, exit, and the spots where suspects, hostages and bombs can appear. Plain JavaScript data, no graphics. | On the server (a Cloudflare Durable Object runs the authoritative simulation) **and** in the browser |
| `public/js/maps/<id>-gfx.js` | The **look**: sky, fog and lighting, terrain, roofs, outside scenery, decoration that doesn't collide. | Browser only |

The shared engine `public/js/core/level.js` (`buildLevel(id)`) reads the plan and builds everything gameplay needs from it:

- walls
- door entities
- collision boxes
- bullet and sight rays
- a navigation grid for the AI

The renderer `public/js/gfx.js` builds the matching visible geometry from the same plan, then calls the map's `-gfx.js` file for
everything extra. The server and the client build from identical data, so a wall the player sees is exactly where the server
stops bullets.

Nothing in the plan is a mesh. There's no hand-modelled level geometry: walls, floors, doorframes, furniture and stairs are all
generated.

## Coordinates and units

- Metres throughout. **x** runs east, **z** runs south, **y** is up.
- Plans snap to a **0.5 m grid** (`U = 0.5`). Room corners, openings and glass all sit on grid lines.
- Wall thickness is `T = 0.2` m.
- `H` is the storey height (3.2 m on the mansion) and `DOOR_H` the door height (2.1 m).
- Floors are numbered by storey: `0` is ground, `-1` basement, `1` upstairs, and so on.
- `YARD` is the rectangle the whole playable area fits in, including outdoors. The nav grid covers it.

## Anatomy of a map plan (the Mansion as the example)

`core/maps/mansion.js` exports constants and then a default object the engine reads:

```js
export default {
  id: 'mansion', name: 'MANSION', op: 'Operation GILDED CAGE', H, DOOR_H, YARD, layers: 3, layerFloor: [-1, 0, 1],
  spawn: SPAWN, exit: EXIT, breaker: BREAKER, cars: [CAR], rooms: ROOMS, openings: OPENINGS, glass: GLASS, furniture: FURNITURE,
  spots: { s: SUSPECT_SPOTS, c: CIV_SPOTS, b: BOMB_SPOTS }, veg: VEG, counts: { s: 9, c: 5, b: 2 }, time: 720,
  stairs: [{ ...STAIR, yb: -H, n: 2 }], foot: FOOT,
  lobby: {...}, story: [...], brief: [...],
  surfaces, floorRay, solidFloor, terrainY, floorAt,
  indoor: ..., onStairs: ..., inside: ..., objective: ..., roofY: ...,
};
```

### Rooms

```js
// [floor, name, x0, z0, x1, z1, floorMaterial]
[0, 'Living room', 0, 8, 9, 16, 'wood'], [0, 'Foyer', 9, 9, 15, 16, 'marble'], ...
```

Every room is an axis-aligned rectangle on one floor. **Walls aren't listed anywhere.** The engine walks every 0.5 m edge of every
room and makes it a wall. An edge shared by two rooms becomes one interior wall, and an edge with a room on only one side becomes
an outside wall. Odd shapes (an L-shaped lounge) are just several rectangles.

The room name is a label for the space. The floor material picks the floor's texture.

### Openings: doors, arches and gaps

```js
// [floor, x0, z0, x1, z1, kind, tag?]   kind: 'door' (has a leaf), 'arch' (lintel, no leaf), 'gap' (no lintel)
[0, 11.5, 16, 12.5, 16, 'door', 'ext'], [0, 9, 12, 9, 13.5, 'arch'], ...
```

An opening is a stretch of wall line (x0 = x1 for a north–south wall, z0 = z1 for an east–west one) that is cut out of the
generated wall.

- **Doors** become networked entities: they open, close, get breached, and can be trapped.
- The optional tag: `'ext'` is an outside door (starts closed), and `'hidden'` is a concealed service door.

### Glass

```js
// [floor, x0, z0, x1, z1]   floor-to-ceiling glazing
[0, 1, 16, 8.5, 16], ...
```

Glass replaces a wall stretch. It blocks movement but not bullets or close sight.

### Furniture

```js
// [floor, x0, z0, x1, z1, height, kind, face]
[0, 5, 12.6, 8.4, 13.5, 0.8, 'sofa', '-z'], [0, 18, 11, 21.5, 12.5, 0.78, 'table'], ...
```

Each piece is a box for collision, cover and line of sight. The renderer turns the `kind` (sofa, table, shelf, bed, counter,
cabinet, crate, hedge, pool, car…) into a dressed model. `face` says which way the front points (the seat of a sofa, the opening of
a shelf, the foot of a bed).

The engine tidies furniture automatically:

- Anything within about 0.85 m of a door's swing is slid along the wall, cut down or dropped, so furniture never blocks a doorway.
- Suspect and hostage spots that land inside furniture are moved to the nearest clear point.

### Stairs, holes, lifts and ropes

- `stairs: [{ x0, x1, z0, z1, yb, n }]` is a stair footprint, its bottom height and its number of flights.
- Multi-storey maps can also list `holes` (floor openings such as atriums), `lifts`, and `ropes` (fast-rope points).

### Who and what appears where

```js
spots:  { s: SUSPECT_SPOTS, c: CIV_SPOTS, b: BOMB_SPOTS }   // [floor, x, z] candidates
counts: { s: 9, c: 5, b: 2 }                              // how many of each a mission uses
```

The map lists more candidate spots than it uses. Each mission draws a random subset from the session seed, so no two runs of the
same map have the same layout of suspects, hostages and bombs.

Optional extras:

- `susMust`, `civMust`, `bombMust`: spots that are always used, such as a hostage tied up in the vault.
- `hvt`: a boss to arrest alive.
- `pads` (Terminal): padlocked containers that hold a bomb or hostages.
- `patrolMax`: caps how many suspects walk patrols instead of holding a post.

### The rest of the mission

| Field | Meaning |
|---|---|
| `spawn` | SWAT start positions |
| `exit` | Extraction box where you walk out at the end |
| `breaker` | The building's electrical breaker: cut it and the lights go out |
| `time` | Mission clock in seconds |
| `story`, `brief` | Text on the mission board |
| `lobby` | Where the lobby view and mission board are placed |
| `cars` | Parked vehicles (solid, and cover) |
| `veg` | Trees, shrubs and pots |

### Height functions: how multi-level ground works

Rooms are flat, but maps aren't. The Mansion sits on a slope, the Terminal has a ship deck, and the Grand Prix has grandstands. Each
map supplies a few small functions that answer height questions:

- `surfaces(x, z)`: every walkable surface over a point, as `[height, navLayer]`. Inside the mansion that's basement, ground and
  upper floor. On a staircase it's the ramp heights. Outside it's the terrain.
- `terrainY(z)`: the outdoor ground height (the mansion garden steps down one storey from street to pool terrace).
- `floorRay(...)`: where a bullet or a thrown grenade hits a floor slab or the ground.
- `solidFloor(x, y, z)`: whether a point is inside a slab.
- `inside`, `indoor`, `objective`, `roofY`: whether you're indoors, whether you're in the mission area, and where rain stops.

These are why a sloped yard, a walk-out basement or a ship deck all work with the same engine.

### `extra`: map-specific solids

Big maps add things the room grid can't express through `extra({ boxes, addDoor, H })`:

- the Terminal's container stacks, ship hull and cranes
- solids on the other large maps (each has its own `extra`)

These add collision boxes, and doors if needed (container doors), and they're treated exactly like walls from there on.

## What `buildLevel` produces

`core/level.js`, in order:

1. **Walls from the room plans.** Every 0.5 m room edge becomes a wall segment, and openings and glass are removed from that set.
   The engine also works out which side of each wall is outdoors, so the renderer knows where to use exterior materials.
2. **Doors.** Each opening of kind `door` becomes a door entity with an id. Its state is sent to players every network tick as one
   character per door: closed, open or broken.
3. **Breacher panels.** A few doorway-sized stretches of wall per map are picked automatically as walls the Breacher's
   sledgehammer can smash through. The rules: walls between two rooms on the same floor, 2 m clear of doors, clear of glass and
   stairs, and spread apart, plus one outside wall for a new way in. Until a panel is smashed it's solid and the AI won't path
   through it.
4. **Furniture clean-up and collision boxes.** Everything solid ends up in one list of axis-aligned boxes, bucketed on a 4 m grid
   so collision checks stay fast.
5. **Map extras.** The `extra()` solids are added.
6. **Navigation grid.** One walkability layer per storey on the 0.5 m grid. Each cell gets its standing height from `surfaces()`,
   and it's walkable if a person-sized circle (0.235 m radius) fits there.
7. **Queries used by everything else:**
   - `findPath`: A* across layers, through doors and up stairs.
   - `rayStatic`: bullets and sight.
   - `resolveCircle`: player and NPC collision.
   - `groundY`: what height you're standing at.

`buildLevel` is pure logic with no DOM and no three.js. That's what lets the same file run inside the Cloudflare Durable Object.
The server simulates every suspect, hostage, door and bullet, and the browsers just draw the snapshots.

## How a level gets drawn

`public/js/gfx.js` builds the visible world:

- **Generic parts.** It reads the built level and makes walls (with skirting, door frames and lintels), floors and ceilings (per
  room material), glass, furniture models, stairs, doors and ceiling lights.
- **Merged geometry.** Everything static goes through a small `Builder` helper: `b('material').box(x0, x1, y0, y1, z0, z1, faces)`
  or `.quad(...)`. Geometry is merged into **one mesh per material**, so a whole map draws in a few hundred draw calls, which
  matters on a Quest. The `faces` string picks which sides of a box to emit (`'xXzZY'`: lowercase is the negative side), so hidden
  faces are never built.
- **The map's own file.** Then it calls `public/js/maps/<id>-gfx.js`, which exports:
  - `env`: sky gradient, moon or sun position, fog colour and density, shadow area, key lamps.
  - `outer()`: the material for the outside walls (stone, brick, render…).
  - `scenery({ b, THREE, H, YARD, ... })`: the bespoke dressing. On the Mansion that's the street, terraced garden, cliff and ocean,
    the cantilevered roofs and soffit lights, rugs, pendants and the TV. On the Terminal it's the quay, ship, cranes and
    containers.
- **Materials.** Most materials are procedural canvas textures (`public/js/mats.js`). Real photo textures and GLB models are used
  where they pay off (containers, cars, the riot shield, trees).
- **Weather and time of day** (`weather.js`) are applied on top: rain, fog, night with NVGs, and the lights going out when the
  breaker is cut.

## Player-made maps: the level editor

There are two editors, and both write the same format. They share the editing tools in `core/maps/edits.js`.

- **Desktop/touch editor** (`public/editor.html` + `public/js/editor.js`): you draw the plan top-down with the mouse or a finger.
- **VR editor** (`public/js/vredit.js`): you build the map around you in the headset. Open it with MAP EDITOR on the training
  board.

The format is plain JSON (documented at the top of `core/maps/custom.js`). It's essentially the same lists the built-in maps use,
plus a little extra:

```text
{ v: 1, name, creator, size: [W, D], floors: 1..3, H, time, counts: { s, c, b }, style: {...},
  rooms, openings, glass, furniture, stairs,           // same shapes as above
  spawn: [x, z], exit: [x0, z0, x1, z1], breaker, hvt,
  s: [[f, x, z]], c: [[f, x, z]], b: [[f, x, z]],       // suspect posts, hostage spots, bomb spots
  ter, trees, shrubs, pwalls, gates }                    // optional landscape: height grid, vegetation, property walls
```

`compile()` turns that JSON into a normal map definition, including generated `surfaces` / `terrainY` functions from the terrain
grid. From then on the engine, AI and renderer can't tell it apart from a built-in map. `check()` validates a map before it can be
tested or published:

- **Limits:** size 20–120 m, up to 3 floors, up to 150 rooms, 400 openings, 500 furniture pieces.
- **Required markers:** spawn and exit are present.
- **Reachability:** every suspect, hostage and bomb spot can actually be reached from the spawn.

Published maps are stored by the Worker (`/api/maps`, SQLite in a Durable Object) and show up in-game under PLAYER MAPS.

## Built-in maps at a glance

| Map | Operation | Area (m) | Nav layers | Suspects / hostages / bombs | Time | Rooms | Openings | Furniture | Uses `extra()` |
|---|---|---|---|---|---|---|---|---|---|
| Training | — | 38 × 48 | 1 | 0 / 0 / 1 | — | 10 | 10 | 10 | — |
| Mansion | Gilded Cage | 40 × 46 | 3 | 9 / 5 / 2 | 12:00 | 22 | 29 | 59 | — |
| Terminal | Iron Tide | 122 × 114 | 4 | 14 / 8 / 3 | 15:00 | 14 | 18 | 26 | yes (containers, ship, cranes) |
| Grand Prix | Chequered Flag | 160 × 82 | 2 | 14 / 7 / 3 | 15:00 | 22 | 39 | 86 | yes |
| Airport | Tailwind | 110 × 162 | 2 | 17 / 8 / 3 | 18:00 | 12 | 25 | 78 | yes |
| Casino Tower | High Roller | 132 × 150 | 6 | 22 / 10 / 2 | 22:00 | 33 | 38 | 315 | yes |
| Stadium | Final Whistle | 80 × 48 | 5 | 18 / 8 / 2 | 20:00 | 16 | 28 | 94 | yes |
| Club | Last Dance | 65 × 82 | 2 | 16 / 8 / 3 | 18:00 | 26 | 34 | 185 | yes |
| Winery | Vendimia | 156 × 142 | 2 | 18 / 8 / 3 | 20:00 | 25 | 44 | 235 | yes |
| Bank | Strongroom | 94 × 143 | 3 | 18 / 10 / 3 | 20:00 | 16 | 19 | 34 | yes |

Most maps are 150–250 lines of plan data plus 150–500 lines of scenery. The Mansion's entire plan, with every room, door, window
and piece of furniture on three floors, is about 150 lines.

## Adding a new built-in map (the checklist)

1. **Plan.** Write `core/maps/<id>.js`: rooms, openings, glass, furniture, stairs, spots, counts, spawn, exit, the height functions
   and `extra()` if needed. Register it in `MAPS` at the top of `core/level.js`.
2. **Scenery.** Write `maps/<id>-gfx.js`: `env`, `outer`, `scenery`. Register it in `MAPGFX` in `gfx.js`.
3. **Check it.**
   - Run `node test/core.test.mjs` (the engine and simulation tests).
   - Walk it in the browser at `play.html` (desktop mode works without a headset).
   - Watch the draw-call count in the log, so the map stays inside the Quest's budget.
4. **Place it on the menu.** Give it a city on the mission-select world map (`GEO` in `game.js`).
5. **Credit and protect models.** Any third-party model gets a credit line, and Sketchfab-licensed files ship obfuscated through
   `tools/obf_glb.py`.

## Design rules the engine enforces

- **Grid-snapped, rectangle-based plans.** This is what makes walls, doors and navigation automatic, and it's also what keeps a
  community editor simple enough to use in VR.
- **Gameplay geometry and art are separate.** Art can be swapped (a better container texture, a new roof) without touching
  gameplay, and gameplay changes never break the art.
- **One source of truth.** The server and every client build the level from the same data, so there are no "invisible wall"
  mismatches between what you see and what the server decides.
- **Randomised content, fixed architecture.** The building is learnable, but where the threats are changes every run.

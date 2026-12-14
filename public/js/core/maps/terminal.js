// Map: a container terminal at dusk. Container yard, yard gantries, a moored container ship with a deckhouse and deck gantries.
// Everything solid is generated here from a few layout tables; core/level.js turns it into walls, collision, rays and navigation.
// q245: the ship is twice the size it was (it is ~230 m long, so it runs well past both ends of the yard); storeys are 3.2 m again.
// q250: the ship model is used whole, the deckhouse rooms built inside its own walls.
// YARD is the whole playable area (the ship's deck included); LAND is the fenced yard itself.
import SOLIDS from './terminal-solids.js';

export const H = 3.2, DOOR_H = 2.1;
export const YARD = { x0: -50, z0: -38, x1: 162, z1: 84 };
export const LAND = { x0: -6, x1: 116 };
const DECK = 2 * H;                         // ship's main deck height
export const CL = 12.2, CL20 = 6.06, CW = 2.44, CH = 2.6;   // container length (40 ft and 20 ft), width, height

let seed = 7; const r = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };

// ---- the ship: "Container Ship" by RM02 (tools/ship_kit.py places it; keep these in step): hull, bulwark, gangways, deckhouse ----
// The model is 2.5x (q245), bow to +x, its side on the quay at z -2. Game x = SX + 2.5 * model x, z = SZ + 2.5 * model z. Its deck
// (the hatch tops) is DECK. q250: the model is used whole, and the rooms are built inside its own deckhouse walls (measured from
// the model; ship_kit.py cuts out only the insides, the doors and the bridge windows): the deck storey (its aft end is a low
// casing under the lifeboat deck, closed), the main block over it two storeys high with the funnel casing aft, and the bridge
// storey on top (DECK + 3H .. DECK + 4H).
export const SX = 36, SZ = -18.08;
export const HULL = { x0: -45.25, x1: 157.6, z0: -34.16, z1: -2.0 };   // the walkable deck; the raised forecastle beyond x1 is walled off
// the rooms' outlines, 20 cm inside the model's walls: the deck storey, the main block (floors 3, 4), the funnel casing's rooms
// (floors 3, 4), the bridge and the chart room behind it (floor 5)
// (q252: on the game's 0.5 m wall grid, the nearest line inside each model wall: off the grid every wall and door was moved onto it
// and left slits; the band between a game wall line and the model's wall is lined by terminal-gfx.js, LINING)
export const R2 = { x0: 48, x1: 58.5, z0: -29.5, z1: -6.5 }, R3 = { x0: 50.5, x1: 58.5, z0: -26.5, z1: -9.5 }, RL = { x0: 46, x1: 50.5, z0: -20.5, z1: -15.5 };
export const R5 = { x0: 53, x1: 59, z0: -23.5, z1: -12.5 }, RC = { x0: 50.5, x1: 53, z0: -21, z1: -15 };
// the model's walls round each storey's rooms (their inside faces) and the game's line for each: [floor, axis, model, game, from, to,
// openings [[u0, u1, y0, y1] from the floor]]
const DW = 2.15, WIN = [0.95, 2.75];
export const LINING = [
  [2, 'x', 47.9, 48, -29.67, -6.49, []], [2, 'x', 58.79, 58.5, -29.67, -6.49, [[-18.6, -17.4, 0, DW]]],
  [2, 'z', -29.67, -29.5, 47.9, 58.79, [[49.4, 50.6, 0, DW]]], [2, 'z', -6.49, -6.5, 47.9, 58.79, [[49.4, 50.6, 0, DW]]],
  ...[3, 4].flatMap(f => [[f, 'x', 58.79, 58.5, -26.78, -9.38, []], [f, 'z', -26.78, -26.5, 50.53, 58.79, []], [f, 'z', -9.38, -9.5, 50.53, 58.79, []],
    [f, 'x', 50.53, 50.5, -26.78, -20.75, []], [f, 'x', 50.53, 50.5, -15.41, -9.38, []],
    [f, 'x', 45.73, 46, -20.75, -15.41, []], [f, 'z', -20.75, -20.5, 45.73, 50.53, []], [f, 'z', -15.41, -15.5, 45.73, 50.53, []]]),
  [5, 'x', 58.95, 59, -23.65, -12.51, [[-22.9, -13.3, ...WIN]]], [5, 'z', -23.65, -23.5, 52.76, 58.95, [[53.6, 58.2, ...WIN]]], [5, 'z', -12.51, -12.5, 52.76, 58.95, [[53.6, 58.2, ...WIN]]],
  [5, 'x', 52.76, 53, -23.65, -21.11, []], [5, 'x', 52.76, 53, -15.04, -12.51, []],
  [5, 'z', -21.11, -21, 50.53, 52.76, []], [5, 'z', -15.04, -15, 50.53, 52.76, []], [5, 'x', 50.53, 50.5, -21.11, -15.04, []],
];
export const ANNEX = { x0: 42.9, x1: 48.0, z0: -29.67, z1: -6.49, y1: 2 * 3.2 + 2.5 };   // the low casing aft of the rooms (solid)
export const TOWER = R2;
export const TSTAIR = { x0: 53.0, x1: 54.5, z0: -19, z1: -13 };   // one flight a storey, the same footprint all the way up to the bridge; 2 m landings
// the deck's 40 ft bays between the model's lashing bridges (each bay's centre); the two bays either side of each deck gantry
// (q244: "Ship 37 With Crane" by gogiart, tools/deckcrane_kit.py), which stands across a lashing bridge, are left empty
export const LASH = [-33.92, -21.5, -9.1, 3.31, 15.72, 28.13, 60.08, 72.15, 84.55, 96.96, 109.37, 121.78, 134.2, 146.61];
const BAYS = [-27.71, -15.3, 21.93, 34.19, 66.09, 78.35, 90.76, 127.995, 140.405], BAY_LEN = 12.0;
export const DECK_CRANES = [3.31, 109.37], DC_Z = SZ;
export const GANGWAYS = [14, 76].map(a => ({ a, b: a + 16, c: a + 18.4 }));   // ramp a..b on the quay (z 1..2.5), landing b..c crossing to the deck
const RAMP = { z0: 1, z1: 2.5 };

// ---- stacks: [x0, z0, x1, z1, base y, tiers, pad index or -1] ----
export const STACKS = [], PADS = [];
// padlocked containers: [block, row, end] for yard blocks, or deck bays. Bombs and some hostages are put inside a few of these each mission.
const PAD_AT = { A: [[1, 'w'], [4, 'e']], B: [[2, 'w'], [5, 'e']], C: [[3, 'e']], E: [[1, 'w']], S1: [[1, 'w']], S9: [[7, 'e']] };
function block(id, x0, z0, cols, rows, base, maxT, len = CL) {
  for (let row = 0; row < rows; row++) for (let c = 0; c < cols; c++) {
    let t = 1 + Math.floor(r() * maxT); if (r() < 0.08) t = 0;
    const spec = (PAD_AT[id] || []).find(([rw, e]) => rw === row && ((e === 'w' && c === 0) || (e === 'e' && c === cols - 1))), end = spec ? spec[1] : '', pad = !!spec;
    if (pad) t = Math.max(1, t);
    if (!t) continue;
    const s = [x0 + c * len, z0 + row * CW, x0 + (c + 1) * len, z0 + (row + 1) * CW, base, t, -1];
    if (pad) { s[6] = PADS.length; PADS.push({ s, dir: end === 'w' ? -1 : 1, f: Math.round(base / H) }); }
    STACKS.push(s);
  }
}
block('A', 4, 34, 3, 6, 0, 4); block('B', 46, 34, 3, 6, 0, 4); block('C', 88, 34, 2, 6, 0, 3);
block('D', 4, 53, 2, 3, 0, 3); block('E', 46, 53, 3, 3, 0, 3); block('F', 88, 53, 2, 3, 0, 2);
// nine rows across the hatches between the lashing bridges, the side walkways clear
BAYS.forEach((x, i) => block('S' + (i + 1), x - BAY_LEN / 2, SZ - 4.5 * CW, 1, 9, DECK, 3, BAY_LEN));
// loose boxes on the apron for cover
STACKS.push([2, 15, 2 + CL, 15 + CW, 0, 1, -1], [96, 15, 96 + CL, 15 + CW, 0, 2, -1], [74, 24, 74 + CL20, 24 + CW, 0, 1, -1], [60, 72, 60 + CL, 72 + CW, 0, 2, -1]);
for (const p of PADS) { const [x0, z0, x1, z1, y] = p.s; p.door = p.dir < 0 ? x0 : x1; p.cz = (z0 + z1) / 2; p.y = y;
  p.crate = p.dir < 0 ? [x1 - 1.3, z0 + 0.6, x1 - 0.15, z1 - 0.6] : [x0 + 0.15, z0 + 0.6, x0 + 1.3, z1 - 0.6];   // cargo at the back; a bomb sits on top of it
  p.hostage = [p.door - p.dir * 3.5, p.cz]; p.bomb = [(p.crate[0] + p.crate[2]) / 2, p.cz]; }

// ---- cranes, trucks, floodlights ----
export const RTG = [[14, 31.8, 49.8], [62, 31.8, 49.8]];   // rubber-tyred gantries straddling a yard block: x centre, leg rows in z (z..z + 1)
export const TRUCKS = [[14, 8, 1], [50, 7.5, -1], [84, 8, 1], [34, 18, 1], [70, 17, -1], [50, 64, 1], [75, 69, -1], [96, 70, 1]].map(([x, z, d], i) => ({ x, z, d, load: true, c: i }));   // tractor + trailer, 16.5 x 2.5, along x; d = which way the cab faces
export const FLOODS = [[2, 31], [100, 31], [43, 51], [2, 66], [70, 74.6], [110, 62], [30, 31]];
export const OPS = { x0: 4, x1: 22, z0: 62, z1: 72 };
export const BREAKER = { x: 14.5, y: 1.4, z: 67.13 };
export const SPAWN = [[41.2, 75], [42.4, 75], [43.6, 75], [44.8, 75]];   // beside the exit box (on the building's side), not in it
export const EXIT = { x0: 38, x1: 48, z0: 76.6, z1: 84 };

export const ROOMS = [   // [floor, name, x0, z0, x1, z1, floor finish]
  [0, 'lobby', 4, 62, 12, 72, 'tile'], [0, 'control', 12, 62, 22, 67, 'carpet'], [0, 'electrical', 12, 67, 17, 72, 'tile'], [0, 'lockers', 17, 67, 22, 72, 'tile'],
  [2, 'mess', 48, -29.5, 58.5, -23.5, 'tile'], [2, 'hall', 48, -23.5, 58.5, -11.0, 'tile'], [2, 'galley', 48, -11.0, 53.0, -6.5, 'tile'], [2, 'stores', 53.0, -11.0, 58.5, -6.5, 'tile'],
  [3, 'hall', 50.5, -26.5, 55.5, -9.5, 'tile'], [3, 'cabin', 55.5, -26.5, 58.5, -21.0, 'carpet'], [3, 'cabin', 55.5, -21.0, 58.5, -15.5, 'carpet'], [3, 'office', 55.5, -15.5, 58.5, -9.5, 'carpet'],
  [3, 'lounge', 46, -20.5, 50.5, -15.5, 'carpet'],
  [4, 'hall', 50.5, -26.5, 55.5, -9.5, 'tile'], [4, 'cabin', 55.5, -26.5, 58.5, -20.0, 'carpet'], [4, 'cabin', 55.5, -20.0, 58.5, -15.0, 'carpet'], [4, 'captain', 55.5, -15.0, 58.5, -9.5, 'carpet'],
  [4, 'radio', 46, -20.5, 50.5, -15.5, 'tile'],
  [5, 'bridge', 53, -23.5, 59, -12.5, 'tile'], [5, 'chart', 50.5, -21, 53, -15, 'tile'],
];
export const OPENINGS = [
  [0, 7, 72, 8, 72, 'door', 'ext'], [0, 7.5, 62, 8.5, 62, 'door', 'ext'], [0, 12, 64, 12, 65, 'door'], [0, 12, 69, 12, 70, 'door'], [0, 17, 70, 17, 71, 'door'],
  [2, 58.5, -18.6, 58.5, -17.4, 'door', 'ext'], [2, 49.4, -29.5, 50.6, -29.5, 'door', 'ext'], [2, 49.4, -6.5, 50.6, -6.5, 'door', 'ext'],
  [2, 50, -23.5, 51, -23.5, 'door'], [2, 50, -11.0, 51, -11.0, 'door'], [2, 56, -11.0, 57, -11.0, 'door'],
  [3, 55.5, -24.3, 55.5, -23.3, 'door'], [3, 55.5, -18.8, 55.5, -17.8, 'door'], [3, 55.5, -12.8, 55.5, -11.8, 'door'], [3, 50.5, -18.6, 50.5, -17.6, 'door'],
  [4, 55.5, -24.3, 55.5, -23.3, 'door'], [4, 55.5, -18.0, 55.5, -17.0, 'door'], [4, 55.5, -12.8, 55.5, -11.8, 'door'], [4, 50.5, -18.6, 50.5, -17.6, 'door'],
  [5, 53, -20.8, 53, -19.2, 'gap'],
];
export const GLASS = [
  [0, 13, 62, 21, 62], [0, 4, 64, 4, 70],
  [5, 59, -22.9, 59, -13.3], [5, 53.6, -23.5, 58.2, -23.5], [5, 53.6, -12.5, 58.2, -12.5],
];
export const FURNITURE = [   // [floor, x0, z0, x1, z1, height, kind, face]
  [0, 13, 62.4, 21, 63.2, 0.76, 'counter', '+z'], [0, 13.2, 66.2, 15.6, 66.9, 1.9, 'shelf', '-z'], [0, 19.4, 65.6, 21.8, 66.8, 0.76, 'table'],
  [0, 4.2, 66.6, 5, 70.4, 0.45, 'sofa', '+x'], [0, 9.4, 70.8, 11.8, 71.8, 1.0, 'counter', '-z'],
  [0, 12.2, 71.2, 13.6, 71.8, 1.9, 'cabinet', '-z'], [0, 17.2, 67.2, 21.8, 67.7, 1.9, 'cabinet', '+z'], [0, 21.3, 68.2, 21.8, 71.8, 1.9, 'cabinet', '-x'], [0, 18.4, 69.2, 20.4, 69.8, 0.45, 'table'],
  [2, 52.2, -28.4, 55.0, -27.4, 0.76, 'table'], [2, 55.5, -28.4, 58.2, -27.4, 0.76, 'table'], [2, 52.2, -25.8, 55.0, -24.8, 0.76, 'table'], [2, 55.5, -25.8, 58.2, -24.8, 0.76, 'table'],
  [2, 48.3, -10.6, 48.9, -7.4, 0.92, 'counter', '+x'], [2, 53.4, -7.1, 58.2, -6.62, 1.9, 'shelf', '-z'], [2, 57.9, -10.6, 58.38, -8.6, 1.9, 'shelf', '-x'],
  [3, 56.8, -26.3, 58.38, -24.9, 0.55, 'bed', '-x'], [3, 56.8, -20.7, 58.38, -19.3, 0.55, 'bed', '-x'], [3, 56.0, -12.0, 58.2, -10.8, 0.76, 'table'],
  [3, 46.2, -20.2, 47.0, -16.0, 0.45, 'sofa', '+x'],
  [4, 56.8, -26.3, 58.38, -24.9, 0.55, 'bed', '-x'], [4, 56.8, -19.7, 58.38, -18.3, 0.55, 'bed', '-x'], [4, 56.8, -14.6, 58.38, -13.2, 0.55, 'bed', '-x'], [4, 56.0, -11.0, 58.2, -9.9, 0.76, 'table'],
  [4, 46.2, -20.3, 47.4, -19.6, 0.9, 'console', '+z'], [4, 49.8, -20.2, 50.38, -16.0, 1.9, 'cabinet', '-x'],
  [5, 58.15, -22.2, 58.65, -14.0, 1.05, 'console', '+x'], [5, 56.4, -18.4, 57.0, -17.6, 1.1, 'binnacle'], [5, 51.2, -16.5, 52.6, -15.7, 0.9, 'table'],
];
export const SUSPECT_SPOTS = [
  [0, 16, 12.8], [0, 52, 14], [0, 88, 13], [0, 32, 22.5], [0, 70, 22], [0, 102, 24], [0, 8, 26], [0, 44, 31], [0, 86, 31.5],
  [0, 43, 40], [0, 85, 42], [0, 43, 57], [0, 85, 58], [0, 1.5, 40], [0, 114, 45], [0, 30, 51], [0, 62, 51], [0, 100, 51],
  [0, 36, 64], [0, 60, 68.5], [0, 95, 64], [0, 26, 72],
  [0, 8, 66], [0, 17, 64.5], [0, 19.5, 70.6],
  [2, -40, -4.5], [2, 22, -4.5], [2, 75, -4.5], [2, 125, -4.5], [2, -20, -31.5], [2, 35, -31.5], [2, 90, -31.5], [2, 140, -31.5],
  [2, 9.5, -18], [2, 115.5, -18], [2, -41, -18], [2, 152, -18], [2, 59.4, -18],
  [2, 50, -26.5], [2, 50, -18], [2, 50, -9], [2, 56, -10], [3, 52, -25], [3, 57, -17], [3, 48, -17], [3, 52, -11], [4, 52, -25], [4, 57, -23], [4, 48, -18.5], [5, 55, -21.5],
];
export const CIV_SPOTS = [[0, 9, 68.5], [0, 18, 64.6], [0, 20, 71], [2, 51, -8], [3, 56, -23], [3, 57, -13], [0, 70, 62], [2, 56, -26], [4, 57, -12]];
export const HVT = { at: [5, 56, -16], guards: [[5, 57.4, -22], [5, 51.8, -17.5]] };

// ---- shape helpers ----
const inR = (R, x, z) => x > R.x0 && x < R.x1 && z > R.z0 && z < R.z1;
const inB = (R, x, z) => x >= R.x0 && x <= R.x1 && z >= R.z0 && z <= R.z1;
const ROOF5 = [R5, RC], MAIN = [R3, RL];
const inAny = (L, x, z) => L.some(R => inB(R, x, z));
export const inTower = (x, z) => inB(R2, x, z) || inAny(MAIN, x, z) || inAny(ROOF5, x, z);
export const inTStair = (x, z) => x > TSTAIR.x0 && x < TSTAIR.x1 && z > TSTAIR.z0 && z < TSTAIR.z1;
const stairT = z => (TSTAIR.z1 - z) / (TSTAIR.z1 - TSTAIR.z0), stairUp = z => Math.min(1, stairT(z) / 0.85) * H;
// the floor planes over the deck storey, k = 1..4 (y DECK + kH): where each is
const plane = (k, x, z) => k === 1 ? inB(R2, x, z) || inAny(MAIN, x, z) : k < 4 ? inAny(MAIN, x, z) : inAny(ROOF5, x, z);
// the deckhouse's roof over here (the top of the highest storey standing here), or NaN
const dhTop = (x, z) => inAny(ROOF5, x, z) ? DECK + 4 * H : inAny(MAIN, x, z) ? DECK + 3 * H : inB(R2, x, z) ? DECK + H : NaN;
const inOps = (x, z) => x >= OPS.x0 && x <= OPS.x1 && z >= OPS.z0 && z <= OPS.z1;
function gangAt(x, z) {   // height of a gangway surface here, or NaN
  for (const g of GANGWAYS) { if (x >= g.a && x < g.b && z > RAMP.z0 && z < RAMP.z1) return (x - g.a) * DECK / 16; if (x >= g.b && x <= g.c && z > HULL.z1 - 0.01 && z < RAMP.z1) return DECK; }
  return NaN;
}
const onHull = (x, z) => x >= HULL.x0 && x <= HULL.x1 && z >= HULL.z0 && z <= HULL.z1;
function padIn(x, z) { for (const p of PADS) { const [x0, z0, x1, z1] = p.s; if (x > x0 && x < x1 && z > z0 && z < z1) return p; } return null; }
function stackTop(x, z) { for (const s of STACKS) if (x > s[0] && x < s[2] && z > s[1] && z < s[3]) return s[4] + s[5] * CH; return -Infinity; }

// Every walkable surface over (x, z) as [height, nav layer]. Layers: 0 ground, 1 main deck, 2 and 3 the upper tower floors.
function surfaces(x, z) {
  if (inTower(x, z)) {
    if (inTStair(x, z)) { const up = stairUp(z); return stairT(z) > 0.85 ? [[DECK + H, 2], [DECK + 2 * H, 3], [DECK + 3 * H, 4]] : [[DECK + up, 1], [DECK + H + up, 2], [DECK + 2 * H + up, 3]]; }
    const o = []; if (inB(R2, x, z)) o.push([DECK, 1]); if (inAny(MAIN, x, z)) o.push([DECK + H, 2], [DECK + 2 * H, 3]); if (inAny(ROOF5, x, z)) o.push([DECK + 3 * H, 4]); return o;
  }
  const g = gangAt(x, z); if (!Number.isNaN(g)) return [[g, g < H ? 0 : 1]];
  if (onHull(x, z)) return [[DECK, 1]];
  return z >= 0 ? [[0, 0]] : [];
}
const WATER = -2.5;
function floorRay(ox, oy, oz, dx, dy, dz, best) {
  if (Math.abs(dy) > 1e-9) {
    for (const k of [1, 2, 3, 4]) { const py = DECK + k * H, t = (py - oy) / dy; if (t <= 1e-6 || t >= best) continue; const x = ox + dx * t, z = oz + dz * t;
      if (inTStair(x, z) && k < 4) continue;
      if (plane(k, x, z)) best = t; }
    { const t = (0 - oy) / dy; if (t > 1e-6 && t < best && oz + dz * t >= 0) best = t; }
    { const t = (WATER - oy) / dy; if (t > 1e-6 && t < best) best = t; }
  }
  for (const g of GANGWAYS) {   // ramp plane y = (x - a) * 0.4
    const k = DECK / 16, den = dy - k * dx; if (Math.abs(den) < 1e-9) continue; const t = -(oy - k * (ox - g.a)) / den;
    if (t > 1e-6 && t < best) { const x = ox + dx * t, z = oz + dz * t; if (x > g.a && x < g.b && z > RAMP.z0 && z < RAMP.z1) best = t; }
  }
  return best;
}
function solidFloor(x, y, z) {
  if (y < WATER) return true;
  if (z >= 0 && y < 0) return true;
  if (inTower(x, z)) { const top = dhTop(x, z); if (y > top - 0.2 && y < top + 0.3) return true;
    for (let k = 1; k < 4; k++) { const py = DECK + k * H; if (y < py && y > py - 0.2 && plane(k, x, z) && !inTStair(x, z)) return true; } }
  const g = gangAt(x, z); if (!Number.isNaN(g) && y < g && y > g - 0.25) return true;
  return false;
}
// What a footstep sounds like here.
function floorAt(x, z, y) {
  if (inTower(x, z) && !inTStair(x, z)) { const f = Math.round(y / H); for (const rm of ROOMS) if (rm[0] === f && x >= rm[2] && x <= rm[4] && z >= rm[3] && z <= rm[5]) return rm[6] === 'carpet' ? 'carpet' : 'metal'; }
  if (inOps(x, z) && y < 1) { for (const rm of ROOMS) if (rm[0] === 0 && x >= rm[2] && x <= rm[4] && z >= rm[3] && z <= rm[5]) return rm[6] === 'carpet' ? 'carpet' : 'concrete'; }
  if (y > 0.5 || padIn(x, z) || !Number.isNaN(gangAt(x, z))) return 'metal';
  return 'concrete';
}
function inside(x, z, y) {
  if (inTower(x, z)) return y < dhTop(x, z);
  if (inOps(x, z)) return y < H;
  const p = padIn(x, z); return !!p && y < p.y + CH;
}
function roofY(x, z) {
  if (inTower(x, z)) return dhTop(x, z) + 0.3; if (inOps(x, z)) return H + 0.3;
  const t = stackTop(x, z); if (t > -Infinity) return t;
  const g = gangAt(x, z); if (!Number.isNaN(g)) return g;
  return onHull(x, z) ? DECK : z >= 0 ? 0 : WATER;
}
const terrainY = (z, x = 50) => roofY(x, z);

// Solids that are not room walls: containers, hull, bulwark, gangway sides, cranes, trucks, poles, fence; and the container doors.
function extra({ boxes, addDoor }) {
  const box = (kind, x0, x1, y0, y1, z0, z1, o = {}) => boxes.push(Object.assign({ f: Math.round(y0 / H), kind, x0, x1, y0, y1, z0, z1 }, o));
  for (const s of STACKS) {
    const [x0, z0, x1, z1, y, t, pi] = s;
    if (pi < 0) { box('cont', x0, x1, y, y + t * CH, z0, z1); continue; }
    const p = PADS[pi], w = 0.1, back = p.dir < 0 ? [x1 - w, x1] : [x0, x0 + w];
    box('cont', x0, x1, y, y + CH, z0, z0 + w, { pad: pi }); box('cont', x0, x1, y, y + CH, z1 - w, z1, { pad: pi });
    box('cont', back[0], back[1], y, y + CH, z0, z1, { pad: pi }); box('cont', x0, x1, y + CH - 0.1, y + CH, z0, z1, { pad: pi });
    if (t > 1) box('cont', x0, x1, y + CH, y + t * CH, z0, z1);
    box('furn', p.crate[0], p.crate[2], y, y + 0.85, p.crate[1], p.crate[3], { sub: 'crate' });
    const d = 0.04, xe = p.door, h = CH - 0.15;
    p.doorId = addDoor({ f: p.f, x0: xe, z0: z0 + w, x1: xe, z1: z1 - w, horiz: false, h, hidden: false, cx: xe, cz: p.cz, y, exterior: true, pad: pi, swing: p.dir < 0 ? -1 : 1,
      box: { kind: 'door', x0: xe - d, x1: xe + d, z0: z0 + w, z1: z1 - w, y0: y, y1: y + h } }).id;
  }
  box('hull', HULL.x0, HULL.x1, -3, DECK, HULL.z0, HULL.z1);
  const BW = DECK + 1.1, gaps = GANGWAYS.map(g => [g.b, g.c]);
  let x = HULL.x0; for (const [a, c] of gaps) { box('bulwark', x, a, DECK, BW, HULL.z1 - 0.3, HULL.z1); x = c; } box('bulwark', x, HULL.x1, DECK, BW, HULL.z1 - 0.3, HULL.z1);
  box('bulwark', HULL.x0, HULL.x1, DECK, BW, HULL.z0, HULL.z0 + 0.3); box('bulwark', HULL.x0, HULL.x0 + 0.3, DECK, BW, HULL.z0, HULL.z1);
  // the model's own things on the deck (lashing bridges, the low walls, lifeboat davits, ladders), from ship_kit.py, and the closed
  // casing aft of the deckhouse rooms
  for (const [x0, x1, z0, z1] of SOLIDS) box('mass', x0, x1, DECK, DECK + 2.6, z0, z1);
  box('mass', ANNEX.x0, ANNEX.x1, DECK, ANNEX.y1, ANNEX.z0, ANNEX.z1);
  box('bulwark', HULL.x1 - 0.3, HULL.x1 + 24, DECK, DECK + 4, HULL.z0, HULL.z1);   // the raised forecastle
  for (const g of GANGWAYS) {   // steel side panels the full height of the ramp; the landing is a plate bridging to the deck
    box('gang', g.a, g.b, 0, DECK + 1.1, RAMP.z0 - 0.06, RAMP.z0); box('gang', g.a, g.c, 0, DECK + 1.1, RAMP.z1, RAMP.z1 + 0.06);
    box('gang', g.c, g.c + 0.06, DECK - 0.2, DECK + 1.1, HULL.z1, RAMP.z1 + 0.06); box('gang', g.b - 0.06, g.b, DECK - 0.2, DECK + 1.1, HULL.z1, RAMP.z0);
    box('plat', g.b, g.c, DECK - 0.2, DECK, HULL.z1, RAMP.z1);
  }
  box('edge', LAND.x0, LAND.x1, 0, 1.05, 0, 0.25);   // quay safety rail
  // q242: the gantry model's (terminal-gfx.js): at each leg row its two wheel bogies and two legs, and the engine house on the
  // crossbeam between them (you can walk under the crossbeam, between the legs)
  for (const [cx, za, zb] of RTG) for (const z of [za + 0.5, zb + 0.5]) {
    for (const s of [-1, 1]) { box('crane', cx + s * 3.4 - (s < 0 ? 2.6 : 0), cx + s * 3.4 + (s > 0 ? 2.6 : 0), 0, 1.6, z - 0.6, z + 0.6); box('crane', cx + s * 4.6 - 0.9, cx + s * 4.6 + 0.9, 1.6, 22, z - 0.7, z + 0.7); }
    box('crane', cx - 3.8, cx + 3.8, 4, 8, z - 1.4, z + 1.4);
  }
  for (const cx of DECK_CRANES) for (const s of [-1, 1]) {   // each side: two legs on a sill along the walkway's outer edge
    const z0 = DC_Z + s * 12.4, z1 = DC_Z + s * 15.4, za = Math.min(z0, z1), zb = Math.max(z0, z1);
    box('crane', cx - 9, cx - 2.5, DECK, DECK + 26.5, za, zb); box('crane', cx + 2.5, cx + 9, DECK, DECK + 26.5, za, zb); box('crane', cx - 2.5, cx + 2.5, DECK, DECK + 1.6, za, zb);
  }
  for (const t of TRUCKS) box('truck', t.x, t.x + 16.5, 0, t.load ? 4.0 : 3.1, t.z, t.z + 2.5, { truck: t.c });
  for (const [fx, fz] of FLOODS) box('pole', fx - 0.35, fx + 0.35, 0, 24, fz - 0.35, fz + 0.35);
  box('fence', LAND.x0, EXIT.x0, 0, 2.6, 76, 76.08); box('fence', EXIT.x1, LAND.x1, 0, 2.6, 76, 76.08);
  box('fence', -5.6, -5.52, 0, 2.6, 0, 76); box('fence', 115.52, 115.6, 0, 2.6, 0, 76);
  box('furn', 37.4, 38, 0, 1.2, 75.6, 76.6, { sub: 'booth' }); box('furn', 48, 50.4, 0, 2.6, 74.2, 76, { sub: 'guard' });
}

export default {
  id: 'terminal', name: 'TERMINAL', op: 'Operation IRON TIDE', H, DOOR_H, YARD, layers: 5, layerFloor: [0, 2, 3, 4, 5],
  spawn: SPAWN, exit: EXIT, breaker: BREAKER, cars: [], rooms: ROOMS, openings: OPENINGS, glass: GLASS, furniture: FURNITURE,
  spots: { s: SUSPECT_SPOTS, c: CIV_SPOTS, b: [] }, pads: PADS, hvt: HVT, veg: null, counts: { s: 14, c: 8, b: 3, padCivs: 2 }, time: 900, patrolMax: 32,
  stairs: [{ ...TSTAIR, yb: DECK, n: 3 }],
  lobby: { x: 48.6, y: 1.5, z: 78.6, tx: 43, tz: 80 },
  story: ["A smuggling crew was caught moving weapons through the port. Cornered,", "they took the night shift hostage and rigged containers to blow.", "Harbour police are pinned at the gate. The ship sails at dawn."],
  brief: ['Armed crew hold the port: 8 hostages, 3 bombs in padlocked', 'containers. Cut the lock, open up, defuse. 15:00. The boss is on', "the ship's bridge with two guards: take him alive."],
  surfaces, floorRay, solidFloor, terrainY, floorAt, extra,
  onStairs: inTStair, inside, objective: (x, z) => z < 60, roofY,
};

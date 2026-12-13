// Map: a container terminal at dusk. Container yard, yard gantries, a moored container ship with a deckhouse and deck gantries.
// Everything solid is generated here from a few layout tables; core/level.js turns it into walls, collision, rays and navigation.
// q245: the ship is twice the size it was (it is ~230 m long, so it runs well past both ends of the yard); storeys are 3.2 m again.
// YARD is the whole playable area (the ship's deck included); LAND is the fenced yard itself.
export const H = 3.2, DOOR_H = 2.1;
export const YARD = { x0: -50, z0: -38, x1: 162, z1: 84 };
export const LAND = { x0: -6, x1: 116 };
const DECK = 2 * H;                         // ship's main deck height
export const CL = 12.2, CL20 = 6.06, CW = 2.44, CH = 2.6;   // container length (40 ft and 20 ft), width, height

let seed = 7; const r = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };

// ---- the ship: "Container Ship" by RM02 (tools/ship_kit.py places it; keep these in step): hull, bulwark, gangways, deckhouse ----
// The model is 2.5x (q245; 1.25x in q243 was half size), bow to +x, its side on the quay at z -2. Game x = SX + 2.5 * model x,
// z = SZ + 2.5 * model z. Its deck (the hatch tops) is DECK; the deckhouse stands mid-ship: a storey of rooms, a narrower storey
// over it and the bridge on top, each storey stretched to H.
export const SX = 36, SZ = -18.08;
export const HULL = { x0: -45.25, x1: 157.6, z0: -34.16, z1: -2.0 };   // the walkable deck; the raised forecastle beyond x1 is walled off
// the deckhouse, by floor (2 the main deck, 3, 4 the bridge), set 20 cm inside the model's walls
export const DH = { 2: { x0: 43.0, x1: 58.8, z0: -29.4, z1: -6.75 }, 3: { x0: 48.2, x1: 58.8, z0: -29.4, z1: -6.75 }, 4: { x0: 49.95, x1: 59.8, z0: -26.63, z1: -9.53 } };
export const WINGS = [{ x0: 56.75, x1: 60.0, z0: -33.58, z1: -26.63 }, { x0: 56.75, x1: 60.0, z0: -9.53, z1: -2.58 }];   // the bridge wings, open decks at floor 4
export const TOWER = DH[2];
export const TSTAIR = { x0: 50.3, x1: 51.8, z0: -20.6, z1: -15.6 };   // one flight a storey, the same footprint all the way up; its top lands on the bridge
// the deck's 40 ft bays between the model's lashing bridges (x of each bay's aft end); one bay fore and one aft are left empty, each
// under a deck gantry (q244: "Ship 37 With Crane" by gogiart, tools/deckcrane_kit.py, at its own size since q245)
const BAYS_AFT = [-34.5, -22, -9.5, 3.25, 15.75, 28.25], BAYS_FORE = [59.75, 72.25, 84.75, 97.5, 110, 122.5, 135];
export const DECK_CRANES = [-3.125, 103.75], DC_Z = SZ;
export const GANGWAYS = [14, 76].map(a => ({ a, b: a + 16, c: a + 18.4 }));   // ramp a..b on the quay (z 1..2.5), landing b..c crossing to the deck
const RAMP = { z0: 1, z1: 2.5 };

// ---- stacks: [x0, z0, x1, z1, base y, tiers, pad index or -1] ----
export const STACKS = [], PADS = [];
// padlocked containers: [block, row, end] for yard blocks, or deck bays. Bombs and some hostages are put inside a few of these each mission.
const PAD_AT = { A: [[1, 'w'], [4, 'e']], B: [[2, 'w'], [5, 'e']], C: [[3, 'e']], E: [[1, 'w']], S1: [[1, 'w']], S11: [[7, 'e']] };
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
// nine rows across the hatches, the side walkways clear (the first fore bay starts a little late: a passage past the deckhouse front)
[...BAYS_AFT.filter((x, i) => i !== 2), ...BAYS_FORE.filter((x, i) => i !== 3)].forEach((x, i) => block('S' + (i + 1), i === 5 ? 60.15 : x + 0.15, SZ - 4.5 * CW, 1, 9, DECK, 3));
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
  [2, 'mess', 43.0, -29.4, 58.8, -22.2, 'tile'], [2, 'hall', 43.0, -22.2, 58.8, -14.4, 'tile'], [2, 'galley', 43.0, -14.4, 51.0, -6.75, 'tile'], [2, 'stores', 51.0, -14.4, 58.8, -6.75, 'tile'],
  [3, 'hall', 48.2, -29.4, 53.0, -6.75, 'tile'], [3, 'cabin', 53.0, -29.4, 58.8, -23.7, 'carpet'], [3, 'cabin', 53.0, -23.7, 58.8, -18.0, 'carpet'], [3, 'office', 53.0, -18.0, 58.8, -12.4, 'carpet'], [3, 'cabin', 53.0, -12.4, 58.8, -6.75, 'carpet'],
  [4, 'bridge', 49.95, -26.63, 59.8, -9.53, 'tile'],
];
export const OPENINGS = [
  [0, 7, 72, 8, 72, 'door', 'ext'], [0, 7.5, 62, 8.5, 62, 'door', 'ext'], [0, 12, 64, 12, 65, 'door'], [0, 12, 69, 12, 70, 'door'], [0, 17, 70, 17, 71, 'door'],
  [2, 43.0, -18.8, 43.0, -17.8, 'door', 'ext'], [2, 58.8, -18.8, 58.8, -17.8, 'door', 'ext'], [2, 47, -29.4, 48, -29.4, 'door', 'ext'], [2, 47, -6.75, 48, -6.75, 'door', 'ext'],
  [2, 45, -22.2, 46, -22.2, 'door'], [2, 45, -14.4, 46, -14.4, 'door'], [2, 55, -14.4, 56, -14.4, 'door'],
  [3, 53.0, -27, 53.0, -26, 'door'], [3, 53.0, -21.4, 53.0, -20.4, 'door'], [3, 53.0, -15.7, 53.0, -14.7, 'door'], [3, 53.0, -10.1, 53.0, -9.1, 'door'],
  [4, 57.5, -26.63, 58.5, -26.63, 'door', 'ext'], [4, 57.5, -9.53, 58.5, -9.53, 'door', 'ext'],
];
export const GLASS = [
  [0, 13, 62, 21, 62], [0, 4, 64, 4, 70],
  [4, 59.8, -26.2, 59.8, -9.96], [4, 50.4, -26.63, 57.0, -26.63], [4, 50.4, -9.53, 57.0, -9.53],
];
export const FURNITURE = [   // [floor, x0, z0, x1, z1, height, kind, face]
  [0, 13, 62.4, 21, 63.2, 0.76, 'counter', '+z'], [0, 13.2, 66.2, 15.6, 66.9, 1.9, 'shelf', '-z'], [0, 19.4, 65.6, 21.8, 66.8, 0.76, 'table'],
  [0, 4.2, 66.6, 5, 70.4, 0.45, 'sofa', '+x'], [0, 9.4, 70.8, 11.8, 71.8, 1.0, 'counter', '-z'],
  [0, 12.2, 71.2, 13.6, 71.8, 1.9, 'cabinet', '-z'], [0, 17.2, 67.2, 21.8, 67.7, 1.9, 'cabinet', '+z'], [0, 21.3, 68.2, 21.8, 71.8, 1.9, 'cabinet', '-x'], [0, 18.4, 69.2, 20.4, 69.8, 0.45, 'table'],
  [2, 44, -28.6, 47, -27.4, 0.76, 'table'], [2, 50, -28.6, 53, -27.4, 0.76, 'table'], [2, 44, -24.8, 47, -23.6, 0.76, 'table'], [2, 52.6, -24.8, 55.6, -23.6, 0.76, 'table'],
  [2, 43.2, -13.6, 43.8, -8.0, 0.92, 'counter', '+x'], [2, 51.4, -7.5, 58.4, -7.0, 1.9, 'shelf', '-z'], [2, 58.1, -13.8, 58.6, -9.0, 1.9, 'shelf', '-x'],
  [3, 56.8, -29.1, 58.7, -27.7, 0.55, 'bed', '-x'], [3, 56.8, -23.4, 58.7, -22.0, 0.55, 'bed', '-x'], [3, 56.8, -8.5, 58.7, -7.1, 0.55, 'bed', '-x'], [3, 55.2, -16.4, 57.4, -15.2, 0.76, 'table'],
  [4, 59.2, -24.5, 59.7, -11.6, 1.05, 'console', '+x'], [4, 57.0, -18.5, 57.6, -17.7, 1.1, 'binnacle'], [4, 50.1, -26.4, 51.3, -25.0, 1.0, 'cabinet', '+x'],
];
export const SUSPECT_SPOTS = [
  [0, 16, 12.8], [0, 52, 14], [0, 88, 13], [0, 32, 22.5], [0, 70, 22], [0, 102, 24], [0, 8, 26], [0, 44, 31], [0, 86, 31.5],
  [0, 43, 40], [0, 85, 42], [0, 43, 57], [0, 85, 58], [0, 1.5, 40], [0, 114, 45], [0, 30, 51], [0, 62, 51], [0, 100, 51],
  [0, 36, 64], [0, 60, 68.5], [0, 95, 64], [0, 26, 72],
  [0, 8, 66], [0, 17, 64.5], [0, 19.5, 70.6],
  [2, -40, -4.5], [2, 22, -4.5], [2, 75, -4.5], [2, 125, -4.5], [2, -20, -31.5], [2, 35, -31.5], [2, 90, -31.5], [2, 140, -31.5],
  [2, -3, -18], [2, 104, -18], [2, -41, -18], [2, 152, -18], [2, 41.5, -18],
  [2, 45, -26], [2, 46, -18], [2, 46, -10], [2, 55, -10], [3, 50, -27], [3, 55.9, -21], [3, 50, -9], [4, 53, -12],
];
export const CIV_SPOTS = [[0, 9, 68.5], [0, 18, 64.6], [0, 20, 71], [2, 47, -9], [3, 56, -26.5], [3, 56, -9.6], [0, 70, 62], [2, 56, -26]];
export const HVT = { at: [4, 55.5, -21], guards: [[4, 53, -24.5], [4, 56.5, -12]] };

// ---- shape helpers ----
const inR = (R, x, z) => x > R.x0 && x < R.x1 && z > R.z0 && z < R.z1;
const inB = (R, x, z) => x >= R.x0 && x <= R.x1 && z >= R.z0 && z <= R.z1;
export const inTower = (x, z) => inB(DH[2], x, z) || inB(DH[4], x, z);
const inWing = (x, z) => WINGS.some(w => inB(w, x, z));
export const inTStair = (x, z) => x > TSTAIR.x0 && x < TSTAIR.x1 && z > TSTAIR.z0 && z < TSTAIR.z1;
const stairT = z => (TSTAIR.z1 - z) / (TSTAIR.z1 - TSTAIR.z0), stairUp = z => Math.min(1, stairT(z) / 0.85) * H;
// the deckhouse's roof over here (the top of the highest storey standing here), or NaN
const dhTop = (x, z) => inB(DH[4], x, z) ? DECK + 3 * H : inB(DH[3], x, z) ? DECK + 2 * H : inB(DH[2], x, z) ? DECK + H : NaN;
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
  if (inTower(x, z) || inWing(x, z)) {
    if (inTStair(x, z)) { const up = stairUp(z); return stairT(z) > 0.85 ? [[DECK + H, 2], [DECK + 2 * H, 3]] : [[DECK + up, 1], [DECK + H + up, 2]]; }
    const o = [[DECK, 1]]; if (inB(DH[3], x, z)) o.push([DECK + H, 2]); if (inB(DH[4], x, z) || inWing(x, z)) o.push([DECK + 2 * H, 3]); return o;
  }
  const g = gangAt(x, z); if (!Number.isNaN(g)) return [[g, g < H ? 0 : 1]];
  if (onHull(x, z)) return [[DECK, 1]];
  return z >= 0 ? [[0, 0]] : [];
}
const WATER = -2.5;
function floorRay(ox, oy, oz, dx, dy, dz, best) {
  if (Math.abs(dy) > 1e-9) {
    for (const k of [1, 2, 3]) { const py = DECK + k * H, t = (py - oy) / dy; if (t <= 1e-6 || t >= best) continue; const x = ox + dx * t, z = oz + dz * t;
      if (inTStair(x, z) && k < 3) continue;
      if (k === 1 ? inB(DH[2], x, z) : k === 2 ? inB(DH[3], x, z) || inB(DH[4], x, z) || inWing(x, z) : inB(DH[4], x, z)) best = t; }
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
  if (inTower(x, z) || inWing(x, z)) { const top = dhTop(x, z); if (y > top - 0.2 && y < top + 0.3) return true;
    if (!inTStair(x, z) && ((inB(DH[3], x, z) && y < DECK + H && y > DECK + H - 0.2) || ((inB(DH[4], x, z) || inWing(x, z)) && y < DECK + 2 * H && y > DECK + 2 * H - 0.2))) return true; }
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
  if (inTower(x, z)) return dhTop(x, z) + 0.3; if (inWing(x, z)) return DECK + 2 * H; if (inOps(x, z)) return H + 0.3;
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
  // the deckhouse's covered side galleries: their outer walls (the model's) stand a little in from the ship's side
  for (const z of [SZ - 15.28, SZ + 15.28]) box('bulwark', 42.8, 59.0, DECK, DECK + H, z - 0.08, z + 0.08);
  box('bulwark', HULL.x1 - 0.3, HULL.x1 + 24, DECK, DECK + 4, HULL.z0, HULL.z1);   // the raised forecastle
  for (const w of WINGS) { const out = w.z1 < SZ ? [w.z0, w.z0 + 0.1] : [w.z1 - 0.1, w.z1]; box('bulwark', w.x0, w.x1, DECK + 2 * H, DECK + 2 * H + 1.1, out[0], out[1]); box('bulwark', w.x1 - 0.1, w.x1, DECK + 2 * H, DECK + 2 * H + 1.1, w.z0, w.z1); box('bulwark', w.x0, w.x0 + 0.1, DECK + 2 * H, DECK + 2 * H + 1.1, w.z0, w.z1); } box('bulwark', HULL.x1 - 0.3, HULL.x1, DECK, BW, HULL.z0, HULL.z1);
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
  id: 'terminal', name: 'TERMINAL', op: 'Operation IRON TIDE', H, DOOR_H, YARD, layers: 4, layerFloor: [0, 2, 3, 4],
  spawn: SPAWN, exit: EXIT, breaker: BREAKER, cars: [], rooms: ROOMS, openings: OPENINGS, glass: GLASS, furniture: FURNITURE,
  spots: { s: SUSPECT_SPOTS, c: CIV_SPOTS, b: [] }, pads: PADS, hvt: HVT, veg: null, counts: { s: 14, c: 8, b: 3, padCivs: 2 }, time: 900, patrolMax: 32,
  stairs: [{ ...TSTAIR, yb: DECK, n: 2 }],
  lobby: { x: 48.6, y: 1.5, z: 78.6, tx: 43, tz: 80 },
  story: ["A smuggling crew was caught moving weapons through the port. Cornered,", "they took the night shift hostage and rigged containers to blow.", "Harbour police are pinned at the gate. The ship sails at dawn."],
  brief: ['Armed crew hold the port: 8 hostages, 3 bombs in padlocked', 'containers. Cut the lock, open up, defuse. 15:00. The boss is on', "the ship's bridge with two guards: take him alive."],
  surfaces, floorRay, solidFloor, terrainY, floorAt, extra,
  onStairs: inTStair, inside, objective: (x, z) => z < 60, roofY,
};

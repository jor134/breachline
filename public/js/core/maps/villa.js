// VILLA: Operation SEA GLASS. A modern villa on a coastal hillside, taken by a crew holding the family and staff for ransom.
// The house is "Modern Coastal Hillside Villa" by Visthetique (CC BY 4.0), prepared by tools/villa_kit.py, stretched 1.4 times along
// x and z (every height as modelled; the loose furniture at its real size) so it plays as big as the mansion: the living floor (y 0)
// with the kitchen, the open living and dining room, the service rooms and the stair; the bedroom floor (y 3.2) with its balconies;
// the pool terrace behind at the living floor; the street, the garage door and the front garden's steps below at y -3.2. Its
// walkable heights and its collision come from the model (./villa-scene.js). The basement under the house and the terrace is the
// game's own (rooms, walls, doors from ROOMS and OPENINGS): the garage at street level (its overhead door shut, a car inside), a
// hall the length of the house, and the rooms off it; the model's stair runs from it to the bedrooms.
// Ways in: the front door off the garden steps; the garage's overhead door at street level; the service door at the house's
// south-east corner; the terrace's glass door at the north-east corner; a balcony door upstairs.
// Generic engine: ../level.js.
import { HG, PAL, HF, BOXES, WALLS, GLASS as PANES, FENCE, TREES } from './villa-scene.js';
import { park, carBox } from './cars.js';
// (doors 2.14 m: the model's frames stand that high; at 2.1 a slit showed over every leaf)
export const H = 3.2, DOOR_H = 2.14;
// The nav grid is placed so its cells' middles fall in the stair's two 1.16 m lanes (x 13.6 and 14.6); its paths keep 20 cm off walls
// (NAV_R; 23.5 elsewhere): the model's doors are 0.92 m wide.
export const YARD = { x0: -16.65, z0: -24.75, x1: 41.85, z1: 44.75 };
// (the garage's floor runs out to the street; q227: the north-west corner pulled in, it stood out of the ground there)
// (q251: out under the terrace to the pool's wall, with windows into the pool; the east side pulled in to 24: its wall stood out of
// the ground beside the barbecue)
export const BASE = [[9, 24, -3, -1], [1, 24, -1, 16.5], [1, 17.5, 16.5, 19.5], [1, 9, 19.5, 21.42]];
// the house's own rooms (both floors), and the stair from the basement to the bedrooms
export const HOUSE = [[1.82, 22.54, 6.23, 17.29], [9.1, 15.54, 17.22, 18.34]];
export const STAIR = { x0: 12.88, x1: 15.4, z0: 13.3, z1: 18.62 };
// in the plant room, on its west wall
export const BREAKER = { x: 1.12, y: -H + 1.4, z: 1.0 };
export const SPAWN = [[3.1, 35.3], [4.8, 35.3], [6.4, 35.3], [8.1, 35.3]];   // on the street, beside the exit box (on the house's side)
export const EXIT = { x0: 1.4, x1: 9.8, z0: 36.7, z1: 42 };
// q278: the squad's van, pulled off the road onto the verge west of the exit, nose east (js/maps/van.js draws it)
export const VAN = { x: -4.6, z: 39, y: -3.14, yaw: Math.PI / 2 };

// [floor, name, x0, z0, x1, z1, floor finish]: the basement
export const ROOMS = [
  [-1,  'Plant room',  1,  -1,  9,  3.5,  'tile'],
  [-1,  'Cinema',  1,  3.5,  9,  10.5,  'carpet'],
  [-1,  'Staff room',  9,  -3,  17,  3,  'wood'],
  [-1,  'Games room',  9,  3,  17,  10.5,  'wood'],
  [-1,  'Spa',  17,  -3,  24,  5,  'marble'],
  [-1,  'Safe room',  17,  5,  24,  10.5,  'tile'],
  [-1,  'Lower hall',  1,  10.5,  24,  13.5,  'marble'],
  [-1,  'Garage',  1,  13.5,  9,  21,  'tile'],
  [-1,  'Workshop',  9,  13.5,  12.5,  19.5,  'tile'],
  [-1,  'Stair',  12.5,  13.5,  15.5,  19.5,  'marble'],
  [-1,  'Library',  15.5,  13.5,  19.5,  16.5,  'wood'],
  [-1,  'Gym',  19.5,  13.5,  24,  16.5,  'wood'],
  [-1,  'Library',  15.5,  16.5,  17.5,  19.5,  'wood'],   // (q251: the cellar and the store are one library now)
];
// [floor, x0, z0, x1, z1, kind, 'ext' | 'hidden']: the basement's doors, then the house's (in the model's own doorways)
export const OPENINGS = [
  // the garage's overhead door onto the street (q226: shut, so nobody inside sees the squad step out of the van)
  [-1, 1.1, 21, 7.9, 21, 'door', 'garage'],
  [-1, 6.5, 13.5, 7.5, 13.5, 'door'], [-1, 9, 16, 9, 17, 'door'], [-1, 10.5, 13.5, 11.5, 13.5, 'door'], [-1, 12.5, 13.5, 14.5, 13.5, 'gap'],
  [-1, 17, 13.5, 18, 13.5, 'door'], [-1, 21.5, 13.5, 22.5, 13.5, 'door'], [-1, 15.5, 16.5, 17.5, 16.5, 'gap'],
  [-1, 4, 10.5, 5, 10.5, 'door'], [-1, 2, 3.5, 3, 3.5, 'door'], [-1, 7, 3.5, 8, 3.5, 'door'],
  [-1, 11.5, 10.5, 14.5, 10.5, 'arch'], [-1, 12.5, 3, 13.5, 3, 'door'], [-1, 17, 1, 17, 2, 'door'], [-1, 21, 10.5, 22, 10.5, 'door'],
  // living floor: the front door, the service door (south-east), the terrace door (north-east), the cloakroom
  // (q251: the service and terrace doors the width of both panes, glass, like every way in; the glass door in the kitchen's east
  // wall locked for good)
  [0, 10.75, 18.27, 12.15, 18.27, 'door', 'ext'], [0, 20.02, 16.62, 21.7, 16.62, 'door', 'ext'], [0, 19.95, 6.2, 21.28, 6.2, 'door', 'ext'],
  // (q267: the locked door that stood in the skinny window on the east side is gone, his call: it is just a window again)
  [0, 15.56, 13.54, 16.56, 13.54, 'door'],
  [0, 1.6, 14.5, 1.6, 15.65, 'door', 'ext'],   // q268: the tall window beside the kitchen island is a glass door out to the west terrace
  // bedroom floor: the bedrooms off the landing, the balcony door (q227: the south bedroom's glass door is a window again)
  [1, 10.87, 12.35, 11.87, 12.35, 'door'], [1, 12.06, 12.35, 13.06, 12.35, 'door'], [1, 8.54, 12.41, 8.54, 13.41, 'door'], [1, 12.11, 6.34, 13.51, 6.34, 'door', 'ext'],
];
// the model's own panes: PANES. q251: the basement's windows into the pool (the staff room's and the spa's north walls)
export const GLASS = [[-1, 9.5, -3, 16.5, -3], [-1, 17.5, -3, 23.5, -3]];
// the pool, made deep (its water from the coping down to the basement's floor; js/maps/villa-gfx.js draws its basin and water)
export const POOL = { x0: 9.09, x1: 23.85, z0: -7.96, z1: -3.03, y0: -3.05, y1: -0.3 };
// rooms on the house's floors are the model's; doors there need no wall of the game's round them (gfx skips those)
export const modelDoor = (f, x, z) => f >= 0;

// [floor, x0, z0, x1, z1, height, kind, face]. p*: the furniture pack's pieces (js/maps/villa-gfx.js); the rest the game's own.
const F = [
  [-1, 4.06, 4.94, 6.16, 5.84, 1.1, 'psofa3', '-x'],
  [-1, 6.68, 4.94, 8.78, 5.84, 1.1, 'psofa3', '-x'],
  [-1, 4.06, 7.74, 6.16, 8.64, 1.1, 'psofa3', '-x'],
  [-1, 1.12, 4.6, 1.32, 9.4, 2.6, 'tv', '+x'],
  [-1, 9.22, 5, 10.52, 9, 1.14, 'pdesk', '-x'],
  [-1, 13.24, 5.8, 15.04, 6.8, 0.85, 'table'],
  [-1, 15.48, 3.22, 16.78, 3.82, 0.65, 'ptable1', '+z'],
  [-1, 12.2, 7.7, 13, 8.5, 1.02, 'parmchair', '-z'],
  [-1, 15.3, 7.7, 16.1, 8.5, 1.02, 'parmchair', '-z'],
  [-1, 9.78, -2.78, 11.78, -0.68, 0.6, 'bed', '+z'],
  [-1, 13.28, -2.78, 15.28, -0.68, 0.6, 'bed', '+z'],
  [-1, 16.18, 1.38, 16.78, 2.78, 1.9, 'cabinet', '-x'],
  [-1, 17.22, -2.78, 19.22, -1.18, 0.5, 'bed', '+z'],
  [-1, 20.6, 0.5, 23.8, 2.8, 0.8, 'ptub', '-x'],
  [-1, 17.22, 6.2, 17.72, 9.2, 1.9, 'shelf', '+x'],
  [-1, 21.66, 5.76, 23.56, 6.56, 0.65, 'ptable1', '+z'],
  [-1, 21.9, 7.5, 23.1, 8.3, 0.91, 'pframechair', '-z'],
  [-1, 23.38, 7.4, 23.78, 9.4, 1.9, 'cabinet', '-x'],
  [-1, 1.5, -0.78, 4.8, -0.28, 1.9, 'cabinet', '+z'],
  [-1, 1.22, 1.48, 1.82, 3.28, 1.6, 'cabinet', '+x'],
  [-1, 5.72, -0.78, 8.02, -0.28, 1.9, 'shelf', '+z'],
  [-1, 1.22, 13.72, 1.82, 17.52, 1.9, 'shelf', '+x'],
  [-1, 9.22, 17.22, 11.52, 17.92, 0.92, 'counter', '-z'],
  [-1, 11.68, 13.72, 12.28, 15.52, 1.9, 'shelf', '-x'],
  [-1, 15.62, 13.72, 16.02, 16.3, 2, 'shelf', '+x'], [-1, 18.2, 13.72, 19.28, 14.12, 2, 'shelf', '+z'], [-1, 19.0, 15.6, 19.4, 16.3, 2, 'shelf', '-x'],
  [-1, 16.9, 14.7, 18.3, 15.5, 0.76, 'table'], [-1, 17.2, 15.8, 18.0, 16.3, 1.02, 'parmchair', '-z'],
  [-1, 19.72, 13.72, 20.52, 16.02, 0.9, 'crate'],
  [-1, 22.78, 15.08, 23.78, 16.28, 1, 'crate'],
  [-1, 15.72, 17.58, 16.22, 19.28, 2, 'shelf', '+x'],
  [-1, 17.0, 18.0, 17.38, 19.28, 2, 'shelf', '-x'],
  [0, 18.76, 6.84, 19.46, 8.14, 0.98, 'ptable3', '+x'],
  [0, 18.76, 9.62, 19.46, 11.52, 1.9, 'shelf', '+x'],
  [0, 21.16, 10.36, 21.96, 11.76, 0.91, 'pframechair', '-x'],
  [0, 21.27, 13.16, 21.92, 14.56, 0.92, 'counter', '-x'],
  // q267: an office and library behind the fireplace (x 14.1..18.3, z 6.3..12.1): bookcases along its east wall, a desk facing the
  // window with its chair, two armchairs (q269: the bookcase on the back of the chimney is gone, his call: it stood out past its end)
  [0, 17.86, 7.0, 18.26, 9.1, 2.1, 'shelf', '-x'], [0, 17.86, 9.3, 18.26, 11.4, 2.1, 'shelf', '-x'],
  [0, 16.0, 8.4, 17.0, 9.0, 0.76, 'table'], [0, 16.2, 9.15, 16.8, 9.75, 0.92, 'pframechair', '-z'],
  [0, 15.6, 10.8, 16.4, 11.6, 1.02, 'parmchair', '-z'], [0, 16.8, 10.8, 17.6, 11.6, 1.02, 'parmchair', '-z'],   // (q251: was a 1.9 m cabinet)
  [1, 2.57, 7.26, 4.57, 9.26, 0.6, 'bed', '+x'],
  [1, 7.54, 7.26, 9.54, 9.26, 0.6, 'bed', '+x'],
  [1, 15.82, 7.4, 17.92, 9.4, 0.6, 'bed', '-x'],
  // (q270: the east terrace's armchair and cabinet are gone, his call: two of the pool's sunbeds stand there now, from the kit)
  [1, 21.53, 13.16, 22.08, 14.56, 0.65, 'ptable1', '-x'],
  // q251: the ensuite off the middle bedroom: a vanity, a toilet, a walk-in shower
  [1, 7.88, 10.72, 8.38, 11.62, 0.86, 'vanity', '+x'], [1, 9.03, 11.68, 9.48, 12.24, 0.8, 'toilet', '-z'], [1, 9.62, 11.12, 10.62, 12.18, 2.1, 'shower', '-z'],
  // q264: an ensuite in the open room off the east bedroom (beside the stairwell)
  // q267 (his layout): the shower in the closet off it (x 15.5..16.5, z 12.4..14.55, open on its east side), the toilet on the west
  // wall where the shower and the basin were, the basin on the east wall beside the window
  [1, 15.52, 12.42, 16.48, 13.4, 2.1, 'shower', '+z'], [1, 15.5, 15.85, 16.06, 16.3, 0.8, 'toilet', '+x'], [1, 18.73, 13.95, 19.23, 14.85, 0.86, 'vanity', '-x'],
];
export const FURNITURE = F;
// the sliding glass doors the squad uses (q227: a door the width of both panes made no sense): [floor, door x0, door x1 (the fixed
// pane from there), fixed pane x1, z, glass top over the floor] for the terrace door, the service door and the bedroom balcony
// q251: the door the width of both panes (glass), only the light over it the game's own glass, without frames (the house's mullions)
export const SLIDERS = [[0, 19.95, 21.28, 21.28, 6.2, 2.97], [0, 20.02, 21.7, 21.7, 16.62, 2.64], [1, 12.11, 13.51, 13.51, 6.34, 2.96]];
// the car in the garage, nose to its door (the model's own is a real make: dropped); at the garage's floor
export const PARKED = park([[6.44, 16.6, 0]], 0, ['sport']).map(c => Object.assign(c, { y: -H }));
// the front door: the model's leaf is gone (the game hangs its own in the doorway); what it filled beside and over the
// doorway is closed with panels of the same wood (js/maps/villa-gfx.js draws them) [x0, x1, y0, y1]
export const FRONT = { z0: 18.21, z1: 18.31, panels: [[10.54, 10.75, 0, 3.04], [12.15, 12.63, 0, 3.04], [10.75, 12.15, DOOR_H, 3.04]] };

// candidate positions [floor, x, z] (floor: storeys from the living floor; garden spots at their height / H)
export const SUSPECT_SPOTS = [
  [-1, 2.8, 1.4], [-1, 7.28, 1.12], [-1, 4.2, 7], [-1, 2.1, 9.52], [-1, 11.1, 2], [-1, 14.6, 2], [-1, 11.9, 7], [-1, 15.4, 9.1], [-1, 18.9, 2.8], [-1, 23.1, -0.42], [-1, 19.6, 7.7], [-1, 23.52, 5.6], [-1, 4.2, 11.9], [-1, 13.3, 11.9], [-1, 21, 11.9], [-1, 3.5, 16.8], [-1, 7.7, 19.88], [-1, 10.5, 15.4], [-1, 17.6, 16], [-1, 21.7, 15.12], [0, 5.04, 8.12], [0, 9.24, 13.02], [0, 15.4, 8.4], [0, 11.2, 16.1], [0, 3.5, 15.4], [0, 20.3, 7.42], [0, 20.3, 10.92], [0, 20.44, 14.7], [0, 17.6, 15.5], [0, 5.6, 0.7], [0, 14, 2.1], [0, 20.6, 0], [0, 3.5, 19.6], [0, 14, 19.6], [0, 25.34, 10.92], [1, 4.2, 11.2], [1, 9.1, 8.4], [1, 15.4, 10.92], [1, 3.5, 13.16], [1, 12.6, 13.02], [1, 21, 13.3], [1, 4.2, 3.5], [1, 16.8, 4.9], [1, 20.3, 18.2],
];
export const CIV_SPOTS = [
  [-1, 2.1, 0.7], [-1, 8.4, 9.52], [-1, 16.24, 4.62], [-1, 8.6, 0.5], [-1, 23.52, 3.92], [-1, 23.52, 9.52], [-1, 19.04, 15.12], [-1, 23.52, 16.1], [-1, 16.66, 18.9], [-1, 12.04, 17.22], [0, 2.8, 7.28], [0, 17.5, 7.7], [0, 21.56, 7.28], [0, 21.56, 15.82], [0, 16.66, 14.28], [0, 7.84, 15.82], [1, 2.94, 6.02], [1, 10.5, 7], [1, 17.64, 7], [1, 21.7, 6.86], [1, 18.34, 17.92],
];
// [floor, x, z, surface height]: on tables, counters, the floor
export const BOMB_SPOTS = [
  [-1, 14.14, 6.3, 0.85], [-1, 16.13, 3.52, 0.65], [-1, 22.61, 6.16, 0.65], [-1, 10.37, 17.57, 0.92], [-1, 17.6, 15.1, 0.76], [-1, 2.8, 0.2, 0], [-1, 22.4, 15.4, 0], [0, 19.11, 7.49, 0.98], [0, 21.42, 7, 0], [1, 20.72, 7.56, 0], [1, 12.6, 13.02, 0],
];
// ---- the model's walkable heights ----
const ROWS = HF.map(r => { const a = []; for (let i = 0; i < r.length; i += 2) for (let k = 0; k < r[i + 1]; k++) a.push(r[i]); return Uint16Array.from(a); });
const NONE = [];
export const hfAt = (x, z) => { const i = Math.floor((x - HG.x0) / HG.c), k = Math.floor((z - HG.z0) / HG.c); return i >= 0 && k >= 0 && i < HG.nx && k < HG.nz ? PAL[ROWS[k][i]] : NONE; };
const inR = (x, z, r) => x >= r[0] && x <= r[1] && z >= r[2] && z <= r[3];
export const inBase = (x, z) => BASE.some(r => inR(x, z, r));
export const inHouse = (x, z) => HOUSE.some(r => inR(x, z, r));
export const inStair = (x, z) => x > STAIR.x0 && x < STAIR.x1 && z > STAIR.z0 && z < STAIR.z1;
const layerOfH = h => h < -1 ? 0 : h < 1.2 ? 1 : 2;   // (not at the storeys' halfway: the stair's half landings, -1.36 and 1.5, stand one over the other)
// Every walkable surface over (x, z) as [height, nav layer]: the model's floors, terraces, stair and garden, and the basement's
// floor (in the heights since the kit). Layers: 0 basement and street, 1 living floor, terrace and garden, 2 bedrooms and
// balconies. Roofs (over 4.8 m) are not walked on. One surface per layer (the higher).
function surfaces(x, z) {
  const out = [];
  for (const h of hfAt(x, z)) { if (h > 4.8) continue; const l = layerOfH(h), o = out.find(s => s[1] === l); if (o) { if (h > o[0]) o[0] = h; } else out.push([h, l]); }
  return out;
}
// q267: the slabs under walls and window walls. A wall's cells have no walkable height (the slab's faces stop at it), so sight and
// shots crossed the living floor (over the basement) and the bedroom floor there: the suspects downstairs and upstairs were seen
// (and shouted at) through them. A cell over the basement or in the house with no floor near 0 / 3.2 m takes that slab when a
// cell within half a metre has it (the stairwell's own cells excepted), for rays only, never for walking.
const SLAB = new Uint8Array(HG.nx * HG.nz);
{
  const near = (hs, L) => hs.some(h => Math.abs(h - L) < 0.2);
  for (let k = 0; k < HG.nz; k++) for (let i = 0; i < HG.nx; i++) {
    const x = HG.x0 + (i + 0.5) * HG.c, z = HG.z0 + (k + 0.5) * HG.c; if (inStair(x, z)) continue;
    const hs = PAL[ROWS[k][i]];
    [[0, inBase(x, z) || inHouse(x, z), 1], [H, inHouse(x, z), 2]].forEach(([L, ok, bit]) => {
      if (!ok || near(hs, L)) return;
      let found = false; for (let dk = -2; dk <= 2 && !found; dk++) for (let di = -2; di <= 2 && !found; di++) { const kk = k + dk, ii = i + di; if (kk >= 0 && ii >= 0 && kk < HG.nz && ii < HG.nx && near(PAL[ROWS[kk][ii]], L)) found = true; }
      if (found) SLAB[k * HG.nx + i] |= bit;
    });
  }
}
// Floors, stairs and ground for bullets, sight and thrown objects: along the ray in quarter-metre steps, the first height it crosses
// over the cell it is in, or the first cell where it is below the lowest one (under the ground).
function floorRay(ox, oy, oz, dx, dy, dz, best) {
  const hxz = Math.hypot(dx, dz), tMax = Math.min(best, 150), dt = 0.25 / Math.max(hxz, 0.25);
  let ta = 0, ya = oy;
  while (ta < tMax) {
    const tb = Math.min(tMax, ta + dt), yb = oy + dy * tb, tm = (ta + tb) / 2, hs = hfAt(ox + dx * tm, oz + dz * tm);
    { const i = Math.floor((ox + dx * tm - HG.x0) / HG.c), k = Math.floor((oz + dz * tm - HG.z0) / HG.c), sb = i >= 0 && k >= 0 && i < HG.nx && k < HG.nz ? SLAB[k * HG.nx + i] : 0;
      if (sb) for (const [L, bit] of [[0, 1], [H, 2]]) if ((sb & bit) && (ya - L) * (yb - L) <= 0 && ya !== yb) { const t = (L - oy) / dy; if (t > 1e-6) return Math.min(best, t); } }
    // q296: the stair is solid to shots and sight: open risers let an officer below see (and shoot at, and stay stuck shooting at)
    // someone on the flight above through the gaps. Under each tread, 0.6 m deep, counts as stair
    if (hs.length && inStair(ox + dx * tm, oz + dz * tm)) { const y = oy + dy * tm; for (const h of hs) if (y < h - 0.02 && y > h - 0.6 && tm > 0.3) return Math.min(best, ta); }
    if (hs.length) {
      let hit = Infinity;
      // (q267: with 10 cm to spare: where two cells' floors differ by a few centimetres, a steep ray crossed one cell's just over the
      // other's and slipped through the slab)
      for (const h of hs) if (ya !== yb && (dy < 0 ? ya >= h - 0.1 && yb <= h : ya <= h + 0.1 && yb >= h)) { const t = Math.max(ta, (h - oy) / dy); if (t > 1e-6 && t < hit) hit = t; }
      if (hit < Infinity) return Math.min(best, hit);
      if (oy + dy * tm < hs[0] - 0.05 && tm > 1e-3) return Math.min(best, ta);
    }
    ta = tb; ya = yb;
  }
  return best;
}
function solidFloor(x, y, z) {
  const hs = hfAt(x, z); if (!hs.length) return y < -H - 0.1;
  if (y < hs[0]) return true;
  for (const h of hs) if (y < h && y > h - 0.25) return true;
  return false;
}
const terrainY = (z, x) => { const hs = hfAt(x, z); return hs.length ? hs[0] : -H; };
function floorAt(x, z, y) {
  if (inStair(x, z)) return 'wood';
  if (y < -1.6 && inBase(x, z)) { for (const r of ROOMS) if (x >= r[2] && x <= r[4] && z >= r[3] && z <= r[5]) return r[6] === 'carpet' ? 'carpet' : r[6] === 'wood' ? 'wood' : 'concrete'; return 'concrete'; }
  if (inHouse(x, z)) return 'wood';
  if (y < -2.5 || (z < 6.44 && z > -3.5 && x > 1.4 && x < 28)) return 'concrete';   // the street and driveway; the terrace
  return 'gravel';
}
// the model's trees as the game's own: palms along the street, the shrubs as bushes
const PLANT = TREES.map(([x, z, h], i) => h > 5 ? [x, z, ['palm_tree_1', 'palm_tree_2', 'palm_tree_3'][i % 3], 8 + (i % 3)] : h > 3 ? [x, z, 'pine_tree_1', 5] : null).filter(Boolean);
export const VEG = { trees: PLANT.map((t, i) => [...t, i * 1.7]), shrubs: TREES.filter(t => t[2] <= 3).map(([x, z, h], i) => [x, z, ['bush_1', 'bush_2', 'bush_3'][i % 3], h]), pots: [] };
// A model box you would stand on rather than walk into: its top is (about) a walkable surface over it.
function underfoot(x0, x1, y0, y1, z0, z1) {
  // q264: a wall up to the floor above is never one (its top reached that floor, so shots and sight went through most of the house's walls)
  if (y1 - y0 > 1.8) return false;
  let top = -Infinity; const e = 0.03;
  for (const [x, z] of [[x0 + e, z0 + e], [x1 - e, z0 + e], [x0 + e, z1 - e], [x1 - e, z1 - e], [(x0 + x1) / 2, (z0 + z1) / 2]]) for (const h of hfAt(x, z)) if (h <= y1 + 0.3 && h > top) top = h;
  return top > -Infinity && y1 <= top + 0.1;
}
function extra({ boxes }) {
  const box = (kind, x0, x1, y0, y1, z0, z1, o = {}) => boxes.push(Object.assign({ f: Math.max(-1, Math.min(1, Math.round(y0 / H))), kind, x0, x1, y0, y1, z0, z1 }, o));
  // the model: its walls, steps, counters, planters and rocks; low pieces (under 2.4 m over their floor) let bullets through
  // (their boxes only approximate the model) but still stop people and block sight
  // (cut out of the doorways the game hangs its doors in: the model's frames stood a few cm into the 0.66 m doors' clear width)
  const ways = OPENINGS.filter(o => o[0] >= 0).map(([f, a, b, c, d]) => a === c ? [a - 0.25, a + 0.25, f * H + 0.05, f * H + DOOR_H, b, d] : [a, c, f * H + 0.05, f * H + DOOR_H, b - 0.25, b + 0.25]);
  const carve = bx => { let out = [bx];
    for (const [a0, a1, b0, b1, c0, c1] of ways) { const nx = [];
      for (const q of out) { const [x0, x1, y0, y1, z0, z1] = q; if (x1 <= a0 || x0 >= a1 || z1 <= c0 || z0 >= c1 || y1 <= b0 || y0 >= b1) { nx.push(q); continue; }
        if (x0 < a0) nx.push([x0, a0, y0, y1, z0, z1]); if (x1 > a1) nx.push([a1, x1, y0, y1, z0, z1]); const xa = Math.max(x0, a0), xb = Math.min(x1, a1);
        if (z0 < c0) nx.push([xa, xb, y0, y1, z0, c0]); if (z1 > c1) nx.push([xa, xb, y0, y1, c1, z1]); if (y1 > b1) nx.push([xa, xb, b1, y1, Math.max(z0, c0), Math.min(z1, c1)]); }
      out = nx; }
    return out; };
  for (const b of BOXES) for (const [x0, x1, y0, y1, z0, z1] of carve(b)) { if (underfoot(x0, x1, y0, y1, z0, z1)) continue; box(y1 - y0 < 2.4 ? 'screen' : 'scene', x0, x1, y0, y1, z0, z1); }
  // q264: the walls' own boxes (from their faces): they always stop shots and sight. q273: only the house's and the basement's (in
  // their footprints, 30 cm out): out in the garden they were the steps' risers too, and the front steps up from the street could
  // not be climbed
  const inFoot = (x0, x1, z0, z1) => [...HOUSE, ...BASE].some(r => x1 > r[0] - 0.3 && x0 < r[1] + 0.3 && z1 > r[2] - 0.3 && z0 < r[3] + 0.3);
  for (const b of WALLS) for (const [x0, x1, y0, y1, z0, z1] of carve(b)) if (inFoot(x0, x1, z0, z1)) box('scene', x0, x1, y0, y1, z0, z1);
  // (none left in the squad's doorways; drawn by the model, not as the game's own panes)
  for (const b of PANES) for (const [x0, x1, y0, y1, z0, z1] of carve(b)) box('glass', x0, x1, y0, y1, z0, z1, { horiz: x1 - x0 > z1 - z0, model: true });
  for (const [x0, x1, y0, y1] of FRONT.panels) box('scene', x0, x1, y0, y1, FRONT.z0, FRONT.z1);
  // the sliding doors: the game's door in one half, the other half and the light over the door the game's own glass
  for (const [f, d0, d1, e1, z, top] of SLIDERS) { const y = f * H;
    if (e1 > d1 + 0.01) box('glass', d1, e1, y, y + top, z - 0.03, z + 0.03, { horiz: true, bare: true }); box('glass', d0, d1, y + DOOR_H, y + top, z - 0.03, z + 0.03, { horiz: true, bare: true }); }
  // q251: the fireplace's chimney breast (the model's thin shell let people walk through it)
  box('scene', 13.35, 14.15, 0, 3.1, 8.0, 12.25);
  for (const c of PARKED) { const b = carBox(c); box('pcar', b.x0, b.x1, c.y, c.y + b.h, b.z0, b.z1); }
  // the van
  box('scene', VAN.x - 2.9, VAN.x + 2.9, VAN.y, VAN.y + 2.6, VAN.z - 1.05, VAN.z + 1.05);
  for (const [x0, x1, y0, y1, z0, z1] of FENCE) box('fence', x0, x1, y0, y1, z0, z1);
  // in the basement the stair is closed underneath: the upper half of the flight (the east lane) and the half landing
  box('scene', 14.08, 15.37, -H, -1.4, 13.37, 17.01); box('scene', 12.88, 15.37, -H, -1.45, 16.94, 18.62);
}
// q264: standing height of a spot. Out of the house the ground is wherever it is (the street is 3 m under the living floor: the squad
// and the exit stood in the air over it): the walkable surface there nearest the floor's height
const yAt = (f, x, z) => {
  if (inHouse(x, z) || inBase(x, z)) return f * H;
  const s = surfaces(x, z); if (!s.length) return terrainY(z, x);
  let best = s[0][0]; for (const [h] of s) if (Math.abs(h - f * H) < Math.abs(best - f * H)) best = h; return best;
};
export default {
  // (q316: its baked light: tools/lightmap_bake.sh villa)
  light: { url: 'models/villa/light.bin', min: [-1, -3.45, -9], n: [178, 72, 211], cell: 0.15 },
  id: 'villa', name: 'VILLA', op: 'Operation SEA GLASS', intro: 'media/intro_villa_v2.mp4', H, DOOR_H, YARD, navR: 0.2, layers: 3, layerFloor: [-1, 0, 1], maxDrop: 1.2, tods: ['day', 'dusk', 'night'],
  spawn: SPAWN, exit: EXIT, breaker: BREAKER, cars: [], parked: PARKED, rooms: ROOMS, openings: OPENINGS, glass: GLASS, furniture: FURNITURE,
  spots: { s: SUSPECT_SPOTS, c: CIV_SPOTS, b: BOMB_SPOTS }, veg: VEG, counts: { s: 12, c: 6, b: 3 }, time: 840,
  // q311: where each storey's floor is solid, no opening (measured from the finished map): what it hides is not drawn (storeys.js)
  slabs: [{ y0: -0.55, y1: 0.06, rects: [[0.9, 2, 26.5, 13.4], [0.9, 2, 12.7, 19.6], [15.4, 2, 24.1, 16.6]] },
    { y0: 2.9, y1: 3.32, rects: [[1.9, 6.6, 19.2, 13.55], [2.1, 6.6, 8.85, 17.5], [2.1, 3.65, 21.4, 5.8], [19.8, 5.9, 22.4, 19.5]] }],
  holes: [[0, [STAIR.x0 - 0.28, STAIR.z0, STAIR.x1, 18.9]]], foot: { x0: 1, x1: 24, z0: -3, z1: 21.42 },
  lobby: { x: 5.6, y: -1.6, z: 42.8, tx: 5.6, tz: 35 },
  hint: 'Lights out: MAIN BREAKER in the basement plant room.',
  story: ['02:40. A ransom crew went over the wall of a villa on the coast road and', 'took the family and the staff. Three floors, a garage at street level, a', 'pool terrace behind. They have wired the house. Patrol is holding the street.'],
  brief: ['12 suspects hold 6 hostages over three floors. Three bombs. 14:00.', 'Ways in: front door up the garden steps, the garage door below it,', 'the service door at the side, the terrace. Shout first. Cuff everyone.'],
  surfaces, floorRay, solidFloor, terrainY, floorAt, extra, yAt,
  indoor: (f, x, z) => f < 0 ? inBase(x, z) : inHouse(x, z), onStairs: inStair,
  inside: (x, z, y) => (inBase(x, z) && y < -0.3) || (inHouse(x, z) && y > -0.5 && y < 6.3), objective: (x, z) => inHouse(x, z) || inBase(x, z),
  roofY: (x, z) => inHouse(x, z) ? 6.4 : terrainY(z, x),
};

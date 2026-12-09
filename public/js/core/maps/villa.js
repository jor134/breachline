// VILLA: Operation SEA GLASS. A modern villa on a coastal hillside, taken by a crew holding the family and staff for ransom.
// The house is "Modern Coastal Hillside Villa" by Visthetique (CC BY 4.0), prepared by tools/villa_kit.py: the living floor (y 0)
// with the kitchen, the open living and dining room, the service rooms and the stair; the bedroom floor (y 3.2) with its balconies;
// the pool terrace behind at the living floor; the street, the garage door and the front garden's steps below at y -3.2. Its
// walkable heights and its collision come from the model (./villa-scene.js). The basement under the house and the terrace is the
// game's own (rooms, walls, doors from ROOMS and OPENINGS): the garage at street level (open: the walk-out), a hall the length of
// the house, and the rooms off it; the model's stair runs from it to the bedrooms.
// Ways in: the front door off the garden steps; the garage at street level; the service door at the house's south-east corner;
// the terrace's glass door at the north-east corner and the living room's open slider; a balcony door upstairs.
// Generic engine: ../level.js.
import { HG, PAL, HF, BOXES, GLASS as PANES, FENCE, TREES } from './villa-scene.js';
export const H = 3.2, DOOR_H = 2.1;
// The nav grid is placed so its cells' middles fall in the middles of the model's narrow ways: x 9.6 and 10.6, the stair's two
// 0.83 m lanes; z 9.3, the 0.9 m landing upstairs. Its paths keep 18 cm off walls (NAV_R; 23.5 elsewhere): the model's doors are
// 0.66 m wide.
export const YARD = { x0: -11.65, z0: -17.45, x1: 29.85, z1: 32.05 };
// the game's basement (y -3.2 to -0.3): under the house, the terrace and the garage (the same footprint as tools/villa_kit.py's BASE)
export const BASE = [[0.5, 17.5, -1, 12], [0.5, 12.5, 12, 14], [0.5, 6.5, 14, 15.3]];   // (the garage's floor runs out to the street)
// the house's own rooms (both floors), and the stair from the basement to the bedrooms
export const HOUSE = [[1.3, 16.1, 4.45, 12.35], [6.5, 11.1, 12.3, 13.1]];
export const STAIR = { x0: 9.2, x1: 11.0, z0: 9.5, z1: 13.3 };
export const BREAKER = { x: 0.62, y: -H + 1.4, z: 0.8 };   // in the plant room, on its west wall
export const SPAWN = [[2.2, 25.2], [3.4, 25.2], [4.6, 25.2], [5.8, 25.2]];   // on the street, beside the exit box (on the house's side)
export const EXIT = { x0: 1, x1: 7, z0: 26.2, z1: 30 };

// [floor, name, x0, z0, x1, z1, floor finish]: the basement
export const ROOMS = [
  [-1, 'Plant room', 0.5, -1, 4, 2.5, 'tile'], [-1, 'Store', 4, -1, 6.5, 2.5, 'tile'], [-1, 'Cinema', 0.5, 2.5, 6.5, 7.5, 'carpet'],
  [-1, 'Staff room', 6.5, -1, 12, 2, 'wood'], [-1, 'Games room', 6.5, 2, 12, 7.5, 'wood'],
  [-1, 'Spa', 12, -1, 17.5, 3.5, 'marble'], [-1, 'Safe room', 12, 3.5, 17.5, 7.5, 'tile'],
  [-1, 'Lower hall', 0.5, 7.5, 17.5, 9.5, 'marble'],
  [-1, 'Garage', 0.5, 9.5, 6.5, 15, 'tile'], [-1, 'Workshop', 6.5, 9.5, 9, 14, 'tile'], [-1, 'Stair', 9, 9.5, 11, 14, 'marble'],
  [-1, 'Wine cellar', 11, 9.5, 14, 12, 'tile'], [-1, 'Gym', 14, 9.5, 17.5, 12, 'wood'], [-1, 'Wine store', 11, 12, 12.5, 14, 'tile'],
];
// [floor, x0, z0, x1, z1, kind, 'ext' | 'hidden']: the basement's doors, then the house's (in the model's own doorways)
export const OPENINGS = [
  [-1, 1, 15, 5.5, 15, 'gap'],   // the garage door, open onto the street
  [-1, 4.5, 9.5, 5.5, 9.5, 'door'], [-1, 6.5, 11.5, 6.5, 12.5, 'door'], [-1, 7.4, 9.5, 8.4, 9.5, 'door'], [-1, 9, 9.5, 10, 9.5, 'gap'],
  [-1, 12.4, 9.5, 13.4, 9.5, 'door'], [-1, 15.5, 9.5, 16.5, 9.5, 'door'], [-1, 11.4, 12, 12.4, 12, 'door'],
  [-1, 3, 7.5, 4, 7.5, 'door'], [-1, 1.5, 2.5, 2.5, 2.5, 'door'], [-1, 5, 2.5, 6, 2.5, 'door'],
  [-1, 8, 7.5, 10.5, 7.5, 'arch'], [-1, 9, 2, 10, 2, 'door'], [-1, 12, 0.5, 12, 1.5, 'door'], [-1, 15, 7.5, 16, 7.5, 'door'],
  // living floor: the front door, the service door (south-east), the terrace door (north-east), the cloakroom
  [0, 7.68, 13.05, 8.68, 13.05, 'door', 'ext'], [0, 14.3, 11.87, 15.5, 11.87, 'door', 'ext'], [0, 14.25, 4.43, 15.2, 4.43, 'door', 'ext'],
  [0, 11.14, 9.67, 11.8, 9.67, 'door'],
  // bedroom floor: the bedrooms off the landing, the balcony door
  [1, 7.79, 8.82, 8.45, 8.82, 'door'], [1, 8.64, 8.82, 9.3, 8.82, 'door'], [1, 6.1, 8.89, 6.1, 9.55, 'door'], [1, 4.05, 9.94, 4.8, 9.94, 'door'], [1, 8.65, 4.53, 9.65, 4.53, 'door', 'ext'],
];
export const GLASS = [];   // (the model's own panes: PANES)
// rooms on the house's floors are the model's; doors there need no wall of the game's round them (gfx skips those)
export const modelDoor = (f, x, z) => f >= 0;

// [floor, x0, z0, x1, z1, height, kind, face]. p*: the furniture pack's pieces (js/maps/villa-gfx.js); the rest the game's own.
const F = [];
// basement: the cinema's sofas face the screen on the west wall; the games room's bar and pool table; the gym; the safe room
F.push([-1, 2.6, 3.4, 4.7, 4.3, 1.1, 'psofa3', '-x'], [-1, 4.4, 3.4, 6.5, 4.3, 1.1, 'psofa3', '-x'], [-1, 2.6, 5.4, 4.7, 6.3, 1.1, 'psofa3', '-x'], [-1, 0.55, 3.2, 0.85, 6.8, 2.0, 'shelf', '+x']);
F.push([-1, 6.6, 3.0, 7.9, 7.0, 1.14, 'pdesk', '-x'], [-1, 9.2, 4.0, 11.0, 5.0, 0.85, 'table'], [-1, 10.6, 2.1, 11.9, 2.7, 0.65, 'ptable1', '+z'], [-1, 8.6, 6.4, 9.4, 7.2, 1.02, 'parmchair', '-z'], [-1, 9.6, 6.4, 10.4, 7.2, 1.02, 'parmchair', '-z']);
F.push([-1, 6.7, -0.9, 8.7, 0.1, 0.6, 'bed', '+z'], [-1, 9.2, -0.9, 11.2, 0.1, 0.6, 'bed', '+z'], [-1, 11.3, 0.5, 11.9, 1.9, 1.9, 'cabinet', '-x']);
F.push([-1, 12.2, -0.9, 14.2, 0.0, 0.5, 'bed', '+z'], [-1, 15.6, 0.5, 17.4, 2.3, 0.5, 'pool']);
F.push([-1, 12.1, 4.0, 12.6, 7.0, 1.9, 'shelf', '+x'], [-1, 15.2, 4.0, 17.1, 4.8, 0.65, 'ptable1', '+z'], [-1, 15.4, 6.2, 16.6, 7.0, 0.91, 'pframechair', '-z'], [-1, 17.0, 5.0, 17.4, 7.0, 1.9, 'cabinet', '-x']);
F.push([-1, 0.6, -0.9, 3.9, -0.4, 1.9, 'cabinet', '+z'], [-1, 0.6, 0.5, 1.2, 2.3, 1.6, 'cabinet', '+x'], [-1, 4.1, -0.9, 6.4, -0.4, 1.9, 'shelf', '+z']);
F.push([-1, 0.6, 9.6, 1.2, 13.4, 1.9, 'shelf', '+x'], [-1, 3.4, 10.4, 5.8, 13.2, 1.3, 'car'], [-1, 6.6, 12.2, 8.9, 12.9, 0.92, 'counter', '-z'], [-1, 8.3, 9.6, 8.9, 11.4, 1.9, 'shelf', '-x']);
F.push([-1, 11.1, 9.6, 13.9, 10.1, 2.0, 'shelf', '+z'], [-1, 11.1, 11.4, 13.9, 11.9, 2.0, 'shelf', '-z'], [-1, 12.2, 10.6, 13.0, 11.0, 0.98, 'ptable3', '+z']);
F.push([-1, 14.2, 9.6, 15.0, 11.9, 0.9, 'crate'], [-1, 16.4, 10.4, 17.4, 11.6, 1.0, 'crate'], [-1, 11.1, 12.2, 11.6, 13.9, 2.0, 'shelf', '+x'], [-1, 12.0, 12.1, 12.4, 13.9, 2.0, 'shelf', '-x']);
// living floor: the east rooms (a study, a den, the service lobby); the living room keeps the model's sofa, dining table and kitchen
F.push([0, 13.3, 4.7, 14.0, 6.0, 0.98, 'ptable3', '+x'], [0, 13.3, 6.6, 14.0, 8.5, 1.9, 'shelf', '+x'], [0, 15.0, 7.2, 15.8, 8.6, 0.91, 'pframechair', '-x']);
F.push([0, 15.1, 9.2, 15.75, 10.6, 1.9, 'cabinet', '-x']);
// bedroom floor: beds with their heads to solid walls; the east wing's rooms keep their walkway (x 14.1..14.9) clear
F.push([1, 1.55, 4.9, 3.55, 6.9, 0.6, 'bed', '+x'], [1, 5.1, 4.9, 7.1, 6.9, 0.6, 'bed', '+x'], [1, 11.0, 5.0, 13.1, 7.0, 0.6, 'bed', '-x'], [1, 1.6, 10.3, 3.6, 12.1, 0.6, 'bed', '+x']);
F.push([1, 5.0, 11.6, 6.1, 12.15, 0.65, 'ptable1', '-z'], [1, 15.05, 4.7, 15.85, 5.5, 1.02, 'parmchair', '-x'], [1, 15.3, 6.6, 15.85, 8.4, 1.9, 'cabinet', '-x'], [1, 15.3, 9.2, 15.85, 10.6, 0.65, 'ptable1', '-x']);
export const FURNITURE = F;

// candidate positions [floor, x, z] (floor: storeys from the living floor; garden spots at their height / H)
export const SUSPECT_SPOTS = [
  // basement
  [-1, 2, 1], [-1, 5.2, 0.8], [-1, 3, 5], [-1, 1.5, 6.8], [-1, 8, 1], [-1, 10.5, 1.2], [-1, 8.5, 5], [-1, 11, 6.5], [-1, 13.5, 2], [-1, 16.5, -0.3],
  [-1, 14, 5.5], [-1, 16.8, 4], [-1, 3, 8.5], [-1, 9.5, 8.5], [-1, 15, 8.5], [-1, 2.5, 12], [-1, 5.5, 14.2], [-1, 7.5, 11], [-1, 12.5, 11], [-1, 15.5, 10.8],
  // living floor and terrace
  [0, 3.6, 5.8], [0, 6.6, 9.3], [0, 11, 6], [0, 8, 11.5], [0, 2.5, 11], [0, 14.5, 5.3], [0, 14.5, 7.8], [0, 14.6, 10.5], [0, 12.4, 11.2],
  [0, 4, 0.5], [0, 10, 1.5], [0, 14.6, -0.2], [0, 2.5, 14], [0, 10, 14], [0, 18.1, 7.8],
  // bedroom floor and balconies
  [1, 3, 8], [1, 6.5, 6], [1, 11, 7.8], [1, 2.5, 9.4], [1, 9, 9.3], [1, 15, 9.5], [1, 3.5, 11.5], [1, 3, 2.5], [1, 12, 3.5], [1, 14.5, 13],
];
export const CIV_SPOTS = [
  [-1, 1.5, 0.5], [-1, 6, 6.8], [-1, 11.6, 3.3], [-1, 7.5, -0.5], [-1, 16.8, 2.8], [-1, 16.8, 6.8], [-1, 13.6, 10.8], [-1, 16.8, 11.5], [-1, 11.9, 13.5], [-1, 8.6, 12.3],
  [0, 2, 5.2], [0, 12.5, 5.5], [0, 15.4, 5.2], [0, 15.4, 11.3], [0, 11.9, 10.2], [0, 5.6, 11.3],
  [1, 2.1, 4.3], [1, 7.5, 5], [1, 12.6, 5], [1, 15.5, 4.9], [1, 2, 11.9], [1, 13.1, 12.8],
];
// [floor, x, z, surface height]: on tables, counters, the floor
export const BOMB_SPOTS = [
  [-1, 10.1, 4.5, 0.85], [-1, 11.25, 2.4, 0.65], [-1, 15.6, 4.4, 0.65], [-1, 7.7, 12.55, 0.92], [-1, 12.6, 10.8, 0.98], [-1, 2, -0.2, 0], [-1, 16, 11, 0],
  [0, 13.65, 5.3, 0.98], [0, 15.3, 5.0, 0],
  [1, 5.35, 10.6, 0.65], [1, 14.8, 5.4, 0], [1, 9, 9.3, 0],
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
// Floors, stairs and ground for bullets, sight and thrown objects: along the ray in quarter-metre steps, the first height it crosses
// over the cell it is in, or the first cell where it is below the lowest one (under the ground).
function floorRay(ox, oy, oz, dx, dy, dz, best) {
  const hxz = Math.hypot(dx, dz), tMax = Math.min(best, 150), dt = 0.25 / Math.max(hxz, 0.25);
  let ta = 0, ya = oy;
  while (ta < tMax) {
    const tb = Math.min(tMax, ta + dt), yb = oy + dy * tb, tm = (ta + tb) / 2, hs = hfAt(ox + dx * tm, oz + dz * tm);
    if (hs.length) {
      let hit = Infinity;
      for (const h of hs) if ((ya - h) * (yb - h) <= 0 && ya !== yb) { const t = (h - oy) / dy; if (t > 1e-6 && t < hit) hit = t; }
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
  if (y < -2.5 || (z < 4.6 && z > -2.5 && x > 1 && x < 20)) return 'concrete';   // the street and driveway; the terrace
  return 'gravel';
}
// the model's trees as the game's own: palms along the street, the shrubs as bushes
const PLANT = TREES.map(([x, z, h], i) => h > 5 ? [x, z, ['palm_tree_1', 'palm_tree_2', 'palm_tree_3'][i % 3], 8 + (i % 3)] : h > 3 ? [x, z, 'pine_tree_1', 5] : null).filter(Boolean);
export const VEG = { trees: PLANT.map((t, i) => [...t, i * 1.7]), shrubs: TREES.filter(t => t[2] <= 3).map(([x, z, h], i) => [x, z, ['bush_1', 'bush_2', 'bush_3'][i % 3], h]), pots: [] };
// A model box you would stand on rather than walk into: its top is (about) a walkable surface over it.
function underfoot(x0, x1, y1, z0, z1) {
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
  for (const b of BOXES) for (const [x0, x1, y0, y1, z0, z1] of carve(b)) { if (underfoot(x0, x1, y1, z0, z1)) continue; box(y1 - y0 < 2.4 ? 'screen' : 'scene', x0, x1, y0, y1, z0, z1); }
  for (const [x0, x1, y0, y1, z0, z1] of PANES) box('glass', x0, x1, y0, y1, z0, z1, { horiz: x1 - x0 > z1 - z0 });
  for (const [x0, x1, y0, y1, z0, z1] of FENCE) box('fence', x0, x1, y0, y1, z0, z1);
  // in the basement the stair is closed underneath: the upper half of the flight (the east lane) and the half landing
  box('scene', 10.06, 10.98, -H, -1.4, 9.55, 12.15); box('scene', 9.2, 10.98, -H, -1.45, 12.1, 13.3);
}
export default {
  id: 'villa', name: 'VILLA', op: 'Operation SEA GLASS', test: true, H, DOOR_H, YARD, navR: 0.18, layers: 3, layerFloor: [-1, 0, 1], maxDrop: 1.2, tods: ['day', 'night'],
  spawn: SPAWN, exit: EXIT, breaker: BREAKER, cars: [], rooms: ROOMS, openings: OPENINGS, glass: GLASS, furniture: FURNITURE,
  spots: { s: SUSPECT_SPOTS, c: CIV_SPOTS, b: BOMB_SPOTS }, veg: VEG, counts: { s: 12, c: 6, b: 3 }, time: 840,
  holes: [[0, [STAIR.x0 - 0.2, STAIR.z0, STAIR.x1, 13.5]]], foot: { x0: 0.5, x1: 17.5, z0: -1, z1: 15 },
  lobby: { x: 4, y: -1.6, z: 30.6, tx: 4, tz: 25 },
  hint: 'Lights out: MAIN BREAKER in the basement plant room.',
  story: ['02:40. A ransom crew went over the wall of a villa on the coast road and', 'took the family and the staff. Three floors, a garage at street level, a', 'pool terrace behind. They have wired the house. Patrol is holding the street.'],
  brief: ['12 suspects hold 6 hostages over three floors. Three bombs. 14:00.', 'Ways in: front door up the garden steps, the open garage below it,', 'the service door at the side, the terrace. Shout first. Cuff everyone.'],
  surfaces, floorRay, solidFloor, terrainY, floorAt, extra,
  indoor: (f, x, z) => f < 0 ? inBase(x, z) : inHouse(x, z), onStairs: inStair,
  inside: (x, z, y) => (inBase(x, z) && y < -0.3) || (inHouse(x, z) && y > -0.5 && y < 6.3), objective: (x, z) => inHouse(x, z) || inBase(x, z),
  roofY: (x, z) => inHouse(x, z) ? 6.4 : terrainY(z, x),
};

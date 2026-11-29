// BANK: Operation STRONGROOM. A crew has taken the city's grand old bank in the middle of the business day.
// The banking hall is "The Bank Hall" by Veterock (CC BY 4.0) at 85% of its size (tools/bank_kit.py): a vaulted hall with galleries
// along both sides, the teller island in the middle and a grand double stair down from the entrance landing; its walkable heights
// and its collision come from the model (./bank-scene.js). The street runs along the front; the way in is the porch under the
// landing, or the side and back doors. The game builds what the model does not have: the east wing (staff corridor, security office,
// the manager's office, boardroom), the west wing (records, server room, staff room) and the back wing over the basement: the back
// lobby behind the hall's bronze portal, cash office, loading bay, and the stair down to the deposit boxes and the vault ("Heist - MC Union Bank" by SoftGrooveDesign, CC BY 4.0, tools/prop_kit.py).
// The vault bomb runs on its own clock, started the moment the squad is inside. The manager, who let the crew in, is the
// high-value target: he runs for the vault when he hears the squad. Generic engine: ../level.js.
import { park, carBox } from './cars.js';
import { HG, PAL, HF, BOXES } from './bank-scene.js';
import { VG, VH, VBOXES } from './bank-vault.js';
export const H = 3.6, DOOR_H = 2.3;
export const LAND = 3.4;                                   // the entrance landing, over the porch
export const LF = LAND / H;                                // its floor index for spots
export const YARD = { x0: -24, z0: -34, x1: 70, z1: 108 };
export const HALL = { x0: 0.2, x1: 40.2, z0: -0.6, z1: 77.9 };   // the model's footprint (the hall's walls are its collision)
export const BACK = { x0: 8, x1: 32, z0: 78, z1: 92 };     // the back wing, ground floor
export const BASE = { x0: 8, x1: 32, z0: 78, z1: 96 };     // the basement under it (it runs on under the back alley)
export const EAST = { x0: 40.2, x1: 54, z0: 48, z1: 72 };
export const WEST = { x0: -10, x1: 0.2, z0: 58, z1: 74 };
export const STAIR = { x0: 9.2, x1: 11.8, z0: 80, z1: 87 };      // down to the basement: top at the back (z 80), foot at z 87 below
export const PORCH = { x0: 4.25, x1: 35.7, z0: -0.6, z1: 6.3 };  // under the landing: the way in from the street
export const PIERS = [[4.25, 5.6], [13.2, 14.6], [25.4, 26.8], [34.35, 35.7]];   // stone piers along the porch front (x ranges)
export const BREAKER = { x: 53.85, y: 1.4, z: 50.5 };
export const SPAWN = [[16.6, -20.4], [18.8, -20.4], [21, -20.4], [23.2, -20.4]];   // beside the exit box, on the bank's side
export const EXIT = { x0: 12, x1: 28, z0: -30, z1: -22 };
export const VAULT = { x0: 22, x1: 27.6, z0: 86, z1: 96 };   // the vault model (tools/prop_kit.py): its round door faces the antechamber at x 22

// [floor, name, x0, z0, x1, z1, floor finish]
export const ROOMS = [
  [0, 'Stairwell', 8, 78, 13, 92, 'tile'], [0, 'Back lobby', 13, 78, 26, 85, 'tile'], [0, 'Cash office', 26, 78, 32, 85, 'carpet'], [0, 'Loading bay', 13, 85, 32, 92, 'epoxy'],
  [-1, 'Basement hall', 8, 78, 13, 96, 'epoxy'], [-1, 'Deposit boxes', 13, 78, 32, 86, 'tile'], [-1, 'Vault antechamber', 13, 86, 22, 96, 'epoxy'], [-1, 'Vault', 22, 86, 27.6, 96, 'epoxy'], [-1, 'Bullion store', 27.6, 86, 32, 96, 'epoxy'],
  [0, 'Staff corridor', 40.2, 48, 43, 72, 'tile'], [0, 'Security office', 43, 48, 54, 56, 'tile'], [0, "Manager's office", 43, 56, 54, 64, 'carpet'], [0, 'Boardroom', 43, 64, 54, 72, 'carpet'],
  [0, 'Records', -10, 58, -4, 66, 'carpet'], [0, 'Server room', -10, 66, -4, 74, 'epoxy'], [0, 'Staff room', -4, 58, 0.2, 74, 'tile'],
];
// [floor, x0, z0, x1, z1, kind, 'ext' | 'hidden']
export const OPENINGS = [
  [0, 17.8, 78, 22.6, 78, 'gap'],                                                   // the hall's bronze portal into the back lobby (its doors stand open)
  [0, 13, 82, 13, 83.2, 'door'], [0, 26, 81, 26, 82.2, 'door'], [0, 16, 85, 20, 85, 'gap'], [0, 21, 92, 24, 92, 'door', 'ext'], [0, 8, 90, 8, 91.2, 'door', 'ext'],
  [-1, 13, 80, 13, 81.2, 'door'], [-1, 13, 91, 13, 92.2, 'door'], [-1, 17, 86, 18.2, 86, 'door'], [-1, 22, 86, 22, 96, 'gap'], [-1, 29.2, 86, 30.4, 86, 'door'],   // the vault's own wall and round door stand just inside its line
  [0, 40.2, 57.4, 40.2, 59.3, 'door', 'ext'], [0, 40.6, 48, 42.6, 48, 'door', 'ext'],   // the hall's east door into the staff corridor; its door to the street
  [0, 43, 51.5, 43, 52.7, 'door'], [0, 43, 59.5, 43, 60.7, 'door'], [0, 43, 68, 43, 69.2, 'door'], [0, 48, 64, 49.2, 64, 'door'],
  [0, 0.2, 63.2, 0.2, 65, 'door', 'ext'], [0, -10, 60, -10, 61.2, 'door', 'ext'],      // the hall's west door into the staff room; the records room's to the alley
  [0, -4, 61, -4, 62.2, 'door'], [0, -4, 69, -4, 70.2, 'door'],
];
export const GLASS = [[0, 54, 58, 54, 62], [0, 54, 66, 54, 70], [0, 32, 79.5, 32, 83.5]];   // the manager's and boardroom windows onto the side street, the cash office's

// [floor, x0, z0, x1, z1, height, kind, face]
const F = [];
// back wing
F.push([0, 14, 83.6, 17, 84.5, 1.05, 'counter', '-z'], [0, 23.4, 78.4, 25.6, 79.2, 1.9, 'cabinet', '+z'], [0, 13.4, 78.4, 15, 79.2, 1.9, 'shelf', '+z']);
F.push([0, 27, 80.5, 29.5, 81.7, 0.76, 'table'], [0, 31.2, 83.2, 31.8, 84.8, 1.9, 'cabinet', '-x'], [0, 26.4, 78.4, 28.4, 79.4, 1.0, 'crate']);
F.push([0, 14.5, 88, 16.9, 89.4, 1.0, 'crate'], [0, 27, 86, 29.4, 87.4, 1.0, 'crate'], [0, 28, 89.6, 30.4, 91, 1.2, 'crate'], [0, 17.5, 90.4, 19.9, 91.6, 0.9, 'crate']);
// basement: deposit box walls and the island tables, the antechamber's guard desk, the vault's cash on pallets
F.push([-1, 13.3, 78.3, 31.7, 78.9, 2.2, 'cabinet', '+z'], [-1, 19, 85.1, 31.7, 85.7, 2.2, 'cabinet', '-z'], [-1, 31.1, 79, 31.7, 85, 2.2, 'cabinet', '-x']);
F.push([-1, 17, 81.4, 21.5, 82.6, 0.9, 'table'], [-1, 24, 81.4, 28.5, 82.6, 0.9, 'table']);
F.push([-1, 14, 93.5, 16.4, 94.5, 0.76, 'table'], [-1, 16.6, 94.9, 18.6, 95.6, 1.9, 'cabinet', '-z']);
F.push([-1, 28.2, 87, 29.8, 88.2, 1.2, 'crate'], [-1, 28.2, 93.8, 29.8, 95, 1.2, 'crate'], [-1, 29, 91, 31, 92.2, 0.9, 'table'], [-1, 31.1, 87, 31.7, 90, 2.2, 'cabinet', '-x']);   // the bullion store (the vault's own cash and tables are the model's)
// east wing
F.push([0, 44, 48.3, 50, 49, 1.2, 'console', '+z'], [0, 53.2, 52.5, 53.8, 55.5, 1.9, 'cabinet', '-x'], [0, 46, 52, 48.4, 53.2, 0.76, 'table']);
F.push([0, 47, 61, 50, 62.2, 0.76, 'table'], [0, 44, 56.4, 46.6, 57.2, 0.8, 'sofa', '+z'], [0, 43.4, 62.6, 45, 63.6, 1.9, 'shelf', '+x']);
F.push([0, 45.5, 66.8, 51.5, 69.4, 0.76, 'table'], [0, 53.2, 64.6, 53.8, 66, 1.9, 'cabinet', '-x']);
// west wing
for (const z of [59.4, 61.8, 64]) F.push([0, -9.4, z, -5.2, z + 0.6, 1.9, 'shelf', '+z']);
F.push([0, -9.6, 67, -9, 73.4, 2.0, 'cabinet', '+x'], [0, -7.4, 67.6, -6.6, 72.8, 2.0, 'cabinet', '+x'], [0, -5.6, 66.4, -4.6, 67.6, 0.76, 'table']);
F.push([0, -3, 66, -0.8, 67.2, 0.76, 'table'], [0, -3.6, 72.4, -1, 73.4, 0.8, 'sofa', '-z'], [0, -3.8, 58.3, -1.2, 59, 1.0, 'counter', '+z']);
// the street: a police cordon of crates and the bank's planters along the kerb
F.push([0, 6, -6.5, 8.4, -5.5, 0.9, 'crate'], [0, 31.6, -6.5, 34, -5.5, 0.9, 'crate']);
export const FURNITURE = F;

export const SUSPECT_SPOTS = [
  // the hall: the floor around the teller island, by the pillars, the back of the hall, the porch and the landing
  [0, 8, 16], [0, 32, 16], [0, 20, 15], [0, 8, 30], [0, 32, 30], [0, 8, 46], [0, 32, 46], [0, 12, 58], [0, 28, 58], [0, 4, 66], [0, 36, 66], [0, 20, 70], [0, 10.2, 74.1], [0, 30.2, 74.1],
  [0, 20, 3], [0, 9, 3], [0, 31, 3], [LF, 8.9, 2.9], [LF, 31.6, 2.8], [LF, 20, 2.5],
  // the teller island
  [0, 16.7, 26], [0, 23.4, 27.9], [0, 17, 46], [0, 23, 46],
  // the wings
  [0, 19, 81], [0, 29, 83], [0, 22, 88], [0, 10.5, 90], [0, 41.6, 54], [0, 41.6, 66], [0, 51, 51], [0, 51, 70], [0, -2, 61], [0, -2, 71], [0, -7, 63], [0, -8, 70],
  // the basement
  [-1, 10.5, 92], [-1, 16, 80.5], [-1, 26, 84], [-1, 15, 89], [-1, 18, 94], [-1, 25.2, 90.6], [-1, 30, 90],
];
export const CIV_SPOTS = [
  [0, 14, 20], [0, 26, 20], [0, 11, 36], [0, 29, 36], [0, 20, 56], [0, 15, 66], [0, 25, 66], [0, 7.2, 71.1], [0, 33, 70.9], [0, 18.8, 39.9], [0, 21, 33],
  [0, 30, 79.5], [0, 15, 87], [0, 45, 50], [0, 52, 62], [0, 48, 70.5], [0, -8, 66.5], [0, -2, 65], [-1, 22, 80], [-1, 18, 90],
];
export const CIV_MUST = [[-1, 26.8, 90.4]];                    // one hostage kept in the vault with the bomb
export const BOMB_SPOTS = [[0, 15.5, 84, 1.05], [0, 28.2, 81.1, 0.76], [0, 47, 49, 1.2], [0, 48.5, 69, 0.76], [0, -5.1, 67, 0.76], [0, 15.7, 88.7, 1.0],
  [-1, 19, 82, 0.9], [-1, 15.2, 94, 0.76], [0, 20, 37, 0], [0, 20, 64, 0]];
export const BOMB_MUST = [-1, 26, 91.2, 0];              // always one in the vault, on its own clock
export const HVT = { name: 'Manager', at: [0, 48.5, 59], guards: [[0, 45.5, 62], [0, 41.6, 60]], flee: [-1, 25.4, 91.6] };

// ---- shape helpers ----
const inR = (x, z, r) => x >= r.x0 && x <= r.x1 && z >= r.z0 && z <= r.z1;
export const inStair = (x, z) => x > STAIR.x0 && x < STAIR.x1 && z > STAIR.z0 && z < STAIR.z1;
export const inBase = (x, z) => inR(x, z, BASE);
export const inWing = (x, z) => inR(x, z, BACK) || inR(x, z, EAST) || inR(x, z, WEST);
// the hall's walkable heights from the model's grid
const ROWS = HF.map(r => { const a = []; for (let i = 0; i < r.length; i += 2) for (let k = 0; k < r[i + 1]; k++) a.push(r[i]); return Uint16Array.from(a); });
export const hallAt = (x, z) => { const i = Math.floor((x - HG.x0) / HG.c), k = Math.floor((z - HG.z0) / HG.c); return i >= 0 && k >= 0 && i < HG.nx && k < HG.nz ? PAL[ROWS[k][i]] : null; };
export const inHall = (x, z) => inR(x, z, HALL) && !inWing(x, z) && !!(hallAt(x, z) || []).length;
// the vault's sill and steps (from its model's grid), above the basement floor
const VHM = new Map(VH.map(([k, i, cm]) => [k * VG.nx + i, cm / 100]));
const vaultAt = (x, z) => { const i = Math.floor((x - VG.x0) / VG.c), k = Math.floor((z - VG.z0) / VG.c); return i >= 0 && k >= 0 && i < VG.nx && k < VG.nz ? VHM.get(k * VG.nx + i) || 0 : 0; };
const onLanding = (x, z) => x > PORCH.x0 && x < PORCH.x1 && z > PORCH.z0 && z < 6.2;
const stairT = z => (STAIR.z1 - z) / (STAIR.z1 - STAIR.z0), stairUp = z => Math.min(1, stairT(z) / 0.85) * H;
// Every walkable surface over (x, z) as [height, nav layer]. Layers: 0 basement, 1 ground (street, hall, wings), 2 the entrance landing.
function surfaces(x, z) {
  if (inStair(x, z)) return stairT(z) > 0.85 ? [[0, 1]] : [[stairUp(z) - H, 0]];
  if (inBase(x, z)) return [[-H + vaultAt(x, z), 0], [0, 1]];
  if (inWing(x, z)) return [[0, 1]];
  if (inR(x, z, HALL)) { const hs = hallAt(x, z); if (hs && hs.length) return hs.map(h => [h, h > 2.5 ? 2 : 1]); }
  return [[0, 1]];
}
function floorRay(ox, oy, oz, dx, dy, dz, best) {
  if (Math.abs(dy) > 1e-9) for (const py of [-H, 0, LAND]) {
    const t = (py - oy) / dy; if (t <= 1e-6 || t >= best) continue; const x = ox + dx * t, z = oz + dz * t;
    if ((py === -H && inBase(x, z)) || (py === 0 && !inStair(x, z)) || (py === LAND && onLanding(x, z))) best = t;
  }
  return best;
}
function solidFloor(x, y, z) {
  if (y < -H) return true;
  if (inBase(x, z)) return !inStair(x, z) && y < 0 && y > -0.2;
  if (y < 0) return true;
  return onLanding(x, z) && y < LAND && y > LAND - 0.2;
}
function floorAt(x, z, y) {
  if (inStair(x, z)) return 'concrete';
  if (inWing(x, z) || inBase(x, z)) { const f = y < -1 ? -1 : 0; for (const r of ROOMS) if (r[0] === f && x >= r[2] && x <= r[4] && z >= r[3] && z <= r[5]) return r[6] === 'carpet' ? 'carpet' : 'concrete'; }
  return 'concrete';
}
export const PARKED = park([[-6, -14, 0], [-6, -6, Math.PI], [46, -14, 0], [46, -2, Math.PI], [60, 30, 0], [60, 40, Math.PI], [-16, 30, 0], [-16, 46, Math.PI]], 4);
// Solids that are not room walls: the hall (its walls, pillars, counters and benches, from the model), the porch piers, the
// railing round the basement stair's well, the neighbouring blocks that frame the street, the parked cars.
export const BLOCKS = [[-24, -12, -1, 50], [-24, -12, 80, 108], [56, 70, -1, 44], [56, 70, 76, 108], [-24, 70, 100, 108]];
// The bank's front: a glazed shopfront at street level under the entrance landing, in the facade's plane (z 1.2), with three glass
// doors (double in the middle, onto the hall between the grand stairs; one each side); above it, the entrance arch glazed shut.
export const FRONT = { z: 1.2, x0: 4.4, x1: 35.6, top: 3.38, doors: [[18.8, 20], [20, 21.2], [10.4, 11.6], [28.4, 29.6]], arch: [18.4, 22.6, LAND, 8.3] };
function extra({ boxes, addDoor }) {
  const box = (kind, x0, x1, y0, y1, z0, z1, o = {}) => boxes.push(Object.assign({ f: 0, kind, x0, x1, y0, y1, z0, z1 }, o));
  for (const [x0, x1, y0, y1, z0, z1] of BOXES) box('scene', x0, x1, y0, y1, z0, z1);
  { const z = FRONT.z, t = 0.03, ds = [...FRONT.doors].sort((a, b) => a[0] - b[0]); let a = FRONT.x0;
    const pane = (x0, x1, y0, y1) => { if (x1 - x0 > 0.05) box('glass', x0, x1, y0, y1, z - t, z + t, { horiz: true }); };
    for (const [d0, d1] of ds) { pane(a, d0, 0, FRONT.top); a = d1; } pane(a, FRONT.x1, 0, FRONT.top);
    for (const [d0, d1] of ds) { pane(d0, d1, DOOR_H, FRONT.top);
      addDoor({ f: 0, x0: d0, z0: z, x1: d1, z1: z, horiz: true, h: DOOR_H, hidden: false, cx: (d0 + d1) / 2, cz: z, y: 0, exterior: true, glass: true,
        box: { kind: 'door', x0: d0, x1: d1, z0: z - 0.04, z1: z + 0.04, y0: 0, y1: DOOR_H } }); }
    const [ax0, ax1, ay0, ay1] = FRONT.arch; box('glass', ax0, ax1, ay0, ay1, z + 0.08, z + 0.14, { horiz: true }); }   // the arch's glazing sits just inside the facade, which frames it
  for (const [x0, x1, y0, y1, z0, z1] of VBOXES) box('scene', x0, x1, y0, y1, z0, z1, { f: -1 });
  for (const [a, c] of PIERS) box('pier', a, c, 0, LAND, PORCH.z0 - 0.3, PORCH.z0 + 0.6);
  box('fence', STAIR.x1, STAIR.x1 + 0.08, 0, 1.05, STAIR.z0 + (STAIR.z1 - STAIR.z0) * 0.15, STAIR.z1);   // the well's rail on the ground floor
  for (const [x0, x1, z0, z1] of BLOCKS) box('block', x0, x1, 0, 24, z0, z1);
  for (const c of PARKED) { const b = carBox(c); box('pcar', b.x0, b.x1, 0, b.h, b.z0, b.z1); }
}
export default {
  id: 'bank', name: 'BANK', op: 'Operation STRONGROOM', test: true, H, DOOR_H, YARD, layers: 3, layerFloor: [-1, 0, 1], maxDrop: 1.2, tods: ['day', 'night'],
  spawn: SPAWN, exit: EXIT, breaker: BREAKER, cars: [], parked: PARKED, rooms: ROOMS, openings: OPENINGS, glass: GLASS, furniture: FURNITURE,
  spots: { s: SUSPECT_SPOTS, c: CIV_SPOTS, b: BOMB_SPOTS }, hvt: HVT, veg: null, counts: { s: 18, c: 10, b: 3 }, time: 1200, fuse: 360, patrolMax: 22,
  stairs: [{ ...STAIR, yb: -H, n: 1 }], foot: BASE, bombMust: BOMB_MUST, civMust: CIV_MUST,
  lobby: { x: 20, y: 1.6, z: -27, tx: 20, tz: -21 },
  hint: 'Lights out: MAIN BREAKER in the security office, east wing.',
  story: ['Midday. A crew walked into the old Merchants\' Exchange as customers and', 'locked the doors behind them: staff and customers are hostages, the vault', 'is wired, and the manager let them in. Patrol is pinned outside. You are next.'],
  brief: ['A crew holds the bank: 10 hostages, 3 bombs, the manager who let them in.', 'One bomb is in the vault, two floors of stairs and corridors from the street.', 'Its clock starts the moment you are inside: 6:00. A wrong wire costs 45 s.', 'The manager runs for the vault when he hears you. Arrest him or take him down.'],
  surfaces, floorRay, solidFloor, terrainY: () => 0, floorAt, extra,
  indoor: (f, x, z) => inWing(x, z) || inBase(x, z) || inR(x, z, HALL), onStairs: (x, z) => inStair(x, z) || (x > 10 && x < 30 && z > 4.5 && z < 13 && inR(x, z, HALL)),
  inside: (x, z, y) => inR(x, z, HALL) || inWing(x, z) || (inBase(x, z) && y < 0), objective: (x, z) => inR(x, z, HALL) || inWing(x, z) || inBase(x, z),
  roofY: (x, z) => inR(x, z, HALL) ? 30 : inWing(x, z) ? H : 0,
};

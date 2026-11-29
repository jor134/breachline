// BANK: Operation STRONGROOM. A crew has taken the city's grand old bank in the middle of the business day.
// The banking hall is "The Bank Hall" by Veterock (CC BY 4.0) at 85% of its size (tools/bank_kit.py): a vaulted hall with galleries
// along both sides, the teller island in the middle and a grand double stair down from the entrance landing; its walkable heights
// and its collision come from the model (./bank-scene.js). The street runs along the front, at the model's own entrance (the
// revolving door at the north end, z 78); the grand stairs come down from the landing at the other end. The game builds what the
// model does not have: the east wing (staff corridor, security office, the manager's office, boardroom), the west wing (records,
// server room, staff room) and the back wing behind the landing, over the basement: the back lobby, cash office, loading bay, and
// the stair down to the deposit boxes and the vault ("Heist - MC Union Bank" by SoftGrooveDesign, CC BY 4.0, tools/prop_kit.py).
// The vault bomb runs on its own clock, started the moment the squad is inside. The manager, who let the crew in, is the
// high-value target: he runs for the vault when he hears the squad. Generic engine: ../level.js.
import { park, carBox } from './cars.js';
import { HG, PAL, HF, BOXES } from './bank-scene.js';
import { VG, VH, VBOXES } from './bank-vault.js';
export const H = 3.6, DOOR_H = 2.3;
export const LAND = 3.4;                                   // the entrance landing, over the porch
export const LF = LAND / H;                                // its floor index for spots
export const YARD = { x0: -24, z0: -31, x1: 70, z1: 112 };
export const HALL = { x0: 0.2, x1: 40.2, z0: -0.6, z1: 77.9 };   // the model's footprint (the hall's walls are its collision)
export const BACK = { x0: 4, x1: 36, z0: -13, z1: 1 };     // the back wing, ground floor: behind the landing (its rooms take in the old porch under it)
export const BASE = { x0: 8, x1: 32, z0: -17, z1: 1 };     // the basement under it (it runs on under the back alley)
export const EAST = { x0: 40.2, x1: 54, z0: 48, z1: 72 };
export const WEST = { x0: -10, x1: 0.2, z0: 58, z1: 74 };
export const STAIR = { x0: 9.2, x1: 11.8, z0: -8, z1: -1 };      // down to the basement: top at the back (z -8), foot at z -1 below
export const PORCH = { x0: 4.25, x1: 35.7, z0: -0.6, z1: 6.3 };  // under the landing: z 1..6.3 is the hall's, the rest the back wing's
export const BREAKER = { x: 53.85, y: 1.4, z: 50.5 };
export const SPAWN = [[16.6, 97.7], [18.8, 97.7], [21, 97.7], [23.2, 97.7]];   // beside the exit box, on the bank's side
export const EXIT = { x0: 12, x1: 28, z0: 99.3, z1: 107.3 };
export const DOORZ = 78;   // the revolving door, the way in from the street
export const VAULT = { x0: 22, x1: 27.6, z0: -17, z1: -7 };   // the vault model (tools/prop_kit.py): its round door faces the antechamber at x 22

// [floor, name, x0, z0, x1, z1, floor finish]
export const ROOMS = [
  [0, 'Stairwell', 4, -13, 13, 1, 'tile'], [0, 'Back lobby', 13, -6, 27, 1, 'tile'], [0, 'Cash office', 27, -6, 36, 1, 'carpet'], [0, 'Loading bay', 13, -13, 36, -6, 'epoxy'],
  [-1, 'Basement hall', 8, -17, 13, 1, 'epoxy'], [-1, 'Deposit boxes', 13, -7, 32, 1, 'tile'], [-1, 'Vault antechamber', 13, -17, 22, -7, 'epoxy'], [-1, 'Vault', 22, -17, 27.6, -7, 'epoxy'], [-1, 'Bullion store', 27.6, -17, 32, -7, 'epoxy'],
  [0, 'Staff corridor', 40.2, 48, 43, 72, 'tile'], [0, 'Security office', 43, 48, 54, 56, 'tile'], [0, "Manager's office", 43, 56, 54, 64, 'carpet'], [0, 'Boardroom', 43, 64, 54, 72, 'carpet'],
  [0, 'Records', -10, 58, -4, 66, 'carpet'], [0, 'Server room', -10, 66, -4, 74, 'epoxy'], [0, 'Staff room', -4, 58, 0.2, 74, 'tile'],
];
// [floor, x0, z0, x1, z1, kind, 'ext' | 'hidden']
export const OPENINGS = [
  [0, 6, 1, 7.2, 1, 'door'], [0, 18.8, 1, 20, 1, 'door'], [0, 20, 1, 21.2, 1, 'door'], [0, 32, 1, 33.2, 1, 'door'],   // from under the landing into the back wing (solid wall between)
  [0, 13, -4.2, 13, -3, 'door'], [0, 27, -3.2, 27, -2, 'door'], [0, 16, -6, 20, -6, 'gap'], [0, 21, -13, 24, -13, 'door', 'ext'], [0, 4, -12.2, 4, -11, 'door', 'ext'],
  [-1, 13, -2.2, 13, -1, 'door'], [-1, 13, -13.2, 13, -12, 'door'], [-1, 17, -7, 18.2, -7, 'door'], [-1, 22, -17, 22, -7, 'gap'], [-1, 29.2, -7, 30.4, -7, 'door'],   // the vault's own wall and round door stand just inside its line
  [0, 40.2, 57.4, 40.2, 59.3, 'door', 'ext'], [0, 40.6, 48, 42.6, 48, 'door', 'ext'],   // the hall's east door into the staff corridor; its door to the street
  [0, 43, 51.5, 43, 52.7, 'door'], [0, 43, 59.5, 43, 60.7, 'door'], [0, 43, 68, 43, 69.2, 'door'], [0, 48, 64, 49.2, 64, 'door'],
  [0, 0.2, 63.2, 0.2, 65, 'door', 'ext'], [0, -10, 60, -10, 61.2, 'door', 'ext'],      // the hall's west door into the staff room; the records room's to the alley
  [0, -4, 61, -4, 62.2, 'door'], [0, -4, 69, -4, 70.2, 'door'],
];
export const GLASS = [[0, 54, 58, 54, 62], [0, 54, 66, 54, 70], [0, 36, -5, 36, -1.5]];   // the manager's and boardroom windows onto the side street, the cash office's

// [floor, x0, z0, x1, z1, height, kind, face]
const F = [];
// back wing
F.push([0, 14, -5.5, 17, -4.6, 1.05, 'counter', '+z'], [0, 23.4, -0.2, 25.6, 0.6, 1.9, 'cabinet', '-z'], [0, 13.4, -0.2, 15, 0.6, 1.9, 'shelf', '-z']);
F.push([0, 29, -2.7, 31.5, -1.5, 0.76, 'table'], [0, 35.2, -5.8, 35.8, -4.2, 1.9, 'cabinet', '-x'], [0, 28.4, -0.4, 30.4, 0.6, 1.0, 'crate']);
F.push([0, 14.5, -10.4, 16.9, -9, 1.0, 'crate'], [0, 27, -8.4, 29.4, -7, 1.0, 'crate'], [0, 28, -12, 30.4, -10.6, 1.2, 'crate'], [0, 17.5, -12.6, 19.9, -11.4, 0.9, 'crate']);
// basement: deposit box walls and the island tables, the antechamber's guard desk, the bullion store (the vault's own cash and tables are the model's)
F.push([-1, 13.3, 0.1, 31.7, 0.7, 2.2, 'cabinet', '-z'], [-1, 19, -6.7, 31.7, -6.1, 2.2, 'cabinet', '+z'], [-1, 31.1, -6, 31.7, 0, 2.2, 'cabinet', '-x']);
F.push([-1, 17, -3.6, 21.5, -2.4, 0.9, 'table'], [-1, 24, -3.6, 28.5, -2.4, 0.9, 'table']);
F.push([-1, 14, -15.5, 16.4, -14.5, 0.76, 'table'], [-1, 16.6, -16.6, 18.6, -15.9, 1.9, 'cabinet', '+z']);
F.push([-1, 28.2, -9.2, 29.8, -8, 1.2, 'crate'], [-1, 28.2, -16, 29.8, -14.8, 1.2, 'crate'], [-1, 29, -13.2, 31, -12, 0.9, 'table'], [-1, 31.1, -11, 31.7, -8, 2.2, 'cabinet', '-x']);
// east wing
F.push([0, 44, 48.3, 50, 49, 1.2, 'console', '+z'], [0, 53.2, 52.5, 53.8, 55.5, 1.9, 'cabinet', '-x'], [0, 46, 52, 48.4, 53.2, 0.76, 'table']);
F.push([0, 47, 61, 50, 62.2, 0.76, 'table'], [0, 44, 56.4, 46.6, 57.2, 0.8, 'sofa', '+z'], [0, 43.4, 62.6, 45, 63.6, 1.9, 'shelf', '+x']);
F.push([0, 45.5, 66.8, 51.5, 69.4, 0.76, 'table'], [0, 53.2, 64.6, 53.8, 66, 1.9, 'cabinet', '-x']);
// west wing
for (const z of [59.4, 61.8, 64]) F.push([0, -9.4, z, -5.2, z + 0.6, 1.9, 'shelf', '+z']);
F.push([0, -9.6, 67, -9, 73.4, 2.0, 'cabinet', '+x'], [0, -7.4, 67.6, -6.6, 72.8, 2.0, 'cabinet', '+x'], [0, -5.6, 66.4, -4.6, 67.6, 0.76, 'table']);
F.push([0, -3, 66, -0.8, 67.2, 0.76, 'table'], [0, -3.6, 72.4, -1, 73.4, 0.8, 'sofa', '-z'], [0, -3.8, 58.3, -1.2, 59, 1.0, 'counter', '+z']);
// the street: a police cordon of crates and the bank's planters along the kerb
F.push([0, 6, 82.8, 8.4, 83.8, 0.9, 'crate'], [0, 31.6, 82.8, 34, 83.8, 0.9, 'crate']);
export const FURNITURE = F;

export const SUSPECT_SPOTS = [
  // the hall: the floor around the teller island, by the pillars, the back of the hall, the porch and the landing
  [0, 8, 16], [0, 32, 16], [0, 20, 15], [0, 8, 30], [0, 32, 30], [0, 8, 46], [0, 32, 46], [0, 12, 58], [0, 28, 58], [0, 4, 66], [0, 36, 66], [0, 20, 70], [0, 10.2, 74.1], [0, 30.2, 74.1],
  [0, 20, 3], [0, 9, 3], [0, 31, 3], [LF, 8.9, 2.9], [LF, 31.6, 2.8], [LF, 20, 2.5],
  // the teller island
  [0, 16.7, 26], [0, 23.4, 27.9], [0, 17, 46], [0, 23, 46],
  // the wings
  [0, 19, -2], [0, 29, -4], [0, 22, -9], [0, 10.5, -11], [0, 41.6, 54], [0, 41.6, 66], [0, 51, 51], [0, 51, 70], [0, -2, 61], [0, -2, 71], [0, -7, 63], [0, -8, 70],
  // the basement
  [-1, 10.5, -13], [-1, 16, -1.5], [-1, 26, -5], [-1, 15, -10], [-1, 18, -15], [-1, 25.2, -12.4], [-1, 30, -11],
];
export const CIV_SPOTS = [
  [0, 14, 20], [0, 26, 20], [0, 11, 36], [0, 29, 36], [0, 20, 56], [0, 15, 66], [0, 25, 66], [0, 7.2, 71.1], [0, 33, 70.9], [0, 18.8, 39.9], [0, 21, 33],
  [0, 30, -0.5], [0, 15, -8], [0, 45, 50], [0, 52, 62], [0, 48, 70.5], [0, -8, 66.5], [0, -2, 65], [-1, 22, -1], [-1, 18, -11],
];
export const CIV_MUST = [[-1, 26.8, -12.6]];                    // one hostage kept in the vault with the bomb
export const BOMB_SPOTS = [[0, 15.5, -5, 1.05], [0, 30.2, -2.1, 0.76], [0, 47, 49, 1.2], [0, 48.5, 69, 0.76], [0, -5.1, 67, 0.76], [0, 15.7, -9.7, 1.0],
  [-1, 19, -3, 0.9], [-1, 15.2, -15, 0.76], [0, 20, 37, 0], [0, 20, 64, 0]];
export const BOMB_MUST = [-1, 26, -11.8, 0];              // always one in the vault, on its own clock
export const HVT = { name: 'Manager', at: [0, 48.5, 59], guards: [[0, 45.5, 62], [0, 41.6, 60]], flee: [-1, 25.4, -11.4] };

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
export const PARKED = park([[-6, 91.3, Math.PI], [-6, 83.3, 0], [46, 91.3, Math.PI], [46, 79.3, 0], [60, 47.3, Math.PI], [60, 37.3, 0], [-16, 47.3, Math.PI], [-16, 31.3, 0]], 4);
// Solids that are not room walls: the hall (its walls, pillars, counters and benches, from the model), the railing round the
// basement stair's well, the neighbouring blocks that frame the street (the city's edges), the parked cars.
export const BLOCKS = [[-24, -12, -23, 50], [56, 70, -23, 44], [-24, 70, -31, -23]];   // beside the hall's back half, and behind the back alley
// The entrance arch over the landing, glazed shut: a window over the back wing's roofs.
export const ARCH = { z: 1.2, x0: 18.4, x1: 22.6, y0: LAND, y1: 8.3 };
function extra({ boxes }) {
  const box = (kind, x0, x1, y0, y1, z0, z1, o = {}) => boxes.push(Object.assign({ f: 0, kind, x0, x1, y0, y1, z0, z1 }, o));
  for (const [x0, x1, y0, y1, z0, z1] of BOXES) box('scene', x0, x1, y0, y1, z0, z1);
  box('glass', ARCH.x0, ARCH.x1, ARCH.y0, ARCH.y1, ARCH.z + 0.08, ARCH.z + 0.14, { horiz: true });   // just inside the facade, which frames it
  for (const [x0, x1, y0, y1, z0, z1] of VBOXES) box('scene', x0, x1, y0, y1, z0, z1, { f: -1 });
  box('fence', STAIR.x1, STAIR.x1 + 0.08, 0, 1.05, STAIR.z0 + (STAIR.z1 - STAIR.z0) * 0.15, STAIR.z1);   // the well's rail on the ground floor
  for (const [x0, x1, z0, z1] of BLOCKS) box('block', x0, x1, 0, 24, z0, z1);
  for (const c of PARKED) { const b = carBox(c); box('pcar', b.x0, b.x1, 0, b.h, b.z0, b.z1); }
}
export default {
  id: 'bank', name: 'BANK', op: 'Operation STRONGROOM', test: true, H, DOOR_H, YARD, layers: 3, layerFloor: [-1, 0, 1], maxDrop: 1.2, tods: ['day', 'night'],
  spawn: SPAWN, exit: EXIT, breaker: BREAKER, cars: [], parked: PARKED, rooms: ROOMS, openings: OPENINGS, glass: GLASS, furniture: FURNITURE,
  spots: { s: SUSPECT_SPOTS, c: CIV_SPOTS, b: BOMB_SPOTS }, hvt: HVT, veg: null, counts: { s: 18, c: 10, b: 3 }, time: 1200, fuse: 360, patrolMax: 22,
  stairs: [{ ...STAIR, yb: -H, n: 1 }], foot: BASE, bombMust: BOMB_MUST, civMust: CIV_MUST,
  lobby: { x: 20, y: 1.6, z: 104.3, tx: 20, tz: 98.3 },
  hint: 'Lights out: MAIN BREAKER in the security office, east wing.',
  story: ['Midday. A crew walked into the old Merchants\' Exchange as customers and', 'locked the doors behind them: staff and customers are hostages, the vault', 'is wired, and the manager let them in. Patrol is pinned outside. You are next.'],
  brief: ['A crew holds the bank: 10 hostages, 3 bombs, the manager who let them in.', 'One bomb is in the vault, two floors of stairs and corridors from the street.', 'Its clock starts the moment you are inside: 6:00. A wrong wire costs 45 s.', 'The manager runs for the vault when he hears you. Arrest him or take him down.'],
  surfaces, floorRay, solidFloor, terrainY: () => 0, floorAt, extra,
  indoor: (f, x, z) => inWing(x, z) || inBase(x, z) || inR(x, z, HALL), onStairs: (x, z) => inStair(x, z) || (x > 10 && x < 30 && z > 4.5 && z < 13 && inR(x, z, HALL)),
  inside: (x, z, y) => inR(x, z, HALL) || inWing(x, z) || (inBase(x, z) && y < 0), objective: (x, z) => inR(x, z, HALL) || inWing(x, z) || inBase(x, z),
  roofY: (x, z) => inR(x, z, HALL) ? 30 : inWing(x, z) ? H : 0,
};

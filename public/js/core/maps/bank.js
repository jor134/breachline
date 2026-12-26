// BANK: Operation STRONGROOM. A crew has taken the city's grand old bank in the middle of the business day.
// The banking hall is "The Bank Hall" by Veterock (CC BY 4.0) at 85% of its size (tools/bank_kit.py): a vaulted hall with galleries
// along both sides, the teller island in the middle and a grand double stair down from the entrance landing; its walkable heights
// and its collision come from the model (./bank-scene.js). An urban bank: buildings stand hard against both its sides and its
// back, and the only way in is the front, the model's own revolving door on the street (north end, z 78). The grand stairs climb
// from the hall to the landing at the other end; through the arch at their top lies the back wing the game builds behind it, two
// floors over the basement: offices upstairs (security office, the manager's office, boardroom, records), the back lobby, cash
// office, staff room and server room downstairs, and the stair on down to the deposit boxes and the vault ("Heist - MC Union Bank"
// by SoftGrooveDesign, CC BY 4.0, tools/prop_kit.py). The model's open windows and gaps onto the outside are glazed (bank-glass.js).
// The vault bomb runs on its own clock, started the moment the squad is inside. The manager, who let the crew in, is the
// high-value target: he runs for the vault when he hears the squad. Generic engine: ../level.js.
import { park, carBox } from './cars.js';
import { HG, PAL, HF, BOXES } from './bank-scene.js';
import { VG, VH, VBOXES } from './bank-vault.js';
import { GLAZE } from './bank-glass.js';
import { SIDES } from './bank-sides.js';
export const H = 3.6, DOOR_H = 2.3;
export const LAND = 3.4;                                   // the entrance landing, over the porch
export const LF = LAND / H;                                // its floor index for spots
export const YARD = { x0: -24, z0: -31, x1: 70, z1: 112 };
export const HALL = { x0: 0.2, x1: 40.2, z0: -0.6, z1: 77.9 };   // the model's footprint (the hall's walls are its collision)
export const BACK = { x0: 4, x1: 36, z0: -13, z1: 1.2 };     // the back wing, two floors behind the landing (its ground floor takes in the old porch under it)
export const BASE = { x0: 8, x1: 32, z0: -17, z1: 1 };     // the basement under it (it runs on under the back alley)
export const STAIR = { x0: 9.2, x1: 11.8, z0: -8, z1: -1 };      // ground floor down to the basement: top at the back (z -8), foot at z -1 below
export const STAIR2 = { x0: 5.2, x1: 7.8, z0: -8, z1: -1 };     // upstairs down to the ground floor, beside it in the same stairwell
export const PORCH = { x0: 4.25, x1: 35.7, z0: -0.6, z1: 6.3 };  // under the landing: z 1..6.3 is the hall's, the rest the back wing's
export const BREAKER = { x: 35.85, y: H + 1.4, z: -2.5 };   // in the security office, upstairs
export const SPAWN = [[16.6, 97.7], [18.8, 97.7], [21, 97.7], [23.2, 97.7]];   // beside the exit box, on the bank's side
export const EXIT = { x0: 12, x1: 28, z0: 99.3, z1: 107.3 };
export const DOORZ = 78;   // the revolving door, the way in from the street
export const VAULT = { x0: 22, x1: 27.6, z0: -17, z1: -7 };   // the vault model (tools/prop_kit.py): its round door faces the antechamber at x 22

// [floor, name, x0, z0, x1, z1, floor finish]
export const ROOMS = [
  [0, 'Stairwell', 4, -13, 13, 1.2, 'tile'], [0, 'Back lobby', 13, -6, 27, 1.2, 'tile'], [0, 'Cash office', 27, -6, 36, 1.2, 'carpet'], [0, 'Staff room', 13, -13, 24, -6, 'tile'], [0, 'Server room', 24, -13, 36, -6, 'epoxy'],
  [1, 'Upper stairwell', 4, -13, 13, 1.2, 'tile'], [1, 'Upper corridor', 13, -3, 27, 1.2, 'carpet'], [1, 'Records', 13, -13, 20, -3, 'carpet'], [1, 'Boardroom', 20, -13, 27, -3, 'carpet'], [1, 'Security office', 27, -6, 36, 1.2, 'tile'], [1, "Manager's office", 27, -13, 36, -6, 'carpet'],
  [-1, 'Basement hall', 8, -17, 13, 1, 'epoxy'], [-1, 'Deposit boxes', 13, -7, 32, 1, 'tile'], [-1, 'Vault antechamber', 13, -17, 22, -7, 'epoxy'], [-1, 'Vault', 22, -17, 27.6, -7, 'epoxy'], [-1, 'Bullion store', 27.6, -17, 32, -7, 'epoxy'],
];
export const OPENINGS = [
  [1, 18.4, 1.2, 22.6, 1.2, 'gap'],   // the arch at the top of the grand stairs: the one way from the hall into the back wing
  [1, 13, -1.6, 13, -0.4, 'door'], [1, 15, -3, 16.2, -3, 'door'], [1, 23, -3, 24.2, -3, 'door'], [1, 27, -1.2, 27, 0, 'door'], [1, 30, -6, 31.2, -6, 'door'], [1, 20, -9, 20, -7.8, 'door'],
  [0, 13, -4.2, 13, -3, 'door'], [0, 27, -3.2, 27, -2, 'door'], [0, 16, -6, 20, -6, 'gap'], [0, 24, -10, 24, -8.8, 'door'], [0, 30, -6, 31.2, -6, 'door'],
  [-1, 13, -2.2, 13, -1, 'door'], [-1, 13, -13.2, 13, -12, 'door'], [-1, 17, -7, 18.2, -7, 'door'], [-1, 22, -17, 22, -7, 'gap'], [-1, 29.2, -7, 30.4, -7, 'door'],   // the vault's own wall and round door stand just inside its line
  [0, 40.2, 57.4, 40.2, 59.3, 'door', 'sealed'], [0, 0.2, 63.2, 0.2, 65, 'door', 'sealed'],   // the hall's side doors: locked for good (the neighbours stand behind them)
];
export const GLASS = [];   // (the back wing's outer walls all stand against the neighbours)

// [floor, x0, z0, x1, z1, height, kind, face]
const F = [];
// back wing, ground floor: the back lobby's counter, the cash office, the staff room, the server room's racks
F.push([0, 14, -5.5, 17, -4.6, 1.05, 'counter', '+z'], [0, 23.4, 0.2, 25.6, 1.0, 1.9, 'cabinet', '-z'], [0, 13.4, 0.2, 15, 1.0, 1.9, 'shelf', '-z']);
F.push([0, 29, -2.7, 31.5, -1.5, 0.76, 'table'], [0, 35.2, -5.8, 35.8, -4.2, 1.9, 'cabinet', '-x'], [0, 28.4, 0, 30.4, 1.0, 1.0, 'crate']);
F.push([0, 14.5, -10.4, 16.9, -9, 0.8, 'sofa', '+x'], [0, 20.5, -9, 22.5, -7.8, 0.76, 'table'], [0, 17.5, -12.6, 19.9, -11.8, 1.0, 'counter', '+z']);
F.push([0, 27, -8.4, 29.4, -7.6, 2.0, 'cabinet', '+z'], [0, 28, -12.4, 30.4, -11.6, 2.0, 'cabinet', '-z'], [0, 32, -12.4, 34.4, -11.6, 2.0, 'cabinet', '-z']);
// back wing, upstairs: the security office's console, the manager's office, the boardroom table, the records shelves
F.push([1, 28, 0.4, 34, 1.1, 1.2, 'console', '-z'], [1, 35.2, -5.5, 35.8, -3.5, 1.9, 'cabinet', '-x']);
F.push([1, 30, -10.6, 33, -9.4, 0.76, 'table'], [1, 28, -12.6, 30.6, -11.8, 0.8, 'sofa', '+z'], [1, 35.2, -12, 35.8, -7.5, 1.9, 'shelf', '-x']);
F.push([1, 21.5, -10, 25.5, -7, 0.76, 'table']);
F.push([1, 13.6, -12.4, 17.8, -11.8, 1.9, 'shelf', '+z'], [1, 13.6, -10, 17.8, -9.4, 1.9, 'shelf', '+z'], [1, 15.5, -7.2, 17.5, -6, 0.76, 'table']);
// basement: deposit box walls and the island tables, the antechamber's guard desk, the bullion store (the vault's own cash and tables are the model's)
F.push([-1, 13.3, 0.1, 31.7, 0.7, 2.2, 'cabinet', '-z'], [-1, 19, -6.7, 31.7, -6.1, 2.2, 'cabinet', '+z'], [-1, 31.1, -6, 31.7, 0, 2.2, 'cabinet', '-x']);
F.push([-1, 17, -3.6, 21.5, -2.4, 0.9, 'table'], [-1, 24, -3.6, 28.5, -2.4, 0.9, 'table']);
F.push([-1, 14, -15.5, 16.4, -14.5, 0.76, 'table'], [-1, 16.6, -16.6, 18.6, -15.9, 1.9, 'cabinet', '+z']);
F.push([-1, 28.2, -9.2, 29.8, -8, 1.2, 'crate'], [-1, 28.2, -16, 29.8, -14.8, 1.2, 'crate'], [-1, 29, -13.2, 31, -12, 0.9, 'table'], [-1, 31.1, -11, 31.7, -8, 2.2, 'cabinet', '-x']);
// the street: a police cordon of crates and the bank's planters along the kerb
F.push([0, 6, 82.8, 8.4, 83.8, 0.9, 'crate'], [0, 31.6, 82.8, 34, 83.8, 0.9, 'crate']);
export const FURNITURE = F;

export const SUSPECT_SPOTS = [
  // the hall: the floor around the teller island, by the pillars, the back of the hall, the porch and the landing
  [0, 8, 16], [0, 32, 16], [0, 20, 15], [0, 8, 30], [0, 32, 30], [0, 8, 46], [0, 32, 46], [0, 12, 58], [0, 28, 58], [0, 4, 66], [0, 36, 66], [0, 20, 70], [0, 10.2, 74.1], [0, 30.2, 74.1],
  [0, 20, 3], [0, 9, 3], [0, 31, 3], [LF, 8.9, 2.9], [LF, 31.6, 2.8], [LF, 20, 2.5],
  // the teller island
  [0, 16.7, 26], [0, 23.4, 27.9], [0, 17, 46], [0, 23, 46],
  // the back wing, both floors
  [0, 19, -2], [0, 29, -4], [0, 22, -10.5], [0, 10.5, -11], [0, 30, -10],
  [1, 17, -1], [1, 24, -0.5], [1, 16.5, -8.5], [1, 23.5, -5], [1, 31, -2], [1, 11, -11],
  // the basement
  [-1, 10.5, -13], [-1, 16, -1.5], [-1, 26, -5], [-1, 15, -10], [-1, 18, -15], [-1, 25.2, -12.4], [-1, 30, -11],
];
export const CIV_SPOTS = [
  [0, 14, 20], [0, 26, 20], [0, 11, 36], [0, 29, 36], [0, 20, 56], [0, 15, 66], [0, 25, 66], [0, 7.2, 71.1], [0, 33, 70.9], [0, 18.8, 39.9], [0, 21, 33],
  [0, 30, -0.5], [0, 15, -7.6], [0, 18, -10], [0, 33, -9.5], [1, 19, -11], [1, 25, -6], [1, 33, -3], [-1, 22, -1], [-1, 18, -11],
];
export const CIV_MUST = [[-1, 26.6, -12.8]];                    // one hostage kept in the vault with the bomb
export const BOMB_SPOTS = [[0, 15.5, -5, 1.05], [0, 30.2, -2.1, 0.76], [1, 31, 0.75, 1.2], [1, 23.5, -8.5, 0.76], [1, 16.5, -6.6, 0.76], [0, 21.5, -8.4, 0.76],
  [-1, 19, -3, 0.9], [0, 20, 37, 0], [0, 20, 64, 0]];
export const BOMB_MUST = [-1, 24.9, -12, 0];              // always one in the vault, on its own clock
export const HVT = { name: 'Manager', at: [1, 31.5, -8.2], guards: [[1, 29, -7.5], [1, 33.5, -11]], flee: [-1, 25.4, -11.4] };

// ---- shape helpers ----
const inR = (x, z, r) => x >= r.x0 && x <= r.x1 && z >= r.z0 && z <= r.z1;
export const inStair = (x, z) => x > STAIR.x0 && x < STAIR.x1 && z > STAIR.z0 && z < STAIR.z1;
export const inBase = (x, z) => inR(x, z, BASE);
export const inWing = (x, z) => inR(x, z, BACK);
export const inStair2 = (x, z) => x > STAIR2.x0 && x < STAIR2.x1 && z > STAIR2.z0 && z < STAIR2.z1;
// the hall's walkable heights from the model's grid
const ROWS = HF.map(r => { const a = []; for (let i = 0; i < r.length; i += 2) for (let k = 0; k < r[i + 1]; k++) a.push(r[i]); return Uint16Array.from(a); });
export const hallAt = (x, z) => { const i = Math.floor((x - HG.x0) / HG.c), k = Math.floor((z - HG.z0) / HG.c); return i >= 0 && k >= 0 && i < HG.nx && k < HG.nz ? PAL[ROWS[k][i]] : null; };
export const inHall = (x, z) => inR(x, z, HALL) && !inWing(x, z) && !!(hallAt(x, z) || []).length;
// the vault's sill and steps (from its model's grid), above the basement floor
const VHM = new Map(VH.map(([k, i, cm]) => [k * VG.nx + i, cm / 100]));
const vaultAt = (x, z) => { const i = Math.floor((x - VG.x0) / VG.c), k = Math.floor((z - VG.z0) / VG.c); return i >= 0 && k >= 0 && i < VG.nx && k < VG.nz ? VHM.get(k * VG.nx + i) || 0 : 0; };
const onLanding = (x, z) => x > PORCH.x0 && x < PORCH.x1 && z > PORCH.z0 && z < 6.2;
const stairT = z => (STAIR.z1 - z) / (STAIR.z1 - STAIR.z0), stairUp = z => Math.min(1, stairT(z) / 0.85) * H;   // (both flights alike)
// Every walkable surface over (x, z) as [height, nav layer]. Layers: 0 basement, 1 ground (street, hall, back wing), 2 the landing
// and the back wing's upper floor.
function surfaces(x, z) {
  if (inStair2(x, z)) return stairT(z) > 0.85 ? [[H, 2]] : [[stairUp(z), 1]];
  if (inStair(x, z)) return stairT(z) > 0.85 ? [[0, 1], [H, 2]] : [[stairUp(z) - H, 0], [H, 2]];
  if (inBase(x, z)) return inWing(x, z) ? [[-H + vaultAt(x, z), 0], [0, 1], [H, 2]] : [[-H + vaultAt(x, z), 0], [0, 1]];
  if (inWing(x, z) || (x > BACK.x0 && x < BACK.x1 && z > BACK.z1 && z < BACK.z1 + 0.1)) return [[0, 1], [H, 2]];   // (and the 5 cm between the wing and the landing's first cell, where you dropped through)
  if (inR(x, z, HALL)) { const hs = hallAt(x, z); if (hs && hs.length) return hs.map(h => [h, h > 2.5 ? 2 : 1]); }
  return [[0, 1]];
}
function floorRay(ox, oy, oz, dx, dy, dz, best) {
  if (Math.abs(dy) > 1e-9) for (const py of [-H, 0, LAND, H]) {
    const t = (py - oy) / dy; if (t <= 1e-6 || t >= best) continue; const x = ox + dx * t, z = oz + dz * t;
    if ((py === -H && inBase(x, z)) || (py === 0 && !inStair(x, z) && !inStair2(x, z)) || (py === LAND && onLanding(x, z) && !inWing(x, z)) || (py === H && inWing(x, z) && !inStair2(x, z))) best = t;
  }
  return best;
}
function solidFloor(x, y, z) {
  if (y < -H) return true;
  if (inWing(x, z) && !inStair2(x, z) && y < H && y > H - 0.2) return true;   // the back wing's upper floor
  if (inBase(x, z)) return !inStair(x, z) && y < 0 && y > -0.2;
  if (y < 0) return true;
  return onLanding(x, z) && y < LAND && y > LAND - 0.2;
}
function floorAt(x, z, y) {
  if (inStair(x, z) || inStair2(x, z)) return 'concrete';
  if (inWing(x, z) || inBase(x, z)) { const f = y < -1 ? -1 : y > H - 1 ? 1 : 0; for (const r of ROOMS) if (r[0] === f && x >= r[2] && x <= r[4] && z >= r[3] && z <= r[5]) return r[6] === 'carpet' ? 'carpet' : 'concrete'; }
  return 'concrete';
}
export const PARKED = park([[-6, 91.3, Math.PI], [-6, 83.3, 0], [46, 91.3, Math.PI], [46, 79.3, 0]], 4);
// Solids that are not room walls: the hall (its walls, pillars, counters and benches, from the model), the railing round the
// stair wells, the buildings hard against the bank (the city's), the parked cars.
// The neighbours: [x0, x1, z0, z1, height]. West and east of the bank, their fronts on the street line (z 73.4, the bank's own facade);
// behind it, one across the back; and the two slips between the back wing and the hall's corners.
export const BLOCKS = [[-22, 0.2, -40, 73.4, 24], [40.2, 62, -40, 73.4, 28], [0.2, 40.2, -40, -13, 26], [0.2, 4, -13, -0.6, 8], [36, 40.2, -13, -0.6, 8], ...SIDES];   // SIDES: the neighbours out to the bank's own walls, so no slot shows between them (tools/bank_sides.py)
// A model box you would stand on rather than walk into: its top is (about) the walkable surface over it, like the blocks the
// grand stairs' steps were cut into. The floor heights already carry you up them; as walls they stopped you at the first step.
function underfoot(x0, x1, y1, z0, z1) {
  let top = -Infinity; const e = 0.05;
  for (const [x, z] of [[x0 + e, z0 + e], [x1 - e, z0 + e], [x0 + e, z1 - e], [x1 - e, z1 - e], [(x0 + x1) / 2, (z0 + z1) / 2]]) {
    if (!inR(x, z, HALL) || inWing(x, z)) return false;
    for (const [h] of surfaces(x, z)) if (h <= y1 + 0.3 && h > top) top = h;
  }
  return y1 <= top + 0.1 && y1 > 0.15;
}
// The arch at the top of the grand stairs: open into the back wing's upstairs, glazed above it (over the back wing's roof).
export const ARCH = { z: 1.2, x0: 18.4, x1: 22.6, y0: 2 * H, y1: 8.3 };
function extra({ boxes }) {
  const box = (kind, x0, x1, y0, y1, z0, z1, o = {}) => boxes.push(Object.assign({ f: 0, kind, x0, x1, y0, y1, z0, z1 }, o));
  // Low model pieces (furniture, counters, benches, balustrades, low partitions: under 2.6 m above their floor, nothing of the
  // model stacked on them) let bullets through: their boxes only approximate the model, so shots stopped in the air round them and
  // left marks on nothing. They still stop people and block sight.
  const ov = (a, c) => Math.max(0, Math.min(a[1], c[1]) - Math.max(a[0], c[0])) * Math.max(0, Math.min(a[5], c[5]) - Math.max(a[4], c[4]));
  // (bank_kit walls in, 12 m tall, any cell with no floor beside one with a floor: right at the hall's edges, but also two strips by the
  // grand stairs (x 12.5 and 23.75, z 7-12), where they stood as invisible walls in the open hall and took bullet marks in mid-air.
  // Away from the side walls (x 5..35) such a strip is only a gap at floor level: a waist-high fence, which bullets pass.)
  for (const a of BOXES) { const [x0, x1, y0, y1, z0, z1] = a; if (y0 === 0 && y1 >= 11.9 && x0 > 5 && x1 < 35 && z0 > 1.5 && z1 < 76) { box('screen', x0, x1, 0, 1.1, z0, z1); continue; } }
  for (const a of BOXES) { const [x0, x1, y0, y1, z0, z1] = a; if (y0 === 0 && y1 >= 11.9 && x0 > 5 && x1 < 35 && z0 > 1.5 && z1 < 76) continue; if (underfoot(x0, x1, y1, z0, z1)) continue;
    const area = (x1 - x0) * (z1 - z0), base = y0 > 3 ? LAND : 0;
    const low = y1 - base < 2.6 && !BOXES.some(c => c !== a && c[2] >= y1 - 0.06 && c[2] <= y1 + 0.3 && ov(a, c) > 0.3 * Math.min(area, (c[1] - c[0]) * (c[5] - c[4])));
    box(low ? 'screen' : 'scene', x0, x1, y0, y1, z0, z1); }
  box('glass', ARCH.x0 - 0.15, ARCH.x1 + 0.15, ARCH.y0, ARCH.y1 + 0.1, ARCH.z - 0.14, ARCH.z - 0.08, { horiz: true });   // on the outside of the facade (over the back wing's roof), overlapping its frame
  for (const [x0, x1, y0, y1, z0, z1] of VBOXES) box('scene', x0, x1, y0, y1, z0, z1, { f: -1 });
  const rail = (S, y) => { const z0 = S.z0 + (S.z1 - S.z0) * 0.15, f = Math.round(y / H); box('fence', S.x1, S.x1 + 0.08, y, y + 1.05, z0, S.z1 + 0.08, { f }); box('fence', S.x0 - 0.08, S.x0, y, y + 1.05, z0, S.z1 + 0.08, { f }); box('fence', S.x0 - 0.08, S.x1 + 0.08, y, y + 1.05, S.z1, S.z1 + 0.08, { f }); };   // both long sides and across the far end (gfx draws them: wellRails)
  rail(STAIR, 0); rail(STAIR2, H);   // the wells' rails, ground floor and upstairs
  for (const [x0, x1, y0, y1, z0, z1] of GLAZE) box('glass', x0, x1, y0, y1, z0, z1, { horiz: z1 - z0 < x1 - x0 });
  // the entrance vestibule's two sides (the model's own side glass barely shows): framed panes just outside them, facade to front
  for (const [x0, x1] of [[17.47, 17.53], [22.41, 22.47]]) box('glass', x0, x1, 0, 3.7, 75.5, 77.55, { horiz: false });   // the model's openings onto the outside
  for (const [x0, x1, z0, z1, h] of BLOCKS) box('block', x0, x1, 0, h, z0, z1);
  // the stone front's ground storey (js/maps/bank-gfx.js, facade): the wings' plinth and rustication, the frontispiece's base either
  // side of the revolving door
  for (const [x0, x1, z1] of [[0.2, 12.05, 73.9], [28.25, 40.2, 73.9], [12.05, 17.45, 76.8], [22.85, 28.25, 76.8]]) box('block', x0, x1, 0, 6.1, 73.4, z1);
  for (const c of PARKED) { const b = carBox(c); box('pcar', b.x0, b.x1, 0, b.h, b.z0, b.z1); }
}
export default {
  // (q323: its baked light: tools/lightmap_bake.sh bank, 30 cm cells, reach 2.6 m)
  light: { url: 'models/bank/light.bin', min: [-1, -3.9, -18], n: [143, 99, 327], cell: 0.3, strips: true },
  id: 'bank', name: 'BANK', op: 'Operation STRONGROOM', intro: 'media/intro_bank.mp4', test: true, H, DOOR_H, YARD, layers: 3, layerFloor: [-1, 0, 1], maxDrop: 1.2, tods: ['day', 'night'],
  spawn: SPAWN, exit: EXIT, breaker: BREAKER, cars: [], parked: PARKED, rooms: ROOMS, openings: OPENINGS, glass: GLASS, furniture: FURNITURE,
  spots: { s: SUSPECT_SPOTS, c: CIV_SPOTS, b: BOMB_SPOTS }, hvt: HVT, veg: null, counts: { s: 18, c: 10, b: 3 }, time: 1200, fuse: 360, patrolMax: 22,
  stairs: [{ ...STAIR, yb: -H, n: 1 }, { ...STAIR2, yb: 0, n: 1 }], foot: BASE, bombMust: BOMB_MUST, civMust: CIV_MUST,
  lobby: { x: 20, y: 1.6, z: 104.3, tx: 20, tz: 98.3 },
  hint: 'Lights out: MAIN BREAKER in the security office, upstairs in the back wing.',
  story: ['Midday. A crew walked into the old Merchants\' Exchange as customers and', 'locked the doors behind them: staff and customers are hostages, the vault', 'is wired, and the manager let them in. Patrol is pinned outside. You are next.'],
  brief: ['A crew holds the bank: 10 hostages, 3 bombs, the manager who let them in.', 'One bomb is in the vault: up the grand stairs, through the back, down two floors.', 'Its clock starts the moment you are inside: 6:00. A wrong wire costs 45 s.', 'The manager runs for the vault when he hears you. Arrest him or take him down.'],
  surfaces, floorRay, solidFloor, terrainY: () => 0, floorAt, extra,
  indoor: (f, x, z) => inWing(x, z) || inBase(x, z) || inR(x, z, HALL), onStairs: (x, z) => inStair(x, z) || (x > 10 && x < 30 && z > 4.5 && z < 13 && inR(x, z, HALL)),
  inside: (x, z, y) => inR(x, z, HALL) || inWing(x, z) || (inBase(x, z) && y < 0), objective: (x, z) => inR(x, z, HALL) || inWing(x, z) || inBase(x, z),
  roofY: (x, z) => inR(x, z, HALL) ? 30 : inWing(x, z) ? H : 0,
};

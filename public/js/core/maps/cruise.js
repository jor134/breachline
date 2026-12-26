// CRUISE SHIP: Operation DEAD CALM aboard the MS Locker of Davy Jones Cruises (an invented line), mid-ocean at night. Pirates came
// up the side from fast boats, took the ship and herded the passengers into the theatre; their captain holds the stage. Charges are
// set in the engine room below the public decks. The late party on the pool deck, forward, has noticed nothing (q314).
// The squad comes in by helicopter: fast-rope into the open well over the pool deck, then down the stair houses into the ship.
// Generic engine: ../level.js. The ship itself is a model (models/cruise, tools/cruise_kit.py) in the same frame: bow to -x, the
// centre line at z 0. The playable block is mid-ship, x 0..80, under the pool deck: the theatre (double height) forward, the atrium
// and its shops, a bar and the casino aft; above them the atrium gallery, a wine bar and the restaurant with its galley; one deck
// down from the theatre's foyer, a small engine room and its control room.
//
// Heights (H = 3.5, the model's own deck spacing): FE = 5 the engine room (17.5), F6 = 6 the main public deck (21), F7 = 7 the upper
// public deck (24.5), FP = 8 the pool deck (28, open to the sky in the well, under the sun deck's 2.5 m overhang elsewhere), the
// hovering helicopter's cabin at 38.5 (floor 11). Nav layers: 0 engine room, 1 main deck, 2 upper deck, 3 pool deck, 4 helicopter.
// Stairs: SA from the engine room to the pool deck (3 flights), SB from the main deck to the pool deck (2 flights): one flight a
// storey in the same footprint, climbing toward -z.
export const H = 3.5, DOOR_H = 2.2;
export const FE = 5, F6 = 6, F7 = 7, FP = 8, FH = 11;
export const YE = FE * H, Y6 = F6 * H, Y7 = F7 * H, YP = FP * H;
export const BLOCK = { x0: 0, x1: 80, z0: -15.5, z1: 15.5 };            // the public decks
export const ENGINE = { x0: 14, x1: 40, z0: -15.5, z1: -4 };            // the engine room and its control room (footprint)
// (q314: the deck forward runs on to the ship's own wall at x -22.4; it used to stop at nothing, halfway under the trellis)
export const POOL = { x0: -22.3, x1: 86, z0: -17.8, z1: 17.8 };         // the pool deck you can walk
// the deck party, under the black trellis at the bow end (open above, 5.7 to 7 m; 2.5 to 2.8 m under the sun deck round it): the
// dance floor in the middle, the DJ on its bow side facing the pool, a tiki bar to port, a buffet to starboard, dinner tables aft
export const TRELLIS = { x0: -13.5, x1: 6.4, z0: -10.2, z1: 10.2 };
export const FLOOR = { x0: -8.5, x1: 5.5, z0: -7, z1: 7 };
export const DJ = { x: -12.0, z: 0, face: Math.PI / 2 };
export const PARTY = { x0: -15, x1: 20, z0: -17.8, z1: 17.8 };
export const WELL = { x0: 23, x1: 63, z0: -11, z1: 11 };                // open to the sky (the sun deck round it, 2.5 m overhead)
// (q248: each with at least 2 m clear past both ends on every floor: a landing to step off onto, at the top and at the foot)
export const SA = { x0: 22.6, x1: 24.2, z0: -13, z1: -7, b: FE, n: 3 };
export const SB = { x0: 64.4, x1: 66.0, z0: 5.5, z1: 11.5, b: F6, n: 2 };
export const STAIRS = [SA, SB];
export const ATRIUM = { x0: 30, x1: 50, z0: -6, z1: 6 };                // the atrium's well through the upper deck
export const THEATRE = { x0: 0, x1: 22, z0: -15.5, z1: 15.5 };          // double height: no upper deck over it
export const HELI = { x0: 26, x1: 30.2, z0: -7.4, z1: -4.8, y: FH * H, door: [26.05, 29.4] };
export const SEA = 2.0;
export const YARD = { x0: -24, z0: -20, x1: 90, z1: 20 };
export const SPAWN = [[26.7, -6.1], [27.6, -6.1], [28.5, -6.1], [29.4, -6.1]];
export const EXIT = { x0: 24, x1: 30, z0: -11, z1: -6.5, y: YP };       // back to the rope under the helicopter
export const BREAKER = { x: 14.13, y: YE + 1.4, z: -12 };              // on the engine room's forward bulkhead

// [floor, name, x0, z0, x1, z1, floor finish]
export const ROOMS = [
  // the engine room: two generator sets either side of the stair, a pump and tank space; the control room aft of it
  [FE, 'Engine room', 14, -15.5, 32, -4, 'steelfloor'], [FE, 'Engine control', 32, -15.5, 40, -8, 'tileK'],
  // the main deck: theatre, foyer, the atrium with its shops either side, the bar, the aft foyer, the casino
  [F6, 'Theatre', 0, -15.5, 22, 15.5, 'carpetR'], [F6, 'Theatre foyer', 22, -15.5, 26, 15.5, 'marble'],
  [F6, 'Atrium', 26, -10, 54, 10, 'marble'],
  [F6, 'Boutique', 26, 10, 35, 15.5, 'oak'], [F6, 'Jeweller', 35, 10, 44, 15.5, 'carpetB'], [F6, 'Duty free', 44, 10, 54, 15.5, 'tileK'],
  [F6, 'Cafe', 26, -15.5, 35, -10, 'oak'], [F6, 'Gift shop', 35, -15.5, 44, -10, 'carpetB'], [F6, 'Photo shop', 44, -15.5, 54, -10, 'tileK'],
  [F6, 'Bar', 54, -15.5, 62, 15.5, 'oak'], [F6, 'Aft foyer', 62, -15.5, 68, 15.5, 'marble'], [F6, 'Casino', 68, -15.5, 80, 15.5, 'carpetR'],
  // the upper deck: the theatre's upper half, the upper foyer, the gallery round the atrium's well, the wine bar, the aft foyer, the
  // restaurant and its galley
  [F7, 'Theatre', 0, -15.5, 22, 15.5, 'void'], [F7, 'Upper foyer', 22, -15.5, 28, 15.5, 'marble'], [F7, 'Atrium gallery', 28, -15.5, 52, 15.5, 'carpetB'],
  [F7, 'Wine bar', 52, -15.5, 62, 15.5, 'oak'], [F7, 'Aft foyer', 62, -15.5, 68, 15.5, 'marble'], [F7, 'Restaurant', 68, -15.5, 80, 8, 'carpetB'], [F7, 'Galley', 68, 8, 80, 15.5, 'tileK'],
  // the two stair houses on the pool deck
  [FP, 'Stair house', 21.8, -15.4, 25, -6.6, 'tileK'], [FP, 'Stair house', 64, 3.2, 67.2, 11.8, 'tileK'],
];
// [floor, x0, z0, x1, z1, kind, 'ext' | 'hidden']
export const OPENINGS = [
  [FE, 32, -14.5, 32, -13.3, 'door'],                                                          // engine room to its control room
  [F6, 22, -6.2, 22, -3.8, 'gap'], [F6, 22, 3.8, 22, 6.2, 'gap'],                               // the theatre's doors (open arches)
  [F6, 26, -9.5, 26, 9.5, 'gap'], [F6, 54, -9.5, 54, 9.5, 'gap'],                                // foyer, atrium, bar: one open run
  [F6, 29, 10, 32, 10, 'gap'], [F6, 38, 10, 41, 10, 'gap'], [F6, 47.5, 10, 50.5, 10, 'gap'],    // the shops' fronts onto the atrium
  [F6, 29, -10, 32, -10, 'gap'], [F6, 38, -10, 41, -10, 'gap'], [F6, 47.5, -10, 50.5, -10, 'gap'],
  [F6, 62, -7, 62, -3, 'gap'], [F6, 62, 3, 62, 7, 'gap'], [F6, 68, -3, 68, 3, 'gap'],           // bar to the aft foyer, the casino's entrance
  [F6, 54, -13, 54, -11.8, 'door'], [F6, 54, 11.8, 54, 13, 'door'],                             // the shops' back doors into the bar
  [F7, 28, -14, 28, 14, 'gap'], [F7, 52, -14, 52, 14, 'gap'], [F7, 62, -5, 62, 5, 'gap'],       // upper foyer, gallery, wine bar, aft foyer
  [F7, 68, -4, 68, 2, 'gap'], [F7, 72, 8, 73.2, 8, 'door'], [F7, 68, 11, 68, 12.2, 'door'],     // restaurant entrance; galley doors
  [FP, 25, -14.9, 25, -13.7, 'door', 'ext'], [FP, 64.6, 3.2, 65.8, 3.2, 'door', 'ext'],        // the stair houses' doors onto the deck
];
// (no windows: the public decks' outer walls stand inside the cabins' balconies)
export const GLASS = [];

// [floor, x0, z0, x1, z1, height, kind, face]
const F = [];
// engine room: two generator sets, a tank, a pump skid, the workbench; the control room's console and switchboards
F.push([FE, 15, -15.2, 21, -11.6, 2.3, 'genset', '+z'], [FE, 25.6, -15.2, 31.6, -11.6, 2.3, 'genset', '+z']);
F.push([FE, 14.3, -8.2, 17.2, -5.2, 1.8, 'tank'], [FE, 28.6, -9.6, 31.4, -7.4, 1.2, 'pump'], [FE, 25.5, -4.7, 29.5, -4.15, 0.9, 'counter', '-z']);
F.push([FE, 32.6, -15.3, 39.4, -14.6, 0.95, 'console', '+z'], [FE, 39.3, -14.4, 39.9, -9, 2.0, 'cabinet', '-x'], [FE, 34, -11.8, 36, -10.6, 0.76, 'table']);
// theatre: the stage's curtain at the bow end, rows of seats facing it (an aisle down the middle and either side)
F.push([F6, 0.05, -12, 0.45, 12, 6.5, 'curtain', '+x'], [F6, 5.6, -11, 6.0, 11, 0.5, 'stagelip', '+x']);
for (let x = 9.6; x <= 19.4; x += 1.6) { F.push([F6, x, -13.6, x + 0.6, -1.3, 0.85, 'tseats', '-x'], [F6, x, 1.3, x + 0.6, 13.6, 0.85, 'tseats', '-x']); }
// foyer and atrium: a sculpture in the well, benches, the purser's desk
F.push([F6, 39, -1, 41, 1, 2.4, 'sculpture'], [F6, 33, -5.6, 36, -4.8, 0.45, 'sofa', '+z'], [F6, 44, 4.8, 47, 5.6, 0.45, 'sofa', '-z'], [F6, 27, 6, 28, 9.4, 1.05, 'counter', '+x']);
// the shops: a counter and shelves each
// (north shops face -z, onto the atrium; south ones +z: a counter 2.5 m in from the back wall, shelves along it)
for (const x0 of [26, 35, 44]) for (const s of [1, -1]) {
  const back = s * 15.5, f = s > 0 ? '-z' : '+z', cz = back - s * 2.5;
  F.push([F6, x0 + 1, Math.min(cz, cz - s * 0.7), x0 + 4, Math.max(cz, cz - s * 0.7), 1.0, 'counter', f]);
  F.push([F6, x0 + 0.5, Math.min(back, back - s * 0.45), x0 + 8.5, Math.max(back, back - s * 0.45), 1.9, 'shelf', f]); }
// the bar: the long bar, stools, tables
F.push([F6, 55, -3, 56, 3, 1.1, 'counter', '+x'], [F6, 54.3, -3, 54.8, 3, 2.0, 'shelf', '+x']);
for (const [x, z] of [[58, -10], [58, 10], [60, -6], [60, 7]]) F.push([F6, x - 0.6, z - 0.6, x + 0.6, z + 0.6, 0.76, 'table']);
// the casino: the casino map's slot machines (reels that spin) along both walls and in two banks back to back, its card and roulette
// tables in the middle (pieces drawn by casino-gfx.js)
const slotRow = (x0, x1, z, face) => { for (let x = x0; x + 1.0 <= x1 + 0.01; x += 1.05) F.push([F6, x, z, x + 1.0, z + 0.75, 1.95, 'slot', face]); };
slotRow(69, 79.5, -15.4, '+z'); slotRow(69, 79.5, 14.65, '-z'); slotRow(69.5, 79.5, -10.25, '-z'); slotRow(69.5, 79.5, -9.5, '+z'); slotRow(69.5, 79.5, 8.75, '-z'); slotRow(69.5, 79.5, 9.5, '+z');
F.push([F6, 69.6, -4.6, 72.8, -2.8, 0.78, 'bj', '+z'], [F6, 74.6, -4.7, 78.2, -2.8, 0.78, 'poker', '+z'], [F6, 69.6, 2.0, 73.0, 4.6, 0.8, 'roulette', '-z'], [F6, 75.0, 2.8, 78.2, 4.6, 0.78, 'bj', '-z']);
// upper deck: the gallery's benches and art, the wine bar, the restaurant's tables, the galley's counters
F.push([F7, 32, 9, 35, 9.8, 0.45, 'sofa', '-z'], [F7, 45, -9.8, 48, -9, 0.45, 'sofa', '+z'], [F7, 29, 14.6, 51, 15.2, 1.6, 'artwall', '-z'], [F7, 29, -15.2, 51, -14.6, 1.6, 'artwall', '+z']);
F.push([F7, 53, -6, 54, 6, 1.1, 'counter', '+x'], [F7, 52.3, -6, 52.8, 6, 2.0, 'shelf', '+x']);
for (const [x, z] of [[58, -11], [58, 11], [59, 0]]) F.push([F7, x - 0.6, z - 0.6, x + 0.6, z + 0.6, 0.76, 'table']);
for (const x of [71, 74.5, 78]) for (const z of [-12.5, -8, -3.5, 1.5]) F.push([F7, x - 0.75, z - 0.6, x + 0.75, z + 0.6, 0.76, 'table']);
F.push([F7, 68.3, 14.6, 79.7, 15.3, 0.95, 'counter', '-z'], [F7, 72, 10.8, 78, 12, 0.95, 'counter', '-z'], [F7, 79.3, 8.4, 79.9, 14, 1.9, 'cabinet', '-x']);
// the deck party (q314)
F.push([FP, -11.6, -1.6, -10.8, 1.6, 1.1, 'djbooth', '+x'], [FP, -11.9, -4.4, -10.9, -3.2, 1.7, 'tspeaker', '+x'], [FP, -11.9, 3.2, -10.9, 4.4, 1.7, 'tspeaker', '+x']);
F.push([FP, -7, -14.2, 1, -13.3, 1.1, 'tikibar', '+z'], [FP, -7, -17.4, 1, -16.8, 1.9, 'tikiback', '+z']);
for (let x = -6.4; x < 0.8; x += 1.15) F.push([FP, x - 0.22, -12.95, x + 0.22, -12.51, 0.78, 'stool']);
F.push([FP, -7.5, 13.4, -3.5, 14.5, 0.9, 'buffet', '-z'], [FP, -1.5, 13.4, 2.5, 14.5, 0.9, 'buffet', '-z']);
for (const x of [11.5, 16.5]) for (const z of [-11.5, -6.5, 6.5, 11.5]) F.push([FP, x - 0.9, z - 0.9, x + 0.9, z + 0.9, 0.76, 'dtable']);
for (const x of [-7, -1.5, 4]) for (const s of [-1, 1]) F.push([FP, x - 0.35, s * 9.1 - 0.35, x + 0.35, s * 9.1 + 0.35, 1.1, 'hightable']);
// its guests: [x, z, facing (0 = +z), floor], each a column you go round: most on the dance floor, at least 1.05 m apart, turned
// more or less to the DJ, with a lane along the middle; a few by the high tables, the bar and the buffet
export const DANCERS = [];
{ let sd = 41; const rr = () => { sd = (sd * 16807) % 2147483647; return sd / 2147483647; };
  const busy = (x, z) => F.some(q => q[0] === FP && x > q[1] - 0.5 && x < q[3] + 0.5 && z > q[2] - 0.5 && z < q[4] + 0.5) || DANCERS.some(d => Math.hypot(d[0] - x, d[1] - z) < 1.05);
  const put = (x, z, tx, tz, wob) => { x = +x.toFixed(2); z = +z.toFixed(2); if (busy(x, z)) return false; DANCERS.push([x, z, +(Math.atan2(tx - x, tz - z) + (rr() - 0.5) * wob).toFixed(2), FP]); return true; };
  for (let i = 0; i < 900 && DANCERS.length < 40; i++) { const x = FLOOR.x0 + 0.5 + Math.pow(rr(), 1.25) * (FLOOR.x1 - FLOOR.x0 - 1), z = FLOOR.z0 + 0.5 + rr() * (FLOOR.z1 - FLOOR.z0 - 1); if (Math.abs(z) > 0.8) put(x, z, DJ.x, DJ.z, 1.8); }
  for (const [x, z, tx, tz] of [[-6.2, -10.1, -7, -9.1], [-0.6, -10.0, -1.5, -9.1], [4.9, -9.9, 4, -9.1], [-7.9, 10.0, -7, 9.1], [-0.6, 10.1, -1.5, 9.1], [4.8, 8.3, 4, 9.1], [2.2, -13.0, 1, -13.7], [-7.9, -12.4, -6, -13.5], [-4.8, 12.6, -5, 14], [0.4, 12.5, 0.5, 14]]) put(x, z, tx, tz, 0.6);
  for (const [x, z] of DANCERS) F.push([FP, x - 0.22, z - 0.22, x + 0.22, z + 0.22, 1.7, 'dancer']); }
export const FURNITURE = F;

export const SUSPECT_SPOTS = [
  // pool deck: aft of the party, out of its sight (q314)
  [FP, 82, -13], [FP, 63, 14], [FP, 52, -13], [FP, 40, -14], [FP, 40, 14], [FP, 62, -14], [FP, 75, 0], [FP, 82, 13], [FP, 31, 8],
  // upper deck
  [F7, 29.5, 12], [F7, 51, -12], [F7, 40, 9], [F7, 25, 2], [F7, 57, 1], [F7, 74.5, -10.3], [F7, 75, 9.8], [F7, 63, -2],
  // main deck
  [F6, 35, 3.5], [F6, 46, -5], [F6, 30.5, 12.5], [F6, 49, -12.5], [F6, 58.5, 3], [F6, 74, 6.8], [F6, 76, -12.6], [F6, 14.2, -14.6], [F6, 18.2, 14.6],
  [F6, 24.8, 6], [F6, 65, -6],
  // engine room
  [FE, 18, -9.5], [FE, 24.8, -6], [FE, 36.5, -9.5],
];
export const CIV_SPOTS = [[F6, 7.4, -8], [F6, 7.4, -3], [F6, 7.4, 3], [F6, 7.4, 8], [F6, 12.4, 0], [F6, 16.4, 0], [F6, 74, 0], [F7, 70.5, 4.5], [F6, 31, -13]];
export const CIV_MUST = [[F6, 7.4, 0]];                          // a passenger kept at the foot of the stage, in the captain's sight
export const BOMB_SPOTS = [[FE, 27.5, -4.42, 0.9], [FE, 19, -5.2, 0], [FE, 24.0, -15.0, 0], [FE, 36, -14.95, 0.95], [FE, 38.6, -11, 0], [FE, 30, -6.4, 0]];
export const BOMB_MUST = [FE, 18, -10.7, 0];                     // one always against a generator set
export const HVTS = [{ at: [F6, 3, 0], guards: [[F6, 4.6, -5], [F6, 4.6, 5]], flee: null, name: 'CAPTAIN' }];
// the fast rope from the helicopter's door to the pool deck (fields as in casino.js)
export const ROPES = [{ x: 28, z: HELI.z1 + 0.45, top: HELI.y, bot: YP, out: [0, 1], step: [27.5, -3.0, YP], top0: [28, -6.1, HELI.y], win: null, heli: true }];

// ---- shape helpers ----
const inR = (R, x, z) => x >= R.x0 && x <= R.x1 && z >= R.z0 && z <= R.z1;
export const inBlock = (x, z) => inR(BLOCK, x, z);
export const inHeli = (x, z) => x > HELI.x0 && x < HELI.x1 && z > HELI.z0 && z < HELI.z1;
export const inWell = (x, z) => inR(WELL, x, z);
const inStairOf = (st, x, z) => x > st.x0 && x < st.x1 && z > st.z0 && z < st.z1;
export const stairAt = (x, z) => STAIRS.find(st => inStairOf(st, x, z));
const inEngine = (x, z) => (x >= 14 && x <= 32 && z >= -15.5 && z <= -4) || (x >= 32 && x <= 40 && z >= -15.5 && z <= -8);
const atriumHole = (x, z) => x > ATRIUM.x0 && x < ATRIUM.x1 && z > ATRIUM.z0 && z < ATRIUM.z1;
const upperDeck = (x, z) => x >= 22 && x <= BLOCK.x1 && z >= BLOCK.z0 && z <= BLOCK.z1 && !atriumHole(x, z);
// a flight: from its foot (z1) up one storey to its top landing (the last 15% of the run, at z0)
const stairT = (st, z) => (st.z1 - z) / (st.z1 - st.z0), stairUp = (st, z) => Math.min(1, stairT(st, z) / 0.85) * H;
const LI = { [FE]: 0, [F6]: 1, [F7]: 2, [FP]: 3, [FH]: 4 };
// the fly-in: from far out over the sea off the ship's side, sliding in sideways with the helicopter's open left side (its door,
// +z) toward the ship, so the squad sees the ship the whole way in (q249)
const FLY0 = [120, 50, -300], FLY1 = [40, 14, -110];
export const FLY = { T: 16, drop: 1.6,
  at(t) { const u = Math.min(1, Math.max(0, t / FLY.T)), e = 1 - (1 - u) ** 3, a = (1 - e) * (1 - e), b = 2 * (1 - e) * e; return [a * FLY0[0] + b * FLY1[0], a * FLY0[1] + b * FLY1[1], a * FLY0[2] + b * FLY1[2]]; },
  aboard: (x, z, y) => inHeli(x, z) && y > HELI.y - 1 };

// Every walkable surface over (x, z) as [height, nav layer].
function surfaces(x, z) {
  const st = stairAt(x, z);
  if (st) {   // each flight's span, and the top landing of the last
    const t = stairT(st, z), up = stairUp(st, z), o = [];
    for (let k = 0; k < st.n; k++) { const f = st.b + k; if (t > 0.85) o.push([(f + 1) * H, LI[f + 1]]); else o.push([f * H + up, LI[f]]); }
    return o;
  }
  const o = [];
  if (inHeli(x, z)) o.push([HELI.y, 4]);
  if (inEngine(x, z)) o.push([YE, 0]);
  if (inBlock(x, z)) o.push([Y6, 1]);
  if (upperDeck(x, z)) o.push([Y7, 2]);
  if (inR(POOL, x, z)) o.push([YP, 3]);
  return o.sort((a, c) => a[0] - c[0]);
}
// the floors as slabs a ray or a fall stops on (each with where it is solid)
const SLABS = [
  [YE, (x, z) => inEngine(x, z) && !(stairAt(x, z))],
  [Y6, (x, z) => inBlock(x, z) && !inStairOf(SA, x, z) && !inStairOf(SB, x, z)],
  [Y7, (x, z) => upperDeck(x, z) && !stairAt(x, z)],
  [YP, (x, z) => inR(POOL, x, z) && !stairAt(x, z)],
  [HELI.y, inHeli], [HELI.y + 2, inHeli],
];
function floorRay(ox, oy, oz, dx, dy, dz, best) {
  if (Math.abs(dy) > 1e-9) for (const [py, at] of SLABS) { const t = (py - oy) / dy; if (t <= 1e-6 || t >= best) continue; if (at(ox + dx * t, oz + dz * t)) best = t; }
  { const t = (SEA - oy) / (Math.abs(dy) > 1e-9 ? dy : 1e-9); if (t > 1e-6 && t < best) best = t; }
  return best;
}
function solidFloor(x, y, z) {
  if (y < SEA) return true;
  for (const [py, at] of SLABS) if (y < py + 0.02 && y > py - 0.25 && at(x, z)) return true;
  return false;
}
function floorAt(x, z, y) {
  if (stairAt(x, z)) return 'metal'; if (y > YP - 1) return inBlock(x, z) && y < YP + 0.5 && (inR({ x0: 21.8, x1: 25, z0: -15.4, z1: -6.6 }, x, z) || inR({ x0: 64, x1: 67.2, z0: 3.2, z1: 11.8 }, x, z)) ? 'metal' : 'wood';
  const f = Math.round(y / H); for (const r of ROOMS) if (r[0] === f && x >= r[2] && x <= r[4] && z >= r[3] && z <= r[5]) return r[6] === 'oak' ? 'wood' : /carpet/.test(r[6]) ? 'carpet' : r[6] === 'steelfloor' ? 'metal' : 'concrete';
  return 'concrete';
}
// Solids that are not room walls: the deck's rails and its ends, the pool and its tubs and platforms, the rails round the atrium's well
// and the stairs' wells, the helicopter.
function extra({ boxes }) {
  const box = (kind, x0, x1, y0, y1, z0, z1, o = {}) => boxes.push(Object.assign({ f: Math.round(y0 / H), kind, x0, x1, y0, y1, z0, z1 }, o));
  const P = POOL, ry = 1.1;
  // the pool deck: the ship's rails along each side, and the deck's ends here (the rest of the ship is out of bounds)
  for (const z of [P.z0, P.z1]) box('fence', P.x0, P.x1, YP, YP + ry, z - 0.05, z + 0.05, { sub: 'rail' });
  for (const x of [P.x0, P.x1]) box('mass', x - 0.05, x + 0.05, YP, YP + 2.4, P.z0, P.z1);
  // the two forward corners: the ship's wall runs across them at a slant, with nothing behind it (q324)
  for (const s of [-1, 1]) box('mass', P.x0, -20.9, YP, YP + 2.4, s < 0 ? P.z0 : 17.1, s < 0 ? -17.1 : P.z1);
  // the pool, its tubs, the raised walk to its middle and the bandstand aft of it (the model's; solid here)
  box('mass', 39, 57.5, YP, YP + 1.2, -9.6, 9.6); box('mass', 30, 39, YP, YP + 0.6, -1.2, 1.2); box('mass', 57.5, 60.2, YP, YP + 0.6, -7.2, 7.2);
  for (const s of [-1, 1]) box('mass', 35, 39.5, YP, YP + 1.2, s < 0 ? -10 : 6, s < 0 ? -6 : 10);
  for (const s of [-1, 1]) box('mass', 67, 79, YP, YP + 1.0, s < 0 ? -16 : 9, s < 0 ? -9 : 16);   // the planters round the two skylights
  // the atrium's well: a glass-topped rail round it on the upper deck
  const A = ATRIUM; for (const z of [A.z0, A.z1]) box('fence', A.x0, A.x1, Y7, Y7 + ry, z - 0.05, z + 0.05, { sub: 'rail' });
  for (const x of [A.x0, A.x1]) box('fence', x - 0.05, x + 0.05, Y7, Y7 + ry, A.z0, A.z1, { sub: 'rail' });
  // the stairs' wells: a rail along each side on every floor a flight leaves from or reaches; across the far end where nothing goes on
  for (const st of STAIRS) for (let k = 0; k <= st.n; k++) { const f = st.b + k, y = f * H;
    for (const x of [st.x0, st.x1]) box('fence', x - 0.05, x + 0.05, y, y + ry, st.z0, st.z1, { sub: 'rail' });
    if (k === 0) box('fence', st.x0, st.x1, y, y + ry, st.z0 - 0.05, st.z0 + 0.05, { sub: 'rail' });   // the bottom floor: nothing under the top landing
    if (k === st.n) box('fence', st.x0, st.x1, y, y + ry, st.z1 - 0.05, st.z1 + 0.05, { sub: 'rail' }); }   // the top floor: across the foot's end
  const Hh = HELI, hy = Hh.y;
  box('heli', Hh.x0 - 0.1, Hh.x1 + 0.1, hy - 0.3, hy, Hh.z0 - 0.1, Hh.z1 + 0.1); box('heli', Hh.x0 - 0.1, Hh.x1 + 0.1, hy + 2, hy + 2.3, Hh.z0 - 0.1, Hh.z1 + 0.1);
  box('heli', Hh.x0 - 0.1, Hh.x0, hy, hy + 2, Hh.z0, Hh.z1); box('heli', Hh.x1, Hh.x1 + 0.1, hy, hy + 2, Hh.z0, Hh.z1); box('heli', Hh.x0, Hh.x1, hy, hy + 2, Hh.z0 - 0.1, Hh.z0);
  box('heli', Hh.x0, Hh.door[0], hy, hy + 2, Hh.z1, Hh.z1 + 0.1); box('heli', Hh.door[1], Hh.x1, hy, hy + 2, Hh.z1, Hh.z1 + 0.1);
}
const yAt = f => f * H;
const sunDeck = (x, z) => inR(POOL, x, z) && !inWell(x, z) && !inR(TRELLIS, x, z);
export default {
  // (q323: its baked light: tools/lightmap_bake.sh cruise, 25 cm cells, reach 2.4 m)
  light: { url: 'models/cruise/light.bin', min: [-25, 17.25, -17], n: [424, 60, 136], cell: 0.25, strips: true },
  id: 'cruise', name: 'CRUISE SHIP', op: 'Operation DEAD CALM', intro: 'media/intro_cruise.mp4', H, DOOR_H, YARD, layers: 5, layerFloor: [FE, F6, F7, FP, FH], maxDrop: 1.2, tods: ['night', 'dusk'],
  spawn: SPAWN, spawnY: HELI.y, spawnYaw: Math.PI, fly: FLY, exit: EXIT, breaker: BREAKER, cars: [], parked: [], rooms: ROOMS, openings: OPENINGS, glass: GLASS, furniture: FURNITURE,
  spots: { s: SUSPECT_SPOTS, c: CIV_SPOTS, b: BOMB_SPOTS }, hvts: HVTS, veg: null, counts: { s: 18, c: 8, b: 3 }, time: 1200, patrolMax: 16,
  stairs: STAIRS.map(st => ({ x0: st.x0, z0: st.z0, x1: st.x1, z1: st.z1, yb: st.b * H, n: st.n })), holes: [[F7, [ATRIUM.x0, ATRIUM.z0, ATRIUM.x1, ATRIUM.z1]]],
  foot: BLOCK, bombMust: BOMB_MUST, civMust: CIV_MUST, ropes: ROPES, yAt,
  lobby: { x: 28, y: HELI.y + 1.4, z: -5.0, tx: 28, tz: -7.5 },   // (in the door: you face out of it, at the ship, when you start)
  story: ["Mid-ocean, 2 a.m. Pirates slipped aboard the MS Locker and took the late", "show's audience hostage in the theatre; their captain has the stage. Charges", "are set in the engine room. The deck party upstairs has no idea."],
  brief: ['Pirates hold the MS Locker of Davy Jones Cruises: 8 hostages, 3 charges in the engine room, their captain.', 'Fast-rope from the helicopter into the pool deck\'s open well, then down a stair house into the ship. The party forward on that deck does not know: watch your fire.',
    'The passengers are in the theatre, forward on the main deck; the captain is on its stage. The engine room is one deck down from the theatre foyer.', 'Back to the rope under the helicopter to leave.'],
  surfaces, floorRay, solidFloor, terrainY: () => SEA, floorAt, extra,
  indoor: (f, x, z) => (f === FE || f === F6 || f === F7) && inBlock(x, z), onStairs: (x, z) => !!stairAt(x, z),
  inside: (x, z, y) => inBlock(x, z) && y > YE - 0.5 && y < YP - 0.1,
  objective: (x, z) => inBlock(x, z),
  roofY: (x, z) => inHeli(x, z) ? HELI.y + 2.3 : sunDeck(x, z) ? YP + 2.5 : inWell(x, z) || inR(TRELLIS, x, z) ? YP : SEA,
  hint: 'Lights out: MAIN BREAKER in the engine room.',
};

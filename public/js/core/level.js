// BREACHLINE level engine: builds walls, doors, collision, bullet rays and navigation from a map definition (core/maps/*).
// Pure logic (no DOM, no three). Runs in the Durable Object and in the browser.
import mansion from './maps/mansion.js';
import terminal from './maps/terminal.js';
import training from './maps/training.js';
import grandprix from './maps/grandprix.js';
import airport from './maps/airport.js';
import casino from './maps/casino.js';
import stadium from './maps/stadium.js';
import club from './maps/club.js';
import winery from './maps/winery.js';
import bank from './maps/bank.js';
import villa from './maps/villa.js';
import cruise from './maps/cruise.js';
// q278: the villa is the first mission now (the board lists them in this order); the mansion, its first take, comes last as an
// early build
export const MAPS = { training, villa, terminal, grandprix, airport, casino, stadium, club, winery, bank, mansion, cruise };
// Scheduled releases: a test map becomes part of the full game by itself at this moment (quest-store, 4 Dec 2026: the Meta holiday
// sale). Until then it is a test map; from then on everyone (clients and the server, which share this file) treats it as released,
// with no push needed. `test` is read live each time, so a page or room that stayed open across the moment changes over too.
// To change the date, edit it here; to release now, delete the map's line; to hold a map back, delete its line and keep test: true
// in the map file.
export const RELEASE_AT = { stadium: '2026-12-13T00:00:00-05:00', winery: '2026-12-13T00:00:00-05:00', bank: '2026-12-13T00:00:00-05:00' };
for (const [id, at] of Object.entries(RELEASE_AT)) {
  const m = MAPS[id], t = Date.parse(at), was = !!m.test;
  if (was) Object.defineProperty(m, 'test', { get: () => Date.now() < t, enumerable: true, configurable: true });
}
const cache = new Map();
export const MAP_IDS = Object.keys(MAPS);
export const MISSION_IDS = MAP_IDS.filter(k => !MAPS[k].training);
// Player-made maps (core/maps/custom.js) are added at run time once their data has been fetched.
export function registerMap(def) { const fresh = !MAPS[def.id]; MAPS[def.id] = def; cache.delete(def.id); if (fresh) { MAP_IDS.push(def.id); if (!def.training && def.id !== 'u_check' && def.id !== 'draft') MISSION_IDS.push(def.id); } return def; }
export const U = 0.5, T = 0.2;
const GRID = 4;   // spatial index bucket size (m)

// Furniture is never left in a door's way: anything within 0.9 m of a door, across its width, is slid along the wall until it is
// clear (if it still fits in its room without hitting other furniture or another door's space), or else cut back to the longer
// piece beside the door, or else dropped. Runs once per map, on the map's own list (the scenery and the simulation share it).
// The Breacher's wall panels (SWAT roles, stage 3): a few doorway-sized stretches of wall per map that his sledgehammer can break
// through, picked from the map's plan: walls shared by two rooms on one floor (long enough, 2 m clear of the doors on that wall, clear of glass, stairs and
// floor openings on that line, and away from vaults, lifts and stairwells), up to PANEL_MAX of them spread apart, and one outside
// wall of a ground-floor room for a new way in. Each is an opening like a door, with a sealed "door" of wall in it (d.panel):
// nothing opens it but the sledgehammer, and until then the suspects' paths do not go through it (level.pcell, findPath). A pick
// whose two sides turn out not to be walkable floor stays solid wall (d.solid).
const PANEL_W = 1.0, PANEL_MAX = 3, PANEL_GAP = 8, NO_PANEL = /void|stair|lift|shaft|vault|cage|count|safe|strong/i;
export function breachPanels(map) {
  if (map._panels) return map._panels;
  const rooms = (map.rooms || []).filter(r => r[6] !== 'void' && !NO_PANEL.test(r[1])), all = map.rooms || [], ops = map.openings || [], gl = map.glass || [];
  const onLine = (f, hz, line, a, b, list) => list.some(o => o[0] === f && (hz ? Math.abs(o[2] - line) < 0.05 && Math.abs(o[4] - line) < 0.05 && Math.max(o[1], o[3]) > a && Math.min(o[1], o[3]) < b
    : Math.abs(o[1] - line) < 0.05 && Math.abs(o[3] - line) < 0.05 && Math.max(o[2], o[4]) > a && Math.min(o[2], o[4]) < b));
  const nearStair = (f, x, z) => (map.stairs || []).some(st => x > st.x0 - 1.5 && x < st.x1 + 1.5 && z > st.z0 - 1.5 && z < st.z1 + 1.5) || (map.holes || []).some(([l, r]) => (l === f || l === f + 1) && x > r[0] - 1.5 && x < r[2] + 1.5 && z > r[1] - 1.5 && z < r[3] + 1.5);
  // the best spot on a stretch [a, b] of a wall line: as far from its ends and from openings as the stretch allows
  const spot = (f, hz, line, a, b) => { let best = null, bs = -1;
    // (centred on the 0.5 m wall grid, so the cut leaves no sliver of wall beside it)
    for (let c = Math.ceil((a + PANEL_W / 2 + 0.6) / U - 1e-6) * U; c <= b - PANEL_W / 2 - 0.6 + 1e-6; c += U) {
      const lo = c - PANEL_W / 2, hi = c + PANEL_W / 2; if (onLine(f, hz, line, lo - 2, hi + 2, ops) || onLine(f, hz, line, lo - 0.3, hi + 0.3, gl)) continue;
      // (no use beside a wide opening on the same wall: it already joins the two rooms)
      if (nearStair(f, hz ? c : line, hz ? line : c) || ops.some(o => o[0] === f && (o[5] === 'gap' || o[5] === 'arch') && onLine(f, hz, line, lo - 4, hi + 4, [o]))) continue; const sc = Math.min(c - a, b - c); if (sc > bs) { bs = sc; best = c; } }
    return best; };
  const cand = [];
  for (let i = 0; i < rooms.length; i++) for (let k = i + 1; k < rooms.length; k++) {
    const A = rooms[i], B = rooms[k]; if (A[0] !== B[0]) continue; const f = A[0];
    for (const [hz, la, lb] of [[false, A[4], B[2]], [false, A[2], B[4]], [true, A[5], B[3]], [true, A[3], B[5]]]) {
      if (Math.abs(la - lb) > 0.01) continue; const a = hz ? Math.max(A[2], B[2]) : Math.max(A[3], B[3]), b = hz ? Math.min(A[4], B[4]) : Math.min(A[5], B[5]);
      if (b - a < PANEL_W + 1.2) continue; const c = spot(f, hz, la, a, b); if (c === null) continue;
      cand.push({ f, hz, line: la, c, score: Math.min((A[4] - A[2]) * (A[5] - A[3]), (B[4] - B[2]) * (B[5] - B[3])) - Math.abs(f) * 5 });
    }
  }
  cand.sort((p, q) => q.score - p.score || p.c - q.c);
  const pick = []; for (const p of cand) { if (pick.length >= PANEL_MAX) break; const x = p.hz ? p.c : p.line, z = p.hz ? p.line : p.c; if (pick.some(q => Math.hypot((q.hz ? q.c : q.line) - x, (q.hz ? q.line : q.c) - z) < PANEL_GAP)) continue; pick.push(p); }
  // one outside wall of a ground-floor room: a stretch with no room on its other side, inside the map with room to stand outside
  const Y = map.YARD; let ext = null;
  for (const R of rooms.filter(r => r[0] === 0).sort((p, q) => (q[4] - q[2]) * (q[5] - q[3]) - (p[4] - p[2]) * (p[5] - p[3]))) {
    for (const [hz, line, a, b, out] of [[true, R[3], R[2], R[4], -1], [true, R[5], R[2], R[4], 1], [false, R[2], R[3], R[5], -1], [false, R[4], R[3], R[5], 1]]) {
      const ox = hz ? (a + b) / 2 : line + out * 1.5, oz = hz ? line + out * 1.5 : (a + b) / 2; if (ox < Y.x0 + 1 || ox > Y.x1 - 1 || oz < Y.z0 + 1 || oz > Y.z1 - 1) continue;
      const covered = all.some(o => o !== R && (hz ? Math.abs((out < 0 ? o[5] : o[3]) - line) < 0.01 && o[2] < b && o[4] > a : Math.abs((out < 0 ? o[4] : o[2]) - line) < 0.01 && o[3] < b && o[5] > a));
      if (covered || b - a < PANEL_W + 1.2) continue; const c = spot(0, hz, line, a, b); if (c === null) continue; ext = { f: 0, hz, line, c, ext: true }; break;
    }
    if (ext) break;
  }
  if (ext) pick.push(ext);
  return (map._panels = pick.map(p => p.hz ? [p.f, p.c - PANEL_W / 2, p.line, p.c + PANEL_W / 2, p.line, 'panel', p.ext ? 'ext' : ''] : [p.f, p.line, p.c - PANEL_W / 2, p.line, p.c + PANEL_W / 2, 'panel', p.ext ? 'ext' : '']));
}
const allOpenings = map => [...(map.openings || []), ...(map.custom ? [] : breachPanels(map))];
const DOOR_CLEAR = 0.9;
export function clearDoors(map) {
  if (map._doorsClear || !map.furniture) return; map._doorsClear = true;
  const zones = allOpenings(map).filter(o => o[5] === 'door' || o[5] === 'panel').map(([f, x0, z0, x1, z1]) => { const hz = Math.abs(z1 - z0) < 0.01;
    return hz ? { f, x0: Math.min(x0, x1) + 0.05, x1: Math.max(x0, x1) - 0.05, z0: z0 - DOOR_CLEAR, z1: z0 + DOOR_CLEAR, hz } : { f, x0: x0 - DOOR_CLEAR, x1: x0 + DOOR_CLEAR, z0: Math.min(z0, z1) + 0.05, z1: Math.max(z0, z1) - 0.05, hz }; });
  const hit = (a, b) => a.x0 < b.x1 && a.x1 > b.x0 && a.z0 < b.z1 && a.z1 > b.z0, rooms = map.rooms || [], keep = [];
  const roomOf = (f, x, z) => rooms.find(r => r[0] === f && x > r[2] && x < r[4] && z > r[3] && z < r[5]);
  for (const it of map.furniture) {
    const f = it[0], b = { x0: it[1], z0: it[2], x1: it[3], z1: it[4] };
    if (it[6] === 'dancer' || !zones.some(zn => zn.f === f && hit(b, zn))) { keep.push(it); continue; }
    const room = roomOf(f, (b.x0 + b.x1) / 2, (b.z0 + b.z1) / 2), ok = c => (!room || (c.x0 >= room[2] && c.x1 <= room[4] && c.z0 >= room[3] && c.z1 <= room[5])) && !zones.some(zn => zn.f === f && hit(c, zn)) && !map.furniture.some(o => o !== it && o[0] === f && hit(c, { x0: o[1], z0: o[2], x1: o[3], z1: o[4] }));
    let best = null;
    for (const zn of zones) { if (zn.f !== f || !hit(b, zn)) continue;
      for (const ax of zn.hz ? ['x'] : ['z']) for (const d of [zn[ax + '1'] - b[ax + '0'] + 0.02, zn[ax + '0'] - b[ax + '1'] - 0.02]) {   // slide past either side of the door
        const c = Object.assign({}, b); c[ax + '0'] += d; c[ax + '1'] += d; if (ok(c) && (!best || Math.abs(d) < best.d)) best = { c, d: Math.abs(d) }; } }
    if (best) { const n = it.slice(); n[1] = best.c.x0; n[2] = best.c.z0; n[3] = best.c.x1; n[4] = best.c.z1; keep.push(n); continue; }
    const zn = zones.find(z => z.f === f && hit(b, z)), ax = zn.hz ? 'x' : 'z', lo = zn[ax + '0'] - 0.02 - b[ax + '0'], hi = b[ax + '1'] - zn[ax + '1'] - 0.02;   // cut back
    if (Math.max(lo, hi) >= 0.5) { const n = it.slice(), i0 = ax === 'x' ? 1 : 2, i1 = ax === 'x' ? 3 : 4; if (lo >= hi) n[i1] = zn[ax + '0'] - 0.02; else n[i0] = zn[ax + '1'] + 0.02;
      if (!zones.some(z => z.f === f && hit({ x0: n[1], z0: n[2], x1: n[3], z1: n[4] }, z))) { keep.push(n); continue; } }
  }
  map.furniture.length = 0; map.furniture.push(...keep);
  // and nobody starts inside furniture: a suspect's or hostage's spot that is in (or within 0.3 m of) a piece moves to the nearest
  // clear point of the same room
  const inF = (f, x, z) => map.furniture.some(q => q[0] === f && q[6] !== 'dancer' && x > q[1] - 0.3 && x < q[3] + 0.3 && z > q[2] - 0.3 && z < q[4] + 0.3);
  for (const list of [map.spots && map.spots.s, map.spots && map.spots.c, map.civMust]) for (const p of list || []) {
    if (!Array.isArray(p) || !inF(p[0], p[1], p[2])) continue; const room = roomOf(p[0], p[1], p[2]);
    let done = false; for (let r = 0.25; r <= 4 && !done; r += 0.25) for (let k = 0; k < 16 && !done; k++) { const a = k * Math.PI / 8, x = p[1] + Math.cos(a) * r, z = p[2] + Math.sin(a) * r;
      if (room && !(x > room[2] + 0.35 && x < room[4] - 0.35 && z > room[3] + 0.35 && z < room[5] - 0.35)) continue; if (!inF(p[0], x, z)) { p[1] = Math.round(x * 100) / 100; p[2] = Math.round(z * 100) / 100; done = true; } }
  }
}
export function buildLevel(id = 'mansion') {
  if (!MAPS[id]) id = 'mansion';
  if (cache.has(id)) return cache.get(id);
  const map = MAPS[id], H = map.H, DOOR_H = map.DOOR_H, YARD = map.YARD, NX = Math.round((YARD.x1 - YARD.x0) / U), NZ = Math.round((YARD.z1 - YARD.z0) / U), LAYERS = map.layers;
  const level = { id, map, H, YARD, NX, NZ, layers: LAYERS, boxes: [], doors: [], walk: null, cy: null };
  clearDoors(map);

  // ---- walls from room plans: every unit edge of every room is a wall unless an opening or glass takes it ----
  const edges = new Set(), k = (f, i, j, o) => f + '|' + i + '|' + j + '|' + o, rooms = map.rooms || [];
  for (const [f, , x0, z0, x1, z1] of rooms) {
    const i0 = Math.round(x0 / U), i1 = Math.round(x1 / U), j0 = Math.round(z0 / U), j1 = Math.round(z1 / U);
    for (let i = i0; i < i1; i++) { edges.add(k(f, i, j0, 'h')); edges.add(k(f, i, j1, 'h')); }
    for (let j = j0; j < j1; j++) { edges.add(k(f, i0, j, 'v')); edges.add(k(f, i1, j, 'v')); }
  }
  const roomAt = map.indoor || ((f, x, z) => rooms.some(r => r[0] === f && x > r[2] && x < r[4] && z > r[3] && z < r[5]));
  // which side of a wall line is outdoors: 'z'/'x' = the negative side, 'Z'/'X' = the positive side, '' = indoors both sides
  const outSide = (f, o, line, u) => { const a = o === 'h' ? roomAt(f, u, line + 0.05) : roomAt(f, line + 0.05, u), b = o === 'h' ? roomAt(f, u, line - 0.05) : roomAt(f, line - 0.05, u); return a && !b ? (o === 'h' ? 'z' : 'x') : b && !a ? (o === 'h' ? 'Z' : 'X') : ''; };
  const boxes = level.boxes, doors = level.doors, openEnds = new Set(), gedges = new Set();
  for (const [f, x0, z0, x1, z1] of map.glass || []) {
    openEnds.add(f + '|' + x0 + '|' + z0); openEnds.add(f + '|' + x1 + '|' + z1);
    if (z0 === z1) for (let i = Math.round(x0 / U); i < Math.round(x1 / U); i++) { if (edges.delete(k(f, i, Math.round(z0 / U), 'h'))) gedges.add(k(f, i, Math.round(z0 / U), 'h')); }
    else for (let j = Math.round(z0 / U); j < Math.round(z1 / U); j++) { if (edges.delete(k(f, Math.round(x0 / U), j, 'v'))) gedges.add(k(f, Math.round(x0 / U), j, 'v')); }
  }
  const addDoor = (d) => { d.id = doors.length; doors.push(d); return d; };
  for (const [f, x0, z0, x1, z1, kind, tag] of allOpenings(map)) {
    // the cut takes every grid unit the opening touches (rounding could leave 0.2 m of wall standing inside a doorway); the slivers
    // beside the opening are filled back below
    const lo = v => Math.floor(Math.min(v[0], v[1]) / U + 1e-6), hi = v => Math.ceil(Math.max(v[0], v[1]) / U - 1e-6);
    if (z0 === z1) for (let i = lo([x0, x1]); i < hi([x0, x1]); i++) edges.delete(k(f, i, Math.round(z0 / U), 'h'));
    else for (let j = lo([z0, z1]); j < hi([z0, z1]); j++) edges.delete(k(f, Math.round(x0 / U), j, 'v'));
    const hz = z0 === z1, out = outSide(f, hz ? 'h' : 'v', hz ? z0 : x0, hz ? (x0 + x1) / 2 : (z0 + z1) / 2);
    openEnds.add(f + '|' + x0 + '|' + z0); openEnds.add(f + '|' + x1 + '|' + z1);
    // The wall is cut on the 0.5 m grid, the opening is not always on it (a door at 27.6-28.8 cuts the wall 27.5-29): the slivers
    // between the cut and the opening are filled (a jamb to the door's head, or full height beside a gap) and the lintel spans the
    // whole cut, so there is no slit beside a door or above it
    const a0 = hz ? x0 : z0, a1 = hz ? x1 : z1, S = Math.floor(a0 / U + 1e-6) * U, E = Math.ceil(a1 / U - 1e-6) * U, line = hz ? z0 : x0;
    // an overhead garage door ('door' tagged 'garage'): 2.5 m high, one leaf that tips up under the ceiling
    const roll = kind === 'door' && tag === 'garage', DH = roll ? 2.5 : DOOR_H;
    const jamb = (u0, u1, capA, capB) => { if (u1 - u0 < 0.01) return; const y1 = f * H + (kind === 'gap' ? H : DH);
      boxes.push(hz ? { f, kind: 'wall', ext: !!out, out, capA, capB, horiz: true, x0: u0, x1: u1, z0: line - T / 2, z1: line + T / 2, y0: f * H, y1 }
        : { f, kind: 'wall', ext: !!out, out, capA, capB, horiz: false, x0: line - T / 2, x1: line + T / 2, z0: u0, z1: u1, y0: f * H, y1 }); };
    jamb(S, a0, false, true); jamb(a1, E, true, false);
    const l0 = Math.min(S, a0), l1 = Math.max(E, a1);
    if (kind !== 'gap') boxes.push({ f, kind: 'lintel', out, x0: hz ? l0 : x0 - T / 2, x1: hz ? l1 : x0 + T / 2, z0: hz ? z0 - T / 2 : l0, z1: hz ? z0 + T / 2 : l1, y0: f * H + DH, y1: f * H + H });
    if (kind === 'door' || kind === 'panel') {
      const d = kind === 'panel' ? T / 2 : 0.04;
      addDoor({ f, x0, z0, x1, z1, horiz: hz, h: DH, roll, hidden: tag === 'hidden', sealed: tag === 'sealed' || kind === 'panel', panel: kind === 'panel', extPanel: kind === 'panel' && tag === 'ext', cx: (x0 + x1) / 2, cz: (z0 + z1) / 2, y: f * H, exterior: kind !== 'panel' && !!tag,
        box: { kind: 'door', x0: hz ? x0 : x0 - d, x1: hz ? x1 : x0 + d, z0: hz ? z0 - d : z0, z1: hz ? z0 + d : z1, y0: f * H, y1: f * H + DH } });
    }
  }
  const merge = (set, kind, th) => {
    const runs = new Map();
    for (const e of set) { const [f, i, j, o] = e.split('|'); const key = f + '|' + o + '|' + (o === 'h' ? j : i); (runs.get(key) || runs.set(key, []).get(key)).push(+(o === 'h' ? i : j)); }
    for (const [key, arr] of runs) {
      const [f, o, c] = key.split('|'); const fl = +f, line = +c * U; arr.sort((a, b) => a - b);
      let a = arr[0], p = arr[0];
      const flush = () => {
        let s = a * U, e = (p + 1) * U, capA = true, capB = true;
        // An end that runs into a crossing wall is buried in it (no end face, so nothing is coplanar). At a doorway, a free end or a glass line it gets a visible end face.
        const crossing = (set, n) => o === 'h' ? set.has(k(fl, n, +c, 'v')) || set.has(k(fl, n, +c - 1, 'v')) : set.has(k(fl, +c, n, 'h')) || set.has(k(fl, +c - 1, n, 'h'));
        if (kind === 'wall') {
          if (crossing(edges, a)) { s -= T / 2; capA = false; } else if (crossing(gedges, a)) s -= 0.04;
          if (crossing(edges, p + 1)) { e += T / 2; capB = false; } else if (crossing(gedges, p + 1)) e += 0.04;
        }
        const out = outSide(fl, o, line, (a + 0.5) * U), ext = !!out;
        boxes.push(o === 'h' ? { f: fl, kind, ext, out, capA, capB, horiz: true, x0: s, x1: e, z0: line - th / 2, z1: line + th / 2, y0: fl * H, y1: fl * H + H }
          : { f: fl, kind, ext, out, capA, capB, horiz: false, x0: line - th / 2, x1: line + th / 2, z0: s, z1: e, y0: fl * H, y1: fl * H + H });
      };
      for (let n = 1; n < arr.length; n++) { if (arr[n] !== p + 1) { flush(); a = arr[n]; } p = arr[n]; }
      flush();
    }
  };
  merge(edges, 'wall', T); merge(gedges, 'glass', 0.06);
  // quest-store: furniture never blocks a doorway. Each door, arch and gap keeps a clear zone 0.85 m deep on both sides (for a wide
  // gap, a 1.1 m passage at its middle). A piece reaching into one is cut back to the largest part outside it (a bench running past
  // a door becomes two benches); a piece left too small is dropped. Rugs and other flat pieces stay. Applies to custom maps too.
  const CLEAR = [];
  for (const [f, x0, z0, x1, z1, kind] of allOpenings(map)) { if (kind !== 'door' && kind !== 'arch' && kind !== 'gap' && kind !== 'panel') continue;
    const hz = z0 === z1, a = hz ? x0 : z0, b = hz ? x1 : z1, w = b - a, m = (a + b) / 2, half = w > 1.6 ? 0.55 : w / 2 + 0.05, c = hz ? z0 : x0;
    CLEAR.push(hz ? { f, x0: m - half, x1: m + half, z0: c - 0.85, z1: c + 0.85 } : { f, x0: c - 0.85, x1: c + 0.85, z0: m - half, z1: m + half }); }
  const hits = (p, z) => p.f === z.f && p.x0 < z.x1 && p.x1 > z.x0 && p.z0 < z.z1 && p.z1 > z.z0;
  const keepable = p => Math.min(p.x1 - p.x0, p.z1 - p.z0) >= 0.3 && (p.x1 - p.x0) * (p.z1 - p.z0) >= 0.2;
  for (const [f, x0, z0, x1, z1, h, kind, face] of map.furniture || []) {
    let parts = [{ f, x0, z0, x1, z1 }];
    if (h >= 0.15) for (const z of CLEAR) { const next = [];
      for (const p of parts) { if (!hits(p, z)) { next.push(p); continue; }
        const cand = [{ ...p, x1: z.x0 }, { ...p, x0: z.x1 }, { ...p, z1: z.z0 }, { ...p, z0: z.z1 }].filter(keepable).sort((A, B) => (B.x1 - B.x0) * (B.z1 - B.z0) - (A.x1 - A.x0) * (A.z1 - A.z0));
        if (cand[0]) { next.push(cand[0]); const o = cand.find(q => q !== cand[0] && (q.x1 <= cand[0].x0 || q.x0 >= cand[0].x1 || q.z1 <= cand[0].z0 || q.z0 >= cand[0].z1) && Math.max(q.x1 - q.x0, q.z1 - q.z0) >= 0.6); if (o) next.push(o); } }
      parts = next; }
    if (kind === 'tank') {   // a round tank on four legs: an octagon of boxes round its body (a square's corners would stop shots that miss it), legs under it
      const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, r = Math.min(x1 - x0, z1 - z0) / 2 * 0.94, y0 = f * H + 0.7, a = r * 0.41, c = r * 0.75, put = (hx, hz, ya, yb) => boxes.push({ f, kind: 'furn', sub: kind, face, x0: cx - hx, x1: cx + hx, z0: cz - hz, z1: cz + hz, y0: ya, y1: yb });
      put(r, a, y0, f * H + h); put(a, r, y0, f * H + h); put(c, c, y0, f * H + h);
      for (const [dx, dz] of [[-0.72, -0.72], [0.72, -0.72], [-0.72, 0.72], [0.72, 0.72]]) boxes.push({ f, kind: 'furn', sub: 'leg', x0: cx + dx - 0.06, x1: cx + dx + 0.06, z0: cz + dz - 0.06, z1: cz + dz + 0.06, y0: f * H, y1: y0 });
      continue;
    }
    for (const p of parts) boxes.push({ f, kind: 'furn', sub: kind, face, x0: p.x0, x1: p.x1, z0: p.z0, z1: p.z1, y0: f * H, y1: f * H + h });
  }
  const veg = map.veg;
  if (veg) {
    for (const [x, z] of veg.trees) { const y = map.terrainY(z, x); boxes.push({ f: y < -H / 2 ? -1 : 0, kind: 'trunk', x0: x - 0.17, x1: x + 0.17, z0: z - 0.17, z1: z + 0.17, y0: y - 0.3, y1: y + 3.2 }); }
    for (const [f, x, z] of veg.pots) boxes.push({ f, kind: 'furn', sub: 'pot', x0: x - 0.22, x1: x + 0.22, z0: z - 0.22, z1: z + 0.22, y0: f * H, y1: f * H + 0.5 });
  }
  // map-specific solids (containers, hull, cranes, slabs) and extra doors (container doors)
  if (map.extra) map.extra({ boxes, addDoor, H });

  // ---- spatial index: boxes bucketed on a coarse xz grid ----
  const G = level.grid = { cs: GRID, x0: YARD.x0 - GRID, z0: YARD.z0 - GRID, nx: Math.ceil((YARD.x1 - YARD.x0) / GRID) + 2, nz: Math.ceil((YARD.z1 - YARD.z0) / GRID) + 2, cells: null, mark: new Uint32Array(boxes.length), stamp: 0 };
  G.cells = Array.from({ length: G.nx * G.nz }, () => []);
  const cl = (v, n) => Math.max(0, Math.min(n - 1, v));
  boxes.forEach((b, bi) => {
    const i0 = cl(Math.floor((b.x0 - G.x0) / GRID), G.nx), i1 = cl(Math.floor((b.x1 - G.x0) / GRID), G.nx), j0 = cl(Math.floor((b.z0 - G.z0) / GRID), G.nz), j1 = cl(Math.floor((b.z1 - G.z0) / GRID), G.nz);
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) G.cells[j * G.nx + i].push(bi);
  });

  // ---- surfaces and heights ----
  const surf = map.surfaces;
  level.surfaces = surf;
  level.cellY = (li, x, z) => { for (const s of surf(x, z)) if (s[1] === li) return s[0]; return NaN; };
  // the walking height under (x, z) for something whose feet are at prevY: the highest surface it can step onto. When every surface
  // there is out of reach overhead (walking under a staircase) it stays where it is rather than popping up on top, as long as the
  // ground is not above it; nowhere to stand (open water): stay level too.
  level.groundY = (x, z, prevY) => { const ss = surf(x, z); let best = -Infinity, low = Infinity; for (const [h] of ss) { if (h <= prevY + 0.6 && h > best) best = h; if (h < low) low = h; }
    if (best > -Infinity) return best; if (low === Infinity) return prevY;
    const ty = map.terrainY ? map.terrainY(x, z) : 0; return ty <= prevY + 0.6 || (prevY > 0.3 && map.solidFloor && map.solidFloor(x, prevY - 0.05, z)) ? prevY : low; };   // under it with solid ground (or a floor) beneath: stay; below the ground itself (dug in): up to the surface
  level.layerOf = (x, z, y) => { let best = 0, bd = Infinity; for (const [h, li] of surf(x, z)) { const d = Math.abs(h - y); if (d < bd) { bd = d; best = li; } } return best; };
  level.onStairs = map.onStairs || (() => false);
  level.inside = map.inside; level.objective = map.objective; level.floorAt = map.floorAt; level.roofY = map.roofY;
  level.terrainY = map.terrainY;
  // what rain lands on (roof, stack top, ground): sampled once on a 1 m grid because the client asks thousands of times a frame
  let roof = null; const RX = Math.ceil(YARD.x1 - YARD.x0), RZ = Math.ceil(YARD.z1 - YARD.z0);
  level.roofAt = (x, z) => { const i = Math.floor(x - YARD.x0), j = Math.floor(z - YARD.z0); if (i < 0 || j < 0 || i >= RX || j >= RZ) return map.roofY(x, z);
    if (!roof) { roof = new Float32Array(RX * RZ); for (let b = 0; b < RZ; b++) for (let a = 0; a < RX; a++) roof[b * RX + a] = map.roofY(YARD.x0 + a + 0.5, YARD.z0 + b + 0.5); } return roof[j * RX + i]; };

  // ---- navigation grid: one walkability layer per storey ----
  const N = NX * NZ, walk = new Uint8Array(LAYERS * N), cy = new Float32Array(LAYERS * N).fill(NaN);
  for (let j = 0; j < NZ; j++) for (let i = 0; i < NX; i++) {
    const x = YARD.x0 + (i + 0.5) * U, z = YARD.z0 + (j + 0.5) * U;
    for (const [y, li] of surf(x, z)) { const id = li * N + j * NX + i; cy[id] = y; walk[id] = !circleHits(level, null, x, z, map.navR || 0.235, y) ? 1 : 0; }
  }
  level.cy = cy; level.walk = walk;
  // the Breacher's panels: solid wall where either side is not floor to stand on; the grid cells in each one, which a path may
  // only cross once it is broken (findPath's doorOpen)
  level.pcell = new Map();
  for (const d of doors) { if (!d.panel) continue;
    const cell = (x, z) => { const i = Math.floor((x - YARD.x0) / U), j = Math.floor((z - YARD.z0) / U); if (i < 0 || j < 0 || i >= NX || j >= NZ) return -1; for (let l = 0; l < LAYERS; l++) { const id = l * N + j * NX + i; if (walk[id] && Math.abs(cy[id] - d.y) < 0.4) return id; } return -1; };
    const nx = d.horiz ? 0 : 0.8, nz = d.horiz ? 0.8 : 0; if (cell(d.cx + nx, d.cz + nz) < 0 || cell(d.cx - nx, d.cz - nz) < 0) d.solid = true;
    const b = d.box; for (let x = b.x0 - 0.3; x <= b.x1 + 0.3; x += U / 2) for (let z = b.z0 - 0.3; z <= b.z1 + 0.3; z += U / 2) { const id = cell(x, z); if (id >= 0 && x > b.x0 - 0.3 && x < b.x1 + 0.3 && z > b.z0 - 0.3 && z < b.z1 + 0.3) level.pcell.set(id, d.id); }
  }
  // Where an open door's leaf stands, for bullets and sight (not for walking): swung 1.65 rad about its hinge at (x0, z0), as the
  // renderer draws it (gfx.js: base 0 for a door across x, -90 degrees across z, times its swing). Its box is the leaf's footprint,
  // 6 cm thick, as tall as the door. Panels, windows, lifts and double container doors keep none.
  for (const d of doors) {
    // (an open garage door is overhead: nothing in the way)
    if (d.panel || d.win || d.lift !== undefined || d.pad !== undefined || d.roll) continue;
    const len = d.horiz ? d.x1 - d.x0 : d.z1 - d.z0, th = (d.horiz ? 0 : -Math.PI / 2) + (d.swing || 1) * 1.65, ex = d.x0 + len * Math.cos(th), ez = d.z0 - len * Math.sin(th);
    d.leafOpen = { x0: Math.min(d.x0, ex) - 0.03, x1: Math.max(d.x0, ex) + 0.03, z0: Math.min(d.z0, ez) - 0.03, z1: Math.max(d.z0, ez) + 0.03, y0: d.box.y0, y1: d.box.y0 + (d.h || DOOR_H), kind: 'door' };
  }
  level.pf = { g: new Float32Array(LAYERS * N), from: new Int32Array(LAYERS * N), seen: new Uint32Array(LAYERS * N), closed: new Uint32Array(LAYERS * N), gen: 0 };
  // The security laptop (the Technician hacks it to open every camera): on a desk, console or counter inside the building, the
  // nearest one 8 m or more from the start (in, not at the door), with floor to stand on beside it. map.laptop: { f, x, y, z, yaw,
  // sx, sz } (its spot on the top, which way its screen faces, where you stand to use it); none on the training map.
  if (!map.training && map.laptop === undefined) {
    const PREF = { cctv: 0, console: 0, desk: 0, counter: 6, table: 9 }, [sx0, sz0] = map.spawn[0];
    const standAt = (f, x, z) => { const i = Math.floor((x - YARD.x0) / U), j = Math.floor((z - YARD.z0) / U); if (i < 0 || j < 0 || i >= NX || j >= NZ) return false; for (let l = 0; l < LAYERS; l++) { const id = l * N + j * NX + i; if (walk[id] && Math.abs(cy[id] - f * H) < 0.4) return true; } return false; };
    let best = null, bs = 1e9;
    for (const [f, x0, z0, x1, z1, h, kind] of map.furniture || []) {
      if (PREF[kind] === undefined || h < 0.6 || h > 1.2 || x1 - x0 < 0.5 || z1 - z0 < 0.5) continue;
      const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, d = Math.hypot(cx - sx0, cz - sz0) + Math.abs(f * H - (map.spawnY || 0)) * 2; if (d < 6) continue;
      // stand on the long side's middle, 0.5 m out, whichever side has floor
      const sides = (x1 - x0 >= z1 - z0) ? [[cx, z0 - 0.5, 0], [cx, z1 + 0.5, Math.PI]] : [[x0 - 0.5, cz, -Math.PI / 2], [x1 + 0.5, cz, Math.PI / 2]];
      const sd = sides.find(([x, z]) => standAt(f, x, z)); if (!sd) continue;
      const sc = d + PREF[kind]; if (sc < bs) { bs = sc; best = { f, x: cx, y: f * H + h, z: cz, yaw: sd[2], sx: sd[0], sz: sd[1] }; }
    }
    map.laptop = best;
  }
  cache.set(id, level);
  return level;
}

const blocksAt = (b, feetY) => b.y0 < feetY + 1.2 && b.y1 > feetY + 0.25;
// visit each box whose bucket overlaps the xz rectangle once
function eachNear(level, x0, z0, x1, z1, fn) {
  const G = level.grid, stamp = ++G.stamp, cs = G.cs;
  const i0 = Math.max(0, Math.floor((x0 - G.x0) / cs)), i1 = Math.min(G.nx - 1, Math.floor((x1 - G.x0) / cs)), j0 = Math.max(0, Math.floor((z0 - G.z0) / cs)), j1 = Math.min(G.nz - 1, Math.floor((z1 - G.z0) / cs));
  for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) for (const bi of G.cells[j * G.nx + i]) { if (G.mark[bi] === stamp) continue; G.mark[bi] = stamp; if (fn(level.boxes[bi]) === true) return true; }
  return false;
}
// A ledge to climb onto near (x, z): the top of a solid thing between knee and shoulder height above feetY, within reach r, with room
// to stand on it. Returns { b, x, z, y } (where you would stand) or null. Doors, glass, railings and screens are not climbable.
const NOCLIMB = { door: 1, glass: 1, fence: 1, screen: 1, heli: 1, lintel: 1 };
export function ledgeNear(level, doorOpen, x, z, feetY, r, lo = 0.45, hi = 1.6) {
  let best = null, bd = Infinity;
  eachNear(level, x - r, z - r, x + r, z + r, b => {
    if (NOCLIMB[b.kind] || b.y1 < feetY + lo || b.y1 > feetY + hi || b.y0 > feetY + 0.6) return;
    const dx = x - Math.max(b.x0, Math.min(x, b.x1)), dz = z - Math.max(b.z0, Math.min(z, b.z1)), d = Math.hypot(dx, dz); if (d > r || d >= bd) return;
    const mx = Math.min(0.2, (b.x1 - b.x0) / 2), mz = Math.min(0.2, (b.z1 - b.z0) / 2), sx = Math.max(b.x0 + mx, Math.min(x, b.x1 - mx)), sz = Math.max(b.z0 + mz, Math.min(z, b.z1 - mz));
    if (circleHits(level, doorOpen, sx, sz, 0.15, b.y1) || rayStatic(level, doorOpen, sx, b.y1 + 0.1, sz, 0, 1, 0, 1.3) < 1.3) return;   // something on top of it, or no headroom
    best = { b, x: sx, z: sz, y: b.y1 }; bd = d;
  });
  return best;
}
// doorOpen: array of booleans (closed doors block) or null to ignore doors
export function circleHits(level, doorOpen, x, z, r, feetY) {
  const hit = b => { if (!blocksAt(b, feetY) || x <= b.x0 - r || x >= b.x1 + r || z <= b.z0 - r || z >= b.z1 + r) return false; const dx = x - Math.max(b.x0, Math.min(x, b.x1)), dz = z - Math.max(b.z0, Math.min(z, b.z1)); return dx * dx + dz * dz < r * r; };
  if (eachNear(level, x - r, z - r, x + r, z + r, hit)) return true;
  if (doorOpen) for (const d of level.doors) if (!doorOpen[d.id]) { const b = d.box; if (blocksAt(b, feetY) && x > b.x0 - r && x < b.x1 + r && z > b.z0 - r && z < b.z1 + r) return true; }
  return false;
}
// Push a circle out of walls/furniture/closed doors. Returns [x, z].
export function resolveCircle(level, doorOpen, x, z, r, feetY) {
  const push = b => {
    if (!blocksAt(b, feetY) || x <= b.x0 - r || x >= b.x1 + r || z <= b.z0 - r || z >= b.z1 + r) return;
    const nx = Math.max(b.x0, Math.min(x, b.x1)), nz = Math.max(b.z0, Math.min(z, b.z1));
    let dx = x - nx, dz = z - nz; const d2 = dx * dx + dz * dz;
    if (d2 >= r * r) return;
    if (d2 > 1e-9) { const d = Math.sqrt(d2); x = nx + dx / d * r; z = nz + dz / d * r; }
    else { // centre inside the box: leave by the nearest face
      const l = x - b.x0, rr = b.x1 - x, t = z - b.z0, bt = b.z1 - z, m = Math.min(l, rr, t, bt);
      if (m === l) x = b.x0 - r; else if (m === rr) x = b.x1 + r; else if (m === t) z = b.z0 - r; else z = b.z1 + r;
    }
  };
  for (let pass = 0; pass < 2; pass++) {
    eachNear(level, x - r - 0.5, z - r - 0.5, x + r + 0.5, z + r + 0.5, push);
    if (doorOpen) for (const d of level.doors) if (!doorOpen[d.id]) push(d.box);
  }
  const Y = level.YARD;
  x = Math.max(Y.x0 + 0.4, Math.min(Y.x1 - 0.4, x)); z = Math.max(Y.z0 + 0.4, Math.min(Y.z1 - 0.4, z));
  return [x, z];
}

function rayBox(b, ox, oy, oz, dx, dy, dz, max) {
  let t0 = 0, t1 = max, a, c;
  if (Math.abs(dx) < 1e-9) { if (ox < b.x0 || ox > b.x1) return -1; } else { a = (b.x0 - ox) / dx; c = (b.x1 - ox) / dx; if (a > c) { const s = a; a = c; c = s; } if (a > t0) t0 = a; if (c < t1) t1 = c; if (t0 > t1) return -1; }
  if (Math.abs(dy) < 1e-9) { if (oy < b.y0 || oy > b.y1) return -1; } else { a = (b.y0 - oy) / dy; c = (b.y1 - oy) / dy; if (a > c) { const s = a; a = c; c = s; } if (a > t0) t0 = a; if (c < t1) t1 = c; if (t0 > t1) return -1; }
  if (Math.abs(dz) < 1e-9) { if (oz < b.z0 || oz > b.z1) return -1; } else { a = (b.z0 - oz) / dz; c = (b.z1 - oz) / dz; if (a > c) { const s = a; a = c; c = s; } if (a > t0) t0 = a; if (c < t1) t1 = c; if (t0 > t1) return -1; }
  return t0;
}
// Distance along a unit ray to the first solid surface (walls, furniture, closed doors, floors), or max.
// Walks the spatial index cell by cell along the ray (2D DDA) and stops once the next cell starts beyond the nearest hit.
// solidGlass: true = glass stops it (sight that glass blocks), 'bullet' = a bullet (passes glass, fences and screens: wood fences, shrubs), else sight
export { rayBox };
// hit (optional, for effects): filled with what the ray met: box (the solid it stopped on, or 'floor', 'door', null), glass
// (every glass box it went through before stopping: [t, box])
export function rayStatic(level, doorOpen, ox, oy, oz, dx, dy, dz, max, solidGlass = false, hit = null) {
  let best = max, bb = null; const gl = hit ? [] : null; const bullet = solidGlass === 'bullet'; const G = level.grid, stamp = ++G.stamp, cs = G.cs, boxes = level.boxes;
  let ci = Math.floor((ox - G.x0) / cs), cj = Math.floor((oz - G.z0) / cs);
  const sx = dx > 0 ? 1 : -1, sz = dz > 0 ? 1 : -1, ax = Math.abs(dx), az = Math.abs(dz);
  const tdx = ax > 1e-12 ? cs / ax : Infinity, tdz = az > 1e-12 ? cs / az : Infinity;
  let tmx = ax > 1e-12 ? (dx > 0 ? (G.x0 + (ci + 1) * cs - ox) : (ox - (G.x0 + ci * cs))) / ax : Infinity;
  let tmz = az > 1e-12 ? (dz > 0 ? (G.z0 + (cj + 1) * cs - oz) : (oz - (G.z0 + cj * cs))) / az : Infinity;
  for (let guard = 0, t = 0; guard < G.nx + G.nz + 4 && t <= best; guard++) {
    if (ci >= 0 && cj >= 0 && ci < G.nx && cj < G.nz) for (const bi of G.cells[cj * G.nx + ci]) {
      if (G.mark[bi] === stamp) continue; G.mark[bi] = stamp; const b = boxes[bi];
      if (b.kind === 'glass' && solidGlass !== true) { if (gl) { const h = rayBox(b, ox, oy, oz, dx, dy, dz, max); if (h >= 0) gl.push([h, b]); } continue; }
      if (b.kind === 'fence' || (b.kind === 'screen' && bullet)) continue; const h = rayBox(b, ox, oy, oz, dx, dy, dz, best); if (h >= 0 && h < best) { best = h; bb = b; }
    } else if ((ci < 0 && sx < 0) || (cj < 0 && sz < 0) || (ci >= G.nx && sx > 0) || (cj >= G.nz && sz > 0)) break;
    if (tmx < tmz) { t = tmx; tmx += tdx; ci += sx; } else { t = tmz; tmz += tdz; cj += sz; }
  }
  // a closed door stops the ray across its doorway; an open one (true, not 2: smashed off its hinges) stops it where its leaf stands
  if (doorOpen) for (const d of level.doors) { const b = !doorOpen[d.id] ? d.box : doorOpen[d.id] === true ? d.leafOpen : null; if (!b) continue; const h = rayBox(b, ox, oy, oz, dx, dy, dz, best); if (h >= 0 && h < best) { best = h; bb = 'door'; } }
  const f = level.map.floorRay(ox, oy, oz, dx, dy, dz, best); if (f < best) bb = 'floor';
  if (hit) { hit.box = f < max ? bb : null; hit.glass = gl.filter(g => g[0] < f).sort((a, b) => a[0] - b[0]); }
  return f;
}
// Is this point inside something solid (wall, glass, furniture, closed door, floor slab, ground)? Used for thrown objects.
export function solidAt(level, doorOpen, x, y, z) {
  if (eachNear(level, x, z, x, z, b => x > b.x0 && x < b.x1 && y > b.y0 && y < b.y1 && z > b.z0 && z < b.z1)) return true;
  if (doorOpen) for (const d of level.doors) if (!doorOpen[d.id]) { const b = d.box; if (x > b.x0 && x < b.x1 && y > b.y0 && y < b.y1 && z > b.z0 && z < b.z1) return true; }
  return level.map.solidFloor(x, y, z);
}
export function raySphere(ox, oy, oz, dx, dy, dz, cx, cy, cz, r) {
  const mx = ox - cx, my = oy - cy, mz = oz - cz, b = mx * dx + my * dy + mz * dz, c = mx * mx + my * my + mz * mz - r * r;
  if (c > 0 && b > 0) return -1; const disc = b * b - c; if (disc < 0) return -1;
  return Math.max(0, -b - Math.sqrt(disc));
}

function nearestWalk(level, x, z, l) {
  const { NX, NZ, YARD, layers } = level, N = NX * NZ, ci = Math.floor((x - YARD.x0) / U), cj = Math.floor((z - YARD.z0) / U); let best = -1, bd = 1e9;
  for (let dj = -3; dj <= 3; dj++) for (let di = -3; di <= 3; di++) {
    const i = ci + di, j = cj + dj; if (i < 0 || j < 0 || i >= NX || j >= NZ) continue;
    for (let ll = 0; ll < layers; ll++) { const id = ll * N + j * NX + i; if (!level.walk[id]) continue; const d = di * di + dj * dj + Math.abs(ll - l) * 100; if (d < bd) { bd = d; best = id; } }
  }
  return best;
}
// Can something walk the straight line a -> b ([x, z, floor])? Only on one floor and off the stairs.
function clearWalk(level, a, b, doorOpen = null) {
  if (a[2] !== b[2] || level.onStairs(a[0], a[1]) || level.onStairs(b[0], b[1])) return false;
  const li = level.map.layerFloor.indexOf(a[2]), dx = b[0] - a[0], dz = b[1] - a[1], n = Math.ceil(Math.hypot(dx, dz) / 0.15);
  let y0 = level.cellY(li, a[0], a[1]); const PC = level.pcell, NN = level.NX * level.NZ;
  // (a line may not cut through a wall panel the Breacher has not broken)
  const shut = (x, z) => { if (!PC || !PC.size) return false; const id = li * NN + Math.floor((z - level.YARD.z0) / U) * level.NX + Math.floor((x - level.YARD.x0) / U), pd = PC.get(id); return pd !== undefined && !(doorOpen && doorOpen[pd]); };
  for (let i = 1; i < n; i++) { const x = a[0] + dx * i / n, z = a[1] + dz * i / n, y = level.cellY(li, x, z); if (Number.isNaN(y) || Math.abs(y - y0) > 0.3 || level.onStairs(x, z) || circleHits(level, null, x, z, 0.25, y) || shut(x, z)) return false; y0 = y; }
  return true;
}
// Drop the grid's zig-zag: keep only the corners a walker actually has to turn at.
function smoothPath(level, p, doorOpen = null) {
  if (p.length < 3) return p; const out = [p[0]]; let i = 0;
  while (i < p.length - 1) { let j = Math.min(p.length - 1, i + 14); while (j > i + 1 && !clearWalk(level, p[i], p[j], doorOpen)) j--; out.push(p[j]); i = j; }
  return out;
}
// A* over the layered grid. Doors are treated as passable. Returns [[x, z, floor], ...] or null. Gives up after maxNodes expansions.
export function findPath(level, sx, sz, sy, tx, tz, ty, raw = false, maxNodes = 150000, doorOpen = null) {
  const { NX, NZ, YARD, layers } = level, N = NX * NZ, start = nearestWalk(level, sx, sz, level.layerOf(sx, sz, sy)), goal = nearestWalk(level, tx, tz, level.layerOf(tx, tz, ty));
  if (start < 0 || goal < 0) return null;
  const PC = level.pcell || new Map(), P = level.pf, gen = ++P.gen, g = P.g, from = P.from, seen = P.seen, closed = P.closed, W = level.walk, CY = level.cy, LF = level.map.layerFloor;
  const gc = goal % N, gi = gc % NX, gj = (gc - gi) / NX, gl = (goal - gc) / N;
  const hcost = id => { const c = id % N, i = c % NX, j = (c - i) / NX, dx = Math.abs(i - gi), dz = Math.abs(j - gj); return Math.max(dx, dz) + 0.414 * Math.min(dx, dz) + Math.abs((id - c) / N - gl) * 4; };
  const heap = [], hf = [];
  const pushH = (id, f) => { let n = heap.length; heap.push(id); hf.push(f); while (n > 0) { const p = (n - 1) >> 1; if (hf[p] <= hf[n]) break; [heap[p], heap[n]] = [heap[n], heap[p]]; [hf[p], hf[n]] = [hf[n], hf[p]]; n = p; } };
  const popH = () => { const top = heap[0], lid = heap.pop(), lf = hf.pop(); if (heap.length) { heap[0] = lid; hf[0] = lf; let n = 0; for (;;) { let m = n; const a = 2 * n + 1, b = a + 1; if (a < heap.length && hf[a] < hf[m]) m = a; if (b < heap.length && hf[b] < hf[m]) m = b; if (m === n) break; [heap[m], heap[n]] = [heap[n], heap[m]]; [hf[m], hf[n]] = [hf[n], hf[m]]; n = m; } } return top; };
  g[start] = 0; seen[start] = gen; from[start] = -1; pushH(start, hcost(start)); let found = start === goal, count = 0;
  while (heap.length && !found) {
    const cur = popH(); if (closed[cur] === gen) continue; closed[cur] = gen;
    if (cur === goal) { found = true; break; }
    if (++count > maxNodes) break;
    const c = cur % N, l = (cur - c) / N, i = c % NX, j = (c - i) / NX, y = CY[cur];
    for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
      if (!di && !dj) continue; const i2 = i + di, j2 = j + dj; if (i2 < 0 || j2 < 0 || i2 >= NX || j2 >= NZ) continue;
      const c2 = j2 * NX + i2, diag = di && dj; let nid = -1;
      if (diag) { if (W[l * N + c2] && Math.abs(CY[l * N + c2] - y) < 0.3 && W[l * N + j * NX + i2] && W[l * N + j2 * NX + i]) nid = l * N + c2; }
      else for (const l2 of [l, l + 1, l - 1]) { if (l2 < 0 || l2 >= layers) continue; const id = l2 * N + c2; if (W[id] && Math.abs(CY[id] - y) < 0.6) { nid = id; break; } }   // steps and slopes join layers where heights meet
      if (nid < 0 || closed[nid] === gen) continue;
      if (PC.size) { const pd = PC.get(nid); if (pd !== undefined && !(doorOpen && doorOpen[pd])) continue; }
      const ng = g[cur] + (diag ? 1.414 : 1);
      if (seen[nid] !== gen || ng < g[nid]) { g[nid] = ng; seen[nid] = gen; from[nid] = cur; pushH(nid, ng + hcost(nid)); }
    }
  }
  if (!found) return null;
  const out = []; for (let id = goal; id >= 0; id = from[id]) { const c = id % N, i = c % NX, j = (c - i) / NX; out.push([YARD.x0 + (i + 0.5) * U, YARD.z0 + (j + 0.5) * U, LF[(id - c) / N]]); if (id === start) break; }
  out.reverse(); return raw ? out : smoothPath(level, out, doorOpen);
}

// ---- compatibility: the mansion's constants and height rules under their old names (tests and older call sites) ----
export { H, DOOR_H, FOOT, YARD, STAIR, BREAKER, CAR, SPAWN, ROOMS, FURNITURE, SUSPECT_SPOTS, CIV_SPOTS, BOMB_SPOTS, VEG, EXIT, terrainY, floorAt, inStair, inFoot } from './maps/mansion.js';
const M0 = () => buildLevel('mansion');
export const groundY = (x, z, y) => M0().groundY(x, z, y);
export const layerOf = (x, z, y) => M0().layerOf(x, z, y);
export const NX = Math.round((mansion.YARD.x1 - mansion.YARD.x0) / U), NZ = Math.round((mansion.YARD.z1 - mansion.YARD.z0) / U);

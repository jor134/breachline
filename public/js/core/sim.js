// BREACHLINE mission simulation: suspects, civilians, bombs, rules of engagement, scoring. Pure logic.
import { carsAt, onTrack } from './maps/circuit.js';
import { buildLevel, rayStatic, rayBox, raySphere, findPath, solidAt, circleHits, U, MAPS, MISSION_IDS } from './level.js';
import { BotMixin } from './bots.js';
export { MAP_IDS, MISSION_IDS } from './level.js';

export function rng32(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const DMG = { rifle: { head: 200, torso: 60, legs: 30 }, pistol: { head: 200, torso: 40, legs: 20 } };
// q240: difficulty. SWAT health (x100), crossfire (off on Beginner), revives (none on Expert), and a +5 on Expert
export const DIFFS = ['beginner', 'casual', 'expert'], DIFF_HP = { beginner: 1.5, casual: 1, expert: 0.75 };
export const MISSION_TIME = 720;   // the mansion's; each map sets its own (map.time)
const r2 = v => Math.round(v * 100) / 100;
export const PARTS = ['head', 'torso', 'armL', 'armR', 'legL', 'legR'];   // wound bits 1,2,4,8,16,32
export const WEATHER = ['clear', 'rain', 'fog', 'storm'];
const SIGHT = { clear: 1, rain: 0.8, fog: 0.4, storm: 0.7 }, HEAR = { clear: 1, rain: 0.7, fog: 1, storm: 0.5 };   // weather hides you and covers noise
// SWAT roles (picked in the lobby; AI officers take the ones nobody picked): the Breacher (the ram, the door cam since q295), the
// Technician (security cameras, the drone, instant defuse), Assault (extra mags, body armour, the less-lethal shotgun) and the Medic (heals
// officers who have used their own med kit, carries the riot shield)
export const ROLES = ['breacher', 'tech', 'assault', 'medic'];
// 83.4 -> '1:23.4'
export const fmtT = t => Math.floor(t / 60) + ':' + (t % 60).toFixed(1).padStart(4, '0');
const KNEEL = { k: 1, y: 1, u: 1, w: 1, h: 1 }, DONE = { d: 1, u: 1, i: 1, j: 1 }, SECURED = { d: 1, u: 1, j: 1 };
const angDiff = (a, b) => { let d = a - b; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI; return d; };

// the longest the squad waits at a mission's start for someone still loading the map (seconds)
const LOAD_WAIT = 45;
export class Sim {
  static TEAM_MAX = 4;   // players a side
  constructor(mapId = 'mansion') { this.setMap(mapId); this.players = new Map(); this.pfLeft = 3; this.events = []; this.night = false; this.wxPick = 'random'; this.todPick = 'random'; this.khPick = false; this.diffPick = 'casual'; this.diff = 'casual'; this.raceT = 0; this.weather = 'clear'; this.reset(1); }
  // Put a bomb at the edge of whatever it sits on, on the side an officer can stand at, wires toward him, so it is in arm's reach.
  edgeSpot(x, z, top, floorY) {
    const L = this.level, b = L.boxes.find(o => o.kind === 'furn' && x > o.x0 && x < o.x1 && z > o.z0 && z < o.z1 && Math.abs(o.y1 - top) < 0.25);
    if (!b) return [x, z, 0];
    let best = null;
    for (const [nx, nz] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) {
      const ex = nx < 0 ? b.x0 : nx > 0 ? b.x1 : Math.max(b.x0 + 0.2, Math.min(b.x1 - 0.2, x)), ez = nz < 0 ? b.z0 : nz > 0 ? b.z1 : Math.max(b.z0 + 0.2, Math.min(b.z1 - 0.2, z));
      if (circleHits(L, null, ex + nx * 0.45, ez + nz * 0.45, 0.25, floorY)) continue;   // nowhere to stand on this side
      const cost = Math.hypot(ex - x, ez - z); if (!best || cost < best[0]) best = [cost, ex - nx * 0.13, ez - nz * 0.13, Math.atan2(nx, nz)];
    }
    return best ? best.slice(1) : [x, z, 0];
  }
  // PvP human shield: a terrorist player grabs a hostage within reach with a free hand. The hostage is held just in front
  // and a little to the left, hands up and slightly stooped, so it covers most of the body; the head and right side stay
  // exposed. Pistol only while holding. Let go by releasing the grip; also when shot by SWAT, flashed, or downed.
  hold(id, nid) {
    const p = this.players.get(id), n = this.npcs.find(q => q.id === nid);
    if (!p || !n || !this.pvp || p.team !== 'tango' || p.down || p.hold || this.phase !== 'active' || n.kind !== 'c' || n.held || n.st === 'u' || n.st === 'd') return;
    if (Math.hypot(n.x - p.hx, n.z - p.hz) > 1.9 || Math.abs(n.y - p.y) > 0.8) return;   // generous: the client's view of the head lags a pose message behind
    p.hold = nid; n.held = id; n.st = 'x'; this.ev({ e: 'grab', p: id, n: nid }); this.ev({ e: 'say', n: nid, k: 'plead' }); this.carry(p);
  }
  release(id) { const p = this.players.get(id); if (p && p.hold) this.drop(p, 'let go'); }
  drop(p, why) { const n = this.npcs.find(q => q.id === p.hold); p.hold = 0; if (n) { n.held = 0; if (n.st === 'x') n.st = 'w'; this.ev({ e: 'drop', p: p.id, n: n.id, why }); } }
  carry(p) {
    const n = this.npcs.find(q => q.id === p.hold); if (!n || n.st === 'd' || p.down) return this.drop(p, p.down ? 'down' : 'gone');
    const [qx, qy, qz, qw] = p.h ? p.h.slice(3, 7) : [0, 0, 0, 1]; let fx = -2 * (qx * qz + qw * qy), fz = -(1 - 2 * (qx * qx + qy * qy)); const L = Math.hypot(fx, fz) || 1; fx /= L; fz /= L;
    n.x = p.hx + fx * 0.48 + fz * 0.14; n.z = p.hz + fz * 0.48 - fx * 0.14; n.y = p.y; n.yaw = Math.atan2(fx, fz);
  }
  setTeam(id, team) { const p = this.players.get(id); if (!p || (this.phase === 'active' && !this.M.training) || (team !== 'swat' && team !== 'tango') || p.team === team) return;
    if (this.humans(team) >= Sim.TEAM_MAX) { this.ev({ e: 'teamfull', p: id, team }); return; }   // up to four a side
    p.team = team; this.ev({ e: 'team', p: id, team }); }
  humans(team) { let n = 0; for (const p of this.players.values()) if (!p.bot && (p.team === 'tango') === (team === 'tango')) n++; return n; }
  // Up to four SWAT and four terrorists. Someone joining a room whose SWAT side is full comes in as a terrorist, but only before the
  // mission starts (terrorist players begin inside, at the suspects' posts).
  canJoin() { if (this.humans('swat') < Sim.TEAM_MAX) return true; return (this.M.training || this.phase !== 'active') && this.humans('tango') < Sim.TEAM_MAX; }   // (the lobby is the training room)
  choose(m) { if (this.M.training && MISSION_IDS.includes(m.m)) this.nextMap = m.m; if (m.wx === 'random' || WEATHER.includes(m.wx)) this.wxPick = m.wx; if (m.tod === 'random' || m.tod === 'day' || m.tod === 'dusk' || m.tod === 'night') this.todPick = m.tod; if (typeof m.kh === 'boolean') this.khPick = m.kh; if (DIFFS.includes(m.df)) this.diffPick = m.df; }
  setMap(id) { this.level = buildLevel(MAPS[id] ? id : 'mansion'); this.M = this.level.map; this.mapId = this.level.id; this.targets = null; }
  reset(seed) {
    this.seed = seed >>> 0; this.rnd = rng32(this.seed); const rnd = this.rnd;
    { const r = rng32(this.seed ^ 0x9e3779b9)(); this.weather = WEATHER.includes(this.wxPick) ? this.wxPick : r < 0.35 ? 'clear' : r < 0.6 ? 'rain' : r < 0.8 ? 'fog' : 'storm'; }
    // (q278: the villa has three: day, sunset, night)
    { const T = this.M.tods; this.tod = !T ? 'dusk' : T.includes(this.todPick) ? this.todPick : T[Math.min(T.length - 1, Math.floor(rng32(this.seed ^ 0x51ed)() * T.length))]; }
    const M = this.M, H = M.H, C = M.counts, HV = M.hvts || (M.hvt ? [M.hvt] : []), NG = HV.reduce((a, h) => a + 1 + (h.guards || []).length, 0), NS = Math.max(0, C.s - NG);   // high-value targets with their guards
    this.phase = 'lobby'; this.timer = M.time; this.t = 0; this.report = null;
    this.log = { unauth: 0, execution: 0, civHit: 0, civKilled: 0, civExecuted: 0, ff: 0, downs: 0, wrongWire: 0 }; this.extractT = 0; this.left = null;
    const pick = (arr, n) => { const a = arr.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a.slice(0, n); };
    this.npcs = [];
    const SM = M.susMust || [], spots = SM.concat(pick(M.spots.s, NS + 4 - SM.length));
    // on a big map a suspect only walks a beat near his post (map.patrolMax)
    const mk = ([f, x, z], i, patrol) => this.npcs.push({
      id: i + 1, kind: 's', v: Math.floor(rnd() * 4), x, z, y: this.yAt(f, x, z), yaw: rnd() * 6.28, hp: 100, st: 'g', post: [x, z, this.yAt(f, x, z)],
      patrol: patrol && rnd() < 0.35 ? (sp => sp && Math.hypot(sp[1] - x, sp[2] - z) + Math.abs(sp[0] - f) * 8 <= (M.patrolMax || Infinity) ? sp : null)(spots[NS + (i % 4)]) : null, pt: 0, pwait: 3 + rnd() * 6, resolve: 0.3 + rnd() * 0.65, sweep: (rnd() - 0.5) * 0.8,
      fakeChance: rnd() < 0.18, fake: false, shouts: 0, spd: 0, strafe: false, path: null, pi: 0, react: 0, cool: 0, burst: 3, lost: 0, tA: 0, tS: 0, hold: false, tgt: 0, lk: null, armed: true, flagged: false });
    spots.slice(0, NS).forEach((s, i) => mk(s, i, true));
    // the security laptop is guarded: the suspect nearest to it (not one of the map's set posts) stands where you would use it
    this.camsOn = false;
    { const LT = M.laptop, must = SM.length; if (LT) { let g = null, gd = 1e9; this.npcs.forEach((n, i) => { if (i < must) return; const d = Math.hypot(n.x - LT.x, n.z - LT.z) + Math.abs(n.y - LT.f * H) * 3; if (d < gd) { gd = d; g = n; } });
      if (g) { g.x = LT.sx; g.z = LT.sz; g.y = this.yAt(LT.f, LT.sx, LT.sz); g.post = [g.x, g.z, g.y]; g.patrol = null; g.lapGuard = true; g.yaw = Math.atan2(LT.sx - LT.x, LT.sz - LT.z); } } }
    // the high-value target and his two bodyguards: fixed posts, hard to talk down
    { let k0 = NS; HV.forEach((hv, hi) => { const ng = (hv.guards || []).length; mk(hv.at, k0, false); (hv.guards || []).forEach((g, k) => mk(g, k0 + 1 + k, false)); const [b, ...gs] = this.npcs.slice(-(1 + ng)); b.hvt = true; b.hvi = hi; b.v = 4; b.resolve = 0.96; b.fakeChance = false; for (const g of gs) { g.guard = true; g.resolve = 0.85 + rnd() * 0.12; } k0 += 1 + ng; }); }
    const pads = M.pads ? pick(M.pads.map((p, i) => i), M.pads.length) : [], padCivs = (C.padCivs || 0);
    (M.civMust || []).concat(pick(M.spots.c, C.c - padCivs - (M.civMust || []).length)).concat(pads.slice(C.b, C.b + padCivs).map(i => [M.pads[i].f, ...M.pads[i].hostage])).forEach(([f, x, z], i) => this.npcs.push({ id: 101 + i, kind: 'c', v: Math.floor(rnd() * 4), x, z, y: this.yAt(f, x, z), yaw: rnd() * 6.28, hp: 100, st: 'w', stubborn: rnd() < 0.25, flagged: false }));
    // Most suspects will turn on a hostage once a firefight has gone on for a few rounds. Drawn from their own stream so the rest of the layout per seed is unchanged.
    { const rr = rng32(this.seed ^ 0x51ed27); for (const n of this.npcs) if (n.kind === 's') { n.ruthless = rr() < 0.75; n.fired = 0; n.execAfter = 3 + Math.floor(rr() * 5); n.exec = null; } }
    // about half the suspects defend the room they are in: they take cover there when they hear trouble and wait for you to come through the door
    { const rd = rng32(this.seed ^ 0x2d0f3a); for (const n of this.npcs) if (n.kind === 's') { n.defend = n.hvt || n.guard || n.lapGuard || rd() < 0.55; n.patrol = null; } }
    // patrols: most suspects walk a beat instead of standing at one spot, round two or three points (their post and the nearest free
    // suspect spots): a defender keeps to his own room's neighbourhood (8 m), the rest range further (map.patrolMax, else 22 m). The
    // HVT and his guards hold their posts. Drawn from their own stream so the rest of the layout per seed is unchanged.
    { const rp = rng32(this.seed ^ 0x7a7e11), taken = new Set(this.npcs.filter(n => n.post).map(n => n.post[0] + ',' + n.post[1])), free = M.spots.s.filter(([f, x, z]) => !taken.has(x + ',' + z));
      for (const n of this.npcs) { if (n.kind !== 's' || n.hvt || n.guard || n.lapGuard || rp() > 0.8) continue; const f = Math.round(n.post[2] / M.H), sp0 = M.spawn, reach = n.defend ? 8 : Math.min(M.patrolMax || 22, 22);
        const near = free.map(sp => [Math.hypot(sp[1] - n.post[0], sp[2] - n.post[1]) + Math.abs(sp[0] - f) * 8, sp]).filter(([d, sp]) => d > 2.5 && d <= reach && M.spawn.every(([sx, sz]) => Math.hypot(sp[1] - sx, sp[2] - sz) >= Math.min(25, Math.hypot(n.post[0] - sx, n.post[1] - sz))))   // (no beat brings him nearer where the squad starts).sort((a, b) => a[0] - b[0]).slice(0, 4);
        for (let i = near.length - 1; i > 0; i--) { const j = Math.floor(rp() * (i + 1)); [near[i], near[j]] = [near[j], near[i]]; }
        const pts = near.slice(0, 1 + (rp() < 0.5 ? 1 : 0)).map(([, [f2, x, z]]) => [x, z, this.yAt(f2, x, z)]);
        if (!pts.length) { const a = rp() * 6.28, L = this.level; for (let k = 0; k < 8 && !pts.length; k++) { const x = n.post[0] + Math.cos(a + k) * 4, z = n.post[1] + Math.sin(a + k) * 4; if (!circleHits(L, null, x, z, 0.3, n.post[2]) && sp0.every(([sx, sz]) => Math.hypot(x - sx, z - sz) >= Math.min(25, Math.hypot(n.post[0] - sx, n.post[1] - sz)))) pts.push([x, z, n.post[2]]); } }   // nowhere listed nearby: a few steps to and fro
        if (pts.length) { n.patrol = [n.post, ...pts]; n.pt = 0; n.pwait = 2 + rp() * 7; } } }
    this.doorOpen = this.level.doors.map(d => !d.exterior && !d.panel && rnd() < 0.3); this.broken = this.level.doors.map(() => false);
    this.gren = []; this.smokes = [];
    this.doorLocked = this.level.doors.map((d, i) => d.pad !== undefined || d.sealed ? true : d.hidden ? false : d.exterior ? rnd() < 0.6 : !this.doorOpen[i] && rnd() < 0.3);   // containers are all padlocked
    // tripwires: a few closed inside doors are rigged; 1 or 2 = which side the wire is on
    this.doorTrap = this.level.doors.map(() => 0); pick(this.level.doors.filter((d, i) => !d.exterior && !d.panel && !this.doorOpen[i] && d.lift === undefined).map(d => d.id), 3).forEach(i => { this.doorTrap[i] = rnd() < 0.5 ? 1 : 2; });
    // breach windows start whole and unlocked; the service lift waits at the top with its doors open there
    this.level.doors.forEach((d, i) => { if (d.win) { this.doorOpen[i] = false; this.doorLocked[i] = false; } if (d.lift !== undefined) { this.doorLocked[i] = false; this.doorTrap[i] = 0; } });
    this.lift = M.lift ? { at: M.lift.stops.length - 1, ride: 0, to: 0, armed: true } : null; this.liftDoors();
    const bombAt = M.pads ? pads.slice(0, C.b).map(i => [M.pads[i].f, ...M.pads[i].bomb, 0.85]) : M.bombMust ? [M.bombMust, ...pick(M.spots.b, C.b - 1)] : pick(M.spots.b, C.b);
    this.bombs = bombAt.map(([f, x, z, h]) => {
      const wires = pick([0, 1, 2, 3], 4), order = pick([0, 1, 2, 3], 2);
      const fy = this.yAt(f, x, z), [bx, bz, yaw] = this.edgeSpot(x, z, fy + h, fy);
      return { x: bx, z: bz, y: fy + h, yaw, wires, order, n: 0, cut: [false, false, false, false], defused: false };
    });
    // a timed bomb (M.fuse, the bank's vault): the first one (bombMust) runs its own clock, started the moment the squad goes in
    if (M.fuse && this.bombs[0]) { this.bombs[0].fuse = M.fuse; this.bombs[0].lit = false; }
    if (M.training) this.setupTraining();
    // KILL HOUSE: humans only (no AI officers), everyone on the SWAT side, no bombs, suspects never give up; the clock stops on the
    // last suspect down and each hostage shot adds KH_PENALTY seconds. Online rooms post the time to the map's leaderboard.
    this.kh = !!this.khPick && !M.training;
    if (this.kh) { this.bombs = []; for (const p of this.players.values()) if (p.team === 'tango') p.team = 'swat'; }
    this.runT = 0; for (const p of this.players.values()) { p.entered = false; p.bag = Sim.MEDIC_BAG; p.dr = null; p.drLost = false; p.drHp = Sim.DRONE_HP; p.has = false; p.hp = 100; p.down = false; p.y = 0; p.lastShot = -9; p.lastShout = -9; p.w = 0; p.med = false; p.fl = 2; p.sm = 1; p.spawn = null; p.hold = 0; p.locks = 2; p.traps = 2; }
    // PvP: as soon as one player has picked the terrorist side. Terrorist players start inside, at suspect posts far from the squad's way in.
    const tangos = [...this.players.values()].filter(p => p.team === 'tango'); this.pvp = !M.training && tangos.length > 0;
    if (this.pvp) {
      const [sx, sz] = M.spawn[0], used = new Set(this.npcs.map(n => n.kind === 's' ? n.post[0] + ',' + n.post[1] : ''));
      const posts = M.spots.s.filter(([, x, z]) => !used.has(x + ',' + z)).map(([f, x, z]) => [Math.hypot(x - sx, z - sz), f, x, z]).sort((a, b) => b[0] - a[0]);
      const step = Math.max(1, Math.min(3, Math.floor(posts.length / tangos.length)));   // spread out, but never two on one post (four terrorists now)
      tangos.forEach((p, i) => { const [, f, x, z] = posts[(i * step) % Math.max(1, posts.length)] || [0, 0, ...M.spawn[0]]; p.spawn = [x, this.yAt(f, x, z), z]; p.hx = x; p.hz = z; p.y = p.spawn[1]; p.hy = p.y + 1.65; });
    }
    // the SWAT players take the squad's start spots in turn (slots run to 8 now, so slot % 4 could put two on one spot)
    [...this.players.values()].filter(p => !p.bot && p.team !== 'tango').sort((a, c) => a.slot - c.slot).forEach((p, i) => { const [x, z] = M.spawn[i % M.spawn.length], y = M.spawnY ?? this.yAt(0, x, z); p.spawn = [x, y, z]; p.hx = x; p.hz = z; p.y = y; p.hy = y + 1.65; });
    this.spawnBots();
  }
  start(seed, night = false, wx = this.wxPick, map = this.mapId, tod) { this.night = !!night; if (tod === 'random' || tod === 'day' || tod === 'dusk' || tod === 'night') this.todPick = tod; if (map !== this.mapId && MAPS[map]) this.setMap(map);   // every mission starts with the power on; night falls when someone throws the breaker
    this.wxPick = wx === 'random' || WEATHER.includes(wx) ? wx : this.wxPick; this.diff = this.diffPick; this.reset(seed); this.phase = 'active'; this.ev({ e: 'start' });
    // nothing moves and the clock does not run until every player says the map has loaded ('loaded'), or LOAD_WAIT seconds
    // (tests set Sim.LOAD_WAIT = 0)
    this.wait = this.M.training ? 0 : this.constructor.LOAD_WAIT ?? LOAD_WAIT; for (const p of this.players.values()) p.ready = !!p.bot; }
  loaded(id) { const p = this.players.get(id); if (p) p.ready = true; }
  ev(o) { this.events.push(o); }
  addPlayer(id, name) {
    if (this.phase === 'active' && !this.M.training && [...this.players.values()].some(q => q.bot)) this.dropBot();   // a friend takes a bot's place
    const used = new Set([...this.players.values()].map(p => p.slot)); let slot = 0; while (used.has(slot)) slot++;
    const [x, z] = this.M.spawn[slot % 4];
    const p = { id, name: String(name || 'Officer').slice(0, 14), slot, hp: 100, down: false, hx: x, hy: 1.65, hz: z, y: 0, h: [x, 1.65, z, 0, 0, 0, 1], l: null, r: null, g: [0, 0], lastShot: -9, lastShout: -9, lastKick: -9, lastBrk: -9, has: false, w: 0, med: false, fl: 2, sm: 1, team: this.humans('swat') >= Sim.TEAM_MAX ? 'tango' : 'swat' };
    if (this.M.training) p.tr = { hits: 0, shots: 0, ns: 0 };
    // no role until the player picks one (roles are behind the tester switch for now)
    p.role = null;
    this.players.set(id, p); return p;
  }
  removePlayer(id) { this.players.delete(id); }
  init() {
    return { seed: this.seed, map: this.mapId, night: this.night, cams: !!this.camsOn, weather: this.weather, tod: this.tod, rt: this.raceT, pvp: !!this.pvp, ph: this.phase, sp: Object.fromEntries([...this.players.values()].filter(p => p.spawn).map(p => [p.id, p.spawn])), npcs: this.npcs.map(n => [n.id, n.kind, n.v, n.hvt ? 1 : 0]), bombs: this.bombs.map(b => [b.x, b.y, b.z, b.wires, b.order, b.yaw]), time: this.M.time };
  }
  pose(id, m) {
    const p = this.players.get(id); if (!p || !Array.isArray(m.h) || m.h.length < 7 || !m.h.every(Number.isFinite)) return;
    // the Technician's drone, flown on his headset: one a mission, gone once it is shot down
    p.dr = p.role === 'tech' && !p.drLost && !p.down && Array.isArray(m.dr) && m.dr.length === 4 && m.dr.every(Number.isFinite) && Math.hypot(m.dr[0] - m.h[0], m.dr[2] - m.h[2]) < 120 ? m.dr : null;
    p.sh = p.role === 'medic' && !!m.sh && !p.down;
    // (q305) the role gear in a hand, passed on for the others to draw: [hand 0/1, piece 0-3, x y z against the hand, turn]
    const pp = m.pp; p.pp = !p.down && Array.isArray(pp) && pp.length === 9 && pp.every(Number.isFinite) && (pp[0] === 0 || pp[0] === 1) && pp[1] >= 0 && pp[1] <= 3 && (pp[1] | 0) === pp[1] && Math.hypot(pp[2], pp[3], pp[4]) < 1.5 ? pp : null;
    p.h = m.h; p.l = m.l || null; p.r = m.r || null; p.g = m.g || [0, 0]; p.hx = m.h[0]; p.hy = m.h[1]; p.hz = m.h[2]; p.has = true; p.light = !!m.f; p.ts = Number.isFinite(m.ts) ? m.ts : undefined;   // the sender's own clock (ms): others play the pose back on it
    const gy = this.level.groundY(p.hx, p.hz, p.hy - 1.0); p.y = p.hy - gy > 2.6 ? p.hy - 1.6 : gy;   // hanging on a rope (or in the air): feet under the head, not on the ground far below
  }
  near(p, x, y, z, d) { return Math.hypot(p.hx - x, p.hz - z) < d && Math.abs(p.y - y) < 1.8; }
  clear(ax, ay, az, bx, by, bz, solidGlass = false) { const dx = bx - ax, dy = by - ay, dz = bz - az, d = Math.hypot(dx, dy, dz); if (d < 0.05) return true; return rayStatic(this.level, this.doorOpen, ax, ay, az, dx / d, dy / d, dz / d, d, solidGlass) >= d - 0.02; }
  yAt(f, x, z) { return this.M.yAt ? this.M.yAt(f, x, z) : f * this.M.H; }   // standing height of a spot: custom maps put outdoor spots on the ground
  eyeY(n) { return n.y + (KNEEL[n.st] || n.crouch ? 1.0 : 1.58); }

  // ---- player actions ----
  shot(id, m) {
    const p = this.players.get(id); if (!p || p.down || this.phase !== 'active' || !Array.isArray(m.o) || !Array.isArray(m.d)) return;
    if (m.w === 'shotgun') return this.shotgun(p, m);
    const w = m.w === 'pistol' ? 'pistol' : 'rifle';
    // the Medic's riot shield takes the off hand: pistol only behind it
    if (p.sh && w === 'rifle') return;
    if (this.t - p.lastShot < 0.06) return; p.lastShot = this.t;
    let [ox, oy, oz] = m.o, [dx, dy, dz] = m.d; const dl = Math.hypot(dx, dy, dz); if (!(dl > 0) || !this.near(p, ox, p.y, oz, 1.6)) return; dx /= dl; dy /= dl; dz /= dl;
    let best = rayStatic(this.level, this.doorOpen, ox, oy, oz, dx, dy, dz, 80, 'bullet');
    for (const d of this.level.doors) if (d.win && !this.doorOpen[d.id]) { const t = rayBox(d.box, ox, oy, oz, dx, dy, dz, best + 0.05); if (t >= 0 && t <= best + 0.04) { this.shatter(d.id, p); break; } }   // a breach window bursts
    let kind = 'w', tn = null, part = null, tp = null;
    let tg = null; if (this.targets) { if (p.tr) p.tr.shots++; for (const t of this.targets) { if (!t.up) continue; const h = this.rayTarget(t, ox, oy, oz, dx, dy, dz, best); if (h >= 0 && h < best) { best = h; kind = 't'; tg = t; } } }
    if (p.hold && w === 'rifle') return;   // one hand on the hostage: pistol only
    for (const n of this.npcs) { if (n.st === 'd' || n.held === id) continue; for (const [sx, sy, sz, sr, pt] of this.spheres(n)) { const t = raySphere(ox, oy, oz, dx, dy, dz, sx, sy, sz, sr); if (t >= 0 && t < best) { best = t; kind = 'n'; tn = n; part = pt; } } }
    let pp = 'torso'; for (const q of this.players.values()) { if (q === p || q.down || !q.has) continue; for (const [oy2, sr, pt] of [[0, 0.14, 'head'], [-0.32, 0.21, 'torso'], [-0.62, 0.2, 'legL'], [-1.08, 0.17, 'legL']]) { const t = raySphere(ox, oy, oz, dx, dy, dz, q.hx, q.hy + oy2, q.hz, sr); if (t >= 0 && t < best) { best = t; kind = 'p'; tp = q; tn = null; pp = pt; } } }
    this.ev({ e: 'ps', p: id, w, o: [r2(ox), r2(oy), r2(oz)], h: [r2(ox + dx * best), r2(oy + dy * best), r2(oz + dz * best)], k: kind });
    if (kind === 't') { const ns = !tg.hostile; if (p.tr) { if (ns) p.tr.ns++; else p.tr.hits++; } if (ns && tg.kind === 'house') this.house.ns++; tg.hit = true; if (tg.kind !== 'move') { tg.up = 0; tg.tt = tg.kind === 'static' ? 1.2 : 1 + this.rnd() * 2; } this.ev({ e: 'th', t: tg.i, ns, p: id }); return; }
    const tango = p.team === 'tango';
    if (!this.M.training && !tango) this.noise(ox, oz, 45, p); else if (tango) this.botHear(ox, oz);
    if (kind === 'n') { if (tango && tn.kind === 's') return; if (tango) { tn.hp -= DMG[w][part]; if (tn.hp <= 0) { tn.st = 'd'; this.log.civExecuted = (this.log.civExecuted || 0) + 1; } this.ev({ e: 'hit', n: tn.id, dead: tn.hp <= 0 }); return; } this.hitNpc(tn, DMG[w][part], p, part); }
    else if (kind === 'p' && !this.M.training) { if (tp.team !== p.team) { if (tp.hold) this.drop(tp, 'shot'); } if (tp.team !== p.team) this.hurt(tp, DMG[w][pp === 'legL' ? 'legs' : pp] * 0.75, pp === 'legL' ? (this.rnd() < 0.5 ? 'legL' : 'legR') : pp); else if (this.diff !== 'beginner') { this.log.ff++; this.hurt(tp, DMG[w].torso * 0.6); } }   // q240: no crossfire on Beginner
  }
  // The Assault's less-lethal shotgun: PELLETS pellets in a cone, 20 m. A suspect hit is stunned and may give up on the spot (never
  // in KILL HOUSE, where nobody surrenders); hostages and officers are only stunned and bruised. Two shells, then a reload (client).
  shotgun(p, m) {
    if (p.role !== 'assault' || this.t - (p.lastSg || -9) < 0.45) return; p.lastSg = this.t;
    let [ox, oy, oz] = m.o, [dx, dy, dz] = m.d; const dl = Math.hypot(dx, dy, dz); if (!(dl > 0) || !this.near(p, ox, p.y, oz, 1.8)) return; dx /= dl; dy /= dl; dz /= dl;
    const ux = -dz, uz = dx, ul = Math.hypot(ux, uz) || 1, hit = new Set();
    for (let k = 0; k < Sim.PELLETS; k++) {
      const a = this.rnd() * 6.283, r = Math.sqrt(this.rnd()) * 0.07, vx = ux / ul * Math.cos(a) * r, vy = Math.sin(a) * r, vz = uz / ul * Math.cos(a) * r;
      let ex = dx + vx, ey = dy + vy, ez = dz + vz; const el = Math.hypot(ex, ey, ez); ex /= el; ey /= el; ez /= el;
      let best = Math.min(20, rayStatic(this.level, this.doorOpen, ox, oy, oz, ex, ey, ez, 20, 'bullet')), tn = null;
      for (const n of this.npcs) { if (n.st === 'd' || n.held === p.id) continue; for (const [sx, sy, sz, sr] of this.spheres(n)) { const t = raySphere(ox, oy, oz, ex, ey, ez, sx, sy, sz, sr); if (t >= 0 && t < best) { best = t; tn = n; } } }
      if (tn) hit.add(tn);
    }
    this.ev({ e: 'ps', p: p.id, w: 'shotgun', o: [r2(ox), r2(oy), r2(oz)], h: [r2(ox + dx * 6), r2(oy + dy * 6), r2(oz + dz * 6)], k: 'w' });
    if (this.phase === 'active' && !this.M.training) this.noise(ox, oz, 35, p);
    for (const n of hit) {
      n.stun = Math.max(n.stun || 0, Sim.SG_STUN); n.exec = null; if (n.shield) this.unshield(n, 'shot');
      if (n.kind === 's' && !this.kh && (n.st === 'a' || n.st === 'g' || n.st === 'c') && this.rnd() < Sim.SG_SURRENDER) this.surrender(n);
      this.ev({ e: 'hit', n: n.id, dead: false, ll: 1 });
    }
  }
  // The rifle butt (q216): a real swing of the gun in VR that lands its stock, muzzle or the pistol's grip on someone in reach (the
  // client finds the contact; the server checks the reach and the timing). A suspect still dazed by a flashbang, the shotgun or an
  // earlier blow gives up; one who isn't is knocked off balance for a moment (his aim gone), so a second blow puts him down to his
  // knees. In KILL HOUSE nobody gives up: a blow only staggers. A surrendered or cuffed suspect struck is unauthorised force; a
  // hostage struck costs points.
  butt(id, nid) {
    const p = this.players.get(id), n = this.npcs.find(q => q.id === nid); if (!p || p.down || !n || this.phase !== 'active' || this.M.training || p.team === 'tango' || n.held) return;
    if (this.t - (p.lastButt || -9) < 0.6 || n.st === 'd' || !this.near(p, n.x, n.y, n.z, 2.0)) return; p.lastButt = this.t;
    this.ev({ e: 'butt', n: n.id, p: id }); this.noise(n.x, n.z, 6, p);
    if (n.kind === 'c') { this.log.civStruck = (this.log.civStruck || 0) + 1; this.ev({ e: 'hit', n: n.id, dead: false, ll: 1 }); return; }
    if (n.st === 's' || n.st === 'k' || n.st === 'u' || n.st === 'i' || n.st === 'j') { if (n.st === 's' || n.st === 'k' || n.st === 'u') { this.log.unauth++; this.verdict(n, p, 'struck'); } this.ev({ e: 'hit', n: n.id, dead: false, ll: 1 }); return; }
    const dazed = n.stun > 0; if (n.shield) this.unshield(n, 'shot');
    n.exec = null; this.ev({ e: 'hit', n: n.id, dead: false, ll: 1 });
    if (dazed && !this.kh) this.surrender(n); else n.stun = Math.max(n.stun || 0, Sim.BUTT_STUN);
  }
  spheres(n) { if (n.st === 'i' || n.st === 'j') return [[n.x, n.y + 0.2, n.z, 0.28, 'torso']]; const k = KNEEL[n.st] || n.crouch ? 0.62 : n.st === 'x' ? 0.93 : 1; return [[n.x, n.y + 1.62 * k, n.z, 0.13, 'head'], [n.x, n.y + 1.32 * k, n.z, 0.2, 'torso'], [n.x, n.y + 1.02 * k, n.z, 0.2, 'torso'], [n.x, n.y + 0.55 * k, n.z, 0.18, 'legs']]; }
  // q320: the shooter is told at once why a hit costs points, from the same check that takes them (once per suspect). Not in KILL
  // HOUSE, where shooting on sight is the rule.
  verdict(n, p, k) { if (!this.kh && p && !p.bot) this.ev({ e: 'unjust', n: n.id, p: p.id, k }); }
  hitNpc(n, dmg, p, part) {
    if (n.drill) return this.drillHit(n, p, part);
    n.hp -= dmg; const dead = n.hp <= 0;
    if (n.kind === 'c') { if (!n.flagged) { n.flagged = true; this.log.civHit++; } if (dead) { n.st = 'd'; this.log.civKilled++; } this.ev({ e: 'hit', n: n.id, dead }); return; }
    const justified = n.st === 'c', wasDown = n.st === 'i' || n.st === 'j';
    if (n.shield) { n.exec = null; this.unshield(n, 'shot'); }   // hit anywhere, he lets her go
    if (!justified && !n.flagged) { n.flagged = true; const gave = n.st === 's' || n.st === 'k' || n.st === 'u'; if (gave || wasDown) this.log.execution++; else this.log.unauth++; this.verdict(n, p, wasDown ? 'down' : gave ? 'gaveup' : 'early'); }
    if (wasDown) { n.st = 'd'; n.just = false; }
    else if (dead) { n.cov = null; n.crouch = false; n.stun = 0; n.st = this.kh || part === 'head' || this.rnd() < 0.25 ? 'd' : 'i'; n.just = justified; n.armed = false; n.path = null; }   // most body hits incapacitate: the suspect can still be arrested
    else if (n.st === 'g' || n.st === 'a') this.engage(n, p, 0.3);
    else if (n.st === 'c' && n.hp < 60 && this.rnd() < 0.35) this.surrender(n);
    if (n.exec && n.st === 'c' && this.rnd() < 0.5) n.exec = null;   // a wounded suspect may lose his nerve
    this.ev({ e: 'hit', n: n.id, dead });
  }
  // Assault's body armour takes ARMOUR of the hit on the torso
  // q240: SWAT health by difficulty (Beginner 150%, Casual 100%, Expert 75%): the same hits take less or more of the 100
  hurt(p, dmg, part = 'torso') { if (p.down || !(dmg > 0)) return; if (p.team === 'swat' && !this.M.training) dmg /= DIFF_HP[this.diff] || 1; if (p.role === 'assault' && part === 'torso') dmg *= 1 - Sim.ARMOUR; if (!Number.isFinite(p.hp)) p.hp = 100; p.hp -= dmg; p.w |= 1 << PARTS.indexOf(part); this.ev({ e: 'hurt', p: p.id, part }); if (p.hp <= 0) { p.hp = 0; p.down = true; this.log.downs++; this.ev({ e: 'down', p: p.id }); } }
  // quest-store: heard through floors too, but each storey between muffles it (about 10 m of distance per storey). Measured on the
  // ground plan alone, the casino's breach windows woke every suspect on the casino floor 60 m below, and all of them pathfinding
  // up to the suites in the same tick froze the game for a moment just as you came through the glass.
  noise(x, z, radius, src, y = src && Number.isFinite(src.y) ? src.y : null) {
    radius *= HEAR[this.weather];
    for (const n of this.npcs) if (n.kind === 's' && n.st === 'g' && Math.hypot(n.x - x, n.z - z) + (y === null ? 0 : Math.max(0, Math.abs(n.y - y) - 1.5) * 3) < radius) {
      n.st = 'a'; n.tA = 0; n.lk = [src.hx, src.hz, src.y]; n.hold = this.rnd() < 0.45; n.path = null;
      if (n.defend) { n.hold = true; n.ambush = true; }
    }
  }
  shout(id) {
    const p = this.players.get(id); if (!p || p.down || this.phase !== 'active' || this.t - p.lastShout < 1.0) return; p.lastShout = this.t;
    this.ev({ e: 'shout', p: id }); if (p.team === 'tango') return;
    if (this.M.training) return this.drillShout(p);
    for (const n of this.npcs) {
      if (Math.hypot(n.x - p.hx, n.z - p.hz) > 12 || !this.clear(p.hx, p.hy, p.hz, n.x, this.eyeY(n), n.z)) continue;
      if (n.kind === 'c') { if (n.st === 'w') { if (n.stubborn) { n.stubborn = false; this.ev({ e: 'say', n: n.id, k: 'plead' }); } else { n.st = 'y'; this.ev({ e: 'say', n: n.id, k: 'comply' }); } } continue; }
      if (n.st !== 'g' && n.st !== 'a' && n.st !== 'c') continue;
      n.shouts++;
      let pr = (n.hvt ? 0.45 : 1) * ((1 - n.resolve) * (n.st === 'g' ? 1.3 : n.st === 'c' ? 0.6 : 1) * (n.hp < 60 ? 1.6 : 1) + 0.1 * (n.shouts - 1)) * (n.stun > 0 ? 2.5 : 1);   // a stunned suspect gives up far more readily
      if (n.shield) { const close = Math.hypot(n.x - p.hx, n.z - p.hz) < 4; pr *= 0.5 * (n.hp < 60 ? 2 : 1) * (close ? 1.8 : 1); }   // with a hostage he has leverage: harder to talk down, unless hurt or cornered
      if (this.kh) { if (n.st !== 'c') this.engage(n, p, 0.5 + this.rnd() * 0.4); }
      else if (this.rnd() < pr) this.surrender(n);
      else if (!(n.stun > 0)) { this.ev({ e: 'say', n: n.id, k: 'defy' }); if (n.st !== 'c') this.engage(n, p, 0.5 + this.rnd() * 0.4); }
    }
  }
  surrender(n) { if (this.kh) return; if (n.shield) this.unshield(n, 'surrender'); n.grab = null; n.exec = null; n.cov = null; n.crouch = false; n.stun = 0; n.st = 's'; n.tS = 0; n.path = null; n.armed = false; n.fake = n.fakeChance; n.fakeChance = false; n.fakeAt = 3.5 + this.rnd() * 4; this.ev({ e: 'say', n: n.id, k: 'surrender' }); }
  engage(n, p, react) { if (n.kind === 's' && n.st !== 'c' && !n.spotSaid) { n.spotSaid = true; this.ev({ e: 'say', n: n.id, k: 'spot' }); }   // quest-store: a suspect calls out when he first goes for you
    if ((n.hvt || n.guard) && !n.rally) { n.rally = true; for (const q of this.npcs) if ((q.hvt || q.guard) && q !== n && (q.st === 'g' || q.st === 'a')) this.engage(q, p, react + 0.3); n.rally = false; }   // the boss and his guards fight together
    n.wantCover = !n.cov && this.rnd() < Sim.RUN_FOR_COVER; /* most stand their ground and fight; a quarter run for cover */ n.crouch = false; n.st = 'c'; n.react = react; n.cool = 0; n.burst = 2 + Math.floor(this.rnd() * 3); n.tgt = p.id; n.lost = 0; n.path = null; n.lk = [p.hx, p.hz, p.y]; }
  cuff(id, nid) {
    const p = this.players.get(id), n = this.npcs.find(q => q.id === nid); if (!p || p.down || !n || this.phase !== 'active' || p.team === 'tango' || n.held) return;
    if ((n.st === 's' || n.st === 'k' || n.st === 'y' || n.st === 'i') && this.near(p, n.x, n.y, n.z, 1.9)) { n.st = n.st === 'i' ? 'j' : 'u'; n.fake = false; this.ev({ e: 'cuff', n: n.id, p: id }); if (n.drill) { n.dT = 0; if (n.st === 'u') this.ev({ e: 'drill', n: n.id, p: id, k: 'arrest' }); } }
  }
  // q276: a player who joins (or rejoins after the headset dropped its connection) during a mission has no role yet, and his pick was
  // refused because the mission was running: his headset still showed the Assault's shotgun, but its shots did nothing. A first pick
  // is taken at any time; changing an existing role still waits for the lobby.
  setRole(id, r) { const p = this.players.get(id); if (p && (r === null || ROLES.includes(r)) && (this.phase !== 'active' || this.M.training || (p.role == null && r !== null))) p.role = r; }
  // the Medic's bag: patches up another officer, even one who has used his own med kit (MEDIC_BAG a mission)
  medheal(id, tid) {
    const p = this.players.get(id), q = this.players.get(tid); if (!p || !q || p === q || p.role !== 'medic' || p.down || q.down || p.team !== q.team || this.phase !== 'active') return;
    if ((p.bag ?? Sim.MEDIC_BAG) <= 0 || q.hp >= 100 && !q.w || !this.near(p, q.hx, q.y, q.hz, 2)) return;
    p.bag = (p.bag ?? Sim.MEDIC_BAG) - 1; q.hp = Math.min(100, q.hp + 60); q.w = 0; this.ev({ e: 'heal', p: tid, by: id });
  }
  // the Technician: a bomb defused on the spot, no wires
  hack(id, bi) {
    const p = this.players.get(id), b = this.bombs[bi]; if (!p || p.down || p.role !== 'tech' || p.team === 'tango' || !b || b.defused || b.failed || this.phase !== 'active' || !this.near(p, b.x, b.y - 0.8, b.z, 2)) return;
    b.defused = true; b.n = b.order.length; this.ev({ e: 'hack', b: bi, p: id });
  }
  heal(id) { const p = this.players.get(id); if (!p || p.down || p.med || this.phase !== 'active') return; p.med = true; p.hp = Math.min(100, p.hp + 60); p.w = 0; this.ev({ e: 'heal', p: id }); }   // one med kit per officer per mission
  // Dragging a downed teammate (q219, co-op): the dragger's hand place, passed to every headset (the body hangs from it there, and the
  // downed player's own headset follows it). A downed AI officer is moved here. end: let go.
  drag(id, m) {
    const p = this.players.get(id), q = this.players.get(m.p); if (!p || !q || p === q || p.down || !q.down || p.team !== q.team || this.pvp || this.phase !== 'active') return;
    if (m.end) return this.ev({ e: 'drag', p: q.id, by: id, end: 1 });
    const g = m.g; if (!Array.isArray(g) || g.length !== 3 || !g.every(Number.isFinite) || !this.near(p, g[0], p.y, g[2], 1.6)) return;
    if (q.bot) { const dx = q.bot.x - g[0], dz = q.bot.z - g[2], d = Math.hypot(dx, dz) || 1, k = Math.min(d, 0.6); q.bot.x = g[0] + dx / d * k; q.bot.z = g[2] + dz / d * k; }
    this.ev({ e: 'drag', p: q.id, by: id, g: g.map(r2) });
  }
  revive(id, tid, hp = 40) { if (this.noRevive()) return; const p = this.players.get(id), q = this.players.get(tid); if (p && q && !p.down && q.down && p.team === q.team && this.near(p, q.hx, q.y, q.hz, 1.8)) { q.down = false; q.hp = Math.min(100, Math.max(1, +hp || 40)); this.ev({ e: 'revive', p: tid }); } }
  door(id, did) {
    const p = this.players.get(id), d = this.level.doors[did]; if (!p || p.down || !d || !this.near(p, d.cx, d.y, d.cz, 2.2)) return;
    if (p.bot) { p.bot.reachT = this.t; p.bot.reachAt = [d.cx, d.y + 1.0, d.cz]; }   // the bot's hand goes to the lever (botPose)
    if (d.win) return this.shatter(did, p);   // a breach window only opens one way
    if (d.lift !== undefined) return this.liftUse(p, d.lift);
    if (this.broken && this.broken[did]) return;
    if (d.sealed) return this.ev({ e: 'locked', d: did });   // locked for good: nobody has a key, nothing breaks it
    const own = this.pvp && p.team === 'tango' && d.pad === undefined;   // terrorist players have the keys and know where their wires are
    if (!this.doorOpen[did] && this.doorLocked[did]) { if (!own) return this.ev({ e: 'locked', d: did }); this.doorLocked[did] = false; }
    if (!this.doorOpen[did] && this.doorTrap[did]) { if (own) this.doorTrap[did] = 0; else this.trip(did, p); }
    this.doorOpen[did] = !this.doorOpen[did]; this.ev({ e: 'door', d: did, open: this.doorOpen[did] });
  }
  // A breach window: shot, kicked or pushed in, it bursts and stays open. Loud.
  shatter(did, p) { if (this.doorOpen[did]) return; const d = this.level.doors[did]; this.doorOpen[did] = true; this.ev({ e: 'shatter', d: did }); if (this.phase === 'active') this.noise(d.cx, d.cz, 20, p, d.y); }
  // The service lift (map.lift): one car between two stops. USE on its door inside the car rides to the other stop; outside, it calls the car.
  // Riders are moved when the ride ends (players move themselves on the 'liftmove' event; bots and suspects are moved here).
  liftDoors() { const L = this.lift; if (!L) return; this.level.doors.forEach((d, i) => { if (d.lift !== undefined) this.doorOpen[i] = L.ride <= 0 && d.lift === L.at; }); }
  inCar(x, z) { const c = this.M.lift.car; return x > c.x0 && x < c.x1 && z > c.z0 && z < c.z1; }
  liftUse(p, k) {
    const L = this.lift; if (!L || L.ride > 0) return; const stops = this.M.lift.stops;
    const inside = this.inCar(p.hx, p.hz) && Math.abs(p.y - stops[L.at]) < 1.5;
    if (inside && k === L.at) { L.to = (L.at + 1) % stops.length; L.ride = 6; } else if (!inside && k !== L.at) { L.to = k; L.ride = 6; } else return;
    this.ev({ e: 'lift', from: L.at, to: L.to }); this.liftDoors();
  }
  // The lift also runs by itself: it leaves 3 s after someone steps in (and will not leave again until it has stood empty), and it comes
  // when someone waits a second at its door on the other floor.
  liftAuto(dt) {
    const L = this.lift, stops = this.M.lift.stops, c = this.M.lift.car, y0 = stops[L.at], hs = [...this.players.values()].filter(p => !p.bot && !p.down && p.has);
    const go = to => { L.to = to; L.ride = 4; L.dwell = 0; L.call = 0; this.ev({ e: 'lift', from: L.at, to }); this.liftDoors(); };
    if (hs.some(p => this.inCar(p.hx, p.hz) && Math.abs(p.y - y0) < 1.5)) { L.call = 0; if (L.armed && (L.dwell = (L.dwell || 0) + dt) > 3) go((L.at + 1) % stops.length); return; }
    L.armed = true; L.dwell = 0;
    const k = stops.findIndex((y, i) => i !== L.at && hs.some(p => Math.abs(p.y - y) < 1.5 && Math.hypot(p.hx - (c.x0 + c.x1) / 2, p.hz - (c.z1 + 1.1)) < 1.3));
    if (k < 0) L.call = 0; else if ((L.call = (L.call || 0) + dt) > 1) go(k);
  }
  tickLift(dt) {
    const L = this.lift; if (!L) return; if (L.ride <= 0) { if (this.phase === 'active') this.liftAuto(dt); return; }
    if ((L.ride -= dt) > 0) return; L.armed = false;
    const stops = this.M.lift.stops, y0 = stops[L.at], dy = stops[L.to] - y0, ids = [];
    for (const p of this.players.values()) if (this.inCar(p.hx, p.hz) && Math.abs(p.y - y0) < 1.5) { ids.push(p.id); p.y += dy; p.hy += dy; if (p.bot) { p.bot.y += dy; p.bot.path = null; } }
    for (const n of this.npcs) if (this.inCar(n.x, n.z) && Math.abs(n.y - y0) < 1.5) { n.y += dy; n.path = null; if (n.post) n.post = [n.x, n.z, n.y]; }
    L.at = L.to; L.ride = 0; this.liftDoors(); this.ev({ e: 'liftmove', dy, ids, at: L.at });
  }
  // The Technician at the security laptop: the building's cameras open to his tablet for the rest of the mission
  laptop(id) {
    const p = this.players.get(id), LT = this.M.laptop; if (!p || !LT || p.down || p.role !== 'tech' || this.camsOn || this.phase !== 'active') return;
    if (Math.hypot(p.hx - LT.x, p.hz - LT.z) > 1.8 || Math.abs(p.y - LT.f * this.M.H) > 1.5) return;
    this.camsOn = true; this.ev({ e: 'cams', p: id });
  }
  // Throwing the main breaker kills every light in the house. One suspect may come down to switch it back on.
  breaker(id) {
    const B = this.M.breaker; if (!B) return;   // a player-made map may have no breaker
    const by = Math.floor(B.y / this.M.H) * this.M.H;
    const p = this.players.get(id); if (!p || p.down || this.phase !== 'active' || this.t - p.lastBrk < 1 || !this.near(p, B.x, by, B.z, 2)) return;
    p.lastBrk = this.t; this.night = !this.night; this.ev({ e: 'power', on: !this.night });
    if (this.night && this.rnd() < 0.7) { let best = null, bd = 1e9; for (const n of this.npcs) if (n.kind === 's' && n.st === 'g') { const d = Math.hypot(n.x - B.x, n.z - B.z) + Math.abs(n.y - by) * 3; if (d < bd) { bd = d; best = n; } }
      if (best) { best.st = 'a'; best.tA = 0; best.hold = false; best.path = null; best.fix = true; best.fixT = 0; best.lk = [B.x, B.z + 0.7, by]; } }
  }
  // A rigged door goes off when it is opened: hurts anyone close and wakes the house. Cut the wire first (cutters).
  trip(did, p) {
    const d = this.level.doors[did]; this.doorTrap[did] = 0; this.ev({ e: 'trap', d: did });
    if (!this.M.training) for (const q of this.players.values()) if (!q.down && this.near(q, d.cx, d.y, d.cz, 3.5)) this.hurt(q, 28 + this.rnd() * 18, this.rnd() < 0.5 ? 'legL' : this.rnd() < 0.5 ? 'legR' : 'torso');
    if (this.phase === 'active') this.noise(d.cx, d.cz, 38, p);
  }
  // PvP: each terrorist player can lock two doors (lockpick tool) and rig two with a wire (cutters tool), closed doors only
  lockdoor(id, did) {
    const p = this.players.get(id), d = this.level.doors[did]; if (!p || p.down || !d || !this.pvp || p.team !== 'tango' || this.phase !== 'active' || !(p.locks > 0) || d.pad !== undefined) return;
    if (this.doorOpen[did] || this.doorLocked[did] || !this.near(p, d.cx, d.y, d.cz, 2.2)) return;
    this.doorLocked[did] = true; p.locks--; this.ev({ e: 'tlock', d: did, p: id, left: p.locks });
  }
  trapdoor(id, did) {
    const p = this.players.get(id), d = this.level.doors[did]; if (!p || p.down || !d || !this.pvp || p.team !== 'tango' || this.phase !== 'active' || !(p.traps > 0)) return;
    if (this.doorOpen[did] || this.doorTrap[did] || !this.near(p, d.cx, d.y, d.cz, 2.2)) return;
    this.doorTrap[did] = 1; p.traps--; this.ev({ e: 'ttrap', d: did, p: id, left: p.traps });
  }
  disarm(id, did) {
    const p = this.players.get(id), d = this.level.doors[did]; if (!p || p.down || !d || !this.doorTrap[did] || !this.near(p, d.cx, d.y, d.cz, 2.2)) return;
    this.doorTrap[did] = 0; this.ev({ e: 'disarm', d: did });
  }
  // ---- grenades ----
  throw(id, m) {
    const p = this.players.get(id), k = m.k === 'smoke' ? 'smoke' : 'flash'; if (!p || p.down || this.phase !== 'active' || !Array.isArray(m.o) || !Array.isArray(m.v) || ![...m.o, ...m.v].every(Number.isFinite) || !this.near(p, m.o[0], p.y, m.o[2], 1.8)) return;
    if (k === 'flash' ? p.fl <= 0 : p.sm <= 0) return; if (k === 'flash') p.fl--; else p.sm--;
    let [vx, vy, vz] = m.v; const sp = Math.hypot(vx, vy, vz), cap = 15; if (sp > cap) { vx *= cap / sp; vy *= cap / sp; vz *= cap / sp; }
    this.gren.push({ k, x: m.o[0], y: m.o[1], z: m.o[2], vx, vy, vz, t: 0, fuse: k === 'flash' ? 1.7 : 1.3, by: id }); this.ev({ e: 'throw', p: id, k }); if (p.bot) p.bot.throwT = this.t;
  }
  tickGrenades(dt) {
    for (const g of this.gren) {
      g.t += dt; g.vy -= 9.8 * dt; const sp = Math.hypot(g.vx, g.vy, g.vz), n = Math.max(1, Math.ceil(sp * dt / 0.08)), h = dt / n;
      for (let i = 0; i < n; i++) {   // small steps, one axis at a time, so it bounces off whatever it meets
        if (solidAt(this.level, this.doorOpen, g.x + g.vx * h, g.y, g.z)) { g.vx *= -0.35; g.vz *= 0.8; } else g.x += g.vx * h;
        if (solidAt(this.level, this.doorOpen, g.x, g.y, g.z + g.vz * h)) { g.vz *= -0.35; g.vx *= 0.8; } else g.z += g.vz * h;
        if (solidAt(this.level, this.doorOpen, g.x, g.y + g.vy * h, g.z)) { if (g.vy < -1.5) this.ev({ e: 'clink', x: r2(g.x), y: r2(g.y), z: r2(g.z) }); g.vy *= -0.3; g.vx *= 0.6; g.vz *= 0.6; if (Math.abs(g.vy) < 0.6) g.vy = 0; } else g.y += g.vy * h;
      }
      if (g.t >= g.fuse) { g.done = true; if (g.k === 'flash') this.flash(g); else { this.smokes.push({ x: g.x, y: g.y, z: g.z, t: 0 }); this.ev({ e: 'smoke', x: r2(g.x), y: r2(g.y), z: r2(g.z) }); } }
    }
    this.gren = this.gren.filter(g => !g.done); for (const s of this.smokes) s.t += dt; this.smokes = this.smokes.filter(s => s.t < 20);
  }
  flash(g) {
    this.ev({ e: 'flash', x: r2(g.x), y: r2(g.y), z: r2(g.z) }); const by = this.players.get(g.by);
    for (const n of this.npcs) {
      if (n.kind !== 's' || !(n.st === 'g' || n.st === 'a' || n.st === 'c')) continue; const d = Math.hypot(n.x - g.x, n.y + 1.2 - g.y, n.z - g.z);
      if (d > 8 || !this.clear(g.x, g.y + 0.15, g.z, n.x, this.eyeY(n), n.z)) continue;
      if (n.shield) this.unshield(n, 'flash'); n.grab = null;
      n.stun = d < 4 ? 6 : 4.5; n.exec = null; n.cov = null; n.crouch = false; n.strafe = false; n.path = null; n.spd = 0; n.wantCover = false; n.st = 'a'; n.tA = 0; n.hold = true; n.fix = false; n.lk = [g.x, g.z, n.y];   // blind and deaf: no longer a threat until it wears off
    }
    for (const q of this.players.values()) if (q.hold && Math.hypot(q.hx - g.x, q.hy - g.y, q.hz - g.z) < 8 && this.clear(g.x, g.y + 0.15, g.z, q.hx, q.hy, q.hz)) this.drop(q, 'flash');
    if (by) this.noise(g.x, g.z, 30, by);
  }
  inSmoke(ax, ay, az, bx, by, bz) {   // does the sight line pass through a smoke cloud?
    for (const s of this.smokes) { const r = Math.min(3.4, 0.8 + s.t * 1.6) * (s.t > 16 ? (20 - s.t) / 4 : 1), dx = bx - ax, dy = by - ay, dz = bz - az, L2 = dx * dx + dy * dy + dz * dz || 1;
      const t = Math.max(0, Math.min(1, ((s.x - ax) * dx + (s.y + 1 - ay) * dy + (s.z - az) * dz) / L2)), px = ax + dx * t - s.x, py = ay + dy * t - s.y - 1, pz = az + dz * t - s.z; if (px * px + py * py * 0.5 + pz * pz < r * r) return true; }
    return false;
  }
  // ---- cover ----
  // Look nearby for somewhere a crouched body is hidden from this officer: behind furniture (stand up to shoot) or round a corner (step out to shoot).
  findCover(n, p, leash = n.defend ? (Math.hypot(n.x - n.post[0], n.z - n.post[1]) < 6 && Math.abs(n.y - n.post[2]) < 0.5 ? n.post : [n.x, n.z, n.y]) : null) {   // leash: a defender only uses cover in his own room, near his post
    const L = this.level, { NX, NZ, YARD } = L, N = NX * NZ, li = L.layerOf(n.x, n.z, n.y), ci = Math.floor((n.x - YARD.x0) / U), cj = Math.floor((n.z - YARD.z0) / U); let best = null, bs = 1e9;
    const ok = (i, j) => { if (i < 0 || j < 0 || i >= NX || j >= NZ) return NaN; const id = li * N + j * NX + i; return L.walk[id] && Math.abs(L.cy[id] - n.y) < 0.3 ? L.cy[id] : NaN; };
    for (let dj = -11; dj <= 11; dj++) for (let di = -11; di <= 11; di++) {
      const i = ci + di, j = cj + dj, y = ok(i, j); if (Number.isNaN(y)) continue; const x = YARD.x0 + (i + 0.5) * U, z = YARD.z0 + (j + 0.5) * U; if (L.onStairs(x, z)) continue;
      const d = Math.hypot(x - n.x, z - n.z), dp = Math.hypot(x - p.hx, z - p.hz); if (d > 5.5 || dp < 3.5) continue;
      if (leash) { const dl = Math.hypot(x - leash[0], z - leash[1]); if (dl > 5 || Math.abs(y - leash[2]) > 0.5 || (dl > 2.5 && !this.clear(x, y + 1.2, z, leash[0], leash[2] + 1.2, leash[1]))) continue; }
      if (this.clear(x, y + 0.5, z, p.hx, p.hy, p.hz) || this.clear(x, y + 0.9, z, p.hx, p.hy, p.hz)) continue;
      let fx = x, fz = z; const low = this.clear(x, y + 1.5, z, p.hx, p.hy, p.hz);
      if (!low) { let found = false; for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1], [2, 0], [-2, 0], [0, 2], [0, -2]]) { if (Number.isNaN(ok(i + a, j + b)) || Number.isNaN(ok(i + Math.sign(a), j + Math.sign(b)))) continue; const x2 = x + a * U, z2 = z + b * U; if (this.clear(x2, y + 1.5, z2, p.hx, p.hy, p.hz)) { fx = x2; fz = z2; found = true; break; } } if (!found) continue; }
      const score = d + (low ? 0 : 1.2) + Math.abs(dp - 8) * 0.12; if (score < bs) { bs = score; best = { hx: x, hz: z, fx, fz, low, phase: 'go', t: 0, age: 0, shots: 0, seenT: 0 }; }
    }
    return best;
  }
  tickCover(n, dt, seen, dist) {
    const C = n.cov, p = this.players.get(n.tgt); if (!p || p.down) { n.cov = null; n.crouch = false; return; }
    if (seen) { n.lk = [seen.hx, seen.hz, seen.y]; n.lost = 0; n.tgt = seen.id; C.seenT += dt; } else { n.lost += dt; C.seenT = 0; }
    C.age += dt; n.react -= dt;
    if (C.phase === 'go') { n.crouch = false; if (!this.walk(n, dt, 3.1)) { C.phase = 'hide'; C.t = 0.5 + this.rnd() * 1.2; C.age = 0; } }
    else if (C.phase === 'hide') {
      n.crouch = C.low; this.face(n, n.lk[0], n.lk[1], dt, 6); C.t -= dt;
      if (C.seenT > 0.7 || (C.age > 5 && this.clear(n.x, n.y + 0.5, n.z, p.hx, p.hy, p.hz))) { const nc = this.rnd() < Sim.RUN_FOR_COVER && this.findCover(n, p); n.crouch = false; if (nc && this.goto(n, nc.hx, nc.hz, n.y)) n.cov = nc; else { n.cov = null; } return; }   // flanked: now and then run to new cover, mostly fight in the open
      if (C.t <= 0) { C.phase = 'peek'; C.shots = 2 + Math.floor(this.rnd() * 3); C.t = 2.6; n.cool = 0.25; if (!C.low) { n.path = [[n.x, n.z, 0], [C.fx, C.fz, 0]]; n.pi = 1; } }
    } else if (C.phase === 'peek') {
      n.crouch = false; this.face(n, n.lk[0], n.lk[1], dt, 8); if (n.path) { this.walk(n, dt, 2.2, true); return; }
      C.t -= dt; if (seen && n.react <= 0) { n.cool -= dt; if (n.cool <= 0) { this.npcFire(n, seen, dist); C.shots--; n.cool = 0.17; } }
      if (C.shots <= 0 || C.t <= 0) { C.phase = C.low ? 'hide' : 'back'; C.t = 0.9 + this.rnd() * 1.6; C.age = 0; if (!C.low) { n.path = [[n.x, n.z, 0], [C.hx, C.hz, 0]]; n.pi = 1; } }
    } else { this.face(n, n.lk[0], n.lk[1], dt, 8); if (!this.walk(n, dt, 2.4, true)) { C.phase = 'hide'; } }
    if (n.lost > 14) { n.cov = null; n.crouch = false; n.st = 'a'; n.tA = 0; n.hold = true; n.path = null; }
  }
  pick(id, did) {   // quiet: the client sends this after the lock has been worked for a few seconds
    const p = this.players.get(id), d = this.level.doors[did]; if (!p || p.down || !d || !this.near(p, d.cx, d.y, d.cz, 2.2) || !this.doorLocked[did] || d.pad !== undefined) return;
    if (d.sealed) return this.ev({ e: 'locked', d: did });   // (no lock to pick: locked for good)
    this.doorLocked[did] = false; this.ev({ e: 'unlock', d: did });
  }
  snip(id, did) {   // bolt cutters through a container's padlock
    const p = this.players.get(id), d = this.level.doors[did]; if (!p || p.down || !d || d.pad === undefined || !this.doorLocked[did] || !this.near(p, d.cx, d.y, d.cz, 2.2)) return;
    this.doorLocked[did] = false; this.ev({ e: 'unlock', d: did, k: 'cut' }); if (this.phase === 'active') this.noise(d.cx, d.cz, 6, p);
  }
  kick(id, did) {   // loud: opens an unlocked door, has a chance to break a locked one
    const p = this.players.get(id), d = this.level.doors[did]; if (!p || p.down || !d || this.doorOpen[did] || !this.near(p, d.cx, d.y, d.cz, 2.2) || this.t - p.lastKick < 0.7) return;
    if (d.win) { p.lastKick = this.t; return this.shatter(did, p); } if (d.lift !== undefined) return;
    p.lastKick = this.t; const ok = !d.sealed && (!this.doorLocked[did] || (d.pad === undefined && this.rnd() < 0.55));   // a padlocked container door does not give
    if (ok) { if (this.doorTrap[did]) this.trip(did, p); this.doorLocked[did] = false; this.doorOpen[did] = true; }
    this.ev({ e: 'kick', d: did, ok, p: id }); if (this.phase === 'active') this.noise(d.cx, d.cz, 16, p);
  }
  cut(id, bi, wi) {
    const p = this.players.get(id), b = this.bombs[bi]; if (!p || p.down || p.team === 'tango' || !b || b.defused || b.failed || this.phase !== 'active' || !(wi >= 0 && wi < 4) || b.cut[wi] || !this.near(p, b.x, b.y - 0.8, b.z, 2)) return;
    b.cut[wi] = true; const ok = wi === b.order[b.n];
    if (ok) { b.n++; if (b.n >= b.order.length) b.defused = true; } else if (this.M.training) b.failed = true; else { if (b.fuse !== undefined) b.fuse = Math.max(5, b.fuse - 45); else this.timer = Math.max(5, this.timer - 45); this.log.wrongWire++; }   // a wrong wire takes 45 s off its own clock (or the mission's)
    this.ev({ e: 'cut', b: bi, w: wi, ok, defused: b.defused });
  }


  // ---- training facility: targets, kill-house runs, practice doors and a dummy bomb that re-arm themselves; nobody gets hurt ----
  setupTraining() {
    const M = this.M, D = M.doorsOf, rnd = this.rnd;
    this.doorOpen = this.level.doors.map(() => false); this.doorLocked = this.level.doors.map((d, i) => i === D.pick || i === D.kick); this.doorTrap = this.level.doors.map((d, i) => i === D.trap ? 1 : 0);
    this.targets = M.targets.map((t, i) => ({ ...t, i, up: t.kind === 'static' || t.kind === 'move' ? 1 : 0, tt: 1 + rnd() * 3, hostile: true, hit: false }));
    this.house = { on: false, t: 0, best: this.house ? this.house.best : 0, last: this.house ? this.house.last : 0, rooms: [], ns: 0, away: 0 };
    this.rearm = {}; this.nextMap = this.nextMap && MISSION_IDS.includes(this.nextMap) ? this.nextMap : MISSION_IDS[0];
    this.phase = 'active'; this.timer = 0; for (const p of this.players.values()) p.tr = { hits: 0, shots: 0, ns: 0 };
    this.setupDrill();
  }
  // q319: the training room's SHOUT BEFORE YOU SHOOT station. Players kept asking why their kills were unjustified: a hit only counts
  // as justified while the suspect is fighting (st 'c'), and most were shot before anyone had shouted. Two live role-players with the
  // missions' own rules and faster nerves: shout, and one gives up (cuff him) while the other opens fire with blanks (shoot him).
  // Every hit gets its verdict at once, and each man is replaced a few seconds after he is dealt with. Nobody is hurt.
  setupDrill() {
    this.npcs = (this.M.drill || []).map(([x, z], i) => ({ id: i + 1, kind: 's', drill: true, v: i * 2 % 4, x, z, y: 0, yaw: 0, post: [x, z, 0], hp: 100, st: 'g', armed: true, resolve: 0.5, shouts: 0, spd: 0, path: null, flagged: false, fired: 0, dT: 0, cool: 0 }));
  }
  drillOver(n) { return n.st === 'u' || n.st === 'i' || n.st === 'j' || n.st === 'd'; }
  drillShout(p) {
    const near = this.npcs.filter(n => n.drill && Math.hypot(n.x - p.hx, n.z - p.hz) < 8 && this.clear(p.hx, p.hy, p.hz, n.x, this.eyeY(n), n.z)), up = near.filter(n => n.st === 'g');
    const quits = up.length > 1 ? up[Math.floor(this.rnd() * up.length)] : this.rnd() < 0.5 ? up[0] : null;
    for (const n of up) { n.dT = 0; if (n === quits) { n.st = 's'; n.armed = false; this.ev({ e: 'say', n: n.id, k: 'surrender' }); } else { n.st = 'c'; n.cool = 0.9; n.tgt = p.id; this.ev({ e: 'say', n: n.id, k: 'defy' }); } }
  }
  drillHit(n, p, part) {
    if (this.drillOver(n)) return;
    const k = n.st === 'c' ? 'good' : n.st === 'g' ? 'early' : 'gaveup';
    n.st = part === 'head' ? 'd' : 'i'; n.armed = false; n.dT = 0; this.ev({ e: 'hit', n: n.id, dead: true }); this.ev({ e: 'drill', n: n.id, p: p.id, k });
  }
  tickDrill(dt) {
    for (const n of this.npcs) {
      if (!n.drill) continue; n.dT += dt; if (n.stun > 0) n.stun -= dt;
      let q = null, bd = 14; for (const p of this.players.values()) { if (!p.has) continue; const d = Math.hypot(p.hx - n.x, p.hz - n.z); if (d < bd) { bd = d; q = p; } }
      if (q && (n.st === 'g' || n.st === 'c')) this.face(n, q.hx, q.hz, dt, n.st === 'c' ? 8 : 2);
      if (n.st === 's' && n.dT > 1.2) n.st = 'k';
      if (n.st === 'c' && q && !(n.stun > 0) && (n.cool -= dt) <= 0) { n.cool = 0.75; const a = Math.atan2(q.hx - n.x, q.hz - n.z), s = this.rnd() < 0.5 ? -1 : 1; this.ev({ e: 'ns', n: n.id, to: [r2(q.hx + Math.cos(a) * s * 0.8), r2(q.hy + 0.2), r2(q.hz - Math.sin(a) * s * 0.8)] }); }
      if (n.st === 'c' && n.dT > 10) { if (q) this.ev({ e: 'drill', n: n.id, p: n.tgt, k: 'slow' }); this.drillReset(n); }
      else if (this.drillOver(n) ? n.dT > 5 : n.st === 'k' && n.dT > 25) this.drillReset(n);
    }
  }
  drillReset(n) { Object.assign(n, { hp: 100, st: 'g', armed: true, stun: 0, dT: 0, yaw: 0, flagged: false }); this.ev({ e: 'drillnew', n: n.id, v: n.v }); }
  tickTraining(dt) {
    this.tickDrill(dt);
    const rnd = this.rnd, H = this.house, D = this.M.doorsOf, ps = [...this.players.values()].filter(p => p.has);
    for (const t of this.targets) {
      if (t.kind === 'pop') { if ((t.tt -= dt) <= 0) { t.up = t.up ? 0 : 1; t.tt = t.up ? 2.2 + rnd() * 1.8 : 1 + rnd() * 2.5; } }
      else if (t.kind === 'move') { t.x += t.v * dt; if (t.x > t.x1 || t.x < t.x0) { t.v = -t.v; t.x = Math.max(t.x0, Math.min(t.x1, t.x)); } if (!t.up && (t.tt -= dt) <= 0) t.up = 1; }
      else if (t.kind === 'static' && !t.up && (t.tt -= dt) <= 0) t.up = 1;
    }
    // kill house: each room's two cut-outs stand up when the first officer steps in; the run ends when every armed one is down
    const roomOf = p => this.M.houseRooms.findIndex(([x0, z0, x1, z1]) => p.hx > x0 && p.hx < x1 && p.hz > z0 && p.hz < z1), inHouse = ps.map(roomOf).filter(k => k >= 0);
    if (inHouse.length) {
      H.away = 0; if (!H.on) { H.on = true; H.t = 0; H.rooms = []; H.ns = 0; for (const t of this.targets) if (t.kind === 'house') { t.up = 0; t.hit = false; } }
      for (const k of inHouse) if (!H.rooms.includes(k)) { H.rooms.push(k); const ts = this.targets.filter(t => t.kind === 'house' && t.room === k), arm = rnd() < 0.25 ? -1 : Math.floor(rnd() * ts.length); ts.forEach((t, n) => { t.up = 1; t.hit = false; t.hostile = arm < 0 || n === arm; }); }
    } else if (H.on && (H.away += dt) > 3) { H.on = false; for (const t of this.targets) if (t.kind === 'house') t.up = 0; }
    if (H.on) { H.t += dt; const hs = this.targets.filter(t => t.kind === 'house');
      if (H.rooms.length === this.M.houseRooms.length && hs.every(t => !t.hostile || t.hit)) { const time = Math.round((H.t + H.ns * 5) * 10) / 10; H.last = time; if (!H.best || time < H.best) H.best = time; H.on = false; this.ev({ e: 'house', time, best: H.best, ns: H.ns }); for (const t of hs) t.up = 0; } }
    // practice doors lock again and the trip wire is re-rigged once they have been shut for a few seconds; the dummy bomb re-arms
    for (const [k, lock] of [[D.pick, true], [D.kick, true], [D.trap, false]]) { if (this.doorOpen[k]) { this.rearm[k] = 0; continue; } this.rearm[k] = (this.rearm[k] || 0) + dt; if (this.rearm[k] > 4) { if (lock) this.doorLocked[k] = true; else this.doorTrap[k] = 1; } }
    for (const b of this.bombs) if (b.defused || b.failed) { b.wait = (b.wait || 0) + dt; if (b.wait > 5) { Object.assign(b, { wires: [0, 1, 2, 3].sort(() => rnd() - 0.5), order: [0, 1, 2, 3].sort(() => rnd() - 0.5).slice(0, 2), n: 0, cut: [false, false, false, false], defused: false, failed: false, wait: 0 }); this.ev({ e: 'bombreset', b: this.bombs.indexOf(b), wires: b.wires, order: b.order }); } }
  }
  // a ray against a cut-out: a thin board turned to face its own way
  rayTarget(t, ox, oy, oz, dx, dy, dz, max) {
    const f = t.face || 0, c = Math.cos(-f), sn = Math.sin(-f), lx = ox - t.x, lz = oz - t.z, px = lx * c + lz * sn, pz = -lx * sn + lz * c, qx = dx * c + dz * sn, qz = -dx * sn + dz * c;
    if (Math.abs(qz) < 1e-6) return -1; const tt = -pz / qz; if (tt < 0 || tt > max) return -1;
    const hx = px + qx * tt, hy = oy + dy * tt; return Math.abs(hx) <= t.w / 2 && hy >= t.y && hy <= t.y + t.h ? tt : -1;
  }

  // the race keeps running: anyone standing on the tarmac when a car comes through is knocked down
  tickRace() {
    const cars = carsAt(this.raceT, this._cars || (this._cars = []));
    for (const p of this.players.values()) {
      if (!p.has || p.down || !onTrack(p.hx, p.hz)) continue;
      for (const [x, z, v] of cars) if (Math.abs(p.hx - x) < 2.9 && Math.abs(p.hz - z) < 1.15) { this.hurt(p, 200, 'torso'); this.ev({ e: 'carhit', p: p.id, x, z, v }); this.log.carHits = (this.log.carHits || 0) + 1; break; }
    }
    for (const n of this.npcs) {
      if (n.st === 'd' || !onTrack(n.x, n.z)) continue;
      for (const [x, z] of cars) if (Math.abs(n.x - x) < 2.9 && Math.abs(n.z - z) < 1.15) { n.hp = 0; n.st = 'd'; this.ev({ e: 'carhit', n: n.id, x, z }); break; }
    }
  }
  // ---- simulation ----
  sees(n, p, d) {
    const lit = this.night && p.light;                 // in the dark a flashlight gives you away at any range, even through glass
    if (d > Math.max(3.5, (this.night && !lit ? 7 : 22) * SIGHT[this.weather])) return false;
    if (d > 2.5) { const a = Math.atan2(p.hx - n.x, p.hz - n.z); if (Math.abs(angDiff(a, n.yaw)) > (n.st === 'g' && !n.path ? 1.5 : 1.05)) return false; }   // a guard standing still also looks over his shoulders
    if (this.smokes.length && this.inSmoke(n.x, this.eyeY(n), n.z, p.hx, p.hy, p.hz)) return false;
    return this.clear(n.x, this.eyeY(n), n.z, p.hx, p.hy, p.hz, d > 8 && !lit);   // a lit room's glass only shows what is close
  }
  face(n, x, z, dt, rate) { const a = Math.atan2(x - n.x, z - n.z), d = angDiff(a, n.yaw), s = rate * dt; n.yaw += Math.abs(d) < s ? d : Math.sign(d) * s; }
  // quest-store: a route that could not be found is not searched for again for a few seconds. A failed search walks the whole map
  // (the costliest kind), and suspects asked for one every tick: in the casino the ones in the suites kept trying to reach a player
  // up on the roof, where no path goes, and that ate the frame time on the headset in solo play.
  goto(n, x, z, y) { const key = Math.round(x * 2) + ',' + Math.round(z * 2) + ',' + Math.round(y); if (n.pfBad === key && this.t < n.pfBadT) { n.path = null; return false; }
    n.path = findPath(this.level, n.x, n.z, n.y, x, z, y, false, undefined, this.doorOpen); n.pi = 1; if (!n.path) { n.pfBad = key; n.pfBadT = this.t + 3; } return !!n.path; }
  // Follow the path with momentum: speed builds and bleeds off, and the body turns before it commits to a new direction.
  walk(n, dt, speed, keepFacing = false, noDoors = false) {
    if (!n.path || n.pi >= n.path.length) { n.path = null; n.spd = 0; return false; }
    const [tx, tz] = n.path[n.pi], dx = tx - n.x, dz = tz - n.z, d = Math.hypot(dx, dz), last = n.pi === n.path.length - 1;
    let want = speed;
    if (!keepFacing) { const off = Math.abs(angDiff(Math.atan2(dx, dz), n.yaw)); this.face(n, tx, tz, dt, 5.5); if (off > 1.2) want *= 0.15; else if (off > 0.5) want *= 0.55; }
    if (last) want = Math.min(want, 0.6 + d * 2.2);                       // ease to a stop at the end
    n.spd += Math.max(-7 * dt, Math.min(4.5 * dt, want - n.spd));
    let rem = n.spd * dt;                                               // carry leftover distance past each corner so speed never hiccups
    while (rem > 0 && n.pi < n.path.length) { const [wx, wz] = n.path[n.pi], ex = wx - n.x, ez = wz - n.z, e = Math.hypot(ex, ez); if (e <= rem + 0.02) { n.x = wx; n.z = wz; n.pi++; rem -= e; } else { n.x += ex / e * rem; n.z += ez / e * rem; rem = 0; } }
    n.y = this.level.groundY(n.x, n.z, n.y);
    if (!noDoors) this.level.doors.forEach((dr, i) => { if (!this.doorOpen[i] && !dr.win && !dr.sealed && dr.lift === undefined && !(dr.pad !== undefined && this.doorLocked[i]) && Math.abs(dr.y - n.y) < 1 && Math.hypot(dr.cx - n.x, dr.cz - n.z) < 1.1) { this.doorOpen[i] = true; this.doorLocked[i] = false; this.doorTrap[i] = 0; this.ev({ e: 'door', d: i, open: true }); } });   // suspects know their own tripwires
    return true;
  }
  // In a firefight, shift a step or two sideways between bursts instead of standing rooted.
  sidestep(n, p) {
    const dx = p.hx - n.x, dz = p.hz - n.z, d = Math.hypot(dx, dz) || 1, side = this.rnd() < 0.5 ? 1 : -1, r = 1 + this.rnd() * 0.8;
    const path = findPath(this.level, n.x, n.z, n.y, n.x + dz / d * side * r, n.z - dx / d * side * r, n.y, false, undefined, this.doorOpen);
    if (path && path.length >= 2 && path.length <= 4) { n.path = path; n.pi = 1; n.strafe = true; }
  }
  tickSuspect(n, dt) {
    if (DONE[n.st]) return;
    if (n.rl > 0 && (n.rl -= dt) <= 0) { n.rl = 0; n.mag = n.hvt ? 15 : 30; }
    if (n.stun > 0) { n.stun -= dt; return; }
    if (n.st === 's' || n.st === 'k') {
      n.tS += dt;
      if (n.fake && n.tS > n.fakeAt) { n.fake = false; n.armed = true; let bp = null, bd = 1e9; for (const p of this.players.values()) { const d = Math.hypot(p.hx - n.x, p.hz - n.z); if (!p.down && p.team !== 'tango' && d < bd) { bd = d; bp = p; } } if (bp) { this.engage(n, bp, 0.55); this.ev({ e: 'say', n: n.id, k: 'fake' }); } }
      else if (n.st === 's' && n.tS > 1.2 && !n.fake) n.st = 'k';
      return;
    }
    if (n.medic && this.tickMedic(n, dt)) return;
    // a fleeing target runs for his way out (the airport's jet) as soon as he knows the squad is here, then digs in there
    const hv = n.hvt ? (this.M.hvts ? this.M.hvts[n.hvi] : this.M.hvt) : null;
    if (hv && hv.flee && !n.fled && n.st !== 'g') { const [f, x, z] = hv.flee; n.fled = true; n.cov = null; n.crouch = false; n.exec = null; n.strafe = false; if (this.goto(n, x, z, f * this.M.H)) { n.fleeing = true; this.ev({ e: 'hvtrun', n: n.id, i: n.hvi || 0 }); } }
    if (n.fleeing) { const [f, x, z] = hv.flee; if (!n.path && Math.hypot(n.x - x, n.z - z) > 1.5 && !this.goto(n, x, z, f * this.M.H)) n.fleeing = false; if (n.fleeing && !this.walk(n, dt, 3.3)) { n.fleeing = false; n.post = [x, z, f * this.M.H]; n.st = 'a'; n.tA = 0; n.hold = true; n.crouch = true; n.lk = [x, z + 6, n.y]; } return; }
    let seen = null, best = 1e9;
    const E = this.M.exit, atVan = p => n.st === 'g' && E && p.hx > E.x0 && p.hx < E.x1 && p.hz > E.z0 && p.hz < E.z1;   // a suspect on his beat doesn't spot the squad still at its van (the staging area): the fight starts when they move in
    for (const p of this.players.values()) { if (p.down || !p.has || p.team === 'tango' || atVan(p)) continue; const d = Math.hypot(p.hx - n.x, p.hy - n.y - 1.5, p.hz - n.z); if (d < best && this.sees(n, p, d)) { seen = p; best = d; } }   // human terrorists are on their side
    if (n.st !== 'g') n.gyaw = null;
    if (n.st === 'g') {
      if (seen) return this.engage(n, seen, 0.6 + this.rnd() * 0.5);
      // standing guard: the body sways gently either side of the way it faces (the head looks further, client side) instead of
      // turning round and round like a top
      if (n.path) { n.gyaw = null; if (!this.walk(n, dt, 1.3)) n.pwait = 4 + this.rnd() * 8; }
      else { if (n.gyaw == null) n.gyaw = n.yaw; n.gph = (n.gph ?? n.id * 1.7) + dt * (0.25 + Math.abs(n.sweep) * 0.4); n.yaw = n.gyaw + Math.sin(n.gph) * 0.45; if (n.patrol) { n.pwait -= dt; if (n.pwait <= 0) { n.pt = (n.pt + 1) % n.patrol.length; const t = n.patrol[n.pt]; n.pwait = 4 + this.rnd() * 6; if (!this.goto(n, t[0], t[1], t[2])) n.pwait = 5; } } }   // round the beat, a pause at each point
    } else if (n.st === 'a') {
      if (seen) return this.engage(n, seen, 0.35 + this.rnd() * 0.35);
      n.tA += dt;
      if (n.fix && !this.night) n.fix = false;
      const B = this.M.breaker;
      if (n.fix && !B) n.fix = false;
      if (n.fix && Math.hypot(n.x - B.x, n.z - B.z) < 1.5 && Math.abs(n.y - Math.floor(B.y / this.M.H) * this.M.H) < 0.5) { n.path = null; this.face(n, B.x, B.z, dt, 5); if ((n.fixT += dt) > 2) { this.night = false; n.fix = false; n.hold = true; this.ev({ e: 'power', on: true, by: n.id }); } }
      else if (n.ambush) {   // get behind something between the post and where the trouble came from, crouch, and watch that way
        n.ambush = false; const c = this.findCover(n, { hx: n.lk[0], hz: n.lk[1], hy: n.lk[2] + 1.6 }); if (c && this.goto(n, c.hx, c.hz, n.y)) n.waitLow = c.low;
      }
      else if (n.path) { this.walk(n, dt, 2.4); if (!n.path) n.crouch = !!n.waitLow; }
      else if (n.hold) this.face(n, n.lk[0], n.lk[1], dt, 3);
      else if (!n.path) { if (Math.hypot(n.lk[0] - n.x, n.lk[1] - n.z) > (n.fix ? 0.6 : 3)) { if (this.pfLeft-- > 0 && !this.goto(n, n.lk[0], n.lk[1], n.lk[2])) n.hold = true; } else n.hold = true; }   // no way there: stay and watch that way   // pfLeft: a few new routes a tick, the rest set off next tick
      else this.walk(n, dt, 2.2);
      if (n.tA > (n.fix ? 90 : n.defend ? 60 : 25)) { n.fix = false; n.st = 'g'; n.hold = false; n.crouch = false; this.goto(n, n.post[0], n.post[1], n.post[2]); }
    } else if (n.st === 'c') {
      if (n.exec) return this.tickExec(n, dt);
      if (n.shield) return this.tickShield(n, dt, seen, best);
      if (n.grab) return this.tickGrab(n, dt);
      // A ruthless suspect turns on a hostage once the firefight has gone on: he goes for one to hold as a shield, and only shoots
      // one if none can be reached (too far, or no way there)
      if (n.ruthless && n.fired >= n.execAfter) { const c = this.hostageNear(n); if (c) {
        const d = Math.hypot(c.x - n.x, c.z - n.z); n.cov = null; n.crouch = false; n.strafe = false; this.ev({ e: 'say', n: n.id, k: 'threat' }); this.ev({ e: 'say', n: c.id, k: 'plead' });
        if (d < 1.3) { this.seize(n, c); return; }
        if (d < 7 && this.goto(n, c.x, c.z, c.y)) { n.grab = { id: c.id, t: 5 }; return; }
        n.exec = { id: c.id, t: 1.4 + this.rnd() * 0.8 }; n.path = null; n.spd = 0; return; } }
      if (n.wantCover) { n.wantCover = false; const p = seen || this.players.get(n.tgt); const c = p && this.findCover(n, p); if (c && this.goto(n, c.hx, c.hz, n.y)) { n.cov = c; n.strafe = false; } }
      if (n.cov) return this.tickCover(n, dt, seen, best);
      if (seen) {
        n.tgt = seen.id; n.lost = 0; n.lk = [seen.hx, seen.hz, seen.y]; this.face(n, seen.hx, seen.hz, dt, 8); n.react -= dt;
        if (n.strafe) { if (!this.walk(n, dt, 1.9, true)) n.strafe = false; }
        else { n.path = null; n.spd = 0; if (n.react <= 0 && !(n.rl > 0)) { n.cool -= dt; if (n.cool <= 0) { this.npcFire(n, seen, best); n.burst--; if (n.burst > 0) n.cool = 0.16; else { n.burst = 2 + Math.floor(this.rnd() * 3); n.cool = 0.7 + this.rnd() * 0.7; if (this.rnd() < 0.4) this.sidestep(n, seen); } } } }
      } else {
        n.lost += dt; if (n.strafe) { n.strafe = false; n.path = null; }
        if (n.lost > 1.2 && n.defend) { if (!n.path && Math.hypot(n.post[0] - n.x, n.post[1] - n.z) > 5) this.goto(n, n.post[0], n.post[1], n.post[2]); if (n.path) this.walk(n, dt, 2.2); else { n.crouch = true; this.face(n, n.lk[0], n.lk[1], dt, 3); } }   // a defender falls back to his room and waits
        else if (n.lost > 1.2) { if (!n.path && Math.hypot(n.lk[0] - n.x, n.lk[1] - n.z) > 1.5 && this.pfLeft-- > 0) this.goto(n, n.lk[0], n.lk[1], n.lk[2]); this.walk(n, dt, 2.6); }
        if (n.lost > 12) { n.st = 'a'; n.tA = 0; n.hold = true; n.path = null; }
      }
    }
  }
  // PvP: a downed human terrorist gets the nearest free suspect (within 25 m, a floor either way) running over to get him back up.
  // Each terrorist can be revived MEDIC_MAX times a mission. A medic who sees SWAT drops it and fights; another may come.
  assignMedics() {
    for (const p of this.players.values()) {
      if (p.team !== 'tango' || p.bot) continue;
      const cur = p.medBy && this.npcs.find(n => n.id === p.medBy);
      if (!p.down) { if (cur && cur.medic === p.id) { cur.medic = null; cur.crouch = false; } p.medBy = null; continue; }
      if (cur && cur.medic === p.id && !DONE[cur.st] && cur.st !== 's' && cur.st !== 'k') continue;
      p.medBy = null; if ((p.revives || 0) >= Sim.MEDIC_MAX) continue;
      if ((p.medAsk = (p.medAsk || 0) - 1) > 0) continue; p.medAsk = 8;   // look for one about twice a second
      let best = null, bd = 25;
      for (const n of this.npcs) { if (n.kind !== 's' || DONE[n.st] || n.st === 's' || n.st === 'k' || n.medic || n.hvt || n.exec || n.stun > 0 || Math.abs(n.y - p.y) > 4) continue; const d = Math.hypot(n.x - p.hx, n.z - p.hz); if (d < bd) { bd = d; best = n; } }
      if (best && this.goto(best, p.hx, p.hz, p.y)) { best.medic = p.id; best.medT = 0; best.medRe = 1.5; best.cov = null; best.strafe = false; best.hold = false; p.medBy = best.id; this.ev({ e: 'say', n: best.id, k: 'medic' }); }
    }
  }
  tickMedic(n, dt) {
    const m = this.players.get(n.medic);
    if (!m || !m.down) { n.medic = null; n.crouch = false; return false; }
    for (const p of this.players.values()) { if (p.down || !p.has || p.team === 'tango') continue; const d = Math.hypot(p.hx - n.x, p.hy - n.y - 1.5, p.hz - n.z); if (d < 30 && this.sees(n, p, d)) { n.medic = null; m.medBy = null; n.crouch = false; n.path = null; return false; } }   // SWAT in sight: fight first
    const d = Math.hypot(n.x - m.hx, n.z - m.hz);
    if (d > 1.1 || Math.abs(n.y - m.y) > 0.8) {
      n.medT = 0; n.crouch = false; n.medRe -= dt;
      if (!n.path || n.medRe <= 0) { n.medRe = 1.5; if (!this.goto(n, m.hx, m.hz, m.y)) { n.medic = null; m.medBy = null; return false; } }
      this.walk(n, dt, 3.2); return true;
    }
    n.path = null; n.spd = 0; n.crouch = true; this.face(n, m.hx, m.hz, dt, 6);
    if ((n.medT += dt) >= Sim.MEDIC_TIME) { m.down = false; m.hp = 40; m.revives = (m.revives || 0) + 1; m.medBy = null; n.medic = null; n.crouch = false; n.st = 'a'; n.tA = 0; n.hold = false; n.lk = [m.hx, m.hz, m.y]; this.ev({ e: 'revive', p: m.id, by: n.id }); }
    return true;
  }
  // An unsecured hostage this suspect can see on the same floor, nearest first.
  hostageNear(n) {
    let best = null, bd = 8;
    for (const c of this.npcs) { if (c.kind !== 'c' || !(c.st === 'w' || c.st === 'y') || Math.abs(c.y - n.y) > 1) continue; const d = Math.hypot(c.x - n.x, c.z - n.z); if (d < bd && this.clear(n.x, this.eyeY(n), n.z, c.x, c.y + 0.8, c.z)) { bd = d; best = c; } }
    return best;
  }
  // ---- human shields (AI) ----
  // He runs to the hostage he picked; if she is gone, taken or out of reach in time, he gives up and fights on.
  tickGrab(n, dt) {
    const c = this.npcs.find(q => q.id === n.grab.id);
    if (!c || !(c.st === 'w' || c.st === 'y') || c.held || (n.grab.t -= dt) <= 0) { n.grab = null; n.path = null; n.execAfter = n.fired + 3; return; }
    if (Math.hypot(c.x - n.x, c.z - n.z) < 1.1 && Math.abs(c.y - n.y) < 0.8) { this.seize(n, c); return; }
    if (!n.path && !this.goto(n, c.x, c.z, c.y)) { n.grab = null; return; }
    this.walk(n, dt, 3.4);
  }
  seize(n, c) { n.grab = null; n.path = null; n.spd = 0; n.shield = c.id; n.shT = 0; n.retreatT = 0; c.held = 'n' + n.id; c.st = 'x'; this.ev({ e: 'say', n: c.id, k: 'plead' }); this.holdShield(n, c); }
  // the hostage is held just in front and a little to his left, as a terrorist player holds one: his head and gun side stay open
  holdShield(n, c) { const fx = Math.sin(n.yaw), fz = Math.cos(n.yaw); c.x = n.x + fx * 0.48 + fz * 0.14; c.z = n.z + fz * 0.48 - fx * 0.14; c.y = n.y; c.yaw = n.yaw; }
  unshield(n, why) { const c = this.npcs.find(q => q.id === n.shield); n.shield = 0; n.grab = null; n.execAfter = (n.fired || 0) + 6 + Math.floor(this.rnd() * 5); if (c) { c.held = 0; if (c.st === 'x') c.st = 'w'; this.ev({ e: 'say', n: c.id, k: 'plead' }); } }
  // Holding her, he faces you and fires his sidearm past her, a shot at a time, and backs away toward somewhere you are not.
  // Cornered (you within 3 m and nowhere left to back into) he turns on her: a second and a half to drop him, flash him or talk him down.
  tickShield(n, dt, seen, best) {
    const c = this.npcs.find(q => q.id === n.shield);
    if (!c || c.st === 'd' || c.st === 'u') { this.unshield(n); return; }
    if (n.exec) { this.tickExec(n, dt); if (c.st === 'd') this.unshield(n); else this.holdShield(n, c); return; }
    n.shT += dt;
    if (seen) {
      n.tgt = seen.id; n.lost = 0; n.lk = [seen.hx, seen.hz, seen.y]; this.face(n, seen.hx, seen.hz, dt, 6);
      if ((n.retreatT -= dt) <= 0) { n.retreatT = 1.6;
        const dx = n.x - seen.hx, dz = n.z - seen.hz, L = Math.hypot(dx, dz) || 1; let ok = false;
        for (const a of [0, 0.6, -0.6, 1.2, -1.2]) { const ca = Math.cos(a), sa = Math.sin(a), ux = (dx * ca - dz * sa) / L, uz = (dx * sa + dz * ca) / L;
          const path = findPath(this.level, n.x, n.z, n.y, n.x + ux * 2.5, n.z + uz * 2.5, n.y, false, undefined, this.doorOpen); if (path && path.length >= 2 && path.length <= 6) { n.path = path; n.pi = 1; ok = true; break; } }
        if (!ok) { n.path = null; if (best < 3 && n.shT > 2) { n.exec = { id: c.id, t: 1.5 + this.rnd() * 0.6 }; this.ev({ e: 'say', n: n.id, k: 'threat' }); } }
      }
      if (n.path) this.walk(n, dt, 1.0, true);
      if (n.react > 0) n.react -= dt; else if (!(n.rl > 0) && (n.cool -= dt) <= 0) { this.npcFire(n, seen, best + 3); n.cool = 0.9 + this.rnd() * 0.8; }   // aimed one-handed past her: less accurate
    } else { n.lost += dt; n.path = null; n.spd = 0; this.face(n, n.lk[0], n.lk[1], dt, 3); }
    this.holdShield(n, c);
  }
  // He has said what he will do: turn the rifle on the hostage. You have about a second and a half to drop him, flash him or make him give up.
  tickExec(n, dt) {
    const c = this.npcs.find(q => q.id === n.exec.id);
    if (!c || c.st === 'd' || c.st === 'u') { n.exec = null; return; }
    this.face(n, c.x, c.z, dt, 6); n.path = null; n.spd = 0;
    if ((n.exec.t -= dt) > 0) return;
    for (let i = 0; i < 2; i++) this.ev({ e: 'ns', n: n.id, to: [r2(c.x), r2(c.y + 0.7), r2(c.z)] });
    c.hp = 0; c.st = 'd'; c.byS = true; this.log.civExecuted++; this.ev({ e: 'hit', n: c.id, dead: true });
    n.exec = null; n.execAfter = n.fired + 6 + Math.floor(this.rnd() * 5); n.react = 0.3;
  }
  // Anyone may call it: the mission ends now and is scored on what has been done. Complete only if every bomb is safe and every hostage is accounted for.
  endMission(id, how = 'radio') {
    if (this.phase !== 'active' || !this.players.has(id) || this.M.training) return;
    if (this.pvp) { if (this.players.get(id).team === 'tango') return; return this.endPvp('tango', how === 'exit' ? 'SWAT WALKED OUT' : 'SWAT CALLED IT OFF'); }
    if (this.kh) { this.phase = 'ended'; this.report = this.khReport('KILL HOUSE ABANDONED'); this.ev({ e: 'end', result: this.report.result }); return; }
    const civ = this.npcs.filter(n => n.kind === 'c'), done = this.bombs.every(b => b.defused) && civ.every(n => n.st === 'u' || n.st === 'd');
    this.left = how; this.phase = 'ended'; this.report = this.score(done ? 'MISSION COMPLETE' : 'MISSION INCOMPLETE'); this.ev({ e: 'end', result: this.report.result });
  }
  npcFire(n, p, d) {
    n.fired = (n.fired || 0) + 1; if (n.mag === undefined) n.mag = n.hvt ? 15 : 30; if (--n.mag <= 0) n.rl = n.hvt ? 1.8 : 2.4;   // empty: a reload pause (and the animation)
    const hit = this.rnd() < Math.max(0.08, Math.min(0.5, 0.55 - 0.02 * d)), sp = hit ? 0 : 0.7;
    const to = [r2(p.hx + (this.rnd() - 0.5) * sp), r2(p.hy - 0.25 + (this.rnd() - 0.5) * sp), r2(p.hz + (this.rnd() - 0.5) * sp)];
    this.ev({ e: 'ns', n: n.id, to });
    if (hit) { const r = this.rnd(), part = r < 0.1 ? 'head' : r < 0.55 ? 'torso' : r < 0.65 ? 'armL' : r < 0.75 ? 'armR' : r < 0.875 ? 'legL' : 'legR';
      if (part !== 'legL' && part !== 'legR' && this.shieldStops(p, n.x, n.z)) { this.ev({ e: 'block', p: p.id, at: to }); return; }   // helmet and vest take the worst of it; limb hits hurt less but slow you or shake your aim
      this.hurt(p, part === 'head' ? 26 + this.rnd() * 8 : part === 'torso' ? 18 + this.rnd() * 10 : 12 + this.rnd() * 6, part); }
  }
  tick(dt) {
    for (const d of this.level.doors) if (d.sealed && this.doorOpen[d.id]) this.doorOpen[d.id] = false;   // whatever blew or forced it: it stays shut
    this.t += dt; if (this.M.race) this.raceT += dt; this.pfLeft = 3;
    if (this.phase !== 'active') return;
    if (this.wait > 0) { this.wait -= dt; const hs = [...this.players.values()].filter(p => !p.bot);
      if (this.wait <= 0 || hs.every(p => p.ready)) { this.wait = 0; this.ev({ e: 'go' }); } else return; }
    if (this.M.training) { if (this.gren.length || this.smokes.length) this.tickGrenades(dt); return this.tickTraining(dt); }
    this.timer -= dt; if (this.gren.length || this.smokes.length) this.tickGrenades(dt);
    if (this.M.race) this.tickRace();
    for (const p of this.players.values()) if (p.hold) this.carry(p);
    if (this.pvp) this.assignMedics();
    for (const n of this.npcs) if (n.kind === 's') this.tickSuspect(n, dt);
    this.tickLift(dt); this.tickBots(dt); this.tickDrones(dt);
    const sus = this.npcs.filter(n => n.kind === 's'), civ = this.npcs.filter(n => n.kind === 'c'), ps = [...this.players.values()];
    const tb = this.bombs.find(b => b.fuse !== undefined && !b.defused);   // the timed bomb: lit once a SWAT player is inside
    if (tb) { if (!tb.lit && this.runT > 2 && ps.some(p => p.team !== 'tango' && p.has && this.level.objective(p.hx, p.hz))) { tb.lit = true; this.ev({ e: 'fuse', s: Math.ceil(tb.fuse) }); }
      if (tb.lit && (tb.fuse -= dt) <= 0) { tb.fuse = 0; if (this.pvp) return this.endPvp('tango', 'VAULT BOMB DETONATED'); this.phase = 'ended'; this.report = this.score('DETONATION'); this.ev({ e: 'end', result: 'DETONATION' }); return; } }
    if (this.pvp) {
      const sw = ps.filter(p => p.team !== 'tango'), tg = ps.filter(p => p.team === 'tango'), objectives = civ.every(n => n.st === 'u' || n.st === 'd') && this.bombs.every(b => b.defused);
      if (sw.length && sw.every(p => p.down)) return this.endPvp('tango', 'SQUAD DOWN');
      if (objectives) return this.endPvp('swat', 'HOSTAGES AND BOMBS SECURED');
      if (tg.every(p => p.down) && sus.every(n => SECURED[n.st])) return this.endPvp('swat', 'ALL TERRORISTS DOWN');
      if (this.timer <= 0) return this.endPvp('tango', this.bombs.some(b => !b.defused) ? 'TIME UP - DETONATION' : 'TIME UP');
      return;
    }
    if (this.kh) {
      const kr = sus.every(n => n.st === 'd') ? 'KILL HOUSE CLEARED' : ps.length && ps.every(p => p.down) ? 'SQUAD DOWN' : this.timer <= 0 ? 'TIME UP' : null;
      if (kr) { this.phase = 'ended'; this.report = this.khReport(kr); this.ev({ e: 'end', result: kr }); }
      return;
    }
    let result = null;
    if (this.timer <= 0 && this.bombs.some(b => !b.defused)) result = 'DETONATION';
    else if (ps.length && ps.every(p => p.down)) result = 'SQUAD DOWN';
    else if (sus.every(n => SECURED[n.st]) && civ.every(n => n.st === 'u' || n.st === 'd') && this.bombs.every(b => b.defused)) result = 'MISSION COMPLETE';
    if (result) { this.phase = 'ended'; this.report = this.score(result); this.ev({ e: 'end', result }); return; }
    // walk out: once someone has been inside, every officer still standing at the front gate for 5 seconds ends the mission
    // a pose from the old map can arrive just after the start: positions only count once the squad has had 2 s to reach the spawn
    const EX = this.M.exit; this.runT = (this.runT || 0) + dt; if (this.runT > 2) for (const p of ps) if (p.has && this.level.objective(p.hx, p.hz)) p.entered = true;
    const up = ps.filter(p => !p.down && p.has && !p.bot), atGate = p => p.hx > EX.x0 && p.hx < EX.x1 && p.hz > EX.z0 && p.hz < EX.z1 && Math.abs(p.y - (EX.y || 0)) < 0.5;
    if (up.length && ps.some(p => p.entered && !p.bot) && up.every(atGate)) { if ((this.extractT += dt) >= 5) this.endMission(up[0].id, 'exit'); } else this.extractT = 0;
  }
  endPvp(winner, why) {
    this.phase = 'ended'; const result = (winner === 'swat' ? 'SWAT WIN' : 'TERRORISTS WIN') + ': ' + why;
    const ps = [...this.players.values()], sus = this.npcs.filter(n => n.kind === 's'), civ = this.npcs.filter(n => n.kind === 'c'), names = t => ps.filter(p => (p.team === 'tango') === t).map(p => p.name + (p.down ? ' (down)' : '')).join(', ') || '-';
    this.report = { result, winner, pvp: true, time: Math.round(this.M.time - this.timer), grade: '-', total: 0, lines: [
      ['Why: ' + why.toLowerCase(), null],
      ['Hostages secured ' + civ.filter(n => n.st === 'u').length + '/' + civ.length + (civ.some(n => n.st === 'd') ? ', ' + civ.filter(n => n.st === 'd').length + ' killed' : ''), null],
      ['Bombs defused ' + this.bombs.filter(b => b.defused).length + '/' + this.bombs.length, null],
      ['AI crew down or arrested ' + sus.filter(n => SECURED[n.st]).length + '/' + sus.length, null],
      ['SWAT: ' + names(false), null], ['Terrorists: ' + names(true), null]] };
    this.ev({ e: 'end', result });
  }
  // the Medic's riot shield faces where his off hand points; it stops a shot from within 65 degrees of that (legs stay open)
  shieldStops(p, fx, fz) {
    const q = Array.isArray(p.l) ? p.l : p.h; if (!p.sh || !Array.isArray(q)) return false; const [, , , x, y, z, w] = q;
    const nx = -(2 * (x * z + y * w)), nz = -(1 - 2 * (x * x + y * y)), nl = Math.hypot(nx, nz), tx = fx - p.hx, tz = fz - p.hz, tl = Math.hypot(tx, tz);
    return nl > 0.2 && tl > 0.01 && (nx * tx + nz * tz) / (nl * tl) > Math.cos(65 * Math.PI / 180);
  }
  // The Breacher's ram (the sledgehammer before q295; still 'smash'): any door that is not a lift or a padlocked container comes off its hinges (and stays off), a breach
  // window bursts. Loud.
  smash(id, did) {
    const p = this.players.get(id), d = this.level.doors[did]; if (!p || p.down || p.role !== 'breacher' || p.team === 'tango' || !d || this.doorOpen[did] || this.phase !== 'active' || !this.near(p, d.cx, d.y, d.cz, 2.4) || this.t - (p.lastSm || -9) < 0.6) return;
    if (d.lift !== undefined || d.pad !== undefined || (d.sealed && !d.panel)) return; p.lastSm = this.t;
    if (d.win) return this.shatter(did, p);
    if (this.doorTrap[did]) this.trip(did, p); this.doorLocked[did] = false; this.doorOpen[did] = 2; (this.broken = this.broken || [])[did] = true;
    this.ev({ e: 'smash', d: did, p: id }); this.noise(d.cx, d.cz, 22, p);
  }
  // The suspects shoot at a Technician's drone they can see (armed, not given up, 18 m at most, a clear line): a shot from each
  // every 0.7 s or so, about a third of them hit, and DRONE_HP hits bring it down. A drone over a guard also puts him on alert.
  tickDrones(dt) {
    if ((this.drT = (this.drT || 0) + dt) < 0.25) return; const step = this.drT; this.drT = 0;
    for (const p of this.players.values()) {
      const D = p.dr; if (!D || p.team === 'tango') continue;
      for (const n of this.npcs) {
        if (n.kind !== 's' || !n.armed || DONE[n.st] || n.st === 's' || n.st === 'k' || n.stun > 0 || n.held) continue;
        const ey = this.eyeY(n), d = Math.hypot(D[0] - n.x, D[1] - ey, D[2] - n.z); if (d > 18 || !this.clear(n.x, ey, n.z, D[0], D[1], D[2], true)) { n.drAim = 0; continue; }
        if (n.st === 'g' && d < 9) n.st = 'a';
        if ((n.drAim = (n.drAim || 0) + step) < 0.7 + this.rnd() * 0.4) continue; n.drAim = 0;
        n.yaw = Math.atan2(D[0] - n.x, D[2] - n.z); const hit = this.rnd() < 0.34, sp = hit ? 0 : 0.6;
        this.ev({ e: 'ns', n: n.id, to: [r2(D[0] + (this.rnd() - 0.5) * sp), r2(D[1] + (this.rnd() - 0.5) * sp), r2(D[2] + (this.rnd() - 0.5) * sp)] });
        if (hit && (p.drHp = (p.drHp ?? Sim.DRONE_HP) - 1) <= 0) { p.drLost = true; this.ev({ e: 'ddown', p: p.id, at: D.map(r2) }); p.dr = null; break; }
      }
    }
  }
  // KILL HOUSE result: the run time (from the moment everyone had loaded), plus the hostage penalty. ms is set only for a clear.
  khReport(result) {
    const run = Math.max(0, this.M.time - this.timer), hits = this.log.civHit, pen = hits * Sim.KH_PENALTY, clear = result === 'KILL HOUSE CLEARED';
    const sus = this.npcs.filter(n => n.kind === 's'), humans = [...this.players.values()].filter(p => !p.bot);
    const lines = [['Suspects killed ' + sus.filter(n => n.st === 'd').length + '/' + sus.length, null], ['Run time ' + fmtT(run), null]];
    if (hits) lines.push(['Hostages shot x' + hits + '  (+' + pen + ' s)', null]);
    if (clear) lines.push(['Final time ' + fmtT(run + pen), null]);
    lines.push(['Squad: ' + humans.map(p => p.name).join(', '), null]);
    return { result, kh: true, map: this.mapId, ms: clear ? Math.round((run + pen) * 1000) : 0, names: humans.map(p => p.name), time: Math.round(run + pen), grade: '-', total: 0, lines };
  }
  // q240: Expert: an officer who goes down stays down (SWAT; AI suspects still get their PvP terrorists up)
  noRevive() { return this.diff === 'expert' && !this.M.training; }
  // penalties halved on 23 Nov 2026 (players were getting F more often than not)
  score(result) {
    const L = this.log, sus = this.npcs.filter(n => n.kind === 's'), civ = this.npcs.filter(n => n.kind === 'c');
    const arrested = sus.filter(n => n.st === 'u' || n.st === 'j').length, killed = sus.filter(n => n.st === 'd' && n.just).length, secured = civ.filter(n => n.st === 'u').length, defused = this.bombs.filter(b => b.defused).length;
    const hvt = sus.find(n => n.hvt), AR = hvt ? 20 : 30;
    const lines = [
      ['Bombs defused ' + defused + '/' + this.bombs.length, 15 * defused],
      ['Hostages secured ' + secured + '/' + civ.length, Math.round(25 * secured / civ.length)],
      ['Suspects arrested ' + arrested + '/' + sus.length, Math.round(AR * arrested / sus.length)],
      ['Suspects killed (justified) ' + killed, Math.round(15 * killed / sus.length)],
      ['Officers down ' + L.downs, L.downs ? -Math.round(3.5 * L.downs) : 15],
    ];
    const hvts = sus.filter(n => n.hvt), nm = n => hvts.length > 1 && this.M.hvts ? ' (' + this.M.hvts[n.hvi].name.toLowerCase() + ')' : '';
    for (const h of hvts) lines.push(h.st === 'u' || h.st === 'j' ? ['High-value target arrested' + nm(h), hvts.length > 1 ? 6 : 10] : h.st === 'd' ? ['High-value target killed' + nm(h), hvts.length > 1 ? -2 : -3] : ['High-value target at large' + nm(h), 0]);
    if (L.unauth) lines.push(['Unauthorised use of force x' + L.unauth, -5 * L.unauth]);
    if (L.execution) lines.push(['Shot a surrendered suspect x' + L.execution, -10 * L.execution]);
    if (L.civHit) lines.push(['Civilian shot x' + L.civHit, -Math.round(7.5 * L.civHit)]);
    if (L.civKilled) lines.push(['Civilian killed x' + L.civKilled, -Math.round(7.5 * L.civKilled)]);
    if (L.civExecuted) lines.push(['Hostage killed by a suspect x' + L.civExecuted, -5 * L.civExecuted]);
    if (L.ff) lines.push(['Friendly fire x' + L.ff, -Math.round(2.5 * L.ff)]);
    if (L.civStruck) lines.push(['Hostage struck x' + L.civStruck, -2 * L.civStruck]);
    const loose = sus.filter(n => !SECURED[n.st]).length, unsafe = this.bombs.length - defused, left = civ.filter(n => n.st === 'w' || n.st === 'y').length;
    if (this.left) lines.push([(this.left === 'exit' ? 'Walked out' : 'Ended by radio') + (loose ? ', ' + loose + ' suspect' + (loose > 1 ? 's' : '') + ' unaccounted for' : '') + (left ? ', ' + left + ' hostage' + (left > 1 ? 's' : '') + ' left inside' : '') + (unsafe ? ', ' + unsafe + ' bomb' + (unsafe > 1 ? 's' : '') + ' live' : ''), null]);
    // q240: the difficulty, and Expert's bonus (within the caps below)
    lines.push(this.diff === 'expert' ? ['Expert difficulty', 5] : ['Difficulty: ' + (this.diff === 'beginner' ? 'Beginner' : 'Casual'), null]);
    // the caps are lines of their own, so the lines always add up to the score shown
    const raw = lines.reduce((s, l) => s + (l[1] || 0), 0);
    if (result !== 'MISSION COMPLETE' && raw > 49) lines.push(['Mission incomplete: capped at 49', 49 - raw]);
    else if (raw > 100) lines.push(['Capped at 100', 100 - raw]);
    const total = Math.max(0, lines.reduce((s, l) => s + (l[1] || 0), 0));
    const grade = total >= 90 ? 'A' : total >= 80 ? 'B' : total >= 70 ? 'C' : total >= 60 ? 'D' : 'F';
    return { result, lines, total, grade, map: this.mapId, diff: this.diff, time: Math.round(this.M.time - this.timer) };
  }
  snapshot() {
    const P = [...this.players.values()].map(p => [p.id, p.name, p.slot, Math.round(p.hp), p.down ? 1 : 0, p.h, p.l, p.r, p.g, p.w | (p.med ? 64 : 0) | (p.fl << 7) | (p.sm << 9) | (p.team === 'tango' ? 2048 : 0) | (p.hold ? 4096 : 0) | ((p.locks || 0) & 3) << 13 | ((p.traps || 0) & 3) << 15 | (p.bot ? 1 << 17 | p.bot.st << 18 : 0) | (ROLES.indexOf(p.role) + 1) << 22 | Math.min(7, p.bag ?? Sim.MEDIC_BAG) << 25, p.bot ? Math.round(this.t * 1000) : p.ts, p.pp || null]);
    const N = this.npcs.map(n => [n.id, r2(n.x), r2(n.y), r2(n.z), r2(n.yaw), n.stun > 0 && (n.st === 'a' || n.st === 'g' || n.st === 'c') ? 'z' : n.st === 'c' && n.crouch ? 'h' : n.st, (n.kind === 's' && n.armed ? 1 : 0) | (n.crouch && n.st !== 'c' ? 2 : 0) | (n.rl > 0 ? 4 : 0) | (n.medic && n.medT > 0 ? 8 : 0)]);   // flags: armed, crouched, reloading, working on someone
    const E = this.events; this.events = [];
    const s = { t: 's', X: this.extractT > 0 ? Math.ceil(5 - this.extractT) : 0, ph: this.phase, tm: Math.ceil(this.timer), P, N, D: this.doorOpen.map((o, i) => this.broken && this.broken[i] ? 2 : o ? 1 : 0).join(''), L: this.doorLocked.map(o => o ? 1 : 0).join(''), pw: this.night ? 0 : 1, T: this.doorTrap.join(''), G: this.gren.map(g => [g.k === 'flash' ? 0 : 1, r2(g.x), r2(g.y), r2(g.z)]), SM: this.smokes.map(s => [r2(s.x), r2(s.y), r2(s.z), Math.round(s.t * 10) / 10]), B: this.bombs.map(b => [b.cut.map(c => c ? 1 : 0).join(''), b.defused ? 1 : 0, b.n, b.fuse === undefined ? -1 : b.lit ? Math.ceil(b.fuse) : -2]), E };
    if (this.report) s.R = this.report;
    if (this.wait > 0) { const hs = [...this.players.values()].filter(p => !p.bot); s.W = [hs.filter(p => p.ready).length, hs.length, Math.ceil(this.wait)]; }
    if (this.kh) s.K = 1;
    { const DR = [...this.players.values()].filter(p => p.dr).map(p => [p.id, ...p.dr]); if (DR.length) s.DR = DR; }
    if (this.M.race) s.RT = Math.round(this.raceT * 100) / 100;
    if (this.M.training) s.TP = this.todPick;
    s.DF = this.M.training ? this.diffPick : this.diff;
    if (this.targets && this.M.training) { s.TG = this.targets.map(t => [t.up, r2(t.x), t.hostile ? 1 : 0]); const H = this.house; s.HS = [H.on ? 1 : 0, Math.round(H.t * 10) / 10, H.best, H.last, H.ns]; s.TS = [...this.players.values()].map(p => [p.id, p.tr ? p.tr.hits : 0, p.tr ? p.tr.shots : 0, p.tr ? p.tr.ns : 0]); s.NM = this.nextMap; s.WP = this.wxPick; s.KH = this.khPick ? 1 : 0; }
    return s;
  }
}
Object.assign(Sim.prototype, BotMixin);   // SWAT bots: core/bots.js
Sim.KH_PENALTY = 10; Sim.BUTT_STUN = 2.2; Sim.MEDIC_BAG = 4; Sim.ARMOUR = 0.4; Sim.DRONE_HP = 3; Sim.PELLETS = 8; Sim.SG_STUN = 3; Sim.SG_SURRENDER = 0.45;
Sim.MEDIC_MAX = 3; Sim.MEDIC_TIME = 4;   // PvP: AI suspects revive a downed human terrorist up to 3 times a mission, 4 s each
Sim.RUN_FOR_COVER = 0.25;   // the share of suspects who run for cover when a fight starts (or when flanked); the rest stand and fight

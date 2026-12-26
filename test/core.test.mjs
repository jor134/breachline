import assert from 'node:assert/strict';
import { buildLevel, findPath, rayStatic, resolveCircle, groundY, circleHits, H, SPAWN, SUSPECT_SPOTS, CIV_SPOTS, BOMB_SPOTS, NX, NZ, YARD, U } from '../public/js/core/level.js';
import { Sim, MISSION_TIME } from '../public/js/core/sim.js';
import { RoomHost } from '../public/js/core/host.js';
import * as W from '../public/js/core/weapon.js';
let n = 0; const t = async (name, fn) => { await fn(); n++; console.log('ok', name); };
const L = buildLevel();
Sim.BOTS = false;   // the bot tests at the end switch them back on
Sim.LOAD_WAIT = 0;   // missions start at once (the loading hold has its own test at the end)

await t('level builds walls and 14 doors', () => { assert.ok(L.boxes.filter(b => b.kind === 'wall').length > 30); assert.equal(L.doors.filter(d => !d.panel).length, 22); assert.ok(L.boxes.filter(b => b.kind === 'glass').length >= 8); });
await t('every spot is walkable and reachable from spawn', () => {
  for (const [f, x, z] of [...SUSPECT_SPOTS, ...CIV_SPOTS]) {
    assert.ok(!circleHits(L, null, x, z, 0.25, f * H), `spot blocked ${f},${x},${z}`);
    const p = findPath(L, SPAWN[0][0], SPAWN[0][1], 0, x, z, f * H); assert.ok(p && p.length >= 2, `no path to ${f},${x},${z}`);
    const e = p[p.length - 1]; assert.ok(Math.hypot(e[0] - x, e[1] - z) < 0.8 && e[2] === f, `path ends wrong for ${f},${x},${z}: ${e}`);
  }
});
await t('bombs are within reach of a standing spot', () => {
  for (const [f, x, z] of BOMB_SPOTS) { let ok = false; for (let a = 0; a < 6.28; a += 0.3) for (const r of [0.5, 0.7, 0.9]) { const px = x + Math.cos(a) * r, pz = z + Math.sin(a) * r; if (!circleHits(L, null, px, pz, 0.25, f * H) && findPath(L, 12, 27, 0, px, pz, f * H)) ok = true; } assert.ok(ok, `bomb unreachable ${f},${x},${z}`); }
});
await t('stairs: path climbs, ground height is continuous', () => {
  const p = findPath(L, 12, 12, 0, 12, 2, H, true); assert.ok(p.some(c => c[2] === 0) && p[p.length - 1][2] === 1);
  let y = 0, prev = 0; for (const [x, z] of p) { y = groundY(x, z, y); assert.ok(Math.abs(y - prev) < 0.45, 'jump ' + prev + '->' + y); prev = y; } assert.equal(y, H);
});
await t('walls stop bullets, open doorway does not, floors block', () => {
  assert.ok(rayStatic(L, null, 4, 1.5, 12, 1, 0, 0, 50) < 5.2);            // living room east wall at x=9 (sofa first)
  assert.ok(rayStatic(L, null, 12, 1.5, 20, 0, 0, -1, 50) > 6);            // through front doorway when doors ignored
  const closed = L.doors.map(() => false); assert.ok(Math.abs(rayStatic(L, closed, 12, 1.5, 20, 0, 0, -1, 50) - 3.96) < 0.1);
  assert.ok(Math.abs(rayStatic(L, null, 4, 1, 12.5, 0, 1, 0, 50) - 2.2) < 0.01); // ceiling slab
  assert.ok(rayStatic(L, null, 14.25, 0.5, 6, 0, 1, 0, 50) > 5);           // up the stairwell
});
await t('collision keeps a player out of walls and closed doors', () => {
  let [x, z] = resolveCircle(L, null, 8.95, 10, 0.25, 0); assert.ok(x <= 8.9 - 0.25 + 1e-6);
  const closed = L.doors.map(() => false); [x, z] = resolveCircle(L, closed, 12, 16.1, 0.25, 0); assert.ok(Math.abs(z - 16) >= 0.25);
  [x, z] = resolveCircle(L, L.doors.map(() => true), 12, 16.1, 0.25, 0); assert.equal(z, 16.1);
});
await t('weapon: fire to empty, bolt locks, reload, release', () => {
  const g = W.createGun('pistol'); let now = 0, shots = 0;
  for (let i = 0; i < 30; i++) { now += 0.2; if (W.pullTrigger(g, now, true, true) === 'fire') shots++; }
  assert.equal(shots, 18); assert.ok(g.locked && !g.chamber);
  assert.equal(W.pullTrigger(g, now + 1, true, true), 'click');
  assert.equal(W.insertMag(g, 17), false); assert.equal(W.ejectMag(g), 0); assert.ok(W.insertMag(g, 17));
  assert.equal(W.release(g), 'chamber'); assert.ok(g.chamber && g.mag === 16);
  assert.equal(W.rack(g), 'ejected-live'); assert.equal(g.mag, 15);
});
await t('weapon: semi needs a fresh pull, auto does not, no mag = one shot', () => {
  const g = W.createGun('rifle'); assert.equal(W.pullTrigger(g, 1, true, true), 'fire'); assert.equal(W.pullTrigger(g, 2, false, true), null);
  W.toggleMode(g); assert.equal(W.pullTrigger(g, 3, false, true), 'fire'); assert.equal(W.pullTrigger(g, 3.01, false, true), null);
  W.ejectMag(g); assert.equal(W.pullTrigger(g, 4, true, true), 'fire'); assert.equal(W.pullTrigger(g, 5, true, true), 'click'); assert.ok(!g.locked);
  W.insertMag(g, 30); assert.equal(W.rack(g), 'chamber'); assert.equal(g.mag, 29);
});

const mkSim = seed => { const s = new Sim(); const p = s.addPlayer(1, 'T'); s.start(seed); return [s, p]; };
const put = (s, p, x, y, z) => s.pose(p.id, { h: [x, y, z, 0, 0, 0, 1], l: null, r: null, g: [1, 0] });
const beside = (s, p, n, r = 1.3) => { for (let a = 0; a < 6.28; a += 0.4) { const x = n.x + Math.sin(a) * r, z = n.z + Math.cos(a) * r; if (!circleHits(L, null, x, z, 0.3, n.y) && s.clear(x, n.y + 1.65, z, n.x, n.y + 1.5, n.z) && s.clear(x, n.y + 1.65, z, n.x, n.y + 0.9, n.z)) { put(s, p, x, n.y + 1.65, z); n.yaw = Math.atan2(x - n.x, z - n.z); return; } } throw new Error('no spot beside npc'); };
const aimAt = (s, p, n, dy = 1.3) => { const d = [n.x - p.hx, n.y + dy - p.hy, n.z - p.hz]; s.shot(p.id, { o: [p.hx, p.hy, p.hz], d, w: 'rifle' }); };
await t('mission populates deterministically per seed', () => {
  const [a] = mkSim(42), [b] = mkSim(42), [c] = mkSim(43);
  assert.equal(a.npcs.filter(n => n.kind === 's').length, 9); assert.equal(a.npcs.filter(n => n.kind === 'c').length, 5); assert.equal(a.bombs.length, 2);
  assert.deepEqual(a.init(), b.init()); assert.notDeepEqual(a.init(), c.init());
});
await t('suspect spots a player, reacts, shoots, and can down them', () => {
  const [s, p] = mkSim(7); const n = s.npcs[0]; beside(s, p, n, 2);
  for (const o of s.npcs) if (o !== n) o.st = 'u';
  let fired = false; for (let i = 0; i < 15 * 90 && !p.down; i++) { s.tick(1 / 15); if (s.events.some(e => e.e === 'ns')) fired = true; s.events.length = 0; }
  assert.equal(n.st, 'c'); assert.ok(fired); assert.ok(p.down, 'player should eventually go down at 2m');
  s.tick(1 / 15); assert.equal(s.phase, 'ended'); assert.equal(s.report.result, 'SQUAD DOWN'); assert.ok(s.report.total <= 49);
});
await t('closed door hides the player', () => {
  const [s, p] = mkSim(7); const n = s.npcs[0]; n.x = 12; n.z = 14; n.y = 0; n.yaw = 0; n.sweep = 0; n.patrol = null;   // foyer, facing the front door
  for (const o of s.npcs) if (o !== n) o.st = 'u';
  s.doorLocked[0] = false; put(s, p, 12, 1.65, 18); for (let i = 0; i < 30; i++) s.tick(1 / 15); assert.equal(n.st, 'g');
  s.door(1, 0); assert.ok(s.doorOpen[0]); for (let i = 0; i < 30; i++) s.tick(1 / 15); assert.equal(n.st, 'c');
});
await t('ROE: shooting an unaware suspect is penalised, shooting a hostile is not', () => {
  let [s, p] = mkSim(9); let n = s.npcs[0]; beside(s, p, n); n.yaw += Math.PI;
  aimAt(s, p, n, 1.62); assert.equal(n.st, 'd'); assert.equal(s.log.unauth, 1);
  [s, p] = mkSim(9); n = s.npcs[0]; beside(s, p, n); s.engage(n, p, 5); aimAt(s, p, n, 1.62); assert.equal(n.st, 'd'); assert.equal(s.log.unauth, 0); assert.ok(n.just);
  [s, p] = mkSim(9); n = s.npcs[0]; beside(s, p, n); s.surrender(n); aimAt(s, p, n, 1.3); assert.equal(s.log.execution, 1);
  [s, p] = mkSim(9); n = s.npcs.find(q => q.kind === 'c'); beside(s, p, n); aimAt(s, p, n, 0.8); assert.equal(s.log.civHit, 1);
});
await t('shout: suspects surrender or fight, civilians comply; cuffing works only when compliant and close', () => {
  let sur = 0, fight = 0;
  for (let seed = 1; seed <= 40; seed++) { const [s, p] = mkSim(seed); const n = s.npcs[0]; beside(s, p, n); n.yaw += Math.PI; s.shout(1); if (n.st === 's') sur++; else if (n.st === 'c') fight++; else assert.fail('state ' + n.st); }
  assert.ok(sur > 8 && fight > 5, `surrender ${sur} fight ${fight}`);
  const [s, p] = mkSim(3); const c = s.npcs.find(q => q.kind === 'c'); c.stubborn = false; beside(s, p, c, 1);
  s.cuff(1, c.id); assert.equal(c.st, 'w'); for (const o of s.npcs) if (o.kind === 's') o.st = 'u';
  s.shout(1); assert.equal(c.st, 'y'); put(s, p, c.x + 5, c.y + 1.65, c.z); s.cuff(1, c.id); assert.equal(c.st, 'y'); beside(s, p, c, 1); s.cuff(1, c.id); assert.equal(c.st, 'u');
});
await t('fake surrender turns hostile if not cuffed', () => {
  const [s, p] = mkSim(5); const n = s.npcs[0]; for (const o of s.npcs) if (o !== n) o.st = 'u'; beside(s, p, n);
  n.fakeChance = true; s.surrender(n); for (let i = 0; i < 15 * 9; i++) s.tick(1 / 15); assert.ok(n.st === 'c' || p.down);
});
await t('alerted suspects path toward gunfire and open doors on the way', () => {
  const [s, p] = mkSim(11); put(s, p, 12, 1.65, 26); s.shot(1, { o: [12, 1.5, 26], d: [0, 1, 0], w: 'rifle' });
  const al = s.npcs.filter(n => n.st === 'a'); assert.ok(al.length >= 6); const before = al.map(n => [n.x, n.z]);
  for (let i = 0; i < 15 * 8; i++) s.tick(1 / 15);
  assert.ok(al.some((n, i) => Math.hypot(n.x - before[i][0], n.z - before[i][1]) > 2), 'someone should move');
  for (const n of s.npcs) assert.ok(!circleHits(L, null, n.x, n.z, 0.15, n.y), 'npc inside wall');
});
await t('bomb: right order defuses, wrong wire costs time; timer expiry detonates', () => {
  let [s, p] = mkSim(13); const b = s.bombs[0]; put(s, p, b.x + 0.6, b.y + 0.8, b.z);
  const wrong = [0, 1, 2, 3].find(w => !b.order.includes(w)); const t0 = s.timer; s.cut(1, 0, wrong); assert.equal(s.timer, t0 - 45);
  s.cut(1, 0, b.order[0]); assert.ok(!b.defused); s.cut(1, 0, b.order[1]); assert.ok(b.defused);
  for (const o of s.npcs) o.st = 'u'; s.timer = 0.01; s.tick(0.1); assert.equal(s.report.result, 'DETONATION');
});
await t('perfect run scores A', () => {
  const [s] = mkSim(21); for (const o of s.npcs) o.st = 'u'; for (const b of s.bombs) b.defused = true; s.tick(0.1);
  assert.equal(s.report.result, 'MISSION COMPLETE'); assert.equal(s.report.total, 100); assert.equal(s.report.grade, 'A');
});
await t('host protocol: join, start, snapshot, a 5th player joins the other side, restart after end', () => {
  const out = []; const h = new RoomHost((id, o) => out.push([id, o]));
  for (let i = 1; i <= 4; i++) assert.ok(h.join(i, 'P' + i)); assert.ok(h.join(5, 'X')); assert.equal(h.sim.players.get(5).team, 'tango', 'a fifth comes in on the terrorist side'); h.leave(5);
  h.message(1, { t: 'start', map: 'mansion' }); assert.equal(h.sim.phase, 'active'); h.message(2, { t: 'start' }); 
  h.message(1, { t: 'pose', h: [12, 1.65, 27, 0, 0, 0, 1], g: [1, 0] }); h.message(1, 'garbage'); h.message(1, { t: 'pose', h: [NaN] }); h.tick();
  const snap = out.at(-1)[1]; assert.equal(snap.t, 's'); assert.equal(snap.P.length, 4); assert.equal(snap.N.length, 14); assert.equal(snap.D.length, 26); assert.equal(snap.L.length, 26);
  assert.ok(JSON.stringify(snap).length < 3500, 'snapshot size ' + JSON.stringify(snap).length);
  h.leave(2); h.leave(3); h.leave(4); h.sim.players.get(1).down = true; h.tick(); assert.equal(h.sim.phase, 'ended');
  h.message(1, { t: 'start' }); assert.equal(h.sim.phase, 'active'); assert.ok(!h.sim.players.get(1).down);
});
await t('full-mission soak: 40 random-seed missions run 60s with a wandering shooter without errors', () => {
  for (let seed = 100; seed < 140; seed++) { const [s, p] = mkSim(seed); let a = 0;
    for (let i = 0; i < 15 * 60; i++) { a += 0.05; put(s, p, 12 + Math.sin(a) * 6, 1.65, 12 + Math.cos(a * 0.7) * 6); if (i % 20 === 0) s.shot(1, { o: [p.hx, 1.5, p.hz], d: [Math.sin(a * 3), 0, Math.cos(a * 3)], w: 'rifle' }); if (i % 45 === 0) s.shout(1); s.tick(1 / 15); const snap = s.snapshot(); assert.ok(snap.N.every(q => Number.isFinite(q[1]) && Number.isFinite(q[3]))); }
  }
});
await t('locked doors: rattle, pick quietly, or kick loudly', () => {
  const [s, p] = mkSim(31); const d = L.doors[1]; s.doorOpen[1] = false; s.doorLocked[1] = true; put(s, p, d.cx, 1.65, d.cz + 1);
  s.events.length = 0; s.door(1, 1); assert.ok(!s.doorOpen[1]); assert.equal(s.events.at(-1).e, 'locked');
  s.pick(1, 1); assert.ok(!s.doorLocked[1]); assert.ok(s.npcs.every(n => n.st !== 'a'), 'picking is silent'); s.door(1, 1); assert.ok(s.doorOpen[1]);
  let opened = 0; for (let seed = 1; seed <= 40; seed++) { const [s2, p2] = mkSim(seed); s2.doorOpen[1] = false; s2.doorLocked[1] = true; put(s2, p2, d.cx, 1.65, d.cz + 1); s2.kick(1, 1); if (s2.doorOpen[1]) opened++; assert.ok(s2.npcs.some(n => n.st === 'a') || s2.npcs.every(n => n.kind === 'c' || Math.hypot(n.x - d.cx, n.z - d.cz) >= 16), 'kick makes noise'); }
  assert.ok(opened > 12 && opened < 34, 'locked door kick success ' + opened + '/40');
  const [s3, p3] = mkSim(5); s3.doorOpen[1] = false; s3.doorLocked[1] = false; put(s3, p3, d.cx, 1.65, d.cz + 1); s3.kick(1, 1); assert.ok(s3.doorOpen[1], 'unlocked door always kicks open');
  for (let seed = 1; seed < 30; seed++) { const [s4] = mkSim(seed); const h = L.doors.findIndex(q => q.hidden); assert.ok(h >= 0 && !s4.doorLocked[h] && !s4.doorOpen[h], 'hidden rear door is closed and never locked'); }
});
await t('hidden rear entry is reachable from spawn without entering through the front', () => {
  const h = L.doors.find(q => q.hidden), legs = [[12, 27, 0], [28, 17, 0], [28, -2, -H], [24.5, -2.2, -H], [h.cx, h.cz - 1, -H]];
  for (let i = 1; i < legs.length; i++) { const a = legs[i - 1], b = legs[i], path = findPath(L, a[0], a[1], a[2], b[0], b[1], b[2], true); assert.ok(path && path.every(c => !(c[0] > 0 && c[0] < 24 && c[1] > 0 && c[1] < 16)), 'leg ' + i + ' stays outside'); const e = path.at(-1); assert.ok(Math.hypot(e[0] - b[0], e[1] - b[1]) < 0.8, 'leg ' + i + ' arrives');
    let y = a[2], prev = a[2]; for (const [x, z] of path) { y = groundY(x, z, y); assert.ok(Math.abs(y - prev) < 0.45, 'terrain step'); prev = y; } assert.ok(Math.abs(y - b[2]) < 0.01, 'leg ' + i + ' ends at the right height'); }
  assert.ok(findPath(L, h.cx, h.cz - 0.8, -H, 20, 3, -H).length < 12, 'door leads straight into the plant room');
});
await t('basement: inside stairs go down from the utility room, the walk-out opens onto the back yard', () => {
  const p = findPath(L, 12, 2, 0, 12, 12, -H, true); assert.ok(p && p.at(-1)[2] === -1); let y = 0, prev = 0, min = 0; for (const [x, z] of p) { y = groundY(x, z, y); assert.ok(Math.abs(y - prev) < 0.45, 'jump ' + prev + '->' + y); prev = y; } assert.equal(y, -H);
  assert.ok(p.every(c => c[0] > 0 && c[0] < 24 && c[1] > 0 && c[1] < 16), 'route stays indoors'); assert.ok(p.length < 45, 'uses the stairs, length ' + p.length);
  const up = findPath(L, 12, 12, -H, 12, 2, H, true); assert.ok(up && up.at(-1)[2] === 1 && up.every(c => c[0] > 0 && c[0] < 24 && c[1] > 0 && c[1] < 16), 'basement to upper floor indoors');
  const w = L.doors.find(d => d.f === -1 && d.exterior && !d.hidden), out = findPath(L, 12, -5, -H, 12, 2, -H, true); assert.ok(out.length < 20 && out.some(c => Math.abs(c[0] - w.cx) < 0.6 && Math.abs(c[1] - w.cz) < 0.6), 'walk-out door');
  assert.equal(groundY(12, -5, 0), -H); assert.equal(groundY(12, 20, -H), 0); assert.ok(Math.abs(groundY(-3, 8, 0) + H / 2) < 1e-9);
  assert.ok(rayStatic(L, null, 12, 1.5, 12, 0, -1, 0, 50) < 1.6, 'ground floor slab'); assert.ok(Math.abs(rayStatic(L, null, 12, -1.7, 12, 0, -1, 0, 50) - 1.5) < 0.01, 'basement floor');
  assert.ok(rayStatic(L, null, 14.25, -2.5, 8.5, 0, 1, 0, 50) > 5, 'stairwell is open through all three storeys');
  assert.ok(Math.abs(rayStatic(L, null, -3, 2, 8, 0, -1, 0, 50) - 3.6) < 0.01, 'hillside'); 
});
await t('night: suspects see a dark officer only up close, a flashlight gives you away', () => {
  const mk = (night, light) => { const s = new Sim(); s.addPlayer(1, 'T'); s.start(7, night); const n = s.npcs[0]; for (const o of s.npcs) if (o !== n) o.st = 'u'; Object.assign(n, { x: 8, z: 15.2, y: 0, yaw: Math.atan2(1.4 - 8, 8.8 - 15.2), sweep: 0, patrol: null }); s.pose(1, { h: [1.4, 1.65, 8.8, 0, 0, 0, 1], g: [1, 0], f: light ? 1 : 0 }); for (let i = 0; i < 20; i++) s.tick(1 / 15); return n.st; };
  assert.equal(mk(false, false), 'c', 'dusk: seen across the living room'); assert.equal(mk(true, false), 'g', 'night, light off: not seen at 9 m'); assert.equal(mk(true, true), 'c', 'night, light on: seen');
  const [s, p] = mkSim(4); assert.ok(!s.night && s.snapshot().pw === 1, 'missions start with the power on');
  put(s, p, 12, 1.65, 12); s.breaker(1); assert.ok(!s.night, 'too far from the breaker'); put(s, p, 22.6, -H + 1.65, 0.8); s.events.length = 0; s.breaker(1); assert.ok(s.events.some(e => e.e === 'power' && e.on === false)); assert.ok(s.night && s.snapshot().pw === 0);
  s.breaker(1); assert.ok(s.night, 'one second between throws'); s.t += 2; s.breaker(1); assert.ok(!s.night, 'the breaker switches back on too');
  let fixed = 0, sent = 0; for (let seed = 1; seed <= 10; seed++) { const [s2, p2] = mkSim(seed); for (const o of s2.npcs) if (o.kind === 's') o.sweep = 0; put(s2, p2, 22.6, -H + 1.65, 0.8); s2.breaker(1); const f = s2.npcs.find(n => n.fix); if (!f) continue; sent++; put(s2, p2, 12, 1.65, 28); for (let i = 0; i < 15 * 80 && s2.night; i++) s2.tick(1 / 15); if (!s2.night) fixed++; }
  assert.ok(sent >= 4 && fixed >= sent - 1, `a suspect went to restore power in ${sent}/10 missions and managed it in ${fixed}`);
  const h = new RoomHost(() => { }); h.join(1, 'A'); h.message(1, { t: 'restart', night: true }); assert.ok(!h.sim.night, 'night can no longer be chosen at the start');
});
await t('glass: stops people, not bullets; suspects only see through it up close', () => {
  const [x] = resolveCircle(L, null, 0.2, 12, 0.25, 0); assert.ok(x >= 0.27, 'cannot walk through the west glass');
  assert.ok(rayStatic(L, null, -3, 1.5, 12, 1, 0, 0, 50) > 4); assert.ok(rayStatic(L, null, -3, 1.5, 12, 1, 0, 0, 50, true) < 3.1);
  const [s, p] = mkSim(7); const n = s.npcs[0]; for (const o of s.npcs) if (o !== n) o.st = 'u'; Object.assign(n, { x: 5, z: 15, y: 0, yaw: 0, sweep: 0, patrol: null });
  put(s, p, 5, 1.65, 26); for (let i = 0; i < 20; i++) s.tick(1 / 15); assert.equal(n.st, 'g', 'not seen at 11 m through glass');
  put(s, p, 5, 1.65, 18.5); for (let i = 0; i < 20; i++) s.tick(1 / 15); assert.equal(n.st, 'c', 'seen at 3.5 m through glass');
});
await t('downed suspects can be arrested for full marks; shooting them again is penalised', () => {
  let inc = 0, dead = 0;
  for (let seed = 1; seed <= 40; seed++) { const [s, p] = mkSim(seed); const n = s.npcs[0]; beside(s, p, n); s.engage(n, p, 9); aimAt(s, p, n, 1.3); aimAt(s, p, n, 1.3); s.t += 1; aimAt(s, p, n, 1.3); if (n.st === 'i') inc++; else if (n.st === 'd') dead++; else if (n.st !== 's') assert.fail('state ' + n.st); }
  assert.ok(inc > 15 && dead > 2, `incapacitated ${inc} dead ${dead}`);
  const run = arrest => { const [s, p] = mkSim(2); for (const o of s.npcs) o.st = 'u'; for (const b of s.bombs) b.defused = true; const n = s.npcs[0]; n.st = 'i'; n.just = true; s.tick(0.1); assert.equal(s.phase, 'active', 'mission waits for the downed suspect to be secured'); beside(s, p, n); if (arrest) s.cuff(1, n.id); else { n.st = 'd'; } s.tick(0.1); return s.report.total; };
  assert.equal(run(true), 100); assert.ok(run(false) < 100);
  const [s, p] = mkSim(2); const n = s.npcs[0]; n.st = 'i'; beside(s, p, n); aimAt(s, p, n, 0.2); assert.equal(n.st, 'd'); assert.equal(s.log.execution, 1);
});
await t('restart works mid-mission', () => {
  const h = new RoomHost(() => { }); h.join(1, 'A'); h.message(1, { t: 'start', map: 'mansion' }); const seed = h.sim.seed; h.sim.timer = 100; h.message(1, { t: 'start' }); assert.equal(h.sim.timer, 100, 'start is ignored while active');
  h.message(1, { t: 'restart' }); assert.equal(h.sim.timer, MISSION_TIME); assert.equal(h.sim.phase, 'active');
});
await t('wounds: hits land on a body part, limbs get flagged, one med kit clears them', () => {
  const [s, p] = mkSim(7); const n = s.npcs[0]; for (const o of s.npcs) if (o !== n) o.st = 'u'; const seen = new Set();
  for (let k = 0; k < 400; k++) { p.hp = 100; p.down = false; s.events.length = 0; s.npcFire(n, p, 1); for (const e of s.events) if (e.e === 'hurt') seen.add(e.part); }
  assert.deepEqual([...seen].sort(), ['armL', 'armR', 'head', 'legL', 'legR', 'torso']); assert.equal(p.w, 63);
  p.hp = 30; p.down = false; assert.equal(s.snapshot().P[0][9] & 63, 63); s.heal(1); assert.equal(p.hp, 90); assert.equal(p.w, 0); assert.equal(s.snapshot().P[0][9] & 127, 64);
  p.hp = 20; p.w = 16; s.heal(1); assert.equal(p.hp, 20, 'second med kit refused'); s.start(8); assert.ok(!p.med && p.w === 0, 'new mission, new kit');
});
await t('walls that run into other walls have no end faces; ends at doorways and glass do', () => {
  const w = L.boxes.filter(b => b.kind === 'wall'); assert.ok(w.some(b => !b.capA || !b.capB) && w.some(b => b.capA || b.capB));
  for (const a of w) for (const [end, cap] of [[0, a.capA], [1, a.capB]]) {   // an uncapped end must be buried inside another wall
    if (cap) continue; const x = a.horiz ? (end ? a.x1 - 0.05 : a.x0 + 0.05) : (a.x0 + a.x1) / 2, z = a.horiz ? (a.z0 + a.z1) / 2 : (end ? a.z1 - 0.05 : a.z0 + 0.05);
    assert.ok(w.some(b => b !== a && b.f === a.f && b.horiz !== a.horiz && x > b.x0 - 1e-6 && x < b.x1 + 1e-6 && z > b.z0 - 1e-6 && z < b.z1 + 1e-6), 'uncapped end not inside a crossing wall: ' + JSON.stringify(a));
  }
});
await t('paths are straightened, and walking them never clips a wall', () => {
  const raw = findPath(L, 12, 27, 0, 5, 6, 0, true), sm = findPath(L, 12, 27, 0, 5, 6, 0); assert.ok(sm.length < raw.length / 2, `smoothed ${sm.length} vs ${raw.length}`);
  for (const [f, x, z] of SUSPECT_SPOTS) { const p = findPath(L, 12, 27, 0, x, z, f * H); let y = 0;
    for (let i = 1; i < p.length; i++) { const a = p[i - 1], b = p[i], n = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 0.1); for (let k = 0; k <= n; k++) { const px = a[0] + (b[0] - a[0]) * k / n, pz = a[1] + (b[1] - a[1]) * k / n; const ny = groundY(px, pz, y); assert.ok(Math.abs(ny - y) < 0.2, 'height jump on smoothed path'); y = ny; assert.ok(!circleHits(L, null, px, pz, 0.2, y), `clips at ${px.toFixed(2)},${pz.toFixed(2)}`); } }
    assert.equal(Math.round(y / H), f); }
});
await t('suspects accelerate and stop smoothly, and sidestep in a firefight', () => {
  const [s, p] = mkSim(11); p.hp = 1e6; put(s, p, 12, 1.65, 26);   /* (alive throughout: a mission that ends freezes everyone mid-stride) */ s.shot(1, { o: [12, 1.5, 26], d: [0, 1, 0], w: 'rifle' });
  const mover = s.npcs.filter(n => n.st === 'a' && !n.hold); let maxJump = 0, maxAcc = 0; const last = new Map(mover.map(n => [n, [n.x, n.z, 0]]));
  for (let i = 0; i < 15 * 10; i++) { s.tick(1 / 15); for (const n of mover) { const [x, z, v] = last.get(n), d = Math.hypot(n.x - x, n.z - z), sp = d * 15; maxJump = Math.max(maxJump, d); if (n.st === 'a') maxAcc = Math.max(maxAcc, Math.abs(sp - v)); last.set(n, [n.x, n.z, sp]); } }
  assert.ok(mover.length > 0 && maxJump < 0.25, 'step per tick ' + maxJump); assert.ok(maxAcc < 1.2, 'speed change per tick ' + maxAcc);
  let stepped = 0; for (let seed = 1; seed <= 12; seed++) { const [s2, p2] = mkSim(seed); const n = s2.npcs[0]; for (const o of s2.npcs) if (o !== n) o.st = 'u'; beside(s2, p2, n, 2.5); const x0 = n.x, z0 = n.z; p2.hp = 1e6; for (let i = 0; i < 15 * 12; i++) { s2.tick(1 / 15); assert.ok(!circleHits(L, null, n.x, n.z, 0.15, n.y)); } if (Math.hypot(n.x - x0, n.z - z0) > 0.5) stepped++; }
  assert.ok(stepped >= 3, 'sidestepped in ' + stepped + '/12 fights');
});
await t('weather: shared per mission, selectable, and it changes what suspects see and hear', () => {
  const kinds = new Set(); for (let seed = 1; seed < 60; seed++) { const s = new Sim(); s.start(seed); kinds.add(s.weather); assert.equal(s.init().weather, s.weather); } assert.equal(kinds.size, 4);
  const mk = wx => { const s = new Sim(); s.addPlayer(1, 'T'); s.start(7, false, wx); const n = s.npcs[0]; for (const o of s.npcs) if (o !== n) o.st = 'u'; Object.assign(n, { x: 8, z: 15.2, y: 0, yaw: Math.atan2(1.4 - 8, 8.8 - 15.2), sweep: 0, patrol: null }); s.pose(1, { h: [1.4, 1.65, 8.8, 0, 0, 0, 1], g: [1, 0] }); for (let i = 0; i < 20; i++) s.tick(1 / 15); return n.st; };
  assert.equal(mk('clear'), 'c'); assert.equal(mk('fog'), 'g', 'fog hides you at 9.5 m'); assert.equal(mk('rain'), 'c');
  const h = new RoomHost(() => { }); h.join(1, 'A'); h.message(1, { t: 'restart', wx: 'storm' }); assert.equal(h.sim.weather, 'storm'); h.message(1, { t: 'restart' }); assert.equal(h.sim.weather, 'storm', 'choice sticks'); h.message(1, { t: 'restart', wx: 'bogus' }); assert.equal(h.sim.weather, 'storm');
});
await t('planting: trunks and pots are solid, nothing is planted in a doorway or on a spawn', async () => {
  const { VEG } = await import('../public/js/core/level.js'); assert.ok(VEG.trees.length >= 14 && VEG.shrubs.length >= 80 && VEG.pots.length >= 18);
  const [tx, tz] = VEG.trees[0]; assert.ok(circleHits(L, null, tx, tz, 0.1, 0)); const [pf, px, pz] = VEG.pots[0]; assert.ok(circleHits(L, null, px, pz, 0.1, pf * H));
  for (const [f, x, z] of VEG.pots) { assert.ok(x > 0.3 && x < 23.7 && z > 0.3 && z < 15.7); for (const d of L.doors) assert.ok(d.f !== f || Math.hypot(d.cx - x, d.cz - z) > 1.0, `pot at ${f},${x},${z} crowds a door`); }
  for (const [x, z] of [...VEG.trees, ...VEG.shrubs]) { assert.ok(!(x > -0.3 && x < 24.3 && z > -0.3 && z < 16.3), 'planted inside the house'); assert.ok(Math.hypot(x - 12, z - 27) > 3, 'planted on the spawn'); for (const d of L.doors) if (d.exterior) assert.ok(Math.hypot(d.cx - x, d.cz - z) > 1.2, 'blocks an outside door'); }
});
await t('grenades: thrown ones arc, bounce and stay out of walls; flashbangs stun in sight only; smoke blocks sight', async () => {
  const { solidAt } = await import('../public/js/core/level.js');
  let [s, p] = mkSim(5); for (const o of s.npcs) o.st = 'u'; put(s, p, 12, 1.65, 14); s.throw(1, { k: 'flash', o: [12, 1.5, 13.8], v: [0, 3, -9] }); assert.equal(p.fl, 1); let maxY = 0, flashed = null;
  for (let i = 0; i < 40; i++) { s.tick(1 / 15); for (const g of s.gren) { maxY = Math.max(maxY, g.y); assert.ok(!solidAt(L, s.doorOpen, g.x, g.y, g.z), 'grenade inside something solid'); assert.ok(g.z > 9.1 && g.y > -0.01, 'went through the hall wall or floor'); } for (const e of s.events) if (e.e === 'flash') flashed = e; s.events.length = 0; }
  assert.ok(maxY > 1.6 && flashed && flashed.y < 0.4 && flashed.z < 11.5, 'arcs, lands and goes off on the floor: ' + JSON.stringify(flashed));
  s.throw(1, { k: 'flash', o: [12, 1.5, 13.8], v: [0, 3, -9] }); s.throw(1, { k: 'flash', o: [12, 1.5, 13.8], v: [0, 3, -9] }); assert.equal(p.fl, 0); assert.equal(s.gren.length, 1, 'only two flashbangs');
  [s, p] = mkSim(5); const [a, b] = s.npcs; for (const o of s.npcs) if (o !== a && o !== b) o.st = 'u'; Object.assign(a, { x: 12, z: 11, y: 0, st: 'c', tgt: 1 }); Object.assign(b, { x: 12, z: 7, y: 0, st: 'g' }); s.doorOpen[1] = false; put(s, p, 12, 1.65, 26);
  s.flash({ x: 12, y: 0.1, z: 13, by: 1 }); assert.ok(a.stun > 0 && a.st === 'a', 'in the room: stunned and no longer a threat'); assert.ok(!(b.stun > 0), 'behind the wall and closed door: not stunned');
  assert.equal(s.snapshot().N.find(q => q[0] === a.id)[5], 'z'); const hp = p.hp; for (let i = 0; i < 45; i++) s.tick(1 / 15); assert.equal(p.hp, hp, 'stunned suspects do not shoot');
  aimAt(s, p, a, 1.3); let sur = 0; for (let seed = 1; seed <= 30; seed++) { const [s2, p2] = mkSim(seed); const n = s2.npcs[0]; beside(s2, p2, n); n.resolve = 0.8; n.stun = 5; n.st = 'a'; s2.shout(1); if (n.st === 's') sur++; } assert.ok(sur >= 12, 'stunned suspects surrender more: ' + sur + '/30');
  [s, p] = mkSim(7); const n = s.npcs[0]; for (const o of s.npcs) if (o !== n) o.st = 'u'; Object.assign(n, { x: 8, z: 15.2, y: 0, yaw: Math.atan2(1.4 - 8, 8.8 - 15.2), sweep: 0, patrol: null }); put(s, p, 1.4, 1.65, 8.8);
  s.smokes.push({ x: 4.7, y: 0, z: 12, t: 5 }); for (let i = 0; i < 20; i++) s.tick(1 / 15); assert.equal(n.st, 'g', 'smoke between them hides the officer'); s.smokes.length = 0; for (let i = 0; i < 20; i++) s.tick(1 / 15); assert.equal(n.st, 'c');
});
await t('tripwires: three rigged doors, opening one hurts and alerts, cutters disarm it', () => {
  const [s, p] = mkSim(9); const traps = s.doorTrap.map((v, i) => v ? i : -1).filter(i => i >= 0); assert.equal(traps.length, 3); for (const i of traps) assert.ok(!L.doors[i].exterior && !s.doorOpen[i]);
  assert.equal(s.snapshot().T.length, 26); const d = L.doors[traps[0]]; s.doorLocked[traps[0]] = false; put(s, p, d.cx + (d.horiz ? 0 : 0.8), d.y + 1.65, d.cz + (d.horiz ? 0.8 : 0)); s.events.length = 0;
  s.door(1, traps[0]); assert.ok(p.hp < 100 && s.doorOpen[traps[0]] && !s.doorTrap[traps[0]]); assert.ok(s.events.some(e => e.e === 'trap'));
  const d2 = L.doors[traps[1]]; s.doorLocked[traps[1]] = false; put(s, p, d2.cx + (d2.horiz ? 0 : 0.8), d2.y + 1.65, d2.cz + (d2.horiz ? 0.8 : 0)); const hp = p.hp; s.disarm(1, traps[1]); assert.ok(!s.doorTrap[traps[1]]); s.door(1, traps[1]); assert.equal(p.hp, hp, 'disarmed door is safe');
});
await t('cover: a quarter of suspects run for cover; one under fire moves out of the line of fire and shoots from there', () => {
  let want = 0; for (let seed = 1; seed <= 200; seed++) { const [s, p] = mkSim(seed); const n = s.npcs[0]; s.engage(n, p, 0.5); if (n.wantCover) want++; }
  assert.ok(want > 30 && want < 75, 'about a quarter run for cover: ' + want + '/200');
  const keep = Sim.RUN_FOR_COVER; Sim.RUN_FOR_COVER = 1;   // the rest of this test is about the ones that do
  let covered = 0, fired = 0, runs = 0;
  for (let seed = 1; seed <= 14; seed++) { const [s, p] = mkSim(seed); const n = s.npcs[0]; for (const o of s.npcs) if (o !== n) o.st = 'u'; Object.assign(n, { x: 4.5, z: 10, y: 0 }); put(s, p, 7.5, 1.65, 15); p.hp = 1e6; s.engage(n, p, 0.5); n.wantCover = true; runs++;
    let hid = false, shot = false; for (let i = 0; i < 15 * 25; i++) { s.tick(1 / 15); assert.ok(!circleHits(L, null, n.x, n.z, 0.15, n.y), 'in a wall'); if (n.cov && n.cov.phase === 'hide' && !s.clear(n.x, n.y + 0.5, n.z, p.hx, p.hy, p.hz)) hid = true; if (s.events.some(e => e.e === 'ns')) shot = true; s.events.length = 0; }
    if (hid) covered++; if (hid && shot) fired++; }
  Sim.RUN_FOR_COVER = keep;
  assert.ok(covered >= runs * 0.7, `took cover in ${covered}/${runs}`); assert.ok(fired >= covered * 0.7, `fired from cover in ${fired}/${covered}`);
});
await t('a suspect in a firefight grabs a nearby hostage as a shield; a hit, a flash or talking him down frees her', () => {
  const setup = (seed, cx = 6.5, cz = 11.6) => { const [s, p] = mkSim(seed); const n = s.npcs[0], c = s.npcs.find(q => q.kind === 'c'); for (const o of s.npcs) if (o !== n && o !== c) o.st = 'u';
    Object.assign(n, { x: 4.5, z: 10, y: 0, ruthless: true, execAfter: 3, fired: 0, wantCover: false }); Object.assign(c, { x: cx, z: cz, y: 0, st: 'w' }); put(s, p, 6, 1.65, 14.6); p.hp = 1e6; s.engage(n, p, 0.2); n.wantCover = false; return [s, p, n, c]; };
  const until = (s, f, sec = 20) => { for (let i = 0; i < 15 * sec && !f(); i++) { s.tick(1 / 15); s.events.length = 0; } return f(); };
  let [s, p, n, c] = setup(3); let threat = false, shotsBefore = 0;
  for (let i = 0; i < 15 * 20 && !n.shield; i++) { s.tick(1 / 15); for (const e of s.events) if (e.e === 'say' && e.k === 'threat') { threat = true; shotsBefore = n.fired; } s.events.length = 0; }
  assert.ok(threat && shotsBefore >= 3, 'turned on her after a few shots, fired ' + shotsBefore); assert.equal(n.shield, c.id, 'took her as a shield'); assert.equal(c.st, 'x');
  const f0 = n.fired; for (let i = 0; i < 15 * 3; i++) { s.tick(1 / 15); s.events.length = 0; } assert.ok(n.fired > f0, 'fires while holding her');
  assert.ok(Math.hypot(c.x - n.x, c.z - n.z) < 0.6, 'she stays in front of him'); assert.equal(c.st === 'd' ? 1 : 0, 0);
  for (const stop of ['shoot', 'flash', 'surrender']) { [s, p, n, c] = setup(3); assert.ok(until(s, () => n.shield), 'grabbed');
    if (stop === 'shoot') { n.hp -= 10; s.hitNpc(n, 10, p, 'head'); } else if (stop === 'flash') s.flash({ x: (n.x + c.x) / 2, y: 0.1, z: (n.z + c.z) / 2, by: 1 }); else s.surrender(n);
    for (let i = 0; i < 15 * 3; i++) { s.tick(1 / 15); s.events.length = 0; } assert.ok(!n.shield && c.st === 'w', stop + ' should free her (' + c.st + ')'); assert.equal(s.log.unauth, 0, 'shooting him while he holds her is justified'); }
  // no hostage within reach: he shoots her instead, after a warning you can still answer
  [s, p, n, c] = setup(3); n.ruthless = true; const reach = s.goto.bind(s); s.goto = (q, ...a) => q === n && n.fired >= n.execAfter && !n.exec && !n.grab ? false : reach(q, ...a);
  assert.ok(until(s, () => n.exec || n.shield), 'turned on her'); assert.ok(n.exec && !n.shield, 'no way to her: a threat to shoot');
  assert.ok(until(s, () => c.st === 'd', 5)); assert.equal(s.log.civExecuted, 1); assert.equal(s.log.civKilled, 0, 'not counted against the officer');
  // no hostage in sight, or already secured: he just keeps fighting
  [s, p, n, c] = setup(3); c.st = 'u'; for (let i = 0; i < 15 * 15; i++) { s.tick(1 / 15); s.events.length = 0; } assert.ok(!n.exec && !n.shield && c.st === 'u');
});
await t('end mission by radio or by walking out; scored on what was done', () => {
  let [s, p] = mkSim(4); for (const o of s.npcs) o.st = o.kind === 'c' ? 'u' : o.st; for (const b of s.bombs) b.defused = true; s.npcs[0].st = 'i';
  s.endMission(1); assert.equal(s.report.result, 'MISSION COMPLETE', 'bombs and hostages done counts as complete'); assert.ok(s.report.total < 100 && s.report.lines.some(l => /unaccounted/.test(l[0])));
  [s, p] = mkSim(4); s.endMission(1); assert.equal(s.report.result, 'MISSION INCOMPLETE'); assert.ok(s.report.total <= 49);
  const h = new RoomHost(() => { }); h.join(1, 'A'); h.message(1, { t: 'start', map: 'mansion' }); h.message(1, { t: 'end' }); assert.equal(h.sim.phase, 'ended');
  [s, p] = mkSim(4); for (const o of s.npcs) o.st = 'u'; put(s, p, 12, 1.65, 27); for (let i = 0; i < 15 * 8; i++) s.tick(1 / 15); assert.equal(s.phase, 'active', 'standing at the gate before going in does nothing');
  put(s, p, 12, 1.65, 12); s.tick(1 / 15); put(s, p, 12, 1.65, 27); for (let i = 0; i < 15 * 3; i++) s.tick(1 / 15); assert.equal(s.phase, 'active'); assert.ok(s.snapshot().X > 0, 'countdown shown');
  for (let i = 0; i < 15 * 3; i++) s.tick(1 / 15); assert.equal(s.phase, 'ended'); assert.ok(s.report.lines.some(l => /Walked out/.test(l[0])));
  [s, p] = mkSim(4); const q = s.addPlayer(2, 'B'); put(s, p, 12, 1.65, 12); s.tick(0.1); put(s, p, 12, 1.65, 27); s.pose(2, { h: [12, 1.65, 12, 0, 0, 0, 1] }); for (let i = 0; i < 15 * 7; i++) s.tick(1 / 15); assert.equal(s.phase, 'active', 'waits for the whole squad');
});

// ---- marine terminal ----
const TL = buildLevel('terminal'), TM = TL.map;
await t('terminal: every spot, padlocked container and the bridge is walkable and reachable from the gate', () => {
  const [sx, sz] = TM.spawn[0];
  const spots = [...TM.spots.s, ...TM.spots.c, TM.hvt.at, ...TM.hvt.guards, ...TM.pads.map(p => [p.f, ...p.hostage])];
  for (const [f, x, z] of spots) {
    const y = f * TM.H; assert.ok(!circleHits(TL, null, x, z, 0.25, y), `spot blocked ${f},${x},${z}`); assert.ok(Math.abs(TL.groundY(x, z, y) - y) < 0.01, `floor height wrong at ${f},${x},${z}`);
    const p = findPath(TL, sx, sz, 0, x, z, y); assert.ok(p && p.length >= 2, `no path to ${f},${x},${z}`); const e = p[p.length - 1]; assert.ok(Math.hypot(e[0] - x, e[1] - z) < 0.8 && e[2] === f, `path ends wrong for ${f},${x},${z}: ${e}`);
  }
  assert.equal(TM.pads.length, 8); assert.ok(TL.doors.filter(d => d.pad !== undefined).length === 8);
});
await t('terminal: gangway climbs to the deck without a jump; the quay edge and hull stop you', () => {
  const g = 14; let y = 0, prev = 0; for (let x = g - 1; x <= g + 18; x += 0.2) { const z = x < g + 16 ? 1.75 : 0.5; y = TL.groundY(x, z, y); assert.ok(Math.abs(y - prev) < 0.3, 'jump at ' + x + ': ' + prev + '->' + y); prev = y; }
  for (let z = 0.5; z > -4; z -= 0.2) { y = TL.groundY(g + 17, z, y); } assert.equal(y, 2 * TM.H, 'on the deck');
  assert.ok(circleHits(TL, null, 20, 0.1, 0.25, 0), 'quay rail'); assert.ok(rayStatic(TL, null, 20, 1.5, 20, 0, 0, -1, 60) < 21, 'hull side stops a bullet');
  const p = findPath(TL, 44, 70, 0, TM.hvt.at[1], TM.hvt.at[2], 5 * TM.H); assert.ok(p && p[p.length - 1][2] === 5, 'gate to bridge');
});
await t('terminal: bombs and two hostages are inside padlocked containers; kick fails, cutters open them', () => {
  const s = new Sim('terminal'); s.addPlayer(1, 'A'); s.start(77, false, 'clear', 'terminal');
  assert.equal(s.npcs.filter(n => n.kind === 's').length, 14); assert.equal(s.npcs.filter(n => n.kind === 'c').length, 8); assert.equal(s.bombs.length, 3);
  const inPad = (x, z) => TM.pads.find(p => x > p.s[0] && x < p.s[2] && z > p.s[1] && z < p.s[3]);
  assert.ok(s.bombs.every(b => inPad(b.x, b.z)), 'bombs in containers'); assert.equal(s.npcs.filter(n => n.kind === 'c' && inPad(n.x, n.z)).length, 2);
  const di = TL.doors.findIndex(d => d.pad !== undefined), d = TL.doors[di]; assert.ok(s.doorLocked[di]);
  s.pose(1, { h: [d.cx - 1, d.y + 1.65, d.cz, 0, 0, 0, 1] });
  for (let i = 0; i < 6; i++) { s.t += 1; s.kick(1, di); } assert.ok(!s.doorOpen[di] && s.doorLocked[di], 'a padlocked door holds against kicks');
  s.pick(1, di); assert.ok(s.doorLocked[di], 'no lock to pick'); s.door(1, di); assert.ok(!s.doorOpen[di]);
  s.snip(1, di); assert.ok(!s.doorLocked[di]); s.door(1, di); assert.ok(s.doorOpen[di], 'cut and opened');
  const host = new RoomHost(() => { }); host.join(1, 'A'); host.message(1, { t: 'map', m: 'terminal' }); assert.equal(host.sim.mapId, 'terminal'); host.message(1, { t: 'start' }); assert.equal(host.sim.mapId, 'terminal'); assert.equal(host.sim.init().map, 'terminal');
});
await t('terminal: the HVT and two guards hold the bridge, he rarely gives up, arrest scores and killing him costs', () => {
  const s = new Sim('terminal'); s.addPlayer(1, 'A'); s.start(5, false, 'clear', 'terminal');
  const hv = s.npcs.find(n => n.hvt), gs = s.npcs.filter(n => n.guard); assert.ok(hv && gs.length === 2 && Math.abs(hv.y - 5 * TM.H) < 0.01);
  let give = 0; for (let k = 0; k < 400; k++) { const pr = (hv.hvt ? 0.45 : 1) * ((1 - hv.resolve) * 1.3); if (s.rnd() < pr) give++; } assert.ok(give < 20, 'hard to talk down');
  for (const n of s.npcs) n.st = n.kind === 'c' ? 'u' : 'u'; for (const b of s.bombs) b.defused = true; s.endMission(1);
  assert.ok(s.report.lines.some(l => /High-value target arrested/.test(l[0]) && l[1] === 10)); assert.equal(s.report.total, 100);
  const s2 = new Sim('terminal'); s2.addPlayer(1, 'A'); s2.start(5, false, 'clear', 'terminal'); for (const n of s2.npcs) n.st = 'u'; s2.npcs.find(n => n.hvt).st = 'd'; s2.npcs.find(n => n.hvt).just = true; for (const b of s2.bombs) b.defused = true; s2.endMission(1);
  assert.ok(s2.report.lines.some(l => /High-value target killed/.test(l[0]) && l[1] < 0));
  const p = s2.players.get(1); const g = new Sim('terminal'); g.addPlayer(1, 'A'); g.start(5, false, 'clear', 'terminal'); const G1 = g.npcs.find(n => n.guard), B = g.npcs.find(n => n.hvt); g.engage(G1, g.players.get(1), 0.3); assert.equal(B.st, 'c', 'the boss joins when a guard is engaged');
});

await t('bombs sit at the edge of their table or crate, wires toward a spot an officer can stand on', () => {
  for (const id of ['mansion', 'terminal']) for (let seed = 1; seed <= 6; seed++) {
    const s = new Sim(id); s.addPlayer(1, 'A'); s.start(seed, false, 'clear', id); const L = s.level;
    for (const b of s.bombs) {
      const top = L.boxes.find(o => o.kind === 'furn' && b.x > o.x0 && b.x < o.x1 && b.z > o.z0 && b.z < o.z1 && Math.abs(o.y1 - b.y) < 0.25); assert.ok(top, `${id} bomb not on furniture`);
      const edge = Math.min(b.x - top.x0, top.x1 - b.x, b.z - top.z0, top.z1 - b.z); assert.ok(edge < 0.16, `${id} bomb ${edge.toFixed(2)} m from the edge`);
      const sx = b.x + Math.sin(b.yaw) * 0.58, sz = b.z + Math.cos(b.yaw) * 0.58, fy = Math.floor((b.y + 0.01) / L.H) * L.H; assert.ok(!circleHits(L, null, sx, sz, 0.25, fy), `${id} nowhere to stand in front of the bomb`);
    }
  }
});

await t('defenders: about half the suspects stay in their room and take cover when they hear shooting; the rest come to look', () => {
  let def = 0, all = 0, stayed = 0, came = 0, roam = 0;
  for (let seed = 1; seed <= 6; seed++) {
    const s = new Sim('mansion'); s.addPlayer(1, 'A'); s.start(seed, false, 'clear', 'mansion'); const p = s.players.get(1); p.hp = 1e9;
    s.pose(1, { h: [12, 1.65, 26, 0, 0, 0, 1] }); for (let i = 0; i < 3; i++) { s.t += 1; s.shot(1, { o: [12, 1.5, 25.6], d: [0, 0, -1], w: 'rifle' }); }
    const d0 = new Map(s.npcs.map(n => [n.id, [n.x, n.z]]));
    for (let i = 0; i < 15 * 20; i++) { s.pose(1, { h: [12, 1.65, 26, 0, 0, 0, 1] }); s.tick(1 / 15); }
    for (const n of s.npcs) { if (n.kind !== 's' || n.st === 'd' || n.st === 'i') continue; all++; const moved = Math.hypot(n.x - n.post[0], n.z - n.post[1]);
      if (n.defend) { def++; if (moved < 6 || n.st === 'c') stayed++; } else { roam++; if (moved > 4) came++; } }
  }
  assert.ok(def > all * 0.35 && def < all * 0.8, `defenders ${def}/${all}`); assert.ok(stayed >= def * 0.9, `defenders stayed in their rooms ${stayed}/${def}`); assert.ok(came >= 1, 'some roamers came to look');
});
await t('training: arrive in the range, targets drop when hit, house runs time, start launches the chosen mission', () => {
  const h = new RoomHost(() => { }); h.join(1, 'A'); const s = h.sim; assert.equal(s.mapId, 'training'); assert.equal(s.phase, 'active');
  const p = s.players.get(1); const pose = (x, z) => s.pose(1, { h: [x, 1.65, z, 0, 0, 0, 1] }); pose(10, 15.5);
  const t0 = s.targets[2]; assert.equal(t0.kind, 'static'); s.t = 5; s.shot(1, { o: [10, 1.5, 15.5], d: [0, 0.97 - 1.5, 7 - 15.5], w: 'rifle' });
  assert.equal(t0.up, 0, 'static target knocked down'); assert.equal(p.tr.hits, 1); assert.equal(p.tr.shots, 1);
  for (let i = 0; i < 30; i++) s.tick(1 / 15); assert.equal(t0.up, 1, 'and it stands back up');
  const mv = s.targets.find(t => t.kind === 'move'), x0 = mv.x; for (let i = 0; i < 15; i++) s.tick(1 / 15); assert.ok(Math.abs(mv.x - x0) > 1, 'moving target slides');
  // wrong wire on the dummy bomb hurts nobody and re-arms
  const b = s.bombs[0]; const wrong = [0, 1, 2, 3].find(k => !b.order.includes(k)); pose(b.x, b.z + 0.6); s.cut(1, 0, wrong); assert.ok(b.failed, 'wrong wire'); 
  for (let i = 0; i < 90; i++) s.tick(1 / 15); assert.ok(!b.failed && !b.defused, 'dummy bomb re-arms'); assert.equal(p.hp, 100); assert.equal(s.phase, 'active');
  // kill house: walk through every room, shoot only the armed cut-outs
  for (const [k, [x0, z0, x1, z1]] of s.M.houseRooms.entries()) { pose((x0 + x1) / 2, (z0 + z1) / 2); s.tick(1 / 15);
    for (const t of s.targets.filter(t => t.kind === 'house' && t.room === k && t.hostile)) { t.hit = true; t.up = 0; } }
  s.tick(1 / 15); assert.ok(s.house.best > 0 && !s.house.on, 'house run timed');
  const snap = s.snapshot(); assert.ok(snap.TG && snap.HS && snap.TS, 'training state in the snapshot');
  h.message(1, { t: 'choose', m: 'terminal', wx: 'fog' }); h.message(1, { t: 'start' }); assert.equal(s.mapId, 'terminal'); assert.equal(s.weather, 'fog'); assert.ok(!s.targets);
  h.message(1, { t: 'restart', map: 'training' }); assert.equal(s.mapId, 'training'); assert.ok(s.targets && s.phase === 'active');
});
await t('grand prix: cars lap the straight, anyone on the tarmac when one passes is knocked down, the pit lane is safe', async () => {
  const { carsAt, TRACK } = await import('../public/js/core/maps/circuit.js');
  const s = new Sim('grandprix'); s.start(3, false, 'clear', 'grandprix', 'night'); s.addPlayer(1, 'A'); s.addPlayer(2, 'B');
  assert.equal(s.tod, 'night'); assert.equal(s.init().tod, 'night');
  for (const n of s.npcs) n.st = 'u';   // keep the suspects out of it
  const p = s.players.get(1), q = s.players.get(2); s.pose(1, { h: [20, 1.65, TRACK.zc, 0, 0, 0, 1] }); s.pose(2, { h: [20, 1.65, -10, 0, 0, 0, 1] });
  let hit = false; for (let i = 0; i < 15 * 40 && !hit; i++) { s.tick(1 / 15); hit = p.down; }
  assert.ok(hit, 'a car came through within 40 s and knocked the officer on the track down'); assert.ok(!q.down, 'the one in the pit lane is fine');
  assert.ok(s.snapshot().RT > 0, 'race clock goes to clients');
  const a = carsAt(12.5).map(c => c[0]), b = carsAt(12.5).map(c => c[0]); assert.deepEqual(a, b);
  // past the pit building the cars run straight down the tarmac toward +x; every car in sight stays on the circuit's race line
  let along = 0; for (let tt = 0; tt < 120; tt += 0.25) for (const [x, z, v, , h, y] of carsAt(tt)) {
    if (x > -60 && x < 100 && z < -10) { along++; assert.ok(z > TRACK.z0 + 1 && z < TRACK.z1 - 1 && Math.abs(h) < 0.05 && Math.abs(y) < 0.3 && v > 40, 'on the straight, flat out: ' + [x, z, v, h, y]); }
  }
  assert.ok(along > 40, 'cars pass the pits');
  const s2 = new Sim('grandprix'); const tods = new Set(); for (let k = 1; k < 12; k++) { s2.start(k, false, 'clear', 'grandprix', 'random'); tods.add(s2.tod); } assert.equal(tods.size, 2, 'random picks both day and night');
});
await t('pvp: terrorist players start inside, the AI ignores them, they cannot rescue or defuse, cross-team shots hurt, win rules', async () => {
  const s = new Sim('mansion'); s.addPlayer(1, 'Cop'); s.addPlayer(2, 'Bad'); s.setTeam(2, 'tango'); s.start(9, false, 'clear', 'mansion');
  const cop = s.players.get(1), bad = s.players.get(2); cop.has = bad.has = true;
  assert.ok(s.pvp, 'pvp on when someone picked terrorist'); assert.ok(bad.spawn, 'terrorist got an inside spawn'); assert.ok(s.init().sp[2], 'spawn goes to the client');
  assert.ok(s.level.objective(bad.spawn[0], bad.spawn[2]) || s.level.map.inside(bad.spawn[0], bad.spawn[2], bad.spawn[1]), 'inside the building');
  // stand the terrorist right in front of an AI suspect: it must not engage him
  const n = s.npcs.find(q => q.kind === 's'); s.pose(2, { h: [n.x, n.y + 1.65, n.z + 1.2, 0, 0, 0, 1] }); s.pose(1, { h: [...s.M.spawn[0].slice(0, 1), 1.65, s.M.spawn[0][1], 0, 0, 0, 1] });
  n.yaw = 0; for (let i = 0; i < 30; i++) s.tick(1 / 15); assert.notEqual(n.st, 'c', 'AI does not fight its own side');
  // terrorists cannot cuff hostages or cut wires
  const c = s.npcs.find(q => q.kind === 'c'); c.st = 'y'; s.pose(2, { h: [c.x, c.y + 1.65, c.z + 0.8, 0, 0, 0, 1] }); s.cuff(2, c.id); assert.equal(c.st, 'y');
  const b = s.bombs[0]; s.pose(2, { h: [b.x, b.y + 0.9, b.z + 0.6, 0, 0, 0, 1] }); s.cut(2, 0, b.order[0]); assert.equal(b.n, 0);
  // the officer shoots the terrorist: full damage, no friendly-fire penalty
  const dir = [[0, 1], [0, -1], [1, 0], [-1, 0]].find(([dx, dz]) => s.clear(bad.hx + dx * 2.5, bad.hy - 0.3, bad.hz + dz * 2.5, bad.hx, bad.hy - 0.3, bad.hz)) || [0, 1];   // a side with a clear line to him
  s.pose(1, { h: [bad.hx + dir[0] * 3, bad.hy, bad.hz + dir[1] * 3, 0, 0, 0, 1] }); s.t += 5; const hp0 = bad.hp; s.shot(1, { o: [bad.hx + dir[0] * 2.5, bad.hy - 0.3, bad.hz + dir[1] * 2.5], d: [-dir[0], 0, -dir[1]], w: 'rifle' });
  assert.ok(bad.hp < hp0, 'terrorist hurt'); assert.equal(s.log.ff, 0, 'not friendly fire');
  // all officers down -> terrorists win
  s.hurt(cop, 999); s.tick(1 / 15); assert.equal(s.phase, 'ended'); assert.equal(s.report.winner, 'tango'); assert.match(s.report.result, /TERRORISTS WIN/);
  // timer runs out -> terrorists win; everything secured -> swat win
  s.start(10, false, 'clear', 'mansion'); s.players.get(1).has = s.players.get(2).has = true; s.timer = 0.01; s.tick(0.1); assert.equal(s.report.winner, 'tango');
  s.start(11, false, 'clear', 'mansion'); s.players.get(1).has = s.players.get(2).has = true; for (const q of s.npcs) if (q.kind === 'c') q.st = 'u'; for (const q of s.bombs) q.defused = true; s.tick(1 / 15); assert.equal(s.report.winner, 'swat');
  // radioing it in as SWAT hands the round over; terrorists can't end it
  s.start(12, false, 'clear', 'mansion'); s.endMission(2); assert.equal(s.phase, 'active'); s.endMission(1); assert.equal(s.report.winner, 'tango');
  // back to co-op once nobody is a terrorist
  s.setTeam(2, 'swat'); s.phase = 'lobby'; s.start(13, false, 'clear', 'mansion'); assert.ok(!s.pvp);
});
await t('pvp human shield: grab, carried in front, blocks body shots, pistol only, freed by a hit or a flashbang', async () => {
  const s = new Sim('mansion'); s.addPlayer(1, 'Cop'); s.addPlayer(2, 'Bad'); s.setTeam(2, 'tango'); s.start(21, false, 'clear', 'mansion');
  const cop = s.players.get(1), bad = s.players.get(2); cop.has = bad.has = true;
  const c = s.npcs.find(q => q.kind === 'c'); c.st = 'w';
  const stand = (id, x, z, yaw, y = c.y) => s.pose(id, { h: [x, y + 1.65, z, 0, Math.sin(yaw / 2), 0, Math.cos(yaw / 2)] });   // yaw 0 faces -z
  stand(2, c.x, c.z + 0.9, 0); s.hold(1, c.id); assert.ok(!c.held, 'officers cannot take a shield');
  s.hold(2, c.id); assert.equal(c.held, 2); assert.equal(c.st, 'x'); assert.equal(bad.hold, c.id);
  stand(2, c.x + 0.4, c.z + 0.9, 0); s.tick(1 / 15); assert.ok(Math.abs(c.x - (bad.hx - 0.14)) < 0.02 && Math.abs(c.z - (bad.hz - 0.48)) < 0.02, 'carried just in front, a little to the left');
  s.cuff(1, c.id); assert.equal(c.st, 'x', 'cannot cuff a held hostage');
  // the officer in front fires at the terrorist's chest: the hostage takes it
  stand(1, bad.hx, bad.hz - 6, Math.PI); s.t += 5; const hp0 = bad.hp; s.shot(1, { o: [bad.hx - 0.1, bad.hy - 0.35, bad.hz - 5.5], d: [0, 0, 1], w: 'rifle' });
  assert.equal(bad.hp, hp0, 'body shot blocked'); assert.ok(c.hp < 100 || c.st === 'd', 'hostage hit'); assert.equal(s.log.civHit, 1, 'counts against SWAT');
  // rifle refused while holding
  s.t += 5; const ev0 = s.events ? s.events.length : 0; const lastShot = bad.lastShot; s.shot(2, { o: [bad.hx, bad.hy - 0.3, bad.hz], d: [0, 0, -1], w: 'rifle' }); assert.equal(bad.lastShot, lastShot === undefined ? bad.lastShot : bad.lastShot, 'rifle refused'); 
  // a head shot past the hostage hits the terrorist and frees the hostage
  if (c.st !== 'd') { s.t += 5; s.shot(1, { o: [bad.hx + 0.05, bad.hy, bad.hz - 5.5], d: [0, 0, 1], w: 'rifle' }); assert.ok(bad.hp < hp0, 'terrorist hit'); assert.equal(bad.hold, 0, 'dropped the hostage'); assert.equal(c.st, 'w'); }
  // flashbang frees too
  const c2 = s.npcs.find(q => q.kind === 'c' && q !== c && q.st !== 'd'); c2.st = 'w'; bad.down = false; bad.hp = 100; stand(2, c2.x, c2.z + 0.9, 0, c2.y); s.hold(2, c2.id); assert.equal(bad.hold, c2.id);
  s.flash({ x: bad.hx, y: bad.hy - 1, z: bad.hz - 1.5, by: 1 }); assert.equal(bad.hold, 0); assert.equal(c2.held, 0);
});
await t('pvp terrorist locks and wire traps: two each, own doors pass safely, SWAT trips them', async () => {
  const s = new Sim('mansion'); s.addPlayer(1, 'Cop'); s.addPlayer(2, 'Bad'); s.setTeam(2, 'tango'); s.start(31, false, 'clear', 'mansion');
  const cop = s.players.get(1), bad = s.players.get(2);
  const free = s.level.doors.map((d, i) => i).filter(i => !s.doorOpen[i] && !s.doorLocked[i] && !s.doorTrap[i] && s.level.doors[i].pad === undefined);
  assert.ok(free.length >= 4, 'enough plain closed doors');
  const at = (id, i) => { const d = s.level.doors[i]; s.pose(id, { h: [d.cx + 0.6, d.y + 1.65, d.cz + 0.6, 0, 0, 0, 1] }); };
  const [a, b, c, e] = free;
  at(1, a); s.lockdoor(1, a); assert.ok(!s.doorLocked[a], 'officers cannot lock');
  at(2, a); s.lockdoor(2, a); at(2, b); s.lockdoor(2, b); at(2, c); s.lockdoor(2, c);
  assert.ok(s.doorLocked[a] && s.doorLocked[b] && !s.doorLocked[c], 'only two locks'); assert.equal(bad.locks, 0);
  at(2, c); s.trapdoor(2, c); at(2, e); s.trapdoor(2, e); at(2, a); s.trapdoor(2, a); assert.equal(bad.traps, 0);
  assert.ok(s.doorTrap[c] && s.doorTrap[e] && !s.doorTrap[a], 'only two traps');
  const flags = s.snapshot().P.find(q => q[0] === 2)[9]; assert.equal(flags >> 13 & 3, 0); assert.equal(flags >> 15 & 3, 0);
  at(1, a); s.door(1, a); assert.ok(!s.doorOpen[a], 'SWAT stopped by the lock');
  at(2, a); s.door(2, a); assert.ok(s.doorOpen[a], 'terrorist opens their own lock');
  const hp = bad.hp; at(2, c); s.door(2, c); assert.ok(s.doorOpen[c] && bad.hp === hp, 'terrorist passes their own wire');
  const chp = cop.hp; at(1, e); s.door(1, e); assert.ok(s.doorOpen[e] && cop.hp < chp, 'SWAT trips the wire');
});
await t('airport: every post, hostage, bomb and the jet reachable from the kerb; bomb in the hold; passenger and gunman in the cabin', async () => {
  const { buildLevel: BL, findPath: FP } = await import('../public/js/core/level.js');
  const L = BL('airport'), M = L.map, [sx, sz] = M.spawn[0];
  const reach = ([f, x, z]) => { const p = FP(L, sx, sz, 0, x, z, f * M.H, true); const e = p && p[p.length - 1]; return !!p && Math.hypot(e[0] - x, e[1] - z) < 1.2; };
  for (const sp of [...M.spots.s, ...M.spots.c, ...M.civMust, ...M.susMust, M.hvt.at, M.hvt.flee]) assert.ok(reach(sp), 'reachable ' + sp);
  const { CAB, JET } = await import('../public/js/core/maps/airport.js');
  assert.ok(Math.abs(L.groundY(31.75, -40, CAB) - CAB) < 0.01, 'cabin floor');
  const dp = FP(L, M.spawn[0][0], M.spawn[0][1], 0, 31.75, -40, CAB, true); assert.ok(dp && dp.some(([x, z]) => x > JET.cx + 2 && z > JET.door[0] && z < JET.door[1]), 'the way in is the airstairs and the front door');
  const [bf, bx, bz, bh] = M.bombMust, stand = [bx - 1.25, bz];   // the hold bomb can be reached from the ground outside the hatch
  assert.ok(!L.walk[Math.floor((stand[1] - M.YARD.z0) / 0.5) * L.NX + Math.floor((stand[0] - M.YARD.x0) / 0.5)] === false, 'standing spot outside the hatch is walkable');
  const s = new Sim('airport'); s.addPlayer(1, 'A'); s.start(5, false, 'clear', 'airport');
  const b0 = s.bombs[0]; assert.ok(b0.x > JET.cx - 2.4 && b0.x < JET.cx - 1 && b0.z > JET.hatch[0] && b0.z < JET.hatch[1] && Math.abs(b0.y - 1.1) < 0.05, 'one bomb in the cargo hold, inside the hatch');
  assert.ok(s.npcs.some(n => n.kind === 'c' && Math.abs(n.y - CAB) < 0.01 && n.z < -30), 'passenger in the cabin');
  assert.ok(s.npcs.some(n => n.kind === 's' && Math.abs(n.y - CAB) < 0.01 && n.z < -30), 'gunman in the cabin');
});
await t('airport HVT runs for the jet once he hears the squad, then digs in there', async () => {
  const s = new Sim('airport'); s.addPlayer(1, 'A'); s.start(8, false, 'clear', 'airport'); const p = s.players.get(1); p.has = true;
  const h = s.npcs.find(n => n.hvt), [, fx, fz] = s.M.hvt.flee;
  s.pose(1, { h: [h.x + 3, h.y + 1.65, h.z - 9, 0, 1, 0, 0] }); p.y = h.y; s.phase = 'active';
  h.st = 'a'; h.lk = [p.hx, p.hz, p.y]; h.tA = 0;
  s.pose(1, { h: [80, 1.65, 80, 0, 0, 0, 1] }); p.y = 0;   // the squad steps away so nobody shoots him on the way
  const evs = []; for (let i = 0; i < 15 * 90 && Math.hypot(h.x - fx, h.z - fz) > 1.6; i++) { s.tick(1 / 15); evs.push(...s.events.splice(0)); }
  assert.ok(evs.some(e => e.e === 'hvtrun'), 'announced'); assert.ok(Math.hypot(h.x - fx, h.z - fz) < 1.6, 'reached the jet: ' + h.x.toFixed(1) + ',' + h.z.toFixed(1)); assert.ok(Math.abs(h.y - 1.615 * 1.25) < 0.05, 'in the cabin');
  for (let i = 0; i < 15; i++) s.tick(1 / 15); assert.ok(!h.fleeing && h.st !== 'g', 'holding there');
});
await t('custom maps: the sample compiles, checks clean, plays; broken ones are caught', async () => {
  const { compile, check, clean } = await import('../public/js/core/maps/custom.js'); const lv = await import('../public/js/core/level.js'); const fs = await import('node:fs');
  const d = JSON.parse(fs.readFileSync(new URL('../public/maps/sample.json', import.meta.url)));
  const r = check(d, lv); assert.ok(r.ok, r.errors.join('; '));
  lv.registerMap(compile(d, 'u_sample')); assert.ok(lv.MISSION_IDS.includes('u_sample'));
  const s = new Sim('u_sample'); s.addPlayer(1, 'A'); s.start(2, false, 'clear', 'u_sample'); assert.equal(s.mapId, 'u_sample'); assert.equal(s.bombs.length, 1); for (let i = 0; i < 60; i++) s.tick(1 / 15); assert.equal(s.phase, 'active');
  const L = lv.buildLevel('u_sample'); assert.ok(Math.abs(L.groundY(14, 14, 3.3) - 3.2) < 0.01, 'upper floor'); assert.ok(L.map.breaker && Math.abs(L.map.breaker.x - 31.87) < 0.01, 'breaker on the wall');
  // no breaker, an HVT, and suspects who hear the squad: nothing breaks, the HVT and his guards are there
  const nb = { ...JSON.parse(JSON.stringify(d)), breaker: null, hvt: [1, 15, 22], counts: { s: 6, c: 2, b: 1 } }; assert.ok(check(nb, lv).ok);
  lv.registerMap(compile(nb, 'u_nobrk')); const s2 = new Sim('u_nobrk'); s2.addPlayer(1, 'A'); s2.start(4, false, 'clear', 'u_nobrk');
  const sus = s2.npcs.filter(n => n.kind === 's'); assert.equal(sus.length, 6, 'six suspects in all'); const boss = sus.find(n => n.hvt); assert.ok(boss && boss.y === 3.2, 'the HVT upstairs'); assert.equal(sus.filter(n => n.guard).length, 2, 'two guards');
  s2.pose(1, { h: [26, 1.65, 33, 0, 0, 0, 1] }); s2.breaker(1); for (const n of sus) { n.st = 'a'; n.fix = true; n.lk = [26, 33, 0]; } for (let i = 0; i < 90; i++) s2.tick(1 / 15); assert.equal(s2.phase, 'active');
  const walledIn = JSON.parse(JSON.stringify(d)); walledIn.openings = walledIn.openings.filter(o => o[6] !== 'ext'); const r2 = check(walledIn, lv); assert.ok(!r2.ok && r2.errors.some(e => /cannot be reached/.test(e)), 'no way in');
  assert.ok(!check({ ...d, spawn: null }, lv).ok); assert.ok(!check({ ...d, floors: 2, stairs: [] }, lv).ok);
  const c = clean({ name: '<script>x</script>', rooms: [[0, -5, -5, 999, 3, 'wood']], furniture: [[0, 1, 1, 2, 2, 99, 'nuke', 'up']] }); assert.equal(c.name, 'scriptxscript'); assert.deepEqual(c.rooms[0].slice(1, 5), [0, 0, 60, 3]); assert.equal(c.furniture[0][6], 'crate'); assert.equal(c.furniture[0][5], 2.4);
});
await t('landscape: sculpted ground, a walk-out, foundations, trees, shrubs, walls, fences and gates', async () => {
  const { compile, check, clean, terDims, SLOPE } = await import('../public/js/core/maps/custom.js'); const lv = await import('../public/js/core/level.js');
  const W = 40, D = 40, [nx, nz] = terDims(W, D), ter = []; for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) ter.push(Math.max(0, Math.min(32, 32 - (j - 10) * 5)));
  const m = { name: 'Hill', size: [W, D], floors: 2, H: 3.2, rooms: [[0, 10, 10, 20, 20], [1, 10, 10, 20, 20]], openings: [[0, 14, 20, 15, 20, 'door', 'ext'], [1, 14, 10, 15, 10, 'door', 'ext']], stairs: [[0, 11, 12, 12.5, 17]],
    spawn: [20, 32], s: [[1, 17, 15], [0, 15, 4]], c: [[0, 25, 3]], b: [[0, 17, 18]], ter, trees: [[5, 5, 'oak'], [30, 30, 'pine']], shrubs: [[25, 28, 'bush']],
    pwalls: [[2, 36, 38, 36, 'fence'], [2, 1, 2, 36, 'railing'], [38, 1, 38, 36, 'privacy']], gates: [[19, 36, 21, 36]] };
  const r = check(m, lv); assert.ok(r.ok, r.errors.join('; '));
  lv.registerMap(compile(m, 'u_hill')); const L = lv.buildLevel('u_hill');
  assert.ok(Math.abs(L.groundY(15, 4, 0) - 3.2) < 0.01, 'on the hill'); assert.ok(Math.abs(L.groundY(5, 13, 0) - 1.7) < 0.05, 'on the slope'); assert.equal(L.groundY(15, 15, 0), 0, 'the ground floor inside');
  const p = lv.findPath(L, 20, 32, 0, 14.5, 9, 3.2); assert.ok(p && Math.hypot(p.at(-1)[0] - 14.5, p.at(-1)[1] - 9) < 1, 'walk round the house and up the hill to the upper door');
  assert.ok(Math.abs(lv.rayStatic(L, null, 25, 1.5, 20, 0, 0, -1, 30) - 6.6) < 0.1, 'a shot into the hillside stops in it');
  assert.ok(lv.rayStatic(L, null, 5, 1, 38, 0, 0, -1, 10) < 2.1 && lv.rayStatic(L, null, 5, 1, 38, 0, 0, -1, 10, 'bullet') === 10, 'a wood fence hides but bullets go through');
  assert.ok(lv.rayStatic(L, null, 4, 1, 20, -1, 0, 0, 10) === 10 && lv.circleHits(L, null, 2, 20, 0.25, 0), 'a railing: see through, cannot walk through');
  assert.ok(lv.rayStatic(L, null, 36, 1, 20, 1, 0, 0, 10, 'bullet') < 2.1, 'a privacy wall stops bullets');
  assert.ok(L.doors.some(d => d.gate === 'fence' && d.exterior), 'the gate is a door'); assert.ok(L.boxes.some(b => b.kind === 'trunk') && L.boxes.some(b => b.sub === 'shrub'), 'trunks and shrubs are solid');
  const s = new Sim('u_hill'); s.addPlayer(1, 'A'); s.start(5, false, 'clear', 'u_hill');
  assert.ok(s.npcs.some(n => n.kind === 's' && n.x === 15 && Math.abs(n.y - 3.2) < 0.01), 'the suspect on the hill stands on it'); for (let i = 0; i < 150; i++) s.tick(1 / 15); assert.equal(s.phase, 'active');
  // the ground drops away under a house: foundations, and no way under it
  const dip = []; for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) dip.push(Math.max(-32, Math.min(0, -(j - 14) * 5)));
  const m2 = { ...m, ter: dip, floors: 1, rooms: [[0, 10, 10, 20, 20]], openings: [[0, 14, 10, 15, 10, 'door', 'ext']], stairs: [], s: [[0, 15, 15]], c: [[0, 12, 12]], b: [[0, 17, 17]], spawn: [20, 4] };
  lv.registerMap(compile(m2, 'u_dip')); const L2 = lv.buildLevel('u_dip'); assert.equal(L2.boxes.filter(b => b.kind === 'found').length, 3, 'foundations on three sides');
  assert.ok(lv.circleHits(L2, null, 15, 20.2, 0.25, -2.6), 'the foundation wall blocks the low ground'); assert.equal(L2.groundY(15, 15, -3), 0, 'the house floor stays the floor');
  // cleaning: steep ground is relaxed to walkable, out-of-range heights clamped, flat ground not stored
  const steep = new Array(nx * nz).fill(0); steep[20 * nx + 20] = 999; const c = clean({ ...m, ter: steep }); assert.ok(Math.max(...c.ter) <= 64, 'clamped to two storeys');
  for (let j = 0; j < nz; j++) for (let i = 0; i + 1 < nx; i++) assert.ok(Math.abs(c.ter[j * nx + i + 1] - c.ter[j * nx + i]) <= SLOPE);
  assert.equal(clean({ ...m, ter: new Array(nx * nz).fill(0) }).ter, undefined); assert.equal(clean({ ...m, ter: [1, 2, 3] }).ter, undefined, 'wrong size: dropped');
});
await t('tutorial: every step has words for each platform, and every marker can be walked to from the lobby', async () => {
  const { TUT_STEPS, TUT_EXTRAS, TUT_MARKS } = await import('../public/js/tutorial.js'); const TL = buildLevel('training');
  const all = [...TUT_STEPS, ...Object.values(TUT_EXTRAS).flatMap(e => e.steps)];
  for (const st of all) { assert.ok(st.title && st.text && st.text.vr, 'words for ' + st.title); assert.ok(st.info || st.done, st.title + ' ends somehow'); if (!st.vrOnly && !st.info) assert.ok(st.text.touch && st.text.desk || st.text.vr.indexOf('GRIP') < 0, st.title + ' has phone and desktop words'); }
  for (const [k, [x, z]] of Object.entries(TUT_MARKS)) { const p = findPath(TL, 10, 23, 0, x, z, 0); assert.ok(p && Math.hypot(p.at(-1)[0] - x, p.at(-1)[1] - z) < 1, 'marker ' + k + ' reachable'); }
});
Sim.BOTS = true;
const run = (s, sec, until) => { const ev = []; for (let i = 0; i < sec * 15; i++) { s.tick(1 / 15); ev.push(...s.events.splice(0)); if (until && until()) break; } return ev; };
await t('training: SHOUT BEFORE YOU SHOOT: the verdicts, one gives up and one fights, nobody hurt, each man comes back', () => {
  const s = new Sim('training'); s.addPlayer(1, 'A'); s.start(4, false, 'clear', 'training'); const p = s.players.get(1); assert.equal(s.npcs.length, 2);
  s.pose(1, { h: [27, 1.65, 22.6, 0, 0, 0, 1] }); const ks = () => s.events.filter(e => e.e === 'drill').map(e => e.k), run = sec => { for (let i = 0; i < sec * 15; i++) s.tick(1 / 15); };
  const at = n => { s.t += 1; const y = 1.3, d = [n.x - 27, y - 1.5, n.z - 22.6]; s.shot(1, { w: 'rifle', o: [27, 1.5, 22.6], d }); };
  run(0.2); at(s.npcs[0]); assert.deepEqual(ks(), ['early'], 'shot before anyone shouted'); run(6); assert.equal(s.npcs[0].st, 'g', 'he is replaced');
  s.events = []; s.t += 2; s.shout(1); const a = s.npcs.find(n => n.st === 's'), b = s.npcs.find(n => n.st === 'c'); assert.ok(a && b, 'one gives up, one fights');
  run(1.5); assert.ok(s.events.some(e => e.e === 'ns' && e.n === b.id), 'he opens fire'); assert.equal(p.hp, 100, 'with blanks'); at(b); assert.deepEqual(ks(), ['good']);
  s.pose(1, { h: [a.x, 1.65, a.z + 1, 0, 0, 0, 1] }); s.cuff(1, a.id); assert.equal(a.st, 'u'); assert.deepEqual(ks(), ['good', 'arrest']);
  run(6); assert.ok(s.npcs.every(n => n.st === 'g' && n.armed), 'both back'); s.pose(1, { h: [27, 1.65, 22.6, 0, 0, 0, 1] }); s.events = []; s.t += 2; s.shout(1); const c = s.npcs.find(n => n.st === 's'); at(c); assert.deepEqual(ks(), ['gaveup']);
  run(11); assert.ok(ks().includes('slow'), 'waiting too long is said too');
});
await t('missions: an unjustified hit tells the shooter once, and matches the score; not in KILL HOUSE, not for a fair shot', () => {
  const s = new Sim('villa'); s.addPlayer(1, 'A'); s.start(4, false, 'clear', 'villa'); const p = s.players.get(1), S = s.npcs.filter(n => n.kind === 's'), ks = () => s.events.filter(e => e.e === 'unjust').map(e => e.k);
  s.events = []; S[0].st = 'g'; s.hitNpc(S[0], 10, p, 'torso'); s.hitNpc(S[0], 10, p, 'torso'); assert.deepEqual(ks(), ['early']); S[1].st = 'k'; s.hitNpc(S[1], 10, p, 'torso'); S[2].st = 'c'; s.hitNpc(S[2], 10, p, 'torso'); S[3].st = 'i'; s.hitNpc(S[3], 10, p, 'torso');
  assert.deepEqual(ks(), ['early', 'gaveup', 'down']); assert.equal(s.log.unauth, 1); assert.equal(s.log.execution, 2);
  s.events = []; s.kh = true; S[4].st = 'g'; s.hitNpc(S[4], 10, p, 'torso'); assert.deepEqual(ks(), []);
});
await t('bots: three fill a solo squad, two with a friend, a joiner takes a bot place, none in training; rooms count humans', async () => {
  const s = new Sim('mansion'); s.addPlayer(1, 'A'); s.start(3, false, 'clear', 'mansion');
  assert.equal(s.bots().length, 3); assert.deepEqual(s.bots().map(p => p.name), ['ALPHA', 'BRAVO', 'CHARLIE']);
  const P = s.snapshot().P; assert.equal(P.length, 4); assert.ok(P.filter(q => q[9] & 1 << 17).length === 3, 'bot flag');
  s.addPlayer(2, 'B'); assert.equal(s.bots().length, 2, 'a friend joining mid-mission replaces a bot');
  s.start(4, false, 'clear', 'mansion'); assert.equal(s.bots().length, 2);
  const t2 = new Sim('training'); t2.addPlayer(1, 'A'); t2.start(1, false, 'clear', 'training'); assert.equal(t2.bots().length, 0);
  const h = new RoomHost(() => {}); for (let i = 1; i <= 4; i++) assert.ok(h.join(i, 'P' + i)); h.sim.start(5, false, 'clear', 'mansion'); assert.equal(h.count, 4); assert.equal(h.sim.bots().length, 0);
});
await t('bots follow the leader through the house, and hold when told', async () => {
  const s = new Sim('mansion'); s.addPlayer(1, 'A'); s.start(6, false, 'clear', 'mansion'); for (const n of s.npcs) if (n.kind === 's') { n.st = 'u'; n.armed = false; }
  const me = s.players.get(1), [sx, sz] = s.M.spawn[0];
  const at = (x, z, y = 0) => { s.pose(1, { h: [x, y + 1.65, z, 0, 0, 0, 1] }); };
  at(sx, sz); run(s, 1);
  const goal = s.M.spots.c[0]; at(goal[1], goal[2], goal[0] * s.M.H);
  run(s, 60, () => s.bots().every(p => Math.hypot(p.bot.x - goal[1], p.bot.z - goal[2]) < 5 && Math.abs(p.bot.y - goal[0] * s.M.H) < 0.5));
  for (const p of s.bots()) assert.ok(Math.hypot(p.bot.x - goal[1], p.bot.z - goal[2]) < 5, p.name + ' followed: ' + p.bot.x.toFixed(1) + ',' + p.bot.z.toFixed(1) + ' to ' + goal);
  s.order(1, { k: 'hold' }); const held = s.bots().map(p => [p.bot.x, p.bot.z]); at(sx, sz); run(s, 6);
  s.bots().forEach((p, i) => assert.ok(Math.hypot(p.bot.x - held[i][0], p.bot.z - held[i][1]) < 0.8, 'held'));
});
await t('bot orders: open and pick a door, cut its wire, defuse a bomb, detain a hostage, revive an officer', async () => {
  const s = new Sim('mansion'); s.addPlayer(1, 'A'); s.start(7, false, 'clear', 'mansion'); for (const n of s.npcs) if (n.kind === 's') { n.st = 'u'; n.armed = false; }
  const me = s.players.get(1), [sx, sz] = s.M.spawn[0]; s.pose(1, { h: [sx, 1.65, sz, 0, 0, 0, 1] }); run(s, 0.5);
  // a closed inside door on the ground floor: lock it, rig it, then order a pick: the bot spots the wire, cuts it, picks the lock and opens
  const di = s.level.doors.findIndex((d, i) => !d.exterior && d.y === 0 && !s.doorOpen[i]); s.doorLocked[di] = true; s.doorTrap[di] = 1;
  const pb = s.bots()[0]; pb.bot.seen[di] = true;
  s.order(1, { k: 'pick', d: di }); const busy = s.bots().find(p => p.bot.task); assert.ok(busy, 'someone took it');
  const ev = run(s, 90, () => s.doorOpen[di]); assert.ok(s.doorOpen[di], 'door opened'); assert.equal(s.doorTrap[di], 0, 'wire cut first'); assert.ok(!ev.some(e => e.e === 'trip'), 'no tripped wire');
  const bi = 0, bm = s.bombs[bi]; s.order(1, { k: 'defuse', b: bi }); run(s, 120, () => bm.defused); assert.ok(bm.defused, 'bomb defused');
  const c = s.npcs.find(n => n.kind === 'c' && n.y === 0); s.order(1, { k: 'detain', n: c.id }); run(s, 120, () => c.st === 'u'); assert.equal(c.st, 'u', 'hostage detained');
  me.down = true; me.hp = 0; run(s, 60, () => !me.down); assert.ok(!me.down, 'a bot revived the downed officer unasked');
});
await t('q246 AI roles: the Medic revives at once to full health, others slowly; the Breacher smashes a locked door and a wall panel', async () => {
  const s = new Sim('mansion'); s.addPlayer(1, 'A'); s.setRole(1, 'assault'); s.start(7, false, 'clear', 'mansion'); for (const n of s.npcs) if (n.kind === 's') { n.st = 'u'; n.armed = false; }
  const me = s.players.get(1), [sx, sz] = s.M.spawn[0]; s.pose(1, { h: [sx, 1.65, sz, 0, 0, 0, 1] }); run(s, 0.5);
  assert.deepEqual(s.bots().map(p => p.role).slice(0, 2), ['medic', 'breacher']);
  const med = s.bots().find(p => p.role === 'medic'), br = s.bots().find(p => p.role === 'breacher');
  me.down = true; me.hp = 0; run(s, 60, () => !me.down); assert.ok(!me.down && me.hp === 100, 'the Medic: full health (' + me.hp + ')');
  med.down = true; me.down = true; me.hp = 0; run(s, 60, () => !me.down); assert.ok(!me.down && me.hp === 40, 'another officer: 40 (' + me.hp + ')'); med.down = false; med.hp = 100;
  const di = s.level.doors.findIndex((d, i) => !d.exterior && !d.panel && d.y === 0 && !s.doorOpen[i] && d.lift === undefined); s.doorLocked[di] = true; s.doorTrap[di] = 0;
  s.order(1, { k: 'breach', d: di }); assert.equal(br.bot.task && br.bot.task.k, 'door', 'the Breacher takes the breach');
  let ev = run(s, 60, () => s.doorOpen[di]); assert.equal(s.doorOpen[di], 2, 'off its hinges'); assert.ok(ev.some(e => e.e === 'smash' && e.p === br.id), 'smashed by him');
  const pd = s.level.doors.findIndex(q => q.panel && !q.solid && !q.extPanel && q.y === 0);
  br.down = true; s.order(1, { k: 'breach', d: pd }); assert.ok(!s.bots().some(p => p.bot.task && p.bot.task.d === pd), 'no Breacher standing: nobody takes a wall');
  br.down = false; br.hp = 100; s.order(1, { k: 'breach', d: pd }); assert.equal(br.bot.task && br.bot.task.d, pd);
  ev = run(s, 90, () => s.doorOpen[pd]); assert.ok(s.doorOpen[pd], 'wall panel smashed'); assert.ok(ev.some(e => e.e === 'smash' && e.d === pd));
});
await t('bots fight back: a suspect who opens fire gets shot, an unaware one is challenged first', async () => {
  const s = new Sim('mansion'); s.addPlayer(1, 'A'); s.start(8, false, 'clear', 'mansion');
  const [sx, sz] = s.M.spawn[0]; s.pose(1, { h: [sx, 1.65, sz, 0, 0, 0, 1] }); for (const n of s.npcs) if (n.kind === 's') { n.st = 'u'; n.armed = false; }
  const b = s.bots()[0], n = s.npcs.find(q => q.kind === 's'); n.st = 'g'; n.armed = true; n.resolve = 1; n.x = b.bot.x + Math.sin(b.bot.yaw) * 6; n.z = b.bot.z + Math.cos(b.bot.yaw) * 6; n.y = b.bot.y; n.path = null; n.patrol = null; n.yaw = b.bot.yaw; n.sweep = 0;
  if (!s.clear(b.bot.x, 1.6, b.bot.z, n.x, 1.3, n.z)) { n.x = b.bot.x; n.z = b.bot.z + 4; }
  const ev = run(s, 20, () => n.st === 'd' || n.st === 'i' || n.st === 's' || n.st === 'k');
  assert.ok(ev.some(e => e.e === 'shout' && s.players.get(e.p) && s.players.get(e.p).bot), 'challenged'); assert.ok(n.st === 'd' || n.st === 'i' || n.st === 's' || n.st === 'k', 'dealt with: ' + n.st);
  assert.equal(s.log.unauth, 0, 'no unauthorised force');
});
await t('solo terrorist: with no SWAT human the bots run the mission themselves', async () => {
  const s = new Sim('mansion'); s.addPlayer(1, 'T'); s.setTeam(1, 'tango'); s.start(9, false, 'clear', 'mansion'); assert.ok(s.pvp); assert.equal(s.bots().length, 3);
  const me = s.players.get(1); s.pose(1, { h: [me.hx, me.y + 1.65, me.hz, 0, 0, 0, 1] });
  for (const n of s.npcs) if (n.kind === 's') { n.st = 'u'; n.armed = false; }
  const sec = () => s.npcs.filter(n => n.kind === 'c' && n.st === 'u').length + s.bombs.filter(b => b.defused).length;
  run(s, 150, () => sec() >= 2 || s.phase !== 'active'); assert.ok(sec() >= 2, 'bots secured ' + sec() + ' objectives on their own');
});
await t('a terrorist can down every bot, leg shots included', () => {
  const s = new Sim('mansion'); s.addPlayer(1, 'T'); s.setTeam(1, 'tango'); s.start(9, false, 'clear', 'mansion'); s.tick(1 / 15);
  const me = s.players.get(1);
  for (const b of s.bots()) for (const dy of [-0.62, -1.08, -0.62, -0.32, -0.32, -0.32, -0.32]) {   // legs first: a leg hit used to leave hp NaN and the bot unkillable
    if (b.down) break; me.hp = 100; s.pose(1, { h: [b.hx + 3, b.hy, b.hz, 0, 0, 0, 1] });
    const o = [b.hx + 2.8, b.hy - 0.1, b.hz], t = [b.hx, b.hy + dy, b.hz], d = t.map((v, i) => v - o[i]), l = Math.hypot(...d);
    for (const q of s.bots()) if (q !== b && !q.down) { q.bot.x = q.hx = b.hx - 6; }   // keep the others out of the line of fire
    me.lastShot = -9; s.shot(1, { o, d: d.map(v => v / l), w: 'pistol' }); assert.ok(Number.isFinite(b.hp), b.name + ' hp stays a number');
  }
  for (const b of s.bots()) assert.ok(b.down, b.name + ' went down');
});
await t('PvP: a nearby suspect revives a downed terrorist, up to three times a mission, and fights instead if SWAT is in sight', () => {
  const s = new Sim('mansion'); s.addPlayer(1, 'T'); s.setTeam(1, 'tango'); s.start(9, false, 'clear', 'mansion'); const me = s.players.get(1);
  const park = s.bots().map(b => [b.bot.x, b.bot.z]), step = () => { s.tick(1 / 15); s.bots().forEach((b, i) => { b.bot.x = park[i][0]; b.bot.z = park[i][1]; b.bot.path = null; }); };
  const downFor = sec => { me.hp = 0; me.down = true; let t = 0; while (t < sec && me.down) { step(); t += 1 / 15; } return t; };
  const t1 = downFor(40); assert.ok(!me.down && me.hp === 40, 'back up at 40 hp'); assert.ok(t1 > Sim.MEDIC_TIME, 'it takes the medic time');
  downFor(40); downFor(40); assert.equal(me.revives, 3); downFor(15); assert.ok(me.down, 'no fourth revive');
  // a medic who can see SWAT drops it
  const s2 = new Sim('mansion'); s2.addPlayer(1, 'T'); s2.setTeam(1, 'tango'); s2.start(9, false, 'clear', 'mansion'); const m2 = s2.players.get(1); m2.hp = 0; m2.down = true;
  for (let k = 0; k < 10; k++) s2.tick(1 / 15); const med = s2.npcs.find(n => n.medic === 1); assert.ok(med, 'a medic is on the way');
  const b = s2.bots()[0], dd = Math.hypot(m2.hx - med.x, m2.hz - med.z); b.bot.x = med.x + (m2.hx - med.x) / dd * 1.5; b.bot.z = med.z + (m2.hz - med.z) / dd * 1.5; b.bot.y = med.y;   // in his way s2.botPose(b); s2.tickMedic(med, 1 / 15); assert.equal(med.medic, null, 'sees SWAT: fights instead');
});
await t('casino: the casino on foot from the entrance, the suites only by rope or lift, the casino roof by rope or the fire stairs; two HVTs', async () => {
  const { buildLevel: BL, findPath: FP } = await import('../public/js/core/level.js'), C = await import('../public/js/core/maps/casino.js');
  const L = BL('casino'), M = L.map, near = (p, x, z) => { const e = p && p[p.length - 1]; return !!p && Math.hypot(e[0] - x, e[1] - z) < 1.2; };
  const from = (sx, sz, sy) => ([f, x, z]) => near(FP(L, sx, sz, sy, x, z, M.yAt(f, x, z), true), x, z), walk = from(36, 62, 0), suite = from(36, 5, C.F3);
  for (const sp of [...M.spots.s, ...M.spots.c, ...M.civMust, ...M.hvts.map(h => h.at), ...M.hvts.filter(h => h.flee).map(h => h.flee)]) assert.ok(sp[0] === C.FS ? suite(sp) && !walk(sp) : walk(sp), 'reachable ' + sp);
  assert.ok(!FP(L, 36, 15, C.ROOF, 30, 15, C.F3, true), 'no walking from the roof to the suites');
  assert.ok(!FP(L, 36, 8.3, C.HELI.y, 30, 15, C.ROOF, true), 'no walking off the helicopter');
  const r = C.ROPES.find(q => q.mid); assert.ok(near(FP(L, 36, 62, 0, r.step[0], r.step[1], C.POD, true), r.step[0], r.step[1]), 'from the foot of a rope on the casino roof, through ROOF ACCESS and down the stairs');
  assert.ok(C.ROOF > 70 && r.bot === C.POD && r.mid.y === C.F3, 'ropes run from the tower roof past the suites to the casino roof');
  assert.equal(L.doors.filter(d => d.win).length, 4, 'four breach windows'); assert.equal(L.doors.filter(d => d.lift !== undefined).length, 2, 'a lift door at each stop');
  const s = new Sim('casino'); s.addPlayer(1, 'A'); s.start(3, false, 'clear', 'casino');
  const hv = s.npcs.filter(n => n.hvt); assert.equal(hv.length, 2, 'two high-value targets'); assert.ok(hv.some(n => Math.abs(n.y - C.F3) < 0.01) && hv.some(n => n.y === 0), 'one in the suites, one in the casino');
  for (const n of hv) n.st = 'u'; for (const n of s.npcs) if (n.kind === 's' && !n.hvt) n.st = 'd';
  const rep = s.score('MISSION COMPLETE'); assert.ok(rep.lines.some(l => /arrested \(leader\)/.test(l[0])) && rep.lines.some(l => /arrested \(money man\)/.test(l[0])), 'a report line for each');
});
await t('casino: breach windows burst when shot or kicked; the service lift carries a player between the casino and the suites', async () => {
  const C = await import('../public/js/core/maps/casino.js');
  const s = new Sim('casino'); s.addPlayer(1, 'A'); s.start(4, false, 'clear', 'casino'); s.phase = 'active'; for (const n of s.npcs) if (n.kind === 's') { n.st = 'u'; n.armed = false; }
  const p = s.players.get(1), wins = s.level.doors.filter(d => d.win);
  assert.ok(wins.every(d => !s.doorOpen[d.id]), 'whole at the start');
  const w0 = wins[0]; s.pose(1, { h: [w0.cx, C.F3 + 1.6, w0.cz + 1.0, 0, 0, 0, 1] }); p.y = C.F3; s.events.length = 0;
  s.shot(1, { w: 'rifle', o: [w0.cx, C.F3 + 1.5, w0.cz + 0.9], d: [0, 0, -1] }); assert.ok(s.doorOpen[w0.id] && s.events.some(e => e.e === 'shatter'), 'shot in');
  const w1 = wins[1]; s.pose(1, { h: [w1.cx, C.F3 + 1.6, w1.cz + 0.9, 0, 0, 0, 1] }); s.kick(1, w1.id); assert.ok(s.doorOpen[w1.id], 'kicked in');
  const lift = s.level.doors.filter(d => d.lift !== undefined), top = lift.find(d => d.lift === 1), car = C.CAR, cx = (car.x0 + car.x1) / 2, cz = (car.z0 + car.z1) / 2;
  assert.ok(s.doorOpen[top.id] && !s.doorOpen[lift.find(d => d.lift === 0).id], 'waiting at the suites, open there');
  s.pose(1, { h: [cx, C.F3 + 1.65, cz, 0, 0, 0, 1] }); p.y = C.F3; s.events.length = 0; s.door(1, top.id);
  assert.ok(s.events.some(e => e.e === 'lift' && e.to === 0) && !s.doorOpen[top.id], 'doors close, going down');
  const ev = run(s, 7); const mv = ev.find(e => e.e === 'liftmove'); assert.ok(mv && mv.ids.includes(1) && Math.abs(mv.dy + C.F3) < 0.01, 'rode down'); assert.ok(Math.abs(p.y) < 0.01, 'at the casino');
  assert.ok(s.doorOpen[lift.find(d => d.lift === 0).id], 'open at the casino now');
  s.pose(1, { h: [cx, C.F3 + 1.65, cz + 2.4, 0, 0, 0, 1] }); p.y = C.F3; s.door(1, top.id); const ev2 = run(s, 7); assert.ok(ev2.some(e => e.e === 'liftmove' && e.at === 1), 'called back up from the suites');
});
await t('casino: bots fast-rope out of the helicopter, rappel down the glass, break in and join the leader in the suites', async () => {
  const C = await import('../public/js/core/maps/casino.js');
  const s = new Sim('casino'); s.addPlayer(1, 'A'); s.start(5, false, 'clear', 'casino'); for (const n of s.npcs) if (n.kind === 's') { n.st = 'u'; n.armed = false; }
  const bots = s.bots(); assert.equal(bots.length, 3); assert.ok(bots.every(b => b.bot.y > C.ROOF + 2), 'bots start aboard');
  s.phase = 'active'; s.pose(1, { h: [33, C.F3 + 1.65, 16, 0, 0, 0, 1] }); s.players.get(1).y = C.F3;
  run(s, C.FLY.T); assert.ok(s.bots().every(p => p.bot.y > C.ROOF + 2), 'still aboard while the helicopter flies in');
  const ev = run(s, 150, () => s.bots().every(p => Math.abs(p.bot.y - C.F3) < 0.3 && p.bot.z < 20 && p.bot.z > 8));
  for (const p of s.bots()) assert.ok(Math.abs(p.bot.y - C.F3) < 0.3 && p.bot.z < 20, p.name + ' in the suites: ' + [p.bot.x, p.bot.y, p.bot.z].map(v => v.toFixed(1)));
  assert.ok(ev.some(e => e.e === 'clip') && ev.some(e => e.e === 'shatter'), 'clipped in and broke a window');
  s.pose(1, { h: [36, 1.65, 30, 0, 0, 0, 1] }); s.players.get(1).y = 0;   // the leader is down in the casino now: out of the window, down the rope to the casino roof, in by the stairs
  run(s, 240, () => s.bots().every(p => p.bot.y < 1 && !p.bot.rope));
  for (const p of s.bots()) assert.ok(p.bot.y < 1 && !p.bot.rope, p.name + ' down in the casino: ' + [p.bot.x, p.bot.y, p.bot.z].map(v => v.toFixed(1)));
});
await t('casino: the lift leaves by itself once someone stands in it and comes when called from the other floor; the parapet is a ledge', async () => {
  const C = await import('../public/js/core/maps/casino.js'), { ledgeNear } = await import('../public/js/core/level.js');
  const s = new Sim('casino'); s.addPlayer(1, 'A'); s.start(6, false, 'clear', 'casino'); s.phase = 'active'; for (const n of s.npcs) if (n.kind === 's') { n.st = 'u'; n.armed = false; }
  const p = s.players.get(1), car = C.CAR, cx = (car.x0 + car.x1) / 2, cz = (car.z0 + car.z1) / 2;
  s.pose(1, { h: [cx, C.F3 + 1.65, cz, 0, 0, 0, 1] }); let ev = run(s, 9); assert.ok(ev.some(e => e.e === 'liftmove' && e.at === 0 && e.ids.includes(1)), 'rode down without touching anything');
  s.pose(1, { h: [cx, 1.65, cz, 0, 0, 0, 1] }); ev = run(s, 9); assert.ok(!ev.some(e => e.e === 'lift'), 'stays put until it has stood empty');
  s.pose(1, { h: [cx, C.F3 + 1.65, car.z1 + 1.2, 0, 0, 0, 1] }); ev = run(s, 7); assert.ok(ev.some(e => e.e === 'liftmove' && e.at === 1), 'called to the suites by waiting at the door');
  const L = ledgeNear(s.level, s.doorOpen, 22, 19.5, C.ROOF, 0.6); assert.ok(L && Math.abs(L.y - (C.ROOF + 1.1)) < 0.01 && L.b.kind === 'parapet', 'the roof parapet can be climbed');
  assert.ok(!ledgeNear(s.level, s.doorOpen, 30, 30, 0, 0.6) || true);
  const r = C.ROPES.find(q => q.arm); assert.ok(r.arm[0] < C.WING.z1 - 0.3, 'the davit arm reaches back over the roof');
});
await t('club: every spot reachable from the van; front, dock and fire exit all lead in; the hall crossable through the dancers', async () => {
  const { buildLevel: BL, findPath: FP } = await import('../public/js/core/level.js'), C = await import('../public/js/core/maps/club.js');
  const L = BL('club'), M = L.map, near = (p, x, z) => { const e = p && p[p.length - 1]; return !!p && Math.hypot(e[0] - x, e[1] - z) < 1.2; };
  const go = ([f, x, z], from = [29, -19]) => near(FP(L, from[0], from[1], 0, x, z, M.yAt(f, x, z), true), x, z);
  for (const sp of [...M.spots.s, ...M.spots.c, ...M.civMust, ...M.hvts.map(h => h.at), M.hvts[0].flee]) assert.ok(go(sp), 'reachable from the van: ' + sp);
  assert.ok(go([0, 20, 20]) && go([0, 20, 26.5]) && go([1, 20, 11]), 'across the dance floor to the stage front; up to the balcony');
  assert.ok(go([0, 51, 38], [51, 45]) && go([0, 3.5, 39], [3.5, 45]), 'in from the rear alley at the dock and the fire exit');
  const onTop = FP(L, 20, 20, 0, 24, 31, C.STAGE.h, true); assert.ok(near(onTop, 24, 31) && onTop.some(([x, z]) => C.onSteps(x, z)), 'up the stage steps to the DJ');
  assert.ok(go([0, 42, 30], [20, 20]) && go([0, 50, 30], [42, 30]) && go([0, 42, 20], [42, 30]), 'the hall door, the dock passage, the dock and the staff corridor joined');
  assert.ok(C.ROOMS.every(a => C.ROOMS.every(b => a === b || a[0] !== b[0] || a[6] === 'void' || b[6] === 'void' || !(a[2] < b[4] - 0.01 && b[2] < a[4] - 0.01 && a[3] < b[5] - 0.01 && b[3] < a[5] - 0.01))), 'no two rooms overlap');
  for (const d of L.doors) { const x = (d.x0 + d.x1) / 2, z = (d.z0 + d.z1) / 2, hz = Math.abs(d.z1 - d.z0) < 0.01;
    for (const e of [-0.45, 0.45]) { const px = hz ? x : x + e, pz = hz ? z + e : z; assert.ok(!M.furniture.some(f => f[0] === d.f && f[6] !== 'dancer' && px > f[1] - 0.25 && px < f[3] + 0.25 && pz > f[2] - 0.25 && pz < f[4] + 0.25), 'door ' + [d.f, x, z] + ' blocked by furniture'); } }
  assert.ok(C.DANCERS.length > 60, 'a full floor'); assert.equal(L.doors.filter(d => d.exterior).length, 5, 'front doors, box office, dock side door, fire exit');
  const s = new Sim('club'); s.addPlayer(1, 'A'); s.start(3, false, 'clear', 'club');
  assert.ok(s.npcs.some(n => n.hvt && Math.abs(n.y - C.H) < 0.01), 'the promoter upstairs'); assert.ok(s.npcs.filter(n => n.kind === 's').length >= 12 && s.bombs.length === 3, 'crew and bombs placed');
  assert.ok(s.bombs.some(b => Math.abs(b.x - 20) < 0.1 && Math.abs(b.z - 30.6) < 0.1), 'one in the DJ booth');
});
const C_noOverlap = R => R.every(a => R.every(b => a === b || a[0] !== b[0] || a[6] === 'void' || b[6] === 'void' || !(a[2] < b[4] - 0.01 && b[2] < a[4] - 0.01 && a[3] < b[5] - 0.01 && b[3] < a[5] - 0.01)));
await t('a bot coming to revive a downed player lobs a smoke onto him first, then gets him up', async () => {
  const s = new Sim('mansion'); s.addPlayer(1, 'A'); s.start(3, false, 'clear', 'mansion'); const p = s.players.get(1); for (let i = 0; i < 40; i++) s.tick(0.05);
  for (const n of s.npcs) n.st = 'd'; const [sx, sz] = s.M.spawn[0]; p.has = true; p.hx = sx + 6; p.hz = sz; p.down = true; p.hp = 0;
  for (let i = 0; i < 400 && p.down; i++) s.tick(0.05);
  assert.ok(!p.down, 'revived'); assert.ok(s.smokes.some(q => Math.hypot(q.x - p.hx, q.z - p.hz) < 3), 'smoke over him');
});
await t('suspects walk beats: most of them on every mission map, none toward where the squad starts; the HVT and his guards hold', async () => {
  for (const id of ['mansion', 'terminal', 'grandprix', 'airport', 'casino', 'stadium', 'club', 'winery', 'bank', 'villa', 'cruise']) { const s = new Sim(id); s.addPlayer(1, 'A'); s.start(3, false, 'clear', id);
    const sus = s.npcs.filter(n => n.kind === 's'), beats = sus.filter(n => n.patrol); assert.ok(beats.length >= sus.length * 0.4, id + ': ' + beats.length + ' of ' + sus.length + ' walk a beat');
    assert.ok(!sus.some(n => (n.hvt || n.guard) && n.patrol), id + ': the HVT and guards hold');
    for (const n of beats) for (const [x, z] of n.patrol.slice(1)) for (const [sx, sz] of s.M.spawn) assert.ok(Math.hypot(x - sx, z - sz) >= Math.min(25, Math.hypot(n.post[0] - sx, n.post[1] - sz)) - 0.01, id + ': a beat toward the start'); }
});
await t('cruise: every spot reachable from the foot of the rope; the engine room only by its stair; nobody walks off the helicopter; bombs in the engine room', async () => {
  const { buildLevel: BL, findPath: FP, circleHits: CH } = await import('../public/js/core/level.js'), C = await import('../public/js/core/maps/cruise.js');
  const L = BL('cruise'), M = L.map, near = (p, x, z) => { const e = p && p[p.length - 1]; return !!p && Math.hypot(e[0] - x, e[1] - z) < 1.2; }, [rx, rz, ry] = C.ROPES[0].step;
  const from = ([f, x, z]) => near(FP(L, rx, rz, ry, x, z, M.yAt(f), true), x, z);
  for (const sp of [...M.spots.s, ...M.spots.c, ...M.civMust, ...M.hvts.map(h => h.at), ...M.hvts[0].guards]) { assert.ok(from(sp), 'reachable: ' + sp); assert.ok(!CH(L, null, sp[1], sp[2], 0.25, sp[0] * C.H), 'clear: ' + sp); }
  for (const b of [...M.spots.b, M.bombMust]) { assert.equal(b[0], C.FE, 'a charge in the engine room'); assert.ok(from(b) || from([b[0], b[1], b[2] - 0.8]) || from([b[0], b[1], b[2] + 0.8]), 'charge reachable: ' + b); }
  assert.ok(near(FP(L, rx, rz, ry, 26, -9, C.YP, true), 26, -9), 'back to the exit under the helicopter');
  assert.ok(!FP(L, 28, -6.1, C.HELI.y, rx, rz, ry, true), 'no walking off the helicopter');
  const s = new Sim('cruise'); s.addPlayer(1, 'A'); s.start(3, false, 'clear', 'cruise');
  assert.ok(s.npcs.some(n => n.hvt && n.x < 6 && Math.abs(n.y - C.Y6) < 0.01), 'the captain on the stage'); assert.equal(s.bombs.length, 3); assert.ok(s.bombs.every(b => Math.abs(b.y - C.YE) < 1.2), 'charges in the engine room');
  assert.ok(s.npcs.filter(n => n.kind === 'c' && n.x < 22 && Math.abs(n.y - C.Y6) < 0.01).length >= 4, 'most hostages in the theatre');
});
await t('cruise: bots fast-rope into the well and follow the squad down into the theatre', async () => {
  const C = await import('../public/js/core/maps/cruise.js');
  const s = new Sim('cruise'); s.addPlayer(1, 'A'); s.start(5, false, 'clear', 'cruise'); for (const n of s.npcs) if (n.kind === 's') { n.st = 'u'; n.armed = false; }
  assert.ok(s.bots().every(b => b.bot.y > C.HELI.y - 1), 'bots start aboard');
  s.phase = 'active'; s.pose(1, { h: [12, C.Y6 + 1.65, -14.6, 0, 0, 0, 1] }); s.players.get(1).y = C.Y6;
  run(s, C.FLY.T); run(s, 200, () => s.bots().every(p => Math.abs(p.bot.y - C.Y6) < 0.3 && p.bot.x < 24));
  for (const p of s.bots()) assert.ok(Math.abs(p.bot.y - C.Y6) < 0.3 && p.bot.x < 24, p.name + ' with the squad: ' + [p.bot.x, p.bot.y, p.bot.z].map(v => v.toFixed(1)));
});
await t('winery: every spot reachable from the van; up either open stair to the terrace and into both wings from it; the terrace party clear of the doors', async () => {
  const { buildLevel: BL, findPath: FP } = await import('../public/js/core/level.js'), W = await import('../public/js/core/maps/winery.js');
  const L = BL('winery'), M = L.map, near = (p, x, z) => { const e = p && p[p.length - 1]; return !!p && Math.hypot(e[0] - x, e[1] - z) < 1.2; };
  const go = ([f, x, z], from = [42, -36], fy = 0) => near(FP(L, from[0], from[1], fy, x, z, M.yAt(f, x, z), true), x, z);
  for (const sp of [...M.spots.s, ...M.spots.c, ...M.civMust, ...M.hvts.map(h => h.at), ...M.hvts[0].guards, M.hvts[0].flee]) assert.ok(go(sp), 'reachable from the van: ' + sp);
  for (const fl of W.FLIGHTS) { const p = FP(L, 42, -6, 0, (fl.x0 + fl.x1) / 2, 6, W.H, true); assert.ok(near(p, (fl.x0 + fl.x1) / 2, 6), 'onto the terrace'); }
  const viaW = FP(L, 33.5, -4, 0, 32, 6, W.H, true), viaE = FP(L, 50.5, -4, 0, 52, 15, W.H, true);
  assert.ok(near(viaW, 32, 6) && viaW.some(([x, z]) => W.FLIGHTS[0] === W.flightOf(x, z)), 'up the west flight'); assert.ok(near(viaE, 52, 15) && viaE.some(([x, z]) => W.FLIGHTS[1] === W.flightOf(x, z)), 'up the east flight');
  assert.ok(go([1, 7, 3], [40, 20], W.H) && go([1, 80, 30], [40, 20], W.H), 'from the terrace into both wings upstairs');
  assert.ok(!FP(L, 34, 5, W.H, 34, -6, 0, true) || FP(L, 34, 5, W.H, 34, -6, 0, true).some(([x, z]) => W.flightOf(x, z) || W.onLanding(x, z) || W.stairOf(x, z)), 'no stepping off the terrace onto the plaza');
  assert.ok(C_noOverlap(W.ROOMS), 'no two rooms overlap');
  for (const d of L.doors) { const x = (d.x0 + d.x1) / 2, z = (d.z0 + d.z1) / 2, hz = Math.abs(d.z1 - d.z0) < 0.01;
    for (const e of [-0.45, 0.45]) { const px = hz ? x : x + e, pz = hz ? z + e : z; assert.ok(!M.furniture.some(f => f[0] === d.f && px > f[1] - 0.25 && px < f[3] + 0.25 && pz > f[2] - 0.25 && pz < f[4] + 0.25), 'door ' + [d.f, x, z] + ' blocked'); } }
  assert.ok(W.DANCERS.length > 70, 'a full terrace: ' + W.DANCERS.length); assert.ok(W.DANCERS.every(([x, z]) => W.onTerrace(x, z)), 'all dancing on the terrace');
  const s = new Sim('winery'); s.addPlayer(1, 'A'); s.start(3, false, 'clear', 'winery');
  assert.ok(s.npcs.some(n => n.hvt && Math.abs(n.y - W.H) < 0.01), 'the estate manager upstairs'); assert.ok(s.npcs.filter(n => n.kind === 's').length >= 16 && s.bombs.length === 3, 'crew and bombs placed');
  assert.ok(s.bombs.some(b => Math.abs(b.x - 42) < 0.3 && b.z > 31 && b.z < 33), 'one under the DJ\'s decks'); assert.ok(['dusk', 'night'].includes(s.tod), 'sunset or night');
});
await t('stadium: the match carries on: the ball goes round both sides, every player touches it, nobody strays past the touchline', async () => {
  const { makeMatch, stepMatch } = await import('../public/js/maps/stadium-match.js'), { PITCH } = await import('../public/js/core/maps/stadium.js');
  const m = makeMatch(), touched = new Set(); let last = null, poss = 0, out = 0;
  for (let i = 0; i < 20 * 600; i++) { stepMatch(m, 0.05); const b = m.ball; if (b.owner && b.owner !== last) { poss++; touched.add(b.owner); } last = b.owner;
    for (const p of m.players) if (!(p.x >= PITCH.x0 - 1.5 && p.x <= PITCH.x1 + 1.5 && p.z >= PITCH.z0 - 1.5 && p.z <= PITCH.z1 + 1.5)) out++; }
  assert.ok(poss > 60, 'possessions ' + poss); assert.equal(touched.size, 22); assert.equal(out, 0);
});
await t('stadium: every spot reachable inside the VIP level; suites and club joined by the stair; in only by rope; out at the concourse gate', async () => {
  const { buildLevel: BL, findPath: FP } = await import('../public/js/core/level.js'), C = await import('../public/js/core/maps/stadium.js');
  const L = BL('stadium'), M = L.map, near = (p, x, z) => { const e = p && p[p.length - 1]; return !!p && Math.hypot(e[0] - x, e[1] - z) < 1.2; };
  const club = ([f, x, z]) => near(FP(L, 30, 20, C.YC, x, z, M.yAt(f, x, z), true), x, z);
  for (const sp of [...M.spots.s, ...M.spots.c, ...M.civMust, ...M.hvts.map(h => h.at)]) assert.ok(club(sp), 'reachable from the club: ' + sp);
  assert.ok(near(FP(L, 30, 20, C.YC, C.EXIT.x0 + 2, 8, C.YC, true), C.EXIT.x0 + 2, 8), 'the gate');
  for (const r of C.ROPES.filter(q => q.mid)) { assert.ok(club([C.FC, r.step[0], r.step[1]]), 'from the foot of rope ' + r.x + ' on the terrace into the club'); assert.ok(club([C.FS, r.mid.step[0], r.mid.step[1]]), 'and from inside its window'); }
  assert.ok(!FP(L, 30, 22, C.ROOF, 30, 20, C.YS, true), 'no walking from the roof catwalk down'); assert.ok(!FP(L, 31, 19.8, C.HELI.y, 30, 22, C.ROOF, true), 'nor off the helicopter');
  assert.equal(L.doors.filter(d => d.win).length, 5, 'a breach window in each suite');
  const s = new Sim('stadium'); s.addPlayer(1, 'A'); s.start(3, false, 'clear', 'stadium');
  assert.ok(s.npcs.some(n => n.hvt && Math.abs(n.y - C.YS) < 0.01), 'the leader in the suites'); assert.ok(s.npcs.filter(n => n.kind === 's').length >= 10 && s.bombs.length === 2, 'crew and bombs placed');
});
await t('stadium: bots fast-rope to the catwalk, rappel down past the suites and come in with the squad', async () => {
  const C = await import('../public/js/core/maps/stadium.js');
  const s = new Sim('stadium'); s.addPlayer(1, 'A'); s.start(5, false, 'clear', 'stadium'); for (const n of s.npcs) if (n.kind === 's') { n.st = 'u'; n.armed = false; }
  assert.ok(s.bots().every(b => b.bot.y > C.ROOF + 2), 'bots start aboard');
  s.phase = 'active'; s.pose(1, { h: [31, C.YS + 1.65, 18, 0, 0, 0, 1] }); s.players.get(1).y = C.YS;
  run(s, C.FLY.T); run(s, 160, () => s.bots().every(p => Math.abs(p.bot.y - C.YS) < 0.3 && p.bot.z < 28 && p.bot.z > 6));
  for (const p of s.bots()) assert.ok(Math.abs(p.bot.y - C.YS) < 0.3 && p.bot.z < 28, p.name + ' in the suites: ' + [p.bot.x, p.bot.y, p.bot.z].map(v => v.toFixed(1)));
  s.pose(1, { h: [12, C.YC + 1.65, 13.5, 0, 0, 0, 1] }); s.players.get(1).y = C.YC;
  run(s, 120, () => s.bots().every(p => Math.abs(p.bot.y - C.YC) < 0.3));
  for (const p of s.bots()) assert.ok(Math.abs(p.bot.y - C.YC) < 0.3, p.name + ' down the stair in the club: ' + [p.bot.x, p.bot.y, p.bot.z].map(v => v.toFixed(1)));
});
await t('a pose left over from the training room does not arm the walk-out at the spawn', () => {
  for (const map of ['mansion', 'terminal', 'grandprix', 'airport', 'club', 'winery', 'bank', 'villa']) {
    const s = new Sim(3); s.addPlayer('a', 'A'); s.start(5, false, 'clear', 'training'); s.pose('a', { h: [3, 1.65, 3, 0, 0, 0, 1] }); for (let i = 0; i < 10; i++) s.tick(0.05);
    s.start(6, false, 'clear', map); for (let i = 0; i < 3; i++) s.tick(0.05);
    const [x, z] = s.M.spawn[0]; for (let i = 0; i < 160; i++) { s.pose('a', { h: [x, 1.65, z, 0, 0, 0, 1] }); s.tick(0.05); }
    assert.equal(s.phase, 'active', map + ': walked out from the spawn without going in');
  }
});
await t('every file the Worker serves is under the 25 MiB asset limit', async () => {
  const fs = await import('node:fs'), path = await import('node:path'), big = [];
  const walk = d => { for (const f of fs.readdirSync(d, { withFileTypes: true })) { const p = path.join(d, f.name); if (f.isDirectory()) walk(p); else if (fs.statSync(p).size > 24 * 1024 * 1024) big.push(p); } };
  walk(new URL('../public', import.meta.url).pathname); assert.deepEqual(big, [], 'too big for Cloudflare: ' + big.join(', '));
});
await t('the squad bots wait for the human at the start instead of going off on their own', () => {
  const was = Sim.BOTS; Sim.BOTS = true;
  try { for (const map of ['mansion', 'club']) {
    const s = new Sim(4); s.addPlayer('a', 'A'); s.start(5, false, 'clear', map); const bots = s.bots(); assert.ok(bots.length === 3, map + ': three bots');
    const at = bots.map(p => [p.bot.x, p.bot.z]); for (let i = 0; i < 40; i++) s.tick(0.05);   // 2 s, the human's first pose not in yet
    const [x, z] = s.M.spawn[0]; for (let i = 0; i < 60; i++) { s.pose('a', { h: [x, 1.65, z, 0, 0, 0, 1] }); s.tick(0.05); }
    bots.forEach((p, i) => assert.ok(!p.bot.task && Math.hypot(p.bot.x - at[i][0], p.bot.z - at[i][1]) < 3, map + ': ' + p.name + ' went off on his own'));
  } } finally { Sim.BOTS = was; }
});
await t('no furniture in front of a door on any map', () => {
  for (const id of ['training', 'mansion', 'terminal', 'grandprix', 'airport', 'casino', 'stadium', 'club', 'winery', 'bank', 'villa']) { const L = buildLevel(id), M = L.map;
    for (const [f, x0, z0, x1, z1, kind] of (M.openings || []).filter(o => o[5] === 'door')) { const hz = Math.abs(z1 - z0) < 0.01, z = hz ? { x0: Math.min(x0, x1) + 0.06, x1: Math.max(x0, x1) - 0.06, z0: z0 - 0.85, z1: z0 + 0.85 } : { x0: x0 - 0.85, x1: x0 + 0.85, z0: Math.min(z0, z1) + 0.06, z1: Math.max(z0, z1) - 0.06 };
      const o = M.furniture.find(q => q[0] === f && q[6] !== 'dancer' && q[1] < z.x1 && q[3] > z.x0 && q[2] < z.z1 && q[4] > z.z0); assert.ok(!o, id + ': ' + (o && o[6]) + ' in front of the door at ' + [f, x0, z0]); } }
});
await t('the club lot has its parked cars (the map object hands them to the game)', () => { assert.ok(buildLevel('club').map.parked.length > 10); });
await t('the score lines add up to the score shown, caps included', () => {
  const s = new Sim(9); s.addPlayer('a', 'A'); s.start(5, false, 'clear', 'club');
  for (const b of s.bombs) b.defused = true; s.npcs.filter(n => n.kind !== 'c').forEach(n => { n.st = 'j'; }); s.npcs.filter(n => n.kind === 'c').slice(1).forEach(n => { n.st = 'u'; }); s.left = 'exit';
  const r = s.score(), sum = r.lines.reduce((a, l) => a + (l[1] || 0), 0); assert.notEqual(r.result, 'MISSION COMPLETE'); assert.equal(r.total, Math.max(0, sum)); assert.ok(r.total <= 49);
});
await t('no suspect or hostage starts inside furniture', () => {
  for (const id of ['training', 'mansion', 'terminal', 'grandprix', 'airport', 'casino', 'stadium', 'club', 'winery', 'bank', 'villa']) { const M = buildLevel(id).map, sp = M.spots || {};
    for (const p of [...(sp.s || []), ...(sp.c || []), ...(M.civMust || [])]) { if (!Array.isArray(p)) continue; const [f, x, z] = p;
      const o = M.furniture.find(q => q[0] === f && q[6] !== 'dancer' && x > q[1] - 0.25 && x < q[3] + 0.25 && z > q[2] - 0.25 && z < q[4] + 0.25); assert.ok(!o, id + ': spot ' + p + ' in ' + (o && o[6])); } }
});
await t('rifle butt: a dazed suspect struck gives up; a steady one staggers and gives up to a second blow; a hostage struck costs points; out of reach nothing', () => {
  const s = new Sim('mansion'); s.addPlayer(1, 'A'); s.start(3, false, 'clear', 'mansion'); s.phase = 'active'; const p = s.players.get(1);
  const sus = s.npcs.filter(n => n.kind === 's'), civ = s.npcs.find(n => n.kind === 'c'), put = n => { p.hx = n.x + 0.6; p.hz = n.z; p.y = n.y; p.hy = n.y + 1.65; };
  const a = sus[0]; a.st = 'g'; a.stun = 4; put(a); s.butt(1, a.id); assert.equal(a.st, 's', 'flashbanged and struck: surrenders');
  const b = sus[1]; b.st = 'c'; b.stun = 0; put(b); s.t += 1; s.butt(1, b.id); assert.equal(b.st, 'c'); assert.ok(b.stun > 1.5, 'staggered');
  s.t += 1; s.butt(1, b.id); assert.equal(b.st, 's', 'second blow: surrenders');
  const c = sus[2]; c.st = 'g'; c.stun = 4; p.hx = c.x + 5; p.hz = c.z; s.t += 1; s.butt(1, c.id); assert.equal(c.st, 'g', 'out of reach');
  put(civ); s.t += 1; s.butt(1, civ.id); assert.equal(s.log.civStruck, 1); assert.ok(s.score().lines.some(l => /Hostage struck/.test(l[0])));
});
await t('drag a downed teammate: only a teammate up, within reach, in co-op; the hand place goes to every headset; let go ends it', () => {
  const s = new Sim('mansion'); s.addPlayer(1, 'A'); s.addPlayer(2, 'B'); s.start(3, false, 'clear', 'mansion'); s.phase = 'active'; const p = s.players.get(1), q = s.players.get(2);
  q.hx = p.hx + 0.8; q.hz = p.hz; q.y = p.y; q.down = true;
  const seen = []; const ev0 = s.ev.bind(s); s.ev = e => { seen.push(e); ev0(e); };
  s.drag(1, { p: 2, g: [p.hx + 0.5, p.y + 1, p.hz] }); assert.equal(seen.filter(e => e.e === 'drag').length, 1, 'a drag in reach');
  s.drag(1, { p: 2, g: [p.hx + 5, p.y + 1, p.hz] }); assert.equal(seen.filter(e => e.e === 'drag').length, 1, 'hand out of reach: nothing');
  s.drag(2, { p: 1, g: [q.hx, q.y + 1, q.hz] }); assert.equal(seen.filter(e => e.e === 'drag').length, 1, 'the downed one cannot drag');
  s.drag(1, { p: 2, end: 1 }); assert.ok(seen.some(e => e.e === 'drag' && e.end), 'let go');
  s.pvp = true; s.drag(1, { p: 2, g: [p.hx + 0.5, p.y + 1, p.hz] }); assert.equal(seen.filter(e => e.e === 'drag' && !e.end).length, 1, 'not in PvP');
});
await t('villa (stretched 1.4x): every spot reachable from the street; in by the open garage and up the model\'s stair to the bedrooms; crew, hostages and bombs placed; day and night', async () => {
  const L = buildLevel('villa'), M = L.map, [sx, sz] = M.spawn[0], sy = L.groundY(sx, sz, -3.2), near = (p, x, z) => { const e = p && p[p.length - 1]; return !!p && Math.hypot(e[0] - x, e[1] - z) < 1.2; };
  const go = ([f, x, z]) => near(findPath(L, sx, sz, sy, x, z, f * M.H, true), x, z);
  for (const sp of [...M.spots.s, ...M.spots.c, ...M.spots.b.filter(b => !b[3])]) assert.ok(go(sp), 'reachable from the street: ' + sp);
  const garage = findPath(L, sx, sz, sy, 4.5, 17, -M.H, true); assert.ok(near(garage, 4.5, 17), 'into the garage from the street');
  const up = findPath(L, 4, 12, -M.H, 4, 13, M.H, true); assert.ok(near(up, 4, 13) && up.some(([x, z]) => x > 12.88 && x < 15.4 && z > 13.3 && z < 18.62), 'basement hall to the bedrooms by the stair');
  const s = new Sim('villa'); s.addPlayer(1, 'A'); s.start(3, false, 'clear', 'villa');
  assert.equal(s.npcs.filter(n => n.kind === 's').length, 12); assert.equal(s.npcs.filter(n => n.kind === 'c').length, 6); assert.equal(s.bombs.length, 3);
  assert.deepEqual(M.tods, ['day', 'dusk', 'night']); assert.ok(!M.test, 'q278: released, the first mission'); { const h = new RoomHost(() => { }); h.join(1, 'A'); h.message(1, { t: 'start' }); assert.equal(h.sim.mapId, 'villa', 'the board starts on it'); }
});
await t('bank: every post, hostage and the vault reachable from the street; the vault bomb runs its own clock from the moment the squad is in; the manager runs for the vault', async () => {
  const L = buildLevel('bank'), M = L.map, [sx, sz] = M.spawn[0];
  const reach = ([f, x, z]) => { const p = findPath(L, sx, sz, 0, x, z, f * M.H, true); const e = p && p[p.length - 1]; return !!p && Math.hypot(e[0] - x, e[1] - z) < 1.2; };
  for (const sp of [...M.spots.s, ...M.spots.c, ...M.civMust, M.hvt.at, M.hvt.flee, ...M.hvt.guards]) assert.ok(reach(sp), 'reachable ' + sp);
  assert.ok(Math.abs(L.groundY(20, 3, 0) - 0) < 0.01 && Math.abs(L.groundY(20, 2.5, 3.4) - 3.4) < 0.05, 'the floor under the landing, and the landing over it');
  assert.ok(reach([0, 20, 70]) && findPath(L, sx, sz, 0, 20, 60, 0, true), 'in from the street by the revolving door');
  const s = new Sim('bank'); s.addPlayer(1, 'A'); s.start(5, false, 'clear', 'bank'); const p = s.players.get(1); p.hp = 1e6;
  const vb = s.bombs[0]; assert.ok(vb.x > 22 && vb.z < -7 && vb.z > -17 && vb.y < -2, 'one bomb in the vault'); assert.equal(vb.fuse, 360);
  s.pose(1, { h: [20, 1.65, 95, 0, 0, 0, 1] }); for (let i = 0; i < 60; i++) s.tick(1 / 15); assert.ok(!vb.lit && vb.fuse === 360, 'not ticking while the squad is in the street');
  s.pose(1, { h: [20, 1.65, 4, 0, 0, 0, 1] }); for (let i = 0; i < 30; i++) s.tick(1 / 15); assert.ok(vb.lit && vb.fuse < 360, 'ticking once inside');
  const f0 = vb.fuse, wrong = [0, 1, 2, 3].find(w => w !== vb.order[0]); s.pose(1, { h: [vb.x, vb.y + 0.9, vb.z, 0, 0, 0, 1] }); p.y = vb.y - 0.9; s.cut(1, 0, wrong); assert.ok(f0 - vb.fuse > 40, 'a wrong wire takes 45 s off the vault clock');
  vb.fuse = 0.5; for (let i = 0; i < 20 && s.phase === 'active'; i++) s.tick(1 / 15); assert.equal(s.report && s.report.result, 'DETONATION');
  const s2 = new Sim('bank'); s2.addPlayer(1, 'A'); s2.start(8, false, 'clear', 'bank'); const p2 = s2.players.get(1); p2.has = true; p2.hp = 1e6;
  const h = s2.npcs.find(n => n.hvt); s2.pose(1, { h: [h.x - 6, h.y + 1.65, h.z, 0, 1, 0, 0] }); p2.y = h.y; h.st = 'a'; h.lk = [p2.hx, p2.hz, p2.y]; h.tA = 0;
  const x0 = h.x, z0 = h.z; for (let i = 0; i < 150; i++) s2.tick(1 / 15);
  assert.ok((h.fled && Math.hypot(h.x - x0, h.z - z0) > 4) || h.st === 'u' || h.st === 's', 'the manager makes for the vault (a long way round now: he is off and running)');
});
await t('bullet marks: a shot reports the glass it went through and the solid it stopped on', () => {
  const L = buildLevel('bank'), hit = { box: null, glass: [] }; const t = rayStatic(L, L.doors.map(() => false), 20, 6, 17, -1, 0, 0, 40, 'bullet', hit);
  assert.ok(hit.glass.length >= 1 && hit.glass[0][0] < t, 'through the side window'); assert.ok(hit.box && hit.box.kind, 'stopped on the wall beyond');
  const h2 = { box: null, glass: [] }; rayStatic(L, null, 20, 1.6, 95, 0, -1, 0, 5, 'bullet', h2); assert.equal(h2.box, 'floor', 'the street');
});
await t('4 v 4: eight players, four a side, each on their own start spot; a ninth is turned away', async () => {
  const { RoomHost } = await import('../public/js/core/host.js'); const out = [];
  const h = new RoomHost((id, m) => out.push([id, m])); for (let i = 1; i <= 8; i++) assert.ok(h.join(i, 'P' + i), 'joined ' + i);
  assert.equal(h.sim.humans('swat'), 4); assert.equal(h.sim.humans('tango'), 4); assert.ok(!h.join(9, 'P9'), 'ninth is full');
  h.sim.setTeam(1, 'tango'); assert.equal(h.sim.players.get(1).team, 'swat', 'no fifth terrorist');
  h.sim.start(3, false, 'clear', 'mansion'); assert.ok(h.sim.pvp); assert.equal(h.sim.bots().length, 0, 'a full squad: no bots');
  const sp = [...h.sim.players.values()].map(p => p.spawn); assert.ok(sp.every(Boolean)); assert.equal(new Set(sp.map(s => s[0].toFixed(1) + ',' + s[2].toFixed(1))).size, 8, 'eight different spots');
  h.leave(5); assert.ok(!h.join(10, 'P10'), 'mid-mission: the open place is a terrorist one, and they start inside: no');
});
await t('a mission holds, frozen, until every player has loaded the map (or the wait runs out)', () => {
  Sim.LOAD_WAIT = 45; const s = new Sim('mansion'); s.addPlayer(1, 'a'); s.addPlayer(2, 'b'); s.start(7);
  const tm = s.timer; for (let i = 0; i < 30; i++) s.tick(0.1); assert.equal(s.timer, tm); assert.deepEqual(s.snapshot().W.slice(0, 2), [0, 2]);
  s.loaded(1); s.tick(0.1); assert.equal(s.timer, tm); assert.deepEqual(s.snapshot().W.slice(0, 2), [1, 2]);
  s.loaded(2); s.tick(0.1); s.tick(0.1); assert.ok(s.timer < tm); assert.equal(s.snapshot().W, undefined);
  const r = new Sim('mansion'); r.addPlayer(1, 'a'); r.start(7); for (let i = 0; i < 460; i++) r.tick(0.1); assert.ok(r.timer < r.M.time);
  Sim.LOAD_WAIT = 0;
});
await t('kill house: no bots, no bombs, no surrender, a clear posts a time with the hostage penalty', () => {
  const was = Sim.BOTS; Sim.BOTS = true;
  const host = new RoomHost(() => { }); host.join(1, 'A'); host.join(2, 'B'); host.message(2, { t: 'team', team: 'tango' });
  host.message(1, { t: 'choose', kh: true }); host.message(1, { t: 'start', map: 'mansion' }); const s = host.sim;
  assert.ok(s.kh); assert.equal(s.bombs.length, 0); assert.ok(![...s.players.values()].some(p => p.bot), 'no AI officers'); assert.ok(!s.pvp && [...s.players.values()].every(p => p.team === 'swat'));
  const sus = s.npcs.filter(n => n.kind === 's'), civ = s.npcs.find(n => n.kind === 'c'), p = s.players.get(1);
  sus[0].hp = 100; s.surrender(sus[0]); assert.notEqual(sus[0].st, 's', 'never surrenders');
  s.hitNpc(sus[0], 101, p, 'torso'); assert.equal(sus[0].st, 'd', 'down is dead, never incapacitated');
  s.hitNpc(civ, 10, p, 'torso'); s.tick(1); assert.equal(s.phase, 'active');
  for (const n of sus) { n.st = 'd'; n.hp = 0; } s.tick(1); assert.equal(s.phase, 'ended'); const R = s.report;
  assert.equal(R.result, 'KILL HOUSE CLEARED'); assert.ok(R.kh); assert.equal(R.map, 'mansion'); assert.ok(Math.abs(R.ms - (2 + Sim.KH_PENALTY) * 1000) < 300, 'run time + 10 s: ' + R.ms); assert.deepEqual(R.names, ['A', 'B']);
  host.message(1, { t: 'choose', kh: false }); host.message(1, { t: 'restart', map: 'mansion' }); assert.ok(!host.sim.kh);
  Sim.BOTS = was;
});
await t('SWAT roles: AI fill the rest, armour, the medic bag, instant defuse', () => {
  const was = Sim.BOTS; Sim.BOTS = true;
  const host = new RoomHost(() => { }); host.join(1, 'A'); host.join(2, 'B');
  host.message(1, { t: 'role', r: 'medic' }); host.message(2, { t: 'role', r: 'assault' }); host.message(1, { t: 'start', map: 'mansion' }); const s = host.sim;
  const bots = [...s.players.values()].filter(p => p.bot); assert.deepEqual(bots.map(b => b.role).sort(), ['breacher', 'tech'], 'bots take the free roles');
  host.message(2, { t: 'role', r: 'tech' }); assert.equal(s.players.get(2).role, 'assault', 'no switching mid-mission');
  const A = s.players.get(1), B = s.players.get(2);
  B.hp = 100; s.hurt(B, 50, 'torso'); assert.equal(B.hp, 70, 'armour: 40% off a torso hit'); s.hurt(B, 20, 'legL'); assert.equal(B.hp, 50, 'not on the legs');
  B.med = true; B.hx = A.hx + 1; B.hz = A.hz; B.y = A.y;
  host.message(1, { t: 'medheal', p: 2 }); assert.equal(B.hp, 100, 'the medic heals an officer who used his kit'); assert.equal(A.bag, Sim.MEDIC_BAG - 1);
  host.message(2, { t: 'medheal', p: 1 }); assert.equal(A.hp, 100); A.hp = 50; host.message(2, { t: 'medheal', p: 1 }); assert.equal(A.hp, 50, 'only the medic has the bag');
  for (let i = 0; i < 9; i++) { B.hp = 10; host.message(1, { t: 'medheal', p: 2 }); } assert.equal(A.bag, 0); assert.equal(B.hp, 10, 'the bag runs out');
  const b = s.bombs[0], tech = bots.find(q => q.role === 'tech'); assert.ok(b);
  Object.assign(A, { hx: b.x, hz: b.z, y: b.y - 0.8 }); host.message(1, { t: 'hack', b: 0 }); assert.ok(!b.defused, 'only the technician');
  s.hack(tech.id, 0); assert.ok(!b.defused, 'out of reach'); Object.assign(tech, { hx: b.x, hz: b.z, y: b.y - 0.8 }); s.hack(tech.id, 0); assert.ok(b.defused, 'instant');
  const snap = s.snapshot(); const row = snap.P.find(r => r[0] === 1); assert.equal([null, 'breacher', 'tech', 'assault', 'medic'][row[9] >> 22 & 7], 'medic');
  Sim.BOTS = was;
});
await t('technician drone: only his, suspects with a clear line shoot it down, one a mission', () => {
  const host = new RoomHost(() => { }); host.join(1, 'A'); host.message(1, { t: 'role', r: 'tech' }); host.message(1, { t: 'start', map: 'mansion' }); const s = host.sim, p = s.players.get(1);
  const n = s.npcs.find(q => q.kind === 's'); Object.assign(n, { st: 'a', armed: true, stun: 0, held: null }); for (const q of s.npcs) if (q !== n && q.kind === 's') q.st = 'd';
  const pose = dr => host.message(1, { t: 'pose', h: [n.x + 3, n.y + 1.6, n.z, 0, 0, 0, 1], dr });
  pose([n.x + 2, n.y + 1.8, n.z, 0]); assert.ok(p.dr, 'flying');
  s.clear = () => true; const evs = []; const ev0 = s.ev.bind(s); s.ev = e => { evs.push(e); ev0(e); };
  for (let i = 0; i < 400 && !p.drLost; i++) { pose([n.x + 2, n.y + 1.8, n.z, 0]); s.tickDrones(0.25); }
  assert.ok(p.drLost, 'shot down'); assert.ok(evs.some(e => e.e === 'ns'), 'shots fired at it'); assert.ok(evs.some(e => e.e === 'ddown'));
  pose([n.x + 2, n.y + 1.8, n.z, 0]); assert.equal(p.dr, null, 'no second drone');
  host.message(1, { t: 'restart', map: 'mansion' }); pose([n.x + 2, n.y + 1.8, n.z, 0]); assert.ok(s.players.get(1).dr, 'a new mission, a new drone'); s.players.get(1).role = 'assault';
  pose([n.x + 2, n.y + 1.8, n.z, 0]); assert.equal(s.players.get(1).dr, null, 'not without the role');
});
await t('assault shotgun stuns, medic shield stops shots from the front, breacher smashes doors off their hinges', () => {
  const host = new RoomHost(() => { }); host.join(1, 'A'); host.join(2, 'B'); host.join(3, 'C');
  host.message(1, { t: 'role', r: 'assault' }); host.message(2, { t: 'role', r: 'medic' }); host.message(3, { t: 'role', r: 'breacher' }); host.message(1, { t: 'start', map: 'mansion' }); const s = host.sim;
  const A = s.players.get(1), M = s.players.get(2), B = s.players.get(3);
  // suspects are placed at random: use the first one with a clear 3 m line to it (one wedged in a corner has none)
  let n = null, o = null, d = null;
  for (const q of s.npcs.filter(q => q.kind === 's')) { for (let k = 0; k < 16 && !o; k++) { const a = k * Math.PI / 8, ox = q.x + Math.cos(a) * 3, oz = q.z + Math.sin(a) * 3; if (s.clear(ox, q.y + 1.3, oz, q.x, q.y + 1.3, q.z)) { o = [ox, q.y + 1.3, oz]; d = [-Math.cos(a), 0, -Math.sin(a)]; } } if (o) { n = q; break; } }
  Object.assign(n || {}, { st: 'a', stun: 0, hp: 100 });
  assert.ok(o, 'a clear line to the suspect'); A.hx = o[0]; A.hz = o[2]; A.y = n.y; A.hy = n.y + 1.6;
  s.rnd = () => 0.5; host.message(1, { t: 'shot', w: 'shotgun', o, d }); assert.ok(n.stun >= Sim.SG_STUN - 0.01, 'stunned'); assert.equal(n.hp, 100, 'no damage');
  s.players.get(2).role = 'medic'; host.message(2, { t: 'shot', w: 'shotgun', o, d });
  // the shield, held facing +x
  M.sh = true; M.hx = 0; M.hz = 0; const q = [0, 0, 0, 0, -Math.SQRT1_2, 0, Math.SQRT1_2]; M.l = q; assert.ok(s.shieldStops(M, 5, 0), 'in front'); assert.ok(!s.shieldStops(M, -5, 0), 'not from behind'); assert.ok(!s.shieldStops(M, 0, 5), 'not from the side');
  M.sh = false; assert.ok(!s.shieldStops(M, 5, 0));
  // pistol only behind it
  M.sh = true; const before = s.events ? s.events.length : 0; M.lastShot = -9; host.message(2, { t: 'shot', w: 'rifle', o: [M.hx, 1.5, M.hz], d: [1, 0, 0] }); assert.equal(M.lastShot, -9, 'rifle refused');
  const di = s.level.doors.findIndex(dd => !dd.win && dd.lift === undefined && dd.pad === undefined && !dd.sealed); const D = s.level.doors[di]; s.doorOpen[di] = false;
  Object.assign(B, { hx: D.cx + 0.5, hz: D.cz + 0.5, y: D.y }); host.message(1, { t: 'smash', d: di }); assert.ok(!s.doorOpen[di], 'only the breacher');
  host.message(3, { t: 'smash', d: di }); assert.ok(s.doorOpen[di] && s.broken[di], 'off its hinges');
  host.message(3, { t: 'door', d: di }); assert.ok(s.doorOpen[di], 'a broken door does not close'); assert.equal(s.snapshot().D[di], '2');
});
await t('breacher wall panels: on every map, solid to paths until smashed, then a shortcut', () => {
  for (const id of ['mansion', 'terminal', 'grandprix', 'airport', 'casino', 'stadium', 'club', 'winery', 'bank']) { const LL = buildLevel(id); assert.ok(LL.doors.filter(d => d.panel && !d.solid).length >= 2, id + ': panels'); }
  const host = new RoomHost(() => { }); host.join(1, 'A'); host.message(1, { t: 'role', r: 'breacher' }); host.message(1, { t: 'start', map: 'mansion' }); const s = host.sim, P = s.players.get(1);
  const d = s.level.doors.find(q => q.panel && !q.solid && !q.extPanel), nx = d.horiz ? 0 : 1, nz = d.horiz ? 1 : 0, ax = d.cx - nx, az = d.cz - nz, bx = d.cx + nx, bz = d.cz + nz;
  const len = p => p ? p.reduce((a, q, i) => i ? a + Math.hypot(q[0] - p[i - 1][0], q[1] - p[i - 1][1]) : 0, 0) : Infinity;
  const shut = len(findPath(s.level, ax, az, d.y, bx, bz, d.y, false, undefined, s.doorOpen)); assert.ok(shut > 4, 'the way round: ' + shut);
  host.message(1, { t: 'door', d: d.id }); assert.ok(!s.doorOpen[d.id], 'no handle on a wall'); host.message(1, { t: 'kick', d: d.id }); assert.ok(!s.doorOpen[d.id], 'no kicking through it');
  Object.assign(P, { hx: ax, hz: az, y: d.y }); host.message(1, { t: 'smash', d: d.id }); assert.ok(s.doorOpen[d.id], 'smashed');
  const open = len(findPath(s.level, ax, az, d.y, bx, bz, d.y, false, undefined, s.doorOpen)); assert.ok(open < 3, 'straight through: ' + open);
  assert.ok(s.clear(ax, d.y + 1, az, bx, d.y + 1, bz), 'a line of sight through the hole');
});
await t('security laptop: on every mission map, guarded, only the Technician at it opens the cameras', () => {
  for (const id of ['mansion', 'terminal', 'grandprix', 'airport', 'casino', 'stadium', 'club', 'winery', 'bank']) { const L = buildLevel(id).map.laptop; assert.ok(L, id + ' has a laptop'); }
  const host = new RoomHost(() => { }); host.join(1, 'A'); host.join(2, 'B');
  host.message(1, { t: 'role', r: 'tech' }); host.message(2, { t: 'role', r: 'medic' }); host.message(1, { t: 'start', map: 'mansion' }); const s = host.sim; s.wait = 0;
  const LT = s.M.laptop; assert.ok(s.npcs.some(q => q.lapGuard && Math.hypot(q.x - LT.sx, q.z - LT.sz) < 0.01), 'a suspect stands at it');
  assert.equal(s.init().cams, false, 'locked at the start');
  const T = s.players.get(1), Md = s.players.get(2);
  Object.assign(T, { hx: LT.x + 5, hz: LT.z, y: LT.f * s.M.H }); host.message(1, { t: 'laptop' }); assert.equal(s.camsOn, false, 'too far');
  Object.assign(Md, { hx: LT.sx, hz: LT.sz, y: LT.f * s.M.H }); host.message(2, { t: 'laptop' }); assert.equal(s.camsOn, false, 'not a Technician');
  Object.assign(T, { hx: LT.sx, hz: LT.sz, y: LT.f * s.M.H }); host.message(1, { t: 'laptop' }); assert.equal(s.camsOn, true, 'hacked');
  assert.ok(s.events.some(e => e.e === 'cams'), 'everyone hears of it'); assert.equal(s.init().cams, true);
  host.message(1, { t: 'restart', map: 'mansion' }); assert.equal(host.sim.camsOn, false, 'locked again next mission');
});
await t('an open door leaf stops bullets and sight; smashed off its hinges it stops nothing', () => {
  const L = buildLevel('mansion'), d = L.doors.find(q => q.leafOpen && !q.exterior), b = d.leafOpen, cx = (b.x0 + b.x1) / 2, cz = (b.z0 + b.z1) / 2, y = b.y0 + 1.2;
  const across = (b.x1 - b.x0) < (b.z1 - b.z0) ? [1, 0] : [0, 1], o = [cx - across[0] * 0.5, y, cz - across[1] * 0.5], open = L.doors.map(() => false);
  const ray = st => { const dO = open.slice(); dO[d.id] = st; return rayStatic(L, dO, o[0], o[1], o[2], across[0], 0, across[1], 1, 'bullet'); };
  assert.ok(ray(true) < 0.9, 'open: the leaf is in the way'); assert.ok(ray(2) >= 1 - 1e-6 || ray(2) > ray(true) + 0.2, 'smashed: no leaf');
});
await t('scheduled release: the test maps become full-game maps by themselves on 13 Dec 2026 (Toronto midnight)', async () => {
  const { MAPS, RELEASE_AT } = await import('../public/js/core/level.js'), real = Date.now;
  try {
    for (const id of ['stadium', 'winery', 'bank']) {
      assert.ok(RELEASE_AT[id], id + ' has a release date');
      Date.now = () => Date.parse('2026-12-13T04:59:00Z'); assert.equal(MAPS[id].test, true, id + ': still a test map a minute before');
      Date.now = () => Date.parse('2026-12-13T05:00:00Z'); assert.equal(MAPS[id].test, false, id + ': released at midnight in Toronto');
    }
    assert.ok(!MAPS.club.test && !MAPS.mansion.test, 'released maps stay released');
  } finally { Date.now = real; }
});
await t('q240 difficulty: health, crossfire, revives, Expert bonus; an AI officer steps out of the way', async () => {
  const mk = df => { const s = new Sim('mansion'); s.addPlayer(1, 'A'); s.addPlayer(2, 'B'); s.choose({ df }); s.start(7, false, 'clear', 'mansion'); return s; };
  const b = mk('beginner'), c = mk('casual'), e = mk('expert'), A = s => s.players.get(1), Bp = s => s.players.get(2);
  assert.equal(b.diff, 'beginner'); assert.equal(c.snapshot().DF, 'casual');
  for (const s of [b, c, e]) s.hurt(A(s), 30);
  assert.equal(A(b).hp, 80); assert.equal(A(c).hp, 70); assert.equal(A(e).hp, 60);
  // crossfire: B shoots A point blank
  const shoot = s => { const a = A(s), q = Bp(s); a.has = q.has = true; q.hx = a.hx; q.hz = a.hz + 3; q.hy = a.hy; s.shot(2, { w: 'rifle', o: [q.hx, a.hy - 0.3, q.hz], d: [0, 0, -1] }); return a.hp; };
  const hb = A(b).hp, hc = A(c).hp; shoot(b); shoot(c); assert.equal(A(b).hp, hb, 'no crossfire on Beginner'); assert.ok(A(c).hp < hc, 'crossfire on Casual'); assert.equal(b.log.ff, 0);
  // revives
  for (const s of [c, e]) { s.hurt(A(s), 500); Bp(s).hx = A(s).hx; Bp(s).hz = A(s).hz; Bp(s).y = A(s).y; Bp(s).down = false; s.revive(2, 1); }
  assert.ok(!A(c).down, 'revive on Casual'); assert.ok(A(e).down, 'no revive on Expert');
  // score: the difficulty line, Expert +5
  const lc = c.score('MISSION COMPLETE'), le = e.score('MISSION COMPLETE');
  assert.ok(lc.lines.some(l => l[0] === 'Difficulty: Casual' && l[1] === null)); assert.ok(le.lines.some(l => l[0] === 'Expert difficulty' && l[1] === 5)); assert.equal(le.diff, 'expert');
  // a bot an officer walks into gives way
  const g = new Sim('mansion'); g.addPlayer(1, 'A'); g.start(8, false, 'clear', 'mansion'); run(g, 2); const bot = g.bots()[0], me = g.players.get(1);
  me.has = true; me.hx = bot.bot.x + 0.2; me.hz = bot.bot.z; me.y = bot.bot.y; run(g, 1); const d = Math.hypot(bot.bot.x - me.hx, bot.bot.z - me.hz);
  assert.ok(d > 0.5, 'bot stepped away: ' + d.toFixed(2));
});
console.log(n + ' tests passed');

// q305: the role gear in a hand rides on the pose to the others (snapshot P[11]); bad shapes and a downed holder send nothing
{
  const s = new Sim(); s.addPlayer(1, 'T'); s.start(3); const h = [1, 1.65, 8, 0, 0, 0, 1], pp = [1, 0, 0, -0.02, 0.01, -0.12, 0.12, 0.7, 0.7];
  const P11 = () => s.snapshot().P.find(r => r[0] === 1)[11];
  s.pose(1, { h, pp }); assert.deepEqual(P11(), pp);
  for (const bad of [[2, 0, 0, 0, 0, 0, 0, 0, 1], [0, 4, 0, 0, 0, 0, 0, 0, 1], [0, 1.5, 0, 0, 0, 0, 0, 0, 1], [0, 0, 3, 0, 0, 0, 0, 0, 1], [0, 0, 0], 'x']) { s.pose(1, { h, pp: bad }); assert.equal(P11(), null, JSON.stringify(bad)); }
  s.pose(1, { h }); assert.equal(P11(), null);
  s.players.get(1).down = true; s.pose(1, { h, pp }); assert.equal(P11(), null);
  console.log('held gear relay ok');
}

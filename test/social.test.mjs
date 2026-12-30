// quest-store: accounts, friends, blocking and terrorist QUICK MATCH (src/social.js + the Room in src/worker.js), on a real SQLite.
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
class Sock extends EventTarget { constructor() { super(); this.peer = null; this.open = true; this.code = 0; } accept() { } send(d) { if (!this.open) throw new Error('closed'); const p = this.peer; setTimeout(() => { const e = new Event('message'); e.data = d; p.dispatchEvent(e); }, 0); } close(code) { if (!this.open) return; this.open = false; this.peer.open = false; const p = this.peer; p.code = code; queueMicrotask(() => { p.dispatchEvent(new Event('close')); this.dispatchEvent(new Event('close')); }); } }
globalThis.WebSocketPair = class { constructor() { const a = new Sock(), b = new Sock(); a.peer = b; b.peer = a; this[0] = a; this[1] = b; } };
const RealResponse = globalThis.Response;
globalThis.Response = class { constructor(body, init = {}) { this.body = body; Object.assign(this, init); this.status = init.status || 200; } async json() { return JSON.parse(this.body); } };
const { default: worker, Room, Social } = await import('../src/worker.js');
// (the rooms and game pages answer Quest headsets only, src/gate.js: these requests come from one unless they say otherwise)
const { STORE } = await import('../public/js/store/config.js'); STORE.freeUntil = '';   // (no free weekend in the tests)
const _wf = worker.fetch.bind(worker); worker.fetch = (req, env, ...r) => { if (req && req.headers && !req.headers.has('User-Agent')) req.headers.set('User-Agent', 'Mozilla/5.0 (X11; Linux x86_64; Quest 3) OculusBrowser/40.0'); return _wf(req, env, ...r); };
const db = new DatabaseSync(':memory:');
const sql = { exec: (q, ...a) => { const st = db.prepare(q); return /^\s*SELECT/i.test(q) ? st.all(...a) : (st.run(...a), []); } };
const soc = new Social({ storage: { sql } });
const rooms = new Map(), env = { CREATOR_CODE: 'secret', TEST_CODE: '246813579024', NO_DELAY: 1, SOCIAL: { idFromName: n => n, get: () => soc }, ROOMS: { idFromName: n => n, get: id => rooms.get(id) || rooms.set(id, new Room(null, env)).get(id) } };
const sleep = ms => new Promise(r => setTimeout(r, ms));
const body = r => typeof r.body === 'string' ? JSON.parse(r.body) : r.body;
const post = (path, b, ticket) => worker.fetch(new Request('https://x.dev' + path, { method: 'POST', headers: { 'content-type': 'application/json', ...(ticket ? { authorization: 'Bearer ' + ticket } : {}) }, body: JSON.stringify(b) }), env).then(body);
const join = async (path) => { const r = await worker.fetch(new Request('https://x.dev' + path, { headers: { Upgrade: 'websocket' } }), env); assert.equal(r.status, 101); const msgs = []; r.webSocket.addEventListener('message', e => msgs.push(JSON.parse(e.data))); await sleep(60); return { ws: r.webSocket, msgs, id: msgs.find(m => m.t === 'welcome')?.id, last: t => msgs.filter(m => m.t === t).at(-1) }; };

// accounts: the same purchase token gives the same account; tickets are checked
const A = await post('/api/me', { token: 'purchase-token-alice-0001' }), A2 = await post('/api/me', { token: 'purchase-token-alice-0001' }), B = await post('/api/me', { token: 'purchase-token-bob-00002' }), C = await post('/api/me', { token: 'purchase-token-carol-003' });
assert.ok(A.ticket && B.ticket); assert.equal(A.ticket.split('.')[0], A2.ticket.split('.')[0], 'same purchase, same account'); assert.notEqual(A.ticket.split('.')[0], B.ticket.split('.')[0]);
assert.equal((await post('/api/social/hello', { call: 'VIPER-27' }, A.ticket.slice(0, -1) + (A.ticket.endsWith('0') ? '1' : '0'))).error, 'Not signed in', 'a forged ticket is refused');
assert.equal((await post('/api/social/hello', {}, null)).error, 'Not signed in');
assert.equal((await post('/api/me', { token: 'x' })).error, 'Friends are switched off', 'too short a token');
assert.equal(body(await worker.fetch(new Request('https://x.dev/api/social/internal', { method: 'POST', body: '{}' }), env)).error, 'Not found', 'internal calls are not reachable from outside');

// two players meet in a room; Alice asks Bob, Bob accepts in the room -> friends
const ra = await join('/ws/MEET22?name=VIPER-27&t=' + A.ticket), rb = await join('/ws/MEET22?name=HAWK-11&t=' + B.ticket);
ra.ws.send(JSON.stringify({ t: 'friend', p: rb.id })); await sleep(120);
assert.equal(ra.last('friendres').res, 'sent'); assert.equal(rb.last('friendreq').p, ra.id, 'Bob is told in the room'); assert.equal(rb.last('rel').m[ra.id], 'got');
let hb = await post('/api/social/hello', { call: 'HAWK-11', room: 'MEET22' }, B.ticket); assert.equal(hb.requests.length, 1); assert.equal(hb.requests[0].call, 'OFFICER', 'Alice has not said hello yet');
rb.ws.send(JSON.stringify({ t: 'friend', p: ra.id })); await sleep(120);
assert.equal(rb.last('friendres').res, 'friend'); assert.equal(ra.last('rel').m[rb.id], 'friend');
// presence: Alice sees Bob online in a room she can join without a code
await sleep(10); let ha = await post('/api/social/hello', { call: 'VIPER-27', room: '' }, A.ticket);
assert.equal(ha.friends.length, 1); assert.equal(ha.friends[0].call, 'HAWK-11'); assert.ok(ha.friends[0].online && ha.friends[0].canJoin);
assert.equal((await post('/api/social/join', { id: ha.friends[0].id }, A.ticket)).room, 'MEET22');
assert.equal((await post('/api/social/join', { id: ha.friends[0].id }, C.ticket)).error, 'Not your friend', 'only friends get the code');
// q236: a room Bob's headset names but Bob is not in (he dropped out of it; Alice is still there) is not offered or joined
await post('/api/social/hello', { call: 'HAWK-11', room: 'WRNG23' }, B.ticket); ha = await post('/api/social/hello', { call: 'VIPER-27', room: 'MEET22' }, A.ticket);
const rx = await join('/ws/WRNG23?name=ECHO-12&t=' + C.ticket); await sleep(80); ha = await post('/api/social/hello', { call: 'VIPER-27', room: 'MEET22' }, A.ticket);
assert.ok(ha.friends[0].online && !ha.friends[0].canJoin && !ha.friends[0].inRoom, "the room has players, but not Bob: no JOIN");
assert.equal((await post('/api/social/join', { id: ha.friends[0].id }, A.ticket)).error, 'Your friend is not in a room right now.'); rx.ws.close(); await sleep(50);
await post('/api/social/hello', { call: 'HAWK-11', room: 'MEET22' }, B.ticket);
// q236: Bob's headset joined a room before its sign-in finished (no account in the room): not offered, until the ticket follows
{ const late = await join('/ws/LATE23?name=HAWK-11'); await post('/api/social/hello', { call: 'HAWK-11', room: 'LATE23' }, B.ticket);
  ha = await post('/api/social/hello', { call: 'VIPER-27', room: 'MEET22' }, A.ticket); assert.ok(!ha.friends[0].canJoin, 'no account in the room yet');
  late.ws.send(JSON.stringify({ t: 'ticket', tk: B.ticket })); await sleep(120);
  ha = await post('/api/social/hello', { call: 'VIPER-27', room: 'MEET22' }, A.ticket); assert.ok(ha.friends[0].canJoin, 'the late ticket puts Bob in his room');
  assert.equal((await post('/api/social/join', { id: ha.friends[0].id }, A.ticket)).room, 'LATE23'); late.ws.close(); await sleep(50);
  await post('/api/social/hello', { call: 'HAWK-11', room: 'MEET22' }, B.ticket); }
// remove and block
await post('/api/social/remove', { id: ha.friends[0].id }, A.ticket); assert.equal((await post('/api/social/hello', { call: 'VIPER-27' }, A.ticket)).friends.length, 0);
ra.ws.send(JSON.stringify({ t: 'block', p: rb.id })); await sleep(120); assert.equal(ra.last('rel').m[rb.id], 'blocked');
rb.ws.send(JSON.stringify({ t: 'friend', p: ra.id })); await sleep(120); assert.equal(rb.last('friendres').res, 'no', 'a blocked player cannot ask again');
ra.ws.close(); rb.ws.close(); await sleep(80);

// QUICK MATCH: Carol's SWAT room is closed -> nothing; she opens it -> Alice is matched in as a terrorist
const rc = await join('/ws/SWAT33?name=WOLF-40&t=' + C.ticket);
assert.equal((await post('/api/social/match', {}, A.ticket)).wait, true, 'closed rooms take no strangers');
const mm0 = await join('/ws/SWAT33?name=VIPER-27&mm=1&t=' + A.ticket); assert.equal(mm0.ws.open, false, 'a stranger cannot slip into a closed room'); assert.equal(mm0.ws.code, 4002);
rc.ws.send(JSON.stringify({ t: 'open', v: true })); await sleep(80); assert.equal(rc.last('owner').open, true);
const m = await post('/api/social/match', {}, A.ticket); assert.equal(m.room, 'SWAT33');
const ma = await join('/ws/SWAT33?name=VIPER-27&mm=1&t=' + A.ticket); await sleep(150);
const me = ma.last('s').P.find(p => p[0] === ma.id); assert.ok(me[9] & 2048, 'the stranger plays a terrorist'); assert.deepEqual(rc.last('owner').mm, [ma.id], 'everyone knows who came in as a stranger');
ma.ws.send(JSON.stringify({ t: 'team', team: 'swat' })); await sleep(150); assert.ok(ma.last('s').P.find(p => p[0] === ma.id)[9] & 2048, 'and stays one');
// Bob, whom Alice blocked, is never matched into a room with her
const rb2 = await join('/ws/SWAT33?name=HAWK-11&t=' + B.ticket); await sleep(50);
const solo = await join('/ws/THERE4?name=ECHO-12&t=' + (await post('/api/me', { token: 'purchase-token-dave-0004' })).ticket); solo.ws.send(JSON.stringify({ t: 'open', v: true })); await sleep(80);
assert.equal((await post('/api/social/match', {}, B.ticket)).room, 'THERE4', 'skips the room with someone who blocked you');
// the owner can close it again
rc.ws.send(JSON.stringify({ t: 'open', v: false })); await sleep(80); assert.equal(rc.last('owner').open, false);
// spectators: watch a room without being in the mission; up to 4; only voice set-up passes from them
const sp = await join('/ws/SWAT33?name=ECHO-12&spec=1'); await sleep(120);
assert.equal(sp.msgs[0].t, 'welcome'); assert.equal(sp.msgs[0].spec, true); assert.ok(sp.last('s'), 'a spectator gets the snapshots');
assert.ok(!sp.last('s').P.some(p => p[0] === sp.msgs[0].id), 'and is not in the mission'); assert.deepEqual(rc.last('owner').specs, [sp.msgs[0].id], 'players are told who is watching');
const inits = rc.msgs.filter(m => m.t === 'init').length; sp.ws.send(JSON.stringify({ t: 'start' })); sp.ws.send(JSON.stringify({ t: 'restart', map: 'mansion' })); await sleep(150); assert.equal(rc.msgs.filter(m => m.t === 'init').length, inits, 'a spectator cannot start or play');
sp.ws.send(JSON.stringify({ t: 'sig', to: rc.id, data: { desc: { type: 'offer', sdp: 'x' } } })); await sleep(80); assert.equal(rc.msgs.filter(m => m.t === 'sig').at(-1).from, sp.msgs[0].id, 'voice set-up still passes');
const more = []; for (let i = 0; i < 4; i++) more.push(await join('/ws/SWAT33?name=ECHO-12&spec=1')); await sleep(80); assert.equal(more[3].ws.open, false, 'four spectators at most');
for (const r of [sp, ...more]) r.ws.close(); await sleep(80); assert.deepEqual(rc.last('owner').specs, []);
for (const r of [rc, ma, rb2, solo]) r.ws.close(); await sleep(80);
assert.equal(soc.all('SELECT * FROM room').length, 0, 'empty rooms leave the list');
// QUICK PLAY: strangers as SWAT into an open room in its training room with an officer's place free; a demo player only into a room set for the mansion
const E = await post('/api/me', { token: 'purchase-token-erin-0005' }), qo = await join('/ws/QPLAY7?name=WOLF-40&open=1&t=' + E.ticket); await sleep(80);
rooms.get('QPLAY7').host.sim.nextMap = 'casino'; rooms.get('QPLAY7').report(true); await sleep(50);
assert.equal((await post('/api/social/qp', { demo: true }, B.ticket)).wait, true, 'a demo player is not put in a room set for a paid mission');
const q1 = await post('/api/social/qp', {}, B.ticket); assert.equal(q1.room, 'QPLAY7', 'a full-game player is');
const qa = await join('/ws/QPLAY7?name=HAWK-11&qp=1&t=' + B.ticket); await sleep(150);
assert.ok(!(qa.last('s').P.find(p => p[0] === qa.id)[9] & 2048), 'quick play joins as SWAT'); assert.ok(qo.last('owner').mm.includes(qa.id), 'and counts as a stranger (muted)');
rooms.get('QPLAY7').host.sim.nextMap = 'villa'; rooms.get('QPLAY7').report(true); await sleep(50);
const F = await post('/api/me', { token: 'purchase-token-fred-0006' }); assert.equal((await post('/api/social/qp', { demo: true }, F.ticket)).room, 'QPLAY7', 'a room set for the villa (q278) takes a demo player');
qo.ws.send(JSON.stringify({ t: 'open', v: false })); await sleep(80);
const qc = await join('/ws/QPLAY7?name=VIPER-27&qp=1&t=' + F.ticket); assert.equal(qc.ws.open, false, 'a closed room turns quick play away'); assert.equal(qc.ws.code, 4002);
qa.ws.close(); qo.ws.close(); await sleep(80);
// test mode: maps marked test are for testers only (TEST_CODE -> token -> ?tt=)
const { MAPS, registerMap } = await import('../public/js/core/level.js'); registerMap({ ...MAPS.mansion, id: 'tstmap', name: 'TEST MAP', test: true });
assert.equal((await post('/api/tester', { code: '111' })).error, 'Wrong code');
const tk = (await post('/api/tester', { code: '246813579024' })).token; assert.ok(/^tst\./.test(tk));
assert.equal((await post('/api/tester/check', { token: tk })).ok, true);
// q302: the test code and a good pass both bring the creator unlock; a bad pass brings nothing
{ const j = await post('/api/tester', { code: '246813579024' }); assert.ok(j.dev && j.token); assert.ok((await post('/api/tester/check', { token: tk })).dev); assert.ok(!(await post('/api/tester/check', { token: tk + 'x' })).dev); } assert.equal((await post('/api/tester/check', { token: tk.slice(0, -1) + (tk.endsWith('a') ? 'b' : 'a') })).ok, false);
const plain = await join('/ws/TESTRM?name=WOLF-40'); plain.ws.send(JSON.stringify({ t: 'choose', m: 'tstmap' })); await sleep(120);
assert.notEqual(rooms.get('TESTRM').host.sim.nextMap, 'tstmap', 'a player who is not a tester cannot pick a test map');
const tst = await join('/ws/TESTRM?name=VIPER-27&tt=' + encodeURIComponent(tk)); tst.ws.send(JSON.stringify({ t: 'choose', m: 'tstmap' })); await sleep(120);
assert.equal(rooms.get('TESTRM').host.sim.nextMap, 'tstmap', 'a tester can');
plain.ws.send(JSON.stringify({ t: 'open', v: true })); await sleep(80); rooms.get('TESTRM').report(true); await sleep(50);
assert.equal(soc.all("SELECT open FROM room WHERE code = 'TESTRM'")[0].open, 0, 'a room on a test map takes no strangers');
for (let i = 0; i < 20; i++) await post('/api/tester', { code: '1' }); assert.equal((await post('/api/tester', { code: '246813579024' })).error, 'Too many tries today');
plain.ws.close(); tst.ws.close(); await sleep(80);
// KILL HOUSE leaderboard: rooms post cleared runs; a squad keeps its best; the board is public and sorted; junk is refused
{
  const kh = b => soc.fetch(new Request('https://social/internal/kh', { method: 'POST', body: JSON.stringify(b) })).then(body);
  const get = m => worker.fetch(new Request('https://x.dev/api/kh?map=' + m), env).then(body);
  let r = await kh({ map: 'mansion', ms: 95000, names: ['VIPER-27'], accts: ['a'.repeat(24)] }); assert.ok(r.ok && r.rank === 1 && r.best);
  r = await kh({ map: 'mansion', ms: 80000, names: ['HAWK-11', 'VIPER-27'], accts: [] }); assert.equal(r.rank, 1);
  r = await kh({ map: 'mansion', ms: 99000, names: ['VIPER-27'], accts: ['a'.repeat(24)] }); assert.equal(r.rank, 3); assert.ok(!r.best, 'a slower run does not replace the best');
  assert.deepEqual((await get('mansion')).top.map(x => x.ms), [80000, 95000]);
  assert.equal((await kh({ map: 'u_abc123', ms: 60000, names: ['X'] })).ok, false, 'no boards for player-made maps');
  assert.equal((await kh({ map: 'mansion', ms: 1000, names: ['X'] })).ok, false, 'too fast to be real');
  assert.deepEqual((await get('nowhere')).top, []);
  // a room: a cleared run goes up once, and everyone in the room hears their place
  {
    const k1 = await join('/ws/KHRM22?name=EAGLE-3&t=' + A.ticket); await sleep(50); const rm = rooms.get('KHRM22'), sim = rm.host.sim;
    k1.ws.send(JSON.stringify({ t: 'choose', kh: true })); k1.ws.send(JSON.stringify({ t: 'start', map: 'terminal' })); await sleep(100); k1.ws.send(JSON.stringify({ t: 'loaded' })); await sleep(100);
    assert.ok(sim.kh); sim.timer = sim.M.time - 70; for (const n of sim.npcs) if (n.kind === 's') { n.st = 'd'; n.hp = 0; } await sleep(200);
    const m = k1.last('kh'); assert.ok(m && m.map === 'terminal' && m.rank === 1 && Math.abs(m.ms - 70000) < 500, JSON.stringify(m));
    assert.equal((await get('terminal')).top.length, 1); k1.ws.close(); await sleep(50);
  }
}
// quest-store: a free player leads SWAT only on the demo's missions; on a full-game mission he is moved to the terrorists, and he
// cannot join one already under way
{
  env.META_APP_SECRET = 'x'; const room = 'PAYD34';
  const own = await join('/ws/' + room + '?name=OWN'); const rm = rooms.get(room); rm.full.add(own.id);
  const fr = await join('/ws/' + room + '?name=FREE'); const sim = rm.host.sim;
  fr.ws.send(JSON.stringify({ t: 'team', team: 'swat' })); await sleep(50);
  own.ws.send(JSON.stringify({ t: 'start', map: 'villa' })); await sleep(80); assert.equal(sim.players.get(fr.id).team, 'swat', 'the villa: free as SWAT');
  own.ws.send(JSON.stringify({ t: 'end' })); await sleep(50); sim.phase = 'ended';
  own.ws.send(JSON.stringify({ t: 'restart', map: 'terminal' })); await sleep(80);
  assert.equal(sim.M.id, 'terminal'); assert.equal(sim.players.get(fr.id).team, 'tango', 'full-game mission: the free player plays a terrorist'); assert.ok(fr.last('swatlocked'));
  assert.equal(sim.players.get(own.id).team, 'swat');
  const late = await join('/ws/' + room + '?name=LATE'); assert.ok(late.last('swatlocked') && late.last('swatlocked').mid, 'no joining a full-game mission under way as SWAT'); assert.ok(![...sim.players.values()].some(p => p.name === 'LATE'));
  for (const c of [own, fr]) c.ws.close(); await sleep(50); delete env.META_APP_SECRET;
}
// OPEN ROOMS: open rooms and friends' rooms are listed by handle (never by code), with the host's callsign, the mission and the
// teams; joining by handle goes through the same rules (lobby only, room for the side, strangers only into open rooms)
{
  const tok = await Promise.all(['purchase-token-orla-00101', 'purchase-token-pete-00102', 'purchase-token-quin-00103', 'purchase-token-rita-00104'].map(t => post('/api/me', { token: t })));
  const [O, P, Q, R] = tok, id = t => t.ticket.split('.')[0], room = b => soc.fetch(new Request('https://social/internal/room', { method: 'POST', body: JSON.stringify(b) }));
  for (const [t, c] of [[O, 'HAWK-11'], [P, 'VIPER-27'], [Q, 'HAWK-12'], [R, 'VIPER-28']]) await post('/api/social/hello', { call: c }, t.ticket);
  // P and R are friends
  soc.befriend(id(P), id(R));
  await room({ code: 'WPENAA', open: true, swat: 2, tango: 0, n: 2, lobby: true, accts: [id(O)], map: 'terminal' });
  await room({ code: 'SHUTBB', open: false, swat: 1, tango: 0, n: 1, lobby: true, accts: [id(P)], map: 'mansion' });
  await room({ code: 'BUSYCC', open: true, swat: 4, tango: 1, n: 5, lobby: false, accts: [id(Q)], map: 'airport' });
  const mine = r => ['HAWK-11', 'VIPER-27', 'HAWK-12', 'VIPER-28'].includes(r.host), listR = (await post('/api/social/rooms', {}, R.ticket)).rooms.filter(mine), listQ = (await post('/api/social/rooms', {}, Q.ticket)).rooms;
  assert.ok(!JSON.stringify(listR).includes('WPENAA') && !JSON.stringify(listR).includes('SHUTBB'), 'codes are never listed');
  assert.deepEqual(listR.map(r => r.host), ['VIPER-27', 'HAWK-11', 'HAWK-12'], "the friend's closed room first, then open rooms in the lobby, then rooms in a mission");
  assert.equal(listR[0].friend, 'VIPER-27'); assert.equal(listR[1].map, 'terminal'); assert.equal(listR[1].swat, 2);
  assert.ok(!listQ.some(r => r.host === 'VIPER-27'), "a stranger does not see a friends-only room"); assert.ok(!listQ.some(r => r.host === 'HAWK-12'), 'nor your own');
  const busy = listR[2]; assert.ok(!busy.swatOk && !busy.tangoOk && busy.watchOk, 'a room in a mission: watch only');
  const rj = (h, side, t = R) => post('/api/social/rjoin', { h, side }, t.ticket);
  assert.equal((await rj(busy.h, 'swat')).error.slice(0, 22), 'They are in a mission:');
  assert.deepEqual(await rj(busy.h, 'watch'), { room: 'BUSYCC', as: 'spec' });
  assert.deepEqual(await rj(listR[0].h, 'swat'), { room: 'SHUTBB', as: '' }, "a friend's room: an ordinary join");
  assert.equal((await rj(listR[0].h, 'tango')).error, 'That room is not taking terrorists.', 'terrorists only into rooms opened to other players');
  assert.deepEqual(await rj(listR[1].h, 'tango'), { room: 'WPENAA', as: 'mm' }); assert.deepEqual(await rj(listR[1].h, 'swat'), { room: 'WPENAA', as: 'qp' });
  assert.equal((await rj(listR[0].h, 'swat', Q)).error, 'That room is no longer open to other players.', "a stranger cannot use a friends-only room's handle");
  assert.equal((await rj('0123456789abcdef', 'swat')).error, 'That room has closed.');
  // blocking hides the room
  soc.block(id(R), id(O)); assert.ok(!(await post('/api/social/rooms', {}, R.ticket)).rooms.some(r => r.host === 'HAWK-11'), 'a blocked player\'s room is hidden');
}
// play stats: one row per account per day; first day, full-game ownership (and the day it was bought, when that came later),
// platform. Retention counts players who came back the next day / within 7 days. Developer headsets are left out.
{
  const { statDay } = await import('../src/social.js'), realNow = Date.now, base = Date.parse('2027-01-10T17:00:00Z'), day = n => base + n * 86400e3;
  const seen = (acct, full, plat, at) => { Date.now = () => at; return soc.fetch(new Request('https://social/internal/seen', { method: 'POST', body: JSON.stringify({ acct, full, plat }) })); };
  const A = 'a'.repeat(24), B2 = 'b'.repeat(24), C = 'c'.repeat(24), D = 'd'.repeat(24);
  await seen(A, false, 'quest', day(0)); await seen(A, false, 'quest', day(1)); await seen(A, true, 'quest', day(1)); await seen(A, true, 'quest', day(9));
  await seen(B2, true, 'steam', day(0));
  await seen(C, false, 'quest', day(0)); await seen(C, false, 'quest', day(5));
  await seen(D, true, 'dev', day(0)); await seen(D, true, 'dev', day(1));
  Date.now = () => day(10);
  const st = await soc.fetch(new Request('https://social/internal/stats', { method: 'POST', body: JSON.stringify({ days: 14 }) })).then(r => r.json());
  Date.now = realNow;
  // q326: steps are kept once per player, checked, and counted for new players only
  const stp = (acct, s) => soc.fetch(new Request('https://social/step', { method: 'POST', headers: { 'x-acct': acct }, body: JSON.stringify({ s }) }));
  assert.equal((await stp(A, 'nonsense here')).status, 400);
  { const f = 'f'.repeat(24); await seen(f, false, 'quest', Date.now()); Date.now = realNow; await stp(f, 'vr'); await stp(f, 'vr'); await stp(f, 'go:villa'); await stp(f, 'buy');
    await soc.fetch(new Request('https://social/internal/seen', { method: 'POST', body: JSON.stringify({ acct: f, plat: 'quest', sv: 'failed clientAppUnavailable' }) }));
    const q = await soc.fetch(new Request('https://social/internal/stats', { method: 'POST', body: '{}' })).then(r => r.json());
    assert.equal(q.steps.n.vr, 1); assert.equal(q.steps.n['go:villa'], 1); assert.equal(q.steps.buy.buy, 1); assert.equal(q.store['failed clientAppUnavailable'], 1);
    await soc.fetch(new Request('https://social/forget', { method: 'POST', headers: { 'x-acct': f }, body: '{}' })); }
  const mine = st;
  assert.ok(mine.players >= 3 && mine.owners >= 2, 'players and owners counted');
  // q309: every owner has one reason; developer and tester headsets are counted apart
  assert.equal(Object.values(mine.why.owners).reduce((a, b) => a + b, 0), mine.owners, 'one reason per owner'); assert.ok(mine.devHeadsets >= 1);
  const d0 = mine.daily.find(x => x.day === new Date(statDay(day(0)) * 86400e3).toISOString().slice(0, 10)), d1 = mine.daily.find(x => x.day === new Date(statDay(day(1)) * 86400e3).toISOString().slice(0, 10));
  assert.equal(d0.new, 3, 'three new players on day 0 (the developer headset left out)'); assert.equal(d0.active, 3);
  assert.equal(d0.backNextDay, 1, 'one came back the next day'); assert.equal(d0.backIn7, 2, 'two came back within a week');
  assert.equal(d1.bought, 1, 'A bought the full game on day 1, after trying the demo'); assert.equal(d1.active, 1, 'one row per player per day');
  assert.equal(mine.plats.dev, undefined, 'developer headsets are not counted');
  assert.ok(mine.plats.steam >= 1 && mine.plats.quest >= 2);
  assert.ok((await soc.fetch(new Request('https://social/internal/seen', { method: 'POST', body: JSON.stringify({ acct: 'not-an-account', full: true }) }))).status === 400);
}
// the mission chain on the account (q232): a B or better in a room goes on every SWAT player's account (not a terrorist's, not on a
// C, not twice), and /api/me hands it back
{
  const P = await post('/api/me', { token: 'purchase-token-prog-00201' }), Q = await post('/api/me', { token: 'purchase-token-prog-00202' }), Z = await post('/api/me', { token: 'purchase-token-prog-00203' });
  assert.deepEqual(P.prog, [], 'nothing yet');
  const p1 = await join('/ws/PRGS22?name=PIKE-1&t=' + P.ticket), q1 = await join('/ws/PRGS22?name=QUAIL-2&t=' + Q.ticket), z1 = await join('/ws/PRGS22?name=ZULU-3&t=' + Z.ticket); await sleep(60);
  const rm = rooms.get('PRGS22'), sim = rm.host.sim; sim.players.get(z1.id).team = 'tango';
  sim.report = { result: 'MISSION FAILED', grade: 'F', total: 20, map: 'mansion', time: 300 }; await sleep(200);
  assert.deepEqual((await post('/api/me', { token: 'purchase-token-prog-00201' })).prog, [], 'a run that did not finish opens nothing');
  sim.report = { result: 'MISSION COMPLETE', grade: 'C', total: 72, map: 'mansion', time: 310 }; await sleep(200);
  assert.deepEqual((await post('/api/me', { token: 'purchase-token-prog-00201' })).prog, ['mansion']);
  assert.deepEqual((await post('/api/me', { token: 'purchase-token-prog-00202' })).prog, ['mansion'], 'the whole squad');
  assert.deepEqual((await post('/api/me', { token: 'purchase-token-prog-00203' })).prog, [], 'not the terrorist');
  const { MAPS: MP } = await import('../public/js/core/level.js'); MP.cruise.test = true;
  sim.report = { result: 'MISSION COMPLETE', grade: 'A', total: 95, map: 'cruise', time: 320 }; await sleep(200); MP.cruise.test = false;
  assert.deepEqual((await post('/api/me', { token: 'purchase-token-prog-00201' })).prog, ['mansion'], 'test maps are not in the chain');
  for (const c of [p1, q1, z1]) c.ws.close(); await sleep(50);
}
// q308: a new claim on the player's word alone (a restore, or a purchase the game closed during) is refused; the headset's own store
// listing the purchase is still believed; an account that claimed before q308 keeps its claim
{
  const q = (token, owned, claim) => post('/api/me', { token, plat: 'quest', owned, claim });
  const r1 = await q('purchase-token-rest-00301', true, 'restore'); assert.equal(r1.full, false, 'a new restore is refused'); assert.equal(r1.refused, 'restore'); assert.equal(r1.pass, '');
  const r2 = await q('purchase-token-rest-00302', true, 'pending'); assert.equal(r2.full, false, 'a new closed-purchase claim is refused'); assert.equal(r2.refused, 'pending');
  const r3 = await q('purchase-token-rest-00303', true, ''); assert.equal(r3.full, true, "the headset's own store is still believed"); assert.equal(r3.refused, '');
  const r4 = await q('purchase-token-rest-00303', true, 'restore'); assert.equal(r4.full, true, 'an account with a claim already recorded keeps it');
  const r5 = await q('purchase-token-rest-00301', true, 'restore'); assert.equal(r5.full, false, 'a refused claim stays refused');
  console.log('claim refusal ok');
}
console.log('social tests passed'); process.exit(0);

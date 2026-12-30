// quest-store: accounts, friends, blocking and terrorist matchmaking. One Durable Object ("social") with SQLite storage.
//
// Account: the game has no Meta login, so an account is the purchase of the full game. The app sends the purchase token it gets
// from Meta's Digital Goods service (the same purchase on every headset signed in to that Meta account); the Worker keeps only a
// salted SHA-256 of it (acct) and hands back a signed ticket. A development-unlocked headset sends a random device id instead.
// Nothing here is free text: callsigns are the preset ones, friends are made between two people who were in the same room.
//
// Rooms report themselves here (open to strangers or not, how many SWAT and terrorist players, lobby or mission, which mission) so
// QUICK MATCH can put a stranger, as a TERRORIST, into a SWAT room whose owner opened it, and QUICK PLAY one as SWAT. Room codes are only ever given to friends and matchmade
// players, never listed. OPEN ROOMS lists the rooms opened to other players and friends' rooms by a handle (a random token per room),
// with the host's preset callsign, the mission and the teams; joining by handle goes through the same checks as quick play and match.
import { cleanCallsign } from '../public/js/store/callsigns.js';
import { STORE } from '../public/js/store/config.js';

const enc = new TextEncoder();
const hex = buf => [...new Uint8Array(buf)].map(b => b.toString(16).padStart(2, '0')).join('');
export const sha = async s => hex(await crypto.subtle.digest('SHA-256', enc.encode(s)));
const hmacKey = secret => crypto.subtle.importKey('raw', enc.encode('ych-ticket:' + secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
const sign = async (secret, msg) => hex(await crypto.subtle.sign('HMAC', await hmacKey(secret), enc.encode(msg))).slice(0, 32);
export const socialSecret = env => env.SOCIAL_KEY || env.CREATOR_CODE || '';
export async function makeTicket(env, token) {
  const secret = socialSecret(env); if (!secret || typeof token !== 'string' || token.length < 8 || token.length > 4096) return null;
  // the account is not keyed by the secret: changing the secret signs everyone out but keeps their friends
  const acct = (await sha('ych-acct:' + token)).slice(0, 24), exp = Math.floor(Date.now() / 1000) + 7 * 86400;
  return { ticket: acct + '.' + exp + '.' + await sign(secret, acct + '.' + exp), acct };
}
export async function readTicket(env, t) {
  const secret = socialSecret(env); if (!secret || typeof t !== 'string') return null;
  const m = t.match(/^([0-9a-f]{24})\.(\d{10})\.([0-9a-f]{32})$/); if (!m || +m[2] < Date.now() / 1000) return null;
  const want = await sign(secret, m[1] + '.' + m[2]); let d = 0; for (let i = 0; i < 32; i++) d |= want.charCodeAt(i) ^ m[3].charCodeAt(i);
  return d ? null : m[1];
}

// quest-store: the full-game pass. Who owns the full game is decided here, not on the headset: /api/me asks Meta
// (verify_entitlement, with the app secret META_APP_SECRET, a Worker secret) whether this Meta user owns the add-on, and signs a
// pass bound to the account. A room lets only a pass holder lead a mission outside the demo. Signed tags: kind:acct.exp
export async function makeTag(env, kind, acct, days) { const secret = socialSecret(env); if (!secret) return ''; const exp = Math.floor(Date.now() / 1000) + days * 86400; return acct + '.' + exp + '.' + await sign(secret, kind + ':' + acct + '.' + exp); }
export async function readTag(env, kind, t) {
  const secret = socialSecret(env); if (!secret || typeof t !== 'string') return null;
  const m = t.match(/^([0-9a-f]{24}|dev)\.(\d{10})\.([0-9a-f]{32})$/); if (!m || +m[2] < Date.now() / 1000) return null;
  const want = await sign(secret, kind + ':' + m[1] + '.' + m[2]); let d = 0; for (let i = 0; i < 32; i++) d |= want.charCodeAt(i) ^ m[3].charCodeAt(i);
  return d ? null : m[1];
}
export const makePass = (env, acct) => makeTag(env, 'full', acct, 2);   // short: ownership is checked with Meta again at every launch
export const readPass = (env, t) => readTag(env, 'full', t);
export const makeDevToken = env => makeTag(env, 'dev', 'dev', 365);   // a headset unlocked with the creator code (?dev=)
export const readDevToken = async (env, t) => (await readTag(env, 'dev', t)) === 'dev';
// Steam (PC VR): the launcher gets a Web API ticket from the Steam client and sends it to /api/steam. The Worker checks it with
// Steam (publisher Web API key, Worker secret STEAM_WEB_API_KEY), asks whether that Steam user owns the full game, and answers with a
// short-lived signed code (5 minutes) that the launcher hands to the game page. The page trades it at /api/me for its ticket and pass.
// The account is a hash of the Steam id, so friends follow the Steam account to any PC.
export const steamAcct = async steamid => (await sha('ych-acct:steam:' + steamid)).slice(0, 24);
export const makeSteamCode = (env, acct, full) => makeTag(env, full ? 'steamF' : 'steamD', acct, 5 / 1440);
export async function readSteamCode(env, c) {
  const f = await readTag(env, 'steamF', c); if (f && f !== 'dev') return { acct: f, full: true };
  const d = await readTag(env, 'steamD', c); if (d && d !== 'dev') return { acct: d, full: false };
  return null;
}
export async function ticketFor(env, acct) {
  const secret = socialSecret(env); if (!secret) return null; const exp = Math.floor(Date.now() / 1000) + 7 * 86400;
  return { ticket: acct + '.' + exp + '.' + await sign(secret, acct + '.' + exp), acct };
}
// -> { steamid } or { error }
const STEAM_API = 'https://partner.steam-api.com';
export async function steamCheck(env, ticket, appid, identity) {
  if (!env.STEAM_WEB_API_KEY) return { error: 'not set up' };
  if (typeof ticket !== 'string' || !/^[0-9a-fA-F]{16,4096}$/.test(ticket)) return { error: 'bad ticket' };
  try {
    const q = new URLSearchParams({ key: env.STEAM_WEB_API_KEY, appid: String(appid), ticket });
    if (identity) q.set('identity', identity);
    const r = await fetch(STEAM_API + '/ISteamUserAuth/AuthenticateUserTicket/v1/?' + q), j = await r.json().catch(() => ({}));
    const p = j && j.response && j.response.params;
    if (!p || p.result !== 'OK' || !/^\d{15,20}$/.test(String(p.steamid || ''))) return { error: 'steam said no' + (j && j.response && j.response.error ? ': ' + String(j.response.error.errordesc || '').slice(0, 60) : '') };
    if (p.publisherbanned) return { error: 'banned' };
    return { steamid: String(p.steamid) };
  } catch (e) { return { error: 'steam unreachable' }; }
}
// does this Steam user own the app? -> 'yes' | 'no' | an error string
export async function steamOwns(env, steamid, appid) {
  try {
    const q = new URLSearchParams({ key: env.STEAM_WEB_API_KEY, steamid, appid: String(appid) });
    const r = await fetch(STEAM_API + '/ISteamUser/CheckAppOwnership/v4/?' + q), j = await r.json().catch(() => ({}));
    const o = j && j.appownership; if (!o) return 'steam error ' + r.status;
    return o.ownsapp === true ? 'yes' : 'no';
  } catch (e) { return 'steam unreachable'; }
}
// Meta: does this (app-scoped) user own the SKU? -> 'yes' | 'no' | an error string
export async function metaOwns(env, uid, sku, appId) {
  if (!env.META_APP_SECRET) return 'not set up'; if (!/^\d{5,25}$/.test(String(uid || ''))) return 'no user id';
  try {
    const r = await fetch('https://graph.oculus.com/' + appId + '/verify_entitlement', { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ access_token: 'OC|' + appId + '|' + env.META_APP_SECRET, user_id: String(uid), sku }) });
    const j = await r.json().catch(() => ({})); if (j && j.success === true) return 'yes'; if (j && j.success === false) return 'no';
    return 'meta error ' + r.status + (j && j.error && j.error.message ? ': ' + String(j.error.message).slice(0, 80) : '');
  } catch (e) { return 'meta unreachable'; }
}

const json = (o, status = 200) => new Response(JSON.stringify(o), { status, headers: { 'content-type': 'application/json', 'cache-control': 'no-store' } });
const ONLINE = 75e3, ROOM_FRESH = 30e3, MAX_FRIENDS = 100, MAX_REQ_DAY = 40;
export const ROOM_RE = /^[ABCDEFGHJKLMNPQRSTUVWXYZ23456789]{6}$/;

export class Social {
  constructor(state) {
    const q = this.sql = state.storage.sql;
    q.exec('CREATE TABLE IF NOT EXISTS acct (id TEXT PRIMARY KEY, call TEXT, seen INTEGER, room TEXT)');
    q.exec('CREATE TABLE IF NOT EXISTS friend (a TEXT, b TEXT, since INTEGER, PRIMARY KEY (a, b))');   // stored both ways
    q.exec('CREATE TABLE IF NOT EXISTS req (src TEXT, dst TEXT, at INTEGER, PRIMARY KEY (src, dst))');
    // in-game feedback sent (q218): for its rate limit only, no text kept
    q.exec('CREATE TABLE IF NOT EXISTS fb (ip TEXT, at INTEGER)');
    q.exec('CREATE TABLE IF NOT EXISTS block (a TEXT, b TEXT, PRIMARY KEY (a, b))');                 // a blocked b
    q.exec('CREATE TABLE IF NOT EXISTS tries (ip TEXT, day INTEGER, n INTEGER, PRIMARY KEY (ip, day))');   // tester-code attempts
    q.exec('CREATE TABLE IF NOT EXISTS room (code TEXT PRIMARY KEY, open INTEGER, swat INTEGER, tango INTEGER, n INTEGER, lobby INTEGER, accts TEXT, at INTEGER)');
    // the mission the room is set for (QUICK PLAY: demo players only into a demo mission: q278 the villa)
    try { q.exec('ALTER TABLE room ADD COLUMN map TEXT'); } catch (e) { }
    // OPEN ROOMS: the handle a room is listed by (never its code)
    try { q.exec('ALTER TABLE room ADD COLUMN tok TEXT'); } catch (e) { }
    // KILL HOUSE leaderboard: each squad's best time per map (who: the squad's accounts, else callsigns, sorted)
    // play stats (quest-store, 6 Dec 2026; /stats.html behind the creator code): per account, the first day played, whether it owns
    // the full game (and the day it was first seen owning it, if that came after its first day) and the platform; and each day it
    // played. Days are whole days in Toronto standard time. Accounts are the same one-way hashes as the friends accounts. DELETE ALL
    // MY DATA removes them too.
    q.exec('CREATE TABLE IF NOT EXISTS pstat (acct TEXT PRIMARY KEY, first INTEGER, full INTEGER, bought INTEGER, plat TEXT)');
    q.exec('CREATE TABLE IF NOT EXISTS pday (acct TEXT, d INTEGER, PRIMARY KEY (acct, d))');
    // q209: the last ownership check's answer (Meta's verify_entitlement, or why it could not ask) and whether the headset's own store
    // said this player owns it, so the stats show buyers Meta's check missed
    try { q.exec('ALTER TABLE pstat ADD COLUMN chk TEXT'); } catch (e) { }
    try { q.exec('ALTER TABLE pstat ADD COLUMN claim INTEGER'); } catch (e) { }
    // q326: whether Meta's store on the headset answered what the player owns ('ok', or 'failed <why>'), from the last launch
    try { q.exec('ALTER TABLE pstat ADD COLUMN sv TEXT'); } catch (e) { }
    // q326: how far each account has got (STEP_RE below), the first time only
    q.exec('CREATE TABLE IF NOT EXISTS pstep (acct TEXT, s TEXT, d INTEGER, PRIMARY KEY (acct, s))');
    // the mission chain (q232): the missions each account has cleared with a B or better as SWAT, written by the room that saw it
    q.exec('CREATE TABLE IF NOT EXISTS prog (acct TEXT, map TEXT, at INTEGER, PRIMARY KEY (acct, map))');
    q.exec('CREATE TABLE IF NOT EXISTS kh (map TEXT, who TEXT, names TEXT, n INTEGER, ms INTEGER, at INTEGER, PRIMARY KEY (map, who))');
  }
  all(q, ...a) { return [...this.sql.exec(q, ...a)]; }
  one(q, ...a) { return this.all(q, ...a)[0]; }
  isFriend(a, b) { return !!this.one('SELECT 1 FROM friend WHERE a = ? AND b = ?', a, b); }
  blocked(a, b) { return !!this.one('SELECT 1 FROM block WHERE (a = ? AND b = ?) OR (a = ? AND b = ?)', a, b, b, a); }
  befriend(a, b) { const now = Date.now(); this.sql.exec('INSERT OR IGNORE INTO friend (a, b, since) VALUES (?, ?, ?)', a, b, now); this.sql.exec('INSERT OR IGNORE INTO friend (a, b, since) VALUES (?, ?, ?)', b, a, now); this.sql.exec('DELETE FROM req WHERE (src = ? AND dst = ?) OR (src = ? AND dst = ?)', a, b, b, a); }
  unfriend(a, b) { this.sql.exec('DELETE FROM friend WHERE (a = ? AND b = ?) OR (a = ? AND b = ?)', a, b, b, a); this.sql.exec('DELETE FROM req WHERE (src = ? AND dst = ?) OR (src = ? AND dst = ?)', a, b, b, a); }
  rel(a, b) {   // what b is to a
    if (this.one('SELECT 1 FROM block WHERE a = ? AND b = ?', a, b)) return 'blocked';
    if (this.isFriend(a, b)) return 'friend';
    if (this.one('SELECT 1 FROM req WHERE src = ? AND dst = ?', a, b)) return 'sent';
    if (this.one('SELECT 1 FROM req WHERE src = ? AND dst = ?', b, a)) return 'got';
    return '';
  }
  // a asks b (both were in the same room). b asking back, or accepting, makes them friends.
  request(a, b) {
    if (!a || !b || a === b) return 'no';
    if (this.blocked(a, b)) return 'no';
    if (this.isFriend(a, b)) return 'friend';
    if (this.one('SELECT 1 FROM req WHERE src = ? AND dst = ?', b, a)) { if (this.count(a) >= MAX_FRIENDS || this.count(b) >= MAX_FRIENDS) return 'full'; this.befriend(a, b); return 'friend'; }
    if (this.one('SELECT COUNT(*) AS n FROM req WHERE src = ? AND at > ?', a, Date.now() - 864e5).n >= MAX_REQ_DAY) return 'limit';
    this.sql.exec('INSERT OR REPLACE INTO req (src, dst, at) VALUES (?, ?, ?)', a, b, Date.now()); return 'sent';
  }
  count(a) { return this.one('SELECT COUNT(*) AS n FROM friend WHERE a = ?', a).n; }
  block(a, b) { if (!a || !b || a === b) return; this.unfriend(a, b); this.sql.exec('INSERT OR IGNORE INTO block (a, b) VALUES (?, ?)', a, b); }
  khTop(map) { return this.all('SELECT names, n, ms FROM kh WHERE map = ? ORDER BY ms LIMIT 10', map).map(r => ({ names: r.names, n: r.n, ms: r.ms })); }
  roomOf(code) { const r = this.one('SELECT * FROM room WHERE code = ? AND at > ?', code, Date.now() - ROOM_FRESH); return r || null; }
  // q236: the room a friend is really in: the one their headset names, only while that room reports them as one of its players
  // (a headset that dropped out of a room, or was turned away, kept naming it, and a join landed in a room without them)
  friendRoom(id, room) { const r = room ? this.roomOf(room) : null; if (!r) return null; try { return JSON.parse(r.accts || '[]').includes(id) ? r : null; } catch (e) { return null; } }

  async fetch(req) {
    const url = new URL(req.url), p = url.pathname, now = Date.now();
    let b = {}; try { b = await req.json(); } catch (e) { }
    try {
      // ---- from Room Durable Objects (never reachable from outside: the Worker forwards only /api/social/<name> to /<name>) ----
      if (p === '/internal/room') {
        if (!ROOM_RE.test(b.code || '')) return json({ ok: false });
        if (!b.n) { this.sql.exec('DELETE FROM room WHERE code = ?', b.code); return json({ ok: true }); }
        const tok = (this.one('SELECT tok FROM room WHERE code = ?', b.code) || {}).tok || crypto.randomUUID().replace(/-/g, '').slice(0, 16);
        this.sql.exec('INSERT OR REPLACE INTO room (code, open, swat, tango, n, lobby, accts, at, map, tok) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)', b.code, b.open ? 1 : 0, b.swat | 0, b.tango | 0, b.n | 0, b.lobby ? 1 : 0, JSON.stringify((b.accts || []).filter(Boolean).slice(0, 8)), now, String(b.map || '').slice(0, 24), tok);
        return json({ ok: true });
      }
      // in-game feedback (q218): may this address send one now? 3 in 10 minutes, 12 a day; older marks cleared as it goes
      if (p === '/internal/fb') {
        const ip = String(b.ip || '').slice(0, 64); this.sql.exec('DELETE FROM fb WHERE at < ?', now - 86400000);
        const day = (this.one('SELECT COUNT(*) AS n FROM fb WHERE ip = ?', ip) || {}).n || 0, ten = (this.one('SELECT COUNT(*) AS n FROM fb WHERE ip = ? AND at > ?', ip, now - 600000) || {}).n || 0;
        if (day >= 12 || ten >= 3) return json({ ok: false });
        this.sql.exec('INSERT INTO fb (ip, at) VALUES (?, ?)', ip, now); return json({ ok: true });
      }
      if (p === '/internal/rels') {   // [[playerId, acct], ...] -> for each player: what each other player is to them
        const list = (b.players || []).slice(0, 8), out = {};
        for (const [id, a] of list) { out[id] = {}; for (const [id2, a2] of list) if (id2 !== id && a && a2) { const r = this.rel(a, a2); if (r) out[id][id2] = r; } }
        return json({ rels: out });
      }
      // play stats: a signed-in player opened the game today
      if (p === '/internal/seen') {
        const d = statDay(now), a = String(b.acct || ''), plat = ['quest', 'steam', 'web', 'dev'].includes(b.plat) ? b.plat : 'web';
        if (!/^[0-9a-f]{24}$/.test(a)) return json({ error: 'bad account' }, 400);
        this.sql.exec('INSERT OR IGNORE INTO pday (acct, d) VALUES (?, ?)', a, d);
        const o = this.one('SELECT * FROM pstat WHERE acct = ?', a);
        // q308: a claim on the player's word alone (b.ask: a restore, or a purchase the game closed during) stands only for an
        // account that already had a claim recorded; otherwise it is refused and the account is recorded without it
        const refused = !!b.ask && !(o && o.claim), full = (refused ? b.base : b.full) ? 1 : 0;
        if (refused) { b.claim = false; b.chk = 'refused ' + String(b.chk || ''); }
        if (!o) this.sql.exec('INSERT INTO pstat (acct, first, full, bought, plat) VALUES (?, ?, ?, NULL, ?)', a, d, full, plat);
        else this.sql.exec('UPDATE pstat SET full = ?, bought = ?, plat = ? WHERE acct = ?', full || o.full, full && !o.full && o.bought == null ? d : o.bought, plat, a);
        this.sql.exec('UPDATE pstat SET chk = ?, claim = ? WHERE acct = ?', String(b.chk || '').slice(0, 60), b.claim ? 1 : (o && o.claim) || 0, a);
        if (typeof b.sv === 'string' && b.sv) this.sql.exec('UPDATE pstat SET sv = ? WHERE acct = ?', b.sv.slice(0, 60), a);
        // (and the missions this account has opened the next one with)
        return json({ ok: true, refused, prog: this.all('SELECT map FROM prog WHERE acct = ?', a).map(r => r.map) });
      }
      // play stats for /stats.html (the Worker checks the creator code first). Your own developer headsets (plat 'dev') are left out
      if (p === '/internal/stats') {
        const today = statDay(now), days = Math.min(90, Math.max(7, +b.days || 30));
        const ps = this.all("SELECT * FROM pstat WHERE plat != 'dev'"), real = new Set(ps.map(r => r.acct));
        const byAcct = new Map(); for (const r of this.all('SELECT acct, d FROM pday')) { if (!real.has(r.acct)) continue; (byAcct.get(r.acct) || byAcct.set(r.acct, new Set()).get(r.acct)).add(r.d); }
        const back = (r, from, to) => { const s = byAcct.get(r.acct); if (!s) return false; for (let d = r.first + from; d <= r.first + to; d++) if (s.has(d)) return true; return false; };
        const rate = (rows, from, to) => rows.length ? { n: rows.length, back: rows.filter(r => back(r, from, to)).length } : { n: 0, back: 0 };
        const daily = []; for (let d = today - days + 1; d <= today; d++) {
          let active = 0; for (const s of byAcct.values()) if (s.has(d)) active++;
          const cohort = ps.filter(r => r.first === d);
          daily.push({ day: dayName(d), active, new: cohort.length, bought: ps.filter(r => r.bought === d).length,
            backNextDay: d < today ? rate(cohort, 1, 1).back : null, backIn7: d <= today - 7 ? rate(cohort, 1, 7).back : null });
        }
        const plats = {}; for (const r of ps) plats[r.plat] = (plats[r.plat] || 0) + 1;
        let played = 0; for (const s of byAcct.values()) played += s.size;
        return json({ since: ps.length ? dayName(Math.min(...ps.map(r => r.first))) : null, today: dayName(today), players: ps.length, owners: ps.filter(r => r.full).length,
          boughtLater: ps.filter(r => r.bought != null).length, day1: rate(ps.filter(r => r.first <= today - 1), 1, 1), day7: rate(ps.filter(r => r.first <= today - 7), 1, 7),
          avgDays: ps.length ? +(played / ps.length).toFixed(2) : 0, plats, daily,
          // q309: why each owner has the full game, from what the server recorded: Meta (or Steam) said yes; a headset claim (its own
          // store, a restore, a purchase the game closed during); otherwise the free weekend (Dec 10-11, freeNow). Your own and tester
          // headsets (creator code or test password) are counted apart
          why: (() => { const w = { meta: 0, store: 0, restore: 0, pending: 0, free: 0 }, wl = { ...w };
            for (const r of ps) { if (!r.full) continue; const c = String(r.chk || ''), k = /^yes/.test(c) ? 'meta' : r.claim ? (/restore/.test(c) ? 'restore' : /pending/.test(c) ? 'pending' : 'store') : 'free'; w[k]++; if (r.bought != null) wl[k]++; }
            return { owners: w, later: wl }; })(),
          // q326: how many players reached each step, of those first seen since the steps began to be recorded
          steps: (() => { const f = this.one("SELECT MIN(d) AS d FROM pstep"), from = f && f.d; if (from == null) return null; const newP = new Set(ps.filter(r => r.first >= from).map(r => r.acct)), n = {};
            for (const r of this.all('SELECT acct, s FROM pstep')) if (newP.has(r.acct)) n[r.s] = (n[r.s] || 0) + 1; const buy = {}; for (const r of this.all("SELECT acct, s FROM pstep WHERE s LIKE 'buy%'")) if (real.has(r.acct)) buy[r.s] = (buy[r.s] || 0) + 1;
            return { since: dayName(from), players: newP.size, n, buy }; })(),
          store: ps.reduce((m, r) => { if (r.sv) { const k = r.sv + (r.claim ? ' [owns]' : ''); m[k] = (m[k] || 0) + 1; } return m; }, {}),
          devHeadsets: (this.one("SELECT COUNT(*) AS n FROM pstat WHERE plat = 'dev'") || { n: 0 }).n,
          claims: ps.filter(r => r.claim).length, checks: ps.reduce((m, r) => { const k = (r.chk || 'not recorded yet') + (r.chk ? ' [' + r.plat + (r.claim ? ', owns on headset' : '') + ']' : ''); m[k] = (m[k] || 0) + 1; return m; }, {}) });
      }
      if (p === '/internal/try') {   // at most 20 tester-code attempts per network address per day
        const day = Math.floor(now / 864e5), r = this.one('SELECT n FROM tries WHERE ip = ? AND day = ?', b.ip || '', day), n = r ? r.n : 0;
        if (n >= 20) return json({ ok: false });
        this.sql.exec('INSERT OR REPLACE INTO tries (ip, day, n) VALUES (?, ?, ?)', b.ip || '', day, n + 1); this.sql.exec('DELETE FROM tries WHERE day < ?', day - 1);
        return json({ ok: true });
      }
      // a cleared KILL HOUSE run from a room: keep the squad's best, answer with its place and the top ten
      if (p === '/internal/kh') {
        const map = String(b.map || '').slice(0, 24), ms = b.ms | 0, names = (b.names || []).slice(0, 8).map(cleanCallsign), accts = (b.accts || []).filter(a => /^[0-9a-f]{24}$/.test(a)).sort();
        if (!/^[a-z0-9]{2,24}$/.test(map) || !names.length || ms < 5000 || ms > 36e5) return json({ ok: false });
        const who = accts.length === names.length ? accts.join(',') : names.slice().sort().join(','), old = this.one('SELECT ms FROM kh WHERE map = ? AND who = ?', map, who);
        if (!old || ms < old.ms) this.sql.exec('INSERT OR REPLACE INTO kh (map, who, names, n, ms, at) VALUES (?, ?, ?, ?, ?, ?)', map, who, names.join(', '), names.length, ms, now);
        const rank = this.one('SELECT COUNT(*) AS n FROM kh WHERE map = ? AND ms < ?', map, ms).n + 1;
        return json({ ok: true, rank, best: !old || ms < old.ms, top: this.khTop(map) });
      }
      // a mission cleared with a B or better: every SWAT player's account in the room gets it (q232)
      if (p === '/internal/prog') {
        const map = String(b.map || ''), accts = [...new Set((b.accts || []).filter(a => /^[0-9a-f]{24}$/.test(a)))].slice(0, 8);
        if (!/^[a-z0-9]{2,24}$/.test(map)) return json({ ok: false });
        for (const a of accts) this.sql.exec('INSERT OR IGNORE INTO prog (acct, map, at) VALUES (?, ?, ?)', a, map, now);
        return json({ ok: true, n: accts.length });
      }
      if (p === '/internal/khtop') return json({ top: this.khTop(String(b.map || url.searchParams.get('map') || '').slice(0, 24)) });
      if (p === '/internal/request') return json({ res: this.request(b.from, b.to) });
      if (p === '/internal/block') { this.block(b.from, b.to); return json({ ok: true }); }

      // ---- from players (the Worker has checked the ticket and set x-acct) ----
      const me = req.headers.get('x-acct') || ''; if (!/^[0-9a-f]{24}$/.test(me)) return json({ error: 'Not signed in' }, 401);
      if (p === '/step') {
        const s = String(b.s || ''); if (!STEP_RE.test(s)) return json({ error: 'bad step' }, 400);
        this.sql.exec('INSERT OR IGNORE INTO pstep (acct, s, d) VALUES (?, ?, ?)', me, s, statDay(now)); return json({ ok: true });
      }
      if (p === '/hello') {   // presence, and my friends and requests
        const room = ROOM_RE.test(b.room || '') ? b.room : '';
        this.sql.exec('INSERT OR REPLACE INTO acct (id, call, seen, room) VALUES (?, ?, ?, ?)', me, cleanCallsign(b.call), now, room);
        const friends = this.all('SELECT f.b AS id, a.call, a.seen, a.room FROM friend f LEFT JOIN acct a ON a.id = f.b WHERE f.a = ? ORDER BY a.seen DESC', me).map(f => {
          const online = !!f.seen && now - f.seen < ONLINE, r = online ? this.friendRoom(f.id, f.room) : null;
          return { id: f.id, call: f.call || 'OFFICER', online, inRoom: !!r, canJoin: !!r && r.n < 8 };
        });
        const requests = this.all('SELECT r.src AS id, a.call FROM req r LEFT JOIN acct a ON a.id = r.src WHERE r.dst = ? AND NOT EXISTS (SELECT 1 FROM block k WHERE k.a = ? AND k.b = r.src) ORDER BY r.at DESC LIMIT 20', me, me).map(r => ({ id: r.id, call: r.call || 'OFFICER' }));
        return json({ friends, requests });
      }
      const other = typeof b.id === 'string' && /^[0-9a-f]{24}$/.test(b.id) ? b.id : '';
      if (p === '/accept') { if (!other || !this.one('SELECT 1 FROM req WHERE src = ? AND dst = ?', other, me)) return json({ error: 'No such request' }, 404); if (this.count(me) >= MAX_FRIENDS) return json({ error: 'Your friends list is full (100).' }, 409); this.befriend(me, other); return json({ ok: true }); }
      if (p === '/decline') { this.sql.exec('DELETE FROM req WHERE src = ? AND dst = ?', other, me); return json({ ok: true }); }
      if (p === '/remove') { this.unfriend(me, other); return json({ ok: true }); }
      if (p === '/block') { this.block(me, other); return json({ ok: true }); }
      if (p === '/forget') {   // privacy: delete everything about this account (presence, friends both ways, requests, blocks)
        this.sql.exec('DELETE FROM pstat WHERE acct = ?', me); this.sql.exec('DELETE FROM pday WHERE acct = ?', me); this.sql.exec('DELETE FROM pstep WHERE acct = ?', me);
        this.sql.exec('DELETE FROM acct WHERE id = ?', me); this.sql.exec('DELETE FROM friend WHERE a = ? OR b = ?', me, me); this.sql.exec('DELETE FROM req WHERE src = ? OR dst = ?', me, me); this.sql.exec('DELETE FROM block WHERE a = ? OR b = ?', me, me);
        return json({ ok: true });
      }
      if (p === '/join') {   // a friend's room code, only for a friend
        if (!other || !this.isFriend(me, other) || this.blocked(me, other)) return json({ error: 'Not your friend' }, 403);
        const f = this.one('SELECT seen, room FROM acct WHERE id = ?', other), r = f && now - f.seen < ONLINE ? this.friendRoom(other, f.room) : null;
        if (!r) return json({ error: 'Your friend is not in a room right now.' }, 404);
        if (r.n >= 8 && !b.watch) return json({ error: "Your friend's room is full." }, 409);   // watch: spectating does not take a place
        return json({ room: r.code });
      }
      if (p === '/match') {   // QUICK MATCH: a stranger, as a terrorist, into an open SWAT room
        const rooms = this.all('SELECT * FROM room WHERE open = 1 AND lobby = 1 AND swat >= 1 AND tango < 4 AND n < 8 AND at > ? ORDER BY tango ASC, n DESC, at DESC', now - ROOM_FRESH);
        for (const r of rooms) {
          const accts = JSON.parse(r.accts || '[]'); if (accts.includes(me) || accts.some(a => this.blocked(me, a))) continue;
          this.sql.exec('UPDATE room SET n = n + 1, tango = tango + 1 WHERE code = ?', r.code);   // hold the place until the room reports again
          return json({ room: r.code });
        }
        return json({ wait: true, open: this.one('SELECT COUNT(*) AS n FROM room WHERE open = 1 AND at > ?', now - ROOM_FRESH).n });
      }
      // OPEN ROOMS: rooms opened to other players, and friends' rooms, newest reports only, none with someone either side blocked
      if (p === '/rooms') {
        const friends = new Set(this.all('SELECT b FROM friend WHERE a = ?', me).map(r => r.b)), out = [];
        for (const r of this.all('SELECT * FROM room WHERE at > ? ORDER BY n DESC, at DESC LIMIT 200', now - ROOM_FRESH)) {
          const accts = JSON.parse(r.accts || '[]'), fr = accts.find(a => friends.has(a)) || '';
          if (!r.tok || accts.includes(me) || (!r.open && !fr) || accts.some(a => this.blocked(me, a))) continue;
          const call = a => (a && (this.one('SELECT call FROM acct WHERE id = ?', a) || {}).call) || 'OFFICER';
          const lobby = !!r.lobby, room = r.n < 8;
          out.push({ h: r.tok, host: call(accts[0]), friend: fr ? call(fr) : '', map: r.map || '', swat: r.swat, tango: r.tango, n: r.n, lobby, open: !!r.open,
            swatOk: lobby && room && r.swat < 4 && (r.open || !!fr), tangoOk: lobby && room && r.open && r.swat >= 1 && r.tango < 4, watchOk: true });
          if (out.length >= 30) break;
        }
        out.sort((a, b) => (b.friend ? 1 : 0) - (a.friend ? 1 : 0) || (b.lobby ? 1 : 0) - (a.lobby ? 1 : 0));
        return json({ rooms: out });
      }
      // OPEN ROOMS: join one by its handle. as: 'qp' (SWAT, a stranger), 'mm' (terrorist, a stranger), '' (a friend's room), 'spec'
      if (p === '/rjoin') {
        const r = typeof b.h === 'string' && /^[0-9a-f]{16}$/.test(b.h) ? this.one('SELECT * FROM room WHERE tok = ? AND at > ?', b.h, now - ROOM_FRESH) : null;
        if (!r) return json({ error: 'That room has closed.' }, 404);
        const accts = JSON.parse(r.accts || '[]'), fr = accts.some(a => this.isFriend(me, a));
        if (accts.some(a => this.blocked(me, a))) return json({ error: 'That room has closed.' }, 404);
        if (!r.open && !fr) return json({ error: 'That room is no longer open to other players.' }, 403);
        if (b.side === 'watch') return json({ room: r.code, as: 'spec' });
        if (!r.lobby) return json({ error: 'They are in a mission: watch, or try again when they are back in the lobby.' }, 409);
        if (r.n >= 8) return json({ error: 'That room is full.' }, 409);
        if (b.side === 'tango') {
          if (!r.open || r.swat < 1 || r.tango >= 4) return json({ error: 'That room is not taking terrorists.' }, 409);
          this.sql.exec('UPDATE room SET n = n + 1, tango = tango + 1 WHERE code = ?', r.code); return json({ room: r.code, as: 'mm' });
        }
        if (r.swat >= 4) return json({ error: 'The SWAT squad is full.' }, 409);
        this.sql.exec('UPDATE room SET n = n + 1, swat = swat + 1 WHERE code = ?', r.code);
        // a friend's room: an ordinary join (their room need not be open); a stranger's: as quick play does
        return json({ room: r.code, as: fr ? '' : 'qp' });
      }
      if (p === '/qp') {   // QUICK PLAY: a stranger, as SWAT, into an open room in its training room with an officer's place free (a demo player: only a room set for a demo mission, q278 the villa)
        const rooms = this.all('SELECT * FROM room WHERE open = 1 AND lobby = 1 AND swat >= 1 AND swat < 4 AND n < 8 AND at > ?' + (b.demo ? ' AND map IN (' + STORE.demoMaps.filter(m => m !== 'training').map(m => "'" + m + "'").join(',') + ')' : '') + ' ORDER BY swat DESC, at DESC', now - ROOM_FRESH);
        for (const r of rooms) {
          const accts = JSON.parse(r.accts || '[]'); if (accts.includes(me) || accts.some(a => this.blocked(me, a))) continue;
          this.sql.exec('UPDATE room SET n = n + 1, swat = swat + 1 WHERE code = ?', r.code);   // hold the place until the room reports again
          return json({ room: r.code });
        }
        return json({ wait: true });
      }
      return json({ error: 'Not found' }, 404);
    } catch (e) { return json({ error: 'Bad request: ' + (e && e.message) }, 400); }
  }
}

// ---- test mode: a signed tester token for whoever typed the TEST_CODE (Worker secret) ----
export async function makeTesterToken(env) { const secret = socialSecret(env), exp = Math.floor(Date.now() / 1000) + 90 * 86400; return 'tst.' + exp + '.' + await sign(secret, 'tester.' + exp); }
// why a tester token fails (for the headset to show): '' when it is good. key: 6 hex of a hash of the signing secret (not the
// secret), so two places that disagree about a token can be seen to hold different secrets
export async function testerWhy(env, t) {
  const secret = socialSecret(env), key = secret ? (await sha('fp:' + secret)).slice(0, 6) : 'none';
  if (!secret) return 'no signing secret (key none)'; if (!env.TEST_CODE) return 'no TEST_CODE (key ' + key + ')'; if (typeof t !== 'string' || !t) return 'no token (key ' + key + ')';
  const m = t.match(/^tst\.(\d{10})\.([0-9a-f]{32})$/); if (!m) return 'bad format, length ' + t.length + ' (key ' + key + ')'; if (+m[1] < Date.now() / 1000) return 'expired (key ' + key + ')';
  return (await readTesterToken(env, t)) ? '' : 'signature (key ' + key + ')';
}
export async function readTesterToken(env, t) {
  const secret = socialSecret(env); if (!secret || !env.TEST_CODE || typeof t !== 'string') return false;
  const m = t.match(/^tst\.(\d{10})\.([0-9a-f]{32})$/); if (!m || +m[1] < Date.now() / 1000) return false;
  const want = await sign(secret, 'tester.' + m[1]); let d = 0; for (let i = 0; i < 32; i++) d |= want.charCodeAt(i) ^ m[2].charCodeAt(i); return !d;
}
// play stats count whole days in Toronto standard time (UTC-5 all year: a day never splits in two)
const STEP_RE = /^(vr|min(2|5|10|20)|tutdone|tut:[a-z0-9]{2,12}|(go|end):[a-z0-9]{2,16}|buy|buyok|buyno)$/;
export const statDay = t => Math.floor((t - 5 * 3600e3) / 86400e3);
const dayName = d => new Date(d * 86400e3).toISOString().slice(0, 10);
export function sameCode(a, b) { if (typeof a !== 'string' || typeof b !== 'string' || !b) return false; let d = a.length ^ b.length; for (let i = 0; i < Math.max(a.length, b.length); i++) d |= (a.charCodeAt(i) | 0) ^ (b.charCodeAt(i) | 0); return !d; }

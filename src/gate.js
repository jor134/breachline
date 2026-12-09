// Who may open the game. The game pages (/play, /editor) and the rooms (/ws/...) answer only a platform listed in PLATFORMS;
// anyone else gets quest-only.html. The home page, how-to, privacy, support, stats, delete-data and the APIs stay open to all
// (the APIs give nothing away without a signed ticket or pass anyway).
//
// To add a platform: add an entry to PLATFORMS. `fromRequest` decides from the request alone (a headset's browser), or
// `fromQuery` trades a one-time launch code in the address for an entry cookie (a launcher, like Steam's), so the rooms and
// later page loads let that browser in too. Dev mode (/dev with the creator code) is always on top, for your phone or desktop.
import { readSteamCode, makeTag, readTag, sameCode } from './social.js';

const QUEST_UA = /OculusBrowser|Quest|Oculus|Horizon/i;
export const PLATFORMS = [
  { name: 'quest', fromRequest: req => QUEST_UA.test(req.headers.get('User-Agent') || '') },
  // Steam (PC VR): the launcher (desktop/main.js) opens play.html?steam=<5-minute code from /api/steam>. A valid code lets that
  // browser in for 7 days; every launch renews it.
  { name: 'steam', fromQuery: async (env, url) => { const c = url.searchParams.get('steam'); const sc = c && await readSteamCode(env, c); return sc ? sc.acct : null; }, days: 7 },
  // { name: 'pico', fromRequest: req => /PicoBrowser/i.test(req.headers.get('User-Agent') || '') },   // an example of the next one
];

const COOKIE = 'ych_entry', DEV_DAYS = 30;
const cookieOf = req => { const m = new RegExp('(?:^|;\\s*)' + COOKIE + '=([^;]+)').exec(req.headers.get('Cookie') || ''); return m ? decodeURIComponent(m[1]) : ''; };
const setCookie = (val, days) => `${COOKIE}=${encodeURIComponent(val)}; Path=/; Max-Age=${Math.round(days * 86400)}; Secure; HttpOnly; SameSite=Lax`;

// the pages and connections that are the game itself
export const gated = path => /^\/(play|editor)(\.html)?$/.test(path) || /^\/ws\//.test(path);

// { ok, via, cookie }: cookie is a Set-Cookie header to send back (a launcher's code traded for an entry pass)
export async function entry(req, env, url) {
  for (const p of PLATFORMS) if (p.fromRequest && p.fromRequest(req)) return { ok: true, via: p.name };
  const c = cookieOf(req);
  if (c) { for (const kind of ['entry:dev', ...PLATFORMS.filter(p => p.fromQuery).map(p => 'entry:' + p.name)]) { const who = await readTag(env, kind, c); if (who) return { ok: true, via: kind.slice(6) }; } }
  for (const p of PLATFORMS) if (p.fromQuery) { const who = await p.fromQuery(env, url); if (who) return { ok: true, via: p.name, cookie: setCookie(await makeTag(env, 'entry:' + p.name, who, p.days || 7), p.days || 7) }; }
  return { ok: false };
}

// /dev: turn dev mode on for this browser with the creator code (the same code as the headset unlock), or off at /dev/off
export async function devRoute(req, env, url) {
  const html = (msg, on) => new Response(`<!DOCTYPE html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>You Can't Hide dev mode</title>
<style>body{font:16px system-ui;background:#0a1020;color:#e8eef5;max-width:520px;margin:12vh auto;padding:0 20px}input,button{font:inherit;padding:12px;border-radius:8px;border:1px solid #2c4a6b;background:#0c1118;color:#e8eef5}button{background:#2f7de1;border:0;cursor:pointer}a{color:#7dd0ff}p{color:#9fb0c2}</style>
<h1>DEV MODE</h1><p>${msg}</p>${on ? '<p><a href="/play.html?classic=1">Open the game (development screen)</a> · <a href="/play.html">Open the game</a> · <a href="/dev/off">Turn dev mode off here</a></p>' : '<form method="post"><input type="password" name="code" placeholder="Creator code" autofocus> <button>Turn on</button></form>'}`,
    { headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' } });
  const on = !!(await readTag(env, 'entry:dev', cookieOf(req)));
  if (url.pathname === '/dev/off') return new Response(null, { status: 303, headers: { location: '/dev', 'set-cookie': `${COOKIE}=; Path=/; Max-Age=0; Secure; HttpOnly; SameSite=Lax` } });
  if (req.method === 'POST') {
    const f = await req.formData().catch(() => null), got = f ? String(f.get('code') || '') : '';
    await new Promise(r => setTimeout(r, 400)); // slows guessing
    if (!sameCode(got, env.CREATOR_CODE || '')) return html('That code isn’t right.', false);
    return new Response(null, { status: 303, headers: { location: '/dev', 'set-cookie': setCookie(await makeTag(env, 'entry:dev', 'dev', DEV_DAYS), DEV_DAYS) } });
  }
  return html(on ? 'Dev mode is on for this browser for 30 days: the game, the editor and the rooms open here.' : 'Enter the creator code to open the game in this browser.', on);
}

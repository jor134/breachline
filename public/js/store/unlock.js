// The full-game unlock. In the app installed from the Meta Horizon Store the Digital Goods service exists: listPurchases() says
// whether this account owns the 'full_game' add-on (checked every launch, so a purchase on another headset carries over), and
// PaymentRequest opens Meta's own purchase dialog. Anywhere else (the bare website, a copied APK) there is no service, so only
// the demo plays, unless this device was unlocked for development with ?dev=<creator code> (checked by the Worker).
import { STORE } from './config.js';
import { MAPS } from '../core/level.js';
import { TEST } from './tester.js';

const get = k => { try { return localStorage.getItem(k); } catch (e) { return null; } }, put = (k, v) => { try { localStorage.setItem(k, v); } catch (e) { } };
const skuOf = p => p && (p.itemId || p.sku || p.itemID);
// this headset's own id (the friends account when there is no purchase token: the same key and form social.js uses)
const headsetId = () => { let d = get('ych_devid'); if (!d) { d = 'dev:' + [...crypto.getRandomValues(new Uint8Array(16))].map(b => b.toString(16).padStart(2, '0')).join(''); put('ych_devid', d); } return d; };
// q234 stopgap while Meta's store service fails in the store app (clientAppUnavailable): a purchase the game could not hear about
// is believed on this headset. ych_pending is set just before Meta's purchase dialog opens and cleared when the game hears the
// answer; still set at the next launch means the store took over the headset (the game closed) mid-purchase. RESTORE (two taps)
// claims it by hand. The Worker believes the claim only while Meta cannot be asked; once Meta answers for the user, Meta decides.
const PEND_DAYS = 14;

export function makeUnlock() {
  const U = { gate: STORE.gate === 'iap', listOk: false, owned: false, token: '', uid: '', devTok: get('bl_devtok') || '', devHave: get('bl_dev') === '1', store: false, svc: null, price: '', err: '', platform: 'web', steamMe: null };
  // the creator unlock (every mission, test maps included) holds while this headset has it; CREDITS > DEBUG ON > CREATOR UNLOCK
  // switches it off (bl_devoff) to see what everyone else sees, and back on
  Object.defineProperty(U, 'dev', { get: () => U.devHave && get('bl_devoff') !== '1' });
  U.setDevOff = off => { put('bl_devoff', off ? '1' : ''); if (!off) try { localStorage.removeItem('bl_devoff'); } catch (e) { } TEST.setOff(!!off); };
  U.gotDev = j => { if (!j || !j.dev) return; put('bl_dev', '1'); put('bl_devtok', j.dev); U.devHave = true; U.devTok = j.dev; U.setDevOff(false); };
  TEST.creator = () => U.dev;
  TEST.gotDev = U.gotDev;
  // q302: only the first time, so a Creator Unlock switched off in debug stays off
  TEST.oldPass = j => { if (!U.devHave) U.gotDev(j); };
  // (q298) the creator unlock on and no tester pass on this headset: fetch one with the creator token, now and when it is switched on
  const passUp = () => { if (U.dev && U.devTok && !TEST.ok) TEST.ready.then(() => { if (!TEST.ok) TEST.fromDev(U.devTok); }); };
  passUp(); const setOff0 = U.setDevOff; U.setDevOff = off => { setOff0(off); if (!off) passUp(); };
  U.ready = (async () => {
    const code = new URLSearchParams(location.search).get('dev');
    if (code === 'off') { try { localStorage.removeItem('bl_dev'); localStorage.removeItem('bl_devtok'); localStorage.removeItem('bl_full'); } catch (e) { } U.devHave = false; U.devTok = ''; history.replaceState(null, '', location.pathname); }   // ?dev=off: back to what a buyer sees
    else if (code) {
      try { const r = await fetch('api/unlock', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ code }) }); if (r.ok) { const j = await r.json().catch(() => ({})); U.gotDev(j); if (j.tt) TEST.take(j.tt); } } catch (e) { }
      history.replaceState(null, '', location.pathname);   // the code never stays in the address bar
    }
    // Steam (PC VR): the launcher opens the game with ?steam=<code> from /api/steam. Trade it for the account and the full-game
    // answer now; social.js reuses the result instead of signing in again
    const sc = new URLSearchParams(location.search).get('steam');
    if (sc) {
      U.platform = 'steam'; put('bl_steam', '1'); history.replaceState(null, '', location.pathname);
      try {
        const r = await fetch('api/me', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ steam: sc }) }), j = await r.json();
        if (j.ticket) { U.steamMe = j; U.owned = !!j.full; put('bl_full', U.owned ? '1' : '0'); }
        else U.err = j.error || 'Steam sign-in failed';
      } catch (e) {
        // offline: trust the last check
        U.owned = get('bl_full') === '1';
      }
      return;
    }
    if (get('bl_steam') === '1') { U.platform = 'steam'; U.owned = get('bl_full') === '1'; }
    if (typeof window.getDigitalGoodsService !== 'function') return;
    try {
      U.svc = await window.getDigitalGoodsService(STORE.billing); U.store = true;
      // the Meta user (app-scoped id): the server asks Meta whether this user owns the full game (needs the User ID grant in the Data Use Checkup; 0 = none)
      try { if (U.svc.getLoggedInUserId) { const id = String(await U.svc.getLoggedInUserId()); if (id && id !== '0') U.uid = id; } } catch (e) { }
      const mine = (await U.svc.listPurchases()).find(p => skuOf(p) === STORE.sku); U.owned = !!mine; U.listOk = true; put('bl_full', U.owned ? '1' : '0');
      if (mine && mine.purchaseToken) U.token = mine.purchaseToken;   // quest-store: the account for friends (js/store/social.js)
      const it = (await U.svc.getDetails([STORE.sku])).find(d => skuOf(d) === STORE.sku);
      if (it && it.price) U.price = new Intl.NumberFormat(undefined, { style: 'currency', currency: it.price.currency }).format(+it.price.value);
    } catch (e) { U.err = String(e && e.message || e); if (get('bl_full') === '1') U.owned = true; }   // offline: trust the last check
    // the stopgap: a purchase claimed on this headset (a restore, or a purchase the game closed during). Only while Meta's
    // purchase list can't be read: when it can, its answer wins and any claim (and a pending purchase) is dropped
    if (U.listOk) { for (const k of ['ych_claim', 'ych_pending']) try { localStorage.removeItem(k); } catch (e) { } U.claim = ''; return; }
    U.claim = get('ych_claim') || '';
    const pend = +get('ych_pending') || 0;
    if (pend) {
      try { localStorage.removeItem('ych_pending'); } catch (e) { }
      if (Date.now() - pend < PEND_DAYS * 864e5 && !U.token && !U.owned && !U.claim) { U.claim = 'pending:' + headsetId(); put('ych_claim', U.claim); U.restored = 'pending'; }
    }
    if (U.claim && !U.owned) { U.owned = true; put('bl_full', '1'); }
  })();
  // Store check (q223, settings > STORE CHECK): asks Meta's store service everything again, fresh, and reports each answer or the
  // exact error, for diagnosing purchases on a headset. Read only: buys nothing, changes no unlock.
  U.check = async () => {
    const L = [], er = e => (e && e.name ? e.name : 'Error') + ': ' + String(e && e.message || e), wait = (p, s = 10) => Promise.race([p, new Promise((_, no) => setTimeout(() => no(Object.assign(new Error('no answer in ' + s + ' s'), { name: 'Timeout' })), s * 1000))]);
    const dg = typeof window.getDigitalGoodsService === 'function';
    L.push('Digital Goods API: ' + (dg ? 'present' : 'missing') + '   PaymentRequest: ' + (typeof PaymentRequest === 'function' ? 'present' : 'missing'));
    L.push('Running as: ' + (document.referrer.startsWith('android-app://') ? document.referrer : matchMedia('(display-mode: standalone)').matches ? 'installed app' : 'browser tab'));
    let svc = null;
    if (dg) { try { svc = await wait(window.getDigitalGoodsService(STORE.billing)); L.push('Service: available'); } catch (e) { L.push('Service: ' + er(e)); } }
    else L.push('Service: not available (no Digital Goods API here)');
    if (svc) {
      if (typeof svc.getLoggedInUserId !== 'function') L.push('Meta user id: getLoggedInUserId is missing');
      else try { L.push('Meta user id: ' + JSON.stringify(await wait(svc.getLoggedInUserId()))); } catch (e) { L.push('Meta user id: ' + er(e)); }
      try { const d = await wait(svc.getDetails([STORE.sku])) || [], it = d.find(x => skuOf(x) === STORE.sku);
        L.push('Full game add-on (' + STORE.sku + '): ' + (it ? 'found, ' + (it.price ? it.price.value + ' ' + it.price.currency : 'no price') + (it.title ? ', "' + it.title + '"' : '') : 'not found, ' + d.length + ' item(s) returned')); }
      catch (e) { L.push('Full game add-on (' + STORE.sku + '): ' + er(e)); }
      try { const p = await wait(svc.listPurchases()) || []; L.push('Purchases: ' + p.length + ' item(s)' + (p.length ? ': ' + p.map(skuOf).join(', ') : '')); }
      catch (e) { L.push('Purchases: ' + er(e)); }
    }
    L.push('At launch: ' + (U.err || 'no error') + '; owned ' + (U.owned ? 'yes' : 'no') + '; creator unlock ' + (U.dev ? 'yes' : 'no'));
    return L;
  };
  // (and while the free weekend runs: STORE.freeUntil)
  U.free = () => !!STORE.freeUntil && Date.now() < Date.parse(STORE.freeUntil);
  // q308: the server no longer believes a new claim on the player's word (a restore, or a purchase the game closed during): it is
  // dropped here too, so this headset shows the demo again
  U.dropClaim = () => { U.owned = false; U.claim = ''; U.restored = ''; for (const k of ['ych_claim', 'ych_pending', 'bl_full']) { try { localStorage.removeItem(k); } catch (e) { } } };
  // q326: did Meta's store answer when asked what this player owns? 'ok', the error, or '' (no store service here)
  U.storeSays = () => U.platform === 'steam' || !U.store ? '' : U.listOk ? 'ok' : 'failed ' + (/clientAppUnavailable/i.test(U.err) ? 'clientAppUnavailable' : U.err.replace(/[^\w .:-]/g, '').slice(0, 40) || 'no reason given');
  U.full = () => !U.gate || U.owned || U.dev || U.free();
  // owning a mission: the full game (or the free weekend), or a demo map. Enough to join someone else's room on it.
  U.ownsMap = id => U.full() || STORE.demoMaps.includes(id);
  // the chain (STORE.order): the missions this headset has cleared with a B or better as SWAT, kept on the headset
  U.prog = new Set((() => { try { return JSON.parse(get('bl_prog') || '[]'); } catch (e) { return []; } })());
  // the account's list from the server (q232: the room records it, so it is the one that counts when signed in); kept here too
  U.setProg = list => { U.prog = new Set(list.filter(id => typeof id === 'string')); put('bl_prog', JSON.stringify([...U.prog])); };
  U.earn = id => { if (!STORE.order.includes(id) || U.prog.has(id)) return false; U.prog.add(id); put('bl_prog', JSON.stringify([...U.prog])); return true; };
  // q265: the skip. Runs as SWAT on a chained mission that didn't finish are counted on this headset; after STORE.skipAfter of them
  // the locked panel offers to open the next one anyway, and a skipped mission counts as cleared for the chain (on this headset)
  const loadJ = (k, d) => { try { return JSON.parse(get(k) || '') || d; } catch (e) { return d; } };
  U.fails = loadJ('bl_fails', {}); U.skips = new Set(loadJ('bl_skips', []));
  U.fail = id => { if (!STORE.order.includes(id) || U.prog.has(id)) return; U.fails[id] = (U.fails[id] || 0) + 1; put('bl_fails', JSON.stringify(U.fails)); };
  U.canSkip = id => (U.fails[id] || 0) >= STORE.skipAfter;
  U.skip = id => { U.skips.add(id); put('bl_skips', JSON.stringify([...U.skips])); };
  // the mission that must be cleared first ('' when none): the nearest released one before it in the order
  U.needs = id => { const o = STORE.order, i = o.indexOf(id); if (!STORE.chain || i <= 0 || U.dev) return '';
    for (let k = i - 1; k >= 0; k--) { const p = o[k]; if (MAPS[p] && !MAPS[p].test) return U.cleared(p) ? '' : p; } return ''; };
  // q278: the mansion was the first mission until the villa took its place; a player who cleared it keeps his place in the chain
  U.cleared = p => U.prog.has(p) || U.skips.has(p) || (p === 'villa' && U.prog.has('mansion'));
  // leading a mission (picking it on the board): owned, and the one before it cleared
  U.mapOk = id => U.ownsMap(id) && !U.needs(id);
  // Meta's purchase dialog. Resolves true once the add-on is owned.
  U.buy = async () => {
    if (!U.svc || typeof PaymentRequest !== 'function') return false;
    const req = new PaymentRequest([{ supportedMethods: STORE.billing, data: { sku: STORE.sku } }], { total: { label: 'Total', amount: { currency: 'USD', value: '0' } } });   // amounts are not used by Meta
    // until show() answers, a purchase is pending: if Meta's store takes over and the game closes, the next launch finds it (above)
    put('ych_pending', String(Date.now()));
    let res; try { res = await req.show(); } finally { try { localStorage.removeItem('ych_pending'); } catch (e) { } }
    await res.complete('success');   // complete() straight away, or the browser holds input until it times out
    try { const mine = (await U.svc.listPurchases()).find(p => skuOf(p) === STORE.sku); U.owned = !!mine; if (mine && mine.purchaseToken) U.token = mine.purchaseToken; } catch (e) { U.owned = !!(res.details && res.details.purchaseToken); if (U.owned) U.token = res.details.purchaseToken; }
    put('bl_full', U.owned ? '1' : '0'); return U.owned;
  };
  // RESTORE (the second tap): a player who already paid claims the unlock on this headset
  // (refused when Meta's purchase list was read and the add-on isn't in it: 'meta-no')
  U.restore = () => { if (U.listOk && !U.owned) return 'meta-no'; if (!U.store || U.owned) return U.owned; U.claim = 'restore:' + headsetId(); put('ych_claim', U.claim); U.owned = true; put('bl_full', '1'); return true; };
  return U;
}

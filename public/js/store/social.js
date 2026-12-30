// quest-store: friends (the client side of src/social.js). The account is the full-game purchase: unlock.js reads its token from
// Meta's Digital Goods service, /api/me turns it into a signed ticket, and the token itself is never stored or sent again.
// Without a purchase (the demo, or a development unlock) the account is a random id kept on the headset.
const get = k => { try { return localStorage.getItem(k); } catch (e) { return null; } }, put = (k, v) => { try { localStorage.setItem(k, v); } catch (e) { } };
export function makeSocial(unlock) {
  const So = { ticket: '', pass: '', full: false, check: '', acct: '', friends: [], requests: [], err: '', onChange: null, seen: 0 };
  const devId = () => { let d = get('ych_devid'); if (!d) { d = 'dev:' + [...crypto.getRandomValues(new Uint8Array(16))].map(b => b.toString(16).padStart(2, '0')).join(''); put('ych_devid', d); } return d; };
  So.signIn = async () => {
    // everyone has an account now (online play is free): the purchase where there is one, else an id kept on this headset. A headset
    // that started on the demo keeps its id after buying, so its friends stay
    await unlock.ready;
    // Steam: unlock.js already traded the launcher's code for the ticket and pass
    const sm = unlock.steamMe; if (sm) { if (Array.isArray(sm.prog)) unlock.setProg(sm.prog); So.pass = sm.pass || ''; So.full = !!sm.full; So.check = sm.check || ''; So.ticket = sm.ticket; So.acct = sm.acct || ''; So.err = ''; return true; }
    const token = get('ych_devid') || unlock.token || devId();
    if (!token) { So.err = unlock.full() ? 'No purchase found on this account' : 'Friends come with the full game'; return false; }
    try { const r = await fetch('api/me', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ token, uid: unlock.uid, dev: unlock.dev ? unlock.devTok : '', plat: unlock.store ? 'quest' : 'web', owned: !!unlock.owned, claim: unlock.claim ? unlock.claim.split(':')[0] : '', sv: unlock.storeSays ? unlock.storeSays() : '' }) }), j = await r.json(); if (!j.ticket) { So.err = j.error || 'Friends are not available'; return false; } So.pass = j.pass || ''; So.full = !!j.full; if (j.refused && unlock.dropClaim) unlock.dropClaim(); So.check = j.check || ''; So.ticket = j.ticket; So.acct = j.acct || ''; So.err = ''; if (Array.isArray(j.prog)) unlock.setProg(j.prog); return true; }
    catch (e) { So.err = 'Offline'; return false; }
  };
  So.ready = So.signIn();
  So.api = async (path, body) => {
    await So.ready; if (!So.ticket) return { error: So.err || 'Not signed in' };
    try { const r = await fetch('api/social/' + path, { method: 'POST', headers: { 'content-type': 'application/json', authorization: 'Bearer ' + So.ticket }, body: JSON.stringify(body || {}) }); return await r.json(); }
    catch (e) { return { error: 'Offline' }; }
  };
  // q326: how far a new player gets (tutorial steps, missions started and finished, the buy button), each sent once per launch.
  // The server keeps the first time only, and the studio sees totals (public/stats.html)
  const told = new Set();
  So.step = s => { if (told.has(s) || unlock.dev) return; told.add(s); So.api('step', { s }).catch(() => { }); };
  // presence: who I am and which room I'm in; answers with my friends and friend requests
  So.hello = async (call, room) => { const j = await So.api('hello', { call, room }); if (j.friends) { const before = So.requests.length; So.friends = j.friends; So.requests = j.requests || []; So.seen = Date.now(); if (So.onChange) So.onChange(So.requests.length > before); } return j; };
  So.online = () => So.friends.filter(f => f.online).length;
  So.isFriend = id => So.friends.some(f => f.id === id);
  So.wsParam = () => (So.ticket ? '&t=' + encodeURIComponent(So.ticket) : '') + (So.pass ? '&fp=' + encodeURIComponent(So.pass) : '');   // fp: the full-game pass, when the server confirmed the purchase
  So.refresh = () => (So.ready = So.signIn());   // after buying: sign in again for the pass
  return So;
}

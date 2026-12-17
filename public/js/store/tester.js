// quest-store: test mode. Maps (and later features) marked `test: true` are hidden from everyone but testers. You become a
// tester on a headset by typing the TEST_CODE (a Worker secret, digits) in CREDITS > DEBUG ON > TESTER; the Worker answers with a
// signed token kept on the headset (90 days). Rooms check the token too, so nobody else can pick a test map online.
// Note: the map code itself still ships with the site, so test mode hides unfinished maps; it cannot keep them secret.
import { MAPS } from '../core/level.js';
import { DBG } from './debug.js';
const get = k => { try { return localStorage.getItem(k) || ''; } catch (e) { return ''; } }, put = (k, v) => { try { v ? localStorage.setItem(k, v) : localStorage.removeItem(k); } catch (e) { } };
export const TEST = { token: get('ych_tester'), off: get('ych_testoff') === '1', ok: false };
// test maps show only to a tester with debug mode on and test mode on: turning debug off shows what players see
// with the creator unlock on (store/unlock.js) they show without debug mode too
TEST.creator = () => false;
TEST.on = () => TEST.ok && !TEST.off && (DBG.on || TEST.creator());
TEST.isTest = id => !!(MAPS[id] && MAPS[id].test);
TEST.shown = id => !TEST.isTest(id) || TEST.on();
TEST.wsParam = () => TEST.token && TEST.on() ? '&tt=' + encodeURIComponent(TEST.token) : '';
TEST.setOff = off => { TEST.off = !!off; put('ych_testoff', off ? '1' : ''); };
const post = (path, body) => fetch(path, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }).then(r => r.json()).catch(() => ({ error: 'Offline' }));
// is the saved token still good?
// q302: a good pass also brings the creator unlock to a headset that has never had it (TEST.oldPass: unlock.js picks it up)
TEST.ready = TEST.token ? post('api/tester/check', { token: TEST.token }).then(j => { TEST.ok = !!j.ok; if (j.ok === false) { TEST.token = ''; put('ych_tester', ''); } if (j.ok && j.dev) TEST.oldPass(j); return TEST.ok; }) : Promise.resolve(false);
TEST.take = t => { TEST.token = t; TEST.ok = true; TEST.setOff(false); put('ych_tester', t); };
// the pad takes the TEST_CODE or the CREATOR_CODE; the creator code also brings the creator unlock (j.dev)
TEST.gotDev = () => { };
TEST.oldPass = () => { };
TEST.enter = code => post('api/tester', { code }).then(j => { if (j.token) TEST.take(j.token); if (j.dev) TEST.gotDev(j); return j; });
// the room refused the token: ask the Worker about it again; if it is no good, drop it (type the code again) and say why
TEST.recheck = () => TEST.token ? post('api/tester/check', { token: TEST.token }).then(j => { if (j.ok === false) { TEST.token = ''; TEST.ok = false; put('ych_tester', ''); } return j; }) : Promise.resolve({ ok: false, why: 'no token on this headset' });
// q298: a headset with the creator unlock gets its tester pass from its creator token (no code to type again): unlocked by the old
// ?dev= link it had no pass, so the test maps stayed shut with the creator unlock on
TEST.fromDev = tok => post('api/tester', { dev: tok }).then(j => { if (j.token) TEST.take(j.token); return j; });
TEST.leave = () => { TEST.token = ''; TEST.ok = false; put('ych_tester', ''); };

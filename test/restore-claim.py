# q234: the purchase stopgap. Meta's store service fails (clientAppUnavailable) as in the store app; a purchase whose dialog
# closed the game is found at the next launch, and RESTORE claims the unlock by hand. Runs unlock.js on its own in a page.
import json
from playwright.sync_api import sync_playwright
MOCK = """
window.__dgFail = true;
window.getDigitalGoodsService = async () => ({
  getLoggedInUserId: async () => '5',
  listPurchases: async () => { if (!window.__dgFail) return window.__buyer ? [{ itemId: 'full_game', purchaseToken: 'tok-123456789' }] : []; const e = new Error('clientAppUnavailable'); e.name = 'OperationError'; throw e; },
  getDetails: async () => { const e = new Error('clientAppUnavailable'); throw e; } });
window.PaymentRequest = function () { this.show = () => window.__show(); };
"""
JS = """async () => {
  const { STORE } = await import('/js/store/config.js'); STORE.freeUntil = ''; STORE.gate = 'iap';
  const { makeUnlock } = await import('/js/store/unlock.js'), out = {};
  localStorage.clear();
  let U = makeUnlock(); await U.ready; out.fresh = { owned: U.owned, full: U.full(), store: U.store };
  // the purchase dialog takes over and the game closes: show() never answers
  window.__show = () => new Promise(() => {}); U.buy(); await new Promise(r => setTimeout(r, 50)); out.pendingSet = !!localStorage.getItem('ych_pending');
  U = makeUnlock(); await U.ready; out.relaunch = { owned: U.owned, restored: U.restored, claim: (U.claim || '').split(':')[0], pendingLeft: !!localStorage.getItem('ych_pending') };
  U = makeUnlock(); await U.ready; out.third = { owned: U.owned, restored: U.restored || '' };
  // a cancelled purchase (the game heard the answer): nothing pending
  localStorage.clear(); window.__show = () => Promise.reject(Object.assign(new Error('RESULT_CANCELED'), { name: 'AbortError' }));
  U = makeUnlock(); await U.ready; try { await U.buy(); } catch (e) { out.cancelErr = e.message; } out.cancelPending = !!localStorage.getItem('ych_pending');
  U = makeUnlock(); await U.ready; out.afterCancel = U.owned;
  // an old pending purchase (over 14 days) is not believed
  localStorage.clear(); localStorage.setItem('ych_pending', String(Date.now() - 15 * 864e5)); U = makeUnlock(); await U.ready; out.old = U.owned;
  // RESTORE
  localStorage.clear(); U = makeUnlock(); await U.ready; out.restore = U.restore(); out.restoreClaim = (U.claim || '').split(':')[0];
  U = makeUnlock(); await U.ready; out.restoreKept = U.owned; out.sameId = U.claim.slice(8) === localStorage.getItem('ych_devid');
  // q235: once Meta's purchase list can be read, its answer wins: the claim and a pending purchase are dropped, RESTORE refuses
  window.__dgFail = false; localStorage.setItem('ych_pending', String(Date.now()));
  U = makeUnlock(); await U.ready; out.metaOk = { owned: U.owned, claim: U.claim, claimKept: !!localStorage.getItem('ych_claim'), pendingKept: !!localStorage.getItem('ych_pending'), restore: U.restore() };
  window.__buyer = true; localStorage.setItem('ych_claim', 'restore:x'); U = makeUnlock(); await U.ready; out.metaBuyer = { owned: U.owned, claimKept: !!localStorage.getItem('ych_claim') };
  return out; }"""
with sync_playwright() as p:
    b = p.chromium.launch(); pg = b.new_page(); errs = []
    pg.on('pageerror', lambda e: errs.append(str(e))); pg.add_init_script(MOCK)
    pg.goto('http://localhost:8765/version.txt'); r = pg.evaluate(JS); print(json.dumps(r, indent=1)); print(errs or 'no errors'); b.close()

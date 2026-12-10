// q234: RESTORE on the full-game panel, while locked, takes two taps; the second unlocks this headset.
(async () => {
  const B = window.__bl, out = {}, wait = ms => new Promise(r => setTimeout(r, ms));
  const { STORE } = await import('/js/store/config.js'); STORE.freeUntil = '';
  const U = B.unlock || B.storeUI.unlock; if (U) { U.owned = false; U.store = true; U.claim = ''; }
  B.toggleMenu(true); await wait(100); B.storeUI.act('st:buyopen'); await wait(50);
  const has = a => B.panel.btns.some(b => b.act === a);
  out.restoreShown = has('st:restore'); B.storeUI.act('st:restore'); out.armedMsg = B.panel.key.includes('Tap Restore again'); out.stillLocked = !U || !U.owned;
  await wait(4300); out.msgGone = !B.panel.key.includes('Tap Restore again');
  B.storeUI.act('st:restore'); B.storeUI.act('st:restore'); await wait(50); out.unlocked = U ? U.owned : '?'; out.thanks = B.panel.key.includes('FULL GAME UNLOCKED'); out.claim = (localStorage.getItem('ych_claim') || '').split(':')[0];
  // q235: Meta's list read fine and the add-on isn't in it: RESTORE refuses
  U.owned = false; U.listOk = true; U.claim = ''; B.storeUI.act('st:nobuy'); B.storeUI.bought = false; B.toggleMenu(true); await wait(50); B.storeUI.act('st:buyopen'); await wait(50); B.storeUI.act('st:restore'); B.storeUI.act('st:restore'); await wait(50);
  out.refused = !U.owned && B.panel.key.includes("Meta says this account hasn't bought it yet"); U.listOk = false;
  localStorage.removeItem('ych_claim'); localStorage.removeItem('bl_full'); return out;
})()

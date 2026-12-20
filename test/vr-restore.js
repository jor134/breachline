// q307: the q234 RESTORE button is gone: the locked full-game panel offers only BUY and NOT NOW, tells a locked-out buyer to
// contact Meta, and acting on an old 'st:restore' unlocks nothing.
(async () => {
  const B = window.__bl, out = {}, wait = ms => new Promise(r => setTimeout(r, ms));
  const { STORE } = await import('/js/store/config.js'); STORE.freeUntil = '';
  const U = B.unlock || B.storeUI.unlock; if (U) { U.owned = false; U.store = true; U.claim = ''; }
  B.toggleMenu(true); await wait(100); B.storeUI.act('st:buyopen'); await wait(50);
  out.buttons = B.panel.btns.map(b => b.act);
  out.restoreGone = !out.buttons.includes('st:restore');
  out.metaLine = B.panel.key.includes('Contact Meta Horizon Store support');
  B.storeUI.act('st:restore'); B.storeUI.act('st:restore'); await wait(50);
  out.stillLocked = !U || !U.owned; out.noClaim = !localStorage.getItem('ych_claim');
  return out;
})()

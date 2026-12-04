// The mission selector: the world shows regions with missions; picking a region zooms in to its missions. CHANGE MISSION goes
// back to that region, LAUNCH MISSION from the menu starts on the world again.
(async () => { const B = window.__bl, P = B.panel, wait = ms => new Promise(r => setTimeout(r, ms)), out = {}, shots = {}; await wait(3000);
  const acts = () => P.btns.map(b => b.act), snap = n => { shots[n] = P.c.toDataURL('image/png'); };
  B.S.panel = null; B.S.bstep = 'menu'; B.showLobbyPanel(); await wait(200);
  B.panelAct('bmaps'); await wait(600); B.showLobbyPanel(); await wait(200);
  out.world = acts().filter(a => /^region:|^pick:/.test(a)); snap('world');
  B.panelAct('region:eu'); await wait(600); out.eu = acts().filter(a => /^pick:/.test(a)); snap('eu');
  B.panelAct('region:na'); await wait(600); snap('na');
  B.panelAct('region:eu'); await wait(300);
  B.panelAct('pick:terminal'); await wait(300); out.next = B.S.nextMap;
  B.panelAct('bmaps'); await wait(300); out.backToRegion = B.S.bcont;
  B.panelAct('bworld'); await wait(300); out.worldAgain = !B.S.bcont && acts().some(a => a === 'region:eu');
  B.panelAct('region:as'); await wait(300); B.panelAct('bmenu'); await wait(200); B.panelAct('bmaps'); await wait(300); out.menuStartsOnWorld = !B.S.bcont;
  out.ok = out.world.length >= 4 && out.world.every(a => a.startsWith('region:')) && out.eu.length >= 3 && out.next === 'terminal' && out.backToRegion === 'eu' && out.worldAgain && out.menuStartsOnWorld;
  return { out, shots }; })()

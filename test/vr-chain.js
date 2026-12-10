// q231: the mission chain. A fresh headset (free weekend: full game) may lead the mansion but not the container terminal; the
// terminal shows the MISSION LOCKED panel; a C on the mansion opens nothing, a B opens the terminal (and only it).
(async () => { const B = window.__bl, wait = ms => new Promise(r => setTimeout(r, ms)), out = {}, shots = {}; await wait(3000);
  const U = B.storeUI.unlock; U.prog.clear(); try { localStorage.removeItem('bl_prog'); } catch (e) {}
  out.free = U.full(); out.mansion = U.mapOk('mansion'); out.terminal = U.mapOk('terminal'); out.needs = U.needs('terminal'); out.tag = B.storeUI.lockTag('terminal');
  out.blocked = B.storeUI.gate('terminal'); await wait(300); shots.locked = B.panel.c.toDataURL('image/png');
  out.c = B.chainReport({ result: 'MISSION COMPLETE', total: 72, grade: 'C', map: 'mansion', time: 400 }); out.afterC = U.mapOk('terminal');
  out.b = B.chainReport({ result: 'MISSION COMPLETE', total: 84, grade: 'B', map: 'mansion', time: 401 }); out.afterB = U.mapOk('terminal'); out.grandprix = U.mapOk('grandprix');
  out.saved = localStorage.getItem('bl_prog');
  out.ok = out.mansion && !out.terminal && out.blocked === true && !out.afterC && out.afterB && !out.grandprix && out.b === 'terminal';
  U.prog.clear(); localStorage.removeItem('bl_prog');
  return { out, shots }; })()

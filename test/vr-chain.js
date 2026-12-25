// q317: no mission chain. A fresh headset with the full game may lead every released mission at once, with no lock tag and no
// MISSION LOCKED panel, and finishing one says nothing about unlocking; a demo headset still gets only the demo maps.
(async () => {
  const B = window.__bl, wait = ms => new Promise(r => setTimeout(r, ms)), out = {}; await wait(3000);
  const U = B.storeUI.unlock, ids = ['villa', 'terminal', 'grandprix', 'airport', 'casino', 'club', 'stadium', 'winery', 'bank', 'cruise', 'mansion'], was = [U.gate, U.owned, U.dev];
  U.prog.clear(); U.skips.clear(); U.gate = true; U.dev = false;
  U.owned = true; out.full = ids.filter(i => U.mapOk(i)); out.tags = ids.map(i => B.storeUI.lockTag(i)).join(''); out.blocked = B.storeUI.gate('bank');
  out.report = B.chainReport({ result: 'MISSION COMPLETE', total: 84, grade: 'B', map: 'villa', time: 401 });
  U.owned = false; out.free = U.free(); out.demo = ids.filter(i => U.mapOk(i));
  [U.gate, U.owned, U.dev] = was; U.prog.clear(); localStorage.removeItem('bl_prog');
  out.ok = out.full.length === ids.length && out.tags === '' && out.blocked === false && !out.report && (out.free || out.demo.join() === 'villa');
  return out;
})()

// The news bulletin on the welcome menu: shown under the squad lines, and the buttons still fit below it.
(async () => { const B = window.__bl, P = B.panel, wait = ms => new Promise(r => setTimeout(r, ms)), out = {}, shots = {}; await wait(3000);
  B.S.panel = null; B.S.bstep = 'menu'; B.S.net = 'online'; B.showLobbyPanel(); await wait(300);
  shots.home = P.c.toDataURL('image/png'); out.btns = P.btns.map(b => b.text); out.ok = out.btns.includes('LAUNCH MISSION');
  return { out, shots }; })()

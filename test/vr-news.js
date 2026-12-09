// The news window (q212): its own board to the right of the welcome menu; the menu keeps its normal lines and buttons; the window
// shows only with the menu's first page.
(async () => { const B = window.__bl, P = B.panel, wait = ms => new Promise(r => setTimeout(r, ms)), out = {}, shots = {}; await wait(3000);
  B.S.panel = null; B.S.bstep = 'menu'; B.S.net = 'online'; B.showLobbyPanel(); await wait(300);
  shots.home = P.c.toDataURL('image/png'); shots.news = P.newsC.toDataURL('image/png'); out.btns = P.btns.map(b => b.text);
  out.newsShown = P.news.visible; B.S.bstep = 'maps'; B.showLobbyPanel(); await wait(200); out.newsHiddenOnMaps = !P.news.visible;
  out.ok = out.btns.includes('LAUNCH MISSION') && out.newsShown && out.newsHiddenOnMaps;
  return { out, shots }; })()

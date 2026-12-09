// The briefing window (q217): on the mission options page, to the right of the board, your role's gear, every officer's kit and the
// mission's settings with pictures (img/kit/, made by tools/kitshots); gone again on the welcome menu (the news is there).
(async () => { const B = window.__bl, P = B.panel, wait = ms => new Promise(r => setTimeout(r, ms)), out = {}, shots = {}; await wait(3000);
  B.S.net = 'online'; B.S.bstep = 'opts'; B.S.panel = null; B.S.role = 'tech'; B.showLobbyPanel(); await wait(2500); P.newsKey = ''; B.showLobbyPanel(); await wait(300);
  shots.brief = P.newsC.toDataURL('image/png'); out.shown = P.news.visible && P.news.scale.x > 1.2;
  B.S.bstep = 'menu'; B.showLobbyPanel(); await wait(200); out.newsBack = P.news.visible && P.news.scale.x === 1;
  out.ok = out.shown && out.newsBack; return { out, shots }; })()

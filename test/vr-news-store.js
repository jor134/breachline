// q230: the news window's REVIEW ON THE META STORE button: drawn, hit by a ray at its centre, opens the store page (window.open stubbed)
(async () => { const B = window.__bl, P = B.panel, T = B.THREE, wait = ms => new Promise(r => setTimeout(r, ms)), out = {}, shots = {}; await wait(3000);
  B.S.panel = null; B.S.bstep = 'menu'; B.S.net = 'online'; B.showLobbyPanel(); await wait(300);
  shots.news = P.newsC.toDataURL('image/png'); const b = (P.newsBtns || []).find(q => q.act === 'link:store') || (P.newsBtns || [])[1]; out.btn = b && b.text;
  if (b) { const N = P.news, lp = new T.Vector3(((b.x + b.w / 2) / 768 - 0.5) * 0.96 * N.scale.x + N.position.x, (0.5 - (b.y + b.h / 2) / 960) * 1.2 * N.scale.y + N.position.y, 0);
    P.mesh.updateMatrixWorld(true); const wp = P.mesh.localToWorld(lp.clone()), n = new T.Vector3(0, 0, 1).applyQuaternion(P.mesh.quaternion), o = wp.clone().addScaledVector(n, 1), d = n.clone().negate();
    out.hit = P.probe(o, d, false);
    const opened = []; const w0 = window.open; window.open = (u, t) => { opened.push(u); return {}; }; out.handled = B.tryPanel ? B.tryPanel(o, d) : 'no tryPanel'; window.open = w0; out.opened = opened; }
  out.all = (P.newsBtns || []).map(q => q.text + '|' + q.act); out.ok = out.hit === 'link:store';
  return { out, shots }; })()

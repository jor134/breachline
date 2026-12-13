// q240: the DIFFICULTY button on the mission board cycles Beginner / Casual / Expert and the room follows it
(async () => {
  const B = window.__bl, wait = ms => new Promise(r => setTimeout(r, ms)), out = {};
  for (let i = 0; i < 40 && !B.S.room; i++) await wait(250);
  B.showLobbyPanel(); await wait(200); out.board = B.panel.btns.map(b => b.act).filter(a => a === 'df').length;
  B.panelAct('bmaps'); await wait(100); B.panelAct('pick:mansion'); await wait(300);
  out.opts = B.panel.key.match(/DIFFICULTY: \w+/g); out.txt0 = /CASUAL: normal health/.test(B.panel.key);
  B.panelAct('df'); await wait(600); out.after = B.panel.key.match(/DIFFICULTY: \w+/g); out.sim = B.net.host ? B.net.host.sim.diffPick : '?'; out.txt1 = /EXPERT: 0.75x/.test(B.panel.key);
  return out;
})()

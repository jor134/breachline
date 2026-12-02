// quest-store: START MISSION (quick play, quick match, friends; no room codes), the in-mission MENU's FRIENDS, PLAYERS detail, the suppressor and the pistol's
// spare magazine. Runs without the Worker: friends show as unavailable.
(async () => {
  const B = window.__bl, U = B.storeUI, out = {}, wait = ms => new Promise(r => setTimeout(r, ms)), P = B.panel;
  U.showStart(); U.act('st:mode'); out.modeBtns = P.btns.map(b => b.act).join(','); out.noSolo = !P.btns.some(b => b.act === 'st:solo'); out.openDefault = U.hostOpen;
  out.noCodes = !P.btns.some(b => /CODE|SQUAD/.test(b.text));
  U.act('st:qp'); await wait(600); out.qp = P.key.slice(0, 160); out.qpBtns = P.btns.map(b => b.act).join(','); U.act('st:qpstop'); out.qpBack = B.S.panel;
  U.act('st:fl:0'); await wait(300); out.friends = P.key.slice(0, 120); out.friendsBack = P.btns.at(-1).act;
  U.act('st:ohome'); out.ohome = B.S.panel; U.act('st:hostopen'); out.hostOpen = U.hostOpen; U.act('st:hostopen');
  U.act('st:qm'); await wait(400); out.qm = P.key.slice(0, 140); U.act('st:mmstop');
  out.wsExtra = U.wsExtra('ABCDEF', false); U.qpJoin = 1; U.qpCode = 'ABCDEF'; out.wsQp = U.wsExtra('ABCDEF', false); out.wsQpBack = U.wsExtra('ABCDEF', true); U.qpJoin = 0; U.qpCode = '';
  U.act('st:back');
  B.toggleMenu(true); out.menuSupp = P.btns.some(b => b.act === 'supp'); out.menuFriends = P.btns.some(b => b.act === 'st:mfl');
  U.act('st:mfl'); await wait(200); out.menuFriendsPanel = P.key.slice(0, 60); out.menuFriendsClose = P.btns.at(-1).act; out.menuStill = B.S.menu; B.toggleMenu(true); out.menuTitle = P.key.slice(0, 20);
  const { SUPP } = await import('/js/actors.js'); const before = SUPP.on; B.panelAct ? 0 : 0;
  out.suppBefore = before;
  B.toggleMenu(false);
  // mutes: a stranger from quick match starts muted, a friend does not
  B.S.officers.set(7, { name: 'HAWK-11', bot: false }); B.S.officers.set(8, { name: 'WOLF-40', bot: false });
  U.onMsg({ t: 'owner', id: B.S.me.id, open: true, mm: [7, 8] }); U.onMsg({ t: 'rel', m: { 8: 'friend' } });
  out.strangerMuted = B.voice.isPeerMuted(7); out.friendMuted = B.voice.isPeerMuted(8);
  U.act('st:pl:7'); out.player = P.btns.map(b => b.text).join(' | ');
  U.act('st:mute:7'); out.unmutedSticks = !B.voice.isPeerMuted(7); U.onMsg({ t: 'owner', id: B.S.me.id, open: true, mm: [7, 8] }); out.unmutedStillAfterOwner = !B.voice.isPeerMuted(7);
  U.act('st:players'); out.players = P.btns.map(b => b.text).join(' | ');
  await wait(1500);
  const { loadSidearm } = await import('/js/m4.js'); const r = await loadSidearm(); out.supp = r.supp.children.length; out.suppTip = r.pts.suppTip && r.pts.suppTip.z.toFixed(3); out.muzzle = r.pts.muzzle.z.toFixed(3); out.magLoose = !!r.magLoose;
  return out;
})()

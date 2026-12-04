// OPEN ROOMS: the list (friend first, the mission by name, rooms in a mission marked WATCH), a room's page with the sides it
// takes, and a join that reaches go() with the right flags. The server is stubbed here; test/social.test.mjs checks the real one.
(async () => { const B = window.__bl, U = B.storeUI, P = B.panel, wait = ms => new Promise(r => setTimeout(r, ms)), out = {}, shots = {}; await wait(3000);
  const btns = () => P.btns.map(b => b.text), snap = n => { shots[n] = P.c.toDataURL('image/png'); };
  const so = U.social; so.ticket = 'test'; B.S.net = 'online';
  const rooms = [
    { h: 'a'.repeat(16), host: 'VIPER-27', friend: 'VIPER-27', map: 'mansion', swat: 1, tango: 0, n: 1, lobby: true, open: false, swatOk: true, tangoOk: false, watchOk: true },
    { h: 'b'.repeat(16), host: 'HAWK-11', friend: '', map: 'terminal', swat: 2, tango: 1, n: 3, lobby: true, open: true, swatOk: true, tangoOk: true, watchOk: true },
    { h: 'c'.repeat(16), host: 'HAWK-12', friend: '', map: 'airport', swat: 4, tango: 0, n: 4, lobby: false, open: true, swatOk: false, tangoOk: false, watchOk: true }];
  const calls = []; so.api = async (p, b) => { calls.push([p, b]); if (p === 'rooms') return { rooms }; if (p === 'rjoin') return { room: 'WXYZ23', as: b.side === 'watch' ? 'spec' : b.side === 'tango' ? 'mm' : '' }; return {}; };
  B.S.panel = null; B.S.bstep = 'menu'; B.showLobbyPanel(); await wait(200); out.homeBtns = btns(); out.modeHas = btns().includes('OPEN ROOMS'); snap('home');
  U.act('st:rooms:home'); await wait(300); out.list = btns(); snap('list');
  U.act('st:rsel:1'); await wait(100); out.room = btns(); snap('room');
  U.act('st:rooms:list'); U.act('st:rsel:2'); out.busy = btns();
  let went = null; const realGo = U.act; U.act('st:rooms:list'); U.act('st:rsel:1');
  U.act('st:rjoin:tango'); await wait(300);
  out.joinCall = calls.find(c => c[0] === 'rjoin'); out.flags = { code: U.code, mm: U.mmJoin, mmCode: U.mmCode, br: U.brJoin };
  out.ok = out.modeHas && out.list[0].includes('VIPER-27') && out.list[2].includes('(WATCH)') && out.room.some(t => t.startsWith('JOIN SWAT')) && out.room.includes('JOIN AS TERRORIST') && out.room.includes('WATCH')
    && !out.busy.some(t => t.startsWith('JOIN SWAT')) && out.busy.includes('WATCH') && out.joinCall[1].side === 'tango' && out.flags.mm === 1 && out.flags.code === 'WXYZ23';
  return { out, shots }; })()

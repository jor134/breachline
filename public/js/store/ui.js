// Store-build additions to the VR menu: PLAYERS (mute anyone's voice; the room owner can also remove a player) and
// CREDITS (the attributions the licences ask for). Kept out of game.js so merges from main stay small: game.js only
// adds the two menu buttons, passes unknown panel actions to act(), and forwards the 'owner' / 'booted' room messages.
import { CREDITS } from './credits.js';
import { DBG, toggleDebug } from './debug.js';
import { WORDS, isCallsign, randomCallsign } from './callsigns.js';
import { makeUnlock } from './unlock.js';
import { STORE } from './config.js';
import { MAPS } from '../core/level.js';
import { makeSocial } from './social.js';
import { CODE_CHARS, isRoomCode, randomRoomCode } from './roomcode.js';
import { TEST } from './tester.js';

const PER_PAGE = 4, clip = (s, n = 60) => s.length > n ? s.slice(0, n - 1) + '…' : s;

export function makeStoreUI({ panel, S, voice, net, sfx, back, status, placeBoard, play, notify = status }) {
  try { S.music = localStorage.getItem('bl_music') !== '0'; } catch (e) { }
  const U = { owner: 0, page: 0, code: '', prev: null };
  const store = !!(window.__boot && window.__boot.store), unlock = makeUnlock(); U.unlock = unlock;
  // quest-store: friends and strangers. rel: what each player in the room is to me (friend / sent / got / blocked), from the room.
  // mmIds: players who came in through QUICK MATCH. Strangers start muted (both ways) unless they are friends; blocked players always.
  const social = makeSocial(unlock); U.social = social;
  Object.assign(U, { rel: {}, specs: [], watchCode: '', mmIds: [], open: false, unmuted: new Set(), auto: new Set(), mmJoin: 0, mmCode: '', created: '', pview: '', fpage: 0, fsel: null, fmsg: '', mmMsg: '' });
  // (2 Dec) every room starts friends only; MISSION SETTINGS > OTHER PLAYERS: WELCOME opens it to quick play and quick match
  U.hostOpen = false;
  let call = (() => { try { const c = localStorage.getItem('bl_name'); return isCallsign(c) ? c : randomCallsign(); } catch (e) { return randomCallsign(); } })();
  const saveCall = () => { try { localStorage.setItem('bl_name', call); } catch (e) { } };
  saveCall();
  const humans = () => [...S.officers.entries()].filter(([id, o]) => !o.bot && id !== S.me.id);

  // (FRIENDS here too: join a friend's room straight from a mission, without going back to the start menu)
  // (2 Dec) the players in the room moved into FRIENDS & PLAYERS
  U.menuButtons = () => store ? [['FRIENDS & PLAYERS' + (social.requests.length ? '  (' + social.requests.length + ' NEW)' : ''), 'st:mfl']] : S.net === 'online' ? [['PLAYERS', 'st:players']] : [];

  const nameOf = id => (S.officers.get(id) || {}).name || 'PLAYER';
  const isStranger = id => (U.mmIds.includes(id) || U.mmIds.includes(S.me.id)) && U.rel[id] !== 'friend';
  // strangers start muted, blocked players stay muted; what you change yourself in PLAYERS sticks
  function applyMutes() {
    for (const [id] of humans()) {
      const want = U.rel[id] === 'blocked' || (isStranger(id) && !U.unmuted.has(id));
      if (want && !voice.isPeerMuted(id)) { voice.mutePeer(id, true); U.auto.add(id); }
      else if (!want && U.auto.has(id)) { voice.mutePeer(id, false); U.auto.delete(id); }
    }
  }
  U.applyMutes = applyMutes;
  const tagOf = id => [id === U.owner ? 'room owner' : '', U.rel[id] === 'friend' ? 'friend' : '', U.mmIds.includes(id) ? 'quick match' : '', U.rel[id] === 'blocked' ? 'blocked' : '', voice.isPeerMuted(id) ? 'muted' : ''].filter(Boolean).join(', ');
  function showPlayers() {
    // (on the board, from FRIENDS & PLAYERS, it stays up there; from the radio menu it is drawn in front of you)
    if (!S.menu) { S.panel = 'roomplayers'; placeBoard(); panel.mesh.visible = true; }
    U.pview = 'players'; const list = humans(), mine = U.owner === S.me.id, lines = [], btns = [];
    if (!list.length) lines.push('Nobody else is in this room yet.');
    for (const [id, o] of list) { lines.push(clip(o.name + (tagOf(id) ? '  (' + tagOf(id) + ')' : ''))); btns.push([o.name, 'st:pl:' + id]); }
    if (U.specs.length) lines.push(U.specs.length + ' spectator' + (U.specs.length > 1 ? 's' : '') + ' watching (they cannot be heard).');
    lines.push('', 'Pick a player to mute, block or add as a friend.');
    lines.push(mine ? 'You own this room: you can remove players, and open it' : 'The room owner can remove players.', mine ? '   to strangers who play the terrorists (QUICK MATCH).' : 'To report a player, press the Meta button > Report.');
    if (mine) btns.push(['STRANGERS: ' + (U.open ? 'OPEN' : 'CLOSED'), 'st:open']);
    btns.push(S.menu ? ['CLOSE', 'close'] : ['BACK', 'st:online']);
    panel.draw('PLAYERS', (U.open ? 'Open to other players' : 'Friends only'), lines, btns);
  }
  function showPlayer(id) {
    const o = S.officers.get(id); if (!o || o.bot) return showPlayers(); U.pview = 'pl:' + id; if (!S.menu) { S.panel = 'roomplayers'; placeBoard(); panel.mesh.visible = true; }
    const mine = U.owner === S.me.id, r = U.rel[id] || '', muted = voice.isPeerMuted(id), btns = [];
    const lines = [o.name + (tagOf(id) ? '  (' + tagOf(id) + ')' : ''), '',
      { friend: 'You are friends: you can join each other from FRIENDS & PLAYERS.', sent: 'Friend request sent. They can accept it here or in FRIENDS & PLAYERS.', got: o.name + ' wants to be friends.', blocked: 'Blocked: muted, and never matched with you again.' }[r] || 'Friends join each other\'s rooms without a code.',
      'Muting only changes what you hear.', 'To report a player, press the Meta button > Report.'];
    btns.push([(muted ? 'UNMUTE ' : 'MUTE ') + o.name, 'st:mute:' + id]);
    if (r === '' || r === 'got') btns.push([r === 'got' ? 'ACCEPT FRIEND REQUEST' : 'ADD FRIEND', 'st:addf:' + id]);
    if (r !== 'blocked') btns.push(['BLOCK ' + o.name, 'st:blk:' + id]);
    if (mine) btns.push(['REMOVE FROM ROOM', 'st:boot:' + id]);
    btns.push(['BACK', 'st:players']);
    panel.draw('PLAYER', '', lines, btns);
  }
  // the MENU itself is showing again: no sub-page (PLAYERS, FRIENDS) to redraw over it when the room's news comes in
  U.menuOpened = () => { U.pview = ''; U.inMenu = false; };
  const redrawPlayers = () => { if (!S.menu || !U.pview) return; if (U.pview === 'friends') showFriends(); else if (U.pview === 'friend1') showFriend1(); else if (U.pview === 'players') showPlayers(); else showPlayer(+U.pview.slice(3)); };

  function showCredits(p) {
    const pages = Math.ceil(CREDITS.length / PER_PAGE); U.page = (p + pages) % pages;
    const lines = [];
    for (const c of CREDITS.slice(U.page * PER_PAGE, U.page * PER_PAGE + PER_PAGE)) {
      lines.push(clip(c.use + ': "' + c.title + '"'));
      lines.push(clip('   by ' + c.by + ', ' + c.lic + (c.chg ? ', ' + c.chg : '')));
    }
    lines.push('', 'Full list with links: breachline credits page.');
    U.prev = S.panel === 'start' || (S.panel === 'settings' && !S.menu) || ((S.panel === 'credits' || S.panel === 'tpad' || S.panel === 'privacy') && U.prev) ? 'start' : null;
    if (U.prev) { S.panel = 'credits'; placeBoard(); }   // (the test-mode pad, tpad, opens from these credits and comes back here)
    panel.draw('CREDITS', 'Page ' + (U.page + 1) + ' of ' + pages + (DBG.on ? '   ·   build ' + DBG.build + (social.acct ? '   ·   account ' + social.acct : '') : ''), lines, [['NEXT PAGE', 'st:credits:' + (U.page + 1)], ['PRIVACY & MY DATA', 'st:privacy'], ['DEBUG: ' + (DBG.on ? 'ON' : 'OFF'), 'st:debug'], ...(DBG.on ? [['TEST MODE: ' + (!TEST.ok ? 'ENTER CODE' : TEST.off ? 'OFF' : 'ON'), 'st:tester']] : []), ...(DBG.on && unlock.devHave ? [['CREATOR UNLOCK: ' + (unlock.dev ? 'ON' : 'OFF'), 'st:creator']] : []), U.prev ? ['BACK', 'st:back'] : ['CLOSE', 'close']]);
  }

  // which edition this headset is running, on the start menu, so a developer unlock is never mistaken for the demo
  U.edition = () => unlock.dev ? 'FULL GAME (developer unlock)' : unlock.owned ? 'FULL GAME' : unlock.free && unlock.free() ? 'FULL GAME (free until Fri 1 PM EST)' : unlock.gate ? 'DEMO' : 'FULL GAME';
  // ---- the in-VR start menu (store build): callsign, voice, solo / online / tutorial ----
  // (2 Dec) no start board: the game goes straight into a room of your own (friends only) in the training facility, and plays
  // offline only when there is no connection. U.home: back to that room's menu.
  U.autoStart = () => { U.hostOpen = false; U.qpOpen = false; playMine(); };
  U.home = () => { if (U.started()) { S.panel = null; U.inMenu = false; back2(); } else U.autoStart(); };
  U.callsign = () => call; U.requests = () => social.requests.length; U.isOpen = () => S.net === 'online' ? !!U.open : U.hostOpen;
  const afterSet = () => back.settings ? back.settings() : U.home();
  U.showStart = () => U.autoStart();
  U.showStartOld = () => {
    S.panel = 'start'; placeBoard(); panel.mesh.visible = true;
    panel.draw("YOU CAN'T HIDE", 'Callsign ' + call + '   ·   ' + U.edition(), [
      'Clear buildings, save hostages, disarm bombs.',
      'START MISSION: everyone plays online. Lead SWAT with AI',
      '   officers and friends, or join a SWAT team as a terrorist.',
      'Voice chat with your squad: ' + (voice.on ? 'ON' : 'OFF') + (voice.on && voice.err ? '  (' + voice.err.split(':')[0] + ')' : ''),
      'Point at a button and pull the trigger.',
    ], [['CALLSIGN: ' + call.split('-')[0], 'st:word'], ['NUMBER: ' + call.split('-')[1], 'st:num'], [voice.on && !voice.mic ? 'VOICE CHAT: ALLOW MIC' : 'VOICE CHAT: ' + (voice.on ? 'ON' : 'OFF'), 'st:voice'], ['MUSIC: ' + (S.music === false ? 'OFF' : 'ON'), 'st:music'], ...(S.mode === 'vr' ? [['BODY FIT', 'fit:open']] : []), ['TUTORIAL', 'st:tut'], ['CREDITS', 'st:credits:0'], ['START MISSION' + (social.requests.length ? '  (' + social.requests.length + ' FRIEND REQUEST' + (social.requests.length > 1 ? 'S' : '') + ')' : ''), 'st:mode']]);
  };
  // ---- privacy: what is kept where, and deleting it (Meta asks for an in-app way) ----
  function showPrivacy() {
    S.panel = 'privacy'; placeBoard(); panel.mesh.visible = true;
    panel.draw('PRIVACY & MY DATA', 'Full policy: youcanthidegame.com/privacy', [
      'On our server: your friends account (a scrambled code, your callsign,', '   last online, room, friends, requests, blocks). Nothing else is kept:', '   rooms, positions and voice are never stored.',
      'On this headset: your settings, map drafts and unlock flag.', 'Delete both below. Anything else (logs, shared maps, reports):', '   youcanthidegame.com/delete-data or jor134@gmail.com.', U.pmsg || ''],
      [[U.wipe ? 'YES, DELETE ALL MY DATA' : 'DELETE ALL MY DATA', 'st:wipe'], ['BACK', 'st:credits:0']]);
  }
  // ---- the full game: what the demo leaves out, and Meta's purchase dialog ----
  function showBuy(why, from) {
    U.buyWhy = why; U.buyFrom = from; S.panel = 'buy'; placeBoard(); panel.mesh.visible = true;
    // a mission the player owns but has not opened yet: clear the one before it with a B or better (q231)
    if (why.startsWith('prog:')) { const id = why.slice(5), prev = unlock.needs(id), chain = STORE.order.filter(m => MAPS[m] && !MAPS[m].test);
      const sk = unlock.canSkip(prev), tries = unlock.fails[prev] || 0;
      return panel.draw('MISSION LOCKED', mapName(id), ['Finish ' + mapName(prev) + ' as SWAT (any grade) to open this mission.', sk ? 'Stuck? You can skip it and open this one now.' : 'Stuck? After ' + STORE.skipAfter + ' tries you can skip it (' + Math.min(tries, STORE.skipAfter) + ' so far).', '', 'The missions open one after another:', ...chain.map((m, i) => '   ' + (i + 1) + '. ' + mapName(m) + (unlock.mapOk(m) ? '' : '   (locked)')), '', 'Join a friend\'s room to play any mission with them.'], [...(sk ? [['SKIP ' + mapName(prev).toUpperCase(), 'st:skip:' + prev]] : []), ['OK', 'st:nobuy']]); }
    if (U.bought) return panel.draw('FULL GAME UNLOCKED', 'Thank you!', ['Every mission, online co-op and PvP, and the map editor', 'are yours on this account, on every headset.'], [['CONTINUE', 'st:nobuy']]);
    const what = { editor: 'The map editor is part of the full game.', map: 'This mission is part of the full game.', swat: 'Leading this mission as SWAT is part of the full game.', swatmid: 'Your friend is on a full-game mission: join again when' }[why] || '';
    const what2 = { swat: 'You are on the terrorist side for it.', swatmid: 'they are back in the lobby, and play it as a terrorist.' }[why];
    const lines = [what, ...(what2 ? [what2] : []), '', 'The demo: the villa online, with friends and AI officers,', '   and any mission as a terrorist in someone else\'s room.', 'The full game adds:', '   the container terminal, Grand Prix, airport, casino tower,', '   stadium, club and winery to lead as SWAT, and the map editor.'];
    if (U.buyErr) lines.push('', /CANCEL/i.test(U.buyErr) ? 'The purchase was cancelled or is not available yet.' : 'The purchase did not go through: ' + clip(U.buyErr, 44));   // Meta answers RESULT_CANCELED both when you back out and when the item can't be sold yet
    if (unlock.platform === 'steam') { lines.push('', 'Buy You Can\'t Hide on Steam, then start it from your Steam library.'); return panel.draw('FULL GAME', 'Steam', lines, [['OK', 'st:nobuy']]); }
    if (!unlock.store) { lines.push('', 'Get You Can\'t Hide on the Meta Horizon Store to unlock it.'); return panel.draw('FULL GAME', 'Meta Horizon Store', lines, [['OK', 'st:nobuy']]); }
    // q234 stopgap: RESTORE for a player whose purchase the game never heard about (Meta's store closed the game mid-purchase)
    if (Date.now() - (U.rsArm || 0) < 4000) lines.push('', 'Already bought it? Tap Restore again to unlock it on this headset.');
    else if (U.rsNo) lines.push('', 'Meta says this account hasn\'t bought it yet.');
    panel.draw('FULL GAME', unlock.price ? 'One purchase, ' + unlock.price : 'One purchase', lines, [['BUY THE FULL GAME' + (unlock.price ? '  ' + unlock.price : ''), 'st:buy'], ...(unlock.full() ? [] : [['RESTORE', 'st:restore']]), ['NOT NOW', 'st:nobuy']]);
  }
  const back2 = () => { try { back.lobby(); } catch (e) { } };
  // called by game.js before it starts a mission or opens the editor: true = blocked (the purchase panel is showing instead)
  U.gate = what => { if (what === 'editor' ? unlock.full() : unlock.mapOk(what)) return false; showBuy(what === 'editor' ? 'editor' : unlock.ownsMap(what) ? 'prog:' + what : 'map', 'board'); return true; };
  U.lockTag = id => !unlock.ownsMap(id) ? '   [FULL GAME]' : unlock.needs(id) ? '   [LOCKED]' : '';
  // the game redraws its own panels twice a second; while the start menu is up it redraws this instead
  U.redraw = () => { if (S.panel === 'storecheck') return showCheck();
    if (S.panel === 'roomplayers') { if (U.pview.startsWith('pl:')) showPlayer(+U.pview.slice(3)); else showPlayers(); } else if (S.panel === 'tpad') showTestPad(); else if (S.panel === 'buy') showBuy(U.buyWhy, U.buyFrom); else if (S.panel === 'friend') showFriendPad(); else if (S.panel === 'keypad') showKeypad(); else if (S.panel === 'credits') showCredits(U.page); else if (S.panel === 'privacy') showPrivacy(); else if (S.panel === 'friends') showFriends(); else if (S.panel === 'friend1') showFriend1(); else if (S.panel === 'mm') showMatch(); else if (S.panel === 'qp') showQuick(); };
  // the STORE CHECK panel (q223), redrawn from its last answers when the board refreshes
  const showCheck = () => panel.draw('STORE CHECK', U.chk.sub, U.chk.lines, [['CHECK AGAIN', 'st:check'], ['BACK', 'st:checkback']]);
  U.holdsPanel = () => ['roomplayers', 'keypad', 'friend', 'buy', 'online', 'friends', 'friend1', 'mm', 'qp', 'tpad', 'rooms', 'room1', 'storecheck'].includes(S.panel) || S.panel === 'privacy' || (S.panel === 'credits' && U.prev);

  // a 6-character room code typed on an on-panel keyboard (no system keyboard inside VR)
  function showKeypad(msg) {
    if (msg !== undefined) U.msg = msg; msg = U.msg;
    S.panel = 'keypad'; placeBoard(); panel.mesh.visible = true;
    if (panel.key === 'keypad' + U.code + (msg || '')) return;
    const g = panel.c.getContext('2d'); g.fillStyle = '#030c06'; g.fillRect(0, 0, 1024, 768); g.strokeStyle = '#59ff8f'; g.lineWidth = 6; g.strokeRect(6, 6, 1012, 756);
    g.textAlign = 'center'; g.fillStyle = '#59ff8f'; g.font = 'bold 56px sans-serif'; g.fillText('ROOM CODE', 512, 80);
    g.fillStyle = '#5fd88a'; g.font = '28px sans-serif'; g.fillText(msg || 'Type a 6-character code: JOIN to play, WATCH to spectate, NEW to share.', 512, 126);
    g.fillStyle = '#7dffa0'; g.font = 'bold 72px monospace'; g.fillText((U.code + '______').slice(0, 6).split('').join(' '), 512, 222);
    const B = [], key = (text, act, x, y, w, col) => B.push({ x, y, w, h: 74, text, act, col });
    [...CODE_CHARS].forEach((k, i) => key(k, 'st:key:' + k, 59 + (i % 8) * 114, 262 + Math.floor(i / 8) * 84, 108, '#0b2a15'));
    const ok = isRoomCode(U.code);
    key('BACK', 'st:oback', 60, 676, 160, '#08160d'); key('DEL', 'st:del', 230, 676, 150, '#08160d'); key('NEW', 'st:new', 390, 676, 150, '#08160d'); key('WATCH', 'st:watch', 550, 676, 170, ok ? '#0b2a15' : '#06100a'); key(ok ? 'JOIN ' + U.code : 'JOIN', 'st:join', 730, 676, 234, ok ? '#145a2a' : '#06100a');
    for (const b of B) { g.fillStyle = b.col; g.fillRect(b.x, b.y, b.w, b.h); g.fillStyle = '#fff'; g.font = 'bold ' + (b.text.length > 8 ? 30 : 38) + 'px sans-serif'; g.fillText(b.text, b.x + b.w / 2, b.y + 51); }
    panel.btns = B; panel.key = 'keypad' + U.code + (msg || ''); panel.tex.needsUpdate = true;
  }
  // ---- START MISSION: everyone plays online, and nobody types a room code ----
  // QUICK PLAY puts you in strangers' SWAT squad (an open room in its training room with an officer's place free), or after a few
  // seconds with none, in a room of your own, open, for the next ones. PLAY AS SWAT makes a room of your own (open to strangers unless
  // you turned that off): AI officers fill the squad, friends join you from FRIENDS. PLAY AS TERRORIST is quick match. FRIENDS: join a
  // friend's room. There is no solo mode: with no connection the game falls back to playing offline by itself.
  function showMode() {
    S.panel = 'mode'; placeBoard(); panel.mesh.visible = true;
    const n = social.online(), req = social.requests.length;
    panel.draw('START MISSION', 'Callsign ' + call + '   ·   ' + U.edition(), [
      'QUICK PLAY: join a SWAT squad of other players now.',
      'PLAY AS SWAT: your own squad. AI officers fill it, friends',
      '   join you' + (U.hostOpen ? ', and so may other players.' : ' (other players: off).'),
      'PLAY AS TERRORIST: join a SWAT team\'s mission against them.',
      'FRIENDS: join a friend\'s game.',
      ...(unlock.full() ? [] : ['Demo: the villa as SWAT; any mission as a terrorist.']),
    ], [['QUICK PLAY', 'st:qp'], ['PLAY AS SWAT', 'st:mine'], ['PLAY AS TERRORIST', 'st:qm'], ['FRIENDS' + (req ? '  (' + req + ' NEW)' : n ? '  (' + n + ' ONLINE)' : ''), 'st:fl:0'], ["FRIEND'S MAP", 'st:fmain'], ['OTHER PLAYERS: ' + (U.hostOpen ? 'WELCOME' : 'OFF'), 'st:hostopen'], ['BACK', 'st:back']]);
  }
  const playMine = () => { U.code = randomRoomCode(); U.created = U.code; try { localStorage.setItem('bl_room', U.code); } catch (e) { } go(false, false); };
  const reqN = () => social.requests.length;
  const PERF = 3;   // friends per page
  const entries = () => [...social.requests.map(r => ({ ...r, kind: 'req' })), ...social.friends.map(f => ({ ...f, kind: 'friend' }))];
  function showFriends(p) {
    if (p !== undefined) U.fpage = p; if (U.inMenu) U.pview = 'friends'; else { S.panel = 'friends'; placeBoard(); } panel.mesh.visible = true;
    const all = entries(), pages = Math.max(1, Math.ceil(all.length / PERF)); U.fpage = ((U.fpage % pages) + pages) % pages;
    const page = all.slice(U.fpage * PERF, U.fpage * PERF + PERF), lines = [], btns = [];
    if (!social.ticket) lines.push('Friends are not available: ' + (social.err || 'signing in...'));
    else if (!all.length) lines.push('No friends yet.', '', 'To add someone you meet: in their room, MENU > PLAYERS,', 'pick them and press ADD FRIEND. They accept the same way,', 'or here in FRIENDS. Then you can join each other with no code.');
    for (const [i, e] of page.entries()) {
      lines.push(clip(e.call + '   ' + (e.kind === 'req' ? 'wants to be friends' : e.canJoin ? 'in a room: join or spectate' : e.inRoom ? 'in a full room: you can spectate' : e.online ? 'online' : 'offline')));
      btns.push([e.call + (e.kind === 'req' ? '  (REQUEST)' : e.canJoin ? '  JOIN' : ''), 'st:fsel:' + (U.fpage * PERF + i)]);
    }
    if (U.fmsg) lines.push('', U.fmsg);
    if (pages > 1) btns.push(['NEXT PAGE', 'st:fl:' + (U.fpage + 1)]);
    // (2 Dec) other players: quick play, quick match as a terrorist, and the players in this room (deleting your friends data is in
    // SETTINGS > CREDITS > PRIVACY & MY DATA)
    if (S.net === 'online') btns.push(['QUICK PLAY (SWAT)', 'st:qp'], ['PLAY AS TERRORIST', 'st:qm'], ...(U.inMenu ? [] : [['OPEN ROOMS', 'st:rooms:online']]), ...(humans().length ? [['PLAYERS IN THIS ROOM', 'st:players']] : []));
    else lines.push('', 'OFFLINE MODE: friends and other players need a connection.');
    btns.push(U.inMenu ? ['CLOSE', 'close'] : ['BACK', 'st:ohome']);
    panel.draw('FRIENDS & PLAYERS', social.ticket ? social.friends.length + ' friend' + (social.friends.length === 1 ? '' : 's') + ', ' + social.online() + ' online' + (pages > 1 ? '   ·   page ' + (U.fpage + 1) + ' of ' + pages : '') : 'Not signed in', lines, btns);
  }
  function showFriend1() {
    const e = U.fsel; if (!e) return showFriends(); if (U.inMenu) U.pview = 'friend1'; else { S.panel = 'friend1'; placeBoard(); } panel.mesh.visible = true;
    const fresh = entries().find(x => x.id === e.id && x.kind === e.kind) || e; U.fsel = fresh;
    if (fresh.kind === 'req') return panel.draw('FRIEND REQUEST', fresh.call, [fresh.call + ' wants to be friends.', 'Friends see when each other are online', 'and can join each other\'s rooms without a code.', ...(U.fmsg ? ['', U.fmsg] : [])], [['ACCEPT', 'st:facc'], ['DECLINE', 'st:fdec'], ['BLOCK', 'st:fblk'], ['BACK', 'st:fl']]);
    const state = fresh.canJoin ? 'In a room with a free place.' : fresh.inRoom ? 'In a room, but it is full.' : fresh.online ? 'Online, not in a room.' : 'Offline.';
    panel.draw('FRIEND', fresh.call, [state, '', 'REMOVE ends the friendship on both sides.', 'BLOCK also keeps you out of each other\'s games.', ...(U.fmsg ? ['', U.fmsg] : [])], [...(fresh.canJoin ? [['JOIN ' + fresh.call, 'st:fjoin']] : []), ...(fresh.inRoom ? [['SPECTATE ' + fresh.call, 'st:fwatch']] : []), ['REMOVE FRIEND', 'st:frem'], ['BLOCK', 'st:fblk'], ['BACK', 'st:fl']]);
  }
  // OPEN ROOMS: rooms opened to other players and friends' rooms (src/social.js /rooms), six to a page. Pick one for JOIN SWAT, JOIN AS
  // TERRORIST or WATCH. Rooms come by a handle, never their code. U.rlist: the last list, U.rsel: the room picked, U.rmsg: a message
  const RPER = 6, mapName = id => (U.mapName && U.mapName(id)) || (id ? id.toUpperCase() : 'TRAINING');
  const roomLine = r => (r.friend ? '[FRIEND] ' : '') + r.host + '   ' + mapName(r.map) + '   SWAT ' + r.swat + '/4' + (r.tango ? ' · TERRORISTS ' + r.tango : '') + '   ' + (r.lobby ? (r.n >= 8 ? 'FULL' : 'IN LOBBY') : 'IN MISSION');
  function showRooms() {
    S.panel = 'rooms'; placeBoard(); panel.mesh.visible = true;
    const list = U.rlist, pages = Math.max(1, Math.ceil((list || []).length / RPER)); U.rpage = Math.min(U.rpage || 0, pages - 1);
    const lines = [], btns = [];
    if (!list) lines.push('Looking for rooms...');
    else if (!list.length) lines.push('No open rooms right now.', '', 'QUICK PLAY puts you in the next one, or start your own:', 'PLAY AS SWAT with OTHER PLAYERS: WELCOME.');
    else list.slice(U.rpage * RPER, U.rpage * RPER + RPER).forEach((r, i) => { lines.push(clip(roomLine(r))); btns.push([(r.friend ? '★ ' : '') + r.host + '  ' + mapName(r.map).slice(0, 12) + (r.lobby ? '' : '  (WATCH)'), 'st:rsel:' + (U.rpage * RPER + i)]); });
    if (U.rmsg) lines.push('', U.rmsg);
    btns.push(['REFRESH', 'st:rooms:again']); if (pages > 1) btns.push(['NEXT PAGE', 'st:rpage:' + (U.rpage + 1) % pages]);
    btns.push(['BACK', U.rback === 'online' ? 'st:online' : 'st:ohome']);
    panel.draw('OPEN ROOMS', list ? list.length + ' room' + (list.length === 1 ? '' : 's') + (pages > 1 ? '   ·   page ' + (U.rpage + 1) + ' of ' + pages : '') : 'Online', lines, btns);
  }
  function loadRooms() {
    if (S.net !== 'online' || !social.ticket) { U.rlist = []; U.rmsg = 'Open rooms need a connection and a sign-in.'; return showRooms(); }
    social.api('rooms').then(j => { U.rlist = j.rooms || []; if (j.error) U.rmsg = 'Could not list rooms: ' + j.error; if (S.panel === 'rooms') showRooms(); else if (S.panel === 'room1') showRoom1(); });
  }
  function showRoom1() {
    const r = U.rsel; if (!r) return showRooms(); S.panel = 'room1'; placeBoard(); panel.mesh.visible = true;
    const swatLocked = !unlock.ownsMap(r.map), btns = [];
    if (r.swatOk) btns.push(['JOIN SWAT' + (swatLocked ? '  [FULL GAME]' : ''), 'st:rjoin:swat']);
    if (r.tangoOk) btns.push(['JOIN AS TERRORIST', 'st:rjoin:tango']);
    if (r.watchOk) btns.push(['WATCH', 'st:rjoin:watch']);
    btns.push(['BACK', 'st:rooms:list']);
    const lines = [(r.friend ? 'Your friend ' + r.friend + ' is here.   ' : '') + 'Host: ' + r.host, 'Mission: ' + mapName(r.map), 'SWAT ' + r.swat + ' of 4   ·   terrorists ' + r.tango + '   ·   ' + r.n + ' of 8 players',
      r.lobby ? 'In the lobby: join now.' : 'In a mission: you can watch, and join when they are back in the lobby.', ...(r.open ? ['Other players start muted. MENU > PLAYERS to unmute.'] : [])];
    if (U.rmsg) lines.push('', U.rmsg);
    panel.draw('ROOM', r.host, lines, btns);
  }
  function roomJoin(side) {
    const r = U.rsel; if (!r) return showRooms();
    if (side === 'swat' && !unlock.ownsMap(r.map)) return showBuy('swat', 'rooms');
    U.rmsg = side === 'watch' ? 'Joining as a spectator...' : 'Joining...'; showRoom1();
    social.api('rjoin', { h: r.h, side }).then(j => {
      if (!j.room) { U.rmsg = j.error || 'Could not join.'; return showRoom1(); }
      U.rmsg = ''; U.code = j.room; U.brJoin = j.room;
      if (j.as === 'qp') { U.qpJoin = 1; U.qpCode = j.room; } else if (j.as === 'mm') { U.mmJoin = 1; U.mmCode = j.room; }
      go(false, false, j.as === 'spec');
    });
  }
  // QUICK MATCH: ask for an open SWAT room every few seconds, for up to two minutes
  function showMatch() {
    S.panel = 'mm'; placeBoard(); panel.mesh.visible = true;
    const t = Math.round((Date.now() - U.mmStart) / 1000);
    if (U.mmMsg) return panel.draw('PLAY AS TERRORIST', 'Quick match', [U.mmMsg, '', 'Or lead SWAT yourself: LAUNCH MISSION on your board.', 'Open your squad there and other players join you.'], [['TRY AGAIN', 'st:qm'], ['BACK', 'st:online']]);
    panel.draw('QUICK MATCH', 'Terrorist   ·   ' + t + ' s', ['Looking for a SWAT team that wants terrorists...', '', 'You play a terrorist: lock and rig doors, take hostages,', 'and stop the SWAT team. Your side wins if they fail.', 'Strangers start muted. MENU > PLAYERS to unmute or block.'], [['CANCEL', 'st:mmstop']]);
  }
  function matchStep() {
    if (S.panel !== 'mm' || U.mmMsg) return;
    social.api('match').then(j => {
      if (S.panel !== 'mm' || U.mmMsg) return;
      if (j.room) { U.mmJoin = 1; U.mmCode = j.room; U.code = j.room; return go(false, false); }
      if (j.error) { U.mmMsg = 'Quick match is not available: ' + j.error; return showMatch(); }
      if (Date.now() - U.mmStart > 120000) { U.mmMsg = 'No SWAT team is looking for terrorists right now.'; return showMatch(); }
      showMatch(); U.mmTimer = setTimeout(matchStep, 3000);
    });
  }
  // QUICK PLAY: ask for strangers' squad with a free place every 3 s; none in 20 s, and you get your own open room for the next ones
  const QP_WAIT = 20000;
  function showQuick() {
    S.panel = 'qp'; placeBoard(); panel.mesh.visible = true;
    const t = Math.round((Date.now() - U.qpStart) / 1000);
    if (U.qpMsg) return panel.draw('QUICK PLAY', 'SWAT', [U.qpMsg], [['TRY AGAIN', 'st:qp'], ['BACK', 'st:online']]);
    panel.draw('QUICK PLAY', 'SWAT   ·   ' + t + ' s', ['Looking for a SWAT squad with a free place...', '', 'If there is none in ' + QP_WAIT / 1000 + ' s, you get a squad of your own,', 'open, and the next players join you.', 'Other players start muted. MENU > PLAYERS to unmute or block.'], [['CANCEL', 'st:qpstop']]);
  }
  function quickStep() {
    if (S.panel !== 'qp' || U.qpMsg) return;
    social.api('qp', { demo: !unlock.full() }).then(j => {
      if (S.panel !== 'qp' || U.qpMsg) return;
      if (j.room) { U.qpJoin = 1; U.qpCode = j.room; U.code = j.room; return go(false, false); }
      if (j.error) { U.qpMsg = 'Quick play is not available: ' + j.error; return showQuick(); }
      // nobody to join yet: your own room, open to other players whatever the setting (that is what quick play is for)
      if (Date.now() - U.qpStart > QP_WAIT) { U.qpOpen = true; status('No squad with a free place yet: you lead this one. Other players can join you.'); return playMine(); }
      showQuick(); U.qpTimer = setTimeout(quickStep, 3000);
    });
  }
  // presence: every 20 s, and when a menu that shows friends opens
  // q236: a room joined before the sign-in finished got no account: it is sent once per connection when there is one
  const tellRoom = () => { if (S.net === 'online' && social.ticket && net.ws && U.tkWs !== net.ws) { U.tkWs = net.ws; net.send({ t: 'ticket', tk: social.ticket, fp: social.pass || '' }); } };
  const hello = () => { tellRoom(); return social.hello(call, U.room()).catch(() => { }); };
  social.onChange = more => { if (more) notify('FRIEND REQUEST: MENU > FRIENDS & PLAYERS'); if (['online', 'friends', 'friend1', 'start'].includes(S.panel)) U.redraw(); else if (U.inMenu && S.menu) redrawPlayers(); };
  social.ready.then(hello); setInterval(hello, 20000);
  // a purchase the game closed during, found at this launch (unlock.js)
  unlock.ready.then(() => { if (unlock.restored === 'pending') setTimeout(() => notify('Welcome back! Your unlock is active on this headset. Thanks!'), 1500); });

  // quest-store: a friend's shared map, by its 8-digit code (mission board > FRIEND'S MAP). U.friendMap(code) is set by game.js:
  // it loads the map and resolves true, or false when no map has that code.
  U.fcode = ''; U.fmsg = '';
  function showFriendPad(msg) {
    if (msg !== undefined) U.fmsg = msg; msg = U.fmsg;
    S.panel = 'friend'; placeBoard(); panel.mesh.visible = true;
    if (panel.key === 'friend' + U.fcode + msg) return;
    const g = panel.c.getContext('2d'); g.fillStyle = '#030c06'; g.fillRect(0, 0, 1024, 768); g.strokeStyle = '#59ff8f'; g.lineWidth = 6; g.strokeRect(6, 6, 1012, 756);
    g.textAlign = 'center'; g.fillStyle = '#59ff8f'; g.font = 'bold 56px sans-serif'; g.fillText("FRIEND'S MAP", 512, 80);
    g.fillStyle = '#5fd88a'; g.font = '28px sans-serif'; g.fillText(msg || 'Type the 8-digit code your friend got with SHARE in the map editor.', 512, 126);
    const d = (U.fcode + '________').slice(0, 8); g.fillStyle = '#7dffa0'; g.font = 'bold 72px monospace'; g.fillText(d.slice(0, 4).split('').join(' ') + '   ' + d.slice(4).split('').join(' '), 512, 222);
    const B = [], key = (text, act, x, y, w, col) => B.push({ x, y, w, h: 74, text, act, col });
    ['1', '2', '3', '4', '5', '6', '7', '8', '9', 'DEL', '0', 'CLEAR'].forEach((k, i) => key(k, k === 'DEL' ? 'st:fdel' : k === 'CLEAR' ? 'st:fclr' : 'st:fkey:' + k, 222 + (i % 3) * 200, 262 + Math.floor(i / 3) * 86, 180, k.length > 1 ? '#08160d' : '#0b2a15'));
    const ok = U.fcode.length === 8; key('BACK', 'st:fback', 60, 676, 300, '#08160d'); key(ok ? 'LOAD THIS MAP' : 'LOAD', 'st:fgo', 380, 676, 584, ok ? '#145a2a' : '#06100a');
    for (const b of B) { g.fillStyle = b.col; g.fillRect(b.x, b.y, b.w, b.h); g.fillStyle = '#fff'; g.font = 'bold 38px sans-serif'; g.fillText(b.text, b.x + b.w / 2, b.y + 51); }
    panel.btns = B; panel.key = 'friend' + U.fcode + msg; panel.tex.needsUpdate = true;
  }
  // test mode: the TEST_CODE typed on a number pad (up to 12 digits)
  function showTestPad(msg) {
    if (msg !== undefined) U.tmsg = msg; msg = U.tmsg || '';
    S.panel = 'tpad'; placeBoard(); panel.mesh.visible = true; if (panel.key === 'tpad' + U.tcode + msg) return;
    const g = panel.c.getContext('2d'); g.fillStyle = '#030c06'; g.fillRect(0, 0, 1024, 768); g.strokeStyle = '#a5823a'; g.lineWidth = 6; g.strokeRect(6, 6, 1012, 756);
    g.textAlign = 'center'; g.fillStyle = '#59ff8f'; g.font = 'bold 56px sans-serif'; g.fillText('TEST MODE', 512, 80);
    g.fillStyle = '#dcc48f'; g.font = '28px sans-serif'; g.fillText(msg || 'Type the test code or the creator code to see maps that are not released yet.', 512, 126);
    g.fillStyle = '#ffd27d'; g.font = 'bold 64px monospace'; g.fillText(U.tcode.replace(/./g, '•') || '_', 512, 222);
    const B = [], key = (text, act, x, y, w, col) => B.push({ x, y, w, h: 74, text, act, col });
    ['1', '2', '3', '4', '5', '6', '7', '8', '9', 'DEL', '0', 'CLEAR'].forEach((k, i) => key(k, k === 'DEL' ? 'st:tdel' : k === 'CLEAR' ? 'st:tclr' : 'st:tkey:' + k, 222 + (i % 3) * 200, 262 + Math.floor(i / 3) * 86, 180, k.length > 1 ? '#08160d' : '#5a4a1f'));
    key('BACK', 'st:tback', 60, 676, 300, '#08160d'); key('ENTER', 'st:tgo', 380, 676, 584, U.tcode.length >= 6 ? '#145a2a' : '#06100a');
    for (const b of B) { g.fillStyle = b.col; g.fillRect(b.x, b.y, b.w, b.h); g.fillStyle = '#fff'; g.font = 'bold 38px sans-serif'; g.fillText(b.text, b.x + b.w / 2, b.y + 51); }
    panel.btns = B; panel.key = 'tpad' + U.tcode + msg; panel.tex.needsUpdate = true;
  }
  function go(solo, tut, watch) {
    S.panel = null; panel.mesh.visible = false;
    if (!solo && U.mmCode !== U.code) U.mmJoin = 0; if (!solo && U.qpCode !== U.code) U.qpJoin = 0; if (U.created !== U.code) U.qpOpen = false; if (U.brJoin !== U.code) U.brJoin = '';
    U.watchCode = watch ? U.code : ''; voice.listenOnly = !!watch;   // spectators only listen: no microphone
    if (watch) { play(false, call, U.code, false); return; }
    play(solo, call, solo ? 'SOLO' : U.code, tut);   // connect first: the microphone prompt below can take the headset out of VR
    if (!solo && voice.on) voice.permission().then(st => {
      if (st !== 'granted') status('The headset leaves VR to ask for the microphone. Press ENTER VR to go back to room ' + U.code + '.');
      return voice.startMic();
    }).then(() => voice.unlock()).catch(() => { });   // refused: you can still hear the squad
  }

  // returns true when it handled the action
  U.act = act => {
    if (!act || !act.startsWith('st:')) return false;
    const [, what, arg] = act.split(':'); sfx.click();
    // STORE CHECK (q223): what Meta's store service answers on this headset, fresh (unlock.js U.check)
    if (what === 'check') {
      S.panel = 'storecheck'; panel.mesh.visible = true; U.chk = { sub: 'Asking the Meta store...', lines: ['One moment.'] }; showCheck();
      unlock.check().then(L => { const out = [];
        for (const l of L) { let r = l; while (r.length > 54) { let i = r.lastIndexOf(' ', 54); if (i < 20) i = 54; out.push(r.slice(0, i)); r = '  ' + r.slice(i).trim(); } out.push(r); }
        U.chk = { sub: 'Checked ' + new Date().toLocaleTimeString(), lines: out }; if (S.panel === 'storecheck') showCheck(); })
        .catch(e => { U.chk = { sub: 'The check itself failed', lines: [String(e && e.message || e)] }; if (S.panel === 'storecheck') showCheck(); });
      return true;
    }
    if (what === 'checkback') { back.settings(); return true; }
    if (what === 'word') { const [w, n] = call.split('-'); call = WORDS[(WORDS.indexOf(w) + 1) % WORDS.length] + '-' + n; saveCall(); afterSet(); }
    else if (what === 'num') { call = call.split('-')[0] + '-' + String(Math.floor(Math.random() * 90) + 10); saveCall(); afterSet(); }
    // voice: OFF -> ON asks for the microphone straight away (in the store app that is Android's permission prompt), so the question
    // comes up here at the start, not in the middle of a mission. ON without a mic (refused or not asked yet) asks again.
    else if (what === 'music') { S.music = S.music === false; try { localStorage.setItem('bl_music', S.music ? '1' : '0'); } catch (e) { } afterSet(); }
    else if (what === 'voice') {
      if (voice.on && voice.mic) { voice.setOn(false); return afterSet(); }
      if (!voice.on) voice.setOn(true);
      status('Asking for the microphone...'); afterSet();
      voice.startMic().then(ok => { if (ok) voice.unlock(); status(ok ? 'Microphone ready.' : voice.err); afterSet(); });
    }
    else if (what === 'mine') playMine();
    else if (what === 'tut') go(true, true);
    else if (what === 'mode') U.home();
    else if (what === 'fmain') { if (!unlock.full()) return showBuy('editor', 'start'), true; U.fromMain = true; U.fcode = ''; showFriendPad(''); }
    else if (what === 'online') { U.inMenu = false; U.fmsg = ''; showFriends(0); hello(); }
    else if (what === 'ohome') { clearTimeout(U.mmTimer); U.fmsg = ''; U.home(); }
    else if (what === 'code') { U.msg = ''; try { const c = localStorage.getItem('bl_room') || ''; U.code = isRoomCode(c) ? c : ''; } catch (e) { U.code = ''; } showKeypad(); }
    else if (what === 'oback') U.home();
    else if (what === 'hostopen') { U.hostOpen = !U.isOpen(); if (S.net === 'online') net.send({ t: 'open', v: U.hostOpen }); U.open = U.hostOpen; status(U.hostOpen ? 'Your squad is open: players looking for a game are sent to you.' : 'Friends only again.'); back2(); }
    else if (what === 'buyopen') showBuy('map', 'board');
    else if (what === 'key') { if (U.code.length < 6) U.code += arg; showKeypad(''); }
    else if (what === 'del') { U.code = U.code.slice(0, -1); showKeypad(''); }
    else if (what === 'new') { U.code = randomRoomCode(); U.created = U.code; showKeypad('New room' + (U.hostOpen ? ', open to terrorist players' : '') + ': tell your squad ' + U.code + '.'); }
    else if (what === 'back') { U.prev = null; if (U.started()) afterSet(); else U.home(); }
    // creator unlock off: every lock, the mission chain and the test-map hiding are what everyone else sees; on: all open again
    else if (what === 'creator') { unlock.setDevOff(unlock.dev); status(unlock.dev ? 'Creator unlock on: every mission is open, test maps included.' : 'Creator unlock off: you see what everyone else sees.'); if (S.net === 'online' && unlock.dev) sendTester(); showCredits(U.page); }
    else if (what === 'tester') { if (!TEST.ok) { U.tcode = ''; showTestPad(''); } else { TEST.setOff(!TEST.off); status(TEST.off ? 'Test mode off: you see what players see.' : 'Test mode on: maps marked TEST are in the mission list.'); showCredits(U.page); } }
    else if (what === 'tkey') { if (U.tcode.length < 12) U.tcode += arg; showTestPad(''); }
    else if (what === 'tdel') { U.tcode = U.tcode.slice(0, -1); showTestPad(''); }
    else if (what === 'tclr') { U.tcode = ''; showTestPad(''); }
    else if (what === 'tback') { U.tcode = ''; showCredits(U.page); }
    else if (what === 'tgo') { if (U.tcode.length < 6) return showTestPad('The code has at least 6 digits.'), true; const c = U.tcode; U.tcode = ''; showTestPad('Checking...'); TEST.enter(c).then(j => { if (j.token) { status(j.dev ? 'Creator unlock on: every mission is open, test maps included.' : 'Test mode on.'); if (S.net === 'online') sendTester(); showCredits(U.page); } else showTestPad(j.error || 'Could not check the code.'); }); }
    else if (what === 'watch') { if (isRoomCode(U.code)) go(false, false, true); else showKeypad('The room code has six characters.'); }
    else if (what === 'join') { if (isRoomCode(U.code)) go(false, false); else showKeypad('The room code has six characters.'); }
    else if (what === 'qp') { clearTimeout(U.qpTimer); U.qpMsg = ''; U.qpStart = Date.now(); showQuick(); quickStep(); }
    else if (what === 'qpstop') { clearTimeout(U.qpTimer); U.inMenu = false; showFriends(0); }
    else if (what === 'qm') { clearTimeout(U.mmTimer); U.mmMsg = ''; U.mmStart = Date.now(); showMatch(); matchStep(); }
    else if (what === 'mmstop') { clearTimeout(U.mmTimer); U.inMenu = false; showFriends(0); }
    else if (what === 'mfl') { U.inMenu = true; U.fmsg = ''; U.forget = false; showFriends(0); hello(); }
    else if (what === 'fl') { U.fmsg = ''; U.forget = false; showFriends(arg === undefined ? U.fpage : +arg); hello(); }
    else if (what === 'forget') { if (!U.forget) { U.forget = true; U.fmsg = 'Deletes your friends, requests and blocks on our server. Press again.'; return showFriends(), true; }
      U.forget = false; social.api('forget').then(j => { social.friends = []; social.requests = []; U.fmsg = j.error || 'Deleted. Your friends list is empty now.'; showFriends(0); }); }
    else if (what === 'rooms') { if (arg === 'home' || arg === 'online') { U.rback = arg; U.rpage = 0; } if (arg !== 'list') { U.rlist = null; U.rmsg = ''; loadRooms(); } else U.rmsg = ''; showRooms(); }
    else if (what === 'rpage') { U.rpage = +arg || 0; showRooms(); }
    else if (what === 'rsel') { U.rmsg = ''; U.rsel = (U.rlist || [])[+arg] || null; showRoom1(); }
    else if (what === 'rjoin') roomJoin(arg);
    else if (what === 'fsel') { U.fmsg = ''; U.fsel = entries()[+arg] || null; showFriend1(); }
    else if (what === 'facc' || what === 'fdec' || what === 'frem' || what === 'fblk') { const e = U.fsel; if (!e) return showFriends(), true;
      U.fmsg = '...'; showFriend1(); social.api({ facc: 'accept', fdec: 'decline', frem: 'remove', fblk: 'block' }[what], { id: e.id }).then(j => hello().then(() => { U.fmsg = j.error || { facc: 'You and ' + e.call + ' are now friends.', fdec: 'Request declined.', frem: e.call + ' removed.', fblk: e.call + ' blocked.' }[what]; if (what === 'facc' && !j.error) { U.fsel = { ...e, kind: 'friend' }; showFriend1(); } else showFriends(); })); }
    else if (what === 'fwatch') { const e = U.fsel; if (!e) return showFriends(), true; U.fmsg = 'Joining as a spectator...'; showFriend1(); social.api('join', { id: e.id, watch: true }).then(j => { if (j.room) { U.fmsg = ''; U.code = j.room; go(false, false, true); } else { U.fmsg = j.error || 'Could not spectate.'; showFriend1(); } }); }
    else if (what === 'fjoin') { const e = U.fsel; if (!e) return showFriends(), true; U.fmsg = 'Joining...'; showFriend1(); social.api('join', { id: e.id }).then(j => { if (j.room && j.room === S.room && S.net === 'online') { U.fmsg = 'You are already in ' + e.call + "'s room."; showFriend1(); } else if (j.room) { U.fmsg = ''; U.code = j.room; go(false, false); } else { U.fmsg = j.error || 'Could not join.'; showFriend1(); } }); }
    else if (what === 'buy') { unlock.buy().then(ok => { if (ok) { U.bought = true; sendPass(); showBuy(U.buyWhy, U.buyFrom); } }).catch(e => { U.buyErr = String(e && e.message || e); showBuy(U.buyWhy, U.buyFrom); }); }
    else if (what === 'restore') {
      if (Date.now() - (U.rsArm || 0) < 4000) { U.rsArm = 0; const r = unlock.restore(); U.rsNo = r === 'meta-no'; if (r === true) { U.bought = true; sendPass(); } showBuy(U.buyWhy, U.buyFrom); }
      else { U.rsArm = Date.now(); U.rsNo = false; showBuy(U.buyWhy, U.buyFrom); setTimeout(() => { if (S.panel === 'buy' && U.rsArm && Date.now() - U.rsArm >= 4000) { U.rsArm = 0; showBuy(U.buyWhy, U.buyFrom); } }, 4100); }
    }
    else if (what === 'skip') { unlock.skip(arg); S.panel = null; back2(); }
    else if (what === 'nobuy') { U.rsArm = 0; U.rsNo = false; U.bought = false; U.buyErr = ''; if (U.buyFrom === 'start') U.home(); else if (U.buyFrom === 'rooms') showRoom1(); else { S.panel = null; back2(); } }
    else if (what === 'friend') { if (!unlock.full()) return showBuy('editor', 'board'), true; U.fcode = ''; showFriendPad(''); }
    else if (what === 'fkey') { if (U.fcode.length < 8) U.fcode += arg; showFriendPad(''); }
    else if (what === 'fdel') { U.fcode = U.fcode.slice(0, -1); showFriendPad(''); }
    else if (what === 'fclr') { U.fcode = ''; showFriendPad(''); }
    else if (what === 'fback') { U.fromMain = false; S.panel = null; back2(); }
    else if (what === 'fgo') { if (U.fcode.length !== 8) return showFriendPad('The code has eight digits.'), true; const c = U.fcode; showFriendPad('Loading...');
      (U.friendMap ? U.friendMap(c) : Promise.resolve(false)).then(ok => { if (!ok) return showFriendPad('No map has that code (or it was reported).');
        if (U.fromMain) { U.fromMain = false; playMine(); let n = 0; const t = setInterval(() => { if (U.started() || ++n > 40) { clearInterval(t); if (U.started()) U.friendMap(c); } }, 300); return; }   // from START MISSION: your own room, with that map picked
        S.panel = null; back2(); }); }
    else if (what === 'freport') { U.reportMap && U.reportMap(); }
    else if (what === 'players') { showPlayers(); }
    else if (what === 'pl') showPlayer(+arg);
    else if (what === 'open') { if (U.owner === S.me.id) { U.open = !U.open; net.send({ t: 'open', v: U.open }); } showPlayers(); }
    else if (what === 'addf') { net.send({ t: 'friend', p: +arg }); status('Asking ' + nameOf(+arg) + '...'); }
    else if (what === 'blk') { const id = +arg; net.send({ t: 'block', p: id }); U.rel[id] = 'blocked'; U.unmuted.delete(id); applyMutes(); showPlayer(id); }
    else if (what === 'credits') showCredits(+arg || 0);
    else if (what === 'privacy') { U.wipe = false; U.pmsg = ''; showPrivacy(); }
    else if (what === 'wipe') { if (!U.wipe) { U.wipe = true; U.pmsg = 'This deletes your friends account on our server and everything saved on this headset. Press again.'; return showPrivacy(), true; }
      U.wipe = false; const done = j => { try { localStorage.clear(); } catch (e) { } social.friends = []; social.requests = []; U.pmsg = (j && j.error ? 'Server: ' + j.error + '. ' : '') + 'Deleted. Close and reopen the game to start fresh.'; showPrivacy(); };
      (social.ticket ? social.api('forget').catch(() => ({ error: 'could not reach the server, email us' })) : Promise.resolve(null)).then(done); }
    else if (what === 'debug') { toggleDebug(); showCredits(U.page || 0); }
    else if (what === 'mute') { const id = +arg, m = !voice.isPeerMuted(id); voice.mutePeer(id, m); U.auto.delete(id); if (m) U.unmuted.delete(id); else U.unmuted.add(id); showPlayer(id); }
    else if (what === 'boot') { if (U.owner === S.me.id) net.send({ t: 'boot', p: +arg }); setTimeout(showPlayers, 400); }
    return true;
  };

  // room messages only the store Worker sends
  // sign in again (Meta is asked again) and hand the room the new pass, so a purchase counts without leaving the room
  const sendPass = () => social.refresh().then(() => { if (social.pass) try { net.send({ t: 'pass', fp: social.pass }); } catch (e) { } });
  // test mode: hand the room this headset's tester token (the socket can open before the token's check comes back)
  const sendTester = () => TEST.ready.then(() => { if (TEST.ok && TEST.token) try { net.send({ t: 'tester', tt: TEST.token }); } catch (e) { } });
  U.onMsg = m => {
    if (m.t === 'testonly') { const room = m.why || '?', tok = TEST.token ? TEST.token.slice(0, 14) + '...(' + TEST.token.length + ')' : 'none';
      TEST.recheck().then(j => notify('TEST MAP REFUSED. Room: ' + room + '. Server check: ' + (j.ok ? 'OK' : (j.why || j.error || 'no')) + '. Token ' + tok + (j.ok === false ? '. Type the test code again.' : ''))); status(TEST.ok ? 'Confirming test mode with the room... pick the mission again in a moment.' : 'That mission is in test mode: CREDITS > DEBUG ON > TEST MODE to play it.'); if (TEST.ok) { U.testAsk = true; sendTester(); } return true; }
    if (m.t === 'testerok') { if (U.testAsk) status('Test mode confirmed in this room: pick the test mission again.'); U.testAsk = false; return true; }
    // the room refused a mission pick: leading it needs the full game, and the server did not see a confirmed purchase
    if (m.t === 'swatlocked') { if (!unlock.full()) showBuy(m.mid ? 'swatmid' : 'swat', 'board'); return true; }
    if (m.t === 'locked') { if (!unlock.full()) { showBuy('map', 'board'); return true; }
      status('Your purchase could not be confirmed (' + (social.check || 'not checked') + '). Checking again...'); sendPass(); return true; }
    if (m.t === 'owner') { if (U.testWs !== net.ws) { U.testWs = net.ws; sendTester(); } U.owner = m.id; U.open = !!m.open; U.mmIds = m.mm || []; U.specs = m.specs || []; for (const id of U.specs) voice.mutePeer(id, true); applyMutes(); redrawPlayers(); if (m.id === S.me.id && U.created === S.room && (U.hostOpen || U.qpOpen) && !m.open && !U.sentOpen) { U.sentOpen = true; net.send({ t: 'open', v: true }); } return true; }
    if (m.t === 'booted') { status('The room owner removed you from that room.'); return true; }
    if (m.t === 'rel') { U.rel = m.m || {}; applyMutes(); redrawPlayers(); return true; }
    if (m.t === 'friendres') { const n = nameOf(m.p); status({ sent: 'Friend request sent to ' + n + '.', friend: 'You and ' + n + ' are now friends.', limit: 'Too many friend requests today.', full: 'A friends list is full (100).', noacct: n + ' cannot be added: no full game on their account.', no: n + ' cannot be added.' }[m.res] || 'Could not add ' + n + '.'); hello(); redrawPlayers(); return true; }
    if (m.t === 'friendreq') { notify(m.res === 'friend' ? 'NOW FRIENDS WITH ' + nameOf(m.p) : nameOf(m.p) + ' WANTS TO BE FRIENDS: MENU > PLAYERS'); hello(); return true; }
    if (m.t === 'specfull') { status('That room already has four spectators.'); return true; }
    // a room picked in OPEN ROOMS that filled up or started before we got there: back to the list, not quick play
    if ((m.t === 'qpgone' || m.t === 'mmgone') && U.brJoin) { U.brJoin = ''; U.rlist = null; U.rmsg = 'That room filled up or started. Pick another.'; notify('THAT ROOM IS NO LONGER OPEN'); U.home(); U.act('st:rooms:again'); return true; }
    if (m.t === 'qpgone') { status('That squad filled up or started. Looking again...'); notify('THAT SQUAD IS NO LONGER OPEN'); setTimeout(() => U.act('st:qp'), 1500); return true; }
    if (m.t === 'mmgone') { status('That game stopped taking terrorists. Try QUICK MATCH again.'); notify('THAT GAME IS NO LONGER OPEN'); return true; }
    return false;
  };
  U.started = () => S.net === 'online' || S.net === 'solo' || S.net === 'lost';
  // (q236: only a room this headset is connected to; one it was dropped from or turned away from is not named to friends)
  U.room = () => S.net === 'online' ? S.room : '';
  U.left = () => { U.brJoin = ''; S.mode = null; U.watchCode = ''; U.specs = []; U.mmJoin = 0; U.mmCode = ''; U.qpJoin = 0; U.qpCode = ''; U.qpOpen = false; U.sentOpen = false; U.rel = {}; U.mmIds = []; U.auto.clear(); };
  // extra WebSocket query for a room: my ticket (account), a QUICK MATCH join (1; 2 when rejoining after a drop), and whether a
  // room I made is open to strangers
  U.specIds = () => U.specs;
  U.isOwner = () => !U.owner || U.owner === S.me.id || S.net !== 'online';   // online, the room owner picks the mission
  U.wsExtra = (room, rejoin) => social.wsParam() + TEST.wsParam() + (U.watchCode === room ? '&spec=1' : '') + (U.mmJoin && U.mmCode === room ? '&mm=' + (rejoin ? 2 : 1) : '') + (U.qpJoin && U.qpCode === room ? '&qp=' + (rejoin ? 2 : 1) : '') + (U.created === room && (U.hostOpen || U.qpOpen) ? '&open=1' : '');
  U.store = store;
  U.back = back;
  return U;
}

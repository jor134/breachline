// q238: a join moves the headset out of the room it is in (everyone has a room from entering VR) and into the new one.
(async () => {
  const B = window.__bl, wait = ms => new Promise(r => setTimeout(r, ms)), out = {};
  for (let i = 0; i < 40 && !B.S.room; i++) await wait(250);
  out.first = B.S.room + ' ' + B.S.net;
  B.storeUI.code = 'C97N9R'; B.storeUI.act('st:join'); await wait(6500);
  out.after = B.S.room + ' ' + B.S.net; out.moved = B.S.room === 'C97N9R';
  return out;
})()

(async () => {
  // FEEDBACK & IDEAS (q218): in the radio menu, the panel draws, the topic cycles, typing goes through the hidden text field, SEND posts
  const B = window.__bl, wait = ms => new Promise(r => setTimeout(r, ms)), out = {}, shots = {};
  const posted = []; const f0 = window.fetch;
  window.fetch = (u, o) => String(u).includes('api/feedback') ? (posted.push(JSON.parse(o.body)), Promise.resolve(new Response(JSON.stringify({ ok: true })))) : f0(u, o);
  B.toggleMenu(true); await wait(200); out.radioButton = !!B.panel.btns.find(b => b.act === 'fb:open');
  B.fbAct('open'); await wait(100); out.panel = B.S.panel; out.buttons = B.panel.btns.map(b => b.act);
  B.fbAct('topic'); out.topic = B.S.fb.topic;
  const ses = { isSystemKeyboardSupported: true }; out.kbd = typeof B.renderer;
  B.fbAct('type'); await wait(100); const el = document.querySelector('textarea'); out.field = !!el;
  if (el) { el.value = 'The villa basement door near the stairs needs a wider frame please'; el.dispatchEvent(new Event('input')); }
  await wait(100); out.text = B.S.fb.text.length; shots.fb = B.panel.c.toDataURL('image/png');
  B.fbAct('send'); await wait(300); out.posted = posted[0]; out.status = B.S.fb.status; out.cleared = B.S.fb.text === '';
  B.fbAct('back'); await wait(100); out.backToRadio = B.S.menu && !!B.panel.btns.find(b => b.act === 'fb:open');
  window.fetch = f0; out.shots = shots; return out;
})()

// q219: ragdolls. A suspect shot dead goes limp a moment into his fall and settles on the floor near where he fell; a hostage hit
// staggers and recovers; a downed AI officer goes limp and hangs from a drag point that is moved 1.5 m.
(async () => {
  const B = window.__bl, T = B.THREE, X = window.__xr, wait = ms => new Promise(r => setTimeout(r, ms)), out = {}, sim = () => B.net.host.sim, shots = {};
  const until = async (f, n = 80) => { for (let i = 0; i < n && !f(); i++) await wait(250); return !!f(); };
  B.net.send({ t: 'restart', wx: 'clear', map: 'mansion', tod: 'day' }); out.started = await until(() => B.S.phase === 'active');
  const s = sim(), me = s.players.get(B.S.me.id);
  out.skins = await until(() => [...B.S.actors.values()].some(a => a.kind === 's' && a.skin) && [...B.S.actors.values()].some(a => a.kind === 'c' && a.skin), 120);
  const look = (x, y, z) => { B.rig.position.set(x, y, z + 2.4); B.rig.rotation.set(0, 0, 0); X.head.p = [0, 1.6, 0]; const q = new T.Quaternion().setFromAxisAngle(new T.Vector3(1, 0, 0), -0.55); X.head.q = [q.x, q.y, q.z, q.w]; };
  out.counts = [...B.S.actors.values()].map(a => a.kind + (a.skin ? '+' : '-')).join(''); if (!out.skins) return out;
  // a suspect, shot in the chest from his right
  const n = s.npcs.find(q => q.kind === 's' && B.S.actors.get(q.id)?.skin); n.st = 'g'; n.path = null; const a = B.S.actors.get(n.id);
  for (const q of s.npcs) if (q !== n) q.st = q.kind === 's' ? 'u' : q.st;
  me.hx = n.x + 3; me.hz = n.z; me.y = n.y; look(n.x, n.y, n.z); await wait(600);
  s.ev({ e: 'ps', p: me.id, w: 'rifle', o: [n.x + 3, n.y + 1.4, n.z], h: [n.x, n.y + 1.3, n.z], k: 'n' }); s.hitNpc(n, 999, me, 'head');
  out.dead = n.st;
  await wait(1200); out.ragOn = !!(a.skin && a.skin.rag); out.powered = a.skin.rag ? a.skin.rag.powered : null;
  await wait(7000); const r = a.skin.rag; out.asleep = r ? r.asleep : null;
  if (r) { const hp = r.world(0, new T.Vector3()), ch = r.world(1, new T.Vector3()), hd = r.world(2, new T.Vector3()); out.hipsAboveFloor = +(hp.y - n.y).toFixed(2); out.headAboveFloor = +(hd.y - n.y).toFixed(2); out.drift = +Math.hypot(hp.x - n.x, hp.z - n.z).toFixed(2); out.pushedWest = hp.x < n.x; void ch; }
  await wait(300); shots.dead = B.renderer.domElement.toDataURL('image/png');
  // a hostage hit in the arm: a stagger, then back to the animation
  const c = s.npcs.find(q => q.kind === 'c' && q.st !== 'd' && B.S.actors.get(q.id)?.skin), ca = B.S.actors.get(c.id); c.hp = 1000; look(c.x, c.y, c.z); await wait(500);
  s.ev({ e: 'ps', p: me.id, w: 'pistol', o: [c.x + 3, c.y + 1.2, c.z], h: [c.x, c.y + 1.1, c.z], k: 'n' }); s.hitNpc(c, 10, me, 'torso');
  await wait(250); out.civReact = !!(ca.skin.rag && ca.skin.rag.powered); await wait(3000); out.civRecovered = !ca.skin.rag;
  // an AI officer down, then dragged
  const bot = [...s.players.values()].find(p => p.bot); out.bot = !!bot;
  if (bot) { const ob = B.S.officers.get(bot.id); if (ob) look(ob.head.position.x, bot.y, ob.head.position.z); await wait(500); s.hurt(bot, 999); await wait(3000); const o = B.S.officers.get(bot.id); out.officer = !!o; out.officerRag = !!(o && o.body.skin && o.body.skin.rag);
    if (o && o.body.skin && o.body.skin.rag) { const c0 = o.body.ragPt(new T.Vector3()).clone(), g = c0.clone(); g.y += 0.3;
      for (let i = 0; i < 30; i++) { g.x += 0.05; B.S.drags.set(bot.id, { by: -1, g: g.clone(), s: null, at: performance.now() }); await wait(120); }
      const c1 = o.body.ragPt(new T.Vector3()); out.dragMoved = +(c1.x - c0.x).toFixed(2); out.dragHeld = +c1.distanceTo(g).toFixed(2); look(c1.x, bot.y, c1.z); await wait(400); shots.drag = B.renderer.domElement.toDataURL('image/png'); } }
  out.shots = shots; return out;
})()

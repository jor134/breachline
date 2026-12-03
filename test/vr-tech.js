// The Technician: the drone over his right shoulder shows in his hand, the trigger launches it, grip puts it back (recalls it);
// the tablet over his left shoulder shows its camera picture over that hand, in its frame.
(async () => {
  const THREE = window.__bl.THREE, B = window.__bl, X = window.__xr, wait = ms => new Promise(r => setTimeout(r, ms)), out = {};
  const toLocal = v => { const p = v.clone(); B.rig.worldToLocal(p); return [p.x, p.y, p.z]; }, until = async (f, n = 60) => { for (let i = 0; i < n && !f(); i++) await wait(250); return !!f(); };
  B.TEST.ok = true; B.TEST.off = false; B.S.role = 'tech';
  B.net.send({ t: 'restart', wx: 'clear' }); await until(() => B.S.phase === 'active'); await wait(2500);
  X.left.p = toLocal(B.bodyPt(B.HOLSTER['perk:R'], new THREE.Vector3())); out.zone = await until(() => B.hands[0].zone === 'perk:R'); X.btn('left', 1, 1); out.inHand = await until(() => B.S.tool === 'drone' && B.hands[0].tools.drone.visible); X.btn('left', 1, 0);
  X.left.p = toLocal(B.head.pos.clone().add(new THREE.Vector3(-0.1, -0.3, -0.35))); await wait(500);
  X.btn('left', 0, 1); await wait(200); X.btn('left', 0, 0); out.flying = await until(() => B.tech.flying()); out.handEmpty = !B.hands[0].tools.drone.visible;
  X.btn('left', 1, 1); out.recalled = await until(() => !B.tech.flying() && B.S.tool === 'hands'); X.btn('left', 1, 0);
  X.left.p = toLocal(B.bodyPt(B.HOLSTER['perk:L'], new THREE.Vector3())); await until(() => B.hands[0].zone === 'perk:L'); X.btn('left', 1, 1); out.tablet = await until(() => B.S.tool === 'cams'); X.btn('left', 1, 0);
  X.left.p = toLocal(B.head.pos.clone().add(new THREE.Vector3(0, -0.3, -0.35))); X.head.q = [-0.38, 0, 0, 0.92]; await wait(1500);
  return out;
})()

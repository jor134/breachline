// The Assault's shotgun: drawn from over the right shoulder, the other hand on the pump (locks on, aims the barrel at it), empty it, then
// pull the pump back and push it forward: both shells back in, one spare reload used.
(async () => {
  const THREE = window.__bl.THREE, B = window.__bl, X = window.__xr, wait = ms => new Promise(r => setTimeout(r, ms)), out = {};
  const toLocal = v => { const p = v.clone(); B.rig.worldToLocal(p); return [p.x, p.y, p.z]; }, until = async (f, n = 60) => { for (let i = 0; i < n && !f(); i++) await wait(250); return !!f(); };
  B.TEST.ok = true; B.TEST.off = false; B.S.role = 'assault';
  B.net.send({ t: 'restart', wx: 'clear' }); await until(() => B.S.phase === 'active'); await wait(2500);
  X.left.p = toLocal(B.bodyPt(B.HOLSTER['perk:R'], new THREE.Vector3())); out.zone = await until(() => B.hands[0].zone === 'perk:R'); X.btn('left', 1, 1); out.drawn = await until(() => B.S.tool === 'shotgun' && B.hands[0].tools.shotgun.visible); X.btn('left', 1, 0);
  X.left.p = toLocal(B.head.pos.clone().add(new THREE.Vector3(-0.05, -0.3, -0.25))); await wait(800);
  const m = B.hands[0].tools.shotgun, pump = new THREE.Vector3(0, 0.062, -0.46).applyQuaternion(m.quaternion).add(m.position);
  X.right.p = toLocal(pump.clone().add(new THREE.Vector3(0, 0.02, 0))); out.pumpZone = await until(() => B.hands[1].zone === 'pump'); X.btn('right', 1, 1); out.onPump = await until(() => B.hands[1].pumpSup);
  B.SG.shells = 0; B.SG.rl = 0; const spare = B.SG.spare; await wait(300);
  const back = new THREE.Vector3(0, 0, 1).applyQuaternion(m.quaternion);
  const p0 = B.hands[1].pos.clone(); for (let i = 1; i <= 8; i++) { X.right.p = toLocal(p0.clone().addScaledVector(back, 0.012 * i)); await wait(80); }
  out.pulledBack = +B.S.pump.toFixed(3);
  for (let i = 7; i >= 0; i--) { X.right.p = toLocal(p0.clone().addScaledVector(back, 0.012 * i)); await wait(80); }
  await wait(300); out.reloaded = B.SG.shells === 2 && B.SG.spare === spare - 1;
  X.btn('right', 1, 0); out.letGo = await until(() => !B.hands[1].pumpSup);
  return out;
})()

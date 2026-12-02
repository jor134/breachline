// The Breacher's sledgehammer hangs on the left hip: grab it there, put the other hand on its handle (it locks on and the head
// swings from the first hand toward the second), grip again to hang it back. The Assault's shotgun hangs in the same spot.
(async () => {
  const THREE = window.__bl.THREE, B = window.__bl, X = window.__xr, wait = ms => new Promise(r => setTimeout(r, ms)), out = {};
  const toLocal = v => { const p = v.clone(); B.rig.worldToLocal(p); return [p.x, p.y, p.z]; }, until = async (f, n = 60) => { for (let i = 0; i < n && !f(); i++) await wait(250); return !!f(); };
  B.TEST.ok = true; B.TEST.off = false; B.S.role = 'breacher';
  B.net.send({ t: 'restart', wx: 'clear' }); await until(() => B.S.phase === 'active'); await wait(1500);
  out.hung = B.slung.sledge.visible; out.shotgunHidden = !B.slung.shotgun.visible;
  const sp = B.slung.sledge.position.clone(), f = B.head.fwd.clone().setY(0).normalize(), right = new THREE.Vector3().crossVectors(f, new THREE.Vector3(0, 1, 0));
  out.onLeft = +(sp.clone().sub(B.head.pos).dot(right)).toFixed(2);
  out.headDown = +(new THREE.Vector3(0, 0, -1).applyQuaternion(B.slung.sledge.quaternion).y).toFixed(2);
  X.left.p = toLocal(sp); out.zone = await until(() => B.hands[0].zone === 'sledge'); X.btn('left', 1, 1); out.drawn = await until(() => B.S.tool === 'sledge' && B.hands[0].tools.sledge.visible && !B.slung.sledge.visible); X.btn('left', 1, 0);
  X.left.p = toLocal(B.head.pos.clone().add(new THREE.Vector3(-0.1, -0.4, -0.25))); await wait(600);
  const m = B.hands[0].tools.sledge, along = new THREE.Vector3(0, 0, -0.3).applyQuaternion(m.quaternion).add(m.position);
  X.right.p = toLocal(along); out.gripZone = await until(() => B.hands[1].zone === 'sgrip'); X.btn('right', 1, 1); out.twoHands = await until(() => B.hands[1].sledgeSup);
  X.right.p = toLocal(B.head.pos.clone().add(new THREE.Vector3(0.15, -0.2, -0.6))); await wait(600);
  const aim = new THREE.Vector3(0, 0, -1).applyQuaternion(m.quaternion), want = B.hands[1].pos.clone().sub(B.hands[0].pos).normalize(); out.aimsAtSecondHand = +aim.dot(want).toFixed(3);
  X.btn('right', 1, 0); out.letGo = await until(() => !B.hands[1].sledgeSup);
  X.btn('left', 1, 1); out.back = await until(() => B.S.tool === 'hands' && B.slung.sledge.visible); X.btn('left', 1, 0);
  return out;
})()

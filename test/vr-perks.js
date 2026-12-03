// Role gear is carried on the back: the Breacher reaches over his left shoulder for the sledgehammer, puts the other hand on its
// handle (it locks on and the head swings from the first hand toward the second), and grips again to put it back. Nothing is drawn
// on the body; the Technician's slots give the tablet (left) and the drone (right).
(async () => {
  const THREE = window.__bl.THREE, B = window.__bl, X = window.__xr, wait = ms => new Promise(r => setTimeout(r, ms)), out = {};
  const toLocal = v => { const p = v.clone(); B.rig.worldToLocal(p); return [p.x, p.y, p.z]; }, until = async (f, n = 60) => { for (let i = 0; i < n && !f(); i++) await wait(250); return !!f(); };
  B.TEST.ok = true; B.TEST.off = false; B.S.role = 'breacher';
  B.net.send({ t: 'restart', wx: 'clear' }); await until(() => B.S.phase === 'active'); await wait(2500);
  const sp = B.bodyPt(B.HOLSTER['perk:L'], new THREE.Vector3()), f = B.head.fwd.clone().setY(0).normalize(), right = new THREE.Vector3().crossVectors(f, new THREE.Vector3(0, 1, 0));
  out.slotL = B.perkSlot('L'); out.slotR = B.perkSlot('R'); out.behind = +(sp.clone().sub(B.head.pos).dot(f)).toFixed(2);
  X.left.p = toLocal(sp); out.zone = await until(() => B.hands[0].zone === 'perk:L'); X.btn('left', 1, 1); out.drawn = await until(() => B.S.tool === 'sledge' && B.hands[0].tools.sledge.visible); X.btn('left', 1, 0);
  X.left.p = toLocal(B.head.pos.clone().add(new THREE.Vector3(-0.1, -0.4, -0.25))); await wait(600);
  const m = B.hands[0].tools.sledge, along = new THREE.Vector3(0, 0, -0.3).applyQuaternion(m.quaternion).add(m.position);
  X.right.p = toLocal(along); out.gripZone = await until(() => B.hands[1].zone === 'sgrip'); X.btn('right', 1, 1); out.twoHands = await until(() => B.hands[1].sledgeSup);
  X.right.p = toLocal(B.head.pos.clone().add(new THREE.Vector3(0.15, -0.2, -0.6))); await wait(600);
  const aim = new THREE.Vector3(0, 0, -1).applyQuaternion(m.quaternion), want = B.hands[1].pos.clone().sub(B.hands[0].pos).normalize(); out.aimsAtSecondHand = +aim.dot(want).toFixed(3);
  X.btn('right', 1, 0); out.letGo = await until(() => !B.hands[1].sledgeSup);
  X.btn('left', 1, 1); out.back = await until(() => B.S.tool === 'hands'); X.btn('left', 1, 0);
  B.S.role = 'tech'; out.tech = [B.perkSlot('L'), B.perkSlot('R')];
  return out;
})()

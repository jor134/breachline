// The wrist display's button: the right index finger taps it, the display hides (the button stays where it was), tap again: back.
(async () => {
  const THREE = window.__bl.THREE, B = window.__bl, X = window.__xr, wait = ms => new Promise(r => setTimeout(r, ms)), out = {};
  const toLocal = v => { const p = v.clone(); B.rig.worldToLocal(p); return [p.x, p.y, p.z]; };
  B.S.wristOff = false; await wait(2500);
  out.shown = B.wrist.visible && B.wBtn.visible;
  const tap = async () => { const tip = new THREE.Vector3(0, -0.02, -0.09).applyQuaternion(B.hands[1].quat), at = B.wBtn.position.clone().sub(tip); X.right.p = toLocal(at); await wait(400); X.right.p = toLocal(at.clone().add(new THREE.Vector3(0.2, 0, 0.1))); await wait(900); };
  await tap(); out.hidden = !B.wrist.visible && B.wBtn.visible && B.S.wristOff;
  await tap(); out.back = B.wrist.visible && !B.S.wristOff;
  return out;
})()

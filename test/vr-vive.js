// Steam: HTC Vive wands (touchpad, no thumbstick or A/B). Thumb on the left pad walks; clicking the pad gives B at the top,
// A at the bottom and the stick click in the middle. Valve Index and Quest controllers keep their layout.
(async () => {
  const B = window.__bl, X = window.__xr, wait = ms => new Promise(r => setTimeout(r, ms)), out = {};
  const until = async (f, n = 60) => { for (let i = 0; i < n && !f(); i++) await wait(250); return !!f(); };
  B.net.send({ t: 'restart', wx: 'clear' }); await until(() => B.S.phase === 'active'); await wait(2500);
  const wand = () => ({ value: 0, pressed: false, touched: false });
  for (const h of ['left', 'right']) { X[h].pad.buttons = [wand(), wand(), wand()]; X[h].pad.axes = [0, 0]; }
  const L = X.left.pad, R = X.right.pad, start = B.rig.position.clone();
  // resting thumb at the top of the pad: walk forward
  L.buttons[2].touched = true; L.axes[1] = -0.9; await wait(800);
  out.walked = +B.rig.position.distanceTo(start).toFixed(2);
  // same spot without touching: no walking (a wand reports its last position)
  L.buttons[2].touched = false; const p2 = B.rig.position.clone(); await wait(600); out.driftWithoutTouch = +B.rig.position.distanceTo(p2).toFixed(2);
  // clicks
  const click = async (pad, y) => { pad.buttons[2].touched = true; pad.buttons[2].pressed = true; pad.axes[1] = y; await wait(150); };
  const free = async pad => { pad.buttons[2].pressed = false; pad.buttons[2].touched = false; pad.axes[1] = 0; await wait(150); };
  await click(R, -0.8); out.topIsB = B.hands[1].in.b === 1 && B.hands[1].in.a === 0; const p3 = B.rig.position.clone(); await wait(300); out.clickDoesNotWalk = B.rig.position.distanceTo(p3) < 0.01; await free(R);
  await click(R, 0.8); out.bottomIsA = B.hands[1].in.a === 1 && B.hands[1].in.b === 0; await free(R);
  await click(R, 0); out.middleIsStick = B.hands[1].in.stick === 1; await free(R);
  // back to a full controller: A/B come from their own buttons again
  for (const h of ['left', 'right']) { X[h].pad.buttons = Array.from({ length: 6 }, wand); X[h].pad.axes = [0, 0, 0, 0]; }
  X.btn('right', 4, 1); await wait(150); out.touchA = B.hands[1].in.a === 1; X.btn('right', 4, 0);
  out.ok = out.walked > 0.1 && out.driftWithoutTouch < 0.01 && out.topIsB && out.clickDoesNotWalk && out.bottomIsA && out.middleIsStick && out.touchA;
  return out;
})()

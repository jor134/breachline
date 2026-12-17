// q305: role gear in another player's hand. The ram is drawn and held in both hands; its pose against the hand as sent (propPose)
// is played on a copy of this player standing 1.2 m to the side, which must hold the ram in the same place; then the shield, the
// shotgun and the drone on that copy, and a picture of each.
(async () => {
  const THREE = window.__bl.THREE, B = window.__bl, X = window.__xr, wait = ms => new Promise(r => setTimeout(r, ms)), out = {};
  const toLocal = v => { const p = v.clone(); B.rig.worldToLocal(p); return [p.x, p.y, p.z]; }, until = async (f, n = 60) => { for (let i = 0; i < n && !f(); i++) await wait(250); return !!f(); };
  B.S.role = 'breacher';
  B.net.send({ t: 'restart', wx: 'clear' }); await until(() => B.S.phase === 'active'); await wait(2500);
  if (B.loading.intro) B.loading.intro.done = true;
  const sp = B.bodyPt(B.HOLSTER['perk:L'], new THREE.Vector3());
  X.left.p = toLocal(sp); await until(() => B.hands[0].zone === 'perk:L'); B.grab(B.hands[0], B.hands[1]);
  X.btn('left', 1, 1); out.drawn = await until(() => B.S.tool === 'sledge' && B.hands[0].tools.sledge.visible); X.btn('left', 1, 0);
  X.left.p = toLocal(B.head.pos.clone().add(new THREE.Vector3(-0.05, -0.45, -0.25))); await wait(800);
  const m = B.hands[0].tools.sledge;
  const front = new THREE.Vector3(0, 0, -0.339).applyQuaternion(m.quaternion).add(m.position);
  X.right.p = toLocal(front); await until(() => B.hands[1].zone === 'sgrip'); X.btn('right', 1, 1); out.twoHands = await until(() => B.hands[1].sledgeSup);
  X.right.p = toLocal(B.head.pos.clone().add(new THREE.Vector3(0.0, -0.42, -0.6))); await wait(800);
  const { Officer } = await import('./js/actors.js');
  const D = new THREE.Vector3(1.2, 0, 0), a7 = (p, q) => [p.x + D.x, p.y, p.z + D.z, q.x, q.y, q.z, q.w];
  const pose = () => { const l = B.handOnGun(B.hands[0]), lp = a7(l.pos, l.quat), r = B.handOnGun(B.hands[1]), rp = a7(r.pos, r.quat); return [a7(B.head.pos, B.head.quat), lp, rp]; };
  const o = new Officer('copy', new THREE.Group()); B.world.root.parent.add(o.g);
  const feed = async (pp, n = 6) => { for (let i = 0; i < n; i++) { const [h, l, r] = pose(); o.set(h, l, r, [0, 0], 0, Math.round(performance.now()), pp); await wait(60); o.tick(0.06); } await wait(1200); o.tick(0.016); };
  out.pp = B.propPose(); await feed(out.pp);
  const held = o.items[0].userData.props && o.items[0].userData.props.sledge; m.updateMatrixWorld(true);
  if (held) { held.updateMatrixWorld(true); const wp = new THREE.Vector3().setFromMatrixPosition(held.matrixWorld), lp = new THREE.Vector3().setFromMatrixPosition(m.matrixWorld).add(D);
    const wq = new THREE.Quaternion().setFromRotationMatrix(held.matrixWorld), lq = new THREE.Quaternion().setFromRotationMatrix(m.matrixWorld);
    out.ramOffBy = +wp.distanceTo(lp).toFixed(3); out.ramTurnOffDeg = +(wq.angleTo(lq) * 180 / Math.PI).toFixed(1); }
  else out.ramOffBy = 'none';
  // pictures from in front of the copy: the ram, then the other three pieces on the same pose
  const T = THREE, rr = B.renderer, W = 800, H = 800, rt = new T.WebGLRenderTarget(W, H), buf = new Uint8Array(W * H * 4), shots = {}, scene = B.world.root.parent;
  const hl = new T.HemisphereLight(0xffffff, 0x999999, 5); scene.add(hl);
  const f = B.head.fwd.clone().setY(0).normalize(), cam = new T.PerspectiveCamera(50, W / H, 0.02, 50);
  const snap = n => { const c = B.head.pos.clone().add(D).add(new T.Vector3(0, -0.5, 0)); cam.position.copy(c).addScaledVector(f, 2.2).add(new T.Vector3(0.5, 0.3, 0)); cam.lookAt(c); cam.updateMatrixWorld(true); rr.xr.enabled = false; rr.setRenderTarget(rt); rr.render(scene, cam); rr.readRenderTargetPixels(rt, 0, 0, W, H, buf); rr.setRenderTarget(null);
    const cv = document.createElement('canvas'); cv.width = W; cv.height = H; const g = cv.getContext('2d'), im = g.createImageData(W, H); for (let y = 0; y < H; y++) im.data.set(buf.subarray((H - 1 - y) * W * 4, (H - y) * W * 4), y * W * 4); g.putImageData(im, 0, 0); shots[n] = cv.toDataURL('image/jpeg', 0.85); };
  for (const mm of Object.values(B.hands[0].tools)) mm.visible = false; for (const mm of Object.values(B.hands[1].tools)) mm.visible = false;
  snap('held_ram');
  // one-hand pieces: in the right hand, a little forward of the fist
  for (const [k, n] of [[1, 'held_shield'], [2, 'held_shotgun'], [3, 'held_drone']]) { await feed([1, k, 0, 0.02, -0.08, 0, 0, 0, 1], 3); snap(n); }
  out.visible = Object.fromEntries(Object.entries(o.items[1].userData.props || {}).map(([k, v]) => [k, v.visible]));
  await feed(null, 3); out.allPutAway = Object.values(o.items[1].userData.props || {}).every(v => !v.visible) && Object.values(o.items[0].userData.props || {}).every(v => !v.visible);
  out.shots = shots; return out;
})()

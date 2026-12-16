// q295: the Breacher's breaching ram. Reach over the left shoulder and grip: the ram hangs nose-down from the rear handle in that hand.
// The other hand grips the front handle (RAM_FRONT, 0.34 m along it): both hands lock onto the handles and the ram runs from the
// first fist through the second. A thrust at a door with one hand on it does not breach.
(async () => {
  const THREE = window.__bl.THREE, B = window.__bl, X = window.__xr, wait = ms => new Promise(r => setTimeout(r, ms)), out = {};
  const toLocal = v => { const p = v.clone(); B.rig.worldToLocal(p); return [p.x, p.y, p.z]; }, until = async (f, n = 60) => { for (let i = 0; i < n && !f(); i++) await wait(250); return !!f(); };
  B.S.role = 'breacher';
  B.net.send({ t: 'restart', wx: 'clear' }); await until(() => B.S.phase === 'active'); await wait(2500);
  if (B.loading.intro) B.loading.intro.done = true;
  const sp = B.bodyPt(B.HOLSTER['perk:L'], new THREE.Vector3());
  X.left.p = toLocal(sp); out.zone = await until(() => B.hands[0].zone === 'perk:L'); B.grab(B.hands[0], B.hands[1]); // (the mock's left grip press does not reach grab() in this harness)
  X.btn('left', 1, 1); out.drawn = await until(() => B.S.tool === 'sledge' && B.hands[0].tools.sledge.visible); X.btn('left', 1, 0);
  X.left.p = toLocal(B.head.pos.clone().add(new THREE.Vector3(-0.05, -0.45, -0.25))); await wait(800);
  const m = B.hands[0].tools.sledge; m.updateMatrixWorld(true);
  out.oneHandNoseDown = +new THREE.Vector3(0, 0, -1).applyQuaternion(m.quaternion).y.toFixed(2);
  const front = new THREE.Vector3(0, 0, -0.339).applyQuaternion(m.quaternion).add(m.position);
  X.right.p = toLocal(front); out.gripZone = await until(() => B.hands[1].zone === 'sgrip'); X.btn('right', 1, 1); out.twoHands = await until(() => B.hands[1].sledgeSup);
  X.right.p = toLocal(B.head.pos.clone().add(new THREE.Vector3(0.0, -0.42, -0.6))); await wait(800);
  const aim = new THREE.Vector3(0, 0, -1).applyQuaternion(m.quaternion), want = B.hands[1].pos.clone().sub(B.hands[0].pos).normalize(); out.aimsAtSecondHand = +aim.dot(want).toFixed(3);
  out.handlesUp = +new THREE.Vector3(0, 1, 0).applyQuaternion(m.quaternion).y.toFixed(2);
  await wait(1500);
  // pictures of the two hands on the handles, from the side and from above-behind
  const T = THREE, r = B.renderer, W = 960, H = 720, rt = new T.WebGLRenderTarget(W, H), buf = new Uint8Array(W * H * 4), shots = {}, scene = B.world.root.parent;
  const hl = new T.HemisphereLight(0xffffff, 0x999999, 5); scene.add(hl); const dl = new T.DirectionalLight(0xffffff, 4); dl.position.copy(B.head.pos).add(new T.Vector3(1, 2, 1)); scene.add(dl); for (const g of Object.values(B.guns)) g.mesh.visible = false; try { B.rifleMesh.visible = false; } catch (e) { }
  const mid = m.position.clone().add(new THREE.Vector3(0, 0, -0.2).applyQuaternion(m.quaternion)), f = B.head.fwd.clone().setY(0).normalize(), rt3 = new T.Vector3().crossVectors(f, new T.Vector3(0, 1, 0));
  const cam = new T.PerspectiveCamera(45, W / H, 0.02, 50);
  for (const [n, p] of [['ram_side', mid.clone().addScaledVector(rt3, 0.55).add(new T.Vector3(0, 0.12, 0))], ['ram_top', mid.clone().addScaledVector(f, -0.35).add(new T.Vector3(0.0, 0.45, 0)).addScaledVector(rt3, 0.2)], ['ram_front', mid.clone().addScaledVector(rt3, -0.55).add(new T.Vector3(0, 0.12, 0))]]) {
    cam.position.copy(p); cam.lookAt(mid); cam.updateMatrixWorld(true); r.xr.enabled = false; r.setRenderTarget(rt); r.render(scene, cam); r.readRenderTargetPixels(rt, 0, 0, W, H, buf); r.setRenderTarget(null);
    const cv = document.createElement('canvas'); cv.width = W; cv.height = H; const g = cv.getContext('2d'), im = g.createImageData(W, H); for (let y = 0; y < H; y++) im.data.set(buf.subarray((H - 1 - y) * W * 4, (H - y) * W * 4), y * W * 4); g.putImageData(im, 0, 0); shots[n] = cv.toDataURL('image/png'); }
  out.shots = shots;
  return out;
})()

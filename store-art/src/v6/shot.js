(async () => {
  const C = window.SHOT, B = window.__bl, T = B.THREE, w = ms => new Promise(r => setTimeout(r, ms));
  B.net.send({ t: 'restart', map: C.map, tod: C.tod, wx: 'clear' }); await w(22000);
  try { B.panelAct('gfx'); } catch (e) { } await w(1500);
  const S = B.S;
  const hideF = o => { if (o) Object.defineProperty(o, 'visible', { get: () => false, set() { }, configurable: true }); };
  for (const g of Object.values(B.guns)) hideF(g.mesh); hideF(B.rifleMesh); B.hands.forEach(h => { hideF(h.mesh); hideF(h.grip); hideF(h.model); });
  try { hideF(B.panel.mesh); } catch (e) { } try { hideF(B.myBody.g); } catch (e) { }
  for (const o of S.officers.values()) hideF(o.g);
  B.camera.traverse(o => { if (o !== B.camera) hideF(o); });
  const scene = B.world.root.parent, r = B.renderer;
  const { Officer, GUN_LOD, makeRifle } = await import('./js/actors.js'); GUN_LOD.quality = true;
  const yawQ = (yaw, pitch = 0) => new T.Quaternion().setFromEuler(new T.Euler(pitch, yaw, 0, 'YXZ'));
  const P0 = new T.Vector3(...C.p0), P1 = new T.Vector3(...C.p1), T0 = new T.Vector3(...C.t0), T1 = new T.Vector3(...(C.t1 || C.t0));
  const off = new T.Vector3().subVectors(B.head.pos, B.rig.position);
  B.rig.position.set(P0.x - off.x, P0.y - 1.6, P0.z - off.z); GUN_LOD.eye.copy(P0);
  const made = [];
  for (const o of (C.off || [])) {
    const of = new Officer('x', new T.Object3D()); scene.add(of.g); made.push(of);
    const q = yawQ(o.yaw, -0.03), fw = new T.Vector3(0, 0, -1).applyQuaternion(yawQ(o.yaw)), rt = new T.Vector3(1, 0, 0).applyQuaternion(yawQ(o.yaw));
    const h = new T.Vector3(o.x, o.y + 1.66, o.z), R = h.clone().addScaledVector(fw, 0.3).addScaledVector(rt, 0.13).add(new T.Vector3(0, -0.22, 0)), L = h.clone().addScaledVector(fw, 0.58).addScaledVector(rt, -0.02).add(new T.Vector3(0, -0.25, 0));
    const gq = yawQ(o.yaw, -0.05), arr = (v, qq) => [v.x, v.y, v.z, qq.x, qq.y, qq.z, qq.w], now = performance.now();
    for (let i = 0; i < 4; i++) of.set(arr(h, q), arr(L, gq), arr(R, gq), [0, 1], false, now - 3000 + i * 60);
    of.body.setTeam && of.body.setTeam('swat');
  }
  await w(5000);
  for (const of of made) { try { const ig = of.items[1], old = ig.userData.items[1], nr = makeRifle(false, true); nr.position.copy(old.position); nr.quaternion.copy(old.quaternion); ig.remove(old); ig.add(nr); ig.userData.items[1] = nr; } catch (e) { } }
  for (let k = 0; k < 4; k++) { await w(1200); for (const of of made) { const t0 = performance.now() / 1000; for (let i = 0; i < 30; i++) of.tick(1 / 30, t0 + i / 30); } }
  for (const of of made) { const hl = []; of.g.traverse(o => { if (o.isMesh && !o.isSkinnedMesh) { let p = o, keep = false; while (p) { if (p === of.body.holder || p === of.items[1]) keep = true; p = p.parent; } if (!keep) hl.push(o); } }); hl.forEach(hideF); }
  await w(1500);
  r.setAnimationLoop(null); await w(300);
  const W = C.W || 1920, H = C.H || 1080, N = Math.round((C.len || 2.4) * 30);
  const rt = new T.WebGLRenderTarget(W, H, { samples: 4, colorSpace: T.SRGBColorSpace }); r.xr.enabled = false;
  const cam = new T.PerspectiveCamera(C.fov || 68, W / H, 0.05, 900), px = new Uint8Array(W * H * 4);
  const c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d'), id = g.createImageData(W, H);
  for (let f = 0; f < N; f++) {
    const u = f / (N - 1), e = u * u * (3 - 2 * u) * 0.35 + u * 0.65;
    cam.position.lerpVectors(P0, P1, e); cam.lookAt(new T.Vector3().lerpVectors(T0, T1, e)); cam.updateMatrixWorld(true);
    r.setRenderTarget(rt); r.render(scene, cam); r.readRenderTargetPixels(rt, 0, 0, W, H, px); r.setRenderTarget(null);
    for (let y = 0; y < H; y++) id.data.set(px.subarray((H - 1 - y) * W * 4, (H - y) * W * 4), y * W * 4); g.putImageData(id, 0, 0);
    await window.saveFrame(C.n + '_' + String(f).padStart(4, '0') + '.jpg', c.toDataURL('image/jpeg', 0.93));
  }
  return { frames: N };
})()

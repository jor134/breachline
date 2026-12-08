// Motion capture: the clips load; a suspect walking and a squad member walking are both posed from them (plantedSlidePerMetre is
// measured at the ankle, which lifts with the heel in a real step, so it is reported, not judged), a squad member's feet follow
// the recorded walk, nothing turns NaN; pictures of a suspect and an officer mid-stride for a look.
(async () => {
  const B = window.__bl, THREE = B.THREE, wait = ms => new Promise(r => setTimeout(r, ms)), out = {}, shots = {}; await wait(4000);
  const M = await import('./js/mocap.js'); await M.loadMocap(); out.loaded = M.MOCAP.ready && Object.keys(M.MOCAP.clips).length;
  const { Human, Officer } = await import('./js/actors.js');
  let scene = B.camera; while (scene.parent) scene = scene.parent; B.scene = scene;
  const root = scene, cam = new THREE.Vector3(), fwd = new THREE.Vector3(); B.camera.getWorldPosition(cam); B.camera.getWorldDirection(fwd); fwd.y = 0; fwd.normalize();
  const side = new THREE.Vector3(-fwd.z, 0, fwd.x), base = cam.clone().addScaledVector(fwd, 3); base.y = cam.y - 1.6;
  // pictures from a camera of our own, 2.6 m away at hip height, looking at the character side on
  // pictures from a camera of our own (2.6 m away, side on), drawn into an off-screen target and read back, so the headset view
  // being drawn at the same time cannot get in the way
  const shotCam = new THREE.PerspectiveCamera(40, 1.4, 0.05, 50), RT = new THREE.WebGLRenderTarget(700, 500), buf = new Uint8Array(700 * 500 * 4), cv = document.createElement('canvas'); cv.width = 700; cv.height = 500;
  const snap = (name, at) => { shotCam.position.copy(at).addScaledVector(fwd, -2.6); shotCam.position.y = at.y + 0.95; shotCam.lookAt(at.x, at.y + 0.9, at.z); shotCam.updateMatrixWorld();
    const R = B.renderer, xr = R.xr.enabled; R.xr.enabled = false; const prev = R.getRenderTarget(); R.setRenderTarget(RT); R.clear(); R.render(scene, shotCam); R.readRenderTargetPixels(RT, 0, 0, 700, 500, buf); R.setRenderTarget(prev); R.xr.enabled = xr;
    const c2 = cv.getContext('2d'), img = c2.createImageData(700, 500); for (let y = 0; y < 500; y++) img.data.set(buf.subarray((499 - y) * 2800, (500 - y) * 2800), y * 2800); c2.putImageData(img, 0, 0); shots[name] = cv.toDataURL('image/png'); };
  const h = new Human('s', 1, 998); root.add(h.g);
  for (let i = 0; i < 100 && !h.skin; i++) await wait(250); out.suspectSkin = !!h.skin; if (!h.skin) return { out };
  // walk him across the view (side on), 1.4 m/s, server updates 15 a second
  const yaw = Math.atan2(side.x, side.z); let d = -1.5; h.target(base.x + side.x * d, base.y, base.z + side.z * d, yaw, 'g', 1);
  const sk = h.skin, fpos = S => sk.gp[sk.role.foot[S]].clone().applyMatrix4(h.g.matrixWorld);
  let slide = 0, travel = 0, nan = false; const prev = {};
  for (let i = 0; i < 150; i++) { d += 1.4 / 60; if (i % 4 === 0) h.target(base.x + side.x * d, base.y, base.z + side.z * d, yaw, 'g', 1); h.update(1 / 60); h.g.updateMatrixWorld(true);
    const L = fpos('L'), R = fpos('R'); if (!Number.isFinite(L.x + R.x)) nan = true; const lo = L.y < R.y ? 'L' : 'R', p = lo === 'L' ? L : R;
    if (i > 40 && prev[lo]) { slide += Math.hypot(p.x - prev[lo].x, p.z - prev[lo].z); travel += 1.4 / 60; } prev.L = L; prev.R = R;
    if (i === 96 || i === 101 || i === 106) snap('suspect' + i, h.g.position); }
  out.suspect = { plantedSlidePerMetre: +(slide / travel).toFixed(2), nan, mocapWeight: +(h.mw || 0).toFixed(2) };
  // slide of a foot while it is on the ground (within 2 cm of the lowest it gets), per metre walked, at the suspects' speeds:
  // a real step keeps it near 0; shuffling feet slide
  out.groundSlide = {};
  for (const v of [1.0, 2.2, 2.6, 3.3]) { let gs = 0, tr = 0; const lowY = { L: 9, R: 9 }, pv = {};
    for (let i = 0; i < 240; i++) { d += v / 60; if (i % 4 === 0) h.target(base.x + side.x * d, base.y, base.z + side.z * d, yaw, 'a', 1); h.update(1 / 60); h.g.updateMatrixWorld(true);
      // per contact: how far the foot ended up from where it touched down (the net drift, so the test's own uneven stepping of
      // the body between network updates does not count)
      for (const S of ['L', 'R']) { const f = fpos(S), on = i > 120 && f.y < lowY[S] + 0.02; if (i > 60) lowY[S] = Math.min(lowY[S], f.y);
        if (on && !pv[S]) pv[S] = f; else if (on) pv[S + 'e'] = f; else if (pv[S]) { if (pv[S + 'e']) gs += Math.hypot(pv[S + 'e'].x - pv[S].x, pv[S + 'e'].z - pv[S].z); pv[S] = null; pv[S + 'e'] = null; } }
      if (i > 120) tr += v / 60; }
    out.groundSlide[v] = +(gs / tr).toFixed(2); }
  // standing still: weight goes to the idle clip
  for (let i = 0; i < 90; i++) { h.update(1 / 60); } out.suspectStill = +(h.mw || 0).toFixed(2);
  snap('suspectIdle', h.g.position);
  // shot down: a recorded death plays; the body ends on the floor (hips low), and nothing turns NaN
  h.target(h.p1.x, h.p1.y, h.p1.z, yaw, 'd', 0); out.deathClip = h.death && h.death.name;
  for (let i = 0; i < 200; i++) { h.update(1 / 60); h.g.updateMatrixWorld(true); if (i === 25 || i === 60 || i === 199) snap('death' + i, h.g.position); }
  const hy = sk.gp[sk.role.hips].clone().applyMatrix4(h.g.matrixWorld).y - h.g.position.y; out.deathHipsHeight = +hy.toFixed(2); out.deathNaN = !Number.isFinite(hy);
  root.remove(h.g);
  // a squad member (Officer) walking across the view
  const oo = new Officer('TEST', new THREE.Object3D()); root.add(oo.g); const o = oo.body; for (let i = 0; i < 100 && !o.skin; i++) await wait(250); out.officerSkin = !!o.skin;
  const head = new THREE.Vector3(), hq = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), yaw + Math.PI); let e = -1.5; const feetY = base.y;
  for (let i = 0; i < 120; i++) { e += 1.4 / 60; head.set(base.x + side.x * e, base.y + 1.7, base.z + side.z * e); o.lastT = performance.now() - 1000 / 60; o.update(head, yaw, [null, null], feetY, hq, {}); oo.g.updateMatrixWorld(true);
    if (i === 90 || i === 95) snap('officer' + i, new THREE.Vector3(head.x, feetY, head.z));
    if (i > 60) for (const S of ['L', 'R']) { const sk2 = o.skin, fi = sk2.role.foot[S], ti = sk2.par.indexOf(fi), dd = sk2.gp[ti].clone().sub(sk2.gp[fi]); (out['fh' + S] = out['fh' + S] || []).push(Math.round(Math.atan2(dd.x, dd.z) * 180 / Math.PI)); } }
  out.officer = { mocap: !!o.G.mocap, nan: !Number.isFinite(o.skin.gp[o.skin.role.foot.L].x) };
  // the officer goes down (no feet height = lying): a recorded death, then revived: back on his feet
  for (let i = 0; i < 150; i++) { o.lastT = performance.now() - 1000 / 60; o.update(head, yaw, [null, null], NaN, hq, { down: true }); oo.g.updateMatrixWorld(true); if (i === 30 || i === 149) snap('odeath' + i, new THREE.Vector3(head.x, feetY, head.z)); }
  const ohy = o.skin.gp[o.skin.role.hips].clone().applyMatrix4(o.holder.matrixWorld).y - feetY; out.officerDownHips = +ohy.toFixed(2); out.officerDeath = o.G.dead && o.G.dead.name;
  for (let i = 0; i < 90; i++) { o.lastT = performance.now() - 1000 / 60; o.update(head, yaw, [null, null], feetY, hq, {}); }
  out.officerUpAgain = !o.G.dead;
  root.remove(oo.g);
  out.ok = out.loaded > 40 && out.suspectSkin && out.suspect.mocapWeight > 0.95 && Object.values(out.groundSlide).every(x => x < 0.25) && !out.suspect.nan && out.suspectStill < 0.1 && out.officer.mocap && !out.officer.nan && !!out.deathClip && out.deathHipsHeight < 0.4 && !out.deathNaN && !!out.officerDeath && out.officerDownHips < 0.45 && out.officerUpAgain;
  return { out, shots };
})()

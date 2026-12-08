// Hostages on their Mixamo rigs (q207): all seven civilians load and rig; the hostage clips load; pictures of a hostage waiting
// (despair), waving for help with an officer near, kneeling hands up, held as a shield, and executed; nothing turns NaN; and the
// roster pick reaches all seven people.
(async () => { const OUT = {}; return Promise.race([new Promise(r => setTimeout(() => r({ out: Object.assign({ timedOut: true }, OUT) }), 150000)), (async () => {
  const B = window.__bl, THREE = B.THREE, wait = ms => new Promise(r => setTimeout(r, ms)), out = OUT, shots = {}; await wait(4000);
  const M = await import('./js/mocap.js'); await M.loadMocap(); out.step = 'mocap'; out.clips = ['h_taken', 'h_die_exec', 'h_die_kick', 'h_defeat', 'h_hit', 'h_wave_hurt', 'h_wave'].filter(k => M.MOCAP.clips[k]).length;
  const { Human, NEAR } = await import('./js/actors.js'); const C = await import('./js/chars.js'); C.setCivMap('terminal');
  const seen = new Set(); for (let id = 101; id < 140; id++) for (let v = 0; v < 4; v++) seen.add(C.civIndex(id, v)); out.rosterPeople = seen.size;
  out.firstSeven = [101, 102, 103, 104, 105, 106, 107].map(id => C.CIV_FILES[C.civIndex(id, 1)]);
  let scene = B.camera; while (scene.parent) scene = scene.parent;
  const cam = new THREE.Vector3(), fwd = new THREE.Vector3(); B.camera.getWorldPosition(cam); B.camera.getWorldDirection(fwd); fwd.y = 0; fwd.normalize();
  const side = new THREE.Vector3(-fwd.z, 0, fwd.x), base = cam.clone().addScaledVector(fwd, 3); base.y = cam.y - 1.6;
  const shotCam = new THREE.PerspectiveCamera(40, 1.4, 0.05, 50), RT = new THREE.WebGLRenderTarget(700, 500), buf = new Uint8Array(700 * 500 * 4), cv = document.createElement('canvas'); cv.width = 700; cv.height = 500;
  const snap = (name, at, face = 1) => { shotCam.position.copy(at).addScaledVector(fwd, -1.5 * face).addScaledVector(side, 1.1); shotCam.position.y = at.y + 1.2; shotCam.lookAt(at.x, at.y + 0.8, at.z); shotCam.updateMatrixWorld();
    const R = B.renderer, xr = R.xr.enabled; R.xr.enabled = false; const prev = R.getRenderTarget(); R.setRenderTarget(RT); R.clear(); R.render(scene, shotCam); R.readRenderTargetPixels(RT, 0, 0, 700, 500, buf); R.setRenderTarget(prev); R.xr.enabled = xr;
    const c2 = cv.getContext('2d'), img = c2.createImageData(700, 500); for (let y = 0; y < 500; y++) img.data.set(buf.subarray((499 - y) * 2800, (500 - y) * 2800), y * 2800); c2.putImageData(img, 0, 0); shots[name] = cv.toDataURL('image/png'); };
  // all seven, side by side, each in a different state
  const states = ['w', 'w', 'y', 'x', 'u', 'w', 'd'], hs = [];
  for (let k = 0; k < 7; k++) { const h = new Human('c', 1, 107 + k); scene.add(h.g); hs.push(h); }
  out.step = 'loading'; for (let i = 0; i < 160 && hs.some(h => !h.skin); i++) await wait(250); out.step = 'loaded';
  out.people = hs.map(h => h.skin && h.skin.tpl.name);
  out.step = 'posing'; out.skins = hs.filter(h => h.skin).length;
  const at = k => base.clone().addScaledVector(side, (k - 3) * 1.1);
  const yaw = Math.atan2(-fwd.x, -fwd.z);
  hs.forEach((h, k) => { const p = at(k); h.target(p.x, p.y, p.z, yaw, 'w', 0); });
  for (let f = 0; f < 30; f++) hs.forEach(h => h.update(1 / 30));
  hs.forEach((h, k) => { const p = at(k); h.target(p.x, p.y, p.z, yaw, states[k], 0); });
  // an officer close to the first two: they wave
  NEAR.length = 0; NEAR.push(at(0).add(new THREE.Vector3(0, 1.6, 0)).addScaledVector(fwd, -2));
  for (let f = 0; f < 90; f++) hs.forEach(h => h.update(1 / 30)); out.step = 'snaps';
  out.layers = hs.map(h => h.lay || '-'); out.full = hs.map(h => (h.full && h.full.name) || (h.death && h.death.name) || '-');
  { const h = hs[2], sk = h.skin, r = sk.role, wp = i => { const v = new THREE.Vector3(); sk.bones[i].getWorldPosition(v); return [v.x, v.y, v.z].map(x => +(x - 0).toFixed(2)); };
    out.dbg = { st: h.st, kl: +h.cur.kl.toFixed(2), drop: +h.cur.drop.toFixed(2), knee: +h.legs[0].knee.rotation.x.toFixed(2), gY: +h.g.position.y.toFixed(2), hips: wp(r.hips), knee: wp(r.shin.L), foot: wp(r.foot.L), head: wp(r.head), hipsOff: sk.hipsOff.toArray().map(x => +x.toFixed(2)), wrapS: sk.wrap.scale.x, y0: sk.wrap.position.y }; }
  let nan = 0; hs.forEach(h => h.skin && h.skin.bones.forEach(b => { if (!Number.isFinite(b.quaternion.x) || !Number.isFinite(b.position.y)) nan++; })); out.nan = nan;
  shotCam.fov = 75; snap('hostages_all', base.clone()); shotCam.fov = 40;
  // close-ups
  for (const [k, nm] of [[0, 'wave'], [2, 'handsup'], [3, 'shield'], [5, 'despair'], [6, 'dead']]) { shotCam.fov = 42; snap('hostage_' + nm, at(k)); }
  // hands-up chest check: the old guessed weights pulled the chest out; compare chest width with arms up to the rest pose
  return { out, shots };
})()]); })()

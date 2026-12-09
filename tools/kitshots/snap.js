// Pictures of the squad's gear for the boards (q217): each piece as the game draws it, on a clear background, 320 x 320. Run by
// tools/kitshots/run.py in the game page (full models, not ?lite), which saves them to public/img/kit/<name>.png.
(async () => {
  const B = window.__bl, wait = ms => new Promise(r => setTimeout(r, ms)), A = await import('./js/actors.js'), THREE = (await import('./vendor/three.module.min.js'));
  await wait(16000);
  const R = B.renderer, W = 320, rt = new THREE.WebGLRenderTarget(W, W, { samples: 4, colorSpace: THREE.SRGBColorSpace }), buf = new Uint8Array(W * W * 4), out = {};
  const shot = (name, obj, dir = [0.9, 0.45, 1], up = null) => {
    const sc = new THREE.Scene(); sc.add(new THREE.HemisphereLight(0xffffff, 0x556070, 2.4)); const dl = new THREE.DirectionalLight(0xffffff, 2.6); dl.position.set(2, 3, 2.5); sc.add(dl); const fl = new THREE.DirectionalLight(0xbfd4ff, 1.2); fl.position.set(-3, 1, -1); sc.add(fl);
    const o = obj.clone(true); o.position.set(0, 0, 0); if (up) o.quaternion.setFromEuler(new THREE.Euler(...up)); else o.quaternion.identity(); o.visible = true; sc.add(o); o.updateMatrixWorld(true);
    // framed on what shows (a gun carries its hidden muzzle flash and laser)
    const bb = new THREE.Box3(); o.traverse(q => { let v = true; for (let a = q; a && a !== sc; a = a.parent) v = v && a.visible; if (q.isMesh && v) bb.union(new THREE.Box3().setFromObject(q, true)); }); const c = bb.getCenter(new THREE.Vector3()), r = bb.getSize(new THREE.Vector3()).length() / 2;
    const cam = new THREE.PerspectiveCamera(30, 1, 0.01, 50); cam.layers.enableAll(); const d = new THREE.Vector3(...dir).normalize(); cam.position.copy(c).addScaledVector(d, r / Math.sin(15 * Math.PI / 180) * 1.02); cam.lookAt(c);
    const xr = R.xr.enabled; R.xr.enabled = false; R.setRenderTarget(rt); R.setClearColor(0x000000, 0); R.clear(); R.render(sc, cam); R.readRenderTargetPixels(rt, 0, 0, W, W, buf); R.setRenderTarget(null); R.xr.enabled = xr;
    const cv = document.createElement('canvas'); cv.width = cv.height = W; const g = cv.getContext('2d'), im = g.createImageData(W, W); for (let y = 0; y < W; y++) im.data.set(buf.subarray((W - 1 - y) * W * 4, (W - y) * W * 4), y * W * 4); g.putImageData(im, 0, 0);
    out[name] = cv.toDataURL('image/png');
  };
  const h = B.hands[0], deg = Math.PI / 180;
  shot('rifle', B.guns.rifle.mesh, [1, 0.25, 0.05]);
  A.setSuppressor(false); shot('pistol', B.guns.pistol.mesh, [1, 0.25, 0.1]);
  A.setSuppressor(true); shot('suppressor', B.guns.pistol.mesh, [1, 0.25, 0.1]); A.setSuppressor(false);   // the suppressor goes on the sidearm
  for (const k of ['flash', 'smoke']) shot(k, h.nades[k], [1, 0.35, 0.6]);
  for (const k of ['sledge', 'shotgun', 'shield', 'drone']) shot(k, h.tools[k], k === 'shield' ? [0.3, 0.2, -1] : k === 'drone' ? [0.8, 0.9, 1] : [1, 0.3, 0.2]);
  return { out };
})()

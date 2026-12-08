// The crowd (q208): every person loads and is baked into a bone texture, the dancers are drawn in the shader-skinned instanced
// meshes, near and far sorted, and pictures of a few rows of dancers and the DJ at two moments for a look.
(async () => {
  const B = window.__bl, THREE = B.THREE, wait = ms => new Promise(r => setTimeout(r, ms)), out = {}, shots = {}; await wait(4000);
  const { makeDancers } = await import('./js/maps/club-crowd.js');
  let scene = B.camera; while (scene.parent) scene = scene.parent;
  const cam = new THREE.Vector3(), fwd = new THREE.Vector3(); B.camera.getWorldPosition(cam); B.camera.getWorldDirection(fwd); fwd.y = 0; fwd.normalize();
  const side = new THREE.Vector3(-fwd.z, 0, fwd.x), base = cam.clone().addScaledVector(fwd, 4); base.y = cam.y - 1.6;
  const face = Math.atan2(-fwd.x, -fwd.z), list = [];
  for (let r = 0; r < 4; r++) for (let c = 0; c < 7; c++) { const p = base.clone().addScaledVector(side, (c - 3) * 0.9).addScaledVector(fwd, r * 1.2); list.push([p.x, p.z, face, 0]); }
  const djp = base.clone().addScaledVector(fwd, 6);
  const root = new THREE.Group(); scene.add(root);
  const t0 = performance.now(); const C = makeDancers(root, { dancers: list, dj: { x: djp.x, z: djp.z, face }, djY: base.y + 0.6, H: 0, only: (location.hash.slice(1) || undefined) });
  await C.load(); out.loadMs = Math.round(performance.now() - t0); out.ready = C.ready; out.people = C.people.length;
  out.texRows = C.people.map(P => P.B.tex.image.height); out.texW = C.people.map(P => P.B.tex.image.width);
  for (const P of C.people) for (const d of P.list) d.m4.elements[13] = base.y;
  const shotCam = new THREE.PerspectiveCamera(55, 1.4, 0.05, 80), RT = new THREE.WebGLRenderTarget(840, 600), buf = new Uint8Array(840 * 600 * 4), cv = document.createElement('canvas'); cv.width = 840; cv.height = 600;
  const snap = name => { shotCam.position.copy(base).addScaledVector(fwd, -2.2); shotCam.position.y = base.y + 1.7; shotCam.lookAt(base.x + fwd.x * 3, base.y + 1.0, base.z + fwd.z * 3); shotCam.updateMatrixWorld();
    const R = B.renderer, xr = R.xr.enabled; R.xr.enabled = false; const prev = R.getRenderTarget(); R.setRenderTarget(RT); R.clear(); R.render(scene, shotCam); R.readRenderTargetPixels(RT, 0, 0, 840, 600, buf); R.setRenderTarget(prev); R.xr.enabled = xr;
    const c2 = cv.getContext('2d'), img = c2.createImageData(840, 600); for (let y = 0; y < 600; y++) img.data.set(buf.subarray((599 - y) * 3360, (600 - y) * 3360), y * 3360); c2.putImageData(img, 0, 0); shots[name] = cv.toDataURL('image/png'); };
  const head = { x: base.x, z: base.z };
  C.tick(0.2, head); snap('crowd_a');
  C.tick(1.3, head); C.tick(0.2, head); snap('crowd_b');
  out.counts = C.people.map(P => [P.hi && P.hi.count, P.lo && P.lo.count]);
  const gl = B.renderer.getContext(); out.glErr = gl.getError();
  return { out, shots };
})()

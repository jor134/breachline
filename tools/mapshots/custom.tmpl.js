(async () => { const B = window.__bl, THREE = B.THREE, wait = ms => new Promise(r => setTimeout(r, ms)), shots = {};
  const MAP = '__MAP__', TOD = '__TOD__', VIEWS = __VIEWS__;
  await wait(2500); B.net.send({ t: 'restart', wx: 'clear', map: MAP, ...(TOD ? { tod: TOD } : {}) });
  for (let i = 0; i < 80 && !(B.M && B.M.id === MAP); i++) await wait(250);
  await wait(__WAIT__); try { localStorage.setItem('ych_gfx', 'quality'); B.panelAct('gfx'); } catch (e) { } await wait(1500);
  let scene = B.camera; while (scene.parent) scene = scene.parent; B.rig.visible = false;
  const W = 1280, H = 720, cam = new THREE.PerspectiveCamera(62, W / H, 0.05, 600), RT = new THREE.WebGLRenderTarget(W, H, { samples: 4 }), buf = new Uint8Array(W * H * 4), cv = document.createElement('canvas'); cv.width = W; cv.height = H; RT.texture.colorSpace = THREE.SRGBColorSpace;
  const L = B.level;
  for (const v of VIEWS) { const [name, p, t, fov, exp, floorY, burst] = v; const gy = floorY ?? (L.groundY ? L.groundY(p[0], p[2], p[1]) : p[1] - 1.6);
    // the player stands 3 m behind the camera, so his own body is out of the picture
    { const dx = p[0] - t[0], dz = p[2] - t[2], dl = Math.hypot(dx, dz) || 1, bx = p[0] + dx / dl * 3, bz = p[2] + dz / dl * 3, by = L.groundY ? L.groundY(bx, bz, p[1]) : NaN; B.rig.position.set(bx, Number.isFinite(by) ? by : (Number.isFinite(gy) ? gy : p[1] - 1.6), bz); }
    try { if (B.myBody) (B.myBody.g || B.myBody).visible = false; } catch (e) { } await wait(1200);
    for (let bi = 0; bi < (burst || 1); bi++) { if (bi) await wait(350);
    cam.layers.enableAll(); cam.fov = fov || 62; cam.updateProjectionMatrix(); cam.position.set(...p); cam.lookAt(...t); cam.updateMatrixWorld();
    const R = B.renderer, xr = R.xr.enabled, e0 = R.toneMappingExposure; R.toneMappingExposure = e0 * (exp || 1); R.xr.enabled = false; const prev = R.getRenderTarget(); R.setRenderTarget(RT); R.clear(); R.render(scene, cam); R.readRenderTargetPixels(RT, 0, 0, W, H, buf); R.setRenderTarget(prev); R.xr.enabled = xr; R.toneMappingExposure = e0;
    const c2 = cv.getContext('2d'), img = c2.createImageData(W, H); for (let y = 0; y < H; y++) img.data.set(buf.subarray((H - 1 - y) * W * 4, (H - y) * W * 4), y * W * 4); c2.putImageData(img, 0, 0); shots[MAP + '_c_' + name + (burst ? '_' + bi : '')] = cv.toDataURL('image/jpeg', 0.9); } }
  return { shots }; })()

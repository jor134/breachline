// Mission pictures: three on the welcome menu's news, and the picked mission's framed picture beside the board on its options page.
(async () => { const B = window.__bl, THREE = B.THREE, P = B.panel, wait = ms => new Promise(r => setTimeout(r, ms)), out = {}, shots = {}; await wait(3000);
  B.S.panel = null; B.S.bstep = 'menu'; B.S.net = 'online'; B.showLobbyPanel(); await wait(1500); B.showLobbyPanel(); await wait(300);
  shots.menu = P.c.toDataURL('image/jpeg', 0.9); out.photoOnMenu = P.photo.visible;
  B.S.nextMap = 'casino'; B.S.bstep = 'opts'; B.showLobbyPanel(); await wait(1500); B.showLobbyPanel(); await wait(300);
  out.photoOnOpts = P.photo.visible; out.photoId = P.photoId;
  let scene = B.camera; while (scene.parent) scene = scene.parent; B.rig.visible = false;
  const W = 1280, H = 720, cam = new THREE.PerspectiveCamera(70, W / H, 0.05, 100), RT = new THREE.WebGLRenderTarget(W, H), buf = new Uint8Array(W * H * 4), cv = document.createElement('canvas'); cv.width = W; cv.height = H; RT.texture.colorSpace = THREE.SRGBColorSpace;
  const pp = P.mesh.position, n = new THREE.Vector3(0, 0, 1).applyQuaternion(P.mesh.quaternion); cam.layers.enableAll(); cam.position.copy(pp).addScaledVector(n, 3.4); cam.position.y = pp.y; cam.lookAt(pp.x, pp.y, pp.z); cam.updateMatrixWorld();
  const R = B.renderer, xr = R.xr.enabled; R.xr.enabled = false; const prev = R.getRenderTarget(); R.setRenderTarget(RT); R.clear(); R.render(scene, cam); R.readRenderTargetPixels(RT, 0, 0, W, H, buf); R.setRenderTarget(prev); R.xr.enabled = xr;
  const c2 = cv.getContext('2d'), img = c2.createImageData(W, H); for (let y = 0; y < H; y++) img.data.set(buf.subarray((H - 1 - y) * W * 4, (H - y) * W * 4), y * W * 4); c2.putImageData(img, 0, 0); shots.wall = cv.toDataURL('image/jpeg', 0.9);
  B.S.bstep = 'maps'; B.showLobbyPanel(); await wait(200); out.photoGoneOnMap = !P.photo.visible;
  out.ok = !out.photoOnMenu && out.photoOnOpts && out.photoGoneOnMap;
  return { out, shots }; })()

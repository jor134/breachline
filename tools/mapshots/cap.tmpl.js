// money-shot candidates for one map: corners of its biggest rooms (eye height and high), and a few views of the building from outside
(async () => { const B = window.__bl, THREE = B.THREE, wait = ms => new Promise(r => setTimeout(r, ms)), shots = {}, info = {};
  const MAP = '__MAP__', TOD = '__TOD__', ROOMS = __ROOMS__, EXT = __EXT__;
  await wait(2500); B.net.send({ t: 'restart', wx: 'clear', map: MAP, ...(TOD ? { tod: TOD } : {}) });
  for (let i = 0; i < 80 && !(B.M && B.M.id === MAP); i++) await wait(250);
  await wait(20000); try { localStorage.setItem('ych_gfx', 'quality'); B.panelAct('gfx'); } catch (e) { } await wait(1500);
  let scene = B.camera; while (scene.parent) scene = scene.parent; B.rig.visible = false;
  const W = 1280, H = 720, cam = new THREE.PerspectiveCamera(62, W / H, 0.05, 400), RT = new THREE.WebGLRenderTarget(W, H, { samples: 4 }), buf = new Uint8Array(W * H * 4), cv = document.createElement('canvas'); cv.width = W; cv.height = H; RT.texture.colorSpace = THREE.SRGBColorSpace;
  const snap = async (name, p, t, fy0) => { B.rig.position.set(p[0], fy0 ?? (p[1] - 1.6), p[2]); await wait(900); cam.position.set(...p); cam.lookAt(...t); cam.updateMatrixWorld(); const R = B.renderer, xr = R.xr.enabled; R.xr.enabled = false; const prev = R.getRenderTarget(); R.setRenderTarget(RT); R.clear(); R.render(scene, cam); R.readRenderTargetPixels(RT, 0, 0, W, H, buf); R.setRenderTarget(prev); R.xr.enabled = xr;
    const c2 = cv.getContext('2d'), img = c2.createImageData(W, H); for (let y = 0; y < H; y++) img.data.set(buf.subarray((H - 1 - y) * W * 4, (H - y) * W * 4), y * W * 4); c2.putImageData(img, 0, 0); shots[name] = cv.toDataURL('image/jpeg', 0.88); };
  const M = B.M, L = B.level, FH = M.H || 3.2;
  const fy = (f, x, z) => { const g = L.groundY ? L.groundY(x, z, f * FH + 0.5) : NaN; return Number.isFinite(g) ? g : f * FH; };
  let k = 0;
  for (const r of ROOMS) { const [f, nm, x0, z0, x1, z1] = r, cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, y = fy(f, cx, cz), i = 0.6;
    const corners = [[x0 + i, z0 + i, x1 - i, z1 - i], [x1 - i, z1 - i, x0 + i, z0 + i], [x0 + i, z1 - i, x1 - i, z0 + i], [x1 - i, z0 + i, x0 + i, z1 - i]];
    for (let c = 0; c < 4; c++) { const [ax, az, bx, bz] = corners[c], hi = c % 2 ? 2.5 : 1.6; await snap(MAP + '_' + (k++) + '_' + nm.replace(/[^A-Za-z]/g, '').slice(0, 12) + (hi > 2 ? 'Hi' : ''), [ax, y + hi, az], [cx * 0.6 + bx * 0.4, y + 1.1, cz * 0.6 + bz * 0.4], y); }
  }
  for (const [n, p, t] of EXT) { const gy = L.terrainY ? L.terrainY(p[0], p[2]) : 0; await snap(MAP + '_' + (k++) + '_ext' + n, [p[0], (Number.isFinite(gy) ? gy : 0) + p[1], p[2]], t, Number.isFinite(gy) ? gy : 0); }
  info.n = k; return { info, shots }; })()

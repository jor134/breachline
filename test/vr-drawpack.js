// q312: the same moment drawn the plain way and with everything drawpack.js does (grouped draws, small far things left out, see-through
// surfaces in one pass), from many places: pixels that differ, and the draws saved.
(async () => {
  const B = window.__bl, T = B.THREE, wait = ms => new Promise(r => setTimeout(r, ms)), out = {}, map = window.__MAP || 'villa';
  B.net.send({ t: 'restart', map, wx: 'clear' }); await wait(26000); if (B.loading.intro) B.loading.intro.done = true;
  const rr = B.renderer, scene = B.world.root.parent, W = 320, H = 320, rt = new T.WebGLRenderTarget(W, H), a = new Uint8Array(W * H * 4), b = new Uint8Array(W * H * 4), cam = new T.PerspectiveCamera(95, 1, 0.05, 700);
  B.packTick(true); out.lvl = B.level.id; out.stats = { ...B.packStats }; rr.xr.enabled = false; rr.info.autoReset = false; scene.updateMatrixWorld(true);
  const packs = scene.children.filter(o => o.name === 'pack'), srcs = []; scene.traverse(o => { if (o.isMesh && o.layers.mask === (1 << 30)) srcs.push(o); }); out.packs = packs.map(p => p.count + '/' + (p.geometry.type) + (p.material.type)); out.srcs = srcs.length;
  const dbl = []; scene.traverse(o => { for (const m of [].concat(o.material || [])) if (m.forceSinglePass && m.transparent && m.side === T.DoubleSide && !dbl.includes(m)) dbl.push(m); });
  const draw = buf => { rr.shadowMap.needsUpdate = false; rr.setRenderTarget(rt); rr.info.reset(); rr.render(scene, cam); const r = rr.info.render.calls; rr.readRenderTargetPixels(rt, 0, 0, W, H, buf); rr.setRenderTarget(null); return r; };
  let seed = 11; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647, L = B.world.map && B.world.map.YARD || { x0: 0, x1: 24, z0: -4, z1: 36 };
  const pts = map === 'villa' ? [[3.1, -1.4, 35.3, 12, 0, 12], [11.5, 1.6, 24, 11.5, 1.5, 10], [7, 1.6, 13, 7, 1.4, 7], [15.4, 1.6, 12.5, 3, 1.2, 9], [13.9, 4.9, 9, 4, 4.5, 9], [12, -1.6, 11.9, 4, -1.8, 12], [8, 1.6, 2, 10, 1.4, 12]] : [];
  const D = B.world.doors; for (let i = 0; i < (window.__N || 26); i++) { const d = D[Math.floor(rnd() * D.length)].g.position, y = d.y + (d.y > 2 ? 0 : 0) + 1.5, th = rnd() * 6.283, r = 1 + rnd() * 5; pts.push([d.x + Math.cos(th) * r, y, d.z + Math.sin(th) * r, d.x + rnd() - 0.5, y - 0.4, d.z + rnd() - 0.5]); }
  let c0 = 0, c1 = 0; out.diff = []; out.first = []; const tm = performance.now(); let worst = 0;
  for (const p of pts) { if (performance.now() - tm > 60000) break; cam.position.set(p[0], p[1], p[2]); cam.lookAt(p[3], p[4], p[5]); cam.updateMatrixWorld(true);
    B.packSync(null); for (const o of srcs) o.layers.set(0); for (const q of packs) q.visible = false; for (const m of dbl) { m.forceSinglePass = false; m.needsUpdate = true; } const n0 = draw(a);
    for (const o of srcs) o.layers.set(30); for (const m of dbl) { m.forceSinglePass = true; m.needsUpdate = true; } B.packSync(cam.position); const n1 = draw(b); B.packShow();
    let d = 0, mx = 0; for (let i = 0; i < a.length; i++) { const e = Math.abs(a[i] - b[i]); if (e > 6) d++; if (e > mx) mx = e; } if (d) { out.diff.push(d + ' (max ' + mx + ') at ' + p.slice(0, 3).map(v => v.toFixed(1))); if (d > worst) { worst = d; const pic = (buf) => { const c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d'), im = g.createImageData(W, H); for (let y = 0; y < H; y++) im.data.set(buf.subarray((H - 1 - y) * W * 4, (H - y) * W * 4), y * W * 4); g.putImageData(im, 0, 0); return c.toDataURL('image/png'); }; out.shots = { dp0: pic(a), dp1: pic(b) }; } }
    c0 += n0; c1 += n1; out.views = (out.views || 0) + 1; if (out.first.length < 7) out.first.push(n0 + ' -> ' + n1); }
  out.meanDraws = [c0, c1].map(v => Math.round(v / out.views)); return out;
})()

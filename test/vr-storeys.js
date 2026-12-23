// q311: the villa drawn with and without the floor test (storeys.js) from many places at the same moment: every pixel must be the
// same, and the triangles and draws it saves are reported.
(async () => {
  const B = window.__bl, T = B.THREE, wait = ms => new Promise(r => setTimeout(r, ms)), out = { shots: {} };
  B.net.send({ t: 'restart', map: 'villa', wx: 'clear' }); await wait(26000);
  const rr = B.renderer, scene = B.world.root.parent, W = 256, H = 256, rt = new T.WebGLRenderTarget(W, H), a = new Uint8Array(W * H * 4), b = new Uint8Array(W * H * 4), cam = new T.PerspectiveCamera(95, 1, 0.05, 700);
  out.lvl = B.level.id; rr.xr.enabled = false; rr.info.autoReset = false; rr.shadowMap.needsUpdate = false; scene.updateMatrixWorld(true);
  let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const draw = buf => { rr.shadowMap.needsUpdate = false; rr.setRenderTarget(rt); rr.info.reset(); rr.render(scene, cam); const r = [rr.info.render.calls, rr.info.render.triangles]; rr.readRenderTargetPixels(rt, 0, 0, W, H, buf); rr.setRenderTarget(null); return r; };
  const NAMED = { street: [3.1, -1.4, 35.3, 12, 0, 12], front: [11.5, 1.6, 24, 11.5, 1.5, 10], living: [7, 1.6, 13, 7, 1.4, 7], kitchen: [15.4, 1.6, 12.5, 3, 1.2, 9], bedroom: [13.9, 4.9, 9, 4, 4.5, 9], basement: [12, -1.6, 11.9, 4, -1.8, 12], stair: [14, 1.7, 13, 14, -1, 18], poolside: [8, 1.6, 2, 10, 1.4, 12] };
  const pts = Object.entries(NAMED).map(([n, p]) => [n, p]); const N = window.__N || 64;
  for (let i = 0; i < N; i++) { const f = i % 5, x = 1 + rnd() * 24, z = 0 + rnd() * 21, y = [-1.6, 1.6, 1.6, 4.9, 1][f] + (rnd() - 0.5) * 0.8, th = rnd() * 6.283; pts.push(['r' + i, [f === 4 ? -12 + rnd() * 50 : x, f === 4 ? rnd() * 8 - 2 : y, f === 4 ? 24 + rnd() * 14 : z, 0, 0, 0, th, (rnd() - 0.5) * 1.6]]); }
  out.diff = []; out.named = {}; let c0 = 0, c1 = 0, t0 = 0, t1 = 0; const tm = performance.now();
  for (const [n, p] of pts) {
    if (performance.now() - tm > 62000) { out.stopped = n; break; }
    cam.position.set(p[0], p[1], p[2]); if (p.length > 6) cam.rotation.set(p[7], p[6], 0, 'YXZ'); else cam.lookAt(p[3], p[4], p[5]); cam.updateMatrixWorld(true);
    const r0 = draw(a); B.storeysHide(cam.position, B.storeyPeople(), B.S.bombs.map(q => q.g)); const st = B.storeyStats.fixed + ' pieces, ' + B.storeyStats.people + ' people'; const r1 = draw(b); B.storeysShow();
    let d = 0; for (let i = 0; i < a.length; i++) if (Math.abs(a[i] - b[i]) > 3) d++; if (d) out.diff.push(n + ' ' + d + ' at ' + p.slice(0, 3).map(v => v.toFixed(1)));
    c0 += r0[0]; c1 += r1[0]; t0 += r0[1]; t1 += r1[1]; out.views = (out.views || 0) + 1; if (NAMED[n]) out.named[n] = r0.join('c/') + ' -> ' + r1.join('c/') + ' (' + st + ')';
  }
  // and each person followed closely: seen from 2.5 m on his own storey he must never be left out; from the storey above, usually
  out.near = [0, 0]; for (const q of B.storeyPeople().slice()) { if (!q.g.visible) continue; for (let k = 0; k < 6; k++) { const e = new T.Vector3(q.p.x + 2.5 * Math.cos(k), q.p.y + q.y + 1.6, q.p.z + 2.5 * Math.sin(k)); B.storeysHide(e, [{ ...q }], []); if (!q.g.visible) out.near[0]++; out.near[1]++; B.storeysShow(); } }
  out.officers = [...B.S.officers.values()].map(o => o.head.position.toArray().map(v => +v.toFixed(1)).join(','));
  out.meanDraws = [c0, c1].map(v => Math.round(v / out.views)); out.meanTris = [t0, t1].map(v => Math.round(v / out.views)); out.people = B.S.actors.size + B.S.officers.size; out.stillHidden = B.storeyPeople().filter(q => q.g.visible === false).length; return out;
})()

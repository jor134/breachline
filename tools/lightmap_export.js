// Run inside the game by test/vr.py (see tools/lightmap_bake.sh): the still, solid geometry of a map as world triangles.
// Left out: doors, people, anything see-through or unlit, and anything the game animates (userData.noMerge).
(async () => {
  const MAP = '__MAP__', B = window.__bl, T = B.THREE, wait = ms => new Promise(r => setTimeout(r, ms));
  B.net.send({ t: 'restart', map: MAP, wx: 'clear', tod: 'day' }); await wait(__WAIT__);
  const root = B.world.root, skip = new Set(); root.updateMatrixWorld(true);
  for (const d of B.world.doors) for (const o of [d.g, d.g2, d.lock, d.trap]) if (o) skip.add(o);
  const out = [], a = new T.Vector3(), m4 = new T.Matrix4(), names = {}, R = __RANGE__;
  const walk = o => {
    if (skip.has(o) || o.userData.noMerge || o.name === 'dancers') return;
    const mt = o.material && !Array.isArray(o.material) ? o.material : null;
    if (o.isMesh && !o.isSkinnedMesh && mt && !mt.isMeshBasicMaterial && !mt.isShaderMaterial && !mt.transparent && mt.colorWrite !== false && mt.opacity >= 1) {
      const g = o.geometry, p = g.attributes.position, ix = g.index, n = ix ? ix.count : p.count, c = o.isInstancedMesh ? o.count : 1; let k = 0;
      for (let i = 0; i < c; i++) {
        m4.copy(o.matrixWorld); if (o.isInstancedMesh) { const im = new T.Matrix4(); o.getMatrixAt(i, im); m4.multiply(im); }
        for (let t = 0; t + 2 < n; t += 3) {
          const q = []; let lx = 1e9, hx = -1e9, lz = 1e9, hz = -1e9;
          for (let j = 0; j < 3; j++) { a.fromBufferAttribute(p, ix ? ix.getX(t + j) : t + j).applyMatrix4(m4); q.push(a.x, a.y, a.z); lx = Math.min(lx, a.x); hx = Math.max(hx, a.x); lz = Math.min(lz, a.z); hz = Math.max(hz, a.z); }
          if (hx < R[0] || lx > R[2] || hz < R[1] || lz > R[3]) continue;
          for (const v of q) out.push(v); k++;
        }
      }
      if (k) names[(mt.name || o.name || o.parent.name || '?').slice(0, 18)] = (names[(mt.name || o.name || o.parent.name || '?').slice(0, 18)] || 0) + k;
    }
    for (const ch of o.children) walk(ch);
  };
  walk(root);
  for (const o of B.mapExtras()) { o.updateMatrixWorld(true); walk(o); }
  const by = new Uint8Array(new Float32Array(out).buffer); let s = ''; for (let i = 0; i < by.length; i += 32766) s += btoa(String.fromCharCode.apply(null, by.subarray(i, i + 32766)));
  return { lvl: B.level.id, tris: out.length / 9, names, shots: { geo: 'data:x;base64,' + s } };
})()

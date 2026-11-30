import * as THREE from '../vendor/three.module.min.js';
// Cuts a large model mesh into blocks about `cell` metres across (by where each triangle's middle is), so three.js can skip the
// blocks outside the view. Blocks with fewer than `min` triangles go back into one leftover mesh, so the draw count stays low.
// Returns the new meshes (sharing the material); the caller swaps them in for the original.
const V = new THREE.Vector3();
// (the blocks are measured in the world, so the mesh's matrixWorld must be current)
export function chunkMesh(m, cell = 20, min = 3000, big = 0) {
  const g = m.geometry, P = g.attributes.position, I = g.index ? g.index.array : null, nt = (I ? I.length : P.count) / 3;
  if (nt < Math.max(min * 2, big)) return null;
  const vi = I ? i => I[i] : i => i, cells = new Map();
  for (let t = 0; t < nt; t++) {
    const a = vi(t * 3), b = vi(t * 3 + 1), c = vi(t * 3 + 2);
    V.set((P.getX(a) + P.getX(b) + P.getX(c)) / 3, (P.getY(a) + P.getY(b) + P.getY(c)) / 3, (P.getZ(a) + P.getZ(b) + P.getZ(c)) / 3).applyMatrix4(m.matrixWorld);
    const x = V.x, y = V.y, z = V.z, k = Math.floor(x / cell) + ',' + Math.floor(y / cell) + ',' + Math.floor(z / cell);
    let l = cells.get(k); if (!l) cells.set(k, l = []); l.push(t);
  }
  const groups = [], rest = [];
  for (const l of cells.values()) { if (l.length < min) rest.push(...l); else groups.push(l); }
  if (rest.length) groups.push(rest);
  if (groups.length < 2) return null;
  const names = Object.keys(g.attributes);
  return groups.map(list => {
    const map = new Map(), idx = new Uint32Array(list.length * 3); let n = 0;
    for (let j = 0; j < list.length; j++) for (let k = 0; k < 3; k++) { const v = vi(list[j] * 3 + k); let w = map.get(v); if (w === undefined) map.set(v, w = n++); idx[j * 3 + k] = w; }
    const out = new THREE.BufferGeometry();
    for (const name of names) {
      const at = g.attributes[name], s = at.itemSize, src = at.array, Ctor = src.constructor, arr = new Ctor(n * s);
      if (at.isInterleavedBufferAttribute) { for (const [v, w] of map) for (let c = 0; c < s; c++) arr[w * s + c] = at.getComponent(v, c); }
      else for (const [v, w] of map) for (let c = 0; c < s; c++) arr[w * s + c] = src[v * s + c];
      out.setAttribute(name, new THREE.BufferAttribute(arr, s, at.normalized));
    }
    out.setIndex(new THREE.BufferAttribute(n < 65536 ? Uint16Array.from(idx) : idx, 1));
    const c = new THREE.Mesh(out, m.material);
    c.position.copy(m.position); c.quaternion.copy(m.quaternion); c.scale.copy(m.scale); c.matrix.copy(m.matrix); c.matrixAutoUpdate = m.matrixAutoUpdate;
    c.castShadow = m.castShadow; c.receiveShadow = m.receiveShadow; c.renderOrder = m.renderOrder; c.name = m.name; c.userData = { ...m.userData };
    return c;
  });
}
// Every mesh under `root` that is worth cutting, cut; the pieces take the original's place in its parent.
export function chunkAll(root, cell, min, big) {
  root.updateMatrixWorld(true); const list = []; root.traverse(o => { if (o.isMesh && !o.isSkinnedMesh && !o.isInstancedMesh && !o.morphTargetInfluences) list.push(o); });
  for (const m of list) { const parts = chunkMesh(m, cell, min, big); if (!parts) continue; const p = m.parent; for (const c of parts) p.add(c); p.remove(m); m.geometry.dispose(); }
  return root;
}

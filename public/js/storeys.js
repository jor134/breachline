// q311: what a solid floor hides is not drawn. For a map that lists its solid floors (M.slabs: heights y0..y1 and the rectangles
// where they have no opening), a piece of furniture, a person or a bomb is left out of a frame when every line from your eyes to
// its box passes through one of those rectangles. The box and the rectangle are both convex, so eight corners settle it: nothing
// you could see is ever left out. It is hidden for the draw only and put back straight after, so nothing else in the game notices.
import * as THREE from '../vendor/three.module.min.js';
let slabs = [], fixed = [];
const off = [], B1 = new THREE.Box3(), EDGE = 0.08;
export const storeyStats = { fixed: 0, people: 0 };
// the heights that part one storey from the next, for the draw-call merge (merge.js): a merged piece stays on one storey
export const storeyCuts = M => (M && M.slabs || []).map(s => (s.y0 + s.y1) / 2);
export function storeysReset(M) { slabs = M && M.slabs || []; fixed = []; off.length = 0; }
// the map's own pieces that stay put and stand wholly on one storey
export function storeysCollect(group) {
  if (!slabs.length || !group) return; group.updateMatrixWorld(true);
  group.traverse(o => {
    if (!o.isMesh || o.isSkinnedMesh || !o.frustumCulled) return;
    for (let p = o; p && p !== group.parent; p = p.parent) if (p.userData.noMerge) return;
    if (o.isInstancedMesh) { o.computeBoundingBox(); B1.copy(o.boundingBox); } else { if (!o.geometry.boundingBox) o.geometry.computeBoundingBox(); B1.copy(o.geometry.boundingBox); }
    B1.applyMatrix4(o.matrixWorld);
    if (slabs.every(s => B1.min.y >= s.y1 - 0.12 || B1.max.y <= s.y0 + 0.12)) fixed.push({ o, b: B1.clone() });
  });
}
// is the box out of sight from eye behind one of the solid floors?
export function behindFloor(e, x0, y0, z0, x1, y1, z1) {
  for (const s of slabs) {
    const up = e.y >= s.y1 + 0.02; if (!up && e.y > s.y0 - 0.02) continue;   // your eyes inside the floor's thickness: no answer
    if (up ? y1 > s.y0 : y0 < s.y1) continue;
    for (const r of s.rects) {
      let ok = true;
      for (let i = 0; i < 8 && ok; i++) {
        const cx = i & 1 ? x1 : x0, cy = i & 2 ? y1 : y0, cz = i & 4 ? z1 : z0;
        for (const y of [s.y0, s.y1]) { const t = (y - e.y) / (cy - e.y), x = e.x + (cx - e.x) * t, z = e.z + (cz - e.z) * t; if (x < r[0] + EDGE || x > r[2] - EDGE || z < r[1] + EDGE || z > r[3] - EDGE) { ok = false; break; } }
      }
      if (ok) return true;
    }
  }
  return false;
}
const hide = o => { if (o && o.visible) { o.visible = false; off.push(o); return true; } return false; };
// just before the frame is drawn. people: [{ g: what to leave out, p: where he is, y: his feet against p }]; props: the bombs
export function storeysHide(e, people, props) {
  storeyStats.fixed = storeyStats.people = 0; if (!slabs.length) return;
  for (const f of fixed) { const b = f.b; if (behindFloor(e, b.min.x, b.min.y, b.min.z, b.max.x, b.max.y, b.max.z) && hide(f.o)) storeyStats.fixed++; }
  // (a person's box takes in arms held out, a gun, and lying down)
  for (const { g, p, y } of people) if (g && behindFloor(e, p.x - 1.9, p.y + y - 0.05, p.z - 1.9, p.x + 1.9, p.y + y + 2.25, p.z + 1.9) && hide(g)) storeyStats.people++;
  for (const g of props) { if (!g) continue; const p = g.position; if (behindFloor(e, p.x - 0.4, p.y, p.z - 0.4, p.x + 0.4, p.y + 0.4, p.z + 0.4)) hide(g); }
}
// straight after it
export function storeysShow() { for (const o of off) o.visible = true; off.length = 0; }

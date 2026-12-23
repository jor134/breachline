// q312: fewer draw calls. On the Quest the processor's time goes mostly on handing things to the GPU one by one (OVR Metrics in the
// villa's rooms: 51-64 fps with the GPU needing only 7-10 ms). Small things a map has many of (door levers and leaves, security
// cameras, the soft shadow under each person, carried guns) are drawn together: one instanced draw per kind, following the originals,
// which stay in the scene and move, hide and show as before but are no longer drawn themselves (they sit on a layer no camera sees).
// Everything here happens between the game's update and the draw, on world matrices just worked out.
import * as THREE from '../vendor/three.module.min.js';
const HID = 30, MIN = 3;
let packs = [], scene = null, nextScan = 0;
const near = [], off = [];
export const packStats = { packs: 0, items: 0, skipped: 0 };
const geoKey = g => g.parameters ? g.type + JSON.stringify(g.parameters) : g.uuid;
// materials that draw the same, whoever made them (each door's lever has its own copy, so that it can light up)
const matKey = m => m.userData && m.userData.packAs ? m.userData.packAs : m.uuid;
const lit = m => !!(m.emissive && m.userData && m.userData.packAs && m.emissive.getHex());
function good(o) {
  if (!o.isMesh || o.isSkinnedMesh || o.isInstancedMesh || o.userData.noPack || o.layers.mask !== 1 || Array.isArray(o.material) || (o.geometry.index ? o.geometry.index.count : o.geometry.attributes.position.count) > 3000) return false;
  if (o.children.length || o.morphTargetInfluences || (o.material.transparent && !o.userData.packT)) return false;
  return true;
}
export function packReset(s) { for (const p of packs) { p.mesh.removeFromParent(); p.mesh.dispose(); for (const o of p.items) o.layers.set(0); } packs = []; scene = s; near.length = 0; nextScan = 0; }
// a small thing nobody can make out past `dist` metres: left out of the draw beyond it
export function nearOnly(o, dist) { if (o && !near.some(n => n.o === o)) near.push({ o, d2: dist * dist, p: new THREE.Vector3() }); }
// roots: the groups whose meshes may be packed (doors, cameras, people)
export function packScan(roots) {
  if (!scene) return; const by = new Map(), had = new Set(); for (const p of packs) for (const o of p.items) had.add(o);
  const add = o => { const k = geoKey(o.geometry) + '|' + matKey(o.material) + '|' + (o.castShadow ? 1 : 0) + (o.receiveShadow ? 1 : 0) + '|' + o.renderOrder; let l = by.get(k); if (!l) by.set(k, l = []); l.push(o); };
  const inScene = o => { while (o.parent) o = o.parent; return o === scene; };
  for (const p of packs) p.items = p.items.filter(o => { if (inScene(o)) return true; o.layers.set(0); return false; });
  for (const r of roots) if (r) r.traverse(o => { if (!had.has(o) && good(o)) add(o); });
  for (const [k, l] of by) {
    let p = packs.find(q => q.k === k); if (!p && l.length < MIN) continue;
    if (!p) { const m0 = l[0].material, m = m0.userData && m0.userData.packAs ? m0.clone() : m0; if (m !== m0) { m.emissive && m.emissive.setHex(0); m.onBeforeCompile = m0.onBeforeCompile; m.customProgramCacheKey = m0.customProgramCacheKey; }
      p = { k, items: [], mesh: null, geo: l[0].geometry, mat: m, src: l[0], cap: 0 }; packs.push(p); }
    for (const o of l) { o.layers.set(HID); p.items.push(o); }
    if (p.items.length > p.cap) { if (p.mesh) { p.mesh.removeFromParent(); p.mesh.dispose(); } p.cap = p.items.length + 6; const s = p.src, i = p.mesh = new THREE.InstancedMesh(p.geo, p.mat, p.cap);
      i.name = 'pack'; i.frustumCulled = false; i.castShadow = s.castShadow; i.receiveShadow = s.receiveShadow; i.renderOrder = s.renderOrder; i.matrixAutoUpdate = false; i.instanceMatrix.setUsage(THREE.DynamicDrawUsage); i.userData.noMerge = i.userData.noPack = true; scene.add(i); }
  }
  packStats.packs = packs.length; packStats.items = packs.reduce((a, p) => a + p.items.length, 0);
}
export const packDue = now => now >= nextScan && (nextScan = now + 2, true);
const seen = o => { while (o) { if (!o.visible) return false; if (o === scene) return true; o = o.parent; } return false; };
// after the world matrices, just before the draw
export function packSync(eye) {
  for (const p of packs) { let n = 0; const a = p.mesh.instanceMatrix.array;
    for (const o of p.items) { const hot = lit(o.material); if (hot !== (o.layers.mask === 1)) o.layers.set(hot ? 0 : HID); if (hot || !seen(o)) continue; const e = o.matrixWorld.elements, b = n * 16; for (let i = 0; i < 16; i++) a[b + i] = e[i]; n++; }
    p.mesh.count = n; p.mesh.visible = n > 0; if (n) { p.mesh.instanceMatrix.clearUpdateRanges(); p.mesh.instanceMatrix.addUpdateRange(0, n * 16); p.mesh.instanceMatrix.needsUpdate = true; } }
  packStats.skipped = 0; if (eye) for (const q of near) { if (!q.o.visible) continue; const e = q.o.matrixWorld.elements, dx = e[12] - eye.x, dy = e[13] - eye.y, dz = e[14] - eye.z; if (dx * dx + dy * dy + dz * dz > q.d2) { q.o.visible = false; off.push(q.o); packStats.skipped++; } }
}
export function packShow() { for (const o of off) o.visible = true; off.length = 0; }
// a see-through surface seen from both sides was drawn twice (back faces, then front), its shader looked up again each time
export function singlePass(root) { root.traverse(o => { if (o.material) for (const m of Array.isArray(o.material) ? o.material : [o.material]) if (m.transparent && m.side === THREE.DoubleSide && !m.forceSinglePass) m.forceSinglePass = true; }); }
// faces of a box that share a material drawn as one group (a box with six materials is six draws)
export function fuseGroups(mesh) {
  const ms = mesh.material, g = mesh.geometry; if (!Array.isArray(ms) || !g.index) return mesh; const uniq = [...new Set(ms)], idx = g.index.array, out = []; g.userData = { ...g.userData };
  const groups = uniq.map((m, i) => { const s = out.length; for (const q of g.groups) if (ms[q.materialIndex] === m) for (let k = q.start; k < q.start + q.count; k++) out.push(idx[k]); return [s, out.length - s, i]; });
  g.setIndex(out); g.clearGroups(); if (uniq.length === 1) mesh.material = uniq[0]; else { for (const q of groups) g.addGroup(...q); mesh.material = uniq; } return mesh;
}

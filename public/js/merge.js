import * as THREE from '../vendor/three.module.min.js';
import { mergeGeometries } from '../vendor/BufferGeometryUtils.js';
// Fewer draw calls from a map's loaded models: every small static mesh (under BIG vertices) that shares a material with others
// near it becomes part of one mesh per material per block of CELL metres (80 by default), baked into place. Each mesh is a draw call per eye per
// frame, and the city kit and the circuit came as hundreds of small pieces (1,000+ draws at the bank's street, 600+ by the Grand
// Prix garages). Blocks keep view culling working; big pieces (the bank hall's tiles) are already merged and stay as they are.
// Not touched: skinned, instanced or morphing meshes, multi-material meshes, anything under a node with userData.noMerge.
const BIG = 20000;
function floatGeo(g, m) {
  const out = new THREE.BufferGeometry();
  for (const k in g.attributes) {
    const a = g.attributes[k], n = a.count, s = a.itemSize, arr = new Float32Array(n * s);
    for (let i = 0; i < n; i++) for (let c = 0; c < s; c++) arr[i * s + c] = a.getComponent(i, c);
    if (a.normalized && !(a.array instanceof Float32Array)) { const d = { Int8Array: 127, Uint8Array: 255, Int16Array: 32767, Uint16Array: 65535 }[a.array.constructor.name] || 1; for (let i = 0; i < arr.length; i++) arr[i] = Math.max(arr[i] / d, -1); }
    out.setAttribute(k, new THREE.BufferAttribute(arr, s));
  }
  if (g.index) out.setIndex(g.index.clone());
  out.applyMatrix4(m);
  return out;
}
// the same material loaded more than once (the bank hall comes in three files, each with its own copy of every material) counts as one
// (copies are recognised by name and texture size only where the map says its files share materials: G.merge === 'byName';
// elsewhere a texture counts by its own image, since two materials of one name can carry different pictures)
let BYNAME = false;
const matKey = m => !m ? '-' : [m.type, m.name, m.color ? m.color.getHexString() : '', m.map ? (BYNAME ? (m.map.name || '') : m.map.source.uuid) + (m.map.image ? m.map.image.width + 'x' + m.map.image.height : '') + '@' + m.map.offset.toArray().concat(m.map.repeat.toArray(), m.map.rotation, m.map.channel).join(',') : '-', m.transparent, m.alphaTest, m.side, m.vertexColors, m.opacity, m.emissive ? m.emissive.getHexString() : '', m.polygonOffsetFactor, m.roughness, m.metalness].join('/');
// (q311: cuts: heights that part one storey from the next, so a merged piece never spans two and storeys.js can leave it out)
export function mergeStatic(root, CELL = 80, byName = false, cuts = []) {
  BYNAME = byName;
  root.updateMatrixWorld(true);
  const inv = new THREE.Matrix4().copy(root.matrixWorld).invert(), groups = new Map(), box = new THREE.Box3(), c = new THREE.Vector3();
  const skip = o => { for (let p = o; p && p !== root; p = p.parent) if (p.userData.noMerge || !p.visible) return true; return false; };
  root.traverse(o => {
    if (!o.isMesh || o.isSkinnedMesh || o.isInstancedMesh || Array.isArray(o.material) || o.morphTargetInfluences || skip(o)) return;
    const g = o.geometry; if (!g.attributes.position || g.attributes.position.count > BIG || g.groups.length > 1) return;
    if (!g.boundingBox) g.computeBoundingBox(); box.copy(g.boundingBox).applyMatrix4(o.matrixWorld).getCenter(c);
    const sig = Object.keys(g.attributes).sort().map(k => k + g.attributes[k].itemSize).join(',');
    const key = [matKey(o.userData.full || o.material), matKey(o.material), sig, !!g.index, o.castShadow, o.receiveShadow, o.renderOrder, o.frustumCulled, Math.floor(c.x / CELL), cuts.length ? cuts.filter(y => c.y > y).length : Math.floor(c.y / CELL), Math.floor(c.z / CELL)].join('|');
    (groups.get(key) || groups.set(key, []).get(key)).push(o);
  });
  let before = 0, after = 0;
  for (const list of groups.values()) {
    before += list.length; if (list.length < 2) { after++; continue; }
    const m = new THREE.Matrix4(), geos = list.map(o => floatGeo(o.geometry, m.multiplyMatrices(inv, o.matrixWorld)));
    let geo = null; try { geo = mergeGeometries(geos); } catch (e) { geo = null; }
    if (!geo) { after += list.length; continue; }
    geo.computeBoundingSphere(); const f = list[0], me = new THREE.Mesh(geo, f.material);
    me.userData = { ...f.userData }; me.castShadow = f.castShadow; me.receiveShadow = f.receiveShadow; me.renderOrder = f.renderOrder; me.frustumCulled = f.frustumCulled; me.name = 'merged:' + (f.material.name || '');
    me.matrixAutoUpdate = false; me.updateMatrix(); root.add(me);
    for (const o of list) o.parent.remove(o);
    after++;
  }
  return { before, after };
}

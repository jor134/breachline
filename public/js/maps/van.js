// The squad's van ("Swat Van" by maregajavier, CC BY 4.0: models/club/van.blx), for maps other than the club and the winery
// (q278: the villa's street). placeVan(root, at) loads it, 5.8 m long, with its nose along at.yaw (0: +z) and its wheels on at.y,
// and puts a light bar on its roof that flashes red and blue (vanTick). The club's and winery's own copies stay as they were.
import * as THREE from '../../vendor/three.module.min.js';
import { envMap, pbrMats } from '../mats.js';
import { ObfLoader } from '../store/obf.js';

const bars = [];
export function placeVan(root, at) {
  return new Promise(res => new ObfLoader().load('models/club/van.glb', gl => {
    const m = gl.scene; m.updateMatrixWorld(true); const bb = new THREE.Box3().setFromObject(m), sz = bb.getSize(new THREE.Vector3()), long = sz.x > sz.z ? 'x' : 'z';
    const g = new THREE.Group(), k = 5.8 / Math.max(sz.x, sz.z); m.position.set(-(bb.min.x + bb.max.x) / 2, -bb.min.y, -(bb.min.z + bb.max.z) / 2); g.add(m);
    g.scale.setScalar(k); g.rotation.y = long === 'x' ? Math.PI / 2 : 0;
    const o = new THREE.Group(); o.add(g); o.position.set(at.x, at.y, at.z); o.rotation.y = at.yaw || 0;
    o.userData.noMerge = true;
    m.traverse(q => { if (q.isMesh) { q.castShadow = q.receiveShadow = true; const mt = q.material; mt.envMap = envMap; mt.userData.env = mt.envMapIntensity = 0.8; if (!pbrMats.includes(mt)) pbrMats.push(mt); } });
    root.add(o); o.updateMatrixWorld(true);
    // the roof, in the van's own frame (z its length, nose +z): the highest point along its middle line, and the front-most slice
    // of roof that runs its full width (its own roof lights); the bar goes just in front of them, so the two read as one bar
    const inv = new THREE.Matrix4().copy(o.matrixWorld).invert(), v = new THREE.Vector3(), mid = new Map(), wide = new Map();
    o.traverse(q => { if (!q.isMesh) return; const P = q.geometry.attributes.position; for (let i = 0; i < P.count; i++) { v.fromBufferAttribute(P, i).applyMatrix4(q.matrixWorld).applyMatrix4(inv);
      if (Math.abs(v.x) < 0.45) { const kk = Math.round(v.z * 10); if (!(mid.get(kk) > v.y)) mid.set(kk, v.y); } } });
    const roofY = mid.size ? Math.max(...mid.values()) : 2.6;
    o.traverse(q => { if (!q.isMesh) return; const P = q.geometry.attributes.position; for (let i = 0; i < P.count; i++) { v.fromBufferAttribute(P, i).applyMatrix4(q.matrixWorld).applyMatrix4(inv);
      if (v.y < roofY - 0.25) continue; const kk = Math.round(v.z * 10), e = wide.get(kk) || { n: 0, x0: 9, x1: -9, y: 0 }; e.n++; e.x0 = Math.min(e.x0, v.x); e.x1 = Math.max(e.x1, v.x); e.y = Math.max(e.y, v.y); wide.set(kk, e); } });
    const row = [...wide].filter(([, e]) => e.n >= 60 && e.x1 - e.x0 > 1.6).sort((p, q) => q[0] - p[0])[0];
    const bar = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.1, 0.22), new THREE.MeshBasicMaterial({ color: 0x3060ff }));
    if (row) bar.position.set(0, row[1].y - 0.05, row[0] / 10 + 0.17); else bar.position.set(0, roofY + 0.05, 1.6);
    o.add(bar); bars.push(bar); res(o);
  }, undefined, () => res(null)));
}
export function vanTick(t) { for (const b of bars) b.material.color.set(Math.floor(t * 3) % 2 ? 0x3060ff : 0xff2020); }
export function vanStop() { bars.length = 0; }

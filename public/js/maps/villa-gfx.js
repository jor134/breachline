// Villa scenery: the house, its terraces, pool, garden and street are the model ("Modern Coastal Hillside Villa" by Visthetique,
// CC BY 4.0, prepared by tools/villa_kit.py); the basement's rooms are the game's (walls, floors, ceilings from the map). This adds
// the land round the model's plot, the coast road below it, the cliff and the sea beyond, hills behind, the lamps, and the loose
// furniture from "Modern Furniture Pack" by Udon-San (CC BY 4.0, tools/villa_furn.py) where the map asks for a p* piece. The
// sea is our own, as on the mansion. The spa's hot tub is "Simple Hot Tub" by shirlanne (CC BY 4.0, tools/villa_tub.py). Two
// looks: day, night.
import * as THREE from '../../vendor/three.module.min.js';
import { sheen, tex, grid, envMap, pbrMats, cheapGlass } from '../mats.js';
import { ObfLoader } from '../store/obf.js';
import { gfxMode } from '../store/gfxmode.js';
import { H, FURNITURE, YARD, FRONT } from '../core/maps/villa.js';

let tod = 'night', glowMats = [];
// lamps [x, y, z, intensity, range]: the living room, the kitchen, the east rooms, the bedrooms, the basement hall and rooms, the
// garage, the porch, the terrace
// the bedrooms' ceiling pod lights (q227), drawn as well as lit: [x, z] at the bedroom floor's ceiling (y PODY)
const PODY = 6.2, PODS = [[3.4, 8.3], [4.6, 10.2], [8.1, 8.3], [8.1, 10.4], [12.4, 8.6], [15.4, 8.6], [16.9, 10.8], [4.0, 12.9], [6.6, 12.9]];
const LAMPS = [[7, 2.7, 9.8, 7, 10], [15.4, 2.7, 9.8, 7, 10], [5.6, 2.7, 15.4, 5, 8], [20.44, 2.7, 11.2, 5, 8], [4.0, 6.0, 9.2, 5, 7], [8.1, 6.0, 9.3, 5, 7], [13.9, 6.0, 9.0, 5, 8], [16.9, 6.0, 10.4, 4, 7], [20.72, 5.9, 11.9, 5, 8], [5.3, 6.0, 12.9, 4, 7],
  [5.6, -0.6, 11.9, 5, 9], [18.2, -0.6, 11.9, 5, 9], [4.9, -0.6, 7, 4, 7], [12.6, -0.6, 6.3, 5, 8], [21, -0.6, 2.1, 4, 7], [20.3, -0.6, 7.7, 4, 7], [4.9, -0.6, 16.8, 5, 9], [17.5, -0.6, 15.12, 4, 7],
  [11.48, 2.8, 19.6, 4, 8], [11.2, 2.5, 2.1, 5, 10]];
const DAY = {
  sky: [[0, '#3f78c4'], [0.3, '#84b2e4'], [0.45, '#c2d8ee'], [0.5, '#d4e0ea'], [1, '#d4e0ea']], skyR: 300, moon: [160, 140, -40],
  fog: [0xcddbe6], fogD: [0.003, 0.006], sunAt: [8, 6], sunFrom: [40, 70, 30], shadow: 40, sunCol: 0xfff0d8, sunK: 1.5, hemi: 1.4, hemiSky: 0xdde8f6, hemiGround: 0x8a8070,
  hillColor: 0x7c8a6c, lamps: LAMPS,
};
const NIGHT = {
  sky: [[0, '#05070f'], [0.3, '#0e1430'], [0.45, '#1d2546'], [0.5, '#262c44'], [1, '#262c44']], skyR: 300, moon: [-120, 110, 160],
  fog: [0x1a1e2e], fogD: [0.004, 0.009], sunAt: [8, 6], sunFrom: [-30, 70, 50], shadow: 40, sunCol: 0xd8e2ff, sunK: 1.0, hemi: 0.9, hemiSky: 0x8a94c0, hemiGround: 0x3a3a46,
  hillColor: 0x0c0e18, lamps: LAMPS,
};
const cheapMats = new Map();
function cheapOf(m) {
  if (cheapMats.has(m)) return cheapMats.get(m);
  const c = new THREE.MeshLambertMaterial({ map: m.map, color: m.color, emissive: m.emissive, emissiveMap: m.emissiveMap, emissiveIntensity: m.emissiveIntensity,
    transparent: m.transparent, opacity: m.opacity, alphaTest: m.alphaTest, side: m.side, depthWrite: m.depthWrite });
  c.name = m.name; cheapMats.set(m, c); return c;
}
// the furniture pack's pieces where the map puts a p* piece: turned to face the way the piece faces, stretched to its box
const TURN = { '+z': 0, '-z': Math.PI, '+x': Math.PI / 2, '-x': -Math.PI / 2 };
function placeFurniture(scene) {
  const by = {}; scene.traverse(o => { if (o.isMesh) { let n = o; while (n.parent && n.parent !== scene) n = n.parent; (by[n.name] = by[n.name] || []).push(o); } });
  const g = new THREE.Group(); g.name = 'villafurn'; const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), p = new THREE.Vector3(), s = new THREE.Vector3(), bb = new THREE.Box3();
  const lists = {};
  for (const f of FURNITURE) { const [fl, x0, z0, x1, z1, h, kind, face = '+z'] = f; if (!/^p[a-z0-9]+$/.test(kind) || kind === 'pool') continue; (lists[kind.slice(1)] = lists[kind.slice(1)] || []).push({ x: (x0 + x1) / 2, y: fl * H, z: (z0 + z1) / 2, w: x1 - x0, d: z1 - z0, h, face }); }
  for (const [piece, list] of Object.entries(lists)) {
    const parts = by[piece]; if (!parts) continue;
    bb.makeEmpty(); for (const o of parts) { o.geometry.computeBoundingBox(); bb.union(o.geometry.boundingBox); }
    const sz = bb.getSize(new THREE.Vector3());
    for (const o of parts) {
      const mt = o.material; mt.envMap = envMap; mt.userData.env = mt.envMapIntensity = 0.3; if (!pbrMats.includes(mt)) pbrMats.push(mt);
      const im = new THREE.InstancedMesh(o.geometry, gfxMode() !== 'quality' ? cheapOf(mt) : mt, list.length); im.userData.full = mt; im.userData.cheap = cheapOf(mt); im.castShadow = true; im.receiveShadow = true;
      list.forEach((t, i) => { const side = t.face[1] === 'x', wid = side ? t.d : t.w, dep = side ? t.w : t.d;
        e.set(0, TURN[t.face] || 0, 0); q.setFromEuler(e); m4.compose(p.set(t.x, t.y, t.z), q, s.set(wid / sz.x, t.h / sz.y, dep / sz.z)); im.setMatrixAt(i, m4); });
      im.computeBoundingSphere(); g.add(im);
    }
  }
  return g;
}
const none = () => {};
export default {
  merge: 'byName',
  get env() { return tod === 'night' ? NIGHT : DAY; },
  envs: { day: DAY, night: NIGHT },
  setTod(t) { tod = t === 'day' ? 'day' : 'night'; },
  // the pack's pieces draw nothing of the game's own (placeFurniture puts the model there); their collision is the map's box
  furn: { psofa3: none, pdesk: none, ptable1: none, ptable2: none, ptable3: none, parmchair: none, pframechair: none, pcorner: none, ptub: none,
    // the cinema's screen on the wall the sofas face: a thin dark case, the picture lit
    tv: ({ P, len, h }) => { P('fascia', 0, len, 0, 0.07, 0.85, h); P('tvscreen', 0.06, len - 0.06, 0.07, 0.076, 0.91, h - 0.06); } },
  // only the basement's walls are the game's: in the house the model's walls stand round its doors
  skipWall: w => w.f >= 0,
  load() {
    const get = url => new Promise(res => new ObfLoader().load(url, g => res(g.scene), undefined, () => res(null)));
    return Promise.all(['models/villa/house.glb', 'models/villa/furn.glb', 'models/villa/tub.glb'].map(get)).then(([house, furn, tub]) => {
      // the spa's hot tub joins the furniture pack's pieces (placed and stretched the same way)
      const t = tub && tub.getObjectByName('tub'); if (furn && t) furn.add(t);
      glowMats = []; const root = new THREE.Group();
      // the model's panes take the game's own glass (q227: its plain see-through glass had no sheen beside the game's panes)
      const glassM = sheen({ color: 0x0b1216, transparent: true, opacity: 0.6, side: THREE.DoubleSide, depthWrite: false }, 'glass');
      if (house) house.traverse(o => { if (!o.isMesh) return;
        if (o.material.userData && o.material.userData.kind === 'glass') { o.userData.full = glassM; o.userData.cheap = cheapGlass(glassM); o.material = gfxMode() !== 'quality' ? o.userData.cheap : glassM;
          o.receiveShadow = false; o.castShadow = false; o.renderOrder = 2; o.matrixAutoUpdate = false; o.updateMatrix(); return; }
        const m = o.material;
        m.envMap = envMap; m.userData.env = m.envMapIntensity = 0.35; if (!pbrMats.includes(m)) pbrMats.push(m);
        if (m.transparent) { m.depthWrite = false; m.side = THREE.DoubleSide; }
        if ((m.emissive && m.emissive.getHex()) || m.emissiveMap) glowMats.push(m);
        o.receiveShadow = true; o.castShadow = !m.transparent; o.matrixAutoUpdate = false; o.updateMatrix();
        if (m.isMeshStandardMaterial) { const c = cheapOf(m); o.userData.full = m; o.userData.cheap = c; if (gfxMode() !== 'quality') o.material = c; if (c.emissive.getHex()) glowMats.push(c); } });
      if (house) root.add(house);
      if (furn) root.add(placeFurniture(furn));
      return root;
    });
  },
  noCast: ['asphalt', 'roadline', 'lawn', 'cliff'],
  outer: () => 'stone',
  inner: w => 'plaster',
  door: d => d.roll ? 'garage' : d.exterior ? 'walnut' : 'door',
  mats(M) {
    if (M.lawn) return;
    const S = (t, gl) => sheen({ map: t }, gl);
    Object.assign(M, {
      lawn: S(tex('#5f6b3e', 4000, grid(1, 1, 'rgba(40,50,20,0.15)')), 'matte'), asphalt: S(tex('#3a3c3f', 9000), 'matte'), roadline: sheen({ color: 0xe8e8e0 }, 'matte'),
      cliff: S(tex('#8a7a66', 2400, grid(1, 2, 'rgba(60,50,40,0.35)', true)), 'matte'),
      garage: S(tex('#c9c9c4', 1500), 'satin'), tvscreen: new THREE.MeshBasicMaterial({ color: 0x24486a }),
    });
  },
  look(night) { for (const m of glowMats) m.emissiveIntensity = night ? 0.15 : 1; },
  scenery({ b, hills, hillM }) {
    const flat = (m, x0, x1, z0, z1, y, s = 0.2) => b(m).quad([x0, y, z0], [x1, y, z0], [x1, y, z1], [x0, y, z1], [0, 1, 0], s);
    // beside and over the front door, where the model's own leaf was
    for (const [x0, x1, y0, y1] of FRONT.panels) b('walnut').box(x0, x1, y0, y1, FRONT.z0, FRONT.z1);
    // the bedrooms' pod lights: a steel ring, the lit lens a few millimetres below it
    for (const [x, z] of PODS) { b('fascia').box(x - 0.1, x + 0.1, PODY - 0.02, PODY + 0.01, z - 0.1, z + 0.1, 'xXyzZ', 1); b('glow').box(x - 0.075, x + 0.075, PODY - 0.026, PODY - 0.02, z - 0.075, z + 0.075, 'xXyzZ', 1); }
    // the land round the model's plot: the hillside behind and to the sides, a little under the model's own ground
    flat('lawn', -300, 300, -300, 41.3, -3.45, 0.05);   // under it all: no sky through the gaps at the model's ragged edges
    flat('lawn', -300, 300, -300, -21.7, -1.35, 0.05); flat('lawn', -300, -13.4, -21.7, 41.3, -3.3, 0.05); flat('lawn', 34.4, 300, -21.7, 41.3, -1.0, 0.05);
    // the coast road below the house and the sea beyond: a low wall, then the cliff down to the water
    flat('asphalt', -300, 300, 41.3, 51.8, -3.22, 0.06); for (let x = -60; x < 90; x += 6) flat('roadline', x, x + 3, 46.5, 46.65, -3.21);
    b('stone').box(-300, 300, -3.22, -2.5, 51.8, 52.2, 'yYzZ', 1); b('cliff').box(-300, 300, -16, -3.22, 52.2, 52.8, 'Z', 0.5);
    flat('ocean', -900, 900, 52.8, 900, -15, 0.02);
    for (const [x, z, r, h] of [[-160, -120, 120, 60], [-20, -190, 140, 70], [140, -150, 130, 64], [200, -20, 90, 40], [-200, 20, 90, 38]]) { const m = new THREE.Mesh(new THREE.ConeGeometry(r, h, 7, 1), hillM); m.position.set(x, h / 2 - 3, z); m.rotation.y = x; hills.add(m); }
  },
};
